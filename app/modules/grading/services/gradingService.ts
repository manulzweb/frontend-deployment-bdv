import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import {
  AVERAGE_TYPES, ENGLISH_MODES, GRADE_TYPES, MISSING_CUTOFF_POLICIES, MODEL_TYPES, OPERATORS,
  PERIODICITIES, RISK_DIMENSIONS, RISK_LEVELS, SINGLE_MODES, VERSION_STATUSES,
  type AssignmentPayload, type CreateModelPayload, type GradingAssignment, type GradingModel,
  type GradingModelVersion, type GradingTemplate, type ModelFilters, type PeriodOption,
  type ProgramOption, type UpdateVersionPayload,
} from "../types/grading.types";

const versionSummarySchema = z.object({
  id: z.string(),
  version: z.number().int(),
  status: z.enum(VERSION_STATUSES),
  publishedAt: z.string().nullable(),
  createdAt: z.string(),
});

const modelHeaderSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  modelType: z.enum(MODEL_TYPES),
  active: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const modelSchema = modelHeaderSchema.extend({ versions: z.array(versionSummarySchema) });

const cutoffConfigSchema = z.object({
  gradeType: z.enum(GRADE_TYPES),
  projectProgress: z.boolean().nullable().default(null),
  missingCutoffPolicy: z.enum(MISSING_CUTOFF_POLICIES).default("EXCLUDE"),
});

const singleGradeConfigSchema = z.object({
  mode: z.enum(SINGLE_MODES),
  averageType: z.enum(AVERAGE_TYPES).nullable().optional(),
});

const componentSchema = z.object({
  name: z.string(),
  weightPct: z.number().nullable().default(null),
  required: z.boolean().default(true),
});

const promotionRuleSchema = z.object({
  indicator: z.string(),
  operator: z.enum(OPERATORS),
  value: z.number(),
  blocking: z.boolean().default(true),
});

const riskRuleSchema = z.object({
  dimension: z.enum(RISK_DIMENSIONS),
  indicator: z.string(),
  operator: z.enum(OPERATORS),
  value: z.number(),
  level: z.enum(RISK_LEVELS),
  weight: z.number().nullable().default(null),
});

const contentSchema = z.object({
  scaleMin: z.number(),
  scaleMax: z.number(),
  decimals: z.number().int().default(1),
  passingGrade: z.number(),
  riskThreshold: z.number().nullable().default(null),
  periodicity: z.enum(PERIODICITIES),
  tracksAttendance: z.boolean().default(false),
  minAttendancePct: z.number().nullable().default(null),
  englishMode: z.enum(ENGLISH_MODES).default("NOT_APPLICABLE"),
  englishPassingGrade: z.number().nullable().default(null),
  tracksMerits: z.boolean().default(false),
  tracksFailedSubjects: z.boolean().default(false),
  maxFailedSubjects: z.number().int().nullable().default(null),
  cutoffConfig: cutoffConfigSchema.nullable().default(null),
  singleGradeConfig: singleGradeConfigSchema.nullable().default(null),
  components: z.array(componentSchema),
  promotionRules: z.array(promotionRuleSchema).default([]),
  riskRules: z.array(riskRuleSchema).default([]),
});

const versionSchema = contentSchema.extend({
  id: z.string(),
  model: modelHeaderSchema,
  version: z.number().int(),
  sourceVersionId: z.string().nullable(),
  status: z.enum(VERSION_STATUSES),
  publishedById: z.string().nullable(),
  publishedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  components: z.array(componentSchema.extend({ id: z.string(), position: z.number().int() })),
  promotionRules: z.array(promotionRuleSchema.extend({ id: z.string() })),
  riskRules: z.array(riskRuleSchema.extend({ id: z.string() })),
});

const templateSchema = z.object({
  key: z.string(),
  title: z.string(),
  description: z.string(),
  body: contentSchema.extend({
    code: z.string(),
    name: z.string(),
    modelType: z.enum(MODEL_TYPES),
  }),
});

