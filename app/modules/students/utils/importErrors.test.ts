import { describe, expect, it } from "vitest";
import { ApiError } from "~/shared/api/httpClient";
import { describeImportError, describeWorkbookError } from "./importErrors";

describe("errores de una fila", () => {
  it.each([
    ["DUPLICATE_IN_FILE", "documentNumber", "The document number is repeated: row 12 already uses it.", "Este número de documento está repetido: ya aparece en la fila 12."],
    ["DUPLICATE_IN_FILE", "email", "The email is repeated: row 7 already uses it.", "Este correo electrónico está repetido: ya aparece en la fila 7."],
    ["EMAIL_IN_USE", "email", "An account with this email is already registered.", "Este correo electrónico ya está registrado."],
    ["INVALID_ROW", "currentSemester", "Semester 99 exceeds the program duration of 10 semesters.", "El semestre 99 supera la duración del programa, que es de 10 semestres."],
    ["NOT_FOUND", "programId", "Program \"bdv-1\" is inactive.", "El programa está inactivo y no admite beneficiarios nuevos."],
    ["INVALID_ROW", null, "Column L is not part of the template.", "La columna L no hace parte de la plantilla. Borra su contenido."],
    ["INVALID_ROW", "fullName", "Formulas are not allowed.", "La celda tiene una fórmula. Escribe el valor directamente."],
  ] as const)("%s en %s", (reason, field, message, expected) => {
    expect(describeImportError(reason, field, message)).toBe(expected);
  });

  it("explica qué espera la columna cuando el dato falta o no es válido", () => {
    expect(describeImportError("INVALID_ROW", "fullName", "Invalid input: expected string, received undefined"))
      .toBe("Falta este dato. Escribe el nombre completo, de máximo 150 caracteres.");
    expect(describeImportError("INVALID_ROW", "phone", "Invalid string: must match pattern /^\\+?[0-9]{7,15}$/"))
      .toBe("Escribe un teléfono de 7 a 15 dígitos, sin espacios ni guiones.");
  });

  it("nunca muestra un mensaje desconocido en inglés", () => {
    expect(describeImportError("INVALID_ROW", "cohortYear", "Some new backend message")).toContain("año de cohorte");
    expect(describeImportError("INVALID_ROW", null, "Some new backend message")).toBe("Revisa los datos de esta fila.");
  });
});

describe("errores del archivo", () => {
  const refused = (status: number, message: string) => describeWorkbookError(new ApiError(status, message), "No se pudo.");

  it("nombra los encabezados con el texto de la plantilla", () => {
    expect(refused(400, 'Column K has an unknown header. The header "iesId" is repeated. Missing headers: programId, cohortYear.')).toBe(
      "Faltan estos encabezados: Nombre del programa, Año de cohorte. No se reconoce el encabezado de estas columnas: K. " +
      "Estos encabezados están repetidos: NIT de la IES. Usa la plantilla sin cambiar la primera fila.",
    );
  });

  it.each([
    [400, "The workbook has no data rows.", "La plantilla no tiene filas con datos."],
    [400, "The workbook exceeds the maximum of 1000 data rows.", "El archivo supera las 1.000 filas permitidas. Divídelo en varios archivos."],
    [400, "The file is not a valid XLSX workbook.", "No se pudo leer el Excel. Revisa el archivo o descarga de nuevo la plantilla."],
    [400, "Some new backend message", "No se pudo leer el Excel. Revisa el archivo o descarga de nuevo la plantilla."],
    [413, "File too large", "El archivo supera el máximo de 2 MB."],
    [429, "Too many uploads", "Hay otras cargas en curso. Espera 30 segundos e inténtalo de nuevo."],
    [503, "The import stopped before the end.", "No se pudo."],
  ])("%s %s", (status, message, expected) => {
    expect(refused(status, message)).toBe(expected);
  });
});
