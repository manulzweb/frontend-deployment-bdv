import { useEffect, useMemo, useState } from "react";
import { History } from "lucide-react";
import { toast } from "sonner";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { CUTOFF_STATUS_LABELS, LIMITS } from "../constants/tracking";
import { CutoffHistoryModal } from "./CutoffHistoryModal";
import {
  trackingRecordService,
  type CutoffGrade,
  type TrackingComponent,
  type TrackingRecord,
  type TrackingWarning,
} from "../services/trackingRecordService";
import {
  componentLabel,
  cutoffChanged,
  cutoffFor,
  cutoffFormValues,
  cutoffPayload,
  cutoffValue,
  formatGrade,
  isCutoffModel,
  isEditable,
  modelTypeLabel,
  requiresProgress,
  sortedComponents,
  todayInBogota,
  usesCumulativeGrade,
  validateCutoff,
  type CutoffFormErrors,
  type CutoffFormValues,
} from "../utils/tracking";
import { FooterActions, FormField, FormMessage, cardClassName, decimalInput, errorText, type PanelActions } from "./fields";

interface CutoffsPanelProps extends PanelActions {
  record: TrackingRecord;
  /** Period bounds as `YYYY-MM-DD`; grades must be dated inside them. */
  period: { start: string; end: string } | null;
  canRecord: boolean;
  onRecord: (record: TrackingRecord, warnings: TrackingWarning[]) => void;
  /** Reports whether a cutoff has changes not saved yet. */
  onUnsaved: (key: string, unsaved: boolean) => void;
}

/** F4: one grade per cutoff (or per grade of a single-grade model). The system computes the rest. */
export function CutoffsPanel({ record, period, canRecord, onRecord, onUnsaved, active, actionsSlot }: CutoffsPanelProps) {
  const model = record.gradingModel;
  const components = useMemo(() => sortedComponents(model.components), [model.components]);
  const cutoffs = isCutoffModel(model);
  const editable = canRecord && isEditable(record.status);
  const firstPending = components.find((component) => cutoffFor(record, component.id)?.status !== "SUBMITTED");
  const [selectedId, setSelectedId] = useState(firstPending?.id ?? components[0]?.id ?? "");
  const selected = components.find((component) => component.id === selectedId) ?? components[0];
  const scale = `${formatGrade(model.scaleMin, model.decimals)} – ${formatGrade(model.scaleMax, model.decimals)}`;

  if (!selected) {
    return <p className={cardClassName}>El modelo de calificación de esta ficha no tiene cortes configurados.</p>;
  }

  return (
    <div className="grid gap-3">
      <section className={cardClassName} aria-labelledby="tracking-cutoffs-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="tracking-cutoffs-title" className="font-sans text-[15px] font-bold text-ink">
            {cutoffs ? "Cortes del periodo" : "Notas del periodo"}
          </h3>
          <p className="text-xs text-muted">
            {model.name} · {modelTypeLabel(model)} · Escala {scale} · Aprueba con {formatGrade(model.passingGrade, model.decimals)}
          </p>
        </div>
        <div role="radiogroup" aria-labelledby="tracking-cutoffs-title" className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
          {components.map((component) => (
            <CutoffChip
              key={component.id}
              label={componentLabel(cutoffs, component, components.length)}
              component={component}
              cutoff={cutoffFor(record, component.id)}
              decimals={model.decimals}
              selected={component.id === selected.id}
              onSelect={() => setSelectedId(component.id)}
            />
          ))}
        </div>
      </section>

      {components.map((component) => (
        <div key={`${component.id}:${cutoffFor(record, component.id)?.updatedAt ?? "new"}`} hidden={component.id !== selected.id}>
          <CutoffEditor
            record={record}
            component={component}
            label={componentLabel(cutoffs, component, components.length)}
            components={components}
            period={period}
            editable={editable}
            onRecord={onRecord}
            onUnsaved={onUnsaved}
            active={active && component.id === selected.id}
            actionsSlot={actionsSlot}
          />
        </div>
      ))}
    </div>
  );
}

