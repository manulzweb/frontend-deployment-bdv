import { FormMemory } from "~/shared/components/FormMemory";
import { useEffect, useMemo, useState } from "react";
import { Form, Formik, type FormikHelpers } from "formik";
import { Info, Send } from "lucide-react";
import { toast } from "sonner";
import * as Yup from "yup";
import { EVIDENCE_ACCEPT, EVIDENCE_MAX_BYTES } from "~/modules/follow-ups/services/lifeProjectEvidenceService";
import { errorText } from "~/modules/students/utils/errors";
import { todayInBogota } from "~/modules/students/utils/format";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { StatusBadge } from "~/shared/components/StatusBadge";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Button, ErrorState, Skeleton } from "~/shared/ui/primitives";
import { catalogLabel } from "../constants/catalog";
import { planDate, STUDENT_PLAN_STATUS_BADGES } from "../constants/status";
import { acceptsEvidence, MAX_EVIDENCE_DESCRIPTION, planEvidenceService } from "../services/planEvidenceService";
import { planService, type CatalogItem, type CondonationPlan, type CondonationPlanDetail } from "../services/planService";
import { PlanClosurePanel } from "./PlanClosurePanel";
import { PlanEvidencePanel } from "./PlanEvidencePanel";
import {
  buildSchema, excessHours, ExcessNotice, Field, Input, NO_DESCRIPTION, parseHours, SelectActivity, TextArea, type ActivityFormValues,
} from "./RecordActivityModal";

export interface StudentPlanValues extends ActivityFormValues {
  /** Also record the hours of an activity; without it only the file is sent. */
  withActivity: boolean;
  file: File | null;
}

export function fileProblem(file: File): string {
  if (!/\.(pdf|docx?|png|jpe?g)$/i.test(file.name)) return "El archivo debe ser PDF, Word o imagen JPG/PNG.";
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > EVIDENCE_MAX_BYTES) return "El archivo no puede superar los 10 MB.";
  return "";
}

/** The activity fields count only when an activity is recorded; the file is required when it is all that is sent. */
export function studentPlanSchema(plan: CondonationPlanDetail) {
  const file = Yup.mixed<File>().nullable().test("file", (value, context) => {
    const problem = value ? fileProblem(value) : "";
    return problem ? context.createError({ message: problem }) : true;
  });
  const withActivity = buildSchema(plan).shape({ file });
  if (plan.status === "RETURNED") {
    return Yup.object({ file, description: Yup.string().trim().required("Cuéntale a tu institución qué corregiste.") });
  }
  const onlyFile = Yup.object({ file: file.required("Selecciona un archivo.") });
  return Yup.lazy((values: StudentPlanValues) => (values.withActivity ? withActivity : onlyFile) as Yup.AnyObjectSchema);
}

/** What was saved before a failure, so a retry never records the same hours twice. */
export class FileNotUploadedError extends Error {}

/** The file is saved but the answer is not: a retry must not upload it twice. */
export class CorrectionNotSentError extends Error {}

/** Uploads the corrected file, if any, and answers the operator, who gets the plan back. */
export async function sendCorrection(plan: CondonationPlanDetail, { file, description }: StudentPlanValues): Promise<void> {
  if (file) await planEvidenceService.upload(plan, file, description);
  try {
    await planService.submitCorrection(plan.id, description);
  } catch (error) {
    if (!file) throw error;
    throw new CorrectionNotSentError(`El archivo se subió, pero la corrección no se envió. ${errorText(error, "")} Envíala de nuevo.`);
  }
}

/** Records the activity, if any, and then uploads the file, if any; the text goes with both. */
export async function sendStudentPlan(plan: CondonationPlanDetail, values: StudentPlanValues): Promise<void> {
  const text = values.description.trim();
  if (values.withActivity) {
    await planService.recordExecution(plan.id, {
      planActivityId: values.planActivityId,
      executedOn: values.executedOn,
      hours: parseHours(values.hours),
      description: text || NO_DESCRIPTION,
    });
  }
  if (!values.file) return;
  try {
    await planEvidenceService.upload(plan, values.file, text);
  } catch (error) {
    if (!values.withActivity) throw error;
    throw new FileNotUploadedError(`La actividad quedó registrada, pero el archivo no se subió. ${errorText(error, "")} Envíalo de nuevo.`);
  }
}

