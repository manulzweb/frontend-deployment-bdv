import * as Yup from "yup";
import { RATING_OPTIONS, OBSERVATION_MAX } from "../constants/followUp";
import type { GradingModelContext } from "../types/followUp.types";
import { academicRisk, formatGrade, parseDecimal, todayInBogota } from "../utils/followUpPreview";

const ratingValues = RATING_OPTIONS.map((option) => option.value);

const indicatorSchema = Yup.object({
  rating: Yup.string().required("Selecciona una valoración").oneOf(ratingValues, "Selecciona una valoración válida"),
  observation: Yup.string().trim().max(OBSERVATION_MAX, `Máximo ${OBSERVATION_MAX} caracteres`),
});

const observation = Yup.string().trim().max(OBSERVATION_MAX, `Máximo ${OBSERVATION_MAX} caracteres`);

/** The academic rules depend on the grading model of the student's IES. */
export function buildFollowUpSchema(model: GradingModelContext | null) {
  const scale = model ? `${formatGrade(model.scaleMin, model.decimals)} y ${formatGrade(model.scaleMax, model.decimals)}` : "";

  return Yup.object({
    periodId: Yup.string().required("Selecciona el periodo"),
    cutoffPosition: Yup.string().required("Selecciona el momento evaluativo"),
    grade: Yup.string()
      .required("La nota es obligatoria")
      .test("grade-in-scale", `La nota debe estar entre ${scale}`, (value) => {
        if (!model) return false;
        const grade = parseDecimal(value ?? "");
        return grade !== null && grade >= model.scaleMin && grade <= model.scaleMax;
      })
      .test("grade-decimals", `Usa máximo ${model?.decimals ?? 0} decimales`, (value) => {
        const [, decimals = ""] = (value ?? "").trim().replace(",", ".").split(".");
        return decimals.length <= (model?.decimals ?? 2);
      }),
    attendance: model?.tracksAttendance
      ? Yup.string()
          .required("La asistencia es obligatoria")
          .test("attendance-range", "La asistencia debe estar entre 0 y 100", (value) => {
            const pct = parseDecimal(value ?? "");
            return pct !== null && pct >= 0 && pct <= 100;
          })
      : Yup.string(),
    failedSubjects: Yup.string().test("failed-subjects", "Debe ser un número entero mayor o igual a 0", (value) => {
      if (!value?.trim()) return true;
      return /^\d+$/.test(value.trim());
    }),
    cutoffDate: Yup.string()
      .required("La fecha es obligatoria")
      .test("not-future", "La fecha no puede ser posterior a hoy", (value) => !value || value <= todayInBogota()),
    academicObservation: observation.test(
      "required-if-high-risk",
      "La observación es obligatoria cuando el riesgo académico es Alto",
      function (value) {
        if (!model) return true;
        const { grade, attendance, failedSubjects } = this.parent as Record<string, string>;
        const risk = academicRisk(model, {
          grade: parseDecimal(grade),
          attendance: parseDecimal(attendance),
          failedSubjects: /^\d+$/.test(failedSubjects.trim()) ? Number(failedSubjects) : null,
        });
        return risk !== "high" || Boolean(value?.trim());
      },
    ),
    wellbeing: Yup.object({ physicalHealth: indicatorSchema, emotionalSocial: indicatorSchema }),
    lifeProject: Yup.object({ goalsMotivation: indicatorSchema, futurePlan: indicatorSchema }),
    recommendations: observation,
  });
}
