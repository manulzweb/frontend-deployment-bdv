import { useEffect, useId, useState } from "react";
import { CheckCircle2, Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { Pager } from "~/modules/periods/components/PeriodData";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { onDataChanged } from "~/shell/data";
import {
  EVIDENCE_FORMAT_LABELS,
  EVIDENCE_STATUS_BADGES,
  formatEvidenceSize,
  formatEvidenceType,
} from "../constants/evidenceLabels";
import type { EvidenceItem } from "../schemas/evidenceSchemas";
import {
  downloadBeneficiaryEvidence,
  listBeneficiaryEvidences,
} from "../services/evidenceReviewService";
import { EvidenceReviewModal } from "./EvidenceReviewModal";

interface StudentEvidencesSectionProps {
  beneficiaryId: string;
  titleClassName: string;
}

interface PageMeta {
  page: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
  total: number;
}

/** Compact evidences section for StudentDetailDrawer: lists, downloads and reviews PENDING files. */
export function StudentEvidencesSection({
  beneficiaryId,
  titleClassName,
}: StudentEvidencesSectionProps) {
  const usuario = useUsuario();
  const canView =
    tienePermiso(usuario, "evidencia:cargar") || tienePermiso(usuario, "plan:aprobar");
  const canReview = tienePermiso(usuario, "plan:aprobar");
  const headingId = useId();

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<EvidenceItem[] | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<EvidenceItem | null>(null);

  useEffect(() => {
    setPage(1);
    setItems(null);
    setMeta(null);
  }, [beneficiaryId]);

  useEffect(() => onDataChanged(() => setAttempt((value) => value + 1)), []);

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    setError("");
    listBeneficiaryEvidences(beneficiaryId, { page, limit: 10 }, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setItems(result.data);
        setMeta(result.meta);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(cause, "No se pudieron cargar las evidencias del estudiante."));
      },
    );
    return () => controller.abort();
  }, [beneficiaryId, page, attempt, canView]);

  if (!canView) return null;

  async function handleDownload(item: EvidenceItem) {
    setDownloadingId(item.id);
    try {
      await downloadBeneficiaryEvidence(beneficiaryId, item);
    } catch (cause) {
      toast.error(errorText(cause, "No se pudo descargar la evidencia."));
    } finally {
      setDownloadingId((current) => (current === item.id ? null : current));
    }
  }

  return (
    <section aria-labelledby={headingId} className="border-t border-line pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={headingId} className={titleClassName}>Evidencias</h3>
        {!error && meta && (
          <span className="tnum text-xs text-muted">
            {meta.total} {meta.total === 1 ? "archivo" : "archivos"}
          </span>
        )}
      </div>

      {error ? (
        <div className="mt-2">
          <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />
        </div>
      ) : !items ? (
        <div role="status" aria-label="Cargando evidencias" className="mt-2 grid gap-2">
          <Skeleton className="h-20 w-full rounded-[12px]" />
        </div>
      ) : items.length === 0 ? (
        <div className="mt-2 rounded-[14px] border border-line bg-surface-2">
          <EmptyState
            icon={<FileText size={20} aria-hidden />}
            title="Sin evidencias cargadas"
            description="Los soportes documentales de seguimiento o condonación aparecerán aquí."
          />
        </div>
      ) : (
        <div className="mt-2 grid gap-2">
          <ul className="grid gap-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                        {formatEvidenceType(item.evidenceType)}
                      </span>
                      <span className="tnum rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-muted">
                        v{item.version}
                      </span>
                    </div>
                    <p className="tnum mt-0.5 text-xs text-muted">
                      {EVIDENCE_FORMAT_LABELS[item.fileFormat]} · {formatEvidenceSize(item.sizeBytes)} ·{" "}
                      {formatDateTime(item.uploadedAt)}
                    </p>
                  </div>
                  <StatusBadge status={item.status} options={EVIDENCE_STATUS_BADGES} />
                </div>

                {item.description && (
                  <p className="text-xs whitespace-pre-line text-ink [overflow-wrap:anywhere]">
                    {item.description}
                  </p>
                )}

                {item.reviewComment && (
                  <p
                    className={`rounded-[10px] px-2.5 py-2 text-xs whitespace-pre-line [overflow-wrap:anywhere] ${
                      item.status === "REJECTED"
                        ? "bg-danger-soft text-danger"
                        : "bg-surface text-muted"
                    }`}
                  >
                    <strong>Revisión:</strong> {item.reviewComment}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Button
                    variant="secondary"
                    disabled={downloadingId === item.id}
                    onClick={() => void handleDownload(item)}
                  >
                    <Download size={15} aria-hidden />
                    {downloadingId === item.id ? "Descargando…" : "Descargar"}
                  </Button>
                  {canReview && item.status === "PENDING" && (
                    <Button variant="primary" onClick={() => setReviewTarget(item)}>
                      <CheckCircle2 size={15} aria-hidden />
                      Revisar
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {meta && <Pager meta={meta} onChange={setPage} />}
        </div>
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
          }}
        />
      )}
    </section>
  );
}
