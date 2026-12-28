import { useEffect, useState } from "react";
import { ChevronRight, ClipboardCheck } from "lucide-react";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { formatNumber } from "~/modules/students/utils/format";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, EmptyState, ErrorState, PageHeader, SearchField, Skeleton, Surface } from "~/shared/ui/primitives";
import { loadPeriods, notifyDataChanged } from "~/shell/data";
import { ClosureDetailDrawer } from "../components/ClosureDetailDrawer";
import { ACADEMIC_STATUS_BADGES, CLOSURE_STATUS_BADGES } from "../constants/status";
import { CLOSURE_STATUSES, closureService, type ClosureRow, type ClosureStatus } from "../services/closureService";
import { closureErrorText, pendingCutoffs } from "../utils/closure";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 350;

interface Filters { status: "" | ClosureStatus; periodId: string; iesId: string; search: string }

const gradeText = (row: ClosureRow) =>
  row.finalGrade !== null ? formatNumber(row.finalGrade)
    : row.estimatedGrade !== null ? `${formatNumber(row.estimatedGrade)} (estimada)` : "—";

/** What stands out of a record still in the operator's hands. */
function pendingText(row: ClosureRow): string {
  if (row.status !== "OPEN" && row.status !== "CORRECTION_PENDING") return "";
  const pending = pendingCutoffs(row);
  return pending.length > 0 ? `Pendiente: ${pending.join(", ")}` : "Cortes completos";
}

