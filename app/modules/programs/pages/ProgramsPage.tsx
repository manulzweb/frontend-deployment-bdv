import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Plus, Search } from "lucide-react";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { ProgramFormModal } from "../components/ProgramFormModal";
import { ProgramStatusModal } from "../components/ProgramStatusModal";
import { ProgramTable } from "../components/ProgramTable";
import { programService } from "../services/programService";
import type { Program } from "../types/program.types";

const SEARCH_DEBOUNCE_MS = 350;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

interface ProgramsPageProps {
  institutionId: string;
}

export function ProgramsPage({ institutionId }: ProgramsPageProps) {
  const [programs, setPrograms] = useState<Program[]>([]);
  const { nameOf } = useInstitutions();
  const [revision, setRevision] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [selectedProgram, setSelectedProgram] = useState<Program | null>(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [programToToggle, setProgramToToggle] = useState<Program | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setErrorMessage(null);
    programService
      .listForInstitution({
        iesId: institutionId,
        search: debouncedSearch.trim() || undefined,
        active: statusFilter === "" ? undefined : statusFilter === "true",
      })
      .then((list) => {
        if (active) setPrograms(list);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los programas académicos.",
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, institutionId, statusFilter, revision]);

  const handleOpenCreate = () => {
    setFeedbackMessage(null);
    setSelectedProgram(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (program: Program) => {
    setFeedbackMessage(null);
    setSelectedProgram(program);
    setIsFormModalOpen(true);
  };

  return (
    <section className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <Link to="/instituciones" className="text-sm text-muted hover:text-ink">
          ← Volver a instituciones
        </Link>
      </div>

      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1>Programas académicos</h1>
          <p className="mt-1 text-sm text-muted">
            {programs[0]?.iesId === institutionId ? programs[0].ies.name : nameOf(institutionId)} ·{" "}
            Administra la oferta de programas de la institución.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-opacity duration-150 ease-out hover:opacity-90 motion-reduce:transition-none"
        >
          <Plus className="h-4 w-4" />
          Nuevo programa
        </button>
      </header>

      <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={150}
            aria-label="Buscar por nombre del programa"
            placeholder="Buscar por nombre del programa..."
            className="w-full rounded-control border border-muted bg-canvas py-2 pr-3.5 pl-10 text-sm text-ink placeholder:text-muted focus:border-secondary"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as "" | "true" | "false")
          }
          aria-label="Filtrar por estado"
          className="rounded-control border border-muted bg-canvas px-3.5 py-2 text-sm text-ink focus:border-secondary sm:w-48"
        >
          <option value="">Todos los estados</option>
          <option value="true">Activos</option>
          <option value="false">Inactivos</option>
        </select>
      </div>

      {feedbackMessage && (
        <div role="status" className="rounded-control border border-secondary/30 bg-secondary-soft px-4 py-3 text-sm text-ink">
          {feedbackMessage}
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-ink">
          {errorMessage}
        </div>
      )}

      <ProgramTable
        programs={programs}
        isLoading={isLoading}
        onEdit={handleOpenEdit}
        onToggleStatus={(program) => {
          setFeedbackMessage(null);
          setProgramToToggle(program);
          setIsStatusModalOpen(true);
        }}
      />

      <ProgramFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSuccess={() => {
          setFeedbackMessage(
            selectedProgram
              ? "Programa actualizado correctamente."
              : "Programa creado correctamente.",
          );
          setRevision(value => value + 1);
        }}
        institutionId={institutionId}
        program={selectedProgram}
      />

      <ProgramStatusModal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        onSuccess={() => {
          setFeedbackMessage(
            programToToggle?.active
              ? "Programa desactivado correctamente."
              : "Programa activado correctamente.",
          );
          setRevision(value => value + 1);
        }}
        program={programToToggle}
      />
    </section>
  );
}
