import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";

const ENDPOINT = "/condonation-plans";

export const PLAN_STATUSES = [
  "DRAFT", "IN_REVIEW", "APPROVED", "REJECTED", "RETURNED", "CORRECTED", "IN_PROGRESS", "REPORT_SUBMITTED", "COMPLETED", "PARTIAL", "NOT_COMPLETED", "ANNULLED",
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const DURATION_UNITS = ["HOURS", "DAYS", "WEEKS", "MONTHS"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

/** A plan as `GET /condonation-plans` lists it (`planSummaryResponseSchema`); only the fields the list shows. */
const planSchema = z.object({
  id: z.string().min(1),
  iesId: z.string().min(1),
  beneficiaryId: z.string().min(1),
  periodId: z.string().min(1),
  modality: z.string(),
  year: z.number().int(),
  durationValue: z.number(),
  durationUnit: z.enum(DURATION_UNITS),
  intensityHours: z.number().nullable(),
  startDate: z.string(),
  endDate: z.string(),
  status: z.enum(PLAN_STATUSES),
  version: z.number().int(),
});
export type CondonationPlan = z.infer<typeof planSchema>;

export const TRAFFIC_LIGHTS = ["GREEN", "YELLOW", "RED"] as const;
export type TrafficLight = (typeof TRAFFIC_LIGHTS)[number];

/** Executed hours against the committed ones; the percentage may pass 100. */
const progressSchema = z.object({ completedHours: z.number(), totalIntensityHours: z.number(), completionPercentage: z.number() });
export type PlanProgress = z.infer<typeof progressSchema>;

/** `GET /condonation-plans/:id` (`planDetailResponseSchema`): the plan with its activities, hours and evidence count. */
const planDetailSchema = planSchema.extend({
  observations: z.string().nullable(),
  isLocked: z.boolean(),
  reviewNotes: z.string().nullable(),
  rejectionCount: z.number().int(),
  trafficLight: z.enum(TRAFFIC_LIGHTS).nullable(),
  approvedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  activities: z.array(z.object({
    id: z.string().min(1),
    catalogItemId: z.string().min(1),
    description: z.string().nullable(),
    committedHours: z.number(),
  })),
  progress: progressSchema,
  evidenceCounts: z.object({ PENDING: z.number().int(), ACCEPTED: z.number().int(), REJECTED: z.number().int() }),
});
export type CondonationPlanDetail = z.infer<typeof planDetailSchema>;

function parseDetail(body: unknown): CondonationPlanDetail {
  const parsed = planDetailSchema.safeParse(body);
  if (!parsed.success) throw new Error("La respuesta del plan de condonación no tiene el formato esperado.");
  return parsed.data;
}

/** The plan as it was sent to review (`planContentResponseSchema`). */
const versionContentSchema = z.object({
  periodId: z.string(),
  modality: z.string(),
  year: z.number().int(),
  observations: z.string().nullable(),
  durationValue: z.number(),
  durationUnit: z.enum(DURATION_UNITS),
  intensityHours: z.number(),
  startDate: z.string(),
  endDate: z.string(),
  activities: z.array(z.object({ catalogItemId: z.string(), description: z.string().nullable(), committedHours: z.number() })),
});
export type PlanVersionContent = z.infer<typeof versionContentSchema>;

/** An item of `GET /condonation-plans/:id/versions`: one submission to review and its outcome. */
const versionSchema = z.object({
  id: z.string().min(1),
  version: z.number().int(),
  /** IN_REVIEW until reviewed, then APPROVED or REJECTED. */
  status: z.enum(PLAN_STATUSES),
  /** The reviewer's comment, or the rejection observations. */
  comment: z.string().nullable(),
  /** `null` for versions saved before the snapshot existed. */
  content: versionContentSchema.nullable(),
  submittedById: z.string().min(1),
  submittedAt: z.string(),
});
export type PlanVersion = z.infer<typeof versionSchema>;

/** An item of `GET /condonation-plans/activity-catalog`; "Other" (`isOther`) needs a description. */
const catalogItemSchema = z.object({ id: z.string().min(1), name: z.string(), isOther: z.boolean() });
export type CatalogItem = z.infer<typeof catalogItemSchema>;

/** Body of `POST /condonation-plans` (`createPlanSchema`): a DRAFT plan for a beneficiary. */
export interface CreatePlanPayload {
  beneficiaryId: string;
  periodId: string;
  modality: string;
  year: number;
  /** Free text; left out when empty (the backend refuses an empty text). */
  observations?: string;
  durationValue: number;
  durationUnit: DurationUnit;
  startDate: string;
  endDate: string;
  activities: { catalogItemId: string; description?: string; committedHours: number }[];
}

/** Body of `PATCH /condonation-plans/:id` (`updatePlanSchema`): the plan content without the beneficiary. */
export type UpdatePlanPayload = Partial<Omit<CreatePlanPayload, "beneficiaryId">>;

export type ReviewDecision = "APPROVE" | "REJECT";

/** Result of the final evaluation (F9 step 8); the backend sets the traffic light from it. */
export const EVALUATION_RESULTS = ["COMPLETED", "PARTIAL", "NOT_COMPLETED"] as const;
export type EvaluationResult = (typeof EVALUATION_RESULTS)[number];

/** Body of `POST /condonation-plans/:id/activities` (`recordExecutionSchema`): one activity carried out. */
export interface RecordExecutionPayload {
  /** A committed activity of the plan (`activities[].id`), not the catalog item. */
  planActivityId: string;
  /** `YYYY-MM-DD`. */
  executedOn: string;
  /** Positive, at most 2000 and two decimals. */
  hours: number;
  description: string;
}

/** `executionResponseSchema`: the execution and the plan progress after it. */
const executionSchema = z.object({
  id: z.string().min(1),
  planId: z.string().min(1),
  planActivityId: z.string().min(1),
  executedOn: z.string(),
  hours: z.number(),
  description: z.string(),
  createdAt: z.string(),
  progress: progressSchema,
});
export type PlanExecution = z.infer<typeof executionSchema>;

/** Filters of `GET /condonation-plans` (`planQuerySchema`); the backend narrows them to the user scope. */
export interface PlanQuery {
  /** Every year when left out (e.g. all the plans waiting for review). */
  year?: number;
  iesId?: string;
  status?: PlanStatus;
  periodId?: string;
  beneficiaryId?: string;
}

function filtersOf({ year, iesId, status, periodId, beneficiaryId }: PlanQuery): Record<string, string | undefined> {
  return {
    year: year === undefined ? undefined : String(year), iesId: iesId || undefined, status: status || undefined,
    periodId: periodId || undefined, beneficiaryId: beneficiaryId || undefined,
  };
}

const closureSchema = z.object({
  planId: z.string(), beneficiaryId: z.string(), periodId: z.string(), approvedById: z.string(),
  issuedAt: z.string(), reason: z.string(), completedHours: z.number(), committedHours: z.number(),
  acceptedEvidences: z.number().int(), status: z.literal("GRADUATED"), cause: z.literal("CONDONATION"),
});
export type PlanClosure = z.infer<typeof closureSchema>;
const reopeningSchema = z.object({
  planId: z.string(), beneficiaryId: z.string(), reopenedById: z.string(), reopenedAt: z.string(),
  reason: z.string(), status: z.literal("GRADUATED"), cause: z.literal("GRADUATION"),
});
const reasonSchema = z.string().trim().min(1).max(500);

export const planService = {
  async closure(id: string, signal?: AbortSignal) {
    return closureSchema.parse(await httpClient.get(`${ENDPOINT}/${encodeURIComponent(id)}/closure`, { signal, cache: "no-store" }));
  },

  async close(id: string, reason: string, requirementsVerified: true) {
    return closureSchema.parse(await httpClient.post(`${ENDPOINT}/${encodeURIComponent(id)}/close`, {
      reason: reasonSchema.parse(reason), requirementsVerified,
    }));
  },

  async reopen(id: string, reason: string) {
    return reopeningSchema.parse(await httpClient.post(`${ENDPOINT}/${encodeURIComponent(id)}/reopen`, { reason: reasonSchema.parse(reason) }));
  },

  async annul(id: string, reason: string) {
    return parseDetail(await httpClient.post(`${ENDPOINT}/${encodeURIComponent(id)}/annul`, { reason: reasonSchema.parse(reason) }));
  },

  /** One page of plans of the user scope, newest first; the backend limits an operator to its IES. */
  async page(query: PlanQuery & { page: number; limit: number }, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
    for (const [key, value] of Object.entries(filtersOf(query))) if (value) params.set(key, value);
    return parsePage(planSchema, await httpClient.get<unknown>(`${ENDPOINT}?${params}`, { signal }), "planes de condonación");
  },

  /** Every plan matching the filters, for filters the backend does not offer (the program). */
  all(query: PlanQuery, signal?: AbortSignal): Promise<CondonationPlan[]> {
    return fetchAllPages(ENDPOINT, planSchema, "planes de condonación", filtersOf(query), signal);
  },

  /** One plan of the user scope with its committed activities and consolidated hours; 404 outside the scope. */
  async getById(id: string, signal?: AbortSignal): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.get<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}`, { signal }));
  },

  /**
   * Corrects a draft or a rejected plan (`PATCH /condonation-plans/:id`); `activities` replaces the
   * whole list and the beneficiary never changes. 409 when the plan is locked by its status.
   */
  async update(id: string, changes: UpdatePlanPayload): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.patch<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}`, changes));
  },

  /**
   * Sends a draft or a rejected plan to review (`POST /condonation-plans/:id/submit`, F9 step 3): the
   * plan locks and keeps a version. 409 when its dates overlap another active plan.
   */
  async submit(id: string): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/submit`));
  },

  /**
   * Approves or rejects a plan in review (`POST /condonation-plans/:id/review`, F9 step 4). A
   * rejection needs observations and reopens the plan for the operator.
   */
  async review(id: string, decision: ReviewDecision, observations?: string): Promise<CondonationPlanDetail> {
    const body = { decision, ...(observations?.trim() && { observations: observations.trim() }) };
    return parseDetail(await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/review`, body));
  },

  /** The operator returns a REJECTED or CORRECTED plan to its student, with what to correct. */
  async returnToStudent(id: string, observations: string): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/return`, { observations: observations.trim() }));
  },

  /** The student answers a RETURNED plan; it goes back to the operator (CORRECTED). */
  async submitCorrection(id: string, observations: string): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/submit-correction`, { observations: observations.trim() }));
  },

  /**
   * Evaluates the report of a REPORT_SUBMITTED plan (`POST /condonation-plans/:id/evaluate`, F9 step 8):
   * COMPLETED (green), PARTIAL (yellow) or NOT_COMPLETED (red). Closes the plan.
   */
  async evaluate(id: string, result: EvaluationResult, observations?: string): Promise<CondonationPlanDetail> {
    const body = { result, ...(observations?.trim() && { observations: observations.trim() }) };
    return parseDetail(await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/evaluate`, body));
  },

  /**
   * Presents the activity report of an IN_PROGRESS plan (`POST /condonation-plans/:id/submit-report`,
   * F9 phase 2): the plan moves to REPORT_SUBMITTED and no more activities can be recorded.
   */
  async submitReport(id: string): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/submit-report`));
  },

  /**
   * Records an activity carried out on an APPROVED or IN_PROGRESS plan (F9 step 6); the first one
   * moves the plan to IN_PROGRESS. Returns the consolidated hours for the progress bar. 409 in any
   * other status, 404 when the activity is not one the plan committed to.
   */
  async recordExecution(id: string, payload: RecordExecutionPayload): Promise<PlanExecution> {
    const body = await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/activities`, payload);
    const parsed = executionSchema.safeParse(body);
    if (!parsed.success) throw new Error("La respuesta del registro de la actividad no tiene el formato esperado.");
    return parsed.data;
  },

  /**
   * Every submission of the plan to review, newest first (`GET /condonation-plans/:id/versions`):
   * an immutable copy of what was sent with the outcome of its review.
   */
  versions(id: string, signal?: AbortSignal): Promise<PlanVersion[]> {
    return fetchAllPages(`${ENDPOINT}/${encodeURIComponent(id)}/versions`, versionSchema, "versiones del plan", {}, signal);
  },

  /** Active catalog activities, sorted by name with "Other" last. */
  catalog(signal?: AbortSignal): Promise<CatalogItem[]> {
    return fetchAllPages(`${ENDPOINT}/activity-catalog`, catalogItemSchema, "actividades del catálogo", {}, signal);
  },

  /** Creates the plan in DRAFT; 409 when its dates overlap another active plan of the beneficiary. */
  create(payload: CreatePlanPayload): Promise<unknown> {
    return httpClient.post<unknown>(ENDPOINT, payload);
  },
};
