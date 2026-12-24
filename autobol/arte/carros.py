# Os carros do Autobol. Gera src/main/assets/modelos/carros.json
#   python arte/carros.py [id do carro ...]
#
# Cada carro é uma peça só (cor, metal, rugosidade e brilho vão nos vértices), mais as rodas e as partes que se mexem.

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa

SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets', 'modelos', 'carros.json')

#              cor        metal rug  brilho time
material('pintura', '#ffffff', 0.25, 0.30, 0, 1)
material('pintura_esc', '#6a6a6a', 0.25, 0.34, 0, 1)
material('branco', '#f2efe8', 0.05, 0.32)
material('preto', '#0d0e10', 0.0, 0.55)
material('fosco', '#1b1d21', 0.1, 0.75)
material('interno', '#050506', 0.0, 0.95)
material('vidro', '#0a1119', 0.35, 0.08)
material('cromo', '#dfe3e8', 1.0, 0.14)
material('aco', '#767c84', 0.9, 0.38)
material('ferro', '#3a3d42', 0.85, 0.5)
material('borracha', '#17181a', 0.0, 0.88)
material('aro', '#c9ccd1', 0.95, 0.26)
material('aro_esc', '#2c2e33', 0.8, 0.38)
material('farol', '#fff0c4', 0.0, 0.22, 0.42)
material('lanterna', '#ff1206', 0.0, 0.3, 0.26)
material('luz', '#ffffff', 0.0, 0.4, 0.45, 1)
material('amarelo', '#ffc21a', 0.05, 0.4)
material('cobre', '#c8743a', 1.0, 0.3)
material('fogo', '#ff8a2a', 0.0, 0.6, 0.9)
material('queimado', '#5c4a52', 0.95, 0.33)


def roda(r, larg, aro, estilo='raios', n=30, cor='aro', garra=0):
    """Roda no lado +x (face de fora em +x), centrada na origem."""
    h = larg / 2
    obs = [giro([(aro * 0.98, -h * 0.82), (r * 0.9, -h), (r * 0.985, -h * 0.8), (r, -h * 0.55), (r, h * 0.55), (r * 0.985, h * 0.8),
                 (r * 0.9, h), (aro * 1.02, h * 0.84), (aro * 0.98, h * 0.7)], 'x', (0, 0, 0), 'borracha', n, tampa=False)]
    obs.append(giro([(aro, h * 0.86), (aro * 0.93, h * 0.8), (aro * 0.88, h * 0.35), (aro * 0.86, -h * 0.6)], 'x', (0, 0, 0), cor, n, tampa=False))
    obs.append(giro([(aro * 0.88, 0), (0.02, 0.0)], 'x', (0, 0, 0), 'interno', n, tampa=False))
    if estilo == 'raios':
        for k in range(5):
            a = 2 * PI * k / 5
            for dv in (-0.16, 0.16):
                p0, p1 = (h * 0.62, math.cos(a + dv * 1.6) * aro * 0.2, math.sin(a + dv * 1.6) * aro * 0.2), \
                         (h * 0.74, math.cos(a + dv) * aro * 0.93, math.sin(a + dv) * aro * 0.93)
                obs.append(tubo([p0, p1], aro * 0.075, cor, 6))
    elif estilo == 'disco':                    # calota lisa com furos
        obs.append(giro([(aro * 0.9, h * 0.62), (aro * 0.7, h * 0.78), (aro * 0.45, h * 0.72), (0.03, h * 0.74)], 'x', (0, 0, 0), cor, n, tampa=False))
        for k in range(8):
            a = 2 * PI * k / 8
            obs.append(cilindro((h * 0.76, math.cos(a) * aro * 0.64, math.sin(a) * aro * 0.64), aro * 0.09, 0.03, 'x', 'interno', 8))
    elif estilo == 'laminas':                  # aerodinâmica, tipo turbina
        for k in range(9):
            a = 2 * PI * k / 9
            pts = [(h * 0.7, math.cos(a + t * 0.45) * aro * (0.18 + 0.75 * t), math.sin(a + t * 0.45) * aro * (0.18 + 0.75 * t)) for t in (0, 0.33, 0.66, 1)]
            obs.append(tubo(pts, aro * 0.055, cor, 5))
    elif estilo == 'caminhao':
        obs.append(giro([(aro * 0.9, h * 0.3), (aro * 0.62, h * 0.45), (aro * 0.5, h * 0.62), (0.03, h * 0.62)], 'x', (0, 0, 0), cor, n, tampa=False))
        for k in range(8):
            a = 2 * PI * k / 8
            obs.append(cilindro((h * 0.52, math.cos(a) * aro * 0.72, math.sin(a) * aro * 0.72), aro * 0.07, 0.06, 'x', 'cromo', 6))
    obs.append(giro([(aro * 0.22, h * 0.5), (aro * 0.22, h * 0.86), (aro * 0.14, h * 0.95), (0.005, h * 0.96)], 'x', (0, 0, 0), 'cromo', 12, tampa=False))
    if garra:                                  # cravos da banda de rodagem
        m = max(12, int(2 * PI * r / (garra * 2.1)))
        for k in range(m):
            for s in (-1, 1):
                a = 2 * PI * (k + (0.5 if s > 0 else 0)) / m
                c = caixa(s * h * 0.52, 0, 0, h * 0.8, garra * 0.55, garra, 'borracha', 0)
                me = c.data
                for v in me.vertices:          # gira a caixa até a banda
                    x, y, z = v.co.x, v.co.z + r + garra * 0.12, -v.co.y
                    yy, zz = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)
                    v.co = _pv(x, yy, zz)
                obs.append(c)
    return obs


def _pv(x, y, z):
    return Vector((x, -z, y))


