/* Poeira Vermelha — cidades, construções de faroeste, interiores, vegetação, mesas, água e estradas. */
'use strict';
const ROOMS = [], TOWNS = [], LAMPS = [], SMOKERS = [], MAPRECTS = [], CIVZONES = [];
const MINE = new THREE.Vector3(); // boca da mina (para as missões)
const HP = Math.PI / 2;

/* ---------- peças pequenas ---------- */
function barrel(F, x, y, z, c = 0x6b4426) {
  F.put('wood', 'cyl:0.46:0.5:10', c, x, y + .45, z, .62, .9, .62);
  for (const h of [.2, .7]) F.put('plain', 'cyl:0.5:0.5:10', 0x3a3530, x, y + h, z, .64, .06, .64);
  const p = F.world(x, 0, z); addWallC(p.x, p.z, .3, y + .9 - groundY(p.x, p.z), 'prop');
}
function crate(F, x, y, z, s = .7) {
  F.wood(0x9a7448, x, y + s / 2, z, s, s, s);
  F.wood(0x6b4c2c, x, y + s / 2, z + s / 2 + .01, s, .1, .02); F.wood(0x6b4c2c, x, y + s / 2, z - s / 2 - .01, s, .1, .02);
  const p = F.world(x, 0, z); addWallC(p.x, p.z, s * .55, y + s - groundY(p.x, p.z), 'prop');
}
function lamp(x, z, ry = 0, h = 3.6) { // poste com lampião; o braço aponta para +z local (a rua)
  const F = new Frame(B, x, groundY(x, z), z, ry);
  F.put('wood', 'cyl:0.5:0.5:6', 0x3a2416, 0, h / 2, 0, .16, h, .16);
  F.wood(0x3a2416, 0, h, .25, .08, .08, .55);
  F.box(0x222222, 0, h - .25, .5, .26, .34, .26);
  F.glow(0xffd28a, 0, h - .25, .5, .2, .26, .2);
  const p = F.world(0, h - .25, .5); LAMPS.push([p.x, p.y, p.z]);
  addWallC(x, z, .15, h);
}
function trough(x, z, ry = 0) { // cocho comprido ao longo de z local
  const F = new Frame(B, x, groundY(x, z), z, ry);
  F.wood(0x5a3a22, 0, .35, 0, .7, .7, 2.2); F.put('plain', 'box', 0x4a7a8a, 0, .62, 0, .45, .06, 1.9, 0, 0, 0, { ao: false });
  const a = F.aabb(0, 0, .7, 2.2); addWall(a[0], a[1], a[2], a[3], .75, null, 'prop');
}
function hay(F, x, y, z) { F.box(0xd8b45a, x, y + .35, z, 1.1, .7, .7, { uv: .8 }); }
function wagon(x, z, ry) {
  const F = new Frame(B, x, groundY(x, z), z, ry);
  F.wood(0x7a5232, 0, 1.0, 0, 1.6, .5, 3.4); F.wood(0x6b4426, 0, .78, 0, 1.4, .12, 3.2);
  for (const sx of [-.95, .95]) for (const sz of [-1.1, 1.1]) {
    F.put('wood', 'tor:0.07:5:14', 0x4a2a18, sx, .55, sz, 1.05, 1.05, .9, 0, HP, 0);
    F.put('plain', 'cyl:0.5:0.5:6', 0x4a2a18, sx, .55, sz, .14, .2, .14, 0, 0, HP);
  }
  for (let i = -1; i <= 1; i++) F.put('wood', 'tor:0.03:4:16', 0x8a6a4a, 0, 1.3, i * 1.0, 1.6, 1.06, 1);
  F.put('plain', 'cyl:0.5:0.5:12', 0xe8dcc0, 0, 1.3, 0, 1.55, 2.4, 1.0, HP, 0, 0, { jit: 0 });
  F.wood(0x5a3a22, 0, .8, 2.4, .12, .12, 1.8);
  const a = F.aabb(0, 0, 1.8, 3.6); addWall(a[0], a[1], a[2], a[3], 2.4);
}
function fenceLine(pts, h = 1.1, c = 0x6b4c2c) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.5)), ry = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k <= n; k++) { const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n); new Frame(B, x, groundY(x, z), z, ry).wood(c, 0, h / 2, 0, .14, h, .14); }
    for (let k = 0; k < n; k++) {
      const x = lerp(ax, bx, (k + .5) / n), z = lerp(az, bz, (k + .5) / n), F = new Frame(B, x, groundY(x, z), z, ry);
      for (const y of [h * .45, h * .85]) F.wood(c, 0, y, 0, .06, .1, L / n + .1);
    }
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
    if (Math.abs(ax - bx) < .01 || Math.abs(az - bz) < .01) addWall(x0 - .1, x1 + .1, z0 - .1, z1 + .1, h);
  }
}
// prisma triangular (telhado de duas águas): w = largura através da cumeeira, d = comprimento da cumeeira.
// Cumeeira ao longo de z local (ou de x com alongX).
function gable(F, kind, col, x, y, z, w, d, hr, o, alongX) { F.put(kind, 'cyl:0.5:0.5:3', col, x, y + hr / 3, z, w / .866, d, hr / .75, -HP, 0, alongX ? -HP : 0, o); }
// mantos de neve sobre as águas de um telhado com cumeeira em x
function snowSlabs(F, y, halfW, rise, len) {
  const a = Math.atan2(rise, halfW), L = Math.hypot(rise, halfW) + .3;
  for (const s of [-1, 1]) F.put('plain', 'box', 0xf2f6fa, 0, y + rise / 2 + .1 * Math.cos(a), s * (halfW / 2 + .1 * Math.sin(a)), len, .16, L, s * a, 0, 0, { ao: false, jit: .02 });
}

/* ---------- construção de faroeste com fachada falsa ---------- */
function building(o) {
  const w = o.w || 8, d = o.d || 8, h = o.h || 4.2, fh = o.fh === undefined ? 1.8 : o.fh, col = o.col || 0x8a5a36;
  const col2 = o.col2 || col, trim = o.trim || 0xe6d8b8, fz = d / 2, adobe = o.style === 'adobe';
  const F = new Frame(B, o.x, 0, o.z, o.ry || 0);
  const W = adobe ? (c, x, y, z, a, b, e) => F.box(c, x, y, z, a, b, e, { uv: 3, aoH: 1 }) : (c, x, y, z, a, b, e) => F.wood(c, x, y, z, a, b, e, { aoH: 1 });
  let roofB = null;
  if (o.enter) {
    roofB = new Batch();
    W(col, 0, h / 2, -fz + .12, w, h, .24);
    W(col, -w / 2 + .12, h / 2, 0, .24, h, d); W(col, w / 2 - .12, h / 2, 0, .24, h, d);
    const gap = 2.2, seg = (w - gap) / 2;
    W(col, -(gap / 2 + seg / 2), h / 2, fz - .12, seg, h, .24); W(col, gap / 2 + seg / 2, h / 2, fz - .12, seg, h, .24);
    W(col, 0, (h + 2.6) / 2, fz - .12, gap, h - 2.6, .24);
    const wl = (x, z, a, b) => { const r = F.aabb(x, z, a, b); addWall(r[0], r[1], r[2], r[3], h + fh, null, 'b'); };
    wl(0, -fz + .12, w, .3); wl(-w / 2 + .12, 0, .3, d); wl(w / 2 - .12, 0, .3, d); wl(-(gap / 2 + seg / 2), fz - .12, seg, .3); wl(gap / 2 + seg / 2, fz - .12, seg, .3);
    F.wood(0x6b4426, 0, .06, 0, w - .45, .12, d - .45, { ao: false });
    const r = F.aabb(0, 0, w - .5, d - .5); addFloor(r[0], r[1], r[2], r[3], .12);
  } else {
    W(col, 0, h / 2, 0, w, h, d);
    const r = F.aabb(0, 0, w, d); addWall(r[0], r[1], r[2], r[3], h + fh, null, 'b');
  }
  { const r = F.aabb(0, 0, w, d); MAPRECTS.push([r[0], r[1], r[2], r[3], o.enter ? 1 : 0]); }
  // telhado (separado nas construções com interior: some quando o jogador entra)
  const RF = o.enter ? new Frame(() => roofB, o.x, 0, o.z, o.ry || 0) : F;
  RF.box(o.roof || 0x6b5546, 0, h + .1, -.1, w + .35, .2, d + .35);
  if (o.snowRoof) RF.box(0xf2f6fa, 0, h + .26, -.1, w + .3, .14, d + .3, { ao: false });
  if (adobe) { // parapeito e vigas
    for (const s of [-1, 1]) { RF.box(col, s * (w / 2 - .1), h + .35, 0, .25, .5, d, { uv: 3 }); RF.box(col, 0, h + .35, s * (d / 2 - .1), w, .5, .25, { uv: 3 }); }
    for (let x = -w / 2 + .6; x < w / 2 - .3; x += 1.1) F.put('wood', 'cyl:0.5:0.5:6', 0x5a3a22, x, h - .35, fz + .2, .2, .7, .2, HP, 0, 0);
  }
  // fachada falsa
  if (!adobe && fh > 0) {
    F.wood(col2, 0, h + fh / 2, fz - .1, w + .3, fh, .24);
    F.wood(trim, 0, h + fh + .1, fz - .05, w + .6, .22, .42);
    if (o.step) { F.wood(col2, 0, h + fh + .55, fz - .1, w * .42, .7, .24); F.wood(trim, 0, h + fh + .95, fz - .05, w * .42 + .3, .16, .38); }
    for (const s of [-1, 1]) F.wood(trim, s * (w / 2 + .1), (h + fh) / 2, fz + .02, .22, h + fh, .16);
  }
  if (o.sign) addSign(F, o.sign, 0, adobe ? h - .5 : h + fh * .5, fz + .07, Math.min(w * .8, 7), adobe ? .8 : Math.min(fh * .72, 1.25), o.signStyle || 'cream', o.sub);
  // varanda
  if (o.porch !== false) {
    const pw = w + .4, pd = o.pd || 2.6, ph = o.floors === 2 ? 3.1 : 2.95;
    if (!adobe) { F.wood(0x5a3a22, 0, .1, fz + pd / 2, pw, .2, pd, { ao: false }); const r = F.aabb(0, fz + pd / 2, pw, pd); addFloor(r[0], r[1], r[2], r[3], .2); }
    F.put(adobe ? 'plain' : 'wood', 'box', adobe ? 0x6b4a2a : 0x4a2a18, 0, ph, fz + pd / 2 + .05, pw + .1, .12, pd + .2, .07, 0, 0);
    if (adobe) for (let x = -pw / 2 + .3; x < pw / 2; x += .8) F.put('wood', 'cyl:0.5:0.5:5', 0x5a3a22, x, ph + .12, fz + pd / 2, .12, pd + .4, .12, HP, 0, 0);
    if (o.columns) for (const px of [-pw / 2 + .4, -pw / 6, pw / 6, pw / 2 - .4]) { F.put('plain', 'cyl:0.5:0.56:12', 0xe6ddcc, px, ph / 2, fz + pd - .2, .5, ph, .5); const p = F.world(px, 0, fz + pd - .2); addWallC(p.x, p.z, .26, ph); }
    else {
      const posts = w > 9 ? [-pw / 2 + .1, -pw / 6, pw / 6, pw / 2 - .1] : [-pw / 2 + .1, pw / 2 - .1];
      for (const px of posts) { F.wood(0x4a2a18, px, ph / 2, fz + pd - .1, .16, ph, .16); const p = F.world(px, 0, fz + pd - .1); addWallC(p.x, p.z, .1, 3); }
    }
    if (o.floors === 2) { F.wood(trim, 0, ph + .9, fz + pd, pw, .08, .1); for (let x = -pw / 2 + .15; x <= pw / 2 - .1; x += .42) F.wood(trim, x, ph + .45, fz + pd, .06, .85, .06); }
    if (o.rail) { for (const s of [-1, 1]) F.wood(0x4a2a18, s * (w / 2 - .8), .5, fz + pd + 1.4, .14, 1, .14); F.wood(0x5a3a22, 0, .9, fz + pd + 1.4, w - 1.4, .1, .1); const r = F.aabb(0, fz + pd + 1.4, w - 1.4, .2); addWall(r[0], r[1], r[2], r[3], 1); }
  }
  // porta e janelas
  const dz = fz + .04, wc = o.winCol || 0xffc070;
  if (o.enter) {
    for (const s of [-1, 1]) F.box(trim, s * 1.17, 1.32, dz, .14, 2.64, .1);
    F.box(trim, 0, 2.66, dz, 2.48, .14, .1);
    if (o.enter === 'BAR') for (const s of [-1, 1]) F.put('wood', 'box', 0x7a4a26, s * .55, 1.3, fz + .25, .95, 1.0, .05, 0, -s * .55, 0);
  } else {
    F.wood(o.doorCol || 0x4a2a18, 0, 1.2, dz, 1.4, 2.4, .08);
    F.box(0xc9a227, .5, 1.15, dz + .06, .07, .07, .05);
    if (o.boarded) for (const s of [-1, 1]) F.put('wood', 'box', 0x8a6a4a, 0, 1.25, dz + .08, 1.9, .2, .05, 0, 0, s * .55);
  }
  const lower = w >= 7 ? [-w * .31, w * .31] : [];
  const rows = [[1.65, lower]]; if (o.floors === 2) rows.push([h - 1.35, w >= 8 ? [-w * .31, 0, w * .31] : [-w * .25, w * .25]]);
  for (const [wy, xs] of rows) for (const wx of xs) {
    F.box(trim, wx, wy, dz, 1.45, 1.5, .06);
    F.glow(wc, wx, wy, dz + .045, 1.2, 1.25, .04);
    F.box(trim, wx, wy, dz + .08, .05, 1.25, .03); F.box(trim, wx, wy + .1, dz + .08, 1.2, .05, .03);
    if (o.shutters) for (const s of [-1, 1]) F.wood(o.shutters, wx + s * .98, wy, dz + .02, .48, 1.45, .05);
  }
  for (const s of [-1, 1]) F.glow(wc, s * (w / 2 + .03), 1.7, -d * .15, .05, 1.0, 1.1);
  if (o.props !== false && !o.enter) { const n = 1 + (wr() * 3 | 0); for (let i = 0; i < n; i++) { const px = wrnd(-w / 2 + .6, w / 2 - .6); if (Math.abs(px) < 1.4) continue; wr() < .5 ? barrel(F, px, .2, fz + wrnd(.6, 1.2)) : crate(F, px, .2, fz + wrnd(.6, 1.4), wrnd(.5, .8)); } }
  if (o.lampFront) { F.box(0x222222, 1.6, 2.4, fz + .25, .24, .3, .24); F.glow(0xffd28a, 1.6, 2.4, fz + .25, .18, .22, .18); const p = F.world(1.6, 2.4, fz + .25); LAMPS.push([p.x, p.y, p.z]); }
  let room = null;
  if (o.enter) {
    const roof = roofB.mesh(MAT.plain); scene.add(roof);
    const r = F.aabb(0, 0, w - .6, d - .6);
    room = { name: o.sign, type: o.enter, town: o.town, x0: r[0], x1: r[1], z0: r[2], z1: r[3], roof, keeper: null, keeperYaw: o.ry || 0,
      door: F.world(0, 0, fz + 1.6), inDoor: F.world(0, 0, fz - 1.2), F, w, d, kind: o.keeperKind };
    interior(F, w, d, h, o.enter, room);
    ROOMS.push(room);
  }
  return { F, w, d, h, fz, room };
}

