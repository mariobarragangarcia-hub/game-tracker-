import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const APP_ORIGIN = "https://mariobarragangarcia-hub.github.io";
const env = { TWITCH_CLIENT_ID: "test-client-id", TWITCH_CLIENT_SECRET: "test-client-secret" };

test("health responde sin exponer configuración sensible y mantiene CORS permitido", async () => {
  const response = await worker.fetch(new Request("https://worker.example/health", {
    headers: { Origin: APP_ORIGIN }
  }), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), APP_ORIGIN);
  assert.deepEqual(await response.json(), { ok: true, service: "game-tracker-api" });
});

test("rechaza métodos, rutas y búsquedas inválidas antes de llamar a Twitch", async () => {
  const post = await worker.fetch(new Request("https://worker.example/search?q=zelda", { method: "POST" }), env);
  assert.equal(post.status, 405);

  const missingRoute = await worker.fetch(new Request("https://worker.example/unknown"), env);
  assert.equal(missingRoute.status, 404);

  const shortQuery = await worker.fetch(new Request("https://worker.example/search?q=x"), env);
  assert.equal(shortQuery.status, 400);

  const longQuery = await worker.fetch(new Request("https://worker.example/search?q=" + "a".repeat(101)), env);
  assert.equal(longQuery.status, 400);
});

test("informa de credenciales ausentes sin intentar autenticarse", async () => {
  const response = await worker.fetch(new Request("https://worker.example/search?q=zelda"), {});
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /credenciales/i);
});

test("busca, renueva un token caducado y devuelve metadatos IGDB compatibles", async t => {
  const originalFetch = globalThis.fetch;
  let tokenRequests = 0;
  let gameRequests = 0;
  let queryBody = "";

  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url === "https://id.twitch.tv/oauth2/token") {
      tokenRequests += 1;
      return new Response(JSON.stringify({ access_token: "test-token-" + tokenRequests, expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    assert.equal(url, "https://api.igdb.com/v4/games");
    gameRequests += 1;
    queryBody = String(init.body || "");
    assert.equal(new Headers(init.headers).get("Client-ID"), env.TWITCH_CLIENT_ID);
    if (gameRequests === 1) {
      assert.equal(new Headers(init.headers).get("Authorization"), "Bearer test-token-1");
      return new Response("", { status: 401 });
    }
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer test-token-2");
    return new Response(JSON.stringify([{
      id: 1,
      name: "Hollow Knight",
      cover: { url: "//images.igdb.com/igdb/image/upload/t_thumb/cover.jpg" },
      first_release_date: 1487289600,
      genres: [{ name: "Adventure" }],
      platforms: [{ name: "Xbox Series X|S" }],
      involved_companies: [
        { developer: true, company: { name: "Team Cherry" } },
        { publisher: true, company: { name: "Fictional Publisher" } }
      ],
      summary: "A short summary.",
      storyline: "A longer story.",
      rating: 87.5,
      rating_count: 1200,
      aggregated_rating: 90,
      aggregated_rating_count: 30,
      total_rating: 88.2,
      total_rating_count: 1230,
      franchises: [{ name: "Hollow Knight" }],
      collections: [{ name: "Hollow Knight Collection" }],
      game_modes: [{ name: "Single player" }],
      themes: [{ name: "Fantasy" }],
      player_perspectives: [{ name: "Side view" }],
      age_ratings: [{
        organization: { name: "PEGI" },
        rating_category: { name: "PEGI 12" },
        synopsis: "Fantasy violence"
      }],
      websites: [{ name: "Official site", url: "https://example.test", type: { name: "Official" } }],
      videos: [{ name: "Trailer", video_id: "abc123" }],
      game_engines: [{ name: "Unity" }],
      keywords: [{ name: "metroidvania" }],
      game_type: { name: "Main Game" },
      game_status: { name: "Released" }
    }]), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const response = await worker.fetch(new Request(
    'https://worker.example/search?q=' + encodeURIComponent('Hollow "Knight"'),
    { headers: { Origin: "https://untrusted.example" } }
  ), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), APP_ORIGIN);
  assert.equal(tokenRequests, 2);
  assert.equal(gameRequests, 2);
  assert.match(queryBody, /summary,storyline,rating/);
  assert.match(queryBody, /age_ratings\.organization\.name/);
  assert.match(queryBody, /search "Hollow \\"Knight\\""/);

  const payload = await response.json();
  assert.equal(payload.results.length, 1);
  const game = payload.results[0];
  assert.equal(game.igdbId, 1);
  assert.equal(game.title, "Hollow Knight");
  assert.equal(game.cover, "https://images.igdb.com/igdb/image/upload/t_cover_big/cover.jpg");
  assert.equal(game.releaseYear, 2017);
  assert.equal(game.releaseDate, "2017-02-16");
  assert.deepEqual(game.developers, ["Team Cherry"]);
  assert.deepEqual(game.publishers, ["Fictional Publisher"]);
  assert.deepEqual(game.companies, ["Team Cherry", "Fictional Publisher"]);
  assert.equal(game.company, "Team Cherry");
  assert.equal(game.publisher, "Fictional Publisher");
  assert.equal(game.igdbRating, 87.5);
  assert.equal(game.aggregatedRating, 90);
  assert.equal(game.totalRating, 88.2);
  assert.equal(game.franchise, "Hollow Knight");
  assert.equal(game.gameSeries, "Hollow Knight Collection");
  assert.equal(game.gameType, "main_game");
  assert.equal(game.gameStatus, "Released");
  assert.equal(game.ageRatings[0].rating, "PEGI 12");
  assert.equal(game.websites[0].category, "Official");
  assert.equal(game.videos[0].url, "https://www.youtube.com/watch?v=abc123");
  assert.deepEqual(game.gameEngines, ["Unity"]);
  assert.deepEqual(game.keywords, ["metroidvania"]);
});
