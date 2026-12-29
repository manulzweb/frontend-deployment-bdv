import { SemesterCard } from "./SemesterCard";
import { SemesterSelect, useSelectedSemester } from "./SemesterSelect";
import { HighRiskModal } from "./HighRiskModal";
import { StudentDashboardPage } from "./StudentDashboardPage";
import { CalculationHelp } from "./CalculationHelp";
import { AnalyticsPanels } from "./AnalyticsPanels";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { FirstSteps } from "~/modules/onboarding/FirstSteps";
import { AlertCircle, CalendarClock, ChevronRight, FileCheck2, FileSpreadsheet, ShieldCheck, SlidersHorizontal, UserPlus, Users } from "lucide-react";
import { puedeEditarCatalogo, puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { maskUuids } from "~/shared/api/httpClient";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { EmptyState, ErrorState, Skeleton } from "~/shared/ui/primitives";
import {
  formatDate, loadPendingClosures, loadPeriods, onDataChanged, relativeTime, upcomingDeadlines,
  type PendingClosure,
} from "~/shell/data";
import { loadCachedDashboardAnalytics, type DashboardAnalytics } from "./dashboardService";

const pct = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const nf = new Intl.NumberFormat("es-CO");
type Async<T> = { data?: T; error?: string; loading: boolean };
const message = (cause: unknown) => (cause instanceof Error ? cause.message : "No se pudo cargar la información.");

/** Loads one block independently: a failing block shows its own retry, the rest still render. */
function useBlock<T>(load: (force: boolean) => Promise<T>, enabled = true) {
  const [state, setState] = useState<Async<T>>({ loading: enabled });
  const request = useRef(0);
  const run = useCallback(
    (force = false) => {
      if (!enabled) return;
      const currentRequest = ++request.current;
      setState((current) => ({ ...current, loading: true, error: undefined }));
      load(force).then(
        (data) => {
          if (request.current === currentRequest) setState({ data, loading: false });
        },
        (cause) => {
          if (request.current === currentRequest) setState({ error: message(cause), loading: false });
        },
      );
    },
    [load, enabled],
  );
  useEffect(() => {
    run();
    const unsubscribe = onDataChanged(() => {
      run(true);
    });
    return () => {
      request.current++;
      unsubscribe();
    };
  }, [run]);
  return { ...state, retry: () => run(true) };
}

function ListRowLink({ to, icon, title, detail, trailing }: { to: string; icon: ReactNode; title: string; detail: string; trailing?: string }) {
  const allowed = puedeNavegar(useUsuario(), to.split("?")[0]);
  const content = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-primary-soft text-ink">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        <span className="block truncate text-[14px] text-muted">{detail}</span>
      </span>
      {trailing && <span className="shrink-0 text-[13px] text-faint">{trailing}</span>}
      {allowed && <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />}
    </>
  );
  // Roles without access to the destination still read the row, without a link that would bounce them.
  return allowed ? <Link to={to} className="list-row press">{content}</Link> : <div className="list-row">{content}</div>;
}

export function DashboardPage() {
  const usuario = useUsuario();
  if (usuario?.rol === "ESTUDIANTE") return <StudentDashboardPage />;
  return <StaffDashboardPage />;
}

