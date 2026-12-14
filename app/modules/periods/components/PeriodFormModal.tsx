import { ErrorMessage, Field, Form, Formik, type FormikHelpers } from "formik";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { periodValidationSchema } from "../schemas/periodSchema";
import { periodService } from "../services/periodService";
import type { AcademicPeriod, PeriodFormValues } from "../types/period.types";
import { toDateInputValue } from "../utils/date";

interface PeriodFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  period: AcademicPeriod | null;
}

const INPUT_CLASS =
  "w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none";

interface DateFieldProps {
  id: keyof PeriodFormValues;
  label: string;
}

function DateField({ id, label }: DateFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <Field id={id} name={id} type="date" className={INPUT_CLASS} />
      <ErrorMessage
        name={id}
        component="p"
        className="mt-1 text-xs text-risk-high"
      />
    </div>
  );
}

export function PeriodFormModal({
  isOpen,
  onClose,
  onSuccess,
  period,
}: PeriodFormModalProps) {
  const isEditing = Boolean(period);

  const initialValues: PeriodFormValues = {
    code: period?.code ?? "",
    startDate: toDateInputValue(period?.startDate),
    endDate: toDateInputValue(period?.endDate),
    cutsWindowStart: toDateInputValue(period?.cutsWindowStart),
    cutsWindowEnd: toDateInputValue(period?.cutsWindowEnd),
    selfReportWindowStart: toDateInputValue(period?.selfReportWindowStart),
    selfReportWindowEnd: toDateInputValue(period?.selfReportWindowEnd),
    closingDate: toDateInputValue(period?.closingDate),
  };

  const handleSubmit = async (
    values: PeriodFormValues,
    { setSubmitting, setFieldError, setStatus }: FormikHelpers<PeriodFormValues>,
  ) => {
    setStatus(null);
    const payload: PeriodFormValues = {
      ...values,
      code: values.code.trim(),
    };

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
        setFieldError(
          "code",
          "Ya existe un periodo académico registrado con este código",
        );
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
        {({ isSubmitting, status }) => (
          <Form className="space-y-4">
            {status && (
              <div className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-risk-high">
                {status}
              </div>
            )}

            <div>
              <label
                htmlFor="code"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Código del periodo
              </label>
              <Field
                id="code"
                name="code"
                type="text"
                placeholder="Ej. 2027-01"
                className={INPUT_CLASS}
              />
              <ErrorMessage
                name="code"
                component="p"
                className="mt-1 text-xs text-risk-high"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <DateField id="startDate" label="Fecha de inicio" />
              <DateField id="endDate" label="Fecha de fin" />
            </div>

            <fieldset className="space-y-2 rounded-control border border-line bg-primary-soft/20 p-3">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">
                Ventana de carga de cortes
              </legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DateField id="cutsWindowStart" label="Inicio de cortes" />
                <DateField id="cutsWindowEnd" label="Fin de cortes" />
              </div>
            </fieldset>

            <fieldset className="space-y-2 rounded-control border border-line bg-primary-soft/20 p-3">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">
                Ventana de autorreportes
              </legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DateField
                  id="selfReportWindowStart"
                  label="Inicio de autorreportes"
                />
                <DateField
                  id="selfReportWindowEnd"
                  label="Fin de autorreportes"
                />
              </div>
            </fieldset>

            <DateField id="closingDate" label="Fecha límite de cierre" />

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
                className="rounded-control bg-secondary px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting
                  ? "Guardando..."
                  : isEditing
                    ? "Guardar cambios"
                    : "Crear periodo"}
              </button>
            </div>
          </Form>
        )}
      </Formik>
    </Modal>
  );
}
