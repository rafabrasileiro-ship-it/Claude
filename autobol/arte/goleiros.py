# Os cinco goleiros gigantes (modelos/goleiros.json): tronco, uma perna (espelhada para a outra) e os dois braços, cada um girando na sua junta.
#   GENTE=<corpos .blend, ver corpos.py> python arte/goleiros.py [nomes]
# O corpo é posto na posição de espera (joelhos dobrados, braços abertos), vestido, e só então fatiado por osso: nessa pose as emendas somem.

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa
import kit
from gente import elip, membro, cone, RAIZ
from corpos import Pose, alisa, arestas, c_cabelo, c_calca, c_camisa, c_sapato, corpo, malha as mal, molda, normais, pano, recorta, ruido, saia, bpy as _b  # noqa

TAM = 2.0
B = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)       # jogo -> Blender


def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


# giros da espera em goleiro3d.js: braço rot(-.55, 0, ±.75), perna rot(-.27, 0, ±.16), corpo rot(.10, 0, 0)
ESPERA = dict(braco=(-.55, .75), perna=(-.27, .16))


def giro_parte(k):
    if k == 'tronco':
        return np.eye(3)
    a, b = ESPERA['perna' if k == 'perna' else 'braco']; return rx(a) @ rz(-b if k == 'braco_d' else b)


class Boneco:
    """Junta as peças e fatia por osso. As medidas são de gente (1,9 m); o jogo aumenta TAM vezes."""
    def __init__(s, C, alt=1.90, ante=(.10, -.62, .10), ante_e=None, canela=(.06, .34, -1), tronco=(0, 8, 0), cabeca=(0, -6, 0), abre=0.0):
        e = alt / C['alt']; C = dict(C); C['X'] = C['X'] * e; C['J'] = {k: v * e for k, v in C['J'].items()}; C.update(topo=C['topo'] * e, cab=C['cab'] * e, testa=C['testa'] * e, alt=alt); s.C = C
        d = B @ giro_parte('braco_e') @ np.array([.12 + abre, -1, 0]); q = B @ giro_parte('perna') @ np.array([.02, -1, .06])
        s.p = Pose(C, ((d, ante_e or ante), (d, ante)), tronco, cabeca, ((q, canela),) * 2); s.partes = dict(tronco=[], perna=[], braco_d=[], braco_e=[]); W = C['W']; s.piv = dict(tronco=np.zeros(3), perna=s.p.junta(('quadril', 0)), braco_e=s.p.junta(('ombro', 0)), braco_d=s.p.junta(('ombro', 1)))

    def corta(s, V, F, W, m, folga=.16, so=None, pose=True):
        """Põe na pose e separa: cada parte passa um pouco da junta, para não abrir fresta quando gira. V, F, W = peça no corpo parado."""
        Y = s.p.poe(V, W) if pose else V; a, b, l, k = (W[:, i].sum(1) for i in ((3, 5, 7), (2, 4, 6), (8, 10, 12), (9, 11, 13))); lim = .5 + folga
        for n, g in dict(tronco=lim - np.maximum.reduce([a, b, l, k]), braco_d=a - 1 + lim, braco_e=b - 1 + lim, perna=l - 1 + lim).items():
            if so and n not in so:
                continue
            v, f = recorta(Y, F, g)[:2] if (g <= 0).any() else (Y, F)
            if f:
                s.poe(n, mal('x', v, f, m) if isinstance(m, str) else m(v, f))

    def poe(s, parte, *obs):
        """Objetos já no lugar (coordenadas do Blender, corpo na espera): passam para a junta da parte."""
        M = B @ giro_parte(parte) @ B.T
        for o in obs:
            n = len(o.data.vertices); co = np.zeros(n * 3); o.data.vertices.foreach_get('co', co); co = (co.reshape(-1, 3) - s.piv[parte]) @ M; o.data.vertices.foreach_set('co', co.reshape(-1)); o.data.update(); s.partes[parte].append(o)

    def rijo(s, osso, V, F, m, parte='tronco'):
        """Peça dura presa a um osso (0 = tronco, 1 = cabeça, 4 = antebraço esquerdo...)."""
        w = np.zeros((len(V), 14)); w[:, osso] = 1; s.poe(parte, mal('r', s.p.poe(np.array(V, float), w), F, m))

    def pivos(s):
        o, q = s.piv['braco_e'], s.piv['perna']; return (float(o[0]), float(o[2]), float(-o[1])), (float(q[0]), float(q[2]), float(-q[1]))


def fino(ob, r):
    """Menos triângulos com a mesma forma."""
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = r; me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); ob.modifiers.clear(); ob.data = me; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return ob


def bola(c, r, n=16):
    V = [(c[0] + r[0] * math.sin(PI * i / n) * math.cos(2 * PI * j / n), c[1] + r[1] * math.sin(PI * i / n) * math.sin(2 * PI * j / n), c[2] + r[2] * math.cos(PI * i / n)) for i in range(n + 1) for j in range(n)]
    return np.array(V), [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(n) for j in range(n)]


