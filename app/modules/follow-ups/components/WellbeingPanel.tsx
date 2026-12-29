import { useRemembered } from "~/shared/useRemembered";
import { forgetDraft } from "~/shared/draftMemory";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Download, FileText, Upload } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "~/shared/ui/primitives";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { formatDateTime } from "~/modules/students/utils/format";
import {
  CORRECTION_REASON_LABELS,
  DIMENSION_LABELS,
  INDICATORS,
  LEVEL_LABELS,
  LIMITS,
  type IndicatorDefinition,
} from "../constants/tracking";
import {
  CORRECTION_REASONS,
  trackingRecordService,
  type TrackingRecord,
  type WellbeingCorrectionReason,
  type WellbeingFrequency,
  type WellbeingIndicator,
  type WellbeingScale,
  type WellbeingValue,
} from "../services/trackingRecordService";
import {
  EVIDENCE_ACCEPT,
  EVIDENCE_MAX_BYTES,
  lifeProjectEvidenceService,
  type LifeProjectEvidence,
} from "../services/lifeProjectEvidenceService";
import { indicatorValueLabel, isEditable } from "../utils/tracking";
import { FormField, FormMessage, cardClassName, errorText } from "./fields";

interface WellbeingPanelProps {
  record: TrackingRecord;
  /** `bienestar:registrar` (the IES operator). */
  canRecord: boolean;
  /** `ies:configurar` (the Administrator) sets the measurement interval. */
  canConfigure: boolean;
  canViewEvidence: boolean;
  canUploadEvidence: boolean;
}

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; indicators: WellbeingIndicator[]; frequency: WellbeingFrequency };

const CATALOG = new Set<string>(INDICATORS.map((item) => item.key));

function frequencyText(frequency: WellbeingFrequency): string {
  const every = frequency.months === null ? "Una medición por periodo" : `Una medición cada ${frequency.months} ${frequency.months === 1 ? "mes" : "meses"}`;
  if (frequency.cycle === null) return `${every}. Hoy está fuera de las fechas del periodo: no se pueden registrar indicadores.`;
  return frequency.months === null ? `${every}.` : `${every} · medición actual: ${frequency.cycle}.`;
}

