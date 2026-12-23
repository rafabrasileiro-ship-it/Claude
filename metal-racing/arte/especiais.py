"""Steam Baron, Ratrod Trike, Havoc X-1 e Jet F-14."""
from caminhoes import *

AXY = np.array([[1., 0, 0], [0, 0, 1.], [0, 1., 0]])

# ================================================================ Steam Baron
def ironwheel(M, x, y, z, r, w, ns, mat, crank=0., phase=0.):
    """Par de rodas de aço raiadas; crank = distância do pino da biela. Os dois lados ficam defasados 90°."""
    for sg in (1, -1):
        with M.node(1, x, sg * y, z, r, 0, sg, 1, 1):
            with M.at(x, sg * y, z, 0, 0, 0 if sg > 0 else pi):
                M.lathe([(-w / 2 - .03, r * .84), (-w / 2 - .03, r * 1.045), (-w / 2 + .01, r * 1.045), (-w / 2 + .015, r), (w / 2 - .01, r * .985), (w / 2, r * .96), (w / 2, r * .90), (w / 2 - .02, r * .86), (-w / 2, r * .84), (-w / 2 - .03, r * .84)], (0, 0, 0), AXY, 'steel', 36, ang=32, wear=.8, mats=['steel', 'steel', 'steel', 'steel', 'steel', mat, mat, mat, mat])
                M.lathe([(-w / 2 - .02, .001), (-w / 2 - .02, r * .20), (w / 2 + .02, r * .20), (w / 2 + .03, r * .17), (w / 2 + .072, r * .10), (w / 2 + .072, .001)], (0, 0, 0), AXY, mat, 18, ang=32, mats=[mat, mat, mat, 'brass', 'brass'])
                for i in range(ns):
                    a = 2 * pi * i / ns + .2
                    with M.at(ry=-a): M.loft([[(q, b * wd, c * th) for b, c in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))] for q, wd, th in ((r * .15, w * .62, r * .10), (r * .5, w * .5, r * .066), (r * .87, w * .55, r * .085))], mat, cap=(0, 0), ang=30, wear=.8)
                if crank:
                    # contrapeso e manivela (o pino fica no ângulo 0; do outro lado, 90° adiante)
                    a0 = (0 if sg > 0 else -pi / 2) + phase
                    with M.at(ry=-a0):
                        P = [(math.cos(a) * r * q, math.sin(a) * r * q) for q, rg in ((.85, np.linspace(pi - .72, pi + .72, 11)), (.50, np.linspace(pi + .62, pi - .62, 7))) for a in rg]; M.prism(P, 'xz', w * .10, w * .46, mat, .012)
                        M.prism(fillet([(-.12, -.10), (crank + .05, -.075), (crank + .05, .075), (-.12, .10)], .05, 3), 'xz', w * .4, w * .5 + .05, mat, .01); M.cyl((crank, w * .4, 0), (crank, w * .5 + .22, 0), .042, 'chrome', seg=12)

