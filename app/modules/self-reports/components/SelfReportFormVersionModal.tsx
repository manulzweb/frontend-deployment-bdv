import { useEffect, useMemo, useState } from "react";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import {
  buildConditionMaps,
  selfReportFormService,
  type BankQuestion,
  type SelfReportFormDetail,
} from "../selfReportFormService";
import { SELF_REPORT_TREND_BADGES } from "./SelfReportDetailModal";

interface SelfReportFormVersionModalProps {
  formId: string | null;
  onClose: () => void;
}

const ACTIVE_BADGE: StatusBadgeMap<"ACTIVE" | "INACTIVE"> = {
  ACTIVE: { label: "Activa", variant: "success" },
  INACTIVE: { label: "Histórica", variant: "neutral" },
};

const RESPONSE_TYPE_LABELS: Record<BankQuestion["responseType"], string> = {
  FREQUENCY: "Frecuencia",
  INTENSITY: "Intensidad",
  BINARY: "Selección",
  OPEN_TEXT: "Texto abierto",
};

export function SelfReportFormVersionModal({ formId, onClose }: SelfReportFormVersionModalProps) {
  const [detail, setDetail] = useState<SelfReportFormDetail | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!formId) return;
    const controller = new AbortController();
    setDetail(null);
    setError("");
    selfReportFormService.getFormById(formId, controller.signal).then(
      (loaded) => {
        if (!controller.signal.aborted) setDetail(loaded);
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorText(cause, "No se pudo consultar el detalle de esta versión."));
        }
      },
    );
    return () => controller.abort();
  }, [formId, attempt]);

  const conditionMap = useMemo(() => {
    if (!detail) return new Map<string, string>();
    const asBank: BankQuestion[] = detail.questions.map((q, index) => ({
      ...q,
      displayOrder: q.displayOrder ?? index + 1,
    }));
    const { parentByQuestionId } = buildConditionMaps(asBank);
    return new Map(
      Array.from(parentByQuestionId.entries()).map(([id, link]) => [
        id,
        `Depende de ${link.parent.code} («${link.option.label}»)`,
      ]),
    );
  }, [detail]);

  if (!formId) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="3xl"
      fixedHeader
      bodyClassName="modal-body overflow-y-auto overscroll-contain"
      title={detail ? `Formulario v${detail.version}` : "Detalle de versión"}
      description={detail ? `Publicada el ${formatDateTime(detail.createdAt)}` : undefined}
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
      ) : !detail ? (
        <div role="status" aria-label="Cargando versión del formulario" className="grid gap-3">
          <Skeleton className="h-20 w-full rounded-[14px]" />
          <Skeleton className="h-40 w-full rounded-[14px]" />
        </div>
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2 rounded-[16px] border border-line bg-surface-2 p-4">
            <StatusBadge status={detail.active ? "ACTIVE" : "INACTIVE"} options={ACTIVE_BADGE} />
            <span className="tnum text-xs text-muted">
              {detail.questions.length} {detail.questions.length === 1 ? "pregunta" : "preguntas"} ·{" "}
              {detail.scoringComplete ? "Puntaje completo" : "Puntaje pendiente"} ·{" "}
              {detail.answerable ? "Habilitada para respuestas" : "Formato anterior"}
            </span>
          </div>

          {detail.trendBands && detail.trendBands.length > 0 && (
            <section aria-label="Rangos de tendencia" className="grid gap-2">
              <h3 className="text-sm font-bold text-ink">Rangos de tendencia</h3>
              <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {detail.trendBands.map((band) => (
                  <div
                    key={band.trend}
                    className="rounded-[12px] border border-line bg-surface-2 px-3 py-2.5"
                  >
                    <dt className="text-xs font-medium text-muted">
                      {SELF_REPORT_TREND_BADGES[band.trend].label}
                    </dt>
                    <dd className="tnum mt-0.5 text-sm font-semibold text-ink">
                      Desde {band.minimum}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section aria-label="Preguntas incluidas" className="grid gap-2.5">
            <h3 className="text-sm font-bold text-ink">Preguntas incluidas</h3>
            <ol className="grid gap-2.5">
              {detail.questions.map((question, index) => {
                const dependency = conditionMap.get(question.id);
                return (
                  <li
                    key={question.id}
                    className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-muted">
                        {index + 1}. {question.code} · {RESPONSE_TYPE_LABELS[question.responseType]}
                      </span>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {question.required && (
                          <span className="rounded-full bg-surface px-2 py-0.5 font-medium text-ink">
                            Obligatoria
                          </span>
                        )}
                        {question.scored && (
                          <span className="rounded-full bg-primary-soft px-2 py-0.5 font-medium text-accent">
                            Puntúa
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                      {question.text}
                    </p>

                    {dependency && (
                      <p className="text-xs font-medium text-secondary">{dependency}</p>
                    )}

                    {question.options.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5 pt-0.5">
                        {question.options.map((option) => (
                          <li
                            key={option.id}
                            className="tnum rounded-[8px] border border-line bg-surface px-2.5 py-1 text-xs text-ink"
                          >
                            {option.label}
                            {option.score !== null && (
                              <span className="ml-1.5 text-muted">({option.score} pts)</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      )}
    </Modal>
  );
}
