import * as Yup from "yup";

export const institutionValidationSchema = Yup.object({
  name: Yup.string()
    .trim()
    .min(3, "El nombre debe tener al menos 3 caracteres")
    .required("El nombre de la institución es obligatorio"),
  nit: Yup.string()
    .trim()
    .matches(/^[0-9-]+$/, "El NIT solo puede contener números y guiones")
    .required("El NIT es obligatorio"),
  contact: Yup.string()
    .trim()
    .required("La información de contacto es obligatoria"),
  gradingModelType: Yup.string()
    .oneOf(
      [
        "WEIGHTED_CUTS",
        "ACCUMULATED_CUTS",
        "PROGRESS_PERCENTAGE",
        "SINGLE_FINAL_GRADE",
      ],
      "Selecciona un tipo de calificación válido"
    )
    .required("El tipo de calificación es obligatorio"),
});