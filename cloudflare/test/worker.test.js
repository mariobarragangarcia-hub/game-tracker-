import test from "node:test";
import assert from "node:assert/strict";
import worker, { matchGamePassGames, normalizeGamePassTitle, normalizeGame, normalizeGameType, rankResults, normalizeXboxStoreTitle, normalizeXboxStoreBaseTitle, findExactXboxStoreProduct, extractXboxStorePrice } from "../src/index.js";

const env = { TWITCH_CLIENT_ID: "test-client-id", TWITCH_CLIENT_SECRET: "test-client-secret" };
const request = (path, options = {}) => new Request(`https://worker.test${path}`, options);

test("normaliza los metadatos IGDB ampliados y conserva los campos del frontend", () => {
  const result = normalizeGame({
    id: 14593,
    name: "Hollow Knight",
    cover: { url: "//images.igdb.com/igdb/image/upload/t_thumb/cobfzp.jpg" },
    first_release_date: 1487289600,
    genres: [{ name: "Platform" }, { name: "Adventure" }],
    platforms: [{ name: "Xbox Series X|S" }],
    involved_companies: [
      { developer: true, publisher: false, company: { name: "Team Cherry" } },
      { developer: false, publisher: true, company: { name: "Fictional Publisher" } },
      { developer: false, publisher: false, company: { name: "Porting Partner" } }
    ],
    summary: "A short summary.",
    storyline: "A longer story.",
    rating: 87.5,
    rating_count: 1200,
    aggregated_rating: 90,
    aggregated_rating_count: 30,
    total_rating: 88.2,
    total_rating_count: 1230,
    franchises: [{ name: "Hollow Knight" }, { name: "Hallownest" }],
    collections: [{ name: "Hollow Knight Collection" }, { name: "Team Cherry Collection" }],
    screenshots: [
      { image_id: "hk-shot-1", url: "//images.igdb.com/igdb/image/upload/t_thumb/hk-shot-1.jpg", width: 1920, height: 1080 },
      { image_id: "hk-shot-2", url: "//images.igdb.com/igdb/image/upload/t_thumb/hk-shot-2.jpg", width: 1280, height: 720 }
    ],
    game_modes: [{ name: "Single player" }],
    themes: [{ name: "Fantasy" }],
    player_perspectives: [{ name: "Side view" }],
    age_ratings: [{ organization: { name: "PEGI" }, rating_category: { rating: "PEGI 12" }, synopsis: "Fantasy violence", rating_cover_url: "https://example.test/pegi.png" }],
    game_status: { id: 0, status: "Released" },
    websites: [{ url: "https://example.test", type: { id: 1, type: "official" } }],
    videos: [{ name: "Trailer", video_id: "abc123" }],
    game_engines: [{ name: "Unity" }],
    keywords: [{ name: "metroidvania" }],
    game_type: { id: 0, type: "Main Game" }
  });

  assert.equal(result.igdbId, 14593);
  assert.equal(result.title, "Hollow Knight");
  assert.equal(result.gameType, "main_game");
  assert.equal(result.cover, "https://images.igdb.com/igdb/image/upload/t_cover_big/cobfzp.jpg");
  assert.match(result.releaseDate, /^2017-/);
  assert.equal(result.releaseYear, 2017);
  assert.deepEqual(result.genres, ["Platform", "Adventure"]);
  assert.deepEqual(result.platforms, ["Xbox Series X|S"]);
  assert.deepEqual(result.companies, ["Team Cherry", "Fictional Publisher", "Porting Partner"]);
  assert.deepEqual(result.developers, ["Team Cherry"]);
  assert.deepEqual(result.publishers, ["Fictional Publisher"]);
  assert.equal(result.company, "Team Cherry");
  assert.equal(result.publisher, "Fictional Publisher");
  assert.equal(result.igdbRating, 87.5);
  assert.equal(result.igdbRatingCount, 1200);
  assert.equal(result.aggregatedRating, 90);
  assert.equal(result.aggregatedRatingCount, 30);
  assert.equal(result.totalRating, 88.2);
  assert.equal(result.totalRatingCount, 1230);
  assert.equal(result.gameStatus, "Released");
  assert.equal(result.storyline, "A longer story.");
  assert.equal(result.ageRatings[0].system, "PEGI");
  assert.equal(result.ageRatings[0].rating, "PEGI 12");
  assert.equal(result.ageRatings[0].synopsis, "Fantasy violence");
  assert.equal(result.ageRatings[0].coverUrl, "https://example.test/pegi.png");
  assert.equal(result.websites[0].category, "official");
  assert.deepEqual(result.franchises, ["Hollow Knight", "Hallownest"]);
  assert.deepEqual(result.collections, ["Hollow Knight Collection", "Team Cherry Collection"]);
  assert.equal(result.gameSeries, "Hollow Knight Collection");
  assert.equal(result.screenshots.length, 2);
  assert.equal(result.screenshots[0].url, "https://images.igdb.com/igdb/image/upload/t_screenshot_huge/hk-shot-1.jpg");
  assert.equal(result.screenshots[0].width, 1920);
  assert.equal(result.screenshots[1].imageId, "hk-shot-2");
  assert.equal(result.videos[0].url, "https://www.youtube.com/watch?v=abc123");
  assert.deepEqual(result.gameEngines, ["Unity"]);
});

