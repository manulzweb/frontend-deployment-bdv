import { useState } from "react";
import { FieldArray, Form, Formik, useField } from "formik";
import { Plus } from "lucide-react";
import { toast } from "~/shared/ui/BecasToast";
import { ApiError, sanitizeApiMessage } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { Button, FormSection } from "~/shared/ui/primitives";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { periodValidationSchema } from "../schemas/periodSchema";
import { periodService } from "../services/periodService";
import type { AcademicPeriod, DateWindow, DateWindowFormValues, PeriodFormValues } from "../types/period.types";
import { toDateInputValue as day } from "../utils/date";
import { periodError } from "./PeriodData";

function Input({ name, label, limit }: { name: string; label: string; limit?: number }) {
  const [field, meta] = useField<string>(name);
  const error = meta.touched && meta.error;
  return <label className="grid min-w-0 content-start gap-1">
    <span className="field-label">{label}</span>
    <input {...field} type={limit ? "text" : "date"} maxLength={limit} className="input min-w-0" aria-invalid={!!error} />
    {error && <span role="alert" className="field-error">{error}</span>}
  </label>;
}

function windows(values: DateWindow[] = []) {
  return values.map(original => ({
    original, name: sanitizeApiMessage(original.name ?? ""), cutoffOrder: original.cutoffOrder,
    startDate: day(original.startDate), endDate: day(original.endDate),
  }));
}

function preserve(value: string, original?: string) {
  return original && day(original) === value ? original : value;
}

function serialize(w: DateWindowFormValues) {
  const name = w.name === sanitizeApiMessage(w.original?.name ?? "") ? w.original?.name : w.name.trim();
  return {
    ...(name && { name }),
    ...(w.cutoffOrder && { cutoffOrder: w.cutoffOrder }),
    startDate: preserve(w.startDate, w.original?.startDate),
    endDate: preserve(w.endDate, w.original?.endDate),
  };
}

function Windows({ name, items }: {
  name: "gradeCutoffWindows" | "selfReportWindows"; items: DateWindowFormValues[];
}) {
  const grades = name === "gradeCutoffWindows";
  const title = grades ? "Cortes" : "Autorreportes";
  return <div className="[&_fieldset]:min-w-0 [&_button]:whitespace-normal"><FormSection title={title} description="Cada ventana debe quedar dentro del periodo.">
    <FieldArray name={name}>{({ push, remove }) => <>
      {items.map((item, i) => {
        const prefix = `${name}.${i}`;
        const label = grades ? `Corte ${item.cutoffOrder ?? i + 1}` : `Autorreporte ${i + 1}`;
        return <fieldset key={i} className="grid min-w-0 gap-3 border-t border-line py-3">
          <div className="flex flex-wrap items-center justify-between">
            <strong>{label}</strong>
            <Button variant="ghost" className="text-danger" aria-label={`Quitar ${label}`} onClick={() => remove(i)}>Quitar</Button>
          </div>
          <Input name={prefix + ".name"} label="Nombre (opcional)" limit={150} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input name={prefix + ".startDate"} label="Inicio" />
            <Input name={prefix + ".endDate"} label="Fin" />
          </div>
        </fieldset>;
      })}
      <Button variant="secondary" onClick={() => push({ name: "", startDate: "", endDate: "",
        ...(grades && { cutoffOrder: Math.max(0, ...items.map((w, i) => w.cutoffOrder ?? i + 1)) + 1 }),
      })}><Plus size={16} aria-hidden />{grades ? "Agregar corte" : "Agregar autorreporte"}</Button>
    </>}</FieldArray>
  </FormSection></div>;
}

export function PeriodFormModal({ period, cancel, saved }: {
  period?: AcademicPeriod; cancel: () => void; saved: (period: AcademicPeriod) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const closed = period?.status === "CLOSED";
  const initialValues: PeriodFormValues = {
    code: period?.code ?? "", reason: "", startDate: day(period?.startDate),
    endDate: day(period?.endDate), gradeDeadline: day(period?.gradeDeadline),
    gradeCutoffWindows: windows(period?.gradeCutoffWindows), selfReportWindows: windows(period?.selfReportWindows),
  };

  return <Formik initialValues={initialValues} validationSchema={closed ? periodValidationSchema.pick(["code", "reason"]) : periodValidationSchema}
    onSubmit={(_, helpers) => { setConfirm(true); helpers.setSubmitting(false); }}>
    {({ values, dirty, setFieldError, isSubmitting }) => {
      async function save() {
        const payload = {
          code: values.code.trim(),
          startDate: preserve(values.startDate, period?.startDate),
          endDate: preserve(values.endDate, period?.endDate),
          gradeDeadline: preserve(values.gradeDeadline, period?.gradeDeadline),
          gradeCutoffWindows: values.gradeCutoffWindows.map(serialize),
          selfReportWindows: values.selfReportWindows.map(serialize),
        };
        setBusy(true);
        try {
          const result = period ? await periodService.update(period.id, {
            ...(closed ? { code: payload.code } : payload),
            ...(values.reason.trim() && { reason: values.reason.trim() }),
          }) : await periodService.create(payload);
          toast.success(period ? "Periodo actualizado" : "Periodo creado");
          saved(result);
        } catch (error) {
          if (error instanceof ApiError && error.status === 409 && (!period || payload.code !== period.code)) {
            setFieldError("code", "Revisa si el código ya está registrado.");
            setConfirm(false);
            return;
          }
          throw new Error(periodError(error));
        } finally { setBusy(false); }
      }
      return <>
        <Modal isOpen closeDisabled={busy || confirm} onClose={cancel} size="2xl"
          title={period ? "Editar periodo" : "Nuevo periodo"}
          description={closed ? "Solo puedes cambiar el código mientras el periodo esté cerrado." : "Calendario en hora de Bogotá"}>
          <Form noValidate className="grid gap-5">
            <Input name="code" label="Código del periodo" limit={30} />
            {!closed && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input name="startDate" label="Fecha de inicio" />
              <Input name="endDate" label="Fecha de fin" />
            </div>
            <Input name="gradeDeadline" label="Plazo para registrar notas" />
            <Windows name="gradeCutoffWindows" items={values.gradeCutoffWindows} />
            <Windows name="selfReportWindows" items={values.selfReportWindows} />
            </>}
            {period && <Input name="reason" label="Motivo del cambio (opcional)" limit={500} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={cancel}>Cancelar</Button>
              <Button type="submit" disabled={busy || isSubmitting || !dirty || (closed && values.code.trim() === period?.code)}>{period ? "Guardar cambios" : "Crear periodo"}</Button>
            </div>
          </Form>
        </Modal>
        {confirm && <ConfirmationDialog open onOpenChange={setConfirm} onConfirm={save}
          title={period ? "Guardar cambios" : "Crear periodo"} confirmLabel="Confirmar"
          description={<span className="break-all">{values.code.trim()} · {closed ? "Se actualizará el código." : period ? "Se actualizará el calendario." : "Quedará programado hasta su apertura."}</span>} />}
      </>;
    }}
  </Formik>;
}
