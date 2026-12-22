import { useEffect, useState, type FormEvent } from "react";
import { ChevronRight, ClipboardCheck } from "lucide-react";
import { useSearchParams } from "react-router";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { currentPeriod, loadPeriods } from "~/shell/data";
import { TrackingRecordModal } from "../components/TrackingRecordModal";
import { ACADEMIC_STATUS_BADGES, TRACKING_STATUS_BADGES } from "../constants/tracking";
import {
  ACADEMIC_STATUSES,
  TRACKING_STATUSES,
  trackingRecordService,
  type AcademicStatus,
  type TrackingRow,
  type TrackingStatus,
} from "../services/trackingRecordService";
import { cutoffsInline, formatLooseGrade } from "../utils/tracking";

const PAGE_SIZE = 20;

interface Filters { periodId: string; iesId: string; status: "" | TrackingStatus; academicStatus: "" | AcademicStatus; search: string }

const statusParam = (value: string | null): "" | TrackingStatus =>
  TRACKING_STATUSES.includes(value as TrackingStatus) ? (value as TrackingStatus) : "";

/**
 * F5: tracking records of a period, one row per student with the cutoffs on one line.
 * The Administrator reviews the closure requests here; the operator follows its IES.
 */
export function TrackingRecordsPage() {
  const me = useUsuario();
  const canView = !!me && me.rol !== "ESTUDIANTE" &&
    (["ficha:registrar", "ficha:revisar", "reportes:ver"] as const).some((permiso) => me.permisos.includes(permiso));
  const isReviewer = !!me?.permisos.includes("ficha:revisar");
  const isGlobal = me?.alcance.tipo === "GLOBAL";
  const [searchParams] = useSearchParams();
  const { institutions, nameOf } = useInstitutions(canView);

  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [applied, setApplied] = useState<Filters | null>(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ rows: TrackingRow[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<TrackingRow | null>(null);
  const [viewing, setViewing] = useState(false);

  // The reviewer lands on the closure requests of the current period.
  useEffect(() => {
    if (!canView) return;
    let active = true;
    loadPeriods().then(
      (loaded) => {
        if (!active) return;
        setPeriods(loaded);
        const initial: Filters = {
          periodId: currentPeriod(loaded)?.id ?? "",
          iesId: "",
          status: statusParam(searchParams.get("estado")) || (isReviewer ? "CLOSURE_REQUESTED" : ""),
          academicStatus: "",
          search: "",
        };
        setDraft(initial);
        setApplied(initial);
      },
      (cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar los periodos.");
        setLoading(false);
      },
    );
    return () => { active = false; };
    // Only on mount: later changes come from the filters.
  }, [canView]);

  useEffect(() => {
    if (!applied) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    trackingRecordService.page({
      page, limit: PAGE_SIZE,
      periodId: applied.periodId || undefined,
      iesId: isGlobal ? applied.iesId || undefined : undefined,
      status: applied.status || undefined,
      academicStatus: applied.academicStatus || undefined,
      search: applied.search || undefined,
    }, controller.signal).then(
      ({ data, meta }) => { if (!controller.signal.aborted) { setResult({ rows: data, total: meta.total }); setLoading(false); } },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar las fichas de seguimiento.");
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [applied, page, revision, isGlobal]);

  if (!canView) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Fichas de seguimiento" />
        <Surface className="p-0">
          <EmptyState icon={<ClipboardCheck size={24} />} title="No tienes acceso a las fichas de seguimiento" description="Esta sección requiere un permiso sobre las fichas de seguimiento." />
        </Surface>
      </div>
    );
  }

  const apply = (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setPage(1);
    setApplied({ ...draft, search: draft.search.trim() });
    setRevision((value) => value + 1);
  };

  const rows = result?.rows ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const open = (row: TrackingRow) => { setShown(row); setViewing(true); };
  const grade = (row: TrackingRow) =>
    row.finalGrade !== null ? formatLooseGrade(row.finalGrade) : row.estimatedGrade !== null ? `${formatLooseGrade(row.estimatedGrade)} (estimada)` : "—";

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Fichas de seguimiento"
        subtitle={isReviewer
          ? "Revisa las solicitudes de cierre: aprueba la ficha o devuélvela al operador con comentarios."
          : "Notas por corte, estado académico y cierre de las fichas del periodo."}
      />

      <Surface className="@container p-4 sm:p-5">
        {draft ? (
          <form onSubmit={apply} noValidate className="grid items-end gap-4 @[30rem]:grid-cols-2 @[58rem]:grid-cols-4">
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Periodo</span>
              <select className="input" value={draft.periodId} onChange={(e) => setDraft({ ...draft, periodId: e.target.value })}>
                <option value="">Todos los periodos</option>
                {periods.map((period) => <option key={period.id} value={period.id}>{period.code}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Estado de la ficha</span>
              <select className="input" value={draft.status} onChange={(e) => setDraft({ ...draft, status: statusParam(e.target.value) })}>
                <option value="">Todos los estados</option>
                {TRACKING_STATUSES.map((status) => <option key={status} value={status}>{TRACKING_STATUS_BADGES[status].label}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Estado académico</span>
              <select className="input" value={draft.academicStatus}
                onChange={(e) => setDraft({ ...draft, academicStatus: (ACADEMIC_STATUSES as readonly string[]).includes(e.target.value) ? (e.target.value as AcademicStatus) : "" })}>
                <option value="">Todos</option>
                {ACADEMIC_STATUSES.map((status) => <option key={status} value={status}>{ACADEMIC_STATUS_BADGES[status].label}</option>)}
              </select>
            </label>
            {isGlobal && (
              <label className="grid gap-1.5">
                <span className="field-label mb-0">Universidad</span>
                <select className="input" value={draft.iesId} onChange={(e) => setDraft({ ...draft, iesId: e.target.value })}>
                  <option value="">Todas las universidades</option>
                  {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
                </select>
              </label>
            )}
            <label className="grid gap-1.5 @[30rem]:col-span-2">
              <span className="field-label mb-0">Estudiante</span>
              <input className="input" type="search" maxLength={150} placeholder="Nombre o documento" value={draft.search}
                onChange={(e) => setDraft({ ...draft, search: e.target.value })} />
            </label>
            <div className="flex gap-2 @[30rem]:col-span-2 @[58rem]:justify-end">
              <Button type="submit" disabled={loading}>Filtrar</Button>
            </div>
          </form>
        ) : (
          <Skeleton className="h-11 w-full" />
        )}
      </Surface>

      {error && <ErrorState message={error} onRetry={() => setRevision((value) => value + 1)} />}

      <Surface className="@container overflow-hidden p-0">
        <div className="border-b border-line px-5 py-4">
          <p className="text-[15px] font-semibold text-ink">Fichas</p>
          <p role="status" className="text-[13px] text-muted">{result ? `${total} ficha${total === 1 ? "" : "s"}` : "Cargando…"}</p>
        </div>

        {loading && !result ? (
          <div className="grid gap-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck size={24} />}
            title="No hay fichas para mostrar"
            description={applied?.status === "CLOSURE_REQUESTED" ? "No hay solicitudes de cierre pendientes con estos filtros." : "Prueba con otros filtros."}
          />
        ) : (
          <>
            <div className="grid gap-2 p-3 @min-[1000px]:hidden">
              {rows.map((row) => (
                <button key={row.id} type="button" onClick={() => open(row)} aria-label={`Abrir ficha de ${row.beneficiaryName}, periodo ${row.periodCode}`}
                  className="press flex w-full items-center gap-3 rounded-[16px] border border-line bg-surface px-4 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <StatusBadge status={row.status} options={TRACKING_STATUS_BADGES} />
                      <StatusBadge status={row.academicStatus} options={ACADEMIC_STATUS_BADGES} />
                    </span>
                    <span className="mt-1 block text-[15px] font-semibold text-ink wrap-anywhere">{row.beneficiaryName}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">{row.documentNumber} · {row.programName} · {row.periodCode}</span>
                    <span className="mt-1 block text-[13px] text-ink"><Cutoffs row={row} /> · Final {grade(row)}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
                </button>
              ))}
            </div>

            <div className="hidden overflow-x-auto @min-[1000px]:block">
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead className="bg-surface-2 text-[13px] font-semibold text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3">Estudiante</th>
                    {isGlobal && <th scope="col" className="px-5 py-3">Universidad</th>}
                    <th scope="col" className="px-5 py-3">Programa</th>
                    <th scope="col" className="px-5 py-3">Periodo</th>
                    <th scope="col" className="px-5 py-3">Cortes</th>
                    <th scope="col" className="px-5 py-3">Nota final</th>
                    <th scope="col" className="px-5 py-3">Estado académico</th>
                    <th scope="col" className="px-5 py-3">Ficha</th>
                    <th scope="col" className="w-12"><span className="sr-only">Abrir ficha</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} onClick={() => open(row)} className="group cursor-pointer border-t border-line align-middle text-ink transition-colors hover:bg-surface-2">
                      <th scope="row" className="px-5 py-3 text-[14px] font-semibold">
                        <button type="button" onClick={(event) => { event.stopPropagation(); open(row); }}
                          aria-label={`Abrir ficha de ${row.beneficiaryName}, periodo ${row.periodCode}`} className="rounded-[8px] text-left wrap-anywhere">
                          {row.beneficiaryName}
                        </button>
                        <span className="block text-[13px] font-normal text-muted">{row.documentNumber}</span>
                      </th>
                      {isGlobal && <td className="px-5 py-3 text-[14px] wrap-anywhere">{nameOf(row.iesId)}</td>}
                      <td className="px-5 py-3 text-[14px] wrap-anywhere">{row.programName}</td>
                      <td className="px-5 py-3 text-[14px]">{row.periodCode}</td>
                      <td className="px-5 py-3 text-[14px]"><Cutoffs row={row} /></td>
                      <td className="px-5 py-3 text-[14px] whitespace-nowrap">{grade(row)}</td>
                      <td className="px-5 py-3"><StatusBadge status={row.academicStatus} options={ACADEMIC_STATUS_BADGES} /></td>
                      <td className="px-5 py-3"><StatusBadge status={row.status} options={TRACKING_STATUS_BADGES} /></td>
                      <td className="pr-5"><ChevronRight size={18} aria-hidden className="text-muted group-hover:text-ink" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 text-[14px]">
          <span className="text-muted">{result ? `Página ${page} de ${totalPages}` : "—"}</span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Anterior</Button>
            <Button variant="secondary" disabled={loading || !result || page >= totalPages} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
          </div>
        </div>
      </Surface>

      <TrackingRecordModal
        isOpen={viewing}
        onClose={() => setViewing(false)}
        beneficiary={shown ? { id: shown.beneficiaryId, fullName: shown.beneficiaryName } : null}
        institutionName={shown ? nameOf(shown.iesId) : ""}
        programName={shown?.programName}
        periodId={shown?.periodId}
        onChanged={() => setRevision((value) => value + 1)}
      />
    </div>
  );
}

/** The cutoffs of a row on one line; drafts are marked so they are not read as final. */
function Cutoffs({ row }: { row: TrackingRow }) {
  const items = cutoffsInline(row.components, row.cutoffGrades);
  return (
    <span className="whitespace-nowrap">
      {items.map((item, index) => (
        <span key={item.id}>
          {index > 0 && <span aria-hidden className="text-faint"> · </span>}
          <span className="text-muted">{item.label} </span>
          <span className={item.draft ? "italic text-muted" : "font-semibold"}>{item.value}</span>
          {item.draft && <span className="sr-only"> (borrador)</span>}
        </span>
      ))}
    </span>
  );
}
