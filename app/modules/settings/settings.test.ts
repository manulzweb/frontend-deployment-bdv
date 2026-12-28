import { afterEach, expect, it, vi } from "vitest";
import { meAdmin, meSupervisor, meOperador, meEstudiante } from "~/features/auth/__fixtures__/me";
import { usuarioSchema } from "~/features/auth/schemas";
import { puedeNavegar } from "~/features/auth/rbac";
import { visibleSections, breadcrumbsFor } from "~/shell/navigation";
import { httpClient, ApiError } from "~/shared/api/httpClient";
import { gradingService } from "../grading/services/gradingService";
import { editablePolicy, policySchema, readPolicy, savePolicy, policyError, type Policy } from "./policy";

afterEach(() => {
  vi.restoreAllMocks();
});
it.each([
  [meAdmin, true, true],
  [meSupervisor, true, false],
  [meOperador, true, false],
  [meEstudiante, false, false],
] as const)("settings access for $role", (raw, access, risk) => {
  const user = usuarioSchema.parse(raw);
  expect(
    visibleSections(user)
      .flatMap((s) => s.items)
      .some((i) => i.to === "/configuracion"),
  ).toBe(access);
  expect(puedeNavegar(user, "/configuracion/calificaciones")).toBe(access);
  expect(puedeNavegar(user, "/configuracion/riesgo")).toBe(risk);
  expect(puedeNavegar(user, "/configuracion/desconocida")).toBe(false);
});
it("requires explicit permission even for an admin", () => {
  expect(puedeNavegar(usuarioSchema.parse({ ...meAdmin, permissions: [] }), "/configuracion/riesgo")).toBe(
    false,
  );
  expect(breadcrumbsFor("/configuracion/riesgo")[0].to).toBe("/configuracion");
});
const weights = { ACADEMIC: 25, WELLBEING: 25, LIFE_PROJECT: 25, CONDONATION: 25 };
const rule = { dimension: "ACADEMIC", indicator: "grade", operator: "<", value: 3, level: "HIGH" } as const;
const policy: Policy = { weights, mode: "WORST", rules: [rule] };
it("validates percentages and backend tolerance", () => {
  for (const n of [-1, 0, 25.00001, 101])
    expect(policySchema.safeParse({ ...policy, weights: { ...weights, ACADEMIC: n } }).success).toBe(false);
  expect(policySchema.safeParse({ ...policy, weights: { ...weights, ACADEMIC: 25.0000001 } }).success).toBe(
    true,
  );
});
it.each(
  [
    [rule, { ...rule, level: "LOW" }],
    [{ ...rule, indicator: "score" }],
    [{ ...rule, operator: "==" }],
    [{ ...rule, level: "NO_DATA" }],
    [{ ...rule, value: 100000 }],
    Array.from({ length: 101 }, (_, value) => ({ ...rule, value })),
  ].map((rules) => ({ rules })),
)("rejects invalid rules %#", ({ rules }) => {
  expect(policySchema.safeParse({ ...policy, rules }).success).toBe(false);
});
it("loads scopes separately without copying inherited bands", async () => {
  const local: Policy = { ...policy, mode: "WEIGHTED" };
  const get = vi
    .spyOn(httpClient, "get")
    .mockResolvedValueOnce({ baseline: [], global: policy, local: null })
    .mockResolvedValueOnce({ baseline: [], global: policy, local });
  const signal = new AbortController().signal;
  const inherited = await readPolicy("one", signal);
  expect(get).toHaveBeenCalledWith("/risk-policies/one", { signal });
  expect(editablePolicy(inherited, "global")).toEqual(policy);
  expect(editablePolicy(inherited, "one")).toEqual({ ...policy, rules: [] });
  expect(editablePolicy(await readPolicy("two", signal), "two")).toEqual(local);
});
it("requires a reason, sends the policy and returns queued records", async () => {
  const patch = vi.spyOn(httpClient, "patch").mockResolvedValue({ queued: 12 });
  await expect(savePolicy("global", policy, " ")).rejects.toThrow();
  expect(patch).not.toHaveBeenCalled();
  expect(await savePolicy("global", policy, " ajuste ")).toBe(12);
  expect(patch).toHaveBeenCalledWith("/risk-policies/global", { policy, reason: "ajuste" });
});
it.each([400, 401, 403, 404, 409, 422])("handles %i", (status) => {
  expect(policyError(new ApiError(status, "internal"))).not.toContain("internal");
});
it("posts only the source and reason for a revision", async () => {
  const post = vi
    .spyOn(httpClient, "post")
    .mockRejectedValue(new ApiError(409, "Only the latest published version can be revised."));
  await expect(gradingService.createVersion("v", " motivo ")).rejects.toThrow(/última versión/);
  expect(post).toHaveBeenCalledWith("/grading-model-versions", { sourceVersionId: "v", reason: "motivo" });
});
it.each(["KEEP", "REQUEST_REVIEW", undefined] as const)(
  "preserves the assignment decision %s",
  async (gradedRecords) => {
    const body = {
      versionId: "v",
      fromPeriodId: "p",
      programId: null,
      reason: "cambio",
      ...(gradedRecords ? { gradedRecords } : {}),
    };
    const post = vi
      .spyOn(httpClient, "post")
      .mockResolvedValue({
        ...body,
        id: "a",
        iesId: "ies",
        toPeriodId: null,
        registeredById: "u",
        registeredAt: "date",
      });
    await gradingService.createAssignment("ies", body);
    expect(post).toHaveBeenCalledWith("/ies/ies/grading-model-assignments", body);
  },
);
