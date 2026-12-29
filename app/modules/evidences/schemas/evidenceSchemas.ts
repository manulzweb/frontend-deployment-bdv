import { z } from "zod";

export const EVIDENCE_FILE_FORMATS = ["PDF", "WORD", "PNG", "JPG"] as const;
export type EvidenceFileFormat = (typeof EVIDENCE_FILE_FORMATS)[number];

export const EVIDENCE_STATUSES = ["PENDING", "ACCEPTED", "REJECTED"] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

export const REVIEW_DECISIONS = ["ACCEPTED", "REJECTED"] as const;
export type EvidenceReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const MAX_REVIEW_COMMENT_LENGTH = 1000;

const id = z.string().min(1);

/** Matches `evidenceResponseSchema` in `bdv-backend/app/src/modules/evidences/schemas/evidence-response.schema.ts`. */
export const evidenceItemSchema = z.object({
  id,
  beneficiaryId: id,
  planId: z.string().nullable(),
  interviewId: z.string().nullable(),
  trackingRecordId: z.string().nullable(),
  previousEvidenceId: z.string().nullable(),
  reviewComment: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  reviewedById: z.string().nullable(),
  periodId: id,
  evidenceType: z.string().min(1),
  description: z.string().nullable(),
  fileFormat: z.enum(EVIDENCE_FILE_FORMATS),
  sizeBytes: z.number().int().min(1),
  fileHash: z.string().min(1),
  version: z.number().int().min(1),
  status: z.enum(EVIDENCE_STATUSES),
  uploadedById: id,
  uploadedAt: z.string(),
});

export type EvidenceItem = z.infer<typeof evidenceItemSchema>;

/** Matches `reviewEvidenceSchema` in `bdv-backend`: comment is mandatory on REJECTED and optional on ACCEPTED. */
export const reviewEvidencePayloadSchema = z
  .object({
    status: z.enum(REVIEW_DECISIONS),
    comment: z
      .string()
      .trim()
      .min(1, "El comentario no puede estar vacío.")
      .max(MAX_REVIEW_COMMENT_LENGTH, `Máximo ${MAX_REVIEW_COMMENT_LENGTH} caracteres.`)
      .optional(),
  })
  .refine(({ status, comment }) => status !== "REJECTED" || Boolean(comment?.trim()), {
    path: ["comment"],
    message: "Indica el motivo al rechazar una evidencia.",
  });

export type ReviewEvidencePayload = z.infer<typeof reviewEvidencePayloadSchema>;
