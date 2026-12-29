import { FormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Form, Formik, useField } from "formik";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { Button } from "~/shared/ui/primitives";
import { isTerminalStatus, statusLabel, STATUS_CAUSE_LABELS } from "../constants/status";
import { statusChangeSchema } from "../schemas/beneficiarySchema";
import { studentService } from "../services/studentService";
import type { Student, StatusChange, StudentStatusPayload } from "../types/student.types";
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
export function StudentStatusForm({ allowed, student, onSaved, onCancel, onBusyChange }: {
  allowed: StatusChange[];
  student: Student;
  onSaved: (student: Student) => void;
  onCancel: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const submitOnce = useSingleSubmission();
  const memoryKey = `student-status:${student.id}`;
  const [pending, setPending] = useState<StudentStatusPayload | null>(null);

  async function send(payload: StudentStatusPayload) {
    onBusyChange(true);
    try {
      const updated = await studentService.updateStatus(student.id, payload);
      forgetDraft(memoryKey);
      toast.success(`Estado actualizado a «${statusLabel(payload.status)}»`);
      onSaved(updated);
    } finally {
      onBusyChange(false);
    }
  }

  return (
    <Formik<{ status: string; cause?: string; effectiveDate: string; reason: string }>
      initialValues={{ ...(allowed.length === 1 ? allowed[0] : { status: "" }), effectiveDate: todayInBogota(), reason: "" }}
      validationSchema={statusChangeSchema}
      onSubmit={(values, helpers) => submitOnce(async () => {
        const change = allowed.find(option => option.status === values.status && option.cause === values.cause);
        if (!change) return;
        const payload: StudentStatusPayload = { ...change, effectiveDate: values.effectiveDate, reason: values.reason.trim() };
        if (isTerminalStatus(change) || change.cause === "BENEFIT_LOSS") { setPending(payload); return; }
        try { await send(payload); }
        catch (error) { toast.error(errorText(error, "No se pudo cambiar el estado.")); }
      })}
    >
      {({ values, setValues, isSubmitting, errors, touched }) => (
        <Form noValidate className="grid gap-4">
          <FormMemory name={memoryKey} />
          <fieldset>
            <legend className="section-label">Nuevo estado</legend>
            <p className="mb-3 text-sm text-muted">{student.status === "WITHDRAWN" ? "Al revertir la pérdida, el estudiante quedará suspendido." : "Selecciona el estado y la causa del cambio."}</p>
            <div className="list-group">
              {allowed.map((option, index) => {
                const selected = values.status === option.status && values.cause === option.cause;
                const key = option.cause ?? option.status;
                const first = allowed[index - 1]?.status !== option.status;
                return (
                  <div key={key}>
                    {first && option.cause && <p className="px-4 pt-3 font-semibold text-ink">{statusLabel(option.status)}</p>}
                    <label className="list-row cursor-pointer">
                      <input type="radio" name="status" value={key} checked={selected}
                        onChange={() => void setValues({ ...values, status: option.status, cause: option.cause })}
                        className="size-5 shrink-0 accent-[var(--accent)]" />
                      <span className="min-w-0 flex-1 text-[16px] text-ink">{option.cause ? STATUS_CAUSE_LABELS[option.cause] : statusLabel(option.status)}</span>
                      {isTerminalStatus(option) && <span className="text-[13px] text-muted">Definitivo</span>}
                    </label>
                  </div>
                );
              })}
            </div>
            {touched.status && errors.status && <p className="field-error px-1">{errors.status}</p>}
          </fieldset>
          <FormField name="effectiveDate" label="Fecha efectiva" type="date" />
          <ReasonField />
          <div className="flex flex-col-reverse gap-2 pb-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => { forgetDraft(memoryKey); onCancel(); }} disabled={isSubmitting}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Cambiar estado"}</Button>
          </div>

          <ConfirmationDialog
            open={pending !== null}
            onOpenChange={(open) => { if (!open) setPending(null); }}
            tone="danger"
            title={pending ? `¿Cambiar a «${statusLabel(pending.status)}»?` : "Confirmar cambio"}
            description={pending
              ? `Se registrará el cambio de ${student.fullName} por ${pending.cause ? STATUS_CAUSE_LABELS[pending.cause].toLowerCase() : "reactivación"} desde el ${formatCalendarDate(pending.effectiveDate)}. ${isTerminalStatus(pending) ? "Este cambio es definitivo." : "Solo la Secretaría o un administrador podrá revertir la pérdida."}`
              : undefined}
            confirmLabel="Confirmar cambio"
            onConfirm={async () => { if (pending) await send(pending); }}
          />
        </Form>
      )}
    </Formik>
  );
}
