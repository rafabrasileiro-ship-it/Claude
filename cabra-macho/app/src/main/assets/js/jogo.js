/* Cabra Macho — laço principal: carregamento, menus, salvamento, dia e noite, qualidade adaptativa
   e a ordem de atualização de cada quadro. */
'use strict';

const G = {
  state: 'loading', money: 500, resp: 20, temor: 0, clues: {}, ending: null, campT: 0, deposit: 0, kills: 0, pelts: 0, loot: 0, must: 0, horseCoat: 0, robbed: false, robBanker: null, tod: 16.6,
  cineLock: false, duelFire: false, god: /[?&]god/.test(location.search), sens: 1, vibe: true, quietUnlock: false, hint: null, ambT: 220,
  respawnAt: 0, shopRoom: null, sound: true, music: true, qual: 'auto', showFps: /[?&]fps/.test(location.search), saveT: 0, envT: 0, wt: 0,
  menu: null, titleSub: '', frame: 0,
};
const SAVE_KEY = 'cabramacho1';
const tick = () => new Promise(r => setTimeout(r, 0));
const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;
function loadJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function storeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* armazenamento indisponível */ } }

/* ---------- salvamento ---------- */
function saveGame() {
  if (!PL.a || G.state === 'loading' || G.state === 'title' || !PL.a.alive) return;
  const p = PL.mounted ? HORSE.a.pos : PL.a.pos;
  storeJSON(SAVE_KEY, {
    v: 3, resp: Math.round(G.resp), temor: Math.round(G.temor), clues: G.clues, ending: G.ending, items: PL.items, water: Math.round(PL.water), money: G.money, deposit: G.deposit, kills: G.kills, pelts: G.pelts, must: G.must, tod: +G.tod.toFixed(2), robbed: G.robbed,
    mis: MIS.i, heals: PL.heals, owned: PL.owned, ammo: PL.ammo, mag: PL.mag, weapon: PL.weapon, bounty: LAW.bounty, sf: Math.round(PL.sf),
    x: +p.x.toFixed(1), z: +p.z.toFixed(1), yaw: +CAM.yaw.toFixed(2),
  });
}
function saveOpts() { storeJSON(SAVE_KEY + 'o', { sound: G.sound, music: G.music, qual: G.qual, sens: G.sens, vibe: G.vibe }); }
function loadOpts() {
  const o = loadJSON(SAVE_KEY + 'o'); if (!o) return;
  G.sound = o.sound !== false; G.music = o.music !== false; G.vibe = o.vibe !== false; G.sens = num(o.sens, 1);
  G.qual = o.qual === 0 || o.qual === 1 || o.qual === 2 ? o.qual : 'auto';
}
function applyOpts() { AUD.setVolume(G.sound ? .8 : 0); AUD.setMusic(G.music ? .5 : 0); }