/* ---------- interiores ---------- */
function interior(F, w, d, h, type, room) {
  const bz = -d / 2, cz = bz + 1.9, jail = type === 'XERIFE', cw = jail ? Math.min(w * .4, 3.5) : Math.min(w * .62, 6.5), cx = jail ? 1.2 : 0;
  F.wood(0x5a3520, cx, .55, cz, cw, 1.1, .7); F.box(0x3a2012, cx, 1.13, cz, cw + .1, .06, .8);
  { const r = F.aabb(cx, cz, cw, .7); addWall(r[0], r[1], r[2], r[3], 1.15); }
  for (const y of [1.45, 2.15]) F.wood(0x4a2a18, cx, y, bz + .42, cw, .07, .4);
  const shelf = (fn) => { for (const y of [1.45, 2.15]) for (let x = cx - cw / 2 + .25; x < cx + cw / 2 - .1; x += .3) if (wr() > .18) fn(x, y + .04, bz + .42); };
  room.keeper = F.world(cx, 0, bz + 1.05); room.counter = F.world(cx, 0, cz + 1.1);
  F.glow(0xffd090, 0, h - .5, 0, .45, .22, .45);
  if (type === 'BAR') {
    shelf((x, y, z) => F.put('plain', 'cyl:0.5:0.5:6', pick([0x3f7a4a, 0xa8701c, 0x7a2020, 0xd8e8e0, 0x5a3a1a]), x, y + .18, z, .11, .36, .11));
    for (const [tx, tz] of [[-w * .26, d * .1], [w * .26, d * .1]]) {
      F.put('wood', 'cyl:0.5:0.5:12', 0x5a361e, tx, .95, tz, 1.5, .08, 1.5); F.wood(0x3a2012, tx, .48, tz, .14, .95, .14);
      for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .4, cx = tx + Math.cos(a) * 1.05, cz2 = tz + Math.sin(a) * 1.05; F.wood(0x6b4426, cx, .45, cz2, .45, .08, .45); F.wood(0x6b4426, cx, .22, cz2, .08, .45, .08); }
      F.put('plain', 'cyl:0.5:0.5:6', 0x7a2020, tx + .2, 1.08, tz, .1, .22, .1);
      const r = F.aabb(tx, tz, 1.4, 1.4); addWall(r[0], r[1], r[2], r[3], 1);
    }
    F.wood(0x2a1810, w / 2 - .6, .7, -d * .05, .6, 1.4, 1.7); F.box(0xf0eee0, w / 2 - .93, .9, -d * .05, .08, .05, 1.4); F.box(0x111111, w / 2 - .9, .93, -d * .05, .1, .03, 1.4, { jit: 0 });
    { const r = F.aabb(w / 2 - .6, -d * .05, .7, 1.8); addWall(r[0], r[1], r[2], r[3], 1.4); }
  } else if (type === 'BANCO') {
    for (let x = -cw / 2 + .1; x <= cw / 2; x += .22) F.box(0xb08a30, x, 1.62, cz, .035, .9, .035, { ao: false });
    F.box(0xb08a30, 0, 2.08, cz, cw, .05, .05, { ao: false });
    const sx = w / 2 - 1.05; F.box(0x2c3036, sx, .95, bz + .8, 1.3, 1.9, 1.0); F.put('plain', 'cyl:0.5:0.5:12', 0xd4b040, sx, 1.0, bz + 1.32, .55, .06, .55, HP, 0, 0, { ao: false });
    for (let k = 0; k < 4; k++) F.box(0xd4b040, sx + Math.cos(k * HP) * .2, 1.0 + Math.sin(k * HP) * .2, bz + 1.36, .05, .05, .05, { ao: false });
    { const r = F.aabb(sx, bz + .8, 1.3, 1.0); addWall(r[0], r[1], r[2], r[3], 1.9); }
    room.safe = F.world(sx, 0, bz + 1.85);
    shelf((x, y, z) => F.box(pick([0x6b4426, 0x2f4a6b, 0x7a2020]), x, y + .14, z, .2, .28, .25));
    F.wood(0x5a3520, -w * .28, .4, d * .15, 1.6, .8, .8);
  } else if (type === 'XERIFE') {
    const jx = -w / 2 + 2.4;
    for (let z = bz + .2; z <= bz + 3.2; z += .2) F.box(0x2a2a2a, jx, 1.25, z, .04, 2.5, .04, { ao: false });
    for (let x = -w / 2 + .2; x <= jx; x += .2) F.box(0x2a2a2a, x, 1.25, bz + 3.2, .04, 2.5, .04, { ao: false });
    F.wood(0x6b4426, -w / 2 + 1.1, .35, bz + 1.2, 1.6, .25, .8); F.box(0x9a8a70, -w / 2 + 1.1, .52, bz + 1.2, 1.4, .1, .7);
    { const r = F.aabb((-w / 2 + jx) / 2, bz + 3.2, jx + w / 2, .2); addWall(r[0], r[1], r[2], r[3], 2.5); const r2 = F.aabb(jx, bz + 1.6, .2, 3.2); addWall(r2[0], r2[1], r2[2], r2[3], 2.5); }
    F.wood(0x5a3520, w / 2 - 1.2, .4, d * .12, .8, .8, 1.6); F.box(0xf0e8d0, w / 2 - 1.2, .82, d * .12, .35, .02, .5, { ao: false });
    { const r = F.aabb(w / 2 - 1.2, d * .12, .8, 1.6); addWall(r[0], r[1], r[2], r[3], .9); }
    for (let k = 0; k < 3; k++) { const pz = bz + 2.4 + k * 1.0; F.box(0xefe2c0, w / 2 - .14, 1.75, pz, .02, .8, .6, { ao: false }); F.box(0x6a5a48, w / 2 - .16, 1.7, pz, .02, .34, .3, { ao: false }); addSign(F, 'PROCURADO', w / 2 - .17, 2.04, pz, .52, .1, 'paper', null, -HP); }
    shelf((x, y, z) => F.box(pick([0x3a2a1a, 0x5a4a3a]), x, y + .14, z, .18, .28, .3));
  } else if (type === 'HOTEL') {
    shelf((x, y, z) => F.box(0xc9a227, x, y + .1, z, .06, .12, .04, { ao: false }));
    for (let i = 0; i < 9; i++) F.wood(0x5a3a22, -w / 2 + .75, .15 + i * .32, -d / 2 + 3 + i * .38, 1.2, .3, .4);
    { const r = F.aabb(-w / 2 + .75, -d / 2 + 4.5, 1.2, 3.4); addWall(r[0], r[1], r[2], r[3], 1.1); }
    F.wood(0x6b4426, w / 2 - .6, .4, d * .15, .7, .5, 2.2); F.put('plain', 'cyl:0.5:0.4:8', 0x3f6a3a, w / 2 - .6, 1.0, d * .38, .7, .8, .7);
  } else if (type === 'ARMAZÉM') {
    for (const s of [-1, 1]) {
      for (const y of [.6, 1.3, 2.0]) F.wood(0x4a2a18, s * (w / 2 - .45), y, 0, .5, .06, d * .7);
      for (const y of [.6, 1.3, 2.0]) for (let z = -d * .33; z < d * .33; z += .38) if (wr() > .25) F.box(pick([0xa8701c, 0x2f4a6b, 0x7a2020, 0xd8c8a0, 0x3f6a3a]), s * (w / 2 - .45), y + .17, z, .3, .3, .28);
      const r = F.aabb(s * (w / 2 - .45), 0, .55, d * .7); addWall(r[0], r[1], r[2], r[3], 2.2);
    }
    shelf((x, y, z) => F.box(pick([0xa8701c, 0x2f4a6b, 0x7a2020, 0xd8c8a0]), x, y + .12, z, .22, .24, .22));
    barrel(F, -w * .2, .12, d * .25); barrel(F, -w * .2 + .7, .12, d * .25); F.box(0xd8c090, w * .2, .4, d * .25, .8, .8, .55);
    for (let k = 0; k < 3; k++) { F.wood(0x5a3520, -cw / 4, 2.6 + k * .28, bz + .28, 1.0, .07, .06); F.box(0x2a2a2a, -cw / 4 + .45, 2.62 + k * .28, bz + .28, .7, .04, .05); }
  } else if (type === 'BARBEARIA') {
    F.put('plain', 'cyl:0.5:0.5:10', 0x2a2a2a, 0, .3, d * .05, .5, .6, .5); F.box(0x9a1d1d, 0, .7, d * .05, .7, .18, .7); F.box(0x9a1d1d, 0, 1.1, d * .05 - .3, .7, .8, .14);
    F.box(0xa8c4d0, w / 2 - .14, 1.6, 0, .05, 1.0, 1.6, { ao: false }); F.wood(0x5a3520, w / 2 - .4, .85, 0, .5, .1, 1.6);
    shelf((x, y, z) => F.put('plain', 'cyl:0.5:0.5:6', pick([0x3f7a4a, 0xd8e8e0, 0x2f4a6b]), x, y + .12, z, .1, .24, .1));
    const r = F.aabb(0, d * .05, .9, .9); addWall(r[0], r[1], r[2], r[3], 1.2);
  }
}

