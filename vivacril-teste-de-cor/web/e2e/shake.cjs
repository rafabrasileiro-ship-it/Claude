// Teste ponta a ponta de "mão tremendo" no Chromium: uma câmera SINTÉTICA (canvas) mostra a foto de um quarto tremendo (6 a 11 Hz +
// deriva lenta) e o app inteiro roda de verdade (GPU/WebGL, leitura em cinza, rastreador, Worker com o modelo, fusão, máscara).
// A verdade-base é a própria máscara do app com a câmera PARADA, movida pela pose exata da câmera sintética: mede só o quanto a
// máscara "escorrega" (a semântica do modelo é a mesma nos dois lados). Três configurações são comparadas:
//   - sem rastreio  (a máscara fica fixa na tela, como antes da v2.1);
//   - rastreio real (o rastreador de movimento do app);
//   - rastreio perfeito ("oráculo": usa a pose exata da câmera sintética) — o teto que o restante do pipeline permite.
// Também mede a observação BRUTA do modelo contra a referência no próprio quadro: é o limite "semântico" (o modelo não vê um quadro
// deslocado 3 px exatamente como o parado), que nenhum rastreio consegue superar sozinho.
// O atraso da segmentação é imposto em quadros (determinístico, não depende da velocidade do computador).
// Uso: NODE_PATH=$(npm root -g) node web/e2e/shake.cjs   (precisa do build em dist-web servido, padrão vite preview :4173)
// Modo avaliação (várias cenas, verdade HUMANA): SCENES=/caminho/cenas.json, lista de {name, img, gt}; 'gt' é um PNG em que branco = parede
// (mesma proporção da imagem). A referência passa a ser a anotação humana e o relatório mostra o custo real da tremedeira (IoU parado -> tremendo).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const URL = process.env.URL || 'http://127.0.0.1:4173/?e2e';
const OUT = process.env.OUT || '/tmp/vivacril-e2e';
fs.mkdirSync(OUT, { recursive: true });
const IMG_B64 = fs.readFileSync(`${ROOT}/shared/selftest/room.jpg`).toString('base64');

let pass = 0, fail = 0;
async function step(name, fn) {
  try { const d = await fn(); pass++; console.log('  ✔', name, d !== undefined ? JSON.stringify(d) : ''); }
  catch (e) { fail++; console.log('  ✘', name, '\n      ', String(e.message).split('\n')[0].slice(0, 400)); }
}
const ok = (c, m) => { if (!c) throw new Error(m || 'falhou'); };

