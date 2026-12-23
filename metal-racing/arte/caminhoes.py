"""Pesados: Brutus, Sandcrawler, Avalanche, Jacaré, Guarani e Tatra."""
from pesados import *

def pskin(poly, plane, a, b, bev=.04, seg=2, taper=None, plan=None, mat='paint', r=0., rn=4):
    """Casco facetado: polígono extrudado (como Model.prism), quinas chanfradas; taper(z) e plan(x) multiplicam a largura em y."""
    P = np.array(poly, float); rim = r > 0
    if r: P = fillet(P, r, qs(rn, 2))
    ar = .5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); P = P if ar > 0 else P[::-1]
    co = lambda p, h: (p[0], h, p[1]) if plane == 'xz' else (p[0], p[1], h) if plane == 'xy' else (h, p[0], p[1])
    bm = bmesh.new(); lo = [bm.verts.new(co(p, a)) for p in P]; hi = [bm.verts.new(co(p, b)) for p in P]; n = len(P); bm.faces.new(lo[::-1]); bm.faces.new(hi)
    for i in range(n): j = (i + 1) % n; bm.faces.new([lo[i], lo[j], hi[j], hi[i]])
    L, H = set(lo), set(hi); E = [e for e in bm.edges if not rim or (e.verts[0] in L) == (e.verts[1] in L)]
    if bev > 0:
        bmesh.ops.bevel(bm, geom=E, offset=bev, segments=seg if Q > .8 else 1, profile=.6, affect='EDGES', clamp_overlap=True)
    ln = lambda c: (lambda v, c=sorted(c): np.interp(v, [q[0] for q in c], [q[1] for q in c]))
    for c, no in ((taper, (0, 0, 1)), (plan, (1, 0, 0))):      # corta nas mudanças de inclinação: cada pedaço da lateral fica plano
        if c is not None and not callable(c):
            for h, _ in sorted(c)[1:-1]: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=[h * q for q in no], plane_no=no, dist=1e-4)
    bm.verts.index_update(); bm.verts.ensure_lookup_table(); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.normal_update()
    V = np.array([v.co[:] for v in bm.verts]); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    ft = ln(taper) if taper is not None and not callable(taper) else taper; fp = ln(plan) if plan is not None and not callable(plan) else plan
    if ft is not None: V[:, 1] *= ft(V[:, 2])
    if fp is not None: V[:, 1] *= fp(V[:, 0])
    k = Skin(V, F, mat); k.x = (V[:, 0].min(), V[:, 0].max()); return k

def rails(M, x0, x1, z, y=.42, h=.20, mat='iron'):
    with M.mirror(): M.box(((x0 + x1) / 2, y, z), (x1 - x0, .08, h), mat, .012)
    for x in np.linspace(x0 + .15, x1 - .15, max(2, int((x1 - x0) / 1.1))): M.box((x, 0, z), (.10, y * 2, h * .7), mat, .01)

def axle(M, x, z, yw, hub=.17, r=.075):
    M.cyl((x, -yw, z), (x, yw, z), r, 'iron', seg=10); M.ball((x, .0, z), hub, 'iron', 12, 7, k=(1.1, 1, 1))
    with M.mirror(): M.cyl((x, yw - .05, z), (x, yw + .02, z), hub * .9, 'iron', seg=12); M.box((x, .44, z + .14), (.95, .09, .05), 'iron', .01); M.box((x, .44, z + .19), (.70, .09, .04), 'iron', .01)

def tank(M, p, L, r, mat='chrome', straps=2, seg=20, y2=None):
    """Tanque cilíndrico deitado ao longo de x."""
    x, y, z = p; M.lathe([(0, r * .72), (.03, r * .95), (.06, r), (L - .06, r), (L - .03, r * .95), (L, r * .72)], (x - L / 2, y, z), (1, 0, 0), mat, seg, (1, 1), 50)
    for i in range(straps): xx = x - L / 2 + L * (i + .5) / straps; M.lathe([(-.03, r + .002), (-.03, r + .014), (.03, r + .014), (.03, r + .002)], (xx, y, z), (1, 0, 0), 'steel' if mat != 'chrome' else 'black', seg, ang=30)
    M.cyl((x + L * .25, y, z + r * .92), (x + L * .25, y, z + r + .04), .055, 'steel', seg=10)

def rivets(M, pts, d, r=.018, h=.012, mat='steel'):
    for p in pts: M.bolt(p, d, r, h, mat)

def jrow(a, b, n): return [tuple(np.array(a, float) + (np.array(b, float) - np.array(a, float)) * i / (n - 1)) for i in range(n)]

def arch(M, x, z, r, y0, y1, a0, a1, mat, t=.03, seg=12, lip=0.):
    """Para-lama solto: chapa curva sobre a roda."""
    P = []
    for a in np.linspace(a0, a1, qs(seg, 7)):
        c, s = math.cos(a), math.sin(a); P.append([(x + c * r, y0, z + s * r), (x + c * r, y1, z + s * r - lip * 0), (x + c * (r + t), y1, z + s * (r + t)), (x + c * (r + t), y0, z + s * (r + t))])
    with M.mirror(): M.loft(P, mat, ang=40, wear=.6)

def flap(M, x, y, z, w, h, mat='tyre'): M.box((x, y, z - h / 2), (.02, w, h), mat, .004, r=(0, .06, 0)); M.box((x, y, z), (.05, w, .04), 'steel', .006)

def ladder(M, x, y, z0, z1, w=.36, n=5, axis='y', mat='iron'):
    d = np.array([0, w / 2, 0] if axis == 'y' else [w / 2, 0, 0])
    for s in (1, -1): M.tube([np.array([x, y, z0]) + d * s, np.array([x, y, z1]) + d * s], .018, mat, 6, smooth=False)
    for z in np.linspace(z0 + .08, z1 - .06, n): M.tube([np.array([x, y, z]) - d, np.array([x, y, z]) + d], .015, mat, 5, smooth=False)

def hatchlid(M, x, y, z, r=.30, mat='paint', hinge=True):
    M.lathe([(0, r + .05), (.03, r + .05), (.03, r + .012), (.055, r), (.075, r * .86), (.082, .001)], (x, y, z), (0, 0, 1), mat, 24, ang=30)
    M.tube([(x + .06, y - .07, z + .075), (x + .06, y - .06, z + .12), (x + .06, y + .06, z + .12), (x + .06, y + .07, z + .075)], .013, 'steel', 6)
    if hinge: M.box((x - r - .02, y, z + .045), (.10, .22, .05), 'steel', .01)

def blob(cx, cy, w, h, seed, n=9):
    """Mancha de camuflagem."""
    g = np.random.default_rng(seed); a = np.arange(n) * 2 * pi / n; r = g.uniform(.55, 1.0, n); P = np.stack([cx + np.cos(a) * r * w / 2, cy + np.sin(a) * r * h / 2], 1); return [tuple(p[:2]) for p in crom([(*p, 0) for p in P], 3, True)]

