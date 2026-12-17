import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { SearchX, SlidersHorizontal, UserPlus, Users } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { EmptyState, ErrorState, PageHeader, SearchField, Skeleton } from "~/shared/ui/primitives";
import { StudentDetailDrawer } from "../components/StudentDetailDrawer";
import { Pager, StudentList, StudentTable } from "../components/StudentDirectory";
import { StudentFiltersSheet } from "../components/StudentFiltersSheet";
import { isStudentStatus, STUDENT_STATUS_BADGES, STUDENTS_PAGE_SIZE } from "../constants/status";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { usePrograms } from "../hooks/usePrograms";
import { studentService } from "../services/studentService";
import type { Student, StudentDirectoryFilters, StudentListResponse } from "../types/student.types";
import { errorText } from "../utils/errors";
import { plural } from "../utils/format";

const SEARCH_DEBOUNCE_MS = 300;

/**
 * URL contract shared with the dashboard and the command palette:
 * `q` search · `status` · `iesId` · `programId` · `cohortYear` · `page` · `ver` (open file).
 */
type ParamKey = "q" | "status" | "iesId" | "programId" | "cohortYear" | "page" | "ver";

function readFilters(params: URLSearchParams): StudentDirectoryFilters {
  const status = params.get("status");
  const cohortYear = params.get("cohortYear") ?? "";
  return {
    iesId: params.get("iesId") ?? "",
    programId: params.get("programId") ?? "",
    status: isStudentStatus(status) ? status : "",
    cohortYear: /^\d{0,4}$/.test(cohortYear) ? cohortYear : "",
  };
}

