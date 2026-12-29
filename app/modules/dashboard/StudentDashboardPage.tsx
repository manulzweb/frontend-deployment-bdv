import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import {
  Activity,
  ChartNoAxesColumn,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  ShieldCheck,
  Sprout,
} from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { displayWindowName, formatDisplayDate } from "~/modules/periods/utils/date";
import {
  selfReportService,
  type SelfReportAvailability,
  type SelfReportSummary,
} from "~/modules/self-reports/selfReportService";
import { ErrorState, EmptyState, Skeleton } from "~/shared/ui/primitives";
import {
  formatDate,
  loadPeriods,
  onDataChanged,
  relativeTime,
  upcomingDeadlines,
} from "~/shell/data";
import { CalculationHelp } from "./CalculationHelp";
import { loadCachedDashboardAnalytics, type DashboardAnalytics } from "./dashboardService";
import { SemesterCard } from "./SemesterCard";
import { trackingPath } from "~/modules/student-tracking/views";
import { selectedPeriod, SemesterSelect, useSelectedSemester } from "./SemesterSelect";

const fmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

const RISK_META: Record<
  string,
  { label: string; badge: "green" | "mint" | "yellow" | "red"; dot: string; description: string }
> = {
  MINIMAL: {
    label: "Mínimo",
    badge: "green",
    dot: "var(--chart-2)",
    description: "Tu seguimiento va muy bien. Continúa manteniendo tus hábitos y entregas al día.",
  },
  LOW: {
    label: "Bajo",
    badge: "mint",
    dot: "var(--chart-7)",
    description: "Tu avance es estable. Revisa tus próximos vencimientos para mantener el ritmo.",
  },
  MODERATE: {
    label: "Moderado",
    badge: "yellow",
    dot: "var(--chart-4)",
    description: "Hay señales que vale la pena atender a tiempo. Apóyate en tu institución si lo necesitas.",
  },
  HIGH: {
    label: "Alto",
    badge: "red",
    dot: "var(--chart-5)",
    description: "Tu situación requiere acompañamiento prioritario. Contacta al equipo de la beca en tu institución.",
  },
};

const DIMENSIONS = [
  ["ACADEMIC", "Académico"],
  ["WELLBEING", "Bienestar"],
  ["LIFE_PROJECT", "Proyecto de vida"],
  ["CONDONATION", "Condonación"],
] as const;

function currentRiskKey(byLevel: Record<string, number> | undefined): string | null {
  if (!byLevel) return null;
  for (const key of ["HIGH", "MODERATE", "MEDIUM", "LOW", "MINIMAL"]) {
    if ((byLevel[key] ?? 0) > 0) return key === "MEDIUM" ? "MODERATE" : key;
  }
  return null;
}

function Meter({ value, color }: { value: number | null; color: string }) {
  return (
    <div className="metric-meter">
      <span aria-hidden="true">
        <i
          style={{
            width: `${Math.min(100, Math.max(0, value ?? 0))}%`,
            background: color,
          }}
        />
      </span>
      <b>{value == null ? "Sin datos" : `${fmt.format(value)}%`}</b>
    </div>
  );
}

function StudentRowLink({
  to,
  icon,
  title,
  detail,
  trailing,
}: {
  to: string;
  icon: ReactNode;
  title: string;
  detail: string;
  trailing?: string;
}) {
  return (
    <Link to={to} className="list-row press">
      <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-primary-soft text-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        <span className="block truncate text-[14px] text-muted">{detail}</span>
      </span>
      {trailing && <span className="shrink-0 text-[13px] text-faint">{trailing}</span>}
      <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
    </Link>
  );
}

function StudentKpi({
  icon: Icon,
  title,
  help,
  value,
  detail,
  badge,
  tone,
  onClick,
}: {
  icon: typeof Activity;
  title: string;
  help: string;
  value: string | null;
  detail: string;
  badge?: string;
  tone: "green" | "mint" | "red" | "yellow";
  onClick?: () => void;
}) {
  return (
    <div className={onClick ? "dashboard-kpi-card press" : "dashboard-kpi-card"}>
      <div className="dashboard-kpi-top">
        <span className={`dashboard-kpi-icon dashboard-tone-${tone}`}>
          <Icon size={19} aria-hidden />
        </span>
        {badge && <span className={`dashboard-kpi-badge dashboard-badge-${tone}`}>{badge}</span>}
      </div>
      <span className="dashboard-kpi-copy">
        <span className="flex items-center gap-1">
          {onClick ? (
            <button
              type="button"
              onClick={onClick}
              className="text-left after:absolute after:inset-0 after:rounded-2xl"
            >
              {title}
            </button>
          ) : (
            title
          )}
          <CalculationHelp title={title} description={help} />
        </span>
        <strong data-empty={value == null}>{value ?? "Sin datos"}</strong>
        <small>{detail}</small>
      </span>
    </div>
  );
}