def cabeca(b, cabelo_=True, barba=False, so_rosto=False):
    """Cabeça de gente: pele, olhos, sobrancelhas, lábios, cabelo."""
    C = b.C; X, W, F, fs = C['X'], C['W'], C['F'], C['fs']; g = np.minimum((W[:, 1] - .10) * .2, 1); V, f, w = recorta(X, F, g, W); w = w * 0; w[:, 1] = 1; Wc = recorta(X, F, g, W)[2]; w[:, 0] = np.clip(1 - Wc[:, 1] * 1.05, 0, 1); w[:, 1] = 1 - w[:, 0]; b.poe('tronco', fino(mal('cab', b.p.poe(V, w), f, 'pele'), .55))
    for q in (2, 3):
        v = X[np.unique([i for h, k in zip(F, fs) if k == q for i in h])]; c = (v.max(0) + v.min(0)) / 2; y = v[:, 1].min(); s = 1 if c[0] > 0 else -1
        for r, d, m in ((.0135, .0165, 'olho'), (.0068, .0052, 'iris'), (.0036, .0030, 'pupila')):
            V, f = bola((c[0], y + d, c[2]), (r, r if m == 'olho' else .0045, r), 14); b.rijo(1, V, f, m)
        V = []; n = 9
        for i in range(n):
            t = i / (n - 1); x = c[0] + s * (-.020 + .046 * t); al = c[2] + .0235 + .006 * math.sin(t * 2.4) - .008 * t; V += [(x, y - .0045 + .016 * t ** 2, al - .0035 * (1 - t * .6)), (x, y - .0085 + .016 * t ** 2, al), (x, y - .003 + .016 * t ** 2, al + .0045 * (1 - t * .6))]
        b.rijo(1, V, [(i * 3 + k, i * 3 + (k + 1) % 3, i * 3 + 3 + (k + 1) % 3, i * 3 + 3 + k)[::s] for i in range(n - 1) for k in range(3)], 'pelo')
    l = [h for h, k in zip(F, fs) if k == 8]; u = np.unique([i for h in l for i in h]); m = np.zeros(len(X), bool); m[u] = True; N = normais(X, F); v, f, w = recorta(X + N * .0008, l, np.where(m, 1.0, -1.0), W); w = w * 0; w[:, 1] = 1; b.poe('tronco', mal('labio', b.p.poe(v, w), f, 'labio'))
    if barba:
        zb = X[u][:, 2].mean(); q = np.interp(X[:, 1], [C['testa'], C['testa'] + .10, C['testa'] + .13], [zb + .012, zb + .058, zb + .080]); r = np.hypot(X[:, 0] / 1.3, X[:, 2] - zb); g = np.minimum.reduce([q - X[:, 2], X[:, 2] - (zb - .085), (W[:, 1] - .6) * .1, np.where(X[:, 1] < C['testa'] + .06, r - .019, 1), .130 - (X[:, 1] - C['testa'])]); v, f, w, n = recorta(X, F, g, W, N); w = w * 0; w[:, 1] = 1; b.poe('tronco', mal('barba', b.p.poe(v + n * (.0016 + .0012 * ruido(v, 190, 4))[:, None], w), f, 'barba'))
    if cabelo_:
        v, f, w, n = recorta(X, F, c_cabelo(C, .060, .118, .172), W, N); E = arestas(f); al = np.clip((v[:, 2] - (C['topo'] - .13)) / .10, 0, 1); a = np.arctan2(v[:, 1] - C['cab'][1], v[:, 0]); v = v + n * (.004 + .020 * (.35 + .65 * al) * (1 + .35 * ruido(v, 60, 2)) + .005 * ruido(v * [1, .5, 1], 230, 5))[:, None]; v = alisa(v, E, .3); w = w * 0; w[:, 1] = 1; o = mal('cabelo', b.p.poe(v, w), f, 'pelo'); o.modifiers.new('s', 'SUBSURF').levels = 1; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; q = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', q); q = q.reshape(-1, 3); nn = np.zeros(len(q) * 3); me.vertices.foreach_get('normal', nn); nn = nn.reshape(-1, 3); q = q + nn * (.0045 * np.sin(q @ [310, 90, 130] + 3 * ruido(q, 70, 6)) * np.sin(q @ [-120, 260, 210] + 4 * ruido(q, 60, 8)) + .004 * ruido(q, 190, 9))[:, None]; me.vertices.foreach_set('co', q.reshape(-1)); me.update(); b.poe('tronco', o)


def maos(b, m, folga=.012, alisar=2, punho=.62, escala=1.16):
    """Luvas: a mão do corpo mais gorda e um pouco maior."""
    C = b.C; X, W, J = C['X'].copy(), C['W'], C['J']
    for s in (0, 1):
        w = np.clip((W[:, 6 + s] - .3) * 2, 0, 1)[:, None]; X += (X - J['punho', s]) * (escala - 1) * w
    D = dict(C); D['X'] = X; g = (C['braco'] - (1 + punho)) * .25; V, F, w = pano(D, np.where(C['W'][:, 2:8].sum(1) > .4, g, -1), folga, alisar, .0, 10, 1); b.corta(V, F, w, m, so=('braco_d', 'braco_e'))


def goleiro():
    C = molda(corpo('male'), 0, .3, 1.03); b = Boneco(C); C = b.C; J = C['J']; X, W = C['X'], C['W']
    a, c, m = c_camisa(C, -.03, 1.86, .46), c_calca(C, -.03, .58 * 1.1), c_sapato(C, .56)
    V, F, w = pano(C, a, .026, 12, .014, 12, 3, 1.0); jersey = []
    b.corta(V, F, w, lambda v, f: jersey.append(fino(mal('camisa', v, f, 'time'), .6)) or jersey[-1])
    g = np.where(W[:, 2:8].sum(1) > .4, .16 - abs(C['braco'] - 1.0), -1) * .3; V, F, w = pano(C, g, .032, 5, .004, 12, 3); b.corta(V, F, w, 'preto', so=('braco_d', 'braco_e'))          # cotoveleiras
    V, F, w = pano(C, np.minimum(c, .085 - a), .012, 12, .012, 11, 8, 0, (.125, .112)); b.corta(V, F, w, lambda v, f: fino(mal('calcao', v, f, 'preto'), .7), folga=.22)
    V, F, w = pano(C, np.minimum(m, X[:, 2] - .07), .010, 4, .003, 20, 2); b.corta(V, F, w, lambda v, f: fino(mal('meia', v, f, 'time'), .6), so=('perna',))
    V, F, w = pano(C, np.minimum(c_sapato(C, .56), .035 - abs(X[:, 2] - .53)), .016, 6, 0, 1, 0); b.corta(V, F, w, 'branco', so=('perna',))
    V, F, w = pano(C, c_sapato(C, .105), .014, 14, 0, 1, 0); b.corta(V, F, w, lambda v, f: mal('chuteira', v, f, 'preto'), so=('perna',)); so = [f for f in F if V[list(f)][:, 2].mean() < .022]; b.corta(V * [1, 1, .6] - [0, 0, .008], so, w, 'branco', so=('perna',))
    g = np.minimum.reduce([X[:, 2] - .52, .70 - X[:, 2], W[:, 8:12].sum(1) - .5]); V, F, w = recorta(X, C['F'], g, W); b.corta(V, F, w, 'pele', so=('perna',)); maos(b, 'luva'); C2 = np.where(W[:, 2:8].sum(1) > .4, .14 - abs(C['braco'] - 1.80), -1) * .3; V, F, w = pano(C, C2, .024, 6, 0, 10, 1); b.corta(V, F, w, 'preto', so=('braco_d', 'braco_e')); cabeca(b)
    V, F, w = pano(C, np.minimum((.30 - abs(W[:, 1] - .56)) * .08, .02 - abs(X[:, 2] - J['pescoco'][2] - 0) * .0), .016, 6, 0, 1, 0); b.corta(V, F, w, 'preto', so=('tronco',))
    # número no peito e nas costas, projetado na camisa
    al = jersey[0]; pts, fs = texto('1', .30, None, None); y = J['ombro', 0][2] - .19; t = math.radians(8); q = B.T @ b.p.poe(np.array([[0, 0, y]]), np.eye(14)[:1])[0]
    b.poe('tronco', adesivo(al, pts, fs, (0, q[1], .5), (1, 0, 0), (0, 1, 0), 'branco', .006, .05), adesivo(al, pts * 1.35, fs, (0, q[1] - .02, -.5), (-1, 0, 0), (0, 1, 0), 'branco', .006, .05)); return b


