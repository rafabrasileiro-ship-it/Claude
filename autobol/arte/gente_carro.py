# Quem anda dentro dos carros: corpo de verdade (corpos.py) sentado, com as mãos no aro do volante, vestido de terno, de casaco e lenço ou de macacão.
#   GENTE=<arquivo .blend dos corpos, ver corpos.py>
# Saída nas coordenadas dos carros (x esquerda, y cima, z frente); origem = altura do assento, fundo do quadril, meio da pessoa.
import math

import numpy as np

from kit import _mat, bpy, PI
from corpos import Pose, alisa, arestas, c_cabelo, c_calca, c_camisa, c_sapato, corpo, gira as rot, malha as mal, molda, normais, pano, recorta, ruido


def jogo(v): return np.array([v[0], -v[2], v[1]], float)          # jogo -> Blender


def fino(ob, alvo):
    """Mesma forma com no máximo alvo triângulos."""
    t = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if t > alvo:
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = alvo / t; me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); ob.modifiers.clear(); ob.data = me; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return ob


class Sentado:
    """volante = (x, y, z, raio, inclinação) a partir da origem; sem volante as mãos descansam nas coxas. deita = quantos graus o encosto deita."""
    def __init__(s, C, alt, volante=None, deita=11, olha=0, pega=24):
        k = alt / C['alt']; C = dict(C); C['X'] = C['X'] * k; C['J'] = {a: b * k for a, b in C['J'].items()}; C.update(topo=C['topo'] * k, cab=C['cab'] * k, testa=C['testa'] * k, alt=alt); s.k = k; J = C['J']; s.C = C
        s.o = (J['quadril', 0] + J['quadril', 1]) / 2 + np.array([0, .125, -.092]) * k; c = J['cintura']; tr = (0, -deita, 0); rt = rot((1, 0, 0), tr[1]); br, mao = [], []
        for l in (0, 1):
            q = 1 if l == 0 else -1; o, j, p = J['ombro', l], J['cotovelo', l], J['punho', l]; S = rt @ (o - c) + c; a, b = np.linalg.norm(j - o), np.linalg.norm(p - j)
            if volante:
                x, y, z, r, inc = volante; t = math.radians(pega); G = jogo((x + q * r * math.cos(t), y + r * math.sin(t) * math.cos(inc), z + r * math.sin(t) * math.sin(inc))) + s.o; dica = np.array([q * .62, .10, -.80])
            else:
                G = s.o + np.array([q * .115 * k, -.36 * k, .175 * k]); dica = np.array([q * .75, .30, -.55])
            d = (G - S) / np.linalg.norm(G - S)
            for _ in range(5):                                    # o punho fica a uma palma de distância do aro
                T = G - d * .088 * k; v = T - S; L = min(np.linalg.norm(v), .985 * (a + b)); u = v / np.linalg.norm(v); T = S + u * L; h = dica - u * (dica @ u); h /= np.linalg.norm(h); ca = (a * a + L * L - b * b) / (2 * a * L); K = S + u * a * ca + h * a * math.sqrt(max(0, 1 - ca * ca)); d = (T - K) / np.linalg.norm(T - K)
            m = np.array([q, 1, 1.0]); br.append(((rt.T @ (K - S)) * m, (rt.T @ (T - K)) * m))
        s.p = Pose(C, br, tr, (olha, deita * .9 - 2, 0), (((.17, -1, .10), (.0, -.86, -.52)),) * 2); s.obs = []; C['X'] = s.fecha(C) if volante else C['X']

    def fecha(s, C):
        """Dedos fechados em volta do aro: a mão do corpo parado é enrolada a partir dos nós dos dedos."""
        X = C['X'].copy(); k = s.k
        for l in (0, 1):
            q = 1 if l == 0 else -1; w = C['W'][:, 6 + l] > .5; P = C['J']['punho', l]; M = X[w]; e = M.mean(0) - P; e /= np.linalg.norm(e); n = np.array([-q, 0, 0.]) - e * (-q * e[0]); n /= np.linalg.norm(n); t = (X - P) @ e; h = (X - P) @ n; t0, ro = .080 * k, .030 * k; m = w & (t > t0); f = np.minimum((t[m] - t0) / ro, 3.3)
            X[m] += np.outer(t0 + (ro - h[m]) * np.sin(f) - t[m], e) + np.outer(ro - (ro - h[m]) * np.cos(f) - h[m], n)
        return X

    def poe(s, V, F, W, m, alvo=1e9):
        _mat(m); o = mal('g', s.p.poe(V, W) - s.o, F, m); s.obs.append(fino(o, alvo)); return o

    def rijo(s, V, F, m, osso=1, alvo=1e9):
        w = np.zeros((len(V), 14)); w[:, osso] = 1; return s.poe(np.array(V, float), F, w, m, alvo)

    def pano(s, g, m, alvo, folga=.010, alisar=8, dobra=.006, f=14, semente=0, solto=0.0, perna=None):
        V, F, W = pano(s.C, g, folga, alisar, dobra, f, semente, solto, perna); return s.poe(V, F, W, m, alvo)


