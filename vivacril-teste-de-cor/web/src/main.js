// Vivacril Teste de Cor — núcleo web único (Android, iOS e PWA).
import './styles.css';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { WallRenderer } from './gl/renderer.js';
import { CompareMode, viewToFrame } from './core/geometry.js';
import { nudgeSplit, KEY_STEP, KEY_STEP_BIG } from './core/divider.js';
import { MaskPipeline, SurfaceLighting } from './core/mask.js';
import { VIEWS } from './core/still.js';
import { SurfacePaints, ORDER } from './core/paints.js';
import { suggestCompare } from './core/compare.js';
import { zoomBy, NO_ZOOM } from './core/zoom.js';
import { identity } from './core/transform.js';
import { LiveSegmentation, MASK_SIZE } from './core/live.js';
import { trackerSize } from './core/motion.js';
import { SURFACE_LABEL, CLASS_NAME_PT, HAZARD_CLASSES } from './core/surfaces.js';
import { downsampleRGBA, objectAt, discRegion } from './core/regions.js';
import { SRGB_TO_LINEAR } from './core/color.js';
import { validateWhiteCard, calibrateWhiteCard } from './core/calibration.js';
import { buildPalette, entryKey, lineFor } from './core/palette.js';
import { patchRadius, samplePatchLinear, linearToHex, nearestColors } from './core/dropper.js';
import { Prefs, safeStorage, refOf, resolveRefs } from './core/prefs.js';
import { TipEngine, localTipStore, coverageOf, frameStats } from './core/tips.js';
import { CameraSource, CameraError, ThumbMaker, sampleLinear } from './camera/camera.js';
import { loadPhoto } from './camera/photo.js';
import { Segmenter } from './ml/segmenter.js';
import { loadCatalog, loadPattern } from './catalog.js';
import { NaturalLightController } from './sensors/naturalLightController.js';
import { $, h, show, say, bannerVisible } from './ui/dom.js';
import { PaintSelector } from './ui/selector.js';
import { showColorSheet, showMatchSheet } from './ui/colorSheet.js';
import { GestureLayer } from './ui/gestures.js';
import { ReviewScreen } from './ui/review.js';
import { CompareScreen, compareMontage } from './ui/compare.js';
import { showPhotosSheet, testTile } from './ui/photos.js';
import { ProjectStore, pack, unpack } from './storage/projects.js';
import { imageDataToCanvas, encodeJpeg } from './storage/image.js';
import { stamp } from './config.js';
import { closeModal, isModalOpen } from './ui/modal.js';
import { showNaturalLightDialog, showCalibrationDialog, showSurfacesDialog, CALIBRATION_HINT } from './ui/dialogs.js';
import { isNative, platform, openExternal, saveToGallery, shareImage } from './storage/saver.js';

const MODEL_FILE = 'models/wall_segmenter_ade20k_logits_int8.tflite';
const MODE_NAMES = { [CompareMode.CURTAIN]: 'Dividida', [CompareMode.PAINTED]: 'Só pintada', [CompareMode.SIDE_BY_SIDE]: 'Lado a lado' };
const MODE_HELP = {
  [CompareMode.CURTAIN]: 'Dividida: arraste a divisória para os lados. À esquerda a parede original, à direita pintada.',
  [CompareMode.PAINTED]: 'Só pintada: segure o dedo na imagem para ver o original.',
  [CompareMode.SIDE_BY_SIDE]: 'Lado a lado: original à esquerda, pintada à direita.',
};
const FULLSCREEN_HELP = {
  [CompareMode.CURTAIN]: 'Tela cheia: arraste a divisória para os lados. Toque em Sair para voltar.',
  [CompareMode.PAINTED]: 'Tela cheia: segure o dedo na imagem para ver o original. Toque em Sair para voltar.',
  [CompareMode.SIDE_BY_SIDE]: 'Tela cheia. Toque em Sair para voltar.',
};

// ---------------- estado ----------------
let renderer, camera, segmenter, thumb, selector, gestures, review;
const live = new LiveSegmentation({ size: MASK_SIZE });     // rastreador + observação por superfície + máscara com fusão no tempo
let light = new SurfaceLighting();
let surfaces = { wall: true, floor: false, ceiling: false };   // o que o usuário quer pintar
const paints = new SurfacePaints(surfaces);   // que tinta vai em cada superfície
let still = null;                         // máscara em alta definição da foto em revisão (null: vale a do vídeo)
let stillJob = 0;                         // cada foto aberta invalida a leitura da anterior
let stillKeep = null;                     // miniatura da foto em revisão (para medir a luz)
let maskDirty = false;                    // o pincel mudou a máscara: vai para a GPU no próximo quadro
let compare;                              // tela de comparação
const store = new ProjectStore();         // "Meus testes"
let project = null;                       // teste aberto: {id, date, photo}
let saveTimer = null;
let excludeMode = false;                  // toque/arrasto exclui objetos da pintura
let trackLongest = 128;                   // lado maior da imagem do rastreador (cai se o aparelho for lento)
let grayBuf = null;
let lastDispatch = 0;
let lastStroke = null;
const nl = new NaturalLightController();
let calibration = null;
let calibrating = false;
let pickMode = false;                     // conta-gotas armado: o próximo toque na imagem lê a cor
let prefs, palette;                       // favoritas/recentes guardadas no aparelho; cores únicas do catálogo
const tips = new TipEngine({ store: localTipStore(safeStorage()) });   // dicas automáticas na hora certa
let tipOverride = null;                   // só nos testes: sinais forçados para as dicas
let segCoverage = null;                   // fração do quadro que é pintável (suavizada); null até o modelo rodar
let frameInfo = null;                     // {luma, clipped} do quadro (suavizado); null até o modelo rodar
const used = { picks: 0, all: false, dropper: false };   // o que a pessoa já fez nesta sessão (para as dicas de descoberta)
let mode = 'start';                       // start | live | review
let liveMode = CompareMode.CURTAIN;       // o app sempre abre em tela dividida (divisória no meio)
let liveSplit = 0.5;                      // posição da divisória na câmera: volta a ela depois da revisão
let fullscreen = false;                   // tela cheia: barras escondidas, só a imagem
let browserFullscreen = false;            // a tela cheia do navegador (Fullscreen API) foi pedida por nós
let segFailures = 0;
let contextLost = false;
let quality = 1;                          // fator de resolução do canvas (cai se o aparelho for lento)
let started = false;

