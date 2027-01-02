const { test, expect } = require("@playwright/test");
const XLSX = require("../vendor/xlsx.full.min.js");

async function openAdminSection(page,key){await page.locator(`[data-admin-menu-open="${key}"]`).click();}

test("edita un juego y conserva los cambios después de recargar", { tag: "@core" }, async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card").first()).toBeVisible();

  await page.locator(".card").first().click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#dlg")).toBeVisible();
  const editedTitle = "Juego editado - prueba automática";
  await page.locator("#title").fill(editedTitle);
  await page.locator("#notes").evaluate((el,value)=>{el.value=value;}, "Persistencia verificada por Playwright");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await expect(page.locator("#dlg")).not.toBeVisible();
  await expect(page.locator(".card .title", { hasText: editedTitle })).toBeVisible();

  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card .title", { hasText: editedTitle })).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("añade un juego y lo mantiene tras recargar", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Nuevo juego - prueba automática");
  await page.locator("#status").selectOption("playing");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card .title", { hasText: "Nuevo juego - prueba automática" })).toBeVisible();

  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card .title", { hasText: "Nuevo juego - prueba automática" })).toBeVisible();
});



test("al añadir un juego desde IGDB consulta Game Pass y precio Xbox en segundo plano", async ({ page }) => {
  let gamePassRequest = null;
  let priceRequest = null;
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/search?q=*", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ results: [{
      igdbId: "igdb-new-9001", title: "Juego online Xbox - prueba", releaseYear: 2026,
      platforms: ["Xbox Series X|S"], genres: ["Acción"], developers: ["Estudio de prueba"],
      cover: "", summary: "Ficha de prueba"
    }] }) });
  });
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/gamepass/refresh", async route => {
    gamePassRequest = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      market: "ES", checkedAt: "2026-12-31T19:00:00.000Z", totalGames: 1, includedGames: 1,
      results: [{ id: gamePassRequest.games[0].id, included: true, platforms: ["console"], productIds: ["TEST-PRODUCT"] }]
    }) });
  });
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/store/price", async route => {
    priceRequest = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      status: "ok", title: "Juego online Xbox - prueba",
      price: { currentPrice: 19.99, regularPrice: 29.99, discountPercent: 33 },
      storeUrl: "https://www.xbox.com/es-ES/games/store/test", checkedAt: "2026-12-31T19:00:00.000Z"
    }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#igdb-query").fill("Juego online Xbox");
  await page.locator("#igdb-search").click();
  await page.locator("[data-igdb-index='0']").click();
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect.poll(() => gamePassRequest).not.toBeNull();
  await expect.poll(() => priceRequest).not.toBeNull();
  expect(gamePassRequest.games).toHaveLength(1);
  expect(gamePassRequest.games[0].title).toBe("Juego online Xbox - prueba");
  expect(priceRequest.title).toBe("Juego online Xbox - prueba");
  await expect.poll(async () => page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result.find(item => item.igdbId === "igdb-new-9001"));
      request.onerror = () => reject(request.error);
    });
    db.close();
    return result?.gamePassCatalogIncluded;
  })).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    const cache = JSON.parse(localStorage.getItem("gt-xbox-price-cache-v2") || "{}");
    const entry = Object.values(cache).find(item => item.libraryTitle === "Juego online Xbox - prueba");
    return entry?.price?.currentPrice ?? null;
  })).toBe(19.99);
});

test("si Game Pass o Microsoft Store fallan, el alta IGDB se conserva", async ({ page }) => {
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/search?q=*", route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ results: [{
      igdbId: "igdb-new-9002", title: "Juego sin servicios - prueba", releaseYear: 2026,
      platforms: ["Xbox Series X|S"], genres: [], developers: ["Estudio"], cover: ""
    }] })
  }));
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/gamepass/refresh", route => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ error: "Game Pass no disponible" })
  }));
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/store/price", route => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ error: "Store no disponible" })
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#igdb-query").fill("Juego sin servicios");
  await page.locator("#igdb-search").click();
  await page.locator("[data-igdb-index='0']").click();
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card .title", { hasText: "Juego sin servicios - prueba" })).toBeVisible();
});


test("actualiza una biblioteca antigua sin borrar juegos ni duplicar títulos", { tag: "@core" }, async ({ page }) => {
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
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card")).toHaveCount(15);
  await expect(page.locator(".card .title", { hasText: "Hollow Knight" })).toBeVisible();
  await page.locator(".card[data-game-card='hollow-knight']").click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#notes")).toHaveValue("Nota personal conservada");
});


test("las tarjetas del resumen abren la biblioteca con el filtro correcto", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /TERMINADOS/ }).click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator("#filter")).toHaveValue("completed");
  await expect(page.locator(".card")).toHaveCount(2);
});

test("el estado En cola se puede asignar, filtrar y consultar sin iniciar automáticamente el juego", async ({ page }) => {
  await page.goto("/");
  const queuedSummary = page.locator(".status-stat.status-queued");
  await expect(queuedSummary).toContainText("En cola");
  await expect(queuedSummary.locator("strong")).toHaveText("0");

  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego en cola - prueba automática");
  await expect(page.locator('#status option[value="queued"]')).toHaveText("En cola");
  await page.locator("#status").selectOption("queued");
  await expect(page.locator("#startedAt")).toHaveValue("");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await expect(page.locator(".status-stat.status-queued strong")).toHaveText("1");
  await page.locator(".status-stat.status-queued").click();
  await expect(page.locator("#filter")).toHaveValue("queued");
  await expect(page.locator(".game-card", { hasText: "Juego en cola - prueba automática" })).toBeVisible();

  const stored = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const game = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result.find(item => item.id && item.title === "Juego en cola - prueba automática"));
      request.onerror = () => reject(request.error);
    });
    db.close();
    return game;
  });
  expect(stored.status).toBe("queued");
  expect(stored.startedAt).toBeFalsy();
  expect(stored.completedAt).toBeFalsy();

  await page.locator('button[data-view="statistics"]').click();
  await expect(page.locator(".status-legend")).toContainText("En cola");
  await page.locator('button[data-view="rankings"]').click();
  await expect(page.locator('#ranking-status option[value="queued"]')).toHaveText("En cola");
});

test("los filtros de biblioteca son botones y recuerdan la última selección", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const playing = page.locator('[data-library-status="playing"]');
  await playing.click();
  await expect(playing).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#filter")).toHaveValue("playing");
  const visibleTitles = await page.locator("#list .game-card .title").allTextContents();
  expect(visibleTitles.length).toBeGreaterThan(0);
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator('[data-library-status="playing"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#filter")).toHaveValue("playing");
  await expect(page.locator("#list .game-card")).toHaveCount(visibleTitles.length);
});


test("guarda las fechas personales, las muestra en su sección y las recupera tras recargar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Ficha ampliada - prueba");
  await page.locator("#developer").fill("Estudio de prueba");
  await page.locator("#releaseYear").fill("2024");
  await page.locator("#difficulty").selectOption("hard");
  await page.locator("#startedAt").fill("2026-01-10");
  await page.locator("#completedAt").fill("2026-02-01");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();

  await page.reload();
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Ficha ampliada - prueba" }).click();
  await expect(page.locator('[data-detail-panel="play"]')).toContainText("Inicio");
  await expect(page.locator('[data-detail-panel="play"]')).toContainText("Finalización");
  await page.getByRole("button", { name: "Editar ficha" }).click();
  const personal = page.locator('[data-form-section="personal"]');
  await expect(personal.locator("#developer")).toHaveCount(0);
  await expect(personal.locator("#startedAt")).toHaveValue("2026-01-10");
  await expect(personal.locator("#completedAt")).toHaveValue("2026-02-01");
  await expect(personal.locator("#difficulty")).toHaveValue("hard");
  await expect(page.locator('[data-form-section="igdb"] #developer')).toHaveValue("Estudio de prueba");
  await expect(page.locator('[data-form-section="igdb"] #releaseYear')).toHaveValue("2024");

  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.reload();
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Ficha ampliada - prueba" }).click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#startedAt")).toHaveValue("2026-01-10");
  await expect(page.locator("#completedAt")).toHaveValue("2026-02-01");
});



test("ordena alfabéticamente los listados de Administración y las opciones de catálogos", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"data");

  const catalogKeys = ["statuses", "platforms", "genres", "difficulties", "tags"];
  for (const key of catalogKeys) {
    const section = page.locator('[data-catalog-section="' + key + '"]');
    await section.locator("summary").click();
    const labels = await section.locator(".catalog-item > span:first-child").allTextContents();
    const sorted = [...labels].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base", numeric: true }));
    expect(labels).toEqual(sorted);
  }

  await page.locator("[data-admin-menu-back]").click();
  await openAdminSection(page,"updates");
  for (const selector of ["#igdb-bulk-filter-status", "#igdb-bulk-filter-platform", "#igdb-bulk-filter-genre"]) {
    const values = await page.locator(selector + " option").evaluateAll(options =>
      options.map(option => option.textContent.trim()).filter(Boolean)
    );
    expect(values.slice(1)).toEqual([...values.slice(1)].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base", numeric: true })));
  }

  await page.getByRole("button", { name: "Añadir juego" }).click();
  for (const selector of ["#status", "#platform", "#difficulty"]) {
    const values = await page.locator(selector + " option").evaluateAll(options =>
      options.map(option => option.textContent.trim()).filter(Boolean)
    );
    const valuesToSort = selector === "#difficulty" && values[0] === "Sin especificar" ? values.slice(1) : values;
    expect(valuesToSort).toEqual([...valuesToSort].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base", numeric: true })));
  }
});

test("normaliza plataformas duplicadas, alias de Xbox y conserva los datos de las partidas", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("gt-catalogs", JSON.stringify({
      platforms: [
        { id: " Xbox   Series X ", label: " Xbox   Series X ", active: true },
        { id: "Xbox Series S", label: "Xbox Series S", active: true },
        { id: "Xbox Series X|S", label: "Xbox Series X|S", active: true },
        { id: "PS5", label: "PS5", active: true },
        { id: "PlayStation 5 ", label: "PlayStation 5 ", active: true }
      ]
    }));
    localStorage.setItem("gt-games", JSON.stringify([{
      id: "xbox-alias-preservation",
      title: "Juego de prueba de migración Xbox",
      status: "playing",
      platform: "Xbox Series S",
      platforms: ["Xbox Series X", "Xbox Series S", "Xbox Series X|S"],
      hours: 42.5,
      progress: 68,
      rating: 9.2,
      notes: "Nota personal que debe conservarse"
    }]));
  });
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"data");
  const section = page.locator('[data-catalog-section="platforms"]');
  await section.locator("summary").click();

  const labels = await section.locator(".catalog-item > span:first-child").allTextContents();
  expect(labels.filter(label => label === "Xbox Series X|S")).toHaveLength(1);
  expect(labels).not.toContain("Xbox Series X");
  expect(labels).not.toContain("Xbox Series S");
  expect(labels.filter(label => label === "PlayStation 5")).toHaveLength(1);
  expect(labels).not.toContain("PS5");
  expect(labels.every(label => label === label.trim() && !/\s{2,}/.test(label))).toBeTruthy();

  const migrated = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const games = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return games.find(game => game.id === "xbox-alias-preservation");
  });
  expect(migrated.platform).toBe("Xbox Series X|S");
  expect(migrated.platforms).toEqual(["Xbox Series X", "Xbox Series S", "Xbox Series X|S"]);
  expect(migrated).toMatchObject({
    hours: 42.5,
    progress: 68,
    rating: 9.2,
    notes: "Nota personal que debe conservarse"
  });

  page.once("dialog", dialog => dialog.accept("  Xbox Series S  "));
  await page.locator('[data-catalog-add="platforms"]').click();
  await expect(page.locator("#app-notice")).toContainText("Ese valor ya existe.");
  const updatedLabels = await section.locator(".catalog-item > span:first-child").allTextContents();
  expect(updatedLabels.filter(label => label === "Xbox Series X|S")).toHaveLength(1);
});
test("administra catálogos personalizados y los conserva al recargar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Administración/ }).click();
  await openAdminSection(page,"data");

  await page.locator('[data-catalog-section="platforms"] summary').click();
  page.once("dialog", dialog => dialog.accept("Steam Deck"));
  await page.locator('[data-catalog-add="platforms"]').click();
  await expect(page.locator(".catalog-item", { hasText: "Steam Deck" })).toBeVisible();

  await page.locator('[data-catalog-section="statuses"] summary').click();
  page.once("dialog", dialog => dialog.accept("En espera externa"));
  await page.locator('[data-catalog-add="statuses"]').click();
  await expect(page.locator(".catalog-item", { hasText: "En espera externa" })).toBeVisible();

  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con catálogos propios");
  await page.locator("#platform").selectOption("Steam Deck");
  await page.locator("#status").selectOption("en-espera-externa");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#app-notice")).toHaveText("Juego guardado correctamente.");

  await page.reload();
  await page.getByRole("button", { name: /Administración/ }).click();
  await openAdminSection(page,"data");
  await page.locator('[data-catalog-section="platforms"] summary').click();
  await expect(page.locator(".catalog-item", { hasText: "Steam Deck" })).toBeVisible();
  await page.locator('[data-catalog-section="statuses"] summary').click();
  await expect(page.locator(".catalog-item", { hasText: "En espera externa" })).toBeVisible();

  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego con catálogos propios" }).click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#platform")).toHaveValue("Steam Deck");
  await expect(page.locator("#status")).toHaveValue("en-espera-externa");
});


test("muestra la valoración personal y las notas IGDB y crítica en los rankings", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      const store = tx.objectStore("games");
      const request = store.get("hollow-knight");
      request.onsuccess = () => {
        const game = request.result;
        game.igdbRating = 87.6;
        game.aggregatedRating = 92.3;
        store.put(game);
      };
      request.onerror = () => reject(request.error);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });

  await page.reload();
  await page.getByRole("button", { name: /Rankings/ }).click();
  await page.locator("#ranking-name").fill("Comparativa de notas");
  await page.locator("#ranking-mode").selectOption("rating");
  await page.getByRole("button", { name: "Crear ranking" }).click();

  const row = page.locator(".ranking-card", { hasText: "Comparativa de notas" }).locator(".ranking-row", { hasText: "Hollow Knight" });
  await expect(row.locator(".ranking-score")).toHaveText("10.0/10");
  await expect(row.locator('[data-ranking-score-source="igdb"]')).toContainText("87.6");
  await expect(row.locator('[data-ranking-score-source="critica"]')).toContainText("92.3");
  await expect(row.locator(".ranking-secondary-score")).toHaveCount(2);

  await page.setViewportSize({ width: 375, height: 812 });
  const rowBox = await row.boundingBox();
  expect(rowBox).not.toBeNull();
  expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(375);
});

test("crea rankings automáticos filtrados y rankings manuales que conservan su orden", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Rankings/ }).click();

  await page.locator("#ranking-name").fill("Mejores metroidvania");
  await page.locator("#ranking-mode").selectOption("rating");
  await page.locator('[data-ranking-filter-tab="catalog"]').click();
  await expect(page.locator("#ranking-genre")).toBeVisible();
  await page.locator("#ranking-genre").selectOption("Metroidvania");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const automatic = page.locator(".ranking-card", { hasText: "Mejores metroidvania" });
  await expect(automatic).toContainText("Hollow Knight");
  await expect(automatic).not.toContainText("Cuphead");

  await page.locator("#ranking-name").fill("Mi top personal");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.locator("#ranking-genre").selectOption("");
  await page.getByRole("button", { name: "Crear ranking" }).click();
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


test("organiza la ficha por pestañas y permite gestionar anexos y progreso interactivo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con anexos y progreso");
  await page.locator("#progress").fill("42");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  const card = page.locator(".card", { hasText: "Juego con anexos y progreso" });
  await expect(card.locator(".game-progress")).toContainText("42%");
  await card.click();
  await expect(page.getByRole("heading", { name: "Objetivos opcionales" })).toHaveCount(0);
  await expect(page.locator('[data-detail-tab="play"]')).toHaveClass(/active/);
  await expect(page.locator("#detail-progress")).toHaveValue("42");
  await page.locator("#detail-progress").evaluate(el => { el.value = "67"; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); });
  await expect(page.locator("#detail-progress-value")).toHaveText("67%");
  await page.locator('[data-detail-tab="notes"]').click();
  await page.getByRole("button", { name: "Añadir nota" }).click();
  await page.locator("#structured-note-type").selectOption("objective");
  await page.locator("#structured-note-title").fill("Derrotar al guardián");
  await page.locator("#structured-note-text").fill("Encontrar el mapa antes del combate.");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.locator("#structured-note-list")).toContainText("Derrotar al guardián");
  await page.locator('[data-detail-tab="annexes"]').click();
  await page.getByRole("button", { name: "Añadir anexo" }).click();
  await page.locator("#annex-type").selectOption({ label: "Guía" });
  await page.locator("#annex-title").fill("Guía completa");
  await page.locator("#annex-url").fill("https://example.com/guia");
  await page.locator("#annex-description").fill("Recorrido y coleccionables");
  await page.getByRole("button", { name: "Guardar anexo" }).click();
  await expect(page.locator("#detail-content a[href='https://example.com/guia']")).toBeVisible();
  await expect(page.locator("#detail-content")).toContainText("Guía completa");
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego con anexos y progreso" }).click();
  await page.locator('[data-detail-tab="play"]').click();
  await expect(page.locator("#detail-progress")).toHaveValue("67");
  await page.locator('[data-detail-tab="annexes"]').click();
  await expect(page.locator("#detail-content")).toContainText("Guía completa");
});

test("permite editar y eliminar anexos de una ficha", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con anexo editable");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego con anexo editable" }).click();
  await page.locator('[data-detail-tab="annexes"]').click();
  await page.getByRole("button", { name: "Añadir anexo" }).click();
  await page.locator("#annex-title").fill("Recurso inicial");
  await page.locator("#annex-url").fill("https://example.com/recurso");
  await page.getByRole("button", { name: "Guardar anexo" }).click();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#detail-content [data-annex-delete]").click();
  await expect(page.locator("#detail-content")).toContainText("Todavía no hay anexos");
});

test("añade juegos a deseados, muestra icono, avance y horas y los excluye de estadísticas de colección", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego en deseados");
  await page.locator("#status").selectOption("wishlist");
  await page.locator("#progress").fill("25");
  await page.locator("#hours").fill("0");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="library"]').click();
  const card = page.locator(".card", { hasText: "Juego en deseados" });
  await expect(card.locator(".card-status-icon")).toHaveAttribute("aria-label", "Estado: En deseados");
  await expect(card.locator(".card-status-icon")).toHaveText("⭐");
  await expect(card.locator(".game-progress")).toContainText("25%");
  await expect(card.locator(".hours-value")).toContainText("0.0 h");

  await page.getByRole("button", { name: /Estadísticas/ }).click();
  await expect(page.locator(".overview-card").first()).toContainText("JUEGOS EN COLECCIÓN");
  await expect(page.locator(".overview-card").first()).toContainText("1 en deseados");

  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego en deseados" }).click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await page.locator("#status").selectOption("playing");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator(".card", { hasText: "Juego en deseados" }).locator(".card-status-icon")).toHaveAttribute("aria-label", "Estado: Jugando");
});

test("rechaza URLs externas que no sean http o https", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego URL inválida");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego URL inválida" }).click();
  await page.locator("[data-detail-tab=annexes]").click();
  await page.getByRole("button", { name: "Añadir anexo" }).click();
  await page.locator("#annex-title").fill("URL FTP");
  await page.locator("#annex-url").fill("ftp://example.com/file");
  await page.getByRole("button", { name: "Guardar anexo" }).click();
  await expect(page.locator("#app-notice")).toContainText("URL http o https");
  await expect(page.locator("#annex-form")).toBeVisible();
});

