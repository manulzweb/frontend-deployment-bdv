import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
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
  /** Todos los periodos que cumplen los filtros: `GET /academic-periods` es paginado. */
  getAll(filters?: PeriodFilters): Promise<AcademicPeriod[]> {
    return fetchAllPages(ENDPOINT, periodSchema, "periodos", {
      search: filters?.search,
      status: filters?.status || undefined,
    });
  },

  getById(id: string): Promise<AcademicPeriod> {
    return httpClient.get<AcademicPeriod>(byId(id));
  },

  create(data: PeriodPayload): Promise<AcademicPeriod> {
    return httpClient.post<AcademicPeriod>(ENDPOINT, data);
  },

  update(id: string, data: Partial<PeriodPayload>): Promise<AcademicPeriod> {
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
  ) {
    const params = new URLSearchParams();
    if (filters?.pendingClosure) params.append("pendingClosure", "true");
    params.append("page", String(filters?.page ?? 1));
    params.append("limit", String(filters?.limit ?? 100));

    const body = await httpClient.get<unknown>(`${byId(periodId)}/ies?${params}`);
    return parsePage(configSchema, body, "configuraciones de IES");
  },

  listIesConfigs(periodId: string, filters?: Pick<PeriodIesFilters, "pendingClosure">) {
    return fetchAllPages(`${byId(periodId)}/ies`, configSchema, "configuraciones de IES", {
      pendingClosure: filters?.pendingClosure ? "true" : undefined,
    });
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