/** A máscara que está valendo: a da foto em alta definição ou a do vídeo. */
const masks = () => still || live.pipe;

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
  segmenter = new Segmenter({ wasmBase: base + 'litert/', modelUrl: base + MODEL_FILE });

  let catalog;
  try { catalog = await loadCatalog(); }
  catch (e) { fatal('Não foi possível carregar o catálogo de cores: ' + e.message); return; }

  prefs = new Prefs(safeStorage());
  palette = buildPalette(catalog);
  selector = new PaintSelector({
    nameEl: $('colorName'), metaEl: $('colorMeta'), swatchesEl: $('swatches'), chipsEl: $('chips'), favBtn: $('btnFav'), prefs,
    onChange: applyPaint, onUserPick: () => { used.picks++; },
  });
  gestures = new GestureLayer($('gestures'), $('curtain'), {
    onSplit: (x) => { renderer.splitX = x; renderer.invalidate(); },
    onTap: handleTap,
    onZoom: (f, nx, ny, dx, dy) => setZoom(zoomBy(renderer.zoom, f, nx, ny, dx, dy)),
    onHold: (active) => { renderer.compareMode = active ? CompareMode.ORIGINAL : liveMode; renderer.invalidate(); },
    onBrush: (nx, ny) => review.onBrush(nx, ny),
    onStroke: excludeStroke,
  });
  review = new ReviewScreen({
    renderer, getMasks: masks, gestures, getPaint: () => selector.current(), getPaints: () => paints.entries(), getSurfaces: () => surfaces,
    onMaskChange: () => { maskDirty = true; scheduleSave(); }, onClose: exitReview,
  });
  compare = new CompareScreen({
    render: renderCompare, lineOf: (e) => lineFor(e, selector.product).product.shortName,
    pickColor: (onPick) => openAllColors(onPick),
    onUse: (entry) => { selector.selectEntry(entry); say(`${entry.name} aplicada.`, 2500); },
    onSave: (cells) => exportCompare(cells, false), onShare: (cells) => exportCompare(cells, true),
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
  startHero();
  refreshStartTests();
  requestAnimationFrame(frame);
  setInterval(naturalLightTick, 500);
  setInterval(tipsTick, 500);

  if (new URLSearchParams(location.search).has('e2e') || import.meta.env.VITE_SELFTEST === '1') {
    window.__vivacril = {
      renderer, live, segmenter, selector, nl, prefs, palette, tips, used, paints, compare, store, get still() { return still; }, get project() { return project; }, get masks() { return masks(); }, get mode() { return mode; }, get calibration() { return calibration; },
      get pickMode() { return pickMode; }, set tipSignals(s) { tipOverride = s; },
      get surfaces() { return surfaces; }, get excludeMode() { return excludeMode; }, get fullscreen() { return fullscreen; }, get liveMode() { return liveMode; },
      /** Troca a câmera por uma fonte sintética (canvas) com a mesma interface: testes com "mão tremendo". */
      useSyntheticCamera(source) { camera = source; started = true; },
      startLive() { renderer.frozen = false; mode = 'live'; show($('start'), false); applyMode(); },
      get light() { return light; },
    };
  }
  if (import.meta.env.VITE_SELFTEST === '1') {
    const { runSelfTest } = await import('./selftest.js');
    runSelfTest({ renderer, segmenter, live, thumb });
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
    else if (pickMode) setPickMode(false);
    else if (compare.open) compare.close();
    else if (fullscreen) setFullscreen(false);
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
    const urls = [base + MODEL_FILE, ...(await segmenter.wasmFiles()).map((f) => base + 'litert/' + f)];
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
  $('btnPhoto').onclick = openPhotos;
  $('btnCompare').onclick = openCompare;
  $('btnZoomOut').onclick = () => setZoom(NO_ZOOM);
  $('btnOneWall').onclick = clearWall;
  $('btnSurfReview').onclick = () => showSurfacesDialog(surfaces, onSurfaces);
  input.onchange = () => { const f = input.files && input.files[0]; input.value = ''; if (f) openPhotoFile(f); };
  $('shutter').onclick = takePhoto;
  $('btnMode').onclick = cycleMode;
  $('btnFull').onclick = () => setFullscreen(true);
  $('btnFullReview').onclick = () => setFullscreen(true);
  $('btnExitFull').onclick = () => setFullscreen(false);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('fullscreenchange', () => {      // o usuário saiu da tela cheia do navegador (Esc, gesto do sistema)
    if (!document.fullscreenElement && browserFullscreen) { browserFullscreen = false; setFullscreen(false); }
  });
  $('btnAllWalls').onclick = clearWall;
  $('btnSurf').onclick = () => showSurfacesDialog(surfaces, onSurfaces);
  $('btnFav').onclick = () => say(selector.toggleFavorite() ? 'Cor guardada nas favoritas.' : 'Cor tirada das favoritas.', 2500);
  $('btnAll').onclick = () => openAllColors();
  $('btnPick').onclick = () => setPickMode(!pickMode);
  $('btnExclude').onclick = () => setExcludeMode(!excludeMode);
  $('btnClearExcl').onclick = () => { live.pipe.clearExclusions(); pushMask(); updateExcludeUi(); say('Exclusões removidas: a tinta volta a cobrir tudo o que o app reconhece como parede.'); };
  refreshSurfLabel();
  $('btnCalib').onclick = () => showCalibrationDialog({
    calibrated: !!calibration,
    onStart: () => { setPickMode(false); calibrating = true; say(CALIBRATION_HINT, 10000); },
    onClear: () => { calibration = null; refreshCalibLabel(); reapplyPaint(); say('Calibração removida.'); },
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
  live.reset();
  live.setEnabled(surfaces);
  mode = 'live';
  show($('start'), false);
  applyMode();
  keepAwake();
  nl.start();
  segCoverage = null; frameInfo = null;
  tipOnce('Para ver a cor fiel: aumente o brilho da tela para 75% ou mais e desative Luz Noturna / True Tone.');
  tips.noteShown(performance.now());
}

function tipOnce(msg, key = 'vtdc-tip') {
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (_) { /* ok */ }
  say(msg, 7000);
}

// ---------------- tinta ----------------
function paintParams(product, color) {
  return { rgb: color.rgb, lrv: color.lrvFraction, finishType: product.shaderFinish, patternStrength: product.patternStrength, patternScale: product.patternScale, calibration };
}

async function patternOf(product) {
  try { return product.texture ? await loadPattern(product.texture) : null; } catch (e) { console.warn('[textura]', e.message); return null; }
}

/** A pessoa escolheu uma cor: vale para a superfície ativa. */
function applyPaint(product, color) {
  paints.pick(product, color);
  reapplyPaint();
  scheduleSave();
}

/** Leva as tintas de todas as superfícies para a GPU. */
function reapplyPaint() {
  if (!paints.current) return;
  renderer.activeLayer = paints.activeIndex;
  renderer.single = ORDER.indexOf(paints.list[0]);
  paints.layers().forEach(async ({ product, color }, k) => {
    renderer.setLayer(k, paintParams(product, color));
    const pattern = await patternOf(product);
    if (paints.layers()[k].product === product) renderer.setPattern(k, pattern);     // ignora respostas de uma escolha antiga
  });
  renderSurfTabs();
}

/** Abas "Parede | Teto | Piso": em qual delas entra a próxima cor. Só aparecem com mais de uma superfície marcada. */
function renderSurfTabs() {
  const el = $('surfTabs');
  show(el, paints.multi);
  if (!paints.multi) { el.replaceChildren(); return; }
  el.replaceChildren(...paints.entries().map((e) => h('button', {
    type: 'button', role: 'tab', 'data-surf': e.surface, 'aria-selected': String(e.surface === paints.active), class: e.surface === paints.active ? 'on' : '',
    onclick: () => { paints.activate(e.surface); showActivePaint(); },
  }, h('i', { style: `background:${e.color.hex}` }), SURFACE_LABEL[e.surface])));
}

/** O seletor passa a mostrar a tinta da superfície ativa. */
function showActivePaint() {
  const c = paints.current;
  if (c && (selector.product !== c.product || selector.color !== c.color)) selector.display(c.product, c.color);
  reapplyPaint();
}

/** Cor média de cada superfície original: referência da sombra e da luz. */
function pushLight(multi) { ORDER.forEach((_, k) => renderer.setMean(k, light.mean(k, multi))); }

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

/** Teclado (computador): Esc sai da tela cheia; ← → empurram a divisória (Shift = passo grande). */
function onKeyDown(e) {
  if (isModalOpen() || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape' && fullscreen) { setFullscreen(false); return; }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && gestures.curtainVisible && (mode === 'live' || mode === 'review')) {
    e.preventDefault();
    const s = nudgeSplit(gestures.splitX, e.key === 'ArrowRight' ? 1 : -1, e.shiftKey ? KEY_STEP_BIG : KEY_STEP);
    gestures.splitX = s; renderer.splitX = s; renderer.invalidate();
  }
}

// ---------------- tela cheia ----------------
/**
 * Tela cheia: esconde as barras e deixa só a imagem (mais o obturador e o botão Sair). A divisória continua: dá para empurrá-la
 * até as bordas (tudo pintado / tudo original). No app (Android/iOS) esconde também a barra de status do sistema; no navegador
 * pede a tela cheia do próprio navegador. Só vale na câmera ao vivo e na revisão.
 */
function setFullscreen(on) {
  on = !!on && (mode === 'live' || mode === 'review');
  if (on === fullscreen) return;
  fullscreen = on;
  $('app').classList.toggle('fs', on);
  show($('btnExitFull'), on);
  if (on && mode === 'review') review.leaveBrush();          // sem as barras não há como mudar o pincel: sai do pincel
  systemFullscreen(on);
  renderer.invalidate();
  if (on) tipOnce(FULLSCREEN_HELP[mode === 'review' ? CompareMode.CURTAIN : liveMode], 'vtdc-tip-fs');
}

function systemFullscreen(on) {
  if (isNative()) {
    try { (on ? StatusBar.hide() : StatusBar.show()).catch(() => {}); } catch (_) { /* plugin ausente */ }
    return;
  }
  const el = document.documentElement;
  try {
    if (on) {
      if (el.requestFullscreen && !document.fullscreenElement) {
        browserFullscreen = true;
        const p = el.requestFullscreen({ navigationUI: 'hide' });
        if (p && p.catch) p.catch(() => { browserFullscreen = false; });      // recusado: segue só com a tela cheia do app
      }
    } else {
      browserFullscreen = false;
      if (document.fullscreenElement && document.exitFullscreen) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); }
    }
  } catch (_) { /* sem API de tela cheia (iPhone no Safari): fica só a tela cheia do app */ }
}

// ---------------- toque / calibração ----------------
function handleTap(nx, ny) {
  const [fx, fy] = viewToFrame(nx, ny, renderer.viewCrop(), renderer.compareMode);
  if (pickMode) { pickAt(fx, fy); return; }
  if (calibrating) { finishCalibration(fx, fy); return; }
  if (excludeMode && mode === 'live') { excludeAt(fx, fy); return; }
  if (still ? still.selectAt(fx, fy) : live.select(fx, fy)) {
    pushMask();
    scheduleSave();
    show($('btnAllWalls'), mode === 'live'); show($('btnOneWall'), mode === 'review');
    say('Parede selecionada. Só ela será pintada.');
  } else say('Nenhuma superfície detectada nesse ponto.');
}

/** Envia a máscara atual para a GPU: ao vivo (vista do quadro atual, com a margem de segurança) ou parada (revisão/foto). */
function pushMask() {
  maskDirty = false;
  if (mode === 'live') { renderer.setMask(live.render(), live.size); renderer.setShares(live.renderShares(), live.size); return; }
  const m = masks(), I = identity();
  renderer.setMask(m.render(I), m.size);
  renderer.setShares(m.renderShares(I), m.size);
}

function clearWall() {
  masks().clearSelection();
  pushMask();
  scheduleSave();
  show($('btnAllWalls'), false); show($('btnOneWall'), false);
  say('Todas as paredes detectadas.');
}

// ---------------- superfícies e exclusão de objetos ----------------
function surfaceText(s) {
  const names = ['wall', 'ceiling', 'floor'].filter((k) => s[k]).map((k) => SURFACE_LABEL[k]);
  return names.join(' + ');
}

function refreshSurfLabel() { $('btnSurf').textContent = 'Pintar: ' + surfaceText(surfaces); }

function onSurfaces(next) {
  surfaces = next;
  paints.setEnabled(surfaces);
  if (mode !== 'review') live.setEnabled(surfaces);     // na revisão a máscara do vídeo fica como estava até voltar à câmera
  else live.enabled = { ...surfaces };
  segCoverage = null;                                  // a cobertura medida era das superfícies antigas
  refreshSurfLabel();
  show($('btnAllWalls'), false); show($('btnOneWall'), false);
  showActivePaint();
  if (mode === 'review') recomposeStill(); else pushMask();
}

function setExcludeMode(on) {
  if (on) setPickMode(false);
  excludeMode = on;
  gestures.strokeActive = on;
  lastStroke = null;
  $('btnExclude').classList.toggle('on', on);
  $('btnExclude').textContent = on ? 'Excluir objeto ✓' : 'Excluir objeto';
  if (on) say('Toque no objeto que não deve receber tinta (móvel, espelho, quadro…) ou arraste o dedo sobre ele. Toque em "Excluir objeto" de novo para sair.', 9000);
}

function updateExcludeUi() { show($('btnClearExcl'), mode === 'live' && live.pipe.hasExclusions); }

/** Toque: exclui o objeto sob o dedo (região de cor parecida; disco se não der para separar). */
function excludeAt(fx, fy) {
  if (!camera || !camera.ready || !live.pipe.hasState) { say('Aguarde a primeira detecção da parede.'); return; }
  const n = live.size;
  const rgba = downsampleRGBA(thumb.capture(camera.video), thumb.size, n);
  const cls = live.classAt(fx, fy);
  const o = objectAt(rgba, n, fx, fy);
  live.exclude(o.region);
  pushMask(); updateExcludeUi();
  const what = HAZARD_CLASSES.includes(cls) ? CLASS_NAME_PT[cls] : 'objeto';
  say(o.kind === 'cor'
    ? `${what[0].toUpperCase()}${what.slice(1)} excluído: não recebe tinta.`
    : 'Excluí uma área ao redor do toque. Arraste o dedo sobre o objeto para cobrir o resto.', 5000);
}

/** Arrastar: pincel de exclusão (discos entre os pontos do gesto). */
function excludeStroke(nx, ny, first) {
  if (mode !== 'live' || !live.pipe.hasState) return;
  const [fx, fy] = viewToFrame(nx, ny, renderer.viewCrop(), renderer.compareMode);
  const n = live.size, r = 0.035 * n;
  const region = new Uint8Array(n * n);
  const prev = first ? null : lastStroke;
  const steps = prev ? Math.max(1, Math.ceil(Math.hypot((fx - prev[0]) * n, (fy - prev[1]) * n) / (r * 0.8))) : 1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, x = prev ? prev[0] + (fx - prev[0]) * t : fx, y = prev ? prev[1] + (fy - prev[1]) * t : fy;
    discRegion(n, x * n, y * n, r, region);
  }
  lastStroke = [fx, fy];
  live.exclude(region);
  pushMask(); updateExcludeUi();
}

function refreshCalibLabel() {
  $('btnCalib').textContent = calibration ? 'Luz calibrada ✓' : 'Calibrar luz';
  $('btnCalib').classList.toggle('on', !!calibration);
}

function finishCalibration(fx, fy) {
  calibrating = false;
  if (mode !== 'live' || !camera || !camera.ready) { say('A calibração usa a câmera ao vivo.'); return; }
  const s = sampleLinear(camera.video, camera.width, camera.height, fx, fy, 10, SRGB_TO_LINEAR);
  const err = s ? validateWhiteCard(s[0], s[1], s[2]) : 'Sem imagem da câmera ainda.';
  const cal = err === null ? calibrateWhiteCard(s[0], s[1], s[2]) : null;
  if (!cal) { say(err || 'Calibração falhou.'); return; }
  calibration = cal;
  refreshCalibLabel();
  reapplyPaint();
  say('Luz calibrada com a folha branca.');
}

// ---------------- escolher a cor: todas as cores e conta-gotas ----------------
/** @param onPick o que fazer com a cor (padrão: pintar a superfície ativa) */
function openAllColors(onPick) {
  const cur = selector.current();
  if (!cur) return;
  setPickMode(false);
  used.all = true;
  showColorSheet({
    palette, current: cur,
    isFavorite: (e) => e.lines.some((l) => prefs.isFavorite(refOf(l.product, l.color))),
    onPick: typeof onPick === 'function' ? onPick : (entry) => selector.selectEntry(entry),
    onOpenProduct: (p) => openExternal(p.url),
  });
}

/** Conta-gotas: arma (ou desarma) a leitura de cor; o PRÓXIMO toque na imagem escolhe o ponto. Um modo de toque por vez. */
function setPickMode(on) {
  on = !!on && (mode === 'live' || mode === 'review');
  if (on === pickMode) return;
  pickMode = on;
  $('btnPick').classList.toggle('on', on);
  $('btnPick').setAttribute('aria-pressed', String(on));
  $('gestures').classList.toggle('pick', on);
  if (!on) return;
  calibrating = false;
  if (excludeMode) setExcludeMode(false);
  if (mode === 'review') review.leaveBrush();
  say('Conta-gotas: toque no ponto da imagem cuja cor você quer identificar (parede, almofada, quadro…). Toque no conta-gotas de novo para cancelar.', 8000);
}

/** Lê a cor do ponto tocado NA IMAGEM ORIGINAL (câmera ou foto, nunca a pintada) e mostra as cores Vivacril mais parecidas. */
function pickAt(fx, fy) {
  setPickMode(false);
  const img = frozenOriginal();
  let lin = null;
  if (mode === 'review' && img) lin = samplePatchLinear(img, fx, fy, patchRadius(img.width, img.height));
  else if (mode === 'live' && camera && camera.ready) lin = sampleLinear(camera.video, camera.width, camera.height, fx, fy, patchRadius(camera.width, camera.height), SRGB_TO_LINEAR);
  if (!lin) { say('Não consegui ler a cor desse ponto. Tente de novo.'); return; }
  const gains = calibration ? calibration.whiteCorrection : null;       // com a luz calibrada, desconta a cor da luz do cômodo
  const g = gains || [1, 1, 1];
  used.dropper = true;
  showMatchSheet({
    hex: linearToHex(lin[0] * g[0], lin[1] * g[1], lin[2] * g[2]),
    matches: nearestColors(palette, lin, { n: 3, gains }),
    calibrated: !!calibration,
    onPick: (entry) => { selector.selectEntry(entry); say(`${entry.name} aplicada.`, 2500); },
  });
}

// ---------------- dicas na hora certa ----------------
function tipsTick() {
  if (!prefs) return;
  const signals = {
    active: mode === 'live' && !document.hidden && !isModalOpen() && !calibrating && !pickMode,
    busy: bannerVisible(),
    wallLuma: light.wallMeanLuma, lumaOk: light.primed, frame: frameInfo, shake: live.shake, coverage: segCoverage,
    surfaces, picks: used.picks, usedFavorites: prefs.favorites.length > 0, usedAll: used.all, usedPick: used.dropper,
  };
  const tip = tips.update(performance.now(), tipOverride ? { ...signals, ...tipOverride } : signals);
  if (tip) say(tip.text, tip.ms);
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
    liveStep(ts);
  }
  if (maskDirty) pushMask();
  renderer.render();
}

