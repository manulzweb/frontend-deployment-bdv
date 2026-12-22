import type { Permiso } from "~/features/auth/schemas";
import { ApiError } from "~/shared/api/httpClient";
import { formatNumber } from "~/modules/students/utils/format";
import { CLOSURE_STATUS_BADGES } from "../constants/status";
import type { ClosureDetail, ClosureRow, ClosureStatus } from "../services/closureService";

/** Longest return reason the backend accepts. */
export const MAX_REASON = 500;

/** Closure steps the user may take on a record in this status; the backend has the last word. */
export function closureActions(status: ClosureStatus, permissions: readonly Permiso[]) {
  const registers = permissions.includes("ficha:registrar");
  const reviews = permissions.includes("ficha:revisar");
  return {
    request: registers && (status === "OPEN" || status === "CORRECTION_PENDING"),
    approve: reviews && status === "CLOSURE_REQUESTED",
    // A closed record can also be returned: it reopens it for correction.
    return: reviews && (status === "CLOSURE_REQUESTED" || status === "CLOSED"),
  };
}

/** Cutoffs of the model without a submitted grade: optional ones also block the closure. */
export function pendingCutoffs(record: Pick<ClosureRow, "components" | "cutoffGrades">): string[] {
  const submitted = new Set(record.cutoffGrades.filter((grade) => grade.status === "SUBMITTED").map((grade) => grade.componentId));
  return [...record.components].sort((a, b) => a.position - b.position)
    .filter((component) => !submitted.has(component.id)).map((component) => component.name);
}

/** What the record still needs before its closure can be requested, ready to be listed. */
export function missingForClosure(detail: ClosureDetail): string[] {
  const missing = pendingCutoffs({ components: detail.gradingModel.components, cutoffGrades: detail.cutoffGrades })
    .map((name) => `Enviar la nota de ${name}.`);
  const english = detail.englishRecord;
  if (detail.gradingModel.englishMode === "EXTRACURRICULAR") {
    if (!english) missing.push("Registrar el inglés extracurricular.");
    else if (english.applies && (english.grade === null || english.passed === null)) missing.push("Registrar la nota de inglés extracurricular.");
  }
  if ((detail.academicStatus === "AT_RISK" || detail.academicStatus === "FAILED") && !detail.observations?.trim()) {
    missing.push("Escribir las observaciones, obligatorias si el estado es En riesgo o Reprobado.");
  }
  return missing;
}

export function englishLabel({ gradingModel, englishRecord }: Pick<ClosureDetail, "gradingModel" | "englishRecord">): string {
  if (gradingModel.englishMode === "NOT_APPLICABLE") return "No aplica";
  if (gradingModel.englishMode === "CURRICULAR") return "Incluido en las notas";
  if (!englishRecord) return "Sin registrar";
  if (!englishRecord.applies) return "No aplica";
  return [
    englishRecord.grade === null ? "Sin nota" : formatNumber(englishRecord.grade),
    englishRecord.passed === null ? "" : englishRecord.passed ? "Aprobado" : "No aprobado",
    englishRecord.languageLevel,
  ].filter(Boolean).join(" · ");
}

const statusLabel = (status: string) => CLOSURE_STATUS_BADGES[status as ClosureStatus]?.label ?? status;

/** Messages of the closure rules, which the backend answers in English. */
const MESSAGES: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/closure with pending cutoffs: (.+?)\.?$/i, (m) => `No se puede cerrar: faltan notas por enviar (${m[1]}).`],
  [/^Closure requires both final and normalized grades/i, () => "No se puede cerrar: la ficha aún no tiene nota final."],
  [/closure without recording extracurricular English/i, () => "No se puede cerrar: falta registrar el inglés extracurricular."],
  [/closure without a grade for extracurricular English/i, () => "No se puede cerrar: falta la nota de inglés extracurricular."],
  [/^Observations are mandatory/i, () => "No se puede cerrar: faltan las observaciones, obligatorias si el estado es En riesgo o Reprobado."],
  [/^Tracking record cannot transition from (\w+) to (\w+)/i, (m) => `La ficha ya está en «${statusLabel(m[1])}» y no permite este paso.`],
  [/^Grades cannot be modified because the academic period is closed or past the deadline/i, () => "El periodo está cerrado o venció el plazo de notas de la institución."],
  [/^Academic period ".*" is CLOSED|^The academic period is closed/i, () => "El periodo está cerrado: las fichas ya no se pueden cambiar."],
  [/^Tracking record ".*" does not exist|^Not Found$/i, () => "La ficha no existe o no está en tu alcance."],
];

export function closureErrorText(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === 403) return "Tu rol no permite esta acción sobre la ficha.";
  if (error.status >= 500) return fallback;
  for (const [pattern, translate] of MESSAGES) {
    const match = error.message.match(pattern);
    if (match) return translate(match);
  }
  return error.message;
}
