/* Cabra Macho — atores: cangaceiros, soldados da volante, sertanejos, comerciantes, veados e cavalos.
   IA de tiroteio: procura cobertura do lado oposto ao jogador, espia, atira em rajadas curtas,
   muda de lugar quando é flanqueada e avança quando perde o jogador de vista. */
'use strict';

const ACT = [];            // todos os atores do mundo
const SHOOTABLE = [];      // atores visíveis perto do jogador (alvos dos tiros dele)
const UPV = new V3(0, 1, 0);
const _av = new V3(), _av2 = new V3(), _av3 = new V3(), _av4 = new V3(), _ad = new V3(), _ae = new V3(), _aw = [], _acov = [], _plt = [null];
const WORLD_R = 252;

// armas dos NPCs: dano no jogador, chumbos, cadência [mín, máx], pente, recarga (s), alcance, distância preferida, erro relativo
const NPCW = {
  revolver: { dmg: 11, pellets: 1, rate: [.8, 1.5], mag: 6, reload: 2.6, range: 70, pref: 13, err: 1 },
  rifle: { dmg: 17, pellets: 1, rate: [1.4, 2.3], mag: 8, reload: 3.4, range: 140, pref: 22, err: .75 },
  peixeira: { dmg: 0, pellets: 0, rate: [9, 9], mag: 1, reload: 1, range: 2, pref: 2, err: 1 },
  mauser: { dmg: 21, pellets: 1, rate: [1.9, 2.9], mag: 5, reload: 3.6, range: 170, pref: 30, err: .6 },
  shotgun: { dmg: 6, pellets: 6, rate: [1.5, 2.4], mag: 2, reload: 2.8, range: 26, pref: 8, err: 2.4 },
};

class Actor {
  constructor(role, h, o = {}) {
    this.role = role; this.h = h; this.kind = h instanceof Quad ? 'quad' : 'human';
    this.team = o.team || 'civ'; this.hp = this.maxHp = o.hp || (this.kind === 'quad' ? 70 : 100);
    this.alive = true; this.deadT = 0; this.vis = true; this.animAcc = 0; this.animN = 0; this.dist = 0;
    this.vel = new V3(); this.st = o.st || 'idle'; this.sub = ''; this.t = rnd(0, 3); this.subT = 0;
    this.home = h.pos.clone(); this.tx = h.pos.x; this.tz = h.pos.z; this.yawT = h.yaw; this.fa = 0;
    this.radius = this.kind === 'quad' ? .7 : .32; this.turnRate = this.kind === 'quad' ? 4 : 9;
    this.grp = o.grp || null; this.mission = !!o.mission; this.hostile = !!o.hostile; this.skill = o.skill || 1;
    this.cover = null; this.fixedCover = null; this.flank = null; this.coverT = 0; this.chkT = 0; this.cool = rnd(.6, 1.8); this.aimT = 0;
    this.sees = false; this.seeT = rnd(0, .3); this.lastSeen = new V3(); this.lostT = 0; this.spotT = 0; this.combatT = 0;
    this.weapon = o.weapon || null; this.mag = this.weapon ? NPCW[this.weapon].mag : 0; this.reloadT = 0;
    this.zone = o.zone || null; this.room = o.room || null; this.gest = o.gest || null; this.slow = 1.25;
    this.aimedT = 0; this.scareT = 0; this.looted = false; this.skinned = false; this.bloodDone = false; this.stuckT = 0; this.lp = h.pos.clone();
    if (this.weapon && this.kind === 'human') h.equip(this.weapon, GUNS);
    ACT.push(this);
  }
  get pos() { return this.h.root.position; }
}
function removeActor(a) {
  const i = ACT.indexOf(a); if (i >= 0) ACT.splice(i, 1);
  const j = SHOOTABLE.indexOf(a); if (j >= 0) SHOOTABLE.splice(j, 1);
  scene.remove(a.h.root); a.h.mesh.geometry.dispose(); if (a.h.mesh.skeleton) a.h.mesh.skeleton.dispose();
  a.alive = false; a.removed = true;
}
function spawnHuman(role, look, x, z, yaw = 0, o = {}) {
  const h = new Human(look); h.setPos(x, floorY(x, z), z, yaw);
  const a = new Actor(role, h, o); a.yawT = yaw; return a;
}
function spawnQuad(role, look, x, z, yaw = 0, o = {}) {
  const q = new Quad(look); q.root.position.set(x, groundY(x, z), z); q.root.rotation.y = yaw;
  const a = new Actor(role, q, o); a.yawT = yaw; return a;
}

