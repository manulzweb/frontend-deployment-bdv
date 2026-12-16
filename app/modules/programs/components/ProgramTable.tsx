import { Edit, Power } from "lucide-react";
import { StatusBadge } from "~/shared/components/StatusBadge";
import {
  PROGRAM_SCHEDULE_LABELS,
  PROGRAM_STATUS_BADGES,
} from "../constants/programs";
import type { Program } from "../types/program.types";

interface ProgramTableProps {
  programs: Program[];
  isLoading: boolean;
  onEdit: (program: Program) => void;
  onToggleStatus: (program: Program) => void;
}

export function ProgramTable({
  programs,
  isLoading,
  onEdit,
  onToggleStatus,
}: ProgramTableProps) {
  if (isLoading && programs.length === 0) {
    return (
      <div role="status" className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
        Cargando programas académicos...
      </div>
    );
  }

  if (!isLoading && programs.length === 0) {
    return (
      <div role="status" className="rounded-panel border border-line bg-surface p-8 text-center text-muted">
        No se encontraron programas con los filtros actuales.
      </div>
    );
  }

  return (
    <div
      aria-busy={isLoading}
      className="overflow-x-auto rounded-panel border border-line bg-surface"
    >
      <table aria-label="Programas académicos" className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-primary-soft/50 text-xs font-semibold uppercase tracking-wider text-muted">
            <th scope="col" className="px-5 py-3.5">Programa</th>
            <th scope="col" className="px-5 py-3.5">Duración</th>
            <th scope="col" className="px-5 py-3.5">Jornada</th>
            <th scope="col" className="px-5 py-3.5">Beneficiarios</th>
            <th scope="col" className="px-5 py-3.5">Estado</th>
            <th scope="col" className="px-5 py-3.5 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {programs.map((program) => (
            <tr
              key={program.id}
              className={`hover:bg-primary-soft/30 motion-safe:transition-opacity motion-safe:duration-150 ease-out ${isLoading ? "opacity-60" : ""}`}
            >
              <td className="px-5 py-3.5 font-medium text-ink">
                {program.name}
              </td>
              <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                {program.durationSemesters} semestres
              </td>
              <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                {PROGRAM_SCHEDULE_LABELS[program.schedule] ?? program.schedule}
              </td>
              <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                {program.beneficiaryCount}
              </td>
              <td className="px-5 py-3.5 [&>span.rounded-full]:text-ink">
                <StatusBadge
                  status={program.active ? "ACTIVE" : "INACTIVE"}
                  options={PROGRAM_STATUS_BADGES}
                />
              </td>
              <td className="px-5 py-3.5">
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleStatus(program)}
                    title={
                      program.active ? "Desactivar programa" : "Activar programa"
                    }
                    className="inline-flex items-center gap-1.5 rounded-control border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {program.active ? "Desactivar" : "Activar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(program)}
                    title="Editar programa"
                    className="inline-flex items-center gap-1.5 rounded-control bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary hover:opacity-90"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    Editar
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
