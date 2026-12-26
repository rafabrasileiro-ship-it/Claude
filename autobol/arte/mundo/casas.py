# Peças de arquitetura: casas, igrejas, torres, castelo, muralha, palácio com arcada, sobrados do porto, fazendas, posto, barcos, pontes...
from malha import *  # noqa

ESTILOS = dict(
    lucera=dict(cores='#e3b873 #d99b5b #ead3a6 #cf8f62 #dcb58a #c9a27a #e6d3b1 #c77f58 #d9a86c', mat=dict(reboco=.70, reboco_gasto=.15, pedra_amarela=.15), andares=(2, 4), larg=(6.5, 10.5), loja=.45, jan='verde marrom verde', h=3.15, folga=.05, sacada=.22),
    castelletto=dict(cores='#e0c79a #d6b98c #cbb593 #e2cfae', mat=dict(pedra_amarela=.42, pedra_solta=.30, reboco_gasto=.28), andares=(2, 3), larg=(6, 9.5), loja=.16, jan='marrom', h=2.9, folga=.10, sacada=.05, arco=.35),
    fastello=dict(cores='#e0c08a #d8a878 #e6d6b8 #c98f6a', mat=dict(reboco_gasto=.34, reboco=.32, tijolo=.20, pedra_solta=.14), andares=(1, 2), larg=(7, 12), loja=.16, jan='marrom verde', h=3.0, folga=.38, sacada=0),
    villapace=dict(cores='#ecd9b0 #e3c494 #d9b28a #efe4cb', mat=dict(reboco=.5, pedra_amarela=.3, reboco_gasto=.2), andares=(2, 2), larg=(7, 11), loja=.15, jan='verde', h=3.0, folga=.30, sacada=.10),
    portino=dict(cores='#e3a33a #d9643a #ecc65c #c9523d #eab9a4 #dc8d8b #f1dba4 #c4cfae #e28050 #efe0c2 #cf7a62', mat=dict(reboco=.92, reboco_gasto=.08), andares=(3, 5), larg=(4.8, 7.2), loja=.36, jan='verde', h=2.95, folga=.02, sacada=.25),
    conca=dict(cores='#f6eddb #f3dcc6 #dfe8e6 #f7e6ba #ecccbd #fbf6ea #cfe0e2', mat=dict(reboco=1.0), andares=(2, 4), larg=(8, 13), loja=.38, jan='azul verde', h=3.1, folga=.14, sacada=.55),
    vecchia=dict(cores='#dcbd8d #cfa878 #e0cba2 #c99a72', mat=dict(pedra_amarela=.34, tijolo=.20, reboco_gasto=.22, reboco=.24), andares=(3, 4), larg=(5.8, 9), loja=.26, jan='marrom verde', h=3.05, folga=.03, sacada=.10, arco=.28),
    campo=dict(cores='#e6cb98 #dcb489 #e9d8b4', mat=dict(reboco_gasto=.4, pedra_solta=.3, reboco=.3), andares=(2, 2), larg=(10, 15), loja=0, jan='marrom verde', h=2.9, folga=1, sacada=0),
)
BRANCO, PEDRA, FERRO, MAD = np.array([1, 1, 1.]), rgb('#e6dcc6'), rgb('#3a3d40'), rgb('#a9886a')


def sorteia(r, d):
    k = list(d); p = np.array([d[i] for i in k], 'f8'); return k[r.choice(len(k), p=p / p.sum())]


def cor_parede(r, e, camada):
    c = rgb(r.choice(e['cores'].split())); c = np.clip(c * r.uniform(.94, 1.06), 0, 1)
    if camada in ('reboco', 'reboco_gasto'):
        return c
    return np.clip(np.array([1, 1, 1]) * r.uniform(.88, 1.08) * (1 + .10 * (c - c.mean())), 0, 1.2)


def duas_aguas(M, c, u, v, w, d, he, o, cam, cor, incl=.34, g=.12, dens=.7, solido=True, prio=0):
    """Telhado de duas águas com a cumeeira ao longo de u. Devolve a altura da cumeeira."""
    hc = he + d / 2 * incl; q = lambda a, b, y: (c[0] + u[0] * a + v[0] * b, y, c[1] + u[1] * a + v[1] * b); W = w / 2 + g; hb = he - o * incl; e = .14; dz = (M.rng.rand(), M.rng.rand())
    for s in (1, -1):
        A, B, C, D = q(-W * s, s * (d / 2 + o), hb + e), q(W * s, s * (d / 2 + o), hb + e), q(W * s, 0, hc + e), q(-W * s, 0, hc + e); ca = M.quad(A, B, C, D, cam, cor, dens, prio, desl=dz)
        a, b = q(-W * s, s * (d / 2 + o), hb), q(W * s, s * (d / 2 + o), hb); M.poli([a, b, B, A], [[0, 0], [2 * W / 2.6, 0], [2 * W / 2.6, .06], [0, .06]], np.asarray(cor) * .72, ca, [[0, 0], [1, 0], [1, .02], [0, .02]], IND[cam], prio)
        # forro do beiral, visto da rua
        x, y = q(-W * s, s * (d / 2 - .02), he - .02), q(W * s, s * (d / 2 - .02), he - .02); M.poli([x, y, b, a], [[0, 0], [2 * W / 1.5, 0], [2 * W / 1.5, .3], [0, .3]], MAD * .42, ca, [[0, 0], [1, 0], [1, .02], [0, .02]], IND['madeira'], 1)
    if solido:
        M.solidos.append(('caixa', c[0], c[1], u[0], u[1], w / 2 - .1, d / 2 - .1, he, hc))
    return hc


def quatro_aguas(M, c, u, v, w, d, he, o, cam, cor, incl=.34, dens=.7, solido=True, prio=0):
    """Telhado de quatro águas (w >= d)."""
    if d > w:
        return quatro_aguas(M, c, v, -np.asarray(u), d, w, he, o, cam, cor, incl, dens, solido, prio)
    hc = he + (d / 2) * incl; q = lambda a, b, y: np.array((c[0] + u[0] * a + v[0] * b, y, c[1] + u[1] * a + v[1] * b)); W, D = w / 2 + o, d / 2 + o; hb = he - o * incl; e = .14; k = w / 2 - d / 2; P = [q(-W, D, hb + e), q(W, D, hb + e), q(W, -D, hb + e), q(-W, -D, hb + e)]; R = [q(-k, 0, hc + e), q(k, 0, hc + e)]
    M.quad(P[0], P[1], R[1], R[0], cam, cor, dens, prio); M.quad(P[2], P[3], R[0], R[1], cam, cor, dens, prio); M.tri(P[1], P[2], R[1], cam, cor, dens, prio); M.tri(P[3], P[0], R[0], cam, cor, dens, prio)
    for i in range(4):
        A, B = P[i], P[(i + 1) % 4]; a, b = A - [0, e, 0], B - [0, e, 0]; ca = M.carta(a, b - a, [0, e, 0], 1.2); M.poli([a, b, B, A], [[0, 0], [np.linalg.norm(b - a) / 2.6, 0], [np.linalg.norm(b - a) / 2.6, .06], [0, .06]], np.asarray(cor) * .72, ca, [[0, 0], [1, 0], [1, 1], [0, 1]], IND[cam], prio)
        M.poli([b, a, a + (np.array(q(0, 0, hb)) - a) * .12 + [0, .1, 0], b + (np.array(q(0, 0, hb)) - b) * .12 + [0, .1, 0]], [[0, 0], [2, 0], [2, .3], [0, .3]], MAD * .42, ca, [[1, 0], [0, 0], [0, 0], [1, 0]], IND['madeira'], 1)
    if solido:
        M.solidos.append(('caixa', c[0], c[1], u[0], u[1], w / 2 - .1, d / 2 - .1, he, hc))
    return hc


def chamine(M, x, z, y0, y1, ang, cor):
    M.caixa(x, z, y0, y1, .62, .5, ang, 'reboco_gasto', cor, 1.0); M.caixa(x, z, y1, y1 + .1, .82, .7, ang, 'telha_velha', BRANCO, 1.2); M.caixa(x, z, y1 + .1, y1 + .34, .34, .3, ang, 'telha_velha', BRANCO * .8, 1.2)


