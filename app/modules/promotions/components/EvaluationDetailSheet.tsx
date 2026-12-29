import { Award, FileWarning, Play, Sliders } from "lucide-react";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { BottomSheet } from "~/shared/ui/Sheet";
import { Button } from "~/shared/ui/primitives";
import {
  EXCEPTION_STATUS_BADGES,
  PROMOTION_CLASSIFICATION_BADGES,
  PROMOTION_RESULT_BADGES,
} from "../constants/promotions";
import type { PromotionEvaluationItem } from "../types/promotion.types";
import { RuleListCard } from "./RuleListCard";

interface EvaluationDetailSheetProps {
  evaluation: PromotionEvaluationItem;
  canRunPromotion: boolean;
  onClose: () => void;
  onAdjust: (item: PromotionEvaluationItem) => void;
  onRequestException: (item: PromotionEvaluationItem) => void;
  onExecute: (item: PromotionEvaluationItem) => void;
}

export function EvaluationDetailSheet({
  evaluation,
  canRunPromotion,
  onClose,
  onAdjust,
  onRequestException,
  onExecute,
}: EvaluationDetailSheetProps) {
  const alreadyPromoted = Boolean(evaluation.promotion);
  const canRequestException =
    canRunPromotion &&
    !alreadyPromoted &&
    evaluation.effectiveClassification !== "ELIGIBLE" &&
    !evaluation.exceptionRequest;

  return (
    <BottomSheet
      open
      wide
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Detalle de evaluación"
      description={`${evaluation.beneficiaryName} · Doc. ${evaluation.documentNumber}`}
    >
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-line bg-surface-2 px-4 py-3">
          <div className="min-w-0">
            <p className="font-semibold text-ink">{evaluation.programName}</p>
            <p className="text-xs text-muted">
              {evaluation.iesName} · Periodo {evaluation.periodCode} · Semestre {evaluation.currentSemester} / {evaluation.programDurationSemesters}
            </p>
          </div>
          <StatusBadge
            status={evaluation.effectiveClassification}
            options={PROMOTION_CLASSIFICATION_BADGES}
          />
        </div>

        {evaluation.willGraduateIfPromoted && (
          <div className="flex items-center gap-2 rounded-[14px] border border-secondary/30 bg-secondary-soft px-3.5 py-2.5 text-xs font-semibold text-secondary">
            <Award size={16} aria-hidden />
            Cursa su último semestre: al promover pasará a estado Egresado.
          </div>
        )}

        <dl className="tnum grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-surface p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Nota final</dt>
            <dd className="font-bold text-ink">
              {evaluation.finalGrade !== null ? evaluation.finalGrade.toFixed(2) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Materias perdidas</dt>
            <dd className="font-bold text-ink">{evaluation.failedSubjects ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Asistencia</dt>
            <dd className="font-bold text-ink">
              {evaluation.attendancePct !== null ? `${evaluation.attendancePct}%` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Inglés extracurricular</dt>
            <dd className="font-bold text-ink">
              {evaluation.englishPassed === null
                ? "No aplica / sin dato"
                : evaluation.englishPassed
                  ? "Aprobado"
                  : "Reprobado"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Autorreporte</dt>
            <dd className="font-bold text-ink">
              {evaluation.selfReportSubmitted ? "Diligenciado" : "Pendiente"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Clasificación calculada</dt>
            <dd className="mt-0.5">
              <StatusBadge
                status={evaluation.computedClassification}
                options={PROMOTION_CLASSIFICATION_BADGES}
              />
            </dd>
          </div>
        </dl>

        {evaluation.manualAdjustmentReason && (
          <div className="rounded-[14px] border border-line bg-surface-2 px-4 py-3 text-sm">
            <p className="text-xs font-semibold text-muted">
              Ajuste manual {evaluation.adjustedByName ? `por ${evaluation.adjustedByName}` : ""}
              {evaluation.adjustedAt ? ` · ${formatDateTime(evaluation.adjustedAt)}` : ""}
            </p>
            <p className="mt-1 text-ink">{evaluation.manualAdjustmentReason}</p>
          </div>
        )}

        {evaluation.exceptionRequest && (
          <div className="rounded-[14px] border border-line bg-surface-2 px-4 py-3 text-sm space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted">Solicitud de excepción</span>
              <StatusBadge
                status={evaluation.exceptionRequest.status}
                options={EXCEPTION_STATUS_BADGES}
              />
            </div>
            <p className="text-ink">{evaluation.exceptionRequest.reason}</p>
            {evaluation.exceptionRequest.reviewComment && (
              <p className="text-xs text-muted">
                Respuesta: <span className="text-ink">{evaluation.exceptionRequest.reviewComment}</span>
              </p>
            )}
          </div>
        )}

        {evaluation.promotion && (
          <div className="rounded-[14px] border border-secondary/30 bg-secondary-soft px-4 py-3 text-sm space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-secondary">Promoción ejecutada</span>
              <StatusBadge
                status={evaluation.promotion.result}
                options={PROMOTION_RESULT_BADGES}
              />
            </div>
            <p className="tnum text-xs text-ink">
              Semestre {evaluation.promotion.previousSemester} → {evaluation.promotion.newSemester} ·{" "}
              {formatDateTime(evaluation.promotion.createdAt)}
            </p>
            {evaluation.promotion.notes && (
              <p className="text-xs text-muted">{evaluation.promotion.notes}</p>
            )}
          </div>
        )}

        <RuleListCard rules={evaluation.evaluatedRules} />

        {canRunPromotion && !alreadyPromoted && (
          <div className="grid gap-2 border-t border-line pt-4 sm:grid-cols-3">
            <Button variant="secondary" onClick={() => onAdjust(evaluation)}>
              <Sliders size={15} aria-hidden /> Ajustar clasificación
            </Button>
            {canRequestException && (
              <Button variant="secondary" onClick={() => onRequestException(evaluation)}>
                <FileWarning size={15} aria-hidden /> Pedir excepción
              </Button>
            )}
            <Button onClick={() => onExecute(evaluation)}>
              <Play size={15} aria-hidden /> Ejecutar
            </Button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
