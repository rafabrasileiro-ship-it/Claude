/* Cabra Macho — a campanha: cinco atos, cada um com três pistas, o paradeiro do bando, o confronto e a fuga.
   Este arquivo traz o sistema de pistas e os atos I (Açude do Cedro), II (o trem noturno) e III (fazenda Pereiro). */
'use strict';

/* ---------- pistas ---------- */
const PROP = {
  geo: null, mat: new THREE.MeshLambertMaterial({ color: 0xd8c08a }), mat2: new THREE.MeshLambertMaterial({ color: 0x3a2a1c }),
  foot: new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: .75, depthWrite: false }),
};
function mkProp(c) {
  const g = new THREE.Group(), y = floorY(c.x, c.z);
  if (c.type === 'track') {
    const a = c.dir || 0;
    for (let i = 0; i < 9; i++) { // marcas de cascos e alpercatas em fila
      const m = new THREE.Mesh(new THREE.CircleGeometry(.16, 8), PROP.foot); m.rotation.x = -HP;
      const t = (i - 4) * .8, side = i % 2 ? .3 : -.3; m.position.set(Math.sin(a) * t + Math.cos(a) * side, .06, Math.cos(a) * t - Math.sin(a) * side); m.scale.set(1, 1.5, 1); g.add(m);
    }
  } else if (c.type === 'obj') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .35), PROP.mat); b.position.y = .15; b.castShadow = true; g.add(b);
    const s = new THREE.Mesh(new THREE.BoxGeometry(.52, .05, .1), PROP.mat2); s.position.y = .25; g.add(s);
  }
  g.position.set(c.x, y, c.z); scene.add(g); MIS.meshes.push(g); return g;
}
function addClues(d, list) {
  d.clues = []; d.nfound = 0;
  for (const c0 of list) {
    const [x, z] = c0.exact ? [c0.x, c0.z] : findSpot(c0.x, c0.z, 8), c = Object.assign({ found: false }, c0, { x, z });
    if (c.type === 'npc') {
      const a = spawnHuman('informant', c.look ? c.look() : LOOKS.townsman(), x, z, c.yaw || 0, { team: 'civ', mission: true }); a.h.gesture = 'talk'; mAct(a); c.actor = a;
      a.h.root.rotation.y = a.yawT = Math.atan2(PL.a.pos.x - x, PL.a.pos.z - z);
    } else c.prop = mkProp(c);
    c.beam = makeBeam(x, z, 0); c.beam.visible = false; MIS.meshes.push(c.beam);
    d.clues.push(c);
  }
  // Respeito alto: um amigo adianta a primeira pista
  if (G.resp >= 50) { const c = d.clues[0]; c.found = true; d.nfound = 1; c.free = true; if (c.prop) c.prop.visible = false; HUD.toast('Um amigo seu já ouviu falar de algo: pista de graça.', 3.5); }
  d.gossip = 0;
}
function foundClue(d, c, how) {
  if (c.found) return; c.found = true; d.nfound++; c.beam.visible = false; if (c.prop) c.prop.visible = false;
  let txt = c.text;
  if (how === 'talk') { addResp(8, 'conversou com respeito'); txt = c.textTalk || c.text; }
  if (how === 'press') { addTemor(8, 'pressionou'); txt = c.textPress || c.text; if (c.actor) { c.actor.h.gesture = 'cower'; } }
  HUD.card(`PISTA ${d.nfound} DE 3`, c.title, txt, 6.5, false); AUD.sting(true);
  G.clues[MIS.i] = (G.clues[MIS.i] || []).concat(c.id); saveGame();
}
function campContext() {
  const d = MIS.d; if (!d || !d.clues || PL.mounted) return null; const P = PL.a.pos;
  for (const c of d.clues) {
    if (c.found || flat(c, P) > 2.8) continue;
    if (c.type === 'obj') return { label: 'Investigar · ' + c.title, btn: 'INVESTIGAR', fn: () => { PL.busy = .9; PL.h.gesture = 'skin'; PL.gestT = .9; foundClue(d, c, 'obj'); } };
    if (c.type === 'track') {
      if (PL.tracker > 0) return { label: 'Seguir o rastro', btn: 'RASTRO', fn: () => foundClue(d, c, 'track') };
      G.hint = 'Há marcas no chão... use o <b>V</b> (olhar de rastreador).'; return null;
    }
    if (c.type === 'npc') return { label: 'Conversar com ' + (c.who || 'ele'), label2: 'Pressionar', btn: 'CONVERSAR', fn: () => foundClue(d, c, 'talk'), fn2: () => foundClue(d, c, 'press') };
  }
  return null;
}
function campGossip() { if (MIS.d && MIS.d.clues) { MIS.d.gossip = 40; HUD.toast('O dono aponta os cantos onde o bando foi visto. Pistas marcadas no mapa.', 3.5); } }
function updateClues(d, rdt) {
  if (!d.clues) return; const P = PL.a.pos; if (d.gossip > 0) d.gossip -= rdt;
  for (const c of d.clues) {
    if (c.found) continue; const dd = flat(c, P);
    c.beam.visible = PL.tracker > 0 || d.gossip > 0 || dd < 24;
    if (c.beam.children[0]) c.beam.children[0].scale.y = 1;
    if (c.prop && c.type === 'track') c.prop.visible = PL.tracker > 0 || dd < 7;
  }
}
const nextClue = d => { let b = null, bd = 1e9; if (!d.clues) return null; for (const c of d.clues) if (!c.found) { const dd = flat(c, PL.a.pos); if (dd < bd) { bd = dd; b = c; } } return b; };