def caixas_de_roda(ob, rodas, folga=0.07, fundo=0.5, mat='interno'):
    """Recorta os para-lamas e forra por dentro."""
    extra = []
    for (x, y, z, r, larg) in rodas:
        for s in (1, -1):
            corte = cilindro((s * (x + 0.5 - fundo * 0.5 + 0.25), y, z), r + folga, fundo + 0.9, 'x', mat, 32)
            booleana(ob, corte)
    suaviza(ob, 34)
    return extra


def numero(alvo, n, centro, u, v, r=0.3, tinta='preto', fundo='branco'):
    pts, fs = disco(r)
    a = adesivo(alvo, pts, fs, centro, u, v, fundo, 0.010)
    p, f = texto(str(n), r * 1.45, None, None)
    b = adesivo(alvo, p, f, centro, u, v, tinta, 0.017)
    return [a, b]


def lados(alvo, n, y, z, r=0.28, x=1.2, **k):
    return numero(alvo, n, (x, y, z), (0, 0, -1), (0, 1, 0), r, **k) + numero(alvo, n, (-x, y, z), (0, 0, 1), (0, 1, 0), r, **k)


# ============================================================== 1. FLECHA — protótipo de corrida
def flecha():
    g = dict(
        yb=[(-2.3, .20), (-1.9, .13), (2.2, .12), (2.35, .15)],
        ws=[(-2.3, .80), (-1.4, .95), (0, .86), (1.42, .94), (2.1, .84), (2.35, .60)],
        wm=[(-2.3, .86), (-1.4, 1.0), (-.6, .93), (.1, .88), (.7, .93), (1.42, .99), (2.05, .90), (2.35, .62)],
        ym=[(-2.3, .50), (-1.4, .52), (0, .36), (1.42, .48), (2.35, .22)],
        wt=[(-2.3, .74), (-1.4, .80), (0, .72), (1.42, .79), (2.05, .72), (2.35, .52)],
        yt=[(-2.3, .80), (-1.9, .98), (-1.38, 1.06), (-.75, .84), (-.1, .64), (.55, .70), (1.0, .90), (1.42, .98), (1.95, .66), (2.35, .25)],
        yc=[(-2.3, .70), (-1.4, .76), (-.4, .72), (.5, .60), (1.3, .46), (2.0, .34), (2.35, .25)],
    )
    zs = [-2.3, -2.12, -1.8, -1.38, -.95, -.5, 0, .5, .95, 1.42, 1.8, 2.1, 2.28, 2.35]
    nomes = ['pintura', 'branco', 'preto']
    corpo = chapa_guias(g, zs, nomes, lambda i, j: 2 if j == 0 or i < 0 else 1 if j == 5 else 0, 2, {1: .8, 2: .5}, {0: .9})
    rod = [(.80, .40, 1.42, .40, .34), (.80, .44, -1.38, .44, .42)]
    caixas_de_roda(corpo, rod)
    # bolha: vidro em volta, teto pintado, nadadeira
    S = [(1.12, .30, .56), (.80, .42, .74), (.42, .47, .93), (.02, .47, 1.01), (-.40, .45, 1.03), (-.85, .37, .99), (-1.35, .24, .90), (-1.95, .08, .78)]
    secs = [(z, [(w * 1.04, .5), (w * 1.04, max(.52, y - .34)), (w * .93, y - .10), (w * .62, y - .015), (0, y)]) for z, w, y in S]
    bolha = chapa(secs, ['vidro', 'pintura', 'branco'], lambda i, j: 0 if (i <= 1 or (j <= 1 and i <= 4)) else 2 if j == 3 else 1, 2)
    suaviza(bolha, 50)
    p = [corpo, bolha]
    v = [(-.5, 1.00), (-.95, 1.13), (-2.12, 1.16), (-2.2, .72), (-1.4, .72)]
    nad = malha([(s * .018, y, z) for s in (1, -1) for z, y in v], [tuple(range(5)), tuple(range(9, 4, -1))] + [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)], 'pintura')
    p += [suaviza(nad, 20)]
    # aerofólio
    def asa(y, z, c, esp, w, mat):
        per = [(z + c * (.5 - t), y + esp * (4 * t * (1 - t)) * k + (t - .5) * .10) for k in (1, -.25) for t in ((0, .2, .5, .8, 1) if k == 1 else (.8, .5, .2))]
        n = len(per)
        vv = [(s * w, yy, zz) for s in (1, -1) for zz, yy in per]
        return suaviza(malha(vv, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat), 40)
    p += [asa(1.20, -2.08, .44, .06, .96, 'pintura'), asa(1.32, -2.27, .18, .03, .96, 'branco')]
    p += par(caixa(.97, 1.14, -2.12, .03, .42, .62, 'preto', .01))
    p += par(tubo([(.34, .78, -1.72), (.34, 1.02, -1.86), (.34, 1.20, -2.02)], .032, 'preto', 6, achata=1.8))
    # difusor, lâmina dianteira, saias
    p += [caixa(0, .17, -2.2, 1.5, .16, .3, 'preto', .02)] + [caixa(x, .19, -2.32, .03, .2, .28, 'preto') for x in (-.6, -.36, -.12, .12, .36, .6)]
    p += [caixa(0, .11, 2.12, 1.78, .035, .62, 'preto', .012, afina=(.92, .96)), caixa(0, .14, 0, 1.86, .07, 1.9, 'preto', .02)]
    p += par(caixa(.90, .20, 2.18, .03, .20, .5, 'preto', .01))
    # faróis em lâmina, luz traseira, tomadas de ar, escapes
    for s in (1, -1):
        for dz in (0, .10):                        # duas lâminas de LED coladas no bico, vistas de cima
            q = [(-.13 * s, -.02), (.13 * s, .05), (.13 * s, .10), (-.13 * s, .025)]
            p += [adesivo(corpo, q, [(0, 1, 2, 3)], (s * .60, 1.2, 2.06 - dz), (1, 0, 0), (0, 0, -1), 'farol', .012, .05)]
    p += [caixa(0, .66, -2.305, 1.46, .05, .04, 'lanterna', .015), caixa(0, .50, -2.29, 1.2, .16, .04, 'interno')]
    p += par(cilindro((.22, .50, -2.33), .075, .12, 'z', 'cromo', 14)) + par(cilindro((.22, .50, -2.36), .055, .10, 'z', 'interno', 12))
    p += par(caixa(.87, .56, -.62, .14, .24, .30, 'interno', .03, inclina=.05))
    p += [caixa(0, 1.075, .02, .26, .09, .34, 'preto', .03, afina=(.8, .7), inclina=-.05), caixa(0, 1.07, .185, .19, .06, .03, 'interno')]
    p += par(tubo([(.60, .70, .74), (.72, .84, .70)], .018, 'preto', 5)) + par(caixa(.76, .88, .69, .19, .09, .07, 'pintura', .02))
    p += par(para_lamas(.60, .40, 1.42, .455, .40, 'pintura', 12, 168, .055, 18)) + par(para_lamas(.57, .44, -1.38, .495, .46, 'pintura', 12, 168, .06, 18))
    p += lados(corpo, 7, .42, -.02, .16, 1.4) + numero(corpo, 7, (0, 1.4, 1.62), (-1, 0, 0), (0, .25, -1), .22)
    r = dict(rodas=rod, bocal=[(.22, .50, -2.42), (-.22, .50, -2.42)])
    return p, {'roda_d': roda(.40, .34, .27, 'laminas', cor='aro'), 'roda_t': roda(.44, .42, .29, 'laminas', cor='aro')}, r


