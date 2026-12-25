"""Chronos: esportivo original dos anos 80 transformado em máquina do tempo — inox, portas asa de gaivota, persianas, dois bocais traseiros, cabos e tubos de luz."""
from carros import *

AXT = (-1.30, 1.32); RW, TW, YW = .35, .28, .80
INOX = 'paint'                  # prata do catálogo, limpa (o 'steel' fica com cara de ferrugem)

def chronos(M):
    X0, X1 = -2.08, 2.16; fl = .04
    k = body(X0, X1, [(X0, .88), (-1.6, .905), (-.9, .90), (.6, .86), (1.32, .815), (1.85, .71), (X1, .58)], [(X0, .84), (-.9, .86), (.7, .83), (1.32, .805), (1.85, .69), (X1, .555)],
             [(X0, .86), (-1.2, .90), (0, .90), (1.3, .89), (X1, .83)], [(X0, .54), (0, .52), (X1, .42)], [(X0, .91), (-1.2, .955), (0, .945), (1.3, .94), (X1, .87)],
             [(X0, .34), (-1.8, .24), (1.9, .21), (X1, .25)], .89, rn=(.14, .22), p=(7, 6), bulge=[(AXT[0], fl, .48), (AXT[1], fl, .46)], rs=.03, crown=.70, hw=.86, rc=.07, n=54, mat=INOX)
    c = cabin(.74, 1.23, [(.74, -1.02), (1.23, -.72)], [(.74, .98), (1.23, .14)], [(.74, .815), (.92, .775), (1.23, .60)], rc=.10, bow=(.01, .12), crown=.025, re=.055, barrel=.015, n=10, mat=INOX)
    for x in AXT: well(k, x, RW, RW + .055, .78, .56)
    k.add(M, wear=.04); c.add(M, wear=.04)
    for x in AXT: flare(M, k, x, RW, RW + .055, -.10, pi + .10, .035, .02, 'plastic')
    for i, x in enumerate(AXT): wheel(M, x, YW, RW, RW, TW, 'cinco', steer=i == 1, mrim='chrome', seg=32)
    M.box((-.02, 0, .26), (3.60, .90, .08), 'iron', .012)
    for x in AXT: M.cyl((x, -.76, RW), (x, .76, RW), .036, 'iron', seg=10)
    # ---- vidros, portas asa de gaivota
    glass(M, c, '+z', [(.82, -.64), (.82, .64), (.22, .50), (.22, -.50)], r=.05)
    glass(M, c, '+y', [(-.40, .87), (.72, .84), (.14, 1.14), (-.36, 1.15)], True, .035)
    k.line(M, '+y', [(.70, .80), (.74, .36), (-.52, .33), (-.50, .84)], .012, 'gasket', .004, both=True)
    c.line(M, '+z', [(.86, -.70), (.18, -.56), (-.52, -.56), (-.52, -.09), (.14, -.09)], .012, 'gasket', .004)
    c.line(M, '+z', [(.86, .70), (.18, .56), (-.52, .56), (-.52, .09), (.14, .09)], .012, 'gasket', .004)
    handle(M, k, -.30, .74, 'gasket', .13)
    k.line(M, '+y', [(-2.00, .66), (2.04, .50)], .070, 'gasket', .008, both=True)                  # friso preto lateral
    mirror_(M, .62, .80, .88, INOX, .11, .85)
    a, b = c.hit('+z', .70, -.22), c.hit('+z', .34, .34)
    if a and b: M.tube([a[0] + [0, 0, .015], b[0] + [0, 0, .015]], .008, 'black', 5, smooth=False)
    # ---- frente: para-choque preto, faróis retangulares duplos, grade fina
    M.prism([(1.92, -.86), (2.16, -.78), (2.215, -.55), (2.23, 0), (2.215, .55), (2.16, .78), (1.92, .86)], 'xy', .24, .42, 'plastic', .03)
    k.patch(M, '+x', rrect_at(0, .49, 1.50, .11), 'gasket', .006, .006, .06, r=.015)
    for s in (1, -1):
        for y in (.40, .62): k.patch(M, '+x', rrect_at(s * y, .49, .19, .08), 'lamp', .016, .012, .05, r=.012)
        M.box((2.232, s * .62, .33), (.012, .24, .055), 'amber', .004)
    for y in (-.18, -.06, .06, .18): k.patch(M, '+x', rrect_at(y, .49, .07, .07), 'chrome', .012, .006, .05, r=.004)
    k.line(M, '+z', [(2.02, -.55), (.98, -.66), (.98, .66), (2.02, .55)], .010, 'gasket', .004)      # capô
    k.line(M, '+z', [(2.04, 0), (1.02, 0)], .020, 'gasket', .004)
    # ---- traseira: persianas, abas laterais, lanternas em quadros
    with M.mirror():
        M.prism([(-.66, 1.19), (-.86, 1.19), (-1.95, .92), (-1.95, .86), (-.90, .84)], 'xz', .60, .76, INOX, .012)
    for i in range(7):
        u = (i + .5) / 7; x = -.80 - 1.00 * u; z = 1.175 - .235 * u
        M.box((x, 0, z), (.115, 1.22, .018), 'black', .005, r=(0, -.20, 0))
    M.prism([(-.80, 1.14), (-1.86, .90), (-1.86, .84), (-.80, .84)], 'xz', -.56, .56, 'gasket', .006)
    M.prism([(-2.14, -.88), (-1.96, -.90), (-1.96, .90), (-2.14, .88)], 'xy', .26, .48, 'plastic', .03)
    k.patch(M, '-x', rrect_at(0, .68, 1.56, .20), 'gasket', .006, .006, .06, r=.015)
    for s in (1, -1):
        for i, m in enumerate(('tail', 'amber', 'tail')): k.patch(M, '-x', rrect_at(s * (.32 + i * .17), .68, .14, .14), m, .018, .012, .05, r=.008)
    plate(M, k, '-x', 0, .68, .30, .12)
    # ---- máquina do tempo: dois bocais aletados, reator, cabos e tubos de luz
    for s in (1, -1):
        y = s * .50; o = (-1.66, y, 1.12); d = (-1, 0, .10)
        M.box((-1.56, y, .98), (.34, .30, .14), 'iron', .03)
        M.lathe([(-.20, .001), (-.20, .10), (-.06, .13), (.20, .15), (.44, .19), (.50, .185), (.47, .155), (.30, .135), (.30, .001)], o, d, 'iron', 24, ang=35)
        for t in (-.10, -.03, .04, .11, .18): M.lathe([(t, .12), (t + .004, .192), (t + .028, .192), (t + .032, .12)], o, d, 'steel', 24, ang=30)
        M.lathe([(.492, .188), (.515, .176), (.505, .160)], o, d, 'chrome', 24, ang=35)
        M.lathe([(.31, .115), (.315, .001)], o, d, 'nCyan', 20)
        tip(M, -2.17, y, 1.17, .085, d, L=.10, mat='iron')
    M.cyl((-1.42, -.26, 1.07), (-1.42, .26, 1.07), .11, 'chrome', seg=20, bev=.02)
    for y in (-.18, 0, .18): M.lathe([(-.025, .116), (.025, .116)], (-1.42, y, 1.07), (0, 1, 0), 'nCyan', 20)
    M.box((-1.42, 0, .96), (.14, .34, .10), 'iron', .02)
    with M.mirror():
        M.tube([(-1.42, .26, 1.07), (-1.46, .36, 1.14), (-1.56, .44, 1.14)], .028, 'black', 8, 5)
        M.tube([(-1.30, .14, 1.12), (-1.00, .30, 1.24), (-.66, .46, 1.255), (-.20, .56, 1.262), (.14, .585, 1.235)], .022, 'black', 8, 5)
        M.tube([(-1.30, .08, 1.11), (-.95, .20, 1.22), (-.55, .30, 1.268), (.05, .36, 1.265)], .014, 'brass', 6, 5)
        for x, z in ((-.66, 1.255), (-.22, 1.262)): M.cyl((x - .04, .51, z), (x + .04, .53, z), .034, 'chrome', seg=10)
        # conduíte lateral com anéis azuis, da caixa de roda dianteira à traseira e até o bocal
        M.tube([(.86, .955, .30), (-.84, .965, .30)], .042, 'iron', 10)
        M.tube([(.80, .992, .30), (-.80, 1.002, .30)], .016, 'nCyan', 8)
        for x in np.linspace(-.76, .76, 7): M.cyl((x - .03, .965, .30), (x + .03, .965, .30), .060, 'chrome', seg=14, bev=.008)
        M.tube([(-1.74, .90, .62), (-1.84, .80, .92), (-1.72, .66, 1.08), (-1.60, .58, 1.10)], .026, 'black', 8, 6)
        M.tube([(1.78, .93, .60), (1.02, .945, .72), (.92, .93, .76)], .014, 'nCyan', 6, 4)
    for y in (-.30, .30): M.tube([(-2.12, y, .46), (-2.16, y * .5, .54), (-2.14, 0, .56)], .014, 'black', 6, 5)
    return k, c
