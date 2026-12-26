# Junta relevo e estradas: o terreno se ajeita às estradas (rampas largas, cortes e aterros), as pistas ganham altura final e os
# cruzamentos ficam no mesmo plano. Saída: H (relevo final) e as estradas prontas.
from base import *  # noqa
from scipy import ndimage as nd
import pickle
import relevo, estradas

FOLGA = 4.7          # faixa ao lado da pista que acompanha a altura dela (a malha do terreno tem 3,1 m)
BAIXO = .22          # quanto o terreno fica abaixo da pista
PATIOS = [(664, -356, 22), (-352, 596, 20), (-424, 474, 14), (-386, 480, 12), (116, 831, 20)]


def espalha(H, E, sig, eps, so=None):
    """Quanto o terreno precisa subir ou descer para encontrar as estradas, espalhado com suavidade."""
    s, w = np.zeros_like(H), np.zeros_like(H)
    for nome, e in E.items():
        if e['cidade']:
            continue
        ok = ~e['ponte']; P, d = e['P'][ok], (e['y'] - le_varios(H, e['P']))[ok]
        j, i = np.round((P[:, 0] + LADO / 2) / PASSO).astype(int), np.round((P[:, 1] + LADO / 2) / PASSO).astype(int)
        np.add.at(s, (i, j), d); np.add.at(w, (i, j), 1.0)
    s, w = nd.gaussian_filter(s, sig, truncate=5), nd.gaussian_filter(w, sig, truncate=5)
    return s / (w + eps)


@njit(cache=True)
def _corta(H, P, y, ye, yd, hw, dona, ini, fim, folga, baixo, ang, aterro):
    """Aplica as estradas no terreno. ini/fim: começo e fim de cada trecho em P; dona: a que estrada ele pertence. ang: inclinação permitida do talude em cada ponto do terreno."""
    n = H.shape[0]; R = 70.0; p = 3200.0 / (n - 1); alc = int(R / p) + 2
    lo = np.full((n, n), -1e9); hi = np.full((n, n), 1e9); ylo = np.zeros((n, n)); yhi = np.zeros((n, n)); dlo = np.full((n, n), 1e9); dhi = np.full((n, n), 1e9); chao = np.full((n, n), 1e9)
    agora = np.full((n, n), 1e9); perto = np.full((n, n), 1e9); qual = np.full((n, n), -1)
    for rr in range(2 * len(ini)):                                  # segunda volta: onde dois lances brigam, acha o vizinho de cima e o de baixo
        r = rr % len(ini); volta = rr // len(ini)
        for k in range(ini[r], fim[r] - 1):
            x0, z0, x1, z1 = P[k, 0], P[k, 1], P[k + 1, 0], P[k + 1, 1]; ex, ez = x1 - x0, z1 - z0; L2 = max(ex * ex + ez * ez, 1e-9); L = math.sqrt(L2)
            j0, j1 = int((min(x0, x1) + 1600) / p) - alc, int((max(x0, x1) + 1600) / p) + alc; i0, i1 = int((min(z0, z1) + 1600) / p) - alc, int((max(z0, z1) + 1600) / p) + alc
            for i in range(max(i0, 0), min(i1, n)):
                for j in range(max(j0, 0), min(j1, n)):
                    x, z = j * p - 1600, i * p - 1600; t = min(1.0, max(0.0, ((x - x0) * ex + (z - z0) * ez) / L2)); d = math.hypot(x - x0 - t * ex, z - z0 - t * ez)
                    if d > R:
                        continue
                    s = min(1.0, max(-1.0, (-(x - x0) * ez + (z - z0) * ex) / L / hw[k])); q = yd if s > 0 else ye; meio = y[k] + (y[k + 1] - y[k]) * t; yy = meio + (q[k] + (q[k + 1] - q[k]) * t - meio) * abs(s) - baixo; w = hw[k] + folga
                    if volta:
                        if lo[i, j] > hi[i, j] and d > w:
                            if yy > (lo[i, j] + hi[i, j]) / 2:
                                if d - w < dlo[i, j]:
                                    dlo[i, j] = d - w; ylo[i, j] = yy
                            elif d - w < dhi[i, j]:
                                dhi[i, j] = d - w; yhi[i, j] = yy
                        continue
                    if d <= w:                                      # dentro da faixa vale a altura do ponto mais perto da pista
                        if qual[i, j] != dona[r]:
                            chao[i, j] = min(chao[i, j], agora[i, j]); qual[i, j] = dona[r]; perto[i, j] = d; agora[i, j] = yy
                        elif d < perto[i, j]:
                            perto[i, j] = d; agora[i, j] = yy
                        continue
                    g = d - w; a = yy - g * aterro[i, j] - max(0.0, d - 24) * 3; b = yy + g * ang[i, j] + max(0.0, d - 40) * 2.5
                    lo[i, j] = max(lo[i, j], a); hi[i, j] = min(hi[i, j], b)
    for i in range(n):
        for j in range(n):
            c = min(chao[i, j], agora[i, j])
            if c < 1e8:
                H[i, j] = c
            elif lo[i, j] <= hi[i, j]:
                H[i, j] = min(max(H[i, j], lo[i, j]), hi[i, j])
            else:                                                   # entre dois lances de um cotovelo: muro de um até o outro
                t = dhi[i, j] / max(dhi[i, j] + dlo[i, j], 1e-6); H[i, j] = yhi[i, j] + (ylo[i, j] - yhi[i, j]) * t
    return H