def baron(M):
    rb, rs = .90, .48; xb = (-2.92, -.98); xs = (1.86, 2.90); zc = 1.98; rc = .775; cr = .32
    # chassi, estribo lateral e eixos
    with M.mirror(): M.box((-.05, .52, .98), (6.9, .09, .34), 'red', .015); M.box((.62, .98, 1.40), (4.6, .46, .045), 'black', .008); M.box((.62, 1.20, 1.36), (4.6, .035, .12), 'red', .008)
    for x in (*xb, *xs): M.cyl((x, -.75, rb if x < 0 else rs), (x, .75, rb if x < 0 else rs), .07, 'iron', seg=10)
    for i, x in enumerate(xb): ironwheel(M, x, .80, rb, rb, .16, 14, 'red', cr)
    for x in xs: ironwheel(M, x, .76, rs, rs, .14, 10, 'red')
    # caldeira: cilindro maciço com cintas de latão e rebites
    M.lathe([(-1.86, .001), (-1.86, rc), (2.50, rc), (2.50, .001)], (0, 0, zc), (1, 0, 0), 'paint', 44, ang=35, wear=.2)
    for x in (-1.55, -.80, .05, .85, 1.62, 2.38): M.lathe([(-.045, rc - .01), (-.045, rc + .018), (.045, rc + .018), (.045, rc - .01)], (x, 0, zc), (1, 0, 0), 'brass', 44, ang=30, wear=.3)
    M.lathe([(0, rc), (0, .84), (.62, .84), (.66, .82), (.66, .001)], (2.48, 0, zc), (1, 0, 0), 'black', 44, ang=35, mats=['black', 'black', 'black', 'black'])                              # caixa de fumaça
    if Q > .8:
        for q in (.05, .57):
            for i in range(30): a = 2 * pi * i / 30; M.bolt((2.48 + q, math.cos(a) * .84, zc + math.sin(a) * .84), (0, math.cos(a), math.sin(a)), .02, .014, 'black')
    M.lathe([(0, .70), (.04, .70), (.06, .66), (.10, .40), (.115, .001)], (3.14, 0, zc), (1, 0, 0), 'black', 36, ang=32); M.lathe([(0, .70), (.025, .71), (.045, .69), (.045, .64)], (3.14, 0, zc), (1, 0, 0), 'brass', 36, ang=32)
    for y in (-.30, .30): M.box((3.215, y * .0 + (.36 if y > 0 else -.36), zc + y * .0), (.03, .52, .05), 'iron', .008) if y < 0 else None
    M.cyl((3.22, 0, zc), (3.32, 0, zc), .05, 'brass', seg=12); M.box((3.30, 0, zc), (.03, .30, .035), 'brass', .008, r=(.6, 0, 0)); M.box((3.265, 0, zc - .30), (.02, .34, .15), 'red', .008); M.box((3.277, 0, zc - .30), (.01, .24, .07), 'brass', .002)
    # chaminé alargada, sino, domos, apito, farol
    M.lathe([(0, .30), (.05, .24), (.12, .185), (.70, .175), (.92, .30), (1.08, .345), (1.12, .33), (1.06, .27), (.90, .20)], (2.82, 0, zc + .80), (0, 0, 1), 'black', 30, ang=40, wear=.7, mats=['black', 'black', 'black', 'black', 'black', 'brass', 'gasket', 'gasket']); M.lathe([(0, .21), (0, .001)], (2.82, 0, zc + 1.72), (0, 0, 1), 'gasket', 20); M.anchor(7, (2.82, 0, zc + 1.95), (0, 0, 1), 1)
    M.lathe([(-.06, .36), (.04, .31), (.10, .29), (.34, .29), (.46, .26), (.56, .15), (.59, .001)], (-.62, 0, zc + rc - .02), (0, 0, 1), 'brass', 30, ang=50, wear=.2); M.lathe([(-.06, .34), (.04, .28), (.10, .26), (.30, .26), (.41, .23), (.50, .13), (.53, .001)], (.98, 0, zc + rc - .02), (0, 0, 1), 'paint', 30, ang=50, wear=.2); M.lathe([(-.02, .267), (.03, .267)], (.98, 0, zc + rc + .13), (0, 0, 1), 'brass', 30)
    M.cyl((-.62, .10, zc + rc + .52), (-.62, .10, zc + rc + .78), .025, 'brass', seg=8); M.cyl((-.62, .10, zc + rc + .64), (-.62, .10, zc + rc + .78), .04, 'brass', seg=10)
    with M.mirror(): M.tube([(1.82, .17, zc + rc - .03), (1.82, .17, zc + rc + .26), (1.82, .10, zc + rc + .36), (1.82, .0, zc + rc + .38)], .022, 'iron', 7, 4)
    M.lathe([(0, .13), (.02, .135), (.07, .10), (.16, .085), (.21, .05), (.22, .001)], (1.82, 0, zc + rc + .12), (0, 0, 1), 'brass', 20, (1, 0), 50)
    M.box((3.06, 0, zc + 1.02), (.30, .34, .34), 'black', .03, 2); M.box((3.06, 0, zc + 1.21), (.34, .38, .04), 'red', .012); lamp(M, (3.22, 0, zc + 1.02), .14, (1, 0, 0), 'brass'); M.cyl((3.05, 0, zc + 1.22), (3.05, 0, zc + 1.31), .05, 'black', seg=10); M.box((3.0, 0, zc + .84), (.30, .26, .04), 'black', .006)
    with M.mirror():        # corrimão, tubulações, injetor
        M.tube([(-1.80, .80, zc + .36), (2.90, .80, zc + .36)], .017, 'brass', 7, smooth=False); [M.cyl((x, .70, zc + .33), (x, .82, zc + .36), .02, 'brass', seg=7) for x in (-1.2, -.2, .8, 1.8, 2.75)]
        M.tube([(-1.82, .50, zc + .62), (-.2, .50, zc + .62), (.9, .50, zc + .62), (1.10, .70, zc + .38), (1.15, .86, zc - .10), (1.30, .98, 1.55)], .03, 'copper', 8, 4)
        M.box((.0, 1.0, 1.52), (.50, .28, .22), 'black', .03, 2); M.cyl((-.62, 1.02, 1.55), (-.40, 1.02, 1.55), .08, 'brass', seg=14)
        # cilindro a vapor, guias, válvula
        M.lathe([(0, .10), (0, .215), (.05, .235), (.08, .20), (.62, .20), (.65, .235), (.70, .215), (.70, .10), (.74, .08), (.74, .001)], (1.02, 1.0, rb), (1, 0, 0), 'paint', 24, (1, 0), 35, mats=['brass', 'brass', 'iron', 'paint', 'iron', 'brass', 'brass', 'brass', 'brass']); M.lathe([(0, .09), (0, .13), (.60, .13), (.60, .001)], (1.07, 1.0, rb + .32), (1, 0, 0), 'black', 18, (1, 0), 35); M.box((1.38, .84, rb + .16), (.62, .24, .55), 'black', .02)
        for z in (.13, -.13): M.box((.45, 1.0, rb + z), (1.20, .07, .045), 'steel', .008)
        M.box((-.14, .92, rb), (.06, .26, .40), 'iron', .01)
    # bielas e pistões que se movem
    for sg in (1, -1):
        ph = 0. if sg > 0 else pi / 2; yr = sg * 1.00; L = 2.02
        with M.node(3, xb[1], yr, rb, cr, ph, 0, rb, 0):        # braçagem que une as duas rodas: acompanha o pino em círculo
            x0, x1 = xb[0], xb[1]
            with M.at(0, 0, 0): M.box(((x0 + x1) / 2, yr, rb), (x1 - x0, .045, .10), 'steel', .012); [M.cyl((x, yr - .035, rb), (x, yr + .035, rb), .10, 'steel', .012 if False else None, seg=16, bev=.01) for x in (x0, x1)]; [M.cyl((x, yr - .05, rb), (x, yr + .05, rb), .04, 'brass', seg=10) for x in (x0, x1)]
        yq = sg * 1.075
        with M.node(3, xb[1], yq, rb, cr, ph, 1, rb, L):        # biela motriz: do pino da manivela à cruzeta
            M.loft([[(xb[1] + a, yq + b, rb + c * h) for b, c in ((-.022, -.5), (.022, -.5), (.022, .5), (-.022, .5))] for a, h in ((0, .13), (.2, .10), (L - .15, .085), (L, .11))], 'steel', ang=30, wear=1); [M.cyl((xb[1] + a, yq - .035, rb), (xb[1] + a, yq + .04, rb), q, 'steel', seg=16, bev=.01) for a, q in ((0, .095), (L, .075))]; M.cyl((xb[1], yq - .05, rb), (xb[1], yq + .055, rb), .04, 'brass', seg=10)
        with M.node(3, xb[1], sg * 1.0, rb, cr, ph, 2, rb, L):    # cruzeta e haste do pistão
            M.box((xb[1] + L, sg * 1.0, rb), (.24, .12, .20), 'brass', .02); M.cyl((xb[1] + L, sg * 1.0, rb), (xb[1] + L + .95, sg * 1.0, rb), .032, 'chrome', seg=10)
    # cabine alta com janelas emolduradas e teto vermelho
    X0, X1, zb, zt = -3.86, -1.80, 1.12, 3.98; W = 1.12
    c = pskin([(X0, zb), (X1, zb), (X1, zt), (X0, zt)], 'xz', -W, W, .03, 2); c.add(M, 30)
    def win(side, P, both=False): glass(M, c, side, P, both, .06, 'brass', .030, .012)
    win('+y', [(-3.66, 2.62), (-2.90, 2.62), (-2.90, 3.62), (-3.66, 3.62)], True); win('+y', [(-2.76, 2.62), (-2.00, 2.62), (-2.00, 3.62), (-2.76, 3.62)], True); win('+x', [(.42, 2.95), (.96, 2.95), (.96, 3.62), (.42, 3.62)]); win('+x', [(-.96, 2.95), (-.42, 2.95), (-.42, 3.62), (-.96, 3.62)]); win('-x', [(-.90, 2.62), (-.10, 2.62), (-.10, 3.62), (-.90, 3.62)]); win('-x', [(.10, 2.62), (.90, 2.62), (.90, 3.62), (.10, 3.62)])
    c.line(M, '+y', [(-3.72, 1.30), (-1.94, 1.30), (-1.94, 2.42), (-3.72, 2.42)], .035, 'brass', .006, closed=True, both=True); c.patch(M, '+y', rrect_at(-2.83, 1.86, 1.10, .44), 'red', .006, .006, .1, r=.05, both=True); c.line(M, '+y', rrect_at(-2.83, 1.86, 1.16, .50), .025, 'brass', .008, closed=True, both=True); c.patch(M, '+y', rrect_at(-2.83, 1.86, .62, .20), 'slot', .010, .005, .1, r=.03, both=True); c.line(M, '-x', [(-.90, 1.30), (.90, 1.30), (.90, 2.42), (-.90, 2.42)], .035, 'brass', .006, closed=True)
    R = []
    for x in (X0 - .22, X0 - .20, X1 + .34, X1 + .36):
        q = .985 if x in (X0 - .22, X1 + .36) else 1; hw = 1.34 * q; P = [(hw, zt - .02)] + [(hw * math.cos(a), zt + .02 + .36 * math.sin(a) ** .8) for a in np.linspace(.05, pi - .05, 15)] + [(-hw, zt - .02)]; R.append([(x, a, b) for a, b in P])
    M.loft(R, 'red', ang=34, wear=.5); M.box(((X0 + X1) / 2, 0, zt + .42), (.80, .56, .10), 'red', .02); [M.box((X0 + .07 * 0 + x, s * 1.345, zt - .01), (X1 - X0 + .56 if False else 2.62, .03, .06), 'brass', .008) for x in ((X1 - X0) / 2 + .07,) for s in (1, -1)]
    with M.mirror():
        M.box((-2.0, 1.16, .74), (.34, .24, .035), 'checker', .006); M.box((-2.0, 1.16, .98), (.34, .24, .035), 'checker', .006); [M.box((-2.0 + d, 1.10, .92), (.03, .05, .46), 'iron', .006) for d in (-.17, .17)]; M.tube([(-1.84, 1.17, 1.4), (-1.84, 1.20, 1.5), (-1.84, 1.20, 2.5), (-1.84, 1.17, 2.6)], .018, 'brass', 7)
        M.cyl((-3.94, .78, 1.02), (-4.12, .78, 1.02), .05, 'iron', seg=10); M.lathe([(0, .001), (0, .15), (.05, .16), (.06, .001)], (-4.12, .78, 1.02), (-1, 0, 0), 'iron', 16); lamp(M, (-3.90, .92, 2.52), .07, (-1, 0, 0), 'brass', 'tail')
    M.box((-3.88, 0, 1.02), (.14, 2.2, .30), 'red', .02); M.box((-3.98, 0, 1.0), (.18, .20, .16), 'iron', .02)
    # testeira e limpa-trilhos triangular a 45°
    M.box((3.36, 0, .98), (.22, 2.16, .30), 'red', .025, 2); [M.cyl((3.47, s * .80, 1.0), (3.50, s * .80, 1.0), .035, 'brass', seg=10) for s in (1, -1)]; M.box((3.30, 0, 1.15), (.44, 1.9, .04), 'checker', .006)
    n = 8; tipx = 4.30; zt_, zb_ = .84, .13
    for s in (1, -1):
        for i in range(n):
            t = (i + .5) / n; y = s * 1.02 * t; xb_ = tipx - (tipx - 3.50) * t; xt = xb_ - (zt_ - zb_); xt = max(xt, 3.40); a = np.array([xt, y * .98, zt_]); b = np.array([xb_, y, zb_]); M.tube([a, b], .036, 'red', 6, smooth=False)
        M.tube([(tipx + .02, 0, zb_ - .01), (3.50, s * 1.06, zb_ - .01)], .042, 'iron', 7, smooth=False); M.tube([(3.50, s * 1.06, zb_), (3.40, s * 1.02, zt_)], .040, 'red', 6, smooth=False)
        q = np.array([(tipx - .06, 0, zb_ + .01), (3.47, s * 1.02, zb_ + .01), (3.39, s * 1.0, zt_), (3.52, 0, zt_)]); V = np.vstack([q, q - (.05, 0, 0)]); F = []      # chapa de fundo, com espessura
        for f in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): c = V[list(f)]; F.append(f if np.dot(np.cross(c[1] - c[0], c[2] - c[0]), c.mean(0) - V.mean(0)) > 0 else f[::-1])
        M.mesh(V, F, 'gasket', 20)
    M.box((3.45, 0, zt_ + .01), (.16, 2.10, .06), 'iron', .01)
    M.box((-.4, 0, .74), (5.4, .70, .30), 'iron', .03)

