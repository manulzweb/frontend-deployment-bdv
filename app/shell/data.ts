import { displayWindowName } from "~/modules/periods/utils/date";
import { periodService } from "~/modules/periods/services/periodService";
import type { AcademicPeriod, PeriodIesConfig } from "~/modules/periods/types/period.types";
import { onSesionCambia } from "~/features/auth/auth";

/**
 * Small cache shared by the dashboard, the notification center and the command palette, so the
 * same data is requested once per minute instead of once per component (the API rate-limits bursts).
 */
const TTL_MS = 60_000;
type Entry<T> = { at: number; value?: T; pending?: Promise<T> };
const store = new Map<string, Entry<unknown>>();

export function cached<T>(key: string, load: () => Promise<T>, force = false): Promise<T> {
  const entry = store.get(key) as Entry<T> | undefined;
  if (!force && entry?.value !== undefined && Date.now() - entry.at < TTL_MS) return Promise.resolve(entry.value);
  if (entry?.pending) return entry.pending;
  const pending: Promise<T> = load().then(
    (value) => {
      if (store.get(key)?.pending === pending) store.set(key, { at: Date.now(), value });
      return value;
    },
    (error) => {
      if (store.get(key)?.pending === pending) store.delete(key);
      throw error;
    },
  );
  store.set(key, { at: entry?.at ?? 0, value: entry?.value, pending });
  return pending;
}

const listeners = new Set<() => void>();
let generation = 0;
function invalidateCache() {
  generation++;
  store.clear();
}
/** Any screen that writes data calls this so indicators and notifications refresh. */
export function notifyDataChanged() {
  invalidateCache();
  listeners.forEach((listener) => listener());
}
export function onDataChanged(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
if (typeof window !== "undefined") onSesionCambia((usuario) => { if (!usuario) invalidateCache(); });

export const loadPeriods = (force = false) =>
  cached<AcademicPeriod[]>("periods", () => periodService.getAll(), force)
    .then((list) => [...list].sort((a, b) => b.startDate.localeCompare(a.startDate)));

/** The period people work in: the open one, else the next scheduled, else the latest. */
export function currentPeriod(periods: AcademicPeriod[]): AcademicPeriod | null {
  const open = periods.find((period) => period.status === "OPEN");
  if (open) return open;
  const scheduled = periods.filter((period) => period.status === "SCHEDULED").sort((a, b) => a.startDate.localeCompare(b.startDate));
  return scheduled[0] ?? periods[0] ?? null;
}

export interface PendingClosure { period: AcademicPeriod; config: PeriodIesConfig }

/** Closure requests waiting for approval, in every period that is not closed. */
export async function loadPendingClosures(force = false): Promise<PendingClosure[]> {
  const started = generation;
  const periods = (await loadPeriods(force)).filter((period) => period.status !== "CLOSED");
  const closures: PendingClosure[] = [];
  // Each period may require several pages. Avoid starting all requests at once.
  const batchSize = 2;
  for (let i = 0; i < periods.length; i += batchSize) {
    if (started !== generation) throw new DOMException("Consulta invalidada", "AbortError");
    const batch = await Promise.all(periods.slice(i, i + batchSize).map(async (period) => {
      const configs = await cached(`closures:${period.id}`, () =>
        periodService.listIesConfigs(period.id, { pendingClosure: true }), force);
      return configs.filter((config) => !config.closed && config.closureRequestedAt).map((config) => ({ period, config }));
    }));
    closures.push(...batch.flat());
  }
  return closures.sort((a, b) => (b.config.closureRequestedAt ?? "").localeCompare(a.config.closureRequestedAt ?? ""));
}

export interface Deadline { id: string; label: string; date: string; period: AcademicPeriod; kind: "grades" | "cutoff" | "selfReport" | "start" | "end" }

/** Real dates of the periods that are open or scheduled, from today on (Bogotá). */
export function upcomingDeadlines(periods: AcademicPeriod[], withinDays = 45): Deadline[] {
  const now = Date.now();
  const limit = now + withinDays * 86_400_000;
  const items: Deadline[] = [];
  for (const period of periods) {
    if (period.status === "CLOSED") continue;
    if (period.status === "SCHEDULED") items.push({ id: `${period.id}:start`, kind: "start", label: `Inicio del periodo ${period.code}`, date: period.startDate, period });
    items.push({ id: `${period.id}:grades`, kind: "grades", label: `Cierre de notas · ${period.code}`, date: period.gradeDeadline, period });
    period.gradeCutoffWindows.forEach((window, index) => items.push({
      id: `${period.id}:cutoff:${index}`, kind: "cutoff", period, date: window.endDate,
      label: `${window.name || `Corte ${window.cutoffOrder ?? index + 1}`} · fin de registro · ${period.code}`,
    }));
    period.selfReportWindows.forEach((window, index) => items.push({
      id: `${period.id}:self:${index}`, kind: "selfReport", period, date: window.endDate,
      label: `${window.name ? displayWindowName(window.name) : "Autorreporte"} · cierre · ${period.code}`,
    }));
    items.push({ id: `${period.id}:end`, kind: "end", label: `Fin del periodo ${period.code}`, date: period.endDate, period });
  }
  return items
    .filter((item) => { const time = Date.parse(item.date); return time >= now - 86_400_000 && time <= limit; })
    .sort((a, b) => a.date.localeCompare(b.date));
}

const relative = new Intl.RelativeTimeFormat("es-CO", { numeric: "auto" });
export function relativeTime(iso: string): string {
  const diff = Date.parse(iso) - Date.now();
  const abs = Math.abs(diff);
  if (abs < 3_600_000) return relative.format(Math.round(diff / 60_000), "minute");
  if (abs < 86_400_000) return relative.format(Math.round(diff / 3_600_000), "hour");
  if (abs < 30 * 86_400_000) return relative.format(Math.round(diff / 86_400_000), "day");
  return relative.format(Math.round(diff / (30 * 86_400_000)), "month");
}

export const formatDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", ...opts }).format(new Date(iso));
