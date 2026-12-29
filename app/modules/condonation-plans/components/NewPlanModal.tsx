import { FormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FieldArray, Form, Formik, useField } from "formik";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import * as Yup from "yup";
import { periodService } from "~/modules/periods/services/periodService";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { studentService } from "~/modules/students/services/studentService";
import type { Student } from "~/modules/students/types/student.types";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Button } from "~/shared/ui/primitives";
import { catalogOptions } from "../constants/catalog";
import { PLAN_MODALITIES } from "../constants/status";
import { useActivePlan } from "../hooks/useActivePlan";
import { planService, type CatalogItem, type CondonationPlanDetail, type CreatePlanPayload } from "../services/planService";
import { observationsPayload, observationsValue } from "../utils/observations";
import { periodYear, planPeriod } from "../utils/period";
import { StudentCombobox } from "./StudentCombobox";

const MAX_LONG_TEXT = 5000;
const MAX_EXTRA_ACTIVITY = 1000;
/** A plan commits to at least 16 hours; the backend caps one activity at 2000. */
const MIN_HOURS = 16;
const MAX_HOURS = 2000;
/** The backend accepts up to 20 activities: the main one and 19 more. */
const MAX_MORE_ACTIVITIES = 19;

interface MoreActivity { catalogItemId: string; hours: string; extraActivity: string }
interface PlanFormValues {
  beneficiaryId: string;
  /** Set by the form, never typed: the period in progress, or the one of the plan being corrected. */
  periodId: string;
  modality: string;
  catalogItemId: string;
  extraActivity: string;
  startDate: string;
  endDate: string;
  durationHours: string;
  moreActivities: MoreActivity[];
  observations: string;
}

/** The plan to correct and the name of its beneficiary, who never changes. */
export interface EditedPlan { plan: CondonationPlanDetail; studentName: string }

interface Options { periods: AcademicPeriod[]; students: Student[]; catalog: CatalogItem[] }

const emptyActivity: MoreActivity = { catalogItemId: "", hours: "", extraActivity: "" };

/** The form filled with a saved plan: the first activity is the main one, the rest are additional. */
function valuesOf({ plan }: EditedPlan): PlanFormValues {
  const [main, ...more] = plan.activities;
  return {
    beneficiaryId: plan.beneficiaryId,
    periodId: plan.periodId,
    modality: plan.modality,
    catalogItemId: main?.catalogItemId ?? "",
    extraActivity: main?.description ?? "",
    startDate: plan.startDate.slice(0, 10),
    endDate: plan.endDate.slice(0, 10),
    durationHours: String(plan.activities.reduce((sum, activity) => sum + activity.committedHours, 0)),
    moreActivities: more.map((activity) => ({
      catalogItemId: activity.catalogItemId, hours: String(activity.committedHours), extraActivity: activity.description ?? "",
    })),
    observations: observationsValue(plan.observations),
  };
}
const wholeHours = (value: string) => (/^\d+$/.test(value) ? Number(value) : 0);
const moreHours = (activities: MoreActivity[]) => activities.reduce((sum, a) => sum + wholeHours(a.hours), 0);

