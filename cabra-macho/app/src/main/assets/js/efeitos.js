/* Cabra Macho — efeitos: partículas (poeira, fumaça, faíscas, sangue), rastros de bala, clarão do cano,
   marcas de impacto, chapéus voando, e áudio sintetizado (tiros com eco de cânion, ricochetes, cascos, vento, grilos, violão). */
'use strict';

/* ---------- partículas: duas nuvens de pontos (normal e aditiva), atualizadas na CPU ---------- */
class Particles {
  constructor(n, additive) {
    this.n = n; this.i = 0; this.alive = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.al = new Float32Array(n); this.sz = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grow = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.a0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcol', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 400 } }]),
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 pcol; varying vec3 vC; varying float vA; uniform float uScale;
        #include <fog_pars_vertex>
        void main(){ vC = pcol; vA = alpha; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(size * uScale / max(.1, -mvPosition.z), 0., 256.); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        #include <fog_pars_fragment>
        void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = vA * (1. - smoothstep(${additive ? '.0' : '.35'}, 1., r)); if (a < .004) discard;
          gl_FragColor = vec4(vC, a);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
      fog: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 2; scene.add(this.pts);
    this.g = g; for (let k = 0; k < n; k++) this.pos[k * 3 + 1] = -9999;
  }
  emit(x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, grav = 0, drag = 0) {
    const k = this.i; this.i = (this.i + 1) % this.n; const k3 = k * 3;
    this.pos[k3] = x; this.pos[k3 + 1] = y; this.pos[k3 + 2] = z; this.vel[k3] = vx; this.vel[k3 + 1] = vy; this.vel[k3 + 2] = vz;
    this.col[k3] = r; this.col[k3 + 1] = g; this.col[k3 + 2] = b; this.life[k] = life; this.max[k] = life; this.sz[k] = size; this.grow[k] = grow; this.a0[k] = a; this.al[k] = a; this.grav[k] = grav; this.drag[k] = drag;
  }
  update(dt) {
    let any = false;
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) continue; any = true;
      const k3 = k * 3; this.life[k] -= dt;
      if (this.life[k] <= 0) { this.al[k] = 0; this.pos[k3 + 1] = -9999; continue; }
      const d = Math.max(0, 1 - this.drag[k] * dt); this.vel[k3] *= d; this.vel[k3 + 1] = this.vel[k3 + 1] * d - this.grav[k] * dt; this.vel[k3 + 2] *= d;
      this.pos[k3] += this.vel[k3] * dt; this.pos[k3 + 1] += this.vel[k3 + 1] * dt; this.pos[k3 + 2] += this.vel[k3 + 2] * dt;
      this.sz[k] += this.grow[k] * dt; const t = this.life[k] / this.max[k]; this.al[k] = this.a0[k] * Math.min(1, t * 2.5) * Math.min(1, (1 - t) * 12 + .3);
      if (this.grav[k] > 0) { const gy = groundY(this.pos[k3], this.pos[k3 + 2]); if (this.pos[k3 + 1] < gy + .02) { this.pos[k3 + 1] = gy + .02; this.vel[k3] *= .3; this.vel[k3 + 1] = 0; this.vel[k3 + 2] *= .3; } }
    }
    if (any || this._any) { const a = this.g.attributes; a.position.needsUpdate = a.pcol.needsUpdate = a.alpha.needsUpdate = a.size.needsUpdate = true; }
    this._any = any;
  }
}
const PN = new Particles(700, false), PA = new Particles(300, true);
const _fc = new THREE.Color();
const FX = {
  dust(p, n = 6, spread = .6, col = 0xc89a6a, up = .8, size = .7) {
    _fc.set(col).convertSRGBToLinear();
    for (let i = 0; i < n; i++) PN.emit(p.x + rnd(-.2, .2), p.y + rnd(0, .2), p.z + rnd(-.2, .2), rnd(-spread, spread), rnd(.2, up), rnd(-spread, spread), rnd(.8, 1.8), size * rnd(.6, 1.2), size * 1.4, _fc.r, _fc.g, _fc.b, rnd(.25, .45), 0, 1.6);
  },
  smoke(p, n = 5, dir) {
    for (let i = 0; i < n; i++) { const s = rnd(.4, 1.4), v = rnd(.3, .9); PN.emit(p.x, p.y, p.z, (dir ? dir.x * v * 2 : 0) + rnd(-.3, .3), rnd(.2, .7), (dir ? dir.z * v * 2 : 0) + rnd(-.3, .3), rnd(1.2, 2.4), .25 * s, .9, .62, .6, .57, rnd(.22, .4), -.05, 1.2); }
  },
  sparks(p, n = 8, nrm) {
    for (let i = 0; i < n; i++) PA.emit(p.x, p.y, p.z, (nrm ? nrm.x * 3 : 0) + rnd(-3, 3), (nrm ? nrm.y * 3 : 0) + rnd(0, 4), (nrm ? nrm.z * 3 : 0) + rnd(-3, 3), rnd(.15, .4), rnd(.05, .1), -.1, 1.6, .9, .4, 1, 9, 0);
  },
  blood(p, dir, n = 10) {
    for (let i = 0; i < n; i++) PN.emit(p.x, p.y, p.z, dir.x * rnd(1, 4) + rnd(-1, 1), rnd(-.5, 2.2), dir.z * rnd(1, 4) + rnd(-1, 1), rnd(.4, .9), rnd(.06, .13), .05, .32, .015, .01, .95, 9, .5);
    for (let i = 0; i < 3; i++) PN.emit(p.x, p.y, p.z, dir.x * .6, rnd(0, .3), dir.z * .6, rnd(.3, .6), .2, .7, .28, .02, .015, .5, 0, 2);
  },
  muzzle(p, d) {
    for (let i = 0; i < 6; i++) { const v = rnd(2, 9); PA.emit(p.x, p.y, p.z, d.x * v + rnd(-.6, .6), d.y * v + rnd(-.6, .6), d.z * v + rnd(-.6, .6), rnd(.04, .09), rnd(.12, .3), 2, 1.8, 1.1, .45, 1, 0, 6); }
    FX.smoke(p, 6, d);
  },
  splash(p) { for (let i = 0; i < 12; i++) PN.emit(p.x, p.y, p.z, rnd(-1.2, 1.2), rnd(2, 5), rnd(-1.2, 1.2), rnd(.5, .9), rnd(.08, .16), .3, .7, .8, .85, .7, 12, 0); },
  wood(p, nrm) { for (let i = 0; i < 8; i++) PN.emit(p.x, p.y, p.z, nrm.x * rnd(1, 3) + rnd(-1, 1), nrm.y * 2 + rnd(0, 2.5), nrm.z * rnd(1, 3) + rnd(-1, 1), rnd(.4, .9), rnd(.04, .08), 0, .35, .2, .1, .95, 9, .4); FX.dust(p, 3, .5, 0xb08a60, .5, .35); },
};