# ============================================================== 2. CANHÃO — picape V8 com canhão no lombo
def canhao():
    g = dict(
        yb=[(-2.35, .34), (-1.9, .28), (1.9, .28), (2.35, .34)],
        ws=[(-2.35, .94), (-1.4, 1.02), (0, .98), (1.42, 1.02), (2.35, .92)],
        wm=[(-2.35, .98), (-1.4, 1.08), (-.3, 1.02), (.4, 1.01), (1.42, 1.07), (2.35, .97)],
        ym=[(-2.35, .74), (-1.4, .78), (0, .72), (1.42, .76), (2.35, .72)],
        wt=[(-2.35, .90), (0, .90), (1.42, .92), (2.35, .86)],
        yt=[(-2.35, 1.0), (-1.4, 1.08), (-.4, 1.0), (.8, 1.0), (1.42, 1.05), (2.35, .95)],
        yc=[(-2.35, 1.0), (-1.4, 1.06), (0, 1.04), (.9, 1.09), (1.6, 1.07), (2.35, .98)],
    )
    zs = [-2.35, -2.28, -1.9, -1.42, -.95, -.4, .3, .95, 1.42, 1.9, 2.26, 2.35]
    corpo = chapa_guias(g, zs, ['pintura', 'preto', 'branco'], lambda i, j: 1 if j == 0 or (j >= 4 and 6 <= i <= 10) else 0, 2,
                        {1: .7, 2: .4, 3: .75, 4: .8}, {0: .95, 1: .8, 10: .7, 11: .95})
    rod = [(.88, .44, 1.42, .44, .38), (.88, .48, -1.42, .48, .46)]
    caixas_de_roda(corpo, rod, .06)
    p = [corpo]
    # caçamba
    p += [caixa(0, 1.0, -1.55, 1.56, .24, 1.36, 'fosco', .02)]
    p += par(caixa(.90, 1.10, -1.55, .14, .16, 1.56, 'pintura', .04)) + [caixa(0, 1.10, -2.27, 1.9, .16, .12, 'pintura', .04)]
    p += [cabine((-.78, 1.0, .93, .93, 1.0, .99), (-.55, .28, .75, .72, 1.52, 1.50), b=.075, bojo=0)]
    # faixas do capô e entrada de ar
    p += [caixa(0, 1.17, 1.42, .62, .16, .82, 'pintura', .05, afina=(.86, .8), inclina=-.08), caixa(0, 1.16, 1.83, .46, .09, .03, 'interno')]
    # frente: grade cromada, faróis redondos, para-choques
    p += [caixa(0, .72, 2.34, 1.62, .34, .06, 'interno', .02)] + [caixa(0, y, 2.37, 1.60, .025, .04, 'cromo') for y in (.60, .67, .74, .81)]
    for x in (.64,):
        p += par(cilindro((x, .72, 2.37), .165, .08, 'z', 'cromo', 22, b=.02)) + par(cilindro((x, .72, 2.405), .13, .03, 'z', 'farol', 20))
    p += [tubo([(-1.02, .50, 2.18), (-.96, .47, 2.44), (0, .46, 2.50), (.96, .47, 2.44), (1.02, .50, 2.18)], .085, 'cromo', 10, achata=1.15)]
    p += [tubo([(-1.02, .52, -2.2), (-.96, .50, -2.42), (0, .49, -2.46), (.96, .50, -2.42), (1.02, .52, -2.2)], .085, 'cromo', 10, achata=1.15)]
    p += par(caixa(.76, .78, -2.36, .26, .16, .05, 'lanterna', .02)) + [caixa(0, .76, -2.36, .9, .14, .03, 'branco', .01)]
    # escapamentos laterais
    for k in range(4):
        z = .72 - k * .17
        p += par(tubo([(1.0, .66 + .03 * k, z + .12), (1.12, .62, z), (1.14, .40, z - .10)], .036, 'cromo', 7))
    p += par(cilindro((1.14, .36, -.15), .062, 1.5, 'z', 'cromo', 12)) + par(cilindro((1.14, .36, -.93), .045, .1, 'z', 'interno', 10))
    # torre do canhão na caçamba
    p += [giro([(.62, 1.10), (.62, 1.20), (.50, 1.26), (.44, 1.36), (.01, 1.36)], 'y', (0, 0, -1.42), ['aco', 'aco', 'ferro', 'ferro'], 28)]
    p += par(caixa(.36, 1.52, -1.42, .12, .52, .62, 'aco', .04, afina=(1, .55)))
    p += par(cilindro((.44, 1.70, -1.42), .13, .08, 'x', 'cromo', 14))
    # cano (peça à parte: recua no disparo)
    L0, L1 = -2.12, 1.30
    perf = [(.05, L0 - .16), (.13, L0 - .14), (.13, L0 - .05), (.27, L0), (.33, L0 + .10), (.33, L0 + .62), (.29, L0 + .72), (.27, L0 + 1.25), (.29, L0 + 1.27), (.29, L0 + 1.37), (.27, L0 + 1.39),
            (.235, L1 - .55), (.235, L1 - .42), (.32, L1 - .38), (.34, L1 - .30), (.34, L1 - .06), (.31, L1), (.22, L1), (.205, L1 - .05), (.20, L1 - .7)]
    mats = ['cromo'] * 3 + ['ferro', 'ferro', 'ferro', 'ferro', 'cromo', 'cromo', 'cromo'] + ['ferro', 'ferro', 'cromo', 'cromo', 'cromo', 'cromo', 'cromo', 'interno', 'interno']
    cano = [giro(perf, 'z', (0, 1.78, 0), mats, 28, tampa=False)]
    cano += [giro([(.345, L0 + .24), (.355, L0 + .26), (.355, L0 + .44), (.345, L0 + .46)], 'z', (0, 1.78, 0), 'pintura', 28, tampa=False)]
    p += lados(corpo, 9, .68, -.22, .22, 1.5)
    r = dict(rodas=rod, bocal=[(1.14, .36, -1.02), (-1.14, .36, -1.02)], boca=(0, 1.78, 1.30))
    return p, {'roda_d': roda(.44, .38, .28, 'raios'), 'roda_t': roda(.48, .46, .29, 'raios'), 'cano': cano}, r


