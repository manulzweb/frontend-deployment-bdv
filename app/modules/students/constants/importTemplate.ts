/**
 * User-facing bulk import template (HU-06): row 1 holds these Spanish
 * headers in this order. The IES is named by its NIT and the program by its name:
 * the backend finds both, so the file is sent as the user filled it. The files in public/
 * are generated from the same list by scripts/generate-import-templates.mjs.
 */
export const IMPORT_COLUMNS = [
  "fullName",
  "documentNumber",
  "email",
  "phone",
  "originSchool",
  "iesTaxId",
  "programId",
  "currentSemester",
  "admissionDate",
  "cohortYear",
] as const;

export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

/** `rejected[].errors[].field` (English) → header the user sees. */
export const IMPORT_FIELD_LABELS: Record<string, string> = {
  fullName: "Nombre completo",
  documentNumber: "Número de documento",
  email: "Correo electrónico",
  phone: "Teléfono",
  originSchool: "Colegio de procedencia",
  iesTaxId: "NIT de la IES",
  programId: "Nombre del programa",
  currentSemester: "Semestre actual",
  admissionDate: "Fecha de ingreso",
  cohortYear: "Año de cohorte",
};

/** Row 1 of the template, in template order. */
export const IMPORT_HEADER_ROW: readonly string[] = IMPORT_COLUMNS.map((column) => IMPORT_FIELD_LABELS[column]);

/** Columns formatted as text in Excel, so leading zeros are kept. */
export const IMPORT_TEXT_COLUMNS: readonly ImportColumn[] = [
  "fullName", "documentNumber", "email", "phone", "originSchool", "iesTaxId", "programId",
];

/** Label of an error field; `null` means the whole row. */
export function importFieldLabel(field: string | null): string {
  if (field === "iesId") return IMPORT_FIELD_LABELS.iesTaxId;
  // Optional column of the backend template.
  if (field === "sex") return "Sexo";
  if (field === null) return "Fila completa";
  return IMPORT_FIELD_LABELS[field] ?? field;
}
