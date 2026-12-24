// Teste ponta a ponta no Chromium (Playwright) com câmera falsa alimentada por uma foto de quarto.
// Uso: NODE_PATH=$(npm root -g) node web/e2e/e2e.cjs   (precisa do build em dist-web servido em URL, padrão vite preview :4173)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const URL = process.env.URL || 'http://127.0.0.1:4173/?e2e';
const OUT = process.env.OUT || '/tmp/vivacril-e2e';
fs.mkdirSync(OUT, { recursive: true });
execSync(`ffmpeg -y -loglevel error -loop 1 -framerate 15 -t 2 -i ${ROOT}/shared/selftest/room.jpg -vf scale=640:480 -pix_fmt yuv420p ${OUT}/room.y4m`);
execSync(`python3 -I -c "from PIL import Image; Image.new('RGB', (640, 480), (185, 175, 156)).save('${OUT}/solido-galho-seco.png')"`);   // #B9AF9C = "Galho Seco"

let pass = 0, fail = 0;
const failures = [];
async function step(name, fn) {
  try { const d = await fn(); pass++; console.log('  ✔', name, d !== undefined ? JSON.stringify(d) : ''); }
  catch (e) { fail++; failures.push(name); console.log('  ✘', name, '\n      ', String(e.message).split('\n')[0].slice(0, 300)); }
}
const eq = (a, b, msg) => { if (a !== b) throw new Error(`${msg || ''} esperado ${b}, veio ${a}`); };
const ok = (c, msg) => { if (!c) throw new Error(msg || 'falhou'); };
const near = (a, b, eps, msg) => { if (Math.abs(a - b) > eps) throw new Error(`${msg || ''} esperado ${b}±${eps}, veio ${a}`); };

