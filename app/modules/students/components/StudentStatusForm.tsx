import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Form, Formik, useField } from "formik";
import { useState } from "react";
import { FormToast, toast } from "~/shared/ui/BecasToast";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button } from "~/shared/ui/primitives";
import { isTerminalStatus, STUDENT_STATUS_BADGES, STUDENT_STATUS_TRANSITIONS } from "../constants/status";
import { statusChangeSchema } from "../schemas/beneficiarySchema";
import { studentService } from "../services/studentService";
import type { Student, StudentStatus, StudentStatusPayload } from "../types/student.types";
import { errorText } from "../utils/errors";
import { formatCalendarDate, todayInBogota } from "../utils/format";
import { FormField } from "./FormField";

const REASON_MAX = 500;

function ReasonField() {
  const [field, meta] = useField<string>("reason");
  const invalid = Boolean(meta.touched && meta.error);
  return (
    <div>
      <label htmlFor="reason" className="field-label">Motivo</label>
      <textarea {...field} id="reason" rows={3} maxLength={REASON_MAX} className="input resize-y"
        placeholder="Explica por qué cambia el estado"
        aria-invalid={invalid} aria-describedby={invalid ? "reason-error" : "reason-hint"} />
      {invalid
        ? <p id="reason-error" className="field-error">{meta.error}</p>
        : <p id="reason-hint" className="field-hint tnum">Queda en el historial del estudiante · {field.value.length}/{REASON_MAX}</p>}
    </div>
  );
}

/**
 * Status change limited to the allowed transitions (functional design 5.1), with a required
 * reason and effective date. Terminal statuses ask for confirmation before the request.
 */
export function StudentStatusForm({ student, onSaved, onCancel, onBusyChange }: {
  student: Student;
  onSaved: (student: Student) => void;
  onCancel: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const submitOnce = useSingleSubmission();
  const allowed = STUDENT_STATUS_TRANSITIONS[student.status];
  const [pending, setPending] = useState<StudentStatusPayload | null>(null);

  async function send(payload: StudentStatusPayload) {
    onBusyChange(true);
    try {
      const updated = await studentService.updateStatus(student.id, payload);
      toast.success(`Estado actualizado a «${STUDENT_STATUS_BADGES[payload.status].label}»`);
      onSaved(updated);
    } finally {
      onBusyChange(false);
    }
  }

  return (
    <Formik<{ status: StudentStatus | ""; effectiveDate: string; reason: string }>
      initialValues={{ status: allowed.length === 1 ? allowed[0] : "", effectiveDate: todayInBogota(), reason: "" }}
      validationSchema={statusChangeSchema}
      onSubmit={(values, helpers) => submitOnce(async () => {
        if (!values.status) return;
        const payload: StudentStatusPayload = { status: values.status, effectiveDate: values.effectiveDate, reason: values.reason.trim() };
        helpers.setStatus(undefined);
        if (isTerminalStatus(values.status)) { setPending(payload); return; }
        try { await send(payload); }
        catch (error) { helpers.setStatus(errorText(error, "No se pudo cambiar el estado.")); }
      })}
    >
      {({ values, setFieldValue, isSubmitting, status, setStatus, errors, touched }) => (
        <Form noValidate className="grid gap-4">
          <fieldset>
            <legend className="section-label">Nuevo estado</legend>
            <p className="mb-3 text-sm text-muted">Al guardar, la ficha pasará a Estudiantes para consulta. Desde la aplicación no podrás reactivar al beneficiario.</p>
            <div className="list-group">
              {allowed.map((option) => {
                const selected = values.status === option;
                return (
                  <label key={option} className="list-row cursor-pointer">
                    <input type="radio" name="status" value={option} checked={selected}
                      onChange={() => void setFieldValue("status", option)}
                      className="size-5 shrink-0 accent-[var(--accent)]" />
                    <span className="min-w-0 flex-1 text-[16px] text-ink">{STUDENT_STATUS_BADGES[option].label}</span>
                    {isTerminalStatus(option) && <span className="text-[13px] text-muted">Definitivo</span>}
                  </label>
                );
              })}
            </div>
            {touched.status && errors.status && <p className="field-error px-1">{errors.status}</p>}
          </fieldset>
          <FormField name="effectiveDate" label="Fecha efectiva" type="date" />
          <ReasonField />
          {status && <FormToast message={status} onClose={() => setStatus(undefined)} />}
          <div className="flex flex-wrap gap-2 [&>button]:flex-auto">
            <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Cambiar estado"}</Button>
          </div>

          <ConfirmationDialog
            open={pending !== null}
            onOpenChange={(open) => { if (!open) setPending(null); }}
            tone="danger"
            title={pending ? `¿Cambiar a «${STUDENT_STATUS_BADGES[pending.status].label}»?` : "Confirmar cambio"}
            description={pending
              ? `${student.fullName} pasará a este estado desde el ${formatCalendarDate(pending.effectiveDate)}. Es un estado definitivo: después no admite más cambios.`
              : undefined}
            confirmLabel="Confirmar cambio"
            onConfirm={async () => { if (pending) await send(pending); }}
          />
        </Form>
      )}
    </Formik>
  );
}
