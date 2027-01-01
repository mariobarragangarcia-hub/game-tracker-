# Información técnica — Game Tracker

## Arquitectura actual
- Frontend: HTML, CSS y JavaScript nativo, sin framework ni bundler.
- Hosting principal: GitHub Pages desde la rama `main`.
- PWA: manifest, Service Worker y Cache Storage.
- Persistencia: IndexedDB (`gt-db`) y mecanismos de recuperación local mediante localStorage.
- Integración externa: Cloudflare Worker para IGDB, Game Pass y consultas de Microsoft Store.
- Pruebas: Playwright y pruebas Node del Worker mediante GitHub Actions.

## Almacenamiento
La biblioteca es local a cada navegador. IndexedDB es la fuente de persistencia principal; el Worker no puede leer directamente esa base de datos. No hay backend compartido, sincronización entre dispositivos ni usuarios familiares en producción.

## Agente IA
La interfaz del asistente está en el frontend. Las herramientas de consulta local leen los objetos `games`, `catalogs` y `rankings` ya cargados en memoria. Existen seis herramientas cerradas: `get_library_overview`, `search_games`, `get_game_details`, `get_statistics`, `get_rankings` y `recommend_from_library`.

La lista de campos permitidos excluye notas personales, objetivos, anexos y texto libre por defecto. Los resultados se limitan y las herramientas no escriben en IndexedDB ni localStorage.

La interfaz actual resuelve un conjunto limitado de intenciones con lógica determinista. No existe todavía proveedor, endpoint de IA, autenticación de IA ni memoria persistente de conversación.

## Seguridad y privacidad
- No colocar secretos en frontend, repositorio, URLs ni almacenamiento local.
- CORS no es autenticación.
- No habilitar un endpoint IA público sin control de acceso real, límites y protección frente a abuso.
- No enviar la biblioteca completa al modelo por defecto.
- No registrar prompts ni datos personales de la biblioteca en logs.
- Mantener la lectura local y las funciones principales disponibles si el proveedor está caído o se agota la cuota.

## Versionado y cambios
- Consulta [CHANGELOG.md](../CHANGELOG.md) para el historial de entregas.
- Consulta [estado del proyecto](PROJECT_STATUS_2027-01-01.md) para la fotografía consolidada.
- Consulta [arquitectura del agente IA](AI_AGENT_ARCHITECTURE.md) para decisiones y fases.
- Las versiones de recursos estáticos se actualizan en los parámetros de caché y el Service Worker para evitar que una PWA conserve código antiguo.