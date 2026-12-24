"""Utilitários, buggies e pesados."""
from carros import *

def spring(M, p0, p1, r=.055, t=.012, turns=6, mat='red'):
    if Q < .8: M.cyl(p0, p1, r + t * .5, mat, seg=8); return
    p0, p1 = np.array(p0, float), np.array(p1, float); B = frame_to(p1 - p0); L = np.linalg.norm(p1 - p0); n = turns * 8
    P = [p0 + B @ np.array([math.cos(2 * pi * turns * i / n) * r, math.sin(2 * pi * turns * i / n) * r, L * i / n]) for i in range(n + 1)]
    M.tube(P, t, mat, 4, smooth=False, cap=False, wear=.2, ang=100)

def shock(M, p0, p1, r=.032, mat='red', coil=True):
    p0, p1 = np.array(p0, float), np.array(p1, float); m = p0 + (p1 - p0) * .55
    M.cyl(p0, m, r, 'black', seg=10); M.cyl(m, p1, r * .5, 'chrome', seg=8)
    if coil: spring(M, p0 + (p1 - p0) * .12, p0 + (p1 - p0) * .92, r * 1.9, r * .42, 6, mat)

def susp(M, axles, yw, z, zc, yc=.42, live=True, mat='red'):
    """Eixos rígidos, diferenciais, amortecedores e braços visíveis nos carros elevados."""
    for x in axles:
        M.cyl((x, -yw, z), (x, yw, z), .055, 'iron', seg=10); M.ball((x + .02, .08, z), .15, 'iron', 12, 7, k=(1, .8, 1)); M.cyl((x + .13, .08, z), (x + .19, .08, z), .10, 'iron', seg=12)
        with M.mirror():
            shock(M, (x + .16, yw * .74, z + .02), (x + .10, yc + .06, zc + .05), mat=mat); shock(M, (x - .16, yw * .74, z + .02), (x - .10, yc + .06, zc + .05), mat=mat, coil=False)
            M.tube([(x + (.62 if x < 0 else -.62), yc, zc - .06), (x, yw * .62, z - .03)], .028, 'steel', 7, smooth=False)
    if len(axles) > 1: M.cyl((axles[0] + .15, .06, z), (axles[-1] - .15, .06, z), .035, 'steel', seg=8)
    with M.mirror(): M.box(((axles[0] + axles[-1]) / 2, yc, zc), (axles[-1] - axles[0] + 1.3, .09, .13), 'iron', .015)

def winch(M, x, z, w=.9):
    M.box((x, 0, z), (.18, w, .17), 'black', .03, 2); M.cyl((x + .07, -.22, z + .02), (x + .07, .22, z + .02), .055, 'steel', seg=12); M.box((x + .105, 0, z + .01), (.03, .34, .10), 'iron', .01)
    for s in (1, -1): M.lathe([(-.02, .05), (0, .065), (.02, .05), (0, .035), (-.02, .05)], (x + .13, s * w * .36, z - .07), (0, 1, 0), 'red', 12)
    M.tube([(x + .12, 0, z), (x + .17, .0, z - .03), (x + .16, .0, z - .08)], .012, 'steel', 6)

def lightbar(M, x, z, w, n=5, r=.085, mat='black', d=(1, 0, .02)):
    M.box((x - .05, 0, z), (.04, w, .05), 'black', .01)
    for i in range(n): y = (i - (n - 1) / 2) * w / n; lamp(M, (x, y, z + r * .3), r, d, mat); M.ball((x - .02, y, z + r * .3), r * .98, mat, 14, 6, 0, k=(1, 1, 1)) if False else M.lathe([(-.13, .02), (-.11, r * .7), (-.05, r * 1.0)], (x, y, z + r * .3), d, mat, 14, ang=60, cap=(1, 0))

def ledbar(M, x, z, w, h=.08):
    M.box((x, 0, z), (.07, w, h), 'black', .012); M.box((x + .034, 0, z), (.01, w * .95, h * .62), 'lamp', .004)

def jerry(M, c, r=(0, 0, 0), mat='red'):
    with M.at(*c, *r):
        M.box((0, 0, 0), (.16, .34, .46), mat, .035, 2); M.tube([(0, -.11, .22), (0, -.10, .28), (0, .02, .28), (0, .03, .22)], .014, mat, 6); M.cyl((0, .11, .20), (0, .13, .28), .035, 'black', seg=10)
        for s in (1, -1): M.box((s * .078, 0, -.02), (.012, .24, .30), mat, .006)

def tyre_spare(M, c, r, w, rz=0, rx=0, style='aco', tread='cravo'):
    from rodas import tyre, rim
    with M.at(*c, rx, 0, rz): tyre(M, r, w, r * .6, 24, tread); rim(M, r * .6, w * .9, style, 'steel', 22)

def snorkel(M, x, y, z0, z1):
    M.tube([(x + .55, y - .06, z0), (x + .35, y + .03, z0 + .02), (x + .08, y + .03, z0 + .10), (x - .22, y - .04, z1 - .10), (x - .24, y - .05, z1)], .045, 'plastic', 10); M.box((x - .20, y - .05, z1 + .04), (.15, .13, .13), 'plastic', .03, 2); M.box((x - .121, y - .05, z1 + .04), (.012, .10, .09), 'gasket', 0)

def bullbar(M, x, z0, z1, w, mat='black', r=.035):
    for y in (-.36, .36): M.box((x, y * w, (z0 + z1) / 2), (.05, .06, z1 - z0), mat, .012)
    M.tube([(x - .22, -w, z0 + .05), (x + .02, -w * .72, z0 + .05), (x + .02, w * .72, z0 + .05), (x - .22, w, z0 + .05)], r, mat, 8); M.tube([(x + .02, -w * .36, z1 - .12), (x + .03, -w * .30, z1), (x + .03, w * .30, z1), (x + .02, w * .36, z1 - .12)], r, mat, 8)
    with M.mirror(): M.tube([(x - .20, w * .98, z0 + .06), (x - .10, w * .92, (z0 + z1) / 2 + .02), (x + .02, w * .36, z1 - .10)], r * .8, mat, 8)

