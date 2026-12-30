# Game Tracker API — IGDB Worker

Esta es la **única implementación fuente** del Worker de IGDB. El código de producción se mantiene en `cloudflare/src/index.js` y Wrangler apunta al servicio existente `game-tracker-api`, que conserva la URL utilizada por el frontend.

## Endpoints

- `GET /health`: indica si el servicio responde y si las credenciales están configuradas. Nunca devuelve sus valores.
- `GET /search?q=Hollow%20Knight`: busca hasta 20 resultados en IGDB y devuelve `{ "results": [...] }`.

Los resultados incluyen identificador, título, portada, fecha y año, géneros, plataformas, todas las compañías relacionadas, desarrolladoras, distribuidoras, sinopsis, argumento, valoraciones, franquicias, colección, modos, temas, perspectiva, clasificación por edades, webs, vídeos, motores y palabras clave. Se conservan `company` y `publisher` como campos escalares para compatibilidad con el frontend existente.

## Credenciales

Los secretos se configuran únicamente en Cloudflare, en el Worker `game-tracker-api`:

- `TWITCH_CLIENT_ID`
- `TWITCH_CLIENT_SECRET`

No se guardan en GitHub, `wrangler.toml`, el frontend ni archivos versionados. Las pruebas utilizan credenciales ficticias y mocks de red. No es necesario volver a introducir los secretos para ejecutar pruebas o preparar un despliegue.

## Desarrollo y validación

Desde esta carpeta:

```bash
npm install
npm test
npm run dev
npm run dry-run
```

La CI ejecuta pruebas unitarias del contrato, normalización, CORS, validación de entradas, reintento de autenticación y errores de proveedores. También ejecuta `node --check` y un `wrangler deploy --dry-run`.

## Despliegue

El Worker activo es `game-tracker-api`. **Esta PR no despliega ni modifica Cloudflare.** El despliegue de producción requiere revisión final y aprobación explícita. Los secretos existentes deben permanecer configurados en Cloudflare.

## Seguridad y límites conocidos

CORS permite la aplicación publicada en GitHub Pages y `http://localhost:8788`; esto restringe el acceso desde navegadores, pero no sustituye autenticación ni evita llamadas HTTP directas. La limitación de peticiones y cualquier autenticación adicional se mantienen como trabajo de hardening separado, no se mezclan con esta consolidación.
