import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { SemesterCard } from "./SemesterCard";

const period = {
  code: "2026-2",
  status: "OPEN",
  startDate: "2026-07-01",
  endDate: "2027-01-01T04:59:59.999Z",
} as const;

afterEach(() => { vi.useRealTimers(); });

it.each([
  ["2026-12-30T04:59:59Z", "Faltan 2 días"],
  ["2026-12-30T05:00:00Z", "Cierra mañana"],
  ["2027-01-01T04:59:59Z", "Cierra hoy"],
  ["2027-01-01T05:00:00Z", "Semestre terminado"],
])("calcula el cierre por día calendario de Bogotá en %s", (now, label) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(now));
  const html = renderToStaticMarkup(createElement(SemesterCard, { period }));
  expect(html).toContain("Semestre actual");
  expect(html).toContain(period.code);
  expect(html).toContain(`${label === "Semestre terminado" ? "Terminó" : "Cierre"} el 31/12/2026`);
  expect(html).toContain(label);
});

it("distingue los periodos programados, cerrados y ausentes", () => {
  const scheduled = renderToStaticMarkup(createElement(SemesterCard, { period: { ...period, status: "SCHEDULED" } }));
  expect(scheduled).toContain("Próximo semestre");
  expect(scheduled).toContain("Inicio el 01/07/2026");
  expect(renderToStaticMarkup(createElement(SemesterCard, { period: { ...period, status: "CLOSED" } }))).toContain("Semestre cerrado");
  expect(renderToStaticMarkup(createElement(SemesterCard, { period: null }))).toContain("Sin semestre");
});

it.each([
  ["2026-12-21", 10, 100],
  ["2026-12-26", 5, 50],
  ["2026-12-31", 0, 0],
  ["2027-01-01", 0, 0],
])("muestra la proporción de días restantes el %s", (day, remaining, width) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${day}T12:00:00Z`));
  const html = renderToStaticMarkup(createElement(SemesterCard, {
    period: { ...period, startDate: "2026-12-21" },
  }));
  expect(html).toContain('aria-valuemax="10"');
  expect(html).toContain(`aria-valuenow="${remaining}"`);
  expect(html).toContain(`width:${width}%`);
});

it("omite la barra si el semestre no está abierto o falta la fecha inicial", () => {
  for (const data of [{ ...period, status: "SCHEDULED" }, { ...period, status: "CLOSED" }, { ...period, startDate: "" }] as const) {
    expect(renderToStaticMarkup(createElement(SemesterCard, { period: data }))).not.toContain("progressbar");
  }
});
