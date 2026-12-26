# Os carros do Autobol. Gera, em src/main/assets/modelos:
#   carros.json          os seis carros da partida (leves)
#   garagem_<id>.json    cada carro com todos os detalhes, para a garagem e a oficina: capô solto, cofre do motor, interior
#
#   GENTE=<corpos .blend, ver corpos.py>
#   python arte/carros.py [id do carro ...]      sem nomes, faz todos
#
# Cada vértice traz cor, metal, rugosidade, brilho, pintura do time e verniz: o carro sai em duas chamadas de desenho (lataria e vidros).

import os
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ordena
from kit_carro import *  # noqa
from kit import _p

MODELOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets', 'modelos')
NUM = 'barlow-800'


# ---------------------------------------------------------------- partes que se repetem

def altura(bvh, x, z, y0=3.0):
    """Altura da lataria vista de cima no ponto (x, z)."""
    h = bvh.ray_cast(Vector(_p((x, y0, z))), Vector((0, 0, -1)), 6)
    return h[0].z if h[0] is not None else 0


def lateral(bvh, y, z, x0=3.0):
    """Meia largura da lataria na altura y e posição z."""
    h = bvh.ray_cast(Vector(_p((x0, y, z))), Vector((-1, 0, 0)), 6)
    return h[0].x if h[0] is not None else 0


def numero(alvo, n, centro, u, v, r=.3, tinta='preto', fundo='branco', D=1):
    pts, fs = disco(r, 40 if D else 22)
    p, f = letras(str(n), r * 1.62, NUM, res=4 if D else 2)
    q = [adesivo(alvo, pts, fs, centro, u, v, fundo, .0035 if D else .012, .07 if D else .12), adesivo(alvo, p, f, centro, u, v, tinta, .0065 if D else .017, .07 if D else .14)]
    if D:
        a = [(math.cos(2 * PI * i / 40) * r * k, math.sin(2 * PI * i / 40) * r * k) for k in (.90, .94) for i in range(40)]
        q.append(adesivo(alvo, a, [(i, (i + 1) % 40, 40 + (i + 1) % 40, 40 + i) for i in range(40)], centro, u, v, tinta, .0065, .07))
    return q


def lados(alvo, n, y, z, r=.28, x=1.2, **k):
    return numero(alvo, n, (x, y, z), (0, 0, -1), (0, 1, 0), r, **k) + numero(alvo, n, (-x, y, z), (0, 0, 1), (0, 1, 0), r, **k)


def palavra(alvo, t, tam, centro, u, v, mat='branco', fonte='barlow-800i', aperta=1.0, folga=.005, D=1):
    p, f = letras(t, tam, fonte, aperta, 3 if D else 1)
    return [adesivo(alvo, p, f, centro, u, v, mat, folga, .09)]


def risco(alvo, pts, eixo, D, larg=.008, centro=(0, 0, 0), fecha=False, mat='vao', **k):
    """Vão de porta ou de tampa. No carro da partida ele é um pouco mais largo, para não sumir de longe."""
    return vinco(alvo, pts, centro, *eixo, larg if D else max(larg * 1.45, .011), mat, .0022 if D else .0035, .04 if D else .13, fecha, **k)


def palavra_lados(alvo, t, tam, y, z, x=1.4, **k):
    return palavra(alvo, t, tam, (x, y, z), (0, 0, -1), (0, 1, 0), **k) + palavra(alvo, t, tam, (-x, y, z), (0, 0, 1), (0, 1, 0), **k)


def asa(y, z, c, esp, w, mat, D, sobe=.10):
    """Perfil de aerofólio de lado a lado; o bordo de fuga (atrás) fica mais alto."""
    ts = (0, .06, .2, .5, .8, 1) if D else (0, .2, .6, 1)
    per = [(z + c * (.5 - t), y + esp * 4 * t ** .6 * (1 - t) * .62 + (t - .5) * sobe) for t in ts] + [(z + c * (.5 - t), y - esp * 4 * t ** .6 * (1 - t) * .20 + (t - .5) * sobe) for t in ts[-2:0:-1]]
    n = len(per); vv = [(s * w, yy, zz) for s in (1, -1) for zz, yy in per]
    return suaviza(malha(vv, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat), 50)


def folha(cont, eixo, a, b, mat, bis=.006, D=1):
    """Chapa recortada com quinas quebradas."""
    ob = prisma(cont, eixo, a, b, mat)
    if bis and D:
        bisel(ob, bis, 1, 40)
    return suaviza(ob, 28)


def placa(alvo_z, y, larg, alt, texto_, D, frente=False, inclina=0):
    """Placa de licença com letreiro."""
    s = 1 if frente else -1
    o = [caixa(0, y, alvo_z, larg, alt, .016, 'branco', .006 if D else 0, 1)]
    if D:
        p, f = letras(texto_, alt * .92, NUM, 1.05)
        o.append(virada(malha([(s * a, y + b, alvo_z + s * .0095) for a, b in p], f, 'preto'), (0, 0, s)))
        o.append(caixa(0, y, alvo_z - s * .006, larg + .03, alt + .03, .014, 'cromo', .005, 1))
    return o


def bateria(x, y, z, larg=.17, alt=.15, comp=.20):
    o = [caixa(x, y - alt * .06, z, larg, alt * .88, comp, 'preto', .010, 2), caixa(x, y + alt * .43, z, larg * 1.03, alt * .16, comp * 1.02, 'amarelo', .008, 1)]
    for s, m in ((1, 'costura'), (-1, 'fosco')):
        q = z + s * comp * .32; o += [cilindro((x, y + alt * .60, q), .016, .035, 'y', 'cromo', 10), caixa(x, y + alt * .64, q, .038, .022, .030, m, .005, 1), tubo(resample([(x, y + alt * .66, q), (x, y + alt * .85, q + s * .02), (x + math.copysign(.05, x), y + alt * .60, q + s * .06), (x + math.copysign(.07, x), y - alt * .5, q + s * .05)], .03, False, 2), .009, m, 6)]
    return o


def reservatorio(x, y, z, larg=.13, alt=.16, comp=.15, tampa='pinca', corpo='branco'):
    return [caixa(x, y, z, larg, alt, comp, corpo, .020, 3), caixa(x, y - alt * .12, z, larg * 1.01, alt * .30, comp * 1.01, 'mostrador' if tampa == 'pisca' else corpo, .018, 2), cilindro((x, y + alt * .56, z), .030, .035, 'y', tampa, 16, b=.006)]


def radiador(y0, y1, z, larg):
    o = [caixa(0, (y0 + y1) / 2, z, larg, y1 - y0, .030, 'fosco')] + [caixa(s * larg / 2, (y0 + y1) / 2, z, .045, y1 - y0 + .02, .055, 'aco', .010, 2) for s in (1, -1)] + [caixa(0, y1 + .012, z, larg + .03, .035, .06, 'aco', .010, 2), cilindro((larg * .30, y1 + .042, z), .026, .026, 'y', 'cromo', 16, b=.005)]
    return o + [caixa(0, y, z - .017, larg * .93, .004, .004, 'aco') for y in np.linspace(y0 + .02, y1 - .02, 12)]


def termina(c, corpo, lisa, ang=32):
    suaviza(corpo, ang); lisa.aplica(corpo)


