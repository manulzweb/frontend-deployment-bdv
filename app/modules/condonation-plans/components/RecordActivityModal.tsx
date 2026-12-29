import { FormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useMemo, useState, type ReactNode } from "react";
import { Form, Formik, useField } from "formik";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import * as Yup from "yup";
import { todayInBogota } from "~/modules/students/utils/format";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Button } from "~/shared/ui/primitives";
import { planService, type CondonationPlanDetail, type PlanExecution } from "../services/planService";

/** Limits of `recordExecutionSchema` in the backend. */
const MAX_HOURS = 2000;
const MAX_DESCRIPTION = 2000;
/**
 * The backend still requires a description (`min(1)`); an optional one left empty is sent as this
 * text until the backend accepts it empty.
 */
export const NO_DESCRIPTION = "No se presentó una descripción de la actividad.";

export interface ActivityFormValues {
  planActivityId: string;
  executedOn: string;
  hours: string;
  description: string;
}

/** "4,5" or "4.5" as a number; `NaN` when it is not a number. */
export const parseHours = (value: string) => (/^\d+([.,]\d+)?$/.test(value.trim()) ? Number(value.trim().replace(",", ".")) : Number.NaN);

const hoursText = (value: number) => `${value.toLocaleString("es-CO", { maximumFractionDigits: 2 })} h`;

/**
 * Hours the plan would have over the approved ones with `hours` more; 0 when it does not pass
 * them. A plan without approved hours (`totalIntensityHours` 0) has nothing to exceed.
 */
export function excessHours(plan: Pick<CondonationPlanDetail, "progress">, hours: number): number {
  const { completedHours, totalIntensityHours } = plan.progress;
  if (!(totalIntensityHours > 0) || !(hours > 0)) return 0;
  return Math.max(0, Math.round((completedHours + hours - totalIntensityHours) * 100) / 100);
}

/** Going over the approved hours is the operator's call, but then the description is required. */
export const buildSchema = (plan: CondonationPlanDetail) => Yup.object({
  planActivityId: Yup.string().required("Selecciona la actividad del plan."),
  executedOn: Yup.string()
    .required("Indica la fecha en que se realizó.")
    .test("not-future", "La fecha no puede ser posterior a hoy.", (value) => !value || value <= todayInBogota()),
  hours: Yup.string()
    .required("Indica las horas realizadas.")
    .test("number", "Escribe un número, por ejemplo 4 o 4,5.", (value) => !value || !Number.isNaN(parseHours(value)))
    .test("positive", "Las horas deben ser mayores que cero.", (value) => !value || !(parseHours(value) <= 0))
    .test("max", `No puedes registrar más de ${MAX_HOURS.toLocaleString("es-CO")} horas a la vez.`, (value) => !value || !(parseHours(value) > MAX_HOURS))
    .test("decimals", "Usa como máximo dos decimales.", (value) => !value || !/[.,]\d{3,}$/.test(value.trim())),
  description: Yup.string().trim().max(MAX_DESCRIPTION, `Máximo ${MAX_DESCRIPTION} caracteres.`)
    .test("needed-over-hours", "La descripción es obligatoria cuando las horas registradas superan las aprobadas en el plan. Detalla las actividades realizadas.", function (value) {
      return !!value?.trim() || excessHours(plan, parseHours(String(this.parent.hours ?? ""))) === 0;
    }),
});

export function Field({ name, label, hint, required = true, children }: {
  name: keyof ActivityFormValues; label: string; hint?: string; required?: boolean;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const [, meta] = useField(name);
  const error = meta.touched && typeof meta.error === "string" ? meta.error : "";
  const id = `execution-${name}`;
  const note = error || hint;
  return (
    <div className="grid min-w-0 content-start">
      <label htmlFor={id} className="field-label">
        {required ? <span aria-hidden className="text-danger">* </span> : null}{label}{required ? null : " (opcional)"}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined} className={error ? "field-error" : "field-hint"}>{note}</p>}
    </div>
  );
}

export function Input({ name, ...rest }: { name: keyof ActivityFormValues } & Omit<React.ComponentProps<"input">, "name">) {
  const [field] = useField<string>(name);
  return <input {...field} {...rest} className="input min-w-0" />;
}

/**
 * "Registrar actividad" (F9 step 6): date, hours and description of something done for one of the
 * activities the plan committed to. The first one moves an approved plan to "En ejecución".
 */