def toldo(M, P, s, w, y, cor1, cor2):
    """Toldo listrado sobre a vitrine, preso logo abaixo do letreiro. y = altura do alto da loja (de onde sai a luz)."""
    n = max(4, int(w / .5) // 2 * 2 + 1); f = 1.10; h = y - .37; g = h - .34
    for i in range(n):
        a, b = s - w / 2 + w * i / n, s - w / 2 + w * (i + 1) / n; c = cor1 if i % 2 else cor2; q = [P.p(a, g, f), P.p(b, g, f), P.p(b, h, .12), P.p(a, h, .12)]
        M.poli(q, [[0, 0], [.1, 0], [.1, .3], [0, .3]], np.minimum(np.asarray(c) * 1.12, 1.2), P.ca, [P.st(a, y - 1), P.st(b, y - 1), P.st(b, y - .4), P.st(a, y - .4)], IND['liso'], 1); M.poli([P.p(a, g - .17, f), P.p(b, g - .17, f), P.p(b, g, f), P.p(a, g, f)], [[0, 0], [.1, 0], [.1, .05], [0, .05]], c, P.ca, [P.st(a, y - 1), P.st(b, y - 1), P.st(b, y - .8), P.st(a, y - .8)], IND['liso'], 1)
        M.poli([q[1], q[0], P.p(a, h - .02, .12), P.p(b, h - .02, .12)], [[0, 0], [.1, 0], [.1, .3], [0, .3]], np.asarray(c) * .5, P.ca, [P.st(b, y - 1), P.st(a, y - 1), P.st(a, y - .4), P.st(b, y - .4)], IND['liso'], 1)


def sacada(M, P, s, y, w=2.2, d=.85, pedra=PEDRA):
    P.caixa(s - w / 2, s + w / 2, y - .16, y, d, 'marmore', pedra, 1); u, n = P.u, P.n
    L = lambda a: (P.ca, [P.st(a - .4, y), P.st(a + .4, y), P.st(a + .4, y + 1), P.st(a - .4, y + 1)])
    M.peca(P.p(s, y, d - .04), u, n, 'corrimao', w, .98, luz=L(s)); M.peca(P.p(s - w / 2 + .03, y, d / 2), n, -u, 'corrimao', d - .1, .98, luz=L(s)); M.peca(P.p(s + w / 2 - .03, y, d / 2), -n, u, 'corrimao', d - .1, .98, luz=L(s))
    for k in (-1, 1):
        P.caixa(s + k * w * .36 - .07, s + k * w * .36 + .07, y - .42, y - .16, d * .55, 'marmore', pedra * .9, 2)


def fachada(M, P, e, yp, nand, hf, r, rua=True, tampa=lambda s, y: False, loja=None, sacadas=True):
    """Distribui portas, janelas, lojas e sacadas numa parede. yp = altura do piso térreo."""
    L = P.L; nc = max(1, int(round((L - .5) / r.uniform(2.55, 3.0)))); dx = L / nc; jan = r.choice(e['jan'].split()); arco = r.rand() < e.get('arco', 0); flor = r.choice(['flores_v', 'flores_r', 'flores_a']); tem_flor = r.rand() < .35
    if L < 1.9:
        return
    ini = 0
    if rua:
        ini = 1; ld = r.rand() < e['loja'] if loja is None else loja
        if ld and L >= 4.6:
            n = r.choice(['bar', 'padaria', 'barbeiro', 'alimentari', 'sarto']); w = PECA[n]['m'][0]; s = L / 2 if L < 7.4 else w / 2 + .5; P.vao(s, yp - .12, n, off=.06, acende=255, prio=0)
            if r.rand() < .62:
                a, b = [('#b23a2c', '#efe6d2'), ('#2f6a4a', '#efe6d2'), ('#2d5575', '#efe6d2'), ('#d08a2c', '#f3e6c6')][r.randint(4)]; toldo(M, P, s, w + .2, yp + 2.72, rgb(a), rgb(b))
            if L >= 7.4:
                P.vao(L - 1.35, yp - .12, r.choice(['porta_verde', 'porta_simples', 'porta_arco']), prio=0)
        else:
            k = r.randint(nc); tipo = r.choice(['porta_arco', 'porta_verde', 'porta_simples']) if r.rand() > .22 or L < 5 else r.choice(['portao', 'portao_verde'])
            for i in range(nc):
                s = dx * (i + .5)
                if i == k:
                    P.vao(min(max(s, 1.75 if tipo[:4] == 'port' and 'ao' in tipo else 1.0), L - (1.75 if 'ao' in tipo[4:] else 1.0)), yp - .12, tipo, prio=0)
                elif not ('portao' in tipo and abs(i - k) < 2):
                    P.vao(s, yp + 1.15, r.choice(['gradeada', 'jan_baixa', 'jan_baixav', 'gradeada']), prio=0)
    for a in range(ini, nand):
        y = yp + a * hf + .82; ult = a == nand - 1 and nand > 2 and r.rand() < .4
        for i in range(nc):
            s = dx * (i + .5); n = ('arco' if arco else r.choice(['jan_', 'jan_', 'jan_', 'fec_']) + jan) if not ult else ('jan_baixav' if jan == 'verde' else 'jan_baixa')
            if a == ini and not rua and r.rand() < .3 or tampa(s, y + .8):
                continue
            if n == 'jan_verde' and r.rand() < .12:
                n = 'jan_meia'
            if PECA[n]['m'][0] > dx - .05:
                n = n.replace('jan_', 'fec_') if n.replace('jan_', 'fec_') in PECA else 'gradeada'
            P.vao(s, y - .13, n, prio=0)
            if sacadas and rua and not ult and a == 1 and r.rand() < e['sacada'] and dx > 2.3:
                sacada(M, P, s, y - .02, min(2.3, dx - .15))
            elif tem_flor and rua and n[:4] in ('jan_', 'arco') and r.rand() < .7:
                M.peca(P.p(s, y - .16, .24), P.u, P.n, flor, 1.0, .5, luz=(P.ca, [P.st(s - .5, y), P.st(s + .5, y), P.st(s + .5, y + .4), P.st(s - .5, y + .4)]))


def casa(M, c, n, w, d, yp, nand, e, r, y0=None, vizinhos=None, loja=None, telhado=None, camada=None, cor=None, laterais=True):
    """Casa retangular: c = centro, n = para onde olha a frente, yp = altura do piso térreo. vizinhos(p, y) diz se ali já há outra casa."""
    n = np.asarray(n, 'f8') / np.linalg.norm(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); hf = e['h'] * r.uniform(.96, 1.05); he = yp + nand * hf + r.uniform(.1, .5); y0 = yp - .6 if y0 is None else y0; camada = camada or sorteia(r, e['mat']); cor = cor_parede(r, e, camada) if cor is None else cor
    q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]; o = r.uniform(.38, .55); incl = r.uniform(.30, .38); viz = vizinhos or (lambda p, y: False); dz = r.rand(2) * 3
    tipo = telhado or ('duas' if r.rand() < .72 or w < d else 'quatro'); hc = he + d / 2 * incl; tc = 'telha' if r.rand() < .62 else 'telha_velha'; tcor = BRANCO * r.uniform(.82, 1.08)
    for i in range(4):
        a, b = q[i], q[(i + 1) % 4]; L = np.linalg.norm(b - a); lado = i in (1, 3); g = lado and tipo == 'duas'; nn = np.array([-(b - a)[1], (b - a)[0]]) / L; bs = [tuple(a + (b - a) * t + nn * .9) for t in (.12, .5, .88)]
        if lado and all(viz(p, he - .3) for p in bs):
            continue
        P = M.parede(a, b, y0, he, camada, cor, topo=hc if g else None, beiral=None if lado and tipo == 'duas' else (o, he - o * incl), desl=dz)
        if i == 0:
            fachada(M, P, e, yp, nand, hf, r, True, loja=loja)
            P.caixa(0, L, he - .30, he - .12, .16, 'marmore', np.minimum(cor * .5 + PEDRA * .5, 1.05), 1, 'ftb')
            if nand > 1 and r.rand() < .6:
                P.caixa(0, L, yp + hf - .10, yp + hf + .04, .06, 'marmore', np.minimum(cor * .4 + PEDRA * .6, 1.05), 2, 'ftb')
            if camada.startswith('reboco') and r.rand() < .65:
                P.caixa(0, L, y0, yp + .62, .045, 'pedra_cinza' if r.rand() < .5 else 'marmore', np.array([.82, .78, .72]) * r.uniform(.8, 1), 2, 'ft')
        elif laterais:
            fachada(M, P, e, yp, nand, hf, r, False, tampa=lambda s, y, a=a, b=b, L=L, nn=nn: viz(tuple(a + (b - a) * s / L + nn * 1.3), y))
    if tipo == 'duas':
        duas_aguas(M, c, u, n, w, d, he, o, tc, tcor, incl, g=.05 if vizinhos else .28)
    elif tipo == 'quatro':
        quatro_aguas(M, c, u, n, w, d, he, o, tc, tcor, incl)
    else:                                                          # terraço
        M.quad(*[(p[0], he, p[1]) for p in q], 'laje', rgb('#d8c9ae'), .6); terraco(M, q, he, cor, camada); M.solidos.append(('caixa', c[0], c[1], u[0], u[1], w / 2 - .1, d / 2 - .1, he, he))
    if tipo != 'terraco':
        for k in range(r.randint(0, 3)):
            a, b = r.uniform(-w / 2 + .8, w / 2 - .8), r.uniform(-d * .32, d * .32); p = c + u * a + n * b; yt = he + (d / 2 - abs(b)) * incl; chamine(M, p[0], p[1], yt - .3, yt + r.uniform(.8, 1.4), math.atan2(u[1], u[0]), cor)
    M.batidas.append([c[0], c[1], u[0], u[1], w / 2, d / 2, y0, he]); return he