(async () => {
  const br = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${OUT}/room.y4m`,
      '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await br.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    permissions: ['camera', 'geolocation', 'accelerometer', 'gyroscope', 'magnetometer'], geolocation: { latitude: -23.55, longitude: -46.63, accuracy: 25 },
    locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true,
  });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|GPU stall/.test(m.text())) errors.push('console.error: ' + m.text()); });
  const waRequests = [];
  await ctx.route(/(wa\.me|whatsapp\.com)/, (r) => { waRequests.push(r.request().url()); r.abort(); });
  await pg.clock.setFixedTime(new Date('2025-03-20T15:00:00Z'));    // meio-dia em São Paulo, equinócio
  await pg.goto(URL);

  const V = (expr) => pg.evaluate(`(() => { const v = window.__vivacril; return (${expr}); })()`);

  console.log('\n[1] Inicialização');
  await step('tela inicial visível e botão habilitado', async () => {
    await pg.waitForSelector('#start:not([hidden])');
    ok(!(await pg.$eval('#btnStart', (b) => b.disabled)), 'botão desabilitado');
  });
  await step('modelo carrega em segundo plano (Worker)', async () => {
    await pg.waitForFunction(() => document.getElementById('loadMsg').hidden, null, { timeout: 90000 });
    return { mode: await V('v.segmenter.mode') };
  });

  console.log('\n[2] Câmera ao vivo');
  await step('Começar -> câmera abre e entra em modo ao vivo', async () => {
    await pg.click('#btnStart');
    await pg.waitForFunction(() => window.__vivacril && window.__vivacril.mode === 'live', null, { timeout: 30000 });
    ok(await pg.$eval('#start', (e) => e.hidden), 'tela inicial ainda visível');
    await V('(v.tips.firstDelayMs = 1e12)');                            // as dicas automáticas só entram no passo [3c]: não cobrem os avisos dos outros testes
  });
  await step('abre em tela dividida: divisória no meio, barras à mostra, sem tela cheia', async () => {
    eq(await V('v.liveMode'), 1, 'modo ao vivo (1 = dividida)');
    eq(await V('v.renderer.compareMode'), 1);
    eq(await V('v.renderer.splitX'), 0.5);
    ok(!(await pg.$eval('#curtain', (e) => e.hidden)), 'divisória escondida');
    const k = await pg.$eval('#curtain .knob', (e) => { const r = e.getBoundingClientRect(); return (r.left + r.right) / 2; });
    near(k, 195, 1.5, 'alça no meio da tela');
    eq(await V('v.fullscreen'), false);
    ok(await pg.$eval('#topBars', (e) => getComputedStyle(e).display !== 'none') && await pg.$eval('#bottom', (e) => getComputedStyle(e).display !== 'none'), 'barras');
    ok(await pg.$eval('#btnExitFull', (e) => e.hidden), 'botão Sair não deveria aparecer fora da tela cheia');
  });
  await step('privacidade: a localização NÃO é pedida só por abrir a câmera', async () => {
    eq(await V('v.nl.locationProvider.status'), 'idle', 'status da localização');
    eq(await V('v.nl.locationProvider.location'), null);
  });
  await step('máscara da parede chega (modelo em tempo real)', async () => {
    await pg.waitForFunction(() => window.__vivacril.masks.smoothed !== null, null, { timeout: 30000 });
    const f = await V('Array.from(v.masks.smoothed).filter((x) => x > 0.5).length / v.masks.smoothed.length');
    ok(f > 0.10 && f < 0.35, 'área de parede inesperada: ' + f);
    return { wallFraction: +f.toFixed(3), maskSize: await V('v.masks.size') };
  });
  await step('selecionar linha/cor altera o parâmetro da GPU', async () => {
    await pg.click('#chips button:has-text("Arenatto Perolizado")');
    const p = await V('({ f: v.renderer.params.finishType, name: v.selector.color.name })');
    eq(p.f, 3, 'finishType do Perolizado');
    await pg.click('#swatches button:nth-child(1)');
    return p;
  });
  await step('pintura visível: parede muda e o resto não', async () => {
    await pg.waitForTimeout(600);
    const r = await V(`(() => {
      const p = v.renderer.capturePainted(), o = v.renderer._renderToImageData(2), m = v.masks.smoothed, S = v.masks.size;
      let a = 0, an = 0, b = 0, bn = 0;
      for (let y = 0; y < o.height; y += 3) for (let x = 0; x < o.width; x += 3) {
        const mv = m[Math.floor(y / o.height * S) * S + Math.floor(x / o.width * S)], i = (y * o.width + x) * 4;
        const d = (Math.abs(p.data[i] - o.data[i]) + Math.abs(p.data[i + 1] - o.data[i + 1]) + Math.abs(p.data[i + 2] - o.data[i + 2])) / 3;
        if (mv > 0.95) { a += d; an++; } else if (mv < 0.02) { b += d; bn++; }
      }
      return { wall: a / an, other: b / bn };
    })()`);
    ok(r.wall > 20, 'parede não mudou: ' + r.wall);
    ok(r.other < 3, 'vazou: ' + r.other);
    return { wallDelta: +r.wall.toFixed(1), outsideDelta: +r.other.toFixed(2) };
  });
  await pg.screenshot({ path: `${OUT}/1-live-cortina.png` });

  console.log('\n[3] Modos de comparação');
  await step('Dividida -> Só pintada -> Lado a lado -> Dividida', async () => {
    eq(await pg.$eval('#btnMode', (b) => b.textContent), 'Dividida', 'o app abre em tela dividida');
    const seq = [];
    for (let i = 0; i < 3; i++) { await pg.click('#btnMode'); seq.push(await pg.$eval('#btnMode', (b) => b.textContent)); }
    eq(seq.join('|'), 'Só pintada|Lado a lado|Dividida');
  });
  await step('segurar em "Só pintada" mostra o original (e solta volta)', async () => {
    await pg.click('#btnMode');                                         // Só pintada
    await pg.mouse.move(150, 300); await pg.mouse.down();
    await pg.waitForTimeout(550);
    const during = await V('v.renderer.compareMode');
    await pg.mouse.up();
    await pg.waitForTimeout(100);
    const after = await V('v.renderer.compareMode');
    await pg.click('#btnMode'); await pg.click('#btnMode');             // volta à Dividida
    eq(during, 2, 'durante o toque longo'); eq(after, 0, 'depois de soltar');
  });
  await step('arrastar a alça move a cortina', async () => {
    const before = await V('v.renderer.splitX');
    const box = await pg.$eval('#gestures', (e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    const cy = (await pg.$eval('#curtain', (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }));
    await pg.mouse.move(box.w * 0.5, cy); await pg.mouse.down(); await pg.mouse.move(box.w * 0.7, cy, { steps: 6 }); await pg.mouse.up();
    const after = await V('v.renderer.splitX');
    ok(after > before + 0.15, `splitX ${before} -> ${after}`);
    await pg.mouse.move(box.w * 0.7, cy); await pg.mouse.down(); await pg.mouse.move(box.w * 0.5, cy, { steps: 6 }); await pg.mouse.up();
  });

  // ponto da tela (px CSS) sobre a parede, longe da alça da cortina
  const wallPoint = async (side) => V(`(() => {
    const m = v.masks.smoothed, S = v.masks.size, st = Math.max(1, Math.round(S / 64)), crop = v.renderer.viewCrop(), r = document.getElementById('gestures').getBoundingClientRect();
    const th = parseFloat(getComputedStyle(document.getElementById('app')).getPropertyValue('--top-h')), bh = parseFloat(getComputedStyle(document.getElementById('app')).getPropertyValue('--bottom-h'));
    let best = null;
    for (let y = 0; y < S; y += st) for (let x = 0; x < S; x += st) {
      if (m[y * S + x] < 0.99) continue;
      const nx = (x / S - crop[2]) / crop[0], ny = (y / S - crop[3]) / crop[1];
      if (nx < 0.08 || nx > 0.92 || ny < 0.05 || ny > 0.95) continue;
      const px = r.left + nx * r.width, py = r.top + ny * r.height;
      if (py < th + 10 || py > r.height - bh - 10) continue;
      if (Math.abs(nx - 0.5) < 0.12) continue;
      if (${JSON.stringify(side)} === 'left' && nx > 0.5) continue;
      if (${JSON.stringify(side)} === 'right' && nx < 0.5) continue;
      best = { x: px, y: py, nx, ny, fx: x / S, fy: y / S };
    }
    return best;
  })()`);

  console.log('\n[3b] Tela dividida, Tela cheia e divisória');
  const VW = 390, VH = 844;                                               // viewport do teste
  const rectOf = (sel) => pg.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, hidden: e.hidden }; });
  const knob = async () => { const r = await rectOf('#curtain .knob'); return { x: (r.l + r.r) / 2, y: (r.t + r.b) / 2, l: r.l, r: r.r }; };
  const drag = async (fromX, fromY, toX, toY = fromY) => {
    await pg.mouse.move(fromX, fromY); await pg.mouse.down();
    await pg.mouse.move((fromX + toX) / 2, (fromY + toY) / 2, { steps: 6 }); await pg.mouse.move(toX, toY, { steps: 6 }); await pg.mouse.up();
    await pg.waitForTimeout(120);
  };
  /** cor média (r,g,b) de um retângulo da tela, lida de uma captura de tela (PNG decodificado na própria página) */
  const regionMean = async (x, y, w, h) => {
    const png = (await pg.screenshot()).toString('base64');
    return pg.evaluate(async ([b64, x, y, w, h]) => {
      const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      const k = bmp.width / innerWidth;
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext('2d'); g.drawImage(bmp, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, gg = 0, b = 0; const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      return [r / n, gg / n, b / n];
    }, [png, x, y, w, h]);
  };
  const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  await step('os botões principais cabem na tela do celular (o de modo e o de tela cheia não ficam escondidos)', async () => {
    for (const id of ['btnSurf', 'btnExclude', 'btnMode', 'btnFull', 'shutter', 'btnPhoto']) {
      const r = await rectOf('#' + id);
      ok(!r.hidden && r.l >= 0 && r.r <= VW && r.t >= 0 && r.b <= VH, `${id} fora da tela: ${JSON.stringify(r)}`);
    }
  });
  let topStrip;
  await step('Tela cheia: as barras somem e a imagem ocupa a tela toda, ainda dividida', async () => {
    topStrip = await regionMean(0, 0, VW, 5);                                // barra de cima (HUD escuro sobre a imagem)
    await pg.click('#btnFull'); await pg.waitForTimeout(300);
    eq(await V('v.fullscreen'), true);
    eq(await pg.$eval('#topBars', (e) => getComputedStyle(e).display), 'none', 'barra de cima');
    eq(await pg.$eval('#selector', (e) => getComputedStyle(e).display), 'none', 'seletor de cor');
    const c = await rectOf('#curtain'); near(c.t, 0, 1, 'divisória começa no topo'); near(c.b, VH, 1, 'divisória vai até embaixo');
    ok(!(await rectOf('#btnExitFull')).hidden && !(await rectOf('#shutter')).hidden, 'Sair e obturador');
    eq(await V('v.renderer.compareMode'), 1, 'continua dividida'); eq(await V('v.renderer.splitX'), 0.5);
    const now = await regionMean(0, 0, VW, 5);
    ok(luma(now) > luma(topStrip) + 30, `a faixa do topo ainda parece barra: ${luma(topStrip).toFixed(0)} -> ${luma(now).toFixed(0)}`);
    return { topoAntes: +luma(topStrip).toFixed(0), topoDepois: +luma(now).toFixed(0) };
  });
  await pg.screenshot({ path: `${OUT}/1b-tela-cheia.png` });
  await step('toque no vazio da faixa de baixo passa para a imagem (a faixa transparente não bloqueia)', async () => {
    const pe = await pg.$eval('#bottom', (e) => getComputedStyle(e).pointerEvents);
    eq(pe, 'none'); eq(await pg.$eval('#shutter', (e) => getComputedStyle(e).pointerEvents), 'auto');
  });
  await step('empurrar a divisória até a borda ESQUERDA = tudo pintado; alça fica inteira na tela', async () => {
    const k = await knob();
    await drag(k.x, k.y, 8);
    eq(await V('v.renderer.splitX'), 0);
    const k2 = await knob(); near(k2.x, 40, 1.5, 'alça perto da borda'); ok(k2.l >= 0, 'alça cortada');
    ok(await pg.$eval('#curtain', (e) => e.classList.contains('at-left')), 'seta esquerda deveria apagar');
  });
  const pl = await wallPoint('left'), pr = await wallPoint('right');
  ok(pl && pr, 'pontos de parede');
  const underKnob = (p) => p.y > 398 - 8 && p.y < 446 + 8 && (p.x < 64 + 8 || p.x > 326 - 8);   // onde a alça para quando a divisória está numa borda
  ok(!underKnob(pl) && !underKnob(pr), `ponto de parede debaixo da alça: ${JSON.stringify([pl, pr])}`);
  const sample = async (p) => regionMean(p.x - 3, p.y - 3, 6, 6);
  let paintedL, paintedR;
  await step('com a divisória na esquerda os dois lados da tela aparecem pintados', async () => {
    paintedL = await sample(pl); paintedR = await sample(pr);
  });
  await pg.screenshot({ path: `${OUT}/1c-divisoria-esquerda.png` });
  await step('empurrar até a borda DIREITA = tudo original (cor da parede muda dos dois lados)', async () => {
    const k = await knob();
    await drag(k.x, k.y, VW - 6);
    eq(await V('v.renderer.splitX'), 1);
    const k2 = await knob(); near(k2.x, VW - 40, 1.5, 'alça perto da borda'); ok(k2.r <= VW, 'alça cortada');
    ok(await pg.$eval('#curtain', (e) => e.classList.contains('at-right')), 'seta direita deveria apagar');
    const origL = await sample(pl), origR = await sample(pr);
    ok(dist(paintedL, origL) > 12, `lado esquerdo não mudou: ${paintedL.map(Math.round)} vs ${origL.map(Math.round)}`);
    ok(dist(paintedR, origR) > 12, `lado direito não mudou: ${paintedR.map(Math.round)} vs ${origR.map(Math.round)}`);
    return { pintada: paintedL.map(Math.round), original: origL.map(Math.round) };
  });
  await pg.screenshot({ path: `${OUT}/1d-divisoria-direita.png` });
  await step('da borda a alça volta para o meio com o dedo (ímã: perto de 50% vira 50% exato)', async () => {
    const k = await knob();
    await drag(k.x, k.y, VW / 2 + 7);                                        // 7 px fora do centro
    eq(await V('v.renderer.splitX'), 0.5);
    const k2 = await knob(); near(k2.x, VW / 2, 1.5, 'alça no meio');
  });
  await step('arrastar não "pula": pegar ao lado da linha e mover 80 px anda 80 px', async () => {
    const s0 = await V('v.renderer.splitX');
    await drag(s0 * VW + 25, 300, s0 * VW + 25 + 80);
    const s1 = await V('v.renderer.splitX');
    near((s1 - s0) * VW, 80, 1.5, 'deslocamento');
    await drag(s1 * VW + 25, 300, s1 * VW + 25 - 80);
    near(await V('v.renderer.splitX'), s0, 0.01);
  });
  await step('Sair volta às barras sem mexer na divisória', async () => {
    const s0 = await V('v.renderer.splitX');
    await pg.click('#btnExitFull'); await pg.waitForTimeout(300);
    eq(await V('v.fullscreen'), false);
    ok(await pg.$eval('#topBars', (e) => getComputedStyle(e).display !== 'none'), 'barra de cima');
    ok((await rectOf('#btnExitFull')).hidden, 'Sair deveria sumir');
    eq(await V('v.renderer.splitX'), s0);
    const now = await regionMean(0, 0, VW, 5);
    ok(Math.abs(luma(now) - luma(topStrip)) < 15, 'a barra de cima não voltou');
    const c = await rectOf('#curtain');                                      // a divisória volta a ficar só entre as barras
    near(c.t, await pg.$eval('#topBars', (e) => e.getBoundingClientRect().bottom), 2, 'topo da divisória');
    near(c.b, await pg.$eval('#bottom', (e) => e.getBoundingClientRect().top), 2, 'base da divisória');
  });
  await step('a tecla Esc também sai da tela cheia', async () => {
    await pg.click('#btnFull'); eq(await V('v.fullscreen'), true);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    eq(await V('v.fullscreen'), false);
  });
  await step('setas ← → do teclado empurram a divisória (Shift = passo grande)', async () => {
    const s0 = await V('v.renderer.splitX');
    await pg.keyboard.press('ArrowRight'); near(await V('v.renderer.splitX'), s0 + 0.05, 0.001);
    await pg.keyboard.press('Shift+ArrowLeft'); near(await V('v.renderer.splitX'), s0 - 0.15, 0.001);
    for (let i = 0; i < 3; i++) await pg.keyboard.press('ArrowRight');
    near(await V('v.renderer.splitX'), s0, 0.001);
    const k = await knob(); near(k.x, (await V('v.renderer.splitX')) * VW, 1.5, 'a alça acompanha o teclado');
  });
  await step('"Só pintada" em tela cheia: sem divisória; segurar o dedo mostra o original', async () => {
    await pg.click('#btnMode');                                              // Só pintada
    await pg.click('#btnFull'); await pg.waitForTimeout(200);
    ok(await pg.$eval('#curtain', (e) => e.hidden), 'divisória deveria sumir em "Só pintada"');
    await pg.mouse.move(150, 300); await pg.mouse.down(); await pg.waitForTimeout(550);
    const during = await V('v.renderer.compareMode'); await pg.mouse.up(); await pg.waitForTimeout(100);
    eq(during, 2); eq(await V('v.renderer.compareMode'), 0);
    await pg.click('#btnExitFull'); await pg.click('#btnMode'); await pg.click('#btnMode');
    eq(await pg.$eval('#btnMode', (b) => b.textContent), 'Dividida');
  });
  await step('foto em tela cheia: a revisão volta às barras e, ao voltar, a divisória está onde estava', async () => {
    const k = await knob();
    await drag(k.x, k.y, VW * 0.3);                                           // divisória em 30% na câmera
    near(await V('v.renderer.splitX'), 0.3, 0.01);
    await pg.click('#btnFull'); await pg.click('#shutter');
    await pg.waitForFunction(() => window.__vivacril.mode === 'review', null, { timeout: 5000 });
    eq(await V('v.fullscreen'), false, 'a revisão não herda a tela cheia');
    ok(!(await rectOf('#reviewBar')).hidden, 'barra da revisão');
    eq(await V('v.renderer.splitX'), 0.5, 'a revisão abre dividida no meio');
    const fr = await rectOf('#btnFullReview'); ok(!fr.hidden && fr.r <= VW && fr.l >= 0, 'botão Tela cheia da revisão fora da tela');
    await pg.click('#btnBrush');                                              // liga o pincel...
    await pg.click('#btnFullReview'); await pg.waitForTimeout(250);          // ...e a tela cheia o desliga (não há botões do pincel)
    eq(await V('v.fullscreen'), true);
    eq(await pg.$eval('#reviewBar', (e) => e.offsetWidth), 0, 'a barra da revisão deveria estar escondida (fica dentro da barra de cima)');
    ok(await pg.$eval('#brushRow', (e) => e.hidden), 'linha do pincel deveria sumir');
    const c = await rectOf('#curtain'); near(c.t, 0, 1); near(c.b, VH, 1);
    const k2 = await knob(); await drag(k2.x, k2.y, VW - 6);
    eq(await V('v.renderer.splitX'), 1, 'divisória da revisão até a borda');      // arrastar mexe na divisória (o pincel saiu)
    eq(await V('Array.from(v.masks.edits).some((e) => e !== 0)'), false, 'nada foi pintado com o pincel');
    await pg.click('#btnExitFull');
    ok(!(await rectOf('#reviewBar')).hidden, 'barra da revisão não voltou');
    await pg.click('#btnBack');
    await pg.waitForFunction(() => window.__vivacril.mode === 'live', null, { timeout: 5000 });
    near(await V('v.renderer.splitX'), 0.3, 0.01, 'divisória da câmera restaurada');
    eq(await V('v.fullscreen'), false);
    const k3 = await knob(); await drag(k3.x, k3.y, VW / 2);                 // deixa a divisória no meio para os próximos testes
    near(await V('v.renderer.splitX'), 0.5, 0.02);
  });

  console.log('\n[3c] Escolher a cor: favoritas, recentes, todas as cores, conta-gotas e dicas');
  const bannerText = () => pg.$eval('#banner', (b) => (b.hidden ? '' : b.textContent));
  const chipOn = () => pg.$eval('#chips .pill.on', (e) => e.textContent);
  await V('(v.selector.dwellMs = 1e8)');                                     // "recentes" só vale quando o passo próprio pedir
  await step('nome da cor e botões (estrela, conta-gotas, todas as cores) com 48 px e dentro da tela', async () => {
    eq(await pg.$eval('#colorName', (e) => e.textContent), await V('v.selector.color.name'));
    const meta = await pg.$eval('#colorMeta', (e) => e.textContent);
    ok(/^LRV \d+% · Arenatto Perolizado$/.test(meta), 'meta: ' + meta);
    for (const id of ['#btnFav', '#btnPick', '#btnAll']) {
      const r = await rectOf(id);
      ok(r.r - r.l >= 47.5 && r.b - r.t >= 47.5, `${id} menor que 48 px: ${r.r - r.l}x${r.b - r.t}`);
      ok(r.l >= 0 && r.r <= VW, `${id} fora da tela`);
    }
    eq(await pg.$$eval('#chips [data-view="favorites"]', (l) => l.length), 0, 'ainda não há favoritas');   // (a cor escolhida lá atrás já pode estar em "Recentes")
  });
  await pg.screenshot({ path: `${OUT}/3c-seletor.png` });
  await step('★ guarda a cor: o chip "Favoritas" aparece e o estado fica salvo no aparelho', async () => {
    eq(await pg.$eval('#btnFav', (b) => b.getAttribute('aria-pressed')), 'false');
    await pg.click('#btnFav');
    eq(await pg.$eval('#btnFav', (b) => b.getAttribute('aria-pressed')), 'true');
    ok(/favoritas/i.test(await bannerText()), 'faltou o aviso: ' + await bannerText());
    eq(await V('v.prefs.favorites.length'), 1);
    ok(await pg.$('#chips [data-view="favorites"]'), 'o chip Favoritas não apareceu');
    const saved = await pg.evaluate(() => localStorage.getItem('vtdc-prefs-v1'));
    ok(saved && saved.includes('"p":"arenatto-perolizado"'), 'não gravou no aparelho: ' + saved);
  });
  await step('trocar de linha mantém a mesma cor quando a nova linha a tem (Café: Látex -> Grafiato)', async () => {
    await pg.click('#chips button:has-text("Látex")');
    await pg.click('#swatches button[title="Café"]');
    eq(await V('v.selector.color.name'), 'Café');
    await pg.click('#chips button:has-text("Grafiato")');
    eq(await V('v.selector.color.name'), 'Café', 'a cor deveria continuar');
    eq(await V('v.selector.product.id'), 'grafiato');
    eq(await V('v.renderer.params.finishType'), 4, 'o acabamento tem de ser o do Grafiato');
    eq(await pg.$eval('#swatches .swatch.on', (e) => e.title), 'Café');
    await pg.click('#chips button:has-text("Perolizado")');
    eq(await V('v.selector.color.name'), 'Goiaba', 'sem Café nesta linha: vai para a primeira cor');
  });
  await step('"Favoritas" mistura linhas: tocar numa cor leva para a linha dela, sem sair da lista', async () => {
    await pg.click('#chips button:has-text("Grafiato")');
    await pg.click('#swatches button[title="Café"]');
    await pg.click('#btnFav');                                               // Café (Grafiato)
    eq(await V('v.prefs.favorites.length'), 2);
    await pg.click('#chips [data-view="favorites"]');
    eq(await chipOn(), '★ Favoritas');
    eq((await pg.$$eval('#swatches .swatch', (l) => l.map((e) => e.title))).join('|'), 'Café|Goiaba', 'a mais nova primeiro');
    eq(await V('v.selector.color.name'), 'Café', 'só mostrar a lista não muda a cor');
    await pg.click('#swatches .swatch:nth-child(2)');                        // Goiaba (Perolizado)
    eq(await V('v.selector.product.id'), 'arenatto-perolizado');
    eq(await V('v.renderer.params.finishType'), 3);
    ok(/Arenatto Perolizado$/.test(await pg.$eval('#colorMeta', (e) => e.textContent)), 'a linha deveria aparecer no nome');
    eq(await chipOn(), '★ Favoritas', 'a lista continua aberta');
  });
  await step('tirar a estrela na lista "Favoritas" remove a cor da lista, sem mudar a cor atual', async () => {
    await pg.click('#btnFav');
    eq(await V('v.prefs.favorites.length'), 1);
    eq(await pg.$$eval('#swatches .swatch', (l) => l.length), 1);
    eq(await V('v.selector.color.name'), 'Goiaba');
    eq(await pg.$eval('#btnFav', (b) => b.getAttribute('aria-pressed')), 'false');
    await pg.click('#btnFav');                                               // guarda de novo (os próximos passos contam com 2)
    eq(await V('v.prefs.favorites.length'), 2);
    await pg.click('#chips button:has-text("Perolizado")');
    eq(await chipOn(), 'Arenatto Perolizado', 'tocar numa linha volta para a vista de linha');
    eq(await V('v.selector.color.name'), 'Goiaba', 'Goiaba existe no Perolizado: continua');
  });
  await step('"Recentes": só entra a cor que ficou escolhida (passar o dedo pelas cores não enche a lista)', async () => {
    await V('(v.selector.dwellMs = 500)');
    const antes = await V('v.prefs.recents.length');
    await pg.click('#swatches .swatch:nth-child(3)'); await pg.click('#swatches .swatch:nth-child(4)'); await pg.click('#swatches .swatch:nth-child(5)');
    const quinta = await V('v.selector.color.name');
    await pg.waitForTimeout(900);
    eq(await V('v.prefs.recents.length'), antes + 1, 'das três cores tocadas em sequência, só a última deveria valer');
    eq(await V('v.prefs.recents[0].c'), quinta);
    ok(await pg.$('#chips [data-view="recents"]'), 'o chip Recentes não apareceu');
    await pg.click('#swatches .swatch:nth-child(6)');
    await V('v.selector.flushRecent()');                                     // o obturador faz isto: a cor da foto nunca fica de fora
    eq(await V('v.prefs.recents.length'), antes + 2);
    eq(await V('v.prefs.recents[0].c'), await V('v.selector.color.name'));
    await pg.click('#chips [data-view="recents"]');
    eq(await chipOn(), 'Recentes');
    eq((await pg.$$eval('#swatches .swatch', (l) => l.map((e) => e.title)))[0], await V('v.prefs.recents[0].c'));
    await pg.click('#chips button:has-text("Perolizado")');
    await V('(v.selector.dwellMs = 1e8)');
  });
  await step('"Todas as cores": cada cor uma vez, agrupadas por tom, com a cor atual e as favoritas marcadas', async () => {
    await pg.click('#btnAll');
    await pg.waitForSelector('.modal.sheet');
    const n = await pg.$$eval('.sheet-grid .tile', (l) => l.length);
    eq(n, await V('v.palette.length'), 'uma tile por cor única');
    ok(n > 100 && n < 226, 'tiles: ' + n);
    const grupos = await pg.$$eval('.sheet-group', (l) => l.map((e) => e.textContent));
    eq(grupos.length, 8); eq(grupos[0], 'Brancos');
    eq(await pg.$eval('.sheet-grid .tile.on .tile-nm', (e) => e.textContent), await V('v.selector.color.name'));
    ok(/^Todas \(\d+\)$/.test(await pg.$eval('.sheet-chips .pill.on', (e) => e.textContent)));
    ok((await pg.$$eval('.sheet-grid .tile.fav .tile-nm', (l) => l.map((e) => e.textContent))).includes('Café'), 'Café é favorita');
    eq(await pg.$eval('.sheet-now', (e) => e.textContent), `Agora: ${await V('v.selector.color.name')} · Arenatto Perolizado`);
    return { cores: n, grupos: grupos.length };
  });
  await pg.screenshot({ path: `${OUT}/3c-todas-as-cores.png` });
  await step('busca: sem acento nem maiúsculas, mostra quantas achou e avisa quando não há nenhuma', async () => {
    await pg.fill('.sheet-search', 'CAFE');
    const nomes = await pg.$$eval('.sheet-grid .tile-nm', (l) => l.map((e) => e.textContent));
    ok(nomes.includes('Café') && nomes.includes('Café Imperial'), nomes.join());
    ok(!nomes.includes('Branco Neve'), 'não era para achar Branco Neve');
    ok(/ de \d+ cores$/.test(await pg.$eval('.sheet-count', (e) => e.textContent)));
    await pg.fill('.sheet-search', 'xyzxyz');
    ok(await pg.$('.sheet-empty'), 'faltou o aviso de nenhuma cor');
    eq(await pg.$$eval('.sheet-grid .tile', (l) => l.length), 0);
    await pg.fill('.sheet-search', '');
    eq(await pg.$$eval('.sheet-grid .tile', (l) => l.length), await V('v.palette.length'));
  });
  await step('filtro por tom: "Verdes" mostra só os verdes; digitar volta a procurar em todos os tons', async () => {
    await pg.click('.sheet-chips .pill[data-tone="verdes"]');
    eq(await pg.$$eval('.sheet-grid .tile', (l) => l.length), await V("v.palette.filter((e) => e.tone === 'verdes').length"));
    eq(await pg.$$eval('.sheet-group', (l) => l.length), 1);
    await pg.fill('.sheet-search', 'azul');
    ok(/^Todas/.test(await pg.$eval('.sheet-chips .pill.on', (e) => e.textContent)), 'digitar deveria voltar para "Todas"');
    ok((await pg.$$eval('.sheet-grid .tile-nm', (l) => l.map((e) => e.textContent))).includes('Azul Profundo'));
    await pg.fill('.sheet-search', '');
  });
  await step('tocar numa cor aplica (na linha atual, ou na primeira que a tenha) e fecha a folha', async () => {
    await pg.click('.sheet-grid .tile[title^="Verde Kiwi"]');
    await pg.waitForFunction(() => !document.querySelector('.modal'));
    eq(await V('v.selector.color.name'), 'Verde Kiwi');
    eq(await V('v.selector.product.id'), 'latex-fosco', 'o Perolizado não tem Verde Kiwi: vai para a primeira linha que tem');
    eq(await V('v.renderer.params.finishType'), 0);
    eq(await pg.$eval('#colorName', (e) => e.textContent), 'Verde Kiwi');
    ok(/Látex/.test(await chipOn()), 'a linha da cor vira a vista');
    eq(await pg.$eval('#swatches .swatch.on', (e) => e.title), 'Verde Kiwi');
  });
  await step('"Ver produto no site" abre a página da linha atual e a folha continua aberta', async () => {
    await pg.evaluate(() => { window.__abertas = []; window.__openOriginal = window.open; window.open = (u) => { window.__abertas.push(String(u)); return null; }; });
    await pg.click('#btnAll');
    await pg.click('.modal .btns .pill:has-text("Ver produto no site")');
    const abertas = await pg.evaluate(() => window.__abertas);
    eq(abertas.length, 1);
    eq(abertas[0], 'https://tintasvivacril.com/latex-acrilico-fosco/');
    ok(await pg.$('.modal.sheet'), 'a folha deveria continuar aberta');
    await pg.click('.modal .btns .pill:has-text("Fechar")');
    ok(!(await pg.$('.modal')), 'Fechar deveria fechar');
    await pg.evaluate(() => { window.open = window.__openOriginal; });        // os testes de WhatsApp precisam do window.open de verdade
  });
  await step('conta-gotas: arma, o próximo toque lê a cor e mostra as 3 cores mais parecidas (sem selecionar parede)', async () => {
    eq(await V('v.pickMode'), false);
    await pg.click('#btnPick');
    eq(await V('v.pickMode'), true);
    ok(await pg.$eval('#btnPick', (b) => b.classList.contains('on') && b.getAttribute('aria-pressed') === 'true'), 'botão deveria ficar marcado');
    ok(/Conta-gotas/.test(await bannerText()), 'faltou a orientação: ' + await bannerText());
    const p = await wallPoint('left');
    ok(p, 'sem ponto de parede');
    const tinha = await V('v.live.pipe.hasSelection');
    await pg.mouse.click(p.x, p.y);
    await pg.waitForSelector('.modal .match');
    eq(await pg.$$eval('.modal .match', (l) => l.length), 3);
    eq(await V('v.pickMode'), false, 'o conta-gotas é de uso único');
    eq(await V('v.live.pipe.hasSelection'), tinha, 'o toque do conta-gotas não deveria selecionar a parede');
    const ordem = await pg.$$eval('.modal .match', (l) => l.map((e) => e.querySelector('b').textContent));
    eq(new Set(ordem).size, 3);
    ok(/Muito parecida|Parecida|Só aproximada/.test(await pg.$eval('.modal .match-tx', (e) => e.textContent)));
    ok(/aproximação/.test(await pg.$eval('.modal .body', (e) => e.textContent)), 'faltou o aviso de que é aproximado');
    await pg.screenshot({ path: `${OUT}/3c-conta-gotas.png` });
    await pg.click('.modal .match:nth-child(2)');                            // o 1º resultado (o 1º filho da lista é a amostra lida)
    await pg.waitForFunction(() => !document.querySelector('.modal'));
    eq(await V('v.selector.color.name'), ordem[0], 'tocar numa das cores aplica ela');
    return { cores: ordem };
  });
  await step('conta-gotas: tocar nele de novo cancela, e abrir outro modo de toque desarma', async () => {
    await pg.click('#btnPick'); eq(await V('v.pickMode'), true);
    await pg.click('#btnPick'); eq(await V('v.pickMode'), false);
    await pg.click('#btnPick'); await pg.click('#btnExclude');
    eq(await V('v.pickMode'), false, 'Excluir objeto desarma o conta-gotas'); eq(await V('v.excludeMode'), true);
    await pg.click('#btnPick');
    eq(await V('v.excludeMode'), false, 'o conta-gotas desarma Excluir objeto'); eq(await V('v.pickMode'), true);
    await pg.click('#btnPick');                                               // cancela
    eq(await V('v.pickMode'), false);
  });
  await step('conta-gotas numa foto: a cor lida de uma imagem sólida (#B9AF9C) é exatamente a "Galho Seco"', async () => {
    await pg.setInputFiles('#photoInput', `${OUT}/solido-galho-seco.png`);
    await pg.waitForFunction(() => window.__vivacril.mode === 'review', null, { timeout: 30000 });
    await pg.click('#btnPick');
    await pg.mouse.click(90, 420);                                           // longe da alça da divisória (no meio)
    await pg.waitForSelector('.modal .match', { timeout: 8000 });
    const primeira = await pg.$eval('.modal .match', (e) => ({ nome: e.querySelector('b').textContent, texto: e.textContent }));
    eq(primeira.nome, 'Galho Seco'); ok(/Muito parecida/.test(primeira.texto), primeira.texto);
    await pg.click('.modal .match');
    await pg.waitForFunction(() => !document.querySelector('.modal'));
    eq(await V('v.selector.color.name'), 'Galho Seco');
    eq(await V('v.selector.product.id'), 'arenatto-fosco-cristal', 'a linha atual (Látex) não tem Galho Seco: vai para a primeira que tem');
    await pg.click('#btnBack');
    await pg.waitForFunction(() => window.__vivacril.mode === 'live', null, { timeout: 5000 });
  });
  await step('dicas na hora certa: uma por vez, só com o problema medido, e nunca por cima de um diálogo', async () => {
    await V('(v.tips.firstDelayMs = 0, v.tips.cooldownMs = 0, v.tips.sustainScale = 0.001)');
    const esperaSemAviso = () => pg.waitForFunction(() => document.getElementById('banner').hidden, null, { timeout: 12000 });
    await esperaSemAviso();
    await V('(v.tipSignals = { shake: 0.9 })');
    await pg.waitForFunction(() => /Segure o celular firme/.test(document.getElementById('banner').textContent), null, { timeout: 5000 });
    await V('(v.tipSignals = null)');
    await esperaSemAviso();
    await V('(v.tipSignals = { coverage: 0 })');
    await pg.waitForFunction(() => /Não achei uma parede no quadro\. Aponte para uma parede/.test(document.getElementById('banner').textContent), null, { timeout: 5000 });
    await V('(v.tipSignals = null)');
    await esperaSemAviso();
    await pg.click('#btnAll');                                                // diálogo aberto: a dica espera
    await V('(v.tipSignals = { lumaOk: true, wallLuma: 0.05, frame: { luma: 0.04, clipped: 0 } })');
    await pg.waitForTimeout(1600);
    eq(await bannerText(), '', 'não pode aparecer dica por cima do diálogo');
    await pg.click('.modal .btns .pill:has-text("Fechar")');
    await pg.waitForFunction(() => /Pouca luz/.test(document.getElementById('banner').textContent), null, { timeout: 5000 });
    await V('(v.tipSignals = null, v.tips.firstDelayMs = 1e12)');             // volta ao normal
    await esperaSemAviso();
  });
  await step('largura de 360 px: nome da cor e os 3 botões cabem, e os botões de modo e Tela cheia continuam à vista', async () => {
    await pg.setViewportSize({ width: 360, height: 640 });
    await pg.waitForTimeout(400);
    for (const id of ['#btnFav', '#btnPick', '#btnAll', '#btnFull', '#shutter']) {
      const r = await rectOf(id);
      ok(r.l >= 0 && r.r <= 360, `${id} fora da tela: ${Math.round(r.l)}..${Math.round(r.r)}`);
    }
    const modo = await pg.$eval('#btnMode', (b) => { const r = b.getBoundingClientRect(); const bar = b.parentElement.getBoundingClientRect(); return { r: r.right, bar: bar.right, l: r.left }; });
    ok(modo.l >= 0 && modo.r <= 360, `botão de modo fora da tela: ${Math.round(modo.l)}..${Math.round(modo.r)}`);
    const alturas = await pg.evaluate(() => ({ topo: document.getElementById('topBars').getBoundingClientRect().bottom, base: document.getElementById('bottom').getBoundingClientRect().top, h: innerHeight }));
    ok(alturas.base - alturas.topo >= 640 * 0.3, `sobra pouca imagem: ${Math.round(alturas.base - alturas.topo)} px de ${alturas.h}`);
    await pg.screenshot({ path: `${OUT}/3c-360px.png` });
    await pg.setViewportSize({ width: VW, height: VH });
    await pg.waitForTimeout(400);
    return { imagem: Math.round(alturas.base - alturas.topo) };
  });
  await step('volta ao estado dos próximos testes (Arenatto Perolizado, primeira cor)', async () => {
    await pg.click('#chips button:has-text("Perolizado")');
    await pg.click('#swatches button:nth-child(1)');
    eq(await V('v.selector.product.id'), 'arenatto-perolizado');
    eq(await V('v.selector.color.name'), 'Goiaba');
  });

  console.log('\n[4] Selecionar uma parede');
  await step('toque numa parede seleciona só ela; "Todas as paredes" desfaz', async () => {
    const p = await wallPoint('right');
    ok(p, 'nenhum ponto de parede encontrado');
    await pg.mouse.click(p.x, p.y);
    await pg.waitForFunction(() => window.__vivacril.masks.hasSelection, null, { timeout: 5000 });
    ok(!(await pg.$eval('#btnAllWalls', (b) => b.hidden)), 'botão "Todas as paredes" deveria aparecer');
    await pg.click('#btnAllWalls');
    eq(await V('v.masks.hasSelection'), false);
  });
  await step('toque longe de qualquer parede avisa "Nenhuma parede detectada"', async () => {
    const p = await V(`(() => {
      const m = v.masks.smoothed, S = v.masks.size, st = Math.max(1, Math.round(S / 64)), R = Math.round(S * 0.094), crop = v.renderer.viewCrop(), r = document.getElementById('gestures').getBoundingClientRect();
      const bh = parseFloat(getComputedStyle(document.getElementById('app')).getPropertyValue('--bottom-h')), th = parseFloat(getComputedStyle(document.getElementById('app')).getPropertyValue('--top-h'));
      for (let y = st; y < S - st; y += st) for (let x = st; x < S - st; x += st) {
        let any = false;
        for (let dy = -R; dy <= R && !any; dy += st) for (let dx = -R; dx <= R; dx += st) { const X = x + dx, Y = y + dy; if (X >= 0 && X < S && Y >= 0 && Y < S && m[Y * S + X] > 0.15) { any = true; break; } }
        if (any) continue;
        const nx = (x / S - crop[2]) / crop[0], ny = (y / S - crop[3]) / crop[1];
        if (nx < 0.05 || nx > 0.95 || Math.abs(nx - 0.5) < 0.12) continue;
        const py = r.top + ny * r.height; if (py < th + 10 || py > r.height - bh - 10) continue;
        return { x: r.left + nx * r.width, y: py };
      }
      return null;
    })()`);
    ok(p, 'não achei ponto sem parede por perto');
    await pg.mouse.click(p.x, p.y);
    await pg.waitForFunction(() => /Nenhuma (parede|superfície)/.test(document.getElementById('banner').textContent), null, { timeout: 3000 });
  });

  console.log('\n[4b] Superfícies (parede/teto/piso) e exclusão de objetos');
  const maskFraction = () => V('(() => { const m = v.live.render(), S = v.live.size; let n = 0; for (let i = 0; i < S * S; i++) if (m[i] > 127) n++; return n / (S * S); })()');
  const maskAt = (fx, fy) => V(`(() => { const m = v.live.render(), S = v.live.size; return m[Math.min(S - 1, Math.floor(${fy} * S)) * S + Math.min(S - 1, Math.floor(${fx} * S))]; })()`);
  const surfBox = (name) => pg.locator('.modal label', { hasText: name }).locator('input');
  const btnText = (id) => pg.$eval(id, (b) => b.textContent);
  let wp = null;                                         // ponto de parede (tela e quadro) usado nos passos seguintes
  await step('"Pintar: Parede" abre o diálogo; marcar Piso soma o chão à pintura', async () => {
    wp = await wallPoint('right');
    ok(wp, 'nenhum ponto de parede encontrado');
    eq(await btnText('#btnSurf'), 'Pintar: Parede');
    const before = await maskFraction();
    await pg.click('#btnSurf');
    await surfBox('Piso').check();
    await pg.waitForFunction(() => window.__vivacril.surfaces.floor === true);
    eq(await btnText('#btnSurf'), 'Pintar: Parede + Piso');
    await pg.waitForTimeout(200);                        // refeito na hora com as últimas probabilidades, sem esperar o modelo
    const after = await maskFraction();
    ok(after > before + 0.05, `área ${before.toFixed(3)} -> ${after.toFixed(3)}`);
    ok(await maskAt(wp.fx, wp.fy) > 200, 'a parede deveria continuar pintada');
    return { antes: +before.toFixed(3), depois: +after.toFixed(3) };
  });
  await step('Teto entra; só Piso: a parede deixa de ser pintada; nunca dá para desmarcar tudo', async () => {
    await surfBox('Teto').check();
    eq(await btnText('#btnSurf'), 'Pintar: Parede + Teto + Piso');
    await surfBox('Parede').uncheck();
    await surfBox('Teto').uncheck();
    eq(await V('JSON.stringify(v.surfaces)'), JSON.stringify({ wall: false, floor: true, ceiling: false }));
    await pg.waitForTimeout(200);
    ok(await maskAt(wp.fx, wp.fy) < 20, 'só o piso marcado: a parede não deveria ser pintada');
    await surfBox('Piso').click();                        // tentativa de desmarcar a última superfície: o app recusa
    ok(await V('v.surfaces.floor'), 'o Piso deveria continuar marcado');
    ok(/pelo menos uma/.test(await pg.$eval('.modal', (m) => m.textContent)), 'sem o aviso');
  });
  await step('voltar a só Parede restaura a pintura', async () => {
    await surfBox('Parede').check();
    await surfBox('Piso').uncheck();
    eq(await V('JSON.stringify(v.surfaces)'), JSON.stringify({ wall: true, floor: false, ceiling: false }));
    eq(await btnText('#btnSurf'), 'Pintar: Parede');
    await pg.click('.modal .pill.primary');
    await pg.waitForTimeout(200);
    ok(await maskAt(wp.fx, wp.fy) > 200, 'a parede deveria voltar a ser pintada');
  });
  await step('"Excluir objeto": o toque exclui o que foi tocado e aparece "Limpar exclusões"', async () => {
    await pg.click('#btnExclude');
    eq(await btnText('#btnExclude'), 'Excluir objeto ✓');
    ok(await V('v.excludeMode'), 'modo exclusão desligado');
    ok(await maskAt(wp.fx, wp.fy) > 200, 'o ponto deveria estar pintado antes');
    await pg.mouse.click(wp.x, wp.y);
    await pg.waitForFunction(() => window.__vivacril.masks.hasExclusions, null, { timeout: 5000 });
    ok(!(await pg.$eval('#btnClearExcl', (b) => b.hidden)), '"Limpar exclusões" deveria aparecer');
    eq(await maskAt(wp.fx, wp.fy), 0, 'o ponto excluído continua pintado');
    ok(/exclu/i.test(await pg.$eval('#banner', (b) => b.textContent)), 'sem aviso de exclusão');
    eq(await V('v.masks.selectionActive || v.masks.hasSelection'), false, 'exclusão não pode selecionar parede');
  });
  await step('a exclusão acompanha a cena e "Limpar exclusões" devolve a tinta', async () => {
    await pg.waitForTimeout(400);                         // várias integrações do modelo depois: a exclusão continua valendo
    eq(await maskAt(wp.fx, wp.fy), 0, 'a exclusão sumiu depois de novas segmentações');
    await pg.click('#btnClearExcl');
    eq(await V('v.masks.hasExclusions'), false);
    ok(await pg.$eval('#btnClearExcl', (b) => b.hidden), 'botão deveria sumir');
    await pg.waitForTimeout(150);
    ok(await maskAt(wp.fx, wp.fy) > 200, 'a tinta deveria voltar');
  });
  await step('arrastar o dedo exclui o que foi coberto (pincel de exclusão)', async () => {
    const dir = wp.x > 195 ? -1 : 1;                      // para dentro da tela
    await pg.mouse.move(wp.x, wp.y); await pg.mouse.down();
    await pg.mouse.move(wp.x + dir * 110, wp.y + 8, { steps: 14 });
    await pg.mouse.up();
    await pg.waitForFunction(() => window.__vivacril.masks.hasExclusions, null, { timeout: 5000 });
    const n = await V('Array.from(v.masks.excl).filter(Boolean).length');
    const disc = Math.round(Math.PI * (0.035 * 128) ** 2);          // um toque simples do pincel
    ok(n > 2 * disc, `o traço deveria cobrir bem mais que um disco (${n} px da máscara; um disco = ${disc})`);
    eq(await maskAt(wp.fx, wp.fy), 0, 'o início do traço continua pintado');
    await pg.click('#btnClearExcl');
    return { pxExcluidos: n, umDisco: disc };
  });
  await step('sair do modo exclusão: o toque volta a selecionar uma parede', async () => {
    await pg.click('#btnExclude');
    eq(await btnText('#btnExclude'), 'Excluir objeto');
    eq(await V('v.excludeMode'), false);
    await pg.mouse.click(wp.x, wp.y);
    await pg.waitForFunction(() => window.__vivacril.masks.hasSelection, null, { timeout: 5000 });
    eq(await V('v.masks.hasExclusions'), false, 'tocar fora do modo exclusão não pode excluir');
    await pg.click('#btnAllWalls');
    eq(await V('v.masks.hasSelection'), false);
  });

  console.log('\n[5] Calibração e luz natural');
  await step('calibração com a "folha branca" (toque numa área)', async () => {
    await pg.click('#btnCalib');
    await pg.click('.modal .pill.primary');
    const p = await wallPoint('left');
    await pg.mouse.click(p.x, p.y);
    await pg.waitForFunction(() => window.__vivacril.calibration !== null, null, { timeout: 5000 });
    return { texto: await pg.$eval('#btnCalib', (b) => b.textContent), exposicao: +(await V('v.calibration.exposure')).toFixed(2) };
  });
  await step('remover calibração', async () => {
    await pg.click('#btnCalib'); await pg.click('.modal .pill:has-text("Remover")');
    eq(await V('v.calibration'), null);
  });
  await step('luz natural: sol, declinação e pose da câmera', async () => {
    await pg.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 0, beta: 90, gamma: 0, absolute: true })));
    await pg.click('#btnSun');
    await pg.waitForSelector('.modal');
    await pg.waitForFunction(() => window.__vivacril.nl.locationProvider.location !== null, null, { timeout: 10000 });
    await pg.waitForTimeout(700);
    const s = await V('(() => { const sn = v.nl.snapshot(); return { az: sn.sun.azimuthDeg, el: sn.sun.elevationDeg, decl: sn.declination, heading: sn.pose.headingTrueDeg, wall: sn.pose.wallFacingDeg, inc: sn.daylight.incidenceDeg }; })()');
    near(s.az, 8.555, 0.5, 'azimute'); near(s.el, 66.122, 0.5, 'elevação');       // referência pysolar
    near(s.decl, -21.8069, 0.02, 'declinação');                                    // referência pygeomag (2025-03-20)
    near(s.heading, (360 + s.decl) % 360, 0.01, 'rumo verdadeiro = magnético + declinação');
    near(s.wall, (s.heading + 180) % 360, 0.01, 'parede voltada para o oposto da câmera');
    const text = await pg.$eval('.modal .body', (e) => e.textContent);
    ok(/Sol: azimute 8\.\d/.test(text) && /elevação 66\.\d/.test(text), 'diálogo sem os dados do sol: ' + text.slice(0, 200));
    return { az: +s.az.toFixed(2), el: +s.el.toFixed(2), decl: +s.decl.toFixed(2), incidencia: s.inc === null ? null : +s.inc.toFixed(1) };
  });
  await step('aplicar luz natural liga o efeito e mostra a linha ☀', async () => {
    await pg.click('.modal input[type=checkbox]');
    ok(await V('v.renderer.daylight !== null'), 'daylight não aplicado');
    const line = await pg.$eval('#sunInfo', (e) => e.textContent);
    ok(/Sol 9° N · elev 66°/.test(line), 'linha do sol inesperada: ' + line);
    return { linha: line };
  });
  await step('simular horário (03:00): sol abaixo do horizonte, sem luz natural', async () => {
    await pg.$eval('.modal input[type=range]', (e) => { e.value = '180'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await pg.waitForTimeout(700);
    const text = await pg.$eval('.modal .body', (e) => e.textContent);
    ok(/abaixo do horizonte/.test(text) && /SIMULADO/.test(text), 'texto: ' + text.slice(0, 300));
    eq(await V('v.renderer.daylight.cctKelvin'), null);
    await pg.click('.modal .pill:has-text("Voltar para agora")');
    await pg.click('.modal .pill.primary');                              // Fechar
  });
  await step('desligar luz natural', async () => {
    await pg.click('#btnSun'); await pg.waitForSelector('.modal');
    await pg.click('.modal input[type=checkbox]');
    eq(await V('v.renderer.daylight'), null);
    await pg.click('.modal .pill.primary');
  });
  await pg.screenshot({ path: `${OUT}/2-live-depois-dialogos.png` });

  console.log('\n[6] Foto e revisão');
  let reviewBefore;
  await step('obturador congela o quadro e abre a revisão', async () => {
    await pg.click('#shutter');
    await pg.waitForFunction(() => window.__vivacril.mode === 'review', null, { timeout: 5000 });
    ok(await V('v.renderer.frozen'), 'renderer não congelou');
    ok(!(await pg.$eval('#reviewBar', (e) => e.hidden)) && (await pg.$eval('#liveBar', (e) => e.hidden)), 'barras erradas');
    reviewBefore = await V('(() => { const p = v.renderer.capturePainted(); let s = 0; for (let i = 0; i < p.data.length; i += 4 * 97) s += p.data[i] + p.data[i + 1] + p.data[i + 2]; return s; })()');
  });
  await pg.screenshot({ path: `${OUT}/3-revisao.png` });
  await step('zero drift: original e pintada são do mesmo quadro (borda de fora da parede idêntica)', async () => {
    const r = await V(`(() => {
      v.renderer.refine = false;                       // o refino bilateral estende a tinta alguns pixels na borda (por design)
      const c = v.renderer.captureDual(); const o = c.original, p = c.painted, m = v.masks.smoothed, S = v.masks.size;
      const far = (mx, my) => { for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = Math.min(S - 1, Math.max(0, mx + dx)), Y = Math.min(S - 1, Math.max(0, my + dy)); if (m[Y * S + X] > 0.02) return false; } return true; };
      let maxD = 0, n = 0;
      for (let y = 0; y < o.height; y += 2) for (let x = 0; x < o.width; x += 2) {
        if (!far(Math.floor(x / o.width * S), Math.floor(y / o.height * S))) continue;
        const i = (y * o.width + x) * 4;
        maxD = Math.max(maxD, Math.abs(p.data[i] - o.data[i]), Math.abs(p.data[i + 1] - o.data[i + 1]), Math.abs(p.data[i + 2] - o.data[i + 2])); n++;
      }
      v.renderer.refine = true;
      return { maxD, n, w: o.width, h: o.height, same: o.width === p.width && o.height === p.height };
    })()`);
    ok(r.same && r.n > 1000, 'tamanhos/pixels'); ok(r.maxD <= 2, 'deriva entre original e pintada: ' + r.maxD);
    return r;
  });
  await step('trocar de cor na foto parada muda a imagem pintada', async () => {
    await pg.click('#swatches button:nth-child(8)');
    const after = await V('(() => { const p = v.renderer.capturePainted(); let s = 0; for (let i = 0; i < p.data.length; i += 4 * 97) s += p.data[i] + p.data[i + 1] + p.data[i + 2]; return s; })()');
    ok(Math.abs(after - reviewBefore) > 1000, `soma ${reviewBefore} -> ${after}`);
  });
  await step('pincel apaga a tinta e restaura', async () => {
    await pg.click('#btnBrush');
    ok(!(await pg.$eval('#brushRow', (e) => e.hidden)), 'linha do pincel deveria aparecer');
    await pg.waitForFunction(() => Math.abs(parseFloat(document.getElementById('app').style.getPropertyValue('--bottom-h')) - document.getElementById('bottom').offsetHeight) < 1, null, { timeout: 3000 });   // a barra cresceu: o ponto não pode cair sob ela
    const p = await wallPoint('right');
    await pg.click('#btnBrushSize');                                     // Pincel M -> Pincel G
    await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move(p.x + 10, p.y + 6, { steps: 4 }); await pg.mouse.up();
    const erased = await V('Array.from(v.masks.edits).filter((e) => e === -1).length');
    ok(erased > 80, 'poucos pixels apagados: ' + erased);
    await pg.click('#btnRestore');
    await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move(p.x + 10, p.y + 6, { steps: 4 }); await pg.mouse.up();
    const restored = await V('Array.from(v.masks.edits).filter((e) => e === 1).length');
    ok(restored > 80, 'poucos pixels restaurados: ' + restored);
    await pg.click('#btnBrush');
    return { apagados: erased, restaurados: restored };
  });

  console.log('\n[7] Exportar');
  const dl = async (selector) => {
    await pg.click('#btnSave');                                          // "Salvar ou enviar"
    const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.click(selector)]);
    const f = `${OUT}/${d.suggestedFilename()}`;
    await d.saveAs(f);
    return f;
  };
  let savedColor, savedMontage;
  await step('"Salvar nova cor" gera JPEG com EXIF', async () => {
    savedColor = await dl('#btnSaveColor');
    const b = fs.readFileSync(savedColor);
    eq(b[0], 0xff); eq(b[1], 0xd8);
    ok(/PINTADA/.test(savedColor), 'nome do arquivo');
    return { arquivo: path.basename(savedColor), bytes: b.length };
  });
  await step('"Salvar Antes/Depois" gera a montagem lado a lado', async () => {
    savedMontage = await dl('#btnSaveMontage');
    ok(/ANTES_DEPOIS/.test(savedMontage), 'nome do arquivo');
  });
  await step('EXIF e dimensões conferidos com PIL (parser independente)', async () => {
    const out = execSync(`python3 -I - <<'PY'
from PIL import Image
import json
r = {}
a = Image.open(${JSON.stringify(savedColor)}); ex = a.getexif()
r['desc'] = ex.get(0x010E); r['soft'] = ex.get(0x0131); r['uc'] = bytes(ex.get_ifd(0x8769).get(0x9286, b''))[8:].decode('utf-16le', 'ignore')
r['size'] = a.size
m = Image.open(${JSON.stringify(savedMontage)}); r['montage'] = m.size
print(json.dumps(r))
PY`).toString();
    const r = JSON.parse(out);
    ok(/Vivacril - /.test(r.desc) && /LRV/.test(r.desc), 'ImageDescription: ' + r.desc);
    eq(r.soft, 'Vivacril Teste de Cor');
    ok(r.uc.length > 10, 'UserComment vazio');
    eq(r.montage[0], r.size[0] * 2, 'largura da montagem = 2x');
    ok(r.montage[1] > r.size[1], 'montagem com faixa');
    return r;
  });
  await step('"Orçamento no WhatsApp" abre wa.me/5516993018137 com o texto e salva a imagem', async () => {
    const before = waRequests.length;
    const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.click('#btnWhatsApp')]);
    await pg.waitForFunction((n) => true, before);
    for (let i = 0; i < 40 && waRequests.length === before; i++) await pg.waitForTimeout(100);
    ok(waRequests.length > before, 'nenhuma abertura do WhatsApp');
    const u = new globalThis.URL(waRequests[before]);
    const phone = u.searchParams.get('phone') || u.pathname.replace('/', '');   // wa.me/<número>?text= ou api.whatsapp.com/send?phone=
    eq(phone, '5516993018137', 'número do WhatsApp');
    const text = u.searchParams.get('text');
    const linhas = text.split('\n');
    ok(/^Olá Vivacril! Testei a cor .+ da linha Arenatto Perolizado pelo app Vivacril Teste de Cor e gostaria de um orçamento\.$/.test(linhas[0]), 'abertura: ' + linhas[0]);
    ok(linhas.includes('• Superfície: parede'), 'faltou a superfície: ' + text);
    ok(linhas.includes('• Área aproximada: ____ m²'), 'faltou a área em branco: ' + text);
    ok(linhas.includes('• Produto: https://tintasvivacril.com/textura-arenato-perolizado/'), 'faltou o link da linha: ' + text);
    ok(/ANTES_DEPOIS/.test(d.suggestedFilename()), 'imagem salva: ' + d.suggestedFilename());
    ok(/salva|anexe/i.test(await pg.$eval('#banner', (b) => b.textContent)), 'faltou orientar a anexar a imagem');
    return { numero: phone, linhas: linhas.length };
  });

  console.log('\n[8] Sair da revisão e foto da galeria');
  await step('Voltar retorna ao modo ao vivo e limpa o pincel', async () => {
    await pg.click('#btnBack');
    await pg.waitForFunction(() => window.__vivacril.mode === 'live', null, { timeout: 5000 });
    eq(await V('Array.from(v.masks.edits).some((e) => e !== 0)'), false, 'edições do pincel');
    eq(await V('v.renderer.frozen'), false);
  });
  await step('"Abrir foto": a foto vira revisão, com parede pintada', async () => {
    await pg.setInputFiles('#photoInput', `${ROOT}/shared/selftest/room.jpg`);
    await pg.waitForFunction(() => window.__vivacril.mode === 'review', null, { timeout: 30000 });
    const f = await V('Array.from(v.masks.smoothed).filter((x) => x > 0.5).length / v.masks.smoothed.length');
    ok(f > 0.10 && f < 0.35, 'área de parede: ' + f);
    return { wallFraction: +f.toFixed(3) };
  });
  await pg.screenshot({ path: `${OUT}/4-foto-galeria.png` });
  await step('voltar da foto retorna à câmera', async () => {
    await pg.click('#btnBack');
    await pg.waitForFunction(() => window.__vivacril.mode === 'live', null, { timeout: 5000 });
  });

  console.log('\n[9] Robustez');
  await step('perda e restauração do contexto WebGL: o app continua desenhando', async () => {
    await pg.evaluate(() => { const gl = document.getElementById('gl').getContext('webgl2'); window.__ext = gl.getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
    await pg.waitForTimeout(300);
    await pg.evaluate(() => window.__ext.restoreContext());
    await pg.waitForTimeout(1200);
    const r = await V(`(() => { const p = v.renderer.capturePainted(); return p ? p.width : 0; })()`);
    ok(r > 0, 'sem quadro depois de restaurar');
  });
  await step('PWA: manifesto e service worker', async () => {
    const m = await pg.evaluate(async () => (await fetch('./manifest.webmanifest')).json());
    eq(m.display, 'standalone'); ok(m.icons.length >= 3);
    const sw = await pg.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); return !!reg; });
    ok(sw, 'service worker não registrado');
  });
  await step('nenhum erro de JavaScript durante todo o fluxo', async () => {
    if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
  });

  await br.close();
  console.log(`\nRESULTADO: ${pass} passaram, ${fail} falharam${fail ? ' → ' + failures.join('; ') : ''}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERRO FATAL', e.stack); process.exit(2); });
