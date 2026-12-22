/* Cabra Macho — a campanha (ver campanha.js), balcões das vilas, Respeito e Temor, volantes, recompensas e pouso. */
'use strict';

const MIS = { i: 0, phase: 'goto', d: null, ents: [], meshes: [], beam: null, legend: false, chkT: 0 };
const LAW = { wanted: false, bounty: 0, lostT: 0, spawnT: 0, recogT: 0, waves: 0, at: { x: 0, z: 0 } };
const CTX = { cur: null };
const SPAWNS = [
  { name: 'Cococi', x: 0, z: -4, yaw: 0 }, { name: 'Quixadá', x: -72, z: -57.5, yaw: HP },
  { name: 'Serra do Pereiro', x: 95, z: 86, yaw: Math.PI }, { name: 'Crato-Juazeiro', x: 95, z: -80, yaw: Math.PI }, { name: 'Missão Velha', x: -86, z: 84, yaw: 0 },
];
const townAt = p => TOWNS.find(t => Math.hypot(p.x - t.x, p.z - t.z) < t.r) || null;
const nearestOf = (list, p) => { let b = null, bd = 1e9; for (const t of list) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; b = t; } } return b; };
const placeName = s => s ? nearestOf(TOWNS, { x: s[0], z: s[1] }).name : '';
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const CUR = v => 'Rs ' + v;

/* ---------- reputação: Respeito x Temor ---------- */
function addResp(n, why) {
  const was = G.resp; G.resp = clamp(G.resp + n, 0, 100);
  if (why && Math.abs(n) >= 3) HUD.toast((n > 0 ? 'Respeito +' : 'Respeito ') + Math.round(n) + (why ? ' · ' + why : ''), 2.4);
  if (was < 50 && G.resp >= 50) HUD.card('RESPEITO', 'O sertão fala bem de você', 'Desconto de 25% nas bodegas e uma pista de graça em cada ato.', 3.5);
}
function addTemor(n, why) {
  const was = G.temor; G.temor = clamp(G.temor + n, 0, 100);
  if (why && Math.abs(n) >= 3) HUD.toast((n > 0 ? 'Temor +' : 'Temor ') + Math.round(n) + (why ? ' · ' + why : ''), 2.4);
  if (was < 50 && G.temor >= 50) HUD.card('TEMOR', 'O nome de Altivo mete medo', 'Os cabras hesitam diante de você — mas as volantes passam a caçar o seu rastro.', 3.8);
}

const BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xffb030, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false });
const BEAM_GEO = new THREE.CylinderGeometry(.35, .5, 36, 10, 1, true);
const RING_GEO = new THREE.TorusGeometry(1, .06, 6, 40);
function makeBeam(x, z, ringR = 0) {
  const g = new THREE.Group(), y = floorY(x, z); g.position.set(x, y, z);
  const b = new THREE.Mesh(BEAM_GEO, BEAM_MAT); b.position.y = 18; g.add(b);
  if (ringR) { const r = new THREE.Mesh(RING_GEO, BEAM_MAT); r.rotation.x = HP; r.scale.setScalar(ringR); r.position.y = .25; g.add(r); }
  scene.add(g); return g;
}
function mAct(a) { a.mission = true; MIS.ents.push(a); return a; }
function spawnBandits(n, r, grp, o = {}) {
  const P = PL.a.pos, out = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 18; k++) {
    const ang = CAM.yaw + Math.PI + rnd(-1.4, 1.4), d = r + rnd(-6, 6), x = P.x + Math.sin(ang) * d, z = P.z + Math.cos(ang) * d;
    if (!walkable(x, z) || townAt({ x, z })) continue;
    const a = spawnHuman('bandit', LOOKS.bandit(), x, z, Math.atan2(P.x - x, P.z - z), Object.assign({ team: 'gang', hostile: true, weapon: pick(['revolver', 'revolver', 'rifle', 'rifle', 'shotgun', 'mauser']), grp }, o));
    a.st = 'combat'; a.sub = 'move'; a.coverT = rnd(0, .8); a.lastSeen.copy(P); out.push(a); break;
  }
  return out;
}

const MLIST = []; // preenchida por campanha.js (os cinco atos)

