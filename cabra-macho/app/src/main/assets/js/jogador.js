/* Cabra Macho — o jogador: andar com peso, correr com fôlego, Pé-Duro (o cavalo), câmera de ombro,
   mira com trava, tiro, peixeira, recarga bala a bala, Sangue nos Olhos, cantil, calor e consumíveis. */
'use strict';

const TIME = { scale: 1, last: 0, t: 0 };
const PL = {
  a: null, h: null, speed: 0, vy: 0, stepK: 0, busy: 0, gestT: 0,
  stamina: 100, exhausted: false, sf: 100, sfOn: false, sfFree: false, heartT: 0, drunk: 0, heals: 2, marks: [], volley: null, volleyT: 0, water: 100, heat: 0, clean: 0, tracker: 0, trackCd: 0,
  items: { carne: 2, rapadura: 3, raiz: 1 },
  weapon: 'revolver', owned: { rifle: true, revolver: true, mauser: true, shotgun: true, peixeira: true },
  mag: { rifle: 12, revolver: 6, mauser: 5, shotgun: 2, peixeira: 0 }, ammo: { rifle: 48, revolver: 36, mauser: 20, shotgun: 16, peixeira: 0 },
  cool: 0, reloading: false, reloadT: 0, switchT: 0, aim: 0, aimOn: false, drawn: false, drawT: 0, fireHeld: 0, hipT: 0, lastShot: -9,
  lock: null, lockT: 0, mounted: false, room: null, hurtT: 9, deadT: 0, limitT: 0,
};
const HORSE = { a: null, q: null, speed: 0, stamina: 100, tired: false, calling: false, stuckT: 0, lp: new V3(), legPh: [0, 0, 0, 0] };
const CAM = { yaw: 0, pitch: -.12, d: 3.4, o: .55, cur: 3.4, shake: 0, kick: 0, pos: new V3(), fwd: new V3(), right: new V3(), pivot: new V3(), lastLook: -9, pivY: 0, sway: 0 };
const AIM = { o: new V3(), d: new V3(), point: new V3(), actor: null, zone: null, dist: 0, skip: 0 };
const MUST = [0x14100c, 0x8a4a20, 0xd8d8d8, 0xc9a04e];
const _pv = new V3(), _pa = new V3(), _pb = new V3(), _pc = new V3(), _pd = new V3(), _pe = new V3(), _pf = new V3(), _pg = new V3();

function heroLook() { return Object.assign({}, LOOKS.hero, { hero: true, must: MUST[(G.must || 0) % MUST.length] }); }
function createPlayer(x, z, yaw) {
  const h = new Human(heroLook()); h.setPos(x, floorY(x, z), z, yaw);
  PL.a = new Actor('player', h, { team: 'player', hp: 100 }); PL.h = h; h.equip(PL.weapon, GUNS); setDrawn(false);
  CAM.yaw = yaw; CAM.pitch = -.12;
}
function rebuildHero() {
  const old = PL.h, h = new Human(heroLook()); h.setPos(old.pos.x, old.pos.y, old.pos.z, old.yaw); h.equip(PL.weapon, GUNS);
  PL.a.h = h; PL.h = h; scene.remove(old.root); old.mesh.geometry.dispose(); old.mesh.skeleton.dispose(); setDrawn(PL.drawn);
}
function createHorse(x, z, yaw) {
  const q = new Quad(Object.assign({ hero: true }, HORSE_COATS[(G.horseCoat || 0) % HORSE_COATS.length])); q.root.position.set(x, groundY(x, z), z); q.root.rotation.y = yaw;
  HORSE.a = new Actor('horse', q, { team: 'player', hp: 300 }); HORSE.q = q; HORSE.lp.copy(q.root.position);
}
function setDrawn(on) { PL.drawn = on; PL.h.drawn = on ? 1 : 0; PL.h.updateGunVis(); if (on) PL.drawT = 0; }

