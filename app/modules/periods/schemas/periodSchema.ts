import * as Yup from "yup";
import { isValidSelfReportMonthRange } from "../utils/date";

type PeriodRange = { startDate?: string; endDate?: string };

/** `this.from` gives the ancestors of a nested value; [1] is the whole form. */
function periodRange(context: Yup.TestContext): PeriodRange {
  const from = (context as Yup.TestContext & { from?: Array<{ value: PeriodRange }> }).from;
  return from?.[1]?.value ?? {};
}

const selfReportWindowSchema = Yup.object({
  name: Yup.string()
    .trim()
    .required("El nombre es obligatorio")
    .max(50, "Máximo 50 caracteres"),
  startDate: Yup.string()
    .required("El inicio es obligatorio")
    .test("within-period", "Debe estar dentro del periodo", function (value) {
      const { startDate, endDate } = periodRange(this);
      if (!value || !startDate || !endDate) return true;
      return value >= startDate && value <= endDate;
    })
    .test(
      "allowed-month",
      "Debe estar en marzo, junio, septiembre o diciembre",
      function (value) {
        if (!value) return true;
        return isValidSelfReportMonthRange(value, value);
      },
    ),
  endDate: Yup.string()
    .required("El fin es obligatorio")
    .test("after-start", "Debe ser posterior al inicio", function (value) {
      const { startDate } = this.parent as { startDate?: string };
      return !value || !startDate || value > startDate;
    })
    .test("within-period", "Debe estar dentro del periodo", function (value) {
      const { startDate, endDate } = periodRange(this);
      if (!value || !startDate || !endDate) return true;
      return value >= startDate && value <= endDate;
    })
    .test(
      "same-allowed-month",
      "La ventana debe quedar dentro del mismo mes (marzo, junio, septiembre o diciembre)",
      function (value) {
        const { startDate } = this.parent as { startDate?: string };
        return isValidSelfReportMonthRange(startDate, value);
      },
    ),
});

export const MAX_SELF_REPORT_WINDOWS = 2;

export const periodValidationSchema = Yup.object({
  reason: Yup.string().trim().max(500, "Máximo 500 caracteres"),
  code: Yup.string()
    .trim()
    .max(30, "El código no puede superar 30 caracteres")
    .required("El código del periodo es obligatorio"),
  startDate: Yup.string().required("La fecha de inicio es obligatoria"),
  endDate: Yup.string()
    .required("La fecha de fin es obligatoria")
    .test(
      "end-after-start",
      "La fecha de fin debe ser posterior a la fecha de inicio",
      function (value) {
        const { startDate } = this.parent as { startDate?: string };
        if (!value || !startDate) return true;
        return value > startDate;
      },
    ),
  gradeDeadline: Yup.string()
    .required("La fecha límite de notas es obligatoria")
    .test(
      "deadline-after-end",
      "El plazo debe ser posterior al fin del periodo",
      function (value) {
        const { endDate } = this.parent;
        return !value || !endDate || value > endDate;
      },
    ),
  selfReportWindows: Yup.array()
    .of(selfReportWindowSchema)
    .max(
      MAX_SELF_REPORT_WINDOWS,
      `Solo se permiten hasta ${MAX_SELF_REPORT_WINDOWS} autorreportes por semestre`,
    )
    .test(
      "unique-names",
      "Cada autorreporte debe tener un nombre único",
      (windows) => {
        if (!windows) return true;
        const names = windows
          .map((w) => w.name?.trim())
          .filter((n): n is string => Boolean(n));
        return new Set(names).size === names.length;
      },
    )
    .test(
      "no-overlap",
      "Las ventanas de autorreporte no se pueden cruzar",
      (windows) => {
        if (!windows || windows.length < 2) return true;
        const sorted = windows
          .filter((w) => w.startDate && w.endDate)
          .sort((a, b) => a.startDate.localeCompare(b.startDate));
        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i - 1].endDate >= sorted[i].startDate) return false;
        }
        return true;
      },
    ),
});

export function createExtendDeadlineSchema(currentDeadline?: string) {
  return Yup.object({
    iesId: Yup.string().trim().required("Debes seleccionar una institución (IES)"),
    newDeadline: Yup.string()
      .required("La nueva fecha límite es obligatoria")
      .test(
        "after-current-deadline",
        "La nueva fecha límite debe ser posterior a la fecha límite actual",
        (value) => !value || !currentDeadline || value > currentDeadline,
      ),
    reason: Yup.string()
      .trim()
      .max(500, "El motivo no puede superar 500 caracteres")
      .required("El motivo de la ampliación es obligatorio"),
  });
}
