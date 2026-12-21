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

  /** Active catalog activities, sorted by name with "Other" last. */
  catalog(signal?: AbortSignal): Promise<CatalogItem[]> {
    return fetchAllPages(`${ENDPOINT}/activity-catalog`, catalogItemSchema, "actividades del catálogo", {}, signal);
  },

  /** Creates the plan in DRAFT; 409 when its dates overlap another active plan of the beneficiary. */
  create(payload: CreatePlanPayload): Promise<unknown> {
    return httpClient.post<unknown>(ENDPOINT, payload);
  },
};
