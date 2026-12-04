import { test, expect } from '@playwright/test';

const users = {
  'alice@example.test': { id: '10000000-0000-4000-8000-000000000001', email: 'alice@example.test', role: 'authenticated', aud: 'authenticated', user_metadata: { full_name: 'Alice Prueba' } },
  'bob@example.test': { id: '10000000-0000-4000-8000-000000000002', email: 'bob@example.test', role: 'authenticated', aud: 'authenticated', user_metadata: { full_name: 'Bob Prueba' } },
};
const token = user => [Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'), Buffer.from(JSON.stringify({ sub: user.id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'test-signature'].join('.');
async function mock(context, rows, requests, directRegistration = false) {
  await context.route('**/api/config', route => route.fulfill({ json: { configured: true, url: 'https://auth-test.supabase.co', publishableKey: 'sb_publishable_mock' } }));
  await context.route('https://auth-test.supabase.co/**', async route => {
    const req = route.request(), url = new URL(req.url());
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const json = (body, status = 200) => route.fulfill({ status, headers: cors, json: body });
    if (url.pathname.endsWith('/signup')) {
      requests.push(req.postDataJSON());
      const user = users['alice@example.test'];
      return directRegistration ? json({ access_token: token(user), refresh_token: `refresh-${user.id}`, expires_in: 3600, token_type: 'bearer', user }) : json({ user: { ...user, identities: [] }, session: null });
    }
    if (url.pathname.endsWith('/token')) {
      const body = req.postDataJSON(), user = users[body.email];
      if (!user || body.password !== 'Example-Password-123') return json({ error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400);
      return json({ access_token: token(user), refresh_token: `refresh-${user.id}`, expires_in: 3600, token_type: 'bearer', user });
    }
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204, headers: cors });
    const auth = req.headers().authorization?.replace('Bearer ', '');
    const userId = auth?.split('.')[1] ? JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()).sub : null;
    if (url.pathname.endsWith('/user')) return json(Object.values(users).find(u => u.id === userId));
    if (url.pathname.endsWith('/user_workspaces')) {
      const row = rows.get(userId);
      if (req.method() === 'GET') return json(row ? [row] : []);
      const body = req.postDataJSON();
      if (req.method() === 'POST') {
        if (body.user_id !== userId) return json({ message: 'RLS denied', code: '42501' }, 403);
        if (row) return json({ code: '23505' }, 409);
      } else if (url.searchParams.get('revision') !== `eq.${row?.revision}`) return json(null);
      rows.set(userId, { data: body.data, revision: body.revision });
      return json({ revision: body.revision });
    }
    return json({ message: 'Unexpected endpoint' }, 404);
  });
}
async function login(page, email) {
  await page.getByRole('textbox', { name: 'Correo electrónico', exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill('Example-Password-123');
  await page.getByRole('button', { name: 'Entrar al taller', exact: true }).click();
  await expect(page.getByText('Guardado en Supabase', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unidades', exact: true })).toBeVisible();
}
test('pestañas de login y registro, validaciones y confirmación de correo', async ({ page, context }) => {
  const requests = []; await mock(context, new Map(), requests);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Registrarse', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nombre completo', exact: true }).fill('Alice Prueba');
  await page.getByRole('textbox', { name: 'Correo electrónico', exact: true }).fill('alice@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Example-Password-123');
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill('diferente');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('no coinciden'); expect(requests).toHaveLength(0);
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill('Example-Password-123');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByText('Revisa tu correo', { exact: false })).toBeVisible();
  expect(requests).toHaveLength(1);
  await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta');
  await page.getByRole('button', { name: 'Entrar al taller', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('incorrectos');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: '../output/pwa-evidencias/login.png' });
});
test('guardado en nube, otro dispositivo, aislamiento de cuentas y pendientes offline', async ({ page, context, browser }) => {
  const rows = new Map(); await mock(context, rows, []);
  await page.goto('/'); await login(page, 'alice@example.test');
  await page.getByRole('button', { name: 'Unidades', exact: true }).click();
  await page.getByRole('button', { name: 'Nuevo registro', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Unidad privada Alice');
  await page.getByRole('textbox', { name: 'Abreviatura', exact: true }).fill('upa');
  await page.getByRole('button', { name: 'Guardar registro', exact: true }).click();
  await expect(page.getByText('Guardado en Supabase', { exact: true })).toBeVisible();
  expect(rows.get(users['alice@example.test'].id).data.units).toHaveLength(5);
  const other = await browser.newContext(); await mock(other, rows, []);
  const otherPage = await other.newPage(); await otherPage.goto('http://127.0.0.1:4173/'); await login(otherPage, 'alice@example.test');
  await otherPage.getByRole('button', { name: 'Unidades', exact: true }).click();
  await expect(otherPage.getByText('Unidad privada Alice', { exact: true })).toBeVisible();
  await other.close();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true); await page.reload();
  await page.getByRole('button', { name: 'Unidades', exact: true }).click();
  await page.getByRole('textbox', { name: 'Buscar registros' }).fill('Unidad privada Alice');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Unidad editada sin red');
  await page.getByRole('button', { name: 'Guardar registro', exact: true }).click();
  await expect(page.getByText('Sin conexión · copia local', { exact: true })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('Guardado en Supabase', { exact: true })).toBeVisible();
  expect(rows.get(users['alice@example.test'].id).data.units.some(u => u.name === 'Unidad editada sin red')).toBe(true);
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(page, 'bob@example.test');
  await page.getByRole('button', { name: 'Unidades', exact: true }).click();
  await expect(page.getByText('Unidad editada sin red', { exact: true })).toHaveCount(0);
  expect(rows.get(users['bob@example.test'].id).data.units).toHaveLength(4);
});

test('registro directo abre la cuenta y crea su espacio en la nube', async ({ page, context }) => {
  const rows = new Map(); await mock(context, rows, [], true);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Registrarse', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nombre completo', exact: true }).fill('Alice Prueba');
  await page.getByRole('textbox', { name: 'Correo electrónico', exact: true }).fill('alice@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('Example-Password-123');
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill('Example-Password-123');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByText('Guardado en Supabase', { exact: true })).toBeVisible();
  expect(rows.get(users['alice@example.test'].id).data.units).toHaveLength(4);
});
