import { FormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useState } from "react";
import { useCalendarOptions } from "../utils/useCalendarOptions";
import { useFormikContext, FieldArray, Form, Formik, useField } from "formik";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { ApiError, sanitizeApiMessage } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { Button, FormSection } from "~/shared/ui/primitives";
import { ConfirmationDialog } from "~/shared/ui/Sheet";
import { MAX_SELF_REPORT_WINDOWS, periodValidationSchema } from "../schemas/periodSchema";
import { periodService } from "../services/periodService";
import type { AcademicPeriod, DateWindow, DateWindowFormValues, PeriodFormValues } from "../types/period.types";
import { getAvailableSelfReportMonths, toDateInputValue as day } from "../utils/date";
import { periodError } from "./PeriodData";

function Input({ name, label, limit, min, max }: {
  name: string; label: string; limit?: number; min?: string; max?: string;
}) {
  const [field, meta] = useField<string>(name);
  const error = meta.touched && meta.error;
  return <label className="grid min-w-0 content-start gap-1">
    <span className="field-label mb-0">{label}</span>
    <input {...field} type={limit ? "text" : "date"} maxLength={limit} min={min} max={max} className="input min-w-0" aria-invalid={!!error} />
    {error && <span role="alert" className="field-error">{error}</span>}
  </label>;
}

