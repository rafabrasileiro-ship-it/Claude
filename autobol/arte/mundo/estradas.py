# Estradas da ilha. As ruas de cada lugar são desenhadas à mão; as ligações são achadas no relevo (A* com limite de rampa e de curva),
# alisadas e recebem um perfil de altura suave. O corte do terreno em volta delas é feito por recorta.mjs, o mesmo código do jogo.
from base import *  # noqa
from scipy import ndimage as nd
import relevo

# classe: meia largura (m), rampa máxima, raio mínimo de curva, tipo de piso (0 asfalto com faixa, 1 asfalto sem faixa, 2 cascalho branco, 3 paralelepípedo)
CLASSES = dict(statale=(3.7, .105, 36, 0), provinciale=(3.1, .12, 14, 1), bianca=(2.5, .155, 12, 2), rua=(3.4, .13, 7, 3), viela=(2.3, .16, 5, 3))

# ruas desenhadas: nome -> (classe, pontos[, fecha])
RUAS = {
    # Lucera: praça grande no meio, quatro portas
    'lucera_praca': ('rua', [(58, 34), (90, 31), (122, 34), (125, 61), (122, 88), (92, 91), (60, 88), (56, 61)], True),
    'lucera_sul': ('rua', [(92, 91), (95, 130), (101, 170), (104, 212)]),
    'lucera_norte': ('rua', [(90, 31), (86, -10), (76, -50), (70, -92)]),
    'lucera_leste': ('rua', [(125, 61), (160, 63), (200, 72), (238, 84)]),
    'lucera_oeste': ('rua', [(56, 61), (20, 59), (-20, 64), (-62, 78)]),
    'lucera_v1': ('viela', [(20, 59), (14, 22), (34, -8), (86, -10)]),
    'lucera_v2': ('viela', [(160, 63), (164, 24), (140, -6), (86, -10)]),
    'lucera_v3': ('viela', [(20, 59), (22, 100), (48, 132), (95, 130)]),
    'lucera_v4': ('viela', [(160, 63), (166, 100), (142, 128), (95, 130)]),
    # Castelletto: anel em volta do castelo
    'castelletto_anel': ('rua', [(-560, -286), (-532, -290), (-513, -310), (-509, -336), (-518, -362), (-541, -379), (-568, -380), (-594, -367), (-607, -343), (-604, -314), (-586, -293)], True),
    'castelletto_leste': ('rua', [(-532, -290), (-508, -272), (-482, -262)]),
    'castelletto_oeste': ('rua', [(-604, -314), (-628, -300), (-652, -296)]),
    'castelletto_norte': ('rua', [(-518, -362), (-496, -380), (-478, -402)]),
    # Fastello: encruzilhada no campo
    'fastello_rua': ('rua', [(-318, 570), (-366, 577), (-414, 580), (-464, 576), (-514, 580), (-550, 592)]),
    'fastello_norte': ('viela', [(-414, 580), (-410, 540), (-402, 496)]),
    'fastello_sul': ('viela', [(-464, 576), (-468, 620), (-458, 668), (-448, 704)]),
    # Villapace: rua curva com praça pequena
    'villapace_rua': ('rua', [(596, -302), (590, -340), (598, -378), (620, -410), (626, -448), (612, -492)]),
    'villapace_leste': ('viela', [(620, -410), (656, -408), (690, -392), (712, -378)]),
    'villapace_oeste': ('viela', [(598, -378), (566, -388), (548, -416), (560, -446), (592, -456), (626, -448)]),
    # Portino: cais em volta da enseada
    'portino_cais': ('rua', [(-936, 322), (-898, 336), (-868, 366), (-856, 406), (-856, 452), (-870, 496), (-902, 530), (-940, 556)]),
    'portino_alta': ('viela', [(-868, 366), (-836, 372), (-808, 398), (-800, 436), (-816, 470), (-856, 452)]),
    'portino_leste': ('rua', [(-800, 436), (-776, 446), (-752, 462)]),
    # Conca Azzurra: calçadão na praia
    'conca_orla': ('rua', [(-90, 886), (-44, 868), (0, 856), (44, 852), (90, 854), (138, 864), (182, 882), (222, 908)]),
    'conca_norte': ('rua', [(44, 852), (46, 816), (56, 782), (70, 746)]),
    'conca_tras': ('viela', [(0, 856), (-8, 822), (14, 794), (56, 782)]),
    'conca_tras2': ('viela', [(56, 782), (104, 786), (134, 816), (138, 864)]),
    # Città Vecchia: porta a oeste, anel torto e praça alta
    'vecchia_porta': ('rua', [(1092, 392), (1124, 396), (1156, 392)]),
    'vecchia_anel': ('rua', [(1156, 392), (1160, 350), (1188, 316), (1230, 304), (1274, 318), (1300, 352), (1306, 396), (1296, 438), (1264, 470), (1222, 480), (1182, 464), (1160, 430)], True),
    'vecchia_meio': ('viela', [(1156, 392), (1190, 388), (1222, 396), (1258, 392), (1306, 396)]),
    'vecchia_alta': ('viela', [(1230, 304), (1226, 346), (1222, 396), (1228, 440), (1222, 480)]),
    'vecchia_sul': ('rua', [(1182, 464), (1172, 500), (1152, 530), (1126, 552)]),
}

