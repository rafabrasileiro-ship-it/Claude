# Os cinco estádios do Autobol. Gera src/main/assets/modelos/estadio_<id>.json
#   python arte/estadios.py coliseu [maracana ...] [--rapido]
#
# Cada estádio sai com: a construção (uma peça só, com cor e luz do sol/céu por vértice), as placas (textura colorida),
# o mapa de luz do chão e a posição de cada torcedor.

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_estadio import *  # noqa
import kit_estadio

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets')
RAPIDO = '--rapido' in sys.argv
GW, GH, GD = 7.4, 5.6, 6.0                       # gol: meia largura, altura, profundidade (iguais aos do jogo)
MEDIDAS = dict(coliseu=(35, 50, 23), maracana=(34, 50, 11), toquio=(34, 50, 14), antartida=(34, 50, 17), lua=(35, 51, 20))


class Obra:
    """Um estádio em construção."""

    def __init__(self, id, semente=7):
        self.id = id
        self.W, self.L, self.rc = MEDIDAS[id]
        self.c = Contorno(self.W, self.L, self.rc)
        self.T = self.c.total()
        self.A = Acervo()                         # construção (faz sombra)
        self.longe = Acervo()                     # paisagem de fundo
        self.lug = []                             # torcida
        self.quadros = []                         # placas: (p, n, uv) já em triângulos
        self.rng = np.random.default_rng(semente)
        self.extras = {}

    def lados(self, meio):
        """Trechos do contorno sem as aberturas dos gols (meia largura `meio`)."""
        return [(meio, self.T / 2 - meio), (self.T / 2 + meio, self.T - meio)]

    def quadro(self, s, d, y, larg, alt, uv, frente=.0, dobra=True, inclina=0.0):
        """Placa retangular em pé no contorno. uv = (u0, v0, u1, v1) no atlas, com v de cima para baixo."""
        n = max(1, int(larg / 1.6)) if dobra else 1
        ns = 2 if dobra else 2
        P, N, U = [], [], []
        u0, v0, u1, v1 = uv
        xs = np.linspace(-larg / 2, larg / 2, n + 1); ys = np.linspace(0, 1, ns)
        G = np.zeros((n + 1, ns, 3)); GN = np.zeros_like(G); GU = np.zeros((n + 1, ns, 2))
        for j, t in enumerate(ys):
            if dobra:
                x, z, nx, nz = self.c.ponto(s + xs, d - frente + inclina * t, 0.0)
            else:
                x0, z0, a, b = (float(v) for v in self.c.ponto(s, d - frente + inclina * t, 0.0))
                x, z, nx, nz = x0 - b * xs, z0 + a * xs, np.full(n + 1, a), np.full(n + 1, b)
            G[:, j] = np.stack([x, np.full(n + 1, y + alt * t), z], 1); GN[:, j] = np.stack([-nx, np.zeros(n + 1), -nz], 1)
            GU[:, j] = np.stack([u0 + (u1 - u0) * (np.arange(n + 1) / n), np.full(n + 1, v1 + (v0 - v1) * t)], 1)
        B = Acervo(); material('_q', '#ffffff'); B.grade(G, GN, GU, '_q')
        self.quadros.append((B.p[0], B.n[0], B.u[0]))

    def termina(self, sol, ceu, emi=6.0, amostras=96, forca_luz=1.0, vela=None):
        t0 = time.time()
        spp = 16 if RAPIDO else amostras
        d = self.A.fim()
        geos = [d]
        chao = self.chao_ciclos()
        geos.append(chao)
        L = np.concatenate(self.lug) if self.lug else np.zeros((0, 6))
        P, N = sondas_de(d)
        cp, cn, cm = chao_sondas(self.W, self.L, GD, .8 if RAPIDO else .4)
        lp = L[:, :3] + np.array([0, .8, 0]); ln = np.stack([-L[:, 3], np.full(len(L), .8), -L[:, 4]], 1)
        if self.quadros:
            qp = np.concatenate([q[0] for q in self.quadros]); qn = np.concatenate([q[1] for q in self.quadros]); qu = np.concatenate([q[2] for q in self.quadros])
            m = qp.reshape(-1, 3, 3).mean(1).repeat(3, 0)
            qs = qp + (m - qp) * .2 + qn * .06
        else:
            qp = qn = qs = np.zeros((0, 3)); qu = np.zeros((0, 2))
        fp, fn = (np.zeros((0, 3)),) * 2
        dl = None
        if self.longe.p:
            dl = self.longe.fim(); fp, fn = sondas_de(dl)
        tam = [len(P), len(cp), len(lp), len(qs), len(fp)]
        todos = np.concatenate([P, cp, lp, qs, fp]).astype('f4'); normais = np.concatenate([N, cn, ln, qn, fn]).astype('f4')
        geos2 = geos + ([dl] if dl is not None else [])
        luz, vis, so = assa(geos2, (todos, normais), sol, ceu, emi, spp, 8 if RAPIDO else 24)
        luz = luz * forca_luz; so = so * forca_luz
        c = np.cumsum([0] + tam)
        parte = [slice(c[i], c[i + 1]) for i in range(5)]
        lf = luz[parte[0]]
        if vela:                                  # pano: o sol que bate em cima acende por baixo
            for nome, quanto in vela.items():
                i = d['nomes'].index(nome); k = np.where(d['m'] == i)[0]
                arv = BVHTree
                from mathutils.kdtree import KDTree
                kd = KDTree(len(k))
                for a, j in enumerate(k):
                    kd.insert(Vector(d['p'][j]), a)
                kd.balance()
                viz = [max((v[1] for v in kd.find_range(Vector(d['p'][j]), .12)), key=lambda q: so[k[q]].max(), default=a) for a, j in enumerate(k)]
                lf[k] = np.maximum(lf[k], lf[k] * .5 + luz[parte[0]][k[np.array(viz)]] * quanto)
        g = GlbEstadio()
        nv, nt = g.fixo('fixo', d, lf)
        if dl is not None:
            a, b = g.fixo('longe', dl, luz[parte[4]]); nv += a; nt += b
        if len(qp):
            sold = np.concatenate([np.round(qp, 3), np.round(qn, 2), np.round(qu, 4)], 1)
            _, prim, inv = np.unique(sold, axis=0, return_index=True, return_inverse=True)
            g.placas('placas', qp[prim], qn[prim], qu[prim], inv.reshape(-1), luz[parte[3]][prim])
        lc, vc, sc = luz[parte[1]], vis[parte[1]], so[parte[1]]
        ind = np.maximum(lc - sc, 0)
        h, w = cm['h'], cm['w']
        img = np.concatenate([cod_luz(ind), np.round(vc * 255).astype('u1')[:, None]], 1).reshape(h, w, 4)
        g.mapa('luz_chao', self.alisa(img), dict(x0=cm['x0'], z0=cm['z0']))
        if len(L):
            dados = np.concatenate([cod_luz(luz[parte[2]]), (L[:, 5] % 8 * 32 + self.rng.integers(0, 32, len(L))).astype('u1')[:, None]], 1)
            g.pontos('torcida', L[:, :3], dados)
        ex = dict(luz_max=LUZ_MAX, uv=GlbEstadio.UV, sol=None if not sol else dict(dir=[float(x) for x in Vector(sol['dir']).normalized()],
                  cor=[float(x) for x in _lin(sol['cor']) * sol['forca'] * forca_luz]), **self.extras)
        os.makedirs(os.path.join(RAIZ, 'modelos'), exist_ok=True)
        arq = os.path.join(RAIZ, 'modelos', f'estadio_{self.id}.json')
        g.grava(arq, ex)
        print(f'{self.id}: {nv} vertices, {nt} triangulos, {len(L)} torcedores, {os.path.getsize(arq) // 1024} KB, {time.time() - t0:.0f}s', flush=True)

    @staticmethod
    def alisa(img):
        """Tira o chiado da luz indireta do chão (média 3x3), sem borrar a sombra do sol."""
        a = img.astype('f4'); b = np.pad(a[:, :, :3], ((1, 1), (1, 1), (0, 0)), 'edge')
        s = sum(b[1 + i:b.shape[0] - 1 + i, 1 + j:b.shape[1] - 1 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9
        a[:, :, :3] = s
        return np.round(a).astype('u1')

    def chao_ciclos(self):
        """Chão grandão que rebate a cor certa nas paredes."""
        B = Acervo()
        w, l = self.W + 1, self.L + GD + 1
        B.solto([(-w, 0, -l), (-w, 0, l), (w, 0, l), (-w, 0, -l), (w, 0, l), (w, 0, -l)], [(0, 1, 0)] * 6, [(0, 0)] * 6, 'chao')
        return B.fim()


def quadro_uv(q):
    """Posição do quadro q (0 a 7) no atlas de placas."""
    return (q % 4 / 4 + .001, (q // 4) * .25 + .002, (q % 4 + 1) / 4 - .001, (q // 4 + 1) * .25 - .002)


def _lin(c):
    return kit_estadio._linear(c)


def pega(*obs):
    d = colhe(list(obs))
    for o in obs:
        bpy.data.objects.remove(o)
    return d


# ================================================================== COLISEU
def coliseu():
    limpa()
    mat('chao', '#c9a06a')
    mat('travertino', '#d8c5a0', 0, .75); mat('travertino_esc', '#b89e78', 0, .8); mat('pedra', '#c6ae88', 0, .9)
    mat('marmore', '#ece4d4', 1, .5, brilho=.12); mat('marmore_cinza', '#c9c2b4', 1, .6); mat('porfiro', '#7a2f38', 1, .5, brilho=.15)
    mat('sombra', '#4a3524', 0, .6); mat('fundo', '#2b1c12'); mat('madeira', '#6d4527', 2, .6); mat('ferro_v', '#3b2f26')
    mat('ouro', '#e0a637', brilho=.6); mat('bronze', '#8a5a2c', brilho=.35)
    mat('vela_c', '#f0e2c0', 2, .25); mat('vela_v', '#b2202a', 2, .25)
    mat('assento1', '#ddcdaf', 0, .6); mat('assento2', '#cbb48c', 0, .7); mat('degrau', '#a98f69', 0, .6)
    mat('folha', '#3c5a2c', 2, .8); mat('folha2', '#4d6b33', 2, .8); mat('tronco', '#5b4632'); mat('morro', '#7d7a4e'); mat('casa', '#d9b88a'); mat('telha', '#b5613c')
    mat('brasa', '#ff9a3a', emi=.5)
    O = Obra('coliseu'); A, c, T = O.A, O.c, O.T
    G = 10.4                                       # meia largura do portal
    lados = O.lados(G)
    # ---- pódio de mármore com cornija, corrimão de bronze
    per = [(0, 0), (0, .42), (.10, .52), (.10, 2.45), (-.02, 2.56), (-.14, 2.72), (-.14, 2.95), (.95, 2.95)]
    for f in lados:
        A.varre(c, per, ['marmore_cinza', 'marmore', 'marmore', 'marmore', 'marmore', 'marmore', 'travertino'], faixa=f, passo=(3.2, 2.4))
        for y in (3.45, 3.85):
            A.varre(c, [(.42, y - .035), (.38, y), (.42, y + .035), (.46, y), (.42, y - .035)], 'bronze', faixa=f, passo=(6, 3))
    # pilastras de pórfiro, tochas, panos (placas)
    nb = 26
    pil = junta(pega(caixa(0, 1.45, .06, .62, 2.0, .26, 'porfiro', .03), caixa(0, .28, .08, .78, .5, .34, 'marmore_cinza', .03), caixa(0, 2.6, .10, .80, .26, .40, 'marmore', .04)))
    haste = pega(cilindro((0, 3.4, 0), .035, .9, 'y', 'bronze', 6))
    pira = pega(giro([(.05, 3.0), (.09, 3.05), (.05, 3.2), (.06, 3.9), (.16, 4.0), (.42, 4.25), (.46, 4.38), (.40, 4.38), (.30, 4.28), (.01, 4.26)], 'y', (0, 0, 0),
                     ['bronze'] * 7 + ['brasa'] * 2, 12, tampa=False))
    tochas = []
    for k, f in enumerate(lados):
        passo = (f[1] - f[0]) / nb
        for i in range(nb + 1):
            s = f[0] + i * passo
            A.modulo(pil, c, s, .1, 0)
            if i % 2 == 1:
                A.modulo(pira, c, s, .35, 0)
                x, z, _, _ = c.ponto(s, .35); tochas.append([round(float(x), 2), 4.35, round(float(z), 2)])
            else:
                A.modulo(haste, c, s, .42, 0)
            if i < nb:
                q = (i + k * 3) % 8
                O.quadro(s + passo / 2, .06, .56, 3.76, 1.88, quadro_uv(q))
    O.extras['tochas'] = tochas
    # ---- primeira arquibancada
    corr = [f[0] + (f[1] - f[0]) * (i + .5) / 9 for f in lados for i in range(9)]
    d, y = arquibancada(A, c, 1.75, 2.95, 7, .95, .50, 'travertino_esc', 'assento1', lados, O.lug, corr, .84, 'degrau', O.rng, 1.5, 0)
    # muro com portinhas em arco (vomitórios)
    vao = arco(3.0, 2.3, 1.5, 1.05, 1.6, 'travertino', 'sombra', 'fundo', 8, 'marmore', .06, .22)
    cheio = [(0, 0), (0, 2.3)]
    tudo = [(0, T)]
    porta = sorted(corr)
    ini = 0.0
    for s in porta + [None]:
        fim = s - 1.5 / c.escala(s, d) if s is not None else T
        A.varre(c, [(d, y), (d, y + 2.3)], 'travertino', faixa=(ini, fim), passo=(3, 2.4), sub=1.2)
        if s is not None:
            A.modulo(vao, c, s, d, None, y)
            ini = s + 1.5 / c.escala(s, d)
    A.varre(c, [(d, y + 2.3), (d - .16, y + 2.42), (d - .16, y + 2.6), (d + .75, y + 2.6)], ['marmore', 'marmore', 'travertino'], passo=(4, 2.6))
    d, y = d + .75, y + 2.6
    # ---- segunda arquibancada
    corr2 = [T * (i + .5) / 22 for i in range(22)]
    d, y = arquibancada(A, c, d, y, 8, .95, .60, 'travertino_esc', 'assento2', tudo, O.lug, corr2, .90, 'degrau', O.rng, 1.5, 1)
    y2, d2 = y, d
    # ---- grande arcada: inteira de um lado, em ruína do outro
    inteiro = lambda s: ((s + T / 2) % T - T / 2)   # -T/2..T/2, 0 = fundo do campo
    nA = 74
    larg = c.total(d + .4) / nA
    arc = arco(larg, 5.1, larg * .60, 2.7, 2.4, 'travertino', 'sombra', 'fundo', 12, 'marmore', .10, .30)
    col = pega(coluna(5.1, .30, 'marmore', 10))
    dA = d + 1.3
    A.varre(c, [(d, y), (dA, y)], 'travertino', passo=(4, 2.6))
    ent = [(dA, y + 5.1), (dA - .55, y + 5.1), (dA - .55, y + 5.35), (dA - .62, y + 5.4), (dA - .62, y + 5.85), (dA - .85, y + 6.05), (dA - .85, y + 6.25), (dA + .3, y + 6.25)]
    ment = ['marmore', 'marmore', 'marmore', 'travertino', 'marmore', 'marmore', 'travertino']
    alto = {}
    for i in range(nA):
        s = c.total(dA) * i / nA; sb = inteiro(s / c.total(dA) * T)
        # altura da ruína: 2 = completo com ático, 1 = só arcada, 0 = caiu
        if -118 < sb < 34:
            h = 2
        elif sb < 56 or sb < -104:
            h = 1
        else:
            h = 1 if (O.rng.random() < .22 and sb < 96) else 0
        alto[i] = h
        if h >= 1:
            A.modulo(arc, c, s, dA, dA, y)
            A.modulo(col, c, s + larg / 2, dA - .30, dA, y)
            if alto.get(i - 1, 0) < 1 or i == 0:
                A.modulo(col, c, s - larg / 2, dA - .30, dA, y)
            f = (c.total(dA) * (i - .5) / nA, c.total(dA) * (i + .5) / nA)
            A.varre(c, ent, ment, s=np.linspace(f[0], f[1], 3), ref=dA)
    y3 = y + 6.25
    # tijolo quebrado onde a arcada caiu
    for i in range(nA):
        if alto[i] == 0:
            s = c.total(dA) * i / nA
            viz = max(alto[(i - 1) % nA], alto[(i + 1) % nA])
            for k in range(3):
                h = max(.25, O.rng.uniform(.2, 1.5) + (O.rng.uniform(.8, 2.6) if viz else 0)); lx = larg / 3
                b = pega(caixa(0, h / 2, -.5, lx * 1.02, h, 1.3, 'pedra', .06, 1, afina=(O.rng.uniform(.6, 1), .85)))
                A.modulo(b, c, s + (k - 1) * lx, dA, dA, y)
    # ---- ático com janelas, cornija, mastros e velas
    larg3 = larg
    atico = pega(caixa(0, 2.3, -.45, larg3 * 1.004, 4.6, .9, 'travertino'), caixa(0, 2.35, .03, 1.25, 1.5, .12, 'fundo'), caixa(0, 3.2, .06, 1.6, .16, .2, 'marmore'),
                 caixa(0, 1.5, .06, 1.6, .16, .2, 'marmore'), caixa(larg3 / 2, 2.2, .06, .55, 4.4, .24, 'marmore', .03), caixa(0, 4.75, .12, larg3 * 1.004, .36, .75, 'marmore', .05))
    mastro = pega(cilindro((0, 4.2, 0), .11, 8.4, 'y', 'madeira', 8, r2=.07), cilindro((0, 8.45, 0), .14, .16, 'y', 'ouro', 8))
    dT = dA - .25
    for i in range(nA):
        s = c.total(dA) * i / nA
        if alto[i] == 2:
            A.modulo(atico, c, s, dT, dA, y3)
            A.modulo(mastro, c, s + larg / 2, dT - .35, dA, y3 + .2, dobra=False)
        elif alto[(i - 1) % nA] == 2 or alto[(i + 1) % nA] == 2:   # ponta quebrada em degraus
            lado = 1 if alto[(i - 1) % nA] == 2 else -1
            for k, h in enumerate((4.0, 2.7, 1.2)):
                A.modulo(pega(caixa(lado * (k - 1) * larg / 3, h / 2, -.45, larg / 3 * 1.02, h, .9, 'pedra', .07, 1, afina=(.9, .9))), c, s, dT, dA, y3)
    # velas: tiras listradas esticadas dos mastros para dentro
    for i in range(nA):
        j = (i + 1) % nA
        if alto[i] == 2 and alto[j] == 2:
            s0 = c.total(dA) * (i + .5) / nA
            n1, n2 = 6, 8
            G1 = np.zeros((n1 + 1, n2 + 1, 3)); N1 = np.zeros_like(G1); U1 = np.zeros((n1 + 1, n2 + 1, 2))
            for a in range(n1 + 1):
                for b in range(n2 + 1):
                    ta, tb = a / n1, b / n2
                    dist = dT - .5 - tb * 9.5
                    yy = y3 + 8.0 - tb * 4.6 - math.sin(tb * PI) * .9 - math.sin(ta * PI) * (.35 + .5 * tb)
                    if b == n2:
                        yy -= .25 + .22 * math.cos(ta * 6 * PI)
                    x, z, nx, nz = (float(v) for v in c.ponto(s0 + (ta) * larg, dist, dA))
                    G1[a, b] = (x, yy, z); N1[a, b] = (0, 1, 0); U1[a, b] = (ta * larg, tb * 9.5)
            du, dv = np.gradient(G1, axis=0), np.gradient(G1, axis=1)
            nn = np.cross(du, dv); nn /= np.linalg.norm(nn, axis=2, keepdims=True); nn *= np.sign(nn[:, :, 1:2])
            m = 'vela_v' if i % 2 else 'vela_c'
            A.grade(G1, nn, U1, m); A.grade(G1 - nn * .03, -nn, U1, m)
    # ---- portais dos gols: arco do triunfo
    portal(O, G, d_fim=1.75 + 7 * .95, y_topo=2.95 + 7 * .5 + 2.6)
    # ---- fora do anel: pinheiros de Roma, ciprestes, cúpula e aqueduto
    paisagem_roma(O)
    O.termina(dict(dir=(.72, .56, .50), cor='#ffd2a0', forca=3.0, angulo=2.2), ('#7fa6d8', '#f2c9a0', 1.05), emi=5, vela=dict(vela_c=.55, vela_v=.45))


def portal(O, G, d_fim, y_topo):
    """Moldura do gol no Coliseu: colunas, entablamento com inscrição, placar em cima e estátua dourada."""
    A, c, T = O.A, O.c, O.T
    vx, vy = GW + .95, GH + .75
    B = []
    # frente: dois pilares e a verga
    for s in (1, -1):
        w = G - vx
        B += [caixa(s * (vx + w / 2), vy / 2, -d_fim / 2 - .05, w, vy, d_fim + .1, 'travertino')]
    B += [caixa(0, vy + .65, -d_fim / 2 - .05, 2 * G, 1.3, d_fim + .1, 'travertino')]
    B += [caixa(0, vy + .18, .04, 2 * G + .3, .36, .5, 'marmore', .05), caixa(0, vy + 1.32, .10, 2 * G + .5, .30, .7, 'marmore', .06)]
    B += [caixa(0, vy / 2, -GD - 1.0, 2 * vx, vy, .3, 'sombra')]
    B += [caixa(0, vy + .005, -d_fim / 2, 2 * vx, .02, d_fim, 'sombra')]
    B += [caixa(s * (vx + .005), vy / 2, -d_fim / 2 - .1, .02, vy, d_fim, 'porfiro') for s in (1, -1)]
    # ático do placar
    yA = vy + 1.45
    B += [caixa(0, yA + 1.35, -2.0, 13.2, 2.7, 3.2, 'travertino', .05), caixa(0, yA + 2.78, -1.95, 13.9, .32, 3.7, 'marmore', .06), caixa(0, yA + .12, -1.95, 13.7, .24, 3.5, 'marmore', .05)]
    B += [caixa(s * 5.9, yA + 1.4, -.36, .7, 2.4, .16, 'porfiro', .03) for s in (1, -1)]
    B += [caixa(0, yA + 3.3, -2.0, 5.4, .75, 2.9, 'marmore', .05), caixa(0, yA + 3.75, -2.0, 5.8, .18, 3.2, 'marmore', .04)]
    for s in (1, -1):                              # leões/urnas de bronze nas pontas
        B += [caixa(s * 9.1, yA + .35, -1.2, 1.9, .7, 1.9, 'marmore', .06), giro([(.30, 0), (.42, .10), (.22, .25), (.30, .45), (.78, .95), (.86, 1.30), (.60, 1.45), (.72, 1.62), (.60, 1.66), (.01, 1.6)], 'y', (s * 9.1, yA + .7, -1.2), 'bronze', 14, tampa=False)]
    corpo = pega(*B)
    colu = pega(coluna(vy, .40, 'marmore', 14))
    fuste = pega(giro([(.62, 0), (.62, .3)], 'y', (0, 0, 0), 'marmore_cinza', 14))
    est = estatua_carro()
    for k, s0 in enumerate((0, T / 2)):
        A.modulo(corpo, c, s0, 0.0, dobra=False)
        for x in (vx + .42, G - .42):
            for s in (1, -1):
                A.modulo(colu, c, s0 + s * x, .10, dobra=False)
        A.modulo(est, c, s0, 2.0, 0.0, yA + 3.84, esc=1.12, dobra=False)
        # inscrição e placar
        O.quadro(s0, 0, vy + .42, 14.6, .74, (0, .5, 1, .5 + 104 / 1024), frente=.02, dobra=False)
    O.extras['placar'] = [dict(x=0, y=yA + 1.42, z=-(O.L + .30), larg=10.6, alt=2.1, giro=0), dict(x=0, y=yA + 1.42, z=O.L + .30, larg=10.6, alt=2.1, giro=PI)]


_est = []


def estatua_carro():
    """O Besouro, dourado, em cima do portal (bem simplificado)."""
    if _est:
        return _est[0]
    import carros
    p, ex, info = carros.besouro()
    obs = [o for o in p]
    for o in obs:
        for v in range(len(o.data.materials)):
            o.data.materials[v] = kit._mat('ouro')
    for o in obs:
        if len(o.data.polygons) > 500:
            aplica(o, 'DECIMATE', ratio=.10)
        elif len(o.data.polygons) > 60:
            aplica(o, 'DECIMATE', ratio=.5)
        suaviza(o, 40)
    for (x, y, z, r, l) in info['rodas']:
        obs += par(cilindro((x, y, z), r, l, 'x', 'ouro', 14, b=.05))
    for v in ex.values():
        for o in v:
            bpy.data.objects.remove(o)
    d = pega(*obs)
    c, s = math.cos(.5), math.sin(.5)
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    d['p'] = d['p'] @ R.T; d['n'] = d['n'] @ R.T
    _est.append(d)
    return d


def pinheiro(rng, h=16, r=5):
    """Pinheiro-manso: tronco fino e copa em guarda-chuva."""
    obs = [tubo([(0, 0, 0), (rng.uniform(-.4, .4), h * .5, rng.uniform(-.4, .4)), (0, h * .86, 0)], .28, 'tronco', 6)]
    for k in range(6):
        a = k * 2 * PI / 6 + rng.uniform(-.3, .3)
        obs.append(tubo([(0, h * .72, 0), (math.cos(a) * r * .55, h * .88, math.sin(a) * r * .55)], .12, 'tronco', 4))
    for k in range(9):
        a, q = k * 2.4, math.sqrt(k / 9) * r * .72
        rr = r * rng.uniform(.38, .55)
        obs.append(bolota((math.cos(a) * q, h * .93 + rng.uniform(-.2, .5) - q * .10, math.sin(a) * q), (rr, rr * .46, rr), 'folha' if k % 2 else 'folha2', rng))
    return pega(*obs)


def bolota(c, r, m, rng, n=2, ruido=.10):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=n, radius=1)
    vs = [(c[0] + v.co.x * r[0] * (1 + rng.uniform(-ruido, ruido)), c[1] + v.co.z * r[1] * (1 + rng.uniform(-ruido, ruido)), c[2] + v.co.y * r[2] * (1 + rng.uniform(-ruido, ruido))) for v in bm.verts]
    fs = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return malha(vs, fs, m)


def cipreste(rng, h=13):
    return pega(cilindro((0, .8, 0), .22, 1.6, 'y', 'tronco', 6), giro([(.3, .8), (1.15, h * .22), (1.25, h * .4), (.9, h * .7), (.35, h * .92), (.02, h)], 'y', (0, 0, 0), 'folha', 9, tampa=False))


def paisagem_roma(O):
    rng, F = O.rng, O.longe
    ps = [pinheiro(rng, h, r) for h, r in ((22, 6.5), (25, 7.5), (20, 6))]
    cs = [cipreste(rng, h) for h in (19, 23)]
    T = O.T
    for i, s in enumerate(np.linspace(62, 146, 9)):
        F.modulo(ps[i % 3], O.c, float(s) + rng.uniform(-3, 3), 24 + rng.uniform(0, 7), 0.0, -1.0, dobra=False)
    for i, s in enumerate(np.linspace(58, 150, 12)):
        F.modulo(cs[i % 2], O.c, float(s) + rng.uniform(-3, 3), 23 + rng.uniform(0, 3), 0.0, -1.0, dobra=False)
    # colinas com casario, uma cúpula e um aqueduto ao longe
    def morro(cx, cz, rx, rz, h, m='morro'):
        n = 14
        G = np.zeros((n + 1, 25, 3))
        for i in range(n + 1):
            for j in range(25):
                q, a = i / n, j / 24 * 2 * PI
                G[i, j] = (cx + math.cos(a) * rx * q, h * (math.cos(q * PI) * .5 + .5) * (1 + .12 * math.sin(a * 5 + cx)) - 2, cz + math.sin(a) * rz * q)
        N = np.zeros_like(G); N[..., 1] = 1
        du, dv = np.gradient(G, axis=0), np.gradient(G, axis=1); nn = np.cross(dv, du); k = np.linalg.norm(nn, axis=2, keepdims=True); nn = np.where(k > 1e-6, nn / np.maximum(k, 1e-6), N); nn *= np.where(nn[..., 1:2] < 0, -1, 1)
        F.grade(G, nn, G[..., [0, 2]], m)
        return lambda x, z: h * (math.cos(min(1, math.hypot((x - cx) / rx, (z - cz) / rz)) * PI) * .5 + .5) - 2
    casa = [pega(caixa(0, h / 2, 0, w, h, w * .8, 'casa'), caixa(0, h + .5, 0, w * 1.1, 1.0, w * .9, 'telha', afina=(.75, .05))) for w, h in ((9, 8), (12, 11), (7, 14))]
    for cx, cz, rx, rz, h in ((210, -120, 120, 90, 34), (240, 60, 120, 110, 40), (120, -250, 150, 70, 30), (-160, -260, 150, 80, 34), (200, 190, 120, 80, 30)):
        f = morro(cx, cz, rx, rz, h)
        for _ in range(22):
            a, q = rng.uniform(0, 2 * PI), rng.uniform(0, .85)
            x, z = cx + math.cos(a) * rx * q, cz + math.sin(a) * rz * q
            F.poe(casa[rng.integers(3)], (x, f(x, z) - 1, z), rng.uniform(0, PI))
            if rng.random() < .5:
                F.poe(cs[0], (x + 9, f(x + 9, z) - 1, z + 4), 0, .8)
    cup = pega(caixa(0, 14, 0, 46, 28, 40, 'casa', .4), cilindro((0, 33, 0), 15, 12, 'y', 'marmore', 24), giro([(15.5, 39), (15, 44), (12.8, 51), (8.6, 57), (3, 60.5), (3, 64), (1.6, 66), (.02, 70)], 'y', (0, 0, 0), 'marmore_cinza', 24, tampa=False),
               *[cilindro((math.cos(a) * 15.6, 33, math.sin(a) * 15.6), .8, 11, 'y', 'marmore', 6) for a in np.linspace(0, 2 * PI, 17)[:-1]])
    F.poe(cup, (150, 8, -150), .6, .8)
    aq = arco(9, 13, 6.2, 8.2, 3, 'pedra', 'sombra', None, 8)
    for i in range(16):
        x, z = 60 + i * 8.6, -210 + i * 7
        F.poe(aq, (x, 14, z), -.68, 1.0)


# ================================================================== peças comuns aos estádios modernos
def roda(ob, rx=0.0, ry=0.0, rz=0.0, c=(0, 0, 0)):
    """Gira uma peça em torno do ponto c (eixos do jogo, em radianos, na ordem x, y, z)."""
    me = ob.data; v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    p = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1) - c
    (a, b), (d, e), (f, g) = ((math.cos(t), math.sin(t)) for t in (rx, ry, rz))
    R = np.array([[f, -g, 0], [g, f, 0], [0, 0, 1]]) @ np.array([[d, 0, e], [0, 1, 0], [-e, 0, d]]) @ np.array([[1, 0, 0], [0, a, -b], [0, b, a]])
    p = p @ R.T + c
    me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype('f4').reshape(-1)); me.update()
    return ob


def quads(A, lista, m):
    """Quadriláteros soltos: cada item é (4 pontos, normal)."""
    for q, n in lista:
        p = np.array([q[0], q[1], q[2], q[0], q[2], q[3]], 'f4'); n = np.asarray(n, 'f4')
        if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), n) < 0:
            p = p[[0, 2, 1, 3, 5, 4]]
        N = np.tile(n / np.linalg.norm(n), (6, 1))
        A.solto(p, N, uv_caixa(p, N), m)


