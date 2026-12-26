# Gente realista: corpos de base da Blender Foundation (Human Base Meshes, CC0), postos em pose e vestidos. Usado por gente.py.
#   GENTE=<arquivo .blend dos corpos>   (https://download.blender.org/demo/asset-bundles/human-base-meshes/)
# Coordenadas do Blender: x para a esquerda da pessoa, y para trás, z para cima; de frente para -y. Medidas em metros.
# A roupa nasce em cima do corpo parado (P0) e ganha a pose junto com ele: o corte de cada peça é um campo por ponto (positivo = tem pano).
import math
import os

import bpy
import numpy as np

_corpos = {}


def corpo(sexo):
    """sexo = 'male' ou 'female': pontos X, faces F, peça de cada face, pesos por osso, arestas e juntas."""
    if sexo in _corpos:
        return _corpos[sexo]
    with bpy.data.libraries.load(os.environ['GENTE'], link=False) as (de, para):
        para.objects = [f'GEO-body_{sexo}_realistic']
    me = para.objects[0].data; n = len(me.vertices); X = np.zeros(n * 3); me.vertices.foreach_get('co', X); X = X.reshape(-1, 3); F = [tuple(p.vertices) for p in me.polygons]
    fs = np.zeros(len(F), int); me.attributes['.sculpt_face_set'].data.foreach_get('value', fs); X[:, 2] -= X[:, 2].min(); X[:, 0] -= (X[:, 0].max() + X[:, 0].min()) / 2
    # peça de cada face: 0 tronco, 1 cabeça, 2/3 braço, 4/5 antebraço, 6/7 mão, 8/9 coxa, 10/11 canela, 12/13 pé (par = lado +x)
    c = np.array([X[list(f)].mean(0) for f in F]); pf = np.full(len(F), 1); lado = (c[:, 0] < 0).astype(int)
    for k, ids in ((0, (1, 18, 19)), (2, (20, 21)), (4, (11, 12)), (6, (9, 10)), (8, (23, 24)), (10, (15, 16))):
        m = np.isin(fs, ids); pf[m] = k + (lado[m] if k else 0)
    m = (c[:, 2] < .10) & ~np.isin(fs, (15, 16)); pf[m] = 12 + lado[m]; m = (abs(c[:, 0]) > .3) & (pf == 1); pf[m] = 6 + lado[m]
    E = np.unique(np.sort(np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]), 1), axis=0); W = np.zeros((n, 14)); orelha = np.zeros(n, bool)
    for f, p, q in zip(F, pf, fs):
        W[list(f), p] += 1
        if q in (4, 5):
            orelha[list(f)] = True
    W /= W.sum(1, keepdims=True); dura = W.copy()
    for _ in range(9):
        W = alisa(W, E, .6)
    def meio(a, b):
        q = (dura[:, a] > 0) & (dura[:, b] > 0); return X[q].mean(0)
    J = {}
    for s in (0, 1):
        J['ombro', s], J['cotovelo', s], J['punho', s] = meio(0, 2 + s), meio(2 + s, 4 + s), meio(4 + s, 6 + s); J['quadril', s], J['joelho', s], J['tornozelo', s] = meio(0, 8 + s), meio(8 + s, 10 + s), meio(10 + s, 12 + s)
        J['ombro', s] = J['ombro', s] + [(-.012 if s == 0 else .012), 0, .012]
    J['pescoco'] = meio(0, 1); J['cintura'] = np.array([0, X[dura[:, 0] > 0][:, 1].mean(), J['quadril', 0][2] + .17])
    # comprido do braço (0 no ombro, 1 no cotovelo, 2 no punho): mangas são cortadas por aqui
    braco = np.full(n, -1.0)
    for s in (0, 1):
        o, k, p = J['ombro', s], J['cotovelo', s], J['punho', s]; q = W[:, 2 + s] + W[:, 4 + s] + W[:, 6 + s] > .35; a = ((X - o) @ (k - o)) / ((k - o) @ (k - o)); b = 1 + ((X - k) @ (p - k)) / ((p - k) @ (p - k)); braco[q] = np.where(a[q] < 1, a[q], np.maximum(b[q], 1))
    topo = X[:, 2].max(); cab = X[W[:, 1] > .9]; cab = cab[cab[:, 2] > topo - .20]
    _corpos[sexo] = dict(X=X, F=F, pf=pf, fs=fs, W=W, E=E, J=J, n=n, braco=braco, orelha=orelha, topo=topo, cab=cab.mean(0), testa=X[X[:, 2] > topo - .10][:, 1].min(), alt=topo); return _corpos[sexo]


