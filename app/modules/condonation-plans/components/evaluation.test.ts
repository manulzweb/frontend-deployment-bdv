import { expect, it } from "vitest";
import { completionWarning } from "./PlanDetailDrawer";

it("advierte un resultado por encima de las horas ejecutadas", () => {
  expect(completionWarning("COMPLETED", 71.4)).toBe("Se registrará como cumplido con 71,4 % de las horas ejecutadas, por debajo del 100 % esperado.");
  expect(completionWarning("PARTIAL", 30)).toBe("Se registrará como parcial con 30 % de las horas ejecutadas, por debajo del 50 % esperado.");
});

it("no advierte cuando las horas alcanzan el resultado ni para Incumplido", () => {
  expect(completionWarning("COMPLETED", 100)).toBeNull();
  expect(completionWarning("PARTIAL", 50)).toBeNull();
  expect(completionWarning("NOT_COMPLETED", 0)).toBeNull();
  expect(completionWarning("", 10)).toBeNull();
});
