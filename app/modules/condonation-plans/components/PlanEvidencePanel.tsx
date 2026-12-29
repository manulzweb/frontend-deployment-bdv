import { useEffect, useState } from "react";
import { CheckCircle2, Download, FileText, RefreshCw, Upload } from "lucide-react";
import { toast } from "sonner";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { EvidenceReviewModal } from "~/modules/evidences/components/EvidenceReviewModal";
import {
  EVIDENCE_STATUS_BADGES,
  formatEvidenceSize,
} from "~/modules/evidences/constants/evidenceLabels";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import {
  acceptsEvidence, acceptsStaffEvidence, planEvidenceService, replaceableIds, type PlanEvidence,
} from "../services/planEvidenceService";
import type { CondonationPlanDetail } from "../services/planService";
import { UploadEvidenceModal } from "./UploadEvidenceModal";

/** Files of the plan, with the outcome of their review; another `revision` reads them again. */
export function PlanEvidencePanel({
  plan,
  revision = 0,
  onReviewed,
}: {
  plan: CondonationPlanDetail;
  revision?: number;
  /** A review or a new file changed the counts of the plan. */
  onReviewed?: () => void;
}) {
  const { id, beneficiaryId, periodId } = plan;
  const usuario = useUsuario();
  const canReview = tienePermiso(usuario, "plan:aprobar");
  const isStudent = usuario?.rol === "ESTUDIANTE";
  const canUpload = tienePermiso(usuario, "evidencia:cargar") &&
    (isStudent ? acceptsEvidence(plan.status) : acceptsStaffEvidence(plan.status));
  const [items, setItems] = useState<PlanEvidence[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState("");
  const [reviewTarget, setReviewTarget] = useState<PlanEvidence | null>(null);
  /** `previous` is the rejected file to replace; without it the file is a new one. */
  const [upload, setUpload] = useState<{ previous?: PlanEvidence } | null>(null);
  const replaceable = replaceableIds(items ?? []);
  const replaced = new Set(items?.map((item) => item.previousEvidenceId));

  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    planEvidenceService.list({ id, beneficiaryId, periodId }, controller.signal).then(
      (loaded) => { if (!controller.signal.aborted) setItems(loaded); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(error, "No se pudieron cargar los archivos del plan."));
      },
    );
    return () => controller.abort();
  }, [id, beneficiaryId, periodId, revision, attempt]);

  async function download(item: PlanEvidence) {
    setDownloading(item.id);
    try {
      const { blob, fileName } = await planEvidenceService.download(beneficiaryId, item.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(errorText(error, "No se pudo descargar el archivo."));
    } finally {
      setDownloading("");
    }
  }

  return (
    <section aria-label="Archivos del plan" className="grid gap-3 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[18px] leading-tight font-bold text-ink">Archivos del plan</h3>
        {/* The student sends new files with the form of their own plan. */}
        {canUpload && !isStudent && (
          <Button variant="secondary" onClick={() => setUpload({})}><Upload size={16} aria-hidden />Subir archivo</Button>
        )}
      </div>

      {loadError ? (
        <ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
      ) : !items ? (
        <Skeleton className="h-16 w-full" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Aún no hay archivos en este plan.</p>
      ) : (
        <ul className="grid gap-2">
          {items.map((item) => (
            <li key={item.id} className="grid gap-2.5 rounded-[10px] bg-surface-2 px-3 py-2.5 sm:flex sm:items-start sm:gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <FileText size={18} aria-hidden className="mt-0.5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <p className="text-sm font-medium whitespace-pre-line">{item.description || "Sin información adicional"}</p>
                  <p className="mt-0.5 mb-1.5 text-xs text-muted">
                    {item.version > 1 && `Versión ${item.version} · `}{item.fileFormat === "WORD" ? "Word" : item.fileFormat} · {formatEvidenceSize(item.sizeBytes)} · {formatDateTime(item.uploadedAt)}
                  </p>
                  <StatusBadge status={item.status} options={EVIDENCE_STATUS_BADGES} />
                  {item.reviewComment && <p className="mt-1.5 text-[13px] whitespace-pre-line text-muted">Comentario: {item.reviewComment}</p>}
                  {replaced.has(item.id) && <p className="mt-1.5 text-[13px] text-muted">Reemplazada por una versión más reciente.</p>}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {canReview && item.status === "PENDING" && (
                  <Button variant="primary" onClick={() => setReviewTarget(item)}>
                    <CheckCircle2 size={16} aria-hidden />
                    Revisar
                  </Button>
                )}
                {canUpload && replaceable.has(item.id) && (
                  <Button onClick={() => setUpload({ previous: item })}>
                    <RefreshCw size={16} aria-hidden />
                    Reemplazar
                  </Button>
                )}
                <Button variant="secondary" disabled={downloading === item.id} onClick={() => void download(item)}
                  aria-label={`Descargar archivo del ${formatDateTime(item.uploadedAt)}`}>
                  <Download size={16} aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {upload && (
        <UploadEvidenceModal plan={plan} previous={upload.previous} onClose={() => setUpload(null)}
          onUploaded={() => {
            setUpload(null);
            setAttempt((value) => value + 1);
            onReviewed?.();
          }}
          onConflict={() => {
            setAttempt((value) => value + 1);
            onReviewed?.();
          }} />
      )}

      {reviewTarget && (
        <EvidenceReviewModal
          isOpen
          beneficiaryId={beneficiaryId}
          evidence={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onReviewed={() => {
            setReviewTarget(null);
            setAttempt((value) => value + 1);
            onReviewed?.();
          }}
        />
      )}
    </section>
  );
}
