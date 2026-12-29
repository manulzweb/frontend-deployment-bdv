import { useCallback, useState } from "react";
import { BookOpenCheck } from "lucide-react";
import { ACADEMIC_STATUS_BADGES } from "~/modules/follow-ups/constants/tracking";
import {
  trackingRecordService, type CutoffGrade, type CutoffHistorySnapshot, type TrackingRecord,
} from "~/modules/follow-ups/services/trackingRecordService";
import { componentLabel, cutoffFor, cutoffValue, formatGrade, isCutoffModel, sortedComponents } from "~/modules/follow-ups/utils/tracking";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { formatCalendarDate, formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { useLoad } from "~/shared/useLoad";
import { EmptyState, ErrorState, MetricCard, Skeleton, Surface } from "~/shared/ui/primitives";

interface HistoryTarget { recordId: string; cutoffId: string; label: string; decimals: number }

export function GradesView({ studentId, period, onSelectPeriod }: {
  studentId: string; period: AcademicPeriod; onSelectPeriod: (id: string) => void;
}) {
  const [history, setHistory] = useState<HistoryTarget | null>(null);
  const record = useLoad(
    useCallback((signal: AbortSignal) => trackingRecordService.findForBeneficiary(studentId, period.id, signal), [studentId, period.id]),
    "No se pudieron cargar tus notas.",
  );
  return (
    <div className="grid min-w-0 grid-cols-1 gap-6">
      {record.loading ? <Skeleton className="h-56 rounded-2xl" />
        : record.error ? <ErrorState message={record.error} onRetry={record.retry} />
        : record.data ? <RecordGrades record={record.data} onHistory={setHistory} />
        : (
          <Surface>
            <EmptyState icon={<BookOpenCheck size={24} aria-hidden />} title={`Aún no tienes notas en ${period.code}`}
              description="Aparecerán aquí cuando tu institución abra tu ficha de seguimiento de este semestre." />
          </Surface>
        )}
      <AllSemesters selectedId={period.id} onSelect={onSelectPeriod} />
      {history && <HistoryModal {...history} onClose={() => setHistory(null)} />}
    </div>
  );
}

function RecordGrades({ record, onHistory }: { record: TrackingRecord; onHistory: (target: HistoryTarget) => void }) {
  const model = record.gradingModel;
  const components = sortedComponents(model.components);
  const grade = record.finalGrade ?? record.estimatedGrade;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label={record.finalGrade === null ? "Nota estimada" : "Nota final"} value={grade === null ? "—" : formatGrade(grade, model.decimals)}
          detail={`Se aprueba con ${formatGrade(model.passingGrade, model.decimals)} de ${formatGrade(model.scaleMax, model.decimals)}`} />
        {model.tracksAttendance && (
          <MetricCard label="Asistencia" value={record.attendancePct === null ? "—" : `${record.attendancePct.toLocaleString("es-CO")} %`}
            detail={model.minAttendancePct === null ? undefined : `Mínimo ${model.minAttendancePct.toLocaleString("es-CO")} %`} />
        )}
        <MetricCard label="Estado académico" value={<span className="text-[24px]">{ACADEMIC_STATUS_BADGES[record.academicStatus].label}</span>}
          detail={record.status === "CLOSED" ? "Tu ficha ya fue cerrada" : "Puede cambiar hasta que se cierre tu ficha"} />
      </div>
      <section aria-labelledby="my-grades-title">
        <h2 id="my-grades-title" className="px-1 pb-2 text-[20px]">{isCutoffModel(model) ? "Notas por corte" : "Notas del semestre"}</h2>
        <ul className="list-group">
          {components.map((component) => {
            const cutoff = cutoffFor(record, component.id);
            const label = componentLabel(isCutoffModel(model), component, components.length);
            const value = cutoff ? cutoffValue(cutoff) : null;
            return (
              <li key={component.id} className="list-row">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{label}{component.weightPct !== null && <span className="font-normal text-muted"> · {component.weightPct.toLocaleString("es-CO")} %</span>}</span>
                  <span className="block text-[13px] text-muted">{cutoffDetail(cutoff)}</span>
                  {cutoff?.correctionReason && (
                    <button type="button" className="min-h-8 text-[13px] font-semibold text-secondary hover:underline"
                      aria-label={`Ver cambios de ${label}`}
                      onClick={() => onHistory({ recordId: record.id, cutoffId: cutoff.id, label, decimals: model.decimals })}>
                      Corregida · Ver cambios
                    </button>
                  )}
                </span>
                <strong className="tnum shrink-0 text-[20px]">{value === null ? "—" : formatGrade(value, model.decimals)}</strong>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

export function cutoffDetail(cutoff: CutoffGrade | undefined): string {
  if (!cutoff) return "Aún sin nota";
  const state = cutoff.notGraded ? `Sin nota${cutoff.notGradedReason ? `: ${cutoff.notGradedReason}` : ""}`
    : cutoff.status === "DRAFT" ? "Provisional, tu institución aún no la confirma" : "Confirmada";
  return [state, cutoff.gradedOn && formatCalendarDate(cutoff.gradedOn)].filter(Boolean).join(" · ");
}

function AllSemesters({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  const rows = useLoad(useCallback((signal: AbortSignal) => trackingRecordService.page({ page: 1, limit: 100 }, signal), []), "No se pudieron cargar tus semestres.");
  if (rows.error) return <ErrorState message={rows.error} onRetry={rows.retry} />;
  if (rows.loading) return <Skeleton className="h-28 rounded-2xl" />;
  if (!rows.data?.data.length) return null;
  const records = [...rows.data.data].sort((a, b) => b.periodCode.localeCompare(a.periodCode));
  return (
    <section aria-labelledby="my-semesters-title">
      <h2 id="my-semesters-title" className="px-1 pb-2 text-[20px]">Todos mis semestres</h2>
      <div className="list-group">
        {records.map((row) => {
          const grade = row.finalGrade ?? row.estimatedGrade;
          return (
            <button key={row.id} type="button" className="list-row press" aria-pressed={row.periodId === selectedId} onClick={() => onSelect(row.periodId)}>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{row.periodCode}{row.periodId === selectedId && <span className="font-normal text-muted"> · En pantalla</span>}</span>
                <span className="block truncate text-[13px] text-muted">Semestre {row.semester} · {row.programName}</span>
              </span>
              <span className="grid shrink-0 justify-items-end gap-0.5">
                <strong className="tnum text-[16px]">{grade === null ? "Sin nota" : grade.toLocaleString("es-CO", { maximumFractionDigits: 2 })}</strong>
                <StatusBadge status={row.academicStatus} options={ACADEMIC_STATUS_BADGES} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function snapshotText(value: Pick<CutoffHistorySnapshot, "grade" | "cumulativeGrade" | "notGraded"> | null, decimals: number): string {
  if (!value || value.notGraded) return "Sin nota";
  const grade = cutoffValue(value);
  return grade === null ? "Sin nota" : formatGrade(grade, decimals);
}

/** The student sees when and why a grade changed, not who changed it. */
function HistoryModal({ recordId, cutoffId, label, decimals, onClose }: HistoryTarget & { onClose: () => void }) {
  const { data, error, loading, retry } = useLoad(
    useCallback((signal: AbortSignal) => trackingRecordService.getCutoffGradeHistory(recordId, cutoffId, signal), [recordId, cutoffId]),
    "No se pudieron cargar los cambios de la nota.",
  );
  return (
    <Modal isOpen onClose={onClose} title={`Cambios de ${label}`} description="Lo más reciente primero.">
      {loading ? <Skeleton className="h-28 rounded-2xl" />
        : error ? <ErrorState message={error} onRetry={retry} />
        : !data?.entries.length ? <EmptyState title="No hay cambios registrados" />
        : (
          <ol className="list-group">
            {[...data.entries].sort((a, b) => b.changedAt.localeCompare(a.changedAt)).map((entry) => (
              <li key={entry.id} className="grid gap-1 px-4 py-3">
                <span className="tnum text-[15px] font-semibold">
                  {entry.previousValue ? `${snapshotText(entry.previousValue, decimals)} → ${snapshotText(entry.newValue, decimals)}` : `Primera nota: ${snapshotText(entry.newValue, decimals)}`}
                </span>
                <span className="text-[13px] text-muted">{formatDateTime(entry.changedAt)}</span>
                {entry.reason && <span className="text-[14px]">Motivo: {entry.reason}</span>}
              </li>
            ))}
          </ol>
        )}
    </Modal>
  );
}
