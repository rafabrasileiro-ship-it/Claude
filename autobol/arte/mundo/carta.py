# Desenha o mapa de papel do mundo aberto: uma carta rodoviária italiana dos anos 1950, com relevo sombreado, curvas de nível, matas, casario e estradas.
# Sai em mundo/mapa.webp (norte para cima, 3200 m de lado). Os nomes dos lugares são escritos pelo jogo.
import os
import pickle
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

from base import LADO, SAIDA, TRAB, fbm

N = 4096; K = N / LADO                       # desenha no dobro e reduz: linhas finas sem serrilha
H, E, info = pickle.load(open(os.path.join(TRAB, 'terreno.pkl'), 'rb')); so = pickle.load(open(os.path.join(TRAB, 'solo.pkl'), 'rb'))
C = [pickle.load(open(os.path.join(TRAB, f'c_{n}.pkl'), 'rb')) for n in ('lucera', 'vecchia', 'portino', 'castelletto', 'fastello', 'villapace', 'conca', 'campo')]
px = lambda x, z: ((x + LADO / 2) * K, (z + LADO / 2) * K)
cor = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], 'f4') / 255
TINTA, MARROM, MAR, PRAIA = cor('#2b241d'), cor('#9a6a3c'), cor('#a9cbc9'), cor('#f3e3b8')


def fonte(nome, tam):
    from fontTools.ttLib import TTFont
    f = TTFont(os.path.join(SAIDA, 'fontes', nome + '.woff2')); f.flavor = None; t = os.path.join(tempfile.gettempdir(), nome + '.ttf'); f.save(t); return ImageFont.truetype(t, tam)


def mistura(img, c, a):
    a = np.clip(a, 0, 1)[..., None]; img += (c - img) * a


def camada(desenha):
    im = Image.new('L', (N, N), 0); desenha(ImageDraw.Draw(im)); return np.asarray(im, 'f4') / 255


# ---------------------------------------------------------------- relevo
g = (np.arange(N) + .5) / N * 1024; gx, gz = np.meshgrid(g, g); h = nd.map_coordinates(nd.gaussian_filter(H, .7), [gz, gx], order=1).astype('f4'); del gx, gz
terra = h > 0; amplia = lambda q: nd.zoom(q.astype('f4'), 4, order=1, grid_mode=True, mode='nearest'); peq = terra[2::4, 2::4]; fora = amplia(nd.distance_transform_edt(~peq)) * 4 / K; dentro = amplia(nd.distance_transform_edt(peq)) * 4 / K   # distância até a costa
img = np.empty((N, N, 3), 'f4'); img[:] = MAR; mistura(img, cor('#7fb0b4'), np.clip((fora - 40) / 420, 0, 1) * .55)
for i, d in enumerate((7, 17, 30, 46, 66, 90)):                          # linhas d'água acompanhando a costa, como nas cartas gravadas
    mistura(img, cor('#3f7f8c'), np.clip(1.5 - np.abs(fora - d) * K / 1.5, 0, 1) * (.62 - .09 * i) * ~terra)
faixas = [(0, '#dfe0b0'), (25, '#e6e2b2'), (60, '#efe3b0'), (110, '#ecd29a'), (170, '#dfb983'), (240, '#cfa27a'), (315, '#e8dccb')]; t = np.empty_like(img)
for k in range(3):
    t[..., k] = np.interp(h, [a for a, _ in faixas], [cor(b)[k] for _, b in faixas])
dz, dx = np.gradient(nd.gaussian_filter(h, 5), 1 / K); luz = (dx * -.62 + dz * -.55 + .72) / np.sqrt(dx * dx + dz * dz + 1); som = np.clip(luz / .72, .45, 1.28); t *= (np.where(som < 1, .42 + .58 * som, 1 + (som - 1) * .45))[..., None] ** np.array([.92, 1.0, 1.08], 'f4')
praia = (h < 2.6) & (dentro < 34); mistura(t, PRAIA, nd.gaussian_filter(praia.astype('f4'), 2) * .85); img[terra] = np.clip(t, 0, 1)[terra]; del t
g2 = nd.gaussian_filter(h, 3); gz_, gx_ = np.gradient(g2); m = np.sqrt(gx_ ** 2 + gz_ ** 2) + 1e-4
for passo, larg, forca in ((10, .75, .34), (50, 1.35, .60)):               # curvas de nível
    mistura(img, MARROM * .82, np.clip(larg + .5 - np.abs(g2 - np.round(g2 / passo) * passo) / m, 0, 1) * forca * (g2 > 4) * terra)
