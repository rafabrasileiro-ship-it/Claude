#!/usr/bin/env python3
"""Faixa do céu (−4° a 46°, 360°) de cada planeta para as câmeras baixas (largada, pódio, perseguição), já com a cor final.
O céu vem dos HDRI CC0 (só a parte acima das árvores e prédios da foto) e o horizonte é desenhado aqui: fundições, vulcões, montanhas, cidade.
Uso: ceus.py <pasta ph> <saída> [largura=3072] [planetas...]   — mesma rotação do sol dos ambientes de ambientes.py."""
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter as gf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
Image.MAX_IMAGE_PIXELS = None
import ambientes as A
PH, OUT = sys.argv[1] + '/hdr/', sys.argv[2] + '/'; W = int(sys.argv[3]) if len(sys.argv) > 3 else 3072; T, B = 46., -4.; H = round(W * (T - B) / 360); K = W / 360.   # px por grau
SUN = np.arctan2(.35, -.55); Y0 = T * K   # linha do horizonte
#     fonte, faixa de elevação usada (baixo, alto), saturação, ganho, tinta, gama
J = {'0': ('abandoned_tank_farm_01', 31, 80, .80, 1.00, (1.10, .95, .76), 1.0), '1': ('the_sky_is_on_fire', 21, 66, 1.10, .80, (1.05, .78, .66), 1.30), '2': ('snowy_field', 24, 76, .85, 1.02, (.98, 1.0, 1.04), .85),
     '3': ('misty_pines', -4, 46, .85, .80, (.92, 1.0, .82), 1.15), '4': ('goegap_road', -4, 46, 1.05, 1.02, (1.06, .98, .88), 1.0), '5': ('shanghai_bund', 38, 84, 1.0, .60, (.80, .62, 1.2), 1.35)}

def camada(f):
    """Desenha em 2x e reduz: devolve a cobertura (H×W, 0..1) do que f(d, k, y0) pintar em branco."""
    im = Image.new('L', (W * 2, H * 2), 0); f(ImageDraw.Draw(im), K * 2, Y0 * 2); return np.asarray(im.resize((W, H), Image.BOX)).astype(np.float32) / 255
def poe(a, m, cor): return a * (1 - m[..., None]) + np.array(cor, np.float32) * m[..., None] if not isinstance(cor, np.ndarray) or cor.ndim < 3 else a * (1 - m[..., None]) + cor * m[..., None]
def rel(rng, n, amp, exp=1.0, base=3):
    """Perfil fractal que se repete em 360°."""
    x = np.arange(n) / n * 2 * np.pi; o = np.zeros(n); f = base
    while f < n / 6: o += np.sin(x * f + rng.random() * 7) * rng.normal() / f ** exp; f = int(f * 1.6) + 1
    o -= o.min(); return o / o.max() * amp
def ruido2(x, y, s):
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); fx, fy = x - xi, y - yi; u, v = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    def g(i, j, dx, dy): n = (i * 374761393 + j * 668265263 + s * 1274126177) & 0xFFFFFFFF; n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF; a = ((n ^ (n >> 16)) & 0xFFFF) / 65536. * 2 * np.pi; return np.cos(a) * dx + np.sin(a) * dy
    return (g(xi, yi, fx, fy) * (1 - u) + g(xi + 1, yi, fx - 1, fy) * u) * (1 - v) + (g(xi, yi + 1, fx, fy - 1) * (1 - u) + g(xi + 1, yi + 1, fx - 1, fy - 1) * u) * v
