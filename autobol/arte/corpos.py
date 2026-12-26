# Gente realista: corpos de base da Blender Foundation (Human Base Meshes, CC0), postos em pose e vestidos. Usado por gente.py e mafia.py.
#   GENTE=<arquivo .blend dos corpos>   (https://download.blender.org/demo/asset-bundles/human-base-meshes/)
# Coordenadas do Blender: x para a esquerda da pessoa, y para trás, z para cima; de frente para -y. Medidas em metros.
import math
import os

import bpy
import numpy as np

PECA = dict(tronco=(1,), cintura=(19,), quadril=(18,), bracos=(20, 21), antes=(11, 12), maos=(9, 10), coxas=(23, 24), canelas=(15, 16))
_corpos = {}


def corpo(sexo):
    """sexo = 'male' ou 'female': pontos, faces, peça de cada ponto, vizinhos e juntas."""
    if sexo in _corpos:
        return _corpos[sexo]
    with bpy.data.libraries.load(os.environ['GENTE'], link=False) as (de, para):
        para.objects = [f'GEO-body_{sexo}_realistic']
    me = para.objects[0].data; n = len(me.vertices); X = np.zeros(n * 3); me.vertices.foreach_get('co', X); X = X.reshape(-1, 3); F = [tuple(p.vertices) for p in me.polygons]
    fs = np.zeros(len(F), int); me.attributes['.sculpt_face_set'].data.foreach_get('value', fs); X[:, 2] -= X[:, 2].min()
    # peça de cada ponto: 0 tronco, 1 cabeça, 2/3 braço, 4/5 antebraço, 6/7 mão, 8/9 coxa, 10/11 canela, 12/13 pé (par = lado +x)
    c = np.array([X[list(f)].mean(0) for f in F]); pf = np.full(len(F), 1); lado = (c[:, 0] < 0).astype(int)
    for k, ids in ((0, (1, 18, 19)), (2, (20, 21)), (4, (11, 12)), (6, (9, 10)), (8, (23, 24)), (10, (15, 16))):
        m = np.isin(fs, ids); pf[m] = k + (lado[m] if k else 0)
    m = c[:, 2] < .10; pf[m & ~np.isin(fs, (15, 16))] = 12 + lado[m & ~np.isin(fs, (15, 16))]
    m = (abs(c[:, 0]) > .3) & (pf == 1); pf[m] = 6 + lado[m]
    E = np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]); E = np.unique(np.sort(E, 1), axis=0); W = np.zeros((n, 14))
    for f, p in zip(F, pf):
        W[list(f), p] += 1
    W /= W.sum(1, keepdims=True); dura = W.copy()
    for _ in range(9):
        W = alisa(W, E, .6)
    def meio(a, b):                                          # junta: centro da emenda entre duas peças
        q = (dura[:, a] > 0) & (dura[:, b] > 0); return X[q].mean(0)
    J = {}
    for s in (0, 1):
        J['ombro', s], J['cotovelo', s], J['punho', s] = meio(0, 2 + s), meio(2 + s, 4 + s), meio(4 + s, 6 + s); J['quadril', s], J['joelho', s], J['tornozelo', s] = meio(0, 8 + s), meio(8 + s, 10 + s), meio(10 + s, 12 + s)
        J['ombro', s] = J['ombro', s] + [(-.012 if s == 0 else .012), 0, .012]
    J['pescoco'] = meio(0, 1); J['cintura'] = np.array([0, X[dura[:, 0] > 0][:, 1].mean(), J['quadril', 0][2] + .17]); _corpos[sexo] = dict(X=X, F=F, pf=pf, fs=fs, W=W, E=E, J=J, n=n); return _corpos[sexo]


