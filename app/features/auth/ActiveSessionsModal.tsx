import { useCallback, useEffect, useState } from "react";
import { LogOut, Monitor, MonitorSmartphone, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Pager } from "~/modules/periods/components/PeriodData";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import {
  describeUserAgent,
  listSessions,
  logoutOtherSessions,
  revokeSession,
  type ActiveSession,
} from "./sessions";

interface ActiveSessionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

const SESSION_BADGE = {
  CURRENT: { label: "Sesión actual", variant: "success" },
} as const;

export function ActiveSessionsModal({ isOpen, onClose }: ActiveSessionsModalProps) {
  const submitOnce = useSingleSubmission();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ActiveSession[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmingOthers, setConfirmingOthers] = useState(false);
  const [closingOthers, setClosingOthers] = useState(false);

  const busy = revokingId !== null || closingOthers;

  const refresh = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setPage(1);
    setConfirmingOthers(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    listSessions({ page, limit: 10 }, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setItems(result.data);
        setMeta(result.meta);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(cause, "No se pudieron consultar tus sesiones abiertas."));
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [isOpen, page, attempt]);

  const hasOtherSessions = items.some((session) => !session.current) || (meta ? meta.total > 1 : false);

  async function handleRevoke(session: ActiveSession) {
    if (session.current) return;
    await submitOnce(async () => {
      setRevokingId(session.id);
      try {
        await revokeSession(session.id);
        toast.success("Sesión cerrada");
        setConfirmingOthers(false);
        const remainingOnPage = items.filter((item) => item.id !== session.id);
        setItems(remainingOnPage);
        setMeta((current) =>
          current ? { ...current, total: Math.max(0, current.total - 1) } : current,
        );
        if (remainingOnPage.length === 0 && page > 1) {
          setPage((current) => Math.max(1, current - 1));
        } else {
          refresh();
        }
      } catch (cause) {
        toast.error(errorText(cause, "No se pudo cerrar la sesión seleccionada."));
      } finally {
        setRevokingId(null);
      }
    });
  }

  async function handleLogoutOthers() {
    await submitOnce(async () => {
      setClosingOthers(true);
      try {
        const { closedCount } = await logoutOtherSessions();
        toast.success(
          closedCount === 0
            ? "No había otras sesiones activas."
            : closedCount === 1
              ? "Se cerró 1 sesión en otro dispositivo."
              : `Se cerraron ${closedCount} sesiones en otros dispositivos.`,
        );
        setConfirmingOthers(false);
        if (page !== 1) {
          setPage(1);
        } else {
          refresh();
        }
      } catch (cause) {
        toast.error(errorText(cause, "No se pudieron cerrar las demás sesiones."));
      } finally {
        setClosingOthers(false);
      }
    });
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="2xl"
      fixedHeader
      closeDisabled={busy}
      title="Sesiones abiertas"
      description="Dispositivos y navegadores donde tu cuenta mantiene acceso activo."
      footer={
        <div className="flex w-full flex-col gap-3">
          {confirmingOthers ? (
            <div className="flex flex-col gap-2 rounded-[14px] border border-line bg-surface-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium text-ink">
                ¿Cerrar todas las demás sesiones activas? Tu sesión actual seguirá abierta.
              </p>
              <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
                <Button
                  variant="secondary"
                  className="w-full sm:w-auto"
                  disabled={busy}
                  onClick={() => setConfirmingOthers(false)}
                >
                  Cancelar
                </Button>
                <Button
                  variant="danger"
                  className="w-full sm:w-auto"
                  disabled={busy}
                  onClick={() => void handleLogoutOthers()}
                >
                  <LogOut size={16} aria-hidden />
                  {closingOthers ? "Cerrando…" : "Sí, cerrar todas"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                variant="danger"
                className="w-full sm:w-auto"
                disabled={loading || !hasOtherSessions || busy}
                onClick={() => setConfirmingOthers(true)}
              >
                <LogOut size={16} aria-hidden />
                Cerrar todas las demás sesiones
              </Button>
              <Button
                variant="secondary"
                className="w-full sm:w-auto"
                disabled={busy}
                onClick={onClose}
              >
                Cerrar
              </Button>
            </div>
          )}
        </div>
      }
    >
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : loading ? (
        <div role="status" aria-label="Cargando sesiones abiertas" className="grid gap-2.5">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-[16px]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<MonitorSmartphone size={22} aria-hidden />}
          title="No hay sesiones registradas"
          description="Cuando inicies sesión en algún dispositivo aparecerá listado aquí."
        />
      ) : (
        <div className="grid gap-3">
          <ul className="grid gap-2.5">
            {items.map((session) => {
              const ua = describeUserAgent(session.userAgent);
              const DeviceIcon = ua.mobile ? Smartphone : Monitor;
              const revoking = revokingId === session.id;

              return (
                <li
                  key={session.id}
                  className="grid gap-3 rounded-[16px] border border-line bg-surface-2 p-3.5 sm:p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-surface text-secondary">
                        <DeviceIcon size={18} aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className="text-[15px] font-semibold text-ink [overflow-wrap:anywhere]"
                            title={session.userAgent ?? undefined}
                          >
                            {ua.label}
                          </p>
                          {session.current && (
                            <StatusBadge status="CURRENT" options={SESSION_BADGE} />
                          )}
                        </div>
                        <p className="tnum mt-1 text-xs text-muted [overflow-wrap:anywhere]">
                          IP: {session.ipAddress ?? "No registrada"}
                        </p>
                        <dl className="tnum mt-2 grid gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-2">
                          <div>
                            <dt className="inline font-medium">Iniciada: </dt>
                            <dd className="inline text-ink">{formatDateTime(session.createdAt)}</dd>
                          </div>
                          <div>
                            <dt className="inline font-medium">Expira: </dt>
                            <dd className="inline text-ink">{formatDateTime(session.expiresAt)}</dd>
                          </div>
                        </dl>
                      </div>
                    </div>

                    {!session.current && (
                      <div className="flex shrink-0 sm:pt-0.5">
                        <Button
                          variant="secondary"
                          className="w-full sm:w-auto"
                          disabled={busy}
                          onClick={() => void handleRevoke(session)}
                        >
                          <LogOut size={15} aria-hidden />
                          {revoking ? "Cerrando…" : "Cerrar sesión"}
                        </Button>
                      </div>
                    )}
                  </div>

                  {session.current && (
                    <p className="rounded-[10px] bg-surface px-3 py-2 text-xs text-muted">
                      Esta es tu sesión activa en este navegador. Para cerrarla usa el botón habitual de{" "}
                      <strong className="font-semibold text-ink">Cerrar sesión</strong> en el menú de tu cuenta.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {meta && <Pager meta={meta} onChange={setPage} />}
        </div>
      )}
    </Modal>
  );
}
