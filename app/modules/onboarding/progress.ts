import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import type { Progress } from "./guides";

const list = z.object({
  data: z.array(z.object({ id: z.string() }).loose()),
  meta: z.object({ total: z.number().int() }),
});

async function read(path: string, signal?: AbortSignal) {
  return list.parse(await httpClient.get<unknown>(path, { signal }));
}

/** One row is enough to know how many there are. */
const total = async (path: string, signal?: AbortSignal) =>
  (await read(`${path}${path.includes("?") ? "&" : "?"}page=1&limit=1`, signal)).meta.total;

/** A university has a published model when one is assigned to it. */
async function anyModelAssigned(ids: string[], signal?: AbortSignal) {
  // One at a time, stopping at the first: the API limits requests per minute.
  for (const id of ids)
    if ((await total(`/ies/${encodeURIComponent(id)}/grading-model-assignments`, signal)) > 0) return true;
  return false;
}

export async function loadProgress(signal?: AbortSignal): Promise<Progress> {
  const institutions = await read("/ies?page=1&limit=10", signal);
  const ids = institutions.data.map((ies) => ies.id);
  const [programs, operators, periods, openPeriods, students] = await Promise.all([
    total("/programs", signal),
    total("/users?role=IES_OPERATOR", signal),
    total("/academic-periods", signal),
    total("/academic-periods?status=OPEN", signal),
    total("/beneficiaries", signal),
  ]);
  return {
    institutions: institutions.meta.total,
    firstInstitutionId: ids[0],
    programs,
    operators,
    periods,
    openPeriods,
    students,
    publishedModels: await anyModelAssigned(ids, signal),
  };
}
