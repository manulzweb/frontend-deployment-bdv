import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { describeImportError } from "../utils/importErrors";
import { IMPORT_COLUMNS, IMPORT_FIELD_LABELS, IMPORT_HEADER_ROW, importFieldLabel } from "./importTemplate";

/** Reads the entries of a ZIP (stored or deflated) from its central directory. */
function unzip(path: string): Record<string, string> {
  const buf = readFileSync(path);
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const files: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28), extra = buf.readUInt16LE(at + 30), comment = buf.readUInt16LE(at + 32);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    const local = buf.readUInt32LE(at + 42);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files[name] = (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    at += 46 + nameLen + extra + comment;
  }
  return files;
}

const strings = (sst: string) => [...sst.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]);

describe("plantilla de carga masiva (public/beneficiarios-plantilla.xlsx)", () => {
  const files = unzip("public/beneficiarios-plantilla.xlsx");

  it("la fila 1 trae los 10 encabezados en español, en orden y con el NIT de la IES", () => {
    expect(strings(files["xl/sharedStrings.xml"])).toEqual([...IMPORT_HEADER_ROW]);
    expect(IMPORT_HEADER_ROW).toEqual([
      "Nombre completo", "Número de documento", "Correo electrónico", "Teléfono", "Colegio de procedencia",
      "NIT de la IES", "Nombre del programa", "Semestre actual", "Fecha de ingreso", "Año de cohorte",
    ]);
  });

  it("documento, teléfono, NIT y nombre del programa tienen formato de texto (@)", () => {
    expect(files["xl/styles.xml"]).toMatch(/<xf numFmtId="49"[^>]*applyNumberFormat="1"/);
    const textCols = [...files["xl/worksheets/sheet1.xml"].matchAll(/<col min="(\d+)"[^>]*style="1"/g)].map((m) => Number(m[1]));
    for (const column of ["documentNumber", "phone", "iesTaxId", "programId"] as const) {
      expect(textCols).toContain(IMPORT_COLUMNS.indexOf(column) + 1);
    }
  });

  it("ningún archivo de public/ conserva los encabezados viejos en inglés", () => {
    for (const path of ["public/beneficiarios-plantilla.xlsx", "public/beneficiarios-prueba.xlsx"]) {
      const headers = strings(unzip(path)["xl/sharedStrings.xml"]);
      expect(headers).not.toContain("fullName");
      expect(headers).not.toContain("iesId");
      expect(headers).not.toContain("ID del programa");
    }
  });
});

describe("etiquetas de los errores de importación", () => {
  it("traduce cada field técnico a su encabezado en español", () => {
    expect(importFieldLabel("iesTaxId")).toBe("NIT de la IES");
    expect(importFieldLabel("cohortYear")).toBe("Año de cohorte");
    expect(Object.keys(IMPORT_FIELD_LABELS)).toEqual([...IMPORT_COLUMNS]);
  });

  it("field null es un error de la fila completa", () => {
    expect(importFieldLabel(null)).toBe("Fila completa");
  });

  it("NOT_FOUND en el NIT: no hay una IES disponible con ese NIT", () => {
    expect(describeImportError("NOT_FOUND", "iesId", "Institution not found.")).toContain("No hay una IES disponible con ese NIT.");
    expect(describeImportError("ALREADY_REGISTERED", "documentNumber", "Document number is already registered")).toBe(
      "Este número de documento ya está registrado.",
    );
  });
});

it("el archivo de prueba nombra los programas en lugar de sus identificadores", () => {
  const values = strings(unzip("public/beneficiarios-prueba.xlsx")["xl/sharedStrings.xml"]);
  expect(values).toContain("Derecho");
  expect(values.some((value) => /^bdv-/.test(value))).toBe(false);
});

it("nombra las columnas que solo usa la plantilla del backend", () => {
  expect(importFieldLabel("iesId")).toBe("NIT de la IES");
  expect(importFieldLabel("sex")).toBe("Sexo");
});
