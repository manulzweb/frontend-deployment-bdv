import { ErrorMessage, Field, Form, Formik, type FormikHelpers } from "formik";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { positiveNumericInputProps } from "~/shared/utils/numericInput";
import { PROGRAM_SCHEDULES, PROGRAM_SCHEDULE_LABELS } from "../constants/programs";
import { PROGRAM_DURATION_MAX, PROGRAM_NAME_MAX, PROGRAM_REASON_MAX, programSchema } from "../schemas/programSchema";
import { programService } from "../services/programService";
import type { Program, ProgramFormValues, ProgramSchedule } from "../types/program.types";
import {
  cancelButtonClassName,
  errorClassName,
  footerClassName,
  inputClassName,
  labelClassName,
  primaryButtonClassName,
} from "./formStyles";

interface ProgramFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (program: Program) => void;
  institutionId: string;
  institutionName: string;
  /** `null` creates a program; otherwise edits this one. Remount (key) on each opening to reset the form. */
  program: Program | null;
}

const DUPLICATE_MESSAGE = "Ya existe un programa con este nombre y jornada en la institución";

/** Maps a server error to a field error or a form-level message. */
function applyServerError(
  error: unknown,
  isEditing: boolean,
  { setFieldError, setStatus }: Pick<FormikHelpers<ProgramFormValues>, "setFieldError" | "setStatus">,
) {
  if (error instanceof ApiError && error.status === 409) {
    setFieldError("name", DUPLICATE_MESSAGE);
  } else if (error instanceof ApiError && error.status === 404) {
    setStatus(
      isEditing
        ? "El programa no existe o ya no está disponible. Recarga la página."
        : "La institución no existe o ya no está disponible.",
    );
  } else if (error instanceof ApiError && error.status === 403) {
    setStatus("No tienes permiso para configurar programas de esta institución.");
  } else {
    setStatus(error instanceof Error ? error.message : "No se pudo guardar el programa. Intenta nuevamente.");
  }
}

export function ProgramFormModal({
  isOpen,
  onClose,
  onSuccess,
  institutionId,
  institutionName,
  program,
}: ProgramFormModalProps) {
  const isEditing = program !== null;

  const initialValues: ProgramFormValues = {
    name: program?.name ?? "",
    durationSemesters: program ? String(program.durationSemesters) : "",
    schedule: program?.schedule ?? "",
    reason: "",
  };

  const handleSubmit = async (values: ProgramFormValues, helpers: FormikHelpers<ProgramFormValues>) => {
    helpers.setStatus(null);
    const base = {
      name: values.name.trim(),
      durationSemesters: Number(values.durationSemesters),
      schedule: values.schedule as ProgramSchedule,
    };
    try {
      const reason = values.reason.trim();
      const saved = isEditing
        ? await programService.update(program.id, { ...base, ...(reason ? { reason } : {}) })
        : await programService.create({ iesId: institutionId, ...base });
      onSuccess(saved);
      onClose();
    } catch (error) {
      applyServerError(error, isEditing, helpers);
    }
  };

  return (
    <Formik
      initialValues={initialValues}
      validationSchema={programSchema}
      onSubmit={handleSubmit}
    >
      {({ isSubmitting, status, errors, touched, setFieldValue }) => {
        const invalid = (field: keyof ProgramFormValues) => Boolean(touched[field] && errors[field]);
        const describedBy = (field: keyof ProgramFormValues) => (invalid(field) ? `program-${field}-error` : undefined);
        return (
          <Modal
            isOpen={isOpen}
            onClose={onClose}
            closeDisabled={isSubmitting}
            title={isEditing ? "Editar programa académico" : "Nuevo programa académico"}
            description={institutionName}
          >
            <Form noValidate className="space-y-4">
              {status && (
                <p role="alert" className="rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-risk-high">
                  {status}
                </p>
              )}

              <div>
                <label htmlFor="program-name" className={labelClassName}>
                  Nombre del programa <span aria-hidden="true" className="text-risk-high">*</span>
                </label>
                <Field
                  id="program-name"
                  name="name"
                  type="text"
                  maxLength={PROGRAM_NAME_MAX}
                  placeholder="Ej. Ingeniería de Sistemas"
                  aria-required="true"
                  aria-invalid={invalid("name")}
                  aria-describedby={describedBy("name")}
                  className={inputClassName}
                />
                <ErrorMessage id="program-name-error" name="name" component="p" className={errorClassName} />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="program-durationSemesters" className={labelClassName}>
                    Duración (semestres) <span aria-hidden="true" className="text-risk-high">*</span>
                  </label>
                  <Field
                    id="program-durationSemesters"
                    name="durationSemesters"
                    type="number"
                    {...positiveNumericInputProps({ allowDecimal: false })}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                      void setFieldValue("durationSemesters", event.target.value);
                    }}
                    min={1}
                    max={PROGRAM_DURATION_MAX}
                    step={1}
                    placeholder="Ej. 10"
                    aria-required="true"
                    aria-invalid={invalid("durationSemesters")}
                    aria-describedby={describedBy("durationSemesters")}
                    className={inputClassName}
                  />
                  <ErrorMessage id="program-durationSemesters-error" name="durationSemesters" component="p" className={errorClassName} />
                </div>
                <div>
                  <label htmlFor="program-schedule" className={labelClassName}>
                    Jornada <span aria-hidden="true" className="text-risk-high">*</span>
                  </label>
                  <Field
                    as="select"
                    id="program-schedule"
                    name="schedule"
                    aria-required="true"
                    aria-invalid={invalid("schedule")}
                    aria-describedby={describedBy("schedule")}
                    className={inputClassName}
                  >
                    <option value="" disabled>Selecciona una jornada</option>
                    {PROGRAM_SCHEDULES.map((schedule) => (
                      <option key={schedule} value={schedule}>{PROGRAM_SCHEDULE_LABELS[schedule]}</option>
                    ))}
                  </Field>
                  <ErrorMessage id="program-schedule-error" name="schedule" component="p" className={errorClassName} />
                </div>
              </div>

              {isEditing && (
                <div>
                  <label htmlFor="program-reason" className={labelClassName}>
                    Motivo del cambio <span className="font-normal text-muted">(opcional, queda en la bitácora)</span>
                  </label>
                  <Field
                    as="textarea"
                    id="program-reason"
                    name="reason"
                    rows={2}
                    maxLength={PROGRAM_REASON_MAX}
                    placeholder="Describe brevemente el motivo de la modificación..."
                    aria-invalid={invalid("reason")}
                    aria-describedby={describedBy("reason")}
                    className={inputClassName}
                  />
                  <ErrorMessage id="program-reason-error" name="reason" component="p" className={errorClassName} />
                </div>
              )}

              <div className={footerClassName}>
                <button type="button" onClick={onClose} disabled={isSubmitting} className={cancelButtonClassName}>
                  Cancelar
                </button>
                <button type="submit" disabled={isSubmitting} className={primaryButtonClassName}>
                  {isSubmitting ? "Guardando..." : isEditing ? "Guardar cambios" : "Crear programa"}
                </button>
              </div>
            </Form>
          </Modal>
        );
      }}
    </Formik>
  );
}
