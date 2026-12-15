import { httpClient } from "~/shared/api/httpClient";

export interface ProgramStats {
  total: number;
  active: number;
  inactive: number;
  linkedBeneficiaries: number;
}

export function getProgramStats(signal?: AbortSignal) {
  return httpClient.get<ProgramStats>("/program-stats", { signal });
}