/* ---------- inimigos do bando ---------- */
function bossLook(over) { return Object.assign({}, LOOKS.boss, over || {}); }
function spawnCab(n, cx, cz, r, grp, o = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const [x, z] = findSpot(cx + rnd(-r, r), cz + rnd(-r, r), 8);
    const a = spawnHuman('bandit', LOOKS.bandit(), x, z, rnd(0, TAU), Object.assign({ team: 'gang', hostile: true, weapon: pick(['rifle', 'revolver', 'revolver', 'rifle', 'shotgun', 'mauser']), grp, hp: 90 }, o));
    a.gest = o.gest === undefined ? pick(['talk', 'sit', null]) : o.gest; a.h.gesture = a.gest; out.push(mAct(a));
  }
  return out;
}
function spawnBoss(name, look, x, z, hp, weapon, grp) {
  const a = spawnHuman('boss', look, x, z, 0, { team: 'gang', hostile: true, weapon, grp, hp, skill: .7 }); a.boss = true; a.bossName = name; a.st = 'idle'; return mAct(a);
}
const alive = list => list.filter(a => a.alive && !a.removed);
const actTxt = (d, s) => s;

/* ---------- molde de ato ---------- */
function defAct(cfg) {
  MLIST.push({
    title: cfg.title, start: cfg.start, intro: cfg.intro,
    setup(d) { d.stage = 'clues'; d.cfg = cfg; addClues(d, cfg.clues); if (cfg.setup) cfg.setup(d); },
    text(d) {
      if (d.stage === 'clues') { const c = nextClue(d); return `Pistas <b>${d.nfound}/3</b>` + (c ? ` · ${cfg.hint}` : ''); }
      if (d.stage === 'travel') return `Siga até <b>${cfg.band.name}</b>`;
      return d.obj || '';
    },
    target(d) {
      if (d.stage === 'clues') return nextClue(d);
      if (d.stage === 'travel') return cfg.band;
      return d.tgt || null;
    },
    update(d, dt, rdt) {
      updateClues(d, rdt);
      if (d.stage === 'clues') {
        if (d.nfound >= 3) {
          d.stage = 'travel'; HUD.card('PARADEIRO DO BANDO', cfg.band.name, cfg.unlock, 6, false); AUD.sting(true);
          d.bandBeam = makeBeam(cfg.band.x, cfg.band.z, cfg.band.r || 10); MIS.meshes.push(d.bandBeam);
        }
      } else if (d.stage === 'travel') {
        if (flat(cfg.band, PL.a.pos) < (cfg.band.r || 10) + 22) { d.stage = 'scene'; if (d.bandBeam) d.bandBeam.visible = false; cfg.begin(d); }
      } else return cfg.scene(d, dt, rdt);
    },
  });
}
const DONE = 'done';

/* =====================================================================
   ATO I — Inhamuns: o Açude do Cedro e a tempestade de poeira
   ===================================================================== */
