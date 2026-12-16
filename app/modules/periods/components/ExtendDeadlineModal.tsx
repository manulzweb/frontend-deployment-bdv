import { useEffect, useMemo, useState } from "react";
import { ErrorMessage, Field, Form, Formik, type FormikHelpers } from "formik";
import { institutionService } from "~/modules/institutions/services/institutionService";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { Modal } from "~/shared/components/Modal";
import { createExtendDeadlineSchema } from "../schemas/periodSchema";
import { periodService } from "../services/periodService";
import type {
  AcademicPeriod,
  ExtendDeadlineFormValues,
} from "../types/period.types";
import { formatDisplayDate, toDateInputValue } from "../utils/date";

interface ExtendDeadlineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  period: AcademicPeriod | null;
}

const INPUT_CLASS =
  "w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none";

export function ExtendDeadlineModal({
  isOpen,
  onClose,
  onSuccess,
  period,
}: ExtendDeadlineModalProps) {
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [isLoadingInstitutions, setIsLoadingInstitutions] = useState(false);
  const [institutionsError, setInstitutionsError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setIsLoadingInstitutions(true);
    setInstitutionsError(null);

    institutionService
      .getAll()
      .then((data) => {
        if (isMounted) setInstitutions(data);
      })
      .catch((error) => {
        if (isMounted) {
          setInstitutionsError(
            error instanceof Error
              ? error.message
              : "No se pudieron cargar las instituciones.",
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingInstitutions(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  const currentDeadline = toDateInputValue(period?.gradeDeadline);
  const validationSchema = useMemo(
    () => createExtendDeadlineSchema(currentDeadline || undefined),
    [currentDeadline],
  );

  const initialValues: ExtendDeadlineFormValues = {
    iesId: "",
    newDeadline: "",
    reason: "",
  };

  const handleSubmit = async (
    values: ExtendDeadlineFormValues,
    {
      setSubmitting,
      setStatus,
    }: FormikHelpers<ExtendDeadlineFormValues>,
  ) => {
    if (!period) return;
    setStatus(null);

    try {
      await periodService.extendDeadline(period.id, values.iesId, {
        newDeadline: values.newDeadline,
        reason: values.reason.trim(),
      });
      onSuccess();
      onClose();
    } catch (error) {
      if (error instanceof Error) {
        setStatus(error.message);
      } else {
        setStatus("No se pudo ampliar el plazo. Intenta nuevamente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Formik
      initialValues={initialValues}
      validationSchema={validationSchema}
      onSubmit={handleSubmit}
      enableReinitialize
    >
      {({ isSubmitting, status }) => (
        <Modal
          isOpen={isOpen}
          onClose={() => {
            if (!isOpen || isSubmitting) return;
            onClose();
          }}
          title={
            period ? `Ampliar plazo — ${period.code}` : "Ampliar plazo por IES"
          }
          closeDisabled={isSubmitting}
        >
          <Form className="space-y-4">
            {period && (
              <div className="rounded-control border border-line bg-primary-soft/40 px-4 py-2.5 text-xs text-muted">
                Fecha límite actual de notas:{" "}
                <span className="font-semibold text-ink">
                  {formatDisplayDate(period.gradeDeadline)}
                </span>
              </div>
            )}

            {(status || institutionsError) && (
              <div className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-danger-ink">
                {status || institutionsError}
              </div>
            )}

            <div>
              <label
                htmlFor="iesId"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Institución (IES)
              </label>
              <Field
                as="select"
                id="iesId"
                name="iesId"
                disabled={isLoadingInstitutions}
                className={INPUT_CLASS}
              >
                <option value="">
                  {isLoadingInstitutions
                    ? "Cargando instituciones..."
                    : "Selecciona una institución..."}
                </option>
                {institutions.map((institution) => (
                  <option key={institution.id} value={institution.id}>
                    {institution.name} ({institution.taxId})
                  </option>
                ))}
              </Field>
              <ErrorMessage
                name="iesId"
                component="p"
                className="mt-1 text-xs text-danger-ink"
              />
            </div>

            <div>
              <label
                htmlFor="newDeadline"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Nueva fecha límite
              </label>
              <Field
                id="newDeadline"
                name="newDeadline"
                type="date"
                min={currentDeadline || undefined}
                className={INPUT_CLASS}
              />
              <ErrorMessage
                name="newDeadline"
                component="p"
                className="mt-1 text-xs text-danger-ink"
              />
            </div>

            <div>
              <label
                htmlFor="reason"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Motivo de la ampliación
              </label>
              <Field
                as="textarea"
                id="reason"
                name="reason"
                rows={3}
                placeholder="Describe la justificación de la ampliación de plazo para esta IES..."
                className={INPUT_CLASS}
              />
              <ErrorMessage
                name="reason"
                component="p"
                className="mt-1 text-xs text-danger-ink"
              />
            </div>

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
                disabled={isSubmitting || isLoadingInstitutions}
                className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting ? "Guardando..." : "Ampliar plazo"}
              </button>
            </div>
          </Form>
        </Modal>
      )}
    </Formik>
  );
}
