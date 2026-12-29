import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { useUsuario } from "~/features/auth/session";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { RISK_DOT_CLASSES, RISK_LABELS } from "~/modules/students/constants/risk";
import type { RiskLevel, Student } from "~/modules/students/types/student.types";
import { formatDateTime } from "~/modules/students/utils/format";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Skeleton } from "~/shared/ui/primitives";
import { currentPeriod, loadPeriods } from "~/shell/data";
import { riskService, type RiskAssessment, type RiskTrend } from "../services/riskService";
import { DIMENSION_LABELS, TREND_LABELS, splitAssessments, toRiskLevel } from "../utils/risk";
import { RiskExplanationModal } from "./RiskExplanationModal";
import { RiskHistoryModal } from "./RiskHistoryModal";

const RISK_STYLES: Record<RiskLevel, string> = {
  high: "bg-risk-high-fill/10 text-risk-high",
  low: "bg-risk-low/10 text-[var(--tone-teal)]",
  moderate: "bg-warning/10 text-warning",
  minimal: "bg-risk-min/10 text-[var(--tone-forest)]",
  none: "bg-surface-2 text-muted",
};

/** Statuses the engine follows (backend `RISK_TRACKED_STATUSES`). */
const TRACKED = new Set(["ACTIVE", "SUSPENDED"]);
const REASON_MAX = 500;

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; period: AcademicPeriod | null; assessments: RiskAssessment[] | null };

const errorText = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

/** F11: the traffic light the risk engine calculated for the student in the current period. */
export function StudentRiskSection({ student, titleClassName }: { student: Student; titleClassName: string }) {
  const me = useUsuario();
  const canRead = !!me?.permisos.includes("reportes:ver");
  const canExplain = !!me && (["estudiantes:consultar", "estudiantes:gestionar"] as const).some((p) => me.permisos.includes(p));
  const canRecalculate = !!me?.permisos.includes("estudiantes:gestionar") && TRACKED.has(student.status);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [revision, setRevision] = useState(0);
  const [explaining, setExplaining] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));
    loadPeriods()
      .then(async (periods) => {
        const period = currentPeriod(periods);
        const assessments = period ? await riskService.current(student.id, period.id, controller.signal) : null;
        if (!controller.signal.aborted) setLoad({ status: "ready", period, assessments });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoad({ status: "error", message: errorText(error, "No se pudo consultar el riesgo.") });
      });
    return () => controller.abort();
  }, [canRead, student.id, revision]);

  if (!canRead) return null;

  const ready = load.status === "ready" ? load : null;
  const split = splitAssessments(ready?.assessments ?? []);
  const period = ready?.period ?? null;
  const hasData = Boolean(ready?.assessments?.length);

  return (
    <section aria-labelledby="student-risk-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="student-risk-title" className={titleClassName}>Nivel de riesgo por dimensión</h3>
        {split.overall && (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold ${RISK_STYLES[toRiskLevel(split.overall.level)]}`}>
            <span aria-hidden className={`size-2 rounded-full ${RISK_DOT_CLASSES[toRiskLevel(split.overall.level)]}`} />
            General: {RISK_LABELS[toRiskLevel(split.overall.level)]}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-xs text-muted" aria-live="polite">
        {load.status === "loading" ? "Consultando el motor de riesgo…"
          : load.status === "error" ? load.message
          : !period ? "No hay un periodo académico para evaluar."
          : hasData && split.calculatedAt ? `Periodo ${period.code} · Última evaluación ${formatDateTime(split.calculatedAt)}`
          : `Periodo ${period.code} · Sin evaluación: el riesgo se calcula al registrar notas, bienestar o el plan de condonación.`}
      </p>

      {load.status === "loading" ? (
        <div className="mt-2 grid gap-2 @min-[460px]:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[52px]" />)}</div>
      ) : (
        <div className="mt-2 grid gap-x-3 gap-y-2 @min-[460px]:grid-cols-2">
          {split.dimensions.map(({ dimension, assessment }) => {
            const level = toRiskLevel(assessment?.level);
            return (
              <div key={dimension} className={`flex min-h-[52px] flex-wrap items-center justify-between gap-1 rounded-[10px] px-3 py-2 text-[13px] font-medium ${RISK_STYLES[level]}`}>
                <span className="text-ink">{DIMENSION_LABELS[dimension]}</span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span aria-hidden className={`size-2 rounded-full ${RISK_DOT_CLASSES[level]}`} />
                  {RISK_LABELS[level]}
                  {assessment?.trend && <Trend trend={assessment.trend} />}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        {load.status === "error" && <button type="button" className="btn btn-secondary" onClick={() => setRevision((v) => v + 1)}>Reintentar</button>}
        {hasData && canExplain && <button type="button" className="btn btn-secondary" onClick={() => setExplaining(true)}>Ver por qué</button>}
        <button type="button" className="btn btn-secondary" onClick={() => setHistoryOpen(true)}>Ver historial</button>
        {canRecalculate && period?.status === "OPEN" && (
          <button type="button" className="btn btn-ghost" onClick={() => setRecalculating(true)}>Recalcular</button>
        )}
      </div>

      {period && (
        <RiskExplanationModal isOpen={explaining} onClose={() => setExplaining(false)} studentId={student.id} studentName={student.fullName} period={period} />
      )}
      <RiskHistoryModal isOpen={historyOpen} onClose={() => setHistoryOpen(false)} studentId={student.id} studentName={student.fullName} />
      <ConfirmationDialog
        open={recalculating}
        onOpenChange={(open) => { setRecalculating(open); if (!open) setReason(""); }}
        title="Recalcular el riesgo"
        description="El motor vuelve a evaluar al estudiante con los datos actuales del periodo. Si nada cambió, se conserva la evaluación anterior."
        confirmLabel="Recalcular"
        confirmDisabled={!reason.trim()}
        onConfirm={async () => {
          if (!period) return;
          await riskService.recalculate(student.id, period.id, reason.trim());
          toast.success("Riesgo recalculado.");
          setReason("");
          setRevision((v) => v + 1);
        }}
      >
        <label htmlFor="risk-recalculate-reason" className="field-label">Motivo <span aria-hidden className="text-danger">*</span></label>
        <textarea id="risk-recalculate-reason" rows={3} className="input resize-y" maxLength={REASON_MAX} value={reason}
          aria-describedby="risk-recalculate-hint" onChange={(event) => setReason(event.target.value)} />
        <p id="risk-recalculate-hint" className="field-hint">Queda en la bitácora. {reason.trim().length} de {REASON_MAX} caracteres.</p>
      </ConfirmationDialog>
    </section>
  );
}

function Trend({ trend }: { trend: RiskTrend }) {
  const Icon = trend === "IMPROVING" ? ArrowDownRight : trend === "WORSENING" ? ArrowUpRight : ArrowRight;
  return (
    <span className="inline-flex items-center text-xs font-medium" title={`Tendencia: ${TREND_LABELS[trend]}`}>
      <Icon size={14} aria-hidden />
      <span className="sr-only">Tendencia: {TREND_LABELS[trend]}</span>
    </span>
  );
}
