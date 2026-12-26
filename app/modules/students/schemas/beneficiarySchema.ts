import { MANUAL_CHANGES, STUDENT_STATUSES } from "../constants/status";
import * as Yup from "yup";

/** Patterns and limits mirror `POST /beneficiaries` and `PATCH /beneficiaries/{id}` in openapi.json. */
const EMAIL_PATTERN = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const isCalendarDay = (value: string | undefined) => {
  if (!value || !DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

export const personalFields = {
  fullName: Yup.string().trim().required("Escribe el nombre completo.").max(150, "Máximo 150 caracteres."),
  email: Yup.string().trim().required("Escribe el correo electrónico.").max(254, "Máximo 254 caracteres.")
    .matches(EMAIL_PATTERN, "Escribe un correo válido, por ejemplo nombre@correo.com."),
  phone: Yup.string().trim().required("Escribe el teléfono.")
    .matches(PHONE_PATTERN, "Usa entre 7 y 15 dígitos, sin espacios; puede iniciar con +."),
  sex: Yup.string().oneOf(["FEMALE", "MALE", "OTHER", "NOT_REPORTED"], "Selecciona una opción válida.").required("Selecciona el sexo."),
  originSchool: Yup.string().trim().required("Escribe el colegio de procedencia.").max(200, "Máximo 200 caracteres."),
  admissionDate: Yup.string().required("Selecciona la fecha de ingreso.")
    .test("calendar-day", "Selecciona una fecha válida.", isCalendarDay),
};

export const studentEditSchema = Yup.object(personalFields);

/** Registration: the semester limit depends on the chosen program (`durationSemesters`). */
export const registrationSchema = (maxSemester: number | undefined) => Yup.object({
  ...personalFields,
  documentNumber: Yup.string().trim().required("Escribe el número de documento.").max(30, "Máximo 30 caracteres."),
  iesId: Yup.string().required("Selecciona la institución."),
  programId: Yup.string().required("Selecciona el programa académico."),
  currentSemester: Yup.number().typeError("Escribe un número.").required("Escribe el semestre actual.")
    .integer("Usa un número entero.").min(1, "El semestre mínimo es 1.")
    .max(maxSemester ?? Number.MAX_SAFE_INTEGER, maxSemester ? `El programa tiene ${maxSemester} semestres.` : "Semestre no válido."),
  cohortYear: Yup.number().typeError("Escribe un año.").required("Escribe el año de convocatoria.")
    .integer("Usa un año de cuatro cifras.").min(1900, "Usa un año entre 1900 y 9999.").max(9999, "Usa un año entre 1900 y 9999."),
});

export const statusChangeSchema = Yup.object({
  status: Yup.string().oneOf(STUDENT_STATUSES, "Selecciona un estado válido.").required("Elige el nuevo estado."),
  cause: Yup.string().test("cause", "La causa no corresponde al estado.", function (cause) {
    return MANUAL_CHANGES.some(option => option.status === this.parent.status && option.cause === cause);
  }),
  effectiveDate: Yup.string().required("Selecciona la fecha efectiva.")
    .test("calendar-day", "Selecciona una fecha válida.", isCalendarDay),
  reason: Yup.string().trim().required("Escribe el motivo del cambio.").max(500, "Máximo 500 caracteres."),
});
