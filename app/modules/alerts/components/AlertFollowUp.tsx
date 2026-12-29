import { useRemembered } from "~/shared/useRemembered";
import { forgetDraft } from "~/shared/draftMemory";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  Check,
  CheckCircle2,
  Clock,
  History,
  PencilLine,
  Plus,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { esSupervisor, puedeNavegar, tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { RISK_LABELS } from "~/modules/students/constants/risk";
import { errorText } from "~/modules/students/utils/errors";
import { formatCalendarDate, formatDateTime } from "~/modules/students/utils/format";
import { userService } from "~/modules/users/services/userService";
import { StatusBadge, type StatusBadgeMap } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { notifyDataChanged } from "~/shell/data";
import {
  ACTION_STATUS_BADGES,
  ALERT_STATUS_BADGES,
  MAX_ACTION_DESCRIPTION_LENGTH,
  MAX_CLOSE_REASON_LENGTH,
  OVERDUE_BADGES,
  closeAlertPayloadSchema,
  createAlertActionPayloadSchema,
  updateAlertActionPayloadSchema,
  type AlertActionItem,
  type AlertHistoryItem,
  type AlertItem,
} from "../schemas/alertSchemas";
import { alertService } from "../services/alertService";
import { alertText } from "../utils/alertText";

interface AssigneeOption {
  id: string;
  name: string;
  roleLabel: string;
}

interface ActionDraft {
  mode: "create" | "edit";
  actionId?: string;
  description: string;
  assigneeId: string;
  dueDate: string;
}

const HISTORY_LEVEL_BADGES: StatusBadgeMap<string> = {
  MINIMAL: { label: RISK_LABELS.minimal, variant: "success" },
  LOW: { label: RISK_LABELS.low, variant: "neutral" },
  MODERATE: { label: RISK_LABELS.moderate, variant: "warning" },
  HIGH: { label: RISK_LABELS.high, variant: "danger" },
  NO_DATA: { label: RISK_LABELS.none, variant: "neutral" },
};

/**
 * Status, actions and history of an alert. Everyone who may consult students reads it; only who manages them, and never
 * the Supervisor, gets the buttons. The backend enforces both and the institution of the operator.
 */
export function AlertFollowUp({
  initialAlert,
  busy,
  setBusy,
  onChanged,
}: {
  initialAlert: AlertItem;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onChanged?: (updatedAlert?: AlertItem) => void;
}) {
  const usuario = useUsuario();
  const submitOnce = useSingleSubmission();
  const closeReasonId = useId();
  const actionDescId = useId();
  const actionAssigneeId = useId();
  const actionDueDateId = useId();

  // Supervisors inspect history and actions strictly read-only.
  const canManage = tienePermiso(usuario, "estudiantes:gestionar") && !esSupervisor(usuario);
  const canListUsers = tienePermiso(usuario, "usuarios:gestionar");
  const canOpenStudent = puedeNavegar(usuario, "/beneficiarios");

  const [alert, setAlert] = useState<AlertItem>(initialAlert);
  const [actions, setActions] = useState<AlertActionItem[] | null>(null);
  const [history, setHistory] = useState<AlertHistoryItem[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const [assignees, setAssignees] = useState<AssigneeOption[]>([]);
  const closeKey = `alert-close:${alert.id}`;
  const [closingOpen, setClosingOpen] = useRemembered(`${closeKey}/open`, false);
  const [closeReason, setCloseReason] = useRemembered(`${closeKey}/reason`, "");
  const [closeError, setCloseError] = useState<string | null>(null);

  const [actionDraft, setActionDraft] = useRemembered<ActionDraft | null>(`alert-action:${alert.id}`, null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setAlert(initialAlert);
    setCloseError(null);
    setActionError(null);
  }, [initialAlert]);

  const reloadDetail = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    Promise.all([
      alertService.listAlertActions(alert.id, { page: 1, limit: 50 }, controller.signal),
      alertService.getAlertHistory(alert.id, { page: 1, limit: 50 }, controller.signal),
    ]).then(
      ([actionsRes, historyRes]) => {
        if (controller.signal.aborted) return;
        setActions(actionsRes.data);
        setHistory(historyRes.data);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(errorText(cause, "No se pudo cargar el detalle de la alerta."));
      },
    );
    return () => controller.abort();
  }, [alert.id, attempt]);

  // Only ADMIN queries GET /users; IES_OPERATOR stays self-assignable without triggering 403.
  useEffect(() => {
    if (!canManage) {
      setAssignees([]);
      return;
    }
    if (!canListUsers) {
      setAssignees(
        usuario
          ? [{ id: usuario.id, name: `${usuario.nombre} (Yo)`, roleLabel: "Operador IES" }]
          : [],
      );
      return;
    }

    const controller = new AbortController();
    Promise.allSettled([
      userService.list({ role: "ADMIN", status: "ACTIVE", limit: 100 }, controller.signal),
      userService.list(
        { role: "IES_OPERATOR", status: "ACTIVE", iesId: alert.iesId, limit: 100 },
        controller.signal,
      ),
    ]).then(([adminsRes, opsRes]) => {
      if (controller.signal.aborted) return;
      const merged = new Map<string, AssigneeOption>();
      if (adminsRes.status === "fulfilled") {
        for (const u of adminsRes.value.data) {
          merged.set(u.id, { id: u.id, name: u.name, roleLabel: "Administrador" });
        }
      }
      if (opsRes.status === "fulfilled") {
        for (const u of opsRes.value.data) {
          merged.set(u.id, { id: u.id, name: u.name, roleLabel: "Operador IES" });
        }
      }
      if (usuario && !merged.has(usuario.id)) {
        merged.set(usuario.id, {
          id: usuario.id,
          name: `${usuario.nombre} (Yo)`,
          roleLabel: "Administrador",
        });
      }
      setAssignees(
        Array.from(merged.values()).sort((a, b) => a.name.localeCompare(b.name, "es")),
      );
    });
    return () => controller.abort();
  }, [canManage, canListUsers, alert.iesId, usuario]);

  const assigneeLabelOf = (assigneeId: string | null): string => {
    if (!assigneeId) return "Sin asignar";
    if (usuario && assigneeId === usuario.id) return usuario.nombre;
    return assignees.find((item) => item.id === assigneeId)?.name ?? "Responsable asignado";
  };

  async function handleCloseAlert(event: FormEvent) {
    event.preventDefault();
    const parsed = closeAlertPayloadSchema.safeParse({ reason: closeReason });
    if (!parsed.success) {
      setCloseError(parsed.error.issues[0]?.message ?? "Escribe el motivo de cierre.");
      return;
    }

    await submitOnce(async () => {
      setBusy(true);
      setCloseError(null);
      try {
        const updated = await alertService.closeAlert(alert.id, parsed.data);
        setAlert(updated);
        forgetDraft(closeKey);
        notifyDataChanged();
        reloadDetail();
        onChanged?.(updated);
        toast.success("Alerta cerrada correctamente.");
      } catch (cause) {
        const msg = errorText(cause, "No se pudo cerrar la alerta.");
        setCloseError(msg);
        toast.error(msg);
      } finally {
        setBusy(false);
      }
    });
  }

  async function handleSaveAction(event: FormEvent) {
    event.preventDefault();
    if (!actionDraft) return;

    if (actionDraft.mode === "create") {
      const parsed = createAlertActionPayloadSchema.safeParse({
        description: actionDraft.description,
        assigneeId: actionDraft.assigneeId.trim() || undefined,
        dueDate: actionDraft.dueDate.trim() || undefined,
      });
      if (!parsed.success) {
        setActionError(parsed.error.issues[0]?.message ?? "Revisa los datos de la acción.");
        return;
      }

      await submitOnce(async () => {
        setBusy(true);
        setActionError(null);
        try {
          await alertService.createAlertAction(alert.id, parsed.data);
          setActionDraft(null);
          notifyDataChanged();
          reloadDetail();
          onChanged?.();
          toast.success("Acción de seguimiento creada.");
        } catch (cause) {
          const msg = errorText(cause, "No se pudo crear la acción de seguimiento.");
          setActionError(msg);
          toast.error(msg);
        } finally {
          setBusy(false);
        }
      });
      return;
    }

    if (!actionDraft.actionId) return;
    const parsed = updateAlertActionPayloadSchema.safeParse({
      description: actionDraft.description,
      assigneeId: actionDraft.assigneeId.trim() || null,
      dueDate: actionDraft.dueDate.trim() || null,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? "Revisa los datos de la acción.");
      return;
    }

    const targetId = actionDraft.actionId;
    await submitOnce(async () => {
      setBusy(true);
      setActionError(null);
      try {
        await alertService.updateAlertAction(alert.id, targetId, parsed.data);
        setActionDraft(null);
        notifyDataChanged();
        reloadDetail();
        onChanged?.();
        toast.success("Acción actualizada.");
      } catch (cause) {
        const msg = errorText(cause, "No se pudo actualizar la acción.");
        setActionError(msg);
        toast.error(msg);
      } finally {
        setBusy(false);
      }
    });
  }

  async function handleToggleActionStatus(action: AlertActionItem) {
    const nextStatus = action.status === "OPEN" ? "CLOSED" : "OPEN";
    await submitOnce(async () => {
      setBusy(true);
      try {
        await alertService.updateAlertAction(alert.id, action.id, { status: nextStatus });
        notifyDataChanged();
        reloadDetail();
        onChanged?.();
        toast.success(nextStatus === "CLOSED" ? "Acción completada." : "Acción reabierta.");
      } catch (cause) {
        toast.error(errorText(cause, "No se pudo cambiar el estado de la acción."));
      } finally {
        setBusy(false);
      }
    });
  }

  return (
    <div className="grid gap-5">
      <section className="grid gap-3 rounded-[16px] border border-line bg-surface-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={alert.status} options={ALERT_STATUS_BADGES} />
          <span className="tnum text-xs text-muted">
            Abierta el {formatDateTime(alert.createdAt)}
          </span>
        </div>
        <p className="text-sm font-medium text-ink [overflow-wrap:anywhere]">{alertText(alert.reason)}</p>
        {alert.status === "CLOSED" && alert.closingReason && (
          <div className="rounded-[12px] border border-line bg-surface px-3 py-2.5 text-xs">
            <p className="font-semibold text-ink">
              Cerrada {alert.closedAt ? `el ${formatDateTime(alert.closedAt)}` : ""}
            </p>
            <p className="mt-0.5 whitespace-pre-line text-muted [overflow-wrap:anywhere]">
              Motivo: {alertText(alert.closingReason)}
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {canOpenStudent && (
            <Link
              to={`/beneficiarios?ver=${encodeURIComponent(alert.beneficiaryId)}`}
              className="text-xs font-semibold text-secondary hover:underline"
            >
              Ver ficha del estudiante →
            </Link>
          )}
          {canManage && alert.status === "OPEN" && !closingOpen && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                setClosingOpen(true);
                setCloseError(null);
              }}
            >
              <ShieldAlert size={15} aria-hidden />
              Cerrar alerta
            </Button>
          )}
        </div>

        {canManage && alert.status === "OPEN" && closingOpen && (
          <form
            noValidate
            onSubmit={handleCloseAlert}
            className="grid gap-2.5 border-t border-line pt-3"
          >
            <label htmlFor={closeReasonId} className="field-label mb-0">
              Motivo de cierre <span aria-hidden className="text-danger">*</span>
            </label>
            <textarea
              id={closeReasonId}
              rows={3}
              maxLength={MAX_CLOSE_REASON_LENGTH}
              disabled={busy}
              required
              value={closeReason}
              onChange={(event) => {
                setCloseReason(event.target.value);
                setCloseError(null);
              }}
              placeholder="Documenta la acción o resultado que resuelve esta alerta"
              className="input resize-y py-2"
            />
            {closeError && (
              <p role="alert" className="field-error mt-0">
                {closeError}
              </p>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  forgetDraft(closeKey);
                  setCloseError(null);
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="danger" disabled={busy}>
                <Check size={15} aria-hidden />
                {busy ? "Cerrando…" : "Confirmar cierre"}
              </Button>
            </div>
          </form>
        )}
      </section>

      {loadError ? (
        <ErrorState message={loadError} onRetry={reloadDetail} />
      ) : (
        <>
          <section aria-label="Acciones de seguimiento" className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-[17px] font-bold text-ink">
                Acciones de seguimiento
              </h3>
              {canManage && alert.status === "OPEN" && !actionDraft && (
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => {
                    setActionError(null);
                    setActionDraft({
                      mode: "create",
                      description: "",
                      assigneeId: "",
                      dueDate: "",
                    });
                  }}
                >
                  <Plus size={15} aria-hidden />
                  Nueva acción
                </Button>
              )}
            </div>

            {canManage && actionDraft && (
              <form
                noValidate
                onSubmit={handleSaveAction}
                className="grid gap-3 rounded-[16px] border border-line bg-surface-2 p-4"
              >
                <p className="text-sm font-bold text-ink">
                  {actionDraft.mode === "create"
                    ? "Registrar nueva acción"
                    : "Editar acción de seguimiento"}
                </p>
                <div className="grid gap-1.5">
                  <label htmlFor={actionDescId} className="field-label mb-0">
                    Descripción <span aria-hidden className="text-danger">*</span>
                  </label>
                  <textarea
                    id={actionDescId}
                    rows={3}
                    maxLength={MAX_ACTION_DESCRIPTION_LENGTH}
                    disabled={busy}
                    required
                    value={actionDraft.description}
                    onChange={(event) => {
                      setActionDraft((prev) =>
                        prev ? { ...prev, description: event.target.value } : prev,
                      );
                      setActionError(null);
                    }}
                    placeholder="Describe el compromiso, citación o plan de acompañamiento"
                    className="input resize-y py-2"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label htmlFor={actionAssigneeId} className="field-label mb-0">
                      Responsable (opcional)
                    </label>
                    <select
                      id={actionAssigneeId}
                      className="input"
                      disabled={busy}
                      value={actionDraft.assigneeId}
                      onChange={(event) =>
                        setActionDraft((prev) =>
                          prev ? { ...prev, assigneeId: event.target.value } : prev,
                        )
                      }
                    >
                      <option value="">Sin asignar</option>
                      {assignees.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name} · {option.roleLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor={actionDueDateId} className="field-label mb-0">
                      Fecha límite (opcional)
                    </label>
                    <input
                      id={actionDueDateId}
                      type="date"
                      className="input"
                      disabled={busy}
                      value={actionDraft.dueDate}
                      onChange={(event) =>
                        setActionDraft((prev) =>
                          prev ? { ...prev, dueDate: event.target.value } : prev,
                        )
                      }
                    />
                  </div>
                </div>

                {actionError && (
                  <p role="alert" className="field-error mt-0">
                    {actionError}
                  </p>
                )}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setActionDraft(null);
                      setActionError(null);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" variant="primary" disabled={busy}>
                    <Check size={15} aria-hidden />
                    {busy
                      ? "Guardando…"
                      : actionDraft.mode === "create"
                        ? "Guardar acción"
                        : "Guardar cambios"}
                  </Button>
                </div>
              </form>
            )}

            {!actions ? (
              <div className="grid gap-2">
                <Skeleton className="h-20 w-full rounded-[14px]" />
              </div>
            ) : actions.length === 0 ? (
              <div className="rounded-[14px] border border-line bg-surface-2">
                <EmptyState
                  icon={<Clock size={20} aria-hidden />}
                  title="Sin acciones registradas"
                  description="Todavía no hay acciones de seguimiento asignadas a esta alerta."
                />
              </div>
            ) : (
              <ul className="grid gap-2.5">
                {actions.map((action) => (
                  <li
                    key={action.id}
                    className="grid gap-2.5 rounded-[14px] border border-line bg-surface-2 p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={action.status} options={ACTION_STATUS_BADGES} />
                        {action.overdue && action.status === "OPEN" && (
                          <StatusBadge status="OVERDUE" options={OVERDUE_BADGES} />
                        )}
                      </div>
                      {action.dueDate && (
                        <span className="tnum text-xs text-muted">
                          Límite: {formatCalendarDate(action.dueDate)}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-medium whitespace-pre-line text-ink [overflow-wrap:anywhere]">
                      {alertText(action.description)}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span>Responsable: {assigneeLabelOf(action.assigneeId)}</span>
                      {action.completedAt && (
                        <span className="tnum">
                          Completada: {formatDateTime(action.completedAt)}
                        </span>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => {
                            setActionError(null);
                            setActionDraft({
                              mode: "edit",
                              actionId: action.id,
                              description: action.description,
                              assigneeId: action.assigneeId ?? "",
                              dueDate: action.dueDate ?? "",
                            });
                          }}
                        >
                          <PencilLine size={14} aria-hidden />
                          Editar
                        </Button>
                        <Button
                          variant={action.status === "OPEN" ? "primary" : "secondary"}
                          disabled={busy}
                          onClick={() => void handleToggleActionStatus(action)}
                        >
                          {action.status === "OPEN" ? (
                            <>
                              <CheckCircle2 size={14} aria-hidden />
                              Completar
                            </>
                          ) : (
                            <>
                              <RotateCcw size={14} aria-hidden />
                              Reabrir
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Historial de la alerta" className="grid gap-3 border-t border-line pt-4">
            <h3 className="font-display text-[17px] font-bold text-ink">
              Historial de cambios
            </h3>
            {!history ? (
              <div className="grid gap-2">
                <Skeleton className="h-16 w-full rounded-[14px]" />
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-[14px] border border-line bg-surface-2">
                <EmptyState
                  icon={<History size={20} aria-hidden />}
                  title="Sin eventos en el historial"
                  description="No hay cambios de riesgo o estado adicionales registrados para esta alerta."
                />
              </div>
            ) : (
              <ol className="grid gap-2">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="grid gap-1.5 rounded-[14px] border border-line bg-surface-2 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {entry.level ? (
                        <StatusBadge status={entry.level} options={HISTORY_LEVEL_BADGES} />
                      ) : (
                        <span className="text-xs font-semibold text-muted">Evento</span>
                      )}
                      <span className="tnum text-xs text-muted">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-ink [overflow-wrap:anywhere]">{alertText(entry.reason)}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
}