def alisa(V, E, k=.5, mascara=None):
    """Uma passada de suavização pela malha (vizinhos ligados por aresta)."""
    s = np.zeros_like(V); q = np.zeros(len(V)); np.add.at(s, E[:, 0], V[E[:, 1]]); np.add.at(s, E[:, 1], V[E[:, 0]]); np.add.at(q, E[:, 0], 1); np.add.at(q, E[:, 1], 1); m = q > 0; R = V.copy(); R[m] = V[m] * (1 - k) + s[m] / q[m][:, None] * k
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
    N = np.zeros_like(X)
    for f in F:
        a, b, c = X[f[0]], X[f[1]], X[f[-1]]; q = np.cross(b - a, c - a)
        for i in f:
            N[i] += q
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def pose(C, bracos, tronco=(0, 0, 0), cabeca=(0, 0, 0), pernas=((0, 0), (0, 0))):
    """bracos = por lado (direção do braço, direção do antebraço); tronco e cabeça = graus (vira, inclina para a frente, tomba); pernas = por lado (abre, dobra)."""
    X, W, J = C['X'], C['W'], C['J']; R, T = [np.eye(3)] * 14, [np.zeros(3)] * 14
    def poe(k, r, pivo, pai):
        Rp, Tp = pai; p = Rp @ pivo + Tp; R[k] = r @ Rp if k == 1 else r; T[k] = p - R[k] @ pivo; return R[k], T[k]
    rt = gira((0, 0, 1), tronco[0]) @ gira((1, 0, 0), tronco[1]) @ gira((0, 1, 0), tronco[2]); c = J['cintura']; raiz = (np.eye(3), np.zeros(3)); R[0] = rt; T[0] = c - rt @ c
    poe(1, gira((0, 0, 1), cabeca[0]) @ gira((1, 0, 0), cabeca[1]) @ gira((0, 1, 0), cabeca[2]), J['pescoco'], (R[0], T[0]))
    for s in (0, 1):
        o, k, p = J['ombro', s], J['cotovelo', s], J['punho', s]; d1, d2 = (np.asarray(v, float) * ((1, 1, 1) if s == 0 else (-1, 1, 1)) for v in bracos[s]); d1, d2 = rt @ d1, rt @ d2
        a = poe(2 + s, entre(rt @ (k - o), d1) @ rt, o, (R[0], T[0])); b = poe(4 + s, entre(a[0] @ (p - k), d2) @ a[0], k, a); poe(6 + s, b[0], p, b)
        q, j, t = J['quadril', s], J['joelho', s], J['tornozelo', s]; ab, do = pernas[s]; sinal = 1 if s == 0 else -1; a = poe(8 + s, gira((0, 1, 0), -sinal * ab) @ gira((1, 0, 0), -do * .5), q, raiz); b = poe(10 + s, gira((1, 0, 0), do * .5) @ gira((0, 1, 0), -sinal * ab * .4), j, a); poe(12 + s, gira((0, 0, 1), sinal * 4), t, b)
    Y = np.zeros_like(X)
    for i in range(14):
        # o quadril acompanha as pernas, não o tronco: abaixo da cintura a peça 0 fica parada
        if i == 0:
            m = np.clip((X[:, 2] - (c[2] - .10)) / .20, 0, 1)[:, None]; Y += W[:, :1] * ((X @ R[0].T + T[0]) * m + X * (1 - m))
        else:
            Y += W[:, i:i + 1] * (X @ R[i].T + T[i])
    return Y


def ruido(P, f, s=0):
    """Ruído suave somando ondas; bom para dobras de pano e mechas."""
    r = np.random.RandomState(s); v = np.zeros(len(P))
    for _ in range(6):
        d = r.normal(size=3) * f; v += np.sin(P @ d + r.rand() * 6.28)
    return v / 6


def malha(nome, X, F, mat, liso=True):
    usa = np.unique([i for f in F for i in f]); novo = -np.ones(len(X), int); novo[usa] = np.arange(len(usa)); me = bpy.data.meshes.new(nome); me.from_pydata([tuple(p) for p in X[usa]], [], [tuple(int(novo[i]) for i in f) for f in F]); me.materials.append(bpy.data.materials[mat])
    if liso:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); return o


