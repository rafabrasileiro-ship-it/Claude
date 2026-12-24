"""Oficina de modelagem: peças (caixas chanfradas, tubos, tornos, lofts, chapas projetadas) reunidas numa malha única com
oclusão de luz calculada pelo Cycles e gravada no formato lido por Gfx.Mesh.
Eixos de modelagem: +x frente, +y esquerda, z cima (o y troca de sinal na gravação, pois o mundo do jogo é espelhado)."""
import bpy, bmesh, struct, math, os, sys, contextlib
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from shapely.geometry import Polygon, LineString, Point
from shapely import affinity
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from materiais import IDX

pi = math.pi
Q = float(os.environ.get('DETALHE', '1'))      # 1 = garagem; .5 = corrida (menos lados e curvas, mesmas formas)
def qs(n, lo=5): return n if Q >= 1 or n <= lo else max(lo, int(round(n * Q)))

# ---------------------------------------------------------------- curvas
def pchip(pts):
    """Curva suave (monótona) por pontos (x, valor)."""
    pts = sorted(pts); X = np.array([p[0] for p in pts], float); Y = np.array([p[1] for p in pts], float)
    if len(X) == 1: return lambda x: np.full_like(np.asarray(x, float), Y[0])
    if len(X) == 2: return lambda x: np.interp(x, X, Y)
    from scipy.interpolate import PchipInterpolator
    f = PchipInterpolator(X, Y); return lambda x: f(np.clip(x, X[0], X[-1]))

