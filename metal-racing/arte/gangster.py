"""Bootlegger: sedã original dos anos 30, preto, de capô longo, para-lamas soltos, estribos, estepe atrás e pneus de faixa branca."""
from carros import *
from rodas import faixa_branca, tyre, rim

AXG = (-1.36, 1.50)                      # eixos
RW, TW, YW = .45, .19, .83               # raio e largura do pneu, posição lateral das rodas
# para-lamas: perfil (x, z) da frente para trás; o da frente termina no estribo e o de trás começa nele
PF = [(2.10, .50), (2.07, .70), (1.96, .90), (1.75, 1.02), (1.50, 1.06), (1.24, 1.01), (1.06, .87), (.94, .68), (.84, .50), (.72, .405), (.58, .385)]
PT = [(-.58, .385), (-.72, .41), (-.84, .60), (-.97, .87), (-1.16, 1.02), (-1.38, 1.06), (-1.62, 1.01), (-1.84, .86), (-1.97, .66), (-2.01, .48)]

def paralama(M, path, yin=.60, yout=1.035, esp=.040, coroa=.055, mat='paint'):
    """Para-lama fechado (sem faces abertas): seção abaulada com borda enrolada, varrida pelo perfil."""
    P = crom([(x, 0, z) for x, z in path], 5); n = len(P); R = []
    for i in range(n):
        t = P[min(n - 1, i + 1)] - P[max(0, i - 1)]; t /= np.linalg.norm(t); o = np.array((t[2], 0, -t[0])); u = i / (n - 1)
        ye = yout - .10 * max(0., 1 - u / .22) ** 2 - .05 * max(0., (u - .85) / .15) ** 2      # pontas mais estreitas
        ys = np.linspace(yin, ye, 9); c = (yin + ye) / 2; h = (ye - yin) / 2
        d = [coroa * (1 - ((y - c) / h) ** 2) for y in ys]
        sec = [(y, a) for y, a in zip(ys, d)] + [(ye + .020, -.012), (ye + .016, -esp - .012)] + [(y, a - esp) for y, a in zip(ys[::-1], d[::-1])]
        R.append([tuple(P[i] + o * a + (0, y, 0)) for y, a in sec])
    M.loft(R, mat, cap=(1, 1), ang=50, wear=.15)

def alto(path, x):
    """Altura do perfil do para-lama em x."""
    P = sorted(path); return float(np.interp(x, [p[0] for p in P], [p[1] for p in P]))