def suv(M, drill=False):
    """Jipe de expedição (Sahara Hunter) e base do Penetrator."""
    rw, ww = (.56, .36) if not drill else (.47, .32); ax = (-1.42, 1.42); up = .50 if not drill else .38; S0, SH, RF = .20 + up, .78 + up, 1.50 + up
    X0, X1 = -2.26, 2.16 if not drill else 2.05; yw = .86
    k = body(X0, X1, [(X0, SH + .02), (.9, SH + .03), (1.2, SH + .02), (X1, SH - .06)], [(X0, SH - .03), (.9, SH - .03), (X1, SH - .10)], [(X0, .86), (1.0, .86), (X1, .80)], [(X0, S0 + .34), (X1, S0 + .30)], [(X0, .89), (1, .89), (X1, .83)], [(X0, S0 + .06), (1.4, S0), (X1, S0 + .10)], .86, rn=(.16, .16), p=(6, 5), rs=.04, crown=.85, hw=.93, rc=.05, n=44)
    c = cabin(SH - .02, RF, [(SH - .02, X0 + .05), (RF, X0 + .12)], [(SH - .02, .98), (RF, .52)], [(SH, .80), (RF, .74)], rc=.09, bow=(.02, .05), crown=.025, re=.05, barrel=.012)
    ra = rw + .09
    for x in ax: well(k, x, rw, ra, .70, .50)
    k.add(M); c.add(M)
    for x in ax: flare(M, k, x, rw, ra, .02, pi - .02, .13, .03, 'plastic', off=0)
    tr = 'cravo'; wheel(M, ax[0], yw + .02, rw, rw, ww, 'beadlock', tr, mrim='steel' if not drill else 'iron', seg=26, rr=rw * .56); wheel(M, ax[1], yw + .02, rw, rw, ww, 'beadlock', tr, steer=True, mrim='steel' if not drill else 'iron', seg=26, rr=rw * .56)
    susp(M, ax, yw - .1, rw, S0 + .06, mat='red' if not drill else 'hazard')
    b, t = SH + .035, RF - .10
    w0 = b + (.03 if not drill else .10); ta = t if not drill else t - .045      # linha de base única: para-brisa, laterais e traseiro
    if not drill: W = [[(-.14, w0), (.80, w0), (.50, t), (-.14, t)], [(-.94, w0), (-.24, w0), (-.24, t), (-.94, t)], [(-2.05, w0), (-1.05, w0), (-1.05, t), (-1.98, t)]]
    else: W = [[(-.17, w0), (.74, w0), (.50, ta), (-.17, ta)], [(-.90, w0), (-.27, w0), (-.27, ta), (-.90, ta)]]
    for P in W: glass(M, c, '+y', P, True, .035)
    glass(M, c, '+x', [(-.66, w0), (.66, w0), (.60, t), (-.60, t)]); wipers(M, c, b + .04); glass(M, c, '-x', [(-.56, w0), (.56, w0), (.54, t), (-.54, t)])
    zf = SH - .27; k.line(M, '+z', [(X1 - .10, -.68), (1.08, -.70), (1.08, .70), (X1 - .10, .68)], .012)
    xb = -.19 if not drill else -.22; k.line(M, '+y', porta(ax[0], rw, ra + .085, -.99, SH - .02, xb, S0 + .06, n=8), .012, both=True); k.line(M, '+y', [(xb, S0 + .06), (.70, S0 + .06), (.92, S0 + .30), (.92, SH - .02)], .012, both=True)
    for x in (-.86, xb + .15): handle(M, k, x, SH - .10, 'black')
    mirror_(M, .80, .84, SH + .15, 'plastic', .14, 1.1)
    if not drill:
        k.patch(M, '+x', rrect_at(0, zf, .92, .25), 'gasket', .008, .008, .05, r=.04); slats(M, k, '+x', -.44, .44, zf - .11, zf + .11, 3, 'black', 0, .02, .035)
        for s in (1, -1): p = k.hit('+x', s * .60, zf); lamp(M, p[0] + [.014, 0, 0], .115); k.patch(M, '+x', rrect_at(s * .70, zf - .19, .11, .07), 'amber', .02, .008, .04, r=.015)
        M.box((X1 + .10, 0, S0 + .12), (.20, 1.74, .20), 'iron', .03, 2); winch(M, X1 + .14, S0 + .24); bullbar(M, X1 + .24, S0 + .12, SH - .04, .62)
        # bagageiro com carga
        zr = RF + .13
        for y in (-.66, .66): M.tube([(-2.08, y, zr), (-2.0, y, zr + .015), (.34, y, zr + .015), (.42, y, zr)], .022, 'black', 7); M.tube([(-2.08, y, zr + .13), (.42, y, zr + .13)], .022, 'black', 7, smooth=False)
        for x in np.linspace(-2.08, .42, 8): M.tube([(x, -.66, zr), (x, .66, zr)], .018, 'black', 6, smooth=False); M.tube([(x, -.66, zr), (x, -.66, zr + .13)], .015, 'black', 5, smooth=False); M.tube([(x, .66, zr), (x, .66, zr + .13)], .015, 'black', 5, smooth=False)
        for x in (-2.08, .42): M.tube([(x, -.66, zr + .13), (x, .66, zr + .13)], .022, 'black', 7, smooth=False)
        with M.mirror():
            for x in (-1.9, -.8, .3): M.box((x, .68, RF + .05), (.06, .04, .17), 'black', .008)
        lightbar(M, .52, zr + .10, 1.15, 5, .085); jerry(M, (-1.78, .42, zr + .11), (pi / 2, 0, pi / 2)); jerry(M, (-1.78, -.05, zr + .11), (pi / 2, 0, pi / 2), 'olive')
        M.box((-1.05, -.34, zr + .13), (.56, .46, .24), 'olive', .02, 2); M.box((-1.05, -.34, zr + .255), (.58, .48, .025), 'black', .006); M.cyl((-1.35, .28, zr + .11), (-.45, .28, zr + .11), .11, 'canvas', seg=14, bev=.02)
        for x in (-1.2, -.62): M.cyl((x, .28, zr + .11), (x + .04, .28, zr + .11), .115, 'leather', seg=14)
        tyre_spare(M, (X0 - .16, -.12, SH + .02), .47, .28, pi / 2); snorkel(M, .62, .84, SH - .02, RF + .10); M.tube([(X0 - .02, .58, S0 + .2), (X0 - .04, .58, RF + .02), (X0 + .1, .58, RF + .12)], .016, 'black', 6); M.tube([(X0 - .02, .80, S0 + .2), (X0 - .04, .80, RF - .04), (X0 + .1, .78, RF + .10)], .016, 'black', 6)
        for z in np.linspace(S0 + .35, RF - .02, 5): M.tube([(X0 - .035, .58, z), (X0 - .035, .80, z)], .012, 'black', 5, smooth=False)
        with M.mirror(): M.tube([(.92, .90, S0 - .02), (.86, .97, S0 - .04), (-.86, .97, S0 - .04), (-.92, .90, S0 - .02)], .045, 'black', 8)
        for s in (1, -1): k.patch(M, '-x', rrect_at(s * .74, SH - .22, .13, .24), 'tail', .02, .01, .05, r=.02); 
        k.patch(M, '-x', rrect_at(.74, SH - .32, .12, .05), 'amber', .024, .005, .04)
        M.box((X0 - .08, 0, S0 + .10), (.16, 1.72, .16), 'iron', .025, 2); tip(M, X0 - .10, -.66, S0 - .02, .045); c.patch(M, '+y', [(-2.0, RF - .085), (.3, RF - .085), (.3, RF - .05), (-2.0, RF - .05)], 'slot', .004, .003, .1, both=True); k.patch(M, '+z', [(1.16, -.16), (X1 - .14, -.16), (X1 - .14, .16), (1.16, .16)], 'slot', .004, .004, .08)
        plate(M, k, '-x', .42, SH - .42)
    else:
        penetrator(M, k, c, X0, X1, S0, SH, RF)
    return k, c

