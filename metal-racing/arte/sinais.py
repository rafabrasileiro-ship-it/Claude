"""Anúncios fictícios (camada 16) e placas/letreiros (camada 17) usados nas muretas, no pórtico e nos painéis da pista."""
import os, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = os.environ.get('FONTES', '/tmp/claude-0/s/286995073562/scratchpad/fontes/ttf/')
Q = 4   # superamostragem
def font(n, s): return ImageFont.truetype(F + n + '.ttf', int(s * Q))
def fit(d, box, txt, fn, col, k=.84, spread=None):
    x0, y0, x1, y1 = [v * Q for v in box]; w, h = x1 - x0, y1 - y0; s = 200
    f = ImageFont.truetype(F + fn + '.ttf', s); b = d.textbbox((0, 0), txt, font=f); s = int(s * min(w * k / max(1, b[2] - b[0]), h * k / max(1, b[3] - b[1])))
    f = ImageFont.truetype(F + fn + '.ttf', max(4, s)); b = d.textbbox((0, 0), txt, font=f)
    d.text((x0 + (w - b[2] - b[0]) / 2, y0 + (h - b[3] - b[1]) / 2), txt, font=f, fill=col)
# 24 faixas de 256 × 42 (2 colunas × 12 linhas): fundo, texto, cor, fonte, ornamento
ADS = [
 ('#0d0d10', 'METAL RACING', '#ff8a1e', 'blackops', 'xad'), ('#c8102e', 'RUGIDO', '#ffffff', 'russo', 'lista'),
 ('#ffcf00', 'TROVÃO OIL', '#141414', 'blackops', 'gota'), ('#0b3d91', 'VOLTRAZ', '#7ff3ff', 'russo', 'raio'),
 ('#f2f2ee', 'FERROSUL', '#b71c1c', 'sairac900', 'eng'), ('#101418', 'KRATOR', '#e9e4d8', 'russo', 'lista'),
 ('#e85d04', 'PISTÃO 88', '#fff6e5', 'blackops', 'lista'), ('#0f5132', 'JACARÉ PNEUS', '#f5e663', 'sairac900', 'pneu'),
 ('#1c1c1c', 'NITROMAX', '#38b6ff', 'russo', 'raio'), ('#efe6d2', 'MAGMA COLA', '#a4161a', 'teko700', 'gota'),
 ('#3a0ca3', 'ÓRBITA FM', '#ffd6ff', 'russo', 'onda'), ('#202a33', 'BLINDAÇO', '#ffb703', 'sairac900', 'eng'),
 ('#ffffff', 'TITÂNIO+', '#1b4965', 'russo', 'lista'), ('#7f1d1d', 'FORNALHA', '#ffd9a0', 'blackops', 'gota'),
 ('#ffb000', 'AÇO & CIA', '#1a1a1a', 'sairac900', 'eng'), ('#0b7a75', 'POLAR ICE', '#eafcff', 'russo', 'onda'),
 ('#111111', 'CASCAVEL', '#9ad01c', 'blackops', 'pneu'), ('#d9d9d6', 'MOLA FORTE', '#22223b', 'teko700', 'eng'),
 ('#5a189a', 'NEON CLUB', '#00f5ff', 'russo', 'raio'), ('#b08900', 'DUNA TOUR', '#2b1d0e', 'sairac900', 'onda'),
 ('#14213d', 'TURBOCRAFT', '#fca311', 'russo', 'lista'), ('#e63946', 'BRASA GRILL', '#fff3e0', 'blackops', 'gota'),
 ('#0d0d10', 'METAL RACING', '#e8e8e8', 'blackops', 'xad'), ('#1d3557', 'ZERO GRAU', '#a8dadc', 'russo', 'onda')]
