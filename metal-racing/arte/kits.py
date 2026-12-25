#!/usr/bin/env python3
"""Kits de aerodinâmica e blindagem sob medida: mede a lataria de cada veículo por raios e fabrica as peças no formato dela. Uso: kits.py <assets/gl> <id...>   (grava kNN.bin; com DETALHE=.5, kNNb.bin para a corrida)
Grupos: 0 = lâmina dianteira (aerodinâmica 1), 1 = asa (2), 2 = saias, difusor e aletas (3); 3, 4 e 5 = placas da blindagem 1, 2 e 3.
Nós = peças que voam até o lugar, em coordenadas do veículo. Aerodinâmica: 1 lâmina, 2 e 3 saias, 4 difusor, 5 e 6 aletas, 15 asa. Blindagem: 1 frente, 4 traseira, 5 e 6 teto e porta-malas, 15 tampa do capô (abre com ela), 7 a 10 um lado, 11 a 14 o outro (da frente para trás)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from capo import *
from shapely.geometry import Polygon, box as sbox
from shapely.ops import unary_union
from encaixes_medidas import ENC
FINO = Q > .8; OUT = sys.argv[1] + '/'
NAO = {IDX[k] for k in ('glass', 'tyre', 'lamp', 'tail', 'amber', 'beaconR', 'beaconB', 'nCyan', 'nMag', 'nOra', 'nGre', 'jetglow', 'led', 'signE', 'canvas', 'cloth', 'skin', 'leather')}
# de onde os raios da frente partem e até onde vai o para-choque, quando a ponta do veículo é outra coisa (nariz do caça, broca)
PONTA = {18: (3.35, 3.05), 25: (2.46, 2.42)}
# asa: x do centro, altura acima do apoio (ou z = altura fixa), meia largura, y dos suportes, corda
ASA = {0: (-1.62, .62, .80, .30, .34), 1: (-1.62, .62, .82, .30, .34), 2: (-2.10, .30, .90, .52, .30), 3: (-1.98, .17, .98, .50, .26), 4: (-3.02, .34, 1.18, .72, .42), 5: (-1.66, .22, .80, .46, .28), 6: (-2.52, .32, 1.02, .62, .38), 7: (-1.74, .20, .84, .05, .32), 8: (-2.02, .36, .94, .52, .32), 9: (-3.10, .34, 1.22, .72, .42),
       10: (-1.98, .50, .57, .30, .30), 11: (-1.52, .22, .76, .46, .28), 12: (-1.60, .20, .78, .46, .28), 13: (-1.60, .20, .78, .46, .28), 14: (-2.10, .38, .92, .55, .32), 15: (-2.10, .38, .92, .55, .32), 16: (-1.98, .36, .90, .52, .31), 17: (-2.14, .38, .90, .52, .32), 18: (-2.75, .55, .72, .30, .36), 19: (-3.10, .86, 1.10, .40, .44),
       20: (-2.40, .26, .86, .52, .30), 21: (-2.62, .40, .90, .60, .34), 22: (-.42, .24, .86, .52, .30), 23: (-2.62, .42, 1.0, .66, .36), 24: (-1.96, .46, .74, .30, .32), 25: (-2.12, .26, .86, .52, .30), 26: (-3.86, .34, 1.20, .74, .46), 27: (-2.92, .40, 1.10, .62, .40), 28: (-4.40, .30, 1.36, .86, .46), 29: (-1.48, .17, .66, .44, .28), 30: (-1.86, .34, .84, .70, .28)}
SEM_TOPO = set()
# chapas desenhadas à mão nos veículos abertos: eixo, u0, u1, z0, z1, distância
_porta = lambda u0, u1, w0, w1, d: ('+y', u0, u1, w0, w1, d)
MAIS = {0: [_porta(-.50, .46, .87, 1.21, .535)], 1: [_porta(-.50, .46, .96, 1.31, .565)], 7: [_porta(-.42, .42, 1.17, 1.50, .54)], 20: [_porta(-.75, -.545, .80, 1.215, .884), _porta(-.50, .70, 1.075, 1.222, .884)], 24: [('+x', .27, .64, .40, .92, .74), _porta(-1.36, -.72, 1.56, 1.90, .415)]}

class Corpo:
    """Veículo montado (com a tampa do capô fechada) para medir por raios. Coordenadas de modelagem: +x frente, +y esquerda."""
    def __init__(c, vid):
        c.id = vid; m = Malha(GL + 'v%02d.bin' % vid); P = m.P.copy(); K = m.K.copy()
        for k, n in enumerate(m.nodes):
            if k: P[K == k] += np.array([n[1], -n[2], n[3]])
        L = [(P, m.M, K, np.zeros(len(P), bool))]; f = GL + 'c%02d.bin' % vid
        if os.path.exists(f):
            q = Malha(f); g = q.G == 0; R = q.P.copy()
            for k, n in enumerate(q.nodes):
                if k: R[q.K == k] += np.array([n[1], -n[2], n[3]])
            L.append((R[g], q.M[g], np.zeros(g.sum(), int), np.ones(g.sum(), bool)))
        c.P = np.concatenate([a[0] for a in L]); c.mat = np.concatenate([a[1] for a in L]); c.nd = np.concatenate([a[2] for a in L]); c.lid = np.concatenate([a[3] for a in L]); c.anch = [(int(a[0]), a[1], -a[2], a[3], a[4], -a[5], a[6], a[7]) for a in m.anch]
        c.wheels = [(n[1], -n[2], n[3], n[4]) for n in m.nodes if int(n[0]) == 1 and n[4] > .1]
        T = [m.P[m.K == k] for k, n in enumerate(m.nodes) if int(n[0]) == 1 and n[4] > .1]; c.pneu = max([float(t.reshape(-1, 3)[:, 1].max() - t.reshape(-1, 3)[:, 1].min()) / 2 for t in T if len(t)] or [.15])   # meia largura do pneu
        c.bvh = BVHTree.FromPolygons(c.P.reshape(-1, 3).tolist(), [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(c.P))], all_triangles=True); b = c.nd == 0; c.ib = np.nonzero(b)[0]
        c.bod = BVHTree.FromPolygons(c.P[b].reshape(-1, 3).tolist(), [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(b.sum())], all_triangles=True)
        V = c.P[b].reshape(-1, 3); c.x0, c.y0, c.z0 = V.min(0); c.x1, c.y1, c.z1 = V.max(0); c.L = c.x1 - c.x0; c.xf, c.lf = PONTA.get(vid, (12., c.x1))
    def raio(c, o, d, so=True):
        h = (c.bod if so else c.bvh).ray_cast(Vector(o), Vector(d))
        if h[0] is None: return None
        return np.array(h[0]), np.array(h[1]), (c.ib[h[2]] if so else h[2])
    def mapa(c, eixo, U, W):
        """Mapa de profundidade: eixo '+y', '-y', '-x', '+x'. U = primeira coordenada no plano, W = z. Devolve D (distância para fora), B (superfície boa) e V (vidro)."""
        s = 1 if eixo[0] == '+' else -1; D = np.full((len(U), len(W)), -9.); B = np.zeros(D.shape, bool); G = B.copy()
        for i, u in enumerate(U):
            for j, w in enumerate(W):
                o, d = ((u, s * 9, w), (0, -s, 0)) if eixo[1] == 'y' else ((s * 9, u, w), (-s, 0, 0)); h = c.raio(o, d, False)
                if h is None: continue
                p, n, t = h; k = 1 if eixo[1] == 'y' else 0; D[i, j] = s * p[k]
                if c.nd[t] or c.lid[t]: continue
                G[i, j] = c.mat[t] == IDX['glass'] and abs(n[k]) > .5; B[i, j] = c.mat[t] not in NAO and abs(n[k]) > .74
        return D, B, G

def suave(D, B, lim):
    """Tira os pontos em que a profundidade varia demais na vizinhança."""
    R = B.copy(); E = np.pad(D, 1, mode='edge'); a, b = D.shape; Mx = np.full(D.shape, -99.); Mn = np.full(D.shape, 99.)
    for i in range(3):
        for j in range(3): q = E[i:i + a, j:j + b]; Mx = np.maximum(Mx, q); Mn = np.minimum(Mn, q)
    return R & (Mx - Mn < lim)
def erode(B, n=1):
    for _ in range(n): P = np.pad(B, 1); B = P[1:-1, 1:-1] & P[:-2, 1:-1] & P[2:, 1:-1] & P[1:-1, :-2] & P[1:-1, 2:]
    return B
def fecha(B):
    """Tapa furos de uma célula (frisos, maçanetas)."""
    P = np.pad(B, 1); d = P[1:-1, 1:-1] | P[:-2, 1:-1] | P[2:, 1:-1] | P[1:-1, :-2] | P[1:-1, 2:]; return erode(np.pad(d, 1, mode='edge'), 1)[1:-1, 1:-1] | B
def maior(B, mw, mh, xw, xh):
    """Maior retângulo de células boas com lados mínimos (mw, mh) e máximos (xw, xh)."""
    n, m = B.shape; best = None; H = np.zeros((n, m), int)
    for i in range(n): H[i] = np.where(B[i], (H[i - 1] if i else 0) + 1, 0)
    for i in range(n):
        for j in range(m):
            h = H[i, j]; k = j
            while k >= 0 and h >= mw and j - k < xh:
                h = min(h, H[i, k]); w = j - k + 1
                if h >= mw and w >= mh:
                    a = min(h, xw) * w
                    if best is None or a > best[0]: best = (a, i - min(h, xw) + 1, i, k, j)
                k -= 1
    return best

class Face:
    """Trecho retangular da lataria aproximado por uma superfície suave (quadrática), sempre por fora dela."""
    def __init__(f, D, U, W, i0, i1, j0, j1, eixo):
        u, w = np.meshgrid(U[i0:i1 + 1], W[j0:j1 + 1], indexing='ij'); d = D[i0:i1 + 1, j0:j1 + 1]; f.u0, f.u1, f.w0, f.w1 = U[i0], U[i1], W[j0], W[j1]; f.c = (f.u0 + f.u1) / 2, (f.w0 + f.w1) / 2; f.eixo = eixo; A = f.base(u, w).reshape(-1, 6); f.k = np.linalg.lstsq(A, d.reshape(-1), rcond=None)[0]; r = d.reshape(-1) - A @ f.k; f.sobra = float(np.clip(np.percentile(r, 99.5), 0, .05)); f.erro = float(np.abs(r).max())
    def base(f, u, w): a, b = np.asarray(u, float) - f.c[0], np.asarray(w, float) - f.c[1]; return np.stack([np.ones_like(a), a, b, a * a, a * b, b * b], -1)
    def d(f, u, w): return f.base(u, w) @ f.k + f.sobra
    def p(f, u, w, o):
        q = float(f.d(u, w)) + o; s = 1 if f.eixo[0] == '+' else -1; return (u, s * q, w) if f.eixo[1] == 'y' else (u, w, q) if f.eixo[1] == 'z' else (s * q, u, w)
    def n(f): return np.array({'+y': (0, 1, 0), '-y': (0, -1, 0), '+x': (1, 0, 0), '-x': (-1, 0, 0), '+z': (0, 0, 1)}[f.eixo], float)
    @property
    def lado(f): return f.u1 - f.u0, f.w1 - f.w0

def linhas(a, b, passo, extra=()): n = max(1, int(math.ceil((b - a) / passo))); return sorted(set([round(a + (b - a) * i / n, 4) for i in range(n + 1)] + [round(e, 4) for e in extra if a < e < b]))
def placa(M, f, off, esp, mat, corte=.05, bis=.010, fundo=-.012, passo=.16, vinco=0., m=(.0, .0, .0, .0), dobra=0., solta=False):
    """Placa que acompanha a face: cantos cortados, borda chanfrada. vinco = o quanto o meio salta; dobra = a barra de baixo abre para fora; m = margens (u0, u1, w0, w1); solta = afastada da lataria, com costas."""
    u0, u1, w0, w1 = f.u0 + m[0], f.u1 - m[1], f.w0 + m[2], f.w1 - m[3]; c = min(corte, (u1 - u0) * .35, (w1 - w0) * .35); wm = w0 + (w1 - w0) * .58
    def anel(b):      # contorno e grade encolhidos em b
        W = [w0 + b + (w - w0) * (w1 - w0 - 2 * b) / (w1 - w0) for w in linhas(w0, w1, passo if FINO else .3, (w0 + c, w1 - c) + ((wm,) if vinco else ()))]; R = []
        for w in W: k = max(0, c - (w - w0 - b) - b * .4, c - (w1 - b - w) - b * .4); a, z = u0 + b + k, u1 - b - k; U = linhas(0, 1, passo / (u1 - u0) if FINO else .5); R.append([(a + (z - a) * t, w) for t in U])
        return R
    ext = lambda w: vinco * (1 - abs(w - wm) / ((w1 - wm) if w > wm else (wm - w0))) + dobra * max(0., (w0 + (w1 - w0) * .30 - w) / ((w1 - w0) * .30))
    A = anel(bis); B = anel(0.); V = [f.p(u, w, off + esp + ext(w)) for r in A for u, w in r]; nu = len(A[0]); nw = len(A); F = [[j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i] for j in range(nw - 1) for i in range(nu - 1)]; s = 1 if f.eixo in ('-y', '+x', '+z') else -1
    F = [q if s > 0 else q[::-1] for q in F]; M.mesh(V, F, mat, 24)
    borda = lambda R: [R[0][i] for i in range(nu)] + [R[j][nu - 1] for j in range(1, nw)] + [R[nw - 1][i] for i in range(nu - 2, -1, -1)] + [R[j][0] for j in range(nw - 2, 0, -1)]
    a, b = borda(A), borda(B); L = [[f.p(u, w, off + esp + ext(w)) for u, w in a], [f.p(u, w, off + esp - bis + ext(w)) for u, w in b], [f.p(u, w, (off if solta else fundo) + ext(w) * (1 if solta else 0)) for u, w in b]]; n = len(a); V = sum(L, []); F = [[k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i] for k in range(2) for i in range(n)]
    F = [q[::-1] if s > 0 else q for q in F]; M.mesh(V, F, mat, 24)
    if solta: V = [f.p(u, w, off + ext(w)) for r in B for u, w in r]; F = [[j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i] for j in range(nw - 1) for i in range(nu - 1)]; M.mesh(V, [q[::-1] if s > 0 else q for q in F], 'iron', 24)
    return [(u0 + max(c * .9, .035), w0 + .035), (u1 - max(c * .9, .035), w0 + .035), (u0 + max(c * .9, .035), w1 - .035), (u1 - max(c * .9, .035), w1 - .035)], ext
def parafusos(M, f, pts, off, r=.015, mat='steel', ext=lambda w: 0.):
    if FINO: [M.bolt(f.p(u, w, off + ext(w) - .002), f.n(), r, r * .75, mat) for u, w in pts]
def tijolo(M, f, u, w, lu, lw, off, h, mat, inc=0.):
    """Bloco reativo: caixa chanfrada apoiada na face."""
    p = np.array(f.p(u, w, off)); du = np.array(f.p(u + .02, w, off)) - f.p(u - .02, w, off); dw = np.array(f.p(u, w + .02, off)) - f.p(u, w - .02, off); du /= np.linalg.norm(du); n = np.cross(du, dw); n /= np.linalg.norm(n); n *= 1 if n @ f.n() > 0 else -1; dw = np.cross(n, du) * np.sign(np.cross(n, du) @ dw); b = .012; q = lambda x, y, z: p + du * x + dw * y + n * z
    R = lambda e, z: [q(x * (lu / 2 - e), y * (lw / 2 - e), z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; M.loft([R(0, -.02), R(0, h - b), R(b, h)] if FINO else [R(0, -.02), R(.004, h)], mat, cap=(0, 1), ang=28)
    if FINO: [M.bolt(q(x * lu * .30, 0, h - .001), n, .011, .008, 'iron') for x in (-1, 1)]
def lamelas(M, f, off, mat='steel', n=None, moldura='steel'):
    """Veneziana de aço à frente do vidro ou da grade."""
    (lu, lw) = f.lado; n = n or max(3, int(lw / .085)); g = .022; s = np.sign(f.n().sum())
    for w0, w1, u0, u1 in ((f.w0, f.w0 + g, f.u0, f.u1), (f.w1 - g, f.w1, f.u0, f.u1), (f.w0 + g, f.w1 - g, f.u0, f.u0 + g), (f.w0 + g, f.w1 - g, f.u1 - g, f.u1)):
        um = [u0, (u0 + u1) / 2, u1] if u1 - u0 > .3 else [u0, u1]; M.loft([[f.p(u, w, off + z) for w, z in ((w0, 0), (w1, 0), (w1, .024), (w0, .024))] for u in um], moldura, ang=28)
    for i in range(n):
        w = f.w0 + g + (lw - 2 * g) * (i + .5) / n; h = (lw - 2 * g) / n * .40; um = [f.u0 + g * .5, (f.u0 + f.u1) / 2, f.u1 - g * .5] if lu > .3 else [f.u0 + g * .5, f.u1 - g * .5]; M.loft([[f.p(u, w + a, off + z) for a, z in ((-h, .030), (-h * .7, .036), (h, .006), (h * .7, .000))] for u in um], mat, ang=28)
    if FINO: [M.cyl(f.p(u, w, -.02), f.p(u, w, off + .004), .012, 'iron', seg=6, cap=(0, 0)) for u in (f.u0 + .03, f.u1 - .03) for w in (f.w0 + .015, f.w1 - .015)]

def faces(c):
    """Acha as chapas livres: lados (os dois juntos, para o kit ser simétrico), traseira, frente e janelas."""
    st = .025; e = ENC[c.id]; X = np.arange(c.x0 + .05, c.x1 - .04, st); Z = np.arange(.12, min(c.z1, 3.4), st); Da, Ba, Ga = c.mapa('+y', X, Z); Db, Bb, Gb = c.mapa('-y', X, Z); D = np.maximum(Da, Db); B = Ba & Bb & (np.abs(Da - Db) < .05); G = Ga & Gb
    tapa = np.zeros(B.shape, bool)
    def fora(x0, x1, z0, z1): tapa[np.ix_((X > x0) & (X < x1), (Z > z0) & (Z < z1))] = True
    apc = c.id == 27
    for a in c.anch:
        if a[0] == 4 and not apc: fora(a[1] - .56 * a[7], a[1] + .78 * a[7], a[3] - .21 * a[7], a[3] + .21 * a[7])
        if a[0] == 6 and not apc: fora(a[1] - .25, a[1] + .24, a[3] - .25, a[3] + .26)
        if a[0] == 5 and abs(a[2]) > .72 * c.y1: fora(a[1] - .35, a[1] + .35, a[3] - .10, a[3] + .10)
    if e[3] > .8 * c.y1: fora(e[2] - .7, e[2] + 1.5, e[4] - .55, e[4] + .1)
    B = suave(D, fecha(B & (D > .30 * c.y1)), .042) & ~tapa; S = []; esc = c.L / 5.; xw = int(min(1.15, max(.52, .56 * esc)) / st); xh = int(min(.62, max(.32, .34 * esc ** .8)) / st); R = erode(B); area = 0
    for _ in range(9):
        q = maior(R, int(.20 / st), 5, xw, xh)
        if q is None or q[0] * st * st < .032 * max(.8, esc): break
        _, i0, i1, j0, j1 = q; R[max(0, i0 - 2):i1 + 3, max(0, j0 - 2):j1 + 3] = False; f = Face(D, X, Z, i0, i1, j0, j1, '+y')
        if f.erro < .045: S.append(f)
    J = []; R = erode(suave(D, fecha(G), .06) & ~tapa)
    for _ in range(3):
        q = maior(R, int(.18 / st), int(.13 / st), int(1.0 / st), int(.8 / st))
        if q is None: break
        _, i0, i1, j0, j1 = q; R[max(0, i0 - 2):i1 + 3, max(0, j0 - 2):j1 + 3] = False; f = Face(D, X, Z, i0, i1, j0, j1, '+y')
        if f.erro < .05: J.append(f)
    T = []
    for eixo in ('-x', '+x'):
        Y = np.arange(-c.y1 + .04, c.y1 - .03, st); D, B, _ = c.mapa(eixo, Y, Z); lim = -c.x0 if eixo == '-x' else c.x1; B &= D > lim - .75; t = np.zeros(B.shape, bool)
        if eixo == '-x': t[np.ix_(np.abs(Y) < .48, (Z > e[10] - .08) & (Z < e[10] + .62))] = True; [t.__setitem__(np.ix_(np.abs(Y - a[2]) < .13, np.abs(Z - a[3]) < .13), True) for a in c.anch if a[0] == 5]; [t.__setitem__(np.ix_(np.abs(Y + a[2]) < .13, np.abs(Z - a[3]) < .13), True) for a in c.anch if a[0] == 5]
        B = B & B[::-1]; D = np.maximum(D, D[::-1]); R = erode(suave(D, fecha(B), .035) & ~t & ~t[::-1])
        for _ in range(2 if eixo == '-x' else 1):
            q = maior(R, int(.30 / st), int(.14 / st), int(1.5 / st), int(.45 / st))
            if q is None or q[0] * st * st < .06: break
            _, i0, i1, j0, j1 = q; f = Face(D, Y, Z, i0, i1, j0, j1, eixo); R[max(0, i0 - 2):i1 + 3, max(0, j0 - 2):j1 + 3] = False; R[max(0, len(Y) - i1 - 3):len(Y) - i0 + 2, max(0, j0 - 2):j1 + 3] = False
            if f.erro < .05: T.append(f)
    return S, J, T
def topo(c):
    """Chapas do teto e da tampa traseira, centradas no carro e longe das armas do capô e dos pés da asa."""
    st = .03; e = ENC[c.id]; X = np.arange(c.x0 + .06, c.x1 - .05, st); Y = np.arange(st / 2, c.y1 - .03, st); D = np.full((len(X), len(Y)), -9.); B = np.zeros(D.shape, bool); TL = B.copy(); xa, _, _, ya, _ = ASA[c.id]
    for i, x in enumerate(X):
        for j, y in enumerate(Y):
            a, b = c.raio((x, y, 9), (0, 0, -1), False), c.raio((x, -y, 9), (0, 0, -1), False)
            if a is None or b is None: continue
            D[i, j] = max(a[0][2], b[0][2]); B[i, j] = abs(a[0][2] - b[0][2]) < .04 and all(not c.nd[q[2]] and c.mat[q[2]] not in NAO and q[1][2] > .90 for q in (a, b)); TL[i, j] = c.lid[a[2]] or c.lid[b[2]]
    B &= D > .28 * c.z1; B[np.ix_(np.abs(X - e[0]) < .42, Y < .24)] = False; B[np.ix_(np.abs(X - e[2]) < .5, np.abs(Y - e[3]) < .26)] = False; B[np.ix_(np.abs(X - xa) < .26, np.abs(Y - ya) < .09)] = False; S = []; P = []; k = min(1.6, max(.9, c.L / 5.)); mx = int(1.5 * k / st)
    for tampa in (False, True):      # uma chapa fica inteira na lataria ou inteira na tampa do capô
        M = (TL == tampa) if not tampa else erode(TL); R = suave(D, fecha(B) & M, .035)
        for _ in range(3 if not tampa else 2):
            hw = np.array([len(Y) if r.all() else int(np.argmin(r)) for r in R]); best = None
            for i in range(len(X)):
                m = 99
                for j in range(i, min(len(X), i + mx)):
                    m = min(m, hw[j])
                    if m < 8: break
                    if j - i >= (9 if not tampa else 7) and (best is None or m * (j - i + 1) > best[0]): best = (m * (j - i + 1), i, j, m)
            if best is None or best[0] * st * st * 2 < .20: break
            _, i, j, m = best; m = min(m, int(1.0 * k / st)); R[max(0, i - 2):j + 3] = False; YY = np.concatenate([-Y[:m][::-1], Y[:m]]); DD = np.zeros((len(X), 2 * m)); DD[:, m:] = D[:, :m]; DD[:, :m] = D[:, :m][:, ::-1]; f = Face(DD, X, YY, i, j, 0, 2 * m - 1, '+z'); f.tampa = tampa
            if f.erro < .05: S.append(f)
        for _ in range(2):      # para-lamas e cantos: pares fora do centro
            q = maior(erode(R), 6, 5, int(.8 * k / st), int(.5 * k / st))
            if q is None or q[0] * st * st < .036: break
            _, i0, i1, j0, j1 = q; R[max(0, i0 - 3):i1 + 4, max(0, j0 - 3):j1 + 4] = False
            if Y[j0] < .05: continue
            f = Face(D, X, Y, i0, i1, j0, j1, '+z'); f.tampa = tampa
            if f.erro < .05: P.append(f)
    return S, P
def par_y(f):
    """Chapa do alto fora do centro: a gêmea do outro lado."""
    g = Face.__new__(Face); g.__dict__.update(f.__dict__); g.w0, g.w1 = -f.w1, -f.w0; g.c = (f.c[0], -f.c[1]); g.k = f.k * np.array([1, 1, -1, 1, -1, 1]); return g
def espelho(f): g = Face.__new__(Face); g.__dict__.update(f.__dict__); g.eixo = '-y' if f.eixo == '+y' else f.eixo; return g
def par(f):
    """Chapa da frente ou de trás fora do centro: a gêmea do outro lado."""
    g = Face.__new__(Face); g.__dict__.update(f.__dict__); g.u0, g.u1 = -f.u1, -f.u0; g.c = (-f.c[0], f.c[1]); g.k = f.k * np.array([1, -1, 1, 1, -1, 1]); return g

def composto(M, f, k, e=None):
    """Nível 1: placa de fibra aparafusada."""
    lu, lw = f.lado; P, ext = placa(M, f, .004, .024 * k, 'gasket', corte=.05 * k); parafusos(M, f, P + ([((f.u0 + f.u1) / 2, f.w0 + .035), ((f.u0 + f.u1) / 2, f.w1 - .035)] if lu > .4 else []), .004 + .024 * k, .017)
    g = Face.__new__(Face); g.__dict__.update(f.__dict__); m = min(.06, lw * .2); g.w0, g.w1 = f.w0 + lw * .5 - m * .5, f.w0 + lw * .5 + m * .5; g.u0, g.u1 = f.u0 + lu * .12, f.u1 - lu * .12; placa(M, g, .004 + .020 * k, .008, 'hazard', corte=.0, bis=.003, fundo=.004)
def reativa(M, f, k, e=None):
    """Nível 2: blocos explosivos sobre uma chapa verde; e = medidas do veículo (nada debaixo da base da arma pesada)."""
    lu, lw = f.lado; placa(M, f, .002, .012, 'olive', corte=.02, bis=.004, m=(-.006,) * 4); nu, nw = max(1, round(lu / (.185 * k))), max(1, round(lw / (.135 * k))); a, b = lu / nu, lw / nw
    for i in range(nu):
        for j in range(nw):
            if e and f.eixo == '+z' and abs(f.u0 + (i + .5) * a - e[7]) < .30 + a / 2 and abs(f.w0 + (j + .5) * b) < .27 + b / 2 and abs(f.d(e[7], 0) - e[8]) < .25: continue
            tijolo(M, f, f.u0 + (i + .5) * a, f.w0 + (j + .5) * b, a - .016, b - .016, .010, .058 * k, 'tanC')
def titanio(M, f, k, e=None):
    """Nível 3: placa espaçada, com vinco, presa por pinos."""
    lu, lw = f.lado; alto = f.eixo == '+z'; h = .032 * k if not alto else .012; P, ext = placa(M, f, h, .026 * k, 'steel', corte=.085 * k, bis=.012, vinco=0. if alto else .030 * k, dobra=.030 * k if f.w0 < 1.0 and not alto else 0., solta=True, m=(.0,) * 4 if alto else (-.02, -.02, -.03, -.01)); parafusos(M, f, P, h + .026 * k, .019, 'chrome', ext)
    if FINO: [M.cyl(f.p(u, w, -.01), f.p(u, w, h + .004), .014, 'iron', seg=6, cap=(0, 0)) for u, w in P]
    g = Face.__new__(Face); g.__dict__.update(f.__dict__); wm = f.w0 - .03 + (lw + .04) * .58; g.w0, g.w1 = wm + .012, wm + .012 + min(.045, lw * .14); g.u0, g.u1 = f.u0 + .02, f.u0 + .02 + min(.22, lu * .4); placa(M, g, h + .026 * k + ext(wm + .03) - .004, .006, 'slot', corte=0., bis=.002, fundo=h + .01)
CHAPA = {1: composto, 2: reativa, 3: titanio}
def mostruario(M, n):
    """Placa do nível n em um cavalete, de frente para quem olha."""
    f = Face.__new__(Face); f.eixo, f.u0, f.u1, f.w0, f.w1 = '-y', -.56, .56, .46, 1.14; f.c = (0., .80); f.k = np.array([.0, 0, -.22, 0, 0, 0]); f.sobra = f.erro = 0.; CHAPA[n](M, f, 1.35)
    if n == 3: g = Face.__new__(Face); g.__dict__.update(f.__dict__); g.u0, g.u1, g.w0, g.w1 = -.34, .34, 1.20, 1.50; lamelas(M, g, .02)
    q = lambda z, o: f.p(0, z, o)[1]; t = 1.24 if n < 3 else 1.52
    with M.group(1):
        for s in (1, -1): M.tube([(s * .50, q(.0, .02), .0), (s * .40, q(t, -.03), t)], .020, 'iron', seg=8); M.box((s * .50, q(0, .02), .012), (.10, .10, .024), 'gasket', .004)
        M.tube([(0, q(t, -.03) + .02, t - .06), (0, .62, .0)], .018, 'iron', seg=8); M.box((0, .62, .012), (.10, .10, .024), 'gasket', .004); M.box((0, q(.43, .035), .425), (1.16, .13, .030), 'hazard', .004); M.box((0, q(t, -.03), t - .03), (.88, .035, .045), 'iron', .006); M.box((0, q(.43, -.035), .400), (1.02, .035, .045), 'iron', .006)
def blindagem(M, c):
    S, J, T = faces(c); S.sort(key=lambda f: -f.c[0]); xs = [f.c[0] for f in S]; cl = lambda f: min(3, int((c.x1 - f.c[0]) / (c.L + 1e-6) * 4)); T2 = []
    for f in T: T2.append((f, 4 if f.eixo == '-x' else 1)); (T2.append((par(f), 4 if f.eixo == '-x' else 1)) if abs(f.c[0]) > .06 else None)
    if c.id == 20: S = []
    for q in MAIS.get(c.id, ()):
        f = Face.__new__(Face); f.eixo, f.u0, f.u1, f.w0, f.w1, d = q; f.c = (f.u0 + f.u1) / 2, (f.w0 + f.w1) / 2; f.k = np.array([d, 0, 0, 0, 0, 0.]); f.sobra = f.erro = 0.; (S.append(f) if f.eixo == '+y' else T2.extend([(g, {'-x': 4, '+x': 1, '+z': 5}[f.eixo]) for g in ((f, par(f)) if abs(f.c[0]) > .06 and f.eixo[1] == 'x' else (f,))]))
    A, P2 = topo(c) if c.id not in SEM_TOPO else ([], []); e = ENC[c.id]
    todas = [(f, 7 + cl(f)) for f in S] + [(espelho(f), 11 + cl(f)) for f in S] + T2 + [(f, 15 if f.tampa else 5 + i % 2) for i, f in enumerate(A)] + [(f, 15 if f.tampa else 7 + cl(f)) for f in P2] + [(par_y(f), 15 if f.tampa else 11 + cl(f)) for f in P2]; k = min(1.5, max(.85, c.L / 5.))
    for f, n in todas:
        for g in (1, 2, 3):
            with M.group(2 + g), M.peca(n): CHAPA[g](M, f, k, e)
    for f in J:
        for g, n in ((f, 7 + cl(f)), (espelho(f), 11 + cl(f))):
            with M.group(5), M.peca(n): lamelas(M, g, .020)
    return len(S), len(J), len(T), len(A), len(P2)

# ---------------------------------------------------------------- aerodinâmica
def contorno(c, ponta, zb, h, n=26):
    """Perfil visto de cima, na faixa de altura zb..zb+h: x mais avançado (ponta = 1) ou recuado (−1) para cada y >= 0."""
    P = []
    for y in np.linspace(0, c.y1 - .01, n):
        b = None
        for z in np.linspace(zb + .004, zb + h, 5):
            for s in (1, -1):
                q = c.raio((c.xf if ponta > 0 else -12, s * y, z), (-ponta, 0, 0))
                if q is not None: b = q[0][0] if b is None else (max if ponta > 0 else min)(b, q[0][0])
        if b is not None: P.append((b, y))
    return P
def rente(c, ponta, prof=.55):
    """Altura em que a carroceria começa na ponta do carro."""
    lim = c.lf if ponta > 0 else c.x0
    for z in np.arange(.05, 2.2, .015):
        k = [c.raio((c.xf if ponta > 0 else -12, y, z), (-ponta, 0, 0)) for y in (0, .15, -.15, .35, -.35)]; k = [q for q in k if q is not None and abs(q[0][0] - lim) < prof]
        if len(k) >= 3: return float(z)
    return None
def filete(M, pts, z, mat, w=.010, h=.012):
    P = np.array([(x, y, z) for x, y in pts], float); M.sweep(P, [(-w, 0), (w, 0), (w, h), (-w, h)], mat, up=(0, 0, 1), ang=30)
def lamina(M, c, k):
    """Lâmina dianteira: prancha que acompanha o para-choque, com tirantes e derivas nas pontas."""
    zb = rente(c, 1); 
    if zb is None: return None
    C = [p for p in contorno(c, 1, zb, .10 * k)]; xm = max(p[0] for p in C); C = [p for p in C if p[0] > xm - .62 * k]; rec = xm - .40 * k; W = [w for w in c.wheels if abs(w[1]) - c.pneu < C[-1][1] + .115 * k]; rec = max([rec] + [min(w[0] + math.hypot(w[3], c.pneu) + .03, xm + .115 * k - .17 * k) for w in W if w[0] > 0]); h = Polygon([(x, y) for x, y in C] + [(rec - .3, C[-1][1]), (rec - .3, -C[-1][1])] + [(x, -y) for x, y in C[::-1]]).convex_hull; e = .115 * k
    g = h.buffer(e, join_style=2, mitre_limit=1.6).intersection(sbox(rec, -9, 99, 9)); z = max(.045, zb - .016 * k); P = np.array(g.exterior.coords)[:-1]; M.prism([tuple(p) for p in P], 'xy', z - .012 * k, z + .010 * k, 'black', .005 if FINO else 0)
    o = h.buffer(e - .012, join_style=2, mitre_limit=1.6).intersection(sbox(rec + .004, -9, 99, 9)); q = np.array(o.exterior.coords)[:-1]; i = int(np.argmin(q[:, 0] * 10 - q[:, 1])); q = np.roll(q, -i, 0); q = q[q[:, 0] > rec + .01] if (q[:, 0] < rec + .01).sum() < 4 else q; q = q[np.argsort(-np.arctan2(q[:, 1], q[:, 0] - rec))]; filete(M, q, z + .008 * k, 'red', .008 * k, .008 * k)
    ye = float(P[:, 1].max())
    for s in (1, -1):      # derivas
        M.prism([(rec, z), (rec + .27 * k, z), (rec + .20 * k, z + .060 * k), (rec + .03 * k, z + .105 * k), (rec, z + .105 * k)], 'xz', s * (ye - .014), s * (ye + .004), 'black', 0);
        for f in (.20, .62):
            y = f * C[-1][1]; a = np.interp(y, [p[1] for p in C], [p[0] for p in C]); r = c.raio((c.xf, s * y, zb + .15 * k), (-1, 0, 0))
            if r is not None and abs(r[0][0] - a) < .35 * k: M.cyl((a + e * .72, s * y, z), (r[0][0] - .01, s * y, zb + .15 * k), .0085 * k, 'steel', seg=8); M.cyl((a + e * .72, s * y, z + .004), (a + e * .72, s * y, z + .022 * k), .016 * k, 'red', seg=8)
    return zb, C, z
def asa(M, c, k):
    """Asa traseira: dois planos, placas nas pontas e suportes até a lataria."""
    x, h, hw, yp, cd = ASA[c.id]; z = lambda a, y: (lambda q: None if q is None else q[0][2])(c.raio((a, y, 9), (0, 0, -1), False)); d = [z(x + a, s * yp) for a in (-.05, .05) for s in (1, -1)]; d = [a for a in d if a is not None]; zd = max(d) if d else 1.; za = zd + h
    perfil = lambda cx, cz, corda, inc, esp: [(cx + (u - .5) * corda * -math.cos(inc) - v * math.sin(inc) * corda, cz + (u - .5) * corda * math.sin(inc) + v * corda * math.cos(inc)) for u, v in (((0, 0), (.06, .045), (.25, .07), (.55, .055), (1., .006), (1., -.006), (.60, -.045 * esp), (.28, -.085 * esp), (.07, -.05 * esp)) if FINO else ((0, 0), (.22, .07), (1., 0), (.35, -.08 * esp)))]
    for cx, cz, corda, inc, mat in ((x, za, cd, .17, 'black'), (x - cd * .60, za + cd * .20, cd * .42, .55, 'black')):
        R = perfil(cx, cz, corda, inc, 1.); M.loft([[(a, y, b) for a, b in R] for y in np.linspace(-hw, hw, 5 if FINO else 2)], mat, ang=35)
    filete(M, [(x - cd * .775, -hw), (x - cd * .775, hw)], za + cd * .300, 'red', .006 * k, .012 * k)
    for s in (1, -1):
        P = [(x + cd * .62, za - cd * .10), (x + cd * .50, za + cd * .24), (x - cd * .50, za + cd * .52), (x - cd * .92, za + cd * .52), (x - cd * .92, za - cd * .06), (x - cd * .55, za - cd * .34), (x + cd * .35, za - cd * .30)]; M.prism(P, 'xz', s * hw - .008 * k, s * hw + .008 * k, 'black', .003 if FINO else 0); M.prism([(x - cd * .30, za + cd * .10), (x - cd * .86, za + cd * .24), (x - cd * .86, za + cd * .44), (x - cd * .46, za + cd * .43)], 'xz', s * hw + s * .006 * k, s * hw + s * .011 * k, 'red', 0)
        a, b = x + cd * .22, x - cd * .22; ra, rb = z(a + .03, s * yp), z(b + .03, s * yp); ra = zd if ra is None or abs(ra - zd) > .35 else ra; rb = zd if rb is None or abs(rb - zd) > .35 else rb
        M.prism([(a + .06 * k, ra - .03), (a, za - cd * .04), (b, za + cd * .02), (b + .02 * k, rb - .03)], 'xz', s * yp - .009 * k, s * yp + .009 * k, 'black', 0)
        if FINO: M.box(((a + b) / 2 + .03, s * yp, (ra + rb) / 2 + .004), (cd * .62, .085 * k, .016 * k), 'steel', .004, r=(0, -math.atan2(ra - rb, a - b), 0)); [M.bolt((q, s * (yp + t * .030 * k), (ra + rb) / 2 + (q - (a + b) / 2) * (ra - rb) / (a - b) + .010 * k), (0, 0, 1), .010 * k, .008 * k, 'chrome') for q in (a, b + .05) for t in (1, -1)]
    return True
def saias(M, c, k):
    """Saias entre as rodas."""
    W = sorted([w for w in c.wheels if w[1] > .1], key=lambda w: w[0]); G = [(b[0] - b[3] - (a[0] + a[3]), a[0] + a[3], b[0] - b[3]) for a, b in zip(W, W[1:])]
    if not G: G = [(c.L * .5, c.x0 + c.L * .25, c.x1 - c.L * .25)]
    g, x0, x1 = max(G); x0 += .07 * k; x1 -= .07 * k
    if x1 - x0 < .45: return False
    X = np.linspace(x0, x1, 15); Zs = []
    for x in X:
        for z in np.arange(.05, 1.9, .015):
            q = c.raio((x, 9, z), (0, -1, 0))
            if q is not None and q[0][1] > .55 * c.y1: Zs.append(z); break
    if len(Zs) < 8: return False
    zs = float(np.median(Zs)); Y = []
    for x in X: q = [c.raio((x, s * 9, zs + d * k), (0, -s, 0)) for d in (.01, .04, .08) for s in (1, -1)]; Y.append(max([abs(r[0][1]) for r in q if r is not None] or [np.nan]))
    Y = np.array(Y); ok = ~np.isnan(Y); med = np.median(Y[ok]); ok &= np.abs(Y - med) < .12; A = np.polyfit(X[ok], Y[ok], 2); y = lambda x: float(np.polyval(A, x)); so = max(0., float((Y[ok] - np.polyval(A, X[ok])).max())); n = 7 if FINO else 4; U = np.linspace(x0, x1, n); zb = max(.05, zs - .055 * k)
    for s, no in ((1, 2), (-1, 3)):
        with M.peca(no):
            f = lambda x, d: s * (y(x) + so + d); M.loft([[(x, f(x, -.06), zb), (x, f(x, .062 * k), zb), (x, f(x, .062 * k), zb + .012), (x, f(x, .016 * k), zb + .020), (x, f(x, .010 * k), zs + .060 * k), (x, f(x, -.06), zs + .060 * k)] for x in U], 'black', ang=28); filete(M, [(x, f(x, .056 * k)) for x in U], zb + .011, 'red', .006 * k, .007 * k)
            xa = x0 + .02; M.prism([(xa, zb), (xa + .24 * k, zb), (xa + .10 * k, zb + .13 * k), (xa, zb + .15 * k)], 'xz', f(xa, .050 * k), f(xa, .064 * k), 'black', 0)
    return True
def difusor(M, c, k):
    zb = rente(c, -1)
    if zb is None: return False
    C = contorno(c, -1, zb, .12 * k); xm = min(p[0] for p in C); C = [p for p in C if p[0] < xm + .45 * k]; ye = min(C[-1][1], c.y1 * .82) - .03; ye = min([ye] + [abs(w[1]) - c.pneu - .05 for w in c.wheels if w[0] - w[3] - .04 < xm + .34 * k and abs(w[1]) > .1]); z = max(.05, zb - .02 * k); x0, x1 = xm + .34 * k, xm - .095 * k; zf = z + .075 * k
    M.loft([[(x, y, a) for y, a in ((-ye * w, b - .010 * k), (ye * w, b - .010 * k), (ye * w, b + .006 * k), (-ye * w, b + .006 * k))] for x, b, w in ((x0, z, .82), (xm + .10 * k, z + .010 * k, 1.), (x1, zf, 1.))], 'black', ang=30); n = 7 if FINO else 5
    for i in range(n): y = ye * (2 * i / (n - 1) - 1) * .985; M.prism([(x0 - .06 * k, z - .005), (x0 - .06 * k, z - .015 * k), (x1 - .03 * k, z - .050 * k if z > .11 else z - .01), (x1 - .035 * k, zf + .035 * k), (xm + .02, zf + .002)], 'xz', y - .006 * k, y + .006 * k, 'black' if 0 < i < n - 1 else 'red', 0)
    filete(M, [(x1 + .004, -ye), (x1 + .004, ye)], zf + .004 * k, 'red', .007 * k, .007 * k); M.box((x1 - .012, 0, zf - .022 * k), (.030 * k, .12 * k, .030 * k), 'tail', .004); return True
def aletas(M, c, k, L):
    """Duas aletas em cada canto da frente."""
    if L is None: return False
    zb, C, _ = L; ok = 0
    for j, (dz, dx, t) in enumerate(((.16, .16, 1.), (.29, .20, .82))):
        z = zb + dz * k; x = C[-1][0] if len(C) > 1 else c.x1 - .2; best = None
        for d in np.arange(.02, .55, .03):
            q = c.raio((x - d, 9, z), (0, -1, 0))
            if q is not None and q[0][1] > .66 * c.y1 and q[1][1] > .5: best = (x - d - .10 * k, q[0][1]); break
        if best is None: continue
        xc, _ = best; a, b = .125 * k * t, .115 * k * t; ya = c.raio((xc - a, 9, z - .02), (0, -1, 0)); yb = c.raio((xc + a, 9, z), (0, -1, 0))
        if ya is None or yb is None or abs(ya[0][1] - yb[0][1]) > .16 * k: continue
        ya, yb = ya[0][1], yb[0][1]
        for s, no in ((1, 5), (-1, 6)):
            with M.peca(no):
                Pz = lambda x, u: z + (x - xc) * -.16; R = [(xc + a, yb - .02), (xc + a * .55, yb + b * .45), (xc - a, ya + b), (xc - a, ya - .02)]; M.loft([[(x, s * y, Pz(x, 0) + e) for x, y in R] for e in (0, .010 * k)], 'black', ang=30); M.loft([[(x, s * y, Pz(x, 0) + e) for x, y in ((xc + a * .55, yb + b * .45 - .004), (xc - a, ya + b - .004), (xc - a, ya + b + .008), (xc + a * .55, yb + b * .45 + .008))] for e in (-.008 * k, .030 * k)], 'red', ang=30)
        ok += 1
    return ok > 0

def centros(M):
    """Encaixe 28 por peça {centro x, y, z, nó, 0, raio, grupo}: ela gira e voa em torno do próprio centro."""
    V = np.concatenate(M.V); K = np.concatenate(M.NODE); G = np.concatenate(M.GRP)
    for g in range(6):
        for n in range(1, 16):
            q = V[(K == n) & (G == g)].reshape(-1, 3)
            if len(q): c = (q.min(0) + q.max(0)) / 2; M.anch.append((28, [c[0], c[1], c[2], n, 0, float(np.linalg.norm(q - c, axis=1).max()), g]))
@contextlib.contextmanager
def peca(s, n):
    """Escreve no nó n (peça que voa até o lugar)."""
    o = s.cur; s.cur = n
    try: yield
    finally: s.cur = o
Model.peca = peca
DIR = {1: (1, 0, 0), 2: (0, 1, 0), 3: (0, -1, 0), 4: (-1, 0, 0), 5: (.5, 1, 0), 6: (.5, -1, 0), 15: (0, 0, 1)}; DIR.update({i: (0, 1, .1) for i in range(7, 11)}); DIR.update({i: (0, -1, .1) for i in range(11, 15)})

if __name__ == '__main__':
    import especiais_kits as E
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for a in [q for q in sys.argv[2:] if q[0] == 'x']: M = Model(a); mostruario(M, int(a[2:])); finish(M, OUT + a + '.bin', ground=0., dist=.4, samples=64)
    for vid in map(int, [q for q in sys.argv[2:] if q[0] != 'x']):
        try:
            c = Corpo(vid); M = Model('k%02d' % vid)
            for n in range(1, 16): M.nodes.append((0, [0, 0, 0, 0, DIR[n][0], -DIR[n][1], DIR[n][2], 0]))
            k = min(1.55, max(.9, c.L / 4.9)); r = []
            with M.group(0), M.peca(1): L = E.frente[vid](M, c, k) if vid in E.frente else lamina(M, c, k)
            with M.group(1), M.peca(15): asa(M, c, k)
            with M.group(2): r = [saias(M, c, k)]; r += [aletas(M, c, k, L if isinstance(L, tuple) else None)] if vid not in E.sem_aletas else [None]
            with M.group(2), M.peca(4): r += [difusor(M, c, k)]
            q = blindagem(M, c); centros(M); finish(M, OUT + ('k%02d.bin' if FINO else 'k%02db.bin') % vid, ground=None, dist=.25, samples=64 if FINO else 48); print('   %2d lâmina %s saias/aletas/difusor %s chapas %s' % (vid, 'sim' if L else 'NÃO', r, q), flush=True)
        except Exception: import traceback; print('FALHA', vid); traceback.print_exc(limit=-4)
