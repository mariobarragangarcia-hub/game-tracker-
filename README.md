# Game Tracker

PWA personal para gestionar una colección de videojuegos. Se publica gratuitamente con GitHub Pages y guarda los datos en el navegador de cada dispositivo.

## Documentación del proyecto

- **[CHANGELOG.md](CHANGELOG.md):** historial cronológico de las entregas integradas, con el detalle de qué incorpora cada Pull Request y enlaces a GitHub.
- **[REQUIREMENTS.md](REQUIREMENTS.md):** catálogo detallado de requisitos y decisiones históricas.
- **[docs/PROJECT_STATUS_2027-01-01.md](docs/PROJECT_STATUS_2027-01-01.md):** estado consolidado vigente, entregas verificadas y tareas pendientes.
- **[docs/USER_GUIDE.md](docs/USER_GUIDE.md):** guía de uso de la aplicación.
- **[docs/FEATURES.md](docs/FEATURES.md):** catálogo de funcionalidades y limitaciones.
- **[docs/TUTORIALS.md](docs/TUTORIALS.md):** procedimientos paso a paso.
- **[docs/FAQ.md](docs/FAQ.md):** preguntas frecuentes.
- **[docs/AI_AGENT_ARCHITECTURE.md](docs/AI_AGENT_ARCHITECTURE.md):** arquitectura y estado del agente IA.
- **[docs/TECHNICAL_OVERVIEW.md](docs/TECHNICAL_OVERVIEW.md):** arquitectura, almacenamiento, integraciones y seguridad.

Consulta el changelog para distinguir cambios integrados en el repositorio de cambios realmente publicados en GitHub Pages o desplegados en Cloudflare.

## Funcionalidades

- Resumen por estados y biblioteca con búsqueda y filtros.
- Fichas de juego con datos personales, progreso, objetivos, horas, valoración, notas y anexos.
- Consulta de fichas y portadas mediante IGDB a través de un Cloudflare Worker.
- Disponibilidad de Xbox Game Pass, modalidad y fecha de comprobación.
- Enriquecimiento automático en segundo plano al añadir un juego desde IGDB: consulta individual de Game Pass y, si es compatible con Xbox, precio de Microsoft Store.
- Diagnóstico local de catálogos y mantenimiento de cachés técnicas desde Administración.
- Varios géneros por juego y catálogos configurables.
- Estadísticas por estado, género, compañía/desarrolladora, plataforma y otros campos.
- Rankings automáticos y personalizados.
- Traducción de sinopsis bajo demanda.
- Importación de JSON, CSV, Excel, TXT y XML.
- Exportación JSON, CSV, Excel y vista imprimible para PDF.
- PWA instalable y caché de recursos para uso sin conexión.
- Asistente Game Tracker AI con seis herramientas locales de solo lectura y soporte para Workers AI; el modo generativo remoto está desplegado pero permanece desactivado hasta habilitar Cloudflare Access.
- Centro de ayuda integrado en Administración con documentación y accesos rápidos.

## Publicación

GitHub Pages se despliega automáticamente desde la rama `main` mediante GitHub Actions. La URL pública es:

https://mariobarragangarcia-hub.github.io/game-tracker-/

## Instalación

- **iPhone/iPad:** abre la web en Safari, pulsa Compartir y selecciona Añadir a pantalla de inicio.
- **Mac:** abre la URL en Safari o Chrome y utiliza Añadir al Dock/Instalar si está disponible.

## Almacenamiento y copias

Los datos se guardan localmente en el navegador. Actualmente no hay sincronización automática entre dispositivos ni cuentas de usuario.

- IndexedDB es el almacenamiento principal.
- Si IndexedDB deja de estar disponible durante una sesión, la aplicación activa un respaldo local con una instantánea completa de juegos, catálogos, rankings y configuración.
- Al recuperar IndexedDB, la instantánea local se migra en una transacción que guarda juegos y configuración conjuntamente.
- Las copias JSON completas permiten restaurar la biblioteca y su configuración. La restauración sustituye los datos actuales y requiere confirmación explícita.
- Los formatos CSV, Excel, TXT y XML están pensados principalmente para importar o exportar datos de juegos; no sustituyen una copia JSON completa.
- La automatización de copias locales depende de las capacidades del navegador y de que la aplicación pueda ejecutarse; Safari en iPhone/iPad utiliza descarga y restauración manual mediante JSON.

**Recomendación:** exporta periódicamente una copia JSON y guárdala fuera del dispositivo. La sincronización y los backups remotos todavía no están implementados.

## Desarrollo y pruebas

Requisitos: Node.js 22.

```bash
npm install
npx playwright install --with-deps chromium
npm test
node --check app.js
```

Playwright ejecuta pruebas funcionales con el service worker bloqueado y un conjunto separado con el service worker activo para comprobar la navegación offline y el tratamiento de recursos inexistentes.

## Arquitectura actual

- Frontend: HTML, CSS y JavaScript sin framework.
- Hosting: GitHub Pages.
- Datos: IndexedDB, con respaldo localStorage.
- Catálogo externo: IGDB mediante Cloudflare Worker.
- Offline: Service Worker y caché Cache Storage.
- Pruebas: Playwright en GitHub Actions.

## Estado y pendientes

La auditoría local de catálogos se ejecutó sobre 200 juegos y no detectó grupos con incidencias. Las PR #157–#160 completaron los ajustes de valoraciones en fichas compactas. La PR #165 añadió la interfaz local del asistente IA y el centro de ayuda; su CI posterior al merge y despliegue de Pages terminó correctamente en el workflow [#661](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53147598576).

Pendiente:
- Sincronización segura entre dispositivos y miembros de la familia.
- Backend compartido y control de acceso.
- Conectar un modelo generativo al agente IA, una vez resueltos autenticación, privacidad, cuota gratuita y límites (issue #166).
- Detección de cambios IGDB y mejoras adicionales de recuperación, validación de importaciones y experiencia móvil.
- Histórico personal Xbox (issue #102), aplazado por decisión del usuario.

Consulta [docs/PROJECT_STATUS_2027-01-01.md](docs/PROJECT_STATUS_2027-01-01.md) para el estado, pruebas y decisiones vigentes.
