# As outras cinco peças da oficina (o motor tem arquivo próprio): uma foto diferente para cada nível.
#   turbo: garrafas de nitro    pneus: rodas    lancador: do para-choque de mola ao canhão magnético
#   ima: do ímã de ferradura ao anel supercondutor    blindagem: do quebra-mato ao escudo de titânio
#
#   python arte/pecas.py [peça ...]     grava tex/peca_<peça>_<nível>.webp      (NIVEIS=1,3 só alguns)

import sys
import time

from kit_motor import *  # noqa
from kit_carro import _co
from kit import _mat
from carros import palavra
import foto_motor

material('nitro', '#0b57e6', .25, .26, 0, 0, 1)
material('nitro_dourado', '#d99a2b', .9, .22, 0, 0, 1)
material('borracha_verm', '#d11f2a', 0, .55)
material('titanio', '#9aa2ad', .95, .30, 0, 0, .4)
material('luz_azul', '#1690ff', 0, .4, .55)


P = lambda *a: [parafusos(*a)]


def espiral(a, b, r, fio, voltas, mat):
    """Mola bem redonda, só para as fotos."""
    n = int(voltas * 28); return cano([(a[0] + math.cos(2 * PI * voltas * i / n) * r, a[1] + math.sin(2 * PI * voltas * i / n) * r, a[2] + (b[2] - a[2]) * i / n) for i in range(n + 1)], fio, mat, 14, .012)


def troca(obs, mapa):
    for o in lista(obs):
        for i, m in enumerate(o.data.materials):
            if m and m.name in mapa:
                o.data.materials[i] = _mat(mapa[m.name])
    return obs


def garrafa(p, r, h, cor='nitro', relogio=True, nome='NITRO'):
    x, y, z = p; c = giro([(.004, 0), (r * .86, 0), (r, r * .14), (r, h * .76), (r * .93, h * .84), (r * .66, h * .92), (r * .30, h * .96), (r * .30, h)], 'y', (x, y, z), cor, 40); c = suaviza(c, 50)
    t = arvore(c); o = [c] + palavra(t, nome, r * .62, (x, y + h * .40, z + 1), (0, 1, 0), (-1, 0, 0), 'branco', 'shrikhand', 1.0, .0015)
    o += [giro([(r * 1.004, h * q), (r * 1.012, h * q + .002), (r * 1.012, h * q + r * .09), (r * 1.004, h * q + r * .09 + .002)], 'y', (x, y, z), 'branco', 40, tampa=False) for q in (.085, .72)]
    o += [cilindro((x, y + h + r * .10, z), r * .24, r * .30, 'y', 'latao', 6), cilindro((x + r * .42, y + h + r * .10, z), r * .11, r * .5, 'x', 'latao', 12), cilindro((x, y + h + r * .38, z), r * .09, r * .36, 'y', 'latao', 12)]
    o += [toro((x, y + h + r * .56, z), 'y', r * .34, r * .07, 'vermelho', 24, 8)] + [cilindro((x, y + h + r * .56, z), r * .045, r * .66, e, 'vermelho', 8) for e in 'xz']
    if relogio:
        o += [cilindro((x - r * .30, y + h + r * .12, z + r * .10), r * .08, r * .34, 'x', 'latao', 10), cilindro((x - r * .56, y + h + r * .16, z + r * .14), r * .32, r * .16, 'z', 'cromo', 28, b=.004), cilindro((x - r * .56, y + h + r * .16, z + r * .225), r * .27, .003, 'z', 'branco', 28), gira(caixa(x - r * .56, y + h + r * .22, z + r * .238, r * .035, r * .22, .002, 'vermelho'), 'z', -.7, (x - r * .56, y + h + r * .16, z))]
    return o


def cinta(p, r, y, larg=.03, mat='inox'):
    return giro([(r * 1.006, y - larg / 2), (r * 1.035, y - larg / 2), (r * 1.035, y + larg / 2), (r * 1.006, y + larg / 2)], 'y', p, mat, 40, tampa=False)


