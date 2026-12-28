const APP_ORIGIN = "https://mariobarragangarcia-hub.github.io";
const IGDB_TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const IGDB_GAMES_URL = "https://api.igdb.com/v4/games";

let cachedToken = null;
let tokenExpiresAt = 0;

function corsHeaders(origin) {
  const allowed = origin === APP_ORIGIN || origin === "http://localhost:8788";
  return {
    "Access-Control-Allow-Origin": allowed ? origin : APP_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

async function getAccessToken(env) {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60_000) return cachedToken;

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
    throw new Error("No se pudo autenticar con Twitch. Comprueba los secretos configurados en Cloudflare.");
  }

  const data = await response.json();
  if (!data.access_token) throw new Error("Twitch no devolvió un token de acceso.");

  cachedToken = data.access_token;
  tokenExpiresAt = now + (Number(data.expires_in) || 3600) * 1000;
  return cachedToken;
}

export function normalizeInvolvedCompanies(value) {
  const entries = Array.isArray(value) ? value.filter(item => item?.company?.name) : [];
  const uniqueNames = items => [...new Set(items.map(item => String(item.company.name).trim()).filter(Boolean))];
  const developers = uniqueNames(entries.filter(item => item.developer));
  const publishers = uniqueNames(entries.filter(item => item.publisher));
  return { developers, publishers, company: developers[0] || "", publisher: publishers[0] || "" };
}

function escapeIGDBSearch(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

async function searchIGDB(env, term, retried = false) {
  const token = await getAccessToken(env);
  const query = [
    `search "${escapeIGDBSearch(term)}";`,
    "fields name, cover.url, first_release_date, genres.name, platforms.name, involved_companies.developer, involved_companies.publisher, involved_companies.company.name;",
    "where version_parent = null;",
    "limit 12;"
  ].join("\n");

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
    throw new Error("IGDB no ha podido completar la búsqueda (HTTP " + response.status + ").");
  }

  const games = await response.json();
  return games.map((game) => {
    const companyData = normalizeInvolvedCompanies(game.involved_companies);
    const coverPath = game.cover && game.cover.url
      ? game.cover.url.replace("t_thumb", "t_cover_big")
      : null;

    return {
      igdbId: game.id,
      title: game.name,
      cover: coverPath ? (coverPath.startsWith("//") ? "https:" + coverPath : coverPath) : null,
      releaseYear: game.first_release_date
        ? new Date(game.first_release_date * 1000).getUTCFullYear()
        : null,
      genres: (game.genres || []).map((item) => item.name),
      platforms: (game.platforms || []).map((item) => item.name),
      ...companyData
    };
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({ ok: true, service: "game-tracker-api" }, 200, origin);
    }

    if (url.pathname !== "/search" || request.method !== "GET") {
      return json({ error: "Ruta no encontrada." }, 404, origin);
    }

    if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) {
      return json({ error: "Faltan las credenciales de IGDB en Cloudflare." }, 500, origin);
    }

    const term = (url.searchParams.get("q") || "").trim();
    if (term.length < 2) {
      return json({ error: "Escribe al menos 2 caracteres para buscar." }, 400, origin);
    }
    if (term.length > 100) {
      return json({ error: "La búsqueda no puede superar 100 caracteres." }, 400, origin);
    }

    try {
      const results = await searchIGDB(env, term);
      return json({ results }, 200, origin);
    } catch (error) {
      return json({ error: error.message || "Error interno al consultar IGDB." }, 502, origin);
    }
  }
};
