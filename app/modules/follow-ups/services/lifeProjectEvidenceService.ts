import { z } from "zod";
import { apiFetch } from "~/features/auth/auth";
import { httpClient } from "~/shared/api/httpClient";
import { fetchAllPages } from "~/shared/api/pagination";

const evidenceSchema = z.object({
  id: z.string(),
  beneficiaryId: z.string(),
  trackingRecordId: z.string().nullable(),
  periodId: z.string(),
  evidenceType: z.string(),
  description: z.string().nullable(),
  fileFormat: z.enum(["PDF", "WORD", "PNG", "JPG"]),
  sizeBytes: z.number().int().positive(),
  version: z.number().int().positive(),
  status: z.enum(["PENDING", "ACCEPTED", "REJECTED"]),
  uploadedAt: z.string(),
});

export type LifeProjectEvidence = z.infer<typeof evidenceSchema>;

const evidenceType = "LIFE_PROJECT";
const evidencePath = (beneficiaryId: string) =>
  `/beneficiaries/${encodeURIComponent(beneficiaryId)}/evidences`;

export const lifeProjectEvidenceService = {
  async list(beneficiaryId: string, periodId: string, trackingRecordId: string, signal?: AbortSignal) {
    const evidences = await fetchAllPages(
      evidencePath(beneficiaryId),
      evidenceSchema,
      "las evidencias",
      { periodId },
      signal,
    );
    return evidences.filter(
      (item) => item.trackingRecordId === trackingRecordId && item.evidenceType === evidenceType,
    );
  },

  async upload(input: {
    beneficiaryId: string;
    periodId: string;
    trackingRecordId: string;
    file: File;
    description: string;
  }) {
    const form = new FormData();
    form.append("file", input.file);
    form.append("periodId", input.periodId);
    form.append("trackingRecordId", input.trackingRecordId);
    form.append("evidenceType", evidenceType);
    if (input.description.trim()) form.append("description", input.description.trim());
    const body = await httpClient.post<unknown>(evidencePath(input.beneficiaryId), form);
    return evidenceSchema.parse(body);
  },

  async download(beneficiaryId: string, evidenceId: string) {
    const response = await apiFetch(
      `${evidencePath(beneficiaryId)}/${encodeURIComponent(evidenceId)}/file`,
      { cache: "no-store" },
    );
    const fileName = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/i)?.[1];
    return { blob: await response.blob(), fileName: fileName ?? `evidence-${evidenceId}` };
  },
};

export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
export const EVIDENCE_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg";