/* ---------- a pé ---------- */
function updatePlayerMove(dt) {
  const a = PL.a, h = PL.h, p = a.pos;
  if (PL.gestT > 0) { PL.gestT -= dt; if (PL.gestT <= 0) h.gesture = null; }
  if (!a.alive) { h.speed = 0; return; }
  if (PL.mounted) return;
  if (PL.busy > 0) PL.busy -= dt;
  const fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw);
  let ix = IN.mx, iz = IN.mz; if (PL.busy > 0 || G.cineLock) ix = iz = 0;
  const m = Math.min(1, Math.hypot(ix, iz));
  let dx = fx * iz - fz * ix, dz = fz * iz + fx * ix; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  if (PL.drunk > 8 && m > .05) { const w = Math.sin(TIME.t * 1.3) * PL.drunk * .008, c = Math.cos(w), s = Math.sin(w); const nx = dx * c + dz * s; dz = -dx * s + dz * c; dx = nx; }
  const aiming = PL.aim > .5;
  // velocidade-alvo: passo, trote, corrida (com fôlego)
  let vt = m < .08 ? 0 : m < .55 ? 1.55 : 3.5;
  const sprint = IN.sprint && m > .3 && !aiming && !PL.exhausted && !PL.reloading;
  if (sprint) vt = 6.1;
  if (aiming || PL.hipT > 0) vt = Math.min(vt, m < .55 ? 1.3 : 2.5);
  if (VIVO.duck) vt = Math.min(vt, 1.9);
  if (PL.room) vt = Math.min(vt, 2.3);
  if (PL.speed > 4.6 && sprint) { PL.stamina -= 13 * dt; if (PL.stamina <= 0) { PL.stamina = 0; PL.exhausted = true; } }
  else { PL.stamina = Math.min(100, PL.stamina + 16 * dt); if (PL.stamina > 30) PL.exhausted = false; }
  // o corpo acompanha a mira; senão vira para onde anda, mais devagar quanto mais rápido
  let face = h.root.rotation.y;
  if (VIVO.roll > 0) face = Math.atan2(VIVO.rollX, VIVO.rollZ); else if (aiming || PL.hipT > 0) face = CAM.yaw; else if (m > .08) face = Math.atan2(dx, dz);
  const y0 = h.root.rotation.y; h.root.rotation.y = dampAng(y0, face, aiming ? 14 : lerp(10, 4.2, sstep(2, 6, PL.speed)), dt);
  const yawRate = dt > 1e-5 ? angDiff(y0, h.root.rotation.y) / dt : 0;
  // impulso: correndo, a velocidade segue o corpo (curvas abertas); mirando, segue o comando (passo lateral)
  let mvx, mvz;
  if (aiming || PL.hipT > 0 || m < .08) { mvx = dx * vt; mvz = dz * vt; }
  else { const f = h.root.rotation.y, al = Math.max(0, Math.cos(angDiff(f, Math.atan2(dx, dz)))), s = vt * (.3 + .7 * al); mvx = Math.sin(f) * s; mvz = Math.cos(f) * s; }
  const cur = Math.hypot(a.vel.x, a.vel.z), tgt = Math.hypot(mvx, mvz), acc = tgt > cur ? (tgt > 4 ? 3.2 : 6.5) : 9;
  const v0 = cur;
  a.vel.x = damp(a.vel.x, mvx, acc, dt); a.vel.z = damp(a.vel.z, mvz, acc, dt); rollVelocity();
  const ox = p.x, oz = p.z;
  p.x += a.vel.x * dt; p.z += a.vel.z * dt;
  collideCircle(p, .34, p.y); pushFromActors(p, .34);
  if (deepWater(p.x, p.z) || steepAt(ox, oz, p.x, p.z)) { p.x = ox; p.z = oz; a.vel.multiplyScalar(.3); }
  if (outOfWorld(p.x, p.z)) { p.x = ox; p.z = oz; a.vel.multiplyScalar(.3); limitMsg(); }
  // altura: degraus e quedas
  const gy = floorY(p.x, p.z);
  if (p.y > gy + .4 || PL.vy > 0) { PL.vy -= 18 * dt; p.y += PL.vy * dt; if (p.y <= gy) { if (PL.vy < -9) damagePlayer((-PL.vy - 9) * 6, UPV, null, 'limb'); p.y = gy; PL.vy = 0; } }
  else p.y = damp(p.y, gy, 22, dt);
  const sp = dt > 1e-5 ? Math.hypot(p.x - ox, p.z - oz) / dt : 0;
  PL.speed = damp(PL.speed, sp, 14, dt);
  h.speed = PL.speed; h.turn = damp(h.turn, yawRate, 10, dt);
  h.accel = damp(h.accel, dt > 1e-5 ? (Math.hypot(a.vel.x, a.vel.z) - v0) / dt : 0, 5, dt);
  h.moveAng = sp > .2 ? angDiff(h.root.rotation.y, Math.atan2(a.vel.x, a.vel.z)) : h.moveAng * .9;
  // passos (madeira soa diferente) e poeira na corrida
  const k = Math.floor(h.phase / Math.PI);
  if (k !== PL.stepK) { PL.stepK = k; if (PL.speed > .5) { const wood = floorY(p.x, p.z) > groundY(p.x, p.z) + .05; AUD.step(p, wood, PL.speed > 4); if (PL.speed > 4 && !wood && !inSnow(p.x, p.z)) FX.dust(p, 2, .35, 0xc89a6a, .35, .4); } }
}
function limitMsg() { if (TIME.t - PL.limitT > 6) { PL.limitT = TIME.t; HUD.toast('Daqui em diante só há deserto sem fim. Volte.'); } }
function pushFromActors(p, r) {
  for (const o of ACT) {
    if (o === PL.a || !o.alive || !o.vis || (PL.mounted && o === HORSE.a)) continue;
    const q = o.pos, R = r + (o.kind === 'quad' ? .75 : .3), dx = p.x - q.x, dz = p.z - q.z, d2 = dx * dx + dz * dz;
    if (d2 < R * R && d2 > 1e-6 && Math.abs(q.y - p.y) < 1.5) {
      const d = Math.sqrt(d2), k = (R - d) / d, movable = o.kind === 'human' && o.role !== 'keeper';
      p.x += dx * k * (movable ? .6 : 1); p.z += dz * k * (movable ? .6 : 1);
      if (movable) { q.x -= dx * k * .4; q.z -= dz * k * .4; }
    }
  }
}