def gladiador():
    C = molda(corpo('male'), 0, 1.6, 1.02); b = Boneco(C, ante_e=(-.52, -.62, .16)); C = b.C; J = C['J']; X, W, F0 = C['X'], C['W'], C['F']; z = J['cintura'][2]
    g = np.minimum.reduce([np.where(C['braco'] > 0, 1, -1), W[:, 2:8].sum(1) - .3]); a = c_camisa(C, .03, .16, .42); V, F, w = recorta(X, F0, np.minimum(.97 * np.ones(len(X)), (W[:, 2:6].sum(1) - .25)), W); b.corta(V, F, w, lambda v, f: fino(mal('bracos', v, f, 'pele'), .6), folga=.10, so=('braco_d', 'braco_e'))
    g = np.minimum.reduce([W[:, 8:14].sum(1) - .3, z - .10 - X[:, 2]]); V, F, w = recorta(X, F0, g, W); b.corta(V, F, w, lambda v, f: fino(mal('pernas', v, f, 'pele'), .5), so=('perna',))
    V, F, w = pano(C, a, .015, 1, 0, 1, 0, .15); b.corta(V, F, w, lambda v, f: fino(mal('couraca', v, f, 'bronze'), .7), folga=.05, so=('tronco',))                               # couraça anatômica
    V, F, w = pano(C, np.minimum(a, .022 - abs(a - .022)), .024, 4, 0, 1, 0, .15); b.corta(V, F, w, 'ouro', folga=.05, so=('tronco',))
    V, F, w = pano(C, np.where(C['braco'] > -.5, .30 - abs(C['braco'] - .02), -1) * .28, .036, 12, 0, 1, 0); b.corta(V, F, w, 'bronze', folga=.4, so=('braco_d', 'braco_e'))      # ombreiras
    p = b.p; tr = np.eye(14)[:1]
    def tira(ang, z0, z1, r0, r1, larg, m, botao=True):
        c = J['cintura']; o = []; n = 6
        for i in range(n + 1):
            t = i / n; r = (r0[0] + (r1[0] - r0[0]) * t, r0[1] + (r1[1] - r0[1]) * t); h = z0 + (z1 - z0) * t; q = np.array([c[0] + math.cos(ang) * r[0], c[1] + math.sin(ang) * r[1], h]); u = np.array([-math.sin(ang), math.cos(ang), 0]) * larg * (1 + .1 * t); nn = np.array([math.cos(ang), math.sin(ang), 0]) * .006; o += [q - u + nn, q + u + nn, q + u - nn, q - u - nn]
        G = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k)[::-1] for i in range(n) for k in range(4)] + [(n * 4 + 3, n * 4 + 2, n * 4 + 1, n * 4)[::-1]]; b.poe('tronco', mal('tira', p.poe(np.array(o), np.repeat(tr, len(o), 0)), G, m, False))
        if botao:
            q = np.array([c[0] + math.cos(ang) * (r1[0] + .008), c[1] + math.sin(ang) * (r1[1] + .008), z1 + .035]); V, F = bola(q, (.020, .020, .020), 8); b.poe('tronco', mal('b', p.poe(V, np.repeat(tr, len(V), 0)), F, 'ouro'))
    for k in range(18):
        tira(2 * PI * k / 18, z - .045, z - .36, (.205, .168), (.285, .245), .032, 'couro'); tira(2 * PI * (k + .5) / 18, z - .045, z - .17, (.212, .175), (.245, .208), .030, 'couro')
    b.poe('tronco', saia(p, z - .05, z - .42, (.190, .150), (.262, .222), 'time', 17, .08, 3, 70, 8, 0)); V = saia(p, z - .02, z - .075, (.212, .172), (.214, .174), 'couro', 3, 0, 1, 60, 2, 0); b.poe('tronco', V)
    V, F, w = pano(C, np.minimum.reduce([X[:, 2] - .10, .56 - X[:, 2], W[:, 8:12].sum(1) - .5]), .012, 3, 0, 1, 0); b.corta(V, F, w, lambda v, f: fino(mal('greva', v, f, 'bronze'), .6), so=('perna',)); V, F, w = pano(C, np.minimum(.030 - abs(X[:, 2] - .575), W[:, 8:12].sum(1) - .5), .020, 5, 0, 1, 0); b.corta(V, F, w, 'ouro', so=('perna',))
    V, F, w = pano(C, c_sapato(C, .10), .010, 5, 0, 1, 0); b.corta(V, F, w, lambda v, f: mal('sandalia', v, f, 'couro'), so=('perna',))
    # manica: gomos de aço no braço da espada; o outro leva o escudo
    D = dict(C); g = np.where((W[:, 3] + W[:, 5] + W[:, 7]) > .5, np.minimum(C['braco'] - .34, 1.92 - C['braco']), -1) * .28; V, F, w = pano(D, g, .016, 8, 0, 1, 0); br = recorta(X, F0, g, C['braco'])[2]; V = V + normais(V, F) * (.010 * abs(np.sin(br * PI * 6.5)))[:, None]; b.corta(V, F, w, lambda v, f: fino(mal('manica', v, f, 'aco'), .8), so=('braco_d',)); maos(b, 'pele', .001, 0, .55, 1.0)
    cabeca(b, False, True); cb = C['cab']; pr = np.eye(14)[1:2]
    q = np.clip((X[:, 1] - C['testa']) / .16, 0, 1); g = np.where(W[:, 1] > .45, X[:, 2] - (C['topo'] - .058 - .150 * q ** 1.4), -1); V, F, w = pano(C, g, .024, 16, 0, 1, 0); w = w * 0; w[:, 1] = 1; b.poe('tronco', fino(mal('elmo', p.poe(V, w), F, 'bronze'), .6))
    def aba(z0, r0, r1, dz, m, n=40, a0=0, a1=2 * PI):
        V = []; G = []
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            for r, h in ((r0, 0), (r1, dz), (r1 + .004, dz + .008), (r0, .012)):
                V.append((cb[0] + math.cos(a) * r, cb[1] + .012 + math.sin(a) * r * 1.22, z0 + h))
        G = [(i * 4 + k, (i + 1) * 4 + k, (i + 1) * 4 + (k + 1) % 4, i * 4 + (k + 1) % 4)[::-1] for i in range(n) for k in range(4)]; b.poe('tronco', mal('aba', p.poe(np.array(V), np.repeat(pr, len(V), 0)), G, m))
    aba(C['topo'] - .062, .094, .150, -.014, 'ouro', 26, PI * 1.08, PI * 1.92); aba(C['topo'] - .185, .092, .150, -.030, 'bronze', 26, PI * .10, PI * .90)
    g = np.where((W[:, 1] > .5) & (abs(X[:, 0]) > .02), np.minimum.reduce([abs(X[:, 0]) - .047, C['topo'] - .075 - X[:, 2], X[:, 2] - (C['topo'] - .245), .120 - (X[:, 1] - C['testa'])]), -1); V, F, w = pano(C, g, .013, 8, 0, 1, 0); w = w * 0; w[:, 1] = 1; b.poe('tronco', mal('faces', p.poe(V, w), F, 'bronze'))
    k = 22; cr = [(a, r) for r in (.135, .235) for a in np.linspace(.18, 3.05, k)]; V = [(s * (.020 if r < .2 else .028), cb[1] + .012 - math.cos(a) * r * 1.12, cb[2] + .010 + math.sin(a) * r * (1 + .02 * math.sin(a * 40))) for s in (1, -1) for a, r in cr]
    F = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [(2 * k + i, 3 * k + i, 3 * k + i + 1, 2 * k + i + 1) for i in range(k - 1)] + [(k + i, k + i + 1, 3 * k + i + 1, 3 * k + i) for i in range(k - 1)] + [(0, k, 3 * k, 2 * k), (k - 1, 3 * k - 1, 4 * k - 1, 2 * k - 1)]; b.rijo(1, V, F, 'time')
    # escudo redondo no antebraço esquerdo, virado para fora e para a frente
    co, pu = p.junta(('cotovelo', 0)), p.junta(('punho', 0)); ce = co + (pu - co) * .62; n = np.cross(pu - co, [0, 0, 1.0]); n = n if n[1] < 0 else -n; n = n + np.array([0, 0, .06]) * np.linalg.norm(n); n /= np.linalg.norm(n); u = np.cross([0, 0, 1], n); u /= np.linalg.norm(u); v = np.cross(n, u); ce = ce + n * .105; per = [(.0, .085, 'ouro'), (.045, .080, 'ouro'), (.075, .060, 'ouro'), (.090, .030, 'time_metal'), (.24, .012, 'time_metal'), (.345, -.020, 'ouro'), (.385, -.032, 'ouro'), (.392, -.045, 'couro'), (.375, -.050, 'couro'), (.0, -.012, 'couro')]; n_ = 40; V = [ce + (u * math.cos(2 * PI * j / n_) + v * math.sin(2 * PI * j / n_)) * max(r, .001) + n * h for r, h, _ in per for j in range(n_)]
    for i in range(len(per) - 1):
        b.poe('braco_e', mal('escudo', np.array(V[i * n_:(i + 2) * n_]), [(j, (j + 1) % n_, n_ + (j + 1) % n_, n_ + j)[::-1] for j in range(n_)], per[i][2]))
    for j in range(8):
        a = 2 * PI * j / 8; V, F = bola(ce + (u * math.cos(a) + v * math.sin(a)) * .292 + n * .002, (.022,) * 3, 8); b.poe('braco_e', mal('rebite', V, F, 'ouro'))
    return b


