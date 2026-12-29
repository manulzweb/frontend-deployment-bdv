import { useRemembered } from "~/shared/useRemembered";
import { useCalendarOptions } from "../utils/useCalendarOptions";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus } from "lucide-react";
import { tienePermiso } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { sanitizeApiMessage } from "~/shared/api/httpClient";
import { notifyDataChanged as notify } from "~/shell/data";
import { Modal } from "~/shared/components/Modal";
import { FilterPanel, FilterSearch, FilterSelect } from "~/shared/ui/FilterPanel";
import { BottomSheet } from "~/shared/ui/Sheet";
import { Button, EmptyState, PageHeader, SegmentedControl, Surface } from "~/shared/ui/primitives";
import type { Action } from "../components/PeriodAction";
import { Pager, PeriodData } from "../components/PeriodData";
import { PeriodInstitutions } from "../components/PeriodInstitutions";
import { PeriodStatusBadge } from "../components/PeriodStatusBadge";
import { PeriodTable } from "../components/PeriodTable";
import { periodService } from "../services/periodService";
import type { AcademicPeriod, PeriodStatus } from "../types/period.types";
import { displayWindowName, formatDisplayDate as date } from "../utils/date";

const PeriodAction = lazy(() => import("../components/PeriodAction").then(m => ({ default: m.PeriodAction })));
const PeriodFormModal = lazy(() => import("../components/PeriodFormModal").then(m => ({ default: m.PeriodFormModal })));

const STATUS_OPTIONS: { value: PeriodStatus; label: string }[] = [
  { value: "SCHEDULED", label: "Programado" }, { value: "OPEN", label: "Abierto" }, { value: "CLOSED", label: "Cerrado" },
];
const NO_FILTERS: { search: string; status: PeriodStatus | "" } = { search: "", status: "" };

function Detail({ period, close, saved }: {
  period: AcademicPeriod; close: () => void; saved: () => void;
}) {
  const user = useUsuario();
  const configure = tienePermiso(user, "ies:configurar");
  const canApproveClosure = tienePermiso(user, "periodo:cierre:aprobar");
  const canReopen = tienePermiso(user, "periodo:reabrir");
  const canManageIesClosures = configure || canApproveClosure || tienePermiso(user, "periodo:cierre:solicitar");
  const [view, setView] = useState<"summary" | "edit" | "ies">("summary");
  const [action, setAction] = useState<Action>();
  const [pending, setPending] = useRemembered(`period-ies:${period.id}/pending`, false);
  const back = () => setView("summary");
  const hasActions = canManageIesClosures || (canReopen && period.status === "CLOSED");
  if (view === "edit" && configure) return <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}><PeriodFormModal period={period} cancel={back} saved={saved} /></Suspense>;
  if (view === "ies") return <Modal isOpen size="4xl" onClose={close} title="Gestión por institución">
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" onClick={back}>Volver al periodo</Button>
        <strong className="break-all">{period.code}</strong>
      </div>
      {period.status === "OPEN" && <SegmentedControl label="Instituciones" value={pending ? "pending" : "all"}
        options={[{ value: "all", label: "Instituciones" }, { value: "pending", label: "Pendientes" }]}
        onChange={value => setPending(value === "pending")} />}
      <PeriodInstitutions key={String(pending)} period={period} pending={pending} changed={notify} />
    </div>
  </Modal>;

  return <>
    <BottomSheet
      open
      onOpenChange={open => { if (!open && !action) close(); }}
      title="Detalle del periodo"
      footer={hasActions &&
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          {canManageIesClosures &&
            <Button variant="secondary" className="w-full sm:w-auto" onClick={() => setView("ies")}>Plazos y cierres por IES</Button>}
          {configure && <Button variant="secondary" className="w-full sm:w-auto" onClick={() => setView("edit")}>{period.status === "CLOSED" ? "Editar código" : "Editar periodo"}</Button>}
          {configure && period.status === "SCHEDULED" && <Button className="w-full sm:w-auto" onClick={() => setAction({ type: "open" })}>Abrir periodo</Button>}
          {canApproveClosure && period.status === "OPEN" &&
            <Button variant="danger" className="w-full sm:w-auto" onClick={() => setAction({ type: "close" })}>Cerrar periodo</Button>}
          {canReopen && period.status === "CLOSED" &&
            <Button className="w-full sm:w-auto" onClick={() => setAction({ type: "reopen" })}>Reabrir periodo</Button>}
        </div>
      }
    >
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="break-all text-xl">{period.code}</strong><PeriodStatusBadge status={period.status} />
        </div>
        <dl className="tnum grid gap-3">
          {[["Inicio", period.startDate], ["Fin", period.endDate], ["Plazo de notas", period.gradeDeadline]].map(([label, value]) =>
            <div key={label} className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">{label}</dt><dd>{date(value)}</dd>
            </div>)}
        </dl>
        {period.selfReportWindows.length > 0 && <section className="grid gap-2 border-t border-line pt-4">
          <h3 className="font-semibold">Autorreportes</h3>
          {period.selfReportWindows.map((w, i) => <div key={i} className="grid gap-1">
            <span className="break-words">Ventana {i + 1}{w.name && ` · ${sanitizeApiMessage(displayWindowName(w.name))}`}</span>
            <span className="tnum text-sm text-muted">{date(w.startDate)} – {date(w.endDate)}</span>
          </div>)}
        </section>}
      </div>
    </BottomSheet>
    {action && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
      <PeriodAction action={action} period={period} cancel={() => setAction(undefined)} saved={saved} />
    </Suspense>}
  </>;
}

