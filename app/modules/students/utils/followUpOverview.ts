import type { PlanStatus } from "~/modules/condonation-plans/services/planService";
import type { AcademicStatus } from "~/modules/follow-ups/services/trackingRecordService";
import type { ApiRiskLevel } from "~/modules/risk/services/riskService";
import type { Pagination, StudentDirectoryFilters } from "../types/student.types";

/** Indexes rows by beneficiary; the first row of each one wins. */
export function byBeneficiary<T extends { beneficiaryId: string }>(rows: readonly T[]): Map<string, T> {
  const index = new Map<string, T>();
  for (const row of rows) if (!index.has(row.beneficiaryId)) index.set(row.beneficiaryId, row);
  return index;
}

type Statuses<K extends string, V extends string> = ReadonlyMap<string, Record<K, V>>;
export interface OverviewRows {
  tracking: Statuses<"academicStatus", AcademicStatus>;
  risk: Statuses<"level", ApiRiskLevel>;
  plans: Statuses<"status", PlanStatus>;
}

/**
 * One page of the students that match every follow-up filter (empty = any). A student without a
 * row counts as `NO_DATA` for the risk and as `NONE` for the record and the plan.
 */
export function pageByOverview<S extends { id: string }>(
  students: readonly S[], rows: OverviewRows,
  { riskLevel, academicStatus, planStatus }: Pick<StudentDirectoryFilters, "riskLevel" | "academicStatus" | "planStatus">,
  page: number, limit: number,
): { data: S[]; pagination: Pagination } {
  const matching = students.filter(({ id }) =>
    (!riskLevel || (rows.risk.get(id)?.level ?? "NO_DATA") === riskLevel)
    && (!academicStatus || (rows.tracking.get(id)?.academicStatus ?? "NONE") === academicStatus)
    && (!planStatus || (rows.plans.get(id)?.status ?? "NONE") === planStatus));
  const totalPages = Math.ceil(matching.length / limit);
  const current = Math.min(page, Math.max(totalPages, 1));
  return {
    data: matching.slice((current - 1) * limit, current * limit),
    pagination: { page: current, limit, total: matching.length, totalPages },
  };
}

/** The plan to show per beneficiary: the newest one in force; an annulled plan only when there is no other. */
export function plansByBeneficiary<T extends { beneficiaryId: string; status: string }>(newestFirst: readonly T[]): Map<string, T> {
  return byBeneficiary([
    ...newestFirst.filter((plan) => plan.status !== "ANNULLED"),
    ...newestFirst.filter((plan) => plan.status === "ANNULLED"),
  ]);
}
