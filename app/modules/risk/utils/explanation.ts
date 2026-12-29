import { RISK_LABELS } from "~/modules/students/constants/risk";
import type { ApiRiskLevel, RiskExplanation } from "../services/riskService";
import { DIMENSION_LABELS, indicatorKey, indicatorLabel, indicatorValue, toRiskLevel } from "./risk";

/**
 * Plain-language reading of the engine's explanation, for people who do not know its rules: no
 * operators ("< 90"), no codes ("1 = sí") and no score of a dimension, which is only its level
 * written as a number (0, 33,3, 66,7 or 100).
 */
type Dimension = RiskExplanation["dimensions"][number];
export type ExplainedIndicator = NonNullable<Dimension["indicators"]>[number];

const number = (value: number) => value.toLocaleString("es-CO", { maximumFractionDigits: 2 });
const outOf = (max: number) => (value: number) => `${number(value)} de ${max}`;
const yesNo = (value: number) => (value === 1 ? "Sí" : "No");
/** Codes of the backend (`reportSeverity` and `planSeverity`), from 0 to 3. */
const named = (names: string[]) => (value: number) => names[value] ?? number(value);

/** `coded`: the value is a name or yes/no, so a limit in numbers would say nothing. */
const READINGS: Record<string, { label: string; value?: (value: number) => string; coded?: boolean }> = {
  normalized_grade: { label: "Nota", value: outOf(100) },
  grade: { label: "Nota del periodo" },
  attendance_pct: { label: "Asistencia" },
  english_passed: { label: "Aprobó inglés", value: yesNo, coded: true },
  failed: { label: "Reprobó el periodo", value: yesNo, coded: true },
  at_risk: { label: "Estado académico en riesgo", value: yesNo, coded: true },
  not_promoted: { label: "No fue promovido", value: yesNo, coded: true },
  wellbeing: { label: "Valoración más baja de bienestar", value: outOf(5) },
  physical_health: { label: "Salud física y autocuidado", value: outOf(5) },
  emotional_social: { label: "Bienestar emocional y social", value: outOf(5) },
  self_report: { label: "Autorreporte", value: named(["Muy positivo", "Positivo", "Neutral", "En alerta"]), coded: true },
  life_project: { label: "Valoración más baja de proyecto de vida", value: outOf(5) },
  goals_motivation: { label: "Metas y motivación", value: outOf(5) },
  action_plan: { label: "Plan de acción", value: outOf(5) },
  plan_status: { label: "Plan de condonación", value: named(["Al día", "En trámite", "Cumplido en parte", "Rechazado o no cumplido"]), coded: true },
  rejections: { label: "Veces que se rechazó el plan" },
};

const readingOf = (indicator: string) => READINGS[indicatorKey(indicator)];
export const plainLabel = (indicator: string) => readingOf(indicator)?.label ?? indicatorLabel(indicator);
export const plainValue = (indicator: string, value: number) => readingOf(indicator)?.value?.(value) ?? indicatorValue(indicator, value);

/** "riesgo bajo" */
export const riskName = (level: ApiRiskLevel) => `riesgo ${RISK_LABELS[toRiskLevel(level)].toLowerCase()}`;

/** Why the indicator has its level; empty when the value already says it ("Aprobó inglés: No"). */
export function plainReason({ indicator, level, rule }: ExplainedIndicator): string {
  if (level === "MINIMAL") return "Dentro de lo esperado.";
  if (!rule || readingOf(indicator)?.coded) return "";
  const limit = plainValue(indicator, rule.value);
  const when = {
    "<": `Por debajo de ${limit}`,
    "<=": `Con ${limit} o menos`,
    ">": `Por encima de ${limit}`,
    ">=": `Con ${limit} o más`,
    "=": `Con ${limit}`,
    "!=": `Con un valor distinto de ${limit}`,
  }[rule.operator];
  return `${when} se considera ${riskName(level)}.`;
}

const SEVERITY: Record<ApiRiskLevel, number> = { NO_DATA: 0, MINIMAL: 1, LOW: 2, MODERATE: 3, HIGH: 4 };
export const worstFirst = <T extends { level: ApiRiskLevel }>(items: readonly T[]): T[] =>
  [...items].sort((a, b) => SEVERITY[b.level] - SEVERITY[a.level]);

const list = (names: string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(names);

/** One sentence per dimension: its level is the one of its worst indicator. */
export function dimensionSummary({ level, indicators }: Pick<Dimension, "level" | "indicators">): string {
  if (level === "MINIMAL") return "Todo está dentro de lo esperado.";
  const causes = (indicators ?? []).filter((item) => item.level === level).map((item) => plainLabel(item.indicator));
  return causes.length ? `Tiene ${riskName(level)} por: ${list(causes)}.` : "";
}

/** Where the overall level comes from. */
export function overallSummary({ level, mode, score, contributions }: RiskExplanation["overall"]): string {
  if (level === "NO_DATA" || !mode) return "";
  if (mode === "WEIGHTED") {
    const points = score === null ? "" : ` Resultado: ${number(Math.round(score * 10) / 10)} de 100, donde 0 es sin riesgo y 100 es riesgo alto.`;
    return `Es el promedio de las áreas según su peso.${points}`;
  }
  if (level === "MINIMAL") return "Todas las áreas evaluadas están en riesgo mínimo.";
  const causes = contributions.filter((item) => item.level === level).map((item) => DIMENSION_LABELS[item.dimension]);
  return `Se toma el nivel del área con más riesgo${causes.length ? `: ${list(causes)}` : ""}.`;
}
