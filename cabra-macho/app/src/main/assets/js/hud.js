/* Cabra Macho — HUD: barras, dinheiro, missão, bússola, minimapa, mira, acertos, setas de dano, botões e mapa da pausa.
   Convenção do mapa: norte = +z, leste = -x (o açude fica ao sul de Quixadá). */
'use strict';

const bearingOf = (dx, dz) => Math.atan2(-dx, dz); // rumo em radianos, horário a partir do norte
const COMPASS_LBL = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
const WICON = {
  revolver: '<rect x="25" y="9" width="34" height="4" rx="1"/><rect x="16" y="6.5" width="13" height="10.5" rx="2"/><path d="M17 13h8.5L21 28h-9.5z"/><path d="M13.5 4h4l3 3.5h-6z"/><path d="M24 17v4h5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  rifle: '<rect x="24" y="10.5" width="39" height="3"/><rect x="24" y="14" width="30" height="2.2"/><rect x="29" y="13.5" width="13" height="3.6" rx="1"/><rect x="16" y="9.5" width="10" height="8" rx="1"/><path d="M17 10.5 1.5 14l1 9.5 7.5-1.5 8-5z"/><path d="M19 17.5c0 5.5 7 5.5 7 0" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  mauser: '<rect x="22" y="11" width="42" height="2.4"/><rect x="26" y="13.4" width="28" height="2"/><rect x="28" y="11" width="12" height="4.6" rx="1"/><circle cx="42" cy="10" r="1.8"/><path d="M14 11h14l-3 6H14z"/><path d="M16 17 1.5 20l1 3 15-3z"/>',
  peixeira: '<path d="M24 14 62 10 38 17z"/><rect x="20" y="11.5" width="5" height="7" rx="1"/><rect x="9" y="12.5" width="12" height="5" rx="2"/><circle cx="8" cy="15" r="3"/>',
  shotgun: '<rect x="24" y="8.5" width="39" height="3"/><rect x="24" y="12" width="39" height="3"/><rect x="29" y="14.5" width="12" height="3.4" rx="1"/><rect x="15" y="8.5" width="11" height="8.5" rx="1"/><path d="M16 9.5 1 13l1 10.5 8.5-1.5 7.5-6z"/><path d="M20 17v3.5h4" fill="none" stroke="currentColor" stroke-width="1.8"/>',
};
// escrita no DOM só quando o valor muda (o HUD roda a cada quadro)
const _hc = {}, _he = {}, _hudv = new THREE.Vector3();
const hel = id => _he[id] || (_he[id] = $(id));
function hset(id, v, html) { if (_hc[id] === v) return; _hc[id] = v; if (html) hel(id).innerHTML = v; else hel(id).textContent = v; }
function hstyle(id, prop, v) { const k = id + '.' + prop; if (_hc[k] === v) return; _hc[k] = v; hel(id).style[prop] = v; }
function hclass(id, cls, on) { const k = id + '!' + cls; if (_hc[k] === on) return; _hc[k] = on; hel(id).classList.toggle(cls, on); }
function hhide(id, h) { const k = id + '#'; if (_hc[k] === h) return; _hc[k] = h; hel(id).hidden = h; }

