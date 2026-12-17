import { AnalyticsPanels } from "./AnalyticsPanels";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectItemIndicator } from "@ui-sdk/react/select";
import { ChevronDown, Check } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import { AlertCircle, CalendarClock, ChevronRight, FileCheck2, FileSpreadsheet, GraduationCap, ShieldCheck, SlidersHorizontal, UserPlus, Users } from "lucide-react";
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
import { loadPrograms, loadDashboardAnalytics, type DashboardAnalytics, type DashboardFilters, type ProgramSummary } from "./dashboardService";

const pct = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const nf = new Intl.NumberFormat("es-CO");
const PERIOD_STATUS = { OPEN: "Abierto", SCHEDULED: "Programado", CLOSED: "Cerrado" } as const;
const SEX_OPTIONS = [
  ["FEMALE", "Femenino"], ["MALE", "Masculino"], ["OTHER", "Otro"], ["NOT_REPORTED", "Sin informar"],
] as const;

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
      className="press group relative block overflow-hidden rounded-[24px] bg-[radial-gradient(ellipse_at_65%_38%,#2dd4bf30,transparent_65%),linear-gradient(142deg,#053327,#065f46_55%,#207c3a)] p-5 text-white shadow-[0_12px_32px_rgb(20_35_52/.18)] sm:p-6">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,var(--color-brand-green)_0_33%,var(--color-brand-yellow)_33%_66%,var(--color-brand-green)_66%)] opacity-90" />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-semibold text-white/75">Periodo académico</p>
          <p className="tnum mt-1 text-[32px] leading-none font-bold">{period.code}</p>
        </div>
        <span className="rounded-full bg-white/12 px-3 py-1 text-[13px] font-semibold">{PERIOD_STATUS[period.status]}</span>
      </div>
      <div className="mt-6">
        <div className="flex justify-between text-[13px] text-white/75">
          <span>{formatDate(period.startDate, { day: "numeric", month: "short", year: "numeric" })}</span>
          <span>{formatDate(period.endDate, { day: "numeric", month: "short", year: "numeric" })}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
          <motion.div className="h-full origin-left rounded-full bg-white" initial={{ scaleX: 0 }} animate={{ scaleX: progress }}
            transition={{ duration: 0.7, ease: easeOut, delay: 0.1 }} />
        </div>
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-white/75">Próximo hito</p>
          <p className="truncate text-[16px] font-semibold">{next ? next.label.replace(` · ${period.code}`, "") : "Sin fechas próximas"}</p>
        </div>
        {next && <p className="shrink-0 text-right text-[15px] font-semibold text-brand-yellow">{relativeTime(next.date)}</p>}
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
  const [filters, setFilters] = useState<DashboardFilters>(() => iesId ? { iesId } : {});
  useEffect(() => { if (iesId) setFilters((current) => ({ ...current, iesId })); }, [iesId]);
  const analytics = useBlock<DashboardAnalytics>(useCallback((force: boolean) => loadDashboardAnalytics(filters), [filters]));
  const catalog = useBlock<ProgramSummary[]>(useCallback((force: boolean) => loadPrograms(force), []));
  const institutions = useBlock(loadInstitutions, !iesId);
  const closures = useBlock<PendingClosure[]>(useCallback((force: boolean) => loadPendingClosures(force), []), canApprove);

  const period = periods.data ? currentPeriod(periods.data) : null;
  const moderateRisk = analytics.data?.risk.byLevel.MODERATE ?? analytics.data?.risk.byLevel.MEDIUM ?? 0;
  useEffect(() => {
    if (period?.id) setFilters((current) => current.periodId ? current : { ...current, periodId: period.id });
  }, [period?.id]);
  const deadlines = periods.data ? upcomingDeadlines(periods.data, 45) : [];
  const today = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" }).format(new Date());

  const quickActions = [
    can("estudiantes:gestionar") && { to: "/beneficiarios?registrar=1", icon: <UserPlus size={18} aria-hidden />, title: "Registrar beneficiario", detail: "Alta individual con validación inmediata" },
    can("estudiantes:gestionar") && { to: "/beneficiarios/cargar-excel", icon: <FileSpreadsheet size={18} aria-hidden />, title: "Cargar desde Excel", detail: "Valida antes de importar" },
    can("modelo:configurar") && { to: "/modelos?nuevo=1", icon: <SlidersHorizontal size={18} aria-hidden />, title: "Crear modelo de calificación", detail: "Desde una plantilla o desde cero" },
    can("periodo:cierre:solicitar") && !canApprove && period && { to: `/periods?id=${encodeURIComponent(period.id)}`, icon: <CalendarClock size={18} aria-hidden />, title: "Solicitar cierre del periodo", detail: `Periodo ${period.code}` },
  ].filter((action) => !!action);

  return (
    <div className="dashboard-view">
      <header className="dashboard-heading">
        <div className="min-w-0">
          <p className="dashboard-eyebrow">{today}</p>
          <h1>Seguimiento del programa</h1>
          <p className="dashboard-subtitle">{scope}</p>
        </div>
      </header>

      <div className="dashboard-filters" role="group" aria-label="Filtros de análisis">
        <DashboardFilter label="Periodo" value={filters.periodId} all="Todos"
          options={(periods.data ?? []).map(p => ({ value: p.id, label: p.code }))}
          onChange={periodId => setFilters(f => ({ ...f, periodId }))} />
        <DashboardFilter label="Institución" value={filters.iesId} all="Todas las IES" disabled={!!iesId}
          options={iesId ? [{ value: iesId, label: nameOf(iesId) }] :
            (institutions.data ?? []).map(i => ({ value: i.id, label: i.name }))}
          onChange={id => setFilters(f => ({ ...f, iesId: id, programId: undefined }))} />
        <DashboardFilter label="Programa" value={filters.programId} all="Todos"
          options={(catalog.data ?? []).filter(p => !filters.iesId || p.iesId === filters.iesId)
            .map(p => ({ value: p.id, label: p.name }))}
          onChange={programId => setFilters(f => ({ ...f, programId }))} />
        <DashboardFilter label="Convocatoria" value={filters.cohortYear?.toString()} all="Todas"
          options={Array.from({ length: 12 }, (_, index) => {
            const year = String(new Date().getFullYear() - index);
            return { value: year, label: year };
          })}
          onChange={year => setFilters(f => ({ ...f, cohortYear: year ? Number(year) : undefined }))} />
        <DashboardFilter label="Sexo" value={filters.sex} all="Todos"
          options={SEX_OPTIONS.map(([value, label]) => ({ value, label }))}
          onChange={sex => setFilters(f => ({ ...f, sex: sex as DashboardFilters["sex"] }))} />
      </div>

      {analytics.error ? <ErrorState message="No se pudieron cargar los indicadores con los filtros seleccionados." onRetry={analytics.retry} /> : analytics.loading ? <section role="status" aria-label="Cargando indicadores" className="dashboard-kpis">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-40 rounded-xl" />)}</section> : <><section className="dashboard-kpis" aria-label="Indicadores del programa">
        <DashboardKpi icon={Users} title="Estudiantes activos" value={analytics.data ? nf.format(analytics.data.beneficiaries.active) : null} detail={`${analytics.data?.byInstitution.length ?? "—"} IES · ${filters.cohortYear ? `Convocatoria ${filters.cohortYear}` : "Todas las convocatorias"}`} tone="green" loading={analytics.loading} onClick={() => navigate("/beneficiarios")} />
        <DashboardKpi icon={FileCheck2} title="Fichas de seguimiento" value={analytics.data ? `${pct.format(analytics.data.tracking.completionPct)} %` : null} detail={analytics.data ? `${nf.format(analytics.data.tracking.closed)} completadas · ${nf.format(analytics.data.tracking.pending)} pendientes` : "Completadas · pendientes"} badge={analytics.data ? `${nf.format(analytics.data.tracking.pending)} pendientes` : "— pendientes"} tone="mint" loading={analytics.loading} />
        <DashboardKpi icon={AlertCircle} title="Estudiantes en riesgo alto" value={analytics.data && Object.keys(analytics.data.risk.byLevel).length ? nf.format(analytics.data.risk.high) : null} detail={analytics.data && Object.keys(analytics.data.risk.byLevel).length ? `${analytics.data.beneficiaries.total ? pct.format(analytics.data.risk.high / analytics.data.beneficiaries.total * 100) : "0,0"}% · ${nf.format(moderateRisk)} moderados` : "Sin evaluaciones de riesgo general"} badge={analytics.data?.risk.high ? "Atención urgente" : undefined} tone="red" loading={analytics.loading} />
        <DashboardKpi icon={ShieldCheck} title="Planes de condonación" value={analytics.data ? nf.format(analytics.data.plans.total) : null} detail={analytics.data ? `${nf.format(analytics.data.plans.inProgress)} en ejecución · ${nf.format(analytics.data.plans.pendingReview)} por revisar` : "En ejecución · por revisar"} badge={analytics.data ? `${nf.format(analytics.data.plans.pendingReview)} por revisar` : "— por revisar"} tone="yellow" loading={analytics.loading} />
        <DashboardKpi icon={GraduationCap} title="Permanencia" value={null} detail="Comparación entre periodos pendiente" tone="teal" />
      </section>
      

      {analytics.data && <AnalyticsPanels data={analytics.data} />}
      </>}<div className="dashboard-panels dashboard-panels-bottom">

        <div className="grid gap-5">
          {canApprove && <section aria-labelledby="closures-title"><div className="flex items-baseline justify-between px-1 pb-2"><h2 id="closures-title" className="text-[20px]">Solicitudes de cierre</h2>{!!closures.data?.length && <Link to="/periods?pendientes=1" className="text-sm font-semibold text-secondary">Revisar todas</Link>}</div>{closures.loading && !closures.data ? <Skeleton className="h-32 rounded-[20px]" /> : closures.error ? <ErrorState message={closures.error} onRetry={closures.retry} /> : closures.data?.length ? <div className="list-group">{closures.data.slice(0, 4).map(({ period: p, config }) => <ListRowLink key={config.id} to={`/periods?pendientes=1&id=${encodeURIComponent(p.id)}`} icon={<CalendarClock size={18} aria-hidden />} title={nameOf(config.iesId)} detail={`Periodo ${p.code}${config.closureRequestReason ? ` · ${maskUuids(config.closureRequestReason)}` : ""}`} trailing={config.closureRequestedAt ? relativeTime(config.closureRequestedAt) : undefined} />)}</div> : <div className="list-group"><EmptyState title="Sin solicitudes pendientes" description="Las solicitudes de cierre aparecerán aquí." /></div>}</section>}
          <section aria-labelledby="deadlines-title"><h2 id="deadlines-title" className="px-1 pb-2 text-[20px]">Próximos vencimientos</h2>{periods.loading && !periods.data ? <Skeleton className="h-32 rounded-[20px]" /> : deadlines.length ? <div className="list-group">{deadlines.slice(0, 4).map((deadline) => <ListRowLink key={deadline.id} to={`/periods?id=${encodeURIComponent(deadline.period.id)}`} icon={<span className="tnum text-[13px] font-bold">{formatDate(deadline.date, { day: "numeric" })}</span>} title={deadline.label} detail={formatDate(deadline.date, { weekday: "long", day: "numeric", month: "long" })} trailing={relativeTime(deadline.date)} />)}</div> : <div className="list-group"><EmptyState title="Nada en las próximas semanas" description="No hay vencimientos en las próximas semanas." /></div>}</section>
        </div>
      </div>
      {quickActions.length > 0 && <section aria-labelledby="actions-title"><h2 id="actions-title" className="px-1 pb-2 text-[20px]">Accesos rápidos</h2><div className="list-group">{quickActions.map((action) => <ListRowLink key={action.to} {...action} />)}</div></section>}
    </div>
  );
}