/* ---------- terreno andável ---------- */
function outOfWorld(x, z) { return Math.abs(x) > WORLD_R || Math.abs(z) > WORLD_R; }
function deepWater(x, z) { return seaMask(x, z) > .35 && groundY(x, z) < SEA_Y - .75 && floorY(x, z) < SEA_Y; }
function steepAt(ox, oz, x, z) { // subindo uma encosta íngreme demais
  if (groundY(x, z) <= groundY(ox, oz) + .01) return false;
  groundNormal(x, z, _av4); return _av4.y < .6;
}
function walkable(x, z) { return !outOfWorld(x, z) && !deepWater(x, z) && !pointBlocked(x, floorY(x, z) + .6, z); }

/* ---------- locomoção: velocidade com inércia, colisão e parâmetros de animação ---------- */
function locomote(a, vx, vz, face, dt, acc = 7) {
  const h = a.h, p = h.root.position, ox = p.x, oz = p.z, v0 = Math.hypot(a.vel.x, a.vel.z);
  a.vel.x = damp(a.vel.x, vx, acc, dt); a.vel.z = damp(a.vel.z, vz, acc, dt);
  p.x += a.vel.x * dt; p.z += a.vel.z * dt;
  collideCircle(p, a.radius, p.y);
  if (deepWater(p.x, p.z) || outOfWorld(p.x, p.z) || steepAt(ox, oz, p.x, p.z)) { p.x = ox; p.z = oz; a.vel.multiplyScalar(.3); }
  const sp = dt > 1e-5 ? Math.hypot(p.x - ox, p.z - oz) / dt : 0, y0 = h.root.rotation.y;
  if (face !== null && face !== undefined) h.root.rotation.y = dampAng(y0, face, a.turnRate, dt);
  const yr = dt > 1e-5 ? angDiff(y0, h.root.rotation.y) / dt : 0;
  h.speed = damp(h.speed, sp, 12, dt); h.turn = damp(h.turn, yr, 8, dt);
  if (a.kind === 'human') {
    h.accel = damp(h.accel, dt > 1e-5 ? (Math.hypot(a.vel.x, a.vel.z) - v0) / dt : 0, 5, dt);
    h.moveAng = sp > .15 ? angDiff(h.root.rotation.y, Math.atan2(a.vel.x, a.vel.z)) : h.moveAng * .9;
  }
  const gy = a.kind === 'quad' ? groundY(p.x, p.z) : floorY(p.x, p.z);
  p.y = Math.abs(gy - p.y) > 1.2 ? gy : damp(p.y, gy, 18, dt);
  return sp;
}
function actorChest(a, out) {
  out.copy(a.pos);
  if (a.kind === 'quad') { out.y += 1.35 * a.h.scale; return out; }
  const g = a.h.gesture; out.y += (g === 'crouch' || g === 'cower' ? .82 : a.alive ? 1.3 : .3) * a.h.scale; return out;
}
function canSee(a, b) {
  _av.copy(a.pos); _av.y += (a.h.gesture === 'crouch' ? 1.05 : 1.55) * a.h.scale; actorChest(b, _av2);
  return lineOfSight(_av, _av2);
}

