/* Poeira Vermelha — os cinco trabalhos, balcões das lojas, banco, recompensas, crimes e a lei. */
'use strict';

const MIS = { i: 0, phase: 'goto', d: null, ents: [], meshes: [], beam: null, legend: false, chkT: 0 };
const LAW = { wanted: false, bounty: 0, lostT: 0, spawnT: 0, recogT: 0, waves: 0, at: { x: 0, z: 0 } };
const CTX = { cur: null };
const SACKS = [[-132, 98], [-56, 104], [-118, 58], [-97, 110]];
const RACE = [[-30, 70], [-62, 0], [-40, -50], [34, -60], [70, 0], [36, 52]];
const SPAWNS = [
  { name: 'Encruzilhada', x: 0, z: -4, yaw: 0 }, { name: 'Porto Sereno', x: -72, z: -57.5, yaw: HP },
  { name: 'Serra Branca', x: 95, z: 86, yaw: Math.PI }, { name: 'San Isidro', x: 95, z: -86, yaw: Math.PI }, { name: 'Mina Funda', x: -95, z: 76, yaw: 0 },
];
const townAt = p => TOWNS.find(t => Math.hypot(p.x - t.x, p.z - t.z) < t.r) || null;
const nearestOf = (list, p) => { let b = null, bd = 1e9; for (const t of list) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; b = t; } } return b; };
const placeName = s => s ? nearestOf(TOWNS, { x: s[0], z: s[1] }).name : '';
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- objetos das missões ---------- */
const SACK_GEO = (() => {
  const b = new Batch();
  b.add(unitGeo('sph:10:8'), mtx(0, .28, 0, 0, 0, 0, .55, .55, .5), lin(0xb89a6a), {});
  b.add(unitGeo('cyl:0.5:0.6:8'), mtx(0, .6, 0, 0, 0, 0, .16, .16, .16), lin(0x9a7a4a), {});
  b.add(unitGeo('cyl:0.5:0.5:8'), mtx(0, .52, 0, 0, 0, 0, .21, .05, .21), lin(0x5a3a22), {});
  b.add(unitGeo('dod'), mtx(.13, .5, .1, .4, .3, 0, .15, .13, .15), lin(0xffc928), { ao: false });
  b.add(unitGeo('dod'), mtx(-.1, .05, .26, .2, .9, 0, .12, .1, .12), lin(0xffd84a), { ao: false });
  return b.geometry();
})();
const BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xffb030, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false });
const BEAM_GEO = new THREE.CylinderGeometry(.35, .5, 36, 10, 1, true);
const RING_GEO = new THREE.TorusGeometry(1, .06, 6, 40);
function makeBeam(x, z, ringR = 0) {
  const g = new THREE.Group(), y = floorY(x, z); g.position.set(x, y, z);
  const b = new THREE.Mesh(BEAM_GEO, BEAM_MAT); b.position.y = 18; g.add(b);
  if (ringR) { const r = new THREE.Mesh(RING_GEO, BEAM_MAT); r.rotation.x = HP; r.scale.setScalar(ringR); r.position.y = .25; g.add(r); }
  scene.add(g); return g;
}
function makeSack(x, z) {
  const g = makeBeam(x, z), m = new THREE.Mesh(SACK_GEO, MAT.plain); m.castShadow = true; g.add(m);
  MIS.meshes.push(g); return { g, x, z, got: false };
}
function makeFlag(x, z, i) {
  const g = makeBeam(x, z, 6.5);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, 4.4, 6), new THREE.MeshLambertMaterial({ color: 0x5a3a22 })); pole.position.y = 2.2; pole.castShadow = true; g.add(pole);
  const cg = new THREE.PlaneGeometry(1.4, .85, 7, 1); cg.translate(.7, 0, 0);
  const cloth = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ color: i % 2 ? 0xe0b020 : 0xa8241a, side: THREE.DoubleSide })); cloth.position.y = 3.9; cloth.castShadow = true; g.add(cloth);
  g.userData.cloth = cloth; g.visible = false; MIS.meshes.push(g); return g;
}
function waveFlag(g, t) {
  const p = g.userData.cloth.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 4.5 - t * 7 + g.position.x) * .1 * x); }
  p.needsUpdate = true;
}
function mAct(a) { a.mission = true; MIS.ents.push(a); return a; }
function spawnBandits(n, r, grp, o = {}) {
  const P = PL.a.pos, out = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 18; k++) {
    const ang = CAM.yaw + Math.PI + rnd(-1.4, 1.4), d = r + rnd(-6, 6), x = P.x + Math.sin(ang) * d, z = P.z + Math.cos(ang) * d;
    if (!walkable(x, z) || townAt({ x, z })) continue;
    const a = spawnHuman('bandit', LOOKS.bandit(), x, z, Math.atan2(P.x - x, P.z - z), Object.assign({ team: 'gang', hostile: true, weapon: pick(['revolver', 'revolver', 'rifle', 'shotgun']), grp }, o));
    a.st = 'combat'; a.sub = 'move'; a.coverT = rnd(0, .8); a.lastSeen.copy(P); out.push(a); break;
  }
  return out;
}

