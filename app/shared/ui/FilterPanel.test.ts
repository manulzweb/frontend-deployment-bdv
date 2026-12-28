import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FilterPanel, FilterSelect } from "./FilterPanel";

const render = (onClear?: () => void) => renderToStaticMarkup(
  h(FilterPanel, {
    onSubmit: vi.fn(), onClear, error: "Revisa las fechas.",
    children: h(FilterSelect, { label: "Estado", value: "", options: [{ value: "OPEN", label: "Abierto" }], onChange: vi.fn() }),
  }),
);

describe("FilterPanel", () => {
  it("names the empty choice «Todos» and offers to clear only when something is applied", () => {
    expect(render()).toContain('<option value="" selected="">Todos</option>');
    expect(render()).not.toContain("Limpiar");
    expect(render(vi.fn())).toContain("Limpiar");
  });
  it("announces the error of the form", () => {
    expect(render()).toMatch(/role="alert"[^>]*>Revisa las fechas\./);
  });
});
