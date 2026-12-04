import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View, Text, TextInput, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { deleteRecord, money, price, saveRecord, snapshot, validate } from './domain.js';
import { KEY, load, persist } from './storage.js';
import { locate, notify } from './device.js';
import { AuthGate } from './auth.jsx';
import './web.css';

const tabs = [['home', 'Resumen'], ['units', 'Unidades'], ['INSUMO', 'Insumos'], ['MUEBLE', 'Muebles'], ['COMBO', 'Combos'], ['quotes', 'Cotizaciones'], ['orders', 'Pedidos'], ['settings', 'Datos y respaldo']];
const quoteStates = ['Borrador', 'Emitida', 'Aceptada', 'Cancelada'];
const orderStates = ['Registrado', 'En producción', 'Listo para entrega', 'Entregado', 'Cancelado'];
function Button({ children, onPress, secondary, danger, disabled }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, danger && s.danger, (disabled || pressed) && { opacity: .6 }]}><Text style={[s.buttonText, secondary && { color: '#174c3c' }, danger && { color: '#9b2626' }]}>{children}</Text></Pressable>;
}
function Field({ label, value, onChange, numeric, multiline }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={String(value ?? '')} onChangeText={onChange} inputMode={numeric ? 'decimal' : 'text'} multiline={multiline} style={[s.input, multiline && { minHeight: 80 }]} /></View>;
}
function Choices({ label, value, options, onChange }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><View style={s.row}>{options.map(o => { const [id, title] = typeof o === 'string' ? [o, o] : o; return <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: value === id }} onPress={() => onChange(id)} style={[s.choice, value === id && s.selected]}><Text style={{ color: value === id ? '#fff' : '#174c3c' }}>{title}</Text></Pressable>; })}</View>{!options.length && <Text>Crea primero los registros del catálogo necesarios.</Text>}</View>;
}
function Lines({ lines, options, onChange }) {
  return <View style={s.field}><Text style={s.label}>Composición / líneas</Text>{lines.map((l, index) => <View key={index} style={s.line}>
    <Choices label={`Producto ${index + 1}`} value={l.productId} options={options.map(p => [p.id, p.name])} onChange={id => onChange(lines.map((r, i) => i === index ? { ...r, productId: id } : r))} />
    <Field label={`Cantidad ${index + 1}`} numeric value={l.quantity} onChange={v => onChange(lines.map((r, i) => i === index ? { ...r, quantity: v } : r))} />
    <Button secondary danger onPress={() => onChange(lines.filter((_, i) => i !== index))}>Quitar línea {index + 1}</Button>
  </View>)}<Button secondary disabled={!options.length} onPress={() => onChange([...lines, { productId: options.find(p => !lines.some(l => l.productId === p.id))?.id ?? '', quantity: '1' }])}>Agregar línea</Button></View>;
}