# ============================================================== 1. FLECHA: protótipo de corrida, motor atrás do piloto
def flecha(c):
    D = c.det
    L = [
        (0, [(-2.32, .22), (-1.9, .13), (2.2, .11), (2.36, .15)]),
        ([(-2.32, .80), (-1.4, .90), (0, .80), (1.42, .88), (2.36, .58)], [(-2.32, .22), (-1.9, .13), (2.2, .11), (2.36, .15)]),
        ([(-2.32, .88), (-1.4, .985), (-.6, .955), (.2, .88), (.8, .91), (1.42, .965), (2.1, .86), (2.36, .64)], [(-2.32, .27), (-1.9, .18), (2.2, .16), (2.36, .185)], .75),
        ([(-2.32, .92), (-1.4, 1.0), (-.7, .975), (-.1, .905), (.5, .885), (.9, .94), (1.42, 1.0), (2.0, .91), (2.36, .67)], [(-2.32, .50), (-1.4, .52), (-.5, .44), (.1, .36), (.8, .42), (1.42, .48), (2.0, .36), (2.36, .225)]),
        ([(-2.32, .915), (-1.4, .985), (-.7, .945), (-.1, .865), (.5, .845), (.9, .905), (1.42, .97), (2.0, .87), (2.36, .64)], [(-2.32, .82), (-1.4, .90), (-.8, .74), (-.1, .56), (.5, .58), (.95, .76), (1.42, .85), (1.9, .62), (2.36, .255)], .25),
        ([(-2.32, .77), (-1.4, .80), (-.7, .79), (0, .75), (.6, .73), (1.42, .775), (2.0, .70), (2.36, .50)], [(-2.32, .92), (-1.9, 1.04), (-1.38, 1.09), (-.85, .92), (-.2, .69), (.4, .68), (.9, .92), (1.42, 1.02), (1.85, .82), (2.2, .43), (2.36, .27)]),
        ([(-2.32, .60), (-1.4, .585), (-.7, .66), (0, .67), (.6, .64), (1.42, .60), (2.0, .56), (2.36, .41)], [(-2.32, .88), (-1.9, .99), (-1.38, 1.055), (-.85, .86), (-.2, .67), (.4, .64), (.9, .84), (1.42, .965), (1.85, .72), (2.2, .40), (2.36, .262)]),
        ([(-2.32, .52), (-1.4, .50), (-.6, .57), (0, .58), (.6, .55), (1.42, .50), (2.0, .45), (2.36, .33)], [(-2.32, .81), (-1.4, .82), (-.6, .76), (0, .645), (.6, .585), (1.1, .545), (1.42, .51), (2.0, .37), (2.36, .255)]),
        (.215, [(-2.32, .80), (-1.7, .84), (-1.2, .94), (-.65, 1.0), (-.35, .95), (0, .74), (.6, .665), (1.2, .59), (1.7, .49), (2.1, .37), (2.36, .255)], .15),
        (0, [(-2.32, .81), (-1.7, .855), (-1.2, .96), (-.65, 1.02), (-.35, .97), (0, .76), (.6, .68), (1.2, .605), (1.7, .505), (2.1, .38), (2.36, .26)]),
    ]
    zs = [-2.32, -2.26, -1.95, -1.65, -1.38, -1.05, -.72, -.4, 0, .4, .75, 1.08, 1.42, 1.75, 2.05, 2.27, 2.36]
    corpo, lisa = pele(D, lambda n: lataria(L, zs, ['pintura', 'branco', 'carbono'], lambda i, j: 2 if j <= 1 or i < 0 else 1 if j == 8 else 0, n, {0: .9, 16: .5})); bvh = arvore(corpo)
    c.info['rodas'] = rod = [(.80, .40, 1.42, .40, .34), (.80, .44, -1.38, .44, .42)]

    # bolha: para-brisa envolvente, vidro lateral, teto com a faixa
    S = [(1.12, .22, .635), (.98, .31, .705), (.74, .405, .83), (.50, .455, .925), (.30, .468, .982), (.21, .47, 1.0), (-.06, .47, 1.028), (-.30, .462, 1.03), (-.38, .458, 1.028), (-.62, .43, 1.015), (-.70, .41, .99)]
    secs = []
    for z, w, y in S:
        yb = min(y - .06, altura(bvh, w, z) + .012); a = y - yb
        secs.append((z, [(w * 1.03, yb - .14), (w * 1.02, yb), (w * .94, yb + a * .66), (w * .74, yb + a * .90), (.215, y - .008), (0, y)]))
    bolha, lb = pele(D, lambda n: suaviza(chapa(secs, ['pintura', 'vidro', 'branco', 'preto'], lambda i, j: (3 if j == 0 else 1) if i <= 3 else 3 if j == 0 else 1 if j == 1 and i in (5, 6) else 2 if j == 4 else 0, n, {1: .55}, {4: .5, 5: .5, 7: .5}), 45))
    v, b = separa_vidro(bolha, .02, .008, det=D)
    if not D:
        lb.aplica([bolha, v])
    c.vidro.append(v); c += [bolha] + b

    # cabine
    cava(corpo, arredonda([(-.40, .92), (.40, .92), (.43, -.42), (-.43, -.42)], [.25, .25, .06, .06], 5), 'y', .17, 1.6, 'forro')
    c += banco(0, .17, -.16, D, .84) + piloto(0, .155, -.10, D, (.575, .28, .125, .42), .84, deita=27) + volante(0, .575, .28, D, .125) + painel(0, .60, .56, .72, D, (-.11, .0, .11))
    if D:
        c += [tubo([(s * .36, .20, -.36), (s * .37, .74, -.36), (s * .25, .95, -.34), (0, .985, -.33)], .02, 'costura', 7) for s in (1, -1)]
        c += [caixa(s * .34, .33, .20, .05, .10, .9, 'carbono', .02) for s in (1, -1)]

    # entradas de ar laterais, atrás das portas
    for s in (1, -1):
        cava(corpo, arredonda([(-.22, .42), (-.24, .60), (-.56, .66), (-.50, .40)], .035, 3), 'x', s * .60, s * 1.4, 'vao')
        if D:
            c += [folha(arredonda([(-.23 - k * .10, .42), (-.245 - k * .10, .605 + k * .02), (-.262 - k * .10, .605 + k * .02), (-.247 - k * .10, .42)], .002, 1), 'x', s * .70, s * .905, 'carbono', 0) for k in range(1, 3)]

    # faróis sob a lente, embutidos no para-lama
    for s in (1, -1):
        cont = arredonda([(s * .60, 1.86), (s * .84, 1.72), (s * .865, 1.86), (s * .80, 2.06), (s * .62, 2.10)], .05, 4)
        if D:
            lente = abre(corpo, cont, 'y', .36, 1.2, 'preto', .004, 0)
            pinta(lente, lambda n, q, m: True, 'lente'); c.vidro.append(lente)
            for k in range(3):
                x, z = s * (.665 + k * .062), 2.015 - k * .072
                y = altura(bvh, x, z) - .055
                pr = giro([(.003, -.030), (.018, -.028), (.030, .0), (.034, .012), (.036, .0), (.034, -.03)], 'z', (0, 0, 0), ['farol', 'refletor', 'refletor', 'cromo', 'preto'], 18, tampa=False)
                c += move(gira(pr, 'x', -.35), x, y, z)
        else:
            c += [adesivo(bvh, de_cima(cont), [tuple(range(len(cont)))], (0, 1.4, 0), *CIMA, 'viseira', .004, .06)]      # lente fumê com três projetores por baixo
            for k in range(3):
                x, z = s * (.665 + k * .062), 2.015 - k * .072
                for r_, m_, f_ in ((.040, 'cromo', .007), (.030, 'refletor', .009), (.017, 'farol', .011)):
                    pts, fs = disco(r_, 10); c += [adesivo(bvh, [(a, b * 1.3) for a, b in pts], fs, (x, 1.4, z), (1, 0, 0), (0, 0, -1), m_, f_, .05)]

    # tampa do motor
    cont = arredonda([(-.47, -.735), (.47, -.735), (.47, -1.70), (-.47, -1.70)], [.05, .05, .09, .09], 5)
    fina = [(-.78, .92), (-.80, 1.015), (-1.05, 1.10), (-1.685, 1.15), (-1.685, .80)]
    finb = [(-1.705, .72), (-1.705, 1.152), (-2.16, 1.18), (-2.24, 1.12), (-2.22, .72)]
    aleta = folha(fina, 'x', -.016, .016, 'pintura', .008, D)
    if D:
        capo = abre(corpo, cont, 'y', .27, 2.0, 'cofre', .008, .022)
        for s in (1, -1):                                                  # guelras de refrigeração na tampa
            for k in range(4):
                z = -.98 - k * .135
                q = arredonda([(-.09, -.022), (.09, -.022), (.09, .022), (-.09, .022)], .02, 3)
                y = altura(bvh, s * .345, z)
                capo_g = adesivo(bvh, q, [tuple(range(len(q)))], (s * .345, y, z), *CIMA, 'interno', .0035, .06)
                lab = caixa(s * .345, y + .012, z + .034, .19, .010, .05, 'pintura', .003, 1)
                c.capos.setdefault('_x', []).extend([capo_g, gira(lab, 'x', .42, (s * .345, y + .012, z + .034))])
        suaviza(capo, 32); lisa.aplica(capo)
        xs = c.capos.pop('_x')
        c.capos['capo'] = dict(obs=[capo, aleta] + xs, pivo=(0, .845, -1.70), eixo='x', ang=-1.25)
    else:
        c += [aleta] + vinco(bvh, de_cima(cont), (0, 1.5, 0), *CIMA, .014, 'vao', .003, .16, True, longe=.4)
    c += [folha(finb, 'x', -.016, .016, 'pintura', .008, D)]

    # tomada de ar do teto
    T = [(.13, .105, 1.125), (.08, .118, 1.138), (-.2, .115, 1.13), (-.5, .085, 1.09), (-.72, .03, 1.03)]
    sc = chapa([(z, [(w * 1.05, .98), (w * 1.05, 1.02), (w * .98, y - .02), (w * .6, y), (0, y)]) for z, w, y in T], ['pintura', 'vao'], lambda i, j: 1 if i < 0 or i > 4 else 0, 2 if D else 1, {}, {0: 1})
    pinta(sc, lambda n, q, m: n[2] > .8 and q[2] > .1, 'vao'); c += [suaviza(sc, 40)]
    c += cordao(sc, .008, 'carbono', {'vao'}, 6 if D else 4, .03 if D else .1, 1)

    # rodas, arcos e traseira
    caixas_de_roda(corpo, rod, .055, .06, n=48 if D else 36)
    cava(corpo, arredonda([(-.74, .44), (.74, .44), (.78, .76), (-.78, .76)], .05, 4), 'z', -2.24, -2.6, 'vao')
    termina(c, corpo, lisa); c += [corpo]
    c += cordao(corpo, .011 if D else .012, 'carbono', {'vao'}, 6 if D else 4, .05 if D else .09, 1, .5)
    # luzes de trás: duas lâminas em "C" e a luz de chuva
    for s in (1, -1):
        c += [tubo([(s * .10, .725, -2.285), (s * .66, .725, -2.285), (s * .725, .69, -2.285), (s * .725, .52, -2.285), (s * .66, .485, -2.285), (s * .44, .485, -2.285)], .017, 'lanterna', 6 if D else 4)]
        c += [cilindro((s * .20, .55, -2.33), .082, .16, 'z', 'queimado', 22 if D else 12, b=.008), cilindro((s * .20, .55, -2.405), .066, .02, 'z', 'interno', 18 if D else 10)]
    if D:
        c += grelha(-.70, .70, .45, .75, -2.255, 30, 7, .006, 'fosco')
        c += [caixa(0, .66, -2.30, .16, .05, .03, 'lanterna', .01, 1), caixa(0, .33, -2.34, .05, .05, .08, 'costura', .012, 1)]
    # difusor, lâmina da frente, saias
    c += [folha([(-1.75, .10), (-2.30, .30), (-2.42, .33), (-2.42, .35), (-2.20, .34), (-1.75, .16)], 'x', -.78, .78, 'carbono', 0)]
    c += [folha(arredonda([(-1.95, .10), (-2.44, .20), (-2.44, .38), (-2.0, .24)], .02, 2), 'x', x - .009, x + .009, 'carbono', 0) for x in ((-.72, -.48, -.24, 0, .24, .48, .72) if D else (-.6, -.2, .2, .6))]
    c += [folha(arredonda([(-.86, 1.80), (-.94, 2.12), (-.74, 2.40), (0, 2.50), (.74, 2.40), (.94, 2.12), (.86, 1.80)], [.03, .1, .2, .8, .2, .1, .03], 5), 'y', .085, .108, 'carbono', .006, D)]
    c += [folha(arredonda([(-.80, 1.75), (-.93, 1.0), (-.93, -.86), (.93, -.86), (.93, 1.0), (.80, 1.75)], .06, 2), 'y', .10, .16, 'carbono', .01, D)]
    for s in (1, -1):
        c += [folha(arredonda([(1.98, .09), (2.02, .30), (2.26, .27), (2.38, .10)], .03, 3), 'x', s * .915, s * .932, 'carbono', .004, D)]
        if D:
            c += [folha([(1.88, .20), (2.15, .15), (2.15, .165), (1.90, .235)], 'x', s * .76, s * .915, 'carbono', 0), tubo([(s * .5, .10, 2.30), (s * .5, .19, 2.22)], .006, 'aco', 5)]
    # aerofólio com pescoço de cisne
    asa_ = asa(1.235, -2.10, .42, .055, .98, 'pintura', D, .075); c += [asa_, asa(1.335, -2.31, .15, .028, .98, 'branco', D, .06)]
    for s in (1, -1):
        c += [folha(arredonda([(-1.80, 1.02), (-1.86, 1.33), (-2.40, 1.46), (-2.44, 1.02)], [.05, .10, .05, .05], 4), 'x', s * .975, s * .992, 'carbono', .004, D)]
        c += [folha(arredonda([(-1.56, .84), (-1.70, 1.25), (-1.92, 1.37), (-2.06, 1.29), (-2.06, 1.26), (-1.93, 1.31), (-1.78, 1.20), (-1.72, .80)], .03, 3), 'x', s * .335, s * .357, 'carbono', .004, D)]
    c += palavra(asa_, 'AUTOBOL', .20, (0, 1.6, -2.085), (-1, 0, 0), (0, 0, 1), 'branco', aperta=1.1, folga=.004 if D else .006, D=D)
    # portas, vigias, trincos
    port = arredonda([(-.52, .245), (-.50, .52), (-.40, .625), (.10, .60), (.22, .50), (.245, .245)], [.05, .06, .08, .12, .08, .05], 4)
    c += dois(risco(bvh, port, LADO, D, .007, fecha=True)) + dois(risco(bvh, [(-1.95, .30), (-1.76, .42), (-1.60, .66), (-1.58, .92)], LADO, D, .006)) + dois(risco(bvh, [(1.92, .30), (1.90, .92)], LADO, D, .006))
    c += risco(bvh, de_cima(arredonda([(-.44, 1.20), (.44, 1.20), (.52, 1.72), (.44, 2.20), (-.44, 2.20), (-.52, 1.72)], .08, 4)), CIMA, D, .006, (0, 1.0, 0), True) + palavra_lados(bvh, 'FLECHA', .19, .335, .52, mat='branco', D=D)
    if D:
        for x, z in ((.38, 1.30), (.38, 2.10), (-.38, 1.30), (-.38, 2.10)):
            y = altura(bvh, x, z); c += [cilindro((x, y + .001, z), .016, .010, 'y', 'aco', 12), cilindro((x, y + .007, z), .006, .008, 'y', 'costura', 8)]
        c += [caixa(s * (lateral(bvh, .47, -.02) + .002), .47, -.13, .008, .03, .10, 'preto', .004, 1) for s in (1, -1)]
        c += palavra_lados(bvh, 'LM 7', .12, .66, -2.08, mat='branco')
        c += [cilindro((.0, altura(bvh, 0, .98) + .05, 1.16), .006, .10, 'y', 'preto', 6)]
        for s in (1, -1):                                                 # fecho rápido da tampa
            c += [caixa(s * .49, altura(bvh, s * .49, -.80) + .004, -.80, .05, .010, .025, 'aco', .003, 1), caixa(s * .49, altura(bvh, s * .49, -1.62) + .004, -1.62, .05, .010, .025, 'aco', .003, 1)]
    for s in (1, -1):
        y = altura(bvh, s * .74, 1.12)
        c += lista(retrovisor(s * .74, y + .115, 1.02, D, .19, .085, ((-s * .07, -.15, .05), (s * .05, -.15, .05))))
    c += lados(bvh, 7, .43, .06, .125, 1.4, D=D) + numero(bvh, 7, (0, 1.4, 1.50), (1, 0, 0), (0, .22, -1), .175, D=D)
    c.info['bocal'] = [(.20, .55, -2.44), (-.20, .55, -2.44)]
    c.info['cofre'] = dict(pos=(0, .27, -1.20), larg=.90, comp=.94, alt=.56)
    r = lambda R, w, a: aro(a, w, 'flecha', D) + pneu(R, w, a, 'liso', D, 'AUTOBOL  RACING', 'amarelo')
    c.extras['roda_d'] = r(.40, .34, .27); c.extras['roda_t'] = r(.44, .42, .295)
    if D:
        for k, (x, y, z, R, w) in enumerate(rod):
            c += dois(move(freio((.27, .295)[k], w, D), x, y, z))
            c += dois([tubo([(x - w * .55, y + .07, z + dz), (.50, y + .10, z + dz * 2)], .014, 'carbono', 6) for dz in (-.10, .10)] + [tubo([(x - w * .55, y - .08, z + dz), (.50, y - .10, z + dz * 2)], .014, 'carbono', 6) for dz in (-.10, .10)])


def estufa(T, vidro, D, mats=('pintura', 'vidro', 'preto'), outra=None, vincos={1: .6, 2: .35, 3: .35}, vincos_z={}, borracha=.008, friso='vedacao'):
    """Cabine por seções, da frente para trás: (z, [(x, y) da base ao centro do teto]). vidro: células (seção, faixa) que são janela;
    outra(i, j): material das demais. Devolve (vidros, partes)."""
    ob, lisa = pele(D, lambda n: suaviza(chapa(T, list(mats), lambda i, j: 1 if (i, j) in vidro else outra(i, j) if outra else 0, n, vincos, vincos_z), 40))
    v, b = separa_vidro(ob, .024, borracha, det=D, vedacao=friso)
    if not D:
        lisa.aplica([ob, v])
    return v, [ob] + b