function windows(values: DateWindow[] = []) {
  return values.map(original => ({
    original, modelId: original.modelId, iesId: original.iesId, name: sanitizeApiMessage(original.name ?? ""), cutoffOrder: original.cutoffOrder,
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
    ...(w.modelId && { modelId: w.modelId, iesId: w.iesId || undefined }),
    ...(w.cutoffOrder && { cutoffOrder: w.cutoffOrder }),
    startDate: preserve(w.startDate, w.original?.startDate),
    endDate: preserve(w.endDate, w.original?.endDate),
  };
}

function Windows({ name, items }: {
  name: "gradeCutoffWindows" | "selfReportWindows"; items: DateWindowFormValues[];
}) {
  const grades = name === "gradeCutoffWindows";
  const { models, institutions, failed } = useCalendarOptions(grades);
  const { values, setFieldValue, errors } = useFormikContext<PeriodFormValues>();
  const title = grades ? "Cortes" : "Autorreportes";
  const monthOptions = grades ? [] : getAvailableSelfReportMonths(values.startDate, values.endDate);
  const description = grades
    ? "Cada ventana debe quedar dentro del periodo."
    : `Máximo ${MAX_SELF_REPORT_WINDOWS} autorreportes por semestre, disponibles únicamente en marzo, junio, septiembre y diciembre (hora de Bogotá).`;
  const missingPeriodDates = !grades && (!values.startDate || !values.endDate);
  const noMonthsInPeriod = !grades && !missingPeriodDates && monthOptions.length === 0;
  const reachedMaxReports = !grades && items.length >= MAX_SELF_REPORT_WINDOWS;
  return <div className="[&_fieldset]:min-w-0 [&_button]:whitespace-normal"><FormSection title={title} description={description}>
    {grades && <>
      <p className="text-sm text-muted">Define las fechas por modelo. Para cambiar solo un corte de una universidad, agrega otro con el mismo modelo y número y selecciona la institución.</p>
      {failed && <p role="alert" className="field-error">No se pudieron cargar todos los modelos o instituciones.</p>}
      {typeof errors.gradeCutoffWindows === "string" && <p role="alert" className="field-error">{errors.gradeCutoffWindows}</p>}
    </>}
    {!grades && <>
      {missingPeriodDates && <p className="text-sm text-muted">Define primero las fechas de inicio y fin del periodo para elegir el mes de autorreporte.</p>}
      {noMonthsInPeriod && <p role="alert" className="field-error">Este periodo no incluye ninguno de los meses permitidos (marzo, junio, septiembre o diciembre).</p>}
      {typeof errors.selfReportWindows === "string" && <p role="alert" className="field-error">{errors.selfReportWindows}</p>}
    </>}
    <FieldArray name={name}>{({ push, remove }) => <>
      {items.map((item, i) => {
        const prefix = `${name}.${i}`;
        const label = grades ? `Corte ${item.cutoffOrder ?? i + 1}` : `Autorreporte ${i + 1}`;
        const selectedMonthValue = item.startDate ? item.startDate.slice(0, 7) : "";
        const selectedMonth = monthOptions.find(option => option.value === selectedMonthValue);
        const minDate = grades ? undefined : selectedMonth?.startDate ?? values.startDate ?? undefined;
        const maxDate = grades ? undefined : selectedMonth?.endDate ?? values.endDate ?? undefined;
        return <fieldset key={i} className="grid min-w-0 gap-3 border-t border-line py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{label}</strong>
            <Button variant="ghost" className="text-danger" aria-label={`Quitar ${label}`} onClick={() => remove(i)}>Quitar</Button>
          </div>
          {grades && <>
            <label className="grid gap-1">Modelo de calificación
              <select className="input" value={item.modelId ?? ""} onChange={event => {
                void setFieldValue(prefix, { ...item, modelId: event.target.value || undefined, iesId: undefined });
              }}>
                <option value="">Calendario común del semestre</option>
                {item.modelId && !models.some(m => m.id === item.modelId) && <option value={item.modelId}>Modelo guardado</option>}
                {models.map(m => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <label className="grid gap-1">N.º de corte
                <input className="input" type="number" min={1} step={1} value={item.cutoffOrder ?? i + 1}
                  onChange={event => void setFieldValue(prefix + ".cutoffOrder", Number(event.target.value))} />
              </label>
              <label className="grid min-w-0 gap-1">Institución
                <select className="input" disabled={!item.modelId} value={item.iesId ?? ""}
                  onChange={event => void setFieldValue(prefix + ".iesId", event.target.value || undefined)}>
                  <option value="">Todas las instituciones</option>
                  {item.iesId && !institutions.some(ies => ies.id === item.iesId) && <option value={item.iesId}>Institución guardada</option>}
                  {institutions.map(ies => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
                </select>
              </label>
            </div>
          </>}
          {!grades && (
            <label className="grid gap-1">
              <span className="field-label mb-0">Mes de autorreporte</span>
              <select
                className="input"
                disabled={missingPeriodDates || monthOptions.length === 0}
                value={selectedMonth ? selectedMonth.value : ""}
                onChange={event => {
                  const chosen = monthOptions.find(option => option.value === event.target.value);
                  if (!chosen) {
                    void setFieldValue(prefix, { ...item, startDate: "", endDate: "" });
                    return;
                  }
                  const previousLabel = monthOptions.find(option => option.value === selectedMonthValue)?.label;
                  const shouldAutoName = !item.name.trim() || item.name.trim() === previousLabel;
                  void setFieldValue(prefix, {
                    ...item,
                    name: shouldAutoName ? chosen.label : item.name,
                    startDate: chosen.startDate,
                    endDate: chosen.endDate,
                  });
                }}
              >
                <option value="">Selecciona un mes</option>
                {monthOptions.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          )}
          <Input name={prefix + ".name"} label={grades ? "Nombre (opcional)" : "Nombre"} limit={grades ? 150 : 50} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input name={prefix + ".startDate"} label="Inicio" min={minDate} max={maxDate} />
            <Input name={prefix + ".endDate"} label="Fin" min={minDate} max={maxDate} />
          </div>
        </fieldset>;
      })}
      <Button
        variant="secondary"
        disabled={!grades && (missingPeriodDates || monthOptions.length === 0 || reachedMaxReports)}
        onClick={() => {
          if (grades) {
            push({
              name: "",
              startDate: "",
              endDate: "",
              modelId: items.at(-1)?.modelId,
              cutoffOrder: Math.max(0, ...items.filter(w => w.modelId === items.at(-1)?.modelId).map((w, i) => w.cutoffOrder ?? i + 1)) + 1,
            });
            return;
          }
          if (items.length >= MAX_SELF_REPORT_WINDOWS) return;
          const usedMonths = new Set(items.map(w => w.startDate.slice(0, 7)).filter(Boolean));
          const nextMonth = monthOptions.find(option => !usedMonths.has(option.value));
          push({
            name: nextMonth?.label ?? "",
            startDate: nextMonth?.startDate ?? "",
            endDate: nextMonth?.endDate ?? "",
          });
        }}
      ><Plus size={16} aria-hidden />{grades ? "Agregar corte" : "Agregar autorreporte"}</Button>
      {reachedMaxReports && <p className="text-sm text-muted">Ya alcanzaste el máximo de {MAX_SELF_REPORT_WINDOWS} autorreportes para este semestre.</p>}
    </>}</FieldArray>
  </FormSection></div>;
}

export function PeriodFormModal({ period, cancel, saved }: {
  period?: AcademicPeriod; cancel: () => void; saved: (period: AcademicPeriod) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const closed = period?.status === "CLOSED";
  const memoryKey = `period:${period?.id ?? "new"}`;
  const initialValues: PeriodFormValues = {
    code: period?.code ?? "", reason: "", startDate: day(period?.startDate),
    endDate: day(period?.endDate), gradeDeadline: day(period?.gradeDeadline),
    gradeCutoffWindows: [], selfReportWindows: windows(period?.selfReportWindows),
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
          selfReportWindows: values.selfReportWindows.map(serialize),
        };
        setBusy(true);
        try {
          const result = period ? await periodService.update(period.id, {
            ...(closed ? { code: payload.code } : payload),
            ...(values.reason.trim() && { reason: values.reason.trim() }),
          }) : await periodService.create(payload);
          forgetDraft(memoryKey);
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
          description={closed ? "Solo puedes cambiar el código mientras el periodo esté cerrado." : "Calendario en hora de Bogotá"}
          footer={
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={() => { forgetDraft(memoryKey); cancel(); }} disabled={busy}>Cancelar</Button>
              <Button type="submit" form="period-form" className="w-full sm:w-auto" disabled={busy || isSubmitting || !dirty || (closed && values.code.trim() === period?.code)}>
                {period ? "Guardar cambios" : "Crear periodo"}
              </Button>
            </div>
          }>
          <Form id="period-form" noValidate className="grid gap-5">
            <FormMemory name={memoryKey} />
            <Input name="code" label="Código del periodo" limit={30} />
            {!closed && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input name="startDate" label="Fecha de inicio" />
              <Input name="endDate" label="Fecha de fin" />
            </div>
            <Input name="gradeDeadline" label="Plazo para registrar notas" />
            <p className="text-sm text-muted">Las notas de todos los cortes se registran dentro del plazo general indicado arriba.</p>
            <Windows name="selfReportWindows" items={values.selfReportWindows} />
            </>}
            {period && <Input name="reason" label="Motivo del cambio (opcional)" limit={500} />}
          </Form>
        </Modal>
        {confirm && <ConfirmationDialog open onOpenChange={setConfirm} onConfirm={save}
          title={period ? "Guardar cambios" : "Crear periodo"} confirmLabel="Confirmar"
          description={<span className="break-all">{values.code.trim()} · {closed ? "Se actualizará el código." : period ? "Se actualizará el calendario." : "Quedará programado hasta su apertura."}</span>} />}
      </>;
    }}
  </Formik>;
}