def crom(pts, n=6, closed=False):
    """Catmull-Rom centrípeta por pontos 3D; n divisões por trecho."""
    P = [np.array(p, float) for p in pts]; n = qs(n, 2)
    if len(P) < 3 and not closed: return np.array(P)
    Q = [P[-1]] + P + [P[0], P[1]] if closed else [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        t0 = 0; t1 = t0 + max(1e-6, np.linalg.norm(b - a)) ** .5; t2 = t1 + max(1e-6, np.linalg.norm(c - b)) ** .5; t3 = t2 + max(1e-6, np.linalg.norm(d - c)) ** .5
        for k in range(n):
            t = t1 + (t2 - t1) * k / n
            A1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b; A2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c; A3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
            out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    if not closed: out.append(P[-1])
    return np.array(out)

def fillet(pts, r, n=4):
    """Arredonda os cantos de uma poligonal fechada 2D; r = raio (número ou lista por canto)."""
    P = [np.array(p, float) for p in pts]; m = len(P); out = []
    for i in range(m):
        a, b, c = P[i - 1], P[i], P[(i + 1) % m]; rr = r[i] if hasattr(r, '__len__') else r
        u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        if rr <= 0 or lu < 1e-9 or lv < 1e-9: out.append(b); continue
        d = min(rr, lu * .48, lv * .48); p, q = b + u / lu * d, b + v / lv * d
        for k in range(n + 1): t = k / n; out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    return np.array(out)

def rrect(w, h, r, n=4):
    return fillet([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r, n)

def rot(rx=0, ry=0, rz=0):
    return np.array(Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X'))

def frame_to(d):
    """Base ortonormal com o 3º eixo em d."""
    d = np.array(d, float); d /= np.linalg.norm(d); u = np.array([0, 0, 1.]) if abs(d[2]) < .95 else np.array([1., 0, 0])
    a = np.cross(u, d); a /= np.linalg.norm(a); b = np.cross(d, a); return np.stack([a, b, d], 1)

# ---------------------------------------------------------------- modelo
class Model:
    def __init__(s, name):
        s.name = name; s.V = []; s.N = []; s.UV = []; s.MAT = []; s.NODE = []; s.WEAR = []; s.GRP = []; s.FREE = []
        s.nodes = [(0, [0] * 8)]; s.anch = []; s.cur = 0; s.grp = 0; s.sym = False; s.xf = None; s.free = 0; s.uz = 0.; s.uy = False      # uz, uy: ver textura()
    @contextlib.contextmanager
    def textura(s, uz=0., uy=False):
        """Desloca a textura na altura (metros) e, com uy, espelha as faces de cima no eixo do carro: escolhe a faixa da textura gasta com mais ou menos tinta."""
        o = s.uz, s.uy; s.uz, s.uy = uz, uy
        try: yield
        finally: s.uz, s.uy = o
    # -- contexto
    @contextlib.contextmanager
    def mirror(s):
        o = s.sym; s.sym = True
        try: yield
        finally: s.sym = o
    @contextlib.contextmanager
    def node(s, type, x, y, z, r=0, a=0, b=0, c=0, d=0):
        """Parte móvel: a geometria é escrita em coordenadas do veículo; o pivô é (x,y,z)."""
        s.nodes.append((type, [x, y, z, r, a, b, c, d])); o = s.cur; s.cur = len(s.nodes) - 1
        try: yield s.cur
        finally: s.cur = o
    @contextlib.contextmanager
    def group(s, g):
        o = s.grp; s.grp = g
        try: yield
        finally: s.grp = o
    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, rx=0, ry=0, rz=0, k=1):
        """Desenha num referencial local."""
        o = s.xf; A = rot(rx, ry, rz) * k; t = np.array([x, y, z], float)
        s.xf = (A, t) if o is None else (o[0] @ A, o[0] @ t + o[1])
        try: yield
        finally: s.xf = o
    def anchor(s, t, p, d=(1, 0, 0), k=1):
        p, d = np.array(p, float), np.array(d, float)
        if s.xf is not None: p = s.xf[0] @ p + s.xf[1]; d = s.xf[0] @ d
        for g in ((1, -1) if s.sym else (1,)): s.anch.append((t, [p[0], p[1] * g, p[2], d[0], d[1] * g, d[2], k]))
    def top(s, x, y=0., r=.07, side=None):
        """Altura da peça mais alta (só corpo) em torno de (x, y)."""
        if getattr(s, '_n', -1) != len(s.V):
            k = np.concatenate(s.NODE) == 0; V = np.concatenate(s.V)[k]; s._b = BVHTree.FromPolygons([Vector(v) for v in V.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(V))], all_triangles=True); s._n = len(s.V)
        z = []
        for a, b in ((0, 0), (r, 0), (-r, 0), (0, r), (0, -r)):
            h = s._b.ray_cast(Vector((x + a, y + b, 20)), Vector((0, 0, -1)))[0]
            if h is not None: z.append(h[2])
        return max(z) if z else None
    def center(s, mat, f):
        """Centro (ponderado pela área) dos triângulos de um material que passam no filtro."""
        V = np.concatenate(s.V); m = np.concatenate(s.MAT) == IDX[mat]; c = V.mean(1); A = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); a = np.linalg.norm(A, axis=1); n = A / np.maximum(a, 1e-9)[:, None]; k = m & f(c, n)
        return None if not k.any() else (c[k] * a[k][:, None]).sum(0) / a[k].sum()
    # -- entrada de triângulos: cantos (M,3,3), normais (M,3,3), uv (M,3,2), desgaste (M,3)
    def tris(s, v, n, uv, mat, wear=None):
        if len(v) == 0: return
        v = np.asarray(v, float); n = np.asarray(n, float); uv = np.asarray(uv, float); wear = np.zeros(v.shape[:2]) if wear is None else wear
        if s.xf is not None:
            A, t = s.xf; v = v @ A.T + t; n = n @ A.T
        l = np.linalg.norm(n, axis=-1, keepdims=True); n = n / np.maximum(l, 1e-9)
        for sgn in ((1, -1) if s.sym else (1,)):
            vv, nn, uu, ww = v, n, uv, wear
            if sgn < 0: vv = (v * [1, -1, 1])[:, ::-1]; nn = (n * [1, -1, 1])[:, ::-1]; uu = uv[:, ::-1]; ww = wear[:, ::-1]
            s.V.append(vv); s.N.append(nn); s.UV.append(uu); s.WEAR.append(ww); k = len(vv)
            s.MAT.append(np.full(k, IDX[mat] if isinstance(mat, str) else mat) if not isinstance(mat, np.ndarray) else mat)
            s.NODE.append(np.full(k, s.cur)); s.GRP.append(np.full(k, s.grp)); s.FREE.append(np.full(k, s.free))

    # -- malha indexada → cantos com normais por ângulo, uv por projeção e desgaste nas quinas
    def mesh(s, verts, faces, mat, ang=38, uvs=None, wear=1.0, uvscale=1.0, fm=None, area=True, cn=None):
        """faces: listas de índices (qualquer nº de lados, anti-horário visto de fora). mat: nome ou lista por face. cn = normais prontas por canto (faces triangulares; NaN = calcular)."""
        P = np.asarray(verts, float); T = []; FM = []; FU = []
        for i, f in enumerate(faces):
            f = list(f)
            if len(f) == 4:
                a, b, c, d = f
                if np.linalg.norm(P[a] - P[c]) <= np.linalg.norm(P[b] - P[d]): tt = [(0, 1, 2), (0, 2, 3)]
                else: tt = [(0, 1, 3), (1, 2, 3)]
            elif len(f) == 3: tt = [(0, 1, 2)]
            else:
                from mathutils.geometry import tessellate_polygon
                tt = tessellate_polygon([[Vector(P[k]) for k in f]])
                nn = np.zeros(3)
                for k in range(len(f)): nn += np.cross(P[f[k]], P[f[(k + 1) % len(f)]])
                tt = [t if np.dot(np.cross(P[f[t[1]]] - P[f[t[0]]], P[f[t[2]]] - P[f[t[0]]]), nn) >= 0 else t[::-1] for t in tt]
            for t in tt:
                T.append([f[k] for k in t]); FM.append(i)
                if uvs is not None: FU.append([uvs[i][k] for k in t])
        T = np.array(T); FM = np.array(FM)
        A = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); ar = np.linalg.norm(A, axis=1)
        ok = ar > 1e-10; T, A, ar, FM = T[ok], A[ok], ar[ok], FM[ok]
        if uvs is not None: FU = np.array(FU, float)[ok]
        fn = A / ar[:, None]
        # peso: área × ângulo do canto
        W = np.zeros((len(T), 3))
        for k in range(3):
            a = P[T[:, (k + 1) % 3]] - P[T[:, k]]; b = P[T[:, (k + 2) % 3]] - P[T[:, k]]
            W[:, k] = np.arccos(np.clip((a * b).sum(1) / np.maximum(1e-12, np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1)), -1, 1)) * (ar if area else 1)
        # soldagem por posição
        key = np.round(P * 20000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); TI = inv[T]
        order = np.argsort(TI.reshape(-1), kind='stable'); flat = TI.reshape(-1)[order]; st = np.flatnonzero(np.r_[True, flat[1:] != flat[:-1]]); en = np.r_[st[1:], len(flat)]
        CN = np.zeros((len(T), 3, 3)); WR = np.zeros((len(T), 3)); cosA = math.cos(math.radians(ang)); wf = W.reshape(-1)
        cen = P[T].mean(1)
        for a, b in zip(st, en):
            idx = order[a:b]; f = idx // 3; n = fn[f]; w = wf[idx]
            D = n @ n.T; m = D > cosA
            nn = m @ (n * w[:, None]); CN[f, idx % 3] = nn
            # convexidade: outras faces "caem" em relação à minha
            p = P[T[f[0], idx[0] % 3]]; d = cen[f] - p; h = (n @ d.T); q = np.where(D < .93, -h / np.maximum(1e-6, np.linalg.norm(d, axis=1))[None, :], 0); WR[f, idx % 3] = np.clip(q.max(1) * 1.6, 0, 1)
        if cn is not None: q = cn[FM]; m = ~np.isnan(q[:, 0, 0]); CN[m] = q[m]
        V = P[T]
        if uvs is None:
            ax = np.abs(fn).argmax(1); UV = np.zeros((len(T), 3, 2))
            for a, (i, j) in enumerate(((1, 2), (0, 2), (0, 1))):
                k = ax == a; UV[k, :, 0] = V[k][:, :, i]; UV[k, :, 1] = V[k][:, :, j] - s.uz if j == 2 else np.abs(V[k][:, :, j]) if s.uy else V[k][:, :, j]
            UV *= uvscale
        else: UV = FU
        mm = mat if isinstance(mat, str) else np.array([IDX[mat[i]] if isinstance(mat[i], str) else mat[i] for i in FM])
        s.tris(V, CN, UV, mm, WR * wear)

    # ---------------------------------------------------------------- peças
    def bm(s, bm, mat, ang=38, wear=1.0, mats=None):
        bm.verts.index_update(); bm.verts.ensure_lookup_table(); bm.normal_update()
        s.mesh([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], mat if mats is None else [mats[f.material_index] for f in bm.faces], ang, wear=wear); bm.free()

    def box(s, c, d, mat, bev=.02, seg=1, r=(0, 0, 0), top=(1, 1), shear=(0, 0), wear=1.0, ang=50):
        """Caixa chanfrada: centro, dimensões, rotação; top = escala do topo (x,y); shear = desvio do topo."""
        bm = bmesh.new(); v = []
        for z in (-.5, .5):
            for x, y in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)):
                kx, ky = top if z > 0 else (1, 1); sx, sy = shear if z > 0 else (0, 0)
                v.append(bm.verts.new((x * d[0] * kx + sx, y * d[1] * ky + sy, z * d[2])))
        for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): bm.faces.new([v[i] for i in f])
        b = min(bev, min(d) * .45)
        if min(d) < .023: b = 0
        if Q < .8: seg = 1; b = b if b > .012 else 0
        if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
        A = rot(*r)
        for q in bm.verts: q.co = Vector(A @ np.array(q.co[:]) + np.array(c, float))
        s.bm(bm, mat, ang, wear)

    def cyl(s, p0, p1, r0, mat, r1=None, seg=16, bev=0., cap=(1, 1), ang=40, wear=.6, phase=0., mcap=None):
        """Cilindro/cone de p0 a p1, com chanfro opcional nas bordas."""
        p0, p1 = np.array(p0, float), np.array(p1, float); r1 = r0 if r1 is None else r1; L = np.linalg.norm(p1 - p0); B = frame_to(p1 - p0)
        pr = [(0, r0)] if bev <= 0 else [(0, max(1e-4, r0 - bev)), (bev, r0)]
        pr += [(L, r1)] if bev <= 0 else [(L - bev, r1), (L, max(1e-4, r1 - bev))]
        s.lathe(pr, p0, B, mat, seg, cap, ang, wear, phase, mcap)

    def lathe(s, prof, org, basis, mat, seg=24, cap=(0, 0), ang=40, wear=.4, phase=0., mcap=None, mats=None, uvr=None):
        """Sólido de revolução: prof = [(avanço, raio)...] ao longo do 3º eixo da base (matriz 3×3 ou direção). mats = material por trecho."""
        seg = qs(seg, 6); phase = phase if isinstance(phase, float) else 0.
        if max(p[1] for p in prof) > .3 and any(math.hypot(b[0] - a[0], b[1] - a[1]) > .5 and min(a[1], b[1]) > .2 for a, b in zip(prof, prof[1:])):
            q, mm = [prof[0]], []; st = .30 if Q > .8 else .7
            for i, (a, b) in enumerate(zip(prof, prof[1:])):
                n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / st)) if min(a[1], b[1]) > .2 else 1; q += [(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n) for j in range(1, n + 1)]; mm += [mats[i] if mats else mat] * n
            prof, mats = q, mm
        B = basis if hasattr(basis, 'shape') and np.shape(basis) == (3, 3) else frame_to(basis); org = np.array(org, float)
        a = np.arange(seg) * 2 * pi / seg + phase; C, S = np.cos(a), np.sin(a); V = []; F = []; U = []; mt = []
        ln = 0; prev = None; rm = max(p[1] for p in prof) if uvr is None else uvr
        for i, (h, r) in enumerate(prof):
            if prev is not None: ln += math.hypot(h - prev[0], r - prev[1])
            prev = (h, r); V.append(org + (np.stack([C * r, S * r, np.full(seg, h)], 1)) @ B.T)
            if i:
                for k in range(seg):
                    q = (k + 1) % seg; F.append([(i - 1) * seg + k, (i - 1) * seg + q, i * seg + q, i * seg + k]); u0, u1 = a[k] * rm, (a[k] + 2 * pi / seg) * rm; U.append([(u0, l0), (u1, l0), (u1, ln), (u0, ln)]); mt.append(mats[i - 1] if mats else mat)
            l0 = ln
        V = np.concatenate(V); n = len(prof); mc = mcap or mat
        if cap[0] and prof[0][1] > 1e-3: F.append(list(range(seg))[::-1]); U.append([(C[k] * prof[0][1], S[k] * prof[0][1]) for k in range(seg)][::-1]); mt.append(mc)
        if cap[1] and prof[-1][1] > 1e-3: F.append([(n - 1) * seg + k for k in range(seg)]); U.append([(C[k] * prof[-1][1], S[k] * prof[-1][1]) for k in range(seg)]); mt.append(mc)
        if np.linalg.det(B) < 0: F = [f[::-1] for f in F]; U = [u[::-1] for u in U]
        s.mesh(V, F, mt, ang, U, wear)

    def tube(s, pts, r, mat, seg=8, n=5, closed=False, smooth=True, cap=True, wear=.5, ang=50):
        """Tubo ao longo de um caminho; r = número ou lista por ponto original."""
        seg = qs(seg, 5) if seg > 6 else (seg if Q >= 1 else 4)
        P = crom(pts, n, closed) if smooth and len(pts) > 2 else np.array(pts, float)
        if hasattr(r, '__len__'): rr = np.interp(np.linspace(0, len(r) - 1, len(P)), range(len(r)), r)
        else: rr = np.full(len(P), r)
        s.sweep(P, np.stack([np.cos(np.arange(seg) * 2 * pi / seg), np.sin(np.arange(seg) * 2 * pi / seg)], 1), mat, closed, cap, wear, ang, rr)

    def sweep(s, path, sec, mat, closed=False, cap=True, wear=.5, ang=40, scale=None, up=None, mats=None):
        """Varre a seção 2D (u, v) ao longo do caminho; u aponta para o lado (dir × cima), v para cima. Quadros por transporte paralelo, ou com 'up' fixo."""
        P = np.asarray(path, float); sec = np.asarray(sec, float); n = len(P); m = len(sec); T = np.zeros_like(P)
        for i in range(n):
            a, b = P[(i - 1) % n] if closed or i > 0 else P[i], P[(i + 1) % n] if closed or i < n - 1 else P[i]; T[i] = b - a; T[i] /= max(1e-9, np.linalg.norm(T[i]))
        F = []; q = np.array(up if up is not None else ((0, 0, 1) if abs(T[0][2]) < .9 else (1, 0, 0)), float)
        for i in range(n):
            if up is not None: q = np.array(up, float)
            v = q - T[i] * np.dot(q, T[i]); v /= max(1e-9, np.linalg.norm(v)); F.append((np.cross(T[i], v), v)); q = v
        sc = np.ones(n) if scale is None else scale; V = []; per = np.r_[0, np.cumsum(np.linalg.norm(np.roll(sec, -1, 0) - sec, axis=1))]
        ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        for i in range(n): V.append(P[i] + sc[i] * (sec[:, :1] * F[i][0] + sec[:, 1:] * F[i][1]))
        V = np.concatenate(V); Q = []; U = []; mt = []
        ar = 0.5 * np.sum(sec[:, 0] * np.roll(sec[:, 1], -1) - np.roll(sec[:, 0], -1) * sec[:, 1])
        for i in range(n if closed else n - 1):
            j = (i + 1) % n; l0 = ln[i]; l1 = ln[i + 1] if i + 1 < n else ln[i] + np.linalg.norm(P[0] - P[-1])
            for k in range(m):
                h = (k + 1) % m; f = [i * m + k, i * m + h, j * m + h, j * m + k]; u = [(l0, per[k]), (l0, per[k + 1]), (l1, per[k + 1]), (l1, per[k])]
                if ar < 0: f = f[::-1]; u = u[::-1]
                Q.append(f); U.append(u); mt.append(mats[k] if mats else mat)
        if cap and not closed:
            a = list(range(m)); b = [(n - 1) * m + k for k in range(m)]; ua = [tuple(x) for x in sec]
            Q.append(a[::-1] if ar > 0 else a); U.append(ua[::-1] if ar > 0 else ua); Q.append(b if ar > 0 else b[::-1]); U.append(ua if ar > 0 else ua[::-1]); mt += [mat, mat]
        # orientação: o vetor lateral é T × v, então a seção anti-horária em (u, v) fica anti-horária vista contra T
        Q = [f[::-1] for f in Q]; U = [u[::-1] for u in U]
        s.mesh(V, Q, mt, ang, U, wear)

    def prism(s, poly, plane, a, b, mat, bev=.0, seg=1, ang=40, wear=1.0, mats=None, r=0.):
        """Extrusão de um polígono 2D: plane 'xz' (extrude em y de a a b), 'xy' (em z), 'yz' (em x). r = arredonda cantos."""
        P = np.array(poly, float)
        if r: P = fillet(P, r)
        ar = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
        if ar < 0: P = P[::-1]
        bm = bmesh.new()
        def co(p, h): return (p[0], h, p[1]) if plane == 'xz' else (p[0], p[1], h) if plane == 'xy' else (h, p[0], p[1])
        lo = [bm.verts.new(co(p, a)) for p in P]; hi = [bm.verts.new(co(p, b)) for p in P]; n = len(P)
        cw = (plane == 'xz') != (b < a)   # x,z com y para fora inverte o sentido
        def face(v): bm.faces.new(v[::-1] if cw else v)
        face(lo[::-1]); face(hi)
        for i in range(n): j = (i + 1) % n; face([lo[i], lo[j], hi[j], hi[i]])
        if bev > 0:
            rim = [e for e in bm.edges if (e.verts[0] in lo) == (e.verts[1] in lo)]
            bmesh.ops.bevel(bm, geom=rim, offset=bev, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
        s.bm(bm, mat, ang, wear)

    def loft(s, rings, mat, cap=(1, 1), ang=40, wear=.6, closed=True, mats=None, flip=False):
        """Pele por anéis de mesmo nº de pontos. Sentido corrigido automaticamente pelo volume."""
        R = [np.asarray(r, float) for r in rings]; m = len(R[0]); V = np.concatenate(R); F = []; mt = []
        for i in range(len(R) - 1):
            for k in range(m if closed else m - 1):
                h = (k + 1) % m; F.append([i * m + k, i * m + h, (i + 1) * m + h, (i + 1) * m + k]); mt.append(mats[i][k] if mats else mat)
        if closed and cap[0]: F.append(list(range(m))[::-1]); mt.append(mat)
        if closed and cap[1]: F.append([(len(R) - 1) * m + k for k in range(m)]); mt.append(mat)
        c = V.mean(0); vol = 0
        for f in F:
            for k in range(1, len(f) - 1): vol += np.dot(V[f[0]] - c, np.cross(V[f[k]] - c, V[f[k + 1]] - c))
        if (vol < 0) != flip: F = [f[::-1] for f in F]
        s.mesh(V, F, mt, ang, wear=wear)

    def ball(s, c, r, mat, seg=16, rings=9, zmin=-1., k=(1, 1, 1), wear=.2, ang=60):
        """Esfera (ou calota a partir de zmin) com escala por eixo."""
        seg = qs(seg, 7); rings = qs(rings, 4); pr = []; t0 = math.acos(max(-1, min(1, zmin)))
        for i in range(rings + 1): t = t0 * (1 - i / rings); pr.append((math.cos(t), max(1e-4, math.sin(t))))
        a = np.arange(seg) * 2 * pi / seg; V = []; F = []
        for h, q in pr: V.append(np.stack([np.cos(a) * q * r * k[0], np.sin(a) * q * r * k[1], np.full(seg, h * r * k[2])], 1) + np.array(c, float))
        for i in range(rings):
            for j in range(seg): q = (j + 1) % seg; F.append([i * seg + j, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + j])
        if zmin > -1: F.append(list(range(seg))[::-1])
        s.mesh(np.concatenate(V), F, mat, ang, wear=wear)

    def bolt(s, p, d, r=.018, h=.012, mat='steel'):
        if Q < .8 and r < .035: return
        s.cyl(p, np.array(p, float) + np.array(d, float) * h, r, mat, r * .85, seg=6, wear=.3, ang=30, cap=(0, 1))

    # ---------------------------------------------------------------- casco (pele) com furos e chapas projetadas
    def shell(s, bm_or_arrays, mat, ang=38, wear=.6):
        pass


def refine(V, F, mt, step):
    """Triangula as faces do casco com pontos internos em malha regular: a oclusão por vértice e as chapas projetadas seguem a mesma superfície."""
    V = [np.array(v, float) for v in V]; E = {}; out = []; om = []
    def split(a, b):
        k = (min(a, b), max(a, b))
        if k not in E:
            p, q = V[k[0]], V[k[1]]; n = int(math.ceil(np.linalg.norm(q - p) / step - 1e-6)); E[k] = []
            for i in range(1, n): V.append(p + (q - p) * i / n); E[k].append(len(V) - 1)
        return E[k] if a < b else E[k][::-1]
    for f, m in zip(F, mt):
        lp = []
        for i, a in enumerate(f): lp.append(a); lp += split(a, f[(i + 1) % len(f)])
        P = np.array([V[i] for i in lp]); n = np.zeros(3)
        for i in range(len(P)): n += np.cross(P[i], P[(i + 1) % len(P)])
        ln = np.linalg.norm(n)
        if ln < 1e-10: continue
        if len(lp) == 3: out.append(lp); om.append(m); continue
        if len(lp) == 4:
            a, b, c, d = lp; T = [(a, b, c), (a, c, d)] if np.linalg.norm(P[0] - P[2]) <= np.linalg.norm(P[1] - P[3]) else [(a, b, d), (b, c, d)]; out += [list(t) for t in T]; om += [m, m]; continue
        n /= ln; B = frame_to(n); o = P.mean(0); q = (P - o) @ B; pts = [Vector((x, y)) for x, y in q[:, :2]]; ids = list(lp); L = len(lp); ed = [(i, (i + 1) % L) for i in range(L)]
        pg = Polygon(q[:, :2])
        if pg.is_valid and pg.area > step * step * .8:
            inn = pg.buffer(-step * .42)
            if not inn.is_empty:
                x0, y0, x1, y1 = inn.bounds; nx, ny = max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step))
                for i in range(nx + 1):
                    for j in range(ny + 1):
                        c = (x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny)
                        if inn.buffer(1e-6).contains(Point(c)): pts.append(Vector(c)); V.append(o + B[:, 0] * c[0] + B[:, 1] * c[1]); ids.append(len(V) - 1)
        try:
            v2, _, fc, ov, _, _ = delaunay_2d_cdt(pts, ed, [], 1, 1e-7); mp = []
            for i, p in enumerate(v2):
                if ov[i]: mp.append(ids[ov[i][0]])
                else: V.append(o + B[:, 0] * p.x + B[:, 1] * p.y); mp.append(len(V) - 1)
            got = 0
            for t in fc:
                a = np.array([v2[i][:2] for i in t]); ar = np.cross(a[1] - a[0], a[2] - a[0])
                if abs(ar) < 1e-12 or not pg.buffer(1e-6).contains(Point(a.mean(0))): continue
                t = [mp[i] for i in t]; out.append(t if ar > 0 else t[::-1]); om.append(m); got += abs(ar) / 2
            if abs(got - pg.area) > .02 * pg.area: raise ValueError
        except Exception:
            from mathutils.geometry import tessellate_polygon
            for t in tessellate_polygon([[Vector(p) for p in P]]):
                w = np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]); t = [lp[i] for i in t]; out.append(t if np.dot(w, n) > 0 else t[::-1]); om.append(m)
    return np.array(V), out, om


