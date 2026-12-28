# Game Tracker API (Cloudflare Worker)

Intermediario seguro entre Game Tracker y la API de IGDB. Las credenciales de Twitch/IGDB se guardan como secretos en Cloudflare y nunca se incluyen en el frontend.

## Secretos requeridos

Configura en el Worker, en Settings → Variables and Secrets:

- `TWITCH_CLIENT_ID` (Secret o variable protegida)
- `TWITCH_CLIENT_SECRET` (Secret)

## Despliegue manual desde el editor web de Cloudflare

1. Abre el Worker `game-tracker-api`.
2. Entra en Edit code.
3. Sustituye el código inicial por el contenido de `src/index.js`.
4. Guarda y despliega.

## Endpoints

- `GET /health`: comprueba que el Worker responde.
- `GET /search?q=hollow%20knight`: busca juegos en IGDB.

La respuesta de búsqueda tiene esta forma:

```json
{
  "results": [
    {
      "igdbId": 123,
      "title": "Hollow Knight",
      "cover": "https://...",
      "releaseYear": 2017,
      "genres": ["Adventure"],
      "platforms": ["PC"],
      "developers": ["Team Cherry"],
      "publishers": ["Fangamer"],
      "company": "Team Cherry",
      "publisher": "Fangamer"
    }
  ]
}
```

CORS solo permite la aplicación publicada en GitHub Pages y localhost para pruebas. No se devuelven credenciales al navegador.