def astronauta():
    C = molda(corpo('male'), .25, 1.4, 1.0); b = Boneco(C, 1.86, ante=(.14, -.55, .02), abre=.10); C = b.C; X, W, J = C['X'], C['W'], C['J']; p = b.p; zc, yf = J['cintura'][2], J['cintura'][1]
    V, F, w = pano(C, np.where(W[:, 1] > .5, (.62 - W[:, 1]) * .1, 1.0), .050, 18, .012, 16, 3, .9); N = normais(V, F); V = V + N * (.006 * ruido(V, 34, 9))[:, None]
    for l in (0, 1):
        for a, q, ks in ((J['ombro', l], J['cotovelo', l], (2 + l, 4 + l)), (J['cotovelo', l], J['punho', l], (4 + l, 4 + l)), (J['quadril', l], J['joelho', l], (8 + l, 10 + l))):
            d = (q - a) / np.linalg.norm(q - a); t = (V - a) @ d; k = np.clip(w[:, ks[0]] + w[:, ks[1]] - .4, 0, 1); junta = np.exp(-((t - np.linalg.norm(q - a)) / .10) ** 2); V = V + N * (np.sin(t * 2 * PI / .042) * .0085 * k * (.25 + .75 * junta))[:, None]
    c = np.array([V[list(f)].mean(0) for f in F]); wf = np.array([w[list(f)].mean(0) for f in F]); mat = np.zeros(len(F), int)
    for l in (0, 1):
        e = J['cotovelo', l] - J['ombro', l]; t = (c - J['ombro', l]) @ e / (e @ e); mat[(abs(t - .55) < .11) & (wf[:, 2 + l] > .5)] = 1; mat[(abs(c[:, 2] - J['joelho', l][2] - .20) < .032) & (wf[:, 8 + l] > .5)] = 1
        g = J['punho', l] - J['cotovelo', l]; t = (c - J['cotovelo', l]) @ g / (g @ g); mat[(t > .86) & (t < .98) & (wf[:, 4 + l] + wf[:, 6 + l] > .5)] = 3; mat[(t >= .98) & (wf[:, 4 + l] + wf[:, 6 + l] > .5)] = 2
    mat[(c[:, 2] < .15) & (wf[:, 8:14].sum(1) > .5)] = 2; mat[c[:, 2] < -.015] = 4
    for i, m in enumerate(('branco', 'time', 'cinza', 'aco', 'sola')):
        f = [f_ for f_, q in zip(F, mat) if q == i]
        if f:
            b.corta(V, f, w, lambda v, f_: fino(mal('traje', v, f_, m), .62 if len(f_) > 400 else 1), folga=.30)
    def tro(o, osso=0):
        n = len(o.data.vertices); co = np.zeros(n * 3); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); w = np.zeros((n, 14)); w[:, osso] = 1; o.data.vertices.foreach_set('co', p.poe(co, w).reshape(-1)); o.data.update(); b.poe('tronco', o)
    ce = C['cab'] + [0, .012, .010]; ch = (ce[0], ce[2], -ce[1]); yt = -yf                                               # em coordenadas do jogo
    tro(giro([(.135, -.175), (.185, -.165), (.190, -.140), (.178, -.120), (.150, -.115)], 'y', ch, 'aco', 40, tampa=False)); casca = giro([(.13, -.125), (.158, -.10), (.182, -.04), (.186, .02), (.172, .085), (.135, .140), (.075, .172), (.001, .182)], 'y', ch, 'branco', 48, tampa=False); tro(casca); V, F = bola((ce[0], ce[1] - .058, ce[2] - .002), (.163, .166, .140), 34); F = [f for f in F if V[list(f)][:, 1].mean() < ce[1] - .02]; tro(mal('visor', V, F, 'visor'))
    for s in (1, -1):
        tro(cilindro((s * .190, ch[1] + .01, ch[2]), .046, .034, 'x', 'cinza', 22, b=.008)); tro(caixa(s * .196, ch[1] + .085, ch[2] + .02, .040, .050, .085, 'cinza', .012, 2)); tro(cilindro((s * .196, ch[1] + .085, ch[2] + .066), .017, .012, 'z', 'ciano', 14))
    tro(caixa(0, zc + .30, yt - .250, .46, .62, .20, 'branco', .05, 4)); tro(caixa(0, zc + .50, yt - .355, .36, .16, .03, 'cinza', .012, 2)); tro(caixa(0, zc + .14, yt - .355, .30, .20, .03, 'cinza', .012, 2)); [tro(cilindro((s * .12, zc - .015, yt - .25), .045, .06, 'y', 'escuro', 18, r2=.032)) for s in (1, -1)]
    tro(caixa(0, zc + .235, yt + .185, .26, .17, .075, 'cinza', .022, 3)); tro(caixa(-.02, zc + .20, yt + .228, .17, .030, .012, 'time', .003)); [tro(cilindro((x, zc + .272, yt + .228), .014, .018, 'z', m, 12)) for x, m in ((-.085, 'laranja'), (-.045, 'ciano'), (-.005, 'ouro'))]; tro(cilindro((.075, zc + .262, yt + .230), .026, .016, 'z', 'aco', 18, b=.004))
    for s in (1, -1):                                                                                                  # mangueiras do peito à mochila
        tro(tubo([(s * .105, zc + .21, yt + .20), (s * .205, zc + .15, yt + .165), (s * .262, zc + .19, yt + .02), (s * .235, zc + .26, yt - .16)], .014, 'time' if s > 0 else 'aco', 9))
    tro(giro([(.205, -.022), (.225, -.018), (.225, .018), (.205, .022)], 'y', (0, zc - .03, yt), 'aco', 40, tampa=False)); return b