/* ---------- construções especiais ---------- */
function barn(x, z, ry, sign) {
  const F = new Frame(B, x, 0, z, ry), w = 9, d = 9, h = 4.6;
  F.wood(0x7a2a20, 0, h / 2, 0, w, h, d, { aoH: 1 });
  gable(F, 'wood', 0x7a2a20, 0, h, 0, w, d, 2.6);
  for (const s of [-1, 1]) F.put('wood', 'box', 0x3a2a24, s * (w / 4 + .05), h + 1.32, 0, w / 2 / Math.cos(.52) + .5, .14, d + .5, 0, 0, -s * .52);
  F.wood(0x4a1a14, 0, 1.6, d / 2 + .03, 3.4, 3.2, .06);
  for (const s of [-1, 1]) F.put('wood', 'box', 0xe8dcc0, 0, 1.6, d / 2 + .08, 4.4, .14, .05, 0, 0, s * .76);
  F.wood(0xe8dcc0, 0, 3.25, d / 2 + .08, 3.6, .14, .05); F.wood(0xe8dcc0, 0, .05, d / 2 + .08, 3.6, .14, .05);
  F.wood(0x4a1a14, 0, h + 1.0, d / 2 + .03, 1.4, 1.2, .06);
  addSign(F, sign, 0, h - .7, d / 2 + .1, 3.4, .6, 'cream');
  for (const [hx, hz] of [[-3.4, 6], [-2.3, 6.2], [-2.9, 6.9], [3.6, 6.4]]) hay(F, hx, 0, hz);
  const r = F.aabb(0, 0, w, d); addWall(r[0], r[1], r[2], r[3], h + 2.6, null, 'b'); MAPRECTS.push([r[0], r[1], r[2], r[3], 0]);
  // curral
  const c = F.world(0, 0, -d / 2 - 7), s = 6;
  fenceLine([[c.x - s, c.z - s], [c.x + s, c.z - s], [c.x + s, c.z + s], [c.x - s, c.z + s], [c.x - s, c.z - s]]);
}
function waterTower(x, z) {
  const F = new Frame(B, x, groundY(x, z), z, .3);
  for (const a of [-2, 2]) for (const b of [-2, 2]) F.wood(0x4a2a18, a, 3.5, b, .3, 7, .3);
  for (const y of [2.2, 4.6]) { F.wood(0x4a2a18, 0, y, -2, 4.2, .15, .15); F.wood(0x4a2a18, 0, y, 2, 4.2, .15, .15); F.wood(0x4a2a18, -2, y, 0, .15, .15, 4.2); F.wood(0x4a2a18, 2, y, 0, .15, .15, 4.2); }
  F.wood(0x5a3a22, 0, 7.1, 0, 5, .25, 5);
  F.put('wood', 'cyl:0.5:0.5:14', 0x8a5a36, 0, 8.9, 0, 6, 3.5, 6);
  for (const y of [7.6, 8.9, 10.2]) F.put('plain', 'cyl:0.5:0.5:14', 0x2e2a28, 0, y, 0, 6.06, .1, 6.06);
  F.put('wood', 'cone:14', 0x4a2a18, 0, 11.4, 0, 6.8, 1.6, 6.8);
  for (let y = .4; y < 7; y += .45) F.wood(0x3a2012, 2.3, y, 0, .06, .05, .5);
  for (const a of [-2, 2]) for (const b of [-2, 2]) { const p = F.world(a, 0, b); addWallC(p.x, p.z, .2, 7); }
}
function townArch(x, z, ry, text, wd = 10) {
  const F = new Frame(B, x, groundY(x, z), z, ry);
  for (const s of [-1, 1]) { F.wood(0x4a2a18, s * wd / 2, 2.9, 0, .32, 5.8, .32); const p = F.world(s * wd / 2, 0, 0); addWallC(p.x, p.z, .22, 6); }
  F.wood(0x4a2a18, 0, 5.6, 0, wd + .8, .3, .3); F.wood(0x4a2a18, 0, 6.35, 0, Math.min(wd * .75, 7.5) + .2, 1.35, .3);
  addSign(F, text, 0, 6.35, .17, Math.min(wd * .75, 7.5), 1.2, 'cream'); addSign(F, text, 0, 6.35, -.17, Math.min(wd * .75, 7.5), 1.2, 'cream', null, Math.PI);
  for (const s of [-1, 1]) F.put('wood', 'box', 0x4a2a18, s * (wd / 2 - .7), 5.0, 0, .14, 1.3, .14, 0, 0, s * .8);
}
function archOnRoad(r, tx, tz, text, wd) {
  const S = r.samples; let bi = 0, bd = 1e9;
  S.forEach((p, i) => { const d = Math.hypot(p.x - tx, p.z - tz); if (d < bd) { bd = d; bi = i; } });
  const a = S[Math.max(0, bi - 1)], b = S[Math.min(S.length - 1, bi + 1)];
  townArch(S[bi].x, S[bi].z, Math.atan2(a.x - b.x, a.z - b.z), text, wd);
}
function boardSign(x, z, ry, text, style) { // placa sobre dois postes, legível dos dois lados
  const P = new Frame(B, x, groundY(x, z), z, ry);
  for (const s of [-1, 1]) { P.wood(0x4a2a18, s * 1.6, 1.3, 0, .2, 2.6, .2); const p = P.world(s * 1.6, 0, 0); addWallC(p.x, p.z, .13, 2.6); }
  P.wood(0x5a3a22, 0, 2.2, 0, 3.8, .9, .1);
  addSign(P, text, 0, 2.2, .06, 3.5, .8, style); addSign(P, text, 0, 2.2, -.06, 3.5, .8, style, null, Math.PI);
}
function signpost(x, z) {
  const F = new Frame(B, x, groundY(x, z), z, 0);
  F.wood(0x4a2a18, 0, 1.6, 0, .18, 3.2, .18); addWallC(x, z, .15, 3);
  const list = [['Porto Sereno', -65, -65], ['Serra Branca', 95, 95], ['San Isidro', 95, -95], ['Mina Funda', -95, 95]];
  list.forEach(([n, tx, tz], i) => {
    const dx = tx - x, dz = tz - z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, ry = Math.atan2(-uz, ux);
    const G = new Frame(B, x + ux * .85, F.y, z + uz * .85, ry);
    G.wood(0x8a6a4a, 0, 2.7 - i * .32, 0, 1.6, .26, .05);
    addSign(G, n.toUpperCase(), 0, 2.7 - i * .32, .03, 1.5, .22, 'cream', null);
    addSign(G, n.toUpperCase(), 0, 2.7 - i * .32, -.03, 1.5, .22, 'cream', null, Math.PI);
  });
}
function chapel(x, z, ry, col = 0xd8d0c0) {
  const F = new Frame(B, x, 0, z, ry), w = 7, d = 10, h = 5;
  F.box(col, 0, h / 2, 0, w, h, d, { uv: 3 }); gable(F, 'wood', 0x5a4a40, 0, h, 0, w + .4, d + .4, 2.8);
  F.box(col, 0, 4.5, d / 2 + 1.2, 2.6, 9, 2.6, { uv: 3 }); F.put('wood', 'cone:4', 0x4a3a34, 0, 10.6, d / 2 + 1.2, 3.6, 3.2, 3.6, 0, Math.PI / 4, 0);
  F.box(0xb08a30, 0, 7.8, d / 2 + 2.52, .7, .9, .06, { ao: false }); F.box(0x2a2a2a, 0, 7.8, d / 2 + 2.55, .9, 1.1, .02, { ao: false });
  F.box(0xe8e0d0, 0, 12.7, d / 2 + 1.2, .12, 1.2, .12, { ao: false }); F.box(0xe8e0d0, 0, 12.9, d / 2 + 1.2, .6, .12, .12, { ao: false });
  F.wood(0x4a2a18, 0, 1.3, d / 2 + 2.52, 1.4, 2.6, .06);
  for (const s of [-1, 1]) F.glow(0xffc070, s * (w / 2 + .03), 2.6, 0, .05, 1.6, .8);
  const r = F.aabb(0, 0, w, d); addWall(r[0], r[1], r[2], r[3], 7, null, 'b'); const r2 = F.aabb(0, d / 2 + 1.2, 2.6, 2.6); addWall(r2[0], r2[1], r2[2], r2[3], 12, null, 'b');
  MAPRECTS.push([r[0], r[1], r[2], r[3], 0]);
}
function cabin(x, z, ry) { // cabana de toras com neve
  const F = new Frame(B, x, groundY(x, z), z, ry), w = 7, d = 6, n = 8;
  for (let i = 0; i < n; i++) {
    const y = .18 + i * .34;
    for (const s of [-1, 1]) { F.put('wood', 'cyl:0.5:0.5:7', 0x6b4a30, 0, y, s * d / 2, .36, w + .5, .36, 0, 0, HP); F.put('wood', 'cyl:0.5:0.5:7', 0x5e4029, s * w / 2, y + .17, 0, .36, d + .5, .36, HP, 0, 0); }
  }
  const h = n * .34;
  gable(F, 'wood', 0x5e4029, 0, h, 0, d + .6, w + .8, 2.2, { ao: false }, true);
  snowSlabs(F, h, (d + .6) / 2, 2.2, w + 1.0);
  F.wood(0x3a2416, 0, 1.0, d / 2 + .2, 1.1, 2.0, .06);
  F.glow(0xffc070, 1.9, 1.4, d / 2 + .2, .9, .8, .05);
  F.box(0x777777, -w / 2 + .6, h + 1.4, -1, .7, 2.4, .7); SMOKERS.push(F.world(-w / 2 + .6, h + 2.7, -1));
  const r = F.aabb(0, 0, w + .5, d + .5); addWall(r[0], r[1], r[2], r[3], h + 2, null, 'b'); MAPRECTS.push([r[0], r[1], r[2], r[3], 0]);
}
function adobeHouse(x, z, col, ry) {
  const F = new Frame(B, x, 0, z, ry), w = 8, d = 7, h = 3.6;
  F.box(col, 0, h / 2, 0, w, h, d, { uv: 3 });
  for (const s of [-1, 1]) { F.box(col, s * (w / 2 - .1), h + .3, 0, .22, .6, d, { uv: 3 }); F.box(col, 0, h + .3, s * (d / 2 - .1), w, .6, .22, { uv: 3 }); }
  for (let xx = -w / 2 + .6; xx < w / 2; xx += 1.2) F.put('wood', 'cyl:0.5:0.5:6', 0x5a3a22, xx, h - .3, d / 2 + .25, .2, .6, .2, HP, 0, 0);
  F.wood(0x2f6f8a, -1.2, 1.1, d / 2 + .03, 1.2, 2.2, .06);
  F.glow(0xffc070, 1.6, 1.7, d / 2 + .03, 1.0, .9, .04); for (const s of [-1, 1]) F.wood(0x2f6f8a, 1.6 + s * .75, 1.7, d / 2 + .05, .5, 1.0, .04);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) F.box(0xb3241a, -2.2 + k * .25, 2.6 - i * .2, d / 2 + .15, .1, .16, .1, { ao: false });
  F.put('plain', 'sph:8:6', 0xb0603a, 2.9, .35, d / 2 + .6, .6, .7, .6);
  const r = F.aabb(0, 0, w, d); addWall(r[0], r[1], r[2], r[3], h + .6, null, 'b'); MAPRECTS.push([r[0], r[1], r[2], r[3], 0]);
}
function tent(x, z, ry) {
  const F = new Frame(B, x, groundY(x, z), z, ry);
  F.put('plain', 'cyl:0.5:0.5:3', 0xcfc0a0, 0, 1.15, 0, 3.4 / .866, 4.2, 3.4 / .75, -HP, 0, 0, { uv: 1.5 });
  F.box(0x3a2a1a, 0, .8, 2.12, .9, 1.4, .04, { ao: false });
  F.wood(0x4a2a18, 0, 1.4, 2.25, .1, 2.8, .1); F.wood(0x4a2a18, 0, 1.4, -2.25, .1, 2.8, .1);
  const r = F.aabb(0, 0, 3, 4.2); addWall(r[0], r[1], r[2], r[3], 3); MAPRECTS.push([r[0], r[1], r[2], r[3], 0]);
}
function peak(x, z, hgt, rad, col, snow) {
  const F = new Frame(B, x, groundY(x, z) - 2, z, wrnd(0, TAU));
  const cone = (px, pz, h, r, tilt) => { // cone levemente inclinado; a capa de neve acompanha o pico
    const k = wrnd(.75, 1), c = -tilt * .6;
    F.put('plain', 'fcone:7', col, px, h / 2, pz, r * 2, h, r * 2 * k, tilt, 0, c, { ao: false, uv: 6 });
    if (snow) F.put('plain', 'fcone:7', 0xf2f6fa, px - Math.sin(c) * h * .3, h / 2 + Math.cos(c) * Math.cos(tilt) * h * .3, pz + Math.cos(c) * Math.sin(tilt) * h * .3, r * 2 * .42, h * .41, r * 2 * .42 * k, tilt, 0, c, { ao: false });
  };
  cone(0, 0, hgt, rad, 0);
  for (let k = 0; k < 2; k++) { const a = wrnd(0, TAU), d = rad * wrnd(.55, .8); cone(Math.cos(a) * d, Math.sin(a) * d, hgt * wrnd(.45, .68), rad * wrnd(.55, .75), wrnd(-.12, .12)); }
  addWallC(x, z, rad * .62, hgt);
}

