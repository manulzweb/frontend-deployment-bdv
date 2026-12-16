import * as Yup from "yup";
import type {
  GradingModelComponent,
  GradingModelVersionFormValues,
} from "../types/gradingModel.types";
import { hasAtMostDecimals } from "../utils/numericInput";
import { hasComponentList, usesWeights } from "../utils/versionMapper";

/** Cutoffs of a CUTOFFS version (backend rule MAX_CUTOFFS). */
const MAX_CUTOFFS = 6;
const MAX_SCALE = 5;
const MAX_DECIMALS = 2;
const MAX_FAILED_SUBJECTS = 99;
const POSITIVE_NUMERIC_PATTERN = /^\d+(?:\.\d+)?$/;

function strictNumericTransform(value: unknown, originalValue: unknown): number {
  if (typeof originalValue === "number") {
    return Number.isFinite(originalValue) ? originalValue : Number.NaN;
  }
  if (typeof originalValue === "string") {
    const trimmed = originalValue.trim();
    if (!trimmed || !POSITIVE_NUMERIC_PATTERN.test(trimmed)) {
      return Number.NaN;
    }
    return Number(trimmed);
  }
  return typeof value === "number" && Number.isFinite(value) ? value : Number.NaN;
}

function nullableStrictNumericTransform(
  value: unknown,
  originalValue: unknown,
): number | null {
  if (
    originalValue === "" ||
    originalValue === null ||
    originalValue === undefined
  ) {
    return null;
  }
  return strictNumericTransform(value, originalValue);
}

const strictNumber = (typeMessage = "Ingresa un valor numérico válido") =>
  Yup.number()
    .transform(strictNumericTransform)
    .typeError(typeMessage)
    .test("finite", typeMessage, (v) => v === undefined || Number.isFinite(v));

const nullableStrictNumber = (
  typeMessage = "Ingresa un valor numérico válido",
) =>
  Yup.number()
    .nullable()
    .transform(nullableStrictNumericTransform)
    .typeError(typeMessage)
    .test(
      "finite",
      typeMessage,
      (v) => v === null || v === undefined || Number.isFinite(v),
    );

const twoDecimalsTest = (schema: Yup.NumberSchema<number | undefined>) =>
  schema.test(
    "max-two-decimals",
    "Máximo 2 decimales",
    (value) => value === undefined || hasAtMostDecimals(value, 2),
  );

const nullableTwoDecimalsTest = (
  schema: Yup.NumberSchema<number | null | undefined>,
) =>
  schema.test(
    "max-two-decimals",
    "Máximo 2 decimales",
    (value) =>
      value === null || value === undefined || hasAtMostDecimals(value, 2),
  );

const componentSchema = Yup.object({
  id: Yup.string().optional(),
  position: strictNumber("Posición inválida").integer().min(1).required(),
  name: Yup.string().trim().required("El nombre del corte es obligatorio"),
  weightPct: twoDecimalsTest(
    strictNumber("Ingresa un porcentaje válido")
      .min(0, "El peso no puede ser negativo")
      .max(100, "El peso máximo es 100%")
      .required("El peso es obligatorio"),
  ),
  required: Yup.boolean().required(),
});