// estado de uma partida nova (também usado antes de carregar um jogo salvo)
function resetRun() {
  if (MIS.d) cleanupMission(false);
  MIS.i = 0; MIS.phase = 'goto'; MIS.legend = false; MIS.waitT = 0; if (MIS.beam) MIS.beam.visible = false;
  calmBanker();
  for (const a of ACT.slice()) if (a.team === 'gang' || a.role === 'law') removeActor(a);
  Object.assign(LAW, { wanted: false, bounty: 0, lostT: 0, spawnT: 0, recogT: 0 });
  Object.assign(G, { money: 500, resp: 20, temor: 0, clues: {}, ending: null, deposit: 0, kills: 0, pelts: 0, loot: 0, must: 0, robbed: false, tod: 16.6, ambT: 220, respawnAt: 0, cineLock: false, duelFire: false, saveT: 0 });
  if (PL.sfOn) endSN(); trackerOff(); if (PL.mounted) dismount(true);
  Object.assign(PL, { weapon: 'revolver', heals: 2, sf: 100, water: 100, heat: 0, marks: [], volley: null, tracker: 0, trackCd: 0, clean: 0, drunk: 0, stamina: 100, exhausted: false, reloading: false, aimOn: false, aim: 0, lock: null, busy: 0, hurtT: 9, cool: 0 });
  PL.items = { carne: 2, rapadura: 3, raiz: 1 }; PL.heals = 2;
  PL.owned = { rifle: true, revolver: true, mauser: true, shotgun: true, peixeira: true }; PL.mag = { rifle: 12, revolver: 6, mauser: 5, shotgun: 2, peixeira: 0 }; PL.ammo = { rifle: 48, revolver: 36, mauser: 20, shotgun: 16, peixeira: 0 };
  Object.assign(HORSE, { stamina: 100, tired: false, calling: false, speed: 0 });
  document.body.classList.remove('cine', 'sf'); inputReset(); HUD.hideCard();
}
function applySave(s) {
  resetRun();
  G.money = num(s.money, 500); G.resp = num(s.resp, 20); G.temor = num(s.temor, 0); G.clues = s.clues && typeof s.clues === 'object' ? s.clues : {}; G.ending = s.ending || null;
  if (s.items) PL.items = { carne: num(s.items.carne, 2) | 0, rapadura: num(s.items.rapadura, 3) | 0, raiz: num(s.items.raiz, 1) | 0 }; PL.water = clamp(num(s.water, 100), 0, 100); G.deposit = num(s.deposit, 0); G.kills = num(s.kills, 0); G.pelts = num(s.pelts, 0); G.must = num(s.must, 0) | 0;
  G.tod = num(s.tod, 16.6) % 24; G.robbed = !!s.robbed;
  MIS.i = clamp(num(s.mis, 0) | 0, 0, MLIST.length); MIS.legend = MIS.i >= MLIST.length;
  PL.heals = PL.items.carne; PL.sf = clamp(num(s.sf, 100), 0, 100); LAW.bounty = num(s.bounty, 0);
  for (const w of WEAP_ORDER) {
    if (s.owned) PL.owned[w] = !!s.owned[w];
    if (s.ammo) PL.ammo[w] = clamp(num(s.ammo[w], PL.ammo[w]) | 0, 0, 120);
    if (s.mag) PL.mag[w] = clamp(num(s.mag[w], PL.mag[w]) | 0, 0, WEAP[w].mag);
  }
  for (const w of WEAP_ORDER) PL.owned[w] = true; PL.weapon = PL.owned[s.weapon] ? s.weapon : 'revolver';
  rebuildHero();
  let x = num(s.x, 0), z = num(s.z, -4); if (!walkable(x, z)) { x = 0; z = -4; }
  respawnPlayer(x, z, num(s.yaw, 0)); updateEnv(G.tod);
}
function freshStart() { resetRun(); rebuildHero(); respawnPlayer(0, -4, 0); updateEnv(G.tod); }

/* ---------- qualidade adaptativa ---------- */
const QUAL = {
  level: 2, mobile: false, acc: -2, n: 0, raised: false,
  init() {
    this.mobile = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
    this.apply(G.qual === 'auto' ? (this.mobile ? 1 : 2) : G.qual);
  },
  apply(l) {
    this.level = l; const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(l === 2 ? Math.min(dpr, this.mobile ? 1.6 : 2) : l === 1 ? Math.min(dpr, this.mobile ? 1.2 : 1.25) : Math.min(dpr, .85));
    renderer.setSize(innerWidth, innerHeight, false);
    const sz = l === 2 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    const ext = l === 0 ? 26 : l === 1 ? 32 : 40; Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext }); sun.shadow.camera.updateProjectionMatrix();
    if (GRASS) for (const m of GRASS) { if (m.userData.full === undefined) m.userData.full = m.count; m.count = Math.floor(m.userData.full * [.3, .65, 1][l]); }
    // no leve, só personagens e objetos soltos fazem sombra; no médio a sombra é refeita em quadros alternados
    for (const m of STATIC_CASTERS) m.castShadow = l > 0;
    renderer.shadowMap.autoUpdate = l === 2; renderer.shadowMap.needsUpdate = true;
    document.body.classList.toggle('q0', l === 0);
    this.acc = -2; this.n = 0;
  },
  sample(rdt) {
    if (G.qual !== 'auto') return;
    this.acc += rdt; if (this.acc <= 0) return; this.n++;
    if (this.acc < 3) return;
    const fps = this.n / this.acc; this.acc = 0; this.n = 0;
    if (fps < 38 && this.level > 0) this.apply(this.level - 1);
    else if (fps > 58 && this.level < 2 && !this.raised && !this.mobile) { this.raised = true; this.apply(this.level + 1); }
  },
};