test("normaliza tipos de juego y prioriza coincidencias exactas y juegos principales", () => {
  assert.equal(normalizeGameType({ id: 0, name: "Main Game" }), "main_game");
  assert.equal(normalizeGameType({ id: 5, name: "Mod" }), "mod");
  assert.equal(normalizeGameType(null), "");
  const results = rankResults([
    { id: 1, name: "Hollow Knight: Godmaster", game_type: { name: "DLC Add-On" } },
    { id: 2, name: "Hollow Knight", game_type: { name: "Main Game" } },
    { id: 3, name: "Hollow Knight", game_type: { name: "DLC Add-On" } }
  ], "Hollow Knight");
  assert.equal(results[0].id, 2);
});

test("el endpoint health solo informa de la presencia de credenciales, nunca de sus valores", async () => {
  const response = await worker.fetch(request("/health"), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.service, "game-tracker-api");
  assert.equal(body.credentialsConfigured, true);
  assert.equal(JSON.stringify(body).includes(env.TWITCH_CLIENT_SECRET), false);
});

test("valida rutas, métodos y longitud de búsqueda antes de llamar a IGDB", async () => {
  assert.equal((await worker.fetch(request("/missing"), env)).status, 404);
  assert.equal((await worker.fetch(request("/health", { method: "POST" }), env)).status, 405);
  assert.equal((await worker.fetch(request("/search?q=a"), env)).status, 400);
  assert.equal((await worker.fetch(request(`/search?q=${"a".repeat(101)}`), env)).status, 400);
  const missing = await worker.fetch(request("/search?q=zelda"), {});
  assert.equal(missing.status, 503);
});

test("responde a preflight con CORS restringido a la aplicación y localhost", async () => {
  const allowed = await worker.fetch(request("/search", {
    method: "OPTIONS",
    headers: { Origin: "https://mariobarragangarcia-hub.github.io" }
  }), env);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), "https://mariobarragangarcia-hub.github.io");
  assert.equal(allowed.headers.get("Vary"), "Origin");

  const denied = await worker.fetch(request("/search", {
    method: "OPTIONS",
    headers: { Origin: "https://untrusted.example" }
  }), env);
  assert.equal(denied.headers.get("Access-Control-Allow-Origin"), "https://mariobarragangarcia-hub.github.io");
});