/* ---------- cobertura ---------- */
// procura uma parede/caixa/carroça entre o ator e o jogador, a uma distância boa para a arma dele
function findCover(a, tp, pref) {
  const p = a.pos; nearWalls(p.x, p.z, 17, _aw); _acov.length = 0;
  for (const w of _aw) {
    const wx = w.x1 - w.x0, wz = w.z1 - w.z0; if ((wx < .5 && wz < .5) || wx > 26 || wz > 26) continue;
    const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, top = w.y1 - groundY(cx, cz); if (top < .8) continue;
    let dx = cx - tp.x, dz = cz - tp.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const ext = Math.abs(dx) * wx / 2 + Math.abs(dz) * wz / 2 + .55;
    const x = cx + dx * ext, z = cz + dz * ext, d1 = Math.hypot(x - p.x, z - p.z), d2 = Math.hypot(x - tp.x, z - tp.z);
    if (d2 < 6 || d1 > 20) continue;
    let taken = false; for (const o of ACT) if (o !== a && o.alive && o.cover && Math.abs(o.cover.x - x) + Math.abs(o.cover.z - z) < 1.6) { taken = true; break; }
    if (taken) continue;
    const low = top < 1.45;
    _acov.push({ x, z, low, dx, dz, hx: wx / 2, hz: wz / 2, s: d1 + Math.abs(d2 - pref) * .45 + (low ? 1 : 0) + Math.random() * 1.5 });
  }
  _acov.sort((u, v) => u.s - v.s);
  for (let i = 0, n = Math.min(5, _acov.length); i < n; i++) {
    const c = _acov[i], fy = floorY(c.x, c.z);
    if (pointBlocked(c.x, fy + .6, c.z) || deepWater(c.x, c.z) || outOfWorld(c.x, c.z)) continue;
    _av3.set(tp.x, tp.y + 1.45, tp.z); _av4.set(c.x, fy + (c.low ? .7 : 1.3), c.z);
    if (lineOfSight(_av3, _av4)) continue; // não esconde nada
    // ponto de espiar: atrás de cobertura baixa basta levantar; atrás de alta, um passo além da quina
    let px = c.x, pz = c.z, low = c.low;
    if (!low) {
      const sx = -c.dz, sz = c.dx, half = Math.abs(sx) * c.hx + Math.abs(sz) * c.hz + .5;
      let side = ((p.x - c.x) * sx + (p.z - c.z) * sz) >= 0 ? 1 : -1, ok = false;
      for (let k = 0; k < 2 && !ok; k++, side = -side) {
        const qx = c.x + sx * side * half, qz = c.z + sz * side * half;
        if (walkable(qx, qz)) { px = qx; pz = qz; ok = true; }
      }
      if (!ok) low = true;
    }
    return { x: c.x, z: c.z, low, px, pz };
  }
  return null;
}
// ponto para se posicionar quando não há cobertura: um arco em volta do jogador
function flankPoint(a, tp, pref) {
  const p = a.pos; let ang = Math.atan2(p.x - tp.x, p.z - tp.z) + rnd(-.9, .9); const r = clamp(pref + rnd(-3, 3), 6, 30);
  for (let k = 0; k < 6; k++) {
    const x = tp.x + Math.sin(ang) * r, z = tp.z + Math.cos(ang) * r;
    if (walkable(x, z)) return new V3(x, 0, z);
    ang += rnd(-1.3, 1.3);
  }
  return new V3(p.x, 0, p.z);
}
function alertGroup(a) {
  let started = false;
  for (const o of ACT) if (o.alive && o.st === 'idle' && (o === a || (a.grp && o.grp === a.grp))) {
    o.st = 'combat'; o.sub = 'move'; o.coverT = rnd(0, .6); o.cover = null; o.h.gesture = null; o.combatT = 0; o.lostT = 0; started = true;
    if (o.team === 'gang' && G.temor >= 50 && !o.boss) o.hesT = rnd(1.2, 2.4); // o nome de Altivo faz o cabra hesitar
    if (PL.a) o.lastSeen.copy(PL.a.pos);
  }
  if (started && typeof onCombatStart === 'function') onCombatStart(a);
}

/* ---------- tiros dos NPCs ---------- */
function npcShoot(a, moving) {
  const W = NPCW[a.weapon], h = a.h, P = PL.a; _plt[0] = P;
  const mz = h.muzzleWorld(_av3);
  actorChest(P, _av4); _av4.y += rnd(-.2, .35);
  const dir = _av4.sub(mz); const dist = dir.length(); dir.normalize();
  const pv = PL.mounted ? HORSE.speed : PL.speed;
  let err = (.042 + dist * .0007 + pv * .011 + (a.combatT < 1.6 ? .035 : 0)) * a.skill * W.err * (moving ? 1.8 : 1);
  if (PL.room && !a.room) err *= 1.3; err *= hardToHit();
  for (let i = 0; i < W.pellets; i++) {
    const d = spreadDir(dir, err, _ad);
    const s = traceShot(mz, d, W.range, _plt, a), end = _ae.copy(s.point);
    if (s.actor === P) { const z = s.zone; damagePlayer(W.dmg * (z === 'head' ? 1.6 : z === 'limb' ? .65 : 1) * (W.pellets > 1 ? clamp(1.3 - s.t / W.range, .3, 1) : 1), d, a, z); }
    else { impactFX(s, d); nearMiss(mz, d, s.t); }
    if (i < 2) TRACER.add(mz, end, [1, .78, .45], .018, .1);
  }
  FX.muzzle(mz, dir); FLASH.add(mz, a.weapon === 'shotgun' ? .7 : .45); AUD.shot(a.weapon, mz, false);
  h.recoil = 1; a.mag--; gunfireEvent(mz, a);
}
// bala passando perto do jogador: zunido e tremor
function nearMiss(o, d, tHit) {
  const P = PL.a.pos; _av.set(P.x - o.x, P.y + 1.5 - o.y, P.z - o.z); const t = _av.dot(d);
  if (t < 2 || t > tHit) return; const miss = Math.sqrt(Math.max(0, _av.lengthSq() - t * t));
  if (miss < 1.6) { _av.copy(o).addScaledVector(d, t); AUD.whiz(_av); CAM.shake = Math.min(1, CAM.shake + .07); }
}

