import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRight, Plus, Sprout } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { periodService } from "~/modules/periods/services/periodService";
import { usePrograms } from "~/modules/students/hooks/usePrograms";
import { studentService } from "~/modules/students/services/studentService";
import type { Student } from "~/modules/students/types/student.types";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { notifyDataChanged } from "~/shell/data";
import { NewPlanModal } from "../components/NewPlanModal";
import { PlanDetailDrawer, type PlanActions } from "../components/PlanDetailDrawer";
import { durationLabel, planDate, PLAN_STATUS_BADGES } from "../constants/status";
import { useBeneficiaries } from "../hooks/useBeneficiaries";
import { planService, type CondonationPlan } from "../services/planService";

const PAGE_SIZE = 20;
const YEAR_RANGE = { min: 2020, max: 2100 };
const currentYear = () => new Date().getFullYear();

type Filters = { year: string; iesId: string; programId: string };

/** A page of plans; `students` is set when the program filter already loaded them. */
interface Loaded { rows: CondonationPlan[]; total: number; students?: Student[] }

const validYear = (value: string) => /^\d{4}$/.test(value) && Number(value) >= YEAR_RANGE.min && Number(value) <= YEAR_RANGE.max;

/**
 * The backend filters plans by year and IES only. With a program, every plan of the year is
 * loaded and kept if its beneficiary belongs to the program; the page is then cut here.
 */
async function loadPlans(filters: Filters, page: number, signal: AbortSignal): Promise<Loaded> {
  const query = { year: Number(filters.year), iesId: filters.iesId || undefined };
  if (!filters.programId) {
    const { data, meta } = await planService.page({ ...query, page, limit: PAGE_SIZE }, signal);
    return { rows: data, total: meta.total };
  }
  const [students, plans] = await Promise.all([
    studentService.listAll({ iesId: query.iesId, programId: filters.programId }, signal),
    planService.all(query, signal),
  ]);
  const inProgram = new Set(students.map((student) => student.id));
  const matching = plans.filter((plan) => inProgram.has(plan.beneficiaryId));
  return { rows: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: matching.length, students };
}

function usePeriodCodes(enabled: boolean) {
  const [codes, setCodes] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    periodService.getAll().then(
      (periods) => { if (active) setCodes(new Map(periods.map((period) => [period.id, period.code]))); },
      () => undefined,
    );
    return () => { active = false; };
  }, [enabled]);
  return codes;
}

