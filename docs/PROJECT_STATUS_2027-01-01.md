# Game Tracker — estado consolidado

**Fecha de corte:** 1 de enero de 2027  
**Repositorio:** [mariobarragangarcia-hub/game-tracker-](https://github.com/mariobarragangarcia-hub/game-tracker-)  
**Rama principal revisada:** `main`  
**Última entrega funcional revisada:** PR #168 (merge `5cc72b60ce00beba66d4df4d973d08e05b9722f2`)  
**Aplicación:** https://mariobarragangarcia-hub.github.io/game-tracker-/  
**Cloudflare Worker:** https://game-tracker-api.mario-barragan-garcia.workers.dev

> Este documento es la fotografía vigente del proyecto a la fecha indicada. Cuando los apartados históricos de `REQUIREMENTS.md` o `CHANGELOG.md` describan una fase como pendiente pero una entrega posterior la haya completado, prevalece este estado consolidado y la entrega más reciente.

## 1. Resumen ejecutivo

Game Tracker está publicado y funcional. El usuario confirmó el 1-1-2027 que el ajuste final de las valoraciones en fichas compactas se visualiza correctamente. La PR #160 fue validada por el usuario. La PR #165 añadió la interfaz del asistente local y el centro de ayuda. La PR #168 añadió el backend seguro de Workers AI y se publicó en Pages; el Worker se desplegó por separado. CI post-merge: [Pages #668](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53156869529) y [Worker #667](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53156869456).

| Área | Estado actual |
|---|---|
| Biblioteca, fichas y datos personales | Implementado; pruebas de regresión activas |
| Resumen, estadísticas y filtros | Implementado y publicado |
| Rankings automáticos y personalizados | Implementado y publicado |
| IGDB y metadatos ampliados | Implementado; Worker operativo |
| Xbox Game Pass España | Implementado y publicado; además se consulta individualmente al añadir un juego desde IGDB |
| Precios y ofertas de Xbox Store España | Consulta de precios implementada y desplegada; validar títulos concretos si aparece alguna discrepancia |
| Administración | Menú reorganizado en ocho secciones, incluida Documentación y ayuda, publicado |
| Copias de seguridad locales | Implementadas; con limitaciones de navegador, especialmente en iPhone |
| Sincronización entre dispositivos/familia | Pendiente de arquitectura e implementación |
| Copias remotas en nube | No implementadas; bloqueadas por decisión de evitar servicios con riesgo de coste |
| Histórico personal Xbox | Aplazado por decisión del usuario; issue #102 |
| Agente de IA integrado | Seis herramientas locales, interfaz y endpoints Workers AI desplegados. El modelo remoto permanece desactivado hasta habilitar Cloudflare Access (issue #166); modo local disponible. |
| Auditoría local de catálogos y referencias | Validada: 200 juegos analizados y 0 grupos con incidencias; no se modificaron datos |

La PR #168 está fusionada y desplegada. La issue #102 del histórico personal Xbox continúa abierta y aplazada. La issue #166 sigue el último paso de activación de Cloudflare Access; el Worker está fail-closed mientras no exista la aplicación/política.

## 2. Arquitectura actual

- **Frontend:** HTML, CSS y JavaScript nativo, sin framework.
- **Publicación:** GitHub Pages desde `main`.
- **PWA:** instalable; Service Worker y caché de recursos para uso offline.
- **Persistencia principal:** IndexedDB en cada navegador/dispositivo.
- **Respaldo local:** localStorage como mecanismo de recuperación ante determinados fallos de IndexedDB.
- **Servicios externos:** IGDB y consultas Xbox a través de un único Cloudflare Worker; el mismo Worker dispone del binding Workers AI para el agente, aún desactivado por falta de Access.
- **Pruebas:** Playwright en GitHub Actions; pruebas del Worker y validación JavaScript.
- **Credenciales IGDB:** secretos `TWITCH_CLIENT_ID` y `TWITCH_CLIENT_SECRET` configurados como secretos del Worker; sus valores no se leen ni se exponen.
- **Coste:** objetivo de 0 €. No activar servicios de pago ni añadir métodos de pago sin autorización específica.

### Límite estructural importante

La biblioteca es local a cada navegador. La app publicada no implica que iPhone y Mac compartan automáticamente los mismos datos. Tampoco hay todavía cuentas, usuarios familiares, permisos compartidos ni sincronización de cambios.

## 2.1 Agente IA — estado de integración

- Interfaz propia y accesos contextuales desde Biblioteca, Estadísticas, Rankings y fichas.
- Seis herramientas de solo lectura ejecutadas en el navegador sobre los datos locales; el Worker nunca consulta IndexedDB.
- Modelo configurado: `@cf/ibm-granite/granite-4.0-h-micro`, con function calling.
- Puente first-party en ventana emergente para no depender de cookies de terceros en Safari.
- Worker desplegado con binding `AI`; secreto `AI_ALLOWED_EMAIL_SHA256` creado sin almacenar el correo en el código. Los secretos IGDB existentes se conservaron.
- El endpoint exige `ctx.access`, identidad permitida y `AI_ACCESS_READY=true`. Este último secreto no se ha creado porque Zero Trust / Access todavía no está habilitado en la cuenta. Por tanto, `/ai/status` debe permanecer `available: false` y las consultas siguen en modo local.
- No se almacenan conversaciones, no se envía la biblioteca completa y no se transmiten notas personales, objetivos, anexos ni texto libre por defecto.
- No se ha habilitado facturación ni Workers Paid. La cuota gratuita se mantiene como límite operativo; si se agota, se conserva el modo local.

## 3. Funcionalidades implementadas y publicadas

### 3.1 Biblioteca, fichas y gestión

- Alta, edición, consulta y organización de juegos.
- Estados personalizados y presentación visual diferenciada.
- Progreso, horas, valoración personal, fechas, notas estructuradas, objetivos y anexos.
- Metadatos de IGDB ampliados: sinopsis, storyline, puntuaciones, franquicias, colecciones, modos, temas, perspectivas, clasificaciones, webs, vídeos, motores, palabras clave, capturas, tipos y estados.
- Portadas protegidas frente a sustituciones automáticas; IGDB puede aportar una si falta.
- Los metadatos de IGDB vinculados son de solo lectura por defecto; los datos personales siguen editables.
- Géneros personalizables localmente y protegidos frente a actualizaciones externas.
- Reglas de fechas y progreso, sin sobrescribir fechas históricas.
- Notas múltiples y tipos configurables.

### 3.2 Resumen, estadísticas y rankings

- Tarjetas resumen por estado, con colores asociados; abandonados en rojo.
- Juegos en curso en Resumen.
- Estadísticas por género, estado, compañía, desarrolladora, distribuidora, plataforma jugada, plataformas compatibles, dificultad, fechas, valoraciones y horas, entre otras.
- Categoría «Sin asignar» y filtros desde las distribuciones estadísticas.
- Gráficos cuando aportan valor.
- Bloques estadísticos plegables, reordenables y con preferencias locales.
- Rankings automáticos y manuales, filtros avanzados combinables y orden configurable.
- Rankings por valoración personal, nota crítica y nota IGDB, mostrando como principal la fuente elegida.

### 3.3 IGDB

- Búsqueda y asociación de juegos.
- Consulta de fichas y portadas desde el Worker.
- Actualización selectiva con vista previa y selección de campos.
- Los datos personales no forman parte de los campos que puede sobrescribir una actualización IGDB.
- El usuario conserva la decisión final antes de aplicar cambios.
- Al guardar un juego nuevo seleccionado desde IGDB, la aplicación inicia en segundo plano una consulta individual de Game Pass y, si la ficha es compatible con Xbox, una consulta de precio Microsoft Store.
- El alta principal no espera a esos servicios secundarios y no se revierte si fallan; los datos de enriquecimiento se guardan cuando hay respuesta válida.
- No se ejecuta backfill ni actualización masiva de la biblioteca por esta función.

### 3.4 Xbox Game Pass España

- Catálogo público de España sin iniciar sesión ni conectar una cuenta Microsoft/Xbox.
- Consulta de listas de consola y PC y enriquecimiento con Microsoft Store Display Catalog.
- Indicador automático cuando hay coincidencia exacta y válida para consola Xbox.
- Se evita marcar juegos por coincidencias ambiguas; no se usan coincidencias difusas.
- La actualización del catálogo general se lanza desde Administración, no automáticamente al abrir la app.
- Al añadir un juego nuevo desde IGDB se consulta su inclusión individual en segundo plano, sin modificar los demás juegos.
- Solo actualiza los campos de disponibilidad Game Pass; no cambia estado, progreso, horas, valoración, notas ni otros datos personales.
- No se inventan fechas de entrada/salida, planes o disponibilidad cloud cuando la fuente no los proporciona.
- Issue #101 cerrada tras la implementación.

### 3.5 Xbox Store: precios y ofertas

- Consulta de precios del mercado español mediante el Worker.
- Los precios se muestran en juegos deseados, no como dato central de juegos ya en biblioteca.
- Se corrigió un error que utilizaba `WholesalePrice` como precio de venta.
- Regla actual: `ListPrice` es el precio de consumidor; `MSRP` es referencia; `WholesalePrice` no se utiliza como precio de venta.
- Se excluyen SKU de prueba y disponibilidades no vigentes; se priorizan SKU y rangos de presentación válidos.
- Caché de 30 minutos tanto en Worker como en frontend con nueva clave de caché para invalidar resultados antiguos.
- Precios de referencia verificados en producción:
  - Hollow Knight: Edición Corazón Vacío: 14,99 €.
  - Hollow Knight: Silksong: 19,99 €.
- Estos dos ejemplos coinciden con sus páginas oficiales de Xbox Store España. No implica que se hayan auditado todos los títulos de la lista personal de deseados.

### 3.6 Administración

Menú reorganizado en siete secciones:
1. Configuración de aplicación.
2. Administración de datos.
3. Importación y exportación.
4. Actualizaciones.
5. Servicios e integraciones.
6. Copias de seguridad.
7. Mantenimiento.\n8. Documentación y ayuda, con guía de usuario, catálogo de funcionalidades, tutoriales, preguntas frecuentes, documentación del agente IA, información técnica y accesos rápidos.

La entrada de Administración muestra primero el menú, sin desplegar todos los paneles simultáneamente.

### 3.7 Copias de seguridad locales

Configuración prevista e implementada:
- Nombre base con prefijo de fecha `AAAAMMDD_`.
- Frecuencia diaria, semanal o mensual.
- Número máximo de copias/retención configurable (1–50).
- Selección de carpeta local cuando el navegador ofrece File System Access API.
- Comparación SHA-256 para no escribir una copia idéntica a la última válida.
- Rotación de copias antiguas.
- Historial de copias escritas en la carpeta elegida.
- Restauración desde historial con copia preventiva del estado actual.
- Descarga manual de JSON y restauración desde JSON.

**Limitaciones conocidas:**
- En Mac/Chrome y navegadores compatibles, la app puede guardar en la carpeta elegida, con permisos y mientras el navegador permita ejecutar la tarea.
- Safari en iPhone/iPad no ofrece el selector persistente de carpetas utilizado por esta función. Allí se descarga el JSON y se guarda desde Archivos/iCloud Drive; la restauración se hace desde JSON.
- El scheduler solo puede comprobar al iniciar, al volver a primer plano y mientras la app permanece activa. No es un servicio de segundo plano garantizado.
- Los backups descargados manualmente no se pueden registrar automáticamente en el historial de la carpeta.
- No hay backup automático remoto en iCloud ni en nube desde la PWA.

## 4. Entregas recientes verificadas

### PR #157–#160 — Valoraciones en fichas compactas (fusionadas y publicadas)

- **PR #157:** incorporó inicialmente nota personal, Crítica e IGDB a las fichas compactas.
- **PR #158:** retiró la nota personal de la tarjeta compacta y colocó Crítica e IGDB en una columna a la derecha. Los datos personales no se borraron.
- **PR #159:** trasladó Crítica e IGDB a la misma línea que la valoración personal, a su derecha.
- **PR #160:** refinó la presentación final: valoración personal a la izquierda y Crítica e IGDB una debajo de otra a la derecha, en pequeño y de forma discreta.
- Las pruebas de PR #160 terminaron correctamente antes del merge. El workflow posterior al merge [#650](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53058725944) terminó `completed/success`: Playwright selected browser tests, pruebas Worker IGDB, validación JavaScript y deploy de GitHub Pages correctos.
- El usuario confirmó visualmente que la versión publicada muestra la disposición deseada.
- Cambios limitados a presentación, CSS/JS de tarjetas, pruebas y versionado de caché PWA. No se modificaron datos de biblioteca ni el Worker.


| PR | Alcance | Resultado |
|---|---|---|
| #109 | Integración de catálogo Xbox Game Pass España | Fusionada; Worker integrado |
| #112 | Corrección de carrera en pruebas de inicialización/recarga | Fusionada |
| #113 | Filtros avanzados de Biblioteca y simplificación de Game Pass | Fusionada y publicada |
| #114 | Copias de seguridad locales y adaptación Safari iOS | Fusionada y publicada |
| #144 | Menú de Administración de siete secciones | Fusionada y publicada |
| #146 | Corrección de selección de SKU y precios Xbox Store | Fusionada y Worker desplegado |
| #147–#148 | Diagnóstico temporal de SKU y retirada posterior | Fusionadas; smoke tests normales conservados |
| #149 | Documentación consolidada | Fusionada |
| #150 | Auditoría de catálogos y seguridad de actualización IGDB | Fusionada; CI y despliegue correctos |
| #151 | Separación de plataformas IGDB y catálogo personal | Fusionada; CI y despliegue correctos |
| #152 | Invalidación de caché PWA | Fusionada; CI y despliegue correctos |
| #153 | Diagnóstico y limpieza de cachés técnicas | Fusionada, desplegada y validada por el usuario |
| #154 | Enriquecimiento automático de juegos nuevos desde IGDB | Fusionada, CI y Pages correctos; validada por el usuario |

### Último estado de CI y validación de producción

**Última publicación — PR #160, workflow posterior al merge #650**  
[Ver ejecución](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53058725944), merge `ce701bc755b31a23e678660a889f59b34a1d2481`.

- Job `test`: success.
- Pruebas de navegador seleccionadas (Playwright): success.
- Pruebas del Worker IGDB: success.
- Validación JavaScript: success.
- Job `deploy`: success; publicación de GitHub Pages confirmada.


**Workflow principal — run #636**  
[Ver ejecución](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53023431049), commit `d501e0addaf1f663bd230db1911ba016cdd24000`.

- Job `test`: success.
- Pruebas de navegador seleccionadas (Playwright): success.
- Pruebas del Worker IGDB: success.
- Validación JavaScript: success.
- Job `deploy`: success; publicación de GitHub Pages confirmada.

No se atribuye a este workflow un número concreto de pruebas Playwright porque el resumen consultado solo confirma el resultado del job.

### Resultado de la auditoría local de catálogos — 31-12-2026

El usuario ejecutó el informe en la aplicación publicada y confirmó que funciona:

| Grupo | Resultado |
|---|---|
| Biblioteca | 200 juegos analizados |
| Plataformas | 74 valores de catálogo; 973 referencias: 108 de plataforma principal y 865 de plataformas compatibles IGDB |
| Referencias compatibles IGDB | Las 865 son metadatos externos; no se comparan con el catálogo personal ni cuentan como incidencias o uso del catálogo |
| Plataformas | 0 grupos con incidencias |
| Desarrolladoras | 0 grupos con incidencias |
| Compañías | 0 grupos con incidencias |
| Distribuidoras | 0 grupos con incidencias |

Valores de catálogo sin uso detectados:
- 62 plataformas.
- Desarrolladora «M2».
- Distribuidora «Tiger Electronics».

Los valores sin uso no son incidencias y no se eliminaron. El informe no guarda cambios y la biblioteca real no fue modificada.

**Validación manual del usuario:** «Limpieza ok», auditoría correcta y posteriormente «Todo funciona ok». Se considera validado el bloque de mantenimiento, separación de plataformas y diagnóstico local. No se afirma que cada función histórica o cada copia/restauración se haya probado físicamente en todos los dispositivos.

## 5. Pendientes acordados y decisiones

### Prioridad A — Auditoría de catálogos y consistencia de datos — CERRADA

La auditoría local de solo lectura se ejecutó el 31-12-2026 sobre 200 juegos. Los cuatro grupos revisados (plataformas, desarrolladoras, compañías y distribuidoras) devolvieron 0 grupos con incidencias.

- Las 865 referencias de plataformas compatibles de IGDB se excluyen correctamente del catálogo personal.
- Quedaron 62 valores de plataforma, «M2» como desarrolladora y «Tiger Electronics» como distribuidora sin uso. No son errores y no se eliminaron.
- El usuario confirmó que el informe funciona y que la limpieza de caché también está correcta.
- No hay migración ni corrección masiva de datos pendiente como consecuencia de esta auditoría.

**Decisión:** conservar los valores sin uso. Reabrir la auditoría solo si aparecen incidencias nuevas o se modifica el modelo de catálogos.

### Prioridad B — Actualizaciones IGDB más completas

La consulta y actualización selectiva ya existen. Queda por valorar/mejorar:
- Detectar cambios disponibles en metadatos IGDB y avisar.
- Comparar por juego y campo.
- Permitir aceptar o rechazar cada diferencia.
- Mantener la actualización manual y no destructiva.
- Revisar consistencia con catálogos después de la auditoría.

No convertir las actualizaciones IGDB en sincronización automática silenciosa.

### Prioridad C — Agente de IA de Game Tracker

**Fase 1 — auditoría y arquitectura: DOCUMENTADA el 01-01-2027.** Se ha revisado el código actual y se ha creado [docs/AI_AGENT_ARCHITECTURE.md](AI_AGENT_ARCHITECTURE.md).

Hallazgos principales:
- La fuente de verdad está en el estado local games, cargado desde IndexedDB (gt-db, versión 4) o la instantánea de recuperación localStorage.
- catalogs y rankings también están disponibles en memoria después de init(). La función statistics() y los helpers de filtros y rankings contienen lógica reutilizable, aunque están acoplados al script principal.
- El Worker actual no tiene autenticación general ni endpoint de IA. CORS no impide llamadas HTTP directas.
- El modelo no puede consultar IndexedDB directamente; las herramientas de lectura deben ejecutarse en el navegador y devolver solo los datos mínimos necesarios.

**Decisiones:** primera versión de solo lectura; no enviar biblioteca completa ni notas/anexos por defecto; no guardar conversaciones en servidor; proveedor desacoplado; clave únicamente como secreto del Worker; no habilitar llamadas remotas sin autenticación real, límites de uso y evaluación de coste/privacidad. No se ha modificado código funcional ni datos de usuario.

**Siguientes fases:**
1. Implementar la capa local de herramientas de lectura y pruebas sin llamadas a IA.
2. Evaluar control de acceso y proveedores con cuota gratuita verificable.
3. Implementar el adaptador de IA y la orquestación solo después de resolver el control de acceso.
4. Añadir la interfaz conversacional, pruebas integrales y piloto.

**Restricción:** objetivo de coste cero; no activar servicios de pago ni exponer claves en frontend. El uso de una suscripción ChatGPT no equivale a acceso gratuito a una API.

### Prioridad D — Arquitectura multidispositivo y familiar

Aplazada hasta consolidar los datos:
- Compartir colecciones entre el usuario y miembros autorizados de la familia.
- Permisos de lectura y edición para usuarios autorizados.
- Sincronización entre iPhone y Mac.
- Funcionamiento offline y sincronización al recuperar conexión.
- Resolución de conflictos de edición simultánea.
- Evaluar Supabase para autenticación, base de datos y sincronización, manteniendo el objetivo de coste cero y verificando límites reales antes de adoptar el servicio.

Se habló de reutilizar esta base para **Personal Apps Hub** y aplicaciones futuras. No está implementada en Game Tracker.

### Prioridad E — Histórico personal Xbox (issue #102) — APLAZADO

La integración es independiente de Game Pass. Se investigó la API: el endpoint de historial de títulos de Xbox devuelve juegos donde existe progreso o logros asociados; **no garantiza un historial completo de todos los juegos ejecutados**. Tampoco debemos prometer horas jugadas.

Diseño propuesto si se retoma:
- OAuth Authorization Code con state anti-CSRF y PKCE.
- Intercambio de tokens en Cloudflare Worker; nunca en frontend.
- No pedir contraseñas ni cookies.
- Importación solo lectura, con vista previa y confirmación manual.
- No modificar la biblioteca automáticamente.

Para continuar en el futuro se requiere registrar la aplicación «Game Tracker Xbox» en Microsoft Entra, tipo de cuenta «Personal Microsoft accounts only», con callback:
`https://game-tracker-api.mario-barragan-garcia.workers.dev/xbox/callback`
y configurar `MICROSOFT_CLIENT_ID` y `MICROSOFT_CLIENT_SECRET` como secretos del Worker.

**Decisión vigente:** el usuario dijo expresamente «No estoy pidiendo entrar… dejamos esto por el momento». No iniciar sesión, no pedir credenciales y no continuar esta integración hasta que el usuario la retome.

### Prioridad F — Copias remotas / iCloud

- Se habló de guardar copias automáticamente en iCloud sin seleccionar carpeta.
- La PWA en Safari iOS no puede garantizar escritura silenciosa y periódica en iCloud ni ejecutar tareas de backup en segundo plano.
- Cloudflare R2 se valoró, pero el usuario no quiere añadir método de pago ni asumir riesgo de facturación. No activarlo.
- Mantener backups JSON locales/manuales en iPhone y automatización local donde el navegador lo permita.

### Prioridad G — Importación histórica desde Apple

Se comentó un CSV de Apple con 190 juegos, 126 valoraciones y 31 etiquetas, pero sin progreso, estados ni notas escritas. No se debe inferir ni reconstruir información ausente. La importación o conciliación de ese archivo debe hacerse con vista previa, evitando duplicados y sin sustituir datos personales existentes. No consta una importación masiva completada a partir de ese archivo.

## 6. Ideas futuras fuera del alcance inmediato

- **Personal Apps Hub:** plataforma familiar para agrupar aplicaciones personales, con uso offline siempre que sea posible.
- **Comic Tracker:** aplicación hermana reutilizando componentes comunes, con catálogo de series/números/tomos/ediciones/autores/editoriales.
- **Lector digital:** CBZ, CBR, CB7 y PDF, con progreso y última página.
- Reutilizar la futura arquitectura compartida entre juegos, cómics y otras colecciones.

Estas ideas no deben retrasar la estabilización de Game Tracker.

## 7. Decisiones técnicas y reglas que no debemos romper

1. Coste recurrente objetivo: 0 €; no activar servicios de pago sin autorización específica.
2. No alterar la biblioteca real durante pruebas de desarrollo.
3. No hacer migraciones destructivas ni actualizaciones masivas sin vista previa y confirmación.
4. No fusionar duplicados automáticamente.
5. Preservar siempre estado, progreso, horas, valoración, fechas, notas, objetivos, anexos y personalizaciones del usuario.
6. IGDB/Game Pass/Xbox Store son fuentes externas; sus fallos no deben borrar datos personales ni resultados válidos.
7. Las actualizaciones IGDB son manuales y selectivas.
8. No asumir que Xbox proporciona historial completo ni horas de juego.
9. No subir datos de biblioteca para diagnosticar catálogos.
10. No publicar si hay fallos importantes en CI.
11. Distinguir siempre entre código integrado en `main`, frontend publicado en GitHub Pages y Worker desplegado en Cloudflare.
12. No afirmar pruebas manuales o físicas que no se hayan ejecutado.

## 8. Próxima secuencia recomendada

El bloque de diciembre y el ajuste final de fichas compactas quedan cerrados y validados. No hay correcciones pendientes conocidas derivadas de las últimas entregas.

1. Mantener la documentación al día; esta revisión incorpora las PR #157–#160.
2. Diseñar el agente de IA de Game Tracker empezando por consultas de solo lectura y coste cero.
3. Evaluar la arquitectura de sincronización familiar y multidispositivo, sin implementarla hasta definir permisos, conflictos y almacenamiento.
4. Mantener copias locales y mejorar la recuperación sin activar servicios de pago.
5. Mantener el histórico personal Xbox en pausa hasta que el usuario lo retome.
6. Conservar el modelo de actualización IGDB selectivo y no destructivo.

## 9. Estado de la selección anterior «1, 2, 3, 4 y 6»

La selección de trabajo autorizada a finales de diciembre se consideró cerrada para los puntos 1–4 tras implementar y verificar las funcionalidades correspondientes. El punto 6 era la integración del histórico personal Xbox y permanece aplazado por decisión expresa del usuario. No hay trabajo de esa integración en curso.

## 10. Enlaces de trabajo

- [Aplicación publicada](https://mariobarragangarcia-hub.github.io/game-tracker-/)
- [Repositorio](https://github.com/mariobarragangarcia-hub/game-tracker-)
- [Issues abiertas](https://github.com/mariobarragangarcia-hub/game-tracker-/issues)
- [Pull Requests](https://github.com/mariobarragangarcia-hub/game-tracker-/pulls)
- [GitHub Actions](https://github.com/mariobarragangarcia-hub/game-tracker-/actions)
- [Issue #102 — histórico personal Xbox](https://github.com/mariobarragangarcia-hub/game-tracker-/issues/102)


## 7. Agente IA y centro de ayuda — PR #165

La PR #165 añadió y publicó:
- Pantalla propia Game Tracker AI, integrada visualmente con Game Tracker y con identidad propia.
- Acceso principal desde la navegación y accesos contextuales desde Biblioteca, Estadísticas, Rankings y fichas de juegos.
- Consultas locales deterministas para resumen de biblioteca, juegos en curso, valoraciones, estadísticas, recomendaciones sencillas y consulta de una ficha.
- Herramientas de lectura cerradas, con campos permitidos y resultados acotados. No modifican la biblioteca ni envían datos a un modelo externo.
- Centro de ayuda en Administración con seis categorías documentales y accesos rápidos a secciones existentes.

**Limitación explícita:** el asistente aún no está conectado a un modelo generativo; la interfaz reconoce consultas concretas y las resuelve localmente. La conversación es temporal en memoria. No hay endpoint IA público.

### Próxima fase IA — issue #166

Evaluación preliminar de Workers AI y Cloudflare Access. Antes de conectar un modelo hay que resolver autenticación compatible con el alojamiento estático y Safari/iOS, límites, privacidad y disponibilidad gratuita. No habilitar servicios de pago ni método de pago. Si se agota la cuota gratuita, el asistente debe fallar de forma controlada y las consultas locales seguir funcionando.
