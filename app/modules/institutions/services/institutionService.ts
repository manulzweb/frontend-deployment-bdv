import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import type {
  Institution,
  InstitutionFilters,
  InstitutionPayload,
  InstitutionUpdatePayload,
} from "../types/institution.types";

const ENDPOINT = "/ies";
const institutionSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  taxId: z.string(),
  contactInfo: z
    .object({
      contactName: z.string().optional(),
      email: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      website: z.string().optional(),
    })
    .nullable()
    .transform((contact) => contact ?? {}),
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const institutionService = {
  async getPage(page: number, filters: InstitutionFilters, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    if (filters.status) params.set("status", filters.status);
    return parsePage(institutionSchema, await httpClient.get<unknown>(`${ENDPOINT}?${params}`, { signal }), "instituciones");
  },

  /** Todas las IES que cumplen los filtros: `GET /ies` es paginado. */
  getAll(filters?: InstitutionFilters): Promise<Institution[]> {
    return fetchAllPages(ENDPOINT, institutionSchema, "instituciones", {
      search: filters?.search,
      status: filters?.status || undefined,
    });
  },

  /** The IES of an operator or a student: only its id and name. */
  getMine(): Promise<{ id: string; name: string }> {
    return httpClient.get<unknown>(`${ENDPOINT}/mine`).then(body => institutionSchema.pick({ id: true, name: true }).parse(body));
  },

  getById(id: string, signal?: AbortSignal): Promise<Institution> {
    return httpClient.get<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}`, { signal }).then(body => institutionSchema.parse(body));
  },

  create(data: InstitutionPayload): Promise<Institution> {
    return httpClient.post<unknown>(ENDPOINT, data).then(body => institutionSchema.parse(body));
  },

  update(id: string, data: InstitutionUpdatePayload): Promise<Institution> {
    return httpClient.patch<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}`, data).then(body => institutionSchema.parse(body));
  },
};
