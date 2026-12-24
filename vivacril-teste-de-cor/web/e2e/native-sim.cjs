// Roda o app "como se" estivesse dentro do Capacitor (Android e iOS) simulando a ponte nativa, para testar o caminho
// de JavaScript que só existe nos apps: salvar na galeria, WhatsApp, e-mail, compartilhar e o botão Voltar.
// Uso: NODE_PATH=$(npm root -g) node web/e2e/native-sim.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const URL = process.env.URL || 'http://127.0.0.1:4173/?e2e';
const OUT = process.env.OUT || '/tmp/vivacril-e2e';
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(`${OUT}/room.y4m`)) execSync(`ffmpeg -y -loglevel error -loop 1 -framerate 15 -t 2 -i ${ROOT}/shared/selftest/room.jpg -vf scale=640:480 -pix_fmt yuv420p ${OUT}/room.y4m`);

let pass = 0, fail = 0;
async function step(name, fn) {
  try { const d = await fn(); pass++; console.log('  ✔', name, d !== undefined ? JSON.stringify(d) : ''); }
  catch (e) { fail++; console.log('  ✘', name, '\n      ', String(e.message).split('\n')[0].slice(0, 400)); }
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m || 'falhou'); };

// Ponte simulada: cabeçalhos dos plugins (como o nativo injeta) + nativePromise/nativeCallback que registram as chamadas.
const bridgeScript = (platform) => `
  (() => {
    window.__native = { calls: [], callbacks: {} };
    ${platform === 'android' ? 'window.androidBridge = { postMessage() {} };' : 'window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };'}
    const prom = (names) => names.map((n) => ({ name: n, rtype: 'promise' }));
    window.Capacitor = {
      PluginHeaders: [
        { name: 'VivacrilGallery', methods: prom(['save', 'send']) },
        { name: 'Media', methods: prom(['savePhoto', 'getAlbums', 'createAlbum']) },
        { name: 'Filesystem', methods: prom(['writeFile']) },
        { name: 'Share', methods: prom(['share', 'canShare']) },
        { name: 'StatusBar', methods: prom(['setStyle', 'setBackgroundColor', 'hide', 'show']) },
        { name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }, ...prom(['exitApp'])] },
      ],
      nativePromise: (plugin, method, options) => {
        window.__native.calls.push({ plugin, method, options });
        if (plugin === 'Filesystem' && method === 'writeFile') return Promise.resolve({ uri: 'file:///cache/' + options.path });
        return Promise.resolve({});
      },
      nativeCallback: (plugin, method, options, cb) => {
        window.__native.calls.push({ plugin, method, options });
        window.__native.callbacks[plugin + '.' + options.eventName] = cb;
        return Promise.resolve('cb1');
      },
    };
  })();`;

