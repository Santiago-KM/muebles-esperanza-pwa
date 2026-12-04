import { readdir, readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = resolve(root, 'dist');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const assets = {};
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'server' || entry.name === '.openai') continue;
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else assets['/' + relative(dist, path).replaceAll('\\', '/')] = { body: (await readFile(path)).toString('base64'), type: mime[extname(path)] ?? 'application/octet-stream' };
  }
}
await walk(dist);
await mkdir(resolve(dist, 'server'), { recursive: true });
await build({
  stdin: { resolveDir: root, contents: `import { serverResponse } from './src/server/handler.js';
    const assets = ${JSON.stringify(assets)};
    export default { async fetch(request, env = {}) {
      const response = serverResponse(request, env); if (response) return response;
      if (!['GET','HEAD'].includes(request.method)) return new Response('Método no permitido', {status:405});
      const path = new URL(request.url).pathname;
      const asset = assets[path === '/' ? '/index.html' : path];
      if (!asset) return new Response('No encontrado', {status:404});
      const body = Uint8Array.from(atob(asset.body), c => c.charCodeAt(0));
      return new Response(request.method === 'HEAD' ? null : body, {headers: {'Content-Type':asset.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
    }};` },
  outfile: resolve(dist, 'server/index.js'), bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true,
});
console.log(`Worker publicado preparado con ${Object.keys(assets).length} recursos y API propia.`);
