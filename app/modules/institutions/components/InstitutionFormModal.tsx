import { ErrorMessage, Field, Form, Formik, useField, type FormikHelpers } from "formik";
import { useAppDispatch, useAppSelector } from "~/store/hooks";
import { Modal } from "~/shared/components/Modal";
import {
  INSTITUTION_STATUS_BADGES,
  INSTITUTION_STATUSES,
} from "../constants/institutionStatus";
import { institutionValidationSchema } from "../schemas/institutionSchema";
import {
  createInstitution,
  updateInstitution,
} from "../store/institutionsSlice";
import type { InstitutionFormValues } from "../types/institution.types";
import { toFormValues, toPayload, toUpdatePayload } from "../utils/contact";

const INPUT_CLASS =
  "w-full rounded-[var(--radius-control)] border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted transition-colors focus:border-secondary";

interface TextFieldProps {
  name: keyof InstitutionFormValues;
  label: string;
  placeholder?: string;
  type?: string;
}

function TextField({
  name,
  label,
  placeholder,
  type = "text",
}: TextFieldProps) {
  const [, meta] = useField(name);
  const invalid = Boolean(meta.touched && meta.error);
  return (
    <div>
      <label
        htmlFor={name}
        className="mb-1.5 block text-sm font-medium text-ink"
      >
        {label}
      </label>
      <Field
        aria-invalid={invalid}
        aria-describedby={invalid ? `${name}-error` : undefined}
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        className={INPUT_CLASS}
      />
      <ErrorMessage
        id={`${name}-error`}
        name={name}
        component="p"
        className="mt-1 text-xs text-ink"
      />
    </div>
  );
}

function extractApiError(error: unknown): { status?: number; message: string } {
  if (typeof error === "object" && error !== null) {
    const status =
      "status" in error && typeof error.status === "number"
        ? error.status
        : undefined;
    const message =
      "message" in error && typeof error.message === "string"
        ? error.message
        : "";
    if (message || status !== undefined) {
      return { status, message };
    }
  }
  return { message: "" };
}

interface InstitutionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  userRole?: "ADMIN" | "OPERADOR_IES";
}

export function InstitutionFormModal({
  isOpen,
  onClose,
  onSaved,
  userRole = "ADMIN",
}: InstitutionFormModalProps) {
  const dispatch = useAppDispatch();
  const institution = useAppSelector(
    (state) => state.institutions.selectedInstitution,
  );
  const submitting = useAppSelector((state) => state.institutions.submitting);

  const isEditing = Boolean(institution);
  const canEditStatus = isEditing && userRole === "ADMIN";
  const initialValues = toFormValues(institution);

  const handleSubmit = async (
    values: InstitutionFormValues,
    {
      setSubmitting,
      setFieldError,
      setStatus,
    }: FormikHelpers<InstitutionFormValues>,
  ) => {
    setStatus(null);
    try {
      if (isEditing && institution) {
        await dispatch(
          updateInstitution({
            id: institution.id,
            data: toUpdatePayload(values, canEditStatus && values.status !== institution.status),
          }),
        ).unwrap();
      } else {
        await dispatch(createInstitution(toPayload(values))).unwrap();
      }
      onSaved();
      onClose();
    } catch (error) {
      const apiError = extractApiError(error);
      if (apiError.status === 409) {
        if (/active|grading model/i.test(apiError.message)) {
          const message =
            "No se puede activar la institución sin un modelo de calificación publicado.";
          setFieldError("status", message);
          if (!canEditStatus) setStatus(message);
        } else if (/tax id|nit/i.test(apiError.message)) {
          setFieldError(
            "taxId",
            "Ya existe una institución registrada con este NIT.",
          );
        } else {
          setStatus(apiError.message);
        }
      } else if (apiError.message) {
        setStatus(apiError.message);
      } else {
        setStatus("No se pudo guardar la institución. Intenta nuevamente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Editar institución" : "Nueva institución"}
      description="Datos institucionales y de contacto del enlace."
      closeDisabled={submitting}
      size="2xl"
    >
      <Formik
        initialValues={initialValues}
        validationSchema={institutionValidationSchema}
        onSubmit={handleSubmit}
        enableReinitialize
      >
        {({ isSubmitting, status, values, errors, touched }) => {
          const isBusy = isSubmitting || submitting;
          const statusInvalid = Boolean(touched.status && errors.status);
          return (
            <Form className="space-y-5">
              {status && (
                <div role="alert" className="rounded-[var(--radius-control)] border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-ink">
                  {status}
                </div>
              )}

              <TextField
                name="name"
                label="Nombre de la institución"
                placeholder="Ej. Universidad del Atlántico"
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  name="taxId"
                  label="NIT"
                  placeholder="Ej. 890102257-3"
                />
                <TextField
                  name="contactName"
                  label="Nombre del enlace"
                  placeholder="Ej. Ana Ruiz"
                />
              </div>

              {canEditStatus && (
                <div>
                  <label
                    htmlFor="status"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    Estado
                  </label>
                  <Field
                    as="select"
                    aria-invalid={statusInvalid}
                    aria-describedby={statusInvalid ? "status-help status-error" : "status-help"}
                    id="status"
                    name="status"
                    className={INPUT_CLASS}
                  >
                    {INSTITUTION_STATUSES.map((value) => (
                      <option key={value} value={value}>
                        {INSTITUTION_STATUS_BADGES[value].label}
                      </option>
                    ))}
                  </Field>
                  <p id="status-help" className="mt-1 text-xs text-muted">
                    Pasar a Activa requiere tener un modelo de calificación
                    publicado.
                  </p>
                  {statusInvalid && (
                    <p id="status-error" role="alert" className="mt-1 text-xs text-ink">
                      {errors.status}
                    </p>
                  )}
                </div>
              )}

              {canEditStatus && values.status !== institution?.status && (
                <TextField name="reason" label="Motivo del cambio de estado (opcional)" />
              )}

              <fieldset className="rounded-[var(--radius-panel)] border border-line bg-canvas/60 p-4 sm:p-5">
                <legend className="sr-only">
                  Información de contacto (opcional)
                </legend>
                <p
                  aria-hidden="true"
                  className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted"
                >
                  Información de contacto (opcional)
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextField
                    name="email"
                    label="Correo"
                    type="email"
                    placeholder="enlace@ies.edu.co"
                  />
                  <TextField
                    name="phone"
                    label="Teléfono"
                    placeholder="Ej. 6053509509"
                  />
                  <TextField
                    name="address"
                    label="Dirección"
                    placeholder="Ej. Cra. 30 #8-49"
                  />
                  <TextField
                    name="website"
                    label="Sitio web"
                    type="url"
                    placeholder="https://"
                  />
                </div>
              </fieldset>

              <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isBusy}
                  className="rounded-[var(--radius-control)] border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-primary-soft disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-[var(--radius-control)] bg-primary px-5 py-2.5 text-sm font-medium text-on-primary motion-safe:transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {isBusy
                    ? "Guardando..."
                    : isEditing
                      ? "Guardar cambios"
                      : "Crear institución"}
                </button>
              </div>
            </Form>
          );
        }}
      </Formik>
    </Modal>
  );
}