/* ---------- os cinco trabalhos ---------- */
const MLIST = [
  {
    title: 'Caçada', start: null,
    intro: 'O armazém de Encruzilhada paga bem por couro. Uma manada pasta no bosque a oeste da cidade: abata três veados e tire as peles.',
    setup(d) { d.pelts = 0; for (let i = 0; i < 4; i++) { const [x, z] = herdSpot(HERDS[0], 14); mAct(spawnDeer(x, z, i === 0)); } },
    text(d) { return `Abata e esfole veados · peles <b>${d.pelts}/3</b>`; },
    target(d) {
      const P = PL.a.pos; let best = null, bd = 1e9;
      for (const a of ACT) if (a.role === 'deer' && (a.alive || !a.skinned)) { const dd = flat(a.pos, P) + (a.alive ? 0 : -40); if (dd < bd) { bd = dd; best = a.pos; } }
      return best && flat(best, P) < 90 ? best : HERDS[0];
    },
    update(d) {
      if (d.pelts >= 3) return 'done';
      if (MIS.chk) { // sempre há veados suficientes na manada
        let n = 0; for (const a of ACT) if (a.role === 'deer' && a.alive && Math.hypot(a.pos.x - HERDS[0].x, a.pos.z - HERDS[0].z) < 110) n++;
        if (n < 3 - d.pelts + 1 && flat(PL.a.pos, HERDS[0]) > 60) { const [x, z] = herdSpot(HERDS[0], 14); mAct(spawnDeer(x, z, false)); }
      }
    },
  },
  {
    title: 'Ouro perdido', start: [-95, 80],
    intro: 'Na Taverna da Mina, um garimpeiro jura que perdeu quatro sacos de ouro quando fugia de um desmoronamento. Ache-os nos arredores de Mina Funda antes que outros achem.',
    setup(d) { d.got = 0; d.amb = false; d.sacks = SACKS.map(([x, z]) => { const [sx, sz] = findSpot(x, z); return makeSack(sx, sz); }); },
    text(d) { return `Recupere os sacos de ouro · <b>${d.got}/4</b>`; },
    target(d) { const P = PL.a.pos; return nearestOf(d.sacks.filter(s => !s.got), P); },
    update(d, dt) {
      const P = PL.a.pos;
      for (const s of d.sacks) {
        if (s.got) continue; s.g.children[1].rotation.y += dt * 1.2;
        if (Math.hypot(P.x - s.x, P.z - s.z) < 2 && PL.a.alive) { s.got = true; s.g.visible = false; d.got++; AUD.coin(); HUD.toast(`Saco de ouro ${d.got}/4`); }
      }
      if (d.got >= 2 && !d.amb) { d.amb = true; for (const a of spawnBandits(3, 42, 'm2')) mAct(a); HUD.big('Garimpeiros armados querem o ouro!'); }
      if (d.got >= 4) return 'done';
    },
  },
  {
    title: 'Tiroteio', start: [5.5, 6],
    intro: 'O xerife de Encruzilhada pede ajuda: cinco homens do bando do Cascavel acamparam no cânion a oeste e atacam as diligências. Acabe com eles.',
    setup(d) {
      const c = CAMPS.bando; d.band = [];
      for (const [dx, dz, g, w] of [[-1.2, 1, 'sit', 'revolver'], [1.3, .9, 'sit', 'rifle'], [0, -1.4, 'talk', 'revolver'], [7, 3, null, 'rifle'], [-8, -1, 'talk', 'shotgun']])
        d.band.push(mAct(spawnHuman('bandit', LOOKS.bandit(), c.x + dx, c.z + dz, Math.atan2(-dx, -dz), { team: 'gang', hostile: true, weapon: w, grp: 'm3', gest: g })));
    },
    text(d) { return `Derrote os bandidos do acampamento · <b>${d.band.filter(a => !a.alive).length}/5</b>`; },
    target(d) { const P = PL.a.pos, c = CAMPS.bando; if (flat(P, c) > 45) return c; const al = d.band.filter(a => a.alive); return al.length ? nearestOf(al.map(a => a.pos), P) : null; },
    update(d) { if (d.band.every(a => !a.alive)) return 'done'; },
  },
  {
    title: 'Corrida', start: [0, 40], needHorse: true,
    intro: 'Aposta no estábulo: dar a volta em Encruzilhada passando pelas seis bandeiras em menos de 70 segundos. Só vale montado.',
    setup(d) { d.flags = RACE.map(([x, z], i) => makeFlag(x, z, i)); d.next = 0; d.time = 70; d.cd = 3.2; d.go = false; d.off = 0; d.flags[0].visible = true; },
    text(d) { return d.go ? `Bandeira <b>${d.next + 1}/6</b> · <b>${Math.max(0, d.time).toFixed(1)} s</b>` : 'Prepare-se para largar...'; },
    target(d) { return d.flags[d.next] ? d.flags[d.next].position : null; },
    update(d, dt, rdt) {
      for (const f of d.flags) if (f.visible) waveFlag(f, TIME.t);
      if (!d.go) {
        const a = Math.ceil(d.cd); d.cd -= rdt; const b = Math.ceil(d.cd);
        if (b !== a && b > 0) { HUD.big(String(b)); AUD.click(1, 1200); }
        if (d.cd <= 0) { d.go = true; HUD.big('JÁ!'); AUD.shot('revolver', null, true); }
        return;
      }
      d.time -= rdt;
      const f = d.flags[d.next], hp = PL.mounted ? HORSE.a.pos : PL.a.pos;
      if (f && PL.mounted && Math.hypot(hp.x - f.position.x, hp.z - f.position.z) < 7) {
        f.visible = false; d.next++; AUD.coin();
        if (d.next >= d.flags.length) return 'done';
        d.flags[d.next].visible = true; HUD.toast(`Bandeira ${d.next}/6 · faltam ${d.time.toFixed(0)} s`);
      }
      if (d.time <= 0) return 'fail:O tempo acabou.';
      d.off = PL.mounted ? 0 : d.off + rdt; if (d.off > 8) return 'fail:Você largou o cavalo no meio da corrida.';
    },
  },
  {
    title: 'Duelo', start: [-76, -51],
    intro: 'O xerife de Porto Sereno descobriu o esconderijo do bando: o Rancho Queimado, ao norte da cidade. O Cascavel espera no terreiro, cercado de capangas.',
    setup(d) {
      const c = CAMPS.rancho, [bx, bz] = findSpot(c.x, c.z - 6, 4);
      d.spot = { x: bx, z: bz - 13 };
      d.boss = mAct(spawnHuman('boss', LOOKS.boss, bx, bz, Math.PI, { team: 'gang', weapon: 'revolver', hp: 260, grp: 'm5b', skill: .55 }));
      d.men = [[-6, 2.5, null, 'rifle'], [6, 2.5, null, 'revolver'], [11, 12, 'talk', 'shotgun'], [-9, 6, 'talk', 'revolver']].map(([dx, dz, g, w]) => {
        const [x, z] = findSpot(bx + dx, bz + dz, 4);
        return mAct(spawnHuman('bandit', LOOKS.bandit(), x, z, g ? rnd(0, TAU) : Math.PI, { team: 'gang', weapon: w, grp: 'm5', gest: g }));
      });
      d.st = 'approach'; d.since = TIME.t;
    },
    text(d) {
      if (d.st === 'approach') return 'Vá ao Rancho Queimado e enfrente o Cascavel';
      if (d.st === 'duel') return '<b>Duelo</b> · espere o sinal';
      return `Derrote o Cascavel e os capangas · <b>${[d.boss, ...d.men].filter(a => !a.alive).length}/5</b>`;
    },
    target(d) { return d.st === 'approach' ? d.boss.pos : nearestOf([d.boss, ...d.men].filter(a => a.alive).map(a => a.pos), PL.a.pos); },
    update(d, dt, rdt) {
      const P = PL.a.pos, B = d.boss;
      if (d.st === 'approach') {
        const near = flat(P, B.pos);
        if ([B, ...d.men].some(a => a.hp < a.maxHp) || (PL.lastShot > d.since && near < 70)) return void startFight(d, 'Sem duelo, então!');
        if (near < 32 && PL.a.alive) startDuel(d);
      } else if (d.st === 'duel') {
        B.h.root.rotation.y = B.yawT; d.timer -= rdt;
        if (d.ph === 'wait') {
          if (IN.firePress) { HUD.big('Cedo demais!'); bossDraw(d); return; }
          if (d.timer <= 0) { d.ph = 'draw'; d.timer = 1.7; HUD.big('SAQUE!'); AUD.cock(); sfToggle(true); G.duelFire = true; IN.aimToggle = true; }
        } else if (B.hp < d.hp0) { HUD.big('Mais rápido que o Cascavel!'); startFight(d); }
        else if (d.timer <= 0) bossDraw(d);
      } else if (!B.alive && d.men.every(a => !a.alive)) return 'done';
    },
  },
];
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
  HUD.card('DUELO', 'O Cascavel', 'Mão longe do coldre. Quando aparecer SAQUE!, mire e atire antes dele.', 2.6, true);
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
  for (const g of MIS.meshes) { scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== SACK_GEO && o.geometry !== BEAM_GEO && o.geometry !== RING_GEO) o.geometry.dispose(); }); }
  MIS.meshes = [];
  for (const a of MIS.ents) { if (a.removed) continue; if (success) a.mission = false; else removeActor(a); }
  MIS.ents = []; MIS.d = null; G.cineLock = false; G.duelFire = false; document.body.classList.remove('cine');
}
function completeMission() {
  const m = MLIST[MIS.i]; cleanupMission(true); G.money += 25; MIS.i++; MIS.phase = 'goto'; AUD.sting(true);
  if (MIS.i >= MLIST.length) { MIS.legend = true; HUD.card('FIM DA HISTÓRIA', 'Lenda do Oeste', 'Você completou as cinco missões. O território é seu para cavalgar — cuidado com as emboscadas na estrada.', 7, true); }
  else { const n = MLIST[MIS.i]; HUD.card('MISSÃO CUMPRIDA · +$25', m.title, `Próximo trabalho: ${n.title}, em ${placeName(n.start)}. Siga o marcador dourado.`, 5, true); }
  saveGame();
}
function failMission(msg) {
  const m = MLIST[MIS.i]; cleanupMission(false); AUD.sting(false);
  if (m.start) { MIS.phase = 'goto'; HUD.card('MISSÃO FALHOU', m.title, msg + ' Volte ao marcador para tentar de novo.', 4.5, true); }
  else { HUD.card('MISSÃO FALHOU', m.title, msg, 3.5, true); startMissionLater(4); }
}
function startMissionLater(s) { MIS.phase = 'wait'; MIS.waitT = s; }
function onPlayerDeath() {
  HUD.card('', 'Você caiu', MIS.phase === 'active' ? 'O trabalho vai recomeçar.' : 'O doutor da cidade remendou você.', 3.4, true);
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
  if (MIS.i >= 1 && MIS.phase !== 'active' && !LAW.wanted && !PL.room && !townAt(PL.a.pos)) {
    G.ambT -= dt; if (G.ambT <= 0) { G.ambT = rnd(170, 290); if (spawnBandits(2 + (Math.random() < .5 ? 1 : 0), 46, 'amb').length) HUD.big('Emboscada!'); }
  }
  if (chk) for (const a of ACT.slice()) if (a.team === 'gang' && !a.mission && a.alive && a.dist > 170) removeActor(a);
}
function fadeFlash() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => { f.style.transition = ''; f.style.opacity = 0; }); }