function startDuel(d) { // corte para o terreiro: os dois frente a frente, treze passos
  const B = d.boss, P = PL.a.pos, { x, z } = d.spot; if (PL.mounted) dismount(true);
  fadeFlash(); P.set(x, floorY(x, z), z); PL.a.vel.set(0, 0, 0); PL.speed = 0; PL.lock = null;
  const yaw = Math.atan2(B.pos.x - x, B.pos.z - z); PL.h.root.rotation.y = yaw; CAM.yaw = yaw; CAM.pitch = -.04; CAM.pivY = P.y + 1.62;
  B.yawT = Math.atan2(x - B.pos.x, z - B.pos.z); B.h.root.rotation.y = B.yawT; B.h.gesture = null; B.hostile = true; B.st = 'duel';
  for (const a of d.men) { a.gest = null; a.h.gesture = null; a.yawT = Math.atan2(x - a.pos.x, z - a.pos.z); }
  G.cineLock = true; document.body.classList.add('cine'); PL.aimOn = false; IN.aimToggle = false; PL.reloading = false; setDrawn(false);
  if (PL.weapon !== 'revolver') switchWeapon('revolver');
  if (PL.mag.revolver === 0) PL.mag.revolver = Math.min(6, PL.ammo.revolver + 1);
  d.st = 'duel'; d.ph = 'wait'; d.timer = rnd(2.8, 4.6); d.hp0 = B.hp;
  HUD.card('DUELO', d.bossName || 'Chefe do bando', 'Mão longe do coldre. Quando aparecer SAQUE!, mire e atire antes dele.', 2.6, true);
}
function bossDraw(d) { // o chefe saca primeiro: tiro certeiro
  const B = d.boss; B.h.drawn = 1; B.h.updateGunVis(); B.h.aim = 1;
  const mz = B.h.muzzleWorld(_av3); actorChest(PL.a, _av4); const dir = _av4.sub(mz).normalize();
  FX.muzzle(mz, dir); FLASH.add(mz, .5); AUD.shot('revolver', mz, false); TRACER.add(mz, actorChest(PL.a, _ae), [1, .78, .45], .02, .1);
  damagePlayer(34, dir, B, 'torso'); startFight(d);
}
function startFight(d, msg) {
  d.st = 'fight'; G.cineLock = false; G.duelFire = false; document.body.classList.remove('cine');
  if (PL.sfOn && PL.sfFree) sfToggle();
  if (!IN.touch) IN.aimToggle = false;
  for (const a of [d.boss, ...d.men]) if (a.alive) { a.hostile = true; if (a.st === 'duel') a.st = 'idle'; }
  alertGroup(d.boss); if (d.men[0]) alertGroup(d.men[0]);
  if (msg) HUD.big(msg);
}

