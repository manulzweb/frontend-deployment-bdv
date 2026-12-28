import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { SearchX, FileSpreadsheet, UserPlus, Users } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { FilterField, FilterPanel, FilterSearch, FilterSelect } from "~/shared/ui/FilterPanel";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "~/shared/ui/primitives";
import { Pager, StudentList, StudentTable } from "../components/StudentDirectory";
import { isStudentStatus, STUDENT_STATUSES, statusLabel, STUDENTS_PAGE_SIZE } from "../constants/status";
import { usePrograms } from "../hooks/usePrograms";
import { studentService } from "../services/studentService";
import { SORT_FIELDS, type SortField } from "../types/student.types";
import type { Student, StudentDirectoryFilters, StudentListResponse } from "../types/student.types";
import { errorText } from "../utils/errors";
import { plural } from "../utils/format";

const StudentDetailDrawer = lazy(() => import("../components/StudentDetailDrawer").then(m => ({ default: m.StudentDetailDrawer })));

const INACTIVE_OPTIONS = STUDENT_STATUSES.filter((status) => status !== "ACTIVE").map((status) => ({ value: status, label: statusLabel(status) }));

/**
 * URL contract shared with the dashboard and the command palette:
 * `q` search · `status` · `iesId` · `programId` · `cohortYear` · `page` · `ver` (open file).
 */
type ParamKey = "sortBy" | "direction" | "q" | "status" | "iesId" | "programId" | "cohortYear" | "page" | "ver";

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