function DashboardFilter({ label, value, all, options, disabled, onChange }: {
  label: string;
  value?: string;
  all: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  onChange: (value?: string) => void;
}) {
  const items = [{ value: "__all__", label: all }, ...options];
  const selected = items.find(item => item.value === value) ?? items[0];
  return (
    <Select items={items} disabled={disabled} value={selected.value}
      onValueChange={next => onChange(next === "__all__" ? undefined : next ?? undefined)}>
      <SelectTrigger className="dashboard-filter-pill" aria-label={label + ", " + selected.label}>
        <small>{label}</small>
        <span title={selected.label}>{selected.label}</span>
        <ChevronDown size={16} aria-hidden />
      </SelectTrigger>
      <SelectContent className="dashboard-options" align="start" sideOffset={6} alignItemWithTrigger={false}>
        {items.map(item => (
          <SelectItem className="dashboard-option" key={item.value} value={item.value}>
            {item.label}
            <SelectItemIndicator><Check size={16} aria-hidden /></SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function DashboardKpi({ icon: Icon, title, value, detail, badge, tone, loading = false, onClick }: {
  icon: typeof Users; title: string; value: string | null; detail: string; badge?: string; tone: "green" | "mint" | "red" | "yellow" | "teal"; loading?: boolean; onClick?: () => void;
}) {
  const content = <>
    <span className={`dashboard-kpi-icon dashboard-tone-${tone}`}><Icon size={19} aria-hidden /></span>
    {badge && <span className={`dashboard-kpi-badge dashboard-badge-${tone}`}>{badge}</span>}
    <span className="dashboard-kpi-copy">
      <span>{title}</span>
      <strong data-empty={value == null}>{loading ? "…" : value ?? "Sin datos"}</strong>
      <small>{detail}</small>
    </span>
  </>;
  return onClick ? <button type="button" className="dashboard-kpi-card press" onClick={onClick}>{content}</button> : <div className="dashboard-kpi-card">{content}</div>;
}

function DashboardUnavailable({ message }: { message: string }) {
  return <div className="dashboard-unavailable"><AlertCircle size={16} aria-hidden className="shrink-0" /><p>{message}</p></div>;
}

function riskLabel(value: string) {
  const labels: Record<string, string> = { LOW: "Riesgo bajo", MODERATE: "Riesgo moderado", HIGH: "Riesgo alto", NO_DATA: "Sin información" };
  return labels[value.toUpperCase()] ?? value.replaceAll("_", " ").toLocaleLowerCase("es-CO");
}

function AnalyticsStats({ fields }: { fields: Array<[string, number | string | null | undefined]> }) {
  if (!fields.length) return <DashboardUnavailable message="No hay datos disponibles para estos filtros." />;
  return <dl className="dashboard-analytics-stats">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd data-empty={value == null}>{value == null ? "Sin datos" : typeof value === "number" ? nf.format(value) : value}</dd></div>)}</dl>;
}
