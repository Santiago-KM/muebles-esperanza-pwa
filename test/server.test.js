import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serverResponse } from '../src/server/handler.js';
import { validate } from '../src/domain.js';

test('API propia devuelve catálogo válido y rechaza escrituras', async () => {
  const response = serverResponse(new Request('https://example.test/api/catalog'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(validate(await response.json()).products.length, 7);
  assert.equal(serverResponse(new Request('https://example.test/api/catalog', { method: 'POST' })).status, 405);
  assert.equal(serverResponse(new Request('https://example.test/api/desconocida')).status, 404);
});
test('vista del servidor produce HTML completo sin JavaScript del cliente', async () => {
  const response = serverResponse(new Request('https://example.test/reporte'));
  const html = await response.text();
  assert.match(html, /<table>/); assert.match(html, /Silla de comedor/); assert.match(html, /2,778/);
  assert.equal(serverResponse(new Request('https://example.test/')), null);
});
test('configuración pública permite llave publicable y rechaza llaves secretas', async () => {
  const request = new Request('https://example.test/api/config');
  const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' };
  assert.equal((await serverResponse(request, env).json()).configured, true);
  const secretResponse = serverResponse(request, { ...env, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_no_exponer' });
  assert.equal(secretResponse.status, 503); assert.doesNotMatch(await secretResponse.text(), /sb_secret/);
});