/** A plan as its student works on it: what the institution set, the form to complete it and the files sent. */
export function StudentPlanModal({ plan, periodCode, onUpdated, onClose }: {
  plan: CondonationPlan; periodCode: string; onUpdated: () => void; onClose: () => void;
}) {
  const [detail, setDetail] = useState<CondonationPlanDetail | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    planService.getById(plan.id, controller.signal).then(
      (fresh) => { if (!controller.signal.aborted) setDetail(fresh); },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(error, "No se pudo cargar el plan de condonación."));
      },
    );
    return () => controller.abort();
  }, [plan.id, revision]);

  // Only for the activity names.
  useEffect(() => {
    const controller = new AbortController();
    planService.catalog(controller.signal).then(
      (items) => { if (!controller.signal.aborted) setCatalog(items); },
      () => undefined,
    );
    return () => controller.abort();
  }, []);

  const activityName = (catalogItemId: string) => {
    const item = catalog.find((entry) => entry.id === catalogItemId);
    return item ? catalogLabel(item) : "Actividad";
  };
  const refresh = () => { setRevision((value) => value + 1); onUpdated(); };

  return (
    <Modal isOpen onClose={onClose} closeDisabled={busy} size="5xl" fixedHeader bodyClassName="bg-surface"
      title="Mi plan de condonación" description={`${plan.modality} · Periodo ${periodCode}`}>
      {detail ? (
        <PlanForm plan={detail} activityName={activityName} revision={revision} busy={busy} setBusy={setBusy}
          onSaved={setDetail} onRefresh={refresh} onClose={onClose} />
      ) : loadError ? (
        <div className="p-6"><ErrorState message={loadError} onRetry={() => setRevision((value) => value + 1)} /></div>
      ) : (
        <div role="status" aria-label="Cargando plan" className="grid gap-3 p-6">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-60 w-full" />
        </div>
      )}
    </Modal>
  );
}

