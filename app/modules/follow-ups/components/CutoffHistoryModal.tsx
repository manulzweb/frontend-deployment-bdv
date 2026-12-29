import { useEffect, useState } from "react";
import { ArrowRight, History } from "lucide-react";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { CUTOFF_STATUS_LABELS } from "../constants/tracking";
import {
  trackingRecordService,
  type CutoffHistoryEntry,
  type CutoffHistorySnapshot,
} from "../services/trackingRecordService";
import { formatGrade } from "../utils/tracking";

interface CutoffHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  recordId: string;
  cutoffId: string;
  title: string;
  decimals?: number;
}

const ACTION_BADGES: StatusBadgeMap<"CREATE" | "CORRECTION" | "UPDATE"> = {
  CREATE: { label: "Registro inicial", variant: "neutral" },
  CORRECTION: { label: "Corrección", variant: "warning" },
  UPDATE: { label: "Actualización", variant: "success" },
};

function actionKindOf(entry: CutoffHistoryEntry): "CREATE" | "CORRECTION" | "UPDATE" {
  if (entry.action === "CREATE") return "CREATE";
  if (entry.reason || entry.newValue?.correctionReason) return "CORRECTION";
  return "UPDATE";
}

function describeSnapshot(snapshot: CutoffHistorySnapshot | null, decimals: number): string {
  if (!snapshot) return "Sin registro";
  const statusLabel = CUTOFF_STATUS_LABELS[snapshot.status] ?? snapshot.status;
  if (snapshot.notGraded) {
    return snapshot.notGradedReason
      ? `Sin nota (${snapshot.notGradedReason}) · ${statusLabel}`
      : `Sin nota · ${statusLabel}`;
  }
  const value = snapshot.grade ?? snapshot.cumulativeGrade;
  const gradeText = value === null ? "—" : formatGrade(value, decimals);
  const progressText =
    snapshot.progressPct !== null ? ` (${formatGrade(snapshot.progressPct, 0)} %)` : "";
  return `${gradeText}${progressText} · ${statusLabel}`;
}

export function CutoffHistoryModal({
  isOpen,
  onClose,
  recordId,
  cutoffId,
  title,
  decimals = 2,
}: CutoffHistoryModalProps) {
  const [entries, setEntries] = useState<CutoffHistoryEntry[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isOpen || !recordId || !cutoffId) return;
    const controller = new AbortController();
    setEntries(null);
    setError("");
    trackingRecordService
      .getCutoffGradeHistory(recordId, cutoffId, controller.signal)
      .then(
        (result) => {
          if (!controller.signal.aborted) setEntries(result.entries);
        },
        (cause: unknown) => {
          if (!controller.signal.aborted) {
            setError(errorText(cause, "No se pudo consultar el historial de cambios del corte."));
          }
        },
      );
    return () => controller.abort();
  }, [isOpen, recordId, cutoffId, attempt]);

  const hasCorrections = Boolean(entries?.some((entry) => entry.action !== "CREATE"));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="2xl"
      fixedHeader
      title={`Historial de ${title}`}
      description="Registro cronológico de creación, envíos y correcciones de nota."
      footer={
        <div className="flex w-full justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      {error ? (
        <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : !entries ? (
        <div role="status" aria-label="Cargando historial del corte" className="grid gap-2.5">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-[14px]" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<History size={22} aria-hidden />}
          title="Sin correcciones registradas"
          description="Este corte aún no tiene correcciones ni historial de cambios."
        />
      ) : (
        <div className="grid gap-3">
          {!hasCorrections && (
            <p role="note" className="rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5 text-xs text-muted">
              Este corte aún no registra correcciones posteriores al guardado inicial.
            </p>
          )}
          <ol className="grid gap-2.5">
            {entries.map((entry) => {
              const kind = actionKindOf(entry);
              const reason = entry.reason ?? entry.newValue?.correctionReason ?? null;

              return (
                <li
                  key={entry.id}
                  className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={kind} options={ACTION_BADGES} />
                    <span className="tnum text-xs text-muted">
                      {formatDateTime(entry.changedAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {entry.previousValue ? (
                      <>
                        <span className="tnum rounded-[8px] bg-surface px-2.5 py-1 text-muted">
                          {describeSnapshot(entry.previousValue, decimals)}
                        </span>
                        <ArrowRight size={15} aria-hidden className="shrink-0 text-muted" />
                        <span className="tnum rounded-[8px] bg-surface px-2.5 py-1 font-semibold text-ink">
                          {describeSnapshot(entry.newValue, decimals)}
                        </span>
                      </>
                    ) : (
                      <span className="tnum rounded-[8px] bg-surface px-2.5 py-1 font-semibold text-ink">
                        {describeSnapshot(entry.newValue, decimals)}
                      </span>
                    )}
                  </div>

                  <div className="grid gap-1 text-xs text-muted">
                    <p>
                      <strong className="font-semibold text-ink">Responsable:</strong>{" "}
                      {entry.changedByName ?? "Usuario del sistema"}
                    </p>
                    {reason && (
                      <p className="whitespace-pre-line [overflow-wrap:anywhere]">
                        <strong className="font-semibold text-ink">Motivo:</strong> {reason}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Modal>
  );
}
