import type { CondonationPlan } from "~/modules/condonation-plans/services/planService";
import type { AcademicPeriod, PeriodIesConfig } from "~/modules/periods/types/period.types";
import type { Report } from "~/modules/reports/reportService";
import type { DashboardAnalytics } from "./dashboardService";

export interface OperatorPlanSummary {
  total: number;
  draft: number;
  rejected: number;
  inReview: number;
  approved: number;
  inProgress: number;
  reportSubmitted: number;
  completed: number;
  other: number;
  actionRequiredCount: number;
  actionablePlans: CondonationPlan[];
}

export interface RiskLevelRow {
  key: "HIGH" | "MODERATE" | "LOW" | "MINIMAL" | "NO_DATA";
  label: string;
  count: number;
  pct: number;
  colorVar: string;
}

export interface RiskDimensionSummary {
  key: "ACADEMIC" | "WELLBEING" | "LIFE_PROJECT" | "CONDONATION";
  label: string;
  highCount: number;
  evaluatedCount: number;
  highPct: number | null;
}

const pctFormatter = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

export function formatPct(numerator: number, denominator: number): string {
  if (!denominator) return "0 %";
  return `${pctFormatter.format((numerator * 100) / denominator)} %`;
}

/** Clasifica y resume los planes de una IES, priorizando rechazados sobre borradores para la acción del operador. */
export function summarizeOperatorPlans(plans: ReadonlyArray<CondonationPlan>, actionableLimit = 5): OperatorPlanSummary {
  const counts = {
    draft: 0,
    rejected: 0,
    inReview: 0,
    approved: 0,
    inProgress: 0,
    reportSubmitted: 0,
    completed: 0,
    other: 0,
  };
  const actionable: CondonationPlan[] = [];

  for (const plan of plans) {
    switch (plan.status) {
      case "DRAFT":
        counts.draft++;
        actionable.push(plan);
        break;
      case "REJECTED":
        counts.rejected++;
        actionable.push(plan);
        break;
      case "IN_REVIEW":
        counts.inReview++;
        break;
      case "APPROVED":
        counts.approved++;
        break;
      case "IN_PROGRESS":
        counts.inProgress++;
        break;
      case "REPORT_SUBMITTED":
        counts.reportSubmitted++;
        break;
      case "COMPLETED":
        counts.completed++;
        break;
      default:
        counts.other++;
        break;
    }
  }

  actionable.sort((a, b) => {
    if (a.status !== b.status) return a.status === "REJECTED" ? -1 : 1;
    return b.startDate.localeCompare(a.startDate);
  });

  return {
    ...counts,
    total: plans.length,
    actionRequiredCount: counts.draft + counts.rejected,
    actionablePlans: actionable.slice(0, actionableLimit),
  };
}

/** Estado de cierre y fecha límite efectiva de la IES en el periodo seleccionado. */
export function iesClosureStatusInfo(
  period: AcademicPeriod | null,
  config: PeriodIesConfig | null,
): { label: string; variant: "neutral" | "warning" | "success" | "danger"; deadline: string | null } {
  if (!period) return { label: "Sin periodo activo", variant: "neutral", deadline: null };
  const deadline = config?.extendedDeadline ?? period.gradeDeadline;
  if (config?.closed || period.status === "CLOSED") {
    return { label: "Cierre completado", variant: "neutral", deadline };
  }
  if (config?.closureRequestedAt) {
    return { label: "Cierre solicitado · en revisión", variant: "warning", deadline };
  }
  if (period.status === "OPEN") {
    return { label: "Periodo abierto", variant: "success", deadline };
  }
  return { label: "Periodo programado", variant: "neutral", deadline };
}

/** Resume los niveles de riesgo y el porcentaje de riesgo alto por dimensión para la institución. */
export function buildOperatorRiskSummary(
  risk: DashboardAnalytics["risk"],
  totalBeneficiaries: number,
): { levels: RiskLevelRow[]; dimensions: RiskDimensionSummary[] } {
  const high = risk.byLevel.HIGH ?? 0;
  const moderate = (risk.byLevel.MODERATE ?? 0) + (risk.byLevel.MEDIUM ?? 0);
  const low = risk.byLevel.LOW ?? 0;
  const minimal = risk.byLevel.MINIMAL ?? 0;
  const classified = high + moderate + low + minimal;
  const noData = Math.max(0, totalBeneficiaries - classified);

  const safePct = (count: number) => (totalBeneficiaries > 0 ? (count * 100) / totalBeneficiaries : 0);
  const levels: RiskLevelRow[] = [
    { key: "HIGH", label: "Riesgo alto", count: high, pct: safePct(high), colorVar: "--chart-5" },
    { key: "MODERATE", label: "Riesgo moderado", count: moderate, pct: safePct(moderate), colorVar: "--chart-4" },
    { key: "LOW", label: "Riesgo bajo", count: low, pct: safePct(low), colorVar: "--chart-7" },
    { key: "MINIMAL", label: "Riesgo mínimo", count: minimal, pct: safePct(minimal), colorVar: "--chart-2" },
    { key: "NO_DATA", label: "Sin información", count: noData, pct: safePct(noData), colorVar: "--chart-6" },
  ];

  const dimensionDefs: Array<[RiskDimensionSummary["key"], string]> = [
    ["ACADEMIC", "Académico"],
    ["WELLBEING", "Bienestar"],
    ["LIFE_PROJECT", "Proyecto de vida"],
    ["CONDONATION", "Condonación"],
  ];

  const dimensions: RiskDimensionSummary[] = dimensionDefs.map(([key, label]) => {
    const entries = risk.byDimension[key] ?? {};
    const evaluatedCount = Object.entries(entries).reduce(
      (sum, [level, value]) => sum + (level === "NO_DATA" ? 0 : value),
      0,
    );
    const highCount = entries.HIGH ?? 0;
    return {
      key,
      label,
      highCount,
      evaluatedCount,
      highPct: evaluatedCount > 0 ? (highCount * 100) / evaluatedCount : null,
    };
  });

  return { levels, dimensions };
}

/**
 * Combina la bandeja prioritaria del Supervisor (`REPORT_SUBMITTED` e `IN_REVIEW`) manteniendo
 * visibilidad de ambas colas y priorizando los informes presentados para evaluación.
 */
export function mergeSupervisorQueue(
  submitted: ReadonlyArray<CondonationPlan>,
  inReview: ReadonlyArray<CondonationPlan>,
  limit = 5,
): CondonationPlan[] {
  const seen = new Set<string>();
  const combined: CondonationPlan[] = [];
  const maxLen = Math.max(submitted.length, inReview.length);

  for (let i = 0; i < maxLen && combined.length < limit; i++) {
    const sub = submitted[i];
    if (sub && !seen.has(sub.id)) {
      seen.add(sub.id);
      combined.push(sub);
    }
    if (combined.length >= limit) break;
    const rev = inReview[i];
    if (rev && !seen.has(rev.id)) {
      seen.add(rev.id);
      combined.push(rev);
    }
  }

  return combined;
}

/** Resuelve el código de periodo de un reporte a partir de sus filtros. */
export function reportPeriodCode(report: Report, periodCodes: ReadonlyMap<string, string>): string | null {
  if (!report.filters.periodId) return null;
  return periodCodes.get(report.filters.periodId) ?? null;
}