function CutoffChip({ label, component, cutoff, decimals, selected, onSelect }: {
  label: string; component: TrackingComponent; cutoff?: CutoffGrade; decimals: number; selected: boolean; onSelect: () => void;
}) {
  const value = cutoff ? cutoffValue(cutoff) : null;
  const state = !cutoff ? "Sin registro" : cutoff.notGraded ? `Sin nota · ${CUTOFF_STATUS_LABELS[cutoff.status]}` : CUTOFF_STATUS_LABELS[cutoff.status];
  const details = [component.weightPct !== null ? `${formatGrade(component.weightPct, 0)} %` : null, component.required ? null : "opcional"].filter(Boolean);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`min-h-11 rounded-lg border px-3 py-2 text-left motion-safe:transition-colors ${selected ? "border-primary bg-primary-soft" : "border-line bg-surface hover:bg-canvas"}`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-bold text-ink">{label}</span>
        <span className="font-display text-[15px] font-bold text-ink">{value === null ? "—" : formatGrade(value, decimals)}</span>
      </span>
      <span className="block text-xs text-muted">{[state, ...details].join(" · ")}</span>
    </button>
  );
}

interface CutoffEditorProps extends PanelActions {
  record: TrackingRecord;
  component: TrackingComponent;
  label: string;
  components: TrackingComponent[];
  period: { start: string; end: string } | null;
  editable: boolean;
  onRecord: (record: TrackingRecord, warnings: TrackingWarning[]) => void;
  onUnsaved: (key: string, unsaved: boolean) => void;
}