/* ---------- ciclo das missões ---------- */
function initMissions() { MIS.beam = makeBeam(0, 0, 3.2); MIS.beam.visible = false; }
function missionTarget() {
  if (MIS.i >= MLIST.length) return null;
  const m = MLIST[MIS.i];
  if (MIS.phase === 'goto') return m.start ? { x: m.start[0], z: m.start[1] } : null;
  return MIS.d ? m.target(MIS.d) : null;
}
function startMission() {
  const m = MLIST[MIS.i]; MIS.phase = 'active'; MIS.d = {}; MIS.ents = []; MIS.beam.visible = false;
  m.setup(MIS.d);
  HUD.card(`MISSÃO ${MIS.i + 1} DE ${MLIST.length}`, m.title, m.intro, 6.5, true);
}
function cleanupMission(success) {
  for (const g of MIS.meshes) { scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== BEAM_GEO && o.geometry !== RING_GEO) o.geometry.dispose(); }); }
  MIS.meshes = [];
  for (const a of MIS.ents) { if (a.removed) continue; if (success) a.mission = false; else removeActor(a); }
  MIS.ents = []; MIS.d = null; G.cineLock = false; G.duelFire = false; document.body.classList.remove('cine');
}
function completeMission() {
  const m = MLIST[MIS.i]; cleanupMission(true); G.money += 100; MIS.i++; MIS.phase = 'goto'; AUD.sting(true);
  if (MIS.i >= MLIST.length) { MIS.legend = true; showEnding(); }
  else { const n = MLIST[MIS.i]; HUD.card('ATO CUMPRIDO · +Rs 100', m.title, `Próximo ato: ${n.title}. Siga o marcador dourado até ${placeName(n.start)}.`, 5.5, true); }
  saveGame();
}
function failMission(msg) {
  const m = MLIST[MIS.i]; cleanupMission(false); AUD.sting(false);
  if (m.start) { MIS.phase = 'goto'; HUD.card('MISSÃO FALHOU', m.title, msg + ' Volte ao marcador para tentar de novo.', 4.5, true); }
  else { HUD.card('MISSÃO FALHOU', m.title, msg, 3.5, true); startMissionLater(4); }
}
function startMissionLater(s) { MIS.phase = 'wait'; MIS.waitT = s; }
function onPlayerDeath() {
  HUD.card('', 'Altivo caiu', MIS.phase === 'active' ? 'O ato vai recomeçar do último pouso.' : 'Uma rezadeira remendou você.', 3.4, true);
  AUD.sting(false); G.respawnAt = TIME.t + 3.6;
}
function doRespawn() {
  if (LAW.wanted) {
    const lost = Math.min(G.money, Math.max(G.loot, Math.round(G.money * .25)));
    G.money -= lost; G.loot = 0; LAW.wanted = false; LAW.lostT = 0; calmBanker();
    for (const a of ACT) if (a.role === 'law') removeActor(a);
    if (lost > 0) setTimeout(() => HUD.toast(`A lei confiscou $${lost}.`, 3), 1200);
  }
  for (const a of ACT.slice()) if (a.team === 'gang' && !a.mission && a.alive) removeActor(a);
  const m = MLIST[MIS.i], active = MIS.phase === 'active';
  if (active) { cleanupMission(false); if (m.start) MIS.phase = 'goto'; else startMissionLater(2.5); }
  const s = nearestOf(SPAWNS, PL.a.pos); respawnPlayer(s.x, s.z, s.yaw);
  fadeFlash();
}
function missionUpdate(dt, rdt) {
  MIS.chkT -= rdt; const chk = MIS.chk = MIS.chkT <= 0; if (chk) MIS.chkT = 2;
  if (!PL.a.alive) { if (G.respawnAt && TIME.t > G.respawnAt) { G.respawnAt = 0; doRespawn(); } return; }
  if (MIS.phase === 'wait') { MIS.waitT -= rdt; if (MIS.waitT <= 0) startMission(); }
  else if (MIS.i < MLIST.length) {
    const m = MLIST[MIS.i];
    if (MIS.phase === 'goto') {
      if (!m.start) startMission();
      else {
        MIS.beam.visible = true; MIS.beam.position.set(m.start[0], floorY(m.start[0], m.start[1]), m.start[1]);
        const P = PL.a.pos, d = Math.hypot(P.x - m.start[0], P.z - m.start[1]);
        if (d < 4.5 && !LAW.wanted) { if (m.needHorse && !PL.mounted) G.hint = 'Monte no cavalo para largar.'; else startMission(); }
      }
    } else if (MIS.phase === 'active' && MIS.d) {
      const r = m.update(MIS.d, dt, rdt);
      if (r === 'done') completeMission();
      else if (typeof r === 'string' && r.startsWith('fail:')) failMission(r.slice(5));
    }
  }
  // emboscadas na estrada depois do primeiro trabalho
  if (MIS.i >= 1 && MIS.phase === 'goto' && !LAW.wanted && !PL.room && !townAt(PL.a.pos)) {
    G.ambT -= dt; if (G.ambT <= 0) { G.ambT = rnd(170, 290); if (spawnBandits(2 + (Math.random() < .5 ? 1 : 0), 46, 'amb').length) HUD.big('Emboscada de cangaceiros!'); }
  }
  if (chk) for (const a of ACT.slice()) if (a.team === 'gang' && !a.mission && a.alive && a.dist > 170) removeActor(a);
}
function fadeFlash() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => { f.style.transition = ''; f.style.opacity = 0; }); }