/**
 * A cada quadro novo da câmera: mede o movimento (rastreador), leva a máscara ao quadro que está na tela e, se o modelo está
 * livre, manda o quadro atual para segmentar (inferências encadeadas: começa uma nova assim que a anterior termina).
 */
function liveStep(ts) {
  try {
    const [gw, gh] = trackerSize(camera.width, camera.height, trackLongest);
    grayBuf = renderer.readGray(gw, gh, grayBuf);
    if (grayBuf) live.onFrame(grayBuf, gw, gh);
  } catch (e) {
    console.warn('[rastreador]', e && e.message);
  }
  live.extMotion = Math.min(1, (nl.orientation.motionRadPerSec || 0) / 1.2);
  if (!live.busy && ts - lastDispatch >= MIN_INFERENCE_GAP_MS) { lastDispatch = ts; dispatchInference(); }
  renderer.patternM = live.sceneMatrix();
  pushMask();
  updateExcludeUi();
}

const MIN_INFERENCE_GAP_MS = 45;         // teto de ~20 inferências/s (aparelhos rápidos não gastam bateria à toa)

/** Se o aparelho for lento (rAF abaixo de ~25 fps), reduz o custo: sem refino de borda, rastreio menor e depois menos pixels. */
function perfTick(ts) {
  if (perf.last) {
    perf.acc.push(ts - perf.last);
    if (perf.acc.length >= 90) {
      const avg = perf.acc.reduce((a, b) => a + b, 0) / perf.acc.length;
      perf.acc.length = 0;
      if (avg > 40 && perf.level < 3 && ts > perf.coolUntil) {
        perf.level++;
        if (perf.level === 1) renderer.refine = false;
        else { quality *= 0.75; trackLongest = perf.level === 2 ? 96 : 64; resizeCanvas(); }
        perf.coolUntil = ts + 4000;
        console.warn('[desempenho] reduzindo qualidade, nível', perf.level, 'média', avg.toFixed(1), 'ms');
      }
    }
  }
  perf.last = ts;
}