/* ---------- menus ---------- */
const QUAL_NAME = { auto: 'automático', 0: 'leve', 1: 'médio', 2: 'alto' };
function optLabel(k) {
  if (k === 'sound') return 'Som: ' + (G.sound ? 'ligado' : 'desligado');
  if (k === 'music') return 'Música: ' + (G.music ? 'ligada' : 'desligada');
  if (k === 'qual') return 'Gráficos: ' + QUAL_NAME[G.qual];
  if (k === 'sens') return 'Sensibilidade: ' + G.sens.toFixed(1).replace('.', ',') + '×';
  return 'Vibração: ' + (G.vibe ? 'ligada' : 'desligada');
}
function pauseSummary() {
  const m = MIS.i < MLIST.length ? `Ato ${MIS.i + 1} de ${MLIST.length}: ${MLIST[MIS.i].title}` : 'Rastro encerrado';
  return `<b>Pausado</b> · ${m}<br>Rs ${G.money} · Respeito ${Math.round(G.resp)} · Temor ${Math.round(G.temor)} · couros ${G.pelts} · recompensas a receber: ${G.kills}` +
    (LAW.bounty ? ` · <span class="w">sua cabeça vale Rs ${LAW.bounty}</span>` : '');
}
function showMenu(kind) {
  G.menu = kind; const box = $('menuBtns'); box.textContent = ''; $('help').hidden = false;
  const add = (label, fn, cls) => {
    const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls;
    b.addEventListener('click', e => { e.stopPropagation(); AUD.init(); fn(b); }); box.append(b); return b;
  };
  if (kind === 'title') {
    const save = loadJSON(SAVE_KEY);
    if (save) { add('Continuar', () => startGame(save), 'main'); add('Novo jogo', confirmNew); }
    else add('Jogar', () => startGame(null), 'main');
    $('menuSub').textContent = G.titleSub;
  } else {
    add('Continuar', resumeGame, 'main'); add('Novo jogo', confirmNew);
    $('menuSub').innerHTML = pauseSummary();
  }
  add('Controles', () => { $('help').hidden = !$('help').hidden; });
  add(optLabel('sound'), b => { G.sound = !G.sound; applyOpts(); b.textContent = optLabel('sound'); saveOpts(); });
  add(optLabel('music'), b => { G.music = !G.music; applyOpts(); b.textContent = optLabel('music'); saveOpts(); });
  add(optLabel('qual'), b => {
    const L = ['auto', 0, 1, 2]; G.qual = L[(L.indexOf(G.qual) + 1) % L.length];
    QUAL.apply(G.qual === 'auto' ? QUAL.level : G.qual); b.textContent = optLabel('qual'); saveOpts();
    if (G.state === 'pause') { renderer.render(scene, camera); }
  });
  add(optLabel('sens'), b => { const L = [.6, .8, 1, 1.3, 1.7], i = L.findIndex(v => Math.abs(v - G.sens) < .01); G.sens = L[(i + 1) % L.length]; b.textContent = optLabel('sens'); saveOpts(); });
  if (QUAL.mobile) add(optLabel('vibe'), b => { G.vibe = !G.vibe; b.textContent = optLabel('vibe'); saveOpts(); if (G.vibe) vibrate(30); });
  const menu = $('menu'); menu.hidden = false; menu.classList.toggle('pause', kind === 'pause'); document.body.classList.add('nohud');
  const bm = $('bigmap'); if (kind === 'pause') HUD.drawBigMap(bm); else bm.hidden = true;
  setTimeout(() => { const f = box.querySelector('button'); if (f && !IN.touch) f.focus({ preventScroll: true }); }, 60);
}
function hideMenu() { $('menu').hidden = true; document.body.classList.remove('nohud'); G.menu = null; }
function confirmNew(b) {
  if (b.dataset.sure) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* sem armazenamento */ } startGame(null); return; }
  b.dataset.sure = '1'; b.textContent = 'Apagar o jogo salvo? Toque de novo'; b.classList.add('warn');
  setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Novo jogo'; b.classList.remove('warn'); } }, 3500);
}
function lockMouse() {
  if (IN.touch || !document.body.classList.contains('desk')) return;
  const c = renderer.domElement; if (c.requestPointerLock) try { const r = c.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* o clique na tela trava depois */ }
}
function startGame(save) {
  hideMenu(); applyOpts();
  if (save) applySave(save); else freshStart();
  G.state = 'play'; QUAL.acc = -2; TIME.last = performance.now(); IN.q.clear();
  if (!save) {
    HUD.card('SERTÃO DO CEARÁ · 1922', 'Cabra Macho', 'Altivo Feitosa voltou ao Inhamuns e achou a casa em cinzas. O bando de Lampião levou o que era seu. Agora só resta o rastro.', 6, true);
    MIS.phase = 'wait'; MIS.waitT = 6;
  } else HUD.toast('Jogo carregado.', 2);
  lockMouse();
}
function pauseGame() {
  if (G.state !== 'play') return;
  G.state = 'pause'; inputReset(); IN.q.clear();
  if (document.pointerLockElement) { G.quietUnlock = true; document.exitPointerLock(); }
  saveGame();
  if (AUD.ctx && AUD.ctx.state === 'running') AUD.ctx.suspend().catch(() => {});
  showMenu('pause');
}
function resumeGame() {
  hideMenu(); G.state = 'play'; IN.q.clear(); IN.firePress = false; TIME.last = performance.now(); QUAL.acc = -1; AUD.init(); lockMouse();
}