export const gradingModelValidationSchema = Yup.object({
  code: Yup.string()
    .trim()
    .min(2, "El código debe tener al menos 2 caracteres")
    .max(50, "El código admite hasta 50 caracteres")
    .matches(
      /^[A-Za-z0-9_-]+$/,
      "Usa solo letras, números, guion (-) o guion bajo (_), sin espacios",
    )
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

  scaleMin: twoDecimalsTest(
    strictNumber("Ingresa un valor numérico")
      .min(0, "La escala mínima no puede ser negativa")
      .lessThan(MAX_SCALE, `La escala mínima debe ser menor que ${MAX_SCALE}`)
      .required("La nota mínima de la escala es obligatoria"),
  ),
  scaleMax: twoDecimalsTest(
    strictNumber("Ingresa un valor numérico")
      .moreThan(0, "La escala máxima debe ser mayor a 0")
      .max(MAX_SCALE, `La escala máxima no puede superar ${MAX_SCALE}`)
      .required("La nota máxima de la escala es obligatoria")
      .test(
        "scale-max-gt-min",
        "La nota máxima debe ser mayor que la nota mínima",
        function (value) {
          const { scaleMin } = this.parent as { scaleMin?: number };
          if (
            value === undefined ||
            scaleMin === undefined ||
            Number.isNaN(scaleMin)
          ) {
            return true;
          }
          return value > scaleMin;
        },
      ),
  ),
  decimals: strictNumber("Ingresa un entero válido")
    .integer("Debe ser un número entero")
    .min(0, "Mínimo 0 decimales")
    .max(MAX_DECIMALS, `Máximo ${MAX_DECIMALS} decimales`)
    .required("Los decimales son obligatorios"),
  passingGrade: twoDecimalsTest(
    strictNumber("Ingresa un valor numérico")
      .moreThan(0, "La nota aprobatoria debe ser mayor a 0")
      .max(MAX_SCALE, `La nota aprobatoria no puede superar ${MAX_SCALE}`)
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
            scaleMax === undefined ||
            Number.isNaN(scaleMin) ||
            Number.isNaN(scaleMax)
          ) {
            return true;
          }
          return value > scaleMin && value <= scaleMax;
        },
      ),
  ),
  riskThreshold: twoDecimalsTest(
    strictNumber("Ingresa un valor numérico")
      .moreThan(0, "El umbral de riesgo debe ser mayor a 0")
      .max(MAX_SCALE, `El umbral de riesgo no puede superar ${MAX_SCALE}`)
      .required("El umbral de riesgo es obligatorio")
      .test(
        "risk-within-scale",
        "El umbral de riesgo debe ser mayor a la escala mínima y menor o igual a la máxima",
        function (value) {
          const { scaleMin, scaleMax } = this.parent as {
            scaleMin?: number;
            scaleMax?: number;
          };
          if (
            value === undefined ||
            scaleMin === undefined ||
            scaleMax === undefined ||
            Number.isNaN(scaleMin) ||
            Number.isNaN(scaleMax)
          ) {
            return true;
          }
          return value > scaleMin && value <= scaleMax;
        },
      ),
  ),
  periodicity: Yup.string()
    .oneOf(
      ["SEMIANNUAL", "QUARTERLY", "FOUR_MONTH", "ANNUAL"],
      "Periodicidad inválida",
    )
    .required("La periodicidad es obligatoria"),

  tracksAttendance: Yup.boolean().required(),
  minAttendancePct: nullableStrictNumber().when("tracksAttendance", {
    is: true,
    then: (schema) =>
      nullableTwoDecimalsTest(
        schema
          .typeError("Ingresa un porcentaje válido")
          .min(1, "Debe ser al menos 1%")
          .max(100, "No puede superar el 100%")
          .required("La asistencia mínima (%) es obligatoria"),
      ),
    otherwise: (schema) => schema.nullable().notRequired(),
  }),

  englishMode: Yup.string()
    .oneOf(
      ["NOT_APPLICABLE", "CURRICULAR", "EXTRACURRICULAR"],
      "Modo de inglés inválido",
    )
    .required("El modo de inglés es obligatorio"),
  englishPassingGrade: nullableStrictNumber().when("englishMode", {
    is: (mode: string) => mode !== "NOT_APPLICABLE",
    then: (schema) =>
      nullableTwoDecimalsTest(
        schema
          .typeError("Ingresa una nota válida")
          .moreThan(0, "La nota mínima de inglés debe ser mayor a 0")
          .max(MAX_SCALE, `La nota mínima de inglés no puede superar ${MAX_SCALE}`)
          .required("La nota aprobatoria de inglés es obligatoria")
          .test(
            "english-within-scale",
            "La nota de inglés debe ser mayor a la escala mínima y menor o igual a la máxima",
            function (value) {
              if (value === null || value === undefined) return true;
              const { scaleMin, scaleMax } = this.parent as {
                scaleMin?: number;
                scaleMax?: number;
              };
              if (
                scaleMin === undefined ||
                scaleMax === undefined ||
                Number.isNaN(scaleMin) ||
                Number.isNaN(scaleMax)
              ) {
                return true;
              }
              return value > scaleMin && value <= scaleMax;
            },
          ),
      ),
    otherwise: (schema) => schema.nullable().notRequired(),
  }),

  tracksMerits: Yup.boolean().required(),
  tracksFailedSubjects: Yup.boolean().required(),
  maxFailedSubjects: nullableStrictNumber().when("tracksFailedSubjects", {
    is: true,
    then: (schema) =>
      schema
        .typeError("Ingresa un número entero válido")
        .integer("Debe ser un número entero")
        .min(0, "No puede ser negativo")
        .max(MAX_FAILED_SUBJECTS, `No puede superar ${MAX_FAILED_SUBJECTS}`)
        .required("El máximo de materias perdidas es obligatorio"),
    otherwise: (schema) => schema.nullable().notRequired(),
  }),

  singleGradeMode: Yup.string().when("modelType", {
    is: "SINGLE_GRADE",
    then: (schema) =>
      schema
        .oneOf(["DIRECT", "AVERAGE"], "Elige cómo se obtiene la nota")
        .required(),
    otherwise: (schema) => schema.notRequired(),
  }),
  averageType: Yup.string().oneOf(["SIMPLE", "WEIGHTED"]).notRequired(),

  components: Yup.array()
    .of(componentSchema)
    .test("component-count", function (components) {
      const { modelType, singleGradeMode } = this
        .parent as GradingModelVersionFormValues;
      const count = components?.length ?? 0;
      if (modelType === "CUTOFFS" && (count < 1 || count > MAX_CUTOFFS)) {
        return this.createError({
          message: `Configura de 1 a ${MAX_CUTOFFS} cortes`,
        });
      }
      if (
        modelType === "SINGLE_GRADE" &&
        singleGradeMode === "AVERAGE" &&
        (count < 2 || count > 5)
      ) {
        return this.createError({
          message: "El promedio necesita de 2 a 5 notas",
        });
      }
      return true;
    })
    .test(
      "unique-names",
      "Los nombres no se pueden repetir",
      function (components) {
        if (
          !hasComponentList(this.parent as GradingModelVersionFormValues) ||
          !components
        ) {
          return true;
        }
        const names = (components as GradingModelComponent[]).map((item) =>
          item.name.trim().toLowerCase(),
        );
        return new Set(names).size === names.length;
      },
    )
    .test(
      "weights-gt-zero",
      "Cada peso debe ser mayor a 0 %",
      function (components) {
        const values = this.parent as GradingModelVersionFormValues;
        if (!hasComponentList(values) || !usesWeights(values) || !components) {
          return true;
        }
        return (components as GradingModelComponent[]).every(
          (item) =>
            Number.isFinite(Number(item.weightPct)) &&
            Number(item.weightPct) > 0 &&
            Number(item.weightPct) <= 100,
        );
      },
    )
    .test(
      "weights-sum-100",
      "Los pesos deben sumar exactamente 100 %",
      function (components) {
        const values = this.parent as GradingModelVersionFormValues;
        if (!hasComponentList(values) || !usesWeights(values) || !components) {
          return true;
        }
        const sum = (components as GradingModelComponent[]).reduce(
          (acc, item) => acc + (Number(item.weightPct) || 0),
          0,
        );
        return Math.abs(sum - 100) < 0.01;
      },
    ),
});