/* ---------- dano ---------- */
function hurtActor(a, dmg, zone, dir, point, src) {
  if (!a.alive) return false;
  if (a.noKill) { FX.blood(point, dir, 4); return false; }
  a.hp -= dmg;
  FX.blood(point, dir, a.kind === 'quad' ? 8 : zone === 'head' ? 16 : 10); AUD.thud(point, 1);
  if (a.hp <= 0) { killActor(a, dir, zone, src); return true; }
  if (a.kind === 'human') a.h.flinch(dir.x, dir.z, zone === 'limb' ? .6 : 1);
  if (typeof onActorHurt === 'function') onActorHurt(a, src, zone);
  return false;
}
function killActor(a, dir, zone, src) {
  a.alive = false; a.hp = 0; a.deadT = 0; a.st = 'dead'; a.cover = null;
  if (a.kind === 'human') {
    a.h.gesture = null; a.h.aim = 0; a.h.reload = 0; a.h.die(dir.x, dir.z, zone === 'head' ? 1.3 : 1);
    if (zone === 'head') { const hat = a.h.knockHat(); if (hat) throwLoose(hat, _av.set(dir.x * 3 + rnd(-.5, .5), 2.6 + Math.random() * 1.6, dir.z * 3 + rnd(-.5, .5)), _av2.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9))); }
  } else a.h.die(dir.x, dir.z);
  if (typeof onActorKilled === 'function') onActorKilled(a, src, zone);
}
function bloodPool(a) {
  if (a.kind === 'human') { a.h.root.updateMatrixWorld(true); a.h.B.spine.getWorldPosition(_av); } else _av.copy(a.pos);
  _av.y = floorY(_av.x, _av.z) + .02; DECAL.add(_av, UPV, a.kind === 'quad' ? .5 : .38, true);
}

/* ---------- eventos de som ---------- */
function gunfireEvent(p, src) {
  for (const a of ACT) {
    if (!a.alive || a === src || a === PL.a) continue; const d = a.pos.distanceTo(p);
    if (a.role === 'civ' && d < 42) civScare(a, p);
    else if ((a.role === 'deer' || a.role === 'criacao') && d < 75) deerFlee(a, p);
    else if ((a.team === 'gang' || a.team === 'law') && a.hostile && a.st === 'idle' && d < 85) alertGroup(a);
    else if (a.role === 'keeper' && d < 20 && a.st === 'idle') a.scareT = rnd(4, 7);
  }
}
function civScare(a, from) {
  if (!a.alive || a.st === 'flee' || a.st === 'cower') return;
  a.h.gesture = null; a.aimedT = 0;
  if (Math.random() < .55) {
    a.st = 'flee'; a.t = rnd(3, 5); const dx = a.pos.x - from.x, dz = a.pos.z - from.z, L = Math.hypot(dx, dz) || 1, z = a.zone;
    a.tx = clamp(a.pos.x + dx / L * 16 + rnd(-4, 4), z.x0 - 8, z.x1 + 8); a.tz = clamp(a.pos.z + dz / L * 16 + rnd(-4, 4), z.z0 - 8, z.z1 + 8);
  } else { a.st = 'cower'; a.t = rnd(5, 9); }
}
function deerFlee(a, from) {
  if (!a.alive) return; if (a.st !== 'flee' && a.dist < 60) AUD.hoof(a.pos, .6);
  a.st = 'flee'; a.t = rnd(5, 8); a.fa = Math.atan2(a.pos.x - from.x, a.pos.z - from.z) + rnd(-.5, .5); a.h.alert = 1; a.h.graze = 0;
}

