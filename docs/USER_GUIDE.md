# Guía de usuario — Game Tracker

Esta guía explica el uso cotidiano de la aplicación. Game Tracker guarda la biblioteca en el navegador del dispositivo; no existe todavía sincronización automática entre Mac, iPhone u otros dispositivos.

## 1. Navegación

- **Resumen:** distribución de la colección por estados, métricas generales y juegos que están en curso.
- **Mi biblioteca:** búsqueda, filtros, ordenación y acceso a las fichas de los juegos.
- **Rankings:** clasificaciones automáticas y rankings personalizados.
- **Estadísticas:** distribuciones y métricas de la colección.
- **Asistente IA:** consultas locales sobre los datos guardados.
- **Administración:** catálogos, importación/exportación, integraciones, copias, mantenimiento y documentación.

## 2. Añadir un juego

1. Pulsa el botón **+** de la cabecera.
2. En **Buscar título**, escribe el nombre y pulsa **Buscar online** para consultar IGDB; también puedes completar la ficha manualmente.
3. Si eliges un resultado, revisa los metadatos cargados.
4. Completa tus datos personales: plataforma jugada, estado, géneros, dificultad, horas, valoración y progreso.
5. Pulsa **Guardar juego**.

Los datos personales y los metadatos externos se mantienen separados. Una actualización de IGDB no debe sobrescribir tus horas, progreso, estado ni valoración personal.

## 3. Gestionar una ficha

Abre una tarjeta para ver la ficha. Las pestañas organizan la información de partida, metadatos IGDB, anexos, notas y datos Xbox cuando están disponibles. Desde la ficha puedes editar los campos permitidos, actualizar el progreso, guardar horas y valoración, y añadir notas o enlaces de referencia.

## 4. Estados y catálogos

Los estados iniciales incluyen Sin estado, Pendiente, En deseados, En cola, Jugando, En pausa, Terminado y Abandonado. En Administración → Administración de datos puedes gestionar los catálogos que la aplicación permite personalizar. Los cambios de catálogo afectan a las etiquetas y opciones disponibles, no eliminan automáticamente juegos.

## 5. Estadísticas y rankings

Las estadísticas muestran distribuciones por estado, género, compañía, desarrolladora, distribuidora, plataforma y otros campos. Cuando una distribución permite filtrar, pulsa una categoría para abrir la biblioteca con ese filtro.

En Rankings puedes utilizar clasificaciones automáticas o crear rankings manuales, aplicar filtros y seleccionar la fuente de valoración disponible.

## 6. Datos y copias

Los datos se guardan en IndexedDB del navegador, con mecanismos locales de recuperación. Exporta una copia JSON completa con regularidad y guárdala fuera del dispositivo. La restauración de una copia completa sustituye los datos locales actuales y requiere confirmación.

En Mac, utiliza un navegador compatible con el acceso a carpetas para configurar copias automáticas locales. En Safari para iPhone/iPad, utiliza la descarga y restauración manual de JSON desde Archivos.

## 7. Asistente

El asistente actual permite consultas locales y deterministas sobre resumen, juegos en curso, valoraciones, estadísticas, recomendaciones y fichas. No está conectado todavía a un modelo generativo externo; consulta únicamente los datos permitidos por las herramientas locales y no modifica la biblioteca.

Para instrucciones paso a paso, consulta [Tutoriales](TUTORIALS.md).