# ================================================================ Brutus 6x6 e Sandcrawler
def brutus(M, sand=False):
    r, w = .60, .44; ax = (-2.36, -1.0, 1.96); yw = .98
    rails(M, -3.05, 2.95, .84); [axle(M, x, r, yw - .2) for x in ax]
    for i, x in enumerate(ax): wheel(M, x, yw, r, r, w, 'mil', 'mil', r * .56, steer=i == 2, mrim='iron' if not sand else 'steel', seg=26, well=.6)
    # cabine e capô blindados
    P = [(.30, .92), (2.92, .92), (3.10, 1.14), (3.04, 1.62), (1.86, 1.86), (1.46, 2.58), (.44, 2.62), (.30, 2.46)]
    k = pskin(P, 'xz', -1.14, 1.14, .045, 2, taper=[(.9, .97), (1.15, 1.0), (1.72, 1.0), (2.62, .80)])
    for s in (1, -1): k.cut_prism([(1.18, .8), (1.32, 1.24), (1.62, 1.38), (2.30, 1.38), (2.60, 1.24), (2.74, .8)], 'xz', s * .62, s * 1.4)
    k.add(M, 28)
    with M.mirror():        # abas dos para-lamas
        for a, b in (((1.16, .92), (1.30, 1.27)), ((1.30, 1.27), (1.61, 1.42)), ((1.61, 1.42), (2.31, 1.42)), ((2.31, 1.42), (2.62, 1.27)), ((2.62, 1.27), (2.76, .92))):
            a, b = np.array(a), np.array(b); c = (a + b) / 2; L = np.linalg.norm(b - a); M.box((c[0], 1.19, c[1]), (L + .02, .22, .03), 'iron', .006, r=(0, -math.atan2(b[1] - a[1], b[0] - a[0]), 0))
    z0, zr = 1.96, 2.44
    glass(M, k, '+x', [(-.84, z0), (-.06, z0), (-.06, zr), (-.74, zr)], r=.03); glass(M, k, '+x', [(.06, z0), (.84, z0), (.74, zr), (.06, zr)], r=.03)
    glass(M, k, '+y', [(.72, 1.94), (1.60, 1.94), (1.36, 2.40), (.72, 2.42)], True, .03)
    for s in (1, -1):       # venezianas de aço erguidas sobre os vidros
        M.box((1.36, s * .42, 2.60), (.34, .74, .022), 'worn', .006, r=(0, -.10, 0)); M.box((1.50, s * .42, 2.56), (.03, .60, .03), 'iron', .006)
    k.line(M, '+y', [(.60, 2.44), (.60, 1.02), (1.10, 1.02), (1.24, 1.34), (1.66, 1.50), (1.66, 1.86)], .016, both=True); handle(M, k, .74, 1.72, 'iron')
    with M.mirror():
        for z in (1.30, 2.30): M.cyl((1.60 if z < 2 else 1.38, 1.13 if z < 2 else .97, z - .06), (1.60 if z < 2 else 1.38, 1.13 if z < 2 else .97, z + .06), .025, 'iron', seg=8)
        rivets(M, jrow((.70, 1.145, 1.12), (.70, 1.145, 1.60), 5) + jrow((.78, 1.145, 1.86), (1.60, 1.145, 1.86), 7), (0, 1, 0), .02, .014)
    # frente: grade de fendas, faróis protegidos, aríete
    for i in range(7): k.patch(M, '+x', rrect_at(-.54 + i * .18, 1.40, .10, .36), 'gasket', .006, .006, .06, r=.02)
    k.line(M, '+x', [(-.68, 1.18), (.68, 1.18), (.68, 1.60), (-.68, 1.60)], .035, 'iron', .010, closed=True)
    for s in (1, -1):
        h = k.hit('+x', s * .90, 1.38); lamp(M, h[0] + [.02, 0, 0], .105, (1, 0, 0), 'iron')
        for d in (-.05, .05): M.tube([(h[0][0] + .01, s * .90 + d, 1.24), (h[0][0] + .09, s * .90 + d, 1.30), (h[0][0] + .09, s * .90 + d, 1.46), (h[0][0] + .01, s * .90 + d, 1.52)], .010, 'iron', 5)
        k.patch(M, '+x', rrect_at(s * .90, 1.20, .14, .05), 'amber', .02, .008, .05, r=.01)
    if not sand:
        M.loft([[(3.10, y, z) for y, z in ((-1.20, .52), (1.20, .52), (1.20, 1.02), (-1.20, 1.02))], [(3.44, y, z) for y, z in ((-1.02, .60), (1.02, .60), (1.02, .92), (-1.02, .92))]], 'worn', ang=25)
        for i in range(5): y = -.80 + i * .40; M.cyl((3.42, y, .76), (3.68, y, .76), .075, 'steel', .008, seg=10)
        for i in range(8): M.box((3.28 - .0, -.98 + i * .28, .775), (.36, .05, .52), 'iron', .008, r=(0, 0, 0)) if False else None
    else: bullbar(M, 3.30, .62, 1.50, 1.0, 'black', .045); M.box((3.12, 0, .80), (.22, 2.2, .30), 'iron', .03, 2); winch(M, 3.22, .92, 1.0)
    # caixa de carga / tropa
    B = [(-1.02, 1.18), (1.02, 1.18), (1.20, 1.42), (1.20, 2.20), (.86, 2.68), (-.86, 2.68), (-1.20, 2.20), (-1.20, 1.42)]
    b = pskin(B, 'yz', -3.06, .20, .03, 1); b.add(M, 28)
    for x in (-3.0, -2.36, -1.70, -1.04, -.38, .14):
        with M.mirror():
            M.box((x, 1.212, 1.81), (.07, .035, .76), 'paint', .01); M.box((x, 1.035, 2.445), (.07, .035, .57), 'paint', .01, r=(.62, 0, 0))
    with M.mirror():
        rivets(M, jrow((-2.92, 1.205, 1.50), (.06, 1.205, 1.50), 22) + jrow((-2.92, 1.205, 2.13), (.06, 1.205, 2.13), 22), (0, 1, 0), .018, .012)
        for x in (-2.03, -1.37, -.71):      # seteiras com tampa
            M.box((x, 1.205, 1.90), (.40, .03, .20), 'iron', .01); M.box((x, 1.222, 1.90), (.28, .02, .07), 'gasket', 0); M.box((x, 1.235, 2.02), (.34, .02, .05), 'steel', .006, r=(.5, 0, 0))
        M.box((-1.70, 1.215, 1.30), (2.5, .03, .22), 'worn', .008)
        M.box((-1.68, .92, .98), (.42, .50, .34), 'iron', .02); M.box((.0, 1.0, .98), (.62, .34, .38), 'paint' if not sand else 'iron', .02); [M.box((x, 1.175, 1.02), (.05, .02, .08), 'steel', .005) for x in (-.16, .16)]
    if sand:
        with M.mirror():
            for i in range(3): jerry(M, (-2.62 + i * .22, 1.31, 1.62), (0, 0, pi / 2) if False else (0, 0, 0), ('red', 'olive', 'olive')[i])
            M.box((-2.40, 1.30, 1.36), (.80, .22, .03), 'iron', .006)
        zr2 = 2.80
        for y in (-.74, .74): M.tube([(-2.95, y, zr2), (.05, y, zr2)], .026, 'black', 7, smooth=False); M.tube([(-2.95, y, zr2 + .16), (.05, y, zr2 + .16)], .026, 'black', 7, smooth=False); [M.tube([(x, y, 2.66), (x, y, zr2 + .16)], .02, 'black', 6, smooth=False) for x in (-2.95, -1.95, -.95, .05)]
        for x in np.linspace(-2.95, .05, 8): M.tube([(x, -.74, zr2), (x, .74, zr2)], .02, 'black', 6, smooth=False)
        lightbar(M, .16, 3.02, 1.35, 5, .095); M.cyl((-2.6, .30, 2.98), (-1.6, .30, 2.98), .14, 'canvas', seg=14, bev=.02); M.box((-2.2, -.30, 2.95), (.9, .5, .26), 'olive', .02)
    else:
        hatchlid(M, -.42, .0, 2.68, .30); M.box((-1.90, 0, 2.70), (1.05, 1.10, .05), 'worn', .012); rivets(M, [(x, y, 2.725) for x in np.linspace(-2.35, -1.45, 4) for y in (-.48, .48)], (0, 0, 1), .02, .014)
    # traseira: portas, estepe, escada, lanternas
    b.line(M, '-x', [(0, 1.24), (0, 2.60)], .022); b.line(M, '-x', [(-.78, 1.28), (.78, 1.28), (.78, 2.42), (-.78, 2.42)], .016, closed=True); tyre_spare(M, (-3.22, -.36, 1.92), .56, .30, pi / 2, style='mil'); ladder(M, -3.12, .52, 1.10, 2.62, .34, 6)
    M.box((-3.12, 0, .92), (.16, 2.30, .20), 'iron', .025, 2)
    for s in (1, -1): M.box((-3.215, s * .96, .94), (.05, .28, .13), 'black', .012); M.box((-3.245, s * 1.02, .94), (.02, .12, .09), 'tail', .006); M.box((-3.245, s * .89, .94), (.02, .09, .09), 'amber', .006)
    with M.mirror():
        M.tube([(.24, .92, 1.0), (.24, 1.02, 1.30), (.24, 1.0, 2.55), (.18, 1.0, 2.86)], .062, 'copper' if not sand else 'iron', 10); M.box((.24, 1.03, 1.95), (.16, .16, .80), 'steel', .03)
        flap(M, -2.98 + .02, .98, .92, .44, .46)
    for s in (1, -1): M.anchor(5, (.14, s * 1.0, 2.90), (-.45, 0, 1), 1)
    mirror_(M, 1.40, 1.0, 2.16, 'black', .22, 1.5); lightbar(M, 1.42, 2.70, 1.3, 4 if sand else 3, .085) if sand else None
    b.patch(M, '+z', [(-1.30, -.17), (-.86, -.17), (-.86, .17), (-1.30, .17)], 'slot', .004, .004, .1); k.patch(M, '+z', [(.52, -.18), (1.38, -.18), (1.38, .18), (.52, .18)], 'slot', .004, .004, .1); b.patch(M, '+y', [(-2.98, 1.66), (.12, 1.66), (.12, 1.74), (-2.98, 1.74)], 'slot', .003, .003, .1, both=True); k.patch(M, '+z', [(1.96, -.18), (2.94, -.18), (2.94, .18), (1.96, .18)], 'slot', .004, .004, .1)

