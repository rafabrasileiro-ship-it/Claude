// Campo de batalha em 3D (WebGL / three.js). Mesma interface de view2d.js.
window.View3D = (function () {
  'use strict';
  const T = window.THREE, W0 = 0.8, H0 = 0.98, D0 = 0.17, FOV = 28;
  const ease = { out: (t) => 1 - Math.pow(1 - t, 3), inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), in: (t) => t * t, back: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2), lin: (t) => t };
  const X = (c) => c - 4.5, Z = (r) => r - 4.5, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rad = Math.PI / 180;
  const rand = (a, b) => a + Math.random() * (b - a);

  function supported() { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch (e) { return false; } }

  // ---------- texturas ----------
  function tex(c, repeat) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; return t; }
  function terrain() {
    const S = 1500, u = S / 10, c = Art.canvas(S, S), g = c.getContext('2d');
    g.fillStyle = '#6f8245'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { // manchas de terra e mato
      const x = rand(0, S), y = rand(0, S), r = rand(30, 190), q = g.createRadialGradient(x, y, 0, x, y, r), col = ['110,92,52', '86,112,50', '134,142,78', '70,92,44'][i % 4];
      q.addColorStop(0, 'rgba(' + col + ',.30)'); q.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let i = 0; i < 15000; i++) { g.strokeStyle = ['rgba(40,60,20,.22)', 'rgba(190,200,110,.20)', 'rgba(90,70,35,.18)'][i % 3]; g.lineWidth = rand(1, 2.4); const x = rand(0, S), y = rand(0, S); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-3, 3), y - rand(3, 10)); g.stroke(); }
    for (let r = 0; r < 10; r++) for (let k = 0; k < 10; k++) { g.fillStyle = (r + k) % 2 ? 'rgba(20,30,5,.17)' : 'rgba(255,250,190,.07)'; g.fillRect(k * u, r * u, u, u); }
    for (const cx of [2, 6]) { // margem de areia
      const x = cx * u, y = 4 * u; g.save(); g.shadowColor = '#b99b62'; g.shadowBlur = 34; g.fillStyle = '#c2a56c'; g.beginPath(); g.roundRect(x - 9, y - 9, 2 * u + 18, 2 * u + 18, 46); g.fill(); g.fill(); g.restore();
    }
    g.strokeStyle = 'rgba(25,30,10,.42)'; g.lineWidth = 3;
    for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(i * u, 0); g.lineTo(i * u, S); g.moveTo(0, i * u); g.lineTo(S, i * u); g.stroke(); }
    return tex(c);
  }
  function wood(base, dark, S) {
    const c = Art.canvas(S, S), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) { const y = rand(0, S), a = rand(2, 9); g.strokeStyle = 'rgba(' + dark + ',' + rand(0.04, 0.2) + ')'; g.lineWidth = rand(0.6, 3); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + a, S * 0.7, y - a, S, y); g.stroke(); }
    return c;
  }
  function badge(draw, S) { const c = Art.canvas(S || 96, S || 96), g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); draw(g); return tex(c); }

  // ---------- geometrias ----------
  function plaque(w, h) { const s = new T.Shape(), a = w / 2, r = w * 0.36, b = 0.06; s.moveTo(-a + b, 0); s.lineTo(a - b, 0); s.quadraticCurveTo(a, 0, a, b); s.lineTo(a, h - r); s.quadraticCurveTo(a, h, a - r, h); s.lineTo(-a + r, h); s.quadraticCurveTo(-a, h, -a, h - r); s.lineTo(-a, b); s.quadraticCurveTo(-a, 0, -a + b, 0); return s; }
  function uvBox(geo, x0, y0, w, h) { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / w, (p.getY(i) - y0) / h); return geo; }

  return { supported, create };

  function create(host, cb) {
    const ren = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    let quality = 2;
    ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
    ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.18;
    const el = ren.domElement; el.className = 'view'; host.appendChild(el);
    const scene = new T.Scene(); scene.background = new T.Color('#100d0b'); scene.fog = new T.Fog('#100d0b', 34, 62);
    const cam = new T.PerspectiveCamera(FOV, 1, 1, 120);

    // ambiente simples para dar brilho aos metais
    { const env = new T.Scene(); const add = (c, i, x, y, z, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
      env.add(new T.Mesh(new T.SphereGeometry(20, 16, 12), new T.MeshBasicMaterial({ color: '#3a3f4a', side: T.BackSide }))); add('#ffe2b0', 7, -6, 9, 5, 8, 5); add('#a9c8ff', 3, 9, 6, -4, 6, 6); add('#fff', 2.2, 0, 4, 12, 12, 3);
      const pm = new T.PMREMGenerator(ren); scene.environment = pm.fromScene(env, 0.04).texture; scene.environmentIntensity = 0.95; pm.dispose(); }
    scene.add(new T.HemisphereLight('#dfe9ff', '#4a3b22', 0.75));
    const sun = new T.DirectionalLight('#ffe7c2', 2.9); sun.position.set(-6.5, 13, 5.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -7.4, right: 7.4, top: 7.4, bottom: -7.4, near: 2, far: 30 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 4; scene.add(sun);
    const boom = new T.PointLight('#ff9a3c', 0, 9, 1.6); boom.position.set(0, 1.4, 0); scene.add(boom);

    // ---------- tabuleiro ----------
    { const top = new T.Shape(); top.moveTo(-5, -5); top.lineTo(5, -5); top.lineTo(5, 5); top.lineTo(-5, 5); top.closePath();
      const lakeShape = (Ctor, x) => { const s = new Ctor(), a = x - 0.97, b = x + 0.97, r = 0.3, y0 = -0.97, y1 = 0.97; s.moveTo(a + r, y0); s.lineTo(b - r, y0); s.quadraticCurveTo(b, y0, b, y0 + r); s.lineTo(b, y1 - r); s.quadraticCurveTo(b, y1, b - r, y1); s.lineTo(a + r, y1); s.quadraticCurveTo(a, y1, a, y1 - r); s.lineTo(a, y0 + r); s.quadraticCurveTo(a, y0, a + r, y0); return s; };
      top.holes.push(lakeShape(T.Path, -2), lakeShape(T.Path, 2));
      const ground = new T.Mesh(uvBox(new T.ShapeGeometry(top, 8), -5, -5, 10, 10), new T.MeshStandardMaterial({ map: terrain(), roughness: 0.95 }));
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
      const sand = new T.MeshStandardMaterial({ color: '#a48552', roughness: 1, side: T.DoubleSide });
      for (const x of [-2, 2]) { const wall = new T.Mesh(new T.ExtrudeGeometry(lakeShape(T.Shape, x), { depth: 0.16, bevelEnabled: false, curveSegments: 6 }), [new T.MeshStandardMaterial({ color: '#1d4a55' }), sand]); wall.material[0].visible = false; wall.rotation.x = -Math.PI / 2; wall.position.y = -0.16; scene.add(wall); }
      const wt = wood('#6b3f20', '30,12,4', 512), fm = new T.MeshStandardMaterial({ map: tex(wt, true), roughness: 0.5 }), brass = new T.MeshStandardMaterial({ color: '#d9a94a', metalness: 0.9, roughness: 0.32 });
      const bar = (w, d, x, z) => { const m = new T.Mesh(new T.BoxGeometry(w, 0.5, d), fm); m.position.set(x, -0.17, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
      bar(11, 0.45, 0, -5.24); bar(11, 0.45, 0, 5.24); bar(0.45, 10.02, -5.24, 0); bar(0.45, 10.02, 5.24, 0);
      for (const [w, d, x, z] of [[10.1, 0.05, 0, -5.03], [10.1, 0.05, 0, 5.03], [0.05, 10.1, -5.03, 0], [0.05, 10.1, 5.03, 0]]) { const m = new T.Mesh(new T.BoxGeometry(w, 0.06, d), brass); m.position.set(x, 0.065, z); scene.add(m); }
      for (const x of [-5.25, 5.25]) for (const z of [-5.25, 5.25]) { const m = new T.Mesh(new T.CylinderGeometry(0.17, 0.2, 0.1, 20), brass); m.position.set(x, 0.12, z); scene.add(m); }
      const tt = tex(wood('#33211a', '8,3,1', 1024), true); tt.repeat.set(5, 5); const table = new T.Mesh(new T.PlaneGeometry(90, 90), new T.MeshStandardMaterial({ map: tt, roughness: 0.62 })); table.rotation.x = -Math.PI / 2; table.position.y = -0.42; table.receiveShadow = true; scene.add(table);
      const rock = new T.IcosahedronGeometry(0.16, 0), rm = new T.MeshStandardMaterial({ color: '#8d8a80', roughness: 1, flatShading: true });
      for (const x of [-2, 2]) for (const [a, b, s] of [[-0.82, -0.74, 1], [-0.62, -0.86, 0.6], [0.8, 0.7, 0.9], [0.86, 0.46, 0.55], [0.1, 0.1, 0.8]]) { const m = new T.Mesh(rock, rm); m.position.set(x + a, -0.05, b); m.scale.set(s, s * 0.8, s); m.rotation.set(a * 5, b * 7, 0); m.castShadow = m.receiveShadow = true; scene.add(m); }
    }
    const waterMat = new T.ShaderMaterial({ uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `precision highp float;varying vec2 p;uniform float t;
        float w(vec2 q){float v=0.;for(int i=0;i<4;i++){float f=float(i);q+=vec2(sin(q.y*1.7+t*.7+f*1.9),cos(q.x*1.6-t*.6+f*2.3))*.55;v+=1./(1.+22.*abs(sin(q.x*1.5+q.y*1.2+f)));}return v*.25;}
        void main(){vec2 d=abs(p)-.97;float e=smoothstep(-.55,0.,max(d.x,d.y));float c=w(p*2.6);float s=w(p*5.+4.);
        vec3 deep=vec3(.02,.16,.27),sh=vec3(.10,.47,.52);vec3 col=mix(deep,sh,e*.75+c*.4);col+=vec3(.75,.95,1.)*pow(c+s*.35,2.6)*1.1;
        float foam=smoothstep(-.12-.03*sin(t*1.4+p.x*9.+p.y*7.),0.,max(d.x,d.y));col=mix(col,vec3(.82,.93,.92),foam*.55);gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
        }` });
    for (const x of [-2, 2]) { const m = new T.Mesh(new T.PlaneGeometry(1.98, 1.98), waterMat); m.rotation.x = -Math.PI / 2; m.position.set(x, -0.075, 0); scene.add(m); }

    // ---------- peças ----------
    const bodyGeo = new T.ExtrudeGeometry(plaque(W0 - 0.05, H0 - 0.05), { depth: D0 - 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 8 }); bodyGeo.translate(0, 0.025, -(D0 - 0.05) / 2);
    const fw = W0 - 0.09, fh = H0 - 0.09, faceGeo = uvBox(new T.ShapeGeometry(plaque(fw, fh), 8), -fw / 2, 0, fw, fh); faceGeo.translate(0, 0.045, 0);
    const baseGeo = new T.BoxGeometry(0.86, 0.1, 0.44), trimGeo = new T.BoxGeometry(0.88, 0.025, 0.46);
    const mats = [0, 1].map((t) => ({ body: new T.MeshStandardMaterial({ color: Art.TEAMS[t].edge, metalness: 0.75, roughness: 0.34 }), base: new T.MeshStandardMaterial({ color: Art.TEAMS[t].lo, roughness: 0.45, metalness: 0.2 }), trim: new T.MeshStandardMaterial({ color: '#d9a94a', metalness: 0.9, roughness: 0.3 }) }));
    const faces = new Map();
    function face(rank, team) { const k = rank + '/' + team; if (!faces.has(k)) { const c = Art.canvas(232, 288); Art.drawFace(c.getContext('2d'), rank, team, 232, 288); faces.set(k, new T.MeshStandardMaterial({ map: tex(c), roughness: 0.42, metalness: 0.05, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 })); } return faces.get(k); }
    const badgeMats = new Map();
    function badgeMat(k) {
      if (!badgeMats.has(k)) badgeMats.set(k, new T.SpriteMaterial({ depthTest: false, map: badge((g) => {
        if (k === 'eye') { g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fillStyle = 'rgba(10,12,18,.88)'; g.fill(); g.beginPath(); g.ellipse(0, 0, 28, 17, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fillStyle = '#d8453a'; g.fill(); } else if (k === 'moved') { g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fillStyle = '#f2c14e'; g.fill(); g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); } else {
          g.beginPath(); g.arc(0, 0, 43, 0, 7); g.fillStyle = '#fff8e6'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#1c1a17'; g.stroke(); const r = +k.slice(1);
          if (r === 0 || r === 11 || r === 1) { const im = new Image(); im.onload = () => { g.drawImage(im, -36, -36, 72, 72); badgeMats.get(k).map.needsUpdate = true; dirty = true; }; im.src = Art.emblemUrl(r); } else { g.fillStyle = '#1c1a17'; g.font = '700 62px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k.slice(1), 0, 4); } }
      }) })); return badgeMats.get(k);
    }
    const pieces = new Map(); let lean = 0.3;
    function make(d) {
      const g = new T.Group(), tilt = new T.Group(), spin = new T.Group(), m = mats[d.team];
      const body = new T.Mesh(bodyGeo, m.body); body.castShadow = true; const a = new T.Mesh(faceGeo, face(d.rank == null ? null : d.rank, d.team)), b = new T.Mesh(faceGeo, face(null, d.team));
      a.position.z = D0 / 2 + 0.004; b.position.z = -D0 / 2 - 0.004; b.rotation.y = Math.PI;
      const base = new T.Mesh(baseGeo, m.base), trim = new T.Mesh(trimGeo, m.trim); base.position.y = 0.05; trim.position.y = 0.105; base.castShadow = true;
      spin.add(body, a, b); tilt.add(spin); tilt.position.y = 0.09; tilt.rotation.x = -lean; g.add(tilt, base, trim);
      const p = { g, tilt, spin, a, body, d, lift: 0, liftTo: 0, badges: {} }; body.userData.p = p; scene.add(g); return p;
    }
    const wantSpin = (d) => (d.rank != null && !d.hide ? 0 : Math.PI);
    function setBadge(p, slot, key, x, y, s) {
      const cur = p.badges[slot]; if ((cur ? cur.key : null) === (key || null)) return; if (cur) { p.g.remove(cur.s); delete p.badges[slot]; }
      if (key) { const sp = new T.Sprite(badgeMat(key)); sp.position.set(x, y, 0.2); sp.scale.setScalar(s); sp.renderOrder = 5; p.g.add(sp); p.badges[slot] = { key, s: sp }; }
    }
    function decorate(p) { const d = p.d; setBadge(p, 'mark', d.mark != null ? 'r' + d.mark : null, 0.27, 1.0, 0.44); setBadge(p, 'eye', d.eye ? 'eye' : null, 0.31, 0.98, 0.3); setBadge(p, 'moved', d.dot ? 'moved' : null, -0.31, 0.2, 0.17); }

    // ---------- animação ----------
    let dirty = true, tweens = [], shake = 0;
    function tween(dur, fn, e) { return new Promise((ok) => { tweens.push({ t: 0, dur: Math.max(1, dur), fn, e: e || ease.inOut, ok }); }); }
    const wait = (ms) => tween(ms, () => {});
    function moveTo(p, r, c, dur, hop) { const x0 = p.g.position.x, z0 = p.g.position.z, x1 = X(c), z1 = Z(r); return tween(dur, (t) => { p.g.position.set(x0 + (x1 - x0) * t, Math.sin(t * Math.PI) * hop, z0 + (z1 - z0) * t); }); }
    const turn = (p, to, dur) => { const a = p.spin.rotation.y; return Math.abs(a - to) < 0.01 ? Promise.resolve() : tween(dur, (t) => { p.spin.rotation.y = a + (to - a) * t; p.lift = Math.sin(t * Math.PI) * 0.25; }); };
    function remove(p, how) {
      const g = p.g; pieces.delete(p.d.key); const y0 = g.position.y; if (how === 'now') { scene.remove(g); return Promise.resolve(); }
      const dx = p.push ? p.push[0] : 0, dz = p.push ? p.push[1] : 0, x = g.position.x, z = g.position.z, up = how === 'boom' ? 2.6 : 0.5;
      return tween(how === 'boom' ? 720 : 520, (t) => { g.position.set(x + dx * t, y0 + Math.sin(t * Math.PI * 0.9) * up * (1 - t * 0.3), z + dz * t); g.rotation.x = dz * t * 2.6 - t; g.rotation.z = -dx * t * 3 + t * 0.7; const s = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45; g.scale.setScalar(Math.max(0.001, s)); }, ease.lin).then(() => scene.remove(g));
    }

    // ---------- partículas ----------
    function particles(max, blending) {
      const geo = new T.BufferGeometry(), pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max), P = [];
      for (const [n, a, s] of [['position', pos, 3], ['pc', col, 4], ['ps', size, 1]]) { const b = new T.BufferAttribute(a, s); b.setUsage(T.DynamicDrawUsage); geo.setAttribute(n, b); }
      const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { k: { value: 1 } }, vertexShader: 'attribute vec4 pc;attribute float ps;varying vec4 c;uniform float k;void main(){c=pc;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=ps*k/-m.z;}', fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,d);gl_FragColor=vec4(c.rgb,c.a*a);}' });
      const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 6; scene.add(pts); geo.setDrawRange(0, 0); pts.visible = false;
      return { mat, list: P, add(o) { if (P.length < max) P.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 1, life: 1, age: 0, s0: 0.1, s1: 0, a: 1, c: [1, 1, 1] }, o)); },
        step(dt) { for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.age += dt; if (q.age >= q.life) { P[i] = P[P.length - 1]; P.pop(); continue; } q.vy -= q.g * dt; const f = Math.pow(q.drag, dt * 60); q.vx *= f; q.vy *= f; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.03 && q.g > 0) { q.y = 0.03; q.vy *= -0.35; } }
          P.forEach((q, i) => { const t = q.age / q.life; pos.set([q.x, q.y, q.z], i * 3); col.set([q.c[0], q.c[1], q.c[2], q.a * (1 - t * t)], i * 4); size[i] = q.s0 + (q.s1 - q.s0) * t; }); geo.setDrawRange(0, P.length); pts.visible = P.length > 0; for (const n of ['position', 'pc', 'ps']) geo.attributes[n].needsUpdate = true; } };
    }
    const glow = particles(700, T.AdditiveBlending), puff = particles(300, T.NormalBlending);
    const sparks = (x, y, z, n, sp, c) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(0.3, 1) * sp; glow.add({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(0.2, 1.1) * sp, g: 9, life: rand(0.3, 0.8), s0: rand(0.08, 0.17), c: c || [1, rand(0.55, 0.9), 0.3] }); } };
    const dust = (x, z, n, c, sp) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.28); puff.add({ x: x + Math.cos(a) * 0.25, y: 0.1, z: z + Math.sin(a) * 0.2, vx: Math.cos(a) * rand(0.2, sp || 0.9), vz: Math.sin(a) * rand(0.2, sp || 0.9), vy: rand(0.1, 0.7), drag: 0.93, life: rand(0.4, 0.9), s0: 0.25, s1: 0.75, a: 0.38, c: c || [0.62, 0.55, 0.38] }); } };
    function explode(x, z) {
      sparks(x, 0.4, z, 110, 5.5); dust(x, z, 26, [0.16, 0.14, 0.13], 2.4); shake = 1;
      for (let i = 0; i < 26; i++) glow.add({ x: x + rand(-0.2, 0.2), y: 0.4, z: z + rand(-0.2, 0.2), vx: rand(-1.4, 1.4), vy: rand(0.6, 2.8), vz: rand(-1.4, 1.4), drag: 0.92, life: rand(0.3, 0.6), s0: 1.1, s1: 0.2, a: 0.8, c: [1, rand(0.3, 0.6), 0.08] });
      for (let i = 0; i < 22; i++) puff.add({ x: x + rand(-0.3, 0.3), y: 0.5, z: z + rand(-0.3, 0.3), vx: rand(-0.7, 0.7), vy: rand(0.6, 1.9), vz: rand(-0.7, 0.7), drag: 0.95, life: rand(0.8, 1.7), s0: 0.5, s1: 1.7, a: 0.55, c: [0.13, 0.12, 0.12] });
      boom.position.set(x, 1.2, z); tween(520, (t) => { boom.intensity = 60 * (1 - t); }, ease.lin);
    }

    // ---------- marcações no chão ----------
    const flat = (geo, m) => { const q = new T.Mesh(geo, m); q.rotation.x = -Math.PI / 2; return q; };
    const decal = (draw, blending) => new T.MeshBasicMaterial({ map: badge(draw, 128), transparent: true, depthWrite: false, blending: blending || T.NormalBlending, toneMapped: false });
    const sq = (g, s, r) => { g.beginPath(); g.roundRect(-s, -s, 2 * s, 2 * s, r); };
    const M = { move: decal((g) => { const q = g.createRadialGradient(0, 0, 4, 0, 0, 34); q.addColorStop(0, 'rgba(255,255,235,1)'); q.addColorStop(0.55, 'rgba(255,240,170,.9)'); q.addColorStop(1, 'rgba(255,220,110,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 34, 0, 7); g.fill(); }),
      atk: decal((g) => { g.strokeStyle = '#ff3b2e'; g.lineWidth = 11; sq(g, 52, 16); g.fillStyle = 'rgba(255,50,30,.38)'; g.fill(); g.stroke(); }), sel: decal((g) => { g.shadowColor = '#ffd84a'; g.shadowBlur = 14; g.strokeStyle = '#ffe27a'; g.lineWidth = 8; sq(g, 47, 14); g.stroke(); g.stroke(); }),
      from: decal((g) => { g.fillStyle = 'rgba(255,214,90,.30)'; sq(g, 58, 10); g.fill(); g.strokeStyle = 'rgba(255,224,130,.75)'; g.lineWidth = 5; g.setLineDash([16, 11]); g.stroke(); }), to: decal((g) => { g.fillStyle = 'rgba(255,214,90,.42)'; sq(g, 60, 10); g.fill(); }), hint: decal((g) => { g.strokeStyle = '#6ff0a2'; g.lineWidth = 10; sq(g, 52, 16); g.fillStyle = 'rgba(80,240,150,.35)'; g.fill(); g.stroke(); }) };
    const cellGeo = new T.PlaneGeometry(1, 1), hintG = new T.Group(); scene.add(hintG); let pulse = [];
    const zone = flat(new T.PlaneGeometry(10, 4), new T.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.12, depthWrite: false })); zone.position.set(0, 0.012, 3); zone.visible = false; scene.add(zone);
    function setHints(h) {
      hintG.clear(); pulse = []; const put = (r, c, m, y, p) => { const q = flat(cellGeo, m); q.position.set(X(c), y, Z(r)); q.renderOrder = 1; hintG.add(q); if (p) pulse.push(q); };
      if (h.last) { put(h.last[0][0], h.last[0][1], M.from, 0.014); put(h.last[1][0], h.last[1][1], M.to, 0.014); }
      for (const [r, c, a] of h.targets || []) put(r, c, a ? M.atk : M.move, 0.02, true);
      for (const x of h.hint || []) put(x[0], x[1], M.hint, 0.022, true);
      if (h.sel) put(h.sel[0], h.sel[1], M.sel, 0.024);
      zone.visible = !!h.zone; for (const p of pieces.values()) p.liftTo = h.sel && p.d.r === h.sel[0] && p.d.c === h.sel[1] ? 0.22 : 0; dirty = true;
    }

    // ---------- estado ----------
    /** list: [{key,r,c,team,rank|null,hide,mark,eye,dot}] */
    function setPieces(list, opt) {
      opt = opt || {}; const seen = new Set(), jobs = []; let fresh = 0;
      for (const d of list) {
        seen.add(d.key); let p = pieces.get(d.key);
        if (!p) { p = make(d); pieces.set(d.key, p); p.g.position.set(X(d.c), 0, Z(d.r)); p.spin.rotation.y = wantSpin(d); if (!opt.instant) { const q = p, delay = opt.stagger ? (d.r < 5 ? d.r : 9 - d.r) * 55 + d.c * 22 : fresh++ * 6; q.g.position.y = 3; q.g.visible = false; jobs.push(wait(delay).then(() => { q.g.visible = true; return tween(300, (t) => { q.g.position.y = 2.2 * (1 - t); }, ease.in); }).then(() => { if (opt.stagger && d.c % 3 === 0) dust(X(d.c), Z(d.r), 2); })); } decorate(p); continue; }
        const old = p.d; p.d = d; p.a.material = face(d.rank == null ? null : d.rank, d.team);
        if (old.r !== d.r || old.c !== d.c || Math.abs(p.g.position.x - X(d.c)) + Math.abs(p.g.position.z - Z(d.r)) > 0.01) {
          if (opt.instant) p.g.position.set(X(d.c), 0, Z(d.r)); else { const n = Math.abs(old.r - d.r) + Math.abs(old.c - d.c); if (n > 2) for (let i = 0; i < n; i++) wait(40 + i * 45).then(() => dust(X(old.c + ((d.c - old.c) * i) / n), Z(old.r + ((d.r - old.r) * i) / n), 4)); jobs.push(moveTo(p, d.r, d.c, opt.dur || 250 + n * 55, n > 2 ? 0.1 : 0.42).then(() => dust(X(d.c), Z(d.r), 5, null, 0.6))); }
        }
        const s = wantSpin(d); if (opt.instant) p.spin.rotation.y = s; else jobs.push(turn(p, s, 380)); decorate(p);
      }
      for (const [k, p] of [...pieces]) if (!seen.has(k)) jobs.push(remove(p, opt.instant ? 'now' : 'fall'));
      dirty = true; return Promise.all(jobs);
    }
    /** encena o combate; onReveal é chamado quando as duas peças se mostram */
    async function battle(b, on) {
      const A = pieces.get(b.attKey), D = pieces.get(b.defKey); if (!A || !D) return;
      const [fr, fc] = b.from, [tr, tc] = b.to, ux = Math.sign(tc - fc), uz = Math.sign(tr - fr), n = Math.abs(tr - fr) + Math.abs(tc - fc), mx = X(tc), mz = Z(tr);
      A.a.material = face(b.att, A.d.team); D.a.material = face(b.def, D.d.team); setBadge(A, 'mark', null); setBadge(D, 'mark', null);
      const sx = mx - ux * 0.62, sz = mz - uz * 0.62;
      const slide = (px, x1, z1, dur, hop, e) => { const a = px.g.position.x, c = px.g.position.z; return tween(dur, (t) => { px.g.position.set(a + (x1 - a) * t, Math.sin(t * Math.PI) * hop, c + (z1 - c) * t); }, e); };
      await Promise.all([slide(A, sx, sz, 260 + n * 45, 0.4), slide(D, mx + ux * 0.22, mz + uz * 0.22, 300, 0)]);
      if (on && on.reveal) on.reveal(); await Promise.all([turn(A, 0, 420), turn(D, 0, 420)]); await wait(520);
      const hit = on && on.hit;
      if (b.def === 11 && b.result === 'def') { await slide(A, mx - ux * 0.3, mz - uz * 0.3, 160, 0.1, ease.in); if (hit) hit(); explode(mx - ux * 0.15, mz - uz * 0.15); A.push = [-ux * 2.4 + rand(-0.4, 0.4), -uz * 2.4]; await Promise.all([remove(A, 'boom'), slide(D, mx, mz, 420, 0)]); await wait(200); } else {
        const bx = A.g.position.x, bz = A.g.position.z; await tween(130, (t) => { A.g.position.set(bx - ux * 0.22 * t, 0, bz - uz * 0.22 * t); }); await slide(A, mx - ux * 0.36, mz - uz * 0.36, 110, 0.06, ease.in);
        if (hit) hit(); const cx = mx - ux * 0.2, cz = mz - uz * 0.2;
        if (b.def === 11) sparks(cx, 0.6, cz, 26, 2.2, [0.6, 0.9, 1]); else { sparks(cx, 0.6, cz, 46, 3.4); shake = 0.45; } dust(cx, cz, 8);
        const jobs = []; A.push = [-ux * 1.5 + rand(-0.3, 0.3), -uz * 1.5]; D.push = [ux * 1.5 + rand(-0.3, 0.3), uz * 1.5];
        if (b.result !== 'def') jobs.push(remove(D, 'fall')); if (b.result !== 'att') jobs.push(remove(A, 'fall'));
        if (b.result === 'att') { A.d = Object.assign({}, A.d, { r: tr, c: tc }); jobs.push(wait(200).then(() => slide(A, mx, mz, 300, 0.25))); } if (b.result === 'def') jobs.push(slide(D, mx, mz, 320, 0)); await Promise.all(jobs);
      }
    }
    function celebrate(team) {
      const c = team === 0 ? [[1, 0.35, 0.25], [1, 0.75, 0.3]] : team === 1 ? [[0.35, 0.6, 1], [0.7, 0.9, 1]] : [[1, 1, 1], [1, 0.8, 0.4]];
      for (let k = 0; k < 9; k++) wait(k * 330).then(() => { const x = rand(-4, 4), z = rand(-3.5, 2), y = rand(1.8, 3.4); for (let i = 0; i < 60; i++) { const a = rand(0, 6.28), e = rand(-1.57, 1.57), v = rand(2.2, 3.4); glow.add({ x, y, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v, g: 2.4, drag: 0.965, life: rand(0.7, 1.4), s0: 0.2, s1: 0.04, c: c[i % 2] }); } if (cb.onFirework) cb.onFirework(); });
    }

    // ---------- câmera ----------
    let W = 1, H = 1, rect = { x: 0, y: 0, w: 1, h: 1 }, fit = null, zoom = 1, px = 0, py = 0, orbit = false, orbT = 0;
    const tanF = Math.tan((FOV / 2) * rad);
    const CORNERS = [[-5.1, 0, -5.05], [5.1, 0, -5.05], [-5.1, 0, 5.2], [5.1, 0, 5.2]];
    const leanAt = (e) => clamp((e - 24) * 0.62, 12, 34) * rad;
    function solve(e, asp) { // enquadra o tabuleiro e as peças da última fila exatamente na área livre
      const s = Math.sin(e * rad), c = Math.cos(e * rad), ph = 0.09 + H0 * Math.cos(leanAt(e)), pz = -4.5 - H0 * Math.sin(leanAt(e));
      const pts = CORNERS.concat([[-4.9, ph, pz], [4.9, ph, pz]]); let D = 25, tz = 0, b;
      for (let i = 0; i < 40; i++) {
        b = { x: 0, y0: 9, y1: -9 };
        for (const [x, y, z] of pts) { const dy = y - D * s, dz = z - tz - D * c, dep = -(dy * s + dz * c), ny = (dy * c - dz * s) / (dep * tanF), nx = Math.abs(x) / (dep * tanF * asp); b.x = Math.max(b.x, nx); b.y0 = Math.min(b.y0, ny); b.y1 = Math.max(b.y1, ny); }
        tz -= ((b.y0 + b.y1) / 2) * D * tanF / s * 0.8; D *= 1 + (Math.max(b.x, (b.y1 - b.y0) / 2) - 1) * 0.8;
      }
      return { e, D, tz, h: (b.y1 - b.y0) / 2, area: (s / (D * D)) };
    }
    function layout(r) {
      W = host.clientWidth; H = host.clientHeight; if (!W || !H) return; if (r) rect = r;
      ren.setSize(W, H, false); el.style.width = W + 'px'; el.style.height = H + 'px';
      const asp = rect.w / rect.h; fit = null; for (let e = 40; e <= 72; e += 1) { const s = solve(e, asp); if (!fit || s.area > fit.area) fit = s; }
      fit.fill = clamp(1 / fit.h, 1, 2.2); lean = leanAt(fit.e); for (const p of pieces.values()) p.tilt.rotation.x = -lean;
      setZoom(zoom); const k = ren.getPixelRatio() * rect.h / (2 * tanF); glow.k = puff.k = k; dirty = true;
    }
    function limits() { return { x: rect.w * (zoom - 1), y: rect.h * (zoom - 1), pad: Math.max(0, (rect.h * zoom * (1 - (fit ? fit.h : 1))) / 2) }; }
    function yRange() { const l = limits(), full = rect.h * zoom; const top = l.pad, bot = full - l.pad - rect.h; return bot > top ? [top, bot] : [(full - rect.h) / 2, (full - rect.h) / 2]; }
    function setZoom(z, ax, ay) { // (ax, ay): ponto da tela que fica parado
      z = clamp(z, 1, 3.2); ax = ax == null ? rect.w / 2 : ax - rect.x; ay = ay == null ? rect.h : ay - rect.y; const f = z / zoom; px = (px + ax) * f - ax; py = (py + ay) * f - ay; zoom = z; pan(0, 0);
    }
    function pan(dx, dy) { const l = limits(), [a, b] = yRange(); px = clamp(px + dx, 0, l.x); py = clamp(py + dy, a, b); dirty = true; if (cb.onView) cb.onView(info()); }
    function info() { const [a, b] = yRange(), span = b - a; return { zoom, scroll: span > 2 ? (py - a) / span : null, size: span > 2 ? rect.h / (rect.h + span) : 1, fill: fit ? fit.fill : 1 }; }
    function scrollTo(f) { const [a, b] = yRange(); py = a + (b - a) * clamp(f, 0, 1); pan(0, 0); }
    /** com zoom, leva a câmera até a casa se ela estiver fora da tela */
    function focus(r, c) {
      if (zoom < 1.05 || orbit) return Promise.resolve(); const [x, y] = api.cellXY(r, c), m = Math.min(rect.w, rect.h) * 0.2, d = (v, a, b) => (v < a ? v - a : v > b ? v - b : 0);
      const dx = d(x, rect.x + m, rect.x + rect.w - m), dy = d(y, rect.y + m, rect.y + rect.h - m); if (!dx && !dy) return Promise.resolve(); let t0 = 0; return tween(260, (t) => { pan(dx * (t - t0), dy * (t - t0)); t0 = t; });
    }
    function place(now) {
      if (!fit) return; let e = fit.e, D = fit.D, tz = fit.tz, yaw = 0;
      if (orbit) { orbT += now; yaw = Math.sin(orbT * 0.11) * 0.55; e = 30 + Math.sin(orbT * 0.07) * 5; D = 21; tz = 0; }
      const s = Math.sin(e * rad), c = Math.cos(e * rad); cam.position.set(Math.sin(yaw) * D * c, D * s, tz + Math.cos(yaw) * D * c); cam.lookAt(0, 0, tz);
      const z = orbit ? 1 : zoom, sx = shake > 0 ? rand(-1, 1) * shake * 9 : 0, sy = shake > 0 ? rand(-1, 1) * shake * 9 : 0, R = orbit ? { x: 0, y: 0, w: W, h: H } : rect;
      cam.aspect = R.w / R.h; cam.setViewOffset(R.w * z, R.h * z, (orbit ? 0 : px) - R.x + sx, (orbit ? 0 : py) - R.y + sy, W, H);
      glow.mat.uniforms.k.value = puff.mat.uniforms.k.value = (glow.k || 600) * z;
    }

    // ---------- toque ----------
    const ray = new T.Raycaster(), v2 = new T.Vector2();
    function aim(x, y) { const b = el.getBoundingClientRect(); v2.set(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2); place(0); cam.updateMatrixWorld(); ray.setFromCamera(v2, cam); const o = ray.ray.origin, d = ray.ray.direction, t = -o.y / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t }; }
    function pick(x, y) {
      const g = aim(x, y), c = Math.floor(g.x + 5), r = Math.floor(g.z + 5), cell = r >= 0 && r < 10 && c >= 0 && c < 10 ? [r, c] : null;
      const h = ray.intersectObjects([...pieces.values()].map((p) => p.body), false)[0], p = h && h.object.userData.p; return { piece: p ? [p.d.r, p.d.c] : null, cell, p };
    }
    const ptr = new Map(); let act = null, longT = 0;
    el.addEventListener('pointerdown', (e) => {
      if (orbit) return; try { el.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro sintético */ } ptr.set(e.pointerId, [e.clientX, e.clientY]); clearTimeout(longT);
      if (ptr.size === 2) { drop(); const [a, b] = [...ptr.values()]; act = { t: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 }; return; }
      const k = pick(e.clientX, e.clientY); act = { t: 'tap', x: e.clientX, y: e.clientY, k, lx: e.clientX, ly: e.clientY, at0: e.timeStamp };
      longT = setTimeout(() => { if (act && act.t === 'tap' && cb.onLong && cb.onLong(k.piece || k.cell)) act = { t: 'done' }; }, 430);
    });
    function drop() { if (act && act.t === 'drag') { const p = act.p; p.liftTo = 0; p.g.position.set(X(p.d.c), 0, Z(p.d.r)); dirty = true; } }
    el.addEventListener('pointermove', (e) => {
      if (!ptr.has(e.pointerId) || !act) return; ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (act.t === 'pinch' && ptr.size === 2) { const [a, b] = [...ptr.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; setZoom((act.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / act.d, mx, my); pan(act.mx - mx, act.my - my); act.mx = mx; act.my = my; return; }
      if (act.t === 'tap' && Math.hypot(e.clientX - act.x, e.clientY - act.y) > 9) { clearTimeout(longT); const p = act.k.p; act = p && cb.canDrag && cb.canDrag([p.d.r, p.d.c]) ? { t: 'drag', p } : { t: 'pan', lx: e.clientX, ly: e.clientY }; }
      if (act.t === 'pan') { pan(act.lx - e.clientX, act.ly - e.clientY); act.lx = e.clientX; act.ly = e.clientY; }
      if (act.t === 'drag') { const g = aim(e.clientX, e.clientY); act.p.g.position.set(clamp(g.x, -4.8, 4.8), 0.5, clamp(g.z, -4.8, 4.8) + 0.1); act.at = [Math.floor(g.z + 5), Math.floor(g.x + 5)]; dirty = true; }
    });
    const end = (e) => {
      if (!ptr.delete(e.pointerId)) return; clearTimeout(longT); const a = act;
      if (ptr.size) { act = { t: 'done' }; return; } act = null; if (!a || e.type === 'pointercancel') { act = a; drop(); act = null; return; }
      if (a.t === 'tap' && !(e.timeStamp - a.at0 > 430 && cb.onLong(a.k.piece || a.k.cell))) cb.onTap(a.k.piece, a.k.cell); if (a.t === 'drag') { const p = a.p, from = [p.d.r, p.d.c], ok = a.at && cb.onDrag(from, a.at); if (!ok) moveTo(p, from[0], from[1], 180, 0.1); }
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey) setZoom(zoom * Math.exp(-e.deltaY / 200), e.clientX, e.clientY); else if (zoom > 1.01) pan(e.deltaX, e.deltaY); }, { passive: false });

    // ---------- laço ----------
    let prev = 0, idle = 0, slow = 0, frames = 0, active = true, time = 0, lost = false;
    el.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); el.addEventListener('webglcontextrestored', () => { lost = false; dirty = true; });
    function frame(now) {
      requestAnimationFrame(frame); const raw = now - prev; prev = now; if (!active || lost || document.hidden) return; const dt = Math.min(raw, 100);
      if (tweens.length) { const cur = tweens; tweens = []; const done = []; for (const w of cur) { w.t += dt; const t = Math.min(1, w.t / w.dur); w.fn(w.e(t)); if (t < 1) tweens.push(w); else done.push(w); } for (const w of done) w.ok(); dirty = true; }
      for (const p of pieces.values()) if (Math.abs(p.liftTo - p.lift) > 0.002 || p.tilt.position.y !== 0.09 + p.lift) { p.lift += (p.liftTo - p.lift) * Math.min(1, dt / 70); if (Math.abs(p.liftTo - p.lift) <= 0.002) p.lift = p.liftTo; p.tilt.position.y = 0.09 + p.lift; dirty = true; }
      const parts = glow.list.length + puff.list.length; if (parts) { glow.step(dt / 1000); puff.step(dt / 1000); dirty = true; if (!(glow.list.length + puff.list.length)) { glow.step(0); puff.step(0); } } if (shake > 0) { shake = Math.max(0, shake - dt / 420); dirty = true; }
      if (pulse.length) { const k = 1 + Math.sin(now / 210) * 0.07; for (const q of pulse) q.scale.set(k, k, 1); }
      idle += raw; if (!dirty && idle < (orbit || pulse.length ? 30 : 62)) return; time += Math.min(idle, 100) / 1000; waterMat.uniforms.t.value = time; place(Math.min(idle, 100) / 1000); const busy = dirty; idle = 0; dirty = false; ren.render(scene, cam);
      if (busy && raw < 400) { slow = slow * 0.93 + raw * 0.07; if (++frames > 45 && slow > 42 && quality > 0 && !cb.lockQuality) { quality--; frames = 0; slow = 0; if (quality === 1) { ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25)); sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } else { ren.setPixelRatio(1); ren.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); } layout(); } }
    }
    requestAnimationFrame(frame);

    const api = { kind: '3d', el, focus, setPieces, setHints, battle, celebrate, layout, setZoom, scrollTo, info, orbit(on) { orbit = on; dirty = true; }, setActive(on) { active = on; dirty = true; },
      busy: () => tweens.length > 0, cellXY(r, c) { place(0); cam.updateMatrixWorld(); const v = new T.Vector3(X(c), 0.45, Z(r)).project(cam); return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]; }, piecesInfo: () => [...pieces.values()].map((p) => p.d), quality: () => quality };
    return api;
  }
})();
