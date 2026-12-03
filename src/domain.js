import Decimal from 'decimal.js';

export const collections = ['units', 'products', 'quotes', 'orders'];
export const money = value => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
const fail = message => { throw new Error(message); };
const text = value => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 160;
const materialValue = (db, p) => positive(p.cost, 'Costo').mul(p.currency === 'USD' ? db.exchange : 1).mul(positive(p.factor, 'Factor'));
export function positive(value, label = 'Cantidad') {
  if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,4})?$/.test(String(value)) || !new Decimal(value).gt(0)) fail(`${label}: usa un número mayor que cero, con hasta 4 decimales.`);
  return new Decimal(value);
}
export function price(db, id, path = []) {
  const p = db.products.find(p => p.id === id);
  if (!p || path.includes(id)) fail('Composición inexistente o circular.');
  if (p.type === 'INSUMO') return materialValue(db, p).toDecimalPlaces(2).toFixed(2);
  return p.lines.reduce((sum, l) => {
    const component = db.products.find(c => c.id === l.productId);
    const value = p.type === 'MUEBLE' && component?.type === 'INSUMO' ? materialValue(db, component) : new Decimal(price(db, l.productId, [...path, id]));
    return sum.add(value.mul(l.quantity));
  }, new Decimal(0)).toDecimalPlaces(2).toFixed(2);
}
export function snapshot(db, lines) {
  if (!Array.isArray(lines) || !lines.length) fail('Agrega al menos una línea.');
  const seen = new Set();
  const result = lines.map(l => {
    const product = db.products.find(p => p.id === l.productId && p.type !== 'INSUMO');
    if (!product || seen.has(l.productId)) fail('Elige muebles o combos sin repetir.');
    seen.add(l.productId);
    const quantity = positive(l.quantity).toString();
    const unitPrice = price(db, product.id);
    return { productId: product.id, name: product.name, quantity, unitPrice, amount: new Decimal(unitPrice).mul(quantity).toDecimalPlaces(2).toFixed(2) };
  });
  return { lines: result, total: result.reduce((s, l) => s.add(l.amount), new Decimal(0)).toFixed(2) };
}
export function validate(db) {
  if (!db || db.version !== 1 || !collections.every(k => Array.isArray(db[k]))) fail('Respaldo incompatible.');
  positive(db.exchange, 'Tipo de cambio');
  for (const key of collections) {
    const ids = new Set();
    for (const row of db[key]) {
      if (!text(row.id) || ids.has(row.id) || !text(row.name)) fail('Cada registro necesita un identificador único y un nombre.');
      ids.add(row.id);
    }
  }
  for (const u of db.units) if (!text(u.symbol)) fail('Escribe la abreviatura de la unidad.');
  for (const p of db.products) {
    if (!['INSUMO', 'MUEBLE', 'COMBO'].includes(p.type) || !db.units.some(u => u.id === p.unitId)) fail('Producto sin tipo o unidad válida.');
    if (!Array.isArray(p.lines)) fail('Composición inválida.');
    if (p.type === 'INSUMO') {
      positive(p.cost, 'Costo'); positive(p.factor, 'Factor');
      if (!['MXN', 'USD'].includes(p.currency) || p.lines.length) fail('Insumo inválido.');
    } else {
      if (!p.lines.length) fail('Agrega componentes al mueble o combo.');
      const ids = new Set();
      for (const l of p.lines) {
        positive(l.quantity);
        const component = db.products.find(c => c.id === l.productId);
        if (!component || ids.has(l.productId) || component.type !== (p.type === 'MUEBLE' ? 'INSUMO' : 'MUEBLE')) fail('Componente incompatible o repetido.');
        ids.add(l.productId);
      }
    }
    price(db, p.id);
  }
  for (const key of ['quotes', 'orders']) for (const r of db[key]) {
    if (r.deliveryLocation != null) {
      const p = r.deliveryLocation;
      if (!Number.isFinite(p.latitude) || Math.abs(p.latitude) > 90 || !Number.isFinite(p.longitude) || Math.abs(p.longitude) > 180 || !Number.isFinite(p.accuracy) || p.accuracy < 0 || typeof p.capturedAt !== 'string' || !Number.isFinite(Date.parse(p.capturedAt))) fail('Ubicación de entrega inválida.');
    }
    const states = key === 'quotes' ? ['Borrador', 'Emitida', 'Aceptada', 'Cancelada'] : ['Registrado', 'En producción', 'Listo para entrega', 'Entregado', 'Cancelado'];
    if (!text(r.customer) || !states.includes(r.status) || !Array.isArray(r.lines) || !r.lines.length) fail('Documento sin cliente, estado o líneas válidas.');
    let total = new Decimal(0);
    for (const l of r.lines) {
      if (!text(l.name) || !db.products.some(p => p.id === l.productId && p.type !== 'INSUMO')) fail('Documento con producto inexistente.');
      positive(l.quantity); positive(l.unitPrice, 'Precio');
      const amount = new Decimal(l.quantity).mul(l.unitPrice).toDecimalPlaces(2);
      if (!amount.eq(l.amount)) fail('Importe de documento inconsistente.');
      total = total.add(amount);
    }
    if (!total.eq(r.total)) fail('Total de documento inconsistente.');
    if (key === 'orders' && !db.quotes.some(q => q.id === r.quoteId)) fail('Pedido sin cotización.');
  }
  return db;
}
export function saveRecord(db, collection, record) {
  if (!collections.includes(collection)) fail('Colección inválida.');
  const next = structuredClone(db);
  const index = next[collection].findIndex(r => r.id === record.id);
  const clean = structuredClone(record);
  clean.name = clean.name.trim();
  if (index < 0) next[collection].push(clean); else next[collection][index] = clean;
  return validate(next);
}
export function deleteRecord(db, collection, id) {
  if (!collections.includes(collection)) fail('Colección inválida.');
  if (collection === 'units' && db.products.some(p => p.unitId === id)) fail('Esta unidad se usa en productos. Cambia su unidad antes de eliminarla.');
  if (collection === 'products' && (db.products.some(p => p.lines.some(l => l.productId === id)) || [...db.quotes, ...db.orders].some(r => r.lines.some(l => l.productId === id)))) fail('Este producto tiene referencias en composiciones o documentos. Elimina primero esas referencias.');
  if (collection === 'quotes' && db.orders.some(r => r.quoteId === id)) fail('La cotización tiene pedidos. Elimina primero esos pedidos.');
  return validate({ ...db, [collection]: db[collection].filter(r => r.id !== id) });
}
export function seed() {
  return validate({ version: 1, exchange: '18',
    units: [{ id: 'piece', name: 'Pieza', symbol: 'pza' }, { id: 'meter', name: 'Metro', symbol: 'm' }, { id: 'liter', name: 'Litro', symbol: 'l' }, { id: 'set', name: 'Juego', symbol: 'jgo' }],
    products: [
      { id: 'fabric', name: 'Tela para tapizado', type: 'INSUMO', unitId: 'meter', cost: '8', currency: 'USD', factor: '4.5', lines: [] },
      { id: 'wood', name: 'Madera de pino', type: 'INSUMO', unitId: 'piece', cost: '350', currency: 'MXN', factor: '3', lines: [] },
      { id: 'hardware', name: 'Juego de herrajes', type: 'INSUMO', unitId: 'set', cost: '12', currency: 'USD', factor: '2', lines: [] },
      { id: 'varnish', name: 'Barniz', type: 'INSUMO', unitId: 'liter', cost: '180', currency: 'MXN', factor: '2.5', lines: [] },
      { id: 'chair', name: 'Silla de comedor', type: 'MUEBLE', unitId: 'piece', lines: [{ productId: 'fabric', quantity: '2' }, { productId: 'wood', quantity: '1' }, { productId: 'hardware', quantity: '1' }] },
      { id: 'table', name: 'Mesa de comedor', type: 'MUEBLE', unitId: 'piece', lines: [{ productId: 'wood', quantity: '3' }, { productId: 'hardware', quantity: '1' }, { productId: 'varnish', quantity: '1' }] },
      { id: 'dining', name: 'Comedor 4 sillas', type: 'COMBO', unitId: 'piece', lines: [{ productId: 'chair', quantity: '4' }, { productId: 'table', quantity: '1' }] },
    ], quotes: [], orders: [],
  });
}