defAct({
  title: 'Cinzas no Inhamuns', start: null,
  intro: 'A casa dos Feitosa virou cinza e a família foi levada. Em Cococi e nos arredores, junte três pistas do bando: converse, investigue e use o olhar de rastreador (V). Depois, siga o rastro até o Açude do Cedro.',
  hint: 'procure no marcador (use V para ver o rastro)',
  band: { name: 'Açude do Cedro', x: -24, z: -76, r: 12 }, unlock: 'As pistas levam à barragem: um bando de cangaceiros acampou na beira do açude, sob o comando do cabo Sabino.',
  clues: [
    { id: 'bodega', type: 'npc', who: 'o vaqueiro', x: -8, z: 22, title: 'O vaqueiro assustado', text: '"Passaram de madrugada, uns trinta, tudo de chapéu de couro. Pegaram o rumo do açude."', textTalk: '"Foi de madrugada, o senhor me desculpe o tremor... uns trinta, de chapéu de couro. Seguiram para o Açude do Cedro."', textPress: 'O vaqueiro cospe a verdade de uma vez: "Rumo ao açude! Não me mate, Altivo!"' },
    { id: 'rio', type: 'track', x: 38, z: 18, dir: .6, title: 'Pegadas no rio seco', text: 'Cascos de cavalo ferrado e alpercatas de couro cru. Um cabresto queimado indica que o bando tinha pressa: o rastro segue para o sul.' },
    { id: 'casa', type: 'obj', x: -42, z: 22, title: 'Ruínas da casa dos Feitosa', text: 'Entre as brasas, uma medalha de Nossa Senhora e um lenço azul bordado — de um dos homens do bando, com iniciais: "S.F." Sabino Ferreira.' },
  ],
  begin(d) {
    G.tod = Math.max(G.tod, 8.5); G.tod = Math.min(G.tod, 14); updateEnv(G.tod);
    d.band = spawnCab(5, -24, -78, 8, 'a1'); d.sab = spawnBoss('Cabo Sabino', bossLook({ hat: 0x6a4424, scarf: 0xa8241a, glasses: false, wide: 1.05 }), -22, -82, 210, 'mauser', 'a1');
    d.band.push(d.sab); d.sab.gest = 'talk'; d.sab.h.gesture = 'talk'; d.phase = 'fight'; d.obj = 'Derrote o bando de <b>Sabino</b> no açude'; d.tgt = d.sab.pos;
    HUD.card('ATO I', 'Açude do Cedro', 'Nada de duelo: o cabo Sabino e seus cabras guardam a barragem. Aperte Q para marcar alvos em câmera lenta.', 5, false);
  },
  scene(d, dt, rdt) {
    if (d.phase === 'fight') {
      d.tgt = alive(d.band).length ? nearestOf(alive(d.band).map(a => a.pos), PL.a.pos) : null;
      if (!d.sab.alive && alive(d.band).length <= 1) { for (const a of alive(d.band)) { a.st = 'combat'; } d.phase = 'storm'; d.stormT = 0; d.wave = 0; d.safe = { x: 0, z: -32, r: 9 }; d.noCamp = true; HUD.big('TEMPESTADE DE POEIRA!'); HUD.card('REFORÇOS', 'Tempestade de poeira', 'O bando de Sabino pediu socorro e o céu fechou. Fuja para Cococi sem se perder na poeira!', 5, false); d.obj = 'Fuja da tempestade até <b>Cococi</b>'; d.tgt = d.safe; }
    } else if (d.phase === 'storm') {
      d.stormT += dt; ENV.storm = Math.min(.92, ENV.storm + dt * .25); updateEnv(G.tod);
      if (d.stormT > 6 + d.wave * 14 && d.wave < 3) { d.wave++; for (const a of spawnBandits(3, 34, 'a1w' + d.wave)) mAct(a); HUD.toast('Vultos na poeira! Eles estão atrás de você.'); }
      PL.drunk = Math.max(PL.drunk, 0);
      if (flat(PL.a.pos, d.safe) < d.safe.r) { d.phase = 'end'; d.endT = 3; HUD.card('A SALVO', 'Cococi', 'A poeira cobre o sertão como um lençol. Altivo respira: o primeiro elo do bando caiu.', 4.5, false); }
    } else if (d.phase === 'end') { ENV.storm = Math.max(0, ENV.storm - dt * .4); updateEnv(G.tod); d.endT -= dt; if (d.endT <= 0) { ENV.storm = 0; updateEnv(G.tod); d.noCamp = false; return DONE; } }
  },
});

/* =====================================================================
   ATO II — Sertão Central: o noturno da RVC, Zé Baiano e Maria Bonita
   ===================================================================== */