async function dispatchInference() {
  if (mode !== 'live' || !segmenter || !segmenter.ready || !camera || !camera.ready || contextLost) return;
  const fid = live.begin();
  try {
    const rgba = thumb.capture(camera.video);
    const keep = rgba.slice();                       // o buffer original segue para o Worker
    const probs = await segmenter.segment(rgba);
    if (mode !== 'live') { live.abort(); return; }   // saiu do modo ao vivo durante a inferência
    const obs = live.onProbs(fid, probs);
    light.update(keep, obs, live.size, live.observer.shares(live.probs, live.enabled));
    pushLight(paints.multi);
    pushMask();
    noteSignals(obs, keep);
    segFailures = 0;
  } catch (e) {
    live.abort();
    console.warn('[segmentação]', e && e.message);
    if (++segFailures === 5) say('A segmentação da parede está falhando. Reinicie o app.', 10000);
  }
}

/** Sinais das dicas, suavizados: quanto do quadro é pintável e o brilho/estouro do quadro. Custo: ~2 mil amostras por inferência. */
function noteSignals(obs, rgba) {
  const cov = coverageOf(obs);
  segCoverage = segCoverage === null ? cov : 0.7 * segCoverage + 0.3 * cov;
  const f = frameStats(rgba, 16);
  frameInfo = frameInfo ? { luma: 0.7 * frameInfo.luma + 0.3 * f.luma, clipped: 0.7 * frameInfo.clipped + 0.3 * f.clipped } : f;
}

