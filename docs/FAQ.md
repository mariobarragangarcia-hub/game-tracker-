# Preguntas frecuentes — Game Tracker

## ¿Mis juegos se comparten entre iPhone y Mac?
No. La biblioteca se guarda en el navegador y dispositivo donde utilizas la aplicación. No hay sincronización automática ni cuentas familiares todavía. Puedes mover una copia mediante exportación/importación JSON.

## ¿Qué ocurre si borro los datos del navegador?
Puedes perder la biblioteca local si borras el almacenamiento del sitio o los datos de la aplicación. Mantén copias JSON fuera del navegador. La caché del Service Worker es distinta de la base de datos de la biblioteca.

## ¿Puedo utilizar Game Tracker sin conexión?
Puedes abrir los recursos de la PWA que ya estén almacenados. Las búsquedas IGDB, consultas Game Pass, precios, traducciones y cualquier función remota requieren conexión.

## ¿La nota de IGDB sustituye mi valoración?
No. La valoración personal y las valoraciones externas son campos diferentes. Las actualizaciones de metadatos están diseñadas para preservar los datos personales.

## ¿El asistente es ya una IA generativa?
Todavía no. La pantalla actual usa reglas locales para reconocer algunas consultas y ejecutar herramientas de lectura. No se envía la biblioteca a un modelo externo, no mantiene una conversación generativa abierta y no modifica datos.

## ¿El asistente puede cambiar estados o borrar juegos?
No. Sus herramientas actuales son de solo lectura.

## ¿Cómo hago una copia de seguridad en iPhone?
Exporta JSON desde Administración → Importación y exportación y guarda el archivo en Archivos/iCloud Drive. La restauración se hace desde el mismo apartado.

## ¿Restaurar una copia combina los juegos?
No en el caso de una copia JSON completa. La restauración sustituye los juegos, catálogos y rankings locales y requiere confirmación.

## ¿Por qué una búsqueda online puede fallar?
IGDB, Xbox y Microsoft Store son servicios externos. Comprueba la conexión e inténtalo más tarde. Una incidencia del servicio no debe impedir consultar la biblioteca local.

## ¿Puedo añadir estados, plataformas o géneros?
Sí, desde Administración → Administración de datos, en los catálogos disponibles.

## ¿Está disponible la conexión con mi perfil personal Xbox?
No está implementada actualmente. La consulta del catálogo público de Game Pass no equivale a conectar una cuenta personal Xbox.