def cordilheira(a, s, alto, perto, longe, esc, rocha, neve, hz, sol, corte=.45, visib=9000., passos=420, amb=.42, pisco=2.1):
    """Panorama de um relevo fractal visto do centro: varre de perto para longe guardando a maior elevação de cada coluna."""
    az = (np.arange(W) + .5) / W * 2 * np.pi - np.pi; rs = np.geomspace(perto, longe, passos); mx = np.full(W, -9.); yy = np.arange(H)[:, None]
    def alt(x, y):
        o = np.zeros_like(x); amp = 1.; f = 1 / esc; w = 1.; wx, wy = ruido2(x * f * .7, y * f * .7, s + 50) * esc * .5, ruido2(x * f * .7, y * f * .7, s + 51) * esc * .5
        for k in range(8): n = (1 - np.abs(ruido2((x + wx) * f + k * 7.3, (y + wy) * f, s + k)) * 1.9) ** 2; o = o + n * amp * w; w = np.clip(n * 1.6, 0, 1); amp *= .5; f *= 2.05
        return (o / 1.75) ** pisco * alto
    L = np.array([np.cos(SUN) * .86, np.sin(SUN) * .86, .5]); d = esc * .006
    for r_ in rs:
        x, y = r_ * np.cos(az), r_ * np.sin(az); m = np.clip((r_ - perto) / (longe * .30 - perto), 0, 1) ** .8; h = alt(x, y) * m; el = np.degrees(np.arctan2(h - 6, r_)); vis = el > mx
        if not vis.any(): continue
        gx, gy = (alt(x + d, y) * m - h) / d, (alt(x, y + d) * m - h) / d; nz = 1 / np.sqrt(1 + gx * gx + gy * gy); dif = np.clip((-gx * L[0] - gy * L[1] + L[2]) * nz, 0, 1.2); nv = np.clip((nz - corte) * 7 + (h / alto - .35) * 1.5, 0, 1)[:, None]
        c = (np.array(rocha) * (1 - nv) + np.array(neve) * nv) * (amb + (1 - amb) * dif)[:, None] * np.array([1., 1., 1.]) + (1 - dif)[:, None].clip(0, 1) * nv * np.array([-.06, -.01, .07]); f = 1 - np.exp(-r_ / visib); c = c * (1 - f) + np.array(hz) * f
        cov = np.clip(yy - (Y0 - el[None] * K), 0, 1) * (yy < Y0 - np.maximum(mx, -8)[None] * K + 1) * vis[None]; a = a * (1 - cov[..., None]) + c[None] * cov[..., None]; mx = np.maximum(mx, el)
    return a
def serra(a, rng, alto, base, cor, luz=None, exp=1.15, dentes=0.):
    p = rel(rng, W, alto, exp, 3); p = p + (np.abs(rel(rng, W, 2, .9, 9) - 1) * dentes if dentes else 0) + base; y = np.arange(H)[:, None]; top = Y0 - p[None] * K; m = np.clip(y - top, 0, 1)
    if luz is not None:   # encostas claras e escuras
        s = gf(np.gradient(gf(p, 1.5)), 1.2)[None]; n = gf(rng.normal(size=(H, W)), (5, 1.6)); n /= n.std(); d = np.clip((y - top) / K, 0, 9); f = np.clip(.5 + s * 14 * np.exp(-d * .5) + n * .33, 0, 1)[..., None]; c = np.array(cor, np.float32) * (1 - f) + np.array(luz, np.float32) * f; return poe(a, m, c.astype(np.float32))
    return poe(a, m, cor)
def nevoa(a, cor, alt, k): e = np.clip((Y0 - np.arange(H)) / K, 0, 99); return poe(a, np.repeat((np.exp(-e / alt) * k)[:, None], W, 1).astype(np.float32), cor)
def brilho(a, m, cor, r): b = sum(gf(m, K * q, mode=('nearest', 'wrap')) * w for q, w in r); return a + b[..., None] * np.array(cor, np.float32)

