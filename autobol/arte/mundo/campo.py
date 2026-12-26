# O que fica fora das cidades: pontes, casas de fazenda, pedreira de mármore, farol, torre de rádio, ruínas da abadia, muros de pedra e postes de telégrafo.
from cidades import *  # noqa

NOMES = ['Podere San Carlo', 'Casale Bellavista', 'Podere La Quercia', 'Casa Rossa', 'Podere Montebello', 'Cascina Vecchia', 'Podere Santa Lucia', 'Casale degli Ulivi', 'Podere Il Pino', 'Casa del Fattore', 'Podere Acquaviva', 'Casale Tre Cipressi', 'Podere Santo Stefano', 'Casale del Vento']


def dist_estradas(E, X, Z):
    D = np.full(np.shape(X), 1e9)
    for e in E.values():
        D = np.minimum(D, perto_da_linha(X, Z, np.concatenate([e['P'], e['P'][:1]]) if e['fecha'] else e['P'])[0] - e['hw'])
    return D


def faz(H, E, info):
    L = Lugar('campo', H, E, None, 97); M, r = L.M, L.r; t = lambda x, z: float(le(H, x, z)); L.pontos = {}; L.caminhos = []
    # pontes e viadutos
    L.pontes = []
    for n, e in E.items():
        if e['cidade'] or not e['ponte'].any():
            continue
        p = np.concatenate([[0], e['ponte'].astype(int), [0]]); a, b = np.nonzero(np.diff(p) == 1)[0], np.nonzero(np.diff(p) == -1)[0]
        for i, j in zip(a, b):
            i, j = max(0, i - 2), min(len(e['P']), j + 2); P = e['P'][i:j]; y = (e['ye'] + e['yd'])[i:j] / 2; chao = min(t(*q) for q in P); M.bloco = L.celula(P[len(P) // 2]); ponte(M, P, y - .02, e['hw'], chao, 'pedra_clara' if e['classe'] != 'bianca' else 'pedra_solta', BRANCO * .95, t); L.pontes.append((n, i, j, float((y - le_varios(H, P)).max())))
    # farol do cabo oeste
    f = np.array([-1406.0, 126.0]); y = t(*f); M.bloco = L.celula(f); farol_torre(M, f, y - 1.5, 27, 3.6, rgb('#f4efe3'), 1); casa(M, f + [13, 12], (0, 1), 11, 7, t(*(f + [13, 12])) + .3, 1, ESTILOS['campo'], r, y - 3, telhado='quatro', camada='reboco', cor=rgb('#f4efe3')); M.batidas.append([f[0], f[1], 1, 0, 3.2, 3.2, y - 3, y + 27]); M.batidas.append([f[0], f[1], .7071, .7071, 3.2, 3.2, y - 3, y + 27]); L.pontos['farol'] = [float(f[0] + 22), float(f[1] + 2)]
    # torre de rádio no alto da serra
    c = np.array([126.0, -957.0]); y = t(*c); M.bloco = L.celula(c); torre_radio(M, c + [4, -6], y, 46); casa(M, c + [-9, -7], (.2, 1), 9, 6, y + .15, 1, ESTILOS['campo'], r, y - 2, telhado='quatro', camada='pedra_cinza', cor=BRANCO * .95); L.pontos['radio'] = [118.0, -948.0]
    pedreira(L, H, E, info, t)
    # fazendas: perto de uma estrada, em lugar plano, longe umas das outras
    X, Z = info['X'], info['Z']; D = dist_estradas(E, X, Z); liso = nd.gaussian_filter(H, 3); gz, gx = np.gradient(liso, PASSO); inc = np.hypot(gx, gz); longe = np.full_like(H, 1e9)
    for (cx, cz), alt, r0, r1 in relevo_lugares().values():
        longe = np.minimum(longe, np.hypot(X - cx, Z - cz) - r0)
    longe = np.minimum(longe, np.hypot(X - 905, Z + 205) - 90); ok = (D > 20) & (D < 52) & (inc < .15) & (longe > 75) & (info['d'] > 70) & (info['dr'] > 34) & (H < 150) & (info['serra'] < .5); peso = np.where(ok, r.rand(*H.shape) + 1.5 * (1 - inc / .15), -1); L.fazendas = []
    for k in range(14):
        i, j = np.unravel_index(np.argmax(peso), peso.shape)
        if peso[i, j] < 0:
            break
        c = np.array([X[i, j], Z[i, j]]); peso[np.hypot(X - c[0], Z - c[1]) < 230] = -1; fazenda(L, c, E, t, r, NOMES[k], k)
    abadia(L, H, X, Z, D, inc, longe, info, t, r)
    muros_estrada(L, H, E, info, t, r)
    L.telegrafo = telegrafo(E, H, r)
    for k, (n, q) in enumerate((('via_vecchia', 120), ('via_mare', 70), ('discesa', 200), ('via_campi', 90), ('scogliera', 150), ('strada_bianca', 60))):    # capelinhas de beira de estrada
        e = E[n]; q = min(q, len(e['P']) - 4); s = 1 if k % 2 else -1; p = e['P'][q] + e['n'][q] * s * (e['hw'] + 3.4); capelinha(M, L, p, -e['n'][q] * s, t(*p))
    return L


def relevo_lugares():
    import relevo; return relevo.LUGARES


def torre_radio(M, c, y, h):
    """Torre treliçada de rádio, dos anos 30."""
    x, z = c; cor = [rgb('#c5342c'), rgb('#efe9dc')]; n = 8; b, t_ = 3.0, .5; f = lambda k, i: (x + [-1, 1, 1, -1][i] * (b + (t_ - b) * k / n) / 1, y - .5 + h * k / n, z + [-1, -1, 1, 1][i] * (b + (t_ - b) * k / n)); g = lambda p, q, co, e=.09: M.tubo(p, q, e, e, 3, 'liso', co, 1)
    for k in range(n):
        for i in range(4):
            j = (i + 1) % 4; g(f(k, i), f(k + 1, i), cor[k % 2], .11); g(f(k, i), f(k + 1, j), cor[k % 2], .05); g(f(k + 1, i), f(k + 1, j), cor[k % 2], .05)
    M.tubo((x, y + h - .6, z), (x, y + h + 7, z), .09, .03, 4, 'liso', cor[0], 1); M.luzes.append((x, y + h + .4, z, .6))
    for i in range(4):
        p = f(0, i); M.caixa(p[0], p[2], y - 1.5, y + .35, .9, .9, 0, 'marmore', PEDRA * .8, 1.2, 1)
    M.batidas.append([x, z, 1, 0, 3.1, 3.1, y - 2, y + 3])


def pedreira(L, H, E, info, t):
    """Pedreira de mármore: blocos cortados, guincho de madeira, barracão."""
    M, r = L.M, L.r; c = np.array([905.0, -205.0]); L.pontos['pedreira'] = [905.0, -190.0]; e = E['via_cava']; k = int(np.argmin(np.hypot(*(e['P'] - c).T))); est = [e['P'][q] for q in range(max(0, k - 16), min(len(e['P']), k + 17))]; feitos = []
    for q in range(120):
        a, d = r.uniform(0, 2 * math.pi), 42 * math.sqrt(r.uniform(.46, 1)); p = c + d * np.array([math.cos(a), math.sin(a)]); w, l, h = r.uniform(1.6, 3.2), r.uniform(1.2, 2.2), r.uniform(1.0, 1.9)
        if min(np.hypot(*(p - s)) for s in est) < 8.5 or p[0] < c[0] - 18 and abs(p[1] - c[1] - 10) < 17 or any(np.hypot(*(p - s)) < 4.6 for s in feitos) or len(feitos) >= 14:
            continue
        feitos.append(p); M.bloco = L.celula(p); g = r.choice([0, .1, -.08, 1.57]) + .3; y = t(*p); M.caixa(p[0], p[1], y - .6, y + h, w, l, g, 'marmore', np.array([1.12, 1.1, 1.06]), .8, 0); M.batidas.append([p[0], p[1], math.cos(g), math.sin(g), w / 2, l / 2, y - 2, y + h])
        if r.rand() < .45:
            M.caixa(p[0] + .1, p[1], y + h, y + h + 1.1, w * .8, l * .85, g + .12, 'marmore', np.array([1.08, 1.06, 1.02]), .8, 0)
    via = e['P']; g0 = np.array([905.0, -205.0]); NB = 84              # fila de blocos na beirada, onde o morro cai: quem derrapa não despenca
    for q in range(NB):
        a = 2 * math.pi * q / NB; v = np.array([math.cos(a), math.sin(a)]); p = g0 + v * 45; queda = t(*(g0 + v * 45)) - t(*(g0 + v * 57))
        if queda < 1.4 or np.hypot(*(via - p).T).min() < 7.2:
            continue
        w, l, h = r.uniform(2.5, 3.0), r.uniform(1.1, 1.5), r.uniform(.85, 1.15); g = a + math.pi / 2 + r.uniform(-.07, .07); y = t(*p); M.bloco = L.celula(p); M.caixa(p[0], p[1], y - .8, y + h, w, l, g, 'marmore', np.array([1.12, 1.1, 1.06]) * r.uniform(.93, 1.02), .8, 0); M.batidas.append([p[0], p[1], math.cos(g), math.sin(g), w / 2, l / 2, y - 2, y + h])
    p = c + np.array([-16, -20]); y = t(*p); M.bloco = L.celula(p); m = rgb('#a5774a'); top = (p[0], y + 15, p[1]); M.tubo((p[0], y - .5, p[1]), top, .28, .2, 7, 'madeira', m, 0); a = .9; pt = (p[0] + 13 * math.cos(a), y + 13.4, p[1] + 13 * math.sin(a)); M.tubo((p[0], y + 1.2, p[1]), pt, .2, .12, 6, 'madeira', m, 0); M.tubo(top, pt, .035, .035, 3, 'liso', FERRO, 1); M.tubo(pt, (pt[0], y + 5.4, pt[2]), .03, .03, 3, 'liso', FERRO, 1); M.caixa(pt[0], pt[2], y + 3.9, y + 5.3, 2.0, 1.4, .4, 'marmore', np.array([1.12, 1.1, 1.06]), .8, 0, fundo=True); M.batidas.append([p[0], p[1], 1, 0, .4, .4, y - 1, y + 10])
    for k in range(3):
        b = a + 2 + k * 1.2; q = p + 15 * np.array([math.cos(b), math.sin(b)]); M.tubo(top, (q[0], t(*q), q[1]), .025, .025, 3, 'liso', FERRO, 1)
    p = c + np.array([27, 15]); casa(M, p, unit2(c - p), 12, 6.5, t(*p) + .1, 1, dict(ESTILOS['campo'], loja=0), r, t(*p) - 1.5, telhado='duas', camada='tijolo', cor=BRANCO * .95)


def fazenda(L, c, E, t, r, nome, k):
    """Casa de fazenda voltada para a estrada, com caminho, celeiro, feno e ciprestes."""
    M = L.M; melhor = None
    for n, e in E.items():
        if e['cidade']:
            continue
        d = np.hypot(*(e['P'] - c).T); i = int(np.argmin(d))
        if melhor is None or d[i] < melhor[0]:
            melhor = (d[i], n, i)
    d, n, i = melhor; alvo = E[n]['P'][i]; v = unit2(alvo - c); u = np.array([v[1], -v[0]]); M.bloco = L.celula(c); y = t(*c) + .35; est = ESTILOS['campo']; w, p = r.uniform(12, 16), r.uniform(8.5, 10.5)
    casa(M, c, v, w, p, y, 2, est, r, y - 3.2, telhado='quatro' if r.rand() < .5 else 'duas', loja=False)
    if r.rand() < .6:                                               # torre-pombal
        q = c + u * (w / 2 + 2.2) - v * 1.2; torre_quadrada(M, q, math.atan2(u[1], u[0]), 4.4, y - 3, y + 9.6, 'pedra_solta', BRANCO * .97, 'telhado', 'fresta', r)
    else:
        q = c - u * (w / 2 + 3.4) - v * 1; casa(M, q, v, 6.8, 7.5, y - .1, 1, est, r, y - 3.2, telhado='duas', loja=False)
    s = 1 if r.rand() < .5 else -1; b = c - v * r.uniform(15, 20) + u * s * r.uniform(8, 15)
    if min(np.hypot(*(e['P'] - b).T).min() for e in E.values()) > 17 and abs(t(*b) - y) < 4 and k % 3 != 2:
        celeiro_pequeno(M, b, u * -s, t(*b), L)
    for q in range(r.randint(3, 7)):
        p = c + u * s * r.uniform(14, 26) + v * r.uniform(-6, 12)
        if min(np.hypot(*(e['P'] - p).T).min() for e in E.values()) > 9:
            M.bloco = L.celula(p); feno(M, p[0], p[1], t(*p), r.uniform(.7, .95), r.uniform(0, 3))
    a = c + v * (p_len(p) * 0 + 6.5); L.caminhos.append((a, alvo)); D = np.linalg.norm(alvo - a)
    for q in np.arange(5.5, D - 6, 6.0):                            # alameda até a estrada
        for z in (-1, 1):
            p = a + v * q + u * z * 3.6; L.plantas.append(('cipreste', p[0], p[1], r.uniform(.75, 1.05)))
    if r.rand() < .7:
        p = c - u * (w / 2 + 9) + v * 6; L.plantas.append(('pinheiro', p[0], p[1], 1.0))
    p = c + v * 11 - u * 6; poco(M, p, t(*p)); L.fazendas.append((nome, c, a, alvo, n, i)); L.reserva.append(Point(c).buffer(19)); M.luzes.append((c[0] + v[0] * (p_len(p) * 0 + 6), y + 3.0, c[1] + v[1] * 6, .8))


def p_len(p):
    return float(np.linalg.norm(p))


def celeiro_pequeno(M, c, n, y, L):
    w, d = 8.5, 13; n = unit2(n); u = np.array([n[1], -n[0]]); M.bloco = L.celula(c); he = y + 4.2; hc = he + w / 2 * .48; q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]
    for i in range(4):
        P = M.parede(q[i], q[(i + 1) % 4], y - 2.5, he, 'pedra_solta', BRANCO * .96, .5, topo=hc if i % 2 == 0 else None)
        if i % 2 == 0:
            P.vao(w / 2, y - .05, 'portao', w=3.6, h=3.4, prio=0)
        else:
            for s in np.arange(2.2, d - 1, 3.6):
                P.vao(s, y + 2.2, 'fresta', prio=0)
    duas_aguas(M, c, n, -u, d, w, he, .5, 'telha_velha', BRANCO * .96, .48, g=.35); M.batidas.append([c[0], c[1], u[0], u[1], w / 2, d / 2, y - 3, he])


def poco(M, p, y):
    M.tubo((p[0], y - .6, p[1]), (p[0], y + .8, p[1]), .95, .9, 10, 'pedra_solta', BRANCO, 1); M.tubo((p[0], y + .3, p[1]), (p[0], y + .34, p[1]), .7, .7, 10, 'liso', rgb('#22282a'), 1, True); n = 10
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n; f = lambda q, a, h: (p[0] + math.sin(a) * q, y + h, p[1] + math.cos(a) * q); M.quad(f(.9, a0, .8), f(.9, a1, .8), f(.66, a1, .8), f(.66, a0, .8), 'marmore', PEDRA, 1.5, 1); M.quad(f(.66, a1, .3), f(.66, a0, .3), f(.66, a0, .8), f(.66, a1, .8), 'pedra_solta', BRANCO * .6, 1.5, 1)
    for s in (-.8, .8):
        M.caixa(p[0] + s, p[1], y + .7, y + 2.3, .12, .12, 0, 'madeira', MAD, 1.5, 2)
    M.caixa(p[0], p[1], y + 2.2, y + 2.32, 1.9, .14, 0, 'madeira', MAD, 1.5, 2); M.batidas.append([p[0], p[1], 1, 0, .85, .85, y - 1, y + 1.2])


def capelinha(M, L, p, n, y):
    """Edícula de beira de estrada: nicho com telhadinho."""
    n = unit2(n); u = np.array([n[1], -n[0]]); a = math.atan2(u[1], u[0]); M.bloco = L.celula(p); M.caixa(p[0], p[1], y - .8, y + 1.0, 1.1, .9, a, 'pedra_solta', BRANCO, 1, 1); q = [p - u * .5 + n * .4, p + u * .5 + n * .4, p + u * .5 - n * .4, p - u * .5 - n * .4]
    for i in range(4):
        P = M.parede(q[i], q[(i + 1) % 4], y + 1.0, y + 2.3, 'reboco', rgb('#f1e4c8'), .6, 1, topo=y + 2.7 if i % 2 == 0 else None)
        if i == 0:
            P.vao(.5, y + 1.12, 'arco', w=.72, h=1.15, prio=1, acende=255)
    duas_aguas(M, p, n, -u, .9, 1.0, y + 2.3, .16, 'telha', BRANCO, .8, g=.12, solido=False, prio=1); cruz(M, p, u, y + 2.75, .45); M.batidas.append([p[0], p[1], u[0], u[1], .55, .45, y - 1, y + 2.6]); M.luzes.append((p[0] + n[0] * .7, y + 1.6, p[1] + n[1] * .7, .35))


def abadia(L, H, X, Z, D, inc, longe, info, t, r):
    """Ruína de abadia gótica sem telhado, no meio do pasto."""
    M = L.M; ok = (D > 24) & (D < 70) & (inc < .11) & (longe > 60) & (info['d'] > 120) & (info['dr'] > 60) & (H < 130) & (info['serra'] < .4) & (Z < 330)
    for f in L.fazendas:
        ok &= np.hypot(X - f[1][0], Z - f[1][1]) > 120
    v = np.where(ok, -np.hypot(X - 330, Z + 120) - 900 * inc, -1e9); i, j = np.unravel_index(np.argmax(v), v.shape); c = np.array([X[i, j], Z[i, j]]); n = unit2(np.array([.35, 1])); u = np.array([n[1], -n[0]]); y = t(*c) + .1; M.bloco = L.celula(c); cam, cor = 'pedra_clara', BRANCO * .96; w, d, h = 11.0, 34.0, 10.5; q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]; L.pontos['abadia'] = [float(x) for x in c + n * (d / 2 + 14)]; L.abadia = c
    for i in (1, 3):                                                # paredes laterais: pilares com janelas ogivais vazadas, topo quebrado
        a, b = q[i], q[(i + 1) % 4]; s = unit2(b - a); m = np.array([-s[1], s[0]]); nb = 7; dx = d / nb
        for k in range(nb):
            hh = h * r.uniform(.45, 1.0) if r.rand() < .5 else h; p0 = a + s * dx * k
            for lado in (1, -1):
                o = 0 if lado == 1 else -.9; A, B = (p0 + m * o, p0 + s * dx + m * o) if lado == 1 else (p0 + s * dx + m * o, p0 + m * o); P = M.parede(A, B, y - 1.5, y + hh, cam, cor, .5, desenha=False); jw, j0, j1 = 1.5, 3.0, min(hh - 1.2, 7.8); z = CAMADAS[cam]
                if j1 < j0 + 1.5:
                    P.faixa(0, dx, y - 1.5, y + hh, 0, cam, cor, 0); continue
                c_ = dx / 2; P.faixa(0, c_ - jw / 2, y - 1.5, y + hh, 0, cam, cor, 0); P.faixa(c_ + jw / 2, dx, y - 1.5, y + hh, 0, cam, cor, 0); P.faixa(c_ - jw / 2, c_ + jw / 2, y - 1.5, y + j0, 0, cam, cor, 0)
                for q_ in ([(c_ - jw / 2, y + j1), (c_, y + j1 + 1.1), (c_, y + hh), (c_ - jw / 2, y + hh)], [(c_, y + j1 + 1.1), (c_ + jw / 2, y + j1), (c_ + jw / 2, y + hh), (c_, y + hh)]):
                    M.poli([P.p(*k_) for k_ in q_], [[k_[0] / z, k_[1] / z] for k_ in q_], cor, P.ca, [P.st(*k_) for k_ in q_], IND[cam], 0)
                if lado == 1:
                    for s0, sg in ((c_ - jw / 2, 1), (c_ + jw / 2, -1)):
                        q_ = [P.p(s0, y + j0, -.9), P.p(s0, y + j0, 0), P.p(s0, y + j1, 0), P.p(s0, y + j1, -.9)]; M.quad(*(q_ if sg == 1 else [q_[1], q_[0], q_[3], q_[2]]), cam, cor * .85, 1, 0)
                    P2 = P; T = [P.p(0, y + hh, 0), P.p(dx, y + hh, 0), P.p(dx, y + hh, -.9), P.p(0, y + hh, -.9)]; M.quad(*T, cam, cor * 1.05, 1, 0)
            pc = p0 + m * .5; M.caixa(pc[0], pc[1], y - 1.5, y + hh * .82, .9, 1.1, math.atan2(s[1], s[0]), cam, cor, .8, 0); mm = p0 + s * dx / 2 - m * .45; M.solidos.append(('caixa', mm[0], mm[1], s[0], s[1], dx / 2, .4, y + hh, y + hh))
        mm = (a + b) / 2 - m * .45; M.batidas.append([mm[0], mm[1], s[0], s[1], d / 2, .5, y - 2, y + 5])
    for i, hh in ((0, 12.5), (2, 13.5)):                             # fachada com o portal vazio e a parede do altar
        a, b = q[i], q[(i + 1) % 4]; s = unit2(b - a); m = np.array([-s[1], s[0]])
        for lado in (1, -1):
            A, B = (a, b) if lado == 1 else (b - m * .9, a - m * .9); P = M.parede(A, B, y - 1.5, y + 9, cam, cor, .5, desenha=False, topo=y + hh); pw = 3.0 if i == 0 else .0; z = CAMADAS[cam]; ph = 4.6
            pol = [[(0, y - 1.5), ((w - pw) / 2, y - 1.5), ((w - pw) / 2, y + ph), (w / 2, y + ph + 1.8), (w / 2, y + hh), (0, y + 9)], [(w / 2, y + ph + 1.8), ((w + pw) / 2, y + ph), ((w + pw) / 2, y - 1.5), (w, y - 1.5), (w, y + 9), (w / 2, y + hh)]] if pw else [[(0, y - 1.5), (w, y - 1.5), (w, y + 9), (w / 2, y + hh), (0, y + 9)]]
            for q_ in pol:
                tr = [(0, 1, 2), (0, 2, 5), (2, 3, 5), (3, 4, 5)] if q_ is pol[0] and pw else [(3, 4, 2), (2, 4, 1), (1, 4, 0), (4, 5, 0)] if pw else None; M.poli([P.p(*k_) for k_ in q_], [[k_[0] / z, k_[1] / z] for k_ in q_], cor, P.ca, [P.st(*k_) for k_ in q_], IND[cam], 0, tri=tr)
            if i == 2 and lado == 1:
                for s_, wy in ((w * .3, 2.6), (w * .5, 2.6), (w * .7, 2.6)):
                    P.vao(s_, y + wy, 'arco', w=1.2, h=3.6, prio=0)
        if i == 0:
            for a_, k_ in ((0, (w - 3) / 2), ((w + 3) / 2, w)):
                mm = a + s * (a_ + k_) / 2 - m * .45; M.batidas.append([mm[0], mm[1], s[0], s[1], (k_ - a_) / 2, .5, y - 2, y + 6])
        else:
            mm = (a + b) / 2 - m * .45; M.batidas.append([mm[0], mm[1], s[0], s[1], w / 2, .5, y - 2, y + 6])
    for k in range(9):                                              # pedras caídas
        p = c + u * r.uniform(-9, 9) + n * r.uniform(-20, 20)
        if abs((p - c) @ u) > 6.6:
            M.caixa(p[0], p[1], t(*p) - .3, t(*p) + r.uniform(.3, .8), r.uniform(.7, 1.6), r.uniform(.6, 1.1), r.uniform(0, 3), cam, cor * .95, 1.2, 1)
    L.reserva.append(Point(c).buffer(24))


