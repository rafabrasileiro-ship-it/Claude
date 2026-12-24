// Fotografa os atlas de placas e grava em src/main/assets/tex/placas_<estádio>.jpg
//   node arte/placas/placas.mjs <pasta com os pacotes @fontsource> [estádio ...]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const aqui = dirname(fileURLToPath(import.meta.url)), [fontes, ...ids] = process.argv.slice(2);
const tipos = { '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const srv = createServer(async (q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), arq = u.startsWith('/fontes/') ? join(fontes, u.slice(8)) : join(aqui, u);
  try { const d = await readFile(arq); r.writeHead(200, { 'content-type': tipos[extname(arq)] || 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise(ok => srv.once('listening', ok));
const b = await chromium.launch();
for (const id of ids.length ? ids : ['coliseu', 'maracana', 'toquio', 'antartida', 'lua']) {
  const p = await b.newPage({ viewport: { width: 2048, height: 1024 } });
  p.on('pageerror', e => console.log(id, e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/placas.html?id=${id}`); await p.waitForFunction('window.pronto');
  await p.screenshot({ path: join(aqui, '../../src/main/assets/tex', `placas_${id}.jpg`), type: 'jpeg', quality: 86 }); await p.close();
}
await b.close(); srv.close();