def turbo_(nv):
    if nv == 1:
        return gira(garrafa((0, 0, 0), .10, .36, relogio=False), 'z', -.10)
    if nv == 2:
        return garrafa((0, 0, 0), .13, .56) + [cano([(.10, .59, 0), (.19, .60, .02), (.24, .48, .06), (.23, .22, .10), (.20, .06, .16), (.30, .03, .22)], .014, 'inox', 10), cinta((0, 0, 0), .13, .355, .035)]
    if nv in (3, 4):
        n = nv - 1; e = .27; xs = [(i - (n - 1) / 2) * e for i in range(n)]; r, h = .118, .54; o = []
        for i, x in enumerate(xs):
            o += garrafa((x, .03, 0), r, h, relogio=i == 0) + [cinta((x, .03, 0), r, .095, .028, 'preto'), cinta((x, .03, 0), r, .365, .028, 'preto')]
        L = n * e; o += [bisel(caixa(0, .015, 0, L + .06, .03, .30, 'aco'), .006, 2), bisel(caixa(0, .25, -.135, L + .02, .40, .02, 'alu_escuro'), .004, 1)]
        cor = 'silicone_verm' if nv == 4 else 'inox'; y = .03 + h + .012
        o += [cano([(x + .06, y, 0), (x + .11, y + .03, .01), (x + .125, y + .10, .0), (x * .4, y + .20, -.02)], .013, cor, 10) for x in xs] + [bisel(caixa(0, y + .20, -.02, .22, .06, .07, 'aluminio'), .008, 2), cilindro((0, y + .25, -.02), .03, .05, 'y', 'vermelho', 18, b=.004)]
        return o
    o = [bisel(caixa(0, .02, 0, .74, .04, .34, 'carbono'), .01, 2)]
    for s in (1, -1):
        o += garrafa((s * .255, .04, 0), .095, .46, 'nitro_dourado', False) + [cinta((s * .255, .04, 0), .095, .30, .03, 'preto'), cano([(s * .20, .515, 0), (s * .15, .55, .01), (s * .10, .62, 0), (s * .05, .66, 0)], .013, 'inox', 10)]
    o += [cilindro((0, .30, 0), .085, .44, 'y', 'luz_azul', 32)] + [giro([(.09, y), (.115, y), (.115, y + .035), (.09, y + .035)], 'y', (0, 0, 0), 'ouro', 40, tampa=False) for y in (.08, .28, .48)]
    o += [cilindro((math.sin(a) * .108, .30, math.cos(a) * .108), .009, .44, 'y', 'ouro', 8) for a in np.arange(6) * PI / 3 + .3] + [giro([(.12, .52), (.12, .57), (.06, .62), (.06, .68), (.10, .76), (.085, .76), (.045, .68)], 'y', (0, 0, 0), ['ouro', 'ouro', 'cromo', 'tit_azul', 'interno', 'chama_azul'], 36, tampa=False)]
    return o


def pneus_(nv):
    r, w, a = .44, .30, .29; est, tipo, letra, cor, mapa = {
        1: ('besouro', 'rua', None, 'letra', {'aro_branco': 'aco', 'friso': 'aco'}), 2: ('canhao', 'rua', 'AUTOBOL SPORT', 'letra', {}), 3: ('foguete', 'liso', 'SEMI SLICK', 'branco', {'aro': 'vermelho'}),
        4: ('flecha', 'liso', 'SLICK PRO', 'amarelo', {'aro_esc': 'ouro', 'aro': 'ouro'}), 5: ('gatuno', 'liso', 'GRUDA TUDO', 'ciano', {'luz': 'ciano', 'aro_esc': 'preto'})}[nv]
    o = aro(a, w, est, 1) + pneu(r, w, a, tipo, 1, letra, cor) + freio(a, w, 1, {5: 'ciano', 4: 'amarelo'}.get(nv, 'pinca')); troca(o, mapa)
    if nv == 5:
        o += [toro((w / 2 * .93, 0, 0), 'x', a * 1.05, .007, 'ciano', 56, 8)]
    return move(o, 0, r, 0)