def orn(d, k, x, y, s, c):
    x, y, s = x * Q, y * Q, s * Q
    if k == 'gota': d.ellipse((x - s * .32, y - s * .12, x + s * .32, y + s * .48), fill=c); d.polygon([(x, y - s * .5), (x - s * .29, y + s * .06), (x + s * .29, y + s * .06)], fill=c)
    elif k == 'raio': d.polygon([(x + s * .12, y - s * .5), (x - s * .30, y + s * .08), (x - s * .02, y + s * .06), (x - s * .14, y + s * .5), (x + s * .30, y - s * .10), (x + s * .02, y - s * .08)], fill=c)
    elif k == 'pneu': d.ellipse((x - s * .46, y - s * .46, x + s * .46, y + s * .46), outline=c, width=int(s * .2)); d.ellipse((x - s * .1, y - s * .1, x + s * .1, y + s * .1), fill=c)
    elif k == 'eng':
        for i in range(8): a = i * np.pi / 4; d.polygon([(x + s * .5 * np.cos(a - .16), y + s * .5 * np.sin(a - .16)), (x + s * .5 * np.cos(a + .16), y + s * .5 * np.sin(a + .16)), (x + s * .2 * np.cos(a + .5), y + s * .2 * np.sin(a + .5)), (x + s * .2 * np.cos(a - .5), y + s * .2 * np.sin(a - .5))], fill=c)
        d.ellipse((x - s * .36, y - s * .36, x + s * .36, y + s * .36), outline=c, width=int(s * .16))
    elif k == 'onda':
        for i in range(3): d.arc((x - s * (.18 + i * .16), y - s * (.18 + i * .16), x + s * (.18 + i * .16), y + s * (.18 + i * .16)), 200, 340, fill=c, width=int(s * .1))
        d.ellipse((x - s * .08, y - s * .02, x + s * .08, y + s * .14), fill=c)
    elif k == 'xad':
        for i in range(4):
            for j in range(4):
                if (i + j) % 2 == 0: d.rectangle((x + (i / 4 - .5) * s, y + (j / 4 - .5) * s, x + ((i + 1) / 4 - .5) * s, y + ((j + 1) / 4 - .5) * s), fill=c)
    else:
        for i in range(3): d.polygon([(x - s * .4 + i * s * .26, y + s * .42), (x - s * .1 + i * s * .26, y - s * .42), (x + s * .04 + i * s * .26, y - s * .42), (x - s * .26 + i * s * .26, y + s * .42)], fill=c)
