# Luz da ilha: sol com sombra (relevo, casas e árvores), claridade do céu e lampiões da noite. Tudo por marcha de raios sobre mapas de altura, sem placa de vídeo.
from solo import *  # noqa
from malha import *  # noqa

SOL = np.array([-.55, .62, .56]); SOL = SOL / np.linalg.norm(SOL)
F = 8192; TF = LADO / F                      # mapa fino: 0,39 m por ponto
ATLAS = 2048


def amostra(H, n):
    e = (np.arange(n) + .5) * LADO / n / PASSO; I, J = np.meshgrid(e, e, indexing='ij'); return nd.map_coordinates(H.astype('f4'), [I, J], order=1)


@njit(cache=True)
def _solidos(A, C, n, t):
    """Põe as construções no mapa de alturas. C: x z ux uz mw md y_beiral y_cumeeira tipo."""
    for k in range(len(C)):
        x, z, ux, uz, w, d, y0, y1, tp = C[k]; R = math.hypot(w, d) + t; j0, j1, i0, i1 = int((x - R + 1600) / t), int((x + R + 1600) / t) + 1, int((z - R + 1600) / t), int((z + R + 1600) / t) + 1
        for i in range(max(0, i0), min(n, i1)):
            for j in range(max(0, j0), min(n, j1)):
                px, pz = (j + .5) * t - 1600 - x, (i + .5) * t - 1600 - z; a, b = abs(px * ux + pz * uz), abs(-px * uz + pz * ux)
                if tp == 1:
                    if px * px + pz * pz <= w * w:
                        A[i, j] = max(A[i, j], y0)
                elif a <= w and b <= d:
                    A[i, j] = max(A[i, j], y0 + (y1 - y0) * (1 - b / d))


@njit(cache=True)
def _copas(LO, HI, C, n, t):
    for k in range(len(C)):
        x, z, r, y0, y1, cone = C[k]; q = r + t; j0, j1, i0, i1 = int((x - q + 1600) / t), int((x + q + 1600) / t) + 1, int((z - q + 1600) / t), int((z + q + 1600) / t) + 1
        for i in range(max(0, i0), min(n, i1)):
            for j in range(max(0, j0), min(n, j1)):
                px, pz = (j + .5) * t - 1600 - x, (i + .5) * t - 1600 - z; d = math.hypot(px, pz) / r
                if d <= 1:
                    e = math.sqrt(1 - d * d); m = (y0 + y1) / 2; h = (y1 - y0) / 2; hi = m + h * e if cone < .5 else y0 + (y1 - y0) * (1 - d); lo = m - h * e if cone < .5 else y0
                    if hi > HI[i, j]:
                        HI[i, j] = hi
                    LO[i, j] = min(LO[i, j], lo)


@njit(inline='always')
def _le(A, x, z, n, t):
    fx, fz = (x + 1600) / t - .5, (z + 1600) / t - .5; j, i = int(math.floor(fx)), int(math.floor(fz))
    if i < 0 or j < 0 or i >= n - 1 or j >= n - 1:
        return -1e9
    a, b = fx - j, fz - i; return (A[i, j] * (1 - a) + A[i, j + 1] * a) * (1 - b) + (A[i + 1, j] * (1 - a) + A[i + 1, j + 1] * a) * b


@njit(cache=True)
def _sol(A, LO, HI, x, y, z, s, n, t, dist, longe):
    """1 = sol pleno. A sombra amacia com a distância do obstáculo; copas deixam passar um pouco."""
    v = 1.0; d = dist; folha = 1.0; hs = math.hypot(s[0], s[2])
    while d < longe:
        px, py, pz = x + s[0] * d, y + s[1] * d, z + s[2] * d; j, i = int((px + 1600) / t), int((pz + 1600) / t)
        if i < 0 or j < 0 or i >= n or j >= n or py > 320:
            break
        h = _le(A, px, pz, n, t); k = (py - h) / (.011 * d + .10) + .5
        if k < v:
            v = k
            if v <= 0:
                return 0.0
        if HI[i, j] > -1e8 and LO[i, j] < py < HI[i, j]:
            folha *= .72 if d < 40 else .85
            if folha < .16:
                folha = .16
        d += max(t * .8 / hs * .9, d * .018)
    return max(0.0, min(1.0, v)) * folha


