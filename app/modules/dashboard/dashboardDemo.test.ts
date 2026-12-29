import { expect, it } from "vitest";
import { demoAnalytics } from "./dashboardDemo";

it("mantiene los mismos totales en tarjetas, gráficas, instituciones y programas", () => {
  const { beneficiaries, risk, tracking, byInstitution, byProgram } = demoAnalytics;
  const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);
  expect(sum(beneficiaries.byStatus)).toBe(beneficiaries.total);
  expect(sum(risk.byLevel) + risk.withoutData).toBe(beneficiaries.total);
  expect(byInstitution.reduce((n, i) => n + i.highRisk, 0)).toBe(risk.byLevel.HIGH);
  expect(byProgram.reduce((n, i) => n + i.beneficiaries, 0)).toBe(beneficiaries.total);
  expect(byProgram.reduce((n, i) => n + i.highRisk, 0)).toBe(risk.byLevel.HIGH);
  expect(byProgram.reduce((n, i) => n + i.pendingTracking, 0)).toBe(tracking.pending);
  expect(tracking.passed + tracking.failed + tracking.atRisk).toBe(tracking.closed);
  expect(tracking.closed + tracking.pending).toBe(tracking.total);
  expect(tracking.completionPct).toBeCloseTo(93.5);
});
