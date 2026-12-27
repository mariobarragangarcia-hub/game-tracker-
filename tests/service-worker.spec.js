const { test, expect } = require("@playwright/test");

test("el service worker sirve la aplicación desde caché al navegar sin conexión", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await expect.poll(() => page.evaluate(() => window.XLSX?.version)).toBe("0.18.5");

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await expect(page.locator("#add")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.XLSX?.version)).toBe("0.18.5");
});

test("un recurso inexistente sin conexión no recibe el HTML de la aplicación", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);

  const result = await page.evaluate(async () => {
    try {
      const response = await fetch("/asset-that-does-not-exist.png");
      return { resolved: true, status: response.status, contentType: response.headers.get("content-type") };
    } catch (error) {
      return { resolved: false, error: error.name };
    }
  });

  expect(result.resolved).toBe(false);
});