/** F7: wellbeing and life-project indicators of the record, one value per indicator and measurement. */
export function WellbeingPanel({ record, canRecord, canConfigure, canViewEvidence, canUploadEvidence }: WellbeingPanelProps) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));
    Promise.all([
      trackingRecordService.listIndicators(record.id, controller.signal),
      trackingRecordService.getWellbeingFrequency(record.id, controller.signal),
    ]).then(
      ([indicators, frequency]) => { if (!controller.signal.aborted) setLoad({ status: "ready", indicators, frequency }); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ status: "error", message: errorText(error, "No se pudieron cargar los indicadores de bienestar.") });
      },
    );
    return () => controller.abort();
  }, [record.id, revision]);

  if (load.status === "loading") {
    return <div className="grid gap-3">{[0, 1].map((i) => <Skeleton key={i} className="h-40 w-full" />)}</div>;
  }
  if (load.status === "error") {
    return (
      <div className="grid gap-2">
        <FormMessage error={load.message} />
        <button type="button" className="btn btn-secondary w-fit" onClick={reload}>Reintentar</button>
      </div>
    );
  }

  const { indicators, frequency } = load;
  const writable = canRecord && isEditable(record.status) && frequency.cycle !== null;
  const legacy = indicators.filter((item) => !CATALOG.has(item.indicator));

  return (
    <div className="grid gap-3">
      <section className={cardClassName} aria-label="Periodicidad">
        <p className="text-[13px] text-ink">{frequencyText(frequency)}</p>
        {canConfigure && indicators.length === 0 && isEditable(record.status) && (
          <FrequencyForm recordId={record.id} current={frequency.months} onSaved={reload} />
        )}
        {!canRecord && <p className="mt-1 text-xs text-muted">Solo el operador de la institución registra los indicadores.</p>}
      </section>

      {(["WELLBEING", "LIFE_PROJECT"] as const).map((dimension) => (
        <section key={dimension} className={cardClassName} aria-labelledby={`wellbeing-${dimension}`}>
          <h3 id={`wellbeing-${dimension}`} className="font-sans text-[15px] font-bold text-ink">{DIMENSION_LABELS[dimension]}</h3>
          <p className="mb-3 text-xs text-muted">Registra solo lo observado: un indicador sin registro no cuenta como valor bajo.</p>
          <div className="grid gap-4">
            {INDICATORS.filter((item) => item.dimension === dimension).map((definition) => (
              <IndicatorRow
                key={definition.key}
                recordId={record.id}
                definition={definition}
                cycle={frequency.cycle}
                entries={indicators.filter((item) => item.indicator === definition.key)}
                writable={writable}
                onSaved={reload}
              />
            ))}
          </div>
          {dimension === "LIFE_PROJECT" && (
            <LifeProjectEvidencePanel
              record={record}
              canView={canViewEvidence}
              canUpload={canUploadEvidence}
            />
          )}
        </section>
      ))}

      {legacy.length > 0 && (
        <section className={cardClassName}>
          <h3 className="font-sans text-[15px] font-bold text-ink">Registros anteriores</h3>
          <p className="mb-2 text-xs text-muted">Se registraron antes del catálogo actual y se conservan como estaban.</p>
          <ul className="grid gap-1 text-[13px]">
            {legacy.map((item) => (
              <li key={item.id}>{DIMENSION_LABELS[item.dimension]} · {item.indicator}: <strong>{indicatorValueLabel(item)}</strong></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function evidenceFormatLabel(format: LifeProjectEvidence["fileFormat"]): string {
  return format === "WORD" ? "Word" : format;
}

function evidenceStatusLabel(status: LifeProjectEvidence["status"]): string {
  return { PENDING: "Pendiente de revisión", ACCEPTED: "Aceptada", REJECTED: "Rechazada" }[status];
}

function evidenceSize(sizeBytes: number): string {
  return sizeBytes < 1024 * 1024
    ? `${Math.max(1, Math.round(sizeBytes / 1024))} KB`
    : `${(sizeBytes / 1024 / 1024).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;
}

function fileProblem(file: File): string | null {
  if (!/\.(pdf|doc|docx|png|jpe?g)$/i.test(file.name)) {
    return "El archivo debe ser PDF, Word o imagen JPG/PNG.";
  }
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > EVIDENCE_MAX_BYTES) return "El archivo no puede superar los 10 MB.";
  return null;
}

function LifeProjectEvidencePanel({ record, canView, canUpload }: {
  record: TrackingRecord;
  canView: boolean;
  canUpload: boolean;
}) {
  const [items, setItems] = useState<LifeProjectEvidence[]>([]);
  const [loading, setLoading] = useState(canView);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const memoryKey = `life-project-file:${record.id}`;
  const [description, setDescription] = useRemembered(memoryKey, "");
  const [fileError, setFileError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const once = useSingleSubmission();

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    lifeProjectEvidenceService.list(record.beneficiaryId, record.periodId, record.id, controller.signal).then(
      (evidences) => {
        if (!controller.signal.aborted) setItems(evidences);
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(error, "No se pudieron cargar los archivos del proyecto de vida."));
      },
    ).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [canView, record.beneficiaryId, record.id, record.periodId, revision]);

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setFileError(selected ? fileProblem(selected) : null);
    setFile(selected && !fileProblem(selected) ? selected : null);
  };

  const upload = () => once(async () => {
    if (!file) {
      setFileError("Selecciona un archivo para cargar.");
      return;
    }
    if (description.trim().length > 1000) {
      setFileError("La descripción no puede superar los 1000 caracteres.");
      return;
    }
    setFileError(null);
    setServerError(null);
    setBusy(true);
    try {
      await lifeProjectEvidenceService.upload({
        beneficiaryId: record.beneficiaryId,
        periodId: record.periodId,
        trackingRecordId: record.id,
        file,
        description,
      });
      toast.success("Archivo del proyecto de vida cargado.");
      setFile(null);
      forgetDraft(memoryKey);
      if (picker.current) picker.current.value = "";
      reload();
    } catch (error) {
      setServerError(errorText(error, "No se pudo cargar el archivo."));
    } finally {
      setBusy(false);
    }
  });

  const download = async (item: LifeProjectEvidence) => {
    setDownloading(item.id);
    try {
      const { blob, fileName } = await lifeProjectEvidenceService.download(record.beneficiaryId, item.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(errorText(error, "No se pudo descargar el archivo."));
    } finally {
      setDownloading(null);
    }
  };

  if (!canView && !canUpload) return null;

  return (
    <div className="mt-4 grid gap-3 border-t border-line pt-4">
      <div>
        <h4 className="text-[13px] font-bold text-ink">Archivos del proyecto de vida</h4>
        <p className="text-xs text-muted">Adjunta soportes relacionados con las metas o el plan de acción del estudiante.</p>
      </div>

      {canUpload && (
        <form noValidate onSubmit={(event) => { event.preventDefault(); void upload(); }} className="grid gap-3">
          <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <FormField id={`life-project-file-${record.id}`} label="Archivo" required hint="PDF, Word, PNG o JPG · máximo 10 MB" error={fileError ?? undefined}>
              {(control) => (
                <input
                  {...control}
                  ref={picker}
                  type="file"
                  accept={EVIDENCE_ACCEPT}
                  className="input file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:text-sm file:font-semibold file:text-ink"
                  onChange={handleFile}
                />
              )}
            </FormField>
            <FormField id={`life-project-description-${record.id}`} label="Descripción">
              {(control) => (
                <input
                  {...control}
                  className="input"
                  maxLength={1000}
                  value={description}
                  placeholder="Ej. Plan de metas académicas"
                  onChange={(event) => setDescription(event.target.value)}
                />
              )}
            </FormField>
            <button type="submit" className="btn btn-primary" disabled={busy || !file}>
              <Upload size={16} aria-hidden />
              {busy ? "Cargando…" : "Cargar archivo"}
            </button>
          </fieldset>
          <FormMessage error={serverError} />
        </form>
      )}

      {canView && (loading ? (
        <Skeleton className="h-16 rounded-xl" />
      ) : loadError ? (
        <div className="grid gap-2">
          <FormMessage error={loadError} />
          <button type="button" className="btn btn-secondary w-fit" onClick={reload}>Reintentar</button>
        </div>
      ) : items.length ? (
        <ul className="grid gap-2">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-canvas p-3">
              <FileText size={18} aria-hidden className="shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink">
                  {item.description || `Evidencia ${evidenceFormatLabel(item.fileFormat)}`}
                </p>
                <p className="text-xs text-muted">
                  {evidenceStatusLabel(item.status)} · {evidenceSize(item.sizeBytes)} · {formatDateTime(item.uploadedAt)}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={downloading === item.id}
                onClick={() => void download(item)}
              >
                <Download size={16} aria-hidden />
                {downloading === item.id ? "Descargando…" : "Descargar"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">Aún no hay archivos cargados para este periodo.</p>
      ))}
    </div>
  );
}

interface IndicatorRowProps {
  recordId: string;
  definition: IndicatorDefinition;
  cycle: number | null;
  /** Every measurement of this indicator in the record. */
  entries: WellbeingIndicator[];
  writable: boolean;
  onSaved: () => void;
}

function IndicatorRow({ recordId, definition, cycle, entries, writable, onSaved }: IndicatorRowProps) {
  const current = cycle === null ? undefined : entries.find((item) => item.cycle === cycle);
  const previous = entries.filter((item) => item !== current).sort((a, b) => b.cycle - a.cycle);
  const memoryKey = `wellbeing:${recordId}:${definition.key}`;
  const [editing, setEditing] = useRemembered(`${memoryKey}/editing`, false);

  return (
    <div className="grid gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[13px] font-bold text-ink">{definition.title}</p>
          <p className="text-xs text-muted">{definition.hint}</p>
        </div>
        {current && !editing && (
          <div className="flex items-center gap-3">
            <span className="text-[14px] font-semibold text-ink">{indicatorValueLabel(current)}</span>
            {writable && current.scale !== null && (
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>Corregir</button>
            )}
          </div>
        )}
      </div>
      {current?.notes && !editing && <p className="text-[13px] text-ink [overflow-wrap:anywhere]">{current.notes}</p>}
      {!current && !writable && <p className="text-[13px] text-muted">Sin registro{cycle !== null && previous.length > 0 ? " en esta medición" : ""}.</p>}
      {((!current && writable) || editing) && (
        <IndicatorForm
          recordId={recordId}
          definition={definition}
          existing={current}
          memoryKey={memoryKey}
          onCancel={current ? () => forgetDraft(memoryKey) : undefined}
          onSaved={() => { forgetDraft(memoryKey); onSaved(); }}
        />
      )}
      {previous.length > 0 && (
        <p className="text-xs text-muted">
          Mediciones anteriores: {previous.map((item) => `${item.cycle}.ª ${indicatorValueLabel(item)}`).join(" · ")}
        </p>
      )}
      {current && <p className="text-xs text-muted">Actualizado {formatDateTime(current.updatedAt)}</p>}
    </div>
  );
}

const valueOptions = (scale: WellbeingScale) =>
  scale === "LEVEL"
    ? (Object.keys(LEVEL_LABELS) as Array<keyof typeof LEVEL_LABELS>).map((value) => ({ value, label: LEVEL_LABELS[value] }))
    : [1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }));

function IndicatorForm({ recordId, definition, existing, memoryKey, onCancel, onSaved }: {
  recordId: string; memoryKey: string; definition: IndicatorDefinition; existing?: WellbeingIndicator; onCancel?: () => void; onSaved: () => void;
}) {
  const [scale, setScale] = useRemembered<WellbeingScale>(`${memoryKey}/scale`, existing?.scale ?? "LEVEL");
  const [value, setValue] = useRemembered(`${memoryKey}/value`, existing ? String(existing.value) : "");
  const [notes, setNotes] = useRemembered(`${memoryKey}/notes`, existing?.notes ?? "");
  const [reason, setReason] = useRemembered<WellbeingCorrectionReason | "">(`${memoryKey}/reason`, "");
  const [errors, setErrors] = useState<{ value?: string; notes?: string; reason?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const once = useSingleSubmission();
  const id = `wellbeing-${definition.key}`;

  const save = () => once(async () => {
    const found = {
      value: value ? undefined : "Selecciona una valoración.",
      notes: notes.trim().length > LIMITS.notes ? `Máximo ${LIMITS.notes} caracteres.` : undefined,
      reason: existing && !reason ? "Selecciona el motivo de la corrección." : undefined,
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setServerError(null);
    setBusy(true);
    const typed: WellbeingValue = scale === "NUMERIC" ? Number(value) : (value as WellbeingValue);
    try {
      if (existing) {
        await trackingRecordService.correctIndicator(recordId, existing.id, {
          scale, value: typed, notes: notes.trim() || null, reason: reason || undefined,
        });
      } else {
        await trackingRecordService.registerIndicator(recordId, {
          dimension: definition.dimension, indicator: definition.key, scale, value: typed, notes: notes.trim() || null,
        });
      }
      toast.success(`${definition.title}: ${existing ? "corregido" : "registrado"}.`);
      onSaved();
    } catch (error) {
      setServerError(errorText(error, "No se pudo guardar el indicador."));
    } finally {
      setBusy(false);
    }
  });

  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <fieldset disabled={busy} className="grid gap-3 md:grid-cols-[180px_160px_minmax(0,1fr)] md:items-start">
        <FormField id={`${id}-scale`} label="Escala">
          {(control) => (
            <select {...control} className="input" value={scale} onChange={(event) => { setScale(event.target.value as WellbeingScale); setValue(""); }}>
              <option value="LEVEL">Bajo · Medio · Alto</option>
              <option value="NUMERIC">De 1 a 5</option>
            </select>
          )}
        </FormField>
        <FormField id={`${id}-value`} label="Valoración" required error={errors.value}>
          {(control) => (
            <select {...control} className="input" value={value} onChange={(event) => { setValue(event.target.value); setErrors((e) => ({ ...e, value: undefined })); }}>
              <option value="">Selecciona…</option>
              {valueOptions(scale).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          )}
        </FormField>
        <FormField id={`${id}-notes`} label="Observación" error={errors.notes}>
          {(control) => (
            <input {...control} className="input" maxLength={LIMITS.notes} value={notes} placeholder="Describe lo observado…" onChange={(event) => setNotes(event.target.value)} />
          )}
        </FormField>
        {existing && (
          <FormField id={`${id}-reason`} label="Motivo de la corrección" required error={errors.reason} className="md:col-span-2">
            {(control) => (
              <select {...control} className="input" value={reason} onChange={(event) => { setReason(event.target.value as WellbeingCorrectionReason); setErrors((e) => ({ ...e, reason: undefined })); }}>
                <option value="">Selecciona…</option>
                {CORRECTION_REASONS.map((code) => <option key={code} value={code}>{CORRECTION_REASON_LABELS[code]}</option>)}
              </select>
            )}
          </FormField>
        )}
        <div className="flex flex-wrap items-end justify-end gap-2 md:col-span-3">
          <div className="mr-auto"><FormMessage error={serverError} /></div>
          {onCancel && <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancelar</button>}
          <button type="submit" className="btn btn-primary">{busy ? "Guardando…" : existing ? "Guardar corrección" : "Registrar"}</button>
        </div>
      </fieldset>
    </form>
  );
}

/** Administrator: measurement interval, only before the first indicator of the record. */
function FrequencyForm({ recordId, current, onSaved }: { recordId: string; current: number | null; onSaved: () => void }) {
  const memoryKey = `wellbeing-frequency:${recordId}`;
  const [open, setOpen] = useRemembered(`${memoryKey}/open`, false);
  const [months, setMonths] = useRemembered(`${memoryKey}/months`, current === null ? "" : String(current));
  const [reason, setReason] = useRemembered(`${memoryKey}/reason`, "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const once = useSingleSubmission();

  if (!open) {
    return <button type="button" className="btn btn-secondary mt-2" onClick={() => setOpen(true)}>Cambiar periodicidad</button>;
  }
  const save = () => once(async () => {
    const value = Number(months);
    if (!Number.isInteger(value) || value < 1 || value > 12) { setError("Elige un intervalo entre 1 y 12 meses."); return; }
    if (!reason.trim()) { setError("Escribe el motivo del cambio."); return; }
    setError(null);
    setBusy(true);
    try {
      await trackingRecordService.setWellbeingFrequency(recordId, value, reason.trim());
      toast.success("Periodicidad guardada.");
      forgetDraft(memoryKey);
      onSaved();
    } catch (cause) {
      setError(errorText(cause, "No se pudo guardar la periodicidad."));
    } finally {
      setBusy(false);
    }
  });
  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); void save(); }} className="mt-3">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-start">
        <FormField id="wellbeing-months" label="Cada cuántos meses" required hint="Solo antes de la primera medición.">
          {(control) => (
            <select {...control} className="input" value={months} onChange={(event) => setMonths(event.target.value)}>
              <option value="">Selecciona…</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "mes" : "meses"}</option>)}
            </select>
          )}
        </FormField>
        <FormField id="wellbeing-months-reason" label="Motivo" required>
          {(control) => <input {...control} className="input" maxLength={LIMITS.reason} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </FormField>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
          <div className="mr-auto"><FormMessage error={error} /></div>
          <button type="button" className="btn btn-secondary" onClick={() => forgetDraft(memoryKey)}>Cancelar</button>
          <button type="submit" className="btn btn-primary">{busy ? "Guardando…" : "Guardar periodicidad"}</button>
        </div>
      </fieldset>
    </form>
  );
}
