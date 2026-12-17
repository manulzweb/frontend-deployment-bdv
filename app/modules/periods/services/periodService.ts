import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import type {
  AcademicPeriod,
  ExtendDeadlinePayload,
  PeriodFilters,
  PeriodIesConfig,
  PeriodPayload,
  PeriodIesFilters,
  ReopenPeriodPayload,
} from "../types/period.types";

const ENDPOINT = "/academic-periods";
const byId = (id: string) => `${ENDPOINT}/${encodeURIComponent(id)}`;

const iesOf = (periodId: string, iesId: string) =>
  `${byId(periodId)}/ies/${encodeURIComponent(iesId)}`;

const windowSchema = z.object({
  name: z.string().optional(),
  modelId: z.string().optional(),
  iesId: z.string().optional(),
  cutoffOrder: z.number().int().optional(),
  startDate: z.string(),
  endDate: z.string(),
});

const configSchema = z.object({
  id: z.string(),
  periodId: z.string(),
  iesId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  extendedDeadline: z.string().nullable(),
  extensionReason: z.string().nullable(),
  closedAt: z.string().nullable(),
  closingReason: z.string().nullable(),
  closureRequestedAt: z.string().nullable(),
  closureRequestedById: z.string().nullable(),
  closureRequestReason: z.string().nullable(),
  closed: z.boolean(),
});

const periodSchema = z.object({
  id: z.string().min(1),
  code: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  gradeDeadline: z.string(),
  gradeCutoffWindows: z.array(windowSchema),
  selfReportWindows: z.array(windowSchema),
  status: z.enum(["SCHEDULED", "OPEN", "CLOSED"]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const periodService = {
  async page(page: number, { search, status }: PeriodFilters, signal: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), limit: "15" });
    if (search?.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);
    const body = await httpClient.get<unknown>(`${ENDPOINT}?${params}`, { signal });
    return parsePage(periodSchema, body, "periodos");
  },

  /** Todos los periodos que cumplen los filtros: `GET /academic-periods` es paginado. */
  getAll(filters?: PeriodFilters): Promise<AcademicPeriod[]> {
    return fetchAllPages(ENDPOINT, periodSchema, "periodos", {
      search: filters?.search,
      status: filters?.status || undefined,
    });
  },

  async getById(id: string, signal?: AbortSignal): Promise<AcademicPeriod> {
    if (id === "." || id === ".." || id.length > 100) throw new ApiError(404, "Periodo no disponible.");
    return periodSchema.parse(await httpClient.get(byId(id), { signal }));
  },

  create(data: PeriodPayload): Promise<AcademicPeriod> {
    return httpClient.post<AcademicPeriod>(ENDPOINT, data);
  },

  update(id: string, data: Partial<PeriodPayload> & { reason?: string }): Promise<AcademicPeriod> {
    return httpClient.patch<AcademicPeriod>(byId(id), data);
  },

  open(id: string): Promise<AcademicPeriod> {
    return httpClient.post<AcademicPeriod>(`${byId(id)}/open`);
  },

  /** The reason is optional when closing the whole period. */
  close(id: string, reason?: string): Promise<AcademicPeriod> {
    return httpClient.post<AcademicPeriod>(`${byId(id)}/close`, reason ? { reason } : {});
  },

  /** Reopens a CLOSED period; a reason and a future grade deadline are required. */
  reopen(id: string, data: ReopenPeriodPayload): Promise<AcademicPeriod> {
    return httpClient.post<AcademicPeriod>(`${byId(id)}/reopen`, data);
  },

  /** Per-IES settings of a period. IES without settings are not listed. */
  async getIesConfigs(
    periodId: string,
    filters?: PeriodIesFilters,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (filters?.pendingClosure) params.append("pendingClosure", "true");
    params.append("page", String(filters?.page ?? 1));
    params.append("limit", String(filters?.limit ?? 100));

    const body = await httpClient.get<unknown>(`${byId(periodId)}/ies?${params}`, { signal });
    return parsePage(configSchema, body, "configuraciones de IES");
  },

  /** Compatibility with the shared notification cache. The screen uses getIesConfigs. */
  listIesConfigs(periodId: string, filters?: Pick<PeriodIesFilters, "pendingClosure">) {
    return fetchAllPages(`${byId(periodId)}/ies`, configSchema, "configuraciones de IES", {
      pendingClosure: filters?.pendingClosure ? "true" : undefined,
    });
  },

  async getIesConfig(periodId: string, iesId: string, signal: AbortSignal) {
    try {
      return configSchema.parse(await httpClient.get(iesOf(periodId, iesId), { signal }));
    } catch (error) {
      // Only called for a known period and an institution in the user's catalog.
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  extendDeadline(
    periodId: string,
    iesId: string,
    data: ExtendDeadlinePayload,
  ): Promise<PeriodIesConfig> {
    return httpClient.post<PeriodIesConfig>(
      `${iesOf(periodId, iesId)}/extend-deadline`,
      data,
    );
  },

  requestClosure(
    periodId: string,
    iesId: string,
    reason?: string,
  ): Promise<PeriodIesConfig> {
    return httpClient.post<PeriodIesConfig>(
      `${iesOf(periodId, iesId)}/request-closure`,
      reason ? { reason } : {},
    );
  },

  rejectClosure(
    periodId: string,
    iesId: string,
    reason: string,
  ): Promise<PeriodIesConfig> {
    return httpClient.post<PeriodIesConfig>(
      `${iesOf(periodId, iesId)}/reject-closure`,
      { reason },
    );
  },

  closeForIes(
    periodId: string,
    iesId: string,
    reason?: string,
  ): Promise<PeriodIesConfig> {
    return httpClient.post<PeriodIesConfig>(
      `${iesOf(periodId, iesId)}/close`,
      reason ? { reason } : {},
    );
  },
};