/* ---------- rastros de bala: fitas viradas para a câmera ---------- */
const TRACER = (() => {
  const N = 24, pos = new Float32Array(N * 12), col = new Float32Array(N * 12), idx = [];
  for (let i = 0; i < N; i++) { const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  m.frustumCulled = false; m.renderOrder = 3; scene.add(m);
  const list = []; for (let i = 0; i < N; i++) list.push({ a: new V3(), b: new V3(), t: 0, life: 0, w: .03, c: [1, 1, 1] });
  let next = 0; const side = new V3(), view = new V3(), d = new V3(), h = new V3(), tl = new V3();
  return {
    add(a, b, c = [1, .85, .5], w = .028, life = .12) { const o = list[next]; next = (next + 1) % N; o.a.copy(a); o.b.copy(b); o.t = 0; o.life = life; o.w = w; o.c = c; },
    update(dt) {
      for (let i = 0; i < N; i++) {
        const o = list[i], k = i * 12; if (o.life <= 0) { for (let j = 0; j < 12; j++) col[k + j] = 0; continue; }
        o.t += dt; const f = o.t / o.life; if (f >= 1) { o.life = 0; continue; }
        // a bala "corre" do cano ao alvo: o rastro é um trecho que avança e some
        const L = o.a.distanceTo(o.b), head = Math.min(1, f * 3.2), tail = Math.max(0, head - Math.min(1, 9 / Math.max(L, 1)));
        h.lerpVectors(o.a, o.b, head); tl.lerpVectors(o.a, o.b, tail);
        d.subVectors(h, tl); view.subVectors(camera.position, tl); side.crossVectors(d, view).normalize().multiplyScalar(o.w * (1 + L * .004));
        pos[k] = tl.x - side.x; pos[k + 1] = tl.y - side.y; pos[k + 2] = tl.z - side.z; pos[k + 3] = tl.x + side.x; pos[k + 4] = tl.y + side.y; pos[k + 5] = tl.z + side.z;
        pos[k + 6] = h.x + side.x; pos[k + 7] = h.y + side.y; pos[k + 8] = h.z + side.z; pos[k + 9] = h.x - side.x; pos[k + 10] = h.y - side.y; pos[k + 11] = h.z - side.z;
        const a = 1 - f * f;
        for (let j = 0; j < 2; j++) { col[k + j * 3] = o.c[0] * a * .15; col[k + j * 3 + 1] = o.c[1] * a * .15; col[k + j * 3 + 2] = o.c[2] * a * .15; }
        for (let j = 2; j < 4; j++) { col[k + j * 3] = o.c[0] * a; col[k + j * 3 + 1] = o.c[1] * a; col[k + j * 3 + 2] = o.c[2] * a; }
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    }
  };
})();

/* ---------- clarão do cano (sprite) ---------- */
const FLASH = (() => {
  const tex = canvasTex(128, 128, (c) => {
    c.translate(64, 64);
    for (let i = 0; i < 9; i++) { c.rotate(TAU / 9 + Math.random() * .3); const L = 30 + Math.random() * 34; const g = c.createLinearGradient(0, 0, L, 0); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -6); c.lineTo(L, 0); c.lineTo(0, 6); c.fill(); }
    const r = c.createRadialGradient(0, 0, 0, 0, 0, 30); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(1, 'rgba(255,180,80,0)'); c.fillStyle = r; c.fillRect(-64, -64, 128, 128);
  });
  const list = [];
  for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, toneMapped: false })); s.visible = false; s.renderOrder = 4; scene.add(s); list.push({ s, t: 0 }); }
  let next = 0;
  return {
    add(p, size = .55) { const o = list[next]; next = (next + 1) % list.length; o.s.position.copy(p); o.s.scale.setScalar(size * rnd(.8, 1.25)); o.s.material.rotation = rnd(0, TAU); o.s.visible = true; o.t = .055;
      flash.position.copy(p); flash.intensity = 3.2; },
    update(dt) { for (const o of list) if (o.t > 0) { o.t -= dt; if (o.t <= 0) o.s.visible = false; } flash.intensity = Math.max(0, flash.intensity - dt * 60); }
  };
})();