export function StudentsPage() {
  const usuario = useUsuario();
  const isGlobal = usuario?.alcance.tipo === "GLOBAL";
  const scopeIesId = usuario && usuario.alcance.tipo !== "GLOBAL" ? usuario.alcance.iesId ?? "" : "";
  const canManage = usuario?.permisos.includes("estudiantes:gestionar") ?? false;
  const isDesktop = useIsDesktop();

  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const filters = readFilters(params);
  const pageParam = Number(params.get("page"));
  const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const verId = params.get("ver");

  const update = useCallback((patch: Partial<Record<ParamKey, string | null>>) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [setParams]);

  // Instant search: the field answers every keystroke, the URL and the request follow 300 ms later.
  const [search, setSearch] = useState(q);
  const lastWritten = useRef(q);
  useEffect(() => {
    if (q !== lastWritten.current) { lastWritten.current = q; setSearch(q); }
  }, [q]);
  useEffect(() => {
    const value = search.trim().slice(0, 150);
    if (value === q) return;
    const timer = setTimeout(() => { lastWritten.current = value; update({ q: value, page: null }); }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, q, update]);

  const { institutions, nameOf } = useInstitutions();
  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")), [institutions],
  );

  const [filtersOpen, setFiltersOpen] = useState(false);
  // Program names (desktop table) and the program filter share one cached catalog.
  const programIesId = isGlobal ? filters.iesId : scopeIesId;
  const programScopeReady = !isGlobal || Boolean(filters.iesId);
  const { programs, programName, loading: programsLoading } =
    usePrograms(programIesId, Boolean(usuario) && (isDesktop || filtersOpen || Boolean(filters.programId)));

  const [result, setResult] = useState<StudentListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const cohortYear = /^\d{4}$/.test(filters.cohortYear) && Number(filters.cohortYear) >= 1900 ? Number(filters.cohortYear) : undefined;
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    studentService.getAll({
      search: q || undefined,
      iesId: (isGlobal ? filters.iesId : scopeIesId) || undefined,
      programId: filters.programId || undefined,
      status: filters.status || undefined,
      cohortYear,
      page,
      limit: STUDENTS_PAGE_SIZE,
    }, controller.signal).then(
      (response) => {
        if (controller.signal.aborted) return;
        // A page past the end (records removed, shared link): fall back to the last page.
        if (response.pagination.totalPages > 0 && page > response.pagination.totalPages) {
          update({ page: String(response.pagination.totalPages) });
          return;
        }
        setResult(response);
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(cause, "No se pudieron cargar los estudiantes."));
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [q, isGlobal, scopeIesId, filters.iesId, filters.programId, filters.status, cohortYear, page, revision, update]);

  // File panel driven by `?ver=`; the last id stays mounted while the panel animates out.
  const [shownId, setShownId] = useState<string | null>(verId);
  useEffect(() => { if (verId) setShownId(verId); }, [verId]);
  const scrollBeforeOpen = useRef<number | null>(null);
  const openStudent = (student: Student) => {
    scrollBeforeOpen.current = window.scrollY;
    update({ ver: student.id });
  };
  const closeStudent = () => {
    const id = verId;
    update({ ver: null });
    requestAnimationFrame(() => {
      if (scrollBeforeOpen.current !== null) window.scrollTo({ top: scrollBeforeOpen.current });
      scrollBeforeOpen.current = null;
      if (id) document.querySelector<HTMLElement>(`[data-student-row="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    });
  };
  const handleUpdated = (updated: Student) => {
    setResult((current) => current && {
      ...current,
      data: current.data.map((student) => (student.id === updated.id ? updated : student)),
    });
    setRevision((value) => value + 1);
  };

  const activeFilters = [isGlobal && filters.iesId, filters.programId, filters.status, filters.cohortYear].filter(Boolean).length;
  const clearAll = () => {
    setSearch("");
    lastWritten.current = "";
    update({ q: null, iesId: null, programId: null, status: null, cohortYear: null, page: null });
  };
  const summary = [
    isGlobal && filters.iesId ? nameOf(filters.iesId) : "",
    filters.programId ? programName(filters.programId) : "",
    filters.status ? STUDENT_STATUS_BADGES[filters.status].label : "",
    filters.cohortYear ? `Convocatoria ${filters.cohortYear}` : "",
  ].filter(Boolean).join(" · ");

  const students = result?.data ?? [];
  const total = result?.pagination.total ?? null;
  const initialRow = students.find((student) => student.id === shownId);

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Estudiantes"
        subtitle={total === null ? "Directorio de beneficiarios del programa." : `${plural(total, "beneficiario")} ${activeFilters || q ? "con estos criterios" : "en tu alcance"}.`}
        actions={canManage && (
          <Link to="/beneficiarios" className="btn btn-primary"><UserPlus size={18} aria-hidden />Registrar</Link>
        )}
      />

      <div className="grid gap-3">
        <div className="flex items-center gap-2">
          <SearchField className="flex-1" label="Buscar por nombre o documento" placeholder="Nombre o documento"
            value={search} onChange={setSearch} maxLength={150} enterKeyHint="search" />
          <button type="button" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog"
            aria-label={activeFilters ? `Filtros, ${activeFilters} activos` : "Filtros"}
            className="btn btn-secondary relative shrink-0 px-3.5">
            <SlidersHorizontal size={18} aria-hidden />
            <span className="hidden sm:inline">Filtros</span>
            {activeFilters > 0 && (
              <span aria-hidden className="tnum grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[12px] leading-5 font-bold text-white">
                {activeFilters}
              </span>
            )}
          </button>
        </div>
        {(summary || q) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[14px] text-muted">
            {summary && <span className="min-w-0">{summary}</span>}
            <button type="button" onClick={clearAll} className="min-h-11 font-semibold text-secondary">Limpiar filtros</button>
          </p>
        )}
      </div>

      {error && <ErrorState message={error} onRetry={() => setRevision((value) => value + 1)} />}

      {!result && loading && (
        <div role="status" aria-label="Cargando estudiantes" className="list-group">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="list-row">
              <Skeleton className="size-11 rounded-full" />
              <span className="grid flex-1 gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></span>
            </div>
          ))}
        </div>
      )}

      {result && students.length === 0 && !error && (
        <div className="surface">
          {activeFilters || q ? (
            <EmptyState icon={<SearchX size={26} aria-hidden />} title="Sin coincidencias"
              description="Ningún estudiante coincide con la búsqueda o los filtros."
              action={<button type="button" className="btn btn-secondary" onClick={clearAll}>Limpiar filtros</button>} />
          ) : (
            <EmptyState icon={<Users size={26} aria-hidden />} title="Aún no hay estudiantes"
              description="Cuando se registren beneficiarios aparecerán aquí."
              action={canManage && <Link to="/beneficiarios" className="btn btn-primary">Registrar beneficiario</Link>} />
          )}
        </div>
      )}

      {result && students.length > 0 && (
        <div className={`grid gap-4 transition-opacity duration-200 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {isDesktop
            ? <StudentTable students={students} institutionName={nameOf} programName={programName} onOpen={openStudent} />
            : <StudentList students={students} institutionName={nameOf} programName={programName} onOpen={openStudent} />}
          {result.pagination.totalPages > 1 && (
            <Pager pagination={result.pagination} shown={students.length} disabled={loading}
              onPage={(next) => { update({ page: next > 1 ? String(next) : null }); window.scrollTo({ top: 0 }); }} />
          )}
        </div>
      )}

      <StudentFiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        filters={filters}
        onChange={(patch) => update({ ...patch, page: null })}
        onClear={() => update({ iesId: null, programId: null, status: null, cohortYear: null, page: null })}
        institutions={sortedInstitutions}
        showInstitution={isGlobal}
        programs={programScopeReady ? programs : []}
        programsLoading={programScopeReady && programsLoading}
        programScopeReady={programScopeReady}
        total={total}
      />

      <StudentDetailDrawer
        isOpen={Boolean(verId)}
        studentId={shownId}
        initial={initialRow}
        institutionName={nameOf}
        canManage={canManage}
        onClose={closeStudent}
        onUpdated={handleUpdated}
      />
    </div>
  );
}