def batente(z, w, h, mat='borracha_verm', e=.07, listras=False):
    o = [bisel(caixa(0, .22, z, w, h, e, mat), .025, 3)]
    if listras:
        o += [bisel(caixa(0, .22, z + e / 2 + .004, w * .92, h * .80, .012, 'amarelo'), .004, 1)] + [folha for k in range(-3, 4) for folha in [recorta([(k * .10 - .02, -.5), (k * .10 + .03, -.5), (k * .10 + .19, .5), (k * .10 + .14, .5)], w * .92, h * .80, z + e / 2 + .010)] if folha]
    return o


def aparado(q, w, h):
    """Polígono cortado num retângulo w × h centrado na origem."""
    def corta(p, eixo, lim, s):
        r = []
        for i in range(len(p)):
            a, b = p[i], p[(i + 1) % len(p)]; da, db = s * (lim - a[eixo]), s * (lim - b[eixo])
            if da >= 0:
                r.append(a)
            if da * db < 0:
                t = da / (da - db); r.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        return r
    for e, lim in ((0, w / 2), (1, h / 2)):
        q = corta(corta(q, e, lim, 1), e, -lim, -1) if q else q
    return q


def recorta(q, w, h, z):
    """Faixa inclinada, no plano xy, centrada em y = .22."""
    q = aparado(q, w, h); return prisma([(x, y + .22) for x, y in q], 'z', z - .002, z + .002, 'preto') if len(q) > 2 else None