# ============================================================== 2. CANHÃO: picape V8 com um canhão na caçamba
def canhao(c):
    D = c.det
    yb = [(-2.35, .38), (-1.9, .31), (1.9, .31), (2.35, .38)]
    L = [
        (0, yb), ([(-2.35, .82), (0, .88), (2.35, .80)], yb),
        ([(-2.35, .92), (-1.4, 1.0), (0, .965), (1.42, 1.0), (2.35, .90)], [(-2.35, .45), (-1.9, .37), (1.9, .37), (2.35, .45)], .7),
        ([(-2.35, .965), (-1.42, 1.06), (-.5, .995), (.3, .985), (1.42, 1.05), (2.35, .96)], .60),
        ([(-2.35, .985), (-1.42, 1.09), (-.6, 1.015), (.3, 1.0), (1.42, 1.08), (2.35, .985)], [(-2.35, .85), (-1.42, .93), (-.6, .80), (.4, .80), (1.42, .885), (2.35, .83)], .85),
        ([(-2.35, .94), (-1.42, 1.01), (-.5, .935), (.4, .915), (1.42, .99), (2.35, .925)], [(-2.35, 1.0), (-1.42, 1.12), (-.6, .985), (.4, .965), (1.0, .985), (1.5, 1.06), (2.35, .955)], .6),
        ([(-2.35, .82), (-1.42, .84), (-.5, .81), (.4, .80), (1.42, .81), (2.35, .80)], [(-2.35, 1.005), (-1.42, 1.10), (-.5, .995), (.4, .98), (1.42, 1.05), (2.35, .958)], .3),
        (.40, [(-2.35, 1.0), (-1.42, 1.06), (0, 1.03), (.9, 1.055), (1.6, 1.10), (2.2, 1.02), (2.35, .965)], .45),
        (0, [(-2.35, 1.0), (-1.4, 1.06), (0, 1.04), (.9, 1.075), (1.6, 1.125), (2.2, 1.035), (2.35, .97)]),
    ]
    zs = [-2.35, -2.28, -1.9, -1.42, -.95, -.5, 0, .45, .95, 1.42, 1.9, 2.18, 2.29, 2.35]
    corpo, lisa = pele(D, lambda n: lataria(L, zs, ['pintura', 'carbono', 'preto'], lambda i, j: 1 if j <= 1 else 2 if j == 7 and i in (8, 9, 10, 11) else 0, n, {0: .95, 1: .6, 12: .5, 13: .95})); bvh = arvore(corpo)
    c.info['rodas'] = rod = [(.88, .44, 1.42, .44, .36), (.88, .48, -1.42, .48, .44)]
    # caçamba de verdade, grade recuada, cabine
    cava(corpo, arredonda([(-.77, -.90), (.77, -.90), (.77, -2.22), (-.77, -2.22)], .05, 3), 'y', .78, 1.8, 'fosco')
    cava(corpo, arredonda([(-.87, .575), (.87, .575), (.87, .90), (-.87, .90)], .06, 4), 'z', 2.20, 2.8, 'interno')
    cava(corpo, arredonda([(-.72, .74), (.72, .74), (.74, -.70), (-.74, -.70)], .08, 3), 'y', .50, 1.8, 'forro')
    T = [
        (.98, [(.80, .95), (.79, .99), (.765, 1.02), (.70, 1.045), (.30, 1.075), (0, 1.08)]),
        (.40, [(.86, .95), (.845, .99), (.725, 1.40), (.655, 1.47), (.30, 1.51), (0, 1.515)]),
        (.29, [(.865, .95), (.85, .99), (.725, 1.43), (.66, 1.50), (.30, 1.535), (0, 1.54)]),
        (-.05, [(.87, .95), (.855, .99), (.73, 1.44), (.665, 1.515), (.30, 1.55), (0, 1.555)]),
        (-.38, [(.87, .95), (.855, .99), (.725, 1.435), (.66, 1.51), (.30, 1.545), (0, 1.55)]),
        (-.49, [(.87, .95), (.85, .99), (.72, 1.42), (.655, 1.495), (.30, 1.53), (0, 1.535)]),
        (-.58, [(.865, .95), (.845, .99), (.71, 1.40), (.64, 1.47), (.30, 1.51), (0, 1.515)]),
        (-.82, [(.85, .95), (.835, .98), (.80, 1.0), (.70, 1.01), (.30, 1.02), (0, 1.02)]),
    ]
    v, b = estufa(T, {(0, 1), (0, 3), (0, 4), (1, 1), (2, 1), (3, 1), (6, 3), (6, 4)}, D, vincos_z={0: .4, 1: .6, 2: .3, 4: .3, 6: .6}, borracha=.010, friso='cromo')
    c.vidro.append(v); c += b
    if D:
        c += dois(tubo([(.838, 1.00, .50), (.755, 1.36, .43)], .011, 'cromo', 6))
    for s in (1, -1):
        c += banco(s * .36, .52, -.30, D, .92)
    c += piloto(.36, .60, -.24, D, (1.03, .22, .155, .42), .92) + volante(.36, 1.03, .22, D, .155) + painel(.36, .98, .60, 1.42, D, (-.13, 0, .13))
    # capô com tomada de ar
    cont = arredonda([(-.76, 1.02), (.76, 1.02), (.76, 2.25), (-.76, 2.25)], [.05, .05, .08, .08], 4)
    S = [(1.86, .24, 1.20), (1.78, .26, 1.235), (1.45, .26, 1.235), (1.15, .24, 1.17), (1.04, .22, 1.09)]
    sc = chapa([(z, [(w * 1.10, .99), (w * 1.08, 1.06), (w, y - .025), (w * .62, y), (0, y + .004)]) for z, w, y in S], ['pintura', 'vao'], lambda i, j: 0, 3 if D else 1, {1: .5, 2: .5}, {0: 1, 1: .3})
    pinta(sc, lambda n, q, m: n[2] > .7 and q[1] > 1.12, 'vao'); suaviza(sc, 40)
    bo = cordao(sc, .010, 'cromo', {'vao'}, 6 if D else 4, .03 if D else .1, 1, .1)
    if D:
        capo = abre(corpo, cont, 'y', .90, 2.0, 'cofre', .009, .024)
        cava(corpo, arredonda([(-.58, 1.04), (.58, 1.04), (.58, 2.13), (-.58, 2.13)], .05, 3), 'y', .34, 1.4, 'cofre')
        c += bateria(-.445, .80, 1.150, .22, .20, .16) + [caixa(-.445, .685, 1.15, .25, .02, .19, 'aco', .005, 1)]
        c += reservatorio(.345, .80, 1.12, .13, .17, .12, 'pisca') + reservatorio(.495, .80, 1.13, .12, .19, .14, 'preto')
        c += radiador(.36, .70, 2.092, 1.00)
        suaviza(capo, 32); lisa.aplica(capo)
        pinos = [q for s in (1, -1) for q in (cilindro((s * .60, altura(bvh, .60, 2.12) + .004, 2.12), .022, .010, 'y', 'cromo', 14), cilindro((s * .60, altura(bvh, .60, 2.12) + .012, 2.12), .008, .018, 'y', 'aco', 8))]
        c.capos['capo'] = dict(obs=[capo, sc] + bo + pinos + palavra(bvh, 'V8', .17, (.60, 1.5, 1.42), *CIMA) + palavra(bvh, 'V8', .17, (-.60, 1.5, 1.42), *CIMA), pivo=(0, 1.0, 1.03), eixo='x', ang=-1.0)
    else:
        c += [sc] + bo + vinco(bvh, de_cima(cont), (0, 1.5, 0), *CIMA, .016, 'vao', .003, .16, True, longe=.4)
    caixas_de_roda(corpo, rod, .055, .05, n=48 if D else 36)
    termina(c, corpo, lisa); c += [corpo]
    c += cordao(corpo, .013, 'cromo', {'vao'}, 6 if D else 4, .05 if D else .09, 1, .5) + cordao(corpo, .013, 'cromo', {'interno'}, 6 if D else 4, .06 if D else .2, 0, .5)
    # frente: grade, quatro faróis, para-choque
    if D:
        c += grelha(-.86, .86, .585, .895, 2.225, 44, 9, .005, 'fosco')
    c += [caixa(0, y, 2.275, 1.70, .016, .03, 'cromo', .005 if D else 0, 1) for y in ((.63, .69, .75, .81, .865) if D else (.65, .75, .85))]
    for x in (.70, .47):
        for s in (1, -1):
            o, le = farol(s * x, .738, 2.31, .105, D, prof=.08); c += o; c.vidro += le
    c += [caixa(0, .738, 2.30, .30, .13, .03, 'preto', .01 if D else 0, 1)] + palavra(arvore(caixa(0, .738, 2.30, .30, .13, .03, 'preto')), 'V8', .12, (0, .738, 2.4), *FRENTE, mat='cromo', folga=.004, D=D)
    n = 14 if D else 8
    for z, s in ((2.36, 1), (-2.36, -1)):
        c += [tubo(resample([(-1.04, .52, z - s * .30), (-1.03, .50, z - s * .06), (-.90, .49, z + s * .07), (0, .485, z + s * .12), (.90, .49, z + s * .07), (1.03, .50, z - s * .06), (1.04, .52, z - s * .30)], .10 if D else .3, alisa=1), .078, 'cromo', n, achata=1.25)]
        c += [caixa(q * .52, .52, z + s * .155, .07, .20, .06, 'cromo', .02 if D else 0, 2) for q in (1, -1)]
    if D:
        c += [caixa(s * .80, .49, 2.452, .13, .045, .02, 'pisca', .008, 1) for s in (1, -1)]
    # traseira: lanternas em três barras, letreiro na tampa
    for s in (1, -1):
        c += [caixa(s * .73, .74, -2.352, .34, .15, .02, 'cromo', .008 if D else 0, 1)] + [caixa(s * (.73 + k * .10), .74, -2.366, .078, .115, .02, 'lanterna', .012 if D else 0, 2) for k in (-1, 0, 1)]
    c += risco(bvh, arredonda([(-.80, .64), (.80, .64), (.80, .965), (-.80, .965)], .04, 3), TRAS, D, fecha=True, longe=3.0) + palavra(bvh, 'CANHÃO', .215, (0, .80, -3), *TRAS, fonte='shrikhand', mat='branco', D=D)
    if D:
        c += [caixa(0, .955, -2.36, .16, .03, .03, 'cromo', .01, 1)]
        c += placa(-2.50, .50, .34, .12, 'GOL 0009', D)
    c += par(caixa(.855, 1.115, -1.55, .10, .03, 1.30, 'preto', .012 if D else 0, 1, inclina=0)) if D else []
    # laterais: porta, faixa, maçaneta, escapamento
    c += dois(vinco(bvh, [(-2.24, .905), (-1.42, .965), (-.5, .90), (.4, .885), (.72, .90)], (0, 0, 0), *LADO, .045, 'branco', .003, .08 if D else .16))
    c += dois(risco(bvh, arredonda([(-.80, .97), (-.80, .47), (.50, .47), (.53, .97)], [0, .07, .07, 0], 4), LADO, D)) + dois(risco(bvh, [(-1.02, .97), (-1.0, .62), (-.94, .47)], LADO, D, .006)) + palavra_lados(bvh, '454', .13, .70, .92, mat='cromo', D=D)
    if D:
        c += dois(vinco(bvh, [(-2.24, .855), (-1.42, .905), (-.5, .845), (.4, .83), (.72, .845)], (0, 0, 0), *LADO, .014, 'branco', .003, .08))
        c += dois(macaneta(lateral(bvh, .84, -.36) - .004, .855, -.36, D)) + dois(cilindro((lateral(bvh, .80, -1.98) + .002, .80, -1.98), .062, .012, 'x', 'cromo', 20, b=.004))
        c += [caixa(s * .70, 1.0, 2.0, .012, .012, .012, 'aco') for s in (1, -1)]
    c += dois(retrovisor(1.02, 1.09, .66, D, .15, .085, ((-.09, -.10, .02),), 'cromo'))
    for k in range(4):
        z = .70 - k * .16
        c += par(tubo(resample([(.93, .70, z + .13), (1.04, .68, z + .10), (1.115, .58, z + .02), (1.125, .43, z - .10), (1.12, .37, z - .22)], .05 if D else .14, alisa=1), .034, 'cromo', 10 if D else 5))
    c += par(cilindro((1.12, .355, -.18), .058, 1.40, 'z', 'cromo', 18 if D else 10, b=.008 if D else 0)) + par(giro([(.046, 0), (.046, .12), (.002, .12)], 'z', (1.12, .355, -.885), 'interno', 14, tampa=False))
    if D:
        for s in (1, -1):
            q = giro([(.068, -.46), (.070, -.44), (.070, .44), (.068, .46)], 'z', (s * 1.12, .355, -.14), 'aco', 18, tampa=False, ini=-1.35 if s > 0 else PI - 1.35, fim=1.35 if s > 0 else PI + 1.35)
            c += [q] + [cilindro((s * 1.191, .355, -.14 + (k - 5) * .078), .013, .006, 'x', 'interno', 10) for k in range(11)]
    # caçamba: frisos do assoalho, munição e torre
    if D:
        c += [caixa(-.66 + k * .12, .786, -1.56, .05, .012, 1.28, 'aco', .003, 1) for k in range(12)]
        c += bolinha(.60, .90, -2.06, .115, D) + bolinha(.34, .90, -2.09, .115, D) + bolinha(.47, 1.075, -2.08, .115, D) + bolinha(-.60, .90, -2.06, .115, D)
    n = 40 if D else 20
    c += [giro([(.60, .78), (.60, 1.12), (.56, 1.17), (.50, 1.20), (.44, 1.34), (.01, 1.34)], 'y', (0, 0, -1.42), ['aco', 'aco', 'aco', 'ferro', 'ferro'], n)]
    if D:
        c += roda_copias(caixa(.605, 1.02, -1.42, .03, .10, .05, 'ferro', .006, 1), 24, 'y', (0, 0, -1.42)) + roda_copias(cilindro((.53, 1.188, -1.42), .018, .03, 'y', 'cromo', 6), 12, 'y', (0, 0, -1.42))
    for s in (1, -1):
        c += [folha(arredonda([(-1.76, 1.24), (-1.60, 1.78), (-1.44, 1.86), (-1.28, 1.78), (-1.08, 1.24)], [.02, .10, .12, .10, .02], 4), 'x', s * .345, s * .425, 'aco', .012, D)]
        c += [cilindro((s * .45, 1.70, -1.42), .13, .07, 'x', 'cromo', 24 if D else 12, b=.012), cilindro((s * .475, 1.70, -1.42), .05, .05, 'x', 'ferro', 6)]
        if D:
            c += [cilindro((s * .40, 1.36, -1.42 + dz), .028, .13, 'x', 'cromo', 6) for dz in (-.20, .20)]
            c += [tubo([(s * .24, 1.30, -1.02), (s * .24, 1.52, -.86)], .045, 'amarelo', 12), tubo([(s * .24, 1.44, -.92), (s * .24, 1.60, -.80)], .026, 'cromo', 10)]
    # cano: recua no tiro e sobe para o capô abrir
    L0, L1 = -2.12, 1.30
    perf = [(.02, -2.31), (.10, -2.30), (.13, -2.26), (.13, -2.18), (.09, -2.15), (.27, L0), (.33, L0 + .10), (.33, L0 + .62), (.29, L0 + .72), (.27, L0 + 1.25), (.29, L0 + 1.27), (.29, L0 + 1.37), (.27, L0 + 1.39),
            (.235, L1 - .55), (.235, L1 - .42), (.32, L1 - .38), (.34, L1 - .30), (.34, L1 - .06), (.31, L1), (.22, L1), (.205, L1 - .05), (.20, L1 - .7), (.002, L1 - .7)]
    mats = ['cromo'] * 5 + ['ferro'] * 4 + ['cromo'] * 3 + ['ferro', 'ferro'] + ['cromo'] * 5 + ['interno'] * 3
    n = 48 if D else 24
    cano = [giro(perf, 'z', (0, 1.78, 0), mats, n, tampa=False), giro([(.338, L0 + .24), (.346, L0 + .26), (.346, L0 + .44), (.338, L0 + .46)], 'z', (0, 1.78, 0), 'pintura', n, tampa=False)]
    if D:
        cano += roda_copias(cilindro((.332, 1.78, L0 + .16), .016, .02, 'x', 'cromo', 8), 16, 'z', (0, 1.78, 0)) + roda_copias(cilindro((.332, 1.78, L0 + .55), .016, .02, 'x', 'cromo', 8), 16, 'z', (0, 1.78, 0))
        for k in range(8):                                                  # raias dentro do cano
            a = 2 * PI * k / 8
            cano.append(tubo([(math.cos(a + t * .9) * .203, 1.78 + math.sin(a + t * .9) * .203, L1 - .06 - t * .6) for t in np.linspace(0, 1, 9)], .012, 'aco', 4))
        cano += [tubo([(.10, 2.045, L0 + 1.10), (.10, 2.09, L0 + 1.02), (.10, 2.09, L0 + .84), (.10, 2.07, L0 + .76)], .016, 'cromo', 6), tubo([(-.10, 2.045, L0 + 1.10), (-.10, 2.09, L0 + 1.02), (-.10, 2.09, L0 + .84), (-.10, 2.07, L0 + .76)], .016, 'cromo', 6)]
        tub = arvore(cano[0])
        cano += palavra(tub, 'BUM!', .25, (1, 1.80, -.10), *LADO, fonte='shrikhand', mat='amarelo') + palavra(tub, 'BUM!', .25, (-1, 1.80, -.10), (0, 0, 1), (0, 1, 0), fonte='shrikhand', mat='amarelo')
    c.extras['cano'] = cano
    c += lados(bvh, 9, .66, -.14, .165, 1.5, D=D)
    c.info.update(bocal=[(1.12, .355, -.95), (-1.12, .355, -.95)], boca=(0, 1.78, 1.30), cofre=dict(pos=(0, .34, 1.585), larg=1.12, comp=1.04, alt=.68), cano=.62)
    r = lambda R, w, a: aro(a, w, 'canhao', D) + pneu(R, w, a, 'rua', D, 'BIG BLOCK', 'letra')
    c.extras['roda_d'] = r(.44, .36, .285); c.extras['roda_t'] = r(.48, .44, .295)
    for k, (x, y, z, R, w) in enumerate(rod):
        c += dois(move(freio((.285, .295)[k], w, D), x, y, z)) if D else []


