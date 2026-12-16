import { ErrorMessage, Field, Form, Formik, type FormikHelpers } from "formik";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
import { PROGRAM_REASON_MAX, programStatusSchema } from "../schemas/programSchema";
import { programService } from "../services/programService";
import type { Program, ProgramStatusFormValues } from "../types/program.types";
import {
  cancelButtonClassName,
  errorClassName,
  footerClassName,
  inputClassName,
  labelClassName,
  primaryButtonClassName,
} from "./formStyles";

interface ProgramStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (program: Program) => void;
  program: Program | null;
}

function serverMessage(error: unknown, willActivate: boolean): string {
  if (error instanceof ApiError && error.status === 409) {
    return `El programa ya estaba ${willActivate ? "activo" : "inactivo"}. Recarga la página para ver su estado actual.`;
  }
  if (error instanceof ApiError && error.status === 404) {
    return "El programa no existe o ya no está disponible. Recarga la página.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "No tienes permiso para cambiar el estado de este programa.";
  }
  return error instanceof Error ? error.message : "No se pudo cambiar el estado del programa.";
}

/** Activates or deactivates a program; the reason is required and goes to the audit log. */
export function ProgramStatusModal({ isOpen, onClose, onSuccess, program }: ProgramStatusModalProps) {
  if (!program) return null;
  const willActivate = !program.active;

  const handleSubmit = async (
    values: ProgramStatusFormValues,
    { setStatus }: FormikHelpers<ProgramStatusFormValues>,
  ) => {
    setStatus(null);
    try {
      const updated = await programService.updateStatus(program.id, {
        active: willActivate,
        reason: values.reason.trim(),
      });
      onSuccess(updated);
      onClose();
    } catch (error) {
      setStatus(serverMessage(error, willActivate));
    }
  };

  return (
    <Formik<ProgramStatusFormValues>
      initialValues={{ reason: "" }}
      validationSchema={programStatusSchema}
      onSubmit={handleSubmit}
    >
      {({ isSubmitting, status, errors, touched }) => {
        const invalid = Boolean(touched.reason && errors.reason);
        return (
          <Modal
            isOpen={isOpen}
            onClose={onClose}
            closeDisabled={isSubmitting}
            tone="brand"
            title={willActivate ? "Activar programa" : "Desactivar programa"}
            description={program.name}
          >
            <Form noValidate className="space-y-4">
              <p className="text-sm text-muted">
                {willActivate
                  ? "El programa volverá a estar disponible para vincular nuevos beneficiarios."
                  : `El programa dejará de admitir nuevos beneficiarios. Los ${program.beneficiaryCount.toLocaleString("es-CO")} beneficiarios vinculados se conservan.`}
              </p>

              {status && (
                <p role="alert" className="rounded-[10px] border border-risk-high/30 bg-risk-high/10 px-4 py-2.5 text-sm text-risk-high">
                  {status}
                </p>
              )}

              <div>
                <label htmlFor="program-status-reason" className={labelClassName}>
                  Motivo <span aria-hidden="true" className="text-risk-high">*</span>
                </label>
                <Field
                  as="textarea"
                  id="program-status-reason"
                  name="reason"
                  rows={3}
                  maxLength={PROGRAM_REASON_MAX}
                  placeholder="Describe brevemente el motivo del cambio de estado..."
                  aria-required="true"
                  aria-invalid={invalid}
                  aria-describedby={invalid ? "program-status-reason-error" : undefined}
                  className={inputClassName}
                />
                <ErrorMessage id="program-status-reason-error" name="reason" component="p" className={errorClassName} />
              </div>

              <div className={footerClassName}>
                <button type="button" onClick={onClose} disabled={isSubmitting} className={cancelButtonClassName}>
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={primaryButtonClassName}
                >
                  {isSubmitting ? "Guardando..." : willActivate ? "Activar programa" : "Desactivar programa"}
                </button>
              </div>
            </Form>
          </Modal>
        );
      }}
    </Formik>
  );
}