export function PeriodsPage() {
  const user = useUsuario();
  const [params, setParams] = useSearchParams();
  const canConfigure = tienePermiso(user, "ies:configurar");
  const canSeePending = canConfigure || tienePermiso(user, "periodo:cierre:aprobar") || tienePermiso(user, "periodo:cierre:solicitar");
  const id = params.get("id") ?? "";
  const pending = params.get("pendientes") === "1" && canSeePending;
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const applyFilters = (next: typeof NO_FILTERS) => { setDraft(next); setApplied({ ...next, search: next.search.trim() }); setPage(1); };
  const list = useCallback((signal: AbortSignal) =>
    periodService.page(page, pending ? { status: "OPEN" } : applied, signal),
    [page, pending, applied]);
  const detail = useCallback((signal: AbortSignal) => periodService.getById(id, signal), [id]);
  const navigate = (pendingView: boolean, periodId?: string) => {
    const next = new URLSearchParams(params);
    if (pendingView) next.set("pendientes", "1"); else next.delete("pendientes");
    if (periodId) next.set("id", periodId); else next.delete("id");
    setParams(next, { replace: true, preventScrollReset: true });
  };
  function saved() {
    notify();
    setVersion(v => v + 1);
    setPage(1);
  }

  return <div className="grid min-w-0 gap-4">
    <PageHeader title="Periodos académicos" subtitle={user?.rol === "ESTUDIANTE"
      ? "Consulta cuándo empieza y termina cada semestre, y sus fechas de autorreporte. Fechas en hora de Bogotá."
      : "Calendario, ventanas de registro y cierres por institución. Fechas en hora de Bogotá."}
      actions={canConfigure &&
        <Button onClick={() => setCreating(true)}><Plus size={18} aria-hidden />Nuevo periodo</Button>} />
    {canSeePending && <div className="max-w-md">
      <SegmentedControl label="Vista de periodos" value={pending ? "pending" : "all"}
        options={[{ value: "all", label: "Periodos" }, { value: "pending", label: "Pendientes" }]}
        onChange={value => { setPage(1); navigate(value === "pending"); }} />
    </div>}
    {!pending && <FilterPanel onSubmit={() => applyFilters(draft)}
      onClear={applied.search || applied.status ? () => applyFilters(NO_FILTERS) : undefined}>
      <FilterSearch label="Buscar" placeholder="Código del periodo" value={draft.search} onChange={search => setDraft(d => ({ ...d, search }))} />
      <FilterSelect label="Estado" value={draft.status} options={STATUS_OPTIONS} onChange={status => setDraft(d => ({ ...d, status }))} />
    </FilterPanel>}
    <Surface className={pending ? "grid min-w-0 gap-4 p-4 sm:p-6" : "min-w-0 overflow-hidden p-0"}>
      {pending && <h2 className="text-xl font-bold">Solicitudes de cierre pendientes</h2>}
      <PeriodData key={version} load={list}>{({ data, meta }) => <>
        {pending ? <>
          {data.length > 0 && <label className="grid gap-1 sm:max-w-40">
            <span className="field-label mb-0">Periodo abierto</span>
            <select className="input" value={id || data[0].id} onChange={e => navigate(true, e.target.value)}>
              {id && !data.some(p => p.id === id) && <option value={id}>Periodo del enlace</option>}
              {data.map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
            </select>
          </label>}
          {!data.length && !id && <EmptyState title="No hay periodos abiertos" />}
          {id ? (
            <PeriodData load={detail}>{period => <>
              <strong className="break-all">{period.code}</strong>
              <PeriodInstitutions key={period.id} period={period} pending changed={notify} />
            </>}</PeriodData>
          ) : (
            data.length > 0 && <PeriodInstitutions key={data[0].id} period={data[0]} pending changed={notify} />
          )}
        </> : data.length ? <PeriodTable periods={data} select={value => navigate(false, value)} /> :
          <EmptyState title="No hay periodos para mostrar" description="Revisa el código o cambia el filtro de estado." />}
        <Pager meta={meta} onChange={next => { setPage(next); if (pending) navigate(true); }} />
      </>}</PeriodData>
    </Surface>
    {!pending && id && <PeriodData key={version} load={detail} dismiss={() => navigate(false)}>{period =>
      <Detail period={period} close={() => navigate(false)} saved={saved} />}
    </PeriodData>}
    {creating && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
      <PeriodFormModal cancel={() => setCreating(false)} saved={period => {
        setCreating(false); applyFilters(NO_FILTERS); saved(); navigate(false, period.id);
      }} />
    </Suspense>}
  </div>;
}
