import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";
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
  /** Todas las IES que cumplen los filtros: `GET /ies` es paginado. */
  getAll(filters?: InstitutionFilters): Promise<Institution[]> {
    return fetchAllPages(ENDPOINT, institutionSchema, "instituciones", {
      search: filters?.search,
      status: filters?.status || undefined,
    });
  },

  getById(id: string): Promise<Institution> {
    return httpClient.get<Institution>(`${ENDPOINT}/${encodeURIComponent(id)}`);
  },

  create(data: InstitutionPayload): Promise<Institution> {
    return httpClient.post<Institution>(ENDPOINT, data);
  },

  update(id: string, data: InstitutionUpdatePayload): Promise<Institution> {
    return httpClient.patch<Institution>(`${ENDPOINT}/${encodeURIComponent(id)}`, data);
  },
};