def entalhe(O, G, d_fundo, perfil, m_lado, m_fundo, y_fundo, m_chao=None):
    """Recorte da arquibancada onde fica o gol: dois lados em degraus e a parede do fundo."""
    A, c = O.A, O.c
    for s0 in (0.0, O.T / 2):
        def P(x, d, y):
            X, Z, _, _ = c.ponto(s0 + x, d); return (float(X), y, float(Z))
        _, _, nx, nz = (float(v) for v in c.ponto(s0, 0.0)); tx, tz = -nz, nx
        for l in (1, -1):
            qs = [((P(l * G, a, 0), P(l * G, b, 0), P(l * G, b, yb), P(l * G, a, ya)), (-l * tx, 0, -l * tz)) for (a, ya), (b, yb) in zip(perfil, perfil[1:]) if b > a]
            quads(A, qs, m_lado)
        k = 8
        quads(A, [((P(-G + 2 * G * i / k, d_fundo, 0), P(-G + 2 * G * (i + 1) / k, d_fundo, 0), P(-G + 2 * G * (i + 1) / k, d_fundo, y_fundo), P(-G + 2 * G * i / k, d_fundo, y_fundo)), (-nx, 0, -nz)) for i in range(k)], m_fundo)


def blocos(O, d0, y0, n, piso, degrau, cores, m_piso, faixas, corr, passo=.92, quem=0, vazio=.06, encosto=.34, m_degrau='degrau', larg_corr=1.4, passo_s=(5.0, 2.6), sorteia=None):
    """Arquibancada com cadeiras coloridas: cada bloco entre dois corredores ganha uma cor."""
    A, c = O.A, O.c
    k = 0
    for a, b in faixas:
        cs = [a] + sorted(x for x in corr if a + 1 < x < b - 1) + [b]
        for s0, s1 in zip(cs, cs[1:]):
            m = cores[k % len(cores)] if sorteia is None else sorteia(k, (s0 + s1) / 2); k += 1
            for i in range(n):
                d, y = d0 + i * piso, y0 + i * degrau
                per = [(d, y), (d, y + degrau), (d + piso * .60, y + degrau), (d + piso * .70, y + degrau + encosto), (d + piso, y + degrau + .02)] if encosto else [(d, y), (d, y + degrau), (d + piso, y + degrau)]
                A.varre(c, per, [m_piso, m_piso, m, m_piso] if encosto else [m, m_piso], faixa=(s0, s1), passo=passo_s)
    arquibancada_so_gente(O, d0, y0, n, piso, degrau, faixas, corr, passo, quem, vazio, larg_corr, m_degrau)
    return d0 + n * piso, y0 + n * degrau


