// Ejecutar únicamente contra el proyecto de esta entrega con registro directo.
// Recibe URL y llave publicable por stdin. Crea dos cuentas QA sin enviar correos.
// No escribe contraseñas, tokens ni llaves en disco o consola.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { createWorkspace } from '../src/cloud-workspace.js';
import { seed, saveRecord, deleteRecord, snapshot } from '../src/domain.js';

const input = await new Promise(resolve => {
  let value = '';
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  const receive = chunk => {
    value += chunk;
    if (value.includes('\u0003')) process.exit(130);
    if (value.includes('\n') || value.includes('\r')) { process.stdin.off('data', receive); if (process.stdin.isTTY) process.stdin.setRawMode(false); process.stdin.pause(); resolve(JSON.parse(value.trim())); }
  };
  process.stdin.on('data', receive); process.stdout.write('Ready for public Supabase configuration on stdin.\n');
});
const memory = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }; };
const clients = [], workspaces = [], userIds = [], checks = [];
const client = () => {
  const c = createClient(input.url, input.publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: (url, options = {}) => fetch(url, { ...options, signal: AbortSignal.timeout(20000) }) } });
  clients.push(c); return c;
};
const workspace = (c, id) => { const w = createWorkspace(c, id, { storage: memory(), online: () => true }); workspaces.push(w); return w; };
const ensure = async w => { await w.sync(); assert.equal(w.getSnapshot().status, 'synced', w.getSnapshot().error); };
try {
  const password = `QA-${randomUUID()}-Aa9!`;
  const first = client(), second = client();
  const accounts = [first, second];
  let firstEmail;
  for (const [index, c] of accounts.entries()) {
    const email = `qa-${randomUUID()}@example.com`;
    if (index === 0) firstEmail = email;
    const { data, error } = await c.auth.signUp({ email, password, options: { data: { full_name: 'QA temporal', qa_disposable: true } } });
    if (data?.user?.id) userIds.push(data.user.id);
    if (error) throw error;
    assert.ok(data.session, 'El proyecto aún exige confirmación de correo; no continuar con esta prueba.');
  }
  checks.push('registro real de dos cuentas');
  await first.auth.signOut({ scope: 'local' });
  const { error: loginError } = await first.auth.signInWithPassword({ email: firstEmail, password });
  if (loginError) throw loginError;
  checks.push('login real con correo y contraseña');
  const firstW = workspace(first, userIds[0]), secondW = workspace(second, userIds[1]);
  await ensure(firstW); await ensure(secondW);
  let db = firstW.getSnapshot().db;
  const items = [
    ['units', { id: 'qa-unit', name: 'Unidad QA', symbol: 'qa' }],
    ['products', { id: 'qa-input', name: 'Insumo QA', type: 'INSUMO', unitId: 'qa-unit', cost: '100', currency: 'MXN', factor: '1.5', lines: [] }],
    ['products', { id: 'qa-furniture', name: 'Mueble QA', type: 'MUEBLE', unitId: 'qa-unit', lines: [{ productId: 'qa-input', quantity: '2' }] }],
    ['products', { id: 'qa-combo', name: 'Combo QA', type: 'COMBO', unitId: 'qa-unit', lines: [{ productId: 'qa-furniture', quantity: '2' }] }],
  ];
  for (const [key, row] of items) db = saveRecord(db, key, row);
  const quote = { id: 'qa-quote', name: 'Cotización QA', customer: 'Cliente de prueba', status: 'Borrador', ...snapshot(db, [{ productId: 'qa-combo', quantity: '1' }]) };
  db = saveRecord(db, 'quotes', quote); items.push(['quotes', quote]);
  const order = { ...quote, id: 'qa-order', name: 'Pedido QA', quoteId: quote.id, status: 'Registrado' };
  db = saveRecord(db, 'orders', order); items.push(['orders', order]);
  firstW.save(db); await ensure(firstW);
  const { data: read, error: readError } = await first.from('user_workspaces').select('data').eq('user_id', userIds[0]).single();
  if (readError) throw readError;
  assert.equal(read.data.orders.find(o => o.id === 'qa-order').total, '600.00');
  checks.push('altas y consultas reales de las seis entidades');
  for (const [key, row] of items) db = saveRecord(db, key, { ...db[key].find(r => r.id === row.id), name: `${row.name} editado` });
  firstW.save(db); await ensure(firstW);
  const otherDevice = workspace(first, userIds[0]); await ensure(otherDevice);
  assert.equal(otherDevice.getSnapshot().db.orders.find(o => o.id === 'qa-order').name, 'Pedido QA editado');
  checks.push('ediciones y lectura desde una copia nueva');
  const { data: hidden, error: hiddenError } = await second.from('user_workspaces').select('data').eq('user_id', userIds[0]).maybeSingle();
  if (hiddenError) throw hiddenError;
  assert.equal(hidden, null);
  const { data: forbidden, error: forbiddenError } = await second.from('user_workspaces').update({ data: seed(), revision: 99 }).eq('user_id', userIds[0]).select('user_id');
  if (forbiddenError) throw forbiddenError;
  assert.deepEqual(forbidden, []);
  checks.push('RLS real bloquea lectura y cambios entre cuentas');
  for (const [key, row] of [...items].reverse()) db = deleteRecord(db, key, row.id);
  firstW.save(db); await ensure(firstW);
  const { data: final } = await first.from('user_workspaces').select('data').eq('user_id', userIds[0]).single();
  assert.equal(final.data.orders.length, 0); assert.equal(final.data.units.length, 4);
  checks.push('bajas reales de las seis entidades');
  console.log(JSON.stringify({ success: true, checks, disposableUserIds: userIds }));
} catch (error) {
  console.log(JSON.stringify({ success: false, error: error.message, checks, disposableUserIds: userIds })); process.exitCode = 1;
} finally {
  workspaces.forEach(w => w.stop());
  await Promise.allSettled(clients.map(c => c.auth.signOut({ scope: 'local' })));
}
