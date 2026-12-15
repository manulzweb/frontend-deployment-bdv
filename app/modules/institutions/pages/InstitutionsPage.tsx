import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { InstitutionFormModal } from "../components/InstitutionFormModal";
import { InstitutionTable } from "../components/InstitutionTable";
import {
  INSTITUTION_STATUS_BADGES,
  INSTITUTION_STATUSES,
} from "../constants/institutionStatus";
import { formatContact } from "../utils/contact";
import { institutionService } from "../services/institutionService";
import type {
  Institution,
  InstitutionStatus,
} from "../types/institution.types";

interface InstitutionsPageProps {
  /** Temporary until wired to the auth state from hu-23-autenticacion */
  userRole?: "ADMIN" | "OPERADOR_IES";
  userInstitutionId?: string | null;
}

export function InstitutionsPage({
  userRole = "ADMIN",
  userInstitutionId = null,
}: InstitutionsPageProps) {
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<InstitutionStatus | "">("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedInstitution, setSelectedInstitution] =
    useState<Institution | null>(null);

  const fetchInstitutions = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      if (userRole === "OPERADOR_IES") {
        // An operator without an assigned institution must not see any data.
        if (!userInstitutionId) {
          setInstitutions([]);
          return;
        }
        const single = await institutionService.getById(userInstitutionId);
        setInstitutions([single]);
      } else {
        const data = await institutionService.getAll({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
        });
        setInstitutions(data);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudieron cargar las instituciones.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, userRole, userInstitutionId]);

  useEffect(() => {
    fetchInstitutions();
  }, [fetchInstitutions]);

  const handleOpenCreate = () => {
    setSelectedInstitution(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (institution: Institution) => {
    setSelectedInstitution(institution);
    setIsModalOpen(true);
  };

  // Restricted view for the IES operator
  if (userRole === "OPERADOR_IES") {
    // Only show the institution whose id matches the operator's assigned one.
    const myInstitution = userInstitutionId
      ? institutions.find((item) => item.id === userInstitutionId)
      : undefined;

    return (
      <section className="mx-auto max-w-4xl space-y-6 p-6">
        <h1>Mi Institución</h1>
        {!userInstitutionId ? (
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-8 text-center">
            <p className="font-medium text-ink">
              No tienes una institución asignada.
            </p>
            <p className="mt-1 text-sm text-muted">
              Contacta a un administrador del programa para obtener acceso.
            </p>
          </div>
        ) : isLoading ? (
          <p className="text-muted">Cargando información...</p>
        ) : myInstitution ? (
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-6 shadow-xs">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-ink">{myInstitution.name}</h2>
                <p className="mt-1 text-sm text-muted">
                  NIT: {myInstitution.taxId}
                </p>
                <p className="mt-1 text-sm text-muted">
                  Contacto: {formatContact(myInstitution.contactInfo)}
                </p>
              </div>
              <StatusBadge
                status={myInstitution.status}
                options={INSTITUTION_STATUS_BADGES}
              />
            </div>
          </div>
        ) : (
          <p className="text-muted">
            {errorMessage || "No se encontró la información de tu institución."}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1>Instituciones de Educación Superior</h1>
          <p className="mt-1 text-sm text-muted">
            Administra el directorio de universidades vinculadas al programa.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-opacity hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Nueva institución
        </button>
      </header>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-line bg-surface p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o NIT..."
            className="w-full rounded-[var(--radius-control)] border border-line bg-canvas py-2 pr-3.5 pl-10 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as InstitutionStatus | "")
          }
          aria-label="Filtrar por estado"
          className="rounded-[var(--radius-control)] border border-line bg-canvas px-3.5 py-2 text-sm text-ink focus:border-secondary focus:outline-none sm:w-48"
        >
          <option value="">Todos los estados</option>
          {INSTITUTION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {INSTITUTION_STATUS_BADGES[status].label}
            </option>
          ))}
        </select>
      </div>

      {errorMessage && (
        <div className="rounded-[var(--radius-control)] border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-risk-high">
          {errorMessage}
        </div>
      )}

      <InstitutionTable
        institutions={institutions}
        isLoading={isLoading}
        onEdit={handleOpenEdit}
      />

      <InstitutionFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchInstitutions}
        institution={selectedInstitution}
      />
    </section>
  );
}
