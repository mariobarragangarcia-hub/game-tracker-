const { test, expect } = require("@playwright/test");

test("el service worker sirve la aplicación desde caché al navegar sin conexión", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect(page.locator("#heading")).toHaveText("Resumen");

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await expect(page.locator("#add")).toBeVisible();
});

test("un recurso inexistente no recibe por error el HTML de la aplicación", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  const result = await page.evaluate(async () => {
    try {
      const response = await fetch("/asset-that-does-not-exist.png");
      return {
        resolved: true,
        status: response.status,
        contentType: response.headers.get("content-type")
      };
    } catch (error) {
      return { resolved: false, error: error.name };
    }
  });

  expect(result.resolved).toBe(false);
});