def molda(C, gordo=0.0, forte=0.0, cabeca=1.0):
    """Outro corpo a partir do mesmo: barriga e quadril mais largos (gordo), membros mais grossos (forte), cabeça maior ou menor."""
    C = dict(C); X = C['X'].copy(); W, J = C['W'], C['J']; N = normais(X, C['F']); zc = J['cintura'][2]; t = W[:, 0]; b = np.exp(-((X[:, 2] - zc + .01) / .13) ** 2) * t; frente = np.clip(-(X[:, 1] - J['cintura'][1]) / .10, 0, 1)
    X[:, 1] -= gordo * .115 * b * frente; X[:, 0] *= 1 + gordo * .20 * b; X += N * ((gordo * .010 + forte * .010) * (W[:, 2:6].sum(1) + W[:, 8:12].sum(1)) + gordo * .012 * t)[:, None]
    if cabeca != 1:
        ce = J['pescoco']; X += (X - ce) * (cabeca - 1) * W[:, 1:2]
    C['X'] = X; return C


def alisa(V, E, k=.5, mascara=None):
    """Uma passada de suavização pela malha (vizinhos ligados por aresta)."""
    s = np.zeros_like(V); q = np.zeros(len(V)); np.add.at(s, E[:, 0], V[E[:, 1]]); np.add.at(s, E[:, 1], V[E[:, 0]]); np.add.at(q, E[:, 0], 1); np.add.at(q, E[:, 1], 1); m = q > 0; R = V.copy(); R[m] = V[m] * (1 - k) + (s[m].T / q[m]).T * k
    if mascara is not None:
        R[~mascara] = V[~mascara]
    return R


def gira(eixo, graus):
    a = math.radians(graus); x, y, z = np.asarray(eixo, float) / np.linalg.norm(eixo); c, s = math.cos(a), math.sin(a); t = 1 - c
    return np.array([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]])