/* ---------- quadro a quadro ---------- */
function step(rdt) {
  TIME.t += rdt; const dt = rdt * TIME.scale;
  inputFrame();
  if (IN.q.has('pause')) { inputEndFrame(); pauseGame(); return; }
  playerActions(dt, rdt);
  updatePlayerMove(dt);
  updateHorse(dt);
  updateRoom();
  PL.h.update(dt);
  updateActors(dt, PL.a.pos);
  if (typeof campPost === 'function') campPost(dt, rdt);
  updateCamera(rdt);
  computeAim();
  missionUpdate(dt, rdt); updateLaw(dt); updateContext();
  // um dia inteiro leva meia hora de jogo
  G.tod = (G.tod + dt / 75) % 24; G.envT -= rdt; if (G.envT <= 0) { G.envT = .25; updateEnv(G.tod); }
  G.wt += dt; followShadow(PL.h.root.position); updateFX(dt, PL.a.pos); updateAmbient(dt, G.wt, PL.a.pos);
  AUD.setListener(camera.position, CAM.yaw); AUD.ambient(rdt, ENV.night, PL.mounted ? HORSE.speed : PL.speed, !!PL.room);
  AUD.musicTick(rdt, combatNear(90) ? 2 : PL.mounted && HORSE.speed > 6 ? 1 : 0);
  G.saveT += rdt; if (G.saveT > 25) { G.saveT = 0; if (PL.a.alive && !LAW.wanted && MIS.phase !== 'active') saveGame(); }
  HUD.update(rdt);
  inputEndFrame();
}
// tela de título: o mundo vivo atrás do menu, câmera em travelling lento
function titleStep(rdt) {
  TIME.t += rdt; G.wt += rdt; const t = TIME.t;
  updateActors(rdt, PL.a.pos); PL.h.lookYaw = Math.sin(t * .3) * .35; PL.h.update(rdt); HORSE.q.update(rdt);
  const a = 2.62 + Math.sin(t * .05) * .22, r = 6.6 - Math.sin(t * .08) * .6;
  camera.position.set(1.6 + Math.sin(a) * r, 1.55 + Math.sin(t * .11) * .15, -3.2 + Math.cos(a) * r);
  camera.fov = 50; camera.updateProjectionMatrix(); camera.lookAt(-.4, 1.45, -3.3);
  followShadow(PL.a.pos); updateFX(rdt, PL.a.pos); updateAmbient(rdt, G.wt, PL.a.pos);
  AUD.setListener(camera.position, 0); AUD.ambient(rdt, ENV.night, 0, false); AUD.musicTick(rdt, 0);
  inputEndFrame();
}
function frame(now) {
  requestAnimationFrame(frame);
  let rdt = (now - TIME.last) / 1000; TIME.last = now; if (!(rdt > 0)) rdt = 0; if (rdt > .05) rdt = .05;
  if (G.state === 'play') { step(rdt); if (G.state === 'play') QUAL.sample(rdt); if (QUAL.level < 2) renderer.shadowMap.needsUpdate = QUAL.level === 0 || (G.frame++ & 1) === 0; renderer.render(scene, camera); }
  else if (G.state === 'title') { titleStep(rdt); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); }
  else inputEndFrame();
}

