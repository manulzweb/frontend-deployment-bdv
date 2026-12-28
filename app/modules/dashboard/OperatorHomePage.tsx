import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  AlertCircle,
  Building2,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  ShieldCheck,
  Sprout,
  UserPlus,
  Users,
} from "lucide-react";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { closureService } from "~/modules/closures/services/closureService";
import { PLAN_STATUS_BADGES, planDate } from "~/modules/condonation-plans/constants/status";
import { useBeneficiaries } from "~/modules/condonation-plans/hooks/useBeneficiaries";
import { planService, type CondonationPlan } from "~/modules/condonation-plans/services/planService";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { periodService } from "~/modules/periods/services/periodService";
import type { AcademicPeriod, PeriodIesConfig } from "~/modules/periods/types/period.types";
import { displayWindowName, formatDisplayDate } from "~/modules/periods/utils/date";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { EmptyState, ErrorState, PageHeader, Skeleton, StatusDot, Surface } from "~/shared/ui/primitives";
import { currentPeriod, loadPeriods, onDataChanged } from "~/shell/data";
import { loadCachedDashboardAnalytics, type DashboardAnalytics } from "./dashboardService";
import { RoleKpiCard } from "./RoleKpiCard";
import {
  buildOperatorRiskSummary,
  formatPct,
  iesClosureStatusInfo,
  summarizeOperatorPlans,
} from "./roleHomeHelpers";

const nf = new Intl.NumberFormat("es-CO");
const pctFmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

interface OperatorData {
  analytics: DashboardAnalytics;
  plans: CondonationPlan[];
  iesConfig: PeriodIesConfig | null;
  correctionPendingTotal: number;
}

