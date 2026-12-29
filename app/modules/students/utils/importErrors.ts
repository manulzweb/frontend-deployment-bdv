import { ApiError } from "~/shared/api/httpClient";
import { importFieldLabel } from "../constants/importTemplate";
import type { ImportRejectionReason } from "../services/beneficiaryService";
import { errorText } from "./errors";

/** What each column expects. It answers any message without a translation of its own, so none is shown in English. */
const FIELD_HINTS: Record<string, string> = {
  fullName: "Escribe el nombre completo, de máximo 150 caracteres.",
  documentNumber: "Escribe el número de documento, de máximo 30 caracteres.",
  email: "Escribe un correo electrónico válido, por ejemplo nombre@correo.com.",
  phone: "Escribe un teléfono de 7 a 15 dígitos, sin espacios ni guiones.",
  sex: "Usa Femenino, Masculino, Otro o No reportado.",
  originSchool: "Escribe el colegio de procedencia, de máximo 200 caracteres.",
  iesId: "Escribe el NIT de la IES como aparece en Instituciones.",
  programId: "Escribe el nombre del programa como aparece en Instituciones.",
  currentSemester: "Escribe el semestre con un número entero, desde 1.",
  admissionDate: "Escribe la fecha como AAAA-MM-DD, por ejemplo 2026-01-19.",
  cohortYear: "Escribe el año de cohorte con cuatro cifras, por ejemplo 2026.",
};

type Translation = readonly [RegExp, string | ((match: RegExpMatchArray) => string)];

/** Messages of `rejected[].errors[]` (backend: `beneficiary-import.validator.ts` and `beneficiary.errors.ts`). */
const ROW_MESSAGES: readonly Translation[] = [
  [/document number is already registered/i, "Este número de documento ya está registrado."],
  [/email is already registered|email.*in use/i, "Este correo electrónico ya está registrado."],
  [/document number is repeated: row (\d+)/i, ([, row]) => `Este número de documento está repetido: ya aparece en la fila ${row}.`],
  [/email is repeated: row (\d+)/i, ([, row]) => `Este correo electrónico está repetido: ya aparece en la fila ${row}.`],
  [/^Institution not found/i, "No hay una IES disponible con ese NIT. Revisa que esté escrito como aparece en Instituciones."],
  [/^IES ".*" is not ready/i, "La institución aún no está lista para registrar beneficiarios. Inténtalo más tarde."],
  [/^IES ".*" is inactive/i, "La institución está inactiva."],
  [/^Program name must identify exactly one program/i, "No hay un único programa con ese nombre en la institución. Escríbelo como aparece en Instituciones."],
  [/^Program ".*" is inactive/i, "El programa está inactivo y no admite beneficiarios nuevos."],
  [/^Program .*(?:not found|does not exist)/i, "El programa no pertenece a la institución indicada o no está disponible."],
  [/^Semester (\d+) exceeds the program duration of (\d+)/i, ([, semester, duration]) => `El semestre ${semester} supera la duración del programa, que es de ${duration} semestres.`],
  [/^Column ([A-Z]+) is not part of the template/i, ([, column]) => `La columna ${column} no hace parte de la plantilla. Borra su contenido.`],
  [/^Formulas are not allowed/i, "La celda tiene una fórmula. Escribe el valor directamente."],
  [/^The cell does not hold a valid value/i, "La celda tiene un error de Excel. Escribe el valor de nuevo."],
  [/^Must be entered as text/i, "Escribe este dato como texto, no como número."],
  [/^Must be a date without time/i, "Escribe solo la fecha, sin hora, por ejemplo 2026-01-19."],
];

/** Messages of a refused workbook (backend: `xlsx-reader.ts`, `xml-scanner.ts` and the headers of the validator). */
const FILE_MESSAGES: readonly Translation[] = [
  [/has no data rows/i, "La plantilla no tiene filas con datos."],
  [/^Row 1 must contain the template headers/i, "La primera fila debe tener los encabezados de la plantilla."],
  [/^The file is empty/i, "El archivo está vacío."],
  [/exceeds the maximum of \d+ data rows/i, "El archivo supera las 1.000 filas permitidas. Divídelo en varios archivos."],
  [/exceeds the maximum size|too large once uncompressed|too many (?:cells|texts|parts)/i, "El archivo es demasiado grande. Divídelo en varios archivos."],
  [/uses more than \d+ columns/i, "El archivo tiene más columnas que la plantilla. Borra las que sobran."],
  [/^Macro-enabled workbooks/i, "El archivo tiene macros. Guárdalo como libro de Excel .xlsx sin macros."],
  [/^Only \.xlsx workbooks/i, "El archivo debe ser un libro de Excel .xlsx."],
];

const UNREADABLE_FILE = "No se pudo leer el Excel. Revisa el archivo o descarga de nuevo la plantilla.";

function translate(messages: readonly Translation[], message: string): string | undefined {
  for (const [pattern, text] of messages) {
    const match = message.match(pattern);
    if (match) return typeof text === "string" ? text : text(match);
  }
}

/** Problems of the header row, which the backend joins in one message. */
function headerProblems(message: string): string {
  const unknown = [...message.matchAll(/Column ([A-Z]+) has an unknown header/g)].map((match) => match[1]);
  const repeated = [...message.matchAll(/The header "([^"]+)" is repeated/g)].map((match) => importFieldLabel(match[1]));
  const missing = message.match(/Missing headers: ([\w, ]+)/)?.[1].split(", ").map(importFieldLabel) ?? [];
  const problems = [
    missing.length > 0 && `Faltan estos encabezados: ${missing.join(", ")}.`,
    unknown.length > 0 && `No se reconoce el encabezado de estas columnas: ${unknown.join(", ")}.`,
    repeated.length > 0 && `Estos encabezados están repetidos: ${repeated.join(", ")}.`,
  ].filter(Boolean);
  return problems.length > 0 ? `${problems.join(" ")} Usa la plantilla sin cambiar la primera fila.` : "";
}

/** Reason of a rejected row, always in Spanish. */
export function describeImportError(reason: ImportRejectionReason | undefined, field: string | null, message: string): string {
  const known = translate(ROW_MESSAGES, message);
  if (known) return known;
  const hint = field ? FIELD_HINTS[field] : undefined;
  if (hint && /received undefined/i.test(message)) return `Falta este dato. ${hint}`;
  return hint ?? (reason === "NOT_FOUND" ? "La institución o el programa no están disponibles." : "Revisa los datos de esta fila.");
}

/** Why the whole workbook was refused, always in Spanish. */
export function describeWorkbookError(cause: unknown, fallback: string): string {
  if (!(cause instanceof ApiError)) return errorText(cause, fallback);
  if (cause.status === 400) return translate(FILE_MESSAGES, cause.message) || headerProblems(cause.message) || UNREADABLE_FILE;
  if (cause.status === 413) return "El archivo supera el máximo de 2 MB.";
  if (cause.status === 429) return "Hay otras cargas en curso. Espera 30 segundos e inténtalo de nuevo.";
  if (cause.status >= 500) return fallback;
  return errorText(cause, fallback);
}