/* ---------- cidades ---------- */
function townEncruzilhada() {
  const T = 'Encruzilhada'; TOWNS.push({ name: T, x: 0, z: 6, r: 40 });
  building({ x: -12, z: -6, ry: HP, w: 8, d: 8, sign: 'CORREIO', signStyle: 'blue', col: 0x8a5a36, boarded: true, town: T });
  building({ x: -12.5, z: 6, ry: HP, w: 9, d: 9, h: 6.4, floors: 2, sign: 'SALOON', signStyle: 'red', enter: 'BAR', col: 0xa8713f, col2: 0x9a6338, step: true, rail: true, town: T, shutters: 0x5a3a22, lampFront: true });
  building({ x: -12, z: 18, ry: HP, w: 8, d: 8, h: 6.4, floors: 2, sign: 'HOTEL', enter: 'HOTEL', col: 0x7d4a30, town: T });
  building({ x: 12, z: -6, ry: -HP, w: 8, d: 8, sign: 'ARMAZÉM', sub: 'SECOS E MOLHADOS', enter: 'ARMAZÉM', col: 0x96603a, town: T });
  building({ x: 12, z: 6, ry: -HP, w: 8, d: 8, sign: 'XERIFE', signStyle: 'dark', enter: 'XERIFE', col: 0x6f4630, rail: true, town: T, lampFront: true });
  barn(12.5, 19, -HP, 'ESTÁBULO');
  waterTower(-21, -17);
  townArch(0, -33, Math.PI, 'ENCRUZILHADA', 10.5);
  signpost(6.2, -27);
  const F = new Frame(B, 0, 0, 0, 0);
  trough(-4.9, -.3); trough(4.9, 12.2);
  for (const [x, z] of [[-5.2, -12.5], [5.2, -14], [-5.2, 25.5], [5.2, 29]]) lamp(x, z, x < 0 ? HP : -HP);
  wagon(8, 31, .5); wagon(-24, 8, 1.2);
  { const W = new Frame(B, -7, 0, 31, 0); W.put('plain', 'cyl:0.5:0.5:10', 0x8a7a6a, 0, .45, 0, 1.6, .9, 1.6); for (const s of [-1, 1]) W.wood(0x4a2a18, s * .75, 1.2, 0, .12, 1.6, .12); W.wood(0x4a2a18, 0, 2.0, 0, 1.7, .12, .12); W.put('wood', 'cone:4', 0x5a3a22, 0, 2.35, 0, 2.2, .7, 1.6, 0, Math.PI / 4, 0); addWallC(-7, 31, .8, 1); }
  for (const [x, z, y] of [[-6.4, -3.2, .2], [6.6, 2.6, .2], [-6, 12.6, 0], [6.4, -9.6, .2]]) barrel(F, x, y, z);
  CIVZONES.push({ town: T, x0: -4, x1: 4, z0: -24, z1: 36 });
}
function townPorto() {
  const T = 'Porto Sereno'; TOWNS.push({ name: T, x: -72, z: -58, r: 56 });
  building({ x: -65, z: -72, w: 12, d: 10, h: 5.2, fh: 1.6, sign: 'BANCO', sub: 'PORTO SERENO · 1871', signStyle: 'dark', enter: 'BANCO', col: 0x9a9288, col2: 0x8a8278, trim: 0xece4d4, town: T, columns: true, pd: 2.4 });
  building({ x: -45, z: -72, w: 12, d: 10, h: 6.4, floors: 2, sign: 'BAR', sub: 'BEBIDAS · JOGOS · MÚSICA', signStyle: 'red', enter: 'BAR', col: 0x8c3f30, col2: 0x7e382a, step: true, town: T, shutters: 0x3a1a12, rail: true, lampFront: true });
  building({ x: -87, z: -72, w: 12, d: 10, sign: 'ARMAZÉM', sub: 'FERRAGENS · MUNIÇÃO', enter: 'ARMAZÉM', col: 0xa98a5a, town: T });
  building({ x: -109, z: -72, w: 12, d: 10, h: 6.6, floors: 2, sign: 'HOTEL', sub: 'QUARTOS · BANHO QUENTE', enter: 'HOTEL', col: 0x5f6e78, col2: 0x56646d, town: T, shutters: 0x2f3a40 });
  building({ x: -76, z: -43, ry: Math.PI, w: 12, d: 10, sign: 'XERIFE', signStyle: 'dark', enter: 'XERIFE', col: 0x7a6a58, town: T, rail: true, lampFront: true });
  const bb = building({ x: -50, z: -43, ry: Math.PI, w: 12, d: 10, sign: 'BARBEARIA', enter: 'BARBEARIA', col: 0x6d3b3b, town: T });
  { const p = bb.F; p.put('plain', 'cyl:0.5:0.5:10', 0xf0f0f0, 2.0, 1.6, 5.9, .22, 1.6, .22); for (let i = 0; i < 5; i++) p.put('plain', 'cyl:0.5:0.5:10', 0xb81a1a, 2.0, 1.0 + i * .3, 5.9, .235, .1, .235, .2, 0, .2); }
  building({ x: -98, z: -43, ry: Math.PI, w: 8, d: 8, sign: 'TELÉGRAFO', signStyle: 'blue', col: 0x6b5a48, town: T });
  building({ x: -31, z: -43, ry: Math.PI, w: 8, d: 8, sign: 'FERRARIA', signStyle: 'dark', col: 0x5a4a40, town: T, boarded: false });
  chapel(-124, -45, Math.PI);
  for (const x of [-100, -64, -34]) lamp(x, -51.2, Math.PI);
  for (const x of [-118, -82, -46]) lamp(x, -63.8, 0);
  // cais, mureta e farol
  fenceLine([[-128, -81], [-57, -81]], 1.0); fenceLine([[-53, -81], [-26, -81]], 1.0);
  { const P = new Frame(B, -55, 0, -92.5, 0); P.wood(0x6b4426, 0, .38, 0, 3, .14, 23, { ao: false }); for (let z = -11; z <= 11; z += 3) for (const s of [-1, 1]) P.put('wood', 'cyl:0.5:0.5:6', 0x4a2a18, s * 1.4, -1.2, z, .25, 3.4, .25);
    addFloor(-56.5, -53.5, -104, -81, .45); crate(P, .7, .45, -6); barrel(P, -.8, .45, -9); barrel(P, -.6, .45, 8); }
  { const S = new Frame(B, -63, SEA_Y, -95, .15); S.wood(0x5a3a22, 0, .1, 0, 2.6, 1.0, 7); S.put('wood', 'cyl:0.5:0.5:3', 0x5a3a22, 0, .1, 4.2, 3.0, 1.4, 1.0, 0, 0, 0); S.wood(0x7a5232, 0, .62, 0, 2.3, .08, 6.6);
    S.put('wood', 'cyl:0.5:0.5:6', 0x4a2a18, 0, 4.2, .6, .18, 7.2, .18); S.box(0xeee6d4, .3, 4.6, .6, .05, 4.6, 3.0, { ao: false }); }
  { const L = new Frame(B, -22, Math.max(SEA_Y, groundY(-22, -86)), -86, 0); for (let k = 0; k < 7; k++) L.put('plain', 'rock:' + k, 0x7a6a60, Math.cos(k * .9) * 2.6, -.4, Math.sin(k * .9) * 2.6, 3.2, 2.6, 3.2, 0, k, 0);
    L.put('plain', 'cyl:0.38:0.5:12', 0xf2eee6, 0, 5.2, 0, 2.6, 9, 2.6); for (const y of [3, 6.5]) L.put('plain', 'cyl:0.39:0.44:12', 0xb3241a, 0, y, 0, 2.5, 1, 2.5);
    L.put('plain', 'cyl:0.5:0.5:12', 0x2a2a2a, 0, 9.9, 0, 2.4, .2, 2.4); L.glow(0xfff0b0, 0, 10.6, 0, 1.1, 1.2, 1.1); L.put('plain', 'cone:12', 0xb3241a, 0, 11.8, 0, 1.9, 1.2, 1.9);
    LAMPS.push([-22, L.y + 10.6, -86]); addWallC(-22, -86, 1.6, 12); }
  townArch(-27, -57.5, HP, 'PORTO SERENO', 12.5);
  trough(-38, -52.4, HP); trough(-92, -62.6, HP);
  CIVZONES.push({ town: T, x0: -118, x1: -34, z0: -63, z1: -52 });
}
function townSerra() {
  const T = 'Serra Branca'; TOWNS.push({ name: T, x: 95, z: 95, r: 42 });
  building({ x: 95, z: 101, ry: Math.PI, w: 12, d: 10, h: 4.6, fh: 1.6, sign: 'BAR DA NEVE', signStyle: 'green', enter: 'BAR', col: 0x6b4a34, town: T, snowRoof: true, lampFront: true });
  for (const [x, z, ry] of [[80, 84, HP], [110, 84, -HP], [77, 106, HP], [113, 106, -HP]]) cabin(x, z, ry);
  for (const [deg, hg] of [[-62, 34], [-25, 46], [10, 38], [45, 55], [80, 40], [112, 48], [142, 32]]) { const a = deg * Math.PI / 180; peak(95 + Math.cos(a) * 62, 95 + Math.sin(a) * 62, hg + 10, 19, 0x7a8798, true); }
  boardSign(69.5, 79.5, -2.36, 'SERRA BRANCA', 'green');
  CIVZONES.push({ town: T, x0: 86, x1: 104, z0: 80, z1: 92 });
}
function townSan() {
  const T = 'San Isidro'; TOWNS.push({ name: T, x: 95, z: -95, r: 40 });
  building({ x: 95, z: -110, w: 12, d: 10, h: 4.2, fh: 0, style: 'adobe', sign: 'CANTINA', signStyle: 'white', enter: 'BAR', col: 0xe3b981, town: T, pd: 3, lampFront: true });
  for (const [x, z, c, ry] of [[75, -91, 0xf0d7ac, HP], [75, -105, 0xd98c5f, HP], [115, -91, 0xe8c48a, -HP], [115, -105, 0xc9744a, -HP]]) adobeHouse(x, z, c, ry);
  { // igreja da missão
    const F = new Frame(B, 94, 0, -74, Math.PI), c = 0xf6ecd8;
    F.box(c, 0, 2.8, 0, 8, 5.6, 9, { uv: 3 }); F.box(c, 0, 6.3, 4.4, 4, 1.4, .4, { uv: 3 }); F.box(c, 0, 7.3, 4.4, 1.8, .9, .4, { uv: 3 });
    F.box(0xe8e0d0, 0, 8.2, 4.4, .14, 1.0, .14); F.box(0xe8e0d0, 0, 8.4, 4.4, .55, .12, .14);
    F.wood(0x4a2a18, 0, 1.4, 4.53, 1.8, 2.8, .08); F.put('plain', 'cyl:0.5:0.5:12', 0xffc070, 0, 4.4, 4.55, .9, .05, .9, HP, 0, 0, { ao: false });
    F.box(c, -5.2, 5, 2.9, 3, 10, 3, { uv: 3 }); F.put('plain', 'sph:12:8', 0x2f6f8a, -5.2, 10.2, 2.9, 2.8, 2.4, 2.8); F.box(0xe8e0d0, -5.2, 12, 2.9, .14, 1.4, .14); F.box(0xe8e0d0, -5.2, 12.2, 2.9, .7, .14, .14);
    F.put('plain', 'cyl:0.5:0.5:10', 0xb08a30, -5.2, 7.6, 4.42, .8, .9, .3, HP, 0, 0, { ao: false });
    const r = F.aabb(0, 0, 8, 9); addWall(r[0], r[1], r[2], r[3], 8, null, 'b'); const r2 = F.aabb(-5.2, 2.9, 3, 3); addWall(r2[0], r2[1], r2[2], r2[3], 10, null, 'b');
    MAPRECTS.push([r[0], r[1], r[2], r[3], 0]);
  }
  { const F = new Frame(B, 95, 0, -93, 0); F.put('plain', 'cyl:0.5:0.5:16', 0xbfae92, 0, .4, 0, 6, .8, 6); F.put('plain', 'cyl:0.5:0.5:10', 0xbfae92, 0, 1.6, 0, .6, 2.4, .6); F.put('plain', 'cyl:0.5:0.5:12', 0xbfae92, 0, 2.6, 0, 1.6, .2, 1.6); addWallC(95, -93, 3.1, .9); }
  for (const [x, c] of [[83, 0xb3241a], [107, 0x2f6f8a]]) { const F = new Frame(B, x, 0, -81, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) F.wood(0x4a2a18, a * 1.2, 1.2, b * .8, .1, 2.4, .1); F.put('plain', 'box', c, 0, 2.45, 0, 2.8, .08, 2.0, .12, 0, 0, { ao: false }); F.wood(0x7a5232, 0, .85, .6, 2.4, .1, .6); for (let i = 0; i < 5; i++) F.put('plain', 'sph:6:4', pick([0xd84a1a, 0xe8b02a, 0x6a9a3a]), -.9 + i * .45, 1.0, .6, .3, .25, .3); const r = F.aabb(0, 0, 2.6, 1.8); addWall(r[0], r[1], r[2], r[3], 1); }
  archOnRoad(ROADS[2], 67, -77, 'SAN ISIDRO', 9);
  CIVZONES.push({ town: T, x0: 83, x1: 107, z0: -102, z1: -84 });
}
function townMina() {
  const T = 'Mina Funda'; TOWNS.push({ name: T, x: -95, z: 95, r: 40 });
  building({ x: -95, z: 91, ry: Math.PI, w: 12, d: 10, sign: 'TAVERNA DA MINA', signStyle: 'dark', enter: 'BAR', col: 0x5a4638, town: T, lampFront: true });
  for (const [x, z, ry] of [[-112, 81, .2], [-112, 95, -.1], [-78, 81, -.2], [-78, 95, .1]]) tent(x, z, ry);
  { const F = new Frame(B, -95, groundY(-95, 119), 119, 0);
    F.box(0x0c0806, 0, 2, -.2, 5, 4, 1.4, { ao: false }); for (const s of [-1, 1]) F.wood(0x6b4426, s * 2.8, 2.2, .3, .6, 4.4, .6); F.wood(0x6b4426, 0, 4.5, .3, 6.6, .6, .8);
    addSign(F, 'MINA FUNDA', 0, 5.2, .75, 3.6, .7, 'dark');
    for (const s of [-1, 1]) F.put('plain', 'rock:' + (s + 3), 0x6a5a50, s * 5, 1.5, 0, 5, 5, 4);
    for (const dx of [-1, 1]) F.box(0x2c3036, dx, .12, -9, .15, .15, 18, { ao: false }); for (let z = -17.5; z < 0; z += 1.4) F.wood(0x4a2a18, 0, .06, z, 2.8, .08, .4, { ao: false });
    F.box(0x3a3a40, 0, 1, -12, 2, 1.2, 2.4); F.put('plain', 'dod', 0xffc928, 0, 1.75, -12, 1.4, 1.1, 1.6, 0, 0, 0, { ao: false });
    for (const s of [-1, 1]) F.put('plain', 'tor:0.12:5:10', 0x222222, s * 1.05, .45, -12, .8, .8, .8, 0, HP, 0);
    { const r = F.aabb(0, 0, 6, 2.6); addWall(r[0], r[1], r[2], r[3], 5); const c = F.aabb(0, -12, 2.4, 2.8); addWall(c[0], c[1], c[2], c[3], 1.4, null, 'prop'); }
    for (const s of [-1, 1]) { const p = F.world(s * 2.8, 3.6, .8); LAMPS.push([p.x, p.y, p.z]); F.glow(0xffd28a, s * 2.8, 3.6, .8, .2, .25, .2); }
    MINE.copy(F.world(0, 0, -1.2));
  }
  for (const dx of [-14, 0, 14]) peak(-95 + dx, 140, 34 + Math.abs(dx), 13, 0x5c4a40, false);
  for (let i = 0; i < 6; i++) { const F = new Frame(B, -82 + wrnd(-3, 3), 0, 106 + wrnd(-3, 3), 0); F.put('plain', 'rock:' + i, 0x8a8078, 0, .5, 0, 2.2, 1.6, 2.2); }
  waterTower(-78, 110);
  boardSign(-80, 77.5, 1.79, 'MINA FUNDA', 'cream');
  CIVZONES.push({ town: T, x0: -106, x1: -84, z0: 70, z1: 82 });
}

