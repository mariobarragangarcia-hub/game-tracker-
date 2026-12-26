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


test("actualiza una biblioteca antigua sin borrar juegos ni duplicar títulos", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      const store = tx.objectStore("games");
      store.clear();
      [
        { id: "hollow-knight", title: "Hollow Knight", status: "untracked", rating: 10, genres: ["Metroidvania"], notes: "Nota personal conservada", platform: "Xbox Series S" },
        { id: "sotn", title: "Castlevania: Symphony of the Night", status: "untracked", rating: null, genres: ["Metroidvania"], notes: "", platform: "Xbox Series S" },
        { id: "dark-souls", title: "Dark Souls Remastered", status: "untracked", rating: null, genres: ["Soulslike", "RPG"], notes: "", platform: "Xbox Series S" },
        { id: "blasphemous", title: "Blasphemous", status: "untracked", rating: null, genres: ["Metroidvania"], notes: "Prefiero esta entrega", platform: "Xbox Series S" }
      ].forEach(game => store.put(game));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });

  await page.reload();
  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await expect(page.locator(".card")).toHaveCount(15);
  await expect(page.locator(".card .title", { hasText: "Hollow Knight" })).toBeVisible();
  await page.locator("[data-edit='hollow-knight']").click();
  await expect(page.locator("#notes")).toHaveValue("Nota personal conservada");
});


test("las tarjetas del resumen abren la biblioteca con el filtro correcto", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /TERMINADOS/ }).click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator("#filter")).toHaveValue("completed");
  await expect(page.locator(".card")).toHaveCount(2);
});

test("guarda los nuevos campos de ficha y los recupera al editar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "＋ Añadir juego" }).click();
  await page.locator("#title").fill("Ficha ampliada - prueba");
  await page.locator("#developer").fill("Estudio de prueba");
  await page.locator("#releaseYear").fill("2024");
  await page.locator("#difficulty").selectOption("hard");
  await page.locator("#startedAt").fill("2026-01-10");
  await page.locator("#completedAt").fill("2026-02-01");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await page.locator("[data-edit]").last().click();
  await expect(page.locator("#developer")).toHaveValue("Estudio de prueba");
  await expect(page.locator("#releaseYear")).toHaveValue("2024");
  await expect(page.locator("#difficulty")).toHaveValue("hard");
  await expect(page.locator("#startedAt")).toHaveValue("2026-01-10");
  await expect(page.locator("#completedAt")).toHaveValue("2026-02-01");
});


test("administra catálogos personalizados y los conserva al recargar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Administración/ }).click();

  page.once("dialog", dialog => dialog.accept("Steam Deck"));
  await page.locator('[data-catalog-add="platforms"]').click();
  await expect(page.locator(".catalog-item", { hasText: "Steam Deck" })).toBeVisible();

  page.once("dialog", dialog => dialog.accept("En espera externa"));
  await page.locator('[data-catalog-add="statuses"]').click();
  await expect(page.locator(".catalog-item", { hasText: "En espera externa" })).toBeVisible();

  await page.getByRole("button", { name: "＋ Añadir juego" }).click();
  await page.locator("#title").fill("Juego con catálogos propios");
  await page.locator("#platform").selectOption("Steam Deck");
  await page.locator("#status").selectOption("en-espera-externa");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#app-notice")).toHaveText("Juego guardado correctamente.");

  await page.reload();
  await page.getByRole("button", { name: /Administración/ }).click();
  await expect(page.locator(".catalog-item", { hasText: "Steam Deck" })).toBeVisible();
  await expect(page.locator(".catalog-item", { hasText: "En espera externa" })).toBeVisible();

  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await page.locator(".card", { hasText: "Juego con catálogos propios" }).locator("[data-edit]").click();
  await expect(page.locator("#platform")).toHaveValue("Steam Deck");
  await expect(page.locator("#status")).toHaveValue("en-espera-externa");
});


test("crea rankings automáticos filtrados y rankings manuales que conservan su orden", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Rankings/ }).click();

  await page.locator("#ranking-name").fill("Mejores metroidvania");
  await page.locator("#ranking-mode").selectOption("rating");
  await page.locator("#ranking-genre").selectOption("Metroidvania");
  await page.getByRole("button", { name: "＋ Crear ranking" }).click();
  const automatic = page.locator(".ranking-card", { hasText: "Mejores metroidvania" });
  await expect(automatic).toContainText("Hollow Knight");
  await expect(automatic).not.toContainText("Cuphead");

  await page.locator("#ranking-name").fill("Mi top personal");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.locator("#ranking-genre").selectOption("");
  await page.getByRole("button", { name: "＋ Crear ranking" }).click();
  const manual = page.locator(".ranking-card", { hasText: "Mi top personal" });
  await manual.locator("[data-ranking-select]").selectOption("hollow-knight");
  await manual.locator("[data-ranking-add-game]").click();
  await expect(manual.locator(".ranking-game b")).toHaveText("Hollow Knight");
  await manual.locator("[data-ranking-select]").selectOption("sotn");
  await expect(manual.locator("[data-ranking-select]")).toHaveValue("sotn");
  await manual.locator("[data-ranking-add-game]").click();
  await expect(manual.locator(".ranking-game b")).toHaveCount(2);
  await manual.locator('[data-ranking-up][data-game-id="sotn"]').click();
  await expect(manual.locator(".ranking-game b").first()).toHaveText("Castlevania: Symphony of the Night");

  await page.reload();
  await page.getByRole("button", { name: /Rankings/ }).click();
  const restored = page.locator(".ranking-card", { hasText: "Mi top personal" });
  await expect(restored.locator(".ranking-game b").first()).toHaveText("Castlevania: Symphony of the Night");
});


test("guarda progreso, objetivos y recursos externos en la ficha", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "＋ Añadir juego" }).click();
  await page.locator("#title").fill("Juego con progreso y recursos");
  await page.locator("#progress").fill("42");
  await page.locator("#objectives").fill("○ Derrotar al guardián\\n✓ Encontrar el mapa");
  await page.locator("#resources").fill("Guía | Guía completa | https://example.com/guia | Recorrido\\nMapa | Mapa interactivo | https://example.com/mapa | Zonas");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  const card = page.locator(".card", { hasText: "Juego con progreso y recursos" });
  await expect(card.locator(".game-progress")).toContainText("42%");
  await card.getByRole("button", { name: "Ficha" }).click();
  await expect(page.locator("#detail-content")).toContainText("42%");
  await expect(page.locator("#detail-content")).toContainText("Derrotar al guardián");
  await expect(page.locator("#detail-content a")).toHaveCount(2);
  await page.locator('[data-objective-toggle="0"]').click();
  await expect(page.locator('[data-objective-toggle="0"]')).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByRole("button", { name: /Mi biblioteca/ }).click();
  await page.locator(".card", { hasText: "Juego con progreso y recursos" }).getByRole("button", { name: "Ficha" }).click();
  await expect(page.locator("#detail-content")).toContainText("42%");
  await expect(page.locator('[data-objective-toggle="0"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#detail-content a")).toHaveCount(2);
});

test("rechaza URLs externas que no sean http o https", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "＋ Añadir juego" }).click();
  await page.locator("#title").fill("Juego URL inválida");
  await page.locator("#resources").fill("Truco | URL peligrosa | javascript:alert(1) | No debe guardarse");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#app-notice")).toContainText("URL no válida");
  await expect(page.locator("#dlg")).toBeVisible();
});
