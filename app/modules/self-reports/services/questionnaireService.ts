import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import { selfReportTrendSchema } from "../selfReportService";
import type { QuestionnairePayload } from "../utils/questionnaire";

const optionSchema = z.object({ id: z.string(), label: z.string(), value: z.string(), score: z.number().nullable() });
const questionSchema = z.object({
  id: z.string(),
  code: z.string(),
  text: z.string(),
  responseType: z.enum(["FREQUENCY", "INTENSITY", "BINARY", "OPEN_TEXT"]),
  required: z.boolean(),
  /** Whether its answer counts in the average. */
  scored: z.boolean(),
  /** The question is asked only after this option of another question. */
  conditionOptionId: z.string().nullable(),
  options: z.array(optionSchema),
});
export type BankQuestion = z.infer<typeof questionSchema>;

const versionFields = {
  id: z.string(),
  version: z.number().int(),
  active: z.boolean(),
  createdAt: z.string(),
  /** False for a version of the old format. */
  answerable: z.boolean(),
  scoringComplete: z.boolean(),
};
const versionSchema = z.object({ ...versionFields, questionCount: z.number().int() });
export type QuestionnaireVersion = z.infer<typeof versionSchema>;

const formSchema = z.object({
  ...versionFields,
  trendBands: z.array(z.object({ trend: selfReportTrendSchema, minimum: z.number() })).nullable(),
  questions: z.array(questionSchema),
});
export type QuestionnaireForm = z.infer<typeof formSchema>;

function parseForm(body: unknown): QuestionnaireForm {
  const parsed = formSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(0, "La respuesta del cuestionario no tiene el formato esperado.", parsed.error.issues);
  return parsed.data;
}

export const questionnaireService = {
  /** The preset questions, in display order. */
  bank: (signal?: AbortSignal) => fetchAllPages("/self-report-questions", questionSchema, "las preguntas", {}, signal),

  /** Newest first. */
  versions: (signal?: AbortSignal) => fetchAllPages("/self-report-forms", versionSchema, "las versiones", {}, signal),

  /** The version students answer now; `null` when none is active. */
  async current(signal?: AbortSignal): Promise<QuestionnaireForm | null> {
    const page = parsePage(versionSchema, await httpClient.get<unknown>("/self-report-forms?active=true&page=1&limit=1", { signal }), "las versiones");
    const active = page.data[0];
    return active ? parseForm(await httpClient.get<unknown>(`/self-report-forms/${encodeURIComponent(active.id)}`, { signal })) : null;
  },

  /** Publishes a new version, which becomes the active one at once. */
  publish: async (payload: QuestionnairePayload) => parseForm(await httpClient.post<unknown>("/self-report-forms", payload)),
};

export function questionnaireErrorText(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === 0) return error.message;
  if (error.status === 403) return "No tienes permiso para configurar el cuestionario.";
  if (error.status === 409) return "Otra persona publicó una versión al mismo tiempo. Recarga la página antes de continuar.";
  if (error.status === 400) return "El servidor rechazó la configuración. Revisa las preguntas, los puntajes y las tendencias.";
  return fallback;
}
