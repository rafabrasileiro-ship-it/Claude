/* Cabra Macho — o sertão vivo: tempo que muda, encontros na estrada, procurados da delegacia, onça-pintada, criação solta,
   vaga-lumes, rolamento, passo agachado e a direção de câmera (foco, exposição, câmera lenta do último tiro). */
'use strict';

const VIVO = { roll: 0, rollX: 0, rollZ: 0, rollCd: 0, duck: false, slow: 0, enc: null, encT: 35, hunt: null, posters: null, wx: 'limpo', wxT: 150, rainT: 0, flash: 0, thunder: 9, engaged: 0, engT: 0, feats: {}, trample: 0, goats: [], onca: null, asst: 0 };
const vivoFree = () => PL.a.alive && G.state === 'play' && !G.cineLock && !LAW.wanted && !townAt(PL.a.pos) && !PL.room && ENV.storm < .05 && (MIS.phase === 'goto' || MIS.legend || MIS.i >= MLIST.length || MIS.phase === 'active' && MIS.d && !MIS.d.noCamp && (t => t && flat(t, PL.a.pos) > 85)(missionTarget()));

/* ---------- rolamento e passo agachado ---------- */
function startRoll() {
  if (VIVO.rollCd > 0 || PL.mounted || !PL.a.alive || PL.busy > 0 || G.cineLock || PL.room) return;
  if (PL.stamina < 18) { HUD.toast('Sem fôlego para rolar.'); return; }
  const m = Math.hypot(IN.mx, IN.mz), fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw), ix = m > .1 ? IN.mx / m : 0, iz = m > .1 ? IN.mz / m : -1;
  VIVO.rollX = fx * iz - fz * ix; VIVO.rollZ = fz * iz + fx * ix; VIVO.roll = .62; VIVO.rollCd = .95; PL.stamina -= 18; VIVO.duck = false; PL.reloading = false;
  PL.h.root.rotation.y = Math.atan2(VIVO.rollX, VIVO.rollZ); FX.dust(PL.a.pos, 8, .9, 0xc89a6a, .6, .7); AUD.burst(PL.a.pos, 'lowpass', 420, .3, .4, 6);
}
function toggleDuck() { if (PL.mounted || PL.room && !VIVO.duck) return; VIVO.duck = !VIVO.duck; }
// chamado no meio de updatePlayerMove: devolve true quando o rolamento manda no corpo
function rollVelocity() { if (VIVO.roll <= 0) return false; const k = 3.2 + 4.6 * Math.sin(Math.PI * clamp(VIVO.roll / .62, 0, 1)); PL.a.vel.x = VIVO.rollX * k; PL.a.vel.z = VIVO.rollZ * k; return true; }
const hardToHit = () => VIVO.roll > .1 ? 3.2 : VIVO.duck ? 1.45 : 1;

/* ---------- cavalo: segue a estrada sozinho e atropela inimigo ---------- */
function roadAssist(yaw) { // direção da estrada mais próxima do rumo atual
  const p = HORSE.a.pos, d0 = roadDist(p.x, p.z); if (d0 > 9) return null; let best = null, bs = 1e9;
  for (let k = -4; k <= 4; k++) { const a = yaw + k * .17, d = roadDist(p.x + Math.sin(a) * 9, p.z + Math.cos(a) * 9) + .6 * roadDist(p.x + Math.sin(a) * 18, p.z + Math.cos(a) * 18) + Math.abs(k) * .35; if (d < bs) { bs = d; best = a; } }
  return bs < 14 ? best : null;
}
function trample(dt) {
  VIVO.trample -= dt; if (!PL.mounted || HORSE.speed < 9 || VIVO.trample > 0) return;
  const p = HORSE.a.pos, y = HORSE.q.root.rotation.y, x = p.x + Math.sin(y) * 1.2, z = p.z + Math.cos(y) * 1.2;
  for (const a of ACT) if (a.alive && a.hostile && a.kind === 'human' && Math.hypot(a.pos.x - x, a.pos.z - z) < 1.25) {
    VIVO.trample = .5; HORSE.speed *= .8; CAM.shake = Math.min(1.2, CAM.shake + .6); AUD.thud(a.pos, 1.4); hurtActor(a, 75, 'torso', _av.set(Math.sin(y), .3, Math.cos(y)).clone(), actorChest(a, _av2).clone(), PL.a); break;
  }
}