def bola(c, r, n=10):
    V = [(c[0] + r[0] * math.sin(PI * i / n) * math.cos(2 * PI * j / n), c[1] + r[1] * math.sin(PI * i / n) * math.sin(2 * PI * j / n), c[2] + r[2] * math.cos(PI * i / n)) for i in range(n + 1) for j in range(n)]
    return np.array(V), [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(n) for j in range(n)]


def torno(aneis, n, fecha=True):
    """Anéis (centro, rx, ry) ligados em sequência."""
    V = [(c[0] + rx * math.cos(2 * PI * i / n), c[1] + ry * math.sin(2 * PI * i / n), c[2]) for c, rx, ry in aneis for i in range(n)]; F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(aneis) - 1) for i in range(n)]
    return np.array(V), F + ([tuple(range((len(aneis) - 1) * n, len(aneis) * n))] if fecha else [])


def cabeca(s, D, cabelo=True, oculos=False, m='pele'):
    C = s.C; X, W, F, fs, k = C['X'], C['W'], C['F'], C['fs'], s.k
    V, f, w = recorta(X, F, (W[:, 1] - .10) * .2, W); s.poe(V, f, w, m, 1300 if D else 230)
    if D:
        for q in (2, 3):
            v = X[np.unique([i for h, a in zip(F, fs) if a == q for i in h])]; c = (v.max(0) + v.min(0)) / 2; y = v[:, 1].min(); sg = 1 if c[0] > 0 else -1
            if not oculos:
                for r, d, mt in ((.0135, .0165, 'olho'), (.0068, .0052, 'iris')):
                    s.rijo(*bola((c[0], y + d * k, c[2]), (r * k, (r if mt == 'olho' else .0045) * k, r * k), 7), mt)
            V, n = [], 8
            for i in range(n):
                t = i / (n - 1); x = c[0] + sg * (-.020 + .046 * t) * k; al = c[2] + (.0235 + .006 * math.sin(t * 2.4) - .008 * t) * k; V += [(x, y + (-.0045 + .016 * t ** 2) * k, al - .0035 * (1 - t * .6) * k), (x, y + (-.0085 + .016 * t ** 2) * k, al), (x, y + (-.003 + .016 * t ** 2) * k, al + .0045 * (1 - t * .6) * k)]
            s.rijo(V, [(i * 3 + a, i * 3 + (a + 1) % 3, i * 3 + 3 + (a + 1) % 3, i * 3 + 3 + a)[::sg] for i in range(n - 1) for a in range(3)], 'pelo')
        l = [h for h, a in zip(F, fs) if a == 8]; u = np.zeros(len(X), bool); u[np.unique([i for h in l for i in h])] = True; v, f, w = recorta(X + normais(X, F) * .0008, l, np.where(u, 1.0, -1.0), W); s.rijo(v, f, 'labio', alvo=60)
    if oculos:                                                    # óculos escuros de gatinho
        for q in (2, 3):
            v = X[np.unique([i for h, a in zip(F, fs) if a == q for i in h])]; c = (v.max(0) + v.min(0)) / 2; sg = 1 if c[0] > 0 else -1; V, f = bola((c[0] + sg * .001 * k, v[:, 1].min() - .005 * k, c[2] - .001 * k), (.030 * k, .008 * k, .021 * k), 12 if D else 7); d = np.maximum(0, (V[:, 0] - c[0]) * sg); V[:, 2] += np.where(V[:, 2] > c[2], d * .30, d * .05); V[:, 1] += d * .55; s.rijo(V, f, 'preto')
        if D:
            z = c[2] + .006 * k; y = v[:, 1].min() - .007 * k; a = [(x * k, y + yy * k, z + zz * k) for x in (-.012, 0, .012) for yy, zz in ((0, -.003), (0, .003))]; s.rijo(a, [(0, 2, 3, 1), (2, 4, 5, 3)], 'preto')
    if cabelo:
        v, f, w, n = recorta(X, F, c_cabelo(C, .060 * k, .118 * k, .172 * k), W, normais(X, F)); E = arestas(f); v = alisa(v + n * (.006 + .004 * ruido(v * [1, .5, 1], 230, 5))[:, None], E, .3); s.rijo(v, f, 'pelo', alvo=260 if D else 70)


