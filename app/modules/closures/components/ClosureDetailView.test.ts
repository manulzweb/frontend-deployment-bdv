import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Permiso } from "~/features/auth/schemas";
import { closureDetail, closureRow } from "../__fixtures__/closure";
import type { ClosureDetail } from "../services/closureService";
import { ClosureDetailView } from "./ClosureDetailDrawer";

const render = (changes: Partial<ClosureDetail>, permission: Permiso) => renderToStaticMarkup(createElement(ClosureDetailView, {
  row: closureRow(), detail: closureDetail(changes), risk: [{ dimension: "ACADEMIC", level: "LOW" }], institutionName: "IES Simulada",
  permissions: [permission], onSaved: () => undefined, onConflict: () => undefined,
}));
const requestButton = (html: string) => html.match(/<button[^>]*>(?:(?!<\/button>).)*Solicitar cierre<\/button>/)?.[0];

describe("ClosureDetailView", () => {
  it("lists what is missing and keeps the request disabled", () => {
    const html = render({ cutoffGrades: [] }, "ficha:registrar");
    expect(html).toContain("Falta para solicitar el cierre");
    expect(html).toContain("Enviar la nota de Corte 1.");
    expect(requestButton(html)).toContain("disabled");
  });
  it("lets the operator request the closure of a complete record", () => {
    const button = requestButton(render({}, "ficha:registrar"));
    expect(button).toBeDefined();
    expect(button).not.toContain("disabled");
  });
  it("shows the comments of a returned record", () => {
    const html = render({ status: "CORRECTION_PENDING", returnComment: "Revisar el corte 2" }, "ficha:registrar");
    expect(html).toContain("Pendiente de corrección");
    expect(html).toContain("Revisar el corte 2");
  });
  it("shows the results and the decisions to the administrator", () => {
    const html = render({ status: "CLOSURE_REQUESTED" }, "ficha:revisar");
    for (const text of ["4,05", "81 de 100", "Aprobado", "Bajo", "Aprobar cierre", "Devolver"]) expect(html).toContain(text);
  });
  it("shows a closed record as locked, without steps for the operator", () => {
    const html = render({ status: "CLOSED", closedAt: "2026-12-21T15:00:00.000Z" }, "ficha:registrar");
    expect(html).toContain("Bloqueada para edición. Cierre:");
    expect(html).not.toContain("<button");
  });
  it("muestra la ficha en solo lectura al supervisor sin acciones de aprobar o devolver", () => {
    const html = render({ status: "CLOSURE_REQUESTED" }, "reportes:ver");
    expect(html).toContain("4,05");
    expect(html).toContain("81 de 100");
    expect(html).not.toContain("Aprobar cierre");
    expect(html).not.toContain("Devolver");
    expect(html).not.toContain("Solicitar cierre");
  });
});
