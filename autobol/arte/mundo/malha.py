# Construções paradas do mundo: paredes, telhados, caixas, tubos. Cada superfície ganha um pedaço ("carta") de um atlas de luz, que luz.py preenche.
from base import *  # noqa
import json

# camada da textura -> quantos metros uma repetição cobre
CAMADAS = dict(reboco=4.0, reboco_gasto=4.0, reboco_tijolo=4.0, pedra_amarela=2.6, pedra_solta=3.0, pedra_cinza=3.0, pedra_clara=3.0, tijolo=2.4, telha=2.6, telha_velha=4.2,
               calcamento=2.2, piazza=2.6, laje=2.8, asfalto=5.0, cascalho=3.4, madeira=1.5, marmore=4.0, liso=4.0)
IND = {n: i for i, n in enumerate(CAMADAS)}
PECA = json.load(open(os.path.join(TRAB, 'fachadas.json'))) if os.path.exists(os.path.join(TRAB, 'fachadas.json')) else {}


def rgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


class Carta:
    """Pedaço do atlas de luz: ponto = O + U*s + V*t, com s e t de 0 a 1."""
    __slots__ = tuple('O U V N w h x y beiral'.split())

    def __init__(self, O, U, V, N, w, h, beiral=None):
        self.O, self.U, self.V, self.N, self.w, self.h, self.beiral = np.array(O, 'f8'), np.array(U, 'f8'), np.array(V, 'f8'), np.array(N, 'f8'), int(w), int(h), beiral


