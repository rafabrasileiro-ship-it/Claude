# Os cinco estádios do Autobol. Gera src/main/assets/modelos/estadio_<id>.glb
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
        arq = os.path.join(RAIZ, 'modelos', f'estadio_{self.id}.glb')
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
    d, y = arquibancada(A, c, 1.75, 2.95, 7, .95, .50, 'travertino_esc', 'assento1', lados, O.lug, corr, .95, 'degrau', O.rng, 1.5, 0)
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
    d, y = arquibancada(A, c, d, y, 8, .95, .60, 'travertino_esc', 'assento2', tudo, O.lug, corr2, 1.0, 'degrau', O.rng, 1.5, 1)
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


FAZ = dict(coliseu=coliseu)

if __name__ == '__main__':
    ids = [a for a in sys.argv[1:] if a in FAZ] or list(FAZ)
    for i in ids:
        FAZ[i]()
