import { useCallback, useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import { toast } from "sonner";
import { Pager } from "~/modules/periods/components/PeriodData";
import { errorText } from "~/modules/students/utils/errors";
import { formatDateTime } from "~/modules/students/utils/format";
import { Modal } from "~/shared/components/Modal";
import { useLoad } from "~/shared/useLoad";
import { Button, ErrorState, PageHeader, Skeleton, StatusDot, Surface } from "~/shared/ui/primitives";
import { deviceName, sessionService, type OpenSession } from "./sessionService";

/** The open sessions of the account, for every role. The current one is closed with «Cerrar sesión». */
export function SessionsPage() {
  const [page, setPage] = useState(1);
  /** What the dialog asks to close. */
  const [closing, setClosing] = useState<OpenSession | "others" | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, error, loading, retry } = useLoad(
    useCallback((signal: AbortSignal) => sessionService.page(page, signal), [page]),
    "No se pudieron cargar tus sesiones.",
  );
  const confirm = async () => {
    if (!closing || busy) return;
    setBusy(true);
    try {
      if (closing === "others") {
        const count = await sessionService.closeOthers();
        toast.success(count === 1 ? "Se cerró 1 sesión." : `Se cerraron ${count} sesiones.`);
      } else {
        await sessionService.revoke(closing.id);
        toast.success("Sesión cerrada.");
      }
      setClosing(null);
      setPage(1);
      retry();
    } catch (cause) {
      toast.error(errorText(cause, "No se pudo cerrar la sesión. Intenta de nuevo."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <PageHeader title="Sesiones abiertas" subtitle="Dispositivos donde tu cuenta sigue abierta. Cierra los que no reconozcas."
        actions={!!data && data.meta.total > 1 && <Button variant="danger" onClick={() => setClosing("others")}>Cerrar las demás</Button>} />
      {loading ? <Skeleton className="h-56 rounded-2xl" />
        : error ? <ErrorState message={error} onRetry={retry} />
        : data && (
          <Surface className="overflow-hidden p-0">
            <ul className="divide-y divide-line">
              {data.data.map((session) => (
                <li key={session.id} className="list-row flex-wrap">
                  <MonitorSmartphone size={20} aria-hidden className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{deviceName(session.userAgent)}</span>
                    <span className="block text-[13px] text-muted">
                      Desde el {formatDateTime(session.createdAt)}{session.ipAddress && ` · IP ${session.ipAddress}`}
                    </span>
                  </span>
                  {session.current ? <StatusDot tone="success">Esta sesión</StatusDot>
                    : <Button variant="ghost" className="text-danger" onClick={() => setClosing(session)}>Cerrar</Button>}
                </li>
              ))}
            </ul>
            <Pager meta={data.meta} onChange={setPage} />
          </Surface>
        )}
      {closing && (
        <Modal isOpen onClose={() => setClosing(null)} closeDisabled={busy}
          title={closing === "others" ? "¿Cerrar las demás sesiones?" : "¿Cerrar esta sesión?"}
          description={closing === "others"
            ? "Tu cuenta seguirá abierta solo en este dispositivo."
            : `${deviceName(closing.userAgent)}, abierta el ${formatDateTime(closing.createdAt)}. Tendrá que iniciar sesión de nuevo.`}>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setClosing(null)}>Cancelar</Button>
            <Button variant="danger" disabled={busy} onClick={confirm}>{busy ? "Cerrando…" : closing === "others" ? "Cerrar las demás" : "Cerrar sesión"}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
