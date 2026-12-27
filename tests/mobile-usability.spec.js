const { test, expect } = require("@playwright/test");

test("la navegación inferior móvil mantiene objetivos táctiles y no desborda la pantalla", async ({ page }) => {
  await page.goto("/");
  const nav = page.locator(".sidebar nav button[data-view]");
  await expect(nav).toHaveCount(5);
  for (const button of await nav.all()) {
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThan(0);
    expect(box.x + box.width).toBeLessThanOrEqual(391);
  }
  await expect(page.locator('.sidebar nav button[data-view="dashboard"]')).toHaveAttribute("aria-current", "page");
  await page.locator('.sidebar nav button[data-view="library"]').click();
  await expect(page.locator('.sidebar nav button[data-view="library"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator('.sidebar nav button[data-view="dashboard"]')).not.toHaveAttribute("aria-current");
  const widths = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});

test("el formulario largo se puede desplazar dentro del diálogo en móvil", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Añadir juego/ }).click();
  const form = page.locator("#game-form");
  await expect(form).toBeVisible();
  const metrics = await form.evaluate(element => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    overflowY: getComputedStyle(element).overflowY
  }));
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  expect(["auto", "scroll"]).toContain(metrics.overflowY);
  await form.evaluate(element => { element.scrollTop = element.scrollHeight; });
  const save = await page.getByRole("button", { name: "Guardar juego" }).boundingBox();
  expect(save).not.toBeNull();
  expect(save.y + save.height).toBeLessThanOrEqual(850);
});

test("la ficha detallada conserva desplazamiento interno en móvil", async ({ page }) => {
  await page.goto("/");
  await page.locator('.sidebar nav button[data-view="library"]').click();
  await page.locator(".game-card").first().click();
  const shell = page.locator("#detail-dialog .detail-shell");
  await expect(shell).toBeVisible();
  const overflow = await shell.evaluate(element => getComputedStyle(element).overflowY);
  expect(["auto", "scroll"]).toContain(overflow);
});