// ---------------- foto e revisão ----------------
function takePhoto() {
  if (mode !== 'live' || !renderer.hasFrame) { say('Aguarde a câmera iniciar e tente de novo.'); return; }
  live.freezeToCurrent();                            // a máscara passa a valer para o quadro congelado (pincel e captura)
  const cap = renderer.captureDual();                // congela o quadro
  if (!cap) { say('Aguarde a câmera iniciar e tente de novo.'); return; }
  if (camera) camera.pause();
  startReview(cap.original);
  // no aplicativo, original e pintada (do MESMO quadro) vão direto para a galeria, já com a borda ajustada
  refineStill(cap.original).then((done) => { if (done) review.autoSave(cap.original, renderer.capturePainted()); });
}

async function openPhotoFile(file) {
  if (!segmenter) return;
  say('Processando a foto…', 20000);
  try {
    await segmenter.whenReady();
    const { canvas, width, height } = await loadPhoto(file);
    if (camera && camera.stream) camera.pause();
    light = new SurfaceLighting();
    still = null;
    renderer.frozen = false;
    renderer.patternM = identity();
    renderer.uploadFrame(canvas, width, height);
    const rgba = thumb.capture(canvas);
    const keep = rgba.slice();
    const obs = live.loadStill(await segmenter.segment(rgba));        // primeira leitura, rápida: a foto já aparece pintada
    light.update(keep, obs, live.size, live.pipe.shares);
    pushLight(paints.multi);
    renderer.captureDual();
    const original = renderer._renderToImageData(CompareMode.ORIGINAL);
    startReview(original);
    say('Foto pronta: troque a cor, arraste a divisória ou use o pincel.', 5000);
    refineStill(original);
  } catch (e) {
    say('Não foi possível abrir a foto: ' + ((e && e.message) || e), 8000);
    if (camera && camera.stream && mode === 'live') camera.resume();
  }
}