const assignmentSchema = z.object({
  id: z.string(),
  iesId: z.string(),
  programId: z.string().nullable(),
  versionId: z.string(),
  fromPeriodId: z.string(),
  toPeriodId: z.string().nullable(),
  reason: z.string().nullable(),
  registeredById: z.string(),
  registeredAt: z.string(),
});

const periodOptionSchema = z.object({
  id: z.string(),
  code: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  status: z.enum(["SCHEDULED", "OPEN", "CLOSED"]),
});

const programOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  active: z.boolean(),
});

/** Validates a single object response; a mismatch becomes a readable error. */
function parseOne<T extends z.ZodTypeAny>(schema: T, body: unknown, recurso: string): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(0, `La respuesta de ${recurso} no tiene el formato esperado.`, parsed.error.issues);
  }
  return parsed.data;
}

const enc = encodeURIComponent;

export const gradingService = {
  /** Catalog page with server-side search and type filter. */
  async listModels(filters: ModelFilters = {}, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(filters.page ?? 1), limit: String(filters.limit ?? 20) });
    if (filters.search?.trim()) params.append("search", filters.search.trim().slice(0, 150));
    if (filters.modelType) params.append("modelType", filters.modelType);
    const body = await httpClient.get<unknown>(`/grading-models?${params}`, { signal });
    return parsePage(modelSchema, body, "modelos de calificación");
  },

  /** Every model (small catalog): used to resolve version names and choose published versions. */
  async listAllModels(): Promise<GradingModel[]> {
    return fetchAllPages("/grading-models", modelSchema, "modelos de calificación");
  },

  async getModel(id: string, signal?: AbortSignal): Promise<GradingModel> {
    return parseOne(modelSchema, await httpClient.get<unknown>(`/grading-models/${enc(id)}`, { signal }), "el modelo");
  },

  async getVersion(id: string, signal?: AbortSignal): Promise<GradingModelVersion> {
    return parseOne(versionSchema, await httpClient.get<unknown>(`/grading-model-versions/${enc(id)}`, { signal }), "la versión");
  },

  async listTemplates(): Promise<GradingTemplate[]> {
    return fetchAllPages("/grading-model-templates", templateSchema, "plantillas");
  },

  /** Creates the model and its version 1 in DRAFT. */
  async createModel(payload: CreateModelPayload): Promise<GradingModel> {
    return parseOne(modelSchema, await httpClient.post<unknown>("/grading-models", payload), "el modelo");
  },

  /** Replaces the whole content of a DRAFT version (409 if already published). */
  async updateVersion(id: string, payload: UpdateVersionPayload): Promise<GradingModelVersion> {
    return parseOne(versionSchema, await httpClient.patch<unknown>(`/grading-model-versions/${enc(id)}`, payload), "la versión");
  },

  async publishVersion(id: string): Promise<GradingModelVersion> {
    return parseOne(versionSchema, await httpClient.post<unknown>(`/grading-model-versions/${enc(id)}/publish`), "la versión");
  },

  /** One page of assignments of an IES, most recent first. */
  async listAssignments(iesId: string, page = 1, limit = 20, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    const body = await httpClient.get<unknown>(`/ies/${enc(iesId)}/grading-model-assignments?${params}`, { signal });
    return parsePage(assignmentSchema, body, "asignaciones");
  },

  async createAssignment(iesId: string, payload: AssignmentPayload): Promise<GradingAssignment> {
    return parseOne(assignmentSchema, await httpClient.post<unknown>(`/ies/${enc(iesId)}/grading-model-assignments`, payload), "la asignación");
  },

  async listPeriods(): Promise<PeriodOption[]> {
    return fetchAllPages("/academic-periods", periodOptionSchema, "periodos");
  },

  async listPrograms(iesId: string): Promise<ProgramOption[]> {
    return fetchAllPages("/programs", programOptionSchema, "programas", { iesId });
  },
};
