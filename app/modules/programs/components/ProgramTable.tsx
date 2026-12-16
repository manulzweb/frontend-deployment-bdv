import { Pencil, Power } from "lucide-react";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { PROGRAM_SCHEDULE_LABELS, PROGRAM_STATUS_BADGES } from "../constants/programs";
import type { PageMeta, Program } from "../types/program.types";

interface ProgramTableProps {
  programs: Program[];
  meta: PageMeta | null;
  isLoading: boolean;
  /** Only users with `ies:configure` see the actions column. */
  canManage: boolean;
  onPageChange: (page: number) => void;
  onEdit: (program: Program) => void;
  onToggleStatus: (program: Program) => void;
}

const cell = "border-b border-line px-3.5 py-2.5 group-last:border-b-0";
const pagerButton =
  "rounded-lg border border-line bg-surface px-2.5 py-[7px] text-xs font-bold text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:font-normal disabled:text-muted disabled:hover:bg-surface";
const formatNumber = (value: number) => value.toLocaleString("es-CO");

function rangeLabel(meta: PageMeta | null, shown: number): string {
  if (!meta || meta.total === 0 || shown === 0) return "0 resultados";
  const from = (meta.page - 1) * meta.limit + 1;
  return `Mostrando ${formatNumber(from)}–${formatNumber(from + shown - 1)} de ${formatNumber(meta.total)}`;
}

export function ProgramTable({
  programs,
  meta,
  isLoading,
  canManage,
  onPageChange,
  onEdit,
  onToggleStatus,
}: ProgramTableProps) {
  const headers = [
    { label: "PROGRAMA", width: "w-[34%]" },
    { label: "DURACIÓN", width: "w-[13%]" },
    { label: "JORNADA", width: "w-[13%]" },
    { label: "BENEFICIARIOS", width: "w-[13%]" },
    { label: "ESTADO", width: "w-[13%]" },
    ...(canManage ? [{ label: "ACCIONES", width: "w-[14%]" }] : []),
  ];
  const page = meta?.page ?? 1;
  const totalPages = meta?.totalPages ?? 0;

  return (
    <section aria-labelledby="programs-table-title" aria-busy={isLoading} className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="p-4">
        <h2 id="programs-table-title" className="text-base text-ink">Listado de programas</h2>
        <p className="mt-0.5 text-[11px] text-muted">
          {meta ? `${formatNumber(meta.total)} programas coinciden con los filtros` : " "}
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              {headers.map((header) => (
                <th
                  key={header.label}
                  scope="col"
                  className={`${header.width} border-b border-line bg-canvas px-3.5 py-2.5 font-sans text-[10px] font-bold tracking-[0.04em] text-muted`}
                >
                  {header.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && programs.length === 0 && (
              <tr>
                <td colSpan={headers.length} className="px-3.5 py-8 text-center text-sm text-muted">
                  Cargando programas académicos...
                </td>
              </tr>
            )}
            {!isLoading && programs.length === 0 && (
              <tr>
                <td colSpan={headers.length} className="px-3.5 py-8 text-center text-sm text-muted">
                  No hay programas que coincidan con los filtros seleccionados.
                </td>
              </tr>
            )}
            {programs.map((program) => (
              <tr key={program.id} className={`group ${isLoading ? "opacity-60" : ""}`}>
                <th scope="row" className={`${cell} font-sans text-xs font-bold text-ink`}>
                  {program.name}
                </th>
                <td className={`${cell} text-xs text-ink`}>
                  {program.durationSemesters} {program.durationSemesters === 1 ? "semestre" : "semestres"}
                </td>
                <td className={`${cell} text-xs text-ink`}>
                  {PROGRAM_SCHEDULE_LABELS[program.schedule] ?? program.schedule}
                </td>
                <td className={`${cell} text-xs text-ink tabular-nums`}>{formatNumber(program.beneficiaryCount)}</td>
                <td className={cell}>
                  <StatusBadge
                    status={program.active ? "ACTIVE" : "INACTIVE"}
                    options={PROGRAM_STATUS_BADGES}
                    withDot
                  />
                </td>
                {canManage && (
                  <td className={`${cell} py-2`}>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Editar ${program.name}`}
                        title="Editar programa"
                        onClick={() => onEdit(program)}
                        className="grid size-8 place-items-center rounded-lg bg-primary-soft text-ink hover:opacity-80"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`${program.active ? "Desactivar" : "Activar"} ${program.name}`}
                        title={program.active ? "Desactivar programa" : "Activar programa"}
                        onClick={() => onToggleStatus(program)}
                        className={`grid size-8 place-items-center rounded-lg hover:opacity-80 ${
                          program.active ? "bg-risk-high/10 text-risk-high" : "bg-secondary-soft text-secondary"
                        }`}
                      >
                        <Power size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <span className="text-xs text-muted">{rangeLabel(meta, programs.length)}</span>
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
