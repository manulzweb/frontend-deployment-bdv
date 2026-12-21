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
import { planService, type CatalogItem, type CondonationPlanDetail, type CreatePlanPayload } from "../services/planService";
import { periodCode } from "../utils/search";
import { StudentCombobox } from "./StudentCombobox";

const MAX_LONG_TEXT = 5000;
/**
 * The backend still requires `objectives` (`min(1)`); optional observations left empty are sent as
 * this text, and a correction shows it as an empty field again.
 */
export const NO_OBSERVATIONS = "Sin observaciones.";
const MAX_EXTRA_ACTIVITY = 1000;
/** A plan commits to at least 16 hours; the backend caps one activity at 2000. */
const MIN_HOURS = 16;
const MAX_HOURS = 2000;
/** The backend accepts up to 20 activities: the main one and 19 more. */
const MAX_MORE_ACTIVITIES = 19;
/** Students who left the program cannot start a plan. */
const CLOSED_STATUSES = new Set<Student["status"]>(["WITHDRAWN", "BENEFIT_LOST", "CONDONED"]);

interface MoreActivity { catalogItemId: string; hours: string; extraActivity: string }
interface PlanFormValues {
  beneficiaryId: string;
  year: string;
  modality: string;
  catalogItemId: string;
  period: string;
  extraActivity: string;
  startDate: string;
  endDate: string;
  durationHours: string;
  moreActivities: MoreActivity[];
  observations: string;
}

/** The student who signs in creates the plan for themselves; the operator picks one. */
export interface OwnStudent { id: string; name: string }

/** The plan to correct and the name of its beneficiary, who never changes. */
export interface EditedPlan { plan: CondonationPlanDetail; studentName: string }

interface Options { periods: AcademicPeriod[]; students: Student[]; catalog: CatalogItem[] }

const emptyActivity: MoreActivity = { catalogItemId: "", hours: "", extraActivity: "" };

/** The form filled with a saved plan: the first activity is the main one, the rest are additional. */
function valuesOf({ plan }: EditedPlan, periods: AcademicPeriod[]): PlanFormValues {
  const year = String(plan.year);
  const code = periods.find((period) => period.id === plan.periodId)?.code.trim() ?? "";
  const [main, ...more] = plan.activities;
  return {
    beneficiaryId: plan.beneficiaryId,
    year,
    modality: plan.modality,
    catalogItemId: main?.catalogItemId ?? "",
    period: code.startsWith(`${year}-`) ? code.slice(year.length + 1) : "",
    extraActivity: main?.description ?? "",
    startDate: plan.startDate.slice(0, 10),
    endDate: plan.endDate.slice(0, 10),
    durationHours: String(plan.activities.reduce((sum, activity) => sum + activity.committedHours, 0)),
    moreActivities: more.map((activity) => ({
      catalogItemId: activity.catalogItemId, hours: String(activity.committedHours), extraActivity: activity.description ?? "",
    })),
    observations: plan.objectives.trim() === NO_OBSERVATIONS ? "" : plan.objectives,
  };
}
const wholeHours = (value: string) => (/^\d+$/.test(value) ? Number(value) : 0);
const moreHours = (activities: MoreActivity[]) => activities.reduce((sum, a) => sum + wholeHours(a.hours), 0);

/** "Semestre" is the period: the year and the semester form its code ("2026" + "1" → "2026-1"). */
const periodOf = (periods: AcademicPeriod[], year: string, period: string) =>
  period ? periods.find((candidate) => candidate.code.trim() === periodCode(year, period)) : undefined;

