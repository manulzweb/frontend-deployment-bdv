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
import type { PromotionEvaluationItem, PromotionExceptionItem } from "../types/promotion.types";
import { promotionErrorMessage } from "../utils/apiMessages";

interface ExceptionRequestModalProps {
  evaluation: PromotionEvaluationItem;
  onClose: () => void;
  onCreated: (created: PromotionExceptionItem) => void;
}

const schema = Yup.object({
  reason: Yup.string()
    .trim()
    .min(1, "La justificación es obligatoria.")
    .max(500, "Máximo 500 caracteres.")
    .required("La justificación es obligatoria."),
});

export function ExceptionRequestModal({
  evaluation,
  onClose,
  onCreated,
}: ExceptionRequestModalProps) {
  const formId = useId();
  const memoryKey = `promotion-exception:${evaluation.id}`;
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useFormik<{ reason: string }>({
    initialValues: { reason: "" },
    validationSchema: schema,
    onSubmit: async (values) => {
      setServerError(null);
      try {
        const created = await promotionService.requestException({
          evaluationId: evaluation.id,
          reason: values.reason.trim(),
        });
        notifyDataChanged();
        toast.success("Solicitud de excepción enviada a Administración.");
        forgetDraft(memoryKey);
        onCreated(created);
      } catch (error) {
        setServerError(
          promotionErrorMessage(error, "No se pudo registrar la solicitud de excepción."),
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
      title="Solicitar excepción de promoción"
      description={`${evaluation.beneficiaryName} · ${evaluation.programName} · Periodo ${evaluation.periodCode}`}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" disabled={busy} onClick={() => { forgetDraft(memoryKey); onClose(); }}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} className="w-full sm:w-auto" disabled={busy}>
            {busy ? "Enviando…" : "Enviar solicitud"}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={form.handleSubmit} className="grid gap-4" noValidate>
        <p className="text-sm text-muted">
          Esta solicitud quedará en revisión exclusiva del Administrador antes de poder aprobar la promoción del estudiante.
        </p>

        <label className="grid gap-1.5">
          <span className="field-label mb-0">Justificación de la excepción *</span>
          <textarea
            {...form.getFieldProps("reason")}
            rows={4}
            maxLength={500}
            disabled={busy}
            aria-invalid={Boolean(reasonError)}
            placeholder="Explica las razones de fuerza mayor o el acuerdo de recuperación académica..."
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
