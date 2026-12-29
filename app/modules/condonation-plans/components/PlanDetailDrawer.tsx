import { InitialsBadge } from "~/modules/students/components/InitialsBadge";
import { useRemembered } from "~/shared/useRemembered";
import { useEffect, useState, type ReactNode } from "react";
import { Check, ClipboardCheck, History, TriangleAlert, ClipboardPlus, FileCheck2, PencilLine, Send, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import { useIsDesktop } from "~/modules/students/hooks/useMediaQuery";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { ApiError } from "~/shared/api/httpClient";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { catalogLabel } from "../constants/catalog";
import { durationLabel, planDate, PLAN_STATUS_BADGES, TRAFFIC_LIGHT_LABELS } from "../constants/status";
import { NO_OBSERVATIONS } from "../utils/observations";
import {
  EVALUATION_RESULTS, planService, type CatalogItem, type CondonationPlan, type CondonationPlanDetail, type EvaluationResult,
  type PlanStatus, type ReviewDecision,
} from "../services/planService";
import { PlanClosurePanel } from "./PlanClosurePanel";
import { PlanEvidencePanel } from "./PlanEvidencePanel";
import { NewPlanModal } from "./NewPlanModal";
import { PlanVersionsModal } from "./PlanVersionsModal";
import { RecordActivityModal } from "./RecordActivityModal";

export interface PlanActions {
  /** Correct the plan (`PATCH`). */
  edit: (status: PlanStatus) => boolean;
  /** Send it to review (`POST /:id/submit`). */
  submit: (status: PlanStatus) => boolean;
  /** Return a rejected plan to its student (`POST /:id/return`). */
  returnToStudent: (status: PlanStatus) => boolean;
  /** Approve or reject it (`POST /:id/review`). */
  review: (status: PlanStatus) => boolean;
  /** Record an executed activity (`POST /:id/activities`). */
  recordActivity: (status: PlanStatus) => boolean;
  /** Present the activity report (`POST /:id/submit-report`). */
  submitReport: (status: PlanStatus) => boolean;
  /** Evaluate the report and close the plan (`POST /:id/evaluate`). */
  evaluate: (status: PlanStatus) => boolean;
  /** See every submission to review (`GET /:id/versions`). */
  versions: (status: PlanStatus) => boolean;
  /** Read the files of the plan (`GET /beneficiaries/:id/evidences`). */
  viewEvidence: boolean;
}

/** Longest review observations the backend accepts. */
const MAX_OBSERVATIONS = 5000;

/**
 * Runs an F9 step; on 409 (the plan changed status or is locked) it also rereads the plan, so the
 * panel shows its real status and actions. The error still reaches the caller to be shown.
 */
async function refreshingOnConflict<T>(step: Promise<T>, onConflict: () => void): Promise<T> {
  try {
    return await step;
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) onConflict();
    throw error;
  }
}

/** What the list already resolved for the plan, so the panel shows names instead of ids. */
export interface PlanContext {
  studentName: string;
  institutionName: string;
  programName: string;
  periodCode: string;
}

interface PlanDetailDrawerProps {
  isOpen: boolean;
  /** Plan to show; it stays set while the panel animates out. */
  plan: CondonationPlan | null;
  context: PlanContext;
  /** The F9 steps the user may take on a plan in each status (the backend has the last word). */
  can: PlanActions;
  /** A change was saved: the list refreshes its row. */
  onUpdated: () => void;
  onClose: () => void;
}

/** Plan file with the F9 actions in its footer: a side panel on desktop and a sheet on phones, like the student file. */
export function PlanDetailDrawer({ isOpen, plan, context, can, onUpdated, onClose }: PlanDetailDrawerProps) {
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
        {plan && <PlanDetail key={plan.id} plan={plan} context={context} can={can} onUpdated={onUpdated} />}
      </DrawerContent>
    </Drawer>
  );
}

