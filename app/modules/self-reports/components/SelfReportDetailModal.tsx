import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { displayWindowName } from "~/modules/periods/utils/date";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import {
  selfReportService,
  type SelfReportDetail,
  type SelfReportTrend,
} from "../selfReportService";

interface SelfReportDetailModalProps {
  reportId: string | null;
  onClose: () => void;
}

export const SELF_REPORT_TREND_BADGES: StatusBadgeMap<SelfReportTrend> = {
  VERY_POSITIVE: { label: "Muy positiva", variant: "success" },
  POSITIVE: { label: "Positiva", variant: "success" },
  NEUTRAL: { label: "Estable", variant: "warning" },
  ON_ALERT: { label: "En alerta", variant: "danger" },
};

export function SelfReportDetailModal({ reportId, onClose }: SelfReportDetailModalProps) {
  const [detail, setDetail] = useState<SelfReportDetail | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!reportId) return;
    const controller = new AbortController();
    setDetail(null);
    setError("");
    selfReportService.getById(reportId, controller.signal).then(
      (loaded) => {
        if (!controller.signal.aborted) setDetail(loaded);
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorText(cause, "No se pudo cargar el detalle del autorreporte."));
        }
      },
    );
    return () => controller.abort();
  }, [reportId, attempt]);

  if (!reportId) return null;

  const answersByQuestion = new Map(
    (detail?.answers ?? []).map((answer) => [answer.questionId, answer]),
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="2xl"
      fixedHeader
      bodyClassName="modal-body overflow-y-auto overscroll-contain"
      title={detail?.fullName ?? "Detalle del autorreporte"}
      description={
        detail
          ? `${displayWindowName(detail.windowName)} · Enviado el ${formatDateTime(detail.submittedAt)}`
          : undefined
      }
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
        <div role="status" aria-label="Cargando detalle del autorreporte" className="grid gap-3">
          <Skeleton className="h-20 w-full rounded-[14px]" />
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-[14px]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4">
          <dl className="grid gap-3 rounded-[16px] border border-line bg-surface-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted">Documento</dt>
              <dd className="tnum mt-1 text-sm font-semibold text-ink">
                {detail.documentNumber ?? "—"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted">Tendencia</dt>
              <dd className="mt-1">
                {detail.trend ? (
                  <StatusBadge status={detail.trend} options={SELF_REPORT_TREND_BADGES} />
                ) : (
                  <span className="text-sm text-muted">Sin clasificación</span>
                )}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted">Institución</dt>
              <dd className="mt-1 text-sm font-medium text-ink [overflow-wrap:anywhere]">
                {detail.iesName ?? "—"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted">Programa</dt>
              <dd className="mt-1 text-sm font-medium text-ink [overflow-wrap:anywhere]">
                {detail.programName ?? "—"}
              </dd>
            </div>
          </dl>

          {detail.legacyAnswers ? (
            <div className="rounded-[16px] border border-line bg-surface-2">
              <EmptyState
                title="Registro de formato anterior"
                description="Este autorreporte fue migrado desde el formato anterior y no tiene preguntas desglosadas."
              />
            </div>
          ) : !detail.form || !detail.answers ? (
            <div className="rounded-[16px] border border-line bg-surface-2">
              <EmptyState
                icon={<Lock size={22} aria-hidden />}
                title="Respuestas confidenciales"
                description="El detalle individual de las preguntas y respuestas es confidencial y exclusivo del Administrador."
              />
            </div>
          ) : (
            <div className="grid gap-3">
              <p className="text-xs font-medium text-muted">
                Formulario v{detail.form.version} · {detail.form.questions.length} preguntas
              </p>
              <ol className="grid gap-2.5">
                {detail.form.questions.map((question, index) => {
                  const answer = answersByQuestion.get(question.id);
                  const chosenOption = answer?.optionId
                    ? question.options.find((opt) => opt.id === answer.optionId)
                    : undefined;
                  const answerText = chosenOption?.label ?? answer?.answerText ?? "Sin respuesta";

                  return (
                    <li
                      key={question.id}
                      className="grid gap-1.5 rounded-[14px] border border-line bg-surface-2 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-muted">
                          Pregunta {index + 1} · {question.code}
                        </span>
                        {chosenOption?.score !== null && chosenOption?.score !== undefined && (
                          <span className="tnum rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted">
                            Puntaje: {chosenOption.score}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                        {question.text}
                      </p>
                      <p className="rounded-[10px] bg-surface px-3 py-2 text-sm whitespace-pre-line text-ink [overflow-wrap:anywhere]">
                        {answerText}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
