import { chromium } from "playwright-core";

import assert from "node:assert/strict";
// Run against a local demo environment with two or more institutions and an administrator.
const password = process.env.SEED_PASSWORD;
assert(password, "Provide the local demo password in SEED_PASSWORD");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ baseURL: "http://localhost:5173" });
page.setDefaultTimeout(10000);
page.on("pageerror", (e) => console.log(e.message.slice(0, 170)));
page.on("response", (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
});
try {
  const res = await page.request.post("/api/v1/auth/login", {
    data: { email: "admin@example.com", password, rememberMe: false },
    headers: { Origin: "http://localhost:5173" },
  });
  console.log("login", res.status());
  assert(res.ok());
  await page.goto("/configuracion");
  await page.getByText("Motor de riesgo", { exact: true }).first().waitFor();
  assert.equal(
    await page.locator('aside [aria-label^="Cuenta de"],aside [aria-label="Cerrar sesión"]').count(),
    0,
  );
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(450);
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: process.env.SCREENSHOTS + "/settings-" + width + ".png" });
    await page.getByRole("button", { name: /Cuenta de/ }).click();
    await page.getByText("Apariencia", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/configuracion/riesgo");
  await page.getByText("Revisar cambios").waitFor();
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: process.env.SCREENSHOTS + "/risk.png", fullPage: true });
  const scope = page.locator("select").first();
  await page.waitForFunction(() => document.querySelector("select").options.length >= 3);
  await scope.selectOption({ index: 1 });
  await scope.selectOption({ index: 2 });
  await page.getByText("Revisar cambios").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Añadir regla").click();
  assert(await page.getByText("Revisar cambios").isDisabled());
  await page.locator('[aria-label^="Umbral de regla"]').last().fill("15");
  await page.getByText("Revisar cambios").click();
  assert(await page.getByRole("button", { name: "Guardar política" }).isDisabled());
  await page.getByLabel("Motivo obligatorio").fill("Prueba sin guardar");
  await page.getByText("Cancelar", { exact: true }).last().click();
  await scope.selectOption({ index: 1 });
  await page.getByRole("button", { name: "Salir sin guardar" }).click();
  await page.getByText("Revisar cambios").waitFor();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/configuracion/calificaciones");
  await page.waitForFunction(() => document.querySelector("select")?.options.length >= 2);
  await page.locator("select").first().selectOption({ index: 1 });
  await page.getByText("Nueva asignación").waitFor();
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: process.env.SCREENSHOTS + "/grades.png", fullPage: true });
  await page.getByRole("button", { name: /Cuenta de/ }).click();
  await page.getByText("Cerrar sesión", { exact: true }).click();
  await page.waitForURL("**/login");
  console.log("passed");
} finally {
  await browser.close();
}
