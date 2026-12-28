import { RISK_DIMENSIONS, type RiskAlert, type StudentRisk } from "~/modules/risk/services/riskService";
import { DIMENSION_LABELS } from "~/modules/risk/utils/risk";

export interface PriorityCase {
  student: StudentRisk;
  /** The dimensions at high risk, in Spanish. */
  reason: string;
  /** Date of the oldest open risk alert; `null` when the student has none. */
  since: string | null;
}

/** High-risk students, the longest waiting first; those without an open risk alert go last. */
export function priorityCases(students: readonly StudentRisk[], alerts: readonly RiskAlert[]): PriorityCase[] {
  const since = new Map<string, string>();
  for (const { beneficiaryId, alertType, createdAt } of alerts) {
    if (alertType !== "RISK_ESCALATION") continue;
    const known = since.get(beneficiaryId);
    if (!known || createdAt < known) since.set(beneficiaryId, createdAt);
  }
  return students
    .filter((student) => student.level === "HIGH")
    .map((student) => ({
      student,
      reason: RISK_DIMENSIONS.filter((key) => student.dimensions[key] === "HIGH").map((key) => DIMENSION_LABELS[key]).join(", ")
        || "Riesgo general",
      since: since.get(student.beneficiaryId) ?? null,
    }))
    .sort((a, b) => (a.since === null || b.since === null
      ? Number(a.since === null) - Number(b.since === null)
      : a.since.localeCompare(b.since)));
}
