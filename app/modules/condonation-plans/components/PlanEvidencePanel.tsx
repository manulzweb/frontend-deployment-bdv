import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { planEvidenceService, type PlanEvidence } from "../services/planEvidenceService";
import type { CondonationPlanDetail } from "../services/planService";

const EVIDENCE_BADGES: StatusBadgeMap<PlanEvidence["status"]> = {
  PENDING: { label: "Pendiente de revisión", variant: "warning" },
  ACCEPTED: { label: "Aceptada", variant: "success" },
  REJECTED: { label: "Rechazada", variant: "danger" },
};

const sizeText = (bytes: number) => bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / 1024 / 1024).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;

/** Files of the plan, with the outcome of their review; another `revision` reads them again. */
export function PlanEvidencePanel({ plan, revision = 0 }: { plan: CondonationPlanDetail; revision?: number }) {
  const { id, beneficiaryId, periodId } = plan;
  const [items, setItems] = useState<PlanEvidence[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState("");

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
      <h3 className="font-display text-[18px] leading-tight font-bold text-ink">Archivos del plan</h3>

      {loadError ? (
        <ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
      ) : !items ? (
        <Skeleton className="h-16 w-full" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Aún no hay archivos en este plan.</p>
      ) : (
        <ul className="grid gap-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 rounded-[10px] bg-surface-2 px-3 py-2.5">
              <FileText size={18} aria-hidden className="mt-0.5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className="text-sm font-medium whitespace-pre-line">{item.description || "Sin información adicional"}</p>
                <p className="mt-0.5 mb-1.5 text-xs text-muted">
                  {item.fileFormat === "WORD" ? "Word" : item.fileFormat} · {sizeText(item.sizeBytes)} · {formatDateTime(item.uploadedAt)}
                </p>
                <StatusBadge status={item.status} options={EVIDENCE_BADGES} />
                {item.reviewComment && <p className="mt-1.5 text-[13px] whitespace-pre-line text-muted">Comentario: {item.reviewComment}</p>}
              </div>
              <Button variant="secondary" disabled={downloading === item.id} onClick={() => void download(item)}
                aria-label={`Descargar archivo del ${formatDateTime(item.uploadedAt)}`}>
                <Download size={16} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
