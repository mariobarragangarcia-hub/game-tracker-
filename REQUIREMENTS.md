# Game Tracker — requisitos y estado del proyecto

> Documento maestro del proyecto. Sirve para consultar qué debe hacer la aplicación, qué está implementado, qué se ha verificado y qué queda pendiente.
>
> **Última revisión:** 01-01-2027 (PR #168 fusionada; interfaz, backend Workers AI y documentación actualizados)  
> **Repositorio:** [mariobarragangarcia-hub/game-tracker-](https://github.com/mariobarragangarcia-hub/game-tracker-)

## Estado vigente — 01-01-2027

### Última entrega de interfaz: PR #157–#160

- Las fichas compactas muestran la valoración personal y, cuando existen, las valoraciones de Crítica e IGDB.
- La valoración personal permanece a la izquierda; Crítica e IGDB aparecen apiladas verticalmente a la derecha, en tamaño reducido y con presentación discreta.
- La nota personal no se muestra en las fichas compactas; sus datos permanecen almacenados y disponibles en las vistas correspondientes.
- La PR #160 está fusionada en `main`. El workflow posterior al merge [#650](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/53058725944) terminó correctamente: pruebas Playwright seleccionadas, pruebas del Worker IGDB, validación JavaScript y despliegue de GitHub Pages.
- El usuario confirmó que la disposición final se visualiza correctamente.
- Estas PR no modificaron registros reales de la biblioteca ni el Worker de Cloudflare.

### Estado de proyecto y siguientes bloques

- La PR #168 está fusionada y desplegada. La activación remota del agente IA continúa en la issue #166, bloqueada por la necesidad de habilitar Zero Trust / Access en la cuenta.
- La auditoría local de catálogos continúa cerrada: 200 juegos analizados y 0 grupos con incidencias en plataformas, desarrolladoras, compañías y distribuidoras.
- El agente IA ya tiene herramientas locales, interfaz y backend Workers AI desplegados; el siguiente paso es habilitar Cloudflare Zero Trust / Access y crear la política de acceso para activar la inferencia remota. Issue #166.
- La sincronización multidispositivo/familiar requiere un diseño separado de autenticación, permisos, persistencia compartida, modo offline y resolución de conflictos; todavía no está implementada.
- El histórico personal Xbox (issue #102) continúa aplazado por decisión del usuario.
- Se mantiene el objetivo de coste cero y no se activarán servicios de pago sin autorización específica.

## Cómo leer este documento

Los estados distinguen implementación de validación real:

| Estado | Significado |
|---|---|
| **VERIFICADO** | Implementado y comprobado mediante pruebas y/o despliegue confirmado. |
| **IMPLEMENTADO — validar en uso** | El código está integrado, pero falta comprobar el comportamiento real con la biblioteca o el dispositivo del usuario. |
| **EN CURSO** | Se está analizando o desarrollando. |
| **PENDIENTE** | Acordado, pero todavía no implementado. |
| **BLOQUEADO / POR DECIDIR** | Necesita una decisión, credenciales, validación externa o resolver una dependencia. |
| **APLAZADO** | Idea aceptada para el futuro, fuera de las prioridades actuales. |

Una funcionalidad no se considera verificada solo porque exista código. Las pruebas automatizadas tampoco sustituyen siempre una comprobación con datos reales.

> **Estado vigente:** consulta [docs/PROJECT_STATUS_2026-12-31.md](docs/PROJECT_STATUS_2026-12-31.md). Este documento consolidado actualiza los estados que quedaron obsoletos en apartados históricos de este archivo. La fecha y el resultado de cada entrega se contrastan con sus PR, workflows y despliegues.

## Resumen ejecutivo

| Área | Estado |
|---|---|
| Biblioteca y fichas de juegos | VERIFICADO en CI y validación funcional general del usuario |
| Estados, resumen, estadísticas, filtros y rankings | VERIFICADO en pruebas y uso |
| Catálogos y relaciones entre datos | VERIFICADO en auditoría local: 200 juegos y 0 grupos con incidencias |
| Detección y fusión de duplicados | VERIFICADO en CI y despliegue; siempre requiere confirmación |
| Importación, exportación y copias de seguridad locales | IMPLEMENTADO; las limitaciones de automatización y Safari iOS siguen vigentes |
| IGDB y enriquecimiento al añadir un juego | VERIFICADO en CI y producción; consulta secundaria en segundo plano |
| Xbox Game Pass España | Implementado; actualización de catálogo y consulta individual al añadir desde IGDB |
| Precios Xbox Store España | Worker desplegado; selección de precio validada con productos de referencia |
| Administración y mantenimiento de caché | VERIFICADO por CI y usuario |
| Agente de IA | PENDIENTE |
| Histórico personal Xbox | APLAZADO — issue #102 por decisión del usuario |
| Sincronización entre dispositivos y usuarios | APLAZADO |
| Copias remotas en nube | APLAZADO; no activar R2 ni servicios con riesgo de coste sin autorización |
| Documentación de requisitos | Actualizada con PR #149–#154 y validación del 31-12-2026 |

---

# 1. Biblioteca y gestión de juegos

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| LIB-001 | Añadir juegos a la biblioteca | VERIFICADO | Funcionalidad principal existente. |
| LIB-002 | Consultar y editar fichas de juegos | VERIFICADO | La ficha está organizada por secciones/pestañas. |
| LIB-003 | Mantener información personal del juego: estado, horas, progreso, valoración y notas | IMPLEMENTADO — validar en uso | Estos datos deben preservarse en importaciones, actualizaciones y fusiones. |
| LIB-004 | Mostrar de forma clara el estado del juego en tarjetas y fichas | VERIFICADO | Etiquetas e identidad visual diferenciada por estado. PR #37 y #40. |
| LIB-005 | Mostrar en el resumen los juegos en curso | IMPLEMENTADO — validar en uso | Comprobar el comportamiento final con la biblioteca real. |
| LIB-006 | Evitar que una operación de metadatos sobrescriba datos personales | VERIFICADO en pruebas de flujos concretos | Debe seguir siendo una regla transversal y tener regresión. |
| LIB-007 | Mantener una experiencia adaptable a ordenador y móvil | IMPLEMENTADO — validar en uso | Revisar especialmente iPhone y acceso como aplicación web. |
| LIB-008 | Introducir la valoración personal y el progreso mediante sliders en el formulario y en la ficha | IMPLEMENTADO — validar en uso | Integrado en PR #56; CI y despliegue de Pages confirmados. Valoración: 0–10 con paso 0,1; progreso: 0–100 con paso 1. Mantener el valor numérico visible, sincronizar controles, validar límites y persistir sin modificar otros datos del juego. |

# 2. Resumen, estadísticas y rankings

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| STA-001 | Mostrar tarjetas resumen por estado | VERIFICADO | Colores asociados al estado; abandonados en rojo. |
| STA-002 | Mantener las tarjetas compactas y legibles | IMPLEMENTADO — validar en uso | Ajuste visual solicitado. |
| STA-003 | Estadísticas por género, estado, compañía y consola | IMPLEMENTADO — validar en uso | Revisar consistencia con catálogos y datos reales. |
| STA-004 | Añadir otras estadísticas útiles cuando aporten valor | IMPLEMENTADO — validar en uso | Desarrolladoras, distribuidoras, dificultad, años de finalización, valoraciones y horas registradas. |
| STA-005 | Usar gráficos de barras o sectores cuando ayuden a interpretar datos | IMPLEMENTADO — validar en uso | No convertir toda estadística en un gráfico. |
| STA-006 | Permitir pulsar una distribución estadística para filtrar la biblioteca | VERIFICADO en pruebas | PR #40. |
| STA-007 | Permitir plegar y desplegar cada bloque estadístico | VERIFICADO EN CI — pendiente de despliegue | Controles accesibles por panel; estado plegado recordado localmente. |
| STA-008 | Permitir ordenar los bloques estadísticos y conservar el orden elegido | VERIFICADO EN CI — pendiente de despliegue | Botones arriba/abajo accesibles y persistencia local; sin depender de arrastrar en móvil. |
| STA-009 | Mostrar una distribución de juegos por plataforma jugada | IMPLEMENTADO — validar en uso | Panel «Plataforma jugada» cuenta game.platform; panel independiente «Plataformas compatibles» muestra game.platforms de IGDB. Ambos filtran la biblioteca. |
| STA-010 | Incluir juegos sin plataforma jugada asignada en estadísticas | IMPLEMENTADO — validar en uso | Categoría «Sin asignar» para valores vacíos y «Sin especificar», con filtro a la biblioteca. |
| RAN-001 | Mantener rankings personalizables | IMPLEMENTADO — validar en uso | Revisar referencias al fusionar o modificar juegos. |
| RAN-002 | Reordenar rankings completos y contraer/desplegar cada uno | IMPLEMENTADO Y PUBLICADO — PR #76 | El orden y el estado plegado se conservan; controles accesibles de subir/bajar y expandir/contraer. |
| RAN-003 | Exigir un mínimo configurable de valoraciones en rankings automáticos de Nota crítica y Nota comunidad (IGDB) | EN CURSO | Campo independiente por ranking, 10 por defecto y 0 para desactivar. Usa `aggregatedRatingCount` para crítica e `igdbRatingCount` para comunidad; excluye juegos por debajo del umbral y muestra el recuento en la fila. |

# 3. Catálogos y relaciones de datos

La aplicación dispone de catálogos administrables. Es un área prioritaria porque los valores de catálogo alimentan fichas, filtros, estadísticas e importaciones.

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| CAT-001 | Administrar desde Administración los catálogos que pertenecen a Game Tracker | VERIFICADO | La administración y el diagnóstico están disponibles; los metadatos externos IGDB se distinguen del catálogo personal. |
| CAT-002 | Ordenar alfabéticamente catálogos y opciones de desplegables | VERIFICADO | PR #43. |
| CAT-003 | Normalizar espacios y diferencias de mayúsculas/minúsculas al comparar plataformas | VERIFICADO | PR #43. |
| CAT-004 | Unificar Xbox Series X, Xbox Series S y Xbox Series X|S bajo Xbox Series X|S | VERIFICADO en migración de código | PR #43; preservar los datos asociados a cada juego. |
| CAT-005 | Aplicar alias conocidos de plataformas, por ejemplo PS5 → PlayStation 5 | VERIFICADO en pruebas y auditoría local | La normalización y la separación de referencias externas se validaron; la auditoría actual no detectó incidencias de plataforma. |
| CAT-006 | Auditar cómo se guardan y referencian todos los catálogos | VERIFICADO — 31-12-2026 | Auditoría local ejecutada sobre 200 juegos; 0 grupos con incidencias en los cuatro grupos auditados. |
| CAT-007 | Detectar referencias huérfanas, valores no válidos y variantes equivalentes | VERIFICADO en auditoría local | 0 grupos con incidencias. `game.platform` se audita como plataforma personal; `game.platforms` se trata como metadato IGDB externo. |
| CAT-008 | Revisar alta, edición, renombrado, eliminación y desactivación de valores | PENDIENTE | Comprobar todas las referencias afectadas. |
| CAT-009 | Revisar consistencia entre catálogos, fichas, filtros, estadísticas e importaciones | PENDIENTE | Debe formar parte de la auditoría. |
| CAT-010 | Diseñar, si procede, identificadores estables y migración compatible | PENDIENTE | Decidir después de conocer el modelo actual. |
| CAT-011 | Garantizar que una migración conserva juegos y datos personales | PENDIENTE | Requiere backup, vista previa, validación y pruebas de regresión. |
| CAT-012 | Separar el catálogo de plataforma jugada de los metadatos de plataformas IGDB | VERIFICADO — PR #151 | `game.platform` alimenta el catálogo personal; `game.platforms` se conserva como metadato externo y no genera incidencias ni uso del catálogo. |
| CAT-013 | Simplificar desarrolladoras, compañías y distribuidoras como metadatos externos de IGDB | PENDIENTE — revisar diseño | No crear ni mantener catálogos manuales para datos que son propiedad de IGDB. Conservar los valores existentes en las fichas y revisar compatibilidad antes de retirar controles o catálogos actuales. |
| CAT-014 | Mostrar etiquetas visibles de catálogo de forma coherente en fichas, filtros y estadísticas | EN IMPLEMENTACIÓN | Resolver IDs mediante una función común de presentación; no modificar los valores almacenados. Cubrir estados, plataformas, dificultades, géneros, desarrolladoras, compañías y distribuidoras con pruebas de regresión. |


### Prioridad de la auditoría según los problemas observados

El usuario señala que los problemas más visibles se concentran en **plataformas, desarrolladoras, compañías y distribuidoras**. Por tanto, el diagnóstico y la corrección deben abordar estos cuatro catálogos primero, en este orden de trabajo:

1. **Plataformas:** alias, nombres canónicos, IDs y coherencia de game.platform entre ficha, filtros y estadísticas. game.platforms se conserva como metadato IGDB independiente, sin incorporarlo al catálogo personal.
2. **Desarrolladoras:** normalización de nombres, referencias guardadas en `game.developer`, renombrados y variantes duplicadas.
3. **Compañías:** coherencia entre el catálogo y `game.company`, incluidos renombrados y valores equivalentes.
4. **Distribuidoras:** normalización, referencias guardadas en `game.publisher`, renombrados y variantes duplicadas.

Los demás catálogos también se comprobarán para evitar dejar inconsistencias estructurales, pero no desplazarán este foco prioritario. La corrección debe basarse en el diagnóstico local de solo lectura y conservar los datos personales de cada juego.

### Plan de trabajo por fases — prioridad de catálogos

Prioridad confirmada por el usuario: **plataformas, desarrolladoras, compañías y distribuidoras**.

1. **Diagnóstico local de solo lectura:** medir duplicados y variantes, referencias antiguas, valores huérfanos/inactivos y discrepancias entre catálogos y fichas. No modificar datos.
2. **Plataformas:** corregir equivalencias y referencias; probar Xbox, PlayStation, PC y plataformas personalizadas.
3. **Desarrolladoras:** normalizar nombres y propagar altas, renombrados y fusiones de forma consistente.
4. **Compañías:** revisar y reforzar la propagación de cambios, que ya existe parcialmente.
5. **Distribuidoras:** normalizar nombres y propagar cambios a las fichas.
6. **Revisión global:** géneros, estados, dificultades y etiquetas; regresión de estadísticas, filtros, importaciones, IGDB y edición masiva.

Cada fase debe incluir: vista previa, backup o mecanismo de recuperación cuando haya cambios de datos, pruebas automatizadas, verificación de persistencia y despliegue controlado. No avanzar a la siguiente fase si quedan errores importantes. El diagnóstico no enviará datos de la biblioteca a servicios externos.

### Resultado de auditoría local de producción (31-12-2026)

El usuario ejecutó el diagnóstico en la aplicación publicada después de las PR #150–#152 y confirmó que funciona correctamente:

- 200 juegos analizados.
- Plataformas: 74 valores de catálogo y 973 referencias, desglosadas en 108 referencias de plataforma principal y 865 referencias de plataformas compatibles IGDB.
- Las 865 referencias compatibles IGDB son metadatos externos: no se contrastan con el catálogo personal ni cuentan como incidencias o uso del catálogo.
- Plataformas, desarrolladoras, compañías y distribuidoras: **0 grupos con incidencias**.
- Valores de catálogo sin uso: 62 plataformas, desarrolladora «M2» y distribuidora «Tiger Electronics». No son errores ni se eliminaron.
- El informe es de solo lectura y no modifica la biblioteca.

Este resultado valida el diagnóstico y la separación de plataformas. Los valores sin uso pueden conservarse para futuros juegos; no se recomienda eliminarlos automáticamente.

### Hallazgos de la auditoría estática inicial (28-12-2026) — referencia histórica

La revisión de `app.js` y de las pruebas actuales confirma que los catálogos utilizan modelos distintos:

| Catálogo | Cómo se guarda en los juegos | Hallazgo de mantenimiento |
|---|---|---|
| Estados (`statuses`) | `game.status` guarda el ID estable. | El cambio de etiqueta conserva la referencia. La desactivación avisa si hay juegos asociados y mantiene el estado en sus fichas. |
| Plataformas (`platforms`) | `game.platform` guarda el ID; `game.platforms` guarda una lista de nombres procedentes de metadatos. | La normalización especial de plataformas evita algunos alias duplicados, pero renombrar una plataforma no actualiza los nombres ya guardados ni su presentación en todos los lugares. La desactivación no comprueba referencias existentes. |
| Géneros (`genres`) | `game.genres` guarda una lista de etiquetas, no IDs independientes. | Renombrar el catálogo no actualiza las etiquetas guardadas en los juegos. Las fichas, estadísticas y filtros pueden seguir mostrando o usando el nombre anterior. |
| Desarrolladoras (`developers`) | `game.developer` guarda texto. | El renombrado cambia la etiqueta del catálogo, pero no actualiza el texto guardado en las fichas. Algunas estadísticas resuelven la etiqueta por ID; tarjetas y detalles muestran el valor original. |
| Compañías (`companies`) | `game.company` guarda texto. | Es el único catálogo de texto cuyo renombrado actualiza expresamente las fichas asociadas. Debe revisarse la consistencia de esa actualización y su reversión ante errores. |
| Distribuidoras (`publishers`) | `game.publisher` guarda texto. | El renombrado cambia la etiqueta del catálogo, pero no actualiza el texto guardado en las fichas. |
| Dificultades (`difficulties`) | `game.difficulty` guarda el ID. | La ficha usa etiquetas del catálogo en el desplegable, pero algunas vistas traducen solo los IDs predeterminados; las dificultades personalizadas pueden mostrarse como su ID. La desactivación no comprueba referencias. |
| Etiquetas (`tags`) | No se ha localizado una referencia funcional desde las fichas de juego. | El catálogo aparece en Administración, pero no está integrado en el formulario, filtros o estadísticas actuales. Confirmar si es una funcionalidad futura o un catálogo prescindible antes de modificarlo. |

**Problemas transversales confirmados en el código:**

- `mergeCatalogs` combina entradas por ID exacto; no elimina por sí solo etiquetas equivalentes con IDs distintos.
- `syncLegacyCatalogs` recupera valores de juegos que faltan en los catálogos, pero su comparación no aplica toda la normalización de texto usada por `normalizeCatalogText`.
- La normalización especial y la migración automática están implementadas para plataformas; no existe un mecanismo equivalente y común para el resto de catálogos.
- La edición de etiquetas solo propaga expresamente el cambio a `game.company`; no hay propagación equivalente para géneros, desarrolladoras, distribuidoras ni plataformas.
- Las pruebas actuales cubren altas de catálogos, persistencia y normalización de plataformas, pero no cubren sistemáticamente el renombrado, desactivación y consistencia de referencias de los ocho catálogos.

**Límite de esta auditoría:** el código no permite conocer qué variantes o referencias concretas existen en la biblioteca local de cada usuario. No se ha leído ni enviado ningún dato privado. Se necesita un diagnóstico de solo lectura ejecutado en el propio dispositivo para cuantificar duplicados, referencias antiguas, valores inactivos usados y discrepancias reales.


**Criterio técnico:** no cambiar todavía el modelo de almacenamiento de los catálogos. Primero documentar el modelo real y sus dependencias; después elegir la migración menos arriesgada.

# 4. Duplicados y fusión de juegos

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| DUP-001 | Detectar duplicados por ID de IGDB | VERIFICADO | PR #44. |
| DUP-002 | Detectar títulos equivalentes normalizando texto y números romanos/arábigos | VERIFICADO en pruebas | Ejemplos: Blasphemous 2 / Blasphemous II. |
| DUP-003 | Mostrar candidatos, nivel de confianza y motivo | VERIFICADO en CI y despliegue | Administración → Revisar duplicados. |
| DUP-004 | Comparar fichas y elegir el registro principal | VERIFICADO en CI y despliegue | La decisión corresponde al usuario. |
| DUP-005 | Mostrar vista previa y pedir confirmación explícita | VERIFICADO en CI y despliegue | No hay fusión automática. |
| DUP-006 | Crear copia de seguridad antes de fusionar y permitir restaurar | VERIFICADO en pruebas | Backup en IndexedDB y restauración de la última copia. |
| DUP-007 | Combinar datos sin perder información personal ni anexos | VERIFICADO en pruebas | Conflictos deben resolverse sin sobrescritura silenciosa. |
| DUP-008 | Actualizar referencias de rankings al fusionar registros | VERIFICADO en pruebas | PR #44. |
| DUP-009 | Avisar de posibles duplicados al añadir o importar | VERIFICADO en CI y despliegue | Requiere validar casos reales de uso. |

# 5. Importación, actualización y copias de seguridad

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| IMP-001 | Importar copias de seguridad de la biblioteca | IMPLEMENTADO — validar en uso | PR #41 corrigió compatibilidad con determinados campos antiguos. |
| IMP-002 | Exportar una copia de seguridad completa | IMPLEMENTADO — validar en uso | Debe conservar datos y estructura. |
| IMP-003 | Revisar datos antes de confirmar una importación | IMPLEMENTADO — validar en uso | Reutilizar la detección de duplicados. |
| IMP-004 | Seleccionar registros individualmente o en conjunto mediante filtros | VERIFICADO en pruebas | PR #36 y #39. |
| IMP-005 | Actualizar metadatos online sin alterar datos personales | VERIFICADO en pruebas de flujos concretos | PR #39 y #44; mantener pruebas de regresión. |
| IMP-006 | Normalizar formatos antiguos durante la importación | VERIFICADO en CI | PR #41, incluyendo compatibilidad de vídeos. |
| IMP-007 | Reutilizar selección, filtros y vista previa en nuevas fuentes | PENDIENTE | Diseñar una experiencia común para IGDB y Xbox. |
| IMP-008 | Proteger al usuario frente a importaciones parciales o fallidas | AUDITORÍA IMPLEMENTADA EN PR #76 — CI verificada; pendiente de integración | La suite ya cubre rollback, backups completos, importación incremental y recuperación local; esta fase añade preservación de metadatos de género/traducción en CSV y rechazo de CSV mal formado. |

Nota de auditoría: JSON es la copia de seguridad completa. CSV y Excel son formatos de intercambio tabular; TXT y XML se admiten como fuentes de importación, no como formatos de exportación. La exportación tabular debe conservar también el origen de géneros y los campos de traducción de sinopsis.

# 6. IGDB

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| IGDB-001 | Buscar juegos y obtener metadatos desde IGDB | VERIFICADO en CI y uso | La búsqueda, asociación y alta desde IGDB están operativas; el alta no depende de que terminen las consultas secundarias de Xbox. |
| IGDB-002 | Actualizar metadatos de juegos seleccionados | VERIFICADO en pruebas | PR #39. |
| IGDB-003 | Mantener credenciales fuera del frontend | VERIFICADO en configuración del Worker | `TWITCH_CLIENT_ID` y `TWITCH_CLIENT_SECRET` están configurados como secretos del Worker; los valores no se leen ni se exponen. |
| IGDB-004 | Desplegar y probar el Worker IGDB v2 con el servicio real | VERIFICADO | Worker operativo; pruebas del Worker y smoke tests de producción registrados en las entregas correspondientes. |
| IGDB-005 | Mejorar la calidad y consistencia de los metadatos | PENDIENTE | Depende en parte de la auditoría de catálogos. |
| IGDB-006 | Recuperar y guardar las distribuidoras devueltas por IGDB | VERIFICADO | El Worker solicita y normaliza el rol publisher; la aplicación puede guardarlo. No realiza backfill automático de juegos existentes. |
| IGDB-008 | Mapear correctamente los roles de desarrolladora, compañía y distribuidora recibidos desde IGDB | VERIFICADO en Worker y diagnóstico | `companies` incluye las empresas; `developers` y `publishers` filtran por sus respectivos roles. Una empresa puede pertenecer a varias listas. |
| IGDB-009 | Detectar cambios disponibles en metadatos IGDB y avisar al usuario | PENDIENTE | No actualizar automáticamente. Mostrar qué juegos y campos tienen cambios disponibles. |
| IGDB-010 | Aplicar actualizaciones IGDB solo tras selección y confirmación explícitas | VERIFICADO | La actualización selectiva utiliza selección y vista previa; preserva los datos personales y los campos no seleccionados. |
| IGDB-011 | Permitir editar géneros y conservar las modificaciones locales frente a futuras actualizaciones IGDB | VERIFICADO en CI | Los géneros personalizados y su origen se conservan frente a actualizaciones IGDB; el cambio requiere una selección explícita. |
| IGDB-012 | Enriquecer en segundo plano los juegos nuevos añadidos desde IGDB con datos de Game Pass y precio Xbox | VERIFICADO — PR #154 | Tras guardar el juego, consulta Game Pass individualmente y consulta precio Microsoft Store si es compatible con Xbox. Los fallos secundarios no deshacen el alta. No modifica masivamente juegos existentes. |

# 7. Integración Xbox

La integración debe añadirse dentro de los módulos existentes **Importar** y **Actualizar**, no como módulos independientes.

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| XBX-001 | Evaluar fuentes y APIs que permitan consultar datos de Xbox | EN CURSO / investigación pendiente | Validar disponibilidad real, términos, límites y fiabilidad. |
| XBX-002 | Autorizar la cuenta mediante OAuth/consentimiento seguro | PENDIENTE | Nunca pedir ni almacenar la contraseña Microsoft. |
| XBX-003 | Mantener la integración en modo solo lectura | PENDIENTE | No realizar acciones en la cuenta Xbox. |
| XBX-004 | Importar juegos usando filtros y selección existentes | PENDIENTE | Incluir detección de duplicados, revisión y confirmación. |
| XBX-005 | Actualizar solo los datos que Xbox proporcione realmente | PENDIENTE | Comparar cambios antes de aplicarlos. |
| XBX-006 | Preservar estados, notas, valoraciones, progreso y datos personales | PENDIENTE | No sobrescribir información propia. |
| XBX-007 | No inventar ni poner a cero las horas de juego cuando la fuente no las facilite | PENDIENTE | Ausencia de dato no equivale a cero. |

**Condición previa:** no implementar hasta demostrar qué datos se pueden obtener realmente y bajo qué condiciones. No asumir que Microsoft ofrece una API pública general para todo el historial.

# 8. Agente de inteligencia artificial

Objetivo: un asistente especializado en la biblioteca, útil desde iPhone y Mac, con coste de uso controlado.

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| AI-001 | Consultar biblioteca y estadísticas mediante lenguaje natural | PENDIENTE | Primera fase; solo lectura. |
| AI-002 | Analizar hábitos y recomendar juegos de la propia biblioteca | PENDIENTE | Segunda fase. |
| AI-003 | Proponer acciones sobre juegos | PENDIENTE | Nunca ejecutar cambios sin confirmación. |
| AI-004 | Mostrar vista previa antes de aplicar cambios | PENDIENTE | Tercera fase. |
| AI-005 | Diseñar una arquitectura multi-proveedor | PENDIENTE | Evaluar Gemini y Groq, sus cuotas gratuitas y condiciones vigentes. |
| AI-006 | Permitir elegir proveedor principal y alternativo | PENDIENTE | Selector visible y controlado por el usuario. |
| AI-007 | Cambiar automáticamente al proveedor alternativo al agotarse la cuota o ante fallos transitorios | POR DECIDIR | Falta confirmar si el usuario quiere fallback automático. |
| AI-008 | No generar costes ni activar proveedores de pago sin autorización | PENDIENTE | Objetivo de coste total: 0 €. |
| AI-009 | Proteger las claves API en el servidor/Worker | PENDIENTE | Nunca exponerlas en frontend ni repositorio. |
| AI-010 | Seguir permitiendo funciones locales sin IA | PENDIENTE | La aplicación no debe depender del proveedor de IA para operaciones básicas. |

**Restricción importante:** ChatGPT Free de la web/app no se puede reutilizar como API integrada en Game Tracker. La integración debe usar proveedores con API y cuotas propias; sus condiciones y límites gratuitos se comprobarán antes de implementarlos.

# 9. Seguridad, almacenamiento y fiabilidad

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| SEC-001 | No exponer credenciales o secretos en el frontend | PENDIENTE de auditoría global | Revisar código, configuración y despliegues. |
| SEC-002 | Crear copias de seguridad antes de operaciones destructivas | VERIFICADO en fusión de duplicados | Extender a migraciones e importaciones. |
| SEC-003 | Poder recuperar datos ante errores de migración o importación | PENDIENTE | Definir estrategia global de recuperación. |
| SEC-004 | Validar entradas y datos externos antes de guardarlos | PENDIENTE de auditoría | IGDB, Xbox, backups y formularios. |
| SEC-005 | Mantener los datos personales en el dispositivo salvo autorización explícita | PRINCIPIO DE DISEÑO | La auditoría debe ser local; no subir bibliotecas para diagnosticar. |
| SEC-006 | Añadir pruebas de regresión para operaciones que modifican varios registros | EN CURSO | Prioridad alta para catálogos, fusiones y actualizaciones masivas. |

# 10. Arquitectura futura y sincronización

Estas funcionalidades están aplazadas hasta estabilizar la aplicación actual.

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| ARC-001 | Usar Game Tracker como base de una plataforma de aplicaciones personales | APLAZADO | Idea Personal Apps Hub. |
| ARC-002 | Compartir bibliotecas entre miembros autorizados de la familia | APLAZADO | Con permisos de lectura y edición. |
| ARC-003 | Sincronizar datos entre iPhone y Mac | APLAZADO | La biblioteca actual es principalmente local por dispositivo. |
| ARC-004 | Mantener funcionamiento offline y sincronizar al recuperar conexión | APLAZADO | Requiere diseñar conflictos y cola de sincronización. |
| ARC-005 | Evaluar Supabase para base de datos, autenticación y sincronización | APLAZADO | No iniciar antes de consolidar el modelo de datos. |
| ARC-006 | Usar Google Drive como copia de seguridad, no como base de datos concurrente | DECISIÓN DE DISEÑO | Evitar sobrescrituras y conflictos por edición simultánea. |

# 11. Ideas de aplicaciones futuras

| ID | Requisito | Estado | Notas |
|---|---|---|---|
| FUT-001 | Crear Comic Tracker como aplicación hermana | APLAZADO | Reutilizar núcleo común, con modelo de cómics propio. |
| FUT-002 | Gestionar series, números, tomos, ediciones, autores y editoriales | APLAZADO | Dominio específico de cómics. |
| FUT-003 | Leer CBZ, CBR, CB7 y PDF | APLAZADO | Lector con progreso y última página. |

---

# 12. Decisiones técnicas y de producto

| ID | Decisión | Motivo / consecuencia |
|---|---|---|
| ADR-001 | Priorizar herramientas y servicios gratuitos | Presupuesto objetivo de 0 €, sin suscripciones ni costes ocultos. |
| ADR-002 | No fusionar duplicados automáticamente | El usuario debe revisar y confirmar cualquier fusión. |
| ADR-003 | Mostrar vista previa antes de operaciones masivas o destructivas | Reducir errores y pérdida de datos. |
| ADR-004 | Crear backup antes de fusiones y migraciones | Permitir recuperación. |
| ADR-005 | Preservar siempre los datos personales del usuario | Los metadatos externos no deben sustituir notas, progreso, horas o valoraciones. |
| ADR-006 | Mantener Xbox dentro de Importar y Actualizar | Reutilizar la experiencia y evitar módulos redundantes. |
| ADR-007 | Integración Xbox solo lectura y sin contraseñas | Reducir riesgos de seguridad y alcance. |
| ADR-008 | Separar proveedor de IA de la lógica del agente | Poder cambiar de proveedor sin rehacer la aplicación. |
| ADR-009 | No iniciar sincronización multiusuario todavía | Primero estabilizar catálogos, datos y operaciones actuales. |
| ADR-010 | Diagnosticar los datos locales sin subir la biblioteca | Privacidad y control del usuario. |
| ADR-011 | Las actualizaciones IGDB se realizan solo bajo decisión explícita del usuario | Evitar cambios inesperados; detectar y avisar, mostrar diferencias y pedir confirmación antes de aplicar. |
| ADR-012 | El género se puede personalizar localmente aunque IGDB lo proporcione inicialmente | El valor elegido por el usuario prevalece frente a futuras actualizaciones hasta restaurar explícitamente el valor externo. |
| ADR-013 | Mantener administrables solo los catálogos que pertenecen a Game Tracker | Reducir duplicidad y evitar administrar manualmente entidades que son metadatos de IGDB; conservar géneros como campo editable. |

# 13. Registro de cambios del proyecto

| Fecha | PR / referencia | Cambio | Estado |
|---|---|---|---|
| 31-12-2026 | PR #149 | Documentación consolidada del proyecto | Fusionada |
| 31-12-2026 | PR #150 | Auditoría de catálogos y seguridad de actualización IGDB | Fusionada; CI y despliegue correctos |
| 31-12-2026 | PR #151 | Separación de plataformas IGDB y catálogo personal | Fusionada; CI y despliegue correctos |
| 31-12-2026 | PR #152 | Invalidación de caché PWA | Fusionada; CI y despliegue correctos |
| 31-12-2026 | PR #153 | Diagnóstico y limpieza de cachés técnicas desde Administración | Fusionada; CI y despliegue correctos; validada por el usuario |
| 31-12-2026 | PR #154 | Enriquecimiento automático de nuevos juegos IGDB con Game Pass y precio Xbox | Fusionada; CI y Pages correctos; validada por el usuario |
| 31-12-2026 | Auditoría local de catálogos | 200 juegos analizados, 0 grupos con incidencias | Validada por el usuario; solo lectura |

# 14. Próximos pasos acordados

El bloque de trabajo de diciembre queda cerrado y validado en producción. La auditoría local no detectó incidencias y el usuario confirmó que las últimas funciones funcionan correctamente.

Prioridades futuras, sin trabajo actualmente en curso:

1. **Agente de IA de Game Tracker:** diseñar primero consultas de solo lectura, con coste cero y claves protegidas en servidor.
2. **Sincronización entre dispositivos y familia:** diseñar autenticación, permisos, almacenamiento compartido, modo offline y resolución de conflictos; evaluar Supabase antes de adoptarlo.
3. **Experiencia de copias de seguridad:** continuar mejorando recuperación y validación; mantener el flujo JSON en Safari iOS. No activar backups remotos/R2 sin autorización de coste.
4. **Histórico personal Xbox (#102):** sigue aplazado. No retomar OAuth ni pedir credenciales hasta que el usuario lo solicite.
5. **Actualizaciones IGDB:** mantener el modelo selectivo y no destructivo; cualquier ampliación debe preservar campos personales y mostrar vista previa.
6. **Catálogos:** no hay correcciones de datos pendientes derivadas de la auditoría actual. Conservar los valores sin uso y revisarlos solo si aparece una necesidad real.

No se considera pendiente ninguna corrección del bloque de mantenimiento, auditoría de catálogos o enriquecimiento automático de altas IGDB.

---

## Reglas para mantener este documento actualizado

- Cada funcionalidad nueva debe tener un ID y un estado.
- Cada PR que cambie el comportamiento debe actualizar este documento si afecta a un requisito.
- Al fusionar una PR, anotar el número y el resultado de las pruebas.
- Marcar **VERIFICADO** solo cuando exista evidencia de pruebas y/o despliegue; si falta comprobarlo en el dispositivo o con datos reales, indicarlo.
- Si una decisión cambia, actualizar la tabla de decisiones y explicar brevemente el motivo.
- Mantener los requisitos pendientes visibles: no borrarlos cuando se pospongan; cambiar su estado y explicar por qué.


## Identidad visual

- **BRD-001 — Sustituir el distintivo provisional «GT» por un emblema propio** — PRIORIDAD: BAJA — ESTADO: IMPLEMENTADO — validar en uso. PR #59 incorpora el SVG a la navegación y al favicon. PR #60 actualiza el PNG de 192 × 192 utilizado por el icono de inicio de iOS y el manifest, renueva la caché PWA y añade pruebas automáticas de referencias, formato y dimensiones. Queda pendiente la comprobación visual en un iPhone real; las pruebas automáticas no certifican el comportamiento de instalación de iOS.

# 15. Rediseño de interfaz y propiedad de los datos

Estos requisitos se acordaron el 29-12-2026. La prioridad es simplificar la aplicación y hacer explícito quién controla cada dato, sin eliminar información ni cambiar registros existentes durante el rediseño.

| ID | Requisito | Prioridad | Estado | Dependencias / notas |
|---|---|---|---|---|
| UI-001 | Reorganizar el formulario de juego en secciones Personal, IGDB, Otros y Xbox | ALTA | IMPLEMENTADO EN PR #63 — CI y despliegue verificados; validar en uso | Personal primero; secciones diferenciadas con tonos neutros oscuros y jerarquía clara. Mantener todos los campos y funcionalidades actuales. |
| UI-002 | Mantener la ficha de consulta y mejorar la identificación visual del origen de los datos | ALTA | IMPLEMENTADO EN PR #63 — CI y despliegue verificados; validar en uso | Conservar el diseño actual; separar visualmente Personal, IGDB, Otros y Xbox sin colores estridentes. |
| UI-003 | Preparar una pestaña Xbox en la ficha sin simular información | BAJA | PENDIENTE | Puede indicar que la integración está pendiente; no mostrar datos ficticios. Depende de la arquitectura de la ficha. |
| UI-004 | Mostrar fechas de inicio y finalización en la sección Personal y garantizar su edición y persistencia | ALTA | IMPLEMENTADO EN PR #63 — CI y despliegue verificados; validar en uso | `startedAt` y `completedAt` ya existen en el modelo, formulario y detalle. La revisión inicial indica que se cargan y guardan en `submit`; hay que probar el recorrido completo y mejorar su ubicación/visibilidad. |
| UI-005 | Hacer más compactas y discretas las flechas de ordenación en Administración | MEDIA | IMPLEMENTADO EN PR #63 — CI y despliegue verificados; validar en uso | Integrarlas dentro del panel de cada catálogo, reducir su tamaño y mantenerlas visibles con el acordeón cerrado. Se trata de los controles ↑/↓, no de fechas. |
| UI-006 | Mantener la edición completa de los campos actuales, con metadatos secundarios plegables cuando convenga | ALTA | PENDIENTE | No eliminar controles ni perder campos. Probar móvil y escritorio. |
| CAT-015 | Separar catálogos propios de metadatos externos | ALTA | EN CURSO — auditoría estática posterior a PR #63 | Estados, plataforma jugada y dificultad personal permanecen administrables. Géneros siguen editables. Desarrolladoras, compañías, distribuidoras y plataformas compatibles proceden de IGDB y no deben convertirse en catálogos manuales por defecto. El catálogo de etiquetas debe evaluarse antes de retirarlo. |
| DAT-001 | Proteger los campos personales frente a actualizaciones IGDB | CRÍTICA | EN CURSO — los campos personales no están en el merge IGDB; falta regresión global y cerrar controles de edición | Estado, plataforma jugada, valoración, progreso, horas, fechas, objetivos y notas nunca deben ser sobrescritos por metadatos externos. |
| DAT-002 | Mantener género editable aunque IGDB proporcione el valor inicial | ALTA | IMPLEMENTADO EN PR #63 — CI y despliegue verificados; validar registros antiguos en uso | Guardar el origen IGDB y la personalización local de forma diferenciada. Las actualizaciones posteriores conservan el género local hasta que el usuario elija restaurar el valor IGDB. Definir migración segura para registros existentes. |
| DAT-003 | No aplicar cambios IGDB sin aviso, selección y confirmación | ALTA | PENDIENTE | El usuario elige cuándo actualizar. No hay sincronización silenciosa ni automática. |

### Clasificación inicial de campos

| Grupo | Campos | Propietario / regla |
|---|---|---|
| Personal | Estado, plataforma jugada, dificultad personal, valoración, progreso, horas, fechas de inicio/fin, objetivos y notas | Game Tracker / usuario. Siempre editables y protegidos ante IGDB. |
| IGDB | Título, portada, lanzamiento, desarrolladora, compañía, distribuidora, plataformas compatibles, sinopsis, nota y demás metadatos externos | IGDB. Solo lectura por defecto; actualizar mediante selección y confirmación. |
| Géneros | Géneros iniciales de IGDB, con posibilidad de edición local | Propiedad mixta con sobrescritura local explícita; la elección del usuario prevalece hasta restaurar explícitamente el valor externo. |
| Otros | Game Pass, enlaces, anexos y campos auxiliares | Game Tracker / usuario, salvo que un campo tenga un origen externo claramente identificado. |
| Xbox | Datos que una integración futura pueda recuperar de forma verificable | Fuente Xbox; todavía no implementado ni simulado. |

### Auditoría técnica inicial (29-12-2026)

- El formulario actual está definido en `index.html` como un único bloque largo. Los datos personales y metadatos IGDB están mezclados; las fechas `startedAt` y `completedAt` aparecen al final, después de los metadatos avanzados.
- `form(game)` carga ambos campos de fecha desde el registro existente. `submit(event)` los incluye en el objeto guardado. La ficha de consulta también muestra las dos fechas y `inlineEditConfig` admite edición de ambas. Por tanto, la causa del problema de visibilidad/persistencia todavía no está demostrada: debe reproducirse y probarse antes de atribuirla a un fallo de almacenamiento.
- `mergeIGDBMetadata(existing, online)` actualmente sustituye `genres` por los géneros devueltos por IGDB en una actualización. No existe aún un indicador de personalización local para ese campo. Debe añadirse protección explícita antes de considerar terminada la política de propiedad.
- El formulario contiene controles editables para varios metadatos IGDB y Administración expone ocho grupos de catálogos. La simplificación requiere inventariar dependencias y conservar compatibilidad con los registros actuales; no borrar catálogos ni campos de forma directa.
- `adminMoveControls()` genera las flechas ↑/↓ de reordenación de Administración. En PR #62 se integran dentro del panel del catálogo, con menor tamaño, en vez de mostrarlas en una barra externa.

### Secuencia de implementación

1. Cerrar esta documentación y revisar el inventario completo de campos y dependencias.
2. Completar la PR #62: formulario por secciones, ficha por origen de datos, controles de ordenación compactos y protección de géneros.
2. Rediseñar el formulario, sin alterar todavía el modelo de almacenamiento.
3. Añadir pruebas de creación, edición, recarga y exportación de fechas.
4. Rediseñar la ficha de consulta de forma conservadora.
5. Simplificar Administración después de clasificar los catálogos y definir compatibilidad.
6. Implementar la sobrescritura local de género y el flujo de aviso/confirmación IGDB en una fase separada.
7. Validar todas las fases con CI, despliegue y comprobación manual en iPhone.


# 16. Auditoría posterior a PR #63 — propiedad de datos IGDB

**Fecha:** 29-12-2026  
**Base auditada:** `main` en `b735b478fc7e21f941958b2fb54be4386c3e9746`.  
**Alcance:** lectura estática de `index.html`, `app.js`, `worker/src/index.js` y pruebas Playwright. No se han leído datos locales de la biblioteca ni se ha llamado a IGDB.

### Resultado de PR #63

- PR #63 está fusionada en `main`; el workflow posterior a la fusión terminó correctamente en los jobs `test` y `deploy`.
- El rediseño de formulario/ficha y la reorganización de controles de Administración están integrados.
- `form(game)` guarda `igdbGenres` y `genresCustomized`; `mergeIGDBMetadata` conserva el género local si está personalizado y actualiza la copia `igdbGenres`.
- La compatibilidad trata como personalizados, por seguridad, registros antiguos vinculados a IGDB que tienen géneros pero carecen de la nueva marca.
- La política de solo lectura para otros metadatos IGDB **todavía no está implementada**. El formulario mantiene controles editables y la ficha conserva edición inline de varios campos IGDB.

### Inventario de campos y propiedad provisional

| Grupo | Campos actuales | Propietario / regla propuesta |
|---|---|---|
| Identidad interna | `id`, `igdbId`, `createdAt`, `updatedAt` | Game Tracker. IDs internos estables; `igdbId` identifica el registro externo asociado. |
| Personales | `status`, `platform`, `difficulty`, `rating`, `hours`, `progress`, `startedAt`, `completedAt`, `objectives`, `notes` | Usuario. Siempre editables y nunca sobrescritos por IGDB. |
| IGDB | `developer`, `company`, `publisher`, `releaseYear`, `releaseDate`, `cover`, `summary`, `storyline`, `igdbRating`, `igdbRatingCount`, `aggregatedRating`, `aggregatedRatingCount`, `totalRating`, `totalRatingCount`, `franchise`, `gameSeries`, `gameModes`, `themes`, `playerPerspectives`, `platforms`, `ageRatings`, `videos`, `websites`, `gameEngines`, `keywords`, `gameType`, `gameStatus` | IGDB. Solo lectura por defecto cuando exista `igdbId`; actualización únicamente mediante comparación y selección explícita. |
| Géneros | `genres`, `igdbGenres`, `genresCustomized` | Híbrido. Valor inicial IGDB; edición local permitida; conservar personalización y ofrecer restauración del valor externo. |
| Título | `title` | IGDB en juegos vinculados: solo lectura. Los juegos manuales mantienen el título editable. Un nombre personalizado futuro deberá ir en un alias independiente. |
| Game Pass | `gamePassStatus`, `gamePassPlan`, `gamePassLastChecked` | Game Tracker / usuario. No procede de IGDB. |
| Otros datos locales | `resources`, `annexes` y sus elementos | Game Tracker / usuario. Preservar en todas las actualizaciones. |
| Traducción | `summaryEs`, `summaryTranslatedFrom`, `summaryOriginal` | Datos derivados/locales. La traducción no debe confundirse con el texto fuente de IGDB; invalidar traducción solo cuando cambie el original al que corresponde. |

**Nota:** esta tabla es el inventario funcional observado en el formulario, el guardado y el merge IGDB. Antes de programar la política definitiva hay que revisar también importación/exportación, migraciones y otros caminos de escritura para descubrir campos heredados o secundarios.

### Hallazgos técnicos confirmados

1. **Edición:** PR #72 implementa campos IGDB de solo lectura en juegos vinculados, edición manual para juegos sin asociación y género editable. La PR #76 añade pruebas explícitas para título bloqueado en fichas vinculadas y editable en juegos manuales.
2. **Actualización masiva:** PR #76 sustituye la aplicación directa por dos fases. La consulta crea una vista previa sin escribir en la biblioteca; cada diferencia se puede aceptar o rechazar individualmente. Solo el botón de aplicación confirmada persiste los campos seleccionados. Cambiar la selección de juegos descarta la vista previa anterior.
3. **Campos personales:** la lista permitida de campos de la vista previa contiene únicamente metadatos IGDB y los campos híbridos de género/traducción. Estado, plataforma jugada, dificultad, valoración personal, horas, progreso, fechas, objetivos, notas y Game Pass no se pueden seleccionar ni sobrescribir desde esta actualización.
4. **Géneros y traducciones:** `igdbGenres` conserva la fuente externa; los géneros personalizados y la marca local `genresCustomized` se mantienen. Si los géneros de la ficha no están personalizados y cambian por la consulta, aparecen como diferencia seleccionable. Las traducciones locales (`summaryEs`, `summaryTranslatedFrom`) no se sobrescriben ni se borran automáticamente.
5. **Catálogos:** PR #72 retira las acciones de administración manual de desarrolladoras, compañías y distribuidoras. Se conservan valores históricos y el diagnóstico. Los catálogos personales permanecen administrables.
6. **Roles IGDB (modelo confirmado por el usuario):** `companies` representa todas las empresas relacionadas; `developers` y `publishers` mantienen sus roles independientes. El campo escalar `company` sigue temporalmente por compatibilidad. PR #65/#66 incorporan el modelo al Worker y al frontend.
7. **Título y portada:** el título original queda de solo lectura en juegos vinculados; los juegos manuales mantienen el título editable. Un alias personalizado, si se incorpora, será un campo independiente. Las portadas existentes no se sustituyen automáticamente; IGDB solo propone una portada si la ficha no tiene ninguna.
8. **Credenciales:** el Worker lee `TWITCH_CLIENT_ID` y `TWITCH_CLIENT_SECRET` de `env`. Esta integración no modifica secretos ni configuración de Cloudflare. El despliegue real del Worker y sus credenciales siguen pendientes de comprobación.

### PR abierta antigua

La PR #31 (`feature/bulk-edit-games`) sigue abierta, pero su `base_sha` es anterior a las PR recientes y GitHub informa `mergeable: false`. No se fusiona ni se cierra automáticamente. Antes de reutilizarla habrá que comparar su rama con `main`, revisar conflictos y comprobar que su edición masiva respeta la nueva propiedad de datos.

### Estado de la implementación IGDB en PR #76

- **Fase A — propiedad de datos:** decisiones cerradas. El título original es de solo lectura en juegos vinculados; los juegos manuales siguen editables. Un alias futuro será independiente. Roles de compañía diferenciados.
- **Fase B — controles de edición:** implementada en PR #72; pendiente de integrar en `main`. Metadatos IGDB de solo lectura en juegos vinculados; género y datos personales editables; catálogos IGDB sin acciones de administración manual.
- **Fase C — detección:** implementada en PR #76. Consulta juegos seleccionados y genera diferencias por juego/campo sin modificar biblioteca ni catálogos.
- **Fase D — aplicación:** implementada en PR #76. El usuario acepta o rechaza campos individuales; la acción confirmada guarda los cambios y crea un snapshot. Los campos personales quedan fuera de la lista permitida.
- **Fase E — validación:** CI de la nueva vista previa pendiente en la última versión de la rama. Debe cubrir consulta sin escritura, rechazo de campos, aplicación parcial, preservación de datos personales, errores/cancelación y persistencia. La validación visual en móvil y escritorio queda pendiente.

**Criterio de seguridad:** consultar, cancelar o descartar una vista previa no modifica la biblioteca. Solo los campos seleccionados y aplicados expresamente pueden cambiar. La PR #76 sigue abierta; no se ha fusionado ni desplegado.

## 17. Integración de compañías IGDB en el frontend — 29-12-2026

- El Worker devuelve `companies` como lista canónica de todas las empresas relacionadas; `developers` y `publishers` mantienen sus roles independientes. El campo escalar `company` sigue existiendo temporalmente por compatibilidad.
- El frontend debe conservar `companies` como array al asociar un resultado IGDB, editar/guardar el juego, actualizar metadatos y realizar importaciones/exportaciones.
- Las fichas y estadísticas deben utilizar todas las compañías. Los juegos históricos que solo contienen `company` deben seguir mostrándose mediante un fallback conservador; no se debe deducir que `developer` equivale a todas las compañías.
- No se migran ni se sobrescriben registros históricos. No se asigna un array de compañías inferido a partir del campo `company` escalar.
- La validación debe cubrir importación, detalle, estadísticas, edición/guardado y exportación. La compatibilidad con CSV/JSON debe conservar las listas.
- La siguiente fase de interfaz pendiente incluye: mover la búsqueda IGDB al inicio del formulario, crear una sección Xbox Game Pass y retirar la sección redundante, alinear los controles de ordenación de todos los bloques de Administración con sus desplegables y sustituir «Mostrar/Ocultar» en Estadísticas por un icono de desplegar.

## 18. Ajustes de interfaz solicitados — 29-12-2026

- Mover la búsqueda de títulos IGDB al primer bloque del formulario, antes de Personal y fuera de la sección IGDB.
- Retirar la sección redundante «Otros» del formulario y la pestaña «Otros» de la ficha. La última pestaña de la ficha se llamará «Xbox» y agrupará dos bloques claramente diferenciados: «Xbox» (integración con el perfil, pendiente) y «Xbox Game Pass» (disponibilidad, modalidad y fecha de comprobación). En el formulario, el bloque también se identificará como «Xbox» y los campos de Game Pass quedarán bajo el subtítulo «Xbox Game Pass».
- Integrar las flechas de subir/bajar en la cabecera de cada bloque de Administración, alineadas con el desplegable o título del bloque; evitar una barra de controles separada.
- Sustituir el texto «Mostrar/Ocultar» en los paneles de Estadísticas por un icono de desplegar/contraer, conservando etiquetas accesibles.
- Mantener todos los IDs y datos actuales de Game Pass para no alterar la persistencia ni las exportaciones.


## 19. Propiedad de metadatos IGDB y catálogos personales — PR #72

- Los campos de metadatos IGDB se muestran en solo lectura cuando una ficha tiene igdbId. La edición manual de esos campos sigue disponible para juegos sin asociación IGDB.
- Los géneros son la excepción: permanecen editables y las personalizaciones locales se conservan frente a futuras consultas.
- Los campos personales (estado, plataforma jugada, dificultad, valoración, horas, progreso, fechas, objetivos y notas) siguen editables y fuera del merge de IGDB.
- Desarrolladoras, compañías y distribuidoras dejan de exponerse como catálogos administrables. Sus valores históricos y los arrays heredados se conservan; el diagnóstico sigue disponible.
- La edición masiva no permite modificar metadatos IGDB de juegos asociados. Se conserva para registros sin asociación.
- El título original queda en solo lectura cuando la ficha está vinculada a IGDB. Si se incorpora un nombre personalizado, deberá almacenarse en un campo de alias independiente, sin sustituir el identificador ni el título original.
- Las portadas existentes quedan protegidas frente a reemplazos automáticos. IGDB solo aporta una portada cuando el registro todavía no tiene una. Las portadas históricas se tratan como protegidas por defecto.
- La actualización IGDB sigue siendo manual. PR #76 incorpora consulta sin escritura, comparación campo por campo, selección individual y aplicación confirmada con snapshot; pendiente de CI final, revisión visual, merge y despliegue.
- No se borran registros ni catálogos heredados, ni se ejecutan migraciones destructivas.


## 20. Ajustes de estadísticas, fechas, rankings y horas — 29-12-2026

| ID | Requisito | Estado | Criterio |
|---|---|---|---|
| STA-011 | Mostrar «Sin asignar» en las distribuciones estadísticas | IMPLEMENTADO Y PUBLICADO — PR #78; CI completa superada | Incluir juegos sin género, compañía, desarrolladora, distribuidora, plataforma, dificultad, fecha de finalización o valoración; los filtros deben devolver los registros correspondientes. |
| STA-012 | Mostrar todas las categorías estadísticas disponibles | IMPLEMENTADO Y PUBLICADO — PR #78; CI completa superada | Evitar truncar distribuciones a ocho categorías; mantener el orden por frecuencia y etiqueta. |
| LIB-009 | Incorporar un deslizador de horas jugadas | IMPLEMENTADO Y PUBLICADO — PR #78; CI completa superada | Slider de escala dinámica: empieza en 0–20 h y amplía automáticamente el rango al alcanzar el 90 % (50, 100, 200, 500, 1000 h y tramos superiores). Al editar, el rango se adapta al valor existente; el campo numérico admite cualquier valor y nunca se recorta. |
| UI-014 | Evitar desbordamiento de fechas personales | IMPLEMENTADO Y PUBLICADO — PR #78; CI completa superada | Los campos de inicio y finalización deben adaptarse al ancho del formulario, especialmente en móvil. |
| RAN-005 | Sustituir la acción textual de eliminar ranking por un icono | IMPLEMENTADO Y PUBLICADO — PR #78; CI completa superada | Icono de papelera con nombre accesible y confirmación antes de borrar. |


## 21. Filtros avanzados para rankings — PR #77

| ID | Requisito | Estado | Criterio |
|---|---|---|---|
| RAN-003 | Organizar los filtros del creador de rankings en un panel plegable con pestañas | IMPLEMENTADO Y PUBLICADO — PR #78; CI completa superada | El panel recuerda si está contraído y la última pestaña seleccionada; pestañas General, Catálogo, Valoración y horas, y Otros. |
| RAN-004 | Ampliar criterios de filtrado de rankings | IMPLEMENTADO Y PUBLICADO — PR #78; CI completa superada | Combinar estado, plataforma jugada, género, compañía, desarrolladora, distribuidora, dificultad y rangos mínimo/máximo de valoración, horas y año de lanzamiento. Validar que el mínimo no supere el máximo y aplicar los criterios también al selector de rankings manuales. |


## 22. Reglas de negocio y notas estructuradas — 29-12-2026

| ID | Requisito | Estado | Criterio |
|---|---|---|---|
| RUL-001 | Asignar fecha de inicio al registrar progreso mayor que 0 | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Solo si no existe fecha de inicio; conservar fechas manuales. |
| RUL-002 | Asignar fecha de inicio al cambiar el estado a «Jugando» | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Solo si no existe fecha de inicio. |
| RUL-003 | Asignar fecha de fin al cambiar el estado a «Terminado» | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Solo si no existe fecha de fin. |
| RUL-004 | Completar automáticamente al alcanzar el 100 % | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Cambiar estado a «Terminado» y asignar fecha de fin si falta. Terminar un juego manualmente no fuerza el 100 %. |
| RUL-005 | Validar coherencia de fechas | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Rechazar fecha de inicio posterior a la fecha de finalización. |
| RUL-006 | Guardar fecha de finalización en objetivos finalizados | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Cada nota con estado conserva su propia fecha de finalización. |
| RUL-007 | Reabrir objetivos | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Al reabrir, volver a pendiente y eliminar su fecha de finalización. |
| RUL-008 | Validar progreso | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Progreso entero entre 0 y 100 en formulario e importaciones. |
| NOT-001 | Admitir varias notas por juego | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Cada nota tiene identificador, tipo, título y texto. |
| NOT-002 | Admitir tipos de nota con o sin estado | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Tipos iniciales: Objetivo, Nota personal, Estrategia, Coleccionables y Guía / referencia. Los tipos con estado usan Pendiente/Finalizado. |
| NOT-003 | Migrar objetivos y notas existentes | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Convertir objetivos antiguos y texto personal a notas estructuradas sin borrar los campos heredados ni perder datos. |
| NOT-004 | Gestionar notas desde la ficha | IMPLEMENTADO Y PUBLICADO — PR #78; validado en CI completa 113/113 (PR #81) | Crear, editar, eliminar y cambiar el estado de notas; conservar cambios tras recargar. |

**Decisiones de diseño:** el motor de reglas se implementa en JavaScript nativo, con funciones comunes ejecutadas al guardar los cambios; no añade dependencias. Las fechas se generan con la fecha local del dispositivo. No se sobrescriben fechas existentes. Cambiar un juego terminado a otro estado no borra su fecha histórica. La finalización del juego y el progreso al 100 % son conceptos distintos.


**Validación de la entrega PR #78 (29-12-2026):** 112 pruebas de navegador, móvil y Service Worker superadas; comprobación de mapeo de metadatos del Worker IGDB superada; validación sintáctica de JavaScript superada. GitHub Pages desplegado correctamente en la ejecución [#411](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/52601451247).


| NOT-005 | Administrar tipos de notas desde Administración | INTEGRADO Y PUBLICADO — PR #79 y corrección PR #81 | Crear, renombrar y activar/desactivar tipos; definir si cada tipo utiliza estado Pendiente/Finalizado. Debe quedar al menos un tipo activo. |


**Validación final de tipos de notas configurables (PR #79 y #81):** 113 pruebas de navegador, móvil y Service Worker superadas; comprobación de metadatos IGDB del Worker y validación JavaScript superadas. Despliegue de GitHub Pages completado correctamente en la ejecución [#52605128169](https://github.com/mariobarragangarcia-hub/game-tracker-/actions/runs/52605128169), sobre `main` (`0489d246cf4d917596ea93fc17d79d6b8e93da49`).


---

# 23. Integraciones Xbox separadas — 30-12-2026

Se divide la antigua tarea genérica «Integración Xbox» en dos funcionalidades independientes, con distinto origen de datos, permisos y prioridad.

## 23.1 Catálogo público de Xbox Game Pass — EN CURSO (issue #101)

**Prioridad:** primera integración a desarrollar.

**Objetivo:** consultar la disponibilidad pública del catálogo de Xbox Game Pass para España, sin iniciar sesión ni conectar la cuenta personal Microsoft/Xbox.

**Alcance previsto**
- Disponibilidad por plataforma, como mínimo consola y PC; incluir juego en la nube solo si la fuente lo distingue de forma fiable.
- Mostrar modalidad/plataforma disponible en la pestaña Xbox Game Pass ya existente y en la ficha del juego.
- Registrar fecha de última sincronización y procedencia de los datos.
- Incorporaciones y salidas del catálogo únicamente cuando la fuente aporte fechas fiables; no inferir fechas.
- Relacionar resultados con juegos existentes usando IDs de producto y/o identificadores IGDB cuando haya una correspondencia verificable. Si se recurre a títulos, exigir coincidencia conservadora y evitar falsos positivos por ediciones, bundles o DLC.
- No crear, borrar ni modificar juegos de la biblioteca automáticamente. No sobrescribir estado, plataforma jugada, progreso, horas, valoración ni notas personales.

**Compatibilidad**
- La aplicación ya contiene la pestaña/sección Xbox Game Pass y los campos locales `gamePassStatus`, `gamePassPlan` y `gamePassLastChecked` (PR #68).
- La interfaz actual representa datos guardados manualmente; no debe confundirse con una consulta en vivo.
- Mantener esos campos y exportaciones compatibles. Cualquier ampliación debe ser aditiva y no destructiva.

**Investigación técnica inicial**
- Se han identificado endpoints públicos de catálogo sin autenticación descritos por documentación comunitaria: `catalog.gamepass.com/sigls/v2` para obtener identificadores de producto de grupos del catálogo y Microsoft Store Display Catalog para enriquecer productos.
- Los identificadores SIGL son opacos y pueden cambiar; no se deben hardcodear como constantes sin un mecanismo de descubrimiento/validación y pruebas de regresión.
- La documentación oficial consultada de Microsoft Store describe APIs de derechos y suscripciones de usuarios, que no son equivalentes al catálogo público y no se necesitan para esta integración.
- La disponibilidad por mercado y dispositivo debe verificarse específicamente para España (`ES`) y para consola/PC.
- Estas rutas de catálogo no se han confirmado como una API pública estable con contrato oficial de Microsoft. Antes de programar, probar respuesta real, CORS, límites, cambios de esquema y posibilidad de cachear los datos.
- La solución debe priorizar infraestructura ya disponible y coste recurrente cero.

**Fases**
1. Auditar endpoints y validar catálogo ES real, modalidades, región, CORS y estabilidad.
2. Definir modelo normalizado y estrategia de correspondencia segura con IGDB/biblioteca.
3. Implementar consulta/cache/sincronización en la capa backend apropiada.
4. Integrar UI, filtros y estado de última sincronización.
5. Añadir pruebas automáticas de mapeo, falsos positivos, errores, persistencia y compatibilidad; validar CI y despliegue.

## 23.2 Histórico personal de Xbox — APLAZADO (issue #102)

**Objetivo:** investigar una importación voluntaria de datos asociados al perfil personal de Xbox.

**Datos potenciales, sujetos a disponibilidad real**
- Juegos asociados al perfil.
- Logros y progreso.
- Actividad y fechas, si se exponen.
- Tiempo de juego, solo si la fuente lo proporciona.

**Reglas**
- Integración independiente del catálogo Game Pass; no debe bloquearla.
- Investigar primero APIs oficiales, permisos, autenticación y limitaciones.
- No solicitar ni almacenar contraseñas o cookies de sesión.
- No asumir que existe acceso completo al historial ni a horas jugadas.
- Cualquier importación deberá presentar una vista previa y requerir confirmación expresa; nunca modificar la biblioteca automáticamente.

**Prioridad:** abordar después de completar y validar la integración pública de Xbox Game Pass.


## 24. Criterios de ordenación de Rankings por fuente de valoración — 30-12-2026

| ID | Requisito | Estado | Criterio |
|---|---|---|---|
| RAN-006 | Permitir rankings automáticos por Nota crítica y Nota IGDB | IMPLEMENTADO Y PUBLICADO — PR #105; CI 128/128 superada (run #52753164030) | Cada ranking ordena de mayor a menor por su propia fuente: valoración personal (0–10), Nota crítica (aggregatedRating, 0–100) o Nota IGDB (igdbRating, 0–100). La nota usada para ordenar será también la protagonista visual. Las otras fuentes disponibles y la valoración personal (si existe) se muestran como notas secundarias; la fuente protagonista no se repite. Los juegos sin la nota elegida no entran en ese ranking. Los rankings personales y manuales existentes conservan su comportamiento. |


## 25. Catálogo automático de Xbox Game Pass — implementado

| ID | Requisito | Estado | Criterio |
|---|---|---|---|
| XGP-001 | Consultar catálogo público de España sin autenticación | IMPLEMENTADO | El Worker consulta las listas públicas de consola y PC para el mercado ES y enriquece los identificadores con Microsoft Display Catalog. |
| XGP-002 | Mostrar «Game Pass included» solo cuando el juego esté incluido | IMPLEMENTADO | La etiqueta aparece en la tarjeta y cabecera de ficha únicamente cuando hay coincidencia exacta del título normalizado con un producto de tipo Game presente en el catálogo de consola Xbox. Un juego que solo esté disponible en PC no se marca. |
| XGP-003 | Actualizar la biblioteca a demanda desde Administración | IMPLEMENTADO | Nuevo bloque Xbox Game Pass con botón de actualización masiva, última sincronización y resumen de coincidencias. |
| XGP-004 | Proteger los datos personales y los resultados válidos ante fallos | IMPLEMENTADO | La sincronización solo añade/actualiza campos gamePassCatalog; no modifica título, plataforma jugada, estado, progreso, horas, valoración, notas ni campos heredados. La biblioteca solo se guarda cuando la respuesta es completa y válida. |
| XGP-005 | Evitar falsos positivos y comprobar la fuente real de España | IMPLEMENTADO | Coincidencia exacta sin fuzzy matching; se excluyen DLC y productos que no sean juegos. Prueba de integración contra los endpoints públicos ES de consola, PC y Microsoft Display Catalog. |

**Decisiones técnicas**
- Se reutiliza el Worker Cloudflare existente; no se añade otro servicio ni una suscripción.
- Endpoint POST /gamepass/refresh. El cliente envía únicamente identificadores locales y títulos para emparejarlos; el Worker no escribe en la biblioteca.
- Fuentes: listas SIGL públicas catalog.gamepass.com/sigls/v2 para consola y PC y displaycatalog.mp.microsoft.com/v7.0/products para obtener los títulos de producto. Las listas SIGL no tienen contrato público oficial estable; se incluyen pruebas de integración reales para el mercado ES y se debe vigilar su disponibilidad.
- Las respuestas de las listas SIGL y Microsoft Display Catalog se cachean en la caché de Cloudflare durante 6 horas. El botón de Administración vuelve a emparejar toda la biblioteca con la copia más reciente disponible, sin permitir que un endpoint público fuerce peticiones repetidas al origen.
- Se empareja por título exacto tras normalizar mayúsculas, acentos y puntuación. No se eliminan subtítulos ni sufijos de edición; por tanto, algunos juegos con nombres comerciales distintos pueden quedar sin marcar, preferible a un falso positivo.
- No se infieren planes, fechas de entrada/salida ni disponibilidad en la nube. La etiqueta significa que el juego aparece en la lista de consola Xbox; la lista de PC se conserva para identificar y diferenciar disponibilidad PC-only, pero no activa la etiqueta para el uso actual del usuario en Xbox Series S.
- Los campos heredados gamePassStatus, gamePassPlan y gamePassLastChecked se conservan para compatibilidad, pero ya no gobiernan la etiqueta automática.
- No se ejecuta sincronización automática al abrir la aplicación: la primera y las siguientes actualizaciones se lanzan desde Administración.


**Despliegue y verificación**
- PR #109 fusionada en main (commit 508fef882063b0c81743662495aadd4dcdfce0ad).
- Cloudflare Worker desplegado; versión observada 97c8bcb5. La prueba de producción del endpoint POST /gamepass/refresh devolvió correctamente el catálogo ES con productos.
- La publicación de GitHub Pages quedó pendiente de un problema de selección de artefactos duplicados al reintentar el job. El workflow se ajusta en PR #111 para que el nombre del artefacto incluya el número de intento, permitiendo reintentos sin colisiones.

**Referencias técnicas investigadas**
- [Game Pass API — implementación comunitaria de las listas SIGL y Display Catalog](https://github.com/NikkelM/Game-Pass-API).
- [Xbox Live Protocol — rutas públicas de catálogo y advertencia sobre IDs SIGL opacos](https://github.com/KlugesBuch1/xbox-live-protocol/blob/main/docs/store.md).
- [Catálogo oficial de juegos Xbox Game Pass para España](https://www.xbox.com/es-ES/xbox-game-pass/games).


## Copias de seguridad programadas (BACKUP)

| ID | Requisito | Estado | Criterio |
|---|---|---|---|
| BAK-001 | Configurar nombre base, frecuencia y número máximo de copias | IMPLEMENTACIÓN INICIAL | Nombre final con prefijo AAAAMMDD; retención entre 1 y 50. |
| BAK-002 | Crear copia local en carpeta elegida | IMPLEMENTACIÓN INICIAL | File System Access API; requiere permiso persistente y app abierta. Navegadores sin API usan descarga manual. |
| BAK-003 | Comparar contenido con SHA-256 y descartar duplicados | IMPLEMENTACIÓN INICIAL | Si el hash coincide con la última copia válida del destino, no se escribe archivo ni se consume retención. |
| BAK-004 | Rotación de copias locales | IMPLEMENTACIÓN INICIAL | Eliminar las más antiguas al superar la retención configurada. |
| BAK-005 | Copias en nube privadas | APLAZADO POR DECISIÓN DEL USUARIO | No activar Cloudflare R2 ni añadir método de pago o riesgo de facturación sin autorización específica. |
| BAK-006 | Restauración desde historial local | IMPLEMENTACIÓN INICIAL | Reutiliza importación completa y genera una copia preventiva del estado actual antes de sustituir datos. |
| BAK-007 | Historial de intentos descartados por no haber cambios | PENDIENTE | No deben contabilizarse como copias válidas. |

La comprobación automática del navegador solo puede ejecutarse cuando Game Tracker está abierto o vuelve a primer plano; los navegadores móviles pueden suspender temporizadores y no garantizan escrituras silenciosas en segundo plano.


---

## Agente IA de Game Tracker — diseño inicial (01-01-2027)

**Estado:** arquitectura y auditoría documentadas; implementación pendiente. Véase [docs/AI_AGENT_ARCHITECTURE.md](docs/AI_AGENT_ARCHITECTURE.md).

| ID | Requisito | Estado | Criterio |
|---|---|---|---|
| AI-001 | Consultar la biblioteca mediante lenguaje natural | DISEÑO DOCUMENTADO | Primera versión de solo lectura; datos consultados desde el estado local cargado por Game Tracker. |
| AI-002 | Consultar estadísticas y rankings existentes | DISEÑO DOCUMENTADO | Reutilizar reglas de dominio y catálogos actuales; no duplicar cálculos ni inventar datos. |
| AI-003 | Minimizar los datos enviados al modelo | DISEÑO DOCUMENTADO | No enviar la biblioteca completa ni notas, anexos u otros textos personales por defecto. |
| AI-004 | Proteger la clave del proveedor | PENDIENTE | Solo secreto del Worker; nunca frontend, repositorio, almacenamiento local o URL. |
| AI-005 | Autenticar y limitar el endpoint de IA | BLOQUEO PREVIO | CORS no es autenticación; no habilitar endpoint público sin control de acceso y límites de uso reales. |
| AI-006 | Mantener coste cero | REQUISITO | Evaluar cuotas gratuitas, privacidad y riesgo de cargos; no activar servicios de pago sin permiso. |
| AI-007 | Evitar cambios automáticos en la biblioteca | REQUISITO INICIAL | Sin herramientas de escritura; futuras modificaciones requerirán vista previa y confirmación. |
| AI-008 | Mantener la aplicación operativa sin IA | REQUISITO | El resto de Game Tracker debe seguir funcionando offline o cuando el proveedor no esté disponible. |

**Decisiones:** IndexedDB/localStorage siguen siendo la fuente de verdad; las herramientas de lectura se ejecutarán en el navegador; el Worker será un adaptador de proveedor y no accederá directamente a la biblioteca local. No se selecciona proveedor hasta verificar API, cuotas, privacidad y control de acceso.


## Agente IA — actualización 01-01-2027 (PR #168)

- Se integró la interfaz, el puente first-party y el backend Workers AI con el modelo Granite 4.0 H Micro.
- Las seis herramientas disponibles son de solo lectura y se ejecutan en el navegador sobre la biblioteca local.
- El Worker verifica la identidad Cloudflare Access y el hash de correo autorizado. El secreto de activación `AI_ACCESS_READY` no está configurado porque Zero Trust / Access aún no está habilitado.
- El modelo remoto permanece desactivado; la app usa el motor local hasta completar la activación. No hay persistencia de conversación ni modificación de la biblioteca.
- Sin plan de pago ni método de pago activado. La cuota gratuita de Workers AI es el límite previsto.