def entre(a, b):
    """Rotação que leva a direção a até a direção b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); e = np.cross(a, b); d = np.linalg.norm(e); return np.eye(3) if d < 1e-6 else gira(e, math.degrees(math.atan2(d, a @ b)))


def normais(X, F):
    if not F:
        return np.zeros_like(X)
    N = np.zeros_like(X); T = np.array([(f[0], f[i], f[i + 1]) for f in F for i in range(1, len(f) - 1)]); q = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
    for k in range(3):
        np.add.at(N, T[:, k], q)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


class Pose:
    """bracos = por lado (direção do braço, direção do antebraço), +x = para fora; tronco e cabeca = graus (vira, inclina para a frente, tomba); pernas = por lado (abre, dobra)."""
    def __init__(s, C, bracos, tronco=(0, 0, 0), cabeca=(0, 0, 0), pernas=((0, 0), (0, 0))):
        J = C['J']; s.C = C; s.R, s.T = [np.eye(3)] * 14, [np.zeros(3)] * 14
        def poe(k, r, pivo, pai):
            p = pai[0] @ pivo + pai[1]; s.R[k], s.T[k] = r, p - r @ pivo; return s.R[k], s.T[k]
        rt = gira((0, 0, 1), tronco[0]) @ gira((1, 0, 0), tronco[1]) @ gira((0, 1, 0), tronco[2]); c = J['cintura']; raiz = (np.eye(3), np.zeros(3)); t = s.R[0], s.T[0] = rt, c - rt @ c
        poe(1, gira((0, 0, 1), cabeca[0]) @ gira((1, 0, 0), cabeca[1]) @ gira((0, 1, 0), cabeca[2]) @ rt, J['pescoco'], t)
        for l in (0, 1):
            o, k, p = J['ombro', l], J['cotovelo', l], J['punho', l]; d1, d2 = (rt @ (np.asarray(v, float) * ((1, 1, 1) if l == 0 else (-1, 1, 1))) for v in bracos[l])
            a = poe(2 + l, entre(rt @ (k - o), d1) @ rt, o, t); b = poe(4 + l, entre(a[0] @ (p - k), d2) @ a[0], k, a); poe(6 + l, b[0], p, b)
            q, j, e = J['quadril', l], J['joelho', l], J['tornozelo', l]; sinal = 1 if l == 0 else -1
            if np.ndim(pernas[l]) == 2:                      # direção da coxa e da canela
                d1, d2 = (np.asarray(v, float) * ((1, 1, 1) if l == 0 else (-1, 1, 1)) for v in pernas[l]); a = poe(8 + l, entre(j - q, d1), q, raiz); b = poe(10 + l, entre(a[0] @ (e - j), d2) @ a[0], j, a)
            else:
                ab, do = pernas[l]; a = poe(8 + l, gira((0, 1, 0), -sinal * ab) @ gira((1, 0, 0), do * .5), q, raiz); b = poe(10 + l, gira((1, 0, 0), -do * .5) @ gira((0, 1, 0), -sinal * ab * .4), j, a)
            poe(12 + l, gira((0, 0, 1), sinal * 4), e, b)

    def junta(s, k):
        """Onde a junta foi parar na pose."""
        i = {'ombro': 0, 'cotovelo': 2, 'punho': 4, 'quadril': None, 'joelho': 8, 'tornozelo': 10}[k[0]]; v = s.C['J'][k]; return v if i is None else s.R[i + (k[1] if i else 0)] @ v + s.T[i + (k[1] if i else 0)]

    def poe(s, V, W=None):
        """Leva pontos do corpo parado para a pose. W = pesos (os do corpo se V tem os mesmos pontos)."""
        C = s.C; W = C['W'] if W is None else W; Y = np.zeros_like(V); c = C['J']['cintura']; m = np.clip((V[:, 2] - (c[2] - .10)) / .20, 0, 1)[:, None]
        for i in range(14):
            q = V @ s.R[i].T + s.T[i]; Y += W[:, i:i + 1] * (q * m + V * (1 - m) if i == 0 else q)
        return Y


def ruido(P, f, s=0):
    """Ruído suave somando ondas; bom para dobras de pano e mechas."""
    r = np.random.RandomState(s); v = np.zeros(len(P))
    for _ in range(6):
        d = r.normal(size=3) * f; v += np.sin(P @ d + r.rand() * 6.28)
    return v / 6


def recorta(V, F, g, *extra):
    """Corta a malha onde o campo g muda de sinal: fica só g > 0, com a borda lisa. extra = outros dados por ponto, cortados igual."""
    novos, fs, V2, ex = {}, [], list(V), [list(e) for e in extra]
    def ponto(a, b):
        k = (min(a, b), max(a, b))
        if k not in novos:
            i, j = k; t = g[i] / (g[i] - g[j]); novos[k] = len(V2); V2.append(V[i] + (V[j] - V[i]) * t)
            for e, o in zip(ex, extra):
                e.append(o[i] + (o[j] - o[i]) * t)
        return novos[k]
    for f in F:
        d = [g[i] > 0 for i in f]
        if all(d):
            fs.append(tuple(f)); continue
        if not any(d):
            continue
        p = []
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]
            if g[a] > 0:
                p.append(a)
            if (g[a] > 0) != (g[b] > 0):
                p.append(ponto(a, b))
        if len(p) > 2:
            fs.append(tuple(p))
    V2 = np.array(V2); usa = np.unique([i for f in fs for i in f]) if fs else np.zeros(0, int); novo = -np.ones(len(V2), int); novo[usa] = np.arange(len(usa))
    return (V2[usa], [tuple(int(novo[i]) for i in f) for f in fs], *[np.array(e)[usa] for e in ex])


def arestas(F):
    return np.unique(np.sort(np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]), 1), axis=0)


def malha(nome, V, F, mat, liso=True):
    me = bpy.data.meshes.new(nome); me.from_pydata([tuple(p) for p in V], [], F)
    for m in ([mat] if isinstance(mat, str) else mat):
        me.materials.append(bpy.data.materials[m])
    if liso:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); return o


def pano(C, g, folga=.010, alisar=10, dobra=.006, f=16, semente=0, solto=0.0, perna=None):
    """Tecido em cima do corpo parado: corta pelo campo g, afasta, alisa sem entrar na pele, solta da cintura (solto 0..1) e faz dobras. Devolve pontos, faces e pesos."""
    N0 = normais(C['X'], C['F']); V, F, W, N, P = recorta(C['X'], C['F'], g, C['W'], N0, C['X']); E = arestas(F); V = V + N * folga
    if solto:
        # do peito para baixo o pano cai reto: o raio em cada direção não encolhe, só cresce
        pe = C['J']['ombro', 0][2] - .14; ce = V[abs(V[:, 2] - pe) < .05].mean(0); m = (V[:, 2] < pe) & (W[:, 2:8].sum(1) < .5); a = np.arctan2(V[:, 1] - ce[1], V[:, 0] - ce[0]); r = np.hypot(V[:, 0] - ce[0], V[:, 1] - ce[1]); an = V[(abs(V[:, 2] - pe) < .035) & (W[:, 2:8].sum(1) < .5)]; aa = np.arctan2(an[:, 1] - ce[1], an[:, 0] - ce[0]); ra = np.hypot(an[:, 0] - ce[0], an[:, 1] - ce[1]); o = np.argsort(aa); R = np.interp(a, aa[o], ra[o], period=2 * math.pi) * .96; q = np.where(m, np.maximum(r, r + (R - r) * solto), r) / np.maximum(r, 1e-6); V[:, 0] = ce[0] + (V[:, 0] - ce[0]) * q; V[:, 1] = ce[1] + (V[:, 1] - ce[1]) * q
    if perna:                                                # (raio na barra, raio na coxa): a calça cai reta em volta da perna
        for l in (0, 1):
            q, t = C['J']['quadril', l], C['J']['tornozelo', l]; m = np.clip((W[:, 8 + l] + W[:, 10 + l] + W[:, 12 + l] - .5) * 3, 0, 1) * np.clip((q[2] - .05 - V[:, 2]) / .10, 0, 1); k = np.clip((V[:, 2] - t[2]) / (q[2] - .08 - t[2]), 0, 1); e = q + (t - q) * ((q[2] - V[:, 2]) / (q[2] - t[2]))[:, None]; d = V[:, :2] - e[:, :2]; r = np.hypot(d[:, 0], d[:, 1]); a = np.maximum(r, perna[0] + (perna[1] - perna[0]) * k); V[:, :2] += d * ((a / np.maximum(r, 1e-6) - 1) * m)[:, None]
    for i in range(alisar):
        V = alisa(V, E, .5); d = ((V - P) * N).sum(1); V = V + N * np.maximum(0, folga * .7 - d)[:, None]
    n = normais(V, F); V = V + n * (np.maximum(0, dobra * (1 + ruido(P, f, semente))) + dobra * .6 * np.maximum(0, ruido(P * [1, 1, .35], f * 2.1, semente + 7)))[:, None]; return V, F, W


def veste(p, peca, mat, espessura=.004):
    """Põe a peça na pose e cria o objeto, com a barra virada para dentro (dá espessura ao pano)."""
    V, F, W = peca; Y = p.poe(V, W); o = malha('pano', Y, F, mat)
    if espessura:
        m = o.modifiers.new('e', 'SOLIDIFY'); m.thickness = espessura; m.offset = -1; m.use_rim = True
    return o


def pele(p, tampado=None, mat='pele'):
    """Corpo na pose, sem as partes cobertas pela roupa (campo tampado > 0 = escondido)."""
    C = p.C
    if tampado is None:
        return malha('pele', p.poe(C['X']), C['F'], mat)
    V, F, W = recorta(C['X'], C['F'], -tampado, C['W']); return malha('pele', p.poe(V, W), F, mat)


# ------------------------------------------------------------------ campos de corte
def c_camisa(C, barra=-.03, manga=.62, gola=.5):
    J = C['J']; W = C['W']; z = C['X'][:, 2] - (J['quadril', 0][2] + barra); m = np.where(C['braco'] > 0, manga - C['braco'], 1) * .28; pernas = W[:, 8:14].sum(1); maos = W[:, 6] + W[:, 7]
    return np.minimum.reduce([z, m, (gola - W[:, 1]) * .10, np.where(maos > .3, -1, 1)])


def c_calca(C, cos=-.03, barra=.075):
    X, W, J = C['X'], C['W'], C['J']; return np.minimum.reduce([J['cintura'][2] + cos - X[:, 2], X[:, 2] - barra, (.4 - W[:, 2:8].sum(1)) * .2])


def c_sapato(C, cano=.10):
    X, W = C['X'], C['W']; return np.minimum(cano - X[:, 2], (.4 - W[:, 2:8].sum(1)) * .2)


def c_cabelo(C, testa=.055, lado=.115, nuca=.17, orelha=.030):
    """Linha do cabelo: testa, costeleta e nuca = quanto desce do alto da cabeça em cada lugar."""
    X = C['X']; q = np.clip((X[:, 1] - C['testa'] - .012) / .175, 0, 1); d = np.interp(q, [0, .12, .38, .50, .72, 1], [testa, testa * 1.05, lado, lado * 1.02, nuca * .92, nuca]); g = X[:, 2] - (C['topo'] - d); g[C['W'][:, 1] < .5] = -1
    for s in (1, -1):
        m = C['orelha'] & (X[:, 0] * s > 0); c = X[m].mean(0); r = np.hypot((X[:, 1] - c[1]) * 1.15, X[:, 2] - c[2]); perto = X[:, 0] * s > .035; g = np.where(perto, np.minimum(g, r - orelha), g)
    return g


def cabelo(p, tipo, mat='cabelo', semente=0):
    """tipo: 'curto', 'raspado', 'medio', 'comprido', 'rabo', 'coque', 'careca'."""
    C = p.C; X = C['X']
    campo = {'careca': lambda: np.minimum.reduce([c_cabelo(C, .10, .12, .17), .055 - (X[:, 2] - (C['topo'] - .105)), X[:, 1] - C['testa'] - .070]), 'raspado': lambda: c_cabelo(C, .058, .10, .15), 'medio': lambda: c_cabelo(C, .060, .13, .185, .018)}.get(tipo, lambda: c_cabelo(C))()
    N0 = normais(X, C['F']); V, F, W, N = recorta(X, C['F'], campo, C['W'], N0); E = arestas(F); g = {'raspado': .004, 'careca': .007, 'medio': .030}.get(tipo, .021); al = np.clip((V[:, 2] - (C['topo'] - .13)) / .10, 0, 1); V = V + N * (.004 + g * (.45 + .55 * al) * (1 + .30 * ruido(V, 55, semente)) + g * .22 * ruido(V * [1, 1, .45], 170, semente + 3))[:, None]
    for _ in range(2):
        V = alisa(V, E, .4)
    o = [malha('cabelo', p.poe(V, W), F, mat)]; ce = C['cab']; so = np.zeros(14); so[1] = 1
    def mecha(pts, raios, n=16):
        P = np.array(pts, float); V, G = [], []
        for i, (q, (rx, ry)) in enumerate(zip(P, raios)):
            for k in range(n):
                a = 2 * math.pi * k / n; e = 1 + .10 * math.sin(k * 3.7 + semente) + .06 * math.sin(k * 7.1 + i); V.append(q + [math.cos(a) * rx * e, math.sin(a) * ry * e, 0])
        for i in range(len(P) - 1):
            G += [(i * n + (k + 1) % n, i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n) for k in range(n)]
        G += [tuple(range(n)), tuple(range((len(P) - 1) * n, len(P) * n))[::-1]]; V = np.array(V); return malha('mecha', p.poe(V, np.tile(so, (len(V), 1))), G, mat)
    if tipo == 'comprido':
        o.append(mecha([ce + q for q in ([0, .062, .080], [0, .078, .02], [0, .094, -.07], [0, .104, -.16], [0, .106, -.24], [0, .100, -.29])], [(.064, .046), (.086, .050), (.096, .038), (.100, .032), (.080, .026), (.040, .014)]))
        for l in (1, -1):                                                                  # mecha que cai de cada lado do rosto
            o.append(mecha([ce + q for q in ([l * .066, .030, .05], [l * .080, .030, -.02], [l * .082, .040, -.09], [l * .092, .030, -.17], [l * .090, .020, -.23])], [(.014, .034), (.020, .036), (.022, .032), (.020, .026), (.006, .01)], 10))
    elif tipo == 'rabo':
        o.append(mecha([ce + q for q in ([0, .090, .050], [0, .128, .032], [0, .142, -.05], [0, .130, -.13], [0, .120, -.18])], [(.016, .016), (.032, .028), (.034, .028), (.025, .02), (.007, .007)], 10))
    elif tipo == 'coque':
        o.append(mecha([ce + q for q in ([0, .080, .095], [0, .096, .086], [0, .106, .06], [0, .104, .03], [0, .094, .02])], [(.012, .01), (.036, .028), (.042, .034), (.035, .026), (.01, .01)], 10))
    return o


def rosto(p, boca=False, barba=None, olho='t_escuro', pelo='cabelo'):
    """Olhos, sobrancelhas, boca aberta e barba (None, 'rala', 'cheia')."""
    C = p.C; X = C['X']; fs = C['fs']; so = np.zeros(14); so[1] = 1; o = []
    def bola(c, r, m, n=10):
        V = [(c[0] + r[0] * math.sin(math.pi * i / n) * math.cos(2 * math.pi * k / n), c[1] + r[1] * math.sin(math.pi * i / n) * math.sin(2 * math.pi * k / n), c[2] + r[2] * math.cos(math.pi * i / n)) for i in range(n + 1) for k in range(n)]
        G = [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for i in range(n) for k in range(n)]; V = np.array(V); o.append(malha('r', p.poe(V, np.tile(so, (len(V), 1))), G, m))
    for q in (2, 3):
        v = X[np.unique([i for f, k in zip(C['F'], fs) if k == q for i in f])]; c = (v.max(0) + v.min(0)) / 2; bola((c[0], v[:, 1].min() + .012, c[2]), (.012, .010, .0075), olho); bola((c[0] * 1.03, v[:, 1].min() - .001, c[2] + .021), (.021, .008, .0035), pelo)
    b = X[np.unique([i for f, k in zip(C['F'], fs) if k == 8 for i in f])]
    if boca:
        bola((0, b[:, 1].min() + .012, (b[:, 2].max() + b[:, 2].min()) / 2 - .004), (.021, .016, .013), olho)
    if barba:
        zb = (b[:, 2].max() + b[:, 2].min()) / 2; q = np.interp(X[:, 1], [C['testa'], C['testa'] + .10, C['testa'] + .13], [zb + .012, zb + .055, zb + .075]); r = np.hypot(X[:, 0] / 1.25, X[:, 2] - zb); g = np.minimum.reduce([q - X[:, 2], X[:, 2] - (zb - .085), (C['W'][:, 1] - .55) * .1, np.where(X[:, 1] < C['testa'] + .06, r - .018, 1), .125 - (X[:, 1] - C['testa'])])
        V, F, W, N = recorta(X, C['F'], g, C['W'], normais(X, C['F'])); V = V + N * ((.012 if barba == 'cheia' else .003) * (1 + .4 * ruido(V, 120, 4)))[:, None]; o.append(malha('barba', p.poe(V, W), F, pelo))
    return o


def saia(p, z0, z1, r0, r1, mat, dobras=14, fundo=.10, semente=0, n=84, k=12, espessura=.004):
    """Saia, túnica ou toga da cintura (z0) para baixo (z1): elipses r0 -> r1 (rx, ry) com pregas que crescem até a barra."""
    c = p.C['J']['cintura']; r = np.random.RandomState(semente); fa = r.rand(4) * 6.28; V, G = [], []
    for i in range(k + 1):
        t = i / k
        for j in range(n):
            a = 2 * math.pi * j / n; w = math.sin(a * dobras + fa[0] + math.sin(a * 3 + fa[1]) * 1.3) * .6 + math.sin(a * dobras * .47 + fa[2]) * .4; q = 1 + fundo * w * t ** .7; V.append((c[0] + math.cos(a) * (r0[0] + (r1[0] - r0[0]) * t ** .8) * q, c[1] + math.sin(a) * (r0[1] + (r1[1] - r0[1]) * t ** .8) * q, z0 + (z1 - z0) * t))
    for i in range(k):
        G += [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for j in range(n)]
    o = malha('saia', np.array(V), G, mat); m = o.modifiers.new('e', 'SOLIDIFY'); m.thickness = espessura; m.offset = -1; return o
