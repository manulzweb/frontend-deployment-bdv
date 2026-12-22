import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { AnalyticsPanels } from "./AnalyticsPanels";
import { demoAnalytics } from "./dashboardDemo";
import type { DashboardAnalytics } from "./dashboardService";

function render(data: DashboardAnalytics) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(AnalyticsPanels, { data })),
  );
}

it("incluye los estudiantes sin clasificación y los demás planes en las donas", () => {
  const html = render(demoAnalytics);
  expect(html).toContain("Sin información 18");
  expect(html).toContain("Otros estados 24");
  expect(html).toContain("escala de 0 a 10%");
});

it("amplía la escala común para las fichas pendientes por encima del 10%", () => {
  const html = render({
    ...demoAnalytics,
    byInstitution: [{ ...demoAnalytics.byInstitution[0], pendingTracking: 32 }],
  });
  expect(html).toContain("escala de 0 a 30%");
  expect(html).toContain("21,3%");
});

it("omite las donas vacías y evita porcentajes indefinidos", () => {
  const html = render({
    ...demoAnalytics,
    beneficiaries: { total: 0, active: 0, byStatus: {} },
    risk: { high: 0, withoutData: 0, byLevel: {}, byDimension: {} },
    plans: { total: 0, inProgress: 0, pendingReview: 0 },
    byInstitution: [],
  });
  expect(html).not.toMatch(/<canvas|NaN|Infinity/);
  expect(html.match(/Sin datos para los filtros seleccionados/g)).toHaveLength(2);
});