@njit(cache=True)
def _ceu(A, HI, x, y, z, nx, ny, nz, n, t, dirs, dists, raio0):
    """Claridade do céu numa superfície: olha o horizonte em 12 direções. Devolve o quanto do céu (ponderado pelo cosseno) está livre."""
    tot = 0.0; peso = 0.0
    for k in range(len(dirs)):
        c, s = dirs[k, 0], dirs[k, 1]; mx = -1e9; mf = -1e9
        for q in range(len(dists)):
            d = dists[q] + raio0; px, pz = x + c * d, z + s * d; h = _le(A, px, pz, n, t); e = (h - y) / d
            if e > mx:
                mx = e
            i, j = int((pz + 1600) / t), int((px + 1600) / t)
            if 0 <= i < n and 0 <= j < n and HI[i, j] > -1e8:
                f = (HI[i, j] - y) / d
                if f > mf:
                    mf = f
        for r in range(4):                                          # quatro faixas de altura no céu
            el = (r + .5) * math.pi / 8; ce, se = math.cos(el), math.sin(el); w = max(0.0, nx * c * ce + ny * se + nz * s * ce) * ce; g = 1.0 + .5 * se; peso += w * g; tg = se / ce
            if tg > mx:
                tot += w * g * (.45 if tg < mf else 1.0)
    return tot / max(peso, 1e-6)


@njit(parallel=True, cache=True)
def terreno_luz(A, LO, HI, H, NX, NY, NZ, m, s, n, t, dirs, dists):
    S = np.zeros((m, m), np.float32); C = np.zeros((m, m), np.float32); p = 3200.0 / m
    for i in prange(m):
        for j in range(m):
            x, z = (j + .5) * p - 1600, (i + .5) * p - 1600; y = H[i, j]
            if y < -1.5:
                S[i, j] = 1; C[i, j] = 1; continue
            nx, ny, nz = NX[i, j], NY[i, j], NZ[i, j]; f = max(0.0, nx * s[0] + ny * s[1] + nz * s[2])
            if f > 0:
                f *= .5 * (_sol(A, LO, HI, x - p / 4, y + .25, z - p / 4, s, n, t, .7, 620.0) + _sol(A, LO, HI, x + p / 4, y + .25, z + p / 4, s, n, t, .9, 620.0))
            S[i, j] = f; C[i, j] = _ceu(A, HI, x, y + .3, z, nx, ny, nz, n, t, dirs, dists, 0.0)
    return S, C


@njit(parallel=True, cache=True)
def cartas_luz(K, off, L, celL, iniL, A, LO, HI, s, n, t, dirs, dists, sai, CH):
    """K: O(3) U(3) V(3) N(3) w h beiral_o beiral_y afasta chao. sai: pontos x 3."""
    for k in prange(len(K)):
        O0, O1, O2, U0, U1, U2, V0, V1, V2, N0, N1, N2 = K[k, :12]; w, h = int(K[k, 12]), int(K[k, 13]); bo, by, af, chao = K[k, 14], K[k, 15], K[k, 16], K[k, 17]; deitada = N1 > .6; hn = math.hypot(N0, N2); fs = max(0.0, N0 * s[0] + N1 * s[1] + N2 * s[2])
        for b in range(h):
            for a in range(w):
                u, v = (a + .0) / max(1, w - 1), (b + .0) / max(1, h - 1); u = min(max(u, .01), .99); v = min(max(v, .01), .99); x, y, z = O0 + U0 * u + V0 * v, O1 + U1 * u + V1 * v, O2 + U2 * u + V2 * v; q = off[k] + b * w + a; nx, ny, nz = N0, N1, N2
                if chao > 0:                                        # calçamento: segue a altura do chão da cidade
                    y = _le(CH, x, z, n, t); gx, gz = _le(CH, x + 2, z, n, t) - _le(CH, x - 2, z, n, t), _le(CH, x, z + 2, n, t) - _le(CH, x, z - 2, n, t); il = 1 / math.sqrt(gx * gx / 16 + gz * gz / 16 + 1); nx, ny, nz = -gx / 4 * il, il, -gz / 4 * il; fs = max(0.0, nx * s[0] + ny * s[1] + nz * s[2])
                px, py, pz = x + nx * af, y + ny * af + .06, z + nz * af; f = fs
                if chao == 0 and ny < .5:                           # pé da parede: mede um pouco acima do chão, senão o próprio chão tapa o sol
                    py = max(py, _le(CH, px, pz, n, t) + .22)
                if f > 0:
                    f *= _sol(A, LO, HI, px, py, pz, s, n, t, .25, 420.0)
                    if bo > 0 and hn > .5:                           # sombra do beiral da própria casa
                        fr = (N0 * s[0] + N2 * s[2]); y_som = by - bo * s[1] / max(fr, .05); f *= min(1.0, max(0.0, (y_som - y) / .16 + .5))
                c = _ceu(A, HI, px, py, pz, nx, ny, nz, n, t, dirs, dists, 0.0)
                if ny < .7:                                         # paredes recebem o claro refletido do chão
                    c = c * .62 + .24 + .14 * c * min(1.0, max(0.0, 1 - (y - O1) / 9))
                # lampiões
                lp = 0.0; ci, cj = int((z + 1600) / 32), int((x + 1600) / 32)
                for ii in range(max(0, ci - 1), min(100, ci + 2)):
                    for jj in range(max(0, cj - 1), min(100, cj + 2)):
                        g = ii * 100 + jj
                        for r in range(iniL[g], iniL[g + 1]):
                            l = celL[r]; dx, dy, dz = L[l, 0] - px, L[l, 1] - py, L[l, 2] - pz; d2 = dx * dx + dy * dy + dz * dz
                            if d2 > 900:
                                continue
                            d = math.sqrt(d2); cs = (dx * nx + dy * ny + dz * nz) / d
                            if cs <= 0:
                                continue
                            vis = 1.0; passos = int(d / .9)
                            for e in range(1, passos):
                                tt = e / passos
                                if tt < .92 and _le(A, px + dx * tt, pz + dz * tt, n, t) > py + dy * tt + .05:
                                    vis = 0.0; break
                            lp += vis * L[l, 3] * cs * 17.0 / (d2 + 6.0) * max(0.0, 1 - d2 / 900)
                sai[q, 0] = f; sai[q, 1] = c; sai[q, 2] = lp
    return sai


