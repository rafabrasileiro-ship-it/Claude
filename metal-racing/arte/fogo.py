"""Explosão e fumaça: volumes 3D de gomos em várias escalas, deformados e animados, desenhados com sombra própria.
Uso: fogo.py explosao<0..3>|baforada<0..3> <pasta>   → grava quadros .npy;   fogo.py juntar <pasta> <dados/src/main/assets/gl>   → fogo_a.tex, fogo_b.tex, fumaca.tex
Canais: (luz da fumaça, opacidade) e (emissão, calor)."""
import sys, os, numpy as np
from scipy.ndimage import minimum_filter, maximum_filter, map_coordinates, affine_transform, gaussian_filter, zoom

def ruido(n, freq, rng, octs=4):
    out = np.zeros((n, n, n), np.float32); a = 1.0; t = 0.0
    for o in range(octs):
        f = max(2, int(freq * 2 ** o)); g = rng.standard_normal((f + 3, f + 3, f + 3)).astype(np.float32)
        z = zoom(g, n / f, order=3)[:n, :n, :n]; out += a * z / z.std(); t += a; a *= .55
    return out / t

def desenha(rho, temp, res, el=30.0, sig=1.0, luz=(-.55, -.45, .72), emi=1.0, amb=.28):
    """Volume (x, y, z) visto de uma câmera a el graus de altura, olhando para +y. Devolve luz, alfa, emissão, calor."""
    n = rho.shape[0]; c = (n - 1) / 2; e = np.radians(el)
    # eixos da vista: coluna = x, linha = para cima na tela, fundo = para dentro
    R = np.array([1, 0, 0.]); U = np.array([0, np.sin(e), np.cos(e)]); F = np.array([0, np.cos(e), -np.sin(e)])
    M = np.stack([R, -U, F], 1); off = np.array([c] * 3) - M @ np.array([c] * 3)
    r = affine_transform(rho, M, off, order=1); t = affine_transform(temp, M, off, order=1)
    # luz: soma ao longo da direção do sol (no espaço da vista)
    l = np.array(luz, float); l /= np.linalg.norm(l); lv = np.array([l @ R, -(l @ U), l @ F])
    a = lv; b = np.cross(a, [0, 1, 0]); b /= np.linalg.norm(b); q = np.cross(a, b); Q = np.stack([a, b, q], 1)   # colunas: eixo da luz primeiro
    o2 = np.array([c] * 3) - Q @ np.array([c] * 3); rl = affine_transform(r, Q, o2, order=1)
    od = np.cumsum(rl[::-1], 0)[::-1]; o3 = np.array([c] * 3) - Q.T @ np.array([c] * 3); od = affine_transform(od, Q.T, o3, order=1)
    acima = np.cumsum(r, 1)   # céu: de cima da tela
    L = np.exp(-sig * .55 * od) * .85 + np.exp(-sig * .14 * od) * .25 + amb * np.exp(-sig * .10 * acima)
    T = np.exp(-sig * (np.cumsum(r, 2) - r * .5)); w = T * (1 - np.exp(-sig * r))
    al = w.sum(2); lum = (w * L).sum(2) / np.maximum(al, 1e-4)
    k = np.clip(t, 0, None); E = k ** 2.2 * emi; te = np.exp(-sig * .55 * (np.cumsum(r, 2) - r * .5)); em = (te * E).sum(2); ht = (te * E * k).sum(2) / np.maximum(em, 1e-5)
    f = res / n; z = lambda im: np.clip(zoom(im.T, f, order=1), 0, None)
    return z(lum), np.clip(z(al), 0, 1), z(em), z(ht)

def celulas(X, freq, rng):
    """Ruído de células invertido (gomos de couve-flor): 1 no centro de cada gomo, 0 na borda."""
    from scipy.spatial import cKDTree
    m = int(np.ceil(freq * 1.3)) + 1; g = np.stack(np.meshgrid(*[np.arange(-m, m + 1)] * 3, indexing='ij'), -1).reshape(-1, 3) + rng.uniform(-.48, .48, ((2 * m + 1) ** 3, 3))
    d, _ = cKDTree(g).query((X * freq).reshape(3, -1).T, workers=1); return np.clip(1 - d.reshape(X.shape[1:]) / .85, 0, 1).astype(np.float32)