def terraco(M, q, y, cor, camada, h=.9, e=.22):
    """Mureta em volta de um terraço."""
    for i in range(4):
        a, b = np.asarray(q[i]), np.asarray(q[(i + 1) % 4]); m = (a + b) / 2; t = (b - a) / np.linalg.norm(b - a); nn = np.array([-t[1], t[0]]); m = m - nn * e / 2; M.caixa(m[0], m[1], y - .1, y + h, np.linalg.norm(b - a), e, math.atan2(t[1], t[0]), camada, cor, .6, 1)


def ameias(M, a, b, y, cam, cor, e=.5, passo=1.5, h=.95, w=.8, prio=1):
    """Dentes de muralha ao longo de um segmento."""
    a, b = np.asarray(a, 'f8'), np.asarray(b, 'f8'); L = np.linalg.norm(b - a); n = max(1, int(L / passo)); t = (b - a) / L
    for i in range(n):
        p = a + t * L * (i + .5) / n; M.caixa(p[0], p[1], y, y + h, w, e, math.atan2(t[1], t[0]), cam, cor, 1.2, prio)


def torre_quadrada(M, c, ang, l, y0, y1, cam, cor, topo='telhado', jan=None, r=None, ponta=1.0):
    """Torre alta: casa-torre medieval ou campanário simples."""
    u = np.array([math.cos(ang), math.sin(ang)]); n = np.array([-u[1], u[0]]); c = np.asarray(c, 'f8'); q = [c - u * l / 2 + n * l / 2, c + u * l / 2 + n * l / 2, c + u * l / 2 - n * l / 2, c - u * l / 2 - n * l / 2]; P = []
    for i in range(4):
        p = M.parede(q[i], q[(i + 1) % 4], y0, y1, cam, cor, .55); P.append(p)
        for y in np.arange(y0 + 5.5, y1 - 3, 5.2):
            if jan and (r is None or r.rand() < .6):
                p.vao(l / 2, y, jan, prio=0)
    if topo == 'telhado':
        quatro_aguas(M, c, u, n, l, l, y1, .4, 'telha', BRANCO, .42 * ponta)
    else:
        M.quad(*[(p[0], y1, p[1]) for p in q], 'laje', rgb('#cdbf a4'.replace(' ', '')), .8)
        for p in P:
            p.caixa(-.25, l + .25, y1 - .7, y1, .25, cam, np.asarray(cor) * .96, 1, 'fb')
        for i in range(4):
            a, b = q[i] + (q[i] - c) / l * .5, q[(i + 1) % 4] + (q[(i + 1) % 4] - c) / l * .5; ameias(M, a + (c - a) * .06, b + (c - b) * .06, y1, cam, cor, .35, 1.35, .9, .75)
        M.solidos.append(('caixa', c[0], c[1], u[0], u[1], l / 2 - .1, l / 2 - .1, y1, y1))
    M.batidas.append([c[0], c[1], u[0], u[1], l / 2, l / 2, y0, y1]); return P, q


def torre_redonda(M, c, raio, y0, y1, cam, cor, n=14, telha=False, dentes=True):
    c = np.asarray(c, 'f8'); M.tubo((c[0], y0, c[1]), (c[0], y1 - 1.1, c[1]), raio * 1.06, raio, n, cam, cor, 0); M.tubo((c[0], y1 - 1.75, c[1]), (c[0], y1 - 1.1, c[1]), raio * 1.0, raio * 1.1, n, cam, np.asarray(cor) * .72, 0); M.tubo((c[0], y1 - 1.1, c[1]), (c[0], y1, c[1]), raio * 1.1, raio * 1.1, n, cam, np.asarray(cor) * .97, 0, tampa=not telha); M.solidos.append(('disco', c[0], c[1], raio * .97, y1)); M.batidas.append([c[0], c[1], 1, 0, raio * .86, raio * .86, y0, y1]); M.batidas.append([c[0], c[1], .7071, .7071, raio * .86, raio * .86, y0, y1])
    if telha:
        M.tubo((c[0], y1 - .05, c[1]), (c[0], y1 + raio * 1.25, c[1]), raio * 1.28, 0, n, 'telha', BRANCO, 0)
    elif dentes:
        for k in range(n):
            a = 2 * math.pi * (k + .5) / n; M.caixa(c[0] + math.cos(a) * raio * 1.02, c[1] + math.sin(a) * raio * 1.02, y1, y1 + 1.0, .95, .42, a + math.pi / 2, cam, cor, 1.2, 1)


def arcada(M, P, s0, s1, y, h, vaos, prof, cor, cam='marmore', fundo=None):
    """Arcos de verdade na frente de uma parede recuada. P é o plano da frente; o fundo fica prof metros para trás."""
    dx = (s1 - s0) / vaos; pw = .55; r = (dx - pw) / 2; ym = y + h - r - .45; m = CAMADAS[cam]
    for i in range(vaos + 1):
        s = s0 + dx * i; a, b = max(s0, s - pw / 2), min(s1, s + pw / 2); P.faixa(a, b, y, ym, 0, cam, cor, 0)
        for k, x in ((1, a), (-1, b)):                              # lados do pilar
            q = [P.p(x, y, -pw), P.p(x, y, 0), P.p(x, ym, 0), P.p(x, ym, -pw)]; M.poli(q if k == 1 else [q[1], q[0], q[3], q[2]], [[0, 0], [pw / m, 0], [pw / m, h / m], [0, h / m]], np.asarray(cor) * .82, P.ca, [P.st(x, y), P.st(x, y), P.st(x, ym), P.st(x, ym)], IND[cam], 0)
        P.caixa(a - .05, b + .05, ym - .16, ym, .05, cam, np.asarray(cor) * 1.04, 1, 'ftb')
    for i in range(vaos):
        c = s0 + dx * (i + .5); N = 8; pt = [(c + r * math.cos(math.pi * k / N), ym + r * math.sin(math.pi * k / N)) for k in range(N + 1)]; T = y + h
        for k in range(N):
            (xa, ya), (xb, yb) = pt[k], pt[k + 1]; q = [(xb, yb), (xa, ya), (xa, T), (xb, T)]; M.poli([P.p(*z) for z in q], [[z[0] / m, z[1] / m] for z in q], cor, P.ca, [P.st(*z) for z in q], IND[cam], 0)
            M.poli([P.p(xa, ya, 0), P.p(xb, yb, 0), P.p(xb, yb, -pw), P.p(xa, ya, -pw)], [[0, 0], [.1, 0], [.1, .2], [0, .2]], np.asarray(cor) * .7, P.ca, [P.st(xa, ya), P.st(xb, yb), P.st(xb, yb), P.st(xa, ya)], IND[cam], 1)
        for a, b in ((s0 + dx * i, c - r), (c + r, s0 + dx * (i + 1))):
            P.faixa(a, b, ym, T, 0, cam, cor, 0)
    q = [P.p(s0, y + h, 0), P.p(s1, y + h, 0), P.p(s1, y + h, -prof), P.p(s0, y + h, -prof)]; M.poli([q[3], q[2], q[1], q[0]], [[0, 0], [4, 0], [4, 1], [0, 1]], np.asarray(cor) * .42, P.ca, [P.st(s0, y + h), P.st(s1, y + h), P.st(s1, y), P.st(s0, y)], IND['reboco'], 0)
    a, b = P.p(s0, 0, -prof)[[0, 2]], P.p(s1, 0, -prof)[[0, 2]]; F = M.parede(a, b, y - .3, y + h, 'reboco', np.asarray(fundo if fundo is not None else cor) * .62, .8)
    for i in range(vaos):
        F.vao(dx * (i + .5), y - .1, ['bar', 'porta_verde', 'alimentari', 'porta_arco', 'padaria', 'sarto'][(i * 5 + vaos) % 6], w=min(dx - .4, PECA['bar']['m'][0]) if i % 2 == 0 else None, prio=0, cor=np.asarray(cor) * .6, acende=255)
    for x, k in ((s0, 1), (s1, -1)):                                # laterais fechadas
        q = [P.p(x, y - .3, -prof), P.p(x, y - .3, 0), P.p(x, y + h, 0), P.p(x, y + h, -prof)]; M.poli(q if k == 1 else [q[1], q[0], q[3], q[2]], [[0, 0], [prof / 4, 0], [prof / 4, h / 4], [0, h / 4]], np.asarray(cor) * .8, P.ca, [P.st(x, y)] * 2 + [P.st(x, y + h)] * 2, IND['reboco'], 0)


