# Muebles Esperanza · React Native PWA

Repositorio de entrega: https://github.com/Santiago-KM/muebles-esperanza-pwa

Dirección de publicación HTTPS: https://muebles-esperanza-220255.chicpony512.chatgpt.site

## Actualización con cuentas y Supabase

Se añadió login con pestaña de registro directo y cierre de sesión mediante el SDK oficial de Supabase. Cada cuenta guarda su espacio de trabajo en PostgreSQL con RLS, y mantiene una copia offline separada por usuario. Las revisiones evitan sobrescribir cambios de otro dispositivo. El usuario autorizó desactivar la confirmación de correo para esta entrega académica. Configuración, modelo JSONB, importación de los datos anteriores y límites del modo offline: [guía de Supabase](docs/SUPABASE.md).

Esta función se activa cuando el servidor tiene `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`. En desarrollo sin esas variables se conserva la edición local anterior. La configuración del proyecto y el registro/login/CRUD reales fueron verificados con dos cuentas temporales que se retiraron después de la prueba. El reporte Word anterior describe la entrega local y debe actualizarse al entregar la edición con cuentas.

Entrega independiente de la app Kotlin original. Interfaz con componentes `View`, `Text`, `TextInput`, `Pressable` y `StyleSheet` importados de `react-native`; Vite los resuelve a `react-native-web`. React Native está declarado como dependencia. Esta entrega tiene como destino web instalable; no genera un APK de React Native.

## Ejecutar

Requiere Node.js 22.12 o posterior y npm. Desde esta carpeta:

```powershell
npm ci
npm run build
npm run preview
```

Abrir `http://127.0.0.1:4173`. Para desarrollar: `npm run dev` (puerto 5173). El service worker se genera en la compilación de producción: demostrar instalación y modo sin conexión usando **build + preview**, no el servidor de desarrollo.

No requiere Docker, el backend Kotlin/NestJS anterior, cuentas ni claves externas. El preview incluye una API propia de consulta y una vista HTML generada en el servidor. `npm run build` genera también `dist/server/index.js`, un Worker ESM con todos los recursos incluidos, para publicación HTTPS. En otro dispositivo hay que servirla mediante HTTPS para instalar y activar el service worker; HTTP por IP de LAN no cumple este requisito. Localhost es válido en la computadora.

## Alcance

- CRUD de unidades de medida, insumos, muebles, combos, cotizaciones y pedidos.
- Búsqueda, detalle, validación de campos, confirmación antes de eliminar y protección de referencias.
- Insumos con costo MXN/USD y factor de utilidad; muebles con composición de insumos; combos con composición de muebles.
- Tipo de cambio editable y cálculos con `decimal.js`. Los datos iniciales conservan silla $2,778.00, mesa $4,032.00 y comedor $15,144.00 a tipo de cambio 18.
- Cotizaciones con cliente, estado y líneas; los pedidos copian una cotización. Cambiar el catálogo no modifica los precios de documentos guardados. Editar las líneas de una cotización vuelve a cotizarlas al precio actual; editar solamente nombre, cliente o estado conserva su snapshot.
- Los pedidos permiten editar su nombre, cotización de origen y estado. Mantener la cotización conserva el snapshot; cambiarla copia los datos de la nueva cotización. Es un CRUD académico: no se aplican las transiciones y permisos del backend original.
- PWA con manifiesto, iconos PNG de 192/512 px, modo standalone, caché del shell y aviso de actualización. Interfaz adaptable a teléfono y escritorio.
- Respaldo JSON descargable y restauración con validación y confirmación de reemplazo.
- Pantalla Splash y Home; API propia `GET /api/catalog`, salud `GET /api/health` y vista HTML del servidor `/reporte`.
- Datos remotos de ejemplo consultables desde Datos y respaldo, con importación de registros faltantes sin sobrescribir los existentes. La API es de lectura: el CRUD permanece local, sin sincronización automática ni escritura remota.
- Notificaciones locales con permiso expreso: prueba desde Datos y respaldo y aviso al guardar pedidos. No son push ni recordatorios programados con la app cerrada. Requieren soporte del navegador, service worker activo y HTTPS/localhost.
- Geolocalización opcional del punto de entrega en pedidos. Se consulta solamente al pulsar el botón y aceptar el permiso. Se guarda la coordenada y precisión con el pedido y se puede quitar. La denegación permite continuar con el CRUD.

## Datos locales

Los registros se guardan en `localStorage`, clave `muebles-esperanza-pwa-v1`. Se guardan antes de mostrar éxito; si el navegador rechaza la escritura, la operación muestra error. Los datos son por origen/navegador: `localhost`, `127.0.0.1` y otros puertos tienen almacenamientos diferentes. Los primeros datos se cargan como ejemplo cuando no existe almacenamiento previo. Si los datos existentes no pueden leerse, se muestra un error y se permite restaurar un respaldo sin sobrescribirlos automáticamente.

No hay sincronización entre dispositivos, autenticación ni roles, pagos, analítica o integración con el backend anterior. La API publicada contiene solo ejemplos y no recibe tus registros ni coordenadas. Descargar respaldos periódicamente: borrar datos del navegador, desinstalar con borrado de datos o usar modo privado puede eliminar el trabajo local. Los respaldos de pedidos pueden contener coordenadas si decidiste capturarlas.

## Verificación

```powershell
npm test
npm run build
npm run test:e2e
```

Las pruebas E2E usan Microsoft Edge instalado (`channel: msedge`) y levantan el preview en el puerto 4173. Cubren CRUD de las seis entidades sin red, recarga, restauración, diseño móvil, Splash, consumo de API, HTML del servidor, geolocalización simulada por Playwright y solicitud real a la API de notificaciones con permiso concedido por el navegador de pruebas. No sustituyen la comprobación de GPS y avisos del sistema en un teléfono físico. También verifican el Worker compilado. En CI instalar Edge o cambiar el canal y proporcionar Chromium con Playwright.

Demostración manual:

1. Crear una unidad e insumo; editar y consultar su detalle.
2. Crear un mueble usando ese insumo y un combo usando ese mueble.
3. Crear una cotización para un cliente y un pedido basado en ella.
4. Cambiar el tipo de cambio o un costo y comprobar que los documentos mantienen su total.
5. Recargar y verificar que permanecen los registros.
6. Instalar desde Chrome/Edge, o Safari → Compartir → Agregar a inicio.
7. Tras la primera carga, activar modo sin conexión, recargar y realizar altas, cambios y bajas.
8. Descargar respaldo; eliminar primero pedido, cotización, combo, mueble, insumo y unidad; restaurar el respaldo y comprobar los registros.
9. En Datos y respaldo, consultar la API propia, importar faltantes y abrir la vista del servidor.
10. Activar y probar notificaciones. Guardar un pedido y revisar el aviso del sistema; probar también el permiso rechazado.
11. En un pedido, pulsar Usar ubicación actual, aceptar el permiso y guardar. Revisar el detalle tras recargar; quitarla si no se necesita. Probar con permiso rechazado y guardar sin coordenadas.

## Entrega del examen

La revisión de la lista de cotejo y del resultado de aprendizaje está en `docs/CUMPLIMIENTO_EXAMEN.md`. El documento Word incluye portada con el logo proporcionado, justificación, configuración, resultados de pruebas, evidencias y enlaces. Fecha de elaboración: 3 de diciembre de 2026; fecha de entrega: 8 de diciembre de 2026.

Referencias: [React Native for Web](https://necolas.github.io/react-native-web/docs/setup/) y [Vite PWA](https://vite-pwa-org.netlify.app/guide/).
