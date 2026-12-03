import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed, price, snapshot, saveRecord, deleteRecord, validate } from '../src/domain.js';
import { load, persist, KEY } from '../src/storage.js';

test('CRUD persistente de unidades e integridad de referencias', () => {
  const memory = new Map();
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  let db = load(storage);
  db = saveRecord(db, 'units', { id: 'kg', name: 'Kilogramo', symbol: 'kg' });
  db = saveRecord(db, 'units', { id: 'kg', name: 'Kilo', symbol: 'kg' });
  persist(db, storage);
  assert.equal(load(storage).units.find(u => u.id === 'kg').name, 'Kilo');
  db = deleteRecord(db, 'units', 'kg');
  assert.equal(db.units.length, 4);
  assert.throws(() => deleteRecord(db, 'units', 'piece'), /se usa/);
  memory.set(KEY, '{incorrecto');
  assert.throws(() => load(storage));
  assert.equal(memory.get(KEY), '{incorrecto');
});
test('costeo decimal, composiciones, instantáneas y eliminación ordenada', () => {
  let db = seed();
  assert.equal(price(db, 'chair'), '2778.00');
  assert.equal(price(db, 'table'), '4032.00');
  assert.equal(price(db, 'dining'), '15144.00');
  db = saveRecord(db, 'quotes', { id: 'q', name: 'COT-1', customer: 'Ana', status: 'Borrador', ...snapshot(db, [{ productId: 'chair', quantity: '2' }]) });
  db = saveRecord(db, 'orders', { ...db.quotes[0], id: 'o', name: 'PED-1', quoteId: 'q', status: 'Registrado' });
  const before = db.quotes[0].total;
  db = validate({ ...db, exchange: '19' });
  assert.equal(price(db, 'chair'), '2874.00');
  assert.equal(db.quotes[0].total, before);
  assert.equal(db.orders[0].total, before);
  assert.throws(() => deleteRecord(db, 'products', 'chair'), /referencias/);
  assert.throws(() => deleteRecord(db, 'quotes', 'q'), /pedidos/);
  db = deleteRecord(db, 'orders', 'o');
  db = deleteRecord(db, 'quotes', 'q');
  assert.equal(db.quotes.length, 0);
});
test('validación de respaldos, cantidades, composiciones y totales', () => {
  const db = seed();
  assert.throws(() => snapshot(db, [{ productId: 'chair', quantity: '-1' }]), /mayor/);
  assert.throws(() => saveRecord(db, 'products', { ...db.products.find(p => p.id === 'chair'), lines: [{ productId: 'chair', quantity: '1' }] }), /incompatible/);
  assert.throws(() => saveRecord(db, 'units', { id: 'x', name: ' ', symbol: 'x' }), /nombre/);
  assert.throws(() => validate({ ...db, version: 2 }), /incompatible/);
  assert.throws(() => saveRecord(db, 'quotes', { id: 'q', name: 'Q', customer: 'Ana', status: 'Borrador', ...snapshot(db, [{ productId: 'chair', quantity: '1' }]), total: '1' }), /Total/);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(db))), db);
});

test('redondea al final de la composición y comunica fallos de almacenamiento', () => {
  let db = seed();
  db = saveRecord(db, 'products', { ...db.products.find(p => p.id === 'wood'), cost: '0.3333', factor: '1' });
  db = saveRecord(db, 'products', { ...db.products.find(p => p.id === 'chair'), lines: [{ productId: 'wood', quantity: '3' }] });
  assert.equal(price(db, 'chair'), '1.00');
  assert.throws(() => persist(db, { setItem: () => { throw new Error('Cuota agotada'); } }), /Cuota/);
});
