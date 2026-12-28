import { expect, it } from "vitest";
import { loader } from "./legacy-periods";

it.each([
  ["/periods", "/periodos"],
  ["/periods?pendientes=1&id=p%2F1", "/periodos?pendientes=1&id=p%2F1"],
])("redirige %s a %s", (from, to) => {
  const response = loader({ request: new Request(`http://app.test${from}`) });
  expect(response.status).toBe(301);
  expect(response.headers.get("location")).toBe(to);
});