def robo():
    """Robô de resgate: chapas com frestas, pistões, juntas de borracha e faixas de luz."""
    P = Partes(); T = P.T
    T += [caixa(0, 1.21, .01, .50, .30, .30, 'branco', .055, 4, afina=(1.14, 1.10)), caixa(0, 1.215, .165, .30, .19, .045, 'escuro', .018, 3), caixa(0, 1.215, .186, .25, .14, .012, 'tela', .008, 2), caixa(0, 1.215, .194, .20, .016, .004, 'luz_time')]
    T += par(caixa(.205, 1.225, .150, .085, .20, .05, 'time', .018, 3)) + par(caixa(.205, 1.225, .178, .010, .15, .006, 'luz_time')) + [caixa(0, 1.375, .02, .30, .040, .22, 'cinza', .014, 2)]
    T += [cilindro((0, .985, 0), .125, .16, 'y', 'escuro', 30)] + [giro([(.128, y - .012), (.138, y), (.128, y + .012)], 'y', (0, 0, 0), 'cinza', 30, tampa=False) for y in (.93, .97, 1.01, 1.05)] + par(cilindro((.125, .98, .055), .020, .20, 'y', 'aco', 14)) + par(cilindro((.125, .93, .055), .028, .09, 'y', 'cinza', 14))
    T += [caixa(0, .845, 0, .36, .11, .24, 'branco', .035, 3, afina=(1.1, 1.05)), caixa(0, .835, .122, .15, .075, .02, 'time', .010, 2), caixa(0, .775, 0, .16, .07, .16, 'escuro', .02, 2)]
    T += [cilindro((0, 1.44, 0), .055, .10, 'y', 'escuro', 22)] + [giro([(.057, y - .008), (.066, y), (.057, y + .008)], 'y', (0, 0, 0), 'cinza', 22, tampa=False) for y in (1.415, 1.445, 1.475)]
    T += [caixa(0, 1.60, -.01, .235, .215, .25, 'branco', .060, 4, afina=(.92, .95)), caixa(0, 1.605, .105, .195, .100, .05, 'tela', .030, 4), caixa(0, 1.520, .108, .12, .035, .04, 'escuro', .010, 2), caixa(0, 1.712, -.02, .09, .022, .20, 'time', .008, 2)]
    T += par(giro([(.001, .010), (.022, .009), (.026, 0)], 'z', (.050, 1.610, .128), 'ciano', 20, tampa=False)) + par(cilindro((.126, 1.60, -.01), .040, .030, 'x', 'time', 22, b=.008)) + par(cilindro((.140, 1.60, -.01), .018, .014, 'x', 'aco', 16)) + [tubo([(.10, 1.69, -.07), (.112, 1.83, -.10)], .005, 'aco', 6), elip((.112, 1.835, -.10), .010, 'luz_time', 8)]
    T += [caixa(0, 1.22, -.215, .32, .30, .14, 'cinza', .035, 3)] + [caixa(x, 1.22, -.290, .055, .20, .012, 'escuro', .005) for x in (-.09, 0, .09)] + par(cilindro((.10, 1.045, -.22), .038, .05, 'y', 'escuro', 18, r2=.028))
    Pe = P.perna
    Pe += [elip((0, 0, 0), .078, 'escuro', 18), cilindro((.075, 0, 0), .058, .035, 'x', 'time', 24, b=.008), cilindro((0, -.10, .005), .046, .14, 'y', 'escuro', 18), caixa(0, -.205, .012, .142, .245, .165, 'branco', .040, 4, afina=(1.08, 1.05)), caixa(0, -.19, .098, .070, .15, .014, 'cinza', .006, 2), cilindro((0, -.375, .02), .056, .150, 'x', 'escuro', 24, b=.008), cilindro((.078, -.375, .02), .036, .012, 'x', 'aco', 20)]
    Pe += [cilindro((0, -.30, -.052), .014, .20, 'y', 'aco', 12), cilindro((0, -.40, -.058), .022, .11, 'y', 'cinza', 12), caixa(0, -.545, .010, .150, .285, .175, 'branco', .042, 4, afina=(.80, .86)), caixa(0, -.52, .098, .040, .17, .014, 'luz_time', .004), caixa(.075, -.53, .01, .014, .16, .08, 'time', .005, 2), elip((0, -.705, .01), .046, 'escuro', 14)]
    Pe += [caixa(0, -.765, .055, .140, .060, .155, 'branco', .022, 3, afina=(1.05, 1.05)), caixa(0, -.795, .050, .155, .030, .310, 'escuro', .012, 2), caixa(0, -.770, .170, .130, .035, .065, 'time', .012, 2)]
    for d, L in (('braco_d', P.braco_d), ('braco_e', P.braco_e)):
        s = 1 if d == 'braco_e' else -1
        L += [elip((0, .0, 0), .072, 'escuro', 18), caixa(s * .020, .022, 0, .165, .150, .190, 'time', .055, 4), caixa(s * .080, .020, .0, .055, .090, .110, 'branco', .020, 3), cilindro((0, -.115, 0), .040, .12, 'y', 'escuro', 18), caixa(0, -.195, .004, .105, .150, .120, 'branco', .030, 4), cilindro((0, -.300, .012), .046, .125, 'x', 'escuro', 24, b=.008), cilindro((s * .066, -.300, .012), .030, .012, 'x', 'aco', 18)]
        F = [caixa(0, -.435, .012, .128, .215, .140, 'branco', .036, 4, afina=(1.0, 1.0)), caixa(s * .066, -.43, .012, .012, .15, .07, 'time', .005, 2), caixa(0, -.43, .084, .032, .15, .012, 'luz_time', .004), cilindro((0, -.555, .012), .042, .05, 'y', 'escuro', 18), caixa(0, -.625, .012, .110, .100, .075, 'cinza', .020, 3)]
        for z, l in ((-.036, .92), (-.012, 1.0), (.012, 1.0), (.036, .90)):
            F += [caixa(z * 1.05, -.700, .012, .021, .062 * l, .036, 'escuro', .007, 2), caixa(z * 1.12, -.762 + .004 * (1 - l) * 10, .020, .019, .058 * l, .032, 'cinza', .007, 2)]
        F += [caixa(-s * .070, -.625, .030, .024, .066, .034, 'escuro', .008, 2), caixa(-s * .084, -.680, .036, .021, .054, .030, 'cinza', .007, 2)]
        for o in F:                                                                                                    # antebraço dobrado para a frente no cotovelo
            q = B @ rx(-.62) @ B.T; n = len(o.data.vertices); co = np.zeros(n * 3); o.data.vertices.foreach_get('co', co); c = np.array([0, -.012, -.300]); o.data.vertices.foreach_set('co', ((co.reshape(-1, 3) - c) @ q.T + c).reshape(-1)); o.data.update()
        L += F
    P.ombro, P.quadril = (.345, 1.33, 0), (.115, .82, 0); return P


