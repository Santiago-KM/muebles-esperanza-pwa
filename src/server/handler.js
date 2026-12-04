import { seed, price, money } from '../domain.js';

const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function serverResponse(request, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname;
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (path.startsWith('/api/')) {
    headers['Content-Type'] = 'application/json; charset=utf-8';
    if (request.method !== 'GET') return new Response(JSON.stringify({ error: 'API de consulta. El CRUD de trabajo se guarda en el dispositivo.' }), { status: 405, headers: { ...headers, Allow: 'GET' } });
    if (path === '/api/health') return Response.json({ status: 'ok', service: 'muebles-esperanza-pwa' }, { headers });
    if (path === '/api/config') {
      const url = env.SUPABASE_URL;
      const key = env.SUPABASE_PUBLISHABLE_KEY;
      if (!url && !key) return Response.json({ configured: false }, { headers });
      let validKey = typeof key === 'string' && key.startsWith('sb_publishable_');
      if (!validKey && typeof key === 'string' && key.split('.').length === 3) {
        try { validKey = JSON.parse(atob(key.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).role === 'anon'; } catch { /* No se expone una llave desconocida. */ }
      }
      if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(url ?? '') || !validKey) return Response.json({ error: 'Configuración pública de Supabase inválida.' }, { status: 503, headers });
      return Response.json({ configured: true, url, publishableKey: key }, { headers });
    }
    if (path === '/api/catalog') return Response.json({ ...seed(), source: 'API propia Muebles Esperanza', fetchedAt: new Date().toISOString() }, { headers });
    return Response.json({ error: 'Ruta no encontrada.' }, { status: 404, headers });
  }
  if (path === '/reporte') {
    const db = seed();
    const rows = db.products.map(p => `<tr><td>${escape(p.name)}</td><td>${escape(p.type)}</td><td>${escape(money(price(db, p.id)))}</td></tr>`).join('');
    return new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Catálogo del servidor · Muebles Esperanza</title><style>body{font:17px system-ui;margin:0;color:#193d2e;background:#f5f6f4}main{max-width:900px;margin:auto;padding:28px}table{width:100%;border-collapse:collapse;background:white}td,th{padding:14px;text-align:left;border-bottom:1px solid #dce4de}a{color:#174c3c}small{display:block;margin-top:24px} @media(max-width:500px){td,th{padding:8px;font-size:14px}}</style></head><body><main><a href="/">Volver a la aplicación</a><h1>Catálogo del servidor</h1><p>Esta vista HTML se genera en el servidor. Muestra el catálogo remoto de ejemplo, independiente de tus registros locales.</p><table><thead><tr><th>Producto</th><th>Tipo</th><th>Precio MXN</th></tr></thead><tbody>${rows}</tbody></table><small>Consulta generada: ${escape(new Date().toISOString())}. Tipo de cambio: 18 MXN/USD.</small></main></body></html>`, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
  }
  return null;
}