/* ---------- reações aos tiros do jogador ---------- */
function onActorHurt(a, src, zone) {
  if (src !== PL.a) return;
  if (a.team === 'gang' || a.team === 'law') { if (a.st === 'idle' && a.hostile) alertGroup(a); PL.sf = Math.min(100, PL.sf + 4); }
  if (a.role === 'civ') { civScare(a, PL.a.pos); crime('assault', a); }
  if (a.role === 'keeper' && a.st !== 'combat' && a !== G.robBanker) { a.scareT = 6; crime('assault', a); }
  if (a.role === 'deer') deerFlee(a, PL.a.pos);
  if (a.role === 'law' && !a.hostile) crime('assault', a);
  const d = MIS.d; // no duelo, quem acerta primeiro decide: na cabeça mata, no corpo deixa o chefe por um fio
  if (d && d.st === 'duel' && a === d.boss) { a.hp = Math.min(a.hp, zone === 'head' ? 0 : a.maxHp * .3); if (a.hp <= 0) killActor(a, _av.set(Math.sin(a.yawT + Math.PI), 0, Math.cos(a.yawT + Math.PI)), zone, src); }
}
function onActorKilled(a, src, zone) {
  if (src !== PL.a) return;
  if (a.team === 'gang') { G.kills++; PL.sf = Math.min(100, PL.sf + (zone === 'head' ? 22 : 12)); }
  else if (a.role === 'law') { crime('lawkill', a); PL.sf = Math.min(100, PL.sf + 8); }
  else if (a === G.robBanker) { G.robBanker = null; gainLoot(1000, 'Você esvaziou o cofre.'); }
  else if (a.role === 'civ' || a.role === 'keeper') crime('murder', a);
  else if (a.role === 'deer') PL.sf = Math.min(100, PL.sf + 5);
}
function onCombatStart() {
  const d = MIS.d; if (d && MIS.i === 4 && d.st === 'approach') startFight(d, 'Sem duelo, então!');
}