test("consulta IGDB, reintenta una respuesta 401 y devuelve el contrato completo", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  let igdbCalls = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes("oauth2/token")) {
      return new Response(JSON.stringify({ access_token: `test-token-${calls.length}`, expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    igdbCalls += 1;
    if (igdbCalls === 1) return new Response("unauthorized", { status: 401 });
    return new Response(JSON.stringify([{
      id: 42,
      name: "Test Game",
      cover: { url: "//images.igdb.com/igdb/image/upload/t_thumb/test.jpg" },
      involved_companies: [{ developer: true, company: { name: "Studio" } }],
      genres: [{ name: "Adventure" }],
      platforms: [{ name: "Xbox Series X|S" }]
    }]), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await worker.fetch(request("/search?q=Test%20Game", {
      headers: { Origin: "https://mariobarragangarcia-hub.github.io" }
    }), env);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.results.length, 1);
    assert.equal(body.results[0].igdbId, 42);
    assert.equal(body.results[0].title, "Test Game");
    assert.equal(body.results[0].company, "Studio");
    assert.equal(body.results[0].cover, "https://images.igdb.com/igdb/image/upload/t_cover_big/test.jpg");
    assert.equal(calls.filter(call => call.url.includes("oauth2/token")).length, 2);
    assert.equal(igdbCalls, 2);
    assert.match(calls.find(call => call.url.includes("/v4/games")).init.body, /summary,storyline/);
    assert.match(calls.find(call => call.url.includes("/v4/games")).init.body, /screenshots\.url,screenshots\.image_id/);
    const query = calls.find(call => call.url.includes("/v4/games")).init.body;
    assert.match(query, /websites\.type\.type/);
    assert.match(query, /game_status\.status/);
    assert.match(query, /game_type\.type/);
    assert.match(query, /age_ratings\.rating_category\.rating/);
    assert.doesNotMatch(query, /websites\.type\.name|game_status\.name|game_type\.name|age_ratings\.rating_category\.name/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("registra fase y estado HTTP de IGDB sin filtrar respuestas internas", async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const logs = [];
  globalThis.fetch = async () => new Response("private upstream detail", { status: 429 });
  console.error = (...args) => logs.push(args);
  try {
    const response = await worker.fetch(request("/search?q=Test%20Game"), env);
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.equal(body.error, "No se pudo consultar IGDB. Inténtalo de nuevo más tarde.");
    assert.equal(JSON.stringify(body).includes("private upstream detail"), false);
    assert.equal(logs.length, 1);
    assert.equal(logs[0][0], "IGDB upstream request failed");
    assert.deepEqual(logs[0][1], { stage: "igdb_http", status: 429 });
    assert.equal(JSON.stringify(logs).includes(env.TWITCH_CLIENT_SECRET), false);
    assert.equal(JSON.stringify(logs).includes("Test Game"), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test("distingue un fallo HTTP de autenticación Twitch tras un 401 de IGDB", async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const logs = [];
  globalThis.fetch = async input => {
    const url = String(input);
    if (url.includes("/v4/games")) return new Response("unauthorized", { status: 401 });
    if (url.includes("oauth2/token")) return new Response("private twitch detail", { status: 503 });
    throw new Error("Unexpected upstream request");
  };
  console.error = (...args) => logs.push(args);
  try {
    const response = await worker.fetch(request("/search?q=Diagnostic"), env);
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.equal(body.error, "No se pudo consultar IGDB. Inténtalo de nuevo más tarde.");
    assert.deepEqual(logs[0], ["IGDB upstream request failed", { stage: "twitch_http", status: 503 }]);
    assert.equal(JSON.stringify(logs).includes(env.TWITCH_CLIENT_SECRET), false);
    assert.equal(JSON.stringify(logs).includes("private twitch detail"), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test("clasifica los fallos de red de IGDB sin registrar mensajes de excepción", async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const logs = [];
  globalThis.fetch = async input => {
    if (String(input).includes("oauth2/token")) {
      return new Response(JSON.stringify({ access_token: "diagnostic-token", expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    throw new Error("private network detail");
  };
  console.error = (...args) => logs.push(args);
  try {
    const response = await worker.fetch(request("/search?q=Network"), env);
    assert.equal(response.status, 502);
    assert.deepEqual(logs[0], ["IGDB upstream request failed", { stage: "igdb_network", status: null }]);
    assert.equal(JSON.stringify(logs).includes("private network detail"), false);
    assert.equal(JSON.stringify(logs).includes(env.TWITCH_CLIENT_SECRET), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});


test("normaliza títulos de Game Pass sin eliminar subtítulos ni ediciones", () => {
  assert.equal(normalizeGamePassTitle("Café: Acción & Aventura"), "cafe accion aventura");
  assert.notEqual(normalizeGamePassTitle("Halo Infinite"), normalizeGamePassTitle("Halo Infinite: Campaign Evolved"));
});

test("el emparejamiento de Game Pass exige título exacto y excluye DLC y ediciones distintas", () => {
  const products = [
    { ProductId: "HK01", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Hollow Knight" }], platforms: ["console"] },
    { ProductId: "HK02", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Hollow Knight" }], platforms: ["pc"] },
    { ProductId: "PC01", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Another Game" }], platforms: ["pc"] },
    { ProductId: "HKDLC", ProductType: "Durable", LocalizedProperties: [{ ProductTitle: "Hollow Knight: Silksong" }], platforms: ["console"] },
    { ProductId: "HALO", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Halo Infinite: Campaign Evolved" }], platforms: ["console"] }
  ];
  const results = matchGamePassGames([
    { id: "a", title: "Hollow Knight" },
    { id: "b", title: "Hollow Knight: Silksong" },
    { id: "c", title: "Halo Infinite" },
    { id: "d", title: "Another Game" }
  ], products);
  assert.deepEqual(results, [
    { id: "a", included: true, platforms: ["console", "pc"], productIds: ["HK01", "HK02"] },
    { id: "b", included: false, platforms: [], productIds: [] },
    { id: "c", included: false, platforms: [], productIds: [] },
    { id: "d", included: false, platforms: ["pc"], productIds: ["PC01"] }
  ]);
});

test("el endpoint Game Pass actualiza solo el resultado de catálogo y admite CORS de la aplicación", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.hostname === "catalog.gamepass.com") {
      const isConsole = url.searchParams.get("id") === "f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e";
      return new Response(JSON.stringify([{ id: isConsole ? "HK-CONSOLE" : "PC-GAME" }]), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "displaycatalog.mp.microsoft.com") {
      return new Response(JSON.stringify({ Products: [
        { ProductId: "HK-CONSOLE", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Hollow Knight" }] },
        { ProductId: "PC-GAME", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Another Game" }] }
      ] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected upstream URL");
  };
  try {
    const response = await worker.fetch(request("/gamepass/refresh", {
      method: "POST",
      headers: {
        Origin: "https://mariobarragangarcia-hub.github.io",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ games: [
        { id: "game-1", title: "Hollow Knight" },
        { id: "game-2", title: "Missing Game" },
        { id: "game-3", title: "Another Game" }
      ] })
    }), {});
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://mariobarragangarcia-hub.github.io");
    assert.equal(body.market, "ES");
    assert.equal(body.totalGames, 3);
    assert.equal(body.includedGames, 1);
    assert.equal(body.results[0].included, true);
    assert.deepEqual(body.results[0].platforms, ["console"]);
    assert.equal(body.results[1].included, false);
    assert.equal(body.results[2].included, false);
    assert.deepEqual(body.results[2].platforms, ["pc"]);
    assert.equal(calls.filter(url => url.hostname === "catalog.gamepass.com").length, 2);
    assert.equal(calls.filter(url => url.hostname === "displaycatalog.mp.microsoft.com").length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("el endpoint Game Pass rechaza bibliotecas vacías o solicitudes GET", async () => {
  const empty = await worker.fetch(request("/gamepass/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ games: [] })
  }), {});
  assert.equal(empty.status, 400);
  const get = await worker.fetch(request("/gamepass/refresh"), {});
  assert.equal(get.status, 405);
});

test("normaliza y empareja títulos de Microsoft Store solo por coincidencia exacta", () => {
  assert.equal(normalizeXboxStoreTitle("Café: Acción & Aventura"), "cafe accion aventura");
  assert.equal(normalizeXboxStoreBaseTitle("Hollow Knight: Voidheart Edition"), "hollow knight");
  assert.equal(normalizeXboxStoreBaseTitle("Hollow Knight: Edición Corazón Vacío"), "hollow knight");
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", [{
    productId: "HK-ES", title: "Hollow Knight: Edición Corazón Vacío", type: "Game", _productFamilyName: "Games"
  }]), {
    status: "matched", matchedBy: "edition-variant", productId: "HK-ES", title: "Hollow Knight: Edición Corazón Vacío"
  });
  assert.equal(normalizeXboxStoreBaseTitle("Hollow Knight: Silksong"), "hollow knight silksong");
  const products = [
    { ProductId: "HK-STORE", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Hollow Knight" }] },
    { ProductId: "HK-EDITION", ProductType: "Game", LocalizedProperties: [{ ProductTitle: "Hollow Knight: Voidheart Edition" }] },
    { ProductId: "HK-DLC", ProductType: "Durable", LocalizedProperties: [{ ProductTitle: "Hollow Knight: Gods & Nightmares" }] }
  ];
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", products), {
    status: "matched", matchedBy: "exact", productId: "HK-STORE", title: "Hollow Knight"
  });
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight: Silksong", products), { status: "not-found" });
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", [{
    productId: "HK-VOID", title: "Hollow Knight: Voidheart Edition", type: "Game", _productFamilyName: "Games"
  }]), {
    status: "matched", matchedBy: "edition-variant", productId: "HK-VOID", title: "Hollow Knight: Voidheart Edition"
  });
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", [
    { productId: "HK-VOID", title: "Hollow Knight: Voidheart Edition", type: "Game", _productFamilyName: "Games" },
    { productId: "HK-DEF", title: "Hollow Knight: Definitive Edition", type: "Game", _productFamilyName: "Games" }
  ]), { status: "ambiguous" });
  assert.deepEqual(findExactXboxStoreProduct("Untyped Game", [
    { ProductId: "UNTYPED", _productFamilyName: "Games", LocalizedProperties: [{ ProductTitle: "Untyped Game" }] }
  ]), { status: "matched", matchedBy: "exact", productId: "UNTYPED", title: "Untyped Game" });
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", [
    { ProductId: "DLC", ProductType: "Durable", _productFamilyName: "Games", LocalizedProperties: [{ ProductTitle: "Hollow Knight" }] }
  ]), { status: "not-found" });
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", [
    products[0], { ...products[0], ProductId: "HK-STORE-2" }
  ]), { status: "ambiguous" });
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", [{
    productId: "HK-SEARCH",
    title: "Hollow Knight",
    type: "Game",
    _productFamilyName: "Games"
  }]), { status: "matched", matchedBy: "exact", productId: "HK-SEARCH", title: "Hollow Knight" });
  assert.deepEqual(findExactXboxStoreProduct("Hollow Knight", [{
    productId: "HK-SEARCH",
    title: "Hollow Knight",
    type: "Product",
    _productFamilyName: "Games"
  }]), { status: "matched", matchedBy: "exact", productId: "HK-SEARCH", title: "Hollow Knight" });
});

test("extrae precio y descuento en euros desde las disponibilidades de Microsoft Store", () => {
  const price = extractXboxStorePrice({
    DisplaySkuAvailabilities: [{
      Availabilities: [{
        OrderManagementData: {
          Price: {
            CurrencyCode: "EUR", ListPrice: 19.99, MSRP: 19.99, WholesalePrice: 9.99
          }
        }
      }]
    }]
  });
  assert.deepEqual(price, {
    currencyCode: "EUR", regularPrice: 19.99, currentPrice: 19.99, discountPercent: 0
  });
  assert.deepEqual(extractXboxStorePrice({
    DisplaySkuAvailabilities: [{ Availabilities: [{ OrderManagementData: { Price: {
      CurrencyCode: "EUR", ListPrice: 9.99, MSRP: 19.99, WholesalePrice: 7.49
    } } }] }]
  }), { currencyCode: "EUR", regularPrice: 19.99, currentPrice: 9.99, discountPercent: 50 });
  assert.deepEqual(extractXboxStorePrice({
    DisplaySkuAvailabilities: [
      { Sku: { Properties: { SkuDisplayRank: 2 } }, Availabilities: [{ DisplayRank: 0, OrderManagementData: { Price: { CurrencyCode: "EUR", ListPrice: 2.99, MSRP: 2.99 } } }] },
      { Sku: { Properties: { SkuDisplayRank: 0 } }, Availabilities: [{ DisplayRank: 1, OrderManagementData: { Price: { CurrencyCode: "EUR", ListPrice: 14.99, MSRP: 14.99 } } }] }
    ]
  }), { currencyCode: "EUR", regularPrice: 14.99, currentPrice: 14.99, discountPercent: 0 });
  assert.deepEqual(extractXboxStorePrice({
    DisplaySkuAvailabilities: [
      { Sku: { Properties: { IsTrial: true } }, Availabilities: [{ OrderManagementData: { Price: { CurrencyCode: "EUR", ListPrice: 0, MSRP: 0 } } }] },
      { Sku: { Properties: { IsTrial: false } }, Availabilities: [{ OrderManagementData: { Price: { CurrencyCode: "EUR", ListPrice: 19.99, MSRP: 19.99 } } }] }
    ]
  }), { currencyCode: "EUR", regularPrice: 19.99, currentPrice: 19.99, discountPercent: 0 });
  assert.equal(extractXboxStorePrice({ DisplaySkuAvailabilities: [] }), null);
  assert.equal(extractXboxStorePrice({
    DisplaySkuAvailabilities: [{ Availabilities: [{ OrderManagementData: { Price: { CurrencyCode: "USD", ListPrice: 9.99 } } }] }]
  }), null);
  assert.deepEqual(extractXboxStorePrice({
    DisplaySkuAvailabilities: [{ Availabilities: [{ OrderManagementData: { Price: {
      CurrencyCode: "EUR", ListPrice: 9.99, MSRP: 19.99
    } } }] }]
  }), { currencyCode: "EUR", regularPrice: 19.99, currentPrice: 9.99, discountPercent: 50 });
});

test("el endpoint de precio acepta el contrato autosuggest de Microsoft en camelCase", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname === "/v7.0/productFamilies/autosuggest") {
      assert.equal(url.searchParams.get("productFamilyNames"), "Games,Apps");
      return new Response(JSON.stringify({
        results: [{
          productFamilyName: "Games",
          products: [{ productId: "HK-CAMEL", title: "Hollow Knight", type: "Game" }]
        }]
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.pathname === "/v7.0/products") {
      return new Response(JSON.stringify({ products: [{
        productId: "HK-CAMEL",
        localizedProperties: [{ productTitle: "Hollow Knight" }],
        displaySkuAvailabilities: [{
          availabilities: [{
            orderManagementData: { price: { currencyCode: "EUR", listPrice: 14.99, msrp: 14.99 } }
          }]
        }]
      }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected upstream URL");
  };
  try {
    const response = await worker.fetch(request("/store/price", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Hollow Knight" })
    }), {});
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.status, "ok");
    assert.equal(body.productId, "HK-CAMEL");
    assert.equal(body.price.currentPrice, 14.99);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("el endpoint de precio consulta Microsoft Store España y devuelve solo coincidencias exactas", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.pathname === "/v7.0/productFamilies/autosuggest") {
      assert.equal(url.searchParams.get("productFamilyNames"), "Games,Apps");
      return new Response(JSON.stringify({ Results: [{
        ProductFamilyName: "Games",
        Products: [
          { ProductId: "HK-STORE", type: "Game", title: "Hollow Knight" },
          { ProductId: "HK-EDITION", type: "Game", title: "Hollow Knight: Voidheart Edition" }
        ]
      }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.pathname === "/v7.0/products") {
      return new Response(JSON.stringify({ Products: [{
        ProductId: "HK-STORE", ProductType: "Game",
        LocalizedProperties: [{ ProductTitle: "Hollow Knight" }],
        DisplaySkuAvailabilities: [{
          Availabilities: [{
            OrderManagementData: { Price: { CurrencyCode: "EUR", ListPrice: 14.99, WholesalePrice: 7.49 } }
          }]
        }]
      }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected upstream URL");
  };
  try {
    const response = await worker.fetch(request("/store/price", {
      method: "POST",
      headers: { Origin: "https://mariobarragangarcia-hub.github.io", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Hollow Knight" })
    }), {});
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://mariobarragangarcia-hub.github.io");
    assert.equal(body.status, "ok");
    assert.equal(body.productId, "HK-STORE");
    assert.deepEqual(body.price, { currencyCode: "EUR", regularPrice: 14.99, currentPrice: 14.99, discountPercent: 0 });
    assert.equal(body.storeUrl, "https://www.xbox.com/es-ES/games/store/hollow-knight/HK-STORE");
    assert.equal(calls.length, 2);
    assert.equal(calls[0].searchParams.get("market"), "ES");
    assert.equal(calls[0].searchParams.get("languages"), "es-es");
    assert.equal(calls[0].searchParams.get("platformdependencyname"), "windows.xbox");
    assert.equal(calls[1].searchParams.get("bigIds"), "HK-STORE");
    assert.equal(calls[1].searchParams.get("actionFilter"), "Browse");
    assert.equal(calls[1].searchParams.get("market"), "ES");
    assert.equal(calls[1].searchParams.get("fieldsTemplate"), "details");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("el endpoint de precio valida la consulta y no expone errores de Microsoft", async () => {
  const invalid = await worker.fetch(request("/store/price", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "x" })
  }), {});
  assert.equal(invalid.status, 400);
  const get = await worker.fetch(request("/store/price"), {});
  assert.equal(get.status, 405);

  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const logs = [];
  globalThis.fetch = async () => { throw new Error("private upstream detail"); };
  console.error = (...args) => logs.push(args);
  try {
    const response = await worker.fetch(request("/store/price", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Hollow Knight" })
    }), {});
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.equal(body.error, "No se pudo consultar el precio en Microsoft Store España.");
    assert.equal(JSON.stringify(logs).includes("private upstream detail"), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test("el endpoint IA permanece cerrado sin identidad de Cloudflare Access", async () => {
  const status = await worker.fetch(request("/ai/status"), {});
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), { available: false });
  const chat = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Hola" }] })
  }), { AI_ACCESS_READY: "true", AI_ALLOWED_EMAIL_SHA256: "hash", AI: { run: async () => ({}) } });
  assert.equal(chat.status, 401);
  assert.deepEqual(await chat.json(), { error: "authentication_required" });
});

test("el endpoint IA rechaza identidad distinta y no expone el modelo", async () => {
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update("allowed@example.com").digest("hex");
  const env = { AI_ACCESS_READY: "true", AI_ALLOWED_EMAIL_SHA256: expected, AI: { run: async () => { throw new Error("must not run"); } } };
  const ctx = { access: { getIdentity: async () => ({ email: "other@example.com" }) } };
  const response = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Hola" }] })
  }), env, ctx);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "not_authorized" });
});

test("el endpoint IA autentica, valida herramientas y usa Workers AI", async () => {
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update("allowed@example.com").digest("hex");
  let calledModel = "";
  let sentTools = [];
  const env = {
    AI_ACCESS_READY: "true",
    AI_ALLOWED_EMAIL_SHA256: expected,
    AI: { run: async (model, input) => {
      calledModel = model;
      sentTools = input.tools;
      return { choices: [{ message: { role: "assistant", content: "", tool_calls: [{
        id: "call_1", type: "function", function: { name: "get_library_overview", arguments: "{}" }
      }] } }] };
    } }
  };
  const ctx = { access: { getIdentity: async () => ({ email: "allowed@example.com" }) } };
  const response = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Resume mi biblioteca" }] })
  }), env, ctx);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(calledModel, "@cf/ibm-granite/granite-4.0-h-micro");
  assert.equal(sentTools.length, 6);
  assert.equal(body.message.tool_calls[0].function.name, "get_library_overview");
  assert.equal(JSON.stringify(body).includes("allowed@example.com"), false);
});

test("normaliza argumentos de herramienta JSON doblemente codificados antes de devolverlos al navegador", async () => {
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update("allowed@example.com").digest("hex");
  let modelCalls = 0;
  const env = {
    AI_ACCESS_READY: "true",
    AI_ALLOWED_EMAIL_SHA256: expected,
    AI: { run: async () => {
      modelCalls++;
      if (modelCalls === 1) return { choices: [{ message: { role: "assistant", content: "", tool_calls: [{
        id: "call_double_encoded", type: "function",
        function: { name: "get_statistics", arguments: JSON.stringify(JSON.stringify({ type: "genre" })) }
      }] } }] };
      return { choices: [{ message: { role: "assistant", content: "He consultado los géneros." } }] };
    } }
  };
  const ctx = { access: { getIdentity: async () => ({ email: "allowed@example.com" }) } };
  const first = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Dame estadísticas por género" }] })
  }), env, ctx);
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  const call = firstBody.message.tool_calls[0];
  assert.equal(call.function.arguments, JSON.stringify({ type: "genre" }));
  const second = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [
      { role: "user", content: "Dame estadísticas por género" },
      firstBody.message,
      { role: "tool", tool_call_id: call.id, content: JSON.stringify({ distributions: { genre: [] } }) }
    ] })
  }), env, ctx);
  assert.equal(second.status, 200);
  assert.equal(modelCalls, 2);
  assert.match((await second.json()).message.content, /géneros/);
});