// Código que roda DENTRO da página: câmera sintética + protocolo de medição.
const PAGE_LIB = `(() => {
  const W = 640, H = 480, FPS = 30, MARGIN = 1.2;
  const v = window.__vivacril;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const loadImg = (b64, type = 'image/jpeg') => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('imagem inválida')); im.src = 'data:' + type + ';base64,' + b64; });

  // ---- matrizes 3x3 afins (linha a linha), como em transform.js ----
  const mulM = (A, B) => [A[0]*B[0]+A[1]*B[3], A[0]*B[1]+A[1]*B[4], A[0]*B[2]+A[1]*B[5]+A[2], A[3]*B[0]+A[4]*B[3], A[3]*B[1]+A[4]*B[4], A[3]*B[2]+A[4]*B[5]+A[5], 0, 0, 1];
  const invM = (A) => { const d = A[0]*A[4]-A[1]*A[3], i = 1/d; return [A[4]*i, -A[1]*i, (A[1]*A[5]-A[2]*A[4])*i, -A[3]*i, A[0]*i, (A[2]*A[3]-A[0]*A[5])*i, 0, 0, 1]; };
  const N = [W, 0, -0.5*W, 0, H, -0.5*H, 0, 0, 1], Ni = invM(N);
  /** pose da câmera sintética -> transformação "ponto do mundo (quadro parado) -> ponto deste quadro", em coordenadas normalizadas */
  const camMatrix = (p) => { const t = p.rot * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return mulM(Ni, mulM([c, -s, p.dx, s, c, p.dy, 0, 0, 1], N)); };

  class SynthCam {
    constructor(img) {
      this.img = img; this.video = document.createElement('canvas'); this.video.width = W; this.video.height = H;
      this.ctx = this.video.getContext('2d', { willReadFrequently: true });
      this.frames = 0; this.stream = {}; this.amp = 0; this.paused = false; this.pose = { dx: 0, dy: 0, rot: 0 }; this.draw();
    }
    get ready() { return true; } get width() { return W; } get height() { return H; }
    poseAt(f) {
      const t = f / FPS, a = this.amp, S = Math.sin, P = 2 * Math.PI;
      return {
        dx: a * (6.5 * S(P * 7.5 * t) + 3 * S(P * 10.7 * t + 1) + 19 * S(P * 0.8 * t)),
        dy: a * (5.5 * S(P * 6.1 * t + 2) + 3.5 * S(P * 9.3 * t) + 14 * S(P * 0.6 * t + 1)),
        rot: a * (0.25 * S(P * 5.2 * t) + 0.4 * S(P * 0.7 * t)),
      };
    }
    draw() {
      const p = this.pose, c = this.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
      c.translate(W / 2 + p.dx, H / 2 + p.dy); c.rotate(p.rot * Math.PI / 180); c.scale(MARGIN, MARGIN);
      c.drawImage(this.img, -W / 2, -H / 2, W, H);
    }
    consumeNewFrame() { if (this.paused) return false; this.frames++; this.pose = this.poseAt(this.frames); this.draw(); return true; }
    pause() { this.paused = true; } async resume() { this.paused = false; } stop() {} async start() {}
  }

  // ---- rastreadores alternativos ----
  const IDENT = () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const stub = (D, first) => ({ ok: true, flat: false, first, D, motion: 0, tx: 0, ty: 0, rot: 0, scale: 1, ncc: 1, sharp: 1 });
  const noneTracker = { reset() {}, track() { return stub(IDENT(), false); } };
  const oracleTracker = {
    prev: null,
    reset() { this.prev = null; },
    track() {
      const A = camMatrix(window.__cam.pose), first = !this.prev;
      const D = first ? IDENT() : Float64Array.from(mulM(this.prev, invM(A)));       // quadro novo -> quadro anterior
      this.prev = A;
      return stub(D, first);
    },
  };

  const waitFrames = async (cam, n) => { const f0 = cam.frames; while (cam.frames - f0 < n) await sleep(5); };

  // máscara de referência (128x128) movida pela pose da câmera -> verdade-base binária (S*S) no quadro dessa pose
  let refCanvas = null, gtCtx = null;
  const gtFor = (p, S) => {
    gtCtx.setTransform(1, 0, 0, 1, 0, 0); gtCtx.clearRect(0, 0, W, H); gtCtx.imageSmoothingEnabled = false;
    gtCtx.translate(W / 2 + p.dx, H / 2 + p.dy); gtCtx.rotate(p.rot * Math.PI / 180); gtCtx.translate(-W / 2, -H / 2);
    gtCtx.drawImage(refCanvas, 0, 0, W, H);
    const d = gtCtx.getImageData(0, 0, W, H).data, out = new Uint8Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[y * S + x] = d[(Math.floor((y + 0.5) / S * H) * W + Math.floor((x + 0.5) / S * W)) * 4] > 127 ? 1 : 0;
    return out;
  };
  const score = (gt, pred, S, acc) => {
    for (let i = 0; i < S * S; i++) {
      const g = gt[i], d = pred[i];
      if (g) { acc.wall++; if (!d) acc.miss++; } else { acc.non++; if (d) acc.leak++; }
      if (g && d) acc.inter++; if (g || d) acc.uni++;
    }
  };
  const summary = (a) => ({ iou: a.uni ? a.inter / a.uni : 0, leak: a.non ? a.leak / a.non : 0, miss: a.wall ? a.miss / a.wall : 0 });

  /** para a câmera e espera a inferência em andamento terminar (sem resultados "velhos" depois de um reset) */
  const drain = async (cam) => { cam.paused = true; while (v.live.busy) await sleep(5); };

  window.__shake = {
    async setup(b64, latencyFrames) {
      const img = await loadImg(b64);
      const cam = new SynthCam(img);
      window.__cam = cam;
      v.useSyntheticCamera(cam);
      v.live.reset();
      v.startLive();
      // atraso imposto da segmentação (em quadros da câmera)
      const orig = v.segmenter.segment.bind(v.segmenter);
      v.segmenter.segment = async (rgba) => {
        const f0 = cam.frames; const p = await orig(rgba);
        while (!cam.paused && cam.frames - f0 < latencyFrames) await sleep(3);
        return p;
      };
      window.__realTracker = v.live.tracker;
      window.__hook = null;                              // (fid, obs) -> void, chamado a cada resultado do modelo
      const onProbs = v.live.onProbs.bind(v.live);
      v.live.onProbs = (fid, probs) => { const obs = onProbs(fid, probs); if (window.__hook) window.__hook(fid, obs); return obs; };
      return true;
    },
    /** troca a imagem da câmera sintética (câmera parada) */
    async setScene(b64) {
      const cam = window.__cam; await drain(cam);
      cam.img = await loadImg(b64); cam.amp = 0; cam.pose = { dx: 0, dy: 0, rot: 0 }; cam.draw();
      v.live.reset(); cam.frames = 0; cam.paused = false;
      return true;
    },
    /**
     * Máscara de referência (128x128, 0..255). Sem gtB64: a máscara do próprio app com a câmera parada (mede só o "escorregão").
     * Com gtB64 (PNG, branco = parede, mesma proporção da imagem): a anotação humana, vista pela câmera parada (mede o resultado absoluto).
     */
    async reference(gtB64) {
      const cam = window.__cam; cam.amp = 0; await drain(cam);
      v.live.reset(); cam.frames = 0; cam.paused = false;
      await waitFrames(cam, 2);
      const S = v.live.size;
      await new Promise((res, rej) => { const t0 = performance.now(); const t = setInterval(() => { if (v.live.integrations >= 8) { clearInterval(t); res(); } else if (performance.now() - t0 > 90000) { clearInterval(t); rej(new Error('máscara de referência não convergiu')); } }, 20); });
      await waitFrames(cam, 3);
      const appMask = Uint8Array.from(v.live.render());
      window.__ref = appMask;
      refCanvas = document.createElement('canvas'); refCanvas.width = refCanvas.height = S;
      if (gtB64) {
        // a anotação passa pela MESMA transformação do quadro da câmera parada (esticada ao quadro, ampliada por MARGIN em torno do centro)
        const gtImg = await loadImg(gtB64, 'image/png'), rc = refCanvas.getContext('2d', { willReadFrequently: true });
        rc.setTransform(S / W, 0, 0, S / H, 0, 0); rc.imageSmoothingEnabled = false; rc.fillStyle = '#000'; rc.fillRect(0, 0, W, H);
        rc.translate(W / 2, H / 2); rc.scale(MARGIN, MARGIN); rc.drawImage(gtImg, -W / 2, -H / 2, W, H);
        const d = rc.getImageData(0, 0, S, S).data; window.__ref = new Uint8Array(S * S);
        for (let i = 0; i < S * S; i++) window.__ref[i] = d[4 * i] > 127 ? 255 : 0;
      }
      const id = new ImageData(S, S); let n = 0;
      for (let i = 0; i < S * S; i++) { const g = window.__ref[i]; id.data[4 * i] = id.data[4 * i + 1] = id.data[4 * i + 2] = g; id.data[4 * i + 3] = 255; if (g > 127) n++; }
      refCanvas.getContext('2d').setTransform(1, 0, 0, 1, 0, 0);
      refCanvas.getContext('2d').putImageData(id, 0, 0);
      const gc = document.createElement('canvas'); gc.width = W; gc.height = H; gtCtx = gc.getContext('2d', { willReadFrequently: true });
      const oc = document.createElement('canvas'); oc.width = W; oc.height = H; const ox = oc.getContext('2d');
      ox.drawImage(cam.video, 0, 0);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const r = window.__ref[y * S + x] > 127, a = appMask[y * S + x] > 127;
        if (!r && !a) continue;
        ox.fillStyle = r && a ? 'rgba(255,45,149,0.55)' : r ? 'rgba(255,215,0,0.55)' : 'rgba(0,200,255,0.55)';   // rosa: ambos; amarelo: só a referência; ciano: só o app
        ox.fillRect(Math.floor(x * W / S), Math.floor(y * H / S), Math.ceil(W / S), Math.ceil(H / S));
      }
      return { size: S, wallFraction: n / (S * S), overlay: oc.toDataURL('image/png') };
    },
    /** tremor por 'frames' quadros; compara a máscara exibida com a referência movida pela pose exata. */
    async run({ amp, frames, tracker, warm = 40 }) {
      const cam = window.__cam, S = v.live.size;
      await drain(cam);
      v.live.tracker = tracker === 'real' ? window.__realTracker : tracker === 'oracle' ? oracleTracker : noneTracker;
      v.live.reset(); v.live.tracker.reset();
      cam.frames = 0; cam.amp = amp; cam.pose = cam.poseAt(0); cam.draw();
      const shown = { inter: 0, uni: 0, leak: 0, miss: 0, wall: 0, non: 0 }, raw = { inter: 0, uni: 0, leak: 0, miss: 0, wall: 0, non: 0 };
      const lat = [], tms = [];
      let n = 0, maxShift = 0, nraw = 0;
      window.__hook = (fid, obs) => {
        lat.push(v.live.frameId - fid);
        if (fid <= warm) return;
        const pred = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) pred[i] = obs[i] > 0.5 ? 1 : 0;
        score(gtFor(cam.poseAt(fid), S), pred, S, raw); nraw++;       // observação bruta, no PRÓPRIO quadro em que foi calculada
      };
      const origOnFrame = v.live.onFrame.bind(v.live);
      v.live.onFrame = (g, w, h) => { const t0 = performance.now(); const r = origOnFrame(g, w, h); tms.push(performance.now() - t0); return r; };
      cam.paused = false;
      let last = cam.frames;
      await new Promise((resolve) => {
        const tick = () => {
          if (cam.frames !== last) {
            last = cam.frames;
            const p = cam.pose;
            maxShift = Math.max(maxShift, Math.hypot(p.dx, p.dy));
            if (cam.frames > warm) {
              const m = v.live.render(), pred = new Uint8Array(S * S);
              for (let i = 0; i < S * S; i++) pred[i] = m[i] > 127 ? 1 : 0;
              score(gtFor(p, S), pred, S, shown); n++;
            }
            if (cam.frames >= frames) { resolve(); return; }
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      window.__hook = null; v.live.onFrame = origOnFrame;
      cam.amp = 0; await drain(cam);
      tms.sort((a, b) => a - b); lat.sort((a, b) => a - b);
      const s = summary(shown), r = summary(raw);
      return {
        frames: n, iou: s.iou, leak: s.leak, miss: s.miss, rawIou: r.iou, rawLeak: r.leak, rawMiss: r.miss, rawObs: nraw,
        maxShiftPx: +maxShift.toFixed(1), trackerMsMedian: +tms[tms.length >> 1].toFixed(2), latencyFramesMedian: lat.length ? lat[lat.length >> 1] : null, integrations: lat.length,
      };
    },
    /** orientação e conteúdo da leitura em cinza da GPU contra a mesma imagem reduzida na CPU */
    async grayCheck() {
      const cam = window.__cam; cam.amp = 0; cam.paused = false; await waitFrames(cam, 3);
      const [gw, gh] = [96, 128];
      const gray = v.renderer.readGray(gw, gh);
      const c = document.createElement('canvas'); c.width = gw; c.height = gh; const cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(cam.video, 0, 0, gw, gh);
      const d = cx.getImageData(0, 0, gw, gh).data, ref = new Float32Array(gw * gh);
      for (let i = 0; i < gw * gh; i++) ref[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
      const corr = (a, b) => { let ma = 0, mb = 0; const n = a.length; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; } return sab / Math.sqrt(saa * sbb); };
      const flipped = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) flipped[y * gw + x] = ref[(gh - 1 - y) * gw + x];
      return { corr: +corr(gray, ref).toFixed(4), corrFlipped: +corr(gray, flipped).toFixed(4), w: gw, h: gh };
    },
  };
  return true;
})()`;