/* ---------- cavalo ---------- */
function horseButton() {
  if (PL.mounted) dismount();
  else if (HORSE.a.pos.distanceTo(PL.a.pos) < 3.1 && PL.busy <= 0) mount();
  else callHorse();
}
function mount() {
  if (PL.room) return;
  PL.mounted = true; HORSE.calling = false; PL.a.vel.set(0, 0, 0); PL.h.gesture = null; PL.h.speed = 0; PL.speed = 0;
  CAM.lastLook = TIME.t - 2; AUD.hoof(HORSE.a.pos, .5); if (Math.random() < .35) AUD.neigh(HORSE.a.pos);
}
function dismount(force) {
  if (!PL.mounted) return;
  if (!force && HORSE.speed > 4.5) { HUD.toast('Diminua a marcha para descer.'); return; }
  const q = HORSE.q, y = q.root.rotation.y, p = PL.a.pos;
  for (const s of [1, -1]) {
    const x = q.root.position.x + Math.cos(y) * 1.15 * s, z = q.root.position.z - Math.sin(y) * 1.15 * s;
    if (walkable(x, z) || s === -1) { p.set(x, floorY(x, z), z); break; }
  }
  collideCircle(p, .34, p.y);
  PL.mounted = false; if (!force) HORSE.speed = Math.min(HORSE.speed, 1);
}
function callHorse() {
  if (!HORSE.a) return; AUD.whistle(); HORSE.calling = true; HORSE.stuckT = 0; HORSE.lp.copy(HORSE.a.pos);
  if (HORSE.a.pos.distanceTo(PL.a.pos) > 75) teleportHorseNear(30);
  setTimeout(() => AUD.neigh(HORSE.a.pos), 550);
  HUD.toast('Você assobia chamando o cavalo.');
}
function teleportHorseNear(r) {
  const P = PL.a.pos;
  for (let k = 0; k < 20; k++) {
    const ang = CAM.yaw + Math.PI + rnd(-1.2, 1.2), x = P.x + Math.sin(ang) * r, z = P.z + Math.cos(ang) * r;
    if (walkable(x, z) && !ROOMS.some(o => x > o.x0 - 1 && x < o.x1 + 1 && z > o.z0 - 1 && z < o.z1 + 1)) {
      HORSE.a.pos.set(x, groundY(x, z), z); HORSE.q.root.rotation.y = Math.atan2(P.x - x, P.z - z); HORSE.speed = 0; return true;
    }
    if (k % 4 === 3) r *= .8;
  }
  return false;
}
function updateHorse(dt) {
  const q = HORSE.q, a = HORSE.a, p = a.pos; let tv = 0, face = q.root.rotation.y, steering = false;
  if (PL.mounted && PL.a.alive) {
    const m = G.cineLock ? 0 : Math.min(1, Math.hypot(IN.mx, IN.mz));
    if (m > .08) {
      steering = true;
      const fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw), dx = fx * IN.mz - fz * IN.mx, dz = fz * IN.mz + fx * IN.mx;
      face = Math.atan2(dx, dz);
      tv = m < .5 ? 2.2 : lerp(4.8, 8.8, sstep(.5, .95, m));
      if (IN.sprint && !HORSE.tired) tv = 13.5;
      if (PL.aim > .5) tv = Math.min(tv, 6);
      if (Math.abs(IN.mx) < .22 && IN.mz > .4 && PL.aim < .2 && TIME.t - CAM.lastLook > .7) { VIVO.asst -= dt; if (VIVO.asst <= 0) { VIVO.asst = .15; VIVO.road = roadAssist(q.root.rotation.y); } if (VIVO.road !== null && VIVO.road !== undefined && Math.abs(angDiff(face, VIVO.road)) < .75) face = VIVO.road; }
      const diff = Math.abs(angDiff(q.root.rotation.y, face));
      if (diff > 2.3 && HORSE.speed > 5) { tv = 0; q.brake = 1; }
      else if (diff > 1.2) tv = Math.min(tv, Math.max(2.5, tv * (1 - (diff - 1.2) / 1.1)));
    } else if (HORSE.speed > 8.5 && q.brake < .3) q.brake = .9;
  } else if (HORSE.calling) {
    const P = PL.a.pos, dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz);
    if (d < 3.2) HORSE.calling = false;
    else {
      face = Math.atan2(dx, dz); tv = d > 22 ? 12 : d > 9 ? 7 : 2.5; steering = true;
      HORSE.stuckT += dt; if (HORSE.stuckT > 2.5) { if (HORSE.lp.distanceTo(p) < 1.5) teleportHorseNear(Math.min(d, 14)); HORSE.stuckT = 0; HORSE.lp.copy(p); }
    }
  }
  // aceleração, freada e curva limitada pela velocidade
  const up = tv > HORSE.speed, acc = up ? (HORSE.speed < 6 ? 4.5 : 3.0) : (q.brake > .2 ? 11 : 6);
  HORSE.speed = up ? Math.min(tv, HORSE.speed + acc * dt) : Math.max(tv, HORSE.speed - acc * dt);
  const maxTurn = lerp(2.9, 1.25, sstep(2, 13, HORSE.speed)) + (HORSE.speed < 1 && steering ? 1.2 : 0);
  const y0 = q.root.rotation.y, dy = clamp(angDiff(y0, face), -maxTurn * dt, maxTurn * dt); q.root.rotation.y = y0 + dy;
  q.turn = damp(q.turn, dt > 1e-5 ? dy / dt : 0, 6, dt);
  // movimento e colisão (um círculo no meio e outro no peito)
  const ox = p.x, oz = p.z, yw = q.root.rotation.y, sx = Math.sin(yw), sz = Math.cos(yw);
  p.x += sx * HORSE.speed * dt; p.z += sz * HORSE.speed * dt;
  _pg.set(p.x + sx * .85, p.y, p.z + sz * .85); const fhit = collideCircle(_pg, .45, p.y + .3);
  if (fhit) { p.x = _pg.x - sx * .85; p.z = _pg.z - sz * .85; }
  const hit = collideCircle(p, .62, p.y + .3) || fhit;
  const inRoom = ROOMS.some(o => p.x > o.x0 - .4 && p.x < o.x1 + .4 && p.z > o.z0 - .4 && p.z < o.z1 + .4);
  if (deepWater(p.x, p.z) || outOfWorld(p.x, p.z) || steepAt(ox, oz, p.x, p.z) || inRoom) { p.x = ox; p.z = oz; HORSE.speed *= .3; if (PL.mounted && outOfWorld(ox + sx * 3, oz + sz * 3)) limitMsg(); }
  if (hit && HORSE.speed > 6) { HORSE.speed *= .5; if (PL.mounted) { CAM.shake = Math.min(1, CAM.shake + .3); AUD.thud(p, 1); } }
  p.y = damp(p.y, groundY(p.x, p.z), 14, dt);
  const sp = dt > 1e-5 ? Math.hypot(p.x - ox, p.z - oz) / dt : 0;
  q.speed = damp(q.speed, sp, 10, dt);
  // fôlego do cavalo
  if (HORSE.speed > 11) { HORSE.stamina -= 8.5 * dt; if (HORSE.stamina <= 0) { HORSE.stamina = 0; HORSE.tired = true; AUD.neigh(p); if (PL.mounted) HUD.toast('O cavalo está cansado.'); } }
  else { HORSE.stamina = Math.min(100, HORSE.stamina + 9 * dt); if (HORSE.stamina > 35) HORSE.tired = false; }
  q.update(dt);
  // cascos: um som por pata ao tocar o chão
  const g = GAITS[q.gait];
  for (let i = 0; i < 4; i++) {
    const ph = (q.cycle + g.ofs[i]) % 1;
    if (ph < HORSE.legPh[i] && q.speed > .6) { AUD.hoof(p, .45 + .55 * sstep(2, 12, q.speed)); if (q.speed > 7 && Math.random() < .5 && !inSnow(p.x, p.z)) FX.dust(_pg.set(p.x + rnd(-.5, .5), p.y, p.z + rnd(-.5, .5)), 2, .6, 0xc89a6a, .7, .6); }
    HORSE.legPh[i] = ph;
  }
  // cavaleiro na sela
  const h = PL.h;
  if (PL.mounted) { q.saddle(_pv); h.setPos(_pv.x, _pv.y - .92, _pv.z, q.root.rotation.y); h.rideBounce = q.bounce; h.speed = 0; h.turn = q.turn; h.moveAng = 0; }
  h.ride = damp(h.ride, PL.mounted ? 1 : 0, 9, dt);
}