const TRAIN = { on: false, g: null, front: { z: 0, v: 0 }, rear: { z: 0, v: 0 }, coupled: true, deckY: 3.3, cars: [], len: 0, t: 0 };
const CAR_COL = [0x2a2420, 0x4a3226, 0x6a3a26, 0x5a3a2a, 0x7a4a2a, 0x3a2e28];
function buildTrain() {
  const g = new THREE.Group(), cars = [];
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const defs = [['loco', 9, 0], ['tender', 6, 9.5], ['carA', 9, 16], ['carB', 9, 25.5], ['carC', 9, 35], ['caboose', 7, 44.5]];
  defs.forEach(([k, len, off], i) => {
    const cg = new THREE.Group(), h = k === 'loco' ? 3.6 : 3.1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, h - 1, len), lam(k === 'loco' ? 0x1e1a18 : CAR_COL[i])); body.position.y = 1 + (h - 1) / 2; body.castShadow = true; cg.add(body);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, .5, len + .4), lam(0x1a1614)); base.position.y = .75; cg.add(base);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3, .16, len + .2), lam(0x2a2622)); roof.position.y = h + .08; cg.add(roof);
    for (const s of [-1, 1]) for (const zz of [-len * .33, len * .33]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .2, 12), lam(0x121010)); w.rotation.z = HP; w.position.set(s * 1.0, .5, zz); cg.add(w); }
    if (k === 'loco') {
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(.35, .5, 1.8, 10), lam(0x151210)); ch.position.set(0, h + 1, len * .3); cg.add(ch);
      const bo = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, len * .8, 12), lam(0x201c1a)); bo.rotation.x = HP; bo.position.set(0, 2.6, len * .1); cg.add(bo);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .3), new THREE.MeshBasicMaterial({ color: 0xffe0a0 })); lamp.position.set(0, 3.2, len / 2 + .1); cg.add(lamp);
    } else { // tábuas de madeira e janelinhas
      for (let j = -3; j <= 3; j++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(2.9, .06, .05), lam(0x1a1210)); pl.position.set(0, 1.4 + (j + 3) * .26, len / 2 - .02 + 0); cg.add(pl); }
    }
    cg.position.z = -off - len / 2; g.add(cg); cars.push({ k, len, off, g: cg, front: i <= 2 }); // off = distância atrás da frente
  });
  TRAIN.len = 44.5 + 7; return { g, cars };
}
const trainZ = (lz, rear) => (rear ? TRAIN.rear.z : TRAIN.front.z) + lz;
function trainSection(lz) { return lz < -25 ? TRAIN.rear : TRAIN.front; } // lz relativo à frente do trem
function placeTrain() {
  const g = TRAIN.g; if (!g) return;
  g.position.set(RAIL_X, groundY(RAIL_X, TRAIN.front.z) + .1, TRAIN.front.z);
  TRAIN.cars.forEach(c => { c.g.position.z = (c.front || TRAIN.coupled ? 0 : TRAIN.rear.z - TRAIN.front.z) - c.off - c.len / 2; });
}
function onTrain(a, lz, lx = 0) { a.train = { lz, lx }; return a; }
function deckClamp(d) {
  const P = PL.a.pos, zMin = TRAIN.coupled ? TRAIN.front.z - TRAIN.len + 3 : TRAIN.rear.z - 25.5 - 3 - 18 + 14, zMax = TRAIN.coupled ? TRAIN.front.z - 16 + 6 : TRAIN.rear.z - 25.5 + 4;
  P.x = clamp(P.x, RAIL_X - 1.15, RAIL_X + 1.15); P.z = clamp(P.z, zMin + 2, zMax); P.y = TRAIN.deckY + TRAIN.g.position.y - .1; PL.vy = 0;
}

