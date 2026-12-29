import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { SemesterCard } from "./SemesterCard";
import { selectedPeriod, semesterOptions, SemesterSelect, useSelectedSemester } from "./SemesterSelect";

const period = (id: string, status: AcademicPeriod["status"], startDate: string) =>
  ({ id, code: id, status, startDate, endDate: "2027-01-31T04:59:59.999Z" }) as AcademicPeriod;
// Newest first, as `loadPeriods` returns them.
const periods = [
  period("2027-1", "OPEN", "2026-12-01"),
  period("2026-2", "OPEN", "2026-07-13"),
  period("2026-1", "CLOSED", "2026-01-19"),
];

it("usa el semestre de la URL y vuelve al actual si falta o no existe", () => {
  expect(selectedPeriod(periods, "2026-1")?.id).toBe("2026-1");
  expect(selectedPeriod(periods, null)?.id).toBe("2027-1");
  expect(selectedPeriod(periods, "inexistente")?.id).toBe("2027-1");
  expect(selectedPeriod([], null)).toBeNull();
});

it("lista los semestres con su estado y muestra el elegido", () => {
  expect(semesterOptions(periods).map(({ label }) => label)).toEqual(["2027-1 · Actual", "2026-2 · Abierto", "2026-1 · Cerrado"]);
  const html = renderToStaticMarkup(createElement(SemesterSelect, { periods, value: "2026-2", onChange: () => {} }));
  expect(html).toContain("2026-2 · Abierto");
});

it("no llama actual a otro semestre que sigue abierto", () => {
  const html = renderToStaticMarkup(createElement(SemesterCard, { period: periods[1], current: false }));
  expect(html).toContain("Semestre abierto");
  expect(html).not.toContain("Semestre actual");
});

it("lee de la URL el semestre elegido", () => {
  const Probe = () => {
    const { period, current } = useSelectedSemester(periods);
    return createElement("p", null, `${period?.code} de ${current?.code}`);
  };
  const render = (url: string) =>
    renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [url] }, createElement(Probe)));
  expect(render("/?periodo=2026-1")).toContain("2026-1 de 2027-1");
  expect(render("/")).toContain("2027-1 de 2027-1");
});