def lancador_(nv):
    tras = [bisel(caixa(0, .22, -.30, .46, .40, .035, 'aco'), .008, 2)] + P([(x, y, -.28) for x in (-.19, .19) for y in (.06, .38)], (0, 0, 1), .017, .014, 'cromo')
    if nv == 1:
        return tras + [espiral((0, .22, -.28), (0, .22, .12), .085, .014, 6.5, 'aco'), cilindro((0, .22, -.09), .022, .38, 'z', 'cromo', 16)] + batente(.155, .42, .26)
    if nv == 2:
        return tras + [q for s in (1, -1) for q in (espiral((s * .115, .22, -.28), (s * .115, .22, .16), .078, .017, 6, 'amarelo'), cilindro((s * .115, .22, -.07), .030, .42, 'z', 'cromo', 16))] + batente(.20, .52, .30, 'preto', .07, True)
    if nv == 3:
        o = tras + [cilindro((0, .22, -.10), .095, .34, 'z', 'aluminio', 36, b=.006)] + [bisel(caixa(0, .22, z, .24, .24, .05, 'alu_escuro'), .012, 2) for z in (-.25, .075)] + [cilindro((x, y, -.09), .010, .36, 'z', 'inox', 10) for x in (-.10, .10) for y in (.12, .32)]
        o += P([(x, y, .10) for x in (-.10, .10) for y in (.12, .32)], (0, 0, 1), .018, .016, 'cromo') + [cilindro((0, .22, .20), .038, .22, 'z', 'cromo', 24), cilindro((0, .355, -.24), .014, .05, 'y', 'latao', 10), cilindro((0, .355, .07), .014, .05, 'y', 'latao', 10)]
        return o + [cano([(0, .38, -.24), (.02, .45, -.20), (.12, .47, -.10), (.24, .36, -.10), (.30, .12, -.06), (.36, .03, .02)], .015, 'silicone_azul', 10), cano([(0, .38, .07), (.02, .44, .06), (.13, .45, .0), (.25, .34, .0), (.33, .12, .04), (.40, .03, .10)], .015, 'silicone_verm', 10)] + batente(.33, .46, .30, 'borracha_verm', .08) + [escrita('6 BAR', .06, (0, .22, .0), (1, 0, 0), (0, 1, 0), 'preto')]
    R = .15; o = []; cor = 'ferro' if nv == 4 else 'carbono'; Y = .30
    o += [giro([(.004, -.44), (.07, -.44), (.10, -.40), (R * 1.12, -.36), (R * 1.16, -.20), (R * 1.02, -.12), (R, .24), (R * 1.14, .27), (R * 1.16, .36), (R * 1.02, .38), (R * .84, .38), (R * .80, .10), (.004, .10)], 'z', (0, Y, 0), [cor] * 9 + ['cromo' if nv == 4 else 'ouro'] + ['interno'] * 2, 44)]
    o += [giro([(R * 1.02, z), (R * 1.09, z), (R * 1.09, z + .035), (R * 1.02, z + .035)], 'z', (0, Y, 0), 'cromo' if nv == 4 else 'ouro', 44, tampa=False) for z in (-.10, .20)]
    if nv == 4:
        o = gira(o, 'x', -.22, (0, Y, 0)); o += [bisel(prisma([(-.36, 0), (.30, 0), (.22, .10), (.10, .30), (.02, .36), (-.08, .30), (-.30, .12)][::-1], 'x', s * .19 - .02, s * .19 + .02, 'vermelho'), .008, 2) for s in (1, -1)] + [cilindro((s * .20, Y, 0), .055, .07, 'x', 'cromo', 24, b=.006) for s in (1, -1)] + [cilindro((s * .20, Y, 0), .030, .08, 'x', 'aco', 6) for s in (1, -1)] + [bisel(caixa(0, .03, -.05, .42, .06, .60, 'aco'), .012, 2)]
        o += [q for q in move(gira(bolinha(0, 0, 0, .115, 2), 'x', .5), 0, Y + .075, .355)] + [cano([(0, Y + .08, -.33), (.0, Y + .16, -.35), (.02, Y + .20, -.39)], .008, 'papel_filtro', 8), para_fora_bola((.025, Y + .215, -.405), .018)]
        return o
    for z in (-.05, .04, .13):
        o += [bobina((0, Y, z), 'z', R * 1.05, .075, 5, 'cobre', 'preto', 36)]
    o += [toro((0, Y, z), 'z', R * 1.18, .010, 'ciano', 48, 8) for z in (-.005, .085, .175, .32)] + [bisel(caixa(0, Y - R * 1.22, -.05, .12, .10, .62, 'preto'), .012, 2), bisel(caixa(0, .03, -.05, .46, .06, .58, 'carbono'), .012, 2)] + [bisel(prisma([(-.17, .05), (.17, .05), (.10, .20), (-.10, .20)], 'z', z - .03, z + .03, 'ouro'), .006, 1) for z in (-.28, .17)]
    o += [cano([(s * .10, .08, -.30), (s * .22, .14, -.30), (s * .24, .28, -.22), (s * .17, .36, -.14)], .014, 'cabo_lar', 10) for s in (1, -1)] + move(bolinha(0, 0, 0, .105, 2), 0, Y, .40) + [toro((0, Y, .40), 'z', .150, .006, 'ciano', 40, 8)]
    return o


def para_fora_bola(p, r, mat='brasa'):
    return giro([(.002, -r), (r * .6, -r * .8), (r, 0), (r * .6, r * .8), (.002, r)], 'y', p, mat, 14)


def ferradura(R, r, perna, y0=0.0, cor='vermelho', voltas=0, z=0.0):
    """Ímã em U com as pontas para cima."""
    n = 18; arco = [(-math.cos(PI * i / n) * R, y0 + R + r - math.sin(PI * i / n) * R, z) for i in range(n + 1)]; sobe = lambda x: [(x, y0 + R + r + perna * k / 4, z) for k in range(1, 5)]
    u = sobe(-R)[::-1] + arco + sobe(R); topo = y0 + R + r + perna; ponta = perna * .34
    o = [cano(u, r, cor, 28, .02)] + [cilindro((s * R, topo - ponta / 2 + .004, z), r * 1.03, ponta, 'y', 'aluminio', 32, b=r * .10) for s in (1, -1)]
    if voltas:
        o += [bobina((s * R, y0 + R + r + perna * .30, z), 'y', r * 1.02, perna * .52, voltas, 'cobre', 'preto', 32) for s in (1, -1)]
    return o


