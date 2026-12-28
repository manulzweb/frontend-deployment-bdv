import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { meAdmin, meOperador, meSupervisor } from "~/features/auth/__fixtures__/me";
import { usuarioSchema, type Usuario } from "~/features/auth/schemas";
import { AnalyticsPanels } from "./AnalyticsPanels";
import { demoAnalytics } from "./dashboardDemo";
import type { DashboardAnalytics } from "./dashboardService";

let activeUser: Usuario | null = null;
vi.mock("~/features/auth/session", () => ({
  useUsuario: () => activeUser,
}));

afterEach(() => {
  activeUser = null;
});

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

it("presenta ambas series por IES como porcentajes positivos en orden de riesgo", () => {
  const html = render({
    ...demoAnalytics,
    byInstitution: [
      { iesId: "1", name: "Universidad del Norte", beneficiaries: 100, highRisk: 5, pendingTracking: 40 },
      { iesId: "2", name: "Universidad de la Costa", beneficiaries: 50, highRisk: 10, pendingTracking: 6 },
      { iesId: "3", name: "Instituto Central", beneficiaries: 0, highRisk: 0, pendingTracking: 0 },
    ],
  });
  expect(html).toContain("Universidad de la Costa, 50 estudiantes, riesgo alto 20%, fichas pendientes 12%; Universidad del Norte, 100 estudiantes, riesgo alto 5%, fichas pendientes 40%");
  expect(html).toContain("Instituto Central, 0 estudiantes, riesgo alto Sin datos, fichas pendientes Sin datos");
});

it("elimina la fila obsoleta de entrevistas y filtra enlaces y acciones según rol", () => {
  activeUser = usuarioSchema.parse(meAdmin);
  const adminHtml = render(demoAnalytics);
  expect(adminHtml).not.toContain("Entrevistas");
  expect(adminHtml).toContain('href="/instituciones"');
  expect(adminHtml).toContain('href="/modelos"');
  expect(adminHtml).toContain('href="/periods"');
  expect(adminHtml).toContain("Revisar planes pendientes");

  activeUser = usuarioSchema.parse(meSupervisor);
  const supHtml = render(demoAnalytics);
  expect(supHtml).not.toContain('href="/instituciones"');
  expect(supHtml).not.toContain('href="/modelos"');
  expect(supHtml).not.toContain('href="/periods"');
  expect(supHtml).toContain("Revisar planes pendientes");

  activeUser = usuarioSchema.parse(meOperador);
  const opHtml = render(demoAnalytics);
  expect(opHtml).toContain('href="/instituciones"');
  expect(opHtml).toContain('href="/periods"');
  expect(opHtml).not.toContain('href="/modelos"');
  expect(opHtml).not.toContain("Revisar planes pendientes");
});