def ordem(E):
    """Prioridade nos cruzamentos: rua > estrada larga > estreita > terra."""
    peso = dict(rua=0, statale=1, provinciale=2, viela=3, bianca=4); return sorted(E, key=lambda n: (peso[E[n]['classe']], list(E).index(n)))


def quinas(E, H):
    """Altura das duas bordas de cada ponto. Perto de uma estrada mais importante, a borda acompanha a pista dela."""
    o = ordem(E)
    for n in o:
        e = E[n]; P = e['P']; t = np.gradient(P, axis=0) if not e['fecha'] else (np.roll(P, -1, 0) - np.roll(P, 1, 0)) / 2; t /= np.linalg.norm(t, axis=1, keepdims=True)
        e['n'] = np.stack([-t[:, 1], t[:, 0]], 1); e['ye'] = e['y'].copy(); e['yd'] = e['y'].copy()
    for k, n in enumerate(o):
        e = E[n]
        for lado, s in (('ye', -1), ('yd', 1), ('y', 0)):
            Q = e['P'] + e['n'] * e['hw'] * s; soma, peso = np.zeros(len(Q)), np.zeros(len(Q))
            for m in o[:k]:
                f = E[m]; F = np.concatenate([f['P'], f['P'][:1]]) if f['fecha'] else f['P']
                D, T = perto_da_linha(Q[None, :, 0], Q[None, :, 1], F); D, T = D[0], T[0]
                if D.min() > f['hw'] + 14:
                    continue
                i = np.minimum(T.astype(int), len(F) - 2); a = T - i; y1 = np.concatenate([f['y'], f['y'][:1]]) if f['fecha'] else f['y']; h = y1[i] * (1 - a) + y1[i + 1] * a
                w = 1 - suave(f['hw'] + .5, f['hw'] + 13, D); novo = w > peso; soma = np.where(novo, h, soma); peso = np.maximum(peso, w)
            e[lado] = e[lado] * (1 - peso) + soma * peso
    return E


def junta(E):
    P, y, ye, yd = (np.concatenate([np.concatenate([e[k], e[k][:1]]) if e['fecha'] else e[k] for e in E.values()]) for k in ('P', 'y', 'ye', 'yd'))
    q = [len(e['P']) + (1 if e['fecha'] else 0) for e in E.values()]; fim = np.cumsum(q); return P, y, ye, yd, np.concatenate([np.full(k, e['hw']) for k, e in zip(q, E.values())]), fim - np.array(q), fim


def perto_rua(E, p, h):
    for e in E.values():
        if e['cidade']:
            d = np.hypot(*(e['P'] - p).T); k = int(np.argmin(d))
            if d[k] < 4:
                return float(e['y'][k])
    return h


def trechos(seco, ini, fim, dona):
    """Pedaços contínuos de estrada apoiados no chão, com o número da estrada de cada um."""
    a, b = [], []
    for i, f in zip(ini, fim):
        k = i
        while k < f:
            while k < f and not seco[k]:
                k += 1
            q = k
            while k < f and seco[k]:
                k += 1
            if k - q > 1:
                a.append(q); b.append(k)
    a, b = np.array(a), np.array(b); return dona[a], a, b