# ============================================================== 3. BESOURO: fusca de trilha, motor atrás
def besouro(c):
    D = c.det
    g = dict(
        yb=[(-1.75, .52), (-1.3, .36), (1.2, .34), (1.72, .50)],
        ws=[(-1.75, .44), (-1.2, .66), (0, .76), (1.0, .66), (1.72, .36)],
        wm=[(-1.75, .50), (-1.2, .73), (-.2, .82), (.5, .80), (1.1, .66), (1.72, .38)],
        ym=[(-1.75, .68), (0, .66), (1.72, .64)],
        wt=[(-1.75, .42), (-1.2, .64), (-.2, .76), (.5, .74), (1.1, .54), (1.72, .27)],
        yt=[(-1.75, .84), (-1.2, .99), (-.2, 1.0), (.5, .98), (1.1, .90), (1.72, .74)],
        yc=[(-1.75, .92), (-1.2, 1.12), (-.2, 1.10), (.5, 1.09), (1.0, 1.03), (1.45, .92), (1.72, .78)],
    )
    zs = [-1.75, -1.64, -1.25, -.8, -.2, .4, .8, 1.15, 1.45, 1.66, 1.72]
    corpo, lisa = pele(D, lambda n: suaviza(chapa_guias(g, zs, ['pintura', 'carbono', 'branco'], lambda i, j: 1 if j <= 1 else 2 if j == 5 and i >= 5 else 0, n), 50)); bvh = arvore(corpo)
    c.info['rodas'] = rod = [(.80, .45, 1.18, .45, .34), (.80, .47, -1.18, .47, .40)]
    cava(corpo, arredonda([(-.60, .66), (.60, .66), (.64, -.86), (-.64, -.86)], .10, 3), 'y', .50, 1.8, 'forro')
    T = [
        (.80, [(.72, .93), (.70, .985), (.665, 1.02), (.60, 1.05), (.28, 1.085), (0, 1.09)]),
        (.42, [(.765, .93), (.75, .985), (.665, 1.36), (.585, 1.46), (.28, 1.52), (0, 1.53)]),
        (.32, [(.77, .93), (.755, .985), (.665, 1.39), (.585, 1.495), (.28, 1.56), (0, 1.57)]),
        (.02, [(.775, .93), (.76, .985), (.66, 1.41), (.58, 1.52), (.28, 1.595), (0, 1.61)]),
        (-.09, [(.775, .93), (.76, .985), (.66, 1.41), (.58, 1.52), (.28, 1.597), (0, 1.612)]),
        (-.17, [(.77, .93), (.757, .985), (.657, 1.407), (.577, 1.515), (.28, 1.593), (0, 1.608)]),
        (-.46, [(.76, .93), (.745, .985), (.645, 1.375), (.565, 1.48), (.28, 1.56), (0, 1.575)]),
        (-.58, [(.75, .93), (.735, .985), (.635, 1.34), (.55, 1.44), (.28, 1.525), (0, 1.54)]),
        (-.68, [(.735, .93), (.72, .985), (.62, 1.30), (.525, 1.40), (.27, 1.48), (0, 1.495)]),
        (-1.03, [(.68, .93), (.655, .98), (.565, 1.13), (.465, 1.21), (.25, 1.275), (0, 1.285)]),
        (-1.26, [(.61, .91), (.585, .95), (.50, 1.03), (.41, 1.08), (.22, 1.13), (0, 1.14)]),
        (-1.42, [(.54, .87), (.515, .90), (.43, .96), (.35, .99), (.20, 1.03), (0, 1.04)]),
    ]
    v, b = estufa(T, {(0, 1), (0, 3), (0, 4), (1, 1), (2, 1), (3, 1), (5, 1), (8, 3), (8, 4)}, D, ('pintura', 'vidro', 'branco'), lambda i, j: 2 if j == 4 and 1 <= i <= 7 else 0,
                  {1: .5, 2: .25, 3: .25}, {0: .3, 1: .45, 2: .2, 8: .45, 9: .3}, .010, 'cromo')
    c.vidro.append(v); c += b
    for s in (1, -1):
        c += banco(s * .30, .52, -.26, D, .86)
    c += piloto(.30, .60, -.20, D, (1.02, .20, .15, .42), .92) + volante(.30, 1.02, .20, D, .15) + painel(.30, .97, .52, 1.14, D, (0,))
    # para-lamas estufados
    for (x, y, z, r, larg) in rod:
        t = 1 if z > 0 else -1
        prof = [(-.64, .02), (-.54, .20), (-.32, .345), (0, .405), (.32, .325), (.55, .19), (.68, .03)]
        secs = []
        for u, h in prof:
            zz = z + u * t * 1.02; w0, w1 = .36, .62 + h * 1.04
            secs.append([(px, py, zz) for px, py in ((w0, .46), (w1, .46), (w1 + .015, .50 + h * .55), (w1 - .05, .56 + h * 1.0), (w1 - .20, .60 + h * 1.22), (w0, .60 + h * 1.12))])
        k = 6; ff = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(len(secs) - 1) for j in range(k - 1)]
        pl, li = pele(D, lambda n: suaviza(subdivide(malha([p for q in secs for p in q], ff + [tuple(range(k)), tuple(range((len(secs) - 1) * k, len(secs) * k))], 'pintura'), n), 60))
        if t > 0:
            fr = arvore(pl)
        else:
            tr = arvore(pl)
        booleana(pl, cilindro((1.12, y, z), r + .02, 1.0, 'x', 'vao', 44 if D else 32, r2=r + .10)); suaviza(pl, 40); li.aplica(pl)
        aro_ = cordao(pl, .013, 'preto', {'vao'}, 6 if D else 4, .05 if D else .09, 1, .5)
        c += par(pl) + [q for o in aro_ for q in par(o)]
    # caixas de roda também no corpo, tampa do motor atrás
    if D:
        cont = arredonda([(-.41, .60), (.41, .60), (.345, 1.075), (-.345, 1.075)], [.09, .09, .10, .10], 5)
        capo = abre(corpo, cont, 'z', -1.06, -2.4, 'cofre', .009, .020, para=-1)
        suaviza(capo, 40); lisa.aplica(capo); gre = []
        for s in (1, -1):                                                  # guelras da tampa
            for k in range(5):
                q = arredonda([(-.11, -.012), (.11, -.012), (.11, .012), (-.11, .012)], .011, 3)
                gre.append(adesivo(bvh, q, [tuple(range(len(q)))], (s * .17, .985 - k * .042, -3.0), *TRAS, 'interno', .003, .05))
        gre += palavra(bvh, 'BESOURO', .10, (0, .72, -3.0), *TRAS, mat='cromo', fonte='shrikhand')      # vai com a tampa
        gre += [caixa(0, .655, -1.755, .12, .03, .03, 'cromo', .010, 2)]
        c.capos['capo'] = dict(obs=[capo] + gre, pivo=(0, 1.075, -1.40), eixo='x', ang=1.45)
        c += [tubo([(0, altura(bvh, 0, z) + .006, z) for z in np.linspace(1.36, 1.58, 6)], .011, 'cromo', 6), caixa(0, altura(bvh, 0, 1.62) + .012, 1.64, .07, .022, .05, 'cromo', .008, 2)]
    else:
        c += vinco(bvh, arredonda([(-.41, .60), (.41, .60), (.345, 1.075), (-.345, 1.075)], .09, 3), (0, 0, 0), *TRAS, .016, 'vao', .003, .14, True, longe=3) + palavra(bvh, 'BESOURO', .10, (0, .72, -3.0), *TRAS, mat='cromo', fonte='shrikhand', D=0)
        for s in (1, -1):
            for k in range(4):
                c += [adesivo(bvh, [(-.11, -.013), (.11, -.013), (.11, .013), (-.11, .013)], [(0, 1, 2, 3)], (s * .17, .98 - k * .050, -3.0), *TRAS, 'interno', .004, .11)]
    c += risco(bvh, de_cima(arredonda([(-.50, .74), (.50, .74), (.40, 1.30), (.24, 1.63), (-.24, 1.63), (-.40, 1.30)], [.08, .08, .3, .12, .12, .3], 5)), CIMA, D, .008, (0, 1.5, 0), True)
    for (x, y, z, r, larg) in rod:
        for s in (1, -1):
            booleana(corpo, cilindro((s * 1.10, y, z), r + .06, 1.0, 'x', 'vao', 30))
    termina(c, corpo, lisa, 50); c += [corpo]
    # estribos, faróis, piscas, lanternas
    c += par(folha(arredonda([(.60, .64), (.93, .60), (.93, -.62), (.60, -.66)], .08, 3), 'y', .345, .395, 'carbono', .010, D))
    if D:
        c += [caixa(s * .80, .398, .0 + (k - 5) * .105, .20, .008, .03, 'aco', .002, 1) for s in (1, -1) for k in range(11)] + par(tubo([(.94, .372, .58), (.94, .372, -.60)], .012, 'cromo', 6))
    for s in (1, -1):
        o, le = farol(s * .80, .735, 1.745, .122, D, prof=.10); c += o; c.vidro += le
        c += [giro([(.128, .0), (.134, -.10), (.10, -.24), (.02, -.32)], 'z', (s * .80, .735, 1.74), 'pintura', 28 if D else 14, tampa=False)]
        if D:
            c += [giro([(.002, .055), (.028, .045), (.036, .0), (.040, -.05), (.02, -.10)], 'z', (s * .80, altura(fr, .80, 1.42) + .02, 1.46), ['pisca', 'pisca', 'cromo', 'cromo'], 14, tampa=False)]
        c += [giro([(.002, -.055), (.055, -.045), (.078, -.01), (.086, .0), (.090, .03), (.070, .12)], 'z', (s * .80, .775, -1.72), ['lanterna', 'lanterna', 'cromo', 'cromo', 'pintura'], 20 if D else 10, tampa=False)]
    # proteção tubular, faróis de milha, barra no teto
    n = 12 if D else 6; f = lambda ps, r, m='friso': tubo(resample(ps, .07 if D else .2, alisa=2), r, m, n)
    c += [f([(-.54, .42, 1.66), (-.54, .46, 1.84), (-.50, .56, 1.98), (-.34, .76, 2.02), (0, .79, 2.03), (.34, .76, 2.02), (.50, .56, 1.98), (.54, .46, 1.84), (.54, .42, 1.66)], .036), f([(-.50, .54, 1.97), (0, .54, 2.00), (.50, .54, 1.97)], .030)]
    c += [folha(arredonda([(-.42, .36), (.42, .36), (.34, .50), (-.34, .50)], .04, 3), 'z', 1.88, 1.90, 'friso', .004, D)]
    for s in (1, -1):
        o, le = farol(s * .19, .655, 2.03, .078, D, prof=.06, mat='preto'); c += o; c.vidro += le
        c += [giro([(.09, .0), (.085, -.06), (.03, -.09)], 'z', (s * .19, .655, 2.02), 'preto', 20 if D else 10, tampa=False)]
    if D:
        c += [f([(s * .52, 1.50, .28), (s * .47, 1.655, .25), (0, 1.70, .25)], .020, 'preto') for s in (1, -1)]
        c += [tubo([(s * .43, 1.50 + .055, z), (s * .43, 1.655, z)], .012, 'cromo', 6) for s in (1, -1) for z in (-.05, -.48)] + [tubo([(s * .43, 1.655, .02), (s * .43, 1.655, -.54)], .014, 'cromo', 8) for s in (1, -1)]
        c += [tubo([(-.43, 1.657, z), (.43, 1.657, z)], .011, 'madeira', 6) for z in (-.02, -.14, -.26, -.38, -.50)]
    else:
        c += [tubo([(-.52, 1.49, .27), (-.45, 1.675, .27), (.45, 1.675, .27), (.52, 1.49, .27)], .022, 'preto', 6)]
    for x in (-.33, -.11, .11, .33):
        o, le = farol(x, 1.755, .30, .074, D, prof=.06, mat='preto'); c += o; c.vidro += le
        c += [giro([(.086, .0), (.080, -.07), (.03, -.10)], 'z', (x, 1.755, .295), 'preto', 20 if D else 10, tampa=False)]
    # traseira: barra e dois escapes
    c += [f([(-.60, .44, -1.60), (-.58, .44, -1.92), (-.44, .44, -2.02), (.44, .44, -2.02), (.58, .44, -1.92), (.60, .44, -1.60)], .034)] + par(f([(.30, .44, -2.02), (.30, .58, -1.99), (.36, .62, -1.86)], .026))
    c += par(tubo([(.15, .50, -1.60), (.15, .47, -1.86), (.15, .47, -2.03)], .040, 'cromo', 14 if D else 7)) + par(giro([(.032, 0), (.032, .08), (.002, .08)], 'z', (.15, .47, -2.032), 'interno', 12, tampa=False))
    # portas, frisos, maçanetas, retrovisores
    c += dois(risco(bvh, arredonda([(-.72, .97), (-.70, .46), (.06, .46), (.13, .97)], [0, .10, .12, 0], 4), LADO, D))
    if D:
        c += dois(macaneta(lateral(bvh, .90, .02) - .004, .90, .02, D, .13)) + dois(vinco(bvh, [(-1.30, .80), (-.8, .865), (0, .885), (.9, .87)], (0, 0, 0), *LADO, .016, 'cromo', .007))
        c += dois(tubo([(.665, 1.40, .30), (.668, 1.425, .0), (.655, 1.395, -.45), (.62, 1.30, -.68)], .010, 'cromo', 6))
        c += [tubo([(-.72, 1.02, .70), (-.76, 1.85, .52)], .005, 'preto', 5)]
        for s in (1, -1):
            c += [tubo([(s * .34, 1.10, .795), (s * .22, 1.27, .665)], .006, 'preto', 5), tubo([(s * .14, 1.20, .725), (s * .34, 1.30, .60)], .005, 'preto', 5)]
    for s in (1, -1):
        c += [tubo([(s * .74, 1.02, .62), (s * .88, 1.10, .62)], .011, 'cromo', 6), giro([(.002, .035), (.05, .025), (.070, .0), (.066, -.008)], 'z', (s * .94, 1.13, .62), 'cromo', 20 if D else 10, tampa=False), virada(giro([(.066, 0), (.002, .001)], 'z', (s * .94, 1.13, .612), 'refletor', 20 if D else 10, tampa=False), (0, 0, -1))]
    c += lados(bvh, 10, .69, .06, .175, 1.3, D=D) + numero(bvh, 10, (0, 1.6, 1.10), (1, 0, 0), (0, .35, -1), .17, D=D)
    c.info.update(bocal=[(.15, .47, -2.05), (-.15, .47, -2.05)], cofre=dict(pos=(0, .60, -1.40), larg=.76, comp=.62, alt=.44))
    r = lambda R, w: aro(.255, w, 'besouro', D) + pneu(R, w, .255, 'terra', D, 'BAJA', 'branco')
    c.extras['roda_d'] = r(.45, .34); c.extras['roda_t'] = r(.47, .40)
    if D:
        for x, y, z, R, w in rod:
            c += dois(move(freio(.255, w, D, 'amarelo'), x, y, z)) + dois([mola((.60, y + .05, z - .10), (.52, y + .42, z - .04), .05, .010, 6, 'amarelo', D), tubo([(.60, y + .02, z - .10), (.52, y + .44, z - .04)], .02, 'cromo', 8), tubo([(.74, y, z), (.40, y + .04, z)], .03, 'ferro', 8)])


