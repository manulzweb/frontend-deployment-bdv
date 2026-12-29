import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";

/**
 * Tracking records (F4 "ficha de seguimiento", F5 closure) and their wellbeing
 * indicators (F7), on `/tracking-records`. One record per beneficiary and period;
 * the backend computes the grades and the academic status.
 */

export const TRACKING_STATUSES = ["OPEN", "CLOSURE_REQUESTED", "CORRECTION_PENDING", "CLOSED"] as const;
export type TrackingStatus = (typeof TRACKING_STATUSES)[number];

export const ACADEMIC_STATUSES = ["PASSED", "FAILED", "AT_RISK", "IN_PROGRESS"] as const;
export type AcademicStatus = (typeof ACADEMIC_STATUSES)[number];

export type CutoffStatus = "DRAFT" | "SUBMITTED";

const componentSchema = z.object({
  id: z.string(),
  position: z.number().int(),
  name: z.string(),
  weightPct: z.number().nullable(),
  required: z.boolean(),
});
export type TrackingComponent = z.infer<typeof componentSchema>;

const cutoffGradeSchema = z.object({
  id: z.string(),
  componentId: z.string(),
  grade: z.number().nullable(),
  cumulativeGrade: z.number().nullable(),
  progressPct: z.number().nullable(),
  /** `YYYY-MM-DD`. */
  gradedOn: z.string().nullable(),
  notGraded: z.boolean(),
  notGradedReason: z.string().nullable(),
  notes: z.string().nullable(),
  status: z.enum(["DRAFT", "SUBMITTED"]),
  correctionReason: z.string().nullable(),
  submittedAt: z.string().nullable(),
  updatedAt: z.string(),
});
export type CutoffGrade = z.infer<typeof cutoffGradeSchema>;

const englishRecordSchema = z.object({
  applies: z.boolean(),
  grade: z.number().nullable(),
  passed: z.boolean().nullable(),
  languageLevel: z.string().nullable(),
});
export type EnglishRecord = z.infer<typeof englishRecordSchema>;

const gradingModelSchema = z.object({
  name: z.string(),
  modelType: z.enum(["SINGLE_GRADE", "CUTOFFS"]),
  version: z.number().int(),
  scaleMin: z.number(),
  scaleMax: z.number(),
  decimals: z.number().int(),
  passingGrade: z.number(),
  riskThreshold: z.number().nullable(),
  tracksAttendance: z.boolean(),
  minAttendancePct: z.number().nullable(),
  englishMode: z.enum(["NOT_APPLICABLE", "CURRICULAR", "EXTRACURRICULAR"]),
  englishPassingGrade: z.number().nullable(),
  tracksMerits: z.boolean(),
  tracksFailedSubjects: z.boolean(),
  maxFailedSubjects: z.number().int().nullable(),
  cutoffConfig: z
    .object({
      gradeType: z.enum(["WEIGHTED", "CUMULATIVE", "PROGRESS"]),
      projectProgress: z.boolean().nullish(),
    })
    .nullable(),
  components: z.array(componentSchema),
});
export type TrackingGradingModel = z.infer<typeof gradingModelSchema>;

const recordBase = {
  id: z.string(),
  iesId: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  programId: z.string(),
  semester: z.number().int(),
  estimatedGrade: z.number().nullable(),
  finalGrade: z.number().nullable(),
  normalizedGrade: z.number().nullable(),
  academicStatus: z.enum(ACADEMIC_STATUSES),
  attendancePct: z.number().nullable(),
  failedSubjects: z.number().int().nullable(),
  merits: z.string().nullable(),
  observations: z.string().nullable(),
  recommendations: z.string().nullable(),
  returnComment: z.string().nullable(),
  status: z.enum(TRACKING_STATUSES),
  closedAt: z.string().nullable(),
  updatedAt: z.string(),
  cutoffGrades: z.array(cutoffGradeSchema),
  englishRecord: englishRecordSchema.nullable(),
};

const trackingRecordSchema = z.object({ ...recordBase, gradingModel: gradingModelSchema });
export type TrackingRecord = z.infer<typeof trackingRecordSchema>;