function PlanDetail({ plan, context, can, onUpdated }: {
  plan: CondonationPlan; context: PlanContext; can: PlanActions; onUpdated: () => void;
}) {
  const [detail, setDetail] = useState<CondonationPlanDetail | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  // The row lacks the activities and hours, and may be stale: always read the plan.
  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    planService.getById(plan.id, controller.signal).then(
      (fresh) => { if (!controller.signal.aborted) setDetail(fresh); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(error, "No se pudo cargar el plan de condonación."));
      },
    );
    return () => controller.abort();
  }, [plan.id, attempt]);

  // Only for the activity names; without it the activities still show their hours.
  useEffect(() => {
    const controller = new AbortController();
    planService.catalog(controller.signal).then(
      (items) => { if (!controller.signal.aborted) setCatalog(items); },
      () => undefined,
    );
    return () => controller.abort();
  }, []);

  if (!detail) {
    return (
      <div className="grid gap-4 px-5 pt-5 pb-8">
        <DrawerTitle className="sr-only">Plan de condonación</DrawerTitle>
        <div className="flex justify-end">
          <DrawerClose type="button" aria-label="Cerrar plan"
            className="student-detail-close grid place-items-center rounded-full bg-primary-soft text-muted hover:text-ink">
            <X size={18} aria-hidden />
          </DrawerClose>
        </div>
        {loadError ? (
          <ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
        ) : (
          <div role="status" aria-label="Cargando plan" className="grid gap-3">
            <Skeleton className="size-14 rounded-full" />
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}
      </div>
    );
  }
  return (
    <LoadedDetail plan={detail} context={context} catalog={catalog}
      canEdit={can.edit(detail.status)} canSubmit={can.submit(detail.status)} canReturn={can.returnToStudent(detail.status)} canReview={can.review(detail.status)}
      canRecord={can.recordActivity(detail.status) && detail.activities.length > 0}
      canReport={can.submitReport(detail.status)}
      canEvaluate={can.evaluate(detail.status)}
      canSeeVersions={can.versions(detail.status)}
      canViewEvidence={can.viewEvidence}
      onSaved={(updated) => { setDetail(updated); onUpdated(); }}
      onConflict={() => { setAttempt((value) => value + 1); onUpdated(); }} />
  );
}

const sectionTitle = "font-display text-[18px] leading-tight font-bold text-ink";
const hours = (value: number) => `${value.toLocaleString("es-CO")} h`;

