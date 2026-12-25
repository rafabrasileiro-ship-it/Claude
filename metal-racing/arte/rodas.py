"""Rodas: pneu com ombro, sulcos e (se for o caso) cravos; aros de vários estilos. A roda é modelada com o eixo em y e a face para fora em +y."""
from molde import *

def _ring(M, r0, r1, y0, y1, mat, seg=28): M.lathe([(y0, r0), (y1, r1)], (0, 0, 0), np.stack([[1, 0, 0], [0, 0, -1], [0, 1, 0]], 1).astype(float), mat, seg)

AX = np.array([[1., 0, 0], [0, 0, 1.], [0, 1., 0]])      # base com o 3º eixo em y

def tyre(M, r, w, rr, seg=30, tread='rua', mat='tyre', bulge=.035):
    """Pneu centrado na origem; rr = raio do aro."""
    h = w / 2; s = r - rr
    side = [(h * .80, rr - .012), (h * .92, rr + .02), (h * 1.0 + bulge * .4, rr + s * .35), (h * 1.0 + bulge * .3, rr + s * .62), (h * .97, r - s * .16), (h * .86, r - .012)]
    g = min(.016, s * .15)
    if tread == 'rua': mid = [(h * .55, r), (h * .53, r - g), (h * .43, r - g), (h * .41, r), (h * .10, r + .002), (h * .08, r - g), (-h * .08, r - g), (-h * .10, r + .002), (-h * .41, r), (-h * .43, r - g), (-h * .53, r - g), (-h * .55, r)]
    elif tread == 'liso': mid = [(h * .5, r + .001), (0, r + .003), (-h * .5, r + .001)]
    else: mid = [(h * .5, r - g * 1.6), (0, r - g * 1.5), (-h * .5, r - g * 1.6)]
    pr = side + mid + [(-a, b) for a, b in side[::-1]]
    M.lathe([(a, b) for a, b in pr[::-1]], (0, 0, 0), AX, mat, seg, ang=48, wear=0)
    if tread in ('cravo', 'trator', 'mil'):
        n = {'cravo': 22, 'trator': 16, 'mil': 20}[tread]; d = {'cravo': .032, 'trator': .06, 'mil': .035}[tread] * (r / .5) ** .5
        for i in range(n):
            a = 2 * pi * i / n
            for sg in (-1, 1):
                b = a + (pi / n if sg > 0 else 0)
                if tread == 'cravo' and Q < .8: pieces = [(sg * h * .56, w * .5, 2 * pi * r / n * .50, 0)]
                elif tread == 'cravo': pieces = [(sg * h * .70, w * .30, 2 * pi * r / n * .52, 0), (sg * h * .18, w * .26, 2 * pi * r / n * .42, sg * .25)]
                elif tread == 'mil': pieces = [(sg * h * .56, w * .50, 2 * pi * r / n * .46, sg * .30)]
                else: pieces = [(sg * h * .50, w * .56, 2 * pi * r / n * .32, sg * .60)]
                for y, ly, lx, tw in pieces:
                    c, q = math.cos(b), math.sin(b)
                    with M.at(c * (r - .004), y, q * (r - .004), 0, -b + pi / 2, 0):
                        M.box((0, 0, d * .35 - .01), (lx, ly, d + .02), mat, bev=.0, top=(.82, .92), r=(0, 0, tw), wear=0, ang=30)

