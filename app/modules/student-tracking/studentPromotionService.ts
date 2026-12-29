import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";

const ruleValueSchema = z.union([z.number(), z.string(), z.boolean()]);
const ruleSchema = z.object({
  indicator: z.string(),
  operator: z.string(),
  expectedValue: ruleValueSchema,
  actualValue: ruleValueSchema.nullable(),
  passed: z.boolean(),
});
export type PromotionRule = z.infer<typeof ruleSchema>;

/** Only what the student sees: the names and notes of the staff are left out. */
const promotionSchema = z.object({
  id: z.string(),
  periodCode: z.string(),
  previousSemester: z.number().int(),
  newSemester: z.number().int(),
  result: z.enum(["PROMOTED", "NOT_PROMOTED", "EXCEPTION_APPROVED"]),
  graduated: z.boolean(),
  evaluatedRules: z.array(ruleSchema),
  createdAt: z.string(),
});
export type StudentPromotion = z.infer<typeof promotionSchema>;

const improvementPlanSchema = z.object({ semester: z.number().int(), status: z.string(), description: z.string() });
export type ImprovementPlan = z.infer<typeof improvementPlanSchema>;

export const studentPromotionService = {
  /** The backend limits the list to the student of the session. */
  async page(page: number, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), limit: "10" });
    return parsePage(promotionSchema, await httpClient.get<unknown>(`/promotions?${params}`, { signal }), "las promociones");
  },

  /** `null` when the promotion has no plan. */
  async improvementPlan(id: string, signal?: AbortSignal): Promise<ImprovementPlan | null> {
    try {
      return improvementPlanSchema.parse(await httpClient.get<unknown>(`/promotions/${encodeURIComponent(id)}/improvement-plan`, { signal }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
};
