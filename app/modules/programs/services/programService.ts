import { httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";
import { z } from "zod";
import type {
  CreateProgramPayload,
  Program,
  ProgramFilters,
  UpdateProgramPayload,
  UpdateProgramStatusPayload,
} from "../types/program.types";

const programSchema = z.object({
  id: z.string(),
  iesId: z.string(),
  ies: z.object({ id: z.string(), name: z.string() }),
  name: z.string(),
  durationSemesters: z.number().int(),
  schedule: z.enum(["DAY", "NIGHT", "MIXED", "VIRTUAL"]),
  active: z.boolean(),
  beneficiaryCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const ENDPOINT = "/programs";
const byId = (id: string) => `${ENDPOINT}/${encodeURIComponent(id)}`;

export const programService = {
  async stats(iesId: string, signal?: AbortSignal) {
    const body = await httpClient.get<unknown>(`/program-stats?${new URLSearchParams({ iesId })}`, { signal });
    return z.object({
      total: z.number().int(),
      active: z.number().int(),
      inactive: z.number().int(),
      linkedBeneficiaries: z.number().int(),
    }).parse(body);
  },

  async getAll(filters?: ProgramFilters, signal?: AbortSignal) {
    const params = new URLSearchParams();
    if (filters?.iesId) params.append("iesId", filters.iesId);
    if (filters?.search?.trim()) params.append("search", filters.search.trim());
    if (filters?.schedule) params.append("schedule", filters.schedule);
    if (filters?.active !== undefined) {
      params.append("active", filters.active ? "true" : "false");
    }
    params.append("page", String(filters?.page ?? 1));
    params.append("limit", String(filters?.limit ?? 100));

    const body = await httpClient.get<unknown>(`${ENDPOINT}?${params}`, { signal });
    return parsePage(programSchema, body, "programas");
  },

  async listForInstitution(filters: ProgramFilters) {
    const programs: Program[] = [];
    for (let page = 1; ; page++) {
      const result = await programService.getAll({ ...filters, page });
      programs.push(...result.data);
      if (!result.meta.hasNext) return programs;
    }
  },

  getById(id: string, signal?: AbortSignal): Promise<Program> {
    return httpClient.get<unknown>(byId(id), { signal }).then(body => programSchema.parse(body));
  },

  create(data: CreateProgramPayload): Promise<Program> {
    return httpClient.post<Program>(ENDPOINT, data);
  },

  update(id: string, data: UpdateProgramPayload): Promise<Program> {
    return httpClient.patch<Program>(byId(id), data);
  },

  updateStatus(
    id: string,
    data: UpdateProgramStatusPayload,
  ): Promise<Program> {
    return httpClient.patch<Program>(`${byId(id)}/status`, data);
  },
};
