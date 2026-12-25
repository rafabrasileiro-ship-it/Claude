# Mundo aberto do Autobol: ferramentas comuns (grade do relevo, ruído, curvas, caminhos).
# A ilha é original; os lugares só emprestam o clima da Toscana e do litoral italiano.
#
# Coordenadas do jogo: x para leste, z para o sul, y para cima, em metros. O mar fica em y = 0.

import math
import os
import sys

import numpy as np
from numba import njit, prange

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
SAIDA = os.path.join(AQUI, '..', '..', 'src', 'main', 'assets')
TRAB = os.environ.get('TRAB_MUNDO', os.path.join(AQUI, '.trabalho'))
os.makedirs(TRAB, exist_ok=True)

LADO = 3200.0            # a grade vai de -1600 a 1600 nos dois eixos
N = 1024                 # relevo de base: um ponto a cada 3,125 m
PASSO = LADO / N
EIXO = np.linspace(-LADO / 2, LADO / 2, N + 1)


def grade():
    """X, Z de cada ponto; linhas = z, colunas = x."""
    return np.meshgrid(EIXO, EIXO)


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


@njit(cache=True)
def _h(ix, iz, s):
    n = (ix * 374761393 + iz * 668265263 + s * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = (n ^ (n >> 16)) & 0xFFFFFFFF
    return n / 4294967295.0 * 6.283185307179586


@njit(parallel=True, cache=True)
def perlin(X, Z, s):
    """Ruído de gradiente em [-1, 1] com as derivadas em x e z."""
    V, DX, DZ = np.empty_like(X), np.empty_like(X), np.empty_like(X)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            x, z = X[i, j], Z[i, j]
            ix, iz = int(math.floor(x)), int(math.floor(z))
            fx, fz = x - ix, z - iz
            u, v = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fz * fz * fz * (fz * (fz * 6 - 15) + 10)
            du, dv = 30 * fx * fx * (fx * (fx - 2) + 1), 30 * fz * fz * (fz * (fz - 2) + 1)
            a0, a1, a2, a3 = _h(ix, iz, s), _h(ix + 1, iz, s), _h(ix, iz + 1, s), _h(ix + 1, iz + 1, s)
            g0x, g0z, g1x, g1z = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
            g2x, g2z, g3x, g3z = math.cos(a2), math.sin(a2), math.cos(a3), math.sin(a3)
            a, b = g0x * fx + g0z * fz, g1x * (fx - 1) + g1z * fz
            c, d = g2x * fx + g2z * (fz - 1), g3x * (fx - 1) + g3z * (fz - 1)
            k0, k1, k2, k3 = a, b - a, c - a, a - b - c + d
            V[i, j] = (k0 + u * k1 + v * k2 + u * v * k3) * 1.5
            DX[i, j] = (g0x + u * (g1x - g0x) + v * (g2x - g0x) + u * v * (g0x - g1x - g2x + g3x) + du * (k1 + v * k3)) * 1.5
            DZ[i, j] = (g0z + u * (g1z - g0z) + v * (g2z - g0z) + u * v * (g0z - g1z - g2z + g3z) + dv * (k2 + u * k3)) * 1.5
    return V, DX, DZ


def fbm(X, Z, onda, s, oitavas=5, ganho=.5, amortece=0.0):
    """Soma de ruídos; onda = tamanho da maior (m). amortece > 0 alisa as encostas íngremes (parece erosão)."""
    v = np.zeros_like(X); dx = np.zeros_like(X); dz = np.zeros_like(X); a, f = 1.0, 1.0 / onda; total = 0.0
    c, sn = math.cos(.6), math.sin(.6); x, z = X.astype('f8'), Z.astype('f8')
    for k in range(oitavas):
        n, gx, gz = perlin(x * f + 17.3 * k, z * f - 9.1 * k, s + k)
        if amortece:
            dx += gx * a; dz += gz * a
            v += a * n / (1 + amortece * (dx * dx + dz * dz))
        else:
            v += a * n
        total += a; a *= ganho; f *= 2.0
        x, z = c * x - sn * z, sn * x + c * z
    return v / total


def catmull(P, passo=4.0, fecha=False):
    """Curva que passa pelos pontos, amostrada a cada `passo` metros."""
    P = np.asarray(P, 'f8'); n = len(P); sai = []
    k = n if fecha else n - 1
    for i in range(k):
        if fecha:
            a, b, c, d = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        else:
            a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, n - 1)]
        m = max(2, int(np.linalg.norm(c - b) / 2)); t = np.linspace(0, 1, m, endpoint=False)[:, None]
        # tangentes com passo centrípeto: não dá laço quando os pontos estão desiguais
        t01, t12, t23 = (max(np.linalg.norm(q - p), 1e-6) ** .5 for p, q in ((a, b), (b, c), (c, d)))
        m1 = c - b + t12 * ((b - a) / t01 - (c - a) / (t01 + t12)); m2 = c - b + t12 * ((d - c) / t23 - (d - b) / (t12 + t23))
        sai.append((2 * b - 2 * c + m1 + m2) * t ** 3 + (-3 * b + 3 * c - 2 * m1 - m2) * t ** 2 + m1 * t + b)
    q = np.concatenate(sai + ([] if fecha else [P[-1:]]))
    return reamostra(q, passo, fecha)