class Malha:
    def __init__(self, nome):
        self.nome = nome; self.cartas = []; self.G = {g: dict(pos=[], uv=[], ca=[], st=[], cor=[], cam=[], idx=[[], [], []], n=0) for g in ('muro', 'vao', 'grade')}
        self.solidos, self.copas, self.luzes, self.batidas, self.rng, self.bloco = [], [], [], [], np.random.RandomState(7), 0

    def carta(self, O, U, V, dens=.45, N=None, ma=96, beiral=None):
        lu, lv = np.linalg.norm(U), np.linalg.norm(V); w, h = (int(np.clip(round(l / dens) + 1, 2, ma)) for l in (lu, lv))
        if N is None:
            N = np.cross(U, V); N = N / max(np.linalg.norm(N), 1e-9)
        self.cartas.append(Carta(O, U, V, N, w, h, beiral)); return len(self.cartas) - 1

    def poli(self, P, uv, cor, ca, st, cam=0, prio=0, g='muro', tri=None):
        """Polígono convexo (ou lista de triângulos) com os vértices dados. ca: carta (uma só ou uma por vértice)."""
        G = self.G[g]; P = np.asarray(P, 'f8'); k = len(P); n = G['n']; G['pos'].append(P); G['uv'].append(np.asarray(uv, 'f8')); G['ca'].append(np.full(k, ca) if np.isscalar(ca) else np.asarray(ca)); G['st'].append(np.asarray(st, 'f8'))
        c = np.asarray(cor, 'f8'); G['cor'].append(np.tile(c, (k, 1)) if c.ndim == 1 else c); G['cam'].append(np.full(k, cam))
        t = [(0, i, i + 1) for i in range(1, k - 1)] if tri is None else tri
        G['idx'][prio].extend((n + a, n + b, n + c, self.bloco) for a, b, c in t); G['n'] += k

    def quad(self, A, B, C, D, camada, cor, dens=.45, prio=0, uv=None, giro=0, desl=(0, 0), carta=None):
        """Quatro cantos no sentido anti-horário visto de fora. A textura segue AB (horizontal) e AD (vertical)."""
        A, B, C, D = (np.asarray(p, 'f8') for p in (A, B, C, D)); m = CAMADAS[camada]; lu, lv = np.linalg.norm(B - A), np.linalg.norm(D - A)
        if uv is None:
            q = np.array([[0, 0], [np.linalg.norm(B - A), 0], [0, 0], [0, lv]]) / m; U = (B - A) / max(lu, 1e-9); W = (D - A) - U * ((D - A) @ U); W = W / max(np.linalg.norm(W), 1e-9)
            q = np.array([[(p - A) @ U, (p - A) @ W] for p in (A, B, C, D)]) / m + np.asarray(desl); uv = q[:, ::-1] if giro else q
        if carta is None:
            ca = self.carta(A, B - A, D - A, dens, N=np.cross(B - A, D - A) / max(np.linalg.norm(np.cross(B - A, D - A)), 1e-9)); st = np.array([[0, 0], [1, 0], [1, 1], [0, 1.]])
            U, V = B - A, D - A; g = np.array([[U @ U, U @ V], [U @ V, V @ V]]); st[2] = np.linalg.lstsq(g, np.array([(C - A) @ U, (C - A) @ V]), rcond=None)[0].clip(0, 1)
        else:
            ca, st = carta
        self.poli([A, B, C, D], uv, cor, ca, st, IND[camada], prio); return ca

    def tri(self, A, B, C, camada, cor, dens=.45, prio=0, desl=(0, 0)):
        A, B, C = (np.asarray(p, 'f8') for p in (A, B, C)); m = CAMADAS[camada]; U = B - A; lu = np.linalg.norm(U); U = U / max(lu, 1e-9); W = (C - A) - U * ((C - A) @ U); lw = np.linalg.norm(W); W = W / max(lw, 1e-9)
        k = (C - A) @ U; O = A + U * min(0, k); tot = max(lu, k) - min(0, k); ca = self.carta(O, U * tot, W * lw, dens, N=np.cross(U, W)); st = [[(p - O) @ U / tot, (p - O) @ W / lw] for p in (A, B, C)]
        self.poli([A, B, C], [[(p - A) @ U / m + desl[0], (p - A) @ W / m + desl[1]] for p in (A, B, C)], cor, ca, st, IND[camada], prio)

    def parede(self, a, b, y0, y1, camada, cor, dens=.45, prio=0, topo=None, beiral=None, desl=(0, 0), desenha=True):
        return Parede(self, a, b, y0, y1, camada, cor, dens, prio, topo, beiral, desl, desenha)

    def caixa(self, cx, cz, y0, y1, w, d, ang, camada, cor, dens=.6, prio=1, fundo=False, solido=False, topo=None):
        """Caixa em pé, girada. ang em radianos: direção da largura."""
        u = np.array([math.cos(ang), math.sin(ang)]); v = np.array([-u[1], u[0]]); c = np.array([cx, cz]); q = [c - u * w / 2 + v * d / 2, c + u * w / 2 + v * d / 2, c + u * w / 2 - v * d / 2, c - u * w / 2 - v * d / 2]; p = lambda k, y: (q[k][0], y, q[k][1])
        for i in range(4):
            j = (i + 1) % 4; self.quad(p(i, y0), p(j, y0), p(j, y1), p(i, y1), camada, cor, dens, prio)
        self.quad(p(0, y1), p(1, y1), p(2, y1), p(3, y1), *(topo or (camada, cor)), dens, prio)
        if fundo:
            self.quad(p(3, y0), p(2, y0), p(1, y0), p(0, y0), camada, np.asarray(cor) * .7, dens, prio)
        if solido:
            self.solidos.append(('caixa', cx, cz, u[0], u[1], w / 2, d / 2, y1, y1))
        return q

    def tubo(self, p0, p1, r0, r1, n, camada, cor, prio=1, tampa=False, dens=.8):
        """Cilindro ou cone entre dois pontos. A luz é uma carta em volta."""
        p0, p1 = np.asarray(p0, 'f8'), np.asarray(p1, 'f8'); e = p1 - p0; L = np.linalg.norm(e); e /= max(L, 1e-9); a = np.array([1.0, 0, 0]) if abs(e[0]) < .8 else np.array([0, 0, 1.0]); x = np.cross(a, e); x /= np.linalg.norm(x); z = np.cross(e, x); m = CAMADAS[camada]
        f = lambda c, r, k: c + (x * math.cos(2 * math.pi * k / n) + z * math.sin(2 * math.pi * k / n)) * r; per = 2 * math.pi * max(r0, r1)
        for k in range(n):
            A, B, C, D = f(p0, r0, k), f(p0, r0, k + 1), f(p1, r1, k + 1), f(p1, r1, k); q = [[k / n * per / m, 0], [(k + 1) / n * per / m, 0], [(k + 1) / n * per / m, L / m], [k / n * per / m, L / m]]
            if r1 < 1e-3:
                self.tri(A, B, C, camada, cor, dens, prio)
            else:
                self.quad(A, B, C, D, camada, cor, dens, prio, uv=q)
        if tampa:
            T = [f(p1, r1, k) for k in range(n)]; c = np.mean(T, 0); ca = self.carta(c - x * r1 - z * r1, x * 2 * r1, z * 2 * r1, dens, N=e); self.poli(T, [[(t - c) @ x / m, (t - c) @ z / m] for t in T], cor, ca, [[((t - c) @ x / r1 + 1) / 2, ((t - c) @ z / r1 + 1) / 2] for t in T], IND[camada], prio)

    def peca(self, C, u, n, nome, w=None, h=None, cor=(1, 1, 1), g='grade', prio=1, luz=None, lados=1):
        """Peça do atlas solta no ar (grade, flores). C: centro da base; u: para a direita; n: para fora."""
        P = PECA[nome]; w = w or P['m'][0]; h = h or P['m'][1]; C = np.asarray(C, 'f8'); U = np.array([u[0], 0, u[1]]); Y = np.array([0, 1., 0]); a, b, c, d = C - U * w / 2, C + U * w / 2, C + U * w / 2 + Y * h, C - U * w / 2 + Y * h; x0, y0, x1, y1 = P['uv']
        ca, st = luz or (self.carta(a, b - a, d - a, .8, N=np.array([n[0], 0, n[1]])), [[0, 0], [1, 0], [1, 1], [0, 1]]); self.poli([a, b, c, d], [[x0, y1], [x1, y1], [x1, y0], [x0, y0]], cor, ca, st, 0, prio, g)

    def fecha(self):
        """Junta as listas em vetores."""
        for g, G in self.G.items():
            if G['n']:
                for k in ('pos', 'uv', 'st', 'cor'):
                    G[k] = np.concatenate(G[k])
                G['ca'] = np.concatenate(G['ca']).astype(int); G['cam'] = np.concatenate(G['cam']).astype(int); G['idx'] = [np.array(i, 'i8').reshape(-1, 4) for i in G['idx']]
        return self


