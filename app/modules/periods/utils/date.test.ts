import { expect, it } from "vitest";
import { displayWindowName, getAvailableSelfReportMonths, isValidSelfReportMonthRange } from "./date";

it("traduce meses de autorreporte sin alterar nombres personalizados", () => {
  expect(displayWindowName("December")).toBe("Diciembre");
  expect(displayWindowName(" january ")).toBe("Enero");
  expect(displayWindowName("December CUC")).toBe("December CUC");
  expect(displayWindowName("Seguimiento final")).toBe("Seguimiento final");
});

it("calcula los meses de autorreporte permitidos dentro del periodo", () => {
  expect(getAvailableSelfReportMonths("2027-01-15", "2027-06-20")).toEqual([
    { value: "2027-03", label: "Marzo 2027", startDate: "2027-03-01", endDate: "2027-03-31" },
    { value: "2027-06", label: "Junio 2027", startDate: "2027-06-01", endDate: "2027-06-20" },
  ]);
  expect(getAvailableSelfReportMonths("2027-07-01", "2027-08-31")).toEqual([]);
  expect(getAvailableSelfReportMonths("", "2027-06-30")).toEqual([]);
});

it("valida que la ventana pertenezca a un mismo mes permitido", () => {
  expect(isValidSelfReportMonthRange("2027-03-01", "2027-03-31")).toBe(true);
  expect(isValidSelfReportMonthRange("2027-06-05", "2027-06-20")).toBe(true);
  expect(isValidSelfReportMonthRange("2027-04-01", "2027-04-15")).toBe(false);
  expect(isValidSelfReportMonthRange("2027-03-20", "2027-04-02")).toBe(false);
  expect(isValidSelfReportMonthRange("2027-03-01", "2027-06-01")).toBe(false);
});
