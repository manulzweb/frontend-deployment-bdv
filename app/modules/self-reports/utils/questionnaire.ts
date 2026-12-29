import { parseNumber } from "~/modules/grading/schemas/modelForm";
import type { BankQuestion, QuestionnaireForm } from "../services/questionnaireService";
import type { SelfReportTrend } from "../selfReportService";

/** Lowest to highest, as the form shows them. */
export const TREND_ORDER = ["ON_ALERT", "NEUTRAL", "POSITIVE", "VERY_POSITIVE"] as const satisfies readonly SelfReportTrend[];
export const MAX_SCORE = 999.99;

/** Numbers stay as text while they are edited ("3,5"). */
export interface QuestionnaireDraft {
  enabled: string[];
  scores: Record<string, string>;
  bands: Record<SelfReportTrend, string>;
}

/** Body of `POST /self-report-forms`. */
export interface QuestionnairePayload {
  questionIds: string[];
  scoring: {
    optionScores: Array<{ optionId: string; score: number }>;
    trendBands: Array<{ trend: SelfReportTrend; minimum: number }>;
  };
}

const toText = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value).replace(".", ","));

/** Starts from the current version; what it does not have comes from the bank. */
export function initialDraft(bank: BankQuestion[], current: QuestionnaireForm | null): QuestionnaireDraft {
  const inForce = new Map((current?.questions ?? []).flatMap((question) => question.options.map((option) => [option.id, option.score] as const)));
  const currentIds = new Set(current?.questions.map(({ id }) => id));
  const bands = new Map(current?.trendBands?.map(({ trend, minimum }) => [trend, minimum]));
  return {
    enabled: bank.filter(({ id }) => currentIds.size === 0 || currentIds.has(id)).map(({ id }) => id),
    scores: Object.fromEntries(bank.filter(({ scored }) => scored).flatMap((question) =>
      question.options.map((option) => [option.id, toText(inForce.get(option.id) ?? option.score)]))),
    bands: Object.fromEntries(TREND_ORDER.map((trend) => [trend, toText(bands.get(trend))])) as Record<SelfReportTrend, string>,
  };
}

/** The question a conditional one depends on, or null. */
export function parentOf(bank: BankQuestion[], question: BankQuestion): BankQuestion | null {
  if (!question.conditionOptionId) return null;
  return bank.find(({ options }) => options.some(({ id }) => id === question.conditionOptionId)) ?? null;
}

/** Turning a question off also turns off the ones that depend on it: the backend rejects them alone. */
export function toggleQuestion(bank: BankQuestion[], enabled: string[], id: string): string[] {
  const next = new Set(enabled);
  if (next.has(id)) {
    next.delete(id);
    for (const question of bank) if (parentOf(bank, question)?.id === id) next.delete(question.id);
  } else next.add(id);
  return bank.filter((question) => next.has(question.id)).map((question) => question.id);
}

/** Copies the scores of a question to the other enabled ones with the same kind of answer. */
export function copyScores(bank: BankQuestion[], draft: QuestionnaireDraft, from: BankQuestion): Record<string, string> {
  const byValue = new Map(from.options.map((option) => [option.value, draft.scores[option.id] ?? ""]));
  const scores = { ...draft.scores };
  for (const question of bank) {
    if (!question.scored || question.responseType !== from.responseType || !draft.enabled.includes(question.id)) continue;
    for (const option of question.options) scores[option.id] = byValue.get(option.value) ?? scores[option.id] ?? "";
  }
  return scores;
}

function numberError(text: string): string {
  const value = parseNumber(text);
  if (value === null) return "Obligatorio";
  if (Number.isNaN(value) || value < 0 || value > MAX_SCORE) return "Entre 0 y 999,99";
  if (!/^\d+([.,]\d{1,2})?$/.test(text.trim())) return "Máximo 2 decimales";
  return "";
}

const enabledOptions = (bank: BankQuestion[], draft: QuestionnaireDraft) =>
  bank.filter(({ id, scored }) => scored && draft.enabled.includes(id)).flatMap(({ options }) => options);

export interface QuestionnaireErrors {
  questions: string;
  /** By option id. */
  scores: Record<string, string>;
  bands: Partial<Record<SelfReportTrend, string>>;
  /** Problem of the bands as a whole. */
  scale: string;
}

/** Mirrors the backend: a version without a complete scoring cannot be answered by the students. */
export function validateDraft(bank: BankQuestion[], draft: QuestionnaireDraft): QuestionnaireErrors {
  const errors: QuestionnaireErrors = { questions: draft.enabled.length ? "" : "Elige al menos una pregunta.", scores: {}, bands: {}, scale: "" };
  const options = enabledOptions(bank, draft);
  for (const { id } of options) {
    const problem = numberError(draft.scores[id] ?? "");
    if (problem) errors.scores[id] = problem;
  }
  for (const trend of TREND_ORDER) {
    const problem = numberError(draft.bands[trend]);
    if (problem) errors.bands[trend] = problem;
  }
  if (Object.keys(errors.bands).length) return errors;

  const minimums = TREND_ORDER.map((trend) => parseNumber(draft.bands[trend]) ?? 0);
  // The scale may run either way (a high score may mean trouble), but its trends must keep their order.
  const steps = minimums.slice(1).map((value, index) => Math.sign(value - minimums[index]));
  if (!steps.every((step) => step !== 0 && step === steps[0])) {
    errors.scale = "Los promedios deben ir en orden de una tendencia a la siguiente, sin repetirse.";
  } else if (Object.keys(errors.scores).length === 0 && options.length) {
    const lowest = Math.min(...options.map(({ id }) => parseNumber(draft.scores[id]) ?? 0));
    if (lowest < Math.min(...minimums)) {
      errors.scale = `La tendencia más baja debe empezar en ${toText(lowest)} o menos, que es el puntaje más bajo de las opciones.`;
    }
  }
  return errors;
}

export const hasErrors = (errors: QuestionnaireErrors) =>
  Boolean(errors.questions || errors.scale || Object.keys(errors.scores).length || Object.keys(errors.bands).length);

const sortedBands = (draft: QuestionnaireDraft) =>
  TREND_ORDER.map((trend) => ({ trend, minimum: parseNumber(draft.bands[trend]) ?? 0 })).sort((a, b) => a.minimum - b.minimum);

/** "Desde 1,5 y menos de 2,5", by trend. Only for a valid scale. */
export function bandRanges(draft: QuestionnaireDraft): Record<SelfReportTrend, string> {
  const bands = sortedBands(draft);
  return Object.fromEntries(bands.map(({ trend, minimum }, index) => {
    const next = bands[index + 1];
    return [trend, next ? `Desde ${toText(minimum)} y menos de ${toText(next.minimum)}` : `Desde ${toText(minimum)}`];
  })) as Record<SelfReportTrend, string>;
}

/** Only for a valid draft. The bands go from the lowest minimum, as the backend asks. */
export function toPayload(bank: BankQuestion[], draft: QuestionnaireDraft): QuestionnairePayload {
  return {
    questionIds: draft.enabled,
    scoring: {
      optionScores: enabledOptions(bank, draft).map(({ id }) => ({ optionId: id, score: parseNumber(draft.scores[id]) ?? 0 })),
      trendBands: sortedBands(draft),
    },
  };
}
