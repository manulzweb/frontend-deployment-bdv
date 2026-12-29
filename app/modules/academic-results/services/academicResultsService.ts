import { z } from "zod";
import { fetchAllPages } from "~/shared/api/pagination";

/**
 * The part of `GET /tracking-records` that BDV-009 shows. Every grade and the academic
 * status are computed by the backend: this module only reads them.
 */
const academicResultSchema = z.object({
  id: z.string().min(1),
  periodId: z.string(),
  periodCode: z.string(),
  semester: z.number().int(),
  estimatedGrade: z.number().nullable(),
  finalGrade: z.number().nullable(),
  normalizedGrade: z.number().nullable(),
  academicStatus: z.enum(["PASSED", "FAILED", "AT_RISK", "IN_PROGRESS"]),
  components: z.array(z.object({ id: z.string(), name: z.string(), position: z.number().int() })),
  cutoffGrades: z.array(z.object({ id: z.string().optional(), componentId: z.string(), status: z.enum(["DRAFT", "SUBMITTED"]) })),
});

export type AcademicResult = z.output<typeof academicResultSchema>;
export type AcademicStatus = AcademicResult["academicStatus"];

export const academicResultsService = {
  /** Results of a beneficiary, one per academic period, newest period first. */
  async listByBeneficiary(beneficiaryId: string, signal?: AbortSignal): Promise<AcademicResult[]> {
    const results = await fetchAllPages(
      "/tracking-records", academicResultSchema, "resultados académicos", { beneficiaryId }, signal,
    );
    return results.sort((a, b) => b.periodCode.localeCompare(a.periodCode));
  },
};
