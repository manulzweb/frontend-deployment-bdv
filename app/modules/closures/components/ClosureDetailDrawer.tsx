import { useRemembered } from "~/shared/useRemembered";
import { useEffect, useState, type ReactNode } from "react";
import { Check, CircleAlert, Lock, Send, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle } from "@ui-sdk/react/drawer";
import type { Permiso } from "~/features/auth/schemas";
import { useIsDesktop } from "~/modules/students/hooks/useMediaQuery";
import { formatDateTime, formatNumber } from "~/modules/students/utils/format";
import { ApiError } from "~/shared/api/httpClient";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { ACADEMIC_STATUS_BADGES, CLOSURE_STATUS_BADGES, RISK_LEVEL_BADGES } from "../constants/status";
import { closureService, type ClosureDetail, type ClosureRow, type RiskAssessment } from "../services/closureService";
import { closureActions, closureErrorText, englishLabel, MAX_REASON, missingForClosure } from "../utils/closure";

interface ClosureDetailDrawerProps {
  isOpen: boolean;
  /** Record to show; it stays set while the panel animates out. */
  row: ClosureRow | null;
  institutionName: string;
  permissions: readonly Permiso[];
  /** The record changed: the list refreshes. */
  onUpdated: () => void;
  onClose: () => void;
}

/** Tracking record with its closure steps: a side panel on desktop and a sheet on phones, like the student file. */
export function ClosureDetailDrawer({ isOpen, row, institutionName, permissions, onUpdated, onClose }: ClosureDetailDrawerProps) {
  const isDesktop = useIsDesktop();
  return (
    <Drawer side={isDesktop ? "right" : "bottom"} open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DrawerBackdrop className="bg-black/30" />
      <DrawerContent
        initialFocus="content"
        className={
          isDesktop
            ? "flex h-dvh max-h-dvh w-[600px] max-w-full flex-col gap-0 overflow-hidden rounded-l-[24px] border border-line bg-surface p-0 text-ink shadow-[-12px_0_40px_rgb(10_20_35/.12)]"
            : "flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-t-[28px] border-0 bg-surface p-0 text-ink"
        }
        {...(isDesktop ? { "data-drawer-no-drag": "" } : {})}
      >
        {!isDesktop && <span aria-hidden className="sheet-grabber shrink-0" />}
        <div className="flex min-h-[65px] shrink-0 items-center justify-between border-b border-line px-4 sm:px-[22px]">
          <DrawerTitle className="font-display text-xl font-bold">Cierre de la ficha</DrawerTitle>
          <DrawerClose type="button" aria-label="Cerrar panel"
            className="student-detail-close grid place-items-center rounded-[10px] border border-line text-muted hover:bg-surface-2">
            <X size={16} aria-hidden />
          </DrawerClose>
        </div>
        {row && <ClosureDetailLoader key={row.id} row={row} institutionName={institutionName} permissions={permissions} onUpdated={onUpdated} />}
      </DrawerContent>
    </Drawer>
  );
}

/** `null` while it loads; "error" when the levels could not be read. */
type Risk = RiskAssessment[] | "error" | null;

