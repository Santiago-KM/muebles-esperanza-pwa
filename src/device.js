export async function notify(title, body, requestPermission = false) {
  if (!('Notification' in globalThis) || !('serviceWorker' in navigator)) throw new Error('Este navegador no admite notificaciones. Prueba Chrome o Edge; en iPhone instala primero la PWA.');
  const permission = requestPermission ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') throw new Error('Notificaciones sin permiso. Puedes habilitarlas en los ajustes del sitio.');
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active) throw new Error('El modo PWA aún no está activo. Usa la versión compilada y recarga.');
  await registration.showNotification(title, { body, icon: new URL('icons/icon-192.png', location.href).href, tag: 'muebles-esperanza-pedido' });
}
export function locate() {
  if (!navigator.geolocation) return Promise.reject(new Error('Este dispositivo no ofrece ubicación.'));
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, capturedAt: new Date().toISOString() }),
    error => reject(new Error(({ 1: 'Permiso de ubicación rechazado. El pedido se puede guardar sin ubicación.', 2: 'No se pudo obtener la ubicación del dispositivo.', 3: 'La ubicación tardó demasiado. Inténtalo de nuevo.' })[error.code] ?? 'Ubicación no disponible.')),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
  ));
}