/* ---------- reações aos tiros do jogador ---------- */
function onActorHurt(a, src, zone) {
  if (src !== PL.a) return; if (a.role === 'viajante' && VIVO.enc && VIVO.enc.t !== 'duelo') { crime('assault', a); addResp(-6, 'agrediu um viajante'); }
  if (a.team === 'gang' || a.team === 'law') { if (a.st === 'idle' && a.hostile) alertGroup(a); PL.sf = Math.min(100, PL.sf + 4); }
  if (a.role === 'civ' || a.role === 'pilgrim') { if (a.role === 'civ') civScare(a, PL.a.pos); crime('assault', a); addResp(-6, 'agrediu um inocente'); }
  if (a.role === 'keeper' && a.st !== 'combat' && a !== G.robBanker) { a.scareT = 6; crime('assault', a); addResp(-6, 'agrediu um comerciante'); }
  if (a.role === 'deer') deerFlee(a, PL.a.pos);
  if (a.role === 'law' && !a.hostile) crime('assault', a);
  // cangaceiro ferido pode largar a arma e se render: poupe (Respeito) ou execute (Temor)
  if (a.role === 'bandit' && !a.mission && a.alive && !a.surrender && a.hp < a.maxHp * (a.wantedMan ? .34 : .26) && Math.random() < (a.wantedMan ? .75 : .4)) {
    a.surrender = true; a.role = 'surrender'; a.hostile = false; a.st = 'idle'; a.weapon = null; a.h.equip(null, GUNS); a.h.aim = 0; a.h.gesture = 'handsUp'; a.hesT = 0;
    HUD.toast('Um cabra largou a arma e se rendeu.');
  }
  const d = MIS.d;
  if (d && d.onHurt) d.onHurt(a, src, zone);
}
function onActorKilled(a, src, zone) {
  if (src !== PL.a) { if (MIS.d && MIS.d.onKilled) MIS.d.onKilled(a, src, zone); return; }
  vivoKill(a, zone); if (a.role === 'onca') PL.sf = Math.min(100, PL.sf + 10); else if (a.role === 'criacao') { addResp(-3, 'matou criação alheia'); }
  else if (a.role === 'viajante') { if (!VIVO.enc || VIVO.enc.t !== 'duelo') { crime('murder', a); addResp(-14, 'matou um viajante'); addTemor(8); } }
  else if (a.team === 'gang') { G.kills++; PL.sf = Math.min(100, PL.sf + (zone === 'head' ? 22 : 12)); addTemor(.9); }
  else if (a.role === 'law') { crime('lawkill', a); PL.sf = Math.min(100, PL.sf + 8); addTemor(1.5); }
  else if (a.surrender) { addTemor(6, 'matou quem se rendeu'); addResp(-6); }
  else if (a === G.robBanker) { G.robBanker = null; gainLoot(1000, 'Você esvaziou o cofre.'); }
  else if (a.role === 'civ' || a.role === 'keeper') { crime('murder', a); addResp(-14, 'matou um inocente'); addTemor(8); }
  else if (a.role === 'deer') PL.sf = Math.min(100, PL.sf + 5);
  if (MIS.d && MIS.d.onKilled) MIS.d.onKilled(a, src, zone);
}
function onCombatStart(a) {
  const d = MIS.d; if (d && d.onCombat) d.onCombat(d, a);
}