/* ---------- esconderijos das missões: acampamento do bando e rancho queimado ---------- */
const CAMPS = {};
function campfire(x, z) {
  const F = new Frame(B, x, groundY(x, z), z, 0);
  for (let k = 0; k < 9; k++) { const a = k * TAU / 9; F.put('plain', 'rock:' + k, 0x6a625a, Math.cos(a) * .62, .08, Math.sin(a) * .62, .32, .22, .32, 0, k, 0); }
  for (let k = 0; k < 3; k++) F.put('wood', 'cyl:0.5:0.5:6', 0x3a2416, 0, .16, 0, .14, 1.1, .14, HP, k * 1.05, .25);
  F.glow(0xff9a40, 0, .22, 0, .45, .14, .45);
  SMOKERS.push(new V3(x, groundY(x, z) + .6, z)); LAMPS.push([x, groundY(x, z) + .5, z]);
}
function rockOutcrop(x, z, s = 1, seed = 0) {
  const F = new Frame(B, x, groundY(x, z) - .3, z, seed);
  F.put('plain', 'rock:' + (seed % 7), 0x9a6a4e, 0, s * .9, 0, s * 2.8, s * 2.3, s * 2.4, 0, seed, 0);
  F.put('plain', 'rock:' + ((seed + 3) % 7), 0x8a5a42, s * 1.3, s * .5, s * .6, s * 1.6, s * 1.3, s * 1.5, 0, seed * 2, 0);
  addWallC(x, z, s * 1.25, s * 2.1, 'rock');
}
function campBando(x, z) {
  CAMPS.bando = { name: 'Acampamento do Cânion', x, z, r: 16 };
  tent(x - 6, z + 4, .3); tent(x + 5.5, z + 5.5, -.4); wagon(x - 2, z - 7.5, 1.2); campfire(x, z);
  const F = new Frame(B, x, 0, z, 0), at = (dx, dz) => groundY(x + dx, z + dz);
  for (const [dx, dz, c] of [[4, -3, 0], [4.7, -2.3, 1], [-5, -2, 1], [7.5, -6, 0], [-8.5, -5, 0], [1.5, 6.5, 1]]) c ? barrel(F, dx, at(dx, dz), dz) : crate(F, dx, at(dx, dz), dz, .85);
  crate(F, 7.5, at(7.5, -6) + .85, -6, .6);
  rockOutcrop(x + 11, z + 1, 1.1, 1); rockOutcrop(x - 12, z + 7, 1.2, 4); rockOutcrop(x + 2, z + 12, 1, 6); rockOutcrop(x - 4, z - 14, .9, 2);
  for (const [dx, dz] of [[-1.2, 1], [1.3, .9], [0, -1.4]]) F.put('wood', 'cyl:0.5:0.5:6', 0x5a3a22, dx, at(dx, dz) + .22, dz, .36, .44, .36); // tocos para sentar
}
function campRancho(x, z) {
  CAMPS.rancho = { name: 'Rancho Queimado', x, z, r: 18 };
  const F = new Frame(B, x, groundY(x, z), z, 0), burnt = 0x2a1e18, char = 0x3a2a20, w = 8, d = 6, h = 3;
  // casa queimada: paredes quebradas, vigas tortas, chaminé de pedra em pé
  const wall = (cx, cz, ww, dd, hh) => { F.wood(burnt, cx, hh / 2, cz, ww, hh, dd); const r = F.aabb(cx, cz, ww, dd); addWall(r[0], r[1], r[2], r[3], hh, null, 'b'); };
  wall(-w / 2 + .12, 0, .24, d, h * .9); wall(0, -d / 2 + .12, w, .24, h * .7); wall(w / 2 - .12, -1.2, .24, d - 2.4, h * .5);
  wall(-2.5, d / 2 - .12, 3, .24, h * .8); wall(2.9, d / 2 - .12, 2.2, .24, 1.2);
  for (const [bx, by, rz] of [[-2, h * .8, .25], [0, h * .65, -.3], [2.2, h * .5, .5]]) F.put('wood', 'box', char, bx, by, 0, .22, .22, d + .4, rz * .4, 0, rz, { ao: false });
  F.box(0x6a625a, -w / 2 - .5, 3.2, -1.5, 1.2, 6.4, 1.2, { uv: 2 }); { const p = F.world(-w / 2 - .5, 0, -1.5); addWallC(p.x, p.z, .65, 6.4, 'b'); }
  F.box(0x1a1410, 0, .05, 0, w - .5, .1, d - .5, { ao: false });
  for (let k = 0; k < 6; k++) F.put('wood', 'box', char, wrnd(-3, 3), .15, wrnd(-2, 2), .2, .2, wrnd(1.2, 2.6), 0, wrnd(0, TAU), wrnd(-.2, .2));
  { const r = F.aabb(0, 0, w, d); MAPRECTS.push([r[0], r[1], r[2], r[3], 0]); }
  // celeiro em pé, curral e carroças
  barn(x + 16, z - 6, -HP, 'RANCHO');
  fenceLine([[x - 14, z + 8], [x - 14, z + 20], [x - 2, z + 20]], 1.2, 0x4a3a2c);
  wagon(x + 6, z + 9, -.7); wagon(x - 9, z - 7, .4);
  const G = new Frame(B, x, 0, z, 0), at = (dx, dz) => groundY(x + dx, z + dz);
  for (const [dx, dz, c] of [[9, 2, 0], [9.8, 2.8, 1], [-8, 3, 0], [-7, -12, 1], [3, -9, 0], [12, -12, 0], [-11, 13, 1]]) c ? barrel(G, dx, at(dx, dz), dz) : crate(G, dx, at(dx, dz), dz, .9);
  trough(x + 2, z + 14, HP); rockOutcrop(x - 18, z - 3, 1.2, 3); rockOutcrop(x + 4, z - 17, 1, 5);
  campfire(x + 3, z + 4);
}
function camps() { campBando(58, -18); campRancho(-58, 24); }