# ============================================================== 4. GATUNO: furtivo facetado, com um ímã no teto
def gatuno(c):
    D = c.det

    def faceta(verts, faces, mats, idx, b=.016):
        n = len(verts)
        V = list(verts) + [(-x, y, z) for x, y, z in verts]; F, M = [], []
        for q, m in zip(faces, idx):
            F.append(q); M.append(m); F.append(tuple(i + n if verts[i][0] > 0 else i for i in reversed(q))); M.append(m)
        ob = malha(V, F, mats, M, suave=False)
        bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(ob.data); bm.free()
        return ob
    A = [
        (.30, .29, 2.20), (.92, .33, 1.88), (1.03, .43, 1.42), (.99, .38, .0), (1.05, .45, -1.42), (.96, .43, -2.18),       # 0-5 soleira
        (.27, .50, 2.12), (.87, .66, 1.68), (.99, .82, 1.12), (.95, .75, .10), (1.05, .92, -1.18), (.91, .94, -2.12),        # 6-11 ombro
        (.0, .54, 2.14), (.0, .82, .96), (.54, .84, .96), (.64, .87, .28), (.71, .97, -1.05), (.61, .97, -2.05), (.0, 1.0, -2.05),   # 12-18 topo
        (.0, .21, 2.14), (.0, .23, -2.12), (1.0, .60, .55), (1.01, .66, -.62),                                                # 19-20 fundo, 21-22 dobra da porta
    ]
    F = [(0, 1, 7, 6), (1, 2, 8, 7), (2, 3, 21), (2, 21, 8), (8, 21, 9), (3, 22, 9, 21), (3, 4, 22), (22, 4, 10), (9, 22, 10), (4, 5, 11, 10), (6, 7, 14), (6, 14, 13, 12), (7, 8, 14), (8, 15, 14), (8, 9, 15), (9, 10, 16, 15), (10, 11, 17, 16),
         (13, 14, 15, 16, 17, 18), (5, 20, 18, 17, 11), (19, 0, 6, 12), (19, 20, 5, 4, 3, 2, 1, 0)]
    M = [1] + [0] * 16 + [1] * 4
    corpo = faceta(A, F, ['pintura', 'carbono'], M); bisel(corpo, .016 if D else .02, 2 if D else 1, 6); suaviza(corpo, 14)
    lisa, bvh = Lisa(corpo), arvore(corpo)
    c.info['rodas'] = rod = [(.82, .43, 1.36, .43, .34), (.82, .46, -1.36, .46, .42)]
    cava(corpo, [(-.44, .86), (.44, .86), (.50, .20), (.46, -.90), (-.46, -.90), (-.50, .20)], 'y', .30, 1.6, 'forro')
    # capota: máscara de vidro com colunas finas
    B = [(.0, .79, 1.04), (.50, .82, .98), (.63, .87, .28), (.59, .965, -1.0), (.0, .99, -1.36), (.0, 1.19, .06), (.35, 1.17, .02), (.40, 1.145, -.50), (.0, 1.17, -.56)]
    cap = faceta(B, [(0, 1, 6, 5), (1, 2, 6), (2, 3, 7, 6), (3, 4, 8, 7), (5, 6, 7, 8)], ['vidro', 'pintura', 'carbono'], [0, 0, 0, 2, 1])
    moldura(cap, 'vidro', .026, 'carbono'); bisel(cap, .006, 1, 8) if D else None; suaviza(cap, 12)
    v, b = separa_vidro(cap, .02, .006, det=D); c.vidro.append(v); c += [cap] + b
    c += banco(0, .30, -.36, D, .80, 'banco') + piloto(0, .305, -.30, D, (.74, .08, .12, .42), .84, 'mostrador', 27) + volante(0, .74, .08, D, .12) + painel(0, .76, .42, .84, D, (-.14, 0, .14))
    # capô da frente em duas metades, que abrem como asas
    cont = [(-.374, 1.05), (.374, 1.05), (.374, 1.70), (.24, 1.98), (-.24, 1.98), (-.374, 1.70)]
    if D:
        cap2 = abre(corpo, cont, 'y', .24, 1.6, 'cofre', .010, .020)
        yd = altura(bvh, .374, 1.06), altura(bvh, .374, 1.69); ei = np.array((0, yd[1] - yd[0], .63)); ei = [round(float(q), 5) for q in ei / np.linalg.norm(ei)]    # a dobradiça acompanha a queda do bico
        for s, nome in ((1, 'capo_e'), (-1, 'capo_d')):
            q = copia(cap2); booleana(q, prisma([(s * .004, .8), (s * .8, .8), (s * .8, 2.4), (s * .004, 2.4)] if s > 0 else [(s * .8, .8), (s * .004, .8), (s * .004, 2.4), (s * .8, 2.4)], 'y', 0, 2, 'forro'), 'INTERSECT')
            suaviza(q, 14); lisa.aplica(q)
            li = vinco(bvh, de_cima([(s * .08, 1.14), (s * .31, 1.14), (s * .31, 1.62), (s * .10, 1.82)]), (0, 1.5, 0), *CIMA, .010, 'luz', .003, fecha=True)
            c.capos[nome] = dict(obs=[q] + li, pivo=(s * .374, yd[0], 1.06), eixo=ei, ang=-s * 1.70)
        bpy.data.objects.remove(cap2)
    else:
        c += vinco(bvh, de_cima(cont), (0, 1.5, 0), *CIMA, .014, 'vao', .003, .2, True) + vinco(bvh, de_cima([(0, 1.05), (0, 1.98)]), (0, 1.5, 0), *CIMA, .014, 'vao', .003, .2)
    c += [folha([(-.58, .98), (.58, .98), (.55, 1.66), (.32, 2.06), (-.32, 2.06), (-.55, 1.66)], 'y', .195, .245, 'cofre', .01, D)] if D else []
    for x, y, z, R, w, a0, a1, esp in ((.60, .43, 1.36, .485, .44, 22, 158, .06), (.62, .46, -1.36, .525, .46, 14, 166, .05)):
        q = para_lamas(x, y, z, R, w, 'pintura', a0, a1, esp, 5); pinta(q, lambda n, cc, m: (cc[1] - y) ** 2 + (cc[2] - z) ** 2 < (R + .012) ** 2, 'vao'); bisel(q, .008, 1, 20) if D else None
        c += dois(suaviza(q, 10))
    caixas_de_roda(corpo, rod, .06, .05, n=8 if not D else 10)
    # traseira recuada
    cava(corpo, arredonda([(-.80, .60), (.80, .60), (.74, .86), (-.74, .86)], .02, 1), 'z', -2.02, -2.6, 'interno')
    termina(c, corpo, lisa, 14); c += [corpo]
    c += cordao(corpo, .010, 'carbono', {'vao'}, 5 if D else 4, .08 if D else .2, 0, .5)
    # olhos de LED, frisos acesos do time, lanternas
    for s in (1, -1):
        for k in range(2):
            a, b2 = (.36, .455 - k * .055, 2.075 + k * .012), (.80, .575 - k * .075, 1.745 + k * .02)
            c += [tubo([(s * a[0], a[1], a[2]), (s * b2[0], b2[1], b2[2]), (s * (b2[0] + .09), b2[1] + .05 - k * .04, b2[2] - .12)], .014 if k else .020, 'led', 6 if D else 4)]
    c += par(tubo([(.993, .838, 1.10), (.955, .768, .10), (1.055, .938, -1.17), (.915, .958, -2.12)], .014, 'luz', 6 if D else 4))
    c += [tubo([(-.78, .845, -2.10), (.78, .845, -2.10)], .016, 'lanterna', 6 if D else 4), tubo([(-.82, .615, -2.10), (-.40, .615, -2.10)], .014, 'lanterna', 6 if D else 4), tubo([(.82, .615, -2.10), (.40, .615, -2.10)], .014, 'lanterna', 6 if D else 4)]
    if D:
        for i in range(-7, 8):                                              # colmeia da traseira
            for j in range(3):
                x, y = i * .098 + (.049 if j % 2 else 0), .665 + j * .066
                if abs(x) < .73:
                    c += [giro([(.050, -.012), (.050, .012), (.042, .012), (.042, -.012)], 'z', (x, y, -2.045), 'fosco', 6, tampa=False)]
    c += palavra(bvh, 'GATUNO', .10, (0, .535, -3), *TRAS, mat='luz', fonte='barlow-800i', aperta=1.1, D=D)
    c += [folha([(-1.80, .22), (-2.30, .36), (-2.32, .40), (-2.05, .40), (-1.80, .30)], 'x', -.86, .86, 'carbono', .006, D)] + [folha([(-1.9, .20), (-2.36, .28), (-2.34, .44), (-2.0, .36)], 'x', x - .008, x + .008, 'carbono', 0) for x in (-.54, -.18, .18, .54)]
    for s in (1, -1):
        c += [caixa(s * .40, .47, -2.17, .32, .10, .10, 'aco', .02 if D else 0, 1), caixa(s * .40, .47, -2.215, .26, .055, .03, 'mostrador', .008 if D else 0, 1)]
    # aletas da tampa de trás
    for k in range(5 if D else 3):
        z = -1.34 - k * (.14 if D else .22)
        q = [(-.50 + k * .02, z), (0, z - .16), (.50 - k * .02, z), (.50 - k * .02, z - .05), (0, z - .21), (-.50 + k * .02, z - .05)]
        c += [folha(q, 'y', altura(bvh, 0, z) + .004, altura(bvh, 0, z) + .034, 'fosco', .006, D)]
    # portas e tomadas laterais
    c += dois(risco(bvh, [(-.70, .44), (-.66, .74), (-.30, .775), (.52, .84), (.56, .62), (.40, .44)], LADO, D, fecha=True)) + dois(risco(bvh, [(-.60, .56), (.30, .66)], LADO, D, .014, mat='luz'))
    if D:
        c += dois(vinco(bvh, [(-.02, 1.22), (.38, 1.28)], (0, 0, 0), *LADO, .006))
        for s in (1, -1):
            c += [folha([(-.72 - k * .07, .50), (-.76 - k * .07, .74), (-.79 - k * .07, .745), (-.75 - k * .07, .50)], 'x', s * .93, s * 1.02, 'carbono', .003, 1) for k in range(4)]
    c += dois([folha([(.40, .90), (.60, .94), (.62, 1.0), (.44, 1.0)], 'x', .86, .98, 'pintura', .010, D), folha([(.44, .86), (.54, .86), (.52, .92), (.46, .92)], 'x', .62, .88, 'carbono', .004, D)])
    # ímã em ferradura, polos para a frente
    y, rx = 1.42, .60; m = 28 if D else 14; n = 22 if D else 12
    arco = [(math.cos(PI * i / m) * rx, y - .05 * math.sin(PI * i / m), -1.12 - math.sin(PI * i / m) * .74) for i in range(m + 1)]
    c += [tubo([(rx, y, .16)] + arco + [(-rx, y, .16)], .150, 'pintura', n, achata=.86)]
    c += par(giro([(.002, .175), (.13, .175), (.152, .155), (.156, -.17), (.150, -.175)], 'z', (rx, y, .30), 'cromo', n, tampa=False))
    for z in ((-.06, -.15, -.24, -.33, -.42) if D else (-.10, -.26, -.42)):
        c += par(giro([(.146, -.034), (.180, -.024), (.180, .024), (.146, .034)], 'z', (rx, y, z), 'cobre' if D else ('luz' if z == -.26 else 'preto'), n, tampa=False))
    if D:
        c += par(giro([(.150, -.012), (.190, -.010), (.190, .010), (.150, .012)], 'z', (rx, y, .06), 'luz', n, tampa=False)) + par(giro([(.150, -.012), (.190, -.010), (.190, .010), (.150, .012)], 'z', (rx, y, -.52), 'luz', n, tampa=False))
        c += [tubo([(s * .50, 1.30, -.24), (s * .42, 1.20, -.40), (s * .40, 1.10, -.62), (s * .46, .97, -.80)], .016, 'costura', 6) for s in (1, -1)]
    c += par(folha([(-1.24, .92), (-1.10, 1.34), (-.90, 1.34), (-.86, .92)], 'x', .565, .635, 'carbono', .010, D)) + par(folha([(-.10, .84), (-.10, 1.34), (.06, 1.34), (.14, .84)], 'x', .575, .625, 'carbono', .010, D))
    # garras do para-choque
    c += par(tubo([(.62, .40, 1.86), (.68, .36, 2.16), (.58, .36, 2.34), (.48, .37, 2.40)], .045, 'friso', 12 if D else 6))
    c += lados(bvh, 5, .60, -.02, .13, 1.5, D=D)
    c.info.update(bocal=[(.40, .47, -2.24), (-.40, .47, -2.24)], ima=[(.60, 1.42, .50), (-.60, 1.42, .50)], cofre=dict(pos=(0, .24, 1.44), larg=.92, comp=.78, alt=.50, bico=.32, esc=.87))
    r = lambda R, w, a: aro(a, w, 'gatuno', D) + pneu(R, w, a, 'liso', D)
    c.extras['roda_d'] = r(.43, .34, .30); c.extras['roda_t'] = r(.46, .42, .32)
    if D:
        for k, (x, y, z, R, w) in enumerate(rod):
            c += dois(move(freio((.30, .32)[k], w, D, 'amarelo'), x, y, z))


