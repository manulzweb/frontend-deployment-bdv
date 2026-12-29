import { useRemembered } from "~/shared/useRemembered";
import { forgetDraft } from "~/shared/draftMemory";
import { assignmentDraftKey } from "../utils/assignmentDraft";
import { lazy, Suspense, useEffect, useId, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Building2, Check, ChevronLeft, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { puedeEditarCatalogo } from "~/features/auth/rbac";
import { useUsuario } from "~/features/auth/session";
import { notifyDataChanged } from "~/shell/data";
import { ApiError } from "~/shared/api/httpClient";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { Button, ErrorState, PageHeader, Skeleton, Surface } from "~/shared/ui/primitives";
import { BottomSheet, ConfirmationDialog } from "~/shared/ui/Sheet";
import { apiProblems } from "../components/apiProblems";
import { VersionDetails } from "../components/VersionDetails";
import { formFromContent, publishIssues } from "../schemas/modelForm";
import { gradingService } from "../services/gradingService";
import type { GradingModel, GradingModelVersion } from "../types/grading.types";
import { MODEL_TYPE_LABEL, VERSION_STATUS_BADGE, formatDate } from "../utils/labels";

const AssignmentForm = lazy(() => import("../components/AssignmentForm").then(m => ({ default: m.AssignmentForm })));
const ModelWizard = lazy(() => import("../components/ModelWizard").then(m => ({ default: m.ModelWizard })));

export function GradingModelDetailPage({ modelId }: { modelId: string }) {
  const usuario = useUsuario();
  const canConfigure = puedeEditarCatalogo(usuario);
  const canAssign = Boolean(usuario?.permisos.includes("modelo:configurar"));
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [model, setModel] = useState<GradingModel | null>(null);
  const [modelError, setModelError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [version, setVersion] = useState<GradingModelVersion | null>(null);
  const [versionError, setVersionError] = useState("");
  const [reloadModel, setReloadModel] = useState(0);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const revisionKey = `grading-revision:${version?.id ?? ""}`;
  const [revisionReason, setRevisionReason] = useRemembered(revisionKey, "");
  const [publishOpen, setPublishOpen] = useState(false);
  const assignFormId = useId();
  const [assignOpen, setAssignOpen] = useState(false);

  const sortedVersions = model ? [...model.versions].sort((a, b) => b.version - a.version) : [];
  const selectedId = searchParams.get("version") ?? sortedVersions[0]?.id ?? null;
  const editing = canConfigure && searchParams.get("editar") === "1" && version?.status === "DRAFT" && version.id === selectedId;

  useEffect(() => {
    const controller = new AbortController();
    setModelError(null);
    gradingService.getModel(modelId, controller.signal)
      .then(setModel)
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setModelError({
          message: cause instanceof Error ? cause.message : "No se pudo cargar el modelo.",
          notFound: cause instanceof ApiError && cause.status === 404,
        });
      });
    return () => controller.abort();
  }, [modelId, reloadModel]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    setVersionError("");
    setVersion((current) => (current?.id === selectedId ? current : null));
    gradingService.getVersion(selectedId, controller.signal)
      .then(value => { if (!controller.signal.aborted && value.model.id === modelId) setVersion(value); else if (!controller.signal.aborted) setVersionError("La versión no pertenece al modelo."); })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setVersionError(cause instanceof Error ? cause.message : "No se pudo cargar la versión.");
      });
    return () => controller.abort();
  }, [modelId, selectedId, reloadVersion]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value === null) next.delete(key); else next.set(key, value);
    setSearchParams(next);
  };

  if (modelError) {
    return (
      <div className="grid gap-6">
        <PageHeader title={modelError.notFound ? "Modelo no encontrado" : "Modelo de calificación"} />
        {modelError.notFound
          ? <p className="text-[16px] text-muted">El modelo no existe o ya no está disponible. <Link to="/modelos" className="font-semibold text-secondary underline">Volver al catálogo</Link></p>
          : <ErrorState message={modelError.message} onRetry={() => setReloadModel((value) => value + 1)} />}
      </div>
    );
  }

  if (editing && version) {
    return (
      <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
        <ModelWizard key={version.id} mode="edit" version={version}
          onClose={() => setParam("editar", null)}
          onSaved={(saved) => { setVersion(saved); setParam("editar", null); setReloadModel((value) => value + 1); }} />
      </Suspense>
    );
  }

  const isDraft = version?.status === "DRAFT";
  const isPublished = version?.status === "PUBLISHED";
  const blockers = version && isDraft ? publishIssues(formFromContent(version, version.model)) : [];

  return (
    <div className="grid gap-6">
      <div>
        <Link to="/modelos" className="inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-secondary">
          <ChevronLeft size={18} aria-hidden />Modelos
        </Link>
      </div>

      {model ? (
        <PageHeader title={model.name}
          subtitle={MODEL_TYPE_LABEL[model.modelType]}
          actions={version && version.id === selectedId && version.model.id === modelId ? (
            isDraft && canConfigure ? (
              <>
                <Button variant="secondary" onClick={() => setParam("editar", "1")}><PencilLine size={18} aria-hidden />Editar borrador</Button>
                <Button variant="accent" disabled={blockers.length > 0} onClick={() => setPublishOpen(true)}>
                  <Check size={18} aria-hidden />Publicar versión
                </Button>
              </>
            ) : isPublished && canAssign ? (
              <>
                {canConfigure && sortedVersions[0]?.id === version.id && <Button variant="secondary" onClick={() => setRevisionOpen(true)}>Crear nueva versión</Button>}
                <Button onClick={() => setAssignOpen(true)}><Building2 size={18} aria-hidden />Asignar a una institución</Button>
              </>
            ) : undefined
          ) : undefined} />
      ) : (
        <div className="grid gap-3 pt-2 pb-6"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-5 w-1/3" /></div>
      )}

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Versiones">
          <h2 className="section-label">Versiones</h2>
          <ul className="list-group">
            {model ? sortedVersions.map((item) => {
              const selected = item.id === selectedId;
              return (
                <li key={item.id}>
                  <button type="button" aria-current={selected ? "true" : undefined}
                    onClick={() => setParam("version", item.id)}
                    className={`list-row press ${selected ? "bg-primary-soft" : ""}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold text-ink">Versión {item.version}</span>
                      <span className="block text-[13px] text-muted">
                        {item.publishedAt ? `Publicada el ${formatDate(item.publishedAt)}` : `Creada el ${formatDate(item.createdAt)}`}
                      </span>
                    </span>
                    <StatusBadge status={item.status} options={VERSION_STATUS_BADGE} />
                  </button>
                </li>
              );
            }) : <li className="list-row"><Skeleton className="h-5 w-full" /></li>}
          </ul>
          {isPublished && (
            <p className="mt-3 px-1 text-[14px] text-muted">Las versiones publicadas son de solo lectura: así las notas calculadas siempre se pueden explicar.</p>
          )}
        </nav>

        <Surface className="p-5 sm:p-7" aria-busy={!version && !versionError}>
          {versionError ? <ErrorState message={versionError} onRetry={() => setReloadVersion((value) => value + 1)} />
            : !version || !model ? (
              <div className="grid gap-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
            ) : (
              <div className="grid gap-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[22px]">Configuración de la versión {version.version}</h2>
                  <StatusBadge status={version.status} options={VERSION_STATUS_BADGE} />
                </div>
                {isDraft && blockers.length > 0 && canConfigure && (
                  <div role="note" className="rounded-[18px] bg-warning-soft px-4 py-3 text-[15px] text-ink">
                    <p className="font-semibold">Antes de publicar:</p>
                    <ul className="mt-1 list-disc pl-5">{blockers.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                )}
                <VersionDetails content={version} modelType={model.modelType} />
              </div>
            )}
        </Surface>
      </div>

      {canConfigure && version && isPublished && (
        <ConfirmationDialog memoryKey={revisionKey} open={revisionOpen} onOpenChange={setRevisionOpen}
          title="Crear nueva versión"
          description={`Se copiará la versión ${version.version} en un borrador. La versión publicada y sus asignaciones se conservarán.`}
          confirmLabel="Crear borrador" confirmDisabled={!revisionReason.trim()}
          onConfirm={async () => {
            const created = await gradingService.createVersion(version.id, revisionReason);
            setVersion(created);
            setReloadModel(value => value + 1);
            setSearchParams({ version: created.id, editar: "1" });
            notifyDataChanged();
            toast.success("Borrador creado.");
          }}>
          <label><span className="field-label">Motivo obligatorio</span>
            <textarea className="input" required maxLength={500} value={revisionReason}
              onChange={event => setRevisionReason(event.target.value)} />
          </label>
        </ConfirmationDialog>
      )}

      {canConfigure && version && isDraft && (
        <ConfirmationDialog open={publishOpen} onOpenChange={setPublishOpen}
          title={`Publicar la versión ${version.version}?`}
          description="Una versión publicada no se puede editar: queda fija para calcular y explicar las notas. Después podrás asignarla a instituciones o programas."
          confirmLabel="Publicar"
          onConfirm={async () => {
            let published: GradingModelVersion;
            try {
              published = await gradingService.publishVersion(version.id);
            } catch (error) {
              throw new Error(apiProblems(error).join(" "));
            }
            setVersion(published);
            setReloadModel((value) => value + 1);
            notifyDataChanged();
            toast.success(`Versión ${published.version} publicada.`);
          }} />
      )}

      {canAssign && version && model && isPublished && (
        <BottomSheet
          open={assignOpen}
          onOpenChange={setAssignOpen}
          title="Asignar a una institución"
          description="La versión rige desde el periodo que elijas, para toda la institución o un programa."
          footer={
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => { forgetDraft(assignmentDraftKey([version])); setAssignOpen(false); }}>Cancelar</Button>
              <Button type="submit" form={assignFormId} className="w-full sm:w-auto">Asignar modelo</Button>
            </div>
          }>
          <Suspense fallback={<span role="status" className="text-muted">Cargando…</span>}>
            <AssignmentForm
              formId={assignFormId}
              hideActions
              versions={[{ id: version.id, label: `${model.name} · versión ${version.version}` }]}
              onCancel={() => setAssignOpen(false)}
              onAssigned={(assignment) => {
                setAssignOpen(false);
                navigate(`/instituciones/${encodeURIComponent(assignment.iesId)}/modelo`);
              }} />
          </Suspense>
        </BottomSheet>
      )}
    </div>
  );
}
