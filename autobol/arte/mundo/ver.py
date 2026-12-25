# Olhada rápida nas cidades, sem placa de vídeo: desenha os triângulos com sombra simples. ver.py saida.png cidade[,cidade] "x,y,z" "x,y,z" [abertura]
from malha import *  # noqa
import pickle
import numba as nb
from PIL import Image

COR = dict(reboco='#f2efe8', reboco_gasto='#dfd6c6', reboco_tijolo='#d8bfa8', pedra_amarela='#c9b48c', pedra_solta='#a89d8a', pedra_cinza='#9b978d', pedra_clara='#cfc6b2', tijolo='#b98d6e', telha='#b56e4a', telha_velha='#a87a58', calcamento='#8f8a80', piazza='#a8957e', laje='#b0a898', asfalto='#5d5d5e', cascalho='#d9d0ba', madeira='#a98a62', marmore='#eae6dc', liso='#ffffff')


@nb.njit(cache=True)
def raster(P, uv, cor, modo, tri, at, img, zb, W, H, f, luz):
    for t in range(len(tri)):
        a, b, c = tri[t, 0], tri[t, 1], tri[t, 2]; za, zb_, zc = P[a, 2], P[b, 2], P[c, 2]
        if za < .15 or zb_ < .15 or zc < .15:
            continue
        xa, ya, xb, yb, xc, yc = W / 2 + f * P[a, 0] / za, H / 2 - f * P[a, 1] / za, W / 2 + f * P[b, 0] / zb_, H / 2 - f * P[b, 1] / zb_, W / 2 + f * P[c, 0] / zc, H / 2 - f * P[c, 1] / zc
        ar = (xb - xa) * (yc - ya) - (xc - xa) * (yb - ya)
        if ar >= -1e-9:
            continue
        x0, x1, y0, y1 = max(0, int(min(xa, xb, xc))), min(W - 1, int(max(xa, xb, xc)) + 1), max(0, int(min(ya, yb, yc))), min(H - 1, int(max(ya, yb, yc)) + 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + .5, y + .5; w0 = ((xb - px) * (yc - py) - (xc - px) * (yb - py)) / ar; w1 = ((xc - px) * (ya - py) - (xa - px) * (yc - py)) / ar; w2 = 1 - w0 - w1
                if w0 < 0 or w1 < 0 or w2 < 0:
                    continue
                iz = w0 / za + w1 / zb_ + w2 / zc
                if iz <= zb[y, x]:
                    continue
                r, g, bl = cor[a, 0], cor[a, 1], cor[a, 2]; m = modo[a]
                if m > 0:
                    u = (w0 * uv[a, 0] / za + w1 * uv[b, 0] / zb_ + w2 * uv[c, 0] / zc) / iz; v = (w0 * uv[a, 1] / za + w1 * uv[b, 1] / zb_ + w2 * uv[c, 1] / zc) / iz
                    i, j = min(at.shape[0] - 1, max(0, int(v * at.shape[0]))), min(at.shape[1] - 1, max(0, int(u * at.shape[1]))); k = at[i, j, 3]
                    if m == 2:
                        if k < 110: continue
                        r, g, bl = at[i, j, 0] / 255, at[i, j, 1] / 255, at[i, j, 2] / 255
                    elif k < 64:
                        q = at[i, j, 0] / 200; r, g, bl = r * q, g * q, bl * q
                    else:
                        r, g, bl = at[i, j, 0] / 255, at[i, j, 1] / 255, at[i, j, 2] / 255
                s = luz[t] if luz is not None else 1.; zb[y, x] = iz; img[y, x, 0], img[y, x, 1], img[y, x, 2] = r * s, g * s, bl * s


def foto(saida, nomes, olho, alvo, W=1280, H=720, ab=60, chao=True):
    o, a = np.array(olho, 'f8'), np.array(alvo, 'f8'); fz = (a - o) / np.linalg.norm(a - o); dx = np.cross(fz, [0, 1., 0]); dx /= np.linalg.norm(dx); dy = np.cross(dx, fz); R = np.stack([dx, dy, fz]); f = W / 2 / math.tan(math.radians(ab / 2)); sol = np.array([-.55, .62, .56]); sol /= np.linalg.norm(sol)
    at = np.asarray(Image.open(os.path.join(TRAB, 'fachadas.png')).convert('RGBA')); img = np.empty((H, W, 3)); yy = np.linspace(0, 1, H)[:, None]; img[:] = (np.array([.52, .68, .86]) * (1 - yy) + np.array([.86, .88, .86]) * yy)[:, None]; zb = np.zeros((H, W)); med = np.array([rgb(COR[n]) for n in CAMADAS]); L = []
    if chao:
        T, E, info = pickle.load(open(os.path.join(TRAB, 'terreno.pkl'), 'rb')); c = (o + a) / 2; i0, i1, j0, j1 = (int(np.clip(v, 0, N)) for v in ((a[2] - 420 + LADO / 2) / PASSO, (a[2] + 420 + LADO / 2) / PASSO, (a[0] - 420 + LADO / 2) / PASSO, (a[0] + 420 + LADO / 2) / PASSO)); gz, gx = np.mgrid[i0:i1 + 1, j0:j1 + 1]; P = np.stack([gx * PASSO - LADO / 2, T[i0:i1 + 1, j0:j1 + 1], gz * PASSO - LADO / 2], -1).reshape(-1, 3); w = j1 - j0 + 1; k = (np.arange(i1 - i0)[:, None] * w + np.arange(j1 - j0)[None]).ravel(); tr = np.concatenate([np.stack([k, k + w, k + 1], 1), np.stack([k + 1, k + w, k + w + 1], 1)]); L.append((P, None, np.tile(rgb('#8d9a5b'), (len(P), 1)), 0, tr))
        for n, e in E.items():
            p = e['P']; m = np.hypot(*(p - a[[0, 2]]).T) < 420
            if m.sum() > 1 and not e['cidade']:
                q = e['n'] * e['hw']; A, B = p - q, p + q; V = np.concatenate([np.c_[A[:, 0], e['ye'], A[:, 1]], np.c_[B[:, 0], e['yd'], B[:, 1]]]) + [0, .04, 0]; n_ = len(p); k = np.nonzero(m[:-1] & m[1:])[0]; t = np.concatenate([np.stack([k, k + n_, k + 1], 1), np.stack([k + 1, k + n_, k + n_ + 1], 1)]); L.append((V, None, np.tile(rgb('#c9c0a8' if e['tipo'] == 2 else '#6a6a6c'), (len(V), 1)), 0, np.concatenate([t, t[:, [0, 2, 1]]])))
        g_ = np.linspace(-700, 700, 57); zz, xx = np.meshgrid(g_, g_, indexing='ij'); P = np.stack([xx + a[0], xx * 0, zz + a[2]], -1).reshape(-1, 3); k = (np.arange(56)[:, None] * 57 + np.arange(56)[None]).ravel(); L.append((P, None, np.tile(rgb('#3f7f96'), (len(P), 1)), 0, np.concatenate([np.stack([k, k + 57, k + 1], 1), np.stack([k + 1, k + 57, k + 58], 1)])))
    for nome in nomes:
        d = pickle.load(open(os.path.join(TRAB, f'c_{nome}.pkl'), 'rb'))
        for g, m in (('muro', 0), ('vao', 1), ('grade', 2)):
            G = d['G'][g]
            if G['n']:
                L.append((G['pos'], G['uv'], np.asarray(G['cor']) * (med[G['cam']] if m == 0 else 1), m, np.concatenate([i[:, :3] for i in G['idx']])))
    tot = 0
    for P, uv, cor, m, tr in L:
        n = np.cross(P[tr[:, 1]] - P[tr[:, 0]], P[tr[:, 2]] - P[tr[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); luz = .42 + .16 * n[:, 1] + .62 * np.maximum(0, n @ sol); Q = (P - o) @ R.T; raster(Q, uv if uv is not None else np.zeros((len(P), 2)), np.ascontiguousarray(cor, 'f8'), np.full(len(P), m), np.ascontiguousarray(tr, 'i8'), at, img, zb, W, H, f, luz); tot += len(tr)
    Image.fromarray((np.clip(img, 0, 1) ** .95 * 255).astype('u1')).save(saida); return tot


if __name__ == '__main__':
    v = lambda s: [float(x) for x in s.split(',')]; print(foto(sys.argv[1], sys.argv[2].split(','), v(sys.argv[3]), v(sys.argv[4]), ab=float(sys.argv[5]) if len(sys.argv) > 5 else 60), 'triângulos')
