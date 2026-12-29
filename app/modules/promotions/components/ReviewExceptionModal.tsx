import { useFormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useId, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";
import { Modal } from "~/shared/components/Modal";
import { Button } from "~/shared/ui/primitives";
import { notifyDataChanged } from "~/shell/data";
import { promotionService } from "../services/promotionService";
import type { PromotionExceptionItem } from "../types/promotion.types";
import { promotionErrorMessage } from "../utils/apiMessages";

interface ReviewExceptionModalProps {
  exceptionItem: PromotionExceptionItem;
  mode: "approve" | "reject";
  onClose: () => void;
  onReviewed: (updated: PromotionExceptionItem) => void;
}

export function ReviewExceptionModal({
  exceptionItem,
  mode,
  onClose,
  onReviewed,
}: ReviewExceptionModalProps) {
  const formId = useId();
  const memoryKey = `promotion-review:${exceptionItem.id}:${mode}`;
  const [serverError, setServerError] = useState<string | null>(null);
  const isReject = mode === "reject";

  const schema = Yup.object({
    reason: isReject
      ? Yup.string()
          .trim()
          .min(1, "Debes indicar el motivo del rechazo.")
          .max(500, "Máximo 500 caracteres.")
          .required("Debes indicar el motivo del rechazo.")
      : Yup.string().trim().max(500, "Máximo 500 caracteres."),
  });

  const form = useFormik<{ reason: string }>({
    initialValues: { reason: "" },
    validationSchema: schema,
    onSubmit: async (values) => {
      setServerError(null);
      try {
        const updated = isReject
          ? await promotionService.rejectException(exceptionItem.id, values.reason.trim())
          : await promotionService.approveException(exceptionItem.id, values.reason.trim() || undefined);
        notifyDataChanged();
        toast.success(isReject ? "Excepción rechazada." : "Excepción aprobada.");
        forgetDraft(memoryKey);
        onReviewed(updated);
      } catch (error) {
        setServerError(
          promotionErrorMessage(
            error,
            isReject
              ? "No se pudo rechazar la solicitud de excepción."
              : "No se pudo aprobar la solicitud de excepción.",
          ),
        );
      }
    },
  });

  useFormMemory(memoryKey, form);
  const busy = form.isSubmitting;
  const reasonError = form.touched.reason && form.errors.reason;

  return (
    <Modal
      isOpen
      onClose={onClose}
      fixedHeader
      closeDisabled={busy}
      title={isReject ? "Rechazar solicitud de excepción" : "Aprobar solicitud de excepción"}
      description={`${exceptionItem.beneficiaryName} · ${exceptionItem.iesName} · Periodo ${exceptionItem.periodCode}`}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" disabled={busy} onClick={() => { forgetDraft(memoryKey); onClose(); }}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={isReject ? "danger" : "primary"}
            className="w-full sm:w-auto"
            disabled={busy}
          >
            {busy ? "Procesando…" : isReject ? "Confirmar rechazo" : "Aprobar excepción"}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={form.handleSubmit} className="grid gap-4" noValidate>
        <div className="rounded-[14px] border border-line bg-surface-2 px-3.5 py-2.5 text-sm">
          <p className="text-xs font-semibold text-muted">Justificación de la IES</p>
          <p className="mt-1 text-ink [overflow-wrap:anywhere]">{exceptionItem.reason}</p>
        </div>

        <label className="grid gap-1.5">
          <span className="field-label mb-0">
            {isReject ? "Motivo de rechazo *" : "Comentario de aprobación (opcional)"}
          </span>
          <textarea
            {...form.getFieldProps("reason")}
            rows={3}
            maxLength={500}
            disabled={busy}
            aria-invalid={Boolean(reasonError)}
            placeholder={
              isReject
                ? "Explica por qué se rechaza la solicitud..."
                : "Agrega observaciones o condiciones de seguimiento (opcional)..."
            }
            className="input resize-y py-2"
          />
          {reasonError && (
            <span role="alert" className="field-error mt-0">
              {reasonError}
            </span>
          )}
        </label>

        {serverError && (
          <div role="alert" className="rounded-[14px] bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            {serverError}
          </div>
        )}
      </form>
    </Modal>
  );
}