# ================================================================ Ratrod Trike
def trike(M):
    rr, rf = .74, .54; xr, xf = -1.02, 1.72; yr = .92
    wheel(M, xr, yr, rr, rr, .52, 'aco', 'liso', rr * .56, mrim='chrome', seg=30, well=.2)
    with M.node(1, xf, 0, rf, rf, 1, 1, 1, 1):
        o = M.free
        with M.at(xf, 0, rf):
            from rodas import tyre, rim
            tyre(M, rf, .30, rf * .62, 28, 'rua'); M.lathe([(-.135, rf * .575), (-.135, rf * .66), (.135, rf * .66), (.135, rf * .575), (.06, rf * .545), (-.06, rf * .545), (-.135, rf * .575)], (0, 0, 0), AXY, 'chrome', 28, ang=30); M.lathe([(-.10, .001), (-.10, .07), (.10, .07), (.10, .001)], (0, 0, 0), AXY, 'chrome', 12, ang=30)
            for i in range(24): a = 2 * pi * i / 24; s = 1 if i % 2 else -1; M.cyl((math.cos(a + .25 * s) * .065, s * .08, math.sin(a + .25 * s) * .065), (math.cos(a) * rf * .57, s * .03, math.sin(a) * rf * .57), .007, 'chrome', seg=4, cap=(0, 0))
            for s in (1, -1): M.lathe([(s * .1115 - .0035, .068), (s * .1115 - .0035, .17), (s * .1115 + .0035, .17), (s * .1115 + .0035, .068)], (0, 0, 0), AXY, 'steel', 22, ang=30)
    # quadro tubular
    with M.mirror():
        M.tube([(1.12, .05, 1.30), (.60, .22, .62), (.10, .30, .42), (-.62, .34, .46), (-1.50, .34, .66)], .045, 'black', 9, 4); M.tube([(1.10, .04, 1.36), (.45, .17, 1.22), (-.15, .26, .86), (-.55, .33, .82), (-1.50, .34, .84)], .042, 'black', 9, 4); M.tube([(-1.5, .34, .62), (-1.5, .34, .90)], .04, 'black', 8, smooth=False)
        M.box((-.02, .46, .46), (.32, .22, .04), 'checker', .006); M.tube([(-1.02, .36, rr), (-1.02, .70, rr)], .09, 'iron', 12, smooth=False); shock(M, (-1.05, .52, rr + .05), (-1.28, .36, 1.18), .038, 'chrome'); M.tube([(-.25, .32, .46), (-1.02, .56, rr - .08)], .032, 'steel', 7, smooth=False)
    M.ball((-1.02, 0, rr), .22, 'chrome', 16, 9, k=(1.1, 1, 1)); M.cyl((-1.02, -.4, rr), (-1.02, .4, rr), .10, 'iron', seg=12); M.cyl((1.06, 0, 1.20), (1.14, 0, 1.44), .075, 'black', seg=14, bev=.01)
    # garfo comprido, guidão alto e farol
    with M.mirror():
        M.cyl((xf - .02, .20, rf), (1.40, .20, 1.02), .034, 'chrome', seg=12); M.cyl((1.42, .20, .98), (1.08, .20, 1.50), .046, 'chrome', seg=14); spring(M, (1.38, .20, 1.05), (1.18, .20, 1.36), .062, .012, 7, 'chrome'); M.cyl((xf, .13, rf), (xf, .25, rf), .045, 'chrome', seg=10)
        M.tube([(1.05, .05, 1.54), (1.02, .16, 1.62), (.96, .30, 1.98), (.84, .44, 2.02), (.66, .60, 1.96)], .022, 'chrome', 9, 5); M.tube([(.72, .55, 1.98), (.60, .65, 1.93)], .034, 'black', 9, smooth=False); M.tube([(.82, .47, 2.03), (.88, .58, 2.20)], .009, 'chrome', 6, smooth=False); M.ball((.885, .60, 2.24), .06, 'chrome', 12, 7, k=(.4, 1.1, .8))
    for z, x in ((1.00, 1.41), (1.48, 1.09)): M.box((x, 0, z), (.12, .52, .06), 'chrome', .015, r=(0, -.58, 0))
    M.lathe([(-.20, .02), (-.16, .09), (-.05, .145), (0, .15)], (1.34, 0, 1.30), (1, 0, -.05), 'chrome', 20, ang=60); lamp(M, (1.345, 0, 1.30), .135, (1, 0, -.05), 'chrome'); M.loft([[(xf + math.cos(a) * (rf + q), y, rf + math.sin(a) * (rf + q)) for y, q in ((-.17, .035), (.17, .035), (.13, .075), (-.13, .075))] for a in np.linspace(.75, 2.75, qs(12, 7))], 'paint', ang=40)
    # tanque em gota, banco, piloto
    M.loft([[(x, a, z + b) for a, b in rrect(w, h, min(w, h) * .42, 5)] for x, w, h, z in ((1.02, .10, .14, 1.36), (.92, .30, .30, 1.37), (.70, .46, .36, 1.36), (.45, .44, .30, 1.32), (.26, .26, .16, 1.24), (.20, .10, .08, 1.20))], 'paint', ang=60, wear=.2); M.cyl((.74, 0, 1.52), (.74, 0, 1.57), .06, 'chrome', seg=14)
    for s in (1, -1): M.loft([[(x, s * (y + d), z + h * q) for d, q in ((0, -.5), (.012, -.4), (.012, .4), (0, .5))] for x, y, z, h in ((.86, .175, 1.37, .05), (.70, .232, 1.36, .10), (.45, .222, 1.32, .06))], 'slot', ang=60)
    M.loft([[(x, a, z + b) for a, b in rrect(w, .11, .045, 4)] for x, w, z in ((.24, .24, 1.12), (.05, .40, 1.04), (-.22, .46, 1.03), (-.34, .44, 1.10), (-.42, .38, 1.26))], 'leather', ang=60)
    rider(M, -.10, 0, 1.12)
    # V8 cromado com compressor e escapes laterais
    with M.at(-.98, 0, .0):
        M.box((0, 0, 1.12), (.66, .40, .36), 'iron', .03); M.box((0, 0, .90), (.56, .32, .12), 'chrome', .03, 2)
        with M.mirror():
            with M.at(0, .20, 1.30, -.70, 0, 0): M.box((0, 0, .06), (.64, .20, .22), 'steel', .02); M.box((0, 0, .20), (.60, .17, .09), 'chrome', .03, 2)
            for i in range(4): x = -.24 + i * .16; M.tube([(x, .38, 1.26), (x - .06, .52, 1.24), (x - .20, .56, 1.12), (-.62, .54 + .0, 1.02 + i * .03), (-1.05, .52, .98 + i * .025), (-1.40 - i * .02, .50, 1.02 + i * .055)], .036, 'chrome', 9, 4)
        for s in (1, -1): M.anchor(5, (-1.46 - .98, s * .50, 1.12), (-1, 0, .1), .9)
    blower(M, -.98, 1.36); M.cyl((-.62, 0, 1.10), (-.57, 0, 1.10), .12, 'chrome', seg=18); M.box((-.595, 0, 1.33), (.03, .10, .42), 'gasket', .006)
    # paralamas traseiros com espinhos
    with M.mirror():
        P = []
        for a in np.linspace(.30, 2.75, qs(16, 9)): c, s = math.cos(a), math.sin(a); P.append([(xr + c * (rr + q), y, rr + s * (rr + q)) for y, q in ((.63, .05), (1.21, .05), (1.23, .02), (1.24, .055), (1.16, .10), (.68, .10), (.62, .075))])
        M.loft(P, 'paint', ang=45, wear=.7); [M.lathe([(0, .055), (.02, .05), (.20, .004)], (xr + math.cos(a) * (rr + .095), .92, rr + math.sin(a) * (rr + .095)), (math.cos(a), 0, math.sin(a)), 'steel', 9, ang=50) for a in np.linspace(.55, 2.55, 7)]; M.tube([(-1.5, .34, .86), (-1.55, .66, 1.02)], .025, 'black', 7, smooth=False); lamp(M, (-1.74, .92, 1.10), .07, (-1, 0, .1), 'chrome', 'tail')
    # suporte alto da arma e barra traseira
    with M.mirror(): M.tube([(-1.46, .34, .84), (-1.52, .36, 1.55), (-1.40, .36, 1.92), (-.70, .34, 1.94), (-.60, .32, 1.80), (-.56, .34, .84)], .034, 'black', 8, 3)
    M.box((-1.04, 0, 1.955), (.86, .78, .03), 'checker', .006); M.box((-1.62, 0, .74), (.16, .82, .12), 'iron', .02); plate_ = M.box((-1.71, 0, .74), (.012, .30, .10), 'white', .0)
    chain(M, [(-1.55, .30, .92), (-1.72, .16, .84), (-1.75, 0, .80), (-1.72, -.16, .84), (-1.55, -.30, .92)])