export function OperatorHomePage() {
  const usuario = useUsuario();
  const iesId = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : null;
  const { nameOf } = useInstitutions(Boolean(iesId));

  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [periodsLoading, setPeriodsLoading] = useState(true);
  const [periodsError, setPeriodsError] = useState("");
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [reload, setReload] = useState(0);

  const [data, setData] = useState<OperatorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reqSeq = useRef(0);

  const refreshAll = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => onDataChanged(refreshAll), [refreshAll]);

  useEffect(() => {
    let active = true;
    setPeriodsLoading(true);
    setPeriodsError("");
    loadPeriods(reload > 0).then(
      (list) => {
        if (!active) return;
        setPeriods(list);
        setSelectedPeriodId((current) => current || currentPeriod(list)?.id || "");
        setPeriodsLoading(false);
      },
      (cause) => {
        if (!active) return;
        setPeriodsError(cause instanceof Error ? cause.message : "No se pudieron cargar los periodos.");
        setPeriodsLoading(false);
      },
    );
    return () => { active = false; };
  }, [reload]);

  const activePeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) ?? currentPeriod(periods),
    [periods, selectedPeriodId],
  );
  const periodId = activePeriod?.id;

  useEffect(() => {
    if (!iesId || periodsLoading) return;
    const seq = ++reqSeq.current;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    Promise.all([
      loadCachedDashboardAnalytics({ iesId, periodId }, reload > 0),
      planService.all({ iesId, periodId }, controller.signal),
      periodId
        ? periodService.getIesConfig(periodId, iesId, controller.signal).catch(() => null)
        : Promise.resolve(null),
      periodId
        ? closureService
            .page({ periodId, iesId, status: "CORRECTION_PENDING", page: 1, limit: 1 }, controller.signal)
            .then((page) => page.meta.total)
            .catch(() => 0)
        : Promise.resolve(0),
    ]).then(
      ([analytics, plans, iesConfig, correctionPendingTotal]) => {
        if (controller.signal.aborted || reqSeq.current !== seq) return;
        setData({ analytics, plans, iesConfig, correctionPendingTotal });
        setLoading(false);
      },
      (cause) => {
        if (controller.signal.aborted || reqSeq.current !== seq) return;
        setError(cause instanceof Error ? cause.message : "No se pudo cargar el resumen institucional.");
        setLoading(false);
      },
    );

    return () => controller.abort();
  }, [iesId, periodId, periodsLoading, reload]);

  const planSummary = useMemo(
    () => summarizeOperatorPlans(data?.plans ?? []),
    [data?.plans],
  );
  const actionableIds = useMemo(
    () => planSummary.actionablePlans.map((plan) => plan.beneficiaryId),
    [planSummary.actionablePlans],
  );
  const beneficiaries = useBeneficiaries(actionableIds);
  const cutoffs = useMemo(
    () => (activePeriod?.gradeCutoffWindows ?? []).filter((w) => !w.iesId || w.iesId === iesId),
    [activePeriod?.gradeCutoffWindows, iesId],
  );

  if (!iesId) {
    return (
      <Surface className="p-6">
        <EmptyState
          icon={<Building2 size={24} aria-hidden />}
          title="No tienes una institución asignada"
          description="Solicita al administrador que asocie tu cuenta a una IES para operar en la plataforma."
        />
      </Surface>
    );
  }

  const iesName = nameOf(iesId);
  const closureInfo = iesClosureStatusInfo(activePeriod, data?.iesConfig ?? null);

  const quickLinks = [
    { to: "/beneficiarios?registrar=1", icon: UserPlus, title: "Registrar beneficiario", detail: "Alta individual" },
    { to: "/beneficiarios/cargar-excel", icon: FileSpreadsheet, title: "Cargar Excel", detail: "Importación masiva" },
    { to: "/cierres", icon: ClipboardCheck, title: "Cierre de fichas", detail: "Solicitar y revisar" },
    { to: "/plan-condonacion", icon: Sprout, title: "Planes de condonación", detail: "Gestión y actividades" },
    { to: `/instituciones/${encodeURIComponent(iesId)}/programas`, icon: Building2, title: "Programas de mi IES", detail: "Oferta y modelo" },
    { to: "/reportes", icon: FileCheck2, title: "Reportes", detail: "Exportaciones Excel" },
  ].filter((item) => puedeNavegar(usuario, item.to.split("?")[0]));

  const analytics = data?.analytics;
  const isEmptyIes = Boolean(analytics && analytics.beneficiaries.total === 0);
  const moderateRisk = (analytics?.risk.byLevel.MODERATE ?? 0) + (analytics?.risk.byLevel.MEDIUM ?? 0);
  const riskSummary = analytics ? buildOperatorRiskSummary(analytics.risk, analytics.beneficiaries.total) : null;

  return (
    <div className="grid min-w-0 gap-6 pb-6">
      <PageHeader
        eyebrow="Panel institucional"
        title={iesName}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {activePeriod ? <span>Periodo {activePeriod.code}</span> : <span>Sin periodo registrado</span>}
            <StatusDot tone={closureInfo.variant}>{closureInfo.label}</StatusDot>
            {closureInfo.deadline && (
              <span className="tnum">Plazo de notas: {formatDisplayDate(closureInfo.deadline)}</span>
            )}
          </span>
        }
        actions={
          periods.length > 0 && (
            <label className="grid min-w-[180px] gap-1 text-left">
              <span className="text-xs font-semibold text-muted">Periodo académico</span>
              <select
                className="input"
                aria-label="Seleccionar periodo académico"
                value={activePeriod?.id ?? ""}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />

      {periodsError && <ErrorState message={periodsError} onRetry={refreshAll} />}
      {error && <ErrorState message={error} onRetry={refreshAll} />}

      {loading || periodsLoading ? (
        <div className="grid gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, idx) => <Skeleton key={idx} className="h-36 rounded-2xl" />)}
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Skeleton className="h-64 rounded-2xl lg:col-span-7" />
            <Skeleton className="h-64 rounded-2xl lg:col-span-5" />
          </div>
        </div>
      ) : isEmptyIes ? (
        <Surface className="grid gap-5 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="grid max-w-[62ch] gap-2">
              <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-secondary">
                <Building2 size={14} aria-hidden />
                {iesName}
              </span>
              <h2 className="text-[22px] leading-snug font-bold text-ink">
                Todo listo para iniciar el seguimiento en tu institución
              </h2>
              <p className="text-[15px] text-muted">
                {activePeriod
                  ? `Aún no hay beneficiarios registrados en el periodo ${activePeriod.code}. Registra al primer becario de forma individual, importa la base desde Excel o revisa los programas habilitados de ${iesName}.`
                  : `Aún no hay beneficiarios registrados en ${iesName}. Registra al primer becario o revisa tus programas habilitados.`}
              </p>
            </div>
            {activePeriod && (
              <div className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm">
                <p className="text-xs font-semibold text-muted">Periodo activo</p>
                <p className="tnum mt-0.5 text-base font-bold text-ink">{activePeriod.code}</p>
                {closureInfo.deadline && (
                  <p className="tnum mt-1 text-xs text-muted">
                    Plazo de notas: {formatDisplayDate(closureInfo.deadline)}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            {puedeNavegar(usuario, "/beneficiarios") && (
              <Link to="/beneficiarios?registrar=1" className="btn btn-primary">
                <UserPlus size={18} aria-hidden />
                Registrar primer beneficiario
              </Link>
            )}
            {puedeNavegar(usuario, "/beneficiarios/cargar-excel") && (
              <Link to="/beneficiarios/cargar-excel" className="btn btn-secondary">
                <FileSpreadsheet size={18} aria-hidden />
                Cargar desde Excel
              </Link>
            )}
            {puedeNavegar(usuario, `/instituciones/${iesId}/programas`) && (
              <Link to={`/instituciones/${encodeURIComponent(iesId)}/programas`} className="btn btn-secondary">
                <Building2 size={18} aria-hidden />
                Ver programas de mi IES
              </Link>
            )}
          </div>
        </Surface>
      ) : analytics ? (
        <>
          <section aria-label="Indicadores de tu institución" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <RoleKpiCard
              icon={Users}
              tone="green"
              title="Beneficiarios activos"
              value={nf.format(analytics.beneficiaries.active)}
              badge={`${nf.format(analytics.beneficiaries.total)} totales`}
              detail={`${nf.format(analytics.beneficiaries.total)} registrados en ${iesName}`}
              to={puedeNavegar(usuario, "/beneficiarios") ? "/beneficiarios" : undefined}
              help="Estudiantes activos vinculados a tu institución frente al total histórico/vigente."
            />
            <RoleKpiCard
              icon={FileCheck2}
              tone="mint"
              title="Fichas de seguimiento"
              value={`${pctFmt.format(analytics.tracking.completionPct)} %`}
              badge={`${nf.format(analytics.tracking.pending)} pendientes`}
              detail={`${nf.format(analytics.tracking.closed)} cerradas · ${nf.format(analytics.tracking.pending)} pendientes`}
              to={puedeNavegar(usuario, "/cierres") ? "/cierres" : undefined}
              help="Avance de cierre de fichas académicas de tu institución en el periodo."
            />
            <RoleKpiCard
              icon={AlertCircle}
              tone="red"
              title="Riesgo alto"
              value={Object.keys(analytics.risk.byLevel).length ? nf.format(analytics.risk.high) : null}
              badge={analytics.risk.high > 0 ? "Atención prioritaria" : undefined}
              detail={
                Object.keys(analytics.risk.byLevel).length
                  ? `${formatPct(analytics.risk.high, analytics.beneficiaries.total)} · ${nf.format(moderateRisk)} moderados`
                  : "Sin evaluaciones de riesgo registradas"
              }
              help="Estudiantes cuya evaluación general vigente indica riesgo alto o moderado."
            />
            <RoleKpiCard
              icon={ShieldCheck}
              tone="yellow"
              title="Planes por atender"
              value={nf.format(planSummary.actionRequiredCount)}
              badge={planSummary.rejected > 0 ? `${nf.format(planSummary.rejected)} rechazados` : "Al día"}
              detail={`${nf.format(planSummary.draft)} borradores · ${nf.format(planSummary.rejected)} rechazados`}
              to={puedeNavegar(usuario, "/plan-condonacion") ? "/plan-condonacion" : undefined}
              help="Planes en borrador o rechazados que requieren corrección o envío a Secretaría."
            />
          </section>

          {quickLinks.length > 0 && (
            <section aria-label="Accesos rápidos del operador" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {quickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="press flex min-w-0 items-center gap-3 rounded-[16px] border border-line bg-surface px-4 py-3 text-left transition-colors hover:bg-surface-2"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-primary-soft text-secondary">
                      <Icon size={18} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">{item.title}</span>
                      <span className="block truncate text-[12px] text-muted">{item.detail}</span>
                    </span>
                    <ChevronRight size={16} aria-hidden className="shrink-0 text-faint" />
                  </Link>
                );
              })}
            </section>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="grid min-w-0 gap-5 lg:col-span-7">
              <Surface className="grid gap-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[19px] font-bold text-ink">Planes que requieren acción de la IES</h2>
                    <p className="text-sm text-muted">Borradores por enviar y planes rechazados por corregir.</p>
                  </div>
                  {puedeNavegar(usuario, "/plan-condonacion") && (
                    <Link to="/plan-condonacion" className="text-sm font-semibold text-secondary hover:underline">
                      Ver todos →
                    </Link>
                  )}
                </div>

                {planSummary.actionablePlans.length === 0 ? (
                  <EmptyState
                    icon={<Sprout size={22} aria-hidden />}
                    title="Sin borradores ni rechazados pendientes"
                    description="Todos los planes de condonación de tu institución en este periodo están enviados o en seguimiento."
                  />
                ) : (
                  <ul className="list-group">
                    {planSummary.actionablePlans.map((plan) => {
                      const student = beneficiaries.get(plan.beneficiaryId);
                      const studentLabel = student
                        ? student.fullName
                        : student === null
                          ? "Beneficiario no disponible"
                          : "Cargando estudiante…";
                      return (
                        <li key={plan.id}>
                          <Link
                            to={`/plan-condonacion?beneficiaryId=${encodeURIComponent(plan.beneficiaryId)}`}
                            className="list-row press"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[15px] font-semibold text-ink">{studentLabel}</p>
                              <p className="mt-0.5 truncate text-[13px] text-muted">
                                {plan.modality} · {planDate(plan.startDate)} – {planDate(plan.endDate)}
                              </p>
                            </div>
                            <StatusBadge status={plan.status} options={PLAN_STATUS_BADGES} />
                            <ChevronRight size={17} aria-hidden className="shrink-0 text-faint" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Surface>

              {riskSummary && (
                <Surface className="grid gap-4 p-5">
                  <div>
                    <h2 className="text-[19px] font-bold text-ink">Distribución de riesgo en tu institución</h2>
                    <p className="text-sm text-muted">
                      Sobre {nf.format(analytics.beneficiaries.total)} beneficiarios en el periodo {activePeriod?.code ?? ""}.
                    </p>
                  </div>

                  <div className="grid gap-2.5">
                    {riskSummary.levels.map((row) => (
                      <div key={row.key} className="grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                        <span className="truncate font-medium text-ink">{row.label}</span>
                        <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.min(100, row.pct)}%`, background: `var(${row.colorVar})` }}
                          />
                        </div>
                        <span className="tnum text-right text-xs font-semibold text-muted">
                          {nf.format(row.count)} ({pctFmt.format(row.pct)}%)
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 border-t border-line pt-3 sm:grid-cols-4">
                    {riskSummary.dimensions.map((dim) => (
                      <div key={dim.key} className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
                        <p className="text-xs font-medium text-muted">{dim.label}</p>
                        <p className="tnum mt-1 text-base font-bold text-ink">
                          {dim.highPct === null ? "Sin datos" : `${pctFmt.format(dim.highPct)}% alto`}
                        </p>
                      </div>
                    ))}
                  </div>
                </Surface>
              )}
            </div>

            <div className="grid min-w-0 gap-5 lg:col-span-5">
              <Surface className="grid gap-4 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[19px] font-bold text-ink">Estado del periodo y cierres</h2>
                    <p className="text-sm text-muted">Calendario institucional y devoluciones.</p>
                  </div>
                  <CalendarClock size={20} aria-hidden className="shrink-0 text-secondary" />
                </div>

                {activePeriod ? (
                  <>
                    <dl className="grid gap-2.5 rounded-xl border border-line bg-surface-2 p-3.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-muted">Estado de tu IES</dt>
                        <dd><StatusDot tone={closureInfo.variant}>{closureInfo.label}</StatusDot></dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-muted">Plazo de notas</dt>
                        <dd className="tnum font-semibold text-ink">{formatDisplayDate(closureInfo.deadline)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-muted">Fichas devueltas</dt>
                        <dd className="tnum font-semibold text-ink">{nf.format(data?.correctionPendingTotal ?? 0)}</dd>
                      </div>
                    </dl>

                    {cutoffs.length > 0 && (
                      <div className="grid gap-2">
                        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Cortes del periodo</h3>
                        <ul className="grid gap-1.5 text-sm">
                          {cutoffs.map((window, idx) => (
                            <li key={`${window.name ?? idx}-${window.startDate}`} className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2">
                              <span className="truncate font-medium text-ink">
                                {window.name ? displayWindowName(window.name) : `Corte ${window.cutoffOrder ?? idx + 1}`}
                              </span>
                              <span className="tnum shrink-0 text-xs text-muted">
                                {formatDisplayDate(window.startDate)} – {formatDisplayDate(window.endDate)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                      {puedeNavegar(usuario, "/cierres") && (
                        <Link to="/cierres" className="btn btn-secondary flex-1 justify-center">
                          Ir a cierres
                        </Link>
                      )}
                      {puedeNavegar(usuario, "/periods") && (
                        <Link to={`/periods?id=${encodeURIComponent(activePeriod.id)}`} className="btn btn-primary flex-1 justify-center">
                          Gestionar periodo
                        </Link>
                      )}
                    </div>
                  </>
                ) : (
                  <EmptyState title="Sin periodo registrado" description="El administrador aún no crea periodos académicos." />
                )}
              </Surface>

              <Surface className="grid gap-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[19px] font-bold text-ink">Resumen de planes de tu IES</h2>
                    <p className="text-sm text-muted">Avance en el periodo {activePeriod?.code ?? ""}.</p>
                  </div>
                  <span className="tnum text-lg font-bold text-ink">{nf.format(planSummary.total)}</span>
                </div>

                <dl className="grid gap-2 text-sm">
                  {[
                    ["En ejecución / aprobados", planSummary.inProgress + planSummary.approved],
                    ["En revisión por Secretaría", planSummary.inReview],
                    ["Informes presentados", planSummary.reportSubmitted],
                    ["Cumplidos", planSummary.completed],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-3.5 py-2.5">
                      <dt className="text-muted">{label}</dt>
                      <dd className="tnum font-bold text-ink">{nf.format(Number(value))}</dd>
                    </div>
                  ))}
                </dl>

                {puedeNavegar(usuario, "/plan-condonacion") && (
                  <Link to="/plan-condonacion" className="btn btn-secondary w-full justify-center">
                    Abrir módulo de planes
                  </Link>
                )}
              </Surface>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