defAct({
  title: 'O Noturno da RVC', start: [-60, -50],
  intro: 'No Sertão Central, o rastro do bando cruza os trilhos da Rede de Viação Cearense. Pergunte em Quixadá, examine a Pedra da Galinha Choca e os trilhos. O bando vai assaltar o trem noturno.',
  hint: 'Quixadá, Galinha Choca e os trilhos',
  band: { name: 'Trilhos da RVC', x: -98, z: -48, r: 6 }, unlock: 'O telegrafista confirmou: o noturno das onze leva o soldo da guarnição. O bando vai tomá-lo em movimento, e Lampião em pessoa comanda o assalto.',
  clues: [
    { id: 'telegraf', type: 'npc', who: 'o telegrafista', x: -84, z: -50, title: 'O telegrafista nervoso', text: '"O noturno das onze leva o soldo. Recebi um recado de alguém que pediu para eu atrasar o sinal."', textTalk: '"Fico mais tranquilo falando com o senhor. O noturno parte às onze; querem que eu atrase o sinal. Cuidado com Zé Baiano e a mulher dele."', textPress: 'O telegrafista entrega o telegrama amassado: "Zé Baiano e Maria Bonita embarcam no último vagão."', look: () => Object.assign(LOOKS.townsman(), { hatType: 'none', vest: 0x2a2420 }) },
    { id: 'galinha', type: 'obj', x: -140, z: -34, title: 'Fogueira na Pedra da Galinha Choca', text: 'Brasas ainda quentes, estojos de Mauser e uma cartucheira. Alguém desenhou na pedra um trem e um X: "11h".' },
    { id: 'trilho', type: 'track', x: -96, z: -24, dir: 1.57, title: 'Trilhos serrados', text: 'Marcas de bota e cavalo ao longo da linha. Um trecho de dormentes foi preparado com pólvora e fio: querem parar o trem em Quixadá.' },
  ],
  begin(d) {
    d.stage = 'scene'; d.phase = 'wait'; d.obj = 'Espere o <b>Noturno das onze</b> junto aos trilhos'; d.tgt = { x: -98, z: -48 }; d.noCamp = true; d.t = 0;
    G.tod = 19.9; updateEnv(G.tod); HUD.card('ATO II', 'O Noturno da RVC', 'Noite de breu. Em alguns instantes o trem passa. Você vai embarcar em movimento.', 4, false);
  },
  scene(d, dt, rdt) {
    d.t += dt;
    if (d.phase === 'wait') { if (d.t > 5 || flat(PL.a.pos, { x: -98, z: -48 }) < 5) { d.phase = 'board'; d.t = 0; fadeFlash(); startTrain(d); } }
    else if (d.phase === 'train') trainScene(d, dt);
    else if (d.phase === 'out') { d.outT = (d.outT === undefined ? 3 : d.outT) - dt; if (d.outT <= 0) { stopTrain(); d.noCamp = false; return DONE; } }
  },
});
function startTrain(d) {
  if (PL.mounted) dismount(true); G.meleeOnly = false;
  const b = buildTrain(); TRAIN.g = b.g; TRAIN.cars = b.cars; scene.add(b.g); MIS.meshes.push(b.g);
  TRAIN.on = true; TRAIN.coupled = true; TRAIN.front.z = RAIL_Z0 + 52; TRAIN.front.v = 9; TRAIN.rear.z = TRAIN.front.z; TRAIN.rear.v = 9; placeTrain();
  const P = PL.a.pos; P.set(RAIL_X, TRAIN.deckY, TRAIN.front.z - 30); PL.speed = 0; PL.a.vel.set(0, 0, 0); CAM.yaw = 0;
  // inimigos no teto das carros
  d.band = [];
  for (const [lz, lx, w] of [[-18, -.6, 'rifle'], [-20, .6, 'revolver'], [-38, -.5, 'shotgun'], [-41, .6, 'rifle']]) {
    const a = spawnHuman('bandit', LOOKS.bandit(), RAIL_X + lx, TRAIN.front.z + lz, Math.PI, { team: 'gang', hostile: true, weapon: w, grp: 'tr', hp: 80 }); a.st = 'combat'; a.sub = 'skirm'; a.hesT = 0;
    mAct(a); onTrain(a, lz, lx); d.band.push(a);
  }
  d.maria = spawnHuman('boss', LOOKS.maria, RAIL_X, TRAIN.front.z - 17, Math.PI, { team: 'gang', hostile: true, weapon: 'mauser', grp: 'tr', hp: 130, skill: .6 }); d.maria.boss = true; d.maria.bossName = 'Maria Bonita'; d.maria.st = 'combat'; d.maria.sub = 'skirm';
  mAct(d.maria); onTrain(d.maria, -17, 0); d.band.push(d.maria);
  d.phase = 'train'; d.sub = 'cabras'; d.obj = 'Limpe o teto do trem: derrote os <b>cabras</b> e <b>Maria Bonita</b>'; d.tgt = null; d.zb = null;
  HUD.card('NO TETO DO TREM', 'Noturno das onze', 'O vento corta. Cuidado com as bordas e com as pontes: o trem não para para ninguém.', 4, false);
}
function stopTrain() {
  if (TRAIN.g) { scene.remove(TRAIN.g); } TRAIN.on = false; TRAIN.g = null; G.meleeOnly = false;
  const P = PL.a.pos; const [x, z] = findSpot(-92, TRAIN.rear.z - 8, 14); P.set(x, floorY(x, z), z); PL.vy = 0;
  for (const a of ACT) if (a.train) { a.train = null; if (a.alive) a.mission = false; }
}
function trainScene(d, dt) {
  // movimento do trem (a frente é o trem; ao desengatar a traseira desacelera)
  TRAIN.front.z += TRAIN.front.v * dt; TRAIN.rear.z += TRAIN.rear.v * dt;
  if (!TRAIN.coupled) TRAIN.rear.v = Math.max(0, TRAIN.rear.v - 1.4 * dt);
  placeTrain(); TRAIN.t += dt; if (TRAIN.t > .55 && TRAIN.front.v > 1) { TRAIN.t = 0; AUD.thud(PL.a.pos, .6); FX.smoke(_av.set(RAIL_X, TRAIN.deckY + 3.4 + TRAIN.g.position.y, TRAIN.front.z + 2.5), 2); }
  if (TRAIN.front.z > RAIL_Z1 - 40 && TRAIN.coupled) TRAIN.front.z = RAIL_Z0 + 52 + 40, TRAIN.rear.z = TRAIN.front.z; // volta de linha
  const P = PL.a.pos;
  if (d.sub === 'cabras') {
    if (!d.maria.alive || d.maria.hp < d.maria.maxHp * .35 && false) { }
    if (d.band.every(a => !a.alive)) { d.sub = 'zebaiano'; d.t = 0; spawnZeBaiano(d); }
    d.tgt = null;
  } else if (d.sub === 'zebaiano') {
    const z = d.zb; d.tgt = z && z.alive ? z.pos : null;
    if (z && z.alive) zeBaianoAI(d, z, dt);
    if (z && !z.alive && !d.zbDone) { d.zbDone = true; G.meleeOnly = false; d.sub = 'uncouple'; d.t = 0; d.obj = 'Segure firme!'; HUD.card('ZÉ BAIANO CAIU', 'Lampião desengata os vagões', 'Da locomotiva, Lampião corta o engate. O trem acelera sem você.', 5, false); TRAIN.coupled = false; TRAIN.front.v = 15; }
  } else if (d.sub === 'uncouple') {
    d.t += dt; if (d.t > 7) { d.sub = 'done'; d.phase = 'out'; d.t = 3; fadeFlash(); }
  }
}
function spawnZeBaiano(d) {
  const lz = -48, a = spawnHuman('zebaiano', bossLook({ skin: 0x9a6a44, hat: 0x5a3a1e, scarf: 0x2f4a6b, glasses: false, must: 0x101010 }), RAIL_X, TRAIN.front.z + lz, 0, { team: 'gang', hostile: true, weapon: 'peixeira', hp: 230 });
  a.bossName = 'Zé Baiano'; a.h.drawn = 1; a.h.updateGunVis(); a.h.aim = 1; mAct(a); onTrain(a, lz, 0); a.atk = 0; a.cd = 1; a.boss = true; d.zb = a;
  G.meleeOnly = true; if (PL.weapon !== 'peixeira') switchWeapon('peixeira'); setDrawn(true);
  d.obj = 'Duelo de <b>peixeira</b> com Zé Baiano'; HUD.card('ZÉ BAIANO', 'Peixeira contra peixeira', 'Ele não quer tiro: a lâmina decide. Golpeie com o botão de atirar, afaste-se quando ele erguer o braço.', 4.5, false);
}
function zeBaianoAI(d, z, dt) {
  const P = PL.a.pos, dx = P.x - z.pos.x, dz = P.z - z.pos.z, dist = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
  z.h.root.rotation.y = dampAng(z.h.root.rotation.y, face, 10, dt); z.yawT = face;
  const L = z.train; z.cd -= dt;
  if (z.atk > 0) { z.atk -= dt; z.h.gesture = null; if (z.atk <= 0 && dist < 2.9) { damagePlayer(22, _av.set(dx / dist, 0, dz / dist), z, 'torso'); z.h.recoil = 1; AUD.burst && AUD.burst(null, 'bandpass', 1500, .12, .35, 1); } }
  else if (dist > 2.1) { L.lz += (dz > 0 ? 1 : -1) * Math.min(2.6 * dt, Math.abs(dz)); L.lx += clamp(dx, -1, 1) * Math.min(2.2 * dt, Math.abs(dx)); L.lx = clamp(L.lx, -1.1, 1.1); }
  else if (z.cd <= 0) { z.atk = .65; z.cd = 1.5; HUD.toast('Ele ergue a peixeira!', .9); AUD.whoosh && AUD.whoosh(true); z.h.gesture = null; }
  // Maria Bonita atira do teto da frente mesmo caída? (já derrotada) — o duelo é só deles dois
}

