/**
 * User-facing bulk import template (HU-06): row 1 holds these Spanish
 * headers in this order, and the IES is named by its NIT. The files in public/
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
  programId: "ID del programa",
  currentSemester: "Semestre actual",
  admissionDate: "Fecha de ingreso",
  cohortYear: "Año de cohorte",
};

/** Row 1 of the template, in template order. */
export const IMPORT_HEADER_ROW: readonly string[] = IMPORT_COLUMNS.map((column) => IMPORT_FIELD_LABELS[column]);

const apiHeaders = new Map(IMPORT_COLUMNS.map(key => [
  IMPORT_FIELD_LABELS[key], key === "iesTaxId" ? "iesId" : key,
] as const));

/** Only translate labels from the public template. Legacy files already contain IDs. */
export function apiImportHeader(label: string) {
  return apiHeaders.get(label.trim());
}

/** Columns formatted as text in Excel, so leading zeros are kept. */
export const IMPORT_TEXT_COLUMNS: readonly ImportColumn[] = [
  "fullName", "documentNumber", "email", "phone", "originSchool", "iesTaxId", "programId",
];

/** Label of an error field; `null` means the whole row. */
export function importFieldLabel(field: string | null): string {
  if (field === "iesId") return IMPORT_FIELD_LABELS.iesTaxId;
  if (field === null) return "Fila completa";
  return IMPORT_FIELD_LABELS[field] ?? field;
}