async function run(platform) {
  console.log(`\n=== Simulação do app ${platform.toUpperCase()} (ponte Capacitor simulada) ===`);
  const br = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${OUT}/room.y4m`,
      '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await br.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    permissions: ['camera', 'geolocation'], geolocation: { latitude: -23.55, longitude: -46.63 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo',
  });
  const waRequests = [];
  await ctx.route(/(wa\.me|whatsapp\.com)/, (r) => { waRequests.push(r.request().url()); r.abort(); });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.addInitScript(bridgeScript(platform));
  await pg.goto(URL);
  const calls = (plugin, method) => pg.evaluate(([p, m]) => window.__native.calls.filter((c) => c.plugin === p && c.method === m), [plugin, method]);
  const V = (expr) => pg.evaluate(`(() => { const v = window.__vivacril; return (${expr}); })()`);

  await step('Capacitor detecta a plataforma e o app registra o botão Voltar e a barra de status', async () => {
    eq(await pg.evaluate(() => window.Capacitor.getPlatform()), platform);
    await pg.waitForFunction(() => window.__native.callbacks['App.backButton'], null, { timeout: 10000 });
    ok((await calls('StatusBar', 'setStyle')).length >= 1, 'StatusBar.setStyle não chamado');
    if (platform === 'android') ok((await calls('StatusBar', 'setBackgroundColor')).length >= 1, 'setBackgroundColor');
  });

  await pg.waitForFunction(() => document.getElementById('loadMsg').hidden, null, { timeout: 90000 });
  await pg.click('#btnStart');
  await pg.waitForFunction(() => window.__vivacril && window.__vivacril.mode === 'live', null, { timeout: 30000 });
  await pg.waitForFunction(() => window.__vivacril.masks.smoothed !== null, null, { timeout: 30000 });
  await pg.click('#chips button:has-text("Cimento Queimado")');

  const waitCalls = async (plugin, method, n) => { for (let i = 0; i < 40 && (await calls(plugin, method)).length < n; i++) await pg.waitForTimeout(50); return (await calls(plugin, method)).length; };
  await step('Tela cheia: esconde a barra de status do sistema; Sair e o botão Voltar do sistema a restauram', async () => {
    await pg.click('#btnFull');
    eq(await V('v.fullscreen'), true); eq(await waitCalls('StatusBar', 'hide', 1), 1, 'StatusBar.hide ao entrar');
    await pg.evaluate(() => window.__native.callbacks['App.backButton']({}));        // Voltar do sistema: sai da tela cheia, não do app
    eq(await V('v.fullscreen'), false); eq(await waitCalls('StatusBar', 'show', 1), 1, 'StatusBar.show ao sair');
    eq((await calls('App', 'exitApp')).length, 0, 'não deveria sair do app');
    await pg.click('#btnFull'); await pg.click('#btnExitFull');
    eq(await waitCalls('StatusBar', 'hide', 2), 2); eq(await waitCalls('StatusBar', 'show', 2), 2);
    eq(await V('v.fullscreen'), false);
  });

  const photoSaves = platform === 'android' ? () => calls('VivacrilGallery', 'save') : () => calls('Media', 'savePhoto');
  let first;
  await step('foto: salva ORIGINAL e PINTADA automaticamente na galeria (mesmo quadro)', async () => {
    await pg.click('#shutter');
    await pg.waitForFunction(() => window.__vivacril.mode === 'review');
    for (let i = 0; i < 150 && (await photoSaves()).length < 2; i++) await pg.waitForTimeout(100);
    const saves = await photoSaves();
    eq(saves.length, 2, 'número de gravações');
    first = saves;
    if (platform === 'android') {
      ok(/^Vivacril_\d{8}_\d{6}_ORIGINAL\.jpg$/.test(saves[0].options.fileName), saves[0].options.fileName);
      ok(/^Vivacril_\d{8}_\d{6}_PINTADA_.+\.jpg$/.test(saves[1].options.fileName), saves[1].options.fileName);
      eq(saves[0].options.album, 'Vivacril Teste de Cor');
      const b = Buffer.from(saves[1].options.data, 'base64');
      eq(b[0], 0xff); eq(b[1], 0xd8);
      fs.writeFileSync(`${OUT}/sim-android-pintada.jpg`, b);
    } else {
      ok(saves.every((s) => s.options.path.startsWith('data:image/jpeg;base64,')), 'data URL');
      ok(!('albumIdentifier' in saves[0].options), 'iOS salva no rolo da câmera (permissão só de adição)');
    }
    return { gravacoes: saves.length };
  });
  if (platform === 'android') {
    await step('EXIF da imagem enviada ao plugin tem a linha e a cor (PIL)', async () => {
      const r = JSON.parse(execSync(`python3 -I -c "
from PIL import Image; import json
e = Image.open('${OUT}/sim-android-pintada.jpg').getexif()
print(json.dumps({'d': e.get(0x010E), 's': e.get(0x0131)}))"`).toString());
      ok(/Cimento Queimado/.test(r.d) && /LRV/.test(r.d), r.d); eq(r.s, 'Vivacril Teste de Cor');
      return r;
    });
  }

  await step('Orçamento no WhatsApp: ' + (platform === 'android' ? 'abre a conversa do número com a imagem (plugin)' : 'salva a imagem e abre wa.me com o texto'), async () => {
    const before = waRequests.length;
    await pg.click('#btnWhatsApp');
    if (platform === 'android') {
      for (let i = 0; i < 50 && (await calls('VivacrilGallery', 'send')).length < 1; i++) await pg.waitForTimeout(100);
      const send = (await calls('VivacrilGallery', 'send'))[0];
      ok(send, 'plugin send não chamado');
      eq(send.options.target, 'whatsapp'); eq(send.options.phone, '5516993018137');
      ok(/Testei a cor .+ da linha Cimento Queimado/.test(send.options.text), send.options.text);
      ok(/• Superfície: parede/.test(send.options.text) && /• Área aproximada: ____ m²/.test(send.options.text), send.options.text);
      ok(send.options.text.includes('• Produto: https://tintasvivacril.com/cimento-queimado/'), send.options.text);
      eq(Buffer.from(send.options.data, 'base64')[0], 0xff);
      eq(waRequests.length, before, 'no Android não deve abrir wa.me (usa o intent com a imagem)');
    } else {
      for (let i = 0; i < 60 && waRequests.length === before; i++) await pg.waitForTimeout(100);
      ok(waRequests.length > before, 'wa.me não aberto');
      const u = new globalThis.URL(waRequests[before]);
      eq(u.pathname.replace('/', '') || u.searchParams.get('phone'), '5516993018137');
      const txt = u.searchParams.get('text') || '';
      ok(/Testei a cor .+ da linha Cimento Queimado/.test(txt) && /• Área aproximada: ____ m²/.test(txt) && txt.includes('• Produto: https://tintasvivacril.com/cimento-queimado/'), txt);
      ok((await calls('Media', 'savePhoto')).length >= 3, 'a imagem do orçamento deveria ter sido salva');
      ok(/anexe|clipe/i.test(await pg.$eval('#banner', (b) => b.textContent)), 'orientação de anexar');
    }
  });
  await step('E-mail para vendas@amx.ind.br', async () => {
    await pg.click('#btnSave'); await pg.click('#btnEmail');
    if (platform === 'android') {
      for (let i = 0; i < 50 && (await calls('VivacrilGallery', 'send')).length < 2; i++) await pg.waitForTimeout(100);
      const send = (await calls('VivacrilGallery', 'send'))[1];
      eq(send.options.target, 'email'); eq(send.options.email, 'vendas@amx.ind.br'); ok(/Orçamento/.test(send.options.subject));
    } else {
      for (let i = 0; i < 50 && (await calls('Share', 'share')).length < 1; i++) await pg.waitForTimeout(100);
      const sh = (await calls('Share', 'share'))[0];
      ok(sh.options.files && sh.options.files[0].startsWith('file:///cache/compartilhar/'), 'arquivo compartilhado');
      ok(/Orçamento/.test(sh.options.title));
    }
  });
  await step('"Enviar…" abre a folha de compartilhar com a imagem e o texto', async () => {
    const n0 = (await calls('Share', 'share')).length;
    await pg.click('#btnSave'); await pg.click('#btnShare');
    for (let i = 0; i < 50 && (await calls('Share', 'share')).length <= n0; i++) await pg.waitForTimeout(100);
    const all = await calls('Share', 'share');
    ok(all.length > n0, 'Share.share não chamado');
    const sh = all[all.length - 1];
    ok(sh.options.files.length === 1 && /Olá Vivacril/.test(sh.options.text), JSON.stringify(sh.options).slice(0, 200));
    ok(/• Superfície: parede/.test(sh.options.text) && sh.options.text.includes('cimento-queimado'), sh.options.text);
    ok((await calls('Filesystem', 'writeFile')).length >= 1, 'Filesystem.writeFile');
  });
  await step('botão Voltar do sistema: sai da revisão (e fecha o diálogo antes, se houver)', async () => {
    await pg.click('#btnBack');                                    // sai da revisão
    await pg.waitForFunction(() => window.__vivacril.mode === 'live');
    await pg.click('#btnSun'); await pg.waitForSelector('.modal');
    await pg.evaluate(() => window.__native.callbacks['App.backButton']({}));        // Android: voltar fecha o diálogo
    await pg.waitForSelector('.modal', { state: 'detached', timeout: 3000 });
    await pg.click('#shutter'); await pg.waitForFunction(() => window.__vivacril.mode === 'review');
    await pg.click('#btnFullReview'); eq(await V('v.fullscreen'), true);
    await pg.evaluate(() => window.__native.callbacks['App.backButton']({}));        // voltar em tela cheia (revisão) = só sair da tela cheia
    eq(await V('v.fullscreen'), false); eq(await V('v.mode'), 'review');
    await pg.evaluate(() => window.__native.callbacks['App.backButton']({}));        // voltar na revisão = fechar a revisão
    await pg.waitForFunction(() => window.__vivacril.mode === 'live', null, { timeout: 3000 });
    const exits = await calls('App', 'exitApp');
    eq(exits.length, 0, 'não deveria sair do app');
    await pg.evaluate(() => window.__native.callbacks['App.backButton']({}));        // voltar ao vivo = sair do app
    for (let i = 0; i < 20 && (await calls('App', 'exitApp')).length < 1; i++) await pg.waitForTimeout(100);
    eq((await calls('App', 'exitApp')).length, 1, 'exitApp');
  });
  await step('nenhum erro de JavaScript', async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(' | ')); });
  await br.close();
}

(async () => {
  await run('android');
  await run('ios');
  console.log(`\nRESULTADO: ${pass} passaram, ${fail} falharam`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERRO FATAL', e.stack); process.exit(2); });