/* ---------- estradas (faixas texturizadas que seguem o terreno) e postes de telégrafo ---------- */
function buildRoads() {
  const tex = canvasTex(64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(170,118,80,0)'); g.addColorStop(.18, 'rgba(176,124,84,.85)'); g.addColorStop(.5, 'rgba(190,140,98,.95)'); g.addColorStop(.82, 'rgba(176,124,84,.85)'); g.addColorStop(1, 'rgba(170,118,80,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const x of [18, 46]) { c.fillStyle = 'rgba(110,70,45,.35)'; c.fillRect(x - 3, 0, 6, h); }
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '90,55,35' : '230,190,150'},.25)`; c.fillRect(8 + Math.random() * 48, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 3); }
  });
  const pos = [], uv = [], nor = [], idx = [];
  for (const r of ROADS) {
    const S = r.samples; let along = 0; const base = pos.length / 3;
    for (let i = 0; i < S.length; i++) {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      if (i) along += S[i].distanceTo(S[i - 1]);
      for (const s of [-1, 1]) { const x = S[i].x + nx * s * r.w * .6, z = S[i].z + nz * s * r.w * .6; pos.push(x, groundY(x, z) + .06, z); uv.push(s < 0 ? 0 : 1, along / 6); nor.push(0, 1, 0); }
      if (i) { const k = base + i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  m.receiveShadow = true; m.renderOrder = -1; scene.add(m);
  // postes de telégrafo com fios
  const wires = [];
  for (const r of ROADS.slice(0, 4)) {
    let last = null; const S = r.samples;
    for (let i = 4; i < S.length; i += 9) {
      const a = S[i - 1], b = S[Math.min(S.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, x = S[i].x - dz / L * 5.2, z = S[i].z + dx / L * 5.2;
      if (TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.r - 2)) { last = null; continue; }
      const y = groundY(x, z), F = new Frame(B, x, y, z, Math.atan2(dx, dz));
      F.put('wood', 'cyl:0.42:0.5:6', 0x5a4030, 0, 3.6, 0, .24, 7.2, .24); F.wood(0x5a4030, 0, 6.6, 0, 1.7, .12, .12);
      for (const s of [-.7, 0, .7]) F.put('plain', 'cyl:0.5:0.5:6', 0xdfe8e8, s, 6.75, 0, .08, .16, .08, 0, 0, 0, { ao: false });
      addWallC(x, z, .14, 7);
      const tops = [-.7, 0, .7].map(s => F.world(s, 6.82, 0));
      if (last) for (let k = 0; k < 3; k++) { const p0 = last[k], p1 = tops[k]; for (let j = 0; j < 6; j++) { const t0 = j / 6, t1 = (j + 1) / 6, sag = t => Math.sin(t * Math.PI) * .45; wires.push(lerp(p0.x, p1.x, t0), lerp(p0.y, p1.y, t0) - sag(t0), lerp(p0.z, p1.z, t0), lerp(p0.x, p1.x, t1), lerp(p0.y, p1.y, t1) - sag(t1), lerp(p0.z, p1.z, t1)); } }
      last = tops;
    }
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x1a1410, transparent: true, opacity: .7 })));
}

/* ---------- vegetação, pedras, mesas ---------- */
// material próprio para instâncias (todas com cor por instância): o r128 não troca de programa
// entre InstancedMesh com e sem instanceColor que dividem o mesmo material
const IMAT = MAT.plain.clone();
function protoGeo(build) { const b = new Batch(); build(new Frame(() => b, 0, 0, 0, 0)); return b.geometry(); }
function instanced(geo, mat, list, cast, cell = 150) {
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const groups = new Map(), o = new THREE.Object3D(), c = new THREE.Color(), out = [];
  for (const it of list) { const k = Math.floor(it[0] / cell) + ',' + Math.floor(it[2] / cell); (groups.get(k) || groups.set(k, []).get(k)).push(it); }
  for (const g of groups.values()) {
    const gg = new THREE.BufferGeometry(); for (const n in geo.attributes) gg.setAttribute(n, geo.attributes[n]); if (geo.index) gg.setIndex(geo.index);
    const ctr = new V3(); let sMax = 0; for (const it of g) { ctr.x += it[0]; ctr.y += it[1]; ctr.z += it[2]; sMax = Math.max(sMax, it[4]); } ctr.divideScalar(g.length);
    let r = 0; for (const it of g) r = Math.max(r, Math.hypot(it[0] - ctr.x, it[1] - ctr.y, it[2] - ctr.z));
    gg.boundingSphere = new THREE.Sphere(ctr.clone().add(geo.boundingSphere.center), r + geo.boundingSphere.radius * sMax);
    const m = new THREE.InstancedMesh(gg, mat, g.length);
    g.forEach(([x, y, z, ry, s, t], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(t === undefined ? 1 : t)); });
    m.castShadow = cast; m.receiveShadow = true; scene.add(m); out.push(m);
  }
  return out;
}
const inForest = (x, z, pad = 0) => REGIONS.forest.some(([a, b]) => Math.hypot(x - a, z - b) < 36 + pad);
const inSnow = (x, z) => Math.hypot(x - 95, z - 95) < 78;
function freeSpot(x, z, m = 6) {
  if (Math.abs(x) > 250 || Math.abs(z) > 250) return false;
  if (flatMask(x, z) < .5 || roadDist(x, z) < m || seaMask(x, z) > .02) return false;
  if (groundY(x, z) > 30) return false;
  nearWalls(x, z, 2, _nw); return _nw.length === 0;
}
let GRASS = null;
const WIND = { value: 0 };
function vegetation() {
  const pineGeo = protoGeo(F => { F.put('plain', 'cyl:0.4:0.5:6', 0x4a2f1c, 0, 1.4, 0, .5, 2.8, .5); for (const [y, s, c] of [[2.9, 4.4, 0x244a30], [4.7, 3.4, 0x2d5636], [6.3, 2.4, 0x35663c]]) F.put('plain', 'cone:8', c, 0, y, 0, s, 3.6, s); });
  const snowPineGeo = protoGeo(F => { F.put('plain', 'cyl:0.4:0.5:6', 0x4a2f1c, 0, 1.4, 0, .5, 2.8, .5); for (const [y, s, c] of [[2.9, 4.4, 0x244a30], [4.7, 3.4, 0x2d5636], [6.3, 2.4, 0x35663c]]) { F.put('plain', 'cone:8', c, 0, y, 0, s, 3.6, s); F.put('plain', 'cone:8', 0xf4f8fc, 0, y + .75, 0, s * .62, 2.1, s * .62, 0, 0, 0, { ao: false }); } });
  const sagGeo = protoGeo(F => {
    F.put('plain', 'cyl:0.5:0.5:7', 0x4f7a3f, 0, 2.1, 0, .62, 4.2, .62); F.put('plain', 'sph:7:3', 0x4f7a3f, 0, 4.2, 0, .62, .5, .62);
    F.put('plain', 'cyl:0.5:0.5:6', 0x4a7339, .5, 1.9, 0, .4, .7, .4, 0, 0, HP); F.put('plain', 'cyl:0.5:0.5:6', 0x4a7339, .82, 2.6, 0, .4, 1.5, .4); F.put('plain', 'sph:6:3', 0x4a7339, .82, 3.35, 0, .4, .3, .4);
    F.put('plain', 'cyl:0.5:0.5:6', 0x4a7339, -.45, 2.7, 0, .38, .6, .38, 0, 0, HP); F.put('plain', 'cyl:0.5:0.5:6', 0x4a7339, -.74, 3.15, 0, .38, 1.0, .38); F.put('plain', 'sph:6:3', 0x4a7339, -.74, 3.65, 0, .38, .3, .38);
  });
  const bushGeo = protoGeo(F => { for (let i = 0; i < 3; i++) F.put('plain', 'ico:0', i % 2 ? 0x9a9a68 : 0x83885a, Math.cos(i * 2.1) * .3, .35 + (i % 2) * .15, Math.sin(i * 2.1) * .3, 1 - i * .1, .75, 1 - i * .1); });
  const pearGeo = protoGeo(F => { for (let i = 0; i < 6; i++) F.put('plain', 'ico:0', 0x5f8a44, Math.cos(i * 2.3) * .3, .35 + (i % 3) * .3, Math.sin(i * 2.3) * .25, .55, .62, .16, 0, i * .9, Math.cos(i) * .4); });
  const pines = [], snowy = [], sags = [], bushes = [], pears = [];
  for (const [cx, cz] of REGIONS.forest) for (let i = 0; i < 135; i++) {
    const a = wrnd(0, TAU), q = Math.sqrt(wr()) * 34, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q;
    if (roadDist(x, z) < 4 || Math.abs(x) > 240 || Math.abs(z) > 240) continue;
    const s = wrnd(.8, 1.4); pines.push([x, groundY(x, z), z, wrnd(0, TAU), s, wrnd(.8, 1.1)]); addWallC(x, z, .35, 6);
  }
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, x = 95 + Math.cos(a) * 29, z = 95 + Math.sin(a) * 29; if (z < 76 || roadDist(x, z) < 4) continue; snowy.push([x, groundY(x, z), z, wrnd(0, TAU), wrnd(.9, 1.3), 1]); addWallC(x, z, .35, 6); }
  for (let i = 0; i < 70; i++) { const a = wrnd(0, TAU), r = wrnd(36, 52), x = 95 + Math.cos(a) * r, z = 95 + Math.sin(a) * r; if (roadDist(x, z) < 5 || groundY(x, z) > 9) continue; snowy.push([x, groundY(x, z), z, wrnd(0, TAU), wrnd(.8, 1.4), wrnd(.85, 1.05)]); addWallC(x, z, .35, 6); }
  for (let i = 0; i < 2600 && sags.length < 170; i++) { const x = wrnd(-235, 235), z = wrnd(-235, 235); if (!freeSpot(x, z, 7) || inForest(x, z, 4) || inSnow(x, z)) continue; sags.push([x, groundY(x, z) - .1, z, wrnd(0, TAU), wrnd(.75, 1.35), wrnd(.85, 1.1)]); addWallC(x, z, .35, 4); }
  for (let i = 0; i < 3000 && bushes.length < 340; i++) { const x = wrnd(-240, 240), z = wrnd(-240, 240); if (!freeSpot(x, z, 3.5) || inSnow(x, z)) continue; bushes.push([x, groundY(x, z) - .05, z, wrnd(0, TAU), wrnd(.6, 1.3), wrnd(.8, 1.15)]); }
  for (let i = 0; i < 2000 && pears.length < 130; i++) { const x = wrnd(-230, 230), z = wrnd(-230, 230); if (!freeSpot(x, z, 4) || inForest(x, z) || inSnow(x, z)) continue; pears.push([x, groundY(x, z), z, wrnd(0, TAU), wrnd(.7, 1.3), wrnd(.85, 1.1)]); }
  instanced(pineGeo, IMAT, pines, true); instanced(snowPineGeo, IMAT, snowy, true); instanced(sagGeo, IMAT, sags, true);
  instanced(bushGeo, IMAT, bushes, false); instanced(pearGeo, IMAT, pears, false);
  // pedras e árvores secas (estáticas, mescladas)
  for (let i = 0, n = 0; i < 3000 && n < 170; i++) {
    const x = wrnd(-245, 245), z = wrnd(-245, 245); if (!freeSpot(x, z, 4) || inSnow(x, z) && wr() < .6) continue; n++;
    const big = wr() < .18, s = big ? wrnd(2.5, 5.5) : wrnd(.5, 1.8), F = new Frame(B, x, groundY(x, z), z, wrnd(0, TAU));
    F.put('plain', 'rock:' + (i % 8), pick([0x8c4a30, 0x9a5a3a, 0x7a4430, 0xa0684a]), 0, s * .28, 0, s, s * wrnd(.6, 1), s * wrnd(.8, 1.2), 0, 0, 0, { uv: 3 });
    if (big) { addWallC(x, z, s * .4, s * .7); if (wr() < .5) F.put('plain', 'rock:' + ((i + 3) % 8), 0x8c4a30, s * .55, s * .12, s * .2, s * .45, s * .35, s * .5); }
  }
  for (let i = 0, n = 0; i < 600 && n < 40; i++) { const x = wrnd(-220, 220), z = wrnd(-220, 220); if (!freeSpot(x, z, 5) || inSnow(x, z) || inForest(x, z)) continue; n++;
    const F = new Frame(B, x, groundY(x, z), z, wrnd(0, TAU)), c = 0x6a5a4c; F.put('plain', 'cyl:0.35:0.5:6', c, 0, 1.4, 0, .35, 2.8, .35);
    for (let k = 0; k < 4; k++) F.put('plain', 'cyl:0.3:0.5:5', c, Math.cos(k * 1.6) * .3, 2.2 + k * .25, Math.sin(k * 1.6) * .3, .14, 1.6, .14, Math.sin(k * 1.6) * .9, 0, -Math.cos(k * 1.6) * .9);
    addWallC(x, z, .22, 3); }
  for (let i = 0, n = 0; i < 400 && n < 16; i++) { const x = wrnd(-200, 200), z = wrnd(-200, 200); if (!freeSpot(x, z, 3) || inSnow(x, z)) continue; n++; // crânios de boi
    const F = new Frame(B, x, groundY(x, z), z, wrnd(0, TAU)); F.box(0xeee6d6, 0, .12, 0, .3, .22, .45); for (const s of [-1, 1]) F.put('plain', 'cone:5', 0xeee6d6, s * .32, .2, -.1, .1, .55, .1, 0, 0, -s * 1.2); }
  // capim seco instanciado, balançando ao vento
  const gtex = canvasTex(128, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const x = 14 + Math.random() * 100, top = 2 + Math.random() * 40 * (1 - Math.abs(x - 64) / 80), bend = (Math.random() - .5) * 26, g = c.createLinearGradient(0, h, 0, top);
      const r = 196 + Math.random() * 40 | 0, gg = 168 + Math.random() * 36 | 0, b = 96 + Math.random() * 40 | 0;
      g.addColorStop(0, `rgb(${r * .55 | 0},${gg * .5 | 0},${b * .45 | 0})`); g.addColorStop(1, `rgb(${r},${gg},${b})`);
      c.strokeStyle = g; c.lineWidth = .8 + Math.random() * 1.3; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + bend * .2, (h + top) / 2, x + bend, top); c.stroke();
    }
  });
  gtex.wrapS = gtex.wrapT = THREE.ClampToEdgeWrapping;
  const gg = (() => { const p = [], u = [], n = [], idx = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, cx = Math.cos(a) * .5, cz = Math.sin(a) * .5, b = p.length / 3; p.push(-cx, 0, -cz, cx, 0, cz, cx, .5, cz, -cx, .5, -cz); u.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) n.push(0, 1, 0); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(idx); return g; })();
  const gmat = new THREE.MeshLambertMaterial({ map: gtex, alphaTest: .45, side: THREE.DoubleSide });
  gmat.onBeforeCompile = sh => { sh.uniforms.uTime = WIND; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
    #else
      vec3 ip = vec3(0.0);
    #endif
    float sw = position.y * position.y * 2.2;
    transformed.x += sin(uTime * 1.9 + ip.x * .17 + ip.z * .11) * .16 * sw;
    transformed.z += cos(uTime * 1.4 + ip.z * .13) * .08 * sw;`); };
  const grass = [];
  for (let i = 0; i < 14000 && grass.length < 4200; i++) {
    const x = wrnd(-200, 200), z = wrnd(-200, 200), fm = flatMask(x, z);
    if (seaMask(x, z) > .01 || inSnow(x, z) || roadDist(x, z) < 1.5 || groundY(x, z) > 12 || TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.r * .8)) continue;
    const g = fbm(x * .02 - 7, z * .02 + 3, 3); if (wr() > sstep(.4, .65, g) * .9 + .1 || (fm < .3 && wr() < .7)) continue;
    nearWalls(x, z, .5, _nw); if (_nw.some(w => x > w.x0 - .3 && x < w.x1 + .3 && z > w.z0 - .3 && z < w.z1 + .3)) continue;
    grass.push([x, groundY(x, z) - .03, z, wrnd(0, TAU), wrnd(.7, 1.5), wrnd(.75, 1.15)]);
  }
  GRASS = instanced(gg, gmat, grass, false, 100);
}
function mesas() {
  const farB = new Batch(); const FB = (x, y, z, ry) => new Frame(() => farB, x, y, z, ry);
  for (let i = 0; i < 46; i++) {
    const a = wrnd(0, TAU), r = wrnd(270, 600), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - 120, z - 160) < 160) continue;
    const H = wrnd(28, 80), R = wrnd(16, 52) * (wr() < .35 ? .45 : 1), n = 7 + (wr() * 3 | 0), F = FB(x, groundY(x, z) - 3, z, wrnd(0, TAU)), col = pick([0xc9875a, 0xb8703f, 0xd29a64]);
    F.put('strata', `fcyl:0.36:0.5:${n}`, col, 0, H * .17, 0, R * 2.7, H * .34, R * 2.7, 0, 0, 0, { ao: false, uv: 18 });
    F.put('strata', `fcyl:0.47:0.5:${n}`, col, 0, H * .62, 0, R * 1.9, H * .6, R * 1.9, 0, 0, 0, { ao: false, uv: 18 });
    F.put('strata', `fcyl:0.5:0.5:${n}`, 0xa85a36, 0, H * .935, 0, R * 1.98, H * .07, R * 1.98, 0, 0, 0, { ao: false, uv: 18 });
  }
  const mtB = new Batch(); const MB = (x, y, z, ry) => new Frame(() => mtB, x, y, z, ry);
  for (const [x, z, h] of [[40, 262, 95], [105, 246, 120], [170, 212, 90], [228, 128, 105], [-30, 272, 80], [256, 40, 70], [150, 300, 130]]) {
    const F = MB(x, groundY(x, z) - 5, z, wrnd(0, TAU));
    F.put('plain', 'fcone:8', 0x8f96a6, 0, h / 2, 0, h * 1.3, h, h * 1.1, 0, 0, 0, { ao: false, uv: 24 });
    F.put('plain', 'fcone:8', 0xf4f8fc, 0, h * .82, 0, h * 1.3 * .385, h * .38, h * 1.1 * .385, 0, 0, 0, { ao: false, uv: 24 });
    for (const s of [-1, 1]) { F.put('plain', 'fcone:7', 0x858c9c, s * h * .55, h * .3, h * .1, h * .8, h * .6, h * .7, 0, 0, 0, { ao: false, uv: 24 }); F.put('plain', 'fcone:7', 0xf4f8fc, s * h * .55, h * .49, h * .1, h * .8 * .37, h * .23, h * .7 * .37, 0, 0, 0, { ao: false }); }
  }
  for (const [b, mat] of [[farB, MAT.strata], [mtB, MAT.plain]]) { const m = b.mesh(mat, false, false); m.frustumCulled = false; scene.add(m); }
}

