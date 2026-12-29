import { useRemembered } from "~/shared/useRemembered";
import { forgetDraft } from "~/shared/draftMemory";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { LIMITS } from "../constants/tracking";
import { trackingRecordService, type TrackingRecord, type TrackingWarning } from "../services/trackingRecordService";
import { initialMetrics, metricsChanged, metricsPayload, validateMetrics, type MetricsErrors, type MetricsValues } from "../utils/metrics";
import { formatGrade, isEditable } from "../utils/tracking";
import { FooterActions, FormField, FormMessage, cardClassName, decimalInput, errorText, type PanelActions } from "./fields";

const FORM_ID = "tracking-period-form";

interface PeriodDataPanelProps extends PanelActions {
  record: TrackingRecord;
  canRecord: boolean;
  restricted: boolean;
  onRecord: (record: TrackingRecord, warnings: TrackingWarning[]) => void;
  /** Reports whether there are changes not saved yet. */
  onUnsaved: (key: string, unsaved: boolean) => void;
}

/** Attendance, failed subjects, merits, observations, recommendations and extracurricular English. */
export function PeriodDataPanel({ record, canRecord, restricted, onRecord, onUnsaved, active, actionsSlot }: PeriodDataPanelProps) {
  const model = record.gradingModel;
  const editable = canRecord && isEditable(record.status);
  const memoryKey = `tracking-metrics:${record.id}`;
  const [values, setValues] = useRemembered<MetricsValues>(memoryKey, initialMetrics(record));
  const [errors, setErrors] = useState<MetricsErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const once = useSingleSubmission();
  const changed = metricsChanged(values, record);
  useEffect(() => {
    onUnsaved("period", changed);
    return () => onUnsaved("period", false);
  }, [onUnsaved, changed]);

  const set = <K extends keyof MetricsValues>(key: K, value: MetricsValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const save = () => once(async () => {
    const found = validateMetrics(values, record);
    setErrors(found);
    if (Object.values(found).some(Boolean)) { setServerError("Revisa los campos marcados."); return; }
    setServerError(null);
    setBusy(true);
    try {
      const result = await trackingRecordService.updateMetrics(record.id, metricsPayload(values, record));
      toast.success("Datos del periodo guardados.");
      forgetDraft(memoryKey);
      onRecord(result.record, result.warnings);
    } catch (error) {
      setServerError(errorText(error, "No se pudieron guardar los datos del periodo."));
    } finally {
      setBusy(false);
    }
  });

  const atRisk = record.academicStatus === "AT_RISK" || record.academicStatus === "FAILED";
  const hint = (parts: Array<string | null>) => parts.filter(Boolean).join(" · ") || undefined;

  return (
    <section className={cardClassName} aria-labelledby="tracking-period-data-title">
      <h3 id="tracking-period-data-title" className="font-sans text-[15px] font-bold text-ink">Datos del periodo</h3>
      <p className="mb-3 text-xs text-muted">
        {editable ? "Se guardan aparte de las notas y recalculan el estado académico." : "Solo lectura: la ficha no admite cambios en su estado actual."}
      </p>
      <form id={FORM_ID} noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <fieldset disabled={!editable || busy} className="grid gap-3">
          {(model.tracksAttendance || model.tracksFailedSubjects) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {model.tracksAttendance && (
                <FormField id="tracking-attendance" label="Asistencia (%)" error={errors.attendancePct}
                  hint={hint([model.minAttendancePct !== null ? `Mínima ${formatGrade(model.minAttendancePct, 0)} %` : null])}>
                  {(control) => <input {...control} className="input" inputMode="decimal" value={values.attendancePct} onChange={(e) => set("attendancePct", decimalInput(e))} />}
                </FormField>
              )}
              {model.tracksFailedSubjects && (
                <FormField id="tracking-failed" label="Asignaturas perdidas" error={errors.failedSubjects}
                  hint={hint([model.maxFailedSubjects !== null ? `Máximo permitido: ${model.maxFailedSubjects}` : null])}>
                  {(control) => <input {...control} className="input" inputMode="numeric" value={values.failedSubjects} onChange={(e) => set("failedSubjects", e.target.value)} />}
                </FormField>
              )}
            </div>
          )}
          {model.tracksMerits && (
            <FormField id="tracking-merits" label="Méritos y reconocimientos" error={errors.merits}>
              {(control) => <textarea {...control} rows={2} className="input resize-y" maxLength={LIMITS.merits} value={values.merits} onChange={(e) => set("merits", e.target.value)} />}
            </FormField>
          )}
          {restricted ? <p className="text-sm text-muted">Las observaciones y recomendaciones son privadas para este rol.</p> : <>
          <FormField id="tracking-observations" label="Observaciones del periodo" required={atRisk} error={errors.observations}
            hint={atRisk ? "Obligatorias: el estado académico es en riesgo o reprobado." : undefined}>
            {(control) => <textarea {...control} rows={3} className="input resize-y" maxLength={LIMITS.observations} value={values.observations} onChange={(e) => set("observations", e.target.value)} />}
          </FormField>
          <FormField id="tracking-recommendations" label="Recomendaciones y próximos pasos" error={errors.recommendations}>
            {(control) => <textarea {...control} rows={2} className="input resize-y" maxLength={LIMITS.recommendations} value={values.recommendations} onChange={(e) => set("recommendations", e.target.value)} />}
          </FormField>
          </>}

          {model.englishMode === "EXTRACURRICULAR" && (
            <fieldset className="grid gap-3 rounded-[10px] border border-line p-3">
              <legend className="px-1 text-[13px] font-bold text-ink">Inglés extracurricular</legend>
              <label className="flex min-h-11 items-center gap-2 text-[13px] text-ink">
                <input type="checkbox" className="size-4" checked={values.englishApplies} onChange={(e) => set("englishApplies", e.target.checked)} />
                Aplica para este periodo
              </label>
              {values.englishApplies && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="tracking-english-grade" label="Nota de inglés" error={errors.englishGrade}
                    hint={model.englishPassingGrade !== null ? `Aprueba con ${formatGrade(model.englishPassingGrade, model.decimals)}` : undefined}>
                    {(control) => <input {...control} className="input" inputMode="decimal" value={values.englishGrade} onChange={(e) => set("englishGrade", decimalInput(e))} />}
                  </FormField>
                  <FormField id="tracking-english-level" label="Nivel (MCER)" error={errors.languageLevel} hint="Por ejemplo, B1.">
                    {(control) => <input {...control} className="input" maxLength={LIMITS.languageLevel} value={values.languageLevel} onChange={(e) => set("languageLevel", e.target.value)} />}
                  </FormField>
                </div>
              )}
              {record.englishRecord?.passed != null && (
                <p className="text-[13px] text-ink">Resultado calculado: <strong>{record.englishRecord.passed ? "Aprobado" : "No aprobado"}</strong></p>
              )}
            </fieldset>
          )}

          <FormMessage error={serverError} />
          {editable && (
            <FooterActions active={active} actionsSlot={actionsSlot}>
              <button type="submit" form={FORM_ID} className="btn btn-primary" disabled={busy || !changed}>
                {busy ? "Guardando…" : "Guardar datos del periodo"}
              </button>
            </FooterActions>
          )}
        </fieldset>
      </form>
    </section>
  );
}