def drillbit(M, x, z, L=1.72, R=.52):
    """Broca cônica: corpo de aço, duas lâminas helicoidais com dentes de metal duro. Gira no nó tipo 2 (eixo x)."""
    with M.node(2, x, 0, z, R, 1):
        prof = [(0, R * .96), (.10, R), (.22, R * .97), (.24, R * .80)]; M.lathe(prof, (x, 0, z), (1, 0, 0), 'steel', 32, (0, 0), 35)
        for i in range(10): a = 2 * pi * i / 10; M.cyl((x + .16, math.cos(a) * R * .985, z + math.sin(a) * R * .985), (x + .16, math.cos(a) * (R + .02), z + math.sin(a) * (R + .02)), .028, 'iron', seg=6)
        rad = lambda t: (R * .80) * (1 - t) ** .92 + .035
        M.lathe([(.22 + (L - .22) * t, rad(t)) for t in np.linspace(0, 1, 14)] + [(L + .09, .001)], (x, 0, z), (1, 0, 0), 'gun', 28, ang=60)
        for q in range(2):
            n = qs(84, 44); V = []
            for i in range(n + 1):
                t = i / n; a = 2 * pi * (2.7 * t ** .88) + q * pi; xx = x + .23 + (L - .24) * t; r = rad(t); h = .135 * (1 - t) ** .8 + .018; w = .060 * (1 - t) + .018
                er = np.array([0, math.cos(a), math.sin(a)]); V.append([np.array([xx - w, 0, z]) + er * (r - .02), np.array([xx - w * .30, 0, z]) + er * (r + h), np.array([xx + w * .30, 0, z]) + er * (r + h), np.array([xx + w, 0, z]) + er * (r - .02)])
            M.loft(V, 'steel', ang=32, wear=1.0)
            for i in range(0, 15 if Q > .8 else 0):
                t = (i + .5) / 15.5; a = 2 * pi * (2.7 * t ** .88) + q * pi; xx = x + .23 + (L - .24) * t; r = rad(t) + .135 * (1 - t) ** .8 + .018; sz = .075 * (1 - t * .7)
                with M.at(xx, math.cos(a) * r, z + math.sin(a) * r, a - pi / 2, 0, 0): M.box((0, 0, sz * .3), (sz * .7, sz * 1.0, sz * 1.0), 'brass', sz * .12, top=(.5, .5))
        M.lathe([(-.02, .12), (.0, .001)], (x + L + .08, 0, z), (1, 0, 0), 'brass', 10) if False else None