/* =====================================================================
   ATO III — Fronteira Seca: a fazenda Pereiro em chamas
   ===================================================================== */
const FIRE = { on: false, t: 0, flames: [], cx: 98, cz: 98, R: 34, gapA: -2.36, gapW: .9, mesh: null };
function fireInit() {
  FIRE.on = true; FIRE.t = 0; FIRE.gapW = .95;
}
function fireUpdate(dt) {
  if (!FIRE.on) return; FIRE.t += dt; FIRE.gapW = Math.max(.12, .95 - FIRE.t * .0085);
  const P = PL.a.pos, ang = Math.atan2(P.z - FIRE.cz, P.x - FIRE.cx), rr = Math.hypot(P.x - FIRE.cx, P.z - FIRE.cz);
  const step = .09; let near = false;
  for (let a = -Math.PI; a < Math.PI; a += step) {
    if (Math.abs(angDiff(a, FIRE.gapA)) < FIRE.gapW) continue;
    const x = FIRE.cx + Math.cos(a) * FIRE.R, z = FIRE.cz + Math.sin(a) * FIRE.R;
    if (Math.random() < .5) PA.emit(x + rnd(-.5, .5), groundY(x, z) + .2, z + rnd(-.5, .5), rnd(-.3, .3), rnd(2, 4.5), rnd(-.3, .3), rnd(.5, 1), rnd(.5, 1.1), .4, 1.8, .75, .22, .8, -.3, .3);
    if (Math.random() < .05) FX.smoke(_av.set(x, groundY(x, z) + 2.5, z), 1);
    if (Math.abs(ang - a) < .12 && Math.abs(rr - FIRE.R) < 2.6) near = true;
  }
  if (near && PL.a.alive && !G.god) { damagePlayer(11 * dt * 3, _av.set(0, 0, 0), null, 'torso'); }
  // fumaça do telhado do casarão
  if (Math.random() < .4) FX.smoke(_av.set(FIRE.cx + rnd(-6, 6), 5.2, FIRE.cz + rnd(-5, 5)), 1);
}
function stopFire() { FIRE.on = false; }