/* ---------- câmera de ombro ---------- */
function updateCamera(rdt) {
  const h = PL.h, W = WEAP[PL.weapon], aim = PL.aim;
  const sens = (IN.touch ? .0052 : .0023) * (aim > .5 ? .6 / W.zoom : 1) * (G.sens || 1);
  if (IN.lookDX || IN.lookDY) {
    CAM.yaw -= IN.lookDX * sens; CAM.pitch = clamp(CAM.pitch - IN.lookDY * sens, -1.05, .85); CAM.lastLook = TIME.t;
    if (PL.lock && Math.hypot(IN.lookDX, IN.lookDY) > (IN.touch ? 7 : 25)) PL.lock = null;
  }
  // trava de mira: a câmera acompanha o alvo
  if (PL.lock && aim > .15 && PL.a.alive) {
    actorChest(PL.lock, _pa); const dx = _pa.x - CAM.pos.x, dy = _pa.y - CAM.pos.y, dz = _pa.z - CAM.pos.z;
    const k = TIME.t - PL.lockT < .3 ? 14 : 9;
    CAM.yaw = dampAng(CAM.yaw, Math.atan2(dx, dz), k, rdt); CAM.pitch = damp(CAM.pitch, clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1, .8), k, rdt);
  }
  // a cavalo, a câmera volta para trás do animal quando o jogador não mexe nela
  if (PL.mounted && HORSE.speed > 3 && TIME.t - CAM.lastLook > 1.2 && aim < .2) { CAM.yaw = dampAng(CAM.yaw, HORSE.q.root.rotation.y, 1.3, rdt); CAM.pitch = damp(CAM.pitch, -.10, .6, rdt); }
  const run = PL.mounted ? 0 : sstep(3.5, 6, PL.speed);
  let dist, off, hgt, fov;
  if (PL.mounted) { const gl = sstep(7, 13, HORSE.speed); dist = lerp(4.9 + gl * .9, 2.5, aim); off = lerp(.55 - gl * .25, .72, aim); hgt = lerp(1.95 - gl * .15, 1.75, aim); fov = lerp(60 + gl * 13, 62 / W.zoom, aim); }
  else { dist = lerp(lerp(3.3, 3.9, run), 2.4, aim); off = lerp(.52, .78, aim); hgt = lerp(1.62, 1.6, aim); fov = lerp(62 + run * 5, 62 / W.zoom, aim); }
  hgt -= .52 * (h.sneak || 0) + (VIVO.roll > 0 ? .45 : 0);
  if (PL.room) dist = Math.min(dist, 2.3);
  if (PL.sfOn) fov -= 5;
  if (!PL.a.alive) { dist = 4.8; off = 0; hgt = 1.0; fov = 55; CAM.pitch = damp(CAM.pitch, -.55, 1.5, rdt); CAM.yaw += rdt * .12; }
  const P = h.root.position;
  CAM.pivY = Math.abs(CAM.pivY - (P.y + hgt)) > 2 ? P.y + hgt : damp(CAM.pivY, P.y + hgt, PL.mounted ? 9 : 16, rdt);
  CAM.pivot.set(P.x, CAM.pivY, P.z);
  CAM.d = damp(CAM.d, dist, 7, rdt); CAM.o = damp(CAM.o, off, 7, rdt);
  camera.fov = damp(camera.fov, fov, 7, rdt); camera.updateProjectionMatrix();
  // respiração da câmera, passada na corrida e galope
  const gal = PL.mounted ? sstep(6, 13, HORSE.speed) : run * .6, bt = PL.mounted ? HORSE.q.cycle * TAU : h.phase * 2; CAM.pivot.y += Math.sin(bt) * .035 * gal + Math.sin(TIME.t * .9) * .006; CAM.bob = Math.sin(bt * .5) * .0045 * gal;
  // embriaguez: a câmera balança
  const sw = PL.drunk * .0035; const yaw = CAM.yaw + Math.sin(TIME.t * .9) * sw, pitch = CAM.pitch + Math.sin(TIME.t * 1.31) * sw * .6;
  const cp = Math.cos(pitch); CAM.fwd.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
  CAM.right.set(-Math.cos(yaw), 0, Math.sin(yaw));
  // ombro (sem atravessar paredes) e depois para trás
  const ro = rayWorld(CAM.pivot, CAM.right, CAM.o + .3, 'prop').t - .25, o = Math.max(0, Math.min(CAM.o, ro));
  _pb.copy(CAM.pivot).addScaledVector(CAM.right, o);
  _pc.copy(CAM.fwd).negate(); let back = rayWorld(_pb, _pc, CAM.d + .3, 'prop').t;
  for (const k of [-.24, .24]) { _pf.copy(_pb).addScaledVector(CAM.right, k); back = Math.min(back, rayWorld(_pf, _pc, CAM.d + .3, 'prop').t); } // três raios: troncos finos não somem na frente
  back -= .28;
  const want = Math.max(.35, Math.min(CAM.d, back));
  CAM.cur = want < CAM.cur ? want : damp(CAM.cur, want, 3.5, rdt);
  CAM.pos.copy(_pb).addScaledVector(_pc, CAM.cur);
  h.root.visible = CAM.cur > 1.05 || !PL.a.alive; // câmera espremida contra uma parede: o corpo não tapa a tela
  const gy = groundY(CAM.pos.x, CAM.pos.z) + .3; if (CAM.pos.y < gy) CAM.pos.y = gy;
  // tremor e coice da arma
  CAM.shake = Math.max(0, CAM.shake - rdt * 2.2); CAM.kick = damp(CAM.kick, 0, 9, rdt);
  const s = CAM.shake * CAM.shake * .07, t = TIME.t * 37;
  camera.position.set(CAM.pos.x + Math.sin(t) * s, CAM.pos.y + Math.sin(t * 1.3 + 1) * s, CAM.pos.z + Math.cos(t * .9) * s);
  _pd.copy(camera.position).add(CAM.fwd); camera.lookAt(_pd); camera.rotateX(CAM.kick); camera.rotateZ((CAM.bob || 0) + clamp(-(PL.mounted ? HORSE.q.turn * HORSE.speed * .004 : 0), -.05, .05));
  camera.updateMatrixWorld();
}
// raio da mira: do centro da tela para frente, pulando o trecho entre a câmera e o jogador
function computeAim() {
  AIM.o.copy(camera.position); camera.getWorldDirection(AIM.d);
  AIM.skip = Math.max(0, _pa.subVectors(CAM.pivot, AIM.o).dot(AIM.d) - .2);
  _pb.copy(AIM.o).addScaledVector(AIM.d, AIM.skip);
  const s = traceShot(_pb, AIM.d, WEAP[PL.weapon].range, SHOOTABLE, PL.a);
  AIM.point.copy(s.point); AIM.actor = s.actor; AIM.zone = s.zone; AIM.dist = s.t + AIM.skip;
}
function pickLock(maxAng, hostileOnly) {
  let best = null, bs = 1e9; const R = WEAP[PL.weapon].range * 1.1;
  _pe.copy(PL.h.root.position); _pe.y += PL.mounted ? 1.6 : 1.5;
  for (const a of SHOOTABLE) {
    if (!a.alive) continue;
    const hostile = a.hostile && (a.team === 'gang' || a.team === 'law') && a.st !== 'idle' || (a.hostile && a.team === 'gang');
    const pri = hostile ? 1 : a.role === 'deer' ? .8 : .2; if (hostileOnly && pri < .5) continue;
    actorChest(a, _pa); _pb.subVectors(_pa, camera.position); const d = _pb.length(); if (d > R) continue; _pb.divideScalar(d);
    const ang = Math.acos(clamp(_pb.dot(CAM.fwd), -1, 1)); if (ang > (pri < .5 ? .12 : maxAng)) continue;
    const sc = ang / pri + d * .003; if (sc < bs && lineOfSight(_pe, _pa)) { best = a; bs = sc; }
  }
  return best;
}