class Partes:
    """Boneco montado direto nas partes, sem corpo de gente."""
    def __init__(s):
        s.T, s.perna, s.braco_d, s.braco_e = [], [], [], []

    @property
    def partes(s):
        return dict(tronco=s.T, perna=s.perna, braco_d=s.braco_d, braco_e=s.braco_e)

    def pivos(s):
        return s.ombro, s.quadril


def _trico(o, h):
    """Cachecol de tricô: gomos inclinados em volta."""
    for v in o.data.vertices:
        x, y, z = v.co; a = math.atan2(y + .024 * h, x); k = 1 + .030 * math.sin(a * 34 + z * 60); v.co = (x * k, (y + .024 * h) * k - .024 * h, z)
    o.data.update(); return o


def pinguim():
    """Pinguim-imperador de cachecol e luvas."""
    P = Partes(); H = 1.42
    per = np.array([(.03, .115, 0), (.17, .125, .01), (.238, .20, .02), (.272, .36, .035), (.276, .54, .045), (.258, .70, .045), (.218, .86, .040), (.162, .985, .030), (.122, 1.06, .022), (.110, 1.12, .022), (.114, 1.17, .030), (.110, 1.225, .036), (.088, 1.275, .038), (.047, 1.305, .038), (.004, 1.315, .038)]); t = np.linspace(0, len(per) - 1, 60); Q = np.stack([np.interp(t, range(len(per)), per[:, i]) for i in range(3)], 1)
    for _ in range(3):
        Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    n = 72; V = np.array([(math.cos(2 * PI * k / n) * r, -av - math.sin(2 * PI * k / n) * r * .96, y) for r, y, av in Q for k in range(n)]) * H; ang = np.tile(np.arange(n) * 2 * PI / n, len(Q)); f, c, z = np.sin(ang), abs(np.cos(ang)), np.repeat(Q[:, 1], n); F = [(i * n + (k + 1) % n, i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n) for i in range(len(Q) - 1) for k in range(n)]; N = normais(V, F); u = (z - .90) / .185; passo = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    campos = [('pena', z - 1.085 - .03 * f), ('dourado', np.minimum.reduce([(f + .42 - .55 * abs(u - .72)) * .3, (c - .86 + .50 * u) * .3, (z - .905) * 1.0])), ('creme', np.minimum((f - .30) * .3, z - .955 + .02 * c)), ('barriga', (f - .42 + .30 * passo((z - .80) / .14) * 0 + .12 * passo((.3 - z) / .1)) * .3), ('pena', np.ones(len(V)))]
    for i, (m, g) in enumerate(campos):                                                                              # cada mancha é recortada do que sobrou das anteriores
        v, f_, nn, *resto = recorta(V, F, g, N, *[h for _, h in campos[i + 1:]]); o = mal('corpo', v, f_, m); P.T.append(o); o.data.normals_split_custom_set_from_vertices([tuple(q / max(1e-6, np.linalg.norm(q))) for q in nn])
        if i < len(campos) - 1:
            V, F, N, *resto = recorta(V, F, -g, N, *[h for _, h in campos[i + 1:]]); campos[i + 1:] = [(campos[i + 1 + j][0], h) for j, h in enumerate(resto)]
    ce = np.array([0, -.036, 1.20]) * H
    def ponta(A, r, m, k=14):
        A = np.array(A, float); b = []
        for (p, q) in zip(A, r):
            q = q if isinstance(q, tuple) else (q, q); b += [(p[0] + math.cos(2 * PI * j / k) * q[0], p[1], p[2] + math.sin(2 * PI * j / k) * q[1]) for j in range(k)]
        return mal('b', np.array(b), [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(A) - 1) for j in range(k)], m)
    h = H; P.T += [ponta([(0, ce[1] - .078 * h, ce[2] - .003), (0, ce[1] - .110 * h, ce[2] - .006), (0, ce[1] - .150 * h, ce[2] - .012 * h), (0, ce[1] - .190 * h, ce[2] - .028 * h), (0, ce[1] - .218 * h, ce[2] - .047 * h)], [(.036 * h, .034 * h), (.024 * h, .025 * h), (.016 * h, .017 * h), (.010 * h, .010 * h), (.002, .002)], 'bico')]
    P.T += [ponta([(q * .010 * h, ce[1] - .100 * h, ce[2] - .020 * h), (q * .014 * h, ce[1] - .140 * h, ce[2] - .024 * h), (q * .008 * h, ce[1] - .185 * h, ce[2] - .038 * h)], [(.012 * h, .007 * h), (.009 * h, .006 * h), (.002, .002)], 'laranja', 10) for q in (1, -1)]
    for q in (1, -1):
        for r, d, m in ((.0135, 0, 'olho_p'), (.0080, .0085, 'pupila')):
            v, f = bola((q * (.082 + d) * h, ce[1] - .066 * h - d * .8, ce[2] + .020 * h), (r * h,) * 3, 12); P.T.append(mal('o', v, f, m))
    P.T += [_trico(giro([(.124 * h, -.050 * h), (.150 * h, -.044 * h), (.168 * h, -.026 * h), (.176 * h, 0), (.170 * h, .024 * h), (.150 * h, .042 * h), (.120 * h, .046 * h)], 'y', (0, 1.035 * h, .024 * h), 'time', 96, tampa=False), h), caixa(.085 * h, .845 * h, .262 * h, .100 * h, .34 * h, .030 * h, 'time', .014, 3, inclina=-.02), caixa(.085 * h, .705 * h, .280 * h, .101 * h, .030 * h, .031 * h, 'branco', .008), caixa(.085 * h, .750 * h, .277 * h, .101 * h, .012 * h, .031 * h, 'branco', .005)]
    P.T += [mal('cauda', np.array([(-.05, .20, .26), (.05, .20, .26), (.055, .30, .07), (0, .32, .055), (-.055, .30, .07), (-.04, .16, .10), (.04, .16, .10)]) * h, [(0, 1, 2, 3, 4), (5, 0, 4), (1, 6, 2), (6, 5, 4, 3, 2)], 'pena', False)]
    P.perna += [ponta([(0, 0, .0), (0, .02, -.40), (0, .01, -.62), (0, 0, -.70)], [(.11, .11)] * 4, 'pena')] if False else [cone((0, -.36, -.02), (0, -.66, .0), .135, .080, 'pena', 18), elip((0, -.730, .045), (.092, .050, .13), 'pele_e', 16)]
    for x in (-1, 0, 1):
        P.perna += [ponta([(x * .040, -.06, -.735), (x * .085, -.19, -.755), (x * .110, -.275, -.775), (x * .118, -.315, -.785)], [(.050, .040), (.044, .030), (.034, .022), (.010, .008)], 'pele_e', 12), ponta([(x * .118, -.300, -.778), (x * .124, -.345, -.790)], [(.016, .012), (.002, .002)], 'preto', 8)]
    for L in (P.braco_d, P.braco_e):
        s = 1 if L is P.braco_e else -1; c, k = 14, 10; A = []
        for i in range(c + 1):
            u = i / c; l = .105 * (1 - u) ** .6 + .062 * math.sin(PI * min(1, u * 1.1)) + .02; e = .032 * (1 - u) + .010; A += [(math.sin(2 * PI * j / k) * e - s * .05 * u * u, -math.cos(2 * PI * j / k) * l * .9 + .03 * u, -.62 * u) for j in range(k)]
        L += [mal('asa', np.array(A), [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j)[::-1] for i in range(c) for j in range(k)], 'pena')]; C = corpo('male'); X, W, J = C['X'], C['W'], C['J']; g = np.where(W[:, 2:8].sum(1) > .4, C['braco'] - 1.60, -1); m = X[:, 0] > 0; V, F, w = pano(C, np.where(m, g, -1), .016, 3, 0, 1, 0); V = (V - J['punho', 0]) * 1.75; d = J['punho', 0] - J['cotovelo', 0]
        from corpos import entre
        V = V @ entre(d, np.array([0, 0, -1.0])).T; a = rz(PI / 2)[:3, :3]; V = V * [s, 1, 1] + [0, 0, -.60]; L += [mal('luva', V, F if s > 0 else [f[::-1] for f in F], 'luva'), giro([(.088, -.05), (.104, -.035), (.108, .02), (.090, .035)], 'y', (0, -.585, 0), 'time', 24, tampa=False)]
    P.ombro, P.quadril = (.325, 1.20, .02), (.155, .80, 0); return P