function buildSchema({ catalog }: Options) {
  const isOther = (id: string) => catalog.some((item) => item.id === id && item.isOther);
  const otherNeedsText = Yup.string().trim().max(MAX_EXTRA_ACTIVITY, `Máximo ${MAX_EXTRA_ACTIVITY} caracteres.`)
    .test("other", "Describe la actividad.", function (v) { return !isOther(this.parent.catalogItemId) || !!v?.trim(); });
  return Yup.object({
    beneficiaryId: Yup.string().required("Selecciona el estudiante de la lista."),
    modality: Yup.string().required("Selecciona la modalidad."),
    catalogItemId: Yup.string().required("Selecciona la actividad."),
    periodId: Yup.string().required("No hay un periodo vigente."),
    extraActivity: otherNeedsText,
    startDate: Yup.string().required("Selecciona la fecha de inicio."),
    endDate: Yup.string().required("Selecciona la fecha de fin.")
      .test("after", "Debe ser posterior a la fecha de inicio.", function (v) { return !v || !this.parent.startDate || v > this.parent.startDate; }),
    durationHours: Yup.string().required("Indica la duración.")
      .test("hours", `Entre ${MIN_HOURS} y ${MAX_HOURS} horas.`, (v) => !!v && +v >= MIN_HOURS && +v <= MAX_HOURS)
      .test("split", "Las actividades adicionales usan todas las horas: deja horas para la actividad principal.",
        function (v) { return !v || +v - moreHours(this.parent.moreActivities) >= 1; }),
    moreActivities: Yup.array(Yup.object({
      catalogItemId: Yup.string().required("Selecciona la actividad."),
      hours: Yup.string().required("Indica las horas.")
        .test("hours", `Entre 1 y ${MAX_HOURS} horas.`, (v) => !!v && +v >= 1 && +v <= MAX_HOURS),
      extraActivity: otherNeedsText,
    })).max(MAX_MORE_ACTIVITIES, `Máximo ${MAX_MORE_ACTIVITIES} actividades adicionales.`),
    observations: Yup.string().trim().max(MAX_LONG_TEXT, `Máximo ${MAX_LONG_TEXT} caracteres.`),
  });
}

/**
 * "Duración" is the plan total: the additional activities take their hours and the main one
 * keeps the rest. A correction passes the saved observations,
 * so that clearing them reaches the backend.
 */
function toPayload(values: PlanFormValues, year: number, savedObservations?: string | null): CreatePlanPayload {
  const total = Number(values.durationHours);
  const activity = (catalogItemId: string, committedHours: number, extra: string) =>
    ({ catalogItemId, committedHours, ...(extra.trim() && { description: extra.trim() }) });
  return {
    beneficiaryId: values.beneficiaryId,
    periodId: values.periodId,
    modality: values.modality,
    year,
    ...observationsPayload(values.observations, savedObservations),
    durationValue: total,
    durationUnit: "HOURS",
    startDate: values.startDate,
    endDate: values.endDate,
    activities: [
      activity(values.catalogItemId, total - moreHours(values.moreActivities), values.extraActivity),
      ...values.moreActivities.map((a) => activity(a.catalogItemId, Number(a.hours), a.extraActivity)),
    ],
  };
}

/** Label, control and the description or the error below it, as in the other panel forms. */
function Field({ name, label, required, hint, problem, className = "", children }: {
  name: string; label: string; required?: boolean; hint?: string; className?: string;
  /** An error found outside the form validation: shown at once, without waiting for the field to be touched. */
  problem?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const [, meta] = useField(name);
  const error = problem || (meta.touched && typeof meta.error === "string" ? meta.error : "");
  const id = `plan-${name.replace(/\W/g, "-")}`;
  const note = error || hint;
  return (
    <div className={`grid min-w-0 content-start ${className}`}>
      <label htmlFor={id} className="field-label">{required && <span aria-hidden className="text-danger">* </span>}{label}</label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined} className={error ? "field-error" : "field-hint"}>{note}</p>}
    </div>
  );
}

/**
 * Inline styles: the panel's global `.page input` rules are unlayered and win over Tailwind
 * utilities, so the disabled look would not apply as classes.
 */
function inputStyle(disabled: boolean | undefined): React.CSSProperties {
  return {
    ...(disabled && { backgroundColor: "var(--surface-2)", color: "var(--muted)", cursor: "not-allowed", opacity: 0.6 }),
  };
}

function Input({ name, ...rest }: { name: string } & Omit<React.ComponentProps<"input">, "name">) {
  const [field] = useField<string>(name);
  return <input {...field} {...rest} className="input min-w-0" style={inputStyle(rest.disabled)} />;
}

/** Positive whole numbers only: signs, decimals and leading zeros are dropped as they are typed. */
function WholeNumberInput({ name, ...rest }: { name: string } & Omit<React.ComponentProps<"input">, "name" | "onChange">) {
  const [field, , helpers] = useField<string>(name);
  return (
    <input {...field} {...rest} inputMode="numeric" autoComplete="off" className="input min-w-0" style={inputStyle(rest.disabled)}
      onChange={(event) => void helpers.setValue(event.target.value.replace(/\D/g, "").replace(/^0+/, ""))} />
  );
}

