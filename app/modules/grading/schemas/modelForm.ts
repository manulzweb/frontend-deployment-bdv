import { z } from "zod";
import {
  type AverageType, type CreateModelPayload, type EnglishMode, type GradeType, type MissingCutoffPolicy,
  type ModelType, type Periodicity, type RiskDimension, type RiskLevel, type RuleOperator,
  type SingleMode, type VersionContent,
} from "../types/grading.types";

let seq = 0;
/** Stable React key for rows that have no server id yet. */
export const rowKey = () => `row-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface ComponentRow { key: string; name: string; weightPct: string; required: boolean }
export interface PromotionRow { key: string; indicator: string; operator: RuleOperator; value: string; blocking: boolean }
export interface RiskRow {
  key: string; dimension: RiskDimension; indicator: string; operator: RuleOperator;
  value: string; level: RiskLevel; weight: string;
}

/** Form state: numbers stay as text so the user can type freely (comma or dot). */
export interface ModelFormValues {
  code: string;
  name: string;
  modelType: ModelType;
  scaleMin: string;
  scaleMax: string;
  decimals: number;
  passingGrade: string;
  periodicity: Periodicity;
  tracksAttendance: boolean;
  minAttendancePct: string;
  englishMode: EnglishMode;
  englishPassingGrade: string;
  tracksMerits: boolean;
  tracksFailedSubjects: boolean;
  maxFailedSubjects: string;
  gradeType: GradeType;
  projectProgress: boolean;
  missingCutoffPolicy: MissingCutoffPolicy;
  singleMode: SingleMode;
  averageType: AverageType;
  components: ComponentRow[];
  promotionRules: PromotionRow[];
  riskRules: RiskRow[];
}

export const CUTOFF_LIMITS = { min: 1, max: 6 } as const;
export const AVERAGE_LIMITS = { min: 2, max: 5 } as const;
export const MAX_RULES_PER_TYPE = 5;
export const SCALE_MAX = 10;

/** Parses "3,5" or "3.5"; empty → null, invalid → NaN. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (!trimmed) return null;
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

const toText = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value).replace(".", ","));

export function usesWeights(values: Pick<ModelFormValues, "modelType" | "gradeType" | "singleMode" | "averageType">) {
  return values.modelType === "CUTOFFS"
    ? values.gradeType === "WEIGHTED"
    : values.singleMode === "AVERAGE" && values.averageType === "WEIGHTED";
}

export function componentLimits(values: Pick<ModelFormValues, "modelType" | "singleMode">) {
  if (values.modelType === "CUTOFFS") return CUTOFF_LIMITS;
  return values.singleMode === "DIRECT" ? { min: 1, max: 1 } : AVERAGE_LIMITS;
}

export function weightSum(values: Pick<ModelFormValues, "components">) {
  return Math.round(values.components.reduce((sum, row) => {
    const weight = parseNumber(row.weightPct);
    return sum + (weight !== null && Number.isFinite(weight) ? weight : 0);
  }, 0) * 100) / 100;
}

export function emptyModelForm(): ModelFormValues {
  return {
    code: "",
    name: "",
    modelType: "CUTOFFS",
    scaleMin: "0",
    scaleMax: "5",
    decimals: 1,
    passingGrade: "3",
    periodicity: "SEMIANNUAL",
    tracksAttendance: false,
    minAttendancePct: "",
    englishMode: "NOT_APPLICABLE",
    englishPassingGrade: "",
    tracksMerits: false,
    tracksFailedSubjects: false,
    maxFailedSubjects: "",
    gradeType: "WEIGHTED",
    projectProgress: true,
    missingCutoffPolicy: "EXCLUDE",
    singleMode: "DIRECT",
    averageType: "SIMPLE",
    components: [
      { key: rowKey(), name: "Primer corte", weightPct: "30", required: true },
      { key: rowKey(), name: "Segundo corte", weightPct: "30", required: true },
      { key: rowKey(), name: "Tercer corte", weightPct: "40", required: true },
    ],
    promotionRules: [],
    riskRules: [],
  };
}

/** Form values from a template body or a stored version. */
export function formFromContent(content: VersionContent, header: { code: string; name: string; modelType: ModelType }): ModelFormValues {
  return {
    code: header.code,
    name: header.name,
    modelType: header.modelType,
    scaleMin: "0",
    scaleMax: toText(content.scaleMax),
    decimals: content.decimals,
    passingGrade: toText(content.passingGrade),
    periodicity: content.periodicity,
    tracksAttendance: content.tracksAttendance,
    minAttendancePct: toText(content.minAttendancePct),
    englishMode: content.englishMode,
    englishPassingGrade: toText(content.englishPassingGrade),
    tracksMerits: content.tracksMerits,
    tracksFailedSubjects: content.tracksFailedSubjects,
    maxFailedSubjects: toText(content.maxFailedSubjects),
    gradeType: content.cutoffConfig?.gradeType ?? "WEIGHTED",
    projectProgress: content.cutoffConfig?.projectProgress ?? true,
    missingCutoffPolicy: content.cutoffConfig?.missingCutoffPolicy ?? "EXCLUDE",
    singleMode: content.singleGradeConfig?.mode ?? "DIRECT",
    averageType: content.singleGradeConfig?.averageType ?? "SIMPLE",
    components: content.components.map((row) => ({
      key: rowKey(), name: row.name, weightPct: toText(row.weightPct), required: row.required,
    })),
    promotionRules: content.promotionRules.map((rule) => ({
      key: rowKey(), indicator: rule.indicator, operator: rule.operator, value: toText(rule.value), blocking: rule.blocking,
    })),
    riskRules: content.riskRules.map((rule) => ({
      key: rowKey(), dimension: rule.dimension, indicator: rule.indicator, operator: rule.operator,
      value: toText(rule.value), level: rule.level, weight: toText(rule.weight),
    })),
  };
}

const num = (text: string) => {
  const value = parseNumber(text);
  return value === null || Number.isNaN(value) ? null : value;
};

/** Version content exactly as the API expects it (fields that do not apply go as null). */
export function toContent(values: ModelFormValues): VersionContent {
  const weighted = usesWeights(values);
  const english = values.englishMode !== "NOT_APPLICABLE";
  return {
    scaleMin: 0,
    scaleMax: num(values.scaleMax) ?? 0,
    decimals: values.decimals,
    passingGrade: num(values.passingGrade) ?? 0,
    riskThreshold: num(values.passingGrade),
    periodicity: values.periodicity,
    tracksAttendance: values.tracksAttendance,
    minAttendancePct: values.tracksAttendance ? num(values.minAttendancePct) : null,
    englishMode: values.englishMode,
    englishPassingGrade: english ? num(values.englishPassingGrade) : null,
    tracksMerits: values.tracksMerits,
    tracksFailedSubjects: values.tracksFailedSubjects,
    maxFailedSubjects: values.tracksFailedSubjects ? num(values.maxFailedSubjects) : null,
    cutoffConfig: values.modelType === "CUTOFFS"
      ? {
        gradeType: values.gradeType,
        projectProgress: values.gradeType === "PROGRESS" ? values.projectProgress : null,
        missingCutoffPolicy: values.missingCutoffPolicy,
      }
      : null,
    singleGradeConfig: values.modelType === "SINGLE_GRADE"
      ? { mode: values.singleMode, averageType: values.singleMode === "AVERAGE" ? values.averageType : null }
      : null,
    components: values.components.map((row) => ({
      name: row.name.trim(),
      weightPct: weighted ? num(row.weightPct) : null,
      required: row.required,
    })),
    promotionRules: values.promotionRules.map((rule) => ({
      indicator: rule.indicator.trim(), operator: rule.operator, value: num(rule.value) ?? 0, blocking: rule.blocking,
    })),
    riskRules: values.riskRules.map((rule) => ({
      dimension: rule.dimension, indicator: rule.indicator.trim(), operator: rule.operator,
      value: num(rule.value) ?? 0, level: rule.level, weight: num(rule.weight),
    })),
  };
}

export function toCreatePayload(values: ModelFormValues): CreateModelPayload {
  return { code: values.code.trim(), name: values.name.trim(), modelType: values.modelType, ...toContent(values) };
}

const RULE_LIMIT = 99999.99;

/**
 * Draft rules (the backend answers 400 on the same ones): ranges, scale coherence, components by
 * type and unique names. Issues carry the field path, e.g. `components.1.weightPct`.
 * Every check lives in one refinement so an error in one step never hides the others.
 */
export const modelFormSchema = z.custom<ModelFormValues>().superRefine((values, ctx) => {
  const issue = (path: Array<string | number>, message: string) => ctx.addIssue({ code: "custom", path, message });

  const code = values.code.trim();
  if (!code) issue(["code"], "Escribe un código.");
  else if (code.length > 50) issue(["code"], "Máximo 50 caracteres.");
  else if (!/^[A-Za-z0-9_-]+$/.test(code)) issue(["code"], "Usa solo letras sin tilde, números, guion o guion bajo.");
  const title = values.name.trim();
  if (!title) issue(["name"], "Escribe un nombre.");
  else if (title.length > 200) issue(["name"], "Máximo 200 caracteres.");
  if (values.promotionRules.length > MAX_RULES_PER_TYPE) issue(["promotionRules"], `Máximo ${MAX_RULES_PER_TYPE} reglas de promoción.`);
  if (values.riskRules.length > MAX_RULES_PER_TYPE) issue(["riskRules"], `Máximo ${MAX_RULES_PER_TYPE} reglas de riesgo.`);

  /** Validates a number field; returns it when valid. */
  const field = (path: string, text: string, opts: { required?: boolean; min: number; max: number; integer?: boolean; label?: string }) => {
    const value = parseNumber(text);
    if (value === null) {
      if (opts.required) issue([path], "Este valor es obligatorio.");
      return null;
    }
    if (Number.isNaN(value)) { issue([path], "Escribe un número válido."); return null; }
    if (opts.integer && !Number.isInteger(value)) { issue([path], "Escribe un número entero."); return null; }
    if (value < opts.min || value > opts.max) {
      issue([path], `Debe estar entre ${String(opts.min).replace(".", ",")} y ${String(opts.max).replace(".", ",")}.`);
      return null;
    }
    // Match the API's decimal precision, allowing for binary rounding of hundredths.
    if (Math.abs(value * 100 - Math.round(value * 100)) >= 1e-6) {
      issue([path], "Usa como máximo dos decimales.");
      return null;
    }
    return value;
  };

  if (!Number.isInteger(values.decimals) || values.decimals < 0 || values.decimals > 2) issue(["decimals"], "Elige entre 0 y 2 decimales.");
  const min = field("scaleMin", values.scaleMin, { required: true, min: 0, max: 0 });
  const max = field("scaleMax", values.scaleMax, { required: true, min: 0.01, max: SCALE_MAX });
  const scaleOk = min !== null && max !== null && min < max;

  const inScale = (path: string, text: string, required: boolean) => {
    const value = field(path, text, { required, min: 0, max: SCALE_MAX });
    if (value !== null && scaleOk && min !== null && max !== null && (value < min || value > max)) {
      issue([path], `Debe estar dentro de la escala (${String(min).replace(".", ",")} a ${String(max).replace(".", ",")}).`);
    }
  };
  inScale("passingGrade", values.passingGrade, true);
  if (values.englishMode !== "NOT_APPLICABLE") inScale("englishPassingGrade", values.englishPassingGrade, true);
  if (values.tracksAttendance) field("minAttendancePct", values.minAttendancePct, { required: true, min: 0, max: 100 });
  if (values.tracksFailedSubjects) field("maxFailedSubjects", values.maxFailedSubjects, { required: true, min: 0, max: 99, integer: true });

  const limits = componentLimits(values);
  const noun = values.modelType === "CUTOFFS" ? "cortes" : "notas";
  if (values.components.length < limits.min || values.components.length > limits.max) {
    issue(["components"], limits.min === limits.max
      ? "La nota directa usa una sola nota."
      : `Configura entre ${limits.min} y ${limits.max} ${noun}.`);
  }
  const weighted = usesWeights(values);
  const seen = new Set<string>();
  values.components.forEach((row, index) => {
    const name = row.name.trim();
    if (!name) issue(["components", index, "name"], "Escribe un nombre.");
    else if (name.length > 100) issue(["components", index, "name"], "Máximo 100 caracteres.");
    else if (seen.has(name.toLowerCase())) issue(["components", index, "name"], "Ya hay otro con este nombre.");
    seen.add(name.toLowerCase());
    if (weighted) field(`components.${index}.weightPct`, row.weightPct, { min: 0.01, max: 100 });
  });

  values.promotionRules.forEach((rule, index) => {
    if (!rule.indicator.trim()) issue(["promotionRules", index, "indicator"], "Elige o escribe un indicador.");
    else if (rule.indicator.trim().length > 100) issue(["promotionRules", index, "indicator"], "Máximo 100 caracteres.");
    field(`promotionRules.${index}.value`, rule.value, { required: true, min: -RULE_LIMIT, max: RULE_LIMIT });
  });
  values.riskRules.forEach((rule, index) => {
    if (!rule.indicator.trim()) issue(["riskRules", index, "indicator"], "Elige o escribe un indicador.");
    else if (rule.indicator.trim().length > 100) issue(["riskRules", index, "indicator"], "Máximo 100 caracteres.");
    field(`riskRules.${index}.value`, rule.value, { required: true, min: -RULE_LIMIT, max: RULE_LIMIT });
    field(`riskRules.${index}.weight`, rule.weight, { min: 0, max: 100 });
  });
});

export type FormErrors = Record<string, string>;

/** Flat map path → first message, ready to show next to each field. */
export function validateModelForm(values: ModelFormValues): FormErrors {
  const result = modelFormSchema.safeParse(values);
  if (result.success) return {};
  const errors: FormErrors = {};
  for (const issue of result.error.issues) {
    // Paths built inside `field()` arrive as one dotted segment.
    const path = issue.path.map(String).join(".");
    if (!errors[path]) errors[path] = issue.message;
  }
  return errors;
}

/** Extra rules checked when publishing: weights complete and adding up to exactly 100. */
export function publishIssues(values: ModelFormValues): string[] {
  if (!usesWeights(values)) return [];
  const problems: string[] = [];
  if (values.components.some((row) => parseNumber(row.weightPct) === null)) {
    problems.push("Cada componente necesita un peso.");
  }
  const total = weightSum(values);
  if (total !== 100) problems.push(`Los pesos suman ${String(total).replace(".", ",")} %; deben sumar exactamente 100 %.`);
  return problems;
}

/** Fields shown in each editable step, used to decide which errors block "Continuar". */
export const STEP_FIELDS = {
  parameters: ["code", "name", "scaleMin", "scaleMax", "decimals", "passingGrade"],
  grades: ["components", "minAttendancePct", "englishPassingGrade", "maxFailedSubjects"],
  rules: ["promotionRules", "riskRules"],
} as const;

export function errorsFor(errors: FormErrors, prefixes: readonly string[]) {
  return Object.keys(errors).filter((path) => prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}.`)));
}