class Parede:
    """Parede vertical entre a e b (x, z), vista de fora com a à esquerda. Serve de base para janelas, molduras e caixas."""

    def __init__(self, M, a, b, y0, y1, camada, cor, dens, prio, topo, beiral, desl, desenha):
        self.M = M; self.a, self.b = np.asarray(a, 'f8'), np.asarray(b, 'f8'); self.L = np.linalg.norm(self.b - self.a); self.u = (self.b - self.a) / max(self.L, 1e-9); self.n = np.array([-self.u[1], self.u[0]]); self.y0, self.y1, self.cor = y0, y1, np.asarray(cor, 'f8'); self.topo = topo or y1; self.camada = camada
        N = np.array([self.n[0], 0, self.n[1]]); self.ca = M.carta(self.p(0, y0), self.p(self.L, y0) - self.p(0, y0), np.array([0, self.topo - y0, 0]), dens, N=N, beiral=beiral); m = CAMADAS[camada]
        if desenha:
            q = [(0, y0), (self.L, y0), (self.L, y1), (0, y1)]
            if topo:
                q = [(0, y0), (self.L, y0), (self.L, y1), (self.L / 2, topo), (0, y1)]
            M.poli([self.p(s, y) for s, y in q], [[s / m + desl[0], y / m + desl[1]] for s, y in q], cor, self.ca, [self.st(s, y) for s, y in q], IND[camada], prio)

    def p(self, s, y, off=0.0):
        q = self.a + self.u * s + self.n * off; return np.array([q[0], y, q[1]])

    def st(self, s, y):
        return [min(1, max(0, s / self.L)), min(1, max(0, (y - self.y0) / max(self.topo - self.y0, 1e-6)))]

    def vao(self, s, y, nome, w=None, h=None, off=.03, prio=1, acende=None, g='vao', cor=None):
        """Janela ou porta: s = centro, y = base."""
        P = PECA[nome]; w = w or P['m'][0]; h = h or P['m'][1]; x0, v0, x1, v1 = P['uv']; q = [(s - w / 2, y), (s + w / 2, y), (s + w / 2, y + h), (s - w / 2, y + h)]
        self.M.poli([self.p(a, b, off) for a, b in q], [[x0, v1], [x1, v1], [x1, v0], [x0, v0]], self.cor if cor is None else cor, self.ca, [self.st(a, b) for a, b in q], self.M.rng.randint(255) if acende is None else acende, prio, g)

    def faixa(self, s0, s1, y0, y1, off, camada, cor, prio=1):
        m = CAMADAS[camada]; q = [(s0, y0), (s1, y0), (s1, y1), (s0, y1)]; self.M.poli([self.p(a, b, off) for a, b in q], [[a / m, b / m] for a, b in q], cor, self.ca, [self.st(a, b) for a, b in q], IND[camada], prio)

    def caixa(self, s0, s1, y0, y1, off, camada, cor, prio=2, faces='ftbl', de=0.0):
        """Saliência na parede: f frente, t topo, b baixo, l lados. A luz vem da própria parede."""
        c = np.asarray(cor, 'f8'); m = CAMADAS[camada]; M = self.M
        if 'f' in faces:
            self.faixa(s0, s1, y0, y1, off, camada, c, prio)
        L = [self.st(s0, y0), self.st(s1, y0), self.st(s1, y1), self.st(s0, y1)]; uv = lambda x, y: [[0, 0], [x / m, 0], [x / m, y / m], [0, y / m]]; w, d, h = s1 - s0, off - de, y1 - y0
        if 't' in faces:
            M.poli([self.p(s0, y1, off), self.p(s1, y1, off), self.p(s1, y1, de), self.p(s0, y1, de)], uv(w, d), np.minimum(c * 1.18, 1.3), self.ca, [L[3], L[2], L[2], L[3]], IND[camada], prio)
        if 'b' in faces:
            M.poli([self.p(s0, y0, de), self.p(s1, y0, de), self.p(s1, y0, off), self.p(s0, y0, off)], uv(w, d), c * .55, self.ca, [L[0], L[1], L[1], L[0]], IND[camada], prio)
        if 'l' in faces:
            M.poli([self.p(s0, y0, de), self.p(s0, y0, off), self.p(s0, y1, off), self.p(s0, y1, de)], uv(d, h), c * .85, self.ca, [L[0], L[0], L[3], L[3]], IND[camada], prio); M.poli([self.p(s1, y0, off), self.p(s1, y0, de), self.p(s1, y1, de), self.p(s1, y1, off)], uv(d, h), c * .9, self.ca, [L[1], L[1], L[2], L[2]], IND[camada], prio)