function Select({ name, children, ...rest }: { name: string; children: ReactNode } & Omit<React.ComponentProps<"select">, "name">) {
  const [field] = useField<string>(name);
  return <select {...field} {...rest} className="input min-w-0">{children}</select>;
}

/** Catalog picker; leaving "Otra" clears its description, which is only shown for "Otra". */
function ActivitySelect({ name, extraName, catalog, ...rest }: { name: string; extraName: string; catalog: CatalogItem[] } & Omit<React.ComponentProps<"select">, "name">) {
  const [field, , helpers] = useField<string>(name);
  const [, , extra] = useField<string>(extraName);
  return (
    <select {...field} {...rest} className="input min-w-0"
      onChange={(event) => {
        const id = event.target.value;
        void helpers.setValue(id);
        if (!catalog.some((item) => item.id === id && item.isOther)) void extra.setValue("", false);
      }}>
      <option value="">Selecciona la actividad</option>
      {catalogOptions(catalog).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
    </select>
  );
}

function TextArea({ name, ...rest }: { name: string } & Omit<React.ComponentProps<"textarea">, "name">) {
  const [field] = useField<string>(name);
  return <textarea {...field} {...rest} className="input min-h-28 min-w-0 resize-y py-3" maxLength={MAX_LONG_TEXT} />;
}

/** A value the system sets: shown like the other fields, but nobody can type in it. */
function FixedValue({ value, ...rest }: { value: string } & Omit<React.ComponentProps<"input">, "value">) {
  return <input {...rest} value={value} disabled readOnly className="input min-w-0" style={inputStyle(true)} />;
}

/**
 * "Nuevo plan de condonación": the operator creates a DRAFT plan for a beneficiary. With `editing`
 * it corrects a DRAFT or REJECTED plan instead ("Corregir plan").
 */
export function NewPlanModal({ iesId, editing, onClose, onSaved }: {
  iesId: string; editing?: EditedPlan; onClose: () => void; onSaved: (plan?: CondonationPlanDetail) => void;
}) {
  const submitOnce = useSingleSubmission();
  const [options, setOptions] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  // The beneficiary is fixed for a correction: no list to choose from.
  const fixedStudent = editing ? { id: editing.plan.beneficiaryId, name: editing.studentName } : undefined;
  const ownId = fixedStudent?.id;
  // Only for new plans: a correction is about the plan the student already has.
  const [chosenId, setChosenId] = useState("");
  const memoryKey = editing ? `plan-edit:${editing.plan.id}` : `plan-new:${iesId}`;
  // The student picker keeps its own text: a restored form mounts it again with the restored student.
  const [restored, setRestored] = useState(false);
  const { checking, hasActivePlan } = useActivePlan(editing ? "" : chosenId);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      periodService.getAll(),
      ownId ? Promise.resolve([]) : studentService.listAll({ iesId: iesId || undefined }, controller.signal),
      planService.catalog(controller.signal),
    ]).then(
      ([periods, students, catalog]) => {
        if (controller.signal.aborted) return;
        setOptions({
          periods,
          students: students.filter((s) => s.status !== "WITHDRAWN" && s.statusCause !== "CONDONATION").sort((a, b) => a.fullName.localeCompare(b.fullName, "es")),
          catalog,
        });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : "No se pudieron cargar las opciones del formulario.");
      },
    );
    return () => controller.abort();
  }, [iesId, ownId]);

  const schema = useMemo(() => (options ? buildSchema(options) : undefined), [options]);
  // A correction keeps its own period; a new plan always goes to the one in progress.
  const period = !options ? undefined
    : editing ? options.periods.find((item) => item.id === editing.plan.periodId) : planPeriod(options.periods);
  const year = editing ? editing.plan.year : period ? periodYear(period) : new Date().getFullYear();
  const blocked = !!options && !editing && !period;
  const initialValues: PlanFormValues = editing ? valuesOf(editing) : {
    beneficiaryId: "", periodId: period?.id ?? "", modality: "", catalogItemId: "",
    extraActivity: "", startDate: "", endDate: "", durationHours: "", moreActivities: [], observations: "",
  };

  return (
    <Modal isOpen onClose={onClose} closeDisabled={busy} size="5xl" blurBackdrop fixedHeader bodyClassName="bg-surface"
      title={editing ? "Corregir plan de condonación" : "Nuevo plan de condonación"}>
      {loadError ? (
        <p role="alert" className="m-6 rounded-[10px] border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{loadError}</p>
      ) : !options ? (
        <p role="status" className="grid min-h-60 place-items-center text-sm text-muted">Cargando formulario…</p>
      ) : (
        <Formik initialValues={initialValues} validationSchema={schema}
          onSubmit={(values, helpers) => submitOnce(async () => {
            setBusy(true);
            try {
              const { beneficiaryId, ...content } = toPayload(values, year, editing?.plan.observations);
              if (editing) {
                const updated = await planService.update(editing.plan.id, content);
                forgetDraft(memoryKey);
                toast.success("Plan de condonación corregido");
                onSaved(updated);
              } else {
                await planService.create({ beneficiaryId, ...content });
                forgetDraft(memoryKey);
                toast.success("Plan de condonación guardado como borrador");
                onSaved();
              }
            } catch (error) {
              const message = error instanceof Error ? error.message : "No se pudo guardar el plan. Intenta de nuevo.";
              // On create, 409 means overlapping dates; on a correction, a plan locked meanwhile.
              if (!editing && error instanceof ApiError && error.status === 409) helpers.setFieldError("startDate", message);
              else toast.error(message);
            } finally { setBusy(false); }
          })}>
          {({ values, errors, touched, isSubmitting, setFieldValue, setFieldTouched }) => {
            const isOther = (id: string) => options.catalog.some((item) => item.id === id && item.isOther);
            const extraHours = moreHours(values.moreActivities);
            const mainHours = Math.max(wholeHours(values.durationHours) - extraHours, 0);
            return (
              <Form noValidate className="flex min-h-0 flex-1 flex-col">
                <FormMemory<PlanFormValues> name={memoryKey} onRestore={(draft) => { setChosenId(draft.beneficiaryId); setRestored(true); }} />
                {/* Only the fields scroll: the title bar and the footer stay in place. */}
                <div className="grid min-h-0 flex-1 content-start gap-7 overflow-y-auto overscroll-contain px-6 py-6">
                  {blocked && (
                    <p role="alert" className="rounded-[10px] border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
                      No hay un periodo académico abierto ni próximo. La Secretaría debe abrir uno para poder crear planes.
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-4">
                    <Field name="year" label="Año">
                      {(props) => <FixedValue value={String(year)} {...props} />}
                    </Field>
                    <Field name="periodId" label="Periodo">
                      {(props) => <FixedValue value={period?.code ?? "—"} {...props} />}
                    </Field>
                    <Field name="startDate" label="Fecha inicio" required className="max-sm:col-span-2">
                      {(props) => <Input name="startDate" type="date" {...props} />}
                    </Field>
                    <Field name="endDate" label="Fecha fin" required className="max-sm:col-span-2">
                      {(props) => <Input name="endDate" type="date" min={values.startDate || undefined} {...props} />}
                    </Field>
                  </div>

                  <div className="grid gap-x-6 gap-y-7 md:grid-cols-2">
                    <Field name="beneficiaryId" label="Estudiante" required
                      problem={hasActivePlan ? "El estudiante ya tiene un plan de condonación en ejecución o pendiente por revisión." : undefined}>
                      {(props) => fixedStudent ? (
                        <FixedValue value={fixedStudent.name} {...props} />
                      ) : (
                        <StudentCombobox key={String(restored)} id={props.id} students={options.students} value={values.beneficiaryId}
                          invalid={hasActivePlan || !!(touched.beneficiaryId && errors.beneficiaryId)} describedBy={props["aria-describedby"]}
                          onChange={(id) => { setChosenId(id); void setFieldValue("beneficiaryId", id); }}
                          onBlur={() => void setFieldTouched("beneficiaryId", true)} />
                      )}
                    </Field>
                    <Field name="modality" label="Modalidad" required>
                      {(props) => (
                        <Select name="modality" {...props}>
                          <option value="">Selecciona la modalidad</option>
                          {PLAN_MODALITIES.map((modality) => <option key={modality} value={modality}>{modality}</option>)}
                        </Select>
                      )}
                    </Field>
                    <Field name="catalogItemId" label="Actividad" required>
                      {(props) => <ActivitySelect name="catalogItemId" extraName="extraActivity" catalog={options.catalog} {...props} />}
                    </Field>
                    <Field name="durationHours" label="Duración (horas)" required
                      hint={values.moreActivities.length > 0 ? `Actividad principal: ${mainHours} h · adicionales: ${extraHours} h.` : undefined}>
                      {(props) => <WholeNumberInput name="durationHours" maxLength={4} placeholder={`Mín. ${MIN_HOURS}`} {...props} />}
                    </Field>
                    {isOther(values.catalogItemId) && (
                      <Field name="extraActivity" label="¿Cuál actividad?" required className="md:col-span-2">
                        {(props) => <Input name="extraActivity" maxLength={MAX_EXTRA_ACTIVITY} {...props} />}
                      </Field>
                    )}
                  </div>

                  <FieldArray name="moreActivities">{({ push, remove }) => (
                    <section aria-labelledby="plan-more-title" className="grid gap-4 rounded-[16px] border border-line p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 id="plan-more-title" className="text-[15px] font-semibold text-ink">Actividades adicionales</h3>
                          <p className="text-[13px] text-muted">Sus horas se descuentan de la duración total.</p>
                        </div>
                        <Button variant="secondary" disabled={values.moreActivities.length >= MAX_MORE_ACTIVITIES}
                          onClick={() => push({ ...emptyActivity })}>
                          <Plus size={16} aria-hidden />Agregar actividad
                        </Button>
                      </div>
                      {values.moreActivities.map((activity, index) => {
                        const base = `moreActivities.${index}`;
                        const other = isOther(activity.catalogItemId);
                        return (
                          <div key={index} className="grid items-start gap-3 border-t border-line pt-4 md:grid-cols-[minmax(0,1fr)_7rem_auto]">
                            <Field name={`${base}.catalogItemId`} label={`Actividad ${index + 2}`} required>
                              {(props) => <ActivitySelect name={`${base}.catalogItemId`} extraName={`${base}.extraActivity`} catalog={options.catalog} {...props} />}
                            </Field>
                            <Field name={`${base}.hours`} label="Horas" required>
                              {(props) => <WholeNumberInput name={`${base}.hours`} maxLength={4} {...props} />}
                            </Field>
                            <Button variant="ghost" className="text-danger md:mt-7" aria-label={`Quitar actividad ${index + 2}`} onClick={() => remove(index)}>
                              <Trash2 size={16} aria-hidden />
                            </Button>
                            {other && (
                              <Field name={`${base}.extraActivity`} label="¿Cuál actividad?" required className="md:col-span-3">
                                {(props) => <Input name={`${base}.extraActivity`} maxLength={MAX_EXTRA_ACTIVITY} {...props} />}
                              </Field>
                            )}
                          </div>
                        );
                      })}
                    </section>
                  )}</FieldArray>

                  <Field name="observations" label="Observaciones">
                    {(props) => <TextArea name="observations" {...props} />}
                  </Field>
                </div>

                <div className="modal-footer shrink-0">
                  <Button variant="secondary" disabled={isSubmitting} onClick={() => { forgetDraft(memoryKey); onClose(); }}>Cancelar</Button>
                  <Button type="submit" disabled={isSubmitting || blocked || checking || hasActivePlan}>{isSubmitting ? "Guardando…" : "Guardar"}</Button>
                </div>
              </Form>
            );
          }}
        </Formik>
      )}
    </Modal>
  );
}
