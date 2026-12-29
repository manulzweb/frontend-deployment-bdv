import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRight, Plus, Sprout } from "lucide-react";
import { useSearchParams } from "react-router";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { useOwnInstitutionName } from "~/modules/institutions/hooks/useOwnInstitutionName";
import { periodService } from "~/modules/periods/services/periodService";
import { usePrograms } from "~/modules/students/hooks/usePrograms";
import { studentService } from "~/modules/students/services/studentService";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import type { Student } from "~/modules/students/types/student.types";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { FilterDisclosure } from "~/shared/ui/FilterPanel";
import { notifyDataChanged } from "~/shell/data";
import { NewPlanModal } from "../components/NewPlanModal";
import { PlanDetailDrawer, type PlanActions } from "../components/PlanDetailDrawer";
import { StudentPlanModal } from "../components/StudentPlanModal";
import { StudentCombobox } from "../components/StudentCombobox";
import { durationLabel, planDate, PLAN_STATUS_BADGES, STUDENT_PLAN_STATUS_BADGES } from "../constants/status";
import { useBeneficiaries } from "../hooks/useBeneficiaries";
import { PLAN_STATUSES, planService, type CondonationPlan, type PlanStatus } from "../services/planService";

const PAGE_SIZES = [10, 20, 30] as const;
type PageSize = (typeof PAGE_SIZES)[number];
const YEAR_RANGE = { min: 2020, max: 2100 };
const currentYear = () => new Date().getFullYear();

type Filters = { year: string; iesId: string; programId: string; status: "" | PlanStatus; periodId: string; beneficiaryId: string };

/** `?estado=IN_REVIEW` opens the list filtered by status (the "por revisar" card of Inicio links here). */
const statusParam = (value: string | null): "" | PlanStatus =>
  PLAN_STATUSES.includes(value as PlanStatus) ? (value as PlanStatus) : "";

/** A page of plans; `students` is set when the program filter already loaded them. */
interface Loaded { rows: CondonationPlan[]; total: number; students?: Student[] }

/** Not in review nor approved: the operator may correct the plan and send it. */
const OPERATOR_STATUSES: readonly PlanStatus[] = ["DRAFT", "REJECTED", "RETURNED", "CORRECTED"];

const validYear = (value: string) => /^\d{4}$/.test(value) && Number(value) >= YEAR_RANGE.min && Number(value) <= YEAR_RANGE.max;

/**
 * The backend filters plans by year, IES, status, period and beneficiary, but not by program. With a
 * program, every matching plan is loaded and kept if its beneficiary belongs to the program; the
 * page is then cut here.
 */
async function loadPlans(filters: Filters, page: number, pageSize: PageSize, signal: AbortSignal): Promise<Loaded> {
  const query = {
    year: Number(filters.year), iesId: filters.iesId || undefined, status: filters.status || undefined,
    periodId: filters.periodId || undefined, beneficiaryId: filters.beneficiaryId || undefined,
  };
  if (!filters.programId) {
    const { data, meta } = await planService.page({ ...query, page, limit: pageSize }, signal);
    return { rows: data, total: meta.total };
  }
  const [students, plans] = await Promise.all([
    studentService.listAll({ iesId: query.iesId, programId: filters.programId }, signal),
    planService.all(query, signal),
  ]);
  const inProgram = new Set(students.map((student) => student.id));
  const matching = plans.filter((plan) => inProgram.has(plan.beneficiaryId));
  return { rows: matching.slice((page - 1) * pageSize, page * pageSize), total: matching.length, students };
}

function usePeriods(enabled: boolean) {
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    periodService.getAll().then(
      (loaded) => { if (active) setPeriods([...loaded].sort((a, b) => b.code.localeCompare(a.code, "es", { numeric: true }))); },
      () => undefined,
    );
    return () => { active = false; };
  }, [enabled]);
  const codes = useMemo<ReadonlyMap<string, string>>(() => new Map(periods.map((period) => [period.id, period.code])), [periods]);
  return { periods, codes };
}