test("tarjetas abren el detalle directamente",async({page})=>{await page.goto("/");await page.locator('button[data-view="library"]').click();const c=page.locator(".card").first();await expect(c.locator("[data-edit],[data-details]")).toHaveCount(0);await c.click();await expect(page.locator("#detail-dialog")).toBeVisible();});
test("las filas de ranking abren el detalle",async({page})=>{await page.goto("/");await page.getByRole("button",{name:/Rankings/}).click();await page.locator("#ranking-name").fill("Ranking navegable");await page.locator("#ranking-mode").selectOption("manual");await page.getByRole("button",{name:"Crear ranking"}).click();const r=page.locator(".ranking-card",{hasText:"Ranking navegable"});await r.locator("[data-ranking-select]").selectOption("hollow-knight");await r.locator("[data-ranking-add-game]").click();await r.locator("[data-ranking-game='hollow-knight']").click();await expect(page.locator("#detail-content h2")).toHaveText("Hollow Knight");});
test("exporta CSV e importa una fila CSV",async({page})=>{await page.goto("/");await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");const dp=page.waitForEvent("download");await page.locator("[data-export='csv']").click();expect((await dp).suggestedFilename()).toContain(".csv");const dialogPromise=page.waitForEvent("dialog");await page.locator("#import-file").setInputFiles({name:"games.csv",mimeType:"text/csv",buffer:Buffer.from('title,status,genres\n"Juego importado",playing,Metroidvania')});await (await dialogPromise).accept();await expect(page.locator("#app-notice")).toContainText("Importación completada");await page.locator('button[data-view="library"]').click();await expect(page.locator("#list .game-card",{hasText:"Juego importado"})).toBeVisible();});


test("importación y exportación solo aparecen en Administración",async({page})=>{
 await page.goto("/");
 await expect(page.locator("[data-export],#import-btn,#import-file")).toHaveCount(0);
 await page.locator('button[data-view="library"]').click();
 await expect(page.locator("[data-export],#import-btn,#import-file")).toHaveCount(0);
 await page.getByRole("button",{name:/Estadísticas/}).click();
 await expect(page.locator("[data-export],#import-btn,#import-file")).toHaveCount(0);
 await page.getByRole("button",{name:/Administración/}).click();
  await openAdminSection(page,"import-export");
 await expect(page.locator("[data-export]")).toHaveCount(4);
 await expect(page.locator("#import-btn")).toBeVisible();
 await expect(page.locator("#import-file")).toHaveCount(1);
});


test("importa una lista TXT con un juego por línea",async({page})=>{
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
 const dialogPromise=page.waitForEvent("dialog");
 await page.locator("#import-file").setInputFiles({name:"lista.txt",mimeType:"text/plain",buffer:Buffer.from("Hollow Knight\n- Juego TXT Uno\n3. Juego TXT Dos")});
 await (await dialogPromise).accept();
 await expect(page.locator("#app-notice")).toContainText("Importación completada");
 await page.locator('button[data-view="library"]').click();
 for (const title of ["Hollow Knight","Juego TXT Uno","Juego TXT Dos"]) {
  await expect(page.locator("#list .game-card",{hasText:title})).toBeVisible();
 }
 await expect(page.locator("#list .game-card",{hasText:"Hollow Knight"}).locator(".info .card-heading > .meta")).toContainText("Metroidvania");
});

test("importa XML con campos traducidos y mapea título, estado y plataforma",async({page})=>{
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
 const dialogPromise=page.waitForEvent("dialog");
 const xml='<games><game><nombre>Juego XML</nombre><estado>playing</estado><plataforma>Xbox Series S</plataforma><generos>Metroidvania;Acción</generos><nota>8.5</nota></game></games>';
 await page.locator("#import-file").setInputFiles({name:"biblioteca.xml",mimeType:"application/xml",buffer:Buffer.from(xml)});
 await (await dialogPromise).accept();
 await expect(page.locator("#app-notice")).toContainText("Importación completada");
 await page.locator('button[data-view="library"]').click();
 const card=page.locator("#list .game-card",{hasText:"Juego XML"});
 await expect(card).toBeVisible();
 await card.click();
 await page.getByRole("button",{name:"Editar ficha"}).click();
 await expect(page.locator("#status")).toHaveValue("playing");
 await expect(page.locator("#platform")).toHaveValue("Xbox Series X|S");
 await expect(page.locator("#rating")).toHaveValue("8.5");
});

test("importa CSV con separador punto y coma y encabezados alternativos",async({page})=>{
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
 const dialogPromise=page.waitForEvent("dialog");
 await page.locator("#import-file").setInputFiles({name:"juegos.csv",mimeType:"text/csv",buffer:Buffer.from("Nombre;Estado;Plataforma;Género\nJuego CSV;playing;Xbox Series S;Metroidvania")});
 await (await dialogPromise).accept();
 await expect(page.locator("#app-notice")).toContainText("Importación completada");
 await page.locator('button[data-view="library"]').click();
 const card=page.locator("#list .game-card",{hasText:"Juego CSV"});
 await expect(card).toBeVisible();
 await card.click();
 await page.getByRole("button",{name:"Editar ficha"}).click();
 await expect(page.locator("#status")).toHaveValue("playing");
 await expect(page.locator("#platform")).toHaveValue("Xbox Series X|S");
 await expect(page.locator('input[name="game-genre"][value="Metroidvania"]')).toBeChecked();
});


test("edita correctamente fichas importadas con listas en texto plano",async({page})=>{
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
 const dialogPromise=page.waitForEvent("dialog");
 const csv="title,gameModes,themes,playerPerspectives,platforms\nJuego con listas,Single-player|Co-op,Fantasy|Action,Side view|Third person,Xbox|PC";
 await page.locator("#import-file").setInputFiles({name:"listas.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
 await (await dialogPromise).accept();
 await expect(page.locator("#app-notice")).toContainText("Importación completada");
 await page.locator('button[data-view="library"]').click();
 await page.locator(".card",{hasText:"Juego con listas"}).click();
 await page.getByRole("button",{name:"Editar ficha"}).click();
 await expect(page.locator("#gameModes")).toHaveValue("Single-player, Co-op");
 await expect(page.locator("#themes")).toHaveValue("Fantasy, Action");
 await expect(page.locator("#playerPerspectives")).toHaveValue("Side view, Third person");
});

test("mantenimiento elimina imágenes incrustadas pero conserva portadas online",async({page})=>{
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
 const importDialog=page.waitForEvent("dialog");
 const backup={games:[
  {id:"embedded-cover",title:"Portada incrustada",cover:"data:image/png;base64,AAAA",status:"untracked"},
  {id:"online-cover",title:"Portada online",cover:"https://example.com/cover.jpg",status:"untracked"}
 ]};
 await page.locator("#import-file").setInputFiles({name:"covers.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
 await (await importDialog).accept();
 await expect(page.locator("#app-notice")).toContainText("Importación completada");
 await page.locator("[data-admin-menu-back]").click();
 await openAdminSection(page,"maintenance");
 await expect(page.locator(".maintenance-panel")).toContainText("Imágenes incrustadas: 1");
 page.once("dialog",dialog=>dialog.accept());
 await page.locator('[data-maintenance="images"]').click();
 await expect(page.locator(".maintenance-panel")).toContainText("Imágenes incrustadas: 0");
 const covers=await page.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("gt-db");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});const rows=await new Promise((resolve,reject)=>{const r=db.transaction("games").objectStore("games").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return Object.fromEntries(rows.map(g=>[g.id,g.cover]));});
 expect(covers["embedded-cover"]).toBe("");
 expect(covers["online-cover"]).toBe("https://example.com/cover.jpg");
});

test("borrar todos los datos no vuelve a insertar los juegos de ejemplo",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:/Administración/}).click();
  await openAdminSection(page,"maintenance");
 page.on("dialog",dialog=>dialog.type()==="prompt" ? dialog.accept("BORRAR") : dialog.accept());
 await page.locator('[data-maintenance="all"]').click();
 await expect(page.locator("#app-notice")).toContainText("Se han borrado todos los datos");
 await page.reload();
 await page.locator('button[data-view="library"]').click();
 await expect(page.locator("#list .game-card")).toHaveCount(0);
});


test("permite borrar la caché offline desde Administración",async({page})=>{
 await page.goto("/");
 await page.evaluate(async()=>{await caches.open("game-tracker-test-cache");});
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"maintenance");
 page.once("dialog",dialog=>dialog.accept());
 await page.locator('[data-maintenance="cache"]').click();
 await expect.poll(()=>page.evaluate(async()=>(await caches.keys()).includes("game-tracker-test-cache"))).toBe(false);
});

test("diagnostica y limpia cachés técnicas sin borrar la biblioteca",async({page})=>{
 await page.goto("/");
 await page.evaluate(async()=>{await caches.open("game-tracker-test-cache");});
 await page.locator('button[data-view="library"]').click();
 const initialCount=await page.locator("#list .game-card").count();
 await page.locator('button[data-view="admin"]').click();
 await openAdminSection(page,"maintenance");
 await expect(page.locator("#cache-diagnostics")).toContainText("game-tracker-test-cache");
 await expect(page.locator("#cache-diagnostics")).toContainText("cachés técnicas");
 page.once("dialog",dialog=>dialog.accept());
 await page.locator('[data-maintenance="refresh"]').click();
 await expect(page.locator("#heading")).toHaveText("Resumen");
 await expect.poll(()=>page.evaluate(async()=>(await caches.keys()).some(key=>key.startsWith("game-tracker-")))).toBe(false);
 await page.locator('button[data-view="library"]').click();
 await expect(page.locator("#list .game-card")).toHaveCount(initialCount);
});

test("muestra la compañía en tarjeta y guarda el progreso al cambiarlo",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Añadir juego"}).click();
 await page.locator("#title").fill("Juego con compañía");await page.locator("#developer").fill("Estudio de prueba");await page.locator("#company").fill("Compañía de prueba");
 await page.getByRole("button",{name:"Guardar juego"}).click();await page.locator('button[data-view="library"]').click();
 const card=page.locator(".card",{hasText:"Juego con compañía"});await expect(card.locator(".info .card-heading > .meta")).toContainText("Compañía de prueba");await card.click();
 await page.locator('[data-detail-tab="play"]').click();await page.locator("#detail-progress").evaluate(el=>{el.value="73";el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));});
 await page.reload();await page.locator('button[data-view="library"]').click();await page.locator(".card",{hasText:"Juego con compañía"}).click();await page.locator('[data-detail-tab="play"]').click();await expect(page.locator("#detail-progress")).toHaveValue("73");
});
test("ofrece traducción manual y conserva el original solo al solicitarla",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Añadir juego"}).click();await page.locator("#summary").fill("A brave knight explores a forgotten kingdom.");
 await expect(page.locator("#summary-translate")).toBeVisible();await expect(page.locator("#summary-original")).toHaveValue("");
});

test("permite traducir la sinopsis desde la ficha sin editar y conserva el original",async({page})=>{
 await page.route("https://api.mymemory.translated.net/**",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({responseStatus:200,responseData:{translatedText:"Un valiente caballero explora un reino olvidado."}})}));
 await page.goto("/");await page.getByRole("button",{name:"Añadir juego"}).click();
 await page.locator("#title").fill("Juego traducible");await page.locator("#summary").fill("A brave knight explores a forgotten kingdom.");
 await page.getByRole("button",{name:"Guardar juego"}).click();await page.locator('button[data-view="library"]').click();
 await page.locator(".card",{hasText:"Juego traducible"}).click();
 await page.locator('[data-detail-tab="info"]').click();
 await expect(page.locator("#detail-summary-translate")).toHaveText("Traducir al español");
 await page.locator("#detail-summary-translate").click();
 await expect(page.locator("#detail-summary-translation")).toContainText("Un valiente caballero explora un reino olvidado.");
 await expect(page.locator(".detail-summary").first()).toContainText("A brave knight explores a forgotten kingdom.");
 await page.reload();await page.locator('button[data-view="library"]').click();await page.locator(".card",{hasText:"Juego traducible"}).click();
 await page.locator('[data-detail-tab="info"]').click();
 await page.locator("#detail-summary-translate").click();
 await expect(page.locator("#detail-summary-translation")).toContainText("Un valiente caballero explora un reino olvidado.");
 await page.getByRole("button",{name:"Editar ficha"}).click();
 await page.locator("#summary").fill("A different story about a brave explorer.");
 await page.getByRole("button",{name:"Guardar juego"}).click();
 await page.locator(".card",{hasText:"Juego traducible"}).click();
 await page.locator('[data-detail-tab="info"]').click();
 await expect(page.locator("#detail-summary-translate")).toHaveText("Traducir al español");
 await expect(page.locator("#detail-summary-translation")).toBeHidden();
});


test("la actualización masiva de Game Pass marca solo coincidencias exactas y permite filtrar la biblioteca",async({page})=>{
 await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/gamepass/refresh",async route=>{
  const request=route.request().postDataJSON();
  const results=request.games.map(game=>({id:game.id,included:game.title==="Hollow Knight",platforms:game.title==="Hollow Knight"?["console"]:[],productIds:game.title==="Hollow Knight"?["HK-TEST"]:[]}));
  await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({market:"ES",checkedAt:"2026-12-30T15:00:00.000Z",catalogProductCount:1,totalGames:results.length,includedGames:1,results})});
 });
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
 await openAdminSection(page,"services");
 await expect(page.locator("#gamepass-sync-run")).toBeVisible();
 await page.locator("#gamepass-sync-run").click();
 await expect(page.locator("#app-notice")).toContainText("1 de");
 await page.locator('button[data-view="library"]').click();
 const included=page.locator('.game-card[data-game-card="hollow-knight"]');
 const excluded=page.locator(".game-card",{hasText:"Aeterna Noctis"});
 await expect(included.locator(".gamepass-badge")).toHaveText("Game Pass included");
 await expect(excluded.locator(".gamepass-badge")).toHaveCount(0);
 await included.click();
 await expect(page.locator(".detail-title .gamepass-badge")).toHaveText("Game Pass included");
 await page.locator('[data-detail-tab="xbox"]').click();
 await expect(page.locator(".detail-title .gamepass-badge")).toHaveText("Game Pass included");
 await expect(page.locator(".gamepass-detail-section")).toHaveCount(0);
 await page.locator("#detail-close").click();
 await page.locator('[data-library-gamepass="included"]').click();
 await expect(page.locator("#list .game-card")).toHaveCount(1);
 await expect(page.locator('#list .game-card[data-game-card="hollow-knight"]')).toBeVisible();
});

test("un fallo del catálogo Game Pass conserva la biblioteca sin cambios",async({page})=>{
 await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/gamepass/refresh",route=>route.fulfill({status:502,contentType:"application/json",body:JSON.stringify({error:"Catálogo temporalmente no disponible"})}));
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
 await openAdminSection(page,"services");
 await page.locator("#gamepass-sync-run").click();
 await expect(page.locator("#app-notice")).toContainText("Catálogo temporalmente no disponible");
 await page.locator('button[data-view="library"]').click();
 await expect(page.locator('.game-card[data-game-card="hollow-knight"] .gamepass-badge')).toHaveCount(0);
});

test("permite seleccionar varios géneros, añadir uno nuevo y filtrar desde estadísticas",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Añadir juego"}).click();
 await page.locator("#title").fill("Juego multigénero");await page.locator('input[name="game-genre"][value="Metroidvania"]').check();await page.locator("#genre-new-name").fill("Prueba género");await page.locator("[data-genre-add]").click();await page.locator('input[name="game-genre"][value="Prueba género"]').check();
 await page.getByRole("button",{name:"Guardar juego"}).click();await page.locator('button[data-view="library"]').click();
 const card=page.locator(".game-card",{hasText:"Juego multigénero"});await expect(card.locator(".info .card-heading > .meta").first()).toContainText("Metroidvania");await expect(card.locator(".info .card-heading > .meta").first()).toContainText("Prueba género");
 await page.locator('button[data-view="statistics"]').click();await page.locator('[data-genre-filter="Prueba género"]').click();
 await expect(page.locator("#heading")).toHaveText("Mi biblioteca");await expect(page.locator("#list .game-card")).toHaveCount(1);await expect(page.locator("#list .game-card")).toContainText("Juego multigénero");
});


test("recupera la versión más reciente si IndexedDB falla y evita volver a una copia antigua", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego guardado en respaldo local");
  await page.evaluate(() => {
    const nativeTransaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (stores, mode, ...options) {
      if (mode === "readwrite") throw new Error("Fallo de IndexedDB simulado");
      return nativeTransaction.call(this, stores, mode, ...options);
    };
  });
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#app-notice")).toContainText("guardado correctamente");
  const fallback = await page.evaluate(() => ({
    mode: localStorage.getItem("gt-storage-mode"),
    snapshot: JSON.parse(localStorage.getItem("gt-snapshot") || "null")
  }));
  expect(fallback.mode).toBe("localstorage");
  expect(fallback.snapshot.games.some(game => game.title === "Juego guardado en respaldo local")).toBe(true);

  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".game-card", { hasText: "Juego guardado en respaldo local" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("gt-storage-mode"))).toBeNull();
  const recovered = await page.evaluate(async () => {
    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const request = database.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return rows.some(game => game.title === "Juego guardado en respaldo local");
  });
  expect(recovered).toBe(true);
});

test("restaura una copia JSON completa sustituyendo exactamente la colección", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const backup = {
    version: 3,
    exportedAt: "2026-12-27T00:00:00.000Z",
    games: [{
      id: "restored-only-game",
      title: "Solo existe en la copia",
      status: "playing",
      genres: ["Metroidvania", "Acción"],
      platform: "Xbox Series S",
      rating: 9,
      hours: 12,
      progress: 50
    }],
    catalogs: {
      statuses: [
        { id: "untracked", label: "Sin estado", active: true },
        { id: "backlog", label: "Pendiente", active: true },
        { id: "wishlist", label: "En deseados", active: true },
        { id: "playing", label: "Jugando", active: true },
        { id: "paused", label: "En pausa", active: true },
        { id: "completed", label: "Terminado", active: true },
        { id: "dropped", label: "Abandonado", active: true }
      ],
      platforms: [], genres: [], developers: [], publishers: [], difficulties: [], tags: []
    },
    rankings: []
  };
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "copia-completa.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await (await confirmation).accept();
  await expect(page.locator("#app-notice")).toContainText("Copia completa restaurada");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card")).toHaveCount(1);
  await expect(page.locator("#list .game-card")).toContainText("Solo existe en la copia");

  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card")).toHaveCount(1);
  await expect(page.locator("#list .game-card")).toContainText("Solo existe en la copia");
});


test("rechaza valores numéricos fuera de rango sin modificar la biblioteca", { tag: "@core" }, async({page})=>{
 await page.goto("/");
 await page.locator('button[data-view="library"]').click();
 const before=await page.locator("#list .game-card").count();
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
 await page.locator("#import-file").setInputFiles({name:"nota-invalida.csv",mimeType:"text/csv",buffer:Buffer.from("title,rating\nJuego inválido,99")});
 await expect(page.locator("#app-notice")).toContainText("fuera del rango permitido");
 await page.locator('button[data-view="library"]').click();
 await expect(page.locator("#list .game-card")).toHaveCount(before);
 await expect(page.locator("#list")).not.toContainText("Juego inválido");
});

test("rechaza títulos duplicados dentro del mismo archivo antes de confirmar", { tag: "@core" }, async({page})=>{
 await page.goto("/");
 await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
 await page.locator("#import-file").setInputFiles({name:"duplicados.csv",mimeType:"text/csv",buffer:Buffer.from("title,rating\nJuego repetido,8\nJuego repetido,9")});
 await expect(page.locator("#app-notice")).toContainText("títulos repetidos");
 await page.locator('button[data-view="library"]').click();
 await expect(page.locator("#list .game-card",{hasText:"Juego repetido"})).toHaveCount(0);
});


test("la importación incremental actualiza por título sin duplicar y conserva campos personales ausentes", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const before = await page.locator("#list .game-card").count();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "actualizacion.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("title,rating\nHOLLOW KNIGHT,9.5")
  });
  await (await confirmation).accept();
  await expect(page.locator("#app-notice")).toContainText("1 actualizados");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card")).toHaveCount(before);
  const card = page.locator("#list .game-card", { hasText: "Hollow Knight" });
  await expect(card).toBeVisible();
  // Pulsa el título, no el centro de la tarjeta: allí puede quedar el botón anidado de eliminar.
  await card.locator(".title").click();
  await expect(page.locator("#detail-dialog")).toBeVisible();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#rating")).toHaveValue("9.5");
  await expect(page.locator("#notes")).toHaveValue("Uno de tus grandes favoritos. Referencia absoluta.");
});

test("cancelar la restauración de una copia completa no modifica juegos ni configuración", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const beforeTitles = await page.locator("#list .game-card .title").allTextContents();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const backup = {
    version: 3,
    exportedAt: "2026-12-27T00:00:00.000Z",
    games: [{ id: "cancelled-restore", title: "No debe restaurarse", status: "playing" }],
    catalogs: {
      statuses: [
        { id: "untracked", label: "Sin estado", active: true },
        { id: "backlog", label: "Pendiente", active: true },
        { id: "wishlist", label: "En deseados", active: true },
        { id: "playing", label: "Jugando", active: true },
        { id: "paused", label: "En pausa", active: true },
        { id: "completed", label: "Terminado", active: true },
        { id: "dropped", label: "Abandonado", active: true }
      ],
      platforms: [], genres: [], developers: [], publishers: [], difficulties: [], tags: []
    },
    rankings: []
  };
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "copia-que-se-cancelara.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await (await confirmation).dismiss();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card .title")).toHaveText(beforeTitles);
  await expect(page.locator("#list")).not.toContainText("No debe restaurarse");
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card .title")).toHaveText(beforeTitles);
});