function PlanForm({ plan, activityName, revision, busy, setBusy, onSaved, onRefresh, onClose }: {
  plan: CondonationPlanDetail; activityName: (catalogItemId: string) => string; revision: number;
  busy: boolean; setBusy: (busy: boolean) => void;
  onSaved: (plan: CondonationPlanDetail) => void; onRefresh: () => void; onClose: () => void;
}) {
  const submitOnce = useSingleSubmission();
  // Clears the file picker, whose value React cannot set.
  const [pickerKey, setPickerKey] = useState(0);
  const open = acceptsEvidence(plan.status);
  const returned = plan.status === "RETURNED";
  // Hours are recorded only once the plan is approved; before that the student can already send files.
  const canRecord = (plan.status === "APPROVED" || plan.status === "IN_PROGRESS") && plan.activities.length > 0;
  const schema = useMemo(() => studentPlanSchema(plan), [plan]);
  const initialValues: StudentPlanValues = {
    withActivity: canRecord, planActivityId: plan.activities.length === 1 ? plan.activities[0].id : "",
    executedOn: todayInBogota(), hours: "", description: "", file: null,
  };

  async function submit(values: StudentPlanValues, helpers: FormikHelpers<StudentPlanValues>) {
    setBusy(true);
    try {
      await (returned ? sendCorrection(plan, values) : sendStudentPlan(plan, values));
      toast.success(returned ? "Corrección enviada" : "Información enviada");
      helpers.resetForm();
      setPickerKey((key) => key + 1);
      onRefresh();
    } catch (error) {
      const message = errorText(error, "No se pudo enviar la información.");
      toast.error(message);
      if (error instanceof FileNotUploadedError) {
        // The hours are saved: only the file is left to send.
        await helpers.setValues({ ...values, withActivity: false, planActivityId: initialValues.planActivityId, hours: "" }, false);
        helpers.setFieldError("file", message);
        onRefresh();
      } else if (error instanceof CorrectionNotSentError) {
        await helpers.setFieldValue("file", null, false);
        setPickerKey((key) => key + 1);
        onRefresh();
      } else if (error instanceof ApiError && error.status === 409) {
        // The plan changed status meanwhile: show what it allows now.
        await helpers.setFieldValue("withActivity", false, false);
        onRefresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Formik initialValues={initialValues} validationSchema={schema} onSubmit={(values, helpers) => submitOnce(() => submit(values, helpers))}>
      {({ values, errors, touched, setFieldValue }) => {
        const excess = values.withActivity ? excessHours(plan, parseHours(values.hours)) : 0;
        const fileError = touched.file && typeof errors.file === "string" ? errors.file : "";
        return (
          <Form noValidate className="flex min-h-0 flex-1 flex-col">
            <FormMemory<StudentPlanValues> name={`student-plan:${plan.id}`} omit={["file"]} />
            <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-6 pt-5 pb-6 md:grid-cols-[18rem_minmax(0,1fr)] md:gap-8">
              <PlanSummary plan={plan} activityName={activityName} />

              <div className="grid min-w-0 content-start gap-5">
                {open ? (
                  <fieldset disabled={busy} className="grid min-w-0 gap-5">
                    <legend className="mb-4 font-display text-[18px] leading-tight font-bold text-ink">{returned ? "Corrige tu información" : "Completa tu información"}</legend>
                    {returned ? (
                      <Notice title="Tu institución te pide corregir">{plan.reviewNotes ?? "Revisa tu información y tus archivos."}</Notice>
                    ) : canRecord ? (
                      <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-ink">
                        <input type="checkbox" className="size-4 accent-secondary" checked={values.withActivity}
                          onChange={(event) => void setFieldValue("withActivity", event.target.checked)} />
                        Registrar horas de una actividad realizada
                      </label>
                    ) : (
                      <Notice>Podrás registrar las horas de tus actividades cuando el plan esté aprobado. Mientras tanto, puedes enviar tus archivos y tu información.</Notice>
                    )}

                    {canRecord && values.withActivity && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <Field name="planActivityId" label="Actividad del plan">
                            {(props) => (
                              <SelectActivity {...props} disabled={plan.activities.length === 1}>
                                {plan.activities.length > 1 && <option value="">Selecciona la actividad</option>}
                                {plan.activities.map((activity) => (
                                  <option key={activity.id} value={activity.id}>
                                    {activityName(activity.catalogItemId)}{activity.description ? ` · ${activity.description}` : ""}
                                  </option>
                                ))}
                              </SelectActivity>
                            )}
                          </Field>
                        </div>
                        <Field name="executedOn" label="Fecha" hint="Día en que la realizaste.">
                          {(props) => <Input name="executedOn" type="date" max={todayInBogota()} {...props} />}
                        </Field>
                        <Field name="hours" label="Horas" hint="Admite decimales, por ejemplo 1,5.">
                          {(props) => <Input name="hours" inputMode="decimal" autoComplete="off" {...props} />}
                        </Field>
                        {excess > 0 && <div className="sm:col-span-2"><ExcessNotice excess={excess} /></div>}
                      </div>
                    )}

                    <div>
                      <label htmlFor="student-plan-file" className="field-label">
                        {values.withActivity || returned ? "Archivo (opcional)" : <><span aria-hidden className="text-danger">* </span>Archivo</>}
                      </label>
                      <input key={pickerKey} id="student-plan-file" type="file" accept={EVIDENCE_ACCEPT} required={!values.withActivity && !returned}
                        aria-invalid={!!fileError} aria-describedby="student-plan-file-note"
                        className="input min-w-0 file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1 file:text-sm file:font-semibold file:text-ink"
                        onChange={(event) => void setFieldValue("file", event.target.files?.[0] ?? null)} />
                      <p id="student-plan-file-note" role={fileError ? "alert" : undefined} className={fileError ? "field-error" : "field-hint"}>
                        {fileError || "PDF, Word, JPG o PNG · máximo 10 MB."}
                      </p>
                    </div>

                    <Field name="description" label={returned ? "Qué corregiste" : values.withActivity ? "Descripción e información adicional" : "Información adicional"} required={returned || excess > 0}
                      hint={returned ? "Tu institución leerá esta respuesta antes de volver a enviar el plan." : excess > 0 ? "Obligatoria: explica por qué superas las horas del plan." : "Cuenta qué hiciste o qué contiene el archivo."}>
                      {(props) => <TextArea {...props} maxLength={MAX_EVIDENCE_DESCRIPTION} />}
                    </Field>
                  </fieldset>
                ) : (
                  <Notice>{plan.status === "CORRECTED"
                    ? "Enviaste tu corrección. Tu institución la está revisando."
                    : plan.status === "IN_REVIEW"
                    ? "El plan está en revisión. Podrás enviar tu información cuando termine."
                    : "En el estado actual del plan ya no se puede enviar información."}</Notice>
                )}

                <PlanEvidencePanel plan={plan} revision={revision} />
                <PlanClosurePanel key={plan.status} plan={plan} onSaved={onSaved} onRefresh={onRefresh} />
              </div>
            </div>

            <div className="modal-footer shrink-0">
              <Button variant="secondary" disabled={busy} onClick={onClose}>Cerrar</Button>
              {open && <Button type="submit" disabled={busy}><Send size={16} aria-hidden />{busy ? "Enviando…" : returned ? "Enviar corrección" : "Enviar información"}</Button>}
            </div>
          </Form>
        );
      }}
    </Formik>
  );
}

function Notice({ title, children }: { title?: string; children: string }) {
  return (
    <p role="status" className="flex gap-2.5 rounded-[12px] border border-line bg-surface-2 px-4 py-3 text-sm text-ink">
      <Info size={18} aria-hidden className="mt-0.5 shrink-0 text-muted" />
      <span className="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">
        {title && <span className="mb-1 block font-semibold">{title}</span>}{children}
      </span>
    </p>
  );
}

const hoursText = (value: number) => `${value.toLocaleString("es-CO")} h`;

/** What the institution set for the plan, read only. */
function PlanSummary({ plan, activityName }: { plan: CondonationPlanDetail; activityName: (catalogItemId: string) => string }) {
  const { completedHours, totalIntensityHours, completionPercentage } = plan.progress;
  const notes: [string, string | null][] = [
    ["Indicaciones de tu institución", plan.observations],
    // A returned plan shows its note over the form.
    [plan.status === "CORRECTED" ? "Tu respuesta" : plan.trafficLight ? "Observaciones de la evaluación" : "Observaciones de la revisión",
      plan.status === "RETURNED" ? null : plan.reviewNotes],
  ];
  return (
    <aside aria-label="Resumen del plan" className="grid min-w-0 content-start gap-4 rounded-[16px] border border-line bg-surface-2 p-4 text-sm [overflow-wrap:anywhere]">
      <div><StatusBadge status={plan.status} options={STUDENT_PLAN_STATUS_BADGES} /></div>
      <div>
        <p className="text-xs text-muted">Fechas</p>
        <p className="mt-1 font-medium">{planDate(plan.startDate)} – {planDate(plan.endDate)}</p>
      </div>
      <div>
        <p className="text-xs text-muted">Avance de horas</p>
        <p className="mt-1 font-medium">{hoursText(completedHours)} de {hoursText(totalIntensityHours)}</p>
        <div role="progressbar" aria-label="Avance de horas" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.min(100, Math.round(completionPercentage))} className="mt-2 h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, completionPercentage)}%` }} />
        </div>
      </div>
      <div>
        <p className="text-xs text-muted">Actividades comprometidas</p>
        <ul className="mt-1 grid gap-1.5">
          {plan.activities.map((activity) => (
            <li key={activity.id} className="flex justify-between gap-3">
              <span className="min-w-0 font-medium">
                {activityName(activity.catalogItemId)}
                {activity.description && <span className="block text-[13px] font-normal text-muted">{activity.description}</span>}
              </span>
              <span className="tnum shrink-0">{hoursText(activity.committedHours)}</span>
            </li>
          ))}
        </ul>
      </div>
      {notes.map(([title, text]) => text && (
        <div key={title}>
          <p className="text-xs text-muted">{title}</p>
          <p className="mt-1 whitespace-pre-line">{text}</p>
        </div>
      ))}
    </aside>
  );
}