/**
 * Students of the IES for the student filter, sorted by name. Loaded only once the filter gets
 * the focus, since an IES may have hundreds (the API rate-limits bursts).
 */
function useFilterStudents(iesId: string) {
  const [wanted, setWanted] = useState(false);
  const [students, setStudents] = useState<Student[] | null>(null);
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    setStudents(null);
    studentService.listAll({ iesId: iesId || undefined }, controller.signal).then(
      (loaded) => { if (!controller.signal.aborted) setStudents([...loaded].sort((a, b) => a.fullName.localeCompare(b.fullName, "es"))); },
      () => { if (!controller.signal.aborted) setStudents([]); },
    );
    return () => controller.abort();
  }, [wanted, iesId]);
  return { students, loading: wanted && students === null, request: () => setWanted(true) };
}

export function CondonationPlansPage() {
  const me = useUsuario();
  const canView = !!me && (["plan:aprobar", "plan:editar", "plan:actividades:registrar"] as const).some((p) => me.permisos.includes(p));
  // Only the IES operator creates and corrects plans. A student picks one already created and adds
  // their activities, files and additional information.
  const ownStudent = me?.alcance.tipo === "ESTUDIANTE" ? { id: me.alcance.estudianteId, name: me.nombre } : undefined;
  const canCreate = !!me?.permisos.includes("plan:editar");
  // Only the operator ("plan:editar") corrects a plan and sends it to review (F9 step 3). After a
  // rejection it stands between the Secretaría and the student: it may return the plan to them.
  const isOperatorEditor = me?.rol === "OPERADOR" && me.permisos.includes("plan:editar");
  const planActions: PlanActions = {
    edit: (status) => OPERATOR_STATUSES.includes(status) && isOperatorEditor,
    submit: (status) => OPERATOR_STATUSES.includes(status) && isOperatorEditor,
    returnToStudent: (status) => (status === "REJECTED" || status === "CORRECTED") && isOperatorEditor,
    // The Secretaría (Administrador, Supervisor) approves or rejects a plan in review (F9 step 4).
    review: (status) => status === "IN_REVIEW" && !!me?.permisos.includes("plan:aprobar"),
    // The operator or the student records what was done once the plan is approved (F9 step 6).
    recordActivity: (status) => (status === "APPROVED" || status === "IN_PROGRESS") && !!me?.permisos.includes("plan:actividades:registrar"),
    // Only the IES operator presents the report of a plan in execution (F9 phase 2).
    submitReport: (status) => status === "IN_PROGRESS" && isOperatorEditor,
    // The Secretaría (Administrador, Supervisor) evaluates the presented report and closes the plan (F9 step 8).
    evaluate: (status) => status === "REPORT_SUBMITTED" && !!me?.permisos.includes("plan:aprobar"),
    // A version is saved on each submission, so a DRAFT plan never sent has none. The backend lets
    // the operator and the Secretaría read them, not the student.
    versions: (status) => status !== "DRAFT" && (["plan:editar", "plan:aprobar"] as const).some((p) => !!me?.permisos.includes(p)),
    viewEvidence: (["evidencia:cargar", "plan:aprobar"] as const).some((p) => !!me?.permisos.includes(p)),
  };
  const badges = ownStudent ? STUDENT_PLAN_STATUS_BADGES : PLAN_STATUS_BADGES;
  // A student never gets a REJECTED plan: it reads in review until the operator returns it.
  const statusOptions = ownStudent ? PLAN_STATUSES.filter((status) => status !== "REJECTED") : PLAN_STATUSES;
  const [searchParams] = useSearchParams();
  const isGlobal = me?.alcance.tipo === "GLOBAL";
  const scopeIesId = me && me.alcance.tipo !== "GLOBAL" ? me.alcance.iesId ?? "" : "";
  const initialBeneficiaryId = searchParams.get("beneficiaryId")?.trim() ?? "";
  const initialQuery = searchParams.get("q")?.trim() ?? "";

  const { institutions, nameOf } = useInstitutions(canView);
  const ownUniversity = useOwnInstitutionName(!!ownStudent);
  const universityOf = (iesId: string) => (ownStudent ? ownUniversity : nameOf(iesId));
  const { programs, programName } = usePrograms("", canView);
  const { periods, codes: periodCodes } = usePeriods(canView);

  const initial: Filters = {
    year: String(currentYear()), iesId: "", programId: "", status: statusParam(searchParams.get("estado")), periodId: "", beneficiaryId: initialBeneficiaryId,
  };
  const [draft, setDraft] = useState<Filters>(initial);
  const [applied, setApplied] = useState<Filters>(initial);
  const [studentQuery, setStudentQuery] = useState(initialQuery);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(PAGE_SIZES[0]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [yearError, setYearError] = useState("");
  const [creating, setCreating] = useState(false);
  // The last plan stays mounted while the panel animates out.
  const [shownPlan, setShownPlan] = useState<CondonationPlan | null>(null);
  const [viewing, setViewing] = useState(false);
  const openPlan = (plan: CondonationPlan) => { setShownPlan(plan); setViewing(true); };

  const draftIes = isGlobal ? draft.iesId : scopeIesId;
  const programOptions = draftIes ? programs.filter((program) => program.iesId === draftIes) : programs;
  // A plan's period belongs to its year ("2026-1"); without a valid year every period is listed.
  const periodOptions = validYear(draft.year) ? periods.filter((period) => period.code.startsWith(`${draft.year}-`)) : periods;
  const filterStudents = useFilterStudents(draftIes);
  // Remounts the student picker, which keeps its own text, when its choice is cleared from outside.
  const [studentReset, setStudentReset] = useState(0);
  const studentOptions = (filterStudents.students ?? []).filter((s) => !draft.programId || s.programId === draft.programId);
  const filtered = !!(applied.iesId || applied.programId || applied.status || applied.periodId || applied.beneficiaryId);

  // Supports deep-linking with `?q=<documento>` even without `?beneficiaryId=`.
  useEffect(() => {
    if (!canView || ownStudent || initialBeneficiaryId || !initialQuery) return;
    const controller = new AbortController();
    studentService.getAll({
      search: initialQuery,
      iesId: isGlobal ? undefined : scopeIesId || undefined,
      page: 1,
      limit: 5,
    }, controller.signal).then(
      ({ data }) => {
        if (controller.signal.aborted || !data[0]) return;
        const found = data[0];
        setStudentQuery(`${found.fullName} · ${found.documentNumber}`);
        setStudentReset((value) => value + 1);
        setDraft((current) => ({ ...current, beneficiaryId: found.id }));
        setApplied((current) => ({ ...current, beneficiaryId: found.id }));
      },
      () => undefined,
    );
    return () => controller.abort();
  }, [canView, ownStudent?.id, initialBeneficiaryId, initialQuery, isGlobal, scopeIesId]);

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    loadPlans({ ...applied, iesId: isGlobal ? applied.iesId : scopeIesId }, page, pageSize, controller.signal).then(
      (loaded) => { if (!controller.signal.aborted) { setResult(loaded); setLoading(false); } },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar los planes de condonación.");
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [canView, applied, page, pageSize, revision, isGlobal, scopeIesId]);

  const rows = result?.rows ?? [];
  // A student cannot read beneficiaries, and every plan listed is their own.
  const ids = useMemo(() => (ownStudent ? [] : rows.map((plan) => plan.beneficiaryId)), [rows, ownStudent?.id]);
  const beneficiaries = useBeneficiaries(ids, result?.students);

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    if (!validYear(draft.year)) {
      setYearError(`Escribe un año entre ${YEAR_RANGE.min} y ${YEAR_RANGE.max}.`);
      return;
    }
    setYearError("");
    setPage(1);
    setApplied(draft);
    setRevision((value) => value + 1);
  }

  if (!canView) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Planes de condonación" subtitle="Seguimiento de los planes de condonación de los beneficiarios." />
        <Surface className="p-0"><EmptyState icon={<Sprout size={24} />} title="No tienes acceso a los planes de condonación" description="Esta sección requiere un permiso sobre los planes de condonación." /></Surface>
      </div>
    );
  }

  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const student = (plan: CondonationPlan) => beneficiaries.get(plan.beneficiaryId);
  const studentName = (plan: CondonationPlan) => {
    if (ownStudent) return ownStudent.name;
    const found = student(plan);
    return found ? found.fullName : found === null ? "Beneficiario no disponible" : "Cargando…";
  };
  const programOf = (plan: CondonationPlan) => {
    if (ownStudent) return "—";
    const found = student(plan);
    return found ? programName(found.programId) : found === null ? "—" : "Cargando…";
  };
  const periodOf = (plan: CondonationPlan) => periodCodes.get(plan.periodId) ?? "—";
  const intensity = (plan: CondonationPlan) =>
    [durationLabel(plan.durationValue, plan.durationUnit), plan.intensityHours !== null ? `${plan.intensityHours.toLocaleString("es-CO")} h` : ""]
      .filter(Boolean).join(" · ");

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Planes de condonación"
        subtitle={ownStudent
          ? "Selecciona un plan creado por tu institución para registrar tus actividades y subir tus archivos."
          : "Planes de condonación de los beneficiarios por año, institución y programa."}
        actions={canCreate && (
          <Button onClick={() => setCreating(true)}><Plus size={18} aria-hidden />Nuevo plan de condonación</Button>
        )}
      />

      <FilterDisclosure active={!!filtered}>
      <Surface className="@container p-4 sm:p-5">
        <form onSubmit={applyFilters} noValidate
          className="grid items-end gap-4 @[30rem]:grid-cols-2 @[58rem]:grid-cols-4">
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Año <span aria-hidden className="text-danger">*</span></span>
            <input className="input" inputMode="numeric" required maxLength={4} value={draft.year} aria-invalid={!!yearError}
              onChange={(e) => setDraft((d) => ({ ...d, year: e.target.value.replace(/\D/g, ""), periodId: "" }))} />
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Periodo</span>
            <select className="input" value={draft.periodId} onChange={(e) => setDraft((d) => ({ ...d, periodId: e.target.value }))}>
              <option value="">Todos</option>
              {periodOptions.map((period) => <option key={period.id} value={period.id}>{period.code}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Estado</span>
            <select className="input" value={draft.status} onChange={(e) => setDraft((d) => ({ ...d, status: statusParam(e.target.value) }))}>
              <option value="">Todos</option>
              {statusOptions.map((status) => <option key={status} value={status}>{badges[status].label}</option>)}
            </select>
          </label>
          {isGlobal ? (
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Universidad</span>
              <select className="input" value={draft.iesId} onChange={(e) => setDraft((d) => ({ ...d, iesId: e.target.value, programId: "", beneficiaryId: "" }))}>
                <option value="">Todos</option>
                {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
              </select>
            </label>
          ) : (
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Universidad</span>
              <input className="input" value={ownStudent ? ownUniversity : nameOf(scopeIesId)} disabled />
            </label>
          )}
          {!ownStudent && <label className="grid gap-1.5">
            <span className="field-label mb-0">Programa</span>
            <select className="input" value={draft.programId} onChange={(e) => setDraft((d) => ({ ...d, programId: e.target.value, beneficiaryId: "" }))}>
              <option value="">Todos</option>
              {/* Without a university, the same program name repeats once per IES. */}
              {programOptions.map((program) => <option key={program.id} value={program.id}>{draftIes ? program.name : `${program.name} · ${nameOf(program.iesId)}`}</option>)}
            </select>
          </label>}
          {!ownStudent && (
            <div className="grid min-w-0 gap-1.5" onFocus={filterStudents.request}>
              <div className="flex items-center gap-2">
                <label htmlFor="plan-filter-student" className="field-label mb-0">Estudiante</label>
                <p id="plan-filter-student-hint" className={filterStudents.loading ? "text-[13px] text-muted" : "sr-only"}>
                  {filterStudents.loading ? "Cargando estudiantes…" : "Escribe el nombre o el documento."}
                </p>
              </div>
              <StudentCombobox id="plan-filter-student" key={`${draftIes}:${draft.programId}:${studentReset}`}
                students={studentOptions} value={draft.beneficiaryId} initialQuery={studentQuery} invalid={false} describedBy="plan-filter-student-hint"
                onChange={(beneficiaryId) => setDraft((d) => ({ ...d, beneficiaryId }))} onBlur={() => undefined} />

            </div>
          )}
          <div className="flex gap-2 @[30rem]:col-span-2 @[58rem]:col-span-1 @[58rem]:col-start-4 @[58rem]:justify-end">
            {filtered && (
              <Button variant="secondary" disabled={loading} onClick={() => {
                const reset = { ...initial, status: "" as const, beneficiaryId: "" };
                setDraft(reset); setApplied(reset); setPage(1); setYearError(""); setStudentQuery(""); setStudentReset((value) => value + 1);
              }}>
                Limpiar
              </Button>
            )}
            <Button type="submit" disabled={loading}>Filtrar</Button>
          </div>
        </form>
        {yearError && <p role="alert" className="mt-2 text-[13px] text-danger">{yearError}</p>}
      </Surface>
      </FilterDisclosure>

      {error && <ErrorState message={error} onRetry={() => setRevision((value) => value + 1)} />}

      <Surface className="@container overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 lg:pl-8">
          <div>
            <p className="text-[15px] font-semibold text-ink">Planes</p>
            <p role="status" className="text-[13px] text-muted">
              {result ? `${total} plan${total === 1 ? "" : "es"} en ${applied.year}` : "Cargando…"}
            </p>
          </div>
          <label className="flex items-center gap-2 text-[14px] text-muted">
            Planes por página
            <select
              className="input w-20"
              value={pageSize}
              onChange={(event) => {
                const size = PAGE_SIZES.find((value) => String(value) === event.target.value);
                if (!size) return;
                setPageSize(size);
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        </div>

        {loading && !result ? (
          <div className="grid gap-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Sprout size={24} />}
            title="No hay planes para mostrar"
            description={filtered ? "Prueba con otros filtros." : ownStudent ? `Tu institución aún no ha creado un plan para ti en ${applied.year}.` : `No hay planes de condonación registrados en ${applied.year}.`}
          />
        ) : (
          <>
            <div className="grid gap-2 p-3 @min-[1000px]:hidden">
              {rows.map((plan) => (
                <button key={plan.id} type="button" onClick={() => openPlan(plan)} aria-label={`Abrir plan de ${studentName(plan)}, ${plan.year}`}
                  className="press flex w-full items-center gap-3 rounded-[16px] border border-line bg-surface px-4 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusBadge status={plan.status} options={badges} />
                      <span className="text-[12px] text-faint">{plan.year} · Periodo {periodOf(plan)}</span>
                    </span>
                    <span className="mt-1 block text-[15px] font-semibold text-ink wrap-anywhere">{studentName(plan)}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">{[universityOf(plan.iesId), programOf(plan)].filter((value) => value && value !== "—").join(" · ")}</span>
                    <span className="mt-1 block text-[13px] text-muted">{planDate(plan.startDate)} – {planDate(plan.endDate)} · {intensity(plan)}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
                </button>
              ))}
            </div>

            <div className="hidden overflow-x-auto @min-[1000px]:block">
              <table className="w-full min-w-[1000px] text-left text-sm lg:[&_tr>:first-child]:pl-8">
                <thead className="bg-surface-2 text-[13px] font-semibold text-muted">
                  <tr>
                    <th className="w-px px-5 py-3 whitespace-nowrap">Año</th>
                    <th className="w-px px-5 py-3 whitespace-nowrap">Periodo</th>
                    <th className="w-[20%] px-5 py-3">Estudiante</th>
                    <th className="w-[17%] px-5 py-3">Universidad</th>
                    <th className="w-[15%] px-5 py-3">Programa</th>
                    <th className="w-[18%] px-5 py-3">Intensidad</th>
                    <th className="w-[14%] px-5 py-3">Seguimiento y evaluación</th>
                    <th scope="col" className="w-14"><span className="sr-only">Abrir plan</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((plan) => (
                    <tr key={plan.id} onClick={() => openPlan(plan)}
                      className="group cursor-pointer border-t border-line align-middle text-ink transition-colors hover:bg-surface-2">
                      <td className="px-5 py-3 text-[14px] whitespace-nowrap">{plan.year}</td>
                      <td className="px-5 py-3 text-[14px] whitespace-nowrap">{periodOf(plan)}</td>
                      <th scope="row" className="px-5 py-3 text-[14px] font-semibold wrap-break-word">
                        <button type="button" aria-label={`Abrir plan de ${studentName(plan)}, ${plan.year}`}
                          onClick={(event) => { event.stopPropagation(); openPlan(plan); }} className="rounded-[8px] text-left">
                          {studentName(plan)}
                        </button>
                      </th>
                      <td className="px-5 py-3 text-[14px] wrap-break-word">{universityOf(plan.iesId)}</td>
                      <td className="px-5 py-3 text-[14px] wrap-break-word">{programOf(plan)}</td>
                      <td className="px-5 py-3 text-[14px]">
                        <span className="whitespace-nowrap">{planDate(plan.startDate)} – {planDate(plan.endDate)}</span>
                        <span className="block text-[13px] text-muted">{intensity(plan)}</span>
                      </td>
                      <td className="px-5 py-3"><StatusBadge status={plan.status} options={badges} /></td>
                      <td className="pr-5"><ChevronRight size={18} aria-hidden className="text-muted group-hover:text-ink motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 text-[14px] lg:pl-8">
          <span className="text-muted">
            {result ? `Página ${page} de ${totalPages} · ${total} plan${total === 1 ? "" : "es"}` : "—"}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Anterior</Button>
            <Button variant="secondary" disabled={loading || !result || page >= totalPages} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
          </div>
        </div>
      </Surface>

      <PlanDetailDrawer
        isOpen={viewing && !ownStudent}
        plan={shownPlan}
        context={shownPlan
          ? { studentName: studentName(shownPlan), institutionName: nameOf(shownPlan.iesId), programName: programOf(shownPlan), periodCode: periodOf(shownPlan) }
          : { studentName: "", institutionName: "", programName: "", periodCode: "" }}
        can={planActions}
        onUpdated={() => { notifyDataChanged(); setRevision((value) => value + 1); }}
        onClose={() => setViewing(false)}
      />

      {/* The student completes the plan in a modal; everyone else follows it up in the side panel. */}
      {ownStudent && viewing && shownPlan && (
        <StudentPlanModal key={shownPlan.id} plan={shownPlan} periodCode={periodOf(shownPlan)}
          onUpdated={() => { notifyDataChanged(); setRevision((value) => value + 1); }} onClose={() => setViewing(false)} />
      )}

      {creating && (
        <NewPlanModal iesId={isGlobal ? "" : scopeIesId} onClose={() => setCreating(false)}
          onSaved={() => { notifyDataChanged(); setCreating(false); setPage(1); setRevision((value) => value + 1); }} />
      )}
    </div>
  );
}
