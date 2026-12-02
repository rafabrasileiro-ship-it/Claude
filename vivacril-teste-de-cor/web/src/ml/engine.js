// Motor de segmentação: LiteRT.js (WASM + XNNPACK) rodando o DeepLabV3+ MobileNetEdgeTPUv2-XS (ADE20K, int8).
// O modelo usado aqui é o mesmo do app nativo com o grafo cortado nos logits (sem o redimensionamento 256x256 / argmax /
// 512x512 inúteis): saída 1x32x32x32 int8 = grade 32x32 x 32 classes. O softmax dá a probabilidade de cada classe por célula,
// que alimenta a regra "só parede/piso/teto, sem móveis nem espelhos" (core/surfaces.js).
import { loadLiteRt, loadAndCompile, Tensor } from '@litertjs/core';
import { GRID, NUM_CLASSES, softmaxLogits } from '../core/surfaces.js';

export const SIZE = 512;
export const LOGIT_SCALE = 0.2203446477651596;      // quantização da saída do modelo (tensor de logits)
export const LOGIT_ZERO = 62;

export class SegmenterEngine {
  constructor() {
    this.model = null;
    this.input = new Int8Array(SIZE * SIZE * 3);
    this.probs = new Float32Array(GRID * GRID * NUM_CLASSES);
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
    // aquecimento: a primeira inferência paga alocação/empacotamento de pesos do XNNPACK; faz isso já, antes da câmera abrir
    this.input.fill(0);
    await this._infer();
  }

  /**
   * @param rgba Uint8ClampedArray|Uint8Array 512*512*4 (RGBA, "em pé")
   * @returns {Promise<Float32Array>} probabilidades por classe, 32*32*32 (célula-major, linha a linha). O buffer é reutilizado.
   */
  async run(rgba) {
    const inp = this.input;
    for (let i = 0, j = 0; i < SIZE * SIZE * 4; i += 4, j += 3) {
      inp[j] = rgba[i] - 128;
      inp[j + 1] = rgba[i + 1] - 128;
      inp[j + 2] = rgba[i + 2] - 128;
    }
    return this._infer();
  }

  async _infer() {
    const t = new Tensor(this.input, [1, SIZE, SIZE, 3], 'int8');
    let out, w;
    try {
      out = await this.model.run(t);
      const o = Array.isArray(out) ? out[0] : Object.values(out)[0];
      w = await o.moveTo('wasm');
      const arr = w.toTypedArray();
      if (arr.length !== GRID * GRID * NUM_CLASSES) throw new Error(`saída inesperada do modelo (${arr.length} valores)`);
      softmaxLogits(arr, arr instanceof Int8Array ? LOGIT_SCALE : 1, LOGIT_ZERO, this.probs);
      try { o.delete(); } catch (_) { /* já liberado */ }
      return this.probs;
    } finally {
      try { t.delete(); } catch (_) { /* ok */ }
      try { if (w) w.delete(); } catch (_) { /* ok */ }
    }
  }
}