test("importa un Excel XLSX real y conserva campos básicos y multigénero", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.XLSX));
  expect(await page.locator('script[src*="xlsx.full.min.js"]').getAttribute("src")).toContain("/vendor/xlsx.full.min.js");
  const externalRequests = [];
  page.on("request", request => { if (!request.url().startsWith(new URL(page.url()).origin)) externalRequests.push(request.url()); });
  await context.setOffline(true);
  // Genera el archivo en Node para que la prueba mida la importación del navegador,
  // no el coste de generar un XLSX dentro de Chromium.
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet([
    { Nombre: "Juego desde Excel", Estado: "playing", Plataforma: "Xbox Series S", Géneros: "Metroidvania;Acción", Nota: 8.5, Horas: 12 }
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, "Juegos");
  // Playwright requiere un Buffer de Node real; normalizamos la salida de SheetJS
  // para evitar que setInputFiles la interprete como una cadena base64 inválida.
  const buffer = Buffer.from(XLSX.write(workbook, { bookType: "xlsx", type: "buffer" }));
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  // Acepta la confirmación de la vista previa. No dependemos del aviso temporal,
  // que puede desaparecer antes de que Playwright lo observe.
  page.on("dialog", dialog => dialog.accept());
  await page.locator("#import-file").setInputFiles({
    name: "biblioteca.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer
  });
  await page.locator('button[data-view="library"]').click();
  const card = page.locator("#list .game-card", { hasText: "Juego desde Excel" });
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(card).toBeVisible();
  console.log("[xlsx-test] tarjeta visible");
  await card.locator(".title").click();
  console.log("[xlsx-test] título pulsado");
  await expect(page.locator(".detail-title")).toBeVisible();
  console.log("[xlsx-test] ficha abierta");
  await page.getByRole("button", { name: "Editar ficha" }).click();
  console.log("[xlsx-test] edición abierta");
  console.log("[xlsx-test] valores del formulario", await page.locator("#status").inputValue(), await page.locator("#platform").inputValue(), await page.locator("#rating").inputValue(), await page.locator("#hours").inputValue());
  await expect(page.locator("#status")).toHaveValue("playing");
  console.log("[xlsx-test] estado correcto");
  await expect(page.locator("#platform")).toHaveValue("Xbox Series X|S");
  console.log("[xlsx-test] plataforma correcta");
  await expect(page.locator("#rating")).toHaveValue("8.5");
  console.log("[xlsx-test] nota correcta");
  await expect(page.locator("#hours")).toHaveValue("12");
  console.log("[xlsx-test] horas correctas");
  await expect(page.locator('input[name="game-genre"][value="Metroidvania"]')).toBeChecked();
  console.log("[xlsx-test] género Metroidvania correcto");
  await expect(page.locator('input[name="game-genre"][value="Acción"]')).toBeChecked();
  console.log("[xlsx-test] género Acción correcto");
  // Cierra el diálogo de edición antes de navegar al panel de administración.
  await page.keyboard.press("Escape");
  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const downloadPromise = page.waitForEvent("download");
  await page.locator('[data-export="xlsx"]').click();
  expect((await downloadPromise).suggestedFilename()).toBe("game-tracker-games.xlsx");
  expect(externalRequests).toEqual([]);
});

test("exporta e importa una copia JSON completa conservando catálogo, ranking y datos de juego", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Rankings/ }).click();
  await page.locator("#ranking-name").fill("Ranking de respaldo");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const ranking = page.locator(".ranking-card", { hasText: "Ranking de respaldo" });
  await ranking.locator("[data-ranking-select]").selectOption("hollow-knight");
  await ranking.locator("[data-ranking-add-game]").click();

  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const downloadPromise = page.waitForEvent("download");
  await page.locator("[data-export='json']").click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const backup = Buffer.concat(chunks);
  const parsed = JSON.parse(backup.toString("utf8"));
  expect(parsed.version).toBe(3);
  expect(parsed.games.some(game => game.title === "Hollow Knight")).toBe(true);
  expect(parsed.rankings.some(item => item.name === "Ranking de respaldo")).toBe(true);

  await page.locator('button[data-view="library"]').click();
  const before = await page.locator("#list .game-card").count();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "backup-roundtrip.json",
    mimeType: "application/json",
    buffer: backup
  });
  await (await confirmation).accept();
  await expect(page.locator("#app-notice")).toContainText("Copia completa restaurada");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card")).toHaveCount(before);
  await page.locator('button[data-view="rankings"]').click();
  await expect(page.locator(".ranking-card", { hasText: "Ranking de respaldo" })).toContainText("Hollow Knight");
});

test("rechaza XML mal formado y no altera la biblioteca", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const before = await page.locator("#list .game-card").count();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  await page.locator("#import-file").setInputFiles({
    name: "xml-roto.xml",
    mimeType: "application/xml",
    buffer: Buffer.from("<games><game><title>Juego roto</title></games>")
  });
  await expect(page.locator("#app-notice")).toContainText("estructura válida");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card")).toHaveCount(before);
  await expect(page.locator("#list")).not.toContainText("Juego roto");
});

test("rechaza campos complejos JSON mal formados sin modificar la biblioteca", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const before = await page.locator("#list .game-card").count();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  await page.locator("#import-file").setInputFiles({
    name: "objetivos-invalidos.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('title,objectives\n"Juego con objetivos rotos","[{mal JSON]"')
  });
  await expect(page.locator("#app-notice")).toContainText("datos estructurados");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card")).toHaveCount(before);
  await expect(page.locator("#list")).not.toContainText("Juego con objetivos rotos");
});


test("importa TXT con listas numeradas y viñetas sin crear entradas vacías", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const before = await page.locator("#list .game-card").count();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "lista-juegos.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("\uFEFF1. Juego TXT uno\r\n• Juego TXT dos\r\n\r\n- Juego TXT tres")
  });
  await (await confirmation).accept();
  await expect(page.locator("#app-notice")).toContainText("3 nuevos y 0 actualizados");
  await page.locator('button[data-view="library"]').click();
  for (const title of ["Juego TXT uno", "Juego TXT dos", "Juego TXT tres"]) {
    await expect(page.locator("#list .game-card", { hasText: title })).toBeVisible();
  }
  await expect(page.locator("#list .game-card")).toHaveCount(before + 3);
});

test("importa XML válido con varios juegos y mapea sus campos", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "biblioteca.xml",
    mimeType: "application/xml",
    buffer: Buffer.from('<games><game><title>Juego XML uno</title><status>playing</status><rating>8</rating></game><game title="Juego XML dos"><platform>Xbox Series S</platform></game></games>')
  });
  await (await confirmation).accept();
  await expect(page.locator("#app-notice")).toContainText("2 nuevos y 0 actualizados");
  await page.locator('button[data-view="library"]').click();
  const first = page.locator("#list .game-card", { hasText: "Juego XML uno" });
  const second = page.locator("#list .game-card", { hasText: "Juego XML dos" });
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await first.click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#status")).toHaveValue("playing");
  await expect(page.locator("#rating")).toHaveValue("8");
});