gz, gx = np.meshgrid(np.arange(N, dtype='f4'), np.arange(N, dtype='f4'), indexing='ij'); q = np.hypot(gx - px(905, -190)[0], gz - px(905, -190)[1]) / K; ang = np.arctan2(gz - px(905, -190)[1], gx - px(905, -190)[0])   # a pedreira de mármore: miolo branco com traços na borda
mistura(img, cor('#fbf7ec'), np.clip((62 - q) * K / 2, 0, 1) * .92); mistura(img, TINTA, np.clip(1.6 - np.abs(q - 62) * K / 1.2, 0, 1) * .8 + ((q > 52) & (q < 62) & (np.cos(ang * 70) > .55)) * .55); del gx, gz, q, ang
print('relevo', h.shape, flush=True)

# ---------------------------------------------------------------- plantas, rio e casas
def matas(d, tipos, r, dx=0.0, dy=0.0):
    for a in so['plantas']:
        if a[0] in tipos:
            x, y = px(a[1], a[2]); q = r * (a[3] if len(a) > 3 else 1) * K; d.ellipse([x - q + dx, y - q + dy, x + q + dx, y + q + dy], fill=255)


for tipos, r, cc in ((('carvalho', 'choupo'), 3.6, '#7f9a4e'), (('pinheiro',), 3.6, '#5f8a56'), (('oliveira',), 1.9, '#9aa368'), (('cipreste',), 1.7, '#4d6f45')):
    mistura(img, cor('#3f4a2a'), camada(lambda d: matas(d, tipos, r, 1.6, 2.2)) * .50); mistura(img, cor(cc), camada(lambda d: matas(d, tipos, r)) * .92)
def filas(d):
    for k in so['fila']:
        for a in so['fila'][k][::2]:
            x, y = px(a[0], a[1]); s, q = np.sin(a[2]) * 1.7 * K, np.cos(a[2]) * 1.7 * K; d.line([x - s, y - q, x + s, y + q], fill=255, width=2)
mistura(img, cor('#86703a'), camada(filas) * .55)
rio = np.asarray(info['rio']); lr = nd.map_coordinates(info['larg'], [(rio[:, 1] + LADO / 2) / LADO * 1024, (rio[:, 0] + LADO / 2) / LADO * 1024], order=1)
def leito(d, e):
    for i in range(len(rio) - 1):
        a, b = px(*rio[i][:2]), px(*rio[i + 1][:2]); w = max(3, (lr[i] * 1.5 + e) * K); d.line([*a, *b], fill=255, width=int(w)); d.ellipse([b[0] - w / 2, b[1] - w / 2, b[0] + w / 2, b[1] + w / 2], fill=255)
mistura(img, cor('#3f7f8c'), camada(lambda d: leito(d, 3.2)) * .75); mistura(img, cor('#8fc0c6'), camada(lambda d: leito(d, 0)))


def retangulos(d, folga=0.0, dx=0, dy=0):
    for c_ in C:
        for b in c_['batidas']:
            x, z, ux, uz, a, w = (float(v) for v in b[:6])
            if a < 1.3 or w < 1.3:
                continue
            a += folga; w += folga; d.polygon([tuple(q + o for q, o in zip(px(x + ux * a * s - uz * w * r, z + uz * a * s + ux * w * r), (dx, dy))) for s, r in ((-1, -1), (1, -1), (1, 1), (-1, 1))], fill=255)


# ---------------------------------------------------------------- estradas: contorno escuro e miolo com a cor da classe
def caminho(d, nomes, larg):
    for n in nomes:
        e = E[n]; p = [px(*q[:2]) for q in np.asarray(e['P'])]; p = p + [p[0]] if e['fecha'] else p; w = int(round(larg(e) * K)); d.line(p, fill=255, width=w, joint='curve')
        for q in (p[0], p[-1]):
            d.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=255)
por = lambda f: [n for n, e in E.items() if f(e)]; cidade = por(lambda e: e['cidade']); classe = lambda t: por(lambda e: not e['cidade'] and e['tipo'] == t)
def pinta(c_, m_, a=1.0):
    mistura(img, c_, m_ * a)
for nomes, mi, cc in ((classe(2), 6.0, '#fbf3dc'), (classe(1), 8.4, '#f4c542'), (classe(0), 9.6, '#d8402c')):
    pinta(TINTA, camada(lambda d: caminho(d, nomes, lambda e: mi + 3.4)), .92)
    pinta(cor(cc), camada(lambda d: caminho(d, nomes, lambda e: mi)))
pinta(TINTA, camada(lambda d: caminho(d, cidade, lambda e: e['hw'] * 2 + 3.0)), .80); pinta(cor('#fdf8ea'), camada(lambda d: caminho(d, cidade, lambda e: e['hw'] * 2)))
for nomes, mi, cc in ((classe(1), 8.4, '#f4c542'), (classe(0), 9.6, '#d8402c')):                                 # os cruzamentos ficam limpos
    pinta(cor(cc), camada(lambda d: caminho(d, nomes, lambda e: mi)))
