import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";

const ENDPOINT = "/condonation-plans";

export const PLAN_STATUSES = [
  "DRAFT", "IN_REVIEW", "APPROVED", "REJECTED", "IN_PROGRESS", "REPORT_SUBMITTED", "COMPLETED", "PARTIAL", "NOT_COMPLETED",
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

/** `GET /condonation-plans/:id` (`planDetailResponseSchema`): the plan with its activities, hours and evidence count. */
const planDetailSchema = planSchema.extend({
  objectives: z.string(),
  description: z.string().nullable(),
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
  progress: z.object({ completedHours: z.number(), totalIntensityHours: z.number(), completionPercentage: z.number() }),
  evidenceCounts: z.object({ PENDING: z.number().int(), ACCEPTED: z.number().int(), REJECTED: z.number().int() }),
});
export type CondonationPlanDetail = z.infer<typeof planDetailSchema>;

function parseDetail(body: unknown): CondonationPlanDetail {
  const parsed = planDetailSchema.safeParse(body);
  if (!parsed.success) throw new Error("La respuesta del plan de condonación no tiene el formato esperado.");
  return parsed.data;
}

/** An item of `GET /condonation-plans/activity-catalog`; "Other" (`isOther`) needs a description. */
const catalogItemSchema = z.object({ id: z.string().min(1), name: z.string(), isOther: z.boolean() });
export type CatalogItem = z.infer<typeof catalogItemSchema>;

/** Body of `POST /condonation-plans` (`createPlanSchema`): a DRAFT plan for a beneficiary. */
export interface CreatePlanPayload {
  beneficiaryId: string;
  periodId: string;
  modality: string;
  year: number;
  objectives: string;
  description?: string;
  durationValue: number;
  durationUnit: DurationUnit;
  startDate: string;
  endDate: string;
  activities: { catalogItemId: string; description?: string; committedHours: number }[];
}

/** Body of `PATCH /condonation-plans/:id` (`updatePlanSchema`): the plan content without the beneficiary. */
export type UpdatePlanPayload = Partial<Omit<CreatePlanPayload, "beneficiaryId">>;

export interface PlanQuery {
  year: number;
  iesId?: string;
}

function filtersOf({ year, iesId }: PlanQuery): Record<string, string | undefined> {
  return { year: String(year), iesId: iesId || undefined };
}

export const planService = {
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
   * Corrects a DRAFT or REJECTED plan (`PATCH /condonation-plans/:id`); `activities` replaces the
   * whole list and the beneficiary never changes. 409 when the plan is locked by its status.
   */
  async update(id: string, changes: UpdatePlanPayload): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.patch<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}`, changes));
  },

  /**
   * Sends a DRAFT or REJECTED plan to review (`POST /condonation-plans/:id/submit`, F9 step 3): the
   * plan locks and keeps a version. 409 when its dates overlap another active plan.
   */
  async submit(id: string): Promise<CondonationPlanDetail> {
    return parseDetail(await httpClient.post<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}/submit`));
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
