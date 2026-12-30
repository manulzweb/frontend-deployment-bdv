import { expect, it } from "vitest";
import { periodValidationSchema } from "./periodSchema";

it("admite un motivo opcional de hasta 500 caracteres al editar el periodo", () => {
  const schema = periodValidationSchema.pick(["code", "reason"]);
  expect(schema.isValidSync({ code: "A" })).toBe(true);
  expect(schema.isValidSync({ code: "A", reason: "a".repeat(500) })).toBe(true);
  expect(schema.isValidSync({ code: "A", reason: "a".repeat(501) })).toBe(false);
});

it("exige un día posterior al fin del periodo para el plazo de notas", () => {
  const schema = periodValidationSchema.pick(["endDate", "gradeDeadline"]);
  const endDate = "2027-06-30";
  expect(schema.isValidSync({ endDate, gradeDeadline: endDate })).toBe(false);
  expect(schema.isValidSync({ endDate, gradeDeadline: "2027-07-01" })).toBe(true);
});

it("no configura fechas separadas para cada corte", () => {
  expect("gradeCutoffWindows" in periodValidationSchema.fields).toBe(false);
});

it("valida nombre, mes permitido y no solapamiento en ventanas de autorreporte", () => {
  const base = {
    code: "2027-01",
    startDate: "2027-01-01",
    endDate: "2027-06-30",
    gradeDeadline: "2027-07-15",
  };

  expect(periodValidationSchema.isValidSync({
    ...base,
    selfReportWindows: [
      { name: "Marzo 2027", startDate: "2027-03-01", endDate: "2027-03-31" },
      { name: "Junio 2027", startDate: "2027-06-01", endDate: "2027-06-30" },
    ],
  })).toBe(true);

  // Mes no permitido (abril)
  expect(periodValidationSchema.isValidSync({
    ...base,
    selfReportWindows: [
      { name: "Abril 2027", startDate: "2027-04-01", endDate: "2027-04-30" },
    ],
  })).toBe(false);

  // Cruza de mes (marzo a abril)
  expect(periodValidationSchema.isValidSync({
    ...base,
    selfReportWindows: [
      { name: "Marzo", startDate: "2027-03-25", endDate: "2027-04-05" },
    ],
  })).toBe(false);

  // Sin nombre
  expect(periodValidationSchema.isValidSync({
    ...base,
    selfReportWindows: [
      { name: "", startDate: "2027-03-01", endDate: "2027-03-15" },
    ],
  })).toBe(false);

  // Nombres duplicados
  expect(periodValidationSchema.isValidSync({
    ...base,
    selfReportWindows: [
      { name: "Seguimiento", startDate: "2027-03-01", endDate: "2027-03-10" },
      { name: "Seguimiento", startDate: "2027-03-15", endDate: "2027-03-20" },
    ],
  })).toBe(false);

  // Solapamiento
  expect(periodValidationSchema.isValidSync({
    ...base,
    selfReportWindows: [
      { name: "Ventana 1", startDate: "2027-03-01", endDate: "2027-03-20" },
      { name: "Ventana 2", startDate: "2027-03-15", endDate: "2027-03-30" },
    ],
  })).toBe(false);

  // Máximo 2 autorreportes por semestre
  expect(periodValidationSchema.isValidSync({
    ...base,
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    gradeDeadline: "2028-01-15",
    selfReportWindows: [
      { name: "Marzo 2027", startDate: "2027-03-01", endDate: "2027-03-31" },
      { name: "Junio 2027", startDate: "2027-06-01", endDate: "2027-06-30" },
      { name: "Septiembre 2027", startDate: "2027-09-01", endDate: "2027-09-30" },
    ],
  })).toBe(false);
});