def roupa(C, Y, quais, folga, mat, alisar=10, dobra=.006, f=16, semente=0, corta=None, cai=0.0):
    """Peça de roupa: as faces escolhidas, afastadas do corpo, alisadas (some o músculo) e com dobras. corta(p, rep) decide face por face; cai = barra solta."""
    X, F, E = C['X'], C['F'], C['E']; c = np.array([X[list(f_)].mean(0) for f_ in F]); m = np.isin(C['pf'], quais)
    if corta is not None:
        m &= corta(c, C['pf'])
    Fs = [f_ for f_, q in zip(F, m) if q]; usa = np.zeros(len(X), bool); usa[[i for f_ in Fs for i in f_]] = True; V = Y.copy(); q = usa[E[:, 0]] & usa[E[:, 1]]; Es = E[q]
    N = normais(Y, F); V = V + N * folga
    for _ in range(alisar):
        V = alisa(V, Es, .5)
    N = normais(V, Fs); V = V + N * (folga * .55 + dobra * ruido(V, f, semente)[:, None] + dobra * .7 * ruido(V * [1, 1, .35], f * 1.9, semente + 7)[:, None]); return malha('roupa', V, Fs, mat)


def cabelo(C, Y, tipo, mat, semente=0):
    """tipo: 'curto', 'raspado', 'comprido', 'rabo', 'coque', 'careca'."""
    X, F = C['X'], C['F']; topo = X[:, 2].max(); c = np.array([X[list(f)].mean(0) for f in F]); y = c[:, 1]; frente = y.min() if False else X[(X[:, 2] > topo - .12)][:, 1].min()
    t = np.clip((y - frente - .015) / .11, 0, 1); linha = topo - .062 - (.115 if tipo != 'careca' else .03) * t ** 1.2; m = (C['pf'] == 1) & (c[:, 2] > linha) & (abs(c[:, 0]) < .12)
    if tipo == 'careca':
        m &= c[:, 2] < topo - .055
    Fs = [f for f, q in zip(F, m) if q]; N = normais(Y, F); alto = {'raspado': .006, 'careca': .008}.get(tipo, .020); V = Y + N * (alto * (1 + .35 * ruido(Y, 60, semente)) + .004 * ruido(Y * [1, 1, .5], 160, semente + 3))[:, None]; o = [malha('cabelo', V, Fs, mat)]
    cab = Y[(X[:, 2] > topo - .20) & (C['pf'][0] is not None) & (C['W'][:, 1] > .9)]; ce = cab.mean(0)
    def mecha(pts, raios, n=14):
        P = np.array(pts, float); V, G = [], []
        for i, (p, (rx, ry)) in enumerate(zip(P, raios)):
            for k in range(n):
                a = 2 * math.pi * k / n; q = 1 + .10 * math.sin(k * 3.7 + semente) + .06 * math.sin(k * 7.1 + i); V.append(p + [math.cos(a) * rx * q, math.sin(a) * ry * q, 0])
        for i in range(len(P) - 1):
            for k in range(n):
                G.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
        G += [tuple(range(n))[::-1], tuple(range((len(P) - 1) * n, len(P) * n))]; return malha('mecha', np.array(V), G, mat)
    if tipo == 'comprido':
        o.append(mecha([ce + [0, .035, .085], ce + [0, .045, .02], ce + [0, .060, -.08], ce + [0, .070, -.18], ce + [0, .070, -.27], ce + [0, .066, -.31]], [(.070, .055), (.092, .070), (.098, .058), (.100, .045), (.085, .034), (.050, .02)]))
    elif tipo == 'rabo':
        o.append(mecha([ce + [0, .095, .055], ce + [0, .135, .035], ce + [0, .150, -.05], ce + [0, .135, -.14], ce + [0, .125, -.20]], [(.018, .018), (.034, .030), (.036, .030), (.026, .022), (.008, .008)], 10))
    elif tipo == 'coque':
        o.append(mecha([ce + [0, .085, .100], ce + [0, .100, .090], ce + [0, .110, .06], ce + [0, .108, .03], ce + [0, .098, .02]], [(.012, .01), (.040, .030), (.046, .036), (.038, .028), (.01, .01)], 10))
    return o