# ============================================================== 5. BRUTUS: picape gigante a diesel
def brutus(c):
    D = c.det
    yb = [(-2.0, 1.16), (-1.6, 1.10), (1.6, 1.10), (2.0, 1.16)]
    L = [
        (0, yb), (.76, yb), ([(-2.0, .83), (0, .87), (2.0, .81)], [(-2.0, 1.21), (-1.6, 1.16), (1.6, 1.16), (2.0, 1.21)], .75),
        ([(-2.0, .875), (-1.3, .915), (0, .905), (1.3, .915), (2.0, .855)], 1.34),
        ([(-2.0, .885), (-1.3, .925), (0, .915), (1.3, .925), (2.0, .865)], 1.50, .85),
        ([(-2.0, .845), (-1.3, .875), (0, .865), (1.3, .87), (2.0, .815)], [(-2.0, 1.72), (0, 1.70), (.9, 1.72), (1.36, 1.75), (2.0, 1.65)], .7),
        ([(-2.0, .72), (0, .74), (2.0, .69)], [(-2.0, 1.735), (0, 1.715), (.9, 1.735), (1.36, 1.765), (2.0, 1.66)], .4),
        (.40, [(-2.0, 1.735), (0, 1.72), (.95, 1.76), (1.45, 1.80), (2.0, 1.685)], .5),
        (0, [(-2.0, 1.735), (0, 1.725), (.95, 1.775), (1.45, 1.82), (2.0, 1.70)]),
    ]
    zs = [-2.0, -1.93, -1.4, -.85, -.3, .35, .92, 1.36, 1.72, 1.92, 2.0]
    corpo, lisa = pele(D, lambda n: lataria(L, zs, ['pintura', 'carbono', 'branco'], lambda i, j: 1 if j <= 1 else 2 if j == 7 and i >= 6 else 0, n, {0: .95, 9: .5, 10: .95})); bvh = arvore(corpo); R1 = .78
    c.info['rodas'] = rod = [(.97, R1, 1.36, R1, .56), (.97, R1, -1.36, R1, .56)]
    cava(corpo, arredonda([(-.68, -.80), (.68, -.80), (.68, -1.90), (-.68, -1.90)], .04, 2), 'y', 1.42, 2.4, 'fosco')
    cava(corpo, arredonda([(-.66, .66), (.66, .66), (.68, -.56), (-.68, -.56)], .06, 2), 'y', 1.24, 2.4, 'forro')
    cava(corpo, arredonda([(-.74, 1.30), (.74, 1.30), (.74, 1.615), (-.74, 1.615)], .04, 3), 'z', 1.88, 2.4, 'interno')
    T = [
        (.93, [(.735, 1.68), (.73, 1.715), (.705, 1.745), (.645, 1.765), (.28, 1.79), (0, 1.795)]),
        (.46, [(.785, 1.68), (.775, 1.715), (.685, 2.18), (.62, 2.255), (.28, 2.295), (0, 2.30)]),
        (.35, [(.79, 1.68), (.78, 1.715), (.685, 2.215), (.625, 2.29), (.28, 2.32), (0, 2.325)]),
        (0, [(.795, 1.68), (.785, 1.715), (.69, 2.22), (.63, 2.30), (.28, 2.33), (0, 2.335)]),
        (-.36, [(.795, 1.68), (.785, 1.715), (.69, 2.215), (.63, 2.295), (.28, 2.325), (0, 2.33)]),
        (-.48, [(.795, 1.68), (.785, 1.715), (.685, 2.205), (.625, 2.28), (.28, 2.31), (0, 2.315)]),
        (-.56, [(.79, 1.68), (.78, 1.715), (.68, 2.185), (.615, 2.255), (.28, 2.29), (0, 2.295)]),
        (-.70, [(.785, 1.68), (.775, 1.70), (.735, 1.74), (.66, 1.76), (.28, 1.765), (0, 1.765)]),
    ]
    v, b = estufa(T, {(0, 1), (0, 3), (0, 4), (1, 1), (2, 1), (3, 1), (6, 3), (6, 4)}, D, vincos={1: .7, 2: .5, 3: .5}, vincos_z={0: .5, 1: .7, 2: .4, 4: .4, 6: .7}, borracha=.011)
    c.vidro.append(v); c += b
    if D:
        c += dois(tubo([(.772, 1.73, .53), (.705, 2.14, .47)], .012, 'preto', 6))
    for s in (1, -1):
        c += banco(s * .34, 1.28, -.26, D, .92)
    c += piloto(.34, 1.36, -.20, D, (1.80, .28, .17, .42), .95, 'amarelo') + volante(.34, 1.80, .28, D, .17) + painel(.34, 1.75, .60, 1.30, D, (-.13, 0, .13))
    # capô
    cont = arredonda([(-.60, .97), (.60, .97), (.60, 1.88), (-.60, 1.88)], .05, 4)
    S = [(1.72, .22, 1.895), (1.64, .24, 1.925), (1.35, .24, 1.915), (1.10, .22, 1.855), (1.00, .20, 1.79)]
    sc = chapa([(z, [(w * 1.10, 1.74), (w * 1.08, 1.80), (w, y - .025), (w * .62, y), (0, y + .004)]) for z, w, y in S], ['pintura', 'vao'], lambda i, j: 0, 3 if D else 1, {1: .5, 2: .5}, {0: 1, 1: .3})
    pinta(sc, lambda n, q, m: n[2] > .7 and q[1] > 1.82, 'vao'); suaviza(sc, 40); bo = cordao(sc, .010, 'friso', {'vao'}, 6 if D else 4, .03 if D else .1, 1, .1)
    if D:
        capo = abre(corpo, cont, 'y', 1.62, 2.6, 'cofre', .010, .026)
        cava(corpo, arredonda([(-.565, .99), (.565, .99), (.565, 1.855), (-.565, 1.855)], .04, 3), 'y', 1.135, 2.0, 'cofre')
        suaviza(capo, 32); lisa.aplica(capo)
        c.capos['capo'] = dict(obs=[capo, sc] + bo + palavra(bvh, 'DIESEL', .15, (0, 2.4, 1.80), (1, 0, 0), (0, 0, -1), mat='preto', aperta=1.1) + [caixa(0, altura(bvh, 0, 1.86) + .004, 1.875, .16, .03, .04, 'cromo', .01, 1)], pivo=(0, 1.735, .98), eixo='x', ang=-1.05)
    else:
        c += [sc] + bo + vinco(bvh, de_cima(cont), (0, 2.3, 0), *CIMA, .018, 'vao', .003, .18, True, longe=.4)
    caixas_de_roda(corpo, [(.97, R1, z, R1, .56) for z in (1.36, -1.36)], .055, .07, n=52 if D else 36)
    termina(c, corpo, lisa); c += [corpo]
    # alargadores de para-lama com parafusos
    for z in (1.36, -1.36):
        q = para_lamas(.80, R1, z, R1 + .06, .26, 'carbono', 28, 152, .045, 28 if D else 14); c += dois(q)
        if D:
            c += dois([cilindro((1.062, R1 + math.sin(a) * (R1 + .075), z + math.cos(a) * (R1 + .075)), .016, .012, 'x', 'aco', 6) for a in np.linspace(math.radians(34), math.radians(146), 9)])
    # frente: grade, faróis quadrados, para-choque de aço, guincho
    if D:
        c += grelha(-.40, .40, 1.31, 1.60, 1.90, 18, 7, .008, 'fosco')
    c += [caixa(x, 1.457, 1.955, .035, .30, .05, 'cromo', .006 if D else 0, 1) for x in ((-.36, -.27, -.18, -.09, 0, .09, .18, .27, .36) if D else (-.32, -.16, 0, .16, .32))]
    for s in (1, -1):
        c += [caixa(s * .575, 1.457, 1.95, .30, .30, .07, 'cromo', .02 if D else 0, 2)]
        for k in (-.068, .068):
            c += [caixa(s * .575, 1.457 + k, 1.985, .24, .115, .02, 'refletor', .012 if D else 0, 2)]
            c += [cilindro((s * .575 + dx, 1.457 + k, 1.999), .036, .012, 'z', 'farol', 18 if D else 8, b=.004 if D else 0) for dx in (-.058, .058)]; l_ = caixa(s * .575, 1.457 + k, 2.008, .25, .122, .012, 'lente', .005 if D else 0, 1); c.vidro.append(l_)
    c += [caixa(0, 1.12, 2.06, 1.62, .24, .20, 'friso', .035 if D else .02, 2 if D else 1), caixa(0, 1.12, 2.165, .60, .13, .03, 'interno', .01 if D else 0, 1)]
    for s in (1, -1):
        for k in range(3):
            q = [(s * (.40 + k * .13), 1.01), (s * (.46 + k * .13), 1.01), (s * (.52 + k * .13), 1.23), (s * (.46 + k * .13), 1.23)]
            c += [virada(malha([(a, b, 2.1625) for a, b in q], [(0, 1, 2, 3)], 'amarelo'), (0, 0, 1))]
        if D:
            c += [giro([(.045, .05), (.06, .03), (.06, -.03), (.045, -.05)], 'z', (s * .72, 1.05, 2.18), 'costura', 16, tampa=False)]
    if D:
        c += [cilindro((0, 1.12, 2.15), .055, .46, 'x', 'aco', 20)] + [tubo([(-.21 + k * .0215, 1.12 + math.cos(a) * .058, 2.15 + math.sin(a) * .058) for a in np.linspace(0, 2 * PI, 11)], .007, 'cromo', 4) for k in range(20)] + [tubo([(0, 1.08, 2.20), (0, 1.02, 2.235), (.03, .985, 2.235), (.045, 1.01, 2.23)], .012, 'costura', 7)]
    n = 12 if D else 7; f = lambda ps, r, m='friso': tubo(resample(ps, .08 if D else .25, alisa=2), r, m, n)
    c += [f([(-.44, 1.18, 2.12), (-.44, 1.42, 2.20), (-.38, 1.58, 2.20), (0, 1.60, 2.21), (.38, 1.58, 2.20), (.44, 1.42, 2.20), (.44, 1.18, 2.12)], .036)]
    # traseira
    c += [caixa(0, 1.12, -2.07, 1.60, .20, .16, 'friso', .03 if D else .02, 2 if D else 1)]
    for s in (1, -1):
        c += [caixa(s * .77, 1.44, -2.01, .13, .30, .05, 'lanterna', .015 if D else 0, 2)] + ([caixa(s * .77, 1.41, -2.032, .10, .06, .02, 'branco', .006, 1)] if D else [])
        for k in range(3):
            q = [(s * (.36 + k * .14), 1.03), (s * (.42 + k * .14), 1.03), (s * (.48 + k * .14), 1.21), (s * (.42 + k * .14), 1.21)]
            c += [virada(malha([(a, b, -2.1525) for a, b in q], [(0, 1, 2, 3)], 'amarelo'), (0, 0, -1))]
    if D:
        c += placa(-2.156, 1.12, .34, .12, 'BRU 0003', D)
        c += [caixa(-.60 + k * .12, 1.428, -1.36, .05, .012, 1.04, 'aco', .003, 1) for k in range(11)]
        est = move(gira(aro(.40, .30, 'brutus', 0) + pneu(.52, .30, .40, 'trator', 0), 'z', PI / 2), 0, 1.60, -1.36); c += est
    c += palavra(bvh, 'BRUTUS', .27, (0, 1.475, -3), *TRAS, mat='branco', fonte='shrikhand', D=D) + risco(bvh, arredonda([(-.68, 1.27), (.68, 1.27), (.68, 1.70), (-.68, 1.70)], .03, 2), TRAS, D, .009, fecha=True, longe=3)
    # santantônio, luzes do teto, escapes em pé
    for z in (-.80, -1.02):
        c += [f([(-.74, 1.70, z), (-.70, 2.22, z), (-.60, 2.38, z), (-.46, 2.42, z), (.46, 2.42, z), (.60, 2.38, z), (.70, 2.22, z), (.74, 1.70, z)], .044)]
    c += par(tubo([(.66, 2.32, -.98), (.73, 1.76, -1.82)], .036, 'friso', n)) + par(tubo([(.70, 2.20, -.80), (.70, 2.20, -1.02)], .030, 'friso', n))
    for x in (-.45, -.15, .15, .45):
        o, le = farol(x, 2.535, -.76, .100, D, prof=.08, mat='preto'); c += o; c.vidro += le
        c += [giro([(.116, 0), (.108, -.08), (.04, -.12)], 'z', (x, 2.535, -.765), 'preto', 22 if D else 12, tampa=False)]
    c += par(cilindro((.84, 2.06, -.70), .064, .92, 'y', 'cromo', 22 if D else 12)) + par(giro([(.050, 0), (.050, -.15), (.002, -.15)], 'y', (.84, 2.522, -.70), 'interno', 16, tampa=False)) + par(giro([(.066, .0), (.092, .03), (.092, .46), (.066, .49)], 'y', (.84, 1.66, -.70), 'aco', 22 if D else 12, tampa=False))
    if D:
        c += dois([cilindro((.84 + .093 * math.cos(a), 1.74 + k * .06, -.70 + .093 * math.sin(a)), .014, .014, 'x', 'interno', 8) for k in range(6) for a in (-.5, 0, .5)])
    # portas, degraus, retrovisores
    c += dois(risco(bvh, arredonda([(-.50, 1.69), (-.50, 1.21), (.46, 1.21), (.46, 1.69)], [0, .05, .05, 0], 3), LADO, D, .010)) + dois(vinco(bvh, [(-.55, 1.50), (.56, 1.50)], (0, 0, 0), *LADO, .030, 'fosco', .006, .04 if D else .2))
    if D:
        c += dois(macaneta(lateral(bvh, 1.58, -.32) - .004, 1.58, -.32, D, .15, 'preto'))
        c += dois([caixa(.90, 1.02, 0, .16, .03, .84, 'friso', .01, 1)] + [tubo([(.80, 1.16, z), (.90, 1.02, z)], .016, 'friso', 8) for z in (-.34, .34)])
        c += [tubo([(-.70, 1.76, .86), (-.74, 2.62, .60)], .006, 'preto', 5)]
        for s in (1, -1):
            c += [tubo([(s * .40, 1.80, .90), (s * .22, 2.02, .70)], .007, 'preto', 5)]
    c += dois(retrovisor(1.0, 1.96, .62, D, .16, .22, ((-.20, -.08, 0), (-.20, .08, 0)), 'preto'))
    # chassi, eixos, molas e barras
    c += par(caixa(.36, 1.02, 0, .10, .13, 3.6, 'ferro', .015 if D else 0, 1))
    for z in (1.36, -1.36):
        t = 1 if z > 0 else -1
        c += [cilindro((0, R1, z), .085, 1.46, 'x', 'ferro', 18 if D else 10), giro([(.02, -.25), (.16, -.20), (.23, -.08), (.23, .08), (.16, .20), (.05, .24)], 'z', (.14, R1, z), 'friso', 24 if D else 12)]
        for dz in (-.22, .22):
            c += dois([mola((.52, .82, z + dz), (.50, 1.10, z + dz * 1.15), .062, .013, 5, 'amarelo', D), tubo([(.52, .78, z + dz), (.50, 1.11, z + dz * 1.15)], .024, 'cromo', 10 if D else 5)])
        c += dois([tubo([(.52, .74, z - t * .08), (.38, .98, z - t * .92)], .030, 'amarelo', 10 if D else 5)]) + [tubo([(.14, R1 + .02, z - t * .2), (0, 1.0, 0)], .036, 'aco', 10 if D else 5)]
    c += [caixa(0, .99, 0, .42, .24, .50, 'ferro', .04, 2 if D else 1)]
    c += lados(bvh, 3, 1.36, .10, .145, 1.5, D=D)
    c.info.update(bocal=[(.84, 2.54, -.70), (-.84, 2.54, -.70)], fumaca_cima=True, cofre=dict(pos=(0, 1.135, 1.42), larg=1.08, comp=.82, alt=.60))
    r = lambda: aro(.415, .56, 'brutus', D) + pneu(R1, .56, .415, 'trator', D, 'MONSTRO', 'branco')
    c.extras['roda_d'] = r(); c.extras['roda_t'] = r()


