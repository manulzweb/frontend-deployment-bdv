import { SORT_FIELDS, type SortField } from "../types/student.types";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "~/shared/ui/primitives";
import { studentTypeLabel } from "../constants/status";
import type { Pagination, Student } from "../types/student.types";
import { formatNumber, groupLetter } from "../utils/format";
import { StudentStatusBadge } from "./StudentStatusBadge";

interface DirectoryProps {
  students: Student[];
  institutionName: (iesId: string) => string;
  programName: (programId: string) => string;
  onOpen: (student: Student) => void;
}

/**
 * Keep the API order when sorting by a field and show its value on each row.
 * Otherwise group students alphabetically by initial.
 */
export function StudentList({ students, institutionName, programName, onOpen, sortBy }: DirectoryProps & { sortBy?: SortField }) {
  const ordered = Boolean(sortBy);
  const sortDetail = (student: Student) => {
    switch (sortBy) {
      case "program": return programName(student.programId);
      case "semester": return `Semestre ${student.currentSemester}.º`;
      case "cohortYear": return `Convocatoria ${student.cohortYear}`;
      default: return null;
    }
  };
  const sorted = ordered ? students : [...students].sort((a, b) => a.fullName.localeCompare(b.fullName, "es", { sensitivity: "base" }));
  const groups: Array<{ letter: string; items: Student[] }> = [];
  for (const student of sorted) {
    const letter = ordered ? "" : groupLetter(student.fullName);
    const last = groups[groups.length - 1];
    if (last?.letter === letter) last.items.push(student);
    else groups.push({ letter, items: [student] });
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      {groups.map((group) => (
        <section key={group.letter} className="min-w-0" aria-label={ordered ? "Resultados ordenados" : `Letra ${group.letter}`}>
          {!ordered && <h2 className="section-label">{group.letter}</h2>}
          <ul className="list-group">
            {group.items.map((student) => (
              <li key={student.id}>
                <button type="button" data-student-row={student.id} aria-label={`Abrir ficha de ${student.fullName}, ${student.documentNumber}`} onClick={() => onOpen(student)}
                  className="list-row press min-h-[68px]">
                  <Avatar name={student.fullName} size={44} />
                  <span className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-3">
                    <span className="block min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold text-ink">{student.fullName}</span>
                      <span className="mt-0.5 block truncate text-[14px] text-muted">
                        <span className="tnum">{student.documentNumber}</span> · {institutionName(student.iesId)}
                      </span>
                      {sortBy && sortBy !== "institution" && (
                        <span className="block truncate text-sm text-muted">{sortDetail(student)}</span>
                      )}
                    </span>
                    <span className="mt-1.5 block shrink-0 sm:mt-0"><StudentStatusBadge status={student.status} /></span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Desktop: semantic table with comfortable density; the name opens the file. */
export function StudentTable({ students, institutionName, programName, onOpen, sortBy, direction, onSort }: DirectoryProps & {
  sortBy?: SortField; direction: "asc" | "desc"; onSort: (field: SortField) => void;
}) {
  // Each directory lists either active students or the rest, never both.
  const typeLabel = studentTypeLabel(students[0]?.status ?? "ACTIVE");
  return (
    <div className="surface min-w-0 overflow-x-auto">
      <table className="w-full table-fixed text-left">
        <caption className="sr-only">{typeLabel}</caption>
        <thead>
          <tr className="border-b border-line text-[13px] font-semibold text-muted">
            <th scope="col" className="w-[28%] xl:w-[26%] px-4 py-2">Estudiante</th>
            {(Object.keys(SORT_FIELDS) as SortField[]).map(field => {
              const selected = sortBy === field;
              const Icon = !selected ? ArrowUpDown : direction === "asc" ? ArrowUp : ArrowDown;
              const width = {
                institution: "xl:w-[21%]", program: "hidden xl:table-cell", semester: "w-[108px] text-right", cohortYear: "w-[132px] text-right",
              }[field];
              return <th key={field} scope="col" className={`px-3 py-2 ${width}`}
                aria-sort={selected ? direction === "asc" ? "ascending" : "descending" : "none"}>
                <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap hover:text-ink" onClick={() => onSort(field)}>
                  {SORT_FIELDS[field]}<Icon size={14} className={selected ? "text-secondary" : ""} aria-hidden />
                </button>
              </th>;
            })}
            <th scope="col" className={`px-3 py-2 ${students[0]?.status === "ACTIVE" ? "w-[116px]" : "w-[196px]"}`}>Estado</th>
            <th scope="col" className="w-10 py-2"><span className="sr-only">Abrir ficha</span></th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id} onClick={() => onOpen(student)}
              className="group cursor-pointer border-b border-line transition-colors last:border-b-0 hover:bg-surface-2">
              <th scope="row" className="px-4 py-3 font-normal">
                <button type="button" data-student-row={student.id} aria-label={`Abrir ficha de ${student.fullName}, ${student.documentNumber}`}
                  onClick={(event) => { event.stopPropagation(); onOpen(student); }}
                  className="flex w-full min-w-0 items-center gap-3 rounded-[12px] text-left">
                  <Avatar name={student.fullName} size={40} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold text-ink">{student.fullName}</span>
                    <span className="tnum block truncate text-[13px] text-muted">{student.documentNumber}</span>
                  </span>
                </button>
              </th>
              <td className="px-3 py-3 text-[15px] text-ink [overflow-wrap:anywhere]">{institutionName(student.iesId)}</td>
              <td className="hidden xl:table-cell px-3 py-3 text-[15px] text-ink [overflow-wrap:anywhere]">{programName(student.programId)}</td>
              <td className="tnum px-3 py-3 text-right text-[15px] text-ink">{student.currentSemester}.º</td>
              <td className="tnum px-3 py-3 text-right text-[15px] text-ink">{student.cohortYear}</td>
              <td className="px-3 py-3 whitespace-nowrap"><StudentStatusBadge status={student.status} /></td>
              <td className="pr-3"><ChevronRight size={18} aria-hidden className="text-muted group-hover:text-ink motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Server pagination: previous / next with the visible range. */
export function Pager({ pagination, shown, onPage, disabled }: {
  pagination: Pagination; shown: number; onPage: (page: number) => void; disabled?: boolean;
}) {
  const { page, totalPages, total, limit } = pagination;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = from + Math.max(shown - 1, 0);
  return (
    <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3">
      <p className="tnum text-[14px] text-muted" aria-live="polite">
        {formatNumber(from)}–{formatNumber(to)} de {formatNumber(total)}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-secondary px-3" disabled={disabled || page <= 1} onClick={() => onPage(page - 1)}
          aria-label="Página anterior">
          <ChevronLeft size={18} aria-hidden /><span className="hidden sm:inline">Anterior</span>
        </button>
        <span className="tnum min-w-[4.5rem] text-center text-[14px] font-semibold text-ink">{page} de {totalPages}</span>
        <button type="button" className="btn btn-secondary px-3" disabled={disabled || page >= totalPages} onClick={() => onPage(page + 1)}
          aria-label="Página siguiente">
          <span className="hidden sm:inline">Siguiente</span><ChevronRight size={18} aria-hidden />
        </button>
      </div>
    </nav>
  );
}
