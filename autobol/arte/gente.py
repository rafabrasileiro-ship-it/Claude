# Torcida do Autobol: atlas de recortes com seis figuras em quatro poses por estádio. (Os goleiros estão em goleiros.py.)
#   GENTE=<corpos .blend, ver corpos.py> python arte/gente.py [nomes]
#
# Torcida: cada recorte guarda vermelho = claro/escuro, verde = roupa que muda de cor, azul = pele. O jogo pinta na hora.

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa
import kit
from mathutils import Matrix
from PIL import Image

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets')


def elip(c, r, m, n=12, tampa=None):
    """Elipsoide; r = número ou (rx, ry, rz)."""
    r = (r, r, r) if not isinstance(r, tuple) else r
    k = max(4, n // 2 + 1)
    per = [(math.sin(PI * i / k), -math.cos(PI * i / k)) for i in range(k + 1)]
    per[0], per[-1] = (.0005, -1), (.0005, 1)
    ob = giro(per, 'y', (0, 0, 0), m, n, tampa=False)
    for v in ob.data.vertices:
        x, y, z = v.co.x, v.co.z, -v.co.y
        v.co = (x * r[0] + c[0], -(z * r[2] + c[2]), y * r[1] + c[1])
    arruma_normais(ob)
    return suaviza(ob, 80)


def membro(pts, raios, m, n=9):
    """Braço ou perna: tubo de raio variável com juntas redondas."""
    raios = raios if isinstance(raios, (list, tuple)) else [raios] * len(pts)
    out = []
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        out.append(cone(a, b, raios[i], raios[i + 1], m, n))
    for p, r in zip(pts, raios):
        out.append(elip(p, r * .995, m, n))
    return out


def cone(a, b, r0, r1, m, n=10):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized(); l = d.orthogonal().normalized(); u = d.cross(l)
    v = [tuple(p + (l * math.cos(2 * PI * i / n) + u * math.sin(2 * PI * i / n)) * r) for p, r in ((a, r0), (b, r1)) for i in range(n)]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    return suaviza(malha(v, f, m), 50)


# ================================================================== torcida
CELULA = (1.4, 2.1)               # metros que cabem num recorte
COLS, LINS, PX = 4, 6, 128        # 4 poses x 6 figuras; 128 px de largura por recorte

for nome, cinza in (('t_roupa', .92), ('t_pele', .95), ('t_escuro', .03), ('t_medio', .62), ('t_claro', .92), ('t_cinza', .6), ('t_cabelo', .62), ('t_calca', .85), ('t_metal', .27), ('t_couro', .085)):
    material(nome, (cinza,) * 3, 0, .8)

# braço (direção do ombro ao cotovelo, do cotovelo ao punho) em cada pose: 0 = parado, 1 = palmas, 2 = braços para cima, 3 = um braço; duas versões de cada
SOLTO, PALMA, ALTO, PUNHO = ((.20, .04, -1), (.12, -.34, -1)), ((.34, -.34, -.80), (-.60, -.74, .34)), ((.52, -.10, .74), (.02, -.08, 1)), ((.72, -.16, .42), (-.16, -.16, 1))
QUADRIL_, BOLSO = ((.46, .16, -.90), (-.62, -.30, -.52)), ((.22, .18, -1), (-.10, -.42, -.80))
POSES = [[(SOLTO, SOLTO), (BOLSO, SOLTO), (QUADRIL_, SOLTO)], [(PALMA, PALMA)] * 3, [(ALTO, ALTO), (PUNHO, PUNHO), (PUNHO, ALTO)], [(ALTO, SOLTO), (PUNHO, QUADRIL_), (PUNHO, BOLSO)]]
VIRA = [((5, 1, 1), (10, -3, 2), ((2, 3), (4, 0))), ((-4, 3, 0), (-6, 2, -2), ((3, 0), (3, 0))), ((3, -3, 0), (4, -9, 0), ((5, 4), (5, 0))), ((-6, -1, -2), (-12, -6, 3), ((2, 0), (6, 5)))]
_pano = {}


def gente(chave, pose, i, sexo, faz, gordo=0.0, forte=0.0, cabeca=1.0, **op):
    """Uma pessoa vestida. faz(C) devolve [(pano, material, espessura)] e o que fica tampado; a roupa é feita uma vez por figura e só muda de pose."""
    from corpos import Pose, cabelo, corpo, molda, pele, rosto, veste
    if chave not in _pano:
        C = molda(corpo(sexo), gordo, forte, cabeca); _pano[chave] = (C, *faz(C))
    C, pecas, tampa = _pano[chave]; t, c, pe = VIRA[pose]; ab = op.get('abre', 0); bs = [((a[0] + ab * (a[2] < -.5), *a[1:]), (b[0] + ab * 1.2 * (b[2] < -.5), *b[1:])) for a, b in POSES[pose][i % 3]]; p = Pose(C, bs, t, (c[0] + (i * 7 % 11 - 5), c[1], c[2]), pe)
    o = [pele(p, tampa, 't_pele')] + [veste(p, a, m, e) for a, m, e in pecas] + rosto(p, pose > 0, op.get('barba'), 't_escuro', 't_cabelo')
    if op.get('cabelo'):
        o += cabelo(p, op['cabelo'], 't_cabelo', i)
    return p, o


def roupa_comum(manga=.62, barra=-.03, solto=.75, calca=.075, perna=(.080, .088), folga=.013, cos=-.03, cano=.10, gola=.5, m_calca='t_calca', m_pe='t_claro'):
    def faz(C):
        from corpos import c_calca, c_camisa, c_sapato, pano
        a, b, c = c_camisa(C, barra, manga, gola), c_calca(C, cos, calca), c_sapato(C, cano); b2 = np.minimum(b, .05 - a)            # a calça some debaixo da camisa
        return [(pano(C, a, folga + .006, 14, .007, 13, 3, solto), 't_roupa', .005), (pano(C, b2, folga, 12, .006, 14, 9, 0, perna), m_calca, .005), (pano(C, c, .010, 16, 0, 1, 0), m_pe, 0)], np.maximum.reduce([a, b, c]) - .025
    return faz


def na_cabeca(p, V, F, m):
    from corpos import malha as _m
    so = np.zeros(14); so[1] = 1; V = np.array(V, float); return _m('chapeu', p.poe(V, np.tile(so, (len(V), 1))), F, m)


def bone(p, m='t_roupa', aba=True):
    """Boné: copa justa na cabeça e aba curva para a frente."""
    from corpos import normais, recorta, arestas, alisa
    from corpos import malha as _m
    C = p.C; X = C['X']; q = np.clip((X[:, 1] - C['testa']) / .19, 0, 1); g = np.where(C['W'][:, 1] > .5, X[:, 2] - (C['topo'] - .062 - .035 * q), -1); V, F, W, N = recorta(X, C['F'], g, C['W'], normais(X, C['F'])); E = arestas(F); V = V + N * .016
    for _ in range(8):
        V = alisa(V, E, .5) + N * .001
    o = [_m('bone', p.poe(V, W), F, m)]; z, y = C['topo'] - .060, C['testa'] + .012; A, G, n = [], [], 12
    for i in range(5):
        for k in range(n + 1):
            a = math.pi * (k / n - .5) * .84; r = .078 + i * .021; A.append((math.sin(a) * .078, y + .070 - math.cos(a) * r, z - .006 * i - .020 * (math.sin(a)) ** 2))
    G = [(i * (n + 1) + k, i * (n + 1) + k + 1, (i + 1) * (n + 1) + k + 1, (i + 1) * (n + 1) + k) for i in range(4) for k in range(n)]
    if aba:
        a = na_cabeca(p, A, G, m); mo = a.modifiers.new('e', 'SOLIDIFY'); mo.thickness = .006; o.append(a)
    return o


def pessoa(pose, tipo):
    """Torcida brasileira: camisa do time ou de rua, jeans ou bermuda."""
    curta = roupa_comum(calca=.46, perna=(.105, .100), m_pe='t_claro')
    if tipo == 0:
        return gente('br0', pose, 0, 'male', roupa_comum(), cabelo='curto')[1]
    if tipo == 1:
        return gente('br1', pose, 1, 'female', roupa_comum(manga=.45, perna=(.066, .078)), cabelo='comprido')[1]
    if tipo == 2:
        p, o = gente('br2', pose, 2, 'male', curta, gordo=1.0, barba='cheia'); return o + bone(p)
    if tipo == 3:
        return gente('br3', pose, 3, 'female', roupa_comum(manga=.12, calca=.60, perna=(.095, .092), gola=.35), cabelo='rabo')[1]
    if tipo == 4:
        return gente('br4', pose, 4, 'male', curta, forte=1.0, cabelo='raspado', barba='rala')[1]
    p, o = gente('br5', pose, 5, 'male', roupa_comum(manga=.8, calca=.50, perna=(.10, .10)), cabeca=1.16); return encolhe(o + bone(p) + bracadeira(p), .76)


def encolhe(o, e):
    for x in o:
        x.data.transform(Matrix.Scale(e, 4))
        for m in x.modifiers:
            for k in ('thickness', 'width'):
                if hasattr(m, k):
                    setattr(m, k, getattr(m, k) * e)
    return o


def bracadeira(p):
    return []


def urbano(pose, tipo):
    """Torcida de Tóquio: casaco, moletom, saia; penteados modernos."""
    from corpos import saia
    longa = dict(manga=1.92, barra=-.06, solto=.9, folga=.018)
    if tipo == 0:
        return gente('tq0', pose, 0, 'male', roupa_comum(**longa, perna=(.070, .080), m_pe='t_claro'), cabelo='medio')[1]
    if tipo == 1:
        p, o = gente('tq1', pose, 1, 'female', roupa_comum(**longa, cano=.34, perna=(.05, .07), m_pe='t_medio'), cabelo='comprido'); J = p.C['J']; z = J['cintura'][2] - .10; return o + [saia(p, z, z - .38, (.165, .125), (.235, .195), 't_calca', 13, .10, 2)]
    if tipo == 2:
        p, o = gente('tq2', pose, 2, 'male', roupa_comum(**longa), forte=.6, barba='rala'); return o + bone(p, 't_medio')
    if tipo == 3:
        p, o = gente('tq3', pose, 3, 'female', roupa_comum(manga=1.4, solto=1.0, folga=.022, perna=(.062, .074)), cabelo='coque'); z = p.C['J']['cintura'][2] - .06; return o + [saia(p, z, z - .30, (.172, .135), (.205, .170), 't_roupa', 9, .06, 3)]
    if tipo == 4:
        return gente('tq4', pose, 4, 'male', roupa_comum(manga=.7, perna=(.075, .085)), cabelo='curto')[1]
    p, o = gente('tq5', pose, 5, 'female', roupa_comum(**longa, perna=(.060, .072), m_pe='t_medio'), cabelo='medio'); z = p.C['J']['cintura'][2] - .04; return o + [saia(p, z, z - .44, (.176, .138), (.220, .182), 't_roupa', 8, .06, 5)]


def _ro(*a, **k):
    return gente(*a, abre=.17, **k)


def romano(pose, tipo):
    """Roma: senador de toga, matrona de véu, plebeu de túnica curta, legionário de armadura, moça de coque, velho calvo de barba."""
    from corpos import c_camisa, c_sapato, pano, saia, recorta, normais
    from corpos import malha as _m
    def tunica(manga=.75, folga=.018):
        def faz(C):
            a, c = c_camisa(C, .04, manga), c_sapato(C, .07); return [(pano(C, a, folga, 14, .012, 17, 5, .8), 't_roupa', .006), (pano(C, c, .006, 10, 0, 1, 0), 't_couro', 0)], np.maximum(a, c) - .025
        return faz
    def toga(p, z1, larg=1.0, m='t_roupa', faixa='t_claro'):
        J = p.C['J']; z = J['cintura'][2] + .03; o = [saia(p, z, z1, (.170 * larg, .130 * larg), (.255 * larg, .215 * larg), m, 15, .13, 4)]
        if faixa:
            C = p.C; X = C['X']; om, qu = J['ombro', 0], J['quadril', 1]; n = np.array([.62, 0, -.78]); c = np.array([.02, 0, J['cintura'][2] + .16]); d = (X - c) @ n; g = np.minimum.reduce([.105 - abs(d), X[:, 2] - J['cintura'][2] + .10, (.5 - C['W'][:, 1]) * .1, (.35 - C['braco'] * (C['W'][:, 2:8].sum(1) > .3)) * .28]); V, F, W = pano(C, g, .050, 9, .020, 22, 8, .8); o.append(_m('faixa', p.poe(V, W), F, faixa)); o[-1].modifiers.new('e', 'SOLIDIFY').thickness = .012
        return o
    def veu(p, m='t_roupa'):
        C = p.C; X = C['X']; q = np.clip((X[:, 1] - C['testa']) / .10, 0, 1); g = np.where(C['W'][:, 1] > .5, X[:, 2] - (C['topo'] - .045 - .26 * q), -1); g = np.where((abs(X[:, 0]) < .062) & (X[:, 1] < C['testa'] + .085), np.minimum(g, X[:, 2] - C['topo'] + .055), g); V, F, W = pano(C, g, .034, 12, .008, 26, 2); return [_m('veu', p.poe(V, W), F, m)] + [_m('manto', p.poe(V, W), F, m) for V, F, W in [pano(C, np.minimum.reduce([X[:, 2] - C['J']['ombro', 0][2] + .22, X[:, 1] - C['J']['cintura'][1] - .01 + .35 * np.clip(C['J']['ombro', 0][2] - .02 - X[:, 2], 0, 1), (.85 - np.maximum(C['braco'], 0)) * .28]), .040, 10, .016, 20, 3)]]
    if tipo == 0:
        p, o = _ro('ro0', pose, 0, 'male', tunica(), cabelo='curto'); return o + toga(p, .06)
    if tipo == 1:
        p, o = _ro('ro1', pose, 1, 'female', tunica(.9), cabelo='medio'); return o + toga(p, .04, 1.02, faixa=None) + veu(p)
    if tipo == 2:
        p, o = _ro('ro2', pose, 2, 'male', tunica(.62), forte=.5, cabelo='curto', barba='rala'); J = p.C['J']; return o + [saia(p, J['cintura'][2] - .02, .50, (.186, .148), (.250, .212), 't_roupa', 16, .10, 6), saia(p, J['cintura'][2] + .03, J['cintura'][2] - .03, (.196, .156), (.198, .158), 't_couro', 3, .0, 1, k=2)]
    if tipo == 3:
        def couraca(C):
            a, c = c_camisa(C, .02, .55), c_sapato(C, .16); b = c_camisa(C, .06, .16, .4); return [(pano(C, a, .012, 10, .008, 17, 5), 't_roupa', .005), (pano(C, b, .030, 16, 0, 1, 0, .6), 't_metal', .012), (pano(C, c, .008, 10, 0, 1, 0), 't_couro', 0)], np.maximum(a, c) - .025
        p, o = _ro('ro3', pose, 3, 'male', couraca, forte=.8); C, J = p.C, p.C['J']; X = C['X']; o += [saia(p, J['cintura'][2] - .03, .52, (.200, .158), (.255, .215), 't_roupa', 18, .07, 6)]
        q = np.clip((X[:, 1] - C['testa']) / .16, 0, 1); g = np.where(C['W'][:, 1] > .5, X[:, 2] - (C['topo'] - .055 - .13 * q ** 1.5), -1); V, F, W = pano(C, g, .024, 14, 0, 1, 0); o += [_m('elmo', p.poe(V, W), F, 't_metal')]; z, y = C['topo'], C['testa']
        k = 14; cr = [(math.cos(a) * r, math.sin(a) * r) for r in (.115, .185) for a in np.linspace(.35, 2.75, k)]; V = [(s * .016, y + .095 - a, z - .098 + b) for s in (1, -1) for a, b in cr]; F = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [(2 * k + i, 3 * k + i, 3 * k + i + 1, 2 * k + i + 1) for i in range(k - 1)] + [(k + i, k + i + 1, 3 * k + i + 1, 3 * k + i) for i in range(k - 1)]
        return o + [na_cabeca(p, V, F, 't_roupa')]
    if tipo == 4:
        p, o = _ro('ro4', pose, 4, 'female', tunica(.35), cabelo='coque'); return o + toga(p, .05, 1.0, faixa=None)
    p, o = _ro('ro5', pose, 5, 'male', tunica(1.1), gordo=.7, cabelo='careca', barba='cheia'); return o + toga(p, .08, 1.12)


def perfil_corpo(per, m, frente=(0, 0), n=36, achata=1.0):
    """Sólido de revolução com barriga: per = [(raio, altura, avanço)]."""
    from corpos import malha as _m
    V = [(math.cos(2 * PI * k / n) * r, -av + math.sin(2 * PI * k / n) * r * achata, y) for r, y, av in per for k in range(n)]; F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(per) - 1) for k in range(n)]
    return _m('corpo', np.array(V), F, m)


