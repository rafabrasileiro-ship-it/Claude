#!/usr/bin/env python3
"""Motores da oficina, um por nível: V6 Original, V8 Aspirado, V8 Turbo, V10, V12 e V16. Uso: motores.py <assets/gl> [m_0 ... m_5 | o_gancho]
Origem = centro da base (cárter); +x = lado das polias. Grupo 0 = motor, grupo 1 = correntes de içar (só aparecem com o motor pendurado). Encaixe 20 = argola das correntes.
Nós: 1 = polia do virabrequim, 2 = polia de cima (giram com o motor ligado)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from especiais import *
OUT = sys.argv[1] + '/'
ZC = .19                                       # altura do virabrequim

class V:
    """Motor em V: medidas e pontos de cada bancada. n = cilindros por lado, sp = distância entre eles, th = meio ângulo do V."""
    def __init__(e, n, sp=.118, th=pi / 4, zc=ZC): e.n, e.sp, e.th, e.zc = n, sp, th, zc; e.L = n * sp + .05; e.X = [(i - (n - 1) / 2) * sp for i in range(n)]
    def P(e, s, x, yo, z):                     # ponto da bancada s: yo = para fora, z = ao longo do cilindro
        c, q = math.cos(e.th), math.sin(e.th); return np.array([x, s * (yo * c + z * q), -yo * q + z * c + e.zc])
    def bank(e, M, s, x=0.): return M.at(x, 0, e.zc, -s * e.th, 0, 0)

def bloco(M, e, mb, mh, pan='black'):
    """Bloco, cabeçotes, cárter, carcaça da embreagem, tampa da corrente, filtro de óleo, partida e coxins."""
    L = e.L; M.box((0, 0, e.zc - .01), (L, .27, .16), mb, .02); M.prism([(-.10, 0), (.10, 0), (.13, .10), (-.13, .10)], 'yz', -L / 2 + .02, L / 2 - .05, pan, .012); M.box((0, 0, .105), (L - .01, .29, .014), 'steel', .003); M.prism([(-.115, .012), (.115, .012), (.125, .06), (-.125, .06)], 'yz', -L / 2 + .03, -L / 2 + .20, pan, .012)
    M.prism([(-.135, e.zc + .05), (.135, e.zc + .05), (.10, e.zc + .20), (-.10, e.zc + .20)], 'yz', -L / 2 + .005, L / 2 - .005, mb, .01)
    for s in (1, -1):
        with e.bank(M, s):
            M.box((0, 0, .165), (L, .175, .15), mb, .012); M.box((0, 0, .272), (L - .008, .19, .066), mh, .010); M.box((0, 0, .238), (L + .004, .194, .006), 'copper', 0)
            for x in e.X: M.cyl((x + e.sp * .5 if x < e.X[-1] else x, s * .088, .165), (x + e.sp * .5 if x < e.X[-1] else x, s * .093, .165), .020, 'steel', seg=12, cap=(0, 1)) if Q > .8 and x < e.X[-1] else None      # tampões do bloco
            for x in e.X: M.box((x, s * .098, .262), (.052, .014, .050), 'iron', .004)                                    # flange do escapamento
    # atrás: carcaça da embreagem e começo do câmbio
    M.lathe([(0, .001), (0, .185), (.025, .185), (.035, .165), (.10, .125), (.17, .10), (.19, .115), (.205, .115), (.205, .001)], (-L / 2, 0, e.zc + .01), (-1, 0, 0), 'steel', 26, ang=32); [M.bolt((-L / 2 - .002, math.cos(a) * .172, e.zc + .01 + math.sin(a) * .172), (1, 0, 0), .011, .014) for a in np.arange(8) * pi / 4 + .2]
    M.box((L / 2 + .012, 0, e.zc + .06), (.030, .25, .30), 'steel', .012); [M.bolt((L / 2 + .026, y, z), (1, 0, 0), .009, .010) for y in (-.105, .105) for z in (e.zc - .06, e.zc + .06, e.zc + .18)]
    M.lathe([(0, .042), (.012, .046), (.10, .046), (.115, .036), (.115, .001)], (L * .22, .135, e.zc - .055), (.15, 1, -.35), 'orange', 16, ang=40)      # filtro de óleo
    M.cyl((-L / 2 + .02, -.175, .125), (-L / 2 + .20, -.175, .125), .042, 'black', seg=14, bev=.006); M.cyl((-L / 2 + .06, -.175, .185), (-L / 2 + .17, -.175, .185), .022, 'steel', seg=10, bev=.004)                         # motor de partida
    for s in (1, -1): M.box((.02, s * .165, e.zc - .035), (.12, .07, .055), 'iron', .008); M.lathe([(0, .036), (.02, .040), (.045, .040), (.06, .030)], (.02, s * .215, e.zc - .075), (0, 0, 1), 'gasket', 12, (1, 1))

def tampas(M, e, mat, estilo, mb='steel'):
    """Tampas de válvulas: 'lisa', 'aletas', 'rugosa' (com friso e nome em relevo), 'comando' (duplo comando)."""
    L = e.L
    for s in (1, -1):
        with e.bank(M, s):
            if estilo == 'comando':
                for y in (-.050, .050): M.loft([[(x, y + a, .305 + b) for a, b in rrect(.078, .055, .022)] for x in (-L / 2 + .015, L / 2 - .015)], mat, ang=50); M.lathe([(0, .030), (.012, .034), (.022, .030), (.022, .001)], (L / 2 - .016, y, .312), (1, 0, 0), mb, 16)
                M.box((0, 0, .305), (L - .05, .034, .030), 'black', .004)
                for x in e.X: M.box((x, 0, .328), (.030, .030, .022), 'red', .005)                              # bobinas
            else:
                M.box((0, 0, .312), (L - .015, .150, .016), mb, .004); M.loft([[(x, a, .345 + b) for a, b in rrect(.132, .056, .024)] for x in (-L / 2 + .02, L / 2 - .02)], mat, ang=50)
                if estilo == 'aletas': [M.box((0, y, .375), (L - .075, .008, .014), mat, 0) for y in np.linspace(-.036, .036, 5)]
                if estilo == 'rugosa': M.box((0, 0, .374), (L - .10, .060, .008), 'chrome', .003); M.box((0, 0, .3785), (L - .13, .034, .004), mat, 0)
                [M.bolt((x, y, .320), (0, 0, 1), .008, .010, 'chrome') for x in np.linspace(-L / 2 + .035, L / 2 - .035, e.n + 1) for y in (-.070, .070)]
                if s > 0: M.lathe([(0, .020), (.018, .020), (.020, .028), (.034, .028), (.034, .001)], (-L / 2 + .07, 0, .372), (0, 0, 1), 'chrome', 14)
                else: M.lathe([(0, .012), (.030, .012), (.032, .026), (.062, .028), (.068, .018), (.068, .001)], (L / 2 - .08, 0, .372), (0, 0, 1), 'steel', 14)

def cabos(M, e, mat, org, r=.0065):
    """Velas e cabos até o distribuidor (ou a central), presos em pentes."""
    for s in (1, -1):
        for i, x in enumerate(e.X):
            a = e.P(s, x + .028, .102, .292); d = e.P(s, x + .028, .16, .305) - a; M.cyl(a, a + d * .75, .011, 'white', .009, seg=8); M.cyl(a + d * .55, a + d * 1.25, .013, mat, .010, seg=8)
            b = a + d * 1.2; c = e.P(s, x * .75 + org[0] * .25, .100, .375 + .012 * (i % 3)); f = np.array(org, float) + [(.012 * (i - e.n / 2)), s * .020, 0]; M.tube([b, (b + c) / 2 + e.P(s, 0, .02, .02) - e.P(s, 0, 0, 0), c, (c + f) / 2 + [0, 0, .035], f], r, mat, 5, 4)

def correia(M, pol, x, w=.026):
    """Correia em volta das polias [(y, z, r)...] no plano x."""
    from shapely.ops import unary_union
    h = unary_union([Point(y, z).buffer(r, 20) for y, z, r in pol]).convex_hull; o, i = np.array(h.buffer(.006).exterior.coords)[:-1], np.array(h.buffer(-.001).exterior.coords)[:-1]; o = np.array(LineString(o).simplify(.0008).coords)
    n = len(o); V = []; F = []
    for y, z in o: c = np.array(h.exterior.interpolate(h.exterior.project(Point(y, z))).coords[0]); V += [(x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, *c), (x - w / 2, *c)]
    for k in range(n):
        j = (k + 1) % n
        for a in range(4): b = (a + 1) % 4; F.append([k * 4 + a, k * 4 + b, j * 4 + b, j * 4 + a])
    vol = sum(np.dot(np.array(V[f[0]]) - [x, 0, 0], np.cross(np.array(V[f[1]]) - V[f[0]], np.array(V[f[2]]) - V[f[0]])) for f in F); M.mesh(V, F if vol > 0 else [f[::-1] for f in F], 'gasket', 35, wear=0)

def polia(M, x, y, z, r, mat='steel', w=.034, no=None, raios=0):
    def f():
        M.lathe([(0, r * .35), (0, r * .98), (.004, r), (.010, r * .93), (w - .010, r * .93), (w - .004, r), (w, r * .98), (w, r * .72), (w - .012, r * .66), (w - .012, r * .30), (w + .006, r * .26), (w + .006, .001)], (x - w / 2, y, z), (1, 0, 0), mat, 26, ang=30)
        [M.cyl((x + w / 2 - .013, y + math.cos(a) * r * .48, z + math.sin(a) * r * .48), (x + w / 2 - .010, y + math.cos(a) * r * .48, z + math.sin(a) * r * .48), r * .11, 'gasket', seg=10, cap=(0, 1)) for a in np.arange(raios) * 2 * pi / max(1, raios) + .3]
    if no:
        with M.node(2, x, y, z, r, 5): f()
    else: f()

def frente(M, e, mat='steel', vent=True, cor='gasket', alt=(.235, .335)):
    """Polias, correia, bomba d'água, alternador e bomba da direção."""
    x = e.L / 2 + .070; pol = [(0, e.zc - .015, .078), (0, e.zc + .20, .058), (alt[0], alt[1], .036), (-alt[0], alt[1] - .02, .044)]; correia(M, pol, x); polia(M, x, *pol[0], mat, no=1, raios=5); polia(M, x, *pol[1], mat, no=2, raios=4); polia(M, x, *pol[2], 'steel'); polia(M, x, *pol[3], 'steel', raios=3)
    M.cyl((e.L / 2 + .02, 0, pol[0][1]), (x, 0, pol[0][1]), .030, 'steel', seg=12); M.lathe([(0, .055), (.02, .050), (.035, .030)], (e.L / 2 + .02, 0, pol[1][1]), (1, 0, 0), 'steel', 16)
    y, z = pol[2][:2]; M.lathe([(0, .001), (0, .030), (.010, .052), (.030, .058), (.085, .058), (.105, .050), (.112, .025), (.120, .020)], (x - .150, y, z), (1, 0, 0), 'steel', 18, ang=32); [M.box((x - .100, y + math.cos(a) * .058, z + math.sin(a) * .058), (.050, .012, .006), 'gasket', 0, r=(a + pi / 2, 0, 0)) for a in np.arange(9) * 2 * pi / 9]; M.box((x - .09, y - .06, z - .035), (.05, .08, .02), 'iron', .004)
    y, z = pol[3][:2]; M.lathe([(0, .001), (0, .036), (.010, .042), (.080, .042), (.090, .030), (.10, .020)], (x - .125, y, z), (1, 0, 0), 'black', 16, ang=32); M.lathe([(0, .012), (.020, .030), (.055, .030), (.060, .020), (.072, .020), (.072, .001)], (x - .08, y, z + .035), (0, 0, 1), 'white', 12, ang=40, mats=['white', 'white', 'white', 'black', 'black', 'black']); M.box((x - .09, y + .06, z - .03), (.05, .08, .02), 'iron', .004)
    if vent: ventoinha(M, x, pol[1][1])