def arquibancada_so_gente(O, d0, y0, n, piso, degrau, faixas, corr, passo, quem, vazio, larg_corr, m_degrau):
    A, c, rng = O.A, O.c, O.rng
    for k in range(n):
        d, y = d0 + k * piso, y0 + k * degrau
        ss = lugares(c, d + piso * .5, passo, faixas, corr, larg_corr, rng)
        if vazio:
            ss = ss[rng.random(len(ss)) > vazio]
        x, z, nx, nz = c.ponto(ss, d + piso * .5, 0.0)
        O.lug.append(np.stack([x, np.full(len(ss), y + degrau), z, nx, nz, np.full(len(ss), quem)], 1))
        if m_degrau:
            for q in corr:
                if any(a + 1 < q < b - 1 for a, b in faixas):
                    A.modulo(M_DEGRAU(larg_corr, degrau * .5 + .36, piso * .5, m_degrau), c, q, d + piso * .5, 0.0, y + degrau * .5, dobra=False)
                    A.modulo(M_DEGRAU(larg_corr, degrau * .5 + .36, piso * .5, m_degrau), c, q, d, 0.0, y, dobra=False)


def placas_muro(O, lados, larg, y0, alt, frente=.02, d=0.0, folga=.0, ordem=1):
    """Fileira de placas de propaganda encostadas no muro do campo."""
    for k, (a, b) in enumerate(lados):
        n = int((b - a) / larg); sobra = (b - a) / n
        for i in range(n):
            O.quadro(a + (i + .5) * sobra, d, y0, sobra - folga, alt, quadro_uv((i * ordem + k * 3) % 8), frente=frente)


def fita(O, s0, s1, d, y, alt, v0, v1, comp, ref=0.0, frente=.02):
    """Painel comprido (letreiro corrido) no contorno: repete a faixa v0..v1 do atlas a cada `comp` metros."""
    esc = O.c.total(d) / O.c.total(0) if ref == 0 else 1
    L = (s1 - s0) * esc; n = max(1, round(L / comp)); q = (s1 - s0) / n
    for i in range(n):
        O.quadro(s0 + (i + .5) * q, d, y, q, alt, (0, v0, 1, v1), frente=frente)


def monte(F, cx, cz, rx, rz, h, mats, forma, lados=28, aneis=10, giro_y=0.0, y0=-2.0, rugoso=0.0, rng=None, mancha=.12):
    """Morro ou rochedo: forma(q) dá a altura (0 a 1) do centro para a borda; mats = [(até que altura, material ou lista de tons)] de cima para baixo."""
    c, s = math.cos(giro_y), math.sin(giro_y)
    Q = np.linspace(0, 1, aneis + 1) ** .8
    G = np.zeros((aneis + 1, lados + 1, 3))
    fase = [rng.uniform(0, 6.28) for _ in range(6)] if rng is not None else [0] * 6
    for i, q in enumerate(Q):
        for j in range(lados + 1):
            a = j / lados * 2 * PI
            r = 1 + rugoso * (math.sin(a * 3 + fase[0]) * .5 + math.sin(a * 5 + fase[1] + q * 4) * .3 + math.sin(a * 9 + fase[2] - q * 7) * .2)
            x, z = math.cos(a) * rx * q * r, math.sin(a) * rz * q * r
            G[i, j] = (cx + x * c + z * s, y0 + h * forma(q) * (1 + rugoso * .35 * math.sin(a * 4 + fase[3] + q * 5) * q), cz - x * s + z * c)
    du, dv = np.gradient(G, axis=0), np.gradient(G, axis=1); nn = np.cross(dv, du); k = np.linalg.norm(nn, axis=2, keepdims=True)
    nn = np.where(k > 1e-6, nn / np.maximum(k, 1e-6), np.array([0, 1.0, 0])); nn = np.where(nn[..., 1:2] < 0, -nn, nn)
    M = []
    for i in range(aneis + 1):
        M.append([])
        for j in range(lados + 1):
            # as manchas descem a encosta: mudam pouco com a altura e muito com o ângulo
            a = (j % lados) / lados * 2 * PI
            m1 = math.sin(a * 7 + fase[4] + i * .25) * .45 + math.sin(a * 17 + fase[5] + i * .7) * .35 + math.sin(a * 31 + fase[2] - i * 1.1) * .2
            alt = (G[i, j, 1] - y0) / h + m1 * mancha
            m = next((mm for lim, mm in mats if alt >= lim), mats[-1][1])
            M[-1].append(m[int((m1 * .5 + .5) * len(m) * .999)] if isinstance(m, (list, tuple)) else m)
    F.grade(G, nn, G[..., [0, 2]] * .3, M)               # o uv de 16 bits só alcança 320 m
    return G


def cabo(p0, p1, r, m, n=4, barriga=0.0, k=6):
    pts = [tuple(np.array(p0) + (np.array(p1) - np.array(p0)) * t - np.array([0, barriga * 4 * t * (1 - t), 0])) for t in np.linspace(0, 1, (k if barriga else 1) + 1)]
    return tubo(pts, r, m, n)


