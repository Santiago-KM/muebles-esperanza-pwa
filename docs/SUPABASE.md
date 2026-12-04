# Acceso y persistencia con Supabase

## Proyecto

Proyecto `muebles-esperanza-pwa`, referencia `kovicyiqblbxxomftugj`, región `us-east-1`. Organización seleccionada por el usuario: Santiago-KM's Org. La cotización de creación devuelta por Supabase fue de 0 USD al mes el 3 de diciembre de 2026. El alojamiento de la PWA conserva su identidad y URL existentes.

## Configuración

La API propia entrega únicamente `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` desde `GET /api/config`. Se configuran como variables de ejecución del alojamiento, no dentro del código público. La llave publicable es apta para el navegador; nunca usar `service_role` ni `sb_secret_*`. El servidor rechaza esos tipos de llave. Para ejecución local copiar `.env.example` a `.env.local`, completar ambos valores y usar `npm run preview`. El archivo local está ignorado por Git.

En Supabase Auth se usa correo y contraseña con registro directo, sin confirmar email, autorizado expresamente por el usuario para la entrega académica. El correo no se considera una identidad verificada. Esto permite al docente registrarse sin depender del SMTP incluido, que solo envía mensajes a miembros de la organización. Para usar la app fuera de esta demostración, configurar SMTP propio y volver a habilitar la confirmación. Site URL y Redirect URLs ya apuntan a `https://muebles-esperanza-220255.chicpony512.chatgpt.site/`. No se habilitaron accesos anónimos.

Sin configuración, la app conserva la edición local previa para desarrollo y compatibilidad. Con Supabase configurado, el formulario de login protege la entrada al espacio de trabajo; la protección real de datos remotos la aplican Supabase Auth y RLS. No existe acceso de invitado a los registros guardados en Supabase.

## Modelo de datos

La migración `supabase/migrations/20261203_001_user_workspaces.sql` crea `public.user_workspaces`: `user_id`, `data jsonb`, `revision` y `updated_at`. El documento JSONB contiene unidades, insumos, muebles, combos, cotizaciones, pedidos y tipo de cambio. El modelo conserva una transacción completa para las composiciones y sus referencias, conforme al dominio existente de la app; no es una tabla relacional separada por entidad. Las validaciones del negocio se ejecutan en el cliente; la base verifica estructura, identidad y revisión.

`user_id` referencia `auth.users`. Las cuatro políticas RLS restringen SELECT, INSERT, UPDATE y DELETE al usuario autenticado propietario. El rol anónimo no tiene privilegios sobre la tabla. El trigger exige que las actualizaciones incrementen la revisión exactamente en uno y evita cambiar de propietario.

## Flujo de sincronización

El SDK oficial gestiona registro, login, sesión y logout. La interfaz admite también proyectos con confirmación de correo, aunque en esta entrega el registro abre inmediatamente la cuenta. No se guardan contraseñas en el almacenamiento propio de la app. La caché de datos se guarda por ID de cuenta bajo `muebles-workspace-v1:<user_id>`; el SDK mantiene su sesión por separado.

Las operaciones CRUD primero guardan una copia durable del documento en el dispositivo y luego la sincronizan con PostgreSQL. La barra de cuenta distingue guardado en Supabase, pendientes, errores y modo offline. El servidor usa comparación de revisión: otro dispositivo no puede sobrescribirse silenciosamente. Ante conflicto, se conserva la edición local, se puede descargar un respaldo desde Datos y respaldo y se ofrece cargar la versión de la nube con confirmación.

La copia local no se cifra: es adecuada para esta entrega académica, y se debe usar un dispositivo confiable. Cerrar sesión no borra pendientes; se conservan bajo el ID de esa cuenta y no se muestran al iniciar otra cuenta. El registro y el primer acceso requieren conexión; la apertura offline depende de una sesión previamente persistida que aún pueda restaurarse. Si caducó o la sesión no puede recuperarse, hace falta reconectar. No se promete autenticación nueva sin red.

La copia de la versión anterior no se asigna automáticamente a ninguna cuenta. En Datos y respaldo se puede revisar e importar explícitamente; también se acepta el respaldo JSON descargado antes del cambio.

## Verificación

`npm test` cubre cola offline, recarga, conflictos, concurrencia, fallos de red/almacenamiento y separación de cachés, además de las reglas anteriores. `e2e/auth.spec.js` prueba formularios y flujos con respuestas HTTP simuladas de Supabase: no envía correos ni representa por sí sola una comprobación del servicio real.

Se ejecutó una prueba transaccional directamente en el proyecto real: tres identidades temporales, lectura propia, bloqueo de lectura/escritura/eliminación ajena y rechazo de inserción con otro propietario. Terminó con `ROLLBACK`; no se conservaron usuarios ni registros de prueba. El asesor de Supabase no informó problemas de seguridad, rendimiento ni salud después de crear el esquema.

Se completó además la prueba del servicio real con `scripts/check-live-supabase.mjs`: registro de dos cuentas temporales, login con contraseña, altas/consultas/ediciones/bajas de las seis entidades, lectura desde una caché nueva y bloqueo RLS entre cuentas. Las sesiones de prueba se cerraron y las dos cuentas QA se retiraron del proyecto. No se almacenaron contraseñas o tokens en archivos. Resultado final: 13 pruebas de lógica, 8 de navegador y 6 comprobaciones integradas contra Supabase real aprobadas.

El documento Word de entrega se actualizó con el login, la persistencia en Supabase, el registro directo autorizado y los resultados de las pruebas nuevas.
