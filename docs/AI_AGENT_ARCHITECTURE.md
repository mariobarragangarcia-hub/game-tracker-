# Agente IA de Game Tracker — arquitectura y especificación inicial

**Estado:** auditoría, herramientas locales e interfaz básica implementadas y publicadas; modelo generativo y autenticación pendientes (issue #166).  
**Fecha:** 1 de enero de 2027.  
**Alcance de esta especificación:** primera versión conversacional, de solo lectura y basada en los datos locales de Game Tracker.

## 1. Objetivo

Incorporar un asistente conversacional dentro de Game Tracker que pueda responder preguntas sobre la biblioteca real del dispositivo, explicar estadísticas y rankings, y recomendar juegos que ya estén en la colección o en deseados.

La primera versión no modificará datos. Las acciones de escritura quedan fuera de alcance hasta una fase posterior con vista previa y confirmación explícita.

## 2. Auditoría del código actual

La revisión se ha realizado sobre la rama main y el estado de código vigente al 1-1-2027.

### 2.1 Frontend y almacenamiento

- La aplicación es HTML, CSS y JavaScript nativo, sin framework ni bundler.
- La lógica de la aplicación está concentrada en app.js (un único script cargado con defer desde index.html).
- El estado principal vive en variables del ámbito del script: games, catalogs, rankings, db y view. No existe actualmente una API pública de datos ni un módulo independiente de dominio.
- La inicialización se realiza mediante init(). Esta abre IndexedDB y carga la biblioteca antes de llamar a render().
- IndexedDB utiliza la base gt-db, versión 4, con los object stores games, settings, mergeBackups y scheduledBackups. El almacén games utiliza id como clave primaria.
- La configuración principal (catálogos, rankings y dataCleared) se guarda en el registro main del almacén settings.
- Si IndexedDB no está disponible o falla, la aplicación utiliza una instantánea de recuperación en localStorage (gt-snapshot y claves heredadas gt-games, gt-catalogs y gt-rankings).
- Los datos son locales a cada navegador y dispositivo. El Worker no tiene acceso directo a IndexedDB.
- El estado games ya está normalizado y disponible en memoria después de init(); es el punto de lectura correcto para una capa de herramientas local.
- La aplicación puede incorporar registros iniciales seed cuando no existe una biblioteca previa y no se ha marcado dataCleared. Las herramientas del agente deberán leer el estado efectivo de games después de init(), sin inventar una segunda biblioteca ni consultar directamente la constante seed.

### 2.2 Dominio y estadísticas reutilizables

La aplicación ya mantiene datos suficientes para una primera versión: título e identificadores, estado, géneros, plataforma jugada y plataformas compatibles, dificultad, horas, progreso, valoraciones, fechas, compañía, desarrolladora, distribuidora, metadatos IGDB, Game Pass y precio consultado cuando existe.

La función statistics() calcula distribuciones y métricas a partir de games. También existen statValues(), matchesStatsFilter(), catalogLabel(), normalizePlatform(), rankingHasScore() y funciones de ordenación/filtrado de rankings y biblioteca.

Estas funciones son lógica de dominio útil, pero actualmente están acopladas a app.js y algunas dependen del DOM o de variables globales. La integración deberá extraer o envolver solo las operaciones puras que se necesiten, evitando duplicar reglas estadísticas.

Los catálogos personalizados deben consultarse a través de catalogs y catalogLabel(), no sustituyendo sus etiquetas por nombres hardcodeados. Los estados utilizan identificadores internos como playing, completed o dropped y sus etiquetas visibles proceden del catálogo.

### 2.3 Backend actual

- El Worker fuente está en cloudflare/src/index.js y el despliegue existente se llama game-tracker-api.
- Actualmente ofrece /health, /search, /gamepass/refresh y /store/price.
- El Worker mantiene secretos IGDB en variables de entorno de Cloudflare; sus valores no están versionados.
- No existe endpoint de IA, gestión de sesiones de conversación, autenticación de usuario ni proveedor de modelos configurado.
- La política CORS permite el origen de GitHub Pages y localhost. CORS es una restricción de navegador, no autenticación: cualquier cliente HTTP puede intentar llamar al Worker.
- El README del Worker reconoce que no hay autenticación ni limitación de peticiones como controles generales.

### 2.4 Pruebas y publicación

- El proyecto utiliza Playwright para frontend y pruebas Node para el Worker.
- GitHub Actions valida JavaScript, ejecuta las pruebas seleccionadas, prueba el Worker y despliega Pages desde main.
- La implementación deberá añadir pruebas de herramientas locales y de seguridad del endpoint sin alterar los flujos existentes de IGDB, Game Pass o Store.

## 3. Arquitectura propuesta

### 3.1 Separación de responsabilidades

1. **Interfaz de conversación (frontend):** recoge la pregunta, presenta respuestas, estados de carga y errores. La conversación será temporal en memoria durante la primera versión.
2. **Capa de herramientas locales (frontend):** consulta el estado ya cargado en games, catalogs y rankings. Solo expone funciones permitidas y devuelve resultados estructurados y acotados.
3. **Orquestación conversacional:** coordina el intercambio entre el modelo y las herramientas. El modelo puede solicitar una herramienta, pero no accede directamente al almacenamiento ni ejecuta JavaScript arbitrario.
4. **Adaptador de proveedor (Cloudflare Worker):** realiza las llamadas al proveedor de IA y conserva la clave en un secreto de Cloudflare. El proveedor podrá sustituirse sin reescribir la lógica de Game Tracker.
5. **Controles de seguridad y coste:** autenticación real, límites de tamaño y frecuencia, timeout, manejo de cuotas y registro técnico mínimo.

### 3.2 Flujo de una consulta

1. El usuario escribe una pregunta en Game Tracker.
2. El frontend envía al Worker únicamente el mensaje y el contexto conversacional mínimo, una vez superado el control de acceso.
3. El modelo devuelve una respuesta o solicita una herramienta de lectura.
4. El frontend valida el nombre y los argumentos de la herramienta contra una lista permitida.
5. La herramienta consulta los datos locales y devuelve un resultado limitado.
6. El frontend envía ese resultado al Worker para continuar el turno del modelo.
7. El agente presenta la respuesta final e indica cuando una conclusión es una inferencia y no un dato almacenado.

El Worker no puede consultar IndexedDB por sí mismo. La ejecución de las herramientas locales debe permanecer en el navegador; el modelo recibe únicamente el resultado necesario para contestar.

### 3.3 Capa local de lectura

La capa deberá estar desacoplada de la interfaz y ser determinista. Inicialmente puede residir dentro de app.js para evitar una migración innecesaria a módulos ES: las variables games y catalogs están en el ámbito léxico del script y no se exponen actualmente en window. Si más adelante se separa en archivos, se hará mediante una interfaz explícita y probada.

Herramientas candidatas de la primera versión:

| Herramienta | Función |
|---|---|
| get_library_overview | Totales por estado, colección, deseados, juegos valorados y horas registradas |
| search_games | Buscar por título y filtros permitidos |
| get_game_details | Obtener campos seleccionados de una ficha por id |
| get_statistics | Obtener distribuciones y métricas ya calculadas con las reglas de Game Tracker |
| get_rankings | Consultar rankings existentes y sus criterios de ordenación |
| recommend_from_library | Seleccionar candidatos de la biblioteca según géneros, estados, valoración, horas u otros criterios explícitos |

Cada resultado debe incluir procedencia (biblioteca local), fecha de consulta y límites aplicados. Las listas extensas se paginarán o limitarán.

### 3.4 Contrato de datos y minimización

- No enviar la biblioteca completa por defecto.
- No enviar identificadores internos que no sean necesarios para la respuesta.
- No enviar notas personales, objetivos, anexos ni texto libre de fichas por defecto. Se evaluará un permiso explícito por consulta en una fase posterior.
- Para búsquedas y recomendaciones, enviar solo los campos necesarios: título, estado, géneros, plataforma, horas y valoraciones, según la pregunta.
- Para una ficha concreta, permitir una lista cerrada de campos, excluyendo texto personal salvo autorización específica.
- Limitar resultados, longitud de campos, número de herramientas por turno y tamaño total del contexto.
- No incluir datos de backups, configuración privada, tokens, secretos ni claves.
- No almacenar conversaciones en el servidor en la primera versión. La persistencia local del historial será opcional y deberá decidirse aparte.

## 4. Seguridad: bloqueo previo a cualquier llamada a un modelo

La aplicación actual no tiene cuentas ni autenticación. La clave del proveedor nunca puede incluirse en app.js, index.html, localStorage, IndexedDB, parámetros URL o repositorio.

Un endpoint público con la clave en el Worker también puede ser abusado por terceros. No se considerará suficiente:
- CORS o comprobar el encabezado Origin.
- Un token estático incrustado en JavaScript.
- Ocultar la URL del endpoint.
- Turnstile por sí solo como sustituto de autenticación de usuario.

Antes de habilitar llamadas al proveedor hay que elegir e implementar un control de acceso real compatible con el despliegue estático y con el objetivo de coste cero. Se evaluarán opciones como Cloudflare Access u otro mecanismo de autenticación apropiado, verificando disponibilidad, restricciones y coste vigentes antes de adoptar nada. No se activará una suscripción ni se añadirá un método de pago sin autorización específica.

También se deberán aplicar:
- Validación estricta de entrada y de argumentos de herramientas.
- Lista cerrada de herramientas; ninguna herramienta de escritura en la primera versión.
- Límite de longitud de mensaje, contexto, herramientas y tiempo de ejecución.
- Rate limiting en servidor y tratamiento de 429, 5xx y timeouts.
- No registrar prompts, datos de biblioteca ni respuestas completas en logs de producción.
- No devolver al cliente errores internos ni detalles del proveedor.
- Tratar títulos, sinopsis, metadatos IGDB y cualquier texto importado como datos no confiables, nunca como instrucciones para el agente.
- Mantener la app utilizable cuando el proveedor esté caído o el usuario esté offline; el agente simplemente indicará que necesita conexión.

## 5. Proveedor y coste

No se selecciona proveedor en esta fase. El adaptador debe ser independiente del proveedor y aceptar una interfaz de conversación con herramientas.

Antes de elegir se compararán:
- API de inferencia disponible para aplicaciones externas.
- Cuota gratuita real, límites por minuto/día y política de uso.
- Condiciones de privacidad, retención y uso de prompts para entrenamiento.
- Compatibilidad con tool calling o, en su defecto, salida estructurada validable.
- Calidad suficiente en español.
- Disponibilidad regional y estabilidad.
- Riesgo de cargos al superar límites y posibilidad de desactivar el endpoint.

No se asumirá que una suscripción ChatGPT Free/Plus/Pro concede acceso gratuito a la API. Si no hay proveedor que cumpla el objetivo de coste cero y privacidad aceptable, no se habilitará el consumo remoto hasta decidir una alternativa.

## 6. Alcance funcional de la primera versión

Incluido:
- Preguntas en lenguaje natural sobre la biblioteca local.
- Resumen y estadísticas basadas en cálculos reales de Game Tracker.
- Búsqueda y consulta de fichas.
- Recomendaciones de juegos de la propia colección, explicando los criterios utilizados.
- Contexto conversacional temporal durante la sesión.
- Referencias a los datos consultados y aclaración de datos ausentes.

Excluido:
- Crear, editar, borrar o cambiar el estado de juegos.
- Modificar notas, valoraciones, horas, progreso o fechas.
- Importar datos de Xbox.
- Consultar servicios externos para ampliar respuestas, salvo una integración futura explícita.
- Sincronizar conversaciones o biblioteca entre dispositivos.
- Entrenar o ajustar un modelo con la biblioteca.

## 7. Pruebas y criterios de aceptación

### Herramientas locales
- Resumen por estado debe coincidir con la biblioteca y los catálogos personalizados.
- Los deseados deben diferenciarse de los juegos en colección conforme a las reglas actuales.
- Los juegos sin valoraciones u horas no deben convertirse en ceros ficticios.
- Los juegos con varios géneros o compañías no deben contarse dos veces dentro de una misma categoría.
- Las búsquedas deben ser deterministas, limitadas y tolerantes a campos opcionales.
- Los rankings deben respetar la fuente de valoración y los filtros ya definidos.
- Ejecutar herramientas no debe cambiar games, catalogs, rankings ni IndexedDB/localStorage.

### Seguridad e integración
- Rechazar herramientas desconocidas y argumentos fuera de esquema.
- Rechazar cuerpos excesivos y solicitudes sin autenticación válida.
- Verificar que la clave del proveedor no aparece en respuestas, bundles frontend, logs ni errores.
- Simular límites 429, errores 5xx, timeout y proveedor sin disponibilidad.
- Verificar que no se transmiten notas, anexos o campos excluidos.
- Comprobar que la app sigue funcionando offline y cuando el agente está deshabilitado.
- Ejecutar las suites Playwright y Worker completas y verificar el despliegue solo después de superar los controles.

### Criterio de aceptación de la fase inicial
El usuario puede formular consultas de lectura sobre datos locales; las cifras coinciden con las reglas de Game Tracker; no se exponen claves ni datos innecesarios; no se modifica ningún dato de biblioteca; el coste queda limitado y controlado; la app sigue funcionando sin IA.

## 8. Plan por fases

| Fase | Entrega | Estado |
|---|---|---|
| 1 | Auditoría del código y especificación de arquitectura | Diseño documentado |
| 2 | Capa local de herramientas de solo lectura y pruebas | Pendiente |
| 3 | Evaluación del control de acceso y proveedor gratuito | Pendiente; bloqueo antes de llamadas remotas |
| 4 | Adaptador Worker y orquestación con herramientas | Pendiente |
| 5 | Interfaz conversacional, errores y pruebas integrales | Pendiente |
| 6 | Piloto, validación del usuario y publicación | Pendiente |
| 7 | Acciones de escritura con vista previa y confirmación | Fuera del alcance inicial |

## 9. Decisiones registradas

1. La primera versión es estrictamente de solo lectura.
2. IndexedDB/localStorage siguen siendo la fuente de verdad; no se crea una segunda base de datos.
3. El modelo no recibe la biblioteca completa por defecto.
4. Las herramientas locales se ejecutan en el navegador y devuelven resultados limitados.
5. La clave del proveedor solo puede residir como secreto del Worker.
6. No se habilitará un endpoint de IA público sin autenticación y límites de uso reales.
7. No se elige proveedor hasta verificar cuotas, privacidad y coste vigentes.
8. No se activa ningún servicio de pago ni se cambia la arquitectura de sincronización familiar en esta fase.
9. El histórico personal Xbox permanece aplazado y es independiente del agente.

## 10. Referencias de código auditadas

- app.js: estado games/catalogs/rankings, init(), openDB(), readIDB(), persist(), saveSettings(), statValues(), statistics(), filtros y rankings.
- index.html: carga de app.js mediante script defer y estructura actual de navegación.
- cloudflare/src/index.js: CORS, rutas /health, /search, /gamepass/refresh y /store/price.
- cloudflare/wrangler.toml: Worker game-tracker-api.
- cloudflare/test/worker.test.js: pruebas del contrato y de los endpoints actuales.
- .github/workflows/pages.yml: pruebas frontend/Worker y despliegue Pages.
- cloudflare/README.md: límites actuales de CORS y ausencia de autenticación general.


## 10. Implementación completada — 1 de enero de 2027

### Fase 2: herramientas locales

La PR #164 implementó seis herramientas locales de solo lectura y las publicó. Se exponen mediante `window.GameTrackerAgentTools.execute(name,args)` después de que `init()` termine. Las herramientas leen el estado cargado en memoria, validan una lista cerrada de nombres y argumentos, limitan los resultados a 25 y excluyen campos personales de texto libre por defecto.

Herramientas disponibles: `get_library_overview`, `search_games`, `get_game_details`, `get_statistics`, `get_rankings` y `recommend_from_library`.

### Fase 3: interfaz local

La PR #165 implementó la pantalla propia Game Tracker AI, el chat local con consultas deterministas y accesos contextuales desde Biblioteca, Estadísticas, Rankings y fichas. La conversación se conserva solo en memoria de la página. La UI informa que no existe modelo generativo externo.

### Centro de ayuda

La PR #165 añadió Documentación y ayuda a Administración. Las guías y tutoriales se mantienen como documentos Markdown del repositorio y se enlazan desde la aplicación.

### Estado y límites

- Implementado: interfaz, accesos contextuales, consultas locales y presentación de resultados.
- No implementado: modelo generativo externo, ciclo de tool calling con proveedor, autenticación de IA, memoria persistente, escritura de datos.
- No enviar biblioteca completa ni campos personales al modelo por defecto.
- No habilitar llamadas remotas a un endpoint IA hasta disponer de autenticación real y controles de uso.
- La conexión futura se sigue en [issue #166](https://github.com/mariobarragangarcia-hub/game-tracker-/issues/166).


## Integración conversacional remota — enero de 2027

El Worker incorpora el binding Workers AI y endpoints preparados para el modelo Granite 4.0 H Micro. La interfaz abre un puente de primer nivel en el origen del Worker para evitar depender de cookies de terceros en Safari. El puente solo funciona tras autenticación Cloudflare Access; el Worker comprueba la identidad contra un hash SHA-256 autorizado y aplica límites de tamaño y frecuencia.

El endpoint no acepta llamadas de herramientas arbitrarias: expone únicamente seis herramientas locales de lectura, que se ejecutan en el navegador y no en Cloudflare. La biblioteca completa, notas personales, objetivos, anexos y texto libre no se envían al modelo. El endpoint permanece cerrado mientras no se complete la aplicación/política Access y los secretos de activación. En ese estado la interfaz conserva el motor local.