def fundicao(a, rng):
    hz = a[int(Y0) - int(K * 2)].mean(0) * .5 + np.array([.36, .31, .24]); a = nevoa(a, hz, 9, .8)
    for l, (t, n, s) in enumerate(((.80, 90, 1.0), (.60, 64, 1.45), (.36, 40, 2.0))):
        cor = hz * t + np.array([.16, .12, .09]) * (1 - t); ch = []
        def f(d, k, y):
            for _ in range(n):
                x = rng.random() * 360; q = rng.random(); w = rng.uniform(1.2, 4) * s; h = rng.uniform(1.2, 3.6) * s
                if q < .42:   # chaminé
                    h = rng.uniform(4, 10.5) * s; w = rng.uniform(.28, .5) * s; d.polygon([((x - w) * k, y), ((x - w * .62) * k, y - h * k), ((x + w * .62) * k, y - h * k), ((x + w) * k, y)], fill=255); d.rectangle(((x - w * .8) * k, y - h * k, (x + w * .8) * k, y - (h - .18) * k), fill=255); ch.append((x, h, w))
                elif q < .54:   # torre de resfriamento
                    h = rng.uniform(3.5, 6) * s; r = h * .38; pts = [(r * (1 - .42 * np.sin(np.pi * min(1, u * 1.25) * .5) + .10 * max(0, u - .8) * 5), u * h) for u in np.linspace(0, 1, 14)]; d.polygon([((x - p) * k, y - z * k) for p, z in pts] + [((x + p) * k, y - z * k) for p, z in pts[::-1]], fill=255)
                elif q < .72:   # tanque com teto redondo
                    d.rectangle(((x - w * .5) * k, y - h * .6 * k, (x + w * .5) * k, y), fill=255); d.ellipse(((x - w * .5) * k, y - h * .78 * k, (x + w * .5) * k, y - h * .42 * k), fill=255)
                elif q < .88:   # galpão em dente de serra
                    m = rng.integers(3, 7); u = w * .55
                    for i in range(m): d.polygon([((x + i * u) * k, y), ((x + i * u) * k, y - h * .75 * k), ((x + (i + 1) * u) * k, y - h * .45 * k), ((x + (i + 1) * u) * k, y)], fill=255)
                else:   # torre treliçada com braço
                    h = rng.uniform(4, 7) * s; [d.line(((x + c0) * k, y, (x + c1) * k, y - h * k), fill=255, width=int(max(2, .07 * s * k))) for c0, c1 in ((-.5, -.1), (.5, .1))]; [d.line(((x - .5 + g * .06) * k, y - g * h / 8 * k, (x + .5 - g * .06) * k, y - (g + 1) * h / 8 * k), fill=255, width=int(max(1, .04 * s * k))) for g in range(8)]; d.line(((x - 2.6 * s) * k, y - h * k, (x + 1.2 * s) * k, y - h * k), fill=255, width=int(max(2, .10 * s * k)))
            d.rectangle((0, y - .7 * s * k, W * 2, H * 2), fill=255)
        m = camada(f); fu = np.zeros((H, W), np.float32)   # fumaça
        yy, xx = np.mgrid[0:H, 0:W]
        for x, h, w in ch[::2]:
            for i in range(16): u = i / 15; cx, cy, r = (x + u * 9 * s) % 360 * K, Y0 - (h + 1.5 * u + 7 * u ** .8 * s) * K, (.4 + 2.3 * u) * s * K; dx = np.abs(xx - cx); dx = np.minimum(dx, W - dx); fu = np.maximum(fu, np.exp(-(dx ** 2 + (yy - cy) ** 2) / r ** 2) * .55 * (1 - u) ** .8)
        ru = gf(rng.normal(size=(H, W)), K * .5, mode=('nearest', 'wrap')); ru = ru / ru.std() * .28 + 1; a = poe(a, np.clip(fu * ru, 0, .8), cor * .9 + .05); a = poe(a, m, cor.astype(np.float32))
        lz = np.zeros((H, W), np.float32)
        for x, h, w in ch: lz[int(np.clip(Y0 - h * K, 0, H - 1)), int(x * K) % W] = 1
        for _ in range(int(60 * s)): lz[int(Y0 - rng.uniform(.2, 2.2) * s * K), rng.integers(W)] = rng.uniform(.3, 1)
        a = brilho(a, lz, (1.0, .52, .16), ((.05, .35 * K * K * .05), (.35, .25 * K * K * .35)))
    return nevoa(a, hz, 2.2, .75)