def raio(x, y, z, e=.1, mat='luz_azul'):
    return bisel(prisma([(x + a * e, y + b * e) for a, b in ((-.1, 1), (.45, 1), (.15, .25), (.5, .25), (-.35, -1), (-.05, -.1), (-.45, -.1))][::-1], 'z', z - e * .12, z + e * .12, mat), e * .03, 1)


def ima_(nv):
    if nv == 1:
        return ferradura(.13, .055, .16)
    if nv == 2:
        return ferradura(.17, .070, .24, voltas=9) + [cano([(.24, .30, .0), (.32, .28, .02), (.36, .16, .05), (.34, .03, .10), (.44, .015, .14)], .010, 'cabo_verm', 8), cano([(-.24, .30, .0), (-.32, .28, .02), (-.35, .16, .06), (-.30, .03, .14), (-.36, .015, .20)], .010, 'preto', 8)]
    if nv == 3:
        return [q for s in (1, -1) for q in move(ferradura(.12, .055, .20, .05, 'vermelho' if s > 0 else 'azul_motor', 7), s * .21, 0, 0)] + [bisel(caixa(0, .03, 0, .80, .06, .24, 'aco'), .012, 2), raio(0, .30, .02, .13), bisel(caixa(0, .085, .06, .15, .06, .08, 'preto'), .008, 2), caixa(0, .088, .103, .09, .022, .004, 'ciano')]
    if nv == 4:                                                               # prato eletroímã, como o de ferro-velho
        o = [giro([(.004, .30), (.10, .30), (.13, .27), (.30, .22), (.33, .19), (.33, .06), (.31, .03), (.25, .03), (.25, .05), (.12, .05), (.12, .03), (.004, .03)], 'y', (0, 0, 0), ['amarelo', 'amarelo', 'amarelo', 'preto', 'amarelo', 'preto', 'aluminio', 'aluminio', 'cobre', 'aluminio', 'aluminio'], 56)]
        o += [giro([(.332, y), (.345, y), (.345, y + .018), (.332, y + .018)], 'y', (0, 0, 0), 'cobre', 56, tampa=False) for y in (.075, .105, .135, .165)] + P([(math.cos(a) * .22, .252, math.sin(a) * .22) for a in np.arange(8) * PI / 4 + .2], (0, 1, 0), .018, .016, 'cromo')
        o += [cilindro((0, .33, 0), .055, .08, 'y', 'aco', 24, b=.006), toro((0, .43, 0), 'z', .055, .016, 'cromo', 28, 10), cano([(.08, .30, .05), (.16, .36, .06), (.30, .36, .04), (.40, .22, .06), (.42, .04, .14), (.52, .02, .20)], .016, 'cabo_lar', 10)]
        return o + [bisel(caixa(-.16, .262, .14, .12, .05, .08, 'preto'), .008, 2), cilindro((-.18, .292, .14), .012, .012, 'y', 'ciano', 12), cilindro((-.14, .292, .14), .012, .012, 'y', 'brasa', 12)]
    o = [bisel(giro([(.004, 0), (.30, 0), (.30, .05), (.20, .08), (.004, .08)], 'y', (0, 0, 0), 'carbono', 8), .008, 2), cilindro((0, .15, 0), .075, .16, 'y', 'preto', 28, b=.008), toro((0, .46, 0), 'z', .24, .058, 'cromo', 60, 20)]
    o += [toro((0, .46, s * .062), 'z', .24, .012, 'roxo', 60, 10) for s in (1, -1)] + [toro((0, .46, 0), 'z', .182, .008, 'roxo', 56, 8)]
    for a in np.arange(8) * PI / 4 + PI / 8:
        o += gira([bisel(caixa(0, .46 + .24, 0, .075, .150, .150, 'ouro'), .012, 2), caixa(0, .46 + .24, .077, .03, .09, .006, 'preto')], 'z', a, (0, .46, 0))
    return o + [para_fora_bola((0, .46, 0), .045, 'roxo')] + [cano([(s * .10, .10, .05), (s * .22, .12, .10), (s * .30, .22, .06), (s * .27, .33, .0)], .013, 'cabo_lar', 10) for s in (1, -1)]


