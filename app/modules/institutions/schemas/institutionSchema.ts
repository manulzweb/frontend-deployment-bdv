import * as Yup from "yup";

/** Limits mirror the backend `createIesSchema`. */
export const institutionValidationSchema = Yup.object({
  name: Yup.string()
    .trim()
    .min(3, "El nombre debe tener al menos 3 caracteres")
    .max(200, "El nombre no puede superar 200 caracteres")
    .required("El nombre de la institución es obligatorio"),
  taxId: Yup.string()
    .trim()
    .matches(/^[0-9-]+$/, "El NIT solo puede contener números y guiones")
    .max(30, "El NIT no puede superar 30 caracteres")
    .required("El NIT es obligatorio"),
  contactName: Yup.string().trim().max(150, "Máximo 150 caracteres"),
  email: Yup.string().trim().email("Ingresa un correo válido"),
  phone: Yup.string().trim().max(30, "Máximo 30 caracteres"),
  address: Yup.string().trim().max(200, "Máximo 200 caracteres"),
  website: Yup.string()
    .trim()
    .url("Ingresa una URL válida, con http:// o https://"),
  // Optional: the backend does not store it on the IES (see HU-03).
  gradingModelType: Yup.string().oneOf(
    ["", "WEIGHTED_CUTS", "ACCUMULATED_CUTS", "PROGRESS_PERCENTAGE", "SINGLE_FINAL_GRADE"],
    "Selecciona un tipo de calificación válido",
  ),
});
