// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { meEstudiante } from "~/features/auth/__fixtures__/me";
import { usuarioSchema } from "~/features/auth/schemas";
import { planEvidenceService, type PlanEvidence } from "../services/planEvidenceService";
import { planService, type CondonationPlanDetail } from "../services/planService";
import { StudentPlanModal } from "./StudentPlanModal";

vi.mock("~/features/auth/session", () => ({ useUsuario: () => usuarioSchema.parse(meEstudiante) }));

const plan: CondonationPlanDetail = {
  id: "plan-1", iesId: "ies-1", beneficiaryId: "ben-1", periodId: "p-1",
  modality: "Servicio social comunitario", year: 2026, durationValue: 40, durationUnit: "HOURS", intensityHours: 40,
  startDate: "2026-08-01", endDate: "2026-12-20", status: "APPROVED", version: 1, observations: null, isLocked: false,
  reviewNotes: null, rejectionCount: 0, trafficLight: null, approvedAt: null,
  createdAt: "2026-08-01T00:00:00Z", updatedAt: "2026-08-01T00:00:00Z", activities: [],
  progress: { completedHours: 0, totalIntensityHours: 40, completionPercentage: 0 },
  evidenceCounts: { PENDING: 0, ACCEPTED: 0, REJECTED: 1 },
};
const rejected: PlanEvidence = {
  id: "file-1", planId: "plan-1", previousEvidenceId: null, evidenceType: "CONDONATION_PLAN", version: 1,
  description: "Certificado", reviewComment: "Falta la firma", fileFormat: "PDF", sizeBytes: 1200,
  status: "REJECTED", uploadedAt: "2026-12-28T12:00:00.000Z",
};

let root: Root;
/** Submissions nobody prevented: in a browser each one reloads the page. */
let reloads = 0;

/**
 * Browsers stop a `submit` that bubbles through another form, so React, which listens at the root,
 * never sees it and the browser sends the form itself. happy-dom lets it through: without this the
 * test would pass with the bug.
 */
function stopNestedSubmit(event: Event) {
  const form = event.target as HTMLFormElement;
  const outer = form.parentElement?.closest("form");
  outer?.addEventListener("submit", (bubbling) => {
    if (bubbling.target !== outer) bubbling.stopPropagation();
  }, { once: true });
  queueMicrotask(() => { if (!event.defaultPrevented) reloads += 1; });
}

/**
 * With `popover` support, as in current browsers, ui-sdk leaves a dialog where it is rendered; without
 * it, as in happy-dom, it moves the dialog to the body and the forms would never be nested.
 */
function supportPopover() {
  for (const method of ["showPopover", "hidePopover", "togglePopover"]) {
    Object.defineProperty(HTMLElement.prototype, method, { configurable: true, value: () => undefined });
  }
}

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
const buttons = (label: string) => [...document.querySelectorAll("button")].filter((button) => button.textContent?.trim() === label);

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  reloads = 0;
  supportPopover();
  document.addEventListener("submit", stopNestedSubmit, true);
  vi.spyOn(planService, "getById").mockResolvedValue(plan);
  vi.spyOn(planService, "catalog").mockResolvedValue([]);
  vi.spyOn(planEvidenceService, "list").mockResolvedValue([rejected]);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.removeEventListener("submit", stopNestedSubmit, true);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("el estudiante reemplaza un archivo rechazado sin que se recargue la página", async () => {
  const upload = vi.spyOn(planEvidenceService, "upload").mockResolvedValue();
  await act(async () => root.render(createElement(StudentPlanModal, {
    plan, periodCode: "2026-2", onUpdated: () => undefined, onClose: () => undefined,
  })));
  await settle();

  await act(async () => buttons("Reemplazar")[0].click());
  await settle();
  expect(document.body.textContent).toContain("Reemplazar archivo");
  const dialog = [...document.querySelectorAll("[role=dialog]")].at(-1)!;
  expect(dialog.parentElement?.closest("form"), "la prueba no reproduce el navegador").not.toBeNull();
  expect(document.querySelector("form form"), "hay un formulario dentro de otro").toBeNull();

  const file = new File(["contenido"], "firmado.pdf", { type: "application/pdf" });
  const picker = [...document.querySelectorAll<HTMLInputElement>("input[type=file]")].at(-1)!;
  Object.defineProperty(picker, "files", { value: [file] });
  await act(async () => { picker.dispatchEvent(new Event("change", { bubbles: true })); });
  await act(async () => buttons("Reemplazar").at(-1)!.click());
  await settle();

  expect(reloads, "el navegador recargaría la página").toBe(0);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledWith(plan, file, "", rejected);
});
