import { ErrorMessage, Field, Form, Formik, type FormikHelpers } from "formik";
import * as Yup from "yup";
import { Modal } from "~/shared/components/Modal";
import { periodService } from "../services/periodService";
import type {
  AcademicPeriod,
  ReopenPeriodFormValues,
} from "../types/period.types";
import { toDateInputValue } from "../utils/date";

interface ReopenPeriodModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  period: AcademicPeriod | null;
}

const INPUT_CLASS =
  "w-full rounded-control border border-muted bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary";

const reopenValidationSchema = Yup.object({
  reason: Yup.string()
    .trim()
    .min(1, "El motivo de la reapertura es obligatorio")
    .max(500, "El motivo no puede superar 500 caracteres")
    .required("El motivo de la reapertura es obligatorio"),
  gradeDeadline: Yup.string()
    .required("La nueva fecha límite de notas es obligatoria")
    .test(
      "not-before-today",
      "La fecha límite de notas debe ser hoy o posterior",
      (value) => !value || value >= toDateInputValue(new Date().toISOString()),
    ),
  endDate: Yup.string().test(
    "after-deadline",
    "La fecha de fin no puede ser anterior a la fecha límite de notas",
    function (value) {
      const { gradeDeadline } = this.parent as { gradeDeadline?: string };
      if (!value || !gradeDeadline) return true;
      return value >= gradeDeadline;
    },
  ),
});

export function ReopenPeriodModal({
  isOpen,
  onClose,
  onSuccess,
  period,
}: ReopenPeriodModalProps) {
  const initialValues: ReopenPeriodFormValues = {
    reason: "",
    gradeDeadline: toDateInputValue(period?.gradeDeadline),
    endDate: toDateInputValue(period?.endDate),
  };

  const handleSubmit = async (
    values: ReopenPeriodFormValues,
    { setSubmitting, setStatus }: FormikHelpers<ReopenPeriodFormValues>,
  ) => {
    if (!period) return;
    setStatus(null);
    try {
      await periodService.reopen(period.id, {
        reason: values.reason.trim(),
        gradeDeadline: values.gradeDeadline,
        ...(values.endDate ? { endDate: values.endDate } : {}),
      });
      onSuccess();
      onClose();
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "No se pudo reabrir el periodo. Intenta nuevamente.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Formik
      initialValues={initialValues}
      validationSchema={reopenValidationSchema}
      onSubmit={handleSubmit}
      enableReinitialize
    >
      {({ isSubmitting, status, errors, touched }) => (
        <Modal
          isOpen={isOpen}
          onClose={() => {
            if (!isOpen || isSubmitting) return;
            onClose();
          }}
          title={period ? `Reabrir periodo — ${period.code}` : "Reabrir periodo"}
          closeDisabled={isSubmitting}
        >
          <Form className="space-y-4">
            {status && (
              <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-ink">
                {status}
              </div>
            )}

            <p className="text-sm text-muted">
              El periodo volverá a estar abierto. Define la nueva fecha límite
              de carga de notas y el motivo de la reapertura.
            </p>

            <div>
              <label htmlFor="reopen-gradeDeadline" className="mb-1.5 block text-sm font-medium text-ink">
                Nueva fecha límite de notas
              </label>
              <Field
                id="reopen-gradeDeadline"
                name="gradeDeadline"
                type="date"
                aria-invalid={Boolean(touched.gradeDeadline && errors.gradeDeadline)}
                aria-describedby={touched.gradeDeadline && errors.gradeDeadline ? "reopen-gradeDeadline-error" : undefined}
                className={INPUT_CLASS}
              />
              <ErrorMessage
                id="reopen-gradeDeadline-error" name="gradeDeadline"
                component="p"
                className="mt-1 text-xs text-ink"
              />
            </div>

            <div>
              <label htmlFor="reopen-endDate" className="mb-1.5 block text-sm font-medium text-ink">
                Fecha de fin (opcional)
              </label>
              <Field
                id="reopen-endDate"
                name="endDate"
                type="date"
                aria-invalid={Boolean(touched.endDate && errors.endDate)}
                aria-describedby={touched.endDate && errors.endDate ? "reopen-endDate-error" : undefined}
                className={INPUT_CLASS}
              />
              <ErrorMessage
                id="reopen-endDate-error" name="endDate"
                component="p"
                className="mt-1 text-xs text-ink"
              />
            </div>

            <div>
              <label htmlFor="reopen-reason" className="mb-1.5 block text-sm font-medium text-ink">
                Motivo de la reapertura
              </label>
              <Field
                as="textarea"
                id="reopen-reason"
                name="reason"
                rows={3}
                placeholder="Describe la justificación de la reapertura del periodo..."
                aria-invalid={Boolean(touched.reason && errors.reason)}
                aria-describedby={touched.reason && errors.reason ? "reopen-reason-error" : undefined}
                className={INPUT_CLASS}
              />
              <ErrorMessage
                id="reopen-reason-error" name="reason"
                component="p"
                className="mt-1 text-xs text-ink"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-control border border-line px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:bg-primary-soft disabled:opacity-50 motion-reduce:transition-none"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-50 motion-reduce:transition-none"
              >
                {isSubmitting ? "Reabriendo..." : "Reabrir periodo"}
              </button>
            </div>
          </Form>
        </Modal>
      )}
    </Formik>
  );
}
