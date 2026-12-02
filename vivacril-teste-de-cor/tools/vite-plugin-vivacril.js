// Plugin do build: copia os ativos compartilhados (modelo, catálogo, texturas), as variantes WASM do LiteRT.js,
// (opcionalmente) os arquivos do autoteste, e gera o service worker do PWA.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHARED = path.join(ROOT, 'shared/assets');
const SELFTEST = path.join(ROOT, 'shared/selftest');
const WASM_DIR = path.join(ROOT, 'node_modules/@litertjs/core/wasm');
// O LiteRT.js escolhe sozinho: "internal" (relaxed SIMD: Chrome) ou "compat" (Safari/iOS e outros).
const WASM_FILES = ['litert_wasm_internal.js', 'litert_wasm_internal.wasm', 'litert_wasm_compat_internal.js', 'litert_wasm_compat_internal.wasm'];
const MIME = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.tflite': 'application/octet-stream', '.bin': 'application/octet-stream' };

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

const swSource = (cache, precache) => `// GERADO no build (tools/vite-plugin-vivacril.js)
const CACHE = ${JSON.stringify(cache)};
const PRECACHE = ${JSON.stringify(precache)};
const RUNTIME = ['/litert/', '/models/'];   // grandes: cache na primeira vez que forem usados
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('vivacril-tdc-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && RUNTIME.some((p) => url.pathname.includes(p))) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
`;

export default function vivacril() {
  let outDir = '';
  const selftest = process.env.VITE_SELFTEST === '1';
  return [
    {
      name: 'vivacril-dev-assets',
      apply: 'serve',
      configureServer(server) {
        const map = [['/models/', path.join(SHARED, 'models')], ['/catalog/', path.join(SHARED, 'catalog')], ['/textures/', path.join(SHARED, 'textures')],
          ['/litert/', WASM_DIR], ['/selftest/', SELFTEST]];
        server.middlewares.use((req, res, next) => {
          const url = (req.url || '').split('?')[0];
          for (const [prefix, dir] of map) {
            if (url.startsWith(prefix)) {
              const f = path.join(dir, decodeURIComponent(url.slice(prefix.length)));
              if (f.startsWith(dir) && fs.existsSync(f) && fs.statSync(f).isFile()) {
                res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
                fs.createReadStream(f).pipe(res);
                return;
              }
            }
          }
          next();
        });
      },
    },
    {
      name: 'vivacril-build-assets',
      apply: 'build',
      configResolved(cfg) { outDir = path.resolve(cfg.root, cfg.build.outDir); },
      closeBundle() {
        // o modelo "completo" (grafo com argmax) é só do app nativo Kotlin: o app web usa o modelo de logits (menor e mais rápido)
        fs.cpSync(SHARED, outDir, { recursive: true, filter: (src) => path.basename(src) !== 'wall_segmenter_ade20k_int8.tflite' });
        fs.mkdirSync(path.join(outDir, 'litert'), { recursive: true });
        for (const f of WASM_FILES) fs.copyFileSync(path.join(WASM_DIR, f), path.join(outDir, 'litert', f));
        if (selftest) fs.cpSync(SELFTEST, path.join(outDir, 'selftest'), { recursive: true });
        // service worker do PWA: pré-cache do "casco" do app (o que é grande entra no cache ao ser usado)
        const files = walk(outDir).filter((f) => f !== 'sw.js' && !/^(litert|models|selftest)\//.test(f) && !f.endsWith('.txt'));
        const hash = crypto.createHash('sha1');
        for (const f of files) hash.update(f + fs.statSync(path.join(outDir, f)).size);
        fs.writeFileSync(path.join(outDir, 'sw.js'), swSource('vivacril-tdc-' + hash.digest('hex').slice(0, 10), ['./', ...files.map((f) => './' + f)]));
      },
    },
  ];
}
