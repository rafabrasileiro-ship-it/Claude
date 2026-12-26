// O molde de um carro: a lista de nós (pontos com massa) e de vigas (molas com limite) montada a partir do esqueleto dele.
// Um molde serve para todos os carros iguais; o que amassa em cada um fica em lataria.js. Sem nada de desenho.
import { ESQUELETOS } from './esqueletos.js';

export const PASSO_FINO = 1 / 1920;                         // segundos de cada passo da estrutura
/** Tipos de viga: comum, apoio (só segura quando aperta) e corda (só segura quando estica). */
export const COMUM = 0, APOIO = 1, CORDA = 2;

/** Peças que podem se soltar do corpo. A ordem é o número gravado em cada vértice dos modelos (arte/kit.py, PECAS). */
export const PECAS = ['corpo', 'motor', 'capo', 'mala', 'choque_d', 'choque_t', 'porta_de', 'porta_dd', 'porta_te', 'porta_td', 'bau', 'roda_0', 'roda_1', 'roda_2', 'roda_3'];
const NUM = Object.fromEntries(PECAS.map((n, i) => [n, i]));

const moldes = new Map();
/** Molde do carro `id` com a ficha já preparada (dirige.js). */
export function moldeDe(id, ficha) { let m = moldes.get(id); if (!m) moldes.set(id, m = new Molde(id, ficha)); return m; }

/** Plano que passa pelos quatro nós de q (normal em f[0..2], distância em f[3]), nas posições P. */
export function planoDe(q, P, f) {
  const [a, b, c, d] = q.n, mx = (P[a] + P[b]) / 2, my = (P[a + 1] + P[b + 1]) / 2, mz = (P[a + 2] + P[b + 2]) / 2, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = (P[c] + P[d]) / 2 - mx, vy = (P[c + 1] + P[d + 1]) / 2 - my, vz = (P[c + 2] + P[d + 2]) / 2 - mz; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const k = q.s / (Math.sqrt(x * x + y * y + z * z) || 1); f[0] = x *= k; f[1] = y *= k; f[2] = z *= k; f[3] = x * (mx + vx / 2) + y * (my + vy / 2) + z * (mz + vz / 2) + q.o; return f;
}