# ================================================================ Avalanche (meia-lagarta com lâmina)
def tracks(M, x0, x1, y, w, zs=.50, rs=.34, rb=.19, nb=4):
    """Lagarta: roda motriz, tensora, rodas de apoio e esteira com o material 'track' (a textura anda com o carro)."""
    from shapely.ops import unary_union
    t = .055; Ci = [(x1 - rs, zs, rs), (x0 + rs * .95, zs - .05, rs * .95)] + [(x0 + rs * 1.55 + (x1 - x0 - rs * 3.1) * i / (nb - 1), t + rb, rb) for i in range(nb)]
    H = unary_union([Point(a, b).buffer(c + t / 2, 12) for a, b, c in Ci]).convex_hull; L = LineString(H.exterior.coords).segmentize(.16 if Q > .8 else .3); P = np.array(L.coords)[:-1]
    for s in (1, -1):
        path = np.stack([P[:, 0], np.full(len(P), s * y), P[:, 1]], 1); sec = [(-w / 2, -t / 2), (w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2)]
        # a normal local sai do contorno: usa 'up' por transporte (caminho plano)
        V = []; n = len(path); cen = np.array([(x0 + x1) / 2, s * y, zs * .7]); F = []; U = []; ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.concatenate([path, path[:1]]), axis=0), axis=1))]; tot = ln[-1]; kk = round(tot / .16) * .16 / tot
        for i in range(n):
            d = path[(i + 1) % n] - path[i - 1]; d /= np.linalg.norm(d); nn = np.array([d[2], 0, -d[0]]); nn = nn if np.dot(nn, path[i] - cen) > 0 else -nn
            for a, b in sec: V.append(path[i] + np.array([0, a, 0]) + nn * b)
        for i in range(n):
            j = (i + 1) % n; l0, l1 = ln[i] * kk, ln[i + 1] * kk
            for q in range(4):
                h = (q + 1) % 4; f = [i * 4 + q, i * 4 + h, j * 4 + h, j * 4 + q]; u = [(l0, q * .3), (l0, q * .3 + .3), (l1, q * .3 + .3), (l1, q * .3)]; A = np.array(V[f[0]]); nn = np.cross(V[f[1]] - A, V[f[2]] - A); c = np.mean([V[g] for g in f], 0); mid = (path[i] + path[j]) / 2
                if np.dot(nn, c - mid) < 0: f = f[::-1]; u = u[::-1]
                F.append(f); U.append(u)
        M.mesh(np.array(V), F, 'track', 30, U, wear=.3)
        for i, (a, b, c) in enumerate(Ci):
            with M.node(1, a, s * y, b, c, 0, s, 1, 1):
                with M.at(a, s * y, b, 0, 0, 0 if s > 0 else pi):
                    if i < 2:
                        M.lathe([(-w * .34, c * .9), (-w * .34, c), (w * .34, c), (w * .36, c * .92), (w * .30, c * .86), (w * .22, c * .5), (w * .34, c * .34), (w * .36, .001)], (0, 0, 0), np.array([[1., 0, 0], [0, 0, 1.], [0, 1., 0]]), 'steel', 22, (1, 0), 32)
                        for q in range(6): g = 2 * pi * q / 6; M.cyl((math.cos(g) * c * .66, w * .24, math.sin(g) * c * .66), (math.cos(g) * c * .66, w * .29, math.sin(g) * c * .66), c * .13, 'gasket', seg=10, cap=(0, 1))
                        if i == 0:
                            for q in range(11): g = 2 * pi * q / 11; M.box((math.cos(g) * c, w * .30, math.sin(g) * c), (.07, .05, .06), 'steel', .005, r=(0, -g, 0))
                    else:
                        M.lathe([(-w * .36, c * .9), (-w * .36, c), (w * .36, c), (w * .36, c * .74)], (0, 0, 0), np.array([[1., 0, 0], [0, 0, 1.], [0, 1., 0]]), 'tyre', 18, (1, 0), 32); M.lathe([(w * .36, c * .76), (w * .30, c * .70), (w * .30, c * .34), (w * .40, c * .28), (w * .42, .001)], (0, 0, 0), np.array([[1., 0, 0], [0, 0, 1.], [0, 1., 0]]), 'steel', 18, ang=32)
    with M.mirror(): M.box(((x0 + x1) / 2, y - w * .62, zs * .62), (x1 - x0 - rs * 2.2, .10, .16), 'iron', .02); [M.tube([(Ci[2 + i][0], y - w * .55, Ci[2 + i][1]), ((x0 + x1) / 2 + (i - 1.5) * .25, y - w * .62, zs * .74)], .035, 'iron', 7, smooth=False) for i in range(nb)]

def lamina(M):
    """Lâmina em V de limpar neve: chapa curva pintada, faixas pretas nas pontas, borda de corte aparafusada, nervuras atrás e balizas."""
    nq = qs(11, 7)
    for s in (1, -1):
        def pt(t, q, d=0.):
            p = lambda a, b: np.array([3.24 - .62 * a - .16 * math.sin(b * pi * .62) + .02 * b, s * 1.24 * a, .12 + .74 * b])
            n = np.cross(p(t + .01, q) - p(t - .01, q), p(t, q + .01) - p(t, q - .01)) * s; return p(t, q) + n / np.linalg.norm(n) * d
        M.loft([[pt(t, q) for q in np.linspace(0, 1, nq)] + [pt(t, q, -.035) for q in np.linspace(1, 0, nq)] for t in np.linspace(0, 1, 5)], 'hazard', ang=30, wear=.9)
        for i in range(5):          # faixas inclinadas
            t0 = .50 + i * .135; qq = np.linspace(.17, .965, nq); a = np.minimum(t0 + .20 * qq, .988); b = np.minimum(t0 + .20 * qq + .066, .988); V = [pt(x, q, .004) for x0, x1, q in zip(a, b, qq) for x in (x0, x1)]
            F = [[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2][::s] for k in range(nq - 1) if b[k + 1] - a[k + 1] > .003 or b[k] - a[k] > .003]; F and M.mesh(V, F, 'black', 40, wear=.9)
        M.loft([[pt(t, -.03, .016), pt(t, .125, .016), pt(t, .125, -.02), pt(t, -.03, -.045)] for t in np.linspace(0, 1, 5)], 'steel', ang=30, wear=.9)
        for t in np.linspace(.09, .93, 7): p = pt(t, .055, .015); M.bolt(p, pt(t, .055, 1.) - pt(t, .055), .022, .014, 'iron')
        M.tube([pt(0, 1, -.017), pt(1, 1, -.017)], .026, 'hazard', 8, smooth=False)
        for t in (.16, .42, .68, .95):          # nervuras
            M.loft([[pt(t, q, -.02) + np.array([-d, e, 0]) for d, e in ((0, -.012), (0, .012), (.03 + .085 * math.sin(pi * q) ** .7, .012), (.03 + .085 * math.sin(pi * q) ** .7, -.012))] for q in np.linspace(.03, .97, qs(7, 4))], 'iron', ang=30)
        e = pt(.97, 1, -.017); M.tube([e, e + np.array([0, 0, .30])], .009, 'black', 6, smooth=False); M.cyl(e + np.array([0, 0, .28]), e + np.array([0, 0, .38]), .017, 'orange', seg=8, bev=.004)
        M.tube([(2.50, s * .34, .74), (2.84, s * .40, .46)], .045, 'iron', 8, smooth=False); M.cyl((2.46, s * .22, 1.0), (2.76, s * .24, .62), .035, 'chrome', seg=8)

