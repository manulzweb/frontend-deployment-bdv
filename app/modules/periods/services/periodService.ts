import { httpClient } from "~/shared/api/httpClient";
import type {
  AcademicPeriod,
  ExtendDeadlinePayload,
  PeriodFilters,
  PeriodIesConfig,
  PeriodPayload,
} from "../types/period.types";

const ENDPOINT = "/academic-periods";
const byId = (id: string) => `${ENDPOINT}/${encodeURIComponent(id)}`;

export const periodService = {
  getAll(filters?: PeriodFilters): Promise<AcademicPeriod[]> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.append("search", filters.search.trim());
    if (filters?.status) params.append("status", filters.status);

    const query = params.toString();
    return httpClient.get<AcademicPeriod[]>(`${ENDPOINT}${query ? `?${query}` : ""}`);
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