/* ---------- tempo: limpo, nublado, ventania e a rara chuva do sertão ---------- */
const RAIN = { m: null, n: null, g: null };
function initVivo() {
  const N = 2600, p = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
  RAIN.m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: VIS.time, k: { value: 0 }, c: { value: new THREE.Color() } },
    vertexShader: 'attribute float e; uniform float t, k; varying float a; void main(){ vec3 B = vec3(36.,20.,36.); vec3 q = position*B; q.y -= t*(19.+position.x*6.); q.x += t*2.5; vec3 o = cameraPosition - B*.5; q = mod(q - o, B) + o; q.y += e*.75; q.x -= e*.10; a = (1.-e*.7)*k; vec4 v = viewMatrix*vec4(q,1.); a *= smoothstep(.6,2.5,-v.z); gl_Position = projectionMatrix*v; }',
    fragmentShader: 'uniform vec3 c; varying float a; void main(){ gl_FragColor = vec4(c, a*.42); }' }));
  RAIN.m.frustumCulled = false; RAIN.m.visible = false; scene.add(RAIN.m);
  // vaga-lumes
  const F = 90, fp = new Float32Array(F * 3); for (let i = 0; i < fp.length; i++) fp[i] = Math.random();
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  RAIN.fly = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: VIS.time, k: { value: 0 }, uH: TERU.uH },
    vertexShader: `uniform float t, k; uniform highp sampler2D uH; varying float a; void main(){ vec2 B = vec2(46.), o = cameraPosition.xz - B*.5; vec2 w = position.xz*B + vec2(sin(t*.35+position.x*40.), cos(t*.28+position.z*50.))*2.2; w = mod(w - o, B) + o; float y = texture2D(uH, (w+${T_HALF}.)/${(T_STEP * T_W).toFixed(3)}).r + .4 + position.y*1.9 + sin(t*.9+position.y*30.)*.25; a = k*pow(max(0., sin(t*(1.+position.x)+position.z*60.)), 3.); vec4 v = viewMatrix*vec4(w.x, y, w.y, 1.); gl_PointSize = clamp(130./-v.z, 1.5, 9.); gl_Position = projectionMatrix*v; }`,
    fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(1.3,1.9,.45), a*exp(-d*d*4.)); }' }));
  RAIN.fly.frustumCulled = false; scene.add(RAIN.fly);
  // bodes e vacas soltos perto das vilas
  const herd = (x, z, n, cow) => { for (let i = 0; i < n; i++) { const [px, pz] = findSpot(x + rnd(-9, 9), z + rnd(-9, 9)); const L = cow ? { kind: 'cow', coat: pick([0xd8ccb8, 0x9a5a34, 0xc8b8a0]), spot: pick([0x6a3a20, 0, 0x4a4038]), points: 0x8a7a68, mane: 0x4a3a2a, saddle: false, scale: .92 } : { kind: 'goat', coat: pick([0xe8e0d0, 0x8a5a3a, 0x3a3028, 0xc0a888]), spot: pick([0x5a3a24, 0, 0xe0d8c8]), points: 0x4a3a2a, mane: 0xc8b8a0, saddle: false, scale: rnd(.42, .52) }; const a = spawnQuad('criacao', L, px, pz, rnd(0, TAU), { team: 'animal', hp: cow ? 160 : 45 }); a.st = 'graze'; a.t = rnd(1, 9); a.h.graze = 1; VIVO.goats.push(a); } };
  herd(26, -26, 5); herd(-60, -34, 4); herd(-66, 66, 5); herd(70, 74, 3); herd(-30, -78, 4, true); herd(44, 36, 3, true);
}
const WX = { limpo: [.36, 0, 1, 'O céu limpou.'], nublado: [.74, 0, 1.2, ''], ventania: [.5, 0, 2.6, 'O vento levanta a poeira do sertão.'], chuva: [1, 1, 1.9, 'Chuva no sertão! O cantil enche sozinho.'] };
function setWeather(k, quiet) { VIVO.wx = k; VIVO.wxT = k === 'chuva' ? rnd(110, 170) : k === 'limpo' ? rnd(240, 420) : rnd(120, 200); if (!quiet && WX[k][3]) HUD.toast(WX[k][3], 3); }
function updateWeather(dt, rdt) {
  VIVO.wxT -= dt; if (VIVO.wxT <= 0) { const w = VIVO.wx, r = Math.random(); setWeather(w === 'limpo' ? (r < .55 ? 'nublado' : 'ventania') : w === 'nublado' ? (r < .55 ? 'chuva' : 'limpo') : 'limpo'); }
  const [cv, rn, wd] = WX[VIVO.wx]; ENV.cover = damp(ENV.cover, cv, .12, dt); ENV.rain = damp(ENV.rain, rn * sstep(.75, .95, ENV.cover), .25, dt); if (ENV.rain < .002) ENV.rain = 0; VIS.wind.value = damp(VIS.wind.value, wd, .3, dt);
  VIS.wet.value = ENV.rain > VIS.wet.value ? damp(VIS.wet.value, ENV.rain, .12, dt) : Math.max(0, VIS.wet.value - dt / 70);
  const R = RAIN.m; R.visible = ENV.rain > .02 && !PL.room; if (R.visible) { R.material.uniforms.k.value = ENV.rain; R.material.uniforms.c.value.copy(ENV.fogCol).multiplyScalar(1.5).addScalar(.06); }
  RAIN.fly.material.uniforms.k.value = ENV.night * (1 - ENV.rain); RAIN.fly.visible = ENV.night > .05 && ENV.rain < .9 && !PL.room;
  if (AUD.on) { if (!RAIN.g) { const C = AUD.ctx, n = C.createBufferSource(); n.buffer = AUD.noise; n.loop = true; const f = C.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1400; RAIN.f = f; RAIN.g = C.createGain(); RAIN.g.gain.value = 0; n.connect(f); f.connect(RAIN.g); RAIN.g.connect(AUD.ambBus); n.start(); } RAIN.g.gain.setTargetAtTime(ENV.rain * (PL.room ? .10 : .26), AUD.ctx.currentTime, .4); }
  if (ENV.rain > .3) {
    if (!PL.room) { PL.water = Math.min(100, PL.water + 2.2 * ENV.rain * dt); PL.heat = Math.max(0, PL.heat - 6 * dt); }
    VIVO.rainT -= dt; if (VIVO.rainT <= 0 && !PL.room) { VIVO.rainT = .03; const x = PL.a.pos.x + rnd(-9, 9), z = PL.a.pos.z + rnd(-9, 9); PN.emit(x, floorY(x, z) + .05, z, rnd(-.3, .3), rnd(.8, 1.6), rnd(-.3, .3), .22, .05, .25, .7, .76, .82, .35, 9, 0); }
    VIVO.thunder -= dt; if (VIVO.thunder <= 0) { VIVO.thunder = rnd(9, 24); VIVO.flash = 1; const far = rnd(.4, 2.2); setTimeout(() => { AUD.burst(null, 'lowpass', 160, 2.6, .9, 1); AUD.burst(null, 'lowpass', 70, 3.4, 1, 1); }, far * 1000); }
  }
  VIVO.flash = Math.max(0, VIVO.flash - rdt * 3.2);
  if (VIVO.wx === 'ventania' && !PL.room && Math.random() < dt * 9) { const x = PL.a.pos.x + rnd(-24, 24), z = PL.a.pos.z + rnd(-24, 24); _fc.set(0xc89a6a).convertSRGBToLinear(); PN.emit(x, groundY(x, z) + .3, z, -rnd(5, 9), rnd(.1, .7), rnd(-1, 1), rnd(1.2, 2.4), rnd(1.2, 2.4), 2.2, _fc.r, _fc.g, _fc.b, .16, 0, .1); }
}