/* ---------- crimes e as volantes ---------- */
function crime(kind, victim) {
  const val = { murder: 40, lawkill: 60, assault: 8, rob: 200 }[kind] || 10, p = PL.a.pos;
  let witness = kind === 'rob' || kind === 'lawkill';
  if (!witness) for (const o of ACT) if (o.alive && o !== victim && (o.role === 'civ' || o.role === 'keeper' || o.role === 'law') && o.pos.distanceTo(p) < 40) { witness = true; break; }
  if (!witness) return;
  LAW.bounty += val; LAW.lostT = 0; LAW.at.x = p.x; LAW.at.z = p.z;
  if (!LAW.wanted) { LAW.wanted = true; LAW.waves = 0; LAW.spawnT = kind === 'rob' ? 6 : 3; HUD.big('A VOLANTE VEM AÍ'); AUD.sting(false); }
}
function spawnLaw(n) {
  const P = PL.a.pos, t = nearestOf(TOWNS, P); let base = Math.atan2(t.x - P.x, t.z - P.z); if (flat(t, P) < 30) base = rnd(0, TAU);
  let made = 0;
  for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) {
    const ang = base + rnd(-.9, .9), r = rnd(42, 62), x = P.x + Math.sin(ang) * r, z = P.z + Math.cos(ang) * r;
    if (!walkable(x, z) || ROOMS.some(o => x > o.x0 - 1 && x < o.x1 + 1 && z > o.z0 - 1 && z < o.z1 + 1)) continue;
    const a = spawnHuman('law', LOOKS.deputy(), x, z, Math.atan2(P.x - x, P.z - z), { team: 'law', hostile: true, weapon: pick(['rifle', 'rifle', 'revolver', 'mauser']), hp: 110, skill: .9 });
    a.st = 'combat'; a.sub = 'move'; a.coverT = rnd(0, 1); a.lastSeen.copy(P); made++; break;
  }
  if (made) HUD.toast('Soldados da volante a caminho!');
}
function volanteHunt() { // quem impõe medo é caçado pela volante
  const P = PL.a; LAW.wanted = true; LAW.waves = 0; LAW.spawnT = 1; LAW.lostT = 0; LAW.at.x = P.pos.x; LAW.at.z = P.pos.z; HUD.big('A volante cheirou o seu rastro!'); AUD.sting(false);
}
function updateLaw(dt) {
  const P = PL.a;
  if (!LAW.wanted) {
    LAW.huntT = 0;
    if (LAW.bounty > 0 && !townAt(P.pos)) LAW.bounty = Math.max(0, LAW.bounty - 1.5 * dt); // a volante vai esquecendo o seu nome
    if (LAW.bounty > 0 && P.alive && !PL.room && townAt(P.pos)) { LAW.recogT += dt; if (LAW.recogT > 10) { LAW.recogT = 0; LAW.wanted = true; LAW.waves = 0; LAW.at.x = P.pos.x; LAW.at.z = P.pos.z; LAW.spawnT = 2; LAW.lostT = 0; HUD.big('Você foi reconhecido!'); } }
    else LAW.recogT = Math.max(0, LAW.recogT - dt);
    // Temor alto atrai patrulhas da volante
    if (G.temor >= 50 && P.alive && !PL.room && !townAt(P.pos) && MIS.phase !== 'wait' && !G.cineLock) { G.volT = (G.volT === undefined ? 200 : G.volT) - dt; if (G.volT <= 0) { G.volT = rnd(220, 320); volanteHunt(); } }
    return;
  }
  if (!P.alive) return;
  LAW.spawnT -= dt; let n = 0, seen = false;
  for (const a of ACT) if (a.role === 'law' && a.alive) { n++; if (a.sees) seen = true; }
  if (LAW.spawnT <= 0 && n < 4 && LAW.waves < 3 && flat(P.pos, LAW.at) < 150) { spawnLaw(n < 2 ? 3 : 2); LAW.waves++; LAW.spawnT = 24; }
  LAW.lostT = seen ? 0 : LAW.lostT + dt; LAW.huntT = (LAW.huntT || 0) + dt;
  if (LAW.lostT > 12 || LAW.huntT > 75) { // some da vista por 12 s, ou a caçada dura 75 s: a volante desiste
    LAW.bounty = Math.floor(LAW.bounty * .5); LAW.wanted = false; G.loot = 0; HUD.toast('A volante desistiu de você.', 3); calmBanker();
    for (const a of ACT) if (a.role === 'law' && a.alive) { a.st = 'leave'; a.hostile = false; a.cover = null; }
  }
}

/* ---------- interação: balcões, pistas, rendidos, saque ---------- */
const SHOP_LABEL = { BAR: 'Balcão da bodega', HOTEL: 'Balcão da pousada', 'ARMAZÉM': 'Balcão da venda', XERIFE: 'Mesa do delegado', BANCO: 'Guichê', BARBEARIA: 'Banquinho do barbeiro' };
function updateContext() {
  let c = null; const P = PL.a;
  if (P.alive && !PL.mounted && PL.busy <= 0 && !G.cineLock) {
    c = typeof campContext === 'function' ? campContext() : null; if (!c) c = vivoContext();
    const r = PL.room;
    if (!c && r && r.keeperA && r.keeperA.alive && r.keeperA.st !== 'combat' && Math.hypot(P.pos.x - r.counter.x, P.pos.z - r.counter.z) < 2.6)
      c = { label: SHOP_LABEL[r.type] || 'Balcão', btn: 'BALCÃO', fn: () => openShop(r) };
    if (!c) for (const a of ACT) if (a.surrender && !a.wantedMan && a.alive && flat(a.pos, P.pos) < 2.8) {
      c = { label: 'Poupar o rendido', label2: 'Executar', btn: 'POUPAR', fn: () => spareCabra(a), fn2: () => { killActor(a, _av.set(Math.sin(CAM.yaw), 0, Math.cos(CAM.yaw)), 'torso', PL.a); } }; break;
    }
    if (!c) for (const a of ACT) if (a.role === 'deer' && !a.alive && !a.skinned && a.deadT > .6 && flat(a.pos, P.pos) < 2.6) { c = { label: 'Esfolar o veado', btn: 'ESFOLAR', fn: () => skinDeer(a) }; break; }
  }
  CTX.cur = c;
  // saque automático dos corpos
  if (P.alive && !PL.mounted) for (const a of ACT) if (!a.alive && !a.looted && a.kind === 'human' && (a.team === 'gang' || a.team === 'law') && a.deadT > .8 && flat(a.pos, P.pos) < 2.2) {
    a.looted = true; const cash = 2 + (Math.random() * 8 | 0), w = a.weapon && PL.owned[a.weapon] && WEAP[a.weapon] ? a.weapon : 'revolver', n = w === 'shotgun' ? 3 : w === 'mauser' ? 4 : w === 'rifle' ? 6 : 6;
    G.money += cash; PL.ammo[w] = Math.min(w === 'revolver' ? 96 : 80, PL.ammo[w] + n);
    HUD.toast(`Saqueou o corpo: +Rs ${cash} · +${n} ${w === 'shotgun' ? 'cartuchos' : 'balas'}`); AUD.coin(); break;
  }
}
function spareCabra(a) {
  a.surrender = false; a.role = 'law'; a.team = 'civ'; a.hostile = false; a.mission = false; a.weapon = null; a.h.gesture = null;
  a.home = { x: a.pos.x + rnd(-1, 1) * 80, z: a.pos.z + 80 }; a.st = 'leave'; addResp(6, 'poupou um rendido');
  HUD.toast('"Deus lhe pague, Altivo." O cabra foge para o mato.');
}
function skinDeer(a) {
  a.skinned = true; PL.busy = 1.4; PL.h.gesture = 'skin'; PL.gestT = 1.4; PL.a.vel.set(0, 0, 0);
  PL.h.root.rotation.y = Math.atan2(a.pos.x - PL.a.pos.x, a.pos.z - PL.a.pos.z); AUD.burst(a.pos, 'bandpass', 600, .4, .3, 4);
  G.pelts++; HUD.toast(`Couro de veado guardado (${G.pelts}). A venda paga Rs 6 cada.`);
}

