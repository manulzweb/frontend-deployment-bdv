import { useRemembered } from "~/shared/useRemembered";
import { DIMENSION_LABELS, INDICATORS } from "~/modules/follow-ups/constants/tracking";
import { indicatorValueLabel } from "~/modules/follow-ups/utils/tracking";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { formatDateTime } from "~/modules/students/utils/format";
import { FilterField, FilterSelect } from "~/shared/ui/FilterPanel";
import { useHistory } from "../hooks/useHistory";
import { historyService, type WellbeingEntry, type WellbeingFilters } from "../services/historyService";
import { wellbeingSeries } from "../utils/historySeries";
import { HistoryPanels } from "./HistoryPanels";
import { HistoryView, filtersClassName } from "./HistoryView";

const NO_FILTERS: WellbeingFilters = { periodId: "", dimension: "", indicator: "", from: "", to: "" };
const DIMENSIONS = (["WELLBEING", "LIFE_PROJECT"] as const).map((value) => ({ value, label: DIMENSION_LABELS[value] }));

const AXIS = { min: 1, max: 5, step: 1 };

/** Wellbeing and life project indicators of every period, one line per indicator by registration date. */
export function WellbeingHistory({ studentId, periods }: { studentId: string; periods: AcademicPeriod[] }) {
  const [filters, setFilters] = useRemembered(`history:${studentId}/wellbeing`, NO_FILTERS);
  const change = (next: Partial<WellbeingFilters>) => setFilters((current) => ({ ...current, ...next }));
  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const state = useHistory<WellbeingEntry>(JSON.stringify([studentId, filters]), (signal) =>
    historyService.wellbeing(studentId, filters, signal), !invalidRange);
  const periodCode = (id: string) => periods.find((period) => period.id === id)?.code ?? "no disponible";
  const filtered = Object.values(filters).some(Boolean);
  const indicators = INDICATORS.filter((item) => !filters.dimension || item.dimension === filters.dimension);

  return (
    <div className="grid gap-4">
      <div className={filtersClassName}>
        <FilterSelect label="Periodo" value={filters.periodId} onChange={(periodId) => change({ periodId })}
          options={periods.map((item) => ({ value: item.id, label: item.code }))} />
        {/* An indicator belongs to one dimension: changing the dimension clears it. */}
        <FilterSelect label="Dimensión" value={filters.dimension} onChange={(dimension) => change({ dimension, indicator: "" })} options={DIMENSIONS} />
        <div className="grid sm:col-span-2">
          <FilterSelect label="Indicador" value={filters.indicator} onChange={(indicator) => change({ indicator })}
            options={indicators.map((item) => ({ value: item.key, label: item.title }))} />
        </div>
        <FilterField label="Desde">
          <input type="date" className="input" value={filters.from} max={filters.to || undefined} onChange={(event) => change({ from: event.target.value })} />
        </FilterField>
        <FilterField label="Hasta">
          <input type="date" className="input" value={filters.to} min={filters.from || undefined} onChange={(event) => change({ to: event.target.value })} />
        </FilterField>
        {filtered && <button type="button" className="btn btn-secondary w-fit" onClick={() => setFilters(NO_FILTERS)}>Limpiar filtros</button>}
      </div>
      {invalidRange ? (
        <p role="alert" className="text-[13px] text-danger">La fecha inicial no puede ser posterior a la fecha final.</p>
      ) : (
        <HistoryView state={state} label="Historial de bienestar" chart={(items) => <WellbeingCharts items={items} periodCode={periodCode} />} empty={filtered
          ? { title: "Sin coincidencias", description: "Ningún indicador coincide con los filtros." }
          : { title: "Sin indicadores de bienestar", description: "Aparecerán aquí cuando el operador los registre en la ficha." }}>
          {(item) => (
            <div className="grid gap-1 text-[13px] [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-[15px] font-semibold text-ink">{INDICATORS.find((known) => known.key === item.indicator)?.title ?? item.indicator}</p>
                <p className="text-muted">{formatDateTime(item.createdAt)}</p>
              </div>
              <p className="text-muted">
                <span className="font-semibold text-ink">{indicatorValueLabel(item)}</span>
                {" "}· {DIMENSION_LABELS[item.dimension]} · Periodo {periodCode(item.periodId)} · Medición {item.cycle}
              </p>
              {item.notes && <p className="text-ink">{item.notes}</p>}
              {item.updatedAt !== item.createdAt && <p className="text-muted">Última actualización: {formatDateTime(item.updatedAt)}</p>}
            </div>
          )}
        </HistoryView>
      )}
    </div>
  );
}

function WellbeingCharts({ items, periodCode }: { items: WellbeingEntry[]; periodCode: (id: string) => string }) {
  const series = wellbeingSeries(items, periodCode);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <p className="text-[13px] text-muted">
        De 1 a 5: más alto es mejor.{items.some(({ scale }) => scale === "LEVEL") && " Bajo se ubica en 1, Medio en 3 y Alto en 5."}
      </p>
      {series.length ? <HistoryPanels series={series} axis={AXIS} />
        : <p className="text-[14px] text-muted">Estos registros son de un formato anterior y no se pueden graficar. Consúltalos en el detalle.</p>}
    </div>
  );
}
