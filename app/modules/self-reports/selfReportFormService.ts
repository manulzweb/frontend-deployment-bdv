import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import { selfReportTrendSchema, type SelfReportTrend } from "./selfReportService";

const scoredOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  score: z.number().nullable(),
});
export type ScoredOption = z.infer<typeof scoredOptionSchema>;

const bankQuestionSchema = z.object({
  id: z.string(),
  code: z.string(),
  text: z.string(),
  responseType: z.enum(["FREQUENCY", "INTENSITY", "BINARY", "OPEN_TEXT"]),
  required: z.boolean(),
  conditionOptionId: z.string().nullable(),
  scored: z.boolean(),
  displayOrder: z.number().int(),
  options: z.array(scoredOptionSchema),
});
export type BankQuestion = z.infer<typeof bankQuestionSchema>;

const formSummarySchema = z.object({
  id: z.string(),
  version: z.number().int(),
  active: z.boolean(),
  createdAt: z.string(),
  questionCount: z.number().int(),
  answerable: z.boolean(),
  scoringComplete: z.boolean(),
});
export type SelfReportFormSummary = z.infer<typeof formSummarySchema>;

const trendBandSchema = z.object({
  trend: selfReportTrendSchema,
  minimum: z.number(),
});
export type TrendBand = z.infer<typeof trendBandSchema>;

const formQuestionSchema = bankQuestionSchema.omit({ displayOrder: true }).extend({
  displayOrder: z.number().int().optional(),
});
export type ConfiguredFormQuestion = z.infer<typeof formQuestionSchema>;

const formDetailSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  active: z.boolean(),
  createdAt: z.string(),
  answerable: z.boolean(),
  scoringComplete: z.boolean(),
  trendBands: z.array(trendBandSchema).nullable(),
  questions: z.array(formQuestionSchema),
});
export type SelfReportFormDetail = z.infer<typeof formDetailSchema>;

export interface OptionScoreInput {
  optionId: string;
  score: number;
}

export interface FormScoringInput {
  optionScores: OptionScoreInput[];
  trendBands: Array<{ trend: SelfReportTrend; minimum: number }>;
}

export interface PublishSelfReportFormPayload {
  questionIds: string[];
  scoring?: FormScoringInput;
}

export interface ConditionLink {
  parent: BankQuestion;
  option: ScoredOption;
}

export function buildConditionMaps(questions: readonly BankQuestion[]) {
  const optionOwner = new Map<string, { question: BankQuestion; option: ScoredOption }>();
  for (const question of questions) {
    for (const option of question.options) {
      optionOwner.set(option.id, { question, option });
    }
  }

  const parentByQuestionId = new Map<string, ConditionLink>();
  const childrenByQuestionId = new Map<string, BankQuestion[]>();

  for (const question of questions) {
    if (!question.conditionOptionId) continue;
    const owner = optionOwner.get(question.conditionOptionId);
    if (!owner) continue;
    parentByQuestionId.set(question.id, { parent: owner.question, option: owner.option });
    const list = childrenByQuestionId.get(owner.question.id) ?? [];
    list.push(question);
    childrenByQuestionId.set(owner.question.id, list);
  }

  return { parentByQuestionId, childrenByQuestionId };
}

/**
 * Toggles a question preserving conditional dependencies:
 * - Checking a conditional question automatically includes its ancestor parent(s).
 * - Unchecking a parent question automatically removes its dependent conditional children.
 */
export function toggleQuestionWithDependencies(
  questions: readonly BankQuestion[],
  currentSelectedIds: readonly string[],
  questionId: string,
  checked: boolean,
): { selectedIds: string[]; autoAddedCodes: string[]; autoRemovedCodes: string[] } {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const { parentByQuestionId, childrenByQuestionId } = buildConditionMaps(questions);
  const next = new Set(currentSelectedIds);
  const autoAddedCodes: string[] = [];
  const autoRemovedCodes: string[] = [];

  if (checked) {
    next.add(questionId);
    let cursor = parentByQuestionId.get(questionId)?.parent;
    const visited = new Set<string>([questionId]);
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      if (!next.has(cursor.id)) {
        next.add(cursor.id);
        autoAddedCodes.push(cursor.code);
      }
      cursor = parentByQuestionId.get(cursor.id)?.parent;
    }
  } else {
    next.delete(questionId);
    const queue = [...(childrenByQuestionId.get(questionId) ?? [])];
    const visited = new Set<string>([questionId]);
    while (queue.length > 0) {
      const child = queue.shift()!;
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      if (next.has(child.id)) {
        next.delete(child.id);
        autoRemovedCodes.push(child.code);
      }
      for (const grandChild of childrenByQuestionId.get(child.id) ?? []) {
        queue.push(grandChild);
      }
    }
  }

  const ordered = questions
    .filter((q) => next.has(q.id) && byId.has(q.id))
    .map((q) => q.id);

  return { selectedIds: ordered, autoAddedCodes, autoRemovedCodes };
}

