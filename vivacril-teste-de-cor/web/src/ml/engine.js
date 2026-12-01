// Motor de segmentação: LiteRT.js (WASM + XNNPACK) rodando o DeepLabV3+ MobileNetEdgeTPUv2-XS (ADE20K, int8).
// Entrada 1x512x512x3 int8 (RGB - 128). Saída 1x512x512 float32 com o índice da classe; classe 1 = parede.
import { loadLiteRt, loadAndCompile, Tensor } from '@litertjs/core';

export const SIZE = 512;
export const WALL_CLASS = 1;

export class SegmenterEngine {
  constructor() {
    this.model = null;
    this.input = new Int8Array(SIZE * SIZE * 3);
  }

  /**
   * @param wasmBase URL ABSOLUTA da pasta com litert_wasm_*.js/.wasm (termina em "/")
   * @param modelUrl URL absoluta do .tflite
   */
  async init({ wasmBase, modelUrl }) {
    const base = wasmBase.endsWith('/') ? wasmBase : wasmBase + '/';
    // Num Worker clássico o glue Emscripten resolve o .wasm relativo ao script do WORKER (não ao glue):
    // o wrapper repassa self.Module à fábrica do módulo, então fixamos o local aqui.
    self.Module = {
      locateFile: (p) => base + p,
      // o runtime WASM escreve INFO/WARNING no stderr (viram console.error): só deixa passar erros de verdade
      print: () => {},
      printErr: (t) => { if (!/^(INFO|WARNING|VERBOSE)\b/.test(String(t))) console.error(t); },
    };
    await loadLiteRt(base);
    this.model = await loadAndCompile(modelUrl, { accelerator: 'wasm' });
  }

  /**
   * @param rgba Uint8ClampedArray|Uint8Array 512*512*4 (RGBA, "em pé")
   * @returns {Promise<Uint8Array>} 1 onde o modelo disse "parede", 0 no resto (512*512)
   */
  async run(rgba) {
    const inp = this.input;
    for (let i = 0, j = 0; i < SIZE * SIZE * 4; i += 4, j += 3) {
      inp[j] = rgba[i] - 128;
      inp[j + 1] = rgba[i + 1] - 128;
      inp[j + 2] = rgba[i + 2] - 128;
    }
    const t = new Tensor(inp, [1, SIZE, SIZE, 3], 'int8');
    let out, w;
    try {
      out = await this.model.run(t);
      const o = Array.isArray(out) ? out[0] : Object.values(out)[0];
      w = await o.moveTo('wasm');
      const f = w.toTypedArray();
      const wall = new Uint8Array(SIZE * SIZE);
      for (let i = 0; i < wall.length; i++) wall[i] = Math.round(f[i]) === WALL_CLASS ? 1 : 0;
      try { o.delete(); } catch (_) { /* já liberado */ }
      return wall;
    } finally {
      try { t.delete(); } catch (_) { /* ok */ }
      try { if (w) w.delete(); } catch (_) { /* ok */ }
    }
  }
}