class Skin:
    """Casco fechado (malha indexada) que aceita cortes (caixas de roda, tomadas de ar) e recebe chapas projetadas."""
    def __init__(k, V, F, mat='paint'):
        k.V = np.asarray(V, float); k.F = [list(f) for f in F]; k.mt = [mat] * len(k.F); k.bvh()
    def bvh(k): k.B = BVHTree.FromPolygons([Vector(v) for v in k.V], k.F, all_triangles=False, epsilon=0.0)
    def _obj(k, V, F, idx):
        me = bpy.data.meshes.new('t'); me.from_pydata([tuple(v) for v in V], [], F); me.update()
        o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
        for i in range(8): me.materials.append(bpy.data.materials.get('m%d' % i) or bpy.data.materials.new('m%d' % i))
        me.polygons.foreach_set('material_index', idx); return o
    def cut(k, V, F, mat='gasket', op='DIFFERENCE'):
        """Subtrai um sólido fechado; as paredes do furo ficam com o material dado."""
        names = list(dict.fromkeys(k.mt + [mat])); a = k._obj(k.V, k.F, [names.index(m) for m in k.mt]); b = k._obj(V, F, [names.index(mat)] * len(F))
        md = a.modifiers.new('b', 'BOOLEAN'); md.operation = op; md.object = b; md.solver = 'EXACT'
        try: md.material_mode = 'INDEX'
        except Exception: pass
        e = a.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh()
        k.V = np.array([v.co[:] for v in me.vertices]); k.F = [list(p.vertices) for p in me.polygons]; k.mt = [names[min(p.material_index, len(names) - 1)] for p in me.polygons]
        e.to_mesh_clear()
        for o in (a, b): m = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(m)
        k.fine = False; k.bvh(); return k
    def fino(k):
        if not getattr(k, 'fine', False): k.V, k.F, k.mt = refine(k.V, k.F, k.mt, .32 if Q > .8 else .8); k.fine = True; k.bvh()
        return k
    def cut_cyl(k, p0, p1, r, mat='gasket', seg=28):
        p0, p1 = np.array(p0, float), np.array(p1, float); B = frame_to(p1 - p0); a = np.arange(seg) * 2 * pi / seg + .01; c = np.stack([np.cos(a) * r, np.sin(a) * r, 0 * a], 1) @ B.T
        V = np.concatenate([p0 + c, p1 + c]); F = [list(range(seg))[::-1], [seg + i for i in range(seg)]] + [[i, (i + 1) % seg, seg + (i + 1) % seg, seg + i] for i in range(seg)]
        return k.cut(V, F, mat)
    def cut_box(k, c, d, mat='gasket', r=(0, 0, 0)):
        V = np.array([(x, y, z) for z in (-.5, .5) for x, y in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))]) * np.array(d) @ rot(*r).T + np.array(c, float)
        return k.cut(V, [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], mat)
    def cut_prism(k, poly, plane, a, b, mat='gasket'):
        P = np.array(poly, float); n = len(P); ar = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); P = P if ar > 0 else P[::-1]
        a, b = min(a, b), max(a, b)
        co = lambda h: np.stack([P[:, 0], np.full(n, h), P[:, 1]], 1) if plane == 'xz' else np.stack([P[:, 0], P[:, 1], np.full(n, h)], 1) if plane == 'xy' else np.stack([np.full(n, h), P[:, 0], P[:, 1]], 1)
        V = np.concatenate([co(a), co(b)]); F = [list(range(n))[::-1], [n + i for i in range(n)]] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        if plane == 'xz': F = [f[::-1] for f in F]
        return k.cut(V, F, mat)
    def add(k, M, ang=34, wear=.5): k.fino(); M.mesh(k.V, k.F, k.mt, ang, wear=wear); return k

    # raios: plano de projeção → direção
    DIR = {'+y': (0, -1, 0), '-y': (0, 1, 0), '+x': (-1, 0, 0), '-x': (1, 0, 0), '+z': (0, 0, -1), '-z': (0, 0, 1)}
    def hit(k, side, u, v, far=20.):
        """Ponto e normal da pele visto do lado dado; (u,v) = (x,z) dos lados, (y,z) de frente/trás, (x,y) de cima/baixo."""
        d = np.array(k.DIR[side], float); o = np.array((u, 0, v) if side[1] == 'y' else (0, u, v) if side[1] == 'x' else (u, v, 0), float) - d * far
        p, n, i, t = k.B.ray_cast(Vector(o), Vector(d))
        if p is None: return None
        n = np.array(n); return np.array(p), n if np.dot(n, d) < 0 else -n

    def suave(k, ang=34):
        """Normais por canto da pele (todas as faces triangulares), com a mesma quebra por ângulo usada ao desenhar o casco. None se houver face com mais lados."""
        c = getattr(k, '_sv', None)
        if c is not None and c[0] is k.B: return c[1]
        r = None
        if all(len(f) == 3 for f in k.F):
            T = np.array(k.F); P = k.V; A = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); l = np.linalg.norm(A, axis=1); fn = A / np.maximum(l, 1e-12)[:, None]; W = np.zeros((len(T), 3))
            for a in range(3):
                u, w = P[T[:, (a + 1) % 3]] - P[T[:, a]], P[T[:, (a + 2) % 3]] - P[T[:, a]]; W[:, a] = np.arccos(np.clip((u * w).sum(1) / np.maximum(1e-12, np.linalg.norm(u, axis=1) * np.linalg.norm(w, axis=1)), -1, 1)) * l
            _, inv = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_inverse=True); TI = inv.reshape(-1)[T].reshape(-1); o = np.argsort(TI, kind='stable'); q = TI[o]; st = np.flatnonzero(np.r_[True, q[1:] != q[:-1]]); en = np.r_[st[1:], len(q)]; r = np.zeros((len(T), 3, 3)); ca = math.cos(math.radians(ang)); wf = W.reshape(-1)
            for a, b in zip(st, en): i = o[a:b]; f = i // 3; n = fn[f]; r[f, i % 3] = ((n @ n.T) > ca) @ (n * wf[i][:, None])
            r /= np.maximum(np.linalg.norm(r, axis=2, keepdims=True), 1e-9); r = (T, r)
        k._sv = (k.B, r); return r
    def normal(k, side, u, v, sv, far=20.):
        """Normal suave interpolada no ponto da pele visto do lado dado."""
        d = np.array(k.DIR[side], float); o = np.array((u, 0, v) if side[1] == 'y' else (0, u, v) if side[1] == 'x' else (u, v, 0), float) - d * far; p, _, i, _ = k.B.ray_cast(Vector(o), Vector(d))
        if p is None: return None
        a, b, c = k.V[sv[0][i]]; e, g, h = b - a, c - a, np.array(p) - a; x, y, z = e @ e, e @ g, g @ g; w = x * z - y * y
        if abs(w) < 1e-14: return None
        s, t = (z * (h @ e) - y * (h @ g)) / w, (x * (h @ g) - y * (h @ e)) / w; n = sv[1][i][0] * (1 - s - t) + sv[1][i][1] * s + sv[1][i][2] * t; l = np.linalg.norm(n)
        return None if l < 1e-6 else (n / l if n @ d < 0 else -n / l)

    AX = {'y': (0, 2), 'x': (1, 2), 'z': (0, 1)}
    def arestas(k, side):
        """Arestas da pele visíveis do lado dado que formam dobra, no plano de projeção: (n, 2, 2). As chapas são cortadas nelas para assentar sem
        afundar na lataria. Dobras muito suaves ficam de fora na versão de corrida (a malha interna da chapa já as acompanha)."""
        c = getattr(k, '_ar', None)
        if c is None or c[0] is not k.B: c = k._ar = (k.B, {})
        if side in c[1]: return c[1][side]
        d = np.array(k.DIR[side], float); ax = k.AX[side[1]]; E = {}
        for f in k.F:
            P = k.V[f]; n = np.zeros(3)
            for a in range(1, len(f) - 1): n += np.cross(P[a] - P[0], P[a + 1] - P[0])
            l = np.linalg.norm(n)
            if l < 1e-12 or np.dot(n / l, d) > -.02: continue
            m = P.mean(0); h = k.B.ray_cast(Vector(m - d * 20), Vector(d))[0]
            if h is None or np.dot(np.array(h) - m, d) < -.012: continue      # encoberta por outra parte
            for a, b in zip(f, f[1:] + f[:1]): E.setdefault((min(a, b), max(a, b)), []).append(n / l)
        lim = math.cos(math.radians(.7 if Q > .8 else 3.2)); E = np.array(sorted(e for e, n in E.items() if len(n) != 2 or np.dot(*n) < lim)).reshape(-1, 2); r = c[1][side] = k.V[E][:, :, ax] if len(E) else np.zeros((0, 2, 2)); return r

    def patch(k, M, side, poly, mat, off=.006, bev=.008, step=.07, r=0., rim=None, both=False, smooth=True, holes=None):
        """Chapa moldada sobre a pele: polígono no plano de projeção, com borda arredondada, dividida nas arestas da pele e com folga constante
        (off) em relação a ela. both = repete do outro lado (só ±y)."""
        P = np.array(poly, float); step = step / (Q if Q > .6 else .6)
        if r: P = fillet(P, r, 4)
        pg = Polygon(P).buffer(0)
        if Q < .8 and bev < .007: bev = 0
        if holes:
            for h in holes: pg = pg.difference(Polygon(h))
        if pg.is_empty: return
        geoms = list(pg.geoms) if hasattr(pg, 'geoms') else [pg]; E = k.arestas(side); lo, hi = E.min(1) if len(E) else E, E.max(1) if len(E) else E
        for g in geoms:
            ins = g.buffer(-bev) if bev > 0 else None
            if ins is not None and (ins.is_empty or hasattr(ins, 'geoms')): ins = None
            ring0 = LineString(g.exterior.coords).segmentize(step); pts = list(ring0.coords)[:-1]; edges = [(i, (i + 1) % len(pts)) for i in range(len(pts))]
            for q in g.interiors: rr = list(LineString(q.coords).segmentize(step).coords)[:-1]; b = len(pts); pts += rr; edges += [(b + i, b + (i + 1) % len(rr)) for i in range(len(rr))]
            core = (ins if ins is not None else g)
            if ins is not None:
                r1 = list(LineString(ins.exterior.coords).segmentize(step).coords)[:-1]; b = len(pts); pts += r1; edges += [(b + i, b + (i + 1) % len(r1)) for i in range(len(r1))]
            x0, y0, x1, y1 = g.bounds
            if len(E):
                for a, b in E[(lo[:, 0] < x1) & (hi[:, 0] > x0) & (lo[:, 1] < y1) & (hi[:, 1] > y0)]:
                    if abs(a - b).max() < 1e-5: continue
                    c = LineString([a, b]).intersection(g)
                    for q in (c.geoms if hasattr(c, 'geoms') else [c]):
                        if q.geom_type == 'LineString' and q.length > 1e-4: w = list(q.coords); pts += w; edges += [(len(pts) - len(w) + i, len(pts) - len(w) + i + 1) for i in range(len(w) - 1)]
            x0, y0, x1, y1 = core.bounds; inn = core.buffer(-step * .45)
            if not inn.is_empty:
                nx, ny = int((x1 - x0) / step) + 1, int((y1 - y0) / step) + 1
                for i in range(1, nx):
                    for j in range(1, ny):
                        q = (x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny)
                        if inn.contains(Point(q)): pts.append(q)
            v2, _, fc, ov, _, _ = delaunay_2d_cdt([Vector(p[:2]) for p in pts], edges, [], 1, 1e-5)
            C2 = np.array([p[:2] for p in v2]); H = np.ones(len(v2)) if ins is None else np.array([1. if core.distance(Point(p)) < 1e-4 else 0. for p in C2]); S0 = np.zeros((len(v2), 3)); ok = np.zeros(len(v2), bool)
            for i, p in enumerate(C2):
                q = k.hit(side, p[0], p[1])
                if q is not None: S0[i] = q[0]; ok[i] = True
            d = np.array(k.DIR[side], float); gb = g.buffer(1e-5); F = []; FN = []; N = np.zeros((len(v2), 3))
            for f in fc:
                f = list(f)
                if not all(ok[i] for i in f) or not gb.contains(Point(C2[f].mean(0))): continue
                n = np.cross(S0[f[1]] - S0[f[0]], S0[f[2]] - S0[f[0]]); l = np.linalg.norm(n)
                if l < 1e-11: continue
                if np.dot(n, d) > 0: f = f[::-1]; n = -n
                F.append(f); FN.append(n / l)
                for a in range(3): u, w = S0[f[(a + 1) % 3]] - S0[f[a]], S0[f[(a + 2) % 3]] - S0[f[a]]; N[f[a]] += n / l * math.acos(max(-1, min(1, np.dot(u, w) / max(1e-12, np.linalg.norm(u) * np.linalg.norm(w)))))
            if not F: continue
            N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]; c = np.ones(len(v2))
            for f, n in zip(F, FN):
                for a in f: c[a] = min(c[a], np.dot(N[a], n))
            V = S0 + N * ((off * H + (1 - H) * min(off, .0016)) / np.maximum(c, .55))[:, None]
            sv = k.suave() if smooth else None; cn = None
            if sv is not None:      # o miolo da chapa reflete como a lataria embaixo dela, sem mostrar as facetas
                cn = np.full((len(F), 3, 3), np.nan)
                for j, f in enumerate(F):
                    if min(H[i] for i in f) < 1: continue
                    m = C2[f].mean(0); q = [k.normal(side, *(C2[i] + (m - C2[i]) * .03), sv) for i in f]
                    if all(a is not None for a in q): cn[j] = q
            used = sorted({i for f in F for i in f}); mp = {o: n for n, o in enumerate(used)}
            V = V[used]; F = [[mp[i] for i in f] for f in F]
            sy = M.sym; M.sym = sy or both; M.mesh(V, F, mat, 30, wear=.3, cn=cn); M.sym = sy

    def line(k, M, side, pts, w=.014, mat='gasket', off=.002, step=.06, closed=False, both=False, smooth=0):
        """Friso/vinco: fita estreita sobre a pele ao longo de uma poligonal do plano de projeção, com um ponto em cada aresta que ela cruza."""
        P = [tuple(p) for p in pts]
        if smooth: P = [tuple(p[:2]) for p in crom([(*p, 0) for p in P], smooth, closed)]
        if closed: P.append(P[0])
        L = LineString(P); T = list(np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(L.coords), axis=0), axis=1))]); E = k.arestas(side); x0, y0, x1, y1 = L.bounds; X = set()
        for a, b in (E[(E.min(1)[:, 0] <= x1) & (E.max(1)[:, 0] >= x0) & (E.min(1)[:, 1] <= y1) & (E.max(1)[:, 1] >= y0)] if len(E) else ()):
            c = L.intersection(LineString([a, b]))
            for q in (c.geoms if hasattr(c, 'geoms') else [c]):
                if q.geom_type == 'Point': X.add(round(L.project(q), 5))
        T = sorted(set(round(t, 5) for t in T) | X); T = [t for i, t in enumerate(T) if i == 0 or t - T[i - 1] > 1e-4]; W = []
        for a, b in zip(T, T[1:]): m = max(1, math.ceil((b - a) / step - 1e-6)); W += [a + (b - a) * i / m for i in range(m)]
        W.append(T[-1]); run = []
        def flush():
            if len(run) < 2: run.clear(); return
            V = []; F = []
            for i, (p, n) in enumerate(run):
                a, b = run[max(0, i - 1)][0], run[min(len(run) - 1, i + 1)][0]; t = b - a; t /= max(1e-9, np.linalg.norm(t)); l = np.cross(n, t); l /= max(1e-9, np.linalg.norm(l))
                V += [p + n * off - l * w / 2, p + n * off + l * w / 2]
            for i in range(len(run) - 1): F.append([2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1])
            sy = M.sym; M.sym = sy or both; M.mesh(np.array(V), F, mat, 60, wear=0); M.sym = sy; run.clear()
        for t in W:
            c = L.interpolate(t); q = k.hit(side, c.x, c.y)
            if q is not None and any(abs(t - x) < 2e-4 for x in X):      # sobre uma aresta: normal média das duas faces
                n = [z[1] for z in (k.hit(side, u.x, u.y) for u in (L.interpolate(max(0, t - .003)), L.interpolate(min(L.length, t + .003)))) if z is not None]
                if len(n) == 2: m = n[0] + n[1]; m /= max(1e-9, np.linalg.norm(m)); q = (q[0], m / max(.6, min(np.dot(m, n[0]), np.dot(m, n[1]))))
            if q is None or (run and np.linalg.norm(q[0] - run[-1][0]) > .35): flush()
            if q is not None: run.append(q)
        flush()


