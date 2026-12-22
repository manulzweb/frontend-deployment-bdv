import { GRADE_TYPE_LABELS, LEVEL_LABELS, LIMITS, SINGLE_GRADE_LABEL } from "../constants/tracking";
import type {
  CutoffGrade,
  CutoffInput,
  TrackingComponent,
  TrackingGradingModel,
  TrackingRecord,
  TrackingStatus,
  TrackingWarning,
  WellbeingIndicator,
} from "../services/trackingRecordService";

/** Parses a number typed with a comma or a dot ("3,25" → 3.25); `null` if empty or invalid. */
export function parseDecimal(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "" || !/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
}

/** Formats a grade with the model's decimals and a comma: 3.25 → "3,25". */
export function formatGrade(value: number, decimals: number): string {
  return value.toLocaleString("es-CO", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** A grade when the model's decimals are unknown (list rows): up to two decimals, "3,85". */
export function formatLooseGrade(value: number): string {
  return value.toLocaleString("es-CO", { maximumFractionDigits: 2 });
}

/** Today in Colombia (`America/Bogota`) as `YYYY-MM-DD`. */
export function todayInBogota(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now);
}

/** An ISO instant as its calendar day in Colombia (`YYYY-MM-DD`). */
export function bogotaDay(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso.slice(0, 10) : todayInBogota(date);
}

export const isCutoffModel = (model: TrackingGradingModel) => model.modelType === "CUTOFFS";

/** Cumulative and progress models store the accumulated grade (`cumulativeGrade`) of each cutoff. */
export function usesCumulativeGrade(model: TrackingGradingModel): boolean {
  const type = model.cutoffConfig?.gradeType;
  return isCutoffModel(model) && (type === "CUMULATIVE" || type === "PROGRESS");
}

export const requiresProgress = (model: TrackingGradingModel) =>
  isCutoffModel(model) && model.cutoffConfig?.gradeType === "PROGRESS";

/** "Ponderado por corte", "Nota única"… */
export function modelTypeLabel(model: TrackingGradingModel): string {
  if (!isCutoffModel(model)) return SINGLE_GRADE_LABEL;
  return GRADE_TYPE_LABELS[model.cutoffConfig?.gradeType ?? ""] ?? "Por cortes";
}

export const sortedComponents = (components: readonly TrackingComponent[]) =>
  [...components].sort((a, b) => a.position - b.position);

/**
 * Spanish name of a cutoff, by position: the backend stores free-text names
 * (often in English, e.g. "First cutoff"), so the UI numbers them itself.
 */
export function componentLabel(cutoffs: boolean, component: TrackingComponent, total: number): string {
  if (cutoffs) return `Corte ${component.position}`;
  return total === 1 ? "Nota" : `Nota ${component.position}`;
}

export function cutoffFor(record: Pick<TrackingRecord, "cutoffGrades">, componentId: string): CutoffGrade | undefined {
  return record.cutoffGrades.find((cutoff) => cutoff.componentId === componentId);
}

/** The grade of a cutoff as the model reads it. */
export function cutoffValue(cutoff: Pick<CutoffGrade, "grade" | "cumulativeGrade">): number | null {
  return cutoff.grade ?? cutoff.cumulativeGrade;
}

/** Only OPEN and CORRECTION_PENDING records accept grades, metrics or indicators. */
export const isEditable = (status: TrackingStatus) => status === "OPEN" || status === "CORRECTION_PENDING";

/** Components still missing a submitted grade (or a submitted "sin nota"). */
export function pendingComponents(record: TrackingRecord): TrackingComponent[] {
  return sortedComponents(record.gradingModel.components).filter((component) => cutoffFor(record, component.id)?.status !== "SUBMITTED");
}

/**
 * What blocks the closure request, with the backend's rules (`assertReadyForClosure`,
 * extracurricular English, observations when at risk or failed). Empty = ready.
 */
export function closureBlockers(record: TrackingRecord): string[] {
  const model = record.gradingModel;
  const blockers: string[] = [];
  const total = model.components.length;
  const pending = pendingComponents(record);
  if (pending.length > 0) {
    const names = pending.map((component) => componentLabel(isCutoffModel(model), component, total)).join(", ");
    blockers.push(`Falta enviar: ${names}.`);
  } else if (record.finalGrade === null) {
    blockers.push("El sistema aún no ha calculado la nota final.");
  }
  if (model.englishMode === "EXTRACURRICULAR") {
    const english = record.englishRecord;
    if (!english) blockers.push("Registra el inglés extracurricular en «Datos del periodo».");
    else if (english.applies && english.grade === null) blockers.push("Registra la nota de inglés extracurricular.");
  }
  if ((record.academicStatus === "AT_RISK" || record.academicStatus === "FAILED") && !record.observations?.trim()) {
    blockers.push("Escribe las observaciones del periodo: el estado académico es en riesgo o reprobado.");
  }
  return blockers;
}

/** Spanish text of a non-blocking warning returned after saving (the backend sends English). */
export function warningText(warning: TrackingWarning, decimals: number): string {
  if (warning.code === "SHARP_GRADE_DROP" && warning.previousGrade !== undefined && warning.currentGrade !== undefined) {
    return `La nota bajó de ${formatGrade(warning.previousGrade, decimals)} a ${formatGrade(warning.currentGrade, decimals)} frente al corte anterior.`;
  }
  if (warning.code === "SHARP_GRADE_DROP") return "La nota bajó de forma marcada frente al corte anterior.";
  if (warning.code === "LOW_ATTENDANCE") return "La asistencia está por debajo del mínimo del modelo.";
  return "Revisa los datos registrados: el sistema encontró una alerta.";
}

/** Values of the cutoff editor, as typed. */
export interface CutoffFormValues {
  value: string;
  progressPct: string;
  gradedOn: string;
  notGraded: boolean;
  notGradedReason: string;
  notes: string;
  correctionReason: string;
}

export function cutoffFormValues(cutoff: CutoffGrade | undefined): CutoffFormValues {
  const value = cutoff ? cutoffValue(cutoff) : null;
  return {
    value: value === null ? "" : String(value).replace(".", ","),
    progressPct: cutoff?.progressPct == null ? "" : String(cutoff.progressPct).replace(".", ","),
    gradedOn: cutoff?.gradedOn ?? "",
    notGraded: cutoff?.notGraded ?? false,
    notGradedReason: cutoff?.notGradedReason ?? "",
    notes: cutoff?.notes ?? "",
    correctionReason: "",
  };
}

export type CutoffFormErrors = Partial<Record<keyof CutoffFormValues, string>>;

interface CutoffRules {
  model: TrackingGradingModel;
  /** Period bounds as `YYYY-MM-DD` (Colombia). */
  period: { start: string; end: string } | null;
  /** `submit` = sending the cutoff, `draft` = saving it, `correct` = correcting a submitted one. */
  mode: "draft" | "submit" | "correct";
}

const decimalsOf = (value: string) => (value.trim().replace(",", ".").split(".")[1] ?? "").length;

/**
 * Client-side checks with the backend's rules (scale, model decimals, period dates,
 * progress), so the operator cannot send a grade out of range. The backend validates again.
 */
export function validateCutoff(values: CutoffFormValues, { model, period, mode }: CutoffRules): CutoffFormErrors {
  const errors: CutoffFormErrors = {};
  const strict = mode !== "draft";
  if (values.notGraded) {
    if (!values.notGradedReason.trim()) errors.notGradedReason = "Escribe por qué el corte no tiene nota.";
    else if (values.notGradedReason.trim().length > LIMITS.reason) errors.notGradedReason = `Máximo ${LIMITS.reason} caracteres.`;
  } else {
    const grade = parseDecimal(values.value);
    const scale = `${formatGrade(model.scaleMin, model.decimals)} y ${formatGrade(model.scaleMax, model.decimals)}`;
    if (!values.value.trim()) {
      if (strict) errors.value = "Escribe la nota.";
    } else if (grade === null) errors.value = "Escribe un número, por ejemplo 3,8.";
    else if (grade < model.scaleMin || grade > model.scaleMax) errors.value = `La nota debe estar entre ${scale}.`;
    else if (decimalsOf(values.value) > model.decimals) {
      errors.value = model.decimals === 0 ? "Escribe la nota sin decimales." : `Usa máximo ${model.decimals} decimal${model.decimals === 1 ? "" : "es"}.`;
    }

    if (usesCumulativeGrade(model)) {
      const progress = parseDecimal(values.progressPct);
      if (!values.progressPct.trim()) {
        if (strict && requiresProgress(model)) errors.progressPct = "Escribe el porcentaje de avance.";
      } else if (progress === null || progress <= 0 || progress > 100) {
        errors.progressPct = "El avance debe ser mayor que 0 y máximo 100.";
      } else if (requiresProgress(model) && model.cutoffConfig?.projectProgress && grade !== null && (grade * 100) / progress > model.scaleMax) {
        errors.progressPct = "Con ese avance, la nota proyectada supera la escala del modelo.";
      }
    }
  }
  if (values.gradedOn) {
    if (values.gradedOn > todayInBogota()) errors.gradedOn = "La fecha no puede ser posterior a hoy.";
    else if (period && (values.gradedOn < period.start || values.gradedOn > period.end)) {
      errors.gradedOn = "La fecha debe estar dentro del periodo académico.";
    }
  }
  if (values.notes.trim().length > LIMITS.notes) errors.notes = `Máximo ${LIMITS.notes} caracteres.`;
  if (mode === "correct") {
    if (!values.correctionReason.trim()) errors.correctionReason = "Escribe el motivo de la corrección.";
    else if (values.correctionReason.trim().length > LIMITS.reason) errors.correctionReason = `Máximo ${LIMITS.reason} caracteres.`;
  }
  return errors;
}

/** Request body from the editor values; the value goes to `grade` or `cumulativeGrade` by model. */
export function cutoffPayload(values: CutoffFormValues, model: TrackingGradingModel): Omit<CutoffInput, "componentId" | "submit"> {
  const cumulative = usesCumulativeGrade(model);
  const grade = values.notGraded ? null : parseDecimal(values.value);
  return {
    ...(cumulative ? { cumulativeGrade: grade } : { grade }),
    ...(cumulative ? { progressPct: values.notGraded ? null : parseDecimal(values.progressPct) } : {}),
    gradedOn: values.gradedOn || null,
    notGraded: values.notGraded,
    notGradedReason: values.notGraded ? values.notGradedReason.trim() : null,
    notes: values.notes.trim() || null,
  };
}

/** "3,8 · 4,1 · —": the cutoffs of a row on one line (functional design, F12 risk report). */
export function cutoffsInline(
  components: readonly TrackingComponent[],
  cutoffs: readonly CutoffGrade[],
): Array<{ id: string; label: string; value: string; draft: boolean }> {
  const cutoffModel = components.length > 1;
  return sortedComponents(components).map((component) => {
    const cutoff = cutoffs.find((item) => item.componentId === component.id);
    const value = cutoff ? cutoffValue(cutoff) : null;
    return {
      id: component.id,
      label: cutoffModel ? `C${component.position}` : "Nota",
      value: cutoff?.notGraded ? "Sin nota" : value === null ? "—" : formatLooseGrade(value),
      draft: cutoff?.status === "DRAFT",
    };
  });
}

/** Display text of an indicator value: "Medio", "4 de 5"; legacy rows show what was stored. */
export function indicatorValueLabel(indicator: Pick<WellbeingIndicator, "scale" | "value">): string {
  if (indicator.scale === "LEVEL" && typeof indicator.value === "string" && indicator.value in LEVEL_LABELS) {
    return LEVEL_LABELS[indicator.value as keyof typeof LEVEL_LABELS];
  }
  if (indicator.scale === "NUMERIC") return `${indicator.value} de 5`;
  return String(indicator.value);
}