def bandeira(F, pos, larg, alt, pinta, giro_y=0.0, nx=30, ny=18, onda=.5, deitada=None, dupla=True):
    """Bandeira ao vento; pinta(u, v) devolve o material de cada quadradinho (u, v de 0 a 1, v para baixo)."""
    c, s = math.cos(giro_y), math.sin(giro_y)
    G = np.zeros((nx + 1, ny + 1, 3))
    for i in range(nx + 1):
        for j in range(ny + 1):
            u, v = i / nx, j / ny
            w = onda * math.sin(u * 7 + v * 1.5) * (.25 + .75 * u)
            if deitada:                            # estendida por cima da arquibancada: v desce os degraus
                x, y, z = (u - .5) * larg, (.5 - v) * alt * deitada[1] + w * .35, -(.5 - v) * alt * deitada[0]
            else:
                x, y, z = u * larg, -v * alt - .08 * alt * u * u, w
            G[i, j] = (pos[0] + x * c + z * s, pos[1] + y, pos[2] - x * s + z * c)
    du, dv = np.gradient(G, axis=0), np.gradient(G, axis=1); nn = np.cross(du, dv); nn /= np.maximum(1e-9, np.linalg.norm(nn, axis=2, keepdims=True))
    if deitada and nn[nx // 2, ny // 2, 1] < 0:
        nn = -nn
    U = np.stack(np.meshgrid(np.arange(nx + 1) * larg / nx, np.arange(ny + 1) * alt / ny, indexing='ij'), -1)
    for i in range(nx):
        j0 = 0
        ms = [pinta((i + .5) / nx, (j + .5) / ny) for j in range(ny)]
        while j0 < ny:                             # junta quadradinhos seguidos da mesma cor
            j1 = j0
            while j1 < ny and ms[j1] == ms[j0]:
                j1 += 1
            sl = (slice(i, i + 2), slice(j0, j1 + 1))
            F.grade(G[sl], nn[sl], U[sl], ms[j0])
            if dupla:
                F.grade(G[sl] - nn[sl] * .03, -nn[sl], U[sl], ms[j0])
            j0 = j1


def brasil(u, v):
    x, y = (u - .5) * 20, (v - .5) * 14
    if math.hypot(x, y) < 3.5:
        return 'b_branco' if abs(y + .9 - (x + 3.2) ** 2 * .02 + .15 * x * 0 - .16 * x) < .42 else 'b_azul'
    return 'b_amarelo' if abs(x) / 8.3 + abs(y) / 5.3 < 1 else 'b_verde'


# ================================================================== MARACANÃ
def maracana():
    limpa()
    mat('chao', '#4f8a2e'); mat('concreto', '#c3c0b6', 0, .6); mat('concreto_esc', '#8b8a84', 0, .7); mat('concreto_cl', '#dcd9ce', 1, .4); mat('degrau', '#b9b6ab', 0, .5)
    mat('cad_a', '#ffcf1d', 2, .3); mat('cad_z', '#1b56c8', 2, .3); mat('cad_b', '#f1f0ea', 2, .3); mat('cad_c', '#59a7e8', 2, .3)
    mat('preto', '#22252b'); mat('branco', '#f2f1ec', brilho=.1); mat('membrana', '#f6f4ec', 2, .15); mat('aco', '#d5d8da', brilho=.35); mat('vidro', '#33475a', brilho=.8); mat('vidro2', '#4b6377', brilho=.8)
    mat('faixa_v', '#0b6b3a'); mat('faixa_a', '#ffdc3c'); mat('luz', '#fff6dc', emi=.7); mat('luz_camarote', '#ffdfae', emi=.16)
    mat('b_verde', '#0a9a3f', 2, .3); mat('b_amarelo', '#ffd91a', 2, .3); mat('b_azul', '#1a2f8f', 2, .3); mat('b_branco', '#f6f6f2', 2, .3); mat('b_preto', '#1c1c20', 2, .3); mat('b_vermelho', '#d0202a', 2, .3); mat('b_grena', '#7c1433', 2, .3)
    mat('mata', '#1e431b', 0, .8); mat('mata2', '#2a5422', 0, .8); mat('rocha', '#4d4237', 0, .9); mat('rocha2', '#635543', 0, .9); mat('rocha3', '#3a3028', 0, .9); mat('cristo', '#ece8dc'); mat('bonde', '#ffd23a')
    O = Obra('maracana', 11); A, c, T, rng = O.A, O.c, O.T, O.rng
    G = 9.3; lados = O.lados(G); tudo = [(0, T)]
    # ---- muro de placas com almofada em cima e guarda-corpo
    for f in lados:
        A.varre(c, [(.02, 0), (.02, .16), (.06, .16), (.06, 1.62), (-.04, 1.66), (-.08, 1.78), (.02, 1.88), (.30, 1.88), (.34, 1.0), (2.1, 1.0), (2.1, 1.9)], ['preto', 'preto', 'preto', 'faixa_v', 'faixa_v', 'faixa_v', 'faixa_v', None, 'concreto_esc', 'cad_b'], faixa=f, passo=(4, 2.2))
        for y in (2.35, 2.75):
            A.varre(c, [(2.12, y - .03), (2.09, y), (2.12, y + .03), (2.15, y), (2.12, y - .03)], 'aco', faixa=f, passo=(8, 2.8))
    poste = pega(caixa(0, 2.3, 0, .06, .95, .06, 'aco'))
    for a, b in lados:
        for s in np.linspace(a + 1, b - 1, int((b - a) / 3)):
            A.modulo(poste, c, s, 2.12, 0.0, dobra=False)
    placas_muro(O, lados, 2.9, .17, 1.42, frente=-.04)
    # ---- anel de baixo
    nb = 13
    corr = [f[0] + (f[1] - f[0]) * i / nb for f in lados for i in range(1, nb)]
    pal = ['cad_a', 'cad_z', 'cad_b', 'cad_a', 'cad_c', 'cad_z']
    d1, y1, piso, deg = 2.1, 1.9, .86, .44
    nf = 6                                         # fileiras cortadas pelo gol
    d, y = blocos(O, d1, y1, nf, piso, deg, pal, 'concreto', lados, corr, .90, 0)
    corr_t = sorted(corr + [0.0 + T * k for k in (0,)] + [T / 2])
    faixas2 = [(-G, G)] + [lados[0]] + [(T / 2 - G, T / 2 + G)] + [lados[1]]
    d2, y2 = blocos(O, d, y, 5, piso, deg, ['cad_b'] + pal, 'concreto', faixas2, corr, .90, 0, sorteia=lambda k, s: 'cad_b' if min(abs(s), abs(s - T / 2)) < G else pal[(int((s % T) / T * 26 + .01)) % 6])
    entalhe(O, G, d, [(0, 1.88), (.34, 1.88), (.341, 1.0), (d1, 1.0)] + sum([[(d1 + i * piso, y1 + (i + 1) * deg), (d1 + (i + 1) * piso, y1 + (i + 1) * deg)] for i in range(nf)], []), 'faixa_v', 'faixa_v', y)
    # ---- camarotes: vidro, pilares e gente atrás do vidro
    dv = d2 + .2
    A.varre(c, [(d2, y2), (dv + .8, y2), (dv + .8, y2 + .5), (dv + .8, y2 + 2.5), (dv + .8, y2 + 2.9), (d2 - 2.7, y2 + 2.9)], ['concreto', 'concreto_cl', 'vidro', 'concreto_cl', 'concreto_esc'], passo=(4, 2.4))
    mont = pega(caixa(0, 1.45, 0, .10, 2.4, .10, 'aco')); luzc = pega(caixa(0, 2.38, -.02, 2.2, .10, .05, 'luz_camarote'))
    nm = 120
    for i in range(nm):
        A.modulo(mont, c, T * i / nm, dv + .76, None, y2, dobra=False)
        if i % 2:
            A.modulo(luzc, c, T * (i + .5) / nm, dv + .70, None, y2, dobra=False)
    # ---- anel de cima, com letreiro corrido no peitoril
    d3, y3 = d2 - 2.7, y2 + 2.9
    A.varre(c, [(d3, y3), (d3 - .12, y3 + .1), (d3 - .12, y3 + 1.25), (d3 - .02, y3 + 1.35), (d3 + .3, y3 + 1.35), (d3 + .3, y3 + .75), (d3 + 1.1, y3 + .75)], ['concreto_cl', 'preto', 'concreto_cl', 'concreto_cl', 'concreto_cl', 'concreto'], passo=(4, 2.4))
    fita(O, 0, T, d3 - .12, y3 + .16, 1.04, .5, .625, 16.6, frente=.16)
    nb2 = 30; corr2 = [T * (i + .5) / nb2 for i in range(nb2)]
    def cor2(k, s):
        q = int((s % T) / T * nb2 + .5) % nb2; return ['cad_z', 'cad_a', 'cad_b', 'cad_a', 'cad_z', 'cad_c'][q % 6]
    fx2 = [(corr2[i], corr2[i] + T / nb2) for i in range(nb2)]
    d4, y4 = blocos(O, d3 + 1.1, y3 + .75, 11, .84, .60, None, 'concreto', fx2, [], .98, 1, sorteia=cor2)
    for q in corr2:
        for k in range(11):
            A.modulo(M_DEGRAU(1.2, .94, .84, 'degrau'), c, q, d3 + 1.1 + k * .84, 0.0, y3 + .75 + k * .60 - .3, dobra=False)
    # parede de trás, pilares e cobertura de lona branca
    A.varre(c, [(d4, y4), (d4, y4 + 1.5), (d4 + .5, y4 + 1.5)], 'concreto_cl', passo=(5, 3))
    nR = 60; dr0, dr1 = d3 - 4.6, d4 + 4.4; yr0, yr1 = y4 + 3.2, y4 + 5.6
    pil = pega(caixa(0, 2.3, -.2, .7, 4.8, 1.0, 'concreto_cl', .06), caixa(0, 4.2, .9, .45, .5, 2.6, 'concreto_cl', .05))
    na, nbm = 4, 7
    for i in range(nR):
        s = T * i / nR
        A.modulo(pil, c, s, d4 + .9, None, y4 + .4, dobra=False)
        P = np.zeros((na + 1, nbm + 1, 3)); U = np.zeros((na + 1, nbm + 1, 2))
        for a in range(na + 1):
            for b in range(nbm + 1):
                ta, tb = a / na, b / nbm
                dd = dr0 + (dr1 - dr0) * tb
                yy = yr0 + (yr1 - yr0) * (tb ** 1.25) + (1 - abs(2 * ta - 1)) * (.55 + 1.0 * tb)
                x, z, _, _ = (float(v) for v in c.ponto(s + ta * T / nR, dd, 0.0)); P[a, b] = (x, yy, z); U[a, b] = (ta * 5, tb * 18)
        du, dv_ = np.gradient(P, axis=0), np.gradient(P, axis=1); nn = np.cross(du, dv_); nn /= np.linalg.norm(nn, axis=2, keepdims=True); nn *= np.sign(nn[:, :, 1:2])
        A.grade(P, nn, U, 'membrana'); A.grade(P - nn * .05, -nn, U, 'membrana')
        x0, z0, _, _ = (float(v) for v in c.ponto(s, dr0, 0.0)); x1, z1, _, _ = (float(v) for v in c.ponto(s, dr1, 0.0))
        A.objetos([cabo((x0, yr0 - .1, z0), (x1, yr1 - .1, z1), .09, 'aco', 4, .5, 4), cabo((x0, yr0 - .2, z0), (x1, yr1 - 2.6, z1), .05, 'aco', 3, .6, 4)])
    A.varre(c, [(dr0 + .35, yr0 - .30), (dr0 + .05, yr0 - .55), (dr0 - .35, yr0 - .45), (dr0 - .50, yr0 - .05), (dr0 - .30, yr0 + .35), (dr0 + .1, yr0 + .4)], 'aco', passo=(5, 2.6))
    ref = pega(roda(caixa(0, 0, 0, 1.5, .55, .18, 'preto'), .65), roda(caixa(0, 0, .10, 1.34, .42, .06, 'luz'), .65))
    for i in range(nR):
        A.modulo(ref, c, T * (i + .5) / nR, dr0 - .5, None, yr0 - .75, dobra=False)
    # placar: dois telões pendurados na cobertura, atrás de cada gol
    for s0, sz in ((0.0, -1), (T / 2, 1)):
        A.modulo(pega(caixa(0, 0, -.25, 14.4, 3.2, .45, 'preto', .06), *[cabo((x, 1.5, -.2), (x, 3.6, -1.4), .06, 'aco', 4) for x in (-6, -2, 2, 6)]), c, s0, dr0 + .7, 0.0, yr0 - 2.75, dobra=False)
    O.extras['placar'] = [dict(x=0, y=yr0 - 2.75, z=-(O.L + dr0 + .66), larg=13.9, alt=2.77, giro=0), dict(x=0, y=yr0 - 2.75, z=O.L + dr0 + .66, larg=13.9, alt=2.77, giro=PI)]
    # ---- bandeirão, faixas da torcida e bancos de reserva
    def deitada(s, d, y, larg, comp, pinta, nx=34, ny=22):
        x, z, nx_, nz_ = (float(v) for v in c.ponto(s, d, 0.0)); g = math.atan2(-nx_, -nz_); k = math.hypot(.84, .60)
        bandeira(A, (x, y, z), larg, comp, pinta, g, nx, ny, .55, (.84 / k, .60 / k), dupla=False)
        P = np.concatenate(O.lug); q = (P[:, 0] - x) * nx_ + (P[:, 2] - z) * nz_; t = (P[:, 0] - x) * -nz_ + (P[:, 2] - z) * nx_
        O.lug = [P[~((np.abs(t) < larg / 2) & (np.abs(q) < comp * .42) & (P[:, 1] > y3))]]
    ym = lambda d: y3 + .75 + (d - d3 - 1.1) / .84 * .60 + 1.55
    deitada(-34, d3 + 5.6, ym(d3 + 5.6), 17, 10.5, brasil)
    lista = lambda a, b, n: (lambda u, v: a if int(v * n) % 2 else b)
    deitada(36, d3 + 5.4, ym(d3 + 5.4), 13, 8.5, lista('b_vermelho', 'b_preto', 6), 18, 12)
    deitada(T / 2 + 36, d3 + 5.4, ym(d3 + 5.4), 13, 8.5, lista('b_branco', 'b_preto', 6), 18, 12)
    deitada(T / 2 - 34, d3 + 5.6, ym(d3 + 5.6), 14, 9, lambda u, v: ['b_verde', 'b_branco', 'b_grena'][int(u * 9) % 3], 18, 12)
    haste = pega(cilindro((0, 1.6, 0), .035, 3.4, 'y', 'aco', 5))
    for s, a, b in [(x, *rng.permutation(['b_amarelo', 'b_verde', 'b_azul', 'b_branco', 'b_vermelho', 'b_preto', 'b_grena'])[:2]) for x in rng.uniform(0, T, 46)]:
        if min(abs(s), abs(s - T / 2), abs(s - T)) < G + 1:
            continue
        k = int(rng.integers(2, 10)); dd, yy = d1 + (k + .5) * piso, y1 + (k + 1) * deg
        A.modulo(haste, c, s, dd, None, yy, dobra=False); x, z, nx_, nz_ = (float(v) for v in c.ponto(s, dd, 0.0))
        bandeira(A, (x, yy + 3.2, z), 2.4, 1.5, (lambda a, b: lambda u, v: a if (v < .34 or v > .66) else b)(str(a), str(b)), math.atan2(-nx_, -nz_) + rng.uniform(-.6, .6), 6, 3, .28)
    for l in (T / 4, 3 * T / 4):
        for k in (-11, 11):
            B = [caixa(x, .45, -.55, .55, .5, .5, 'cad_z', .06) for x in np.linspace(-2.7, 2.7, 7)] + [roda(caixa(0, 1.75, -.35, 6.6, .08, 1.5, 'vidro2', .03), -.12, c=(0, 1.75, -.35)), caixa(0, .95, -1.05, 6.6, 1.6, .08, 'vidro2')] + par(caixa(3.3, .95, -.4, .08, 1.6, 1.3, 'branco'))
            A.modulo(pega(*B), c, l + k, .55, None, 1.0, dobra=False)
    # ---- Rio em volta: Pão de Açúcar, Corcovado com o Cristo e a mata
    F = O.longe
    pao = lambda q: max(0.0, 1 - q ** 3.0) ** .62
    onda = lambda q: (math.cos(min(1, q) * PI) * .5 + .5)
    ro = ['rocha3', 'rocha', 'rocha2', 'rocha']
    monte(F, 150, -430, 82, 62, 124, [(1.0, 'mata2'), (.50, ro), (0, ['mata', 'mata2'])], pao, 44, 16, .3, rugoso=.08, rng=rng)
    monte(F, 262, -420, 74, 50, 74, [(.84, 'mata'), (.62, ro), (0, ['mata', 'mata2'])], pao, 36, 12, -.2, rugoso=.14, rng=rng)
    monte(F, 330, -400, 120, 70, 44, [(0, 'mata2')], onda, 26, 8, .4, rugoso=.2, rng=rng)
    F.objetos([cabo((262, 73, -420), (152, 125, -430), .32, 'preto', 3, 7, 10), cabo((262, 74, -414), (152, 126, -424), .32, 'preto', 3, 7, 10), caixa(214, 89, -424, 5.5, 4.0, 4, 'bonde', .8, 2)])
    cor = lambda q: (1 - q) ** 1.35 * .82 + .18 * onda(q)
    monte(F, -205, -400, 175, 95, 92, [(.80, ro), (0, ['mata', 'mata2', 'mata'])], cor, 40, 14, .15, rugoso=.16, rng=rng)
    monte(F, -360, -350, 150, 90, 62, [(0, 'mata2')], onda, 26, 8, .5, rugoso=.2, rng=rng)
    F.poe(cristo(), (-205, 88.5, -400), .28, 1.0)
    for cx, cz, rx, rz, h in ((-20, -520, 190, 60, 52), (430, -120, 90, 200, 80), (-440, -60, 90, 200, 86), (420, 220, 110, 160, 70), (-410, 260, 120, 160, 74), (60, 470, 260, 80, 84), (-180, 440, 150, 80, 66), (270, 430, 150, 80, 60)):
        monte(F, cx, cz, rx, rz, h, [(.90, ro), (0, ['mata', 'mata2'])], onda, 30, 9, 0, rugoso=.22, rng=rng)
    O.termina(dict(dir=(.46, .78, .42), cor='#fff0d2', forca=3.0, angulo=.8), ('#5d92dc', '#d3e2ee', 1.10), emi=4, vela=dict(membrana=.62))


def cristo(h=19.0):
    """Cristo Redentor bem simplificado: túnica, braços abertos, cabeça e pedestal."""
    k = h / 30
    tun = [(2.0, 8), (2.3, 9), (2.05, 13), (1.95, 18), (2.15, 24), (2.5, 27.2), (1.9, 29.4), (.8, 30.2)]
    P = []
    for i, (r, y) in enumerate(tun):
        P.append([(math.cos(a) * r * 1.12 * k, y * k, math.sin(a) * r * .72 * k) for a in np.linspace(0, 2 * PI, 13)[:-1]])
    vs = [v for an in P for v in an]; n = 12
    fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(P) - 1) for j in range(n)]
    obs = [malha(vs, fs, 'cristo'), caixa(0, 4 * k, 0, 6.5 * k, 8 * k, 6.5 * k, 'cristo', .2)]
    for s in (1, -1):
        obs.append(malha([(s * 1.5 * k, 28.6 * k, -.9 * k), (s * 1.5 * k, 28.6 * k, .9 * k), (s * 1.5 * k, 23.6 * k, .8 * k), (s * 1.5 * k, 23.6 * k, -.8 * k), (s * 13.6 * k, 27.9 * k, -.5 * k), (s * 13.6 * k, 27.9 * k, .5 * k), (s * 11.6 * k, 25.6 * k, .55 * k), (s * 11.6 * k, 25.6 * k, -.55 * k)],
                         [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], 'cristo'))
        obs.append(caixa(s * 14.2 * k, 27.4 * k, 0, 1.6 * k, .9 * k, .7 * k, 'cristo'))
    obs.append(bolota((0, 32.2 * k, .15 * k), (1.35 * k, 1.8 * k, 1.35 * k), 'cristo', np.random.default_rng(1), 2, 0.0))
    return pega(*obs)


