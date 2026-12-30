const APP_ORIGIN = "https://mariobarragangarcia-hub.github.io";
const LOCAL_ORIGIN = "http://localhost:8788";
const IGDB_TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const IGDB_GAMES_URL = "https://api.igdb.com/v4/games";
const GAMEPASS_SIGL_IDS = Object.freeze({ console: "f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e", pc: "fdd9e2a7-0fee-49f6-ad69-4354098401ff" });
const GAMEPASS_MARKET = "ES";
const GAMEPASS_LANGUAGE = "es-es";
const GAMEPASS_CACHE_URL = "https://game-tracker-api.mario-barragan-garcia.workers.dev/__cache/gamepass-catalog-es-v1";
const GAMEPASS_REFRESH_LOCK_URL = "https://game-tracker-api.mario-barragan-garcia.workers.dev/__cache/gamepass-refresh-lock";
const GAMEPASS_CACHE_TTL_SECONDS = 21600;
const GAMEPASS_REFRESH_LOCK_SECONDS = 60;

let cachedToken = null;
let tokenExpiresAt = 0;

function corsHeaders(origin = "") {
  const requestOrigin = origin || APP_ORIGIN;
  const allowedOrigin = requestOrigin === APP_ORIGIN || requestOrigin === LOCAL_ORIGIN
    ? requestOrigin
    : APP_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
  return asArray(value)
    .map(item => typeof item === "string" ? item : item?.name)
    .filter(Boolean);
}

function absoluteIGDBUrl(value) {
  if (!value) return "";
  return value.startsWith("//") ? `https:${value}` : value;
}