# ============================================================== 6. FOGUETE: bólido com turbina
def foguete(c):
    D = c.det; Y = .74
    perfil = [(-2.06, .54), (-1.95, .585), (-1.6, .635), (-1.1, .655), (-.5, .635), (.1, .59), (.7, .515), (1.2, .43), (1.65, .325), (2.0, .215), (2.25, .12), (2.38, .05), (2.42, .004)]
    eixo_y = [(-2.06, .74), (-.8, .74), (.2, .715), (1.2, .655), (2.42, .575)]
    k = 64 if D else 32; zz = list(np.linspace(-2.06, 2.0, 40 if D else 16)) + [2.12, 2.25, 2.33, 2.38, 2.41, 2.42]
    zz = sorted(set([round(float(z), 4) for z in zz] + [1.72])); v, f, idx = [], [], []
    for z in zz:
        r, y = curva(perfil, z), curva(eixo_y, z)
        for i in range(k):
            t = 2 * PI * i / k; v.append((math.cos(t) * r * 1.02, y + math.sin(t) * r * .94, z))
    for j in range(len(zz) - 1):
        for i in range(k):
            a, b = j * k + i, j * k + (i + 1) % k; f.append((a, b, b + k, a + k)); idx.append(1 if zz[j] >= 1.72 else 0)
    f += [tuple(range(k)), tuple(range((len(zz) - 1) * k, len(zz) * k))]; idx += [2, 1]
    corpo = malha(v, f, ['pintura', 'branco', 'carbono'], idx); suaviza(corpo, 40); lisa, bvh = Lisa(corpo), arvore(corpo)
    c.info['rodas'] = rod = [(.86, .38, 1.36, .38, .28), (.88, .54, -1.18, .54, .42)]
    # poço do motor (aberto atrás) e cabine
    booleana(corpo, cilindro((0, Y, -1.66), .50, 1.72 if D else 1.0, 'z', 'cofre', 40 if D else 24)) if D else booleana(corpo, cilindro((0, Y, -2.2), .50, .5, 'z', 'interno', 24))
    cava(corpo, arredonda([(-.245, .50), (.245, .50), (.285, -.66), (-.285, -.66)], .12, 5), 'y', .56, 1.8, 'forro')
    # bolha de vidro inteira, com aro cromado
    S = [(.70, .05, 1.10), (.62, .16, 1.155), (.42, .265, 1.27), (.12, .315, 1.395), (-.22, .325, 1.455), (-.50, .30, 1.43), (-.74, .225, 1.355), (-.90, .10, 1.265), (-.95, .03, 1.235)]
    bol = chapa([(z, [(w, altura(bvh, w, z) - .012), (w * 1.02, altura(bvh, w, z) + (y - altura(bvh, w, z)) * .42), (w * .80, altura(bvh, w, z) + (y - altura(bvh, w, z)) * .82), (w * .42, y - .012), (0, y)]) for z, w, y in S], 'vidro', None, 3 if D else 2)
    suaviza(bol, 80); c.vidro.append(bol)
    aro_ = [(s * w * 1.03, altura(bvh, w * 1.02, z) + .004, z) for s in (1, -1) for z, w, y in (S if s > 0 else S[::-1])]
    c += [tubo(resample(aro_, .05 if D else .15, True, 2), .020, 'cromo', 8 if D else 5, True)]
    if D:
        c += [tubo([(math.cos(a) * .318, 1.05 + math.sin(a) * .375, -.30) for a in np.linspace(.15, PI - .15, 15)], .011, 'cromo', 6)]
    c += banco(0, .56, -.30, D, .84, 'costura') + piloto(0, .585, -.24, D, (1.02, .12, .115, .42), .90, 'amarelo', 20) + volante(0, 1.02, .12, D, .115) + painel(0, 1.0, .36, .44, D, (0,))
    # portas do motor, uma de cada lado da deriva
    if D:
        for s, nome in ((1, 'capo_e'), (-1, 'capo_d')):
            cont = arredonda([(s * .10, -.80), (s * .575, -.80), (s * .575, -1.70), (s * .10, -1.70)], .05, 4)
            q = abre(corpo, cont, 'y', .82, 2.0, 'cofre', .008, .018)
            suaviza(q, 40); lisa.aplica(q)
            li = vinco(bvh, de_cima(arredonda([(s * .16, -.86), (s * .52, -.86), (s * .52, -1.64), (s * .16, -1.64)], .04, 3)), (0, 1.8, 0), *CIMA, .006, 'pintura_esc', .003, fecha=True) + [cilindro((s * .50, altura(bvh, .50, z) + .003, z), .013, .010, 'y', 'cromo', 10) for z in (-.90, -1.25, -1.60)]
            c.capos[nome] = dict(obs=[q] + li, pivo=(s * .10, altura(bvh, .10, -1.25), -1.25), eixo='z', ang=s * 1.75)
    else:
        for s in (1, -1):
            c += vinco(bvh, de_cima(arredonda([(s * .10, -.80), (s * .575, -.80), (s * .575, -1.70), (s * .10, -1.70)], .05, 2)), (0, 1.8, 0), *CIMA, .015, 'vao', .003, .2, True)
    termina(c, corpo, lisa, 40); c += [corpo]
    # anel do bico, sonda, rebites e painéis
    yb = curva(eixo_y, 1.72); rb = curva(perfil, 1.72)
    c += [giro([(rb * .99, 1.69), (rb * 1.045, 1.705), (rb * 1.03, 1.745), (rb * .955, 1.76)], 'z', (0, yb, 0), 'cromo', k, tampa=False), tubo([(0, .575, 2.38), (0, .572, 2.66)], .014, 'cromo', 8 if D else 5), giro([(.002, .03), (.022, .02), (.028, 0), (.012, -.03)], 'z', (0, .572, 2.64), 'costura', 12, tampa=False)]
    for z in (-.46, .74, 1.24):
        r, y = curva(perfil, z), curva(eixo_y, z)
        c += [tubo([(math.cos(a) * (r * 1.02 + .0012), y + math.sin(a) * (r * .94 + .0012), z) for a in np.linspace(0, 2 * PI, 65 if D else 33)[:-1]], .0035 if D else .006, 'vao', 4 if D else 3, True)]
        if D:
            for i in range(28):
                a = 2 * PI * i / 28; c += [cilindro((math.cos(a) * r * 1.022, y + math.sin(a) * r * .942, z - .03), .007, .004, 'z', 'aco', 6)]
    # anel da cauda e bocal padrão (na oficina o bocal é o do motor instalado)
    c += [giro([(.50, -1.98), (.585, -1.98), (.60, -2.02), (.60, -2.10), (.57, -2.14), (.51, -2.14), (.50, -2.04)], 'z', (0, Y, 0), ['cromo', 'cromo', 'cromo', 'cromo', 'queimado', 'queimado'], k, tampa=False)]
    bo = [giro([(.49, -2.02), (.49, -2.20), (.44, -2.42), (.415, -2.44), (.405, -2.42), (.45, -2.18), (.45, -2.02)], 'z', (0, Y, 0), ['queimado', 'queimado', 'cromo', 'cromo', 'queimado', 'interno'], k, tampa=False),
          virada(giro([(.45, -2.08), (.17, -2.09)], 'z', (0, Y, 0), 'fogo', 24, tampa=False), (0, 0, -1)), giro([(.17, -2.05), (.15, -2.14), (.002, -2.34)], 'z', (0, Y, 0), 'aco', 24, tampa=False)]
    for i in range(16 if D else 10):
        a = 2 * PI * i / (16 if D else 10); bo += [tubo([(math.cos(a) * .15, Y + math.sin(a) * .15, -2.13), (math.cos(a + .25) * .44, Y + math.sin(a + .25) * .44, -2.15)], .016, 'queimado', 5, achata=2.2)]
    if D:
        c.extras['bocal'] = bo
    else:
        c += bo
    # deriva e asas da cauda
    def aleta(ang, h, mat='pintura'):
        ca, sa = math.cos(ang), math.sin(ang)
        pr = [(.60, -.72), (.72, -.98), (1.02 * h, -1.80), (1.09 * h, -2.12), (1.08 * h, -2.36), (.90 * h, -2.36), (.70, -1.98), (.58, -1.92)]
        e = .034
        q = [(ca * r + s * sa * e * max(.25, 1.5 - 1.3 * (r - .5)), Y + sa * r - s * ca * e * max(.25, 1.5 - 1.3 * (r - .5)), z) for s in (1, -1) for r, z in pr]
        n = len(pr); ob = malha(q, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat)
        bisel(ob, .010, 2, 25) if D else None
        return suaviza(ob, 30)
    der = aleta(PI / 2, 1.05); c += [der, aleta(PI * .09, 1.0), aleta(PI * .91, 1.0)]
    c += [giro([(.002, .20), (.034, .14), (.042, 0), (.036, -.16), (.002, -.19)], 'z', (0, 1.90, -2.22), ['lanterna', 'cromo', 'cromo', 'lanterna'], 14, tampa=False)]
    if D:
        dv = arvore(der); c += palavra(dv, '11', .30, (1, 1.50, -1.98), *LADO, mat='amarelo', fonte='shrikhand') + palavra(dv, '11', .30, (-1, 1.50, -1.98), (0, 0, 1), (0, 1, 0), mat='amarelo', fonte='shrikhand')
    # suspensão de braços à mostra, molas e para-lamas finos
    for i, (x, y, z, r, larg) in enumerate(rod):
        n = 10 if D else 5
        for dz in (-.24, .24):
            xi = .54 if i else .34; c += par(tubo([(xi, .62, z + dz), (x - larg * .42, y + .05, z + dz * .15)], .026, 'cromo', n)) + par(tubo([(xi, .44, z + dz), (x - larg * .42, y - .08, z + dz * .15)], .024, 'cromo', n))
        if D:
            c += (dois([mola((.62, y + .02, z), (.44, y + .42, z), .05, .011, 6, 'costura', D), tubo([(.62, y, z), (.44, y + .44, z)], .020, 'cromo', 8)]) if i == 0 else []) + dois(move(freio((.265, .345)[i], larg, D), x, y, z))
    c += par(para_lamas(.71, .38, 1.36, .425, .30, 'pintura', 12, 165, .045, 28 if D else 12)) + par(para_lamas(.66, .54, -1.18, .595, .44, 'pintura', 8, 172, .055, 32 if D else 14))
    c += par(tubo([(.44, .72, 1.36), (.72, .80, 1.36)], .018, 'cromo', 8 if D else 5)) + par(tubo([(.44, .56, 1.60), (.74, .62, 1.72)], .014, 'cromo', 8 if D else 5))
    # faróis em charuto e tomadas de ar com hélice
    for s in (1, -1):
        c += [giro([(.142, .06), (.146, .0), (.128, -.16), (.075, -.36), (.004, -.48)], 'z', (s * .50, .90, 1.24), 'pintura', 32 if D else 16, tampa=False)]
        o, le = farol(s * .50, .90, 1.30, .122, D, prof=.10); c += o; c.vidro += le
        c += [tubo([(s * .33, .84, 1.16), (s * .47, .885, 1.14)], .028, 'cromo', 10 if D else 5)]
        c += [giro([(.155, -.10), (.160, .06), (.178, .105), (.196, .085), (.205, .02), (.206, -.12), (.18, -.46), (.10, -.80), (.02, -.98)], 'z', (s * .64, .93, -.10), ['interno', 'cromo', 'cromo', 'cromo', 'cromo', 'pintura', 'pintura', 'pintura'], 36 if D else 16, tampa=False)]
        c += [virada(giro([(.157, -.09), (.002, -.09)], 'z', (s * .64, .93, -.10), 'interno', 24 if D else 12, tampa=False), (0, 0, 1)), giro([(.045, -.09), (.040, -.02), (.002, .05)], 'z', (s * .64, .93, -.10), 'costura', 16 if D else 8, tampa=False)]
        c += roda_copias(gira(caixa(s * .64 + .095, .93, -.16, .125, .012, .055, 'aco', .003 if D else 0, 1), 'x', .6, (s * .64, .93, -.16)), 12 if D else 7, 'z', (s * .64, .93, -.16))
    # chamas pintadas no nariz
    for s in (1, -1):
        for (t, c2, w) in ((.78, 1.30, .13), (.30, 1.10, .13), (-.16, 1.00, .11), (-.58, .98, .09)):
            pts = [(-.62, 0), (-.30, w * .30), (-.05, w * .62), (.28, w * .5), (.62, w * .2), (.62, -w * .2), (.28, -w * .5), (-.05, -w * .62), (-.30, -w * .55)]
            d, up = (math.cos(t) * s, math.sin(t), 0), (-math.sin(t) * s, math.cos(t), 0)
            u = (0, 0, -s); c += [adesivo(bvh, [(-a * .95 * s, b) for a, b in pts], [tuple(range(9))], (d[0] * .9, .67 + d[1] * .9, c2), u, up, 'amarelo', .004, .07 if D else .2)]
            if D:
                c += [adesivo(bvh, [(-(a * .62 + .12) * .95 * s, b * .5) for a, b in pts], [tuple(range(9))], (d[0] * .9, .67 + d[1] * .9, c2), u, up, 'costura', .007, .07)]
    c += palavra_lados(bvh, 'FOGUETE', .19, .50, .02, mat='branco', fonte='shrikhand', D=D)
    c.info.update(bocal=[(0, Y, -2.44)], bocal_r=.40, cofre=dict(pos=(0, Y, -1.50), larg=.96, comp=1.30, alt=.96, atras=True))
    r = lambda R, w, a: aro(a, w, 'foguete', D) + pneu(R, w, a, 'rua', D, 'JATO', 'branco')
    c.extras['roda_d'] = r(.38, .28, .265); c.extras['roda_t'] = r(.54, .42, .345)


