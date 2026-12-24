// Autoteste embutido (só entra em builds com VITE_SELFTEST=1). Roda no próprio ambiente alvo (Chromium, WKWebView do
// simulador iOS, Android WebView) e responde: WebGL2 ok? Worker + modelo ok e idênticos ao Python? A pintura funciona?
import { CompareMode } from './core/geometry.js';
import { LightingEstimator, MaskPipeline } from './core/mask.js';
import { VIEWS } from './core/still.js';
import { GRID, NUM_CLASSES, CLASS, softmaxLogits } from './core/surfaces.js';
import { LOGIT_SCALE, LOGIT_ZERO } from './ml/engine.js';
import { loadPhoto } from './camera/photo.js';
import { $, show } from './ui/dom.js';

// Referência: logits int8 do mesmo modelo rodado em Python (ai-edge-litert) sobre a mesma entrada (selftest/logits_ref_int8.bin).
export async function runSelfTest({ renderer, segmenter, thumb, live }) {
  const out = { ok: false, platform: navigator.userAgent, steps: [] };
  const base = new URL('./', document.baseURI).href;
  const step = async (name, fn) => {
    const t0 = performance.now();
    try {
      const detail = await fn();
      out.steps.push({ name, ok: true, ms: Math.round(performance.now() - t0), detail });
    } catch (e) {
      out.steps.push({ name, ok: false, error: String((e && e.message) || e) });
      throw e;
    }
  };

  try {
    await step('ambiente', async () => {
      // o que o navegador/WebView oferece de fato (decide o que funciona no iOS e no Android)
      const simd = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (_) { return false; } })();
      return {
        origin: location.origin, secureContext: window.isSecureContext, getUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
        geolocation: !!navigator.geolocation, orientationPermissionApi: typeof (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission),
        wasm: typeof WebAssembly === 'object', wasmSimd: simd, sharedArrayBuffer: typeof SharedArrayBuffer, worker: typeof Worker,
        offscreenCanvas: typeof OffscreenCanvas, rVFC: typeof HTMLVideoElement.prototype.requestVideoFrameCallback, wakeLock: !!navigator.wakeLock,
        dpr: window.devicePixelRatio, screen: `${screen.width}x${screen.height}`,
      };
    });

    await step('webgl2', async () => {
      const gl = renderer.gl;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return { version: gl.getParameter(gl.VERSION), gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/d', maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
    });

    await step('worker+modelo', async () => {
      await segmenter.whenReady();
      return { mode: segmenter.mode };
    });

    await step('inferencia-exata', async () => {
      const bin = new Int8Array(await (await fetch(base + 'selftest/input_int8.bin')).arrayBuffer());
      const rgba = new Uint8ClampedArray(512 * 512 * 4);
      for (let i = 0; i < 512 * 512; i++) {
        rgba[i * 4] = bin[i * 3] + 128; rgba[i * 4 + 1] = bin[i * 3 + 1] + 128; rgba[i * 4 + 2] = bin[i * 3 + 2] + 128; rgba[i * 4 + 3] = 255;
      }
      const ref = new Int8Array(await (await fetch(base + 'selftest/logits_ref_int8.bin')).arrayBuffer());
      const refProbs = softmaxLogits(ref, LOGIT_SCALE, LOGIT_ZERO);
      const probs = await segmenter.segment(rgba.slice());
      let maxDiff = 0, mismatch = 0, wallCells = 0;
      for (let c = 0; c < GRID * GRID; c++) {
        const o = c * NUM_CLASSES;
        let a = 0, b = 0;
        for (let k = 0; k < NUM_CLASSES; k++) {
          const d = Math.abs(probs[o + k] - refProbs[o + k]);
          if (d > maxDiff) maxDiff = d;
          if (probs[o + k] > probs[o + a]) a = k;
          if (refProbs[o + k] > refProbs[o + b]) b = k;
        }
        if (a !== b) mismatch++;
        if (a === CLASS.WALL) wallCells++;
      }
      if (mismatch > 2 || maxDiff > 0.02) throw new Error(`diferente do Python: ${mismatch} células com classe diferente, diferença máxima de probabilidade ${maxDiff.toFixed(4)}`);
      // velocidade (o buffer vai para o Worker a cada chamada: copia a entrada)
      const times = [];
      for (let i = 0; i < 6; i++) { await segmenter.segment(rgba.slice()); times.push(segmenter.lastMs); }
      times.sort((x, y) => x - y);
      return { cells: GRID * GRID, classMismatch: mismatch, maxProbDiff: +maxDiff.toFixed(5), wallCells, inferenceMsMedian: Math.round(times[3]), inferenceMsMin: Math.round(times[0]), mode: segmenter.mode };
    });

    await step('pintura', async () => {
      const blob = await (await fetch(base + 'selftest/room.jpg')).blob();
      const { canvas, width, height } = await loadPhoto(blob);
      renderer.frozen = false;
      renderer.uploadFrame(canvas, width, height);
      const light = new LightingEstimator();
      const rgba = thumb.capture(canvas);
      const keep = rgba.slice();
      const probs = await segmenter.segment(rgba);
      const obs = live.loadStill(probs);
      light.update(keep, obs, live.size);
      renderer.wallMean = light.wallMeanLuma;
      const mask = live.pipe.finalMask(), M = live.size;
      renderer.setMask(live.pipe.toBytes(mask), M);
      renderer.params = { rgb: [0.659, 0.373, 0.322], lrv: 0.2, finishType: 0, patternStrength: 0, patternScale: 1, calibration: null };
      renderer.render(true);
      const cap = renderer.captureDual();
      if (!cap) throw new Error('captura vazia');
      // diferença média |painted - original| dentro e fora da parede
      let inSum = 0, inN = 0, outSum = 0, outN = 0;
      const { original: o, painted: p } = cap;
      for (let y = 0; y < o.height; y += 2) {
        for (let x = 0; x < o.width; x += 2) {
          const m = mask[Math.floor(y / o.height * M) * M + Math.floor(x / o.width * M)];
          const i = (y * o.width + x) * 4;
          const d = (Math.abs(p.data[i] - o.data[i]) + Math.abs(p.data[i + 1] - o.data[i + 1]) + Math.abs(p.data[i + 2] - o.data[i + 2])) / 3;
          if (m > 0.95) { inSum += d; inN++; } else if (m < 0.02) { outSum += d; outN++; }
        }
      }
      const wallDelta = inN ? inSum / inN : 0, otherDelta = outN ? outSum / outN : 0;
      if (!(wallDelta > 25)) throw new Error(`a parede não mudou de cor (Δ=${wallDelta.toFixed(1)})`);
      if (!(otherDelta < 3)) throw new Error(`a tinta vazou para fora da parede (Δ=${otherDelta.toFixed(1)})`);
      // leitura em alta definição da mesma foto (6 leituras do modelo + ajuste da borda)
      const t1 = performance.now();
      const r = await segmenter.refineStill(VIEWS.map((v) => thumb.captureView(canvas, width, height, v)), { wall: true });
      const still = new MaskPipeline(r.size);
      still.adoptStill(r);
      const hd = still.render([1, 0, 0, 0, 1, 0, 0, 0, 1]), refineMs = Math.round(performance.now() - t1);
      const frac = (a, t) => { let n = 0; for (const v of a) if (v > t) n++; return n / a.length; };
      const wallQuick = frac(mask, 0.5), wallHd = frac(hd, 127);
      if (!(Math.abs(wallHd - wallQuick) < 0.12 && wallHd > 0.05)) throw new Error(`alta definição discrepante: ${wallQuick.toFixed(3)} -> ${wallHd.toFixed(3)}`);
      renderer.setMask(hd, r.size);
      // deixa o resultado visível na tela (cortina Antes | Depois)
      renderer.compareMode = CompareMode.CURTAIN;
      renderer.splitX = 0.5;
      renderer.render(true);
      show($('start'), false);
      return { refineMs, wallQuick: +wallQuick.toFixed(3), wallHd: +wallHd.toFixed(3), wallDelta: +wallDelta.toFixed(1), outsideDelta: +otherDelta.toFixed(2), frame: `${o.width}x${o.height}` };
    });
    out.ok = true;
  } catch (_) { /* detalhes já em out.steps */ }

  const text = (out.ok ? 'SELFTEST OK' : 'SELFTEST FALHOU') + '\n' + out.steps.map((s) => `${s.ok ? '✔' : '✘'} ${s.name} ${s.ms ?? ''}ms ${s.ok ? JSON.stringify(s.detail) : s.error}`).join('\n');
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.style.cssText = 'position:absolute;z-index:99;top:calc(env(safe-area-inset-top,0px) + 8px);left:8px;right:8px;margin:0;padding:8px;background:rgba(0,0,0,.78);color:#7CFC7C;font:11px/1.35 monospace;white-space:pre-wrap;word-break:break-all;pointer-events:none';
  if (!out.ok) pre.style.color = '#ff8080';
  pre.textContent = text;
  $('app').append(pre);
  document.title = out.ok ? 'SELFTEST OK' : 'SELFTEST FALHOU';
  window.__selftest = out;
  console.log('[SELFTEST] ' + JSON.stringify(out));
  return out;
}
