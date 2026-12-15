import { ErrorMessage, Field, Form, Formik, type FormikHelpers } from "formik";
import { Modal } from "~/shared/components/Modal";
import { ApiError } from "~/shared/api/httpClient";
import { institutionValidationSchema } from "../schemas/institutionSchema";
import { institutionService } from "../services/institutionService";
import type {
  Institution,
  InstitutionFormValues,
} from "../types/institution.types";
import { toFormValues, toPayload } from "../utils/contact";

const INPUT_CLASS =
  "w-full rounded-[var(--radius-control)] border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-secondary focus:outline-none";

interface TextFieldProps {
  name: keyof InstitutionFormValues;
  label: string;
  placeholder?: string;
  type?: string;
}

function TextField({ name, label, placeholder, type = "text" }: TextFieldProps) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <Field id={name} name={name} type={type} placeholder={placeholder} className={INPUT_CLASS} />
      <ErrorMessage name={name} component="p" className="mt-1 text-xs text-risk-high" />
    </div>
  );
}

interface InstitutionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  institution: Institution | null;
}

export function InstitutionFormModal({
  isOpen,
  onClose,
  onSuccess,
  institution,
}: InstitutionFormModalProps) {
  const isEditing = Boolean(institution);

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
        await institutionService.update(institution.id, toPayload(values));
      } else {
        await institutionService.create(toPayload(values));
      }
      onSuccess();
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setFieldError(
          "taxId",
          "Ya existe una institución registrada con este NIT",
        );
      } else if (error instanceof Error) {
        setStatus(error.message);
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
    >
      <Formik
        initialValues={initialValues}
        validationSchema={institutionValidationSchema}
        onSubmit={handleSubmit}
        enableReinitialize
      >
        {({ isSubmitting, status }) => (
          <Form className="space-y-4">
            {status && (
              <div className="rounded-[var(--radius-control)] border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-risk-high">
                {status}
              </div>
            )}

            <TextField name="name" label="Nombre de la IES" placeholder="Ej. Universidad del Atlántico" />
            <TextField name="taxId" label="NIT" placeholder="Ej. 890102257-3" />

            <fieldset className="space-y-3 rounded-[var(--radius-control)] border border-line p-3">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">
                Contacto (opcional)
              </legend>
              <TextField name="contactName" label="Nombre del enlace" placeholder="Ej. Ana Ruiz" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField name="email" label="Correo" type="email" placeholder="enlace@ies.edu.co" />
                <TextField name="phone" label="Teléfono" placeholder="Ej. 6053509509" />
              </div>
              <TextField name="address" label="Dirección" />
              <TextField name="website" label="Sitio web" type="url" placeholder="https://" />
            </fieldset>

            <div>
              <label
                htmlFor="gradingModelType"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Tipo de calificación (opcional)
              </label>
              <Field
                as="select"
                id="gradingModelType"
                name="gradingModelType"
                className={INPUT_CLASS}
              >
                <option value="">Selecciona un modelo...</option>
                <option value="WEIGHTED_CUTS">
                  M1 - Cortes ponderados (ej. 30% / 30% / 40%)
                </option>
                <option value="ACCUMULATED_CUTS">M2 - Cortes acumulados</option>
                <option value="PROGRESS_PERCENTAGE">
                  M3 - Porcentaje de avance
                </option>
                <option value="SINGLE_FINAL_GRADE">
                  M4 - Nota final única
                </option>
              </Field>
              <p className="mt-1 text-xs text-muted">
                Aún no se guarda: el modelo de calificación se asignará desde su
                propio módulo (HU-03).
              </p>
              <ErrorMessage
                name="gradingModelType"
                component="p"
                className="mt-1 text-xs text-risk-high"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-[var(--radius-control)] border border-line px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-primary-soft disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-[var(--radius-control)] bg-secondary px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting
                  ? "Guardando..."
                  : isEditing
                    ? "Guardar cambios"
                    : "Crear institución"}
              </button>
            </div>
          </Form>
        )}
      </Formik>
    </Modal>
  );
}
