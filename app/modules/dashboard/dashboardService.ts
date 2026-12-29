import { statusLabel } from "~/modules/students/constants/status";
import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";
import { cached } from "~/shell/data";
import { getProgramStats, type ProgramStats } from "./programStatsService";

/** Beneficiary statuses of section 5.1 of the functional design, in the order the program lives them. */
export const BENEFICIARY_STATUSES = [
  { value: "ACTIVE", label: "Activos", tone: "--chart-2" },
  { value: "DEFERRED", label: "Aplazados", tone: "--chart-4" },
  { value: "SUSPENDED", label: "Congelados", tone: "--chart-5" },
  { value: "WITHDRAWN", label: "Retirados", tone: "--chart-6" },
  { value: "GRADUATED", label: "Condonados", tone: "--chart-3" },
] as const;
export type BeneficiaryStatus = (typeof BENEFICIARY_STATUSES)[number]["value"];

export interface DashboardFilters {
  periodId?: string;
  iesId?: string;
  programId?: string;
  cohortYear?: number;
  sex?: "FEMALE" | "MALE" | "OTHER" | "NOT_REPORTED";
}

const dashboardAnalyticsSchema = z.object({
  beneficiaries: z.object({
    total: z.number(),
    active: z.number(),
    byStatus: z.record(z.string(), z.number()),
  }),
  tracking: z.object({
    total: z.number(),
    closed: z.number(),
    pending: z.number(),
    completionPct: z.number(),
    normalizedGrade: z.number().nullable(),
    attendancePct: z.number().nullable(),
    passed: z.number(),
    atRisk: z.number(),
    failed: z.number(),
  }),
  risk: z.object({
    high: z.number(),
    withoutData: z.number(),
    byLevel: z.record(z.string(), z.number()),
    byDimension: z.record(z.string(), z.record(z.string(), z.number())),
  }),
  plans: z.object({
    total: z.number(),
    inProgress: z.number(),
    pendingReview: z.number(),
  }),
  byInstitution: z.array(
    z.object({
      iesId: z.string(),
      name: z.string(),
      beneficiaries: z.number(),
      highRisk: z.number(),
      pendingTracking: z.number(),
    }),
  ),
  byProgram: z.array(
    z.object({
      programId: z.string(),
      name: z.string(),
      beneficiaries: z.number(),
      highRisk: z.number(),
      pendingTracking: z.number(),
    }),
  ),
});
export type DashboardAnalytics = z.infer<typeof dashboardAnalyticsSchema>;

/** Aggregates only stored beneficiary/tracking/risk/plan values; the API applies the user's data scope. */
export async function loadDashboardAnalytics(
  filters: DashboardFilters = {},
  signal?: AbortSignal,
): Promise<DashboardAnalytics> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value !== undefined && value !== "") params.set(key, String(value));
  const body = await httpClient.get<unknown>(
    `/dashboard/analytics${params.size ? `?${params}` : ""}`,
    { signal },
  );
  return dashboardAnalyticsSchema.parse(body);
}

export function loadCachedDashboardAnalytics(
  filters: DashboardFilters,
  force = false,
) {
  return cached(
    `dashboard-analytics:${JSON.stringify(filters)}`,
    () => loadDashboardAnalytics(filters),
    force,
  );
}

const metaOnly = z.object({ meta: z.object({ total: z.number().int() }) });

/** A one-row page gives the total without downloading records. */
async function countBeneficiaries(
  filters: Record<string, string>,
): Promise<number> {
  const params = new URLSearchParams({ ...filters, page: "1", limit: "1" });
  return metaOnly.parse(
    await httpClient.get<unknown>(`/beneficiaries?${params}`),
  ).meta.total;
}

/** Runs the tasks a few at a time: eight parallel counts were enough to trip the API rate limit. */
async function limited<T>(
  tasks: Array<() => Promise<T>>,
  concurrency = 3,
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
      while (next < tasks.length) {
        const index = next++;
        results[index] = await tasks[index]();
      }
    }),
  );
  return results;
}

export interface StatusCounts {
  total: number;
  byStatus: Record<BeneficiaryStatus, number>;
}

export function loadStatusCounts(
  iesId?: string,
  force = false,
): Promise<StatusCounts> {
  const scope = iesId ? { iesId } : ({} as Record<string, string>);
  return cached(
    `beneficiary-counts:${iesId ?? "all"}`,
    async () => {
      const [total, ...counts] = await limited([
        () => countBeneficiaries(scope),
        ...BENEFICIARY_STATUSES.map(
          ({ value }) =>
            () =>
              countBeneficiaries({ ...scope, status: value }),
        ),
      ]);
      const byStatus = Object.fromEntries(
        BENEFICIARY_STATUSES.map(({ value }, index) => [value, counts[index]]),
      ) as Record<BeneficiaryStatus, number>;
      return { total, byStatus };
    },
    force,
  );
}

export function loadProgramStats(force = false): Promise<ProgramStats> {
  return cached("program-stats", () => getProgramStats(), force);
}

const programSchema = z.object({
  id: z.string(),
  iesId: z.string(),
  ies: z.object({ id: z.string(), name: z.string() }),
  name: z.string(),
  active: z.boolean(),
  beneficiaryCount: z.number().int(),
});
export type ProgramSummary = z.infer<typeof programSchema>;

/** Every program in the user's scope (a short catalog: an IES has tens of programs, not thousands). */
export function loadPrograms(force = false): Promise<ProgramSummary[]> {
  return cached(
    "programs:all",
    () => fetchAllPages("/programs", programSchema, "programas"),
    force,
  );
}

export interface IesDistribution {
  iesId: string;
  name: string;
  active: number;
  inactive: number;
  beneficiaries: number;
}

export function distributionByIes(
  programs: ProgramSummary[],
): IesDistribution[] {
  const map = new Map<string, IesDistribution>();
  for (const program of programs) {
    const row = map.get(program.iesId) ?? {
      iesId: program.iesId,
      name: program.ies.name,
      active: 0,
      inactive: 0,
      beneficiaries: 0,
    };
    if (program.active) row.active++;
    else row.inactive++;
    row.beneficiaries += program.beneficiaryCount;
    map.set(program.iesId, row);
  }
  return [...map.values()].sort(
    (a, b) => b.beneficiaries - a.beneficiaries || b.active - a.active,
  );
}
