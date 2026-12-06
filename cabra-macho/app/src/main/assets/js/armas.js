/* Cabra Macho — armas: modelos, balística por raio (hitscan) com esferas por osso, dispersão, cadência,
   munição e recarga bala a bala. */
'use strict';

const WEAP = {
  rifle: { name: 'Winchester 1892', dmg: 45, head: 2.5, limb: .65, rate: .6, mag: 12, reserve: 48, perRound: .38, reloadStart: .3, spread: .02, aimSpread: .0014, range: 150, pellets: 1, zoom: 1.5, kick: .7, shake: .24, price: 0, ammoPrice: 3, ammoPack: 12 },
  revolver: { name: 'Revólver .38', dmg: 30, head: 3, limb: .6, rate: .35, mag: 6, reserve: 36, perRound: .36, reloadStart: .25, spread: .022, aimSpread: .0035, range: 75, pellets: 1, zoom: 1.22, kick: .5, shake: .17, price: 0, ammoPrice: 2, ammoPack: 12 },
  mauser: { name: 'Mauser 1908', dmg: 80, head: 2.6, limb: .7, rate: 1.1, mag: 5, reserve: 20, perRound: .5, reloadStart: .35, spread: .016, aimSpread: .0007, range: 190, pellets: 1, zoom: 1.9, kick: 1.05, shake: .34, price: 0, ammoPrice: 4, ammoPack: 5 },
  shotgun: { name: 'Cartucheira cal. 12', dmg: 11, head: 1.6, limb: .7, rate: .9, mag: 2, reserve: 16, perRound: .55, reloadStart: .3, spread: .06, aimSpread: .045, range: 32, pellets: 9, zoom: 1.12, kick: 1, shake: .4, price: 0, ammoPrice: 3, ammoPack: 8 },
  peixeira: { name: 'Peixeira', melee: true, dmg: 60, head: 1.6, limb: .8, rate: .55, mag: 0, reserve: 0, perRound: 1, reloadStart: 1, spread: 0, aimSpread: 0, range: 2.5, pellets: 1, zoom: 1.05, kick: .3, shake: .12, price: 0, ammoPrice: 0, ammoPack: 0 },
};
const WEAP_ORDER = ['rifle', 'revolver', 'mauser', 'shotgun', 'peixeira'];

