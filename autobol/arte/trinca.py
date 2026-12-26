"""Vidro trincado: tex/trinca.webp (512 x 512, 1,7 m de lado, pancada no meio).
Vermelho: as linhas. Verde: para que lado cada caco inclinou. Azul: distância do caco até a pancada (os mais perto caem primeiro).
Uso: python arte/trinca.py"""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw

S, T = 2048, 512
AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '..', 'src', 'main', 'assets', 'tex', 'trinca.webp')


def gera(semente=11):
    rnd = random.Random(semente); M = S / 2; N = 17; ang = sorted((i + rnd.uniform(-.34, .34)) / N * 2 * math.pi for i in range(N)); raios = []
    for a in ang:                                                   # rachaduras que saem da pancada: retas curtas com quinas
        p, r, d, fim = [(0.0, a)], 0.0, a, rnd.uniform(.55, 1.5) * M
        while r < fim:
            passo = rnd.uniform(38, 120) * (.5 + r / M); d += rnd.gauss(0, .13) + (a - d) * .25; x = p[-1][0] * math.cos(p[-1][1]) + passo * math.cos(d); y = p[-1][0] * math.sin(p[-1][1]) + passo * math.sin(d); r = math.hypot(x, y); p.append((r, math.atan2(y, x)))
        raios.append(p)

    def em(p, r):                                                   # ângulo da rachadura p no raio r
        for (r0, a0), (r1, a1) in zip(p, p[1:]):
            if r0 <= r <= r1:
                t = (r - r0) / max(1e-6, r1 - r0); da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi; return a0 + da * t if r0 > 0 else a1
        return None

    xy = lambda r, a: (M + r * math.cos(a), M + r * math.sin(a)); im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im); lin = lambda p, w, c=255: d.line([xy(*q) for q in p], fill=c, width=w, joint='curve')
    for p in raios:
        for u, v in zip(p, p[1:]):
            lin([u, v], max(4, round(9 - 5 * u[0] / M)))
    k, r = 0, 26.0
    while r < 1.25 * M:                                             # anéis quebrados, cada pedaço de uma rachadura até a vizinha
        for i, p in enumerate(raios):
            q = raios[(i + 1) % N]; r0, r1 = r * rnd.uniform(.90, 1.10), r * rnd.uniform(.90, 1.10); a, b = em(p, r0), em(q, r1)
            if a is None or b is None or rnd.random() > (.97 if r < 300 else .97 - .75 * (r - 300) / M):
                continue
            da = (b - a + math.pi) % (2 * math.pi) - math.pi; m = ((r0 + r1) / 2 * rnd.uniform(.95, 1.0), a + da * rnd.uniform(.35, .65)); lin([(r0, a), m, (r1, b)], 5 if r < 500 else 4)
            if rnd.random() < .35 and r > 60:                       # galho
                c = m; e = (r * rnd.uniform(1.18, 1.42), a + da * rnd.uniform(.2, .8)); lin([c, e], 4)
        r *= rnd.uniform(1.27, 1.48); k += 1
    linha = np.asarray(im).copy()
    # cacos: cada região entre as linhas ganha uma inclinação e a distância média até o meio
    reg = Image.fromarray(np.where(linha > 60, 255, 0).astype(np.uint8)).resize((T * 2, T * 2), Image.BOX).point(lambda v: 255 if v > 40 else 0).convert('I'); A = np.asarray(reg).astype(np.int64); L = np.zeros_like(A); n = 0; px = reg.load()
    fila = np.argwhere(A == 0); feito = A != 0; H = A.shape[0]; yy, xx = np.mgrid[0:H, 0:H]; incl, dist = np.zeros(A.shape, np.float32), np.zeros(A.shape, np.float32); rot = np.zeros(A.shape, np.int32)
    for (y, x) in fila:
        if feito[y, x]:
            continue
        n += 1; pilha = [(y, x)]; feito[y, x] = True; membros = []
        while pilha:
            v, u = pilha.pop(); membros.append((v, u))
            for b, c in ((v + 1, u), (v - 1, u), (v, u + 1), (v, u - 1)):
                if 0 <= b < H and 0 <= c < H and not feito[b, c]:
                    feito[b, c] = True; pilha.append((b, c))
        q = np.array(membros); rot[q[:, 0], q[:, 1]] = n; r = np.hypot(q[:, 0] - H / 2, q[:, 1] - H / 2).mean() / (H / 2); incl[q[:, 0], q[:, 1]] = rnd.random(); dist[q[:, 0], q[:, 1]] = min(1, r)
    # as linhas ficam com o valor do caco vizinho, para a cor não mudar em cima delas
    for _ in range(14):
        v = rot == 0
        if not v.any():
            break
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(rot, (dy, dx), (0, 1)); t = (rot == 0) & (s != 0); rot[t] = s[t]; incl[t] = np.roll(incl, (dy, dx), (0, 1))[t]; dist[t] = np.roll(dist, (dy, dx), (0, 1))[t]
    P = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((T, T), Image.NEAREST))
    R = np.asarray(Image.fromarray(linha).resize((T, T), Image.BOX)).astype(np.float32) / 255; y, x = np.mgrid[0:T, 0:T]; r = np.hypot(x - T / 2, y - T / 2) / (T / 2); R = np.clip(R * 1.5, 0, 1); R = np.maximum(R, np.clip(1 - r / .022, 0, 1) * .9)
    return np.dstack([(R * 255).astype(np.uint8), P(incl), P(dist)]), n


if __name__ == '__main__':
    img, n = gera(); saida = os.environ.get('SAIDA_TEX', SAIDA); Image.fromarray(img).save(saida, lossless=True, quality=90, method=6); print(saida, os.path.getsize(saida) // 1024, 'KB', n, 'cacos')