/** Entra na revisão com o quadro congelado; a máscara que já existe vale até a leitura em alta definição ficar pronta. */
function startReview(original, saved = null) {
  setPickMode(false);
  if (excludeMode) setExcludeMode(false);
  selector.flushRecent();                            // a cor da foto sempre entra em "Recentes"
  if (mode !== 'review') liveSplit = gestures.splitX;   // a revisão começa no meio; ao voltar, a divisória volta para onde estava
  setFullscreen(false);                              // a revisão precisa das barras (salvar, enviar, trocar a cor)
  mode = 'review';
  show($('start'), false);
  show($('btnClearExcl'), false);
  project = saved || { id: stamp() + '-' + Math.random().toString(36).slice(2, 6), date: Date.now(), photo: null };
  setZoom(NO_ZOOM);
  renderer.refine = true;                            // imagem parada: a borda fina cabe em qualquer aparelho
  review.enter(original);
  show($('btnOneWall'), masks().hasSelection);
  pushMask();
}

/**
 * Relê a foto congelada em alta definição (6 leituras do modelo + ajuste da borda, no Worker) e troca a máscara, mantendo retoques.
 * @returns true se terminou (com ou sem a melhora) e a mesma foto continua aberta
 */
async function refineStill(original) {
  const job = ++stillJob, asked = JSON.stringify(surfaces);
  show($('refining'), true);
  try {
    const src = imageDataToCanvas(original);
    const views = VIEWS.map((v) => thumb.captureView(src, original.width, original.height, v));
    stillKeep = views[0].slice();
    let r = await segmenter.refineStill(views, surfaces);
    if (job === stillJob && JSON.stringify(surfaces) !== asked) r = await segmenter.composeStill(surfaces);    // mudou as superfícies no meio
    if (job !== stillJob || mode !== 'review') return false;
    adoptStill(r, masks());
  } catch (e) {
    console.warn('[alta definição]', e && e.message);                 // segue com a máscara da leitura rápida
    if (job !== stillJob || mode !== 'review') return false;
  }
  show($('refining'), false);
  scheduleSave();
  return true;
}