def ads(N=512):
    im = Image.new('RGB', (N * Q, N * Q), '#222'); d = ImageDraw.Draw(im); h = N / 12
    for i, (bg, t, c, f, o) in enumerate(ADS):
        x, y = (i % 2) * N / 2, (i // 2) * h; d.rectangle((x * Q, y * Q, (x + N / 2) * Q, (y + h) * Q), fill=bg)
        d.rectangle((x * Q, y * Q, (x + N / 2) * Q, (y + 1.6) * Q), fill=c); d.rectangle((x * Q, (y + h - 1.6) * Q, (x + N / 2) * Q, (y + h) * Q), fill=c)
        orn(d, o, x + 21, y + h / 2, h * .62, c); orn(d, o, x + N / 2 - 21, y + h / 2, h * .62, c); fit(d, (x + 38, y + 3, x + N / 2 - 38, y + h - 3), t, f, c, .92)
    return np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
# placas 4 × 4 (128² cada): 0 seta curva dir, 1 seta curva esq, 2 looping, 3 parafuso, 4 salto, 5 morro, 6 grampo, 7 perigo, 8 1, 9 2, 10 3, 11 xadrez, 12-15 letreiro largo LARGADA/CHEGADA
def signs(N=512):
    im = Image.new('RGB', (N * Q, N * Q), '#101216'); d = ImageDraw.Draw(im); c = N / 4
    def cell(k): x, y = (k % 4) * c, (k // 4) * c; return x, y
    for k in (0, 1):
        x, y = cell(k); d.rectangle((x * Q, y * Q, (x + c) * Q, (y + c) * Q), fill='#c8141e'); s = 1 if k == 0 else -1; m = x + c / 2
        for i in (-1, 0, 1):
            q = m + s * i * 40; P = [(q - s * 24, y + 12), (q - s * 4, y + 12), (q + s * 24, y + c / 2), (q - s * 4, y + c - 12), (q - s * 24, y + c - 12), (q + s * 4, y + c / 2)]
            d.polygon([(a * Q, b * Q) for a, b in P], fill='#f6f3ea')
    def losango(k):
        x, y = cell(k); m, n = x + c / 2, y + c / 2; d.rectangle((x * Q, y * Q, (x + c) * Q, (y + c) * Q), fill='#f7b500'); d.rectangle(((x + 5) * Q, (y + 5) * Q, (x + c - 5) * Q, (y + c - 5) * Q), outline='#141414', width=5 * Q); return m, n
    w = 9 * Q
    m, n = losango(2); d.ellipse(((m - 26) * Q, (n - 36) * Q, (m + 26) * Q, (n + 16) * Q), outline='#141414', width=w); d.line([((m - 46) * Q, (n + 26) * Q), ((m - 4) * Q, (n + 16) * Q)], fill='#141414', width=w); d.line([((m + 4) * Q, (n + 16) * Q), ((m + 46) * Q, (n + 26) * Q)], fill='#141414', width=w)
    m, n = losango(3); P = [((m - 46 + t * 92) * Q, (n + np.sin(t * 4 * np.pi) * 24) * Q) for t in np.linspace(0, 1, 60)]; d.line(P, fill='#141414', width=w, joint='curve'); P = [((m - 46 + t * 92) * Q, (n - np.sin(t * 4 * np.pi) * 24) * Q) for t in np.linspace(0, 1, 60)]; d.line(P, fill='#141414', width=int(w * .6), joint='curve')
    m, n = losango(4); d.polygon([((m - 46) * Q, (n + 34) * Q), ((m - 2) * Q, (n + 34) * Q), ((m - 2) * Q, (n + 4) * Q)], fill='#141414'); d.line([((m + 2) * Q, (n - 12) * Q), ((m + 22) * Q, (n - 30) * Q), ((m + 44) * Q, (n - 4) * Q)], fill='#141414', width=w)
    m, n = losango(5); d.polygon([((m - 48) * Q, (n + 32) * Q), ((m + 14) * Q, (n - 24) * Q), ((m + 48) * Q, (n + 32) * Q)], fill='#141414')
    m, n = losango(6); d.line([((m - 20) * Q, (n + 42) * Q), ((m - 20) * Q, (n - 8) * Q)], fill='#141414', width=w); d.arc(((m - 24.5) * Q, (n - 34) * Q, (m + 24.5) * Q, (n + 16) * Q), 180, 360, fill='#141414', width=w); d.line([((m + 20) * Q, (n - 10) * Q), ((m + 20) * Q, (n + 20) * Q)], fill='#141414', width=w); d.polygon([((m + 4) * Q, (n + 16) * Q), ((m + 36) * Q, (n + 16) * Q), ((m + 20) * Q, (n + 42) * Q)], fill='#141414')
    m, n = losango(7); d.polygon([(m * Q, (n - 40) * Q), ((m - 44) * Q, (n + 36) * Q), ((m + 44) * Q, (n + 36) * Q)], fill='#141414'); d.rectangle(((m - 5) * Q, (n - 14) * Q, (m + 5) * Q, (n + 14) * Q), fill='#f7b500'); d.ellipse(((m - 6) * Q, (n + 19) * Q, (m + 6) * Q, (n + 31) * Q), fill='#f7b500')
    for i, t in enumerate('123'):
        x, y = cell(8 + i); d.rectangle((x * Q, y * Q, (x + c) * Q, (y + c) * Q), fill='#f4f1e8'); fit(d, (x, y, x + c, y + c), t, 'russo', '#c8141e', .8)
    x, y = cell(11); d.rectangle((x * Q, y * Q, (x + c) * Q, (y + c) * Q), fill='#f2f2f2')
    for i in range(8):
        for j in range(8):
            if (i + j) % 2: d.rectangle(((x + i * c / 8) * Q, (y + j * c / 8) * Q, (x + (i + 1) * c / 8) * Q, (y + (j + 1) * c / 8) * Q), fill='#0c0c0c')
    y = 3 * c; d.rectangle((0, y * Q, N * Q, N * Q), fill='#050608')   # letreiro de LED: duas linhas de 512 × 64
    fit(d, (0, y, N, y + 64), 'METAL RACING', 'russo', '#ff8f1f', .82); fit(d, (0, y + 64, N, y + 128), 'LARGADA  /  CHEGADA', 'russo', '#35e0ff', .72)
    a = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
    g = np.ones((N, N), np.float32); yy, xx = np.mgrid[0:N, 0:N]; dots = .25 + .95 * ((xx % 4 < 3) & (yy % 4 < 3)); q = int(3 * c); a = a.copy(); a[q:] = np.clip(a[q:] * dots[q:, :, None], 0, 1)
    return a
if __name__ == '__main__':
    o = np.concatenate([ads(), signs()], 1); Image.fromarray((o * 255).astype(np.uint8)).save('/tmp/claude-0/s/286995073562/scratchpad/sinais.png')
