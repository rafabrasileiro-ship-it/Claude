# Acabamento do chão: rebaixa o terreno sob as calçadas, faz o cais e a praia, divide o campo em lavouras, planta as árvores e pinta a ilha vista de cima.
from base import *  # noqa
from scipy import ndimage as nd
from PIL import Image, ImageDraw
import pickle, glob
import relevo

G = 2048; TX = LADO / G
TIPOS = ['cipreste', 'pinheiro', 'oliveira', 'carvalho', 'choupo', 'palmeira', 'arbusto']
RAIO = dict(cipreste=1.25, pinheiro=4.6, oliveira=2.3, carvalho=4.2, choupo=1.9, palmeira=2.0, arbusto=1.2)      # copa
ALTURA = dict(cipreste=11.5, pinheiro=11.0, oliveira=4.4, carvalho=8.6, choupo=14.0, palmeira=8.5, arbusto=1.7)
TRIGO, FENO, ARADO, VINHA, OLIVAL, GIRASSOL, VERDE, PASTO, BOSQUE, PINHAL, MACCHIA, ROCHA = range(12)


def cor(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], 'f4')


def px(P, n=G):
    return [tuple((np.asarray(p) + LADO / 2) * n / LADO) for p in P]


def mascara(pols, n=G):
    """Rasteriza polígonos do shapely."""
    im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    for p in pols:
        for g in getattr(p, 'geoms', [p]):
            if g.geom_type == 'Polygon' and not g.is_empty:
                d.polygon(px(g.exterior.coords, n), fill=255)
                for i in g.interiors:
                    d.polygon(px(i.coords, n), fill=0)
    return np.asarray(im) > 0


@njit(parallel=True, cache=True)
def lavouras(X, Z, wx, wz, S, passo, n):
    """Divisão tipo Voronoi com distância "quadrada" girada em cada semente: dá campos meio retangulares."""
    I = np.empty(X.shape, np.int32); B = np.empty(X.shape, np.float32)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            x, z = X[i, j] + wx[i, j], Z[i, j] + wz[i, j]; a, b = int((x + 1600) / passo), int((z + 1600) / passo); d1 = d2 = 1e9; k1 = -1
            for q in range(max(0, b - 2), min(n, b + 3)):
                for p in range(max(0, a - 2), min(n, a + 3)):
                    k = q * n + p; dx, dz = x - S[k, 0], z - S[k, 1]; u, v = abs(dx * S[k, 2] + dz * S[k, 3]) / S[k, 4], abs(-dx * S[k, 3] + dz * S[k, 2]) / S[k, 5]; d = max(u, v) + .25 * min(u, v)
                    if d < d1:
                        d2 = d1; d1 = d; k1 = k
                    elif d < d2:
                        d2 = d
            I[i, j] = k1; B[i, j] = d2 - d1
    return I, B


def distancia(pols, area, X, Z, dens=.5, folga=40):
    """Distância com sinal (dentro = positiva) até os polígonos, calculada só em volta deles."""
    x0, z0, x1, z1 = area[0] - folga, area[1] - folga, area[2] + folga, area[3] + folga; w, h = int((x1 - x0) / dens), int((z1 - z0) / dens); im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im); f = lambda c: [((x - x0) / dens, (z - z0) / dens) for x, z in c]
    for p in pols:
        for g in getattr(p, 'geoms', [p]):
            if g.geom_type == 'Polygon' and not g.is_empty:
                d.polygon(f(g.exterior.coords), fill=255)
                for i in g.interiors:
                    d.polygon(f(i.coords), fill=0)
    m = np.asarray(im) > 0; q = (nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)) * dens; return nd.map_coordinates(q, [(Z - z0) / dens - .5, (X - x0) / dens - .5], order=1, mode='nearest')


