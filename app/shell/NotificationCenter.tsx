import { maskUuids } from "~/shared/api/httpClient";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { Bell, CalendarClock, CheckCheck, Inbox, RefreshCw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { duration, easeOut } from "~/shared/motion";
import {
  formatDate, loadPendingClosures, loadPeriods, onDataChanged, relativeTime, upcomingDeadlines,
} from "./data";

interface Notice {
  id: string;
  group: "Solicitudes de cierre" | "Próximos vencimientos";
  title: string;
  detail: string;
  at: string;
  to: string;
}

const readKey = (userId: string) => `bdv:notifications:read:${userId}`;

/**
 * iOS-style notification center. Notices are derived from real API data (closure requests and
 * period dates); the API has no notification store, so read state lives in this browser, per user.
 */
export function useNotifications() {
  const usuario = useUsuario();
  const { nameOf } = useInstitutions(!!usuario);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [read, setRead] = useState<Set<string>>(new Set());
  const request = useRef(0);
  const canApprove = !!usuario?.permisos.includes("periodo:cierre:aprobar");

  useEffect(() => {
    setNotices([]);
    setState("loading");
  }, [usuario?.id, canApprove]);

  useEffect(() => {
    if (!usuario) return;
    try { setRead(new Set(JSON.parse(localStorage.getItem(readKey(usuario.id)) ?? "[]"))); } catch { setRead(new Set()); }
  }, [usuario]);

  const persist = useCallback((next: Set<string>) => {
    setRead(next);
    // Keep the last 300 ids so the stored list does not grow forever.
    if (usuario) {
      try { localStorage.setItem(readKey(usuario.id), JSON.stringify([...next].slice(-300))); }
      catch { /* Keep read state in memory when storage is unavailable. */ }
    }
  }, [usuario]);

  const load = useCallback(async (force = false) => {
    if (!usuario) return;
    const currentRequest = ++request.current;
    setState((current) => (current === "ready" ? "ready" : "loading"));
    try {
      const [periods, closures] = await Promise.all([
        loadPeriods(force),
        canApprove ? loadPendingClosures(force) : Promise.resolve([]),
      ]);
      if (currentRequest !== request.current) return;
      const list: Notice[] = [
        ...closures.map(({ period, config }) => ({
          id: `closure:${config.id}:${config.closureRequestedAt}`,
          group: "Solicitudes de cierre" as const,
          title: `${nameOf(config.iesId)} solicita cerrar ${period.code}`,
          detail: config.closureRequestReason ? `Motivo: ${maskUuids(config.closureRequestReason)}` : "Revisa y aprueba o rechaza la solicitud.",
          at: config.closureRequestedAt ?? config.updatedAt,
          to: `/periods?pendientes=1&id=${encodeURIComponent(period.id)}`,
        })),
        ...upcomingDeadlines(periods, 21).map((deadline) => ({
          id: `deadline:${deadline.id}:${deadline.date}`,
          group: "Próximos vencimientos" as const,
          title: deadline.label,
          detail: `${formatDate(deadline.date, { weekday: "long", day: "numeric", month: "long" })}`,
          at: deadline.date,
          to: `/periods?id=${encodeURIComponent(deadline.period.id)}`,
        })),
      ];
      setNotices(list);
      setState("ready");
    } catch {
      if (currentRequest === request.current) setState("error");
    }
  }, [usuario, canApprove, nameOf]);

  useEffect(() => {
    void load();
    return () => { request.current++; };
  }, [load]);
  useEffect(() => onDataChanged(() => { void load(true); }), [load]);

  const unread = notices.filter((notice) => !read.has(notice.id)).length;
  return {
    notices, state, read, unread, reload: () => load(true),
    markRead: (id: string) => persist(new Set(read).add(id)),
    markAllRead: () => persist(new Set([...read, ...notices.map((notice) => notice.id)])),
  };
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { notices, state, read, unread, reload, markRead, markAllRead } = useNotifications();
  const groups = useMemo(() => {
    const map = new Map<string, Notice[]>();
    for (const notice of notices) map.set(notice.group, [...(map.get(notice.group) ?? []), notice]);
    return [...map.entries()];
  }, [notices]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"}
        className="relative grid size-11 place-items-center rounded-full border-0 bg-transparent p-0 text-ink transition-colors hover:bg-primary-soft">
        <Bell size={20} aria-hidden />
        <AnimatePresence>
          {unread > 0 && (
            <motion.span key="badge" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: duration.standard, ease: easeOut }}
              className="tnum absolute top-0.5 right-0 grid min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[11px] leading-[18px] font-bold text-canvas ring-2 ring-surface">
              {unread > 9 ? "9+" : unread}
            </motion.span>
          )}
        </AnimatePresence>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="notification-panel popover-surface">
        <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
          <h2 className="text-base">Notificaciones</h2>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => void reload()} aria-label="Actualizar notificaciones"
              className="grid size-11 place-items-center rounded-full text-muted hover:bg-primary-soft hover:text-ink">
              <RefreshCw size={17} aria-hidden className={state === "loading" ? "animate-spin" : ""} />
            </button>
            <button type="button" onClick={markAllRead} disabled={!unread}
              className="flex min-h-11 items-center gap-1 whitespace-normal rounded-full px-2.5 text-xs font-semibold text-secondary disabled:text-faint">
              <CheckCheck size={17} aria-hidden /> Marcar todas
            </button>
          </div>
        </header>
        <div className="max-h-[min(70dvh,520px)] overflow-y-auto overscroll-contain px-2 pb-2">
          {state === "error" && (
            <div role="alert" className="m-2 rounded-[16px] bg-danger-soft p-3 text-[14px] text-danger">
              No se pudieron cargar las notificaciones. <button type="button" className="font-semibold underline" onClick={() => void reload()}>Reintentar</button>
            </div>
          )}
          {state === "loading" && !notices.length && (
            <div className="grid gap-2 p-2">{[0, 1, 2].map((key) => <span key={key} className="skeleton block h-16" />)}</div>
          )}
          {state === "ready" && !notices.length && (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <Inbox size={28} aria-hidden className="mb-3 text-faint" />
              <p className="font-semibold">Estás al día</p>
              <p className="mt-1 text-[14px] text-muted">No hay solicitudes de cierre ni vencimientos en las próximas tres semanas.</p>
            </div>
          )}
          {groups.map(([group, items]) => (
            <section key={group} className="mt-2">
              <h3 className="px-3 pb-1 text-[13px] font-semibold tracking-wide text-muted uppercase">{group}</h3>
              <ul className="grid gap-1">
                {items.map((notice) => {
                  const unreadItem = !read.has(notice.id);
                  return (
                    <li key={notice.id}>
                      <button type="button"
                        onClick={() => { markRead(notice.id); setOpen(false); navigate(notice.to); }}
                        className="flex w-full gap-3 rounded-[16px] p-3 text-left transition-colors hover:bg-primary-soft">
                        <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-[11px] ${notice.group === "Solicitudes de cierre" ? "bg-warning-soft text-warning" : "bg-secondary-soft text-secondary"}`}>
                          <CalendarClock size={18} aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className={`text-[15px] leading-snug ${unreadItem ? "font-bold" : "font-medium text-muted"}`}>{notice.title}</span>
                            <span className="shrink-0 text-[12px] text-faint">{relativeTime(notice.at)}</span>
                          </span>
                          <span className="mt-0.5 block text-[14px] text-muted">{notice.detail}</span>
                        </span>
                        {unreadItem && <span aria-label="Sin leer" className="mt-2 size-2 shrink-0 rounded-full bg-accent" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <p className="border-t border-line px-4 py-2.5 text-[12px] text-faint">
          El estado de lectura se guarda solo en este navegador: la API aún no almacena notificaciones.
        </p>
      </PopoverContent>
    </Popover>
  );
}
