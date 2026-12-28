import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  AlertCircle,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  Inbox,
  ShieldCheck,
  Users,
} from "lucide-react";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { PLAN_STATUS_BADGES, planDate } from "~/modules/condonation-plans/constants/status";
import { useBeneficiaries } from "~/modules/condonation-plans/hooks/useBeneficiaries";
import { planService, type CondonationPlan } from "~/modules/condonation-plans/services/planService";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { reportService, reportStatus, reportTypes, type Report } from "~/modules/reports/reportService";
import { formatDateTime } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { EmptyState, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { currentPeriod, loadPeriods, onDataChanged } from "~/shell/data";
import { AnalyticsPanels } from "./AnalyticsPanels";
import { loadCachedDashboardAnalytics, type DashboardAnalytics } from "./dashboardService";
import { RoleKpiCard } from "./RoleKpiCard";
import { formatPct, mergeSupervisorQueue, reportPeriodCode } from "./roleHomeHelpers";

const nf = new Intl.NumberFormat("es-CO");
const pctFmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

const reportStatusLabels: Record<ReturnType<typeof reportStatus>, string> = {
  PENDING: "Pendiente",
  RUNNING: "En proceso",
  READY: "Listo",
  DELIVERED: "Ya descargado",
  FAILED: "Falló",
  EXPIRED: "Vencido",
};

interface QueueState {
  inReviewTotal: number;
  submittedTotal: number;
  items: CondonationPlan[];
}

export function SupervisorHomePage() {
  const usuario = useUsuario();
  const { institutions, nameOf } = useInstitutions(true);
  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [institutions],
  );

  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [periodsLoading, setPeriodsLoading] = useState(true);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [selectedIesId, setSelectedIesId] = useState("");
  const [reload, setReload] = useState(0);

  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [queue, setQueue] = useState<QueueState>({ inReviewTotal: 0, submittedTotal: 0, items: [] });
  const [reports, setReports] = useState<Report[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reqSeq = useRef(0);

  const refreshAll = useCallback(() => setReload((n) => n + 1), []);
  useEffect(() => onDataChanged(refreshAll), [refreshAll]);

  useEffect(() => {
    let active = true;
    setPeriodsLoading(true);
    loadPeriods(reload > 0).then(
      (list) => {
        if (!active) return;
        setPeriods(list);
        setSelectedPeriodId((current) => current || currentPeriod(list)?.id || "");
        setPeriodsLoading(false);
      },
      () => {
        if (active) setPeriodsLoading(false);
      },
    );
    return () => { active = false; };
  }, [reload]);

  const activePeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) ?? currentPeriod(periods),
    [periods, selectedPeriodId],
  );
  const periodId = activePeriod?.id;
  const periodCodes = useMemo(
    () => new Map(periods.map((period) => [period.id, period.code])),
    [periods],
  );

  useEffect(() => {
    if (periodsLoading) return;
    const seq = ++reqSeq.current;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    const iesFilter = selectedIesId || undefined;
    Promise.all([
      loadCachedDashboardAnalytics({ periodId, iesId: iesFilter }, reload > 0),
      planService.page({ status: "IN_REVIEW", periodId, iesId: iesFilter, page: 1, limit: 5 }, controller.signal),
      planService.page({ status: "REPORT_SUBMITTED", periodId, iesId: iesFilter, page: 1, limit: 5 }, controller.signal),
      reportService.list(1, controller.signal).catch(() => null),
    ]).then(
      ([dashboardData, inReviewPage, submittedPage, reportsPage]) => {
        if (controller.signal.aborted || reqSeq.current !== seq) return;
        setAnalytics(dashboardData);
        setQueue({
          inReviewTotal: inReviewPage.meta.total,
          submittedTotal: submittedPage.meta.total,
          items: mergeSupervisorQueue(submittedPage.data, inReviewPage.data, 5),
        });
        setReports(reportsPage ? reportsPage.data.slice(0, 5) : null);
        setLoading(false);
      },
      (cause) => {
        if (controller.signal.aborted || reqSeq.current !== seq) return;
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar los datos de supervisión.");
        setLoading(false);
      },
    );

    return () => controller.abort();
  }, [periodId, selectedIesId, periodsLoading, reload]);

  const queueIds = useMemo(() => queue.items.map((plan) => plan.beneficiaryId), [queue.items]);
  const beneficiaries = useBeneficiaries(queueIds);

  const moderateRisk = (analytics?.risk.byLevel.MODERATE ?? 0) + (analytics?.risk.byLevel.MEDIUM ?? 0);
  const totalPending = queue.inReviewTotal + queue.submittedTotal;

  return (
    <div className="grid min-w-0 gap-6 pb-6">
      <PageHeader
        eyebrow="Supervisión del programa"
        title="Supervisión y seguimiento"
        subtitle="Revisión de planes e informes de condonación, riesgo por institución y exportaciones."
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end">
            {periods.length > 0 && (
              <label className="grid min-w-[150px] gap-1 text-left">
                <span className="text-xs font-semibold text-muted">Periodo</span>
                <select
                  className="input"
                  aria-label="Filtrar por periodo"
                  value={activePeriod?.id ?? ""}
                  onChange={(e) => setSelectedPeriodId(e.target.value)}
                >
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>{p.code}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="grid min-w-[210px] gap-1 text-left">
              <span className="text-xs font-semibold text-muted">Institución</span>
              <select
                className="input"
                aria-label="Filtrar por institución"
                value={selectedIesId}
                onChange={(e) => setSelectedIesId(e.target.value)}
              >
                <option value="">Todas las instituciones</option>
                {sortedInstitutions.map((ies) => (
                  <option key={ies.id} value={ies.id}>{ies.name}</option>
                ))}
              </select>
            </label>
          </div>
        }
      />

      {error && <ErrorState message={error} onRetry={refreshAll} />}

      {loading || periodsLoading ? (
        <div className="grid gap-4">
          <Skeleton className="h-44 rounded-2xl" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, idx) => <Skeleton key={idx} className="h-36 rounded-2xl" />)}
          </div>
        </div>
      ) : (
        <>
          <Surface className="grid gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-bold text-ink">Bandeja prioritaria de revisión</h2>
                <p className="text-sm text-muted">
                  Planes esperando aprobación/rechazo e informes finales por evaluar{activePeriod ? ` · Periodo ${activePeriod.code}` : ""}.
                </p>
              </div>
              {puedeNavegar(usuario, "/plan-condonacion") && (
                <Link to="/plan-condonacion" className="btn btn-secondary">
                  Ver todos los planes
                </Link>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Link
                to="/plan-condonacion?estado=IN_REVIEW"
                className="press flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3.5 transition-colors hover:bg-primary-soft"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
                    <Inbox size={19} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">Planes por aprobar</p>
                    <p className="text-xs text-muted">Propuestas en revisión (IN_REVIEW)</p>
                  </div>
                </div>
                <strong className="tnum text-2xl font-bold text-ink">{nf.format(queue.inReviewTotal)}</strong>
              </Link>

              <Link
                to="/plan-condonacion?estado=REPORT_SUBMITTED"
                className="press flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3.5 transition-colors hover:bg-primary-soft"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-secondary">
                    <ClipboardCheck size={19} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">Informes por evaluar</p>
                    <p className="text-xs text-muted">Informes finales presentados</p>
                  </div>
                </div>
                <strong className="tnum text-2xl font-bold text-ink">{nf.format(queue.submittedTotal)}</strong>
              </Link>
            </div>

            {totalPending === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-muted">
                <ShieldCheck size={18} aria-hidden className="shrink-0 text-secondary" />
                <span>Sin solicitudes pendientes de revisión para los filtros seleccionados.</span>
              </div>
            ) : (
              <ul className="list-group">
                {queue.items.map((plan) => {
                  const student = beneficiaries.get(plan.beneficiaryId);
                  const studentName = student
                    ? student.fullName
                    : student === null
                      ? "Beneficiario no disponible"
                      : "Cargando estudiante…";
                  const planPeriod = periodCodes.get(plan.periodId) ?? "—";
                  return (
                    <li key={plan.id} className="list-row flex-wrap justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold text-ink">{studentName}</p>
                        <p className="mt-0.5 truncate text-[13px] text-muted">
                          {nameOf(plan.iesId)} · Periodo {planPeriod} · {planDate(plan.startDate)} – {planDate(plan.endDate)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={plan.status} options={PLAN_STATUS_BADGES} />
                        <Link
                          to={`/plan-condonacion?beneficiaryId=${encodeURIComponent(plan.beneficiaryId)}`}
                          className="btn btn-secondary min-h-10 px-3 text-sm"
                        >
                          Revisar caso
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Surface>

          {analytics && (
            <>
              <section aria-label="Indicadores globales del programa" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <RoleKpiCard
                  icon={Users}
                  tone="green"
                  title="Beneficiarios activos"
                  value={nf.format(analytics.beneficiaries.active)}
                  badge={`${nf.format(analytics.beneficiaries.total)} totales`}
                  detail={`${analytics.byInstitution.length} IES en alcance`}
                  to={puedeNavegar(usuario, "/beneficiarios") ? "/beneficiarios" : undefined}
                  help="Total de beneficiarios activos dentro del filtro seleccionado."
                />
                <RoleKpiCard
                  icon={FileCheck2}
                  tone="mint"
                  title="Cobertura de seguimiento"
                  value={`${pctFmt.format(analytics.tracking.completionPct)} %`}
                  badge={`${nf.format(analytics.tracking.pending)} pendientes`}
                  detail={`${nf.format(analytics.tracking.closed)} cerradas · ${nf.format(analytics.tracking.pending)} pendientes`}
                  help="Porcentaje de fichas de seguimiento cerradas en el periodo."
                />
                <RoleKpiCard
                  icon={AlertCircle}
                  tone="red"
                  title="Riesgo alto / crítico"
                  value={Object.keys(analytics.risk.byLevel).length ? nf.format(analytics.risk.high) : null}
                  badge={analytics.risk.high > 0 ? "Atención prioritaria" : undefined}
                  detail={
                    Object.keys(analytics.risk.byLevel).length
                      ? `${formatPct(analytics.risk.high, analytics.beneficiaries.total)} · ${nf.format(moderateRisk)} moderados`
                      : "Sin evaluaciones de riesgo"
                  }
                  help="Estudiantes con evaluación general en riesgo alto y moderado."
                />
                <RoleKpiCard
                  icon={ShieldCheck}
                  tone="yellow"
                  title="Planes activos y pendientes"
                  value={nf.format(analytics.plans.total)}
                  badge={`${nf.format(analytics.plans.pendingReview)} por revisar`}
                  detail={`${nf.format(analytics.plans.inProgress)} en ejecución · ${nf.format(analytics.plans.pendingReview)} por revisar`}
                  to={puedeNavegar(usuario, "/plan-condonacion") ? "/plan-condonacion" : undefined}
                  help="Resumen de planes de condonación del periodo."
                />
              </section>

              <AnalyticsPanels data={analytics} />
            </>
          )}

          <Surface className="grid gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-secondary">
                  <FileSpreadsheet size={19} aria-hidden />
                </span>
                <div>
                  <h2 className="text-[19px] font-bold text-ink">Reportes recientes</h2>
                  <p className="text-sm text-muted">Últimas exportaciones disponibles para consulta y descarga.</p>
                </div>
              </div>
              {puedeNavegar(usuario, "/reportes") && (
                <Link to="/reportes" className="btn btn-primary">
                  Ir a Reportes
                </Link>
              )}
            </div>

            {reports === null ? (
              <p className="text-sm text-muted">Consulta tus exportaciones completas desde el módulo de Reportes.</p>
            ) : reports.length === 0 ? (
              <EmptyState
                icon={<FileSpreadsheet size={22} aria-hidden />}
                title="Aún no hay reportes generados"
                description="Solicita exportaciones de cumplimiento, calificaciones, riesgo o planes desde Reportes."
                action={puedeNavegar(usuario, "/reportes") ? <Link to="/reportes" className="btn btn-secondary">Generar reporte</Link> : undefined}
              />
            ) : (
              <ul className="list-group">
                {reports.map((report) => {
                  const status = reportStatus(report);
                  const code = reportPeriodCode(report, periodCodes);
                  const meta = [
                    code ? `Periodo ${code}` : null,
                    report.filters.iesId ? nameOf(report.filters.iesId) : null,
                    formatDateTime(report.createdAt),
                    report.rowCount !== null ? `${nf.format(report.rowCount)} filas` : null,
                  ].filter(Boolean).join(" · ");
                  return (
                    <li key={report.id}>
                      <Link to="/reportes" className="list-row press">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-ink">
                            {reportTypes[report.filters.reportType]}{code ? ` · ${code}` : ""} · {reportStatusLabels[status]}
                          </p>
                          <p className="mt-0.5 truncate text-[13px] text-muted">{meta}</p>
                        </div>
                        <ChevronRight size={17} aria-hidden className="shrink-0 text-faint" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Surface>
        </>
      )}
    </div>
  );
}
