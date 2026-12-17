import type { Institution } from "~/modules/institutions/types/institution.types";
import { BottomSheet } from "~/shared/ui/Sheet";
import { STUDENT_STATUS_BADGES, STUDENT_STATUSES } from "../constants/status";
import type { Program } from "../services/beneficiaryService";
import type { StudentDirectoryFilters } from "../types/student.types";
import { plural } from "../utils/format";

/**
 * Directory filters in an accessible sheet. Every change applies at once (the list behind
 * updates), so the footer only offers to clear them or to see the results.
 */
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
  const active = [filters.iesId, filters.programId, filters.status, filters.cohortYear].filter(Boolean).length;
  const cohortInvalid = filters.cohortYear !== "" && !/^\d{4}$/.test(filters.cohortYear);

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Filtros"
      description="Los resultados se actualizan mientras eliges."
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button type="button" className="btn btn-secondary" disabled={active === 0} onClick={onClear}>Limpiar filtros</button>
          <button type="button" className="btn btn-primary" onClick={() => onOpenChange(false)}>
            {total === null ? "Ver resultados" : `Ver ${plural(total, "resultado")}`}
          </button>
        </div>
      }>
      <div className="grid gap-5">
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
            aria-describedby="filter-program-hint"
            onChange={(event) => onChange({ programId: event.target.value })}>
            <option value="">{programsLoading ? "Cargando programas…" : "Todos los programas"}</option>
            {programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
          </select>
          {!programScopeReady && <p id="filter-program-hint" className="field-hint">Elige primero una institución.</p>}
        </div>
        <div>
          <label htmlFor="filter-status" className="field-label">Estado</label>
          <select id="filter-status" className="input" value={filters.status}
            onChange={(event) => onChange({ status: event.target.value as StudentDirectoryFilters["status"] })}>
            <option value="">Todos los estados</option>
            {STUDENT_STATUSES.map((status) => <option key={status} value={status}>{STUDENT_STATUS_BADGES[status].label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="filter-cohort" className="field-label">Convocatoria (año)</label>
          <input id="filter-cohort" className="input tnum" inputMode="numeric" maxLength={4} placeholder="Ej. 2025"
            value={filters.cohortYear} aria-invalid={cohortInvalid}
            aria-describedby={cohortInvalid ? "filter-cohort-error" : undefined}
            onChange={(event) => onChange({ cohortYear: event.target.value.replace(/\D/g, "").slice(0, 4) })} />
          {cohortInvalid && <p id="filter-cohort-error" className="field-error">Escribe el año con cuatro cifras.</p>}
        </div>
      </div>
    </BottomSheet>
  );
}