def pinguim(pose, tipo):
    """Pinguim-imperador: costas pretas, peito branco com a mancha dourada no pescoço, bico fino. 0, 1, 2 = adultos (cachecol, sem nada, gorro); 3 = filhote de penugem; 4, 5 = adultos."""
    from corpos import malha as _m
    filhote = tipo == 3; h = {0: 1.0, 1: 1.04, 2: .96, 3: .66, 4: 1.0, 5: .92}[tipo]; jeito = [(0, 0), (.02, .03), (0, .09), (-.03, .05)][pose]
    per = [(.03, .045, 0), (.17, .06, .01), (.235, .16, .02), (.268, .34, .035), (.272, .52, .045), (.255, .70, .045), (.215, .86, .040), (.158, .985, .030), (.118, 1.06, .022), (.108, 1.12, .022), (.112, 1.17, .030), (.108, 1.225, .036), (.085, 1.275, .038), (.045, 1.305, .038), (.004, 1.315, .038)]
    if filhote:
        per = [(.03, .045, 0), (.22, .06, .01), (.30, .18, .02), (.325, .36, .03), (.32, .55, .03), (.28, .74, .03), (.20, .88, .025), (.145, .95, .02), (.140, 1.02, .03), (.150, 1.10, .04), (.145, 1.18, .045), (.115, 1.25, .045), (.06, 1.295, .045), (.004, 1.305, .045)]
    # mais fatias, com curva suave
    P = np.array(per); t = np.linspace(0, len(P) - 1, 64); Q = np.stack([np.interp(t, range(len(P)), P[:, i]) for i in range(3)], 1)
    for _ in range(3):
        Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    n = 72; V = np.array([(math.cos(2 * PI * k / n) * r, -av - math.sin(2 * PI * k / n) * r * .96, y) for r, y, av in Q for k in range(n)]); y = V[:, 2]; V[:, 0] += jeito[0] * np.clip(y - .9, 0, 1) * 3; V[:, 1] += jeito[1] * np.clip(y - .9, 0, 1)
    F, M = [], []
    for i in range(len(Q) - 1):
        for k in range(n):
            a = 2 * PI * (k + .5) / n; f = math.sin(a); c = abs(math.cos(a)); z = (Q[i, 1] + Q[i + 1, 1]) / 2; F.append((i * n + (k + 1) % n, i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n))
            if filhote:
                m = 2 if z < 1.0 else (1 if (f > .1 and 1.03 < z < 1.20) else 0)
            elif z > 1.085:
                m = 0                                                                              # cabeça preta
            elif z > .93:
                la = c / max(.01, 1); m = 3 if (f > -.35 and c > .50 and z > .975) else (1 if f > .45 else 0)   # manchas douradas dos lados do pescoço
            else:
                m = 1 if f > .60 - .12 * (z < .3) else 0
            M.append(m)
    o = _m('corpo', V, F, ['t_escuro_p', 't_claro', 't_pluma', 't_pele']); o.data.polygons.foreach_set('material_index', M); s = [o]; ce = Vector((jeito[0] * 1.0, -.036 + jeito[1] * .3, 1.20))
    def ponta(A, r, m, k=10):
        A = np.array(A, float); B, G = [], []
        for i, (p, q) in enumerate(zip(A, r)):
            q = q if isinstance(q, tuple) else (q, q); B += [(p[0] + math.cos(2 * PI * j / k) * q[0], p[1], p[2] + math.sin(2 * PI * j / k) * q[1]) for j in range(k)]
        G = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(A) - 1) for j in range(k)]; return _m('b', np.array(B), G, m)
    b = -.09 if pose == 2 else 0; s += [ponta([(ce.x, ce.y - .080, ce.z - .005), (ce.x, ce.y - .130, ce.z - .010 - b * .3), (ce.x, ce.y - .185, ce.z - .026 - b), (ce.x, ce.y - .215, ce.z - .045 - b)], [(.030, .030), (.018, .019), (.010, .011), (.002, .002)], 't_escuro_p')]
    if not filhote:
        s += [ponta([(ce.x + q * .008, ce.y - .095, ce.z - .022), (ce.x + q * .010, ce.y - .140, ce.z - .026 - b * .4), (ce.x + q * .006, ce.y - .180, ce.z - .038 - b)], [(.014, .008), (.010, .007), (.003, .003)], 't_pele', 7) for q in (1, -1)]
    for q in (1, -1):
        s += [ponta([(ce.x + q * .058, ce.y - .062, ce.z + .018), (ce.x + q * .066, ce.y - .080, ce.z + .018)], [.011, .002], 't_claro' if not filhote else 't_escuro', 8)]
        # nadadeira: lâmina comprida, abre conforme a pose
        k = pose if pose < 3 else (2 if q > 0 else 0); ab = [.10, .62, 1.32, 0][k] if k != 1 else .62; c = 10; L = .47 if not filhote else .36; A, G = [], []
        for i in range(c + 1):
            u = i / c; l = (.060 * (1 - u) ** .5 + .034 * math.sin(PI * min(1, u * 1.15)) + .004); e = .016 * (1 - u) + .004; fi = [.75, .95, 1.25][k]; d = ab * (.7 + .3 * u); px, pz = q * (.205 + math.sin(d) * L * u), .865 - math.cos(d) * L * u + (.02 if k == 2 else 0); nx, nz = math.cos(d) * q, math.sin(d)
            for w, v in ((-1, 0), (-.5, 1), (.5, 1), (1, 0), (.5, -1), (-.5, -1)):
                tx, tz = q * math.sin(d), -math.cos(d); ux, uz = -tz * q * math.sin(fi), tx * q * math.sin(fi); uy = math.cos(fi); A.append((px + ux * w * l + nx * v * e, -.030 + uy * w * l - .05 * u, pz + uz * w * l + nz * v * e))
        G = [(i * 6 + j, i * 6 + (j + 1) % 6, (i + 1) * 6 + (j + 1) % 6, (i + 1) * 6 + j) for i in range(c) for j in range(6)] + [tuple(range(6))[::-1], tuple(range(c * 6, c * 6 + 6))]; s += [_m('asa', np.array(A), G, 't_escuro_p' if not filhote else 't_pluma')]
        s += [ponta([(q * .10 + x, -.06, .035), (q * .10 + x * 1.5, -.16, .025), (q * .10 + x * 1.9, -.225, .012)], [(.035, .03), (.026, .02), (.012, .008)], 't_escuro', 8) for x in (-.035, 0, .035)]
    if tipo in (0, 4):
        s += [giro([(.120, -.045), (.158, -.015), (.160, .02), (.118, .045)], 'y', (jeito[0], 1.035, .024), 't_roupa', 26, tampa=False), caixa(.075, .86, .235, .085, .30, .03, 't_roupa', .012)]
    if tipo in (2, 5):
        s += [giro([(.121, 1.235), (.128, 1.25), (.118, 1.285), (.075, 1.345), (.002, 1.368)], 'y', (jeito[0] * 1.1, 0, .037), 't_roupa', 26, tampa=False), giro([(.122, 1.225), (.137, 1.235), (.137, 1.262), (.122, 1.272)], 'y', (jeito[0] * 1.1, 0, .037), 't_claro', 26, tampa=False), elip((jeito[0] * 1.1, 1.385, .037), .038, 't_claro', 10)]
    return encolhe(s, h * 1.12)