def placa_curva(cont, esp, mat, z=0.0, curva_=.35, b=.010):
    """Chapa recortada e levemente abaulada para a frente."""
    o = subdivide_xy(cont, z, esp, mat, curva_); return bisel(o, b, 2, 40) if b else o


def subdivide_xy(cont, z, esp, mat, k):
    c = resample(cont, .03, True); f = lambda x, y: z - k * x * x; n = len(c); cx = sum(p[0] for p in c) / n; cy = sum(p[1] for p in c) / n; v = []; an = (1, .75, .5, .25)
    for q in an:
        for lado in (0, 1):
            v += [(cx + (x - cx) * q, cy + (y - cy) * q, f(cx + (x - cx) * q, 0) + (esp if lado else 0)) for x, y in c]
    m = len(an); F = []; id_ = lambda i, l, j: (i * 2 + l) * n + j % n
    for i in range(m - 1):
        for j in range(n):
            F += [(id_(i, 1, j), id_(i, 1, j + 1), id_(i + 1, 1, j + 1), id_(i + 1, 1, j)), (id_(i, 0, j + 1), id_(i, 0, j), id_(i + 1, 0, j), id_(i + 1, 0, j + 1))]
    v += [(cx, cy, f(cx, 0) + esp), (cx, cy, f(cx, 0))]; a, b = len(v) - 2, len(v) - 1
    for j in range(n):
        F += [(id_(m - 1, 1, j), id_(m - 1, 1, j + 1), a), (id_(m - 1, 0, j + 1), id_(m - 1, 0, j), b), (id_(0, 0, j), id_(0, 0, j + 1), id_(0, 1, j + 1), id_(0, 1, j))]
    return suaviza(para_fora(malha(v, F, mat)), 35)


