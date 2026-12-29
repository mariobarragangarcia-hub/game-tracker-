const test = require("node:test");
const assert = require("node:assert/strict");
const { selectPlan } = require("./ci-test-selection");

test("los cambios de lógica principal fuerzan la suite completa", () => {
  for (const file of ["app.js", "index.html", "styles.css", "package.json", "playwright.config.js"]) {
    assert.equal(selectPlan([file]).full, true, file);
  }
});

test("un cambio en la suite funcional principal fuerza regresión completa", () => {
  assert.equal(selectPlan(["tests/game-tracker.spec.js"]).full, true);
});

test("un cambio en Service Worker ejecuta el subconjunto crítico y su suite", () => {
  assert.deepEqual(selectPlan(["sw.js"]), {
    full: false,
    projects: ["chromium-service-worker"],
    reason: "Pruebas críticas más suites directamente afectadas."
  });
});

test("un cambio móvil ejecuta el subconjunto crítico y la suite móvil", () => {
  assert.deepEqual(selectPlan(["tests/mobile-usability.spec.js"]), {
    full: false,
    projects: ["mobile-chromium"],
    reason: "Pruebas críticas más suites directamente afectadas."
  });
});

test("cambios de Worker ejecutan el subconjunto crítico; su suite propia sigue en CI", () => {
  const plan = selectPlan(["worker/src/index.js"]);
  assert.equal(plan.full, false);
  assert.deepEqual(plan.projects, []);
});

test("documentación ejecuta solo las pruebas críticas", () => {
  const plan = selectPlan(["README.md", "docs/architecture.md"]);
  assert.equal(plan.full, false);
  assert.deepEqual(plan.projects, []);
});

test("una ruta desconocida activa la suite completa por seguridad", () => {
  assert.equal(selectPlan(["src/new-module.js"]).full, true);
});

test("sin diff disponible activa la suite completa por seguridad", () => {
  assert.equal(selectPlan([]).full, true);
});