def lunar(pose, tipo):
    """Lua: 0, 2, 4 = astronautas de traje grosso; 1 = traje justo; 3, 5 = ETs cinzentos de olhos negros."""
    from corpos import Pose, c_calca, c_camisa, c_sapato, corpo, molda, normais, pano, pele, veste
    from corpos import malha as _m
    if tipo in (3, 5):
        k = ('et', tipo)
        if k not in _pano:
            C = dict(corpo('female')); X = C['X'].copy(); W, J = C['W'], C['J']; N = normais(X, C['F']); X -= N * (.012 * (W[:, 2:6].sum(1) + W[:, 8:12].sum(1)) + .010 * W[:, 0])[:, None]; C['X'] = X; _pano[k] = (C, [], None)
        C, _, _ = _pano[k]; t, c, pe = VIRA[pose]; p = Pose(C, POSES[pose][tipo % 3], t, c, pe); b = c_calca(C, .3, .06); g = np.maximum(c_camisa(C, -.03, 1.90, .4), b); X = C['X']; ce = C['cab'] + [0, .012, .02]; so = np.zeros(14); so[1] = 1
        o = [pele(p, np.maximum(g - .02, (C['W'][:, 1] - .80) * .1), 't_et'), veste(p, pano(C, g, .006, 6, .002, 14, 1), 't_roupa', .003)]
        per = np.array([(.030, -.185), (.030, -.135), (.034, -.118), (.050, -.095), (.068, -.055), (.090, -.005), (.112, .045), (.121, .085), (.114, .125), (.086, .158), (.045, .176), (.001, .181)]); tt = np.linspace(0, len(per) - 1, 34); per = np.stack([np.interp(tt, range(len(per)), per[:, i]) for i in (0, 1)], 1)
        for _ in range(2):
            per[1:-1] = (per[:-2] + 2 * per[1:-1] + per[2:]) / 4
        n = 26; V = np.array([(ce[0] + math.cos(2 * PI * j / n) * r, ce[1] + math.sin(2 * PI * j / n) * r * 1.16 - .012 * (z < -.02) + .02, ce[2] + z) for r, z in per for j in range(n)]); F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(per) - 1) for j in range(n)]; o += [_m('cabeca', p.poe(V, np.tile(so, (len(V), 1))), F, 't_et')]
        for s in (1, -1):
            n = 14; V = []; fr = ce[1] - .090
            for i in range(n + 1):
                for j in range(n):
                    f, h = PI * i / n, 2 * PI * j / n; x, z, y = math.sin(f) * math.cos(h) * .030, math.cos(f) * .046, math.sin(f) * math.sin(h) * .020; x, z = x * math.cos(.6) + z * math.sin(.6), z * math.cos(.6) - x * math.sin(.6); V.append((s * (.046 + x), fr + .012 + y + max(0, x) * .55 + abs(z) * .1, ce[2] + .012 + z))
            F = [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(n) for j in range(n)]; V = np.array(V); o += [_m('olho', p.poe(V, np.tile(so, (len(V), 1))), F, 't_escuro')]
        return encolhe(o, .90 if tipo == 3 else .80)
    grosso = tipo != 1; k = ('ast', tipo)
    if k not in _pano:
        C = molda(corpo('male' if tipo != 4 else 'female'), .2 if grosso else 0, 1.0 if grosso else 0); X, W, J = C['X'], C['W'], C['J']; cheio = np.where(W[:, 1] > .5, (.62 - W[:, 1]) * .1, 1.0); f = .050 if grosso else .022
        V, F, Wp = pano(C, cheio, f, 18, .010 if grosso else .005, 18, 3, .9); pega = Wp[:, 6] + Wp[:, 7] > .5; pe_ = Wp[:, 12] + Wp[:, 13] > .45; N = normais(V, F)
        # gomos do traje: anéis nas juntas dos braços e pernas
        for l in (0, 1):
            for a, b, ks in ((J['ombro', l], J['cotovelo', l], (2 + l, 4 + l)), (J['quadril', l], J['joelho', l], (8 + l, 10 + l))):
                d = (b - a) / np.linalg.norm(b - a); q = ((V - a) @ d); w = np.clip(Wp[:, ks[0]] + Wp[:, ks[1]] - .3, 0, 1); V += N * (np.sin(q * 2 * PI / .055) * .0065 * w * grosso)[:, None]
        mat = []; c = np.array([V[list(f_)].mean(0) for f_ in F]); wf = np.array([Wp[list(f_)].mean(0) for f_ in F])
        for q, w in zip(c, wf):
            faixa = any(abs(np.dot(q - J['ombro', l], (J['cotovelo', l] - J['ombro', l])) / np.dot(J['cotovelo', l] - J['ombro', l], J['cotovelo', l] - J['ombro', l]) - .62) < .13 and w[2 + l] > .5 for l in (0, 1)) or any(abs(q[2] - (J['joelho', l][2] + .14)) < .035 and w[8 + l] > .5 for l in (0, 1)); mat.append(1 if faixa or (tipo == 2 and w[0] > .5 and q[2] > J['cintura'][2] + .05) else 2 if w[6] + w[7] + w[12] + w[13] > .5 else 0)
        _pano[k] = (C, (V, F, Wp, mat), None)
    C, (V, F, Wp, mat), _ = _pano[k]; t, c, pe = VIRA[pose]; p = Pose(C, POSES[pose][tipo % 3], t, c, pe); J = C['J']; o = _m('traje', p.poe(V, Wp), F, ['t_claro', 't_roupa', 't_cinza']); o.data.polygons.foreach_set('material_index', mat); s = [o]; ce = C['cab']; tr = np.zeros(14); tr[0] = 1
    def bloco(V, F, m, w=tr):
        V = np.array(V, float); return _m('b', p.poe(V, np.tile(w, (len(V), 1))), F, m)
    def esfera(ce, r, m, n=28, corta=None):
        V = [(ce[0] + r[0] * math.sin(PI * i / n) * math.cos(2 * PI * j / n), ce[1] + r[1] * math.sin(PI * i / n) * math.sin(2 * PI * j / n), ce[2] + r[2] * math.cos(PI * i / n)) for i in range(n + 1) for j in range(n)]; F = [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(n) for j in range(n)]; return bloco(V, F, m)
    c = ce + [0, .012, .012]; s += [esfera(c, (.150, .160, .165), 't_claro'), esfera(c + [0, -.036, .000], (.133, .146, .124), 't_pele'), esfera(c + [.045, -.150, .045], (.022, .012, .016), 't_claro', 10)]
    def cubo(x0, x1, y0, y1, z0, z1, m, b=.03):
        V = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]; q = bloco(V, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], m); e = q.modifiers.new('b', 'BEVEL'); e.width = b; e.segments = 3; return q
    zc = J['cintura'][2]; yf = J['cintura'][1]
    s += [cubo(-.20, .20, yf + .10, yf + .30, zc + .02, zc + .56, 't_cinza', .05), cubo(-.095, .095, yf - .205, yf - .14, zc + .13, zc + .25, 't_cinza', .02), cubo(-.055, .02, yf - .215, yf - .19, zc + .17, zc + .21, 't_roupa', .005)]
    return encolhe(s, 1.03)


