// Arte original do jogo: emblemas desenhados por código (canvas), usados no 3D, no 2D e nas telas.
window.Art = (function () {
  'use strict';
  // WebViews antigos não têm roundRect
  if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const q = Array.isArray(r) ? r : [r, r, r, r];
    this.moveTo(x + q[0], y); this.arcTo(x + w, y, x + w, y + h, q[1]); this.arcTo(x + w, y + h, x, y + h, q[2]);
    this.arcTo(x, y + h, x, y, q[3]); this.arcTo(x, y, x + w, y, q[0]); this.closePath();
  };
  const TEAMS = [
    { name: 'Vermelho', hi: '#e2574c', mid: '#b3261f', lo: '#6d0f12', edge: '#f3b36a', css: '#e5554b' },
    { name: 'Azul', hi: '#4f93e6', mid: '#1f59ad', lo: '#0c2c63', edge: '#e9c877', css: '#4b92ee' },
  ];
  const IV = '#fff3d6', GD = '#f2c14e', DK = 'rgba(20,10,8,.55)';

  function poly(g, pts, close) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close !== false) g.closePath(); }
  function star(g, x, y, R, r, n, rot) {
    const p = []; for (let i = 0; i < n * 2; i++) { const a = (rot || -Math.PI / 2) + (i * Math.PI) / n, q = i % 2 ? r : R; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
    poly(g, p);
  }
  const fs = (g, f, s, w) => { if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = w || 3; g.stroke(); } };
  function rot(g, a, fn) { g.save(); g.rotate(a); fn(); g.restore(); }
  function sword(g) {
    poly(g, [[-4, 18], [-4, -36], [0, -46], [4, -36], [4, 18]]); fs(g, IV, DK, 2.5);
    g.beginPath(); g.moveTo(0, -38); g.lineTo(0, 16); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.roundRect(-14, 17, 28, 7, 3); fs(g, GD, DK, 2.5);
    g.beginPath(); g.roundRect(-3.5, 24, 7, 14, 2); fs(g, '#8a5a2b', DK, 2);
    g.beginPath(); g.arc(0, 41, 5, 0, 7); fs(g, GD, DK, 2);
  }
  function shieldPath(g, w, h) { g.beginPath(); g.moveTo(0, -h); g.quadraticCurveTo(w * 0.55, -h * 0.72, w, -h * 0.74); g.quadraticCurveTo(w * 1.02, h * 0.38, 0, h); g.quadraticCurveTo(-w * 1.02, h * 0.38, -w, -h * 0.74); g.quadraticCurveTo(-w * 0.55, -h * 0.72, 0, -h); g.closePath(); }

  const EMBLEM = {
    10(g) { // coroa
      poly(g, [[-42, 22], [-46, -20], [-23, 0], [0, -36], [23, 0], [46, -20], [42, 22]]); g.lineJoin = 'round'; fs(g, GD, DK, 3.5);
      g.beginPath(); g.roundRect(-43, 20, 86, 15, 4); fs(g, IV, DK, 3);
      for (const [x, y, r] of [[-46, -23, 6], [0, -40, 7.5], [46, -23, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); fs(g, IV, DK, 2.5); }
      for (const [x, c] of [[-26, '#e2574c'], [0, '#4f93e6'], [26, '#58b368']]) { g.beginPath(); g.arc(x, 27.5, 4.6, 0, 7); fs(g, c); }
    },
    9(g) { // estrela com louros
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
        const a = Math.PI / 2 + s * (0.35 + i * 0.4), x = Math.cos(a) * 41, y = Math.sin(a) * 41;
        g.save(); g.translate(x, y); g.rotate(a + s * 0.95); g.beginPath(); g.ellipse(0, 0, 12, 5.5, 0, 0, 7); fs(g, '#9ccc7a', DK, 2); g.restore();
      }
      star(g, 0, -2, 33, 14, 5); g.lineJoin = 'round'; fs(g, GD, DK, 3.5); star(g, 0, -2, 17, 7.5, 5); fs(g, IV);
    },
    8(g) { // escudo com espadas atrás
      rot(g, 0.85, () => sword(g)); rot(g, -0.85, () => sword(g));
      shieldPath(g, 27, 34); fs(g, GD, DK, 3.5); shieldPath(g, 19, 25); fs(g, '#fff3d6'); star(g, 0, -3, 14, 6, 5); fs(g, '#a33a2c');
    },
    7(g) { rot(g, 0.72, () => sword(g)); rot(g, -0.72, () => sword(g)); }, // espadas cruzadas
    6(g) { // medalha
      poly(g, [[-26, -46], [-8, -46], [10, -6], [-4, 2]]); fs(g, '#5aa05f', DK, 2.5); poly(g, [[26, -46], [8, -46], [-10, -6], [4, 2]]); fs(g, IV, DK, 2.5);
      g.beginPath(); g.arc(0, 20, 27, 0, 7); fs(g, GD, DK, 3.5); g.beginPath(); g.arc(0, 20, 20, 0, 7); fs(g, null, 'rgba(120,70,0,.5)', 2); star(g, 0, 20, 16, 7, 5); fs(g, IV);
    },
    5(g) { // binóculo
      for (const s of [-1, 1]) {
        poly(g, [[s * 8, -30], [s * 24, -30], [s * 41, 18], [s * 5, 18]]); g.lineJoin = 'round'; fs(g, IV, DK, 3);
        g.beginPath(); g.roundRect(s * 16 - 10, -39, 20, 11, 3); fs(g, GD, DK, 2.5);
        g.beginPath(); g.arc(s * 23, 21, 19, 0, 7); fs(g, GD, DK, 3); g.beginPath(); g.arc(s * 23, 21, 12.5, 0, 7); fs(g, '#244a63'); g.beginPath(); g.arc(s * 23 - 4, 17, 4, 0, 7); fs(g, '#bfe3f2');
      }
      g.beginPath(); g.roundRect(-7, -16, 14, 18, 4); fs(g, GD, DK, 2.5);
    },
    4(g) { for (let i = 0; i < 3; i++) { const y = -34 + i * 23; poly(g, [[-40, y + 24], [0, y], [40, y + 24], [40, y + 38], [0, y + 14], [-40, y + 38]]); g.lineJoin = 'round'; fs(g, i === 0 ? GD : IV, DK, 3); } }, // divisas
    3(g) { // alicate cortando o pavio
      g.lineCap = 'round'; g.beginPath(); g.moveTo(-46, -30); g.bezierCurveTo(-30, -48, -16, -22, 0, -34); g.bezierCurveTo(14, -44, 28, -20, 46, -34); g.strokeStyle = DK; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#d9452f'; g.lineWidth = 5; g.stroke();
      for (const s of [-1, 1]) {
        g.save(); g.scale(s, 1);
        g.beginPath(); g.moveTo(3, 2); g.quadraticCurveTo(26, 14, 20, 46); g.strokeStyle = DK; g.lineWidth = 15; g.stroke(); g.strokeStyle = '#e8a23a'; g.lineWidth = 10; g.stroke();
        poly(g, [[-6, 4], [2, -8], [13, -22], [4, -44], [-1, -30], [-9, -8]]); g.lineJoin = 'round'; fs(g, IV, DK, 3); g.restore();
      }
      g.beginPath(); g.arc(0, 1, 7, 0, 7); fs(g, GD, DK, 2.5);
    },
    2(g) { // capacete
      g.beginPath(); g.moveTo(-36, 12); g.bezierCurveTo(-38, -46, 38, -46, 36, 12); g.closePath(); fs(g, '#8fa05f', DK, 3.5);
      g.beginPath(); g.moveTo(-26, 2); g.bezierCurveTo(-24, -26, -8, -30, 2, -30); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
      g.beginPath(); g.moveTo(-48, 16); g.quadraticCurveTo(0, -2, 48, 16); g.quadraticCurveTo(48, 23, 38, 22); g.quadraticCurveTo(0, 8, -38, 22); g.quadraticCurveTo(-48, 23, -48, 16); g.closePath(); fs(g, '#6f8046', DK, 3);
      g.beginPath(); g.moveTo(-28, 21); g.quadraticCurveTo(0, 62, 28, 21); g.strokeStyle = IV; g.lineWidth = 5; g.stroke(); star(g, 0, -10, 11, 4.8, 5); fs(g, GD, DK, 1.5);
    },
    1(g) { // chapéu e óculos
      g.beginPath(); g.moveTo(-26, -8); g.bezierCurveTo(-26, -46, -10, -44, 0, -37); g.bezierCurveTo(10, -44, 26, -46, 26, -8); g.closePath(); fs(g, '#3a3f4d', DK, 3);
      g.beginPath(); g.rect(-26, -17, 52, 9); fs(g, GD); g.beginPath(); g.ellipse(0, -5, 47, 9.5, 0, 0, 7); fs(g, '#4a5061', IV, 2);
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 15, 17, 13, 10.5, 0, 0, 7); fs(g, '#12151c', IV, 4); g.beginPath(); g.moveTo(s * 15 - 6, 14); g.lineTo(s * 15 + 1, 10); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.stroke(); }
      g.beginPath(); g.moveTo(-3, 15); g.quadraticCurveTo(0, 11, 3, 15); g.strokeStyle = IV; g.lineWidth = 4; g.stroke();
      poly(g, [[-34, 46], [-14, 30], [0, 40], [14, 30], [34, 46]]); g.lineJoin = 'round'; fs(g, '#3a3f4d', IV, 2);
    },
    11(g) { // bomba
      g.beginPath(); g.moveTo(14, -20); g.quadraticCurveTo(20, -44, 36, -36); g.strokeStyle = DK; g.lineWidth = 9; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#d9b27a'; g.lineWidth = 5; g.stroke();
      const q = g.createRadialGradient(-14, 0, 3, -2, 12, 36); q.addColorStop(0, '#7d8798'); q.addColorStop(0.35, '#333a47'); q.addColorStop(1, '#0d0f14');
      g.beginPath(); g.arc(-4, 14, 33, 0, 7); fs(g, q, IV, 3); g.save(); g.translate(13, -17); g.rotate(0.6); g.beginPath(); g.roundRect(-10, -6, 20, 12, 3); fs(g, '#5a6373', IV, 2); g.restore();
      star(g, 38, -37, 13, 5, 8); fs(g, '#ff8a2b'); star(g, 38, -37, 7, 3, 8); fs(g, '#fff2a8');
    },
    0(g) { // bandeira
      g.beginPath(); g.roundRect(-33, -44, 7, 92, 3); fs(g, '#c99a5b', DK, 2.5); g.beginPath(); g.arc(-29.5, -46, 6.5, 0, 7); fs(g, GD, DK, 2.5);
      g.beginPath(); g.moveTo(-26, -38); g.bezierCurveTo(-8, -52, 14, -22, 43, -38); g.lineTo(37, -14); g.lineTo(43, 10); g.bezierCurveTo(14, 26, -8, -4, -26, 10); g.closePath(); fs(g, IV, DK, 3.5);
      star(g, 5, -13, 15, 6.5, 5); fs(g, '#c8372d');
    },
  };
  function crest(g, team) { // verso das peças
    shieldPath(g, 36, 44); fs(g, 'rgba(0,0,0,.28)', GD, 4); shieldPath(g, 28, 35);
    fs(g, null, 'rgba(255,243,214,.4)', 2);
    if (team === 0) { star(g, 0, -3, 22, 9, 8); fs(g, GD, DK, 2); g.beginPath(); g.arc(0, -3, 7, 0, 7); fs(g, IV); }
    else { poly(g, [[0, -28], [8, -10], [24, -4], [8, 2], [0, 24], [-8, 2], [-24, -4], [-8, -10]]); fs(g, GD, DK, 2); poly(g, [[0, -14], [7, -4], [0, 6], [-7, -4]]); fs(g, IV); }
  }
  function backdrop(g, team, w, h) {
    const T = TEAMS[team], q = g.createLinearGradient(0, 0, w * 0.35, h); q.addColorStop(0, T.hi); q.addColorStop(0.5, T.mid); q.addColorStop(1, T.lo);
    g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.save(); g.globalAlpha = 0.07; g.strokeStyle = '#fff'; g.lineWidth = w * 0.03; for (let x = -h; x < w; x += w * 0.12) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } g.restore();
  }
  /** desenha a frente (rank 0..11) ou o verso (rank null) ocupando w x h */
  function drawFace(g, rank, team, w, h) {
    backdrop(g, team, w, h);
    const big = rank !== null && rank >= 1 && rank <= 10;
    g.save();
    if (rank === null) { g.translate(w / 2, h * 0.52); g.scale(w / 118, w / 118); crest(g, team); }
    else if (!big) { g.translate(w / 2, h * 0.52); g.scale(w / 122, w / 122); EMBLEM[rank](g); }
    else {
      g.save(); g.translate(w / 2, h * 0.705); g.scale(w / 165, w / 165); EMBLEM[rank](g); g.restore();
      g.font = '700 ' + Math.round(h * 0.47) + 'px "Barlow Condensed",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
      g.lineWidth = h * 0.045; g.strokeStyle = 'rgba(15,6,6,.75)'; g.strokeText(rank, w / 2, h * 0.42); g.fillStyle = '#fffaf0'; g.fillText(rank, w / 2, h * 0.42);
    }
    g.restore();
  }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const urls = new Map();
  /** imagem pronta para CSS (peça com cantos arredondados) */
  function url(rank, team) {
    const k = rank + '/' + team;
    if (!urls.has(k)) {
      const w = 160, h = 192, c = canvas(w, h), g = c.getContext('2d');
      g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, [44, 44, 14, 14]); g.save(); g.clip(); drawFace(g, rank, team, w, h); g.restore();
      g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, [44, 44, 14, 14]);
      g.lineWidth = 6; g.strokeStyle = TEAMS[team].edge; g.stroke(); urls.set(k, c.toDataURL());
    }
    return urls.get(k);
  }
  function emblemUrl(rank) {
    const k = 'e' + rank; if (!urls.has(k)) { const c = canvas(160, 160), g = c.getContext('2d'); g.translate(80, 80); g.scale(1.5, 1.5); EMBLEM[rank](g); urls.set(k, c.toDataURL()); }
    return urls.get(k);
  }
  return { TEAMS, drawFace, url, emblemUrl, canvas, star, reset: () => urls.clear() };
})();
