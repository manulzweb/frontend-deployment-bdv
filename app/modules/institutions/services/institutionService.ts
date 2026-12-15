import { httpClient } from "~/shared/api/httpClient";
import type {
  Institution,
  InstitutionFilters,
  InstitutionPayload,
} from "../types/institution.types";

const ENDPOINT = "/ies";

export const institutionService = {
  getAll(filters?: InstitutionFilters): Promise<Institution[]> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.append("search", filters.search.trim());
    if (filters?.status) params.append("status", filters.status);

    const query = params.toString();
    return httpClient.get<Institution[]>(`${ENDPOINT}${query ? `?${query}` : ""}`);
  },

  getById(id: string): Promise<Institution> {
    return httpClient.get<Institution>(`${ENDPOINT}/${encodeURIComponent(id)}`);
  },

  create(data: InstitutionPayload): Promise<Institution> {
    return httpClient.post<Institution>(ENDPOINT, data);
  },

  update(id: string, data: Partial<InstitutionPayload>): Promise<Institution> {
    return httpClient.patch<Institution>(`${ENDPOINT}/${encodeURIComponent(id)}`, data);
  },
};