/* ---------- comportamentos ---------- */
function aiEnemy(a, dt) {
  const h = a.h, P = PL.a, tp = P.pos, p = a.pos;
  if (a.hesT > 0 && a.st === 'combat') { a.hesT -= dt; h.aim = damp(h.aim, 0, 6, dt); locomote(a, 0, 0, Math.atan2(tp.x - p.x, tp.z - p.z), dt); return; }
  const dx = tp.x - p.x, dz = tp.z - p.z, dist = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
  a.seeT -= dt;
  if (a.seeT <= 0) { a.seeT = .2 + Math.random() * .2; a.sees = P.alive && dist < 150 && canSee(a, P); if (a.sees) { a.lastSeen.copy(tp); a.lostT = 0; } }
  a.lostT += dt;
  if (a.st === 'idle' || a.st === 'leave') {
    if (h.drawn) { h.drawn = 0; h.updateGunVis(); }
    h.aim = damp(h.aim, 0, 5, dt); h.reload = 0;
    if (a.st === 'leave') {
      h.gesture = null; const hx = a.home.x - p.x, hz = a.home.z - p.z, L = Math.hypot(hx, hz);
      if (L > 1) locomote(a, hx / L * 1.6, hz / L * 1.6, Math.atan2(hx, hz), dt); else locomote(a, 0, 0, null, dt);
      if (a.dist > 110 || L < 1) removeActor(a);
      return;
    }
    h.gesture = a.gest; locomote(a, 0, 0, a.yawT, dt);
    if (a.hostile && P.alive) {
      const R = (PL.mounted && HORSE.speed > 7 ? 48 : VIVO.duck ? 13 : 32) * (1 - ENV.night * .3) * (1 - ENV.rain * .25) * (Math.abs(angDiff(h.yaw, face)) > 1.75 ? .45 : 1);
      if (a.sees && dist < R) { a.spotT += dt; if (a.spotT > .8) alertGroup(a); } else a.spotT = Math.max(0, a.spotT - dt * .5);
    }
    return;
  }
  if (a.st !== 'combat') return;
  if (a.lostT > 22 && dist > 60) { a.st = 'idle'; a.cover = null; a.h.gesture = null; a.yawT = h.root.rotation.y; a.spotT = 0; return; } // desistiu de procurar
  a.combatT += dt; const W = NPCW[a.weapon];
  if (h.drawn < 1) { h.drawn = 1; h.updateGunVis(); }
  if (!P.alive) { h.aim = damp(h.aim, 0, 3, dt); h.gesture = null; locomote(a, 0, 0, face, dt); return; }
  // recarga
  if (a.mag <= 0 && a.reloadT <= 0) { a.reloadT = W.reload; if (a.sub === 'peek') a.sub = 'back'; }
  if (a.reloadT > 0) { a.reloadT -= dt; h.reload = Math.min(1, h.reload + dt * 4); if (a.reloadT <= 0) a.mag = W.mag; } else h.reload = Math.max(0, h.reload - dt * 5);
  a.cool -= dt; a.coverT -= dt;
  // escolhe posição: cobertura do lado oposto ao jogador, ou um ponto de flanco
  if (a.coverT <= 0 || (a.sub === 'move' && !a.cover && !a.flank)) {
    a.coverT = rnd(9, 15);
    const c = a.fixedCover || (dist < 70 ? findCover(a, a.lostT < 6 ? tp : a.lastSeen, W.pref) : null);
    a.cover = c; a.sub = 'move'; a.flank = c ? null : flankPoint(a, a.lostT < 6 ? tp : a.lastSeen, W.pref); a.stuckT = 0; a.lp.copy(p);
  }
  // flanqueado: o jogador enxerga o esconderijo
  if (a.cover && a.sub === 'hide' && !a.fixedCover) {
    a.chkT -= dt;
    if (a.chkT <= 0) { a.chkT = .7; _av3.set(tp.x, tp.y + 1.45, tp.z); _av4.set(a.cover.x, floorY(a.cover.x, a.cover.z) + (a.cover.low ? .7 : 1.2), a.cover.z); if (lineOfSight(_av3, _av4)) a.coverT = 0; }
  }
  // perdeu o jogador de vista há muito tempo: avança para onde o viu por último
  if (a.lostT > 9 && (a.sub === 'hide' || a.sub === 'skirm') && !a.fixedCover) { a.cover = null; a.flank = flankPoint(a, a.lastSeen, 6); a.sub = 'move'; a.lostT = 4; a.coverT = rnd(8, 12); }
  let wantAim = false; const run = a.role === 'boss' ? 3.8 : 4.3;
  if (a.sub === 'move') {
    const T = a.cover || a.flank, gx = T.x - p.x, gz = T.z - p.z, L = Math.hypot(gx, gz);
    h.gesture = null;
    if (L < .45) { a.sub = a.cover ? 'hide' : 'skirm'; a.subT = a.cover ? rnd(.5, 1.6) : rnd(1.8, 3.2); locomote(a, 0, 0, face, dt); }
    else {
      locomote(a, gx / L * run, gz / L * run, dist < 14 ? face : Math.atan2(gx, gz), dt, 8);
      wantAim = a.sees && dist < Math.min(25, W.range * .6) && a.mag > 0;
      a.stuckT += dt; if (a.stuckT > 1.3) { if (a.lp.distanceTo(p) < .5) { a.coverT = 0; a.cover = null; } a.stuckT = 0; a.lp.copy(p); }
    }
  } else if (a.sub === 'hide') {
    locomote(a, 0, 0, face, dt); h.gesture = a.cover && a.cover.low ? 'crouch' : null;
    a.subT -= dt; if (a.subT <= 0 && a.reloadT <= 0) { a.sub = 'peek'; a.subT = rnd(1.6, 3.4); a.aimT = 0; }
  } else if (a.sub === 'peek') {
    h.gesture = null; const c = a.cover; if (!c) { a.sub = 'move'; a.coverT = 0; return; }
    const gx = c.px - p.x, gz = c.pz - p.z, L = Math.hypot(gx, gz);
    if (L > .2) locomote(a, gx / L * 2.2, gz / L * 2.2, face, dt, 10); else locomote(a, 0, 0, face, dt);
    wantAim = true; a.subT -= dt;
    if (a.subT <= 0 || a.reloadT > 0) a.sub = 'back';
  } else if (a.sub === 'back') {
    h.gesture = null; const c = a.cover; if (!c) { a.sub = 'move'; a.coverT = 0; return; }
    const gx = c.x - p.x, gz = c.z - p.z, L = Math.hypot(gx, gz);
    if (L < .3) { a.sub = 'hide'; a.subT = rnd(.8, 2.2); locomote(a, 0, 0, face, dt); } else locomote(a, gx / L * 2.4, gz / L * 2.4, face, dt, 10);
  } else { // 'skirm': sem cobertura, atira de pé e depois muda de lugar
    h.gesture = null; locomote(a, 0, 0, face, dt); wantAim = true; a.subT -= dt;
    if (a.subT <= 0) { a.flank = flankPoint(a, tp, W.pref); a.sub = 'move'; }
  }
  // mira e tiro
  h.aim = damp(h.aim, wantAim && a.reloadT <= 0 ? 1 : 0, 7, dt);
  h.aimYaw = 0; h.aimPitch = clamp(Math.atan2(tp.y + 1.3 - (p.y + 1.45), Math.max(dist, 1)) / .85, -.9, .9);
  if (wantAim && a.sees && a.reloadT <= 0) {
    a.aimT += dt;
    if (a.aimT > .45 && a.cool <= 0 && a.mag > 0 && h.aim > .7 && dist < W.range) { npcShoot(a, a.sub === 'move'); a.cool = rnd(W.rate[0], W.rate[1]) * (a.sub === 'move' ? 1.6 : 1); }
  } else a.aimT = Math.max(0, a.aimT - dt);
}
function aiCiv(a, dt) {
  const h = a.h, z = a.zone, p = a.pos, P = PL.a;
  if (a.aimedT > 0 && a.st !== 'flee' && a.st !== 'cower') { a.aimedT -= dt; h.gesture = 'handsUp'; locomote(a, 0, 0, Math.atan2(P.pos.x - p.x, P.pos.z - p.z), dt); return; }
  a.t -= dt;
  if (a.st === 'walk' || a.st === 'flee') {
    const sp = a.st === 'flee' ? 4.4 : a.slow, dx = a.tx - p.x, dz = a.tz - p.z, L = Math.hypot(dx, dz);
    h.gesture = null;
    if (L < .5 || (a.st === 'flee' && a.t <= 0)) {
      if (a.st === 'flee') { a.st = 'cower'; a.t = rnd(5, 9); } else { a.st = 'idle'; a.t = rnd(2, 8); a.gest = Math.random() < .45 ? 'talk' : null; a.yawT = h.yaw + rnd(-1.2, 1.2); }
    } else {
      locomote(a, dx / L * sp, dz / L * sp, Math.atan2(dx, dz), dt, 5);
      a.stuckT += dt; if (a.stuckT > 2) { if (a.lp.distanceTo(p) < .6) { a.st = 'idle'; a.t = .5; } a.stuckT = 0; a.lp.copy(p); }
    }
  } else if (a.st === 'cower') { h.gesture = 'cower'; locomote(a, 0, 0, null, dt); if (a.t <= 0) { a.st = 'idle'; a.t = rnd(1, 3); } }
  else {
    h.gesture = a.gest; locomote(a, 0, 0, a.yawT, dt);
    if (a.t <= 0) { a.tx = rnd(z.x0, z.x1); a.tz = rnd(z.z0, z.z1); a.st = 'walk'; a.gest = null; a.stuckT = 0; a.lp.copy(p); }
  }
  // olha para o jogador quando ele passa perto
  const d = a.dist; h.lookYaw = damp(h.lookYaw, d < 7 && P.alive ? clamp(angDiff(h.yaw, Math.atan2(P.pos.x - p.x, P.pos.z - p.z)), -1.1, 1.1) : 0, 3, dt);
}
function aiKeeper(a, dt) {
  const h = a.h, r = a.room, P = PL.a;
  if (a.st === 'combat') { aiEnemy(a, dt); return; }
  a.t += dt;
  if (a.st === 'robbed') { h.gesture = 'handsUp'; if (!LAW.wanted && PL.room !== r) a.st = 'idle'; }
  else if (a.aimedT > 0) { a.aimedT -= dt; h.gesture = 'handsUp'; }
  else if (a.scareT > 0) { a.scareT -= dt; h.gesture = 'cower'; }
  else {
    const d = PL.room === r && P.alive ? Math.hypot(P.pos.x - a.pos.x, P.pos.z - a.pos.z) : 99;
    h.gesture = d < 3.4 ? 'talk' : r.type === 'BAR' ? 'wipe' : r.type === 'BANCO' ? null : (Math.sin(a.t * .3) > .5 ? 'talk' : null);
  }
  const d = PL.room === r ? Math.hypot(P.pos.x - a.pos.x, P.pos.z - a.pos.z) : 99;
  h.lookYaw = damp(h.lookYaw, d < 7 ? clamp(angDiff(h.yaw, Math.atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z)), -1.2, 1.2) : 0, 4, dt);
  h.speed = 0; h.root.rotation.y = dampAng(h.root.rotation.y, a.yawT, 4, dt);
}
function aiDeer(a, dt) {
  const q = a.h, p = a.pos, P = PL.a.pos, d = a.dist;
  if (a.st === 'flee') {
    a.t -= dt;
    const ax = p.x + Math.sin(a.fa) * 3, az = p.z + Math.cos(a.fa) * 3;
    if (!walkable(ax, az) || steepAt(p.x, p.z, ax, az)) a.fa += (Math.random() < .5 ? 1 : -1) * 1.3;
    const sp = a.t > 1 ? 10.5 : 4;
    locomote(a, Math.sin(a.fa) * sp, Math.cos(a.fa) * sp, a.fa, dt, 3);
    if (a.t <= 0) { a.st = 'graze'; a.t = rnd(4, 9); a.home.copy(p); q.alert = 0; }
    return;
  }
  const noise = a.role === 'criacao' ? (PL.a.alive ? (PL.mounted ? HORSE.speed : PL.speed) * 1.1 - 10 : -99) : VIVO.duck ? -5 : PL.a.alive ? (PL.mounted ? HORSE.speed * 2.6 : PL.speed * 3) : -99, R = 13 + noise;
  if (d < R) { a.spotT += dt; q.alert = 1; if (a.spotT > .45) deerFlee(a, P); }
  else { a.spotT = Math.max(0, a.spotT - dt); q.alert = d < R + 10 ? 1 : 0; }
  if (a.st === 'walk') {
    const dx = a.tx - p.x, dz = a.tz - p.z, L = Math.hypot(dx, dz);
    if (L < .6) { a.st = 'graze'; a.t = rnd(5, 12); } else locomote(a, dx / L * 1.1, dz / L * 1.1, Math.atan2(dx, dz), dt, 3);
  } else {
    locomote(a, 0, 0, null, dt, 4); a.t -= dt;
    if (a.t <= 0) { const g = rnd(0, TAU), r = rnd(3, 10), x = a.home.x + Math.sin(g) * r, z = a.home.z + Math.cos(g) * r; if (walkable(x, z)) { a.tx = x; a.tz = z; a.st = 'walk'; } else a.t = 1; }
  }
}

