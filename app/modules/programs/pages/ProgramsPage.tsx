import { lazy, Suspense, useCallback, useState } from "react";
import { Plus } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { invalidatePrograms } from "~/modules/students/hooks/usePrograms";
import { notifyDataChanged } from "~/shell/data";
import { FilterSelect } from "~/shared/ui/FilterPanel";
import { Button, ErrorState, Skeleton, Surface } from "~/shared/ui/primitives";
import { Directory } from "~/modules/institutions/components/Directory";
import { InstitutionDetail } from "~/modules/institutions/components/InstitutionDetail";
import { useDirectory, useResource } from "~/modules/institutions/hooks/useDirectory";
import { institutionService } from "~/modules/institutions/services/institutionService";
import { ProgramStatusModal } from "../components/ProgramStatusModal";
import { ProgramTable } from "../components/ProgramTable";
import { PROGRAM_SCHEDULE_LABELS, PROGRAM_SCHEDULES } from "../constants/programs";
import { programService } from "../services/programService";
import type { Program } from "../types/program.types";

const ProgramFormModal = lazy(() => import("../components/ProgramFormModal").then(m => ({ default: m.ProgramFormModal })));
const ProgramDetail = lazy(() => import("../components/ProgramFormModal").then(m => ({ default: m.ProgramDetail })));

type Action = { type: "create" } | { type: "view"; id: string } | { type: "edit" | "status"; program: Program };

export function ProgramsPage({ institutionId }: { institutionId: string }) {
  const institution = useResource(useCallback((signal: AbortSignal) => institutionService.getById(institutionId, signal), [institutionId]),
    "No pudimos consultar la institución.");
  if (institution.error) return <ErrorState message={institution.error} onRetry={institution.retry} />;
  if (!institution.data) return <Skeleton className="h-48" />;
  return <div className="grid gap-8">
    <InstitutionDetail ies={institution.data} refresh={institution.replaceData} />
    <Programs iesId={institutionId} name={institution.data.name} />
  </div>;
}

function Programs({ iesId, name }: { iesId: string; name: string }) {
  const canWrite = Boolean(useUsuario()?.permisos.includes("ies:configurar"));
  const [action, setAction] = useState<Action | null>(null);
  const filters = useDirectory();
  const { search, page, params, value, edit } = filters;
  const schedule = PROGRAM_SCHEDULES.find(value => value === params.get("schedule"));
  const flag = params.get("active");
  const active = flag === "true" ? true : flag === "false" ? false : undefined;
  const list = useResource(useCallback((signal: AbortSignal) => programService.getAll({ iesId, schedule, active, search, page, limit: 20 }, signal),
    [iesId, schedule, active, search, page]), "No pudimos consultar los programas.");
  const stats = useResource(useCallback((signal: AbortSignal) => programService.stats(iesId, signal), [iesId]), "No pudimos consultar los totales.");
  function close() { setAction(null); }
  function refresh() {
    close();
    invalidatePrograms(iesId);
    notifyDataChanged();
    list.retry();
    stats.retry();
  }
  return <section className="grid min-w-0 gap-4" aria-labelledby="programs-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="programs-title" className="text-[22px] font-bold">Programas académicos</h2>
      {canWrite && <Button onClick={() => setAction({ type: "create" })}><Plus size={18} />Nuevo programa</Button>}
    </div>
    {stats.error ? <ErrorState message={stats.error} onRetry={stats.retry} /> : stats.data ?
      <Surface className="p-4 sm:p-5">
        <dl aria-label="Totales de la institución" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Object.entries({ Programas: stats.data.total, Activos: stats.data.active, Inactivos: stats.data.inactive,
            "Beneficiarios vinculados": stats.data.linkedBeneficiaries }).map(([label, value]) =>
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="tnum text-2xl font-bold">{value.toLocaleString("es-CO")}</dd>
            </div>)}
        </dl>
      </Surface> : <Skeleton className="h-16" />}
    <Directory filters={filters} placeholder="Nombre del programa" filtered={Boolean(search || schedule || active !== undefined)}
      meta={list.data?.meta} error={list.error} retry={list.retry} empty="Esta institución aún no tiene programas"
      controls={<>
        <FilterSelect label="Jornada" value={value("schedule")} onChange={next => edit("schedule", next)}
          options={PROGRAM_SCHEDULES.map(option => ({ value: option, label: PROGRAM_SCHEDULE_LABELS[option] }))} />
        <FilterSelect label="Estado" value={value("active")} onChange={next => edit("active", next)}
          options={[{ value: "true", label: "Activos" }, { value: "false", label: "Inactivos" }]} />
      </>}>
      {list.data && <ProgramTable programs={list.data.data} onView={id => setAction({ type: "view", id })} />}
    </Directory>
    {action?.type === "view" && <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
      <ProgramDetail id={action.id} iesId={iesId} onClose={close}
        onAction={canWrite ? (type, program) => setAction({ type, program }) : undefined} />
    </Suspense>}
    {canWrite && (action?.type === "create" || action?.type === "edit") &&
      <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
        <ProgramFormModal iesId={iesId} institutionName={name} program={action.type === "edit" ? action.program : null}
          onClose={close} onSaved={refresh} />
      </Suspense>}
    {canWrite && action?.type === "status" && <ProgramStatusModal program={action.program} onClose={close} onSaved={refresh} />}
  </section>;
}