def ladeiras(T, E, vezes=10):
    """Limita a rampa das ruas das cidades: o chão liso em volta sobe ou desce junto. No litoral ele só desce, para o cais ficar rente à água."""
    for v in range(vezes):
        s, w = np.zeros_like(T), np.zeros_like(T)
        for e in E.values():
            if not e['cidade']:
                continue
            P = e['P']; y = le_varios(T, P); n = len(P); passo = float(np.median(np.hypot(*np.diff(P, axis=0).T))); D = (.125 if e['classe'] == 'rua' else .15) * passo; h = np.tile(y, 3) if e['fecha'] else y; q = np.arange(len(h)) * D
            L = np.minimum(np.minimum.accumulate(h - q) + q, np.minimum.accumulate((h + q)[::-1])[::-1] - q); U = np.maximum(np.maximum.accumulate(h + q) - q, np.maximum.accumulate((h - q)[::-1])[::-1] + q)
            a = L if e['cidade'] in ('portino', 'conca') else (L + U) / 2; a = nd.gaussian_filter1d(a, 2.2, mode='nearest'); a = a[n:2 * n] if e['fecha'] else a; j, i = np.round((P[:, 0] + LADO / 2) / PASSO).astype(int), np.round((P[:, 1] + LADO / 2) / PASSO).astype(int); np.add.at(s, (i, j), a - y); np.add.at(w, (i, j), 1.0)
        sg = 3.4 if v < vezes - 4 else 1.8; T = T + nd.gaussian_filter(s, sg, truncate=6) / (nd.gaussian_filter(w, sg, truncate=6) + .0006)
    return T


def aplaina(T, E, X, Z):
    """Rua sem tombo para o lado: na largura da rua e das calçadas o chão fica na altura do meio dela."""
    for v in range(2):
        s, w, m = np.zeros_like(T), np.zeros_like(T), np.zeros_like(T)
        for e in E.values():
            if not e['cidade']:
                continue
            P = np.concatenate([e['P'], e['P'][:1]]) if e['fecha'] else e['P']; y = nd.gaussian_filter1d(le_varios(T, e['P']), 1.6, mode='wrap' if e['fecha'] else 'nearest'); y = np.append(y, y[0]) if e['fecha'] else y; f = 16; a0, a1 = (int(np.clip((q + LADO / 2) / PASSO, 0, N)) for q in (P[:, 0].min() - f, P[:, 0].max() + f + PASSO)); b0, b1 = (int(np.clip((q + LADO / 2) / PASSO, 0, N)) for q in (P[:, 1].min() - f, P[:, 1].max() + f + PASSO)); c = (slice(b0, b1 + 1), slice(a0, a1 + 1)); D, t = perto_da_linha(X[c], Z[c], P); k = 1 - suave(e['hw'] + 2.4, e['hw'] + 10, D); k2 = k ** 3 + 1e-9 * (k > 0); s[c] += k2 * np.interp(t, np.arange(len(y)), y); w[c] += k2; m[c] = np.maximum(m[c], k)
        T = np.where(w > 0, T * (1 - m) + s / np.maximum(w, 1e-12) * m, T)
    return T