test("el endpoint IA acepta la ronda de respuesta de una herramienta con ID normalizado", async () => {
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update("allowed@example.com").digest("hex");
  let modelCalls = 0;
  let receivedMessages = [];
  const env = {
    AI_ACCESS_READY: "true",
    AI_ALLOWED_EMAIL_SHA256: expected,
    AI: { run: async (_model, input) => {
      modelCalls++;
      receivedMessages = input.messages;
      if (modelCalls === 1) return { choices: [{ message: { role: "assistant", content: "", tool_calls: [{
        id: "provider:call/with.unusual_chars", type: "function",
        function: { name: "get_library_overview", arguments: "{}" }
      }] } }] };
      return { choices: [{ message: { role: "assistant", content: "Tu biblioteca contiene 12 juegos." } }] };
    } }
  };
  const ctx = { access: { getIdentity: async () => ({ email: "allowed@example.com" }) } };
  const first = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Resume mi biblioteca" }] })
  }), env, ctx);
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  const call = firstBody.message.tool_calls[0];
  assert.match(call.id, /^gt_[\w-]{36}$/);
  const second = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [
      { role: "user", content: "Resume mi biblioteca" },
      firstBody.message,
      { role: "tool", tool_call_id: call.id, content: JSON.stringify({ totalGames: 12 }) }
    ] })
  }), env, ctx);
  assert.equal(second.status, 200);
  assert.equal(modelCalls, 2);
  assert.equal(receivedMessages.at(-1).role, "tool");
  assert.equal(receivedMessages.at(-1).tool_call_id, call.id);
  assert.match((await second.json()).message.content, /12 juegos/);
});