/* ---------- tela, vida do app e ajustes ---------- */
function resize() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false);
  if (G.state === 'pause' || G.state === 'shop') renderer.render(scene, camera);
  if (G.state === 'pause') HUD.drawBigMap($('bigmap'));
}
function fillGrain() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), d = x.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); $('grain').style.backgroundImage = `url(${c.toDataURL()})`;
}
window.pvPause = () => { if (G.state === 'play') pauseGame(); else saveGame(); if (AUD.ctx && AUD.ctx.state === 'running') AUD.ctx.suspend().catch(() => {}); };
window.pvBack = () => {
  if (G.state === 'shop') { closeShop(); return true; }
  if (G.state === 'play') { pauseGame(); return true; }
  if (G.state === 'pause') { resumeGame(); return true; }
  return false;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) window.pvPause(); });
window.addEventListener('pagehide', saveGame);
window.addEventListener('resize', resize);
window.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (G.state === 'shop' && (e.code === 'Escape' || e.code === 'KeyF' || e.code === 'KeyP')) { e.preventDefault(); closeShop(); }
  else if (G.state === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); resumeGame(); }
});
$('shopX').addEventListener('click', () => closeShop());
$('anyway').addEventListener('click', () => { $('rot').style.display = 'none'; });

async function boot() {
  const bar = document.querySelector('#loadBar b'), txt = $('loadTxt');
  const prog = (p, t) => { bar.style.width = Math.round(p * 100) + '%'; if (t) txt.textContent = t; };
  G.titleSub = $('menuSub').textContent; loadOpts();
  if (!matchMedia('(pointer:coarse)').matches) document.body.classList.add('desk');
  fillGrain(); QUAL.init();
  try {
    await buildWorld(prog);
    prog(.92, 'Chamando os moradores...'); await tick();
    spawnPopulation(); createPlayer(0, -4, 0); createHorse(3, -2, 0); initMissions();
    prog(.95, 'Desenhando o mapa...'); await tick();
    if (document.fonts && document.fonts.load) await Promise.race([document.fonts.load('20px Rye'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
    HUD.init(); initInput(); QUAL.apply(QUAL.level); updateEnv(G.tod = 17.4);
    prog(.98, 'Selando o cavalo...'); await tick();
    renderer.compile(scene, camera);
  } catch (e) {
    txt.textContent = 'Não foi possível carregar o jogo: ' + e.message; console.error(e); return;
  }
  prog(1, 'Pronto.');
  G.state = 'title'; showMenu('title');
  const L = $('loading'); L.style.transition = 'opacity .8s'; L.style.opacity = 0; setTimeout(() => { L.hidden = true; }, 850);
  TIME.last = performance.now(); requestAnimationFrame(frame);
}
boot();
