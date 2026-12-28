import { LIMITS } from "../constants/tracking";
import type { MetricsInput, TrackingRecord } from "../services/trackingRecordService";
import { parseDecimal } from "./tracking";

/** Values of the "Datos del periodo" form, as typed. */
export interface MetricsValues {
  attendancePct: string;
  failedSubjects: string;
  merits: string;
  observations: string;
  recommendations: string;
  englishApplies: boolean;
  englishGrade: string;
  languageLevel: string;
}

const text = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

export function initialMetrics(record: TrackingRecord): MetricsValues {
  return {
    attendancePct: text(record.attendancePct),
    failedSubjects: record.failedSubjects === null ? "" : String(record.failedSubjects),
    merits: record.merits ?? "",
    observations: record.observations ?? "",
    recommendations: record.recommendations ?? "",
    englishApplies: record.englishRecord?.applies ?? true,
    englishGrade: text(record.englishRecord?.grade ?? null),
    languageLevel: record.englishRecord?.languageLevel ?? "",
  };
}

export function metricsChanged(values: MetricsValues, record: TrackingRecord): boolean {
  const saved = initialMetrics(record);
  return (Object.keys(saved) as Array<keyof MetricsValues>).some((key) => values[key] !== saved[key]);
}

export type MetricsErrors = Partial<Record<keyof MetricsValues, string>>;

/** The checks of `PATCH /tracking-records/:id/metrics`. */
export function validateMetrics(values: MetricsValues, record: TrackingRecord): MetricsErrors {
  const model = record.gradingModel;
  const errors: MetricsErrors = {};
  if (model.tracksAttendance && values.attendancePct.trim()) {
    const pct = parseDecimal(values.attendancePct);
    if (pct === null || pct < 0 || pct > 100) errors.attendancePct = "La asistencia debe estar entre 0 y 100.";
  }
  if (model.tracksFailedSubjects && values.failedSubjects.trim() && !/^\d{1,2}$/.test(values.failedSubjects.trim())) {
    errors.failedSubjects = "Escribe un número entero entre 0 y 99.";
  }
  const long = (key: "merits" | "observations" | "recommendations", max: number) => {
    if (values[key].trim().length > max) errors[key] = `Máximo ${max} caracteres.`;
  };
  long("merits", LIMITS.merits);
  long("observations", LIMITS.observations);
  long("recommendations", LIMITS.recommendations);
  if (model.englishMode === "EXTRACURRICULAR" && values.englishApplies) {
    if (values.englishGrade.trim()) {
      const grade = parseDecimal(values.englishGrade);
      if (grade === null || grade < 0 || grade > 999.99) errors.englishGrade = "Escribe una nota válida, mayor o igual a 0.";
    }
    if (values.languageLevel.trim().length > LIMITS.languageLevel) errors.languageLevel = `Máximo ${LIMITS.languageLevel} caracteres.`;
  }
  return errors;
}

/** Only the fields the grading model tracks may be sent: the backend rejects the others. */
export function metricsPayload(values: MetricsValues, record: TrackingRecord): MetricsInput {
  const model = record.gradingModel;
  const orNull = (value: string) => value.trim() || null;
  return {
    ...(model.tracksAttendance ? { attendancePct: parseDecimal(values.attendancePct) } : {}),
    ...(model.tracksFailedSubjects ? { failedSubjects: values.failedSubjects.trim() ? Number(values.failedSubjects) : null } : {}),
    ...(model.tracksMerits ? { merits: orNull(values.merits) } : {}),
    observations: orNull(values.observations),
    recommendations: orNull(values.recommendations),
    ...(model.englishMode === "EXTRACURRICULAR"
      ? {
          englishRecord: values.englishApplies
            ? { applies: true, grade: parseDecimal(values.englishGrade), languageLevel: orNull(values.languageLevel) }
            : { applies: false },
        }
      : {}),
  };
}
