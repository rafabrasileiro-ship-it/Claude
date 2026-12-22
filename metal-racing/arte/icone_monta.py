#!/usr/bin/env python3
"""Monta o ícone: camadas do ícone adaptativo (108 dp), ícone antigo (48 dp) e ícone da loja (512 px). Uso: icone_monta.py <carro.png> <app/src/main/res> <loja>"""
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter as gf, map_coordinates as mc
CAR, RES, LOJA = sys.argv[1:4]; N = 1024; rng = np.random.default_rng(11)

def ruido(n, f, oct=5, per=False):
    """fBm suave n×n; f = células no primeiro oitavo."""
    o = np.zeros((n, n)); a = 1.; t = 0.
    for _ in range(oct):
        g = rng.random((f + 3, f + 3)); y, x = np.mgrid[0:n, 0:n] / n * f + 1; o += a * mc(g, [y, x], order=3, mode='wrap'); t += a; a *= .5; f *= 2
    return o / t
def rampa(v, ps):
    v = np.clip(v, 0, 1); xs = [p[0] for p in ps]; return np.stack([np.interp(v, xs, [p[1][k] for p in ps]) for k in range(3)], -1)
def fundo(cx=.52, cy=.50, hz=.66):
    """Bola de fogo em volta do carro: ruído dobrado ao longo dos raios, fagulhas e quinas escuras."""
    y, x = np.mgrid[0:N, 0:N] / N; dx, dy = x - cx, (y - cy) * 1.05; r = np.hypot(dx, dy); th = np.arctan2(dy, dx)
    P = ruido(N, 5); Q = ruido(N, 9); a = (th + np.pi) / (2 * np.pi) * N * .999; raio = np.clip(r * 1.25 + (Q - .5) * .10, 0, .999) * N
    f1 = mc(ruido(N, 14, 5), [a, raio * .35], order=1, mode='wrap'); f2 = mc(ruido(N, 30, 4), [(a * 2) % N, raio * .5], order=1, mode='wrap'); costura = np.clip((np.pi - np.abs(th)) / .5, 0, 1); f1 = f1 * costura + P * (1 - costura); f2 = f2 * costura + Q * (1 - costura)
    v = 1.16 - r * 2.0 + (f1 - .5) * 1.25 + (f2 - .5) * .55 + (P - .5) * .5; v = np.clip(v, 0, 1)
    c = rampa(v, [(0, (.055, .012, .012)), (.22, (.20, .028, .015)), (.42, (.62, .09, .02)), (.60, (.95, .30, .03)), (.78, (1., .62, .10)), (.92, (1., .88, .42)), (1, (1., .97, .78))])
    # chão: asfalto escuro com o reflexo do fogo, a partir do horizonte
    g = np.clip((y - hz) / .02, 0, 1)[..., None]; pr = np.clip((y - hz) / (1 - hz), 0, 1); esp = c[np.clip(int(2 * hz * N) - np.arange(N), 0, N - 1)][:, :, :]; esp = np.stack([gf(esp[..., k], (26, 5)) for k in range(3)], -1); gr = ruido(N, 60, 4)[..., None]
    chao = np.array((.070, .042, .034)) * (.7 + .7 * gr) + esp * (1.25 * np.exp(-pr * 2.6) * np.exp(-((x - cx) / .42) ** 2))[..., None] * (.6 + .8 * gr); c = c * (1 - g) + chao * g
    im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im, 'RGBA')
    for _ in range(90):
        t = rng.uniform(0, 2 * np.pi); q = rng.uniform(.26, .72); l = rng.uniform(.006, .04); w = rng.uniform(1.5, 5.); px, py = cx + np.cos(t) * q, cy + np.sin(t) * q
        if py > hz - .02: continue
        d.line([(px * N, py * N), ((px + np.cos(t) * l) * N, (py + np.sin(t) * l) * N)], fill=(255, int(rng.uniform(150, 235)), int(rng.uniform(40, 130)), 235), width=int(w))
    b = np.asarray(im).astype(float) / 255; b += np.stack([gf(np.maximum(b[..., k] - .75, 0), 14) for k in range(3)], -1) * .35
    return np.clip(b, 0, 1)