def gera():
    H, info = relevo.gera(); E = estradas.gera(H, info)
    # o chão das cidades sai do relevo original e não muda mais; o resto do terreno é que se acerta com ele
    T0 = np.maximum(nd.gaussian_filter(H, 3.0), 0); DR = np.full_like(H, 1e9)
    for e in E.values():
        if e['cidade']:
            DR = np.minimum(DR, perto_da_linha(info['X'], info['Z'], np.concatenate([e['P'], e['P'][:1]]) if e['fecha'] else e['P'])[0])
            if e['fecha'] and np.ptp(e['P'], 0).max() < 170:
                DR = np.where(dentro_poligono(info['X'], info['Z'], e['P']) > 0, 0, DR)
    for x, z, r in PATIOS:                                          # terreiros onde há construções fora da rua
        DR = np.minimum(DR, np.maximum(0, np.hypot(info['X'] - x, info['Z'] - z) - r))
    T0 = np.maximum(T0, 2.7 - np.maximum(0, DR - 11) * .35); T0 = aplaina(ladeiras(T0, E), E, info['X'], info['Z']); KC = 1 - suave(12, 46, DR); H = H * (1 - KC) + T0 * KC
    for v in range(3):                                              # o terreno vai ao encontro das estradas, e elas se assentam de novo
        D = espalha(H, E, 15, .0016); H1 = H + D
        D = espalha(H1, E, 5.5, .012); H1 = H1 + D
        # o rio, a costa e as cidades continuam como estavam
        k = suave(16, 60, info['dr']); H1 = np.where(info['d'] > 0, np.minimum(H1, np.where(info['dr'] < 170, info['vale'] + 3 + 30 * k, 1e9)), H)
        H1 = np.where((info['d'] > 0) & (info['dr'] > 30), np.maximum(H1, np.minimum(H, .5 + .03 * info['d'])), H1)   # a praia não afunda
        cid = np.zeros_like(H)
        for nome, ((cx, cz), alt, r0, r1) in relevo.LUGARES.items():
            if nome:
                cid = np.maximum(cid, 1 - suave(r0 * .6, r0 + 12, np.hypot(info['X'] - cx, info['Z'] - cz)))
        H1 = H1 * (1 - cid) + H * cid; k = suave(0, 26, info['d']); H = H * (1 - k) + H1 * k
        H = H * (1 - KC) + T0 * KC; liso = nd.gaussian_filter(H, 2.0)
        for nome, e in E.items():
            if e['cidade']:
                e['y'] = le_varios(T0, e['P'])
            else:
                h0, h1 = e['pontas']; j0, j1 = e['junta']
                if j0:
                    h0 = float(E[j0[0]]['y'][j0[1]])
                if j1:
                    h1 = float(E[j1[0]]['y'][j1[1]])
                else:                                               # encosta na rua da cidade
                    h1 = perto_rua(E, e['P'][-1], h1)
                if not j0:
                    h0 = perto_rua(E, e['P'][0], h0)
                e['y'] = estradas.altura(e['P'], liso, info, e['classe'], h0, h1)
    for nome, e in E.items():
        if not e['cidade']:
            dif = e['y'] - le_varios(nd.gaussian_filter(H, 1.2), e['P']); f = ~e['ponte']
            print(f"{nome:16s} rampa {np.abs(np.diff(e['y'])).max() / 4 * 100:5.1f}%  corte {-dif[f].min():5.1f}  aterro {dif[f].max():5.1f}  altura {e['y'].min():.0f} a {e['y'].max():.0f}  ponte {int(e['ponte'].sum()) * 4} m")
    # calha do rio: a água corre entre as margens
    leito = info['leito']; larg = np.interp(info['tr'] / len(info['rio']), [0, .3, .8, 1], [3.5, 5.0, 7.5, 13]); info['agua'] = leito + 1.0; info['larg'] = larg
    fundo = leito - .7 + np.maximum(0, info['dr'] - larg * .55) * .5 + np.maximum(0, info['dr'] - 26) * .5; H = np.where((info['d'] > -40) & (info['dr'] < 60), np.minimum(H, np.maximum(fundo, -2.5)), H)
    antes = H.copy(); r = fbm(info['X'], info['Z'], 64, 91, 4, .55); ang = np.maximum(.72 + .5 * info['serra'] + .75 * r, .5); aterro = np.maximum(.95 + .8 * fbm(info['X'], info['Z'], 48, 92, 3), .62)
    quinas(E, H)
    for e in E.values():                                            # nas cidades o chão é uma superfície lisa só: rua, calçada e praça saem dela
        if e['cidade']:
            e['ye'], e['yd'] = (le_varios(T0, e['P'] + e['n'] * e['hw'] * s) for s in (-1, 1))
    P, y, ye, yd, hw, ini, fim = junta(E); dona = np.concatenate([np.full(f - i, k) for k, (i, f) in enumerate(zip(ini, fim))]); corta = lambda H: _corta(H.copy(order='C'), P, y, ye, yd, hw, *trechos(seco, ini, fim, dona), FOLGA, BAIXO, ang, aterro)
    # nas pontes o chão não sobe até a pista
    seco = le_varios(info['dr'], P) - np.interp(le_varios(info['tr'], P) / len(info['rio']), [0, .3, .8, 1], [3.5, 5.0, 7.5, 13]) > 3.2
    vao = y - le_varios(antes, P) > 4.2; cid = np.concatenate([np.full(f - i, bool(e['cidade'])) for (e, i, f) in zip(E.values(), ini, fim)]); vao &= ~cid
    for i, f in zip(ini, fim):                                      # viaduto: junta vãos vizinhos e despreza os curtinhos
        v = nd.binary_opening(nd.binary_closing(np.pad(vao[i:f], 4), iterations=3)[4:-4], iterations=1); alto = y[i:f] - le_varios(antes, P[i:f]); rot, m = nd.label(v)
        for q in range(1, m + 1):
            if alto[rot == q].max() > 6.5:
                seco[i:f] &= rot != q
    for (n, e), i, f in zip(E.items(), ini, fim):
        if not e['cidade']:
            e['ponte'] = ~seco[i:f]
    H = corta(H); rio = le_varios(info['dr'], P) < 14; mudou = False
    for i, f in zip(ini, fim):                                      # vão que sobrou baixinho vira aterro
        rot, m = nd.label(~seco[i:f])
        for q in range(1, m + 1):
            k = np.nonzero(rot == q)[0] + i
            if not rio[k].any() and (y[k] - le_varios(H, P[k])).max() < 3.2:
                seco[k] = mudou = True
    if mudou:
        H = corta(antes)
    for (n, e), i, f in zip(E.items(), ini, fim):
        if not e['cidade']:
            e['ponte'] = ~seco[i:f]
    # onde a estrada chega, o chão da cidade acompanha a pista (e não a encosta em volta)
    T1 = T0.copy()
    for e in E.values():
        k = np.nonzero(le_varios(DR, e['P']) < 48)[0] if not e['cidade'] else []
        for q in np.split(k, np.nonzero(np.diff(k) > 1)[0] + 1) if len(k) else []:
            if len(q) > 1:
                P_, y_ = e['P'][q], e['y'][q]; a0, b0, a1, b1 = (int(np.clip((v + LADO / 2) / PASSO, 0, N)) for v in (P_[:, 0].min() - 16, P_[:, 1].min() - 16, P_[:, 0].max() + 20, P_[:, 1].max() + 20)); c = (slice(b0, b1 + 1), slice(a0, a1 + 1))
                D, t = perto_da_linha(info['X'][c], info['Z'][c], P_); w = 1 - suave(e['hw'] + 1.6, e['hw'] + 10, D); T1[c] = T1[c] * (1 - w) + np.interp(t, np.arange(len(q)), y_) * w
    for e in E.values():
        if e['cidade']:
            e['y'], e['ye'], e['yd'] = (le_varios(T1, e['P'] + e['n'] * e['hw'] * s) for s in (0, -1, 1))
    for n, e in E.items():
        if e['cidade']:
            g = np.abs(np.diff(e['y'])) / np.hypot(*np.diff(e['P'], axis=0).T); print(f"{n:16s} rampa {g.max() * 100:5.1f}%  altura {e['y'].min():.1f} a {e['y'].max():.1f}")
    info['TG'] = T1
    return H, E, info, antes


