/* Cabra Macho — atos IV (a procissão de Juazeiro e a perseguição a cavalo) e V (Grota Seca), o final e o movimento
   dos objetos roteirizados (trem, romeiros, cavaleiros). */
'use strict';

/* ---------- movimento roteirizado, depois da IA ---------- */
const _cv = new V3();
function riderPlace(rider, horse) {
  const q = horse.h; q.saddle(_cv); rider.h.ride = 1; rider.h.rideBounce = q.bounce; rider.h.setPos(_cv.x, _cv.y - .92, _cv.z, q.root.rotation.y); rider.h.speed = 0; rider.h.moveAng = 0; rider.h.turn = q.turn;
}
function pathAt(path, s) { // posição e rumo a distância s ao longo da poligonal
  let acc = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (s <= acc + L || i === path.length - 2) { const t = clamp((s - acc) / L, 0, 1); return [ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(bx - ax, bz - az), i]; }
    acc += L;
  }
}
const pathLen = path => { let L = 0; for (let i = 0; i < path.length - 1; i++) L += Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); return L; };
function campPost(dt, rdt) {
  // trem: o jogador e os cabras viajam no teto
  if (TRAIN.on && TRAIN.g) {
    deckClamp(MIS.d);
    for (const a of ACT) if (a.train && !a.removed) {
      const L = a.train, sec = L.lz < -25 && !TRAIN.coupled ? TRAIN.rear : TRAIN.front, base = sec === TRAIN.rear ? TRAIN.rear.z - TRAIN.front.z : 0;
      L.lz = clamp(L.lz, -TRAIN.len + 4, -17);
      a.pos.set(RAIL_X + L.lx, TRAIN.deckY + TRAIN.g.position.y - .1, TRAIN.front.z + L.lz + (L.lz < -25 && !TRAIN.coupled ? base : 0));
    }
  }
  // romeiros e cavaleiros do ato IV
  const d = MIS.d; if (!d) return;
  if (d.walkers) for (const w of d.walkers) {
    const a = w.a; if (!a.alive || a.removed || a.role === 'bandit') continue;
    if (w.pause > 0) { w.pause -= dt; a.h.speed = 0; continue; }
    w.s += w.v * dt; const L = pathLen(SPOTS.procession); if (w.s > L) w.s = 0;
    const [x, z, yaw] = pathAt(SPOTS.procession, w.s); locomote(a, Math.sin(yaw) * w.v, Math.cos(yaw) * w.v, yaw, dt);
    a.pos.x += (x + w.off[0] - a.pos.x) * Math.min(1, dt * 1.5); a.pos.z += (z + w.off[1] - a.pos.z) * Math.min(1, dt * 1.5);
  }
  if (d.rider && d.horse && d.horse.alive && d.rider.ride !== false) riderPlace(d.rider, d.horse);
  if (d.mariaRide && d.mariaHorse && d.mariaHorse.alive && d.maria && d.maria.alive) riderPlace(d.maria, d.mariaHorse);
  if (d.marks) CAMPMARKS.length = 0, d.marks.forEach(a => a.alive && CAMPMARKS.push(a));
}
const CAMPMARKS = []; // pontos marcados em vermelho pelo olhar de rastreador (cabras disfarçados)

/* =====================================================================
   ATO IV — Cariri: a procissão em Juazeiro e a perseguição a cavalo
   ===================================================================== */