function adoptStill(r, from) {
  const pipe = new MaskPipeline(r.size);
  pipe.adoptStill(r, from);
  still = pipe;
  light = new SurfaceLighting();
  light.update(stillKeep, pipe.state, pipe.size, pipe.shares);
  if (light.primed) pushLight(paints.multi);
  pushMask();
}

/** Superfícies trocadas durante a revisão. */
async function recomposeStill() {
  const job = stillJob;
  if ($('refining').hidden) {
    const from = masks();
    from.clearSelection();
    const r = project.reopened ? null : await segmenter.composeStill(surfaces);
    if (job !== stillJob || mode !== 'review') return;
    if (r) { adoptStill(r, from); scheduleSave(); return; }
    project.reopened = false;                          // teste reaberto: só agora a foto precisa ser lida de novo
    await refineStill(review.original);
  }
}

// ---------------- zoom ----------------
function setZoom(z) {
  renderer.zoom = z;
  show($('btnZoomOut'), z.s > 1);
  renderer.invalidate();
}

// ---------------- comparar cores ----------------
function openCompare() {
  const cur = selector.current();
  if (!cur || mode !== 'review') return;
  review.leaveBrush();
  setPickMode(false);
  const saved = [...resolveRefs(prefs.favorites, selector.products), ...resolveRefs(prefs.recents, selector.products)];
  Promise.all(selector.products.map(patternOf)).then((list) => {     // texturas prontas antes de desenhar
    compare.patterns = new Map(selector.products.map((p, i) => [p, list[i]]));
    compare.show(suggestCompare(palette, cur.color, saved, undefined, cur.product), entryKey(cur.color));
  });
}

/** A foto com `entry` na superfície ativa (as outras ficam como estão). */
function renderCompare(entry) {
  const line = lineFor(entry, selector.product);
  const layers = paints.layers().map((p, k) => {
    const use = !paints.multi || k === paints.activeIndex ? line : p;
    return { params: paintParams(use.product, use.color), pattern: compare.patterns.get(use.product) };
  });
  return renderer.captureWith(layers, 960);
}

async function exportCompare(cells, share) {
  const names = cells.map((c) => c.name).join(', ');
  try {
    const blob = await encodeJpeg(compareMontage(cells, 'Vivacril Teste de Cor'), `Vivacril – comparação: ${names}`);
    const name = `Vivacril_${stamp()}_COMPARACAO.jpg`;
    if (share) { await shareImage(blob, name, `Qual você prefere? ${names}. Testei no app Vivacril Teste de Cor.`, 'Comparação de cores Vivacril'); return; }
    const r = await saveToGallery(blob, name);
    say(r.where === 'gallery' ? 'Comparação salva na galeria.' : r.where === 'share' ? 'Escolha "Salvar imagem" na folha de compartilhar.' : 'Imagem baixada.');
  } catch (e) { if (!(e && e.name === 'AbortError')) say('Não foi possível concluir: ' + ((e && e.message) || e)); }
}

// ---------------- meus testes ----------------
function scheduleSave() {
  if (mode !== 'review' || !project) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; saveProject(); }, 1200);
}

/** Guarda a foto, a máscara e as cores no aparelho. A cópia dos dados é feita na hora: a pessoa pode fechar a revisão logo em seguida. */
async function saveProject() {
  const p = project, m = masks(), cur = selector.current();
  if (!p || !review.original || !m.hasState || !cur) return;
  const label = cur.color.name;
  const src = imageDataToCanvas(renderer.captureWith(paints.layers().map((l, k) => ({ params: paintParams(l.product, l.color), pattern: renderer.layers[k].pattern })), 360));
  const u8 = (f) => (f ? Uint8Array.from(f, (v) => v * 255 + 0.5) : null);
  const parts = { state: u8(m.state), ceil: u8(m.shares && m.shares.ceil), floor: u8(m.shares && m.shares.floor), edits: m._hasEdits ? m.edits.slice() : null, excl: m._hasExcl ? m.excl.slice() : null };
  const rec = {
    id: p.id, date: p.date, label, thumb: src.toDataURL('image/jpeg', 0.7), size: m.size, seed: m.seed, surfaces: { ...surfaces }, active: paints.active,
    paints: paints.toRefs(), means: ORDER.map((_, k) => renderer.layers[k].mean), patternM: Array.from(renderer.patternM), calibration,
  };
  try {
    p.photo ||= new Uint8Array(await (await encodeJpeg(review.original)).arrayBuffer());
    rec.photo = p.photo;
    for (const [k, v] of Object.entries(parts)) rec[k] = v ? await pack(v) : null;
    await store.save(rec);
  } catch (e) { console.warn('[testes]', e && e.message); }
}