def maos(s, D, m='pele'):
    C = s.C; g = np.where(C['W'][:, 2:8].sum(1) > .4, (C['braco'] - 1.84) * .25, -1); V, F, w = recorta(C['X'], C['F'], g, C['W'])
    if m != 'pele':
        V = V + normais(V, F) * .005
    s.poe(V, F, w, m, 520 if D else 110)


def chapeu(s, D, m, copa=.110, aba=.060):
    """Chapéu de feltro: aba virada, copa com o vinco no meio e os dois beliscões na frente."""
    C = s.C; k = s.k; cb = C['X'][C['W'][:, 1] > .9]; cb = cb[cb[:, 2] > C['topo'] - .10 * k]; c = np.array([0, (cb[:, 1].max() + cb[:, 1].min()) / 2, C['topo'] - .066 * k]); rx, ry = (cb[:, 0].max() - cb[:, 0].min()) / 2 + .006 * k, (cb[:, 1].max() - cb[:, 1].min()) / 2 + .006 * k; n = 32 if D else 12; copa *= k; aba *= k
    def anel(e, h, r=1.0): return c + [0, 0, h], (rx + e) * r, (ry + e) * r
    V, F = torno([anel(-.004, 0), anel(aba * .5, -.008 * k), anel(aba, -.002 * k), anel(aba * 1.02, .003 * k), anel(aba * .5, -.002 * k), anel(.003, .010 * k)], n, False); a = np.arctan2(V[:, 1] - c[1], V[:, 0]); r = np.maximum(0, np.hypot(V[:, 0] / rx, (V[:, 1] - c[1]) / ry) - 1); V[:, 2] += r * (.050 * np.cos(a) ** 2 - .030 * np.maximum(0, -np.sin(a)) ** 3 + .020 * np.maximum(0, np.sin(a))) * k; s.rijo(V, F, m)
    A = [(.004, .008, 1), (.002, copa * .45, .985), (-.002, copa * .80, .94), (-.006, copa * .97, .84), (-.012, copa * 1.0, .62), (-.014, copa * .93, .34), (-.016, copa * .90, .08)] if D else [(.004, .008, 1), (-.002, copa * .75, .95), (-.006, copa, .75)]
    V, F = torno([anel(*q) for q in A], n); h = np.clip((V[:, 2] - c[2]) / copa, 0, 1); fr = np.clip(-(V[:, 1] - c[1]) / ry, 0, 1); V[:, 0] *= 1 - .30 * h ** 2 * fr; V[:, 2] -= .016 * k * h * np.exp(-(V[:, 0] / (.022 * k)) ** 2) - .012 * k * h * fr; s.rijo(V, F, m); s.rijo(*torno([anel(.0055, .008), anel(.0050, .034 * k)], n, False), 'fita')