export function StudentsPage({ beneficiaries = false }: { beneficiaries?: boolean } = {}) {
  const usuario = useUsuario();
  const isGlobal = usuario?.alcance.tipo === "GLOBAL";
  const scopeIesId = usuario && usuario.alcance.tipo !== "GLOBAL" ? usuario.alcance.iesId ?? "" : "";
  const canManage = usuario?.permisos.includes("estudiantes:gestionar") ?? false;
  const directory = useRef<HTMLDivElement>(null);
  const [tableFits, setTableFits] = useState(false);
  useEffect(() => {
    if (!directory.current) return;
    const observer = new ResizeObserver(([entry]) => setTableFits(entry.contentRect.width >= (beneficiaries ? 740 : 850)));
    observer.observe(directory.current);
    return () => observer.disconnect();
  }, [beneficiaries]);

  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const filters = readFilters(params);
  if (beneficiaries || filters.status === "ACTIVE") filters.status = "";
  const sortBy = (Object.keys(SORT_FIELDS) as SortField[]).find(key => key === params.get("sortBy"));
  const direction = params.get("direction") === "desc" ? "desc" : "asc";
  const sort = (field: SortField) => update({
    sortBy: field, direction: sortBy === field && direction === "asc" ? "desc" : "asc", page: null,
  });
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

  // The fields edit a draft; it follows the URL when it changes from outside (dashboard, command palette).
  const applied = { q, ...filters };
  const appliedKey = JSON.stringify(applied);
  const [draft, setDraft] = useState(applied);
  const [previousKey, setPreviousKey] = useState(appliedKey);
  const [filterError, setFilterError] = useState("");
  if (previousKey !== appliedKey) {
    setPreviousKey(appliedKey);
    setDraft(applied);
  }
  const edit = (patch: Partial<typeof applied>) => setDraft((current) => ({ ...current, ...patch }));
  const applyFilters = () => {
    if (draft.cohortYear && !(/^\d{4}$/.test(draft.cohortYear) && Number(draft.cohortYear) >= 1900)) {
      setFilterError("Escribe una convocatoria entre 1900 y 9999.");
      return;
    }
    setFilterError("");
    update({ ...draft, q: draft.q.trim(), page: null });
  };

  const { institutions, nameOf } = useInstitutions();
  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")), [institutions],
  );

  // Program names (desktop table) and the program filter share one cached catalog.
  const { programs, programName } = usePrograms(isGlobal ? "" : scopeIesId, Boolean(usuario));
  const programOptions = (draft.iesId ? programs.filter((program) => program.iesId === draft.iesId) : programs)
    // Without a university, the same program name repeats once per IES.
    .map((program) => ({ value: program.id, label: isGlobal && !draft.iesId ? `${program.name} · ${nameOf(program.iesId)}` : program.name }));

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
      status: beneficiaries ? "ACTIVE" : filters.status || undefined,
      inactiveOnly: beneficiaries ? undefined : "true",
      sortBy, direction: sortBy ? direction : undefined,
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
  }, [beneficiaries, sortBy, direction, q, isGlobal, scopeIesId, filters.iesId, filters.programId, filters.status, cohortYear, page, revision, update]);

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
    const leftDirectory = beneficiaries !== (updated.status === "ACTIVE") || (!!filters.status && updated.status !== filters.status);
    if (leftDirectory) closeStudent();
    setResult((current) => current && {
      ...current,
      data: leftDirectory
        ? current.data.filter(student => student.id !== updated.id)
        : current.data.map(student => student.id === updated.id ? updated : student),
      pagination: leftDirectory
        ? { ...current.pagination, total: Math.max(0, current.pagination.total - 1) }
        : current.pagination,
    });
    setRevision((value) => value + 1);
  };

  const activeFilters = [isGlobal && filters.iesId, filters.programId, filters.status, filters.cohortYear].filter(Boolean).length;
  const clearAll = () => {
    setFilterError("");
    setDraft({ q: "", iesId: "", programId: "", status: "", cohortYear: "" });
    update({ q: null, iesId: null, programId: null, status: null, cohortYear: null, page: null });
  };
  const students = result?.data ?? [];
  const total = result?.pagination.total ?? null;
  const initialRow = students.find((student) => student.id === shownId);

  return (
    <section
      ref={directory}
      aria-label={beneficiaries ? "Directorio de beneficiarios" : "Directorio de estudiantes"}
      className="grid min-w-0 grid-cols-1 gap-5"
    >
      <PageHeader
        title={beneficiaries ? "Beneficiarios" : "Estudiantes"}
        subtitle={total === null ? (beneficiaries ? "Beneficiarios activos" : "Estudiantes inactivos") : `${plural(total, beneficiaries ? "beneficiario activo" : "estudiante inactivo", beneficiaries ? "beneficiarios activos" : "estudiantes inactivos")} ${activeFilters || q ? "con estos criterios" : "en tu alcance"}.`}
        actions={beneficiaries && canManage && (
          <>
          <Link to="/beneficiarios/cargar-excel" className="btn btn-secondary"><FileSpreadsheet size={18} aria-hidden />Cargar Excel</Link>
          <Link to="/beneficiarios?registrar=1" className="btn btn-primary"><UserPlus size={18} aria-hidden />Registrar beneficiario</Link>
          </>
        )}
      />

      <div className="grid gap-3">
        <FilterPanel onSubmit={applyFilters} onClear={activeFilters || q ? clearAll : undefined} error={filterError}>
          <FilterSearch label="Buscar" placeholder="Nombre o documento" value={draft.q} onChange={(text) => edit({ q: text })} />
          {!beneficiaries && <FilterSelect label="Estado" value={draft.status} options={INACTIVE_OPTIONS} onChange={(status) => edit({ status })} />}
          {isGlobal && <FilterSelect label="Universidad" value={draft.iesId} onChange={(iesId) => edit({ iesId, programId: "" })}
            options={sortedInstitutions.map((ies) => ({ value: ies.id, label: ies.name }))} />}
          <FilterSelect label="Programa" value={draft.programId} options={programOptions} onChange={(programId) => edit({ programId })} />
          <FilterField label="Convocatoria">
            <input className="input tnum" inputMode="numeric" maxLength={4} placeholder="Ej. 2025" value={draft.cohortYear}
              aria-invalid={!!filterError} onChange={(event) => edit({ cohortYear: event.target.value.replace(/\D/g, "") })} />
          </FilterField>
        </FilterPanel>
        {!tableFits && (
          <div className="flex flex-wrap items-center gap-2">
            <select className="input min-w-0 flex-1" aria-label="Ordenar por" value={sortBy ?? ""}
              onChange={e => update({ sortBy: e.target.value, direction: null, page: null })}>
              <option value="">Nombre</option>
              {Object.entries(SORT_FIELDS).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
            </select>
            {sortBy && <button className="btn btn-secondary" aria-label={direction === "asc" ? "Cambiar a orden descendente" : "Cambiar a orden ascendente"} type="button" onClick={() => sort(sortBy)}>
              {direction === "asc" ? "Ascendente" : "Descendente"}
            </button>}
          </div>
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
            <EmptyState icon={<Users size={26} aria-hidden />} title={beneficiaries ? "Aún no hay beneficiarios activos" : "Aún no hay estudiantes inactivos"}
              description={beneficiaries ? "Aquí aparecerán los beneficiarios activos." : "Aquí aparecerán los estudiantes inactivos."}
              action={beneficiaries && canManage && <Link to="/beneficiarios?registrar=1" className="btn btn-primary">Registrar beneficiario</Link>} />
          )}
        </div>
      )}

      {result && students.length > 0 && (
        <div className={`grid min-w-0 grid-cols-1 gap-4 transition-opacity duration-200 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {tableFits
            ? <StudentTable sortBy={sortBy} direction={direction} onSort={sort} students={students} institutionName={nameOf} programName={programName} onOpen={openStudent} />
            : <StudentList sortBy={sortBy} students={students} institutionName={nameOf} programName={programName} onOpen={openStudent} />}
          {result.pagination.totalPages > 1 && (
            <Pager pagination={result.pagination} shown={students.length} disabled={loading}
              onPage={(next) => { update({ page: next > 1 ? String(next) : null }); window.scrollTo({ top: 0 }); }} />
          )}
        </div>
      )}

      {(verId || shownId) && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
        <StudentDetailDrawer
          isOpen={Boolean(verId)}
          studentId={shownId}
          initial={initialRow}
          institutionName={nameOf}
          canManage={beneficiaries && canManage}
          onClose={closeStudent}
          onUpdated={handleUpdated}
        />
      </Suspense>}
    </section>
  );
}
