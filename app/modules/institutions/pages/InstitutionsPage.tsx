import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useAppDispatch, useAppSelector } from "~/store/hooks";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { InstitutionFormModal } from "../components/InstitutionFormModal";
import { InstitutionTable } from "../components/InstitutionTable";
import {
  INSTITUTION_STATUS_BADGES,
  INSTITUTION_STATUSES,
} from "../constants/institutionStatus";
import {
  fetchInstitutionById,
  fetchInstitutions,
  setSelectedInstitution,
} from "../store/institutionsSlice";
import { formatContact } from "../utils/contact";
import type {
  Institution,
  InstitutionStatus,
} from "../types/institution.types";

interface InstitutionsPageProps {
  userRole?: "ADMIN" | "OPERADOR_IES";
  userInstitutionId?: string | null;
}

export function InstitutionsPage({
  userRole = "ADMIN",
  userInstitutionId = null,
}: InstitutionsPageProps) {
  const dispatch = useAppDispatch();
  const {
    items: institutions,
    loading: isLoading,
    error: errorMessage,
  } = useAppSelector((state) => state.institutions);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<InstitutionStatus | "">("");

  const [revision, setRevision] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    if (userRole === "OPERADOR_IES") {
      // An operator without an assigned institution must not see any data.
      if (!userInstitutionId) return;
      void dispatch(fetchInstitutionById(userInstitutionId));
      return;
    }

    void dispatch(
      fetchInstitutions({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      }),
    );
  }, [dispatch, search, statusFilter, userRole, userInstitutionId, revision]);

  const handleOpenCreate = () => {
    dispatch(setSelectedInstitution(null));
    setIsModalOpen(true);
  };

  const handleOpenEdit = (institution: Institution) => {
    dispatch(setSelectedInstitution(institution));
    setIsModalOpen(true);
  };

  // The selection stays until the next open, so the form does not change while the dialog animates out.
  const handleCloseModal = () => {
    setIsModalOpen(false);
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
          <p role="status" className="text-muted">Cargando información...</p>
        ) : myInstitution ? (
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-6 shadow-xs">
            <div className="flex items-start justify-between gap-4 [&>span.rounded-full]:text-ink">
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
          <p role="status" className="text-muted">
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
            aria-label="Buscar por nombre o NIT"
            placeholder="Buscar por nombre o NIT..."
            className="w-full rounded-[var(--radius-control)] border border-muted bg-canvas py-2 pr-3.5 pl-10 text-sm text-ink placeholder:text-muted focus:border-secondary"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as InstitutionStatus | "")
          }
          aria-label="Filtrar por estado"
          className="rounded-[var(--radius-control)] border border-muted bg-canvas px-3.5 py-2 text-sm text-ink focus:border-secondary sm:w-48"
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
        <div role="alert" className="rounded-[var(--radius-control)] border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-ink">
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
        onClose={handleCloseModal}
        onSaved={() => setRevision((value) => value + 1)}
        userRole={userRole}
      />
    </section>
  );
}