const MAX_OPTION_SCORE = 999.99;

function hasAtMostTwoDecimals(value: number): boolean {
  return Math.abs(Math.round(value * 100) - value * 100) < 1e-6;
}

/** Validates question dependencies, option scores and ascending trend bands before POST /self-report-forms. */
export function validateFormDraft(
  questions: readonly BankQuestion[],
  selectedIds: readonly string[],
  scoring?: FormScoringInput,
): string[] {
  const errors: string[] = [];
  if (selectedIds.length === 0) {
    errors.push("Debes habilitar al menos una pregunta del banco.");
    return errors;
  }

  const selectedSet = new Set(selectedIds);
  const { parentByQuestionId } = buildConditionMaps(questions);
  for (const question of questions) {
    if (!selectedSet.has(question.id)) continue;
    const dep = parentByQuestionId.get(question.id);
    if (dep && !selectedSet.has(dep.parent.id)) {
      errors.push(`La pregunta ${question.code} depende de ${dep.parent.code}, que debe estar habilitada.`);
    }
  }

  if (!scoring) return errors;

  const selectedScored = questions.filter((q) => selectedSet.has(q.id) && q.scored);
  const scoreMap = new Map(scoring.optionScores.map((entry) => [entry.optionId, entry.score]));
  let lowestScore: number | null = null;

  for (const question of selectedScored) {
    for (const option of question.options) {
      const score = scoreMap.get(option.id);
      if (score === undefined || !Number.isFinite(score)) {
        errors.push(`Falta asignar puntaje válido a una opción de ${question.code}.`);
      } else if (score < 0 || score > MAX_OPTION_SCORE || !hasAtMostTwoDecimals(score)) {
        errors.push(`Los puntajes de ${question.code} deben estar entre 0 y 999,99 (máximo 2 decimales).`);
      } else {
        lowestScore = lowestScore === null ? score : Math.min(lowestScore, score);
      }
    }
  }

  if (scoring.trendBands.length === 0) {
    errors.push("Define al menos una banda de tendencia.");
    return errors;
  }

  const seenTrends = new Set<SelfReportTrend>();
  for (let i = 0; i < scoring.trendBands.length; i++) {
    const band = scoring.trendBands[i];
    if (seenTrends.has(band.trend)) {
      errors.push("No repitas una misma tendencia en las bandas.");
      break;
    }
    seenTrends.add(band.trend);
    if (!Number.isFinite(band.minimum)) {
      errors.push("Todos los mínimos de las bandas deben ser números válidos.");
      break;
    }
    if (i > 0 && band.minimum <= scoring.trendBands[i - 1].minimum) {
      errors.push("Los mínimos de las bandas de tendencia deben ir en orden estrictamente ascendente.");
      break;
    }
  }

  const firstMinimum = scoring.trendBands[0]?.minimum;
  if (lowestScore !== null && Number.isFinite(firstMinimum) && lowestScore < firstMinimum) {
    errors.push(
      `El mínimo inicial de tendencia (${firstMinimum}) no puede ser mayor que el puntaje mínimo posible (${lowestScore}).`,
    );
  }

  return errors;
}

const enc = encodeURIComponent;

export const selfReportFormService = {
  /** Lists all bank questions (`GET /self-report-questions`) sorted by displayOrder. */
  async listQuestions(signal?: AbortSignal): Promise<BankQuestion[]> {
    const list = await fetchAllPages(
      "/self-report-questions",
      bankQuestionSchema,
      "el banco de preguntas de autorreporte",
      {},
      signal,
    );
    return [...list].sort((a, b) => a.displayOrder - b.displayOrder);
  },

  /** Lists published form versions (`GET /self-report-forms`). */
  async listForms(
    query: { page?: number; limit?: number; active?: boolean } = {},
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams({
      page: String(query.page ?? 1),
      limit: String(query.limit ?? 20),
    });
    if (query.active !== undefined) {
      params.set("active", query.active ? "true" : "false");
    }
    const body = await httpClient.get<unknown>(`/self-report-forms?${params}`, { signal });
    return parsePage(formSummarySchema, body, "las versiones del formulario");
  },

  /** Reads one form version with questions, option scores and trend bands (`GET /self-report-forms/:id`). */
  async getFormById(id: string, signal?: AbortSignal): Promise<SelfReportFormDetail> {
    const body = await httpClient.get<unknown>(`/self-report-forms/${enc(id)}`, { signal });
    const parsed = formDetailSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(0, "La versión del formulario no tiene el formato esperado.", parsed.error.issues);
    }
    return parsed.data;
  },

  /** Creates and activates a new form version (`POST /self-report-forms`). */
  async publishForm(payload: PublishSelfReportFormPayload): Promise<SelfReportFormDetail> {
    const body = await httpClient.post<unknown>("/self-report-forms", payload);
    const parsed = formDetailSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(0, "La respuesta al publicar la versión no tiene el formato esperado.", parsed.error.issues);
    }
    return parsed.data;
  },
};