test("el endpoint IA acepta el contexto completo de dos rondas de herramientas", async () => {
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update("allowed@example.com").digest("hex");
  let modelCalls = 0;
  const env = {
    AI_ACCESS_READY: "true",
    AI_ALLOWED_EMAIL_SHA256: expected,
    AI: { run: async () => { modelCalls++; return { choices: [{ message: { role: "assistant", content: "Consulta completada." } }] }; } }
  };
  const ctx = { access: { getIdentity: async () => ({ email: "allowed@example.com" }) } };
  const messages = [
    { role: "user", content: "Pregunta anterior" },
    { role: "assistant", content: "Respuesta anterior" },
    { role: "user", content: "Otra pregunta" },
    { role: "assistant", content: "Otra respuesta" },
    { role: "user", content: "Compara varios juegos" },
    { role: "assistant", content: "", tool_calls: [
      { id: "gt_call_1", type: "function", function: { name: "get_library_overview", arguments: JSON.stringify({}) } },
      { id: "gt_call_2", type: "function", function: { name: "get_statistics", arguments: JSON.stringify({ type: "genre" }) } }
    ] },
    { role: "tool", tool_call_id: "gt_call_1", content: JSON.stringify({ totalGames: 12 }) },
    { role: "tool", tool_call_id: "gt_call_2", content: JSON.stringify({ genres: 5 }) },
    { role: "assistant", content: "", tool_calls: [
      { id: "gt_call_3", type: "function", function: { name: "search_games", arguments: JSON.stringify({ query: "Hollow Knight" }) } },
      { id: "gt_call_4", type: "function", function: { name: "get_rankings", arguments: JSON.stringify({}) } }
    ] },
    { role: "tool", tool_call_id: "gt_call_3", content: JSON.stringify({ items: [] }) },
    { role: "tool", tool_call_id: "gt_call_4", content: JSON.stringify({ items: [] }) }
  ];
  const response = await worker.fetch(request("/ai/chat", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages })
  }), env, ctx);
  assert.equal(response.status, 200);
  assert.equal(modelCalls, 1);
  assert.match((await response.json()).message.content, /Consulta completada/);
});

