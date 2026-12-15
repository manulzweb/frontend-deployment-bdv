import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";
import type {
  AcademicPeriod,
  ExtendDeadlinePayload,
  PeriodFilters,
  PeriodIesConfig,
  PeriodPayload,
} from "../types/period.types";

const ENDPOINT = "/academic-periods";
const byId = (id: string) => `${ENDPOINT}/${encodeURIComponent(id)}`;

const windowSchema = z.object({
  name: z.string().optional(),
  cutoffOrder: z.number().int().optional(),
  startDate: z.string(),
  endDate: z.string(),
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

  extendDeadline(
    periodId: string,
    iesId: string,
    data: ExtendDeadlinePayload,
  ): Promise<PeriodIesConfig> {
    return httpClient.post<PeriodIesConfig>(
      `${byId(periodId)}/ies/${encodeURIComponent(iesId)}/extend-deadline`,
      data,
    );
  },
};
