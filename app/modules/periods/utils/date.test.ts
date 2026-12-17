import { expect, it } from "vitest";
import { displayWindowName } from "./date";

it("traduce meses de autorreporte sin alterar nombres personalizados", () => {
  expect(displayWindowName("December")).toBe("Diciembre");
  expect(displayWindowName(" january ")).toBe("Enero");
  expect(displayWindowName("December CUC")).toBe("December CUC");
  expect(displayWindowName("Seguimiento final")).toBe("Seguimiento final");
});
