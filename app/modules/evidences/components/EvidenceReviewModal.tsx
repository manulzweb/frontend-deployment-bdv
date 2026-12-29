import { useRemembered } from "~/shared/useRemembered";
import { forgetDraft } from "~/shared/draftMemory";
import { useId, useState, type FormEvent } from "react";
import { Check, XCircle } from "lucide-react";
import { toast } from "sonner";
import { errorText } from "~/modules/students/utils/errors";
import { Modal } from "~/shared/components/Modal";
import { Button } from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { notifyDataChanged } from "~/shell/data";
import {
  EVIDENCE_FORMAT_LABELS,
  formatEvidenceSize,
  formatEvidenceType,
} from "../constants/evidenceLabels";
import {
  MAX_REVIEW_COMMENT_LENGTH,
  reviewEvidencePayloadSchema,
  type EvidenceItem,
  type EvidenceReviewDecision,
} from "../schemas/evidenceSchemas";
import { reviewEvidence } from "../services/evidenceReviewService";

export type ReviewableEvidence = Pick<
  EvidenceItem,
  "id" | "evidenceType" | "version" | "fileFormat" | "sizeBytes" | "description"
>;

interface EvidenceReviewModalProps {
  isOpen: boolean;
  beneficiaryId: string;
  evidence: ReviewableEvidence;
  onClose: () => void;
  onReviewed: (updated: EvidenceItem) => void;
}

/** Modal to accept or reject a PENDING evidence (`PATCH /beneficiaries/:id/evidences/:evidenceId/review`). */
export function EvidenceReviewModal({
  isOpen,
  beneficiaryId,
  evidence,
  onClose,
  onReviewed,
}: EvidenceReviewModalProps) {
  const formId = useId();
  const commentId = useId();
  const submitOnce = useSingleSubmission();

  const memoryKey = `evidence-review:${evidence.id}`;
  const [status, setStatus] = useRemembered<EvidenceReviewDecision>(`${memoryKey}/status`, "ACCEPTED");
  const [comment, setComment] = useRemembered(`${memoryKey}/comment`, "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const rejecting = status === "REJECTED";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = reviewEvidencePayloadSchema.safeParse({
      status,
      comment: comment.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revisa los campos antes de confirmar.");
      return;
    }

    await submitOnce(async () => {
      setSubmitting(true);
      setError(null);
      try {
        const updated = await reviewEvidence(beneficiaryId, evidence.id, parsed.data);
        notifyDataChanged();
        toast.success(status === "ACCEPTED" ? "Evidencia aceptada" : "Evidencia rechazada");
        forgetDraft(memoryKey);
        onReviewed(updated);
      } catch (cause) {
        const message = errorText(cause, "No se pudo guardar la revisión de la evidencia.");
        setError(message);
        toast.error(message);
      } finally {
        setSubmitting(false);
      }
    });
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      fixedHeader
      closeDisabled={submitting}
      title="Revisar evidencia"
      description={`${formatEvidenceType(evidence.evidenceType)} · v${evidence.version} · ${EVIDENCE_FORMAT_LABELS[evidence.fileFormat]} (${formatEvidenceSize(evidence.sizeBytes)})`}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-auto"
            disabled={submitting}
            onClick={() => { forgetDraft(memoryKey); onClose(); }}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={rejecting ? "danger" : "primary"}
            className="w-full sm:w-auto"
            disabled={submitting}
          >
            {rejecting ? <XCircle size={17} aria-hidden /> : <Check size={17} aria-hidden />}
            {submitting ? "Guardando…" : rejecting ? "Rechazar evidencia" : "Aceptar evidencia"}
          </Button>
        </div>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit} className="grid gap-4">
        {evidence.description && (
          <div className="rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5 text-sm">
            <p className="text-xs font-medium text-muted">Descripción registrada</p>
            <p className="mt-1 whitespace-pre-line text-ink [overflow-wrap:anywhere]">{evidence.description}</p>
          </div>
        )}

        <fieldset className="grid gap-2">
          <legend className="field-label mb-0">Decisión</legend>
          <div className="list-group">
            {[
              { value: "ACCEPTED" as const, label: "Aceptar evidencia", hint: "Cuenta como soporte válido." },
              { value: "REJECTED" as const, label: "Rechazar evidencia", hint: "Exige motivo y permite subsanación." },
            ].map((option) => (
              <label key={option.value} className="list-row cursor-pointer">
                <input
                  type="radio"
                  name="evidence-review-status"
                  value={option.value}
                  checked={status === option.value}
                  disabled={submitting}
                  onChange={() => {
                    setStatus(option.value);
                    setError(null);
                  }}
                  className="size-5 shrink-0 accent-[var(--accent)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-ink">{option.label}</span>
                  <span className="block text-xs text-muted">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-1.5">
          <label htmlFor={commentId} className="field-label mb-0">
            {rejecting ? (
              <>
                Motivo del rechazo <span aria-hidden className="text-danger">*</span>
              </>
            ) : (
              "Comentario de revisión (opcional)"
            )}
          </label>
          <textarea
            id={commentId}
            rows={3}
            maxLength={MAX_REVIEW_COMMENT_LENGTH}
            disabled={submitting}
            required={rejecting}
            value={comment}
            onChange={(event) => {
              setComment(event.target.value);
              setError(null);
            }}
            placeholder={
              rejecting
                ? "Indica qué debe corregirse en el documento"
                : "Observación opcional sobre el documento"
            }
            className="input resize-y py-2.5"
            aria-invalid={Boolean(error)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {error ? (
              <p role="alert" className="field-error mt-0">{error}</p>
            ) : (
              <span className="field-hint mt-0">
                {rejecting
                  ? "Obligatorio para rechazar; visible para la IES y el estudiante."
                  : "Se registra en la ficha de la evidencia."}
              </span>
            )}
            <span className="tnum text-xs text-muted">
              {comment.trim().length}/{MAX_REVIEW_COMMENT_LENGTH}
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