/* ---------- crimes e a lei ---------- */
function crime(kind, victim) {
  const val = { murder: 40, lawkill: 60, assault: 8, rob: 200 }[kind] || 10, p = PL.a.pos;
  let witness = kind === 'rob' || kind === 'lawkill';
  if (!witness) for (const o of ACT) if (o.alive && o !== victim && (o.role === 'civ' || o.role === 'keeper' || o.role === 'law') && o.pos.distanceTo(p) < 40) { witness = true; break; }
  if (!witness) return;
  LAW.bounty += val; LAW.lostT = 0; LAW.at.x = p.x; LAW.at.z = p.z;
  if (!LAW.wanted) { LAW.wanted = true; LAW.waves = 0; LAW.spawnT = kind === 'rob' ? 6 : 3; HUD.big('PROCURADO'); AUD.sting(false); }
}
function spawnLaw(n) {
  const P = PL.a.pos, t = nearestOf(TOWNS, P); let base = Math.atan2(t.x - P.x, t.z - P.z); if (flat(t, P) < 30) base = rnd(0, TAU);
  let made = 0;
  for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) {
    const ang = base + rnd(-.9, .9), r = rnd(42, 62), x = P.x + Math.sin(ang) * r, z = P.z + Math.cos(ang) * r;
    if (!walkable(x, z) || ROOMS.some(o => x > o.x0 - 1 && x < o.x1 + 1 && z > o.z0 - 1 && z < o.z1 + 1)) continue;
    const a = spawnHuman('law', LOOKS.deputy(), x, z, Math.atan2(P.x - x, P.z - z), { team: 'law', hostile: true, weapon: pick(['rifle', 'revolver', 'revolver', 'shotgun']), hp: 110, skill: .9 });
    a.st = 'combat'; a.sub = 'move'; a.coverT = rnd(0, 1); a.lastSeen.copy(P); made++; break;
  }
  if (made) HUD.toast('Homens da lei a caminho!');
}
function updateLaw(dt) {
  const P = PL.a;
  if (!LAW.wanted) {
    if (LAW.bounty > 0 && P.alive && !PL.room && townAt(P.pos)) { LAW.recogT += dt; if (LAW.recogT > 10) { LAW.recogT = 0; LAW.wanted = true; LAW.waves = 0; LAW.at.x = P.pos.x; LAW.at.z = P.pos.z; LAW.spawnT = 2; LAW.lostT = 0; HUD.big('Você foi reconhecido!'); } }
    else LAW.recogT = Math.max(0, LAW.recogT - dt);
    return;
  }
  if (!P.alive) return;
  LAW.spawnT -= dt; let n = 0, seen = false;
  for (const a of ACT) if (a.role === 'law' && a.alive) { n++; if (a.sees) seen = true; }
  // reforços só na área do crime: quem foge para longe só precisa sumir da vista
  if (LAW.spawnT <= 0 && n < 4 && LAW.waves < 3 && flat(P.pos, LAW.at) < 150) { spawnLaw(n < 2 ? 3 : 2); LAW.waves++; LAW.spawnT = 24; }
  LAW.lostT = seen ? 0 : LAW.lostT + dt;
  if (LAW.lostT > 25) {
    LAW.wanted = false; G.loot = 0; HUD.toast('Você despistou a lei.', 3); calmBanker();
    for (const a of ACT) if (a.role === 'law' && a.alive) { a.st = 'leave'; a.hostile = false; a.cover = null; }
  }
}