test("CSV respeta comas, comillas escapadas y saltos de línea dentro de campos", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "campos-csv.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('title,notes\r\n"Juego, con coma","Primera línea\r\nDijo ""hola"""')
  });
  await (await confirmation).accept();
  await expect(page.locator("#app-notice")).toContainText("1 nuevos y 0 actualizados");
  await page.locator('button[data-view="library"]').click();
  const card = page.locator("#list .game-card", { hasText: "Juego, con coma" });
  await expect(card).toBeVisible();
  await card.click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#notes")).toHaveValue('Primera línea\nDijo "hola"');
});

test("rechaza identificadores duplicados en JSON sin modificar la biblioteca", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const before = await page.locator("#list .game-card").count();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const payload = [
    { id: "same-id", title: "Primer juego duplicado" },
    { id: "same-id", title: "Segundo juego duplicado" }
  ];
  await page.locator("#import-file").setInputFiles({
    name: "ids-duplicados.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator("#app-notice")).toContainText("identificadores repetidos");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card")).toHaveCount(before);
  await expect(page.locator("#list")).not.toContainText("Primer juego duplicado");
  await expect(page.locator("#list")).not.toContainText("Segundo juego duplicado");
});

test("cancelar una importación incremental no modifica la biblioteca", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  const beforeTitles = await page.locator("#list .game-card .title").allTextContents();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "importacion-cancelada.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("title,rating\nNo debe añadirse,9")
  });
  await (await confirmation).dismiss();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator("#list .game-card .title")).toHaveText(beforeTitles);
  await expect(page.locator("#list")).not.toContainText("No debe añadirse");
});

test("guarda y recupera metadatos IGDB ampliados", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Metadatos IGDB ampliados - prueba");
  await page.locator("details.metadata-details summary").click();
  await page.locator("#storyline").fill("Argumento de prueba");
  await page.locator("#aggregatedRating").fill("91.2");
  await page.locator("#aggregatedRatingCount").fill("45");
  await page.locator("#totalRating").fill("89.4");
  await page.locator("#totalRatingCount").fill("250");
  await page.locator("#ageRatings").fill("PEGI: 12");
  await page.locator("#videos").fill("https://www.youtube.com/watch?v=abc123");
  await page.locator("#gameEngines").fill("Unity, Unreal Engine");
  await page.locator("#keywords").fill("metroidvania, exploración");
  await page.locator("#gameType").fill("main_game");
  await page.locator("#gameStatus").fill("released");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Metadatos IGDB ampliados - prueba" }).click();
  await page.locator('[data-detail-tab="info"]').click();
  await page.locator("details.detail-extra summary").click();
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Argumento de prueba");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("91.2/100");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("89.4/100");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("PEGI: 12");
  await expect(page.locator("[data-detail-panel=info] a[href=\"https://www.youtube.com/watch?v=abc123\"]")).toBeVisible();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await page.locator("details.metadata-details summary").click();
  await expect(page.locator("#storyline")).toHaveValue("Argumento de prueba");
  await expect(page.locator("#aggregatedRating")).toHaveValue("91.2");
  await expect(page.locator("#aggregatedRatingCount")).toHaveValue("45");
  await expect(page.locator("#totalRating")).toHaveValue("89.4");
  await expect(page.locator("#totalRatingCount")).toHaveValue("250");
  await expect(page.locator("#ageRatings")).toHaveValue("PEGI: 12");
  await expect(page.locator("#videos")).toHaveValue("https://www.youtube.com/watch?v=abc123");
  await expect(page.locator("#gameEngines")).toHaveValue("Unity, Unreal Engine");
  await expect(page.locator("#keywords")).toHaveValue("metroidvania, exploración");
  await expect(page.locator("#gameType")).toHaveValue("main_game");
  await expect(page.locator("#gameStatus")).toHaveValue("released");
});


test("incluye compañías y plataformas múltiples en las estadísticas", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "estadisticas-metadatos.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([{
      id: "stats-company-platforms",
      title: "Juego de prueba estadística",
      status: "completed",
      developer: "Desarrolladora de prueba",
      company: "Compañía de prueba",
      platform: "Xbox Series S",
      platforms: ["Xbox Series S", "PC"]
    }]))
  });
  await (await confirmation).accept();

  await page.locator('button[data-view="statistics"]').click();
  const companyPanel = page.locator(".panel").filter({ has: page.locator("h2", { hasText: "Compañías" }) });
  const developerPanel = page.locator(".panel").filter({ has: page.locator("h2", { hasText: "Desarrolladoras" }) });
  const playedPlatformPanel = page.locator('[data-stat-panel="played-platforms"]');
  const supportedPlatformPanel = page.locator('[data-stat-panel="supported-platforms"]');
  await expect(companyPanel).toContainText("Compañía de prueba");
  await expect(companyPanel).not.toContainText("Desarrolladora de prueba");
  await expect(developerPanel).toContainText("Desarrolladora de prueba");
  await expect(developerPanel).not.toContainText("Compañía de prueba");
  await expect(playedPlatformPanel).toContainText("Xbox Series X|S");
  await expect(playedPlatformPanel).not.toContainText("PC");
  await expect(supportedPlatformPanel).toContainText("Xbox Series X|S");
  await expect(supportedPlatformPanel).toContainText("PC");
});


test("la actualización masiva IGDB actualiza solo los juegos seleccionados y conserva los datos personales", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/");
  // Espera a que termine la carga inicial y el sembrado de datos antes de sustituir IndexedDB.
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"updates");
  await expect(page.locator("#igdb-bulk-games-list .igdb-bulk-game")).not.toHaveCount(0);
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open("gt-db"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite"); const store = tx.objectStore("games"); store.clear();
      store.put({ id: "bulk-test", igdbId: "12345", title: "Hollow Knight", status: "playing", platform: "Xbox Series S", rating: 9.5, hours: 42, progress: 77, difficulty: "hard", startedAt: "2026-02-01", completedAt: "", notes: "Mi análisis personal", objectives: [{ id: "obj-1", title: "Derrotar al jefe", done: true }], gamePassStatus: "unchecked", developer: "Estudio antiguo", genres: ["Acción"], genresCustomized: true, summary: "Sinopsis antigua", summaryEs: "Traducción local", summaryTranslatedFrom: "Sinopsis antigua" });
      store.put({ id: "not-selected", title: "Juego no seleccionado", status: "completed", platform: "PC", genres: ["RPG"], developer: "Otro estudio" });
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    }); db.close();
  });
  await page.reload();
  let requests = 0;
  await page.route("**/search**", route => { requests++; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ results: [{ igdbId: "12345", title: "Hollow Knight", cover: "https://images.example.test/hollow-knight.jpg", releaseYear: 2017, releaseDate: "2017-02-24", genres: ["Metroidvania", "Acción"], developers: ["Team Cherry"], company: "Team Cherry", publisher: "Team Cherry", summary: "Sinopsis actualizada desde IGDB", igdbRating: 90, igdbRatingCount: 1000, platforms: ["PC", "Xbox Series S"], gameModes: ["Single player"], franchises: ["Hollow Knight Universe", "Hallownest"], franchise: "Hollow Knight Universe", collections: ["Hollow Knight Collection", "Team Cherry Collection"], gameSeries: "Hollow Knight Collection", ageRatings: [{ system: "PEGI", rating: "PEGI 12", synopsis: "Violencia fantástica", coverUrl: "https://images.igdb.com/igdb/image/upload/t_thumb/pegi-12.jpg" }], websites: [{ name: "Web oficial", url: "https://example.test/hk", category: "Official" }], videos: [{ name: "Tráiler oficial", videoId: "hk-trailer", url: "https://www.youtube.com/watch?v=hk-trailer" }], screenshots: [{ imageId: "hk-bulk-shot", url: "https://images.igdb.com/igdb/image/upload/t_screenshot_huge/hk-bulk-shot.jpg", width: 1920, height: 1080 }] }] }) }); });
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"updates");
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText(/^0 seleccionados · \d+ visibles$/);
  await expect(page.locator("#igdb-bulk-start")).toBeDisabled();
  await page.locator("#igdb-bulk-filter-query").fill("Hollow Knight");
  await expect(page.locator("#igdb-bulk-games-list .igdb-bulk-game")).toHaveCount(1);
  await page.locator('[data-igdb-bulk-game="bulk-test"]').check();
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText("1 seleccionados · 1 visibles");
  await page.locator("#igdb-bulk-filter-query").fill("Juego no seleccionado");
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText("1 seleccionados · 1 visibles");
  await page.locator("#igdb-bulk-filter-query").fill("Hollow Knight");
  await expect(page.locator("#igdb-bulk-start")).toBeEnabled();
  await page.locator("#igdb-bulk-start").click();
  await expect(page.locator("#igdb-bulk-preview")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Desarrolladora");
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Sinopsis original");
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Traducción al español");
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Origen de la traducción");
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Franquicias");
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Colecciones");
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Capturas de pantalla");
  await expect(page.locator("#igdb-bulk-preview")).not.toContainText("Mi análisis personal");
  await expect(page.locator("#igdb-bulk-preview")).toContainText("Traducción local");
  expect(requests).toBe(1);
  const beforeApply = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open("gt-db"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const result = await new Promise((resolve, reject) => { const tx = db.transaction("games", "readonly"); const request = tx.objectStore("games").get("bulk-test"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    db.close(); return result;
  });
  expect(beforeApply.developer).toBe("Estudio antiguo");
  await page.locator('[data-igdb-preview-game="bulk-test"][data-igdb-preview-field="developer"]').uncheck();
  await page.locator("#igdb-bulk-apply").click();
  await expect(page.locator("#app-notice")).toContainText("1 juegos y");
  await page.locator('button[data-view="library"]').click();
  await page.locator('.game-card[data-game-card="bulk-test"] .title').click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#developer")).toHaveValue("Estudio antiguo");
  await expect(page.locator("#company")).toHaveValue("Team Cherry");
  await expect(page.locator("#releaseYear")).toHaveValue("2017");
  await expect(page.locator("#summary")).toHaveValue("Sinopsis actualizada desde IGDB");
  await expect(page.locator("#status")).toHaveValue("playing");
  await expect(page.locator("#platform")).toHaveValue("Xbox Series X|S");
  await expect(page.locator("#rating")).toHaveValue("9.5");
  await expect(page.locator("#hours")).toHaveValue("42");
  await expect(page.locator("#progress")).toHaveValue("77");
  await expect(page.locator("#difficulty")).toHaveValue("hard");
  await expect(page.locator("#startedAt")).toHaveValue("2026-02-01");
  await expect(page.locator("#notes")).toHaveValue("Mi análisis personal");
  await expect(page.locator("#objectives")).toHaveValue("✓ Derrotar al jefe");
  const unselectedGame = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const game = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").get("not-selected");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return game;
  });
  expect(unselectedGame).toMatchObject({ title: "Juego no seleccionado", developer: "Otro estudio" });
  expect(unselectedGame.igdbId).toBeUndefined();
  const updatedGame = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open("gt-db"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const game = await new Promise((resolve, reject) => { const request = db.transaction("games", "readonly").objectStore("games").get("bulk-test"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    db.close(); return game;
  });
  expect(updatedGame.summaryEs).toBe("");
  expect(updatedGame.summaryTranslatedFrom).toBe("");
  expect(updatedGame.genres).toEqual(["Acción"]);
  expect(updatedGame.genresCustomized).toBe(true);
  expect(updatedGame.franchises).toEqual(["Hollow Knight Universe", "Hallownest"]);
  expect(updatedGame.collections).toEqual(["Hollow Knight Collection", "Team Cherry Collection"]);
  expect(updatedGame.screenshots).toEqual([{ imageId: "hk-bulk-shot", url: "https://images.igdb.com/igdb/image/upload/t_screenshot_huge/hk-bulk-shot.jpg", width: 1920, height: 1080 }]);
  expect(updatedGame.ageRatings[0].synopsis).toBe("Violencia fantástica");
  expect(updatedGame.websites[0]).toMatchObject({ name: "Web oficial", category: "Official" });
  expect(updatedGame.videos[0]).toMatchObject({ name: "Tráiler oficial", videoId: "hk-trailer" });
});


test("los filtros IGDB no seleccionan automáticamente y la selección se limita a los registros marcados", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"updates");
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText("0 seleccionados · 15 visibles");
  await page.locator("#igdb-bulk-filter-status").selectOption("playing");
  await page.locator("#igdb-bulk-filter-genre").selectOption("Metroidvania");
  await page.locator("#igdb-bulk-filter-platform").selectOption("Sin especificar");
  await page.locator("#igdb-bulk-filter-query").fill("Aeterna");
  await expect(page.locator("#igdb-bulk-games-list .igdb-bulk-game")).toHaveCount(1);
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText("0 seleccionados · 1 visibles");
  await page.locator("#igdb-bulk-select-visible").click();
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText("1 seleccionados · 1 visibles");
  await page.locator("#igdb-bulk-filter-query").fill("Cuphead");
  await expect(page.locator("#igdb-bulk-games-list .igdb-bulk-game")).toHaveCount(0);
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText("1 seleccionados · 0 visibles");
  await page.locator("#igdb-bulk-clear-selection").click();
  await expect(page.locator("#igdb-bulk-selection-count")).toHaveText("0 seleccionados · 0 visibles");
  await expect(page.locator("#igdb-bulk-start")).toBeDisabled();
});


test("compañías y desarrolladoras IGDB se consultan en estadísticas, no se administran como catálogos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego de compañía diferenciada");
  await page.locator("#developer").fill("Estudio desarrollador");
  await page.locator("#company").fill("Compañía de prueba");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="admin"]').click();
  for (const key of ["developers", "companies", "publishers"]) {
    await expect(page.locator('[data-admin-section="' + key + '"]')).toHaveCount(0);
  }
  await page.locator('button[data-view="statistics"]').click();
  const companyPanel = page.locator('[data-stat-panel="companies"]');
  const developerPanel = page.locator('[data-stat-panel="developers"]');
  await expect(companyPanel).toContainText("Compañía de prueba");
  await expect(developerPanel).toContainText("Estudio desarrollador");
  await expect(developerPanel).not.toContainText("Compañía de prueba");
});

test("conserva los datos IGDB heredados y los muestra en el diagnóstico sin catálogos manuales", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "catalogos-iniciales.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([{
      id: "catalog-seed-test",
      title: "Juego para sembrar catálogos",
      developer: "Estudio inicial",
      company: "Compañía inicial",
      publisher: "Distribuidora inicial"
    }]))
  });
  await (await confirmation).accept();
  await page.reload();
  await page.locator('button[data-view="admin"]').click();
  for (const key of ["developers", "companies", "publishers"]) {
    await expect(page.locator('[data-admin-section="' + key + '"]')).toHaveCount(0);
  }
  await openAdminSection(page,"services");
  await page.locator("#catalog-diagnostics-run").click();
  const diagnostics = page.locator("#catalog-diagnostics-results");
  await expect(diagnostics).toContainText("Desarrolladoras");
  await expect(diagnostics).toContainText("Compañías");
  await expect(diagnostics).toContainText("Distribuidoras");
  const catalogs = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const settings = await new Promise((resolve, reject) => {
      const request = db.transaction("settings", "readonly").objectStore("settings").get("main");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return settings.catalogs;
  });
  expect(catalogs.developers.some(item => item.label === "Estudio inicial")).toBeTruthy();
  expect(catalogs.companies.some(item => item.label === "Compañía inicial")).toBeTruthy();
  expect(catalogs.publishers.some(item => item.label === "Distribuidora inicial")).toBeTruthy();
});
test("el catálogo ofrece plataformas actuales y clásicas y normaliza alias conocidos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  const platformOptions = await page.locator("#platform option").allTextContents();
  for (const platform of ["Xbox Series X|S", "PlayStation 5", "PlayStation 4", "Nintendo Switch 2", "Nintendo Switch", "Steam Deck", "Game Boy Advance", "Sega Dreamcast", "PC"]) {
    expect(platformOptions).toContain(platform);
  }
  await page.locator("#title").fill("Prueba de plataforma histórica");
  await page.locator("#platform").selectOption("Xbox Series X|S");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card .title", { hasText: "Prueba de plataforma histórica" })).toBeVisible();
});

test("todas las categorías estadísticas abren la biblioteca filtrada y permiten quitar el filtro", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego para probar filtros estadísticos");
  await page.locator("#platform").selectOption("Steam Deck");
  await page.locator("#platforms").fill("Steam Deck, PC");
  await page.locator("#developer").fill("Estudio Filtros");
  await page.locator("#company").fill("Compañía Filtros");
  await page.locator("#publisher").fill("Distribuidora Filtros");
  await page.locator("#status").selectOption("completed");
  await page.locator("#difficulty").selectOption("hard");
  await page.locator("#rating").fill("9.5");
  await page.locator("#hours").fill("12");
  await page.locator("#completedAt").fill("2026-05-12");
  await page.locator('input[name="game-genre"][value="Metroidvania"]').check();
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();

  await page.locator('button[data-view="statistics"]').click();
  const checks = [
    ["company", "Compañía Filtros"],
    ["developer", "Estudio Filtros"],
    ["publisher", "Distribuidora Filtros"],
    ["supportedPlatform", "Steam Deck"],
    ["genre", "Metroidvania"],
    ["status", "completed"],
    ["difficulty", "Difícil"],
    ["completedYear", "2026"],
    ["ratingBand", "9–10"],
    ["rated", "Valorados"],
    ["hasHours", "Con horas registradas"],
    ["collection", "En colección"]
  ];
  for (const [type, value] of checks) {
    await page.locator('[data-stat-filter="' + type + '"][data-stat-value="' + value + '"]').first().click();
    await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
    await expect(page.locator(".card .title", { hasText: "Juego para probar filtros estadísticos" })).toBeVisible();
    await expect(page.locator(".active-stat-filter")).toContainText(value === "completed" ? "Terminado" : value);
    await page.locator("[data-clear-stats-filter]").click();
    await expect(page.locator(".active-stat-filter")).toHaveCount(0);
    await page.locator('button[data-view="statistics"]').click();
  }
});


test("muestra etiquetas visibles de los catálogos en la ficha del juego", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego para comprobar etiquetas de catálogo");
  await page.locator("#platform").selectOption("Xbox Series X|S");
  await page.locator("#developer").fill("Desarrolladora de prueba");
  await page.locator("#company").fill("Compañía de prueba");
  await page.locator("#publisher").fill("Distribuidora de prueba");
  await page.locator("#status").selectOption("completed");
  await page.locator("#difficulty").selectOption("hard");
  await page.locator('input[name="game-genre"][value="Metroidvania"]').check();
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await page.locator('.game-card[data-game-card]').filter({ hasText: "Juego para comprobar etiquetas de catálogo" }).click();
  await expect(page.locator("#detail-dialog")).toBeVisible();
  await page.locator('[data-detail-tab="play"]').click();
  await expect(page.locator('[data-detail-key="difficulty"] [data-detail-value]')).toHaveText("Difícil");
  await expect(page.locator('[data-detail-key="status"] [data-detail-value]')).toHaveText("Terminado");
  await expect(page.locator('[data-detail-key="platform"] [data-detail-value]')).toHaveText("Xbox Series X|S");
  await page.locator('[data-detail-tab="info"]').click();
  await expect(page.locator('[data-detail-key="developer"] [data-detail-value]')).toHaveText("Desarrolladora de prueba");
  await expect(page.locator('[data-detail-key="company"] [data-detail-value]')).toHaveText("Compañía de prueba");
  await expect(page.locator('[data-detail-key="publisher"] [data-detail-value]')).toHaveText("Distribuidora de prueba");
  await expect(page.locator('[data-detail-key="genres"] [data-detail-value]')).toHaveText("Metroidvania");
});

test("separa plataforma jugada de plataformas compatibles y recuerda plegado y orden estadístico", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con plataformas distintas");
  await page.locator("#platform").selectOption("Xbox Series X|S");
  await page.locator("#platforms").fill("Steam Deck, PC");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.locator('button[data-view="statistics"]').click();

  await expect(page.locator('[data-stat-panel="played-platforms"] [data-stat-filter="playedPlatform"][data-stat-value="Xbox Series X|S"]')).toBeVisible();
  await expect(page.locator('[data-stat-panel="played-platforms"] [data-stat-value="Steam Deck"]')).toHaveCount(0);
  await expect(page.locator('[data-stat-panel="supported-platforms"] [data-stat-filter="supportedPlatform"][data-stat-value="Steam Deck"]')).toBeVisible();

  await page.locator('[data-stat-panel="supported-platforms"] [data-stat-value="Steam Deck"]').click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator("#list .game-card")).toHaveCount(1);
  await page.locator("[data-clear-stats-filter]").click();
  await page.locator('button[data-view="statistics"]').click();
  await page.locator('[data-stat-panel="played-platforms"] [data-stat-value="Xbox Series X|S"]').click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator("#list .game-card")).toHaveCount(1);
  await page.locator("[data-clear-stats-filter]").click();
  await page.locator('button[data-view="statistics"]').click();

  const playedPanel=page.locator('[data-stat-panel="played-platforms"]');
  await playedPanel.locator("[data-stat-toggle]").click();
  await expect(playedPanel.locator(".stats-panel-body")).toBeHidden();
  await playedPanel.locator('[data-stat-move="up"]').click();
  const orderBefore=await page.locator(".statistics-grid > [data-stat-panel]").evaluateAll(nodes=>nodes.map(node=>node.dataset.statPanel));
  await page.reload();
  await page.locator('button[data-view="statistics"]').click();
  const orderAfter=await page.locator(".statistics-grid > [data-stat-panel]").evaluateAll(nodes=>nodes.map(node=>node.dataset.statPanel));
  expect(orderAfter).toEqual(orderBefore);
  await expect(page.locator('[data-stat-panel="played-platforms"] .stats-panel-body')).toBeHidden();
});

test("la búsqueda de biblioteca encuentra por metadatos y no distingue tildes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("ZZZ Biblioteca avanzada");
  await page.locator("#company").fill("Estudio Lunar");
  await page.locator("#developer").fill("Equipo Galáctico");
  await page.locator("#publisher").fill("Distribuidora Cósmica");
  await page.locator("#platform").selectOption("Steam Deck");
  await page.locator("#notes").evaluate((el,value)=>{el.value=value;}, "Una aventura de acción");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="library"]').click();
  const search = page.locator("#search");
  await search.fill("estudio lunar");
  await expect(page.locator("#list .game-card")).toHaveCount(1);
  await expect(page.locator("#list")).toContainText("ZZZ Biblioteca avanzada");

  await search.fill("steam deck");
  await expect(page.locator("#list .game-card")).toHaveCount(1);
  await search.fill("accion");
  await expect(page.locator("#list .game-card").first()).toBeVisible();
  await expect(page.locator("#library-result-count")).not.toHaveText("0 juegos encontrados");
});

test("la biblioteca ofrece ordenación por título, valoración, horas, progreso y actualización", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("ZZZ Juego de prueba");
  await page.locator("#rating").fill("2");
  await page.locator("#hours").fill("30");
  await page.locator("#progress").fill("95");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="library"]').click();
  const sort = page.locator("#sort");
  await expect(sort.locator("option")).toHaveCount(6);

  await sort.selectOption("hours");
  await expect(page.locator("#list .game-card .title").first()).toHaveText("ZZZ Juego de prueba");

  await sort.selectOption("progress");
  await expect(page.locator("#list .game-card .title").first()).toHaveText("ZZZ Juego de prueba");

  await sort.selectOption("rating");
  await expect(page.locator("#list .game-card .title").first()).toHaveText("Hollow Knight");

  await sort.selectOption("title-desc");
  await expect(page.locator("#list .game-card .title").first()).toHaveText("ZZZ Juego de prueba");
});

test("un filtro procedente de estadísticas limpia filtros anteriores de biblioteca", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  await page.locator('[data-library-status="playing"]').click();
  await expect(page.locator("#filter")).toHaveValue("playing");

  await page.locator('button[data-view="statistics"]').click();
  await page.locator('[data-stat-filter="genre"][data-stat-value="Metroidvania"]').click();

  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator("#filter")).toHaveValue("");
  await expect(page.locator("#gamepass-filter")).toHaveValue("");
  await expect(page.locator('[data-library-status=""]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#list .game-card[data-game-card='hollow-knight']")).toBeVisible();
  await expect(page.locator("#list .game-card[data-game-card='aeterna']")).toBeVisible();
});


test("permite editar rápidamente campos visibles de la ficha y conserva los cambios", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Edición rápida de ficha");
  await page.locator("#company").fill("Compañía original");
  await page.locator("#status").selectOption("playing");
  await page.locator("#rating").fill("8");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="library"]').click();
  await page.locator('.game-card[data-game-card]').filter({ hasText: "Edición rápida de ficha" }).click();
  await page.locator('[data-detail-tab="info"]').click();

  await page.locator('[data-inline-edit="company"]').click();
  await page.locator('[data-inline-editor="company"] input').fill("Compañía actualizada");
  await page.locator('[data-inline-editor="company"] button[type="submit"]').click();
  await expect(page.locator('[data-detail-key="company"] [data-detail-value]')).toHaveText("Compañía actualizada");
  await expect(page.locator("#app-notice")).toHaveText("Cambio guardado.");

  await page.locator('[data-detail-tab="play"]').click();
  await page.locator('[data-inline-edit="status"]').click();
  await page.locator('[data-inline-editor="status"] select').selectOption("completed");
  await page.locator('[data-inline-editor="status"] button[type="submit"]').click();
  await expect(page.locator('[data-detail-key="status"] [data-detail-value]')).toHaveText("Terminado");

  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await page.locator('.game-card[data-game-card]').filter({ hasText: "Edición rápida de ficha" }).click();
  await page.locator('[data-detail-tab="info"]').click();
  await expect(page.locator('[data-detail-key="company"] [data-detail-value]')).toHaveText("Compañía actualizada");
  await page.locator('[data-detail-tab="play"]').click();
  await expect(page.locator('[data-detail-key="status"] [data-detail-value]')).toHaveText("Terminado");
});

test("la edición masiva muestra una vista previa exacta y conserva los demás datos", async ({ page }) => {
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
      store.put({
        id: "bulk-edit-one", title: "Juego masivo uno", status: "backlog",
        platform: "PC", genres: ["Metroidvania"], rating: 8.5, hours: 24,
        progress: 65, difficulty: "hard", notes: "Mi nota personal",
        objectives: [{ id: "goal-1", title: "Objetivo conservado", done: true }],
        igdbId: "igdb-100", summary: "Sinopsis original", cover: "https://example.test/cover.jpg"
      });
      store.put({
        id: "bulk-edit-two", title: "Juego masivo dos", status: "backlog",
        platform: "Xbox Series S", genres: ["Acción"], rating: 7,
        hours: 12, progress: 30, notes: "Otra nota"
      });
      store.put({
        id: "bulk-edit-excluded", title: "Juego excluido", status: "completed",
        platform: "PC", genres: ["Metroidvania"], rating: 9
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"updates");
  await expect(page.locator("#igdb-bulk-filter-status")).toBeVisible();
  await page.locator("#igdb-bulk-filter-status").selectOption("backlog");
  await expect(page.locator('[data-igdb-bulk-game="bulk-edit-one"]')).toBeVisible();
  await page.locator('[data-igdb-bulk-game="bulk-edit-one"]').check();
  await page.locator('[data-igdb-bulk-game="bulk-edit-two"]').check();
  await page.locator("#bulk-update-mode").selectOption("manual");
  await page.locator("#bulk-edit-value").selectOption("playing");
  await page.locator("#bulk-edit-preview").click();

  const preview = page.locator("#bulk-edit-preview-result");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("2 juegos seleccionados");
  await expect(preview).toContainText("Juego masivo uno");
  await expect(preview).toContainText("Juego masivo dos");
  await expect(preview).not.toContainText("Juego excluido");
  await expect(page.locator("#bulk-edit-apply")).toBeEnabled();

  page.once("dialog", dialog => dialog.accept());
  await page.locator("#bulk-edit-apply").click();
  await expect(page.locator("#app-notice")).toContainText("Cambio aplicado a 2 juegos");

  const saved = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const games = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return games;
  });
  const first = saved.find(game => game.id === "bulk-edit-one");
  const second = saved.find(game => game.id === "bulk-edit-two");
  const excluded = saved.find(game => game.id === "bulk-edit-excluded");
  expect(first.status).toBe("playing");
  expect(second.status).toBe("playing");
  expect(excluded.status).toBe("completed");
  expect(first).toMatchObject({
    platform: "PC", rating: 8.5, hours: 24, progress: 65,
    difficulty: "hard", notes: "Mi nota personal", igdbId: "igdb-100",
    summary: "Sinopsis original", cover: "https://example.test/cover.jpg"
  });
  expect(first.objectives).toEqual([{ id: "goal-1", title: "Objetivo conservado", done: true }]);
  expect(second).toMatchObject({ platform: "Xbox Series X|S", rating: 7, hours: 12, progress: 30, notes: "Otra nota" });
});

test("la edición manual usa la selección compartida y valida valores numéricos", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"updates");
  await page.locator("#igdb-bulk-filter-query").fill("Hollow Knight");
  await page.locator('[data-igdb-bulk-game="hollow-knight"]').check();
  await page.locator("#bulk-update-mode").selectOption("manual");
  await page.locator("#bulk-edit-value").selectOption("completed");
  await page.locator("#bulk-edit-preview").click();
  await expect(page.locator("#bulk-edit-apply")).toBeEnabled();
  await expect(page.locator("#bulk-edit-preview-result")).toContainText("1 juegos seleccionados");

  await page.locator("#bulk-edit-field").selectOption("rating");
  await page.locator("#bulk-edit-value").fill("11");
  await page.locator("#bulk-edit-preview").click();
  await expect(page.locator("#app-notice")).toContainText("fuera del rango permitido");
  await expect(page.locator("#bulk-edit-apply")).toBeDisabled();
});



test("los controles de edición usan iconos accesibles y solo los catálogos personales se administran", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego de iconos de edición");
  await page.locator("#company").fill("Compañía editable");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".game-card", { hasText: "Juego de iconos de edición" }).click();
  await page.locator('[data-detail-tab="info"]').click();
  const editCard = page.getByRole("button", { name: "Editar ficha" });
  await expect(editCard.locator("svg.edit-icon")).toBeVisible();
  await expect(editCard).toHaveText("");
  const fieldEdit = page.locator('[data-inline-edit="company"]');
  await expect(fieldEdit.locator("svg.edit-icon")).toBeVisible();
  await expect(fieldEdit).toHaveAttribute("aria-label", "Editar Compañía");
  await page.locator("#detail-close").click();

  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"data");
  const sections = page.locator(".catalog-accordion");
  await expect(sections).toHaveCount(6);
  const platforms = page.locator('[data-catalog-section="platforms"]');
  await expect(platforms).not.toHaveAttribute("open", "");
  await platforms.locator("summary").click();
  await expect(platforms).toHaveAttribute("open", "");
  await platforms.locator("summary").click();
  await expect(platforms).not.toHaveAttribute("open", "");
  for (const key of ["developers", "companies", "publishers"]) {
    await expect(page.locator('[data-catalog-section="' + key + '"]')).toHaveCount(0);
  }
});
test("distingue visualmente el estado en las tarjetas y en la cabecera de la ficha",async({page})=>{
 await page.goto("/");
 const cases=[["playing","Jugando"],["paused","En pausa"],["completed","Terminado"],["dropped","Abandonado"]];
 for(const [status,label] of cases){
  await page.getByRole("button",{name:"Añadir juego"}).click();
  await page.locator("#title").fill("Estado visual "+status);
  await page.locator("#status").selectOption(status);
  await page.getByRole("button",{name:"Guardar juego"}).click();
  await expect(page.locator("#dlg")).not.toBeVisible();
 }
 await page.locator('button[data-view="library"]').click();
 for(const [status,label] of cases){
  const card=page.locator('.game-card[data-game-card]',{hasText:"Estado visual "+status});
  await expect(card).toHaveClass(new RegExp("status-"+status));
  await card.click();
  await expect(page.locator("#detail-title")).toHaveCount(0);
  await expect(page.locator("#detail-content .detail-title")).toHaveClass(new RegExp("status-"+status));
  await expect(page.locator("#detail-content .status-pill")).toContainText(label);
  await page.locator("#detail-close").click();
 }
});

test("abre las fichas en Partida y muestra la plataforma como dato personal editable", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con plataforma personal");
  await page.locator("#platform").selectOption("Xbox Series X|S");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego con plataforma personal" }).click();
  await expect(page.locator('[data-detail-tab="play"]')).toHaveClass(/active/);
  await expect(page.locator('[data-detail-panel="play"] [data-detail-key="platform"]')).toContainText("Xbox Series X|S");
  await expect(page.locator('[data-detail-panel="info"] [data-detail-key="platform"]')).toHaveCount(0);
  await page.locator('[data-detail-panel="play"] [data-inline-edit="platform"]').click();
  await page.locator('[data-inline-editor="platform"] select').selectOption("PC");
  await page.locator('[data-inline-editor="platform"] button[type="submit"]').click();
  await expect(page.locator('[data-detail-panel="play"] [data-detail-key="platform"]')).toContainText("PC");
});


test("las distribuidoras IGDB siguen disponibles en diagnóstico y se conservan tras recargar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con distribuidora");
  await page.locator("#publisher").fill("Devolver Digital");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"data");
  await expect(page.locator('[data-catalog-section="publishers"]')).toHaveCount(0);
  await page.locator("[data-admin-menu-back]").click();
  await openAdminSection(page,"services");
  await page.locator("#catalog-diagnostics-run").click();
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Distribuidoras");
  await page.reload();
  await page.locator('button[data-view="admin"]').click();
  const persisted = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const settings = await new Promise((resolve, reject) => {
      const request = db.transaction("settings", "readonly").objectStore("settings").get("main");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return settings.catalogs.publishers;
  });
  expect(persisted.some(item => item.label === "Devolver Digital")).toBeTruthy();
});

test("la edición masiva bloquea metadatos IGDB en juegos asociados", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#content")).not.toBeEmpty();
  await page.evaluate(async () => {
    const game = games.find(item => item.id === "hollow-knight");
    game.igdbId = "igdb-hollow-knight";
    await save();
  });
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"updates");
  await page.locator("#igdb-bulk-filter-query").fill("Hollow Knight");
  await page.locator('[data-igdb-bulk-game="hollow-knight"]').check();
  await page.locator("#bulk-update-mode").selectOption("manual");
  await page.locator("#bulk-edit-field").selectOption("developer");
  await page.locator("#bulk-edit-value").fill("Estudio actualizado manualmente");
  await page.locator("#bulk-edit-preview").click();
  await expect(page.locator("#app-notice")).toContainText("solo lectura");
  await expect(page.locator("#bulk-edit-apply")).toBeDisabled();
  const saved = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows;
  });
  expect(saved.find(game => game.id === "hollow-knight").developer).not.toBe("Estudio actualizado manualmente");
});

test("la edición masiva mantiene la edición manual de metadatos en juegos no vinculados a IGDB", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego manual para edición masiva");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"updates");
  await page.locator("#igdb-bulk-filter-query").fill("Juego manual para edición masiva");
  await page.locator(".igdb-bulk-game", { hasText: "Juego manual para edición masiva" }).locator('input[type="checkbox"]').check();
  await page.locator("#bulk-update-mode").selectOption("manual");
  await page.locator("#bulk-edit-field").selectOption("developer");
  await page.locator("#bulk-edit-value").fill("Estudio manual");
  await page.locator("#bulk-edit-preview").click();
  await expect(page.locator("#bulk-edit-apply")).toBeEnabled();
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#bulk-edit-apply").click();
  await expect(page.locator("#app-notice")).toContainText("Cambio aplicado a 1 juegos");
});
test("las tarjetas muestran solo el icono del estado y separan la portada de la información", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Tarjeta con estado visual");
  await page.locator("#status").selectOption("playing");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  const card = page.locator('.game-card[data-game-card]', { hasText: "Tarjeta con estado visual" });
  const icon = card.locator(".card-status-icon");
  await expect(icon).toBeVisible();
  await expect(icon).toHaveAttribute("aria-label", "Estado: Jugando");
  await expect(card.locator(".pill")).toHaveCount(0);
  const geometry = await card.evaluate(element => {
    const cover = element.querySelector(".cover").getBoundingClientRect();
    const info = element.querySelector(".info").getBoundingClientRect();
    return { coverBottom: cover.bottom, infoTop: info.top, width: element.getBoundingClientRect().width };
  });
  expect(geometry.infoTop).toBeGreaterThanOrEqual(geometry.coverBottom - 1);
  expect(geometry.width).toBeGreaterThan(0);
});

test("estadísticas agrupa nombres con diferencias de mayúsculas y espacios y permite filtrar", async ({ page }) => {
  await page.goto("/");
  for (const [title, company] of [["Estudio uno", "Equipo Ejemplo"], ["Estudio dos", "  equipo   ejemplo  "]]) {
    await page.getByRole("button", { name: "Añadir juego" }).click();
    await page.locator("#title").fill(title);
    await page.locator("#company").fill(company);
    await page.getByRole("button", { name: "Guardar juego" }).click();
  }
  await page.locator('button[data-view="statistics"]').click();
  const companyRow = page.locator('.stat-row-button[data-stat-filter="company"]', { hasText: "Equipo Ejemplo" });
  await expect(companyRow).toBeVisible();
  await expect(companyRow.locator(".distribution-label b")).toHaveText("2");
  await companyRow.click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator(".game-card")).toHaveCount(2);
  await expect(page.locator("#app-notice")).toContainText("Biblioteca filtrada");
});

test("Administración muestra ocho secciones ordenadas, contraídas y con navegación de vuelta", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  const menu = page.locator("[data-admin-menu-open]");
  await expect(menu).toHaveCount(8);
  const labels = await menu.allTextContents();
  expect(labels[0]).toContain("Configuración de aplicación");
  expect(labels[1]).toContain("Administración de datos");
  expect(labels[2]).toContain("Importación y exportación");
  expect(labels[3]).toContain("Actualizaciones");
  expect(labels[4]).toContain("Servicios e integraciones");
  expect(labels[5]).toContain("Copias de seguridad");
  expect(labels[6]).toContain("Mantenimiento");
  expect(labels[7]).toContain("Documentación y ayuda");
  await expect(page.locator("[data-admin-menu-content]")).toHaveCount(0);
  await openAdminSection(page,"data");
  await expect(page.locator('[data-catalog-section="statuses"]')).toBeVisible();
  await expect(page.locator('[data-catalog-section="statuses"]')).not.toHaveAttribute("open","");
  await expect(page.locator("#backup-manager-panel")).toHaveCount(0);
  await page.locator("[data-admin-menu-back]").click();
  await expect(page.locator("[data-admin-menu-open]")).toHaveCount(8);
  await openAdminSection(page,"backups");
  await expect(page.locator("#backup-manager-panel")).toBeVisible();
  await page.locator("[data-admin-menu-back]").click();
  await openAdminSection(page,"services");
  await expect(page.locator("#catalog-diagnostics-run")).toBeVisible();
  await page.locator("[data-admin-menu-back]").click();
  await openAdminSection(page,"updates");
  await expect(page.locator("#igdb-bulk-start")).toBeVisible();
});test("Partida aparece como primera pestaña y se abre por defecto", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego para comprobar pestañas");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".game-card", { hasText: "Juego para comprobar pestañas" }).click();
  const tabs = page.locator("#detail-content .detail-tab");
  await expect(tabs).toHaveCount(5);
  await expect(tabs.nth(0)).toHaveText("Partida");
  await expect(tabs.nth(0)).toHaveClass(/active/);
  await expect(tabs.nth(1)).toHaveText("IGDB");
  await expect(page.locator('[data-detail-tab="other"]')).toHaveCount(0);
  await expect(tabs.nth(4)).toHaveText("Xbox");
  await expect(page.locator('[data-detail-panel="play"]')).toHaveClass(/active/);
  await tabs.nth(4).click();
  const xboxPanel = page.locator('[data-detail-panel="xbox"]');
  await expect(xboxPanel.locator(".xbox-profile-section")).toContainText("Xbox");
  await expect(xboxPanel.locator(".xbox-profile-section")).toContainText("La conexión con tu perfil Xbox todavía no está disponible");
  await expect(xboxPanel.locator(".gamepass-detail-section")).toHaveCount(0);
  await tabs.nth(1).click();
  await expect(page.locator('[data-detail-panel="info"]')).toBeVisible();
});


test("todas las categorías principales de estadísticas ofrecen filtros accionables", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego para probar estadísticas");
  await page.locator("#status").selectOption("completed");
  await page.locator("#platform").selectOption("Otra");
  await page.locator("#platforms").fill("Plataforma estadística única");
  await page.locator("#difficulty").selectOption("hard");
  await page.locator("#developer").fill("Estudio estadístico único");
  await page.locator("#company").fill("Compañía estadística única");
  await page.locator("#publisher").fill("Distribuidora estadística única");
  await page.locator("#rating").fill("9.5");
  await page.locator("#hours").fill("12");
  await page.locator("#completedAt").fill("2026-12-01");
  await page.locator("#releaseYear").fill("2026");
  await page.locator("#genre-new-name").fill("Género estadístico único");
  await page.locator("[data-genre-add]").click();
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="statistics"]').click();
  const targets = {
    genre: "Género estadístico único",
    company: "Compañía estadística única",
    developer: "Estudio estadístico único",
    publisher: "Distribuidora estadística única",
    supportedPlatform: "Plataforma estadística única",
    difficulty: "Difícil",
    completedYear: "2026",
    releaseYear: "2026",
    ratingBand: "9–10"
  };
  for (const [category, value] of Object.entries(targets)) {
    const row = page.locator('.stat-row-button[data-stat-filter="' + category + '"][data-stat-value="' + value + '"]');
    await expect(row, "Debe existir una fila interactiva para " + category).toBeVisible();
    await row.click();
    await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
    await expect(page.locator(".game-card", { hasText: "Juego para probar estadísticas" })).toBeVisible();
    if (["genre", "company", "developer", "publisher", "supportedPlatform", "difficulty"].includes(category)) {
      await expect(page.locator("#library-result-count")).toHaveText("1 juegos encontrados");
    }
    await page.locator('button[data-view="statistics"]').click();
  }
});


test("restaura backups completos con vídeos en formato URL antiguo o lista de objetos", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const backup = {
    version: 3,
    exportedAt: "2026-12-28T12:00:00.000Z",
    games: [
      { id: "video-url-antigua", title: "Juego con vídeo URL antiguo", status: "untracked", videos: "https://www.youtube.com/watch?v=abc123" },
      { id: "video-lista-objetos", title: "Juego con vídeos estructurados", status: "untracked", videos: [{ name: "Tráiler", url: "https://youtu.be/xyz789" }] }
    ],
    catalogs: {},
    rankings: []
  };
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "backup-videos-legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await (await confirmation).accept();
  await expect(page.locator("#app-notice")).toContainText("Copia completa restaurada: 2 juegos");

  const restored = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return Object.fromEntries(rows.map(game => [game.id, game.videos]));
  });
  expect(restored["video-url-antigua"]).toEqual([{ name: "https://www.youtube.com/watch?v=abc123", url: "https://www.youtube.com/watch?v=abc123" }]);
  expect(restored["video-lista-objetos"]).toEqual([{ name: "Tráiler", url: "https://youtu.be/xyz789" }]);

  const downloadPromise = page.waitForEvent("download");
  await page.locator("[data-export='json']").click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const exported = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(exported.games.find(game => game.id === "video-url-antigua").videos).toEqual(restored["video-url-antigua"]);
  expect(exported.games.find(game => game.id === "video-lista-objetos").videos).toEqual(restored["video-lista-objetos"]);
});


test("las tarjetas de estado mantienen alineados icono y texto en móvil estrecho", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  const cards = page.locator(".status-stat");
  await expect(cards.first()).toBeVisible();
  await expect(page.locator(".status-stat-heading .status-stat-icon")).toHaveCount(await cards.count());
  for (const card of await cards.all()) {
    const heading = await card.locator(".status-stat-heading").boundingBox();
    const count = await card.locator("strong").boundingBox();
    const hint = await card.locator(".status-hint").boundingBox();
    expect(heading).not.toBeNull();
    expect(count).not.toBeNull();
    expect(hint).not.toBeNull();
    expect(heading.x + heading.width).toBeLessThanOrEqual(count.x + 1);
    expect(heading.y + heading.height).toBeLessThanOrEqual(hint.y + 2);
  }
});


test("detecta variantes de numeración romana y fusiona solo con confirmación preservando datos", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gt-data-cleared", "true"));
  await page.goto("/");
  // Espera a que init() termine antes de escribir la fixture en IndexedDB.
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["games", "settings"], "readwrite");
      const store = tx.objectStore("games");
      store.clear();
      store.put({
        id: "blasphemous-primary",
        title: "Blasphemous 2",
        status: "completed",
        rating: 9,
        hours: 20,
        notes: "Nota principal",
        genres: ["Metroidvania"],
        objectives: [{ id: "objective-a", title: "Derrotar al jefe", done: false }],
        annexes: [{ id: "annex-a", title: "Guía A", url: "https://example.com/a" }]
      });
      store.put({
        id: "blasphemous-secondary",
        title: "Blasphemous II",
        status: "playing",
        rating: 8,
        hours: 25,
        notes: "Nota secundaria que no debe perderse",
        genres: ["Acción"],
        objectives: [{ id: "objective-b", title: "Encontrar el mapa", done: true }],
        resources: [{ id: "resource-b", title: "Guía B", url: "https://example.com/a", description: "Información adicional de la segunda ficha" }],
        progress: 65
      });
      tx.objectStore("settings").put({
        id: "main",
        catalogs: {},
        rankings: [{ id: "ranking-a", name: "Favoritos", mode: "manual", gameIds: ["blasphemous-secondary"] }],
        dataCleared: true
      });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    });
  });
  await page.reload();
  // El resumen se renderiza al final de init(); a partir de aquí los ajustes ya están cargados.
  await expect(page.locator("#content > *").first()).toBeVisible();
  const seededRankings = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const settings = await new Promise((resolve, reject) => {
      const request = db.transaction("settings", "readonly").objectStore("settings").get("main");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return settings?.rankings || [];
  });
  expect(seededRankings).toEqual([{ id: "ranking-a", name: "Favoritos", mode: "manual", gameIds: ["blasphemous-secondary"] }]);

  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"maintenance");

  const candidate = page.locator('[data-duplicate-review][data-duplicate-a="blasphemous-primary"], [data-duplicate-review][data-duplicate-b="blasphemous-primary"]');
  await expect(candidate).toBeVisible();
  await expect(page.locator(".duplicate-candidate")).toHaveCount(1);
  await candidate.click();
  await expect(page.locator("#duplicate-review-detail")).toContainText("Comparación de fichas");
  await page.locator("#duplicate-primary").selectOption("blasphemous-primary");
  await page.locator('[data-duplicate-conflict="notes"]').selectOption("secondary");

  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Preparar fusión" }).click();
  await expect(page.locator("#app-notice")).toContainText("Fusión completada");

  const result = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const data = await new Promise((resolve, reject) => {
      const tx = db.transaction(["games", "settings", "mergeBackups"], "readonly");
      const gamesRequest = tx.objectStore("games").getAll();
      const settingsRequest = tx.objectStore("settings").get("main");
      const backupsRequest = tx.objectStore("mergeBackups").getAll();
      tx.oncomplete = () => resolve({
        games: gamesRequest.result,
        settings: settingsRequest.result,
        backups: backupsRequest.result
      });
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return data;
  });
  expect(result.games).toHaveLength(1);
  expect(result.games[0].id).toBe("blasphemous-primary");
  expect(result.games[0].title).toBe("Blasphemous 2");
  expect(result.games[0].notes).toBe("Nota secundaria que no debe perderse");
  expect(result.games[0].rating).toBe(9);
  expect(result.games[0].hours).toBe(20);
  expect(result.games[0].progress).toBe(65);
  expect(result.games[0].genres).toEqual(["Metroidvania", "Acción"]);
  expect(result.games[0].objectives).toHaveLength(2);
  expect(result.games[0].annexes).toHaveLength(2);
  expect(result.games[0].resources).toHaveLength(2);
  expect(result.settings.rankings[0].gameIds).toEqual(["blasphemous-primary"]);
  expect(result.backups).toHaveLength(1);
  expect(result.backups[0].games).toHaveLength(2);
});

test("detecta duplicados por ID IGDB aunque el título esté escrito de forma distinta", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gt-data-cleared", "true"));
  await page.goto("/");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      tx.objectStore("games").clear();
      tx.objectStore("games").put({ id: "same-igdb-a", title: "Juego A", igdbId: "12345" });
      tx.objectStore("games").put({ id: "same-igdb-b", title: "Juego B", igdbId: "12345" });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    });
  });
  await page.reload();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"maintenance");
  await expect(page.locator(".duplicate-candidate")).toHaveCount(1);
  await expect(page.locator(".duplicate-candidate")).toContainText("Mismo identificador IGDB");
  await expect(page.locator("#duplicate-review-detail")).toBeEmpty();
});


test("diagnóstico local de catálogos detecta incidencias sin modificar datos", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gt-data-cleared", "true"));
  await page.goto("/");
  // Espera a que init() termine antes de inyectar los datos de prueba en IndexedDB.
  // Si se escribe durante el arranque, la inicialización puede sobrescribir el fixture.
  await expect(page.locator("#heading")).toHaveText("Resumen");
  await expect(page.locator("#content")).not.toBeEmpty();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["games", "settings"], "readwrite");
      tx.objectStore("games").clear();
      tx.objectStore("games").put({
        id: "catalog-diagnostic-game",
        title: "Juego de diagnóstico",
        status: "untracked",
        platform: "Xbox Series S",
        platforms: ["Xbox Series S", "PC", "Unknown Retro Box"],
        developer: "Studio Example",
        company: "Acme Studio",
        publisher: "Acme Publishing"
      });
      tx.objectStore("settings").put({
        id: "main",
        catalogs: {
          developers: [
            { id: "dev-a", label: "Studio Example", active: true },
            { id: "dev-b", label: " studio example ", active: true }
          ],
          companies: [{ id: "company-a", label: "Acme Studio", active: false }],
          publishers: [{ id: "publisher-a", label: "Acme Publishing", active: false }]
        },
        rankings: [],
        dataCleared: true
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"services");

  const before = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(["games", "settings"], "readonly");
      const gamesRequest = tx.objectStore("games").getAll();
      const settingsRequest = tx.objectStore("settings").get("main");
      tx.oncomplete = () => resolve({ games: gamesRequest.result, settings: settingsRequest.result });
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return result;
  });

  await page.locator("#catalog-diagnostics-run").click();
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Plataforma principal: 1");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Plataformas compatibles IGDB: 3");
  await expect(page.locator("#catalog-diagnostics-results")).not.toContainText("Referencias sin correspondencia");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("3 referencias de plataformas compatibles IGDB");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Desarrolladoras");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Nombres duplicados en el catálogo (1)");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Compañías");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Referencias a valores inactivos (1)");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Distribuidoras");

  const after = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(["games", "settings"], "readonly");
      const gamesRequest = tx.objectStore("games").getAll();
      const settingsRequest = tx.objectStore("settings").get("main");
      tx.oncomplete = () => resolve({ games: gamesRequest.result, settings: settingsRequest.result });
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return result;
  });
  expect(after).toEqual(before);
});


test("agrupa alias de consolas, incluye plataformas sin asignar y conserva intactos los metadatos IGDB", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego sin plataforma asignada");
  await page.locator("#platform").selectOption("Sin especificar");
  await page.locator("#platforms").fill("Super Nintendo Entertainment System, Sega Genesis");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();

  const aliases = await page.evaluate(() => [
    normalizePlatform("SNES"),
    normalizePlatform("Super Nintendo Entertainment System"),
    normalizePlatform("MegaDrive"),
    normalizePlatform("Mega Drive"),
    normalizePlatform("Sega Genesis"),
    normalizePlatform("Genesis")
  ]);
  expect(aliases).toEqual([
    "Super Nintendo (SNES)",
    "Super Nintendo (SNES)",
    "Sega Mega Drive / Genesis",
    "Sega Mega Drive / Genesis",
    "Sega Mega Drive / Genesis",
    "Sega Mega Drive / Genesis"
  ]);

  await page.locator('button[data-view="statistics"]').click();
  const playedPanel = page.locator('[data-stat-panel="played-platforms"]');
  await expect(playedPanel.locator('[data-stat-filter="playedPlatform"][data-stat-value="Sin asignar"]')).toBeVisible();
  await playedPanel.locator('[data-stat-filter="playedPlatform"][data-stat-value="Sin asignar"]').click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  const unassignedGame = page.locator("#list .game-card", { hasText: "Juego sin plataforma asignada" });
  await expect(unassignedGame).toBeVisible();

  await page.reload();
  const savedPlatforms = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").getAll();
      request.onsuccess = () => resolve(request.result.find(game => game.title === "Juego sin plataforma asignada")?.platforms);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return result;
  });
  expect(savedPlatforms).toEqual(["Super Nintendo Entertainment System", "Sega Genesis"]);
});


test("sincroniza los sliders de nota y progreso con los campos numéricos del formulario y persiste la nota en la ficha", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con sliders");
  await page.locator("#rating-slider").evaluate(el => { el.value = "8.7"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await expect(page.locator("#rating")).toHaveValue("8.7");
  await page.locator("#progress-slider").evaluate(el => { el.value = "64"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await expect(page.locator("#progress")).toHaveValue("64");
  await page.locator("#rating").fill("9.2");
  await expect(page.locator("#rating-slider")).toHaveValue("9.2");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego con sliders" }).click();
  await expect(page.locator("#detail-rating")).toHaveValue("9.2");
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#rating-slider")).toHaveValue("9.2");
  await expect(page.locator("#progress-slider")).toHaveValue("64");
  await page.getByRole("button", { name: "Cancelar" }).click();

  await page.locator("#detail-rating").evaluate(el => {
    el.value = "8.4";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator("#app-notice")).toContainText("Valoración guardada: 8.4/10.");
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego con sliders" }).click();
  await expect(page.locator("#detail-rating")).toHaveValue("8.4");
  await expect(page.locator("#detail-rating-value")).toHaveText("8.4/10");
});


test("muestra el nuevo emblema de Game Tracker en la navegación", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const brandIcon = page.locator(".brand-icon");
  await expect(brandIcon).toBeVisible();
  await expect(brandIcon).toHaveAttribute("src", "./icon.svg?v=4");
  await expect.poll(() => brandIcon.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
});


test("usa el icono actualizado en el manifest y como icono de inicio de iOS", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "./icon-192.png?v=4");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "./manifest.webmanifest?v=5");

  const manifest = await page.evaluate(async () => {
    const response = await fetch("./manifest.webmanifest?v=5");
    if (!response.ok) throw new Error("No se pudo cargar el manifest actualizado");
    return response.json();
  });
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ src: "./icon-192.png?v=4", sizes: "192x192", type: "image/png" }),
    expect.objectContaining({ src: "./icon.svg?v=4", type: "image/svg+xml" })
  ]));

  const png = await page.evaluate(async () => {
    const response = await fetch("./icon-192.png?v=4");
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    return {
      ok: response.ok,
      type: response.headers.get("content-type"),
      signature: Array.from(bytes.slice(0, 8)),
      width: view.getUint32(16),
      height: view.getUint32(20)
    };
  });
  expect(png.ok).toBe(true);
  expect(png.type).toContain("image/png");
  expect(png.signature).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(png.width).toBe(192);
  expect(png.height).toBe(192);
});test("conserva los géneros personalizados al actualizar metadatos IGDB y permite restaurar el origen", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const customized = mergeIGDBMetadata(
      { genres: ["Metroidvania"], genresCustomized: true, igdbGenres: ["Adventure"] },
      { genres: ["Action", "Adventure"] }
    );
    const legacy = mergeIGDBMetadata(
      { genres: ["RPG"], igdbId: "legacy-igdb-id" },
      { genres: ["Action"] }
    );
    const initial = mergeIGDBMetadata(
      { genres: [], genresCustomized: false },
      { genres: ["Action"] }
    );
    return { customized, legacy, initial };
  });
  expect(result.customized.genres).toEqual(["Metroidvania"]);
  expect(result.customized.igdbGenres).toEqual(["Action", "Adventure"]);
  expect(result.customized.genresCustomized).toBe(true);
  expect(result.legacy.genres).toEqual(["RPG"]);
  expect(result.legacy.genresCustomized).toBe(true);
  expect(result.legacy.igdbGenres).toEqual(["Action"]);
  expect(result.initial.genres).toEqual(["Action"]);
  expect(result.initial.genresCustomized).toBe(false);
});


test("conserva y muestra todas las compañías IGDB, incluidas las que no tienen rol developer o publisher", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const confirmation = page.waitForEvent("dialog");
  await page.locator("#import-file").setInputFiles({
    name: "companias-igdb.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([{
      id: "multi-company-game",
      title: "Juego con varias compañías",
      status: "completed",
      developer: "Estudio principal",
      company: "Estudio principal",
      companies: ["Estudio principal", "Distribuidora externa", "Socio de portabilidad"],
      publisher: "Distribuidora externa"
    }]))
  });
  await (await confirmation).accept();

  await page.locator('button[data-view="statistics"]').click();
  const companyPanel = page.locator('[data-stat-panel="companies"]');
  await expect(companyPanel).toContainText("Estudio principal");
  await expect(companyPanel).toContainText("Distribuidora externa");
  await expect(companyPanel).toContainText("Socio de portabilidad");

  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego con varias compañías" }).click();
  await page.locator('[data-detail-tab="info"]').click();
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Compañías relacionadas");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Socio de portabilidad");
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator(".card", { hasText: "Juego con varias compañías" }).click();
  await page.locator('[data-detail-tab="info"]').click();
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Socio de portabilidad");
});


test("la búsqueda IGDB está al inicio y no hay campos manuales de Game Pass", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  const search = page.locator('[data-form-section="search"]');
  await expect(search).toBeVisible();
  await expect(search.locator("#igdb-query")).toBeVisible();
  expect(await search.evaluate(node => Boolean(node.compareDocumentPosition(document.querySelector('[data-form-section="personal"]')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBeTruthy();
  await expect(page.locator('[data-form-section="xbox"]')).toHaveCount(0);
  await expect(page.locator("#gamepass-status, #gamepass-plan, #gamepass-last-checked")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"services");
  await expect(page.locator("#gamepass-sync-run")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("la navegación de Administración vuelve al menú sin dejar secciones abiertas", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  await expect(page.locator("[data-export]")).toHaveCount(4);
  await page.locator("[data-admin-menu-back]").click();
  await expect(page.locator("[data-admin-menu-content]")).toHaveCount(0);
  await openAdminSection(page,"app-settings");
  await expect(page.locator("#admin-appearance")).toBeVisible();
});test("CSV conserva la personalización de géneros y los campos de traducción", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const original = {
      id: "csv-roundtrip", title: "Juego CSV", igdbId: "igdb-csv",
      genres: ["Metroidvania", "Acción"], igdbGenres: ["Metroidvania"],
      genresCustomized: true, summary: "Original", summaryEs: "Traducida",
      summaryOriginal: "Original IGDB", summaryTranslatedFrom: "Original"
    };
    const csv = toCSV([original]);
    const [row] = parseCSV(csv);
    return normalizeImportedGame(row);
  });
  expect(result.genres).toEqual(["Metroidvania", "Acción"]);
  expect(result.igdbGenres).toEqual(["Metroidvania"]);
  expect(result.genresCustomized).toBe(true);
  expect(result.summaryEs).toBe("Traducida");
  expect(result.summaryOriginal).toBe("Original IGDB");
  expect(result.summaryTranslatedFrom).toBe("Original");
});

test("el parser CSV rechaza comillas mal colocadas y conserva comillas escapadas", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const malformed = [
      'title,notes\nJuego "roto",texto',
      'title,notes\n"Juego"texto,nota'
    ];
    const errors = malformed.map(csv => {
      try { parseCSV(csv); return ""; }
      catch (error) { return error.message; }
    });
    const valid = parseCSV('title,notes\n"Juego ""especial""","Nota\ncon salto"');
    return { errors, valid };
  });
  expect(result.errors).toEqual([
    "El CSV contiene comillas dentro de un campo sin delimitar.",
    "El CSV contiene caracteres después de cerrar comillas."
  ]);
  expect(result.valid[0].title).toBe('Juego "especial"');
  expect(result.valid[0].notes).toBe("Nota\ncon salto");
});

