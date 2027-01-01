const { test, expect } = require("@playwright/test");

test("la navegación inferior móvil mantiene objetivos táctiles y no desborda la pantalla", async ({ page }) => {
  await page.goto("/");
  const nav = page.locator(".sidebar nav button[data-view]");
  await expect(nav).toHaveCount(6);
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


test("los rankings largos mantienen la papelera y los textos dentro de la tarjeta en móvil", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  await page.locator("#ranking-name").fill("Ranking móvil con un título deliberadamente largo para probar el ajuste de línea");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const card = page.locator(".ranking-card").first();
  const deleteButton = card.locator("[data-ranking-delete]");
  await expect(deleteButton).toBeVisible();
  const metrics = await page.evaluate(() => {
    const card = document.querySelector(".ranking-card");
    const trash = card.querySelector("[data-ranking-delete]");
    const heading = card.querySelector(".ranking-head");
    const title = card.querySelector(".ranking-head h2");
    const cardBox = card.getBoundingClientRect();
    const trashBox = trash.getBoundingClientRect();
    const titleBox = title.getBoundingClientRect();
    return {
      cardRight: cardBox.right,
      trashRight: trashBox.right,
      titleRight: titleBox.right,
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth
    };
  });
  expect(metrics.trashRight).toBeLessThanOrEqual(metrics.cardRight + 1);
  expect(metrics.titleRight).toBeLessThanOrEqual(metrics.cardRight + 1);
  expect(metrics.document).toBeLessThanOrEqual(metrics.viewport);
});

test("el selector de géneros en la ficha mantiene contraste y controles legibles", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="library"]').click();
  await page.locator(".game-card").first().click();
  await page.locator('[data-detail-tab="info"]').click();
  await page.locator('[data-detail-key="genres"] [data-inline-edit]').click();

  const choice = page.locator(".inline-genre-picker .genre-choice").first();
  await expect(choice).toBeVisible();
  const style = await choice.evaluate(element => {
    const computed = getComputedStyle(element);
    const text = getComputedStyle(element.querySelector("span"));
    const checkbox = element.querySelector('input[type="checkbox"]').getBoundingClientRect();
    return {
      fontSize: parseFloat(text.fontSize),
      lineHeight: parseFloat(text.lineHeight),
      minHeight: element.getBoundingClientRect().height,
      checkboxWidth: checkbox.width,
      color: text.color,
      background: computed.backgroundColor
    };
  });
  expect(style.fontSize).toBeGreaterThanOrEqual(13);
  expect(style.lineHeight).toBeGreaterThanOrEqual(17);
  expect(style.minHeight).toBeGreaterThanOrEqual(40);
  expect(style.checkboxWidth).toBeGreaterThanOrEqual(16);
  expect(style.color).not.toBe(style.background);
});

test("los controles de juegos en rankings tienen tamaño y alineación uniformes", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  await page.locator("#ranking-name").fill("Ranking de alineación");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.getByRole("button", { name: "Crear ranking" }).click();
  const ranking = page.locator(".ranking-card", { hasText: "Ranking de alineación" });
  await ranking.locator("[data-ranking-select]").selectOption("hollow-knight");
  await ranking.locator("[data-ranking-add-game]").click();

  const controls = ranking.locator(".ranking-actions .small");
  await expect(controls).toHaveCount(3);
  const boxes = await controls.evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect();
    return { width: rect.width, height: rect.height, centerY: rect.top + rect.height / 2 };
  }));
  for (const box of boxes) {
    expect(box.width).toBe(32);
    expect(box.height).toBe(32);
    expect(Math.abs(box.centerY - boxes[0].centerY)).toBeLessThanOrEqual(1);
  }
});


test("los controles de cabecera de los rankings quedan centrados y uniformes en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  await page.locator("#ranking-name").fill("Ranking controles cabecera");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.getByRole("button", { name: "Crear ranking" }).click();

  const card = page.locator(".ranking-card", { hasText: "Ranking controles cabecera" });
  const controls = card.locator(".ranking-card-controls > button");
  await expect(controls).toHaveCount(4);
  const title = card.locator(".ranking-head > div:first-child");
  const titleBox = await title.boundingBox();
  const controlsBox = await card.locator(".ranking-card-controls").boundingBox();
  expect(titleBox).not.toBeNull();
  expect(controlsBox).not.toBeNull();
  expect(controlsBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 1);

  const metrics = await controls.evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const svg = element.querySelector("svg");
    const icon = svg?.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
      display: style.display,
      iconCentered: !icon || (
        Math.abs(icon.left + icon.width / 2 - (rect.left + rect.width / 2)) <= 1 &&
        Math.abs(icon.top + icon.height / 2 - (rect.top + rect.height / 2)) <= 1
      )
    };
  }));
  for (const control of metrics) {
    expect(control.width).toBe(34);
    expect(control.height).toBe(34);
    expect(["flex", "inline-flex"]).toContain(control.display);
    expect(control.iconCentered).toBe(true);
    expect(Math.abs(control.centerY - metrics[0].centerY)).toBeLessThanOrEqual(1);
  }
  expect(metrics[3].centerX).toBeGreaterThan(metrics[2].centerX);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(overflow).toBe(true);
});

