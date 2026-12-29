# Game Tracker — IGDB Worker v2

Servicio independiente que consulta IGDB y normaliza metadatos para Game Tracker.

## Endpoints

- `GET /health`: estado del servicio y presencia (no valores) de credenciales.
- `GET /search?q=Hollow%20Knight`: devuelve `{ "results": [...] }`.

Cada resultado incluye título, portada, fecha y año, géneros, plataformas, todas las compañías relacionadas (`companies`), desarrolladoras (`developers`) y distribuidoras (`publishers`). El campo escalar `company` se conserva temporalmente por compatibilidad con versiones anteriores del frontend. También incluye sinopsis, argumento, nota IGDB y votos, nota agregada de crítica y votos, nota total combinada y número de valoraciones, estado de publicación, franquicia, colección, modos, temas, perspectiva, clasificación por edades, webs, vídeos, motores y palabras clave.

## Credenciales

Configurar como secretos del Worker, nunca en el frontend ni en Git:

- `TWITCH_CLIENT_ID`
- `TWITCH_CLIENT_SECRET`

Para desarrollo local, usar `.dev.vars` (archivo ignorado por Git):

```dotenv
TWITCH_CLIENT_ID=...
TWITCH_CLIENT_SECRET=...
```

En Cloudflare se configuran con Wrangler o desde el panel como Worker Secrets. No se deben incluir en `wrangler.toml`, variables públicas ni commits.

## Desarrollo y pruebas

Desde esta carpeta:

```bash
npm install
npm test
npm run dev
```

## Despliegue seguro

Este Worker se ha preparado como servicio nuevo. No sustituye al endpoint actual de Game Tracker hasta completar las pruebas y configurar los secretos en Cloudflare. El directorio raíz de compilación de Cloudflare debe apuntar a `worker/`; comando de producción `npx wrangler deploy`; comando de vista previa `npx wrangler dev`.

El Worker actual debe permanecer operativo durante toda la validación.
