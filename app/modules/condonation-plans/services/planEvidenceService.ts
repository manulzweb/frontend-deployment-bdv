import { z } from "zod";
import { lifeProjectEvidenceService } from "~/modules/follow-ups/services/lifeProjectEvidenceService";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";
import type { PlanStatus } from "./planService";

/** An evidence of `GET /beneficiaries/:id/evidences` (`evidenceResponseSchema`); only the fields the plan shows. */
const evidenceSchema = z.object({
  id: z.string().min(1),
  planId: z.string().nullable(),
  evidenceType: z.string().min(1).default("CONDONATION_PLAN"),
  version: z.number().int().min(1).default(1),
  description: z.string().nullable(),
  reviewComment: z.string().nullable(),
  fileFormat: z.enum(["PDF", "WORD", "PNG", "JPG"]),
  sizeBytes: z.number().int().positive(),
  status: z.enum(["PENDING", "ACCEPTED", "REJECTED"]),
  uploadedAt: z.string(),
});
export type PlanEvidence = z.infer<typeof evidenceSchema>;

export const PLAN_EVIDENCE_TYPE = "CONDONATION_PLAN";
/** Longest description the backend accepts. */
export const MAX_EVIDENCE_DESCRIPTION = 1000;

/** The plan an evidence belongs to; the backend checks that the three match. */
export interface EvidencePlan { id: string; beneficiaryId: string; periodId: string }

/** Statuses in which the backend takes files from the student; in the others the plan is in other hands (F10). */
const OPEN_STATUSES: readonly PlanStatus[] = ["DRAFT", "RETURNED", "APPROVED", "IN_PROGRESS"];
export const acceptsEvidence = (status: PlanStatus) => OPEN_STATUSES.includes(status);

const pathOf = (plan: EvidencePlan) => `/beneficiaries/${encodeURIComponent(plan.beneficiaryId)}/evidences`;

export const planEvidenceService = {
  /** Files of the plan, newest first; the backend filters by period but not by plan. */
  async list(plan: EvidencePlan, signal?: AbortSignal): Promise<PlanEvidence[]> {
    const evidences = await fetchAllPages(pathOf(plan), evidenceSchema, "las evidencias", { periodId: plan.periodId }, signal);
    return evidences.filter((item) => item.planId === plan.id);
  },

  async upload(plan: EvidencePlan, file: File, description: string): Promise<void> {
    const form = new FormData();
    form.append("file", file);
    form.append("planId", plan.id);
    form.append("periodId", plan.periodId);
    form.append("evidenceType", PLAN_EVIDENCE_TYPE);
    // The backend refuses an empty text.
    if (description.trim()) form.append("description", description.trim());
    await httpClient.post<unknown>(pathOf(plan), form);
  },

  /** The download does not depend on what the evidence is linked to. */
  download: lifeProjectEvidenceService.download,
};