def reamostra(q, passo, fecha=False):
    """Pontos igualmente espaçados ao longo da linha."""
    q = np.asarray(q, 'f8')
    if fecha:
        q = np.concatenate([q, q[:1]])
    d = np.concatenate([[0], np.cumsum(np.hypot(*(np.diff(q[:, :2], axis=0).T)))])
    n = max(1, int(round(d[-1] / passo))); s = np.linspace(0, d[-1], n + 1)
    r = np.stack([np.interp(s, d, q[:, k]) for k in range(q.shape[1])], 1)
    return r[:-1] if fecha else r


@njit(parallel=True, cache=True)
def dentro_poligono(X, Z, P):
    """Distância com sinal até a borda do polígono: positiva do lado de dentro."""
    D = np.empty_like(X); n = len(P)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            x, z = X[i, j], Z[i, j]; m = 1e18; c = False; k = n - 1
            for a in range(n):
                x0, z0, x1, z1 = P[k, 0], P[k, 1], P[a, 0], P[a, 1]
                ex, ez = x1 - x0, z1 - z0; t = ((x - x0) * ex + (z - z0) * ez) / max(ex * ex + ez * ez, 1e-12)
                t = min(1.0, max(0.0, t)); dx, dz = x - x0 - t * ex, z - z0 - t * ez; m = min(m, dx * dx + dz * dz)
                if (z1 > z) != (z0 > z) and x < (x0 - x1) * (z - z1) / (z0 - z1) + x1:
                    c = not c
                k = a
            D[i, j] = math.sqrt(m) * (1 if c else -1)
    return D


@njit(parallel=True, cache=True)
def perto_da_linha(X, Z, P):
    """Distância até a linha e posição ao longo dela (índice com fração)."""
    D, T = np.empty_like(X), np.empty_like(X); n = len(P)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            x, z = X[i, j], Z[i, j]; m = 1e18; q = 0.0
            for a in range(n - 1):
                x0, z0, ex, ez = P[a, 0], P[a, 1], P[a + 1, 0] - P[a, 0], P[a + 1, 1] - P[a, 1]
                t = ((x - x0) * ex + (z - z0) * ez) / max(ex * ex + ez * ez, 1e-12); t = min(1.0, max(0.0, t))
                d = (x - x0 - t * ex) ** 2 + (z - z0 - t * ez) ** 2
                if d < m:
                    m = d; q = a + t
            D[i, j] = math.sqrt(m); T[i, j] = q
    return D, T


@njit(cache=True)
def le(H, x, z):
    """Altura entre os pontos da grade (bilinear). H pode ter qualquer resolução."""
    n = H.shape[0] - 1; k = n / 3200.0
    u, v = min(max((x + 1600.0) * k, 0.0), n - 1e-6), min(max((z + 1600.0) * k, 0.0), n - 1e-6)
    i, j = int(v), int(u); a, b = v - i, u - j
    return (H[i, j] * (1 - b) + H[i, j + 1] * b) * (1 - a) + (H[i + 1, j] * (1 - b) + H[i + 1, j + 1] * b) * a


def le_varios(H, P):
    n = H.shape[0] - 1; k = n / LADO
    u, v = np.clip((P[:, 0] + LADO / 2) * k, 0, n - 1e-6), np.clip((P[:, 1] + LADO / 2) * k, 0, n - 1e-6)
    i, j = v.astype(int), u.astype(int); a, b = v - i, u - j
    return (H[i, j] * (1 - b) + H[i, j + 1] * b) * (1 - a) + (H[i + 1, j] * (1 - b) + H[i + 1, j + 1] * b) * a


def sombreado(H, sol=(-.55, .62, .45), passo=PASSO):
    """Relevo com luz, só para olhar o mapa."""
    gz, gx = np.gradient(H, passo); n = np.stack([-gx, np.ones_like(H), -gz], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    s = np.array(sol) / np.linalg.norm(sol)
    return np.clip(n @ s, 0, 1)