def chain(M, pts, r=.022, t=.008, mat='steel'):
    P = crom(pts, 8); 
    if Q < .8: M.tube(P, .012, mat, 5, smooth=False); return
    L = LineString(P); n = int(L.length / (r * 2.6)); 
    for i in range(n):
        a, b = np.array(L.interpolate((i + .1) / n, True).coords[0]), np.array(L.interpolate((i + .9) / n, True).coords[0]); B = frame_to(b - a); c = (a + b) / 2; k = 1 if i % 2 else 0
        e = B[:, k]; d = B[:, 2]; M.tube([c + e * r * math.cos(q) + d * r * 1.5 * math.sin(q) for q in np.arange(6) * pi / 3], t, mat, 4, 1, closed=True)

def rider(M, x, y, z):
    """Piloto de moto: jaqueta de couro, luvas, botas, capacete na cor do jogador."""
    with M.at(x, y, z):
        M.loft([[(a * .8, b, .02) for a, b in rrect(.30, .34, .10)], [(-.02 + a * .8, b, .24) for a, b in rrect(.30, .38, .11)], [(.04 + a * .8, b, .46) for a, b in rrect(.32, .46, .12)], [(.07 + a * .7, b, .58) for a, b in rrect(.24, .28, .09)]], 'black', ang=60); M.box((-.135, 0, .34), (.02, .24, .20), 'slot', .006, r=(0, .16, 0))
        with M.mirror():
            M.tube([(.05, .22, .52), (.26, .42, .52), (.48, .52, .74), (.70, .58, .82)], [.07, .058, .048, .04], 'black', 9); M.ball((.74, .585, .82), .055, 'leather', 9, 6)
            M.tube([(.0, .13, .06), (.30, .24, .04), (.42, .32, -.10)], [.10, .085, .07], 'cloth', 9); M.tube([(.42, .32, -.10), (.28, .40, -.36), (.18, .44, -.58)], [.072, .06, .055], 'cloth', 9); M.box((.22, .45, -.64), (.28, .10, .09), 'leather', .03, 2)
        M.cyl((.08, 0, .56), (.10, 0, .66), .06, 'skin', seg=10); M.ball((.12, 0, .78), .16, 'slot', 20, 12, k=(1.08, .94, 1.0)); M.loft([[(.20 + a * .3, b, .735) for a, b in rrect(.30, .25, .08)], [(.225 + a * .3, b, .77) for a, b in rrect(.32, .29, .09)], [(.21 + a * .3, b, .84) for a, b in rrect(.30, .26, .08)]], 'glass', ang=70)

