import { useFormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useId, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";
import { Modal } from "~/shared/components/Modal";
import { Button } from "~/shared/ui/primitives";
import { notifyDataChanged } from "~/shell/data";
import { CLASSIFICATION_OPTIONS } from "../constants/promotions";
import { promotionService } from "../services/promotionService";
import type { PromotionClassification, PromotionEvaluationItem } from "../types/promotion.types";
import { promotionErrorMessage } from "../utils/apiMessages";

interface ManualAdjustmentModalProps {
  evaluation: PromotionEvaluationItem;
  onClose: () => void;
  onSaved: (updated: PromotionEvaluationItem) => void;
}

const schema = Yup.object({
  classification: Yup.mixed<PromotionClassification>()
    .oneOf(["ELIGIBLE", "NOT_ELIGIBLE", "REQUIRES_DECISION"])
    .required("Selecciona una clasificación."),
  reason: Yup.string()
    .trim()
    .min(1, "El motivo del ajuste es obligatorio.")
    .max(500, "Máximo 500 caracteres.")
    .required("El motivo del ajuste es obligatorio."),
});

export function ManualAdjustmentModal({
  evaluation,
  onClose,
  onSaved,
}: ManualAdjustmentModalProps) {
  const formId = useId();
  const memoryKey = `promotion-adjust:${evaluation.id}`;
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useFormik<{ classification: PromotionClassification; reason: string }>({
    initialValues: {
      classification: evaluation.effectiveClassification,
      reason: "",
    },
    validationSchema: schema,
    onSubmit: async (values) => {
      setServerError(null);
      try {
        const updated = await promotionService.adjustEvaluation(evaluation.id, {
          classification: values.classification,
          reason: values.reason.trim(),
        });
        notifyDataChanged();
        toast.success("Clasificación de promoción actualizada.");
        forgetDraft(memoryKey);
        onSaved(updated);
      } catch (error) {
        setServerError(
          promotionErrorMessage(error, "No se pudo guardar el ajuste manual."),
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
      title="Ajustar clasificación manualmente"
      description={`${evaluation.beneficiaryName} · Periodo ${evaluation.periodCode}`}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" disabled={busy} onClick={() => { forgetDraft(memoryKey); onClose(); }}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} className="w-full sm:w-auto" disabled={busy}>
            {busy ? "Guardando…" : "Guardar ajuste"}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={form.handleSubmit} className="grid gap-4" noValidate>
        <label className="grid gap-1.5">
          <span className="field-label mb-0">Clasificación efectiva</span>
          <select
            {...form.getFieldProps("classification")}
            disabled={busy}
            className="input"
          >
            {CLASSIFICATION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="field-label mb-0">Motivo del ajuste *</span>
          <textarea
            {...form.getFieldProps("reason")}
            rows={3}
            maxLength={500}
            disabled={busy}
            aria-invalid={Boolean(reasonError)}
            placeholder="Describe el soporte académico o administrativo que justifica el ajuste..."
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