def gangster(M):
    # ---- chassi, eixos e molas
    M.box((0, 0, .40), (3.65, .86, .08), 'iron', .012)
    with M.mirror():
        M.box((.05, .47, .40), (4.10, .07, .11), 'black', .016)
        for x in AXG:
            M.tube([(x - .34, .60, .47), (x - .16, .60, .415), (x, .60, .40), (x + .16, .60, .415), (x + .34, .60, .47)], .018, 'iron', 6)
    for x in AXG: M.cyl((x, -.80, RW), (x, .80, RW), .038, 'iron', seg=10)
    M.cyl((AXG[0], -.13, RW), (AXG[0], .13, RW), .12, 'iron', seg=16, bev=.03)        # diferencial
    # ---- carroceria (cofre dos passageiros), capô e cabine
    k = body(-1.86, .68, [(-1.86, .98), (-1.6, 1.045), (.4, 1.065), (.68, 1.065)], [(-1.86, .93), (-1.4, .975), (.68, .985)], [(-1.86, .58), (-1.3, .70), (.1, .715), (.55, .67), (.68, .52)],
             [(-1.86, .74), (.68, .74)], [(-1.86, .62), (-1.3, .755), (.1, .76), (.55, .70), (.68, .53)], [(-1.86, .53), (-1.55, .44), (.68, .44)], [(-1.86, .50), (-1.4, .58), (.45, .58), (.68, .46)],
             rn=(.30, .10), p=(3.4, 4), n=44, crown=.70, hw=.82, rs=.05, rc=.10)
    hd = body(.62, 1.80, [(.62, 1.072), (1.2, 1.060), (1.80, 1.040)], [(.62, .990), (1.80, .962)], [(.62, .452), (1.2, .405), (1.80, .350)],
              [(.62, .74), (1.80, .74)], [(.62, .470), (1.80, .362)], [(.62, .47), (1.80, .50)], [(.62, .43), (1.80, .33)], rn=(.02, .02), p=(4, 4), n=30, crown=.75, hw=.80, rs=.07, rc=.13)
    c = cabin(.93, 1.74, [(.93, -1.70), (1.35, -1.70), (1.74, -1.55)], [(.93, .565), (1.74, .455)], [(.93, .690), (1.35, .682), (1.74, .622)], rc=.15, bow=(.05, .07), crown=.055, re=.09, barrel=.015, n=9, dome=5)
    k.add(M, wear=.15); hd.add(M, wear=.15); c.add(M, wear=.15)
    c.patch(M, '+z', [(-1.36, -.45), (.24, -.45), (.24, .45), (-1.36, .45)], 'gasket', .014, .008, .05, r=.14)      # miolo do teto em lona
    # ---- para-lamas, saias da frente e estribos
    with M.mirror():
        paralama(M, PF); paralama(M, PT)
        R = []
        for x in (.78, .94, 1.10, 1.30, 1.50, 1.70, 1.90, 2.02):
            z = alto(PF, x) - .02; R.append([(x, .30, .50), (x, .63, z), (x, .63, z - .05), (x, .30, .45)])
        M.loft(R, 'black', cap=(1, 1), ang=30, wear=.1)
        M.box((0, .87, .362), (1.30, .345, .050), 'black', .012)
        M.box((0, .875, .389), (1.20, .26, .008), 'gasket', .002)
        for y in (.79, .875, .96): M.box((0, y, .395), (1.20, .014, .008), 'chrome', .002)
        M.box((0, .60, .42), (1.40, .10, .10), 'black', .02)        # soleira até o estribo
    M.box((1.92, 0, .47), (.20, 1.20, .055), 'black', .012)          # bandeja sob a grade
    # ---- radiador: moldura cromada em arco, fundo escuro, barras e tampa com asa
    arc = [(-.355, .48), (.355, .48), (.368, .90), (.335, 1.040), (.20, 1.095), (0, 1.110), (-.20, 1.095), (-.335, 1.040), (-.368, .90)]
    M.prism(arc, 'yz', 1.765, 1.865, 'steel', .016, r=.03)
    M.tube([(1.868, y * .96, .48 + (z - .48) * .975) for y, z in arc + arc[:1]], .016, 'chrome', 8, 3)      # friso da moldura
    M.prism([(y * .84, .53 + (z - .48) * .86) for y, z in arc], 'yz', 1.855, 1.874, 'gasket', r=.02)
    for i in range(13):
        y = -.270 + .045 * i; top = 1.008 - .10 * (y / .30) ** 2
        M.box((1.877, y, (.555 + top) / 2), (.010, .015, top - .555), 'chrome', .003)
    M.box((1.884, 0, .785), (.012, .026, .50), 'chrome', .004)
    M.lathe([(-.01, .030), (.020, .028), (.028, .016), (.030, .001)], (1.815, 0, 1.108), (0, 0, 1), 'chrome', 14, ang=35)
    M.prism([(1.745, 1.140), (1.855, 1.130), (1.885, 1.146), (1.80, 1.158), (1.70, 1.205), (1.745, 1.160)], 'xz', -.007, .007, 'chrome')
    # ---- faróis, lanternas laterais e buzina
    for s in (1, -1):
        M.tube([(1.72, s * .36, .80), (1.80, s * .47, .87), (1.81, s * .515, .95)], .022, 'chrome', 8)
        M.lathe([(-.17, .001), (-.14, .050), (-.07, .092), (.01, .108), (.045, .108)], (1.83, s * .525, 1.015), (1, 0, 0), 'chrome', 20, ang=40)
        lamp(M, (1.885, s * .525, 1.015), .098, (1, 0, 0), 'chrome')
        lamp(M, (.640, s * .665, 1.035), .040, (1, 0, 0), 'chrome', 'amber', depth=.04)
        M.lathe([(-.09, .001), (-.07, .030), (0, .036), (.02, .001)], (.625, s * .665, 1.035), (1, 0, 0), 'chrome', 12)
    M.lathe([(-.15, .001), (-.14, .018), (0, .026), (.085, .048), (.10, .070), (.092, .068), (.055, .018), (.05, .001)], (1.93, .46, .66), (1, 0, 0), 'chrome', 18, ang=40)
    M.tube([(1.79, .45, .66), (1.86, .46, .66)], .012, 'iron', 6)
    # ---- vidros
    for P in ([(-.27, 1.17), (.355, 1.17), (.315, 1.615), (-.27, 1.615)], [(-1.01, 1.17), (-.41, 1.17), (-.41, 1.615), (-1.01, 1.615)], [(-1.45, 1.19), (-1.13, 1.17), (-1.13, 1.58), (-1.40, 1.55)]):
        glass(M, c, '+y', P, True, .05, 'chrome', .020)
    for s in (1, -1): glass(M, c, '+x', [(s * .026, 1.155), (s * .565, 1.160), (s * .530, 1.595), (s * .026, 1.600)][::s], r=.04, frame='chrome', grow=.020)
    glass(M, c, '-x', [(-.33, 1.31), (.33, 1.31), (.31, 1.555), (-.31, 1.555)], r=.09, frame='chrome')
    wipers(M, c, 1.19, ys=((-.42, -.09), (.10, .43)), dz=.04)
    # ---- viseira sobre o para-brisa
    R = []
    for y in np.linspace(-.615, .615, 11):
        x = .462 - .075 * (y / .63) ** 2
        R.append([(x - .03, y, 1.705), (x + .135, y, 1.655), (x + .135, y, 1.638), (x - .03, y, 1.668)])
    M.loft(R, 'paint', cap=(1, 1), ang=40, wear=.1)
    # ---- retrovisores redondos nas colunas
    with M.mirror():
        M.tube([(.52, .665, 1.22), (.56, .73, 1.25), (.56, .775, 1.31)], .012, 'chrome', 6)
        M.ball((.56, .78, 1.335), .058, 'chrome', 14, 8, k=(.55, 1, 1))
    # ---- portas (suicidas), dobradiças, maçanetas e frisos
    k.line(M, '+y', [(.47, 1.00), (.47, .50), (-.33, .50), (-.33, 1.00)], .011, 'gasket', .004, both=True)
    k.line(M, '+y', [(-.355, 1.00), (-.355, .50), (-.93, .50), (-1.05, .72), (-1.075, 1.00)], .011, 'gasket', .004, both=True)
    c.line(M, '+y', [(.425, 1.02), (.375, 1.66), (-.33, 1.66), (-.33, 1.02)], .011, 'gasket', .004, both=True)
    c.line(M, '+y', [(-.355, 1.02), (-.355, 1.66), (-1.075, 1.66), (-1.075, 1.02)], .011, 'gasket', .004, both=True)
    handle(M, k, -.25, .925, 'chrome', .10); handle(M, k, -.44, .925, 'chrome', .10)
    for x in (.44, -1.05):
        for z in (.66, .90):
            q = k.hit('+y', x, z)
            if q is not None:
                with M.mirror(): M.box(q[0] + np.array([0, .008, 0]), (.035, .022, .065), 'chrome', .006, wear=.1)
    k.line(M, '+y', [(-1.74, .990), (.66, .990)], .018, 'chrome', .007, both=True)
    hd.line(M, '+y', [(.63, .945), (1.79, .918)], .016, 'chrome', .007, both=True)
    hd.line(M, '+z', [(.64, 0), (1.77, 0)], .016, 'chrome', .006)
    for x in np.arange(.80, 1.64, .072): hd.line(M, '+y', [(x, .630), (x + .028, .875)], .024, 'gasket', .005, both=True)      # venezianas do capô
    k.line(M, '-x', [(-.45, .62), (.45, .62)], .014, 'chrome', .006)
    # ---- para-choques de duas lâminas, com garras
    for s, x in ((1, 2.175), (-1, -2.155)):
        for z, r in ((.470, .028), (.575, .021)):
            M.tube([(x - s * .14, -.95, z), (x - s * .035, -.88, z), (x, -.62, z), (x + s * .008, 0, z), (x, .62, z), (x - s * .035, .88, z), (x - s * .14, .95, z)], r, 'chrome', 10)
        for y in (.34, -.34):
            M.box((x + s * .022, y, .52), (.045, .055, .185), 'chrome', .016)
            M.box((x - s * .16, y * 1.3, .44), (.34, .05, .05), 'iron', .008)
    M.box((-2.195, 0, .522), (.010, .34, .115), 'white', .003, wear=.2); M.box((-2.202, 0, .522), (.008, .29, .065), 'black', .002, wear=0)      # placa
    # ---- estepe atrás, com a mesma faixa branca
    M.box((-1.875, 0, .83), (.14, .18, .18), 'iron', .02)
    with M.at(-1.985, 0, .83, 0, 0, pi / 2):
        rr = .40 * .58; tyre(M, .40, .17, rr, 30, 'rua', bulge=.012); rim(M, rr, .165, 'anos30', 'black'); faixa_branca(M, .40, .17, rr, 30)
    # ---- lanternas traseiras, escapamento
    for s in (1, -1):
        M.tube([(-1.84, s * .86, .82), (-1.95, s * .86, .80)], .020, 'iron', 6)
        lamp(M, (-1.985, s * .86, .80), .052, (-1, 0, 0), 'chrome', 'tail', depth=.04)
        M.lathe([(-.07, .001), (-.06, .040), (0, .050), (.01, .001)], (-1.975, s * .86, .80), (-1, 0, 0), 'chrome', 14)
    M.tube([(-1.45, -.33, .37), (-1.80, -.45, .34), (-2.07, -.45, .325)], .033, 'iron', 8)
    tip(M, -2.12, -.45, .325, .036)
    # ---- rodas
    for i, x in enumerate(AXG):
        wheel(M, x, YW, RW, RW, TW, 'anos30', 'rua', rr=RW * .58, steer=i == 1, mrim='black', faixa=True)