const CHASE = [[92, -102], [86, -68], [74, -46], [60, -36], [48, -30]];
function lampShoot(d, a, dt) { // tiros do fugitivo: poucos e imprecisos
  a.fireT = (a.fireT || 1.5) - dt; const P = PL.a.pos, dist = flat(a.pos, P);
  if (a.fireT > 0 || dist > 48 || !PL.a.alive) return; a.fireT = rnd(1.4, 2.4);
  const mz = _av3.set(a.pos.x, a.pos.y + 1.7, a.pos.z), dir = _av4.set(P.x - mz.x, P.y + 1.3 - mz.y, P.z - mz.z).normalize();
  FX.muzzle(mz, dir); FLASH.add(mz, .5); AUD.shot('revolver', mz, false); TRACER.add(mz, _av.set(P.x, P.y + 1.3, P.z), [1, .78, .45], .02, .1); gunfireEvent(mz, a);
  if (Math.random() < .38) damagePlayer(8, dir, a, 'torso'); else nearMiss(mz, dir, dist);
}
defAct({
  title: 'A Procissão do Juazeiro', start: [86, -66],
  intro: 'No Cariri, milhares de romeiros chegam a Juazeiro para ver o Padre Cícero. O rastro do bando se mistura à multidão. Converse, examine a igreja e as pegadas. Cabras estão disfarçados de peregrinos.',
  hint: 'romeira, igreja e estrada',
  band: { name: 'Procissão do Padre Cícero', x: 92, z: -92, r: 14 }, unlock: 'Há quatro cabras disfarçados de romeiros na procissão e Lampião em pessoa com eles. Use o olhar de rastreador (V) para vê-los marcados em vermelho.',
  clues: [
    { id: 'romeira', type: 'npc', who: 'a romeira', x: 88, z: -90, title: 'A romeira de xale', text: '"Tem uns homens de alpercata nova que não sabem rezar. Estão perto da estátua."', textTalk: '"Deus lhe pague pela atenção, filho. Quatro homens de alpercata nova, que não sabem a ladainha, perto da estátua do Padre."', textPress: 'A romeira se encolhe: "Quatro, perto da estátua! Não faça mal a ninguém!"', look: () => LOOKS.townswoman() },
    { id: 'igreja', type: 'obj', x: 95, z: -66, title: 'Promessa deixada na igreja', text: 'Entre fitas e velas, um bilhete sem assinatura: "Lampião entra na procissão. Sairá a cavalo pelo lado do Horto."' },
    { id: 'estrada', type: 'track', x: 88, z: -64, dir: 3.14, title: 'Cascos na estrada do Horto', text: 'Cascos profundos: quatro cavalos descansados, sela de gala. Lampião sempre tem uma rota de fuga.' },
  ],
  begin(d) {
    G.tod = 10; updateEnv(G.tod); d.walkers = []; d.pil = []; d.dis = [];
    for (let i = 0; i < 16; i++) {
      const dis = i % 4 === 1, look = dis ? LOOKS.disfarce() : LOOKS.romeiro(), s0 = (i / 16) * pathLen(SPOTS.procession) * .9;
      const [x, z] = pathAt(SPOTS.procession, s0), off = [rnd(-1.6, 1.6), rnd(-1.6, 1.6)];
      const a = spawnHuman(dis ? 'disguised' : 'pilgrim', look, x + off[0], z + off[1], 0, { team: 'civ', hp: 60, mission: true }); a.h.gesture = null; a.slow = 1; mAct(a);
      if (dis) { a.dis = true; a.hesT = 0; d.dis.push(a); } else d.pil.push(a);
      d.walkers.push({ a, s: s0, v: rnd(.85, 1.15), off, pause: dis ? 0 : rnd(0, 3) });
    }
    d.marks = d.dis; d.phase = 'find'; d.obj = 'Encontre os <b>4 cabras disfarçados</b> (V para ver)'; d.tgt = null; d.noCamp = true;
    HUD.card('ATO IV', 'A procissão', 'Não atire em peregrinos: Respeito é tudo. Quando um cabra for descoberto, os outros revelam a arma.', 5, false);
  },
  scene(d, dt, rdt) {
    if (d.phase === 'find') {
      const P = PL.a.pos;
      for (const a of d.dis) if (a.alive && a.role === 'disguised') {
        a.revT = (a.revT || 0) + (flat(a.pos, P) < 6.5 ? dt : -dt * .5); if (a.revT < 0) a.revT = 0;
        if (a.revT > 2.2 || (PL.aim > .8 && AIM.actor === a)) revealDisguised(d, a);
      }
      d.tgt = d.dis.find(a => a.alive) ? d.dis.filter(a => a.alive)[0].pos : null; d.obj = `Cabras disfarçados: <b>${d.dis.filter(a => !a.alive).length}/4</b> · não machuque peregrinos`;
      if (d.dis.every(a => !a.alive)) { d.phase = 'lamp'; d.t = 0; startLampChase(d); }
    } else if (d.phase === 'lamp') {
      d.t += dt; chaseUpdate(d, dt);
    } else if (d.phase === 'army') {
      d.t += dt; armyUpdate(d, dt);
    } else if (d.phase === 'end') { d.t -= dt; ENV.storm = Math.max(0, ENV.storm - dt * .2); updateEnv(G.tod); if (d.t <= 0) { ENV.storm = 0; updateEnv(G.tod); d.noCamp = false; CAMPMARKS.length = 0; return DONE; } }
  },
});
function revealDisguised(d, a) {
  a.role = 'bandit'; a.team = 'gang'; a.hostile = true; a.weapon = pick(['revolver', 'rifle', 'revolver']); a.h.equip(a.weapon, GUNS); a.mag = NPCW[a.weapon].mag; a.grp = 'proc'; a.st = 'idle';
  a.h.gesture = null; alertGroup(a); for (const o of d.dis) if (o.alive && o.role === 'disguised' && flat(o.pos, a.pos) < 14) o.revT = 5;
  HUD.big('Um cabra sacou a arma!'); for (const p of d.pil) if (p.alive && flat(p.pos, a.pos) < 30) { p.h.gesture = 'cower'; p.pause = 6; }
}
function startLampChase(d) {
  d.lampP = 0; const [x, z, yaw] = pathAt(CHASE, 0);
  d.horse = spawnQuad('lamphorse', HORSE_COATS[3], x, z, yaw, { team: 'gang', hp: 95 }); d.horse.h.speed = 0; mAct(d.horse);
  d.rider = spawnHuman('lamp', bossLook({ scale: 1.04 }), x, z, yaw, { team: 'gang', hp: 900, weapon: null }); d.rider.boss = true; d.rider.bossName = 'Lampião'; mAct(d.rider); d.rider.h.equip('revolver', GUNS); d.rider.h.drawn = 1; d.rider.h.updateGunVis();
  d.rider.ride = true; d.lamp = d.rider; d.rider.noKill = true;
  d.esc = [];
  for (let i = 0; i < 2; i++) { const e = spawnQuad('lamphorse', HORSE_COATS[i], x + (i ? 3 : -3), z + 3, yaw, { team: 'gang', hp: 95 }); mAct(e); const r = spawnHuman('lamp', LOOKS.bandit(), x, z, yaw, { team: 'gang', hp: 80 }); mAct(r); r.h.equip('rifle', GUNS); r.h.drawn = 1; r.h.updateGunVis(); d.esc.push({ horse: e, rider: r, off: i ? 3 : -3 }); }
  d.obj = 'Lampião foge a cavalo! <b>Monte o Pé-Duro (E)</b> e atire no cavalo dele'; d.tgt = d.horse.pos; HUD.card('LAMPIÃO FOGE', 'Atrás dele!', 'Ele desce pelo caminho do Horto. Monte (E), dispare com a Mauser ou Winchester no CAVALO dele para derrubá-lo.', 6, false);
  if (!PL.mounted) { teleportHorseNear(5); HORSE.calling = false; }
  d.speed = 0; d.fell = false;
}
function chaseUpdate(d, dt) {
  const h = d.horse;
  d.tgt = h.alive ? h.pos : d.lamp.pos;
  if (h.alive) {
    d.lampP = Math.min(pathLen(CHASE), d.lampP + Math.min(11, (d.speed += 6 * dt)) * dt); const [x, z, yaw] = pathAt(CHASE, d.lampP);
    const q = h.h; q.root.rotation.y = dampAng(q.root.rotation.y, yaw, 6, dt); q.root.position.x = x; q.root.position.z = z; q.root.position.y = groundY(x, z);
    q.speed = d.lampP >= pathLen(CHASE) - .1 ? 0 : Math.min(11, d.speed);
    lampShoot(d, d.lamp, dt);
    for (const e of d.esc) if (e.horse.alive) {
      const sp = clamp(d.lampP + e.off * 1.2, 0, pathLen(CHASE)), [ex, ez, ey] = pathAt(CHASE, sp), qq = e.horse.h;
      qq.root.rotation.y = dampAng(qq.root.rotation.y, ey, 6, dt); qq.root.position.set(ex + e.off * .5, groundY(ex, ez), ez); qq.speed = Math.min(11, d.speed); riderPlace(e.rider, e.horse); lampShoot(d, e.rider, dt);
    }
    if (d.lampP >= pathLen(CHASE) - .2 && !d.armyT) d.armyT = 1; // chegou ao fim: o exército aparece
    if (d.armyT) { d.armyT += dt; if (d.armyT > 4 && !d.fell) beginArmy(d); }
  } else if (!d.fell) { // cavalo morto: Lampião cai
    d.fell = true; d.rider.ride = false; d.rider.h.ride = 0; const p = d.horse.pos; d.rider.h.setPos(p.x + 1.2, floorY(p.x + 1.2, p.z), p.z, 0); d.rider.h.gesture = null; HUD.big('O cavalo de Lampião caiu!'); beginArmy(d);
  }
}
function beginArmy(d) {
  if (d.phase === 'army') return; d.phase = 'army'; d.t = 0; d.stage2 = 'soldiers'; d.noCamp = true;
  const L = d.lamp.pos; d.soldiers = [];
  for (let i = 0; i < 5; i++) {
    const [x, z] = findSpot(L.x - 26 + rnd(-6, 6), L.z + 12 + rnd(-8, 8), 10), a = spawnHuman('law', LOOKS.deputy(), x, z, Math.atan2(PL.a.pos.x - x, PL.a.pos.z - z), { team: 'law', hostile: true, weapon: pick(['rifle', 'rifle', 'mauser', 'revolver']), hp: 100, skill: .9 });
    a.st = 'combat'; a.sub = 'move'; a.lastSeen.copy(PL.a.pos); mAct(a); d.soldiers.push(a);
  }
  d.obj = 'O <b>Exército</b> e a volante cercam todo mundo! Sobreviva'; HUD.card('EXÉRCITO E VOLANTE', 'Três lados na mesma poeira', 'Os soldados atiram em você e em Lampião. Segure a posição: a névoa vai engrossar.', 5, false);
  d.fogT = 0; d.lamp.hostile = false;
  for (const e of d.esc) { e.rider.st = 'combat'; }
}
function armyUpdate(d, dt) {
  d.fogT += dt; ENV.storm = Math.min(.78, d.fogT * .03); updateEnv(G.tod);
  const lamp = d.lamp; d.tgt = lamp.alive ? lamp.pos : null;
  if (!d.mariaRide && d.fogT > 12 && !d.maria) { // Maria Bonita chega a galope
    const [sx, sz] = findSpot(lamp.pos.x + 28, lamp.pos.z - 10, 12), yaw = Math.atan2(lamp.pos.x - sx, lamp.pos.z - sz);
    d.mariaHorse = spawnQuad('lamphorse', HORSE_COATS[1], sx, sz, yaw, { team: 'gang', hp: 200 }); mAct(d.mariaHorse);
    d.maria = spawnHuman('lamp', LOOKS.maria, sx, sz, yaw, { team: 'gang', hp: 300 }); mAct(d.maria); d.maria.h.equip('mauser', GUNS); d.maria.h.drawn = 1; d.maria.h.updateGunVis(); d.maria.ride = true; d.mariaRide = true; d.mariaDone = 0;
    HUD.big('Maria Bonita!'); HUD.toast('Uma amazona rasga a névoa a galope...');
  }
  if (d.mariaRide && d.mariaHorse) {
    const q = d.mariaHorse.h, P = lamp.pos; let dx = P.x - q.root.position.x, dz = P.z - q.root.position.z; const dist = Math.hypot(dx, dz);
    if (!d.mariaDone) {
      if (dist > 3) { q.root.rotation.y = dampAng(q.root.rotation.y, Math.atan2(dx, dz), 5, dt); q.root.position.x += Math.sin(q.root.rotation.y) * 11 * dt; q.root.position.z += Math.cos(q.root.rotation.y) * 11 * dt; q.root.position.y = groundY(q.root.position.x, q.root.position.z); q.speed = 11; }
      else { d.mariaDone = 1; q.speed = 0; lamp.h.setPos(0, -50, 0, 0); lamp.alive = false; lamp.removed || (lamp.h.root.visible = false); HUD.card('RESGATE NA NÉVOA', 'Maria Bonita', 'Ela puxa Lampião para a garupa e ri na cara do Exército. O casal some na névoa antes que você alcance.', 5, false); d.rescT = 0; }
    } else if (d.mariaDone === 1) {
      d.rescT += dt; q.root.rotation.y = dampAng(q.root.rotation.y, Math.atan2(-60, 10), 4, dt); q.root.position.x += Math.sin(q.root.rotation.y) * 12 * dt; q.root.position.z += Math.cos(q.root.rotation.y) * 12 * dt; q.root.position.y = groundY(q.root.position.x, q.root.position.z); q.speed = 12;
      if (d.rescT > 5) { d.mariaDone = 2; for (const a of [d.mariaHorse, d.maria]) if (a && !a.removed) { a.mission = false; removeActor(a); } d.mariaRide = false; for (const a of ACT) if (a.role === 'law' && a.alive) { a.st = 'leave'; a.hostile = false; a.cover = null; } d.phase = 'end'; d.t = 3; }
    }
  }
}