def palazzo(M, c, n, w, d, yp, r, cor, nand=3, vaos=6, relogio=True, cam='reboco'):
    """Palácio da praça: arcada no térreo, janelas nobres, cornija e torre do relógio."""
    n = np.asarray(n, 'f8') / np.linalg.norm(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); hf = 4.1; he = yp + 4.6 + (nand - 1) * hf; q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]; prof = 3.4
    P = M.parede(q[0], q[1], yp + 4.6, he, cam, cor, .4, beiral=(.7, he)); G = M.parede(q[0], q[1], yp, yp + 4.6, cam, cor, .4, desenha=False); arcada(M, G, 0, w, yp, 4.6, vaos, prof, PEDRA * .97)
    for i in range(1, 4):
        W = M.parede(q[i], q[(i + 1) % 4], yp - .8, he, cam, cor, .5)
        for a in range(nand):
            for s in np.arange(2.0, W.L - 1.2, 3.1):
                W.vao(s, yp + (.9 if a == 0 else 4.6 + (a - 1) * hf + .9), 'gradeada' if a == 0 else 'fec_verde' if r.rand() < .5 else 'jan_verde', prio=0)
    dx = w / vaos
    for a in range(nand - 1):
        y = yp + 4.6 + a * hf; P.caixa(0, w, y - .12, y + .12, .16, 'marmore', PEDRA, 1)
        for i in range(vaos):
            P.vao(dx * (i + .5), y + .75, 'bifora' if a == 0 else 'arco', prio=0)
    P.caixa(0, w, he - .55, he - .2, .22, 'marmore', PEDRA, 1); P.caixa(0, w, he - .2, he + .1, .55, 'marmore', PEDRA, 1); sacada(M, P, w / 2, yp + 4.72, 3.6, 1.1)
    quatro_aguas(M, c, u, n, w, d, he + .1, .55, 'telha', BRANCO, .3); M.batidas.append([c[0] - n[0] * prof / 2, c[1] - n[1] * prof / 2, u[0], u[1], w / 2, (d - prof) / 2, yp - 1, he])
    for i in range(vaos + 1):
        p = c + u * (-w / 2 + dx * i) + n * (d / 2 - .28); M.batidas.append([p[0], p[1], u[0], u[1], .3, .3, yp - 1, yp + 4])
    if relogio:
        t = c - n * 1.0; ty = he + 9.5; torre_quadrada(M, t, math.atan2(u[1], u[0]), 3.6, he - 1, ty, cam, cor, 'telhado', None); T = c - n * 1.0 + n * 1.8
        for k in range(4):
            nn = [n, u, -n, -u][k]; uu = np.array([nn[1], -nn[0]]); p = t + nn * 1.84; relog(M, p, uu, nn, ty - 2.0, 1.15)


def relog(M, p, u, n, y, raio):
    """Mostrador de relógio: disco claro e ponteiros."""
    U, Y = np.array([u[0], 0, u[1]]), np.array([0, 1., 0]); C = np.array([p[0], y, p[1]]); N = np.array([n[0], 0, n[1]])
    for rr, cor, off in ((raio, PEDRA * .55, 0), (raio * .88, np.array([1, .97, .88]), .03)):
        pt = [C + N * off + (U * math.cos(a) + Y * math.sin(a)) * rr for a in np.linspace(0, 2 * math.pi, 17)[:-1]]; ca = M.carta(C - U * rr - Y * rr, U * 2 * rr, Y * 2 * rr, .8, N=N); M.poli(pt, [[.1, .1]] * 16, cor, ca, [[.5 + .5 * math.cos(a), .5 + .5 * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 17)[:-1]], IND['liso'], 0)
    for ang, l, w in ((60, .50, .07), (-20 + 90 + 20, .75, .05)):
        a = math.radians(ang); D = U * math.cos(a) + Y * math.sin(a); S = np.cross(N, D); b = C + N * .06; ca = M.carta(b, U * .1, Y * .1, 1, N=N); M.poli([b - S * w * raio, b + D * l * raio - S * w * raio * .4, b + D * l * raio + S * w * raio * .4, b + S * w * raio], [[0, 0]] * 4, rgb('#1d1a18'), ca, [[0, 0], [1, 0], [1, 1], [0, 1]], IND['liso'], 0)


def igreja(M, c, n, w, d, yp, r, cor, cam='reboco', torre=26, lado=1, fachada_cam='marmore', solta=False):
    """Igreja de uma nave: fachada de pedra com frontão e rosácea, abside e campanário."""
    n = np.asarray(n, 'f8') / np.linalg.norm(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); he = yp + w * .82; inc = .62; hc = he + w / 2 * inc; q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]
    P = M.parede(q[0], q[1], yp - .8, he, fachada_cam, PEDRA * .98, .4, topo=hc + .25); P.vao(w / 2, yp - .1, 'porta_igreja', prio=0, cor=PEDRA)
    for s in (.2, .8):
        P.vao(w * s, yp + 2.6, 'arco', prio=0, cor=PEDRA)
    for s in (0, w * .36, w * .64 - .0, w - .5):
        P.caixa(s, s + .5, yp - .8, he + .1, .14, 'marmore', PEDRA, 1, 'fl')
    P.caixa(-.1, w + .1, he - .1, he + .22, .3, 'marmore', PEDRA, 1); C = P.p(w / 2, he - 1.7 + .2, .05); U, Y, N = np.array([u[0], 0, u[1]]), np.array([0, 1., 0]), np.array([n[0], 0, n[1]])
    for rr, co, off in ((1.25, PEDRA * .8, .02), (1.0, rgb('#28343c'), .05)):                         # rosácea
        a = np.linspace(0, 2 * math.pi, 19)[:-1]; M.poli([C + N * off + (U * math.cos(t) + Y * math.sin(t)) * rr for t in a], [[.2, .2]] * 18, co, P.ca, [P.st(w / 2, he - 1.5)] * 18, IND['liso'], 0)
    for k in range(8):
        a = math.pi * k / 8; D = (U * math.cos(a) + Y * math.sin(a)); S = np.cross(N, D) * .045; b = C + N * .08; M.poli([b - D - S, b + D - S, b + D + S, b - D + S], [[.2, .2]] * 4, PEDRA * .9, P.ca, [P.st(w / 2, he - 1.5)] * 4, IND['liso'], 1)
    for i in (1, 3):
        W = M.parede(q[i], q[(i + 1) % 4], yp - .8, he, cam, cor, .5, beiral=(.45, he - .2))
        for s in np.arange(d * .16, d * .95, d * .21):
            W.vao(s, yp + he * 0 + w * .34, 'arco', prio=0); W.caixa(s + d * .105 - .3, s + d * .105 + .3, yp - .8, he - .8, .45, cam, cor, 1, 'ftl')
    M.parede(q[2], q[3], yp - .8, he, cam, cor, .5, topo=hc); duas_aguas(M, c - n * .15, n, -u, d - .3, w, he, .45, 'telha', BRANCO, inc, g=.05)
    ab = c - n * d / 2; M.tubo((ab[0], yp - .8, ab[1]), (ab[0], he * .86 + yp * .14, ab[1]), w * .36, w * .36, 12, cam, cor, 0); M.tubo((ab[0], he * .86 + yp * .14, ab[1]), (ab[0], he * .86 + yp * .14 + w * .2, ab[1]), w * .40, 0, 12, 'telha', BRANCO, 0); M.solidos.append(('disco', ab[0], ab[1], w * .35, he * .86 + yp * .14))
    M.batidas.append([c[0] - n[0] * w * .15, c[1] - n[1] * w * .15, u[0], u[1], w / 2, d / 2 + w * .15, yp - 1, he]); cruz(M, q[0] * .5 + q[1] * .5, u, hc + .3, 1.5)
    if torre:
        l = 4.4 if torre < 30 else 5.4; t = c + u * lado * (w / 2 + l / 2 + (1.5 if solta else 0)) + n * (d / 2 - l / 2 - (1.0 if not solta else 0)); campanario(M, t, math.atan2(u[1], u[0]), l, yp - .8, yp + torre, cam if cam != 'reboco' else 'tijolo', BRANCO if cam == 'reboco' else cor)
    return he