const HUD = {
  dpr: 1, toastT: 0, bigT: 0, cardT: 0, cardLb: false, hitT: 0, arcs: [], arcI: 0, heartT: 0, map: null, MH: 256, mScale: .8,
  fpsT: 0, fpsN: 0, cc: null, mc: null, cGrad: null, mGrad: null, _s: [0, 0],
  init() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const cc = hel('compass'); cc.width = 300 * this.dpr; cc.height = 40 * this.dpr; this.cc = cc.getContext('2d');
    const mc = hel('mini'); mc.width = mc.height = 112 * this.dpr; this.mc = mc.getContext('2d');
    this.cGrad = this.cc.createLinearGradient(0, 0, 300, 0);
    for (const [o, a] of [[0, 0], [.18, .5], [.82, .5], [1, 0]]) this.cGrad.addColorStop(o, `rgba(27,15,10,${a})`);
    this.mGrad = this.mc.createRadialGradient(56, 56, 30, 56, 56, 57); this.mGrad.addColorStop(0, 'rgba(27,15,10,0)'); this.mGrad.addColorStop(1, 'rgba(27,15,10,.55)');
    for (let i = 0; i < 4; i++) { const e = document.createElement('i'); hel('dmg').append(e); this.arcs.push({ e, t: 0 }); }
    this.buildMap();
  },
  toast(msg, dur = 2.4) { hset('toast', msg); hstyle('toast', 'opacity', '1'); this.toastT = dur; },
  big(msg, dur = 1.6) { const e = hel('big'); e.textContent = msg; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); this.bigT = dur; },
  card(k, t, p, dur = 4, lb = false) {
    hel('cardK').textContent = k || ''; hel('cardT').textContent = t || ''; hel('cardP').textContent = p || '';
    hel('card').classList.add('on'); this.cardT = dur;
    if (lb) { this.cardLb = true; document.body.classList.add('cine'); }
  },
  hideCard() { this.cardT = 0; hel('card').classList.remove('on'); if (this.cardLb) { this.cardLb = false; if (!G.cineLock) document.body.classList.remove('cine'); } },
  drawMarks() {
    const cont = hel('marks'), list = PL.sfOn ? (PL.volley || PL.marks) : PL.tracker > 0 ? CAMPMARKS.map(a => ({ a, zone: 'torso', trk: true })) : [];
    if (!list.length) { if (cont.childNodes.length) cont.textContent = ''; return; }
    while (cont.childNodes.length < list.length) cont.append(document.createElement('i'));
    while (cont.childNodes.length > list.length) cont.lastChild.remove();
    const W = innerWidth, H = innerHeight;
    list.forEach((m, i) => {
      const e = cont.childNodes[i]; if (!m.a.alive) { e.style.display = 'none'; return; } e.style.display = '';
      actorChest(m.a, _hudv); if (m.zone === 'head') _hudv.y += .2; _hudv.project(camera);
      const vis = _hudv.z < 1; e.style.left = ((_hudv.x * .5 + .5) * W).toFixed(0) + 'px'; e.style.top = ((-_hudv.y * .5 + .5) * H).toFixed(0) + 'px'; e.style.opacity = vis ? 1 : 0; e.className = m.trk || PL.volley ? 'v' : ''; e.textContent = m.trk ? '!' : i + 1;
    });
  },
  hit(kill) { const e = hel('hitm'); e.classList.toggle('kill', !!kill); e.style.opacity = 1; this.hitT = kill ? .5 : .22; },
  hurt(from) {
    if (!from || !PL.a) return; const a = this.arcs[this.arcI++ % this.arcs.length];
    const rel = angDiff(CAM.yaw, Math.atan2(from.x - PL.a.pos.x, from.z - PL.a.pos.z));
    a.e.style.transform = `rotate(${(-rel * 180 / Math.PI).toFixed(0)}deg)`; a.e.style.opacity = 1; a.t = 1.3;
  },

  /* ---------- mapa pré-desenhado (1 px por metro) ---------- */
  buildMap() {
    const H = this.MH, N = 2 * H, S = 256, step = N / S, col = new THREE.Color();
    const t = document.createElement('canvas'); t.width = t.height = S; const tc = t.getContext('2d'), img = tc.createImageData(S, S), D = img.data;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = -H + (i + .5) * step, z = -H + (j + .5) * step, h = groundY(x, z), k = (j * S + i) * 4;
      D[k + 3] = 255;
      if (h < SEA_Y - .05 && seaMask(x, z) > .3) { const dd = clamp((SEA_Y - h) / 4, 0, 1); D[k] = 64 - dd * 24; D[k + 1] = 110 - dd * 32; D[k + 2] = 122 - dd * 26; continue; }
      const sl = Math.hypot(groundY(x + 1, z) - groundY(x - 1, z), groundY(x, z + 1) - groundY(x, z - 1)) * .5;
      terrainColor(x, z, h, sl, col); col.convertLinearToSRGB();
      const sh = clamp(1 + (h - groundY(x - 2, z + 2)) * .1, .7, 1.28); // relevo iluminado de noroeste
      D[k] = clamp(col.r * 255 * sh, 0, 255); D[k + 1] = clamp(col.g * 255 * sh, 0, 255); D[k + 2] = clamp(col.b * 255 * sh, 0, 255);
    }
    tc.putImageData(img, 0, 0);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d');
    c.imageSmoothingEnabled = true; c.drawImage(t, 0, 0, N, N);
    c.lineCap = c.lineJoin = 'round';
    for (const pass of [0, 1]) for (const r of ROADS) {
      c.beginPath(); r.samples.forEach((p, i) => i ? c.lineTo(p.x + H, p.z + H) : c.moveTo(p.x + H, p.z + H));
      c.strokeStyle = pass ? 'rgba(236,204,150,.95)' : 'rgba(60,32,16,.5)'; c.lineWidth = pass ? r.w * .6 : r.w * .6 + 2.4; c.stroke();
    }
    for (const [x0, x1, z0, z1, e] of MAPRECTS) {
      c.fillStyle = e ? '#4e2416' : '#55402e'; c.fillRect(x0 + H, z0 + H, x1 - x0, z1 - z0);
      if (e) { c.strokeStyle = 'rgba(224,162,28,.9)'; c.lineWidth = 1; c.strokeRect(x0 + H + .5, z0 + H + .5, x1 - x0 - 1, z1 - z0 - 1); }
    }
    this.map = cv;
  },

  /* ---------- quadro a quadro ---------- */
  update(rdt) {
    const P = PL.a, alive = P.alive, hp = Math.max(0, P.hp);
    if (this.toastT > 0 && (this.toastT -= rdt) <= 0) hstyle('toast', 'opacity', '0');
    if (this.bigT > 0 && (this.bigT -= rdt) <= 0) hel('big').classList.remove('on');
    if (this.cardT > 0 && (this.cardT -= rdt) <= 0) this.hideCard();
    if (this.hitT > 0) { this.hitT -= rdt; hel('hitm').style.opacity = clamp(this.hitT / .15, 0, 1).toFixed(2); }
    for (const a of this.arcs) if (a.t > 0 && (a.t -= rdt) <= 0) a.e.style.opacity = 0;
    hclass('hud', 'dead', !alive);
    // barras: vida, fôlego (do cavalo, quando montado) e Sangue Frio
    hstyle('hpB', 'width', hp.toFixed(0) + '%');
    hstyle('stB', 'width', (PL.mounted ? HORSE.stamina : PL.stamina).toFixed(0) + '%');
    hclass('stB', 'ex', PL.mounted ? HORSE.tired : PL.exhausted);
    hstyle('sfB', 'width', PL.sf.toFixed(0) + '%'); hclass('sfB', 'on', PL.sfOn);
    hstyle('wtB', 'width', PL.water.toFixed(0) + '%'); hstyle('rpB', 'width', G.resp.toFixed(0) + '%'); hstyle('tmB', 'width', G.temor.toFixed(0) + '%');
    hstyle('hazeO', 'opacity', clamp(PL.heat / 100, 0, 1).toFixed(2));
    this.drawMarks();
    hset('money', `Rs ${G.money}` + (G.deposit > 0 ? `<span> · cofre Rs ${G.deposit}</span>` : ''), true);
    if (LAW.wanted) { hhide('wanted', false); hset('wanted', 'VOLANTE NA SUA TRILHA' + (LAW.bounty ? ` · Rs ${LAW.bounty}` : '')); hclass('wanted', 'cold', false); }
    else if (LAW.bounty > 0) { hhide('wanted', false); hset('wanted', `Recompensa · Rs ${LAW.bounty}`); hclass('wanted', 'cold', true); }
    else hhide('wanted', true);
    hset('mission', missionHTML(), true);
    // vinheta de dano e coração com pouca vida
    const low = alive && hp < 35 ? (1 - hp / 35) * (.5 + .25 * Math.sin(TIME.t * 5)) : 0, fl = Math.max(0, .8 - PL.hurtT * 2.2);
    hstyle('hurt', 'opacity', Math.max(low, fl, alive ? 0 : .45).toFixed(2));
    if (alive && hp < 25 && !PL.sfOn) { this.heartT -= rdt; if (this.heartT <= 0) { AUD.heart(); this.heartT = 1.05; } }
    // mira
    const aim = alive && PL.aim > .5 && !G.cineLock || (G.duelFire && PL.aim > .5);
    const T = AIM.actor, foe = aim && T && T.alive && (T.team === 'gang' || (T.team === 'law' && T.hostile) || T.st === 'combat');
    hclass('cross', 'on', !!aim); hclass('cross', 'foe', !!foe);
    if (aim) {
      const W = WEAP[PL.weapon], mv = sstep(.5, 4, PL.mounted ? HORSE.speed : PL.speed);
      let spr = lerp(W.spread, W.aimSpread, sstep(.3, .9, PL.aim)) * (1 + mv * (PL.mounted ? 1.2 : 1.6)) + PL.drunk * .0009; if (PL.sfOn) spr *= .35;
      hstyle('cross', 'transform', `scale(${clamp(.85 + spr * 45, .85, 2.4).toFixed(2)})`);
    }
    hstyle('dot', 'opacity', alive && !aim && !G.cineLock && G.state === 'play' ? '.7' : '0');
    // dica de contexto e botões
    const nearHorse = alive && !PL.mounted && !PL.room && HORSE.a.pos.distanceTo(P.pos) < 3.1;
    let pr = '';
    if (G.hint) pr = G.hint;
    else if (!IN.touch && CTX.cur) pr = `<b>E</b> · ${CTX.cur.label}` + (CTX.cur.fn2 ? ` &nbsp; <b>F</b> · ${CTX.cur.label2}` : '');
    else if (!IN.touch && nearHorse && !G.cineLock) pr = '<b>E</b> · Montar';
    else if (!IN.touch && !IN.mouseLocked && G.state === 'play') pr = 'Clique na tela para mirar com o mouse';
    G.hint = null; hset('prompt', pr, true);
    hhide('bCtx', !(IN.touch && CTX.cur)); if (CTX.cur) hset('bCtx', CTX.cur.btn);
    hset('bHorse', PL.mounted ? 'DESCER' : nearHorse ? 'MONTAR' : 'CHAMAR');
    hhide('bHeal', PL.items.carne <= 0 || hp >= 99 || !alive); hset('healN', String(PL.items.carne));
    hclass('bSf', 'on', PL.sfOn); hclass('bSf', 'off', !PL.sfOn && PL.sf < 15);
    hclass('bAim', 'on', IN.aimToggle); hclass('bDuck', 'on', VIVO.duck); hhide('bRoll', PL.mounted); hhide('bDuck', PL.mounted);
    if (_hc.wIcon !== PL.weapon) { _hc.wIcon = PL.weapon; hel('wIcon').innerHTML = WICON[PL.weapon]; }
    hset('ammo', `${PL.mag[PL.weapon]}/${PL.ammo[PL.weapon]}`); hclass('bWeap', 'rl', PL.reloading);
    hclass('bReload', 'off', PL.mag[PL.weapon] >= WEAP[PL.weapon].mag || PL.ammo[PL.weapon] <= 0);
    this.drawCompass(); this.drawMini(rdt);
    if (G.showFps) { this.fpsN++; this.fpsT += rdt; if (this.fpsT > .5) { hset('fps', `${Math.round(this.fpsN / this.fpsT)} qps · q${QUAL.level} · ${renderer.info.render.calls} dc`); this.fpsN = 0; this.fpsT = 0; } }
  },

  drawCompass() {
    const c = this.cc, W = 300, k = this.dpr, hb = -CAM.yaw, ppr = W / Math.PI, P = PL.a.pos;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, 40);
    c.fillStyle = this.cGrad; c.fillRect(0, 7, W, 19);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 24; i++) {
      const x = W / 2 + angDiff(hb, i * Math.PI / 12) * ppr; if (x < 6 || x > W - 6) continue;
      const f = 1 - Math.abs(x - W / 2) / (W / 2);
      if (i % 3 === 0) { c.font = i % 6 === 0 ? 'bold 13px Georgia,serif' : '11px Georgia,serif'; c.fillStyle = i === 0 ? `rgba(255,120,90,${.4 + .6 * f})` : `rgba(243,223,184,${.35 + .65 * f})`; c.fillText(COMPASS_LBL[i / 3], x, 17); }
      else { c.fillStyle = `rgba(243,223,184,${(.55 * f).toFixed(2)})`; c.fillRect(x - .5, 14, 1, 6); }
    }
    c.fillStyle = 'rgba(243,223,184,.9)'; c.fillRect(W / 2 - .75, 4, 1.5, 5);
    for (const a of ACT) if (a.alive && a.st === 'combat' && a.dist < 90 && (a.team === 'gang' || a.team === 'law')) {
      const x = W / 2 + angDiff(hb, bearingOf(a.pos.x - P.x, a.pos.z - P.z)) * ppr; if (x < 6 || x > W - 6) continue;
      c.fillStyle = '#ff4a3a'; c.beginPath(); c.arc(x, 9, 2.4, 0, TAU); c.fill();
    }
    const T = missionTarget();
    if (T) {
      const dx = T.x - P.x, dz = T.z - P.z, d = Math.hypot(dx, dz), x = clamp(W / 2 + angDiff(hb, bearingOf(dx, dz)) * ppr, 9, W - 9);
      c.save(); c.translate(x, 17); c.rotate(Math.PI / 4); c.fillStyle = '#e0a21c'; c.strokeStyle = '#1b0f0a'; c.lineWidth = 1.5; c.fillRect(-4.5, -4.5, 9, 9); c.strokeRect(-4.5, -4.5, 9, 9); c.restore();
      if (d > 6) { c.font = 'bold 10px Georgia,serif'; c.fillStyle = '#ffd27a'; c.shadowColor = '#000'; c.shadowBlur = 3; c.fillText(d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km', x, 34); c.shadowBlur = 0; }
    }
  },

  drawMini(rdt) {
    const c = this.mc, k = this.dpr, R = 56, H = this.MH, P = PL.mounted ? HORSE.a.pos : PL.a.pos, yaw = CAM.yaw;
    this.mScale = damp(this.mScale, PL.mounted ? .5 : .8, 2, rdt); const s = this.mScale;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx, S = this._s;
    const toS = (x, z) => { const dx = x - P.x, dz = z - P.z; S[0] = R + (dx * rx + dz * rz) * s; S[1] = R - (dx * fx + dz * fz) * s; return S; };
    const edge = (lim) => { const dx = S[0] - R, dy = S[1] - R, L = Math.hypot(dx, dy); if (L > lim) { S[0] = R + dx / L * lim; S[1] = R + dy / L * lim; return true; } return false; };
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, 112, 112);
    c.save(); c.beginPath(); c.arc(R, R, R, 0, TAU); c.clip();
    c.fillStyle = '#9a6a42'; c.fillRect(0, 0, 112, 112);
    c.setTransform(k * s * rx, -k * s * fx, k * s * rz, -k * s * fz, k * (R + s * ((-H - P.x) * rx + (-H - P.z) * rz)), k * (R - s * ((-H - P.x) * fx + (-H - P.z) * fz)));
    c.drawImage(this.map, 0, 0);
    c.setTransform(k, 0, 0, k, 0, 0);
    if (ENV.night > .05) { c.fillStyle = `rgba(10,14,30,${(ENV.night * .45).toFixed(2)})`; c.fillRect(0, 0, 112, 112); }
    c.fillStyle = this.mGrad; c.fillRect(0, 0, 112, 112);
    const dot = (col, r, ring) => { c.beginPath(); c.arc(S[0], S[1], r, 0, TAU); c.fillStyle = col; c.fill(); if (ring) { c.lineWidth = 1.2; c.strokeStyle = ring; c.stroke(); } };
    // caça: veados (vivos e abatidos)
    if (MIS.i === 0 && MIS.phase === 'active') for (const a of ACT) if (a.role === 'deer' && (a.alive || !a.skinned)) { toS(a.pos.x, a.pos.z); if (!edge(R)) dot(a.alive ? '#d8b07a' : '#f6f0e0', 2.3, '#3a2010'); }
    for (const a of ACT) if (a.alive && (a.team === 'gang' || a.team === 'law') && (a.st === 'combat' || (a.hostile && a.dist < 30))) { toS(a.pos.x, a.pos.z); if (!edge(R)) dot('#ff3a2a', 2.6, '#2a0a06'); }
    if (!PL.mounted) { toS(HORSE.a.pos.x, HORSE.a.pos.z); edge(R - 6); dot('#7a4a24', 4, '#f3dfb8'); }
    const T = missionTarget();
    if (T) {
      toS(T.x, T.z); const out = edge(R - 7);
      c.save(); c.translate(S[0], S[1]); c.rotate(Math.PI / 4); const z = out ? 4 : 5; c.fillStyle = '#e0a21c'; c.strokeStyle = '#1b0f0a'; c.lineWidth = 1.5; c.fillRect(-z, -z, 2 * z, 2 * z); c.strokeRect(-z, -z, 2 * z, 2 * z); c.restore();
    }
    for (const [x, z, col, st] of vivoMarks()) { toS(x, z); edge(R - 7); if (st) { starPath(c, S[0], S[1], 7); c.fillStyle = col; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#1b0f0a'; c.stroke(); } else dot(col, 4, '#0a1a2a'); }
    // jogador: seta no centro, girada conforme o corpo em relação à câmera
    const body = PL.mounted ? HORSE.q.root.rotation.y : PL.h.root.rotation.y;
    c.save(); c.translate(R, R); c.rotate(-angDiff(yaw, body));
    c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 6); c.lineTo(0, 3); c.lineTo(-5, 6); c.closePath(); c.fillStyle = '#f3dfb8'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#1b0f0a'; c.stroke(); c.restore();
    c.restore();
    // norte na borda
    const nx = R + rz * (R - 8), ny = R - fz * (R - 8);
    c.beginPath(); c.arc(nx, ny, 7, 0, TAU); c.fillStyle = 'rgba(27,15,10,.85)'; c.fill();
    c.font = 'bold 10px Georgia,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ff8a6a'; c.fillText('N', nx, ny + .5);
  },

  /* ---------- mapa grande (pausa): norte para cima ---------- */
  drawBigMap(cv) {
    const css = Math.round(Math.min(innerWidth * .46, innerHeight * .8)), k = this.dpr, H = this.MH, s = css / (2 * H), C = css / 2;
    if (css < 150) { cv.hidden = true; return; }
    cv.hidden = false; cv.style.width = cv.style.height = css + 'px'; cv.width = cv.height = Math.round(css * k);
    const c = cv.getContext('2d');
    c.setTransform(-k * s, 0, 0, -k * s, k * (C + H * s), k * (C + H * s)); c.drawImage(this.map, 0, 0);
    c.setTransform(k, 0, 0, k, 0, 0);
    const g = c.createRadialGradient(C, C, css * .3, C, C, css * .72); g.addColorStop(0, 'rgba(60,30,10,0)'); g.addColorStop(1, 'rgba(60,30,10,.55)'); c.fillStyle = g; c.fillRect(0, 0, css, css);
    const at = (x, z) => [C - x * s, C - z * s];
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const label = (txt, x, z, size, col) => { const [sx, sy] = at(x, z); c.font = `${size}px Rye,Georgia,serif`; c.lineWidth = 3; c.strokeStyle = 'rgba(27,15,10,.85)'; c.strokeText(txt, sx, sy); c.fillStyle = col; c.fillText(txt, sx, sy); };
    for (const t of TOWNS) label(t.name, t.x, t.z - 2, Math.max(10, css / 38), '#f3dfb8');
    if (MIS.i >= 2 && CAMPS.bando) label('Cânion', CAMPS.bando.x, CAMPS.bando.z - 6, Math.max(9, css / 48), '#e8b0a0');
    if (MIS.i >= 4 && CAMPS.rancho) label('Rancho Queimado', CAMPS.rancho.x, CAMPS.rancho.z - 6, Math.max(9, css / 48), '#e8b0a0');
    const T = missionTarget();
    if (T) { const [sx, sy] = at(T.x, T.z); c.save(); c.translate(sx, sy); c.rotate(Math.PI / 4); c.fillStyle = '#e0a21c'; c.strokeStyle = '#1b0f0a'; c.lineWidth = 2; c.fillRect(-6, -6, 12, 12); c.strokeRect(-6, -6, 12, 12); c.restore(); }
    for (const [x, z, col] of vivoMarks()) { const [sx, sy] = at(x, z); starPath(c, sx, sy, 10); c.fillStyle = col; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#1b0f0a'; c.stroke(); }
    if (!PL.mounted) { const [hx, hy] = at(HORSE.a.pos.x, HORSE.a.pos.z); c.beginPath(); c.arc(hx, hy, 5, 0, TAU); c.fillStyle = '#7a4a24'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#f3dfb8'; c.stroke(); }
    const p = PL.a.pos, [px, py] = at(p.x, p.z), yw = PL.mounted ? HORSE.q.root.rotation.y : PL.h.root.rotation.y;
    c.save(); c.translate(px, py); c.rotate(-yw); c.beginPath(); c.moveTo(0, -9); c.lineTo(6.5, 7); c.lineTo(0, 3.5); c.lineTo(-6.5, 7); c.closePath();
    c.fillStyle = '#f3dfb8'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#1b0f0a'; c.stroke(); c.restore();
    c.font = 'bold 15px Georgia,serif'; c.fillStyle = '#ff8a6a'; c.lineWidth = 3; c.strokeStyle = 'rgba(27,15,10,.85)'; c.strokeText('N', C, 14); c.fillText('N', C, 14);
  },
};

// texto do painel de missão
function missionHTML() {
  if (!PL.a.alive) return '';
  let s;
  if (MIS.i < MLIST.length) {
    const m = MLIST[MIS.i];
    s = `<span class="t">${MIS.i + 1}/${MLIST.length} · ${m.title}</span><br>`;
    if (MIS.phase === 'active' && MIS.d) s += m.text(MIS.d);
    else if (MIS.phase === 'wait') s += 'Prepare-se...';
    else if (m.start) { const P = PL.a.pos, d = Math.hypot(P.x - m.start[0], P.z - m.start[1]); s += `Vá ao marcador dourado em ${placeName(m.start)}` + (d > 30 ? ` · ${Math.round(d / 10) * 10} m` : ''); }
  } else s = '<span class="t">Lenda do Oeste</span><br>Território livre: cace, cavalgue, apronte.';
  if (LAW.wanted) s += '<br><b class="w">Procurado</b> · suma da vista da lei' + (LAW.lostT > 3 ? ` (${Math.max(0, 25 - LAW.lostT).toFixed(0)} s)` : '');
  return s;
}
