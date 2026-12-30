# Game Tracker — IGDB Worker (preparación de consolidación)

Esta implementación contiene la normalización ampliada de metadatos IGDB. Su configuración Wrangler apunta al Worker de producción existente: `game-tracker-api`. No crea un servicio nuevo ni cambia la URL que utiliza el frontend.

## Endpoints

- `GET /health`: estado del servicio y presencia (no valores) de credenciales.
- `GET /search?q=Hollow%20Knight`: devuelve `{ "results": [...] }`.

Cada resultado incluye título, portada, fecha y año, géneros, plataformas, compañías relacionadas, desarrolladoras, distribuidoras, sinopsis, argumento, valoraciones, franquicias, colección, modos, temas, perspectiva, clasificación por edades, webs, vídeos, motores y palabras clave. Se conservan los campos escalares `company` y `publisher` por compatibilidad con el frontend actual.

## Credenciales

Los secretos existentes de Cloudflare deben conservarse:

- `TWITCH_CLIENT_ID`
- `TWITCH_CLIENT_SECRET`

No se incluyen en el repositorio, en `wrangler.toml`, ni en el frontend. Cambiar el código o ejecutar las pruebas no requiere volver a introducirlos. El despliegue de producción no forma parte de esta PR.

Para desarrollo local, usar `.dev.vars` (archivo ignorado por Git).

## Desarrollo y pruebas

Desde esta carpeta:

```bash
npm install
npm test
npm run dev
```

La CI ejecuta pruebas tanto de la implementación actualmente documentada en `cloudflare/` como de esta implementación ampliada. También realiza un dry-run de Wrangler. No despliega ni modifica Cloudflare.

## Estado de migración

Esta configuración apunta al nombre del Worker existente, pero la sustitución del código de producción requiere revisión de compatibilidad, pruebas de integración y aprobación explícita. Hasta entonces, el código activo de Cloudflare permanece intacto.