function ClosureDetailLoader({ row, institutionName, permissions, onUpdated }: {
  row: ClosureRow; institutionName: string; permissions: readonly Permiso[]; onUpdated: () => void;
}) {
  const [detail, setDetail] = useState<ClosureDetail | null>(null);
  const [risk, setRisk] = useState<Risk>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  // The row may be stale and lacks the grading model: always read the record.
  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    closureService.getById(row.id, controller.signal).then(
      (fresh) => { if (!controller.signal.aborted) setDetail(fresh); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoadError(closureErrorText(error, "No se pudo cargar la ficha."));
      },
    );
    return () => controller.abort();
  }, [row.id, attempt]);

  // Each closure step recalculates the risk, so it is read again when the status changes.
  const status = detail?.status;
  useEffect(() => {
    if (!status) return;
    const controller = new AbortController();
    setRisk(null);
    closureService.risk(row.beneficiaryId, row.periodId, controller.signal).then(
      (levels) => { if (!controller.signal.aborted) setRisk(levels); },
      () => { if (!controller.signal.aborted) setRisk("error"); },
    );
    return () => controller.abort();
  }, [row.beneficiaryId, row.periodId, status]);

  if (loadError) {
    return <div className="p-5"><ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} /></div>;
  }
  if (!detail) {
    return (
      <div role="status" aria-label="Cargando ficha" className="grid gap-3 p-5">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  return (
    <ClosureDetailView row={row} detail={detail} risk={risk} institutionName={institutionName} permissions={permissions}
      onSaved={(updated) => { setDetail(updated); onUpdated(); }}
      onConflict={() => { setAttempt((value) => value + 1); onUpdated(); }} />
  );
}

const sectionTitle = "font-display text-[18px] leading-tight font-bold text-ink";

export function ClosureDetailView({ row, detail, risk, institutionName, permissions, onSaved, onConflict }: {
  row: ClosureRow; detail: ClosureDetail; risk: Risk; institutionName: string; permissions: readonly Permiso[];
  onSaved: (detail: ClosureDetail) => void;
  /** The record is no longer as shown (409): it is read again. */
  onConflict: () => void;
}) {
  const [step, setStep] = useState<"request" | "approve" | "return" | null>(null);
  const memoryKey = `closure-return:${detail.id}`;
  const [reason, setReason] = useRemembered(memoryKey, "");
  const can = closureActions(detail.status, permissions);
  const editable = detail.status === "OPEN" || detail.status === "CORRECTION_PENDING";
  const missing = editable ? missingForClosure(detail) : [];
  const isFinal = detail.finalGrade !== null;
  const grade = detail.finalGrade ?? detail.estimatedGrade;
  const components = [...detail.gradingModel.components].sort((a, b) => a.position - b.position);
  const riskOf = (dimension: string) => {
    if (risk === null) return <Skeleton className="h-5 w-24" />;
    if (risk === "error") return "No disponible";
    return <StatusBadge status={risk.find((item) => item.dimension === dimension)?.level ?? "NO_DATA"} options={RISK_LEVEL_BADGES} />;
  };

  /** Runs a step; the dialog shows the error, and on 409 the panel also rereads the record. */
  async function run(action: Promise<ClosureDetail>, success: string) {
    let updated: ClosureDetail;
    try {
      updated = await action;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) onConflict();
      throw new Error(closureErrorText(error, "No se pudo completar la acción. Intenta de nuevo."));
    }
    toast.success(success);
    onSaved(updated);
  }

  return (
    <>
      <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-[22px]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h3 className="font-display text-2xl leading-tight font-bold">{row.beneficiaryName}</h3>
            <p className="mt-1 text-[13px] text-muted">{[row.documentNumber, institutionName, row.programName].filter(Boolean).join(" · ")}</p>
            <p className="mt-0.5 text-[13px] text-muted">Periodo {row.periodCode} · Semestre {detail.semester}</p>
          </div>
          <StatusBadge status={detail.status} options={CLOSURE_STATUS_BADGES} />
        </div>

        <div className="mt-4 grid gap-4">
          {detail.returnComment && (
            <Notice tone={detail.status === "CORRECTION_PENDING" ? "warning" : "neutral"} icon={<Undo2 size={18} aria-hidden />}
              title={detail.status === "CORRECTION_PENDING" ? "Devuelta para corrección" : "Comentario de la última devolución"}>
              <p className="whitespace-pre-line">{detail.returnComment}</p>
            </Notice>
          )}
          {!editable && (
            <Notice tone="neutral" icon={<Lock size={18} aria-hidden />}
              title={detail.status === "CLOSED" ? "Ficha cerrada" : "En revisión de la Secretaría"}>
              <p>
                {detail.status === "CLOSED"
                  ? `Bloqueada para edición${detail.closedAt ? `. Cierre: ${formatDateTime(detail.closedAt)}` : "."}`
                  : "Bloqueada para edición hasta que se apruebe el cierre o se devuelva."}
              </p>
            </Notice>
          )}
          {missing.length > 0 && (
            <Notice tone="warning" icon={<CircleAlert size={18} aria-hidden />} title="Falta para solicitar el cierre">
              <ul className="list-disc pl-4">{missing.map((item) => <li key={item}>{item}</li>)}</ul>
            </Notice>
          )}
          {editable && missing.length === 0 && (
            <Notice tone="neutral" icon={<Check size={18} aria-hidden />} title="Ficha completa">
              <p>Tiene todo lo necesario para solicitar el cierre.</p>
            </Notice>
          )}

          <section aria-label="Resultados del periodo">
            <h3 className={sectionTitle}>Resultados del periodo</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-5 gap-y-3 rounded-[14px] border border-line bg-surface-2 p-4 @min-[440px]:grid-cols-3">
              <Result label={isFinal || grade === null ? "Nota final" : "Nota estimada"}>{grade === null ? "—" : formatNumber(grade)}</Result>
              <Result label="Nota normalizada">{detail.normalizedGrade === null ? "—" : `${formatNumber(detail.normalizedGrade)} de 100`}</Result>
              <Result label="Estado académico"><StatusBadge status={detail.academicStatus} options={ACADEMIC_STATUS_BADGES} /></Result>
              <Result label="Inglés">{englishLabel(detail)}</Result>
              <Result label="Riesgo académico">{riskOf("ACADEMIC")}</Result>
              <Result label="Riesgo general">{riskOf("OVERALL")}</Result>
            </dl>
          </section>

          <section aria-label="Cortes" className="border-t border-line pt-3">
            <h3 className={sectionTitle}>Cortes</h3>
            <ul className="mt-2 grid gap-2">
              {components.map((component) => {
                const cutoff = detail.cutoffGrades.find((item) => item.componentId === component.id);
                const sent = cutoff?.status === "SUBMITTED";
                return (
                  <li key={component.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-surface-2 px-3 py-2.5 text-sm">
                    <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{component.name}</span>
                    <span className={`shrink-0 ${sent ? "tnum font-semibold" : "text-warning"}`}>
                      {sent ? (cutoff.notGraded || cutoff.grade === null ? "Sin calificar" : formatNumber(cutoff.grade)) : cutoff ? "Borrador" : "Pendiente"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-label="Observaciones" className="border-t border-line pt-3">
            <h3 className={sectionTitle}>Observaciones</h3>
            <p className="mt-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{detail.observations?.trim() || "Sin observaciones."}</p>
          </section>
          <p className="text-xs text-muted">
            Modelo {detail.gradingModel.name}, versión {detail.gradingModel.version} · Última actualización: {formatDateTime(detail.updatedAt)}
          </p>
        </div>
      </div>

      {(can.request || can.approve || can.return) && (
        <div className="modal-footer shrink-0">
          {can.return && (
            <Button variant="secondary" onClick={() => setStep("return")}><Undo2 size={16} aria-hidden />Devolver</Button>
          )}
          {can.approve && <Button onClick={() => setStep("approve")}><Check size={16} aria-hidden />Aprobar cierre</Button>}
          {can.request && (
            <Button disabled={missing.length > 0} onClick={() => setStep("request")}><Send size={16} aria-hidden />Solicitar cierre</Button>
          )}
        </div>
      )}

      <ConfirmationDialog open={step === "request"} onOpenChange={(open) => { if (!open) setStep(null); }}
        title="¿Solicitar el cierre?" confirmLabel="Solicitar cierre"
        description={`La ficha de ${row.beneficiaryName} pasa a revisión de la Secretaría y queda bloqueada hasta que la aprueben o la devuelvan.`}
        onConfirm={() => run(closureService.requestClosure(detail.id), "Cierre solicitado")} />

      <ConfirmationDialog open={step === "approve"} onOpenChange={(open) => { if (!open) setStep(null); }}
        title="¿Aprobar el cierre?" confirmLabel="Aprobar cierre"
        description={`La ficha de ${row.beneficiaryName} queda cerrada y bloqueada para edición.`}
        onConfirm={() => run(closureService.approve(detail.id), "Ficha cerrada")} />

      <ConfirmationDialog memoryKey={memoryKey} open={step === "return"} onOpenChange={(open) => { if (!open) setStep(null); }}
        title="¿Devolver la ficha?" confirmLabel="Devolver ficha" tone="danger" confirmDisabled={!reason.trim()}
        description={detail.status === "CLOSED"
          ? `La ficha de ${row.beneficiaryName} se reabre para que el operador la corrija.`
          : `La ficha de ${row.beneficiaryName} vuelve al operador para que la corrija.`}
        onConfirm={() => run(closureService.returnForCorrection(detail.id, reason), "Ficha devuelta para corrección")}>
        <label className="field-label" htmlFor="return-reason">Comentarios <span aria-hidden className="text-danger">*</span></label>
        <textarea id="return-reason" className="input min-h-28 resize-y py-3" maxLength={MAX_REASON} required
          aria-describedby="return-reason-hint" value={reason} onChange={(event) => setReason(event.target.value)} />
        <p id="return-reason-hint" className="field-hint">Obligatorios: el operador los verá en la ficha.</p>
      </ConfirmationDialog>
    </>
  );
}

function Notice({ tone, icon, title, children }: { tone: "warning" | "neutral"; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex gap-3 rounded-[14px] border border-line bg-surface-2 px-4 py-3 text-sm">
      <span className={`mt-0.5 shrink-0 ${tone === "warning" ? "text-warning" : "text-muted"}`}>{icon}</span>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="font-semibold">{title}</p>
        <div className="mt-1 text-muted">{children}</div>
      </div>
    </section>
  );
}

function Result({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-[15px] font-semibold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