def avalanche(M):
    rails(M, -2.55, 2.55, .72, .36); tracks(M, -2.60, .34, .92, .46)
    wheel(M, 1.78, .92, .47, .47, .30, 'mil', 'mil', .27, steer=True, mrim='steel', seg=24, well=.3); axle(M, 1.78, .47, .75, .13, .06)
    # casco do capô (estreito) e caixa blindada (larga)
    k = pskin([(.62, .82), (2.42, .82), (2.50, 1.02), (2.46, 1.46), (.62, 1.64)], 'xz', -.70, .70, .04, 2, taper=[(.8, 1), (1.3, 1), (1.64, .82)]); k.add(M, 28)
    b = pskin([(-2.62, .92), (.66, .92), (.98, 1.58), (.62, 2.16), (.42, 2.26), (-2.44, 2.26), (-2.62, 1.62)], 'xz', -1.12, 1.12, .035, 1, taper=[(.9, .96), (1.15, 1), (1.62, 1), (2.26, .80)]); b.add(M, 26)
    glass(M, b, '+x', [(-.78, 1.70), (-.06, 1.70), (-.06, 2.06), (-.70, 2.06)], r=.03); glass(M, b, '+x', [(.06, 1.70), (.78, 1.70), (.70, 2.06), (.06, 2.06)], r=.03); glass(M, b, '+y', [(-.08, 1.66), (.70, 1.66), (.52, 2.04), (-.08, 2.04)], True, .03)
    b.line(M, '+y', [(-.18, 2.12), (-.18, 1.02), (.66, 1.02), (.88, 1.58)], .015, both=True); handle(M, b, -.04, 1.44, 'iron')
    with M.mirror():        # saia lateral, seteiras, caixas, lagartas cobertas
        for x in (-2.26, -1.62, -.98, -.42): M.box((x, 1.13, 1.38), (.05, .03, .74), 'paint', .008)
        for x in (-1.94, -1.30, -.70): M.box((x, .985, 1.90), (.36, .03, .16), 'iron', .01, r=(.36, 0, 0)); M.box((x, 1.0, 1.90), (.25, .02, .06), 'gasket', 0, r=(.36, 0, 0))
        rivets(M, jrow((-2.50, 1.122, 1.06), (.56, 1.122, 1.06), 22) + jrow((-2.46, 1.122, 1.56), (.80, 1.122, 1.56), 22), (0, 1, 0), .017, .012)
        M.loft([[(x, y0, z), (x, 1.17, z), (x, 1.17, z + .03), (x, y0, z + .03)] for x, z, y0 in ((-2.70, .80, .66), (-2.55, .94, .66), (.30, .96, .66), (.60, .84, .66))], 'paint', ang=30)          # paralama da esteira
        M.loft([[(x, .70, z), (x, 1.14, z - .03), (x, 1.14, z), (x, .70, z + .035)] for x, z in ((1.10, .72), (1.20, .92), (1.42, 1.06), (1.80, 1.11), (2.16, 1.05), (2.36, .90), (2.44, .74))], 'paint', ang=36)     # paralama dianteiro
        M.box((1.30, 1.0, 1.24), (.30, .24, .28), 'paint', .025, 2) if False else None
        lamp(M, (2.36, .92, 1.24), .10, (1, 0, 0), 'iron'); M.lathe([(-.14, .02), (-.10, .08), (0, .105)], (2.345, .92, 1.24), (1, 0, 0), 'paint', 14); M.cyl((2.30, .92, 1.05), (2.32, .92, 1.17), .025, 'iron', seg=8); M.box((2.22, .92, 1.36), (.08, .10, .05), 'amber', .012)
        for i in range(5): M.box((1.06 + i * .24, .715, 1.24), (.16, .02, .22), 'gasket', .004, r=(-.05, 0, 0)); M.box((1.06 + i * .24, .732, 1.24), (.17, .015, .05), 'paint', .004, r=(.5, 0, 0)); M.box((1.06 + i * .24, .735, 1.32), (.17, .015, .05), 'paint', .004, r=(.5, 0, 0)); M.box((1.06 + i * .24, .735, 1.16), (.17, .015, .05), 'paint', .004, r=(.5, 0, 0))
        M.tube([(.70, .74, 1.02), (.50, .98, .98), (-.10, 1.20, .94), (-.60, 1.22, .92)], .045, 'iron', 9)
    for s in (1, -1): tip(M, -.70, s * 1.22, .92, .055, (-1, s * .1, 0), .14, 'iron')
    for i in range(6): k.patch(M, '+x', rrect_at(0, 1.02 + i * .066, 1.04, .040), 'gasket', .014, 0, .1)
    k.line(M, '+z', [(2.30, -.46), (.80, -.52), (.80, .52), (2.30, .46)], .014)
    lamina(M)
    M.box((2.52, 0, .74), (.12, 1.5, .18), 'iron', .02)
    # teto e traseira
    hatchlid(M, -.10, .42, 2.26, .24); b.line(M, '-x', [(-.52, 1.02), (.52, 1.02), (.46, 2.14), (-.46, 2.14)], .018, closed=True); M.box((-2.66, 0, .82), (.14, 2.0, .18), 'iron', .02); jerry(M, (-2.70, .78, 1.24), (0, 0, 0), 'olive'); jerry(M, (-2.70, -.78, 1.24), (0, 0, 0), 'olive')
    for s in (1, -1): M.box((-2.745, s * .86, .82), (.03, .22, .10), 'tail', .01); M.cyl((-2.74, s * .40, .80), (-2.86, s * .40, .80), .03, 'steel', seg=8)
    lightbar(M, .50, 2.34, 1.15, 4, .08); M.tube([(-2.3, -.7, 2.22), (-2.34, -.7, 3.3)], .008, 'black', 5, smooth=False); M.box((-1.55, 0, 2.275), (1.15, 1.10, .05), 'worn', .012)
    k.patch(M, '+z', [(.86, -.17), (2.24, -.17), (2.24, .17), (.86, .17)], 'slot', .005, .004, .08); b.patch(M, '+z', [(-.90, -.17), (-.42, -.17), (-.42, .17), (-.90, .17)], 'slot', .005, .004, .08); b.patch(M, '+y', [(-2.54, 1.20), (-.28, 1.20), (-.28, 1.30), (-2.54, 1.30)], 'slot', .004, .003, .1, both=True); mirror_(M, .60, .96, 1.86, 'black', .16, 1.1)