/* ---------- direção de fotografia ---------- */
function updateLook(rdt) {
  // quem encosta na câmera não tapa a visão
  for (const o of ACT) if (o !== PL.a && o.vis && o.dist < 9) { const q = o.pos, c = camera.position, near = Math.hypot(q.x - c.x, q.z - c.z) < (o.kind === 'quad' ? 1.1 : .75) && Math.abs(q.y + 1.2 - c.y) < 1.4; if (o.h.root.visible === near) o.h.root.visible = !near; }
  const P = POST, aim = PL.aim; P.sf = damp(P.sf, PL.sfOn ? 1 : 0, 7, rdt); P.track = damp(P.track, PL.tracker > 0 ? 1 : 0, 6, rdt);
  const ft = AIM.dist ? clamp(AIM.dist, 3, 90) : 20; P.focus = damp(P.focus, aim > .5 || PL.lock ? ft : 9, 6, rdt);
  P.dof = damp(P.dof, !PL.a.alive ? .9 : G.cineLock ? .8 : aim > .5 && !PL.sfOn ? .55 * aim : 0, 6, rdt);
  P.expo = damp(P.expo, (PL.room ? 1.75 : 1) * (1 + ENV.night * .18), 1.6, rdt); P.expo += VIVO.flash * rdt * 9;
  P.hurt = clamp(Math.max(0, .8 - PL.hurtT * 2.2) + (PL.a.hp < 35 && PL.a.alive ? (1 - PL.a.hp / 35) * .3 : 0), 0, 1);
}
const timeTarget = () => PL.sfOn ? .25 : VIVO.slow > 0 ? .22 : 1;
function vivoKill(a, zone) { // último homem de pé: o tempo pesa
  if (a.team !== 'gang' && a.team !== 'law') return; if (zone === 'head') feat('olho', 10);
  if (HORSE.speed > 6 && PL.mounted) feat('cavaleiro', 12); if (PL.weapon === 'peixeira') feat('peixeira', 8);
  let n = 0; for (const o of ACT) if (o !== a && o.alive && o.st === 'combat' && o.dist < 90) n++;
  if (n === 0 && VIVO.engaged >= 3) { VIVO.slow = .75; VIVO.engaged = 0; AUD.setRate(.6); setTimeout(() => { if (!PL.sfOn) AUD.setRate(1); }, 1400); }
  const H = VIVO.hunt; if (H && H.a === a) { H.done = 'morto'; HUD.card('PROCURADO', H.name + ' tombou', 'Volte a uma delegacia para receber Rs ' + H.rew + '.', 4); feat('cacador', 3); saveGame(); }
}