/* ---------- população inicial ---------- */
const HERDS = [{ x: 108, z: 14 }, { x: -116, z: 2 }, { x: 6, z: 116 }];
const DEER_RESPAWN = [];
function spawnDeer(x, z, buck, o = {}) {
  const look = Object.assign({}, DEER_LOOK, buck ? { antlers: true, scale: .68 } : {});
  const a = spawnQuad('deer', look, x, z, rnd(0, TAU), Object.assign({ team: 'animal', hp: 55 }, o)); a.st = 'graze'; a.t = rnd(1, 8); return a;
}
function herdSpot(hd, r = 12) {
  for (let k = 0; k < 12; k++) { const x = hd.x + rnd(-r, r), z = hd.z + rnd(-r, r); if (walkable(x, z)) return [x, z]; }
  return [hd.x, hd.z];
}
function spawnPopulation() {
  const counts = { 'Cococi': 6, 'Quixadá': 8, 'Missão Velha': 4, 'Serra do Pereiro': 3, 'Crato-Juazeiro': 9 };
  for (const z of CIVZONES) for (let i = 0; i < (counts[z.town] || 3); i++) {
    const look = z.town === 'Crato-Juazeiro' && Math.random() < .5 ? LOOKS.romeiro() : Math.random() < .38 ? LOOKS.townswoman() : LOOKS.townsman();
    const a = spawnHuman('civ', look, rnd(z.x0, z.x1), rnd(z.z0, z.z1), rnd(0, TAU), { team: 'civ', zone: z, hp: 60 });
    a.slow = rnd(1.05, 1.4); a.st = 'idle'; a.t = rnd(0, 6); a.gest = Math.random() < .4 ? 'talk' : null;
  }
  for (const r of ROOMS) respawnKeeper(r);
  for (const hd of HERDS) for (let i = 0; i < 4; i++) { const [x, z] = herdSpot(hd); spawnDeer(x, z, i === 0); }
  // cavalos amarrados perto dos cochos
  for (const [x, z, yaw, c] of [[-3.3, -.3, -HP, 2], [3.4, 12.2, HP, 3], [-38, -54.3, 0, 1], [-92, -60.9, Math.PI, 4]]) {
    const a = spawnQuad('horse2', HORSE_COATS[c], x, z, yaw, { team: 'animal', hp: 200 }); a.h.cycle = Math.random();
  }
}