def cruz(M, p, u, y, h):
    a = math.atan2(u[1], u[0]); M.caixa(p[0], p[1], y - .2, y + h, .09, .09, a, 'liso', FERRO, 2, 1); M.caixa(p[0], p[1], y + h * .62, y + h * .72, h * .5, .09, a, 'liso', FERRO, 2, 1)


def campanario(M, c, ang, l, y0, y1, cam, cor):
    """Campanário: fuste, cornijas, campanário aberto em arcos e pirâmide de telha."""
    c = np.asarray(c, 'f8'); hs = y1 - l * 1.5; P, q = torre_quadrada(M, c, ang, l, y0, hs, cam, cor, 'nada_', None); u = np.array([math.cos(ang), math.sin(ang)]); n = np.array([-u[1], u[0]]); M.solidos.append(('caixa', c[0], c[1], u[0], u[1], l / 2 - .1, l / 2 - .1, y1, y1 + l * .5))
    for p in P:
        p.caixa(-.22, l + .22, hs - .3, hs, .22, 'marmore', PEDRA, 1); p.caixa(-.12, l + .12, (y0 + hs) * .5, (y0 + hs) * .5 + .25, .12, 'marmore', PEDRA, 1); p.vao(l / 2, hs - 5, 'fresta', prio=0); p.vao(l / 2, y0 + 4, 'fresta', prio=0)
    e = .8
    for i in range(4):
        p = q[i] + (c - q[i]) / np.linalg.norm(c - q[i]) * e * .7071; M.caixa(p[0], p[1], hs, y1 - .1, e, e, ang, cam, cor, .8, 0)
        a, b = q[i], q[(i + 1) % 4]; W = M.parede(a, b, hs, y1, cam, cor, .7, desenha=False); r = (l - 2 * e) / 2; ym = y1 - .9 - r; m = CAMADAS[cam]
        for k in range(8):
            t0, t1 = math.pi * k / 8, math.pi * (k + 1) / 8; z = [(l / 2 + r * math.cos(t1), ym + r * math.sin(t1)), (l / 2 + r * math.cos(t0), ym + r * math.sin(t0)), (l / 2 + r * math.cos(t0), y1), (l / 2 + r * math.cos(t1), y1)]; M.poli([W.p(*v) for v in z], [[v[0] / m, v[1] / m] for v in z], cor, W.ca, [W.st(*v) for v in z], IND[cam], 0); z = z[::-1]; M.poli([W.p(*v, -e) for v in z], [[v[0] / m, v[1] / m] for v in z], np.asarray(cor) * .5, W.ca, [W.st(*v) for v in z], IND[cam], 1)
        W.caixa(-.25, l + .25, y1 - .2, y1 + .08, .25, 'marmore', PEDRA, 1)
    M.tubo((c[0], hs + 1.6, c[1]), (c[0], hs + 2.7, c[1]), .62, .34, 10, 'liso', rgb('#7d6a3c'), 1, tampa=True); quatro_aguas(M, c, u, n, l, l, y1 + .08, .35, 'telha', BRANCO, 1.05, solido=False); cruz(M, c, u, y1 + l * .55 + .2, 1.6)


def poste(M, x, z, y, ang=0, h=4.3, braco=False):
    """Lampião de ferro. Entra na lista de luzes da noite."""
    M.tubo((x, y - .1, z), (x, y + .75, z), .16, .10, 6, 'liso', FERRO, 1); M.tubo((x, y + .7, z), (x, y + h - .5, z), .065, .045, 5, 'liso', FERRO, 1); u = np.array([math.cos(ang), math.sin(ang)]); X, Z = (x + u[0] * .9, z + u[1] * .9) if braco else (x, z)
    if braco:
        M.caixa((x + X) / 2, (z + Z) / 2, y + h - .52, y + h - .44, 1.0, .06, ang, 'liso', FERRO, 2, 1, fundo=True)
    yy = y + h - (.95 if braco else .5); M.tubo((X, yy, Z), (X, yy + .42, Z), .13, .2, 6, 'liso', np.array([1.25, 1.12, .8]), 1); M.tubo((X, yy + .42, Z), (X, yy + .62, Z), .25, .02, 6, 'liso', FERRO, 1); M.luzes.append((X, yy + .2, Z, 1.0)); M.batidas.append([x, z, 1, 0, .14, .14, y - 1, y + h])


def muro(M, P, h, e, chao, cam, cor, prio=0, fundo=.6, topo=None, colide=True, dens=.7, solido=False, antes=None, depois=None):
    """Muro baixo seguindo uma linha de pontos; acompanha o terreno. chao(x, z) = altura. antes, depois: pontos vizinhos, quando o muro continua em outro bloco."""
    P = np.asarray(P, 'f8'); U = [unit2(b - a) for a, b in zip(P, P[1:])]; Q = []; U_ = [U[0] if antes is None else unit2(P[0] - antes)] + U + [U[-1] if depois is None else unit2(depois - P[-1])]      # cantos em meia-esquadria: nas curvas não abre fresta entre um pedaço e outro
    for k in range(len(P)):
        u, v = U_[k], U_[k + 1]; m = u + v; m = unit2(m) if m @ m > .2 else v; m = np.array([-m[1], m[0]]); Q.append(m * e / 2 / max(.6, m @ np.array([-u[1], u[0]])))
    for a, b, qa, qb in zip(P, P[1:], Q, Q[1:]):
        L = np.linalg.norm(b - a); t = (b - a) / max(L, 1e-9); n = np.array([-t[1], t[0]]); ya, yb = chao(*a), chao(*b); m = CAMADAS[cam]
        for s in (1, -1):
            A, B = (a + qa * s, b + qb * s) if s == 1 else (b + qb * s, a + qa * s); yA, yB = (ya, yb) if s == 1 else (yb, ya); M.quad((A[0], yA - fundo, A[1]), (B[0], yB - fundo, B[1]), (B[0], yB + h, B[1]), (A[0], yA + h, A[1]), cam, cor, dens, prio)
        p, q, r_, s_ = a + qa, b + qb, b - qb, a - qa; M.quad((p[0], ya + h, p[1]), (q[0], yb + h, q[1]), (r_[0], yb + h, r_[1]), (s_[0], ya + h, s_[1]), topo or cam, np.minimum(np.asarray(cor) * 1.05, 1.2), dens * 1.4, prio)
        if colide:
            c = (a + b) / 2; M.batidas.append([c[0], c[1], t[0], t[1], L / 2 + .05, e / 2, min(ya, yb) - 1, max(ya, yb) + h])
        if solido:
            c = (a + b) / 2; M.solidos.append(('caixa', c[0], c[1], t[0], t[1], L / 2, e / 2, (ya + yb) / 2 + h, (ya + yb) / 2 + h))


def muralha(M, a, b, y0a, y0b, h, cam, cor, e=2.2, fundo=2.0, dentes=True):
    """Pano de muralha com caminho em cima e ameias do lado de fora (n para fora = esquerda de a->b vista de cima...)."""
    a, b = np.asarray(a, 'f8'), np.asarray(b, 'f8'); L = np.linalg.norm(b - a); t = (b - a) / L; n = np.array([-t[1], t[0]]); y = max(y0a, y0b) + h; c = (a + b) / 2
    for s in (1, -1):
        A, B = (a + n * e / 2, b + n * e / 2) if s == 1 else (b - n * e / 2, a - n * e / 2); M.parede(A, B, min(y0a, y0b) - fundo, y, cam, cor, .7)
    M.quad(*[(p[0], y, p[1]) for p in (a + n * e / 2, b + n * e / 2, b - n * e / 2, a - n * e / 2)], 'laje', rgb('#cdbfa4'), .9)
    if dentes:
        ameias(M, a + n * (e / 2 - .25), b + n * (e / 2 - .25), y, cam, cor, .5, 1.7, 1.15, 1.0, 0)
    M.solidos.append(('caixa', c[0], c[1], t[0], t[1], L / 2, e / 2 - .1, y, y)); M.batidas.append([c[0], c[1], t[0], t[1], L / 2, e / 2, min(y0a, y0b) - 3, y]); return y


