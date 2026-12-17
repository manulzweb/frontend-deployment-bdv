import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Form, Formik } from "formik";
import { FormToast, toast } from "~/shared/ui/BecasToast";
import { ApiError } from "~/shared/api/httpClient";
import { BottomSheet } from "~/shared/ui/Sheet";
import { Button } from "~/shared/ui/primitives";
import { requestError } from "../hooks/useDirectory";
import { invalidateInstitutions } from "../hooks/useInstitutions";
import { institutionValidationSchema } from "../schemas/institutionSchema";
import { institutionService } from "../services/institutionService";
import type { Institution } from "../types/institution.types";
import { toFormValues, toPayload } from "../utils/contact";
import { FormField } from "./Directory";

export function InstitutionFormModal({ institution, onSaved, onClose }: {
  institution: Institution | null; onSaved: (ies: Institution) => void; onClose: () => void;
}) {
  const submitOnce = useSingleSubmission();
  const title = institution ? "Editar institución" : "Nueva institución";
  return <Formik initialValues={toFormValues(institution)} validationSchema={institutionValidationSchema}
    onSubmit={(values, helpers) => submitOnce(async () => {
      const body = toPayload(values);
      try {
        const saved = institution
          ? await institutionService.update(institution.id, { ...body, reason: values.reason.trim() || null })
          : await institutionService.create(body);
        invalidateInstitutions();
        toast.success(institution ? "Institución actualizada" : "Institución creada");
        onSaved(saved);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && /duplic|already exists|ya existe/i.test(error.message)) helpers.setFieldError("taxId", "Ya existe una institución con este NIT.");
        else helpers.setStatus(requestError(error, "No pudimos guardar la institución. Revisa los datos e intenta de nuevo."));
      }
    })}>
    {({ isSubmitting, status, setStatus, dirty }) => <BottomSheet open title={title}
      onOpenChange={open => { if (!open && !isSubmitting) onClose(); }}
      description={!institution ? "La institución se crea en borrador. Para activarla se requiere un modelo publicado." : undefined}>
      <Form noValidate className="grid gap-4">
        <FormField name="name" label="Nombre de la institución" required />
        <FormField name="taxId" label="NIT" required />
        <p className="section-label">Contacto opcional</p>
        <FormField name="contactName" label="Persona de contacto" />
        <FormField name="email" type="email" label="Correo electrónico" />
        <FormField name="phone" type="tel" label="Teléfono" />
        <FormField name="address" label="Dirección" />
        <FormField name="website" type="url" label="Sitio web" />
        {institution && <FormField name="reason" label="Motivo del cambio (opcional)" />}
        {status && <FormToast message={status} onClose={() => setStatus(undefined)} />}
        <Button type="submit" disabled={isSubmitting || !dirty}>{isSubmitting ? "Guardando…" : institution ? "Guardar cambios" : "Crear institución"}</Button>
      </Form>
    </BottomSheet>}
  </Formik>;
}