function coverUrl(cover) {
  if (!cover?.url) return "";
  return absoluteIGDBUrl(cover.url).replace(/t_thumb\//, "t_cover_big/");
}

function normalizeScreenshots(value) {
  const seen = new Set();
  return asArray(value).slice(0, 12).map(item => {
    const imageId = String(item?.image_id || item?.imageId || "").trim();
    const rawUrl = item?.url || (imageId
      ? `//images.igdb.com/igdb/image/upload/t_thumb/${imageId}.jpg`
      : "");
    const url = absoluteIGDBUrl(rawUrl).replace(/t_thumb\//, "t_screenshot_huge/");
    if (!url) return null;
    const key = imageId || url;
    if (seen.has(key)) return null;
    seen.add(key);
    return {
      imageId,
      url,
      width: Number.isFinite(item?.width) ? item.width : null,
      height: Number.isFinite(item?.height) ? item.height : null
    };
  }).filter(Boolean);
}

function dateString(timestamp) {
  if (!Number.isFinite(timestamp)) return "";
  const date = new Date(timestamp * 1000);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function normalizeAgeRatings(ageRatings) {
  return asArray(ageRatings).map(item => ({
    system: item?.organization?.name || String(item?.organization ?? ""),
    rating: item?.rating_category?.rating || item?.rating_category?.name || item?.rating_category || null,
    synopsis: item?.synopsis || "",
    coverUrl: absoluteIGDBUrl(item?.rating_cover_url || "")
  })).filter(item => item.system || item.rating !== null);
}

export function normalizeGameType(value) {
  const name = typeof value === "string" ? value : value?.type || value?.name;
  return name ? name.trim().toLocaleLowerCase().replace(/[\s-]+/g, "_") : "";
}

export function normalizeInvolvedCompanies(value) {
  const entries = asArray(value).filter(item => item?.company?.name);
  const uniqueNames = items => [...new Set(items
    .map(item => String(item?.company?.name || "").trim())
    .filter(Boolean))];
  const companies = uniqueNames(entries);
  const developers = uniqueNames(entries.filter(item => item.developer));
  const publishers = uniqueNames(entries.filter(item => item.publisher));
  return {
    companies,
    developers,
    publishers,
    company: developers[0] || "",
    publisher: publishers[0] || ""
  };
}

export function normalizeGame(game) {
  const companyData = normalizeInvolvedCompanies(game?.involved_companies);
  const websites = asArray(game?.websites).filter(item => item?.url).map(item => ({
    name: item.name || item.url,
    url: item.url,
    category: item.type?.type || item.type?.name || item.type || item.category || null
  }));
  const videos = asArray(game?.videos).filter(item => item?.video_id).map(item => ({
    name: item.name || "Vídeo",
    videoId: item.video_id,
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(item.video_id)}`
  }));
  const franchises = relationNames(game?.franchises);
  const collections = relationNames(game?.collections);

  return {
    igdbId: game?.id,
    title: game?.name || "",
    cover: coverUrl(game?.cover),
    releaseDate: dateString(game?.first_release_date),
    releaseYear: Number.isFinite(game?.first_release_date)
      ? new Date(game.first_release_date * 1000).getUTCFullYear()
      : null,
    genres: relationNames(game?.genres),
    platforms: relationNames(game?.platforms),
    ...companyData,
    // Legacy scalar fields remain for compatibility with existing frontend builds.
    summary: game?.summary || "",
    storyline: game?.storyline || "",
    igdbRating: Number.isFinite(game?.rating) ? game.rating : null,
    igdbRatingCount: Number.isFinite(game?.rating_count) ? game.rating_count : null,
    aggregatedRating: Number.isFinite(game?.aggregated_rating) ? game.aggregated_rating : null,
    aggregatedRatingCount: Number.isFinite(game?.aggregated_rating_count) ? game.aggregated_rating_count : null,
    totalRating: Number.isFinite(game?.total_rating) ? game.total_rating : null,
    totalRatingCount: Number.isFinite(game?.total_rating_count) ? game.total_rating_count : null,
    franchises,
    collections,
    franchise: franchises[0] || "",
    gameSeries: collections[0] || game?.collection?.name || "",
    gameModes: relationNames(game?.game_modes),
    themes: relationNames(game?.themes),
    playerPerspectives: relationNames(game?.player_perspectives),
    ageRatings: normalizeAgeRatings(game?.age_ratings),
    screenshots: normalizeScreenshots(game?.screenshots),
    websites,
    videos,
    gameEngines: relationNames(game?.game_engines),
    keywords: relationNames(game?.keywords),
    gameType: normalizeGameType(game?.game_type),
    gameStatus: typeof game?.game_status === "object"
      ? game.game_status?.status || game.game_status?.name || ""
      : String(game?.game_status || "")
  };
}

export function rankResults(results, query) {
  const wanted = query.trim().toLocaleLowerCase();
  const score = game => {
    const title = (game.name || "").toLocaleLowerCase();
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

class IGDBUpstreamError extends Error {
  constructor(stage, status = null) {
    super("IGDB upstream request failed.");
    this.name = "IGDBUpstreamError";
    this.stage = stage;
    this.status = Number.isInteger(status) ? status : null;
  }
}

async function getAccessToken(env) {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60_000) return cachedToken;

  const body = new URLSearchParams({
    client_id: env.TWITCH_CLIENT_ID,
    client_secret: env.TWITCH_CLIENT_SECRET,
    grant_type: "client_credentials"
  });
  let response;
  try {
    response = await fetch(IGDB_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
  } catch {
    throw new IGDBUpstreamError("twitch_network");
  }
  if (!response.ok) throw new IGDBUpstreamError("twitch_http", response.status);

  let data;
  try {
    data = await response.json();
  } catch {
    throw new IGDBUpstreamError("twitch_invalid_json", response.status);
  }
  if (!data.access_token) throw new IGDBUpstreamError("twitch_missing_token", response.status);

  cachedToken = data.access_token;
  tokenExpiresAt = now + (Number(data.expires_in) || 3600) * 1000;
  return cachedToken;
}

function buildIGDBQuery(query) {
  const safeQuery = query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return [
    "fields id,name,cover.url,first_release_date,genres.name,platforms.name,",
    "involved_companies.developer,involved_companies.publisher,involved_companies.company.name,",
    "summary,storyline,rating,rating_count,aggregated_rating,aggregated_rating_count,total_rating,total_rating_count,",
    "franchises.name,collections.name,game_modes.name,themes.name,player_perspectives.name,",
    "screenshots.url,screenshots.image_id,screenshots.width,screenshots.height,",
    "age_ratings.organization.name,age_ratings.rating_category.rating,age_ratings.synopsis,age_ratings.rating_cover_url,",
    "websites.url,websites.type.type,game_status.status,videos.name,videos.video_id,game_engines.name,keywords.name,game_type.type;",
    `search "${safeQuery}";`,
    "where version_parent = null;",
    "limit 20;"
  ].join(" ");
}

async function searchGames(query, env, retried = false) {
  const token = await getAccessToken(env);
  let response;
  try {
    response = await fetch(IGDB_GAMES_URL, {
      method: "POST",
      headers: {
        "Client-ID": env.TWITCH_CLIENT_ID,
        "Authorization": `Bearer ${token}`,
        "Content-Type": "text/plain"
      },
      body: buildIGDBQuery(query)
    });
  } catch {
    throw new IGDBUpstreamError("igdb_network");
  }

  if (response.status === 401 && !retried) {
    cachedToken = null;
    tokenExpiresAt = 0;
    return searchGames(query, env, true);
  }
  if (!response.ok) throw new IGDBUpstreamError("igdb_http", response.status);

  let games;
  try {
    games = await response.json();
  } catch {
    throw new IGDBUpstreamError("igdb_invalid_json", response.status);
  }
  return rankResults(asArray(games), query).map(normalizeGame);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== "GET") return json({ error: "Método no permitido." }, 405, origin);

    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({
        ok: true,
        service: "game-tracker-api",
        credentialsConfigured: Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET)
      }, 200, origin);
    }
    if (url.pathname !== "/search") return json({ error: "Ruta no encontrada." }, 404, origin);

    const query = (url.searchParams.get("q") || "").trim();
    if (query.length < 2) return json({ error: "Escribe al menos 2 caracteres para buscar." }, 400, origin);
    if (query.length > 100) return json({ error: "La búsqueda no puede superar 100 caracteres." }, 400, origin);
    if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) {
      return json({ error: "Faltan las credenciales de IGDB en Cloudflare." }, 503, origin);
    }

    try {
      const results = await searchGames(query, env);
      return json({ results }, 200, origin);
    } catch (error) {
      if (error instanceof IGDBUpstreamError) {
        console.error("IGDB upstream request failed", {
          stage: error.stage,
          status: error.status
        });
      } else {
        console.error("IGDB search failed", { stage: "internal" });
      }
      return json({ error: "No se pudo consultar IGDB. Inténtalo de nuevo más tarde." }, 502, origin);
    }
  }
};
