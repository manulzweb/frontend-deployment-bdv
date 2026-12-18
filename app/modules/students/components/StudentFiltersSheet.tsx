import type { Institution } from "~/modules/institutions/types/institution.types";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { SlidersHorizontal } from "lucide-react";
import type { Program } from "../services/beneficiaryService";
import type { StudentDirectoryFilters } from "../types/student.types";
import { plural } from "../utils/format";


export function StudentFiltersSheet({ open, onOpenChange, filters, onChange, onClear, institutions, showInstitution,
  programs, programsLoading, programScopeReady, total }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: StudentDirectoryFilters;
  onChange: (patch: Partial<StudentDirectoryFilters>) => void;
  onClear: () => void;
  institutions: Institution[];
  /** Only users with GLOBAL scope choose the IES; an IES operator already sees only theirs. */
  showInstitution: boolean;
  programs: Program[];
  programsLoading: boolean;
  /** False while a GLOBAL user has not chosen the IES the programs depend on. */
  programScopeReady: boolean;
  total: number | null;
}) {
  const active = [filters.iesId, filters.programId, filters.cohortYear].filter(Boolean).length;
  const cohortInvalid = filters.cohortYear !== "" && (!/^\d{4}$/.test(filters.cohortYear) || Number(filters.cohortYear) < 1900);

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger className="student-filters-trigger btn btn-primary fixed right-5 bottom-[calc(var(--tab-bar-h)+var(--safe-bottom)+24px)] z-30 shadow-lg lg:right-8 lg:bottom-7">
        <SlidersHorizontal size={18} aria-hidden />Filtros{active > 0 ? " (" + active + ")" : ""}
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={10} aria-label="Filtros"
        className="popover-surface grid max-h-[min(65dvh,540px)] w-[min(340px,calc(100vw-32px))] gap-4 overflow-y-auto p-4!">
      <h2 className="text-lg">Filtros</h2>
      <div className="grid gap-4">
        {showInstitution && (
          <div>
            <label htmlFor="filter-ies" className="field-label">Institución (IES)</label>
            <select id="filter-ies" className="input" value={filters.iesId}
              onChange={(event) => onChange({ iesId: event.target.value, programId: "" })}>
              <option value="">Todas las instituciones</option>
              {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="filter-program" className="field-label">Programa académico</label>
          <select id="filter-program" className="input" value={filters.programId}
            disabled={!programScopeReady || programsLoading}
            aria-describedby={programScopeReady ? undefined : "filter-program-hint"}
            onChange={(event) => onChange({ programId: event.target.value })}>
            <option value="">{programsLoading ? "Cargando programas…" : "Todos los programas"}</option>
            {programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
          </select>
          {!programScopeReady && <p id="filter-program-hint" className="field-hint">Elige primero una institución.</p>}
        </div>
        <div>
          <label htmlFor="filter-cohort" className="field-label">Convocatoria (año)</label>
          <input id="filter-cohort" className="input tnum" inputMode="numeric" maxLength={4} placeholder="Ej. 2025"
            value={filters.cohortYear} aria-invalid={cohortInvalid}
            aria-describedby={cohortInvalid ? "filter-cohort-error" : undefined}
            onChange={(event) => onChange({ cohortYear: event.target.value.replace(/\D/g, "").slice(0, 4) })} />
          {cohortInvalid && <p id="filter-cohort-error" className="field-error">Escribe un año entre 1900 y 9999.</p>}
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="btn btn-ghost" disabled={!active} onClick={onClear}>Limpiar</button>
        <button type="button" className="btn btn-primary" disabled={cohortInvalid} onClick={() => onOpenChange(false)}>
          {total === null ? "Ver resultados" : "Ver " + plural(total, "resultado")}
        </button>
      </div>
      </PopoverContent>
    </Popover>
  );
}