/* ---------- água ---------- */
let WATER = null;
function buildWater() {
  const nrm = canvasTex(128, 128, (c, w, h) => {
    const hgt = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hgt[y * w + x] = Math.sin(x / w * TAU * 3 + Math.sin(y / h * TAU * 2) * 1.5) * .5 + Math.sin(y / h * TAU * 5 + x / w * TAU) * .3 + Math.random() * .08;
    const img = c.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const hx = hgt[y * w + (x + 1) % w] - hgt[y * w + (x + w - 1) % w], hy = hgt[((y + 1) % h) * w + x] - hgt[((y + h - 1) % h) * w + x], l = Math.hypot(hx, hy, .5), i = (y * w + x) * 4; d[i] = (-hx / l * .5 + .5) * 255; d[i + 1] = (-hy / l * .5 + .5) * 255; d[i + 2] = (.5 / l * .5 + .5) * 255; d[i + 3] = 255; }
    c.putImageData(img, 0, 0);
  }, false);
  nrm.repeat.set(30, 16);
  const mat = new THREE.MeshPhongMaterial({ color: lin(0x2a5a68), specular: lin(0x8a7a60), shininess: 70, normalMap: nrm, normalScale: new THREE.Vector2(.45, .45), transparent: true, opacity: .88 });
  const g = new THREE.PlaneGeometry(250, 170); g.rotateX(-HP);
  WATER = new THREE.Mesh(g, mat); WATER.position.set(-80, SEA_Y, -166); WATER.receiveShadow = true; scene.add(WATER);
  const f = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20).rotateX(-HP), mat); f.position.set(95, .75, -93); scene.add(f);
}