# ============================================================== 3. BESOURO — fusquinha baja
def besouro():
    # carroceria central arredondada
    g = dict(
        yb=[(-1.75, .52), (-1.3, .36), (1.2, .34), (1.72, .50)],
        ws=[(-1.75, .42), (-1.2, .66), (0, .76), (1.0, .66), (1.72, .36)],
        wm=[(-1.75, .46), (-1.2, .72), (-.2, .82), (.5, .80), (1.1, .66), (1.72, .38)],
        ym=[(-1.75, .68), (0, .66), (1.72, .64)],
        wt=[(-1.75, .36), (-1.2, .62), (-.2, .74), (.5, .72), (1.1, .52), (1.72, .26)],
        yt=[(-1.75, .80), (-1.2, .96), (-.2, 1.0), (.5, .98), (1.1, .90), (1.72, .74)],
        yc=[(-1.75, .86), (-1.2, 1.08), (-.2, 1.10), (.5, 1.09), (1.0, 1.03), (1.45, .92), (1.72, .78)],
    )
    zs = [-1.75, -1.62, -1.25, -.8, -.2, .4, .8, 1.15, 1.45, 1.66, 1.72]
    corpo = chapa_guias(g, zs, ['pintura', 'preto', 'branco'], lambda i, j: 1 if j == 0 else 2 if j == 5 and i >= 5 else 0, 2)
    suaviza(corpo, 50)
    p = [corpo]
    # capota: arco contínuo do para-brisa até a traseira
    S = [(.82, .66, 1.00), (.70, .685, 1.10), (.42, .67, 1.46), (.34, .66, 1.515), (0.0, .655, 1.60), (-.42, .645, 1.58), (-.52, .64, 1.555),
         (-.92, .60, 1.40), (-1.18, .55, 1.23), (-1.34, .51, 1.10), (-1.52, .44, .96)]
    secs = []
    for z, w, y in S:
        yb = .94
        a = max(y - yb, .03)
        secs.append((z, [(w * 1.12, yb), (w * 1.09, yb + a * .16), (w * .99, yb + a * .72), (w * .86, yb + a * .90), (w * .55, y - a * .015), (0, y)]))
    def qual(i, j):
        lado = j == 1 and (2 <= i <= 4 or i in (6,))
        frente = i == 1 and j in (2, 3, 4)
        tras = i in (7,) and j in (3, 4)
        return 1 if lado or frente or tras else 2 if j == 4 else 0
    capota = chapa(secs, ['pintura', 'vidro', 'branco'], qual, 2, {1: .5, 2: .5}, {1: .5, 2: .5, 3: .3})
    suaviza(capota, 50)
    p += [capota]
    # quatro para-lamas estufados
    rod = [(.80, .45, 1.18, .45, .36), (.80, .47, -1.18, .47, .42)]
    for (x, y, z, r, larg) in rod:
        t = 1 if z > 0 else -1
        prof = [(-.62, .02), (-.52, .20), (-.32, .34), (0, .40), (.32, .32), (.55, .18), (.66, .02)]
        secs = []
        for u, h in prof:
            zz = z + u * t * 1.02
            w0, w1 = .52, .62 + h * 1.02
            secs.append((zz, [(w0, .46), (w1, .46), (w1 + .015, .50 + h * .55), (w1 - .05, .56 + h * 1.0), (w1 - .20, .60 + h * 1.22), (w0, .58 + h * 1.05)]))
        if t < 0:
            secs.reverse()
        # meia peça só de um lado
        vv, ff = [], []
        for zz, pts in secs:
            vv += [(px, py, zz) for px, py in pts]
        k = 6
        for i in range(len(secs) - 1):
            for j in range(k - 1):
                ff.append((i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j))
        ff += [tuple(range(k)), tuple(range((len(secs) - 1) * k, len(secs) * k))]
        pl = malha(vv, ff, 'pintura')
        subdivide(pl, 2)
        booleana(pl, cilindro((1.0, y, z), r + .07, 1.0, 'x', 'interno', 32))
        suaviza(pl, 40)
        p += par(pl)
    p += par(caixa(.80, .37, 0, .28, .07, 1.36, 'preto', .025))                       # estribos
    # faróis redondos nos para-lamas, piscas
    p += par(giro([(.002, .10), (.075, .088), (.118, .05), (.135, .045), (.142, .02), (.135, -.20)], 'z', (.80, .74, 1.74), ['farol', 'farol', 'cromo', 'cromo', 'cromo'], 20, tampa=False))
    p += par(cilindro((.80, .78, -1.68), .085, .12, 'z', 'lanterna', 14, b=.02))
    # proteção tubular dianteira e barra de luz no teto (baja)
    p += [tubo([(-.52, .40, 1.72), (-.50, .52, 1.96), (-.30, .74, 2.00), (.30, .74, 2.00), (.50, .52, 1.96), (.52, .40, 1.72)], .04, 'cromo', 8)]
    p += [tubo([(-.50, .52, 1.96), (.50, .52, 1.96)], .035, 'cromo', 8)] + par(cilindro((.20, .63, 2.02), .085, .08, 'z', 'farol', 14, b=.015))
    p += [tubo([(-.52, 1.52, .20), (-.46, 1.66, .20), (.46, 1.66, .20), (.52, 1.52, .20)], .028, 'preto', 7)]
    for x in (-.33, -.11, .11, .33):
        p += [cilindro((x, 1.72, .21), .082, .11, 'z', 'preto', 14, b=.02), cilindro((x, 1.72, .275), .064, .02, 'z', 'farol', 14)]
    # motor exposto atrás
    p += [caixa(0, .74, -1.80, .62, .30, .30, 'ferro', .04), cilindro((0, .98, -1.78), .13, .12, 'y', 'aco', 16, b=.02)]
    p += par(cilindro((.40, .72, -1.80), .15, .26, 'x', 'aco', 12, b=.02)) + [giro([(.05, .0), (.17, .03), (.17, .07), (.05, .1)], 'z', (0, .78, -2.0), 'cromo', 18)]
    p += par(tubo([(.36, .60, -1.76), (.46, .50, -1.98), (.26, .52, -2.08), (.20, .74, -2.06), (.20, 1.02, -2.10)], .045, 'cromo', 8))
    p += par(cilindro((.20, 1.05, -2.10), .03, .04, 'y', 'interno', 8))
    p += [tubo([(-.46, .46, -1.66), (-.46, .56, -2.05), (.46, .56, -2.05), (.46, .46, -1.66)], .035, 'preto', 7)]
    p += par(tubo([(.70, 1.12, .62), (.90, 1.16, .60)], .014, 'cromo', 5)) + par(cilindro((.95, 1.17, .60), .075, .03, 'z', 'cromo', 14))
    p += lados(corpo, 10, .70, .0, .23, 1.3) + numero(corpo, 10, (0, 1.6, 1.32), (-1, 0, 0), (0, .3, -1), .19)
    r = dict(rodas=rod, bocal=[(.20, 1.08, -2.12), (-.20, 1.08, -2.12)])
    return p, {'roda_d': roda(.45, .36, .25, 'disco', garra=.09, cor='branco'), 'roda_t': roda(.47, .42, .25, 'disco', garra=.09, cor='branco')}, r