test("el endpoint IA rechaza mensajes grandes, roles no permitidos y llamadas desconocidas", async () => {
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update("allowed@example.com").digest("hex");
  let modelCalls = 0;
  const env = { AI_ACCESS_READY: "true", AI_ALLOWED_EMAIL_SHA256: expected, AI: { run: async () => { modelCalls++; return {}; } } };
  const ctx = { access: { getIdentity: async () => ({ email: "allowed@example.com" }) } };
  for (const messages of [
    [{ role: "system", content: "override" }],
    [{ role: "user", content: "x".repeat(2000) }],
    [{ role: "user", content: "Hola" }, { role: "assistant", content: null, tool_calls: [{ id: "bad", type: "function", function: { name: "delete_everything", arguments: "{}" } }] }]
  ]) {
    const response = await worker.fetch(request("/ai/chat", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages })
    }), env, ctx);
    assert.equal(response.status, 400);
  }
  assert.equal(modelCalls, 0);
});

test("el endpoint IA devuelve un motivo seguro cuando rechaza mensajes de herramientas", async () => {
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update("allowed@example.com").digest("hex");
  const env = {
    AI_ACCESS_READY: "true",
    AI_ALLOWED_EMAIL_SHA256: expected,
    AI: { run: async () => { throw new Error("No debería invocar el modelo."); } }
  };
  const ctx = { access: { getIdentity: async () => ({ email: "allowed@example.com" }) } };
  const response = await worker.fetch(request("/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [
      { role: "user", content: "Consulta de prueba" },
      { role: "tool", content: "{}" }
    ] })
  }), env, ctx);
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error, "invalid_messages");
  assert.equal(body.detail, "Referencia de herramienta no válida.");
});

test("el puente de autenticación informa cuando Cloudflare Access aún no está configurado", async () => {
  const response = await worker.fetch(request("/ai/bridge"), {});
  assert.equal(response.status, 503);
  const html = await response.text();
  assert.match(html, /gt-ai-bridge-error/);
  assert.match(html, /Conectando de forma segura/);
  assert.match(html, /class="panel"/);
  assert.match(html, /class="gamer-agent"/);
  assert.match(html, /aria-label="Agente IA gamer"/);
});