# ================================================================ Havoc X-1 (aerodeslizador)
def havoc(M):
    up = .34; X0, X1 = -2.30, 2.36
    k = body(X0, X1, [(X0, .98), (-1.5, 1.06), (-.4, 1.08), (.8, 1.00), (1.7, .86), (X1, .70)], [(X0, .84), (-1.0, .92), (.6, .86), (1.6, .76), (X1, .64)], [(X0, .74), (-1.2, .84), (.2, .72), (1.4, .66), (X1, .40)], [(X0, .66), (X1, .56)], [(X0, .96), (-1.2, 1.06), (.2, .92), (1.4, .86), (X1, .52)], [(X0, .48), (-1.6, .38), (1.6, .38), (X1, .48)], .72, rn=(.25, .80), p=(6, 2.6), rs=.10, crown=.72, hw=.80, rc=.12, n=48)
    k.V[:, 2] += up; k.bvh()
    for s in (1, -1): k.cut_prism([(.70, up + .84), (.14, up + .90), (.02, up + .58), (.60, up + .56)], 'xz', s * .70, s * 1.3)
    k.add(M, 40)
    # bolha do piloto (vidro escuro, opaco) com arco
    P = []
    for x, w, h in ((1.32, .03, .01), (1.18, .20, .12), (.90, .33, .25), (.50, .40, .36), (.06, .41, .40), (-.40, .36, .36), (-.80, .27, .25), (-1.10, .15, .12), (-1.22, .03, .01)):
        z0 = up + 1.00; P.append([(x, w * math.cos(a), z0 - .06 + (h + .06) * math.sin(a) ** .85) for a in np.linspace(0, pi, 13)] + [(x, -w * .5, z0 - .10), (x, w * .5, z0 - .10)])
    M.loft(P, 'glass', ang=70, wear=0)
    for x, w, h in ((.30, .418, .395), (-.62, .322, .315)): M.tube([(x, w * math.cos(a), up + .95 + (h + .055) * math.sin(a) ** .85) for a in np.linspace(.02, pi - .02, 11)], .022, 'black', 7, 2)
    # quatro turbinas de sustentação
    for x, y, r in ((1.18, .74, .36), (-1.30, .92, .42)):
        with M.mirror():
            M.lathe([(-.20, r * .80), (-.16, r * .98), (.0, r * 1.06), (.14, r * 1.02), (.20, r * .92), (.17, r * .84), (.0, r * .80), (-.20, r * .80)], (x, y, up + .50), (0, 0, 1), 'paint', 30, ang=40, wear=.7, mats=['iron', 'paint', 'paint', 'black', 'black', 'gasket', 'gasket']); M.lathe([(-.19, r * .80), (-.235, r * .87), (-.228, r * .94), (-.15, r * .975)], (x, y, up + .50), (0, 0, 1), 'jetglow', 30, ang=60, wear=0); M.lathe([(-.17, .001), (-.17, r * .82)], (x, y, up + .50), (0, 0, 1), 'jetglow', 24)
            M.lathe([(.05, r * .82), (.05, .001)], (x, y, up + .50), (0, 0, 1), 'gasket', 20); [M.cyl((x + math.cos(a) * r * .95, y + math.sin(a) * r * .95, up + .66), (x, y, up + .66), .018, 'iron', seg=6) for a in (pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4)]; M.lathe([(.0, r * .24), (.10, r * .18), (.13, .001)], (x, y, up + .62), (0, 0, 1), 'chrome', 14)
        for s in (1, -1):
            with M.node(2, x, s * y, up + .60, r, 3):
                for i in range(7):
                    a = 2 * pi * i / 7
                    with M.at(x, s * y, up + .60, 0, 0, a): M.box((r * .50, 0, 0), (r * .62, r * .26, .014), 'gun', 0, r=(.55, 0, 0))
        with M.mirror(): M.box((x, y * .62, up + .54), (.26, .44, .14), 'iron', .03, 2)
    # tomadas laterais, propulsores e aletas
    with M.mirror():
        M.box((.32, .74, up + .72), (.40, .04, .22), 'grille', 0)
        M.lathe([(-.62, .16), (-.45, .24), (-.10, .27), (.10, .24), (.20, .21), (.21, .19), (.10, .18), (-.05, .17)], (-2.28, .36, up + .76), (-1, 0, 0), 'steel', 28, ang=40, mats=['paint', 'paint', 'iron', 'gun', 'gun', 'gasket', 'gasket']); M.lathe([(-.02, .175), (-.02, .001)], (-2.28, .36, up + .76), (-1, 0, 0), 'jetglow', 24)
        M.prism([(-1.20, up + .98), (-1.95, up + 1.66), (-2.44, up + 1.70), (-2.24, up + .92)], 'xz', .60, .645, 'paint', .012, r=.03); M.prism([(-1.88, up + 1.59), (-1.95, up + 1.665), (-2.45, up + 1.705), (-2.42, up + 1.60)], 'xz', .592, .653, 'slot', .006); M.tube([(-2.262, .622, up + 1.0), (-2.445, .622, up + 1.58)], .014, 'nMag', 6, smooth=False)
        k.patch(M, '+y', [(-2.10, up + .50), (1.9, up + .44), (1.95, up + .53), (.8, up + .50), (-.1, up + .48), (-.8, up + .60), (-2.10, up + .66)], 'black', .004, .003, .09); k.line(M, '+y', [(.66, up + .90), (.14, up + .94), (-.02, up + .56), (.62, up + .53)], .035, 'black', .006, closed=True)
        k.line(M, '+z', [(1.30, .42), (.60, .62), (-.40, .60)], .012, 'gasket', .003); k.line(M, '+z', [(-1.0, .02), (-1.0, .40), (-1.95, .44), (-1.95, .02)], .012, 'gasket', .003)
        for a, b in (((1.62, .40), (2.18, .30)),): k.patch(M, '+z', [(1.55, .34), (1.98, .30), (2.10, .38), (1.60, .52)], 'gasket', .004, .006, .06, r=.03); k.patch(M, '+z', [(1.62, .37), (1.95, .33), (2.03, .38), (1.65, .47)], 'nCyan', .010, .008, .05, r=.02)
        k.line(M, '+y', [(2.0, up + .60), (1.4, up + .62), (.80, up + .54), (-.10, up + .52), (-.80, up + .66)], .035, 'nMag', .008, both=False)
        k.patch(M, '+z', [(-.55, .56), (-1.55, .60), (-1.62, .74), (-.62, .70)], 'black', .004, .004, .08, r=.03)
    for i in range(6): h = k.hit('+z', -1.34 - i * .11, 0); M.box(h[0] + [0, 0, .012], (.07, .60, .016), 'black', 0, r=(0, .35, 0))
    k.patch(M, '-x', rrect_at(0, up + .72, .34, .22), 'grille', .008, .006, .06, r=.03); [k.patch(M, '-x', rrect_at(s * .70, up + .78, .22, .05), 'tail', .012, .006, .05, r=.015) for s in (1, -1)]
    k.patch(M, '+z', [(1.36, -.13), (2.10, -.10), (2.10, .10), (1.36, .13)], 'slot', .005, .005, .08); k.patch(M, '+x', rrect_at(0, up + .56, .60, .07), 'gasket', .006, .006, .05, r=.03)
    for s in (1, -1): M.anchor(5, (-2.52, s * .36, up + .76), (-1, 0, 0), 1.1)

