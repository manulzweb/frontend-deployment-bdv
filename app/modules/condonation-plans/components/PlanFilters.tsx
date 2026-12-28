import type { ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { SlidersHorizontal } from "lucide-react";
import { PLAN_STATUS_BADGES } from "../constants/status";
import { PLAN_STATUSES, type PlanStatus } from "../services/planService";

/** The filters chosen from a list; the ones that are typed (year, student) stay outside, on the page. */
export interface PlanListFilters { periodId: string; status: "" | PlanStatus; iesId: string; programId: string }

interface Option { id: string; label: string }

/** "Filtros" button with the lists of the plans page, as in Beneficiarios: each choice applies at once. */
export function PlanFilters({ open, onOpenChange, filters, onChange, onClear, periods, institutions, programs, total }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: PlanListFilters;
  onChange: (patch: Partial<PlanListFilters>) => void;
  onClear: () => void;
  periods: Option[];
  /** Only for users with GLOBAL scope: the others already see just their institution. */
  institutions?: Option[];
  /** Left out for a student, who only sees their own plans. */
  programs?: Option[];
  total: number | null;
}) {
  const active = [filters.periodId, filters.status, filters.iesId, filters.programId].filter(Boolean).length;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger className={`student-filters-trigger btn shrink-0 ${active > 0 ? "btn-primary" : "btn-secondary"}`}>
        <SlidersHorizontal size={18} aria-hidden />Filtros{active > 0 ? ` (${active})` : ""}
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" sideOffset={8} aria-label="Filtros"
        className="popover-surface grid max-h-[min(65dvh,540px)] w-[min(340px,calc(100vw-32px))] gap-4 overflow-y-auto p-4!">
        <h2 className="text-lg">Filtros</h2>
        <div className="grid gap-4">
          <FilterSelect id="plan-filter-period" label="Periodo" all="Todos los periodos" value={filters.periodId}
            onChange={(periodId) => onChange({ periodId })}>
            {periods.map((period) => <option key={period.id} value={period.id}>{period.label}</option>)}
          </FilterSelect>
          <FilterSelect id="plan-filter-status" label="Estado" all="Todos los estados" value={filters.status}
            onChange={(status) => onChange({ status: status as PlanListFilters["status"] })}>
            {PLAN_STATUSES.map((status) => <option key={status} value={status}>{PLAN_STATUS_BADGES[status].label}</option>)}
          </FilterSelect>
          {institutions && (
            <FilterSelect id="plan-filter-ies" label="Universidad" all="Todas las universidades" value={filters.iesId}
              onChange={(iesId) => onChange({ iesId, programId: "" })}>
              {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.label}</option>)}
            </FilterSelect>
          )}
          {programs && (
            <FilterSelect id="plan-filter-program" label="Programa" all="Todos los programas" value={filters.programId}
              onChange={(programId) => onChange({ programId })}>
              {programs.map((program) => <option key={program.id} value={program.id}>{program.label}</option>)}
            </FilterSelect>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button type="button" className="btn btn-ghost" disabled={!active} onClick={onClear}>Limpiar</button>
          <button type="button" className="btn btn-primary" onClick={() => onOpenChange(false)}>
            {total === null ? "Ver resultados" : `Ver ${total} plan${total === 1 ? "" : "es"}`}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FilterSelect({ id, label, all, value, onChange, children }: {
  id: string; label: string; all: string; value: string; onChange: (value: string) => void; children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <select id={id} className="input" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{all}</option>
        {children}
      </select>
    </div>
  );
}
