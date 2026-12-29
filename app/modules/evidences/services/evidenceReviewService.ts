import { apiFetch } from "~/features/auth/auth";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";
import { EVIDENCE_DEFAULT_EXTENSION } from "../constants/evidenceLabels";
import {
  evidenceItemSchema,
  reviewEvidencePayloadSchema,
  type EvidenceItem,
  type ReviewEvidencePayload,
} from "../schemas/evidenceSchemas";

export interface BeneficiaryEvidencesQuery {
  page?: number;
  limit?: number;
  periodId?: string;
}

const enc = encodeURIComponent;
const basePath = (beneficiaryId: string) => `/beneficiaries/${enc(beneficiaryId)}/evidences`;

export function filenameFromDisposition(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, "")) || fallback;
    } catch {
      return fallback;
    }
  }
  const basicMatch = /filename="?([^";]+)"?/i.exec(disposition);
  return basicMatch?.[1]?.trim() || fallback;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lists one page of evidences for a beneficiary (`GET /beneficiaries/:id/evidences`). */
export async function listBeneficiaryEvidences(
  beneficiaryId: string,
  query: BeneficiaryEvidencesQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 20),
  });
  if (query.periodId?.trim()) params.set("periodId", query.periodId.trim());
  const body = await httpClient.get<unknown>(`${basePath(beneficiaryId)}?${params}`, { signal });
  return parsePage(evidenceItemSchema, body, "las evidencias");
}

/** Approves or rejects a PENDING evidence (`PATCH /beneficiaries/:id/evidences/:evidenceId/review`). */
export async function reviewEvidence(
  beneficiaryId: string,
  evidenceId: string,
  payload: ReviewEvidencePayload,
): Promise<EvidenceItem> {
  const valid = reviewEvidencePayloadSchema.parse({
    status: payload.status,
    comment: payload.comment?.trim() ? payload.comment : undefined,
  });
  const body = await httpClient.patch<unknown>(
    `${basePath(beneficiaryId)}/${enc(evidenceId)}/review`,
    valid,
  );
  const parsed = evidenceItemSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(0, "La respuesta de revisión de evidencia no tiene el formato esperado.", parsed.error.issues);
  }
  return parsed.data;
}

/** Downloads an evidence binary stream (`GET /beneficiaries/:id/evidences/:evidenceId/file`). */
export async function downloadBeneficiaryEvidence(
  beneficiaryId: string,
  evidence: Pick<EvidenceItem, "id" | "fileFormat">,
): Promise<string> {
  const response = await apiFetch(
    `${basePath(beneficiaryId)}/${enc(evidence.id)}/file`,
    { cache: "no-store" },
  );
  const fallback = `evidence-${evidence.id}.${EVIDENCE_DEFAULT_EXTENSION[evidence.fileFormat]}`;
  const fileName = filenameFromDisposition(response.headers.get("Content-Disposition"), fallback);
  const blob = await response.blob();
  triggerDownload(blob, fileName);
  return fileName;
}

export const evidenceReviewService = {
  listBeneficiaryEvidences,
  reviewEvidence,
  downloadBeneficiaryEvidence,
};