function buildSchema({ periods, catalog }: Options) {
  const isOther = (id: string) => catalog.some((item) => item.id === id && item.isOther);
  const otherNeedsText = Yup.string().trim().max(MAX_EXTRA_ACTIVITY, `Máximo ${MAX_EXTRA_ACTIVITY} caracteres.`)
    .test("other", "Describe la actividad.", function (v) { return !isOther(this.parent.catalogItemId) || !!v?.trim(); });
  return Yup.object({
    beneficiaryId: Yup.string().required("Selecciona el estudiante de la lista."),
    modality: Yup.string().required("Selecciona la modalidad."),
    catalogItemId: Yup.string().required("Selecciona la actividad."),
    period: Yup.string().required("Indica el semestre.")
      .matches(/^[1-9]\d*$/, "Escribe un número entero mayor que cero.")
      .test("period", "", function (v) {
        if (!v || periodOf(periods, this.parent.year, v)) return true;
        return this.createError({ message: `No hay un periodo ${periodCode(this.parent.year, v)} registrado.` });
      }),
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
 * keeps the rest. "Semestre" is sent as the period id; "Observaciones" are the plan objectives.
 */
function toPayload(values: PlanFormValues, periods: AcademicPeriod[]): CreatePlanPayload {
  const total = Number(values.durationHours);
  const activity = (catalogItemId: string, committedHours: number, extra: string) =>
    ({ catalogItemId, committedHours, ...(extra.trim() && { description: extra.trim() }) });
  return {
    beneficiaryId: values.beneficiaryId,
    periodId: periodOf(periods, values.year, values.period)!.id,
    modality: values.modality,
    year: Number(values.year),
    objectives: values.observations.trim() || NO_OBSERVATIONS,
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
function Field({ name, label, required, hint, className = "", children }: {
  name: string; label: string; required?: boolean; hint?: string; className?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const [, meta] = useField(name);
  const error = meta.touched && typeof meta.error === "string" ? meta.error : "";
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
 * utilities, so widths and the disabled look would not apply as classes.
 */
function inputStyle(disabled: boolean | undefined, maxWidth: string | undefined): React.CSSProperties {
  return {
    ...(maxWidth && { maxWidth }),
    ...(disabled && { backgroundColor: "var(--surface-2)", color: "var(--muted)", cursor: "not-allowed", opacity: 0.6 }),
  };
}

function Input({ name, maxWidth, ...rest }: { name: string; maxWidth?: string } & Omit<React.ComponentProps<"input">, "name">) {
  const [field] = useField<string>(name);
  return <input {...field} {...rest} className="input min-w-0" style={inputStyle(rest.disabled, maxWidth)} />;
}

/** Positive whole numbers only: signs, decimals and leading zeros are dropped as they are typed. */
function WholeNumberInput({ name, maxWidth, ...rest }: { name: string; maxWidth?: string } & Omit<React.ComponentProps<"input">, "name" | "onChange">) {
  const [field, , helpers] = useField<string>(name);
  return (
    <input {...field} {...rest} inputMode="numeric" autoComplete="off" className="input min-w-0" style={inputStyle(rest.disabled, maxWidth)}
      onChange={(event) => void helpers.setValue(event.target.value.replace(/\D/g, "").replace(/^0+/, ""))} />
  );
}

function Select({ name, children, ...rest }: { name: string; children: ReactNode } & Omit<React.ComponentProps<"select">, "name">) {
  const [field] = useField<string>(name);
  return <select {...field} {...rest} className="input min-w-0">{children}</select>;
}

/** Catalog picker; leaving "Otra" clears and locks its "actividad extra" field. */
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

const OTHER_HINT = 'Se habilita al elegir "Otra": escribe cuál es la actividad.';

/**
 * "Nuevo plan de condonación": creates a DRAFT plan for a beneficiary (operator) or for oneself
 * (student). With `editing` it corrects a DRAFT or REJECTED plan instead ("Corregir plan").
 */
export function NewPlanModal({ iesId, ownStudent, editing, onClose, onSaved }: {
  iesId: string; ownStudent?: OwnStudent; editing?: EditedPlan; onClose: () => void; onSaved: (plan?: CondonationPlanDetail) => void;
}) {
  const submitOnce = useSingleSubmission();
  const [options, setOptions] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  // The beneficiary is fixed for a student and for a correction: no list to choose from.
  const fixedStudent = editing ? { id: editing.plan.beneficiaryId, name: editing.studentName } : ownStudent;
  const ownId = fixedStudent?.id;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      periodService.getAll(),
      // A student cannot list beneficiaries, and only needs themselves.
      ownId ? Promise.resolve([]) : studentService.listAll({ iesId: iesId || undefined }, controller.signal),
      planService.catalog(controller.signal),
    ]).then(
      ([periods, students, catalog]) => {
        if (controller.signal.aborted) return;
        setOptions({
          periods,
          students: students.filter((s) => !CLOSED_STATUSES.has(s.status)).sort((a, b) => a.fullName.localeCompare(b.fullName, "es")),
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
  const initialValues: PlanFormValues = editing && options ? valuesOf(editing, options.periods) : {
    beneficiaryId: ownStudent?.id ?? "", year: String(new Date().getFullYear()), modality: "", catalogItemId: "", period: "",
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
              const { beneficiaryId, ...content } = toPayload(values, options.periods);
              if (editing) {
                const updated = await planService.update(editing.plan.id, content);
                toast.success("Plan de condonación corregido");
                onSaved(updated);
              } else {
                await planService.create({ beneficiaryId, ...content });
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
            const selectedPeriod = periodOf(options.periods, values.year, values.period);
            const extraHours = moreHours(values.moreActivities);
            const mainHours = Math.max(wholeHours(values.durationHours) - extraHours, 0);
            return (
              <Form noValidate className="flex min-h-0 flex-1 flex-col">
                {/* Only the fields scroll: the title bar and the footer stay in place. */}
                <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-6 pt-5 pb-6">
                  {/* The order of the approved sketch. Each column stacks on its own, so a long
                      description or an error on one side leaves no gap on the other. */}
                  <div className="grid gap-x-8 gap-y-5 md:grid-cols-[minmax(0,1fr)_17rem]">
                    <div className="grid content-start gap-5">
                      <Field name="beneficiaryId" label="Estudiante" required
                        hint={editing ? "El estudiante de un plan no cambia." : ownStudent ? "El plan queda a tu nombre." : "Escribe parte del nombre o del documento y elige al estudiante de la lista."}>
                        {(props) => fixedStudent ? (
                          <input id={props.id} aria-describedby={props["aria-describedby"]} value={fixedStudent.name} disabled readOnly
                            className="input min-w-0" style={inputStyle(true, undefined)} />
                        ) : (
                          <StudentCombobox id={props.id} students={options.students} value={values.beneficiaryId}
                            invalid={!!(touched.beneficiaryId && errors.beneficiaryId)} describedBy={props["aria-describedby"]}
                            onChange={(id) => void setFieldValue("beneficiaryId", id)}
                            onBlur={() => void setFieldTouched("beneficiaryId", true)} />
                        )}
                      </Field>
                      <Field name="modality" label="Modalidad" required hint="Línea del programa en la que se enmarca el plan.">
                        {(props) => (
                          <Select name="modality" {...props}>
                            <option value="">Selecciona la modalidad</option>
                            {PLAN_MODALITIES.map((modality) => <option key={modality} value={modality}>{modality}</option>)}
                          </Select>
                        )}
                      </Field>
                      <Field name="catalogItemId" label="Descripción de actividades" required>
                        {(props) => <ActivitySelect name="catalogItemId" extraName="extraActivity" catalog={options.catalog} {...props} />}
                      </Field>
                      <Field name="extraActivity" label="Actividad extra o adicional" required={isOther(values.catalogItemId)} hint={OTHER_HINT}>
                        {(props) => <Input name="extraActivity" disabled={!isOther(values.catalogItemId)} maxLength={MAX_EXTRA_ACTIVITY} {...props} />}
                      </Field>
                      <Field name="durationHours" label="Duración (horas)" required
                        hint={values.moreActivities.length === 0
                          ? `Total de horas del plan; mínimo ${MIN_HOURS}.`
                          : `Total de horas del plan; mínimo ${MIN_HOURS}. Actividad principal: ${mainHours} h · adicionales: ${extraHours} h.`}>
                        {(props) => <WholeNumberInput name="durationHours" maxLength={4} placeholder={`Mín. ${MIN_HOURS}`} maxWidth="12rem" {...props} />}
                      </Field>
                    </div>

                    <div className="grid content-start gap-5">
                      <Field name="year" label="Año" hint={editing ? "Año del plan." : "Año en curso."}>
                        {(props) => <Input name="year" disabled maxWidth="8rem" {...props} />}
                      </Field>
                      <Field name="period" label="Semestre" required
                        hint={selectedPeriod ? `Periodo ${selectedPeriod.code}.` : `Con el año forma el periodo, por ejemplo ${periodCode(values.year, 1)}.`}>
                        {(props) => <WholeNumberInput name="period" maxLength={2} maxWidth="8rem" {...props} />}
                      </Field>
                      <Field name="startDate" label="Fecha de inicio" required hint="Día en que empiezan las actividades.">
                        {(props) => <Input name="startDate" type="date" {...props} />}
                      </Field>
                      <Field name="endDate" label="Fecha de fin" required hint="Día en que terminan las actividades.">
                        {(props) => <Input name="endDate" type="date" min={values.startDate || undefined} {...props} />}
                      </Field>
                    </div>
                  </div>

                  <FieldArray name="moreActivities">{({ push, remove }) => (
                    <section aria-labelledby="plan-more-title" className="grid gap-4 rounded-[16px] border border-line p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 id="plan-more-title" className="text-[15px] font-semibold text-ink">Actividades adicionales</h3>
                          <p className="text-[13px] text-muted">Opcional. Sus horas se descuentan de la duración total del plan.</p>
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
                          <div key={index} className="grid items-start gap-3 border-t border-line pt-4 md:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1fr)_auto]">
                            <Field name={`${base}.catalogItemId`} label={`Actividad ${index + 2}`} required>
                              {(props) => <ActivitySelect name={`${base}.catalogItemId`} extraName={`${base}.extraActivity`} catalog={options.catalog} {...props} />}
                            </Field>
                            <Field name={`${base}.hours`} label="Horas" required>
                              {(props) => <WholeNumberInput name={`${base}.hours`} maxLength={4} {...props} />}
                            </Field>
                            <Field name={`${base}.extraActivity`} label="Actividad extra o adicional" required={other} hint={other ? undefined : OTHER_HINT}>
                              {(props) => <Input name={`${base}.extraActivity`} disabled={!other} maxLength={MAX_EXTRA_ACTIVITY} {...props} />}
                            </Field>
                            <Button variant="ghost" className="text-danger md:mt-7" aria-label={`Quitar actividad ${index + 2}`} onClick={() => remove(index)}>
                              <Trash2 size={16} aria-hidden />
                            </Button>
                          </div>
                        );
                      })}
                    </section>
                  )}</FieldArray>

                  <Field name="observations" label="Observaciones"
                    hint="Opcional. Describe brevemente qué busca el plan y cómo aportan las actividades a la modalidad elegida.">
                    {(props) => <TextArea name="observations" {...props} />}
                  </Field>
                </div>

                <div className="modal-footer shrink-0">
                  <Button variant="secondary" disabled={isSubmitting} onClick={onClose}>Cancelar</Button>
                  <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Guardar"}</Button>
                </div>
              </Form>
            );
          }}
        </Formik>
      )}
    </Modal>
  );
}