export function RecordActivityModal({ plan, activityName, onClose, onRecorded, onConflict }: {
  plan: CondonationPlanDetail;
  activityName: (catalogItemId: string) => string;
  onClose: () => void;
  onRecorded: (execution: PlanExecution) => void;
  /** 409: the plan is no longer approved or in execution; the panel rereads it. */
  onConflict: () => void;
}) {
  const submitOnce = useSingleSubmission();
  const [busy, setBusy] = useState(false);
  const memoryKey = `plan-activity:${plan.id}`;
  const only = plan.activities.length === 1 ? plan.activities[0] : undefined;
  const initialValues: ActivityFormValues = { planActivityId: only?.id ?? "", executedOn: todayInBogota(), hours: "", description: "" };
  const schema = useMemo(() => buildSchema(plan), [plan]);

  return (
    <Modal isOpen onClose={onClose} closeDisabled={busy} size="2xl" blurBackdrop title="Registrar actividad"
      description={plan.status === "APPROVED" ? "Es la primera actividad del plan: al guardarla, el plan pasa a En ejecución." : "Las horas se suman al avance del plan."}>
      <Formik initialValues={initialValues} validationSchema={schema}
        onSubmit={(values, helpers) => submitOnce(async () => {
          setBusy(true);
          try {
            const execution = await planService.recordExecution(plan.id, {
              planActivityId: values.planActivityId,
              executedOn: values.executedOn,
              hours: parseHours(values.hours),
              description: values.description.trim() || NO_DESCRIPTION,
            });
            forgetDraft(memoryKey);
            toast.success("Actividad registrada");
            onRecorded(execution);
          } catch (error) {
            const message = error instanceof Error ? error.message : "No se pudo registrar la actividad.";
            if (error instanceof ApiError && error.status === 404) helpers.setFieldError("planActivityId", message);
            else toast.error(message);
            if (error instanceof ApiError && error.status === 409) onConflict();
          } finally {
            setBusy(false);
          }
        })}>
        {({ isSubmitting, values }) => {
          const excess = excessHours(plan, parseHours(values.hours));
          return (
          <Form noValidate className="grid gap-4">
            <FormMemory name={memoryKey} />
            <Field name="planActivityId" label="Actividad del plan" hint="Una de las actividades comprometidas.">
              {(props) => (
                <SelectActivity {...props} disabled={!!only}>
                  {!only && <option value="">Selecciona la actividad</option>}
                  {plan.activities.map((activity) => (
                    <option key={activity.id} value={activity.id}>
                      {activityName(activity.catalogItemId)}{activity.description ? ` · ${activity.description}` : ""}
                    </option>
                  ))}
                </SelectActivity>
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="executedOn" label="Fecha" hint="Día en que se realizó.">
                {(props) => <Input name="executedOn" type="date" max={todayInBogota()} {...props} />}
              </Field>
              <Field name="hours" label="Horas" hint="Admite decimales, por ejemplo 1,5.">
                {(props) => <Input name="hours" inputMode="decimal" autoComplete="off" {...props} />}
              </Field>
            </div>
            {excess > 0 && <ExcessNotice excess={excess} />}
            <Field name="description" label="Descripción" required={excess > 0}
              hint={excess > 0 ? "Obligatoria: explica por qué se exceden las horas aprobadas del plan." : "Qué se hizo en esta sesión."}>
              {(props) => <TextArea {...props} />}
            </Field>
            <div className="modal-footer -mx-6 -mb-6">
              <Button variant="secondary" disabled={isSubmitting} onClick={() => { forgetDraft(memoryKey); onClose(); }}>Cancelar</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Registrar"}</Button>
            </div>
          </Form>
          );
        }}
      </Formik>
    </Modal>
  );
}

/** Warning, not an error: recording more hours than approved is up to the operator. */
export function ExcessNotice({ excess }: { excess: number }) {
  return (
    <div role="status" className="flex gap-3 rounded-[12px] border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-ink">
      <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0 text-warning" />
      <p>
        <span className="font-semibold">Este registro supera en {hoursText(excess)} las horas aprobadas del plan.</span>
      </p>
    </div>
  );
}

export function SelectActivity({ children, ...rest }: { children: ReactNode } & Omit<React.ComponentProps<"select">, "name">) {
  const [field] = useField<string>("planActivityId");
  return <select {...field} {...rest} className="input min-w-0">{children}</select>;
}

export function TextArea(props: Omit<React.ComponentProps<"textarea">, "name">) {
  const [field] = useField<string>("description");
  return <textarea maxLength={MAX_DESCRIPTION} {...field} {...props} className="input min-h-28 min-w-0 resize-y py-3" />;
}
