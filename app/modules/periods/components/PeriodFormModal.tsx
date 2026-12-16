import {
  ErrorMessage,
  Field,
  FieldArray,
  Form,
  Formik,
  type FormikHelpers,
} from "formik";
import { Plus, Trash2 } from "lucide-react";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { periodValidationSchema } from "../schemas/periodSchema";
import { periodService } from "../services/periodService";
import type {
  AcademicPeriod,
  DateWindow,
  DateWindowFormValues,
  PeriodFormValues,
  PeriodPayload,
} from "../types/period.types";
import { toDateInputValue } from "../utils/date";

interface PeriodFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  period: AcademicPeriod | null;
}

const INPUT_CLASS =
  "w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none";

const EMPTY_WINDOW: DateWindowFormValues = { name: "", startDate: "", endDate: "" };

function DateField({ name, label }: { name: string; label: string }) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <Field id={name} name={name} type="date" className={INPUT_CLASS} />
      <ErrorMessage name={name} component="p" className="mt-1 text-xs text-danger-ink" />
    </div>
  );
}

function toWindowValues(windows: DateWindow[] | undefined): DateWindowFormValues[] {
  return [...(windows ?? [])]
    .sort((a, b) => (a.cutoffOrder ?? 0) - (b.cutoffOrder ?? 0))
    .map((w) => ({
      name: w.name ?? "",
      startDate: toDateInputValue(w.startDate),
      endDate: toDateInputValue(w.endDate),
    }));
}

function toPayload(values: PeriodFormValues): PeriodPayload {
  const window = (w: DateWindowFormValues) => ({
    ...(w.name.trim() ? { name: w.name.trim() } : {}),
    startDate: w.startDate,
    endDate: w.endDate,
  });
  return {
    code: values.code.trim(),
    startDate: values.startDate,
    endDate: values.endDate,
    gradeDeadline: values.gradeDeadline,
    // The order of the list is the order of the cut-offs.
    gradeCutoffWindows: values.gradeCutoffWindows.map((w, i) => ({ ...window(w), cutoffOrder: i + 1 })),
    selfReportWindows: values.selfReportWindows.map(window),
  };
}

interface WindowListProps {
  name: "gradeCutoffWindows" | "selfReportWindows";
  legend: string;
  itemLabel: (index: number) => string;
  windows: DateWindowFormValues[];
}

function WindowList({ name, legend, itemLabel, windows }: WindowListProps) {
  return (
    <fieldset className="space-y-3 rounded-control border border-line bg-primary-soft/20 p-3">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">{legend}</legend>
      <FieldArray name={name}>
        {({ push, remove }) => (
          <>
            {windows.length === 0 && <p className="text-xs text-muted">Sin ventanas definidas.</p>}
            {windows.map((_, index) => (
              <div key={index} className="space-y-2 rounded-control border border-line bg-surface p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{itemLabel(index)}</span>
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Quitar ${itemLabel(index).toLowerCase()}`}
                    className="inline-flex items-center gap-1 text-xs text-danger-ink hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Quitar
                  </button>
                </div>
                <Field
                  name={`${name}.${index}.name`}
                  aria-label={`Nombre de ${itemLabel(index).toLowerCase()}`}
                  placeholder="Nombre (opcional)"
                  className={INPUT_CLASS}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <DateField name={`${name}.${index}.startDate`} label="Inicio" />
                  <DateField name={`${name}.${index}.endDate`} label="Fin" />
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => push({ ...EMPTY_WINDOW })}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-success-ink hover:underline"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Agregar ventana
            </button>
          </>
        )}
      </FieldArray>
    </fieldset>
  );
}

export function PeriodFormModal({ isOpen, onClose, onSuccess, period }: PeriodFormModalProps) {
  const isEditing = Boolean(period);

  const initialValues: PeriodFormValues = {
    code: period?.code ?? "",
    startDate: toDateInputValue(period?.startDate),
    endDate: toDateInputValue(period?.endDate),
    gradeDeadline: toDateInputValue(period?.gradeDeadline),
    gradeCutoffWindows: toWindowValues(period?.gradeCutoffWindows),
    selfReportWindows: toWindowValues(period?.selfReportWindows),
  };

  const handleSubmit = async (
    values: PeriodFormValues,
    { setSubmitting, setFieldError, setStatus }: FormikHelpers<PeriodFormValues>,
  ) => {
    setStatus(null);
    const payload = toPayload(values);

    try {
      if (isEditing && period) {
        await periodService.update(period.id, payload);
      } else {
        await periodService.create(payload);
      }
      onSuccess();
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setFieldError("code", "Ya existe un periodo académico registrado con este código");
      } else if (error instanceof Error) {
        setStatus(error.message);
      } else {
        setStatus("No se pudo guardar el periodo. Intenta nuevamente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Editar periodo académico" : "Nuevo periodo académico"}
    >
      <Formik
        initialValues={initialValues}
        validationSchema={periodValidationSchema}
        onSubmit={handleSubmit}
        enableReinitialize
      >
        {({ isSubmitting, status, values }) => (
          <Form className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
            {status && (
              <div className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-danger-ink">
                {status}
              </div>
            )}

            <div>
              <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-ink">
                Código del periodo
              </label>
              <Field id="code" name="code" type="text" placeholder="Ej. 2027-01" className={INPUT_CLASS} />
              <ErrorMessage name="code" component="p" className="mt-1 text-xs text-danger-ink" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <DateField name="startDate" label="Fecha de inicio" />
              <DateField name="endDate" label="Fecha de fin" />
            </div>

            <DateField name="gradeDeadline" label="Fecha límite de carga de notas" />

            <WindowList
              name="gradeCutoffWindows"
              legend="Ventanas de carga de cortes"
              itemLabel={(i) => `Corte ${i + 1}`}
              windows={values.gradeCutoffWindows}
            />

            <WindowList
              name="selfReportWindows"
              legend="Ventanas de autorreportes"
              itemLabel={(i) => `Ventana ${i + 1}`}
              windows={values.selfReportWindows}
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-control border border-line px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-primary-soft disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting ? "Guardando..." : isEditing ? "Guardar cambios" : "Crear periodo"}
              </button>
            </div>
          </Form>
        )}
      </Formik>
    </Modal>
  );
}