const trackingRowSchema = z.object({
  ...recordBase,
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  periodCode: z.string(),
  programName: z.string(),
  components: z.array(componentSchema),
});
export type TrackingRow = z.infer<typeof trackingRowSchema>;

const warningSchema = z.object({
  code: z.string(),
  message: z.string(),
  previousGrade: z.number().optional(),
  currentGrade: z.number().optional(),
  drop: z.number().optional(),
});
export type TrackingWarning = z.infer<typeof warningSchema>;

const mutationSchema = z.object({ trackingRecord: trackingRecordSchema, warnings: z.array(warningSchema).default([]) });
export interface TrackingMutation { record: TrackingRecord; warnings: TrackingWarning[] }

export const WELLBEING_INDICATOR_KEYS = ["PHYSICAL_HEALTH", "EMOTIONAL_SOCIAL", "GOALS_MOTIVATION", "ACTION_PLAN"] as const;
export type WellbeingIndicatorKey = (typeof WELLBEING_INDICATOR_KEYS)[number];
export type WellbeingDimension = "WELLBEING" | "LIFE_PROJECT";
export type WellbeingScale = "LEVEL" | "NUMERIC";
export type WellbeingLevel = "LOW" | "MEDIUM" | "HIGH";
export type WellbeingValue = WellbeingLevel | number;
export const CORRECTION_REASONS = ["DATA_ENTRY_ERROR", "WRONG_SCALE", "UPDATED_ASSESSMENT", "OTHER"] as const;
export type WellbeingCorrectionReason = (typeof CORRECTION_REASONS)[number];

const wellbeingIndicatorSchema = z.object({
  id: z.string(),
  periodId: z.string().optional(),
  cycle: z.number().int(),
  dimension: z.enum(["WELLBEING", "LIFE_PROJECT"]),
  /** A catalog key, or the original name on rows registered before the catalog. */
  indicator: z.string(),
  /** `null` only on rows registered before the scales existed; they are read-only. */
  scale: z.enum(["LEVEL", "NUMERIC"]).nullable(),
  value: z.union([z.string(), z.number()]),
  notes: z.string().nullable(),
  createdAt: z.string().optional(),
  updatedAt: z.string(),
});
export type WellbeingIndicator = z.infer<typeof wellbeingIndicatorSchema>;

const cutoffHistorySnapshotSchema = z.object({
  grade: z.number().nullable(),
  cumulativeGrade: z.number().nullable(),
  progressPct: z.number().nullable(),
  gradedOn: z.string().nullable(),
  notGraded: z.boolean(),
  notGradedReason: z.string().nullable(),
  notes: z.string().nullable(),
  status: z.enum(["DRAFT", "SUBMITTED"]),
  correctionReason: z.string().nullable(),
});
export type CutoffHistorySnapshot = z.infer<typeof cutoffHistorySnapshotSchema>;

const cutoffHistoryEntrySchema = z.object({
  id: z.string(),
  action: z.string(),
  changedById: z.string(),
  changedByName: z.string().nullable(),
  changedAt: z.string(),
  reason: z.string().nullable(),
  previousValue: cutoffHistorySnapshotSchema.nullable(),
  newValue: cutoffHistorySnapshotSchema.nullable(),
});
export type CutoffHistoryEntry = z.infer<typeof cutoffHistoryEntrySchema>;

const cutoffHistorySchema = z.object({
  cutoffId: z.string(),
  entries: z.array(cutoffHistoryEntrySchema),
});
export type CutoffHistory = z.infer<typeof cutoffHistorySchema>;

export interface WellbeingHistoryQuery {
  page: number;
  limit: number;
  periodId?: string;
  dimension?: WellbeingDimension;
  indicator?: WellbeingIndicatorKey;
  /** `YYYY-MM-DD` in `America/Bogota`. */
  from?: string;
  /** `YYYY-MM-DD` in `America/Bogota`. */
  to?: string;
}

const frequencySchema = z.object({ months: z.number().int().nullable(), cycle: z.number().int().nullable() });
/** `months: null` = one measurement per term; `cycle: null` = outside the term, nothing can be registered. */
export type WellbeingFrequency = z.infer<typeof frequencySchema>;