test("rechaza CSV con comillas sin cerrar sin modificar la biblioteca", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"import-export");
  const before = await page.evaluate(() => games.length);
  await page.locator("#import-file").setInputFiles({
    name: "malformado.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('title,notes\n"Juego incompleto,texto')
  });
  await expect(page.locator("#app-notice")).toContainText("comillas sin cerrar");
  await expect.poll(() => page.evaluate(() => games.length)).toBe(before);
});

test("Estadísticas conserva orden y paneles contraídos al recargar", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="statistics"]').click();
  const panels = page.locator(".statistics-grid > [data-stat-panel]");
  await expect(panels).toHaveCount(11);
  const companies = page.locator('[data-stat-panel="companies"]');
  await companies.locator('[data-stat-move="up"]').click();
  await expect(panels.nth(1)).toHaveAttribute("data-stat-panel", "companies");
  const genres = page.locator('[data-stat-panel="genres"]');
  await genres.locator("[data-stat-toggle]").click();
  await expect(genres.locator(".stats-panel-body")).toBeHidden();
  await page.reload();
  await page.locator('button[data-view="statistics"]').click();
  const reloaded = page.locator(".statistics-grid > [data-stat-panel]");
  await expect(reloaded.nth(1)).toHaveAttribute("data-stat-panel", "companies");
  await expect(page.locator('[data-stat-panel="genres"] .stats-panel-body')).toBeHidden();
});