def acerta(H, E, info, C):
    """Terreno final. Embaixo de rua, calçada e praça ele desce, porque ali quem aparece é o calçamento."""
    X, Z = info['X'], info['Z']; T = info['TG'].copy(); H = H.copy()
    for nome, c in C.items():
        if c['rua'] is None:
            continue
        a = c['area']; j0, j1, i0, i1 = (int(np.clip(round((v + LADO / 2) / PASSO), 0, N)) for v in (a[0] - 25, a[2] + 25, a[1] - 25, a[3] + 25)); q = (slice(i0, i1 + 1), slice(j0, j1 + 1)); x, z = X[q], Z[q]; D = distancia([c['rua'], c['pav']] + list(c['pracas']), a, x, z); H[q] = np.where(D > -.4, np.minimum(H[q], T[q] - .16 - .5 * suave(-.4, 3.5, D)), H[q])
        if nome == 'portino':                                       # cais: a água chega reta no muro
            B = c['cais']; D = distancia(c['pracas'][:1], a, x, z); h = H[q]; db, tb = perto_da_linha(x, z, B); L = len(B) - 1; k = np.clip(tb.astype(int), 0, L - 1); o = B[k]; t = B[k + 1] - o; lado = t[..., 0] * (z - o[..., 1]) - t[..., 1] * (x - o[..., 0]); s = np.sign(np.median(lado[np.hypot(x + 960, z - 440) < 25])); ponta = (tb <= .01) | (tb >= L - .01); fora = ~ponta & (lado * s > 0) & (db < 60)
            h = np.where(fora, np.minimum(h, -2.6 - .05 * db), h); h = np.where((D > 0) & (db < 3.4), np.minimum(h, -2.2), h); H[q] = np.where(ponta & (db < 14) & (D < 0) & (h > 0), np.minimum(h, .4 + .22 * db), h)
    # praia de Conca: degrau abaixo do calçadão, com duas rampas para descer de carro
    from cidades import RAMPAS
    e = E['conca_orla']; P = e['P']; sg = np.sign(e['n'][:, 1]); W = P + e['n'] * sg[:, None] * (e['hw'] + 5.2); W = W[np.argsort(W[:, 0])]; zb = np.interp(X, W[:, 0], W[:, 1]); den = (X > W[0, 0] - 8) & (X < W[-1, 0] + 8); g = Z - zb; praia = np.minimum(H, np.maximum(.35 + .052 * np.maximum(info['d'], 0), -1 + .05 * info['d'])); yb = le_varios(T, np.stack([X.ravel(), zb.ravel()], 1)).reshape(X.shape); alvo = np.minimum(praia, np.where(info['d'] > 0, np.maximum(yb - 2.1 - .03 * g, .3), praia)); H = np.where(den & (g > -.9) & (g < 120) & (info['d'] > -30), np.where(g < 90, alvo, H), H)
    for xr in RAMPAS:
        q = suave(6.4, 4.4, np.abs(X - xr)); r = np.clip((g + 1.5) / 24, 0, 1); y = (yb + .02) * (1 - r) + alvo * r; H = np.where((g > -3) & (g < 26) & (q > 0), H * (1 - q) + y * q, H)
    return H, T


def desdobra(H, teto=5.0):
    """Coordenada da foto do chão sem esticar nos barrancos: para cada ponto, quanto ela se afasta de (x, z).
    Quer que a foto acompanhe a superfície inclinada; a solução de menor erro sai de uma equação de Poisson, resolvida com cosseno."""
    from scipy.fft import dctn, idctn
    n, m = H.shape; hx, hz = np.diff(H, axis=1) / PASSO, np.diff(H, axis=0) / PASSO; gz, gx = np.gradient(H, PASSO); meio = lambda a, e: (np.take(a, range(1, a.shape[e]), e) + np.take(a, range(a.shape[e] - 1), e)) / 2

    def alvo(a, b):
        s = np.hypot(a, b); k = np.minimum(1, teto / np.maximum(s, 1e-9)); a, b, s = a * k, b * k, s * k; c = np.where(s > 1e-4, (np.sqrt(1 + s * s) - 1) / np.maximum(s * s, 1e-9), .5); return c * a * a, c * a * b, c * b * b
    (uu, uv, _), (_, vu, vv) = alvo(hx, meio(gz, 1)), alvo(meio(gx, 0), hz); l = (2 - 2 * np.cos(np.pi * np.arange(n) / n))[:, None] + (2 - 2 * np.cos(np.pi * np.arange(m) / m))[None]; l[0, 0] = 1

    def resolve(ax, az):
        d = np.zeros((n, m)); d[:, :-1] -= ax; d[:, 1:] += ax; d[:-1] -= az; d[1:] += az; q = dctn(d * PASSO, type=2, norm='ortho') / l; q[0, 0] = 0; return idctn(q, type=2, norm='ortho')
    return resolve(uu, vu), resolve(uv, vv)