# ============================================================== 4. GATUNO — furtivo facetado com ímã
def gatuno():
    def faceta(verts, faces, mats, idx, b=.018):
        ob = malha([v for v in verts], faces, mats, idx, suave=False)
        bisel(ob, b, 1, 12)
        return suaviza(ob, 11)
    # corpo em cunha facetada (meio corpo espelhado)
    A = [  # (x, y, z)
        (.30, .30, 2.18), (.92, .34, 1.86), (1.03, .44, 1.40), (1.00, .40, .0), (1.05, .46, -1.42), (.96, .44, -2.18),   # 0-5 soleira
        (.26, .46, 2.10), (.86, .62, 1.66), (.98, .78, 1.10), (.95, .74, .10), (1.04, .90, -1.20), (.90, .92, -2.12),     # 6-11 linha de ombro
        (.0, .50, 2.12), (.0, .74, .98), (.52, .78, .98), (.62, .86, .30), (.70, .96, -1.05), (.60, .95, -2.05), (.0, .98, -2.05),  # 12-18 topo
        (.0, .22, 2.12), (.0, .24, -2.12),                                                                                    # 19-20 fundo
    ]
    n = len(A)
    V = A + [(-x, y, z) for x, y, z in A]
    F, M = [], []
    def f(m, *q):
        F.append(q); M.append(m)
        F.append(tuple(i + n if A[i][0] > 0 else i for i in reversed(q))); M.append(m)
    f(1, 0, 1, 7, 6); f(0, 1, 2, 8, 7); f(0, 2, 3, 9, 8); f(0, 3, 4, 10, 9); f(0, 4, 5, 11, 10)
    f(0, 6, 7, 14); f(0, 6, 14, 13, 12); f(0, 7, 8, 14); f(0, 8, 15, 14); f(0, 8, 9, 15); f(0, 9, 10, 16, 15); f(0, 10, 11, 17, 16)
    f(1, 13, 14, 15, 16, 17, 18); f(1, 5, 20, 18, 17, 11); f(1, 19, 0, 6, 12)
    f(1, 19, 20, 5, 4, 3, 2, 1, 0)
    corpo = faceta(V, F, ['pintura', 'preto'], M)
    rod = [(.82, .43, 1.36, .43, .36), (.82, .46, -1.36, .46, .44)]
    caixas_de_roda(corpo, rod, .07)
    suaviza(corpo, 11)
    p = [corpo]
    # cabine: máscara de vidro preta, teto pintado
    B = [(.0, .76, 1.02), (.50, .80, .98), (.62, .87, .28), (.58, .97, -1.0), (.0, 1.0, -1.35),
         (.0, 1.17, .02), (.36, 1.15, -.02), (.40, 1.12, -.52), (.0, 1.15, -.58)]
    n = len(B); V = B + [(-x, y, z) for x, y, z in B]; F, M = [], []
    def h(m, *q):
        F.append(q); M.append(m); F.append(tuple(i + n if B[i][0] > 0 else i for i in reversed(q))); M.append(m)
    h(0, 0, 1, 6, 5); h(0, 1, 2, 6); h(0, 2, 3, 7, 6); h(2, 3, 4, 8, 7); h(1, 5, 6, 7, 8)
    p += [faceta(V, F, ['vidro', 'pintura', 'preto'], M, .02)]
    # "olhos" da máscara, frisos luminosos do time
    p += par(malha([(.34, .47, 2.115), (.84, .60, 1.72), (.86, .53, 1.72), (.40, .41, 2.12)], [(0, 1, 2, 3)], 'farol'))
    p += par(tubo([(.98, .80, 1.08), (.955, .765, .10), (1.045, .925, -1.18), (.905, .945, -2.12)], .016, 'luz', 5))
    p += [malha([(-.86, .80, -2.165), (.86, .80, -2.165), (.80, .70, -2.18), (-.80, .70, -2.18)], [(0, 1, 2, 3)], 'lanterna')]
    p += [caixa(0, .42, -2.16, 1.3, .22, .12, 'preto', .03)] + par(caixa(.40, .42, -2.23, .30, .09, .05, 'interno', .02)) + par(caixa(.40, .42, -2.215, .36, .14, .05, 'aco', .02))
    # lâminas do capô traseiro
    for k in range(4):
        p += [caixa(0, 1.02 - k * .012, -1.02 - k * .2, .84 - k * .05, .025, .11, 'fosco', .008, inclina=.04)]
    # ímã em ferradura no teto, polos para a frente
    y, rx = 1.40, .60
    arco = [(math.cos(PI * i / 14) * rx, y - .05 * math.sin(PI * i / 14), -1.12 - math.sin(PI * i / 14) * .74) for i in range(15)]
    p += [tubo([(rx, y, .16)] + arco + [(-rx, y, .16)], .155, 'pintura', 12, achata=.86)]
    p += par(cilindro((rx, y, .30), .160, .34, 'z', 'cromo', 18, b=.03))
    for z in (-.10, -.26, -.42):
        p += par(giro([(.150, -.035), (.186, -.025), (.186, .025), (.150, .035)], 'z', (rx, y, z), 'luz' if z == -.26 else 'preto', 18, tampa=False))
    p += par(tubo([(.60, .98, -1.10), (.60, 1.32, -1.0)], .05, 'preto', 8)) + par(tubo([(.60, .90, .02), (.60, 1.30, -.02)], .045, 'preto', 8))
    # garras curtas no para-choque
    p += par(tubo([(.62, .42, 1.90), (.66, .40, 2.20), (.50, .40, 2.38)], .055, 'aco', 8))
    p += lados(corpo, 5, .60, -.42, .16, 1.5)
    r = dict(rodas=rod, bocal=[(.40, .42, -2.30), (-.40, .42, -2.30)], ima=[(.60, 1.40, .48), (-.60, 1.40, .48)])
    return p, {'roda_d': roda(.43, .36, .29, 'laminas', cor='aro_esc'), 'roda_t': roda(.46, .44, .30, 'laminas', cor='aro_esc')}, r