def tornanti(c, raios, a0, a1, folga=10):
    """Sobe um morro redondo em zigue-zague: um trecho em cada raio, entre os ângulos a0 e a1 (graus), com um cotovelo em cada ponta."""
    P = []; f = lambda r, a: (c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a)))
    for k, (r, q) in enumerate(zip(raios, raios[1:] + [None])):
        de, para = (a0, a1) if k % 2 == 0 else (a1, a0); s = 1 if para > de else -1
        P += [f(r, a) for a in np.linspace(de + (s * folga * .4 if k else 0), para - (s * folga * .4 if q else 0), 6)]
        if q:
            P.append(f((r + q) / 2, para + s * folga * .55))
    return P


# ligações: nome -> (classe, partida, direção de saída, chegada, direção de chegada, pontos no caminho[, opções]).
# Partida/chegada: ponto fixo ou nome de estrada já pronta. mao = o traçado são os próprios pontos; sem mao, o caminho é achado no relevo
MAO = dict(mao=True)
LIGA = [
    ('via_mare', 'statale', (104, 212), (0, 1), (70, 746), (-.2, 1), []),
    ('via_vecchia', 'statale', (238, 84), (1, .3), (1092, 392), (1, 0), []),
    ('via_castello', 'provinciale', (-62, 78), (-1, .2), (-482, -262), (-1, -.5), [(-104, 72), (-140, 34), (-160, -16), (-200, -52), (-262, -74), (-322, -96), (-384, -104)] + tornanti((-560, -330), [236, 206, 178, 150], 60, 14) + [(-452, -218)], MAO),
    ('via_pace', 'provinciale', (70, -92), (-.1, -1), (596, -302), (.1, -1), [(74, -128), (110, -160), (170, -176), (240, -162), (306, -170), (366, -208), (430, -222), (490, -204), (546, -216), (584, -256)], MAO),
    ('litoranea_oeste', 'statale', (-90, 886), (-1, .3), (-940, 556), (.9, -.6), [(-600, 1090), (-960, 850), (-1095, 660)]),
    ('litoranea_leste', 'statale', (222, 908), (.9, .5), (1126, 552), (.8, -.7), [(560, 1100), (960, 960)]),
    ('scogliera', 'provinciale', ('via_vecchia', (1010, 380)), (.1, -1), (712, -378), (-1, .1), [(1005, 300), (1060, 236), (1120, 170), (1128, 90), (1118, 10), (1136, -70), (1150, -150), (1142, -230), (1116, -306), (1060, -352), (1000, -346), (944, -372), (900, -428), (842, -440), (792, -404), (750, -382)], MAO),
    ('passo', 'provinciale', (612, -492), (-.3, -1), (-478, -402), (-.6, .7), [(600, -530), (560, -574), (500, -596), (430, -616), (366, -662), (300, -696), (226, -700), (150, -688), (80, -706), (16, -728), (-60, -722), (-130, -700), (-200, -690), (-268, -664), (-330, -624), (-372, -572), (-388, -514), (-420, -452)], MAO),
    ('discesa', 'provinciale', (-652, -296), (-1, 0), (-936, 322), (-.3, 1), []),
    ('via_campi', 'provinciale', ('via_mare', (100, 380)), (-1, .1), (-318, 570), (-1, .1), []),
    ('via_porto', 'provinciale', (-550, 592), (-1, .3), (-752, 462), (-.9, -.5), []),
    ('litoranea_nord', 'provinciale', ('scogliera', (1138, -256)), (.1, -1), ('discesa', (-925, 280)), (1, .3), [(1050, -760), (560, -1130), (-20, -1205), (-560, -1100), (-1000, -700), (-1140, -330), (-1120, 40)]),
    ('via_faro', 'bianca', ('litoranea_nord', (-1100, 100)), (-1, .1), (-1385, 130), (-1, 0), []),
    ('strada_bianca', 'bianca', (-448, 704), (.2, 1), ('litoranea_oeste', (-540, 1090)), (0, 1), []),
    ('via_colli', 'bianca', ('via_vecchia', (560, 220)), (0, 1), ('litoranea_leste', (640, 1100)), (.1, 1), [(520, 600)]),
    ('via_cava', 'bianca', ('via_pace', (500, -204)), (.5, .9), ('scogliera', (1140, -90)), (1, .1), [(520, -168), (580, -140), (650, -148), (730, -176), (816, -204), (905, -205), (980, -188), (1040, -140), (1090, -96)], MAO),
    ('via_torre', 'bianca', ('passo', (-190, -698)), (.6, -1), (115, -951), (.7, -1), [(-160, -738), (-90, -752), (20, -760), (130, -764), (216, -772), (236, -790), (214, -808), (120, -812), (10, -818), (-100, -828), (-134, -846), (-108, -866), (-20, -868), (80, -872), (166, -880), (188, -898), (166, -914), (90, -914), (20, -918), (-8, -934), (18, -950), (60, -952)], dict(mao=True, h1=216.0)),
]


