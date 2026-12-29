import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { meAdmin, meEstudiante, meOperador, meSupervisor } from "~/features/auth/__fixtures__/me";
import { usuarioSchema, type Usuario } from "~/features/auth/schemas";
import { AnalyticsPanels } from "./AnalyticsPanels";
import { demoAnalytics } from "./dashboardDemo";
import type { DashboardAnalytics } from "./dashboardService";

const session = vi.hoisted(() => ({ user: null as Usuario | null }));
vi.mock("~/features/auth/session", () => ({ useUsuario: () => session.user }));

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
    byProgram: [],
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

it("para un operador reemplaza el desglose por IES con el de sus programas", () => {
  session.user = usuarioSchema.parse(meOperador);
  const html = render(demoAnalytics);
  session.user = null;
  expect(html).toContain("Riesgo y seguimiento por programa");
  expect(html).not.toContain("Riesgo y seguimiento por IES");
  expect(html).toContain("Ingeniería de Sistemas, 150 estudiantes, riesgo alto 8%, fichas pendientes 5,3%");
  expect(html).toContain("Ver programas de la IES");
});

it.each([
  ["administrador", meAdmin, ["/instituciones", "/modelos", "/periodos"]],
  ["supervisor", meSupervisor, ["/instituciones", "/modelos", "/periodos"]],
  ["operador", meOperador, ["/instituciones/ies-1/programas", "/periodos"]],
  ["estudiante", meEstudiante, ["/periodos"]],
])("solo enlaza a las vistas que puede abrir: %s", (_role, me, expected) => {
  session.user = usuarioSchema.parse(me);
  const links = [...render(demoAnalytics).matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  session.user = null;
  expect(links).toEqual(expected);
});
