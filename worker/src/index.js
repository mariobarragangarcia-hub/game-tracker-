const IGDB_URL = "https://api.igdb.com/v4/games";
const TWITCH_TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400"
};

let cachedToken = null;
let cachedTokenExpiresAt = 0;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function relationNames(value) {
  return asArray(value).map(item => typeof item === "string" ? item : item?.name).filter(Boolean);
}

function coverUrl(cover) {
  if (!cover?.url) return "";
  const url = cover.url.startsWith("//") ? `https:${cover.url}` : cover.url;
  return url.replace(/t_thumb\//, "t_cover_big/");
}

function dateString(timestamp) {
  if (!Number.isFinite(timestamp)) return "";
  return new Date(timestamp * 1000).toISOString().slice(0, 10);
}

function normalizeAgeRatings(ageRatings) {
  return asArray(ageRatings).map(item => ({
    system: item?.organization?.name || String(item?.organization ?? ""),
    rating: item?.rating_category?.name || item?.rating_category || null
  })).filter(item => item.system || item.rating !== null);
}

function normalizeGame(game) {
  const companies = asArray(game.involved_companies);
  const developers = companies.filter(item => item.developer).map(item => item.company?.name).filter(Boolean);
  const publishers = companies.filter(item => item.publisher).map(item => item.company?.name).filter(Boolean);
  const websites = asArray(game.websites).filter(item => item?.url).map(item => ({
    name: item.name || item.url,
    url: item.url,
    category: item.type ?? item.category ?? null
  }));
  const videos = asArray(game.videos).filter(item => item?.video_id).map(item => ({
    name: item.name || "Vídeo",
    videoId: item.video_id,
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(item.video_id)}`
  }));

  return {
    igdbId: game.id,
    title: game.name || "",
    cover: coverUrl(game.cover),
    releaseDate: dateString(game.first_release_date),
    releaseYear: Number.isFinite(game.first_release_date)
      ? new Date(game.first_release_date * 1000).getUTCFullYear()
      : null,
    genres: relationNames(game.genres),
    platforms: relationNames(game.platforms),
    developers,
    publishers,
    company: developers[0] || "",
    publisher: publishers[0] || "",
    summary: game.summary || "",
    storyline: game.storyline || "",
    igdbRating: Number.isFinite(game.rating) ? game.rating : null,
    igdbRatingCount: Number.isFinite(game.rating_count) ? game.rating_count : null,
    aggregatedRating: Number.isFinite(game.aggregated_rating) ? game.aggregated_rating : null,
    aggregatedRatingCount: Number.isFinite(game.aggregated_rating_count) ? game.aggregated_rating_count : null,
    franchises: relationNames(game.franchises),
    franchise: relationNames(game.franchises)[0] || "",
    gameSeries: relationNames(game.collections)[0] || game.collection?.name || "",
    gameModes: relationNames(game.game_modes),
    themes: relationNames(game.themes),
    playerPerspectives: relationNames(game.player_perspectives),
    ageRatings: normalizeAgeRatings(game.age_ratings),
    websites,
    videos,
    gameEngines: relationNames(game.game_engines),
    keywords: relationNames(game.keywords),
    gameType: ({ 0: "main_game", 1: "dlc_addon", 2: "expansion", 3: "bundle", 4: "standalone_expansion", 5: "mod", 6: "episode", 7: "season", 8: "remake", 9: "remaster", 10: "expanded_game", 11: "port", 12: "fork", 13: "pack", 14: "update", 15: "game_accessory" })[game.game_type] || ""
  };
}

function rankResults(results, query) {
  const wanted = query.trim().toLocaleLowerCase();
  const score = game => {
    const title = (game.name || "").toLocaleLowerCase();
    let value = 0;
    if (title === wanted) value += 1000;
    else if (title.startsWith(wanted)) value += 500;
    else if (title.includes(wanted)) value += 200;
    if (game.game_type === 0) value += 50;
    if (game.cover?.url) value += 10;
    if (game.first_release_date) value += 5;
    return value;
  };
  return [...results].sort((a, b) => score(b) - score(a));
}

async function getAccessToken(env) {
  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiresAt - 60_000) return cachedToken;
  const url = new URL(TWITCH_TOKEN_URL);
  url.searchParams.set("client_id", env.TWITCH_CLIENT_ID);
  url.searchParams.set("client_secret", env.TWITCH_CLIENT_SECRET);
  url.searchParams.set("grant_type", "client_credentials");
  const response = await fetch(url, { method: "POST" });
  if (!response.ok) throw new Error(`Twitch OAuth respondió HTTP ${response.status}`);
  const data = await response.json();
  if (!data.access_token) throw new Error("Twitch OAuth no devolvió un token.");
  cachedToken = data.access_token;
  cachedTokenExpiresAt = now + (Number(data.expires_in) || 3600) * 1000;
  return cachedToken;
}

async function searchGames(query, env) {
  const token = await getAccessToken(env);
  const safeQuery = query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const body = [
    "fields id,name,cover.url,first_release_date,genres.name,platforms.name,",
    "involved_companies.developer,involved_companies.publisher,involved_companies.company.name,",
    "summary,storyline,rating,rating_count,aggregated_rating,aggregated_rating_count,",
    "franchises.name,collections.name,game_modes.name,themes.name,player_perspectives.name,",
    "age_ratings.organization.name,age_ratings.rating_category.name,websites.url,websites.type,",
    "videos.name,videos.video_id,game_engines.name,keywords.name,game_type;",
    `search "${safeQuery}";`,
    "where version_parent = null;",
    "limit 20;"
  ].join(" ");
  const response = await fetch(IGDB_URL, {
    method: "POST",
    headers: {
      "client-id": env.TWITCH_CLIENT_ID,
      authorization: `Bearer ${token}`,
      "content-type": "text/plain"
    },
    body
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`IGDB respondió HTTP ${response.status}: ${detail}`);
  }
  const games = await response.json();
  return rankResults(asArray(games), query).map(normalizeGame);
}

export { normalizeGame, rankResults };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
    if (request.method !== "GET") return json({ error: "Método no permitido." }, 405);

    if (url.pathname === "/health") {
      return json({
        ok: true,
        service: "game-tracker-igdb",
        credentialsConfigured: Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET)
      });
    }

    if (url.pathname !== "/search") return json({ error: "Ruta no encontrada." }, 404);
    const query = (url.searchParams.get("q") || "").trim();
    if (query.length < 2) return json({ error: "La búsqueda debe contener al menos 2 caracteres." }, 400);
    if (query.length > 100) return json({ error: "La búsqueda no puede superar 100 caracteres." }, 400);
    if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) {
      return json({ error: "Faltan las credenciales de IGDB en los secretos del Worker." }, 503);
    }

    try {
      const results = await searchGames(query, env);
      return json({ results });
    } catch (error) {
      return json({ error: "No se pudo consultar IGDB.", detail: error.message }, 502);
    }
  }
};
