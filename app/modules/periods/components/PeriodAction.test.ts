// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { periodService } from "../services/periodService";
import type { AcademicPeriod } from "../types/period.types";
import type { IesRow } from "../utils/iesRows";
import { PeriodAction, type Action } from "./PeriodAction";

const period = {
  id: "p-1", code: "2026-2", startDate: "2026-07-15", endDate: "2026-12-20", gradeDeadline: "2026-12-27", status: "OPEN", selfReportWindows: [],
} as unknown as AcademicPeriod;
const row = { iesId: "ies-1", name: "Universidad de la Costa", config: null } as IesRow;

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function open(action: Action) {
  await act(async () => root.render(createElement(PeriodAction, { period, action, cancel: () => undefined, saved: () => undefined })));
}
const notice = () => document.querySelector("[role=note]")?.textContent ?? "";
const button = (label: string) => [...document.querySelectorAll("button")].find((item) => item.textContent === label);

it("avisa que aprobar el cierre de una institución no se puede deshacer, antes de confirmar", async () => {
  const close = vi.spyOn(periodService, "closeForIes").mockResolvedValue(undefined as never);
  await open({ type: "approve", row });
  expect(notice()).toContain("Esta acción no se puede deshacer");
  expect(button("Aprobar cierre")?.className).toContain("btn-danger");
  expect(close).not.toHaveBeenCalled();
  await act(async () => { button("Aprobar cierre")?.click(); await new Promise((resolve) => setTimeout(resolve, 20)); });
  expect(close).toHaveBeenCalledWith("p-1", "ies-1", "");
});

it("avisa al operador que la aprobación será definitiva", async () => {
  await open({ type: "request", row });
  expect(notice()).toContain("La aprobación será definitiva");
});

it.each([{ type: "close" }, { type: "open" }, { type: "reopen" }, { type: "reject", row }, { type: "extend", row }] as Action[])(
  "no lo muestra en acciones que sí tienen vuelta atrás: $type", async (action) => {
    await open(action);
    expect(document.querySelector("[role=note]")).toBeNull();
  });
