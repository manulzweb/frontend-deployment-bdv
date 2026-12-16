import { programService } from "~/modules/programs/services/programService";

export type { ProgramStats } from "~/modules/programs/types/program.types";

export function getProgramStats(signal?: AbortSignal) {
  return programService.getStats(undefined, signal);
}
