import { useFormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useId, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { Modal } from "~/shared/components/Modal";
import { Button } from "~/shared/ui/primitives";
import { notifyDataChanged } from "~/shell/data";
import { promotionService } from "../services/promotionService";
import type {
  PromotionEvaluationItem,
  PromotionExecutionResult,
} from "../types/promotion.types";
import { promotionErrorMessage } from "../utils/apiMessages";

interface ExecutePromotionModalProps {
  periodId: string;
  periodCode: string;
  iesId?: string;
  openPeriods: AcademicPeriod[];
  /** Present when executing for a single student row; omitted for bulk execution. */
  evaluation?: PromotionEvaluationItem;
  onClose: () => void;
  onExecuted: (result: PromotionExecutionResult) => void;
}

const schema = Yup.object({
  decision: Yup.string().oneOf(["AUTO", "PROMOTE", "NOT_PROMOTE"]).required(),
  targetPeriodId: Yup.string(),
  notes: Yup.string().trim().max(500, "Máximo 500 caracteres."),
});

export function ExecutePromotionModal({
  periodId,
  periodCode,
  iesId,
  openPeriods,
  evaluation,
  onClose,
  onExecuted,
}: ExecutePromotionModalProps) {
  const formId = useId();
  const memoryKey = `promotion-run:${periodId}:${evaluation?.id ?? iesId ?? "all"}`;
  const [serverError, setServerError] = useState<string | null>(null);
  const availableTargetPeriods = openPeriods.filter((p) => p.id !== periodId);
  const isIndividual = Boolean(evaluation);
  const needsExplicitChoice =
    evaluation?.effectiveClassification === "REQUIRES_DECISION" &&
    evaluation.exceptionRequest?.status !== "APPROVED";
  const canPromoteIndividual =
    evaluation?.effectiveClassification !== "NOT_ELIGIBLE" ||
    evaluation?.exceptionRequest?.status === "APPROVED";

  const initialDecision: "AUTO" | "PROMOTE" | "NOT_PROMOTE" = isIndividual
    ? evaluation?.exceptionRequest?.status === "APPROVED" ||
      evaluation?.effectiveClassification === "ELIGIBLE" ||
      evaluation?.effectiveClassification === "REQUIRES_DECISION"
      ? "PROMOTE"
      : "NOT_PROMOTE"
    : "AUTO";

  const form = useFormik<{
    decision: "AUTO" | "PROMOTE" | "NOT_PROMOTE";
    targetPeriodId: string;
    notes: string;
  }>({
    initialValues: {
      decision: initialDecision,
      targetPeriodId: availableTargetPeriods[0]?.id ?? "",
      notes: "",
    },
    validationSchema: schema,
    onSubmit: async (values) => {
      setServerError(null);
      try {
        const result = await promotionService.execute({
          periodId,
          iesId: evaluation?.iesId ?? (iesId || undefined),
          targetPeriodId: values.targetPeriodId || undefined,
          ...(evaluation && {
            beneficiaryIds: [evaluation.beneficiaryId],
            ...(values.decision !== "AUTO" && {
              decisions: [
                {
                  beneficiaryId: evaluation.beneficiaryId,
                  decision: values.decision,
                  ...(values.notes.trim() && { notes: values.notes.trim() }),
                },
              ],
            }),
          }),
          ...(values.notes.trim() && { notes: values.notes.trim() }),
        });

        notifyDataChanged();
        toast.success(
          result.executedCount === 1
            ? "Promoción ejecutada correctamente."
            : `Promoción masiva ejecutada: ${result.executedCount} estudiante(s) procesados.`,
        );
        forgetDraft(memoryKey);
        onExecuted(result);
      } catch (error) {
        setServerError(
          promotionErrorMessage(error, "No se pudo ejecutar la promoción."),
        );
      }
    },
  });

  useFormMemory(memoryKey, form);
  const busy = form.isSubmitting;
  const graduationWarning =
    evaluation?.willGraduateIfPromoted && form.values.decision === "PROMOTE";

  return (
    <Modal
      isOpen
      onClose={onClose}
      fixedHeader
      closeDisabled={busy}
      title={isIndividual ? "Ejecutar promoción individual" : "Confirmar ejecución masiva de promoción"}
      description={
        evaluation
          ? `${evaluation.beneficiaryName} · ${evaluation.programName} · Periodo ${periodCode}`
          : `Periodo ${periodCode} · Aplica las promociones y excepciones aprobadas.`
      }
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" disabled={busy} onClick={() => { forgetDraft(memoryKey); onClose(); }}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} className="w-full sm:w-auto" disabled={busy}>
            {busy ? "Ejecutando…" : isIndividual ? "Confirmar promoción" : "Confirmar y ejecutar"}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={form.handleSubmit} className="grid gap-4" noValidate>
        {evaluation ? (
          <div className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Semestre actual</span>
              <strong className="tnum text-ink">
                {evaluation.currentSemester} de {evaluation.programDurationSemesters}
              </strong>
            </div>

            {evaluation.exceptionRequest?.status === "APPROVED" ? (
              <p className="text-xs font-semibold text-secondary">
                Tiene excepción aprobada: al promover se registrará como «Promovido (excepción)».
              </p>
            ) : needsExplicitChoice ? (
              <p className="text-xs font-medium text-warning">
                Este estudiante requiere decisión explícita antes de confirmar.
              </p>
            ) : null}

            <label className="grid gap-1.5 pt-1">
              <span className="field-label mb-0">Decisión de promoción</span>
              <select
                {...form.getFieldProps("decision")}
                disabled={busy}
                className="input"
              >
                {canPromoteIndividual && (
                  <option value="PROMOTE">
                    {evaluation.willGraduateIfPromoted
                      ? "Promover y marcar como Egresado (GRADUATED)"
                      : `Promover a semestre ${evaluation.currentSemester + 1}`}
                  </option>
                )}
                <option value="NOT_PROMOTE">
                  No promover (permanece en semestre {evaluation.currentSemester})
                </option>
              </select>
            </label>
          </div>
        ) : (
          <div className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5 text-sm">
            <p className="text-ink">
              Los estudiantes clasificados como <strong>Apto</strong> o con excepción <strong>Aprobada</strong> avanzarán al siguiente semestre (o pasarán a <strong>Egresado</strong> si completan su plan de estudios). Quienes sigan como <strong>Requiere decisión</strong> deben ajustarse o decidirse individualmente primero.
            </p>
            <p className="text-xs font-medium text-muted">
              Esta operación actualiza los semestres vigentes y genera el historial oficial para el periodo {periodCode}.
            </p>
          </div>
        )}

        {graduationWarning && (
          <div className="rounded-[14px] border border-secondary/30 bg-secondary-soft px-3.5 py-2.5 text-xs font-medium text-secondary">
            Completa el último semestre de su programa: cambiará a estado Egresado y no se le creará ficha para el siguiente periodo.
          </div>
        )}

        {!graduationWarning && availableTargetPeriods.length > 0 && (
          <label className="grid gap-1.5">
            <span className="field-label mb-0">
              Periodo abierto para abrir fichas nuevas (opcional)
            </span>
            <select
              {...form.getFieldProps("targetPeriodId")}
              disabled={busy}
              className="input"
            >
              <option value="">No generar aún (esperar apertura del siguiente periodo)</option>
              {availableTargetPeriods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.code}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="grid gap-1.5">
          <span className="field-label mb-0">Notas u observaciones (opcional)</span>
          <textarea
            {...form.getFieldProps("notes")}
            rows={2}
            maxLength={500}
            disabled={busy}
            placeholder="Acta, comité o nota aclaratoria..."
            className="input resize-y py-2"
          />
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
