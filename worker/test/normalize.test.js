import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGame, normalizeGameType, rankResults } from "../src/index.js";

test("normaliza metadatos IGDB, fechas, valoraciones y relaciones", () => {
  const result = normalizeGame({
    id: 14593,
    name: "Hollow Knight",
    cover: { url: "//images.igdb.com/igdb/image/upload/t_thumb/cobfzp.jpg" },
    first_release_date: 1487289600,
    genres: [{ name: "Platform" }, { name: "Adventure" }],
    platforms: [{ name: "Xbox Series X|S" }],
    involved_companies: [
      { developer: true, publisher: false, company: { name: "Team Cherry" } },
      { developer: false, publisher: true, company: { name: "Fictional Publisher" } }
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
    age_ratings: [{ organization: { name: "PEGI" }, rating_category: { name: "PEGI 12" }, synopsis: "Fantasy violence", rating_cover_url: "https://example.test/pegi.png" }],
    game_status: { id: 0, name: "Released" },
    websites: [{ url: "https://example.test", type: { id: 1, name: "Official" } }],
    videos: [{ name: "Trailer", video_id: "abc123" }],
    game_engines: [{ name: "Unity" }],
    keywords: [{ name: "metroidvania" }],
    game_type: { id: 0, name: "Main Game" }
  });

  assert.equal(result.igdbId, 14593);
  assert.equal(result.gameType, "main_game");
  assert.equal(result.cover, "https://images.igdb.com/igdb/image/upload/t_cover_big/cobfzp.jpg");
  assert.match(result.releaseDate, /^2017-/);
  assert.deepEqual(result.genres, ["Platform", "Adventure"]);
  assert.deepEqual(result.developers, ["Team Cherry"]);
  assert.deepEqual(result.publishers, ["Fictional Publisher"]);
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
  assert.equal(result.websites[0].category, "Official");
  assert.equal(result.gameSeries, "Hollow Knight Collection");
  assert.equal(result.videos[0].url, "https://www.youtube.com/watch?v=abc123");
  assert.deepEqual(result.gameEngines, ["Unity"]);
});

test("normaliza el tipo de juego como relación de IGDB", () => {
  assert.equal(normalizeGameType({ id: 0, name: "Main Game" }), "main_game");
  assert.equal(normalizeGameType({ id: 5, name: "Mod" }), "mod");
  assert.equal(normalizeGameType(null), "");
});

test("prioriza coincidencia exacta y juego principal en resultados", () => {
  const results = rankResults([
    { id: 1, name: "Hollow Knight: Godmaster", game_type: { name: "DLC Add-On" } },
    { id: 2, name: "Hollow Knight", game_type: { name: "Main Game" } },
    { id: 3, name: "Hollow Knight", game_type: { name: "DLC Add-On" } }
  ], "Hollow Knight");
  assert.equal(results[0].id, 2);
});


test("separa todas las compañías de sus roles de desarrolladora y distribuidora", () => {
  const result = normalizeGame({
    id: 42,
    name: "Juego con varias compañías",
    involved_companies: [
      { developer: false, publisher: true, company: { name: "Editorial Uno" } },
      { developer: true, publisher: false, company: { name: "Estudio Dos" } },
      { developer: false, publisher: false, company: { name: "Socio de portabilidad" } },
      { developer: true, publisher: true, company: { name: "Estudio Dos" } }
    ]
  });

  assert.deepEqual(result.companies, ["Editorial Uno", "Estudio Dos", "Socio de portabilidad"]);
  assert.deepEqual(result.developers, ["Estudio Dos"]);
  assert.deepEqual(result.publishers, ["Editorial Uno", "Estudio Dos"]);
  assert.equal(result.company, "Estudio Dos");
  assert.equal(result.publisher, "Editorial Uno");
});

test("tolera relaciones opcionales ausentes", () => {
  const result = normalizeGame({ id: 9, name: "Minimal Game" });
  assert.equal(result.title, "Minimal Game");
  assert.equal(result.igdbRating, null);
  assert.deepEqual(result.platforms, []);
  assert.deepEqual(result.websites, []);
});
