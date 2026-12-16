import type { ReactNode } from "react";
import { PROGRAM_SCHEDULES, PROGRAM_SCHEDULE_LABELS, PROGRAM_STATUS_BADGES } from "../constants/programs";
import type { ProgramFilterValues } from "../types/program.types";

const fieldClassName =
  "w-full rounded-lg border border-line bg-surface px-2.5 py-[9px] text-[13px] text-ink";

function FilterField({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={className}>
      <span className="mb-[5px] block text-[11px] font-bold text-ink">{label}</span>
      {children}
    </label>
  );
}

interface ProgramFiltersProps {
  filters: ProgramFilterValues;
  onChange: (filters: ProgramFilterValues) => void;
  onClear: () => void;
}

export function ProgramFilters({ filters, onChange, onClear }: ProgramFiltersProps) {
  const set = <K extends keyof ProgramFilterValues>(key: K, value: ProgramFilterValues[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <section aria-labelledby="program-filters-title" className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3.5 flex justify-between gap-3">
        <div>
          <h2 id="program-filters-title" className="text-base text-ink">Filtros de búsqueda</h2>
          <p className="mt-0.5 text-[11px] text-muted">Combina criterios para encontrar programas específicos.</p>
        </div>
        <button type="button" onClick={onClear} className="self-start text-[11px] font-bold text-secondary hover:underline">
          Limpiar filtros
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <FilterField label="Buscar programa" className="col-span-2">
          <input
            type="search"
            className={fieldClassName}
            placeholder="Nombre del programa"
            maxLength={150}
            value={filters.search}
            onChange={(event) => set("search", event.target.value)}
          />
        </FilterField>
        <FilterField label="Jornada">
          <select
            className={fieldClassName}
            value={filters.schedule}
            onChange={(event) => set("schedule", event.target.value as ProgramFilterValues["schedule"])}
          >
            <option value="">Todas</option>
            {PROGRAM_SCHEDULES.map((schedule) => (
              <option key={schedule} value={schedule}>{PROGRAM_SCHEDULE_LABELS[schedule]}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Estado">
          <select
            className={fieldClassName}
            value={filters.status}
            onChange={(event) => set("status", event.target.value as ProgramFilterValues["status"])}
          >
            <option value="">Todos</option>
            <option value="ACTIVE">{PROGRAM_STATUS_BADGES.ACTIVE.label}</option>
            <option value="INACTIVE">{PROGRAM_STATUS_BADGES.INACTIVE.label}</option>
          </select>
        </FilterField>
      </div>
    </section>
  );
}