# ================================================================== ARENA NEON (TÓQUIO)
def toquio():
    limpa()
    mat('chao', '#141624'); mat('painel', '#1b2032', 0, .35, brilho=.45); mat('painel2', '#2a3148', 0, .35, brilho=.4); mat('preto', '#0b0d14', brilho=.3); mat('aco', '#59637c', brilho=.5); mat('aco2', '#343b50', brilho=.4)
    mat('vidro', '#13243a', brilho=.9); mat('assento1', '#252c44', 2, .3); mat('assento2', '#33294f', 2, .3); mat('degrau', '#3a4259', 0, .4); mat('concreto', '#2b3042', 1, .4)
    mat('neon_c', '#1fc8ff', emi=.95); mat('neon_r', '#ff2468', emi=.95); mat('neon_b', '#e6f4ff', emi=.8); mat('neon_a', '#ffc21f', emi=.85); mat('neon_v', '#9a4dff', emi=.9); mat('neon_g', '#1fffa0', emi=.8)
    mat('torii', '#c81e1a', 2, .2, brilho=.35); mat('torii2', '#17181f', brilho=.4); mat('torre', '#ff4a14', emi=.42); mat('torre_b', '#ffe9cc', emi=.42); mat('predio', '#141826', 0, .3); mat('predio2', '#1b2133', 0, .3); mat('luz_v', '#ff2a1a', emi=.9)
    mat('sakura', '#ff9fc4', 2, .8); mat('sakura2', '#ffc2d8', 2, .8); mat('tronco', '#3a2a26')
    O = Obra('toquio', 23); A, c, T, rng = O.A, O.c, O.T, O.rng
    G = 10.6; lados = O.lados(G); tudo = [(0, T)]
    tom = lambda s: 'neon_r' if (s % T) < T / 4 or (s % T) > 3 * T / 4 else 'neon_c'
    meias = [(-T / 4, T / 4), (T / 4, 3 * T / 4)]      # metade do fundo e metade de perto
    def corta(f):                                      # divide um trecho nas duas metades de cor
        ps = [f[0]] + [q for q in (T / 4, 3 * T / 4) if f[0] < q < f[1]] + [f[1]]; return list(zip(ps, ps[1:]))
    def tubo_neon(d, y, r, f, m=None, passo=(5, 2.2)):
        for a, b in corta(f):
            A.varre(c, [(d, y - r), (d - r, y), (d, y + r), (d + r, y)], m or tom((a + b) / 2), faixa=(a, b), passo=passo)
    # ---- muro de painéis de LED, tubo de neon e vidro
    for f in lados:
        A.varre(c, [(.0, 0), (.0, .14), (.10, .20), (.10, 1.66), (-.06, 1.74), (-.06, 1.86), (.12, 1.95), (.50, 1.95), (.50, 1.55), (1.5, 1.55)], ['preto', 'aco', 'preto', 'painel2', 'painel2', 'painel2', 'painel', 'painel', 'concreto'], faixa=f, passo=(4, 2.2))
        tubo_neon(-.10, 1.80, .055, f); tubo_neon(-.02, .08, .04, f)
        A.varre(c, [(.30, 1.95), (.30, 3.05), (.36, 3.05)], ['vidro', 'aco'], faixa=f, passo=(4, 2.2))
    haste = pega(caixa(0, 1.02, .02, .09, 1.55, .16, 'aco2', .02), caixa(0, 2.5, -.28, .05, 1.15, .07, 'aco'))
    for a, b in lados:
        n = int((b - a) / 3.0)
        for i in range(n + 1):
            A.modulo(haste, c, a + (b - a) * i / n, .08, None, 0, dobra=False)
    placas_muro(O, lados, 3.0, .30, 1.30, frente=.02, d=.06, folga=.16)
    # ---- anel de baixo: degraus com fio de luz na beirada
    nb = 12; corr = [f[0] + (f[1] - f[0]) * i / nb for f in lados for i in range(1, nb)]
    d1, y1, piso, deg = 1.5, 1.55, .92, .50; nf = 7
    d, y = blocos(O, d1, y1, nf, piso, deg, ['assento1', 'assento2'], 'concreto', lados, corr, .95, 0, vazio=.05)
    for k in range(1, nf, 2):
        for f in lados:
            for a, b in corta(f):
                A.varre(c, [(d1 + k * piso - .03, y1 + (k + 1) * deg - .10), (d1 + k * piso - .03, y1 + (k + 1) * deg - .03)], tom((a + b) / 2), faixa=(a, b), passo=(6, 2.6))
    entalhe(O, G, d, [(0, 1.95), (.5, 1.95), (.501, 1.55), (d1, 1.55)] + sum([[(d1 + i * piso, y1 + (i + 1) * deg), (d1 + (i + 1) * piso, y1 + (i + 1) * deg)] for i in range(nf)], []), 'painel', 'preto', y)
    # ---- letreiro grande que dá a volta no estádio
    A.varre(c, [(d, y), (d + .3, y), (d + .3, y + .35), (d - .35, y + .5), (d - .35, y + 2.3), (d - .15, y + 2.45), (d + .6, y + 2.45)], ['painel', 'preto', 'painel2', 'preto', 'painel2', 'painel2'], passo=(4, 2.2))
    fita(O, 0, T, d - .35, y + .62, 1.56, .625, .75, 25.0, frente=.14)
    tubo_neon(d - .42, y + .46, .07, (0, T)); tubo_neon(d - .42, y + 2.36, .07, (0, T))
    # ---- anel de cima
    nb2 = 28; corr2 = [T * (i + .5) / nb2 for i in range(nb2)]
    d2, y2 = d + .6, y + 1.9
    d3, y3 = blocos(O, d2, y2, 7, .92, .62, ['assento2', 'assento1'], 'concreto', [(corr2[i], corr2[i] + T / nb2) for i in range(nb2)], [], 1.02, 1, vazio=.05)
    for i, q in enumerate(corr2):
        for k in range(7):
            A.modulo(M_DEGRAU(1.2, .96, .92, 'degrau'), c, q, d2 + k * .92, 0.0, y2 + k * .62 - .3, dobra=False)
            A.modulo(M_DEGRAU(1.0, .06, .05, 'neon_b'), c, q, d2 + k * .92 - .02, 0.0, y2 + k * .62 + .55, dobra=False)
    # ---- coroa: lâminas inclinadas para dentro com neon, e anel de refletores
    A.varre(c, [(d3, y3), (d3, y3 + 1.1), (d3 - .5, y3 + 1.7), (d3 + 1.4, y3 + 1.9)], ['painel2', 'painel', 'painel'], passo=(4, 2.4))
    nl = 44; larg = T / nl
    lam = pega(malha([(-1.75, 0, 0), (1.75, 0, 0), (1.15, 5.0, 2.7), (-1.15, 5.0, 2.7), (-1.75, 0, -.5), (1.75, 0, -.5), (1.15, 5.0, 2.3), (-1.15, 5.0, 2.3)], [(0, 1, 2, 3), (5, 4, 7, 6), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7)], 'painel2', suave=False))
    bor = {m: pega(*[tubo([(l * 1.72, .1, .06), (l * 1.12, 4.95, 2.78)], .07, m, 4) for l in (1, -1)], tubo([(-1.12, 4.97, 2.78), (1.12, 4.97, 2.78)], .07, m, 4)) for m in ('neon_r', 'neon_c')}
    olho = pega(caixa(0, 4.1, 2.45, 1.5, .5, .12, 'neon_b'))
    for i in range(nl):
        s = T * (i + .5) / nl
        A.modulo(lam, c, s, d3 + .2, None, y3 + 1.75, dobra=False); A.modulo(bor[tom(s)], c, s, d3 + .2, None, y3 + 1.75, dobra=False)
        if i % 2:
            A.modulo(olho, c, s, d3 + .2, None, y3 + 1.75, dobra=False)
    # ---- telões nos cantos
    cantos = [T * k for k in (.125 + .012, .375 - .012, .625 + .012, .875 - .012)]
    for k, s in enumerate([O.W - O.rc + PI / 4 * O.rc, T / 2 - (O.W - O.rc + PI / 4 * O.rc), T / 2 + (O.W - O.rc + PI / 4 * O.rc), T - (O.W - O.rc + PI / 4 * O.rc)]):
        A.modulo(pega(caixa(0, 0, -.3, 13.2, 6.8, .5, 'preto', .08), *par(caixa(5.4, -5.0, -.6, .5, 5, .5, 'aco2'))), c, s, d3 - 1.6, 0.0, y3 + 6.6, dobra=False)
        O.quadro(s, d3 - 1.6, y3 + 3.4, 12.8, 6.4, quadro_uv([6, 2, 0, 7][k]), frente=.02, dobra=False)
        x, z, nx, nz = (float(v) for v in c.ponto(s, d3 - 1.6, 0.0))
        A.modulo(pega(*[tubo([(-6.7, -3.5, .02), (6.7, -3.5, .02), (6.7, 3.5, .02), (-6.7, 3.5, .02)], .09, ['neon_v', 'neon_g', 'neon_a', 'neon_v'][k], 4, fecha=True)]), c, s, d3 - 1.6, 0.0, y3 + 6.6, dobra=False)
    # ---- gol: um torii gigante de cada lado, com o placar em cima
    tor = [cilindro((l * 9.55, 4.7, -.9), .62, 9.4, 'y', 'torii', 18, r2=.50) for l in (1, -1)] + [cilindro((l * 9.55, .45, -.9), .78, .9, 'y', 'torii2', 18) for l in (1, -1)]
    def viga(y, meia, h, prof, m, sobe):
        xs = np.linspace(-meia, meia, 13); v = []
        for x in xs:
            q = sobe * (abs(x) / meia) ** 2.6
            v += [(x, y + q, -.9 + prof / 2), (x, y + q, -.9 - prof / 2), (x, y + h + q * 1.15, -.9 - prof / 2), (x, y + h + q * 1.15, -.9 + prof / 2)]
        f = [(4 * i + a, 4 * i + (a + 1) % 4, 4 * i + 4 + (a + 1) % 4, 4 * i + 4 + a) for i in range(12) for a in range(4)] + [(0, 1, 2, 3), (48, 49, 50, 51)]
        return suaviza(malha(v, f, m), 30)
    tor += [viga(9.2, 12.0, .78, 1.15, 'torii', .85), viga(9.98, 12.7, .42, 1.6, 'torii2', .95), caixa(0, 7.55, -.9, 20.6, .62, .6, 'torii', .04), caixa(0, 8.45, -.9, .8, 1.3, .4, 'torii', .04)]
    corpo = pega(*tor)
    for s0, m in ((0.0, 'neon_r'), (T / 2, 'neon_c')):
        A.modulo(corpo, c, s0, 0.0, 0.0, 0.0, dobra=False)
        xs = np.linspace(-12.6, 12.6, 15); q = lambda x: .95 * (abs(x) / 12.7) ** 2.6
        A.modulo(pega(tubo([(x, 10.05 + q(x), -.02) for x in xs], .08, m, 4), tubo([(x, 9.25 + .85 * (min(1, abs(x) / 12)) ** 2.6, -.26) for x in np.linspace(-11.8, 11.8, 13)], .06, m, 4), *[tubo([(l * 8.9, .9, -.6), (l * 9.0, 7.2, -.6)], .06, m, 4) for l in (1, -1)]), c, s0, 0.0, 0.0, 0.0, dobra=False)
        A.modulo(pega(caixa(0, 0, -.3, 13.6, 3.0, .5, 'preto', .08), *par(caixa(4.5, -1.9, -.4, .3, 1.6, .3, 'aco2')), tubo([(-6.9, -1.6, .02), (6.9, -1.6, .02), (6.9, 1.6, .02), (-6.9, 1.6, .02)], .07, m, 4, fecha=True)), c, s0, .5, 0.0, 12.9, dobra=False)
    O.extras['placar'] = [dict(x=0, y=12.9, z=-(O.L + .46), larg=13.0, alt=2.59, giro=0), dict(x=0, y=12.9, z=O.L + .46, larg=13.0, alt=2.59, giro=PI)]
    # ---- cidade em volta
    F = O.longe
    def predio(x, z, w, p, h, q, sinal=None, topo=None):
        g = math.atan2(-x, -z) + rng.uniform(-.35, .35); cg, sg = math.cos(g), math.sin(g)
        R = lambda a, b: (x + a * cg + b * sg, z - a * sg + b * cg)
        F.poe(pega(caixa(0, h / 2, 0, w, h, p, 'predio' if q % 2 else 'predio2')), (x, 0, z), g)
        for (lx, lz, ln, dist) in ((0, 1, w, p / 2), (1, 0, p, w / 2), (-1, 0, p, w / 2)):
            n = (lx * cg + lz * sg, 0, -lx * sg + lz * cg)
            if n[0] * -x + n[2] * -z < 0:
                continue
            tx, tz = n[2], -n[0]; cx, cz = x + n[0] * (dist + .08), z + n[2] * (dist + .08); alt_m = 20.0; y0 = max(0, h - math.ceil(h / alt_m) * alt_m); k = 0; yb = 0.0
            while yb < h - .1:
                yt = min(h - .6, yb + alt_m); fr = (yt - yb) / alt_m; u0 = ((q + k) % 8) / 8 + .001; vv = 1.0 - .25 * fr
                P = [(cx - tx * ln / 2, yb, cz - tz * ln / 2), (cx + tx * ln / 2, yb, cz + tz * ln / 2), (cx + tx * ln / 2, yt, cz + tz * ln / 2), (cx - tx * ln / 2, yt, cz - tz * ln / 2)]
                u1 = u0 + .123 * min(1, ln / 20); UV = [(u0, .999), (u1, .999), (u1, vv), (u0, vv)]
                O.quadros.append((np.array([P[i] for i in (0, 1, 2, 0, 2, 3)], 'f4'), np.tile(np.array(n, 'f4'), (6, 1)), np.array([UV[i] for i in (0, 1, 2, 0, 2, 3)], 'f4'))); yb += alt_m; k += 3
        if sinal is not None:
            sw = min(w * .92, 17); sy = h - sw / 2 - 1.5; n = (sg, 0, cg); tx, tz = cg, -sg; cx, cz = x + sg * (p / 2 + .5), z + cg * (p / 2 + .5); u0, v0, u1, v1 = quadro_uv(sinal)
            P = [(cx - tx * sw / 2, sy, cz - tz * sw / 2), (cx + tx * sw / 2, sy, cz + tz * sw / 2), (cx + tx * sw / 2, sy + sw / 2, cz + tz * sw / 2), (cx - tx * sw / 2, sy + sw / 2, cz - tz * sw / 2)]
            UV = [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]
            O.quadros.append((np.array([P[i] for i in (0, 1, 2, 0, 2, 3)], 'f4'), np.tile(np.array(n, 'f4'), (6, 1)), np.array([UV[i] for i in (0, 1, 2, 0, 2, 3)], 'f4')))
        if topo:
            F.poe(pega(cilindro((0, h + 3, 0), .22, 6, 'y', 'aco2', 4), caixa(0, h + 6.2, 0, .9, .9, .9, 'luz_v'), *([tubo([(-w / 2, h + .1, p / 2), (w / 2, h + .1, p / 2)], .32, topo, 3)] + [tubo([(l * w / 2, h, p / 2 + .1), (l * w / 2, h * .35, p / 2 + .1)], .28, topo, 3) for l in (1, -1)])), (x, 0, z), g)
    livre = [(-70, -200, 38), (46, -204, 42)]          # espaço da torre e da roda-gigante
    postos = []
    for tent in range(900):
        a = rng.uniform(0, 2 * PI); r = rng.uniform(30, 150); x0 = math.sin(a) * (O.W + 22 + r); z0 = math.cos(a) * (O.L + 26 + r); w = rng.uniform(13, 26)
        if any(math.hypot(x0 - u, z0 - v) < k + w * .6 for u, v, k in livre) or any(math.hypot(x0 - u, z0 - v) < (w + k) * .62 for u, v, k in postos):
            continue
        dist = math.hypot(x0, z0 + 0); h = 7 + math.tan(math.radians(rng.uniform(5.5, 14.5))) * (dist + 10)
        postos.append((x0, z0, w)); k = len(postos)
        predio(x0, z0, w, rng.uniform(12, 20), h, int(rng.integers(8)), int(rng.integers(8)) if k % 3 == 0 else None, ['neon_c', 'neon_r', 'neon_v', 'neon_a'][k // 2 % 4] if k % 2 == 0 else None)
        if len(postos) >= 74:
            break
    F.poe(torre_toquio(70), (-70, 0, -200), .5, 1.0)
    rg = [giro([(21.6, -.35), (21.6, .35), (22.2, .35), (22.2, -.35), (21.6, -.35)], 'z', (0, 0, 0), 'neon_v', 40, tampa=False), giro([(18.0, -.2), (18.0, .2), (18.4, .2), (18.4, -.2), (18.0, -.2)], 'z', (0, 0, 0), 'neon_c', 40, tampa=False)]
    for i in range(20):
        a = i / 20 * 2 * PI; rg += [cabo((0, 0, 0), (math.cos(a) * 21.8, math.sin(a) * 21.8, 0), .14, 'neon_r' if i % 2 else 'aco', 3), caixa(math.cos(a) * 23.6, math.sin(a) * 23.6 - .6, 0, 1.7, 2.2, 1.7, ['neon_a', 'neon_g', 'neon_r', 'neon_b'][i % 4], .2, 1)]
    rg += [cilindro((0, 0, 0), 2.0, 2.4, 'z', 'neon_b', 16), cabo((0, 0, 1.5), (-13, -34, 4), .6, 'aco', 4), cabo((0, 0, 1.5), (13, -34, 4), .6, 'aco', 4)]
    F.poe(pega(*rg), (46, 34, -204), -.22, 1.0)
    # cerejeiras iluminadas atrás do muro do fundo
    O.termina(dict(dir=(.20, 1.0, .30), cor='#dfe9ff', forca=1.15, angulo=7), ('#101330', '#3b1a52', .55), emi=7)


def torre_toquio(H=62.0):
    """Torre de treliça laranja e branca, iluminada."""
    k = H / 62; larg = lambda y: (13.0 * (1 - y / 40.0) ** 1.9 + 1.15) if y < 40 else 1.15 * max(.12, 1 - (y - 40) / 24)
    ys = [0, 5, 9.5, 13.5, 17, 20.2, 23, 25.6, 28, 31, 34, 37, 40, 44, 48, 53, 58, 62]; obs = []
    for i, (a, b) in enumerate(zip(ys, ys[1:])):
        m = 'torre' if (i // 2) % 2 == 0 else 'torre_b'; ra, rb = larg(a), larg(b); q = [(1, 1), (1, -1), (-1, -1), (-1, 1)]
        for j in range(4):
            (x0, z0), (x1, z1) = q[j], q[(j + 1) % 4]
            obs.append(cabo((x0 * ra * k, a * k, z0 * ra * k), (x0 * rb * k, b * k, z0 * rb * k), (.60 if a < 28 else .40) * k, m, 4))
            if b <= 48:
                obs += [cabo((x0 * ra * k, a * k, z0 * ra * k), (x1 * rb * k, b * k, z1 * rb * k), .17 * k, m, 3), cabo((x1 * ra * k, a * k, z1 * ra * k), (x0 * rb * k, b * k, z0 * rb * k), .17 * k, m, 3), cabo((x0 * rb * k, b * k, z0 * rb * k), (x1 * rb * k, b * k, z1 * rb * k), .2 * k, m, 3)]
    obs += [caixa(0, 26.8 * k, 0, 9.4 * k, 2.6 * k, 9.4 * k, 'torre_b', .3, 1), caixa(0, 25.2 * k, 0, 8.4 * k, .5 * k, 8.4 * k, 'neon_b'), caixa(0, 28.4 * k, 0, 7.6 * k, .5 * k, 7.6 * k, 'aco'), cilindro((0, 44.8 * k, 0), 2.1 * k, 1.8 * k, 'y', 'torre_b', 12), cilindro((0, 64 * k, 0), .16 * k, 7 * k, 'y', 'luz_v', 4)]
    return pega(*obs)


# ================================================================== ARENA GELADA (ANTÁRTIDA)
def cristal(rng, h, r, m, n=6):
    """Cristal de gelo: prisma de faces planas com a ponta cortada torto."""
    a0 = rng.uniform(0, 6.28); v = []; q = [r * rng.uniform(.82, 1.12) for _ in range(n)]; bx, bz = rng.uniform(-.35, .35) * r, rng.uniform(-.35, .35) * r
    for y, k in ((-1.2, .86), (h * .22, 1.0), (h * .74, .84)):
        for i in range(n):
            a = a0 + i / n * 2 * PI; v.append((math.cos(a) * q[i] * k, y + (math.cos(a - a0 - 1) * r * .55 if k == .84 else 0), math.sin(a) * q[i] * k))
    v.append((bx, h, bz)); f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in (0, 1) for i in range(n)] + [(2 * n + i, 2 * n + (i + 1) % n, 3 * n) for i in range(n)]
    return suaviza(malha(v, f, m, suave=False), 12)


def tufo(rng, h, ms, n=5):
    """Vários cristais saindo do mesmo pé, abertos em leque."""
    obs = [cristal(rng, h, h * .17, ms[0])]
    for k in range(n):
        a = k / n * 2 * PI + rng.uniform(-.4, .4); t = rng.uniform(.35, .75); hh = h * rng.uniform(.42, .78)
        obs.append(roda(cristal(rng, hh, hh * .18, ms[(k + 1) % len(ms)]), math.sin(a) * t, 0, -math.cos(a) * t)); o = obs[-1]
        for vv in o.data.vertices:
            vv.co.x += math.cos(a) * h * .13; vv.co.y -= math.sin(a) * h * .13
    return pega(*obs)


def antartida():
    limpa()
    mat('chao', '#a9cfe2'); mat('gelo', '#86c4e4', 1, .7, brilho=.45); mat('gelo2', '#5aa6cf', 1, .7, brilho=.5); mat('gelo3', '#b9e0f2', 1, .6, brilho=.4); mat('gelo_esc', '#2f7aa8', 1, .7, brilho=.5)
    mat('neve', '#eef5fb', 0, .35); mat('neve2', '#d6e4f0', 0, .45); mat('madeira', '#8a4a22', 2, .3); mat('verm', '#d23324', 2, .1, brilho=.2); mat('laranja', '#f58a1f', brilho=.2); mat('preto', '#1b2430'); mat('aco', '#8c9cab', brilho=.4); mat('branco', '#f4f6f8', brilho=.2)
    mat('luz', '#ffb350', emi=.95); mat('luz2', '#ff9a38', emi=.8); mat('brilho', '#6fe4ff', emi=.30); mat('verm_l', '#ff3320', emi=.9)
    mat('ouro', '#b9e0f2')                          # só para reaproveitar a estátua do carro
    for n, h in (('f_az', '#1f5fd0'), ('f_am', '#ffc91f'), ('f_ve', '#14a05a'), ('f_vm', '#d8232f'), ('f_br', '#f5f7fa'), ('f_la', '#ff7a1f')):
        mat(n, h, 2, .2)
    mat('rocha', '#3c4654', 1, .8); mat('rocha2', '#525e6e', 1, .8)
    O = Obra('antartida', 41); A, c, T, rng = O.A, O.c, O.T, O.rng
    G = 10.2; lados = O.lados(G); tudo = [(0, T)]
    # ---- muro de blocos de gelo com neve em cima
    tons = ['gelo', 'gelo', 'gelo2', 'gelo3']
    bl = {(m, k): pega(caixa(0, .5, -.35, 1.70, .98, .8, m, .07, 1)) for m in ('gelo', 'gelo2', 'gelo3') for k in (0,)}
    for a, b in lados:
        n = int((b - a) / 1.74); q = (b - a) / n
        for fi in range(2):
            for i in range(n + (fi % 2)):
                s = a + (i + (.5 if fi % 2 == 0 else 0)) * q
                if s - .8 < a - .9 or s + .8 > b + .9:
                    continue
                A.modulo(bl[(tons[int(rng.integers(4))], 0)], c, s, rng.uniform(-.02, .03), None, fi * .98 - .02)
        A.varre(c, [(-.10, 1.90), (-.20, 2.02), (-.12, 2.16), (.12, 2.24), (.50, 2.24), (.9, 2.10), (1.7, 2.08)], 'neve', faixa=(a, b), passo=(2.2, 1.7), sub=0)
    quadro_m = pega(caixa(0, 1.02, -.03, 2.92, 1.62, .14, 'madeira', .04, 1))
    lamp = pega(caixa(0, 1.15, .05, .62, 2.3, .62, 'gelo3', .08, 1), caixa(0, 2.40, .05, .74, .22, .74, 'neve', .08, 1), caixa(0, 2.80, .05, .34, .52, .34, 'luz', .04, 1), caixa(0, 3.10, .05, .46, .12, .46, 'preto', .04, 1), *[caixa(x, 2.80, .05 + z, .04, .54, .04, 'preto') for x in (-.19, .19) for z in (-.19, .19)])
    qi = 0
    for a, b in lados:
        n = int((b - a) / 4.1); q = (b - a) / n
        for i in range(n):
            s = a + (i + .5) * q; A.modulo(quadro_m, c, s, -.02, None, .0); O.quadro(s, -.02, .32, 2.72, 1.40, quadro_uv(qi % 8), frente=.075); qi += 1
            if i:
                A.modulo(lamp, c, a + i * q, .02, None, 0, dobra=False)
    # ---- arquibancada de neve
    nb = 11; corr = [f[0] + (f[1] - f[0]) * i / nb for f in lados for i in range(1, nb)]
    nf, piso, deg = 7, 1.0, .52
    d1, y1 = 1.7, 2.08
    d, y = arquibancada(A, c, d1, y1, nf, piso, deg, 'gelo', 'neve', lados, O.lug, corr, .92, 'neve2', rng, 1.4, 0, .04)
    entalhe(O, G, d, [(0, 2.2), (d1, 2.1)] + sum([[(d1 + i * piso, y1 + (i + 1) * deg), (d1 + (i + 1) * piso, y1 + (i + 1) * deg)] for i in range(nf)], []), 'gelo2', 'gelo_esc', y)
    # muro de gelo com portas em arco iluminadas por dentro
    porta = arco(3.4, 2.4, 1.6, 1.0, 1.8, 'gelo2', 'gelo_esc', 'luz2', 8, 'gelo3', .12, .34, .12)
    ini = 0.0; ps = sorted(corr[::2]); hw = 1.7
    for s in ps + [None]:
        fim = s - hw / c.escala(s, d) if s is not None else T
        A.varre(c, [(d, y), (d, y + 1.2), (d, y + 2.4)], ['gelo2', 'gelo'], faixa=(ini, fim), passo=(3, 2.2))
        if s is not None:
            A.modulo(porta, c, s, d, None, y); ini = s + hw / c.escala(s, d)
    A.varre(c, [(d + .02, y + 2.32), (d - .22, y + 2.42), (d - .26, y + 2.62), (d - .05, y + 2.78), (d + .5, y + 2.78), (d + 1.0, y + 2.6)], 'neve', passo=(3, 2.2))
    fita(O, 0, T, d, y + 1.62, .92, .5, .625, 14.7, frente=.10)
    d2, y2 = d + 1.0, y + 2.6
    corr2 = [T * (i + .5) / 24 for i in range(24)]
    d3, y3 = arquibancada(A, c, d2, y2, 6, 1.05, .66, 'gelo2', 'neve', tudo, O.lug, corr2, 1.02, 'neve2', rng, 1.4, 1, .08)
    # ---- crista: neve fofa e lascas de gelo
    A.varre(c, [(d3, y3), (d3 + .4, y3 + .8), (d3 + 1.4, y3 + 1.3), (d3 + 3.5, y3 + 1.0), (d3 + 7, y3 - 2.5), (d3 + 12, y3 - 9)], 'neve', passo=(4, 2.6), sub=2.0)
    ls = [tufo(rng, h, ms) for h, ms in ((6.5, ['gelo', 'gelo3', 'gelo2']), (4.6, ['gelo3', 'gelo']), (8.0, ['gelo2', 'gelo', 'gelo3']), (3.6, ['gelo', 'gelo2']), (5.6, ['gelo3', 'gelo2']), (9.0, ['gelo', 'gelo2', 'gelo3']))]
    for i in range(44):
        s = T * (i + rng.uniform(-.3, .3)) / 44; perto = min(abs(s), abs(s - T), abs(s - T / 2))
        if perto < 12:
            continue
        k = int(rng.integers(6)); A.modulo(ls[k], c, s, d3 + rng.uniform(1.4, 4.5), None, y3 + .3, float(rng.uniform(.55, 1.0)), bool(rng.integers(2)), dobra=False)
    # ---- mastros com bandeiras e fio de lâmpadas
    mastro = pega(cilindro((0, 2.6, 0), .06, 5.4, 'y', 'aco', 6), cilindro((0, 5.4, 0), .12, .18, 'y', 'laranja', 6))
    nm = 34; cores = ['f_az', 'f_am', 'f_ve', 'f_vm', 'f_br', 'f_la']; pontas = []
    for i in range(nm):
        s = T * (i + .5) / nm; A.modulo(mastro, c, s, d2 + .1, None, y2 - .2, dobra=False); x, z, nx, nz = (float(v) for v in c.ponto(s, d2 + .1)); pontas.append((x, y2 + 4.2, z))
        a_, b_, t_ = cores[i % 6], cores[(i * 5 + 2) % 6], i % 3
        if a_ == b_:
            b_ = 'f_br' if a_ != 'f_br' else 'f_vm'
        pinta = (lambda u, v, a_=a_, b_=b_: b_ if .33 < v < .67 else a_) if t_ == 0 else (lambda u, v, a_=a_, b_=b_: a_ if u < .4 else b_) if t_ == 1 else (lambda u, v, a_=a_, b_=b_: b_ if (abs(u - .36) < .10 or abs(v - .5) < .14) else a_)
        bandeira(A, (x, y2 + 5.0, z), 2.7, 1.7, pinta, math.atan2(-nx, -nz) + .25, 8, 6, .30)
    for i in range(nm):
        p0, p1 = np.array(pontas[i]), np.array(pontas[(i + 1) % nm]); obs = [cabo(p0 - (0, .9, 0), p1 - (0, .9, 0), .025, 'preto', 3, 1.0, 6)]
        for t in np.linspace(.08, .92, 7):
            q = p0 + (p1 - p0) * t - (0, .9 + 4 * t * (1 - t) * 1.0 + .16, 0); obs.append(caixa(*q, .20, .26, .20, 'luz'))
        A.objetos(obs)
    # ---- portal de gelo dos gols, com placar e carro esculpido
    vy = GH + .9; blo = []
    for l in (1, -1):
        for k in range(6):
            blo.append(caixa(l * (9.4 + (k % 2) * .08), .75 + k * 1.42, -1.2, 2.5 - k * .05, 1.40, 2.6, tons[(k + (l > 0)) % 4], .10, 1))
        blo += [roda(caixa(l * 9.4, 9.0, -1.2, 2.9, .55, 3.0, 'neve', .2, 2), 0, 0, l * .04), giro([(1.5, 9.2), (1.1, 10.6), (.45, 12.0), (.02, 13.2)], 'y', (l * 9.4, 0, -1.2), 'gelo3', 7, tampa=False), caixa(l * 9.4, 5.2, .14, .9, 1.4, .12, 'luz2', .05, 1)]
    for k in range(9):
        a = (k + .5) / 9 * PI; blo.append(roda(caixa(math.cos(a) * 9.0, vy + .25 + math.sin(a) * 2.1, -1.2, 2.5, 1.35, 2.3, tons[k % 4], .10, 1), 0, 0, math.atan2(math.cos(a) * 2.1, math.sin(a) * 9.0) * -1.0, (math.cos(a) * 9.0, vy + .25 + math.sin(a) * 2.1, -1.2)))
    blo += [caixa(0, 11.35, -1.4, 14.2, 3.3, 1.6, 'gelo2', .14, 1), caixa(0, 13.15, -1.4, 14.8, .45, 2.1, 'neve', .18, 2), caixa(0, 11.35, -.56, 13.5, 2.75, .08, 'preto')]
    blo += [cilindro((x, 9.3 - h / 2 + .3, -.35), .02, h, 'y', 'gelo3', 5, r2=.14) for x, h in zip(np.linspace(-6.4, 6.4, 17), rng.uniform(.5, 1.5, 17))]
    corpo = pega(*blo); est = dict(estatua_carro()); est['m'] = ['gelo3'] * len(est['m'])
    for s0 in (0.0, T / 2):
        A.modulo(corpo, c, s0, .15, 0.0, 0.0, dobra=False); A.modulo(est, c, s0, 1.55, 0.0, 13.35, esc=1.25, dobra=False)
    O.extras['placar'] = [dict(x=0, y=11.35, z=-(O.L + .15 + .50), larg=13.1, alt=2.61, giro=0), dict(x=0, y=11.35, z=O.L + .15 + .50, larg=13.1, alt=2.61, giro=PI)]
    # ---- iglus e base de pesquisa em cima da crista
    F = O.longe
    ig = pega(giro([(3.6, 0), (3.55, .9), (3.3, 1.75), (2.8, 2.5), (2.05, 3.1), (1.1, 3.45), (.02, 3.55)], 'y', (0, 0, 0), ['neve', 'neve2', 'neve', 'neve2', 'neve', 'neve2'], 18, tampa=False), giro([(1.25, 2.6), (1.25, 4.6), (.92, 4.6), (.92, 2.6)], 'z', (0, .15, 0), ['neve2', 'neve', 'gelo_esc'], 14, tampa=False), giro([(.92, 0), (.02, .01)], 'z', (0, .15, 3.3), 'luz', 14, tampa=False))
    for s in (T * .125, T * .875, T * .375, T * .625, T * .25 + 9, T * .75 - 9):
        A.modulo(ig, c, s, d3 + 3.2, 0.0, y3 + .9, 1.15, dobra=False)
    def modulo_base(l, m):
        B = [caixa(0, 5.2, 0, l, 4.4, 6, m, .5, 2), caixa(0, 5.2, 0, l * 1.004, .5, 6.06, 'branco')] + [caixa(x, 5.6, 3.02, 1.5, 1.25, .10, 'luz', .06, 1) for x in np.arange(-l / 2 + 2, l / 2 - 1, 2.6)] + [cabo((x, 3.2, z), (x * 1.04, -4, z * 1.25), .28, 'preto', 6) for x in np.linspace(-l / 2 + 1.4, l / 2 - 1.4, 3) for z in (-2.2, 2.2)]
        return pega(*B)
    base = [modulo_base(17, 'verm'), modulo_base(12, 'laranja'), modulo_base(15, 'verm')]
    for s, k, h in ((-47, 0, 2.6), (-65, 1, 3.4), (T / 2 + 48, 2, 2.6), (T / 2 + 66, 1, 3.0), (62, 2, 2.4)):
        F.modulo(base[k], c, s, d3 + 13, 0.0, y3 + h - 1.0, 1.1, dobra=False)
    F.modulo(pega(bolota((0, 3.0, 0), (3.6, 3.6, 3.6), 'branco', rng, 2, 0.0), cilindro((0, -1, 0), 2.2, 4, 'y', 'aco', 12)), c, -82, d3 + 13, 0.0, y3 + 3.5, dobra=False)
    F.modulo(pega(*[cabo((x, 0, z), (0, 21, 0), .14, 'verm', 4) for x, z in ((1.6, 1), (-1.6, 1), (0, -1.6))], *[tubo([(1.6 * k, y_, k), (-1.6 * k, y_, k), (0, y_, -1.6 * k)], .08, 'branco', 3, fecha=True) for y_, k in ((4, .81), (8, .62), (12, .43), (16, .24))], caixa(0, 21.4, 0, .8, .8, .8, 'verm_l')), c, -56, d3 + 19, 0.0, y3 + 1.0, dobra=False)
    # ---- montanhas de neve e icebergs ao longe
    onda = lambda q: (math.cos(min(1, q) * PI) * .5 + .5); pico = lambda q: (1 - q) ** 1.25 * .8 + .2 * onda(q); mesa = lambda q: 1.0 if q < .80 else max(0.0, 1 - ((q - .80) / .20) ** 2.2)
    ge = ['gelo2', 'gelo', 'gelo3', 'gelo']; nev = ['neve', 'neve2', 'neve']; roc = ['rocha', 'neve2', 'rocha2', 'neve']
    for cx, cz, rx, rz, h in ((-190, -370, 170, 90, 92), (60, -440, 190, 80, 74), (270, -330, 150, 100, 88), (400, -60, 90, 190, 76), (380, 220, 110, 160, 84), (120, 430, 200, 90, 78), (-160, 420, 170, 90, 88), (-390, 160, 100, 180, 80), (-410, -130, 90, 160, 72)):
        monte(F, cx, cz, rx, rz, h, [(.80, nev), (.26, roc), (0, nev)], pico, 60, 20, rng.uniform(-.3, .3), rugoso=.24, rng=rng, mancha=.20)
    for cx, cz, rx, rz, h, g in ((-62, -190, 24, 13, 27, .2), (74, -215, 34, 16, 32, -.25), (150, -150, 20, 15, 26, .5), (-150, -120, 22, 14, 27, -.6), (170, 40, 16, 30, 26, .1), (-165, 60, 16, 28, 28, 0), (90, 190, 30, 15, 27, .2), (-80, 200, 26, 15, 29, -.2)):
        monte(F, cx, cz, rx, rz, h, [(.92, 'neve'), (0, ge)], mesa, 34, 12, g, rugoso=.20, rng=rng, mancha=.05)
    O.termina(dict(dir=(.58, .60, .40), cor='#d3e2ff', forca=1.15, angulo=2.0), ('#2a4a88', '#6a93b8', .52), emi=9)


# ================================================================== BASE LUNAR
def lua():
    limpa()
    mat('chao', '#8d8a85'); mat('reg', '#96928b', 0, .9); mat('reg2', '#7c7974', 0, .9); mat('reg3', '#aaa69e', 0, .8); mat('pedra', '#67645f', 1, .9)
    mat('branco', '#eceded', 2, .18, brilho=.22); mat('cinza', '#a2a8b0', 2, .3, brilho=.35); mat('grafite', '#333944', 2, .25, brilho=.35); mat('preto', '#16191f', brilho=.3); mat('degrau', '#c4c8cd', 2, .3)
    mat('ouro', '#e0a02a', 1, .5, brilho=.9); mat('laranja', '#ff6a1c', brilho=.25); mat('azul', '#2a66dc', brilho=.25); mat('verm', '#e0342a', brilho=.25); mat('vidro', '#1c3a55', brilho=1.0); mat('solar', '#152a63', 1, .3, brilho=.9)
    mat('luz_b', '#dff3ff', emi=.85); mat('luz_l', '#ffb04e', emi=.9); mat('luz_v', '#63ffa8', emi=.8); mat('luz_a', '#4fc3ff', emi=.8); mat('luz_r', '#ff4030', emi=.9)
    mat('b_verde', '#0a9a3f', 2, .2); mat('b_amarelo', '#ffd91a', 2, .2); mat('b_azul', '#1a2f8f', 2, .2); mat('b_branco', '#f6f6f2', 2, .2)
    O = Obra('lua', 57); A, c, T, rng = O.A, O.c, O.T, O.rng
    G = 10.4; lados = O.lados(G); tudo = [(0, T)]
    # ---- muro de módulos brancos com faixa laranja e fita de luz
    for f in lados:
        A.varre(c, [(0, 0), (0, .22), (.08, .26), (.08, 1.72), (-.04, 1.80), (-.04, 1.98), (.10, 2.08), (.62, 2.08), (.62, 1.72), (1.6, 1.72)], ['grafite', 'grafite', 'branco', 'cinza', 'luz_b', 'branco', 'branco', 'cinza', 'cinza'], faixa=f, passo=(4, 2.2))
    junta_ = pega(caixa(0, 1.02, .02, .34, 2.02, .30, 'cinza', .04, 1), caixa(0, 1.05, .18, .20, .9, .03, 'laranja'), caixa(0, 2.35, -.35, .07, .62, .07, 'cinza'))
    for a, b in lados:
        n = int((b - a) / 3.1)
        for i in range(n + 1):
            A.modulo(junta_, c, a + (b - a) * i / n, .06, None, 0, dobra=False)
        for y in (2.38, 2.64):
            A.varre(c, [(.41, y - .03), (.38, y), (.41, y + .03), (.44, y), (.41, y - .03)], 'laranja' if y > 2.5 else 'cinza', faixa=(a, b), passo=(8, 2.8))
    placas_muro(O, lados, 3.1, .32, 1.34, frente=.015, d=.08, folga=.40)
    # ---- arquibancada de metal
    nb = 12; corr = [f[0] + (f[1] - f[0]) * i / nb for f in lados for i in range(1, nb)]
    d1, y1, nf, piso, deg = 1.6, 1.72, 7, .95, .50
    d, y = blocos(O, d1, y1, nf, piso, deg, ['branco', 'cinza'], 'grafite', lados, corr, 1.0, 0, vazio=.06, encosto=.30)
    entalhe(O, G, d, [(0, 2.08), (.62, 2.08), (.621, 1.72), (d1, 1.72)] + sum([[(d1 + i * piso, y1 + (i + 1) * deg), (d1 + (i + 1) * piso, y1 + (i + 1) * deg)] for i in range(nf)], []), 'cinza', 'grafite', y)
    # ---- anel habitável: tubo pressurizado com janelas acesas e nervuras
    A.varre(c, [(d, y), (d, y + .3), (d + .25, y + .55), (d + .10, y + 1.0), (d + .10, y + 1.95), (d + .35, y + 2.6), (d + .95, y + 3.1), (d + 1.8, y + 3.3), (d + 2.8, y + 3.1), (d + 3.4, y + 2.6)], ['grafite', 'laranja', 'branco', 'vidro', 'branco', 'branco', 'branco', 'branco', 'branco'], passo=(3.2, 2.0))
    nm = 104; aro = pega(tubo([(0, .35, -.12), (0, 1.0, .06), (0, 1.95, .06), (0, 2.62, -.22), (0, 3.14, -.88), (0, 3.36, -1.8), (0, 3.14, -2.8)], .13, 'cinza', 4)); jan = {m: pega(caixa(0, 1.48, -.06, 1.5, .62, .08, m, .02, 1)) for m in ('luz_b', 'luz_l')}
    for i in range(nm):
        s = T * i / nm; A.modulo(aro, c, s, d, None, y, dobra=False)
        if i % 5 != 2:
            A.modulo(jan['luz_l' if i % 3 else 'luz_b'], c, s + T / nm / 2, d, None, y)
    d2, y2 = d + 3.4, y + 2.6
    # ---- terraços cavados na borda da cratera, com mais gente
    d3, y3 = d2, y2
    for k in range(4):
        h = .74; A.varre(c, [(d3, y3), (d3 + .12, y3 + h * .5), (d3 + .30, y3 + h), (d3 + 1.5, y3 + h + .04)], ['reg2', 'reg2', 'reg'], passo=(3.4, 2.2))
        ss = lugares(c, d3 + .9, 1.12, tudo, [], 1.4, rng); ss = ss[rng.random(len(ss)) > .18]; x, z, nx, nz = c.ponto(ss, d3 + .9, 0.0); O.lug.append(np.stack([x, np.full(len(ss), y3 + h), z, nx, nz, np.full(len(ss), 1)], 1)); d3 += 1.5; y3 += h + .04
    # borda irregular da cratera
    ns = 150; ds = [0, 1.2, 3.2, 6, 10, 16, 26, 44]; ys = [0, 1.4, 2.7, 3.3, 2.6, 0.2, -4, -9]
    S = np.linspace(0, T, ns + 1); P = np.zeros((len(ds), ns + 1, 3)); fa = rng.uniform(0, 6.28, 8)
    for j, (dd, yy) in enumerate(zip(ds, ys)):
        t = S / T * 2 * PI; r = np.sin(t * 5 + fa[0]) * .5 + np.sin(t * 11 + fa[1] + j) * .35 + np.sin(t * 23 + fa[2] - j * 2) * .25; w = min(1, j / 2)
        x, z, _, _ = c.ponto(S, d3 + dd, 0.0); P[j] = np.stack([x, y3 + yy + r * (.9 + .12 * dd) * w * .8, z], 1)
    P[:, -1] = P[:, 0]; du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); nn = np.cross(du, dv); nn /= np.maximum(1e-6, np.linalg.norm(nn, axis=2, keepdims=True)); nn = np.where(nn[..., 1:2] < 0, -nn, nn)
    M = [[('reg', 'reg3', 'reg2')[int((math.sin(j * 1.7 + i * .43) + math.sin(i * .19 + fa[3])) * .5 + 1.5) % 3] for i in range(ns + 1)] for j in range(len(ds))]
    A.grade(P, nn, P[..., [0, 2]], M)
    pedras = [pega(bolota((0, 0, 0), (r, r * .72, r * .9), m, rng, 1, .24)) for r, m in ((1.0, 'pedra'), (1.0, 'reg2'), (1.0, 'pedra'))]
    for _ in range(120):
        s, dd = rng.uniform(0, T), rng.uniform(.6, 14); x, z, nx, nz = (float(v) for v in c.ponto(s, d3 + dd)); yy = y3 + float(np.interp(dd, ds, ys)); A.poe(pedras[int(rng.integers(3))], (x, yy + .1, z), rng.uniform(0, 6.28), float(rng.uniform(.25, 1.15) ** 1.6 + .15))
    # ---- costelas da cúpula com luzes
    nc = 26; yb = y + 3.2
    curva_ = [(d + 1.8, yb), (d + 1.9, yb + 3.5), (d + 1.2, yb + 7.5), (d - .6, yb + 11.3), (d - 3.6, yb + 14.4), (d - 7.4, yb + 16.6)]
    for i in range(nc):
        s = T * (i + .5) / nc; pts = [tuple(float(v) for v in (lambda q, yy: (q[0], yy, q[1]))(c.ponto(s, dd), yy)) for dd, yy in curva_]; s2 = T * (i + 1.5) / nc
        A.objetos([tubo(pts, .17, 'branco', 5), caixa(*pts[-1], .7, .42, .7, 'grafite', .06, 1), caixa(pts[-1][0], pts[-1][1] - .26, pts[-1][2], .5, .1, .5, 'luz_b'), caixa(*pts[3], .34, .34, .34, 'luz_l' if i % 2 else 'luz_a', .05, 1)])
        for k, k2 in ((1, 3), (3, 5)):              # travessas em xis entre as costelas
            for (sa, ka, sb, kb) in ((s, k, s2, k2), (s2, k, s, k2)):
                (da, ya), (db, y_b) = curva_[ka], curva_[kb]; xa, za, _, _ = (float(v) for v in c.ponto(sa, da)); xb, zb, _, _ = (float(v) for v in c.ponto(sb, db)); A.objetos([cabo((xa, ya, za), (xb, y_b, zb), .055, 'cinza', 3)])
    for k in (3, 5):
        dd, yy = curva_[k]; A.varre(c, [(dd, yy - .13), (dd - .13, yy), (dd, yy + .13), (dd + .13, yy), (dd, yy - .13)], 'branco', passo=(6, 3))
    # ---- comporta dos gols, com placar e antenas
    vy = GH + .85; B = []
    for l in (1, -1):
        B += [caixa(l * 9.35, vy / 2, -1.0, 1.9, vy, 2.4, 'branco', .16, 2), caixa(l * 9.35, 1.0, .24, 1.5, 1.4, .10, 'grafite', .05, 1), caixa(l * 8.32, vy / 2, -.9, .18, vy, 2.0, 'grafite')] + [roda(caixa(l * 9.35, .55 + k * .42, .30, 1.7, .16, .04, 'laranja'), 0, 0, .5, (l * 9.35, .55 + k * .42, .30)) for k in range(3)]
        B += [caixa(l * 9.35, 3.9, .22, .28, 2.2, .06, 'luz_a' if l > 0 else 'luz_a', .03, 1), caixa(l * 9.35, vy + .9, -1.0, 1.5, 1.8, 1.9, 'cinza', .14, 1), cilindro((l * 9.35, vy + 2.0, -1.0), .16, .6, 'y', 'grafite', 8)]
        B += [roda(giro([(.05, 0), (.9, .16), (1.6, .52), (1.72, .62), (1.66, .64), (.9, .24), (.05, .08)], 'y', (l * 9.35, vy + 2.3, -1.0), 'branco', 16, tampa=False), .9, l * -.5, 0, (l * 9.35, vy + 2.3, -1.0)), caixa(l * 9.35 - l * .5, vy + 2.95, -.35, .16, .16, .16, 'luz_r')]
    B += [caixa(0, vy + .42, -1.0, 17.0, .95, 2.2, 'branco', .14, 2), caixa(0, vy + .42, .12, 15.5, .30, .06, 'laranja')] + [caixa(x, vy + .42, .13, .9, .5, .06, 'grafite') for x in np.linspace(-7, 7, 8)]
    B += [caixa(0, vy + 2.75, -1.1, 14.6, 3.5, 1.5, 'cinza', .18, 2), caixa(0, vy + 2.75, -.33, 13.7, 2.85, .08, 'preto')] + [caixa(x, vy + 4.62, -1.1, .5, .24, .5, 'luz_l', .05, 1) for x in (-6.6, -3.3, 0, 3.3, 6.6)]
    corpo = pega(*B)
    for s0 in (0.0, T / 2):
        A.modulo(corpo, c, s0, .1, 0.0, 0.0, dobra=False)
    O.extras['placar'] = [dict(x=0, y=vy + 2.75, z=-(O.L + .1 + .27), larg=13.3, alt=2.65, giro=0), dict(x=0, y=vy + 2.75, z=O.L + .1 + .27, larg=13.3, alt=2.65, giro=PI)]
    # ---- em volta: módulo de pouso, foguete, domos, painéis solares, antena, bandeira
    F = O.longe
    def chao_f(s, dd):
        x, z, nx, nz = (float(v) for v in c.ponto(s, d3 + dd)); return x, y3 + float(np.interp(dd, ds, ys)), z, math.atan2(-nx, -nz)
    x, yy, z, g = chao_f(-33, 7); F.poe(modulo_pouso(), (x, yy - .3, z), g + .5, 1.55)
    x, yy, z, g = chao_f(29, 17); F.poe(foguete(), (x, yy - .5, z), g, 1.12)
    domo = pega(giro([(5.2, -1), (5.2, .6), (5.0, .9), (4.8, 1.9), (4.0, 3.2), (2.7, 4.2), (1.2, 4.7), (.02, 4.8)], 'y', (0, 0, 0), ['grafite', 'laranja', 'branco', 'branco', 'branco', 'cinza', 'cinza'], 20, tampa=False), *[roda(caixa(0, 1.6, 4.95, 1.5, .9, .12, 'luz_l', .05, 1), 0, a, 0) for a in np.linspace(-1.2, 1.2, 5)], cilindro((0, 5.2, 0), .5, 1.0, 'y', 'cinza', 8), caixa(0, 5.9, 0, .4, .4, .4, 'luz_r'))
    for s, dd, e in ((-62, 8, 1.2), (-74, 11, .9), (58, 9, 1.1), (70, 12, .85), (T / 2 - 34, 8, 1.2), (T / 2 + 40, 9, 1.1), (T / 2 + 54, 12, .8)):
        x, yy, z, g = chao_f(s, dd); F.poe(domo, (x, yy - .6, z), g, e)
    pain = pega(cilindro((0, 1.4, 0), .12, 3.4, 'y', 'cinza', 6), *[roda(caixa(k * 2.35, 3.4, 0, 2.2, .10, 3.0, 'solar', .02, 1), .75, 0, 0, (0, 3.4, 0)) for k in (-1, 0, 1)], roda(caixa(0, 3.33, 0, 7.3, .08, .16, 'branco'), .75, 0, 0, (0, 3.4, 0)))
    for i, s in enumerate(list(np.linspace(-112, -90, 4)) + list(np.linspace(84, 108, 4)) + list(np.linspace(T / 2 + 70, T / 2 + 92, 4))):
        x, yy, z, g = chao_f(float(s), 5.5); F.poe(pain, (x, yy - .2, z), g, 1.0)
    ant = pega(cabo((-2, 0, 1.6), (0, 6, 0), .22, 'branco', 5), cabo((2, 0, 1.6), (0, 6, 0), .22, 'branco', 5), cabo((0, 0, -2), (0, 6, 0), .22, 'branco', 5), roda(giro([(.05, 0), (2.4, .35), (4.4, 1.35), (5.4, 2.15), (5.3, 2.25), (4.3, 1.5), (2.4, .5), (.05, .16)], 'y', (0, 6.4, 0), 'branco', 24, tampa=False), .95, 0, 0, (0, 6.4, 0)), roda(cabo((0, 6.4, 0), (0, 10.4, 0), .10, 'cinza', 4), .95, 0, 0, (0, 6.4, 0)), roda(caixa(0, 10.6, 0, .5, .5, .5, 'luz_r'), .95, 0, 0, (0, 6.4, 0)))
    for s, dd in ((-51, 13), (T / 2 - 58, 12)):
        x, yy, z, g = chao_f(s, dd); F.poe(ant, (x, yy - .4, z), g - .4, 1.15)
    for s in (19.5, T / 2 + 20):
        x, yy, z, g = chao_f(s, 4.5); F.objetos([cilindro((x, yy + 2.6, z), .07, 6.0, 'y', 'branco', 6), roda(caixa(x, yy + 5.55, z, 3.7, .07, .07, 'branco'), 0, g + .3, 0, (x, yy + 5.55, z))]); bandeira(F, (x, yy + 5.5, z), 3.6, 2.4, brasil, g + .3, 30, 20, .10)
    onda = lambda q: (math.cos(min(1, q) * PI) * .5 + .5); aro_ = lambda q: max(0, .35 + .65 * math.exp(-((q - .55) / .20) ** 2) - .35 * q ** 3) * (1 if q < .98 else 0)
    for cx, cz, rx, rz, h in ((-150, -400, 210, 90, 60), (130, -440, 230, 90, 52), (380, -240, 120, 170, 66), (420, 100, 100, 200, 56), (250, 400, 200, 110, 62), (-110, 450, 230, 90, 54), (-420, 230, 110, 190, 64), (-430, -140, 100, 180, 58)):
        monte(F, cx, cz, rx, rz, h, [(0, ['reg2', 'reg', 'reg3', 'reg'])], onda, 50, 14, rng.uniform(-.3, .3), y0=-6, rugoso=.30, rng=rng)
    B2 = Acervo(); n = 40; P = np.zeros((2, n + 1, 3))
    for j, r in enumerate((60, 700)):
        for i in range(n + 1):
            a = i / n * 2 * PI; P[j, i] = (math.cos(a) * r * (1.2 if j == 0 else 1), y3 - 9.5, math.sin(a) * r * (1.6 if j == 0 else 1))
    F.grade(P, np.broadcast_to(np.array([0, 1.0, 0]), P.shape).copy(), P[..., [0, 2]] * .3, 'reg2')
    O.termina(dict(dir=(.70, .52, .40), cor='#fff7ea', forca=2.7, angulo=.6), ('#07080d', '#0d0f16', .5), emi=6)


def modulo_pouso():
    """Módulo de pouso com pernas e manta dourada."""
    o = [giro([(2.15, 1.3), (2.15, 2.7)], 'y', (0, 0, 0), 'ouro', 8), caixa(0, 1.28, 0, 2.2, .3, 2.2, 'grafite', .05, 1), giro([(.35, 1.25), (.75, .45)], 'y', (0, 0, 0), 'preto', 14, tampa=False)]
    for k in range(4):
        a = PI / 4 + k * PI / 2; cx, cz = math.cos(a), math.sin(a)
        o += [cabo((cx * 1.9, 2.4, cz * 1.9), (cx * 3.7, .15, cz * 3.7), .10, 'ouro', 5), cabo((cx * 1.9, 1.4, cz * 1.9), (cx * 3.4, .5, cz * 3.4), .07, 'cinza', 4), giro([(.02, .12), (.52, .04), (.52, 0)], 'y', (cx * 3.75, 0, cz * 3.75), 'ouro', 12, tampa=False)]
    o += [giro([(1.5, 2.75), (1.75, 3.2), (1.75, 4.1), (1.2, 4.75), (.5, 4.9), (.02, 4.95)], 'y', (0, 0, 0), ['branco', 'cinza', 'branco', 'cinza', 'branco'], 8, tampa=False), caixa(0, 3.6, 1.55, 1.3, 1.5, .7, 'branco', .12, 1), caixa(-.38, 3.95, 1.92, .5, .42, .06, 'luz_l', .02, 1), caixa(.38, 3.95, 1.92, .5, .42, .06, 'luz_l', .02, 1), caixa(0, 3.15, 1.93, .75, .75, .06, 'grafite', .02, 1), caixa(0, 2.05, 2.2, .9, 1.4, .06, 'preto')]
    o += [cabo((1.0, 4.7, 0), (1.5, 5.9, .3), .04, 'cinza', 4), giro([(.02, 0), (.45, .14), (.5, .2)], 'y', (1.5, 5.9, .3), 'branco', 12, tampa=False), cabo((-.8, 4.7, .2), (-.8, 6.2, .2), .03, 'cinza', 4), caixa(-.8, 6.25, .2, .14, .14, .14, 'luz_r')]
    return pega(*o)


def foguete():
    """Foguete de história em quadrinhos: branco, bico e aletas laranja."""
    per = [(1.1, 1.6), (2.2, 4.0), (3.0, 8.0), (3.15, 11.5), (2.9, 15.0), (2.25, 18.5), (1.25, 21.6), (.45, 23.6), (.12, 24.6)]
    o = [giro(per, 'y', (0, 0, 0), ['grafite', 'branco', 'branco', 'branco', 'azul', 'branco', 'laranja', 'laranja'], 24, tampa=False), cilindro((0, 25.4, 0), .07, 1.8, 'y', 'laranja', 5), caixa(0, 26.4, 0, .3, .3, .3, 'luz_r'), giro([(.8, 1.8), (1.25, .7)], 'y', (0, 0, 0), 'preto', 16, tampa=False)]
    for k in range(3):
        a = k * 2 * PI / 3 + .4; v = [(2.4, 5.2, .14), (2.95, 9.0, .10), (5.2, 3.6, .08), (5.6, 0, .14), (4.7, 0, .14), (4.0, 3.0, .12)]; ps = [(x, y, z) for x, y, z in v] + [(x, y, -z) for x, y, z in v]
        o.append(roda(malha(ps, [(0, 1, 2, 5), (2, 3, 4, 5), (11, 8, 7, 6), (11, 10, 9, 8)] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)], 'laranja', suave=False), 0, a, 0))
    for y_, r in ((14.2, 2.98), (10.6, 3.13)):
        o += [cilindro((0, y_, r), 1.0, .24, 'z', 'laranja', 18), cilindro((0, y_, r + .10), .74, .2, 'z', 'luz_l', 18)]
    return pega(*o)


FAZ = dict(coliseu=coliseu, maracana=maracana, toquio=toquio, antartida=antartida, lua=lua)

if __name__ == '__main__':
    ids = [a for a in sys.argv[1:] if a in FAZ] or list(FAZ)
    for i in ids:
        FAZ[i]()