CARROS = dict(flecha=flecha, canhao=canhao, besouro=besouro, gatuno=gatuno, brutus=brutus, foguete=foguete)


# ---------------------------------------------------------------- exportação

def monta(nome, det):
    """Modela um carro e devolve [(nome da peça, vetores, extras)] e a ficha dele."""
    limpa(); c = Carro(det); CARROS[nome](c)
    corpo = [o for o in c.corpo + c.fixo if len(o.data.polygons)]; pecas = []
    d = malha_de(corpo); vid = malha_de(c.vidro)
    partes = {k: malha_de(v) for k, v in c.extras.items()}
    lids = {k: malha_de(v['obs']) for k, v in c.capos.items()}
    obst = [d] + list(lids.values())
    for i, (x, y, z, r, larg) in enumerate(c.info['rodas']):                  # as rodas fazem sombra na lataria
        w = partes['roda_d' if i == 0 else 'roda_t']
        for s in (1, -1):
            q = w['pos'].copy(); q[:, 0] *= s; obst.append({'pos': q + np.array([s * x, y, z], 'f'), 'idx': w['idx']})
    if 'cano' in partes:
        obst.append(partes['cano'])
    d['ao'] = oclusao(d, obst, 48); num = np.round(d['ext'][:, 2] * 255); tri = d['idx'].reshape(-1, 3)
    aberto = [dict(pos=d['pos'], idx=tri[~np.isin(num[tri[:, 0]], (2, 3, 6, 7, 8, 9))].reshape(-1))] + obst[1 + len(lids):]     # o que está embaixo de uma tampa é sombreado com ela aberta
    vao = d['ext'][:, 3] > 0; d['ext'][:, 3] = 0
    if vao.any():
        d['ao'][vao] = oclusao({k: d[k][vao] for k in ('pos', 'nor')}, aberto, 48)
    d['ext'][:, 3] = np.where(num == 0, escondido(d, obst + ([vid] if len(vid['pos']) else [])), 0)
    pecas.append((nome, d, None))
    if c.motor:
        w = malha_de(c.motor); w['ext'][:, 3] = 1; w['ao'] = oclusao(w, aberto + [w], 40); pecas.append((nome + '_motor', w, None))
    for k, w in lids.items():
        w['ao'] = oclusao(w, obst, 48); w['ext'][:, 3] = 0; m = c.capos[k]; pecas.append((f'{nome}_{k}', w, dict(pivo=m['pivo'], eixo=m['eixo'], ang=m['ang'])))
    for k, w in partes.items():
        w['ao'] = oclusao(w, obst if k == 'cano' else [w], 40, 1.4 if k == 'cano' else .6, chao=False); w['ext'][:, 3] = 0; pecas.append((f'{nome}_{k}', w, None))
    vid['ao'] = np.ones(len(vid['pos']), 'f'); pecas.append((nome + '_vidro', vid, None))
    return pecas, c.info


def grava(arq, itens):
    g, meta, tot = Glb(), {}, [0, 0]
    for nome, (pecas, info) in itens:
        meta[nome] = info; n = [0, 0]; dono = None
        for k, d, ex in pecas:
            a, b = g.peca(k, d, extras=ex, fina=True, caixa=dono if k.endswith('_motor') else None); n[0] += a; n[1] += b; dono = g.caixa if k == nome else dono
        print(f'{nome}: {n[0]} vértices, {n[1]} triângulos', flush=True)
    g.grava(arq, meta); ordena.arquivo(arq); print(arq, os.path.getsize(arq) // 1024, 'KB', flush=True)


def main():
    pedidos = [a for a in sys.argv[1:] if a in CARROS] or list(CARROS); pasta = os.environ.get('SAIDA', MODELOS); t0 = time.time()
    so = os.environ.get('SO', '')                                             # "g" só garagem, "p" só partida
    if len(pedidos) > 1 and so != 'p':                                        # cada carro da garagem num processo
        fila = list(pedidos); vivos = []
        while fila or vivos:
            while fila and len(vivos) < 3:
                vivos.append(subprocess.Popen([sys.executable, __file__, fila.pop(0)], env={**os.environ, 'SO': 'g'}))
            vivos = [p for p in vivos if p.poll() is None]; time.sleep(.2)
    elif so != 'p':
        for nome in pedidos:
            grava(os.path.join(pasta, f'garagem_{nome}.json'), [(nome, monta(nome, 1))])
    if so != 'g':
        todos = len(pedidos) == len(CARROS)
        grava(os.path.join(pasta, 'carros.json' if todos else 'carros_parcial.json'), [(n, monta(n, 0)) for n in pedidos])
    print(f'{time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__':
    main()
