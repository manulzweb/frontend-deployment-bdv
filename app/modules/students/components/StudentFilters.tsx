import type { ReactNode } from "react";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { STUDENT_STATUS_BADGES, STUDENT_STATUSES } from "../constants/status";
import type { StudentFilterValues, StudentStatus } from "../types/student.types";
import {
  positiveNumericInputProps,
  sanitizePositiveNumericText,
} from "~/shared/utils/numericInput";

export const fieldClassName =
  "w-full rounded-lg border border-line bg-surface px-2.5 py-[9px] text-[13px] text-ink";

interface StudentFiltersProps {
  filters: StudentFilterValues;
  institutions: Institution[];
  /** Operators only see their own IES, so the IES filter is hidden for them. */
  showInstitutionFilter: boolean;
  onChange: (filters: StudentFilterValues) => void;
  onClear: () => void;
}

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={className}>
      <span className="mb-[5px] block text-xs font-bold text-ink">{label}</span>
      {children}
    </label>
  );
}

export function StudentFilters({ filters, institutions, showInstitutionFilter, onChange, onClear }: StudentFiltersProps) {
  const set = <K extends keyof StudentFilterValues>(key: K, value: StudentFilterValues[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <section aria-labelledby="student-filters-title" className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3.5 flex justify-between gap-3">
        <div>
          <h2 id="student-filters-title" className="text-base text-ink">Filtros de búsqueda</h2>
          <p className="mt-0.5 text-xs text-muted">Combina criterios para encontrar estudiantes específicos.</p>
        </div>
        <button type="button" onClick={onClear} className="self-start text-xs font-bold text-success-ink hover:underline">
          Limpiar filtros
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Field label="Buscar estudiante" className="col-span-2">
          <input
            type="search"
            className={fieldClassName}
            placeholder="Nombre o documento"
            maxLength={150}
            value={filters.search}
            onChange={(e) => set("search", e.target.value)}
          />
        </Field>
        {showInstitutionFilter && (
          <Field label="Universidad">
            <select className={fieldClassName} value={filters.iesId} onChange={(e) => set("iesId", e.target.value)}>
              <option value="">Todas</option>
              {institutions.map((ies) => (
                <option key={ies.id} value={ies.id}>{ies.name}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Estado">
          <select
            className={fieldClassName}
            value={filters.status}
            onChange={(e) => set("status", e.target.value as StudentStatus | "")}
          >
            <option value="">Todos</option>
            {STUDENT_STATUSES.map((status) => (
              <option key={status} value={status}>{STUDENT_STATUS_BADGES[status].label}</option>
            ))}
          </select>
        </Field>
        <Field label="Año de convocatoria">
          <input
            type="number"
            min={1900}
            max={9999}
            step={1}
            {...positiveNumericInputProps({ allowDecimal: false })}
            className={fieldClassName}
            placeholder="Ej. 2026"
            value={filters.cohortYear}
            onChange={(e) =>
              set(
                "cohortYear",
                sanitizePositiveNumericText(e.target.value, {
                  allowDecimal: false,
                }),
              )
            }
          />
        </Field>
      </div>
    </section>
  );
}
