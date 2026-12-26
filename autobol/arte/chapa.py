# Textura da lataria batida, feita por contas (nada baixado): tex/chapa.jpg, que se repete sem emenda.
#   vermelho e verde = inclinação das dobras do metal (0,5 = plano); azul = onde a tinta sai primeiro (riscos deitados e lascas).
#   python arte/chapa.py
import os

import numpy as np
from PIL import Image

N = 512
SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets', 'tex', 'chapa.jpg')
sorte = np.random.default_rng(41)


def ruido(u, v, pu, pv, semente):
    """Ruído de Perlin que se repete a cada volta; pu, pv = quantas ondas por volta. u, v de 0 a 1 (podem estar entortados)."""
    r = np.random.default_rng(semente); a = r.uniform(0, 2 * np.pi, (pv, pu)); gx, gy = np.cos(a), np.sin(a)
    x, y = u * pu, v * pv; i, j = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - i, y - j; s = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    p = lambda di, dj: gx[(j + dj) % pv, (i + di) % pu] * (fx - di) + gy[(j + dj) % pv, (i + di) % pu] * (fy - dj)
    a0 = p(0, 0) + s(fx) * (p(1, 0) - p(0, 0)); a1 = p(0, 1) + s(fx) * (p(1, 1) - p(0, 1)); return (a0 + s(fy) * (a1 - a0)) * 1.5


v, u = np.mgrid[0:N, 0:N] / N
# dobras: cristas vivas em várias escalas, entortadas para não parecerem quadriculadas
wx, wy = ruido(u, v, 3, 3, 1) * .10, ruido(u, v, 3, 3, 2) * .10; alt = np.zeros((N, N))
for k, (p, f) in enumerate(((3, 1.0), (5, .62), (9, .34), (17, .13))):
    n = ruido(u + wx, v + wy, p, p, 10 + k); alt += f / p * (np.abs(n) * 1.7 - .55 * np.abs(ruido(u + wy, v - wx, p, p, 30 + k)))
gx = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * N / 2; gy = (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * N / 2
e = np.percentile(np.hypot(gx, gy), 97); print('inclinação de 97%:', round(float(e), 3)); gx, gy = np.clip(gx / e, -1, 1), np.clip(gy / e, -1, 1)
# tinta: riscos compridos na horizontal, com começo e fim, e lascas pequenas
risco = np.zeros((N, N))
for k in range(150):
    y0, x0, c = sorte.integers(0, N), sorte.integers(0, N), int(sorte.uniform(40, 380)); larg, forca, cai = sorte.uniform(.4, 2.0), sorte.uniform(.35, 1), sorte.uniform(-.05, .05); xs = np.arange(c); perfil = forca * np.minimum(1, np.minimum(xs, c - xs) / 24.)
    for d in range(-4, 5):
        y = (y0 + d + np.round(xs * cai).astype(int)) % N; x = (x0 + xs) % N; risco[y, x] = np.maximum(risco[y, x], perfil * np.exp(-(d / larg) ** 2))
v1 = v + ruido(u, v, 2, 3, 57) * .035                     # arranhões compridos e finos, do palmo ao milímetro, quase deitados; as lascas só mordem as beiras
raspa = sum(f * ruido(u + .4 * k, v1, p, q, 60 + k) for k, (p, q, f) in enumerate(((2, 9, .75), (3, 21, 1.0), (6, 44, .85), (13, 90, .60), (29, 150, .40))))
lasca = ruido(u, v, 23, 31, 71) * .45 + ruido(u, v, 57, 71, 72) * .35
campo = raspa + lasca * .8 + risco * .8; ordem = np.argsort(np.argsort(campo.ravel())).reshape(N, N) / (N * N - 1.)      # valores espalhados por igual de 0 a 1: o jogo escolhe a fração que sai
img = np.stack([gx * .5 + .5, gy * .5 + .5, ordem], 2); Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype('u1')).save(SAIDA, quality=88, subsampling=0); print(SAIDA, os.path.getsize(SAIDA) // 1024, 'KB')
