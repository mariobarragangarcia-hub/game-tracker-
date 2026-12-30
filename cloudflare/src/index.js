const APP_ORIGIN = "https://mariobarragangarcia-hub.github.io";
const LOCAL_ORIGIN = "http://localhost:8788";
const IGDB_TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const IGDB_GAMES_URL = "https://api.igdb.com/v4/games";

let cachedToken = null;
let tokenExpiresAt = 0;

function corsHeaders(origin) {
  const allowed = origin === APP_ORIGIN || origin === LOCAL_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed ? origin : APP_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status = 200, origin = "") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function relationNames(value) {
  return [...new Set(asArray(value)
    .map(item => typeof item === "string" ? item : item?.name)
    .map(name => String(name || "").trim())
    .filter(Boolean))];
}

function coverUrl(cover) {
  if (!cover?.url) return null;
  const url = cover.url.startsWith("//") ? `https:${cover.url}` : cover.url;
  return url.replace(/t_thumb\//, "t_cover_big/");
}

function dateString(timestamp) {
  if (!Number.isFinite(timestamp)) return "";
  const date = new Date(timestamp * 1000);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function normalizeAgeRatings(ageRatings) {
  return asArray(ageRatings).map(item => ({
    system: item?.organization?.name || String(item?.organization ?? ""),
    rating: item?.rating_category?.name || item?.rating_category || null,
    synopsis: item?.synopsis || "",
    coverUrl: item?.rating_cover_url || ""
  })).filter(item => item.system || item.rating !== null);
}

function normalizeGameType(value) {
  const name = typeof value === "string" ? value : value?.name;
  return name ? name.trim().toLocaleLowerCase().replace(/[\s-]+/g, "_") : "";
}

export function normalizeInvolvedCompanies(value) {
  const entries = asArray(value).filter(item => item?.company?.name);
  const uniqueNames = items => [...new Set(items
    .map(item => String(item.company.name).trim())
    .filter(Boolean))];
  const developers = uniqueNames(entries.filter(item => item.developer));
  const publishers = uniqueNames(entries.filter(item => item.publisher));
  return {
    developers,
    publishers,
    company: developers[0] || "",
    publisher: publishers[0] || ""
  };
}

export function normalizeGame(game) {
  const involvedCompanies = asArray(game.involved_companies);
  const companies = [...new Set(involvedCompanies
    .map(item => String(item?.company?.name || "").trim())
    .filter(Boolean))];
  const developers = relationNames(involvedCompanies
    .filter(item => item?.developer)
    .map(item => item.company));
  const publishers = relationNames(involvedCompanies
    .filter(item => item?.publisher)
    .map(item => item.company));
  const franchises = relationNames(game.franchises);
  const collections = relationNames(game.collections);
  const websites = asArray(game.websites).filter(item => item?.url).map(item => ({
    name: item.name || item.url,
    url: item.url,
    category: item.type?.name || item.type || item.category || null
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
    companies,
    developers,
    publishers,
    // Legacy scalar fields remain for compatibility with existing Game Tracker records.
    company: developers[0] || "",
    publisher: publishers[0] || "",
    summary: game.summary || "",
    storyline: game.storyline || "",
    igdbRating: Number.isFinite(game.rating) ? game.rating : null,
    igdbRatingCount: Number.isFinite(game.rating_count) ? game.rating_count : null,
    aggregatedRating: Number.isFinite(game.aggregated_rating) ? game.aggregated_rating : null,
    aggregatedRatingCount: Number.isFinite(game.aggregated_rating_count) ? game.aggregated_rating_count : null,
    totalRating: Number.isFinite(game.total_rating) ? game.total_rating : null,
    totalRatingCount: Number.isFinite(game.total_rating_count) ? game.total_rating_count : null,
    franchises,
    franchise: franchises[0] || "",
    gameSeries: collections[0] || game.collection?.name || "",
    gameModes: relationNames(game.game_modes),
    themes: relationNames(game.themes),
    playerPerspectives: relationNames(game.player_perspectives),
    ageRatings: normalizeAgeRatings(game.age_ratings),
    websites,
    videos,
    gameEngines: relationNames(game.game_engines),
    keywords: relationNames(game.keywords),
    gameType: normalizeGameType(game.game_type),
    gameStatus: typeof game.game_status === "object"
      ? game.game_status?.name || ""
      : String(game.game_status || "")
  };
}

export function rankResults(results, query) {
  const wanted = query.trim().toLocaleLowerCase();
  const score = game => {
    const title = String(game.name || "").toLocaleLowerCase();
    let value = 0;
    if (title === wanted) value += 1000;
    else if (title.startsWith(wanted)) value += 500;
    else if (title.includes(wanted)) value += 200;
    if (normalizeGameType(game.game_type) === "main_game") value += 50;
    if (game.cover?.url) value += 10;
    if (game.first_release_date) value += 5;
    return value;
  };
  return [...results].sort((a, b) => score(b) - score(a));
}

async function getAccessToken(env) {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60_000) return cachedToken;
  if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) {
    throw new Error("Faltan las credenciales de IGDB en los secretos del Worker.");
  }

  const body = new URLSearchParams({
    client_id: env.TWITCH_CLIENT_ID,
    client_secret: env.TWITCH_CLIENT_SECRET,
    grant_type: "client_credentials"
  });
  const response = await fetch(IGDB_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  if (!response.ok) {
    throw new Error("Twitch OAuth respondió HTTP " + response.status + ".");
  }
  const data = await response.json();
  if (!data.access_token) throw new Error("Twitch OAuth no devolvió un token de acceso.");
  cachedToken = data.access_token;
  tokenExpiresAt = now + (Number(data.expires_in) || 3600) * 1000;
  return cachedToken;
}

function escapeIGDBSearch(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

async function searchIGDB(env, term, retried = false) {
  const token = await getAccessToken(env);
  const query = [
    "fields id,name,cover.url,first_release_date,genres.name,platforms.name,",
    "involved_companies.developer,involved_companies.publisher,involved_companies.company.name,",
    "summary,storyline,rating,rating_count,aggregated_rating,aggregated_rating_count,total_rating,total_rating_count,",
    "franchises.name,collections.name,game_modes.name,themes.name,player_perspectives.name,",
    "age_ratings.organization.name,age_ratings.rating_category.name,age_ratings.synopsis,age_ratings.rating_cover_url,",
    "websites.name,websites.url,websites.type.name,videos.name,videos.video_id,game_engines.name,keywords.name,",
    "game_type.name,game_status.name;",
    `search "${escapeIGDBSearch(term)}";`,
    "where version_parent = null;",
    "limit 20;"
  ].join(" ");

  const response = await fetch(IGDB_GAMES_URL, {
    method: "POST",
    headers: {
      "Client-ID": env.TWITCH_CLIENT_ID,
      "Authorization": `Bearer ${token}`,
      "Content-Type": "text/plain"
    },
    body: query
  });

  if (response.status === 401 && !retried) {
    cachedToken = null;
    tokenExpiresAt = 0;
    return searchIGDB(env, term, true);
  }
  if (!response.ok) {
    throw new Error("IGDB respondió HTTP " + response.status + ".");
  }

  const games = await response.json();
  return rankResults(asArray(games), term).map(normalizeGame);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    if (url.pathname !== "/health" && url.pathname !== "/search") {
      return json({ error: "Ruta no encontrada." }, 404, origin);
    }
    if (request.method !== "GET") {
      return json({ error: "Método no permitido." }, 405, origin);
    }
    if (url.pathname === "/health") {
      return json({ ok: true, service: "game-tracker-api" }, 200, origin);
    }

    const term = (url.searchParams.get("q") || "").trim();
    if (term.length < 2) {
      return json({ error: "Escribe al menos 2 caracteres para buscar." }, 400, origin);
    }
    if (term.length > 100) {
      return json({ error: "La búsqueda no puede superar 100 caracteres." }, 400, origin);
    }
    if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) {
      return json({ error: "Faltan las credenciales de IGDB en Cloudflare." }, 503, origin);
    }

    try {
      const results = await searchIGDB(env, term);
      return json({ results }, 200, origin);
    } catch (error) {
      // Keep provider details out of the public response; operational details belong in Worker logs.
      console.error("IGDB search failed:", error);
      return json({ error: "No se pudo consultar IGDB. Inténtalo de nuevo más tarde." }, 502, origin);
    }
  }
};

export { normalizeGameType };
