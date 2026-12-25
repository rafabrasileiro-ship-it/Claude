#!/usr/bin/env python3
"""Capôs que abrem: separa a tampa da malha pronta vNN.bin (a lataria fechada continua idêntica) e constrói o cofre do motor.
Uso: capo.py <assets/gl> <id...>      Grava vNN.bin sem a tampa e cNN.bin (grupo 0 = tampa por fora, 1 = tampa por dentro, 2 = cofre). Pode rodar de novo: junta a tampa antes de cortar.
Nó 1 (e 2) de cNN = tampa: dobradiça em (x, y, z), a = eixo (0 = y, 1 = x), b = ângulo aberto. Encaixe 21 = base do motor (posição, lado das polias, escala). Encaixe 22 = câmera: x, y, z do foco, giro, elevação, altura do quadro em metros, lado do próximo motor."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from molde import *
from compacta import abre
GL = sys.argv[1] + '/' if len(sys.argv) > 1 else ''
REC = np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('i', 'u1', 4)])

# ---------------------------------------------------------------- arquivo ↔ cantos (n, 3, …) em coordenadas de modelagem (y trocado)
class Malha:
    def __init__(m, path):
        b = abre(open(path, 'rb').read()); mg, nv, ni, nn, na, ng = struct.unpack_from('<6I', b, 0); assert mg == 0x314D524D; m.sc = struct.unpack_from('<f', b, 24)[0]; m.box = list(struct.unpack_from('<6f', b, 28)); o = 52
        m.nodes = [list(struct.unpack_from('<I8f', b, o + 36 * i)) for i in range(nn)]; o += 36 * nn; m.anch = [list(struct.unpack_from('<I7f', b, o + 32 * i)) for i in range(na)]; o += 32 * na; m.grp = [struct.unpack_from('<2I', b, o + 8 * i) for i in range(ng)]; o += 8 * ng
        v = np.frombuffer(b, REC, nv, o); ix = np.frombuffer(b, '<u2', ni, o + 20 * nv).reshape(-1, 3); t = v[ix]
        m.P = t['p'][..., :3].astype(float) * m.sc / 32767; m.P[..., 1] *= -1; m.W = t['p'][..., 3] / 32767.; m.N = t['n'][..., :3].astype(float) / 127; m.N[..., 1] *= -1; m.U = t['u'].astype(float) / 256; m.M = t['i'][:, 0, 0].copy(); m.K = t['i'][:, 0, 1].copy(); m.A = t['i'][..., 2] / 255.; m.F = t['i'][:, 0, 3].copy(); m.G = np.zeros(len(ix), int)
        for g, (s, c) in enumerate(m.grp): m.G[s // 3:(s + c) // 3] = g
    def tris(m): return dict(P=m.P, W=m.W, N=m.N, U=m.U, A=m.A, M=m.M, K=m.K, F=m.F, G=m.G)
KEYS = ('P', 'W', 'N', 'U', 'A', 'M', 'K', 'F', 'G')
def pega(t, k): return {a: t[a][k] for a in KEYS}
def une(*L): return {a: np.concatenate([np.asarray(t[a]) for t in L]) for a in KEYS}

def grava(path, t, sc, box, nodes, anch, ng):
    P = t['P'].copy(); P[..., 1] *= -1; N = t['N'] / np.maximum(np.linalg.norm(t['N'], axis=-1, keepdims=True), 1e-9); N[..., 1] *= -1; o = np.argsort(t['G'], kind='stable'); n = len(P); r = np.zeros(n * 3, REC); rep = lambda a: np.repeat(a[o], 3)
    r['p'][:, :3] = np.clip(np.round(P[o].reshape(-1, 3) / sc * 32767), -32767, 32767); r['p'][:, 3] = np.round(np.clip(t['W'][o].reshape(-1), 0, 1) * 32767); r['n'][:, :3] = np.round(N[o].reshape(-1, 3) * 127); r['u'] = np.round(np.clip(t['U'][o].reshape(-1, 2) * 256, -32767, 32767)); r['i'][:, 0] = rep(t['M']); r['i'][:, 1] = rep(t['K']); r['i'][:, 2] = np.round(np.clip(t['A'][o].reshape(-1), 0, 1) * 255); r['i'][:, 3] = rep(t['F'])
    un, inv = np.unique(r, return_inverse=True); inv = inv.reshape(-1); T = inv.reshape(-1, 3); ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0]); g = t['G'][o][ok]; inv = T[ok].reshape(-1); assert len(un) < 65535, (path, len(un))
    first = np.full(len(un), len(inv)); np.minimum.at(first, inv, np.arange(len(inv))); q = np.argsort(first); rk = np.empty_like(q); rk[q] = np.arange(len(q)); un = un[q]; inv = rk[inv]; un = un[:inv.max() + 1]; G = [(int(np.argmax(g == k)) * 3 if (g == k).any() else 0, int((g == k).sum()) * 3) for k in range(ng)]
    with open(path, 'wb') as f:
        f.write(struct.pack('<6I', 0x314D524D, len(un), len(inv), len(nodes), len(anch), ng)); f.write(struct.pack('<7f', sc, *box)); [f.write(struct.pack('<I8f', int(a[0]), *a[1:])) for a in nodes]; [f.write(struct.pack('<I7f', int(a[0]), *a[1:])) for a in anch]; [f.write(struct.pack('<2I', *a)) for a in G]; f.write(un.tobytes()); f.write(inv.astype('<u2').tobytes())
    return len(un), len(inv) // 3

# ---------------------------------------------------------------- corte
def corta(t, planos):
    """Divide os triângulos por planos (n, d): dentro = n·p + d >= 0 em todos. Devolve (dentro, fora)."""
    den, fora = t, []
    for n, d in planos:
        n = np.array(n, float); s = den['P'] @ n + d; ins = (s >= -1e-7).all(1); out = (s <= 1e-7).all(1) & ~ins; x = ~ins & ~out; fora.append(pega(den, out)); novo = [pega(den, ins)]
        if x.any():
            c = pega(den, x); s = s[x]; A = {a: [] for a in KEYS}; B = {a: [] for a in KEYS}
            for i in range(len(s)):
                for lado, D in ((1, A), (-1, B)):
                    L = []
                    for k in range(3):
                        j = (k + 1) % 3; a, b = s[i, k] * lado, s[i, j] * lado
                        if a >= 0: L.append((k, k, 0.))
                        if (a > 0 and b < 0) or (a < 0 and b > 0): e = (k, j) if k < j else (j, k); q = s[i, e[0]] / (s[i, e[0]] - s[i, e[1]]); L.append((*e, q))
                    for k in range(1, len(L) - 1):
                        for a in ('P', 'W', 'N', 'U', 'A'): D[a].append([c[a][i, e0] + (c[a][i, e1] - c[a][i, e0]) * q for e0, e1, q in (L[0], L[k], L[k + 1])])
                        for a in ('M', 'K', 'F', 'G'): D[a].append(c[a][i])
            novo += [{a: np.array(A[a]) for a in KEYS}] if A['P'] else []; fora += [{a: np.array(B[a]) for a in KEYS}] if B['P'] else []
        den = une(*novo)
    return den, une(*fora)

def lados(poly):
    """Planos verticais de um polígono convexo (x, y)."""
    P = np.array(poly, float); ar = np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); P = P if ar > 0 else P[::-1]; L = []
    for a, b in zip(P, np.roll(P, -1, 0)): n = np.array([-(b - a)[1], (b - a)[0]]); n /= np.linalg.norm(n); L.append(((n[0], n[1], 0), -n @ a))
    return L

def geo(t): A = np.cross(t['P'][:, 1] - t['P'][:, 0], t['P'][:, 2] - t['P'][:, 0]); l = np.linalg.norm(A, axis=1); return A / np.maximum(l, 1e-12)[:, None], l / 2
def bvh(P): return BVHTree.FromPolygons([Vector(v) for v in P.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(P))], all_triangles=True)

def pele(t, up=.25):
    """Superfície principal da tampa: a maior parte contínua virada para cima."""
    n, ar = geo(t); k = np.flatnonzero((n[:, 2] > up) & (ar > 1e-9)); q = np.round(t['P'][k].reshape(-1, 3) * 4000).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); T = inv.reshape(-1, 3); par = np.arange(T.max() + 1)
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for a, b, c in T: ra = find(a); par[find(b)] = ra; par[find(c)] = find(ra)
    r = np.array([find(a) for a in T[:, 0]]); s = {}
    for a, z in zip(r, ar[k]): s[a] = s.get(a, 0) + z
    return k[r == max(s, key=s.get)]

class Altura:
    """Altura da pele em (x, y), com o ponto mais próximo quando o raio não acerta."""
    def __init__(a, P): a.b = bvh(P); a.P = P
    def __call__(a, x, y):
        h = a.b.ray_cast(Vector((x, y, 9)), Vector((0, 0, -1)))[0]
        return h[2] if h is not None else a.b.find_nearest(Vector((x, y, float(a.P[..., 2].mean()))))[0][2]

def separa(m, t, polys, zl, tol=.035, up=.25):
    """Tira da carroceria (nó 0) a tampa: tudo o que está dentro dos polígonos, na pele ou acima dela. Devolve (tampa, resto, altura da pele)."""
    c = (t['K'] == 0) & (t['P'][..., 2].max(1) > zl); fixo, livre = pega(t, ~c), pega(t, c); D = []
    for p in polys: a, livre = corta(livre, lados(p)); D.append(a)
    d = une(*D); alt = d['P'][..., 2].min(1) > zl; s = pele(pega(d, alt), up); H = Altura(d['P'][alt][s]); cen = d['P'].mean(1); hz = np.array([H(x, y) for x, y, _ in cen]); k = cen[:, 2] >= hz - tol
    return pega(d, k), une(fixo, livre, pega(d, ~k)), H

# ---------------------------------------------------------------- peças do cofre
def contorno(poly, passo=.05):
    P = np.array(poly, float); L = LineString(np.r_[P, P[:1]]).segmentize(passo); return np.array(L.coords)[:-1]
def encolhe(poly, d): q = Polygon(poly).buffer(-d, join_style=2); return np.array(q.exterior.coords)[:-1]
def liga(M, A, B, mat, wear=.2, ang=40, dentro=True):
    """Parede entre dois contornos com o mesmo nº de pontos; a face visível é a de dentro."""
    n = len(A); V = [tuple(p) for p in A] + [tuple(p) for p in B]; F = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]; c = np.mean(V, 0); f = F[0]; a = np.cross(np.array(V[f[1]]) - V[f[0]], np.array(V[f[3]]) - V[f[0]]); sinal = np.dot(a, c - np.array(V[f[0]])) > 0
    M.mesh(V, F if sinal == dentro else [f[::-1] for f in F], mat, ang, wear=wear)

def tampa_dentro(M, poly, H, esp=.026, mat='paint', mat2='black', nx=2, ny=2, passo=.05):
    """Forro da tampa: aba em volta, nervuras e painéis rebaixados com manta."""
    P = np.array(poly, float); ct = P.mean(0); borda = contorno(poly, passo); e = [(x + (ct[0] - x) * .004, y + (ct[1] - y) * .004) for x, y in borda]; h = np.array([H(x, y) for x, y in e]); inn = encolhe(poly, .014)
    q = []; pg = LineString(np.r_[inn, inn[:1]])
    for (x, y) in borda: w = pg.interpolate(pg.project(Point(x, y))); q.append((w.x, w.y))
    q = np.array(q); hq = np.array([H(x, y) for x, y in q]); a = np.c_[borda, h - .001]; b = np.c_[q, hq - esp]; liga(M, a, b, mat, dentro=False)
    x0, y0 = P.min(0); x1, y1 = P.max(0); pin = Polygon(inn)
    # corte em faixas de y para cada x: a grade segue as bordas inclinadas do polígono
    fx = sorted({0., 1.} | {round(v, 4) for i in range(nx) for v in np.array([.09, .115, .90 - .025 + .0, .90]) * (1. / nx) * .98 + i / nx * 1.0 + .01 / nx} | {i / (nx * 3) for i in range(nx * 3 + 1)}); fy = sorted({0., 1.} | {round(v, 4) for i in range(ny) for v in np.array([.09, .115, .885, .91]) / ny + i / ny} | {i / (ny * 3) for i in range(ny * 3 + 1)})
    X = [inn[:, 0].min() + (inn[:, 0].max() - inn[:, 0].min()) * f for f in fx]; V = []; R = []
    def rec(f, n):
        for i in range(n):
            u = f * n - i
            if .085 <= u <= .915: return min(1., min(u - .085, .915 - u) / .025)
        return 0.
    for i, x in enumerate(X):
        xx = min(max(x, inn[:, 0].min() + 1e-5), inn[:, 0].max() - 1e-5); l = pin.intersection(LineString([(xx, -9), (xx, 9)])); ya, yb = (l.bounds[1], l.bounds[3]) if not l.is_empty else (0, 0)
        for j, f in enumerate(fy): y = ya + (yb - ya) * f; k = min(rec(fx[i], nx), rec(f, ny)); V.append((x, y, H(x, y) - esp + k * (esp - .010))); R.append(k)
    n = len(fy); F = []; mt = []
    for i in range(len(X) - 1):
        for j in range(n - 1): f = [i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j]; F.append(f); mt.append(mat2 if min(R[a] for a in f) > .99 else mat)
    a = np.cross(np.array(V[F[0][1]]) - V[F[0][0]], np.array(V[F[0][3]]) - V[F[0][0]]); F = F if a[2] < 0 else [f[::-1] for f in F]; M.mesh(V, F, mt, 24, wear=.2)

def cofre(M, poly, H, zf, yb, poco=(), zs=.10, aba=.034, folga=.05, mat='paint', fundo='black', passo=.05, borracha=True):
    """Aba da abertura, prateleiras laterais (por cima das caixas de roda), paredes e piso. poco = [(x, z, raio)] das caixas de roda; yb = meia largura do poço do motor; zs = queda das prateleiras."""
    P = contorno(poly, passo); n = len(P); h = np.array([H(x, y) for x, y in P]); i1 = encolhe(poly, .004); i2 = encolhe(poly, aba); g1, g2 = LineString(np.r_[i1, i1[:1]]), LineString(np.r_[i2, i2[:1]]); near = lambda g: np.array([(q.x, q.y) for q in (g.interpolate(g.project(Point(*p))) for p in P)]); A = near(g1); B = near(g2)
    liga(M, np.c_[P, h - .001], np.c_[A, h - .034], mat); liga(M, np.c_[A, h - .034], np.c_[B, h - .036], mat)
    if borracha: C = near(LineString(np.r_[encolhe(poly, aba * .55), encolhe(poly, aba * .55)[:1]])); M.tube([tuple(p) for p in np.c_[C, h - .031]], .006, 'gasket', 6, 1, closed=True)
    topo = Polygon(i2); x0, y0, x1, y1 = topo.bounds; xa_, xb_ = x0, x1; yb = min(yb, max(abs(y0), abs(y1)) - .001)
    def zsh(x, y):
        x = min(max(x, xa_), xb_); z = min(H(x, y) - .04, max(H(x, y) - zs, zf + .10))
        for xw, zw, ra in poco:
            if abs(x - xw) < ra + .02: z = max(z, min(H(x, y) - .012, zw + math.sqrt(max(0, (ra + .02) ** 2 - (x - xw) ** 2))))
        return z
    X = np.unique(np.round(np.r_[np.linspace(x0, x1, max(4, int((x1 - x0) / passo))), [a for xw, zw, ra in poco for a in xw + np.linspace(-1, 1, 15) * (ra + .02) if x0 < a < x1]], 4))
    lim = lambda x: (lambda l: (l.bounds[1], l.bounds[3]))(topo.intersection(LineString([(min(max(x, x0 + 1e-5), x1 - 1e-5), -9), (min(max(x, x0 + 1e-5), x1 - 1e-5), 9)])))
    for s in (1, -1):
        V = []; k = 5
        for x in X:
            ya, yc = lim(x); ye = yc if s > 0 else ya; yo = ye * 1.; yi = s * min(yb, abs(ye))
            V.append((x, yo, H(x, yo) - .036))
            for j in range(k): y = yo + (yi - yo) * j / (k - 1); V.append((x, y, zsh(x, y)))
            z0 = zsh(x, yi)
            for j in range(1, 4): V.append((x, yi, z0 + (zf - z0) * j / 3))
        m = k + 4; F = [[i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j] for i in range(len(X) - 1) for j in range(m - 1)]; mt = mat
        c = np.array([0, 0, 0.]); f = F[1]; a = np.cross(np.array(V[f[1]]) - V[f[0]], np.array(V[f[3]]) - V[f[0]]); F = F if a[2] > 0 else [f[::-1] for f in F]; M.mesh(V, F, mt, 35, wear=.25)
        for xe, xs in ((x0, x0 - folga), (x1, x1 + folga)):  # a parede continua por baixo da borda até encostar no corta-fogo e na frente
            ya, yc = lim(xe); yi = s * min(yb, abs(yc if s > 0 else ya)); z0 = zsh(xe, yi); W = [(xx, yi, z0 + (zf - z0) * j / 3) for xx in (xe, xs) for j in range(4)] + [(xe, yi * 1.0 + s * .10, z0), (xs, yi + s * .10, z0)]; F = [[j, j + 1, j + 5, j + 4] for j in range(3)] + [[8, 0, 4, 9]]; q = np.cross(np.array(W[1]) - W[0], np.array(W[4]) - W[0]); M.mesh(W, F if q[1] * s < 0 else [f[::-1] for f in F], mat, 35, wear=.25)
        for x in np.arange(x0 + .10, x1 - .06, .17):        # nervuras estampadas na parede do poço, com um rebite em cima
            zt = min(zsh(x - .03, yi), zsh(x + .03, yi)) - .05
            if zt - zf > .12: M.box((x, yi - s * .004, (zf + .05 + zt) / 2), (.052, .016, zt - zf - .05), mat, .007, wear=.4); M.cyl((x + .085, yi - s * .001, zt - .015), (x + .085, yi - s * .008, zt - .015), .009, 'steel', seg=8)
    # frente, corta-fogo e piso: as duas paredes ficam recuadas por baixo da borda
    for x, sg in ((x0 - folga, 1), (x1 + folga, -1)):
        ya, yc = lim(x); Y = np.unique(np.round(np.r_[np.linspace(ya, yc, 13), -min(yb, abs(ya)), min(yb, yc)], 4)); V = []
        for y in Y:
            zt = H(min(max(x, x0), x1), y) - .034; zb_ = zf if abs(y) <= yb + 1e-4 else zsh(min(max(x, x0), x1), y)
            for j in range(4): V.append((x, y, zt + (zb_ - zt) * j / 3))
        F = [[i * 4 + j, i * 4 + j + 1, (i + 1) * 4 + j + 1, (i + 1) * 4 + j] for i in range(len(Y) - 1) for j in range(3)]; f = F[0]; a = np.cross(np.array(V[f[1]]) - V[f[0]], np.array(V[f[3]]) - V[f[0]]); F = F if a[0] * sg > 0 else [f[::-1] for f in F]; M.mesh(V, F, mat, 35, wear=.25)
    M.box(((x0 + x1) / 2, 0, zf - .01), (x1 - x0 + 2 * folga, 2 * yb, .02), 'iron', 0); x0 -= folga; x1 += folga
    return dict(x0=x0, x1=x1, y0=y0, y1=y1, zsh=zsh, H=H, yb=yb, zf=zf)

def radiador(M, x, y, z0, z1, w, t=.055, d=1):
    M.box((x, y, (z0 + z1) / 2), (t, w, (z1 - z0) * .86), 'black', .006); M.box((x - d * (t / 2 + .001), y, (z0 + z1) / 2), (.004, w - .05, (z1 - z0) * .76), 'grille', 0); [M.box((x, y, z), (t * 1.25, w + .02, .035), 'steel', .008) for z in (z0 + .02, z1 - .02)]
    M.lathe([(0, .018), (.010, .024), (.022, .024), (.026, .001)], (x, y + w * .32, z1 - .004), (0, 0, 1), 'brass', 12); M.tube([(x - d * .03, y - w * .36, z1 - .05), (x - d * .10, y - w * .33, z1 - .055), (x - d * .17, y - w * .24, z1 - .10)], .020, 'gasket', 9, 4); [M.lathe([(0, .0215), (.010, .0215)], (x - d * a, y - w * b, z1 - c), (-d, 0, 0), 'steel', 10) for a, b, c in ((.045, .358, .050),)]

def bateria(M, x, y, z, yaw=0.):
    with M.at(x, y, z, 0, 0, yaw):
        M.box((0, 0, .008), (.21, .15, .016), 'iron', .004); M.box((0, 0, .075), (.19, .125, .12), 'black', .008); M.box((0, 0, .138), (.192, .127, .012), 'red', .004); [M.cyl((.065, s * .038, .143), (.065, s * .038, .160), .010, 'steel', seg=8) for s in (1, -1)]; [M.box((.065, s * .038, .162), (.028, .020, .012), ('red', 'black')[s > 0], .003) for s in (1, -1)]
        M.tube([(.065, .038, .165), (.10, .05, .16), (.13, .04, .08), (.14, -.02, .0)], .007, 'black', 6, 4); M.tube([(.065, -.038, .165), (.09, -.06, .165), (.05, -.10, .12), (.02, -.12, .0)], .007, 'red', 6, 4); M.box((0, 0, .150), (.018, .135, .006), 'steel', 0)

def garrafa(M, x, y, z, mat='white', yaw=0., k=1.):
    with M.at(x, y, z, 0, 0, yaw, k): M.loft([[(a, b, h) for a, b in rrect(w, d, .024)] for w, d, h in ((.11, .085, 0), (.115, .09, .01), (.115, .09, .085), (.07, .06, .110), (.04, .04, .118))], mat, ang=50); M.lathe([(0, .021), (.004, .023), (.020, .023), (.022, .001)], (0, 0, .117), (0, 0, 1), 'blue' if mat == 'white' else 'black', 12); M.box((.0, .046, .045), (.06, .002, .035), 'hazard', 0)

def torre(M, x, y, z, r=.075):
    M.lathe([(-.03, r * 1.25), (0, r * 1.18), (.020, r), (.026, r * .92), (.026, r * .42), (.034, r * .38), (.034, .001)], (x, y, z), (0, 0, 1), 'paint', 20, ang=32, mats=['paint'] * 4 + ['gasket', 'steel']); [M.bolt((x + math.cos(a) * r * .70, y + math.sin(a) * r * .70, z + .026), (0, 0, 1), .009, .012) for a in np.arange(3) * 2 * pi / 3 + .4]; M.lathe([(0, .012), (.030, .012), (.032, .001)], (x, y, z + .034), (0, 0, 1), 'chrome', 8)

def servo(M, x, y, z, d=1):
    M.lathe([(0, .085), (.015, .092), (.045, .092), (.060, .080), (.075, .040), (.08, .001)], (x, y, z), (d, 0, 0), 'black', 20, ang=35, mats=['black', 'brass', 'black', 'black', 'black']); M.cyl((x + d * .07, y, z), (x + d * .20, y, z), .020, 'steel', seg=12, bev=.003); M.box((x + d * .13, y, z + .040), (.10, .038, .040), 'white', .008); [M.lathe([(0, .013), (.012, .013), (.014, .001)], (x + d * (.105 + .05 * i), y, z + .060), (0, 0, 1), 'black', 10) for i in range(2)]; [M.tube([(x + d * (.10 + .04 * i), y - .018, z - .005), (x + d * (.10 + .04 * i), y - .05, z - .02), (x + d * .04, y - .11, z - .06)], .004, 'copper', 5, 4) for i in range(2)]

def chicote(M, pts, r=.010):
    M.tube(pts, r, 'black', 7, 4); L = LineString(crom(pts, 4)); [M.lathe([(0, r * 1.18), (.016, r * 1.18)], np.array(L.interpolate(f, normalized=True).coords[0]), np.array(L.interpolate(min(1, f + .01), normalized=True).coords[0]) - np.array(L.interpolate(f, normalized=True).coords[0]), 'hazard', 7) for f in (.2, .5, .8)]

def mobilia(M, c, xw=None, lado=1, rad=True, bat=True, tor=True, srv=True):
    """Peças comuns ao redor do motor."""
    x0, x1, zsh, H, yb, zf = c['x0'], c['x1'], c['zsh'], c['H'], c['yb'], c['zf']; ye = min(abs(c['y0']), abs(c['y1'])); ym = (yb + ye) / 2; L = x1 - x0; zr = H(x1 - .05, 0) - .062
    if rad: radiador(M, x1 - .045, 0, zf + .03, zr, min(1.05, 2 * yb * .92))
    if ye - yb > .10:
        if tor and xw and x0 + .08 < xw < x1 - .05: [torre(M, xw, s * min(ym, yb + .085), zsh(xw, s * ym) + .004, min(.075, (ye - yb) * .5)) for s in (1, -1)]
        xa = x0 + .16 if xw is None or xw > x0 + .30 else x1 - .22
        if bat: z = max(zsh(xa + d, lado * ym) for d in (-.09, 0, .09)); (bateria(M, xa, lado * (ym - .005), z, pi) if H(xa, lado * ym) - z > .10 or True else None)
        z = max(zsh(xa + d, -lado * ym) for d in (-.05, 0, .05)); garrafa(M, xa, -lado * ym, z, 'white', 0, .95); xb = x1 - .14; z = max(zsh(xb + d, -lado * ym) for d in (-.05, 0, .05)); garrafa(M, xb, -lado * (ym - .01), z, 'cream', .3, .8)
    if srv: servo(M, x0 + .002, lado * min(yb * .72, .36), H(x0 + .05, lado * .3) - .19)
    zc = H(x0 + .03, 0) - .075; chicote(M, [(x0 + .018, -yb * .95, zc - .03), (x0 + .022, -yb * .4, zc), (x0 + .022, yb * .3, zc - .008), (x0 + .018, yb * .95, zc - .04)])

# ---------------------------------------------------------------- veículos
def hood(ids, poly, zl, zf, yb, poco, mot, cam, ang=64, **q): return {i: dict(poly=poly, zl=zl, zf=zf, yb=yb, poco=poco, mot=mot, cam=cam, ang=ang, **q) for i in ids}
CARROS = {}
def ret(x0, x1, w0, w1=None): w1 = w0 if w1 is None else w1; return [(x0, -w0), (x1, -w1), (x1, w1), (x0, w0)]
# mot = (x, y, z da base, eixo do virabrequim: 'x' polias para a frente, '-x' para trás, 'y' atravessado, escala máxima); cam = (x, z do foco, giro do carro, altura do quadro)
CARROS.update(hood((11, 12, 13), ret(.86, 1.62, .66, .60), .70, .17, .50, [(1.20, .36, .425)], (1.23, 0, .19, 'x', 1.12), (1.22, .72, 60, 3.3), rad=0, folga=.09))
CARROS.update(hood((14, 15), ret(1.12, 2.22, .76, .74), .74, .17, .54, [(1.48, .36, .43)], (1.66, 0, .19, 'x', 1.12), (1.62, .74, 60, 3.5)))
CARROS.update(hood((2,), ret(.96, 2.18, .74, .70), .70, .15, .54, [(1.50, .36, .425)], (1.58, 0, .17, 'x', 1.12), (1.55, .72, 60, 3.6)))
CARROS.update(hood((16,), ret(.96, 2.12, .74, .70), .70, .15, .54, [(1.44, .35, .42)], (1.55, 0, .17, 'x', 1.12), (1.52, .72, 60, 3.6)))
CARROS.update(hood((17,), ret(.96, 2.20, .74, .70), .70, .15, .54, [(1.50, .35, .42)], (1.58, 0, .17, 'x', 1.12), (1.55, .72, 60, 3.6)))
CARROS.update(hood((3, 8), ret(-1.60, -.64, .44, .42), .60, .15, .40, [], (-1.12, 0, .17, 'x', 1.05), (-1.10, .70, 205, 3.6), -64, rad=0, folga=.10))
CARROS.update(hood((20,), ret(1.08, 2.06, .70, .68), .95, .34, .50, [(1.42, .56, .64)], (1.53, 0, .36, 'x', 1.15), (1.55, 1.0, 60, 3.9), folga=.09))
CARROS.update(hood((25,), ret(1.08, 1.74, .70, .68), .95, .34, .52, [(1.42, .47, .55)], (1.41, 0, .36, 'x', 1.15), (1.30, 1.0, 18, 4.4), rad=0, folga=.13))
CARROS.update(hood((22,), ret(1.12, 2.46, .76, .74), 1.0, .36, .52, [(1.66, .50, .58)], (1.80, 0, .38, 'x', 1.25), (1.76, 1.0, 60, 4.1)))
CARROS.update(hood((23,), ret(1.12, 2.46, .76, .74), 1.1, .50, .52, [(1.66, .74, .82)], (1.80, 0, .52, 'x', 1.25), (1.76, 1.2, 60, 4.6)))
CARROS.update(hood((5,), ret(.94, 1.80, .70, .66), .85, .24, .50, [(1.28, .42, .50)], (1.37, 0, .26, 'x', 1.12), (1.34, .82, 60, 3.6), rad=0, folga=.09))
CARROS.update(hood((4, 9), ret(1.94, 2.94, 1.02, 1.00), 1.40, .80, .60, [(1.96, .60, .78)], (2.44, 0, .82, 'x', 1.30), (2.42, 1.4, 60, 5.2), rad=0, folga=.09))
CARROS.update(hood((6,), ret(1.00, 2.30, .52, .46), 1.30, .80, .50, [], (1.66, 0, .82, 'x', 1.10), (1.64, 1.25, 60, 4.6)))
CARROS.update(hood((19,), ret(.72, 3.10, .72, .58), 1.60, .92, .56, [], (1.90, 0, .94, 'x', 1.45), (1.90, 1.5, 52, 6.0), 58, lado=1))
CARROS.update(hood((10,), ret(-2.02, -.98, .44, .46), .80, .60, .42, [], (-1.50, 0, .62, 'x', 1.05), (-1.46, 1.05, 252, 4.0), -64, rad=0, folga=.08))
CARROS.update(hood((18,), ret(-1.86, -.46, .44), 1.60, 1.12, .40, [], (-1.16, 0, 1.14, 'x', 1.05), (-1.10, 1.62, 25, 4.4), 60, lado=1, rad=0, bat=0, zs=.14))
CARROS.update(hood((27,), ret(1.02, 2.26, .56), 1.60, 1.10, .44, [(1.58, .66, .74)], (1.62, 0, 1.12, 'x', 1.30), (1.62, 1.75, 50, 5.0), 66, lado=1, yc=-.36, rad=0, zs=.16))
CARROS.update(hood((26,), ret(-.24, 2.32, .74), 1.95, 1.42, .53, [], (1.00, 0, 1.44, 'x', 1.50), (.80, 2.2, 24, 6.4), 72, lado=1, rad=0, bat=0, zs=.12, up=.12, nx=3))
CARROS.update(hood((21,), [(.94, -.36), (1.74, -.32), (1.74, .32), (.94, .36)], .955, .70, .30, [], (1.34, 0, .43, 'x', 1.10), (1.34, .85, 60, 3.6), 62, simples=.93, rad=0))
CARROS.update({28: dict(cabine=1, poly=ret(1.99, 4.20, 1.2), zf=1.02, mot=(2.62, 0, 1.03, 'x', 1.55), cam=(2.70, 1.75, 338, 6.4), ang=-52)})
CARROS.update(hood((29,), ret(.68, 1.74, .34, .30), .86, .46, .30, [], (1.21, 0, .47, 'x', 1.10), (1.21, .80, 60, 3.6), folga=.04))
CARROS.update(hood((30,), ret(1.06, 1.86, .52, .48), .66, .25, .46, [], (1.44, 0, .26, 'x', 1.05), (1.42, .72, 60, 3.5), folga=.04))
MOTORES = [(.735, .762, .624), (.847, .86, .667), (.847, .95, .588), (.971, .86, .653), (1.047, .82, .65), (1.326, .832, .773)]     # comprimento, largura e altura dos seis motores (sem as correntes)

def moldura(M, poly, H, z0, zf, yb):
    """Só a borda da abertura (o vão já existe na carroceria, com os lados abertos)."""
    P = contorno(poly); h = np.array([H(x, y) for x, y in P]); liga(M, np.c_[P, h - .001], np.c_[P, np.full(len(P), z0 - .004)], 'worn', wear=.6); x0, y0 = P.min(0); x1, y1 = P.max(0)
    return dict(x0=x0, x1=x1, y0=y0, y1=y1, zsh=lambda x, y: -9., H=H, yb=yb, zf=zf)

def tatra(i, c, m, t, st, pv, pc):
    """Cabine basculante: a cabine inteira tomba para a frente e o motor fica à vista sobre o chassi."""
    b = t['P'].min(1); a = t['P'].max(1); ab = np.abs(t['P'][..., 1]).max(1); k = (t['K'] == 0) & (b[:, 0] > 1.955) & (b[:, 2] > 1.05) & ~((ab < .62) & (a[:, 2] < 1.26) & (a[:, 0] < 4.13)) & ~((b[:, 0] > 3.80) & (a[:, 2] < 1.17) & (ab > 1.0))
    # peças que atravessam o limite continuam inteiras, do lado do chassi
    tam, resto = pega(t, k), pega(t, ~k); piv = np.round(np.array([4.16, 0, 1.14]) / st) * st; M = Model('capo28')
    with M.group(2):
        for x in (2.02, 3.32, 3.92): M.box((x, 0, 1.13), (.10, .80, .16), 'iron', .012)
        M.box((2.70, 0, 1.005), (1.30, .80, .03), 'iron', .006); radiador(M, 3.62, 0, 1.20, 2.02, .86, .10)
        for s in (1, -1): M.box((2.62, s * .60, 1.20), (1.00, .20, .05), 'checker', .008); M.tube([(2.02, s * .50, 1.26), (2.6, s * .52, 1.28), (3.3, s * .50, 1.26), (3.56, s * .30, 1.34)], .022, 'gasket', 8, 4)
        bateria(M, 2.28, -.62, 1.226, pi / 2); garrafa(M, 3.02, .62, 1.226, 'cream', .2); garrafa(M, 2.34, .62, 1.226, 'white', 0); M.lathe([(0, .02), (.02, .10), (.06, .115), (.44, .115), (.48, .10), (.50, .02)], (2.80, -.66, 1.345), (1, 0, 0), 'olive', 18, ang=40)      # reservatório de ar
        [M.box((x, -.66, 1.345), (.03, .245, .245), 'steel', .01) for x in (2.93, 3.17)]; chicote(M, [(2.0, -.30, 1.30), (2.04, 0, 1.36), (2.0, .34, 1.30)]); M.box((1.975, 0, 1.36), (.03, 1.0, .34), 'iron', .01)
        M.cyl((3.98, -.52, 1.10), (3.98, .52, 1.10), .035, 'steel', seg=12); [M.cyl((3.30, s * .72, 1.18), (3.62, s * .72, 1.52), .035, 'steel', seg=12) for s in (1, -1)]     # eixo do basculamento e cilindros
    with M.group(1), M.node(4, *piv, 0, 0, math.radians(c['ang'])):
        M.box((3.05, 0, 1.075), (1.7, 1.02, .02), 'black', .004); M.box((1.965, 0, 1.70), (.02, 1.9, 1.0), 'black', .01); [M.box((1.955, y, 1.70), (.02, .05, 1.0), 'iron', .004) for y in (-.6, 0, .6)]
    x, y, z, e, s = c['mot']; M.anchor(21, (x, y, z), (1, 0, 0), s); lim = (1.62, 1.25, 1.10); M.anch.append((23, [x, y, z + lim[2], lim[0], lim[1], 0, 1])); fx, fz, giro, alt = c['cam']; M.anch.append((22, [fx, 0, fz, math.radians(giro), 0, alt, 1]))
    fecha(i, c, m, st, pv, pc, M, tam, resto, piv, 0., '; motores %s' % [round(min(s, lim[0] / q, lim[1] / w, lim[2] / h), 2) for q, w, h in MOTORES])

def capo(i):
    c = CARROS[i]; pv = GL + 'v%02d.bin' % i; pc = GL + 'c%02d.bin' % i; m = Malha(pv); t = m.tris(); st = m.sc / 32767
    if any(a[0] == 30 for a in m.anch):     # já cortado: devolve a tampa antes
        k = Malha(pc); q = pega(k.tris(), k.G == 0)
        for n in range(1, len(k.nodes)): s = q['K'] == n; q['P'][s] += np.array(k.nodes[n][1:4]) * [1, -1, 1]
        q['K'][:] = 0; q['G'][:] = 0; t = une(t, q); m.anch = [a for a in m.anch if a[0] != 30]
    if c.get('cabine'): return tatra(i, c, m, t, st, pv, pc)
    yc = c.get('yc', 0.); t['P'][..., 1] -= yc; tam, resto, H = separa(m, t, [c['poly']], c['zl'], c.get('tol', .035), c.get('up', .25)); P = np.array(c['poly'], float)
    # dobradiça na borda de trás (ou da frente, se o ângulo for negativo), num múltiplo do passo da malha: fechada, a tampa encaixa sem fresta
    lado = c.get('lado', 0)                 # lado = 1: dobradiça ao longo do lado de lá (y positivo na modelagem)
    if lado: yh = lado * (np.abs(P[:, 1]).min() - .004); piv = np.array([P[:, 0].mean(), yh, min(H(x, yh) for x in np.linspace(P[:, 0].min() + .02, P[:, 0].max() - .02, 9)) - .012])
    else: xh = P[:, 0].min() + .004 if c['ang'] > 0 else P[:, 0].max() - .004; piv = np.array([xh, 0, H(xh, 0) - .012])
    piv = np.round(piv / st) * st
    M = Model('capo%02d' % i)
    with M.group(2):
        if c.get('simples'): k = moldura(M, c['poly'], H, c['simples'], c['zf'], c['yb'])
        else: k = cofre(M, c['poly'], H, c['zf'], c['yb'], c['poco'], **{a: c[a] for a in ('zs', 'aba', 'mat', 'fundo', 'folga') if a in c})
        if not c.get('simples'): mobilia(M, k, c['poco'][0][0] if c['poco'] else None, **{a: c[a] for a in ('rad', 'bat', 'tor', 'srv') if a in c})
    with M.group(1), M.node(4, *piv, 0, abs(lado), math.radians(c['ang'])): tampa_dentro(M, c['poly'], H, nx=c.get('nx', 2), ny=c.get('ny', 2))
    # limites do motor: comprimento e largura do vão e altura até o forro da tampa fechada
    x, y, z, e, s = c['mot']; M.anchor(21, (x, y, z), (1, 0, 0) if e == 'x' else (0, 1, 0) if e == 'y' else (-1, 0, 0), s); vx = k['x1'] - k['x0'] - (.09 if c.get('rad', 1) else .02) - .02; vy = 2 * k['yb'] + .10
    zt = min(H(x + a, y + b) for a in (-.22, 0, .22) for b in (-.20, 0, .20)) - .034; lim = (vy, vx) if e == 'y' else (vx, vy); M.anch.append((23, [x, y, zt, lim[0], lim[1], 0, 1])); esc = [round(min(s, lim[0] / a, lim[1] / b, (zt - z) / h), 2) for a, b, h in MOTORES]; fx, fz, giro, alt = c['cam'][:4]; M.anch.append((22, [fx, 0, fz, math.radians(giro), 0, alt, 1]))
    # tira da carroceria o que ficaria boiando dentro do cofre
    r = resto; cen = r['P'].mean(1); pi_ = Polygon(encolhe(c['poly'], .02)); xa, ya, xb, yb_ = pi_.bounds; q = np.flatnonzero((r['K'] == 0) & (cen[:, 0] > xa) & (cen[:, 0] < xb) & (cen[:, 1] > ya) & (cen[:, 1] < yb_) & (cen[:, 2] > c['zf'])); som = np.zeros(len(cen), bool)
    for j in q:
        if pi_.contains(Point(cen[j][:2])) and (abs(cen[j][1]) < k['yb'] or cen[j][2] > k['zsh'](cen[j][0], cen[j][1]) + .004): som[j] = True
    fecha(i, c, m, st, pv, pc, M, tam, pega(r, ~som), piv, yc, '; %d tirados de dentro; motores %s' % (som.sum(), esc))

def fecha(i, c, m, st, pv, pc, M, tam, resto, piv, yc, obs):
    subdivide_big(M, .5); bake_ao(M, .45, 96, None)
    n = dict(P=np.concatenate(M.V), N=np.concatenate(M.N), U=np.concatenate(M.UV), W=np.concatenate(M.WEAR), A=M.AO, M=np.concatenate(M.MAT).astype(np.uint8), K=np.concatenate(M.NODE).astype(np.uint8), F=np.concatenate(M.FREE).astype(np.uint8), G=np.concatenate(M.GRP)); n['P'] = n['P'].copy(); n['P'][n['K'] == 1] -= piv; n['P'][n['K'] == 0] += [0, yc, 0]; resto['P'][..., 1] += yc; dy = lambda a: (a[0], [a[1][0], a[1][1] + yc, *a[1][2:]]); M.anch = [dy(a) for a in M.anch]; M.nodes = [M.nodes[0]] + [dy(a) for a in M.nodes[1:]]
    q = dict(tam); q['P'] = tam['P'] - piv; q['K'] = np.full(len(q['K']), 1, np.uint8); q['G'] = np.zeros(len(q['K']), int); novo = une(q, n)
    fl = lambda a: [a[0], a[1][0], -a[1][1], *a[1][2:]]; anch = [[a[0], a[1][0], -a[1][1], a[1][2], a[1][3], -a[1][4] if a[0] == 21 else a[1][4], a[1][5], a[1][6]] for a in M.anch]
    # encaixe 25: quais armas ficam sobre a tampa e sobem com ela (1 central, 2 duplas, 4 pesada, 8 traseira, 16 míssil do caça)
    po = Polygon(c['poly']).buffer(.03); sob = sum(b for t, b in ((1, 1), (11, 2), (2, 4), (3, 8), (12, 16)) for a in m.anch if a[0] == t and po.contains(Point(a[1], abs(a[2]) - yc)) and a[3] > c.get('zf', 0)); anch.append([25, 0, 0, 0, 0, 0, 0, sob]); obs += '; armas na tampa %d' % sob
    v = grava(pc, novo, m.sc, m.box, [fl(a) for a in M.nodes], anch, 3); w = grava(pv, resto, m.sc, m.box, m.nodes, m.anch + [[30, piv[0], -piv[1] - yc, piv[2], 0, 0, 0, 1]], len(m.grp)); print('capô %02d: tampa %d triângulos, cofre+forro %d; c %s v %s%s' % (i, len(q['P']), len(n['P']), v, w, obs), flush=True)

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for a in sys.argv[2:]:
        try: capo(int(a))
        except Exception: import traceback; print('FALHA', a); traceback.print_exc(limit=-5)
