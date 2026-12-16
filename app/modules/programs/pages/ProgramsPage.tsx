import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ChevronRight, Plus } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { institutionService } from "~/modules/institutions/services/institutionService";
import { ApiError } from "~/shared/api/httpClient";
import { ProgramFilters } from "../components/ProgramFilters";
import { ProgramFormModal } from "../components/ProgramFormModal";
import { ProgramStatsCards } from "../components/ProgramStatsCards";
import { ProgramStatusModal } from "../components/ProgramStatusModal";
import { ProgramTable } from "../components/ProgramTable";
import { EMPTY_PROGRAM_FILTERS, PROGRAMS_PAGE_SIZE } from "../constants/programs";
import { programService } from "../services/programService";
import type { PageMeta, Program, ProgramFilterValues, ProgramFilters as ProgramQuery, ProgramStats } from "../types/program.types";

const SEARCH_DEBOUNCE_MS = 350;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function toQuery(institutionId: string, filters: ProgramFilterValues, page: number): ProgramQuery {
  return {
    iesId: institutionId,
    search: filters.search.trim() || undefined,
    schedule: filters.schedule || undefined,
    active: filters.status === "" ? undefined : filters.status === "ACTIVE",
    page,
    limit: PROGRAMS_PAGE_SIZE,
  };
}

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

interface ProgramsPageProps {
  institutionId: string;
}

/** HU-02: academic programs of one IES (`/instituciones/:id/programas`). */
export function ProgramsPage({ institutionId }: ProgramsPageProps) {
  const user = useUsuario();
  // Creating, editing and (de)activating need `ies:configure`; the backend enforces it too.
  const canManage = Boolean(user?.permisos.includes("ies:configurar"));

  const [institutionName, setInstitutionName] = useState<string | null>(null);
  const [institutionMissing, setInstitutionMissing] = useState(false);

  const [filters, setFilters] = useState<ProgramFilterValues>(EMPTY_PROGRAM_FILTERS);
  const debouncedFilters = useDebouncedValue(filters, SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);

  const [programs, setPrograms] = useState<Program[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [stats, setStats] = useState<ProgramStats | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Bumped on every opening so the modals remount with an empty form.
  const [formSession, setFormSession] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editedProgram, setEditedProgram] = useState<Program | null>(null);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [toggledProgram, setToggledProgram] = useState<Program | null>(null);

  useEffect(() => {
    let cancelled = false;
    institutionService.getById(institutionId).then(
      (ies) => {
        if (!cancelled) setInstitutionName(ies.name);
      },
      (error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) setInstitutionMissing(true);
        // Other errors: the name falls back to the one embedded in each program.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [institutionId]);

  useEffect(() => {
    const controller = new AbortController();
    programService.getStats(institutionId, controller.signal).then(
      (data) => setStats(data),
      () => {
        // The cards stay at "—"; the list reports the error.
      },
    );
    return () => controller.abort();
  }, [institutionId, revision]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setErrorMessage(null);
    programService
      .getAll(toQuery(institutionId, debouncedFilters, page), controller.signal)
      .then((result) => {
        // A page past the end (e.g. after deactivating the last row with a filter) goes back one.
        if (result.data.length === 0 && result.meta.page > 1) {
          setPage(Math.max(1, result.meta.totalPages));
          return;
        }
        setPrograms(result.data);
        setMeta(result.meta);
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setPrograms([]);
        setMeta(null);
        setIsLoading(false);
        setErrorMessage(errorText(error, "No se pudieron cargar los programas académicos."));
      });
    return () => controller.abort();
  }, [institutionId, debouncedFilters, page, revision]);

  const displayName = institutionName ?? programs[0]?.ies.name ?? "Institución";

  const handleFiltersChange = useCallback((next: ProgramFilterValues) => {
    setFilters(next);
    setPage(1);
  }, []);

  const openForm = (program: Program | null) => {
    setFeedback(null);
    setEditedProgram(program);
    setFormSession((value) => value + 1);
    setIsFormOpen(true);
  };

  const openStatus = (program: Program) => {
    setFeedback(null);
    setToggledProgram(program);
    setFormSession((value) => value + 1);
    setIsStatusOpen(true);
  };

  if (institutionMissing) {
    return (
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 pt-2 pb-12">
        <div role="alert" className="rounded-xl border border-line bg-surface p-8 text-center">
          <h1 className="mb-1.5 text-2xl text-ink">Institución no encontrada</h1>
          <p className="text-[13px] text-muted">La institución que buscas no existe o no está dentro de tu alcance.</p>
          <Link to="/instituciones" className="mt-4 inline-block text-sm font-bold text-secondary hover:underline">
            Volver a instituciones
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 pt-2 pb-12">
      <nav aria-label="Ruta de navegación">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <li>
            <Link to="/instituciones" className="hover:text-ink hover:underline">Instituciones</Link>
          </li>
          <li aria-hidden="true"><ChevronRight size={12} /></li>
          <li className="max-w-[40ch] truncate">{displayName}</li>
          <li aria-hidden="true"><ChevronRight size={12} /></li>
          <li aria-current="page" className="font-bold text-ink">Programas</li>
        </ol>
      </nav>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="mb-1.5 text-[30px] text-ink">Programas académicos</h1>
          <p className="text-[13px] text-muted">
            {displayName} · Oferta de programas vinculados a la beca.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openForm(null)}
            className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:opacity-90 sm:self-auto"
          >
            <Plus size={16} aria-hidden="true" />
            Nuevo programa
          </button>
        )}
      </div>

      {feedback && (
        <p role="status" className="rounded-[10px] border border-secondary/30 bg-secondary-soft px-4 py-3 text-sm text-ink">
          {feedback}
        </p>
      )}

      {errorMessage && (
        <p role="alert" className="rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-4 py-3 text-sm text-risk-high">
          {errorMessage}
        </p>
      )}

      <ProgramStatsCards stats={stats} />

      <ProgramFilters
        filters={filters}
        onChange={handleFiltersChange}
        onClear={() => handleFiltersChange(EMPTY_PROGRAM_FILTERS)}
      />

      <ProgramTable
        programs={programs}
        meta={meta}
        isLoading={isLoading}
        canManage={canManage}
        onPageChange={setPage}
        onEdit={openForm}
        onToggleStatus={openStatus}
      />

      {canManage && (
        <>
          <ProgramFormModal
            key={`form-${formSession}`}
            isOpen={isFormOpen}
            onClose={() => setIsFormOpen(false)}
            onSuccess={(saved) => {
              setFeedback(
                editedProgram
                  ? `Programa "${saved.name}" actualizado correctamente.`
                  : `Programa "${saved.name}" creado correctamente.`,
              );
              setRevision((value) => value + 1);
            }}
            institutionId={institutionId}
            institutionName={displayName}
            program={editedProgram}
          />

          <ProgramStatusModal
            key={`status-${formSession}`}
            isOpen={isStatusOpen}
            onClose={() => setIsStatusOpen(false)}
            onSuccess={(updated) => {
              setFeedback(
                updated.active
                  ? `Programa "${updated.name}" activado correctamente.`
                  : `Programa "${updated.name}" desactivado correctamente.`,
              );
              setRevision((value) => value + 1);
            }}
            program={toggledProgram}
          />
        </>
      )}
    </div>
  );
}