const f3 = (x) => (typeof x === 'number' ? +x.toFixed(3) : x);
const brief = (r) => (r ? { iou: f3(r.iou), leak: f3(r.leak), miss: f3(r.miss), rawIou: f3(r.rawIou), frames: r.frames, integ: r.integrations, lat: r.latencyFramesMedian, trkMs: r.trackerMsMedian, shiftPx: r.maxShiftPx } : null);
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const slug = (t) => String(t).normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

// Cenas: a foto do autoteste (referência = o próprio app parado) ou, com SCENES, uma lista {name, img, gt} com verdade humana.
const SCENES = process.env.SCENES
  ? JSON.parse(fs.readFileSync(process.env.SCENES, 'utf8'))
  : [{ name: 'quarto do autoteste', img: `${ROOT}/shared/selftest/room.jpg`, gt: null }];
const HUMAN = SCENES.some((s) => s.gt);

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'pt-BR' });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|GPU stall/.test(m.text())) errors.push('console.error: ' + m.text()); });
  await pg.goto(URL);
  await pg.waitForFunction(() => document.getElementById('loadMsg').hidden, null, { timeout: 90000 });
  await pg.evaluate(PAGE_LIB);
  const LATENCY = Number(process.env.LATENCY || 6);
  const FRAMES = Number(process.env.FRAMES || 150);
  const AMPS = (process.env.AMPS || '1,2').split(',').map(Number);
  const first = SCENES[0];

  console.log('\n[A] Câmera sintética e leitura em cinza');
  await step('câmera sintética entra no app', async () => {
    await pg.evaluate(`window.__shake.setup(${JSON.stringify(fs.readFileSync(first.img).toString('base64'))}, ${LATENCY})`);
    await pg.waitForFunction(() => window.__vivacril.mode === 'live' && window.__cam.frames > 3, null, { timeout: 20000 });
  });
  await step('leitura em cinza da GPU: orientação certa (correlação com a redução em CPU)', async () => {
    const r = await pg.evaluate('window.__shake.grayCheck()');
    ok(r.corr > 0.97, `correlação ${r.corr}`);
    ok(r.corr > r.corrFlipped + 0.2, `de cabeça para baixo? corr ${r.corr} vs invertida ${r.corrFlipped}`);
    return r;
  });

  const table = [];                                         // uma linha por cena e amplitude
  for (const sc of SCENES) {
    console.log(`\n[Cena] ${sc.name}${sc.gt ? '  (referência: anotação humana)' : '  (referência: o app com a câmera parada)'}`);
    let ref, still;
    await step('imagem e referência', async () => {
      await pg.evaluate(`window.__shake.setScene(${JSON.stringify(fs.readFileSync(sc.img).toString('base64'))})`);
      ref = await pg.evaluate(`window.__shake.reference(${sc.gt ? JSON.stringify(fs.readFileSync(sc.gt).toString('base64')) : 'null'})`);
      fs.writeFileSync(`${OUT}/shake-ref-${slug(sc.name)}.png`, Buffer.from(ref.overlay.split(',')[1], 'base64'));
      delete ref.overlay;
      ok(ref.wallFraction > 0.03 && ref.wallFraction < 0.75, 'fração de parede ' + ref.wallFraction);
      return ref;
    });
    await step(sc.gt ? 'câmera parada (resultado absoluto do app contra a anotação)' : 'câmera parada: a máscara fica igual à referência (IoU ≥ 0,97)', async () => {
      still = await pg.evaluate(`window.__shake.run({ amp: 0, frames: 90, tracker: 'real' })`);
      if (!sc.gt) ok(still.iou > 0.97, `IoU ${still.iou.toFixed(3)}`);
      return brief(still);
    });
    for (const amp of AMPS) {
      const R = {};
      for (const [name, key] of [['SEM rastreio (máscara fixa na tela, como antes)', 'none'], ['rastreio REAL (app v2.1)', 'real'], ['rastreio PERFEITO (oráculo: teto do pipeline)', 'oracle']]) {
        await step(`tremor ${amp}x, atraso ${LATENCY} quadros — ${name}`, async () => { R[key] = await pg.evaluate(`window.__shake.run({ amp: ${amp}, frames: ${FRAMES}, tracker: '${key}' })`); return brief(R[key]); });
      }
      table.push({ cena: sc.name, amp, still, ...R });
      if (!sc.gt && R.none && R.real && R.oracle) {
        await step(`rastreio real: IoU ${R.real.iou.toFixed(3)} vs sem ${R.none.iou.toFixed(3)} e oráculo ${R.oracle.iou.toFixed(3)}`, async () => {
          ok(R.real.frames > 60 && R.none.frames > 60, 'poucos quadros medidos');
          ok(R.real.iou > R.none.iou + 0.08, `ganho sobre "sem rastreio" ${(R.real.iou - R.none.iou).toFixed(3)}`);
          ok(R.real.iou > R.oracle.iou - 0.10, `rastreio real ${R.real.iou.toFixed(3)} fica longe do perfeito ${R.oracle.iou.toFixed(3)}`);
          ok(R.real.leak < R.none.leak + 0.005, `vazamento ${R.real.leak.toFixed(4)} vs ${R.none.leak.toFixed(4)}`);
        });
      }
    }
  }
  fs.writeFileSync(`${OUT}/shake-results.json`, JSON.stringify({ latencyFrames: LATENCY, frames: FRAMES, table }, null, 2));

  if (HUMAN || SCENES.length > 1) {
    console.log('\n[Resumo] IoU contra a referência (vazamento = % dos pixels que NÃO são parede e receberam tinta)');
    console.log('  cena'.padEnd(26) + 'tremor'.padEnd(8) + 'parado'.padEnd(9) + 'sem rastr.'.padEnd(12) + 'rastr. real'.padEnd(13) + 'oráculo'.padEnd(9) + '| vazamento: parado / sem / real');
    for (const t of table) {
      if (!t.real) continue;
      console.log(`  ${t.cena}`.padEnd(26) + `${t.amp}x`.padEnd(8) + f3(t.still.iou).toString().padEnd(9) + f3(t.none.iou).toString().padEnd(12) + f3(t.real.iou).toString().padEnd(13) + f3(t.oracle.iou).toString().padEnd(9) + `| ${(100 * t.still.leak).toFixed(1)}% / ${(100 * t.none.leak).toFixed(1)}% / ${(100 * t.real.leak).toFixed(1)}%`);
    }
    for (const amp of AMPS) {
      const rows = table.filter((t) => t.amp === amp && t.real && t.none && t.oracle);
      if (!rows.length) continue;
      const m = (f) => mean(rows.map(f));
      console.log(`  MÉDIA ${amp}x`.padEnd(26) + ''.padEnd(8) + f3(m((t) => t.still.iou)).toString().padEnd(9) + f3(m((t) => t.none.iou)).toString().padEnd(12) + f3(m((t) => t.real.iou)).toString().padEnd(13) + f3(m((t) => t.oracle.iou)).toString().padEnd(9) + `| ${(100 * m((t) => t.still.leak)).toFixed(1)}% / ${(100 * m((t) => t.none.leak)).toFixed(1)}% / ${(100 * m((t) => t.real.leak)).toFixed(1)}%`);
    }
    await step('média das cenas: o rastreio recupera boa parte do que a tremedeira tira', async () => {
      for (const amp of AMPS) {
        const rows = table.filter((t) => t.amp === amp && t.real && t.none && t.oracle);
        const m = (f) => mean(rows.map(f));
        const cost = m((t) => t.still.iou) - m((t) => t.real.iou), costNone = m((t) => t.still.iou) - m((t) => t.none.iou);
        ok(m((t) => t.real.iou) > m((t) => t.none.iou) + 0.08, `${amp}x: IoU real ${m((t) => t.real.iou).toFixed(3)} vs sem rastreio ${m((t) => t.none.iou).toFixed(3)}`);
        ok(m((t) => t.real.iou) > m((t) => t.oracle.iou) - 0.10, `${amp}x: real longe do perfeito`);
        ok(m((t) => t.real.leak) < m((t) => t.none.leak), `${amp}x: vazamento real ${(100 * m((t) => t.real.leak)).toFixed(1)}% vs sem ${(100 * m((t) => t.none.leak)).toFixed(1)}%`);
        console.log(`      ${amp}x: custo da tremedeira em IoU — sem rastreio ${costNone.toFixed(3)}, com rastreio ${cost.toFixed(3)}`);
      }
    });
  }

  console.log('\n[Erros]');
  await step('nenhum erro de JavaScript', async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(' | ')); });
  await br.close();
  console.log(`\nRESULTADO: ${pass} passaram, ${fail} falharam`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERRO FATAL', e.stack); process.exit(2); });
