import test from "node:test";
import assert from "node:assert/strict";

const MARKET = "ES";
const LANGUAGE = "es-es";
const SIGL_IDS = {
  console: "f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e",
  pc: "fdd9e2a7-0fee-49f6-ad69-4354098401ff"
};

async function fetchWithRetry(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (response.status >= 500 && attempt < 3) continue;
      return response;
    } catch (error) {
      lastError = error;
      if (attempt === 3) throw lastError;
    }
  }
  throw lastError || new Error("No response from Microsoft catalog.");
}

test("Microsoft public Game Pass catalog exposes Spain console and PC lists", async () => {
  const groups = await Promise.all(Object.entries(SIGL_IDS).map(async ([platform, id]) => {
    const url = new URL("https://catalog.gamepass.com/sigls/v2");
    url.searchParams.set("id", id);
    url.searchParams.set("market", MARKET);
    url.searchParams.set("language", LANGUAGE);
    const response = await fetchWithRetry(url);
    assert.equal(response.status, 200, platform + " Game Pass list returned HTTP " + response.status);
    const data = await response.json();
    assert.ok(Array.isArray(data), platform + " Game Pass response is not an array");
    const ids = data.filter(item => typeof item?.id === "string" && item.id.trim()).map(item => item.id);
    assert.ok(ids.length > 0, platform + " Game Pass list is empty for Spain");
    return { platform, ids };
  }));

  const consoleIds = groups.find(group => group.platform === "console").ids;
  const url = new URL("https://displaycatalog.mp.microsoft.com/v7.0/products");
  url.searchParams.set("bigIds", consoleIds.slice(0, 5).join(","));
  url.searchParams.set("market", MARKET);
  url.searchParams.set("languages", LANGUAGE);
  const response = await fetchWithRetry(url);
  assert.equal(response.status, 200, "Microsoft Display Catalog returned HTTP " + response.status);
  const data = await response.json();
  assert.ok(Array.isArray(data?.Products), "Display Catalog response has no Products array");
  assert.ok(data.Products.length > 0, "Display Catalog returned no products for Spain");
  assert.ok(data.Products.some(product =>
    typeof product?.ProductId === "string" &&
    (product?.ProductType === "Game" || product?.ProductType === "Application") &&
    typeof product?.LocalizedProperties?.[0]?.ProductTitle === "string"
  ), "Display Catalog products do not contain the expected product title fields");
});