defAct({
  title: 'Fogo na Fazenda Pereiro', start: [78, 76],
  intro: 'Na Fronteira Seca, os cabras de Corisco tomaram a fazenda Pereiro. Fale com os vaqueiros, examine as cercas e as pegadas — e entre sem ser visto: a peixeira mata calada.',
  hint: 'vaqueiro, cerca e pegadas',
  band: { name: 'Fazenda Pereiro', x: 98, z: 100, r: 18 }, unlock: 'Corisco comanda a sede da fazenda. Há sentinelas no pátio: entre pelas sombras e use a peixeira (tecla 5) pelas costas.',
  clues: [
    { id: 'vaqueiro', type: 'npc', who: 'o vaqueiro', x: 90, z: 70, title: 'O vaqueiro escondido', text: '"Corisco está na casa grande, com os cabras. Meu patrão está preso no celeiro."', textTalk: '"Obrigado por não me assustar... Corisco está na casa grande. Há um túnel velho, no pé da serra, saindo para Cococi."', textPress: 'O vaqueiro tremendo: "Na casa grande! E tem um túnel para o lado de Cococi, não me bata!"' },
    { id: 'cerca', type: 'obj', x: 84, z: 72, title: 'Cerca cortada', text: 'Arame cortado com alicate de cangaceiro e uma cartucheira vazia. Marcas de bota dão a volta pelo pátio: duas rondas.' },
    { id: 'poco', type: 'track', x: 110, z: 74, dir: 1.2, title: 'Pegadas até o poço', text: 'Pegadas fundas: homens carregando latas de querosene. Pretendem queimar a fazenda quando forem embora.' },
  ],
  begin(d) {
    d.guards = [];
    d.guards.push(...spawnCab(2, 88, 92, 3, 'g1', { gest: 'talk' })); d.guards.push(...spawnCab(2, 108, 90, 3, 'g2', { gest: 'sit' })); d.guards.push(...spawnCab(2, 92, 116, 3, 'g3', { gest: 'talk' }));
    for (const a of d.guards) { a.slow = .8; }
    d.cor = spawnBoss('Corisco', bossLook({ hat: 0x4a3a1e, scarf: 0x8a1d12, glasses: false, wide: 1.1 }), 98, 102, 240, 'shotgun', 'g4'); d.in = [d.cor, ...spawnCab(2, 98, 102, 2, 'g4', { gest: null })];
    d.phase = 'stealth'; d.obj = 'Chegue à <b>casa grande</b> sem ser visto'; d.tgt = { x: 98, z: 100 }; d.noCamp = true;
    HUD.card('ATO III', 'Fazenda Pereiro', 'Sentinelas no pátio. Entre pelas laterais, golpeie pelas costas com a peixeira e evite a luz das fogueiras.', 5, false);
  },
  scene(d, dt, rdt) {
    if (d.phase === 'stealth') {
      const inside = PL.room && PL.room.name && PL.room.name.indexOf('FAZENDA') >= 0;
      if (inside || !d.cor.alive || d.cor.st === 'combat') {
        for (const a of alive(d.in)) { a.st = 'combat'; a.sub = 'move'; a.coverT = 0; a.cover = null; }
        d.phase = 'fight'; d.obj = 'Derrote <b>Corisco</b> na casa grande'; d.tgt = d.cor.pos; HUD.big('CORISCO!');
      }
    } else if (d.phase === 'fight') {
      d.tgt = d.cor.alive ? d.cor.pos : null;
      if (!d.cor.alive) {
        d.phase = 'fire'; d.t = 0; fireInit(); d.obj = 'Solte o <b>Pé-Duro</b> do curral e fuja pelo túnel'; HUD.card('FOGO!', 'A muralha de chamas', 'Os cabras incendiaram a fazenda! Solte o Pé-Duro (E) no curral e fuja pelo vão ao sul antes que o fogo se feche.', 6, false);
        d.horseFree = false; HORSE.a.pos.set(98, groundY(98, 86), 86); HORSE.speed = 0; d.tgt = { x: 98, z: 86 }; if (PL.mounted) dismount(true);
        d.tunnel = { x: 52, z: 52, r: 9 }; d.tunnelBeam = makeBeam(52, 52, 9); MIS.meshes.push(d.tunnelBeam);
        d.clue = { type: 'horse' };
        for (const a of spawnBandits(3, 36, 'g5')) mAct(a);
      }
    } else if (d.phase === 'fire') {
      fireUpdate(dt); d.t += dt;
      const P = PL.a.pos;
      if (!d.horseFree) { d.tgt = { x: 98, z: 86 }; if (flat(P, { x: 98, z: 86 }) < 7) { CTX.free = true; } } else d.tgt = d.tunnel;
      if (d.horseFree && flat(P, d.tunnel) < d.tunnel.r) { d.phase = 'end'; d.t = 3; stopFire(); HUD.card('NO TÚNEL', 'A salvo na serra', 'Pé-Duro atravessou o túnel velho como um raio. Atrás de vocês, a fazenda Pereiro vira brasa.', 5, false); }
      else if (d.t > 120) { d.phase = 'end'; d.t = 1; stopFire(); }
    } else if (d.phase === 'end') { d.t -= dt; if (d.t <= 0) { stopFire(); d.noCamp = false; return DONE; } }
  },
});
const _campCtx0 = campContext;
campContext = function () { // eslint-disable-line no-func-assign
  const d = MIS.d;
  if (d && d.phase === 'fire' && !d.horseFree && flat(PL.a.pos, HORSE.a.pos) < 8 && !PL.mounted)
    return { label: 'Soltar o Pé-Duro do curral em chamas', btn: 'SOLTAR', fn: () => { d.horseFree = true; PL.busy = 1.2; PL.h.gesture = 'skin'; PL.gestT = 1.2; const P = PL.a.pos; HORSE.a.pos.set(P.x + 2, groundY(P.x + 2, P.z), P.z); HORSE.speed = 0; AUD.neigh(HORSE.a.pos); HUD.toast('Pé-Duro está livre! Monte (E) e corra para o túnel.'); d.tgt = d.tunnel; } };
  return _campCtx0();
};