/* ---------- façanhas ---------- */
const FEATS = { olho: ['Olho de carcará', 'tiros na cabeça', 80], cavaleiro: ['Tiro a galope', 'cabras abatidos a cavalo', 100], peixeira: ['Fio da peixeira', 'golpes fatais de peixeira', 80], cacador: ['Caçador de cabeças', 'procurados entregues ou abatidos', 200], estrada: ['Amigo da estrada', 'viajantes ajudados', 120], onca: ['Matador de onça', 'onças-pintadas vencidas', 150], duelo: ['Mão ligeira', 'duelos ganhos na estrada', 150] };
const FEAT_N = { olho: 10, cavaleiro: 12, peixeira: 8, cacador: 3, estrada: 5, onca: 2, duelo: 3 };
function feat(k) { const N = FEAT_N[k], v = VIVO.feats[k] || 0; if (v >= N) return; VIVO.feats[k] = v + 1; if (v + 1 === N) { G.money += FEATS[k][2]; HUD.card('FAÇANHA', FEATS[k][0], `${N} ${FEATS[k][1]}. Prêmio: Rs ${FEATS[k][2]}.`, 4); AUD.sting(true); } }
const featsHTML = () => '<br>Façanhas: ' + Object.keys(FEATS).map(k => `${FEATS[k][0]} ${Math.min(VIVO.feats[k] || 0, FEAT_N[k])}/${FEAT_N[k]}`).join(' · ');

