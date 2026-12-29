import { useRemembered } from "~/shared/useRemembered";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { formatDateTime } from "~/modules/students/utils/format";
import { ACADEMIC_STATUS_BADGES, LIMITS, TRACKING_STATUS_BADGES } from "../constants/tracking";
import { trackingRecordService, type TrackingRecord } from "../services/trackingRecordService";
import { closureBlockers, formatGrade, isEditable, pendingComponents } from "../utils/tracking";
import { FooterActions, FormField, cardClassName, type PanelActions } from "./fields";

interface ClosurePanelProps extends PanelActions {
  record: TrackingRecord;
  /** `ficha:registrar`: the operator requests the closure. */
  canRecord: boolean;
  /** `ficha:revisar`: the Administrator approves it or returns the record. */
  canReview: boolean;
  onRecord: (record: TrackingRecord) => void;
  /** Another section has changes not saved yet: they would be left out of the closure. */
  unsaved: boolean;
  /** A returned record was already corrected since it came back. */
  corrected: boolean;
}

/** What the system calculated, and the F5 closure: request (operator), approve or return (Administrator). */
export function ClosurePanel({ record, canRecord, canReview, onRecord, unsaved, corrected, active, actionsSlot }: ClosurePanelProps) {
  const model = record.gradingModel;
  const [dialog, setDialog] = useState<"request" | "approve" | "return" | null>(null);
  const memoryKey = `tracking-return:${record.id}`;
  const [reason, setReason] = useRemembered(memoryKey, "");
  const grade = (value: number | null) => (value === null ? "—" : `${formatGrade(value, model.decimals)} / ${formatGrade(model.scaleMax, model.decimals)}`);
  const total = model.components.length;
  const submitted = total - pendingComponents(record).length;
  const blockers = closureBlockers(record);
  if (unsaved) blockers.push("Guarda los cambios pendientes en «Notas» o «Datos del periodo».");
  else if (record.status === "CORRECTION_PENDING" && !corrected) blockers.push("Guarda al menos una corrección antes de volver a solicitar el cierre.");
  const canRequest = canRecord && isEditable(record.status);
  const canApprove = canReview && record.status === "CLOSURE_REQUESTED";
  const canReturn = canReview && (record.status === "CLOSURE_REQUESTED" || record.status === "CLOSED");

  const run = (action: () => Promise<TrackingRecord>, message: string) => async () => {
    const updated = await action();
    toast.success(message);
    onRecord(updated);
  };

  return (
    <div className="grid gap-3">
      {record.status === "CORRECTION_PENDING" && record.returnComment && (
        <div role="note" className="rounded-xl border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-[13px] text-ink">
          <p className="font-semibold">Devuelta para corrección</p>
          <p className="mt-1 [overflow-wrap:anywhere]">{record.returnComment}</p>
        </div>
      )}

      <section className={cardClassName} aria-labelledby="tracking-summary-title">
        <h3 id="tracking-summary-title" className="font-sans text-[15px] font-bold text-ink">Calculado por el sistema</h3>
        <p className="mb-3 text-xs text-muted">El operador no digita promedios: el sistema los calcula con el modelo de calificación.</p>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Nota estimada" value={grade(record.estimatedGrade)} />
          <Metric label="Nota final" value={grade(record.finalGrade)} />
          <div className="rounded-xl border border-line p-3">
            <dt className="text-xs text-muted">Estado académico</dt>
            <dd className="mt-1.5"><StatusBadge status={record.academicStatus} options={ACADEMIC_STATUS_BADGES} /></dd>
          </div>
          <Metric label={model.modelType === "CUTOFFS" ? "Cortes enviados" : "Notas enviadas"} value={`${submitted} de ${total}`} />
          {model.tracksAttendance && <Metric label="Asistencia" value={record.attendancePct === null ? "—" : `${formatGrade(record.attendancePct, 0)} %`} />}
          {model.tracksFailedSubjects && <Metric label="Asignaturas perdidas" value={record.failedSubjects === null ? "—" : String(record.failedSubjects)} />}
          {model.englishMode === "EXTRACURRICULAR" && (
            <Metric label="Inglés extracurricular" value={
              !record.englishRecord ? "Sin registro" : !record.englishRecord.applies ? "No aplica" : record.englishRecord.passed === null ? "Pendiente" : record.englishRecord.passed ? "Aprobado" : "No aprobado"
            } />
          )}
        </dl>
      </section>

      <section className={cardClassName} aria-labelledby="tracking-closure-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="tracking-closure-title" className="font-sans text-[15px] font-bold text-ink">Cierre de la ficha</h3>
          <StatusBadge status={record.status} options={TRACKING_STATUS_BADGES} />
        </div>
        <p className="mt-1 text-[13px] text-muted">
          {record.status === "OPEN" && "El operador solicita el cierre cuando todos los cortes están enviados."}
          {record.status === "CORRECTION_PENDING" && "Corrige lo indicado y vuelve a solicitar el cierre."}
          {record.status === "CLOSURE_REQUESTED" && "La Secretaría revisa la ficha: puede aprobar el cierre o devolverla con comentarios."}
          {record.status === "CLOSED" && `Ficha cerrada${record.closedAt ? ` el ${formatDateTime(record.closedAt)}` : ""}. Queda bloqueada y lista para evaluar la promoción.`}
        </p>

        {canRequest && blockers.length > 0 && (
          <ul className="mt-3 grid gap-1 text-[13px] text-risk-high">
            {blockers.map((blocker) => <li key={blocker}>• {blocker}</li>)}
          </ul>
        )}

        <FooterActions active={active} actionsSlot={actionsSlot}>
          {canReturn && <button type="button" className="btn btn-secondary" onClick={() => setDialog("return")}>Devolver para corrección</button>}
          {canApprove && <button type="button" className="btn btn-primary" onClick={() => setDialog("approve")}>Aprobar cierre</button>}
          {canRequest && (
            <button type="button" className="btn btn-primary" disabled={blockers.length > 0} onClick={() => setDialog("request")}>
              Solicitar cierre
            </button>
          )}
        </FooterActions>
      </section>

      <ConfirmationDialog
        open={dialog === "request"}
        onOpenChange={(open) => setDialog(open ? "request" : null)}
        title="¿Solicitar el cierre de la ficha?"
        description="La ficha pasa a revisión de la Secretaría y no admite cambios mientras tanto."
        confirmLabel="Solicitar cierre"
        onConfirm={run(() => trackingRecordService.requestClosure(record.id), "Cierre solicitado.")}
      />
      <ConfirmationDialog
        open={dialog === "approve"}
        onOpenChange={(open) => setDialog(open ? "approve" : null)}
        title="¿Aprobar el cierre?"
        description="La ficha queda cerrada y bloqueada; el periodo queda listo para evaluar la promoción del estudiante."
        confirmLabel="Aprobar cierre"
        onConfirm={run(() => trackingRecordService.close(record.id), "Ficha cerrada.")}
      />
      <ConfirmationDialog
        open={dialog === "return"}
        onOpenChange={(open) => setDialog(open ? "return" : null)}
        memoryKey={memoryKey}
        title="Devolver para corrección"
        description="La ficha vuelve al operador como «Pendiente de corrección». El comentario se le muestra en la ficha."
        confirmLabel="Devolver"
        tone="danger"
        confirmDisabled={!reason.trim()}
        onConfirm={run(() => trackingRecordService.returnForCorrection(record.id, reason.trim()), "Ficha devuelta para corrección.")}
      >
        <FormField id="tracking-return-reason" label="Comentario para el operador" required hint={`${reason.trim().length} de ${LIMITS.reason} caracteres`}>
          {(control) => (
            <textarea {...control} rows={3} className="input resize-y" maxLength={LIMITS.reason} value={reason} onChange={(event) => setReason(event.target.value)} />
          )}
        </FormField>
      </ConfirmationDialog>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-display text-lg font-bold text-ink">{value}</dd>
    </div>
  );
}
