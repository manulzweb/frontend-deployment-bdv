import { useSingleSubmission } from "~/shared/useSingleSubmission";
import { FormToast } from "~/shared/ui/BecasToast";
import { Form, Formik, useField, useFormikContext, type FormikHelpers } from "formik";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, type ReactNode } from "react";
import { ValidationError } from "yup";
import type { Institution } from "~/modules/institutions/types/institution.types";
import { duration, easeOut } from "~/shared/motion";
import { Button, FormSection } from "~/shared/ui/primitives";
import { loadPrograms, usePrograms } from "../hooks/usePrograms";
import { registrationSchema } from "../schemas/beneficiarySchema";
import { beneficiaryService, type Registration } from "../services/beneficiaryService";
import type { Student } from "../types/student.types";
import { errorText, fieldConflict } from "../utils/errors";
import { FormField } from "./FormField";

interface RegistrationValues {
  iesId: string;
  programId: string;
  fullName: string;
  documentNumber: string;
  email: string;
  phone: string;
  sex: "FEMALE" | "MALE" | "OTHER" | "NOT_REPORTED";
  originSchool: string;
  currentSemester: number | "";
  admissionDate: string;
  cohortYear: number | "";
}

const emptyPerson = {
  fullName: "", documentNumber: "", email: "", phone: "", originSchool: "",
  sex: "NOT_REPORTED" as const,
  currentSemester: 1 as number | "", admissionDate: "",
};

function SelectField({ name, label, hint, disabled, children, onChange }: {
  name: "iesId" | "programId" | "sex"; label: string; hint?: string; disabled?: boolean; children: ReactNode;
  onChange?: (value: string) => void;
}) {
  const [field, meta, helpers] = useField<string>(name);
  const invalid = Boolean(meta.touched && meta.error);
  return (
    <div>
      <label htmlFor={name} className="field-label">{label}</label>
      <select {...field} id={name} className="input" disabled={disabled}
        aria-invalid={invalid} aria-describedby={invalid ? `${name}-error` : hint ? `${name}-hint` : undefined}
        onChange={(event) => { void helpers.setValue(event.target.value); onChange?.(event.target.value); }}>
        {children}
      </select>
      {invalid ? <p id={`${name}-error`} className="field-error">{meta.error}</p>
        : hint && <p id={`${name}-hint`} className="field-hint">{hint}</p>}
    </div>
  );
}