test("Estadísticas usa un icono de desplegar en lugar de Mostrar u Ocultar", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="statistics"]').click();
  const toggle = page.locator('[data-stat-panel="genres"] [data-stat-toggle]');
  await expect(toggle).toHaveText("⌃");
  await expect(toggle).toHaveAttribute("aria-label", /Ocultar Géneros/);
  await toggle.click();
  await expect(toggle).toHaveText("⌄");
  await expect(toggle).toHaveAttribute("aria-label", /Mostrar Géneros/);
  await expect(page.locator("#stats-body-genres")).toBeHidden();
});


test("la biblioteca dispone de filtros avanzados combinables y persistentes", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  await page.locator('[data-library-filter-tab="catalog"]').click();
  await page.locator('[data-library-advanced-filter="genre"]').selectOption({ label: "Metroidvania" });
  await expect(page.locator('#list .game-card[data-game-card="hollow-knight"]')).toBeVisible();
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator('[data-library-advanced-filter="genre"]')).toHaveValue("Metroidvania");
});

test("Game Pass se presenta como indicador automático y no como campo editable", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego sin Game Pass confirmado");
  await expect(page.locator("#gamepass-status, #gamepass-plan, #gamepass-last-checked")).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".game-card", { hasText: "Juego sin Game Pass confirmado" }).click();
  await expect(page.locator(".detail-title .gamepass-badge")).toHaveCount(0);
  await page.locator('[data-detail-tab="xbox"]').click();
  await expect(page.locator('[data-detail-panel="xbox"] .gamepass-availability-section')).toContainText("Xbox Game Pass");
  await expect(page.locator('[data-detail-panel="xbox"] .xbox-profile-section')).toContainText("Perfil Xbox");
});


test("los filtros avanzados del creador de rankings se pliegan y organizan por pestañas", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  const filters = page.locator("#ranking-filters-body");
  const toggle = page.locator("[data-ranking-filters-toggle]");
  await expect(filters).toBeVisible();
  await page.locator('[data-ranking-filter-tab="catalog"]').click();
  await expect(page.locator('[data-ranking-filter-panel="catalog"]')).toBeVisible();
  await expect(page.locator("#ranking-company")).toBeVisible();
  await expect(page.locator('[data-ranking-filter-panel="general"]')).toBeHidden();
  await page.locator('[data-ranking-filter-tab="rating"]').click();
  await expect(page.locator("#ranking-rating-min")).toBeVisible();
  await expect(page.locator("#ranking-hours-max")).toBeVisible();
  await page.locator('[data-ranking-filter-tab="other"]').click();
  await expect(page.locator("#ranking-difficulty")).toBeVisible();
  await expect(page.locator("#ranking-year-min")).toBeVisible();
  await toggle.click();
  await expect(filters).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded","false");
  await page.reload();
  await page.locator('button[data-view="rankings"]').click();
  await expect(page.locator("#ranking-filters-body")).toBeHidden();
  await page.locator("[data-ranking-filters-toggle]").click();
  await expect(page.locator("#ranking-filters-body")).toBeVisible();
  await expect(page.locator('[data-ranking-filter-panel="other"]')).toBeVisible();
});

test("valida rangos de filtros y guarda filtros avanzados en el ranking", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  await page.locator("#ranking-name").fill("Ranking filtrado");
  await page.locator('[data-ranking-filter-tab="rating"]').click();
  await page.locator("#ranking-rating-min").fill("8");
  await page.locator("#ranking-rating-max").fill("6");
  await page.getByRole("button",{name:"Crear ranking"}).click();
  await expect(page.locator("#ranking-name")).toBeVisible();
  await expect(page.locator("[data-ranking-card]")).toHaveCount(0);
  await page.locator("#ranking-rating-min").fill("7");
  await page.locator("#ranking-rating-max").fill("9");
  await page.getByRole("button",{name:"Crear ranking"}).click();
  await expect(page.locator('[data-ranking-card]')).toContainText("Ranking filtrado");
  const savedFilters = await page.evaluate(async () => {
    const db = await new Promise((resolve,reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const settings = await new Promise((resolve,reject) => {
      const request = db.transaction("settings","readonly").objectStore("settings").get("main");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return settings.rankings.find(item => item.name === "Ranking filtrado").filters;
  });
  expect(savedFilters.ratingMin).toBe("7");
  expect(savedFilters.ratingMax).toBe("9");
});

test("permite reordenar rankings y conserva el orden tras recargar", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  for (const [index, name] of ["Ranking A", "Ranking B"].entries()) {
    await page.locator("#ranking-name").fill(name);
    await page.getByRole("button", { name: "Crear ranking" }).click();
    // Espera al guardado asíncrono y al render antes de crear el siguiente.
    await expect(page.locator("[data-ranking-card]")).toHaveCount(index + 1);
  }
  const cards = page.locator("[data-ranking-card]");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("Ranking A");
  await cards.nth(1).locator('[data-ranking-move="up"]').click();
  await expect(cards.nth(0)).toContainText("Ranking B");
  await expect(cards.nth(1)).toContainText("Ranking A");
  await page.reload();
  await page.locator('button[data-view="rankings"]').click();
  const persistedCards = page.locator("[data-ranking-card]");
  await expect(persistedCards.nth(0)).toContainText("Ranking B");
  await expect(persistedCards.nth(1)).toContainText("Ranking A");
});

test("permite contraer y expandir cada ranking y conserva su estado", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  await page.locator("#ranking-name").fill("Ranking plegable");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const card = page.locator('[data-ranking-card]').filter({ hasText: "Ranking plegable" });
  const toggle = card.locator("[data-ranking-toggle]");
  const body = card.locator(".ranking-card-body");
  await expect(body).toBeVisible();
  await toggle.click();
  await expect(body).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await page.locator('button[data-view="rankings"]').click();
  const reloadedCard = page.locator('[data-ranking-card]').filter({ hasText: "Ranking plegable" });
  await expect(reloadedCard.locator(".ranking-card-body")).toBeHidden();
  await reloadedCard.locator("[data-ranking-toggle]").click();
  await expect(reloadedCard.locator(".ranking-card-body")).toBeVisible();
});


test("los metadatos IGDB quedan en solo lectura en juegos asociados y los personales siguen editables", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gt-data-cleared", "true"));
  await page.goto("/");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      tx.objectStore("games").put({
        id: "linked-readonly", title: "Juego vinculado", igdbId: "igdb-123", hours: 12.5,
        developer: "Estudio", company: "Compañía", publisher: "Distribuidora",
        releaseDate: "2020-01-01", cover: "https://example.com/cover.jpg",
        summary: "Sinopsis", genres: ["Acción"], status: "playing", platform: "Xbox Series X|S"
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".game-card", { hasText: "Juego vinculado" }).click();
  await expect(page.locator("#detail-hours-slider")).toHaveValue("12.5");
  await expect(page.locator("#detail-hours-number")).toHaveValue("12.5");
  await page.locator("#detail-hours-number").fill("25");
  await page.locator("#detail-hours-number").press("Tab");
  await expect.poll(async () => page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open("gt-db"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const value = await new Promise((resolve, reject) => { const request = db.transaction("games", "readonly").objectStore("games").get("linked-readonly"); request.onsuccess = () => resolve(request.result?.hours); request.onerror = () => reject(request.error); });
    db.close(); return value;
  })).toBe(25);
  await page.locator('[data-detail-tab="info"]').click();
  await page.locator('[data-detail-key="genres"] [data-inline-edit]').click();
  await expect(page.locator('.inline-genre-picker input[name="detail-game-genre"][value="Acción"]')).toBeChecked();
  await page.locator('.inline-genre-picker input[name="detail-game-genre"][value="Metroidvania"]').check();
  await page.locator('[data-inline-editor="genres"] button[type="submit"]').click();
  await expect(page.locator('[data-detail-key="genres"] [data-detail-value]')).toContainText("Acción");
  await expect(page.locator('[data-detail-key="genres"] [data-detail-value]')).toContainText("Metroidvania");
  for (const key of ["developer", "company", "publisher", "releaseDate"]) {
    await expect(page.locator('[data-detail-key="' + key + '"] [data-inline-edit]')).toHaveCount(0);
  }
  await expect(page.locator('[data-detail-key="genres"] [data-inline-edit]')).toHaveCount(1);
  await page.getByRole("button", { name: "Editar ficha" }).click();
  for (const id of ["developer", "company", "publisher", "releaseYear", "releaseDate", "cover", "summary", "platforms", "igdbRating"]) {
    await expect(page.locator("#" + id)).toHaveAttribute("readonly", "");
  }
  await expect(page.locator("#title")).toHaveAttribute("readonly", "");
  await expect(page.locator("#status")).toBeEnabled();
  await expect(page.locator("#platform")).toBeEnabled();
  await expect(page.locator("#genre-restore")).toBeEnabled();
  await expect(page.locator('input[name="game-genre"]').first()).toBeEnabled();
  await expect(page.locator("#summary-translate")).toBeEnabled();
  await page.keyboard.press("Escape");
});

test("los campos IGDB siguen editables en juegos sin asociación externa", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await expect(page.locator("#title")).not.toHaveAttribute("readonly", "");
  await expect(page.locator("#developer")).not.toHaveAttribute("readonly", "");
  await expect(page.locator("#company")).not.toHaveAttribute("readonly", "");
  await expect(page.locator("#cover")).not.toHaveAttribute("readonly", "");
  await expect(page.locator("#igdb-readonly-notice")).toBeHidden();
  await page.keyboard.press("Escape");
});

test("Administración conserva los datos heredados de IGDB pero ya no ofrece catálogos manuales externos", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gt-data-cleared", "true"));
  await page.goto("/");
  await expect(page.locator("#content")).not.toBeEmpty();
  await expect.poll(() => page.evaluate(() => catalogs !== null)).toBe(true);
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["games", "settings"], "readwrite");
      tx.objectStore("games").put({ id: "catalog-legacy", title: "Juego legado", igdbId: "igdb-legacy", developer: "Estudio antiguo", company: "Compañía antigua", publisher: "Distribuidora antigua" });
      tx.objectStore("settings").put({
        id: "main",
        catalogs: {
          statuses: [{ id: "backlog", label: "Pendiente", active: true }],
          platforms: [],
          genres: [],
          developers: [{ id: "legacy-dev", label: "Estudio antiguo", active: true }],
          companies: [{ id: "legacy-company", label: "Compañía antigua", active: true }],
          publishers: [{ id: "legacy-publisher", label: "Distribuidora antigua", active: true }],
          difficulties: [],
          tags: []
        },
        rankings: [], dataCleared: true
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator("#content")).not.toBeEmpty();
  await expect.poll(() => page.evaluate(() => catalogs?.developers?.some(item => item.id === "legacy-dev") === true)).toBe(true);
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"services");
  for (const key of ["developers", "companies", "publishers"]) {
    await expect(page.locator('[data-admin-section="' + key + '"]')).toHaveCount(0);
  }
  await expect(page.locator('[data-admin-section="catalog-diagnostics"]')).toBeVisible();
  await page.locator("#catalog-diagnostics-run").click();
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Desarrolladoras");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Compañías");
  await expect(page.locator("#catalog-diagnostics-results")).toContainText("Distribuidoras");
  const legacy = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const settings = await new Promise((resolve, reject) => {
      const request = db.transaction("settings", "readonly").objectStore("settings").get("main");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return settings.catalogs;
  });
  expect(legacy.developers).toEqual([{ id: "legacy-dev", label: "Estudio antiguo", active: true }]);
  expect(legacy.companies).toEqual([{ id: "legacy-company", label: "Compañía antigua", active: true }]);
  expect(legacy.publishers).toEqual([{ id: "legacy-publisher", label: "Distribuidora antigua", active: true }]);
});

test("la actualización IGDB no sustituye una portada existente y permite cargarla si falta", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => ({
    local: mergeIGDBMetadata(
      { igdbId: "igdb-cover", cover: "https://example.com/manual-cover.jpg" },
      { cover: "https://example.com/new-igdb-cover.jpg" }
    ),
    missing: mergeIGDBMetadata(
      { igdbId: "igdb-no-cover", cover: "" },
      { cover: "https://example.com/igdb-cover.jpg" }
    )
  }));
  expect(result.local.cover).toBe("https://example.com/manual-cover.jpg");
  expect(result.missing.cover).toBe("https://example.com/igdb-cover.jpg");
});


test("incluye Sin asignar en todas las distribuciones estadísticas y permite filtrar esos juegos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con datos personales vacíos");
  await page.locator("#status").selectOption("completed");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="statistics"]').click();
  for (const key of ["genres", "companies", "developers", "publishers", "played-platforms", "supported-platforms", "difficulties", "completed-years", "published-years", "ratings"]) {
    const panel = page.locator('[data-stat-panel="' + key + '"]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-stat-value="Sin asignar"]')).toBeVisible();
  }
  await page.locator('[data-stat-panel="genres"] [data-stat-value="Sin asignar"]').click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator("#list .game-card", { hasText: "Juego con datos personales vacíos" })).toBeVisible();
});

test("el deslizador de horas adapta el rango y se amplía sin limitar las horas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con muchas horas");
  await expect(page.locator("#hours-slider")).toHaveAttribute("max", "20");
  await page.locator("#hours").fill("175");
  await expect(page.locator("#hours-slider")).toHaveAttribute("max", "200");
  await expect(page.locator("#hours-slider")).toHaveValue("175");
  await page.locator("#hours-slider").evaluate(el => {
    el.value = "180";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.locator("#hours-slider")).toHaveAttribute("max", "500");
  await expect(page.locator("#hours")).toHaveValue("180");
  await page.getByRole("button", { name: "Guardar juego" }).click();

  await page.locator('button[data-view="library"]').click();
  await page.locator(".game-card", { hasText: "Juego con muchas horas" }).click();
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await expect(page.locator("#hours")).toHaveValue("180");
  await expect(page.locator("#hours-slider")).toHaveAttribute("max", "500");
  await page.locator("#hours-slider").evaluate(el => {
    el.value = "80";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.locator("#hours")).toHaveValue("80");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator(".game-card", { hasText: "Juego con muchas horas" }).locator(".hours-value")).toContainText("80.0 h");
});

test("eliminar ranking usa un icono accesible y conserva la confirmación", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Rankings/ }).click();
  await page.locator("#ranking-name").fill("Ranking para borrar");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const ranking = page.locator(".ranking-card", { hasText: "Ranking para borrar" });
  const remove = ranking.locator("[data-ranking-delete]");
  await expect(remove).toHaveAttribute("aria-label", "Eliminar ranking Ranking para borrar");
  await expect(remove.locator("svg")).toHaveCount(1);
  page.once("dialog", dialog => dialog.accept());
  await remove.click();
  await expect(page.locator(".ranking-card", { hasText: "Ranking para borrar" })).toHaveCount(0);
});

