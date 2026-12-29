import { useFormMemory } from "~/shared/components/FormMemory";
import { useState } from "react";
import { useFormik } from "formik";
import { TriangleAlert } from "lucide-react";
import * as Yup from "yup";
import { toast } from "sonner";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { periodService as api } from "../services/periodService";
import { createExtendDeadlineSchema } from "../schemas/periodSchema";
import type { AcademicPeriod } from "../types/period.types";
import { formatDisplayDate, toDateInputValue as day } from "../utils/date";
import type { IesRow } from "../utils/iesRows";
import { periodError } from "./PeriodData";

const labels = {
  open: ["Abrir periodo", "Periodo abierto", "Se habilitará el registro de notas según los plazos vigentes."],
  close: ["Cerrar periodo", "Periodo cerrado", "Se cerrará el registro de notas para todas las instituciones."],
  reopen: ["Reabrir periodo", "Periodo reabierto", "Define el nuevo plazo para registrar notas."],
  extend: ["Ampliar plazo", "Plazo ampliado", "La ampliación solo aplica a esta institución."],
  request: ["Solicitar cierre", "Solicitud enviada", "La institución seguirá abierta hasta que se apruebe la solicitud."],
  approve: ["Aprobar cierre", "Cierre aprobado", "Se cerrará el registro de notas para esta institución."],
  reject: ["Rechazar solicitud", "Solicitud rechazada", "La institución podrá solicitar el cierre nuevamente."],
};

/** Closing an institution is final: the backend has no way back, and reopening the period does not reopen it. */
const finalNotices: Partial<Record<keyof typeof labels, { title: string; text: string }>> = {
  approve: {
    title: "Esta acción no se puede deshacer",
    text: "La institución no podrá volver a registrar ni corregir notas en este periodo, aunque el periodo se reabra.",
  },
  request: {
    title: "La aprobación será definitiva",
    text: "Cuando la Secretaría apruebe el cierre, tu institución no podrá volver a registrar ni corregir notas en este periodo. Revisa que todo esté completo.",
  },
};

export type Action = { type: "open" | "close" | "reopen" } |
  { type: "extend" | "request" | "approve" | "reject"; row: IesRow };

export function PeriodAction({ period, action, cancel, saved }: {
  period: AcademicPeriod; action: Action; cancel: () => void; saved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const { type } = action;
  const row = "row" in action ? action.row : null;
  const deadline = [day(period.gradeDeadline), day(row?.config?.extendedDeadline)].sort()[1];
  const required = type === "reopen" || type === "extend" || type === "reject";
  const [label, success, description] = labels[type];
  const notice = finalNotices[type];
  const reason = Yup.string().trim().max(500, "Máximo 500 caracteres");
  const schema = type === "extend" ? createExtendDeadlineSchema(deadline) : Yup.object({
    reason: required ? reason.required("Escribe el motivo.") : reason,
    ...(type === "reopen" && {
      newDeadline: Yup.string().required("Indica el nuevo plazo.")
        .test("future", "El plazo debe ser posterior al fin del periodo y no estar en el pasado.",
          function (v) { return !v || (v >= day(new Date().toISOString()) && v > this.parent.endDate); }),
      endDate: Yup.string().required("Indica la fecha de fin.")
        .test("range", "El fin debe ser posterior al inicio y cubrir todas las ventanas.", function (v) {
          return !v || (v > day(period.startDate) &&
            period.selfReportWindows.every(w => v >= day(w.endDate)));
        }),
    }),
  });
  const form = useFormik<{ iesId: string; reason: string; newDeadline: string; endDate: string }>({
    initialValues: { iesId: row?.iesId ?? "", reason: "", newDeadline: "", endDate: day(period.endDate) },
    validationSchema: schema,
    onSubmit: submitAction,
  });
  const memoryKey = `period-action:${period.id}:${row?.iesId ?? ""}:${type}`;
  useFormMemory(memoryKey, form);
  const field = (name: "newDeadline" | "endDate" | "reason", title: string) => {
    const error = form.touched[name] && form.errors[name];
    const props = { ...form.getFieldProps(name), className: "input min-w-0", disabled: busy, "aria-invalid": !!error };
    return <label className="grid min-w-0 gap-1">
      <span className="field-label mb-0">{title}</span>
      {name === "reason" ? <textarea {...props} rows={3} maxLength={500} /> : <input {...props} type="date" />}
      {error && <span role="alert" className="field-error">{error}</span>}
    </label>;
  };

  async function confirm() {
    await form.setTouched({ newDeadline: true, endDate: true, reason: true }, false);
    if (Object.keys(await form.validateForm()).length) throw new Error("Revisa los campos indicados.");
    await form.submitForm();
  }

  async function submitAction({ newDeadline, endDate, reason }: {
    newDeadline: string; endDate: string; reason: string;
  }) {
    const message = reason.trim();
    const id = period.id;
    setBusy(true);
    try {
      switch (action.type) {
        case "open": await api.open(id); break;
        case "close": await api.close(id, message); break;
        case "reopen": await api.reopen(id, { reason: message, gradeDeadline: newDeadline,
          ...(endDate !== day(period.endDate) && { endDate }) }); break;
        case "extend": await api.extendDeadline(id, action.row.iesId, { newDeadline, reason: message }); break;
        case "request": await api.requestClosure(id, action.row.iesId, message); break;
        case "approve": await api.closeForIes(id, action.row.iesId, message); break;
        case "reject": await api.rejectClosure(id, action.row.iesId, message); break;
      }
    } catch (error) {
      throw new Error(periodError(error));
    } finally {
      setBusy(false);
    }
    toast.success(success);
    saved();
  }

  return <ConfirmationDialog open memoryKey={memoryKey} onOpenChange={open => { if (!open) cancel(); }}
    title={label} confirmLabel={label} onConfirm={confirm}
    size={type === "reopen" || notice ? "md" : "sm"}
    tone={type === "close" || type === "approve" || type === "reject" ? "danger" : "primary"}
    description={<span className="break-words">{period.code}{row && ` · ${row.name}`}. {description}</span>}>
    <div className="grid gap-3">
      {notice && <div role="note" className="flex gap-3 rounded-[12px] border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-ink">
        <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0 text-warning" />
        <div>
          <p className="font-semibold">{notice.title}</p>
          <p className="mt-1">{notice.text}</p>
        </div>
      </div>}
      {(type === "extend" || type === "reopen") && <>
        <p className="field-hint">Plazo anterior · {formatDisplayDate(deadline)} (Bogotá)</p>
        {field("newDeadline", "Nuevo plazo de notas")}
      </>}
      {type === "reopen" && field("endDate", "Fin del periodo")}
      {type !== "open" && field("reason", required ? "Motivo" : "Motivo (opcional)")}
    </div>
  </ConfirmationDialog>;
}