def rim(M, r, w, style, mat='steel', seg=28, out=0.):
    """Aro de raio r e largura w; face para +y."""
    h = w / 2; lip = min(.03, r * .09)
    dish = {'esporte': .05, 'aco': .10, 'classico': .07, 'cal': .03, 'cruz': .09, 'caminhao': .16, 'mil': .10, 'cinco': .05, 'beadlock': .10, 'disco': .02, 'jato': .02, 'raiado': .05, 'anos30': .06}[style] * (r / .25)
    fy = h * .80 - dish; yb = min(-h * .55, fy - .035); mb = 'gasket' if style in ('esporte', 'cinco', 'classico', 'cruz') else mat
    # borda e tambor
    M.lathe([(h * .78, r * 1.03), (h * .84, r * .985), (h * .80, r * .93), (h * .62, r * .895), (min(fy, h * .5) - .03, r * .86), (yb, r * .86)], (0, 0, 0), AX, mat, seg, ang=35, wear=.5, mats=[mat, mat, mat, mat, 'iron'])
    M.lathe([(yb, .001), (yb, r * .87), (min(-h * .80, yb - .01), r * .90), (-h * .78, r * 1.03)], (0, 0, 0), AX, 'iron', max(16, seg - 8), ang=35, wear=0)
    def disc(y, r0, r1, m, th=0): M.lathe([(y + th, r0), (y, r1)], (0, 0, 0), AX, m, seg, ang=30)
    def hub(y, rh, m, bolts=5, rb=.55, cap=True):
        M.lathe([(y - .01, rh), (y + .018, rh * .92), (y + .03, rh * .55), (y + .034, .001)] if cap else [(y - .01, rh), (y + .01, rh * .95), (y + .01, .001)], (0, 0, 0), AX, m, 16, ang=35, wear=.3)
    if style in ('esporte', 'cinco', 'classico', 'cruz'):
        M.lathe([(-.02, r * .86), (-.02, .001)], (0, 0, 0), AX, 'gasket', 20, ang=30)                                # fundo escuro
        M.lathe([(-.005, r * .62), (.012, r * .60), (.012, r * .22)], (0, 0, 0), AX, 'steel', 24, ang=30, wear=0)     # disco de freio
        n = {'esporte': 10, 'cinco': 5, 'classico': 5, 'cruz': 4}[style]
        for i in range(n):
            a = 2 * pi * i / n + pi / 2; wi, wo = {'esporte': (.045, .035), 'cinco': (.11, .075), 'classico': (.085, .105), 'cruz': (.12, .09)}[style]; k = r / .25
            with M.at(ry=-a):
                P = []; r0, r1 = r * .16, r * .90
                for t, wd, th, dy in ((0, wi, .030, .0), (.35, wi * .92, .028, .012), (.75, wo, .024, .006), (1, wo * 1.15, .022, -.012 if style != 'cruz' else 0)):
                    x = r0 + (r1 - r0) * t; ww = wd * k / 2; tt = th * k; y = fy + dy * k
                    P.append([(x, y - tt, -ww), (x, y - tt, ww), (x, y, ww * .72), (x, y + .006 * k, 0), (x, y, -ww * .72)])
                M.loft(P, mat, cap=(0, 0), ang=28, wear=.8)
        M.lathe([(fy - .035, r * .27), (fy + .002, r * .26), (fy + .010, r * .20), (fy + .004, r * .13), (fy + .012, r * .11), (fy + .014, .001)], (0, 0, 0), AX, mat, 20, ang=30, wear=.4)
        for i in range(5 if Q > .8 else 0): a = 2 * pi * i / 5 + .3; M.cyl((math.cos(a) * r * .19, fy, math.sin(a) * r * .19), (math.cos(a) * r * .19, fy + .014, math.sin(a) * r * .19), r * .028, 'chrome', seg=6, cap=(0, 1))
    elif style in ('aco', 'caminhao', 'mil', 'beadlock'):
        rf = r * .84; hubr = r * {'aco': .34, 'caminhao': .42, 'mil': .40, 'beadlock': .36}[style]
        M.lathe([(fy - .01, r * .89), (fy + .004, rf * .97), (fy + .020, rf * .86), (fy + .010, rf * .62), (fy + .045, hubr * 1.12), (fy + .045, hubr * .5)], (0, 0, 0), AX, mat, seg, ang=40, wear=.4)
        nh = {'aco': 8, 'caminhao': 10, 'mil': 8, 'beadlock': 8}[style]
        for i in range(nh):                                                                                         # janelas de ventilação
            a = 2 * pi * i / nh; c, q = math.cos(a), math.sin(a); rm = rf * .76
            M.cyl((c * rm, fy + .013, q * rm), (c * rm, fy + .024, q * rm), rf * (.105 if style != 'caminhao' else .085), 'gasket', seg=10, cap=(0, 1), wear=0)
        if style == 'caminhao':
            M.lathe([(fy + .04, hubr * .62), (fy + .13, hubr * .58), (fy + .16, hubr * .42), (fy + .16, .001)], (0, 0, 0), AX, 'chrome' if mat == 'chrome' else mat, 16, ang=30)
        elif style == 'mil':
            M.lathe([(fy + .04, hubr * .70), (fy + .10, hubr * .64), (fy + .12, hubr * .40), (fy + .12, .001)], (0, 0, 0), AX, mat, 14, ang=30)
        else: M.lathe([(fy + .04, hubr * .52), (fy + .07, hubr * .46), (fy + .08, .001)], (0, 0, 0), AX, 'chrome' if style == 'aco' else 'iron', 14, ang=35)
        nb = {'aco': 5, 'caminhao': 10, 'mil': 8, 'beadlock': 6}[style]
        for i in range(nb if Q > .8 else 0): a = 2 * pi * i / nb + .2; rm = hubr * .82; M.cyl((math.cos(a) * rm, fy + .04, math.sin(a) * rm), (math.cos(a) * rm, fy + .068, math.sin(a) * rm), r * .045, 'steel', seg=6, cap=(0, 1))
        if style == 'beadlock':
            M.lathe([(h * .80, r * 1.03), (h * .92, r * 1.02), (h * .92, r * .90), (h * .82, r * .88)], (0, 0, 0), AX, 'steel', seg, ang=30, wear=.6)
            for i in range(16 if Q > .8 else 0): a = 2 * pi * i / 16; M.cyl((math.cos(a) * r * .96, h * .91, math.sin(a) * r * .96), (math.cos(a) * r * .96, h * .95, math.sin(a) * r * .96), r * .03, 'iron', seg=6, cap=(0, 1))
    elif style == 'cal':       # calota lisa cromada (clássicos)
        M.lathe([(fy - .025, r * .89), (fy - .01, r * .84), (fy + .02, r * .70), (fy + .012, r * .60), (fy + .035, r * .52), (fy + .06, r * .30), (fy + .066, .001)], (0, 0, 0), AX, 'chrome', seg, ang=35, wear=0)
        for i in range(14): a = 2 * pi * i / 14; M.box((math.cos(a) * r * .72, fy + .012, math.sin(a) * r * .72), (.05 * r / .25, .012, .012), 'gasket', 0, r=(0, -a, 0))
    elif style == 'anos30':    # roda de aço pintada, friso cromado e calota abaulada (carros dos anos 30)
        M.lathe([(fy - .02, r * .89), (fy + .004, r * .82), (fy + .010, r * .50)], (0, 0, 0), AX, mat, seg, ang=35, wear=.2)
        M.lathe([(fy - .004, r * .76), (fy + .022, r * .72), (fy + .022, r * .68), (fy - .004, r * .64)], (0, 0, 0), AX, 'chrome', seg, ang=35, wear=0)
        M.lathe([(fy - .004, r * .52), (fy + .030, r * .47), (fy + .052, r * .34), (fy + .068, r * .16), (fy + .070, .001)], (0, 0, 0), AX, 'chrome', seg, ang=45, wear=0)
    elif style in ('disco', 'jato'):
        M.lathe([(fy, r * .86), (fy + .012, r * .5), (fy + .03, r * .3), (fy + .034, .001)], (0, 0, 0), AX, mat, seg, ang=35)
    elif style == 'raiado':
        M.lathe([(-.02, r * .86), (-.02, .001)], (0, 0, 0), AX, 'gasket', 20, ang=30); hub(fy, r * .2, 'chrome')
        for i in range(20): a = 2 * pi * i / 20; M.cyl((math.cos(a) * r * .15, fy, math.sin(a) * r * .15), (math.cos(a) * r * .9, fy - .01, math.sin(a) * r * .9), .008, 'chrome', seg=4, cap=(0, 0))