def portal(M, c, n, larg, alt, y, h, e, cam, cor):
    """Porta de cidade: bloco com um arco por onde a rua passa."""
    n = np.asarray(n, 'f8') / np.linalg.norm(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); W = larg + 5.0; r = larg / 2; ym = y + alt - r; m = CAMADAS[cam]; ang = math.atan2(u[1], u[0])
    for s in (-1, 1):
        p = c + u * s * (larg / 2 + 1.25); M.caixa(p[0], p[1], y - 1.5, ym, 2.5, e, ang, cam, cor, .6, 0); M.batidas.append([p[0], p[1], u[0], u[1], 1.25, e / 2, y - 3, y + h])
        nn = n * s; uu = np.array([nn[1], -nn[0]]); a, b = c - uu * W / 2 + nn * e / 2, c + uu * W / 2 + nn * e / 2; F = M.parede(a, b, ym, y + h, cam, cor, .5, desenha=False)
        for k in range(12):
            t0, t1 = math.pi * k / 12, math.pi * (k + 1) / 12; z = [(W / 2 + r * math.cos(t1), ym + r * math.sin(t1)), (W / 2 + r * math.cos(t0), ym + r * math.sin(t0)), (W / 2 + r * math.cos(t0), y + h), (W / 2 + r * math.cos(t1), y + h)]; M.poli([F.p(*v) for v in z], [[v[0] / m, v[1] / m] for v in z], cor, F.ca, [F.st(*v) for v in z], IND[cam], 0)
            w = [(W / 2 + (r + .55) * math.cos(t1), ym + (r + .55) * math.sin(t1)), (W / 2 + (r + .55) * math.cos(t0), ym + (r + .55) * math.sin(t0))]; M.poli([F.p(*z[0], .06), F.p(*z[1], .06), F.p(*w[1], .06), F.p(*w[0], .06)], [[0, 0], [.2, 0], [.2, .15], [0, .15]], PEDRA * (1 if k % 2 else .9), F.ca, [F.st(*z[0]), F.st(*z[1]), F.st(*w[1]), F.st(*w[0])], IND['marmore'], 1)
            if s == 1:
                M.poli([F.p(*z[1], 0), F.p(*z[0], 0), F.p(*z[0], -e), F.p(*z[1], -e)], [[0, 0], [.3, 0], [.3, e / m], [0, e / m]], np.asarray(cor) * .45, F.ca, [F.st(*z[1]), F.st(*z[0]), F.st(*z[0]), F.st(*z[1])], IND[cam], 0)
        F.faixa(0, W / 2 - r, ym, y + h, 0, cam, cor, 0); F.faixa(W / 2 + r, W, ym, y + h, 0, cam, cor, 0); F.caixa(-.2, W + .2, y + h - .5, y + h, .25, cam, np.asarray(cor) * .96, 1, 'fb'); ameias(M, a + nn * .05, b + nn * .05, y + h, cam, cor, .5, 1.7, 1.1, 1.0, 0)
    for s in (-1, 1):
        nn = u * s; uu = np.array([nn[1], -nn[0]]); p = c + u * s * W / 2; M.parede(p - uu * e / 2, p + uu * e / 2, y - 1.5, y + h, cam, cor, .7)
    M.quad(*[(p[0], y + h, p[1]) for p in (c - u * W / 2 + n * e / 2, c + u * W / 2 + n * e / 2, c + u * W / 2 - n * e / 2, c - u * W / 2 - n * e / 2)], 'laje', rgb('#cdbfa4'), .9)
    for s in (-1, 1):
        p = c + u * s * (larg / 2 + 1.25); M.solidos.append(('caixa', p[0], p[1], u[0], u[1], 1.2, e / 2 - .1, y + h, y + h))
    M.copas.append((c[0], c[1], larg / 2 + .5, y + alt - .5, y + h, 1.0))


def fonte(M, c, y, r=3.2):
    """Chafariz de pedra com duas bacias."""
    x, z = c; M.tubo((x, y - .2, z), (x, y + .22, z), r + .7, r + .7, 16, 'marmore', PEDRA * .92, 1, True); M.tubo((x, y + .2, z), (x, y + .85, z), r, r + .12, 16, 'marmore', PEDRA, 1); agua = rgb('#5f8f96')
    M.tubo((x, y + .5, z), (x, y + .70, z), r - .1, r - .1, 16, 'liso', agua, 1, True); n = 16
    for k in range(n):                                              # borda
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n; f = lambda q, a: (x + math.sin(a) * q, y + .85, z + math.cos(a) * q); M.quad(f(r + .12, a0), f(r + .12, a1), f(r - .25, a1), f(r - .25, a0), 'marmore', PEDRA * 1.05, 1.2, 1)
        f = lambda q, a, h: (x + math.sin(a) * q, y + h, z + math.cos(a) * q); M.quad(f(r - .25, a1, .6), f(r - .25, a0, .6), f(r - .25, a0, .85), f(r - .25, a1, .85), 'marmore', PEDRA * .7, 1.2, 1)
    M.tubo((x, y + .5, z), (x, y + 2.0, z), .5, .28, 8, 'marmore', PEDRA, 1); M.tubo((x, y + 1.9, z), (x, y + 2.25, z), .35, 1.45, 12, 'marmore', PEDRA, 1, True); M.tubo((x, y + 2.2, z), (x, y + 2.3, z), 1.3, 1.3, 12, 'liso', agua, 1, True); M.tubo((x, y + 2.25, z), (x, y + 3.2, z), .22, .14, 8, 'marmore', PEDRA, 1); M.tubo((x, y + 3.2, z), (x, y + 3.75, z), .3, .1, 8, 'marmore', PEDRA, 1, True); M.batidas.append([x, z, 1, 0, r * .86 + .3, r * .86 + .3, y - 1, y + 2]); M.batidas.append([x, z, .7071, .7071, r * .86 + .3, r * .86 + .3, y - 1, y + 2])


def ponte(M, P, y, hw, agua, cam='pedra_clara', cor=BRANCO, terra=None):
    """Ponte de pedra em arcos sob uma estrada: P, y = eixo e altura da pista."""
    P = np.asarray(P, 'f8'); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); L = s[-1]; alt = float(np.mean(y) - agua); nv = max(1, int(round(L / max(9.0, min(16.0, alt * .9))))); m = CAMADAS[cam]; e = hw + .55
    f = lambda t: (np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])); alty = lambda t: float(np.interp(t, s, y)); tg = lambda t: unit2(np.subtract(f(min(L, t + 1)), f(max(0, t - 1)))); dx = L / nv; pil = 1.5
    for lado in (1, -1):
        for i in range(nv):
            c0 = dx * (i + .5); r = (dx - pil) / 2; base = min(alty(c0) - 1.1 - r, alty(c0) - alt * .30); base = alty(c0) - 1.1 - r; N = 14
            pts = [(c0 - r * math.cos(math.pi * k / N), base + r * math.sin(math.pi * k / N)) for k in range(N + 1)]; borda = [(dx * i, -1e9)] + pts + [(dx * (i + 1), -1e9)]
            def V(t, h, o=0):
                p = np.array(f(t)); g = tg(t); n = np.array([-g[1], g[0]]); q = p + n * lado * (e + o); return np.array([q[0], h, q[1]])
            pe = lambda t: min(terra(*V(t, 0)[[0, 2]]) - 1.5, agua - 1.5) if terra else agua - 2
            def pano(z):                                            # z: pontos (t, altura) em ordem anti-horária para lado = 1
                z = z if lado == 1 else z[::-1]; q = [V(*k) for k in z]; ca = M.carta(q[0], q[1] - q[0], q[-1] - q[0], .9, N=np.array([-tg(z[0][0])[1] * lado, 0, tg(z[0][0])[0] * lado])); M.poli(q, [[k[0] / m, k[1] / m] for k in z], cor, ca, [[0, 0], [1, 0], [1, 1], [0, 1]][:len(q)], IND[cam], 0)
            for a, b in ((dx * i, c0 - r), (c0 + r, dx * (i + 1))):
                pano([(a, pe(a)), (b, pe(b)), (b, alty(b) + .02), (a, alty(a) + .02)])
            for (ta, ha), (tb, hb) in zip(pts, pts[1:]):
                pano([(ta, ha), (tb, hb), (tb, alty(tb) + .02), (ta, alty(ta) + .02)])
                if lado == 1:                                       # intradorso
                    A, B = V(ta, ha), V(tb, hb); g = lambda t, h: np.array([2 * f(t)[0] - V(t, h)[0], h, 2 * f(t)[1] - V(t, h)[2]]); M.quad(g(ta, ha), g(tb, hb), B, A, cam, np.asarray(cor) * .5, 1.5, 0)
            if lado == 1:
                for a, k in ((c0 - r, 1), (c0 + r, -1)):            # lados do pilar
                    g = lambda t, h: np.array([2 * f(t)[0] - V(t, h)[0], h, 2 * f(t)[1] - V(t, h)[2]]); q = [V(a, pe(a)), g(a, pe(a)), g(a, base), V(a, base)]; M.quad(*(q if k == 1 else [q[1], q[0], q[3], q[2]]), cam, np.asarray(cor) * .72, 1.2, 0)
        # parapeito
        ts = np.linspace(0, L, max(2, int(L / 4)) + 1); lin = []
        for t in ts:
            p = np.array(f(t)); g = tg(t); n = np.array([-g[1], g[0]]); lin.append(p + n * lado * (hw + .32))
        muro(M, lin, .78, .42, lambda x, z: float(np.interp(s[np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - z))], s, y)), cam, cor, 0, .25)
        for t0, sg in ((0, -1), (L, 1)):                            # alas abertas nas pontas: quem erra a entrada escorrega para a pista em vez de bater de frente
            g = tg(t0); n = np.array([-g[1], g[0]]); p0 = np.array(f(t0)) + n * lado * (hw + .32); p2 = p0 + g * sg * 5.4 + n * lado * 2.2; y0 = alty(t0)
            muro(M, [p0, p0 * .5 + p2 * .5, p2], .78, .42, lambda x, z: y0 if np.hypot(x - p0[0], z - p0[1]) < .5 or terra is None else max(y0 - .3, min(y0 + .3, terra(x, z))), cam, cor, 0, 1.3)


