import * as Yup from "yup";
import type { InstitutionStatus } from "../types/institution.types";

// Límites de POST y PATCH de instituciones en OpenAPI.
export const institutionValidationSchema = Yup.object({
  name: Yup.string()
    .trim()
    .max(200, "El nombre no puede superar 200 caracteres")
    .required("El nombre de la institución es obligatorio"),
  taxId: Yup.string()
    .trim()
    .matches(/^[A-Za-z0-9][A-Za-z0-9.-]*$/, "El NIT debe empezar con una letra o número y solo admite letras, números, puntos y guiones.")
    .max(30, "El NIT no puede superar 30 caracteres")
    .required("El NIT es obligatorio"),
  contactName: Yup.string().trim().max(150, "Máximo 150 caracteres"),
  email: Yup.string().trim().matches(
    /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/,
    { message: "Ingresa un correo válido", excludeEmptyString: true },
  ),
  phone: Yup.string().trim().max(30, "Máximo 30 caracteres"),
  address: Yup.string().trim().max(200, "Máximo 200 caracteres"),
  reason: Yup.string().trim().max(500, "Máximo 500 caracteres"),
  website: Yup.string()
    .trim()
    .url("Ingresa una URL válida, con http:// o https://"),
  status: Yup.mixed<InstitutionStatus>()
    .oneOf(["DRAFT", "ACTIVE", "INACTIVE"], "Selecciona un estado válido")
    .required("El estado es obligatorio"),
});

