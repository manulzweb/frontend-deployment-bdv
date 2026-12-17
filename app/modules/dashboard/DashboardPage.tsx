import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import {
  CalendarClock, ChevronRight, FileSpreadsheet, Inbox, Plus, SlidersHorizontal, UserPlus,
} from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { maskUuids } from "~/shared/api/httpClient";
import { loadInstitutions, useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { duration, easeOut, stagger } from "~/shared/motion";
import { ChartCard, EmptyState, ErrorState, MetricCard, Skeleton } from "~/shared/ui/primitives";
import {
  currentPeriod, formatDate, loadPendingClosures, loadPeriods, onDataChanged, relativeTime, upcomingDeadlines,
  type Deadline, type PendingClosure,
} from "~/shell/data";
import { useScopeLabel } from "~/shell/AccountMenu";
import { DistributionDoughnut, ProgramsByIesBars } from "./charts";
import {
  BENEFICIARY_STATUSES, distributionByIes, loadProgramStats, loadPrograms, loadStatusCounts,
  type IesDistribution, type StatusCounts,
} from "./dashboardService";
import type { ProgramStats } from "./programStatsService";

const nf = new Intl.NumberFormat("es-CO");
const PERIOD_STATUS = { OPEN: "Abierto", SCHEDULED: "Programado", CLOSED: "Cerrado" } as const;

type Async<T> = { data?: T; error?: string; loading: boolean };
const message = (cause: unknown) => (cause instanceof Error ? cause.message : "No se pudo cargar la información.");

/** Loads one block independently: a failing block shows its own retry, the rest still render. */
function useBlock<T>(load: (force: boolean) => Promise<T>, enabled = true) {
  const [state, setState] = useState<Async<T>>({ loading: enabled });
  const run = useCallback((force = false) => {
    if (!enabled) return () => undefined;
    let active = true;
    setState((current) => ({ ...current, loading: true, error: undefined }));
    load(force).then(
      (data) => { if (active) setState({ data, loading: false }); },
      (cause) => { if (active) setState({ error: message(cause), loading: false }); },
    );
    return () => { active = false; };
  }, [load, enabled]);
  useEffect(() => run(), [run]);
  useEffect(() => onDataChanged(() => { run(true); }), [run]);
  return { ...state, retry: () => run(true) };
}

function greeting(name: string) {
  const hour = Number(new Intl.DateTimeFormat("es-CO", { hour: "numeric", hourCycle: "h23", timeZone: "America/Bogota" }).format(new Date()));
  const salute = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  return `${salute}, ${name.split(/\s+/)[0]}`;
}

function Reveal({ index, children, className }: { index: number; children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.medium, ease: easeOut, ...stagger(index) }}>
      {children}
    </motion.div>
  );
}

/** Wallet-style pass for the academic period people work in, with real dates only. */
function PeriodPass({ period, deadlines }: { period: AcademicPeriod; deadlines: Deadline[] }) {
  const start = Date.parse(period.startDate);
  const end = Date.parse(period.endDate);
  const progress = Math.min(1, Math.max(0, (Date.now() - start) / Math.max(1, end - start)));
  const next = deadlines.find((deadline) => deadline.period.id === period.id && Date.parse(deadline.date) >= Date.now());
  return (
    <Link to={`/periods?id=${encodeURIComponent(period.id)}`}
      className="press group relative block overflow-hidden rounded-[24px] bg-primary p-5 text-on-primary shadow-[0_12px_32px_rgb(20_35_52/.18)] sm:p-6">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,var(--color-brand-green)_0_33%,var(--color-brand-yellow)_33%_66%,var(--color-brand-green)_66%)] opacity-90" />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-semibold text-on-primary/75">Periodo académico</p>
          <p className="tnum mt-1 text-[32px] leading-none font-bold">{period.code}</p>
        </div>
        <span className="rounded-full bg-on-primary/12 px-3 py-1 text-[13px] font-semibold">{PERIOD_STATUS[period.status]}</span>
      </div>
      <div className="mt-6">
        <div className="flex justify-between text-[13px] text-on-primary/75">
          <span>{formatDate(period.startDate, { day: "numeric", month: "short", year: "numeric" })}</span>
          <span>{formatDate(period.endDate, { day: "numeric", month: "short", year: "numeric" })}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-on-primary/15">
          <motion.div className="h-full origin-left rounded-full bg-accent" initial={{ scaleX: 0 }} animate={{ scaleX: progress }}
            transition={{ duration: 0.7, ease: easeOut, delay: 0.1 }} />
        </div>
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-on-primary/75">Próximo hito</p>
          <p className="truncate text-[16px] font-semibold">{next ? next.label.replace(` · ${period.code}`, "") : "Sin fechas próximas"}</p>
        </div>
        {next && <p className="shrink-0 text-right text-[15px] font-semibold text-brand-yellow dark:text-on-primary">{relativeTime(next.date)}</p>}
      </div>
    </Link>
  );
}