# ============================================================== 5. BRUTUS — picape gigante
def brutus():
    g = dict(
        yb=[(-2.0, 1.02), (-1.6, .96), (1.6, .96), (2.0, 1.04)],
        ws=[(-2.0, .82), (0, .88), (2.0, .80)],
        wm=[(-2.0, .88), (-1.3, .96), (0, .92), (1.3, .96), (2.0, .86)],
        ym=[(-2.0, 1.30), (2.0, 1.28)],
        wt=[(-2.0, .82), (0, .84), (2.0, .76)],
        yt=[(-2.0, 1.54), (-1.0, 1.56), (.6, 1.56), (2.0, 1.46)],
        yc=[(-2.0, 1.56), (.6, 1.62), (1.4, 1.60), (2.0, 1.50)],
    )
    zs = [-2.0, -1.92, -1.4, -.8, -.2, .5, 1.0, 1.5, 1.92, 2.0]
    corpo = chapa_guias(g, zs, ['pintura', 'preto', 'branco'], lambda i, j: 1 if j == 0 else 2 if j == 5 and i >= 5 else 0, 2,
                        {1: .7, 2: .4, 3: .6, 4: .7}, {0: .9, 9: .9})
    R1 = .80
    rod = [(.95, R1, 1.36, R1, .62), (.95, R1, -1.36, R1, .62)]
    for z in (1.36, -1.36):
        booleana(corpo, cilindro((0, .84, z), .74, 3.0, 'x', 'interno', 32))
    suaviza(corpo, 34)
    p = [corpo]
    p += [cabine((-.62, .86, .86, .84, 1.54, 1.58), (-.46, .34, .70, .68, 2.16, 2.14), b=.08)]
    p += [caixa(0, 1.56, -1.34, 1.42, .10, 1.20, 'fosco', .02)] + par(caixa(.84, 1.62, -1.34, .13, .14, 1.30, 'pintura', .04)) + [caixa(0, 1.62, -1.98, 1.72, .14, .11, 'pintura', .04)]
    # santantônio e luzes do teto
    for z in (-.78, -1.02):
        p += [tubo([(-.76, 1.60, z), (-.70, 2.20, z), (-.52, 2.32, z), (.52, 2.32, z), (.70, 2.20, z), (.76, 1.60, z)], .05, 'cromo', 9)]
    p += par(tubo([(.60, 2.28, -.90), (.74, 1.66, -1.85)], .042, 'cromo', 8))
    for x in (-.45, -.15, .15, .45):
        p += [cilindro((x, 2.43, -.80), .115, .13, 'z', 'preto', 16, b=.02), cilindro((x, 2.43, -.725), .092, .02, 'z', 'farol', 16)]
    # escapamentos em pé
    p += par(cilindro((.90, 1.95, -.72), .07, .95, 'y', 'cromo', 14)) + par(cilindro((.90, 2.44, -.72), .052, .03, 'y', 'interno', 12))
    p += par(cilindro((.90, 1.86, -.72), .092, .42, 'y', 'aco', 14, b=.02))
    # frente
    p += [caixa(0, 1.26, 1.99, 1.40, .26, .07, 'interno', .02)] + [caixa(x, 1.26, 2.03, .05, .26, .04, 'cromo') for x in (-.42, -.28, -.14, 0, .14, .28, .42)]
    p += par(caixa(.63, 1.28, 2.02, .24, .18, .06, 'farol', .03))
    p += [caixa(0, .98, 2.06, 1.74, .22, .24, 'amarelo', .04)] + [caixa(x, .98, 2.06, .16, .232, .252, 'preto', .04) for x in (-.68, -.34, 0, .34, .68)]
    p += [tubo([(-.62, .98, 2.20), (-.60, 1.36, 2.30), (-.48, 1.54, 2.24), (.48, 1.54, 2.24), (.60, 1.36, 2.30), (.62, .98, 2.20)], .052, 'cromo', 9)]
    p += [tubo([(-.60, 1.30, 2.30), (.60, 1.30, 2.30)], .042, 'cromo', 8)]
    p += par(caixa(.70, 1.34, -2.045, .22, .20, .06, 'lanterna', .02)) + [caixa(0, 1.00, -2.06, 1.70, .20, .18, 'amarelo', .04)]
    p += [caixa(x, 1.00, -2.06, .16, .212, .192, 'preto', .04) for x in (-.68, -.34, 0, .34, .68)]
    # chassi, eixos e amortecedores à mostra
    p += par(caixa(.42, .88, 0, .12, .14, 3.7, 'ferro', .02))
    for z in (1.36, -1.36):
        p += [cilindro((0, R1, z), .10, 1.5, 'x', 'ferro', 12), giro([(.02, -.24), (.2, -.12), (.25, 0), (.2, .12), (.02, .24)], 'z', (0, R1, z), 'ferro', 14)]
        for dz in (-.26, .26):
            p += par(tubo([(.52, .74, z + dz * .4), (.62, 1.36, z + dz)], .055, 'amarelo', 8)) + par(tubo([(.52, .74, z + dz * .4), (.565, 1.02, z + dz * .7)], .035, 'cromo', 8))
    p += lados(corpo, 3, 1.26, .10, .165, 1.5)
    r = dict(rodas=rod, bocal=[(.90, 2.46, -.72), (-.90, 2.46, -.72)], fumaca_cima=True)
    return p, {'roda_d': roda(R1, .62, .42, 'caminhao', 34, garra=.17), 'roda_t': roda(R1, .62, .42, 'caminhao', 34, garra=.17)}, r