@njit(parallel=True, cache=True)
def chao_lamp(H, m, L, celL, iniL, A, n, t):
    R = np.zeros((m, m), np.float32); p = 3200.0 / m
    for i in prange(m):
        for j in range(m):
            x, z = (j + .5) * p - 1600, (i + .5) * p - 1600; ci, cj = int((z + 1600) / 32), int((x + 1600) / 32); y = H[i, j] + .1; lp = 0.0
            for ii in range(max(0, ci - 1), min(100, ci + 2)):
                for jj in range(max(0, cj - 1), min(100, cj + 2)):
                    g = ii * 100 + jj
                    for r in range(iniL[g], iniL[g + 1]):
                        l = celL[r]; dx, dy, dz = L[l, 0] - x, L[l, 1] - y, L[l, 2] - z; d2 = dx * dx + dy * dy + dz * dz
                        if d2 < 900 and dy > 0:
                            d = math.sqrt(d2); vis = 1.0; ps = int(d / 1.2)
                            for e in range(1, ps):
                                if e / ps < .9 and _le(A, x + dx * e / ps, z + dz * e / ps, n, t) > y + dy * e / ps:
                                    vis = 0.0; break
                            lp += vis * L[l, 3] * dy / d * 17.0 / (d2 + 6) * max(0.0, 1 - d2 / 900)
            R[i, j] = lp
    return R


def prateleiras(W, tam):
    """Arruma retângulos em prateleiras. tam: lista de (w, h). Devolve x, y e a altura usada."""
    o = sorted(range(len(tam)), key=lambda i: (-tam[i][1], -tam[i][0])); x = y = alt = 0; sai = [None] * len(tam)
    for i in o:
        w, h = tam[i]
        if x + w > W:
            x = 0; y += alt; alt = 0
        if alt == 0:
            alt = h
        sai[i] = (x, y); x += w
    return sai, y + alt