def planta(H, E, info, C, r):
    """Devolve as máscaras das lavouras e a lista de plantas."""
    X, Z = np.meshgrid((np.arange(G) + .5) * TX - LADO / 2, (np.arange(G) + .5) * TX - LADO / 2); A = lambda a: nd.map_coordinates(np.asarray(a, 'f4'), [(Z + 1600) / PASSO, (X + 1600) / PASSO], order=1); h = A(H); hs = nd.gaussian_filter(H, 4); gz, gx = np.gradient(hs, PASSO); inc = A(np.hypot(gx, gz)); gz1, gx1 = np.gradient(nd.gaussian_filter(H, 1.0), PASSO); inc1 = A(np.hypot(gx1, gz1)); d = A(info['d']); dr = A(info['dr']) - A(info['larg']); serra = A(info['serra']); cava = np.hypot(X - 905, Z + 205)
    est = Image.new('L', (4096, 4096), 0); dw = ImageDraw.Draw(est)
    import shapely
    from cidades import faixa
    pol = {n: faixa(e['P'], e['hw'], e['fecha']) for n, e in E.items()}; de = nd.distance_transform_edt(~mascara(pol.values())).astype('f4') * TX - TX / 2; urb = [p for c in C.values() for p, _ in c['casas']] + [c['pav'] for c in C.values() if c['pav'] is not None] + [p for c in C.values() for p in c['pracas']] + [p for c in C.values() for p in c['reserva'] if p.geom_type == 'Polygon' and p.area < 4000]; du = nd.distance_transform_edt(~mascara(urb)).astype('f4') * TX - TX / 2; vila = np.zeros_like(X, bool)
    for nome, c in C.items():
        if c['area'] and nome != 'campo':
            cx = [p.centroid.coords[0] for p, _ in c['casas']]; q = shapely.MultiPoint(cx).convex_hull.buffer(12); vila |= mascara([q])
    # sementes das lavouras
    passo = 104.0; n = int(LADO / passo) + 1; S = np.zeros((n * n, 6)); gx4, gz4 = A(nd.gaussian_filter(gx, 6)), A(nd.gaussian_filter(gz, 6)); tipo = np.zeros(n * n, int); ang = np.zeros(n * n)
    for q in range(n):
        for p in range(n):
            k = q * n + p; x, z = (p + r.uniform(.12, .88)) * passo - 1600, (q + r.uniform(.12, .88)) * passo - 1600; j, i = int(np.clip((x + 1600) / TX, 0, G - 1)), int(np.clip((z + 1600) / TX, 0, G - 1)); a = math.atan2(gx4[i, j], -gz4[i, j]) + r.uniform(-.15, .15); S[k] = [x, z, math.cos(a), math.sin(a), r.uniform(.85, 1.35), r.uniform(.8, 1.1)]; ang[k] = a; s, hh = inc[i, j], h[i, j]; u = r.rand()
            if serra[i, j] > .5 or hh > 165:
                tipo[k] = MACCHIA if u < .55 else BOSQUE
            elif s > .30:
                tipo[k] = BOSQUE if u < .5 else MACCHIA if u < .8 else PASTO
            elif d[i, j] < 130 and d[i, j] > 0:
                tipo[k] = PINHAL if u < .42 else PASTO if u < .62 else OLIVAL if u < .82 else MACCHIA
            elif s > .14:
                tipo[k] = r.choice([VINHA, OLIVAL, PASTO, BOSQUE, FENO, TRIGO], p=[.26, .24, .16, .16, .1, .08])
            else:
                tipo[k] = r.choice([TRIGO, FENO, ARADO, VINHA, OLIVAL, GIRASSOL, VERDE, PASTO, BOSQUE], p=[.20, .13, .13, .17, .09, .09, .08, .07, .04])
    w1, _, _ = perlin(X / 55, Z / 55, 5); w2, _, _ = perlin(X / 55, Z / 55, 6); I, B = lavouras(X, Z, w1 * 5, w2 * 5, S, passo, n); U = tipo[I]; borda = B * 50
    U = np.where((inc > .42) & (U < 8), MACCHIA, U); U = np.where((serra > .62) & (inc > .5), ROCHA, U); U = np.where((dr < 12) & (dr > 0) & (d > 0), PASTO, U); perto_casa = vila | (du < 7); U = np.where(perto_casa, PASTO, U); U = np.where(cava < 74, ROCHA, U)
    livre = (de > 2.3) & (du > 2.2) & (d > 9) & (dr > 1.5) & (cava > 66); praia = (h < 3.4) & (d < 75); plantas = []
    for c in C.values():
        for t, x, z, s in c['plantas']:
            plantas.append((t, x, z, s, r.uniform(0, 6.28)))
    ocup = np.zeros((800, 800), bool); cel = lambda x, z: (int((z + 1600) / 4), int((x + 1600) / 4))
    for p in plantas:
        ocup[cel(p[1], p[2])] = True

    def poe(t, x, z, s, folga=1, forca=False, vale=None):
        if not (-1590 < x < 1590 and -1590 < z < 1590):
            return False
        i, j = int((z + 1600) / TX), int((x + 1600) / TX)
        if not livre[i, j] or (de[i, j] < RAIO[t] * s * (.8 if t not in ('pinheiro', 'carvalho') else .55) + 1.0) or (du[i, j] < RAIO[t] * s * .8 + .8) or praia[i, j] and not forca:
            return False
        if vale is not None and U[i, j] != vale:
            return False
        a, b = cel(x, z)
        if folga and ocup[max(0, a - folga):a + folga + 1, max(0, b - folga):b + folga + 1].any():
            return False
        ocup[a, b] = True; plantas.append((t, x, z, s, r.uniform(0, 6.28))); return True
    # ciprestes ao longo das estradas, a cara da Toscana
    for n_, trechos, passo_ in (('via_vecchia', [(6, 60, 1), (6, 60, -1), (110, 170, 1), (205, 262, 1), (205, 262, -1)], 9), ('strada_bianca', [(6, 110, 1), (6, 110, -1)], 8.5), ('via_colli', [(5, 96, 1), (5, 96, -1), (150, 235, 1)], 9), ('via_mare', [(40, 95, -1)], 9), ('via_campi', [(4, 62, 1), (4, 62, -1)], 9.5), ('via_pace', [(20, 90, 1)], 10), ('via_cava', [(10, 60, 1)], 9.5)):
        e = E[n_]
        for a, b, s in trechos:
            q = reamostra(e['P'][a:min(b, len(e['P']))] + e['n'][a:min(b, len(e['P']))] * s * (e['hw'] + 3.0), passo_)
            for p in q:
                poe('cipreste', p[0], p[1], r.uniform(.8, 1.12), 0)
    for n_, trechos in (('litoranea_oeste', [(4, 80, 1), (4, 80, -1), (150, 300, 1)]), ('litoranea_leste', [(4, 130, 1), (60, 200, -1), (280, 360, 1)]), ('litoranea_nord', [(700, 820, 1), (930, 1060, -1)]), ('via_porto', [(6, 60, -1)])):
        e = E[n_]
        for a, b, s in trechos:
            q = reamostra(e['P'][a:b] + e['n'][a:b] * s * (e['hw'] + 4.0), 17)
            for p in q:
                if r.rand() < .8:
                    poe('pinheiro', p[0] + r.uniform(-1, 1), p[1] + r.uniform(-1, 1), r.uniform(.75, 1.15), 1)
    # rio: choupos e arbustos
    rio = reamostra(info['rio'], 7.0)
    for s in (-1, 1):
        t = np.gradient(rio, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); nn = np.stack([-t[:, 1], t[:, 0]], 1) * s
        for p, q in zip(rio, nn):
            i, j = int((p[1] + 1600) / TX), int((p[0] + 1600) / TX); la = 5 + 3 * r.rand()
            if 0 <= i < G and 0 <= j < G:
                w = p + q * (la + 4.5); poe('choupo' if r.rand() < .55 else 'arbusto', w[0], w[1], r.uniform(.75, 1.1), 0)
    # lavouras com fileiras
    fila, soltos = {VINHA: [], GIRASSOL: []}, []; feitas = dict.fromkeys((VINHA, OLIVAL, GIRASSOL, FENO, TRIGO), 0)
    for k in range(n * n):
        t = tipo[k]; x, z, c, s = S[k, :4]; vis = lambda a, b: (a, b)
        if t not in feitas or not (-1500 < x < 1500 and -1500 < z < 1500):
            continue
        dentro = lambda p, m=2.0: (lambda i, j: 0 <= i < G and 0 <= j < G and I[i, j] == k and U[i, j] == t and borda[i, j] > m and livre[i, j] and de[i, j] > 4.5 and du[i, j] > 5 and not praia[i, j])(int((p[1] + 1600) / TX), int((p[0] + 1600) / TX))
        if t == OLIVAL:
            for a in np.arange(-100, 100, 9.6):
                for b in np.arange(-100, 100, 9.6):
                    p = (x + a * c - b * s + r.uniform(-.7, .7), z + a * s + b * c + r.uniform(-.7, .7))
                    if dentro(p, 3) and r.rand() < .93:
                        poe('oliveira', p[0], p[1], r.uniform(.8, 1.15), 0)
        elif t in fila:
            L, W = (6.0, 3.6) if t == VINHA else (5.0, 2.6)
            for b in np.arange(-100, 100, W):
                for a in np.arange(-100, 100, L):
                    p = (x + a * c - b * s, z + a * s + b * c); q = (p[0] - c * L / 2, p[1] - s * L / 2); w = (p[0] + c * L / 2, p[1] + s * L / 2)
                    if dentro(p) and dentro(q, 1.5) and dentro(w, 1.5):
                        lado = [(p[0] - s * v, p[1] + c * v) for v in (-1.6, 1.6)]; hp, hq, hw, h0, h1 = le_varios(H, np.array([p, q, w, *lado]))
                        if max(abs(hp - hq), abs(hp - hw)) / (L / 2) < .46 and max(abs(hp - h0), abs(hp - h1)) / 1.6 < .5:      # nada de videira em barranco
                            fila[t].append((p[0], p[1], ang[k]))
        else:
            for q in range(r.randint(5, 13)):
                p = (x + r.uniform(-55, 55), z + r.uniform(-55, 55))
                if dentro(p, 6) and de[int((p[1] + 1600) / TX), int((p[0] + 1600) / TX)] > 7:
                    soltos.append(('feno', p[0], p[1], r.uniform(0, 3.14)))
    for t, L in ((VINHA, 6.0), (GIRASSOL, 5.0)):                     # fileira de verdade: pé sozinho no barranco sai
        for _ in range(2):
            pos = np.array([f[:2] for f in fila[t]]); v = np.array([(math.cos(f[2]) * L, math.sin(f[2]) * L) for f in fila[t]]); from scipy.spatial import cKDTree; k = cKDTree(pos); a, b = k.query(pos + v)[0] < .8, k.query(pos - v)[0] < .8; fila[t] = [f for f, x, y in zip(fila[t], a, b) if x or y]
            pos = np.array([f[:2] for f in fila[t]]); v = np.array([(math.cos(f[2]) * L, math.sin(f[2]) * L) for f in fila[t]]); k = cKDTree(pos); n_ = sum((k.query(pos + v * q)[0] < .8).astype(int) for q in (-2, -1, 1, 2)); fila[t] = [f for f, x in zip(fila[t], n_) if x >= 2]
    # bosques, pinhais, arbustos e árvores soltas: grade com sorteio
    dens, _, _ = perlin(X / 70, Z / 70, 31); dens2, _, _ = perlin(X / 23, Z / 23, 32)
    for passo_, regra in ((8.6, 'mata'), (15.5, 'solta')):
        for z in np.arange(-1590, 1590, passo_):
            for x in np.arange(-1590, 1590, passo_):
                X_, Z_ = x + r.uniform(0, passo_), z + r.uniform(0, passo_); i, j = min(G - 1, int((Z_ + 1600) / TX)), min(G - 1, int((X_ + 1600) / TX))
                if d[i, j] < 9 or h[i, j] < 2:
                    continue
                t, u, s = U[i, j], r.rand(), inc1[i, j]
                if s > 1.05:
                    continue
                if regra == 'mata':
                    if t == BOSQUE and u < .62 + .5 * dens[i, j]:
                        poe('carvalho' if h[i, j] < 170 and r.rand() < .88 else 'cipreste' if r.rand() < .5 else 'pinheiro', X_, Z_, r.uniform(.7, 1.15), 1)
                    elif t == PINHAL and u < .40 + .45 * dens[i, j]:
                        poe('pinheiro' if r.rand() < .8 else 'arbusto', X_, Z_, r.uniform(.75, 1.2), 2 if r.rand() < .7 else 1)
                    elif t == MACCHIA and u < .17 + .4 * dens2[i, j] - .1 * serra[i, j]:
                        poe('arbusto' if r.rand() < .72 else 'carvalho', X_, Z_, r.uniform(.6, 1.2) if h[i, j] < 180 else r.uniform(.5, .8), 1)
                elif borda[i, j] < 2.2 and t < 8 and not perto_casa[i, j] and u < .55:
                    q = r.rand(); poe('arbusto' if q < .5 else 'carvalho' if q < .85 else 'cipreste', X_, Z_, r.uniform(.6, 1.05), 1)
                elif t == PASTO and u < (.10 if not perto_casa[i, j] else .16):
                    q = r.rand(); poe('carvalho' if q < .4 else 'cipreste' if q < .65 else 'oliveira' if q < .85 else 'pinheiro', X_, Z_, r.uniform(.65, 1.05), 1)
                elif t in (TRIGO, FENO, VERDE) and u < .006:
                    poe('carvalho', X_, Z_, r.uniform(.9, 1.25), 2)
    # pedras soltas na serra, na pedreira e nas pontas do mar
    rochas = []
    for k in range(5200):
        x, z = r.uniform(-1500, 1500, 2); i, j = int((z + 1600) / TX), int((x + 1600) / TX)
        if d[i, j] < 3 or de[i, j] < 3 or du[i, j] < 5 or cava[i, j] < 60:
            continue
        if (serra[i, j] > .45 and r.rand() < .5 and inc1[i, j] < 1.3) or (d[i, j] < 26 and h[i, j] > .8 and inc1[i, j] > .25 and r.rand() < .55) or (U[i, j] == MACCHIA and r.rand() < .12):
            rochas.append((x, z, r.uniform(.5, 2.0) * (1 + (r.rand() < .12)), r.uniform(0, 6.28)))
    return dict(X=X, Z=Z, h=h, inc=inc, inc1=inc1, d=d, dr=dr, serra=serra, de=de, du=du, U=U, I=I, borda=borda, perto_casa=perto_casa, cava=cava, praia=praia, ang=ang), plantas, fila, soltos, rochas


