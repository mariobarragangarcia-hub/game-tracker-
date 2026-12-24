const { test, expect } = require("@playwright/test");

test("edita un juego y conserva los cambios después de recargar", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await expect(page.locator(".card").first()).toBeVisible();

  await page.locator("[data-edit]").first().click();
  await expect(page.locator("#dlg")).toBeVisible();
  const editedTitle = "Juego editado - prueba automática";
  await page.locator("#title").fill(editedTitle);
  await page.locator("#notes").fill("Persistencia verificada por Playwright");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await expect(page.locator("#dlg")).not.toBeVisible();
  await expect(page.locator(".card .title", { hasText: editedTitle })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await expect(page.locator(".card .title", { hasText: editedTitle })).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("añade un juego y lo mantiene tras recargar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "＋ Añadir juego" }).click();
  await page.locator("#title").fill("Nuevo juego - prueba automática");
  await page.locator("#status").selectOption("playing");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await expect(page.locator(".card .title", { hasText: "Nuevo juego - prueba automática" })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await expect(page.locator(".card .title", { hasText: "Nuevo juego - prueba automática" })).toBeVisible();
});