/* ---------- armas ---------- */
function playerFire() {
  const k = PL.weapon, W = WEAP[k], h = PL.h;
  if (PL.switchT > 0 || PL.cool > 0) return;
  if (W.melee) { if (PL.sfOn && !PL.volley) return; return meleeStrike(); }
  if (PL.sfOn && !PL.sfFree) { if (!PL.volley) markTarget(); return; }
  if (PL.mag[k] <= 0) { AUD.empty(); PL.cool = .3; if (PL.ammo[k] > 0) startReload(); else HUD.toast('Sem munição para ' + W.name.toLowerCase() + '.'); return; }
  if (PL.reloading) PL.reloading = false;
  PL.mag[k]--; PL.cool = W.rate; PL.lastShot = TIME.t; if (!PL.drawn) setDrawn(true); PL.drawT = 0; if (PL.aim < .5) PL.hipT = .9;
  const moving = sstep(.5, 4, PL.mounted ? HORSE.speed : PL.speed);
  let spr = lerp(W.spread, W.aimSpread, sstep(.3, .9, PL.aim)) * (1 + moving * (PL.mounted ? 1.2 : 1.6)) + PL.drunk * .0009; if (VIVO.duck) spr *= .75;
  if (PL.sfOn) spr *= .35; if (PL.lock && PL.aim > .5 && W.pellets === 1) spr *= .8;
  const T = _pa.copy(AIM.point), mz = h.muzzleWorld(_pc), dir = _pd.subVectors(T, mz).normalize();
  let hit = false, kill = false, head = false;
  for (let i = 0; i < W.pellets; i++) {
    spreadDir(dir, spr, _pe);
    const s = traceShot(mz, _pe, W.range, SHOOTABLE, PL.a), end = _pf.copy(s.point);
    if (s.actor) {
      const zone = s.zone, actor = s.actor, fall = W.pellets > 1 ? clamp(1.25 - s.t / W.range, .25, 1) : 1;
      const dmg = W.dmg * (zone === 'head' ? W.head : zone === 'limb' ? W.limb : 1) * fall * (PL.sfOn ? 1.15 : 1);
      if (hurtActor(actor, dmg, zone, _pe, end, PL.a)) { kill = true; if (zone === 'head') head = true; }
      hit = true;
    } else impactFX(s, _pe);
    if (i < 3) TRACER.add(mz, end, [1, .82, .5], W.pellets > 1 ? .014 : .024, .11);
  }
  FX.muzzle(mz, dir); FLASH.add(mz, k === 'shotgun' ? .8 : k === 'rifle' ? .65 : .5); AUD.shot(k, mz, true);
  CAM.shake = Math.min(1.2, CAM.shake + W.shake); CAM.kick += W.kick * .045; h.recoil = 1;
  if (hit) HUD.hit(kill, head);
  gunfireEvent(mz, PL.a); vibrate(kill ? 28 : 12);
}
/* ---------- peixeira: golpe corpo a corpo (silencioso: não atrai o bando) ---------- */
function meleeStrike() {
  const W = WEAP.peixeira, h = PL.h, P = PL.a.pos; PL.cool = W.rate; PL.lastShot = TIME.t; if (!PL.drawn) setDrawn(true); PL.drawT = 0; h.recoil = 1; PL.hipT = .6;
  const fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw); let best = null, bs = 9;
  for (const a of SHOOTABLE) {
    if (!a.alive || a === PL.a || a.role === 'deer' && false) continue;
    const dx = a.pos.x - P.x, dz = a.pos.z - P.z, d = Math.hypot(dx, dz); if (d > W.range + (a.kind === 'quad' ? .6 : 0)) continue;
    const dot = (dx * fx + dz * fz) / (d || 1); if (dot < .45) continue;
    const sc = d - dot; if (sc < bs) { bs = sc; best = a; }
  }
  AUD.whoosh && AUD.whoosh(true); FX.dust && FX.dust(_pv.set(P.x + fx * 1.2, P.y + 1.2, P.z + fz * 1.2), 3, .4);
  CAM.shake = Math.min(1.2, CAM.shake + W.shake);
  if (!best) return;
  actorChest(best, _pa); _pd.set(fx, 0, fz); const back = best.team !== 'player' && (best.yawT !== undefined) ? Math.abs(angDiff(best.h.root.rotation.y, CAM.yaw)) < .9 : false;
  const sneak = best.st === 'idle' || best.st === undefined || back; const dmg = W.dmg * (sneak && best.team === 'gang' ? 3 : 1);
  AUD.burst && AUD.burst(null, 'bandpass', 1400, .12, .35, 1);
  if (hurtActor(best, dmg, 'torso', _pd, _pa, PL.a)) HUD.hit(true, false); else HUD.hit(false, false);
  vibrate(20);
}
/* ---------- Sangue nos Olhos: marca alvos em câmera lenta e dispara a rajada com 100% de precisão ---------- */
function markTarget() {
  const k = PL.weapon, W = WEAP[k];
  if (PL.marks.length >= PL.mag[k]) { HUD.toast('Pente cheio de marcas: solte o Sangue nos Olhos (Q).'); return; }
  const a = AIM.actor; if (!a || !a.alive || a.removed) { AUD.click(.5, 1200); return; }
  PL.marks.push({ a, zone: AIM.zone === 'head' ? 'head' : 'torso' }); AUD.click(.9, 2400); PL.cool = .12;
  if (PL.marks.length >= PL.mag[k]) startVolley();
}
function startVolley() {
  if (!PL.marks.length) { endSN(); return; }
  PL.volley = PL.marks.slice(); PL.marks.length = 0; PL.volleyT = .25; PL.sfFree = true;
}
function volleyStep(rdt) {
  PL.volleyT -= rdt; if (PL.volleyT > 0) return;
  const k = PL.weapon, W = WEAP[k], h = PL.h;
  let m = PL.volley.shift(); while (m && (!m.a.alive || m.a.removed)) m = PL.volley.shift();
  if (!m) { PL.volley = null; endSN(); return; }
  if (PL.mag[k] <= 0) { PL.volley = null; endSN(); return; }
  PL.mag[k]--; PL.lastShot = TIME.t; PL.volleyT = .12; if (!PL.drawn) setDrawn(true); PL.drawT = 0; PL.hipT = .6;
  const mz = h.muzzleWorld(_pc); actorChest(m.a, _pa); if (m.zone === 'head') { _pa.y += .22 * (m.a.h.scale || 1); }
  const dir = _pd.subVectors(_pa, mz).normalize(), pel = W.pellets;
  h.root.rotation.y = Math.atan2(dir.x, dir.z); CAM.yaw = dampAng(CAM.yaw, h.root.rotation.y, 10, rdt);
  let kill = false;
  for (let i = 0; i < pel; i++) { if (hurtActor(m.a, W.dmg * (m.zone === 'head' ? W.head : 1) * 1.1, m.zone, dir, _pa, PL.a)) kill = true; if (i < 3) TRACER.add(mz, _pa, [1, .35, .25], .03, .14); }
  FX.muzzle(mz, dir); FLASH.add(mz, .7); AUD.shot(k, mz, true); CAM.shake = Math.min(1.2, CAM.shake + W.shake * .6); CAM.kick += W.kick * .03; h.recoil = 1;
  HUD.hit(kill, m.zone === 'head'); gunfireEvent(mz, PL.a); vibrate(18);
  if (!PL.volley.length) { PL.volley = []; PL.volleyT = .5; }
}
function endSN() {
  PL.sfOn = false; PL.sfFree = false; PL.volley = null; PL.marks.length = 0; AUD.whoosh(false); AUD.setRate(1);
  document.body.classList.remove('sf');
}
function startReload() {
  const k = PL.weapon, W = WEAP[k];
  if (PL.reloading || PL.mag[k] >= W.mag) return;
  if (PL.ammo[k] <= 0) { HUD.toast('Sem munição de reserva.'); return; }
  PL.reloading = true; PL.reloadT = W.reloadStart; if (!PL.drawn) setDrawn(true); PL.drawT = 0; AUD.click(.7, 1900);
}
function switchWeapon(to) {
  const list = WEAP_ORDER.filter(w => PL.owned[w]);
  const k = to || list[(list.indexOf(PL.weapon) + 1) % list.length];
  if (!k || k === PL.weapon) return;
  if (G.meleeOnly && k !== 'peixeira') { HUD.toast('Só a peixeira decide este duelo!'); return; }
  if (!PL.owned[k]) return;
  PL.weapon = k; PL.reloading = false; PL.switchT = .35; PL.h.equip(k, GUNS); setDrawn(PL.drawn); AUD.click(.6, 1500);
  HUD.toast(WEAP[k].name);
}
function vibrate(ms) { if (G.vibe !== false && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* sem vibração */ } }