def V_gola(C, botao, larg):
    """Quanto falta para a borda do decote em V (negativo = dentro do V, só na frente)."""
    X, J = C['X'], C['J']; k = C['alt'] / 1.75; z1 = J['pescoco'][2] - .02 * k; t = (X[:, 2] - botao) / (z1 - botao); return np.where((X[:, 1] < J['pescoco'][1] + .02 * k) & (C['W'][:, 2:8].sum(1) < .5), abs(X[:, 0]) - np.where(t > 0, larg * k * np.minimum(t, 1.15) ** .85, -1), 1)


def frente(C, z):
    """Onde está a frente do peito (y do Blender) em cada altura."""
    X = C['X']; q = (abs(X[:, 0]) < .025) & (C['W'][:, 2:14].sum(1) < .4) & (X[:, 1] < C['J']['cintura'][1]); return np.interp(z, *(lambda o: (X[q][o, 2], X[q][o, 1]))(np.argsort(X[q][:, 2])))


def terno(s, D, m, gravata='fita'):
    C = s.C; J, W, k = C['J'], C['W'], s.k; bt = J['cintura'][2] + .075 * k; v = V_gola(C, bt, .062); g = np.minimum(c_camisa(C, -.05 * k, 1.86, .60), v); fo = .017 * k
    s.pano(g, m, 1300 if D else 230, fo, 10, .010 * k, 12, 3, .8)
    q = 6 if D else 2; z = np.linspace(bt - .01 * k, J['pescoco'][2] - .040 * k, q + 1); y = frente(C, z); V = []
    for i, (a, b) in enumerate(zip(z, y)):
        l = (.030 - .014 * i / q) * k; V += [(-l, b - .013 * k, a), (0, b - .019 * k, a), (l, b - .013 * k, a)]
    w = np.zeros((len(V), 14)); w[:, 0] = 1; s.poe(np.array(V), [(i * 3 + j, i * 3 + j + 1, i * 3 + 4 + j, i * 3 + 3 + j) for i in range(q) for j in range(2)], w, gravata)
    if D:
        s.rijo(*bola((0, y[-1] - .012 * k, z[-1] - .004 * k), (.017 * k, .012 * k, .014 * k), 8), gravata, 0)
        s.pano(np.minimum(g, .034 * k - v), m, 260, fo + .010 * k, 4, 0, 1, 0)                                                      # lapela
        s.pano(np.minimum(c_camisa(C, .30 * k, .2, .93), (W[:, 1] - .30) * .1), 'camisa', 160, .010 * k, 5, 0, 1, 0); s.pano(np.where(W[:, 2:8].sum(1) > .4, .10 - abs(C['braco'] - 1.88), -1) * .28, 'camisa', 130, .011 * k, 4, 0, 1, 0)      # colarinho e punhos
    s.pano(np.minimum(c_camisa(C, .12 * k, .1, .80), .02 * k - v), 'camisa', 260 if D else 26, .006 * k, 4, 0, 1, 0)


def pernas(s, D, m):
    if D:
        C, k = s.C, s.k; s.pano(c_calca(C, .02 * k, .10 * k), m, 520, .011 * k, 8, .008 * k, 11, 8, 0, (.105 * k, .092 * k)); s.pano(c_sapato(C, .10 * k), 'preto', 130, .010 * k, 8, 0, 1, 0)


