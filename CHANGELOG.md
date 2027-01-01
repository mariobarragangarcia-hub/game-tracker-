# Historial de cambios — Game Tracker

Este documento registra las entregas integradas en el repositorio. Cada entrada enlaza a su Pull Request (PR) original y resume qué se incorporó.

> **Fecha de corte:** 01-01-2027  
> **Rama de referencia:** `main`  
> **Última entrega de frontend comprobada:** PR #168, publicada mediante GitHub Pages en el workflow posterior al merge [#668](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53156869529). **Último despliegue de Worker:** PR #168, validado en [workflow #667](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53156869456) y desplegado en Cloudflare.

## Cómo interpretar el historial

- **Integrada** significa que la PR se fusionó en `main`.
- **Publicada en Pages** significa que el workflow de GitHub Pages terminó correctamente. No debe deducirse solo de que una PR esté fusionada.
- **Worker** es el servicio backend de Cloudflare. Su código puede estar integrado en el repositorio sin que eso demuestre que se haya desplegado en Cloudflare.
- Las entradas describen el alcance de cada PR. No significan que se hayan modificado datos personales de la biblioteca, salvo que se indique expresamente.
- Las PR cerradas sin fusionar no forman parte de las entregas integradas.

## Trabajo documentado — 1 de enero de 2027

- **Agente IA — auditoría y arquitectura inicial:** PR #162 documentó el diseño de solo lectura, minimización de datos, autenticación, privacidad y coste.
- **Herramientas locales:** PR #164 implementó seis herramientas locales de lectura sin proveedor remoto.
- **Interfaz y ayuda:** PR #165 publicó la pantalla del asistente local y el centro de ayuda.
- **Workers AI protegido:** PR #168 añadió el puente autenticado, los endpoints de conversación y el binding Workers AI. El Worker está desplegado, pero el modelo remoto permanece desactivado hasta habilitar Cloudflare Zero Trust / Access y crear su aplicación y política; seguimiento en [issue #166](https://github.com/mariobarragangarcia-hub/game-tracker-/issues/166). Véase [docs/AI_AGENT_ARCHITECTURE.md](docs/AI_AGENT_ARCHITECTURE.md).

## Entregas integradas

### 1 de enero de 2027

