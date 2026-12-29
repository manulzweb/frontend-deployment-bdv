import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";

/**
 * Risk engine (F11, functional design section 8). The backend computes the levels
 * from the tracking record, wellbeing, self-reports, promotion and condonation plans;
 * the frontend only reads them and asks for a recalculation.
 */

export const RISK_DIMENSIONS = ["ACADEMIC", "WELLBEING", "LIFE_PROJECT", "CONDONATION"] as const;
export type RiskDimension = (typeof RISK_DIMENSIONS)[number] | "OVERALL";
export const API_RISK_LEVELS = ["NO_DATA", "MINIMAL", "LOW", "MODERATE", "HIGH"] as const;
export type ApiRiskLevel = (typeof API_RISK_LEVELS)[number];
export const RULE_OPERATORS = ["<", "<=", ">", ">=", "=", "!="] as const;
export type RuleOperator = (typeof RULE_OPERATORS)[number];
export type RiskTrend = "IMPROVING" | "STABLE" | "WORSENING";
export type AggregationMode = "WORST" | "WEIGHTED";

const dimensionSchema = z.enum(["ACADEMIC", "WELLBEING", "LIFE_PROJECT", "CONDONATION", "OVERALL"]);
const levelSchema = z.enum(API_RISK_LEVELS);

const assessmentSchema = z.object({
  id: z.string(),
  dimension: dimensionSchema,
  level: levelSchema,
  trend: z.enum(["IMPROVING", "STABLE", "WORSENING"]).nullable(),
  score: z.number().nullable(),
  calculatedAt: z.string(),
  periodId: z.string(),
  appliedRules: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).nullable().optional(),
});
export type RiskAssessment = z.infer<typeof assessmentSchema>;

/** A row of `GET /dashboard/students`: an active student with the overall level (`NO_DATA` when not assessed). */
const studentRiskSchema = z.object({
  beneficiaryId: z.string(),
  studentName: z.string(),
  iesName: z.string(),
  programId: z.string(),
  currentSemester: z.number().int(),
  level: levelSchema,
  /** Level of each dimension already assessed, `OVERALL` included. */
  dimensions: z.record(z.string(), levelSchema),
  trend: z.enum(["IMPROVING", "STABLE", "WORSENING"]).nullable(),
});
export type StudentRisk = z.infer<typeof studentRiskSchema>;

/** An item of `GET /alerts`; only the fields the dashboard uses. */
const alertSchema = z.object({ beneficiaryId: z.string(), alertType: z.string(), createdAt: z.string() });
export type RiskAlert = z.infer<typeof alertSchema>;

const currentSchema = z.object({ periodId: z.string(), assessments: z.array(assessmentSchema) });

const explanationSchema = z.object({
  periodId: z.string(),
  calculatedAt: z.string(),
  overall: z.object({
    level: levelSchema,
    score: z.number().nullable(),
    mode: z.enum(["WORST", "WEIGHTED"]).nullable(),
    contributions: z.array(z.object({ dimension: dimensionSchema, level: levelSchema, weight: z.number() })),
    criticalReasons: z.array(z.string()),
  }),
  dimensions: z.array(z.object({
    dimension: dimensionSchema,
    level: levelSchema,
    score: z.number().nullable(),
    /** Absent on wellbeing and life project for roles without access to that data. */
    indicators: z.array(z.object({
      indicator: z.string(),
      actual: z.number(),
      level: levelSchema,
      rule: z.object({ operator: z.enum(RULE_OPERATORS), value: z.number(), level: levelSchema }).nullable(),
    })).optional(),
  })),
});
export type RiskExplanation = z.infer<typeof explanationSchema>;

function parse<T extends z.ZodTypeAny>(schema: T, body: unknown, resource: string): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError(0, `La respuesta de ${resource} no tiene el formato esperado.`, parsed.error.issues);
  return parsed.data;
}

const enc = encodeURIComponent;
const ofStudent = (beneficiaryId: string) => `/beneficiaries/${enc(beneficiaryId)}`;
const nullOn404 = async <T>(load: () => Promise<T>): Promise<T | null> => {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
};

export const riskService = {
  /** Overall level of every active student in a period, optionally of one IES or one level. */
  listForPeriod(periodId: string, iesId?: string, signal?: AbortSignal, level?: ApiRiskLevel): Promise<StudentRisk[]> {
    return fetchAllPages("/dashboard/students", studentRiskSchema, "el riesgo de los estudiantes", { periodId, iesId, level }, signal);
  },

  /** Every open alert of the user scope, oldest first. */
  openAlerts(signal?: AbortSignal): Promise<RiskAlert[]> {
    return fetchAllPages("/alerts", alertSchema, "las alertas", { status: "OPEN" }, signal);
  },

  /** One page of the active students of the user scope with the given overall level in a period. */
  async pageByLevel(query: { periodId: string; level: ApiRiskLevel; page: number; limit: number }, signal?: AbortSignal) {
    const params = new URLSearchParams({ periodId: query.periodId, level: query.level, page: String(query.page), limit: String(query.limit) });
    return parsePage(studentRiskSchema, await httpClient.get<unknown>(`/dashboard/students?${params}`, { signal }), "el riesgo de los estudiantes");
  },

  /** Latest level per dimension in a period; `null` when the engine has not assessed it yet. */
  async current(beneficiaryId: string, periodId: string, signal?: AbortSignal): Promise<RiskAssessment[] | null> {
    return nullOn404(async () => parse(
      currentSchema,
      await httpClient.get<unknown>(`${ofStudent(beneficiaryId)}/risk-assessments/${enc(periodId)}`, { signal }),
      "la evaluación de riesgo",
    ).assessments);
  },

  /** Indicators, the threshold each one met and how the dimensions add up. */
  async explanation(beneficiaryId: string, periodId: string, signal?: AbortSignal): Promise<RiskExplanation | null> {
    return nullOn404(async () => parse(
      explanationSchema,
      await httpClient.get<unknown>(`${ofStudent(beneficiaryId)}/risk-explanations?periodId=${enc(periodId)}`, { signal }),
      "la explicación del riesgo",
    ));
  },

  /** Newest first, one row per dimension and calculation. */
  async history(beneficiaryId: string, query: { periodId?: string; dimension?: RiskDimension; page: number; limit: number }, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
    if (query.periodId) params.set("periodId", query.periodId);
    if (query.dimension) params.set("dimension", query.dimension);
    return parsePage(assessmentSchema, await httpClient.get<unknown>(`${ofStudent(beneficiaryId)}/risk-assessments?${params}`, { signal }), "el historial de riesgo");
  },

  /** Administrator or the student's operator, with a reason for the audit log; only in an open period. */
  async recalculate(beneficiaryId: string, periodId: string, reason: string): Promise<void> {
    await httpClient.post<unknown>(`${ofStudent(beneficiaryId)}/risk-assessments/${enc(periodId)}/recalculate`, { reason });
  },

};