export function CondonationPlansPage() {
  const me = useUsuario();
  const canView = !!me && (["plan:aprobar", "plan:editar", "plan:actividades:registrar"] as const).some((p) => me.permisos.includes(p));
  // The IES operator proposes plans for its students and a student for themselves; the
  // backend answers 403 to the Secretaría.
  const ownStudent = me?.alcance.tipo === "ESTUDIANTE" ? { id: me.alcance.estudianteId, name: me.nombre } : undefined;
  const canCreate = !!me?.permisos.includes("plan:editar") || (!!ownStudent && !!me?.permisos.includes("plan:actividades:registrar"));
  // A DRAFT is corrected by whoever may create plans; a REJECTED plan only by the IES operator.
  // Only the operator ("plan:editar") sends a DRAFT or REJECTED plan to review (F9 step 3).
  const isOperatorEditor = me?.rol === "OPERADOR" && me.permisos.includes("plan:editar");
  const planActions: PlanActions = {
    edit: (status) => (status === "DRAFT" ? canCreate : status === "REJECTED" && isOperatorEditor),
    submit: (status) => (status === "DRAFT" || status === "REJECTED") && isOperatorEditor,
  };
  const isGlobal = me?.alcance.tipo === "GLOBAL";
  const scopeIesId = me && me.alcance.tipo !== "GLOBAL" ? me.alcance.iesId ?? "" : "";

  const { institutions, nameOf } = useInstitutions(canView);
  const { programs, programName } = usePrograms("", canView);
  const periodCodes = usePeriodCodes(canView);

  const initial: Filters = { year: String(currentYear()), iesId: "", programId: "" };
  const [draft, setDraft] = useState<Filters>(initial);
  const [applied, setApplied] = useState<Filters>(initial);
  const [page, setPage] = useState(1);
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

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    loadPlans({ ...applied, iesId: isGlobal ? applied.iesId : scopeIesId }, page, controller.signal).then(
      (loaded) => { if (!controller.signal.aborted) { setResult(loaded); setLoading(false); } },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar los planes de condonación.");
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [canView, applied, page, revision, isGlobal, scopeIesId]);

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
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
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
        subtitle="Planes de condonación de los beneficiarios por año, institución y programa."
        actions={canCreate && (
          <Button onClick={() => setCreating(true)}><Plus size={18} aria-hidden />Nuevo plan de condonación</Button>
        )}
      />

      <Surface className="p-4 sm:p-5">
        <form onSubmit={applyFilters} noValidate
          className={`grid items-end gap-4 ${ownStudent ? "sm:grid-cols-[9rem_minmax(0,1fr)_auto]" : "sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_auto]"}`}>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Año <span aria-hidden className="text-danger">*</span></span>
            <input className="input" inputMode="numeric" required maxLength={4} value={draft.year} aria-invalid={!!yearError}
              onChange={(e) => setDraft((d) => ({ ...d, year: e.target.value.replace(/\D/g, "") }))} />
          </label>
          {isGlobal ? (
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Universidad</span>
              <select className="input" value={draft.iesId} onChange={(e) => setDraft((d) => ({ ...d, iesId: e.target.value, programId: "" }))}>
                <option value="">Todas las universidades</option>
                {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
              </select>
            </label>
          ) : (
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Universidad</span>
              <input className="input" value={nameOf(scopeIesId)} disabled />
            </label>
          )}
          {!ownStudent && <label className="grid gap-1.5">
            <span className="field-label mb-0">Programa</span>
            <select className="input" value={draft.programId} onChange={(e) => setDraft((d) => ({ ...d, programId: e.target.value }))}>
              <option value="">Todos los programas</option>
              {/* Without a university, the same program name repeats once per IES. */}
              {programOptions.map((program) => <option key={program.id} value={program.id}>{draftIes ? program.name : `${program.name} · ${nameOf(program.iesId)}`}</option>)}
            </select>
          </label>}
          <Button type="submit" disabled={loading}>Filtrar</Button>
        </form>
        {yearError && <p role="alert" className="mt-2 text-[13px] text-danger">{yearError}</p>}
      </Surface>

      {error && <ErrorState message={error} onRetry={() => setRevision((value) => value + 1)} />}

      <Surface className="@container overflow-hidden p-0">
        <div className="border-b border-line px-5 py-4">
          <p className="text-[15px] font-semibold text-ink">Planes</p>
          <p role="status" className="text-[13px] text-muted">
            {result ? `${total} plan${total === 1 ? "" : "es"} en ${applied.year}` : "Cargando…"}
          </p>
        </div>

        {loading && !result ? (
          <div className="grid gap-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Sprout size={24} />}
            title="No hay planes para mostrar"
            description={applied.iesId || applied.programId ? "Prueba con otro año, universidad o programa." : `No hay planes de condonación registrados en ${applied.year}.`}
          />
        ) : (
          <>
            <div className="grid gap-2 p-3 @min-[1000px]:hidden">
              {rows.map((plan) => (
                <button key={plan.id} type="button" onClick={() => openPlan(plan)} aria-label={`Abrir plan de ${studentName(plan)}, ${plan.year}`}
                  className="press flex w-full items-center gap-3 rounded-[16px] border border-line bg-surface px-4 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusBadge status={plan.status} options={PLAN_STATUS_BADGES} />
                      <span className="text-[12px] text-faint">{plan.year} · Periodo {periodOf(plan)}</span>
                    </span>
                    <span className="mt-1 block text-[15px] font-semibold text-ink wrap-anywhere">{studentName(plan)}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">{nameOf(plan.iesId)} · {programOf(plan)}</span>
                    <span className="mt-1 block text-[13px] text-muted">{planDate(plan.startDate)} – {planDate(plan.endDate)} · {intensity(plan)}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
                </button>
              ))}
            </div>

            <div className="hidden overflow-x-auto @min-[1000px]:block">
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead className="bg-surface-2 text-[13px] font-semibold text-muted">
                  <tr>
                    <th className="w-[7%] px-5 py-3">Año</th>
                    <th className="w-[9%] px-5 py-3">Periodo</th>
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
                      <td className="px-5 py-3 text-[14px]">{plan.year}</td>
                      <td className="px-5 py-3 text-[14px]">{periodOf(plan)}</td>
                      <th scope="row" className="px-5 py-3 text-[14px] font-semibold wrap-anywhere">
                        <button type="button" aria-label={`Abrir plan de ${studentName(plan)}, ${plan.year}`}
                          onClick={(event) => { event.stopPropagation(); openPlan(plan); }} className="rounded-[8px] text-left">
                          {studentName(plan)}
                        </button>
                      </th>
                      <td className="px-5 py-3 text-[14px] wrap-anywhere">{nameOf(plan.iesId)}</td>
                      <td className="px-5 py-3 text-[14px] wrap-anywhere">{programOf(plan)}</td>
                      <td className="px-5 py-3 text-[14px]">
                        <span className="whitespace-nowrap">{planDate(plan.startDate)} – {planDate(plan.endDate)}</span>
                        <span className="block text-[13px] text-muted">{intensity(plan)}</span>
                      </td>
                      <td className="px-5 py-3"><StatusBadge status={plan.status} options={PLAN_STATUS_BADGES} /></td>
                      <td className="pr-5"><ChevronRight size={18} aria-hidden className="text-muted group-hover:text-ink motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 text-[14px]">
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
        isOpen={viewing}
        plan={shownPlan}
        context={shownPlan
          ? { studentName: studentName(shownPlan), institutionName: nameOf(shownPlan.iesId), programName: programOf(shownPlan), periodCode: periodOf(shownPlan) }
          : { studentName: "", institutionName: "", programName: "", periodCode: "" }}
        can={planActions}
        onUpdated={() => { notifyDataChanged(); setRevision((value) => value + 1); }}
        onClose={() => setViewing(false)}
      />

      {creating && (
        <NewPlanModal iesId={isGlobal ? "" : scopeIesId} ownStudent={ownStudent} onClose={() => setCreating(false)}
          onSaved={() => { notifyDataChanged(); setCreating(false); setPage(1); setRevision((value) => value + 1); }} />
      )}
    </div>
  );
}