pinta(TINTA, camada(lambda d: retangulos(d, .5, 2.5, 3.5)), .55); pinta(TINTA, camada(lambda d: retangulos(d, .7))); pinta(cor('#b8573a'), camada(lambda d: retangulos(d, -.35)))
print('estradas', flush=True)

# ---------------------------------------------------------------- moldura do papel: cartela, rosa dos ventos e escala, no mar
im = Image.fromarray((np.clip(img, 0, 1) * 255).astype('u1')); d = ImageDraw.Draw(im, 'RGBA'); SH, CI = fonte('shrikhand', 176), fonte('cinzel-700', 74); ti = tuple((TINTA * 255).astype(int)); pa = (247, 238, 214, 255)
def centro(x, y, t, f, c_):
    b = d.textbbox((0, 0), t, font=f); d.text((x - (b[2] + b[0]) / 2, y - (b[3] + b[1]) / 2), t, font=f, fill=c_)
x0, y0, x1, y1 = 96, 3478, 1336, 4018; d.rectangle([x0 + 12, y0 + 16, x1 + 12, y1 + 16], fill=(43, 36, 29, 90)); d.rectangle([x0, y0, x1, y1], fill=pa, outline=ti, width=7); d.rectangle([x0 + 22, y0 + 22, x1 - 22, y1 - 22], outline=ti, width=3)
cx = (x0 + x1) / 2; centro(cx, y0 + 98, 'CARTA AUTOMOBILISTICA', CI, ti); centro(cx, y0 + 246, 'Isola Serena', SH, (184, 40, 28)); e500 = 500 * K; xe, ye = cx - e500 / 2, y0 + 422
for i in range(5):
    d.rectangle([xe + e500 * i / 5, ye, xe + e500 * (i + 1) / 5, ye + 22], fill=ti if i % 2 == 0 else pa, outline=ti, width=3)
f2 = fonte('barlow-700', 58); centro(xe, ye - 34, '0', f2, ti); centro(xe + e500, ye - 34, '500 m', f2, ti); centro(cx, ye + 62, '1 : 25 000   MCMLIII', fonte('barlow-600', 46), ti)
rx, ry, R = 3660, 440, 250
for k in range(16):
    a = k * np.pi / 8; L = R * (1 if k % 4 == 0 else .74 if k % 2 == 0 else .50); p = (rx + np.sin(a) * L, ry - np.cos(a) * L)
    for s, c_ in ((1, ti), (-1, pa)):
        b = a + s * np.pi / 8 * (.9 if k % 4 == 0 else .7); r = R * .19; d.polygon([(rx, ry), p, (rx + np.sin(b) * r, ry - np.cos(b) * r)], fill=c_, outline=ti)
d.ellipse([rx - R * 1.16, ry - R * 1.16, rx + R * 1.16, ry + R * 1.16], outline=ti, width=4); d.ellipse([rx - R * 1.10, ry - R * 1.10, rx + R * 1.10, ry + R * 1.10], outline=ti, width=2)
centro(rx, ry - R * 1.40, 'N', fonte('cinzel-700', 110), ti)

# ---------------------------------------------------------------- papel: fibra, vincos da dobra e bordas gastas
im = im.resize((2048, 2048), Image.LANCZOS); a = np.asarray(im, 'f4') / 255; n = 2048; q = np.linspace(0, 1, n); X, Y = np.meshgrid(q, q); r = np.random.default_rng(5)
a *= (1 + .035 * nd.gaussian_filter(r.standard_normal((n, n)), 1.1)[..., None] * 2.2) * (1 + .05 * fbm(X * 1000, Y * 1000, 420., 9, 4).astype('f4')[..., None])
for k in range(1, 4):
    for D in (X, Y):
        v = (D - k / 4) * n; a *= (1 - .16 * np.exp(-(v / 1.3) ** 2) * (.6 + .4 * np.abs(np.sin(D.T * 40))))[..., None]; a += (.030 * np.exp(-((v - 5) / 5) ** 2) - .030 * np.exp(-((v + 6) / 9) ** 2))[..., None]
bo = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)) * n; a *= (1 - .16 * np.exp(-bo / 60))[..., None] ** np.array([.6, 1, 1.5]); a = a * np.array([1.0, .985, .945]) + np.array([.012, .008, 0])
Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(os.path.join(TRAB, 'carta.png')); f = os.path.join(SAIDA, 'mundo', 'mapa.webp'); Image.open(os.path.join(TRAB, 'carta.png')).save(f, quality=80, method=6); print('mapa.webp', os.path.getsize(f) // 1024, 'KB')