def penetrator(M, k, c, X0, X1, S0, SH, RF):
    zd = S0 + .40; M.lathe([(-.30, .40), (-.22, .55), (.06, .57), (.12, .50), (.12, .20)], (X1 + .02, 0, zd), (1, 0, 0), 'iron', 32, (1, 0), 35)          # mancal da broca
    for i in range(12): a = 2 * pi * i / 12; M.bolt((X1 + .13, math.cos(a) * .45, zd + math.sin(a) * .45), (1, 0, 0), .03, .025)
    drillbit(M, X1 + .12, zd); M.anchor(9, (X1, .78, SH - .1))
    with M.mirror():                                                                                                             # braços hidráulicos e faróis protegidos
        M.cyl((X1 - .45, .70, S0 + .12), (X1 + .02, .46, zd - .12), .055, 'hazard', seg=12); M.cyl((X1 - .10, .52, zd - .09), (X1 + .06, .43, zd - .05), .032, 'chrome', seg=10)
        M.box((X1 - .02, .72, SH - .14), (.16, .24, .20), 'iron', .025, 2); lamp(M, (X1 + .07, .72, SH - .14), .075, (1, 0, 0), 'black')
        M.box((.0, .905, S0 + .30), (1.62, .035, .42), 'worn', .012)                                                             # chapas laterais rebitadas
        for x in np.linspace(-.74, .74, 7):
            for z in (S0 + .13, S0 + .47): M.bolt((x, .922, z), (0, 1, 0), .02, .014)
        M.tube([(.92, .92, S0 - .02), (.86, .99, S0 - .04), (-.86, .99, S0 - .04), (-.92, .92, S0 - .02)], .045, 'black', 8); M.box((-.44, .775, SH + .20), (.74, .02, .05), 'iron', .006); 
    for s in (1, -1): k.patch(M, '+z', [(1.12, s * .22), (1.84, s * .22), (1.84, s * .52), (1.12, s * .52)], 'gasket', .006, .008, .08, r=.03); 
    for i in range(5): M.box((1.20 + i * .14, 0, SH + .045), (.05, 1.10, .02), 'black', .004, r=(0, .3, 0))
    lightbar(M, .56, RF + .09, 1.1, 4, .085); M.box((-1.55, 0, RF + .07), (1.0, 1.24, .10), 'worn', .02)                          # placa de apoio da arma
    with M.mirror(): M.box((-1.5, .80, RF - .28), (1.3, .03, .36), 'worn', .01); [M.bolt((x, .815, z), (0, 1, 0), .018, .012) for x in np.linspace(-2.05, -.95, 5) for z in (RF - .42, RF - .14)]
    M.box((X0 - .07, 0, S0 + .12), (.16, 1.74, .20), 'hazard', .025, 2); [M.box((X0 - .152, y, S0 + .12), (.006, .11, .21), 'black', 0, r=(.5, 0, 0)) for y in np.linspace(-.72, .72, 6)]
    for s in (1, -1): k.patch(M, '-x', rrect_at(s * .74, SH - .24, .13, .20), 'tail', .02, .01, .05, r=.02)
    with M.mirror(): M.tube([(-1.10, .86, S0 + .1), (-1.12, .93, SH + .05), (-1.15, .86, RF + .30)], .045, 'copper', 9)
    for s in (1, -1): M.anchor(5, (-1.16, s * .86, RF + .32), (-.3, 0, 1), .8)
    k.patch(M, '+y', [(-2.1, SH - .16), (-.98, SH - .16), (-.98, SH - .06), (-2.1, SH - .06)], 'slot', .004, .003, .1, both=True); c.patch(M, '+z', [(-.92, -.16), (.36, -.16), (.36, .16), (-.92, .16)], 'slot', .004, .004, .1)

