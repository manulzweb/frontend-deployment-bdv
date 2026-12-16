import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { MAX_PAGE_LIMIT, parsePage } from "~/shared/api/pagination";
import type {
  CreateProgramPayload,
  Program,
  ProgramFilters,
  ProgramPage,
  ProgramStats,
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

function toQuery(filters: ProgramFilters = {}): URLSearchParams {
  const params = new URLSearchParams();
  params.append("page", String(filters.page ?? 1));
  params.append("limit", String(filters.limit ?? MAX_PAGE_LIMIT));
  if (filters.iesId) params.append("iesId", filters.iesId);
  if (filters.search?.trim()) params.append("search", filters.search.trim());
  if (filters.schedule) params.append("schedule", filters.schedule);
  if (filters.active !== undefined) params.append("active", String(filters.active));
  return params;
}

export const programService = {
  /** One page of `GET /programs`, with the filters applied by the backend. */
  async getAll(filters?: ProgramFilters, signal?: AbortSignal): Promise<ProgramPage> {
    const body = await httpClient.get<unknown>(`${ENDPOINT}?${toQuery(filters)}`, { signal });
    return parsePage(programSchema, body, "programas");
  },

  /** Every program matching the filters, walking all the pages (for selectors). */
  async listAll(filters: Omit<ProgramFilters, "page" | "limit"> = {}, signal?: AbortSignal): Promise<Program[]> {
    const programs: Program[] = [];
    for (let page = 1; ; page++) {
      const result = await programService.getAll({ ...filters, page, limit: MAX_PAGE_LIMIT }, signal);
      programs.push(...result.data);
      if (!result.meta.hasNext) return programs;
    }
  },

  getById(id: string): Promise<Program> {
    return httpClient.get<Program>(byId(id));
  },

  create(data: CreateProgramPayload): Promise<Program> {
    return httpClient.post<Program>(ENDPOINT, data);
  },

  update(id: string, data: UpdateProgramPayload): Promise<Program> {
    return httpClient.patch<Program>(byId(id), data);
  },

  /** The backend takes `active` (boolean), not a `status` string. */
  updateStatus(id: string, data: UpdateProgramStatusPayload): Promise<Program> {
    return httpClient.patch<Program>(`${byId(id)}/status`, data);
  },

  /** Totals for the summary cards, optionally limited to one IES. */
  getStats(iesId?: string, signal?: AbortSignal): Promise<ProgramStats> {
    const query = iesId ? `?${new URLSearchParams({ iesId })}` : "";
    return httpClient.get<ProgramStats>(`/program-stats${query}`, { signal });
  },
};
