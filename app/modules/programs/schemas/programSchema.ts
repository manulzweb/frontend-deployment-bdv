import * as Yup from "yup";
import { PROGRAM_SCHEDULES } from "../constants/programs";

/** Limits of the backend (`create-program.schema.ts`, `reasonSchema`). */
export const PROGRAM_NAME_MAX = 200;
export const PROGRAM_DURATION_MAX = 20;
export const PROGRAM_REASON_MAX = 500;

export const programSchema = Yup.object({
  name: Yup.string()
    .trim()
    .required("El nombre del programa es obligatorio")
    .max(PROGRAM_NAME_MAX, `El nombre no puede superar ${PROGRAM_NAME_MAX} caracteres`),
  durationSemesters: Yup.string()
    .required("La duración es obligatoria")
    .test(
      "positive-integer",
      `Debe ser un número entero entre 1 y ${PROGRAM_DURATION_MAX}`,
      (value) => {
        if (!value || !/^\d+$/.test(value.trim())) return false;
        const parsed = Number(value);
        return Number.isInteger(parsed) && parsed >= 1 && parsed <= PROGRAM_DURATION_MAX;
      },
    ),
  schedule: Yup.string()
    .required("La jornada es obligatoria")
    .oneOf(PROGRAM_SCHEDULES, "Selecciona una jornada válida"),
  reason: Yup.string()
    .trim()
    .max(PROGRAM_REASON_MAX, `El motivo no puede superar ${PROGRAM_REASON_MAX} caracteres`),
});

/** Activating or deactivating a program always records why. */
export const programStatusSchema = Yup.object({
  reason: Yup.string()
    .trim()
    .required("El motivo es obligatorio")
    .max(PROGRAM_REASON_MAX, `El motivo no puede superar ${PROGRAM_REASON_MAX} caracteres`),
});
