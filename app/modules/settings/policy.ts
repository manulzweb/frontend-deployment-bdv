import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { OPERATORS, RISK_DIMENSIONS, RISK_LEVELS } from "../grading/types/grading.types";
import { DIMENSION_LABEL } from "../grading/utils/labels";

export const dimensions = { ...DIMENSION_LABEL, ACADEMIC: "Académico" };
export const weighted = ["ACADEMIC", "WELLBEING", "LIFE_PROJECT", "CONDONATION"] as const;
export const modes = { WORST: "Mayor nivel de riesgo", WEIGHTED: "Promedio ponderado" };
export const indicators: Record<keyof typeof dimensions, Record<string, string>> = {
  ACADEMIC: {
    grade: "Nota",
    estimated_grade: "Nota estimada",
    final_grade: "Nota final",
    normalized_grade: "Nota normalizada",
    attendance_pct: "Asistencia (%)",
    failed_subjects: "Materias perdidas",
    english_passed: "Inglés aprobado",
    pass_rate: "Tasa de aprobación",
    failed: "Reprobación",
    at_risk: "En riesgo",
    not_promoted: "Sin promoción",
  },
  WELLBEING: {
    self_report: "Autorreporte",
    physical_health: "Salud física",
    emotional_social: "Estado emocional y social",
    wellbeing: "Bienestar",
    interviews: "Entrevistas",
  },
  LIFE_PROJECT: {
    goals_motivation: "Metas y motivación",
    action_plan: "Plan de acción",
    life_project: "Proyecto de vida",
  },
  CONDONATION: {
    plan_status: "Estado del plan",
    hours_pct: "Horas (%)",
    approved_evidence: "Evidencias aprobadas",
    rejections: "Rechazos",
  },
  OVERALL: { score: "Puntaje" },
};
const percentage = z.number().min(0).max(100);
export const levels = z.enum(RISK_LEVELS).exclude(["NO_DATA"]);
const rule = z.strictObject({
  dimension: z.enum(RISK_DIMENSIONS),
  indicator: z.string().trim().min(1).max(100),
  operator: z.enum(OPERATORS),
  value: z.number().min(-99999.99).max(99999.99),
  level: levels,
});
export const policySchema = z
  .strictObject({
    mode: z.enum(["WORST", "WEIGHTED"]),
    weights: z
      .record(z.enum(weighted), percentage)
      .refine(
        (w) => Math.abs(weighted.reduce((sum, k) => sum + w[k], 0) - 100) < 1e-6,
        "Las ponderaciones deben sumar 100 %.",
      ),
    rules: z.array(rule).max(100),
  })
  .superRefine(({ rules }, ctx) => {
    const seen = new Set<string>();
    rules.forEach(({ dimension, indicator, operator, value }, i) => {
      if (!Object.hasOwn(indicators[dimension], indicator))
        ctx.addIssue({ code: "custom", path: ["rules", i, "indicator"], message: "Indicador no válido." });
      const key = [dimension, indicator, operator, value].join("/");
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: ["rules", i], message: "Umbral duplicado." });
      seen.add(key);
    });
  });
export const configureRiskSchema = z.strictObject({
  policy: policySchema,
  reason: z.string().trim().min(1).max(500),
});
const response = z.strictObject({
  baseline: z.array(rule.extend({ weight: percentage.nullish() })),
  global: policySchema,
  local: policySchema.nullable(),
});
export type Policy = z.infer<typeof policySchema>;
export type Policies = z.infer<typeof response>;
export type Rule = z.infer<typeof rule>;
export function editablePolicy(data: Policies, scope: string): Policy {
  return scope === "global" ? data.global : (data.local ?? { ...data.global, rules: [] });
}
const path = (scope: string) => "/risk-policies/" + encodeURIComponent(scope);
export async function readPolicy(scope: string, signal: AbortSignal) {
  const parsed = response.safeParse(await httpClient.get(path(scope), { signal }));
  if (!parsed.success) throw new Error("La política recibida tiene un formato inesperado.");
  return parsed.data;
}
export async function savePolicy(scope: string, policy: Policy, reason: string) {
  const body = configureRiskSchema.parse({ policy, reason });
  const result = z
    .object({ queued: z.number().int().nonnegative() })
    .safeParse(await httpClient.patch(path(scope), body));
  if (!result.success)
    throw new Error("No se pudo verificar el guardado. Consulta la política antes de reintentar.");
  return result.data.queued;
}
export function policyError(error: unknown) {
  if (error instanceof ApiError) {
    const messages: Record<number, string> = {
      400: "Revisa el método, las ponderaciones y los umbrales de la política.",
      422: "El servidor rechazó los valores de la política. Revisa las reglas y el motivo.",
      401: "La sesión venció. Inicia sesión de nuevo.",
      403: "No tienes permiso para configurar este alcance.",
      404: "No se encontró la institución.",
      409: "Hay un conflicto con la política vigente. Actualiza la página y revisa los cambios.",
    };
    return messages[error.status] ?? error.message;
  }
  return error instanceof Error && !(error instanceof z.ZodError)
    ? error.message
    : "No se pudo procesar la política.";
}
