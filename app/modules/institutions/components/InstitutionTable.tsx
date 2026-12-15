import { Link } from "react-router";
import { BookOpen, Edit, SlidersHorizontal } from "lucide-react";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { INSTITUTION_STATUS_BADGES } from "../constants/institutionStatus";
import type { Institution } from "../types/institution.types";
import { formatContact } from "../utils/contact";

interface InstitutionTableProps {
  institutions: Institution[];
  isLoading: boolean;
  onEdit: (institution: Institution) => void;
}

export function InstitutionTable({
  institutions,
  isLoading,
  onEdit,
}: InstitutionTableProps) {
  if (isLoading && institutions.length === 0) {
    return (
      <div role="status" className="rounded-[var(--radius-panel)] border border-line bg-surface p-8 text-center text-muted">
        Cargando instituciones...
      </div>
    );
  }

  if (!isLoading && institutions.length === 0) {
    return (
      <div role="status" className="rounded-[var(--radius-panel)] border border-line bg-surface p-8 text-center text-muted">
        No se encontraron instituciones con los filtros actuales.
      </div>
    );
  }

  return (
    <div
      aria-busy={isLoading}
      className="overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-surface"
    >
      <table aria-label="Instituciones de educación superior" className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-primary-soft/50 text-xs font-semibold uppercase tracking-wider text-muted">
            <th scope="col" className="px-5 py-3.5">Nombre</th>
            <th scope="col" className="px-5 py-3.5">NIT</th>
            <th scope="col" className="px-5 py-3.5">Contacto</th>
            <th scope="col" className="px-5 py-3.5">Estado</th>
            <th scope="col" className="px-5 py-3.5 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {institutions.map((institution) => (
            <tr
              key={institution.id}
              className={`hover:bg-primary-soft/30 motion-safe:transition-opacity motion-safe:duration-150 ease-out ${isLoading ? "opacity-60" : ""}`}
            >
              <td className="px-5 py-3.5 font-medium text-ink">
                {institution.name}
              </td>
              <td className="px-5 py-3.5 text-muted">{institution.taxId}</td>
              <td className="px-5 py-3.5 text-muted">{formatContact(institution.contactInfo)}</td>
              <td className="px-5 py-3.5 [&>span.rounded-full]:text-ink">
                <StatusBadge
                  status={institution.status}
                  options={INSTITUTION_STATUS_BADGES}
                />
              </td>
              <td className="px-5 py-3.5">
                <div className="flex items-center justify-end gap-2">
                  <Link
                    to={`/instituciones/${institution.id}/programas`}
                    title="Ver programas"
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Programas
                  </Link>
                  <Link
                    to={`/instituciones/${institution.id}/modelo`}
                    title="Configurar modelo de calificación"
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Modelo
                  </Link>
                  <button
                    type="button"
                    onClick={() => onEdit(institution)}
                    title="Editar institución"
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary hover:opacity-90"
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