# ================================================================ Jacaré (cavalo mecânico bicudo)
def jacare(M):
    r, w = .60, .30; ax = (-3.02, -1.66, 2.42); rails(M, -3.70, 3.40, .84, .42, .22)
    for x in ax[:2]: axle(M, x, r, .8); wheel(M, x, 1.06, r, r, w, 'caminhao', 'mil', r * .56, mrim='chrome', seg=28, dual=True, well=.4)
    axle(M, ax[2], r, .8, .12); wheel(M, ax[2], 1.02, r, r, .34, 'caminhao', 'rua', r * .56, steer=True, mrim='chrome', seg=28, well=.8)
    # cabine com leito curto e teto
    c = pskin([(-1.10, .98), (.62, .98), (.66, 1.98), (.34, 2.78), (.18, 2.92), (-.94, 2.94), (-1.10, 2.78)], 'xz', -1.10, 1.10, .06, 3, taper=[(.98, .98), (1.6, 1), (2.0, 1), (2.94, .90)], plan=[(-1.1, 1), (.2, 1), (.66, .95)]); c.add(M, 32)
    zg0, zg1 = 2.06, 2.66
    glass(M, c, '+x', [(-.88, zg0), (-.045, zg0), (-.045, zg1), (-.80, zg1)], r=.05); glass(M, c, '+x', [(.045, zg0), (.88, zg0), (.80, zg1), (.045, zg1)], r=.05); glass(M, c, '+y', [(-.32, 2.02), (.52, 2.02), (.30, 2.62), (-.32, 2.64)], True, .05); glass(M, c, '+y', [(-.92, 2.10), (-.56, 2.10), (-.56, 2.52), (-.92, 2.52)], True, .06)
    glass(M, c, '-x', [(-.55, 2.12), (.55, 2.12), (.52, 2.60), (-.52, 2.60)], r=.05); wipers(M, c, 2.09, ((-.10, -.52), (.52, .10)))
    c.line(M, '+y', [(-.42, 2.70), (-.42, 1.04), (.56, 1.04), (.60, 1.98), (.36, 2.68)], .015, both=True); handle(M, c, -.30, 1.86); [c.line(M, '+y', [(-1.04, z), (.62, z)], ww, 'cream', .005, both=True) for z, ww in ((1.66, .11), (1.50, .035))]
    # capô comprido: seção com topo arredondado
    R = []
    for x, hw, zt in ((.60, .74, 2.06), (.9, .73, 2.05), (2.0, .66, 1.98), (3.0, .60, 1.91), (3.24, .59, 1.89)):
        half = fillet([(0, 1.02), (hw, 1.02), (hw, zt - .10), (hw * .72, zt), (0, zt + .025)], [0, .02, .13, .10, 0], 4); R.append([(x, a, b) for a, b in half] + [(x, -a, b) for a, b in half[-2:0:-1]])
    k = grid_skin(R); k.x = (.6, 3.24); k.add(M, 34); k.line(M, '+z', [(.66, 0), (3.2, 0)], .022, 'chrome', .008); [k.line(M, '+y', [(.70, z), (3.20, z - .06)], ww, 'cream', .005, both=True) for z, ww in ((1.66, .11), (1.50, .035))]
    for i in range(6): k.patch(M, '+y', [(2.30 + i * .13, 1.16), (2.36 + i * .13, 1.16), (2.36 + i * .13, 1.42), (2.30 + i * .13, 1.42)], 'gasket', .004, .003, .08, both=True)
    # grade cromada com filetes creme
    M.prism(fillet([(-.64, .92), (.64, .92), (.64, 1.84), (.44, 1.98), (-.44, 1.98), (-.64, 1.84)], .06, 3), 'yz', 3.22, 3.36, 'chrome', .018, 2); M.prism(fillet([(-.55, 1.0), (.55, 1.0), (.55, 1.80), (.38, 1.90), (-.38, 1.90), (-.55, 1.80)], .04, 3), 'yz', 3.35, 3.365, 'gasket', 0)
    for i in range(13): y = -.48 + i * .08; M.box((3.375, y, 1.43 if abs(y) < .4 else 1.40), (.025, .026, .86 if abs(y) < .4 else .76), 'cream' if i % 2 else 'chrome', .006)
    M.box((3.385, 0, 1.43), (.03, .05, .92), 'chrome', .008); M.ball((3.30, 0, 2.05), .05, 'chrome', 10, 6); M.tube([(3.30, 0, 2.04), (3.36, 0, 2.12), (3.22, 0, 2.16)], [.03, .025, .01], 'chrome', 7)
    # paralamas em gota com faróis
    with M.mirror():
        P = []
        for x, z, y0, y1 in ((1.02, .78, .70, 1.10), (1.12, .98, .69, 1.13), (1.46, 1.20, .68, 1.18), (1.88, 1.34, .66, 1.20), (2.42, 1.42, .63, 1.21), (2.90, 1.38, .60, 1.20), (3.16, 1.24, .59, 1.16), (3.30, 1.02, .59, 1.10), (3.32, .84, .60, 1.06)):
            sec = fillet([(y0, z - .02), (y1 - .03, z - .02), (y1, z - .17), (y1 + .012, z - .17), (y1 + .01, z + .015), (y1 - .10, z + .055), (y0, z + .035)], [0, .02, 0, 0, .05, .06, 0], 3); P.append([(x, a, b) for a, b in sec])
        M.loft(P, 'paint', ang=40, wear=.7)
        M.lathe([(-.30, .02), (-.24, .11), (-.10, .165), (.0, .17), (.010, .150)], (3.22, .92, 1.47), (1, 0, 0), 'chrome', 20, ang=60); lamp(M, (3.225, .92, 1.47), .15, (1, 0, 0), 'chrome'); M.ball((3.02, 1.06, 1.60), .05, 'amber', 10, 6); M.box((3.0, .94, 1.40), (.20, .10, .12), 'chrome', .03)
        # tanques, degraus, filtros, buzina, escapes
        tank(M, (-.12, .98, .70), 1.36, .30); M.box((.72, .98, .52), (.34, .34, .05), 'checker', .008); M.box((.72, 1.0, .84), (.30, .30, .05), 'checker', .008); M.box((.72, .84, .68), (.36, .03, .38), 'chrome', .01); M.box((-.12, .98, 1.02), (1.36, .36, .03), 'checker', .006)
        M.lathe([(0, .10), (.03, .16), (.62, .16), (.66, .12), (.74, .12), (.76, .17), (.80, .16), (.84, .05)], (.94, .90, 1.30), (0, 0, 1), 'chrome', 20, (1, 1), 45); M.tube([(.94, .90, 1.30), (.94, .84, 1.20), (.94, .72, 1.18)], .06, 'chrome', 9)
        M.tube([(-1.0, .55, .72), (-1.26, .70, .74), (-1.30, .82, .90), (-1.30, .82, 1.30)], .062, 'chrome', 10); M.lathe([(0, .085), (.02, .112), (1.0, .112), (1.02, .085), (1.04, .072), (1.62, .072), (1.80, .072)], (-1.30, .82, 1.30), (0, 0, 1), 'chrome', 18, (1, 0), 40)
        for i in range(6): M.box((-1.41, .82, 1.44 + i * .15), (.012, .10, .05), 'gasket', .004)
        M.tube([(-1.30, .82, 3.06), (-1.31, .82, 3.20), (-1.42, .82, 3.34)], .072, 'chrome', 12, 4); M.lathe([(-.05, .072), (0, .076), (-.10, .062)], (-1.45, .82, 3.365), (-1, 0, .75), 'chrome', 12)
        M.cyl((.02, .52, 3.02), (.42, .52, 3.02), .028, 'chrome', .028, seg=10); M.lathe([(0, .028), (.08, .04), (.14, .075), (.15, .07), (.08, .03), (.08, .001)], (.42, .52, 3.02), (1, 0, 0), 'chrome', 14); M.box((.10, .52, 2.96), (.05, .05, .10), 'chrome', .01)
        for x in ax[:2]: arch(M, x, r, .67, .76, 1.24, .35, 2.79, 'chrome' if x < -2 else 'chrome', .02, 12)
        flap(M, -3.74, .98, .86, .52, .52); M.box((-3.74, .98, .30), (.024, .50, .04), 'chrome', .006)
        M.box((-1.25, .99, .66), (.40, .42, .40), 'steel', .03, 2)
    for s in (1, -1): M.anchor(5, (-1.47, s * .82, 3.38), (-1, 0, .8), 1.1)
    # quebra-sol, luzes, espelhos
    M.prism([(.24, 2.85), (.50, 2.775), (.51, 2.795), (.26, 2.885)], 'xz', -.96, .96, 'paint', .006); [M.ball((.16, y, 2.945), .05, 'amber', 10, 6, 0., k=(1.4, .8, .9)) for y in (-.72, -.36, 0, .36, .72)]
    with M.mirror():
        M.tube([(.50, 1.02, 2.02), (.58, 1.36, 2.02), (.58, 1.36, 2.70), (.42, .98, 2.66)], .016, 'chrome', 6, 3); M.box((.56, 1.36, 2.36), (.06, .20, .50), 'chrome', .025, 2); M.box((.525, 1.36, 2.36), (.01, .17, .44), 'black', .006)
    # para-choque texano
    S = [(3.36, -1.26), (3.62, -1.20), (3.70, -.90), (3.72, 0), (3.70, .90), (3.62, 1.20), (3.36, 1.26)]; L = crom([(a, b, 0) for a, b in S], 4); M.sweep(np.stack([L[:, 0], L[:, 1], np.full(len(L), .60)], 1), fillet([(-.03, -.21), (.03, -.21), (.03, .21), (-.03, .21)], .02, 2), 'chrome', up=(0, 0, 1)); M.box((3.40, 0, .62), (.40, 1.0, .20), 'iron', .02)
    for s in (1, -1): lamp(M, (3.745, s * .56, .60), .075, (1, 0, 0), 'black'); lamp(M, (3.728, s * .86, .60), .06, (1, 0, 0), 'black', 'amber')
    M.box((3.754, 0, .60), (.020, .42, .14), 'white', .004)
    # plataforma, quinta roda, mangueiras, lanternas
    M.box((-2.42, 0, .965), (2.60, .96, .03), 'checker', .006); M.box((-1.55, 0, .985), (.80, 1.40, .03), 'checker', .006); M.lathe([(0, .44), (.08, .46), (.11, .42), (.11, .001)], (-2.42, 0, 1.0), (0, 0, 1), 'iron', 24, ang=30); M.box((-2.98, 0, 1.06), (.46, .62, .07), 'iron', .02, r=(0, -.14, 0)); M.box((-3.02, 0, 1.10), (.34, .12, .08), 'gasket', .0, r=(0, -.14, 0))
    for y, m in ((-.10, 'red'), (0, 'black'), (.10, 'blue')): M.tube([(-1.11, y, 2.0), (-1.32, y, 1.66), (-1.50, y * 1.5, 1.30), (-1.36, y * 1.8, 1.02)], .016, m, 6, 6)
    M.box((-3.72, 0, .82), (.08, 1.10, .20), 'chrome', .012); [M.box((-3.765, y, .84), (.02, .15, .10), m, .008) for y, m in ((-.44, 'tail'), (-.26, 'tail'), (.26, 'tail'), (.44, 'tail'), (-.08, 'amber'), (.08, 'amber'))]
    c.patch(M, '+z', [(-.98, -.19), (.10, -.19), (.10, .19), (-.98, .19)], 'slot', .004, .004, .1); [k.patch(M, '+z', [(.72, s * .08), (3.10, s * .08), (3.10, s * .26), (.72, s * .26)], 'slot', .004, .004, .1) for s in (1, -1)]

