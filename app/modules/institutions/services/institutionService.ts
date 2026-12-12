import { httpClient } from "~/shared/api/httpClient";
import type {
  Institution,
  InstitutionFilters,
  InstitutionFormValues,
} from "../types/institution.types";

export const institutionService = {
  getAll(filters?: InstitutionFilters): Promise<Institution[]> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.append("search", filters.search.trim());
    if (filters?.status) params.append("status", filters.status);

    const query = params.toString();
    return httpClient.get<Institution[]>(`/institutions${query ? `?${query}` : ""}`);
  },

  getById(id: string): Promise<Institution> {
    return httpClient.get<Institution>(`/institutions/${id}`);
  },

  create(data: InstitutionFormValues): Promise<Institution> {
    return httpClient.post<Institution>("/institutions", data);
  },

  update(id: string, data: Partial<InstitutionFormValues>): Promise<Institution> {
    return httpClient.patch<Institution>(`/institutions/${id}`, data);
  },
};