/* ---------- modelos (origem na empunhadura, cano para +z) ---------- */
const GUNS = (() => {
  const metal = 0x3a3a40, dark = 0x222226, brass = 0xb8902a, wood = 0x6b3e1e, wood2 = 0x8a5228;
  const build = (fn) => { const b = new Batch(); fn((key, col, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => b.add(unitGeo(key), mtx(x, y, z, rx, ry, rz, sx, sy, sz), lin(col), { ao: false, uv: .2, jit: .02 })); return b.geometry(); };
  const geos = {
    revolver: build(P => {
      P('cyl:0.5:0.5:8', metal, 0, .045, .13, .024, .2, .024, HP); P('box', metal, 0, .058, .21, .006, .012, .01); // cano e mira
      P('cyl:0.5:0.5:6', dark, 0, .04, .025, .055, .048, .055, HP); P('box', metal, 0, .04, .03, .03, .06, .1); // tambor e armação
      P('box', metal, 0, .07, -.02, .012, .02, .04, -.5); // cão
      P('box', wood, 0, -.025, -.035, .032, .1, .045, .4); P('box', wood2, 0, -.06, -.05, .034, .03, .05, .4); // cabo
      P('tor:0.15:4:10', metal, 0, .0, .03, .05, .05, .05, 0, HP); P('box', dark, 0, .005, .025, .005, .03, .008); // guarda-mato e gatilho
    }),
    rifle: build(P => {
      P('cyl:0.5:0.5:8', metal, 0, .04, .38, .022, .62, .022, HP); P('cyl:0.5:0.5:8', dark, 0, .018, .33, .02, .5, .02, HP); // cano e tubo do carregador
      P('box', brass, 0, .03, .06, .042, .07, .18); P('box', metal, 0, .062, .66, .006, .016, .01); // caixa da culatra e mira
      P('box', wood, 0, .015, .3, .046, .04, .24); // telha
      P('box', wood, 0, -.005, -.17, .042, .08, .32, .14); P('box', wood2, 0, -.03, -.33, .044, .13, .03, .14); // coronha
      P('tor:0.12:4:10', metal, 0, -.035, .05, .09, .07, .07, 0, HP); // alavanca
    }),
    mauser: build(P => {
      P('cyl:0.5:0.5:8', dark, 0, .04, .42, .02, .72, .02, HP); P('box', metal, 0, .035, .08, .04, .06, .24); P('sph:6:4', dark, .045, .05, .02, .03, .03, .03); // cano, caixa da culatra, ferrolho
      P('box', wood, 0, .012, .36, .044, .035, .3); P('box', wood, 0, -.005, -.19, .04, .085, .34, .13); P('box', wood2, 0, -.032, -.35, .042, .13, .03, .13);
      P('box', metal, 0, .068, .74, .006, .016, .01); P('box', dark, 0, .05, .0, .02, .04, .1); P('tor:0.12:4:10', metal, 0, -.03, .04, .06, .05, .05, 0, HP);
    }),
    peixeira: build(P => {
      P('box', 0xc8ccd0, 0, 0, .21, .012, .05, .4, 0, 0, 0); P('cone:3', 0xc8ccd0, 0, 0, .43, .05, .1, .012, HP, 0, 0); // lâmina longa e ponta
      P('box', 0x8a7a30, 0, 0, .0, .1, .018, .022); P('box', 0x3a2414, 0, -.005, -.07, .03, .035, .14); P('sph:5:4', 0x8a7a30, 0, -.005, -.145, .035, .035, .035);
    }),
    shotgun: build(P => {
      for (const s of [-1, 1]) P('cyl:0.5:0.5:8', metal, s * .013, .04, .33, .025, .56, .025, HP);
      P('box', metal, 0, .033, .04, .05, .07, .12); P('box', wood, 0, .018, .24, .05, .035, .22);
      P('box', wood, 0, -.005, -.17, .045, .085, .32, .16); P('box', wood2, 0, -.035, -.33, .047, .14, .03, .16);
      P('box', dark, 0, .072, -.005, .012, .02, .03, -.6); P('tor:0.15:4:10', metal, 0, -.01, .03, .05, .05, .05, 0, HP);
    }),
  };
  const muzzle = { revolver: new V3(0, .045, .235), rifle: new V3(0, .04, .7), mauser: new V3(0, .04, .8), shotgun: new V3(0, .04, .62), peixeira: new V3(0, 0, .43) };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  return { make(kind) { const m = new THREE.Mesh(geos[kind], mat); m.castShadow = true; m.userData.muzzle = muzzle[kind]; return m; }, geos };
})();

/* ---------- alvos: esferas por osso ---------- */
// cada ator: { h: Human|Quad, kind: 'human'|'quad', alive(), ... }
const _hs = new V3(), _hs2 = new V3(), _ro = new V3(), _rd = new V3(), _tmp = new V3();
const HUMAN_SPHERES = [ // [osso, osso2 (média) | null, raio, zona, deslocamento y]
  ['head', null, .135, 'head', .1], ['chest', null, .2, 'torso', .1], ['spine', null, .18, 'torso', .05], ['hips', null, .17, 'torso', 0],
  ['thighL', 'shinL', .1, 'limb', 0], ['thighR', 'shinR', .1, 'limb', 0], ['shinL', 'footL', .08, 'limb', 0], ['shinR', 'footR', .08, 'limb', 0],
  ['armL', 'foreL', .075, 'limb', 0], ['armR', 'foreR', .075, 'limb', 0], ['foreL', 'handL', .065, 'limb', 0], ['foreR', 'handR', .065, 'limb', 0],
];
const QUAD_SPHERES = [['body', null, .5, 'torso', 0], ['neck', null, .3, 'torso', .15], ['head', null, .22, 'head', -.1], ['upBL', null, .32, 'torso', -.1], ['upFL', null, .3, 'torso', -.1], ['upBR', null, .32, 'torso', -.1], ['upFR', null, .3, 'torso', -.1]];
function raySphere(o, d, c, r) { // distância ao longo do raio ou -1
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z, b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, h = b * b - cc;
  if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : -1;
}
// raio contra um ator: devolve {t, zone, point} ou null
const _hit = { t: 0, zone: '', point: new V3(), actor: null };
function rayActor(o, d, actor, maxT) {
  const h = actor.h, p = h.root.position, s = h.scale || 1;
  // rejeição rápida: distância do centro do ator ao raio
  _tmp.set(p.x - o.x, p.y + 1 * s - o.y, p.z - o.z); const along = _tmp.dot(d); if (along < 0 || along > maxT + 3) return null;
  const perp2 = _tmp.lengthSq() - along * along; const R = actor.kind === 'quad' ? 2.2 * s : 1.6 * s; if (perp2 > R * R && !h.dead) return null;
  h.root.updateMatrixWorld(true);
  const list = actor.kind === 'quad' ? QUAD_SPHERES : HUMAN_SPHERES; let best = maxT, zone = null;
  for (const [b1, b2, r, z, oy] of list) {
    _hs.setFromMatrixPosition(h.B[b1].matrixWorld); if (b2) { _hs2.setFromMatrixPosition(h.B[b2].matrixWorld); _hs.add(_hs2).multiplyScalar(.5); }
    _hs.y += oy * s;
    const t = raySphere(o, d, _hs, r * s * (actor.kind === 'quad' ? 1 : 1.08)); if (t > 0 && t < best) { best = t; zone = z; }
  }
  if (!zone) return null;
  _hit.t = best; _hit.zone = zone; _hit.point.copy(o).addScaledVector(d, best); _hit.actor = actor; return _hit;
}
// dispara um raio contra mundo e atores; devolve o primeiro impacto
const SHOT = { t: 0, point: new V3(), normal: new V3(), actor: null, zone: null, wall: null, ground: false, water: false };
function traceShot(o, d, maxT, actors, ignore) {
  const w = rayWorld(o, d, maxT); let t = w.t; SHOT.actor = null; SHOT.zone = null; SHOT.wall = w.wall; SHOT.ground = w.ground; SHOT.normal.copy(w.n);
  for (const a of actors) {
    if (a === ignore || !a.h || (a.h.dead && a.kind !== 'quad' && a.deadT > 1.5)) continue;
    const r = rayActor(o, d, a, t); if (r && r.t < t) { t = r.t; SHOT.actor = a; SHOT.zone = r.zone; }
  }
  // água da baía
  SHOT.water = false;
  if (!SHOT.actor && d.y < 0) { const tw = (SEA_Y - o.y) / d.y; if (tw > 0 && tw < t) { const x = o.x + d.x * tw, z = o.z + d.z * tw; if (seaMask(x, z) > .3 && groundY(x, z) < SEA_Y) { t = tw; SHOT.water = true; SHOT.ground = false; SHOT.wall = null; SHOT.normal.set(0, 1, 0); } } }
  SHOT.t = t; SHOT.point.copy(o).addScaledVector(d, t);
  return SHOT;
}
// direção com dispersão em cone
function spreadDir(d, s, out) {
  if (s <= 0) return out.copy(d);
  const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * s;
  _tmp.set(0, 1, 0); if (Math.abs(d.y) > .95) _tmp.set(1, 0, 0);
  const u = _hs.crossVectors(d, _tmp).normalize(), v = _hs2.crossVectors(d, u);
  return out.copy(d).addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).normalize();
}
// efeitos do impacto no mundo
function impactFX(s, dir) {
  const p = s.point;
  if (s.water) { FX.splash(p); return; }
  if (s.actor) return;
  if (s.ground) { FX.dust(p, 7, .9, 0xc0885a, 1.6, .45); DECAL.add(p, s.normal, .09); AUD.dirt(p); if (Math.random() < .25) AUD.ricochet(p); return; }
  if (s.wall) {
    const tag = s.wall.tag; DECAL.add(p, s.normal, .07);
    if (tag === 'prop' || tag === 'b') { FX.wood(p, s.normal); AUD.wood(p); } else { FX.sparks(p, 6, s.normal); FX.dust(p, 4, .5, 0x9a8a7a, .8, .3); AUD.ricochet(p); }
  }
}
