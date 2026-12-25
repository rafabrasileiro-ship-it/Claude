#!/usr/bin/env python3
"""Gera os pacotes de textura do jogo a partir das fotos CC0. Uso: texturas.py <pasta ph> <dados/src/main/assets/gl>"""
import sys, os, numpy as np, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tex import *
PH, OUT = sys.argv[1] + '/tex/', sys.argv[2] + '/'
os.makedirs(OUT, exist_ok=True)
N = 512

def src(i, size=N):
    g = lambda n, m='RGB': load(PH + i + '/' + n + '.jpg', size, m) if os.path.exists(PH + i + '/' + n + '.jpg') else (load(PH + i + '/' + n + '.png', size, m) if os.path.exists(PH + i + '/' + n + '.png') else None)
    d = g('dif'); n = g('nor') * 2 - 1; r = g('rou', 'L'); a = g('ao', 'L'); h = g('dis', 'L')
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4)
    if a is None: a = np.ones_like(r)
    if h is None: h = np.full_like(r, .5)
    h = (h - h.min()) / max(1e-3, h.max() - h.min())
    return d, n, r, a, h

def lum(d): return (d * [.3, .59, .11]).sum(-1).astype(np.float32)
def gray(d, mean, k=1.0):
    l = lum(d); l = (l - l.mean()) * k + mean
    return np.repeat(np.clip(l, 0, 1)[..., None], 3, -1).astype(np.float32)
def flat(d, mean):   # mantém a cor, normaliza o brilho médio
    return np.clip(d * (mean / max(1e-3, lum(d).mean())), 0, 1)

def pack(name, layers):
    A = [mips_color(np.concatenate([np.clip(d, 0, 1), np.clip(m, 0, 1)[..., None]], -1)) for d, m, n, r, a in layers]
    B = [mips_nrm(n, np.clip(r, .03, 1), a) for d, m, n, r, a in layers]
    s = write(OUT + name + '_a.tex', SRGBA, A) + write(OUT + name + '_n.tex', RGBA, B)
    print(name, len(layers), 'camadas', round(s / 1e6, 2), 'MB')