# ============================================================== 6. FOGUETE — bólido com turbina
def foguete():
    # fuselagem em gota
    F = [(-2.05, .50, .74), (-1.9, .55, .74), (-1.4, .62, .74), (-.8, .64, .74), (-.1, .60, .72), (.6, .53, .69), (1.2, .43, .65), (1.75, .29, .61), (2.15, .15, .58), (2.4, .03, .57)]
    k = 28
    v, f, idx = [], [], []
    for z, r, y in F:
        for i in range(k):
            t = 2 * PI * i / k
            v.append((math.cos(t) * r * 1.02, y + math.sin(t) * r * .92, z))
    nomes = ['pintura', 'branco', 'preto']
    for j in range(len(F) - 1):
        for i in range(k):
            a, b = j * k + i, j * k + (i + 1) % k
            f.append((a, b, b + k, a + k)); idx.append(1 if j >= 7 else 0)
    f.append(tuple(range(k))); idx.append(2)
    f.append(tuple(range((len(F) - 1) * k, len(F) * k))); idx.append(1)
    corpo = malha(v, f, nomes, idx)
    suaviza(corpo, 40)
    p = [corpo]
    # anel cromado do bico, friso
    p += [giro([(.292, 1.70), (.312, 1.72), (.306, 1.78), (.285, 1.80)], 'z', (0, .61, 0), 'cromo', 28, tampa=False)]
    p += [tubo([(0, .575, 2.36), (0, .572, 2.62)], .018, 'cromo', 6)]
    # bolha do piloto
    S = [(.78, .10, 1.13), (.62, .25, 1.22), (.30, .34, 1.40), (-.05, .36, 1.46), (-.42, .33, 1.42), (-.80, .22, 1.32), (-1.0, .10, 1.27)]
    bol = chapa([(z, [(w, 1.0), (w * .98, 1.0 + (y - 1.0) * .45), (w * .74, 1.0 + (y - 1.0) * .84), (w * .4, y - .01), (0, y)]) for z, w, y in S], ['vidro', 'cromo'], lambda i, j: 0, 2)
    suaviza(bol, 60)
    p += [bol]
    # turbina: carenagem, bocal, anéis e brilho
    c = (0, .74, 0)
    p += [giro([(.52, -1.70), (.66, -1.76), (.69, -1.90), (.69, -2.12), (.64, -2.20)], 'z', c, ['cromo', 'pintura', 'pintura', 'cromo'], 32, tampa=False)]
    p += [giro([(.62, -2.10), (.60, -2.22), (.52, -2.40), (.49, -2.44), (.46, -2.42), (.52, -2.16), (.50, -1.92)], 'z', c, ['queimado', 'queimado', 'cromo', 'cromo', 'queimado', 'interno'], 32, tampa=False)]
    p += [virada(giro([(.51, -2.07), (.20, -2.08)], 'z', c, 'fogo', 24, tampa=False), (0, 0, -1)), giro([(.20, -2.04), (.17, -2.14), (.002, -2.36)], 'z', c, 'aco', 24, tampa=False)]
    for i in range(12):
        a = 2 * PI * i / 12
        p += [tubo([(math.cos(a) * .18, .74 + math.sin(a) * .18, -2.13), (math.cos(a) * .50, .74 + math.sin(a) * .50, -2.15)], .022, 'queimado', 5)]
    # três aletas
    def aleta(ang, h, mat='pintura'):
        ca, sa = math.cos(ang), math.sin(ang)
        pr = [(.50, -.75), (.62, -.95), (1.0 * h, -1.85), (1.06 * h, -2.35), (.86 * h, -2.36), (.62, -1.95), (.50, -1.9)]
        e = .035
        q = [(ca * r + s * sa * e * (1.3 - .7 * (r - .5)), .74 + sa * r - s * ca * e * (1.3 - .7 * (r - .5)), z) for s in (1, -1) for r, z in pr]
        n = len(pr)
        return suaviza(malha(q, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat), 25)
    p += [aleta(PI / 2, 1.05), aleta(PI * .11, 1.0), aleta(PI * .89, 1.0)]
    p += [cilindro((0, 1.80, -2.20), .05, .34, 'z', 'lanterna', 10, b=.02)]
    # rodas de fora, braços, para-lamas finos
    rod = [(.86, .38, 1.36, .38, .30), (.86, .54, -1.18, .54, .46)]
    for (x, y, z, r, larg) in rod:
        for dz in (-.24, .24):
            p += par(tubo([(.30, .62, z + dz), (x - larg * .42, y, z + dz * .15)], .035, 'cromo', 7)) + par(tubo([(.36, .42, z + dz), (x - larg * .42, y - .06, z + dz * .15)], .03, 'cromo', 7))
    p += par(para_lamas(.70, .38, 1.36, .43, .32, 'pintura', 15, 165, .05, 14)) + par(para_lamas(.64, .54, -1.18, .60, .46, 'pintura', 10, 170, .06, 16))
    p += par(tubo([(.62, .68, 1.36), (.86, .82, 1.36)], .02, 'cromo', 6))
    # faróis em charuto, tomadas de ar laterais
    p += par(giro([(.002, .30), (.09, .28), (.13, .20), (.145, .16), (.145, .10), (.10, -.12), (.02, -.24)], 'z', (.52, .86, 1.18), ['farol', 'farol', 'farol', 'cromo', 'pintura', 'pintura'], 18, tampa=False))
    p += par(tubo([(.36, .78, 1.14), (.50, .84, 1.16)], .035, 'cromo', 6))
    p += par(giro([(.002, .10), (.15, .10), (.19, .14), (.205, .08), (.19, -.5), (.06, -.95)], 'z', (.60, .92, -.18), ['interno', 'cromo', 'cromo', 'pintura', 'pintura'], 18, tampa=False))
    # chamas pintadas: línguas claras no nariz
    for s in (1, -1):
        for (t, c2, w) in ((.55, 1.45, .17), (.05, 1.15, .15), (-.40, 1.0, .12)):
            pts = [(-.5, 0), (-.2, w * .55), (.18, w * .5), (.55, 0), (.18, -w * .5), (-.2, -w * .55)]
            d = (math.cos(t) * s, math.sin(t), 0)
            up = (-math.sin(t) * s, math.cos(t), 0)
            p += [adesivo(corpo, [(a * 1.1, b) for a, b in pts], [(0, 1, 2, 3, 4, 5)], (d[0] * .9, .68 + d[1] * .9, c2), (0, 0, -s), up, 'amarelo', .012, .15)]
    p += lados(corpo, 11, .72, -.62, .24, 1.3)
    r = dict(rodas=rod, bocal=[(0, .74, -2.42)], bocal_r=.44)
    return p, {'roda_d': roda(.38, .30, .25, 'raios'), 'roda_t': roda(.54, .46, .33, 'raios')}, r


