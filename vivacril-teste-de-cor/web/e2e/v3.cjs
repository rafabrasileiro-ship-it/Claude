// Ponta a ponta das novidades da v3 (Chromium, foto da galeria): alta definição, uma cor por superfície, comparar, meus testes e zoom.
// Uso: NODE_PATH=$(npm root -g) node web/e2e/v3.cjs   (build em dist-web servido em :4173, como o e2e.cjs)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const URL = process.env.URL || 'http://127.0.0.1:4173/?e2e';
const OUT = process.env.OUT || '/tmp/vivacril-e2e';
const PHOTO = process.env.PHOTO || `${ROOT}/shared/selftest/room.jpg`;
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
async function step(name, fn) {
  try { const d = await fn(); pass++; console.log('  ✔', name, d !== undefined ? JSON.stringify(d) : ''); }
  catch (e) { fail++; console.log('  ✘', name, '\n      ', String(e.message).split('\n')[0].slice(0, 300)); }
}
const ok = (c, m) => { if (!c) throw new Error(m || 'falhou'); };
const eq = (a, b, m) => ok(a === b, `${m || ''} esperado ${b}, veio ${a}`);

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await br.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'pt-BR', acceptDownloads: true });
  const pg = await ctx.newPage(), errors = [], wa = [];
  await ctx.route(/(wa\.me|whatsapp\.com)/, (r) => { wa.push(r.request().url()); r.abort(); });
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|GPU stall/.test(m.text())) errors.push(m.text()); });
  const V = (e) => pg.evaluate(`(() => { const v = window.__vivacril; return (${e}); })()`);
  const open = async () => { await pg.goto(URL); await pg.waitForFunction(() => document.getElementById('loadMsg').hidden, null, { timeout: 90000 }); };
  const review = () => pg.waitForFunction(() => window.__vivacril.mode === 'review', null, { timeout: 30000 });
  const hd = () => pg.waitForFunction(() => window.__vivacril.still && document.getElementById('refining').hidden, null, { timeout: 60000 });
  const visible = (sel) => pg.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return !e.hidden && r.width > 0 && r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.height >= 48; });
  /** média RGB da imagem pintada nos pontos de uma superfície */
  const mean = (share) => V(`(() => { const p = v.renderer.capturePainted(), m = v.masks, r = m.render([1,0,0,0,1,0,0,0,1]).slice(), S = m.size, s = [0, 0, 0]; let n = 0;
    for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x += 4) { const i = y * S + x; if (r[i] < 250 || !(${share})) continue; const j = (Math.floor(y / S * p.height) * p.width + Math.floor(x / S * p.width)) * 4; for (let c = 0; c < 3; c++) s[c] += p.data[j + c]; n++; }
    return { n, rgb: s.map((q) => Math.round(q / Math.max(1, n))) }; })()`);
  const pick = async (name) => { await pg.click('#btnAll'); await pg.fill('.sheet-search', name); await pg.click('.tile >> nth=0'); };
  const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

  console.log('\n[1] Foto em alta definição');
  await open();
  await step('360 px: Começar e "Usar uma foto da galeria" visíveis sem rolar', async () => { ok(await visible('#btnStart')); ok(await visible('#btnOpenPhoto')); });
  await step('a foto abre com a máscara rápida e depois troca para a de 512x512, mantendo o retoque feito antes', async () => {
    await pg.evaluate(() => { const s = window.__vivacril.segmenter, f = s.refineStill.bind(s); s.refineStill = async (...a) => { await new Promise((r) => { window.__go = r; }); return f(...a); }; });
    await pg.setInputFiles('#photoInput', PHOTO); await review();
    eq(await V('v.masks.size'), 128); ok(await pg.$eval('#refining', (e) => !e.hidden), 'aviso "Ajustando as bordas"');
    await V('v.masks.brush(0.5, 0.5, 0.05, true)');
    await pg.evaluate(() => window.__go()); await hd();
    eq(await V('v.masks.size'), 512); eq(await V('v.masks.render([1,0,0,0,1,0,0,0,1])[256 * 512 + 256]'), 255, 'retoque');
    await V('v.masks.clearEdits()');
  });
  await step('360 px: todos os botões da revisão cabem na tela', async () => { for (const s of ['#btnBack', '#btnSurfReview', '#btnBrush', '#btnFullReview', '#btnCompare', '#btnSave', '#btnWhatsApp']) ok(await visible(s), s); });

  console.log('\n[2] Uma cor por superfície');
  await step('marcar o piso na revisão abre as abas e pinta o piso com a mesma cor', async () => {
    await pick('Goiaba');
    await pg.click('#btnSurfReview'); await pg.locator('.modal label', { hasText: 'Piso' }).locator('input').check(); await pg.click('.modal .pill.primary');
    await pg.waitForFunction(() => window.__vivacril.masks.shares, null, { timeout: 20000 });
    eq(await pg.$$eval('#surfTabs button', (l) => l.map((b) => b.textContent).join('|')), 'Parede|Piso');
    ok((await mean('m.shares.floor[i] > 0.8')).n > 200, 'piso pintado');
  });
  let wall, floor;
  await step('a cor escolhida na aba Piso muda só o piso', async () => {
    const w0 = await mean('m.shares.floor[i] < 0.1'), f0 = await mean('m.shares.floor[i] > 0.9');
    await pg.click('[data-surf=floor]'); await pick('Verde Musgo');
    wall = await mean('m.shares.floor[i] < 0.1'); floor = await mean('m.shares.floor[i] > 0.9');
    ok(dist(w0.rgb, wall.rgb) < 3, `a parede mudou ${w0.rgb} -> ${wall.rgb}`); ok(dist(f0.rgb, floor.rgb) > 15, `o piso não mudou ${f0.rgb} -> ${floor.rgb}`);
    return { parede: wall.rgb, piso: floor.rgb };
  });
  await step('voltar à aba Parede mostra a cor dela no seletor', async () => { await pg.click('[data-surf=wall]'); eq(await pg.textContent('#colorName'), 'Goiaba'); });
  await step('o orçamento lista a cor de cada superfície', async () => {
    await pg.click('#btnWhatsApp'); for (let i = 0; i < 80 && !wa.length; i++) await pg.waitForTimeout(100);
    const t = new globalThis.URL(wa[0]).searchParams.get('text'); ok(/• Parede: Goiaba \(.+\)\n• Piso: Verde Musgo/.test(t), t);
  });
  await pg.screenshot({ path: `${OUT}/v3-superficies.png` });

  console.log('\n[3] Comparar cores');
  await step('abre com 4 cores diferentes; a atual está marcada', async () => {
    await pg.click('#btnCompare'); await pg.waitForSelector('.cmp-cell');
    const names = await pg.$$eval('.cmp-tx b', (l) => l.map((b) => b.textContent)); eq(names.length, 4); eq(new Set(names).size, 4);
    eq(await pg.textContent('.cmp-cell.on .cmp-tx b'), 'Goiaba');
    const px = await pg.$$eval('.cmp-img canvas', (l) => l.map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 388) s += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7; return s; }));
    eq(new Set(px).size, 4, 'as imagens são diferentes'); return names;
  });
  await step('Trocar põe outra cor no lugar; a repetida é recusada', async () => {
    await pg.click('.cmp-cell >> nth=3 >> .pill'); await pg.fill('.sheet-search', 'Marfim'); await pg.click('.tile >> nth=0');
    eq(await pg.textContent('.cmp-cell >> nth=3 >> .cmp-tx b'), 'Marfim');
    await pg.click('.cmp-cell >> nth=2 >> .pill'); await pg.fill('.sheet-search', 'Marfim'); await pg.click('.tile >> nth=0');
    ok((await pg.textContent('.cmp-cell >> nth=2 >> .cmp-tx b')) !== 'Marfim');
  });
  await pg.screenshot({ path: `${OUT}/v3-comparar.png` });
  await step('Salvar gera uma imagem com as 4', async () => {
    const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#cmpSave')]); const f = `${OUT}/${d.suggestedFilename()}`; await d.saveAs(f);
    ok(/COMPARACAO\.jpg$/.test(f)); ok(fs.statSync(f).size > 20000); return fs.statSync(f).size;
  });
  await step('comparar não altera a pintura atual, e tocar numa imagem fica com a cor', async () => {
    ok(dist((await mean('m.shares.floor[i] < 0.1')).rgb, wall.rgb) < 1.5, 'a pintura mudou só por comparar');
    await pg.click('.cmp-img >> nth=3'); ok(await pg.$eval('#compare', (e) => e.hidden)); eq(await pg.textContent('#colorName'), 'Marfim');
  });

  console.log('\n[4] Zoom');
  const cdp = await ctx.newCDPSession(pg);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await step('pinça com dois dedos aproxima, sem mexer na divisória nem pintar', async () => {
    const split = await V('v.renderer.splitX');
    await touch('touchStart', [[160, 250]]); await touch('touchStart', [[160, 250], [200, 250]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[160 - 8 * i, 250], [200 + 8 * i, 250]]);
    await touch('touchEnd', []);
    const z = await V('v.renderer.zoom.s'); ok(z > 2.5, 'zoom ' + z); eq(await V('v.renderer.splitX'), split); ok(await visible('#btnZoomOut'), 'botão Tirar zoom');
    return +z.toFixed(2);
  });
  await step('com zoom, o pincel apaga exatamente sob o dedo', async () => {
    await pg.click('#btnBrush'); await pg.waitForTimeout(150);
    await pg.mouse.click(100, 260); await pg.waitForTimeout(100);
    const r = await V(`(() => { const e = v.masks.edits, S = v.masks.size; let x = 0, y = 0, n = 0; for (let i = 0; i < e.length; i++) if (e[i] === -1) { x += i % S; y += Math.floor(i / S); n++; }
      const c = v.renderer.viewCrop(), g = document.getElementById('gestures').getBoundingClientRect(); return { n, x: x / n / S, y: y / n / S, ex: c[2] + 100 / g.width * c[0], ey: c[3] + 260 / g.height * c[1] }; })()`);
    ok(r.n > 50 && Math.abs(r.x - r.ex) < 0.01 && Math.abs(r.y - r.ey) < 0.01, JSON.stringify(r));
    await pg.click('#btnBrush');
  });
  await step('"Tirar zoom" volta à foto inteira', async () => { await pg.click('#btnZoomOut'); eq(await V('v.renderer.zoom.s'), 1); ok(await pg.$eval('#btnZoomOut', (e) => e.hidden)); });

  console.log('\n[5] Meus testes');
  let before;
  await step('fechar guarda; depois de recarregar a página o teste reabre com cores, retoques e imagem iguais', async () => {
    before = { rgb: (await mean('true')).rgb, erased: await V('v.masks.edits.filter((e) => e === -1).length') };
    await pg.click('#btnBack'); await pg.waitForSelector('#startTests .test img');
    await open(); await pg.waitForSelector('#startTests .test img');
    await pg.click('#startTests .test >> nth=0'); await review(); await pg.waitForTimeout(300);
    eq(await pg.$$eval('#surfTabs button', (l) => l.length), 2); eq(await V('v.paints.map.floor.color.name'), 'Verde Musgo'); eq(await V('v.paints.map.wall.color.name'), 'Marfim');
    const now = await mean('true'); ok(dist(now.rgb, before.rgb) < 3, `${before.rgb} -> ${now.rgb}`);
    eq(await V('v.masks.edits.filter((e) => e === -1).length'), before.erased);
    return { rgb: now.rgb, apagados: before.erased };
  });
  await step('reaberto, mudar as superfícies relê a foto', async () => {
    await pg.click('#btnSurfReview'); await pg.locator('.modal label', { hasText: 'Piso' }).locator('input').uncheck(); await pg.click('.modal .pill.primary');
    await pg.waitForFunction(() => !window.__vivacril.masks.shares && document.getElementById('refining').hidden, null, { timeout: 60000 });
    ok(await pg.$eval('#surfTabs', (e) => e.hidden)); eq(await V('v.masks.size'), 512);
  });
  await step('continuar um teste regrava o mesmo; "Apagar testes" remove', async () => {
    await pg.click('#btnBack'); await pg.waitForTimeout(800);
    await pg.click('#startTests .more'); await pg.waitForSelector('.tests .test');
    eq(await pg.$$eval('.tests .test', (l) => l.length), 1);
    await pg.screenshot({ path: `${OUT}/v3-fotos.png` });
    await pg.click('#btnEditTests'); await pg.click('.tests .test'); await pg.waitForSelector('.tests .sheet-empty');
    eq(await pg.evaluate(() => window.__vivacril.store.list().then((l) => l.length)), 0);
  });
  await step('nenhum erro de JavaScript', async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(' | ')); });
  await br.close();
  console.log(`\nRESULTADO: ${pass} passaram, ${fail} falharam`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERRO FATAL', e.stack); process.exit(2); });