def ventoinha(M, x, z, no=2):
    """Hélice de aço na frente das polias, girando com o nó dado."""
    with M.node(no, x + .035, 0, z, .16, 5):
        M.lathe([(0, .030), (.012, .040), (.016, .030), (.016, .001)], (x + .022, 0, z), (1, 0, 0), 'steel', 14)
        for a in np.arange(5) * 2 * pi / 5:
            with M.at(x + .034, 0, z, a, 0, 0): M.box((0, 0, .105), (.006, .062, .150), 'worn' if False else 'steel', .002, r=(0, 0, .45))

def coletor(M, e, mat='steel', r=.021, cx=-.10, out=.075, dz=-.17, rc=.032, fim=.12, flange='iron'):
    """Escape tubular: um tubo por cilindro até o coletor de baixo."""
    for s in (1, -1):
        c = e.P(s, 0, .0, .27); y0 = abs(c[1]) + .11 + out; zc_ = e.zc + dz + .10; xc = -e.L / 2 + cx + .10
        for i, x in enumerate(e.X):
            a = e.P(s, x, .100, .262); b = e.P(s, x, .155, .256); k = i / max(1, e.n - 1); M.tube([a, b, (x - .02, s * (y0 - .012 * (i % 2)), b[2] - .070), (xc + (x - xc) * .42 + .03, s * (y0 - .006), zc_ + .045 + .018 * k), (xc + .055, s * (y0 - .012 + .024 * (i % 2)), zc_ + .013 * ((i // 2) % 2))], r, mat, 9, 5)
        M.lathe([(0, rc * 1.45), (.05, rc * 1.35), (.10, rc), (.10 + fim, rc)], (xc + .07, s * y0, zc_ + .004), (-1, 0, -.04), mat, 14, (1, 1)); M.lathe([(0, rc * 1.2), (0, rc * 1.7), (.014, rc * 1.7), (.014, rc * 1.2)], (xc - .02 - fim, s * y0, zc_), (-1, 0, -.04), flange, 14, ang=30)

def carter_log(M, e):
    """Coletor de ferro fundido, enferrujado."""
    for s in (1, -1):
        for x in e.X: M.loft([[e.P(s, x + a, .100, .262 + b) for a, b in rrect(.048, .044, .010)], [e.P(s, x + a - .01, .150, .245 + b) for a, b in rrect(.050, .046, .014)]], 'rust', ang=50)
        P = [e.P(s, x, .162, .236) for x in (e.X[0] - .05, 0, e.X[-1] + .03)]; M.tube(P, .036, 'rust', 10, smooth=False); q = P[0]; M.tube([q, q + [-.05, s * .005, -.03], q + [-.07, s * .0, -.12], q + [-.08, 0, -.20]], .030, 'rust', 10); M.lathe([(0, .03), (0, .046), (.012, .046), (.012, .03)], q + [-.08, 0, -.20], (0, 0, -1), 'rust', 12, ang=30)

def valvula(M, e, mat='steel', h=.05):
    """Coletor de admissão no vale do V, com um duto por cilindro."""
    z = e.zc + .245; M.prism([(-.115, z - .06), (.115, z - .06), (.075, z + h), (-.075, z + h)], 'yz', -e.L / 2 + .02, e.L / 2 - .02, mat, .010)
    for s in (1, -1):
        for x in e.X: M.loft([[(x + a, s * .045, z + h - .012 + b) for a, b in rrect(.060, .040, .014)], [e.P(s, x + a, -.080, .285 + b) for a, b in rrect(.062, .044, .014)]], mat, ang=50)
    return z + h

def carburador(M, x, z, k=1.):
    with M.at(x, 0, z, 0, 0, 0, k):
        M.box((0, 0, .010), (.17, .16, .020), 'iron', .004); M.box((0, 0, .045), (.150, .130, .055), 'brass', .012, 2); M.box((0, 0, .078), (.13, .14, .016), 'steel', .004)
        for s in (1, -1): M.box((s * .092, 0, .045), (.035, .10, .046), 'brass', .010); M.tube([(s * .10, .05, .045), (s * .10, .095, .030), (0, .100, .025)], .006, 'chrome', 5, 3); [M.bolt((s * .110, y, .045 + dz), (s, 0, 0), .006, .006) for y in (-.035, .035) for dz in (-.014, .014)]
        M.box((.02, -.082, .040), (.05, .025, .035), 'steel', .005); M.tube([(.02, -.10, .04), (-.06, -.105, .055), (-.15, -.06, .03)], .004, 'steel', 5, 3)
    return z + .086 * k

def ganchos(M, e, x, z, r=.012):
    """Correntes de içar: quatro pernas dos cabeçotes até a argola."""
    with M.group(1):
        ap = np.array([0, 0, z])
        for sx in (1, -1):
            for s in (1, -1):
                a = e.P(s, sx * x, .0, .305); M.box(tuple(a), (.045, .016, .06), 'hazard', .004); chain(M, [tuple(a + [0, 0, .03]), tuple(ap + [sx * .012, s * .012, -.03])], .020, .0062, 'steel')
        M.tube([ap + [0, math.cos(t) * .036, math.sin(t) * .036] for t in np.arange(12) * pi / 6], .0095, 'steel', 7, 1, closed=True)
    M.anchor(20, tuple(ap + [0, 0, .030]))

# ---------------------------------------------------------------- os seis motores
def v6(M):
    """V6 original: cansado, encardido, filtro redondo de chapa preta e coletor de ferro enferrujado."""
    e = V(3, .120); bloco(M, e, 'iron', 'iron', 'black'); tampas(M, e, 'black', 'lisa', 'iron'); carter_log(M, e); z = valvula(M, e, 'iron', .03); z = carburador(M, .0, z, .9)
    M.lathe([(0, .06), (.004, .150), (.012, .158), (.055, .158), (.063, .150), (.066, .060), (.070, .030), (.070, .001)], (0, 0, z - .006), (0, 0, 1), 'black', 30, (1, 0), 35, mats=['black', 'black', 'rust', 'black', 'black', 'black', 'black']); M.lathe([(0, .014), (.008, .024), (.018, .010), (.018, .001)], (0, 0, z + .064), (0, 0, 1), 'steel', 10); M.loft([[(.10 + a * 0, -.10 + a, z + .026 + b) for a, b in rrect(.075, .046, .012)], [(.20, -.14 + a, z + .024 + b) for a, b in rrect(.080, .048, .012)], [(.285, -.17 + a, z + .010 + b) for a, b in rrect(.060, .040, .012)]], 'black', ang=50); M.box((.2865, -.17, z + .010), (.004, .046, .028), 'gasket', 0)
    dx = -e.L / 2 + .045; M.cyl((dx, 0, z - .16), (dx, 0, z - .055), .030, 'iron', seg=12); M.lathe([(0, .040), (.045, .040), (.060, .030), (.060, .001)], (dx, 0, z - .060), (0, 0, 1), 'black', 14); cabos(M, e, 'black', (dx, 0, z + .005)); frente(M, e, 'iron', vent=True)
    M.tube([(.05, .06, z - .07), (.17, .10, z - .05), (e.L / 2 + .02, .07, e.zc + .235)], .016, 'gasket', 8, 4); M.lathe([(0, .030), (.05, .032), (.06, .020)], (e.L / 2 - .02, .045, e.zc + .255), (.5, .2, 1), 'iron', 12, (1, 1)); ganchos(M, e, .13, .98)

def v8a(M):
    """V8 aspirado: bloco laranja, tampas cromadas com aletas e filtro aberto de corrida."""
    e = V(4); bloco(M, e, 'orange', 'orange', 'chrome'); tampas(M, e, 'chrome', 'aletas', 'steel'); coletor(M, e, 'steel'); z = valvula(M, e, 'steel', .045); z = carburador(M, .0, z, 1.)
    M.lathe([(0, .05), (.002, .165), (.010, .172), (.016, .165), (.016, .150)], (0, 0, z - .006), (0, 0, 1), 'chrome', 34, ang=35); M.lathe([(.016, .150), (.060, .150)], (0, 0, z - .006), (0, 0, 1), 'white', 34, wear=0); [M.box((math.cos(a) * .1515, math.sin(a) * .1515, z + .032), (.004, .006, .043), 'cream', 0, r=(0, 0, a)) for a in np.arange(34 if Q > .8 else 0) * 2 * pi / 34]; M.lathe([(0, .150), (0, .165), (.006, .172), (.016, .160), (.022, .06), (.026, .001)], (0, 0, z + .054), (0, 0, 1), 'chrome', 34, ang=30); M.lathe([(0, .012), (.012, .018), (.022, .001)], (0, 0, z + .079), (0, 0, 1), 'red', 8)
    dx = -e.L / 2 + .045; M.cyl((dx, 0, z - .17), (dx, 0, z - .055), .030, 'steel', seg=12); M.lathe([(0, .044), (.050, .044), (.064, .034), (.064, .001)], (dx, 0, z - .060), (0, 0, 1), 'red', 14); cabos(M, e, 'red', (dx, 0, z + .010)); frente(M, e, 'chrome', vent=True)
    M.tube([(-.05, -.08, z - .05), (.16, -.11, z - .06), (e.L / 2 - .02, -.05, e.zc + .22), (e.L / 2 + .03, -.02, e.zc + .10)], .007, 'chrome', 6, 4); ganchos(M, e, .19, 1.04)

def caracol(M, c, d, r, mat, s=1, boca=(0, 0, 1), w=.62):
    """Caracol de turbina: espiral em torno do eixo d, com a saída na tangente."""
    c = np.array(c, float); B = frame_to(d); n = qs(22, 12); R = []
    for i in range(n + 1):
        t = i / n; a = t * 2 * pi * .97; q = r * (.20 + .26 * t); rad = r * (.60 + .16 * t); o = c + B @ np.array([math.cos(a) * rad, s * math.sin(a) * rad, 0]); u = B @ np.array([math.cos(a), s * math.sin(a), 0]); v = B[:, 2]; R.append([o + (u * math.cos(b) + v * math.sin(b) * w * 1.25) * q for b in np.arange(qs(12, 7)) * 2 * pi / qs(12, 7)])
    M.loft(R, mat, ang=60); a = 2 * pi * .97; o = c + B @ np.array([math.cos(a) * r * .76, s * math.sin(a) * r * .76, 0]); t = B @ np.array([-math.sin(a), s * math.cos(a), 0]); return o, t

def turbo(M, x, y, z, s):
    """Turbocompressor com o eixo ao longo do carro: turbina de ferro atrás e compressor polido na frente."""
    caracol(M, (x - .070, y, z), (1, 0, 0), .078, 'rust', s); M.cyl((x - .045, y, z), (x + .045, y, z), .036, 'iron', seg=14); M.lathe([(0, .05), (.006, .056), (.012, .05)], (x - .036, y, z), (1, 0, 0), 'steel', 16); M.lathe([(0, .05), (.006, .056), (.012, .05)], (x + .026, y, z), (1, 0, 0), 'steel', 16)
    o, t = caracol(M, (x + .070, y, z), (1, 0, 0), .080, 'chrome', s); M.lathe([(0, .060), (.03, .046), (.055, .046), (.062, .054), (.064, .050), (.030, .034), (.020, .034)], (x + .080, y, z), (1, 0, 0), 'chrome', 20, ang=35); M.lathe([(0, .034), (.028, .010), (.040, .010), (.040, .001)], (x + .098, y, z), (1, 0, 0), 'steel', 10)
    for a in np.arange(8 if Q > .8 else 0) * pi / 4:
        with M.at(x + .112, y, z, a, 0, 0): M.box((0, 0, .021), (.018, .003, .024), 'steel', 0, r=(0, 0, .6))
    return o, t

def v8t(M):
    """V8 biturbo: tampas vermelhas, dois turbos na frente e tubos polidos com mangotes azuis."""
    e = V(4); bloco(M, e, 'black', 'steel', 'black'); tampas(M, e, 'red', 'rugosa', 'black'); z = valvula(M, e, 'steel', .04); xt = e.L / 2 - .045
    M.loft([[(x, a, z + .055 + b) for a, b in rrect(w, h, .026)] for x, w, h in ((-e.L / 2 + .06, .12, .07), (-e.L / 2 + .10, .17, .095), (.10, .17, .095), (.155, .11, .085))], 'black', ang=50); [M.box((x, 0, z + .104), (.012, .150, .008), 'chrome', .002) for x in np.linspace(-e.L / 2 + .12, .08, 6)]; M.box((-.05, 0, z + .110), (.15, .052, .006), 'red', .002); M.cyl((.150, 0, z + .055), (.205, 0, z + .055), .042, 'chrome', seg=18, bev=.004); M.cyl((.200, 0, z + .055), (.245, 0, z + .055), .047, 'blue', seg=18, bev=.004); [M.lathe([(0, .049), (.008, .049)], (x, 0, z + .055), (1, 0, 0), 'steel', 18) for x in (.206, .230)]
    M.tube([(.24, 0, z + .055), (.29, .0, z + .058), (.315, .02, z + .055)], .042, 'chrome', 14)
    for s in (1, -1):
        yt, zt = s * .375, e.zc + .235; o, t = turbo(M, xt, yt, zt, s); q = e.P(s, 0, .16, .256)
        for i, x in enumerate(e.X): a = e.P(s, x, .100, .262); b = e.P(s, x, .150, .256); M.tube([a, b, (x + .03, s * (.355 + .010 * (i % 2)), b[2] - .045), (x + .12 if i < 3 else x + .02, s * (.375 - .012 * i % 2), b[2] - .060)], .022, 'copper', 9, 5)
        M.tube([(e.X[0] - .02, s * .365, q[2] - .055), (0, s * .372, q[2] - .062), (xt - .11, s * .370, q[2] - .050), (xt - .075, s * .372, zt - .062)], .032, 'copper', 11, 4); M.tube([(xt - .125, yt, zt), (xt - .19, yt + s * .01, zt + .005), (xt - .26, yt + s * .03, zt - .06), (xt - .30, yt + s * .035, zt - .16), (-.10, yt + s * .02, .06), (-e.L / 2 - .10, yt, .06)], .036, 'steel', 12, 5)
        M.tube([o, o + t * .05, (xt + .07, s * .300, z + .035), (xt + .07, s * .20, z + .058)], .030, 'chrome', 12, 5); M.lathe([(0, .036), (.045, .036)], (xt + .07, s * .215, z + .056), (0, -s, 0), 'blue', 16, (1, 1)); M.tube([(xt + .07, s * .18, z + .058), (xt + .075, s * .09, z + .057), (.315, s * .0, z + .055)], .032, 'chrome', 12, 5)
        M.lathe([(0, .001), (0, .022), (.012, .034), (.040, .034), (.052, .022), (.052, .001)], (xt - .06, yt + s * .055, zt - .115), (0, s * .3, 1), 'brass', 14, ang=35); M.tube([(xt - .06, yt + s * .06, zt - .06), (xt - .03, yt + s * .075, zt - .02)], .005, 'steel', 5, smooth=False)
        M.tube([(xt, yt, zt + .036), (xt - .02, yt * .85, zt + .10), (.05, s * .13, z + .01)], .006, 'steel', 5, 4)
    dx = -e.L / 2 + .02; cabos(M, e, 'hazard', (dx, 0, z + .03)); M.box((dx - .01, 0, z + .03), (.05, .13, .06), 'black', .010); frente(M, e, 'black', alt=(.215, .300)); ganchos(M, e, .19, 1.06)

def v10(M):
    """V10: bloco de alumínio, tampas azuis e dez dutos curvos saindo de duas caixas de ar."""
    e = V(5); bloco(M, e, 'steel', 'steel', 'steel'); tampas(M, e, 'blue', 'aletas', 'steel'); coletor(M, e, 'copper', .020); z = valvula(M, e, 'black', .02)
    for s in (1, -1):
        M.loft([[(x, s * .100 + a, z + .135 + b) for a, b in rrect(w, w, w * .42)] for x, w in ((-e.L / 2 + .02, .055), (-e.L / 2 + .05, .088), (e.L / 2 - .04, .088), (e.L / 2 - .005, .070))], 'blue', ang=55); M.box((0, s * .100, z + .181), (e.L * .62, .022, .006), 'chrome', .002)
        M.cyl((e.L / 2 - .015, s * .100, z + .135), (e.L / 2 + .035, s * .100, z + .135), .036, 'chrome', seg=18, bev=.004); M.lathe([(0, .036), (.012, .050), (.080, .055), (.092, .040), (.092, .001)], (e.L / 2 + .030, s * .100, z + .135), (1, 0, .10), 'red', 20, ang=35, mats=['black', 'red', 'black', 'black']); [M.lathe([(0, .0555), (.004, .0555)], (e.L / 2 + .046 + i * .013, s * .100, z + .1365 + i * .0013), (1, 0, .10), 'black', 20) for i in range(5 if Q > .8 else 0)]
        for x in e.X: M.tube([(x, s * .100, z + .150), (x, s * .040, z + .172), (x, -s * .020, z + .135), (x, -s * .055, z + .060), (x, -s * .070, z - .01)], .0215, 'steel', 10, 5); M.lathe([(0, .026), (.010, .026)], (x, s * .070, z + .165), (0, -1 * s, .3), 'blue', 14, (1, 1))
    dx = -e.L / 2 + .02; M.box((dx - .02, 0, z + .05), (.05, .16, .09), 'black', .010); cabos(M, e, 'blue', (dx - .02, 0, z + .05)); frente(M, e, 'steel'); ganchos(M, e, .24, 1.08)

def corneta(M, p, d, r=.022, h=.11, mat='chrome'): M.lathe([(0, r), (h * .55, r), (h * .82, r * 1.25), (h * .95, r * 1.72), (h, r * 1.95), (h * .985, r * 1.80), (h * .84, r * 1.12), (h * .55, r * .84)], p, d, mat, 16, ang=50); M.lathe([(h * .56, r * .86), (h * .56, .001)], p, d, 'gasket', 12)

def v12(M):
    """V12: comandos duplos dourados e doze cornetas de admissão."""
    e = V(6, .112, pi / 6 * 1.22); bloco(M, e, 'black', 'steel', 'black'); tampas(M, e, 'brass', 'comando', 'chrome'); coletor(M, e, 'chrome', .0185, out=.085); z = e.zc + .235
    M.prism([(-.085, z - .05), (.085, z - .05), (.060, z + .055), (-.060, z + .055)], 'yz', -e.L / 2 + .02, e.L / 2 - .02, 'black', .010); M.tube([(-e.L / 2 + .04, 0, z + .115), (e.L / 2 - .04, 0, z + .115)], .013, 'brass', 10, smooth=False)
    for s in (1, -1):
        M.tube([(-e.L / 2 + .04, s * .098, z + .098), (e.L / 2 - .02, s * .098, z + .098)], .008, 'red', 7, smooth=False)
        for x in e.X: M.box((x, s * .050, z + .068), (.062, .062, .040), 'steel', .006); corneta(M, (x, s * .050, z + .085), (0, s * .16, 1), .0225, .135); M.tube([(x, s * .098, z + .098), (x, s * .070, z + .080)], .006, 'brass', 5, smooth=False)
    M.box((-e.L / 2 - .005, 0, z + .02), (.05, .15, .10), 'black', .010); M.box((-e.L / 2 - .032, 0, z + .02), (.006, .10, .05), 'brass', .002); [M.tube([(-e.L / 2 + .01, s * .05, z + .05), (-e.L / 2 + .02, s * .09, z + .11), (e.X[0], s * .11, z + .115)], .007, 'hazard', 5, 3) for s in (1, -1)]
    frente(M, e, 'brass', alt=(.205, .325)); ganchos(M, e, .27, 1.12)

def roots(M, x, z, L):
    """Compressor de lóbulos com aletas."""
    M.loft([[(x + dx, a, z + b) for a, b in rrect(w, h, .060, 6)] for dx, w, h in ((-L / 2, .19, .115), (-L / 2 + .012, .215, .135), (L / 2 - .012, .215, .135), (L / 2, .19, .115))], 'chrome', ang=45)
    for i in range(int(L / .032)): M.loft([[(x - L / 2 + .030 + i * .032 + dx, a, z + b) for a, b in rrect(.231, .150, .066, 6)] for dx in (0, .010)], 'steel', ang=40, wear=.8)

def v16(M):
    """V16 com dois compressores em linha, injeção mecânica e escapes diretos. Tudo cromado."""
    e = V(8, .112); bloco(M, e, 'black', 'chrome', 'chrome'); tampas(M, e, 'chrome', 'rugosa', 'red'); z = valvula(M, e, 'steel', .015); LB = .36
    for x in (-.225, .225):
        M.box((x, 0, z + .018), (LB + .02, .20, .040), 'black', .008); roots(M, x, z + .110, LB); M.box((x, 0, z + .192), (.27, .16, .026), 'steel', .006)
        M.loft([[(x - .145, a, z + .222 + b) for a, b in rrect(.16, .040, .014)], [(x - .120, a, z + .245 + b) for a, b in rrect(.20, .085, .028)], [(x + .060, a, z + .262 + b) for a, b in rrect(.25, .110, .034)], [(x + .135, a, z + .266 + b) for a, b in rrect(.265, .115, .034)]], 'red', ang=50); M.box((x + .136, 0, z + .266), (.006, .232, .084), 'gasket', 0); [M.box((x + .141, y, z + .266), (.006, .008, .084), 'chrome', 0) for y in (-.078, 0, .078)]; [M.cyl((x + .139, y, z + .266), (x + .143, y, z + .266), .030, 'brass', seg=14, cap=(0, 1)) for y in (-.039, .039)]
        for s in (1, -1): M.tube([(x - .12, s * .112, z + .20), (x + .12, s * .112, z + .20)], .008, 'blue', 7, smooth=False); [M.tube([(x + dx, s * .112, z + .20), (x + dx, s * .150, z + .150), (x + dx, s * .150, z + .040)], .0045, 'blue', 5, 3) for dx in (-.10, -.033, .033, .10)]
    M.cyl((-.05, 0, z + .110), (.05, 0, z + .110), .040, 'steel', seg=14); xf = e.L / 2 + .050
    M.cyl((.225 + LB / 2, 0, z + .110), (xf + .02, 0, z + .110), .045, 'steel', seg=16, bev=.004)                       # transmissão do compressor com correia dentada larga
    pol = [(0, e.zc - .015, .085), (0, z + .110, .066)]; correia(M, pol, xf + .042, .062); polia(M, xf + .042, *pol[0], 'chrome', .072, no=1, raios=6); polia(M, xf + .042, *pol[1], 'chrome', .072, no=2, raios=5); M.cyl((e.L / 2 + .02, 0, pol[0][1]), (xf + .04, 0, pol[0][1]), .032, 'steel', seg=12); polia(M, xf + .042, .088, (e.zc + z) / 2 + .02, .026, 'steel', .066)
    for s in (1, -1):
        for x in e.X: a = e.P(s, x, .100, .262); b = e.P(s, x, .150, .255); M.lathe([(0, .021), (.006, .021)], a, b - a, 'steel', 10); M.tube([a, b, (x - .015, s * (abs(b[1]) + .055), b[2] + .015), (x - .060, s * (abs(b[1]) + .095), b[2] + .105), (x - .085, s * (abs(b[1]) + .105), b[2] + .150)], [.0215, .0215, .0225, .0245, .0255], 'chrome', 10, 5, cap=False); M.lathe([(0, .0215), (.0, .001)], (x - .082, s * (abs(b[1]) + .1045), b[2] + .143), (-.25, s * .1, 1), 'gasket', 10)
        M.lathe([(0, .001), (0, .028), (.008, .040), (.085, .040), (.095, .026), (.095, .001)], (e.L / 2 - .02, s * .205, e.zc + .02), (1, 0, 0), 'red' if s > 0 else 'blue', 16, ang=32)
    cabos(M, e, 'red', (-e.L / 2 - .02, 0, z + .07)); M.box((-e.L / 2 - .02, 0, z + .06), (.06, .15, .10), 'red', .012); M.box((-e.L / 2 - .052, 0, z + .06), (.006, .10, .05), 'chrome', .002); ventoinha(M, xf + .075, e.zc - .015, 1); ganchos(M, e, .36, 1.24)

def elos(M, y, z0, z1, r=.026, t=.0085):
    """Corrente vertical, elo por elo (LineString mede só no plano xy)."""
    n = int((z1 - z0) / (r * 2.45)); h = (z1 - z0) / n
    for i in range(n):
        e = np.array([1., 0, 0]) if i % 2 else np.array([0, 1., 0]); c = np.array([0, y, z0 + h * (i + .5)]); M.tube([c + e * r * .82 * math.cos(q) + np.array([0, 0, 1.]) * r * 1.62 * math.sin(q) for q in np.arange(8) * pi / 4], t, 'steel', 5, 1, closed=True)

def gancho(M):
    """Gancho e corrente da talha: origem na ponta do gancho (onde a argola se apoia); a corrente sobe."""
    P = [(0, .012, .125), (0, .012, .085), (0, .045, .055), (0, .048, .015), (0, .012, -.012), (0, -.028, .005), (0, -.034, .038)]; M.tube(P, [.014, .015, .017, .019, .019, .014, .006], 'steel', 10, 5); M.box((0, -.010, .060), (.010, .008, .060), 'chrome', .002, r=(.55, 0, 0))
    M.lathe([(0, .012), (.004, .026), (.040, .030), (.050, .020)], (0, .012, .120), (0, 0, 1), 'steel', 14, (1, 1)); M.box((0, .012, .245), (.085, .150, .160), 'hazard', .024, 2); M.box((0, .012, .245), (.090, .050, .165), 'black', .010); [M.cyl((s * .042, .012, .245), (s * .052, .012, .245), .045, 'steel', seg=18, cap=(1, 1), bev=.004) for s in (1, -1)]; elos(M, .012, .335, 4.4); M.anchor(20, (0, 0, 0))

T = {'m_0': v6, 'm_1': v8a, 'm_2': v8t, 'm_3': v10, 'm_4': v12, 'm_5': v16, 'o_gancho': gancho}
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in (sys.argv[2:] or T):
        M = Model(n)
        try: T[n](M); finish(M, OUT + n + ('.bin' if Q > .8 else 'b.bin'), ground=None, dist=.30, samples=96 if Q > .8 else 64)
        except Exception: import traceback; print('FALHA', n); traceback.print_exc(limit=-4)