export class Molde {
  constructor(id, f, esqueleto) {
    const e = esqueleto || ESQUELETOS[id], M = f.massa, F = e.fatias, nF = F.length, P0 = e.painel, P1 = e.fundo; this.id = id; this.f = f; this.e = e; this.semente = 7 + id.length * 13;
    const X = [], peso = [], dono = [], por = new Map(), vigas = [], tris = [], ja = new Set(), grupos = []; this.grupos = grupos;
    const no = (n, x, y, z, w, p = 0) => { const i = peso.length; por.set(n, i); X.push(x, y, z); peso.push(w); dono.push(p); return i; }, N = n => por.get(n), tem = n => por.has(n), L = ['e', 'd'];
    const dist = (i, j) => Math.hypot(X[i * 3] - X[j * 3], X[i * 3 + 1] - X[j * 3 + 1], X[i * 3 + 2] - X[j * 3 + 2]);
    /** Viga entre dois nós. y: força em que cede, em newtons por quilo do carro. Opções: tipo, k (dureza), rup (quanto estica até quebrar), folga (comprimento em que começa a segurar), grupo, max (força em que arrebenta). */
    const viga = (a, b, y, o = {}) => { const i = typeof a === 'string' ? N(a) : a, j = typeof b === 'string' ? N(b) : b; if (i === undefined || j === undefined || i === j) return; const c = Math.min(i, j) * 1000 + Math.max(i, j) + (o.tipo || 0) * 1e6; if (ja.has(c)) return; ja.add(c); if (o.grupo) o.grupo.vigas.push(vigas.length); vigas.push({ i, j, y: y * M, tipo: o.tipo || 0, k: o.k || 0.11, rup: o.rup || 1.9, L: dist(i, j) * (o.folga || 1), max: (o.max || 0) * M, g: o.grupo ? o.grupo.n : -1 }); };
    const grupo = (peca, tipo) => { const g = { n: grupos.length, peca, tipo, vigas: [] }; grupos.push(g); return g; };
    const tri = (a, b, c, p = 0) => { const q = [a, b, c].map(n => typeof n === 'string' ? N(n) : n); if (q.some(n => n === undefined) || new Set(q).size < 3) return; tris.push([...q, p]); };

    /* ---------------------------------------------------------------- nós do corpo */
    F.forEach(([z, xa, ya, xb, yb, xc, yc, xd, yd, ym], s) => {
      const solto = xb - xc > 0.12 && s < P1 ? 0.55 : 0.8, dz = s === 0 ? e.frente || 0 : 0; for (const [l, q] of [['e', 1], ['d', -1]]) { no(`a${s}${l}`, q * xa, ya, z, 1.5); no(`b${s}${l}`, q * xb, yb, z + dz, solto); no(`c${s}${l}`, q * xc, yc, z + dz * 0.8, 0.8); if (xd) no(`d${s}${l}`, q * xd, yd, z, 0.6); }
      if (ym) no(`m${s}`, 0, ym, z, xd ? 0.6 : 1.1);
    });
    e.teto.forEach(([z, x, y, ym], k) => { no(`t${k}e`, x, y, z, 0.7); no(`t${k}d`, -x, y, z, 0.7); no(`g${k}`, 0, ym, z, 0.7); }); const nT = e.teto.length;
    // quanto cada trecho aguenta: a ponta amassa primeiro, a cabine por último
    const zona = s => s >= P0 && s < P1 ? 2.1 : s < P0 ? 0.55 + 0.62 * (s + 0.5) / P0 : 0.58 + 0.60 * (nF - 1.5 - s) / Math.max(1, nF - 1 - P1), dentro = s => s === P0 || s === P1 ? 2.2 : s > P0 && s < P1 ? 2.6 : s < P0 ? zona(Math.min(s, P0 - 1)) : zona(Math.max(s - 1, P1));
    for (let s = 0; s < nF; s++) {
      const k = dentro(s), a = `a${s}`, b = `b${s}`, c = `c${s}`, d = `d${s}`, m = `m${s}`, cab = s >= P0 && s <= P1; const w = cab ? 0.42 : 1; viga(a + 'e', a + 'd', 20 * k * w, { k: 0.14 }); if (s === 0 || s === nF - 1 || cab) { viga(c + 'e', c + 'd', 9 * k * w); viga(b + 'e', b + 'd', 7 * k * w); } viga(a + 'e', c + 'd', 6 * k * w); viga(a + 'd', c + 'e', 6 * k * w);
      for (const l of L) { const o = l === 'e' ? 'd' : 'e'; viga(a + l, b + l, 9 * k * w); viga(b + l, c + l, 8 * k * w); viga(a + l, c + l, 10 * k); viga(a + l, d + l, 8 * k); viga(c + l, d + l, 7 * k * w); viga(b + l, d + l, 5 * k * w); viga(m, a + l, 8 * k * w); viga(m, c + l, 6 * k * w); viga(m, d + l, 7 * k * w); viga(m, b + l, 5 * k * w); if (tem(m)) viga(d + l, a + o, 5 * k * w); }
      if (tem(d + 'e') && (tem(m) || s === 0)) viga(d + 'e', d + 'd', 8 * k);
      if (s === nF - 1) continue; const q = zona(s), A = `a${s + 1}`, B = `b${s + 1}`, C = `c${s + 1}`, D = `d${s + 1}`, Q = `m${s + 1}`;
      for (const l of L) {
        const o = l === 'e' ? 'd' : 'e'; viga(a + l, A + l, 46 * q, { k: 0.17 }); viga(b + l, B + l, 9 * q); viga(c + l, C + l, 14 * q); viga(d + l, D + l, 9 * q); viga(m, Q, 8 * q); viga(a + l, B + l, 6 * q); viga(b + l, A + l, 6 * q); viga(b + l, C + l, 6 * q); viga(c + l, B + l, 6 * q); viga(a + l, C + l, 7 * q); viga(c + l, A + l, 7 * q); viga(c + l, D + l, 6 * q); viga(d + l, C + l, 6 * q); viga(a + l, D + l, 5 * q); viga(d + l, A + l, 5 * q); viga(a + l, A + o, 9 * q);
        viga(m, A + l, 6 * q); viga(a + l, Q, 6 * q); viga(m, C + l, 4 * q); viga(c + l, Q, 4 * q); viga(m, D + l, 5 * q); viga(d + l, Q, 5 * q);
      }
    }
    for (const l of L) { viga(`a${P0}${l}`, `a${P1}${l}`, 40, { k: 0.12 }); viga(`c${P0}${l}`, `c${P1}${l}`, 26, { k: 0.12 }); viga(`a${P0}${l}`, `c${P1}${l}`, 14); viga(`c${P0}${l}`, `a${P1}${l}`, 14); }
    // chassi comprido: a caçamba não dobra na emenda com a cabine
    for (const [s, t, y] of e.reforco || []) for (const l of L) { viga(`a${s}${l}`, `a${t}${l}`, y, { k: 0.12 }); viga(`c${s}${l}`, `c${t}${l}`, y); viga(`a${s}${l}`, `c${t}${l}`, y); viga(`c${s}${l}`, `a${t}${l}`, y); }
    // teto e colunas
    for (let k = 0; k < nT; k++) {
      viga(`t${k}e`, `t${k}d`, 16); for (const l of L) { const o = l === 'e' ? 'd' : 'e'; viga(`t${k}${l}`, `g${k}`, 12); if (k < nT - 1) { viga(`t${k}${l}`, `t${k + 1}${l}`, 18); viga(`t${k}${l}`, `g${k + 1}`, 9); viga(`g${k}`, `t${k + 1}${l}`, 9); viga(`t${k}${l}`, `t${k + 1}${o}`, 7); }
        // cada ponto do teto se apoia nas três fatias mais perto (coluna e travas) e, nas pontas, no outro lado (vidro colado)
        const zt = e.teto[k][0], perto = F.map((q, s) => [Math.abs(q[0] - zt), s]).filter(q => q[1] >= P0 && q[1] <= Math.max(P1, P0 + 1)).sort((a, b) => a[0] - b[0]).slice(0, 3); perto.forEach(([, s], i) => { viga(`t${k}${l}`, `c${s}${l}`, i ? 6 : 13); if (!i || k === 0 || k === nT - 1) viga(`t${k}${l}`, `c${s}${o}`, i ? 2.5 : 4.5); }); }
    }
    { const u = P1 + 1 < nF && F[P1 + 1][7] ? P1 + 1 : P1, z = nT - 1; for (const l of L) { viga(`d${P0}${l}`, `t0${l}`, 6); viga(`m${P0}`, `t0${l}`, 4); viga(`d${P0}${l}`, 'g0', 4); viga(`a${P0}${l}`, `t0${l}`, 6); viga(`d${u}${l}`, `t${z}${l}`, 6); viga(`m${u}`, `t${z}${l}`, 4); viga(`d${u}${l}`, `g${z}`, 4); viga(`c${u}${l}`, `t${z}${l}`, 7); viga(`c${u}${l}`, `g${z}`, 4); viga(`a${P1}${l}`, `t${z}${l}`, 6); } viga(`m${P0}`, 'g0', 5); viga(`m${u}`, `g${z}`, 4); }

    /* ---------------------------------------------------------------- motor: um bloco que não amassa */
    const [zt, zf, y0, y1, wm] = e.motor, pm = NUM.motor, frente = zf > 0, bl = []; for (const [z, n] of [[zf, 'f'], [zt, 't']]) { bl.push(no(`mo${n}e`, wm, y0, z, 0, pm), no(`mo${n}d`, -wm, y0, z, 0, pm), no(`mo${n}c`, 0, y1, z, 0, pm)); }
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) viga(bl[i], bl[j], 900, { k: 0.16 });
    { const coxim = grupo('motor', 'coxim'); for (const n of ['f', 't']) for (const l of L) { const q = N(`mo${n}${l}`), zz = n === 'f' ? zf : zt, s = F.map((r, i) => [Math.abs(r[0] - zz), i]).sort((a, b) => a[0] - b[0]).slice(0, 3); for (const [, i] of s) { viga(q, `a${i}${l}`, 16, { grupo: coxim, rup: 3 }); viga(q, `a${i}${l === 'e' ? 'd' : 'e'}`, 9, { grupo: coxim, rup: 3 }); viga(`mo${n}c`, `a${i}${l}`, 9, { grupo: coxim, rup: 3 }); } } }
    // batentes: a frente amassada encosta no motor, o motor encosta no painel, a roda encosta na lataria
    { const p = frente ? 0 : nF - 1, a = frente ? 'f' : 't', b = frente ? 't' : 'f', w = frente ? P0 : P1; for (const l of L) { for (const n of ['a', 'c', 'd']) viga(`${n}${p}${l}`, `mo${a}${l}`, 30, { tipo: APOIO, folga: 0.42 }); viga(`d${p}${l}`, `mo${a}c`, 30, { tipo: APOIO, folga: 0.42 }); for (const n of ['a', 'c', 'd']) viga(`${n}${w}${l}`, `mo${b}${l}`, 36, { tipo: APOIO, folga: 0.55 }); } viga(`m${p}`, `mo${a}c`, 40, { tipo: APOIO, folga: 0.42 }); viga(`m${w}`, `mo${b}c`, 40, { tipo: APOIO, folga: 0.55 }); }

