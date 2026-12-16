import { Clock, Eye, FileText } from "lucide-react";
import { RiskBadge } from "./RiskBadge";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { daysSince, formatDaysAgo, formatNumber, getInitials } from "../utils/format";
import type { Pagination, Student } from "../types/student.types";

interface StudentsTableProps {
  students: Student[];
  pagination: Pagination | null;
  isLoading: boolean;
  nameOf: (id: string) => string;
  onPageChange: (page: number) => void;
  onView: (student: Student) => void;
  /** Opens the follow-up form; until it exists the button renders disabled. */
  onNewFollowUp?: (student: Student) => void;
}

const headers = [
  { label: "RIESGO", width: "w-[12%]" },
  { label: "ESTUDIANTE", width: "w-[24%]" },
  { label: "CONVOCATORIA", width: "w-[9%]" },
  { label: "UNIVERSIDAD", width: "w-[18%]" },
  { label: "SEMESTRE", width: "w-[7%]" },
  { label: "ESTADO", width: "w-[11%]" },
  { label: "ÚLTIMO SEGUIMIENTO", width: "w-[11%]" },
  { label: "ACCIONES", width: "w-[8%]" },
];

/** From this many days without a follow-up the date is shown as overdue (red, with a clock). */
const FOLLOW_UP_OVERDUE_DAYS = 12;

function LastFollowUp({ value }: { value?: string | null }) {
  const days = value ? daysSince(value) : null;
  if (days === null) return <span className="text-xs text-muted">Sin registro</span>;
  if (days >= FOLLOW_UP_OVERDUE_DAYS) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-risk-high">
        <Clock size={13} aria-hidden="true" />
        {formatDaysAgo(days)}
        <span className="sr-only"> (seguimiento vencido)</span>
      </span>
    );
  }
  return <span className="whitespace-nowrap text-xs text-muted">{formatDaysAgo(days)}</span>;
}

const cell = "border-b border-line px-3.5 py-2.5 group-last:border-b-0";
const pagerButton =
  "rounded-lg border border-line bg-surface px-2.5 py-[7px] text-xs font-bold text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:font-normal disabled:text-muted disabled:hover:bg-surface";

function rangeLabel(pagination: Pagination | null, shown: number): string {
  if (!pagination || pagination.total === 0 || shown === 0) return "0 resultados";
  const from = (pagination.page - 1) * pagination.limit + 1;
  const to = from + shown - 1;
  return `Mostrando ${formatNumber(from)}–${formatNumber(to)} de ${formatNumber(pagination.total)}`;
}

export function StudentsTable({ students, pagination, isLoading, nameOf, onPageChange, onView, onNewFollowUp }: StudentsTableProps) {
  const page = pagination?.page ?? 1;
  const totalPages = pagination?.totalPages ?? 0;

  return (
    <section aria-labelledby="students-table-title" aria-busy={isLoading} className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="p-4">
        <h2 id="students-table-title" className="text-base text-ink">Listado de estudiantes</h2>
        <p className="mt-0.5 text-[11px] text-muted">
          {pagination ? `${formatNumber(pagination.total)} estudiantes coinciden con los filtros` : " "}
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              {headers.map((h) => (
                <th
                  key={h.label}
                  scope="col"
                  className={`${h.width} border-b border-line bg-canvas px-3.5 py-2.5 font-sans text-[10px] font-bold tracking-[0.04em] text-muted`}
                >
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && students.length === 0 && (
              <tr>
                <td colSpan={headers.length} className="px-3.5 py-8 text-center text-sm text-muted">
                  Cargando estudiantes...
                </td>
              </tr>
            )}
            {!isLoading && students.length === 0 && (
              <tr>
                <td colSpan={headers.length} className="px-3.5 py-8 text-center text-sm text-muted">
                  No hay estudiantes que coincidan con los filtros seleccionados.
                </td>
              </tr>
            )}
            {students.map((s) => (
              <tr key={s.id} className={`group ${isLoading ? "opacity-60" : ""}`}>
                <td className={cell}><RiskBadge level={s.risk?.overall} /></td>
                <th scope="row" className={`${cell} font-sans font-normal`}>
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-[30px] flex-none place-items-center rounded-full bg-secondary-soft text-[10px] font-bold text-secondary">
                      {getInitials(s.fullName)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-ink">{s.fullName}</span>
                      <span className="block truncate text-[10px] text-muted">
                        Doc. {s.documentNumber} · {s.email}
                      </span>
                    </span>
                  </div>
                </th>
                <td className={`${cell} text-xs text-ink`}>{s.cohortYear}</td>
                <td className={`${cell} text-xs font-bold text-ink`}>{nameOf(s.iesId)}</td>
                <td className={`${cell} text-xs text-ink`}>{s.currentSemester}.º</td>
                <td className={cell}><StudentStatusBadge status={s.status} /></td>
                <td className={cell}><LastFollowUp value={s.lastFollowUpAt} /></td>
                <td className={`${cell} py-2`}>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      aria-label={`Ver detalle de ${s.fullName}`}
                      onClick={() => onView(s)}
                      className="grid size-8 place-items-center rounded-lg bg-secondary-soft text-secondary hover:opacity-80"
                    >
                      <Eye size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Nuevo seguimiento de ${s.fullName}`}
                      title={onNewFollowUp ? undefined : "Registro de seguimientos disponible próximamente"}
                      disabled={!onNewFollowUp}
                      onClick={() => onNewFollowUp?.(s)}
                      className="grid size-8 place-items-center rounded-lg border border-line bg-surface text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-surface"
                    >
                      <FileText size={15} aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <span className="text-xs text-muted">{rangeLabel(pagination, students.length)}</span>
        <nav aria-label="Paginación" className="flex items-center gap-2">
          <button type="button" className={pagerButton} disabled={isLoading || page <= 1} onClick={() => onPageChange(page - 1)}>
            Anterior
          </button>
          <span className="text-xs text-muted">
            Página {totalPages === 0 ? 0 : page} de {totalPages}
          </span>
          <button type="button" className={pagerButton} disabled={isLoading || page >= totalPages} onClick={() => onPageChange(page + 1)}>
            Siguiente
          </button>
        </nav>
      </div>
    </section>
  );
}
