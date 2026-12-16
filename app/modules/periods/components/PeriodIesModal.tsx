import { useEffect, useMemo, useRef, useState } from "react";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { periodService } from "../services/periodService";
import type { AcademicPeriod, PeriodIesConfig } from "../types/period.types";
import { buildIesRows, getIesRowActions } from "../utils/iesRows";
import { formatDisplayDate } from "../utils/date";

interface PeriodIesModalProps {
  isOpen: boolean;
  onClose: () => void;
  period: AcademicPeriod | null;
  onChanged?: () => void;
}

type IesActionType = "request" | "close" | "reject";

interface IesAction {
  type: IesActionType;
  iesId: string;
}

const INPUT_CLASS =
  "w-full rounded-control border border-muted bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary";

const IES_STATUS_BADGES = {
  OPEN: { label: "Abierto", variant: "success" as const },
  CLOSED: { label: "Cerrado", variant: "neutral" as const },
};

const ACTION_TEXT: Record<IesActionType, { title: string; button: string; success: string }> = {
  request: {
    title: "Solicitar cierre del periodo para la IES",
    button: "Enviar solicitud",
    success: "Solicitud de cierre enviada correctamente.",
  },
  close: {
    title: "Aprobar el cierre del periodo para la IES",
    button: "Aprobar cierre",
    success: "Cierre aprobado para la IES.",
  },
  reject: {
    title: "Rechazar la solicitud de cierre de la IES",
    button: "Rechazar solicitud",
    success: "Solicitud de cierre rechazada.",
  },
};