def materiais():
    material('time', '#ffffff', 0, .72, 0, 1); material('time_metal', '#ffffff', .35, .32, 0, 1); material('luz_time', '#ffffff', 0, .4, .55, 1); material('pele', '#a96f4b', 0, .52); material('pele_e', '#4a3a33', 0, .6); material('labio', '#94503f', 0, .45); material('pelo', '#1c120c', 0, .75); material('barba', '#6a4632', 0, .8)
    material('preto', '#15161a', 0, .62); material('branco', '#eceae4', 0, .55); material('bronze', '#94673a', .95, .36); material('ouro', '#c9973f', 1, .26); material('aco', '#aeb5bd', .95, .32); material('couro', '#4a2a17', 0, .62); material('luva', '#e8e4da', 0, .7); material('olho', '#e9e4dc', 0, .15); material('iris', '#4a2c18', 0, .15); material('pupila', '#050506', 0, .08)
    material('cinza', '#7c838b', .2, .5); material('escuro', '#23272e', .3, .5); material('laranja', '#e8741c', 0, .45); material('pena', '#14181f', 0, .50); material('barriga', '#f1f1ee', 0, .7); material('dourado', '#f0a51e', 0, .6); material('creme', '#f4e3b0', 0, .7); material('bico', '#1a1a1c', 0, .35); material('olho_p', '#3a2a1c', 0, .15); material('visor', '#e2982f', 1, .07); material('sola', '#2a2d33', 0, .8); material('tela', '#05090e', .2, .08); material('ciano', '#7df3ff', 0, .3, .8)
    [kit._mat(m) for m in MATERIAIS]


