import * as Yup from "yup";

function isWithinPeriodRange(
  value: string | undefined,
  startDate: string | undefined,
  endDate: string | undefined,
): boolean {
  if (!value || !startDate || !endDate) return true;
  return value >= startDate && value <= endDate;
}

export const periodValidationSchema = Yup.object({
  code: Yup.string()
    .trim()
    .min(3, "El código debe tener al menos 3 caracteres")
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
  cutsWindowStart: Yup.string()
    .required("El inicio de ventana de cortes es obligatorio")
    .test(
      "cuts-start-within-period",
      "El inicio de cortes debe estar dentro del rango del periodo",
      function (value) {
        const { startDate, endDate } = this.parent as {
          startDate?: string;
          endDate?: string;
        };
        return isWithinPeriodRange(value, startDate, endDate);
      },
    ),
  cutsWindowEnd: Yup.string()
    .required("El fin de ventana de cortes es obligatorio")
    .test(
      "cuts-end-within-period",
      "El fin de cortes debe estar dentro del rango del periodo",
      function (value) {
        const { startDate, endDate } = this.parent as {
          startDate?: string;
          endDate?: string;
        };
        return isWithinPeriodRange(value, startDate, endDate);
      },
    )
    .test(
      "cuts-end-after-start",
      "El fin de cortes debe ser igual o posterior al inicio de cortes",
      function (value) {
        const { cutsWindowStart } = this.parent as { cutsWindowStart?: string };
        if (!value || !cutsWindowStart) return true;
        return value >= cutsWindowStart;
      },
    ),
  selfReportWindowStart: Yup.string()
    .required("El inicio de autorreportes es obligatorio")
    .test(
      "self-report-start-within-period",
      "El inicio de autorreportes debe estar dentro del rango del periodo",
      function (value) {
        const { startDate, endDate } = this.parent as {
          startDate?: string;
          endDate?: string;
        };
        return isWithinPeriodRange(value, startDate, endDate);
      },
    ),
  selfReportWindowEnd: Yup.string()
    .required("El fin de autorreportes es obligatorio")
    .test(
      "self-report-end-within-period",
      "El fin de autorreportes debe estar dentro del rango del periodo",
      function (value) {
        const { startDate, endDate } = this.parent as {
          startDate?: string;
          endDate?: string;
        };
        return isWithinPeriodRange(value, startDate, endDate);
      },
    )
    .test(
      "self-report-end-after-start",
      "El fin de autorreportes debe ser igual o posterior al inicio",
      function (value) {
        const { selfReportWindowStart } = this.parent as {
          selfReportWindowStart?: string;
        };
        if (!value || !selfReportWindowStart) return true;
        return value >= selfReportWindowStart;
      },
    ),
  closingDate: Yup.string()
    .required("La fecha límite de cierre es obligatoria")
    .test(
      "closing-not-before-start",
      "La fecha de cierre no puede ser anterior al inicio del periodo",
      function (value) {
        const { startDate } = this.parent as { startDate?: string };
        if (!value || !startDate) return true;
        return value >= startDate;
      },
    ),
});

export const extendDeadlineValidationSchema = Yup.object({
  institutionId: Yup.string()
    .trim()
    .required("Debes seleccionar una institución (IES)"),
  newClosingDate: Yup.string().required("La nueva fecha límite es obligatoria"),
  reason: Yup.string()
    .trim()
    .min(5, "El motivo debe tener al menos 5 caracteres")
    .required("El motivo de la ampliación es obligatorio"),
});

export function createExtendDeadlineSchema(currentClosingDate?: string) {
  if (!currentClosingDate) return extendDeadlineValidationSchema;

  return extendDeadlineValidationSchema.shape({
    newClosingDate: Yup.string()
      .required("La nueva fecha límite es obligatoria")
      .test(
        "after-current-closing",
        "La nueva fecha límite debe ser posterior al cierre actual del periodo",
        (value) => !value || value > currentClosingDate,
      ),
  });
}
