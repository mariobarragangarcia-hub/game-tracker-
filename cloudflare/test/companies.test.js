import test from "node:test";
import assert from "node:assert/strict";
import { normalizeInvolvedCompanies } from "../src/index.js";

test("separa desarrolladoras y distribuidoras según los roles de IGDB", () => {
  const result = normalizeInvolvedCompanies([
    { developer: true, publisher: false, company: { name: "Team Cherry" } },
    { developer: false, publisher: true, company: { name: "Fangamer" } }
  ]);
  assert.deepEqual(result, {
    companies: ["Team Cherry", "Fangamer"],
    developers: ["Team Cherry"],
    publishers: ["Fangamer"],
    company: "Team Cherry",
    publisher: "Fangamer"
  });
});

test("elimina nombres repetidos y omite relaciones sin nombre de compañía", () => {
  const result = normalizeInvolvedCompanies([
    { developer: true, company: { name: "Studio A" } },
    { developer: true, company: { name: "Studio A" } },
    { publisher: true, company: { name: "Publisher B" } },
    { publisher: true, company: {} }, null
  ]);
  assert.deepEqual(result.companies, ["Studio A", "Publisher B"]);
  assert.deepEqual(result.developers, ["Studio A"]);
  assert.deepEqual(result.publishers, ["Publisher B"]);
});

test("una misma compañía puede desempeñar ambos roles", () => {
  const result = normalizeInvolvedCompanies([{ developer: true, publisher: true, company: { name: "Indie Studio" } }]);
  assert.deepEqual(result.developers, ["Indie Studio"]);
  assert.deepEqual(result.publishers, ["Indie Studio"]);
});

test("acepta ausencia de relaciones sin lanzar errores", () => {
  assert.deepEqual(normalizeInvolvedCompanies(null), {
    companies: [], developers: [], publishers: [], company: "", publisher: ""
  });
});
