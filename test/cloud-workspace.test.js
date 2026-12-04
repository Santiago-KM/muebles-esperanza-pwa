import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspace, workspaceKey } from '../src/cloud-workspace.js';
import { seed } from '../src/domain.js';

function memory() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
}
function backend(initial = null) {
  const server = { row: initial, fail: false, onUpdate: null };
  server.client = { from: () => {
    let action = 'get', payload, expected;
    const query = {
      select: () => query,
      eq: (key, value) => { if (key === 'revision') expected = value; return query; },
      insert: value => { action = 'insert'; payload = value; return query; },
      update: value => { action = 'update'; payload = value; return query; },
      maybeSingle: async () => {
        if (server.fail) return { error: { message: 'network unavailable' } };
        if (action === 'get') return { data: structuredClone(server.row) };
        if ((action === 'insert' && server.row) || (action === 'update' && expected !== server.row?.revision)) return { data: null };
        if (server.onUpdate) await server.onUpdate();
        server.row = { data: structuredClone(payload.data), revision: payload.revision };
        return { data: { revision: payload.revision } };
      },
    }; return query;
  } };
  return server;
}
test('creación remota y sincronización persistente por cuenta', async () => {
  const storage = memory(), cloud = backend();
  const w = createWorkspace(cloud.client, 'alice', { storage, online: () => true });
  await w.sync(); assert.equal(cloud.row.revision, 1);
  const db = seed(); db.units.push({ id: 'test', name: 'Kilo', symbol: 'kg' });
  w.save(db); await w.sync();
  assert.equal(w.getSnapshot().pending, false); assert.equal(cloud.row.revision, 2);
  assert.equal(JSON.parse(storage.getItem(workspaceKey('alice'))).db.units.length, 5);
  const other = createWorkspace(backend().client, 'bob', { storage, online: () => false });
  assert.equal(other.getSnapshot().db.units.length, 4);
  w.stop(); other.stop();
});
test('edición offline sobrevive a recarga y se sube al reconectar', async () => {
  let online = false;
  const storage = memory(), cloud = backend();
  const w = createWorkspace(cloud.client, 'alice', { storage, online: () => online });
  const db = seed(); db.exchange = '19'; w.save(db); await w.sync();
  assert.equal(w.getSnapshot().status, 'offline'); w.stop();
  const restored = createWorkspace(cloud.client, 'alice', { storage, online: () => online });
  assert.equal(restored.getSnapshot().db.exchange, '19');
  online = true; await restored.sync(); assert.equal(cloud.row.data.exchange, '19'); restored.stop();
});
test('conflictos no sobrescriben la nube ni descartan pendientes', async () => {
  const storage = memory(), cloud = backend({ data: seed(), revision: 1 });
  const w = createWorkspace(cloud.client, 'alice', { storage, online: () => true });
  await w.sync();
  const db = seed(); db.exchange = '21'; w.save(db);
  cloud.row.revision = 2; cloud.row.data.exchange = '20';
  await w.sync(); assert.equal(w.getSnapshot().status, 'conflict');
  assert.equal(cloud.row.data.exchange, '20'); assert.equal(w.getSnapshot().db.exchange, '21');
  await w.useCloud(); assert.equal(w.getSnapshot().db.exchange, '20'); assert.equal(w.getSnapshot().pending, false); w.stop();
});
test('fallo remoto y fallo local nunca se presentan como guardado en Supabase', async () => {
  const storage = memory(), cloud = backend();
  const w = createWorkspace(cloud.client, 'alice', { storage, online: () => true });
  const db = seed(); db.exchange = '19'; w.save(db); cloud.fail = true; await w.sync();
  assert.equal(w.getSnapshot().pending, true); assert.equal(w.getSnapshot().status, 'error');
  const broken = createWorkspace(cloud.client, 'bob', { storage: { getItem: () => null, setItem: () => { throw new Error('Quota'); } }, online: () => false });
  assert.throws(() => broken.save(db), /Quota/); assert.equal(broken.getSnapshot().db.exchange, '18'); w.stop(); broken.stop();
});
test('ediciones durante una subida conservan una segunda sincronización pendiente', async () => {
  const storage = memory(), cloud = backend();
  const w = createWorkspace(cloud.client, 'alice', { storage, online: () => true });
  await w.sync(); const db = seed(); db.exchange = '19'; w.save(db);
  cloud.onUpdate = async () => { const next = seed(); next.exchange = '20'; w.save(next); cloud.onUpdate = null; };
  await w.sync(); assert.equal(w.getSnapshot().pending, true); assert.equal(cloud.row.data.exchange, '19');
  await w.sync(); assert.equal(cloud.row.data.exchange, '20'); assert.equal(w.getSnapshot().pending, false); w.stop();
});
test('una pestaña no reemplaza cambios pendientes escritos por otra', async () => {
  const storage = memory(), cloud = backend();
  const one = createWorkspace(cloud.client, 'alice', { storage, online: () => false });
  const two = createWorkspace(cloud.client, 'alice', { storage, online: () => false });
  const db = seed(); db.exchange = '19'; one.save(db);
  assert.throws(() => two.save(seed()), /Otra pestaña/);
  assert.equal(JSON.parse(storage.getItem(workspaceKey('alice'))).db.exchange, '19'); one.stop(); two.stop();
});
