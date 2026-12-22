import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";

export const CLOSURE_STATUSES = ["OPEN", "CLOSURE_REQUESTED", "CORRECTION_PENDING", "CLOSED"] as const;
export type ClosureStatus = (typeof CLOSURE_STATUSES)[number];

const componentSchema = z.object({ id: z.string(), position: z.number(), name: z.string() });

const cutoffGradeSchema = z.object({
  componentId: z.string(),
  grade: z.number().nullable(),
  notGraded: z.boolean(),
  status: z.enum(["DRAFT", "SUBMITTED"]),
});

const recordSchema = z.object({
  id: z.string().min(1),
  iesId: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  semester: z.number(),
  estimatedGrade: z.number().nullable(),
  finalGrade: z.number().nullable(),
  normalizedGrade: z.number().nullable(),
  academicStatus: z.enum(["PASSED", "FAILED", "AT_RISK", "IN_PROGRESS"]),
  observations: z.string().nullable(),
  returnComment: z.string().nullable(),
  status: z.enum(CLOSURE_STATUSES),
  closedAt: z.string().nullable(),
  updatedAt: z.string(),
  cutoffGrades: z.array(cutoffGradeSchema),
  englishRecord: z.object({
    applies: z.boolean(),
    grade: z.number().nullable(),
    passed: z.boolean().nullable(),
    languageLevel: z.string().nullable(),
  }).nullable(),
});

/** Row of `GET /tracking-records` (only the fields the closure screens use). */
export const closureRowSchema = recordSchema.extend({
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  periodCode: z.string(),
  programName: z.string(),
  components: z.array(componentSchema),
});

/** `GET /tracking-records/:id`, and the answer of the three closure steps. */
export const closureDetailSchema = recordSchema.extend({
  gradingModel: z.object({
    name: z.string(),
    version: z.number(),
    englishMode: z.enum(["NOT_APPLICABLE", "CURRICULAR", "EXTRACURRICULAR"]),
    components: z.array(componentSchema),
  }),
});

const riskSchema = z.object({
  assessments: z.array(z.object({
    dimension: z.string(),
    level: z.enum(["NO_DATA", "MINIMAL", "LOW", "MODERATE", "HIGH"]),
  })),
});

export type ClosureRow = z.output<typeof closureRowSchema>;
export type ClosureDetail = z.output<typeof closureDetailSchema>;
export type AcademicStatus = ClosureRow["academicStatus"];
export type RiskAssessment = z.output<typeof riskSchema>["assessments"][number];
export type RiskLevel = RiskAssessment["level"];

export interface ClosureQuery {
  status?: ClosureStatus;
  periodId?: string;
  iesId?: string;
  search?: string;
  page: number;
  limit: number;
}

function parse<T extends z.ZodTypeAny>(schema: T, body: unknown, resource: string): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(0, `La respuesta de ${resource} no tiene el formato esperado.`, parsed.error.issues);
  }
  return parsed.data;
}

const recordPath = (id: string) => `/tracking-records/${encodeURIComponent(id)}`;

/** Closure of the tracking records. Every rule, result and audit entry belongs to the backend. */
export const closureService = {
  async page(query: ClosureQuery, signal?: AbortSignal) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, String(value));
    return parsePage(closureRowSchema, await httpClient.get<unknown>(`/tracking-records?${params}`, { signal }), "las fichas");
  },

  async getById(id: string, signal?: AbortSignal): Promise<ClosureDetail> {
    return parse(closureDetailSchema, await httpClient.get<unknown>(recordPath(id), { signal }), "la ficha");
  },

  /** Latest risk levels of the period; empty when they have not been calculated. */
  async risk(beneficiaryId: string, periodId: string, signal?: AbortSignal): Promise<RiskAssessment[]> {
    const path = `/beneficiaries/${encodeURIComponent(beneficiaryId)}/risk-assessments/${encodeURIComponent(periodId)}`;
    try {
      return parse(riskSchema, await httpClient.get<unknown>(path, { signal }), "el nivel de riesgo").assessments;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return [];
      throw error;
    }
  },

  /** The operator sends the record to review. */
  async requestClosure(id: string): Promise<ClosureDetail> {
    return parse(closureDetailSchema, await httpClient.post<unknown>(`${recordPath(id)}/request-closure`), "la solicitud de cierre");
  },

  /** The administrator approves the closure and the record gets locked. */
  async approve(id: string): Promise<ClosureDetail> {
    return parse(closureDetailSchema, await httpClient.post<unknown>(`${recordPath(id)}/close`), "el cierre de la ficha");
  },

  /** The administrator returns the record with the reason the operator will read. */
  async returnForCorrection(id: string, reason: string): Promise<ClosureDetail> {
    return parse(closureDetailSchema, await httpClient.post<unknown>(`${recordPath(id)}/return-for-correction`, { reason: reason.trim() }), "la devolución");
  },
};