def grid_skin(rings, mat='paint'):
    """Casco a partir de anéis fechados (mesmo nº de pontos), tampado nas pontas."""
    R = [np.asarray(r, float) for r in rings]; m = len(R[0]); V = np.concatenate(R); F = []
    for i in range(len(R) - 1):
        for k in range(m): h = (k + 1) % m; F.append([i * m + k, i * m + h, (i + 1) * m + h, (i + 1) * m + k])
    F.append(list(range(m))[::-1]); F.append([(len(R) - 1) * m + k for k in range(m)])
    c = V.mean(0); vol = 0
    for f in F:
        for k in range(1, len(f) - 1): vol += np.dot(V[f[0]] - c, np.cross(V[f[k]] - c, V[f[k + 1]] - c))
    if vol < 0: F = [f[::-1] for f in F]
    return Skin(V, F, mat)


# ---------------------------------------------------------------- oclusão e gravação
def bake_ao(M, dist=.9, samples=128, ground=None):
    """Oclusão por canto: cada parte móvel é calculada sozinha (gira), o corpo com tudo montado."""
    V = np.concatenate(M.V); N = np.concatenate(M.N); NODE = np.concatenate(M.NODE); FREE = np.concatenate(M.FREE); n = len(V); AO = np.ones((n, 3))
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist
    sc.render.bake.margin = 0
    def run(sel, occ):
        vs = V[occ].reshape(-1, 3); me = bpy.data.meshes.new('ao'); k = len(vs) // 3
        me.from_pydata([tuple(p) for p in vs], [], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(k)]); me.update()
        me.normals_split_custom_set([tuple(p) for p in N[occ].reshape(-1, 3)])
        o = bpy.data.objects.new('ao', me); sc.collection.objects.link(o); mt = bpy.data.materials.get('mao') or bpy.data.materials.new('mao'); me.materials.append(mt)
        at = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = at
        ex = []
        if ground is not None:
            g = bpy.data.meshes.new('g'); g.from_pydata([(-20, -20, ground), (20, -20, ground), (20, 20, ground), (-20, 20, ground)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); sc.collection.objects.link(go); ex.append(go)
        for q in bpy.context.selected_objects: q.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        c = np.zeros(len(vs) * 4, np.float32); me.color_attributes['AO'].data.foreach_get('color', c); a = c.reshape(-1, 4)[:, 0].reshape(-1, 3)
        # média entre cantos coincidentes de mesma normal (tira o ruído da amostragem)
        key = np.concatenate([np.round(vs * 2000), np.round(N[occ].reshape(-1, 3) * 8)], 1).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
        s_ = np.bincount(inv, a.reshape(-1)); q_ = np.bincount(inv); a = (s_ / q_)[inv].reshape(-1, 3)
        idx = np.flatnonzero(occ); m = sel[idx]; AO[idx[m]] = a[m]
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        for q in ex: d = q.data; bpy.data.objects.remove(q); bpy.data.meshes.remove(d)
    if getattr(M, 'niveis', False):      # peças acrescentadas por nível: cada uma só sofre a sombra do que já existe no nível dela
        G = np.concatenate(M.GRP); [run((NODE == 0) & (G == g), G <= g) for g in np.unique(G)]
    else: run(NODE == 0, np.ones(n, bool))
    g0 = ground;
    for k in range(1, len(M.nodes)):
        if (NODE == k).any():
            ground = None; run(NODE == k, NODE == k); ground = g0
    M.AO = np.clip(AO, 0, 1)

def subdivide_big(M, maxlen=.55):
    """Divide triângulos grandes para a oclusão por vértice ter resolução."""
    for i in range(len(M.V)):
        for _ in range(4):
            V, N, U, W = M.V[i], M.N[i], M.UV[i], M.WEAR[i]
            L = np.stack([np.linalg.norm(V[:, (k + 1) % 3] - V[:, k], axis=1) for k in range(3)], 1); big = L.max(1) > maxlen
            if not big.any(): break
            out = [[], [], [], [], [], []]; e = L[big].argmax(1); r = np.arange(big.sum())
            for a, src in enumerate((V[big], N[big], U[big], W[big][..., None])):
                p, q, o = src[r, e], src[r, (e + 1) % 3], src[r, (e + 2) % 3]; m = (p + q) / 2
                out[a] = np.concatenate([np.stack([p, m, o], 1), np.stack([m, q, o], 1)])
            k = ~big; M.V[i] = np.concatenate([V[k], out[0]]); M.N[i] = np.concatenate([N[k], out[1]]); M.UV[i] = np.concatenate([U[k], out[2]]); M.WEAR[i] = np.concatenate([W[k], out[3][..., 0]])
            for A in (M.MAT, M.NODE, M.GRP, M.FREE): A[i] = np.concatenate([A[i][k], A[i][big], A[i][big]])

def save(M, path, scale=None, aomin=.0, wheelshade=True):
    V = np.concatenate(M.V); N = np.concatenate(M.N); U = np.concatenate(M.UV); W = np.concatenate(M.WEAR); mat = np.concatenate(M.MAT); nd = np.concatenate(M.NODE); gr = np.concatenate(M.GRP); fr = np.concatenate(M.FREE); AO = getattr(M, 'AO', np.ones(W.shape))
    V = V.copy(); types = [t for t, _ in M.nodes]
    for k, (t, p) in enumerate(M.nodes):
        if k: V[nd == k] -= np.array(p[:3])     # partes móveis: coordenadas em relação ao pivô
    V[..., 1] *= -1; N = N.copy(); N[..., 1] *= -1   # espelho do mundo do jogo (o sentido dos triângulos permanece: a câmera também espelha)
    U = U - np.floor(U.mean(1, keepdims=True) / 8) * 8 * (np.abs(U).max((1, 2), keepdims=True) > 100)
    order = np.argsort(gr, kind='stable'); V, N, U, W, mat, nd, gr, AO, fr = (a[order] for a in (V, N, U, W, mat, nd, gr, AO, fr))
    k = len(V); sc = float(np.abs(V).max()) * 1.0005 if scale is None else scale
    rep = lambda a: np.repeat(a, 3)
    rec = np.zeros(k * 3, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('i', 'u1', 4)])
    rec['p'][:, :3] = np.round(V.reshape(-1, 3) / sc * 32767); rec['p'][:, 3] = np.round(np.clip(W.reshape(-1), 0, 1) * 32767)
    rec['n'][:, :3] = np.round(N.reshape(-1, 3) * 127); rec['u'] = np.round(np.clip(U.reshape(-1, 2) * 256, -32767, 32767)); rec['i'][:, 0] = rep(mat); rec['i'][:, 1] = rep(nd); rec['i'][:, 2] = np.round(np.clip(AO.reshape(-1) * (1 - aomin) + aomin, 0, 1) * 255); rec['i'][:, 3] = rep(fr)
    un, inv = np.unique(rec, return_inverse=True); inv = inv.reshape(-1)
    assert len(un) < 65500, (M.name, len(un))
    # ordem de uso dos vértices (melhor para o cache da GPU)
    first = np.full(len(un), len(inv)); np.minimum.at(first, inv, np.arange(len(inv))); o = np.argsort(first); rk = np.empty_like(o); rk[o] = np.arange(len(o)); un = un[o]; inv = rk[inv]
    gs = np.unique(gr); G = [(int(np.argmax(gr == g)) * 3 if (gr == g).any() else 0, int((gr == g).sum()) * 3) for g in range(int(gs.max()) + 1)]
    P = np.concatenate(M.V).reshape(-1, 3) * [1, -1, 1]; bx = [*P.min(0), *P.max(0)]
    with open(path, 'wb') as f:
        f.write(struct.pack('<6I', 0x314D524D, len(un), len(inv), len(M.nodes), len(M.anch), len(G))); f.write(struct.pack('<7f', sc, *bx))
        for t, p in M.nodes: f.write(struct.pack('<I8f', t, p[0], -p[1], *p[2:]))
        for t, p in M.anch: f.write(struct.pack('<I7f', t, p[0], -p[1], p[2], p[3], -p[4], p[5], p[6]))
        for g in G: f.write(struct.pack('<2I', *g))
        f.write(un.tobytes()); f.write(inv.astype('<u2').tobytes())
    return len(un), k

def finish(M, path, ground=0., dist=.9, samples=96, maxlen=.5, aomin=.0):
    subdivide_big(M, maxlen if Q > .8 else 1.4); bake_ao(M, dist, samples, ground); v, t = save(M, path, aomin=aomin)
    print('%-14s %6d vértices %6d triângulos %5d KB' % (M.name, v, t, os.path.getsize(path) // 1024), flush=True)