def pinta(m, E, info, C, plantas, fila):
    """Cor do chão vista de cima (sRGB) e mistura das texturas de perto: R capim, G terra, B rocha, resto areia."""
    X, Z = m['X'], m['Z']; U, I = m['U'], m['I']; n1 = fbm(X, Z, 130, 41, 4, .55)[..., None]; n2 = fbm(X, Z, 22, 43, 4, .6)[..., None]; n3 = fbm(X, Z, 6, 45, 2, .6)[..., None]; r = np.random.RandomState(3); tab = np.zeros((12, 3), 'f4'); alt = np.zeros((12, 3), 'f4')
    for k, (a, b) in {TRIGO: ('#d2b56c', '#bfa05a'), FENO: ('#b8ae68', '#9fa05a'), ARADO: ('#a27c58', '#8a6848'), VINHA: ('#a58f60', '#8f8b50'), OLIVAL: ('#b0a36b', '#98965a'), GIRASSOL: ('#8f8a3c', '#7a8038'), VERDE: ('#8b9a52', '#7b8b48'), PASTO: ('#a09f58', '#8a9050'), BOSQUE: ('#70763f', '#5f6a38'), PINHAL: ('#8b8450', '#7a7a44'), MACCHIA: ('#8a8752', '#747a48'), ROCHA: ('#a09a8c', '#8b8577')}.items():
        tab[k], alt[k] = cor(a), cor(b)
    v = r.uniform(-1, 1, I.max() + 2)[I][..., None]; t = np.clip(.5 + .9 * n1 + .5 * n2, 0, 1); C_ = tab[U] * (1 - t) + alt[U] * t; C_ = C_ * (1 + .05 * v) * (1 + .10 * n2 + .07 * n3)
    # faixas do arado e do trator, que acompanham a lavoura
    a = m['ang'][I]; s = (-X * np.sin(a) + Z * np.cos(a)); f = np.where(np.isin(U, (TRIGO, FENO, ARADO, VERDE)), np.sin(s * 2 * math.pi / 12.5) * .035 + np.sin(s * 2 * math.pi / 5.2) * .025, 0)[..., None]; C_ = C_ * (1 + f)
    b = np.clip(1 - m['borda'] / 2.4, 0, 1)[..., None] * (U < 8)[..., None] * (~m['perto_casa'])[..., None]; C_ = C_ * (1 - .55 * b) + cor('#6f7a3e') * .55 * b
    roc = np.clip((m['inc1'] - .62 + .25 * n2[..., 0]) / .28, 0, 1)[..., None]; roc = np.maximum(roc, (U == ROCHA)[..., None] * .9); cr = (cor('#a89f8c') * (1 - np.clip(.5 + n2, 0, 1)) + cor('#857d6e') * np.clip(.5 + n2, 0, 1)) * (1 + .12 * n3); C_ = C_ * (1 - roc) + cr * roc; neve = np.clip((m['h'] - 225) / 60 + n2[..., 0] * .6, 0, 1)[..., None] * .55; C_ = C_ * (1 - neve) + cor('#c9c4b8') * neve
    cv = np.clip((70 - m['cava'] + 6 * n2[..., 0]) / 12, 0, 1)[..., None]; C_ = C_ * (1 - cv) + (cor('#e9e4da') * (1 + .10 * n2 + .08 * n3)) * cv
    # praia e fundo do mar
    ar = np.clip((3.6 - m['h'] + .8 * n2[..., 0]) / .9, 0, 1) * np.clip((78 - m['d']) / 10, 0, 1) * np.clip((.42 - m['inc1']) / .12, 0, 1); ar = np.maximum(ar, (m['d'] < 0) | (m['h'] < .15))[..., None]; areia = cor('#dfcba0') * (1 + .05 * n2 + .05 * n3); molhada = np.clip(1 - np.abs(m['h'] - .1) / .6, 0, 1)[..., None]; areia = areia * (1 - .28 * molhada); C_ = C_ * (1 - ar) + areia * ar
    ri = np.clip((3.0 - m['dr']) / 3, 0, 1)[..., None] * (m['d'] > 10)[..., None]; C_ = C_ * (1 - ri) + cor('#8d8468') * (1 + .15 * n3) * ri
    # vila: terra batida entre as casas; beira de estrada poeirenta; caminhos
    vz = np.clip((9 - m['du']) / 9 + n2[..., 0] * .8, 0, 1)[..., None] * (m['h'] > 1.5)[..., None]; C_ = C_ * (1 - .62 * vz) + cor('#b3a27a') * (1 + .12 * n3) * .62 * vz
    be = np.clip(1 - m['de'] / 3.4 + .5 * n3[..., 0], 0, 1)[..., None]; C_ = C_ * (1 - .75 * be) + cor('#bfae84') * .75 * be
    im = Image.new('L', (4096, 4096), 0); d = ImageDraw.Draw(im); k = 4096 / LADO
    for a_, b_ in C['campo']['extra']['caminhos']:
        q = catmull([a_, (a_ + b_) / 2 + np.array([-(b_ - a_)[1], (b_ - a_)[0]]) * .05, b_], 3); d.line([tuple((p + 1600) * k) for p in q], 255, int(3.2 * k))
    cam = np.asarray(im.resize((G, G), Image.BOX), 'f4')[..., None] / 255; C_ = C_ * (1 - cam) + cor('#cdba8e') * (1 + .08 * n3) * cam
    # estradas pintadas: de longe só elas aparecem
    from terreno import ordem
    im = Image.fromarray(np.clip(C_, 0, 255).astype('u1')).resize((4096, 4096), Image.BICUBIC); d = ImageDraw.Draw(im)
    for n in reversed(ordem(E)):
        e = E[n]; P = np.concatenate([e['P'], e['P'][:2]]) if e['fecha'] else e['P']; c = {0: (122, 118, 112), 1: (138, 131, 120), 2: (222, 209, 178), 3: (150, 140, 124)}[e['tipo']]; d.line([tuple((p + 1600) * k) for p in P], c, int(round(2 * e['hw'] * k)), joint='curve')
    m2 = mascara([c['pav'] for c in C.values() if c['pav'] is not None] + [p for c in C.values() for p in c['pracas']], 4096); im = np.asarray(im).copy(); im[m2] = (176, 164, 142)
    im = np.asarray(Image.fromarray(im).resize((G, G), Image.BOX), 'f4')
    # sombra de folhagem embaixo das árvores
    cop = Image.new('L', (4096, 4096), 0); d = ImageDraw.Draw(cop)
    for t, x, z, s, _ in plantas:
        q = RAIO[t] * s * k * .92; a_, b_ = (x + 1600) * k, (z + 1600) * k; d.ellipse([a_ - q, b_ - q, a_ + q, b_ + q], fill=150 if t != 'arbusto' else 90)
    for t, L in fila.items():
        for x, z, a_ in L:
            c_, s_ = math.cos(a_) * 3, math.sin(a_) * 3; d.line([((x - c_ + 1600) * k, (z - s_ + 1600) * k), ((x + c_ + 1600) * k, (z + s_ + 1600) * k)], 90, 2)
    cop = np.asarray(cop.resize((G, G), Image.BOX), 'f4')[..., None] / 255; im = im * (1 - cop) + cor('#4f5a2c') * cop
    w = np.zeros((G, G, 4), 'f4'); terra = np.isin(U, (ARADO, VINHA, OLIVAL, TRIGO, GIRASSOL)) * np.where(U == ARADO, 1, np.where(U == TRIGO, .35, .6)); terra = np.maximum(nd.gaussian_filter(terra.astype('f4'), .8), np.maximum(be[..., 0] * .9, np.maximum(vz[..., 0] * .7, cam[..., 0]))); ro = np.maximum(np.maximum(roc[..., 0], cv[..., 0]), ri[..., 0] * .5); ar = ar[..., 0]
    w[..., 3] = ar; w[..., 2] = ro * (1 - ar); w[..., 1] = terra * (1 - ro) * (1 - ar); w[..., 0] = 1 - w[..., 1:].sum(-1)
    return np.clip(im, 0, 255).astype('u1'), np.clip(w * 255, 0, 255).astype('u1')


