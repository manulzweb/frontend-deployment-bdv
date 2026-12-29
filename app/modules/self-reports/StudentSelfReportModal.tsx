import { useCallback } from "react";
import { displayWindowName } from "~/modules/periods/utils/date";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { useLoad } from "~/shared/useLoad";
import { EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { answeredQuestions, selfReportService, type SelfReportSummary } from "./selfReportService";

/** The student's own answers, read only and without the trend: see docs/autoreporte/historial-emocional-del-estudiante.md */
export function StudentSelfReportModal({ report, onClose }: { report: SelfReportSummary; onClose: () => void }) {
  const { data, error, loading, retry } = useLoad(
    useCallback((signal: AbortSignal) => selfReportService.getById(report.id, signal), [report.id]),
    "No se pudieron cargar tus respuestas.",
  );
  return (
    <Modal isOpen size="2xl" onClose={onClose} title={`Autorreporte de ${displayWindowName(report.windowName)}`}
      description={`Enviado el ${formatDateTime(report.submittedAt)}`}>
      {loading ? <Skeleton className="h-56 rounded-2xl" />
        : error ? <ErrorState message={error} onRetry={retry} />
        : !data?.form || !data.answers || data.legacyAnswers ? (
          <EmptyState title="Las respuestas no están disponibles" description="Este autorreporte se envió con un formato que no guarda cada respuesta por separado." />
        ) : (
          <ol className="grid gap-4">
            {answeredQuestions(data).map((question, index) => (
              <li key={question.id} className="grid gap-1 border-b border-line pb-4 last:border-0 last:pb-0">
                <span className="text-[15px] font-semibold">{index + 1}. {question.text}</span>
                <span className="text-[15px] whitespace-pre-line text-muted">{question.answer}</span>
              </li>
            ))}
          </ol>
        )}
    </Modal>
  );
}