function CutoffEditor({ record, component, label, components, period, editable, onRecord, onUnsaved, active, actionsSlot }: CutoffEditorProps) {
  const model = record.gradingModel;
  const cutoff = cutoffFor(record, component.id);
  const submitted = cutoff?.status === "SUBMITTED";
  const [correcting, setCorrecting] = useState(false);
  const [values, setValues] = useState<CutoffFormValues>(() => cutoffFormValues(cutoff));
  const [errors, setErrors] = useState<CutoffFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const once = useSingleSubmission();
  const changed = cutoffChanged(values, cutoff);
  useEffect(() => {
    onUnsaved(component.id, changed);
    return () => onUnsaved(component.id, false);
  }, [onUnsaved, component.id, changed]);
  const cumulative = usesCumulativeGrade(model);
  const id = `cutoff-${component.position}`;
  // The actions may render in the modal footer, outside the form: the submit buttons reach it by id.
  const formId = `${id}-form`;

  // On models by cutoffs, the backend needs every earlier cutoff registered (and the
  // required ones submitted, to submit this one).
  const earlier = isCutoffModel(model) ? components.filter((item) => item.position < component.position) : [];
  const unregistered = earlier.find((item) => !cutoffFor(record, item.id));
  const unsubmittedRequired = earlier.find((item) => item.required && cutoffFor(record, item.id)?.status !== "SUBMITTED");
  const labelOf = (item: TrackingComponent) => `Corte ${item.position}`;

  const set = <K extends keyof CutoffFormValues>(key: K, value: CutoffFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const save = (mode: "draft" | "submit" | "correct") => once(async () => {
    const found = validateCutoff(values, { model, period, mode });
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setServerError("Revisa los campos marcados.");
      return;
    }
    setServerError(null);
    setBusy(true);
    try {
      const payload = cutoffPayload(values, model);
      const result = mode === "correct" && cutoff
        ? await trackingRecordService.correctCutoff(record.id, cutoff.id, { ...payload, correctionReason: values.correctionReason.trim() })
        : await trackingRecordService.saveCutoff(record.id, { componentId: component.id, ...payload, submit: mode === "submit" });
      toast.success(mode === "draft" ? `${label}: borrador guardado.` : mode === "submit" ? `${label} enviado.` : `${label} corregido.`);
      onRecord(result.record, result.warnings);
    } catch (error) {
      setServerError(errorText(error, "No se pudo guardar la nota. Intenta nuevamente."));
      throw error;
    } finally {
      setBusy(false);
    }
  });

  const needsObservations = (record.academicStatus === "AT_RISK" || record.academicStatus === "FAILED") && !record.observations?.trim();

  if (submitted && !correcting) {
    const value = cutoffValue(cutoff);
    return (
      <section className={cardClassName} aria-labelledby={`${id}-title`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 id={`${id}-title`} className="font-sans text-[15px] font-bold text-ink">{label} · Enviado</h3>
            <p className="text-xs text-muted">El corte está bloqueado. Para cambiarlo registra el motivo de la corrección.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CutoffHistoryButton recordId={record.id} cutoffId={cutoff.id} title={label} decimals={model.decimals} />
            {editable && <button type="button" className="btn btn-secondary" onClick={() => setCorrecting(true)}>Corregir</button>}
          </div>
        </div>
        <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-3">
          <Fact label={cumulative ? "Nota acumulada" : "Nota"} value={cutoff.notGraded ? "Sin nota" : value === null ? "—" : formatGrade(value, model.decimals)} />
          {cumulative && <Fact label="Avance" value={cutoff.progressPct === null ? "—" : `${formatGrade(cutoff.progressPct, 0)} %`} />}
          <Fact label="Fecha" value={cutoff.gradedOn ?? "—"} />
          {cutoff.notGraded && <Fact label="Motivo sin nota" value={cutoff.notGradedReason ?? "—"} wide />}
          {cutoff.notes && <Fact label="Notas" value={cutoff.notes} wide />}
          {cutoff.correctionReason && <Fact label="Última corrección" value={cutoff.correctionReason} wide />}
        </dl>
      </section>
    );
  }

  if (!editable) {
    return (
      <section className={cardClassName}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-sans text-[15px] font-bold text-ink">{label}</h3>
            <p className="mt-1 text-[13px] text-muted">
              {cutoff ? "Borrador guardado; aún no se ha enviado." : "Aún no tiene nota registrada."}
              {!isEditable(record.status) ? " La ficha no admite cambios en su estado actual." : ""}
            </p>
          </div>
          {cutoff?.id && (
            <CutoffHistoryButton recordId={record.id} cutoffId={cutoff.id} title={label} decimals={model.decimals} />
          )}
        </div>
      </section>
    );
  }

  return (
    <section className={cardClassName} aria-labelledby={`${id}-title`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id={`${id}-title`} className="font-sans text-[15px] font-bold text-ink">
            {correcting ? `Corregir ${label}` : label}
          </h3>
          <p className="text-xs text-muted">
            Registra solo el dato fuente. El sistema calcula la nota estimada, la nota final y el estado académico.
          </p>
        </div>
        {cutoff?.id && (
          <CutoffHistoryButton recordId={record.id} cutoffId={cutoff.id} title={label} decimals={model.decimals} />
        )}
      </div>

      {unregistered && !correcting ? (
        <p role="status" className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[13px] text-ink">
          Registra primero el {labelOf(unregistered)}.
        </p>
      ) : (
        <form id={formId} noValidate onSubmit={(event) => { event.preventDefault(); void save(correcting ? "correct" : "draft").catch(() => undefined); }} className="grid gap-3">
          <label className="flex min-h-11 items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" checked={values.notGraded} onChange={(event) => set("notGraded", event.target.checked)} className="size-4" />
            Este {isCutoffModel(model) ? "corte" : "registro"} no tiene nota
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            {!values.notGraded && (
              <FormField id={`${id}-value`} label={cumulative ? "Nota acumulada" : "Nota"} required error={errors.value}
                hint={`Entre ${formatGrade(model.scaleMin, model.decimals)} y ${formatGrade(model.scaleMax, model.decimals)}`}>
                {(control) => (
                  <input {...control} className="input" inputMode="decimal" autoComplete="off" value={values.value}
                    onChange={(event) => set("value", decimalInput(event))} />
                )}
              </FormField>
            )}
            {!values.notGraded && cumulative && (
              <FormField id={`${id}-progress`} label="Avance del semestre (%)" required={requiresProgress(model)} error={errors.progressPct}
                hint="Debe aumentar de un corte al siguiente.">
                {(control) => (
                  <input {...control} className="input" inputMode="decimal" autoComplete="off" value={values.progressPct}
                    onChange={(event) => set("progressPct", decimalInput(event))} />
                )}
              </FormField>
            )}
            <FormField id={`${id}-date`} label="Fecha de la nota" error={errors.gradedOn}>
              {(control) => (
                <input {...control} type="date" className="input" value={values.gradedOn}
                  min={period?.start} max={period && period.end < todayInBogota() ? period.end : todayInBogota()}
                  onChange={(event) => set("gradedOn", event.target.value)} />
              )}
            </FormField>
          </div>

          {values.notGraded && (
            <FormField id={`${id}-reason`} label="Motivo" required error={errors.notGradedReason}>
              {(control) => (
                <input {...control} className="input" maxLength={LIMITS.reason} value={values.notGradedReason}
                  onChange={(event) => set("notGradedReason", event.target.value)} />
              )}
            </FormField>
          )}

          <FormField id={`${id}-notes`} label="Notas del corte" error={errors.notes}>
            {(control) => (
              <textarea {...control} rows={2} className="input resize-y" maxLength={LIMITS.notes} value={values.notes}
                onChange={(event) => set("notes", event.target.value)} />
            )}
          </FormField>

          {correcting && (
            <FormField id={`${id}-correction`} label="Motivo de la corrección" required error={errors.correctionReason}
              hint="Queda en la bitácora junto con el valor anterior.">
              {(control) => (
                <input {...control} className="input" maxLength={LIMITS.reason} value={values.correctionReason}
                  onChange={(event) => set("correctionReason", event.target.value)} />
              )}
            </FormField>
          )}

          {needsObservations && (
            <p className="rounded-[10px] border border-risk-mod/40 bg-risk-mod/10 px-3 py-2 text-[13px] text-ink">
              El estado académico es en riesgo o reprobado: escribe y guarda las observaciones en «Datos del periodo» antes de enviar.
            </p>
          )}
          {!correcting && unsubmittedRequired && (
            <p className="text-[13px] text-muted">Para enviar este corte, primero envía el {labelOf(unsubmittedRequired)}.</p>
          )}

          <FormMessage error={serverError} />

          <FooterActions active={active} actionsSlot={actionsSlot}>
            {correcting ? (
              <>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setCorrecting(false); setValues(cutoffFormValues(cutoff)); setErrors({}); setServerError(null); }}>
                  Cancelar corrección
                </button>
                <button type="submit" form={formId} className="btn btn-primary" disabled={busy || !changed}>{busy ? "Guardando…" : "Guardar corrección"}</button>
              </>
            ) : (
              <>
                <button type="submit" form={formId} className="btn btn-secondary" disabled={busy || !changed}>{busy ? "Guardando…" : "Guardar borrador"}</button>
                <button type="button" className="btn btn-primary" disabled={busy || Boolean(unsubmittedRequired) || (!cutoff && !changed)}
                  onClick={() => {
                    const found = validateCutoff(values, { model, period, mode: "submit" });
                    setErrors(found);
                    if (Object.values(found).some(Boolean)) { setServerError("Revisa los campos marcados."); return; }
                    setServerError(null);
                    setConfirmSubmit(true);
                  }}>
                  Enviar {isCutoffModel(model) ? "corte" : "nota"}
                </button>
              </>
            )}
          </FooterActions>
        </form>
      )}

      <ConfirmationDialog
        open={confirmSubmit}
        onOpenChange={setConfirmSubmit}
        title={`¿Enviar ${label}?`}
        description="Al enviarlo queda bloqueado. Para cambiarlo después tendrás que registrar el motivo de la corrección."
        confirmLabel="Enviar"
        onConfirm={() => save("submit")}
      />
    </section>
  );
}

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-3" : undefined}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-ink [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

function CutoffHistoryButton({
  recordId,
  cutoffId,
  title,
  decimals,
}: {
  recordId: string;
  cutoffId: string;
  title: string;
  decimals: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        <History size={15} aria-hidden />
        Historial
      </button>
      <CutoffHistoryModal
        isOpen={open}
        onClose={() => setOpen(false)}
        recordId={recordId}
        cutoffId={cutoffId}
        title={title}
        decimals={decimals}
      />
    </>
  );
}