/* ---------- atualização de todos os NPCs ---------- */
function updateActors(dt, PP) {
  SHOOTABLE.length = 0;
  for (let i = ACT.length - 1; i >= 0; i--) {
    const a = ACT[i]; if (!a || a === PL.a || a === HORSE.a) continue;
    const p = a.pos, d = a.dist = Math.hypot(p.x - PP.x, p.z - PP.z);
    a.vis = d < (a.kind === 'quad' ? 185 : 150) && (!a.room || d < 45);
    if (a.h.root.visible !== a.vis) a.h.root.visible = a.vis;
    if (a.vis && (a.alive || a.deadT < 3)) SHOOTABLE.push(a);
    if (!a.alive) {
      a.deadT += dt; if (!a.bloodDone && a.deadT > 1.1 && a.vis) { a.bloodDone = true; bloodPool(a); }
      if (a.vis && a.deadT < 4) animate(a, dt, d);
      // cadáveres de cidadãos e veados somem longe da vista; a cidade e a manada se repõem
      if (a.deadT > 90 && d > 90 && !a.mission) { removeActor(a); if (a.role === 'civ') respawnCiv(a.zone); if (a.role === 'keeper') respawnKeeper(a.room); if (a.role === 'deer') DEER_RESPAWN.push(60); }
      continue;
    }
    if (a.role === 'bandit' || a.role === 'boss' || a.role === 'law') aiEnemy(a, dt);
    else if (a.role === 'civ') { if (d < 120) aiCiv(a, dt); }
    else if (a.role === 'keeper') { if (d < 45 || a.st === 'combat') aiKeeper(a, dt); }
    else if (a.role === 'deer') { if (d < 170) aiDeer(a, dt); }
    if (a.removed) continue;
    if (a.vis) animate(a, dt, d);
  }
  for (let i = DEER_RESPAWN.length - 1; i >= 0; i--) { DEER_RESPAWN[i] -= dt; if (DEER_RESPAWN[i] <= 0) { DEER_RESPAWN.splice(i, 1); const hd = pick(HERDS); if (Math.hypot(hd.x - PP.x, hd.z - PP.z) > 70) { const [x, z] = herdSpot(hd); spawnDeer(x, z, Math.random() < .3); } else DEER_RESPAWN.push(20); } }
}
function respawnKeeper(r) {
  if (!r || !r.keeper) return; const k = spawnHuman('keeper', LOOKS.keeper(r.type), r.keeper.x, r.keeper.z, r.keeperYaw, { team: 'civ', room: r, hp: 70 }); k.yawT = r.keeperYaw; r.keeperA = k;
}
function respawnCiv(z) {
  if (!z) return; const look = z.town === 'Crato-Juazeiro' && Math.random() < .5 ? LOOKS.romeiro() : Math.random() < .38 ? LOOKS.townswoman() : LOOKS.townsman();
  const a = spawnHuman('civ', look, rnd(z.x0, z.x1), rnd(z.z0, z.z1), rnd(0, TAU), { team: 'civ', zone: z, hp: 60 }); a.slow = rnd(1.05, 1.4);
}
function animate(a, dt, d) {
  const every = d < 35 ? 1 : d < 80 ? 2 : 4; a.animAcc += dt; a.animN++;
  if (a.animN >= every) { a.h.update(a.animAcc); a.animAcc = 0; a.animN = 0; }
}