if __name__ == '__main__':
    import time
    from PIL import Image, ImageDraw
    t = time.time(); H, E, info, antes = gera(); print('terreno', round(time.time() - t, 1), 's', 'altura', H.min().round(1), H.max().round(1))
    pickle.dump((H, E, info), open(os.path.join(TRAB, 'terreno.pkl'), 'wb'))
    s = sombreado(H); c = np.stack([np.interp(H, [-24, -4, -.4, 0, 2.5, 3.5, 40, 110, 200, 330], v) for v in ([30, 60, 120, 225, 225, 120, 150, 140, 150, 215], [80, 130, 190, 205, 205, 150, 160, 135, 135, 210], [130, 165, 190, 160, 160, 80, 85, 80, 110, 205])], -1)
    im = Image.fromarray(np.clip(c * np.where(H > 0, .3 + .95 * s, 1)[..., None], 0, 255).astype('u1')).resize((2048, 2048), Image.BICUBIC); dw = ImageDraw.Draw(im); f = lambda P: [tuple((p + 1600) * .64) for p in P]
    for n in reversed(ordem(E)):
        e = E[n]; q = f(e['P']) + (f(e['P'][:1]) if e['fecha'] else []); cor = {0: (120, 120, 125), 1: (150, 146, 140), 2: (236, 226, 200), 3: (205, 150, 120)}[e['tipo']]; dw.line(q, cor, 4)
    im.save(os.path.join(TRAB, 'terreno.png'))