/* ---------- marcas de bala e sangue (decalques) ---------- */
const DECAL = (() => {
  const N = 60, pos = new Float32Array(N * 12), uv = new Float32Array(N * 8), idx = [];
  for (let i = 0; i < N; i++) { const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const tex = canvasTex(128, 64, (c) => {
    let r = c.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(10,6,4,1)'); r.addColorStop(.25, 'rgba(25,15,10,.95)'); r.addColorStop(.5, 'rgba(60,40,25,.45)'); r.addColorStop(1, 'rgba(60,40,25,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, d = 8 + Math.random() * 22, s = 2 + Math.random() * 9; r = c.createRadialGradient(96 + Math.cos(a) * d, 32 + Math.sin(a) * d, 0, 96 + Math.cos(a) * d, 32 + Math.sin(a) * d, s); r.addColorStop(0, 'rgba(90,8,6,.9)'); r.addColorStop(1, 'rgba(90,8,6,0)'); c.fillStyle = r; c.fillRect(64, 0, 64, 64); }
    r = c.createRadialGradient(96, 32, 0, 96, 32, 20); r.addColorStop(0, 'rgba(100,10,8,.95)'); r.addColorStop(1, 'rgba(100,10,8,0)'); c.fillStyle = r; c.fillRect(64, 0, 64, 64);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ specular: 0, map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  let next = 0; const t1 = new V3(), t2 = new V3(), up = new V3();
  return {
    add(p, n, size = .12, blood = false) {
      const k = next; next = (next + 1) % N;
      up.set(0, 1, 0); if (Math.abs(n.y) > .9) up.set(1, 0, 0);
      t1.crossVectors(n, up).normalize(); t2.crossVectors(n, t1);
      const a = rnd(0, TAU), c = Math.cos(a) * size, s = Math.sin(a) * size, o = .01;
      const P = [[-c + s, -s - c], [c + s, s - c], [c - s, s + c], [-c - s, -s + c]];
      for (let i = 0; i < 4; i++) { const q = k * 12 + i * 3; pos[q] = p.x + t1.x * P[i][0] + t2.x * P[i][1] + n.x * o; pos[q + 1] = p.y + t1.y * P[i][0] + t2.y * P[i][1] + n.y * o; pos[q + 2] = p.z + t1.z * P[i][0] + t2.z * P[i][1] + n.z * o; }
      const u0 = blood ? .5 : 0; const U = [[u0, 0], [u0 + .5, 0], [u0 + .5, 1], [u0, 1]];
      for (let i = 0; i < 4; i++) { uv[k * 8 + i * 2] = U[i][0]; uv[k * 8 + i * 2 + 1] = U[i][1]; }
      g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true;
    },
    clear() { pos.fill(0); g.attributes.position.needsUpdate = true; }
  };
})();

/* ---------- objetos soltos com física simples (chapéus que voam) ---------- */
const LOOSE = [];
function throwLoose(mesh, vel, spin) { LOOSE.push({ m: mesh, v: vel.clone(), w: spin.clone(), t: 0 }); if (LOOSE.length > 12) { const o = LOOSE.shift(); scene.remove(o.m); } }
function updateLoose(dt) {
  for (const o of LOOSE) {
    if (o.rest) continue; o.t += dt; o.v.y -= 9.8 * dt * .55; o.v.multiplyScalar(1 - dt * .6);
    o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += o.w.x * dt; o.m.rotation.y += o.w.y * dt; o.m.rotation.z += o.w.z * dt;
    const g = floorY(o.m.position.x, o.m.position.z) + .03;
    if (o.m.position.y < g) { o.m.position.y = g; if (Math.abs(o.v.y) < 1.2) { o.rest = true; o.m.rotation.x = rnd(-.15, .15); o.m.rotation.z = rnd(-.15, .15); } else { o.v.y *= -.3; o.v.x *= .5; o.v.z *= .5; o.w.multiplyScalar(.5); } }
  }
}

/* ---------- fumaça das chaminés e poeira ambiente ---------- */
let _smk = 0;
function updateFX(dt, P) {
  PN.update(dt); PA.update(dt); TRACER.update(dt); FLASH.update(dt); updateLoose(dt);
  const sc = renderer.getDrawingBufferSize(_dbs).y / (2 * Math.tan(camera.fov * Math.PI / 360)); PN.mat.uniforms.uScale.value = PA.mat.uniforms.uScale.value = sc;
  _smk -= dt;
  if (_smk < 0) {
    _smk = .35;
    for (const s of SMOKERS) if (Math.abs(s.x - P.x) + Math.abs(s.z - P.z) < 160) PN.emit(s.x + rnd(-.1, .1), s.y, s.z + rnd(-.1, .1), rnd(.2, .5), rnd(.6, 1), rnd(-.1, .1), rnd(3, 5), .5, .9, .55, .55, .58, .35, -.02, .2);
  }
}
const _dbs = new THREE.Vector2();

/* ---------- áudio sintetizado ---------- */
const AUD = {
  ctx: null, on: false, vol: .8, music: .5,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = C.createGain(); this.master.gain.value = this.vol;
      const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; this.master.connect(comp); comp.connect(C.destination);
      // eco de cânion: dois atrasos com realimentação filtrada
      this.echo = C.createGain(); this.echo.gain.value = .5;
      const mk = (t, fb) => { const d = C.createDelay(2); d.delayTime.value = t; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; const g = C.createGain(); g.gain.value = fb; this.echo.connect(d); d.connect(f); f.connect(g); g.connect(d); f.connect(this.master); };
      mk(.33, .32); mk(.71, .25);
      const n = C.sampleRate * 2, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.noise = b;
      this.musicBus = C.createGain(); this.musicBus.gain.value = this.music * .5; this.musicBus.connect(this.master);
      this.ambBus = C.createGain(); this.ambBus.gain.value = .5; this.ambBus.connect(this.master);
      this.startWind(); this.on = true; this.lx = 0; this.lz = 0; this.lyaw = 0; this.rate = 1;
    } catch (e) { this.ctx = null; }
  },
  setListener(p, yaw) { this.lx = p.x; this.lz = p.z; this.lyaw = yaw; },
  // volume e pan conforme a posição do som em relação ao ouvinte
  spatial(p, ref = 12) {
    if (!p) return [1, 0];
    const dx = p.x - this.lx, dz = p.z - this.lz, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - this.lyaw;
    return [Math.min(1, ref / Math.max(ref, d)), clamp(-Math.sin(a), -1, 1) * Math.min(1, d / 6) * .8];
  },
  out(vol, pan, echo = 0) {
    const C = this.ctx, g = C.createGain(); g.gain.value = vol; let node = g;
    if (C.createStereoPanner) { const s = C.createStereoPanner(); s.pan.value = pan; g.connect(s); node = s; }
    node.connect(this.master); if (echo > 0) { const e = C.createGain(); e.gain.value = echo; node.connect(e); e.connect(this.echo); }
    return g;
  },
  noiseSrc(dur) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.loopStart = Math.random(); s.playbackRate.value = this.rate; return s; },
  shot(kind = 'revolver', p = null, mine = false) {
    if (!this.on) return; const C = this.ctx, t = C.currentTime, [v, pan] = this.spatial(p, 15), dist = 1 - v;
    const loud = kind === 'rifle' ? 1.1 : kind === 'shotgun' ? 1.25 : 1, dec = (kind === 'shotgun' ? .55 : kind === 'rifle' ? .42 : .32) / this.rate;
    const out = this.out(v * .9 * loud, pan, .55 + dist * .5);
    const n = this.noiseSrc(); const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(kind === 'shotgun' ? 3200 : 6500 - dist * 4500, t); f.frequency.exponentialRampToValueAtTime(400, t + dec);
    const g = C.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(.001, t + dec); n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + dec + .05);
    const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime((kind === 'shotgun' ? 95 : 140) * this.rate, t); o.frequency.exponentialRampToValueAtTime(38, t + .18);
    const og = C.createGain(); og.gain.setValueAtTime(mine ? 1.1 : .6, t); og.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(og); og.connect(out); o.start(t); o.stop(t + .3);
    if (mine) { // estalo seco perto do ouvido
      const c = this.noiseSrc(), hf = C.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 2500; const cg = C.createGain(); cg.gain.setValueAtTime(.7, t); cg.gain.exponentialRampToValueAtTime(.001, t + .05); c.connect(hf); hf.connect(cg); cg.connect(out); c.start(t); c.stop(t + .08);
    }
  },
  ricochet(p) {
    if (!this.on) return; const C = this.ctx, t = C.currentTime, [v, pan] = this.spatial(p, 10); if (v < .08) return;
    const o = C.createOscillator(); o.type = 'triangle'; const f0 = rnd(2200, 3400) * this.rate; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * .32, t + .45);
    const g = C.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.14 * v, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g); g.connect(this.out(1, pan, .3)); o.start(t); o.stop(t + .55);
  },
  thud(p, k = 1) { this.burst(p, 'lowpass', 500, .12, .5 * k, 8); },
  wood(p) { this.burst(p, 'bandpass', 900, .08, .45, 8); },
  dirt(p) { this.burst(p, 'lowpass', 1200, .09, .25, 8); },
  burst(p, type, freq, dur, vol, ref) {
    if (!this.on) return; const C = this.ctx, t = C.currentTime, [v, pan] = this.spatial(p, ref); if (v < .05) return;
    const n = this.noiseSrc(), f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq * this.rate; f.Q.value = 1.2;
    const g = C.createGain(); g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur / this.rate); n.connect(f); f.connect(g); g.connect(this.out(1, pan)); n.start(t); n.stop(t + dur / this.rate + .05);
  },
  step(p, wood, run) { this.burst(p, wood ? 'bandpass' : 'lowpass', wood ? 520 : 850, wood ? .07 : .09, (wood ? .22 : .13) * (run ? 1.4 : 1), 6); },
  hoof(p, k = 1) {
    if (!this.on) return; const C = this.ctx, t = C.currentTime, [v, pan] = this.spatial(p, 10); if (v < .05) return;
    const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110 * this.rate, t); o.frequency.exponentialRampToValueAtTime(55, t + .08);
    const g = C.createGain(); g.gain.setValueAtTime(.32 * v * k, t); g.gain.exponentialRampToValueAtTime(.001, t + .12); o.connect(g); g.connect(this.out(1, pan)); o.start(t); o.stop(t + .15);
    this.burst(p, 'bandpass', 1400, .04, .16 * k, 10);
  },
  click(k = 1, freq = 3000) { if (!this.on) return; this.burst(null, 'highpass', freq, .03, .35 * k, 1); },
  reloadRound() { this.click(.8, 2600); setTimeout(() => this.click(.5, 4000), 70); },
  cock() { this.click(1, 2200); setTimeout(() => this.click(.7, 3500), 90); },
  empty() { this.click(.6, 5000); },
  coin() { if (!this.on) return; const C = this.ctx, t = C.currentTime; for (const [f, d] of [[2093, 0], [2637, .07]]) { const o = C.createOscillator(); o.type = 'square'; o.frequency.value = f; const g = C.createGain(); g.gain.setValueAtTime(.05, t + d); g.gain.exponentialRampToValueAtTime(.001, t + d + .25); o.connect(g); g.connect(this.master); o.start(t + d); o.stop(t + d + .3); } },
  hurt() { this.burst(null, 'lowpass', 300, .25, .5, 1); },
  whiz(p) { // bala passando perto
    if (!this.on) return; const C = this.ctx, t = C.currentTime, [v, pan] = this.spatial(p, 4); const n = this.noiseSrc(), f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1800, t + .18); const g = C.createGain(); g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.4 * v, t + .04); g.gain.exponentialRampToValueAtTime(.001, t + .2);
    n.connect(f); f.connect(g); g.connect(this.out(1, pan)); n.start(t); n.stop(t + .25);
  },
  neigh(p) { // relincho
    if (!this.on) return; const C = this.ctx, t = C.currentTime, [v, pan] = this.spatial(p, 14), o = C.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(380, t); o.frequency.linearRampToValueAtTime(820, t + .15); o.frequency.linearRampToValueAtTime(600, t + .5); o.frequency.linearRampToValueAtTime(420, t + .9);
    const vib = C.createOscillator(); vib.frequency.value = 22; const vg = C.createGain(); vg.gain.value = 60; vib.connect(vg); vg.connect(o.frequency);
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 1.5; const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16 * v, t + .08); g.gain.linearRampToValueAtTime(0, t + .95);
    o.connect(f); f.connect(g); g.connect(this.out(1, pan, .2)); o.start(t); vib.start(t); o.stop(t + 1); vib.stop(t + 1);
  },
  whistle() { // assobio para chamar o cavalo
    if (!this.on) return; const C = this.ctx, t = C.currentTime, o = C.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(1600, t); o.frequency.linearRampToValueAtTime(2300, t + .12); o.frequency.setValueAtTime(1500, t + .2); o.frequency.linearRampToValueAtTime(2500, t + .4);
    const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.12, t + .03); g.gain.setValueAtTime(.12, t + .14); g.gain.linearRampToValueAtTime(0, t + .17); g.gain.linearRampToValueAtTime(.12, t + .22); g.gain.linearRampToValueAtTime(0, t + .45);
    o.connect(g); g.connect(this.master); g.connect(this.echo); o.start(t); o.stop(t + .5);
  },
  heart() { if (!this.on) return; const C = this.ctx, t = C.currentTime; for (const d of [0, .18]) { const o = C.createOscillator(); o.frequency.setValueAtTime(60, t + d); o.frequency.exponentialRampToValueAtTime(35, t + d + .12); const g = C.createGain(); g.gain.setValueAtTime(.4, t + d); g.gain.exponentialRampToValueAtTime(.001, t + d + .16); o.connect(g); g.connect(this.master); o.start(t + d); o.stop(t + d + .2); } },
  whoosh(on) { // entrada e saída do Sangue Frio
    if (!this.on) return; const C = this.ctx, t = C.currentTime, n = this.noiseSrc(), f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(on ? 2400 : 300, t); f.frequency.exponentialRampToValueAtTime(on ? 250 : 2400, t + .5);
    const g = C.createGain(); g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.35, t + .15); g.gain.exponentialRampToValueAtTime(.001, t + .6); n.connect(f); f.connect(g); g.connect(this.master); n.start(t); n.stop(t + .65);
  },
  startWind() {
    const C = this.ctx, n = C.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .6; this.windF = f;
    const g = C.createGain(); g.gain.value = .0; this.windG = g; n.connect(f); f.connect(g); g.connect(this.ambBus); n.start();
  },
  // ambiente: vento conforme a altura/velocidade, grilos à noite, coiote de vez em quando
  ambient(dt, night, speed, inside) {
    if (!this.on) return; const C = this.ctx, t = C.currentTime;
    const w = (inside ? .03 : .1 + Math.min(.25, speed * .02)) * (.8 + .4 * Math.sin(t * .23) * Math.sin(t * .071));
    this.windG.gain.setTargetAtTime(w, t, .5); this.windF.frequency.setTargetAtTime(300 + 400 * (.5 + .5 * Math.sin(t * .13)) + speed * 30, t, .8);
    this._cr = (this._cr || 0) - dt;
    if (night > .5 && !inside && this._cr < 0) {
      this._cr = rnd(.25, .9);
      const f = rnd(4200, 5200), o = C.createOscillator(); o.frequency.value = f; const g = C.createGain(); g.gain.value = 0;
      for (let i = 0; i < 3; i++) { g.gain.setValueAtTime(.012 * night, t + i * .055); g.gain.setValueAtTime(0, t + i * .055 + .03); }
      const s = C.createStereoPanner ? C.createStereoPanner() : null; if (s) { s.pan.value = rnd(-.9, .9); o.connect(g); g.connect(s); s.connect(this.ambBus); } else { o.connect(g); g.connect(this.ambBus); }
      o.start(t); o.stop(t + .2);
    }
    this._coy = (this._coy || 20) - dt;
    if (night > .7 && this._coy < 0) {
      this._coy = rnd(35, 80); const o = C.createOscillator(); o.type = 'sine'; const g = C.createGain(); const s0 = t + .05;
      o.frequency.setValueAtTime(500, s0); o.frequency.linearRampToValueAtTime(900, s0 + .4); o.frequency.linearRampToValueAtTime(850, s0 + 1.2); o.frequency.linearRampToValueAtTime(500, s0 + 1.8);
      const vib = C.createOscillator(); vib.frequency.value = 6; const vg = C.createGain(); vg.gain.value = 12; vib.connect(vg); vg.connect(o.frequency);
      g.gain.setValueAtTime(0, s0); g.gain.linearRampToValueAtTime(.025, s0 + .3); g.gain.linearRampToValueAtTime(0, s0 + 1.9); o.connect(g); g.connect(this.echo); g.connect(this.ambBus); o.start(s0); vib.start(s0); o.stop(s0 + 2); vib.stop(s0 + 2);
    }
  },
  /* violão (Karplus-Strong) tocando arpejos em lá menor; mais rápido em combate */
  pluck(freq, when, vol = .5) {
    const C = this.ctx; this._pl = this._pl || {}; const key = Math.round(freq);
    let b = this._pl[key];
    if (!b) {
      const sr = C.sampleRate, n = sr * 2.2 | 0, N = Math.max(2, Math.round(sr / freq)), buf = new Float32Array(N), out = new Float32Array(n);
      for (let i = 0; i < N; i++) buf[i] = Math.random() * 2 - 1;
      let k = 0; for (let i = 0; i < n; i++) { const a = buf[k], c = buf[(k + 1) % N]; out[i] = a; buf[k] = (a + c) * .5 * .996; k = (k + 1) % N; }
      b = C.createBuffer(1, n, sr); b.copyToChannel ? b.copyToChannel(out, 0) : b.getChannelData(0).set(out); this._pl[key] = b;
    }
    const s = C.createBufferSource(); s.buffer = b; const g = C.createGain(); g.gain.value = vol; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    s.connect(f); f.connect(g); g.connect(this.musicBus); s.start(when);
  },
  zabumba(t, vol = .35) { const C = this.ctx, o = C.createOscillator(), g = C.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + .14); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + .25); },
  triangulo(t, vol = .05) { const C = this.ctx, o = C.createOscillator(), g = C.createGain(); o.type = 'triangle'; o.frequency.value = 3200; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .09); o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + .1); },
  sanfona(freqs, t, dur, vol = .05) { // acordeão: serra suave com filtro
    const C = this.ctx, f = C.createBiquadFilter(), g = C.createGain(); f.type = 'lowpass'; f.frequency.value = 1700; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    for (const fr of freqs) for (const d of [-4, 4]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + .05); }
    f.connect(g); g.connect(this.musicBus);
  },
  rabeca(freq, t, dur, vol = .09) { // rabeca: serra com vibrato lento, para o Sangue nos Olhos
    const C = this.ctx, o = C.createOscillator(), l = C.createOscillator(), lg = C.createGain(), f = C.createBiquadFilter(), g = C.createGain(); o.type = 'sawtooth'; o.frequency.value = freq; l.frequency.value = 5.6; lg.gain.value = freq * .012;
    f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = .8; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .25); g.gain.linearRampToValueAtTime(vol * .7, t + dur * .7); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    l.connect(lg); lg.connect(o.frequency); o.connect(f); f.connect(g); g.connect(this.musicBus); o.start(t); l.start(t); o.stop(t + dur + .1); l.stop(t + dur + .1);
  },
  musicTick(dt, mode) { // mode: 0 calmo (baião), 1 cavalgando (xaxado), 2 combate
    if (!this.on || this.music <= 0) return; const C = this.ctx;
    this._mt = this._mt === undefined ? C.currentTime + .5 : this._mt;
    if (typeof PL !== 'undefined' && PL.sfOn) { // Sangue nos Olhos: rabeca grave e tensa
      if (!this._rb || this._rb < C.currentTime) { const sc = [164.8, 174.6, 196, 220, 246.9, 329.6, 261.6]; this.rabeca(sc[Math.random() * sc.length | 0], C.currentTime + .05, 1.4 + Math.random() * .6); this._rb = C.currentTime + 1.3; }
      this._mt = Math.max(this._mt, C.currentTime); return;
    }
    const tempo = mode === 2 ? .15 : mode === 1 ? .17 : .2;
    const G = [196, 246.9, 293.7], F = [174.6, 220, 261.6], Cc = [261.6, 329.6, 392], D = [146.8, 185, 220], Em = [164.8, 196, 246.9];
    const prog = mode === 2 ? [Em, F, Em, D] : [G, F, G, Cc];
    const mel = mode === 2 ? [329.6, 392, 440, 493.9, 587.3, 392] : [392, 440, 493.9, 587.3, 659.3, 587.3];
    while (this._mt < C.currentTime + .4) {
      const step = this._ms = ((this._ms || 0) + 1) % 64, ch = prog[(step / 16 | 0) % 4], i = step % 16;
      if (i === 0 || i === 6 || i === 8 || i === 14 && mode > 0) this.zabumba(this._mt, i === 0 ? .4 : .26);
      if (mode === 2 && i % 4 === 0) this.zabumba(this._mt, .2);
      if (i % 2 === 0) this.triangulo(this._mt, i % 4 === 0 ? .07 : .04);
      if (i === 0 || i === 3 || i === 6 || i === 10 || (mode > 0 && i === 13)) this.sanfona(ch, this._mt, tempo * 2.2, .042);
      if (i % 2 === 1 && Math.random() < (mode === 0 ? .35 : .55)) this.pluck(mel[Math.random() * mel.length | 0] * (Math.random() < .2 ? 2 : 1), this._mt, .22);
      this._mt += tempo;
    }
  },
  sting(win = true) { // vinheta de missão
    if (!this.on) return; const t = this.ctx.currentTime + .05, notes = win ? [220, 277.2, 329.6, 440, 554.4] : [220, 207.7, 196, 164.8];
    notes.forEach((f, i) => this.pluck(f, t + i * .12, .6));
  },
  setRate(r) { this.rate = r; if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.music * .5 * (r < 1 ? .5 : 1), this.ctx.currentTime, .2); },
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; },
  setMusic(v) { this.music = v; if (this.musicBus) this.musicBus.gain.value = v * .5; },
};
