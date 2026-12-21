import { useEffect, useState } from "react";
import { PencilLine, Send, X } from "lucide-react";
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
import { formatDateTime, getInitials } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { catalogLabel } from "../constants/catalog";
import { durationLabel, planDate, PLAN_STATUS_BADGES, TRAFFIC_LIGHT_LABELS } from "../constants/status";
import { planService, type CatalogItem, type CondonationPlan, type CondonationPlanDetail, type PlanStatus } from "../services/planService";
import { NewPlanModal } from "./NewPlanModal";

export interface PlanActions {
  /** Correct the plan (`PATCH`). */
  edit: (status: PlanStatus) => boolean;
  /** Send it to review (`POST /:id/submit`). */
  submit: (status: PlanStatus) => boolean;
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
      canEdit={can.edit(detail.status)} canSubmit={can.submit(detail.status)}
      onSaved={(updated) => { setDetail(updated); onUpdated(); }} />
  );
}

const sectionTitle = "font-display text-[18px] leading-tight font-bold text-ink";
const hours = (value: number) => `${value.toLocaleString("es-CO")} h`;

function LoadedDetail({ plan, context, catalog, canEdit, canSubmit, onSaved }: {
  plan: CondonationPlanDetail; context: PlanContext; catalog: CatalogItem[]; canEdit: boolean; canSubmit: boolean;
  onSaved: (plan: CondonationPlanDetail) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const activityName = (catalogItemId: string) => {
    const item = catalog.find((entry) => entry.id === catalogItemId);
    return item ? catalogLabel(item) : catalog.length ? "Actividad no disponible" : "Actividad";
  };
  const { completedHours, totalIntensityHours, completionPercentage } = plan.progress;
  const light = plan.trafficLight ? TRAFFIC_LIGHT_LABELS[plan.trafficLight] : null;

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
          <span data-tone={PLAN_STATUS_BADGES[plan.status].variant}
            className="institutional-status grid size-14 shrink-0 place-items-center text-xl font-bold">
            {getInitials(context.studentName)}
          </span>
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
            <section aria-label="Observaciones de la revisión" className="rounded-[14px] border border-line bg-surface-2 px-4 py-3">
              <p className="text-xs font-medium text-muted">Observaciones de la revisión</p>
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
            <p className="mt-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{plan.objectives || "Sin observaciones."}</p>
          </section>

          <DetailGroup title="Evidencias" columns={3} rows={[
            ["Pendientes de revisión", String(plan.evidenceCounts.PENDING)],
            ["Aceptadas", String(plan.evidenceCounts.ACCEPTED)],
            ["Rechazadas", String(plan.evidenceCounts.REJECTED)],
          ]} />

          <DetailGroup title="Registro" rows={[
            ["Registrado", formatDateTime(plan.createdAt)],
            ["Última actualización", formatDateTime(plan.updatedAt)],
            ...(plan.approvedAt ? [["Aprobado", formatDateTime(plan.approvedAt)] as [string, string]] : []),
            ["Rechazos", String(plan.rejectionCount)],
          ]} />
        </div>
      </div>

      {/* The actions of each F9 step stay below the scrolling content, like a form footer. */}
      {(canEdit || canSubmit) && (
        <div className="modal-footer shrink-0">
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
        title="¿Enviar el plan a revisión?"
        description={plan.status === "REJECTED"
          ? "El plan corregido vuelve a revisión como una nueva versión y queda bloqueado hasta que la Secretaría lo apruebe o lo rechace."
          : "El plan queda bloqueado hasta que la Secretaría lo apruebe o lo rechace. Revisa que esté completo antes de enviarlo."}
        confirmLabel="Enviar a revisión"
        onConfirm={async () => {
          const updated = await planService.submit(plan.id);
          toast.success("Plan enviado a revisión");
          onSaved(updated);
        }}
      />

      {editing && (
        <NewPlanModal iesId={plan.iesId} editing={{ plan, studentName: context.studentName }}
          onClose={() => setEditing(false)}
          onSaved={(updated) => { setEditing(false); if (updated) onSaved(updated); }} />
      )}
    </>
  );
}

function DetailGroup({ title, rows, columns = 2 }: { title: string; rows: Array<[string, string]>; columns?: 2 | 3 }) {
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
    </section>
  );
}
