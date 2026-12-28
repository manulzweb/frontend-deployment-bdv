import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { SearchX, FileSpreadsheet, UserPlus, Users } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { FilterField, FilterPanel, FilterSearch, FilterSelect } from "~/shared/ui/FilterPanel";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "~/shared/ui/primitives";
import { Pager, StudentList, StudentTable } from "../components/StudentDirectory";
import { PLAN_STATUS_BADGES } from "~/modules/condonation-plans/constants/status";
import { PLAN_STATUSES } from "~/modules/condonation-plans/services/planService";
import { ACADEMIC_STATUS_BADGES } from "~/modules/follow-ups/constants/tracking";
import { ACADEMIC_STATUSES } from "~/modules/follow-ups/services/trackingRecordService";
import { API_RISK_LEVELS } from "~/modules/risk/services/riskService";
import { toRiskLevel } from "~/modules/risk/utils/risk";
import { RISK_LABELS } from "../constants/risk";
import { isStudentStatus, STUDENT_STATUSES, statusLabel, STUDENTS_PAGE_SIZE } from "../constants/status";
import { useFollowUpOverview, useOverviewAccess } from "../hooks/useFollowUpOverview";
import { usePrograms } from "../hooks/usePrograms";
import { studentService } from "../services/studentService";
import { SORT_FIELDS, type SortField } from "../types/student.types";
import type { Student, StudentDirectoryFilters, StudentListResponse } from "../types/student.types";
import { recallDirectory, rememberDirectory } from "../utils/directoryMemory";
import { pageByOverview } from "../utils/followUpOverview";
import { errorText } from "../utils/errors";
import { plural } from "../utils/format";

const StudentDetailDrawer = lazy(() => import("../components/StudentDetailDrawer").then(m => ({ default: m.StudentDetailDrawer })));

const INACTIVE_OPTIONS = STUDENT_STATUSES.filter((status) => status !== "ACTIVE").map((status) => ({ value: status, label: statusLabel(status) }));
const ACADEMIC_OPTIONS = [
  ...ACADEMIC_STATUSES.map((status) => ({ value: status, label: ACADEMIC_STATUS_BADGES[status].label })),
  { value: "NONE" as const, label: "Sin ficha" },
];
const RISK_OPTIONS = [...API_RISK_LEVELS].reverse().map((level) => ({ value: level, label: RISK_LABELS[toRiskLevel(level)] }));
const PLAN_OPTIONS = [
  ...PLAN_STATUSES.map((status) => ({ value: status, label: PLAN_STATUS_BADGES[status].label })),
  { value: "NONE" as const, label: "Sin plan" },
];

/**
 * URL contract shared with the dashboard and the command palette:
 * `q` search · `status` · `iesId` · `programId` · `cohortYear` · `page` · `ver` (open file)
 * · `academicStatus`, `riskLevel`, `planStatus` (current period, beneficiaries only).
 */
type ParamKey = "sortBy" | "direction" | "q" | "status" | "iesId" | "programId" | "cohortYear" | "page" | "ver" | "riskLevel" | "academicStatus" | "planStatus";

