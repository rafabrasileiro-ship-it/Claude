// Worker clássico (o loader do LiteRT.js usa importScripts, que não existe em módulo-worker).
import { SegmenterEngine } from './engine.js';
import { StillSession } from './stillSession.js';

const engine = new SegmenterEngine();
const still = new StillSession(engine);

async function handle(d) {
  try {
    if (d.type === 'init') {
      await engine.init(d);
      self.postMessage({ type: 'ready' });
    } else if (d.type === 'run') {
      const t0 = performance.now();
      const probs = Float32Array.from(await engine.run(new Uint8Array(d.rgba)));     // cópia: o buffer do motor é reutilizado
      self.postMessage({ type: 'result', id: d.id, probs, ms: performance.now() - t0 }, [probs.buffer]);
    } else if (d.type === 'still' || d.type === 'compose') {
      const r = d.type === 'still' ? await still.read(d.views.map((b) => new Uint8Array(b)), d.enabled) : still.compose(d.enabled);
      self.postMessage({ type: 'still', id: d.id, still: r }, r ? [r.state, r.ceil, r.floor].filter(Boolean).map((a) => a.buffer) : []);
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: d.id, message: String((err && err.stack) || err) });
  }
}

// O motor tem um só buffer de entrada: cada pedido espera o anterior terminar.
let tail = Promise.resolve();
self.onmessage = (e) => { tail = tail.then(() => handle(e.data)); };
