import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, FilePlus2, LayoutTemplate } from "lucide-react";
import { FormToast, toast } from "~/shared/ui/BecasToast";
import { notifyDataChanged } from "~/shell/data";
import { ApiError } from "~/shared/api/httpClient";
import { duration, easeOut } from "~/shared/motion";
import { Button, ErrorState, Skeleton, Stepper, Surface } from "~/shared/ui/primitives";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import {
  STEP_FIELDS, emptyModelForm, errorsFor, formFromContent, publishIssues, toContent, toCreatePayload,
  validateModelForm, type FormErrors, type ModelFormValues,
} from "../schemas/modelForm";
import { gradingService } from "../services/gradingService";
import type { GradingModelVersion, GradingTemplate } from "../types/grading.types";
import { MODEL_TYPE_LABEL } from "../utils/labels";
import { AssignmentForm } from "./AssignmentForm";
import { GradesStep, ParametersStep, RulesStep, type StepProps } from "./ModelSteps";
import { SimulatorPanel } from "./SimulatorPanel";
import { UnsavedChangesGuard } from "./UnsavedChangesGuard";
import { VersionDetails } from "./VersionDetails";

type StepId = "template" | "parameters" | "grades" | "rules" | "simulator" | "review" | "assign";

const STEP_LABEL: Record<StepId, string> = {
  template: "Plantilla",
  parameters: "Parámetros",
  grades: "Notas y pesos",
  rules: "Reglas",
  simulator: "Simulador",
  review: "Revisar",
  assign: "Asignar",
};

const CREATE_STEPS: StepId[] = ["template", "parameters", "grades", "rules", "simulator", "review", "assign"];
const EDIT_STEPS: StepId[] = ["parameters", "grades", "rules", "simulator", "review"];

/** Every message the server returned (400 on publish lists each unmet rule). */
export function apiProblems(error: unknown): string[] {
  if (!(error instanceof ApiError)) return [error instanceof Error ? error.message : "No se pudo completar la acción."];
  const details = error.details as { message?: unknown; errors?: unknown } | null;
  const list = Array.isArray(details?.message) ? details.message : Array.isArray(details?.errors) ? details.errors : null;
  const messages = (list ?? [])
    .map((item) => (typeof item === "string" ? item : typeof item === "object" && item && "message" in item ? String((item as { message: unknown }).message) : ""))
    .filter(Boolean);
  return messages.length > 1 ? messages : [error.message];
}

type WizardProps =
  | { mode: "create"; onClose: () => void }
  | { mode: "edit"; version: GradingModelVersion; onSaved: (version: GradingModelVersion) => void; onClose: () => void };