def unit2(v):
    v = np.asarray(v, 'f8'); return v / max(np.linalg.norm(v), 1e-9)


def corda(M, a, b, cai=.3, r=.018, cor='#cdbb95', n=5):
    """Cabo solto entre dois pontos, com barriga."""
    a, b = np.asarray(a, 'f8'), np.asarray(b, 'f8'); P = [a + (b - a) * t - np.array([0, cai * 4 * t * (1 - t), 0]) for t in np.linspace(0, 1, n + 1)]
    for p, q in zip(P, P[1:]):
        M.tubo(p, q, r, r, 3, 'liso', rgb(cor), 2)


def cabeco(M, x, z, y):
    """Cabeço de amarração de ferro fundido, com umas voltas de cabo."""
    F_ = [(.23, -.05), (.23, .03), (.145, .08), (.125, .33), (.205, .41), (.22, .47), (.17, .54)]
    for (r0, h0), (r1, h1) in zip(F_, F_[1:]):
        M.tubo((x, y + h0, z), (x, y + h1, z), r0, r1, 9, 'liso', FERRO * 1.25, 1, h1 == .54)
    for k in range(3):
        M.tubo((x, y + .13 + k * .045, z), (x, y + .17 + k * .045, z), .165, .160, 8, 'liso', rgb('#c9b78f') * (1 - k % 2 * .12), 2, k == 2)


def rolo_de_cabo(M, x, z, y, r=.34):
    for k in range(4):
        M.tubo((x, y + k * .05, z), (x, y + k * .05 + .05, z), r - k % 2 * .03, r - .015 - k % 2 * .03, 11, 'liso', rgb('#c4b188') * (1 - k % 2 * .14), 1, k == 3)


def rede(M, x, z, y, r, cor, rng, base=None):
    """Monte de rede de pesca com boias de cortiça."""
    n = 10; A = [[(x + math.cos(a) * r * q * f, y + h * g, z + math.sin(a) * r * q * f) for a, f, g in zip(np.arange(n) * 2 * math.pi / n, rng.uniform(.84, 1.14, n), rng.uniform(.75, 1.2, n))] for q, h in ((1, -.03), (.84, r * .26), (.52, r * .46), (.16, r * .50))]
    for a, b in zip(A, A[1:]):
        for k in range(n):
            j = (k + 1) % n; M.quad(a[j], a[k], b[k], b[j], 'cascalho', rgb(cor) * rng.uniform(.85, 1.15), 1.2, 1)
    M.poli(A[-1][::-1], [[p[0], p[2]] for p in A[-1][::-1]], rgb(cor), M.carta((x - .2, A[-1][0][1], z + .2), (.4, 0, 0), (0, 0, -.4), .8), [[.5, .5]] * n, IND['cascalho'], 1)
    for k in range(6):
        a, q = rng.uniform(0, 6.28), r * rng.uniform(.55, .9); p = np.array([x + math.cos(a) * q, y + r * (.52 - .36 * q / r), z + math.sin(a) * q]); M.tubo(p, p + np.array([math.cos(a + 1.5) * .09, .03, math.sin(a + 1.5) * .09]), .055, .055, 6, 'liso', rgb(['#d9782f', '#e9dcc0', '#c9a36a'][k % 3]), 2, True)


def pedregulho(M, x, y, z, r, rng, cam='pedra_cinza', cor=1.0):
    """Bloco de pedra irregular, de quebra-mar."""
    g = (1 + 5 ** .5) / 2; V = np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)]) / 1.9
    T = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    q = np.linalg.qr(rng.normal(size=(3, 3)))[0]; q = q * np.sign(np.linalg.det(q)); V = (V * rng.uniform(.74, 1.12, (12, 1))) @ q * r * np.array([1.15, .8, 1.0]) + np.array([x, y, z])
    for a, b, c in T:
        if max(V[a][1], V[b][1], V[c][1]) > -.6:
            M.tri(V[a], V[b], V[c], cam, BRANCO * cor * rng.uniform(.9, 1.08), 1.1, 1, rng.uniform(0, 1, 2))