def pickup(M, big=False, lift=.0, tools=False, bar=False, bull=False, roda=None):
    """Picape com caçamba aberta de verdade. big = Thunder Titan (pneus gigantes)."""
    rw, ww = (.74, .58) if big else (roda or .40 + lift * .5, .28 + lift * .25); up = .62 if big else lift; S0, SH, RF = .30 + up, .92 + up, 1.56 + up; X0, X1 = -2.76, 2.62; ax = (-1.70, 1.66); yw = .92 if big else .84
    k = body(X0, X1, [(X0, SH), (-.6, SH), (.8, SH + .03), (1.1, SH + .02), (X1, SH - .10)], [(X0, SH - .03), (.8, SH - .02), (X1, SH - .13)], [(X0, .90), (X1, .86)], [(X0, S0 + .32), (X1, S0 + .30)], [(X0, .94), (X1, .90)], [(X0, S0 + .08), (1.6, S0), (X1, S0 + .10)], .90, rn=(.14, .26), p=(8, 5), rs=.04, crown=.84, hw=.93, rc=.05, n=48, bulge=[(ax[0], .05 if big else .02, .5), (ax[1], .05 if big else .02, .5)])
    c = cabin(SH - .03, RF, [(SH - .03, -.62), (RF, -.52)], [(SH - .03, 1.02), (RF, .50)], [(SH, .82), (RF, .70)], rc=.10, bow=(.03, .08), crown=.03, re=.06, barrel=.015); ra = rw + (.10 if big else .075)
    k.cut_box((-1.70, 0, SH + .10), (1.92, 1.56, 1.04), 'matte'); 
    for x in ax: well(k, x, rw, ra, .70, .80 if big and x < 0 else .52)
    k.add(M); c.add(M)
    for x in ax: flare(M, k, x, rw, ra, .06 if big else -.12, pi - .06 if big else pi + .12, .12 if big else .03, .03 if big else .016, 'plastic' if big or lift else 'paint')
    st, tr = ('beadlock', 'trator') if big else ('beadlock', 'cravo') if lift else ('aco', 'rua'); wheel(M, ax[0], yw, rw, rw, ww, st, tr, mrim='chrome' if big else 'steel', seg=26, rr=rw * (.50 if big else .60)); wheel(M, ax[1], yw, rw, rw, ww, st, tr, steer=True, mrim='chrome' if big else 'steel', seg=26, rr=rw * (.50 if big else .60))
    if big or lift: susp(M, ax, yw - .12, rw, S0 + .05, mat='hazard' if big else 'red')
    b, t = SH + .035, RF - .10; glass(M, c, '+y', [(-.40, b), (.86, b), (.44, t), (-.38, t)], True, .035); c.line(M, '+y', [(.52, b), (.40, t)], .022, 'black', .014, both=True); glass(M, c, '+x', arco(.68, b + .004, b + .03) + [(.58, t), (-.58, t)]); glass(M, c, '-x', [(-.60, b + .06), (.60, b + .06), (.54, t), (-.54, t)]); wipers(M, c, b + .04)
    zf = SH - .30; chrome = 'chrome' if not lift else 'black'
    k.patch(M, '+x', rrect_at(0, zf, 1.56, .28), 'gasket', .008, .008, .06, r=.04); slats(M, k, '+x', -.42, .42, zf - .12, zf + .12, 4, chrome, 0, .02, .022); k.line(M, '+x', [(-.79, zf - .15), (.79, zf - .15), (.79, zf + .15), (-.79, zf + .15)], .026, chrome, .014, closed=True)
    for s in (1, -1):
        rectlamp(M, k, '+x', s * .61, zf + .05, .26, .13); k.patch(M, '+x', rrect_at(s * .61, zf - .085, .26, .055), 'amber', .02, .008, .05, r=.01); k.patch(M, '-x', rrect_at(s * .82, SH - .28, .13, .34), 'tail', .016, .010, .05, r=.02)
    k.line(M, '-x', [(-.72, SH - .02), (-.72, S0 + .16), (.72, S0 + .16), (.72, SH - .02)], .014); k.patch(M, '-x', rrect_at(0, SH - .14, .22, .07), 'black', .012, .01, .05, r=.02)
    bumper(M, k, True, S0 + .13, .20, .9, .13, chrome, wrap=.26); M.box((X0 - .11, 0, S0 + .13), (.18, 1.76, .16), chrome, .03, 2); plate(M, k, '-x', 0, S0 + .30)
    k.line(M, '+y', [(-.56, SH - .02), (-.56, S0 + .06), (.98, S0 + .06), (.98, SH)], .012, both=True); k.line(M, '+y', [(-.68, SH), (-.68, S0 + .04)], .02, both=True); handle(M, k, -.40, SH - .13, chrome); mirror_(M, .86, .86, SH + .17, chrome if not big else 'black', .15, 1.15)
    k.line(M, '+z', [(X1 - .16, -.74), (1.12, -.76), (1.12, .76), (X1 - .16, .74)], .012); k.line(M, '+y', [(X0 + .1, S0 + .36), (X1 - .1, S0 + .33)], .035, chrome if not big else 'white', .006, both=True)
    for i in range(9): M.box((-1.70, -.70 + i * .175, SH - .405), (1.86, .05, .022), 'matte', .004)                                   # assoalho da caçamba
    a0 = math.asin(min(.9, max(-.2, (S0 + .12 - rw) / (rw + .05)))); arco_ = [(ax[0] + math.cos(a) * (rw + .05), rw + math.sin(a) * (rw + .05)) for a in np.linspace(a0, pi - a0, qs(18, 9))]
    with M.mirror(): M.box((-1.70, .845, SH + .012), (1.98, .10, .03), 'plastic', .008); M.prism(arco_, 'xz', .54 if big else .60, .80, 'matte', .015)      # caixa de roda dentro da caçamba
    if tools: M.box((-.98, 0, SH + .02), (.42, 1.62, .30), 'checker', .015); M.box((-.98, 0, SH + .18), (.44, 1.66, .03), 'checker', .008); [M.box((-.76, s * .5, SH + .08), (.02, .10, .06), 'chrome', .006) for s in (1, -1)]
    if bar or big:
        xb = -.92; M.tube([(xb, -.80, SH - .35), (xb, -.78, RF - .02), (xb, -.66, RF + .13), (xb, .66, RF + .13), (xb, .78, RF - .02), (xb, .80, SH - .35)], .05, 'black' if not big else 'chrome', 10)
        with M.mirror(): M.tube([(xb, .70, RF + .02), (xb - .75, .78, SH + .02)], .042, 'black' if not big else 'chrome', 9, smooth=False)
        lightbar(M, xb + .10, RF + .20, 1.25, 5 if big else 4, .09)
    if bull: bullbar(M, X1 + .26, S0 + .10, SH - .02, .68, 'black' if not big else 'chrome', .042)
    if big:
        with M.mirror(): M.tube([(.90, .95, S0 - .04), (.80, 1.02, S0 - .06), (-.62, 1.02, S0 - .06), (-.76, .95, S0 - .04)], .05, 'chrome', 9); M.tube([(-.76, .70, S0), (-.80, .72, SH + .10), (-.84, .72, RF + .34)], .06, 'chrome', 10)
        for s in (1, -1):
            M.anchor(5, (-.85, s * .72, RF + .36), (-.35, 0, 1), 1); k.patch(M, '+y' if s > 0 else '-y', [(1.0, SH - .10), (2.3, SH - .16), (1.7, SH - .24), (2.0, SH - .30), (1.0, SH - .36), (.1, SH - .27), (.55, SH - .20), (-.2, SH - .14)], 'orange', .004, .004, .08, r=.03)       # chamas
        M.loft([[(1.35, a, SH + b) for a, b in rrect(.34, .02, .008)], [(1.50, a, SH + .07 + b) for a, b in rrect(.46, .14, .04)], [(1.92, a, SH + .06 + b) for a, b in rrect(.50, .15, .04)]], 'paint', ang=50); M.box((1.922, 0, SH + .065), (.012, .42, .10), 'gasket', 0)
        for s in (1, -1): k.patch(M, '+z', [(1.16, s * .34), (2.40, s * .32), (2.40, s * .44), (1.16, s * .46)], 'white', .004, .003, .08)
    else: tip(M, X0 - .10, -.60, S0 - .02, .045)
    k.patch(M, '+z', [(1.98 if big else 1.18, -.15), (2.42, -.15), (2.42, .15), (1.98 if big else 1.18, .15)], 'slot', .004, .004, .08); c.patch(M, '+z', [(-.40, -.17), (.38, -.17), (.38, .17), (-.40, .17)], 'slot', .004, .004, .08)
    return k, c