@njit(cache=True)
def _astar(H, extra, x0, z0, d0, x1, z1, d1, gmax, kg, kt, viramax, kl):
    """Caminho na grade de 12,5 m. Estado: casa e direção (16). H: altura; extra: multiplicador do custo em cada casa."""
    n = H.shape[0]; DX = np.array([1, 2, 1, 1, 0, -1, -1, -2, -1, -2, -1, -1, 0, 1, 1, 2]); DZ = np.array([0, 1, 1, 2, 1, 2, 1, 1, 0, -1, -1, -2, -1, -2, -1, -1])
    A = np.array([math.atan2(DZ[k], DX[k]) for k in range(16)]); C = np.array([math.hypot(DX[k], DZ[k]) * 12.5 for k in range(16)])
    G = np.full((n * n * 16), 1e18); V = np.full((n * n * 16), -1, np.int64); feito = np.zeros(n * n * 16, np.bool_)
    cap = 6000000; hf = np.empty(cap); hs = np.empty(cap, np.int64); m = 0
    s0 = (z0 * n + x0) * 16 + d0; G[s0] = 0; hf[0] = 0; hs[0] = s0; m = 1; fim = -1
    while m > 0:
        s = hs[0]; m -= 1; f, q = hf[m], hs[m]; i = 0
        while True:
            c = 2 * i + 1
            if c >= m:
                break
            if c + 1 < m and hf[c + 1] < hf[c]:
                c += 1
            if hf[c] >= f:
                break
            hf[i] = hf[c]; hs[i] = hs[c]; i = c
        hf[i] = f; hs[i] = q
        if feito[s]:
            continue
        feito[s] = True; d = s % 16; ce = s // 16; z, x = ce // n, ce % n
        if x == x1 and z == z1:
            dd = abs(d - d1); dd = min(dd, 16 - dd)
            if dd <= 1:
                fim = s; break
        for t in range(-viramax, viramax + 1):
            e = (d + t) % 16; xx, zz = x + DX[e], z + DZ[e]
            if xx < 1 or zz < 1 or xx >= n - 1 or zz >= n - 1 or extra[zz, xx] > 50:
                continue
            L = C[e]; g = abs(H[zz, xx] - H[z, x]) / L; da = abs(A[e] - A[d]); da = min(da, 6.283185 - da)
            nx, nz = -DZ[e] / math.hypot(DX[e], DZ[e]), DX[e] / math.hypot(DX[e], DZ[e])
            lat = abs((H[zz, xx + 1] - H[zz, xx - 1]) * nx + (H[zz + 1, xx] - H[zz - 1, xx]) * nz) / 25
            custo = L * extra[zz, xx] * (1 + kg * (g / gmax) ** 2 + (60 * (g - gmax) / gmax if g > gmax else 0) + kl * (lat / .5) ** 2) + kt * da * da * 12.5 + (kt * 8 * 12.5 if abs(t) == 3 else 0)
            q2 = (zz * n + xx) * 16 + e; ng = G[s] + custo
            if ng < G[q2]:
                G[q2] = ng; V[q2] = s; f2 = ng + math.hypot(xx - x1, zz - z1) * 12.5
                if m >= cap - 1:
                    continue
                i = m; m += 1
                while i > 0:
                    p = (i - 1) // 2
                    if hf[p] <= f2:
                        break
                    hf[i] = hf[p]; hs[i] = hs[p]; i = p
                hf[i] = f2; hs[i] = q2
    cam = []
    while fim >= 0:
        cam.append(fim // 16); fim = V[fim]
    return np.array(cam[::-1], np.int64), n


def curvatura(P):
    """1/raio com sinal em cada ponto (igualmente espaçados)."""
    d = np.gradient(P[:, :2], axis=0); dd = np.gradient(d, axis=0); v = np.maximum(np.hypot(*d.T), 1e-6)
    return (d[:, 0] * dd[:, 1] - d[:, 1] * dd[:, 0]) / v ** 3


def alisa(P, raio, fixos, passo=6.0, vezes=400, forte=12):
    """Aumenta as curvas mais fechadas que `raio` sem mexer nas pontas (fixos = quantos pontos de cada lado)."""
    P = reamostra(P, passo); n = len(P)
    for v in range(vezes):
        k = np.abs(curvatura(P)); ruim = nd.maximum_filter1d(k, 5) * raio; f = np.clip(ruim - .85, 0, 1) * .5 + .012
        if v < forte:
            f = np.maximum(f, .5)
        f[:fixos] = 0; f[n - fixos:] = 0
        Q = P.copy(); Q[1:-1] += f[1:-1, None] * ((P[:-2] + P[2:]) / 2 - P[1:-1]); P = Q
        if v % 40 == 39:
            P = reamostra(P, passo); n = len(P)
    return P


def perfil_n(alvo, passo, rampa, h0, h1, onda):
    """Altura da pista: segue o terreno alisado, nunca passa da rampa máxima, não tem quinas e chega plana nas pontas (cruzamentos). onda: alcance do alisamento, em metros."""
    n = len(alvo); x = np.arange(n) * passo; T = x[-1]; f = min(.78 * onda, T / 5); a, b = np.maximum(0, x - f), np.maximum(0, T - f - x); lim = max(rampa * .97, abs(h1 - h0) / (T - 2 * f) * 1.02); D = lim * passo
    w0, w1 = np.exp(-a / 60), np.exp(-b / 60); h = alvo + (h0 - alvo[0]) * w0 + (h1 - alvo[-1]) * w1; k = int(4 * onda / passo) + 2; m = np.arange(n + 2 * k) * D
    for s in (onda / passo, onda / passo * .6):
        # média das duas curvas mais próximas que respeitam a rampa (a de cima só aterra, a de baixo só corta), presa às pontas; depois alisa
        q = m[:n]; U = np.maximum(np.maximum.accumulate(h + q) - q, np.maximum.accumulate((h - q)[::-1])[::-1] + q); L = np.minimum(np.minimum.accumulate(h - q) + q, np.minimum.accumulate((h + q)[::-1])[::-1] - q)
        h = np.clip((U + L) / 2, np.maximum(h0 - lim * a, h1 - lim * b), np.minimum(h0 + lim * a, h1 + lim * b)); h = nd.gaussian_filter1d(np.concatenate([np.full(k, h0), h, np.full(k, h1)]), s, mode='nearest')[k:n + k]
        if s > onda / passo * .8:
            h = np.clip(h, np.maximum(h0 - lim * a, h1 - lim * b), np.minimum(h0 + lim * a, h1 + lim * b))
    return h + (h0 - h[0]) * np.exp(-x / 30) + (h1 - h[-1]) * np.exp(-(T - x) / 30)


def altura(P, liso, info, classe, h0, h1, puxa=1.0):
    """Perfil de altura de uma ligação sobre o terreno dado."""
    alvo = le_varios(liso, P); ph = le_varios(info['dr'], P)
    if (ph < 26).any():                                             # ponte: passa por cima da água, na altura das margens
        leito = le_varios(info['leito'], P); alvo = np.where(ph < 40, np.maximum(alvo, leito + 7.5), alvo)
    alvo = np.maximum(alvo, 3.4)
    return perfil_n(alvo, 4.0, CLASSES[classe][1], alvo[0] if h0 is None else h0, alvo[-1] if h1 is None else h1, (24 if classe == 'statale' else 17 if classe == 'provinciale' else 11) / puxa)


def dir16(v):
    a = math.atan2(v[1], v[0]); D = [(1, 0), (2, 1), (1, 1), (1, 2), (0, 1), (-1, 2), (-1, 1), (-2, 1), (-1, 0), (-2, -1), (-1, -1), (-1, -2), (0, -1), (1, -2), (1, -1), (2, -1)]
    return min(range(16), key=lambda k: abs((math.atan2(D[k][1], D[k][0]) - a + math.pi) % (2 * math.pi) - math.pi))


def unit(v):
    v = np.array(v, 'f8'); return v / np.linalg.norm(v)


def gera(H, info):
    """Devolve {nome: dict(classe, tipo, hw, P (x, z), y, fecha)}."""
    E = {}
    X, Z = info['X'], info['Z']; liso = nd.gaussian_filter(H, 2.0); g = nd.gaussian_filter(H, 3.6)[::4, ::4].copy(); n = g.shape[0]
    d = info['d'][::4, ::4]; dr = info['dr'][::4, ::4]
    fixo = np.ones_like(g); fixo[d < 9] = 99; fixo += np.where((d < 26) & (d >= 9), (26 - d) * .22, 0); fixo += np.where(dr < 13, 7.0, np.where(dr < 30, 1.2, 0))
    gx, gz = np.meshgrid(EIXO[::4], EIXO[::4])
    for nome, r in RUAS.items():
        c = r[0]; fecha = len(r) > 2; hw, rampa, raio, tipo = CLASSES[c]; P = catmull(r[1], 3.0, fecha)
        E[nome] = dict(classe=c, tipo=tipo, hw=hw, P=P, fecha=fecha, cidade=nome.split('_')[0])
    # altura das ruas: o relevo do lugar, alisado
    for nome, e in E.items():
        a = le_varios(nd.gaussian_filter(H, 3.0), e['P']); e['y'] = np.maximum(a, 2.7)
    ocup = np.full_like(g, 1e9)
    def marca(P):
        nonlocal ocup
        q = perto_da_linha(gx, gz, P)[0]; ocup = np.minimum(ocup, q)
    for e in E.values():
        marca(e['P'])
    casa = lambda p: (int(round((p[0] + LADO / 2) / 12.5)), int(round((p[1] + LADO / 2) / 12.5)))
    for nome, classe, de, vde, para, vpara, meio, *op in LIGA:
        op = op[0] if op else {}
        hw, rampa, raio, tipo = CLASSES[classe]; vde, vpara = unit(vde), unit(vpara); pinos = []
        def ponta(q, v, sinal):
            if isinstance(q[0], str):
                o = E[q[0]]; k = int(np.argmin(np.hypot(*(o['P'] - np.array(q[1])).T))); p = o['P'][k]; t = o['P'][min(k + 1, len(o['P']) - 1)] - o['P'][max(k - 1, 0)]; t /= np.linalg.norm(t)
                nn = np.array([-t[1], t[0]]); nn *= np.sign(nn @ v) * 1.0; w = unit(nn * .92 + v * .25)          # sai quase de esquadro
                return p, w, float(o['y'][k]), (q[0], k)
            p = np.array(q, 'f8'); melhor = min(((float(np.hypot(*(e['P'] - p).T).min()), float(e['y'][int(np.argmin(np.hypot(*(e['P'] - p).T)))])) for e in E.values()), default=(1e9, None))
            return p, v, melhor[1] if melhor[0] < 4 else None, None
        p0, v0, h0, j0 = ponta(de, vde, 1); p1, v1, h1, j1 = ponta(para, vpara, -1)
        h1 = op.get('h1', h1); s0 = p0 + v0 * 24; s1 = p1 - v1 * 24
        extra = fixo + 5.0 * np.clip(1 - ocup / 42, 0, 1) ** 1.0 * (1 - .9 * np.clip(1 - np.minimum(np.hypot(gx - p0[0], gz - p0[1]), np.hypot(gx - p1[0], gz - p1[1])) / 70, 0, 1))
        for lugar, ((cx, cz), _, r0, r1) in relevo.LUGARES.items():
            if min(math.hypot(p0[0] - cx, p0[1] - cz), math.hypot(p1[0] - cx, p1[1] - cz)) > r0 + 60:
                extra = extra + 14 * (1 - suave(r0 * .8, r0 + 45, np.hypot(gx - cx, gz - cz)))
        par = dict(statale=(rampa, 2.2, 3.4, 1, 1.4), provinciale=(rampa, 1.1, .9, 3, .8), bianca=(rampa, .8, .7, 3, .5))[classe]; kg = op.get('kg', par[1])
        pts = [s0] + [np.array(m, 'f8') for m in meio] + [s1]; cam = []; da = dir16(v0)
        if op.get('mao'):
            q = np.array([p0] + [np.array(m, 'f8') for m in meio] + [p1]); q = catmull(q, 6.0)
        else:
          for a, b, ult in zip(pts, pts[1:], [False] * (len(pts) - 2) + [True]):
              (ax, az), (bx, bz) = casa(a), casa(b); db = dir16(v1 if ult else (b - a if len(pts) == 2 else pts[[i for i, q in enumerate(pts) if q is b][0] + 1] - a))
              c, _ = _astar(g, extra, ax, az, da, bx, bz, db, par[0], kg, par[2], par[3], par[4])
              if len(c) < 2:
                  raise SystemExit(f'{nome}: sem caminho de {a} a {b}')
              q = np.stack([(c % n) * 12.5 - LADO / 2, (c // n) * 12.5 - LADO / 2], 1); cam.append(q if not cam else q[1:]); da = dir16(q[-1] - q[-2])
          q = np.concatenate(cam); q = np.concatenate([[p0, p0 + v0 * 10, p0 + v0 * 20], q[1:-1], [p1 - v1 * 20, p1 - v1 * 10, p1]])
        P = alisa(q, raio, 3, 4.0, 160, 0) if op.get('mao') else alisa(q, raio, 3); P = catmull(P, 4.0)
        y = altura(P, liso, info, classe, h0, h1)
        E[nome] = dict(classe=classe, tipo=tipo, hw=hw, P=P, y=y, fecha=False, cidade=None, junta=(j0, j1), pontas=(h0, h1), ponte=le_varios(info['dr'], P) < 11); marca(P)
        k = np.abs(curvatura(P)); dif = y - le_varios(H, P)
        print(f'{nome:16s} {classe:11s} {len(P) * 4:5d} m  raio min {1 / max(k[4:-4].max(), 1e-6):5.0f}  rampa max {np.abs(np.diff(y)).max() / 4 * 100:4.1f}%  corte {-dif.min():4.1f}  aterro {dif.max():4.1f}  altura {y.min():.0f} a {y.max():.0f}')
    return E


if __name__ == '__main__':
    import time, pickle
    from PIL import Image, ImageDraw
    t = time.time(); H, info = relevo.gera(); np.save(os.path.join(TRAB, 'base.npy'), H); E = gera(H, info); print('estradas', round(time.time() - t, 1), 's', 'total', sum(len(e['P']) * (3 if e['cidade'] else 4) for e in E.values()), 'm')
    pickle.dump((E, {k: info[k] for k in ('d', 'serra', 'calma', 'dr', 'tr', 'rio')}), open(os.path.join(TRAB, 'estradas.pkl'), 'wb'))
    s = sombreado(H); c = np.stack([np.interp(H, [-24, -4, -.4, 0, 2.5, 3.5, 40, 110, 200, 330], v) for v in ([30, 60, 120, 225, 225, 120, 150, 140, 150, 215], [80, 130, 190, 205, 205, 150, 160, 135, 135, 210], [130, 165, 190, 160, 160, 80, 85, 80, 110, 205])], -1)
    im = Image.fromarray(np.clip(c * np.where(H > 0, .35 + .85 * s, 1)[..., None], 0, 255).astype('u1')).resize((1600, 1600), Image.BICUBIC); dw = ImageDraw.Draw(im); f = lambda P: [tuple((p + 1600) / 2) for p in P]
    dw.line(f(info['rio']), (60, 130, 190), 5)
    for e in E.values():
        q = f(e['P']) + (f(e['P'][:1]) if e['fecha'] else []); cor = {0: (250, 250, 250), 1: (255, 214, 120), 2: (205, 150, 90), 3: (225, 80, 60)}[e['tipo']]; dw.line(q, (30, 30, 30), 6); dw.line(q, cor, 3)
    im.save(os.path.join(TRAB, 'estradas.png'))
