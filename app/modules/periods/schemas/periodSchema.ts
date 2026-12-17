import * as Yup from "yup";

type PeriodRange = { startDate?: string; endDate?: string };

/** `this.from` gives the ancestors of a nested value; [1] is the whole form. */
function periodRange(context: Yup.TestContext): PeriodRange {
  const from = (context as Yup.TestContext & { from?: Array<{ value: PeriodRange }> }).from;
  return from?.[1]?.value ?? {};
}

const dateWindowSchema = Yup.object({
  name: Yup.string().trim().max(150, "Máximo 150 caracteres"),
  startDate: Yup.string()
    .required("El inicio es obligatorio")
    .test("within-period", "Debe estar dentro del periodo", function (value) {
      const { startDate, endDate } = periodRange(this);
      if (!value || !startDate || !endDate) return true;
      return value >= startDate && value <= endDate;
    }),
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
    }),
});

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
      "deadline-not-before-start",
      "El plazo debe ser posterior al inicio y no superar el fin del periodo",
      function (value) {
        const { startDate } = this.parent as { startDate?: string };
        if (!value || !startDate) return true;
        return value > startDate && (!this.parent.endDate || value <= this.parent.endDate);
      },
    ),
  gradeCutoffWindows: Yup.array().of(dateWindowSchema),
  selfReportWindows: Yup.array().of(dateWindowSchema),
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
