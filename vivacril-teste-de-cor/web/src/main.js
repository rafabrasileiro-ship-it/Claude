// Vivacril Teste de Cor — núcleo web único (Android, iOS e PWA).
import './styles.css';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { WallRenderer } from './gl/renderer.js';
import { CompareMode, viewToFrame } from './core/geometry.js';
import { MaskPipeline, LightingEstimator } from './core/mask.js';
import { SRGB_TO_LINEAR } from './core/color.js';
import { validateWhiteCard, calibrateWhiteCard } from './core/calibration.js';
import { CameraSource, CameraError, ThumbMaker, sampleLinear } from './camera/camera.js';
import { loadPhoto } from './camera/photo.js';
import { Segmenter } from './ml/segmenter.js';
import { loadCatalog, loadPattern } from './catalog.js';
import { NaturalLightController } from './sensors/naturalLightController.js';
import { $, show, say } from './ui/dom.js';
import { PaintSelector } from './ui/selector.js';
import { GestureLayer } from './ui/gestures.js';
import { ReviewScreen } from './ui/review.js';
import { closeModal, isModalOpen } from './ui/modal.js';
import { showNaturalLightDialog, showCalibrationDialog, CALIBRATION_HINT } from './ui/dialogs.js';
import { isNative, platform } from './storage/saver.js';

const MODE_NAMES = { [CompareMode.CURTAIN]: 'Cortina', [CompareMode.PAINTED]: 'Tela cheia', [CompareMode.SIDE_BY_SIDE]: 'Lado a lado' };
const MODE_HELP = {
  [CompareMode.CURTAIN]: 'Cortina: arraste a alça. À esquerda a parede original, à direita pintada.',
  [CompareMode.PAINTED]: 'Tela cheia: segure o dedo na imagem para ver o original.',
  [CompareMode.SIDE_BY_SIDE]: 'Lado a lado: original à esquerda, pintada à direita.',
};

// ---------------- estado ----------------
let renderer, camera, segmenter, thumb, selector, gestures, review;
let masks = new MaskPipeline();
let light = new LightingEstimator();
const nl = new NaturalLightController();
let calibration = null;
let calibrating = false;
let mode = 'start';                       // start | live | review
let liveMode = CompareMode.CURTAIN;
let segBusy = false;
let segFailures = 0;
let contextLost = false;
let quality = 1;                          // fator de resolução do canvas (cai se o aparelho for lento)
let started = false;

const frozenOriginal = () => (review && review.active ? review.original : null);

// ---------------- inicialização ----------------
async function boot() {
  setupPlatform();
  try {
    renderer = new WallRenderer($('gl'));
  } catch (e) {
    fatal('Este aparelho ou navegador não oferece WebGL 2, necessário para a visualização. Atualize o sistema/navegador.');
    return;
  }
  thumb = new ThumbMaker(512);
  const base = new URL('./', document.baseURI).href;
  segmenter = new Segmenter({ wasmBase: base + 'litert/', modelUrl: base + 'models/wall_segmenter_ade20k_int8.tflite' });

  let catalog;
  try { catalog = await loadCatalog(); }
  catch (e) { fatal('Não foi possível carregar o catálogo de cores: ' + e.message); return; }

  selector = new PaintSelector({ labelEl: $('colorLabel'), swatchesEl: $('swatches'), chipsEl: $('chips'), onChange: applyPaint });
  gestures = new GestureLayer($('gestures'), $('curtain'), {
    onSplit: (x) => { renderer.splitX = x; renderer.invalidate(); },
    onTap: handleTap,
    onHold: (active) => { renderer.compareMode = active ? CompareMode.ORIGINAL : liveMode; renderer.invalidate(); },
    onBrush: (nx, ny) => review.onBrush(nx, ny),
  });
  review = new ReviewScreen({
    renderer, getMasks: () => masks, gestures, getPaint: () => selector.current(), onClose: exitReview,
  });
  selector.setCatalog(catalog);
  applyMode();
  bindUi();
  observeResize();
  bindContextEvents();
  bindLifecycle();

  // o modelo carrega em segundo plano; a tela inicial já aparece
  segmenter.init().then(() => {
    warmOfflineCache(base);
    show($('loadMsg'), false);
    if (mode !== 'start') say('Modelo de parede pronto.', 2500);
  }).catch((e) => {
    $('loadMsg').textContent = 'Não foi possível carregar o modelo de parede: ' + (e && e.message);
    say('Falha ao carregar o modelo de parede: ' + (e && e.message), 12000);
  });
  if (!CameraSource.supported()) {
    $('btnStart').disabled = true;
    showStartMessage('Este navegador não permite acessar a câmera (é preciso HTTPS ou o app instalado). Você ainda pode usar uma foto da galeria.');
  }
  registerServiceWorker();
  requestAnimationFrame(frame);
  setInterval(segTick, 60);
  setInterval(naturalLightTick, 500);

  if (new URLSearchParams(location.search).has('e2e') || import.meta.env.VITE_SELFTEST === '1') {
    window.__vivacril = { renderer, get masks() { return masks; }, segmenter, selector, nl, get mode() { return mode; }, get calibration() { return calibration; } };
  }
  if (import.meta.env.VITE_SELFTEST === '1') {
    const { runSelfTest } = await import('./selftest.js');
    runSelfTest({ renderer, segmenter, masks, light, thumb, selector, setMasks: (m) => { masks = m; } });
  }
}