def mat_layers():
    """Materiais dos veículos e das construções. Alfa da cor = cobertura da tinta (1 = pintado) ou altura."""
    L = []
    flatn = np.zeros((N, N, 3), np.float32); flatn[..., 2] = 1
    one = np.ones((N, N), np.float32)
    g1, g2, g3 = noise(N, 4, 1, 6), noise(N, 32, 2, 4), noise(N, 128, 3, 2)
    # riscos finos: traços aleatórios
    rng = np.random.default_rng(5); scr = np.zeros((N, N), np.float32)
    for _ in range(260):
        x, y, a, l = rng.random() * N, rng.random() * N, rng.normal(0, .5) + (0 if rng.random() < .7 else 1.3), rng.integers(20, 160); v = rng.random() * .8 + .2
        t = np.arange(l); scr[(y + np.sin(a) * t).astype(int) % N, (x + np.cos(a) * t).astype(int) % N] = np.maximum(scr[(y + np.sin(a) * t).astype(int) % N, (x + np.cos(a) * t).astype(int) % N], v * np.sin(np.pi * t / l))
    # 0 pintura automotiva: quase lisa, riscos e poeira só na rugosidade
    d, n, r, a, h = src('green_metal_rust')
    L.append((np.full((N, N, 3), .78, np.float32) + (g1[..., None] - .5) * .05, one, nrm_from_height(g3 * .5 + g2 * .5, .10), .16 + .10 * g1 + .35 * scr, one))
    # 1 pintura gasta com ferrugem (a cobertura sai do brilho: branco = tinta)
    d, n, r, a, h = src('rusty_metal_04'); l = lum(d); cov = np.clip((l - .24) / .16, 0, 1)
    L.append((flat(d, .16) * [1.15, .95, .85], cov, n, np.where(cov > .5, .38 + .2 * r, .55 + .4 * r), a))
    # 2 aço claro escovado e riscado
    br = np.repeat(np.random.default_rng(9).random((N, 1)), N, 1).astype(np.float32); br = (br + np.roll(br, 1, 0)) / 2
    L.append((np.full((N, N, 3), .62, np.float32) + ((g1 - .5) * .16 + (br - .5) * .06 + scr * .1)[..., None], one, nrm_from_height(br * .4 + g2 * .4, .12), .26 + .2 * g1 + .12 * br + .15 * scr, one))
    # 3 ferro escuro (armas, chassis)
    d, n, r, a, h = src('metal_plate_02'); L.append((gray(d, .20, .8), h, n * [.7, .7, 1], .38 + .35 * r, a))
    # 4 ferrugem
    d, n, r, a, h = src('rusty_metal_05'); L.append((flat(d, .22), h, n, .55 + .4 * r, a))
    # 5 borracha
    d, n, r, a, h = src('rubberized_track'); L.append((gray(d, .085, .35), h, n * [.8, .8, 1], .72 + .2 * r, a))
    # 6 couro
    d, n, r, a, h = src('brown_leather'); L.append((gray(d, .40, 1), h, n, .35 + .4 * r, a))
    # 7 lona
    d, n, r, a, h = src('denim_fabric'); L.append((gray(d, .50, .9), h, n, .8 + .15 * r, a))
    # 8 madeira
    d, n, r, a, h = src('wood_planks_dirt'); L.append((d, h, n, .5 + .4 * r, a))
    # 9 chapa xadrez
    d, n, r, a, h = src('metal_plate'); L.append((gray(d, .34, .8), h, n * [1.2, 1.2, 1], .3 + .4 * r, a))
    # 10 zinco corrugado velho
    d, n, r, a, h = src('worn_corrugated_iron'); L.append((d, h, n, r, a))
    # 11 chapa de contêiner (pintável)
    d, n, r, a, h = src('container_side'); l = lum(d); L.append((gray(d, .62, .9), one, n, .35 + .4 * r, a))
    # 12 concreto
    d, n, r, a, h = src('dirty_concrete'); L.append((flat(d, .46), h, n, .6 + .35 * r, a))
    # 13 pintura industrial amarela enferrujada → pintável
    d, n, r, a, h = src('rusty_metal_03'); c = np.clip((d[..., 1] - .22) / .22, 0, 1); L.append((np.clip(flat(d, .22), 0, 1), c, n, .4 + .5 * r, a))
    # 14 tijolo
    d, n, r, a, h = src('factory_brick'); L.append((d, h, n, .6 + .35 * r, a))
    # 15 plástico preto granulado
    L.append((np.full((N, N, 3), .10, np.float32) + (g2[..., None] - .5) * .03, one, nrm_from_height(g3, .35), .55 + .2 * g2, one))
    # 16 anúncios, 17 placas e letreiros
    from sinais import ads, signs
    for d, r in ((ads(N), .5), (signs(N), .45)): L.append((d, one, flatn, np.full((N, N), r, np.float32) + .15 * g1, one))
    return L

GROUND = {   # planeta: (pista, chão A, chão B, rocha)
    0: ('asphalt_02', 'concrete_floor_damaged_01', 'concrete_debris', 'dark_rock_02'),
    1: ('asphalt_pit_lane', 'burned_ground_01', 'dark_rock', 'dark_rock_02'),
    2: ('asphalt_snow', 'snow_02', 'snow_field_aerial', 'rock_wall_10'),
    3: ('asphalt_04', 'brown_mud_02', 'brown_mud_leaves_01', 'aerial_rocks_02'),
    4: ('road_damaged_clean', 'sand_03', 'mud_cracked_dry_03', 'rock_boulder_cracked'),
    5: ('clean_asphalt', 'hangar_concrete_floor', 'metal_plate_02', 'volcanic_rock_tiles'),
}
def ground(p):
    L = []
    for i in GROUND[p]:
        d, n, r, a, h = src(i); L.append((d, h, n, r, a))
    return L

if __name__ == '__main__':
    what = sys.argv[3:] or ['mat', '0', '1', '2', '3', '4', '5']
    for w in what: pack('mat' if w == 'mat' else 'chao' + w, mat_layers() if w == 'mat' else ground(int(w)))