def vulcoes(a, rng):
    a = cordilheira(a, 5, 560, 700, 6500, 2300, (.17, .060, .052), (.20, .075, .062), (.36, .125, .090), SUN, 2., 4200, amb=.35, pisco=1.3); fg = np.zeros((H, W), np.float32); yy, xx = np.mgrid[0:H, 0:W]; e = (Y0 - yy) / K
    for x, h, L in ((62, 15, 17), (205, 19, 22), (318, 12, 15), (140, 8, 11)):
        dx = (xx / K - x + 180) % 360 - 180; rug = rel(rng, W, 1.1, .9, 40)[None] - .5; r = np.clip(1 - np.abs(dx) / L, 0, 1); p = h * (r ** 1.7) + rug * r ** .5; p = np.minimum(p, h * .84 + np.abs(dx) * .22); m = np.clip((p - e) * K, 0, 1); a = poe(a, m, (.115, .045, .042))
        pl = np.zeros((H, W), np.float32)   # coluna de cinza
        for i in range(26): u = i / 25; cx, cy, q = x + 11 * u ** 1.6, h * .80 + 27 * u ** .85, 1.6 + 7 * u; d2 = ((xx / K - cx + 180) % 360 - 180) ** 2 + (e - cy) ** 2; pl = np.maximum(pl, np.exp(-d2 / q ** 2) * .85 * (1 - u * .75))
        ru = sum(gf(rng.normal(size=(H, W)), K * z, mode=('nearest', 'wrap')) * z for z in (.4, 1.)) ; ru = ru / ru.std() * .32 + 1; c = np.stack([np.clip(.13 + .5 * np.exp(-(e - h * .8) / 5), 0, .75), np.clip(.055 + .16 * np.exp(-(e - h * .8) / 4), 0, .5), np.full_like(e, .05)], -1); a = poe(a, np.clip(pl * ru, 0, .92) * np.clip((e - h * .70) * 3, 0, 1), c.astype(np.float32))
        for _ in range(5):   # rios de lava
            cx = x + rng.uniform(-.7, .7); s = np.sign(cx - x) or 1; v = rng.uniform(.15, .55)
            for z in np.arange(h * .82, h * rng.uniform(.05, .4), -.06): cx += s * v * .06 * (h * .9 / (z + 1.5)) * .55 + rng.normal() * .035; yi = int(Y0 - z * K); fg[max(0, yi - 1):yi + 1, int(cx * K) % W] = 1
        fg[int(Y0 - h * .83 * K), int((x - .9) * K) % W:int((x + .9) * K) % W] = 1
    a = serra(a, rng, 3.2, .3, (.050, .026, .028), exp=.95, dentes=.8); fg *= 1
    a = brilho(a, fg, (1.0, .30, .05), ((.06, 2.2 * K * .1), (.4, 1.4 * K * .4), (1.8, 1.0 * K * 1.2))); return nevoa(a, (.40, .13, .07), 1.8, .60)

def montanhas(a, rng):
    hz = a[int(Y0) - int(K * 6)].mean(0) * .55 + np.array([.40, .43, .47]); a = nevoa(a, hz, 7, .55)
    return nevoa(cordilheira(a, 11, 1900, 900, 8200, 3600, (.24, .28, .37), (.98, .98, 1.0), hz, SUN, .40, 8000, passos=520, amb=.42, pisco=1.35), hz, 1.5, .80)