material('t_escuro_p', (.016,) * 3, 0, .8); material('t_pluma', (.30,) * 3, 0, .8); material('t_et', (.42,) * 3, 0, .8)
FIGURAS = dict(romanos=romano, brasil=pessoa, toquio=urbano, pinguins=pinguim, lua=lunar)


def torcida(quais):
    for nome in quais:
        limpa(); [kit._mat(m) for m in MATERIAIS]
        sc = bpy.context.scene
        for lin in range(LINS):
            for col in range(COLS):
                obs = FIGURAS[nome](col, lin)
                dx, dy = (col - (COLS - 1) / 2) * CELULA[0], ((LINS - 1) / 2 - lin) * CELULA[1] - CELULA[1] / 2 + .03
                for o in obs:
                    o.data.transform(Matrix.Translation((dx, 0, dy)))
        sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2
        W, H = COLS * PX, int(LINS * PX * CELULA[1] / CELULA[0])
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
        sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw' if 'Raw' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
        sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'
        cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(COLS * CELULA[0], LINS * CELULA[1])
        co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, -20, 0); co.rotation_euler = (PI / 2, 0, 0); sc.camera = co
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; _pano.clear()
        fundo = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
        L = bpy.data.lights.new('s', 'SUN'); lo = bpy.data.objects.new('s', L); sc.collection.objects.link(lo)
        lo.rotation_mode = 'QUATERNION'; lo.rotation_quaternion = Vector(kit._p((.75, 1.0, .62))).to_track_quat('Z', 'Y'); L.angle = .3
        ims = []
        for passe in ('luz', 'mascara'):
            for m in bpy.data.materials:
                if m.name not in MATERIAIS:
                    continue
                m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); sai = nt.nodes.new('ShaderNodeOutputMaterial')
                if passe == 'luz':
                    b = nt.nodes.new('ShaderNodeBsdfDiffuse'); c = MATERIAIS[m.name][0][0]; b.inputs[0].default_value = (c, c, c, 1)
                else:
                    b = nt.nodes.new('ShaderNodeEmission'); b.inputs[0].default_value = (0, 1.0 if m.name == 't_roupa' else 0, 1.0 if m.name == 't_pele' else 0, 1)
                nt.links.new(b.outputs[0], sai.inputs[0])
            fundo.inputs[0].default_value = (1, 1, 1, 1); fundo.inputs[1].default_value = .26 if passe == 'luz' else 0; L.energy = 2.7 if passe == 'luz' else 0
            sc.cycles.samples = 48 if passe == 'luz' else 16
            arq = os.path.join(os.environ.get('CACHE_TEX', '/tmp'), f'torcida_{nome}_{passe}.png'); sc.render.filepath = arq
            bpy.ops.render.render(write_still=True)
            ims.append(np.asarray(Image.open(arq).convert('RGBA'), 'f4') / 255)
        luz, mas = ims
        a = luz[..., 3]; r = np.sqrt(np.clip(luz[..., 0] * 1.06, 0, 1))                    # o jogo eleva ao quadrado
        out = np.stack([r, mas[..., 1], mas[..., 2], a], 2)
        # espalha a cor para fora da borda: evita contorno preto quando a imagem encolhe
        cor = out[..., :3] * (a[..., None] > .5); peso = (a > .5).astype('f4')
        for _ in range(6):
            viz = sum(np.roll(np.roll(cor, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)); pv = sum(np.roll(np.roll(peso, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1))
            novo = (peso == 0) & (pv > 0); cor[novo] = viz[novo] / pv[novo][:, None]; peso[novo] = 1
        out[..., :3] = cor
        im = Image.fromarray((out * 255).round().astype('u1'), 'RGBA')
        dest = os.path.join(RAIZ, 'tex', f'torcida_{nome}.png'); im.save(dest, optimize=True)
        print(nome, im.size, os.path.getsize(dest) // 1024, 'KB', flush=True)


if __name__ == '__main__':
    torcida(sys.argv[1:] or list(FIGURAS))