/* =====================================================================
   ATO V — Grota Seca: a última trilha
   ===================================================================== */
const EXITS = [[58, 8], [58, -44]];
defAct({
  title: 'Grota Seca', start: [28, -6],
  intro: 'Julho de 1938. Cercado pela volante, Lampião se esconde na Grota Seca. Dessa vez não há fuga: reúna as últimas três pistas, feche as duas saídas e acabe com isso.',
  hint: 'o leito seco do rio e a trilha',
  band: { name: 'Grota Seca', x: 58, z: -18, r: 16 }, unlock: 'A grota tem só duas saídas, ao norte e ao sul. Feche as duas e encare Lampião — com o Sangue nos Olhos cheio.',
  clues: [
    { id: 'cartas', type: 'obj', x: 30, z: -30, title: 'Cartas de um coronel', text: 'Cartas ao coronel Antônio, que protege Lampião: "Escondam-no na Grota Seca, que só tem duas saídas."' },
    { id: 'alpercatas', type: 'track', x: 43, z: -6, dir: 1.6, title: 'Alpercatas no leito do rio', text: 'Dezenas de alpercatas de couro cru e um rastro de saco de munição. Todos vão para a grota.' },
    { id: 'desertor', type: 'npc', who: 'o desertor', x: 32, z: 12, look: () => LOOKS.bandit(), title: 'O cabra desertor', text: '"Eu fugi do bando... Lampião está bebendo na fogueira com Maria Bonita. Só tem duas saídas, norte e sul."', textTalk: '"Obrigado por não atirar, Altivo. Lampião e Maria estão perto da fogueira. Há dois portais de pedra, ao norte e ao sul."', textPress: 'O desertor cai de joelhos: "Na fogueira! Dois portais, norte e sul! Poupe minha vida!"' },
  ],
  begin(d) {
    d.guards = []; d.guards.push(...spawnCab(2, 52, 0, 4, 'v1', { gest: 'talk' })); d.guards.push(...spawnCab(2, 66, -10, 3, 'v2', { gest: 'sit' })); d.guards.push(...spawnCab(2, 50, -30, 4, 'v3', { gest: 'talk' })); d.guards.push(...spawnCab(2, 66, -34, 3, 'v4', { gest: null }));
    d.lamp = spawnBoss('Lampião', bossLook(), 58, -18, 420, 'mauser', 'v5'); d.lamp.gest = 'sit'; d.lamp.h.gesture = 'sit'; d.guards.push(d.lamp);
    d.exitDone = [false, false]; d.phase = 'stealth'; d.noCamp = true; d.obj = 'Feche as <b>duas saídas</b> da grota · 0/2'; d.tgt = null; d.holdT = 0; G.finalSN = true;
    HUD.card('ATO V', 'Grota Seca', 'Sem fuga. Passe pelos cabras sem alarme, feche as saídas (E junto ao portal) e enfrente Lampião.', 6, false);
  },
  scene(d, dt, rdt) {
    if (d.phase === 'stealth') {
      const n = d.exitDone.filter(Boolean).length; d.obj = `Feche as <b>duas saídas</b> da grota · ${n}/2`;
      const todo = EXITS.map((e, i) => d.exitDone[i] ? null : { x: e[0], z: e[1] }).filter(Boolean); d.tgt = todo.length ? nearestOf(todo, PL.a.pos) : { x: 58, z: -18 };
      if (n === 2) { d.phase = 'fight'; PL.sf = 100; d.obj = 'Derrote <b>Lampião</b> — sem escapatória'; d.tgt = d.lamp.pos; HUD.big('LAMPIÃO!'); for (const a of alive(d.guards)) { if (a.st === 'idle') { a.st = 'combat'; a.sub = 'move'; a.coverT = 0; a.cover = null; } } HUD.card('SEM ESCAPATÓRIA', 'O duelo final', 'Lampião é rápido e mira bem. Q marca alvos em câmera lenta: marque a cabeça, solte e deixe a rajada falar.', 6, false); }
    } else if (d.phase === 'fight') {
      d.tgt = d.lamp.alive ? d.lamp.pos : null; d.sfT = (d.sfT || 0) + dt; if (d.sfT > 25) { d.sfT = 0; PL.sf = Math.min(100, PL.sf + 30); }
      if (d.lamp.alive && d.lamp.hp < d.lamp.maxHp * .16 && !d.lampSurr) lampSurrender(d);
    } else if (d.phase === 'choice') {
      d.tgt = d.lamp.pos; if (d.choice) { d.phase = 'end'; d.t = 7; }
    } else if (d.phase === 'end') { d.t -= dt; if (d.t <= 0) { d.noCamp = false; G.finalSN = false; return DONE; } }
  },
  onHurt(a, src, zone) { if (this && 0) return; },
});
function lampSurrender(d) {
  const a = d.lamp; d.lampSurr = true; a.hp = a.maxHp * .16; a.role = 'lampx'; a.hostile = false; a.st = 'idle'; a.weapon = null; a.h.equip(null, GUNS); a.h.aim = 0; a.h.gesture = 'handsUp'; a.noKill = true;
  for (const o of d.guards) if (o !== a && o.alive) { o.st = 'leave'; o.hostile = false; }
  if (PL.sfOn) endSN(); d.phase = 'choice'; d.obj = 'Decida o destino de <b>Lampião</b>'; HUD.card('LAMPIÃO CAI DE JOELHOS', 'Cabra macho, cabra caído', 'A Mauser vazia no chão. A grota inteira escuta o seu próximo passo.', 5, false);
}
// bloquear as saídas + decisão final
const _campCtx1 = campContext;
campContext = function () { // eslint-disable-line no-func-assign
  const d = MIS.d, P = PL.a.pos;
  if (d && d.phase === 'stealth' && MIS.i === 4) for (let i = 0; i < 2; i++) if (!d.exitDone[i] && flat({ x: EXITS[i][0], z: EXITS[i][1] }, P) < 4.2)
    return { label: 'Fechar a saída da grota', btn: 'FECHAR', fn: () => { d.exitDone[i] = true; PL.busy = 1.6; PL.h.gesture = 'skin'; PL.gestT = 1.6; blockExit(EXITS[i]); HUD.toast(`Saída ${i ? 'sul' : 'norte'} bloqueada.`, 2.5); AUD.thud(PL.a.pos, 1); } };
  if (d && d.phase === 'choice' && flat(d.lamp.pos, P) < 6) return { label: 'Decidir o destino de Lampião', btn: 'DECIDIR', fn: () => openShop({ type: 'FIM', name: 'O destino de Lampião', town: 'Grota Seca' }) };
  return _campCtx1();
};
function blockExit(e) {
  const F = new Frame(B, e[0], groundY(e[0], e[1]), e[1], 0);
  const g = new THREE.Group(); const mat = new THREE.MeshLambertMaterial({ color: 0x6a5a4a });
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + (i % 3) * .3, 0), mat); m.position.set((i - 3) * 1.8, .9, (i % 2) * .5); m.rotation.set(i, i * 2, 0); m.castShadow = true; g.add(m); }
  g.position.set(e[0], groundY(e[0], e[1]), e[1]); scene.add(g); MIS.meshes.push(g); addWall(e[0] - 7, e[0] + 7, e[1] - 1.6, e[1] + 1.6, 3.5, null, 'rock');
}
function endingItems(it) {
  it('Entregar Lampião à Justiça', 'Amarre e leve ao juiz, vivo. O sertão vai falar disso por gerações.', 0, () => true, () => chooseEnding('justica'), 'ENTREGAR');
  it('Fazer justiça com as próprias mãos', 'Terminar o que o bando começou em Inhamuns. Sem juiz nem testemunha.', 0, () => true, () => chooseEnding('vinganca'), 'EXECUTAR');
}
function chooseEnding(kind) {
  const d = MIS.d, R = G.resp, T = G.temor;
  G.ending = kind === 'justica' ? (R >= T ? 'justica' : 'amarga_j') : (T > R ? 'medo' : 'amarga_m');
  closeShop(); if (d) { d.choice = kind; d.lamp.mission = false; if (kind === 'vinganca') { d.lamp.noKill = false; killActor(d.lamp, _av.set(0, 0, 1), 'torso', PL.a); } else { d.lamp.h.gesture = 'cower'; } }
  saveGame();
}
const ENDINGS = {
  justica: ['FINAL · JUSTIÇA E RESPEITO', 'Cabra macho de palavra', 'Altivo entrega Lampião vivo ao juiz de Crato. O sertão, que o conheceu pelo respeito que dava e recebia, o recebe de volta como homem de palavra. A casa nos Inhamuns é reconstruída com mutirão. A volante o saúda; a rezadeira reza por ele. O rastro termina em paz.'],
  amarga_j: ['FINAL · A JUSTIÇA AMARGA', 'Entregue, mas temido', 'Altivo entrega Lampião, mas o sertão só lembra do medo que ele semeou. O juiz o recebe de mau jeito e a volante o vigia. A justiça foi feita, sem o amor de ninguém. O rastro termina frio.'],
  medo: ['FINAL · LEI DO MEDO', 'O novo temor do sertão', 'Altivo executa Lampião sem julgamento. O nome Feitosa passa a ser dito baixo nas bodegas: onde ele chega, a conversa para. O sertão está livre do bando, e refém do homem que o livrou. O rastro termina em silêncio.'],
  amarga_m: ['FINAL · A VINGANÇA AMARGA', 'A mão que não precisava', 'Altivo mata Lampião, mas todo mundo sabia que dava para entregá-lo. O Respeito que juntou pesa agora como acusação. A volante fecha os olhos; as viúvas, não. O rastro termina em dúvida.'],
};
function showEnding() {
  const e = ENDINGS[G.ending] || ENDINGS.justica;
  HUD.card(e[0], e[1], e[2] + `  (Respeito ${Math.round(G.resp)} · Temor ${Math.round(G.temor)} · cabras abatidos ${G.kills})`, 14, true); saveGame();
}

// pilar do Respeito: peregrinos são civis para efeito de crime
const _oak = onActorKilled;
onActorKilled = function (a, src, zone) { // eslint-disable-line no-func-assign
  if (src === PL.a && (a.role === 'pilgrim')) { crime('murder', a); addResp(-14, 'matou um peregrino'); addTemor(8); return; }
  return _oak(a, src, zone);
};