export function PeriodIesModal({
  isOpen,
  onClose,
  period,
  onChanged,
}: PeriodIesModalProps) {
  const [configs, setConfigs] = useState<PeriodIesConfig[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { institutions, nameOf, error: institutionsError } = useInstitutions(isOpen);

  const [action, setAction] = useState<IesAction | null>(null);
  const [reason, setReason] = useState("");
  const [reasonInvalid, setReasonInvalid] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isActing, setIsActing] = useState(false);

  const reasonField = useRef<HTMLTextAreaElement>(null);
  const actionTrigger = useRef<HTMLElement | null>(null);
  const refreshButton = useRef<HTMLButtonElement>(null);
  const tableBody = useRef<HTMLTableSectionElement>(null);
  // The row whose action just succeeded. Its buttons can change or disappear after the reload.
  const focusRowAfterReload = useRef<string | null>(null);
  useEffect(() => {
    if (action) reasonField.current?.focus();
  }, [action]);

  const periodId = period?.id;

  useEffect(() => {
    if (!isOpen) return;
    setFeedbackMessage(null);
    setPendingOnly(false);
    setAction(null);
    setReason("");
    setReasonInvalid(false);
    setActionError(null);
  }, [isOpen, periodId]);

  useEffect(() => {
    if (!isOpen || !periodId) return;
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    periodService
      .listIesConfigs(periodId)
      .then((list) => {
        if (!cancelled) setConfigs(list);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setConfigs([]);
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar las configuraciones por IES.",
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, periodId, reloadKey]);

  const rows = useMemo(
    () => buildIesRows(institutions, configs, pendingOnly),
    [institutions, configs, pendingOnly],
  );

  useEffect(() => {
    const iesId = focusRowAfterReload.current;
    if (!iesId || isLoading) return;
    focusRowAfterReload.current = null;
    const row = Array.from(tableBody.current?.querySelectorAll<HTMLTableRowElement>("tr[data-ies-id]") ?? [])
      .find((element) => element.dataset.iesId === iesId);
    const firstAction = row?.querySelector<HTMLButtonElement>("button");
    (firstAction ?? refreshButton.current)?.focus();
  }, [isLoading, configs]);

  const startAction = (type: IesActionType, iesId: string) => {
    actionTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAction({ type, iesId });
    setReason("");
    setReasonInvalid(false);
    setActionError(null);
    setFeedbackMessage(null);
  };

  const submitAction = async () => {
    if (!period || !action) return;
    const trimmed = reason.trim();
    if (action.type === "reject" && !trimmed) {
      setReasonInvalid(true);
      setActionError("El motivo del rechazo es obligatorio.");
      return;
    }
    if (trimmed.length > 500) {
      setReasonInvalid(true);
      setActionError("El motivo no puede superar 500 caracteres.");
      return;
    }
    setIsActing(true);
    setReasonInvalid(false);
    setActionError(null);
    try {
      if (action.type === "request") {
        await periodService.requestClosure(period.id, action.iesId, trimmed || undefined);
      } else if (action.type === "close") {
        await periodService.closeForIes(period.id, action.iesId, trimmed || undefined);
      } else {
        await periodService.rejectClosure(period.id, action.iesId, trimmed);
      }
      setFeedbackMessage(ACTION_TEXT[action.type].success);
      focusRowAfterReload.current = action.iesId;
      setAction(null);
      setReason("");
      setReloadKey((key) => key + 1);
      onChanged?.();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo completar la acción. Intenta nuevamente.",
      );
    } finally {
      setIsActing(false);
    }
  };

  const loadError = errorMessage || institutionsError;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isActing) onClose();
      }}
      title={period ? `Configuración por IES — ${period.code}` : "Configuración por IES"}
      description="Ampliaciones de plazo, solicitudes de cierre y cierres por institución."
      closeDisabled={isActing}
      wide
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={pendingOnly}
              onChange={(event) => setPendingOnly(event.target.checked)}
              className="h-4 w-4 rounded border-line accent-secondary"
            />
            Solo solicitudes de cierre pendientes
          </label>
          <button
            ref={refreshButton}
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:bg-primary-soft disabled:opacity-50 motion-reduce:transition-none"
          >
            Actualizar
          </button>
        </div>

        {feedbackMessage && (
          <div role="status" className="rounded-control border border-secondary/30 bg-secondary-soft px-4 py-2.5 text-sm text-ink">
            {feedbackMessage}
          </div>
        )}

        {loadError && (
          <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-ink">
            {loadError}
          </div>
        )}

        {action && (
          <div className="space-y-3 rounded-control border border-line bg-primary-soft/30 p-4">
            <p className="text-sm font-medium text-ink">
              {ACTION_TEXT[action.type].title}:{" "}
              {nameOf(action.iesId)}
            </p>
            {actionError && (
              <div id="ies-action-error" role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-3 py-2 text-sm text-ink">
                {actionError}
              </div>
            )}
            <div>
              <label htmlFor="ies-action-reason" className="mb-1.5 block text-sm font-medium text-ink">
                Motivo {action.type === "reject" ? "" : "(opcional)"}
              </label>
              <textarea
                ref={reasonField}
                id="ies-action-reason"
                aria-required={action.type === "reject"}
                aria-invalid={reasonInvalid}
                aria-describedby={reasonInvalid ? "ies-action-error" : undefined}
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={
                  action.type === "reject"
                    ? "Explica por qué se rechaza la solicitud..."
                    : "Describe el motivo de la acción..."
                }
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAction(null);
                  actionTrigger.current?.focus();
                }}
                disabled={isActing}
                className="rounded-control border border-line px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:bg-primary-soft disabled:opacity-50 motion-reduce:transition-none"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={submitAction}
                disabled={isActing}
                className="rounded-control bg-primary px-3 py-1.5 text-xs font-medium text-on-primary transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-50 motion-reduce:transition-none"
              >
                {isActing ? "Guardando..." : ACTION_TEXT[action.type].button}
              </button>
            </div>
          </div>
        )}

        {isLoading && (
          <p role="status" className="text-sm text-muted">
            Cargando configuraciones por IES...
          </p>
        )}

        {rows.length === 0 ? (
          <div role="status" className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
            {pendingOnly
              ? "No hay solicitudes de cierre pendientes para este periodo."
              : "No hay instituciones registradas."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-panel border border-line bg-surface">
            <table
              aria-busy={isLoading}
              className={`w-full min-w-[720px] border-collapse text-left text-sm transition-opacity duration-150 ease-out motion-reduce:transition-none ${isLoading ? "opacity-60" : ""}`}
            >
              <thead>
                <tr className="border-b border-line bg-primary-soft/50 text-xs font-semibold uppercase tracking-wider text-muted">
                  <th scope="col" className="px-4 py-3">Institución (IES)</th>
                  <th scope="col" className="px-4 py-3">Plazo ampliado</th>
                  <th scope="col" className="px-4 py-3">Cierre</th>
                  <th scope="col" className="px-4 py-3">Solicitud de cierre</th>
                  <th scope="col" className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody ref={tableBody} className="divide-y divide-line">
                {rows.map(({ iesId, name, config }) => {
                  const actions = getIesRowActions(period, config);
                  const hasPending = Boolean(config?.closureRequestedAt) && !config?.closed;

                  return (
                    <tr key={iesId} data-ies-id={iesId} className="align-top">
                      <td className="px-4 py-3 font-medium text-ink">
                        {name}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {config?.extendedDeadline ? (
                          <div>
                            <div className="text-ink">
                              {formatDisplayDate(config.extendedDeadline)}
                            </div>
                            {config.extensionReason && (
                              <div className="mt-0.5 text-xs text-muted">
                                {config.extensionReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 [&>span.rounded-full]:text-ink">
                        {config ? (
                          <>
                            <StatusBadge
                              status={config.closed ? "CLOSED" : "OPEN"}
                              options={IES_STATUS_BADGES}
                            />
                            {config.closed && config.closedAt && (
                              <div className="mt-1 text-xs text-muted">
                                {formatDisplayDate(config.closedAt)}
                              </div>
                            )}
                            {config.closed && config.closingReason && (
                              <div className="mt-0.5 text-xs text-muted">
                                {config.closingReason}
                              </div>
                            )}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {config?.closureRequestedAt ? (
                          <div>
                            <div className="text-ink">
                              Pendiente · {formatDisplayDate(config.closureRequestedAt)}
                            </div>
                            {config.closureRequestReason && (
                              <div className="mt-0.5 text-xs text-muted">
                                {config.closureRequestReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {actions.canRequest && (
                            <button
                              type="button"
                              onClick={() => startAction("request", iesId)}
                              className="rounded-control border border-line px-2.5 py-1.5 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:bg-primary-soft motion-reduce:transition-none"
                            >
                              Solicitar cierre
                            </button>
                          )}
                          {actions.canApprove && (
                            <button
                              type="button"
                              onClick={() => startAction("close", iesId)}
                              className="rounded-control bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary transition-opacity duration-150 ease-out hover:opacity-90 motion-reduce:transition-none"
                            >
                              Aprobar cierre
                            </button>
                          )}
                          {actions.canReject && (
                            <button
                              type="button"
                              onClick={() => startAction("reject", iesId)}
                              className="rounded-control border border-risk-high/40 px-2.5 py-1.5 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:bg-risk-high/10 motion-reduce:transition-none"
                            >
                              Rechazar
                            </button>
                          )}
                          {!actions.canRequest && !actions.canApprove && !actions.canReject && (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}
