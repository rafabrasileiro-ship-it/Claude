// Cliente do segmentador: roda o modelo num Worker (a UI não trava). Se o aparelho não conseguir
// criar o Worker ou carregá-lo, cai para a thread principal (mais lento, mas funciona).
import { supportsFeature } from '@litertjs/core';
import { SegmenterEngine } from './engine.js';
import { StillSession } from './stillSession.js';

export class Segmenter {
  /** @param opts {wasmBase, modelUrl} URLs absolutas */
  constructor(opts) {
    this.opts = opts;
    this.mode = 'none';        // 'worker' | 'inline' | 'none'
    this.ready = false;
    this.lastMs = 0;
    this._worker = null;
    this._engine = null;
    this._seq = 0;
    this._pending = new Map();
    this._readyPromise = null;
  }

  whenReady() { return this._readyPromise ?? this.init(); }

  /** Arquivos .js/.wasm da variante que ESTE aparelho usa (o LiteRT.js escolhe por relaxed-SIMD). */
  async wasmFiles() {
    const name = (await supportsFeature('relaxedSimd')) ? 'litert_wasm_internal' : 'litert_wasm_compat_internal';
    return [name + '.js', name + '.wasm'];
  }

  init() {
    if (this._readyPromise) return this._readyPromise;
    this._readyPromise = (async () => {
      try {
        await this._initWorker();
        this.mode = 'worker';
      } catch (err) {
        console.warn('[segmentador] Worker indisponível, usando a thread principal:', err && err.message);
        this._terminateWorker();
        this._engine = new SegmenterEngine();
        await this._engine.init(this.opts);
        this._still = new StillSession(this._engine);
        this.mode = 'inline';
      }
      this.ready = true;
    })();
    return this._readyPromise;
  }

  _initWorker() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (fn, v) => { if (!settled) { settled = true; clearTimeout(timer); fn(v); } };
      const timer = setTimeout(() => done(reject, new Error('tempo esgotado ao iniciar o Worker')), 90_000);
      let w;
      try {
        w = new Worker(new URL('./segmenter.worker.js', import.meta.url));   // clássico (formato iife no build)
      } catch (e) { done(reject, e); return; }
      this._worker = w;
      w.onerror = (e) => done(reject, new Error(e.message || 'erro no Worker'));
      w.onmessage = (e) => {
        const d = e.data;
        if (d.type === 'ready') { w.onerror = null; done(resolve); }
        else if (d.type === 'error' && !this.ready && d.id === undefined) done(reject, new Error(d.message));
        else this._onMessage(d);
      };
      w.postMessage({ type: 'init', ...this.opts });
    });
  }

  _onMessage(d) {
    const p = this._pending.get(d.id);
    if (!p) return;
    this._pending.delete(d.id);
    if (d.type === 'result') { this.lastMs = d.ms; p.resolve(d.probs); }
    else if (d.type === 'still') p.resolve(d.still);
    else p.reject(new Error(d.message));
  }

  _terminateWorker() {
    if (this._worker) { this._worker.terminate(); this._worker = null; }
  }

  /**
   * @param rgba Uint8ClampedArray 512*512*4 — a posse do buffer passa para o Worker.
   * @returns {Promise<Float32Array>} probabilidades por classe (32*32*32)
   */
  async segment(rgba) {
    if (!this.ready) await this.whenReady();
    if (this.mode === 'worker') {
      const id = ++this._seq;
      return new Promise((resolve, reject) => {
        this._pending.set(id, { resolve, reject });
        this._worker.postMessage({ type: 'run', id, rgba: rgba.buffer }, [rgba.buffer]);
      });
    }
    return this._serial(async () => {
      const t0 = performance.now();
      const probs = Float32Array.from(await this._engine.run(rgba));
      this.lastMs = performance.now() - t0;
      return probs;
    });
  }

  /** Na thread principal o motor é um só: uma chamada espera a anterior. */
  _serial(fn) {
    const r = (this._tail || Promise.resolve()).then(fn);
    this._tail = r.catch(() => {});
    return r;
  }

  /**
   * Foto parada em alta definição (core/still.js).
   * @param views uma imagem RGBA 512x512 por item de VIEWS (a posse dos buffers passa para o Worker); a primeira também é a guia das bordas
   * @returns {Promise<{size, state, ceil, floor}>}
   */
  async refineStill(views, enabled) {
    if (!this.ready) await this.whenReady();
    if (this.mode === 'worker') return this._ask({ type: 'still', views: views.map((v) => v.buffer), enabled }, views.map((v) => v.buffer));
    return this._serial(() => this._still.read(views, enabled));
  }

  /** Refaz a máscara da última foto lida com outras superfícies, sem rodar o modelo de novo. null se não há foto lida. */
  async composeStill(enabled) {
    if (this.mode === 'worker') return this._ask({ type: 'compose', enabled });
    return this._serial(() => this._still.compose(enabled));
  }

  _ask(msg, transfer = []) {
    const id = ++this._seq;
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject });
      this._worker.postMessage({ ...msg, id }, transfer);
    });
  }
}
