// Tabuleiro clássico visto de cima (e reserva para aparelhos sem WebGL 2). Mesma interface de view3d.js.
window.View2D = (function () {
  'use strict';
  function create(host, cb) {
    const wrap = document.createElement('div'), bd = document.createElement('div'); wrap.className = 'view v2'; bd.className = 'bd2'; wrap.appendChild(bd); host.appendChild(wrap);
    for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) { const d = document.createElement('i'); d.className = 'c2' + ((r + c) % 2 ? ' alt' : '') + (Rules.lake(r, c) ? ' lake' : ''); bd.appendChild(d); }
    const hintBox = document.createElement('div'); bd.appendChild(hintBox); const pieces = new Map();
    let rect = { x: 0, y: 0, w: 1, h: 1 }, zoom = 1, cell = 30, px = 0, py = 0, busy = 0, orbit = false;
    const wait = (ms) => new Promise((ok) => { busy++; setTimeout(() => { busy--; ok(); }, ms); });
    const pos = (e, r, c) => { e.style.transform = `translate(${c * 100}%,${r * 100}%)`; };
    const img = (p) => { const d = p.d; p.f.style.backgroundImage = `url(${Art.url(d.rank == null || d.hide ? null : d.rank, d.team)})`; };
    function deco(p) { const d = p.d; p.b.innerHTML = (d.mark != null ? `<img class="mk" src="${Art.emblemUrl(d.mark)}"><b>${d.mark > 0 && d.mark < 11 ? d.mark : ''}</b>` : '') + (d.eye ? '<u></u>' : '') + (d.dot ? '<s></s>' : ''); }
    function setPieces(list, o) {
      o = o || {}; const seen = new Set(); let mv = false;
      for (const d of list) { seen.add(d.key); let p = pieces.get(d.key); if (!p) { const e = document.createElement('div'); e.className = 'p2'; e.innerHTML = '<div class="f2"></div><div class="b2"></div>'; p = { e, f: e.firstChild, b: e.lastChild }; pieces.set(d.key, p); bd.appendChild(e); } else if (p.d.r !== d.r || p.d.c !== d.c) mv = true; p.d = d; p.e.style.transitionDuration = o.instant ? '0s' : ''; pos(p.e, d.r, d.c); img(p); deco(p); }
      for (const [k, p] of [...pieces]) if (!seen.has(k)) { pieces.delete(k); p.e.remove(); } return mv && !o.instant ? wait(260) : Promise.resolve();
    }
    function setHints(h) {
      const x = []; const put = (r, c, k) => x.push(`<i class="h2 ${k}" style="transform:translate(${c * 100}%,${r * 100}%)"></i>`);
      if (h.last) { put(h.last[0][0], h.last[0][1], 'from'); put(h.last[1][0], h.last[1][1], 'to'); } for (const t of h.targets || []) put(t[0], t[1], t[2] ? 'atk' : 'mv'); for (const t of h.hint || []) put(t[0], t[1], 'hint'); if (h.sel) put(h.sel[0], h.sel[1], 'sel'); hintBox.innerHTML = x.join('');
    }
    async function battle(b, on) {
      const A = pieces.get(b.attKey), D = pieces.get(b.defKey); if (!A || !D) return; A.e.style.zIndex = 9; pos(A.e, b.to[0] - Math.sign(b.to[0] - b.from[0]) * 0.45, b.to[1] - Math.sign(b.to[1] - b.from[1]) * 0.45); await wait(280);
      A.d = Object.assign({}, A.d, { rank: b.att, hide: false }); D.d = Object.assign({}, D.d, { rank: b.def, hide: false }); img(A); img(D); if (on && on.reveal) on.reveal(); await wait(850); if (on && on.hit) on.hit();
      if (b.result !== 'def') D.e.classList.add('dead'); if (b.result !== 'att') A.e.classList.add('dead'); await wait(380);
      if (b.result !== 'def') { D.e.remove(); pieces.delete(b.defKey); } if (b.result !== 'att') { A.e.remove(); pieces.delete(b.attKey); } A.e.style.zIndex = '';
    }
    function apply() { const S = cell * 10, mx = Math.max(0, S - rect.w), my = Math.max(0, S - rect.h); px = Math.max(0, Math.min(mx, px)); py = Math.max(0, Math.min(my, py)); bd.style.width = bd.style.height = S + 'px'; bd.style.left = rect.x + (mx ? -px : (rect.w - S) / 2) + 'px'; bd.style.top = rect.y + (my ? -py : (rect.h - S) / 2) + 'px'; if (cb.onView) cb.onView(info()); }
    function info() { const my = cell * 10 - rect.h; return { zoom, scroll: my > 2 ? py / my : null, size: Math.min(1, rect.h / (cell * 10)), fill: Math.max(1, Math.max(rect.w, rect.h) / Math.min(rect.w, rect.h)) }; }
    function layout(r) { if (r) rect = r; cell = (Math.min(rect.w, rect.h) * zoom) / 10; apply(); }
    function setZoom(z) { const f = Math.max(1, Math.min(3, z)) / zoom; px = (px + rect.w / 2) * f - rect.w / 2; py = (py + rect.h) * f - rect.h; zoom *= f; layout(); }
    const at = (e) => { const b = bd.getBoundingClientRect(), r = Math.floor((e.clientY - b.top) / cell), c = Math.floor((e.clientX - b.left) / cell); return Rules.inb(r, c) ? [r, c] : null; };
    let a = null, lt = 0; const ps = new Map();
    wrap.addEventListener('pointerdown', (e) => { if (orbit) return; ps.set(e.pointerId, e); if (ps.size === 2) { const [p, q] = [...ps.values()]; a = { t: 'z', d: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), z: zoom }; return; } const k = at(e); a = { t: 'tap', k, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY }; try { wrap.setPointerCapture(e.pointerId); } catch (x) { /* sintético */ } clearTimeout(lt); lt = setTimeout(() => { if (a && a.t === 'tap' && k && cb.onLong(k)) a = null; }, 430); });
    wrap.addEventListener('pointermove', (e) => { if (!a || !ps.has(e.pointerId)) return; ps.set(e.pointerId, e); if (a.t === 'z') { if (ps.size === 2) { const [p, q] = [...ps.values()]; setZoom((a.z * Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY)) / a.d); } return; } if (a.t === 'tap' && Math.hypot(e.clientX - a.x, e.clientY - a.y) > 9) { clearTimeout(lt); const p = a.k && [...pieces.values()].find((x) => x.d.r === a.k[0] && x.d.c === a.k[1]); a.t = p && cb.canDrag(a.k) ? 'drag' : 'pan'; a.p = p; } if (a.t === 'pan') { px -= e.clientX - a.lx; py -= e.clientY - a.ly; a.lx = e.clientX; a.ly = e.clientY; apply(); } if (a.t === 'drag') { const b = bd.getBoundingClientRect(); a.p.e.style.transitionDuration = '0s'; a.p.e.style.zIndex = 9; pos(a.p.e, (e.clientY - b.top) / cell - 0.6, (e.clientX - b.left) / cell - 0.5); } });
    const end = (e) => { ps.delete(e.pointerId); clearTimeout(lt); const q = a; if (ps.size) return; a = null; if (!q) return; if (q.t === 'drag') { const t = at(e); q.p.e.style.transitionDuration = ''; q.p.e.style.zIndex = ''; if (e.type !== 'pointerup' || !t || !cb.onDrag(q.k, t)) pos(q.p.e, q.k[0], q.k[1]); } else if (q.t === 'tap' && e.type === 'pointerup' && q.k) { const has = [...pieces.values()].some((x) => x.d.r === q.k[0] && x.d.c === q.k[1]); cb.onTap(has ? q.k : null, q.k); } };
    wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
    return { kind: '2d', el: wrap, focus(r, c) { px = (c + 0.5) * cell - rect.w / 2; py = (r + 0.5) * cell - rect.h / 2; apply(); return Promise.resolve(); }, setPieces, setHints, battle, celebrate() {}, layout, setZoom, info, scrollTo(f) { py = f * Math.max(0, cell * 10 - rect.h); apply(); }, orbit(on) { orbit = on; wrap.classList.toggle('dim', on); }, setActive() {}, busy: () => busy > 0, piecesInfo: () => [...pieces.values()].map((p) => p.d),
      cellXY(r, c) { const b = bd.getBoundingClientRect(); return [b.left + (c + 0.5) * cell, b.top + (r + 0.5) * cell]; } };
  }
  return { create, supported: () => true };
})();