# ================================================================ Guarani 6x6
def facet(rows, mat='paint'):
    """Casco facetado por estações: cada linha é (x, [(y,z)...] do fundo ao topo, só meia seção)."""
    return grid_skin([[(x if not hasattr(x, '__len__') else x[i], y, z) for i, (y, z) in enumerate(h)] + [(x if not hasattr(x, '__len__') else x[len(h) - 1 - i], -y, z) for i, (y, z) in enumerate(h[::-1])] for x, h in rows], mat)

def guarani(M):
    r, w = .66, .42; ax = (-2.20, -.62, 1.58); yw = .98
    H = lambda zb, wb, z1, w1, z2, w2, zt, wt: [(wb * .6, zb), (wb, zb + .02), (wb + .04, z1), (w1, z1 + .14), (w1, z2), (wt, zt)]
    k = facet([(-3.22, H(.80, .56, 1.08, 1.14, 1.42, 1.14, 2.12, .94)), (-3.14, H(.70, .62, 1.06, 1.20, 1.40, 1.20, 2.18, .98)), (.95, H(.62, .64, 1.06, 1.22, 1.40, 1.22, 2.18, 1.0)), (1.85, H(.62, .64, 1.06, 1.22, 1.38, 1.22, 2.06, .98)), (3.02, H(.86, .60, 1.06, 1.14, 1.34, 1.12, 1.56, .90)), (3.38, H(1.08, .54, 1.14, 1.0, 1.30, .98, 1.36, .82))])
    for x in ax: well(k, x, r, r + .10, .8, .66, seg=26)
    k.x = (-3.22, 3.38); k.add(M, 24, .8)
    for x in ax: axle(M, x, r, .7, .16)
    for i, x in enumerate(ax): wheel(M, x, yw, r, r, w, 'mil', 'mil', r * .54, steer=i == 2, mrim='olive', seg=28, well=.8)
    # camuflagem
    for i, (x, z, a, b, m) in enumerate(((-2.6, 1.75, 1.3, .7, 'brownC'), (-1.15, 1.40, 1.1, .8, 'brownC'), (.25, 1.86, 1.5, .55, 'brownC'), (1.05, 1.28, .9, .5, 'darkC'), (2.35, 1.42, 1.1, .5, 'brownC'), (-1.75, 2.0, .9, .36, 'darkC'), (-.35, 1.55, .7, .5, 'darkC'), (-3.0, 1.25, .5, .5, 'darkC'))):
        for s, sd in (('+y', 1), ('-y', 7)): k.patch(M, s, blob(x + (.3 if s == '-y' else 0), z, a, b, i * 3 + sd), m, .003 if m == 'brownC' else .0058, 0, .09)
    for i, (x, y, a, b, m) in enumerate(((-2.5, .3, 1.5, 1.0, 'brownC'), (-.4, -.5, 1.5, .8, 'brownC'), (1.0, .45, 1.3, .7, 'brownC'), (2.5, -.35, 1.2, .9, 'brownC'), (.2, .55, .9, .5, 'darkC'), (-1.7, -.55, .9, .5, 'darkC'), (2.3, .55, .7, .5, 'darkC'))): k.patch(M, '+z', blob(x, y, a, b, 60 + i), m, .003 if m == 'brownC' else .0058, 0, .09)
    # frente: quebra-ondas, faróis em gaiolas, ganchos, escotilha do motorista e periscópios
    M.box((3.14, 0, 1.52), (.52, 1.36, .035), 'paint', .01, r=(0, .30, 0)); [M.box((3.30, y, 1.46), (.10, .06, .06), 'iron', .01) for y in (-.5, .5)]
    with M.mirror():
        M.box((3.02, .98, 1.52), (.30, .24, .22), 'paint', .03, 2); lamp(M, (3.18, 1.01, 1.53), .085, (1, 0, 0), 'black'); M.box((3.18, .88, 1.53), (.02, .06, .10), 'amber', .008)
        for d in (-.07, .07): M.tube([(3.12, 1.01 + d, 1.42), (3.28, 1.01 + d, 1.46), (3.28, 1.01 + d, 1.60), (3.12, 1.01 + d, 1.66)], .010, 'iron', 5)
        M.lathe([(-.03, .05), (0, .075), (.03, .05), (0, .035), (-.03, .05)], (3.42, .62, 1.10), (0, 1, 0), 'iron', 14)
        M.tube([(2.62, 1.06, 1.60), (2.60, 1.30, 1.66), (2.62, 1.34, 1.96)], .016, 'iron', 6); M.box((2.62, 1.34, 2.02), (.05, .19, .30), 'olive', .02, 2); M.box((2.59, 1.34, 2.02), (.01, .16, .25), 'chrome', .004)
        # lateral: caixas, ferramentas, reservatório, grades, rebites
        M.box((-1.42, 1.235, 1.60), (.70, .07, .34), 'paint', .015, r=(.0, 0, 0)); [M.box((x, 1.275, 1.66), (.05, .02, .09), 'iron', .005) for x in (-1.62, -1.22)]
        M.tube([(-.72, 1.20, 1.72), (.38, 1.20, 1.72)], .020, 'wood', 6, smooth=False); M.box((.48, 1.205, 1.72), (.22, .025, .16), 'iron', .01); M.tube([(-.55, 1.175, 1.84), (.45, 1.175, 1.84)], .016, 'iron', 6, smooth=False)
        rivets(M, jrow((-3.02, 1.225, 1.36), (1.7, 1.225, 1.36), 26), (0, 1, 0), .016, .012); rivets(M, jrow((-3.0, .995 + .02, 2.12), (.9, 1.0 + .02, 2.12), 20), (0, .3, 1), .016, .012)
    for i in range(7): k.patch(M, '-y', [(.92 + i * .10, 1.54), (.98 + i * .10, 1.54), (.98 + i * .10, 1.94), (.92 + i * .10, 1.94)], 'gasket', .008, .003, .08)                     # grade do radiador (lado direito)
    k.line(M, '-y', [(.86, 1.48), (1.66, 1.48), (1.62, 1.98), (.86, 2.0)], .03, 'iron', .010, closed=True); k.patch(M, '+z', [(1.30, -.92), (2.10, -.88), (2.10, -.30), (1.30, -.30)], 'gasket', .0095, .01, .08, r=.04)
    for i in range(6): h = k.hit('+z', 1.38 + i * .13, -.60); M.box(h[0] + [0, 0, .015], (.05, .54, .02), 'iron', .004, r=(0, .35, 0))
    hatchlid(M, 1.55, .52, 2.10, .27); [M.box((1.90, .52 + d, 2.10), (.10, .13, .09), 'olive', .015) for d in (-.17, 0, .17)]; [M.box((1.955, .52 + d, 2.115), (.012, .10, .045), 'glass', .003) for d in (-.17, 0, .17)]
    hatchlid(M, .55, -.50, 2.18, .26); hatchlid(M, .15, .48, 2.18, .26)
    # estação de armas remota
    xt, zt = -1.10, 2.18; M.lathe([(0, .50), (.05, .52), (.08, .48), (.12, .46), (.12, .001)], (xt, 0, zt), (0, 0, 1), 'iron', 28, ang=30); M.box((xt, 0, zt + .22), (.70, .74, .22), 'paint', .035, 2, top=(.86, .86)); M.box((xt - .02, 0, zt + .36), (.42, .42, .08), 'iron', .02)
    M.box((xt + .22, .50, zt + .40), (.34, .22, .30), 'olive', .03, 2); lamp(M, (xt + .40, .53, zt + .44), .06, (1, 0, 0), 'black', 'glass'); lamp(M, (xt + .40, .46, zt + .33), .035, (1, 0, 0), 'black', 'glass'); M.box((xt + .16, .40, zt + .24), (.10, .10, .10), 'iron', .01)
    for s in (1, -1):
        for i in range(3): a = .25 + i * .28; M.cyl((xt + .30, s * (.36 + i * .02), zt + .24 - 0), (xt + .30 + math.cos(a) * .22, s * (.36 + math.sin(a) * .22), zt + .36), .042, 'olive', seg=10)
    # traseira: rampa, lanternas, reboque, antenas, bagagem
    k.line(M, '-x', [(-.72, 1.02), (.72, 1.02), (.66, 2.04), (-.66, 2.04)], .022, closed=True); k.line(M, '-x', [(-.05, 1.12), (.62, 1.12), (.58, 1.96), (-.05, 1.96)], .014, closed=True); M.box((-3.27, 0, .92), (.12, 1.5, .10), 'iron', .015)
    for s in (1, -1): k.patch(M, '-x', rrect_at(s * .96, 1.32, .14, .12), 'tail', .02, .008, .05, r=.015); M.cyl((-3.24, s * .42, .90), (-3.36, s * .42, .90), .04, 'iron', seg=8); M.tube([(-2.9, s * .82, 2.16), (-2.96, s * .84, 3.35)], [.012, .006], 'black', 5, smooth=False); M.cyl((-2.9, s * .82, 2.12), (-2.9, s * .82, 2.24), .035, 'black', seg=8)
    M.tube([(-2.95, -.66, 2.30), (-2.95, .66, 2.30)], .02, 'iron', 6, smooth=False); M.tube([(-2.05, -.66, 2.30), (-2.05, .66, 2.30)], .02, 'iron', 6, smooth=False); [M.tube([(-2.95, y, 2.30), (-2.05, y, 2.30)], .02, 'iron', 6, smooth=False) for y in (-.66, .66)]; M.cyl((-2.72, -.50, 2.32), (-2.72, .20, 2.32), .13, 'canvas', seg=14, bev=.02); M.box((-2.36, .10, 2.29), (.34, .80, .20), 'canvas', .05, 2); M.box((-2.72, .48, 2.28), (.30, .24, .18), 'olive', .02)
    tip(M, .35, -1.20, 2.0, .05, (-.4, -1, .15), .10, 'iron')
    k.patch(M, '+z', [(-.40, -.17), (.95, -.17), (.95, .17), (-.40, .17)], 'slot', .009, .004, .1); k.patch(M, '+z', [(2.06, -.17), (2.86, -.17), (2.86, .17), (2.06, .17)], 'slot', .009, .004, .1)