async function openProject(id) {
  try {
    const rec = await store.get(id);
    if (!rec) throw new Error('o teste não existe mais');
    const { canvas, width, height } = await loadPhoto(new Blob([rec.photo], { type: 'image/jpeg' }));
    const get = async (k) => (rec[k] ? unpack(rec[k]) : null), f = (u) => u && Float32Array.from(u, (v) => v / 255);
    const [state, ceil, floor, edits, excl] = await Promise.all(['state', 'ceil', 'floor', 'edits', 'excl'].map(get));
    if (camera && camera.stream) camera.pause();
    ++stillJob;
    show($('refining'), false);
    const pipe = new MaskPipeline(rec.size);
    pipe.adoptStill({ state: f(state), ceil: f(ceil), floor: f(floor) });
    if (edits) { pipe.edits.set(new Int8Array(edits.buffer, edits.byteOffset, edits.length)); pipe._hasEdits = true; }
    if (excl) { pipe.excl.set(excl); pipe._hasExcl = true; }
    if (rec.seed) pipe.selectAt(rec.seed[0], rec.seed[1]);
    surfaces = rec.surfaces;
    live.enabled = { ...surfaces };
    calibration = rec.calibration || null;
    refreshCalibLabel();
    paints.setEnabled(surfaces);
    paints.fromRefs(rec.paints, selector.products);
    paints.activate(rec.active);
    refreshSurfLabel();
    renderer.frozen = false;
    renderer.patternM = rec.patternM;
    renderer.uploadFrame(canvas, width, height);
    rec.means.forEach((m, k) => renderer.setMean(k, m));
    still = pipe;
    showActivePaint();
    const { original } = renderer.captureDual();
    startReview(original, { id: rec.id, date: rec.date, photo: rec.photo, reopened: true });
  } catch (e) { say('Não foi possível abrir o teste: ' + ((e && e.message) || e), 8000); }
}

async function openPhotos() {
  showPhotosSheet({
    tests: await store.list(), onGallery: () => $('photoInput').click(), onOpen: openProject,
    onRemove: async (id) => { try { await store.remove(id); } catch (_) { /* a lista se corrige ao reabrir */ } refreshStartTests(); },
  });
}

/** Na tela inicial, os últimos testes para continuar com um toque. */
async function refreshStartTests() {
  const list = (await store.list()).slice(0, 3), el = $('startTests');
  show(el, list.length > 0);
  el.replaceChildren(...list.map((t) => testTile(t, openProject)), ...(list.length ? [h('button', { class: 'test more', type: 'button', onclick: openPhotos }, 'Ver todos')] : []));
}

/** Tela inicial: a parede do desenho passeia por cores de verdade do catálogo. */
function startHero() {
  const picks = ['verdes', 'vermelhos', 'azuis', 'amarelos', 'beges'].map((t) => palette.filter((e) => e.tone === t).sort((a, b) => b.C - a.C)).map((l) => l[Math.floor(l.length / 3)]).filter(Boolean);
  let i = 0;
  const next = () => {
    if (mode !== 'start' || document.hidden) return;
    const e = picks[i++ % picks.length];
    $('heroPaint').style.fill = e.hex;
    $('heroName').textContent = e.name;
  };
  next();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(next, 2600);
}

function exitReview() {
  setPickMode(false);
  segCoverage = null; frameInfo = null;              // a cena pode ter mudado: as dicas esperam medir de novo
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  const saved = saveProject();                       // copia o que precisa antes de soltar a foto
  saved.then(refreshStartTests);
  ++stillJob;                                        // uma leitura em andamento não vale mais
  still = null; stillKeep = null; project = null;
  show($('refining'), false); show($('btnOneWall'), false);
  setZoom(NO_ZOOM);
  renderer.refine = perf.level < 1;
  light = new SurfaceLighting();
  renderer.frozen = false;
  live.pipe.clearEdits();
  setFullscreen(false);
  gestures.splitX = liveSplit; renderer.splitX = liveSplit;   // a divisória volta para onde estava na câmera
  if (camera && camera.stream) {
    mode = 'live';
    live.setEnabled(surfaces);
    live.resume();                                   // o rastreador recomeça; a próxima segmentação substitui o estado
    camera.resume();
    applyMode();
    show($('btnAllWalls'), live.pipe.hasSelection);
    updateExcludeUi();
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
    if (fullscreen && isNative()) systemFullscreen(true);   // o sistema pode ter devolvido a barra de status enquanto o app estava em segundo plano
    if (mode === 'live' && camera) {
      live.resume();                                       // a imagem pode ter mudado enquanto o app estava em segundo plano
      if (!camera.stream) { camera.start().catch(() => { setFullscreen(false); mode = 'start'; show($('start'), true); showStartMessage('A câmera foi interrompida. Toque em Começar.'); $('btnStart').disabled = false; }); }
      else camera.resume();
    }
  });
}

boot();
