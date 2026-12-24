// Combate: telas, fluxo da partida, rede e modo contra a máquina.
(() => {
  'use strict';
  // WebViews antigos (antes do Chrome 86)
  if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function () { this.textContent = ''; this.append(...arguments); };
  const R = window.Rules, $ = (id) => document.getElementById(id), Host = window.AndroidHost || null;
  const EMOTES = ['👍', '😂', '😮', '😡', '🤔', '💣', '👏', '😎'];
  const store = { get(k, d) { try { const v = localStorage.getItem('c2-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { if (v == null) localStorage.removeItem('c2-' + k); else localStorage.setItem('c2-' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } } };
  const opt = Object.assign({ sfx: true, music: false, vib: true, d3: true, dots: true, name: '', level: 1 }, store.get('opt', {}));
  const saveOpt = () => store.set('opt', opt);
  const ICON = (() => { const s = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`; return {
    menu: s('<path d="M4 7h16M4 12h16M4 17h16"/>'), x: s('<path d="M6 6l12 12M18 6L6 18"/>'), undo: s('<path d="M9 7L4 12l5 5M4 12h10a6 6 0 010 12"/>'.replace('a6 6 0 010 12', 'a5 5 0 015 5v2')), bulb: s('<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.6 10.8c.7.6 1 1.3 1.1 2.2h5c.1-.9.4-1.6 1.1-2.2A6 6 0 0012 3z"/>'),
    zoom: s('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.6-4.6M8.5 11h5M11 8.5v5"/>'), unzoom: s('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.6-4.6M8.5 11h5"/>'), smile: s('<circle cx="12" cy="12" r="9"/><path d="M8 14.5c1 1.4 2.4 2 4 2s3-.6 4-2M9 9.5v.1M15 9.5v.1"/>'), log: s('<path d="M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1"/>'),
    first: s('<path d="M7 5v14M19 5l-9 7 9 7z"/>'), prev: s('<path d="M16 5l-9 7 9 7z"/>'), play: s('<path d="M7 4l13 8-13 8z"/>'), pause: s('<path d="M8 5v14M16 5v14"/>'), next: s('<path d="M8 5l9 7-9 7z"/>'), out: s('<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>') }; })();

  let mode = null; // null (menu) | 'ai' | 'net' | 'replay'
  let S = null, queue = [], pumping = false, sel = null, view = null, hintMv = null, marks = {}, ended = null, tapsLock = false, epoch = 0;
  let form = [], uid = 1, trayRank = null; // montagem: [{id, rank, r, c}] em coordenadas da visão
  let ai = null; // {game, level, undo, hint, t0}
  let net = null, es = null; // {base, code, token}
  let rp = null; // replay

  // ---------- utilidades ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  let toastT; function toast(m) { const t = $('toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600); }
  const vib = (p) => { if (opt.vib) try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* sem vibração */ } };
  const snd = (n, d) => Sound.play(n, d);
  const button = (label, cls, fn) => { const b = h(`<button class="btn ${cls || ''}">${label}</button>`); b.onclick = () => { snd('tap'); fn(); }; return b; };
  function row() { const d = h('<div class="row"></div>'); d.append(...arguments); return d; }
  let onClose = null;
  function modal(html, kids, o) {
    o = o || {}; closeModal(); const born = Date.now(), s = h(`<div class="sheet ${o.cls || ''}" role="dialog">${html}</div>`); if (!o.lock) { const x = h(`<button class="x ic" aria-label="Fechar">${ICON.x}</button>`); x.onclick = closeModal; s.appendChild(x); }
    s.append(...(kids || []).filter(Boolean)); const m = $('modal'); m.replaceChildren(s); m.classList.remove('hidden'); m.onclick = (e) => { if (e.target === m && !o.lock && Date.now() - born > 350) closeModal(); }; m.dataset.lock = o.lock ? 1 : ''; onClose = o.onClose || null; return s;
  }
  function closeModal() { $('modal').classList.add('hidden'); $('modal').replaceChildren(); const f = onClose; onClose = null; if (f) f(); }
  const ask = (t, sub, yes, fn) => modal(`<h2>${t}</h2><p>${sub}</p>`, [row(button('Voltar', '', closeModal), button(yes, 'red', () => { closeModal(); fn(); }))]);
  const land = () => innerWidth > innerHeight;

  // ---------- visão (3D ou 2D) ----------
  function makeView() {
    if (view) { view.setActive(false); view.el.remove(); }
    const cb = { onTap, onLong, onDrag, canDrag: (c) => setupOn() && !!at(c), onView: paintBar, onFirework: () => snd('firework'), lockQuality: /q=high/.test(location.search) };
    view = null; if (opt.d3 && View3D.supported()) try { view = View3D.create($('stage'), cb); } catch (e) { $('stage').replaceChildren(); }
    if (!view) view = View2D.create($('stage'), cb);
    window.__view = view; relayout(); view.orbit(!mode); refresh({ instant: true });
  }
  let zoomed = false;
  function relayout() {
    if (!view) return; const W = innerWidth, H = innerHeight; let r = { x: 0, y: 0, w: W, h: H };
    if (mode) {
      const g = (id) => { const e = $(id); return e.classList.contains('hidden') ? null : e.getBoundingClientRect(); }, top = $('top').getBoundingClientRect();
      if (land()) r = { x: 0, y: 0, w: Math.round(top.left), h: H };
      else { const f = g('foeBox'), m = g('meBox'), p = g('panel'), t = g('tools'), y = f ? f.bottom : top.bottom, b = Math.min(m ? m.top : H, p ? p.top : H, t ? t.top : H); r = { x: 0, y, w: W, h: Math.max(120, b - y) }; }
    }
    const vb = $('vbar').style; vb.top = r.y + 4 + 'px'; vb.height = r.h - 8 + 'px'; view.layout(r); if (zoomed) view.setZoom(zoomTarget());
  }
  const zoomTarget = () => { const f = view.info().fill; return f > 1.12 ? f : 1.6; };
  function toggleZoom() { zoomed = view.info().zoom < 1.05; view.setZoom(zoomed ? zoomTarget() : 1); if (zoomed) view.scrollTo(1); tools(); }
  function paintBar(i) { const b = $('vbar'), off = !mode || i.scroll == null; b.classList.toggle('off', off); if (off) return; const H = b.clientHeight, th = Math.max(52, H * i.size); $('vthumb').style.height = th + 'px'; $('vthumb').style.transform = `translateY(${(H - th) * i.scroll}px)`; }
  { const b = $('vbar'), t = $('vthumb'); let d = null; const go = (y) => { const q = b.getBoundingClientRect(); view.scrollTo((y - d - q.top) / Math.max(1, q.height - t.offsetHeight)); };
    b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch (x) { /* sintético */ } const q = t.getBoundingClientRect(); d = e.clientY >= q.top && e.clientY <= q.bottom ? e.clientY - q.top : q.height / 2; go(e.clientY); e.preventDefault(); }); b.addEventListener('pointermove', (e) => { if (d !== null) go(e.clientY); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { d = null; }); }

  // ---------- montagem ----------
  const setupOn = () => !!S && S.phase === 'setup' && !S.meReady && !rp;
  const at = (c) => form.find((p) => p.r === c[0] && p.c === c[1]);
  const left = (k) => R.COUNTS[k] - form.filter((p) => p.rank === k).length;
  const toGrid = () => { const g = Array.from({ length: 4 }, () => Array(10).fill(null)); for (const p of form) g[p.r - 6][p.c] = p.rank; return g; };
  function fromGrid(g) { form = []; g.forEach((rw, r) => rw.forEach((k, c) => { if (k != null) form.push({ id: uid++, rank: k, r: r + 6, c }); })); trayRank = null; sel = null; keepForm(); }
  const keepForm = () => { if (form.length === 40) store.set('last', toGrid()); };
  function startSetup() { const g = store.get('last', null); fromGrid(g && R.validSetup(R.toPlacement(g)) ? g : R.formation('equilibrio', Math.random() < 0.5)); }
  function setupTap(c) {
    if (!c || c[0] < 6) { sel = null; return refresh(); }
    const p = at(c);
    if (trayRank != null && !p) { if (left(trayRank) > 0) { form.push({ id: uid++, rank: trayRank, r: c[0], c: c[1] }); snd('drop'); } if (!left(trayRank)) trayRank = R.ORDER.find((k) => left(k) > 0); if (trayRank === undefined) trayRank = null; } else if (sel) { const q = at(sel); if (q && (sel[0] !== c[0] || sel[1] !== c[1])) swap(sel, c); sel = null; } else if (p) { sel = c; trayRank = null; snd('pick'); }
    keepForm(); refresh(); panel();
  }
  function swap(a, b) { const p = at(a), q = at(b); if (q) { q.r = a[0]; q.c = a[1]; } p.r = b[0]; p.c = b[1]; snd('move'); keepForm(); }
  function onDrag(a, b) { if (!setupOn() || !R.inb(b[0], b[1]) || b[0] < 6 || (a[0] === b[0] && a[1] === b[1])) return false; swap(a, b); sel = null; refresh(); panel(); return true; }
  function formations() {
    const box = h('<div class="forms"></div>');
    const add = (name, desc, grid, fn) => { const cv = Art.canvas(300, 144), g = cv.getContext('2d'); grid.forEach((rw, r) => rw.forEach((k, c) => { g.save(); g.translate(c * 30 + 1, r * 36 + 1); g.beginPath(); g.rect(0, 0, 28, 34); g.clip(); Art.drawFace(g, k, S.you, 28, 34); g.restore(); })); const b = h(`<button><b>${esc(name)}</b><small>${esc(desc)}</small></button>`); b.prepend(cv); b.onclick = () => { snd('drop'); closeModal(); fn(); }; box.appendChild(b); };
    for (const f of R.FORMATIONS) { const m = Math.random() < 0.5, g = R.formation(f.id, m); add(f.name, f.desc, g, () => { fromGrid(g); refresh(); panel(); }); }
    const mine = store.get('forms', []); mine.forEach((g, i) => add('Minha ' + (i + 1), 'Formação salva', g, () => { fromGrid(g); refresh(); panel(); }));
    modal('<h2>Formações</h2><p>Escolha uma base e troque as peças que quiser.</p>', [box, button('Salvar a formação atual', 'slim', () => { if (form.length < 40) return toast('Complete as 40 peças para salvar'); mine.unshift(toGrid()); store.set('forms', mine.slice(0, 4)); closeModal(); toast('Formação salva'); })]);
  }
  function ready() {
    const pl = form.map((p) => ({ r: p.r, c: p.c, rank: p.rank })); sel = null; marks = {}; snd('start');
    act('ready', { placement: pl }).catch((e) => toast(e.message));
  }

  // ---------- peças na tela ----------
  function pieceList(s) {
    s = s || S; const out = []; if (!s) return out;
    if (s.phase === 'setup' && !s.meReady) { for (const p of form) out.push({ key: s.you * 40 + 's' + p.id, r: p.r, c: p.c, team: s.you, rank: p.rank }); return out; }
    for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) { const v = s.board[r][c]; if (!v) continue; const known = 'r' in v; if (known) delete marks[v.i];
      out.push({ key: v.i, r, c, team: v.o ? s.you : 1 - s.you, rank: known ? v.r : null, mark: marks[v.i], eye: s.phase === 'play' && !!(v.o && v.k), dot: opt.dots && s.phase === 'play' && !v.o && !known && !!v.m }); }
    return out;
  }
  function hints() {
    const o = { zone: setupOn(), sel, targets: [] }; if (!S || rp) return o;
    if (S.phase === 'play' && sel && S.moves) for (const m of S.moves[sel.join()] || []) o.targets.push([m[0], m[1], !!S.board[m[0]][m[1]]]);
    if (S.phase !== 'setup' && S.lastMove) o.last = [S.lastMove.from, S.lastMove.to]; if (hintMv) o.hint = [hintMv.slice(0, 2), hintMv.slice(2)]; return o;
  }
  function refresh(o) { if (!view) return Promise.resolve(); view.setHints(rp ? rpHints() : hints()); return view.setPieces(mode ? (rp ? rpPieces() : pieceList()) : demo(), o); }
  let demoL = null; function demo() { if (!demoL) { demoL = []; [0, 1].forEach((t) => R.aiSetup().forEach((x, i) => { if (Math.random() < 0.94) demoL.push({ key: 'd' + t + i, r: t ? 9 - x.r : x.r, c: x.c, team: t, rank: t ? null : x.rank }); })); } return demoL; }

  // ---------- toque durante a partida ----------
  function onTap(piece, cell) {
    if (!S || rp || $('modal').childElementCount) return; if (setupOn()) return setupTap(sel || trayRank != null ? (cell || piece) : (piece || cell));
    if (S.phase !== 'play' || tapsLock || pumping) return; if (S.turn !== S.you) { sel = null; return refresh(); }
    const legal = (c) => c && sel && (S.moves[sel.join()] || []).some((m) => m[0] === c[0] && m[1] === c[1]);
    const to = legal(piece) ? piece : legal(cell) ? cell : null;
    if (to) { const from = sel; sel = null; hintMv = null; tapsLock = true; view.setHints(hints()); act('move', { from, to }).catch((e) => { toast(e.message); refresh(); }).then(() => { tapsLock = false; }); return; }
    const c = piece || cell, v = c && S.board[c[0]][c[1]]; if (v && v.o) { if (S.moves[c.join()]) { sel = sel && sel.join() === c.join() ? null : c; snd('pick'); } else { sel = null; snd('error'); toast(v.r === 11 || v.r === 0 ? R.NAMES[v.r] + ' não se move' : 'Essa peça está sem saída agora'); } } else { sel = null; if (v && !('r' in v) && !store.get('tip', false)) { store.set('tip', true); toast('Segure o dedo numa peça inimiga para marcar sua suspeita'); } } refresh();
  }
  function onLong(c) {
    if (!S || !c || rp || S.phase !== 'play') return false; const v = S.board[c[0]][c[1]]; if (!v || v.o) return false; vib(20);
    if ('r' in v) { toast(R.NAMES[v.r] + ' inimigo revelado'); return true; }
    const box = h('<div class="pick"></div>'); for (const k of R.ORDER) { if (v.m && (k === 0 || k === 11)) continue; const b = h(`<button aria-label="${R.NAMES[k]}" class="${marks[v.i] === k ? 'on' : ''}" style="background-image:url(${Art.url(k, 1 - S.you)})"></button>`); b.onclick = () => { marks[v.i] = k; snd('tap'); closeModal(); refresh(); keepAI(); }; box.appendChild(b); }
    modal(`<h2>O que você acha que é?</h2><p>${v.m ? 'Já andou: não é bomba nem bandeira.' : 'Ainda não se moveu.'} Só você vê a marca.</p>`, [box, marks[v.i] != null ? button('Tirar marca', 'slim', () => { delete marks[v.i]; closeModal(); refresh(); keepAI(); }) : null]); return true;
  }

  // ---------- HUD ----------
  const vis = (id, on) => $(id).classList.toggle('hidden', !on);
  function remaining(team) { const n = R.COUNTS.slice(); for (const k of S.lost[team]) n[k]--; return n; }
  function intel(id, team, title) { const n = remaining(team); $(id).innerHTML = `<h4>${title}</h4>` + R.ORDER.map((k) => `<div class="it ${n[k] ? '' : 'z'}" title="${R.NAMES[k]}" style="background-image:url(${Art.url(k, team)})"><i>${n[k]}</i></div>`).join(''); }
  const foeName = () => (mode === 'ai' ? AI.LEVELS[ai.level].name : (S.opp && S.opp.name) || 'Adversário');
  function hud() {
    if (!S || !mode) return; const setup = S.phase === 'setup', mine = S.phase === 'play' && S.turn === S.you; let a = '', b = '', team = S.you;
    if (rp) { a = 'Replay'; b = `Jogada ${rp.n} de ${rp.total}`; } else if (setup) { a = S.meReady ? 'Tudo pronto' : 'Sua formação'; b = mode === 'ai' ? 'Contra ' + foeName() : S.meReady ? foeName() + ' ainda está montando…' : foeName() + (S.opp.ready ? ' já está pronto' : ' está montando'); } else if (S.phase === 'play') { a = mine ? 'Sua vez' : mode === 'ai' ? foeName() + ' pensando…' : 'Vez de ' + foeName(); team = S.turn; b = `Contra ${foeName()} · jogada ${S.n + 1}` + (S.quiet >= 150 ? ` · empate em ${R.QUIET_LIMIT - S.quiet}` : ''); } else { a = S.winner == null ? 'Empate' : S.winner === S.you ? 'Vitória!' : 'Derrota'; b = REASON(); }
    $('who').className = mine && !rp ? 'me' : ''; $('who').innerHTML = `<div class="cr" style="background-image:url(${Art.url(null, team)})"></div><div class="t"><b>${esc(a)}</b><small>${esc(b)}</small></div>`;
    const off = mode === 'net' && !setup && S.phase === 'play' && !S.opp.connected; $('banner').textContent = netDown ? 'Reconectando…' : foeName() + ' saiu do ar. Aguardando voltar…'; vis('banner', netDown || off);
    const info = !setup && !rp; vis('foeBox', info); vis('meBox', info); if (info) { intel('foeBox', 1 - S.you, 'Tropas inimigas'); intel('meBox', S.you, 'Suas tropas'); }
    vis('tools', info); vis('panel', setup || !!rp); if (info) tools();
  }
  function tools() {
    const t = $('tools'); t.replaceChildren(); const add = (ic, tx, fn, n) => { const b = h(`<button class="tl">${ICON[ic]}<span>${tx}</span>${n != null ? `<i>${n}</i>` : ''}</button>`); b.onclick = () => { snd('tap'); fn(); }; if (n === 0) b.disabled = true; t.appendChild(b); };
    const big = view.info().zoom > 1.05; add(big ? 'unzoom' : 'zoom', big ? 'Inteiro' : 'Ampliar', toggleZoom);
    if (S.phase === 'over') { add('play', 'Replay', openReplay); add('log', 'Combates', battleLog); add('out', 'Resultado', showEnd); return; }
    if (mode === 'ai') { add('bulb', 'Dica', hint, ai.hint); add('undo', 'Desfazer', undo, ai.undo); } else add('smile', 'Reagir', emotes); add('log', 'Combates', battleLog);
  }
  function panel() {
    const p = $('panel'); p.replaceChildren(); if (rp) return rpPanel(p); if (!S || S.phase !== 'setup') return;
    if (S.meReady) { p.appendChild(h(`<p class="hint">Aguardando ${esc(foeName())} terminar a formação…</p>`)); return void relayout(); }
    const full = form.length === 40; if (!full) { const t = h('<div class="tray"></div>'); for (const k of R.ORDER) { const n = left(k), b = h(`<button class="it ${n ? '' : 'z'} ${trayRank === k ? 'on' : ''}" aria-label="${R.NAMES[k]}" style="background-image:url(${Art.url(k, S.you)})"><i>${n}</i></button>`); b.onclick = () => { if (n) { trayRank = trayRank === k ? null : k; sel = null; snd('pick'); panel(); refresh(); } }; t.appendChild(b); } p.appendChild(t); }
    p.appendChild(h(`<p class="hint">${full ? 'Arraste uma peça para trocar de lugar' : 'Toque numa peça e depois na casa vazia'}</p>`));
    const g = button('Pronto!', 'green', ready); g.disabled = !full;
    p.append(row(button('Formações', 'slim', formations), button('Espelhar', 'slim', () => { for (const q of form) q.c = 9 - q.c; sel = null; snd('move'); keepForm(); refresh(); })), row(button(full ? 'Limpar' : 'Completar', 'slim', () => { if (full) { form = []; trayRank = 10; } else fromGrid(R.autoFill(toGrid())); sel = null; refresh(); panel(); }), button('Sortear', 'slim', () => { fromGrid(R.autoFill(Array.from({ length: 4 }, () => Array(10).fill(null)))); refresh(); panel(); })), g); relayout();
  }
  function battleLog() {
    if (!S.log.length) return modal('<h2>Combates</h2><p>Nenhum combate até agora.</p>'); const box = h('<div class="log"></div>');
    for (const [n, p, a, d, r] of S.log.slice().reverse()) box.appendChild(h(`<div><img class="${r === 'att' ? '' : 'l'}" src="${Art.url(a, p)}"><span>atacou</span><img class="${r === 'def' ? '' : 'l'}" src="${Art.url(d, 1 - p)}"><span>${duelText({ mine: p === S.you, att: a, def: d, result: r })}</span></div>`));
    modal('<h2>Combates</h2>', [box]);
  }
  function emotes() { const b = h('<div class="emo"></div>'); EMOTES.forEach((e, i) => { const x = h(`<button>${e}</button>`); x.onclick = () => { closeModal(); act('emote', { e: i }).catch(() => {}); }; b.appendChild(x); }); modal('<h2>Reagir</h2>', [b]); }
  function bubble(e, mine) { snd('emote'); const L = land(), W = innerWidth, q = $('top').getBoundingClientRect(), b = h(`<div class="bub">${EMOTES[e]}</div>`); b.style.left = (L ? q.left / 2 : W / 2) + 'px'; b.style.top = (mine ? innerHeight * 0.76 : innerHeight * 0.24) + 'px'; $('bubbles').appendChild(b); setTimeout(() => b.remove(), 2300); }

  // ---------- combate ----------
  const PLURAL = ['', 'Espiões', 'Soldados', 'Cabos', 'Sargentos', 'Tenentes', 'Capitães', 'Majores', 'Coronéis', 'Generais', 'Marechais'];
  function duelText(b) {
    const A = R.NAMES[b.att], D = R.NAMES[b.def], my = b.mine ? 'Seu' : 'O', foe = b.mine ? 'inimigo' : 'seu'; const g = (k, w) => (k === 0 || k === 11 ? (w === 'Seu' ? 'Sua' : w === 'O' ? 'A' : w === 'inimigo' ? 'inimiga' : 'sua') : w);
    if (b.def === 0) return b.mine ? 'Bandeira capturada!' : 'Capturaram a sua bandeira!'; if (b.def === 11) return b.result === 'att' ? `${my} Cabo desarmou a bomba` : `${my} ${A} explodiu na bomba`;
    if (b.att === 1 && b.def === 10) return `${my} Espião eliminou o Marechal!`; if (b.result === 'both') return `Empate: os dois ${PLURAL[b.att]} caíram`;
    return b.result === 'att' ? `${my} ${A} venceu ${b.mine ? 'o ' + D + ' ' + foe : g(b.def, foe) + ' ' + D}` : `${b.mine ? 'O' : 'Seu'} ${D} ${b.mine ? 'inimigo ' : ''}resistiu ao ${A}`;
  }
  let duelT; function duel(b) {
    const A = b.mine ? S.you : 1 - S.you, d = $('duel'), L = land(), top = $('top').getBoundingClientRect(), low = b.to[0] <= 4; clearTimeout(duelT); d.className = '';
    d.innerHTML = `<div class="vs"><figure><div class="cd" style="background-image:url(${Art.url(b.att, A)})"></div>${R.NAMES[b.att]}</figure>VS<figure><div class="cd" style="background-image:url(${Art.url(b.def, 1 - A)})"></div>${R.NAMES[b.def]}</figure></div><p>${duelText(b)}</p>`;
    d.style.animation = 'none'; void d.offsetWidth; d.style.animation = ''; d.style.left = (L ? top.left / 2 : innerWidth / 2) + 'px'; d.style.top = innerHeight * (low ? (L ? 0.73 : 0.66) : (L ? 0.27 : 0.34)) + 'px';
  }
  function duelEnd(b) { const c = $('duel').querySelectorAll('.cd'); if (!c.length) return; c[0].classList.add(b.result === 'att' ? 'win' : 'lose'); c[1].classList.add(b.result === 'def' ? 'win' : 'lose'); $('duel').classList.add('done'); clearTimeout(duelT); duelT = setTimeout(() => $('duel').classList.add('hidden'), 1900); }
  const stage = (b) => view.battle({ attKey: b.attId, defKey: b.defId, from: b.from, to: b.to, att: b.att, def: b.def, result: b.result }, { reveal() { snd('reveal'); duel(b); }, hit() { snd(b.def === 11 ? (b.result === 'att' ? 'defuse' : 'boom') : 'clash'); vib(b.def === 11 && b.result === 'def' ? [90, 40, 160] : [35, 30, 60]); duelEnd(b); } });

  // ---------- fila de estados (cada um espera a animação do anterior) ----------
  function push(s) { queue.push(s); pump(); }
  async function pump() {
    if (pumping) return; pumping = true; const ep = epoch;
    while (queue.length && ep === epoch) {
      const p = S, s = queue.shift(); S = s; sel = null; hintMv = null;
      try {
        if (s.phase === 'waiting') { showWaiting(); continue; } if (waiting) { waiting = false; closeModal(); }
        if (s.phase === 'setup') { if (!p || p.phase !== 'setup') { ended = null; if ($('modal').childElementCount) closeModal(); if (!s.meReady) startSetup(); } enter(); await refresh({ stagger: !p || p.phase !== 'setup' }); continue; }
        if (!p || p.phase === 'waiting') { enter(); await refresh({ instant: true }); } else if (p.phase === 'setup') { enter(); await view.setPieces(pieceList(s).filter((x) => x.team === s.you), { instant: true }); await refresh({ stagger: true }); } else if (s.n === p.n + 1) {
          view.setHints({}); if (s.lastMove && s.turn === s.you) await view.focus(s.lastMove.to[0], s.lastMove.to[1]); if (s.lastBattle) { await stage(s.lastBattle); if (ep !== epoch) break; } else { const m = s.lastMove; snd(Math.abs(m.from[0] - m.to[0]) + Math.abs(m.from[1] - m.to[1]) > 2 ? 'run' : 'move'); } await refresh();
        } else await refresh();
        if (ep !== epoch) break; hud(); if (s.phase === 'over' && !ended) { ended = true; await finale(p); } else if (s.phase === 'play' && s.turn === s.you && (!p || p.turn !== s.turn || p.phase !== 'play') && !queue.length) { snd('turn'); if (mode === 'net') vib(60); }
      } catch (e) { console.error(e); }
    }
    pumping = false; if (queue.length) pump(); else if (mode === 'ai' && ep === epoch) aiTurn();
  }
  function enter() { document.body.classList.remove('menu'); vis('hud', true); view.orbit(false); hud(); panel(); relayout(); }

  const REASON = () => { const w = S.winner === S.you; return { flag: w ? 'Você capturou a bandeira inimiga' : 'Sua bandeira foi capturada', nomoves: w ? 'O inimigo ficou sem movimentos' : 'Você ficou sem movimentos', resign: w ? foeName() + ' desistiu' : 'Você desistiu', draw: 'Nenhum exército conseguiu vencer' }[S.reason] || ''; };
  async function finale(p) {
    if (!p) return showEnd(); const w = S.winner == null ? null : S.winner === S.you, st = store.get('stats', {}), k = mode === 'ai' ? 'a' + ai.level : 'net', q = (st[k] = st[k] || [0, 0, 0]); q[w === null ? 2 : w ? 0 : 1]++; st.streak = w ? (st.streak || 0) + 1 : 0; st.best = Math.max(st.best || 0, st.streak); store.set('stats', st); if (mode === 'ai') store.set('ai', null);
    const ep = epoch; snd(w ? 'win' : 'lose'); vib(w ? [60, 60, 60, 60, 200] : 300); if (w) view.celebrate(S.you); await new Promise((r) => setTimeout(r, w ? 2300 : 1500)); if (ep === epoch) showEnd();
  }
  function showEnd() {
    if (!S || S.phase !== 'over') return; const w = S.winner == null ? null : S.winner === S.you, won = S.log.filter((b) => (b[1] === S.you ? b[4] === 'att' : b[4] === 'def')).length;
    const again = mode === 'net' && S.rematch.me ? 'Aguardando adversário…' : mode === 'net' && S.rematch.opp ? 'Aceitar revanche' : 'Jogar de novo'; const b = button(again, 'gold', () => act('rematch', {}).then(() => { if (mode === 'net') closeModal(); toast(mode === 'net' ? 'Pedido de revanche enviado' : 'Nova batalha!'); }).catch((e) => toast(e.message))); b.disabled = mode === 'net' && S.rematch.me;
    modal(`<h2>${w === null ? 'Empate' : w ? 'Vitória!' : 'Derrota'}</h2><p>${esc(REASON())}</p><div class="nums"><div><b>${S.n}</b>jogadas</div><div><b>${won}/${S.log.length}</b>combates</div><div><b>${S.lost[1 - S.you].length}</b>capturas</div><div><b>${S.lost[S.you].length}</b>baixas</div></div>`, [b, row(button('Ver replay', '', openReplay), button('Ver tabuleiro', '', closeModal)), button('Menu principal', 'slim', () => { closeModal(); leave(); })], { cls: 'end ' + (w ? 'won' : 'lost') });
  }

  // ---------- replay ----------
  function openReplay() {
    closeModal(); const r = S.replay, you = S.you; if (!r) return; const conv = (s) => s.map((x) => ({ r: x[0], c: x[1], rank: x[2] }));
    const save = { first: r.first === you ? 0 : 1, setups: [conv(r.setups[you]), conv(r.setups[1 - you])], moves: r.moves, over: null }; rp = { save, cur: R.Game.load(save, 0), n: 0, playing: false, total: r.moves.length }; zoomed = false; view.setZoom(1); hud(); panel(); relayout(); refresh({ instant: true }).then(() => rpPlay(true));
  }
  const rpPieces = () => { const o = []; rp.cur.board.forEach((rw, r) => rw.forEach((p, c) => { if (p) o.push({ key: 'r' + p.id, r, c, team: p.owner ? 1 - S.you : S.you, rank: p.rank }); })); return o; };
  const rpHints = () => { const m = rp.cur.lastMove; return m ? { last: [m.from, m.to] } : {}; };
  function rpGo(n) { rpPlay(false); rp.n = Math.max(0, Math.min(rp.total, n)); rp.cur = R.Game.load(rp.save, rp.n); refresh({ instant: true }); hud(); panel(); }
  async function rpStep() {
    if (!rp || rp.n >= rp.total) return false; const me = rp, m = rp.save.moves[rp.n++]; rp.cur.move(rp.cur.turn, m.slice(0, 2), m.slice(2)); const b = rp.cur.lastBattle; hud(); const sl = $('panel').querySelector('input'); if (sl) sl.value = rp.n; snd(b ? (b.def === 11 && b.result === 'def' ? 'boom' : 'clash') : 'move'); view.setHints(rpHints()); await view.setPieces(rpPieces(), { dur: 210 }); return rp === me;
  }
  async function rpPlay(on) { if (!rp) return; const me = rp; me.playing = on; panel(); const tk = (me.tk = (me.tk || 0) + 1); while (rp === me && me.playing && me.tk === tk) { const b = await rpStep(); if (!b) break; await new Promise((r) => setTimeout(r, me.cur.lastBattle ? 520 : 130)); } if (rp === me && me.tk === tk && me.n >= me.total) { me.playing = false; panel(); } }
  function rpPanel(p) {
    const ic = (n, fn, l) => { const b = h(`<button class="btn slim" aria-label="${l}">${ICON[n]}</button>`); b.onclick = fn; return b; }, sl = h(`<input type="range" min="0" max="${rp.total}" value="${rp.n}" aria-label="Jogada">`); sl.oninput = () => { rp.playing = false; rp.tk++; rp.n = +sl.value; rp.cur = R.Game.load(rp.save, rp.n); refresh({ instant: true }); hud(); };
    p.append(sl, row(ic('first', () => rpGo(0), 'Início'), ic('prev', () => rpGo(rp.n - 1), 'Voltar'), ic(rp.playing ? 'pause' : 'play', () => { if (rp.n >= rp.total) rpGo(0); rpPlay(!rp.playing); }, 'Tocar'), ic('next', () => { rpPlay(false); rpStep(); }, 'Avançar')), button('Sair do replay', 'slim', closeReplay)); relayout();
  }
  function closeReplay() { rp = null; hud(); panel(); relayout(); refresh({ instant: true }); }

  // ---------- contra a máquina ----------
  function keepAI() { if (mode === 'ai' && ai && ai.game.phase === 'play') store.set('ai', { save: ai.game.save(), level: ai.level, undo: ai.undo, hint: ai.hint, marks }); }
  function aiState() { const v = ai.game.view(0); v.meReady = ai.game.phase !== 'setup'; v.opp = { joined: true, connected: true, ready: true, name: '' }; v.rematch = { me: false, opp: true }; return JSON.parse(JSON.stringify(v)); }
  function startAI(level) { reset('ai'); opt.level = level; saveOpt(); store.set('ai', null); ai = { game: new R.Game(0), level, undo: 3, hint: 3 }; push(aiState()); }
  function resumeAI() { const d = store.get('ai', null); if (!d) return; try { const g = R.Game.load(d.save); reset('ai'); ai = { game: g, level: d.level, undo: d.undo, hint: d.hint }; marks = d.marks || {}; push(aiState()); } catch (e) { store.set('ai', null); toast('A partida salva não pôde ser aberta'); paintMenu(); } }
  let thinking = false;
  async function aiTurn() {
    const a = ai; if (!a || thinking || a.game.phase !== 'play' || a.game.turn !== 1) return; thinking = true; const g = a.game, ep = epoch;
    try { const t = Date.now(), m = await AI.choose(g, 1, a.level, { budget: a.level === 3 ? 1100 : 500 }); await new Promise((r) => setTimeout(r, Math.max(0, 420 - (Date.now() - t)))); if (ep !== epoch || ai !== a || a.game !== g || g.phase !== 'play') return; g.move(1, m.slice(0, 2), m.slice(2)); keepAI(); push(aiState()); } finally { thinking = false; if (ai && ai.game !== g && !pumping) aiTurn(); }
  }
  function undo() { if (!ai || !ai.undo || ai.game.phase !== 'play' || ai.game.turn !== 0 || pumping) return; if (ai.game.moves.length < 2) return toast('Ainda não há jogada para desfazer'); ai.undo--; ai.game = R.Game.load(ai.game.save(), ai.game.moves.length - 2); keepAI(); push(aiState()); }
  async function hint() { if (!ai || !ai.hint || S.turn !== 0 || pumping || S.phase !== 'play') return toast('Espere a sua vez'); const g = ai.game, n = g.moves.length; tapsLock = true; toast('Analisando…'); const m = await AI.choose(g, 0, 3, { budget: 900 }); tapsLock = false; if (!ai || ai.game !== g || g.moves.length !== n) return; ai.hint--; keepAI(); hintMv = m; sel = m.slice(0, 2); view.setHints(hints()); tools(); toast('Sugestão marcada em verde'); }

  // ---------- rede ----------
  let netDown = false, waiting = false, hosting = false;
  const call = async (base, name, body) => { let r; try { r = await fetch(base + '/api/' + name, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); } catch (e) { throw new Error('Sem resposta do outro celular. Confira o Wi-Fi.'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Erro de conexão'); return j; };
  async function act(name, b) {
    if (mode === 'net') return call(net.base, name, Object.assign({ code: net.code, token: net.token }, b)); const g = ai.game;
    if (name === 'ready') { g.setSetup(0, b.placement); g.setSetup(1, R.aiSetup()); g.start(); } else if (name === 'move') g.move(0, b.from, b.to); else if (name === 'resign') g.resign(0); else if (name === 'rematch') { ai.game = new R.Game(1 - g.first); ai.undo = ai.hint = 3; marks = {}; closeModal(); }
    keepAI(); push(aiState()); return {};
  }
  async function openNet(base, name, body) { const j = await call(base, name, Object.assign({ name: opt.name }, body)); reset('net'); net = { base, code: j.code, token: j.token }; store.set('net', net); connect(); }
  function connect() {
    if (es) es.close(); const n = net, q = `?code=${n.code}&token=${n.token}`; es = new EventSource(n.base + '/api/events' + q);
    es.addEventListener('state', (e) => { if (net !== n) return; const s = JSON.parse(e.data), was = netDown; netDown = false; const last = queue.length ? queue[queue.length - 1] : S;
      if (last && s.phase === last.phase && s.n === last.n && s.meReady === last.meReady && s.phase !== 'waiting') { Object.assign(last, { opp: s.opp, rematch: s.rematch }); if (last === S) { hud(); if (S.phase === 'over' && $('modal').querySelector('.end')) showEnd(); else if (S.phase === 'over' && s.rematch.opp && !s.rematch.me) toast(foeName() + ' quer revanche!'); if (S.phase === 'setup' && S.meReady) panel(); } } else push(s); if (was) hud(); });
    es.addEventListener('emote', (e) => { const d = JSON.parse(e.data); bubble(d.e, d.mine); });
    es.onerror = async () => { if (net !== n) return; netDown = true; if (S) hud(); try { const r = await fetch(n.base + '/api/check' + q); if (r.status === 404 && net === n) { store.set('net', null); leave(); toast('Essa partida não existe mais'); } } catch (e) { /* segue tentando */ } if (net === n && es && es.readyState === 2) setTimeout(() => { if (net === n && es.readyState === 2) connect(); }, 1500); };
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && net && (!es || es.readyState === 2)) connect(); });
  async function showWaiting() {
    waiting = true; const j = await fetch(net.base + '/api/info').then((r) => r.json()).catch(() => ({ urls: [] })); if (!waiting || !net) return; const u = (j.urls || [])[0] || (Host ? '' : location.origin); let qr = '';
    if (u) for (let i = 0; i < 3 && !qr; i++) try { // o QR é um extra: se falhar, o código e a lista bastam
      const q = window.qrcode(0, 'M'); q.addData(u + '/?code=' + net.code); q.make(); qr = `<div><div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div></div>`;
    } catch (e) { console.warn('QR', e); }
    modal(`<h2>Chame o adversário</h2><div class="join">${qr}<div><p>Código da sala</p><div class="code">${net.code}</div></div></div><p><b>Com o app:</b> toque em “Dois celulares” e a sua partida aparece na lista.<br><b>Sem o app:</b> ${qr ? 'aponte a câmera para o QR code ou ' : ''}abra no navegador</p>${u ? `<div class="url">${esc(u)}</div>` : '<p>Conecte este celular ao Wi-Fi para o outro conseguir entrar.</p>'}`, [Host && Host.share && u ? button('Enviar convite', 'slim', () => Host.share('Vamos jogar Combate? No mesmo Wi-Fi, abra: ' + u + '/?code=' + net.code)) : null, button('Cancelar', 'slim', () => { waiting = false; closeModal(); leave(); })], { lock: true });
  }
  let scan = 0; function netMenu() {
    const name = h(`<input type="text" maxlength="14" placeholder="Seu apelido" value="${esc(opt.name)}" autocomplete="off">`); name.oninput = () => { opt.name = name.value.trim(); saveOpt(); };
    const create = button('Criar partida', 'red', async () => { try { let base = ''; if (Host) { const e = Host.host(); if (e) return toast(e); hosting = true; base = 'http://127.0.0.1:3000'; } closeModal(); for (let i = 0; ; i++) try { await openNet(base, 'create'); break; } catch (e) { if (!Host || i > 5) throw e; await new Promise((r) => setTimeout(r, 300)); } } catch (e) { toast(e.message); } });
    const list = h('<div class="lvs"></div>'), code = h(`<input type="text" inputmode="${Host ? 'text' : 'numeric'}" maxlength="${Host ? 40 : 4}" placeholder="${Host ? 'IP e código, ex.: 192.168.0.15 1234' : 'Código de 4 números'}" autocomplete="off">`);
    const go = (base, c) => { closeModal(); openNet(base, 'join', { code: c }).catch((e) => toast(e.message)); };
    const enterBtn = button('Entrar', 'blue', () => { const v = code.value.trim().replace(/^https?:\/\//, ''); if (!Host) return /^\d{4}$/.test(v) ? go('', v) : toast('Digite os 4 números'); const m = /^(\d+\.\d+\.\d+\.\d+)(?::(\d+))?\D+(\d{4})$/.exec(v); if (!m) return toast('Digite o IP, um espaço e o código'); go(`http://${m[1]}:${m[2] || 3000}`, m[3]); });
    const id = ++scan; modal('<h2>Dois celulares</h2>', [name, create, h('<h3>Entrar numa partida</h3>'), Host ? list : null, Host ? h('<p id="scanMsg">Procurando partidas no Wi-Fi…</p>') : null, row(code, enterBtn)], { onClose: () => { scan++; } }); enterBtn.parentNode.style.gridTemplateColumns = '1fr 96px';
    if (Host) { window.onHosts = (a) => { if (id !== scan) return; list.replaceChildren(); for (const x of a) { const b = h(`<button class="host"><span>${esc(x.name || 'Partida ' + x.code)}</span><span>Entrar</span></button>`); b.onclick = () => go(`http://${x.ip}:${x.port}`, x.code); list.appendChild(b); } $('scanMsg').textContent = a.length ? 'Toque para entrar' : 'Nenhuma ainda. Peça para o outro criar a partida; continuo procurando…'; setTimeout(() => { if (id === scan) Host.discover(); }, 900); }; Host.discover(); }
  }

  // ---------- menu ----------
  function reset(m) { epoch++; mode = m; queue = []; S = null; sel = null; hintMv = null; marks = {}; ended = null; rp = null; waiting = false; netDown = false; tapsLock = false; zoomed = false; if (view) view.setZoom(1); if (es) { es.close(); es = null; } net = null; ai = null; $('duel').classList.add('hidden'); }
  function leave() { keepAI(); if (mode === 'net') { store.set('net', null); if (hosting && Host) { Host.stopHost(); hosting = false; } } reset(null); document.body.classList.add('menu'); vis('hud', false); vis('banner', false); $('vbar').classList.add('off'); view.orbit(true); relayout(); refresh({ instant: true }); paintMenu(); }
  function paintMenu() { const d = store.get('ai', null); $('mResume').innerHTML = d ? `<b>Continuar partida</b><small>Contra ${AI.LEVELS[d.level].name} · jogada ${d.save.moves.length + 1}</small>` : ''; $('mResume').classList.toggle('hidden', !d); $('mAIsub').textContent = 'Quatro níveis, do Recruta ao Marechal'; }
  function levels() { const st = store.get('stats', {}), box = h('<div class="lvs"></div>'); AI.LEVELS.forEach((L, i) => { const s = st['a' + i] || [0, 0, 0], b = h(`<button class="lv ${i === opt.level ? 'on' : ''}"><img src="${Art.emblemUrl([2, 4, 9, 10][i])}"><b>${L.name}</b><small>${L.desc}</small><em>${s[0] || s[1] ? `${s[0]}V ${s[1]}D` : ''}</em></button>`); b.onclick = () => { snd('tap'); closeModal(); startAI(i); }; box.appendChild(b); }); modal('<h2>Escolha o oponente</h2>', [box]); }
  function help() {
    modal(`<h2>Como jogar</h2><p>Capture a <b>bandeira</b> inimiga ou deixe o adversário sem movimentos. Você não vê as patentes dele até lutar.</p><div class="ranks">${R.ORDER.map((k) => `<div><img src="${Art.url(k, 0)}"><span>${R.NAMES[k]}<small>${{ 0: 'Proteja! ×1', 1: 'Vence o Marechal se atacar ×1', 2: 'Corre em linha reta ×8', 3: 'Desarma bombas ×5', 11: 'Elimina quem atacar ×6' }[k] || '×' + R.COUNTS[k]}</small></span></div>`).join('')}</div><ul><li>Cada peça anda uma casa por vez, nunca na diagonal. Os lagos bloqueiam a passagem.</li><li>No combate vence o número maior. Números iguais: os dois saem.</li><li>Bombas e bandeira não se movem. Quem já andou não é nenhuma das duas (ponto dourado).</li><li>O olho vermelho marca as suas peças que o inimigo já conhece.</li><li>Segure o dedo numa peça inimiga para marcar a sua suspeita.</li><li>Use dois dedos para aproximar e arraste para mover a câmera.</li><li>Não vale ir e voltar com a mesma peça mais de 3 vezes. São ${R.QUIET_LIMIT} jogadas sem combate para dar empate.</li></ul>`);
  }
  function statsBox() { const st = store.get('stats', {}), ln = (n, k) => { const s = st[k] || [0, 0, 0]; return `<div class="sw"><span>${n}</span><b>${s[0]}V ${s[1]}D ${s[2]}E</b></div>`; }; modal(`<h2>Placar</h2><div class="nums" style="grid-template-columns:1fr 1fr;text-align:center"><div><b>${st.streak || 0}</b>vitórias seguidas</div><div><b>${st.best || 0}</b>melhor sequência</div></div>${AI.LEVELS.map((L, i) => ln(L.name, 'a' + i)).join('')}${ln('Dois celulares', 'net')}`); }
  function options() {
    const sw = (k, t, sub, fn) => { const b = h(`<button class="sw ${opt[k] ? 'on' : ''}" role="switch" aria-checked="${!!opt[k]}"><span>${t}<small>${sub}</small></span><i></i></button>`); b.onclick = () => { opt[k] = !opt[k]; saveOpt(); b.classList.toggle('on', opt[k]); b.setAttribute('aria-checked', !!opt[k]); if (fn) fn(); snd('tap'); }; return b; };
    modal('<h2>Ajustes</h2>', [sw('sfx', 'Sons', 'Efeitos de combate e movimento', () => Sound.set(opt.sfx)), sw('music', 'Música', 'Marcha no menu e na partida', () => Sound.setMusic(opt.music)), sw('vib', 'Vibração', 'No combate e na sua vez'), sw('dots', 'Ajuda de memória', 'Ponto dourado em inimigos que já andaram', () => refresh()), sw('d3', 'Tabuleiro 3D', 'Desligue se o celular ficar lento', makeView)]);
  }
  $('menuBtn').innerHTML = ICON.menu; $('menuBtn').onclick = () => { snd('tap'); if (!S) return; const play = S.phase === 'play'; modal('<h2>Pausa</h2>', [row(button('Como jogar', '', help), button('Ajustes', '', options)), play ? button('Desistir da partida', '', () => ask('Desistir?', 'O adversário vence esta partida.', 'Desistir', () => act('resign', {}).catch((e) => toast(e.message)))) : null, button(mode === 'ai' && play ? 'Salvar e sair' : 'Sair para o menu', 'red', () => { if (mode === 'net' && play) ask('Sair da partida?', 'Sair agora conta como desistência.', 'Sair', () => { act('resign', {}).catch(() => {}).then(leave); }); else { closeModal(); leave(); } })]); };
  for (const [id, fn] of [['mResume', resumeAI], ['mAI', levels], ['mNet', netMenu], ['mHelp', help], ['mStats', statsBox], ['mOpt', options]]) $(id).onclick = () => { snd('tap'); fn(); };
  /** botão voltar do Android: true = tratado aqui */
  window.onBack = () => { if (waiting) { waiting = false; closeModal(); leave(); return true; } if ($('modal').childElementCount) { closeModal(); return true; } if (rp) { closeReplay(); return true; } if (mode) { $('menuBtn').click(); return true; } return false; };

  // ---------- início ----------
  addEventListener('resize', () => { relayout(); setTimeout(relayout, 250); });
  Sound.set(opt.sfx); Sound.setMusic(opt.music);
  const boot = () => {
    makeView(); paintMenu(); const q = new URLSearchParams(location.search), code = q.get('code'), old = store.get('net', null);
    if (old && (!code || code === old.code)) fetch(old.base + `/api/check?code=${old.code}&token=${old.token}`).then((r) => { if (r.ok) { reset('net'); net = old; hosting = !!Host && /127\.0\.0\.1/.test(old.base); connect(); } else { store.set('net', null); if (code) join(); } }).catch(() => store.set('net', null)); else if (code) join();
    function join() { history.replaceState(null, '', location.pathname); if (/^\d{4}$/.test(code)) openNet('', 'join', { code }).catch((e) => toast(e.message)); }
  };
  const fonts = document.fonts ? Promise.all(['700 40px "Barlow Condensed"', '600 20px "Barlow Condensed"', '800 40px "Cinzel"'].map((f) => document.fonts.load(f))) : Promise.resolve();
  Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]).then(boot, boot);
  window.__combate = { get S() { return S; }, get ai() { return ai; }, get mode() { return mode; }, get busy() { return pumping || thinking; }, get rp() { return rp; } };
})();