test("los controles de cabecera quedan debajo del título en iPad vertical y conservan la fila en horizontal", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="rankings"]').click();
  await page.locator("#ranking-name").fill("Ranking prueba iPad");
  await page.locator("#ranking-mode").selectOption("manual");
  await page.getByRole("button", { name: "Crear ranking" }).click();

  const card = page.locator(".ranking-card", { hasText: "Ranking prueba iPad" });
  const title = card.locator(".ranking-head > div:first-child");
  const controls = card.locator(".ranking-card-controls");
  await expect(controls.locator("> button")).toHaveCount(4);

  await page.setViewportSize({ width: 768, height: 1024 });
  const portraitTitle = await title.boundingBox();
  const portraitControls = await controls.boundingBox();
  expect(portraitTitle).not.toBeNull();
  expect(portraitControls).not.toBeNull();
  expect(portraitControls.y).toBeGreaterThanOrEqual(portraitTitle.y + portraitTitle.height - 1);

  await page.setViewportSize({ width: 1024, height: 768 });
  const landscapeTitle = await title.boundingBox();
  const landscapeControls = await controls.boundingBox();
  expect(landscapeTitle).not.toBeNull();
  expect(landscapeControls).not.toBeNull();
  expect(landscapeControls.y).toBeLessThan(landscapeTitle.y + landscapeTitle.height);
});


test("Estadísticas apila título y controles en iPad vertical como Rankings", async ({ page }) => {
  await page.goto("/");
  await page.locator('button[data-view="statistics"]').click();
  const panel = page.locator('[data-stat-panel="genres"]');
  const title = panel.locator(".stats-panel-header > h2");
  const controls = panel.locator(".stats-panel-actions");
  await page.setViewportSize({ width: 768, height: 1024 });
  const titleBox = await title.boundingBox();
  const controlsBox = await controls.boundingBox();
  expect(titleBox).not.toBeNull();
  expect(controlsBox).not.toBeNull();
  expect(controlsBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 1);
  expect(controlsBox.x).toBeGreaterThanOrEqual((await panel.boundingBox()).x);
  await page.setViewportSize({ width: 1024, height: 768 });
  const wideTitle = await title.boundingBox();
  const wideControls = await controls.boundingBox();
  expect(wideControls.y).toBeLessThan(wideTitle.y + wideTitle.height);
});

test("los paneles estadísticos se adaptan y no desbordan con etiquetas largas", async ({ page }) => {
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
        id: "stats-long-label", title: "Juego con metadatos largos", status: "completed",
        releaseYear: 1987,
        genres: ["Un género con un nombre extraordinariamente largo para comprobar que se ajusta correctamente al ancho disponible"],
        company: "Una compañía desarrolladora con un nombre extremadamente largo que debe partirse en varias líneas"
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator("#content > *").first()).toBeVisible();
  await page.locator('button[data-view="statistics"]').click();
  await page.setViewportSize({ width: 320, height: 800 });
  const metrics = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const elements = [...document.querySelectorAll(".stats-panel, .stats-panel-body, .distribution-row, .distribution-label, .overview-card")];
    return {
      viewport,
      document: document.documentElement.scrollWidth,
      overflow: elements.filter(element => element.getBoundingClientRect().right > viewport + 1).map(element => element.className)
    };
  });
  expect(metrics.document).toBeLessThanOrEqual(metrics.viewport);
  expect(metrics.overflow).toEqual([]);
  const years = page.locator('[data-stat-panel="published-years"]');
  await expect(years).toContainText("1987");
  await expect(years.locator('[data-stat-filter="releaseYear"][data-stat-value="1987"]')).toBeVisible();
  await years.locator('[data-stat-filter="releaseYear"][data-stat-value="1987"]').click();
  await expect(page.locator("#heading")).toHaveText("Mi biblioteca");
  await expect(page.locator(".game-card", { hasText: "Juego con metadatos largos" })).toBeVisible();
});