export function ModelWizard(props: WizardProps) {
  const navigate = useNavigate();
  const steps = props.mode === "create" ? CREATE_STEPS : EDIT_STEPS;
  // The edit form starts from the version it was opened with.
  const [initial] = useState(() => (props.mode === "edit" ? formFromContent(props.version, props.version.model) : emptyModelForm()));
  const [values, setValues] = useState<ModelFormValues>(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [index, setIndex] = useState(0);
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [attempted, setAttempted] = useState<Set<StepId>>(() => new Set());
  const [serverFieldErrors, setServerFieldErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [created, setCreated] = useState<{ modelId: string; versionId: string; published: boolean } | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const allowNav = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);
  const pendingTracking = useRef(false);

  const step = steps[index];
  const errors = useMemo(() => ({ ...validateModelForm(values), ...serverFieldErrors }), [values, serverFieldErrors]);
  const dirty = JSON.stringify(values) !== baseline;
  const content = useMemo(() => toContent(values), [values]);
  const blockers = publishIssues(values);

  const update: StepProps["update"] = (patch) => {
    setValues((current) => ({ ...current, ...(typeof patch === "function" ? patch(current) : patch) }));
    if (Object.keys(serverFieldErrors).length) setServerFieldErrors({});
    setProblems([]);
  };
  const touch = (path: string) => setTouched((current) => (current.has(path) ? current : new Set(current).add(path)));
  const errorOf = (path: string) => (attempted.has(step) || touched.has(path) ? errors[path] : undefined);

  const goTo = (next: number, tracking = false) => {
    pendingTracking.current = tracking;
    setIndex(next);
    if (!tracking) requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: "start" }));
  };

  // AnimatePresence mounts the destination only after the outgoing step has exited.
  const focusTracking = (heading: HTMLHeadingElement | null) => {
    if (!heading || !pendingTracking.current) return;
    pendingTracking.current = false;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start" });
  };

  const focusFirstInvalid = () => requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('[data-wizard] [aria-invalid="true"]')?.focus();
  });

  const fieldsOf = (id: StepId) => (id === "parameters" || id === "grades" || id === "rules" ? STEP_FIELDS[id] : []);

  const next = () => {
    const stepErrors = errorsFor(errors, fieldsOf(step));
    if (stepErrors.length) {
      setAttempted((current) => new Set(current).add(step));
      focusFirstInvalid();
      return;
    }
    goTo(index + 1);
  };

  /** First editable step with errors, to send the user back there from the review. */
  const firstInvalidStep = steps.findIndex((id) => errorsFor(errors, fieldsOf(id)).length > 0);

  const handleSaveError = (error: unknown) => {
    if (error instanceof ApiError && error.status === 409 && props.mode === "create" && !created) {
      setServerFieldErrors({ code: "Ya existe un modelo con este código. Usa otro." });
      setAttempted((current) => new Set(current).add("parameters"));
      goTo(steps.indexOf("parameters"));
      return;
    }
    setProblems(apiProblems(error));
  };

  const saving = useRef(false);
  const save = async () => {
    if (firstInvalidStep >= 0) {
      setAttempted(new Set(steps));
      goTo(firstInvalidStep);
      focusFirstInvalid();
      return;
    }
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setProblems([]);
    try {
      if (props.mode === "create" && !created) {
        const model = await gradingService.createModel(toCreatePayload(values));
        const draft = model.versions.find((version) => version.status === "DRAFT") ?? model.versions[0];
        setCreated({ modelId: model.id, versionId: draft.id, published: false });
        toast.success("Borrador guardado como versión 1.");
      } else {
        const versionId = props.mode === "edit" ? props.version.id : created?.versionId;
        if (!versionId) return;
        const saved = await gradingService.updateVersion(versionId, content);
        toast.success("Cambios del borrador guardados.");
        if (props.mode === "edit") {
          setBaseline(JSON.stringify(values));
          // onSaved closes the editor through a navigation that must not ask to discard.
          allowNav.current = true;
          props.onSaved(saved);
        }
      }
      setBaseline(JSON.stringify(values));
      notifyDataChanged();
    } catch (error) {
      handleSaveError(error);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const leave = (to: string) => {
    allowNav.current = true;
    navigate(to);
  };

  return (
    <div ref={topRef} data-wizard className="grid scroll-mt-24 gap-6">
      <UnsavedChangesGuard when={dirty} allowNextRef={allowNav} />

      <header className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div className="min-w-0">
          <p className="mb-1 text-[13px] font-semibold text-muted">
            {props.mode === "create" ? "Modelos de calificación" : `${props.version.model.name} · versión ${props.version.version}`}
          </p>
          <h1 className="text-[30px] leading-[1.1] sm:text-[36px]">{props.mode === "create" ? "Nuevo modelo" : "Editar borrador"}</h1>
        </div>
        <Button variant="ghost" onClick={props.onClose}>{created?.published ? "Cerrar" : "Cancelar"}</Button>
      </header>

      <Stepper steps={steps.map((id) => STEP_LABEL[id])} current={index}
        onSelect={created?.published ? undefined : (target) => { if (target < index) goTo(target); }} />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
          transition={{ duration: duration.standard, ease: easeOut }}>
          <Surface className="p-5 sm:p-7">
            <h2 className="mb-6 text-[22px]">{
              {
                template: "¿Cómo quieres empezar?",
                parameters: "Parámetros académicos",
                grades: "Notas, componentes y pesos",
                rules: "Reglas de promoción y de riesgo",
                simulator: "Simulador de calificaciones",
                review: created ? (created.published ? "Versión publicada" : "Borrador guardado") : "Revisa y guarda",
                assign: "Asignar a una institución",
              }[step]
            }</h2>

            {step === "template" && (
              <TemplatePicker selected={templateKey} onPick={(template) => {
                setTemplateKey(template?.key ?? "");
                setValues(template ? formFromContent(template.body, template.body) : emptyModelForm());
                setTouched(new Set());
                setAttempted(new Set());
                goTo(index + 1);
              }} />
            )}
            {step === "parameters" && (
              <ParametersStep values={values} update={update} errorOf={errorOf} touch={touch} lockedIdentity={props.mode === "edit" || Boolean(created)} />
            )}
            {step === "grades" && <GradesStep values={values} update={update} errorOf={errorOf} touch={touch} trackingRef={focusTracking} />}
            {step === "rules" && <RulesStep values={values} update={update} errorOf={errorOf} touch={touch} />}
            {step === "simulator" && <SimulatorPanel key={content.components.length} content={content} modelType={values.modelType} />}
            {step === "review" && (
              <div className="grid gap-6">
                {firstInvalidStep >= 0 && (
                  <ErrorState message={`Hay datos por corregir en «${STEP_LABEL[steps[firstInvalidStep]]}».`}
                    onRetry={() => { setAttempted(new Set(steps)); goTo(firstInvalidStep); }} />
                )}
                {blockers.length > 0 && (
                  <div role="note" className="rounded-[18px] bg-warning-soft px-4 py-3 text-[15px] text-ink">
                    <p className="font-semibold">Puedes guardar el borrador, pero aún no publicarlo:</p>
                    <ul className="mt-1 list-disc pl-5">{blockers.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                )}
                {problems.length > 0 && (
                  <FormToast message={problems.length === 1 ? problems[0] : <ul className="list-disc pl-5">{problems.map((item) => <li key={item}>{item}</li>)}</ul>} onClose={() => setProblems([])} />
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas p-4 [overflow-wrap:anywhere]">
                  <p className="font-display text-lg font-bold text-ink">{values.name || "Sin nombre"}</p>
                  <p className="rounded-md bg-primary-soft px-2 py-1 text-sm text-ink">{MODEL_TYPE_LABEL[values.modelType]}</p>
                </div>
                <VersionDetails review content={content} modelType={values.modelType}
                  onEdit={created?.published ? undefined : (target) =>
                    goTo(steps.indexOf(target === "tracking" ? "grades" : target), target === "tracking")} />
              </div>
            )}
            {step === "assign" && created && (
              <AssignmentForm
                versions={[{ id: created.versionId, label: `${values.name} · versión 1` }]}
                onAssigned={(assignment) => leave(`/instituciones/${encodeURIComponent(assignment.iesId)}/modelo`)}
                onCancel={() => leave(`/modelos/${encodeURIComponent(created.modelId)}`)}
                cancelLabel="Asignar después"
              />
            )}
          </Surface>
        </motion.div>
      </AnimatePresence>

      {step !== "template" && step !== "assign" && (
        <footer className="grid gap-2 sm:flex sm:items-center sm:justify-between">
          <Button variant="secondary" className="w-full sm:w-auto" disabled={index === 0 || busy || Boolean(created?.published)}
            onClick={() => goTo(index - 1)}>
            <ArrowLeft size={18} aria-hidden />Atrás
          </Button>
          <div className="order-first grid gap-2 sm:order-none sm:flex sm:flex-row-reverse">
            {step !== "review" ? (
              <Button className="w-full sm:w-auto" onClick={next}>Continuar<ArrowRight size={18} aria-hidden /></Button>
            ) : props.mode === "edit" ? (
              <Button className="w-full sm:w-auto" disabled={busy || !dirty} onClick={save}>
                {busy ? "Guardando…" : dirty ? "Guardar cambios" : "Sin cambios por guardar"}
              </Button>
            ) : !created || dirty ? (
              <Button className="w-full sm:w-auto" disabled={busy} onClick={save}>
                {busy ? "Guardando…" : created ? "Guardar cambios" : "Guardar borrador"}
              </Button>
            ) : !created.published ? (
              <>
                <Button variant="accent" className="w-full sm:w-auto" disabled={blockers.length > 0} onClick={() => setPublishOpen(true)}>
                  <Check size={18} aria-hidden />Publicar versión
                </Button>
                <Button variant="ghost" className="w-full sm:w-auto" onClick={() => leave(`/modelos/${encodeURIComponent(created.modelId)}`)}>
                  Publicar después
                </Button>
              </>
            ) : null}
          </div>
        </footer>
      )}

      {created && (
        <ConfirmationDialog open={publishOpen} onOpenChange={setPublishOpen}
          title="¿Publicar la versión 1?"
          description="Una versión publicada no se puede editar: queda fija para calcular y explicar las notas. Después podrás asignarla a instituciones o programas."
          confirmLabel="Publicar"
          onConfirm={async () => {
            try {
              await gradingService.publishVersion(created.versionId);
            } catch (error) {
              throw new Error(apiProblems(error).join(" "));
            }
            setCreated({ ...created, published: true });
            notifyDataChanged();
            toast.success("Versión publicada.");
            goTo(steps.indexOf("assign"));
          }} />
      )}
    </div>
  );
}

function TemplatePicker({ selected, onPick }: { selected: string | null; onPick: (template: GradingTemplate | null) => void }) {
  const [templates, setTemplates] = useState<GradingTemplate[] | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError("");
    gradingService.listTemplates()
      .then((list) => { if (!cancelled) setTemplates(list); })
      .catch((cause: unknown) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "No se pudieron cargar las plantillas."); });
    return () => { cancelled = true; };
  }, [reload]);

  const option = (key: string, title: string, description: string, icon: ReactNode, onClick: () => void) => (
    <button key={key} type="button" onClick={onClick} aria-pressed={selected === key}
      className="list-row press items-start py-4">
      <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-ink">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-[14px] text-muted">{description}</span>
      </span>
      {selected === key ? <Check size={20} aria-hidden className="mt-2 shrink-0 text-secondary" /> : <ArrowRight size={18} aria-hidden className="mt-2.5 shrink-0 text-faint" />}
    </button>
  );

  return (
    <div className="grid gap-5">
      <p className="text-[15px] text-muted">Una plantilla precarga escala, cortes y reglas; todo se puede ajustar en los pasos siguientes.</p>
      {error ? <ErrorState message={error} onRetry={() => setReload((value) => value + 1)} /> : null}
      <div className="list-group">
        {templates === null && !error
          ? Array.from({ length: 4 }, (_, i) => <div key={i} className="list-row"><Skeleton className="size-10" /><Skeleton className="h-5 flex-1" /></div>)
          : templates?.map((template) => option(template.key, template.title, template.description,
            <LayoutTemplate size={20} aria-hidden />, () => onPick(template)))}
        {option("", "Empezar desde cero", "Configura cada parámetro tú mismo.", <FilePlus2 size={20} aria-hidden />, () => onPick(null))}
      </div>
    </div>
  );
}