def barco(M, c, ang, y, L, cor, cor2, vela=0, semente=0, amarra=None):
    """Gozzo de pesca: casco curvo de duas pontas, banda clara, verdugo, bancos, remos e defensas. vela: 0 sem mastro, 1 vela latina enrolada na antena, 2 vela aberta."""
    r = np.random.RandomState(semente); u = np.array([math.cos(ang), math.sin(ang)]); n = np.array([-u[1], u[0]]); B = L * .172; F = lambda a, b, h: np.array([c[0] + u[0] * a * L + n[0] * b * B, y + h, c[1] + u[1] * a * L + n[1] * b * B]); pinho, verniz = rgb('#c39b6a'), rgb('#b07a45') * 1.15
    E = [(-.5, .05, .76), (-.465, .30, .69), (-.38, .64, .60), (-.22, .92, .52), (0, 1.0, .49), (.2, .93, .53), (.36, .63, .62), (.46, .29, .73), (.5, .04, .82)]; larg = lambda a: float(np.interp(a, [e[0] for e in E], [e[1] for e in E]))
    for s in (1, -1):
        for (a, b, h), (a2, b2, h2) in zip(E, E[1:]):
            def q(b0, h0, b1, h1, cam, k, pr=1):      # faixa do casco entre duas alturas, olhando para fora
                Q = [F(a, s * b0(b), h0(h)), F(a2, s * b0(b2), h0(h2)), F(a2, s * b1(b2), h1(h2)), F(a, s * b1(b), h1(h))]; M.quad(*(Q if s == 1 else [Q[1], Q[0], Q[3], Q[2]]), cam, k, 1.0, pr)
            q(lambda b: b * .60, lambda h: -.32, lambda b: b * .90, lambda h: .10, 'liso', rgb('#7d3226')); q(lambda b: b * .90, lambda h: .10, lambda b: b * .965, lambda h: h * .5 + .04, 'liso', cor); q(lambda b: b * .965, lambda h: h * .5 + .04, lambda b: b * .99, lambda h: h - .15, 'liso', cor * 1.06)
            q(lambda b: b * .99, lambda h: h - .15, lambda b: b, lambda h: h, 'liso', cor2)
            q(lambda b: b * .99 + .035, lambda h: h - .185, lambda b: b * .99 + .04, lambda h: h - .135, 'madeira', verniz, 2); q(lambda b: b * .99 + .04, lambda h: h - .135, lambda b: b * .99, lambda h: h - .13, 'madeira', verniz * 1.1, 2)      # verdugo
            q(lambda b: b + .02, lambda h: h, lambda b: b * .87, lambda h: h + .015, 'madeira', verniz * 1.15); q(lambda b: b * .87, lambda h: h + .01, lambda b: b * .56, lambda h: .08, 'madeira', pinho * .86)
        for a in (-.34, -.2, -.08, .1, .22, .34):      # cavernas
            b, h = larg(a), float(np.interp(a, [e[0] for e in E], [e[2] for e in E])); d = .018; Q = [F(a - d / 2, s * b * .54, .09), F(a + d / 2, s * b * .54, .09), F(a + d / 2, s * b * .84, h), F(a - d / 2, s * b * .84, h)]; M.quad(*(Q if s == -1 else [Q[1], Q[0], Q[3], Q[2]]), 'madeira', pinho * 1.12, 1.2, 2)
    for (a, b, h), (a2, b2, h2) in zip(E, E[1:]):
        M.quad(F(a, b * .57, .085), F(a2, b2 * .57, .085), F(a2, -b2 * .57, .085), F(a, -b * .57, .085), 'madeira', rgb('#a77f55'), 1.0, 1)
    for a, h in ((-.5, .92), (.5, 1.04)):
        M.tubo(F(a, 0, -.3), F(a * 1.012, 0, h), .05, .04, 5, 'madeira', verniz, 1, True)
    for a in (-.25, .0, .25):
        p = F(a, 0, 0); M.caixa(p[0], p[2], y + .33, y + .375, .25, B * 1.72 * larg(a), ang, 'madeira', pinho * 1.1, 1.2, 1)
    for s in (1, -1):                                 # remos sobre os bancos e defensas do lado de fora
        z0 = s * r.uniform(.28, .42); A, C_ = F(-.36, z0, .42), F(.36, z0 * .75, .46); M.tubo(A, C_, .024, .020, 5, 'madeira', pinho * 1.2, 2, True); k = (C_ - A) / np.linalg.norm(C_ - A); w = np.array([n[0], 0, n[1]]) * .065; P = A - k * .55; M.quad(P - w, A - w, A + w, P + w, 'madeira', pinho * 1.2, 1.2, 2); M.quad(P + w, A + w, A - w, P - w, 'madeira', pinho, 1.2, 2)
        for a in (-.2, .2):
            p = F(a, s * (larg(a) + .07), 0); M.tubo((p[0], y + .06, p[2]), (p[0], y + .36, p[2]), .065, .065, 6, 'liso', rgb('#e8e2d4') if semente % 3 else rgb('#d9652c'), 2, True)
    p = F(-.13, 0, 0); M.caixa(p[0], p[2], y + .08, y + .40, .5, .42, ang + .1, 'madeira', cor * .5 + .5, 1.2, 1)
    if semente % 2 == 0:
        p = F(-.37, 0, .10); rede(M, p[0], p[2], p[1], B * .50, ['#8c4a3a', '#4f6b52', '#a98a4e'][semente // 2 % 3], r)
    if vela:
        pe, topo = F(.09, 0, .05), F(.115, 0, L * .60); M.tubo(pe, topo, .075, .045, 7, 'madeira', verniz, 1, True); y0, y1 = F(.47, .06, 1.02), F(-.33, .06, L * .93); an = lambda t: y0 + (y1 - y0) * t + np.array([0, math.sin(t * math.pi) * L * .025, 0])
        for k in range(4):
            M.tubo(an(k / 4), an(k / 4 + .25), .030 + .012 * math.sin(k / 4 * math.pi), .030 + .012 * math.sin((k + 1) / 4 * math.pi), 5, 'madeira', verniz, 1)
        for a, h in ((.5, .95), (-.5, .82)):
            corda(M, topo, F(a, 0, h), .12, .011, '#8d8068', 3)
        pano = rgb('#efe4cb')
        if vela == 1:                                 # pano enrolado e amarrado
            m = 10; R = [.055 + .085 * math.sin(math.pi * (k + .5) / (m + 1)) * r.uniform(.8, 1.15) for k in range(m + 1)]; q_ = lambda k: an(.05 + .9 * k / m) - np.array([0, R[k] * .75, 0])
            for k in range(m):
                M.tubo(q_(k), q_(k + 1), R[k], R[k + 1], 7, 'liso', pano * r.uniform(.92, 1.04), 1)
                if k:
                    e = q_(k + 1) - q_(k); e /= np.linalg.norm(e); M.tubo(q_(k) - e * .02, q_(k) + e * .02, R[k] + .012, R[k] + .012, 7, 'liso', rgb('#7d6a48'), 2)
        else:                                         # vela cheia, em panos costurados
            cl, nu, nv = F(-.47, 1.0, 1.0), 7, 5
            def V(i, j):
                t, s = i / nu, j / nv; a, b = an(t), y0 + (cl - y0) * t; g = math.sin(math.pi * min(1, s * .92 + .04)) * math.sin(math.pi * min(1, t * .80 + .06)) * L * .085; return a + (b - a) * s + np.array([n[0] * g, 0, n[1] * g])
            for i in range(nu):
                for j in range(nv):
                    a, b, c_, d = V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1); k = pano * (1.0 if i % 2 else .955)
                    if i == 0:
                        M.tri(a, b, c_, 'liso', k, 1, 1); M.tri(c_, b, a, 'liso', k * .93, 1, 1)
                    else:
                        M.quad(a, b, c_, d, 'liso', k, 1, 1); M.quad(d, c_, b, a, 'liso', k * .93, 1, 1)
            corda(M, cl, F(-.46, .2, .7), .1, .012, '#8d8068', 3)
    if amarra is not None:
        for (a, k) in zip((.5, -.5), amarra):
            corda(M, F(a, 0, .86 if a > 0 else .78), k, .28)


def guarda_sol(M, x, z, y, r, c1, c2):
    M.tubo((x, y - .2, z), (x, y + 2.2, z), .03, .03, 4, 'liso', rgb('#e8e0cc'), 1); n = 10
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n; f = lambda a: (x + math.sin(a) * r, y + 1.95, z + math.cos(a) * r); c = c1 if k % 2 else c2; M.tri(f(a0), f(a1), (x, y + 2.4, z), 'liso', c, 1.2, 1); M.tri(f(a1), f(a0), (x, y + 2.36, z), 'liso', np.asarray(c) * .55, 1.2, 1)
    M.copas.append((x, z, r, y + 1.9, y + 2.4, 1.0))


def banco(M, x, z, y, ang):
    M.caixa(x, z, y + .40, y + .47, 1.7, .45, ang, 'madeira', rgb('#8a6a48'), 1.5, 2); u = np.array([math.cos(ang), math.sin(ang)])
    for s in (-.7, .7):
        M.caixa(x + u[0] * s, z + u[1] * s, y - .05, y + .4, .08, .4, ang, 'liso', FERRO, 2, 2)


def feno(M, x, z, y, r, ang):
    """Rolo de feno deitado."""
    u = np.array([math.cos(ang), math.sin(ang)]); a, b = (x - u[0] * r * .75, y + r * .96, z - u[1] * r * .75), (x + u[0] * r * .75, y + r * .96, z + u[1] * r * .75); M.tubo(a, b, r, r, 12, 'cascalho', rgb('#d9b766') * 1.1, 1, True); M.tubo(b, a, r, r, 12, 'cascalho', rgb('#d9b766') * 1.1, 1, True); M.copas.append((x, z, r * .8, y, y + r * 1.9, 1.0)); M.batidas.append([x, z, u[0], u[1], r * .75, r, y - 1, y + 2 * r])


def bomba(M, x, z, y, ang, cor):
    """Bomba de gasolina antiga, com globo de vidro."""
    M.caixa(x, z, y, y + 1.5, .55, .45, ang, 'liso', cor, 1.5, 1); M.caixa(x, z, y + 1.5, y + 1.62, .65, .55, ang, 'liso', rgb('#efe6d2'), 1.5, 1); M.tubo((x, y + 1.62, z), (x, y + 1.72, z), .14, .14, 8, 'liso', FERRO, 1); M.tubo((x, y + 1.72, z), (x, y + 2.05, z), .12, .27, 10, 'liso', np.array([1.2, 1.15, 1.0]), 1); M.tubo((x, y + 2.05, z), (x, y + 2.32, z), .27, .06, 10, 'liso', np.array([1.2, 1.15, 1.0]), 1, True); M.batidas.append([x, z, math.cos(ang), math.sin(ang), .3, .25, y - 1, y + 2]); M.luzes.append((x, y + 2.1, z, .5))
