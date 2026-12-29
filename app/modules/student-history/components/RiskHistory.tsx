import { useRemembered } from "~/shared/useRemembered";
import type { RiskAssessment, RiskDimension } from "~/modules/risk/services/riskService";
import { DIMENSION_LABELS, TREND_LABELS, toRiskLevel } from "~/modules/risk/utils/risk";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { RISK_DOT_CLASSES, RISK_LABELS } from "~/modules/students/constants/risk";
import { formatDateTime } from "~/modules/students/utils/format";
import { FilterSelect } from "~/shared/ui/FilterPanel";
import { useHistory } from "../hooks/useHistory";
import { historyService } from "../services/historyService";
import { RISK_AXIS, riskSeries } from "../utils/historySeries";
import { HistoryPanels } from "./HistoryPanels";
import { HistoryView, filtersClassName } from "./HistoryView";

const DIMENSIONS = (Object.keys(DIMENSION_LABELS) as RiskDimension[]).map((value) => ({ value, label: DIMENSION_LABELS[value] }));

const AXIS = { min: 1, max: RISK_AXIS.length, step: 1, format: (value: number) => RISK_AXIS[value - 1] ?? "" };

/** Every level the engine calculated, one line per dimension. */
export function RiskHistory({ studentId, periods }: { studentId: string; periods: AcademicPeriod[] }) {
  const [periodId, setPeriodId] = useRemembered(`history:${studentId}/risk-period`, "");
  const [dimension, setDimension] = useRemembered<RiskDimension | "">(`history:${studentId}/risk-dimension`, "");
  const state = useHistory<RiskAssessment>([studentId, periodId, dimension].join("|"), (signal) =>
    historyService.risk(studentId, { periodId: periodId || undefined, dimension: dimension || undefined }, signal));
  const periodCode = (id: string) => periods.find((period) => period.id === id)?.code ?? "no disponible";
  const filtered = Boolean(periodId || dimension);

  return (
    <div className="grid gap-4">
      <div className={filtersClassName}>
        <FilterSelect label="Periodo" value={periodId} onChange={setPeriodId} options={periods.map((item) => ({ value: item.id, label: item.code }))} />
        <FilterSelect label="Dimensión" value={dimension} onChange={setDimension} options={DIMENSIONS} />
      </div>
      <HistoryView state={state} label="Historial de riesgo" chart={(items) => <HistoryPanels series={riskSeries(items, periodCode)} axis={AXIS} />} empty={filtered
        ? { title: "Sin coincidencias", description: "Ninguna evaluación coincide con los filtros." }
        : { title: "Sin evaluaciones de riesgo", description: "Aparecerán aquí cuando el motor evalúe al estudiante." }}>
        {(item) => {
          const level = toRiskLevel(item.level);
          return (
            <div className="grid gap-1 text-[13px]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-[15px] font-semibold text-ink">{DIMENSION_LABELS[item.dimension]}</p>
                <p className="text-muted">{formatDateTime(item.calculatedAt)}</p>
              </div>
              <p className="flex flex-wrap items-center gap-x-1.5 text-muted">
                <span aria-hidden className={`size-2 rounded-full ${RISK_DOT_CLASSES[level]}`} />
                <span className="font-semibold text-ink">{RISK_LABELS[level]}</span>
                {item.trend && <span>· Tendencia: {TREND_LABELS[item.trend]}</span>}
                <span>· Periodo {periodCode(item.periodId)}</span>
              </p>
            </div>
          );
        }}
      </HistoryView>
    </div>
  );
}
