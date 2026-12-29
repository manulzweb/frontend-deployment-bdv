import { FormMemory } from "~/shared/components/FormMemory";
import { forgetDraft } from "~/shared/draftMemory";
import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { Field, Form, Formik } from "formik";
import { toast } from "sonner";
import { Button } from "~/shared/ui/primitives";
import { studentEditSchema } from "../schemas/beneficiarySchema";
import { studentService } from "../services/studentService";
import type { Student, StudentUpdatePayload } from "../types/student.types";
import { errorText, fieldConflict } from "../utils/errors";
import { FormField } from "./FormField";

type EditValues = Required<StudentUpdatePayload>;
const EDITABLE = ["fullName", "email", "phone", "originSchool", "admissionDate"] as const;

/** Personal data the backend lets us edit (HU-06). Only changed fields travel in the PATCH. */
export function StudentEditForm({ student, onSaved, onCancel, onBusyChange }: {
  student: Student;
  onSaved: (student: Student) => void;
  onCancel: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const submitOnce = useSingleSubmission();
  const memoryKey = `student-edit:${student.id}`;
  const initialValues: EditValues = {
    fullName: student.fullName,
    email: student.email,
    phone: student.phone,
    sex: student.sex ?? "NOT_REPORTED",
    originSchool: student.originSchool,
    admissionDate: student.admissionDate,
  };

  return (
    <Formik<EditValues>
      initialValues={initialValues}
      validationSchema={studentEditSchema}
      onSubmit={(values, helpers) => submitOnce(async () => {
        const payload: StudentUpdatePayload = {};
        for (const key of EDITABLE) {
          const value = values[key].trim();
          if (value !== initialValues[key]) payload[key] = value;
        }
        if (values.sex !== initialValues.sex) payload.sex = values.sex;
        if (Object.keys(payload).length === 0) { onCancel(); return; }
        onBusyChange(true);
        try {
          const updated = await studentService.update(student.id, payload);
          forgetDraft(memoryKey);
          toast.success("Datos actualizados");
          onSaved(updated);
        } catch (error) {
          const conflict = fieldConflict(error);
          if (conflict?.field === "email") helpers.setFieldError("email", conflict.message);
          else toast.error(errorText(error, "No se pudieron guardar los cambios."));
        } finally {
          onBusyChange(false);
        }
      })}
    >
      {({ isSubmitting, dirty }) => (
        <Form noValidate className="grid gap-4">
          <FormMemory name={memoryKey} />
          <div className="surface grid gap-4 p-4 sm:p-5">
            <FormField name="fullName" label="Nombre completo" autoComplete="name" maxLength={150} />
            <FormField name="email" label="Correo electrónico" type="email" inputMode="email" autoComplete="email" maxLength={254} />
            <FormField name="phone" label="Teléfono" type="tel" inputMode="tel" autoComplete="tel" maxLength={16}
              hint="Entre 7 y 15 dígitos; puede iniciar con +." />
            <label className="grid gap-1.5 text-sm font-semibold text-ink" htmlFor="edit-sex">Sexo
              <Field as="select" id="edit-sex" name="sex" className="input">
                <option value="FEMALE">Femenino</option><option value="MALE">Masculino</option>
                <option value="OTHER">Otro</option><option value="NOT_REPORTED">Sin informar</option>
              </Field>
            </label>
            <FormField name="originSchool" label="Colegio de procedencia" maxLength={200} />
            <FormField name="admissionDate" label="Fecha de ingreso" type="date" />
          </div>
          <p className="px-1 text-[13px] text-muted">El documento, la institución, el programa y el semestre no se pueden editar.</p>
          <div className="flex flex-col-reverse gap-2 pb-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => { forgetDraft(memoryKey); onCancel(); }} disabled={isSubmitting}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting || !dirty}>{isSubmitting ? "Guardando…" : "Guardar cambios"}</Button>
          </div>
        </Form>
      )}
    </Formik>
  );
}