/** Closure of the tracking records: the operator requests it and the administrator approves or returns it. */
export function ClosuresPage() {
  const me = useUsuario();
  const permissions = me?.permisos ?? [];
  const reviews = permissions.includes("ficha:revisar");
  const registers = permissions.includes("ficha:registrar");
  const canView = reviews || registers || (me?.rol !== "ESTUDIANTE" && permissions.includes("reportes:ver"));
  const isGlobal = me?.alcance.tipo === "GLOBAL";
  const { institutions, nameOf } = useInstitutions(canView);

  // The reviewer lands on the records waiting for a decision.
  const [filters, setFilters] = useState<Filters>({ status: reviews ? "CLOSURE_REQUESTED" : "", periodId: "", iesId: "", search: "" });
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [periods, setPeriods] = useState<AcademicPeriod[]>([]);
  const [result, setResult] = useState<{ rows: ClosureRow[]; total: number; totalPages: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // The last record stays mounted while the panel animates out.
  const [shown, setShown] = useState<ClosureRow | null>(null);
  const [viewing, setViewing] = useState(false);
  const open = (row: ClosureRow) => { setShown(row); setViewing(true); };
  const change = (next: Partial<Filters>) => { setFilters((current) => ({ ...current, ...next })); setPage(1); };

  useEffect(() => {
    if (!canView) return;
    let active = true;
    loadPeriods().then((list) => { if (active) setPeriods(list); }, () => undefined);
    return () => { active = false; };
  }, [canView]);

  useEffect(() => {
    const search = searchText.trim();
    if (search === filters.search) return;
    const timer = setTimeout(() => { setFilters((current) => ({ ...current, search })); setPage(1); }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText, filters.search]);

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    closureService.page({
      status: filters.status || undefined, periodId: filters.periodId || undefined,
      iesId: filters.iesId || undefined, search: filters.search || undefined, page, limit: PAGE_SIZE,
    }, controller.signal).then(
      ({ data, meta }) => {
        if (controller.signal.aborted) return;
        // The last record of a page may leave the filter after a decision.
        if (data.length === 0 && page > 1) { setPage(Math.max(1, meta.totalPages)); return; }
        setResult({ rows: data, total: meta.total, totalPages: Math.max(1, meta.totalPages) });
        setLoading(false);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setResult(null);
        setError(closureErrorText(cause, "No se pudieron cargar las fichas."));
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [canView, filters, page, revision]);

  const header = (
    <PageHeader title="Cierre de fichas" subtitle={reviews
      ? "Revisa las fichas que las instituciones envían a cierre: apruébalas o devuélvelas con comentarios."
      : registers
        ? "Revisa qué le falta a cada ficha, solicita su cierre y consulta las que te devuelven."
        : "Consulta el estado y los resultados de las fichas de seguimiento por periodo e institución."} />
  );
  if (!canView) {
    return (
      <div className="grid gap-6">
        {header}
        <Surface className="p-0"><EmptyState icon={<ClipboardCheck size={24} />} title="No tienes acceso al cierre de fichas" description="Esta sección es para el operador de la institución y el administrador." /></Surface>
      </div>
    );
  }

  const rows = result?.rows ?? [];
  const filtered = !!(filters.periodId || filters.iesId || filters.search);
  const emptyText = filters.status === "CLOSURE_REQUESTED" && !filtered
    ? "No hay fichas pendientes de revisión." : "Prueba con otros filtros.";

  return (
    <div className="grid gap-6">
      {header}

      <Surface className="@container p-4 sm:p-5">
        <div className={`grid items-end gap-4 @[30rem]:grid-cols-2 ${isGlobal ? "@[58rem]:grid-cols-4" : "@[58rem]:grid-cols-3"}`}>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Estado de la ficha</span>
            <select className="input" value={filters.status}
              onChange={(event) => change({ status: CLOSURE_STATUSES.find((status) => status === event.target.value) ?? "" })}>
              <option value="">Todos los estados</option>
              {CLOSURE_STATUSES.map((status) => <option key={status} value={status}>{CLOSURE_STATUS_BADGES[status].label}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="field-label mb-0">Periodo</span>
            <select className="input" value={filters.periodId} onChange={(event) => change({ periodId: event.target.value })}>
              <option value="">Todos los periodos</option>
              {periods.map((period) => <option key={period.id} value={period.id}>{period.code}</option>)}
            </select>
          </label>
          {isGlobal && (
            <label className="grid gap-1.5">
              <span className="field-label mb-0">Universidad</span>
              <select className="input" value={filters.iesId} onChange={(event) => change({ iesId: event.target.value })}>
                <option value="">Todas las universidades</option>
                {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
              </select>
            </label>
          )}
          <SearchField label="Buscar estudiante" placeholder="Nombre o documento" maxLength={100} value={searchText} onChange={setSearchText} />
        </div>
      </Surface>

      {error && <ErrorState message={error} onRetry={() => setRevision((value) => value + 1)} />}

      {!error && (
        <Surface className="@container overflow-hidden p-0">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-[15px] font-semibold text-ink">Fichas</h2>
            <p role="status" className="text-[13px] text-muted">{result && !loading ? `${formatNumber(result.total)} ficha${result.total === 1 ? "" : "s"}` : "Cargando…"}</p>
          </div>

          {!result ? (
            <div className="grid gap-3 p-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : rows.length === 0 ? (
            <EmptyState icon={<ClipboardCheck size={24} />} title="No hay fichas para mostrar" description={emptyText} />
          ) : (
            <ul aria-busy={loading} className={loading ? "opacity-60" : undefined}>
              {rows.map((row) => (
                <li key={row.id} className="border-b border-line last:border-b-0">
                  <button type="button" onClick={() => open(row)} aria-label={`Abrir ficha de ${row.beneficiaryName}, ${row.periodCode}`}
                    className="group flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-surface-2">
                    <span className="grid min-w-0 flex-1 gap-x-5 gap-y-2 @[48rem]:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.7fr)] @[48rem]:items-center">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="block text-[15px] font-semibold text-ink">{row.beneficiaryName}</span>
                        <span className="mt-0.5 block text-[13px] text-muted">
                          {[row.documentNumber, isGlobal ? nameOf(row.iesId) : "", row.programName].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] @[48rem]:grid">
                        <span className="text-muted">{row.periodCode} · Nota {gradeText(row)}</span>
                        <StatusBadge status={row.academicStatus} options={ACADEMIC_STATUS_BADGES} />
                      </span>
                      <span className="grid gap-1 text-[13px]">
                        <StatusBadge status={row.status} options={CLOSURE_STATUS_BADGES} />
                        {pendingText(row) && <span className="text-muted [overflow-wrap:anywhere]">{pendingText(row)}</span>}
                      </span>
                    </span>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-faint group-hover:text-ink" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {result && result.totalPages > 1 && (
            <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 text-[14px]">
              <span className="text-muted">Página {page} de {result.totalPages}</span>
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Anterior</Button>
                <Button variant="secondary" disabled={loading || page >= result.totalPages} onClick={() => setPage((value) => value + 1)}>Siguiente</Button>
              </div>
            </div>
          )}
        </Surface>
      )}

      <ClosureDetailDrawer isOpen={viewing} row={shown} institutionName={shown ? nameOf(shown.iesId) : ""} permissions={permissions}
        onUpdated={() => { notifyDataChanged(); setRevision((value) => value + 1); }} onClose={() => setViewing(false)} />
    </div>
  );
}