test("las fechas de inicio y finalización no desbordan el formulario en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  const group = page.locator(".form-date-group");
  await expect(group).toBeVisible();
  const dimensions = await group.evaluate(el => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
    right: el.getBoundingClientRect().right,
    inputRights: [...el.querySelectorAll('input[type="date"]')].map(input => input.getBoundingClientRect().right)
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  expect(dimensions.inputRights.every(right => right <= dimensions.right + 1)).toBeTruthy();
});


test("aplica automáticamente las reglas de progreso, estado y fechas", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego con progreso");
  await page.locator("#progress").fill("25");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  const readGame = async title => page.evaluate(async title => {
    const db = await new Promise((resolve, reject) => { const r=indexedDB.open("gt-db");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error); });
    const all = await new Promise((resolve,reject)=>{const r=db.transaction("games","readonly").objectStore("games").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    db.close();return all.find(game=>game.title===title);
  }, title);
  const started = await readGame("Juego con progreso");
  expect(started.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(started.completedAt).toBeFalsy();

  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego al cien por cien");
  await page.locator("#progress").fill("100");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  const completed = await readGame("Juego al cien por cien");
  expect(completed.progress).toBe(100);
  expect(completed.status).toBe("completed");
  expect(completed.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(completed.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("permite crear, finalizar y reabrir notas con estado y migrar objetivos antiguos", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      tx.objectStore("games").put({ id: "legacy-note-game", title: "Juego con nota antigua", status: "playing", objectives: [{ id: "old-objective", title: "Objetivo migrado", done: false }], notes: "Texto personal antiguo" });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".card", { hasText: "Juego con nota antigua" })).toBeVisible();
  await page.locator(".card", { hasText: "Juego con nota antigua" }).click();
  await page.locator('[data-detail-tab="notes"]').click();
  await expect(page.locator("#structured-note-list")).toContainText("Objetivo migrado");
  await expect(page.locator("#structured-note-list")).toContainText("Texto personal antiguo");
  await page.getByRole("button", { name: "Añadir nota" }).click();
  await page.locator("#structured-note-type").selectOption("objective");
  await page.locator("#structured-note-title").fill("Vencer al jefe");
  await page.locator("#structured-note-text").fill("Preparar la build antes del combate.");
  await page.locator("#structured-note-status").selectOption("completed");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  const saved = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r=indexedDB.open("gt-db");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error); });
    const game = await new Promise((resolve,reject)=>{const r=db.transaction("games","readonly").objectStore("games").get("legacy-note-game");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    db.close();return game;
  });
  const note = saved.noteEntries.find(item => item.title === "Vencer al jefe");
  expect(note.status).toBe("completed");
  expect(note.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(saved.objectives).toEqual([{ id: "old-objective", title: "Objetivo migrado", done: false }]);
  expect(saved.notes).toBe("Texto personal antiguo");
  await page.locator('[data-note-toggle="' + note.id + '"]').click();
  const reopened = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r=indexedDB.open("gt-db");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error); });
    const game = await new Promise((resolve,reject)=>{const r=db.transaction("games","readonly").objectStore("games").get("legacy-note-game");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    db.close();return game.noteEntries.find(item=>item.title==="Vencer al jefe");
  });
  expect(reopened.status).toBe("pending");
  expect(reopened.completedAt).toBeUndefined();
});


test("al marcar un juego terminado conserva el progreso inferior al 100 % y no borra la fecha histórica al reabrir", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego terminado sin completar todo");
  await page.locator("#status").selectOption("completed");
  await page.locator("#progress").fill("72");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego terminado sin completar todo" }).click();
  await page.locator('[data-detail-tab="play"]').click();
  await expect(page.locator("#detail-progress")).toHaveValue("72");
  const originalDate = await page.locator('[data-detail-key="completedAt"] [data-detail-value]').textContent();
  expect(originalDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await page.locator('[data-detail-key="status"] [data-inline-edit]').click();
  await page.locator('[data-inline-editor] select').selectOption("playing");
  await page.locator('[data-inline-editor] button[type="submit"]').click();
  await expect(page.locator('[data-detail-key="completedAt"] [data-detail-value]')).toHaveText(originalDate);
});


test("asigna inicio al pasar a Jugando y rechaza fechas personales incoherentes", { tag: "@core" }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Juego iniciado por estado");
  await page.locator("#status").selectOption("playing");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: "Juego iniciado por estado" }).click();
  await page.locator('[data-detail-tab="play"]').click();
  await expect(page.locator('[data-detail-key="startedAt"] [data-detail-value]')).toHaveText(/^\d{4}-\d{2}-\d{2}$/);
  await page.getByRole("button", { name: "Editar ficha" }).click();
  await page.locator("#startedAt").fill("2026-12-30");
  await page.locator("#completedAt").fill("2026-12-01");
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).toBeVisible();
  await expect(page.locator("#app-notice")).toContainText("La fecha de inicio no puede ser posterior");
});


test("Administración permite crear tipos de notas y decidir si tienen estado", { tag: "@core" }, async ({ page }) => {
  await page.addInitScript(() => {
    const answers = ["Registro de logros", "sí", "Recordatorio", "no"];
    window.prompt = () => answers.shift() ?? null;
  });
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"data");
  const noteTypes = page.locator('[data-catalog-section="noteTypes"]');
  await noteTypes.locator("summary").click();
  const addType = page.locator('[data-catalog-add="noteTypes"]');
  await expect(addType).toBeVisible();
  await addType.click();
  await expect(noteTypes).toContainText("Registro de logros");
  await expect(noteTypes).toContainText("Pendiente / Finalizado");
  await addType.click();
  await expect(noteTypes).toContainText("Recordatorio");
  await expect(noteTypes).toContainText("Sin estado");
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await page.locator(".card").first().click();
  await page.locator('[data-detail-tab="notes"]').click();
  await page.getByRole("button", { name: "Añadir nota" }).click();
  await page.locator("#structured-note-type").selectOption({ label: "Registro de logros" });
  await expect(page.locator("#structured-note-status-wrap")).toBeVisible();
  await page.locator("#structured-note-title").fill("Logro especial");
  await page.locator("#structured-note-text").fill("Conseguir el final alternativo.");
  await page.locator("#structured-note-status").selectOption("completed");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.locator("#structured-note-list")).toContainText("Logro especial");
  await expect(page.locator("#structured-note-list")).toContainText("Finalizado");
  await page.getByRole("button", { name: "Añadir nota" }).click();
  await page.locator("#structured-note-type").selectOption({ label: "Recordatorio" });
  await expect(page.locator("#structured-note-status-wrap")).toBeHidden();
  await page.locator("#structured-note-title").fill("Pista importante");
  await page.locator("#structured-note-text").fill("Volver a la zona norte.");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.locator("#structured-note-list")).toContainText("Pista importante");
});


test("importa, muestra y conserva relaciones IGDB, metadatos completos y galería de capturas", async ({ page }) => {
  const fixture = {
    results: [{
      igdbId: "igdb-structured-1",
      title: "Juego con metadatos estructurados - prueba",
      cover: "https://images.igdb.com/igdb/image/upload/t_cover_big/test-cover.jpg",
      releaseYear: 2024,
      releaseDate: "2024-04-12",
      genres: ["Aventura"],
      developers: ["Estudio de prueba"],
      company: "Estudio de prueba",
      publisher: "Distribuidora de prueba",
      franchises: ["Saga principal", "Universo compartido"],
      franchise: "Saga principal",
      collections: ["Colección uno", "Colección dos"],
      gameSeries: "Colección uno",
      ageRatings: [{ system: "PEGI", rating: "PEGI 12", synopsis: "Violencia fantástica", coverUrl: "https://images.igdb.com/igdb/image/upload/t_thumb/pegi-12.jpg" }],
      websites: [{ name: "Web oficial", url: "https://example.test/game", category: "Official" }],
      videos: [{ name: "Tráiler oficial", videoId: "abc123", url: "https://www.youtube.com/watch?v=abc123" }],
      screenshots: [{ imageId: "shot-1", url: "https://images.igdb.com/igdb/image/upload/t_screenshot_huge/shot-1.jpg", width: 1920, height: 1080 }]
    }]
  };
  await page.route("**/search**", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(fixture)
  }));

  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#igdb-query").fill("Juego con metadatos estructurados");
  await page.locator("#igdb-search").click();
  await expect(page.locator(".igdb-result")).toBeVisible();
  await page.locator('[data-igdb-index="0"]').click();
  await expect(page.locator("#igdb-franchises")).toHaveValue(JSON.stringify(fixture.results[0].franchises));
  await expect(page.locator("#igdb-collections")).toHaveValue(JSON.stringify(fixture.results[0].collections));
  await expect(page.locator("#igdb-screenshots")).toHaveValue(/shot-1/);
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();

  await page.locator('button[data-view="library"]').click();
  const gameCard = page.locator(".card", { hasText: fixture.results[0].title });
  await expect(gameCard).toBeVisible();
  await gameCard.click();
  await page.locator('[data-detail-tab="info"]').click();
  await expect(page.locator(".igdb-screenshot-gallery img")).toHaveCount(1);
  await expect(page.locator(".igdb-screenshot-gallery img")).toHaveAttribute("src", /t_screenshot_med\/shot-1\.jpg/);
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Saga principal");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Universo compartido");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Colección dos");
  await page.locator("details.detail-extra summary").click();
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Violencia fantástica");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Web oficial");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Official");
  await expect(page.locator("[data-detail-panel=info] a[href='https://www.youtube.com/watch?v=abc123']")).toContainText("Tráiler oficial");

  await page.getByRole("button", { name: "Editar ficha" }).click();
  await page.locator("details.metadata-details summary").click();
  await expect(page.locator("#igdb-age-ratings")).toHaveValue(JSON.stringify(fixture.results[0].ageRatings));
  await expect(page.locator("#igdb-websites")).toHaveValue(JSON.stringify(fixture.results[0].websites));
  await expect(page.locator("#igdb-videos")).toHaveValue(JSON.stringify(fixture.results[0].videos));
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await expect(page.locator("#dlg")).not.toBeVisible();
  await page.reload();

  await page.locator('button[data-view="library"]').click();
  await page.locator(".card", { hasText: fixture.results[0].title }).click();
  await page.locator('[data-detail-tab="info"]').click();
  await expect(page.locator(".igdb-screenshot-gallery img")).toHaveCount(1);
  await page.locator("details.detail-extra summary").click();
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Violencia fantástica");
  await expect(page.locator("[data-detail-panel=info]")).toContainText("Web oficial");
});


test("las fichas pequeñas no muestran notas personales", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      const store = tx.objectStore("games");
      store.put({
        id: "card-structured-notes", title: "Juego con notas estructuradas", status: "completed",
        noteEntries: [{ id: "note-1", type: "personal", title: "Ruta secreta", text: "Buscar la llave antes de entrar al jefe." }]
      });
      store.put({
        id: "card-legacy-notes", title: "Juego con nota antigua", status: "playing",
        notes: "Probar otra combinación de habilidades."
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator('[data-game-card="card-structured-notes"] .card-notes')).toHaveCount(0);
  await expect(page.locator('[data-game-card="card-legacy-notes"] .card-notes')).toHaveCount(0);
});

test("las fichas pequeñas muestran crítica e IGDB discretas junto a la valoración personal", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      tx.objectStore("games").put({
        id: "card-three-ratings", title: "Juego con tres notas", status: "completed",
        genres: ["Metroidvania"], company: "Estudio", hours: 2, rating: 8.5,
        noteEntries: [{ id: "personal-1", type: "personal", title: "Mi opinión", text: "Combate excelente." }],
        aggregatedRating: 87.5, igdbRating: 91.2
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  const card = page.locator('[data-game-card="card-three-ratings"]');
  const ratingLine = card.locator(".card-rating-line");
  await expect(ratingLine.locator(".rating")).toHaveText("★ 8.5");
  await expect(ratingLine.locator(".card-notes")).not.toContainText("Personal");
  await expect(ratingLine.locator(".card-notes")).not.toContainText("Combate excelente.");
  await expect(ratingLine.locator(".card-notes")).toHaveCSS("flex-direction", "column");
  await expect(ratingLine.locator(".card-note-row").first()).toHaveCSS("flex-direction", "row");
  await expect(ratingLine.locator(".card-notes")).toContainText("Crítica");
  await expect(ratingLine.locator(".card-notes")).toContainText("87.5/100");
  await expect(ratingLine.locator(".card-notes")).toContainText("IGDB");
  await expect(ratingLine.locator(".card-notes")).toContainText("91.2/100");
  const alignment = await ratingLine.evaluate(element => {
    const personal = element.querySelector(".rating").getBoundingClientRect();
    const external = element.querySelector(".card-notes").getBoundingClientRect();
    const personalCenter = personal.top + personal.height / 2;
    const externalCenter = external.top + external.height / 2;
    return Math.abs(personalCenter - externalCenter) < 3 && external.left >= personal.right;
  });
  expect(alignment).toBe(true);
});

test("las tarjetas muestran solo género y compañía; argumento IGDB se traduce sin perder el original", async ({ page }) => {
  await page.route("https://api.mymemory.translated.net/**", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ responseStatus: 200, responseData: { translatedText: "Una historia original traducida." } })
  }));
  await page.goto("/");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      tx.objectStore("games").put({
        id: "igdb-card-translation", title: "Juego de prueba IGDB", status: "completed",
        genres: ["Metroidvania"], platform: "Xbox Series S", company: "Estudio de prueba",
        companies: ["Compañía relacionada A", "Compañía relacionada B"], developer: "Desarrolladora que no debe aparecer",
        publisher: "Distribuidora que no debe aparecer", rating: 9.5, hours: 10,
        igdbId: 999001, storyline: "An original storyline for translation."
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  const card = page.locator('[data-game-card="igdb-card-translation"]');
  const cardMeta = card.locator(".meta:not(.hours-value)");
  await expect(cardMeta).toHaveText("Metroidvania · Estudio de prueba");
  await expect(cardMeta).not.toContainText("Compañía relacionada A");
  await expect(cardMeta).not.toContainText("Compañía relacionada B");
  await expect(cardMeta).not.toContainText("Xbox Series S");
  await expect(cardMeta).not.toContainText("Distribuidora");

  await card.click();
  await page.locator('[data-detail-tab="info"]').click();
  await page.locator("#detail-content .detail-extra summary").click();
  await page.getByRole("button", { name: "Traducir al español" }).last().click();
  await expect(page.locator("#detail-storyline-translation")).toContainText("Una historia original traducida.");
  await expect(page.locator("#detail-content")).toContainText("An original storyline for translation.");
  const saved = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const game = await new Promise((resolve, reject) => {
      const request = db.transaction("games", "readonly").objectStore("games").get("igdb-card-translation");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return { original: game.storyline, translated: game.storylineEs, translatedFrom: game.storylineTranslatedFrom };
  });
  expect(saved).toEqual({
    original: "An original storyline for translation.",
    translated: "Una historia original traducida.",
    translatedFrom: "An original storyline for translation."
  });
});

test("los rankings permiten combinar filtros IGDB y rangos de notas externas", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      tx.objectStore("games").put({
        id: "igdb-ranking-target", title: "Objetivo filtros IGDB", status: "completed",
        genres: ["Metroidvania"], platform: "Xbox Series S", rating: 9.5, hours: 12,
        releaseYear: 2024, igdbId: 999002, company: "Estudio IGDB", companies: ["Estudio IGDB"],
        developer: "Dev IGDB", publisher: "Publisher IGDB", franchise: "Saga de prueba",
        franchises: ["Saga de prueba"], collections: ["Colección de prueba"],
        gameModes: ["Un jugador"], themes: ["Fantasía"], playerPerspectives: ["Lateral"],
        platforms: ["PC"], gameEngines: ["Unity"], keywords: ["metroidvania"],
        gameType: "Main Game", gameStatus: "Released",
        ageRatings: [{ label: "PEGI: 12", system: "PEGI", rating: "12" }],
        igdbRating: 85, aggregatedRating: 90
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('button[data-view="rankings"]').click();
  await page.locator("#ranking-name").fill("Ranking filtrado por IGDB");
  await page.getByRole("tab", { name: "IGDB" }).click();
  await page.locator("#ranking-franchise").selectOption("Saga de prueba");
  await page.locator("#ranking-collection").selectOption("Colección de prueba");
  await page.locator("#ranking-gameMode").selectOption("Un jugador");
  await page.locator("#ranking-theme").selectOption("Fantasía");
  await page.locator("#ranking-perspective").selectOption("Lateral");
  await page.locator("#ranking-supportedPlatform").selectOption("PC");
  await page.locator("#ranking-gameEngine").selectOption("Unity");
  await page.locator("#ranking-keyword").selectOption("metroidvania");
  await page.locator("#ranking-gameType").selectOption("Main Game");
  await page.locator("#ranking-gameStatus").selectOption("Released");
  await page.locator("#ranking-ageRating").selectOption("PEGI: 12");
  await page.locator("#ranking-igdbRating-min").fill("80");
  await page.locator("#ranking-igdbRating-max").fill("90");
  await page.locator("#ranking-aggregatedRating-min").fill("85");
  await page.locator("#ranking-aggregatedRating-max").fill("95");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const ranking = page.locator(".ranking-card", { hasText: "Ranking filtrado por IGDB" });
  await expect(ranking).toBeVisible();
  await expect(ranking.locator('[data-ranking-game="igdb-ranking-target"]')).toBeVisible();
});


test("Administración permite elegir y conservar el modo de apariencia", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"app-settings");
  const selector = page.locator("#appearance-mode");
  await expect(selector).toBeVisible();
  await expect(selector.locator("option")).toHaveCount(4);
  await selector.selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("gt-appearance-mode"))).toBe("light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"app-settings");
  await page.locator("#appearance-mode").selectOption("system");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator("#appearance-mode").selectOption("app");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator("#appearance-mode").selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("el resumen muestra portadas más altas y completas que la biblioteca", async ({ page }) => {
  await page.route("https://example.test/summary-cover.jpg", route => route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420"><rect width="300" height="420" fill="#6554a4"/></svg>' }));
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#title").fill("Portada ampliada en resumen");
  await page.locator("#status").selectOption("playing");
  await page.locator("#cover").fill("https://example.test/summary-cover.jpg");
  await page.locator('#game-form button[type="submit"]').click();
  const summaryCard = page.locator(".dashboard-view .game-card", { hasText: "Portada ampliada en resumen" });
  await expect(summaryCard).toBeVisible();
  const summaryCover = await summaryCard.locator(".cover").evaluate(element => ({
    height: element.getBoundingClientRect().height,
    objectFit: getComputedStyle(element.querySelector("img")).objectFit
  }));
  expect(summaryCover.height).toBeGreaterThan(165);
  expect(summaryCover.objectFit).toBe("contain");
  await page.locator('button[data-view="library"]').click();
  const libraryCard = page.locator(".game-card", { hasText: "Portada ampliada en resumen" });
  await expect(libraryCard).toBeVisible();
  const libraryCoverHeight = await libraryCard.locator(".cover").evaluate(element => element.getBoundingClientRect().height);
  expect(libraryCoverHeight).toBeLessThan(summaryCover.height);
});


test("los rankings externos ordenan y muestran como nota principal su propio criterio", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      const store = tx.objectStore("games");
      store.put({
        id: "ranking-critic-leader", title: "Líder crítica", status: "completed",
        genres: ["Ranking Test"], rating: 6, igdbRating: 75, igdbRatingCount: 80, aggregatedRating: 95, aggregatedRatingCount: 40
      });
      store.put({
        id: "ranking-igdb-leader", title: "Líder IGDB", status: "completed",
        genres: ["Ranking Test"], rating: 10, igdbRating: 99, igdbRatingCount: 50, aggregatedRating: 80, aggregatedRatingCount: 25
      });
      store.put({
        id: "ranking-low-votes", title: "Nota alta con pocos votos", status: "completed",
        genres: ["Ranking Test"], rating: 8, igdbRating: 100, igdbRatingCount: 9, aggregatedRating: 100, aggregatedRatingCount: 9
      });
      store.put({
        id: "ranking-no-external-score", title: "Sin nota externa", status: "completed",
        genres: ["Ranking Test"], rating: 9.9
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('button[data-view="rankings"]').click();

  await page.locator("#ranking-name").fill("Ranking por crítica");
  await page.locator("#ranking-mode").selectOption("aggregatedRating");
  await page.getByRole("tab", { name: "Catálogo" }).click();
  await page.locator("#ranking-genre").selectOption("Ranking Test");
  await page.locator("#ranking-limit").selectOption("0");
  await page.getByRole("button", { name: "Crear ranking" }).click();

  const criticRanking = page.locator(".ranking-card", { hasText: "Ranking por crítica" });
  await expect(criticRanking.locator(".ranking-head small")).toContainText("Nota crítica");
  await expect(page.locator("#ranking-min-votes")).toHaveValue("10");
  await expect(criticRanking.locator(".ranking-row").first()).toHaveAttribute("data-ranking-game", "ranking-critic-leader");
  await expect(criticRanking.locator(".ranking-row").first().locator(".ranking-score")).toHaveText("95.0/100");
  await expect(criticRanking.locator('[data-ranking-game="ranking-no-external-score"]')).toHaveCount(0);
  await expect(criticRanking.locator('[data-ranking-score-source="igdb"]')).toHaveCount(2);
  await expect(criticRanking.locator('[data-ranking-score-source="critica"]')).toHaveCount(0);
  await expect(criticRanking.locator('[data-ranking-score-source="personal"]')).toHaveCount(2);
  await expect(criticRanking.locator('[data-ranking-game="ranking-low-votes"]')).toHaveCount(0);
  await expect(criticRanking.locator('[data-ranking-votes-source="critica"]')).toHaveCount(2);
  await expect(criticRanking.locator(".ranking-row").first().locator('[data-ranking-score-source="personal"] b')).toHaveText("6.0");

  await page.locator("#ranking-name").fill("Ranking por IGDB");
  await page.locator("#ranking-mode").selectOption("igdbRating");
  await page.locator("#ranking-genre").selectOption("Ranking Test");
  await page.locator("#ranking-limit").selectOption("0");
  await page.getByRole("button", { name: "Crear ranking" }).click();

  const igdbRanking = page.locator(".ranking-card", { hasText: "Ranking por IGDB" });
  await expect(igdbRanking.locator(".ranking-head small")).toContainText("Nota IGDB");
  await expect(igdbRanking.locator(".ranking-row").first()).toHaveAttribute("data-ranking-game", "ranking-igdb-leader");
  await expect(igdbRanking.locator(".ranking-row").first().locator(".ranking-score")).toHaveText("99.0/100");
  await expect(igdbRanking.locator('[data-ranking-game="ranking-no-external-score"]')).toHaveCount(0);
  await expect(igdbRanking.locator('[data-ranking-score-source="critica"]')).toHaveCount(2);
  await expect(igdbRanking.locator('[data-ranking-score-source="igdb"]')).toHaveCount(0);
  await expect(igdbRanking.locator('[data-ranking-score-source="personal"]')).toHaveCount(2);
  await expect(igdbRanking.locator('[data-ranking-game="ranking-low-votes"]')).toHaveCount(0);
  await expect(igdbRanking.locator('[data-ranking-votes-source="igdb"]')).toHaveCount(2);
  await expect(igdbRanking.locator(".ranking-row").first().locator('[data-ranking-score-source="personal"] b')).toHaveText("10.0");

  await page.locator("#ranking-name").fill("Ranking sin mínimo");
  await page.locator("#ranking-mode").selectOption("aggregatedRating");
  await page.locator("#ranking-genre").selectOption("Ranking Test");
  await page.locator("#ranking-min-votes").fill("0");
  await page.locator("#ranking-limit").selectOption("0");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const noThresholdRanking = page.locator(".ranking-card", { hasText: "Ranking sin mínimo" });
  await expect(noThresholdRanking.locator(".ranking-row").first()).toHaveAttribute("data-ranking-game", "ranking-low-votes");

  await page.locator("#ranking-name").fill("Ranking personal");
  await page.locator("#ranking-mode").selectOption("rating");
  await page.locator("#ranking-genre").selectOption("Ranking Test");
  await page.locator("#ranking-limit").selectOption("0");
  await page.getByRole("button", { name: "Crear ranking" }).click();

  const personalRanking = page.locator(".ranking-card", { hasText: "Ranking personal" });
  await expect(personalRanking.locator(".ranking-row").first()).toHaveAttribute("data-ranking-game", "ranking-igdb-leader");
  await expect(personalRanking.locator(".ranking-row").first().locator(".ranking-score")).toHaveText("10.0/10");
  await expect(personalRanking.locator('[data-ranking-score-source="personal"]')).toHaveCount(0);
});

test("en Safari de iPhone las copias son manuales y se pueden restaurar desde JSON", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showDirectoryPicker", { configurable: true, value: undefined });
  });
  await page.goto("/");
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"backups");
  const backup = page.locator('[data-admin-section="backup-manager"]');
  await expect(backup).toContainText("En iPhone/iPad con Safari no se pueden seleccionar carpetas");
  await expect(backup.locator("#backup-choose-folder")).toBeHidden();
  await expect(backup.locator(".backup-toggle")).toBeHidden();
  await expect(backup.locator("#backup-local-now")).toHaveText("Descargar copia JSON");
  await expect(backup.locator("#backup-import-json")).toBeVisible();
  await expect(backup.locator(".backup-cloud-card")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await backup.locator("#backup-local-now").click();
  const file = await download;
  expect(file.suggestedFilename()).toContain("_GameTracker_Backup");
  expect(file.suggestedFilename().endsWith(".json")).toBe(true);
  const chooser = page.waitForEvent("filechooser");
  await backup.locator("#backup-import-json").click();
  const fileChooser = await chooser;
  expect(fileChooser.isMultiple()).toBe(false);
});