/* ---------- Sangue Frio: o mundo desacelera, a mira firma ---------- */
function sfToggle(free) {
  if (PL.sfOn) { if (PL.volley) return; if (free) { endSN(); return; } if (PL.marks.length) startVolley(); else endSN(); return; }
  if (WEAP[PL.weapon].melee) { HUD.toast('Sangue nos Olhos pede arma de fogo.'); return; }
  if (!free && PL.sf < 25) { HUD.toast('Sangue nos Olhos vazio: precisa de 25. Acerte os cabras para encher.'); return; }
  if (!free && PL.mag[PL.weapon] <= 0) { HUD.toast('Pente vazio: recarregue.'); return; }
  PL.sfOn = true; PL.sfFree = !!free; PL.marks.length = 0; PL.volley = null; PL.heartT = 0; AUD.whoosh(true); AUD.setRate(.72);
  if (!PL.drawn) setDrawn(true);
  document.body.classList.add('sf');
}
function updateSF(rdt) {
  if (PL.sfOn) {
    if (PL.volley) volleyStep(rdt);
    else if (!PL.sfFree) { PL.sf -= 9 * rdt; if (PL.sf <= 0) { PL.sf = 0; if (PL.marks.length) startVolley(); else endSN(); } }
    PL.heartT -= rdt; if (PL.heartT <= 0) { AUD.heart(); PL.heartT = .85; }
  } else PL.sf = Math.min(100, PL.sf + .5 * rdt);
  TIME.scale = damp(TIME.scale, timeTarget(), 8, rdt);
}