# ================================================================ buggies tubulares
def driver(M, x, y, z, lean=.25, mat='cloth'):
    """Piloto sentado: macacão, luvas e capacete na cor do jogador."""
    with M.at(x, y, z):
        M.loft([[(a * .8, b, .0) for a, b in rrect(.30, .36, .10)], [(-.03 + a * .8, b, .22) for a, b in rrect(.32, .40, .11)], [(-.07 + a * .8, b, .42) for a, b in rrect(.32, .46, .11)], [(-.09 + a * .7, b, .53) for a, b in rrect(.24, .30, .09)]], mat, ang=60)
        with M.mirror():
            M.tube([(-.08, .22, .46), (.06, .27, .28), (.30, .16, .30)], [.062, .052, .04], mat, 8); M.ball((.32, .14, .31), .05, 'black', 8, 5)
            M.tube([(.02, .10, .06), (.34, .13, .16), (.58, .12, -.06)], [.085, .075, .055], mat, 8)
        M.cyl((-.08, 0, .52), (-.08, 0, .60), .06, 'skin', seg=10); M.ball((-.07, 0, .70), .155, 'slot', 18, 11, k=(1.08, .94, 1.0)); M.loft([[(.02 + a * .3, b * 1.0, .655) for a, b in rrect(.30, .25, .08)], [(.045 + a * .3, b * 1.0, .69) for a, b in rrect(.32, .285, .09)], [(.03 + a * .3, b * 1.0, .75) for a, b in rrect(.30, .26, .08)]], 'glass', ang=70)
        M.box((-.08, 0, .30), (.02, .10, .40), 'red', .004) if False else None
        with M.mirror(): M.box((.085 - .03, .10, .34), (.012, .05, .26), 'red', .003, r=(0, -.18, .0))

def seat(M, x, y, z, mat='leather'):
    with M.at(x, y, z): M.box((.04, 0, .03), (.44, .46, .12), mat, .04, 2); M.box((-.20, 0, .34), (.12, .46, .62), mat, .04, 2, r=(0, -.16, 0)); M.box((-.26, 0, .72), (.09, .24, .16), mat, .03, 2, r=(0, -.16, 0))

def swheel(M, x, y, z, r=.16):
    with M.at(x, y, z, 0, -.5, 0): M.tube([(0, math.cos(a) * r, math.sin(a) * r) for a in np.arange(12) * pi / 6], .016, 'black', 6, 2, closed=True); M.box((0, 0, 0), (.012, r * 1.9, .03), 'steel', .003); M.cyl((-.0, 0, 0), (-.0 + .3, 0, 0), .014, 'steel', seg=6)

def v8(M, x, z, stacks=True, k=1.):
    """Motor exposto com coletores."""
    M.box((x, 0, z), (.62 * k, .34, .30), 'iron', .03); M.box((x, 0, z - .17), (.50 * k, .28, .10), 'steel', .03)
    with M.mirror():
        with M.at(x, .17, z + .16, -.62, 0, 0):
            M.box((0, 0, .05), (.60 * k, .18, .20), 'steel', .02); M.box((0, 0, .17), (.56 * k, .15, .07), 'chrome', .025, 2); [M.cyl((-.21 * k + i * .14 * k, 0, .20), (-.21 * k + i * .14 * k, 0, .225), .014, 'black', seg=6) for i in range(4)]
        for i in range(4): xx = x - .22 * k + i * .145 * k; M.tube([(xx, .30, z + .15), (xx - .02, .42, z + .10), (xx - .08, .44, z - .06), (x - .40 * k, .42, z - .14)], .028, 'copper', 7, 3)
    M.box((x, 0, z + .25), (.46 * k, .20, .10), 'steel', .02)
    if stacks:
        for i in range(4):
            for s in (1, -1): xx = x - .18 * k + i * .12 * k; M.lathe([(0, .030), (.12, .030), (.16, .044), (.165, .040), (.12, .024)], (xx, s * .06, z + .29), (0, s * .12, 1), 'chrome', 10, ang=40)
    M.cyl((x + .33 * k, 0, z + .02), (x + .37 * k, 0, z + .02), .10, 'black', seg=14); M.cyl((x + .33 * k, 0, z + .20), (x + .37 * k, 0, z + .20), .06, 'steel', seg=12); M.box((x + .355 * k, 0, z + .11), (.03, .10, .20), 'gasket', .006)

def berco(M, x, z, eixo, k, comp, larg, alt, cam, saida=(0, 0, 1)):
    """Motor à mostra: o modelo sai sem motor, e o jogo põe aqui o que o jogador tem. eixo = 1 polias para a frente, −1 para trás; comp, larg, alt = espaço livre; cam = foco (x, z), giro do carro e altura do quadro na oficina; saida = por onde o motor sai."""
    M.anchor(21, (x, 0, z), (eixo, 0, 0), k); M.anch.append((23, [x, 0, z + alt, comp, larg, 0, 1])); M.anch.append((22, [cam[0], 0, cam[1], math.radians(cam[2]), 0, cam[3], 1])); M.anch.append((24, [*saida, 0, 0, 0, 1]))