function setupPlatform() {
  document.documentElement.dataset.platform = platform();
  if (!isNative()) return;
  try {
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});                 // ícones claros sobre o HUD escuro
    if (platform() === 'android') StatusBar.setBackgroundColor({ color: '#18181B' }).catch(() => {});
  } catch (_) { /* plugin ausente */ }
  CapApp.addListener('backButton', () => {
    if (isModalOpen()) closeModal();
    else if (mode === 'review') review.close();
    else CapApp.exitApp();
  });
}

/** PWA: depois de carregar o modelo, garante que ele e o WASM entrem no cache para abrir offline na próxima vez. */
async function warmOfflineCache(base) {
  if (isNative() || !('serviceWorker' in navigator) || !('caches' in window)) return;
  try {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) return;      // o service worker ainda não controla esta página
    const urls = [base + 'models/wall_segmenter_ade20k_int8.tflite', ...(await segmenter.wasmFiles()).map((f) => base + 'litert/' + f)];
    await Promise.all(urls.map((u) => fetch(u).then((r) => r.arrayBuffer())));   // passa pelo service worker, que guarda no cache
  } catch (_) { /* sem cache offline: segue online */ }
}

function registerServiceWorker() {
  if (isNative() || !('serviceWorker' in navigator)) return;
  if (!window.isSecureContext) return;                       // HTTPS, localhost ou 127.0.0.1
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

function fatal(msg) {
  showStartMessage(msg);
  $('btnStart').disabled = true; $('btnOpenPhoto').disabled = true;
  show($('loadMsg'), false);
}

function showStartMessage(msg) {
  const m = $('startMsg');
  m.textContent = msg;
  show(m, true);
}

// ---------------- UI ----------------
function bindUi() {
  $('btnStart').onclick = startCamera;
  const input = $('photoInput');
  $('btnOpenPhoto').onclick = () => input.click();
  $('btnPhoto').onclick = () => input.click();
  input.onchange = () => { const f = input.files && input.files[0]; input.value = ''; if (f) openPhotoFile(f); };
  $('shutter').onclick = takePhoto;
  $('btnMode').onclick = cycleMode;
  $('btnAllWalls').onclick = () => { masks.clearSelection(); pushMask(); show($('btnAllWalls'), false); say('Todas as paredes detectadas.'); };
  $('btnCalib').onclick = () => showCalibrationDialog({
    calibrated: !!calibration,
    onStart: () => { calibrating = true; say(CALIBRATION_HINT, 10000); },
    onClear: () => { calibration = null; $('btnCalib').textContent = 'Calibrar luz'; $('btnCalib').classList.remove('on'); reapplyPaint(); say('Calibração removida.'); },
  });
  $('btnSun').onclick = onSunButton;
}

async function startCamera() {
  if (started && camera && camera.stream) return;
  $('btnStart').disabled = true;
  show($('startMsg'), false);
  try {
    camera = camera || new CameraSource($('cam'));
    await camera.start();
  } catch (e) {
    $('btnStart').disabled = false;
    showStartMessage(e instanceof CameraError ? e.message : 'Não foi possível abrir a câmera: ' + (e && e.message));
    return;
  }
  started = true;
  renderer.frozen = false;
  mode = 'live';
  show($('start'), false);
  applyMode();
  keepAwake();
  nl.start();
  tipOnce('Para ver a cor fiel: aumente o brilho da tela para 75% ou mais e desative Luz Noturna / True Tone.');
}

function tipOnce(msg) {
  try { if (sessionStorage.getItem('vtdc-tip')) return; sessionStorage.setItem('vtdc-tip', '1'); } catch (_) { /* ok */ }
  say(msg, 7000);
}

// ---------------- tinta ----------------
function paintParams(product, color) {
  return { rgb: color.rgb, lrv: color.lrvFraction, finishType: product.shaderFinish, patternStrength: product.patternStrength, patternScale: product.patternScale, calibration };
}

async function applyPaint(product, color) {
  renderer.params = paintParams(product, color);
  renderer.invalidate();
  let pattern = null;
  try { pattern = product.texture ? await loadPattern(product.texture) : null; } catch (e) { console.warn('[textura]', e.message); }
  if (selector.product === product) { renderer.setPattern(pattern); }     // ignora respostas de uma seleção antiga
}

function reapplyPaint() {
  const c = selector.current();
  if (c) { renderer.params = paintParams(c.product, c.color); renderer.invalidate(); }
}

// ---------------- modos de comparação ----------------
function applyMode() {
  renderer.compareMode = liveMode;
  gestures.setCurtainVisible(liveMode === CompareMode.CURTAIN);
  gestures.holdToCompare = liveMode === CompareMode.PAINTED;
  $('btnMode').textContent = MODE_NAMES[liveMode];
  renderer.invalidate();
}

function cycleMode() {
  liveMode = liveMode === CompareMode.CURTAIN ? CompareMode.PAINTED : liveMode === CompareMode.PAINTED ? CompareMode.SIDE_BY_SIDE : CompareMode.CURTAIN;
  applyMode();
  say(MODE_HELP[liveMode]);
}

// ---------------- toque / calibração ----------------
function handleTap(nx, ny) {
  const [fx, fy] = viewToFrame(nx, ny, renderer.viewCrop(), renderer.compareMode);
  if (calibrating) { finishCalibration(fx, fy); return; }
  if (masks.selectAt(fx, fy)) {
    pushMask();
    show($('btnAllWalls'), mode === 'live');
    say('Parede selecionada. Só ela será pintada.');
  } else say('Nenhuma parede detectada nesse ponto.');
}

function pushMask() { renderer.setMask(masks.toBytes(masks.finalMask()), masks.size); }

function finishCalibration(fx, fy) {
  calibrating = false;
  if (mode !== 'live' || !camera || !camera.ready) { say('A calibração usa a câmera ao vivo.'); return; }
  const s = sampleLinear(camera.video, camera.width, camera.height, fx, fy, 10, SRGB_TO_LINEAR);
  const err = s ? validateWhiteCard(s[0], s[1], s[2]) : 'Sem imagem da câmera ainda.';
  const cal = err === null ? calibrateWhiteCard(s[0], s[1], s[2]) : null;
  if (!cal) { say(err || 'Calibração falhou.'); return; }
  calibration = cal;
  $('btnCalib').textContent = 'Luz calibrada ✓';
  $('btnCalib').classList.add('on');
  reapplyPaint();
  say('Luz calibrada com a folha branca.');
}

// ---------------- luz natural (data/hora + localização + sensores) ----------------
async function onSunButton() {
  // iOS exige pedir a permissão de movimento DENTRO do gesto do usuário (primeira chamada, sem await antes).
  const permission = nl.orientation.requestPermission();
  nl.enableLocation();                                   // só agora a localização é pedida (e continua ligada)
  nl.start();
  const st = await permission;
  if (st === 'denied') say('Permissão de movimento/orientação negada: sem ela não há rumo da câmera. Libere nas configurações.', 8000);
  showNaturalLightDialog(nl, updateNaturalLight);
}

function updateNaturalLight() {
  const snap = nl.snapshot();
  renderer.daylight = nl.apply && snap.daylight ? snap.daylight : null;
  const info = $('sunInfo');
  info.textContent = nl.hudLine(snap);
  show(info, nl.apply && mode === 'live');
  $('btnSun').classList.toggle('on', nl.apply);
  renderer.invalidate();
}

function naturalLightTick() { if (nl.apply && mode === 'live') updateNaturalLight(); }

// ---------------- laço de desenho e de segmentação ----------------
const perf = { last: 0, acc: [], level: 0, coolUntil: 0 };

function frame(ts) {
  requestAnimationFrame(frame);
  if (mode === 'live') perfTick(ts); else perf.last = 0;
  if (contextLost) return;
  if (mode === 'live' && camera && camera.ready && camera.consumeNewFrame()) {
    renderer.uploadFrame(camera.video, camera.width, camera.height);
  }
  renderer.render();
}

/** Se o aparelho for lento (rAF abaixo de ~25 fps), reduz o custo: sem refino de borda e depois menos pixels. */
function perfTick(ts) {
  if (perf.last) {
    perf.acc.push(ts - perf.last);
    if (perf.acc.length >= 90) {
      const avg = perf.acc.reduce((a, b) => a + b, 0) / perf.acc.length;
      perf.acc.length = 0;
      if (avg > 40 && perf.level < 3 && ts > perf.coolUntil) {
        perf.level++;
        if (perf.level === 1) renderer.refine = false;
        else { quality *= 0.75; resizeCanvas(); }
        perf.coolUntil = ts + 4000;
        console.warn('[desempenho] reduzindo qualidade, nível', perf.level, 'média', avg.toFixed(1), 'ms');
      }
    }
  }
  perf.last = ts;
}

async function segTick() {
  if (mode !== 'live' || segBusy || !segmenter || !segmenter.ready || !camera || !camera.ready || contextLost) return;
  segBusy = true;
  try {
    const rgba = thumb.capture(camera.video);
    const keep = rgba.slice();                       // o buffer original segue para o Worker
    const wall = await segmenter.segment(rgba);
    if (mode !== 'live') return;                     // saiu do modo ao vivo durante a inferência
    const mask = masks.update(wall, nl.orientation.motionRadPerSec);
    light.update(keep, mask);
    renderer.wallMean = light.wallMeanLuma;
    renderer.setMask(masks.toBytes(mask), masks.size);
    segFailures = 0;
  } catch (e) {
    console.warn('[segmentação]', e && e.message);
    if (++segFailures === 5) say('A segmentação da parede está falhando. Reinicie o app.', 10000);
  } finally {
    segBusy = false;
  }
}

// ---------------- foto e revisão ----------------
function takePhoto() {
  if (mode !== 'live' || !renderer.hasFrame) { say('Aguarde a câmera iniciar e tente de novo.'); return; }
  const cap = renderer.captureDual();                // congela o quadro e gera original + pintada do MESMO quadro
  if (!cap) { say('Aguarde a câmera iniciar e tente de novo.'); return; }
  if (camera) camera.pause();
  mode = 'review';
  review.enter(cap.original, cap.painted, { autoSave: true });
}

async function openPhotoFile(file) {
  if (!segmenter) return;
  say('Processando a foto…', 20000);
  try {
    await segmenter.whenReady();
    const { canvas, width, height } = await loadPhoto(file);
    if (camera && camera.stream) camera.pause();
    masks = new MaskPipeline();
    light = new LightingEstimator();
    renderer.frozen = false;
    renderer.uploadFrame(canvas, width, height);
    const rgba = thumb.capture(canvas);
    const keep = rgba.slice();
    const wall = await segmenter.segment(rgba);
    const mask = masks.update(wall);
    light.update(keep, mask);
    renderer.wallMean = light.wallMeanLuma;
    renderer.setMask(masks.toBytes(mask), masks.size);
    renderer.render(true);
    const cap = renderer.captureDual();
    show($('start'), false);
    mode = 'review';
    review.enter(cap.original, cap.painted, { autoSave: false });
    say('Foto pronta: troque a cor, use a cortina ou o pincel.', 5000);
  } catch (e) {
    say('Não foi possível abrir a foto: ' + ((e && e.message) || e), 8000);
    if (camera && camera.stream && mode === 'live') camera.resume();
  }
}

function exitReview() {
  renderer.frozen = false;
  masks.clearEdits();
  if (camera && camera.stream) {
    mode = 'live';
    camera.resume();
    applyMode();
    show($('btnAllWalls'), masks.hasSelection);
  } else {
    mode = 'start';
    renderer.hasFrame = false;
    show($('start'), true);
    renderer.invalidate();
  }
}

// ---------------- canvas, contexto GL e ciclo de vida ----------------
function resizeCanvas() {
  const r = $('gl').getBoundingClientRect();
  let scale = Math.min(window.devicePixelRatio || 1, 2) * quality;
  let w = r.width * scale, h = r.height * scale;
  const maxPx = 1_600_000;                          // limita o custo do shader em telas muito grandes
  if (w * h > maxPx) { const k = Math.sqrt(maxPx / (w * h)); w *= k; h *= k; }
  renderer.resize(w, h);
}

/** Mede as barras para a cortina não atravessar o HUD. */
function layoutHud() {
  const app = $('app');
  app.style.setProperty('--top-h', Math.round($('topBars').getBoundingClientRect().bottom) + 'px');
  app.style.setProperty('--bottom-h', $('bottom').offsetHeight + 'px');
}

function observeResize() {
  resizeCanvas();
  layoutHud();
  new ResizeObserver(resizeCanvas).observe($('gl'));
  const ro = new ResizeObserver(layoutHud);
  ro.observe($('topBars')); ro.observe($('bottom'));
  for (const id of ['liveBar', 'reviewBar', 'sunInfo']) ro.observe($(id));
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 200));
}

function bindContextEvents() {
  const gl = $('gl');
  gl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; });
  gl.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    renderer.restore(frozenOriginal());
    reapplyPaint();
  });
}

let wakeLock = null;
async function keepAwake() {
  try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } }
  catch (_) { /* sem Wake Lock: a tela pode apagar */ }
}

function bindLifecycle() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { nl.stop(); perf.last = 0; return; }
    if (started) { nl.start(); keepAwake(); }
    if (mode === 'live' && camera) {
      if (!camera.stream) { camera.start().catch(() => { mode = 'start'; show($('start'), true); showStartMessage('A câmera foi interrompida. Toque em Começar.'); $('btnStart').disabled = false; }); }
      else camera.resume();
    }
  });
}

boot();
