import { z } from "zod";
import { ApiError, httpClient } from "./httpClient";

/** Máximo que acepta el backend por página (`paginationSchema`). */
export const MAX_PAGE_LIMIT = 100;

/** `meta` de toda lista del backend `develop`. */
export const pageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
  hasNext: z.boolean(),
  hasPrev: z.boolean(),
});

/** Toda lista del backend responde `{ data, meta }`. */
export const pageSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ data: z.array(item), meta: pageMetaSchema });

/** Valida una página; si el formato no coincide lanza un error legible. */
export function parsePage<T extends z.ZodTypeAny>(item: T, body: unknown, recurso: string) {
  const parsed = pageSchema(item).safeParse(body);
  if (!parsed.success) {
    throw new ApiError(0, `La respuesta de ${recurso} no tiene el formato esperado.`, parsed.error.issues);
  }
  return parsed.data;
}

/** Recorre todas las páginas de `endpoint` con los filtros dados y une sus `data`. */
export async function fetchAllPages<T extends z.ZodTypeAny>(
  endpoint: string,
  item: T,
  recurso: string,
  filters: Record<string, string | undefined> = {},
  signal?: AbortSignal,
): Promise<z.output<T>[]> {
  const items: z.output<T>[] = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ page: String(page), limit: String(MAX_PAGE_LIMIT) });
    for (const [key, value] of Object.entries(filters)) {
      if (value?.trim()) params.append(key, value.trim());
    }
    const { data, meta } = parsePage(item, await httpClient.get<unknown>(`${endpoint}?${params}`, { signal }), recurso);
    items.push(...data);
    if (!meta.hasNext) return items;
  }
}