def blindagem_(nv):
    if nv == 1:                                                               # quebra-mato de tubo
        U = lambda x, y1, z: arredonda_u(x, y1, z)
        o = [cano(U(.40, .46, 0), .028, 'cromo', 16), cano([(-.40, .20, .0), (-.2, .20, .035), (.2, .20, .035), (.40, .20, .0)], .024, 'cromo', 16), cano([(-.19, .47, .02), (-.19, .06, .02)], .020, 'cromo', 14), cano([(.19, .47, .02), (.19, .06, .02)], .020, 'cromo', 14)]
        return o + [bisel(caixa(s * .30, .10, -.10, .05, .16, .22, 'aco'), .008, 2) for s in (1, -1)] + P([(s * .328, y, -.14) for s in (1, -1) for y in (.06, .14)], (1, 0, 0), .014, .012, 'cromo')
    ret = lambda w, h, y, r=.06: arredonda([(-w, y), (w, y), (w, y + h), (-w, y + h)], r, 5)
    if nv == 2:
        o = [placa_curva(ret(.42, .40, .04), .035, 'aco', 0, .30, .008)]; bz = lambda x: -.30 * x * x + .035
        return o + P([(x, y, bz(x)) for x in (-.36, -.12, .12, .36) for y in (.10, .38)], (0, 0, 1), .021, .018, 'cromo') + [bisel(caixa(s * .24, .24, -.06, .05, .34, .10, 'ferro'), .008, 2) for s in (1, -1)]
    if nv == 3:
        o = [placa_curva(ret(.50, .46, .02), .035, 'alu_escuro', -.05, .30, .008), placa_curva(ret(.40, .30, .10, .04), .04, 'amarelo', .0, .30, .008)]; bz = lambda x: -.30 * x * x + .041; t = arvore(o[1])
        from kit import adesivo
        for k in range(-4, 4):
            q = aparado([(k * .11 - .02, -.13), (k * .11 + .035, -.13), (k * .11 + .145, .13), (k * .11 + .09, .13)], .74, .26)
            if len(q) > 2:
                o.append(adesivo(t, q, [tuple(range(len(q)))], (0, .25, 1), (1, 0, 0), (0, 1, 0), 'preto', .002, .04))
        return o + P([(x, y, -.05 - .30 * x * x + .035) for x in (-.45, .45) for y in (.07, .25, .43)] + [(x, y, -.05 - .30 * x * x + .035) for x in (-.16, .16) for y in (.06, .44)], (0, 0, 1), .021, .020, 'cromo')
    if nv == 4:                                                               # aríete com pontas de aço
        o = [placa_curva(ret(.52, .46, .03, .10), .05, 'ferro', -.04, .30, .010), placa_curva(ret(.46, .10, .20, .03), .035, 'vermelho', .01, .30, .008)]
        for x in (-.40, -.20, 0, .20, .40):
            for y in (.12, .40) if abs(x) in (.20,) else (.25,):
                z = -.30 * x * x + (.045 if y == .25 else .01); o += [giro([(.060, z - .01), (.060, z + .02), (.046, z + .035), (.004, z + .19)], 'z', (x, y, 0), ['cromo', 'cromo', 'aco'], 24)]
        return o + P([(x, y, -.30 * x * x + .01) for x in (-.47, .47) for y in (.10, .42)] + [(0, .09, .01), (0, .43, .01)], (0, 0, 1), .021, .018, 'cromo')
    esc = [(0, .60), (.20, .56), (.38, .58), (.41, .40), (.37, .24), (.24, .10), (0, 0), (-.24, .10), (-.37, .24), (-.41, .40), (-.38, .58), (-.20, .56)]; esc = arredonda(esc[::-1], .05, 4)
    men = lambda k, dy=0: [(x * k, .325 + (y - .325) * k + dy) for x, y in esc]
    o = [placa_curva(men(1), .045, 'ouro', -.05, .45, .012), placa_curva(men(.88), .05, 'titanio', -.03, .45, .010), placa_curva(men(.50), .035, 'ouro', .02, .45, .008), placa_curva(men(.42), .035, 'carbono', .030, .45, .006), raio(0, .335, .078, .115, 'ciano')]
    for s in (1, -1):
        for (x, y) in ((.29, .49), (.31, .33), (.20, .185)):
            z = -.45 * x * x + .02; o += [cilindro((s * x, y, z), .026, .020, 'z', 'ouro', 24, b=.004), cilindro((s * x, y, z + .011), .014, .010, 'z', 'ciano', 16)]
    return o


def arredonda_u(x, y1, z):
    return [(-x, .03, z - .05), (-x, .20, z), (-x, y1 - .10, z), (-x + .03, y1 - .03, z), (-x + .10, y1, z + .01), (0, y1, z + .03), (x - .10, y1, z + .01), (x - .03, y1 - .03, z), (x, y1 - .10, z), (x, .20, z), (x, .03, z - .05)]


PECAS = dict(turbo=(turbo_, 14, 14), pneus=(pneus_, 60, 8), lancador=(lancador_, 40, 20), ima=(ima_, 24, 16), blindagem=(blindagem_, 26, 12))

if __name__ == '__main__':
    pasta = os.environ.get('SAIDA', os.path.join(foto_motor.ASSETS, 'tex')); niveis = [int(v) for v in os.environ.get('NIVEIS', '1,2,3,4,5').split(',')]
    for nome in [a for a in sys.argv[1:] if a in PECAS] or list(PECAS):
        faz, g, s = PECAS[nome]
        for nv in niveis:
            t0 = time.time(); limpa(); faz(nv); arq = os.path.join(pasta, f'peca_{nome}_{nv}.webp'); foto_motor.fotografa_cena(arq, g, s, amostras=int(os.environ.get('AMOSTRAS', 40)))
            print(arq, os.path.getsize(arq) // 1024, 'KB', f'{time.time() - t0:.0f} s', flush=True)