# ================================================================ Jet F-14
def f14(M):
    """Caça de ferro-velho adaptado para correr no chão: fuselagem enferrujada, asas e estabilizadores serrados (raízes fechadas com chapa rebitada), chassi de caminhão e pneus de terra."""
    rg = np.random.default_rng(14); nn = qs(24, 16)
    def ring(x, w, zb, zt, e=2.5, n=nn):
        zc = (zb + zt) / 2; h = (zt - zb) / 2; P = []
        for i in range(n): a = 2 * pi * i / n; c, s = math.cos(a), math.sin(a); P.append((x, w * abs(c) ** (2 / e) * (1 if c >= 0 else -1), zc + h * abs(s) ** (2 / e) * (1 if s >= 0 else -1)))
        return P
    def solda(P, r=.011): M.tube([np.array(p) + rg.uniform(-.004, .004, 3) for p in P], r, 'steel', 5, smooth=False, wear=0)      # cordão de solda irregular
    # radome remendado com ponteira de aço e fuselagem
    M.loft([ring(*r) for r in ((3.80, .020, 1.488, 1.536), (3.72, .058, 1.452, 1.573), (3.50, .125, 1.39, 1.65), (3.20, .195, 1.32, 1.73))], 'rust', ang=60, wear=.4)
    M.lathe([(0, .030), (.02, .036), (.10, .030), (.34, .002)], (3.76, 0, 1.512), (1, 0, 0), 'steel', 10, (1, 0)); M.lathe([(-.03, .200), (-.03, .212), (.03, .204), (.03, .190)], (3.20, 0, 1.525), (1, 0, 0), 'iron', nn, ang=30)
    F = [(3.20, .195, 1.32, 1.73), (2.86, .262, 1.25, 1.805), (2.50, .315, 1.19, 1.86), (2.0, .365, 1.13, 1.92), (1.40, .40, 1.09, 1.97), (.70, .42, 1.08, 1.99), (.0, .42, 1.10, 1.97), (-.70, .40, 1.16, 1.93), (-1.5, .37, 1.27, 1.86), (-2.3, .33, 1.38, 1.80), (-3.0, .27, 1.47, 1.72), (-3.42, .20, 1.53, 1.66)]
    f = grid_skin([ring(*r) for r in F], 'worn')
    with M.textura(1.02, True): f.add(M, 40, .5)
    fz = lambda x: float(np.interp(-x, [-c[0] for c in F], [c[3] for c in F]))
    # boca de tubarão, olho, faixa do jogador e chapas trocadas
    f.patch(M, '+y', [(3.17, 1.40), (2.95, 1.33), (2.62, 1.265), (2.28, 1.245), (1.98, 1.29), (1.80, 1.39), (1.74, 1.50), (1.98, 1.455), (2.30, 1.43), (2.65, 1.45), (2.95, 1.49), (3.17, 1.535)], 'red', .004, .003, .06, both=True)
    f.patch(M, '+y', [(3.16, 1.435), (2.95, 1.375), (2.62, 1.315), (2.28, 1.295), (2.02, 1.335), (1.90, 1.40), (2.0, 1.405), (2.30, 1.38), (2.65, 1.40), (2.95, 1.44), (3.16, 1.50)], 'black', .007, 0, .06, both=True)
    up = lambda x: float(np.interp(x, [1.74, 1.98, 2.30, 2.65, 2.95, 3.17], [1.50, 1.455, 1.43, 1.45, 1.49, 1.535])); lo = lambda x: float(np.interp(x, [1.80, 1.98, 2.28, 2.62, 2.95, 3.17], [1.39, 1.29, 1.245, 1.265, 1.33, 1.40]))
    for i in range(8):
        x = 2.0 + i * .145
        f.patch(M, '+y', [(x, up(x) - .004), (x + .064, up(x + .064) - .075), (x + .128, up(x + .128) - .004)], 'white', .010, 0, .05, both=True)
        if i < 7: f.patch(M, '+y', [(x + .066, lo(x + .066) + .006), (x + .130, lo(x + .13) + .065), (x + .194, lo(x + .194) + .006)], 'white', .010, 0, .05, both=True)
    f.patch(M, '+y', [(2.62, 1.63), (2.46, 1.60), (2.26, 1.62), (2.22, 1.685), (2.42, 1.70)], 'white', .006, .002, .05, both=True); f.patch(M, '+y', [(2.44 + math.cos(a) * .042, 1.65 + math.sin(a) * .042) for a in np.arange(10) * pi / 5], 'black', .011, .002, .05, both=True)
    for sd, L in (('+y', [((1.28, 1.70), (.72, 1.72), 'rust'), ((1.62, 1.18), (1.02, 1.34), 'zinc')]), ('-y', [((1.60, 1.66), (1.08, 1.71), 'zinc'), ((1.24, 1.16), (.86, 1.40), 'rust'), ((2.12, 1.70), (1.80, 1.80), 'brownC')])):
        for (x0, z0), (x1, z1), m in L: f.patch(M, sd, [(x0, z0), (x1, z0 + .01), (x1 + .02, z1 + (.12 if z1 - z0 < .06 else 0)), (x0 - .02, z1 + (.13 if z1 - z0 < .06 else 0))], m, .008, .004, .07)
    for x in (2.80, 1.70, .98): f.line(M, '+y', [(x, 1.16 if x < 2 else 1.27), (x, 1.88 if x < 2 else 1.78)], .012, both=True)
    f.line(M, '+y', [(3.1, 1.60), (1.0, 1.60)], .010, both=True); f.patch(M, '+z', [(2.96, -.16), (3.12, -.13), (3.12, .13), (2.96, .16)], 'slot', .004, .002, .06)
    # canopy em bolha com arcos enferrujados
    C = [(2.36, .05, .02), (2.22, .17, .14), (2.02, .26, .275), (1.74, .315, .40), (1.42, .335, .47), (1.06, .335, .485), (.70, .31, .435), (.36, .26, .32), (.08, .18, .17), (-.14, .06, .03)]
    M.loft([[(x, w * math.cos(a), fz(x) - .10 + (h + .06) * math.sin(a) ** .82) for a in np.linspace(0, pi, qs(15, 9))] + [(x, -w * .5, fz(x) - .14), (x, w * .5, fz(x) - .14)] for x, w, h in C], 'glass', ang=75, wear=0)
    for x, w, h in ((1.98, .272, .29), (1.20, .342, .485), (.42, .275, .345)): M.tube([(x, w * math.cos(a), fz(x) - .095 + (h + .06) * math.sin(a) ** .82) for a in np.linspace(.0, pi, 11)], .022, 'rust', 7, 2)
    with M.mirror(): M.tube([(2.34, .05, fz(2.3) - .02), (2.02, .275, fz(2) - .035), (1.42, .35, fz(1.42) - .045), (.70, .325, fz(.7) - .045), (.08, .19, fz(.1) - .02), (-.14, .05, fz(-.1))], .022, 'rust', 7, 3)
    # convés das turbinas: a raiz das asas, serrada rente às naceles
    top = [(1.62, .28), (1.30, .56), (.66, 1.06), (-1.96, 1.06), (-2.55, 1.00), (-3.02, .84), (-3.16, .30)]; d = pskin(top + [(x, -y) for x, y in top[::-1]], 'xy', 1.655, 1.768, .022, 1, mat='worn')
    with M.textura(1.02, True): d.add(M, 30)
    d.patch(M, '+z', [(-.62, .50), (-.62, 1.02), (-.26, 1.02), (-.26, .50)], 'slot', .004, .002, .08); d.patch(M, '+z', [(-.62, -1.02), (-.62, -.50), (-.26, -.50), (-.26, -1.02)], 'slot', .004, .002, .08)      # cor do jogador, visível de cima
    for q, m in (([(.42, .52), (.05, .52), (.02, .96), (.50, .98)], 'rust'), ([(-1.30, .56), (-1.88, .54), (-1.90, .92), (-1.34, .98)], 'zinc'), ([(.98, -.50), (.52, -.50), (.44, -.98), (.60, -.98)], 'brownC'), ([(-.82, -.48), (-1.40, -.50), (-1.44, -.99), (-.84, -.96)], 'rust')):
        d.patch(M, '+z', q, m, .008, .004, .10); [M.bolt((x, y, 1.774), (0, 0, 1), .014, .010) for x, y in q]
    for x in (.30, -.98, -2.0): d.line(M, '+z', [(x, .44), (x, 1.02)], .010); d.line(M, '+z', [(x, -1.02), (x, -.44)], .010)
    # naceles: entrada de ar funda com compressor, portinhola faltando e tubulação à mostra
    def box_ring(x, y0, y1, zb, zt, r, sh=0., s=1): return [(x + (z - zb) / (zt - zb) * sh, s * y, z) for y, z in [(a + (y0 + y1) / 2, b + (zb + zt) / 2) for a, b in rrect(y1 - y0, zt - zb, r, 4)]]
    def round_ring(x, y, z, r, s=1):
        b = np.array(rrect(1, 1, .45, 4)); a = np.arctan2(b[:, 1], b[:, 0]); return [(x, s * (y + math.cos(q) * r), z + math.sin(q) * r) for q in a]
    for s, sd in ((1, '+y'), (-1, '-y')):
        k = grid_skin([box_ring(.86, .50, 1.03, 1.04, 1.70, .05, .34, s), box_ring(.40, .49, 1.05, 1.02, 1.72, .07, .22, s), box_ring(-.4, .46, 1.06, 1.0, 1.72, .12, .05, s), box_ring(-1.3, .40, 1.05, 1.0, 1.70, .20, 0, s), round_ring(-2.1, .70, 1.34, .345, s), round_ring(-2.72, .70, 1.36, .325, s)], 'worn')
        t = grid_skin([box_ring(1.40, .545, .985, 1.085, 1.655, .04, 0, s), box_ring(.24, .545, .985, 1.085, 1.655, .04, 0, s)]); k.cut(t.V, t.F, 'gasket'); k.cut_box((-1.72, s * 1.02, 1.36), (.46, .30, .24), 'gasket')
        with M.textura(1.02, True): k.add(M, 40)
        M.tube([(x + .004, y, z) for x, y, z in box_ring(.86, .50, 1.03, 1.04, 1.70, .05, .34, s)], .020, 'rust', 6, smooth=False, closed=True)
        with M.at(.27, s * .765, 1.37):
            M.lathe([(0, .215), (.012, .21), (.012, .07), (.10, .05), (.15, .001)], (0, 0, 0), (1, 0, 0), 'gun', 20, ang=35)
            for i in range(11 if Q > .8 else 7): a = 2 * pi * i / (11 if Q > .8 else 7); M.box((.035, math.cos(a) * .135, math.sin(a) * .135), (.045, .15, .012), 'steel', 0, r=(a, .5, 0))
        for i, m in enumerate(('copper', 'steel', 'rust')): M.tube([(-1.98, s * .955, 1.28 + i * .07), (-1.75, s * (.965 + .012 * i), 1.29 + i * .07), (-1.46, s * .955, 1.27 + i * .075)], .022, m, 7)
        P = [((.10, 1.10), (-.42, 1.36), 'rust'), ((-.96, 1.12), (-1.30, 1.40), 'zinc')] if s > 0 else [((.34, 1.12), (.02, 1.42), 'brownC'), ((-.58, 1.10), (-1.18, 1.30), 'rust')]
        for (x0, z0), (x1, z1), m in P: k.patch(M, sd, [(x0, z0), (x1, z0 + .01), (x1 + .02, z1), (x0 - .01, z1 - .01)], m, .008, .004, .08); [M.bolt((x, s * 1.066, z), (0, s, 0), .014, .010) for x in (x0 - .03, x1 + .04) for z in (z0 + .03, z1 - .03)]
        k.line(M, sd, [(.55, 1.12), (.55, 1.66)], .010); k.patch(M, '-z' if False else '+x', rrect_at(0, 0, .01, .01), 'worn') if False else None
        # raiz da asa serrada: chapa de fechamento, longarinas cortadas e tubos hidráulicos tampados
        M.box((-.62, s * 1.075, 1.625), (2.36, .030, .250), 'iron', .006); solda([(.56, s * 1.092, 1.752), (-.10, s * 1.092, 1.755), (-.90, s * 1.092, 1.752), (-1.80, s * 1.092, 1.754)]); solda([(.56, s * 1.092, 1.497), (-.62, s * 1.092, 1.494), (-1.80, s * 1.092, 1.498)])
        rivets(M, [(x, s * 1.090, z) for x in np.linspace(.50, -1.74, 15) for z in (1.535, 1.715)], (0, s, 0), .015, .012)
        for x, L in ((-.70, .17), (-1.22, .12)):
            y = s * (1.09 + L / 2)
            for q in (-.065, .065): M.box((x, y, 1.625 + q), (.13, L, .020), 'rust', .003); M.box((x, s * (1.092 + L), 1.625 + q), (.126, .004, .018), 'steel', 0)
            M.box((x, y, 1.625), (.022, L, .13), 'rust', .002); M.box((x, s * (1.092 + L), 1.625), (.020, .004, .124), 'steel', 0)
        for x, z in ((-.94, 1.66), (-.99, 1.60), (-1.45, 1.63)): M.cyl((x, s * 1.08, z), (x, s * 1.16, z), .018, 'copper', seg=7); M.cyl((x, s * 1.155, z), (x, s * 1.185, z), .026, 'brass', seg=6)
        # suporte das metralhadoras, soldado na longarina da frente
        M.box((.08, s * 1.25, 1.575), (.56, .34, .060), 'iron', .010); [M.tube([(.08 + dx, s * 1.08, 1.30), (.08 + dx, s * 1.36, 1.55)], .020, 'rust', 6, smooth=False) for dx in (-.20, .20)]; rivets(M, [(.08 + a, s * (1.25 + b), 1.606) for a in (-.22, .22) for b in (-.11, .11)], (0, 0, 1), .018, .012)
        # estabilizador removido: sobrou o eixo de pivô tampado
        M.cyl((-2.55, s * .99, 1.42), (-2.55, s * 1.075, 1.42), .135, 'iron', seg=16, bev=.012); M.cyl((-2.55, s * 1.07, 1.42), (-2.55, s * 1.13, 1.42), .060, 'steel', seg=12, bev=.01); rivets(M, [(-2.55 + math.cos(a) * .102, s * 1.075, 1.42 + math.sin(a) * .102) for a in np.arange(6) * pi / 3], (0, s, 0), .014, .010)
        # bocais queimados com pétalas e brilho do pós-combustor
        M.lathe([(0, .325), (.05, .338), (.14, .335), (.52, .262), (.53, .245), (.30, .25), (.02, .22)], (-2.70, s * .70, 1.36), (-1, 0, 0), 'gun', 28, ang=30, wear=.7, mats=['rust', 'copper', 'gun', 'gun', 'gasket', 'gasket']); M.lathe([(.05, .225), (.05, .001)], (-2.70, s * .70, 1.36), (-1, 0, 0), 'jetglow', 22)
        for i in range(14 if Q > .8 else 0): a = 2 * pi * i / 14; M.box((-3.05, s * .70 + math.cos(a) * .303, 1.36 + math.sin(a) * .303), (.36, .012, .012), 'rust', 0, r=(a, 0, 0))
        M.anchor(5, (-3.24, s * .70, 1.36), (-1, 0, 0), 1.5)
        # derivas: a da direita inteira, a da esquerda quebrada e remendada
        with M.at(-2.40, s * .74, 1.74, -.09 * s, 0, 0):
            H = 1.24 if s > 0 else .92; G = []
            for q in np.linspace(0, 1, 4):
                z = H * q; u = z / 1.24; xl = .70 - 1.02 * u; xt = -.86 - .20 * u; t = .075 - .035 * u; c = xl - xt; jg = (0, .03, .09, -.05, -.05, .09, .03) if s < 0 and q == 1 else (0,) * 7
                G.append([(xl, 0, z + jg[0]), (xl - c * .12, t * .5, z + jg[1]), (xl - c * .5, t * .5, z + jg[2]), (xt, .004, z + jg[3]), (xt, -.004, z + jg[4]), (xl - c * .5, -t * .5, z + jg[5]), (xl - c * .12, -t * .5, z + jg[6])])
            M.loft(G, 'worn', ang=30, wear=.9)
            if s > 0:
                M.loft([[(x + (.010 if i == 0 else -.008 if i in (3, 4) else 0), y + (.006 if y > 0 else -.006 if y < 0 else 0), z + (.006 if j else 0)) for i, (x, y, z) in enumerate(g)] for j, g in enumerate((G[2], G[3]))], 'red', ang=30, wear=1)
                for y in (-1, 1): M.box((-.30, y * .036, .34), (.46, .010, .30), 'rust', .003, r=(-y * .02, .12, 0)); rivets(M, [(-.30 + a, y * .041, .34 + b) for a in (-.19, .19) for b in (-.11, .11)], (0, y, 0), .014, .010)
            else:
                for x, h in ((-.05, .16), (-.38, .24), (-.62, .12)): M.box((x, 0, H + h * .3), (.035, .012, h), 'rust', 0, r=(0, -.25, 0))          # nervuras à mostra
                for y in (-1, 1): M.box((-.12, y * .037, .52), (.50, .012, .34), 'zinc', .003, r=(-y * .02, .30, 0)); rivets(M, [(-.12 + a, y * .043, .52 + b) for a in (-.2, 0, .2) for b in (-.12, .12)], (0, y, 0), .014, .010)
            M.box((-.905, 0, .46), (.012, .085, .74), 'gasket', 0, r=(0, -.16, 0)); [M.box((-.52, y * .034, .14 if s > 0 else .20), (.50, .012, .13), 'slot', 0) for y in (-1, 1)]
    # dorso: espinha com chapas, freio aerodinâmico e paraquedas de frenagem entre as derivas
    M.box((-1.0, 0, 1.918), (2.3, .22, .060), 'rust', .020, 2); rivets(M, [(x, y, 1.948) for x in np.linspace(-2.0, 0, 9) for y in (-.085, .085)], (0, 0, 1), .012, .009); M.prism([(-.30, 1.94), (-.44, 2.12), (-.56, 2.12), (-.58, 1.94)], 'xz', -.008, .008, 'iron', 0)
    M.box((-2.62, 0, 1.80), (.80, .40, .05), 'iron', .01); tank(M, (-2.66, 0, 1.955), .62, .135, 'red', 2, 16); M.cyl((-2.98, 0, 1.955), (-3.03, 0, 1.955), .10, 'canvas', .07, seg=12); M.tube([(-3.02, 0, 1.95), (-3.18, 0, 1.86), (-3.30, 0, 1.70)], .014, 'steel', 5)
    # chassi de caminhão sob a barriga
    zr = .90; xr, rr, wr, yr = -1.70, .56, .42, 1.25; xf, rf, wf, yf = 1.74, .44, .30, .84
    with M.mirror():
        M.box((-.58, .50, zr), (4.10, .10, .15), 'rust', .012)
        for x in (-2.42, -1.25, -.20, 1.05): M.box((x, .50, 1.02), (.16, .12, .12), 'iron', .010); rivets(M, [(x + a, .553, zr + b) for a in (-.05, .05) for b in (-.04, .04)], (0, 1, 0), .014, .012)
        M.tube([(xr, .78, rr - .06), (-.62, .54, zr - .06)], .034, 'hazard', 8, smooth=False); shock(M, (xr + .10, .84, rr + .06), (xr + .30, .60, 1.05), .044, 'red')
        M.tube([(-1.28, .56, .98), (-1.10, 1.02, 1.02), (-.98, 1.02, 1.05)], .028, 'rust', 7)
        # suspensão dianteira de braços soldados
        for x, z in ((xf - .30, .86), (xf + .28, .86)): M.tube([(x, .30, z), (xf, yf - .15, rf - .09)], .027, 'rust', 7, smooth=False)
        for x, z in ((xf - .22, 1.13), (xf + .20, 1.13)): M.tube([(x, .34, z), (xf, yf - .15, rf + .15)], .022, 'steel', 7, smooth=False)
        shock(M, (xf + .02, yf - .22, rf), (xf - .06, .40, 1.34), .042, 'red'); M.cyl((xf, yf - .20, rf), (xf, yf - .08, rf), .10, 'iron', seg=12); M.box((xf - .06, .40, 1.34), (.14, .08, .12), 'iron', .01); M.cyl((xf + .26, 0, rf + .05), (xf + .20, yf - .16, rf + .02), .018, 'steel', seg=6)
        M.tube([(2.00, .24, .88), (2.40, .30, .68)], .034, 'rust', 7, smooth=False); lamp(M, (2.50, .33, .86), .105, (1, 0, .03), 'iron'); M.lathe([(-.13, .03), (-.08, .09), (0, .11)], (2.49, .33, .86), (1, 0, .03), 'iron', 14); M.tube([(2.44, .33, .68), (2.44, .33, .80)], .020, 'iron', 6, smooth=False)
        flap(M, xr - .66, yr, .86, .40, .44); M.tube([(xr - .10, .55, .96), (xr - .64, .60, .90), (xr - .66, yr - .1, .88)], .022, 'iron', 6)
    for x in (-2.52, -1.02, 1.40): M.box((x, 0, zr), (.10, 1.0, .12), 'rust', .010)
    M.box((.46, 0, .925), (1.04, 1.12, .034), 'iron', .008); [M.bolt((x, y, .906), (0, 0, -1), .020, .014) for x in (.0, .46, .92) for y in (-.50, .50)]      # berço do lança-mísseis, por baixo das longarinas
    M.box((xf, 0, .90), (.92, .62, .12), 'iron', .015); M.box((xf + .05, 0, 1.03), (.70, .44, .20), 'rust', .02); axle(M, xr, rr, yr - .22, .19, .085)
    M.tube([(2.16, -.86, .62), (2.42, -.58, .64), (2.42, .58, .64), (2.16, .86, .62)], .055, 'hazard', 10); [M.cyl((2.45, y, .64), (2.58, y, .64), .030, 'steel', .004, seg=6) for y in (-.46, -.23, 0, .23, .46)]
    M.tube([(2.44, -.12, .60), (2.50, -.05, .50), (2.50, .06, .49), (2.44, .13, .60)], .016, 'steel', 6)
    wheel(M, xr, yr, rr, rr, wr, 'beadlock', 'cravo', rr * .58, mrim='rust', seg=26, well=0); wheel(M, xf, yf, rf, rf, wf, 'aco', 'cravo', rf * .60, steer=True, mrim='rust', seg=24, well=0)
