# Revisión del examen final

Fuente: IE - Examen práctico - IDGS 10-A-11 Evaluación final.docx, proporcionado por el alumno. La lista de cotejo asigna 3 % a portada, 3 % a app funcional, 3 % a interfaz móvil, 3 % a PWA instalable, 3 % a service worker y 5 % a función principal. La instrucción también exige API propia o pública y documento Word con enlace al repositorio. El resultado de aprendizaje menciona requisitos adicionales que se implementaron para cubrir el alcance completo.

| Requisito | Evidencia implementada | Verificación |
| --- | --- | --- |
| Web funcional y funcionalidad principal | CRUD de seis entidades en React Native for Web | E2E con altas, consulta, edición, eliminación y recarga |
| Interfaz móvil | Layout adaptable y controles táctiles | Viewport 390 × 844 sin desbordamiento horizontal |
| PWA instalable | Manifest standalone, iconos 192/512, HTTPS | Manifiesto y recursos probados; instalación manual en teléfono pendiente |
| Service worker | Workbox, precaché, fallback y aviso de actualización | Controlador activo y CRUD sin red verificados |
| API propia o pública | GET /api/catalog y GET /api/health | Respuesta válida; métodos de escritura rechazados |
| Splash y Home | Splash de arranque y resumen del taller | E2E |
| Vistas cliente y servidor | Interfaz React Native y /reporte con HTML generado por petición | HTML completo comprobado sin depender del render cliente |
| Datos locales, remotos y offline | localStorage, catálogo propio remoto e importación no destructiva | E2E y pruebas de almacenamiento; error de red no bloquea CRUD |
| Notificaciones | ServiceWorkerRegistration.showNotification con permiso | Llamada real probada en Edge automatizado; visualización física pendiente |
| Elementos físicos del dispositivo | Ubicación opcional de entrega mediante Geolocation API | Coordenadas simuladas con Playwright; GPS físico pendiente |
| Word con portada y enlaces | Reporte de entrega con logo, alumno, matrícula, docente y fechas | Documento generado y revisado visualmente |

## Datos de portada

Universidad Tecnológica de Aguascalientes. Dirección Académica de Tecnologías de la Información. Ingeniería en Desarrollo y Gestión de Software. Proyecto: Muebles Esperanza. Alumno: Santiago Castillo Pedroza. Matrícula: 220255. Grupo: IDGS 10-A. Docente: Ing. Jesús Bryan González Delgado. Asignatura: Metodología para el desarrollo de proyectos. Elaboración: 03/12/2026. Entrega: 08/12/2026.

La nomenclatura se interpreta según la regla escrita del instrumento: `220255-CPS-IDGS10A-ACT1-1.docx`. El ejemplo del archivo original termina en .mp4, pero el entregable explícito pide Word .docx.

## Límites de evidencia

La consulta remota expone el catálogo de ejemplo, no los datos privados del navegador. El CRUD es local; no se promete sincronización entre equipos. La geolocalización depende del hardware y permisos y no siempre procede de un GPS dedicado. Las notificaciones son locales y se emiten durante el uso de la app; no hay proveedor push. La automatización valida comportamiento en Edge y no acredita por sí sola la instalación ni el resultado físico en Android/iOS. La calificación corresponde al docente; esta matriz no asigna una nota.