def cidade(a, rng):
    e = (Y0 - np.arange(H))[:, None] / K; a = a + np.exp(-np.clip(e, 0, 99) / 9)[..., None] * np.array([.34, .06, .36], np.float32); st = np.zeros((H, W), np.float32)
    for _ in range(W // 3): st[rng.integers(0, int(Y0 * .8)), rng.integers(W)] = rng.uniform(.2, 1) ** 2
    a = a + gf(st, .6)[..., None] * 1.6
    for l, (t, n, s) in enumerate(((.62, 120, .8), (.32, 80, 1.15), (.08, 46, 1.6))):
        cor = np.array([.030, .022, .060]) * (1 - t) + np.array([.24, .10, .34]) * t; pr = []
        def f(d, k, y):
            for _ in range(n):
                x = rng.random() * 360; w = rng.uniform(.7, 2.1) * s; h = (rng.uniform(1.5, 7) + 7 * (rng.random() < .14)) * s; pr.append((x, w, h)); d.rectangle(((x - w / 2) * k, y - h * k, (x + w / 2) * k, y), fill=255); q = rng.random()
                if q < .4: d.rectangle(((x - w * .3) * k, y - (h + .7 * s) * k, (x + w * .3) * k, y), fill=255); d.line((x * k, y - (h + 2 * s) * k, x * k, y - h * k), fill=255, width=max(1, int(.05 * k)))
                elif q < .6: d.polygon([((x - w / 2) * k, y - h * k), ((x + w / 2) * k, y - (h + w * .8) * k), ((x + w / 2) * k, y - h * k)], fill=255)
            d.rectangle((0, y - .5 * k, W * 2, H * 2), fill=255)
        a = poe(a, camada(f), cor.astype(np.float32)); C = [(1.0, .10, .75), (.10, .85, 1.0), (1.0, .45, .08), (.55, .25, 1.0)]; z = [np.zeros((H, W), np.float32) for _ in C]; jn = np.zeros((H, W, 3), np.float32); g = max(1, int(.16 * K * s))
        for x, w, h in pr:
            i = rng.integers(4); x0, x1, y1 = int((x - w / 2) * K), int((x + w / 2) * K), int(Y0 - h * K); q = rng.random()
            if q < .38: z[i][max(0, y1):int(Y0), x0 % W] = .9
            if q > .30 and q < .62: z[i][max(0, y1):max(1, y1 + 1 + int(.05 * K * s)), max(0, x0):x1] = .9
            if q > .8: yb = int(Y0 - h * rng.uniform(.45, .8) * K); z[i][yb:yb + max(2, int(.8 * s * K)), max(0, x0 + 1):x0 + max(3, int(w * .6 * K))] = .55
            c = np.array([(1., .78, .45), (.7, .85, 1.)][rng.integers(2)], np.float32) * (1 - t * .7)
            for yy in range(max(0, y1) + g, int(Y0), g * 2):
                for xx in range(x0 + g, x1 - 1, g * 2):
                    if rng.random() < .30: jn[yy:yy + max(1, g // 2 + 1), xx % W] = c * rng.uniform(.15, .8)
        a = a + jn * .8
        for m, c in zip(z, C): a = a + m[..., None] * np.array(c, np.float32) * (1 - t * .6); a = brilho(a, m, np.array(c) * (1 - t * .5), ((.25, .30 * K * .25), (1.1, .35 * K * .5)))
    for x in (40, 128, 230, 300):   # fachos de luz da arena
        yy, xx = np.mgrid[0:H, 0:W]; an = rng.uniform(-.45, .45); d = np.abs((xx / K - x + 180) % 360 - 180 - e * an); a = a + (np.exp(-(d / (.5 + .05 * np.clip(e, 0, 99))) ** 2) * np.exp(-np.clip(e, 0, 99) / 22) * .22)[..., None] * np.array([.6, .55, 1.0], np.float32)
    return nevoa(a, (.20, .06, .26), 1.5, .55)

if __name__ == '__main__':
    for k in (sys.argv[4:] or J):
        nome, e0, e1, sat, g, tint, gam = J[k]; e = A.shrink(A.read_hdr(PH + nome + '.hdr'), 8); h, w = e.shape[:2]; m = np.unravel_index(np.argmax(e.sum(-1)), (h, w)); rot = ((m[1] + .5) / w - .5) * 2 * np.pi - SUN
        im = Image.open(PH + nome + '.jpg').convert('RGB'); w, h = im.size; im = im.crop((0, int(h * (90 - e1) / 180), w, int(h * (90 - e0) / 180))).resize((W, H), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32) / 255; a = np.roll(a, -int(round(rot / (2 * np.pi) * W)), 1); l = (a @ np.array([.3, .59, .11], np.float32))[..., None]; a = np.clip(np.clip(l + (a - l) * sat, 0, 1) ** gam * g * np.array(tint, np.float32), 0, 1)
        f = {'0': fundicao, '1': vulcoes, '2': montanhas, '5': cidade}.get(k)
        if f: a = f(a, np.random.default_rng(int(k) * 7 + 3))
        if k == '3': a = nevoa(np.stack([gf(a[..., q], K * .22, mode=('nearest', 'wrap')) for q in range(3)], -1), a.mean((0, 1)) * 1.05, 14, .75)
        a = np.clip(a, 0, 1); Image.fromarray((a * 255 + .5).astype(np.uint8)).save(OUT + 'ceu%s.jpg' % k, quality=80, optimize=True); print(k, nome, a.shape, os.path.getsize(OUT + 'ceu%s.jpg' % k) // 1024, 'KB', flush=True)
        if os.environ.get('TEX'):   # dados/src/main/assets/gl: textura ETC2 de 4 em 4 linhas
            import tex; q = np.asarray(Image.fromarray((a * 255 + .5).astype(np.uint8)).resize((W, H // 4 * 4), Image.LANCZOS)).astype(np.float32) / 255; q = q + np.random.default_rng(1).normal(0, .004, q.shape[:2])[..., None]; print('  tex', tex.write(os.environ['TEX'] + '/horizonte%s.tex' % k, tex.RGB, [[q.astype(np.float32)]]) // 1024, 'KB', q.shape, flush=True)