function planDetail({ total, inProgress, pendingReview }: { total: number; inProgress: number; pendingReview: number }) {
  if (!total) return "Aún no tienes planes en este periodo";
  const parts = [inProgress && `${inProgress} en ejecución`, pendingReview && `${pendingReview} en revisión`].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Entra para ver en qué estado está";
}

export function StudentDashboardPage() {
  const usuario = useUsuario();
  const navigate = useNavigate();
  const iesId = usuario?.alcance.tipo === "IES" ? usuario.alcance.iesId : undefined;

  const [periods, setPeriods] = useState<AcademicPeriod[] | null>(null);
  const [periodsError, setPeriodsError] = useState<string | undefined>();
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | undefined>();
  const [availability, setAvailability] = useState<SelfReportAvailability | null>(null);
  const [reports, setReports] = useState<SelfReportSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const { requested, current, period, selectPeriod } = useSelectedSemester(periods);
  // Only the latest request writes the state: a slow answer never replaces the semester chosen after it.
  const request = useRef(0);

  const load = useCallback(
    async (force = false) => {
      const currentRequest = ++request.current;
      setLoading(true);
      setPeriodsError(undefined);
      setAnalyticsError(undefined);
      try {
        const periodList = await loadPeriods(force);
        if (currentRequest !== request.current) return;
        setPeriods(periodList);
        const active = selectedPeriod(periodList, requested);
        const [analyticsRes, availRes, listRes] = await Promise.allSettled([
          loadCachedDashboardAnalytics({ iesId, periodId: active?.id }, force),
          selfReportService.getAvailability(),
          selfReportService.list(1, 5),
        ]);
        if (currentRequest !== request.current) return;
        if (analyticsRes.status === "fulfilled") setAnalytics(analyticsRes.value);
        else setAnalyticsError("No se pudo cargar tu resumen de seguimiento.");
        if (availRes.status === "fulfilled") setAvailability(availRes.value);
        if (listRes.status === "fulfilled") setReports(listRes.value.data);
      } catch (cause) {
        if (currentRequest === request.current) setPeriodsError(cause instanceof Error ? cause.message : "No se pudieron cargar los periodos.");
      } finally {
        if (currentRequest === request.current) setLoading(false);
      }
    },
    [iesId, requested],
  );

  useEffect(() => {
    // The figures of the previous semester never stay under the new one.
    setAnalytics(null);
    void load();
    const unsubscribe = onDataChanged(() => { void load(true); });
    return () => {
      request.current++;
      unsubscribe();
    };
  }, [load]);

  const deadlines = periods ? upcomingDeadlines(periods, 45) : [];
  const riskKey = currentRiskKey(analytics?.risk.byLevel);
  const riskMeta = riskKey ? RISK_META[riskKey] : null;
  // Its trend is not shown on purpose: see docs/autoreporte/historial-emocional-del-estudiante.md
  const lastReport = reports[0] ?? null;

  const selfReportValue = !availability
    ? null
    : availability.status === "AVAILABLE"
      ? "Disponible"
      : availability.status === "ALREADY_SUBMITTED"
        ? "Enviado"
        : availability.status === "NO_OPEN_WINDOW"
          ? "Cerrado"
          : availability.status === "FORM_NOT_READY"
            ? "En preparación"
            : "No habilitado";

  const selfReportDetail = !availability
    ? "Consulta el estado de tu autorreporte"
    : availability.status === "AVAILABLE" && availability.window
      ? `${displayWindowName(availability.window.windowName)} · hasta el ${formatDisplayDate(availability.window.endDate)}`
      : availability.status === "ALREADY_SUBMITTED" && availability.window
        ? `${displayWindowName(availability.window.windowName)} registrado`
        : "Te avisaremos cuando se abra la próxima ventana";

  const selfReportTone: "green" | "mint" | "yellow" | "red" =
    availability?.status === "AVAILABLE"
      ? "green"
      : availability?.status === "ALREADY_SUBMITTED"
        ? "mint"
        : "yellow";

  const trackingStatus = !analytics
    ? null
    : analytics.tracking.total === 0
      ? "Sin ficha"
      : analytics.tracking.closed >= analytics.tracking.total
        ? "Al día"
        : "Pendiente";

  const firstName = usuario?.nombre.trim().split(/\s+/)[0] ?? "";

  return (
    <div className="dashboard-view">
      <h1 className="sr-only">Inicio</h1>
      {firstName && (
        <p className="px-1 text-[15px] text-muted">
          Hola, <strong className="font-semibold text-ink">{firstName}</strong>. Aquí tienes el resumen de tu beca {period && period.id !== current?.id ? `en el semestre ${period.code}` : "para este periodo"}.
        </p>
      )}

      {!!periods?.length && period && <SemesterSelect periods={periods} value={period.id} onChange={selectPeriod} />}

      <section className="dashboard-kpis" aria-label="Resumen de mi beca" aria-busy={loading}>
        {loading && !periods ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : (
          <SemesterCard period={period} error={periodsError} current={period?.id === current?.id} />
        )}

        {loading && !analytics ? (
          Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-40 rounded-xl" />)
        ) : (
          <>
            <StudentKpi
              icon={FileCheck2}
              title="Mi seguimiento"
              help="Indica si tu ficha de seguimiento del semestre elegido ya fue cerrada por tu institución o sigue pendiente."
              value={trackingStatus}
              badge={
                analytics && analytics.tracking.pending > 0
                  ? `${analytics.tracking.pending} pendiente`
                  : undefined
              }
              detail={
                analytics
                  ? `${analytics.tracking.closed} completada · ${analytics.tracking.pending} pendiente`
                  : "Estado de tu ficha del periodo"
              }
              tone={analytics?.tracking.pending ? "yellow" : "green"}
              onClick={() => navigate(trackingPath("notas", requested))}
            />
            <StudentKpi
              icon={ClipboardList}
              title="Mi autorreporte"
              help="Muestra si tienes una ventana de autorreporte abierta para responder en este momento."
              value={selfReportValue}
              badge={availability?.status === "AVAILABLE" ? "Por responder" : undefined}
              detail={selfReportDetail}
              tone={selfReportTone}
              onClick={() => navigate("/autorreporte")}
            />
            <StudentKpi
              icon={Activity}
              title="Mi semáforo"
              help="Es el nivel de alerta calculado con tus notas, asistencia, bienestar, autorreportes y plan de condonación."
              value={riskMeta?.label ?? "Sin evaluar"}
              badge={riskKey === "HIGH" ? "Atención" : undefined}
              detail={
                riskMeta
                  ? "Última evaluación del periodo"
                  : "Aún sin evaluación general"
              }
              tone={riskMeta?.badge ?? "mint"}
            />
            <StudentKpi
              icon={Sprout}
              title="Plan de condonación"
              help="Muestra tus planes de condonación registrados para este periodo y si tienes alguno en revisión."
              value={analytics ? String(analytics.plans.total) : null}
              badge={
                analytics && analytics.plans.pendingReview > 0
                  ? `${analytics.plans.pendingReview} en revisión`
                  : undefined
              }
              detail={
                analytics
                  ? planDetail(analytics.plans)
                  : "Ver mis actividades y avances"
              }
              tone="yellow"
              onClick={() => navigate("/plan-condonacion")}
            />
          </>
        )}
      </section>

      {analyticsError && (
        <ErrorState message={analyticsError} onRetry={() => load(true)} />
      )}

      <div className="analysis-grid">
        <article className="analysis-panel">
          <div className="flex items-center gap-1">
            <h2>Resumen de mi seguimiento</h2>
            <CalculationHelp
              title="Resumen de mi seguimiento"
              description="Reúne tu nota normalizada, asistencia promedio y avance en fichas y autorreportes del semestre elegido."
            />
          </div>
          <p>Así vas con tu beca en {period ? `el periodo ${period.code}` : "el periodo actual"}</p>
          <div className="analysis-body grid gap-4">
            <p>
              <strong>
                {analytics?.tracking.normalizedGrade == null
                  ? "Sin datos"
                  : `${fmt.format(analytics.tracking.normalizedGrade)} / 100`}
              </strong>{" "}
              Nota normalizada del periodo
            </p>
            <div className="analysis-line">
              <b>Asistencia promedio</b>
              <Meter value={analytics?.tracking.attendancePct ?? null} color="var(--chart-7)" />
            </div>
            <div className="analysis-line">
              <b>Avance de ficha de seguimiento</b>
              <Meter
                value={analytics?.tracking.total ? analytics.tracking.completionPct : null}
                color="var(--chart-2)"
              />
            </div>
            <div className="rounded-xl bg-canvas px-4 py-3 text-[14px] text-muted">
              <strong className="font-semibold text-ink">Último autorreporte: </strong>
              {lastReport
                ? `${displayWindowName(lastReport.windowName)}, enviado el ${formatDisplayDate(lastReport.submittedAt)}`
                : "Todavía no has enviado autorreportes."}
            </div>
          </div>
          <Link to="/autorreporte">Ir a mi autorreporte →</Link>
        </article>

        <article className="analysis-panel">
          <div className="flex items-center gap-1">
            <h2>Mi semáforo general</h2>
            <CalculationHelp
              title="Mi semáforo general"
              description="Resume tu nivel de riesgo actual y el estado por cada dimensión evaluada (Académico, Bienestar, Proyecto de vida y Condonación)."
            />
          </div>
          <p>Estado actual de tu acompañamiento</p>
          <div className="analysis-body grid gap-4">
            <div className="flex items-center gap-4 rounded-2xl border border-line bg-canvas/60 p-4">
              <span
                className="grid size-14 shrink-0 place-items-center rounded-full text-white"
                style={{ background: riskMeta?.dot ?? "var(--chart-6)" }}
                aria-hidden
              >
                <ShieldCheck size={26} />
              </span>
              <div className="grid gap-1">
                <strong className="text-[20px] font-bold text-ink">
                  {riskMeta ? `Riesgo ${riskMeta.label}` : "Sin información"}
                </strong>
                <p className="text-[14px] text-muted">
                  {riskMeta?.description ??
                    "Cuando tu institución complete la evaluación del periodo, verás tu estado aquí."}
                </p>
              </div>
            </div>

            <p className="text-[13px] font-medium text-muted">Estado por dimensión</p>
            <div className="analysis-dims">
              {DIMENSIONS.map(([key, label]) => {
                const dimKey = currentRiskKey(analytics?.risk.byDimension[key]);
                const dimMeta = dimKey ? RISK_META[dimKey] : null;
                return (
                  <div key={key}>
                    <small>{label}</small>
                    <b>{dimMeta?.label ?? "Sin datos"}</b>
                  </div>
                );
              })}
            </div>
          </div>
          <Link to="/plan-condonacion">Ver mi plan de condonación →</Link>
        </article>
      </div>

      <div className="dashboard-panels dashboard-panels-bottom">
        <div className="grid grid-cols-1 gap-5">
          <section aria-labelledby="student-deadlines-title">
            <h2 id="student-deadlines-title" className="px-1 pb-2 text-[20px]">
              Próximos vencimientos
            </h2>
            {loading && !periods ? (
              <Skeleton className="h-32 rounded-[20px]" />
            ) : deadlines.length ? (
              <div className="list-group">
                {deadlines.slice(0, 4).map((deadline) => (
                  <StudentRowLink
                    key={deadline.id}
                    to={
                      deadline.kind === "selfReport"
                        ? "/autorreporte"
                        : `/periodos?id=${encodeURIComponent(deadline.period.id)}`
                    }
                    icon={
                      <span className="tnum text-[13px] font-bold">
                        {formatDate(deadline.date, { day: "numeric" })}
                      </span>
                    }
                    title={deadline.label}
                    detail={formatDate(deadline.date, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                    trailing={relativeTime(deadline.date)}
                  />
                ))}
              </div>
            ) : (
              <div className="list-group">
                <EmptyState
                  title="Nada en las próximas semanas"
                  description="No hay fechas próximas por vencer en tu calendario."
                />
              </div>
            )}
          </section>

          <section aria-labelledby="student-actions-title">
            <h2 id="student-actions-title" className="px-1 pb-2 text-[20px]">
              Accesos rápidos
            </h2>
            <div className="list-group">
              <StudentRowLink
                to="/mi-seguimiento"
                icon={<ChartNoAxesColumn size={18} aria-hidden />}
                title="Mi seguimiento"
                detail="Ver mis notas y mi promoción"
              />
              <StudentRowLink
                to="/autorreporte"
                icon={<ClipboardList size={18} aria-hidden />}
                title="Autorreporte"
                detail="Responder la ventana abierta y consultar mi historial"
              />
              <StudentRowLink
                to="/plan-condonacion"
                icon={<Sprout size={18} aria-hidden />}
                title="Plan de condonación"
                detail="Registrar actividades, evidencias y revisar mi avance"
              />
              <StudentRowLink
                to="/periodos"
                icon={<CalendarClock size={18} aria-hidden />}
                title="Periodos académicos"
                detail="Consultar cuándo empieza y termina cada semestre"
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