function App({ workspace }) {
  const [initial] = useState(() => { try { return { db: workspace ? workspace.getSnapshot().db : load() }; } catch (e) { return { error: `No se pudo abrir el almacenamiento: ${e.message}. Puedes restaurar un respaldo; los datos originales no se han reemplazado.` }; } });
  const [db, setDb] = useState(initial.db);
  const [error, setError] = useState(initial.error ?? '');
  const [message, setMessage] = useState('');
  const [tab, setTab] = useState('home');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [remove, setRemove] = useState(null);
  const [detail, setDetail] = useState(null);
  const [exchange, setExchange] = useState(initial.db?.exchange ?? '18');
  const [online, setOnline] = useState(navigator.onLine);
  const [install, setInstall] = useState(null);
  const [restoring, setRestoring] = useState(null);
  const [splash, setSplash] = useState(true);
  const [remote, setRemote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState(() => globalThis.Notification?.permission ?? 'no compatible');
  const { width } = useWindowDimensions();
  const { needRefresh: [refresh], updateServiceWorker } = useRegisterSW({ onRegisterError: () => setError('No se pudo activar el modo sin conexión. Recarga cuando haya red.') });
  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), 700);
    const net = () => setOnline(navigator.onLine);
    const prompt = e => { e.preventDefault(); setInstall(e); };
    const storage = event => { if (workspace) return; try { const next = load(); setDb(next); setExchange(next.exchange); setForm(null); setRemove(null); setDetail(null); setMessage('Datos actualizados desde otra pestaña.'); } catch (e) { setError(e.message); } };
    const unsubscribe = workspace?.subscribe(() => { const next = workspace.getSnapshot().db; setDb(next); setExchange(next.exchange); });
    addEventListener('online', net); addEventListener('offline', net); addEventListener('beforeinstallprompt', prompt); addEventListener('storage', storage);
    return () => { unsubscribe?.(); clearTimeout(timer); removeEventListener('online', net); removeEventListener('offline', net); removeEventListener('beforeinstallprompt', prompt); removeEventListener('storage', storage); };
  }, [workspace]);
  const run = fn => { setError(''); setMessage(''); try { fn(); } catch (e) { setError(e.message); } };
  const commit = (next, msg) => { if (workspace) workspace.save(next); else persist(next); setDb(next); setMessage(msg); setForm(null); setRemove(null); setDetail(null); };
  const navigate = key => { setTab(key); setForm(null); setRemove(null); setDetail(null); setSearch(''); setError(''); setMessage(''); setRemote(null); };
  const collection = ['INSUMO', 'MUEBLE', 'COMBO'].includes(tab) ? 'products' : tab;
  const records = db && ['products', 'units', 'quotes', 'orders'].includes(collection) ? db[collection].filter(r => (collection !== 'products' || r.type === tab) && `${r.name} ${r.customer ?? ''}`.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es'))) : [];
  const start = record => { setError(''); setRemove(null); setDetail(null); setForm(record ? structuredClone(record) : { id: crypto.randomUUID(), name: '', description: '', type: tab, unitId: db.units[0]?.id ?? '', currency: 'MXN', cost: '', factor: '1.8', symbol: '', customer: '', status: collection === 'quotes' ? 'Borrador' : 'Registrado', quoteId: '', lines: [] }); };
  const patch = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const submit = () => run(() => {
    let record = { ...form };
    if (collection === 'quotes') {
      const old = db.quotes.find(q => q.id === form.id);
      const same = old && JSON.stringify(old.lines.map(l => ({ productId: l.productId, quantity: l.quantity }))) === JSON.stringify(form.lines.map(l => ({ productId: l.productId, quantity: l.quantity })));
      record = { ...record, ...(same ? { lines: old.lines, total: old.total } : snapshot(db, form.lines)) };
    }
    if (collection === 'orders') {
      const quote = db.quotes.find(q => q.id === form.quoteId);
      if (!quote || quote.status === 'Cancelada') throw new Error('Selecciona una cotización vigente.');
      const old = db.orders.find(o => o.id === form.id);
      record = { ...record, ...(old?.quoteId === quote.id ? { lines: old.lines, total: old.total, customer: old.customer } : { lines: structuredClone(quote.lines), total: quote.total, customer: quote.customer }) };
    }
    record.createdAt ||= new Date().toISOString();
    record.updatedAt = new Date().toISOString();
    commit(saveRecord(db, collection, record), 'Registro guardado en este dispositivo.');
    if (collection === 'orders' && globalThis.Notification?.permission === 'granted') {
      notify('Pedido guardado', `${record.name}: ${record.status}`).catch(() => setMessage('Pedido guardado. El navegador no pudo mostrar la notificación.'));
    }
  });
  const getLocation = async () => {
    const editingId = form.id;
    setLocating(true); setError('');
    try { const point = await locate(); setForm(current => current?.id === editingId ? { ...current, deliveryLocation: point } : current); }
    catch (e) { setError(e.message); } finally { setLocating(false); }
  };
  const requestNotification = async () => {
    setError('');
    try { await notify('Muebles Esperanza', 'Las notificaciones de pedidos están listas.', true); setMessage('Notificación de prueba enviada al sistema.'); }
    catch (e) { setError(e.message); }
    finally { setNotificationStatus(globalThis.Notification?.permission ?? 'no compatible'); }
  };
  const getRemote = async () => {
    setBusy(true); setRemote(null); setError(''); setMessage('');
    try {
      const response = await fetch(new URL('api/catalog', location.href), { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`El servidor respondió ${response.status}.`);
      const data = validate(await response.json()); setRemote(data);
    } catch (e) { setError(`Catálogo remoto no disponible. Tus datos locales siguen disponibles. ${e.message}`); }
    finally { setBusy(false); }
  };
  const importRemote = () => run(() => {
    const next = { ...db,
      units: [...db.units, ...remote.units.filter(u => !db.units.some(local => local.id === u.id))],
      products: [...db.products, ...remote.products.filter(p => !db.products.some(local => local.id === p.id))],
    };
    commit(validate(next), 'Catálogo remoto importado: solo se agregaron los registros faltantes.'); setRemote(null);
  });
  const restoreFile = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('El respaldo no debe superar 5 MB.');
      const next = validate(JSON.parse(await file.text()));
      setRestoring(next); setError('');
    } catch (e) { setError(`No se pudo leer el respaldo: ${e.message}`); }
  };
  const backup = () => run(() => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `esperanza-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Respaldo descargado.');
  });
  const isCatalog = ['units', 'products', 'quotes', 'orders'].includes(collection);
  if (splash) return <View accessibilityRole="progressbar" accessibilityLabel="Iniciando Muebles Esperanza" style={s.splash}><Text style={s.brand}>M / E</Text><Text style={s.brandName}>Muebles Esperanza</Text><Text style={s.sidebarSub}>Preparando tu taller…</Text></View>;
  return <View style={s.app}>
    <View style={[s.shell, width < 850 && { flexDirection: 'column' }]}>
      <View style={[s.sidebar, width < 850 && { width: '100%', padding: 20 }]}>
        <Text style={s.brand}>M / E</Text><Text style={s.brandName}>Muebles{width >= 850 ? '\n' : ' '}Esperanza</Text><Text style={s.sidebarSub}>GESTIÓN DEL TALLER</Text>
        <View accessibilityRole="navigation" style={[s.nav, width < 850 && { flexDirection: 'row', flexWrap: 'wrap' }]}>{tabs.map(([key, label]) => <Pressable accessibilityRole="button" accessibilityState={{ selected: tab === key }} key={key} onPress={() => navigate(key)} style={[s.navItem, tab === key && { backgroundColor: '#ffffff22' }]}><Text style={s.navText}>{label}</Text></Pressable>)}</View>
        <Text style={s.sidebarSub}>REACT NATIVE · {workspace ? 'SUPABASE' : 'EDICIÓN LOCAL'}</Text>
      </View>
      <View style={[s.main, width < 600 && { padding: 18 }]}>
        <View style={s.topline}><Text style={s.eyebrow}>MUEBLES ESPERANZA / TALLER</Text><Text style={s.status}>{online ? 'Con conexión' : 'Sin conexión'} · Datos locales</Text></View>
        <View style={s.titleRow}><View style={{ flex: 1 }}><Text role="heading" aria-level={1} style={s.title}>{tabs.find(t => t[0] === tab)?.[1]}</Text><Text style={s.subtitle}>{tab === 'home' ? 'Todo lo que necesitas para organizar tu trabajo.' : 'Consulta, crea y actualiza los datos de tu taller.'}</Text></View>{isCatalog && db && !form && <Button onPress={() => start()}>Nuevo registro</Button>}</View>
        {!!error && <View accessibilityRole="alert" style={[s.notice, { backgroundColor: '#fff0ed' }]}><Text style={{ color: '#8b231e' }}>{error}</Text></View>}
        {!!message && <View accessibilityLiveRegion="polite" style={s.notice}><Text>{message}</Text></View>}
        {refresh && <View style={s.notice}><Text>Hay una actualización disponible. Guarda tu formulario antes de actualizar.</Text><Button secondary onPress={() => updateServiceWorker(true)}>Actualizar aplicación</Button></View>}
        {tab === 'home' && db && <>
          <View style={s.hero}><Text style={s.heroLabel}>DEL MATERIAL A LA ENTREGA</Text><Text style={s.heroTitle}>{'Hecho con cuidado.\nAdministrado con claridad.'}</Text><Text style={s.heroText}>Tu catálogo, tus cotizaciones y tus pedidos, siempre a mano.</Text><View style={s.row}><Button onPress={() => navigate('quotes')}>Ir a cotizaciones</Button><Button secondary onPress={() => navigate('MUEBLE')}>Ver muebles</Button></View></View>
          <View style={s.stats}>{[['Insumos', db.products.filter(p => p.type === 'INSUMO').length], ['Muebles y combos', db.products.filter(p => p.type !== 'INSUMO').length], ['Cotizaciones', db.quotes.length], ['Pedidos', db.orders.length]].map(([label, count]) => <View key={label} style={s.stat}><Text style={s.statNumber}>{count}</Text><Text>{label}</Text></View>)}</View>
          <View style={s.card}><Text style={s.cardTitle}>Un taller que sigue trabajando</Text><Text style={s.body}>Los cambios se guardan en este navegador. Después de la primera carga de la versión compilada, podrás abrir la aplicación y trabajar sin conexión. Descarga respaldos para conservar y trasladar tus datos.</Text><Text style={s.body}>Tipo de cambio actual: {money(db.exchange)} por USD.</Text></View>
        </>}
        {isCatalog && db && <>
          {!form && <Field label="Buscar registros" value={search} onChange={setSearch} />}
          {form && <View style={s.card}><Text style={s.cardTitle}>{db[collection].some(r => r.id === form.id) ? 'Editar registro' : 'Nuevo registro'}</Text>
            <Field label={['quotes', 'orders'].includes(collection) ? 'Nombre / folio' : 'Nombre'} value={form.name} onChange={v => patch('name', v)} />
            {collection === 'units' && <Field label="Abreviatura" value={form.symbol} onChange={v => patch('symbol', v)} />}
            {collection === 'products' && <>
              <Field label="Descripción" value={form.description} multiline onChange={v => patch('description', v)} />
              <Choices label="Unidad de medida" value={form.unitId} options={db.units.map(u => [u.id, `${u.name} (${u.symbol})`])} onChange={v => patch('unitId', v)} />
              {form.type === 'INSUMO' ? <><Choices label="Moneda de compra" value={form.currency} options={['MXN', 'USD']} onChange={v => patch('currency', v)} /><Field label="Costo de compra" numeric value={form.cost} onChange={v => patch('cost', v)} /><Field label="Factor de utilidad" numeric value={form.factor} onChange={v => patch('factor', v)} /></> : <Lines lines={form.lines} options={db.products.filter(p => p.type === (form.type === 'MUEBLE' ? 'INSUMO' : 'MUEBLE'))} onChange={v => patch('lines', v)} />}
            </>}
            {collection === 'quotes' && <><Field label="Cliente" value={form.customer} onChange={v => patch('customer', v)} /><Choices label="Estado" value={form.status} options={quoteStates} onChange={v => patch('status', v)} /><Lines lines={form.lines} options={db.products.filter(p => p.type !== 'INSUMO')} onChange={v => patch('lines', v)} /></>}
            {collection === 'orders' && <><Choices label="Cotización de origen" value={form.quoteId} options={db.quotes.filter(q => q.status !== 'Cancelada').map(q => [q.id, `${q.name} · ${q.customer} · ${money(q.total)}`])} onChange={v => patch('quoteId', v)} /><Choices label="Estado" value={form.status} options={orderStates} onChange={v => patch('status', v)} /></>}
            {collection === 'orders' && <View style={s.field}><Text style={s.label}>Punto de entrega opcional</Text><Text style={s.body}>Captura la ubicación actual del dispositivo cuando estés en el lugar de entrega. Solo se consulta al pulsar el botón y aceptar el permiso.</Text><View style={s.row}><Button secondary disabled={locating} onPress={getLocation}>{locating ? 'Obteniendo ubicación…' : 'Usar ubicación actual'}</Button>{form.deliveryLocation && <Button secondary onPress={() => patch('deliveryLocation', null)}>Quitar ubicación</Button>}</View>{form.deliveryLocation && <Text style={s.body}>Ubicación: {form.deliveryLocation.latitude.toFixed(6)}, {form.deliveryLocation.longitude.toFixed(6)} · Precisión: {Math.round(form.deliveryLocation.accuracy)} m</Text>}</View>}
            <View style={s.row}><Button onPress={submit}>Guardar registro</Button><Button secondary onPress={() => { setForm(null); setError(''); }}>Cancelar edición</Button></View>
          </View>}
          {!form && <Text style={s.count}>{records.length} registros</Text>}
          {!form && !records.length && <View style={s.card}><Text style={s.cardTitle}>Un espacio para tu próximo registro</Text><Text style={s.body}>{search ? 'No hay coincidencias para esta búsqueda.' : 'Usa Nuevo registro para comenzar.'}</Text></View>}
          {!form && records.map(r => <View key={r.id} style={s.record}>
            <View style={s.titleRow}><View style={{ flex: 1 }}><Text style={s.recordName}>{r.name}</Text><Text style={s.meta}>{collection === 'products' ? `${db.units.find(u => u.id === r.unitId)?.symbol} · ${r.type === 'INSUMO' ? 'Insumo' : r.type === 'MUEBLE' ? 'Mueble' : 'Combo'}` : collection === 'units' ? r.symbol : `${r.customer} · ${r.status}`}</Text></View>{collection !== 'units' && <Text style={s.price}>{money(collection === 'products' ? price(db, r.id) : r.total)}</Text>}</View>
            <View style={s.row}><Button secondary onPress={() => setDetail(detail === r.id ? null : r.id)}>{detail === r.id ? 'Cerrar detalle' : 'Ver detalle'}</Button><Button secondary onPress={() => start(r)}>Editar</Button><Button secondary danger onPress={() => setRemove(r)}>Eliminar</Button></View>
            {detail === r.id && <View style={s.detail}><Text style={s.body}>{r.description || r.symbol || `Cliente: ${r.customer}`}</Text>{r.type === 'INSUMO' && <Text style={s.body}>Costo: {r.cost} {r.currency} · Factor: {r.factor}</Text>}{r.lines?.map((l, i) => <Text style={s.body} key={i}>{l.name ?? db.products.find(p => p.id === l.productId)?.name} · {l.quantity}{l.amount ? ` · ${money(l.unitPrice)} c/u · ${money(l.amount)}` : ''}</Text>)}{r.createdAt && <Text style={s.meta}>Creado: {new Date(r.createdAt).toLocaleString('es-MX')}</Text>}</View>}
            {detail === r.id && r.deliveryLocation && <Text style={s.body}>Punto de entrega: {r.deliveryLocation.latitude.toFixed(6)}, {r.deliveryLocation.longitude.toFixed(6)} · Precisión: {Math.round(r.deliveryLocation.accuracy)} m</Text>}
            {remove?.id === r.id && <View style={s.confirm}><Text>¿Eliminar «{r.name}»? Esta acción no se puede deshacer.</Text><View style={s.row}><Button danger secondary onPress={() => run(() => commit(deleteRecord(db, collection, r.id), 'Registro eliminado.'))}>Confirmar eliminación</Button><Button secondary onPress={() => setRemove(null)}>Conservar registro</Button></View></View>}
          </View>)}
        </>}
        {(tab === 'settings' || !db) && <>
          {workspace && localStorage.getItem(KEY) !== null && <View style={s.card}><Text style={s.cardTitle}>Datos de la versión anterior</Text><Text style={s.body}>Este navegador tiene una copia de la edición sin cuentas. Puedes revisarla e importarla expresamente a la cuenta abierta. La copia original se conserva.</Text><Button secondary onPress={() => run(() => setRestoring(load()))}>Revisar copia anterior</Button></View>}
          {db && <View style={s.card}><Text style={s.cardTitle}>Catálogo remoto</Text><Text style={s.body}>Consulta el catálogo de ejemplo de nuestra API. La importación agrega solamente registros faltantes y conserva tus cambios y documentos locales. Requiere conexión.</Text><View style={s.row}><Button disabled={busy} onPress={getRemote}>{busy ? 'Consultando servidor…' : 'Consultar API propia'}</Button><a href="./reporte" target="_blank" rel="noreferrer">Ver catálogo generado en el servidor</a></View>{remote && <View style={s.confirm}><Text>Respuesta de API propia: {remote.products.length} productos y {remote.units.length} unidades. Tipo de cambio de referencia: {remote.exchange} MXN/USD.</Text>{remote.products.map(p => <Text key={p.id}>{p.name} · {money(price(remote, p.id))}</Text>)}<Button secondary onPress={importRemote}>Importar registros faltantes</Button></View>}</View>}
          <View style={s.card}><Text style={s.cardTitle}>Notificaciones de pedidos</Text><Text style={s.body}>Permiso actual: {notificationStatus}. Al habilitarlas recibirás una notificación local cuando guardes un pedido. Se generan en este dispositivo, incluso sin red, mientras usas la app.</Text><Button secondary onPress={requestNotification}>Activar y probar notificaciones</Button></View>
          {db && <View style={s.card}><Text style={s.cardTitle}>Costeo local</Text><Field label="Tipo de cambio MXN por USD" numeric value={exchange} onChange={setExchange} /><Button onPress={() => run(() => commit(validate({ ...db, exchange }), 'Tipo de cambio actualizado. Los documentos guardados conservan sus precios.'))}>Guardar tipo de cambio</Button></View>}
          <View style={s.card}><Text style={s.cardTitle}>Tus datos, contigo</Text><Text style={s.body}>El almacenamiento pertenece a este navegador y dispositivo. Borrar los datos del sitio elimina los registros. Descarga un respaldo antes de cambiar de equipo o de navegador.</Text>{db && <Button onPress={backup}>Descargar respaldo JSON</Button>}<Text style={s.label}>Restaurar respaldo JSON</Text><input aria-label="Archivo de respaldo" type="file" accept="application/json,.json" onChange={restoreFile} />
            {restoring && <View style={s.confirm}><Text>El respaldo contiene {restoring.products.length} productos, {restoring.quotes.length} cotizaciones y {restoring.orders.length} pedidos. Reemplazará los datos de este navegador.</Text><View style={s.row}><Button onPress={() => run(() => { commit(restoring, 'Respaldo restaurado.'); setExchange(restoring.exchange); setRestoring(null); })}>Confirmar restauración</Button><Button secondary onPress={() => setRestoring(null)}>Cancelar restauración</Button></View></View>}
          </View>
          <View style={s.card}><Text style={s.cardTitle}>Instalar la aplicación</Text><Text style={s.body}>En Chrome o Edge usa «Instalar aplicación» en el menú del navegador. En Safari de iPhone usa Compartir → Agregar a inicio. La instalación requiere HTTPS o localhost y una primera visita con conexión.</Text>{install && <Button onPress={async () => { await install.prompt(); setInstall(null); }}>Instalar Muebles Esperanza</Button>}</View>
        </>}
        <Text style={s.footer}>Muebles Esperanza · Gestión local · MXN</Text>
      </View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  splash: { minHeight: '100vh', backgroundColor: '#174c3c', justifyContent: 'center', alignItems: 'center', gap: 22 },
  app: { minHeight: '100vh', backgroundColor: '#f5f6f4' }, shell: { flexDirection: 'row', minHeight: '100vh' },
  sidebar: { width: 245, backgroundColor: '#174c3c', padding: 30, gap: 16 }, brand: { color: '#e7c389', fontSize: 28, fontWeight: '800', letterSpacing: 4 }, brandName: { color: '#fff', fontSize: 26, fontWeight: '700', lineHeight: 32 }, sidebarSub: { color: '#c4d9d0', fontSize: 12, letterSpacing: 1.2, marginTop: 12 },
  nav: { gap: 6, marginVertical: 18 }, navItem: { padding: 12, borderRadius: 8 }, navText: { color: '#fff', fontSize: 16 },
  main: { flex: 1, padding: 40, maxWidth: 1280, gap: 20, minWidth: 0 }, topline: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }, eyebrow: { fontSize: 12, letterSpacing: 1.5, color: '#556d61' }, status: { color: '#365e4d', fontSize: 13 },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 16 }, title: { fontSize: 36, fontWeight: '700', color: '#163e31' }, subtitle: { fontSize: 16, color: '#58685f', marginTop: 8, lineHeight: 24 },
  hero: { backgroundColor: '#e4ece7', padding: 30, borderRadius: 16, gap: 18, borderLeftWidth: 5, borderLeftColor: '#b88444' }, heroLabel: { fontSize: 12, color: '#506c5c', letterSpacing: 2 }, heroTitle: { fontSize: 32, lineHeight: 39, fontWeight: '600', color: '#174c3c' }, heroText: { fontSize: 17, color: '#435d4f', lineHeight: 26 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 }, stat: { backgroundColor: '#fff', padding: 22, borderRadius: 12, flexGrow: 1, flexBasis: 150, gap: 8, borderWidth: 1, borderColor: '#dce4de' }, statNumber: { fontSize: 34, color: '#174c3c', fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 24, gap: 18, borderWidth: 1, borderColor: '#dce4de' }, cardTitle: { fontSize: 22, color: '#183d30', fontWeight: '600' }, body: { fontSize: 16, lineHeight: 26, color: '#40564a' }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  button: { backgroundColor: '#174c3c', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 7, alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }, buttonText: { color: '#fff', fontWeight: '600', fontSize: 15 }, secondary: { backgroundColor: '#edf3ef', borderWidth: 1, borderColor: '#c9d9cf' }, danger: { backgroundColor: '#fff0ed', borderColor: '#e7c5bf' },
  field: { gap: 9, marginBottom: 4 }, label: { fontSize: 15, fontWeight: '600', color: '#304d3e' }, input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#9fb3a7', borderRadius: 7, padding: 12, fontSize: 16, color: '#193d2e', minHeight: 46 },
  choice: { padding: 12, minHeight: 44, borderWidth: 1, borderColor: '#b3c7b9', borderRadius: 7 }, selected: { backgroundColor: '#174c3c', borderColor: '#174c3c' }, line: { padding: 16, borderRadius: 8, backgroundColor: '#f5f8f5', gap: 12 },
  count: { color: '#5d7164', fontSize: 14 }, record: { backgroundColor: '#fff', borderRadius: 10, padding: 22, gap: 18, borderWidth: 1, borderColor: '#dce4de' }, recordName: { fontSize: 20, fontWeight: '600', color: '#193d2e' }, meta: { fontSize: 14, color: '#647368', marginTop: 6 }, price: { fontSize: 22, fontWeight: '600', color: '#174c3c' },
  detail: { borderTopWidth: 1, borderColor: '#dce4de', paddingTop: 16, gap: 8 }, notice: { backgroundColor: '#e4efe8', padding: 16, borderRadius: 8, gap: 12 }, confirm: { backgroundColor: '#fff6e9', padding: 16, borderRadius: 8, gap: 14 }, footer: { fontSize: 13, color: '#617267', marginVertical: 20 },
});

createRoot(document.getElementById('root')).render(<AuthGate>{(workspace, generation) => <App key={`${workspace?.key ?? 'local'}:${generation}`} workspace={workspace} />}</AuthGate>);