function StaffDashboardPage() {
  const usuario = useUsuario();
  const navigate = useNavigate();
  const { nameOf } = useInstitutions();
  const iesId = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : undefined;
  const can = (permission: string) => !!usuario?.permisos.some((value) => value === permission);
  const canApprove = can("periodo:cierre:aprobar");

  const periods = useBlock(useCallback((force: boolean) => loadPeriods(force), []));
  const closures = useBlock<PendingClosure[]>(useCallback((force: boolean) => loadPendingClosures(force), []), canApprove);

  const { current, period, selectPeriod } = useSelectedSemester(periods.data);
  const periodId = period?.id;
  const waitingForPeriod = periods.loading && !periods.data;
  const live = useBlock<DashboardAnalytics>(useCallback(
    (force) => loadCachedDashboardAnalytics({ iesId, periodId }, force), [iesId, periodId],
  ), !waitingForPeriod);
  const analytics = { ...live, loading: waitingForPeriod || live.loading || (!live.data && !live.error) };
  const [highRiskOpen, setHighRiskOpen] = useState(false);
  const moderateRisk = analytics.data?.risk.byLevel.MODERATE ?? analytics.data?.risk.byLevel.MEDIUM ?? 0;
  const deadlines = periods.data ? upcomingDeadlines(periods.data, 45) : [];

  const quickActions = [
    can("estudiantes:gestionar") && { to: "/beneficiarios?registrar=1", icon: <UserPlus size={18} aria-hidden />, title: "Registrar beneficiario", detail: "Alta individual con validación inmediata" },
    can("estudiantes:gestionar") && { to: "/beneficiarios/cargar-excel", icon: <FileSpreadsheet size={18} aria-hidden />, title: "Cargar desde Excel", detail: "Valida antes de importar" },
    puedeEditarCatalogo(usuario) && { to: "/modelos?nuevo=1", icon: <SlidersHorizontal size={18} aria-hidden />, title: "Crear plantilla", detail: "Desde una plantilla o desde cero" },
    can("periodo:cierre:solicitar") && !canApprove && current && { to: `/periodos?id=${encodeURIComponent(current.id)}`, icon: <CalendarClock size={18} aria-hidden />, title: "Solicitar cierre del periodo", detail: `Periodo ${current.code}` },
  ].filter((action) => !!action);

  return (
    <div className="dashboard-view">
      <h1 className="sr-only">Inicio</h1>
      <FirstSteps />
      {highRiskOpen && periodId && <HighRiskModal periodId={periodId} onClose={() => setHighRiskOpen(false)} />}
      {!!periods.data?.length && period && <SemesterSelect periods={periods.data} value={period.id} onChange={selectPeriod} />}
      <section className="dashboard-kpis" aria-label="Indicadores del programa" aria-busy={analytics.loading}>
        {waitingForPeriod ? <Skeleton className="h-40 rounded-xl" /> : <SemesterCard period={period} error={periods.error} current={period?.id === current?.id} />}
        {analytics.error ? (
          <div className="col-span-full"><ErrorState message="No se pudieron cargar los indicadores del programa." onRetry={analytics.retry} /></div>
        ) : analytics.loading ? (
          Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-40 rounded-xl" />)
        ) : <>
          <DashboardKpi
            icon={Users}
            title="Total beneficiarios"
            help="Incluye todos los estados y convocatorias de las instituciones que puedes consultar. Los activos forman parte del total."
            value={analytics.data ? nf.format(analytics.data.beneficiaries.total) : null}
            badge={analytics.data ? `${nf.format(analytics.data.beneficiaries.active)} activos` : undefined}
            detail={`${analytics.data?.byInstitution.length ?? "—"} IES · Todas las convocatorias`}
            tone="green"
            // With a parameter, so the total never opens on the filters left in the directory.
            onClick={puedeNavegar(usuario, "/beneficiarios") ? () => navigate("/beneficiarios?page=1") : undefined}
          />
          <DashboardKpi icon={FileCheck2} title="Fichas de seguimiento" help="Se divide el número de fichas cerradas entre el total de fichas del periodo y se multiplica por 100. Las demás fichas quedan pendientes." value={analytics.data ? `${pct.format(analytics.data.tracking.completionPct)} %` : null} detail={analytics.data ? `${nf.format(analytics.data.tracking.closed)} completadas · ${nf.format(analytics.data.tracking.pending)} pendientes` : "Completadas · pendientes"} badge={analytics.data ? `${nf.format(analytics.data.tracking.pending)} pendientes` : "— pendientes"} tone="mint" loading={analytics.loading} />
          <DashboardKpi icon={AlertCircle} title="Estudiantes en riesgo alto" help="Cuenta a los estudiantes cuya última evaluación general del periodo indica riesgo alto. El porcentaje se calcula sobre todos los beneficiarios, incluidos quienes aún no tienen evaluación." value={analytics.data && Object.keys(analytics.data.risk.byLevel).length ? nf.format(analytics.data.risk.high) : null} detail={analytics.data && Object.keys(analytics.data.risk.byLevel).length ? `${analytics.data.beneficiaries.total ? pct.format(analytics.data.risk.high / analytics.data.beneficiaries.total * 100) : "0,0"}% · ${nf.format(moderateRisk)} moderados` : "Sin evaluaciones de riesgo general"} badge={analytics.data?.risk.high ? "Atención urgente" : undefined} tone="red" loading={analytics.loading} onClick={periodId && can("estudiantes:consultar") ? () => setHighRiskOpen(true) : undefined} />
          <DashboardKpi icon={ShieldCheck} title="Planes de condonación" help="Suma los planes del periodo en todos los estados. El detalle muestra cuántos están en ejecución y cuántos están en revisión." value={analytics.data ? nf.format(analytics.data.plans.total) : null} detail={analytics.data ? `${nf.format(analytics.data.plans.inProgress)} en ejecución · ${nf.format(analytics.data.plans.pendingReview)} por revisar` : "En ejecución · por revisar"} badge={analytics.data ? `${nf.format(analytics.data.plans.pendingReview)} por revisar` : "— por revisar"} tone="yellow" loading={analytics.loading} onClick={!puedeNavegar(usuario, "/plan-condonacion") ? undefined : () => navigate(usuario?.permisos.includes("plan:aprobar") ? "/plan-condonacion?estado=IN_REVIEW" : "/plan-condonacion")} />
        </>}
      </section>
      {!analytics.loading && analytics.data && <AnalyticsPanels key={periodId} data={analytics.data} periodId={periodId} />}
      <div className="dashboard-panels dashboard-panels-bottom">
        <div className="grid grid-cols-1 gap-5">
          {canApprove && <section aria-labelledby="closures-title"><div className="flex items-baseline justify-between px-1 pb-2"><h2 id="closures-title" className="text-[20px]">Solicitudes de cierre</h2>{!!closures.data?.length && <Link to="/periodos?pendientes=1" className="text-sm font-semibold text-secondary">Revisar todas</Link>}</div>{closures.loading && !closures.data ? <Skeleton className="h-32 rounded-[20px]" /> : closures.error ? <ErrorState message={closures.error} onRetry={closures.retry} /> : closures.data?.length ? <div className="list-group">{closures.data.slice(0, 4).map(({ period: p, config }) => <ListRowLink key={config.id} to={`/periodos?pendientes=1&id=${encodeURIComponent(p.id)}`} icon={<CalendarClock size={18} aria-hidden />} title={nameOf(config.iesId)} detail={`Periodo ${p.code}${config.closureRequestReason ? ` · ${maskUuids(config.closureRequestReason)}` : ""}`} trailing={config.closureRequestedAt ? relativeTime(config.closureRequestedAt) : undefined} />)}</div> : <div className="list-group"><EmptyState title="Sin solicitudes pendientes" description="Las solicitudes de cierre aparecerán aquí." /></div>}</section>}
          <section aria-labelledby="deadlines-title"><h2 id="deadlines-title" className="px-1 pb-2 text-[20px]">Próximos vencimientos</h2>{periods.loading && !periods.data ? <Skeleton className="h-32 rounded-[20px]" /> : deadlines.length ? <div className="list-group">{deadlines.slice(0, 4).map((deadline) => <ListRowLink key={deadline.id} to={`/periodos?id=${encodeURIComponent(deadline.period.id)}`} icon={<span className="tnum text-[13px] font-bold">{formatDate(deadline.date, { day: "numeric" })}</span>} title={deadline.label} detail={formatDate(deadline.date, { weekday: "long", day: "numeric", month: "long" })} trailing={relativeTime(deadline.date)} />)}</div> : <div className="list-group"><EmptyState title="Nada en las próximas semanas" description="No hay vencimientos en las próximas semanas." /></div>}</section>
          {!canApprove && quickActions.length > 0 && <section aria-labelledby="actions-title"><h2 id="actions-title" className="px-1 pb-2 text-[20px]">Accesos rápidos</h2><div className="list-group">{quickActions.map((action) => <ListRowLink key={action.to} {...action} />)}</div></section>}
        </div>
      </div>
      {canApprove && quickActions.length > 0 && <section aria-labelledby="actions-title"><h2 id="actions-title" className="px-1 pb-2 text-[20px]">Accesos rápidos</h2><div className="list-group">{quickActions.map((action) => <ListRowLink key={action.to} {...action} />)}</div></section>}
    </div>
  );
}

function DashboardKpi({ icon: Icon, title, help, value, detail, badge, tone, loading = false, onClick }: {
  icon: typeof Users; title: string; help: string; value: string | null; detail: string; badge?: string; tone: "green" | "mint" | "red" | "yellow"; loading?: boolean; onClick?: () => void;
}) {
  const content = <>
    <div className="dashboard-kpi-top">
      <span className={`dashboard-kpi-icon dashboard-tone-${tone}`}><Icon size={19} aria-hidden /></span>
      {badge && <span className={`dashboard-kpi-badge dashboard-badge-${tone}`}>{badge}</span>}
    </div>
    <span className="dashboard-kpi-copy">
      <span className="flex items-center gap-1">
        {onClick ? <button type="button" onClick={onClick} className="text-left after:absolute after:inset-0 after:rounded-2xl">{title}</button> : title}
        <CalculationHelp title={title} description={help} />
      </span>
      <strong data-empty={value == null}>{loading ? "…" : value ?? "Sin datos"}</strong>
      <small>{detail}</small>
    </span>
  </>;
  return <div className={onClick ? "dashboard-kpi-card press" : "dashboard-kpi-card"}>{content}</div>;
}
