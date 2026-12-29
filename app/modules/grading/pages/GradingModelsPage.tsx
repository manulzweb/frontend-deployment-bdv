import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, Plus, SlidersHorizontal } from "lucide-react";
import { puedeEditarCatalogo } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { FilterPanel, FilterSearch, FilterSelect } from "~/shared/ui/FilterPanel";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { gradingService } from "../services/gradingService";
import type { GradingModel, ModelType } from "../types/grading.types";
import { MODEL_TYPE_LABEL, VERSION_STATUS_BADGE, formatDate } from "../utils/labels";

const ModelWizard = lazy(() => import("../components/ModelWizard").then(m => ({ default: m.ModelWizard })));

const PAGE_SIZE = 20;
const TYPE_OPTIONS = (["CUTOFFS", "SINGLE_GRADE"] as const).map((value) => ({ value, label: MODEL_TYPE_LABEL[value] }));
const NO_FILTERS: { search: string; type: "" | ModelType } = { search: "", type: "" };

function latestVersion(model: GradingModel) {
  return [...model.versions].sort((a, b) => b.version - a.version)[0];
}

export function GradingModelsPage() {
  const navigate = useNavigate();
  const usuario = useUsuario();
  const canConfigure = puedeEditarCatalogo(usuario);
  const [searchParams, setSearchParams] = useSearchParams();
  const creating = canConfigure && searchParams.get("nuevo") === "1";

  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [models, setModels] = useState<GradingModel[]>([]);
  const [meta, setMeta] = useState<{ total: number; totalPages: number; hasNext: boolean; hasPrev: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const applyFilters = (next: typeof NO_FILTERS) => { setDraft(next); setApplied({ ...next, search: next.search.trim() }); setPage(1); };

  useEffect(() => {
    if (creating) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    gradingService.listModels({ search: applied.search || undefined, modelType: applied.type || undefined, page, limit: PAGE_SIZE }, controller.signal)
      .then((result) => { setModels(result.data); setMeta(result.meta); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar los modelos.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [applied, page, reload, creating]);

  const openWizard = () => setSearchParams({ nuevo: "1" });
  const closeWizard = () => setSearchParams({}, { replace: false });

  if (creating) return <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}><ModelWizard mode="create" onClose={closeWizard} /></Suspense>;

  const filtered = Boolean(applied.search || applied.type);

  return (
    <div className="grid gap-6">
      <PageHeader title="Plantillas de modelo de calificaciones"
        subtitle="Cómo califica cada institución: escala, cortes, pesos y reglas. Una versión publicada no cambia; se asigna a instituciones y programas desde un periodo."
        actions={canConfigure ? <Button onClick={openWizard}><Plus size={18} aria-hidden />Crear plantilla</Button> : undefined} />

      <FilterPanel onSubmit={() => applyFilters(draft)} onClear={filtered ? () => applyFilters(NO_FILTERS) : undefined}>
        <FilterSearch label="Buscar" placeholder="Código o nombre" value={draft.search} onChange={(search) => setDraft((d) => ({ ...d, search }))} />
        <FilterSelect label="Tipo" value={draft.type} options={TYPE_OPTIONS} onChange={(type) => setDraft((d) => ({ ...d, type }))} />
      </FilterPanel>

      {error && <ErrorState message={error} onRetry={() => setReload((value) => value + 1)} />}

      <Surface className="overflow-hidden p-0" aria-busy={loading}>
        {loading && models.length === 0 ? (
          <div className="grid gap-px">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="list-row"><div className="grid flex-1 gap-2"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-1/3" /></div></div>
            ))}
          </div>
        ) : models.length === 0 && !error ? (
          <EmptyState icon={<SlidersHorizontal size={24} aria-hidden />}
            title={filtered ? "Ninguna plantilla coincide" : "Aún no hay plantillas"}
            description={filtered ? "Prueba con otro código, nombre o tipo." : "Crea una plantilla y simula sus resultados antes de publicarla."}
            action={filtered
              ? <Button variant="secondary" onClick={() => applyFilters(NO_FILTERS)}>Limpiar filtros</Button>
              : canConfigure ? <Button onClick={openWizard}><Plus size={18} aria-hidden />Crear plantilla</Button> : undefined} />
        ) : (
          <>
            <ul className={`list-group rounded-none shadow-none lg:hidden ${loading ? "opacity-60" : ""}`}>
              {models.map((model) => {
                const latest = latestVersion(model);
                return (
                  <li key={model.id}>
                    <Link to={`/modelos/${encodeURIComponent(model.id)}`} className="list-row press py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-semibold text-ink">{model.name}</span>
                        <span className="mt-0.5 block text-[14px] text-muted">{MODEL_TYPE_LABEL[model.modelType]}</span>
                        {latest && (
                          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[14px] text-muted">
                            Versión {latest.version}<StatusBadge status={latest.status} options={VERSION_STATUS_BADGE} />
                          </span>
                        )}
                      </span>
                      <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <table className={`hidden w-full text-left lg:table lg:[&_tr>:first-child]:pl-8 ${loading ? "opacity-60" : ""}`}>
              <caption className="sr-only">Plantillas de modelo de calificaciones</caption>
              <thead>
                <tr className="border-b border-line text-[13px]">
                  <th scope="col" className="px-5 py-3 font-semibold">Plantilla</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Última versión</th>
                  <th scope="col" className="px-5 py-3 text-center font-semibold">Versiones</th>
                  <th scope="col" className="px-5 py-3 text-center font-semibold">Actualizado</th>
                  <th scope="col" className="w-16"><span className="sr-only">Abrir plantilla</span></th>
                </tr>
              </thead>
              <tbody>
                {models.map((model) => {
                  const latest = latestVersion(model);
                  return (
                    <tr key={model.id} onClick={() => void navigate(`/modelos/${encodeURIComponent(model.id)}`)}
                      className="group cursor-pointer border-b border-line transition-colors last:border-0 hover:bg-surface-2">
                      <th scope="row" className="px-5 py-3 font-normal">
                        <span className="block text-[16px] font-semibold text-ink">{model.name}</span>
                        <span className="block text-[14px] text-muted">{MODEL_TYPE_LABEL[model.modelType]}</span>
                      </th>
                      <td className="px-5 py-3 text-[15px]">
                        {latest ? <span className="inline-flex items-center gap-4"><span className="tnum">v{latest.version}</span><StatusBadge status={latest.status} options={VERSION_STATUS_BADGE} /></span> : "—"}
                      </td>
                      <td className="tnum px-5 py-3 text-center text-[15px]">{model.versions.length}</td>
                      <td className="px-5 py-3 text-center text-[15px] text-muted">{formatDate(model.updatedAt)}</td>
                      <td className="pr-2">
                        <Link to={`/modelos/${encodeURIComponent(model.id)}`} aria-label={`Abrir plantilla ${model.name}`}
                          onClick={(event) => event.stopPropagation()}
                          className="ml-auto grid size-11 place-items-center rounded-[12px] text-muted group-hover:text-ink">
                          <ChevronRight size={18} aria-hidden className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </Surface>

      {meta && meta.totalPages > 1 && (
        <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" disabled={!meta.hasPrev || loading} onClick={() => setPage((value) => value - 1)}>
            <ChevronLeft size={18} aria-hidden />Anterior
          </Button>
          <span className="tnum order-first w-full text-center text-[14px] text-muted sm:order-none sm:w-auto">Página {page} de {meta.totalPages} · {meta.total} plantillas</span>
          <Button variant="secondary" disabled={!meta.hasNext || loading} onClick={() => setPage((value) => value + 1)}>
            Siguiente<ChevronRight size={18} aria-hidden />
          </Button>
        </nav>
      )}
    </div>
  );
}