/* ---------- lojas ---------- */
const SHOP_WHO = {
  BAR: 'O dono limpa o balcão com um pano e espera o pedido.', HOTEL: 'A dona da pousada ajeita as redes.',
  'ARMAZÉM': 'O vendeiro cofia o bigode: "Do que precisa, cabra?"', XERIFE: 'O delegado tira as botas de cima da mesa.',
  BANCO: 'O caixa conta cédulas.', BARBEARIA: 'O barbeiro afia a navalha e mexe numa garrafada de raízes.', CAMP: 'O fogo estala. O sertão dorme de olho aberto.',
};
function openShop(r) {
  if (LAW.wanted && r.type !== 'CAMP') { HUD.toast('"Aqui não atendemos quem a volante procura!"', 2.5); return; }
  G.state = 'shop'; G.shopRoom = r; inputReset(); PL.aimOn = false; PL.lock = null;
  if (document.pointerLockElement) { G.quietUnlock = true; document.exitPointerLock(); }
  $('shopT').textContent = r.name; $('shopW').textContent = `${SHOP_WHO[r.type] || ''}${r.town ? ' — ' + r.town : ''}`;
  renderShop(); $('shop').hidden = false; setTimeout(() => { const b = document.querySelector('#shopList .it:not(:disabled)') || $('shopX'); b.focus(); }, 30);
}
function closeShop() { $('shop').hidden = true; if (G.state === 'shop') G.state = 'play'; G.shopRoom = null; TIME.last = performance.now(); IN.q.clear(); IN.firePress = false; lockMouse(); }
const disc = p => p > 0 && G.resp >= 50 ? Math.ceil(p * .75) : p;
function shopItems(r) {
  const L = [], it = (name, desc, price, can, buy, label) => L.push({ name, desc, price: r.type === 'CAMP' ? price : disc(price), can, buy, label });
  const A = PL.ammo, I = PL.items;
  switch (r.type) {
    case 'BAR':
      it('Prato feito', 'Baião de dois, carne de sol e farinha. Vida cheia.', 8, () => PL.a.hp < 100, () => { PL.a.hp = 100; HUD.toast('Barriga forrada. Vida cheia.'); });
      it('Dose de cachaça', 'Sangue nos Olhos +15, mas a mira fica bamba.', 3, () => PL.drunk < 40, () => { closeShop(); drinkShot(); });
      it('Encher o cantil', 'De graça: água de moringa.', 0, () => PL.water < 100, () => { PL.water = 100; HUD.toast('Cantil cheio.'); }, 'GRÁTIS');
      it('Prosa com o dono', G.resp >= 50 ? 'Ele gosta de você: conta tudo o que sabe do rastro.' : 'Dez réis de café e uma conversa fiada sobre o bando.', G.resp >= 50 ? 0 : 10, () => typeof campGossip === 'function', () => { closeShop(); campGossip(); });
      it('Jogar truco', 'Truco mineiro valendo Rs 20. Manilhas fixas.', 0, () => G.money >= 20, () => { closeShop(); Bodega.truco(r); }, 'JOGAR');
      it('Jogar porrinha', 'Esconda palitos e adivinhe o total. Rs 15.', 0, () => G.money >= 15, () => { closeShop(); Bodega.porrinha(r); }, 'JOGAR');
      it('Tiro ao alvo', 'Latas na parede dos fundos. Dez tiros, prêmio por pontaria.', 5, () => true, () => { closeShop(); Bodega.alvo(r); }, 'ATIRAR');
      break;
    case 'HOTEL':
      it('Rede por uma noite', 'Dorme até o amanhecer: vida cheia, sóbrio. Salva o jogo.', 15, () => true, sleepNight);
      it('Banho e água fresca', 'Cantil cheio e calor zerado.', 2, () => PL.water < 100 || PL.heat > 5, () => { PL.water = 100; PL.heat = 0; HUD.toast('Banho de cuia: fresquinho.'); });
      break;
    case 'ARMAZÉM':
      it('Carne de sol', `Cura 40 (tecla H). Você tem ${I.carne}.`, 12, () => I.carne < 6, () => { I.carne++; PL.heals = I.carne; });
      it('Rapadura', `Fôlego cheio e Sangue nos Olhos +20 (J). Você tem ${I.rapadura}.`, 4, () => I.rapadura < 8, () => { I.rapadura++; });
      it('Raiz de umbuzeiro', `Cura a sede e as feridas de uma vez (K). Você tem ${I.raiz}.`, 45, () => I.raiz < 3, () => { I.raiz++; });
      it('Balas .38 ×12', `Na reserva: ${A.revolver}.`, 4, () => A.revolver < 96, () => { A.revolver = Math.min(96, A.revolver + 12); });
      it('Balas de Winchester ×12', `Na reserva: ${A.rifle}.`, 6, () => A.rifle < 96, () => { A.rifle = Math.min(96, A.rifle + 12); });
      it('Cartuchos de Mauser ×5', `Na reserva: ${A.mauser}.`, 8, () => A.mauser < 50, () => { A.mauser = Math.min(50, A.mauser + 5); });
      it('Cartuchos cal. 12 ×8', `Na reserva: ${A.shotgun}.`, 6, () => A.shotgun < 64, () => { A.shotgun = Math.min(64, A.shotgun + 8); });
      if (G.pelts > 0) it(`Vender ${G.pelts} couro${G.pelts > 1 ? 's' : ''} de veado`, 'Rs 6 por couro.', -6 * G.pelts, () => true, () => { G.pelts = 0; });
      break;
    case 'XERIFE':
      it('Receber recompensas', `${G.kills} cabra${G.kills === 1 ? '' : 's'} abatido${G.kills === 1 ? '' : 's'} × Rs 20.`, -20 * G.kills, () => G.kills > 0, () => { G.kills = 0; });
      if (LAW.bounty > 0) it('Pagar a multa pela sua cabeça', 'Limpa seu nome com a volante.', LAW.bounty, () => true, () => { LAW.bounty = 0; HUD.toast('Seu nome está limpo.'); });
      else sheriffItems(it);
      break;
    case 'BARBEARIA':
      it('Bigode novo', 'Corta e tinge o bigode de outra cor.', 5, () => true, () => { G.must = ((G.must || 0) + 1) % MUST.length; rebuildHero(); HUD.toast('Bigode novo, homem novo.'); });
      it('Garrafada de raízes', 'Cura 30 de vida e tira a sede.', 10, () => PL.a.hp < 100 || PL.water < 100, () => { PL.a.hp = Math.min(100, PL.a.hp + 30); PL.water = 100; });
      break;
    case 'FIM': endingItems(it); break;
    case 'CAMP':
      it('Salvar o jogo', 'Risca o nome na casca do juazeiro.', 0, () => true, () => { saveGame(); HUD.toast('Jogo salvo.'); }, 'SALVAR');
      it('Assar carne de sol', `Gasta 1 carne de sol: vida cheia. Você tem ${I.carne}.`, 0, () => I.carne > 0 && PL.a.hp < 100, () => { I.carne--; PL.heals = I.carne; PL.a.hp = 100; HUD.toast('A carne chia na brasa. Vida cheia.'); }, 'ASSAR');
      it('Coar um café', 'Fôlego cheio, Sangue nos Olhos +15, cantil +30.', 0, () => G.campT <= 0, () => { PL.stamina = 100; PL.sf = Math.min(100, PL.sf + 15); PL.water = Math.min(100, PL.water + 30); G.campT = 90; HUD.toast('Café forte de panela.'); }, 'COAR');
      it('Limpar as armas', 'Cano limpo: mira mais firme por 10 minutos.', 0, () => PL.clean < 300, () => { PL.clean = 600; HUD.toast('Armas limpas e engraxadas.'); }, 'LIMPAR');
      it('Esperar até o entardecer', 'Deixa o sol baixar.', 0, () => G.tod < 16, () => { G.tod = 16.5; updateEnv(G.tod); }, 'ESPERAR');
      it('Esperar a noite passar', 'Dorme ao relento até o amanhecer.', 0, () => G.tod > 18 || G.tod < 5, () => { G.tod = 6; updateEnv(G.tod); }, 'DORMIR');
      break;
  }
  return L;
}
function openCamp() {
  const P = PL.a; if (!P.alive || G.state !== 'play' || G.cineLock) return;
  if (townAt(P.pos) || PL.room) { HUD.toast('Pouso só na caatinga, longe das vilas.'); return; }
  if (combatNear(70) || LAW.wanted) { HUD.toast('Não dá para acampar com inimigo por perto.'); return; }
  if (MIS.d && MIS.d.noCamp) { HUD.toast('Sem tempo para acampar agora!'); return; }
  if (PL.mounted) dismount(true);
  openShop({ type: 'CAMP', name: 'Pouso na Caatinga', town: '' });
}
function renderShop() {
  const r = G.shopRoom, list = $('shopList'); if (!r) return; list.textContent = '';
  for (const o of shopItems(r)) {
    const b = document.createElement('button'); b.className = 'it';
    const t = document.createElement('div'), nb = document.createElement('b'), sp = document.createElement('span'), em = document.createElement('em');
    nb.textContent = o.name; sp.textContent = o.desc; t.append(nb, sp);
    em.textContent = o.label || (o.price < 0 ? '+Rs ' + -o.price : o.price > 0 ? 'Rs ' + o.price : '');
    b.append(t, em); b.disabled = !o.buy || !o.can() || (o.price > 0 && G.money < o.price);
    b.addEventListener('click', () => { buyItem(o); if (G.state === 'shop') renderShop(); });
    list.append(b);
  }
  $('shopM').textContent = `Seu dinheiro: Rs ${G.money}` + (G.resp >= 50 && r.type !== 'CAMP' ? ' · desconto de Respeito' : '');
}
function buyItem(o) {
  if (o.price > 0 && G.money < o.price) { HUD.toast('Dinheiro curto.'); return false; }
  G.money -= o.price; if (o.price) AUD.coin(); o.buy(); saveGame(); return true;
}
function sleepNight() {
  closeShop(); G.state = 'pause'; const f = $('fade'); f.style.opacity = 1;
  setTimeout(() => {
    G.tod = 6.4; PL.a.hp = 100; PL.drunk = 0; PL.stamina = 100; PL.water = 100; PL.heat = 0; HORSE.stamina = 100; G.robbed = false; updateEnv(G.tod);
    G.state = 'play'; TIME.last = performance.now(); f.style.opacity = 0; HUD.toast('Bom dia! Vida cheia. Jogo salvo.', 3); saveGame();
  }, 1300);
}
function calmBanker() { // o caixa que reagiu ao assalto volta ao balcão
  const k = G.robBanker; G.robBanker = null; if (!k || !k.alive) return;
  k.team = 'civ'; k.hostile = false; k.st = 'idle'; k.cover = k.fixedCover = null; k.coverT = 0; k.weapon = null; k.h.equip(null, GUNS); k.h.aim = 0; k.h.gesture = null;
}
// ponto andável e plano perto de (x, z)
function findSpot(x, z, R = 12) {
  const ok = (x, z) => walkable(x, z) && groundNormal(x, z, _av).y > .82 && !ROOMS.some(o => x > o.x0 - 1 && x < o.x1 + 1 && z > o.z0 - 1 && z < o.z1 + 1);
  if (ok(x, z)) return [x, z];
  for (let r = 1.5; r <= R; r += 1.5) for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (ok(px, pz)) return [px, pz]; }
  return [x, z];
}
function gainLoot(v, msg) { G.money += v; G.loot += v; HUD.toast(`${msg} +$${v}`, 3); AUD.coin(); saveGame(); }