/* ---------- interação: balcões, esfolar, saquear ---------- */
const SHOP_LABEL = { BAR: 'Balcão do bar', HOTEL: 'Recepção do hotel', 'ARMAZÉM': 'Balcão do armazém', XERIFE: 'Mesa do xerife', BANCO: 'Guichê do banco', BARBEARIA: 'Cadeira do barbeiro' };
function updateContext() {
  let c = null; const P = PL.a;
  if (P.alive && !PL.mounted && PL.busy <= 0 && !G.cineLock) {
    const r = PL.room;
    if (r && r.keeperA && r.keeperA.alive && r.keeperA.st !== 'combat' && Math.hypot(P.pos.x - r.counter.x, P.pos.z - r.counter.z) < 2.6)
      c = { label: SHOP_LABEL[r.type] || 'Balcão', btn: 'BALCÃO', fn: () => openShop(r) };
    if (!c) for (const a of ACT) if (a.role === 'deer' && !a.alive && !a.skinned && a.deadT > .6 && flat(a.pos, P.pos) < 2.6) { c = { label: 'Esfolar o veado', btn: 'ESFOLAR', fn: () => skinDeer(a) }; break; }
  }
  CTX.cur = c;
  // saque automático dos corpos
  if (P.alive && !PL.mounted) for (const a of ACT) if (!a.alive && !a.looted && a.kind === 'human' && (a.team === 'gang' || a.team === 'law') && a.deadT > .8 && flat(a.pos, P.pos) < 2.2) {
    a.looted = true; const cash = 1 + (Math.random() * 5 | 0), w = a.weapon && PL.owned[a.weapon] ? a.weapon : 'revolver', n = w === 'shotgun' ? 3 : w === 'rifle' ? 5 : 6;
    G.money += cash; PL.ammo[w] = Math.min(w === 'revolver' ? 96 : 80, PL.ammo[w] + n);
    HUD.toast(`Saqueou o corpo: +$${cash} · +${n} ${w === 'shotgun' ? 'cartuchos' : 'balas'}`); AUD.coin(); break;
  }
}
function skinDeer(a) {
  a.skinned = true; PL.busy = 1.4; PL.h.gesture = 'skin'; PL.gestT = 1.4; PL.a.vel.set(0, 0, 0);
  PL.h.root.rotation.y = Math.atan2(a.pos.x - PL.a.pos.x, a.pos.z - PL.a.pos.z); AUD.burst(a.pos, 'bandpass', 600, .4, .3, 4);
  G.pelts++; if (MIS.i === 0 && MIS.phase === 'active' && MIS.d) MIS.d.pelts++;
  HUD.toast(`Pele de veado guardada (${G.pelts}). O armazém paga $3 cada.`);
}