/** Body of `POST /tracking-records/:id/cutoff-grades`. Cumulative models send `cumulativeGrade`. */
export interface CutoffInput {
  componentId: string;
  grade?: number | null;
  cumulativeGrade?: number | null;
  progressPct?: number | null;
  gradedOn?: string | null;
  notGraded?: boolean;
  notGradedReason?: string | null;
  notes?: string | null;
  /** `true` locks the cutoff (SUBMITTED); `false` keeps it as a draft. */
  submit?: boolean;
}

/** Body of `PATCH /tracking-records/:id/cutoff-grades/:cutoffId` (correction of a submitted cutoff). */
export type CutoffCorrection = Omit<CutoffInput, "componentId" | "submit"> & { correctionReason: string };

/** Body of `PATCH /tracking-records/:id/metrics`; only the fields the model tracks may be sent. */
export interface MetricsInput {
  attendancePct?: number | null;
  failedSubjects?: number | null;
  merits?: string | null;
  observations?: string | null;
  recommendations?: string | null;
  englishRecord?: { applies: boolean; grade?: number | null; languageLevel?: string | null };
}

export interface TrackingQuery {
  periodId?: string;
  iesId?: string;
  status?: TrackingStatus;
  academicStatus?: AcademicStatus;
  search?: string;
}

const enc = encodeURIComponent;
const byId = (id: string) => `/tracking-records/${enc(id)}`;

function parse<T extends z.ZodTypeAny>(schema: T, body: unknown, resource: string): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError(0, `La respuesta de ${resource} no tiene el formato esperado.`, parsed.error.issues);
  return parsed.data;
}

const parseRecord = (body: unknown) => parse(trackingRecordSchema, body, "la ficha de seguimiento");
const parseMutation = (body: unknown): TrackingMutation => {
  const { trackingRecord, warnings } = parse(mutationSchema, body, "la ficha de seguimiento");
  return { record: trackingRecord, warnings };
};

