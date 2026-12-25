#!/usr/bin/env python3
"""Vegetação do jogo: coníferas, árvores mortas e do pântano, capim e arbustos secos. Uso: flora.py <pasta ph> <dados/src/main/assets/gl>"""
import sys, os, struct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
from tex import *
PH, OUT = sys.argv[1] + '/', sys.argv[2] + '/'
N, Q = 512, 4
R = np.random.default_rng(7)
def col(c, j=.12): c = np.array(c) * (1 + R.normal(0, j)) + R.normal(0, 5, 3) * (j > 0); return tuple(int(x) for x in np.clip(c, 0, 255))
def folhas():
    im = Image.new('RGBA', (N * Q, N * Q), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def ln(x0, y0, x1, y1, c, w): d.line((x0 * Q, y0 * Q, x1 * Q, y1 * Q), fill=c + (255,), width=max(1, int(w * Q)))
    # 0 e 1: galhos de conífera (o caule vai da esquerda para a direita)
    for k, (gx, gy) in enumerate(((0, 0), (256, 0))):
        L = 246; cy = gy + 128
        def agulhas(x0, y0, x1, y1, n, tam, lay):
            a = np.arctan2(y1 - y0, x1 - x0)
            for i in range(n):
                t = R.random(); x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t; s = R.choice((-1, 1)); b = a + s * R.uniform(.45, 1.05); l = tam * R.uniform(.6, 1.1) * (1 - .35 * t)
                ln(x, y, x + np.cos(b) * l, y + np.sin(b) * l, col([(26, 44, 24), (46, 72, 36), (78, 104, 52)][lay], .2), R.uniform(.9, 1.7))
        tw = []
        for i in range(26):
            t = .06 + .9 * i / 26 + R.uniform(-.015, .015); s = 1 if i % 2 else -1; l = (112 * (1 - t) ** .8 + 16) * R.uniform(.8, 1.1); a = s * R.uniform(.62, .95); x0 = gx + 4 + t * L; tw.append((x0, cy, x0 + np.cos(a) * l, cy + np.sin(a) * l))
        for lay in range(3):
            for x0, y0, x1, y1 in tw:
                x1, y1 = min(x1, gx + 253), np.clip(y1, gy + 3, gy + 253); agulhas(x0, y0, x1, y1, int(np.hypot(x1 - x0, y1 - y0) * 1.7), 17, lay)
                if lay == 0: ln(x0, y0, x1, y1, col((58, 42, 28)), 2.2)
            agulhas(gx + 6, cy, gx + L, cy, 170, 18, lay)
            if lay == 0: ln(gx + 2, cy, gx + L, cy, col((62, 44, 30), .05), 3.6)
    # 2: musgo pendente (de cima para baixo)
    for i in range(150):
        x = 128 + R.normal(0, 46); x = np.clip(x, 14, 242); y = 258; l = R.uniform(70, 246) * np.exp(-((x - 128) / 90) ** 2); c = [(66, 74, 46), (92, 100, 62), (120, 126, 84)][min(2, i // 60)]; px = x
        for q in range(int(l / 7)):
            nx = px + R.normal(0, 2.6); ln(px, y, nx, y + 7, col(c, .14), R.uniform(1, 2.4)); px, y = nx, y + 7
    # 3: capim alto (base embaixo)
    for i in range(110):
        x = 384 + R.normal(0, 26); h = R.uniform(60, 122); b = (x - 384) / 26 * R.uniform(.1, .5) + R.normal(0, .12); y = 383; px = x; c = [(52, 62, 26), (84, 96, 38), (126, 128, 62)][min(2, i // 45)]
        for q in range(8): nx = px + b * h / 8 * (q / 3); ln(px, y, np.clip(nx, 260, 508), y - h / 8, col(c, .1), 3.0 * (1 - q / 9)); px, y = nx, y - h / 8
        if i % 13 == 0: ln(px, y, px, y - 12, (88, 58, 30), 5)
    # 4: arbusto seco
    def ramo(x, y, a, l, w):
        if w < .7 or l < 5: return
        x1, y1 = x + np.cos(a) * l, y + np.sin(a) * l
        if not (262 < x1 < 506 and 390 < y1 < 511): return
        ln(x, y, x1, y1, col((124, 96, 62), .18), w)
        for s in (-1, 1): ramo(x1, y1, a + s * R.uniform(.2, .7), l * R.uniform(.65, .9), w * .72)
    for i in range(16): ramo(384 + R.normal(0, 10), 510, -np.pi / 2 + R.normal(0, .75), R.uniform(16, 27), 4.2)
    a = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
    # preenche a cor sob as partes vazias (evita halo escuro nos mips)
    rgb, al = a[..., :3].copy(), a[..., 3]; acc = rgb * al[..., None]; w = al.copy()
    for s in (1, 2, 4, 8, 16, 32):
        for ax in (0, 1):
            for sg in (-s, s): acc += np.roll(acc, sg, ax) * .5; w += np.roll(w, sg, ax) * .5
        m = w.max() / 4; acc /= m; w /= m
    fill = acc / np.maximum(w, 1e-5)[..., None]; rgb = np.where(al[..., None] > .02, rgb / np.maximum(al, .02)[..., None] * 1.0, fill); rgb = np.clip(rgb * al[..., None] + fill * (1 - al[..., None]), 0, 1)
    return rgb, al
def mips_alpha(rgb, al):
    """Mips que preservam a fração de pontos visíveis no corte de alfa .5"""
    M = mips_color(np.concatenate([rgb, al[..., None]], -1)); cov = (al > .5).mean()
    for m in M[1:]:
        a = m[..., 3]; t = np.quantile(a, 1 - cov); m[..., 3] = np.clip(a * (.5 / max(t, .02)), 0, 1)
    return M

class Malha:
    def __init__(s): s.v, s.n, s.uv, s.m, s.ao, s.i, s.c = [], [], [], [], [], [], []
    def vert(s, p, n, uv, m, ao): s.v.append(p); s.n.append(n / max(1e-6, np.linalg.norm(n))); s.uv.append(uv); s.m.append(m); s.ao.append(ao); return len(s.v) - 1
    def tubo(s, P, Rd, k, vrep=1.0, aof=None, lob=0):
        prev = None; L = 0; P = [np.array(p, float) for p in P]
        for j, p in enumerate(P):
            t = P[min(j + 1, len(P) - 1)] - P[max(j - 1, 0)]; t /= np.linalg.norm(t); u = np.cross(t, [0, 1, 0] if abs(t[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); w = np.cross(t, u)
            if j: L += np.linalg.norm(p - P[j - 1])
            row = []
            for q in range(k + 1):
                a = 2 * np.pi * q / k; d = np.cos(a) * u + np.sin(a) * w; r = Rd[j] * (1 + (lob * np.cos(a * 5 + 1) * max(0, 1 - j / 2) if lob else 0)); row.append(s.vert(p + d * r, d, (q / k * 1.0, L * .35 * vrep), 0, (aof(p) if aof else 1)))
            if prev:
                for q in range(k): s.i += [prev[q], prev[q + 1], row[q + 1], prev[q], row[q + 1], row[q]]
            prev = row
    def carta(s, P, W, uv0, uv1, nrm, ao, rolled=None):
        """Faixa de folhagem: pontos P (centro), larguras W (vetores), uv de uv0 a uv1 ao longo de u ou v."""
        prev = None; n = len(P)
        for j in range(n):
            t = j / (n - 1); a = s.vert(np.array(P[j]) - W[j], nrm[j], uv0(t), 1, ao[j]); b = s.vert(np.array(P[j]) + W[j], nrm[j], uv1(t), 1, ao[j])
            if prev: s.c += [prev[0], prev[1], b, prev[0], b, a]
            prev = (a, b)
    def salva(s, nome):
        co, no, uv = np.array(s.v), np.array(s.n), np.array(s.uv); idx = np.array(s.i + s.c); co = co * [1, -1, 1]; no = no * [1, -1, 1]; sc = float(np.abs(co).max()) * 1.0001; n = len(co); assert n < 65536
        a = np.zeros(n, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('i', 'u1', 4)]); a['p'][:, :3] = np.round(co / sc * 32767); a['n'][:, :3] = np.round(no * 127); a['u'] = np.round(np.clip(uv * 16384, -32767, 32767)); a['i'][:, 0] = s.m; a['i'][:, 2] = np.round(np.clip(s.ao, 0, 1) * 255)
        with open(OUT + 'p_' + nome + '.bin', 'wb') as f:
            f.write(struct.pack('<6I', 0x314D524D, n, len(idx), 0, 0, 2)); f.write(struct.pack('<7f', sc, *co.min(0), *co.max(0))); f.write(struct.pack('<4I', 0, len(s.i), len(s.i), len(s.c))); f.write(a.tobytes()); f.write(idx.astype('<u2').tobytes())
        print(nome, 'vert', n, 'tris', len(s.i) // 3, '+', len(s.c) // 3)

def conifera(nome, h, larg, sem):
    r = np.random.default_rng(sem); M = Malha(); M.tubo([(0, 0, -.3), (0, 0, h * .3), (0, 0, h * .97)], [.026 * h, .019 * h, .004 * h], 6, 1, lambda p: .5)
    z = .10 * h; k = 0
    while z < .97 * h:
        q = z / h; L = larg * (1 - q) ** .78 + .10 * larg; nb = 7 if q < .5 else 6 if q < .8 else 5; a0 = r.random() * 6.28
        for b in range(nb):
            a = a0 + b * 2 * np.pi / nb + r.normal(0, .12); d = np.array([np.cos(a), np.sin(a), 0]); s = np.array([-np.sin(a), np.cos(a), 0]); l = L * r.uniform(.82, 1.12); dr = r.uniform(.24, .42) * (1.05 - q * .8); ro = r.normal(0, .22)
            P = [np.array([0, 0, z]) + d * l * t + np.array([0, 0, 1]) * (l * (.10 * t - (dr + .10) * t * t)) for t in (.02, .5, 1.0)]; w = l * .47; W = [(s * np.cos(ro) + np.array([0, 0, 1]) * np.sin(ro)) * w * f for f in (1, 1, 1)]
            nn = [d * .55 + np.array([0, 0, .8]), d * .7 + np.array([0, 0, .75]), d * .9 + np.array([0, 0, .5])]; v = r.integers(0, 2) * .5; u = 0.0; fl = r.random() < .5; a1, a2 = (0, .5) if fl else (.5, 0)
            M.carta(P, W, lambda t, v=v, a1=a1: (v + .5 * t, a1), lambda t, v=v, a2=a2: (v + .5 * t, a2), nn, [.34 + .2 * q, .72, 1.0])
        z += h * (.062 if q < .6 else .05); k += 1
    M.carta([np.array([0, 0, h * .86]), np.array([0, 0, h * 1.02])], [np.array([.09 * larg, 0, 0])] * 2, lambda t: (.0 + .5 * t, 0), lambda t: (.5 * t, .5), [np.array([0, 0, 1.])] * 2, [1, 1]); M.salva(nome)

def arvore(nome, h, sem, musgo, raizes, seg=5):
    """Árvore sem folhas com galhos tortos; com musgo pendente e raízes de sustentação no pântano."""
    r = np.random.default_rng(sem); M = Malha(); aof = lambda p: .5 + .5 * min(1, max(0, p[2] / (h * .4)))
    def galho(p, d, l, rad, niv):
        n = 4 if niv == 0 else 3; P, Rr = [p.copy()], [rad]; d = d / np.linalg.norm(d)
        for j in range(n):
            d = d + r.normal(0, .20 if niv else .11, 3) + np.array([0, 0, .06 if niv else .10]); d /= np.linalg.norm(d); P.append(P[-1] + d * l / n); Rr.append(rad * (1 - .72 * (j + 1) / n))
        M.tubo(P, Rr, (8 if raizes else 7) if niv == 0 else 5 if niv == 1 else 3, 1, aof)
        if musgo and niv >= 1:
            for j in range(1, len(P)):
                if r.random() < (.75 if niv == 1 else .55):
                    c = (P[j] + P[j - 1]) / 2; a = r.random() * np.pi; s = np.array([np.cos(a), np.sin(a), 0]); w = r.uniform(.35, .7); L = r.uniform(.8, 2.1) * h / 9
                    M.carta([c + [0, 0, .05], c - [0, 0, L * .5], c - [0, 0, L]], [s * w] * 3, lambda t: (0.0, .505 + .49 * t), lambda t: (.5, .505 + .49 * t), [np.array([-s[1], s[0], .6])] * 3, [.7, .85, 1.0])
        if niv >= 2: return
        for j in range(5 if niv == 0 else 3):
            t = r.uniform(.42, .98) if niv == 0 else r.uniform(.35, 1); f = t * n; i = min(n - 1, int(f)); b = P[i] + (P[i + 1] - P[i]) * (f - i); a = j * 2.4 + r.normal(0, .5); e = r.uniform(.25, .75); dd = np.array([np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e)]) * .9 + d * .35
            galho(b, dd, l * (r.uniform(.42, .62) if niv == 0 else r.uniform(.4, .6)), Rr[i] * .55, niv + 1)
    rad = h * (.036 if raizes else .027); galho(np.array([0., 0, -.1]), np.array([r.normal(0, .08), r.normal(0, .08), 1.]), h * .72, rad, 0)
    if raizes:
        for j in range(7):
            a = j * 2 * np.pi / 7 + r.normal(0, .15); l = r.uniform(.9, 1.5) * h * .11; d = np.array([np.cos(a), np.sin(a), 0]); M.tubo([d * rad * .4 + [0, 0, h * .15], d * l * .45 + [0, 0, h * .065], d * l + [0, 0, -.25]], [rad * .5, rad * .52, rad * .28], 5, 1, aof)
    M.salva(nome)

def tufo(nome, n, w, h, cel, sem, abre):
    r = np.random.default_rng(sem); M = Malha(); u0, v0, u1, v1 = cel
    for i in range(n):
        a = i * np.pi / n + r.normal(0, .2); s = np.array([np.cos(a), np.sin(a), 0]); o = np.array([r.normal(0, abre), r.normal(0, abre), 0]); k = r.uniform(.75, 1.15); lean = np.array([r.normal(0, .12), r.normal(0, .12), 1]) * h * k
        M.carta([o - [0, 0, .06], o + lean], [s * w * k, s * w * k * 1.08], lambda t: (u0, v1 + (v0 - v1) * t), lambda t: (u1, v1 + (v0 - v1) * t), [np.array([-s[1] * .3, s[0] * .3, .9])] * 2, [.5, 1.0])
    M.i = []; M.salva(nome)

if __name__ == '__main__':
    rgb, al = folhas(); f = np.zeros((N, N, 3), np.float32); f[..., 2] = 1
    write(OUT + 'p_folhas_a.tex', SRGBA, [mips_alpha(rgb, al)]); write(OUT + 'p_folhas_n.tex', RGBA, [mips_nrm(f, np.full((N, N), .78, np.float32), np.ones((N, N), np.float32))])
    Image.fromarray((np.dstack([rgb * al[..., None] + .8 * (1 - al[..., None])]) * 255).astype(np.uint8)).save('/tmp/claude-0/s/286995073562/scratchpad/folhas.png')
    B = PH + 'mdl/fir_tree_01/textures/fir_tree_01_bark_'
    for n, b in (('casca', B),):
        d, nn, a = load(b + 'diff_1k.jpg', N), load(b + 'nor_gl_1k.jpg', N) * 2 - 1, load(b + 'arm_1k.jpg', N); nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-4)
        write(OUT + 'p_' + n + '_a.tex', SRGBA, [mips_color(np.concatenate([d, np.zeros((N, N, 1), np.float32)], -1))]); write(OUT + 'p_' + n + '_n.tex', RGBA, [mips_nrm(nn, a[..., 1], a[..., 0])])
    conifera('pinheiro1', 9.5, 2.7, 1); conifera('pinheiro2', 7.2, 2.3, 2); arvore('cipreste1', 10, 3, True, True); arvore('cipreste2', 8, 8, True, True); arvore('morta1', 7, 5, False, False); arvore('morta2', 5.5, 12, False, False)
    tufo('capim', 6, .75, 1.7, (.505, .505, .995, .748), 3, .35); tufo('seco', 5, .8, .95, (.505, .755, .995, .998), 4, .12)