def explosao(parte, pasta):
    """Bola de fogo que estoura, vira cogumelo de fumaça escura com brasas nas fendas e se desfaz. 48 quadros; cada parte calcula um quarto deles."""
    n = int(os.environ.get('N', 120)); rng = np.random.default_rng(11); g = np.stack(np.meshgrid(*[np.arange(n, dtype=np.float32)] * 3, indexing='ij')) / n - .5
    W = np.stack([ruido(n, 3, rng, 3) for _ in range(3)]); V = ruido(n, 4, rng, 3); Q = []; ks = list(range(parte, 48, 4))
    jatos = rng.standard_normal((22, 3)); jatos[:, 2] = np.abs(jatos[:, 2]) - .25; jatos /= np.linalg.norm(jatos, axis=1)[:, None]; jl = rng.uniform(.45, 1.15, 22); jw = rng.uniform(22, 60, 22)
    for k in ks:
        t = k / 47; e = 1 - np.exp(-t * 7.5); R = .055 + .262 * e + .085 * t; sobe = -.10 + .13 * t ** .8
        X = g + W * (.004 + .030 * t); X[2] = X[2] - sobe; X = X / R; r = np.sqrt((X ** 2).sum(0)) + 1e-4; dirr = X / r
        # cogumelo: a parte de baixo afina conforme sobe
        r2 = np.sqrt((X[0] ** 2 + X[1] ** 2) * (1 + .55 * t * np.clip(-X[2], 0, 1.2)) + (X[2] * (1.04 - .10 * t)) ** 2)
        sp = np.zeros_like(r)
        for v, l, w in zip(jatos, jl, jw): sp = np.maximum(sp, l * np.exp(-w * (1 - np.einsum('i,ixyz->xyz', v, dirr).clip(-1, 1))))
        r2 = r2 / (1 + .95 * sp * np.exp(-t * 6) * min(1, t * 14))
        z = np.random.default_rng(77); Y = np.stack([X[0], X[1], X[2] - .55 * t]); a = celulas(Y, 1.35, z); b = celulas(Y + .10 * a, 2.9, z); d = celulas(Y - .05 * b, 6.1, z)
        D = 1.0 - r2 + .60 * (a - .45) + .36 * (b - .45) + .20 * (d - .45); rho = np.clip((D - .18 - .55 * max(0, (t - .42) / .58) ** 1.4) * (7.0 - 4.4 * t), 0, 1) * np.clip((1.45 - r2) * 3, 0, 1)
        # calor: tudo aceso no estouro; depois só o miolo e as fendas entre os gomos
        fr = 1 - (.55 * a + .30 * b + .15 * d); T = np.clip(1.75 * np.exp(-t * 5.2) + (.95 * fr + .22 * V - .22) * np.exp(-((t - .12) / .27) ** 2 * (t > .12)) * 1.25 - .42 * t, 0, 1.6) * np.clip(D * 3 + .3, 0, 1)
        L, A, E, H = desenha(rho.astype(np.float32), T.astype(np.float32), 192, 28, .55 * (1 - .55 * t), emi=.10); m = max(0, (t - .70) / .30); A = A * (1 - m * m * (3 - 2 * m)); Q.append(np.stack([L, A, E, H])); print(k, float(rho.max()), float(T.max()), float(E.max()), float(A.max()), flush=True)
    np.save(pasta + '/explosao%d.npy' % parte, np.stack(Q).astype(np.float32))

def baforada(k, pasta):
    """Bola de fumaça que se abre, gira e se desfaz: gomos em três escalas, deformados por um campo de turbulência."""
    n = int(os.environ.get('N', 96)); rng = np.random.default_rng(100 + k); g = np.stack(np.meshgrid(*[np.arange(n, dtype=np.float32)] * 3, indexing='ij')) / n - .5
    W = np.stack([ruido(n, 3, rng, 3) for _ in range(3)]); Q = []; ang = rng.uniform(-1, 1); st = rng.bit_generator.state; est = np.array([1, 1.05, .92]) * rng.uniform(.93, 1.07, 3)
    for i in range(16):
        q = i / 15; R = .205 + .275 * q ** .62; X = g + W * (.012 + .030 * q); X[2] = X[2] + .03 - .05 * q; X = X / est[:, None, None, None].astype(np.float32) / R
        c, e = np.cos(ang * q * 1.1), np.sin(ang * q * 1.1); X = np.stack([c * X[0] - e * X[2], X[1], e * X[0] + c * X[2]]); z = np.random.default_rng(500 + k)
        a = celulas(X, 1.25, z); b = celulas(X + .1 * a, 2.7, z); d = celulas(X, 5.6, z); r = np.sqrt((X ** 2).sum(0))
        D = 1.02 - r + .62 * (a - .45) + .34 * (b - .45) + .17 * (d - .45); rho = np.clip((D - .22 - .50 * q ** 1.6) * (5.5 - 3.2 * q), 0, 1) * np.clip((1.36 - r) * 3, 0, 1)
        L, A, E, H = desenha(rho.astype(np.float32), rho * 0, 128, 28, .42 * (1 - .70 * q), amb=.34); Q.append(np.stack([L, A * (1 - q ** 3)])); print(k, i, float(rho.max()), float(A.max()), flush=True)
    np.save(pasta + '/baforada%d.npy' % k, np.stack(Q).astype(np.float32))