| PR | Entrega | Qué se incorporó |
|---|---|---|
| [#168](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/168) | Integración segura con Workers AI | Añade endpoints `/ai/status`, `/ai/bridge` y `/ai/chat`, modelo Granite 4.0 H Micro, seis herramientas de lectura ejecutadas localmente, puente first-party para Safari, validación de identidad y límites. Worker desplegado; Access aún no habilitado, por lo que la IA remota permanece cerrada. CI y Pages publicados en [workflow #668](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53156869529); Worker probado en [workflow #667](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53156869456). |
| [#165](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/165) | Interfaz local del asistente IA y centro de ayuda | Añade pantalla Game Tracker AI, consultas locales deterministas de solo lectura, accesos contextuales desde Biblioteca/Estadísticas/Rankings/fichas y sección Documentación y ayuda en Administración. CI y despliegue Pages posteriores al merge correctos en [workflow #661](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53147598576). No conecta todavía un modelo generativo. |
| [#164](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/164) | Herramientas locales de lectura para el agente IA | Añade seis herramientas locales acotadas para resumen, búsqueda, fichas, estadísticas, rankings y recomendaciones. No realiza llamadas remotas ni modifica datos. CI y despliegue posteriores al merge correctos en [workflow #660](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53132977285). |

| PR | Entrega | Qué se incorporó |
|---|---|---|
| [#160](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/160) | Apilar valoraciones externas en fichas compactas | Crítica e IGDB se muestran una debajo de otra, discretas y alineadas a la derecha de la valoración personal. CI previo y posterior al merge correctos; GitHub Pages desplegado en [workflow #650](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53058725944). El usuario confirmó que el resultado visual es el esperado. |
| [#159](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/159) | Alinear valoraciones externas con la personal | Traslada Crítica e IGDB a la línea de valoración personal, a su derecha. Fue una iteración intermedia sustituida visualmente por #160. |
| [#158](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/158) | Compactar valoraciones externas | Retira la nota personal de las fichas pequeñas y mueve Crítica e IGDB a una columna compacta; los datos personales se conservan. Iteración intermedia de diseño, refinada por #159 y #160. |
| [#157](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/157) | Mostrar valoraciones en fichas pequeñas | Primera incorporación de valoraciones personales, Crítica e IGDB a las tarjetas compactas. La presentación de la nota personal se retiró posteriormente en #158; no se borraron datos. |


### 29 de diciembre de 2026

| PR | Entrega | Qué se incorporó |
|---|---|---|
| [#60](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/60) | Completar iconos de marca y documentación | Integrada y publicada en Pages en la ejecución [#337](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/52415750186); CI de navegador, validación JavaScript, comprobación del Worker y despliegue correctos. Actualiza el PNG de 192 × 192, el manifest y la caché PWA. Falta comprobación visual manual en iPhone. |

### 28 de diciembre de 2026

| PR | Entrega | Qué se incorporó |
|---|---|---|
| [#53](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/53) | Separar plataformas IGDB y completar estadísticas de plataforma jugada | Distingue `game.platform` (plataforma personal/jugada) de `game.platforms` (metadatos IGDB); normaliza alias SNES/Super Nintendo y Mega Drive/Genesis en estadísticas; añade «Sin asignar» y filtro; ajusta diagnóstico, pruebas y caché. **No modifica registros de la biblioteca ni Mass Effect.** |
| [#56](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/56) | Sliders de valoración personal y progreso | Integrada y publicada en Pages; sliders sincronizados con campos numéricos, límites y persistencia. CI y despliegue confirmados. |
| [#57](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/57) | Etiquetas visibles de catálogos | Integrada y publicada en Pages; resuelve IDs a etiquetas legibles en fichas, filtros y estadísticas. CI y despliegue confirmados. |
| [#58](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/58) | Actualización de caché de aplicación | Integrada en main y CI de PR correcto. No se conserva confirmación independiente del despliegue de Pages de esta PR. |
| [#59](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/59) | Nueva identidad visual | Integrada y publicada en Pages en la ejecución [#335](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/52349020647); prueba Playwright del SVG, validación JavaScript y comprobación del Worker correctas. Falta validación visual en iPhone real. |

| [#52](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/52) | Distinguir incidencias de plataforma principal y metadatos IGDB | Desglosa diagnósticos por campo de origen; separa plataforma principal y plataformas IGDB; identifica el campo afectado en referencias inactivas; añade prueba de solo lectura y actualiza la PWA. |
| [#51](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/51) | Recuperar distribuidoras desde IGDB | El Worker solicita el rol publisher a IGDB y devuelve desarrolladoras y distribuidoras por separado; mantiene compatibilidad de respuesta; añade cuatro pruebas unitarias y documentación. **El código del Worker queda en el repositorio; requiere despliegue y comprobación independiente en Cloudflare.** |
| [#50](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/50) | Mejorar controles y desglose de estadísticas | Añade plegado/desplegado de paneles, reordenación con botones y persistencia local; separa estadísticas de plataforma jugada y plataformas compatibles de IGDB; mantiene filtros y añade pruebas. |
| [#49](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/49) | Corregir caché PWA en iOS | Renueva el espacio de caché del Service Worker y la versión de `app.js` para forzar la carga del paquete actualizado en instalaciones existentes. No modifica datos. |
| [#48](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/48) | Documentar mejoras de estadísticas | Añade a `REQUIREMENTS.md` los requisitos STA-007, STA-008 y STA-009. Cambio documental, sin alterar la aplicación. |
| [#47](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/47) | Diagnóstico local de catálogos | Añade diagnóstico de solo lectura para plataformas, desarrolladoras, compañías y distribuidoras: duplicados, variantes, referencias sin correspondencia, valores inactivos y valores sin uso. Se ejecuta localmente y no modifica ni envía la biblioteca. |
| [#46](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/46) | Documentar auditoría de catálogos | Documenta el modelo de los ocho catálogos, relaciones con las fichas y problemas detectados en renombrados, normalización y referencias. No modifica código ni datos. |
| [#45](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/45) | Registro maestro de requisitos | Incorpora `REQUIREMENTS.md` con requisitos, estados, decisiones técnicas, historial y próximos pasos. |

### 27 de diciembre de 2026

| PR | Entrega | Qué se incorporó |
|---|---|---|
| [#44](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/44) | Detección y fusión segura de duplicados | Detecta coincidencias por ID IGDB y títulos normalizados; muestra confianza y motivo; permite comparar y elegir registro principal; resuelve conflictos; combina datos y referencias de rankings; crea copia previa y exige confirmación. Nunca fusiona automáticamente. |
| [#43](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/43) | Ordenar catálogos y normalizar plataformas | Ordena catálogos y desplegables; normaliza espacios y mayúsculas; consolida alias y variantes de Xbox Series X/S bajo Xbox Series X\|S; migra las plataformas personales a nombres canónicos conservando los demás datos del juego. |
| [#42](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/42) | Reordenar Administración | Permite reordenar los 11 bloques principales mediante arrastre y flechas táctiles; guarda el orden; migra preferencias anteriores; coloca «Partida» como primera pestaña de la ficha. |
| [#41](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/41) | Restauración de backups con vídeos URL | Acepta vídeos antiguos guardados como URL de texto y los normaliza al formato actual; conserva listas de objetos y prueba restauración/exportación. |
| [#40](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/40) | Usabilidad de tarjetas, estadísticas y Administración | Mejora tarjetas; agrupa variantes de catálogos en estadísticas sin reescribir los datos; hace interactivas las distribuciones para filtrar; permite reordenar Administración y guarda la preferencia. |
| [#39](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/39) | Unificar actualización masiva manual e IGDB | Reúne selección, filtros y dos modos de actualización; añade edición manual de campos para juegos seleccionados con vista previa y confirmación; conserva el resto de datos y sincroniza catálogos. |
| [#38](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/38) | Sincronizar distribuidoras y priorizar Partida | Sincroniza desarrolladoras, compañías y distribuidoras con catálogos al guardar, restaurar y actualizar IGDB; añade sugerencias de distribuidoras; mueve plataforma personal a «Partida» y la convierte en pestaña inicial. |
| [#37](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/37) | Diferenciar visualmente estados | Añade acentos e iconos/etiquetas de estado en tarjetas y cabeceras de fichas, manteniendo coherencia con el resumen. |
| [#36](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/36) | Selección de juegos para actualización IGDB | Añade filtros combinables y selección explícita de juegos; la consulta se limita a los IDs seleccionados y conserva datos personales. |
| [#34](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/34) | Simplificar iconos de acciones | Unifica acciones de añadir con icono «+»; sustituye Activar/Desactivar por iconos accesibles; reduce tamaño visual manteniendo áreas táctiles. |
| [#33](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/33) | Unificar edición y plegar catálogos | Sustituye botones «Editar» por iconos de lápiz accesibles y organiza los ocho catálogos de Administración en secciones contraíbles. |
| [#32](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/32) | Edición masiva de juegos | Permite filtrar, seleccionar y modificar un campo en varios juegos; muestra lista y vista previa antes de confirmar; valida valores y revierte si falla el guardado. |
| [#30](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/30) | Edición rápida desde fichas | Añade edición inline de campos personales y metadatos seleccionados, con validación, persistencia, feedback y reversión ante error. |
| [#29](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/29) | Búsqueda, filtros y ordenación | Amplía la búsqueda a metadatos y notas, ignora mayúsculas y tildes, admite varios términos y añade ordenación por título, valoración, horas, progreso y actualización. |
| [#28](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/28) | Plataformas y estadísticas interactivas | Amplía el catálogo de plataformas; normaliza alias; mejora navegación móvil; convierte distribuciones estadísticas en filtros de biblioteca y conserva filtros al navegar/recargar. |
| [#23](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/23) | Catálogo independiente de compañías | Añade administración y sugerencias de compañías, separa sus estadísticas de desarrolladoras y propaga renombrados a fichas asociadas. |
| [#22](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/22) | Actualización masiva IGDB compatible con Excel offline | Actualiza metadatos mediante coincidencias exactas, por lotes y con cancelación; preserva datos personales y campos ausentes; mantiene Excel offline de la PR #20. |
| [#20](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/20) | Excel sin conexión | Incluye SheetJS local en el repositorio y en la caché PWA; elimina la dependencia de CDN para Excel y añade pruebas offline. |
| [#19](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/19) | Ampliar estadísticas de compañías y plataformas | Incorpora compañías y plataformas múltiples a los recuentos, evitando duplicar valores de un mismo juego. |
| [#18](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/18) | Mostrar metadatos IGDB ampliados | Presenta argumento, valoraciones y votos, edades, motores, palabras clave, tipo, estado, webs y vídeos en una sección plegable de la ficha. |
| [#17](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/17) | Integrar metadatos IGDB ampliados en fichas | Mapea y persiste nuevos campos IGDB; amplía exportación CSV/Excel y aliases de importación. |
| [#16](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/16) | Preparar Worker IGDB v2 | Añade un Worker Cloudflare aislado con consulta ampliada, normalización de respuesta, pruebas y documentación de secretos. No sustituye por sí solo el Worker activo. |
| [#15](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/15) | Casos límite de importación CSV/TXT/XML | Añade pruebas para BOM, saltos de línea, viñetas, XML, comillas y campos multilínea; comprueba rechazo de duplicados y cancelación sin cambios. |
| [#14](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/14) | Pruebas de importación y backups | Añade pruebas de XLSX, exportación/restauración JSON, rankings y rechazo de XML/JSON malformado. |
| [#13](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/13) | Pruebas de importación y restauración | Comprueba actualización incremental sin duplicados, conservación de campos personales y cancelación de restauración sin alterar la biblioteca. |
| [#12](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/12) | Filtros persistentes | Convierte filtros de estado y Game Pass en botones tipo chip y guarda la selección localmente. |
| [#11](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/11) | Nuevo icono de Game Tracker | Incorpora identidad visual neón, iconos PNG/SVG, manifest y actualización de caché PWA. |
| [#10](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/10) | Validación de importaciones | Valida filas, IDs, títulos y rangos numéricos; rechaza archivos inválidos o duplicados antes de guardar. |
| [#9](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/9) | Almacenamiento, restauración y modo offline | Refuerza respaldo local ante fallos de IndexedDB, migración transaccional, restauración JSON completa y fallback offline del Service Worker. |
| [#8](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/8) | Game Pass y géneros múltiples | Añade disponibilidad Game Pass, modalidad y fecha de comprobación; selección múltiple de géneros; filtros, estadísticas e importación/exportación. |
| [#7](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/7) | Traducción bajo demanda | Añade traducción voluntaria de sinopsis al español, conserva el original y guarda la traducción para reutilizarla. |
| [#6](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/6) | Guardado de progreso y datos IGDB | Refuerza persistencia del progreso; muestra compañía/desarrolladora y distribuidora en tarjetas; completa compañía cuando IGDB no aporta una separada; incorpora traducción voluntaria. |
| [#5](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/5) | Edición de importados y mantenimiento | Corrige edición de campos importados; añade estimación/limpieza de almacenamiento, limpieza de caché y borrado completo con confirmación doble. |
| [#4](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/4) | Importación TXT/XML y mapeo | Añade importación TXT y XML, reconoce encabezados en español/inglés y detecta separadores CSV. |
| [#3](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/3) | Importación/exportación y navegación | Añade exportación JSON/CSV/Excel/PDF imprimible, importación JSON/CSV/Excel y navegación directa desde tarjetas y rankings a la ficha. |
| [#2](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/2) | Fichas, progreso y anexos | Organiza fichas en pestañas; añade progreso, anexos y estado «En deseados»; amplía metadatos editables y presentación de tarjetas. |
| [#1](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/1) | Base de seguimiento de partidas | Añade progreso, objetivos, recursos externos y vista de detalle; valida enlaces y establece pruebas de navegador y CI separada del despliegue. |

## PR cerradas que no forman parte de las entregas integradas

Estas PR no se cuentan como funcionalidades publicadas:

- **#21:** propuesta inicial de actualización masiva IGDB; la evolución integrada quedó en #22.
- **#24, #25, #26 y #27:** intentos/iteraciones que no se fusionaron; el trabajo de estadísticas y plataformas se consolidó posteriormente, especialmente en #28.
- **#35:** sustituida por #36, que se creó desde `main` para evitar arrastrar historial y cambios duplicados.

La PR #31 no aparece en el listado de PR cerradas consultado para este historial; no se le atribuye ningún cambio.

## Versionado

A fecha de este documento, el proyecto utiliza el historial de PR y commits como trazabilidad, pero **no se ha establecido todavía un esquema formal de versiones SemVer ni se han verificado etiquetas de versión publicadas**. Por tanto, no se asignan retrospectivamente números como v1.0.0 a cambios que nunca se etiquetaron.

A partir de ahora, cada entrega funcional debe:
1. Actualizar este archivo con su PR, alcance y fecha.
2. Indicar si cambia frontend, Worker, datos, documentación o pruebas.
3. Registrar las pruebas ejecutadas y su resultado.
4. Distinguir integración en `main`, publicación en GitHub Pages y despliegue del Worker.
5. No declarar una entrega publicada hasta comprobar el despliegue correspondiente.

## Enlaces del proyecto

- [Repositorio](https://github.com/mariobarragangarcia-hub/game-tracker-)
- [Aplicación publicada](https://mariobarragangarcia-hub.github.io/game-tracker-/)
- [Requisitos y hoja de ruta](REQUIREMENTS.md)
- [Pull Requests](https://github.com/mariobarragangarcia-hub/game-tracker-/pulls)
- [GitHub Actions](https://github.com/mariobarragangarcia-hub/game-tracker-/actions)


## 2026-12-29 — Corrección complementaria de identidad visual (PR #60)

- Se actualiza el PNG de 192 × 192 con el mismo emblema SVG para el icono de inicio de iOS y el manifest PWA.
- Se versionan las referencias de manifest e icono y se renueva la caché del Service Worker.
- Se añaden pruebas automáticas de referencias, firma PNG y dimensiones 192 × 192.
- **Estado:** integrada en `main`; CI y GitHub Pages correctos en la ejecución [#337](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/52415750186). La comprobación visual en iPhone real sigue siendo manual.


## 2026-12-29 — PR #63 — Rediseño inicial de interfaz y propiedad de géneros (en revisión)

- Reorganiza el formulario de juego en secciones Personal, IGDB, Otros y Xbox; fechas personales visibles en Personal.
- Divide la ficha de consulta en pestañas Partida, IGDB, Otros, Anexos, Notas y Xbox, manteniendo la información existente.
- Integra las flechas de reordenación dentro de los paneles de catálogo y reduce su tamaño.
- Protege los géneros personalizados y los valores existentes de registros antiguos frente a actualizaciones IGDB; guarda por separado el último género recibido de IGDB y permite restaurarlo desde el formulario.
- Añade pruebas de regresión para fechas tras recarga, pestañas, géneros y controles de ordenación.
- Actualiza versiones de CSS/JS y caché PWA.
- Estado: pendiente de CI completa, revisión y publicación en GitHub Pages. No fusionada.


## 2026-12-29 — PR #78 — Estadísticas, rankings, reglas de negocio y notas estructuradas (integrada y publicada)

- Las estadísticas incorporan «Sin asignar» para juegos con campos vacíos y muestran todas las categorías disponibles, sin truncar por defecto a ocho.
- Se conserva el filtro interactivo de cada distribución, incluida la categoría «Sin asignar».
- Se ajusta el ancho y la distribución de los campos de fecha de inicio y finalización para evitar solapamientos y desbordamiento en móvil.
- La eliminación de rankings utiliza un icono de papelera accesible y mantiene el diálogo de confirmación.
- Se añade un deslizador de horas con escala dinámica: comienza en 20 h, amplía automáticamente el rango al alcanzar el 90 % y se adapta al valor al editar juegos existentes. El campo numérico admite cualquier cifra y nunca se recortan las horas guardadas.
- Se añaden pruebas Playwright para estadísticas vacías, filtrado, horas, eliminación de rankings y desbordamiento de fechas.
- Se actualizan las referencias de recursos y la caché PWA.
- **Estado:** integrada en `main` y publicada en GitHub Pages mediante la ejecución [#411](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/52601451247).


### Ampliación de filtros avanzados de rankings — PR #78 (integrada y publicada)

- El creador de rankings agrupa los filtros en un panel plegable con pestañas General, Catálogo, Valoración y horas, y Otros.
- Añade filtros por compañía, desarrolladora, distribuidora y dificultad, además de rangos mínimo/máximo de valoración personal, horas jugadas y año de lanzamiento.
- Los criterios se combinan y se aplican tanto a rankings automáticos como al selector de juegos de rankings manuales. Se validan los rangos antes de guardar.
- El panel recuerda su estado plegado y la última pestaña seleccionada en el dispositivo.
- **Estado:** integrada y publicada como parte de PR #78; CI completa superada.


## 2026-12-29 — Reglas de negocio y notas estructuradas

- Se añade un módulo de reglas en JavaScript nativo, sin dependencias externas.
- El progreso superior a 0 y el cambio a «Jugando» asignan la fecha de inicio si está vacía.
- El cambio a «Terminado» asigna la fecha de fin; el progreso al 100 % también marca el juego como terminado. Marcarlo terminado manualmente no fuerza el progreso al 100 %.
- Se validan las fechas para impedir que el inicio sea posterior al final. Las fechas manuales y las fechas históricas de finalización se conservan.
- Se elimina también el bloque antiguo «Objetivos opcionales» de la pestaña de partida. La gestión de objetivos queda integrada en Notas.
- Se sustituye el área visible de objetivos opcionales por un sistema de notas múltiples: Objetivo, Nota personal, Estrategia, Coleccionables y Guía / referencia. Los tipos de objetivo y coleccionables admiten Pendiente/Finalizado y fecha de finalización.
- Se incorporan acciones para crear, editar, eliminar, finalizar y reabrir notas.
- La migración convierte los objetivos y notas personales existentes a notas estructuradas sin eliminar los campos heredados.
- Se actualiza la caché PWA y se añaden pruebas automatizadas de reglas, notas y compatibilidad.
- **Estado:** PR #78 fusionada en `main` (commit `34c90ec763e52cd5da28d8086e0da2d3b909295a`). CI completo: 112/112 pruebas superadas, incluido Chromium, pruebas móviles, Service Worker, mapeo de metadatos IGDB del Worker y validación JavaScript. Despliegue de GitHub Pages completado correctamente: https://mariobarragangarcia-hub.github.io/game-tracker/.


## 2026-12-29 — Tipos de notas configurables

- Se incorpora «Tipos de notas» a Administración, integrado en el sistema de catálogos y en su orden plegable.
- Permite crear, renombrar y activar/desactivar tipos de nota.
- Al crear o editar un tipo se define si admite estado Pendiente/Finalizado.
- Los tipos personalizados se conservan en la configuración local y se ofrecen en el editor de notas.
- Se impide desactivar el último tipo activo y las notas existentes mantienen su tipo aunque se desactive.
- **Estado:** integrado mediante PR #79; 113 pruebas superadas, incluido el nuevo test de tipos configurables. Corrección de compatibilidad integrada en PR #81.


## 2026-12-29 — Compatibilidad de catálogos heredados

- Se evita reescribir catálogos heredados al iniciar Game Tracker solo por incorporar el catálogo de tipos de notas.
- Los tipos predeterminados se ofrecen desde el módulo de notas y se copian a la configuración únicamente cuando el usuario los administra.
- Los tipos personalizados guardados siguen cargándose desde la configuración.
- **Estado:** integrada mediante PR #81 y desplegada en GitHub Pages. La suite completa de PR #82 pasó 113/113 pruebas; la ejecución final de `main` (#52605128169) pasó las comprobaciones seleccionadas, el test del Worker IGDB y la validación JavaScript, y completó el despliegue.


---

## 2026-12-31 — Entregas y validación de cierre

**Fecha de corte:** 31-12-2026  
**Rama:** `main`  
**Commit de la última entrega funcional:** [`d501e0a`](https://github.com/mariobarragangarcia-hub/game-tracker-/commit/d501e0addaf1f663bd230db1911ba016cdd24000)  
**Última ejecución de Pages:** [workflow #636](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53023431049), finalizado correctamente.

| PR | Entrega | Alcance y validación |
|---|---|---|
| [#149](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/149) | Documentación consolidada | Añade el estado del proyecto, README, changelog y requisitos como documentación mantenible. |
| [#150](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/150) | Auditoría de catálogos y seguridad de actualización IGDB | Amplía el diagnóstico de plataformas, desarrolladoras, compañías y distribuidoras; añade vista previa selectiva de metadatos IGDB y protección de datos personales. CI y despliegue correctos. |
| [#151](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/151) | Separar plataformas IGDB del catálogo personal | `game.platform` sigue siendo la plataforma personal; `game.platforms` son metadatos externos y no generan incidencias ni uso del catálogo. CI y despliegue correctos. |
| [#152](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/152) | Invalidación de caché PWA | Fuerza la descarga del frontend actualizado tras la auditoría de catálogos. CI y despliegue correctos. |
| [#153](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/153) | Mantenimiento de cachés desde Administración | Diagnóstico de Cache Storage, Service Worker y cuota; limpieza técnica acotada a cachés de Game Tracker, sin borrar biblioteca ni configuración. CI y despliegue correctos. |
| [#154](https://github.com/mariobarragangarcia-hub/game-tracker-/pull/154) | Enriquecimiento automático al añadir juegos desde IGDB | Tras guardar el juego, consulta Game Pass en segundo plano y consulta precio de Microsoft Store si el juego es compatible con Xbox. Los fallos secundarios no cancelan el alta principal. CI y despliegue correctos. |

### Resultado de la auditoría local de catálogos — validación del usuario

- **200 juegos analizados.**
- **Plataformas:** 74 valores de catálogo y 973 referencias: 108 de plataforma principal y 865 de plataformas compatibles IGDB.
- Las 865 referencias de plataformas compatibles IGDB se tratan como metadatos externos: no se contrastan con el catálogo personal ni cuentan como incidencias o uso del catálogo.
- **0 grupos con incidencias** en plataformas, desarrolladoras, compañías y distribuidoras.
- Valores de catálogo sin uso: 62 plataformas, la desarrolladora «M2» y la distribuidora «Tiger Electronics». Son entradas no utilizadas, no errores; no se eliminaron.
- El informe es de solo lectura y no guardó cambios en la biblioteca.

### CI y publicación de PR #154

Workflow principal [#636](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53023431049), commit `d501e0addaf1f663bd230db1911ba016cdd24000`:

- Job `test`: correcto.
- Pruebas Playwright seleccionadas: correctas.
- Pruebas del Worker IGDB: correctas.
- Validación JavaScript: correcta.
- Job `deploy`: correcto; publicación de GitHub Pages confirmada.

El usuario confirmó además que la limpieza de caché, la auditoría y el bloque reciente funcionan correctamente en producción. La PR #154 no modificó el Worker ni requirió un nuevo despliegue de Cloudflare.

- No se modificó la biblioteca real ni se eliminaron valores de catálogo durante esta auditoría.
- El histórico personal Xbox (#102) continúa aplazado. No iniciar OAuth ni solicitar credenciales hasta que el usuario lo retome.
