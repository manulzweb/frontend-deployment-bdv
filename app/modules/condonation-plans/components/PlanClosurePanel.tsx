import { useRemembered } from "~/shared/useRemembered";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { esSupervisor, puedeEliminar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { statusLabel } from "~/modules/students/constants/status";
import { formatDateTime } from "~/modules/students/utils/format";
import { ApiError } from "~/shared/api/httpClient";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button } from "~/shared/ui/primitives";
import { planService, type CondonationPlanDetail, type PlanClosure } from "../services/planService";

const actions = {
  close: ["Cerrar plan", "Se emitirá el acta y el egresado quedará como condonado."],
  reopen: ["Reabrir acta", "El acta dejará de estar vigente y el estudiante volverá a figurar como egresado."],
  annul: ["Anular plan", "El plan quedará anulado y se podrá generar uno nuevo."],
};

function failure(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 400) return "Revisa el motivo y los requisitos del cierre.";
    if (error.status === 403) return "Tu rol no permite esta acción.";
    if (error.status === 404) return "El plan o el acta ya no están disponibles.";
    if (error.status === 409) return "Revisa el estado del plan, las horas cumplidas, las evidencias y los demás planes pendientes.";
  }
  return "No se pudo completar la operación. Actualiza el plan e intenta de nuevo.";
}

export function PlanClosurePanel({ plan, onSaved, onRefresh }: {
  plan: CondonationPlanDetail;
  onSaved: (plan: CondonationPlanDetail) => void;
  onRefresh: () => void;
}) {
  const user = useUsuario();
  const completed = plan.status === "COMPLETED";
  const read = completed && !!user?.permisos.includes("reportes:ver");
  const canPlanApprove = !!user?.permisos.includes("plan:aprobar");
  const canAnnul = !completed && puedeEliminar(user) && canPlanApprove;
  const manage = (user?.rol === "ADMIN" || esSupervisor(user)) && canPlanApprove;
  const [record, setRecord] = useState<PlanClosure | null>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState(false);
  const action = !completed ? "annul" : record ? "reopen" : "close";
  const memoryKey = `plan-closure:${plan.id}:${action}`;
  const [reason, setReason] = useRemembered(memoryKey, "");
  // Never remembered: the check is a statement made for each closure.
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (!read) return;
    const controller = new AbortController();
    setRecord(undefined);
    setError("");
    planService.closure(plan.id, controller.signal).then(result => {
      if (!controller.signal.aborted) setRecord(result);
    }, cause => {
      if (controller.signal.aborted) return;
      if (cause instanceof ApiError && cause.status === 404) setRecord(null);
      else setError(failure(cause));
    });
    return () => controller.abort();
  }, [plan.id, read, revision]);

  if (plan.status === "ANNULLED" || !(read || canAnnul)) return null;
  if (error) return <div role="alert">{error} <Button variant="secondary" onClick={() => setRevision(n => n + 1)}>Reintentar</Button></div>;
  if (completed && record === undefined) return <p role="status">Consultando acta…</p>;
  const [label, description] = actions[action];
  const allowed = manage && (action === "close" ? user?.rol === "ADMIN" : puedeEliminar(user));

  async function confirm() {
    if (!allowed || !reason.trim() || (action === "close" && !verified)) return;
    try {
      if (action === "annul") onSaved(await planService.annul(plan.id, reason));
      else {
        if (action === "close" && verified) setRecord(await planService.close(plan.id, reason, verified));
        else {
          await planService.reopen(plan.id, reason);
          setRecord(null);
        }
        onRefresh();
      }
      toast.success({ close: "Acta emitida", reopen: "Acta reabierta", annul: "Plan anulado" }[action]);
    } catch (cause) {
      if (cause instanceof ApiError && [404, 409].includes(cause.status)) {
        setOpen(false);
        setRevision(n => n + 1);
        onRefresh();
      }
      throw new Error(failure(cause));
    }
  }

  return (
    <section className="grid gap-3 rounded-xl border border-line p-4">
      <h3 className="font-semibold">{completed ? "Acta de cierre" : "Anulación del plan"}</h3>
      {record ? <div className="grid gap-1 text-sm">
        <p>{statusLabel(record.status)} · {formatDateTime(record.issuedAt)}</p>
        <p>{record.completedHours} de {record.committedHours} horas cumplidas · Evidencias aceptadas {record.acceptedEvidences}</p>
        <p className="break-words text-muted">{record.reason}</p>
      </div> : completed && <p className="text-sm text-muted">Sin acta vigente.</p>}
      {allowed && <Button variant="secondary" onClick={() => { setVerified(false); setOpen(true); }}>{label}</Button>}
      {allowed && open && <ConfirmationDialog open memoryKey={memoryKey} onOpenChange={setOpen} title={label} description={description}
        confirmLabel={label} tone={action === "close" ? "primary" : "danger"} onConfirm={confirm}
        confirmDisabled={!reason.trim() || (action === "close" && !verified)}>
        <label className="field-label" htmlFor="plan-reason">Motivo</label>
        <textarea className="input" id="plan-reason" value={reason} required maxLength={500} onChange={e => setReason(e.target.value)} />
        {action === "close" && <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />
          Verifiqué el cumplimiento de los requisitos de condonación.
        </label>}
      </ConfirmationDialog>}
    </section>
  );
}