    /* ---------------------------------------------------------------- rodas: o cubo, preso por braços ao chassi */
    this.rodas = f.rodas.flatMap(([x, y, z], t) => [1, -1].map((q, i) => { const r = t * 2 + i, l = L[i], n = no(`r${r}`, q * x, y, z, 0, NUM['roda_' + r]), g = grupo('roda_' + r, 'braço'), s = F.map((k, j) => [Math.abs(k[0] - z), j]).sort((a, b) => a[0] - b[0]).slice(0, 3); s.forEach(([, j], i2) => { viga(n, `a${j}${l}`, i2 ? 30 : 42, { grupo: g, rup: 2.1, k: 0.13 }); viga(n, `c${j}${l}`, i2 ? 10 : 18, { grupo: g, rup: 2.1 }); viga(n, `a${j}${l === 'e' ? 'd' : 'e'}`, i2 ? 10 : 16, { grupo: g, rup: 2.1 }); }); return { n, g, base: N(`a${s[0][1]}${l}`) }; }));

    /* ---------------------------------------------------------------- peças que soltam */
    const [cd, ct] = e.choque; for (const [q, n, s, s2] of [[cd, 'choque_d', 0, 1], [ct, 'choque_t', nF - 1, nF - 2]]) {
      const p = NUM[n], [z, w, y, rec] = q, sz = Math.sign(z), ids = [-1, -0.52, 0, 0.52, 1].map((t, i) => no(`${n}${i}`, -t * w, y, z - sz * rec * Math.abs(t) ** 2.2, 0.34, p)); for (let i = 0; i < 4; i++) viga(ids[i], ids[i + 1], 11, { rup: 1.6 }); for (let i = 0; i < 3; i++) viga(ids[i], ids[i + 2], 7, { rup: 1.6 }); viga(ids[0], ids[4], 5, { rup: 1.6 });
      for (const [l, i, j] of [['d', 1, 0], ['e', 3, 4]]) { const g = grupo(n, 'suporte'), o = { grupo: g, max: 8, rup: 1.28 }; viga(ids[i], `a${s}${l}`, 10, o); viga(ids[i], `a${s2}${l}`, 9, o); viga(ids[i], `b${s}${l}`, 5, o); viga(ids[i], tem(`d${s}${l}`) ? `d${s}${l}` : `c${s}${l}`, 6, o); viga(ids[j], `a${s}${l}`, 5, o); viga(ids[j], `b${s}${l}`, 5, o); viga(ids[2], `a${s}${l}`, 6, o); }
      for (const [i, l] of [[0, 'd'], [4, 'e']]) viga(ids[i], `b${s}${l}`, 14, { tipo: APOIO, folga: 0.5 }); for (let i = 0; i < 5; i++) for (const l of L) viga(ids[i], `a${s}${l}`, 14, { tipo: APOIO, folga: 0.5 });
    }
    const tampa = (n, s0, s1, z0 = F[s0][0], z1 = F[s1][0], sinal) => {   // capô e porta-malas: chapa de 3 x 3 com dobradiça de um lado e trinco do outro
      const p = NUM[n], r0 = F[s0], r1 = F[s1], ids = [], na = (z, c) => { let s = s0; while (s < s1 - 1 && F[s + 1][0] > z) s++; const a = F[s], b = F[s + 1], t = Math.max(0, Math.min(1, (a[0] - z) / (a[0] - b[0]))); return a[c] + (b[c] - a[c]) * t; }; for (const k of [0, 0.5, 1]) { const z = z0 + (z1 - z0) * k, u = (r0[0] - z) / (r0[0] - r1[0]), x = na(z, 7), y = na(z, 8) + (k === 0.5 ? 0.01 : 0), ym = r0[9] + (r1[9] - r0[9]) * u + 0.14 * u * (1 - u); ids.push([no(`${n}${k}e`, x * 0.97, y + 0.012, z, 0.42, p), no(`${n}${k}m`, 0, ym + 0.014, z, 0.42, p), no(`${n}${k}d`, -x * 0.97, y + 0.012, z, 0.42, p)]); }
      for (let r = 0; r < 3; r++) { viga(ids[r][0], ids[r][1], 4); viga(ids[r][1], ids[r][2], 4); viga(ids[r][0], ids[r][2], 3); if (r < 2) for (let c = 0; c < 3; c++) { viga(ids[r][c], ids[r + 1][c], 4.5); for (const q of [c - 1, c + 1]) if (q >= 0 && q < 3) viga(ids[r][c], ids[r + 1][q], 3); } } for (let c = 0; c < 3; c++) viga(ids[0][c], ids[2][c], 1.6);
      { const q = no(`${n}q`, 0, X[ids[1][1] * 3 + 1] - 0.13, (z0 + z1) / 2, 0.34, p); for (const r of ids) for (const i of r) viga(q, i, 1.1); }      // a armação por baixo: sem ela a chapa cairia como um pano
      const [h, tr, sh, st] = sinal > 0 ? [ids[2], ids[0], s1, s0] : [ids[0], ids[2], s0, s1], viz = sinal > 0 ? s1 + 1 : s0 - 1; for (const [c, l] of [[0, 'e'], [2, 'd']]) { const g = grupo(n, 'dobradiça'), o = { grupo: g, max: 16, rup: 1.45 }; viga(h[c], `c${sh}${l}`, 7, o); viga(h[c], `a${sh}${l}`, 7, o); viga(h[c], `m${sh}`, 6, o); viga(h[c], `a${viz}${l}`, 7, o); viga(h[c], `c${viz}${l}`, 6, o); viga(h[1], `d${sh}${l}`, 5, o); viga(h[1], `a${viz}${l}`, 5, o); viga(h[c], `d${sh}${l === 'e' ? 'd' : 'e'}`, 5, o); }
      // empurrada contra a cabine, a tampa não desliza para baixo do vidro: ela dobra no meio
      { const q = sinal > 0 ? P0 : tem(`d${P1 + 1}e`) ? P1 + 1 : P1; for (const [c, l] of [[0, 'e'], [2, 'd']]) for (const n2 of [`d${q}${l}`, `c${q}${l}`, `m${q}`]) if (tem(n2)) { viga(h[c], n2, 40, { tipo: APOIO, folga: 0.9, k: 0.2 }); viga(h[1], n2, 40, { tipo: APOIO, folga: 0.9, k: 0.2 }); } }
      { const g = grupo(n, 'trinco'), o = { grupo: g, max: 7, rup: 1.32 }; for (const [c, l] of [[0, 'e'], [2, 'd']]) { viga(tr[c], `a${st}${l}`, 5, o); viga(tr[c], `c${st}${l}`, 4, o); viga(tr[1], `d${st}${l}`, 4, o); viga(tr[1], `a${st}${l}`, 4, o); } }
      // a tampa descansa nas bordas do vão; aberta, ela bate na cabine (lataria.js, cerco)
      for (let s = Math.min(s0, s1); s <= Math.max(s0, s1); s++) for (const [c, l] of [[0, 'e'], [2, 'd']]) for (const r of ids) { viga(r[c], `a${s}${l}`, 9, { tipo: APOIO, folga: 0.93 }); viga(r[1], `a${s}${l}`, 7, { tipo: APOIO, folga: 0.93 }); }
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { tri(ids[r][c], ids[r][c + 1], ids[r + 1][c], p); tri(ids[r + 1][c], ids[r][c + 1], ids[r + 1][c + 1], p); }
    };
    if (e.capo) tampa('capo', e.capo[0], e.capo[1], e.capo[2], e.capo[3], 1); if (e.mala) tampa('mala', e.mala[0], e.mala[1], e.mala[2], e.mala[3], -1);
    e.portas.forEach(([s0, s1], v) => { for (const [l, q] of [['e', 1], ['d', -1]]) {
      const n = `porta_${v ? 't' : 'd'}${l}`, p = NUM[n], A = F[s0], B = F[s1], est = A[3] - A[5] > 0.12, baixo = r => est ? [r[5] - 0.05, r[2] + 0.14] : [r[3] + 0.005, r[4] + 0.03], z0 = A[0] - 0.05, z1 = B[0] + 0.05, [xa, ya] = baixo(A), [xb, yb] = baixo(B), xm = (A[5] + B[5]) / 2 + (est ? 0.02 : 0.015), i = [no(n + 0, q * xa, ya, z0, 0.42, p), no(n + 1, q * (A[5] + 0.01), A[6] - 0.02, z0, 0.42, p), no(n + 2, q * xb, yb, z1, 0.42, p), no(n + 3, q * (B[5] + 0.01), B[6] - 0.02, z1, 0.42, p), no(n + 4, q * xm, (ya + A[6]) / 2 + 0.04, (z0 + z1) / 2, 0.5, p)];
      for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) viga(i[a], i[b], b === 4 ? 5 : 7); const s = s0 + 1, o2 = l === 'e' ? 'd' : 'e', h = { grupo: grupo(n, 'dobradiça'), max: 13, rup: 1.55 }, t = { grupo: grupo(n, 'trinco'), max: 8, rup: 1.22 };
      viga(i[0], `a${s0}${l}`, 9, h); viga(i[0], `c${s0}${l}`, 9, h); viga(i[0], `a${s}${l}`, 8, h); viga(i[0], `a${s0}${o2}`, 7, h); viga(i[1], `a${s0}${l}`, 9, h); viga(i[1], `c${s}${l}`, 8, h); viga(i[1], `a${s}${l}`, 8, h); viga(i[1], `c${s0}${o2}`, 7, h); viga(i[1], `m${s0}`, 7, h);
      viga(i[2], `a${s1}${l}`, 7, t); viga(i[2], `c${s1}${l}`, 7, t); viga(i[2], `a${s1}${o2}`, 6, t); viga(i[3], `a${s1}${l}`, 7, t); viga(i[3], `c${s1}${o2}`, 6, t); viga(i[3], `m${s1}`, 6, t); viga(i[3], `b${s1}${l}`, 6, t);
      // encosta no batente e abre até uns 70 graus
      for (const r of [s0, s, s1]) for (const n2 of ['a', 'c', 'b']) for (const w of i) viga(w, `${n2}${r}${l}`, 10, { tipo: APOIO, folga: 0.72 }); for (const w of i) { viga(w, `m${s}`, 12, { tipo: APOIO, folga: 0.80 }); viga(w, `a${s}${o2}`, 12, { tipo: APOIO, folga: 0.86 }); } for (const w of [i[2], i[3]]) viga(w, `${w === i[2] ? 'a' : 'c'}${s1}${l}`, 26, { tipo: CORDA, folga: Math.abs(z0 - z1) * 1.12 / dist(w, N(`${w === i[2] ? 'a' : 'c'}${s1}${l}`)) });
      for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) tri(i[a], i[b], i[4], p);
    } });
    if (e.bau) { const [z, w, ya, yb, m] = e.bau, p = NUM.bau, s = nF - 1, ids = []; for (const y of [ya, yb]) for (const q of [1, -1]) for (const k of [1, -1]) ids.push(no(`bau${ids.length}`, q * w, y, z + k * m, 0.26, p)); for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) viga(ids[a], ids[b], 5); const g = grupo('bau', 'correia'), o = { grupo: g, max: 7, rup: 1.35 }; for (const [i, l] of [[0, 'e'], [2, 'd'], [4, 'e'], [6, 'd']]) { viga(ids[i], `a${s}${l}`, 6, o); viga(ids[i], `c${s}${l}`, 6, o); viga(ids[i], `a${s - 1}${l}`, 5, o); viga(ids[i], `c${s}${l === 'e' ? 'd' : 'e'}`, 5, o); } for (const [a, b, c, d] of [[1, 3, 5, 7], [0, 1, 4, 5], [2, 3, 6, 7], [4, 5, 6, 7], [0, 1, 2, 3]]) { tri(ids[a], ids[b], ids[c], p); tri(ids[c], ids[b], ids[d], p); } }

    /* ---------------------------------------------------------------- pele: triângulos em que os outros batem */
    const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    for (let s = 0; s < nF - 1; s++) { const t = s + 1; quad(`a${s}e`, `a${s}d`, `a${t}d`, `a${t}e`); for (const l of L) { quad(`a${s}${l}`, `b${s}${l}`, `b${t}${l}`, `a${t}${l}`); quad(`b${s}${l}`, `c${s}${l}`, `c${t}${l}`, `b${t}${l}`); if (tem(`d${s}${l}`) && tem(`d${t}${l}`)) { quad(`c${s}${l}`, `d${s}${l}`, `d${t}${l}`, `c${t}${l}`); if (tem(`m${s}`) && tem(`m${t}`)) quad(`d${s}${l}`, `m${s}`, `m${t}`, `d${t}${l}`); } } }
    for (const s of [0, nF - 1]) { for (const l of L) { tri(`a${s}${l}`, `b${s}${l}`, `c${s}${l}`); if (tem(`d${s}${l}`)) { tri(`a${s}${l}`, `c${s}${l}`, `d${s}${l}`); tri(`a${s}${l}`, `d${s}${l}`, `m${s}`); } } if (tem(`d${s}e`)) tri(`a${s}e`, `m${s}`, `a${s}d`); else quad(`a${s}e`, `c${s}e`, `c${s}d`, `a${s}d`); }
    for (const l of L) {                                    // janelas: faixa entre a linha da cintura e a do teto
      let i = P0, k = 0; while (i < P1 || k < nT - 1) { const zi = i < P1 ? F[i + 1][0] : -1e9, zk = k < nT - 1 ? e.teto[k + 1][0] : -1e9; if (zi > zk) { tri(`c${i}${l}`, `t${k}${l}`, `c${i + 1}${l}`); i++; } else { tri(`c${i}${l}`, `t${k}${l}`, `t${k + 1}${l}`); k++; } } for (k = 0; k < nT - 1; k++) quad(`t${k}${l}`, `g${k}`, `g${k + 1}`, `t${k + 1}${l}`);
      tri(`c${P0}${l}`, `d${P0}${l}`, `t0${l}`); tri(`d${P0}${l}`, `m${P0}`, 'g0'); tri(`d${P0}${l}`, 'g0', `t0${l}`); const u = P1 + 1 < nF && F[P1 + 1][7] ? P1 + 1 : P1, z = nT - 1; if (F[u][7]) { tri(`t${z}${l}`, `g${z}`, `m${u}`); tri(`t${z}${l}`, `m${u}`, `d${u}${l}`); tri(`t${z}${l}`, `d${u}${l}`, `c${u}${l}`); if (u !== P1) tri(`t${z}${l}`, `c${u}${l}`, `c${P1}${l}`); } else tri(`c${P1}${l}`, `t${z}${l}`, `g${z}`);
    } if (!F[Math.min(nF - 1, P1 + 1)][7] && !F[P1][7]) tri(`c${P1}e`, `g${nT - 1}`, `c${P1}d`);

    this.fecha(X, peso, dono, vigas, tris, por); this.vidros = this.envidraca(e, nT); this.cerca(e, nT);
  }
  /** A cabine como um bloco de faces planas: cada uma com quatro nós (dois de baixo, dois de cima, índice x 3), para que lado olha e a folga que cobre o abaulado. */
  cerca({ painel: P0, fundo: P1, fatias: F }, nT) {
    const { por, Z } = this, u = P1 + 1 < F.length && F[P1 + 1][7] ? P1 + 1 : P1, z = nT - 1, N = l => l.map(n => por.get(n)).filter(i => i !== undefined).map(i => i * 3), todos = N([...por.keys()].filter(k => /^[tg]\d/.test(k) || new RegExp(`^c(${P0}|${P1}|${u})[ed]$`).test(k) || k === `m${P0}` || k === `m${u}`)), meio = [0, 1, 2].map(k => todos.reduce((s, i) => s + Z[i + k], 0) / todos.length);
    this.cabine = [[`c${P0}e`, `c${P0}d`, 't0e', 't0d'], [`c${u}e`, `c${u}d`, `t${z}e`, `t${z}d`], [`c${P0}e`, `c${P1}e`, 't0e', `t${z}e`], [`c${P0}d`, `c${P1}d`, 't0d', `t${z}d`], ...(z ? [['t0e', 't0d', `t${z}e`, `t${z}d`]] : [])].map(l => { const q = { n: N(l), s: 1, o: 0 }, f = [0, 0, 0, 0]; planoDe(q, Z, f); if (f[0] * meio[0] + f[1] * meio[1] + f[2] * meio[2] > f[3]) { q.s = -1; planoDe(q, Z, f); } for (const i of todos) q.o = Math.max(q.o, Math.min(0.10, f[0] * Z[i] + f[1] * Z[i + 1] + f[2] * Z[i + 2] - f[3])); q.o += 0.03; return q; }); this.cabNos = Uint16Array.from(new Set(this.cabine.flatMap(q => q.n)));
    // o motor é um bloco: a frente (ou a traseira) amassada empurra ele em vez de passar por dentro. miolo: pontos da lataria que podem encostar nele [nó, nó, quanto entre os dois]
    const nF = F.length, mo = (l, o) => { const q = { n: N(l), s: 1, o: 0 }, f = planoDe(q, Z, [0, 0, 0, 0]), c = [0, 1, 2].map(k => N(['mofe', 'mofd', 'mofc', 'mote', 'motd', 'motc']).reduce((s, i) => s + Z[i + k], 0) / 6); if (f[0] * c[0] + f[1] * c[1] + f[2] * c[2] > f[3]) q.s = -1; q.o = o; return q; };
    this.motor = [mo(['mofe', 'mofd', 'mofc', 'mofc'], 0.07), mo(['mote', 'motd', 'motc', 'motc'], 0.04), mo(['mofe', 'mote', 'mofc', 'motc'], 0.09), mo(['mofd', 'motd', 'mofc', 'motc'], 0.09), mo(['mofe', 'mofd', 'mote', 'motd'], 0.01)]; const mi = [], frente = this.e.motor[1] > 0;
    for (const s of frente ? [0, 1, 2] : [nF - 1, nF - 2]) { for (const k of ['a', 'c', 'd']) { const [i, j] = N([`${k}${s}e`, `${k}${s}d`]); if (j !== undefined) for (const t of [0, 0.25, 0.5, 0.75, 1]) mi.push([i, j, t]); } const [c] = N([`m${s}`]); if (c !== undefined) mi.push([c, c, 0]); } this.miolo = mi;
    // cada fatia continua na frente da que vem atrás dela: a chapa sanfona, não vira do avesso
    const fi = []; for (let s = 0; s < nF - 1; s++) for (const k of ['ae', 'ad', 'be', 'bd', 'ce', 'cd', 'de', 'dd', 'm']) { const a = k === 'm' ? `m${s}` : k[0] + s + k[1], b = k === 'm' ? `m${s + 1}` : k[0] + (s + 1) + k[1]; if (por.has(a) && por.has(b)) fi.push(por.get(a) * 3, por.get(b) * 3); } this.fila = Uint16Array.from(fi);
    // chapa além dos nós das pontas: é ela que encosta primeiro, com o para-choque ainda na frente
    const pele = this.e.pele || [0, 0], n = F.length - 1; for (const [s, g] of [[0, pele[0]], [n, pele[1]]]) for (const k of ['a', 'b', 'c', 'd']) for (const l of ['e', 'd']) { const i = por.get(`${k}${s}${l}`); if (i !== undefined) this.pele[i] = g; } for (const [s, g] of [[0, pele[0]], [n, pele[1]]]) { const i = por.get(`m${s}`); if (i !== undefined) this.pele[i] = g; }
  }
  /** Vidros e lâmpadas: os nós em volta de cada um (índice x 3), o meio dele e quanto a moldura pode torcer até trincar, abrir buraco e cair. */
  envidraca({ painel: P0, fundo: P1, fatias: F }, nT) {
    const { por, X } = this, r = [], u = P1 + 1 < F.length && F[P1 + 1][7] ? P1 + 1 : P1, z = nT - 1, meio = l => [0, 1, 2].map(k => l.reduce((s, i) => s + X[i * 3 + k], 0) / l.length), acha = l => l.map(n => por.get(n)).filter(i => i !== undefined);
    const vidro = (nome, nomes, trinca, buraco, cai) => { const l = acha(nomes), n = [], L = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { n.push(l[i] * 3, l[j] * 3); L.push(Math.hypot(...[0, 1, 2].map(k => X[l[i] * 3 + k] - X[l[j] * 3 + k]))); } const [x, y, w] = meio(l); r.push({ nome, luz: false, n: Uint16Array.from(n), L, trinca, meio: buraco, cai, x, y, z: w }); };
    const luz = (nome, a, b, l) => { vidro(nome, [`a${a}${l}`, `b${a}${l}`, `c${a}${l}`, `b${b}${l}`, `c${b}${l}`], 0.07, 0.11, 0.16); const q = r.at(-1), [x, y, w] = meio(acha([`b${a}${l}`, `c${a}${l}`])); q.luz = true; q.x = x; q.y = y; q.z = w; };
    vidro('frente', [`c${P0}e`, `c${P0}d`, `m${P0}`, 't0e', 't0d', 'g0'], 0.022, 0.07, 0.16); vidro('tras', [`c${u}e`, `c${u}d`, `m${u}`, `t${z}e`, `t${z}d`, `g${z}`], 0.03, 0.04, 0.05); const k = Math.max(1, z >> 1), s = P0 + 1; for (const l of ['e', 'd']) { vidro('lado_d' + l, [`c${P0}${l}`, `c${s}${l}`, `t0${l}`, `t${k}${l}`], 0.03, 0.036, 0.045); vidro('lado_t' + l, [`c${s}${l}`, `c${P1}${l}`, `t${k}${l}`, `t${z}${l}`], 0.03, 0.036, 0.045); }
    const n = F.length - 1; for (const l of ['e', 'd']) luz('farol_' + l, 0, 1, l); for (const l of ['e', 'd']) luz('lanterna_' + l, n, n - 1, l); return r;
  }

  /** Massas (com o centro de massa da ficha), durezas e listas prontas para rodar depressa. */
  fecha(X, peso, dono, vigas, tris, por) {
    const f = this.f, M = f.massa, n = this.n = peso.length, m = this.massa = new Float64Array(n), ehMotor = NUM.motor, roda0 = NUM.roda_0; this.X = Float64Array.from(X); this.dono = Uint8Array.from(dono); this.por = por;
    const mMotor = M * 0.15 / 6, mRoda = M * 0.030; let resto = M, soma = 0; for (let i = 0; i < n; i++) { if (dono[i] === ehMotor) resto -= m[i] = mMotor; else if (dono[i] >= roda0) resto -= m[i] = mRoda; else soma += peso[i]; }
    // o que sobra se espalha pela carroceria; duas voltas de ajuste levam o centro de massa para onde a ficha manda
    let A = 0, B = 0; const alvoY = f.cy * M, alvoZ = f.cz * M; for (let v = 0; v < 12; v++) {
      let s = 0; for (let i = 0; i < n; i++) if (dono[i] !== ehMotor && dono[i] < roda0) { m[i] = peso[i] * Math.max(0.35, 1 + A * (X[i * 3 + 1] - f.cy) + B * (X[i * 3 + 2] - f.cz)); s += m[i]; } const k = resto / s; let my = 0, mz = 0, yy = 0, zz = 0, yz = 0; for (let i = 0; i < n; i++) { if (dono[i] !== ehMotor && dono[i] < roda0) { m[i] *= k; const y = X[i * 3 + 1] - f.cy, z = X[i * 3 + 2] - f.cz, w = peso[i] * k; yy += w * y * y; zz += w * z * z; yz += w * y * z; } my += m[i] * X[i * 3 + 1]; mz += m[i] * X[i * 3 + 2]; }
      const ey = alvoY - my, ez = alvoZ - mz, det = yy * zz - yz * yz || 1; A += (ey * zz - ez * yz) / det * 0.8; B += (ez * yy - ey * yz) / det * 0.8;
    }
    // posições a partir do centro de massa (o mesmo ponto que dirige.js usa)
    const Z = this.Z = new Float64Array(n * 3); for (let i = 0; i < n; i++) { Z[i * 3] = X[i * 3]; Z[i * 3 + 1] = X[i * 3 + 1] - f.cy; Z[i * 3 + 2] = X[i * 3 + 2] - f.cz; } this.inv = m.map(v => 1 / v); this.w3 = new Float64Array(n * 3); this.m3 = new Float64Array(n * 3); for (let i = 0; i < n * 3; i++) { this.w3[i] = this.inv[i / 3 | 0]; this.m3[i] = m[i / 3 | 0]; }
    // vigas em faixas seguidas: primeiro o corpo, depois cada peça que solta (as de dentro dela e as que a prendem ao corpo, com o nó da peça na ponta A)
    const solta = q => q >= NUM.capo && q <= NUM.bau, parte = v => solta(dono[v.i]) ? dono[v.i] : solta(dono[v.j]) ? dono[v.j] : 0; for (const v of vigas) { v.p = parte(v); v.liga = v.p && dono[v.i] !== dono[v.j] ? 1 : 0; if (v.liga && dono[v.i] !== v.p) [v.i, v.j] = [v.j, v.i]; }
    { const ordem = vigas.map((v, i) => i).sort((a, c) => vigas[a].p - vigas[c].p || vigas[a].liga - vigas[c].liga || a - c), novo = []; ordem.forEach((v, i) => { novo[v] = i; }); for (const g of this.grupos) g.vigas = g.vigas.map(i => novo[i]); vigas = ordem.map(i => vigas[i]); }
    const b = this.b = vigas.length, h2 = 1 / (PASSO_FINO * PASSO_FINO); this.A = new Uint16Array(b); this.B = new Uint16Array(b); this.K = new Float64Array(b); this.D = new Float64Array(b); this.L0 = new Float64Array(b); this.Y0 = new Float64Array(b); this.rup = new Float64Array(b); this.max = new Float64Array(b); this.tipo = new Uint8Array(b); this.g = new Int16Array(b);
    const carga = new Float64Array(n); vigas.forEach((v, i) => { const mu = m[v.i] * m[v.j] / (m[v.i] + m[v.j]); this.K[i] = v.k * mu * h2; if (v.tipo === COMUM) { carga[v.i] += this.K[i]; carga[v.j] += this.K[i]; } });
    // nó com viga demais tremeria: a soma das durezas em volta de cada um tem teto
    vigas.forEach((v, i) => { const q = Math.max(carga[v.i] / m[v.i], carga[v.j] / m[v.j]) / h2; if (q > 1.25) this.K[i] *= 1.25 / q; const mu = m[v.i] * m[v.j] / (m[v.i] + m[v.j]); this.A[i] = v.i * 3; this.B[i] = v.j * 3; this.D[i] = 0.075 * 2 * Math.sqrt(this.K[i] * mu); this.L0[i] = v.L; this.Y0[i] = v.y; this.rup[i] = v.rup; this.max[i] = v.max; this.tipo[i] = v.tipo; this.g[i] = v.g; });
    // triângulos virados para fora
    const zmin = Math.min(...this.e.fatias.map(q => q[0])) + 0.5, zmax = this.e.fatias[0][0] - 0.5; this.T = new Uint16Array(tris.length * 3); this.Tp = new Uint8Array(tris.length); this.t = tris.length; tris.forEach(([a, b2, c, p], i) => { const P = q => [X[q * 3], X[q * 3 + 1], X[q * 3 + 2]], A2 = P(a), B2 = P(b2), C2 = P(c), u = B2.map((q, k) => q - A2[k]), v = C2.map((q, k) => q - A2[k]), nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], g = [0, 1, 2].map(k => (A2[k] + B2[k] + C2[k]) / 3), r = p === NUM.bau ? [0, (this.e.bau[2] + this.e.bau[3]) / 2, this.e.bau[0]] : [0, 0.72 * f.alt * 0.62, Math.max(zmin, Math.min(zmax, g[2]))], s = nx * (g[0] - r[0]) + ny * (g[1] - r[1]) + nz * (g[2] - r[2]); this.T[i * 3] = a * 3; this.T[i * 3 + 1] = (s < 0 ? c : b2) * 3; this.T[i * 3 + 2] = (s < 0 ? b2 : c) * 3; this.Tp[i] = p; });
    // bordas dos triângulos e a barra dos para-choques: o que um poste acha pela frente
    const eds = new Map(), borda = (a, c) => { const k = Math.min(a, c) * 1000 + Math.max(a, c); if (!eds.has(k)) eds.set(k, [a * 3, c * 3]); }; for (const [a, b2, c] of tris) { borda(a, b2); borda(b2, c); borda(c, a); } for (const q of ['choque_d', 'choque_t']) for (let i = 0; i < 4; i++) borda(por.get(q + i), por.get(q + (i + 1))); this.bordas = Uint16Array.from([...eds.values()].flat()); this.nb = eds.size;
    const casca = new Set(); for (const [a, c] of eds.values()) { casca.add(a / 3); casca.add(c / 3); } for (const r of this.rodas) casca.add(r.n); this.casca = Uint16Array.from([...casca].sort((a, c) => a - c));
    // a roda é grossa para a frente e fina para o lado
    this.pele = new Float64Array(n); this.raio = new Float64Array(n); this.rodas.forEach((r, i) => { this.raio[r.n] = f.rodas[i >> 1][3] * 0.92; });
    // cabine: é ela que diz onde está o carro
    const c0 = []; for (let s = this.e.painel; s <= this.e.fundo; s++) for (const l of ['e', 'd']) c0.push(por.get(`a${s}${l}`), por.get(`c${s}${l}`)); c0.push(por.get(`m${this.e.painel}`)); this.nucleo = Uint16Array.from(c0);
    // de cada peça: nós (seguidos), vigas de dentro [a, b), vigas que a prendem [b, c), grupos que arrebentam juntos, nós do corpo em que ela se apoia e triângulos
    this.pecas = PECAS.map((nome, p) => {
      const nos = [...dono.keys()].filter(i => dono[i] === p), V = vigas.map((v, i) => v.p === p ? i : -1).filter(i => i >= 0), a = V.length ? V[0] : b, c = V.length ? V.at(-1) + 1 : b, q = V.find(i => vigas[i].liga) ?? c;
      return { nome, p, n0: nos[0] ?? 0, n1: nos.length ? nos.at(-1) + 1 : 0, a, b: q, c, grupos: this.grupos.filter(g => g.peca === nome).map(g => g.n), ancoras: p && solta(p) ? Uint16Array.from(new Set(V.filter(i => vigas[i].liga).map(i => vigas[i].j * 3))) : new Uint16Array(0), tri: Uint16Array.from([...this.Tp.keys()].filter(i => this.Tp[i] === p)) };
    }); this.corpo = this.pecas[0].c;
  }
}
