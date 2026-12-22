import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { AcademicResult, AcademicStatus } from "../services/academicResultsService";

export const ACADEMIC_STATUS_BADGES: StatusBadgeMap<AcademicStatus> = {
  PASSED: { label: "Aprobado", variant: "success" },
  AT_RISK: { label: "En riesgo", variant: "warning" },
  FAILED: { label: "Reprobado", variant: "danger" },
  IN_PROGRESS: { label: "En curso", variant: "neutral" },
};

/** The final grade as soon as the backend sends one; until then, its estimate. */
export function gradeToShow(result: AcademicResult): { kind: "final" | "estimated" | "none"; value: number | null } {
  if (result.finalGrade !== null) return { kind: "final", value: result.finalGrade };
  if (result.estimatedGrade !== null) return { kind: "estimated", value: result.estimatedGrade };
  return { kind: "none", value: null };
}

/** Names of the cutoffs still to be submitted, in model order. A draft does not count. */
export function pendingCutoffs(result: AcademicResult): string[] {
  const submitted = new Set(
    result.cutoffGrades.filter((cutoff) => cutoff.status === "SUBMITTED").map((cutoff) => cutoff.componentId),
  );
  return [...result.components]
    .sort((a, b) => a.position - b.position)
    .filter((component) => !submitted.has(component.id))
    .map((component) => component.name);
}
