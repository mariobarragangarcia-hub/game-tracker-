# Catálogo de funcionalidades — Game Tracker

## Biblioteca y fichas
- Añadir juegos manualmente o asociarlos a resultados de IGDB.
- Organizar por estados y géneros personalizables.
- Guardar plataforma jugada, dificultad, horas, progreso, fechas y valoración personal.
- Consultar metadatos IGDB, portadas, sinopsis, plataformas compatibles, compañía, desarrolladora, distribuidora y puntuaciones externas.
- Añadir notas estructuradas, objetivos y anexos.

## Organización y análisis
- Resumen con distribución por estados, métricas y juegos en curso.
- Búsqueda, filtros básicos y avanzados y ordenación.
- Estadísticas por estado, género, compañía, desarrolladora, distribuidora, plataformas, dificultad, fechas, horas y valoraciones.
- Rankings automáticos y personalizados.

## Servicios externos
- Búsqueda y metadatos mediante IGDB a través de Cloudflare Worker.
- Consulta del catálogo público de Xbox Game Pass España.
- Consulta de precios de Microsoft Store España cuando hay compatibilidad identificada.
- Traducción de sinopsis bajo demanda.

Estas funciones requieren conexión y dependen de la disponibilidad y calidad de los servicios externos.

## Administración
- Configuración de apariencia.
- Gestión de catálogos y tipos de notas.
- Importación y exportación de JSON, CSV, Excel, TXT y XML.
- Actualización de metadatos IGDB.
- Integraciones Xbox.
- Copias de seguridad locales.
- Mantenimiento de datos y cachés.
- Centro de documentación y accesos rápidos.

## PWA y modo sin conexión
La aplicación puede instalarse como PWA y utiliza un Service Worker para almacenar recursos de la interfaz. El modo sin conexión permite abrir los recursos almacenados, pero no ofrece los servicios externos ni sincroniza los datos entre dispositivos.

## Asistente Game Tracker AI
La interfaz del asistente ofrece consultas locales de solo lectura para:
- Resumen de biblioteca y distribución por estados.
- Juegos en curso.
- Juegos mejor valorados personalmente.
- Distribuciones estadísticas.
- Recomendaciones basadas en criterios simples y explicables.
- Consulta básica de una ficha por título.

**Limitación actual:** no hay un modelo generativo conectado. Las consultas se resuelven mediante reglas locales deterministas; no es todavía una conversación abierta ni una IA que razone libremente. La conexión futura a un modelo requiere autenticación real, control de uso y validación de privacidad.