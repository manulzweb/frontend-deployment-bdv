import { useState } from "react";
import { ErrorMessage, Field, Form, Formik, type FormikHelpers } from "formik";
import * as Yup from "yup";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { positiveNumericInputProps } from "~/shared/utils/numericInput";
import { PROGRAM_SCHEDULES, PROGRAM_SCHEDULE_LABELS } from "../constants/programs";
import { programService } from "../services/programService";
import type {
  Program,
  ProgramFormValues,
  ProgramSchedule,
} from "../types/program.types";

interface ProgramFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  institutionId: string;
  program: Program | null;
}

const INPUT_CLASS =
  "w-full rounded-control border border-muted bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary";

const programValidationSchema = Yup.object({
  name: Yup.string()
    .trim()
    .min(1, "El nombre del programa es obligatorio")
    .max(200, "El nombre no puede superar 200 caracteres")
    .required("El nombre del programa es obligatorio"),
  durationSemesters: Yup.string()
    .required("La duración es obligatoria")
    .test("entero-1-20", "Debe ser un número entero entre 1 y 20", (value) => {
      if (!value || !/^\d+$/.test(value.trim())) return false;
      const parsed = Number(value.trim());
      return Number.isInteger(parsed) && parsed >= 1 && parsed <= 20;
    }),
  schedule: Yup.string()
    .oneOf(PROGRAM_SCHEDULES, "Selecciona una jornada válida")
    .required("La jornada es obligatoria"),
  reason: Yup.string()
    .trim()
    .max(500, "El motivo no puede superar 500 caracteres"),
});

export function ProgramFormModal({
  isOpen,
  onClose,
  onSuccess,
  institutionId,
  program,
}: ProgramFormModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEditing = Boolean(program);

  const initialValues: ProgramFormValues = {
    name: program?.name ?? "",
    durationSemesters: program ? String(program.durationSemesters) : "10",
    schedule: program?.schedule ?? "DAY",
    reason: "",
  };

  const handleSubmit = async (
    values: ProgramFormValues,
    { setSubmitting, setFieldError, setStatus }: FormikHelpers<ProgramFormValues>,
  ) => {
    setStatus(null);
    setIsSubmitting(true);
    const base = {
      name: values.name.trim(),
      durationSemesters: Number(values.durationSemesters),
      schedule: values.schedule as ProgramSchedule,
    };

    try {
      if (isEditing && program) {
        const reason = values.reason.trim();
        await programService.update(program.id, {
          ...base,
          ...(reason ? { reason } : {}),
        });
      } else {
        await programService.create({ iesId: institutionId, ...base });
      }
      onSuccess();
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setFieldError(
          "name",
          "Ya existe un programa con ese nombre y jornada en la institución",
        );
      } else if (error instanceof Error) {
        setStatus(error.message);
      } else {
        setStatus("No se pudo guardar el programa. Intenta nuevamente.");
      }
    } finally {
      setSubmitting(false);
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={isEditing ? "Editar programa académico" : "Nuevo programa académico"}
      closeDisabled={isSubmitting}
    >
      <Formik
        initialValues={initialValues}
        validationSchema={programValidationSchema}
        onSubmit={handleSubmit}
        enableReinitialize
      >
        {({ isSubmitting: formIsSubmitting, status, errors, touched }) => {
          const isBusy = formIsSubmitting || isSubmitting;
          return (
            <Form className="space-y-4">
              {status && (
              <div role="alert" className="rounded-control border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-ink">
                {status}
              </div>
            )}

            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-ink">
                Nombre del programa
              </label>
              <Field
                id="name"
                name="name"
                type="text"
                placeholder="Ej. Ingeniería de Sistemas"
                aria-invalid={Boolean(touched.name && errors.name)}
                aria-describedby={touched.name && errors.name ? "name-error" : undefined}
                className={INPUT_CLASS}
              />
              <ErrorMessage id="name-error" name="name" component="p" className="mt-1 text-xs text-ink" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="durationSemesters" className="mb-1.5 block text-sm font-medium text-ink">
                  Duración (semestres)
                </label>
                <Field
                  id="durationSemesters"
                  name="durationSemesters"
                  type="number"
                  min={1}
                  max={20}
                  step={1}
                  {...positiveNumericInputProps({ allowDecimal: false })}
                  aria-invalid={Boolean(touched.durationSemesters && errors.durationSemesters)}
                  aria-describedby={touched.durationSemesters && errors.durationSemesters ? "durationSemesters-error" : undefined}
                  className={INPUT_CLASS}
                />
                <ErrorMessage
                  id="durationSemesters-error" name="durationSemesters"
                  component="p"
                  className="mt-1 text-xs text-ink"
                />
              </div>
              <div>
                <label htmlFor="schedule" className="mb-1.5 block text-sm font-medium text-ink">
                  Jornada
                </label>
                <Field
                  as="select"
                  id="schedule"
                  name="schedule"
                  aria-invalid={Boolean(touched.schedule && errors.schedule)}
                  aria-describedby={touched.schedule && errors.schedule ? "schedule-error" : undefined}
                  className={INPUT_CLASS}>
                  {PROGRAM_SCHEDULES.map((schedule) => (
                    <option key={schedule} value={schedule}>
                      {PROGRAM_SCHEDULE_LABELS[schedule]}
                    </option>
                  ))}
                </Field>
                <ErrorMessage id="schedule-error" name="schedule" component="p" className="mt-1 text-xs text-ink" />
              </div>
            </div>

            {isEditing && (
              <div>
                <label htmlFor="reason" className="mb-1.5 block text-sm font-medium text-ink">
                  Motivo del cambio (opcional)
                </label>
                <Field
                  as="textarea"
                  id="reason"
                  name="reason"
                  rows={2}
                  placeholder="Describe brevemente el motivo de la modificación..."
                  aria-invalid={Boolean(touched.reason && errors.reason)}
                  aria-describedby={touched.reason && errors.reason ? "reason-error" : undefined}
                  className={INPUT_CLASS}
                />
                <ErrorMessage id="reason-error" name="reason" component="p" className="mt-1 text-xs text-ink" />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (!isBusy) onClose();
                }}
                disabled={isBusy}
                className="rounded-control border border-line px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:bg-primary-soft disabled:opacity-50 motion-reduce:transition-none"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-50 motion-reduce:transition-none"
              >
                {isBusy
                  ? "Guardando..."
                  : isEditing
                    ? "Guardar cambios"
                    : "Crear programa"}
              </button>
              </div>
            </Form>
          );
        }}
      </Formik>
    </Modal>
  );
}