def carro(larg, cx, cy):
    """Carro na tela N×N, com largura e centro dados em fração; contorno de fogo e sombra no chão."""
    a = Image.open(CAR).convert('RGBA'); a = a.crop(a.point(lambda v: 255 if v > 24 else 0).getchannel('A').getbbox()); w = int(N * larg); h = int(w * a.size[1] / a.size[0]); a = a.resize((w, h), Image.LANCZOS); t = Image.new('RGBA', (N, N)); t.paste(a, (int(N * cx - w / 2), int(N * cy - h / 2))); return t, int(N * cy + h / 2)
def frente(larg, cx, cy):
    t, base = carro(larg, cx, cy); al = np.asarray(t.getchannel('A')).astype(float) / 255; y, x = np.mgrid[0:N, 0:N] / N
    s = np.exp(-(((x - cx) / (larg * .52)) ** 4 + ((y - (base / N - .030)) / .050) ** 2)) * .95; halo = np.clip(gf(al, 5) * 1.9, 0, 1) * .75
    e = 1 - (1 - s) * (1 - halo); o = np.zeros((N, N, 4)); o[..., :3] = (.05, .012, .008); o[..., 3] = e; c = np.asarray(t).astype(float) / 255; cc = c[..., :3]; m = cc.mean(-1, keepdims=True); cc = np.clip((m + (cc - m) * 1.12 - .5) * 1.08 + .52, 0, 1)
    A = c[..., 3:]; oa = A + o[..., 3:] * (1 - A); rgb = (cc * A + o[..., :3] * o[..., 3:] * (1 - A)) / np.maximum(oa, 1e-4); return np.concatenate([rgb, oa], -1)
u8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); sobre = lambda f, b: f[..., :3] * f[..., 3:] + b * (1 - f[..., 3:])
F = fundo(); os.makedirs(LOJA, exist_ok=True); os.makedirs(RES + '/drawable-nodpi', exist_ok=True); os.makedirs(RES + '/mipmap-xxxhdpi', exist_ok=True); os.makedirs(RES + '/mipmap-anydpi-v26', exist_ok=True)
# loja: carro grande, quase até as bordas
loja = sobre(frente(.95, .50, .555), F); u8(loja).resize((512, 512), Image.LANCZOS).save(LOJA + '/icone-512.png', optimize=True)
# adaptativo: só o círculo central de 66 dp é garantido
fr = frente(.605, .50, .505); z = F  # o fundo inteiro cobre os 108 dp
u8(z).resize((432, 432), Image.LANCZOS).save(RES + '/mipmap-xxxhdpi/ic_fundo.webp', quality=88); u8(fr).resize((432, 432), Image.LANCZOS).save(RES + '/mipmap-xxxhdpi/ic_carro.webp', quality=92)
open(RES + '/mipmap-anydpi-v26/ic_launcher.xml', 'w').write('''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_fundo" />
    <foreground android:drawable="@mipmap/ic_carro" />
</adaptive-icon>
''')
# Android 7: quadrado de cantos redondos já pronto
m = Image.new('L', (N, N), 0); ImageDraw.Draw(m).rounded_rectangle((40, 40, N - 41, N - 41), 200, fill=255); a = u8(loja).convert('RGBA'); a.putalpha(m); a.resize((192, 192), Image.LANCZOS).save(RES + '/mipmap-xxxhdpi/ic_launcher.webp', quality=92)
# prova: como fica no celular
p = Image.new('RGB', (1180, 540), (38, 44, 56)); p.paste(u8(loja).resize((512, 512), Image.LANCZOS), (14, 14)); q = u8(sobre(fr, z)).crop((N // 6, N // 6, N - N // 6, N - N // 6)); X = 560
for s, y in ((288, 14), (144, 320), (72, 320), (48, 320)):
    k = Image.new('L', (s * 4, s * 4), 0); ImageDraw.Draw(k).ellipse((0, 0, s * 4 - 1, s * 4 - 1), fill=255); p.paste(q.resize((s, s), Image.LANCZOS), (X, y), k.resize((s, s), Image.LANCZOS)); X += 0 if s == 288 else s + 20
p.paste(q.resize((288, 288), Image.LANCZOS), (870, 14)); X = 870
for s in (144, 72, 48): p.paste(u8(loja).resize((s, s), Image.LANCZOS), (X, 320)); X += s + 14
p.save(LOJA + '/../../metal-racing-prova-icone.png' if False else os.environ.get('PROVA', '/tmp/prova.png'))