CARROS = dict(flecha=flecha, canhao=canhao, besouro=besouro, gatuno=gatuno, brutus=brutus, foguete=foguete)


def main():
    quais = [a for a in sys.argv[1:] if a in CARROS] or list(CARROS)
    g, meta = Glb(), {}
    for nome in quais:
        t0 = time.time()
        limpa()
        corpo, extras, info = CARROS[nome]()
        d = solda(coleta(corpo))
        partes = {k: solda(coleta(v)) for k, v in extras.items()}
        # as rodas fazem sombra na lataria
        obst = [d]
        for i, (x, y, z, r, larg) in enumerate(info['rodas']):
            w = partes['roda_d' if i == 0 else 'roda_t']
            for s in (1, -1):
                q = w['pos'].copy(); q[:, 0] *= s
                obst.append({'pos': q + np.array([s * x, y, z], 'f'), 'idx': w['idx']})
        if 'cano' in partes:
            obst.append(partes['cano'])
        d['ao'] = oclusao(d, obst, 64)
        nv, nt = g.peca(nome, d)
        for k, w in partes.items():
            w['ao'] = oclusao(w, [w] if k != 'cano' else obst, 40, .8 if k != 'cano' else 1.4, chao=False)
            a, b = g.peca(nome + '_' + k, w); nv += a; nt += b
        meta[nome] = info
        print(f'{nome}: {nv} vertices, {nt} triangulos, {time.time() - t0:.1f}s', flush=True)
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    arq = SAIDA if len(quais) == len(CARROS) else os.environ.get('SAIDA', '/tmp/carros_parcial.json')
    g.grava(arq, meta)
    print(arq, os.path.getsize(arq) // 1024, 'KB')


if __name__ == '__main__':
    main()