test("la ficha detallada conserva visibles las notas de crítica e IGDB", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".game-card").first()).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("gt-db");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("games", "readwrite");
      tx.objectStore("games").put({
        id: "external-ratings-test", title: "Juego con notas externas", status: "wishlist",
        platform: "Xbox Series S", rating: 8.5, igdbRating: 87.4, aggregatedRating: 91.2
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('button[data-view="library"]').click();
  await page.locator('.game-card[data-game-card="external-ratings-test"]').click();
  const ratings = page.locator(".detail-source-ratings");
  await expect(ratings).toContainText("Crítica");
  await expect(ratings).toContainText("91.2/100");
  await expect(ratings).toContainText("IGDB");
  await expect(ratings).toContainText("87.4/100");
  await expect(page.locator('[data-detail-panel="play"]')).toContainText("8.5");
});

test("consulta precios Xbox en administración y solo los muestra en juegos deseados", async ({ page }) => {
  let requests = 0;
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/store/price", async route => {
    requests++;
    const { title } = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ok",
        title,
        productId: "TEST-STORE-ID",
        price: { currencyCode: "EUR", regularPrice: 14.99, currentPrice: 8.67, discountPercent: 42 },
        storeUrl: "https://www.xbox.com/es-ES/games/store/juego-prueba/TEST-STORE-ID",
        checkedAt: new Date().toISOString()
      })
    });
  });
  await page.goto("/");
  // Espera a que termine init(): de lo contrario, su carga inicial puede
  // sobrescribir la fixture IndexedDB mientras este test la está preparando.
  await page.locator('button[data-view="library"]').click();
  await expect(page.locator(".game-card").first()).toBeVisible();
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
      store.put({
        id: "wishlist-price-test", title: "Juego deseado precio", status: "wishlist",
        platform: "Xbox Series X|S", platforms: ["Xbox Series X|S"]
      });
      store.put({
        id: "completed-price-test", title: "Juego terminado sin precio visible", status: "completed",
        platform: "Xbox Series X|S", platforms: ["Xbox Series X|S"]
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    // La app prioriza su snapshot de recuperación cuando STORAGE_MODE_KEY=localstorage.
    // Este test escribe directamente en IndexedDB, por lo que debe retirar cualquier
    // snapshot heredado para que la inicialización lea los juegos de prueba.
    localStorage.removeItem("gt-snapshot");
    localStorage.removeItem("gt-storage-mode");
    localStorage.removeItem("gt-games");
    localStorage.removeItem("gt-data-cleared");
    localStorage.removeItem("gt-xbox-price-cache-v2");
  });
  await page.reload();
  await page.locator('button[data-view="admin"]').click();
  await openAdminSection(page,"services");
  await expect(page.locator("#xbox-price-sync-run")).toBeVisible();
  await page.locator("#xbox-price-sync-run").click();
  await expect(page.locator("#app-notice")).toContainText("2 con precio");
  await expect(page.locator('[data-xbox-price-row="wishlist-price-test"]')).toContainText("8,67");
  await expect(page.locator('[data-xbox-price-row="completed-price-test"]')).toBeVisible();
  expect(requests).toBe(2);

  await page.locator("#xbox-price-sync-run").click();
  await expect(page.locator("#app-notice")).toContainText("últimos 30 minutos");
  expect(requests).toBe(2);

  await page.locator('button[data-view="library"]').click();
  const wishlist = page.locator('.game-card[data-game-card="wishlist-price-test"]');
  const completed = page.locator('.game-card[data-game-card="completed-price-test"]');
  await expect(wishlist.locator(".wishlist-price-badge")).toContainText("8,67");
  await expect(completed.locator(".wishlist-price-badge")).toHaveCount(0);

  await wishlist.click();
  await page.locator('[data-detail-tab="xbox"]').click();
  await expect(page.locator(".detail-xbox-price")).toContainText("8,67");
  await page.locator("#detail-close").click();

  await completed.click();
  await page.locator('[data-detail-tab="xbox"]').click();
  await expect(page.locator(".detail-xbox-price")).toHaveCount(0);
});


test("las herramientas locales del agente consultan datos reales y no exponen texto personal", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.GameTrackerAgentTools));
  const overview = await page.evaluate(() => window.GameTrackerAgentTools.execute("get_library_overview"));
  expect(overview.source).toBe("biblioteca_local");
  expect(overview.data.totalGames).toBeGreaterThan(0);
  expect(overview.data.byStatus.reduce((sum,item)=>sum+item.count,0)).toBe(overview.data.totalGames);

  const search = await page.evaluate(() => window.GameTrackerAgentTools.execute("search_games",{query:"Hollow",limit:5}));
  expect(search.data.totalMatches).toBeGreaterThan(0);
  expect(search.data.items[0].title).toContain("Hollow Knight");
  expect(JSON.stringify(search)).not.toContain("Uno de tus grandes favoritos");

  const id = search.data.items[0].id;
  const details = await page.evaluate(id => window.GameTrackerAgentTools.execute("get_game_details",{id}),id);
  expect(details.data.title).toBe("Hollow Knight");
  expect(details.data).not.toHaveProperty("notes");
  expect(details.data).not.toHaveProperty("objectives");
  expect(details.data).not.toHaveProperty("noteEntries");
});

test("las herramientas del agente validan argumentos y limitan resultados", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.GameTrackerAgentTools));
  const result = await page.evaluate(() => {
    const api=window.GameTrackerAgentTools;
    const capture=fn=>{try{fn();return null;}catch(error){return error.message;}};
    return {
      unknown:capture(()=>api.execute("delete_game",{})),
      extra:capture(()=>api.execute("get_library_overview",{includeNotes:true})),
      oversized:capture(()=>api.execute("search_games",{limit:1000})),
      fields:capture(()=>api.execute("get_game_details",{id:"hollow-knight",fields:["notes"]}))
    };
  });
  expect(result.unknown).toContain("desconocida");
  expect(result.extra).toContain("no permitido");
  expect(result.oversized).toContain("entre 1 y 25");
  expect(result.fields).toContain("campos no permitidos");
});

test("las herramientas de lectura no alteran biblioteca, catálogos ni rankings", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.GameTrackerAgentTools));
  const readState = async () => page.evaluate(async () => {
    const db=await new Promise((resolve,reject)=>{const request=indexedDB.open("gt-db");request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const read=(store)=>new Promise((resolve,reject)=>{const request=db.transaction(store,"readonly").objectStore(store).getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const value={games:await read("games"),settings:await read("settings"),localStorage:Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])};
    db.close();return value;
  });
  const before=await readState();
  await page.evaluate(() => {
    const api=window.GameTrackerAgentTools;
    api.execute("get_library_overview");
    api.execute("search_games",{query:"a",limit:20});
    api.execute("get_statistics",{type:"genre"});
    api.execute("get_rankings",{limit:5});
    api.execute("recommend_from_library",{genre:"Metroidvania",limit:5});
  });
  const after=await readState();
  expect(after).toEqual(before);
});


test("el asistente local responde consultas de biblioteca desde su pantalla propia", async ({ page }) => {
  await page.context().route("https://game-tracker-api.mario-barragan-garcia.workers.dev/ai/bridge*", route => route.fulfill({ status: 503, contentType: "text/html", body: '<script>window.opener.postMessage({type:"gt-ai-bridge-error",message:"IA aún no configurada"}, "http://127.0.0.1:4173")</script>' }));
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.GameTrackerAgentTools));
  await page.locator('[data-view="assistant"]').click();
  await expect(page.locator(".agent-hero h2")).toHaveText("Game Tracker AI");
  await page.locator('[data-agent-prompt="Hazme un resumen de mi biblioteca"]').click();
  await expect(page.locator(".agent-answer")).toContainText("No he podido conectar con la IA generativa");
  await page.locator("[data-agent-local-retry]").click();
  await expect(page.locator(".agent-answer")).toContainText("Tu biblioteca contiene");
  await expect(page.locator(".agent-answer small")).toContainText("MODO LOCAL · SIN IA");
});

test("Administración incluye el centro de documentación y accesos rápidos", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-view="admin"]').click();
  await page.locator('[data-admin-menu-open="help"]').click();
  await expect(page.locator(".help-intro h2")).toHaveText("Documentación de Game Tracker");
  await expect(page.locator(".help-card")).toHaveCount(6);
  const expectedHelpTargets = [
    "docs/USER_GUIDE.md",
    "docs/FEATURES.md",
    "docs/TUTORIALS.md",
    "docs/FAQ.md",
    "docs/AI_AGENT_ARCHITECTURE.md",
    "docs/TECHNICAL_OVERVIEW.md"
  ];
  for (const [index, path] of expectedHelpTargets.entries()) {
    await expect(page.locator(".help-card").nth(index)).toHaveAttribute("href", `https://github.com/mariobarragangarcia-hub/game-tracker-/blob/main/${path}`);
  }
  await expect(page.locator('.help-shortcuts [data-view="assistant"]')).toBeVisible();
});


test("Biblioteca, estadísticas, rankings y fichas ofrecen acceso contextual al asistente", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-view=library]").click();
  await expect(page.locator(".agent-context-shortcut")).toBeVisible();
  await page.locator("[data-view=statistics]").click();
  await expect(page.locator(".agent-context-shortcut")).toBeVisible();
  await page.locator("[data-view=rankings]").click();
  await expect(page.locator(".agent-context-shortcut")).toBeVisible();
  await page.locator("[data-view=library]").click();
  await page.locator("[data-game-card]").first().click();
  await expect(page.locator(".detail-agent-shortcut")).toBeVisible();
  await page.locator(".detail-agent-shortcut").click();
  await expect(page.locator(".agent-answer")).toBeVisible();
  await expect(page.locator(".agent-hero h2")).toHaveText("Game Tracker AI");
});


test("el asistente vuelve a las consultas locales cuando Workers AI no está activado", async ({ page }) => {
  await page.context().route("https://game-tracker-api.mario-barragan-garcia.workers.dev/ai/bridge*", route => route.fulfill({
    status: 503,
    contentType: "text/html",
    body: '<script>window.opener.postMessage({type:"gt-ai-bridge-error",message:"IA aún no configurada"}, "http://127.0.0.1:4173")</script>'
  }));
  await page.goto("/");
  await page.locator('[data-view="assistant"]').click();
  await page.locator('[data-agent-prompt="Hazme un resumen de mi biblioteca"]').click();
  await expect(page.locator(".agent-answer")).toContainText("No he podido conectar con la IA generativa");
  await page.locator("[data-agent-local-retry]").click();
  await expect(page.locator(".agent-answer")).toContainText("Tu biblioteca contiene");
  await expect(page.locator(".agent-answer small")).toContainText("MODO LOCAL · SIN IA");
});


test("el historial del asistente persiste tras recargar y permite iniciar una conversación nueva", async ({ page }) => {
 const api="https://game-tracker-api.mario-barragan-garcia.workers.dev";
 const appOrigin="http://127.0.0.1:4173";
 await page.context().route(api+"/ai/bridge*",route=>route.fulfill({status:200,contentType:"text/html",body:`<script>window.opener.postMessage({type:"gt-ai-bridge-ready"},${JSON.stringify(appOrigin)});window.addEventListener("message",event=>{if(event.data?.type==="gt-ai-bridge-request")window.opener.postMessage({type:"gt-ai-bridge-response",requestId:event.data.requestId,ok:true,data:{message:{role:"assistant",content:"Respuesta persistente de prueba"}}},${JSON.stringify(appOrigin)});});</script>`}));
 await page.goto("/");
 await page.locator('[data-view="assistant"]').click();
 await page.locator('[data-agent-prompt="Hazme un resumen de mi biblioteca"]').click();
 await expect(page.locator(".agent-answer").last()).toContainText("Respuesta persistente de prueba");
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("gt-ai-conversation-v1")||"{}").conversation?.length||0)).toBe(2);
 await page.reload();
 await page.locator('[data-view="assistant"]').click();
 await expect(page.locator(".agent-user")).toContainText("Hazme un resumen de mi biblioteca");
 await expect(page.locator(".agent-answer").last()).toContainText("Respuesta persistente de prueba");
 await expect(page.locator("[data-agent-clear]")).toBeVisible();
 await page.locator("[data-agent-clear]").click();
 await expect(page.locator(".agent-user")).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem("gt-ai-conversation-v1"))).toBeNull();
});

test("el puente IA permite consultas consecutivas aunque se cierre entre preguntas", async ({ page }) => {
  const api = "https://game-tracker-api.mario-barragan-garcia.workers.dev";
  const appOrigin = "http://127.0.0.1:4173";
  await page.context().route(api + "/ai/bridge*", route => route.fulfill({
    status: 200, contentType: "text/html",
    body: `<!doctype html><script>
      const appOrigin = ${JSON.stringify(appOrigin)};
      window.opener.postMessage({type:"gt-ai-bridge-ready"},appOrigin);
      window.addEventListener("message", event => {
        if(event.origin!==appOrigin || event.data?.type!=="gt-ai-bridge-request") return;
        window.opener.postMessage({type:"gt-ai-bridge-response",requestId:event.data.requestId,ok:true,data:{message:{role:"assistant",content:"Respuesta IA de prueba"}}},appOrigin);
      });
    </script>`
  }));
  await page.goto("/");
  await page.locator('[data-view="assistant"]').click();
  await page.locator('[data-agent-prompt="Hazme un resumen de mi biblioteca"]').click();
  await expect(page.locator(".agent-answer")).toContainText("Respuesta IA de prueba");
  await page.locator('[data-agent-prompt="Recomiéndame juegos de mi colección"]').click();
  await expect(page.locator(".agent-answer")).toHaveCount(2);
  await expect(page.locator(".agent-answer").last()).toContainText("Respuesta IA de prueba");
});


test("las consultas consecutivas cierran automáticamente la ventana auxiliar", async ({ page }) => {
 const api="https://game-tracker-api.mario-barragan-garcia.workers.dev";
 const appOrigin="http://127.0.0.1:4173";
 await page.context().route(api+"/ai/bridge*",route=>route.fulfill({status:200,contentType:"text/html",body:`<script>window.opener.postMessage({type:"gt-ai-bridge-ready"},${JSON.stringify(appOrigin)});window.addEventListener("message",event=>{if(event.data?.type==="gt-ai-bridge-request")window.opener.postMessage({type:"gt-ai-bridge-response",requestId:event.data.requestId,ok:true,data:{message:{role:"assistant",content:"Respuesta generativa"}}},${JSON.stringify(appOrigin)});});</script>`}));
 const popups=[];page.on("popup",popup=>popups.push(popup));
 await page.goto("/");
 await page.locator('[data-view="assistant"]').click();
 await page.locator('[data-agent-prompt="Hazme un resumen de mi biblioteca"]').click();
 await expect(page.locator(".agent-answer").last()).toContainText("Respuesta generativa");
 await expect.poll(()=>popups[0]?.isClosed()??false).toBe(true);
 await page.locator('[data-agent-prompt="Recomiéndame juegos de mi colección"]').click();
 await expect(page.locator(".agent-answer").last()).toContainText("Respuesta generativa");
 await expect.poll(()=>popups[1]?.isClosed()??false).toBe(true);
 expect(popups).toHaveLength(2);
});

test("muestra el año junto al título y usa un icono de papelera en las fichas pequeñas", async ({ page }) => {
  await page.route("https://game-tracker-api.mario-barragan-garcia.workers.dev/search?q=*", route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ results: [{
      igdbId: "igdb-card-year-trash-1", title: "Juego con año - prueba", releaseYear: 2017,
      platforms: [], genres: ["Acción"], developers: ["Estudio de prueba"], cover: ""
    }] })
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Añadir juego" }).click();
  await page.locator("#igdb-query").fill("Juego con año");
  await page.locator("#igdb-search").click();
  await page.locator("[data-igdb-index='0']").click();
  await page.getByRole("button", { name: "Guardar juego" }).click();
  await page.locator('button[data-view="library"]').click();

  const card = page.locator(".game-card", { hasText: "Juego con año - prueba" });
  await expect(card.locator(".title")).toContainText("(2017)");
  await expect(card.locator(".card-delete-button")).toHaveAttribute("aria-label", "Eliminar Juego con año - prueba");
  await expect(card.locator(".card-delete-icon")).toBeVisible();
  await expect(card.locator(".card-delete-button")).not.toContainText("×");
});