/* ---------- encontros na estrada ---------- */
function encSpot(r) { const P = PL.mounted ? HORSE.a.pos : PL.a.pos, y = PL.mounted ? HORSE.q.root.rotation.y : CAM.yaw; let best = null, bs = 1e9; for (let k = 0; k < 26; k++) { const a = y + rnd(-1.1, 1.1), d = r + rnd(-8, 12), x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; if (!walkable(x, z) || townAt({ x, z }) || groundNormal(x, z, _av).y < .86) continue; const s = Math.min(roadDist(x, z), 30); if (s < bs) { bs = s; best = [x, z]; } } return best; }
const NAMES = ['Zé Pretinho', 'Chico Preá', 'Tonho da Grota', 'Mané Curisco', 'Sinhô Cascavel', 'Bento Jararaca', 'Lula Facão', 'Dió Carcará', 'Nego Vilarim', 'Quinca Pé de Vento'];
const ENC = {
  tropeiro(x, z) { // tropeiro atacado
    const v = spawnHuman('viajante', LOOKS.townsman(), x, z, 0, { team: 'civ', hp: 90 }), E = { t: 'tropeiro', v, x, z, men: [] }; v.h.gesture = 'cower'; E.mula = spawnQuad('horse2', { coat: 0x7a6248, mane: 0x2a2018, points: 0x3a2c20, saddle: true, blanket: 0x3f6f8a, scale: .82 }, x + 2.4, z + 1, 1, { team: 'animal', hp: 200 });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rnd(0, 1), [bx, bz] = findSpot(x + Math.sin(a) * 9, z + Math.cos(a) * 9); const b = spawnHuman('bandit', LOOKS.bandit(), bx, bz, Math.atan2(x - bx, z - bz), { team: 'gang', hostile: true, weapon: pick(['revolver', 'rifle', 'revolver']), grp: 'enc', hp: 85 }); b.gest = i ? null : 'talk'; E.men.push(b); }
    HUD.big('Socorro! Ladrões!'); AUD.shot('revolver', v.pos, false); return E;
  },
  retirante(x, z) { const v = spawnHuman('viajante', LOOKS.romeiro(), x, z, 0, { team: 'civ', hp: 60 }), w = spawnHuman('viajante', LOOKS.townswoman(), x + 1.2, z + .5, .5, { team: 'civ', hp: 60 }); v.h.gesture = 'sit'; w.h.gesture = 'talk'; HUD.toast('Retirantes da seca pedem água na beira da estrada.', 3.5); return { t: 'retirante', v, w, x, z }; },
  ladrao(x, z) { const v = spawnHuman('viajante', LOOKS.townswoman(), x, z, 0, { team: 'civ', hp: 60 }), [tx, tz] = findSpot(x + 5, z + 5), l = spawnHuman('ladrao', LOOKS.townsman(), tx, tz, 0, { team: 'civ', hp: 70 }); v.h.gesture = 'handsUp'; const P = PL.a.pos; l.fa = Math.atan2(tx - P.x, tz - P.z) + rnd(-.7, .7); HUD.big('Pega ladrão!'); return { t: 'ladrao', v, l, x, z, run: true }; },
  duelo(x, z) { const v = spawnHuman('viajante', Object.assign(LOOKS.bandit(), { vest: 0x1c1814, scarf: 0x101010 }), x, z, 0, { team: 'civ', hp: 80, weapon: 'revolver' }); HUD.toast('Um pistoleiro espera parado no meio do caminho.', 3.5); return { t: 'duelo', v, x, z, ph: 'conv' }; },
};
function spawnOnca() {
  const s = encSpot(38); if (!s) return; const a = spawnQuad('onca', { kind: 'cat', coat: 0xc88a3a, belly: 0xf0e4cc, points: 0xb87a34, muzzle: 0xe8d8c0, spot: 0xb87c34, saddle: false, scale: .56 }, s[0], s[1], 0, { team: 'gang', hp: 150 });
  a.hostile = false; a.st = 'stalk'; VIVO.onca = a; HUD.toast('Um esturro no mato... onça por perto!', 3.5); AUD.burst(a.pos, 'lowpass', 220, 1.1, 1.2, 40);
}
function updateOnca(dt) {
  const a = VIVO.onca; if (!a) return; if (a.removed) { VIVO.onca = null; return; }
  if (!a.alive) { if (!a.cnt) { a.cnt = 1; feat('onca'); addResp(3, 'livrou a estrada da onça'); } if (a.deadT > 80) VIVO.onca = null; return; }
  const P = PL.a, p = a.pos, dx = P.pos.x - p.x, dz = P.pos.z - p.z, d = Math.hypot(dx, dz) || 1, f = Math.atan2(dx, dz); a.atk = (a.atk || 0) - dt; a.hostile = d < 26;
  if (d > 120 || townAt(P.pos) || PL.room || !P.alive) { if (d > 60) { removeActor(a); VIVO.onca = null; } else locomote(a, -dx / d * 6, -dz / d * 6, f + Math.PI, dt, 4); return; }
  if (a.st === 'back') { a.t -= dt; locomote(a, Math.sin(a.fa) * 8, Math.cos(a.fa) * 8, a.fa, dt, 4); if (a.t <= 0) a.st = 'stalk'; }
  else if (a.st === 'leap') { a.t -= dt; locomote(a, Math.sin(a.fa) * 13, Math.cos(a.fa) * 13, a.fa, dt, 14); p.y += Math.sin(Math.max(0, a.t) / .45 * Math.PI) * .22; if (d < 1.7 && !a.hitDone && VIVO.roll <= 0) { a.hitDone = true; damagePlayer(PL.mounted ? 14 : 26, _av.set(dx / d, 0, dz / d), a, 'torso'); CAM.shake = 1; } if (a.t <= 0) { a.st = 'back'; a.t = rnd(1.4, 2.4); a.fa = f + Math.PI + rnd(-1, 1); } }
  else { const sp = d > 14 ? 5 : 8.5; locomote(a, dx / d * sp, dz / d * sp, f, dt, 4); if (d < 5.2 && a.atk <= 0) { a.st = 'leap'; a.t = .45; a.fa = f; a.hitDone = false; a.atk = 2.4; AUD.burst(p, 'bandpass', 300, .7, 1.4, 20); } }
}
function endEnc(ok) { const E = VIVO.enc; if (!E) return; VIVO.enc = null; VIVO.encT = rnd(75, 140); if (ok) feat('estrada'); for (const a of [E.v, E.w, E.l, E.mula, ...(E.men || [])]) if (a && !a.removed) { a.encOld = true; if (a.alive && a.kind === 'human' && a.role !== 'bandit') { a.role = 'law'; a.team = 'civ'; a.hostile = false; a.st = 'leave'; a.h.gesture = null; a.home = new V3(a.pos.x + rnd(-1, 1) * 150, 0, a.pos.z + 150); } else if (a === E.mula) VIVO.goats.push(a); } }
function updateEncounter(dt) {
  const E = VIVO.enc, P = PL.a;
  if (!E) { if (vivoFree() && !combatNear(120)) { VIVO.encT -= dt; if (VIVO.encT <= 0) { VIVO.encT = 30; if (!VIVO.onca && Math.random() < (ENV.night > .4 ? .4 : .14)) { spawnOnca(); VIVO.encT = rnd(80, 140); return; } const s = encSpot(PL.mounted ? 62 : 44); if (s) { let k = pick(['tropeiro', 'retirante', 'ladrao', 'duelo']); if (k === VIVO.lastEnc) k = pick(['tropeiro', 'retirante', 'ladrao', 'duelo']); VIVO.lastEnc = k; VIVO.enc = ENC[k](s[0], s[1]); } } } return; }
  const v = E.v, d = flat(v.pos, P.pos); if (!P.alive || d > 150 && !(E.t === 'ladrao')) { if (G.duelFire && E.t === 'duelo') duelEnd(); endEnc(false); return; }
  if (!v.alive) { if (E.t === 'duelo') { if (E.ph === 'fogo') { G.money += 60; HUD.card('DUELO', 'Mão mais ligeira', 'O pistoleiro caiu. Você levou a aposta de Rs 60.', 3.5); addTemor(3); addResp(3); feat('duelo'); AUD.sting(true); } duelEnd(); } endEnc(false); return; }
  if (d < 14 && E.ph !== 'fogo') v.h.root.rotation.y = dampAng(v.h.root.rotation.y, Math.atan2(P.pos.x - v.pos.x, P.pos.z - v.pos.z), 3, dt);
  if (E.t === 'tropeiro') { if (E.men.every(m => !m.alive || m.role === 'surrender' || m.team === 'civ')) { if (!E.free) { E.free = true; v.h.gesture = 'talk'; HUD.toast('O tropeiro está salvo. Fale com ele.', 3); } } }
  if (E.t === 'ladrao' && E.run) {
    const l = E.l; if (!l.alive) { E.run = false; E.bag = l.pos.clone(); } else if (l.hp < l.maxHp) { E.run = false; E.caught = true; l.h.gesture = 'handsUp'; HUD.toast('O ladrão se entregou. Pegue o dinheiro.', 2.5); }
    else { const p = l.pos, near = flat(p, P.pos); if (!walkable(p.x + Math.sin(l.fa) * 2.5, p.z + Math.cos(l.fa) * 2.5) || Math.abs(p.x) > 235 || Math.abs(p.z) > 235) l.fa += 1.2; const s = near < 30 ? 5.4 : 3.4; locomote(l, Math.sin(l.fa) * s, Math.cos(l.fa) * s, l.fa, dt, 5); if (near > 160) { HUD.toast('O ladrão sumiu no mato.'); endEnc(false); } }
  }
  if (E.t === 'duelo') duelStep(E, dt);
}
function duelBegin(E) {
  const v = E.v, P = PL.a.pos; if (PL.mounted) dismount(true); fadeFlash(); const a = Math.atan2(P.x - v.pos.x, P.z - v.pos.z); let s = [v.pos.x + Math.sin(a) * 11, v.pos.z + Math.cos(a) * 11]; s = findSpot(s[0], s[1], 5); P.set(s[0], floorY(s[0], s[1]), s[1]); PL.a.vel.set(0, 0, 0); PL.speed = 0; PL.lock = null; VIVO.duck = false;
  const y = Math.atan2(v.pos.x - P.x, v.pos.z - P.z); PL.h.root.rotation.y = CAM.yaw = y; CAM.pitch = -.04; v.yawT = v.h.root.rotation.y = y + Math.PI; v.h.gesture = null; G.cineLock = true; document.body.classList.add('cine'); PL.aimOn = false; IN.aimToggle = false; setDrawn(false); if (PL.weapon !== 'revolver') switchWeapon('revolver'); if (!PL.mag.revolver) PL.mag.revolver = 1;
  E.ph = 'espera'; E.tm = rnd(2.6, 4.8); HUD.card('DUELO', 'Treze passos', 'Quando aparecer SAQUE!, mire e atire primeiro.', 2.2, true);
}
function duelEnd() { G.cineLock = false; G.duelFire = false; document.body.classList.remove('cine'); if (PL.sfOn && PL.sfFree) sfToggle(true); if (!IN.touch) IN.aimToggle = false; }
function duelStep(E, dt) {
  const v = E.v; if (E.ph === 'espera') { E.tm -= dt; v.h.aim = 0; if (E.tm <= 0) { E.ph = 'fogo'; E.tm = rnd(1.15, 1.5); G.duelFire = true; HUD.big('SAQUE!'); AUD.sting(false); } }
  else if (E.ph === 'fogo') { E.tm -= dt; v.h.drawn = 1; v.h.updateGunVis(); v.h.aim = damp(v.h.aim, 1, 5, dt); if (E.tm <= 0) { const mz = v.h.muzzleWorld(_av3), dir = actorChest(PL.a, _av4).sub(mz).normalize(); FX.muzzle(mz, dir); FLASH.add(mz, .5); AUD.shot('revolver', mz, false); TRACER.add(mz, actorChest(PL.a, _ae), [1, .78, .45], .02, .1); damagePlayer(30, dir, v, 'torso'); E.tm = 1.1; } }
}
function vivoContext() {
  const P = PL.a.pos, E = VIVO.enc, H = VIVO.hunt;
  if (E) { const v = E.v, d = flat(v.pos, P);
    if (E.t === 'tropeiro' && E.free && d < 3) return { label: 'Falar com o tropeiro', btn: 'FALAR', fn: () => { G.money += 45; PL.items.carne++; addResp(5, 'salvou um tropeiro'); HUD.toast('"Deus lhe pague!" +Rs 45 e carne de sol.', 3); endEnc(true); } };
    if (E.t === 'retirante' && d < 3) return { label: 'Dar água do cantil', label2: 'Dar Rs 20', btn: 'DAR ÁGUA', fn: () => { if (PL.water < 25) { HUD.toast('Seu cantil está quase seco.'); return; } PL.water -= 25; addResp(5, 'matou a sede dos retirantes'); retiranteTip(); endEnc(true); }, fn2: () => { if (G.money < 20) { HUD.toast('Dinheiro curto.'); return; } G.money -= 20; addResp(6, 'ajudou os retirantes'); retiranteTip(); endEnc(true); } };
    if (E.t === 'ladrao') { const l = E.l; if (E.run && l.alive && flat(l.pos, P) < 2.3) return { label: 'Derrubar o ladrão', btn: 'DERRUBAR', fn: () => { l.hp -= 1; l.h.flinch(0, 1, 1); AUD.thud(l.pos, 1); } };
      if (!E.run && !E.has && flat(E.bag || l.pos, P) < 2.6) return { label: 'Pegar o dinheiro roubado', btn: 'PEGAR', fn: () => { E.has = true; AUD.coin(); if (l.alive) { l.h.gesture = 'cower'; } HUD.toast('Devolva à dona do dinheiro — ou fique com ele.', 3); } };
      if (E.has && d < 3) return { label: 'Devolver o dinheiro', label2: 'Ficar com Rs 70', btn: 'DEVOLVER', fn: () => { G.money += 25; addResp(6, 'devolveu o que era dela'); endEnc(true); }, fn2: () => { G.money += 70; addResp(-7, 'roubou de quem já foi roubada'); addTemor(4); endEnc(false); } }; }
    if (E.t === 'duelo' && E.ph === 'conv' && d < 4) return { label: 'Aceitar o duelo (aposta Rs 60)', label2: 'Recusar', btn: 'DUELO', fn: () => duelBegin(E), fn2: () => { HUD.toast('"Cabra frouxo", ele cospe no chão.'); addTemor(-2); endEnc(false); } };
  }
  if (H && H.a && H.a.surrender && H.a.alive && flat(H.a.pos, P) < 3) return { label: 'Amarrar ' + H.name, label2: 'Executar', btn: 'AMARRAR', fn: () => { H.done = 'vivo'; H.rew = Math.round(H.rew * 1.6); const a = H.a; a.h.gesture = 'cower'; a.surrender = false; a.role = 'law'; a.st = 'leave'; a.team = 'civ'; a.home = a.pos.clone(); removeActor(a); HUD.card('PROCURADO', H.name + ' amarrado', 'Um vaqueiro o leva à cidade. Receba Rs ' + H.rew + ' na delegacia.', 4); addResp(5); feat('cacador'); saveGame(); }, fn2: () => killActor(H.a, _av.set(Math.sin(CAM.yaw), 0, Math.cos(CAM.yaw)), 'torso', PL.a) };
  if (VIVO.onca && !VIVO.onca.alive && !VIVO.onca.skinned && flat(VIVO.onca.pos, P) < 2.8) return { label: 'Tirar o couro da onça', btn: 'ESFOLAR', fn: () => { VIVO.onca.skinned = true; PL.busy = 1.4; PL.h.gesture = 'skin'; PL.gestT = 1.4; G.pelts += 5; HUD.toast('Couro de onça: vale por 5 couros na venda.', 3); } };
  return null;
}
function retiranteTip() { if (!VIVO.hunt && Math.random() < .6) { posters(); const h = VIVO.posters[0]; takeHunt(h, true); } else { PL.items.rapadura++; HUD.toast('"Deus lhe acompanhe." Ganhou uma rapadura.', 3); } }