function LoadedDetail({ plan, context, catalog, canEdit, canSubmit, canReturn, canReview, canRecord, canReport, canEvaluate, canSeeVersions, canViewEvidence, onSaved, onConflict }: {
  plan: CondonationPlanDetail; context: PlanContext; catalog: CatalogItem[];
  canEdit: boolean; canSubmit: boolean; canReturn: boolean; canReview: boolean; canRecord: boolean; canReport: boolean; canEvaluate: boolean; canSeeVersions: boolean;
  canViewEvidence: boolean;
  onSaved: (plan: CondonationPlanDetail) => void;
  onConflict: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const [reviewing, setReviewing] = useState<ReviewDecision | null>(null);
  const [returning, setReturning] = useState(false);
  const [recording, setRecording] = useState(false);
  const [confirmingReport, setConfirmingReport] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [showingVersions, setShowingVersions] = useState(false);
  const activityName = (catalogItemId: string) => {
    const item = catalog.find((entry) => entry.id === catalogItemId);
    return item ? catalogLabel(item) : catalog.length ? "Actividad no disponible" : "Actividad";
  };
  const { completedHours, totalIntensityHours, completionPercentage } = plan.progress;
  const light = plan.trafficLight ? TRAFFIC_LIGHT_LABELS[plan.trafficLight] : null;
  // `reviewNotes` holds the text of the last step: the review, the return, the answer or the evaluation.
  const notesTitle = plan.status === "RETURNED" ? "Lo que debe corregir el estudiante"
    : plan.status === "CORRECTED" ? "Respuesta del estudiante"
    : plan.trafficLight ? "Observaciones de la evaluación" : "Observaciones de la revisión";

  return (
    <>
      <div className="flex min-h-[65px] shrink-0 items-center justify-between border-b border-line px-4 sm:px-[22px]">
        <DrawerTitle className="font-display text-xl font-bold">Plan de condonación</DrawerTitle>
        <DrawerClose type="button" aria-label="Cerrar plan"
          className="student-detail-close grid place-items-center rounded-[10px] border border-line text-muted hover:bg-surface-2">
          <X size={16} aria-hidden />
        </DrawerClose>
      </div>
      <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2 sm:px-[22px]">
        <div className="mb-3.75 flex flex-wrap items-center gap-3.5">
          <InitialsBadge name={context.studentName} tone={PLAN_STATUS_BADGES[plan.status].variant} />
          <div className="min-w-[145px] flex-1 [overflow-wrap:anywhere]">
            <h3 className="font-display text-2xl leading-tight font-bold">{context.studentName}</h3>
            <DrawerDescription className="mt-1 text-[13px] text-muted">
              {[context.institutionName, context.programName].filter((value) => value && value !== "—").join(" · ") || "IES no disponible"}
            </DrawerDescription>
          </div>
          <StatusBadge status={plan.status} options={PLAN_STATUS_BADGES} />
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-2.5">
          <dl className="grid grid-cols-3 divide-x divide-line rounded-[14px] border border-line bg-surface-2 py-3.5">
            {[
              ["Año", String(plan.year)],
              ["Periodo", context.periodCode],
              ["Versión", String(plan.version)],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 px-2 [overflow-wrap:anywhere] @min-[440px]:px-4">
                <dt className="text-xs font-medium text-muted">{label}</dt>
                <dd className="mt-1 text-lg leading-tight font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          {plan.reviewNotes && (
            <section aria-label={notesTitle} className="rounded-[14px] border border-line bg-surface-2 px-4 py-3">
              <p className="text-xs font-medium text-muted">{notesTitle}</p>
              <p className="mt-1 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{plan.reviewNotes}</p>
            </section>
          )}

          <section>
            <h3 className={sectionTitle}>Avance de horas</h3>
            <p className="mt-1.5 text-xs text-muted">Horas ejecutadas frente a las comprometidas en el plan.</p>
            <div className="mt-2 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">{hours(completedHours)} de {hours(totalIntensityHours)}</span>
              <span className="tnum text-muted">{completionPercentage.toLocaleString("es-CO", { maximumFractionDigits: 1 })} %</span>
            </div>
            <div role="progressbar" aria-label="Avance de horas" aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.round(completionPercentage))}
              className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, completionPercentage)}%` }} />
            </div>
          </section>

          <section aria-label="Actividades comprometidas" className="border-t border-line pt-3">
            <h3 className={sectionTitle}>Actividades comprometidas</h3>
            {plan.activities.length === 0 ? (
              <p className="mt-2 text-sm text-muted">El plan no tiene actividades registradas.</p>
            ) : (
              <ul className="mt-2 grid gap-2">
                {plan.activities.map((activity) => (
                  <li key={activity.id} className="flex items-start justify-between gap-3 rounded-[10px] bg-surface-2 px-3 py-2.5">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="block text-sm font-medium">{activityName(activity.catalogItemId)}</span>
                      {activity.description && <span className="mt-0.5 block text-[13px] text-muted">{activity.description}</span>}
                    </span>
                    <span className="tnum shrink-0 text-sm font-semibold">{hours(activity.committedHours)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <DetailGroup title="Datos del plan" rows={[
            ["Modalidad", plan.modality],
            ["Duración", durationLabel(plan.durationValue, plan.durationUnit)],
            ["Fecha de inicio", planDate(plan.startDate)],
            ["Fecha de fin", planDate(plan.endDate)],
            ...(light ? [["Semáforo de cierre", light] as [string, string]] : []),
          ]} />

          <section aria-label="Observaciones" className="border-t border-line pt-3">
            <h3 className={sectionTitle}>Observaciones</h3>
            <p className="mt-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{plan.observations || NO_OBSERVATIONS}</p>
          </section>

          <DetailGroup title="Evidencias" columns={3} rows={[
            ["Pendientes de revisión", String(plan.evidenceCounts.PENDING)],
            ["Aceptadas", String(plan.evidenceCounts.ACCEPTED)],
            ["Rechazadas", String(plan.evidenceCounts.REJECTED)],
          ]} />

          {canViewEvidence && <PlanEvidencePanel plan={plan} onReviewed={onConflict} />}

          <PlanClosurePanel key={plan.status} plan={plan} onSaved={onSaved} onRefresh={onConflict} />
          <DetailGroup title="Registro" rows={[
            ["Registrado", formatDateTime(plan.createdAt)],
            ["Última actualización", formatDateTime(plan.updatedAt)],
            ...(plan.approvedAt ? [["Aprobado", formatDateTime(plan.approvedAt)] as [string, string]] : []),
            ["Rechazos", String(plan.rejectionCount)],
          ]} footer={canSeeVersions && (
            <Button variant="secondary" onClick={() => setShowingVersions(true)}>
              <History size={16} aria-hidden />Ver versiones del plan
            </Button>
          )} />
        </div>
      </div>

      {/* The actions of each F9 step stay below the scrolling content, like a form footer. */}
      {(canEdit || canSubmit || canReturn || canReview || canRecord || canReport || canEvaluate) && (
        <div className="modal-footer shrink-0">
          {canEvaluate && (
            <Button onClick={() => setEvaluating(true)}><ClipboardCheck size={16} aria-hidden />Evaluar cierre</Button>
          )}
          {canRecord && (
            <Button variant={canReport ? "secondary" : "primary"} onClick={() => setRecording(true)}>
              <ClipboardPlus size={16} aria-hidden />Registrar actividad
            </Button>
          )}
          {canReport && (
            <Button onClick={() => setConfirmingReport(true)}><FileCheck2 size={16} aria-hidden />Presentar informe</Button>
          )}
          {canReview && (
            <>
              <Button variant="secondary" onClick={() => setReviewing("REJECT")}><Undo2 size={16} aria-hidden />Rechazar</Button>
              <Button onClick={() => setReviewing("APPROVE")}><Check size={16} aria-hidden />Aprobar</Button>
            </>
          )}
          {canReturn && (
            <Button variant="secondary" onClick={() => setReturning(true)}><Undo2 size={16} aria-hidden />Devolver al estudiante</Button>
          )}
          {canEdit && (
            <Button variant={canSubmit ? "secondary" : "primary"} onClick={() => setEditing(true)}>
              <PencilLine size={16} aria-hidden />Corregir plan
            </Button>
          )}
          {canSubmit && (
            <Button onClick={() => setConfirmingSubmit(true)}><Send size={16} aria-hidden />Enviar a revisión</Button>
          )}
        </div>
      )}

      <ConfirmationDialog
        open={confirmingSubmit}
        onOpenChange={setConfirmingSubmit}
        title="Enviar el plan a revisión?"
        description={plan.status === "RETURNED"
          ? "El estudiante aún no ha respondido. Si lo envías ahora, el plan vuelve a revisión como una nueva versión y el estudiante ya no podrá corregirlo."
          : plan.status !== "DRAFT"
          ? "El plan corregido vuelve a revisión como una nueva versión y queda bloqueado hasta que la Secretaría lo apruebe o lo rechace."
          : "El plan queda bloqueado hasta que la Secretaría lo apruebe o lo rechace. Revisa que esté completo antes de enviarlo."}
        confirmLabel="Enviar a revisión"
        onConfirm={async () => {
          const updated = await refreshingOnConflict(planService.submit(plan.id), onConflict);
          toast.success("Plan enviado a revisión");
          onSaved(updated);
        }}
      />

      <ConfirmationDialog
        open={confirmingReport}
        onOpenChange={setConfirmingReport}
        title="¿Presentar el informe del plan?"
        description={`Se presentan ${hours(completedHours)} ejecutadas de ${hours(totalIntensityHours)} comprometidas. Después ya no se podrán registrar actividades y la Secretaría evaluará el plan.`}
        confirmLabel="Presentar informe"
        onConfirm={async () => {
          const updated = await refreshingOnConflict(planService.submitReport(plan.id), onConflict);
          toast.success("Informe presentado");
          onSaved(updated);
        }}
      />

      {showingVersions && (
        <PlanVersionsModal planId={plan.id} studentName={context.studentName} activityName={activityName}
          onClose={() => setShowingVersions(false)} />
      )}

      {evaluating && (
        <EvaluateDialog studentName={context.studentName} planId={plan.id} completion={completionPercentage}
          summary={`${hours(completedHours)} ejecutadas de ${hours(totalIntensityHours)} comprometidas (${completionPercentage.toLocaleString("es-CO", { maximumFractionDigits: 1 })} %).`}
          onClose={() => setEvaluating(false)} onEvaluated={onSaved} onConflict={onConflict} />
      )}

      {reviewing && (
        <ReviewDialog decision={reviewing} studentName={context.studentName} planId={plan.id}
          onClose={() => setReviewing(null)} onReviewed={onSaved} onConflict={onConflict} />
      )}

      {returning && (
        <ReturnDialog studentName={context.studentName} planId={plan.id}
          onClose={() => setReturning(false)} onReturned={onSaved} onConflict={onConflict} />
      )}

      {recording && (
        <RecordActivityModal plan={plan} activityName={activityName} onClose={() => setRecording(false)}
          onConflict={() => { setRecording(false); onConflict(); }}
          onRecorded={({ progress }) => {
            setRecording(false);
            // The response brings the new hours; the first execution also starts the plan.
            onSaved({ ...plan, progress, status: plan.status === "APPROVED" ? "IN_PROGRESS" : plan.status });
          }} />
      )}

      {editing && (
        <NewPlanModal iesId={plan.iesId} editing={{ plan, studentName: context.studentName }}
          onClose={() => setEditing(false)}
          onSaved={(updated) => { setEditing(false); if (updated) onSaved(updated); }} />
      )}
    </>
  );
}

/** Approval (optional comment) or rejection (observations required, shown to the operator). */
function ReviewDialog({ decision, studentName, planId, onClose, onReviewed, onConflict }: {
  decision: ReviewDecision; studentName: string; planId: string;
  onClose: () => void; onReviewed: (plan: CondonationPlanDetail) => void; onConflict: () => void;
}) {
  const memoryKey = `plan-review:${planId}:${decision}`;
  const [observations, setObservations] = useRemembered(`${memoryKey}/observations`, "");
  const rejecting = decision === "REJECT";
  return (
    <ConfirmationDialog open memoryKey={memoryKey} onOpenChange={(open) => { if (!open) onClose(); }}
      title={rejecting ? "¿Rechazar el plan?" : "¿Aprobar el plan?"}
      description={rejecting
        ? `El plan de ${studentName} vuelve al operador para que lo corrija con tus observaciones.`
        : `El plan de ${studentName} queda aprobado y podrán registrarse sus actividades.`}
      confirmLabel={rejecting ? "Rechazar plan" : "Aprobar plan"}
      tone={rejecting ? "danger" : "primary"}
      confirmDisabled={rejecting && !observations.trim()}
      onConfirm={async () => {
        const updated = await refreshingOnConflict(planService.review(planId, decision, observations), onConflict);
        toast.success(rejecting ? "Plan rechazado" : "Plan aprobado");
        onReviewed(updated);
      }}>
      <label className="field-label" htmlFor="review-observations">
        {rejecting ? <>Observaciones <span aria-hidden className="text-danger">*</span></> : "Comentario (opcional)"}
      </label>
      <textarea id="review-observations" className="input min-h-28 resize-y py-3" maxLength={MAX_OBSERVATIONS}
        required={rejecting} aria-describedby="review-observations-hint"
        value={observations} onChange={(event) => setObservations(event.target.value)} />
      <p id="review-observations-hint" className="field-hint">
        {rejecting ? "Obligatorias: el operador las verá al corregir el plan." : "Queda registrado en el historial de versiones del plan."}
      </p>
    </ConfirmationDialog>
  );
}

/** The operator tells the student what to correct; only then the student learns about the rejection. */
function ReturnDialog({ studentName, planId, onClose, onReturned, onConflict }: {
  studentName: string; planId: string;
  onClose: () => void; onReturned: (plan: CondonationPlanDetail) => void; onConflict: () => void;
}) {
  const memoryKey = `plan-return:${planId}`;
  const [observations, setObservations] = useRemembered(`${memoryKey}/observations`, "");
  return (
    <ConfirmationDialog open memoryKey={memoryKey} onOpenChange={(open) => { if (!open) onClose(); }}
      title="¿Devolver el plan al estudiante?"
      description={`${studentName} podrá corregir su información y sus archivos. Cuando responda, el plan vuelve a ti para que lo revises.`}
      confirmLabel="Devolver al estudiante"
      confirmDisabled={!observations.trim()}
      onConfirm={async () => {
        const updated = await refreshingOnConflict(planService.returnToStudent(planId, observations), onConflict);
        toast.success("Plan devuelto al estudiante");
        onReturned(updated);
      }}>
      <label className="field-label" htmlFor="return-observations">Qué debe corregir <span aria-hidden className="text-danger">*</span></label>
      <textarea id="return-observations" className="input min-h-28 resize-y py-3" maxLength={MAX_OBSERVATIONS}
        required aria-describedby="return-observations-hint"
        value={observations} onChange={(event) => setObservations(event.target.value)} />
      <p id="return-observations-hint" className="field-hint">El estudiante verá este texto, no las observaciones de la Secretaría.</p>
    </ConfirmationDialog>
  );
}

/** Traffic light of each result: the backend sets it, the dialog only shows it. */
const RESULT_LIGHT: Record<EvaluationResult, { color: string; light: string }> = {
  COMPLETED: { color: "bg-risk-min", light: "Verde" },
  // The fill tone: `risk-mod` is darkened in the light theme for text contrast.
  PARTIAL: { color: "bg-risk-mod-fill", light: "Amarillo" },
  NOT_COMPLETED: { color: "bg-risk-high", light: "Rojo" },
};

/** Final evaluation of the report (F9 step 8): the result sets the traffic light and closes the plan. */
/**
 * Least share of the committed hours each result expects. Below it the result can still be chosen
 * (the evaluator weighs the report and the evidence), but the dialog warns about it.
 */
const RESULT_MIN_COMPLETION: Partial<Record<EvaluationResult, number>> = { COMPLETED: 100, PARTIAL: 50 };

/** Warning for a result above what the executed hours reach; `null` when they reach it. */
export function completionWarning(result: EvaluationResult | "", completion: number): string | null {
  const min = result ? RESULT_MIN_COMPLETION[result] : undefined;
  if (min === undefined || completion >= min) return null;
  const pct = completion.toLocaleString("es-CO", { maximumFractionDigits: 1 });
  return `Se registrará como ${PLAN_STATUS_BADGES[result as EvaluationResult].label.toLowerCase()} con ${pct} % de las horas ejecutadas, por debajo del ${min} % esperado.`;
}

function EvaluateDialog({ studentName, planId, summary, completion, onClose, onEvaluated, onConflict }: {
  studentName: string; planId: string; summary: string; completion: number;
  onClose: () => void; onEvaluated: (plan: CondonationPlanDetail) => void; onConflict: () => void;
}) {
  const memoryKey = `plan-evaluate:${planId}`;
  const [result, setResult] = useRemembered<EvaluationResult | "">(`${memoryKey}/result`, "");
  const [observations, setObservations] = useRemembered(`${memoryKey}/observations`, "");
  return (
    <ConfirmationDialog open memoryKey={memoryKey} onOpenChange={(open) => { if (!open) onClose(); }}
      title="Evaluar el cierre del plan"
      description={`Informe de ${studentName}: ${summary} El resultado cierra el plan y no se puede cambiar.`}
      confirmLabel="Guardar evaluación"
      confirmDisabled={!result}
      onConfirm={async () => {
        if (!result) return;
        const updated = await refreshingOnConflict(planService.evaluate(planId, result, observations), onConflict);
        toast.success(`Plan evaluado: ${PLAN_STATUS_BADGES[result].label}`);
        onEvaluated(updated);
      }}>
      <fieldset className="grid gap-2">
        <legend className="field-label">Resultado <span aria-hidden className="text-danger">*</span></legend>
        {EVALUATION_RESULTS.map((option) => (
          <label key={option}
            className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-line px-3 py-2.5 has-checked:border-secondary has-checked:bg-secondary-soft">
            <input type="radio" name="evaluation-result" value={option} checked={result === option}
              onChange={() => setResult(option)} className="size-4 accent-secondary" />
            <span aria-hidden className={`size-3 shrink-0 rounded-full ${RESULT_LIGHT[option].color}`} />
            <span className="text-sm font-medium">{PLAN_STATUS_BADGES[option].label}</span>
            <span className="ml-auto text-xs text-muted">Semáforo {RESULT_LIGHT[option].light.toLowerCase()}</span>
          </label>
        ))}
      </fieldset>
      {completionWarning(result, completion) && (
        <p role="status" className="mt-3 flex gap-2.5 rounded-[12px] border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm text-ink">
          <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0 text-warning" />
          {completionWarning(result, completion)}
        </p>
      )}
      <label className="field-label mt-4" htmlFor="evaluation-observations">Observaciones (opcional)</label>
      <textarea id="evaluation-observations" className="input min-h-24 resize-y py-3" maxLength={MAX_OBSERVATIONS}
        aria-describedby="evaluation-observations-hint"
        value={observations} onChange={(event) => setObservations(event.target.value)} />
      <p id="evaluation-observations-hint" className="field-hint">Quedan en el plan como observaciones de la evaluación.</p>
    </ConfirmationDialog>
  );
}

function DetailGroup({ title, rows, columns = 2, footer }: {
  title: string; rows: Array<[string, string]>; columns?: 2 | 3; footer?: ReactNode;
}) {
  return (
    <section aria-label={title} className="border-t border-line pt-3">
      <h3 className={sectionTitle}>{title}</h3>
      <dl className={`mt-2 grid gap-x-5 gap-y-2.5 ${columns === 3 ? "grid-cols-3" : "@min-[370px]:grid-cols-2"}`}>
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-sm font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {footer && <div className="mt-3">{footer}</div>}
    </section>
  );
}
