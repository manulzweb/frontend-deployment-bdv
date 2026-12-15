import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import type {
  Institution,
  InstitutionFilters,
  InstitutionPayload,
} from "../types/institution.types";

const ENDPOINT = "/ies";
/** Máximo que acepta el backend por página (`paginationSchema`). */
const PAGE_LIMIT = 100;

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

/** `GET /ies` responde como toda lista del backend: `{ data, meta }`. */
export const institutionPageSchema = z.object({
  data: z.array(institutionSchema),
  meta: z.object({ page: z.number().int(), hasNext: z.boolean() }),
});

export const institutionService = {
  /** Todas las IES que cumplen los filtros: recorre las páginas del backend. */
  async getAll(filters?: InstitutionFilters): Promise<Institution[]> {
    const institutions: Institution[] = [];
    for (let page = 1; ; page++) {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_LIMIT) });
      if (filters?.search?.trim()) params.append("search", filters.search.trim());
      if (filters?.status) params.append("status", filters.status);

      const parsed = institutionPageSchema.safeParse(await httpClient.get<unknown>(`${ENDPOINT}?${params}`));
      if (!parsed.success) {
        throw new ApiError(0, "La respuesta de instituciones no tiene el formato esperado.", parsed.error.issues);
      }
      institutions.push(...parsed.data.data);
      if (!parsed.data.meta.hasNext) return institutions;
    }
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