function ListRowLink({ to, icon, title, detail, trailing }: { to: string; icon: ReactNode; title: string; detail: string; trailing?: string }) {
  return (
    <Link to={to} className="list-row press">
      <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-primary-soft text-ink">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        <span className="block truncate text-[14px] text-muted">{detail}</span>
      </span>
      {trailing && <span className="shrink-0 text-[13px] text-faint">{trailing}</span>}
      <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
    </Link>
  );
}

export function DashboardPage() {
  const usuario = useUsuario();
  const navigate = useNavigate();
  const scope = useScopeLabel();
  const { nameOf } = useInstitutions();
  const iesId = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : undefined;
  const can = (permission: string) => !!usuario?.permisos.some((value) => value === permission);
  const canApprove = can("periodo:cierre:aprobar");

  const periods = useBlock(useCallback((force: boolean) => loadPeriods(force), []));
  const counts = useBlock<StatusCounts>(useCallback((force: boolean) => loadStatusCounts(iesId, force), [iesId]));
  const stats = useBlock<ProgramStats>(useCallback((force: boolean) => loadProgramStats(force), []));
  const programs = useBlock<IesDistribution[]>(useCallback((force: boolean) => loadPrograms(force).then(distributionByIes), []));
  const institutions = useBlock(loadInstitutions, !iesId);
  const closures = useBlock<PendingClosure[]>(useCallback((force: boolean) => loadPendingClosures(force), []), canApprove);

  const period = periods.data ? currentPeriod(periods.data) : null;
  const deadlines = periods.data ? upcomingDeadlines(periods.data, 45) : [];
  const today = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" }).format(new Date());

  const quickActions = [
    can("estudiantes:gestionar") && { to: "/beneficiarios", icon: <UserPlus size={18} aria-hidden />, title: "Registrar beneficiario", detail: "Alta individual con validación inmediata" },
    can("estudiantes:gestionar") && { to: "/beneficiarios/cargar-excel", icon: <FileSpreadsheet size={18} aria-hidden />, title: "Cargar desde Excel", detail: "Valida antes de importar" },
    can("modelo:configurar") && { to: "/modelos?nuevo=1", icon: <SlidersHorizontal size={18} aria-hidden />, title: "Crear modelo de calificación", detail: "Desde una plantilla o desde cero" },
    can("periodo:cierre:solicitar") && !canApprove && period && { to: `/periods?id=${encodeURIComponent(period.id)}`, icon: <CalendarClock size={18} aria-hidden />, title: "Solicitar cierre del periodo", detail: `Periodo ${period.code}` },
  ].filter((action) => !!action);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-6">
      <header className="pt-2">
        <p className="text-[14px] font-semibold text-muted first-letter:uppercase">{today}</p>
        <h1 className="mt-1 text-[30px] leading-tight sm:text-[34px]">{usuario ? greeting(usuario.nombre) : "Inicio"}</h1>
        <p className="mt-1 text-[15px] text-muted">{scope}{period ? ` · Periodo ${period.code}` : ""}</p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
        <Reveal index={0}>
          {periods.loading && !periods.data ? <Skeleton className="h-[214px] rounded-[24px]" /> :
            periods.error ? <ErrorState message={periods.error} onRetry={periods.retry} /> :
              period ? <PeriodPass period={period} deadlines={deadlines} /> : (
                <div className="surface h-full"><EmptyState icon={<CalendarClock size={24} />} title="Sin periodos académicos"
                  description="Aún no hay periodos disponibles para registrar notas."
                  action={usuario?.alcance.tipo === "GLOBAL" && can("ies:configurar") &&
                    <Link to="/periods" className="btn btn-primary"><Plus size={18} aria-hidden />Crear periodo</Link>} /></div>
              )}
        </Reveal>
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {[
            { label: "Beneficiarios", value: counts.data?.total, loading: counts.loading, to: "/estudiantes", detail: "en tu alcance" },
            { label: "Activos", value: counts.data?.byStatus.ACTIVE, loading: counts.loading, to: "/estudiantes?status=ACTIVE", tone: "accent" as const,
              detail: counts.data?.total ? `${Math.round((counts.data.byStatus.ACTIVE / counts.data.total) * 100)} % del total` : undefined },
            iesId
              ? { label: "Programas inactivos", value: stats.data?.inactive, loading: stats.loading, to: `/instituciones/${iesId}/programas?active=false`, detail: "sin nuevos registros" }
              : { label: "Instituciones", value: institutions.data?.length, loading: institutions.loading, to: "/instituciones", detail: "IES registradas" },
            { label: "Programas activos", value: stats.data?.active, loading: stats.loading, to: iesId ? `/instituciones/${iesId}/programas?active=true` : "/instituciones",
              detail: stats.data ? `de ${nf.format(stats.data.total)} programas` : undefined },
          ].map((metric, index) => (
            <Reveal key={metric.label} index={index + 1}>
              <MetricCard label={metric.label} loading={metric.loading && metric.value === undefined}
                value={metric.value === undefined ? "—" : nf.format(metric.value)} detail={metric.detail}
                tone={"tone" in metric ? metric.tone : "default"} onClick={() => navigate(metric.to)} />
            </Reveal>
          ))}
        </div>
      </div>
      {(counts.error || stats.error || institutions.error) &&
        <ErrorState message={counts.error ?? stats.error ?? institutions.error ?? ""} onRetry={() => {
          if (counts.error) counts.retry();
          if (stats.error) stats.retry();
          if (institutions.error) institutions.retry();
        }} />}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Reveal index={2}>
          <ChartCard title="Estado de los beneficiarios" description="Toca un segmento para ver ese grupo en el directorio." className="h-full">
            {counts.loading && !counts.data ? <Skeleton className="mx-auto size-[200px] rounded-full" /> :
              counts.data && counts.data.total > 0 ? (
                <div className="grid items-center gap-6 sm:grid-cols-[220px_minmax(0,1fr)]">
                  <DistributionDoughnut total={counts.data.total} centerLabel="beneficiarios"
                    segments={BENEFICIARY_STATUSES.map((status) => ({ key: status.value, label: status.label, value: counts.data!.byStatus[status.value], color: status.tone }))}
                    onSelect={(status) => navigate(`/estudiantes?status=${status}`)} />
                  <ul className="grid gap-0.5">
                    {BENEFICIARY_STATUSES.filter((status) => counts.data!.byStatus[status.value] > 0).map((status) => (
                      <li key={status.value}>
                        <Link to={`/estudiantes?status=${status.value}`} className="flex min-h-11 items-center gap-3 rounded-[12px] px-2 hover:bg-primary-soft">
                          <span aria-hidden className="size-2.5 rounded-full" style={{ background: `var(${status.tone})` }} />
                          <span className="flex-1 text-[15px]">{status.label}</span>
                          <span className="tnum text-[15px] font-semibold">{nf.format(counts.data!.byStatus[status.value])}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : counts.data ? (
                <EmptyState icon={<Inbox size={24} />} title="Aún no hay beneficiarios"
                  description="Cuando registres o importes beneficiarios verás aquí su distribución por estado."
                  action={can("estudiantes:gestionar") ? <Link to="/beneficiarios/cargar-excel" className="btn btn-secondary">Cargar desde Excel</Link> : undefined} />
              ) : null}
          </ChartCard>
        </Reveal>
        <Reveal index={3}>
          <ChartCard title="Programas por institución" description="Activos e inactivos. Toca una barra para abrir sus programas." className="h-full">
            {programs.loading && !programs.data ? <div className="grid gap-3">{[0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-6" />)}</div> :
              programs.error ? <ErrorState message={programs.error} onRetry={programs.retry} /> :
                programs.data?.length ? (
                  <ProgramsByIesBars rows={programs.data.slice(0, 8).map((row) => ({ key: row.iesId, label: row.name, active: row.active, inactive: row.inactive }))}
                    onSelect={(id) => navigate(`/instituciones/${id}/programas`)} />
                ) : <EmptyState title="Sin programas registrados" description="Los programas se crean desde cada institución." />}
            {programs.data && programs.data.length > 8 && (
              <Link to="/instituciones" className="mt-3 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-secondary">
                Ver las {programs.data.length} instituciones <ChevronRight size={16} aria-hidden />
              </Link>
            )}
          </ChartCard>
        </Reveal>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        {canApprove && (
          <Reveal index={4}>
            <section aria-labelledby="closures-title">
              <div className="flex items-baseline justify-between px-1 pb-2">
                <h2 id="closures-title" className="text-[20px]">Solicitudes de cierre</h2>
                {!!closures.data?.length && <Link to="/periods?pendientes=1" className="text-[15px] font-semibold text-secondary">Revisar todas</Link>}
              </div>
              {closures.loading && !closures.data ? <Skeleton className="h-32 rounded-[20px]" /> :
                closures.error ? <ErrorState message={closures.error} onRetry={closures.retry} /> :
                  closures.data?.length ? (
                    <div className="list-group">
                      {closures.data.slice(0, 5).map(({ period: closurePeriod, config }) => (
                        <ListRowLink key={config.id} to={`/periods?pendientes=1&id=${encodeURIComponent(closurePeriod.id)}`}
                          icon={<CalendarClock size={18} aria-hidden />} title={nameOf(config.iesId)}
                          detail={`Periodo ${closurePeriod.code}${config.closureRequestReason ? ` · ${maskUuids(config.closureRequestReason)}` : ""}`}
                          trailing={config.closureRequestedAt ? relativeTime(config.closureRequestedAt) : undefined} />
                      ))}
                    </div>
                  ) : <div className="list-group"><EmptyState title="Sin solicitudes pendientes" description="Las IES que pidan cerrar el periodo aparecerán aquí." /></div>}
            </section>
          </Reveal>
        )}
        <Reveal index={5}>
          <section aria-labelledby="deadlines-title">
            <h2 id="deadlines-title" className="px-1 pb-2 text-[20px]">Próximos vencimientos</h2>
            {periods.loading && !periods.data ? <Skeleton className="h-32 rounded-[20px]" /> :
              deadlines.length ? (
                <div className="list-group">
                  {deadlines.slice(0, 5).map((deadline) => (
                    <ListRowLink key={deadline.id} to={`/periods?id=${encodeURIComponent(deadline.period.id)}`}
                      icon={<span className="tnum text-[13px] font-bold">{formatDate(deadline.date, { day: "numeric" })}</span>}
                      title={deadline.label} detail={formatDate(deadline.date, { weekday: "long", day: "numeric", month: "long" })}
                      trailing={relativeTime(deadline.date)} />
                  ))}
                </div>
              ) : <div className="list-group"><EmptyState title="Nada en las próximas semanas" description="No hay cortes, cierres ni autorreportes en los próximos 45 días." /></div>}
          </section>
        </Reveal>
        {quickActions.length > 0 && (
          <Reveal index={5} className={canApprove ? "lg:col-span-2" : ""}>
            <section aria-labelledby="actions-title">
              <h2 id="actions-title" className="px-1 pb-2 text-[20px]">Accesos rápidos</h2>
              <div className="list-group">
                {quickActions.map((action) => <ListRowLink key={action.to} {...action} />)}
              </div>
            </section>
          </Reveal>
        )}
      </div>
    </div>
  );
}
