import { forgetDraft } from "~/shared/draftMemory";
import { assignmentDraftKey } from "../utils/assignmentDraft";
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ChevronLeft, ClipboardList, Plus } from "lucide-react";
import { puedeNavegar } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { useInstitutions } from "~/modules/institutions/hooks/useInstitutions";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, StatusDot, Surface } from "~/shared/ui/primitives";
import { BottomSheet } from "~/shared/ui/Sheet";
import type { VersionChoice } from "../components/AssignmentForm";
import { gradingService } from "../services/gradingService";
import type { GradingAssignment, GradingModel, PeriodOption, ProgramOption } from "../types/grading.types";
import { formatDate } from "../utils/labels";

const AssignmentForm = lazy(() => import("../components/AssignmentForm").then(m => ({ default: m.AssignmentForm })));

const PAGE_SIZE = 20;

/** Assignment history of one IES (most recent first) and the flow to put a published version in force. */
export function InstitutionGradingModelPage({ iesId, embedded }: { iesId: string; embedded?: boolean }) {
  const usuario = useUsuario();
  const canConfigure = Boolean(usuario?.permisos.includes("modelo:configurar"));
  const canOpenCatalog = puedeNavegar(usuario, "/modelos");
  const { nameOf } = useInstitutions();

  const [assignments, setAssignments] = useState<GradingAssignment[]>([]);
  const [hasNext, setHasNext] = useState(false);
  const [page, setPage] = useState(1);
  const [models, setModels] = useState<GradingModel[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const assignFormId = useId();
  const [assignOpen, setAssignOpen] = useState(false);

  const activeRequest = useRef<AbortSignal | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    activeRequest.current = signal;
    setLoadingMore(false);
    setLoading(true);
    setError("");
    setPage(1);
    Promise.all([gradingService.listAssignments(iesId, 1, PAGE_SIZE, signal), gradingService.listAllModels(signal), gradingService.listPeriods(signal)])
      .then(async ([first, modelList, periodList]) => {
        // Program names are only needed when an assignment targets a program.
        const programList = first.data.some((item) => item.programId) ? await gradingService.listPrograms(iesId, signal) : [];
        if (signal.aborted) return;
        setAssignments(first.data);
        setHasNext(first.meta.hasNext);
        setModels(modelList);
        setPeriods(periodList);
        setPrograms(programList);
      })
      .catch((cause: unknown) => { if (!signal.aborted) setError(cause instanceof Error ? cause.message : "No se pudo cargar el historial."); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [iesId, reload]);

  const loadMore = async () => {
    const signal = activeRequest.current;
    if (!signal || signal.aborted) return;
    setLoadingMore(true);
    try {
      const next = await gradingService.listAssignments(iesId, page + 1, PAGE_SIZE, signal);
      if (next.data.some((item) => item.programId) && programs.length === 0) {
        const list = await gradingService.listPrograms(iesId, signal);
        if (signal.aborted) return;
        setPrograms(list);
      }
      if (signal.aborted) return;
      setAssignments((current) => [...current, ...next.data]);
      setHasNext(next.meta.hasNext);
      setPage((value) => value + 1);
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : "No se pudieron cargar más asignaciones.");
    } finally {
      if (!signal.aborted) setLoadingMore(false);
    }
  };

  const versionNames = useMemo(() => {
    const map = new Map<string, { label: string; modelId: string }>();
    for (const model of models) {
      for (const version of model.versions) map.set(version.id, { label: `${model.name} · versión ${version.version}`, modelId: model.id });
    }
    return map;
  }, [models]);
  const publishedChoices: VersionChoice[] = useMemo(() => models.flatMap((model) => model.versions
    .filter((version) => version.status === "PUBLISHED")
    .sort((a, b) => b.version - a.version)
    .map((version) => ({ id: version.id, label: `${model.name} · versión ${version.version}` }))), [models]);
  const periodCode = (id: string | null) => (id ? periods.find((period) => period.id === id)?.code ?? "Periodo no disponible" : null);
  const programName = (id: string | null) => (id ? programs.find((program) => program.id === id)?.name ?? "Programa no disponible" : "Toda la institución");

  const current = assignments.find((item) => !item.programId && !item.toPeriodId);
  const currentVersion = current ? versionNames.get(current.versionId) : undefined;
  const institutionName = nameOf(iesId);

  const assignAction = canConfigure && !loading && !error
    ? <Button onClick={() => setAssignOpen(true)}><Plus size={18} aria-hidden />Nueva asignación</Button>
    : undefined;

  return (
    <div className="grid gap-6">
      {!embedded && <div>
        <Link to="/instituciones" className="inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-secondary">
          <ChevronLeft size={18} aria-hidden />Instituciones
        </Link>
      </div>}
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl">{institutionName}</h2>
          {assignAction}
        </div>
      ) : <PageHeader title="Modelo de calificación" eyebrow={institutionName}
        subtitle="Qué versión califica a la institución y a cada programa, desde qué periodo. Los periodos cerrados conservan el modelo con el que se calificaron."
        actions={assignAction} />}

      {error && <ErrorState message={error} onRetry={() => setReload((value) => value + 1)} />}

      {loading ? (
        <Surface className="grid gap-3 p-5">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}</Surface>
      ) : !error && assignments.length === 0 ? (
        <Surface className="p-0">
          <EmptyState icon={<ClipboardList size={24} aria-hidden />}
            title="Esta institución aún no tiene modelo"
            description="Asigna una versión publicada para que la institución pueda registrar notas. La primera asignación activa la institución."
            action={canConfigure ? (
              publishedChoices.length
                ? <Button onClick={() => setAssignOpen(true)}><Plus size={18} aria-hidden />Asignar modelo</Button>
                : canOpenCatalog && <Link to="/modelos" className="btn btn-secondary">Ir a modelos para publicar uno</Link>
            ) : undefined} />
        </Surface>
      ) : assignments.length > 0 && (
        <>
          {current && (
            <section aria-labelledby="vigente" className="surface p-5 sm:p-6">
              <p id="vigente" className="text-[13px] font-semibold tracking-[.02em] text-muted uppercase">Vigente para la institución</p>
              <p className="mt-1 text-[22px] font-bold text-ink">{currentVersion?.label ?? "Versión no disponible"}</p>
              <p className="mt-1 text-[15px] text-muted">Desde el periodo {periodCode(current.fromPeriodId)} · registrada el {formatDate(current.registeredAt)}</p>
              {currentVersion && canOpenCatalog && (
                <Link to={`/modelos/${encodeURIComponent(currentVersion.modelId)}?version=${encodeURIComponent(current.versionId)}`}
                  className="btn btn-secondary mt-4">Ver configuración</Link>
              )}
            </section>
          )}

          <section aria-labelledby="historial">
            <h2 id="historial" className="section-label">Historial de asignaciones</h2>
            <ol className="list-group">
              {assignments.map((item) => {
                const version = versionNames.get(item.versionId);
                const active = !item.toPeriodId;
                return (
                  <li key={item.id} className="grid gap-1 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                    <div className="min-w-0">
                      <p className="text-[16px] font-semibold text-ink">
                        {version && canOpenCatalog
                          ? <Link to={`/modelos/${encodeURIComponent(version.modelId)}?version=${encodeURIComponent(item.versionId)}`} className="hover:underline">{version.label}</Link>
                          : version?.label ?? "Versión no disponible"}
                      </p>
                      <p className="text-[14px] text-muted">
                        {programName(item.programId)} · desde {periodCode(item.fromPeriodId)}{item.toPeriodId ? ` hasta ${periodCode(item.toPeriodId)}` : ""}
                      </p>
                      {item.reason && <p className="mt-1 text-[14px] text-ink">«{item.reason}»</p>}
                    </div>
                    <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                      <StatusDot tone={active ? "success" : "neutral"}>{active ? "Vigente" : "Cerrada"}</StatusDot>
                      <span className="text-[13px] text-muted">{formatDate(item.registeredAt)}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
            {hasNext && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" disabled={loadingMore} onClick={loadMore}>{loadingMore ? "Cargando…" : "Ver más"}</Button>
              </div>
            )}
          </section>
        </>
      )}

      {canConfigure && (
        <BottomSheet
          open={assignOpen}
          onOpenChange={setAssignOpen}
          title="Nueva asignación"
          description={`Elige la versión publicada que regirá para ${institutionName}.`}
          footer={
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => { forgetDraft(assignmentDraftKey(publishedChoices, iesId)); setAssignOpen(false); }}>Cancelar</Button>
              <Button type="submit" form={assignFormId} className="w-full sm:w-auto" disabled={publishedChoices.length === 0}>Asignar modelo</Button>
            </div>
          }>
          <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
            <AssignmentForm formId={assignFormId} hideActions versions={publishedChoices} fixedIesId={iesId}
              onCancel={() => setAssignOpen(false)}
              onAssigned={() => { setAssignOpen(false); setReload((value) => value + 1); }} />
          </Suspense>
        </BottomSheet>
      )}
    </div>
  );
}