if __name__ == '__main__':
    import time
    t = time.time(); H, E, info = pickle.load(open(os.path.join(TRAB, 'terreno.pkl'), 'rb')); C = {}
    for f in sorted(glob.glob(os.path.join(TRAB, 'c_*.pkl'))):
        d = pickle.load(open(f, 'rb')); C[d['nome']] = {k: d[k] for k in ('casas', 'pav', 'rua', 'reserva', 'pracas', 'area', 'cais', 'plantas', 'extra', 'soltos', 'solidos', 'copas')}
    print('leu', round(time.time() - t, 1)); H2, T = acerta(H, E, info, C); print('acertou', round(time.time() - t, 1))
    m, plantas, fila, soltos, rochas = planta(H2, E, info, C, np.random.RandomState(2024)); print('plantou', round(time.time() - t, 1))
    from collections import Counter
    print(Counter(p[0] for p in plantas), {k: len(v) for k, v in fila.items()}, 'fenos', len(soltos), 'rochas', len(rochas)); im, w = pinta(m, E, info, C, plantas, fila); Image.fromarray(im).save(os.path.join(TRAB, 'chao.png')); np.save(os.path.join(TRAB, 'mistura.npy'), w)
    pickle.dump(dict(H=H2, T=T, plantas=plantas, fila=fila, soltos=soltos, rochas=rochas), open(os.path.join(TRAB, 'solo.pkl'), 'wb')); print('pronto', round(time.time() - t, 1))
    s = sombreado(H2); s = np.asarray(Image.fromarray((s * 255).astype('u1')).resize((G, G), Image.BICUBIC), 'f4')[..., None] / 255; v = im * np.where(m['h'][..., None] > 0, .35 + .95 * s, 1); a = np.clip(-m['h'][..., None] / 14, 0, 1) ** .5; v = np.where(m['h'][..., None] < 0, (cor('#3f9aa6') * (1 - a) + cor('#1c4f74') * a) * (.75 + .25 * (1 - a)) + v * .25 * (1 - a), v); Image.fromarray(np.clip(v, 0, 255).astype('u1')).save(os.path.join(TRAB, 'solo.png'))
