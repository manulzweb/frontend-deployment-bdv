import { ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "~/shared/ui/primitives";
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
 * Phones: Contacts-style list grouped by initial. The page is ordered alphabetically on screen;
 * each row shows the essentials and opens the full file (progressive disclosure).
 */
export function StudentList({ students, institutionName, onOpen }: DirectoryProps) {
  const sorted = [...students].sort((a, b) => a.fullName.localeCompare(b.fullName, "es", { sensitivity: "base" }));
  const groups: Array<{ letter: string; items: Student[] }> = [];
  for (const student of sorted) {
    const letter = groupLetter(student.fullName);
    const last = groups[groups.length - 1];
    if (last?.letter === letter) last.items.push(student);
    else groups.push({ letter, items: [student] });
  }
  return (
    <div className="grid gap-5">
      {groups.map((group) => (
        <section key={group.letter} aria-label={`Letra ${group.letter}`}>
          <h2 className="section-label">{group.letter}</h2>
          <ul className="list-group">
            {group.items.map((student) => (
              <li key={student.id}>
                <button type="button" data-student-row={student.id} onClick={() => onOpen(student)}
                  className="list-row press min-h-[68px]">
                  <Avatar name={student.fullName} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold text-ink">{student.fullName}</span>
                    <span className="mt-0.5 block truncate text-[14px] text-muted">{institutionName(student.iesId)}</span>
                    <span className="mt-1 block"><StudentStatusBadge status={student.status} /></span>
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
export function StudentTable({ students, institutionName, programName, onOpen }: DirectoryProps) {
  return (
    <div className="surface overflow-hidden">
      <table className="w-full table-fixed text-left">
        <caption className="sr-only">Estudiantes beneficiarios</caption>
        <thead>
          <tr className="border-b border-line text-[13px] font-semibold text-muted">
            <th scope="col" className="w-[27%] px-5 py-3">Estudiante</th>
            <th scope="col" className="w-[20%] px-3 py-3">Institución</th>
            <th scope="col" className="w-[19%] px-3 py-3">Programa</th>
            <th scope="col" className="w-[8%] px-3 py-3 text-right">Semestre</th>
            <th scope="col" className="w-[10%] px-3 py-3 text-right">Convocatoria</th>
            <th scope="col" className="w-[16%] px-5 py-3">Estado</th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id} onClick={() => onOpen(student)}
              className="cursor-pointer border-b border-line transition-colors last:border-b-0 hover:bg-surface-2">
              <th scope="row" className="px-5 py-3 font-normal">
                <button type="button" data-student-row={student.id}
                  onClick={(event) => { event.stopPropagation(); onOpen(student); }}
                  className="flex w-full min-w-0 items-center gap-3 rounded-[12px] text-left">
                  <Avatar name={student.fullName} size={40} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold text-ink">{student.fullName}</span>
                    <span className="tnum block truncate text-[13px] text-muted">{student.documentNumber}</span>
                  </span>
                </button>
              </th>
              <td className="truncate px-3 py-3 text-[15px] text-ink">{institutionName(student.iesId)}</td>
              <td className="truncate px-3 py-3 text-[15px] text-ink">{programName(student.programId)}</td>
              <td className="tnum px-3 py-3 text-right text-[15px] text-ink">{student.currentSemester}.º</td>
              <td className="tnum px-3 py-3 text-right text-[15px] text-ink">{student.cohortYear}</td>
              <td className="px-5 py-3"><StudentStatusBadge status={student.status} /></td>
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
    <nav aria-label="Paginación" className="flex items-center justify-between gap-3">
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