if __name__ == '__main__':
    import time
    t0 = time.time(); tic = lambda s: print(f'{s:26s} {time.time() - t0:5.1f} s', flush=True)
    H, E, info = pickle.load(open(os.path.join(TRAB, 'terreno.pkl'), 'rb')); so = pickle.load(open(os.path.join(TRAB, 'solo.pkl'), 'rb')); H = so['H']; C = {}
    for f in sorted(glob.glob(os.path.join(TRAB, 'c_*.pkl'))):
        d = pickle.load(open(f, 'rb')); C[d['nome']] = d
    HF = amostra(H, F); TG = amostra(so['T'], F); tic('leu')
    A = HF.copy(); ids = {}; LO, HI = np.full((F, F), 1e9, 'f4'), np.full((F, F), -1e9, 'f4')
    # nas cidades o chão é o calçamento
    for c in C.values():
        if c['rua'] is not None:
            m = mascara([c['rua'], c['pav']] + list(c['pracas']), F); A = np.where(m, TG + .06, A)
    CH = A.copy(); q = [(s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], 0) if s[0] == 'caixa' else (s[1], s[2], 1, 0, s[3], s[3], s[4], s[4], 1) for c in C.values() for s in c['solidos']]; _solidos(A, np.array(q, 'f8'), F, TF)
    y = lambda x, z: float(le(H, x, z)); _solidos(A, np.array([(x, z, 1, 0, t * .72, t * .72, y(x, z) + t * .8, y(x, z) + t * .8, 1) for x, z, t, _ in so['rochas']], 'f8'), F, TF)      # pedras soltas também fazem sombra
    cp = [tuple(map(float, k)) for c in C.values() for k in c['copas']]; cp = [(x, z, r, a, b, 0.) for x, z, r, a, b, _ in cp]
    for t, x, z, s, _ in so['plantas']:
        y = float(le(H, x, z)); b = {'cipreste': .06, 'pinheiro': .62, 'oliveira': .30, 'carvalho': .24, 'choupo': .12, 'palmeira': .72, 'arbusto': 0}[t]; cp.append((x, z, RAIO[t] * s * .92, y + ALTURA[t] * s * b, y + ALTURA[t] * s, 1. if t == 'cipreste' else 0.))
    _copas(LO, HI, np.array(cp), F, TF); tic('mapas'); dirs = np.array([(math.cos(a), math.sin(a)) for a in np.arange(12) * math.pi / 6 + .13]); lon = np.array([1.5, 3.2, 6, 11, 20, 36, 64, 115, 210]); per = np.array([.7, 1.5, 2.6, 4.2, 6.6, 10, 15, 24, 40, 80])
    luz = np.array([l for c in C.values() for l in c['luzes']], 'f8'); cel = (np.floor((luz[:, 2] + 1600) / 32) * 100 + np.floor((luz[:, 0] + 1600) / 32)).astype(int); o = np.argsort(cel); ini = np.searchsorted(cel[o], np.arange(10001)); print('lampiões', len(luz))
    # terreno
    M = 2048; HM = amostra(H, M); gz, gx = np.gradient(nd.gaussian_filter(H, .6), PASSO); GX, GZ = amostra(gx, M), amostra(gz, M); il = 1 / np.sqrt(GX ** 2 + GZ ** 2 + 1); S, Cc = terreno_luz(A, LO, HI, HM, -GX * il, il, -GZ * il, M, SOL, F, TF, dirs, lon); tic('terreno'); R = chao_lamp(HM, M, luz, o, ini, A, F, TF); tic('lampiões no chão')
    # cartas
    todas = [(n, i, c) for n in C for i, c in enumerate(C[n]['cartas'])]; K = np.zeros((len(todas), 18))
    for k, (n, i, c) in enumerate(todas):
        ch = n != 'campo' and i == 0; K[k] = [*c.O, *c.U, *c.V, *c.N, c.w, c.h, *(c.beiral if isinstance(c.beiral, tuple) else (0, 0)), .12 if ch else .56, 1 if ch else 0]
    tam = (K[:, 12] * K[:, 13]).astype(int); off = np.concatenate([[0], np.cumsum(tam)]); sai = np.zeros((off[-1], 3), 'f4'); cartas_luz(K, off, luz, o, ini, A, LO, HI, SOL, F, TF, dirs, per, sai, CH); tic(f'cartas ({off[-1]} pontos)')
    # dois atlas: calçamento e paredes. Cada carta ganha 1 ponto de borda repetida
    cod = lambda v: np.clip(np.sqrt(np.clip(v, 0, 1)) * 255 + .5, 0, 255).astype('u1'); grupos = dict(chao=[k for k, (n, i, c) in enumerate(todas) if K[k, 17] > 0], parede=[k for k, (n, i, c) in enumerate(todas) if K[k, 17] == 0]); meta = {}
    for g, ks in grupos.items():
        W = 2048; pos, alt = prateleiras(W, [(int(K[k, 12]) + 2, int(K[k, 13]) + 2) for k in ks]); alt = int(math.ceil(alt / 64) * 64); at = np.zeros((alt, W, 3), 'u1')
        for k, (x, y) in zip(ks, pos):
            w, h = int(K[k, 12]), int(K[k, 13]); v = sai[off[k]:off[k + 1]].reshape(h, w, 3).copy(); v[..., 2] *= .55; b = np.pad(cod(v), ((1, 1), (1, 1), (0, 0)), 'edge'); at[y:y + h + 2, x:x + w + 2] = b; n, i, c = todas[k]; c.x, c.y = x + 1, y + 1
        Image.fromarray(at).save(os.path.join(TRAB, f'luz_{g}.png')); meta[g] = (W, alt); print(g, W, alt, len(ks))
    pickle.dump(dict(xy={n: [(c.x, c.y, c.w, c.h) for c in C[n]['cartas']] for n in C}, meta=meta), open(os.path.join(TRAB, 'luz.pkl'), 'wb')); Image.fromarray(np.stack([cod(S), cod(Cc), cod(R * .55)], -1)).save(os.path.join(TRAB, 'luz_terra.png')); tic('pronto')