GOLEIROS = dict(gladiador=gladiador, goleiro=goleiro, robo=robo, pinguim=pinguim, astronauta=astronauta)


def oclusao_cor(d, ao):
    d['ao'] = ao


def main(quais, arq):
    g, meta = Glb(), {}
    for nome in quais:
        t0 = time.time(); limpa(); materiais(); b = GOLEIROS[nome](); partes = {k: solda(coleta(v)) for k, v in b.partes.items()}; (ox, oy, oz), (qx, qy, qz) = b.pivos(); L = dict(tronco=[(1, 0, 0, 0)], braco_d=[(1, -ox, oy, oz)], braco_e=[(1, ox, oy, oz)], perna=[(1, qx, qy, qz), (-1, qx, qy, qz)])
        def lugar(k, i, P):
            s, x, y, z = L[k][i]; q = P @ giro_parte(k).T.astype('f4') + np.array([x, y, z], 'f4'); return q * np.array([s, 1, 1], 'f4')
        tudo = [{'pos': lugar(k, i, partes[k]['pos']), 'idx': partes[k]['idx']} for k in L for i in range(len(L[k]))]; nv = nt = 0
        for k, d in partes.items():
            mundo = dict(d); mundo['pos'] = lugar(k, 0, d['pos']); mundo['nor'] = d['nor'] @ giro_parte(k).T.astype('f4'); d['ao'] = oclusao(mundo, tudo, 48, .5, chao=False, forca=.9); d['pos'] = d['pos'] * TAM; a, c = g.peca(nome + '_' + k, d); nv += a; nt += c
        meta[nome] = dict(ombro=[ox * TAM, oy * TAM, oz * TAM], quadril=[qx * TAM, qy * TAM, qz * TAM]); print(f'{nome}: {nv} vertices, {nt} triangulos, {time.time() - t0:.1f}s', flush=True)
    g.grava(arq, meta); print(arq, os.path.getsize(arq) // 1024, 'KB')


if __name__ == '__main__':
    main(sys.argv[1:] or list(GOLEIROS), os.environ.get('SAIDA') or os.path.join(RAIZ, 'modelos', 'goleiros.json'))
