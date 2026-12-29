import { FormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useId } from "react";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Form, Formik } from "formik";
import { toast } from "sonner";
import { ApiError } from "~/shared/api/httpClient";
import { Modal } from "~/shared/components/Modal";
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
  const formId = useId();
  const submitOnce = useSingleSubmission();
  const memoryKey = `institution:${institution?.id ?? "new"}`;
  const title = institution ? "Editar institución" : "Nueva institución";
  return <Formik initialValues={toFormValues(institution)} validationSchema={institutionValidationSchema}
    onSubmit={(values, helpers) => submitOnce(async () => {
      const body = toPayload(values);
      try {
        const saved = institution
          ? await institutionService.update(institution.id, { ...body, reason: values.reason.trim() || null })
          : await institutionService.create(body);
        forgetDraft(memoryKey);
        invalidateInstitutions();
        toast.success(institution ? "Institución actualizada" : "Institución creada");
        onSaved(saved);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && /duplic|already exists|ya existe/i.test(error.message)) helpers.setFieldError("taxId", "Ya existe una institución con este NIT.");
        else toast.error(requestError(error, "No pudimos guardar la institución. Revisa los datos e intenta de nuevo."));
      }
    })}>
    {({ isSubmitting, dirty }) => <Modal isOpen size="3xl" closeDisabled={isSubmitting} title={title}
      onClose={() => { if (!isSubmitting) onClose(); }}
      description={!institution ? "La institución se crea en borrador. Para activarla se requiere un modelo publicado." : undefined}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" disabled={isSubmitting} onClick={() => { forgetDraft(memoryKey); onClose(); }}>Cancelar</Button>
          <Button type="submit" form={formId} className="w-full sm:w-auto" disabled={isSubmitting || !dirty}>
            {isSubmitting ? "Guardando…" : institution ? "Guardar cambios" : "Crear institución"}
          </Button>
        </div>
      }>
      <Form id={formId} noValidate className="grid gap-4">
        <FormMemory name={memoryKey} />
        <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <FormField name="name" label="Nombre de la institución" required />
          <FormField name="taxId" label="NIT" required />
        </div>
        <fieldset className="grid gap-3.5 rounded-[18px] border border-line bg-surface-2 p-4">
          <legend className="contents">
            <span className="block text-[12px] font-semibold tracking-wide text-muted uppercase">Contacto opcional</span>
          </legend>
          <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">
            <FormField name="contactName" label="Persona de contacto" />
            <FormField name="email" type="email" label="Correo electrónico" />
            <FormField name="phone" type="tel" label="Teléfono" className="sm:col-span-2 md:col-span-1" />
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <FormField name="address" label="Dirección" />
            <FormField name="website" type="url" label="Sitio web" />
          </div>
        </fieldset>
        {institution && <FormField name="reason" label="Motivo del cambio (opcional)" />}
      </Form>
    </Modal>}
  </Formik>;
}