function readFilters(params: URLSearchParams): StudentDirectoryFilters {
  const status = params.get("status");
  const cohortYear = params.get("cohortYear") ?? "";
  return {
    iesId: params.get("iesId") ?? "",
    programId: params.get("programId") ?? "",
    status: isStudentStatus(status) ? status : "",
    cohortYear: /^\d{0,4}$/.test(cohortYear) ? cohortYear : "",
    riskLevel: API_RISK_LEVELS.find((level) => level === params.get("riskLevel")) ?? "",
    academicStatus: ([...ACADEMIC_STATUSES, "NONE"] as const).find((value) => value === params.get("academicStatus")) ?? "",
    planStatus: ([...PLAN_STATUSES, "NONE"] as const).find((value) => value === params.get("planStatus")) ?? "",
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
    const observer = new ResizeObserver(([entry]) => setTableFits(entry.contentRect.width >= (beneficiaries ? 940 : 850)));
    observer.observe(directory.current);
    return () => observer.disconnect();
  }, [beneficiaries]);

  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const filters = readFilters(params);
  const access = useOverviewAccess();
  const available = {
    tracking: beneficiaries && access.tracking, risk: beneficiaries && access.risk, plans: beneficiaries && access.plans,
  };
  if (!available.tracking) filters.academicStatus = "";
  if (!available.risk) filters.riskLevel = "";
  if (!available.plans) filters.planStatus = "";
  if (beneficiaries || filters.status === "ACTIVE") filters.status = "";
  const sortBy = (Object.keys(SORT_FIELDS) as SortField[]).find(key => key === params.get("sortBy"));
  // The backend cannot filter beneficiaries by the follow-up data: these filters read them all and page here.
  const localPaging = [filters.riskLevel, filters.academicStatus, filters.planStatus].some(Boolean);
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

  // Opened without parameters (the menu), the directory returns to how it was left; a link with its own wins.
  const opened = useRef(false);
  useEffect(() => {
    if (!beneficiaries) return;
    const first = !opened.current;
    opened.current = true;
    const previous = recallDirectory();
    if (first && !params.toString() && previous) {
      setParams(new URLSearchParams(previous), { replace: true, preventScrollReset: true });
      return;
    }
    rememberDirectory(params);
  }, [beneficiaries, params, setParams]);

  const { institutions, nameOf } = useInstitutions();
  const sortedInstitutions = useMemo(
    () => [...institutions].sort((a, b) => a.name.localeCompare(b.name, "es")), [institutions],
  );

  // Program names (desktop table) and the program filter share one cached catalog.
  const { programs, programName } = usePrograms(isGlobal ? "" : scopeIesId, Boolean(usuario));
  const programOptions = (draft.iesId ? programs.filter((program) => program.iesId === draft.iesId) : programs)
    // Without a university, the same program name repeats once per IES.
    .map((program) => ({ value: program.id, label: isGlobal && !draft.iesId ? `${program.name} · ${nameOf(program.iesId)}` : program.name }));

  const [result, setResult] = useState<(StudentListResponse & { complete?: boolean }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const cohortYear = /^\d{4}$/.test(filters.cohortYear) && Number(filters.cohortYear) >= 1900 ? Number(filters.cohortYear) : undefined;
  const requestPage = localPaging ? 1 : page;
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const search = q || undefined;
    const iesId = (isGlobal ? filters.iesId : scopeIesId) || undefined;
    const request: Promise<StudentListResponse & { complete?: boolean }> = localPaging
      ? studentService.listAll({
        search, iesId, programId: filters.programId || undefined, cohortYear, status: "ACTIVE", sortBy, direction: sortBy ? direction : undefined,
      }, controller.signal)
        .then((data) => ({ data, complete: true, pagination: { page: 1, limit: data.length, total: data.length, totalPages: 1 } }))
      : studentService.getAll({
      search,
      iesId,
      programId: filters.programId || undefined,
      status: beneficiaries ? "ACTIVE" : filters.status || undefined,
      inactiveOnly: beneficiaries ? undefined : "true",
      sortBy, direction: sortBy ? direction : undefined,
      cohortYear,
      page: requestPage,
      limit: STUDENTS_PAGE_SIZE,
    }, controller.signal);
    request.then(
      (response) => {
        if (controller.signal.aborted) return;
        // A page past the end (records removed, shared link): fall back to the last page.
        if (response.pagination.totalPages > 0 && requestPage > response.pagination.totalPages) {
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
  }, [beneficiaries, sortBy, direction, q, isGlobal, scopeIesId, filters.iesId, filters.programId, filters.status, cohortYear, requestPage, localPaging, revision, update]);

  // Paused while a file is open, so closing it reloads what may have changed there.
  // The risk is a column, so it is always read; the other two only while their filter is on.
  const needs = { tracking: Boolean(filters.academicStatus), risk: available.risk, plans: Boolean(filters.planStatus) };
  const { tracking, risk, plans, reload: reloadOverview } =
    useFollowUpOverview((isGlobal ? filters.iesId : scopeIesId) || "", needs, Boolean(verId));
  const overviewFailed = (needs.tracking && tracking.status === "error") || (needs.risk && risk.status === "error")
    || (needs.plans && plans.status === "error");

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

  const activeFilters = [isGlobal && filters.iesId, filters.programId, filters.status, filters.cohortYear, filters.riskLevel, filters.academicStatus, filters.planStatus].filter(Boolean).length;
  const clearedFilters = {
    iesId: null, programId: null, cohortYear: null, riskLevel: null, academicStatus: null, planStatus: null, page: null,
  };
  const clearAll = () => {
    setFilterError("");
    setDraft({ q: "", iesId: "", programId: "", status: "", cohortYear: "", riskLevel: "", academicStatus: "", planStatus: "" });
    update({ q: null, status: null, ...clearedFilters });
  };
  const summary = [
    isGlobal && filters.iesId ? nameOf(filters.iesId) : "",
    filters.programId ? programName(filters.programId) : "",
    filters.status ? statusLabel(filters.status) : "",
    filters.cohortYear ? `Convocatoria ${filters.cohortYear}` : "",
    filters.academicStatus ? `Seguimiento: ${filters.academicStatus === "NONE" ? "Sin ficha" : ACADEMIC_STATUS_BADGES[filters.academicStatus].label}` : "",
    filters.riskLevel ? `Riesgo: ${RISK_LABELS[toRiskLevel(filters.riskLevel)]}` : "",
    filters.planStatus ? `Plan: ${filters.planStatus === "NONE" ? "Sin plan" : PLAN_STATUS_BADGES[filters.planStatus].label}` : "",
  ].filter(Boolean).join(" · ");

  // `null` until everything the current filters need has arrived: a source that did not load would hide everyone.
  const shown = useMemo(() => {
    if (!result || Boolean(result.complete) !== localPaging) return null;
    if (!localPaging) return result;
    if ((needs.tracking && tracking.status !== "ready") || (filters.riskLevel && risk.status !== "ready")
      || (needs.plans && plans.status !== "ready")) return null;
    return pageByOverview(result.data, {
      tracking: tracking.status === "ready" ? tracking.rows : new Map(),
      risk: risk.status === "ready" ? risk.rows : new Map(),
      plans: plans.status === "ready" ? plans.rows : new Map(),
    }, { riskLevel: filters.riskLevel, academicStatus: filters.academicStatus, planStatus: filters.planStatus }, page, STUDENTS_PAGE_SIZE);
  }, [result, tracking, risk, plans, needs.tracking, needs.plans, localPaging, filters.riskLevel, filters.academicStatus, filters.planStatus, page]);
  const waiting = loading || (localPaging && !shown && !overviewFailed);
  const students = shown?.data ?? [];
  const total = shown?.pagination.total ?? null;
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
          {available.tracking && <FilterSelect label="Seguimiento" value={draft.academicStatus} options={ACADEMIC_OPTIONS}
            onChange={(academicStatus) => edit({ academicStatus })} />}
          {available.risk && <FilterSelect label="Nivel de riesgo" value={draft.riskLevel} options={RISK_OPTIONS}
            onChange={(riskLevel) => edit({ riskLevel })} />}
          {available.plans && <FilterSelect label="Plan de condonación" value={draft.planStatus} options={PLAN_OPTIONS}
            onChange={(planStatus) => edit({ planStatus })} />}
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
        {(summary || q) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[14px] text-muted">
            {summary && <span className="min-w-0">{summary}</span>}
            <button type="button" onClick={clearAll} className="min-h-11 font-semibold text-secondary">Limpiar filtros</button>
          </p>
        )}
      </div>

      {overviewFailed && <ErrorState message="No se pudo cargar una parte del seguimiento." onRetry={reloadOverview} />}

      {error && <ErrorState message={error} onRetry={() => setRevision((value) => value + 1)} />}

      {!shown && waiting && (
        <div role="status" aria-label="Cargando estudiantes" className="list-group">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="list-row">
              <Skeleton className="size-11 rounded-full" />
              <span className="grid flex-1 gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></span>
            </div>
          ))}
        </div>
      )}

      {shown && students.length === 0 && !error && (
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

      {shown && students.length > 0 && (
        <div className={`grid min-w-0 grid-cols-1 gap-4 transition-opacity duration-200 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {tableFits
            ? <StudentTable sortBy={sortBy} direction={direction} onSort={sort} students={students} risk={needs.risk ? risk : undefined}
                institutionName={nameOf} programName={programName} onOpen={openStudent} />
            : <StudentList sortBy={sortBy} students={students} risk={needs.risk ? risk : undefined}
                institutionName={nameOf} programName={programName} onOpen={openStudent} />}
          {shown.pagination.totalPages > 1 && (
            <Pager pagination={shown.pagination} shown={students.length} disabled={loading}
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