/* ---------- ações por quadro ---------- */
function playerActions(dt, rdt) {
  const h = PL.h, k = PL.weapon, W = WEAP[k], alive = PL.a.alive, pdt = PL.sfOn ? rdt * .8 : dt;
  PL.cool -= pdt; PL.switchT -= pdt; PL.hipT -= dt; PL.drawT += rdt; PL.hurtT += rdt;
  PL.drunk = Math.max(0, PL.drunk - .25 * rdt);
  updateSF(rdt); updateSurvival(dt, rdt); vivoUpdate(dt, rdt);
  if (!alive) { PL.deadT += rdt; return; }
  for (const q of IN.q) {
    if (q === 'reload') startReload();
    else if (q === 'weapon') switchWeapon();
    else if (q.startsWith('w:')) switchWeapon(q.slice(2));
    else if (q === 'sf') sfToggle();
    else if (q === 'horse' && !G.cineLock) { if (CTX.cur && !PL.mounted) CTX.cur.fn(); else horseButton(); }
    else if (q === 'heal') useHeal();
    else if (q === 'drink') drinkPinga();
    else if (q === 'ctx' && CTX.cur && !G.cineLock) CTX.cur.fn();
    else if (q === 'ctx2' && CTX.cur && CTX.cur.fn2 && !G.cineLock) CTX.cur.fn2();
    else if (q === 'eat') useRapadura();
    else if (q === 'raiz') useRaiz();
    else if (q === 'camp') openCamp();
    else if (q === 'track') trackerToggle();
  }
  // mira (com trava no alvo mais próximo no celular)
  const want = IN.aim && PL.busy <= 0 && VIVO.roll <= 0 && (!G.cineLock || G.duelFire);
  if (want && !PL.aimOn) { PL.aimOn = true; setDrawn(true); PL.lock = pickLock(IN.touch ? .62 : .14, !IN.touch); PL.lockT = TIME.t; }
  else if (!want && PL.aimOn) { PL.aimOn = false; PL.lock = null; }
  if (PL.aimOn) PL.drawT = 0;
  PL.aim = damp(PL.aim, PL.aimOn ? 1 : 0, 14, rdt);
  if (PL.lock && (!PL.lock.alive || PL.lock.removed || PL.lock.surrender)) PL.lock = null;
  // tiro: toque = um disparo; segurar = cadência máxima da arma
  if (IN.firePress) PL.fireHeld = 0; if (IN.fire) PL.fireHeld += rdt;
  if ((IN.firePress || (IN.fire && PL.fireHeld > .22)) && PL.busy <= 0 && VIVO.roll <= 0 && (!G.cineLock || G.duelFire)) playerFire();
  // recarga bala a bala
  if (PL.reloading) {
    PL.reloadT -= pdt;
    if (PL.reloadT <= 0) { if (PL.mag[k] < W.mag && PL.ammo[k] > 0) { PL.mag[k]++; PL.ammo[k]--; AUD.reloadRound(); PL.reloadT = W.perRound; } else { PL.reloading = false; AUD.cock(); } }
  } else if (PL.mag[k] === 0 && PL.ammo[k] > 0 && PL.cool < -.25) startReload();
  // guarda a arma depois de um tempo sem uso
  if (PL.drawn && !PL.aimOn && !PL.reloading && PL.drawT > 7 && !combatNear(60)) setDrawn(false);
  // vida volta sozinha só até 40%
  if (PL.hurtT > 6 && PL.a.hp < 40) PL.a.hp = Math.min(40, PL.a.hp + 4 * rdt);
  // pose da mira
  h.aim = PL.aim; h.hipFire = damp(h.hipFire, PL.hipT > 0 ? 1 : 0, 12, rdt); h.reload = damp(h.reload, PL.reloading ? 1 : 0, 10, rdt);
  const ay = angDiff(h.root.rotation.y, CAM.yaw);
  h.aimPitch = clamp(CAM.pitch / .85, -1.1, 1.1); h.aimYaw = PL.mounted ? clamp(ay / .9, -2.1, 2.1) : clamp(ay, -.6, .6);
  h.lookYaw = clamp(ay, -1.2, 1.2) * .8; h.lookPitch = CAM.pitch * .5;
  // quem está na mira do jogador levanta as mãos
  if (PL.aim > .5 && AIM.actor && AIM.actor.alive && (AIM.actor.role === 'civ' || AIM.actor.role === 'keeper')) AIM.actor.aimedT = 1.6;
}
function combatNear(r) { for (const a of ACT) if (a.alive && a.st === 'combat' && a.dist < r) return true; return false; }
function useHeal() { // carne de sol
  if (PL.items.carne <= 0) { HUD.toast('Sem carne de sol. A venda vende.'); return; }
  if (PL.a.hp >= 99) { HUD.toast('Você está inteiro.'); return; }
  PL.items.carne--; PL.heals = PL.items.carne; PL.a.hp = Math.min(100, PL.a.hp + 40); PL.busy = .8; PL.h.gesture = 'drink'; PL.gestT = .9;
  AUD.burst(null, 'bandpass', 700, .25, .3, 1); HUD.toast('Carne de sol: +40 de vida.');
}
function useRapadura() {
  if (PL.items.rapadura <= 0) { HUD.toast('Sem rapadura.'); return; }
  PL.items.rapadura--; PL.stamina = 100; PL.sf = Math.min(100, PL.sf + 20); PL.busy = .6; PL.h.gesture = 'drink'; PL.gestT = .7; HUD.toast('Rapadura: fôlego cheio · Sangue nos Olhos +20.');
}
function useRaiz() {
  if (PL.items.raiz <= 0) { HUD.toast('Sem raiz de umbuzeiro.'); return; }
  PL.items.raiz--; PL.water = 100; PL.a.hp = 100; PL.heat = 0; PL.busy = 1; PL.h.gesture = 'drink'; PL.gestT = 1; HUD.toast('Raiz de umbuzeiro: sede e feridas curadas.');
}
function drinkPinga() { // cantil
  if (PL.water <= 0) { HUD.toast('Cantil vazio. Encha no açude, no cocho ou numa bodega.'); return; }
  PL.water = Math.max(0, PL.water - 20); PL.heat = Math.max(0, PL.heat - 30); PL.stamina = Math.min(100, PL.stamina + 25); PL.busy = .7; PL.h.gesture = 'drink'; PL.gestT = .8; AUD.burst(null, 'bandpass', 900, .2, .2, 1); HUD.toast('Água do cantil: ' + PL.water + '%');
}
const nearWater = p => seaMask(p.x, p.z) > .02 || (p.z < -75 && p.x > -170 && p.x < 14) || PL.room && PL.room.type === 'BAR' || TROUGHS.some(t => Math.hypot(p.x - t[0], p.z - t[1]) < 4);
const TROUGHS = [[-4.9, -.3], [4.9, 12.2], [-38, -52.4], [-92, -62.6]];
/* calor do sertão: de dia, ao sol, o cantil seca e o corpo cobra */
function updateSurvival(dt, rdt) {
  const p = PL.a.pos, sun = Math.max(0, Math.sin((G.tod - 6) / 12 * Math.PI)); // 0 noite … 1 meio-dia
  const shade = PL.room || (p.y > 1.2 && false), rate = shade ? 0 : sun;
  PL.heat = clamp(PL.heat + (rate * 1.6 - (PL.water > 0 ? .6 : 0) * (1 - rate * .4)) * rdt * (PL.sprinting ? 1.6 : 1), 0, 100);
  if (rate > .3) PL.water = Math.max(0, PL.water - rate * .09 * rdt * (PL.speed > 4 ? 2 : 1));
  if (nearWater(p) && PL.water < 100 && !PL.mounted) PL.water = Math.min(100, PL.water + 18 * rdt);
  if (PL.water <= 0 && PL.a.alive && !G.god) { PL.a.hp = Math.max(1, PL.a.hp - .6 * rdt); }
  if (PL.heat > 70) PL.stamina = Math.max(0, PL.stamina - (PL.heat - 70) * .004 * rdt * 30 * .1);
  if (PL.clean > 0) PL.clean -= rdt;
  if (PL.trackCd > 0) PL.trackCd -= rdt;
  if (PL.tracker > 0) { PL.tracker -= rdt; if (PL.tracker <= 0) trackerOff(); }
  // juremas: os espinhos arranham
  if (!PL.mounted && PL.a.alive && !G.god) for (const t of THORNS) { if (Math.abs(p.x - t.x) < t.r && Math.abs(p.z - t.z) < t.r && Math.hypot(p.x - t.x, p.z - t.z) < t.r) { PL.thornT = (PL.thornT || 0) - rdt; if (PL.thornT <= 0) { PL.thornT = .6; PL.a.hp = Math.max(1, PL.a.hp - 2); PL.hurtT = 0; AUD.hurt(); } break; } }
}
function trackerToggle() {
  if (PL.tracker > 0) { PL.tracker = 0; trackerOff(); return; }
  if (PL.trackCd > 0) { HUD.toast('Faro cansado... ' + Math.ceil(PL.trackCd) + ' s.'); return; }
  PL.tracker = 9; PL.trackCd = 14; document.body.classList.add('track'); AUD.whoosh(true); HUD.toast('Olhar de rastreador: pegadas e pistas brilham.');
}
function trackerOff() { PL.tracker = 0; document.body.classList.remove('track'); }
function drinkShot() { PL.drunk = Math.min(40, PL.drunk + 15); PL.sf = Math.min(100, PL.sf + 15); PL.h.gesture = 'drink'; PL.gestT = 1.2; PL.busy = 1; HUD.toast('Cachaça! Sangue nos Olhos +15.'); }