/* ---------- lojas ---------- */
const SHOP_WHO = {
  BAR: 'O barman passa um pano no balcão e espera seu pedido.', HOTEL: 'A recepcionista ajeita o livro de hóspedes.',
  'ARMAZÉM': 'O lojista ajeita os óculos: "Do que precisa, forasteiro?"', XERIFE: 'O xerife tira as botas de cima da mesa.',
  BANCO: 'O caixa conta notas atrás das grades douradas.', BARBEARIA: 'O barbeiro afia a navalha na tira de couro.',
};
function openShop(r) {
  if (LAW.wanted) { HUD.toast('"Aqui não atendemos procurados!"', 2.5); return; }
  G.state = 'shop'; G.shopRoom = r; inputReset(); PL.aimOn = false; PL.lock = null;
  if (document.pointerLockElement) { G.quietUnlock = true; document.exitPointerLock(); }
  $('shopT').textContent = r.name; $('shopW').textContent = `${SHOP_WHO[r.type] || ''} — ${r.town}`;
  renderShop(); $('shop').hidden = false; setTimeout(() => { const b = document.querySelector('#shopList .it:not(:disabled)') || $('shopX'); b.focus(); }, 30);
}
function closeShop() { $('shop').hidden = true; if (G.state === 'shop') G.state = 'play'; G.shopRoom = null; TIME.last = performance.now(); IN.q.clear(); IN.firePress = false; lockMouse(); }
function shopItems(r) {
  const L = [], it = (name, desc, price, can, buy, label) => L.push({ name, desc, price, can, buy, label });
  const A = PL.ammo;
  switch (r.type) {
    case 'BAR':
      it('Prato do dia', 'Feijão, carne seca e pão. Vida cheia.', 5, () => PL.a.hp < 100, () => { PL.a.hp = 100; HUD.toast('Barriga cheia. Vida restaurada.'); });
      it('Dose de pinga', 'Sangue Frio +15, mas a mira fica bamba.', 2, () => PL.drunk < 40, () => { closeShop(); drinkShot(); });
      break;
    case 'HOTEL':
      it('Quarto por uma noite', 'Dorme até o amanhecer: vida cheia e sóbrio. Salva o jogo.', 4, () => true, sleepNight);
      break;
    case 'ARMAZÉM':
      it('Curativo', `Recupera 50 de vida (botão + ou tecla H). Você tem ${PL.heals}.`, 3, () => PL.heals < 6, () => { PL.heals++; });
      it('Balas de revólver ×12', `Na reserva: ${A.revolver}.`, 2, () => A.revolver < 96, () => { A.revolver = Math.min(96, A.revolver + 12); });
      if (!PL.owned.rifle) it('Rifle de alavanca', 'Preciso de longe, coice firme. Vem com 20 balas.', 35, () => true, () => { PL.owned.rifle = true; A.rifle += 20; HUD.toast('Rifle comprado: troque de arma no botão da munição (Q).', 3); });
      else it('Balas de rifle ×10', `Na reserva: ${A.rifle}.`, 3, () => A.rifle < 80, () => { A.rifle = Math.min(80, A.rifle + 10); });
      if (!PL.owned.shotgun) it('Espingarda de cano duplo', 'Devastadora de perto. Vem com 12 cartuchos.', 45, () => true, () => { PL.owned.shotgun = true; A.shotgun += 12; HUD.toast('Espingarda comprada: troque de arma no botão da munição (Q).', 3); });
      else it('Cartuchos ×8', `Na reserva: ${A.shotgun}.`, 3, () => A.shotgun < 64, () => { A.shotgun = Math.min(64, A.shotgun + 8); });
      if (G.pelts > 0) it(`Vender ${G.pelts} pele${G.pelts > 1 ? 's' : ''} de veado`, '$3 por pele.', -3 * G.pelts, () => true, () => { G.pelts = 0; });
      break;
    case 'XERIFE':
      it('Receber recompensas', `${G.kills} bandido${G.kills === 1 ? '' : 's'} abatido${G.kills === 1 ? '' : 's'} × $5.`, -5 * G.kills, () => G.kills > 0, () => { G.kills = 0; });
      if (LAW.bounty > 0) it('Pagar a recompensa pela sua cabeça', 'Limpa seu nome em todo o território.', LAW.bounty, () => true, () => { LAW.bounty = 0; HUD.toast('Seu nome está limpo.'); });
      else it('Quadro de procurados', 'Nenhuma recompensa pela sua cabeça. Por enquanto.', 0, () => false, null, '—');
      break;
    case 'BANCO':
      it('Depositar tudo', `Na conta: $${G.deposit}. Dinheiro no banco não se perde.`, 0, () => G.money > 0, () => { G.deposit += G.money; G.money = 0; AUD.coin(); }, 'DEPOSITAR');
      it('Sacar tudo', `Na conta: $${G.deposit}.`, 0, () => G.deposit > 0, () => { G.money += G.deposit; G.deposit = 0; AUD.coin(); }, 'SACAR');
      it('Assaltar o cofre', 'Mil dólares... e a lei inteira atrás de você.', 0, () => !G.robbed, () => robBank(r), 'ASSALTAR');
      break;
    case 'BARBEARIA':
      it('Novo visual', 'Corta e tinge o bigode de outra cor.', 2, () => true, () => { G.must = ((G.must || 0) + 1) % MUST.length; rebuildHero(); HUD.toast('Bigode novo, homem novo.'); });
      break;
  }
  return L;
}
function renderShop() {
  const r = G.shopRoom, list = $('shopList'); if (!r) return; list.textContent = '';
  for (const o of shopItems(r)) {
    const b = document.createElement('button'); b.className = 'it';
    const t = document.createElement('div'), nb = document.createElement('b'), sp = document.createElement('span'), em = document.createElement('em');
    nb.textContent = o.name; sp.textContent = o.desc; t.append(nb, sp);
    em.textContent = o.label || (o.price < 0 ? '+$' + -o.price : o.price > 0 ? '$' + o.price : '');
    b.append(t, em); b.disabled = !o.buy || !o.can() || (o.price > 0 && G.money < o.price);
    b.addEventListener('click', () => { buyItem(o); if (G.state === 'shop') renderShop(); });
    list.append(b);
  }
  $('shopM').textContent = `Seu dinheiro: $${G.money}`;
}
function buyItem(o) {
  if (o.price > 0 && G.money < o.price) { HUD.toast('Dinheiro curto.'); return false; }
  G.money -= o.price; if (o.price) AUD.coin(); o.buy(); saveGame(); return true;
}
function sleepNight() {
  closeShop(); G.state = 'pause'; const f = $('fade'); f.style.opacity = 1;
  setTimeout(() => {
    G.tod = 7.2; PL.a.hp = 100; PL.drunk = 0; PL.stamina = 100; HORSE.stamina = 100; G.robbed = false; updateEnv(G.tod);
    G.state = 'play'; TIME.last = performance.now(); f.style.opacity = 0; HUD.toast('Bom dia! Vida cheia. Jogo salvo.', 3); saveGame();
  }, 1300);
}
function robBank(r) {
  closeShop(); const k = r.keeperA;
  if (!k || !k.alive) { HUD.toast('Não há ninguém para abrir o cofre.'); return; }
  G.robbed = true; crime('rob', k); setDrawn(true);
  if (Math.random() < .75) {
    HUD.big('O caixa sacou um revólver!');
    k.team = 'law'; k.hostile = true; k.weapon = 'revolver'; k.h.equip('revolver', GUNS); k.mag = 6; k.radius = .25;
    k.fixedCover = { x: k.pos.x, z: k.pos.z, low: true, px: k.pos.x, pz: k.pos.z }; k.cover = k.fixedCover; k.coverT = 1e9;
    k.st = 'combat'; k.sub = 'hide'; k.subT = .5; k.combatT = 0; G.robBanker = k;
  } else { k.st = 'robbed'; gainLoot(1000, 'O caixa entrega o dinheiro tremendo.'); }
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
