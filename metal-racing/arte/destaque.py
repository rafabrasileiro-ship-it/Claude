#!/usr/bin/env python3
"""Imagem de destaque da loja (1024×500, sem transparência): foto do jogo + logotipo. Uso: destaque.py <foto.png> <logo.png> <saida.png>"""
import sys, numpy as np
from PIL import Image, ImageFilter
F, G, SAI = sys.argv[1:4]; W, H = 2048, 1000
a = Image.open(F).convert('RGB'); s = max(W / a.size[0], H / a.size[1]); a = a.resize((round(a.size[0] * s), round(a.size[1] * s)), Image.LANCZOS); x = (a.size[0] - W) // 2; y = a.size[1] - H; a = a.crop((x, y, x + W, y + H))
c = np.asarray(a).astype(float) / 255; yy, xx = np.mgrid[0:H, 0:W]; u, v = xx / W, yy / H
c = c * (1 - .62 * np.clip(1 - v / .42, 0, 1) ** 1.2)[..., None] * (1 - .30 * np.clip(np.abs(u - .5) * 2 - .55, 0, 1) / .45)[..., None]; m = c.mean(-1, keepdims=True); c = np.clip((m + (c - m) * 1.10 - .5) * 1.06 + .5, 0, 1)
a = Image.fromarray((c * 255 + .5).astype(np.uint8)).convert('RGBA')
g = Image.open(G).convert('RGBA'); g = g.crop(g.getbbox()); w = int(W * .74); g = g.resize((w, round(w * g.size[1] / g.size[0])), Image.LANCZOS); p = ((W - w) // 2, int(H * .075))
sb = Image.new('RGBA', (W, H)); k = Image.new('RGBA', g.size, (0, 0, 0, 255)); k.putalpha(g.getchannel('A')); sb.paste(k, (p[0], p[1] + 14)); sb = sb.filter(ImageFilter.GaussianBlur(22)); br = Image.new('RGBA', (W, H)); k = Image.new('RGBA', g.size, (255, 110, 30, 150)); k.putalpha(g.getchannel('A').point(lambda q: int(q * .55))); br.paste(k, p); br = br.filter(ImageFilter.GaussianBlur(40))
for l in (br, sb): a.alpha_composite(l)
a.alpha_composite(g, p); a.convert('RGB').resize((1024, 500), Image.LANCZOS).save(SAI, optimize=True)