export const trackingRecordService = {
  /** The record of a beneficiary in a period, or `null` if it was not opened yet. */
  async findForBeneficiary(beneficiaryId: string, periodId: string, signal?: AbortSignal): Promise<TrackingRecord | null> {
    try {
      return parseRecord(await httpClient.get<unknown>(`/beneficiaries/${enc(beneficiaryId)}/tracking-records/${enc(periodId)}`, { signal }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  /** Opens the record of an ACTIVE beneficiary in an open period, with the grading model in force. */
  async open(beneficiaryId: string, periodId: string): Promise<TrackingRecord> {
    return parseRecord(await httpClient.post<unknown>("/tracking-records", { beneficiaryId, periodId }));
  },

  async getById(id: string, signal?: AbortSignal): Promise<TrackingRecord> {
    return parseRecord(await httpClient.get<unknown>(byId(id), { signal }));
  },

  /** One consolidated row per beneficiary and period, cutoffs included. */
  async page(query: TrackingQuery & { page: number; limit: number }, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
    for (const key of ["periodId", "iesId", "status", "academicStatus", "search"] as const) {
      const value = query[key]?.trim();
      if (value) params.set(key, value);
    }
    return parsePage(trackingRowSchema, await httpClient.get<unknown>(`/tracking-records?${params}`, { signal }), "las fichas de seguimiento");
  },

  /** Every consolidated row of a period, optionally of one IES. */
  listForPeriod(periodId: string, iesId?: string, signal?: AbortSignal): Promise<TrackingRow[]> {
    return fetchAllPages("/tracking-records", trackingRowSchema, "las fichas de seguimiento", { periodId, iesId }, signal);
  },

  /** Saves a cutoff as draft or submits it; the backend recalculates the grades. */
  async saveCutoff(id: string, input: CutoffInput): Promise<TrackingMutation> {
    return parseMutation(await httpClient.post<unknown>(`${byId(id)}/cutoff-grades`, input));
  },

  /** Corrects a submitted cutoff with a mandatory reason (kept in the audit log). */
  async correctCutoff(id: string, cutoffId: string, input: CutoffCorrection): Promise<TrackingMutation> {
    return parseMutation(await httpClient.patch<unknown>(`${byId(id)}/cutoff-grades/${enc(cutoffId)}`, input));
  },

  async updateMetrics(id: string, input: MetricsInput): Promise<TrackingMutation> {
    return parseMutation(await httpClient.patch<unknown>(`${byId(id)}/metrics`, input));
  },

  /** Operator: sends an OPEN or CORRECTION_PENDING record to review once every cutoff is submitted. */
  async requestClosure(id: string): Promise<TrackingRecord> {
    return parseRecord(await httpClient.post<unknown>(`${byId(id)}/request-closure`));
  },

  /** Administrator: approves the closure; the record is locked. */
  async close(id: string): Promise<TrackingRecord> {
    return parseRecord(await httpClient.post<unknown>(`${byId(id)}/close`));
  },

  /** Administrator: returns a record in review (or closed) to the operator with a reason. */
  async returnForCorrection(id: string, reason: string): Promise<TrackingRecord> {
    return parseRecord(await httpClient.post<unknown>(`${byId(id)}/return-for-correction`, { reason }));
  },

  async listIndicators(id: string, signal?: AbortSignal): Promise<WellbeingIndicator[]> {
    return fetchAllPages(`${byId(id)}/wellbeing-indicators`, wellbeingIndicatorSchema, "los indicadores de bienestar", {}, signal);
  },

  async registerIndicator(
    id: string,
    input: { dimension: WellbeingDimension; indicator: WellbeingIndicatorKey; scale: WellbeingScale; value: WellbeingValue; notes?: string | null },
  ): Promise<WellbeingIndicator> {
    return parse(wellbeingIndicatorSchema, await httpClient.post<unknown>(`${byId(id)}/wellbeing-indicators`, input), "el indicador de bienestar");
  },

  async correctIndicator(
    id: string,
    indicatorId: string,
    input: { scale?: WellbeingScale; value?: WellbeingValue; notes?: string | null; reason?: WellbeingCorrectionReason },
  ): Promise<WellbeingIndicator> {
    return parse(
      wellbeingIndicatorSchema,
      await httpClient.patch<unknown>(`${byId(id)}/wellbeing-indicators/${enc(indicatorId)}`, input),
      "el indicador de bienestar",
    );
  },

  async getWellbeingFrequency(id: string, signal?: AbortSignal): Promise<WellbeingFrequency> {
    return parse(frequencySchema, await httpClient.get<unknown>(`${byId(id)}/wellbeing-frequency`, { signal }), "la periodicidad de bienestar");
  },

  /** Administrator: sets the measurement interval (1–12 months) before the first indicator. */
  async setWellbeingFrequency(id: string, months: number, reason: string): Promise<WellbeingFrequency> {
    return parse(
      frequencySchema,
      await httpClient.patch<unknown>(`${byId(id)}/wellbeing-frequency`, { months, reason }),
      "la periodicidad de bienestar",
    );
  },

  /** Paginated wellbeing indicator history of a beneficiary (`WELLBEING_VIEW`, Admin and Operator only). */
  async listBeneficiaryWellbeingHistory(
    beneficiaryId: string,
    query: WellbeingHistoryQuery,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams({
      page: String(query.page),
      limit: String(query.limit),
    });
    for (const key of ["periodId", "dimension", "indicator", "from", "to"] as const) {
      const value = query[key]?.trim();
      if (value) params.set(key, value);
    }
    return parsePage(
      wellbeingIndicatorSchema,
      await httpClient.get<unknown>(`/beneficiaries/${enc(beneficiaryId)}/wellbeing-indicators?${params}`, { signal }),
      "el historial de bienestar",
    );
  },

  /** Chronological audit history of one cutoff grade (`GET /tracking-records/:id/cutoff-grades/:cutoffId/history`). */
  async getCutoffGradeHistory(
    recordId: string,
    cutoffId: string,
    signal?: AbortSignal,
  ): Promise<CutoffHistory> {
    return parse(
      cutoffHistorySchema,
      await httpClient.get<unknown>(`${byId(recordId)}/cutoff-grades/${enc(cutoffId)}/history`, { signal }),
      "el historial del corte",
    );
  },
};
