// Worker clássico (o loader do LiteRT.js usa importScripts, que não existe em módulo-worker).
import { SegmenterEngine } from './engine.js';

const engine = new SegmenterEngine();

self.onmessage = async (e) => {
  const d = e.data;
  try {
    if (d.type === 'init') {
      await engine.init(d);
      self.postMessage({ type: 'ready' });
    } else if (d.type === 'run') {
      const t0 = performance.now();
      const probs = Float32Array.from(await engine.run(new Uint8Array(d.rgba)));     // cópia: o buffer do motor é reutilizado
      self.postMessage({ type: 'result', id: d.id, probs, ms: performance.now() - t0 }, [probs.buffer]);
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: d.id, message: String((err && err.stack) || err) });
  }
};