def buggy(M, kind=0):
    """0 = Scrapper (sucata blindada), 1 = Dirt Devil (areia, carenado), 2 = Swamp Rat (pântano, pneus enormes)."""
    rr, rf, wr, wf = ((.50, .42, .38, .26), (.56, .46, .42, .28), (.72, .66, .52, .40))[kind]; up = (.0, .10, .30)[kind]; ax = (-1.22, 1.38); yr, yf = .92, .88; zf = .36 + up; tb = 'iron' if kind == 0 else 'black' if kind == 1 else 'olive'; r = .034
    # chassi tubular
    with M.mirror():
        M.tube([(1.78, .16, zf + .10), (1.35, .30, zf), (.70, .46, zf - .02), (-.60, .48, zf - .02), (-1.62, .30, zf + .08)], r, tb, 8, 3)
        M.tube([(1.78, .16, zf + .14), (1.25, .30, zf + .38), (.72, .46, zf + .50), (.20, .43, zf + 1.24), (-.52, .43, zf + 1.27), (-1.16, .42, zf + .70), (-1.62, .30, zf + .42), (-1.62, .30, zf + .08)], r, tb, 8, 3)
        M.tube([(.72, .46, zf + .50), (-.50, .50, zf + .46), (-1.16, .42, zf + .66)], r, tb, 8, 3); M.tube([(-.52, .43, zf + 1.25), (-.56, .50, zf - .01)], r, tb, 8, smooth=False); M.tube([(.72, .46, zf + .50), (.66, .46, zf)], r, tb, 8, smooth=False); M.tube([(-.56, .50, zf + .02), (.66, .46, zf + .46)], r * .8, tb, 7, smooth=False); M.tube([(-.54, .47, zf + .9), (-1.62, .30, zf + .40)], r * .8, tb, 7, smooth=False)
    for p in ((.20, 1.24), (-.52, 1.27), (.72, .50), (-1.62, .42), (-1.62, .08), (-1.16, .70)): M.tube([(p[0], -.43 if abs(p[0]) < 1.5 else -.30, zf + p[1]), (p[0], .43 if abs(p[0]) < 1.5 else .30, zf + p[1])], r, tb, 8, smooth=False)
    M.tube([(.20, -.43, zf + 1.25), (-.52, .43, zf + 1.28)], r * .8, tb, 7, smooth=False); M.tube([(.20, .43, zf + 1.25), (-.52, -.43, zf + 1.28)], r * .8, tb, 7, smooth=False)
    M.box((.05, 0, zf - .04), (1.30, .92, .035), 'checker', .008); seat(M, -.22, 0, zf + .04, 'black' if kind else 'leather'); driver(M, -.10, 0, zf + .12); swheel(M, .30, 0, zf + .50); M.box((.52, 0, zf + .46), (.10, .80, .20), 'black', .03, 2, r=(0, .4, 0))
    # carenagem do bico
    pm = ('worn', 'paint', 'paint')[kind]
    if kind == 0:
        M.prism([(-.44, .84 + zf - .36), (.44, .84 + zf - .36), (.17, .46 + zf - .36 + .0), (-.17, .46 + zf - .36)], 'yz', 1.0, 1.02, pm, 0) if False else None
        for a in (0,): M.mesh([(1.80, -.20, zf + .10), (1.80, .20, zf + .10), (1.80, .20, zf + .20), (1.80, -.20, zf + .20), (.74, -.50, zf + .54), (.74, .50, zf + .54), (.74, .50, zf + .02), (.74, -.50, zf + .02)], [(0, 1, 2, 3), (3, 2, 5, 4), (1, 6, 5, 2), (0, 3, 4, 7), (0, 7, 6, 1), (4, 5, 6, 7)], pm, 25)
        with M.mirror():                                            # chapas de sucata aparafusadas
            M.box((.08, .53, zf + .24), (1.16, .025, .40), 'rust', .006, r=(.04, 0, .02)); M.box((-.30, .56, zf + .30), (.46, .02, .34), 'worn', .006, r=(.03, .12, 0)); [M.bolt((x, .545, z), (0, 1, 0), .02, .016) for x in np.linspace(-.42, .58, 5) for z in (zf + .09, zf + .40)]
            M.box((-1.2, .40, zf + .56), (.72, .02, .26), 'zinc', .004, r=(-.2, 0, 0)); M.box((-.15, .47, zf + 1.12), (.62, .02, .18), 'rust', .005)
        M.box((-.16, 0, zf + 1.30), (.70, .82, .025), 'worn', .006); [M.bolt((x, y, zf + 1.31), (0, 0, 1), .018, .014) for x in (-.44, .12) for y in (-.34, 0, .34)]
        for i in range(5): M.box((1.86, -.16 + i * .08, zf + .16), (.10, .02, .02), 'steel', 0)
        for i, y in enumerate((-.24, .24)): lamp(M, (1.50, y, zf + .44), .085, (1, 0, 0), 'iron' if i else 'chrome'); M.lathe([(-.10, .03), (-.06, .08), (0, .09)], (1.48, y, zf + .44), (1, 0, 0), 'iron', 12)
        M.tube([(1.92, -.55, zf + .02), (1.98, -.30, zf + .04), (1.98, .30, zf + .04), (1.92, .55, zf + .02)], .04, 'rust', 8); M.tube([(1.80, -.18, zf + .10), (1.97, -.2, zf + .04)], .03, 'rust', 6, smooth=False); M.tube([(1.80, .18, zf + .10), (1.97, .2, zf + .04)], .03, 'rust', 6, smooth=False)
        for i in range(4): M.cyl((1.98, -.33 + i * .22, zf + .04), (2.12, -.33 + i * .22, zf + .04), .022, 'steel', .003, seg=6)          # pontas
    else:
        R = []
        for x, hw, z0, z1, rr_ in ((1.94, .10, .16, .22, .03), (1.80, .24, .08, .28, .07), (1.40, .38, .02, .42, .10), (1.0, .47, .0, .52, .10), (.70, .52, .0, .56, .10)): R.append([(x, a, zf + (z0 + z1) / 2 + b) for a, b in rrect(hw * 2, z1 - z0, rr_, 4)])
        M.loft(R, pm, ang=50)
        with M.mirror():
            M.loft([[(.72, .50 + a, zf + .26 + b) for a, b in rrect(.10, .50, .04)], [(.1, .56 + a, zf + .22 + b) for a, b in rrect(.12, .44, .05)], [(-.60, .53 + a, zf + .24 + b) for a, b in rrect(.12, .46, .05)], [(-1.05, .44 + a, zf + .36 + b) for a, b in rrect(.10, .34, .04)]], pm, ang=50)      # laterais
            M.loft([[(-1.0, .42 + a, zf + .74 + b) for a, b in rrect(.05, .16, .02)], [(-1.62, .34 + a, zf + .52 + b) for a, b in rrect(.05, .26, .02)]], pm, ang=50)
        M.loft([[(.16, a, zf + 1.29 + b) for a, b in rrect(.84, .03, .012)], [(-.16, a, zf + 1.325 + b) for a, b in rrect(.90, .04, .015)], [(-.52, a, zf + 1.32 + b) for a, b in rrect(.86, .03, .012)]], pm, ang=50)
        for y in (-.27, .27): lamp(M, (1.60, y * .8, zf + .40), .09, (1, 0, .02), 'chrome'); M.lathe([(-.11, .02), (-.07, .085), (0, .095)], (1.585, y * .8, zf + .40), (1, 0, .02), 'black', 12)
        lightbar(M, .26, zf + 1.36, .80, 4, .075); M.tube([(1.88, -.48, zf - .02), (2.04, -.30, zf + .06), (2.04, .30, zf + .06), (1.88, .48, zf - .02)], .034, tb, 8); M.tube([(2.04, -.24, zf + .06), (1.86, -.20, zf + .34), (1.86, .20, zf + .34), (2.04, .24, zf + .06)], .028, tb, 7); M.box((1.98, 0, zf + .0), (.03, .50, .16), 'steel', .01, r=(0, .4, 0))
        for s in (1, -1): stripe = [(1.05, s * .20), (1.70, s * .10), (1.70, s * .16), (1.05, s * .30)]
        M.mesh([(1.72, -.09, zf + .315), (1.72, .09, zf + .315), (.98, .14, zf + .53), (.98, -.14, zf + .53)], [(0, 1, 2, 3)], 'slot', 60)
    if kind == 0: M.mesh([(1.60, -.10, zf + .262), (1.60, .10, zf + .262), (.86, .13, zf + .507), (.86, -.13, zf + .507)], [(0, 1, 2, 3)], 'slot', 60)
    berco(M, -1.18, zf + .08, 1, .92, .96, .80, 1.2, (-1.15, zf + .55, 212, 3.6)); [M.box((x, 0, zf + .09), (.07, .66, .05), 'iron', .008) for x in (-1.42, -.98)]; M.box((-.70, 0, zf + .30), (.09, .74, .46), 'black', .02); M.box((-.655, 0, zf + .30), (.012, .66, .38), 'grille', 0)
    with M.mirror(): M.tube([(-1.45, .42, zf + .14), (-1.70, .40, zf + .30), (-1.92, .34, zf + .52)], .050, 'copper' if kind == 0 else 'chrome', 9)
    for s in (1, -1): tip(M, -2.0, s * .32, zf + .60, .055, (-1, 0, .75), .10)
    if kind == 2: snorkel(M, -.60, .56, zf + .5, zf + 1.5)
    # suspensão independente
    for x, y, r_, w_, st in ((ax[0], yr, rr, wr, False), (ax[1], yf, rf, wf, True)):
        s = -1 if x < 0 else 1
        with M.mirror():
            yi, yo = .32 if x > 0 else .36, y - w_ * .55
            for z_ in (.02, .22): M.tube([(x - .24, yi, zf + z_), (x, yo, r_ + z_ - .10)], .022, 'steel', 6, smooth=False); M.tube([(x + .24, yi, zf + z_), (x, yo, r_ + z_ - .10)], .022, 'steel', 6, smooth=False)
            shock(M, (x - .02, yo - .14, r_ + .02), (x - .10 * s, yi + .06, zf + .74 if x < 0 else zf + .52), .036, ('rust', 'hazard', 'blue')[kind]); M.cyl((x, yo - .02, r_), (x, yo + .06, r_), .09, 'iron', seg=10); M.cyl((x, .2, zf + .15), (x, yo, r_), .026, 'iron', seg=7)
        wheel(M, x, y, r_, r_, w_, ('aco', 'beadlock', 'aco')[kind], ('cravo', 'cravo', 'trator')[kind], steer=st, mrim=('rust', 'steel', 'steel')[kind], seg=24, rr=r_ * .55, well=.0)
        with M.mirror():                                            # para-lamas
            P = []
            for a in np.linspace(.5, 2.5, 9): P.append([(x + math.cos(a) * (r_ + .07), y - w_ * .5 + b, r_ + math.sin(a) * (r_ + .07) + (.0 if j < 2 else .018)) for j, b in enumerate((0, w_ * 1.05, w_ * 1.05, 0))])
            if kind != 1 or x > 0: M.loft(P, ('rust', 'paint', 'paint')[kind], ang=50); M.tube([(x, y - w_ * .5, r_ * 2 + .07), (x, .40, zf + .40)], .018, 'iron', 6, smooth=False)
    M.box((-1.72, 0, zf + .30), (.05, .40, .12), 'black', .01)
    for s in (1, -1): lamp(M, (-1.75, s * .15, zf + .30), .045, (-1, 0, 0), 'black', 'tail')