/* ---------- dano, morte e volta ---------- */
function damagePlayer(dmg, dir, src, zone) {
  if (!PL.a.alive || G.god) return;
  PL.a.hp -= dmg; PL.hurtT = 0; HUD.hurt(src ? src.pos : null); CAM.shake = Math.min(1.2, CAM.shake + .3); AUD.hurt(); vibrate(35);
  if (!PL.mounted) PL.h.flinch(dir.x, dir.z, .6);
  if (PL.a.hp <= 0) killPlayer(dir);
}
function killPlayer(dir) {
  PL.a.alive = false; PL.a.hp = 0; PL.deadT = 0; PL.lock = null; PL.aimOn = false; IN.aimToggle = false; PL.reloading = false; PL.busy = 0;
  if (PL.sfOn) endSN(); trackerOff();
  if (PL.mounted) { PL.mounted = false; const p = PL.a.pos; p.y = floorY(p.x, p.z); }
  PL.h.ride = 0; PL.h.gesture = null; PL.h.die(dir.x, dir.z, 1.1);
  onPlayerDeath();
}
function respawnPlayer(x, z, yaw) {
  const h = PL.h; h.revive(); PL.a.alive = true; PL.a.hp = 100; PL.a.vel.set(0, 0, 0); PL.stamina = 100; PL.drunk = 0; PL.busy = 0; PL.vy = 0;
  h.setPos(x, floorY(x, z), z, yaw); h.ride = 0; h.gesture = null; CAM.yaw = yaw; CAM.pitch = -.12; CAM.pivY = h.root.position.y + 1.6; setDrawn(false);
  if (!PL.mounted) { HORSE.calling = false; const hx = x + Math.cos(yaw) * 3, hz = z - Math.sin(yaw) * 3; if (walkable(hx, hz)) { HORSE.a.pos.set(hx, groundY(hx, hz), hz); HORSE.q.root.rotation.y = yaw; HORSE.speed = 0; } else teleportHorseNear(6); }
}
// cômodo atual (o telhado some quando o jogador entra)
function updateRoom() {
  const p = PL.a.pos; let r = null;
  if (!PL.mounted) for (const o of ROOMS) if (p.x > o.x0 && p.x < o.x1 && p.z > o.z0 && p.z < o.z1) { r = o; break; }
  if (r !== PL.room) { if (PL.room) PL.room.roof.visible = true; if (r) r.roof.visible = false; PL.room = r; }
}
