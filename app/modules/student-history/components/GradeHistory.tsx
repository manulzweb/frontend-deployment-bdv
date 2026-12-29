import { useRemembered } from "~/shared/useRemembered";
import { Suspense, useEffect, useState } from "react";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { FilterField } from "~/shared/ui/FilterPanel";
import { ErrorState, Skeleton } from "~/shared/ui/primitives";
import { useHistory } from "../hooks/useHistory";
import { historyService, type GradeChange, type GradedRecord, type GradeScale } from "../services/historyService";
import { changeLabel, fieldChanges } from "../utils/gradeChange";
import { gradeSeries } from "../utils/historySeries";
import { LazyHistoryChart } from "./HistoryPanels";
import { HistoryView, filtersClassName, panelClassName } from "./HistoryView";

/** Grade changes of one period: who made each one, when and, on corrections, why. */
export function GradeHistory({ studentId }: { studentId: string }) {
  const [records, setRecords] = useState<GradedRecord[] | null>(null);
  const [recordsError, setRecordsError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [recordId, setRecordId] = useRemembered(`history:${studentId}/record`, "");

  useEffect(() => {
    const controller = new AbortController();
    setRecordsError("");
    historyService.gradedRecords(studentId, controller.signal).then(
      (list) => { if (!controller.signal.aborted) setRecords(list); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setRecordsError(errorText(cause, "No se pudieron cargar los periodos del estudiante."));
      },
    );
    return () => controller.abort();
  }, [studentId, attempt]);

  const record = records?.find((item) => item.id === recordId) ?? records?.[0];
  const [scale, setScale] = useState<GradeScale | null>(null);
  const state = useHistory<GradeChange>(record?.id ?? "", async (signal) => {
    if (!record) return [];
    const [changes, limits] = await Promise.all([historyService.gradeChanges(record, signal), historyService.gradeScale(record.id, signal)]);
    if (!signal.aborted) setScale(limits);
    return changes;
  }, records !== null);

  if (recordsError) return <ErrorState message={recordsError} onRetry={() => setAttempt((value) => value + 1)} />;
  return (
    <div className="grid gap-4">
      {records && records.length > 0 && (
        <div className={filtersClassName}>
          <FilterField label="Periodo">
            <select className="input" value={record?.id} onChange={(event) => setRecordId(event.target.value)}>
              {records.map((item) => <option key={item.id} value={item.id}>{item.periodCode}</option>)}
            </select>
          </FilterField>
        </div>
      )}
      <HistoryView state={state} label="Historial de notas" chart={(changes) => <GradeChart changes={changes} scale={scale} />} empty={{
        title: "Sin cambios de notas",
        description: records?.length ? "Este periodo aún no tiene notas registradas." : "El estudiante aún no tiene fichas de seguimiento.",
      }}>
        {(change) => <GradeChangeItem change={change} />}
      </HistoryView>
    </div>
  );
}

/** One line per cutoff, on the scale of the grading model. */
function GradeChart({ changes, scale }: { changes: GradeChange[]; scale: GradeScale | null }) {
  const series = gradeSeries(changes);
  if (!series.length) return null;
  const highest = Math.max(...series.flatMap(({ points }) => points.map(({ y }) => y ?? 0)));
  return (
    <section aria-label="Cambios de las notas" className={panelClassName}>
      <h4 className="mb-2 text-[14px] font-semibold text-ink">Cambios de las notas</h4>
      <Suspense fallback={<Skeleton className="h-[280px] w-full" />}>
        <LazyHistoryChart label="Cambios de las notas" series={series} height={280} maxDates={5}
          axis={{ min: scale?.scaleMin ?? 0, max: scale?.scaleMax ?? Math.max(1, Math.ceil(highest)) }} />
      </Suspense>
    </section>
  );
}

function GradeChangeItem({ change }: { change: GradeChange }) {
  const fields = fieldChanges(change);
  return (
    <div className="grid gap-2 text-[13px] [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="text-[15px] font-semibold text-ink">{change.cutoffLabel} · {changeLabel(change)}</p>
        <p className="text-muted">{formatDateTime(change.changedAt)}</p>
      </div>
      {fields.length > 0 ? (
        <dl className="grid gap-1">
          {fields.map((field) => (
            <div key={field.label} className="flex flex-wrap gap-x-1.5">
              <dt className="text-muted">{field.label}:</dt>
              <dd className="text-ink">
                {field.before !== null && <><span className="sr-only">antes </span><s className="text-muted">{field.before}</s><span aria-hidden> → </span><span className="sr-only">, ahora </span></>}
                <span className="font-semibold">{field.after}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : <p className="text-muted">Sin cambios en los valores.</p>}
      {change.reason && <p className="text-ink"><span className="text-muted">Motivo:</span> {change.reason}</p>}
      <p className="text-muted">Por {change.changedByName ?? "usuario no disponible"}</p>
    </div>
  );
}