/* ---------- procurados: cartazes da delegacia ---------- */
function posters() {
  if (VIVO.posters && VIVO.posters.length) return VIVO.posters; VIVO.posters = []; const nm = NAMES.slice().sort(() => Math.random() - .5);
  for (let k = 0; k < 60 && VIVO.posters.length < 3; k++) { const x = rnd(-190, 190), z = rnd(-190, 190); if (!freeSpot(x, z, 14) || TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.r + 26) || VIVO.posters.some(o => Math.hypot(o.x - x, o.z - z) < 80)) continue; const n = 2 + VIVO.posters.length; VIVO.posters.push({ name: nm[VIVO.posters.length], x, z, n, rew: 70 + n * 35 + MIS.i * 15, near: nearestOf(TOWNS, { x, z }).name }); }
  return VIVO.posters;
}
function takeHunt(h, tip) { VIVO.posters = VIVO.posters.filter(o => o !== h); VIVO.hunt = { name: h.name, x: h.x, z: h.z, n: h.n, rew: h.rew, near: h.near, done: null, a: null }; HUD.toast((tip ? 'Os retirantes contam onde se esconde ' : 'Cartaz arrancado: ') + h.name + ' · veja a estrela no mapa.', 4); saveGame(); }
function sheriffItems(it) {
  const H = VIVO.hunt; if (H && H.done) it(`Entregar ${H.name} (${H.done})`, 'O delegado conta as notas.', -H.rew, () => true, () => { addResp(H.done === 'vivo' ? 6 : 3); VIVO.hunt = null; });
  else if (H) it(`Atrás de ${H.name}`, `Escondido perto de ${H.near}. Vivo paga mais. Toque para desistir.`, 0, () => true, () => { if (H.a && !H.a.removed) for (const a of ACT.slice()) if (a.grp === 'hunt') removeActor(a); VIVO.hunt = null; }, 'DESISTIR');
  else for (const h of posters().slice()) it(`PROCURADO: ${h.name}`, `${h.n} capangas, perto de ${h.near}. Paga Rs ${h.rew}; vivo, Rs ${Math.round(h.rew * 1.6)}.`, 0, () => true, () => takeHunt(h), 'ACEITAR');
}
function updateHunt() {
  const H = VIVO.hunt; if (!H || H.done) return; const d = Math.hypot(PL.a.pos.x - H.x, PL.a.pos.z - H.z);
  if (!H.a && d < 95) {
    const [x, z] = findSpot(H.x, H.z); H.a = spawnHuman('bandit', Object.assign(LOOKS.bandit(), { coat: 0x3a2a20, scarf: 0xb02018, must: 0x14100c }), x, z, 0, { team: 'gang', hostile: true, weapon: 'rifle', grp: 'hunt', hp: 190, skill: .8 }); H.a.gest = 'sit'; H.a.boss = true; H.a.mission = false; H.a.wantedMan = true;
    for (let i = 0; i < H.n; i++) { const a = i / H.n * TAU + 1, [bx, bz] = findSpot(x + Math.sin(a) * 4, z + Math.cos(a) * 4); const b = spawnHuman('bandit', LOOKS.bandit(), bx, bz, Math.atan2(x - bx, z - bz), { team: 'gang', hostile: true, weapon: pick(['rifle', 'revolver', 'shotgun']), grp: 'hunt', hp: 90 }); b.gest = i % 2 ? 'talk' : 'sit'; } HUD.toast(`O bando de ${H.name} está por perto. Vá agachado.`, 3.5);
  } else if (H.a && H.a.removed) H.a = null;
  else if (H.a && !H.a.alive && !H.done) { H.done = 'morto'; HUD.toast(H.name + ' morreu. Receba na delegacia.', 3); }
}
const vivoMarks = () => { const L = [], E = VIVO.enc, H = VIVO.hunt; if (E) L.push([E.t === 'ladrao' && E.run ? E.l.pos.x : E.v.pos.x, E.t === 'ladrao' && E.run ? E.l.pos.z : E.v.pos.z, '#7fd0ff']); if (H) { if (H.done) { const r = nearestOf(ROOMS.filter(o => o.type === 'XERIFE').map(o => ({ x: (o.x0 + o.x1) / 2, z: (o.z0 + o.z1) / 2 })), PL.a.pos); if (r) L.push([r.x, r.z, '#ffe27a', 1]); } else L.push([H.x, H.z, '#ff5a3a', 1]); } return L; };
function starPath(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - HP, q = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }

/* ---------- a cada quadro ---------- */
function vivoUpdate(dt, rdt) {
  VIVO.rollCd -= dt; if (VIVO.roll > 0) VIVO.roll = Math.max(0, VIVO.roll - dt); VIVO.slow = Math.max(0, VIVO.slow - rdt);
  for (const q of IN.q) { if (q === 'roll') startRoll(); else if (q === 'duck') toggleDuck(); }
  if (VIVO.duck && (PL.mounted || IN.sprint && PL.speed > 1 && PL.aim < .3 || !PL.a.alive || G.cineLock)) VIVO.duck = false;
  PL.h.sneak = damp(PL.h.sneak || 0, VIVO.duck ? 1 : 0, 9, dt); PL.h.roll = VIVO.roll > 0 ? 1 - VIVO.roll / .62 : 0;
  let n = 0; for (const a of ACT) if (a.alive && a.st === 'combat' && a.dist < 90) n++; if (n) { VIVO.engaged = Math.max(VIVO.engaged, n); VIVO.engT = 6; } else if ((VIVO.engT -= dt) <= 0) VIVO.engaged = 0;
  updateWeather(dt, rdt); trample(dt); updateOnca(dt); updateEncounter(dt); updateHunt(); updateLook(rdt);
  for (let i = VIVO.goats.length - 1; i >= 0; i--) { const a = VIVO.goats[i]; if (a.removed) { VIVO.goats.splice(i, 1); continue; } if (a.alive && a.role === 'criacao' && a.dist < 90) { aiDeer(a, dt); if (a.dist < 26 && a.h.look.kind === 'goat' && Math.random() < dt * .05) bleat(a.pos); } }
}
function bleat(p) { if (!AUD.on) return; const C = AUD.ctx, t = C.currentTime, [v, pan] = AUD.spatial(p, 9), o = C.createOscillator(), l = C.createOscillator(), lg = C.createGain(), g = C.createGain(), f = C.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = rnd(330, 460); l.frequency.value = 13; lg.gain.value = 34; l.connect(lg); lg.connect(o.frequency); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09 * v, t + .05); g.gain.linearRampToValueAtTime(0, t + .6); o.connect(f); f.connect(g); g.connect(AUD.out(1, pan)); o.start(t); l.start(t); o.stop(t + .65); l.stop(t + .65); }
function vivoReset(s) { endEnc(false); for (const a of ACT.slice()) if (a.encOld || a.role === 'onca' || a.grp === 'hunt' || a.role === 'viajante') { if (!VIVO.goats.includes(a)) removeActor(a); } Object.assign(VIVO, { roll: 0, duck: false, slow: 0, onca: null, hunt: null, posters: null, feats: {}, encT: 45, engaged: 0 }); ENV.rain = 0; VIS.wet.value = 0; ENV.cover = .42; setWeather('limpo', true); if (s) { if (s.feats && typeof s.feats === 'object') VIVO.feats = s.feats; if (s.hunt && typeof s.hunt.name === 'string') VIVO.hunt = Object.assign(s.hunt, { a: null }); } }
const vivoSave = () => { const H = VIVO.hunt; return { feats: VIVO.feats, hunt: H ? { name: H.name, x: H.x, z: H.z, n: H.n, rew: H.rew, near: H.near, done: H.done } : null }; };