def faixa_branca(M, r, w, rr, seg=30):
    """Banda lateral branca dos dois flancos, um pouco à frente do pneu. Os triângulos dela encostam no raio do aro, então o separa.py a
    deixa junto do aro: continua no lugar quando o jogador troca o tipo de pneu."""
    y = w / 2 + .012; r0 = rr * 1.035; r1 = rr + (r - rr) * .58
    M.lathe([(y - .02, r1 + .007), (y, r1), (y, r0), (y - .02, r0 - .004)], (0, 0, 0), AX, 'white', seg, ang=30, wear=0)
    M.lathe([(.02 - y, r0 - .004), (-y, r0), (-y, r1), (.02 - y, r1 + .007)], (0, 0, 0), AX, 'white', seg, ang=30, wear=0)

def wheel(M, x, y, z, r, w, style='esporte', tread='rua', rr=None, steer=False, mrim='steel', seg=30, dual=False, well=1.0, k=1.0, spin=1, faixa=False):
    """Par de rodas (direita e esquerda) no eixo x. y = centro da roda. Cada roda é um nó próprio."""
    rr = r * .64 if rr is None else rr
    for sg in (1, -1):
        with M.node(1, x, sg * y, z, r, 1 if steer else 0, sg, spin, k):
            o = M.free; M.free = int(well * 255)
            with M.at(x, sg * y, z, 0, 0, 0 if sg > 0 else pi):
                tyre(M, r, w, rr, seg, tread, bulge=.012 if faixa else .035); rim(M, rr, w * .96, style, mrim, seg)
                if faixa: faixa_branca(M, r, w, rr, seg)
                if dual:
                    with M.at(0, -w * 1.12, 0): tyre(M, r, w, rr, max(18, seg - 8), tread if tread == 'rua' else 'liso'); M.lathe([(-w * .36, .001), (-w * .36, rr * .90), (-w * .43, rr * 1.03), (w * .43, rr * 1.03), (w * .36, rr * .90), (w * .36, .001)], (0, 0, 0), AX, 'iron', 16, ang=35, wear=0)      # pneu de dentro com o seu aro
            M.free = o