def muros_estrada(L, H, E, info, t, r):
    """Mureta de pedra do lado do barranco e nas estradas da costa."""
    M = L.M; L.paracarros = []; todas = [(n, faixa(e['P'], e['hw'] + .3, e['fecha'])) for n, e in E.items()]
    for n, e in E.items():
        if e['cidade'] or n in ('via_cava', 'via_colli', 'strada_bianca'):
            continue
        P, N = e['P'], e['n']; m = len(P)
        for s in (-1, 1):
            fora = np.stack([le_varios(H, P + N * s * (e['hw'] + k)) for k in (9, 13, 18)]).min(0); queda = e['y'] - fora; precisa = queda > (3.6 if e['classe'] != 'bianca' else 7.0); precisa &= ~nd.binary_dilation(e['ponte'], iterations=1); precisa = nd.binary_opening(nd.binary_closing(np.pad(precisa, 6), iterations=4)[6:-6], iterations=3); precisa[:3] = precisa[-3:] = False; rot, q = nd.label(precisa)
            for k in range(1, q + 1):
                i = np.nonzero(rot == k)[0]; Q = P[i] + N[i] * s * (e['hw'] + 1.15); lin = LineString(Q)
                for o, pol in todas:
                    if o != n:
                        lin = lin.difference(pol.buffer(1.6)) if lin.intersects(pol.buffer(1.6)) else lin
                for g in getattr(lin, 'geoms', [lin]):
                    if g.length < 14:
                        continue
                    W = reamostra(np.array(g.coords), 6.0)
                    for a in range(0, len(W) - 1, 14):               # blocos de até 84 m, para o corte por distância
                        V = W[a:a + 15]
                        if len(V) > 1:
                            M.bloco = L.celula(V[len(V) // 2]); muro(M, V, .72, .42, lambda x, z: float(np.interp(np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - z)), np.arange(m), e['y'])) - .12, 'pedra_solta', BRANCO * .97, 0, .9, topo='laje', dens=1.1, antes=W[a - 1] if a else None, depois=W[a + 15] if a + 15 < len(W) else None)
            # marcos pintados nas curvas sem mureta
            K = np.abs(np.convolve(np.unwrap(np.arctan2(*np.gradient(P, axis=0).T[::-1])), [1, 0, -1], 'same')) / 8
            sinal = np.convolve(np.unwrap(np.arctan2(*np.gradient(P, axis=0).T[::-1])), [1, 0, -1], 'same')
            for i in range(6, m - 6, 2):
                if K[i] > 1 / 75 and np.sign(sinal[i]) == -s and not precisa[i] and not e['ponte'][max(0, i - 2):i + 3].any():
                    p = P[i] + N[i] * s * (e['hw'] + .9)
                    if all(o == n or not pol.buffer(1.2).contains(Point(p)) for o, pol in todas):
                        L.paracarros.append((p[0], t(*p), p[1], math.atan2(N[i][1], N[i][0])))


def telegrafo(E, H, r):
    """Postes de telégrafo com fios, ao lado das estradas do interior."""
    sai = []
    for n, s, a, b in (('via_vecchia', 1, 10, -14), ('via_mare', -1, 12, -10), ('litoranea_leste', -1, 14, -12), ('via_pace', 1, 8, -8), ('via_porto', 1, 6, -8)):
        e = E[n]; P = e['P']; L = []; m = len(P) + b
        for i in range(a, m, 9):
            p = P[i] + e['n'][i] * s * (e['hw'] + 4.2); D = min(perto_da_linha(np.array([[p[0]]]), np.array([[p[1]]]), f['P'])[0][0, 0] - f['hw'] for f in E.values())
            if D > 2.4 and not e['ponte'][i]:
                L.append((float(p[0]), float(le(H, *p)), float(p[1]), math.atan2(e['n'][i][1], e['n'][i][0])))
        sai.append(L)
    return sai