# ================================================================ Tatra 8x8
def tatra(M):
    r, w = .70, .46; ax = (-3.86, -2.36, 1.42, 2.98); yw = 1.05
    M.cyl((-4.30, 0, .84), (4.00, 0, .84), .17, 'iron', seg=16); rails(M, -4.50, 4.10, 1.12, .43, .22)
    for x in ax:
        M.ball((x, 0, .84), .25, 'iron', 14, 8, k=(1.1, 1, .95))
        with M.mirror(): M.cyl((x, .10, .84), (x, yw - .15, r), .095, 'iron', seg=10); M.cyl((x, yw - .24, r), (x, yw - .10, r), .24, 'iron', seg=14); shock(M, (x + .20, .74, r + .02), (x + .14, .50, 1.20), .04, 'black', False); M.box((x, .54, 1.02), (1.1, .10, .06), 'iron', .01)
    for i, x in enumerate(ax): wheel(M, x, yw, r, r, w, 'mil', 'mil', r * .56, steer=i > 1, mrim='olive', seg=24, well=.5)
    # cabine avançada
    c = pskin([(1.98, 1.06), (4.20, 1.06), (4.30, 1.26), (4.30, 1.80), (4.08, 2.90), (3.94, 3.02), (2.10, 3.02), (1.98, 2.90)], 'xz', -1.28, 1.28, .065, 3, taper=[(1.06, .985), (1.7, 1), (1.95, 1), (3.02, .945)], plan=[(1.98, 1), (3.9, 1), (4.3, .955)])
    for s in (1, -1): c.cut_cyl((2.98, s * .70, r), (2.98, s * 1.6, r), .82, 'gasket', 28)
    c.x = (1.98, 4.30); c.add(M, 32); flare(M, c, 2.98, r, .82, .30, pi - .30, .05, .02, 'plastic')
    z0, z1 = 1.93, 2.74; glass(M, c, '+x', [(-1.10, z0), (-.04, z0), (-.04, z1), (-1.05, z1)], r=.06); glass(M, c, '+x', [(.04, z0), (1.10, z0), (1.05, z1), (.04, z1)], r=.06); wipers(M, c, z0 + .03, ((-.90, -.40), (-.30, .10), (.40, .92)), .05)
    glass(M, c, '+y', [(2.92, 1.92), (3.98, 1.92), (3.88, 2.70), (2.92, 2.70)], True, .06); glass(M, c, '+y', [(2.24, 1.98), (2.66, 1.98), (2.66, 2.62), (2.24, 2.62)], True, .06); c.line(M, '+y', [(2.80, 2.80), (2.80, 1.60), (3.55, 1.45), (4.06, 1.12), (4.10, 1.9), (3.96, 2.82)], .016, both=True); c.line(M, '+y', [(3.62, 1.94), (3.55, 2.68)], .03, 'gasket', .016, both=True); handle(M, c, 2.98, 1.76, 'black')
    # máscara preta com frisos e emblema redondo próprio (engrenagem)
    c.patch(M, '+x', rrect_at(0, 1.56, 1.96, .50), 'black', .012, .012, .08, r=.05)
    for i in range(5): c.line(M, '+x', [(-.92, 1.38 + i * .09), (.92, 1.38 + i * .09)], .030, 'gasket', .022)
    h = c.hit('+x', 0, 1.56)[0]; M.lathe([(.0, .20), (.030, .20), (.036, .17), (.030, .155), (.030, .001)], h + [.01, 0, 0], (1, 0, 0), 'chrome', 28, ang=30, mats=['chrome', 'chrome', 'chrome', 'red'])
    M.box(h + [.045, 0, 0], (.012, .07, .20), 'chrome', .004); M.box(h + [.045, 0, 0], (.012, .20, .06), 'chrome', .004)
    # para-choque com faróis em grupos, ganchos vermelhos
    M.loft([[(x, y, z) for y, z in ((-hw, .66), (hw, .66), (hw, 1.08), (-hw, 1.08))] for x, hw in ((4.02, 1.28), (4.36, 1.28), (4.48, 1.16))], 'olive', ang=25, wear=1); M.box((4.44, 0, .72), (.14, 1.5, .10), 'black', .02); [M.box((4.485, 0, .86 + i * .06), (.012, .90, .025), 'gasket', 0) for i in range(3)]
    for s in (1, -1):
        M.box((4.455, s * .84, .90), (.06, .60, .24), 'black', .02); [lamp(M, (4.50, s * (.64 + i * .20), .90), .082, (1, 0, 0), 'chrome', 'lamp' if i < 2 else 'amber') for i in range(3)]
        M.box((4.52, s * .40, .74), (.16, .06, .12), 'red', .015); M.lathe([(-.03, .045), (0, .07), (.03, .045), (0, .03), (-.03, .045)], (4.62, s * .40, .74), (0, 1, 0), 'red', 12)
    M.prism([(4.02, 2.92), (4.40, 2.80), (4.42, 2.83), (4.05, 2.98)], 'xz', -1.10, 1.10, 'olive', .008); [M.box((3.90, y, 3.045), (.12, .10, .05), 'amber', .015) for y in (-.95, -.3, .3, .95)]; hatchlid(M, 2.55, 0, 3.02, .34, 'paint')
    with M.mirror():        # espelhos altos, degraus
        M.tube([(4.10, 1.18, 2.78), (4.28, 1.44, 2.80), (4.28, 1.48, 1.96), (4.14, 1.24, 1.92)], .017, 'black', 6, 3); M.box((4.27, 1.50, 2.52), (.08, .24, .42), 'black', .03, 2); M.box((4.225, 1.50, 2.52), (.01, .20, .37), 'chrome', .005); M.box((4.27, 1.50, 2.14), (.08, .24, .22), 'black', .03, 2); M.box((4.225, 1.50, 2.14), (.01, .20, .18), 'chrome', .005)
        for z in (.56, .86): M.box((3.98, 1.18, z), (.30, .16, .04), 'checker', .008)
        M.box((3.98, 1.10, .84), (.34, .04, .62), 'olive', .01); M.tube([(4.10, 1.29, 1.20), (4.12, 1.33, 1.30), (4.12, 1.33, 1.76), (4.10, 1.29, 1.84)], .014, 'black', 6)
    # atrás da cabine: tomada de ar, estepe com guincho, escape
    M.box((1.74, .80, 2.05), (.30, .56, 1.72), 'olive', .035, 2); [M.box((1.90 - .32, .80, 1.60 + i * .12), (.02, .44, .06), 'gasket', .004) for i in range(9)]; [M.box((1.74, 1.09, 1.60 + i * .12), (.22, .02, .06), 'gasket', .004) for i in range(9)]; tyre_spare(M, (1.70, -.42, 1.98), .66, .36, pi / 2, style='mil'); M.tube([(1.60, -.42, 1.2), (1.52, -.42, 2.9), (1.70, -.42, 2.98), (1.84, -.42, 2.94)], .04, 'olive', 8, 4)
    M.tube([(1.75, -1.02, 1.10), (1.75, -1.08, 1.5), (1.75, -1.08, 3.0), (1.66, -1.08, 3.16)], .07, 'iron', 12); M.box((1.75, -1.10, 2.2), (.20, .20, 1.1), 'steel', .04, 2); M.anchor(5, (1.62, -1.08, 3.22), (-.5, 0, 1), 1.3)
    # carroceria com tampas e lona sobre arcos
    X0, X1 = -4.62, 1.34; fz = 1.50; M.box(((X0 + X1) / 2, 0, fz - .06), (X1 - X0, 2.56, .12), 'olive', .015); [M.box((x, 0, fz - .18), (.10, 2.4, .14), 'iron', .01) for x in np.linspace(X0 + .3, X1 - .3, 7)]
    with M.mirror():
        for i in range(3):
            a = X0 + .02 + (X1 - X0 - .04) * i / 3; b = X0 + .02 + (X1 - X0 - .04) * (i + 1) / 3; M.box(((a + b) / 2, 1.265, fz + .30), (b - a - .05, .05, .58), 'paint', .012); [M.box((a + (b - a) * q, 1.295, fz + .30), (.06, .03, .54), 'paint', .008) for q in (.18, .5, .82)]; M.box(((a + b) / 2, 1.292, fz + .52), (b - a - .10, .03, .05), 'paint', .008)
            M.box((a, 1.275, fz + .30), (.07, .08, .64), 'iron', .01); [M.box((a + d, 1.31, fz + .10), (.10, .02, .05), 'steel', .005) for d in (.14,)]
        M.box((X1, 1.275, fz + .30), (.07, .08, .64), 'iron', .01)
    for x in (X0, X1): M.box((x + (.03 if x < 0 else -.03), 0, fz + .30), (.05, 2.5, .60), 'paint', .012)
    N = 6; hoops = np.linspace(X0 + .06, X1 - .06, N); R = []
    for i in range(N * 4 - 3):
        t = i / 4; j = int(t); x = hoops[min(j, N - 1)] + (hoops[min(j + 1, N - 1)] - hoops[min(j, N - 1)]) * (t - j); sag = -.045 * math.sin((t - j) * pi); hw, zt = 1.255 + sag * .5, 3.14 + sag
        sec = fillet([(-hw, fz + .50), (hw, fz + .50), (hw - .02, zt - .34), (hw - .34, zt), (-(hw - .34), zt), (-(hw - .02), zt - .34)], [0, 0, .20, .20, .20, .20], 4); R.append([(x, a, b) for a, b in sec])
    t_ = grid_skin(R, 'canvas'); t_.add(M, 34, .2)
    with M.mirror():        # cordas da lona
        for x in hoops: M.tube([(x, 1.27, fz + .52), (x, 1.275, fz + .66), (x, 1.262, fz + 1.0)], .008, 'cream', 4, smooth=False)
    t_.line(M, '-x', [(0, 2.08), (0, 3.06)], .02, 'leather', .006); [t_.patch(M, '-x', rrect_at(s * .56, 2.62, .44, .30), 'black', .008, .006, .08, r=.05) for s in (1, -1)]; [t_.patch(M, '+y', rrect_at(x, 2.60, .50, .30), 'black', .008, .006, .08, r=.05, both=True) for x in (-3.6, -.6)]
    # abaixo da carroceria: tanques, caixas, reservatórios, paralamas, sinalização
    with M.mirror():
        M.box((.40, 1.02, 1.04), (.80, .44, .56), 'olive', .03, 2); M.lathe([(0, .10), (.03, .24), (1.06, .24), (1.10, .10)], (-1.30, 1.0, 1.04), (1, 0, 0), 'olive', 20, (1, 1), 45); [M.box((x, 1.0, 1.04), (.05, .50, .50), 'iron', .01) for x in (-1.05, -.45)]
        [M.box((x, 1.245, 1.10), (.05, .02, .09), 'steel', .005) for x in (.18, .62)]
        for x in ax[:2]: arch(M, x, r, .80, .78, 1.302, .45, 2.70, 'plastic', .022, 12)
        M.loft([[(1.42 + math.cos(a) * .80, .80, r + math.sin(a) * .80), (1.42 + math.cos(a) * .80, 1.27, r + math.sin(a) * .80), (1.42 + math.cos(a) * .825, 1.27, r + math.sin(a) * .825), (1.42 + math.cos(a) * .825, .80, r + math.sin(a) * .825)] for a in np.linspace(.75, 2.5, qs(10, 6))], 'plastic', ang=40)
        flap(M, -4.70, 1.05, 1.12, .46, .52); [M.box((x, 1.29, 1.36), (.10, .02, .05), 'amber', .008) for x in (-3.1, -1.6, .9)]
    M.box((-4.68, 0, 1.12), (.14, 2.3, .16), 'olive', .02); M.lathe([(0, .10), (.12, .08), (.14, .11), (.20, .10), (.22, .001)], (-4.74, 0, 1.10), (-1, 0, 0), 'iron', 14)
    for s in (1, -1): M.box((-4.765, s * .92, 1.12), (.03, .34, .11), 'black', .01); M.box((-4.785, s * 1.02, 1.12), (.015, .12, .08), 'tail', .005); M.box((-4.785, s * .86, 1.12), (.015, .10, .08), 'amber', .005)
    c.patch(M, '+z', [(2.98, -.20), (3.86, -.20), (3.86, .20), (2.98, .20)], 'slot', .004, .004, .1); t_.patch(M, '+z', [(X0 + .15, -.20), (X1 - .15, -.20), (X1 - .15, .20), (X0 + .15, .20)], 'slot', .006, .003, .12); c.line(M, '+y', [(2.02, 1.70), (4.22, 1.70)], .05, 'slot', .006, both=True)