def folha(q, cols):
    N, C, h, w = q.shape; rows = (N + cols - 1) // cols; o = np.zeros((C, rows * h, cols * w), np.float32)
    # margem: some nas bordas de cada quadro, para o quadro vizinho não vazar
    e = np.minimum(np.minimum(np.arange(w), w - 1 - np.arange(w))[None, :], np.minimum(np.arange(h), h - 1 - np.arange(h))[:, None]); m = np.clip((e - 1) / (w * .06), 0, 1); m = m * m * (3 - 2 * m)
    for i in range(N): r, c = divmod(i, cols); o[:, r * h:(r + 1) * h, c * w:(c + 1) * w] = q[i] * m
    return o

def juntar(pasta, dst):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import etcpak, struct
    from PIL import Image
    def grava(nome, a, b, niveis=5):
        im = np.stack([a, b], -1); ls = []
        for l in range(niveis):
            u = np.clip(im * 255 + .5, 0, 255).astype(np.uint8); h, w = u.shape[:2]; rgba = np.zeros((h, w, 4), np.uint8); rgba[..., 0] = u[..., 0]; rgba[..., 1] = u[..., 1]; rgba[..., 3] = 255
            ls.append(etcpak.compress_eac_rg(rgba.tobytes(), w, h)); im = (im[0::2, 0::2] + im[1::2, 0::2] + im[0::2, 1::2] + im[1::2, 1::2]) / 4
        h, w = a.shape
        with open(os.path.join(dst, nome), 'wb') as f:
            f.write(struct.pack('<6i', 0x5854524D, 0x9272, w, h, 1, niveis))
            for x in ls: f.write(struct.pack('<i', len(x))); f.write(x)
        print(nome, w, h, os.path.getsize(os.path.join(dst, nome)))
    p = [np.load(pasta + '/explosao%d.npy' % i) for i in range(4)]; e = np.stack([p[k % 4][k // 4] for k in range(48)]); q = folha(e, 8); L, A, E, H = q; print('lum', L.max(), 'emi', E.max(), np.percentile(E[E > .01], [50, 90, 99]))
    E = np.sqrt(np.clip(E / np.percentile(E[E > .01], 99.5), 0, 1)); L = np.clip(L / 1.15, 0, 1); H = np.clip(H / 1.3, 0, 1)
    b = np.concatenate([np.load(pasta + '/baforada%d.npy' % k) for k in range(4)]); s = folha(b, 8); print('baf', s[0].max(), s[1].max()); s[0] = np.clip(s[0] / 1.25, 0, 1)
    # a luz fora da fumaça continua a da borda (evita halo escuro na filtragem)
    from scipy.ndimage import distance_transform_edt
    def enche(l, a): i = distance_transform_edt(a < .02, return_distances=False, return_indices=True); return l[tuple(i)]
    grava('fogo_a.tex', enche(L, A), A); grava('fogo_b.tex', E, H); grava('fumaca.tex', enche(s[0], s[1]), s[1])
    p = np.clip(np.concatenate([np.concatenate([L * A, A], 1), np.concatenate([E, H], 1)], 0) * 255, 0, 255).astype(np.uint8); Image.fromarray(p).save(pasta + '/fogo.png')
    Image.fromarray(np.clip(np.concatenate([s[0] * s[1], s[1]], 1) * 255, 0, 255).astype(np.uint8)).save(pasta + '/fumaca.png')

if __name__ == '__main__':
    a = sys.argv
    if a[1].startswith('explosao'): explosao(int(a[1][8:]), a[2])
    elif a[1].startswith('baforada'): baforada(int(a[1][8:]), a[2])
    else: juntar(a[2], a[3])
