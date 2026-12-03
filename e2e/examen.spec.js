import { test, expect } from '@playwright/test';
import { seed, snapshot } from '../src/domain.js';

test('Splash, API remota, importación sin sobrescribir y vista generada en servidor', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('progressbar', { name: 'Iniciando Muebles Esperanza' })).toBeVisible();
  await expect(page.getByText('Hecho con cuidado.', { exact: false })).toBeVisible();
  await page.screenshot({ path: '../output/pwa-evidencias/home.png', fullPage: true });
  await page.getByRole('button', { name: 'Datos y respaldo', exact: true }).click();
  await page.getByRole('button', { name: 'Consultar API propia', exact: true }).click();
  await expect(page.getByText('Respuesta de API propia:', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Importar registros faltantes' }).click();
  await expect(page.getByText('Catálogo remoto importado:', { exact: false })).toBeVisible();
  const response = await request.get('/reporte'); expect(response.status()).toBe(200); expect(await response.text()).toContain('<table>');
  await page.goto('/reporte'); await expect(page.getByRole('heading', { name: 'Catálogo del servidor' })).toBeVisible();
  await page.screenshot({ path: '../output/pwa-evidencias/servidor.png', fullPage: true });
});

test('ubicación de entrega, persistencia, notificaciones y fallo de red', async ({ page, context }) => {
  await context.grantPermissions(['geolocation', 'notifications']);
  await context.setGeolocation({ latitude: 21.8853, longitude: -102.2916, accuracy: 15 });
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const db = seed();
  db.quotes.push({ id: 'geo-quote', name: 'COT ubicación', customer: 'Cliente de prueba', status: 'Emitida', ...snapshot(db, [{ productId: 'chair', quantity: '1' }]) });
  await page.evaluate(data => localStorage.setItem('muebles-esperanza-pwa-v1', JSON.stringify(data)), db);
  await page.reload();
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
  await page.getByRole('button', { name: 'Nuevo registro', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nombre / folio', exact: true }).fill('PED ubicación');
  await page.getByRole('radio', { name: /COT ubicación/ }).click();
  await page.getByRole('button', { name: 'Usar ubicación actual', exact: true }).click();
  await expect(page.getByText('Ubicación: 21.885300, -102.291600', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar registro' }).click();
  await expect(page.getByText('Registro guardado', { exact: false })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
  await page.getByRole('button', { name: 'Ver detalle', exact: true }).click();
  await expect(page.getByText('Punto de entrega: 21.885300, -102.291600', { exact: false })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText('Punto de entrega: 21.885300, -102.291600', { exact: false }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '../output/pwa-evidencias/pedido-movil.png' });
  await page.getByRole('button', { name: 'Datos y respaldo', exact: true }).click();
  await page.getByRole('button', { name: 'Activar y probar notificaciones', exact: true }).click();
  await expect(page.getByText('Notificación de prueba enviada al sistema.')).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Consultar API propia', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Catálogo remoto no disponible');
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
  await expect(page.getByText('PED ubicación', { exact: true })).toBeVisible();
});

test('Worker final sirve PWA, API y vista del servidor', async () => {
  const worker = (await import('../dist/server/index.js')).default;
  const get = path => worker.fetch(new Request(`https://example.test${path}`));
  expect((await get('/')).headers.get('content-type')).toContain('text/html');
  expect((await (await get('/api/catalog')).json()).products.length).toBe(7);
  expect(await (await get('/reporte')).text()).toContain('Catálogo del servidor');
  expect((await get('/manifest.webmanifest')).status).toBe(200);
  expect((await get('/sw.js')).status).toBe(200);
});