def onde_cabeca(alt, deita):
    """Centro da cabeça do piloto, nas coordenadas do carro, a partir da origem."""
    s = Sentado(molda(corpo('male'), .12, .1, 1.02), alt, None, deita); w = np.zeros((1, 14)); w[0, 1] = 1; q = s.p.poe(s.C['cab'][None], w)[0] - s.o; return q[0], q[2], -q[1]


def pessoa(tipo, D, alt, volante=None, olha=0, deita=11):
    """tipo: 'escuro' ou 'claro' (terno e chapéu), 'diva' (casaco, lenço de seda e óculos), 'piloto' (macacão, luvas; o capacete vem do carro). Devolve objetos novos."""
    mulher = tipo == 'diva'; s = Sentado(molda(corpo('female' if mulher else 'male'), *((0, 0, 1) if mulher else (.35 if tipo == 'claro' else .12, .1, 1.02))), alt, volante, deita, olha); C, k = s.C, s.k
    if mulher:
        cabeca(s, D, False, True); g = np.minimum(c_camisa(C, -.04 * k, 1.80, .42), V_gola(C, C['J']['cintura'][2] + .25 * k, .040)); s.pano(g, 'casaco', 1500 if D else 220, .012 * k, 10, .007 * k, 13, 3, .5)
        X, W = C['X'], C['W']; bo = X[np.unique([i for h, a in zip(C['F'], C['fs']) if a == 8 for i in h])]; zc = bo[:, 2].mean() + .040 * k; r = np.sqrt((X[:, 0] / .066) ** 2 + ((X[:, 2] - zc) / np.where(X[:, 2] > zc, .078, .086)) ** 2) / k; q = np.minimum(np.where(X[:, 1] < C['testa'] + .080 * k, (r - 1) * .06, 1), (W[:, 1] - .26) * .2); V, F, w, N = recorta(X, C['F'], q, W, normais(X, C['F'])); E = arestas(F)
        al = np.clip((V[:, 2] - (C['topo'] - .15 * k)) / (.10 * k), 0, 1) * np.clip((V[:, 1] - C['testa'] - .02 * k) / (.08 * k), 0, 1); V = V + N * ((.010 + .022 * al) * k)[:, None]
        for _ in range(8):
            V = alisa(V, E, .5)
        s.poe(V + normais(V, F) * (.0045 * ruido(V * [1, 1, 1.6], 52, 4))[:, None], F, w * 0 + np.eye(14)[1] * np.clip(w[:, 1:2] * 1.3, 0, 1) + np.eye(14)[0] * (1 - np.clip(w[:, 1:2] * 1.3, 0, 1)), 'seda', 900 if D else 170)
        nv = V_gola(C, C['J']['cintura'][2] + .25 * k, .040); s.pano(np.minimum(c_camisa(C, .16 * k, .1, .5), .02 * k - nv), 'pele', 120 if D else 20, .003, 2, 0, 1, 0)
        pernas(s, D, 'casaco'); maos(s, D, 'luva_c')
    elif tipo == 'piloto':
        s.pano(c_camisa(C, -.05 * k, 1.90, .48), 'macacao', 1200 if D else 150, .012 * k, 9, .009 * k, 12, 3, .4); pernas(s, D, 'macacao'); maos(s, D, 'luva'); V, F, w = recorta(C['X'], C['F'], np.minimum((C['W'][:, 1] - .15) * .2, C['J']['pescoco'][2] + .10 * k - C['X'][:, 2]), C['W']); s.poe(V, F, w, 'preto', 120 if D else 30)      # gola preta até o capacete
        if D:
            s.pano(np.where(C['W'][:, 2:8].sum(1) > .4, .10 - abs(C['braco'] - .45), -1) * .28, 'macacao_time', 260, .019 * k, 6, .004, 10, 2)
    else:
        a = '' if tipo == 'escuro' else '_claro'; cabeca(s, D); terno(s, D, 'terno' + a, 'fita' if tipo == 'escuro' else 'preto'); pernas(s, D, 'terno' + a); maos(s, D); chapeu(s, D, 'chapeu' + a)
    return s