/** Institution → program: the program list depends on the IES (`GET /programs?iesId=`). */
function PlacementSection({ institutions, scopeIesId, institutionName }: {
  institutions: Institution[]; scopeIesId: string | null; institutionName: (id: string) => string;
}) {
  const { values, setFieldValue, setFieldTouched } = useFormikContext<RegistrationValues>();
  const { programs, loading, error } = usePrograms(values.iesId, Boolean(values.iesId));
  const active = programs.filter((program) => program.active);

  return (
    <FormSection title="Institución y programa" description="Define dónde estudia el beneficiario.">
      {scopeIesId ? (
        <div>
          <p className="field-label">Institución (IES)</p>
          <p className="text-[16px] text-ink">{institutionName(scopeIesId)}</p>
        </div>
      ) : (
        <SelectField name="iesId" label="Institución (IES)"
          onChange={() => { void setFieldValue("programId", ""); void setFieldTouched("programId", false, false); }}>
          <option value="">Selecciona una institución</option>
          {institutions.map((ies) => <option key={ies.id} value={ies.id}>{ies.name}</option>)}
        </SelectField>
      )}
      <SelectField name="programId" label="Programa académico" disabled={!values.iesId || loading || active.length === 0}
        hint={error || (!values.iesId ? "Elige primero la institución." : !loading && active.length === 0 ? "Esta institución no tiene programas activos." : undefined)}>
        <option value="">{loading ? "Cargando programas…" : "Selecciona un programa"}</option>
        {active.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
      </SelectField>
    </FormSection>
  );
}

/**
 * Registration of one beneficiary (`POST /beneficiaries`), disclosed step by step:
 * placement first, then the person and their admission. Inline validation mirrors the contract.
 */
export function BeneficiaryForm({ institutions, scopeIesId, institutionName, onSaved }: {
  institutions: Institution[];
  /** IES of an operator with IES scope: fixed, not chosen. */
  scopeIesId: string | null;
  institutionName: (id: string) => string;
  onSaved: (student: Student) => void;
}) {
  const submitOnce = useSingleSubmission();
  const initialValues: RegistrationValues = useMemo(() => ({
    iesId: scopeIesId ?? "",
    programId: "",
    ...emptyPerson,
    cohortYear: new Date().getFullYear(),
  }), [scopeIesId]);

  return (
    <Formik<RegistrationValues>
      initialValues={initialValues}
      enableReinitialize
      validate={async (values) => {
        // The semester limit is the chosen program's duration (cached catalog, no extra request).
        const programs = values.iesId ? await loadPrograms(values.iesId).catch(() => []) : [];
        const maxSemester = programs.find((program) => program.id === values.programId)?.durationSemesters;
        try {
          await registrationSchema(maxSemester).validate(values, { abortEarly: false });
          return {};
        } catch (error) {
          const errors: Record<string, string> = {};
          if (error instanceof ValidationError) {
            for (const issue of error.inner) if (issue.path && !errors[issue.path]) errors[issue.path] = issue.message;
          }
          return errors;
        }
      }}
      onSubmit={(values, helpers: FormikHelpers<RegistrationValues>) => submitOnce(async () => {
        helpers.setStatus(undefined);
        const data: Registration = {
          fullName: values.fullName.trim(),
          documentNumber: values.documentNumber.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          sex: values.sex,
          originSchool: values.originSchool.trim(),
          iesId: values.iesId,
          programId: values.programId,
          currentSemester: Number(values.currentSemester),
          admissionDate: values.admissionDate,
          cohortYear: Number(values.cohortYear),
        };
        try {
          const created = await beneficiaryService.create(data);
          // Keep the placement and cohort: consecutive registrations usually share them.
          helpers.resetForm({ values: { ...values, ...emptyPerson } });
          onSaved(created);
        } catch (error) {
          const conflict = fieldConflict(error);
          if (conflict) helpers.setFieldError(conflict.field, conflict.message);
          else helpers.setStatus(errorText(error, "No se pudo registrar el beneficiario."));
        }
      })}
    >
      {({ values, isSubmitting, status, setStatus }) => (
        <Form noValidate className="grid max-w-[760px] gap-5">
          <fieldset disabled={isSubmitting} className="contents">
            <PlacementSection institutions={institutions} scopeIesId={scopeIesId} institutionName={institutionName} />
            <AnimatePresence initial={false}>
              {values.programId && (
                <motion.div key="person" className="grid gap-5"
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  transition={{ duration: duration.medium, ease: easeOut }}>
                  <FormSection title="Datos personales">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField name="fullName" label="Nombre completo" autoComplete="off" maxLength={150} className="sm:col-span-2" />
                      <FormField name="documentNumber" label="Número de documento" inputMode="numeric" autoComplete="off" maxLength={30} />
                      <FormField name="phone" label="Teléfono" type="tel" inputMode="tel" maxLength={16} hint="Entre 7 y 15 dígitos; puede iniciar con +." />
                      <SelectField name="sex" label="Sexo">
                        <option value="FEMALE">Femenino</option><option value="MALE">Masculino</option>
                        <option value="OTHER">Otro</option><option value="NOT_REPORTED">Sin informar</option>
                      </SelectField>
                      <FormField name="email" label="Correo electrónico" type="email" inputMode="email" autoComplete="off" maxLength={254} className="sm:col-span-2" />
                      <FormField name="originSchool" label="Colegio de procedencia" maxLength={200} className="sm:col-span-2" />
                    </div>
                  </FormSection>
                  <FormSection title="Ingreso al programa">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <FormField name="currentSemester" label="Semestre actual" type="number" inputMode="numeric" min={1} />
                      <FormField name="admissionDate" label="Fecha de ingreso" type="date" />
                      <FormField name="cohortYear" label="Convocatoria" type="number" inputMode="numeric" min={1900} max={9999} hint="Año de la convocatoria." />
                    </div>
                  </FormSection>
                </motion.div>
              )}
            </AnimatePresence>
          </fieldset>
          {status && <FormToast message={status} onClose={() => setStatus(undefined)} />}
          {values.programId && (
            <div className="flex justify-end">
              <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
                {isSubmitting ? "Registrando…" : "Registrar beneficiario"}
              </Button>
            </div>
          )}
        </Form>
      )}
    </Formik>
  );
}
