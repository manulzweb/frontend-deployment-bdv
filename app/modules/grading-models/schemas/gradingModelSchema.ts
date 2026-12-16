import * as Yup from "yup";
import type { GradingModelComponent, GradingModelVersionFormValues } from "../types/gradingModel.types";
import { hasComponentList, usesWeights } from "../utils/versionMapper";

/** Cutoffs of a CUTOFFS version (backend rule MAX_CUTOFFS). */
const MAX_CUTOFFS = 6;

const componentSchema = Yup.object({
  id: Yup.string().optional(),
  position: Yup.number()
    .typeError("Posición inválida")
    .integer()
    .min(1)
    .required(),
  name: Yup.string()
    .trim()
    .required("El nombre del corte es obligatorio"),
  weightPct: Yup.number()
    .typeError("Ingresa un porcentaje válido")
    .min(0, "El peso mínimo es 0%")
    .max(100, "El peso máximo es 100%")
    .required("El peso es obligatorio"),
  required: Yup.boolean().required(),
});

export const gradingModelValidationSchema = Yup.object({
  code: Yup.string()
    .trim()
    .min(2, "El código debe tener al menos 2 caracteres")
    .max(50, "El código admite hasta 50 caracteres")
    .matches(/^[A-Za-z0-9_-]+$/, "Usa solo letras, números, guion (-) o guion bajo (_), sin espacios")
    .required("El código del modelo es obligatorio"),
  name: Yup.string()
    .trim()
    .min(3, "El nombre debe tener al menos 3 caracteres")
    .max(200, "El nombre admite hasta 200 caracteres")
    .required("El nombre del modelo es obligatorio"),
  modelType: Yup.string()
    .oneOf(["CUTOFFS", "SINGLE_GRADE"], "Selecciona un tipo de modelo válido")
    .required("El tipo de modelo es obligatorio"),

  gradeType: Yup.string().when("modelType", {
    is: "CUTOFFS",
    then: (schema) =>
      schema
        .oneOf(
          ["WEIGHTED", "CUMULATIVE", "PROGRESS"],
          "Selecciona cómo reporta la IES cada corte",
        )
        .required("El tipo de calificación por corte es obligatorio"),
    otherwise: (schema) => schema.notRequired(),
  }),
  projectProgress: Yup.boolean().nullable(),
  missingCutoffPolicy: Yup.string().when("modelType", {
    is: "CUTOFFS",
    then: (schema) =>
      schema
        .oneOf(["EXCLUDE", "ZERO"], "Selecciona una política válida")
        .required("La política de corte faltante es obligatoria"),
    otherwise: (schema) => schema.notRequired(),
  }),

  scaleMin: Yup.number()
    .typeError("Ingresa un valor numérico")
    .min(0, "La escala mínima no puede ser negativa")
    .required("La nota mínima de la escala es obligatoria"),
  scaleMax: Yup.number()
    .typeError("Ingresa un valor numérico")
    .required("La nota máxima de la escala es obligatoria")
    .test(
      "scale-max-gt-min",
      "La nota máxima debe ser mayor que la nota mínima",
      function (value) {
        const { scaleMin } = this.parent as { scaleMin?: number };
        if (value === undefined || scaleMin === undefined) return true;
        return value > scaleMin;
      },
    ),
  decimals: Yup.number()
    .typeError("Ingresa un entero válido")
    .integer("Debe ser un número entero")
    .min(0, "Mínimo 0 decimales")
    .max(2, "Máximo 2 decimales")
    .required("Los decimales son obligatorios"),
  passingGrade: Yup.number()
    .typeError("Ingresa un valor numérico")
    .required("La nota mínima aprobatoria es obligatoria")
    .test(
      "passing-within-scale",
      "La nota aprobatoria debe ser mayor a la escala mínima y menor o igual a la máxima",
      function (value) {
        const { scaleMin, scaleMax } = this.parent as {
          scaleMin?: number;
          scaleMax?: number;
        };
        if (
          value === undefined ||
          scaleMin === undefined ||
          scaleMax === undefined
        ) {
          return true;
        }
        return value > scaleMin && value <= scaleMax;
      },
    ),
  riskThreshold: Yup.number()
    .typeError("Ingresa un valor numérico")
    .required("El umbral de riesgo es obligatorio")
    .test(
      "risk-within-scale",
      "El umbral de riesgo debe estar dentro del rango de la escala",
      function (value) {
        const { scaleMin, scaleMax } = this.parent as {
          scaleMin?: number;
          scaleMax?: number;
        };
        if (
          value === undefined ||
          scaleMin === undefined ||
          scaleMax === undefined
        ) {
          return true;
        }
        return value >= scaleMin && value <= scaleMax;
      },
    ),
  periodicity: Yup.string()
    .oneOf(["SEMIANNUAL", "QUARTERLY", "FOUR_MONTH", "ANNUAL"], "Periodicidad inválida")
    .required("La periodicidad es obligatoria"),

  tracksAttendance: Yup.boolean().required(),
  minAttendancePct: Yup.number()
    .nullable()
    .transform((value, originalValue) =>
      originalValue === "" || originalValue === null ? null : value,
    )
    .when("tracksAttendance", {
      is: true,
      then: (schema) =>
        schema
          .typeError("Ingresa un porcentaje válido")
          .min(1, "Debe ser al menos 1%")
          .max(100, "No puede superar el 100%")
          .required("La asistencia mínima (%) es obligatoria"),
      otherwise: (schema) => schema.nullable().notRequired(),
    }),

  englishMode: Yup.string()
    .oneOf(["NOT_APPLICABLE", "CURRICULAR", "EXTRACURRICULAR"], "Modo de inglés inválido")
    .required("El modo de inglés es obligatorio"),
  englishPassingGrade: Yup.number()
    .nullable()
    .transform((value, originalValue) =>
      originalValue === "" || originalValue === null ? null : value,
    )
    .when("englishMode", {
      is: (mode: string) => mode !== "NOT_APPLICABLE",
      then: (schema) =>
        schema
          .typeError("Ingresa una nota válida")
          .min(0, "La nota mínima de inglés no puede ser negativa")
          .required("La nota aprobatoria de inglés es obligatoria"),
      otherwise: (schema) => schema.nullable().notRequired(),
    }),

  tracksMerits: Yup.boolean().required(),
  tracksFailedSubjects: Yup.boolean().required(),
  maxFailedSubjects: Yup.number()
    .nullable()
    .transform((value, originalValue) =>
      originalValue === "" || originalValue === null ? null : value,
    )
    .when("tracksFailedSubjects", {
      is: true,
      then: (schema) =>
        schema
          .typeError("Ingresa un número entero válido")
          .integer("Debe ser un número entero")
          .min(0, "No puede ser negativo")
          .required("El máximo de materias perdidas es obligatorio"),
      otherwise: (schema) => schema.nullable().notRequired(),
    }),

  singleGradeMode: Yup.string().when("modelType", {
    is: "SINGLE_GRADE",
    then: (schema) => schema.oneOf(["DIRECT", "AVERAGE"], "Elige cómo se obtiene la nota").required(),
    otherwise: (schema) => schema.notRequired(),
  }),
  averageType: Yup.string().oneOf(["SIMPLE", "WEIGHTED"]).notRequired(),

  components: Yup.array()
    .of(componentSchema)
    .test("component-count", function (components) {
      const { modelType, singleGradeMode } = this.parent as GradingModelVersionFormValues;
      const count = components?.length ?? 0;
      if (modelType === "CUTOFFS" && (count < 1 || count > MAX_CUTOFFS)) {
        return this.createError({ message: `Configura de 1 a ${MAX_CUTOFFS} cortes` });
      }
      if (modelType === "SINGLE_GRADE" && singleGradeMode === "AVERAGE" && (count < 2 || count > 5)) {
        return this.createError({ message: "El promedio necesita de 2 a 5 notas" });
      }
      return true;
    })
    .test("unique-names", "Los nombres no se pueden repetir", function (components) {
      if (!hasComponentList(this.parent as GradingModelVersionFormValues) || !components) return true;
      const names = (components as GradingModelComponent[]).map((item) => item.name.trim().toLowerCase());
      return new Set(names).size === names.length;
    })
    .test("weights-sum-100", "Los pesos deben sumar exactamente 100 %", function (components) {
      const values = this.parent as GradingModelVersionFormValues;
      if (!hasComponentList(values) || !usesWeights(values) || !components) return true;
      const sum = (components as GradingModelComponent[]).reduce((acc, item) => acc + (Number(item.weightPct) || 0), 0);
      return Math.abs(sum - 100) < 0.01;
    }),
});
