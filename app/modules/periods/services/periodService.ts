import { httpClient } from "~/shared/api/httpClient";
import type {
  AcademicPeriod,
  PeriodExtension,
  PeriodExtensionPayload,
  PeriodFilters,
  PeriodFormValues,
} from "../types/period.types";

export const periodService = {
  getAll(filters?: PeriodFilters): Promise<AcademicPeriod[]> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.append("search", filters.search.trim());
    if (filters?.status) params.append("status", filters.status);

    const query = params.toString();
    return httpClient.get<AcademicPeriod[]>(
      `/periods${query ? `?${query}` : ""}`,
    );
  },

  getById(id: string): Promise<AcademicPeriod> {
    return httpClient.get<AcademicPeriod>(`/periods/${id}`);
  },

  create(data: PeriodFormValues): Promise<AcademicPeriod> {
    return httpClient.post<AcademicPeriod>("/periods", data);
  },

  update(id: string, data: Partial<PeriodFormValues>): Promise<AcademicPeriod> {
    return httpClient.patch<AcademicPeriod>(`/periods/${id}`, data);
  },

  open(id: string): Promise<AcademicPeriod> {
    return httpClient.patch<AcademicPeriod>(`/periods/${id}/open`);
  },

  close(id: string): Promise<AcademicPeriod> {
    return httpClient.patch<AcademicPeriod>(`/periods/${id}/close`);
  },

  extendDeadline(
    id: string,
    data: PeriodExtensionPayload,
  ): Promise<PeriodExtension> {
    return httpClient.post<PeriodExtension>(`/periods/${id}/extensions`, data);
  },
};