/* ---------- ambiente vivo: brilho de lampiões, urubus, tumbleweeds ---------- */
let TUMBLE = null; const tumbles = [], birds = { geo: null, list: [] };
function ambient() {
  if (LAMPS.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(LAMPS.flat(), 3));
    const tex = canvasTex(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,220,150,1)'); r.addColorStop(.25, 'rgba(255,180,90,.5)'); r.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); });
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 3.4, map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc070 }));
    p.frustumCulled = false; scene.add(p); glowSprites.push(p);
  }
  const tg = protoGeo(F => { for (let i = 0; i < 9; i++) F.put('plain', 'tor:0.05:3:9', 0xa88a58, 0, 0, 0, .85, .85, .85, wrnd(0, 3), wrnd(0, 3), 0, { ao: false }); });
  TUMBLE = new THREE.InstancedMesh(tg, IMAT, 7); TUMBLE.castShadow = true; TUMBLE.frustumCulled = false; scene.add(TUMBLE);
  for (let i = 0; i < 7; i++) TUMBLE.setColorAt(i, new THREE.Color(1, 1, 1));
  for (let i = 0; i < 7; i++) tumbles.push({ x: wrnd(-150, 150), z: wrnd(-150, 150), y: 0, vy: 0, rot: new THREE.Quaternion(), s: wrnd(.7, 1.2), spd: wrnd(2.5, 5) });
  birds.geo = new THREE.BufferGeometry(); birds.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 4 * 9), 3));
  const bm = new THREE.Mesh(birds.geo, new THREE.MeshBasicMaterial({ color: 0x1a120e, side: THREE.DoubleSide, fog: true })); bm.frustumCulled = false; scene.add(bm);
  for (let i = 0; i < 5; i++) birds.list.push({ cx: wrnd(-120, 120), cz: wrnd(-120, 120), r: wrnd(18, 40), h: wrnd(45, 75), a: wrnd(0, TAU), sp: wrnd(.12, .22) * (wr() < .5 ? 1 : -1), ph: wrnd(0, TAU) });
}
const _tq = new THREE.Quaternion(), _tm = new THREE.Matrix4(), _tv = new V3(), _ts = new V3();
function updateAmbient(dt, t, P) {
  WIND.value = t;
  if (WATER) { WATER.material.normalMap.offset.set(t * .006, t * .004); }
  // tumbleweeds rolando com o vento (de leste para oeste)
  for (let i = 0; i < tumbles.length; i++) {
    const o = tumbles[i];
    o.x += o.spd * dt * .9; o.z += Math.sin(t * .3 + i) * o.spd * dt * .3;
    const g = groundY(o.x, o.z) + .42 * o.s; o.vy -= 9.8 * dt; o.y += o.vy * dt; if (o.y < g) { o.y = g; o.vy = Math.random() < .3 ? wrnd(1.5, 3.5) : 0; }
    _tv.set(0, 0, -1); _tq.setFromAxisAngle(_tv, o.spd * dt / (.42 * o.s)); o.rot.premultiply(_tq);
    if (Math.hypot(o.x - P.x, o.z - P.z) > 110 || seaMask(o.x, o.z) > .1 || pointBlocked(o.x, o.y, o.z)) { o.x = P.x - wrnd(60, 90); o.z = P.z + wrnd(-70, 70); o.y = groundY(o.x, o.z) + 2; if (flatMask(o.x, o.z) < .3) o.x -= 40; }
    _tm.compose(_tv.set(o.x, o.y, o.z), o.rot, _ts.setScalar(o.s)); TUMBLE.setMatrixAt(i, _tm);
  }
  TUMBLE.instanceMatrix.needsUpdate = true;
  // urubus planando em círculos
  const a = birds.geo.attributes.position.array; let k = 0;
  for (const b of birds.list) {
    b.a += b.sp * dt; const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r, y = b.h + Math.sin(t * .4 + b.ph) * 3;
    const fx = -Math.sin(b.a) * Math.sign(b.sp), fz = Math.cos(b.a) * Math.sign(b.sp), rx = fz, rz = -fx, flap = Math.sin(t * 2.2 + b.ph) * .5 * (Math.sin(t * .3 + b.ph) > .6 ? 1 : .15), span = 1.8;
    const tips = [[-span, flap * span], [span, flap * span]];
    for (const [s, h] of tips) {
      const wx = x + rx * s, wz = z + rz * s, wy = y + Math.abs(h) * .6 + .3;
      a[k++] = x + fx * .5; a[k++] = y; a[k++] = z + fz * .5; a[k++] = x - fx * .5; a[k++] = y; a[k++] = z - fz * .5; a[k++] = wx - fx * .2; a[k++] = wy; a[k++] = wz - fz * .2;
      a[k++] = x - fx * .5; a[k++] = y; a[k++] = z - fz * .5; a[k++] = x - fx * .9; a[k++] = y; a[k++] = z - fz * .9; a[k++] = x + rx * s * .15 - fx * .7; a[k++] = y; a[k++] = z + rz * s * .15 - fz * .7;
    }
  }
  birds.geo.attributes.position.needsUpdate = true;
}

/* ---------- construção do mundo inteiro (em etapas, com barra de progresso) ---------- */
async function buildWorld(progress) {
  const step = async (p, txt, fn) => { progress(p, txt); await new Promise(r => setTimeout(r, 0)); fn(); };
  await step(.05, 'Erguendo o deserto...', () => { buildTerrain(); });
  await step(.25, 'Construindo Encruzilhada...', () => { townEncruzilhada(); });
  await step(.35, 'Construindo Porto Sereno...', () => { townPorto(); buildWater(); });
  await step(.45, 'Construindo Serra Branca, San Isidro e Mina Funda...', () => { townSerra(); townSan(); townMina(); camps(); });
  await step(.6, 'Abrindo estradas...', () => { buildRoads(); });
  await step(.7, 'Plantando cactos...', () => { vegetation(); });
  await step(.82, 'Esculpindo mesas no horizonte...', () => { mesas(); ambient(); });
  await step(.9, 'Pintando placas...', () => { finalizeBatches(); finalizeSigns(); });
}
