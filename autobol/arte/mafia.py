#!/usr/bin/env python3
# Os carros da máfia do mundo aberto: três dos anos 1930 (Padrino, Bandito, Contrabando) e três dos anos 1950 (Capo, Diva, Palermo).
# São desenhos próprios, com as formas da época, sem copiar marca nenhuma. Mesmas coordenadas e ferramentas de carros.py.
#   python arte/mafia.py [carro ...]     grava modelos/mafia_<carro>.json (perto) e modelos/mafia.json (todos, para o trânsito)
from carros import *  # noqa
import carros
from kit import _mat, _p
from kit_carro import _dentro
from mafia_motor import acumulador, caixote, carga, chassi, cofre, estojo, frente

material('esmalte', '#08090b', 0.10, 0.30, 0, 0, 1)            # preto brilhante dos para-lamas
material('creme', '#e6d8b4', 0.05, 0.34, 0, 0, 1)
material('faixa', '#e9e4d6', 0.0, 0.80)                        # faixa branca do pneu
material('lona', '#141416', 0.0, 0.93)
material('couro', '#5b2e1a', 0.0, 0.58)
material('couro_claro', '#d9c7a4', 0.0, 0.6)
material('couro_verm', '#8e1b1b', 0.0, 0.5, 0, 0, .3)
material('marfim', '#e8dcbc', 0.0, 0.35, 0, 0, .5)
material('pele', '#c68a63', 0.0, 0.7)
material('terno', '#1b1d25', 0.0, 0.88)
material('terno_claro', '#6b6455', 0.0, 0.88)
material('camisa', '#e8e6df', 0.0, 0.8)
material('chapeu', '#24252b', 0.0, 0.9)
material('chapeu_claro', '#8d8571', 0.0, 0.9)
material('fita', '#7a1420', 0.0, 0.8)
material('raio_creme', '#e3d3a6', 0.10, 0.40, 0, 0, .8)
material('raio_verm', '#a01a18', 0.10, 0.40, 0, 0, .8)
material('verniz_madeira', '#8a5a2c', 0.0, 0.42, 0, 0, .7)
material('lamp_f', '#fff1cc', 0.0, 0.25, 0.10, 0, 0, 1)        # grupo 1: farol, acende por fora
material('lamp_t', '#a50f08', 0.0, 0.30, 0.10, 0, 0, 2)        # grupo 2: lanterna e luz de freio
material('placa_pr', '#101114', 0.1, 0.5)
material('seda', '#e9e2cf', 0.0, 0.62)
material('seda_verm', '#b3202a', 0.0, 0.62)
material('tampa_barril', '#6d4524', 0.0, 0.75)


# ---------------------------------------------------------------- peças de época

def lama(C, D, mat='esmalte', esp=.016, n=None):
    """Para-lama em onda. C, da frente para trás: (z, y, x de dentro, x de fora, aba, abaulado). Só o lado +x."""
    P = np.array([(c[0], c[1]) for c in C], 'd'); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.stack([T[:, 1], -T[:, 0]], 1); N *= np.sign(N[len(N) // 2, 1]); v, f = [], []; k = 7
    for (z, y, xi, xo, aba, alto), (nz, ny) in zip(C, N):
        w = xo - xi
        for x, h in ((xi, -.015), (xi + .20 * w, alto * .60), (xi + .50 * w, alto), (xi + .79 * w, alto * .74), (xi + .95 * w, alto * .20), (xo, -aba * .45), (xo - .004, -aba)):
            v.append((x, y + ny * h, z + nz * h))
    for i in range(len(C) - 1):
        f += [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for j in range(k - 1)]
    ob = malha(v, f, mat); ob = subdivide(ob, n if n is not None else 2 if D else 1); virada(ob, (0, 1, 0)); suaviza(ob, 70)
    if esp:
        casca(ob, esp if D else esp * 1.4, 'vao')
    return ob


def roda_epoca(R, w, rr, estilo, D, cor='raio_creme', faixa=(.12, .62), calota='cromo'):
    """Roda de época com pneu estreito. faixa: começo e fim da faixa branca entre o aro e a banda. A face de fora é +x."""
    h = w / 2; n = 44 if D else 20; o = []; q = lambda t: rr + (R - rr) * t
    per = [(rr * .985, -h * .74), (q(.10), -h * .94), (q(.45), -h * 1.0), (q(.80), -h * .92), (q(.94), -h * .70), (R, -h * .38)] + ([(R, -h * .16), (R - .010, -h * .13), (R - .010, h * .13), (R, h * .16)] if D else []) + [(R, h * .38), (q(.94), h * .70), (q(.80), h * .92), (q(.45), h * 1.0), (q(.10), h * .94), (rr * .985, h * .74)]
    o.append(giro(per, 'x', (0, 0, 0), 'borracha', n, tampa=False))
    if faixa:
        a, b = faixa; X = lambda t: np.interp(t, [.10, .45, .80, .94], [.94, 1.0, .92, .70]) * h + .003; o.append(giro([(q(t), X(t)) for t in np.linspace(a, b, 5 if D else 3)], 'x', (0, 0, 0), 'faixa', n, tampa=False))
    if D:
        c = [caixa(s * h * .56, R * .985, 0, h * .30, .012, .010, 'interno', 0) for s in (1, -1)]; o += roda_copias(c, 40, 'x')
    base = {'raiada': cor, 'disco': cor, 'madeira': cor}[estilo]
    o.append(giro([(rr * 1.005, h * .70), (rr * 1.05, h * .84), (rr * 1.03, h * .90), (rr * .985, h * .86), (rr * .95, h * .60), (rr * .90, h * .05), (rr * .90, -h * .60)], 'x', (0, 0, 0), ['cromo' if estilo == 'disco' else base] * 4 + [base] * 2, n, tampa=False))
    o.append(giro([(rr * .90, -h * .60), (.03, -h * .60)], 'x', (0, 0, 0), 'interno', n, tampa=False))
    if estilo == 'raiada':
        m = 18 if D else 9
        for s in (-1, 1):
            for k in range(m):
                a, b = 2 * PI * k / m, 2 * PI * k / m + s * .36
                o.append(tubo([(h * .82 if s > 0 else h * .30, math.cos(a) * rr * .24, math.sin(a) * rr * .24), (h * (.42 if s > 0 else .12), math.cos(b) * rr * .93, math.sin(b) * rr * .93)], .0058 if D else .010, base, 4))
        cu = .36
    elif estilo == 'madeira':
        o += roda_copias(raio_de_aro(rr * .24, rr * .96, rr * .17, rr * .13, .045, .04, h * .55, h * .42, base, .006 if D else 0), 12 if D else 10, 'x'); cu = .32
    else:                                                               # disco de aço prensado com calota
        o.append(giro([(rr * .96, h * .50), (rr * .90, h * .62), (rr * .78, h * .58), (rr * .66, h * .44), (rr * .58, h * .46)], 'x', (0, 0, 0), base, n, tampa=False)); cu = .62
        if D:
            o += roda_copias(caixa(h * .55, rr * .80, 0, .02, rr * .07, rr * .20, 'interno', .006, 1), 8, 'x')
    c = rr * cu; o.append(giro([(c, h * .10), (c, h * .66), (c * .97, h * .80), (c * .86, h * .96), (c * .60, h * 1.10), (c * .30, h * 1.17), (.004, h * 1.19)], 'x', (0, 0, 0), calota, n if cu > .5 else 20 if D else 10, tampa=False))
    if D:
        o.append(giro([(c * .30, h * 1.175), (c * .24, h * 1.215), (.004, h * 1.225)], 'x', (0, 0, 0), 'raio_verm', 16, tampa=False))
    return o


def simplifica(ob, graus):
    """Junta faces quase planas: menos triângulos sem mexer no contorno."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(graus), use_dissolve_boundaries=False, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'}); bm.to_mesh(ob.data); bm.free(); return ob


def cabine_ep(T, vidro, D, mats, outra=None, vincos={1: .6, 2: .4, 3: .3}, vincos_z={}, fio=.009, friso='vedacao', junta=5.0):
    """A cabine (ver estufa, em carros.py), com janelas arredondadas também na versão leve. Devolve (vidros, partes)."""
    faz = lambda n: suaviza(chapa(T, list(mats), lambda i, j: 1 if (i, j) in vidro else outra(i, j) if outra else 0, n, vincos, vincos_z), 40)
    if D:
        ob = faz(3); v, b = separa_vidro(ob, .024, fio, det=1, vedacao=friso); return v, [ob] + b
    ob = faz(2); r = faz(3); li = Lisa(r); bpy.data.objects.remove(r); li.folga = 8; b = [tubo(resample(ps, .10, fe), fio * 1.25, friso, 3, fe) for ps, fe in cadeias(ob, {'vidro'}, .12)]; v = separa(ob, {'vidro'}); simplifica(ob, junta); simplifica(v, junta); suaviza(ob, 40); li.aplica([ob, v]); LISAS[ob.name] = li; return v, [ob] + b


def entorta_z(obs, y0, k):
    """Deita uma peça para trás: k metros por metro de altura acima de y0."""
    for ob in lista(obs):
        me = ob.data; n = len(me.vertices); co = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); co[:, 1] += (co[:, 2] - y0) * k; me.vertices.foreach_set('co', co.ravel()); me.update()
    return obs


def avental(P, D, mat='esmalte'):
    """Chapa que fecha o vão entre a grade e os para-lamas. P: seções (z, y do meio, y da ponta, meia largura)."""
    v, f, k = [], [], 7
    for z, ym, yp, w in P:
        v += [(w * t, ym + (yp - ym) * abs(t) ** 1.7, z) for t in np.linspace(-1, 1, k)]
    for i in range(len(P) - 1):
        f += [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for j in range(k - 1)]
    return [suaviza(virada(subdivide(malha(v, f, mat), 1), (0, 1, .3)), 80)] if D else [suaviza(virada(malha(v, f, mat), (0, 1, .3)), 80)]


def torpedo(x, y, z, r, D, comp=.30, mat='cromo'):
    """Farol solto de época: concha comprida e lente."""
    o, le = farol(x, y, z, r, D, prof=.08, mat=mat); o = [troca_mat(q, {'farol': 'lamp_f'}) for q in o]
    o.append(giro([(r * 1.16, -.03), (r * 1.10, -comp * .28), (r * .86, -comp * .58), (r * .45, -comp * .86), (.004, -comp)], 'z', (x, y, z), mat, 28 if D else 12, tampa=False)); return o, le


def troca_mat(ob, mapa):
    """Troca materiais de uma peça pronta."""
    for i, m in enumerate(ob.data.materials):
        if m and m.name in mapa:
            ob.data.materials[i] = _mat(mapa[m.name])
    return ob


def parachoque(P, h, D, mat='cromo', esp=.022):
    """Lâmina de para-choque seguindo os pontos (x, y, z) do meio para o lado +x; faz os dois lados."""
    Q = [(-x, y, z) for x, y, z in P[:0:-1]] + list(P); Q = resample(Q, .07 if D else .22, alisa=2 if D else 1); v, f = [], []; k = 6
    for i, p in enumerate(Q):
        a, b = np.array(Q[max(0, i - 1)]), np.array(Q[min(len(Q) - 1, i + 1)]); t = b - a; t /= np.linalg.norm(t); n = np.array([-t[2], 0, t[0]]); n = n if n[2] * (1 if p[2] > 0 else -1) > 0 or abs(n[2]) < .2 else -n
        for y, d in ((-.5, 0), (-.30, .75), (0, 1), (.30, .75), (.5, 0), (0, -.35)):
            v.append((p[0] + n[0] * d * esp, p[1] + y * h, p[2] + n[2] * d * esp))
    for i in range(len(Q) - 1):
        f += [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for j in range(k)]
    f += [tuple(range(k)), tuple(range((len(Q) - 1) * k, len(Q) * k))]; return suaviza(para_fora(malha(v, f, mat)), 45)


def batedor(x, y, z, h, D, mat='cromo'):
    """Garra vertical do para-choque."""
    return caixa(x, y, z, .055, h, .055, mat, .022 if D else .012, 2 if D else 1, afina=(.7, .7))


def sofa(y, z, larg, D, cor='couro', enc=.52, prof=.50):
    """Banco inteiriço. y: assoalho; z: frente do assento."""
    b, s = (.05, 2) if D else (.03, 1); o = [caixa(0, y + .20, z - prof / 2, larg, .20, prof, cor, b, s), caixa(0, y + .28 + enc / 2, z - prof - .02, larg, enc, .15, cor, b, s, afina=(.95, .8), inclina=-.10)]
    if D:                                                               # gomos costurados
        m = int(larg / .13)
        for i in range(m):
            x = -larg / 2 + larg * (i + .5) / m; o += [caixa(x, y + .30, z - prof / 2, larg / m * .88, .035, prof * .92, cor, .014, 1), caixa(x, y + .30 + enc / 2, z - prof + .055, larg / m * .86, enc * .86, .03, cor, .012, 1, inclina=-.085)]
    return o


def volante_ep(x, y, z, D, r=.20, incl=.55, cor='preto'):
    """Volante grande e fino, com aro de buzina."""
    n = 24 if D else 10; o = [tubo([(x + math.cos(2 * PI * k / n) * r, y + math.sin(2 * PI * k / n) * r, z) for k in range(n)], .0125, cor, 6 if D else 4, True)]
    if D:
        o += [tubo([(x + math.cos(a) * r, y + math.sin(a) * r, z), (x, y, z + .02)], .008, 'cromo', 5) for a in (PI * .06, PI * .94, PI * 1.5)] + [giro([(.002, -.02), (.04, -.012), (.045, .01)], 'z', (x, y, z + .02), 'cromo', 14, tampa=False), tubo([(x + math.cos(a) * r * .62, y + math.sin(a) * r * .62, z + .004) for a in np.linspace(PI * 1.05, PI * 1.95, 9)], .005, 'cromo', 5)]
    return gira(o + [tubo([(x, y, z + .02), (x, y, z + .42)], .018, cor, 6)], 'x', incl, (x, y, z))


def painel_ep(y, z, larg, D, x=.36, mat='verniz_madeira'):
    """Painel com um mostrador grande e três pequenos."""
    o = [caixa(0, y, z, larg, .20, .16, mat, .04 if D else .02, 2 if D else 1, afina=(.98, .7), inclina=.02)]
    if D:
        for dx, r in ((0, .062), (-.13, .036), (.13, .036), (-.42, .045), (-.54, .036)):
            o += [cilindro((x + dx, y + .012, z - .080), r, .014, 'z', 'cromo', 20), cilindro((x + dx, y + .012, z - .089), r * .84, .004, 'z', 'marfim', 20), caixa(x + dx + r * .2, y + .012 + r * .2, z - .093, .004, r * .9, .002, 'preto')]
    return o


def mafioso(x, y, z, D, mao=(.13, .47, .40), claro=False, chapeu=True, dirige=True, e=1.0):
    """Homem de terno e chapéu; y é a altura do assento, z o fundo do quadril."""
    te, ch = ('terno_claro', 'chapeu_claro') if claro else ('terno', 'chapeu'); P = lambda a, b, c: (x + a * e, y + b * e, z + c * e); n = 12 if D else 7; o = []; t = [(.13, .0, .04), (.165, .16, .02), (.195, .34, -.01), (.19, .43, -.03), (.10, .505, -.045), (.055, .53, -.045)]; v, f = [], []
    for r, h, dz in t:
        for i in range(n):
            a = 2 * PI * i / n; v.append(P(math.cos(a) * r, h, dz + math.sin(a) * r * .60))
    for j in range(len(t) - 1):
        f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    f += [tuple(range(n)), tuple(range((len(t) - 1) * n, len(t) * n))]; o.append(suaviza(malha(v, f, te), 70)); G = lambda per, mat, k, dy=0, sz=1.16: move(amplia(giro(per, 'y', (0, 0, 0), mat, k, tampa=False), (e, e, sz * e)), *P(0, dy, -.035))
    o += [G([(.052, .50), (.050, .58), (.072, .60), (.088, .645), (.092, .70), (.090, .76), (.070, .80), (.004, .82)], 'pele', 14 if D else 8)]
    if D:                                                               # gola, gravata, nariz, orelhas, óculos escuros
        o += [G([(.068, .495), (.062, .55), (.054, .555)], 'camisa', 12), caixa(*P(0, .40, .092), .035 * e, .20 * e, .012, 'fita', .004, 1, inclina=-.045), caixa(*P(0, .675, .075), .026 * e, .05 * e, .035 * e, 'pele', .010, 2, afina=(.6, .5)), caixa(*P(0, .702, .066), .135 * e, .032 * e, .02 * e, 'preto', .008, 1)] + [caixa(*P(s * .094, .685, -.035), .018 * e, .05 * e, .03 * e, 'pele', .008, 1) for s in (1, -1)]
    if chapeu:
        c = [G([(.160, .752), (.166, .748), (.150, .738), (.095, .745), (.093, .75)], ch, 24 if D else 12), G([(.096, .742), (.097, .775)], 'fita', 18 if D else 10), G([(.096, .775), (.090, .835), (.074, .858), (.045, .850), (.004, .838)], ch, 18 if D else 10)]; o += gira(c, 'x', .10, P(0, .75, -.03))
    for s in (1, -1):
        m = (mao[0] * s, mao[1], mao[2]) if dirige else (s * .12, .08, .30); ps = [P(s * .185, .42, -.02), P(s * .255, .24, .12), P(*m)]; o += [tubo(ps, .046 * e, te, 7 if D else 5), cilindro(ps[2], .036 * e, .07 * e, 'z', 'pele', 7 if D else 5, b=.010 * e if D else 0)]
        if D:
            o += [tubo([P(s * .09, .04, .06), P(s * .11, .09, .42), P(s * .10, -.22, .62)], .066 * e, te, 7)]
    return o


def placa_it(bvh, y, larg, alt, t, D, frente=False, z=3.0):
    """Placa preta de letras brancas, como as italianas antigas."""
    s = 1 if frente else -1; h = bvh.ray_cast(Vector(_p((0, y, s * z))), Vector(_p((0, 0, -s)))); zz = -h[0].y + s * .012 if h[0] is not None else s * 2; return chapinha(0, y, zz, larg, alt, t, D, s)


def chapinha(x, y, z, larg, alt, t, D, s=1):
    o = [caixa(x, y, z, larg, alt, .012, 'placa_pr', .004 if D else 0, 1)]
    if D:
        q = letras(t, alt * .62, 'barlow-700'); o += [texto_plano(q, x, y, z + s * .0075, s)]
    return o


def texto_plano(q, x, y, z, s, mat='camisa'):
    """Letras (pontos, faces) num plano virado para +z ou -z."""
    v, f = q; v = np.array(v); v = v - (v.max(0) + v.min(0)) / 2; return virada(malha([(x + a * s, y + b, z) for a, b in v], f, mat, suave=False), (0, 0, s))


def grade_barras(cont, z, esc, passo, D, inclina=0.0, mat='cromo', fio=.007, fundo='interno'):
    """Grade de radiador: barras verticais dentro do contorno (x, y). inclina: quanto a parte de cima vai para trás por metro."""
    xs = [p[0] for p in cont]; ys = [p[1] for p in cont]; y0 = min(ys); o = []; poli = [np.array(p) for p in cont]
    def corta(x):
        r = []
        for i in range(len(poli)):
            a, b = poli[i - 1], poli[i]
            if (a[0] - x) * (b[0] - x) < 0:
                r.append(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))
        return (min(r), max(r)) if len(r) > 1 else None
    Z = lambda y: z - inclina * (y - y0); m = int((max(xs) - min(xs)) / passo)
    for i in range(m):
        x = min(xs) + (max(xs) - min(xs)) * (i + .5) / m; r = corta(x)
        if r and r[1] - r[0] > .03:
            o.append(tubo([(x, r[0], Z(r[0]) + esc(x)), (x, r[1], Z(r[1]) + esc(x))], fio, mat, 5 if D else 3))
    o.append(virada(malha([(x, y, Z(y) - .035 + esc(x)) for x, y in cont], [tuple(range(len(cont)))], fundo, suave=False), (0, 0, 1))); return o


def anel(cont, z, r, mat, D, inclina=0.0, esc=lambda x: 0, achata=1.0):
    """Moldura tubular fechada num contorno (x, y)."""
    y0 = min(p[1] for p in cont); ps = resample([(x, y, z - inclina * (y - y0) + esc(x)) for x, y in cont], .05 if D else .12, True, 1); return tubo(ps, r, mat, 8 if D else 5, True, achata)


def venezianas(alvo, z0, z1, y, alt, m, D, mat='interno', deita=.0):
    """Fendas verticais na lateral do capô."""
    if not D:
        return []
    o = []
    for k in range(m):
        z = z0 + (z1 - z0) * k / max(1, m - 1); q = arredonda([(-.007, -alt / 2), (.007, -alt / 2), (.007 + deita, alt / 2), (-.007 + deita, alt / 2)], .006, 2)
        for s in (1, -1):
            u = (0, 0, -s); o += adesivo(alvo, q, [tuple(range(len(q)))], (s * 2, y, z), u, (0, 1, 0), mat, .003, .05) if isinstance(alvo, list) else [adesivo(alvo, q, [tuple(range(len(q)))], (s * 2, y, z), u, (0, 1, 0), mat, .003, .05)]
    return o


def limpadores(P, D, comp=.30):
    """Limpadores: P = [(x, y, z, inclinação dy/dz do vidro)]."""
    return [tubo([(x, y, z), (x + .03, y + .10, z - .10 * q + .012), (x - comp * .5, y + comp * .55, z - comp * .55 * q + .012)], .0045, 'preto', 4) for x, y, z, q in P] if D else []


# ============================================================== 1. PADRINO, 1931: a limusine preta do chefão
def padrino(c):
    D = c.det; zs = [-2.06, -1.98, -1.75, -1.2, -.4, .3, .62, .78, 1.1, 1.5, 1.84, 1.93]
    L = lambda n: suaviza(lataria([
        (0, .44), ([(-2.06, .44), (-1.75, .58), (.6, .60), (.9, .44), (1.93, .24)], .44), ([(-2.06, .47), (-1.75, .62), (.6, .645), (.9, .49), (1.93, .265)], .49),
        ([(-2.06, .52), (-1.75, .685), (-.6, .72), (.6, .69), (.9, .53), (1.93, .275)], .78), ([(-2.06, .525), (-1.75, .69), (-.6, .725), (.6, .69), (.9, .535), (1.93, .275)], [(-2.06, 1.09), (.6, 1.11), (.95, 1.07), (1.93, 1.00)], .55),
        ([(-2.06, .49), (-1.75, .655), (-.6, .69), (.6, .655), (.9, .44), (1.93, .20)], [(-2.06, 1.12), (.6, 1.15), (.95, 1.165), (1.93, 1.095)], .25), (0, [(-2.06, 1.13), (.6, 1.17), (.95, 1.215), (1.93, 1.135)])], zs, ['pintura', 'esmalte'], lambda i, j: 1 if j <= 1 else 0, n), 45)
    corpo, lisa = pele(D, L); bvh = arvore(corpo); c.info['rodas'] = rod = [(.735, .395, 1.72, .395, .175), (.735, .395, -1.58, .395, .175)]
    cava(corpo, arredonda([(-.60, .48), (.60, .48), (.60, -1.78), (-.60, -1.78)], .06, 2), 'y', .52, 1.9, 'couro' if D else 'interno')
    # cabine alta de seis janelas
    t = lambda b, w, y, m=.0: [(b, 1.10), (b - .006, 1.165), (w, y - .165), (w - .045, y - .055), (w * .52, y - .012), (0, y)]
    T = [(.70, [(.655, 1.10), (.65, 1.155), (.63, 1.17), (.59, 1.178), (.30, 1.188), (0, 1.19)]), (.60, t(.692, .665, 1.755)), (.545, t(.70, .675, 1.775)), (-.10, t(.725, .695, 1.80)), (-.17, t(.727, .697, 1.80)), (-.80, t(.72, .69, 1.80)), (-.87, t(.718, .688, 1.80)), (-1.38, t(.70, .67, 1.79)), (-1.62, t(.685, .652, 1.775)), (-1.86, t(.645, .605, 1.735)), (-1.985, t(.59, .54, 1.655))]
    v, b = cabine_ep(T, {(0, 3), (0, 4), (2, 1), (4, 1), (6, 1)}, D, ('esmalte', 'vidro', 'lona', 'pintura'), lambda i, j: 2 if j >= 3 and i >= 2 else 3 if j == 0 else 0, {1: .7, 2: .55, 3: .30}, {0: .4, 1: .6, 10: .35}); c.vidro.append(v); c += b; cab = arvore(b[0])
    q = arredonda([(-.26, 1.30), (.26, 1.30), (.24, 1.50), (-.24, 1.50)], .06, 4); c += [adesivo(cab, q, [tuple(range(len(q)))], (0, 0, -3.0), *TRAS, 'vidro_esc', .006, .06), *vinco(cab, q, (0, 0, -3.2), *TRAS, .016, 'cromo', .008, fecha=True)]
    c.fixo += sofa(.52, .28, 1.12, D) + sofa(.52, -.95, 1.14, D) + painel_ep(1.03, .50, 1.18, D, .30) + volante_ep(.32, 1.08, .16, D, .205, .62) + mafioso(.32, .76, -.10, D, (.13, .30, .27)) + (mafioso(-.30, .76, -.10, D, dirige=False, claro=True) if D else [])
    # tejadilho: quebra-sol, calha e friso dourado da cintura
    c += [folha(arredonda([(-.655, .60), (.655, .60), (.62, .76), (-.62, .76)], .05, 3), 'y', 1.650, 1.668, 'esmalte', .006, D)]
    if D:
        c += dois(tubo(resample([(.690, 1.625, .56), (.708, 1.65, -.10), (.703, 1.65, -.85), (.672, 1.625, -1.60), (.60, 1.57, -1.93)], .08, alisa=2), .010, 'esmalte', 6))
        c += dois(vinco(bvh, [(-.62, 1.075), (.6, 1.075), (1.95, 1.045)], (0, 0, 0), *LADO, .012, 'ouro', .004)) + dois(vinco(bvh, [(-1.86, .985), (-.93, .955)], (0, 0, 0), *LADO, .010, 'ouro', .004))
    # portas suicidas: dobradiças e maçanetas (o corte vem no fim)
    if D:
        for z in (-.09, -.21):
            c += dois(macaneta(lateral(bvh, .98, z) - .004, .98, z + (.05 if z > -.15 else -.05), D, .11))
        c += dois([cilindro((lateral(bvh, y, z) + .008, y, z), .012, .07, 'y', 'cromo', 8) for z in (.592, -.862) for y in (.62, .98)])
    # capô: dobradiça central, venezianas, puxadores, tampa do radiador com figura
    c += [tubo([(0, altura(bvh, 0, z) + .004, z) for z in np.linspace(.80, 1.90, 8 if D else 3)], .008, 'cromo', 6 if D else 4)] + venezianas(bvh, .98, 1.74, .80, .30, 17, D, deita=.05)
    if D:
        c += dois(vinco(bvh, [(-.82, .60), (-.815, .96)], (0, 0, 0), *LADO, .008)) + dois([tubo([(lateral(bvh, .70, z) + .004, .70, z - .05), (lateral(bvh, .70, z) + .03, .70, z - .03), (lateral(bvh, .70, z) + .03, .70, z + .03), (lateral(bvh, .70, z) + .004, .70, z + .05)], .007, 'cromo', 5) for z in (1.02, 1.70)])
    cont = arredonda([(-.275, .545), (.275, .545), (.295, .98), (.20, 1.145), (-.20, 1.145), (-.295, .98)], [.05, .05, .16, .14, .14, .16], 5 if D else 2); casco = prisma(cont, 'z', 1.90, 2.005, 'cromo'); bisel(casco, .022 if D else .012, 3 if D else 1, 40); c += [suaviza(casco, 40)]
    dentro = desloca(cont, -.042); booleana(casco, prisma(dentro, 'z', 1.955, 2.2, 'interno')); c += grade_barras(dentro, 1.992, lambda x: 0, .024 if D else .06, D, fio=.0055 if D else .010)
    c += [giro([(.035, 0), (.038, .018), (.028, .030), (.012, .036), (.008, .055)], 'y', (0, 1.145, 1.955), 'cromo', 14 if D else 8, tampa=False)]
    if D:                                                               # figura alada
        w = arredonda([(0, 0), (.10, .055), (.115, .085), (.06, .075), (.01, .045)], .012, 3); a = prisma([(p[0], p[1]) for p in w], 'z', -.006, .006, 'cromo'); gira(a, 'y', .65); move(a, 0, 1.205, 1.955); c += par(a) + [amplia(giro([(.002, -.03), (.014, -.015), (.016, .015), (.009, .035), (.011, .048), (.002, .062)], 'y', (0, 1.215, 1.965), 'cromo', 10, tampa=False), 1)]
    # para-lamas em onda, estribo, chassi
    A = lama([(2.40, .50, .50, .90, .10, .10), (2.375, .64, .48, .915, .10, .12), (2.24, .80, .45, .925, .10, .13), (2.03, .90, .42, .93, .10, .135), (1.76, .925, .42, .935, .11, .13), (1.46, .85, .46, .935, .12, .12), (1.20, .70, .52, .935, .11, .10), (.98, .545, .58, .935, .09, .075), (.78, .44, .60, .935, .065, .04), (.60, .405, .60, .935, .05, .02)], D)
    B = lama([(-.72, .405, .60, .935, .05, .02), (-.90, .445, .62, .935, .065, .04), (-1.06, .565, .62, .935, .09, .07), (-1.20, .73, .60, .935, .11, .10), (-1.40, .875, .58, .935, .11, .12), (-1.64, .925, .56, .935, .11, .125), (-1.88, .88, .54, .93, .10, .12), (-2.06, .75, .52, .92, .09, .11), (-2.16, .57, .52, .91, .08, .10), (-2.18, .44, .52, .90, .07, .08)], D)
    c.fixo += par(A) + par(B) + par(folha([(.60, .64), (.935, .64), (.935, -.76), (.60, -.76)], 'y', .355, .398, 'esmalte', .010, D)); chassi(c, .40, .36, -2.15, 1.98, -1.58, 1.72, .735, D)
    if D:
        c += dois([caixa(.77, .402, z, .28, .008, .016, 'borracha', .003, 1) for z in np.linspace(-.70, .58, 24)] + [tubo([(.938, .378, .62), (.938, .378, -.74)], .011, 'cromo', 6)])
    # estepes nos para-lamas, com capa e cinta
    es = roda_epoca(.375, .17, .245, 'raiada', D, 'raio_creme'); move(es, .80, .80, 1.05); c.fixo += dois(es) + (dois([tubo([(.72, 1.18, 1.05), (.90, 1.185, 1.05), (.93, 1.10, 1.05)], .010, 'cromo', 5)]) if D else [])
    # faróis, trombetas, lanternas da coluna
    c += avental([(1.30, .74, .78, .52), (1.70, .72, .84, .50), (2.05, .62, .82, .53), (2.22, .50, .70, .55), (2.30, .40, .52, .58)], D); fr = arvore(A)
    for s in (1, -1):
        o, le = torpedo(s * .455, .955, 2.06, .125, D, .34); c.fixo += o; c.vidro += le
        c += [giro([(.055, .0), (.030, -.05), (.014, -.12), (.012, -.34)], 'z', (s * .335, .70, 2.20), 'cromo', 18 if D else 8, tampa=False), giro([(.050, -.006), (.004, -.06)], 'z', (s * .335, .70, 2.20), 'interno', 12, tampa=False)]
        c += [giro([(.004, .06), (.030, .045), (.036, .0), (.030, -.045), (.004, -.075)], 'z', (s * .72, 1.25, .66), ['lamp_f', 'cromo', 'cromo', 'cromo'], 12 if D else 7, tampa=False)] + ([tubo([(s * .66, 1.20, .66), (s * .72, 1.225, .66)], .008, 'cromo', 5)] if D else [])
        c += [giro([(.004, -.055), (.040, -.045), (.048, -.012), (.040, .03), (.012, .055)], 'z', (s * .80, .735, -2.20), ['lamp_t', 'lamp_t', 'cromo', 'cromo'], 16 if D else 8, tampa=False), tubo([(s * .80, .60, -2.14), (s * .80, .735, -2.16)], .010, 'cromo', 5)]
    c += [tubo(resample([(-.80, .90, 2.03), (-.455, .80, 2.05), (0, .775, 2.06), (.455, .80, 2.05), (.80, .90, 2.03)], .08 if D else .3, alisa=1), .017, 'cromo', 8 if D else 5)]
    # para-choques de lâmina dupla
    for y in (.44, .53):
        c.fixo += [rotula(parachoque([(0, y, 2.62), (.45, y, 2.61), (.74, y, 2.55), (.92, y, 2.42)], .055, D), 'choque_d'), rotula(parachoque([(0, y + .01, -2.60), (.45, y + .01, -2.59), (.74, y + .01, -2.52), (.90, y + .01, -2.38)], .055, D), 'choque_t')]
    c.fixo += [rotula(batedor(s * .30, .49, z, .20, D), 'choque_d' if z > 0 else 'choque_t') for s in (1, -1) for z in (2.62, -2.605)] + [tubo([(s * .42, .42, z0), (s * .42, .49, z1)], .020, 'fosco', 5) for s in (1, -1) for z0, z1 in ((2.0, 2.58), (-1.9, -2.56))]
    # baú de couro atrás
    bau = [caixa(0, .835, -2.30, .98, .47, .40, 'lona', .035 if D else .02, 3 if D else 1, afina=(.97, .9))] + [caixa(0, .845, -2.30, 1.0, .50, .035, 'couro', .006, 1, afina=(.97, 1)) for _ in (0,)]
    if D:
        bau += [caixa(s * .27, .84, -2.30, .05, .49, .415, 'couro', .008, 1, afina=(1, .9)) for s in (1, -1)] + [caixa(s * .27, .90, -2.512, .035, .05, .012, 'ouro', .004, 1) for s in (1, -1)] + [caixa(0, .92, -2.50, .09, .07, .02, 'ouro', .008, 1)]; c.fixo += [tubo([(s * .52, .60, -2.05), (s * .52, .60, -2.50), (s * .30, .60, -2.52)], .012, 'cromo', 6) for s in (1, -1)]
        c += limpadores([(-.18, 1.695, .632, .17), (.42, 1.695, .632, .17)], D, -.30) + [tubo([(.62, .39, -1.9), (.60, .33, -2.3), (.60, .33, -2.56)], .026, 'cromo', 8)]
    c.fixo += rotula(bau, 'bau') + rotula(chapinha(0, .60, 2.645, .40, .095, 'PA 1931', D), 'choque_d') + chapinha(-.56, .70, -2.52, .30, .13, 'PA 1931', D, -1)
    for (x, y, z, r, larg) in rod:
        for s in (1, -1):
            booleana(corpo, cilindro((s * 1.06, y, z), r + .06, 1.0, 'x', 'vao', 26))
    porta(c, corpo, 'porta_d', [(-.135, .50), (.567, .50), (.567, 1.30), (-.135, 1.30)], .57, b[0], [(-.135, 1.08), (.567, 1.08), (.567, 1.64), (-.135, 1.64)])
    porta(c, corpo, 'porta_t', [(-.835, .50), (-.135, .50), (-.135, 1.30), (-.835, 1.30)], .57, b[0], [(-.835, 1.08), (-.135, 1.08), (-.135, 1.64), (-.835, 1.64)])
    tampa(c, corpo, 'capo', [(.815, .967), (1.897, .927), (1.897, 1.60), (.815, 1.60)], 'x', -1, 1, [(-.475, .87), (.475, .87), (.225, 1.865), (-.225, 1.865)], .50, raio=0)
    cofre(c, 'padrino', frente(D, .56, .93, 1.835, .36, (0, .95, 1.73)), acumulador(-.33, .505, .99, D)); arremata(c, corpo, lisa, 45)
    c.extras['roda_d'] = roda_epoca(.395, .175, .255, 'raiada', D, 'raio_creme'); c.extras['roda_t'] = roda_epoca(.395, .175, .255, 'raiada', D, 'raio_creme')


# ============================================================== 2. BANDITO, 1934: o cupê de fuga
def bandito(c):
    D = c.det; zs = [-2.10, -2.02, -1.75, -1.35, -.9, -.3, .3, .60, .78, 1.1, 1.5, 1.84, 1.93]
    L = lambda n: suaviza(lataria([
        (0, .43), ([(-2.10, .30), (-1.7, .52), (.5, .59), (.85, .42), (1.93, .20)], .43), ([(-2.10, .33), (-1.7, .56), (.5, .635), (.85, .46), (1.93, .225)], .48),
        ([(-2.10, .38), (-1.7, .62), (-.5, .725), (.5, .68), (.85, .50), (1.93, .235)], [(-2.10, .70), (.5, .78), (1.93, .78)]), ([(-2.10, .37), (-1.7, .61), (-.5, .725), (.5, .675), (.85, .50), (1.93, .23)], [(-2.10, .87), (-1.5, 1.01), (-.7, 1.085), (.5, 1.09), (.95, 1.045), (1.93, .985)], .45),
        ([(-2.10, .30), (-1.7, .52), (-.5, .68), (.5, .635), (.85, .41), (1.93, .155)], [(-2.10, .925), (-1.5, 1.085), (-.7, 1.135), (.5, 1.13), (.95, 1.135), (1.93, 1.07)], .2), (0, [(-2.10, .95), (-1.5, 1.125), (-.7, 1.155), (.5, 1.15), (.95, 1.185), (1.93, 1.11)])], zs, ['pintura', 'esmalte'], lambda i, j: 1 if j <= 1 else 0, n), 45)
    corpo, lisa = pele(D, L); bvh = arvore(corpo); c.info['rodas'] = rod = [(.715, .37, 1.56, .37, .165), (.715, .37, -1.34, .37, .165)]
    cava(corpo, arredonda([(-.60, .46), (.60, .46), (.58, -.98), (-.58, -.98)], .08, 2), 'y', .50, 1.9, 'couro' if D else 'interno')
    t = lambda b, w, y: [(b, 1.085), (b - .008, 1.145), (w, y - .175), (w - .055, y - .065), (w * .52, y - .014), (0, y)]
    T = [(.74, [(.615, 1.085), (.61, 1.13), (.59, 1.145), (.55, 1.152), (.28, 1.165), (0, 1.17)]), (.50, t(.665, .615, 1.590)), (.43, t(.675, .625, 1.615)), (-.40, t(.715, .660, 1.645)), (-.47, t(.717, .661, 1.644)), (-.80, t(.708, .648, 1.625)), (-.93, [(.698, 1.085), (.688, 1.14), (.632, 1.425), (.575, 1.525), (.32, 1.58), (0, 1.592)]), (-1.12, [(.675, 1.07), (.662, 1.115), (.59, 1.325), (.53, 1.42), (.30, 1.475), (0, 1.487)]), (-1.30, [(.645, 1.04), (.63, 1.075), (.54, 1.195), (.475, 1.265), (.27, 1.312), (0, 1.322)]), (-1.46, [(.61, .995), (.59, 1.02), (.50, 1.085), (.425, 1.12), (.24, 1.148), (0, 1.155)])]
    v, b = cabine_ep(T, {(0, 3), (0, 4), (2, 1), (4, 1)}, D, ('pintura', 'vidro', 'lona'), lambda i, j: 2 if j == 4 and 2 <= i <= 4 else 0, {1: .6, 2: .45, 3: .25}, {0: .4, 1: .5, 9: .3}); c.vidro.append(v); c += b; cab = arvore(b[0])
    q = arredonda([(-.27, 1.31), (.27, 1.31), (.235, 1.46), (-.235, 1.46)], .055, 4); c += [adesivo(cab, q, [tuple(range(len(q)))], (0, 0, -3.0), *TRAS, 'vidro_esc', .006, .06), *vinco(cab, q, (0, 0, -3.2), *TRAS, .014, 'cromo', .008, fecha=True)]
    c.fixo += sofa(.50, .22, 1.08, D, 'couro') + painel_ep(1.02, .46, 1.14, D, .30) + volante_ep(.31, 1.06, .12, D, .195, .62) + mafioso(.31, .74, -.16, D, (.13, .30, .27), claro=True)
    if D:
        c += dois(vinco(bvh, [(-.62, 1.03), (.4, 1.03), (1.1, 1.00), (1.75, .93)], (0, 0, 0), *LADO, .010, 'creme', .004)) + dois(vinco(bvh, [(-1.92, .93), (-.92, .955), (-.62, 1.03)], (0, 0, 0), *LADO, .010, 'creme', .004))
        c += dois(macaneta(lateral(bvh, .96, -.36) - .004, .96, -.36, D, .11)) + dois([cilindro((lateral(bvh, y, .51) + .008, y, .51), .011, .07, 'y', 'cromo', 8) for y in (.62, .97)])
        c += [tubo([(-.05, .995, -1.97), (0, 1.025, -1.99), (.05, .995, -1.97)], .009, 'cromo', 6)]
    c += [tubo([(0, altura(bvh, 0, z) + .004, z) for z in np.linspace(.80, 1.88, 8 if D else 3)], .009, 'cromo', 6 if D else 4)] + venezianas(bvh, .98, 1.72, .78, .28, 20, D, deita=.075)
    if D:
        c += dois(vinco(bvh, [(-.80, .56), (-.785, .945)], (0, 0, 0), *LADO, .008))
    # grade em escudo, deitada para trás
    cont = arredonda([(0, .455), (.17, .56), (.235, .86), (.20, 1.06), (0, 1.135), (-.20, 1.06), (-.235, .86), (-.17, .56)], [.05, .10, .18, .10, .12, .10, .18, .10], 5 if D else 2); casco = prisma(cont, 'z', 1.90, 2.10, 'pintura'); bisel(casco, .024 if D else .012, 3 if D else 1, 40); suaviza(casco, 40); dentro = desloca(cont, -.034); booleana(casco, prisma(dentro, 'z', 2.05, 2.4, 'interno')); gr = grade_barras(dentro, 2.095, lambda x: -abs(x) * .16, .019 if D else .05, D, fio=.0048 if D else .009) + [anel(dentro, 2.100, .010, 'cromo', D)] + [tubo([(0, .49, 2.105), (0, 1.12, 2.105)], .010, 'cromo', 5)]
    c += entorta_z([casco] + gr, .45, .17) + [giro([(.004, -.05), (.016, -.03), (.020, .01), (.012, .05), (.004, .085)], 'z', (0, 1.150, 1.95), 'cromo', 12 if D else 7, tampa=False)]
    A = lama([(2.40, .44, .46, .86, .10, .08), (2.40, .58, .43, .885, .12, .12), (2.27, .76, .39, .90, .15, .14), (2.05, .86, .37, .908, .15, .145), (1.72, .885, .37, .912, .15, .14), (1.40, .80, .41, .912, .15, .125), (1.12, .645, .49, .912, .13, .10), (.88, .495, .56, .912, .10, .07), (.66, .41, .59, .912, .065, .035), (.48, .385, .59, .912, .05, .02)], D)
    B = lama([(-.56, .385, .59, .912, .05, .02), (-.74, .43, .60, .912, .07, .04), (-.90, .56, .60, .915, .11, .08), (-1.06, .72, .58, .918, .14, .11), (-1.26, .835, .55, .918, .15, .13), (-1.50, .865, .52, .915, .15, .135), (-1.76, .80, .48, .905, .14, .13), (-1.98, .64, .43, .88, .13, .12), (-2.12, .46, .40, .86, .11, .10), (-2.15, .36, .40, .85, .09, .08)], D)
    c.fixo += par(A) + par(B) + par(folha([(.58, .52), (.912, .52), (.912, -.60), (.58, -.60)], 'y', .338, .380, 'esmalte', .010, D)); chassi(c, .385, .35, -2.05, 1.94, -1.34, 1.56, .715, D)
    if D:
        c += dois([caixa(.75, .384, z, .27, .008, .016, 'borracha', .003, 1) for z in np.linspace(-.54, .46, 22)])
    c += avental([(1.20, .70, .72, .50), (1.60, .68, .80, .46), (2.00, .58, .80, .46), (2.18, .47, .68, .48), (2.28, .37, .48, .52)], D)
    for s in (1, -1):
        o, le = torpedo(s * .43, .92, 2.12, .115, D, .33); c.fixo += o; c.vidro += le
        c += [giro([(.045, .0), (.024, -.045), (.012, -.10), (.010, -.28)], 'z', (s * .30, .62, 2.26), 'cromo', 16 if D else 7, tampa=False), giro([(.041, -.005), (.004, -.05)], 'z', (s * .30, .62, 2.26), 'interno', 10, tampa=False)]
        c += [giro([(.004, -.070), (.030, -.055), (.040, -.015), (.032, .03), (.010, .07)], 'z', (s * .74, .72, -2.10), ['lamp_t', 'lamp_t', 'cromo', 'cromo'], 16 if D else 8, tampa=False), tubo([(s * .74, .72, -2.06), (s * .70, .66, -1.99)], .010, 'cromo', 5)]
    c += [tubo(resample([(-.76, .86, 2.02), (-.43, .775, 2.10), (0, .75, 2.10), (.43, .775, 2.10), (.76, .86, 2.02)], .08 if D else .3, alisa=1), .015, 'cromo', 8 if D else 5)]
    c.fixo += [rotula(parachoque([(0, .43, 2.62), (.28, .435, 2.615), (.55, .46, 2.575), (.76, .46, 2.49), (.88, .455, 2.38)], .068, D), 'choque_d'), rotula(parachoque([(0, .45, -2.60), (.28, .455, -2.595), (.55, .475, -2.55), (.76, .475, -2.46), (.87, .47, -2.34)], .068, D), 'choque_t')] + [rotula(batedor(s * .24, .46, z, .15, D), 'choque_d' if z > 0 else 'choque_t') for s in (1, -1) for z in (2.625, -2.605)] + [tubo([(s * .36, .40, z0), (s * .36, .45, z1)], .018, 'fosco', 5) for s in (1, -1) for z0, z1 in ((1.9, 2.58), (-1.8, -2.56))]
    es = roda_epoca(.36, .16, .225, 'raiada', D, 'raio_verm'); gira(es, 'y', PI / 2); gira(es, 'x', .30); move(es, 0, .74, -2.285); c.fixo += es + [tubo([(0, .44, -2.0), (0, .74, -2.20)], .03, 'fosco', 6)]
    c.fixo += rotula(chapinha(0, .555, 2.655, .36, .09, 'NA 1934', D), 'choque_d') + chapinha(-.50, .60, -2.30, .28, .12, 'NA 1934', D, -1) + limpadores([(-.16, 1.548, .548, .56), (.42, 1.548, .548, .56)], D, -.26)
    if D:
        c += [tubo([(.56, .37, -1.7), (.54, .31, -2.1), (.54, .31, -2.44)], .024, 'cromo', 8)]
    for (x, y, z, r, larg) in rod:
        for s in (1, -1):
            booleana(corpo, cilindro((s * 1.03, y, z), r + .06, 1.0, 'x', 'vao', 26))
    porta(c, corpo, 'porta_d', [(-.435, .49), (.465, .49), (.465, 1.30), (-.435, 1.30)], .57, b[0], [(-.435, 1.06), (.465, 1.06), (.465, 1.505), (-.435, 1.505)])
    tampa(c, corpo, 'capo', [(.785, .952), (1.897, .902), (1.897, 1.60), (.785, 1.60)], 'x', -1, 1, [(-.44, .86), (.44, .86), (.185, 1.865), (-.185, 1.865)], .48, raio=0)
    tampa(c, corpo, 'mala', [(-.42, -1.50), (.42, -1.50), (.27, -2.02), (-.27, -2.02)], 'y', .90, 2.0, [(-.37, -1.55), (.37, -1.55), (.22, -1.965), (-.22, -1.965)], .50, raio=.06)
    cofre(c, 'bandito', frente(D, .53, .89, 1.80, .30, (0, .86, 1.60)), acumulador(-.33, .485, .97, D)); carga(c, estojo(0, .505, -1.665, D, PI / 2, .84), caixote(0, .505, -1.85, .34, .22, .17, D, nome='VINO')); arremata(c, corpo, lisa, 45)
    c.extras['roda_d'] = roda_epoca(.37, .165, .23, 'raiada', D, 'raio_verm'); c.extras['roda_t'] = roda_epoca(.37, .165, .23, 'raiada', D, 'raio_verm')


# ============================================================== 3. CONTRABANDO, 1938: o caminhãozinho de barris
def barril(x, y, z, r, comp, D, deitado=None):
    n = 18 if D else 9; o = [giro([(r * .80, -comp / 2), (r * .93, -comp * .26), (r, 0), (r * .93, comp * .26), (r * .80, comp / 2)], 'y', (0, 0, 0), 'madeira', n), giro([(r * .76, comp * .49), (.004, comp * .49)], 'y', (0, 0, 0), 'tampa_barril', n, tampa=False)]
    for h, k in ((-.40, .872), (-.18, .975), (.18, .975), (.40, .872)):
        o.append(giro([(r * k, h * comp - .018), (r * (k + .025), h * comp - .016), (r * (k + .025), h * comp + .016), (r * k, h * comp + .018)], 'y', (0, 0, 0), 'ferro', n, tampa=False))
    if deitado:
        gira(o, deitado, PI / 2)
    return move(o, x, y, z)


def contrabando(c):
    D = c.det; zs = [-.46, -.40, -.1, .35, .62, .80, 1.1, 1.5, 1.86, 1.95]
    L = lambda n: suaviza(lataria([
        (0, .52), ([(-.46, .64), (.60, .64), (.88, .46), (1.95, .27)], .52), ([(-.46, .68), (.60, .685), (.88, .505), (1.95, .30)], .57),
        ([(-.46, .74), (.60, .735), (.88, .545), (1.95, .315)], .86), ([(-.46, .74), (.60, .735), (.88, .545), (1.95, .31)], [(-.46, 1.15), (.62, 1.155), (.95, 1.13), (1.95, 1.06)], .4),
        ([(-.46, .69), (.60, .685), (.88, .43), (1.95, .19)], [(-.46, 1.20), (.62, 1.205), (.95, 1.25), (1.95, 1.175)], .25), (0, [(-.46, 1.21), (.62, 1.225), (.95, 1.31), (1.95, 1.215)])], zs, ['pintura', 'esmalte'], lambda i, j: 1 if j <= 1 else 0, n), 45)
    corpo, lisa = pele(D, L); bvh = arvore(corpo); c.info['rodas'] = rod = [(.775, .405, 1.66, .405, .19), (.775, .405, -1.44, .405, .23)]
    cava(corpo, arredonda([(-.64, .56), (.64, .56), (.64, -.37), (-.64, -.37)], .06, 2), 'y', .60, 1.95, 'couro' if D else 'interno')
    t = lambda b, w, y: [(b, 1.15), (b - .006, 1.215), (w, y - .19), (w - .055, y - .07), (w * .52, y - .015), (0, y)]
    T = [(.78, [(.68, 1.15), (.675, 1.20), (.655, 1.217), (.61, 1.226), (.30, 1.24), (0, 1.245)]), (.63, t(.725, .675, 1.86)), (.565, t(.735, .685, 1.885)), (-.22, t(.742, .695, 1.90)), (-.30, t(.741, .693, 1.895)), (-.42, t(.73, .675, 1.865)), (-.475, [(.71, 1.16), (.70, 1.22), (.65, 1.60), (.60, 1.70), (.33, 1.745), (0, 1.755)])]
    v, b = cabine_ep(T, {(0, 3), (0, 4), (2, 1)}, D, ('pintura', 'vidro', 'esmalte'), lambda i, j: 2 if j >= 3 and i >= 1 else 0, {1: .6, 2: .45, 3: .25}, {0: .4, 1: .5, 6: .5}); c.vidro.append(v); c += b; cab = arvore(b[0])
    q = arredonda([(-.36, 1.33), (.36, 1.33), (.36, 1.58), (-.36, 1.58)], .05, 3); c += [adesivo(cab, q, [tuple(range(len(q)))], (0, 0, -2.0), *TRAS, 'vidro_esc', .006, .08)]
    c.fixo += sofa(.60, .26, 1.18, D, 'couro', .50, .46) + painel_ep(1.10, .52, 1.24, D, .33) + volante_ep(.34, 1.17, .16, D, .215, .75) + mafioso(.34, .84, -.10, D, (.14, .30, .27), claro=True)
    if D:
        c += dois(macaneta(lateral(bvh, 1.04, -.17) - .004, 1.04, -.17, D, .11)) + dois([cilindro((lateral(bvh, y, .615) + .008, y, .615), .012, .08, 'y', 'cromo', 8) for y in (.70, 1.05)])
        for s, u in ((1, (0, 0, -1)), (-1, (0, 0, 1))):
            c += palavra(bvh, 'VINI & OLIO', .115, (s * 1.4, .89, .10), u, (0, 1, 0), 'creme', 'shrikhand', folga=.004) + palavra(bvh, 'CONCA AZZURRA', .06, (s * 1.4, .76, .10), u, (0, 1, 0), 'creme', 'barlow-700', 1.1, folga=.004)
        c += dois(vinco(bvh, [(-.86, .62), (-.846, 1.045)], (0, 0, 0), *LADO, .008))
    c += [tubo([(0, altura(bvh, 0, z) + .004, z) for z in np.linspace(.84, 1.90, 8 if D else 3)], .009, 'cromo', 6 if D else 4)] + venezianas(bvh, 1.02, 1.70, .88, .26, 12, D, deita=.0)
    # frente: grade redonda em cima, barras verticais
    cont = arredonda([(-.20, .58), (.20, .58), (.285, .92), (.225, 1.19), (0, 1.265), (-.225, 1.19), (-.285, .92)], [.08, .08, .20, .13, .14, .13, .20], 5 if D else 2); casco = prisma(cont, 'z', 1.92, 2.09, 'pintura'); bisel(casco, .026 if D else .012, 3 if D else 1, 40); suaviza(casco, 40); dentro = desloca(cont, -.045); booleana(casco, prisma(dentro, 'z', 2.045, 2.4, 'interno')); gr = grade_barras(dentro, 2.09, lambda x: -abs(x) * .10, .034 if D else .07, D, fio=.0075 if D else .011, mat='creme') + [anel(dentro, 2.095, .011, 'cromo', D)]
    c += entorta_z([casco] + gr, .58, .10)
    A = lama([(2.44, .50, .50, .92, .11, .08), (2.43, .66, .48, .95, .13, .12), (2.31, .84, .45, .965, .14, .14), (2.10, .945, .43, .975, .14, .14), (1.80, .965, .43, .98, .14, .13), (1.50, .88, .47, .98, .14, .12), (1.24, .73, .54, .98, .12, .10), (1.01, .57, .61, .98, .10, .07), (.80, .47, .64, .98, .07, .04), (.62, .435, .64, .98, .05, .02)], D)
    B = lama([(-.78, .50, .64, 1.0, .06, .03), (-.90, .60, .64, 1.0, .10, .06), (-1.04, .76, .64, 1.0, .11, .08), (-1.24, .875, .64, 1.0, .11, .09), (-1.46, .905, .64, 1.0, .11, .09), (-1.68, .865, .64, 1.0, .11, .09), (-1.88, .74, .64, 1.0, .10, .08), (-2.00, .57, .64, 1.0, .09, .06)], D)
    c.fixo += par(A) + par(B) + par(folha([(.64, .66), (.98, .66), (.98, -.42), (.64, -.42)], 'y', .39, .432, 'esmalte', .010, D)) + [caixa(s * .40, .60, -.35, .10, .14, 4.2, 'fosco') for s in (1, -1)] + [caixa(0, .50, z, .80, .09, .08, 'fosco') for z in (1.92, .72, -.40)]; chassi(c, .405, .40, 0, 0, -1.44, 1.66, .775, D, quadro=False)
    c += avental([(1.25, .78, .80, .56), (1.70, .76, .88, .50), (2.08, .64, .86, .50), (2.26, .54, .74, .53), (2.34, .46, .56, .56)], D)
    # caçamba de ripas
    z0, z1, W, F = -.60, -2.52, .93, .98; c += [caixa(0, F - .035, (z0 + z1) / 2, W * 2, .07, z0 - z1, 'madeira', .008 if D else 0, 1)] + [caixa(0, F - .11, z, W * 1.9, .09, .08, 'madeira', 0) for z in ((-.8, -1.2, -1.7, -2.1, -2.4) if D else (-.8, -2.4))]
    for s in (1, -1):
        c += [caixa(s * (W - .02), F + .10 + k * .155, (z0 + z1) / 2, .028, .115, z0 - z1 - .02, 'madeira', .005 if D else 0, 1) for k in range(4)] + [caixa(s * (W + .012), F + .30, z, .035, .70, .07, 'esmalte', .006 if D else 0, 1) for z in (z0 - .08, z0 - .68, z0 - 1.28, z1 + .08)]
    c += [caixa(0, F + .10 + k * .155, z, W * 2 - .06, .115, .028, 'madeira', .005 if D else 0, 1) for z in (z0 - .015, z1 + .015) for k in range(4)] + [caixa(s * .50, F + .30, z1 - .012, .07, .70, .035, 'esmalte', .006 if D else 0, 1) for s in (1, -1)]
    for i, z in enumerate((-.93, -1.52, -2.10)):
        c += [q for x in (-.56, 0, .56) for q in barril(x, F + .375, z, .262, .73, D)]
    if D:
        c += [tubo(resample([(W + .02, F + .50, z), (.56, F + .775, z - .02), (0, F + .78, z), (-.56, F + .775, z + .02), (-W - .02, F + .50, z)], .06, alisa=1), .011, 'couro_claro', 6) for z in (-.93, -1.52, -2.10)]
    for s in (1, -1):
        o, le = torpedo(s * .50, 1.00, 2.10, .115, D, .28, 'esmalte'); c.fixo += o; c.vidro += le
        c += [caixa(s * .82, .72, -2.55, .12, .12, .05, 'esmalte', .015 if D else 0, 2), virada(giro([(.045, 0), (.03, -.016), (.004, -.022)], 'z', (s * .82, .72, -2.577), 'lamp_t', 14 if D else 7, tampa=False), (0, 0, -1))]
    c.fixo += [rotula(parachoque([(0, .50, 2.62), (.5, .50, 2.61), (.80, .50, 2.55), (.96, .50, 2.44)], .10, D, 'esmalte'), 'choque_d'), rotula(caixa(0, .62, -2.60, 1.70, .10, .06, 'esmalte', .012 if D else 0, 1), 'choque_t')] + [tubo([(s * .40, .55, 1.9), (s * .40, .50, 2.58)], .022, 'fosco', 5) for s in (1, -1)]
    es = roda_epoca(.39, .18, .25, 'disco', D, 'creme', None, 'esmalte'); gira(es, 'z', PI / 2); move(es, 0, .52, -2.25); c.fixo += es if D else []
    c.fixo += rotula(chapinha(0, .64, 2.64, .38, .10, 'CT 1938', D), 'choque_d') + chapinha(-.42, .74, -2.58, .30, .13, 'CT 1938', D, -1) + limpadores([(-.18, 1.80, .665, .25), (.44, 1.80, .665, .25)], D, -.28)
    for s in (1, -1):
        c.fixo += [tubo([(s * .76, 1.25, .58), (s * .93, 1.40, .60)], .009, 'esmalte', 5), cilindro((s * .95, 1.42, .60), .075, .02, 'z', 'esmalte', 18 if D else 8, b=.005 if D else 0), virada(giro([(.066, 0), (.002, .0)], 'z', (s * .95, 1.42, .588), 'refletor', 18 if D else 8, tampa=False), (0, 0, -1))]
    for (x, y, z, r, larg) in rod[:1]:
        for s in (1, -1):
            booleana(corpo, cilindro((s * 1.10, y, z), r + .06, 1.0, 'x', 'vao', 26))
    porta(c, corpo, 'porta_d', [(-.26, .58), (.585, .58), (.585, 1.35), (-.26, 1.35)], .61, b[0], [(-.26, 1.12), (.585, 1.12), (.585, 1.735), (-.26, 1.735)])
    tampa(c, corpo, 'capo', [(.845, 1.052), (1.917, 1.022), (1.917, 1.70), (.845, 1.70)], 'x', -1, 1, [(-.47, .90), (.47, .90), (.24, 1.885), (-.24, 1.885)], .58, raio=0)
    cofre(c, 'contrabando', frente(D, .62, 1.02, 1.845, .38, (0, 1.05, 1.70)), acumulador(.36, .585, 1.02, D)); arremata(c, corpo, lisa, 45)
    c.extras['roda_d'] = roda_epoca(.405, .19, .255, 'disco', D, 'creme', None, 'esmalte'); c.extras['roda_t'] = roda_epoca(.405, .23, .255, 'disco', D, 'creme', None, 'esmalte')


# ============================================================== 4. CAPO, 1956: o sedã de rabo de peixe
def capo(c):
    D = c.det; zs = [-2.66, -2.60, -2.45, -2.15, -1.75, -1.42, -.9, -.2, .5, 1.02, 1.64, 2.1, 2.42, 2.56]; yb = [(-2.66, .50), (-2.45, .40), (-2.1, .34), (2.1, .32), (2.56, .42)]
    L = lambda n: suaviza(lataria([
        (0, yb), ([(-2.66, .70), (-2.45, .82), (2.1, .82), (2.56, .74)], yb), ([(-2.66, .82), (-2.45, .905), (-1.42, .945), (0, .93), (1.64, .935), (2.56, .85)], [(-2.66, .56), (-2.45, .46), (-2.1, .41), (2.1, .39), (2.56, .48)], .5),
        ([(-2.66, .845), (-2.45, .94), (-1.42, .985), (0, .97), (1.64, .975), (2.56, .895)], [(-2.66, .68), (-2.45, .64), (2.56, .64)]), ([(-2.66, .86), (-2.45, .95), (-1.42, .99), (0, .965), (1.64, .985), (2.56, .91)], [(-2.66, .82), (0, .79), (2.56, .78)], .35),
        ([(-2.66, .865), (-2.45, .915), (-1.42, .945), (0, .92), (1.02, .925), (1.64, .945), (2.56, .895)], [(-2.66, 1.085), (-2.45, 1.092), (-2.1, 1.045), (-1.5, .975), (-.9, .945), (0, .93), (1.02, .945), (1.8, .955), (2.56, .925)], .60),
        ([(-2.66, .74), (-2.45, .79), (-1.42, .86), (0, .87), (1.02, .84), (1.64, .80), (2.56, .74)], [(-2.66, .905), (-2.45, .985), (-2.1, .990), (-1.5, .975), (0, .955), (1.02, .965), (1.8, .955), (2.3, .925), (2.56, .85)], .15),
        ([(-2.66, .40), (0, .46), (2.56, .42)], [(-2.66, .885), (-2.45, .985), (-2.1, 1.025), (-1.5, 1.03), (0, .99), (1.02, 1.0), (1.7, .995), (2.25, .95), (2.56, .84)]), (0, [(-2.66, .885), (-2.45, .995), (-2.1, 1.04), (-1.5, 1.045), (0, 1.0), (1.02, 1.025), (1.7, 1.025), (2.25, .97), (2.56, .85)])], zs, ['pintura', 'preto'], lambda i, j: 1 if j <= 1 else 0, n, {0: .25, 13: .8}), 38)
    corpo, lisa = pele(D, L); bvh = arvore(corpo); c.info['rodas'] = rod = [(.80, .365, 1.64, .365, .20), (.80, .365, -1.42, .365, .20)]
    cava(corpo, arredonda([(-.72, .82), (.72, .82), (.72, -1.22), (-.72, -1.22)], .10, 2), 'y', .46, 1.8, 'couro_claro' if D else 'interno')
    t = lambda b, w, y: [(b, .945), (b - .008, .99), (w, y - .155), (w - .06, y - .055), (w * .50, y - .010), (0, y)]
    T = [(1.18, [(.70, .955), (.69, .985), (.665, 1.0), (.60, 1.012), (.30, 1.030), (0, 1.035)]), (.66, t(.835, .700, 1.475)), (.56, t(.845, .712, 1.505)), (-.18, t(.855, .725, 1.535)), (-.25, t(.855, .725, 1.535)), (-.92, t(.845, .708, 1.510)), (-1.02, t(.838, .696, 1.485)), (-1.52, [(.74, .965), (.725, .995), (.69, 1.010), (.61, 1.022), (.30, 1.036), (0, 1.04)])]
    v, b = cabine_ep(T, {(0, 1), (0, 2), (0, 3), (0, 4), (2, 1), (4, 1), (6, 1), (6, 2), (6, 3), (6, 4)}, D, ('pintura', 'vidro', 'creme'), lambda i, j: 2 if j >= 2 else 0, {1: .6, 2: .35, 3: .3}, {0: .4, 1: .5, 6: .5, 7: .4}, .010, 'cromo'); c.vidro.append(v); c += b
    c.fixo += sofa(.46, .46, 1.40, D, 'couro_claro', .46, .50) + sofa(.46, -.60, 1.38, D, 'couro_claro', .46, .50) + painel_ep(.93, .78, 1.44, D, .38, 'pintura') + volante_ep(.38, .95, .40, D, .20, .50, 'marfim') + mafioso(.38, .62, .08, D, (.13, .34, .31), e=.94) + (mafioso(-.38, .62, .08, D, dirige=False, claro=True, e=.94) if D else [])
    caixas_de_roda(corpo, rod, .055, .05, n=44 if D else 24); c += cordao(corpo, .010, 'cromo', {'vao'}, 6 if D else 3, .05 if D else .16, 1, .5)
    # frisos: lança cromada na lateral, saia creme entre os frisos, soleira
    faixa = [(-2.44, .80), (-1.2, .775), (.55, .745), (.95, .655), (1.55, .640), (2.60, .665)]; c += dois(vinco(bvh, faixa, (0, 0, 0), *LADO, .030 if D else .034, 'cromo', .009, .05 if D else .22)) + dois(vinco(bvh, [(-1.18, .425), (.98, .425)], (0, 0, 0), *LADO, .040, 'cromo', .006, .08 if D else .3))
    if D:
        c += dois(vinco(bvh, [(1.95, .865), (2.60, .895)], (0, 0, 0), *LADO, .016, 'cromo', .008)) + dois(vinco(bvh, [(-2.50, .90), (-1.10, .895)], (0, 0, 0), *LADO, .010, 'cromo', .007))
        c += dois([q for z in (-.12, -.875) for q in macaneta(lateral(bvh, .85, z) - .002, .85, z, D, .13)])
        c.fixo += [tubo([(.755, .98, 1.30), (.765, 1.75, 1.22)], .005, 'cromo', 5)] + limpadores([(-.20, 1.045, 1.17, 1.15), (.44, 1.045, 1.17, 1.15)], D, .34)
    # ornamento, grade larga com dentes, faróis encapuzados, para-choques com balas
    c += [giro([(.004, .16), (.018, .10), (.028, 0), (.018, -.14), (.004, -.22)], 'z', (0, altura(bvh, 0, 2.05) + .040, 2.05), 'cromo', 14 if D else 7, tampa=False)] + par(prisma([(.015, 2.06), (.015, 1.96), (.13, 1.86), (.13, 1.90)], 'y', 1.012, 1.022, 'cromo'))
    g = arredonda([(-.66, .50), (.66, .50), (.70, .68), (.58, .80), (-.58, .80), (-.70, .68)], [.10, .10, .09, .09, .09, .09], 5 if D else 2); cava(corpo, g, 'z', 2.38, 3.0, 'interno'); c += [anel(g, 2.555, .020, 'cromo', D)] + [tubo([(-.64, y, 2.545), (0, y, 2.565), (.64, y, 2.545)], .011, 'cromo', 6 if D else 4) for y in ((.575, .65, .725) if D else (.61, .71))] + [tubo([(x, .51, 2.535), (x, .79, 2.535)], .006, 'cromo', 4) for x in (np.linspace(-.58, .58, 23) if D else ())]
    for s in (1, -1):
        o, le = farol(s * .745, .845, 2.545, .105, D, prof=.08); c.fixo += [troca_mat(q, {'farol': 'lamp_f'}) for q in o]; c.vidro += le
        c.fixo += [giro([(.128, .075), (.135, .055), (.132, -.02), (.122, -.12), (.09, -.26)], 'z', (s * .745, .85, 2.545), ['cromo', 'pintura', 'pintura', 'pintura'], 28 if D else 12, tampa=False)]
        c += [giro([(.004, .020), (.028, .014), (.036, 0), (.036, -.03)], 'z', (s * .745, .655, 2.555), ['pisca', 'cromo', 'cromo'], 14 if D else 7, tampa=False)]
        c.fixo += rotula([giro([(.004, .125), (.030, .115), (.055, .075), (.070, .0), (.072, -.06)], 'z', (s * .40, .50, 2.70), 'cromo', 20 if D else 9, tampa=False)], 'choque_d')
        c += [giro([(.004, -.11), (.030, -.095), (.045, -.05), (.052, .0), (.056, .012), (.050, .05)], 'z', (s * .872, 1.028, -2.655), ['lamp_t', 'lamp_t', 'lamp_t', 'cromo', 'cromo'], 18 if D else 8, tampa=False), giro([(.004, -.030), (.040, -.022), (.052, .0), (.052, .03)], 'z', (s * .765, .735, -2.672), ['lamp_t', 'lamp_t', 'cromo'], 18 if D else 8, tampa=False)]
        c.fixo += rotula([caixa(s * .80, .535, -2.70, .20, .11, .10, 'cromo', .03 if D else .015, 2 if D else 1), caixa(s * .80, .535, -2.752, .13, .055, .01, 'interno', .01 if D else 0, 1)], 'choque_t')
    c.fixo += [rotula(parachoque([(0, .455, 2.72), (.45, .455, 2.71), (.80, .47, 2.63), (.965, .49, 2.45), (.99, .50, 2.22)], .13, D, esp=.035), 'choque_d'), rotula(parachoque([(0, .50, -2.775), (.45, .50, -2.765), (.80, .515, -2.70), (.955, .53, -2.52), (.985, .54, -2.28)], .13, D, esp=.035), 'choque_t')]
    c.fixo += rotula(chapinha(0, .455, 2.765, .34, .085, 'MI 1956', D), 'choque_d') + chapinha(0, .70, -2.690, .34, .13, 'MI 1956', D, -1) + dois(vinco(bvh, [(-.70, .845), (0, .845)], (0, 0, -3.2), *TRAS, .020, 'cromo', .008, .06 if D else .2, longe=1))
    for s in (1, -1):
        c += [tubo([(s * .90, .955, .98), (s * .985, 1.045, 1.0)], .009, 'cromo', 5), giro([(.002, .05), (.045, .035), (.062, .0), (.058, -.010)], 'z', (s * 1.0, 1.065, 1.0), 'cromo', 18 if D else 8, tampa=False), virada(giro([(.056, 0), (.002, .0)], 'z', (s * 1.0, 1.065, .990), 'refletor', 18 if D else 8, tampa=False), (0, 0, -1))]
    porta(c, corpo, 'porta_d', [(-.215, .452), (.86, .452), (.86, .935), (.605, .935), (.605, 1.20), (-.215, 1.20)], .70, b[0], [(-.215, .93), (.605, .93), (.605, 1.415), (-.215, 1.415)])
    porta(c, corpo, 'porta_t', [(-.97, .452), (-.215, .452), (-.215, 1.20), (-.97, 1.20)], .70, b[0], [(-.97, .93), (-.215, .93), (-.215, 1.415), (-.97, 1.415)])
    tampa(c, corpo, 'capo', [(-.72, 1.22), (.72, 1.22), (.66, 2.42), (-.66, 2.42)], 'y', .855, 2.0, [(-.57, 1.28), (.57, 1.28), (.56, 2.33), (-.56, 2.33)], .44, raio=.06)
    tampa(c, corpo, 'mala', [(-.70, -1.60), (.70, -1.60), (.62, -2.52), (-.62, -2.52)], 'y', .90, 2.0, [(-.58, -1.66), (.58, -1.66), (.55, -2.46), (-.55, -2.46)], .50, raio=.06)
    chassi(c, .36, .45, 0, 0, -1.42, 1.64, .80, D, quadro=False)
    cofre(c, 'capo', frente(D, .47, .82, 2.28, .74, (0, .80, 1.80)), acumulador(-.46, .45, 1.42, D)); carga(c, caixote(-.26, .505, -1.93, .46, .27, .36, D, nome='WHISKY'), caixote(.27, .505, -1.95, .46, .27, .36, D, nome='WHISKY'), estojo(.02, .505, -2.30, D, PI / 2, 1.0)); arremata(c, corpo, lisa, 38)
    w = roda_epoca(.365, .20, .195, 'disco', D, 'pintura', (.12, .66)); c.extras['roda_d'] = w; c.extras['roda_t'] = copia(w) if not isinstance(w, list) else [copia(q) for q in w]
    if D:
        for x, y, z, R, wd in rod:
            c += dois(move(freio(.19, wd, D, 'ferro'), x, y, z))


# ============================================================== 5. DIVA, 1957: a barchetta vermelha
def diva(c):
    D = c.det; zs = [-2.02, -1.94, -1.62, -1.20, -.80, -.30, .25, .70, 1.0, 1.24, 1.62, 1.92, 2.04]; yb = [(-2.02, .40), (-1.6, .25), (1.6, .23), (2.04, .36)]
    L = lambda n: suaviza(lataria([
        (0, yb), ([(-2.02, .40), (-1.6, .62), (0, .68), (1.6, .62), (2.04, .32)], yb), ([(-2.02, .50), (-1.6, .72), (0, .745), (1.6, .71), (2.04, .42)], [(-2.02, .45), (-1.6, .32), (1.6, .30), (2.04, .42)], .35),
        ([(-2.02, .56), (-1.62, .775), (-1.20, .825), (-.3, .775), (.4, .765), (1.24, .805), (1.62, .755), (2.04, .47)], .52), ([(-2.02, .56), (-1.62, .765), (-1.20, .82), (-.3, .765), (.4, .755), (1.24, .80), (1.62, .745), (2.04, .47)], [(-2.02, .62), (-1.2, .70), (-.3, .66), (.4, .66), (1.24, .68), (2.04, .57)], .15),
        ([(-2.02, .50), (-1.62, .69), (-1.20, .735), (-.3, .70), (.4, .69), (1.24, .715), (1.62, .665), (2.04, .41)], [(-2.02, .70), (-1.62, .835), (-1.20, .875), (-.80, .85), (-.3, .80), (.4, .79), (.9, .815), (1.24, .835), (1.62, .80), (1.92, .715), (2.04, .64)]),
        ([(-2.02, .40), (-1.62, .56), (-1.20, .60), (-.3, .60), (.4, .57), (1.24, .555), (1.62, .53), (2.04, .34)], [(-2.02, .715), (-1.62, .845), (-1.20, .885), (-.80, .875), (-.3, .83), (.4, .82), (.9, .82), (1.24, .825), (1.62, .785), (1.92, .705), (2.04, .645)], .1),
        ([(-2.02, .20), (0, .30), (2.04, .16)], [(-2.02, .70), (-1.62, .84), (-1.20, .89), (-.80, .89), (-.3, .85), (.4, .85), (.9, .865), (1.24, .865), (1.62, .80), (1.92, .70), (2.04, .62)]), (0, [(-2.02, .70), (-1.62, .845), (-1.20, .90), (-.80, .90), (-.3, .86), (.4, .86), (.9, .885), (1.24, .885), (1.62, .81), (1.92, .70), (2.04, .615)])], zs, ['pintura', 'preto'], lambda i, j: 1 if j <= 1 else 0, n, {0: .3, 12: .3}), 45)
    corpo, lisa = pele(D, L); bvh = arvore(corpo); c.info['rodas'] = rod = [(.655, .33, 1.24, .33, .165), (.655, .33, -1.20, .33, .175)]
    # cabine aberta com beirada forrada, bancos creme, capota dobrada
    boca = arredonda([(-.565, .42), (.565, .42), (.60, -.20), (.545, -.66), (-.545, -.66), (-.60, -.20)], [.10, .10, .20, .16, .16, .20], 5 if D else 3); cava(corpo, boca, 'y', .32, 1.6, 'couro_claro'); c += cordao(corpo, .014, 'couro_verm', {'couro_claro'}, 6 if D else 4, .04 if D else .12, 1, .8)
    for s in (1, -1):
        c.fixo += banco(s * .28, .34, -.30, D, .84, 'couro_claro')
    c.fixo += [caixa(0, .72, .40, 1.12, .17, .14, 'pintura', .04 if D else .02, 2 if D else 1, afina=(.98, .7), inclina=.02)] + volante_ep(.28, .82, .10, D, .185, .42, 'verniz_madeira') + mafioso(.28, .50, -.36, D, (.12, .33, .30), chapeu=False, e=.94) + lenco(.28, .50, -.36, D, .94)
    if D:
        for dx, r in ((0, .05), (-.115, .034), (.115, .034)):
            c += [cilindro((.28 + dx, .735, .325), r, .014, 'z', 'cromo', 18), cilindro((.28 + dx, .735, .316), r * .84, .004, 'z', 'marfim', 18)]
        c += [tubo([(-.02, .46, .02), (-.03, .62, -.02)], .008, 'cromo', 6), giro([(.004, -.02), (.02, -.008), (.02, .008), (.004, .02)], 'y', (-.03, .635, -.02), 'preto', 12, tampa=False)]
    cap = chapa([(-.60, [(.545, .84), (.56, .88), (.50, .925), (.26, .945), (0, .95)]), (-.74, [(.55, .85), (.565, .90), (.50, .96), (.26, .985), (0, .99)]), (-.92, [(.51, .86), (.52, .90), (.46, .945), (.24, .965), (0, .97)]), (-1.0, [(.47, .865), (.475, .885), (.42, .905), (.22, .915), (0, .918)])], ['lona'], None, 2 if D else 1); c += [suaviza(cap, 50)]
    # para-brisa curvo com moldura cromada
    P = [(-.60, .845, .34), (-.52, .865, .52), (-.28, .885, .62), (0, .89, .65), (.28, .885, .62), (.52, .865, .52), (.60, .845, .34)]; Q = [(x * .90, y + h, z - .24 - (.05 if abs(x) < .3 else .02)) for (x, y, z), h in zip(P, (.22, .285, .315, .325, .315, .285, .22))]; k = .06 if D else .16; p2, q2 = resample(P, k, alisa=1), resample(Q, k, alisa=1); m = min(len(p2), len(q2)); p2, q2 = [p2[round(i * (len(p2) - 1) / (m - 1))] for i in range(m)], [q2[round(i * (len(q2) - 1) / (m - 1))] for i in range(m)]
    c.vidro.append(virada(suaviza(malha(p2 + q2, [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)], 'vidro'), 60), (0, 0, 1))); c.fixo += [tubo(p2, .011, 'cromo', 6 if D else 4), tubo(q2, .010, 'cromo', 6 if D else 4), tubo([p2[0], q2[0]], .012, 'cromo', 6 if D else 4), tubo([p2[-1], q2[-1]], .012, 'cromo', 6 if D else 4)]
    caixas_de_roda(corpo, rod, .05, .05, n=44 if D else 24); c += cordao(corpo, .008, 'cromo', {'vao'}, 6 if D else 3, .05 if D else .16, 1, .5)
    if D:
        c += dois(macaneta(lateral(bvh, .70, -.30) - .002, .70, -.30, D, .10))
        c += venezianas(bvh, .72, .90, .56, .13, 4, D)
        c += [caixa(0, altura(bvh, 0, 1.0) + .012, 1.05, .20, .024, .34, 'pintura', .010, 2), caixa(0, altura(bvh, 0, 1.05) + .012, 1.225, .16, .016, .01, 'interno')]
    c += dois(vinco(bvh, [(-1.80, .565), (-1.0, .60), (.6, .60), (1.75, .585)], (0, 0, 0), *LADO, .013, 'cromo', .006, .06 if D else .25))
    # grade oval, faróis cromados, para-choques finos
    g = arredonda([(-.29, .43), (.29, .43), (.345, .52), (.27, .60), (-.27, .60), (-.345, .52)], .07, 5 if D else 2); cava(corpo, g, 'z', 1.90, 2.6, 'interno'); c += [anel(g, 2.035, .012, 'cromo', D)] + [tubo([(-.31, y, 2.015), (0, y, 2.03), (.31, y, 2.015)], .005, 'cromo', 5 if D else 3) for y in ((.455, .485, .515, .545, .575) if D else (.49, .545))] + [giro([(.004, .03), (.04, .022), (.055, 0), (.055, -.01)], 'z', (0, .515, 2.035), 'cromo', 18 if D else 9, tampa=False)]
    for s in (1, -1):
        zf = 1.895; o, le = farol(s * .545, .675, zf, .098, D, prof=.08); c.fixo += [troca_mat(q, {'farol': 'lamp_f'}) for q in o]; c.vidro += le; c.fixo += [giro([(.112, .0), (.118, -.05), (.115, -.16), (.09, -.30)], 'z', (s * .545, .675, zf), 'pintura', 26 if D else 12, tampa=False)]
        c += [giro([(.004, .016), (.024, .010), (.030, 0), (.030, -.03)], 'z', (s * .43, .535, 2.00), ['pisca', 'cromo', 'cromo'], 14 if D else 7, tampa=False)]
        c += [giro([(.004, -.040), (.030, -.030), (.040, .0), (.044, .012), (.036, .06)], 'z', (s * .46, .655, -1.985), ['lamp_t', 'lamp_t', 'cromo', 'cromo'], 18 if D else 8, tampa=False)]
    c.fixo += [rotula(parachoque([(0, .385, 2.15), (.30, .385, 2.135), (.52, .39, 2.05), (.68, .40, 1.86)], .050, D, esp=.020), 'choque_d'), rotula(parachoque([(0, .43, -2.12), (.30, .43, -2.105), (.52, .435, -2.02), (.70, .445, -1.80)], .050, D, esp=.020), 'choque_t')] + [rotula(batedor(s * .22, .41, z, .15, D), 'choque_d' if z > 0 else 'choque_t') for s in (1, -1) for z in (2.15, -2.12)] + [tubo([(s * .22, .37, z0), (s * .22, .40, z1)], .014, 'fosco', 5) for s in (1, -1) for z0, z1 in ((1.8, 2.12), (-1.8, -2.09))]
    c.fixo += par(tubo([(.30, .27, -1.5), (.30, .26, -1.9), (.30, .265, -2.10)], .020, 'cromo', 10 if D else 6)) + rotula(chapinha(0, .36, 2.185, .30, .075, 'RM 1957', D), 'choque_d') + chapinha(0, .56, -2.045, .28, .11, 'RM 1957', D, -1)
    c += [tubo([(.60, .80, .66), (.67, .90, .66)], .008, 'cromo', 5), giro([(.002, .045), (.036, .032), (.050, .0), (.046, -.008)], 'z', (.68, .925, .66), 'cromo', 18 if D else 8, tampa=False), virada(giro([(.045, 0), (.002, .0)], 'z', (.68, .925, .652), 'refletor', 16 if D else 8, tampa=False), (0, 0, -1))]
    porta(c, corpo, 'porta_d', [(-.42, .34), (.36, .34), (.30, .80), (.27, 1.05), (-.475, 1.05), (-.46, .80)], .50, raio=.05)
    tampa(c, corpo, 'capo', [(-.50, .74), (.50, .74), (.40, 1.72), (-.40, 1.72)], 'y', .715, 1.6, [(-.36, .80), (.36, .80), (.33, 1.62), (-.33, 1.62)], .29, raio=.08)
    tampa(c, corpo, 'mala', [(-.42, -1.10), (.42, -1.10), (.36, -1.80), (-.36, -1.80)], 'y', .70, 1.6, [(-.36, -1.15), (.36, -1.15), (.31, -1.74), (-.31, -1.74)], .42, raio=.08)
    chassi(c, .29, .40, 0, 0, -1.20, 1.24, .655, D, quadro=False)
    cofre(c, 'diva', frente(D, .33, .64, 1.56, .46, (0, .62, 1.38)), acumulador(.24, .295, .90, D)); carga(c, [caixa(-.08, .52, -1.44, .42, .19, .30, 'couro', .02 if D else 0, 2)] + [caixa(-.08 + q * .13, .52, -1.44, .03, .198, .306, 'preto', .004 if D else 0, 1) for q in ((1, -1) if D else ())]); arremata(c, corpo, lisa, 45)
    c.extras['roda_d'] = roda_epoca(.33, .165, .205, 'raiada', D, 'cromo', None); c.extras['roda_t'] = roda_epoca(.33, .175, .205, 'raiada', D, 'cromo', None)
    if D:
        for x, y, z, R, wd in rod:
            c += dois(move(freio(.195, wd, D, 'ferro'), x, y, z))


def lenco(x, y, z, D, e=1.0):
    """Lenço de seda na cabeça, esvoaçando para trás."""
    G = lambda per, k, dy=0, sz=1.16, mat='seda': move(amplia(giro(per, 'y', (0, 0, 0), mat, k, tampa=False), (e, e, sz * e)), x, y + dy * e, z - .035 * e); P = lambda a, b, d: (x + a * e, y + b * e, z + d * e)
    return [G([(.098, .725), (.104, .755), (.098, .805), (.066, .845), (.004, .855)], 16 if D else 9, mat='seda'), G([(.075, .52), (.088, .55), (.070, .585), (.062, .60)], 14 if D else 8, mat='seda_verm'), suaviza(malha([P(-.05, .62, -.12), P(.05, .62, -.12), P(.08, .60, -.26), P(-.06, .58, -.26), P(.05, .565, -.42), P(-.09, .60, -.42), P(-.05, .625, -.13), P(.05, .625, -.13), P(.08, .605, -.26), P(-.06, .585, -.26), P(.05, .57, -.42), P(-.09, .605, -.42)], [(3, 2, 1, 0), (5, 4, 2, 3), (6, 7, 8, 9), (9, 8, 10, 11)], 'seda_verm'), 70)]


# ============================================================== 6. PALERMO, 1957: o carrinho da família
def palermo(c):
    D = c.det; zs = [-1.60, -1.54, -1.30, -.95, -.5, 0, .45, .75, 1.02, 1.28, 1.46, 1.53]; yb = [(-1.60, .36), (-1.3, .25), (1.3, .24), (1.53, .34)]
    L = lambda n: suaviza(lataria([
        (0, yb), ([(-1.60, .34), (-1.3, .52), (0, .58), (1.2, .50), (1.53, .28)], yb), ([(-1.60, .42), (-1.3, .60), (0, .645), (1.2, .585), (1.53, .36)], [(-1.60, .42), (-1.3, .31), (1.3, .30), (1.53, .40)], .35),
        ([(-1.60, .49), (-1.3, .655), (-.95, .685), (0, .68), (1.02, .665), (1.3, .585), (1.53, .41)], .54), ([(-1.60, .485), (-1.3, .645), (-.95, .685), (0, .685), (1.02, .655), (1.3, .575), (1.53, .405)], [(-1.60, .68), (-.95, .74), (0, .74), (1.02, .69), (1.53, .60)], .25),
        ([(-1.60, .40), (-1.3, .57), (-.95, .635), (0, .645), (.75, .60), (1.02, .55), (1.3, .47), (1.53, .32)], [(-1.60, .80), (-1.3, .90), (-.95, .885), (0, .87), (.75, .855), (1.02, .815), (1.3, .75), (1.53, .665)]), ([(-1.60, .20), (0, .32), (1.53, .16)], [(-1.60, .84), (-1.3, .955), (-.95, .93), (0, .89), (.75, .89), (1.02, .85), (1.3, .775), (1.53, .675)]), (0, [(-1.60, .85), (-1.3, .97), (-.95, .94), (0, .895), (.75, .90), (1.02, .86), (1.3, .785), (1.53, .68)])], zs, ['pintura', 'preto'], lambda i, j: 1 if j <= 1 else 0, n, {0: .3, 11: .3}), 45)
    corpo, lisa = pele(D, L); bvh = arvore(corpo); c.info['rodas'] = rod = [(.555, .28, 1.00, .28, .135), (.555, .28, -.95, .28, .135)]
    cava(corpo, arredonda([(-.52, .62), (.52, .62), (.54, -.86), (-.54, -.86)], .08, 2), 'y', .36, 1.6, 'couro_verm' if D else 'interno')
    t = lambda b, w, y: [(b, .865), (b - .008, .905), (w, y - .155), (w - .055, y - .058), (w * .52, y - .012), (0, y)]
    T = [(.80, [(.56, .865), (.555, .895), (.535, .908), (.495, .917), (.25, .930), (0, .934)]), (.40, t(.625, .545, 1.325)), (.33, t(.632, .553, 1.350)), (-.40, t(.640, .565, 1.390)), (-.47, t(.640, .565, 1.388)), (-.78, t(.630, .548, 1.355)), (-.90, [(.620, .87), (.608, .91), (.540, 1.155), (.485, 1.25), (.28, 1.298), (0, 1.308)]), (-1.24, [(.565, .885), (.548, .915), (.488, .985), (.43, 1.02), (.24, 1.045), (0, 1.052)]), (-1.42, [(.50, .86), (.48, .88), (.40, .905), (.34, .918), (.19, .93), (0, .934)])]
    v, b = cabine_ep(T, {(0, 1), (0, 3), (0, 4), (2, 1), (4, 1), (6, 3), (6, 4)}, D, ('pintura', 'vidro', 'lona'), lambda i, j: 2 if j == 4 and 2 <= i <= 4 else 0, {1: .5, 2: .3, 3: .25}, {0: .4, 1: .45, 8: .3}, .009, 'vedacao'); c.vidro.append(v); c += b
    c.fixo += [x for s in (1, -1) for x in banco(s * .27, .38, -.02, D, .80, 'couro_verm')] + sofa(.36, -.42, .98, D, 'couro_verm', .40, .34) + painel_ep(.84, .52, 1.02, D, .27, 'pintura') + volante_ep(.27, .88, .24, D, .17, .60, 'marfim') + mafioso(.27, .54, -.12, D, (.11, .32, .31), claro=True, e=.88)
    # bagageiro com malas
    y0 = 1.415
    for s in (1, -1):
        c += [tubo([(s * .42, y0 + .02, .20), (s * .42, y0 + .02, -.62)], .011, 'cromo', 6 if D else 4)] + [tubo([(s * .42, y0 + .02, z), (s * .47, y0 - .05, z)], .009, 'cromo', 4) for z in (.12, -.54)]
    c += [tubo([(-.42, y0 + .02, z), (.42, y0 + .02, z)], .009, 'cromo', 6 if D else 4) for z in ((.20, .0, -.21, -.42, -.62) if D else (.20, -.62))]
    for (x, h, z, a, bb, cc, m) in ((-.12, .11, -.10, .60, .16, .42, 'couro'), (.05, .10, -.46, .52, .14, .26, 'couro_claro'), (-.10, .245, -.14, .42, .11, .32, 'madeira')):
        c += [caixa(x, y0 + h, z, a, bb, cc, m, .022 if D else .010, 3 if D else 1)]
        if D:
            c += [caixa(x + q * a * .28, y0 + h, z, .030, bb + .008, cc + .008, 'preto', .004, 1) for q in (1, -1)] + [tubo([(x - .06, y0 + h, z + cc / 2 + .005), (x - .04, y0 + h, z + cc / 2 + .03), (x + .04, y0 + h, z + cc / 2 + .03), (x + .06, y0 + h, z + cc / 2 + .005)], .008, 'preto', 5)]
    caixas_de_roda(corpo, rod, .045, .04, n=40 if D else 22); c += cordao(corpo, .009, 'pintura', {'vao'}, 6 if D else 3, .05 if D else .16, 1, .4)
    if D:
        c += dois(macaneta(lateral(bvh, .77, -.32) - .002, .77, -.32, D, .09))
        c += limpadores([(-.14, .950, .775, .97), (.30, .950, .775, .97)], D, .24)
        for s in (1, -1):
            for kk in range(6):
                q = arredonda([(-.13, -.008), (.13, -.008), (.13, .008), (-.13, .008)], .007, 3); c += [adesivo(bvh, q, [tuple(range(len(q)))], (s * .17, .815 - kk * .032, -3.0), *TRAS, 'interno', .003, .05)]
    c += dois(vinco(bvh, [(-1.36, .60), (-.6, .665), (.7, .675), (1.40, .64)], (0, 0, 0), *LADO, .014, 'cromo', .006, .06 if D else .25))
    # focinho com bigode cromado
    c += dois(vinco(bvh, [(.03, .60), (.20, .565), (.30, .555)], (0, 0, 3.0), *FRENTE, .018, 'cromo', .008, .05 if D else .15, longe=1)) + [giro([(.004, .02), (.035, .014), (.045, 0), (.045, -.02)], 'z', (0, .60, 1.555), 'cromo', 18 if D else 9, tampa=False)]
    for s in (1, -1):
        o, le = farol(s * .455, .625, 1.435, .086, D, prof=.07); c.fixo += [troca_mat(q, {'farol': 'lamp_f'}) for q in o]; c.vidro += le; c.fixo += [giro([(.100, .0), (.105, -.04), (.098, -.14), (.07, -.24)], 'z', (s * .455, .625, 1.435), 'pintura', 24 if D else 11, tampa=False)]
        c += [giro([(.004, .014), (.020, .009), (.026, 0), (.026, -.04)], 'z', (s * .40, .465, 1.50), ['pisca', 'cromo', 'cromo'], 12 if D else 6, tampa=False), giro([(.004, -.030), (.026, -.022), (.034, .0), (.036, .05)], 'z', (s * .47, .60, -1.575), ['lamp_t', 'lamp_t', 'cromo'], 16 if D else 7, tampa=False)]
        c += [tubo([(s * .60, .90, .60), (s * .70, .98, .60)], .007, 'cromo', 5), giro([(.002, .04), (.032, .028), (.046, .0), (.042, -.008)], 'z', (s * .71, 1.0, .60), 'cromo', 16 if D else 7, tampa=False), virada(giro([(.041, 0), (.002, .0)], 'z', (s * .71, 1.0, .592), 'refletor', 16 if D else 7, tampa=False), (0, 0, -1))]
    c.fixo += [rotula(parachoque([(0, .335, 1.66), (.25, .335, 1.645), (.44, .34, 1.565), (.58, .35, 1.38)], .055, D, esp=.018), 'choque_d'), rotula(parachoque([(0, .36, -1.71), (.25, .36, -1.695), (.46, .365, -1.615), (.61, .375, -1.40)], .055, D, esp=.018), 'choque_t')] + [rotula(batedor(s * .20, .36, z, .12, D), 'choque_d' if z > 0 else 'choque_t') for s in (1, -1) for z in (1.655, -1.71)]
    c.fixo += rotula(chapinha(0, .44, 1.585, .28, .07, 'PA 1957', D), 'choque_d'); c += chapinha(0, .56, -1.655, .26, .11, 'PA 1957', D, -1) + [tubo([(.26, .26, -1.3), (.26, .25, -1.68)], .016, 'cromo', 8 if D else 5)]
    porta(c, corpo, 'porta_d', [(-.42, .33), (.42, .33), (.42, .86), (.365, .875), (.365, 1.05), (-.435, 1.05), (-.435, .86)], .50, b[0], [(-.435, .85), (.365, .85), (.365, 1.255), (-.435, 1.255)], .04)
    tampa(c, corpo, 'capo', [(-.42, .86), (.42, .86), (.30, 1.44), (-.30, 1.44)], 'y', .635, 1.5, [(-.34, .91), (.34, .91), (.24, 1.39), (-.24, 1.39)], .40, raio=.06)
    tampa(c, corpo, 'mala', [(-.36, .47), (.36, .47), (.33, .80), (-.33, .80)], 'z', -1.545, -2.2, raio=.05)
    if c.corta:
        cava(corpo, arredonda([(-.31, .31), (.31, .31), (.30, .775), (-.30, .775)], .03, 2 if D else 1), 'z', -1.03, -1.70, 'cofre')
    chassi(c, .27, .36, 0, 0, -.95, 1.00, .555, D, escape=0, quadro=False, motor_atras=True)
    es = roda_epoca(.26, .12, .162, 'disco', D, 'creme', None); gira(es, 'z', PI / 2); move(es, 0, .50, 1.13)
    cofre(c, 'palermo'); carga(c, es if D else [cilindro((0, .47, 1.13), .25, .12, 'y', 'borracha', 10)], [caixa(0, .62, 1.02, .46, .11, .13, 'esmalte', .03 if D else 0, 2)]); arremata(c, corpo, lisa, 45)
    c.extras['roda_d'] = roda_epoca(.28, .135, .162, 'disco', D, 'creme', None); c.extras['roda_t'] = roda_epoca(.28, .135, .162, 'disco', D, 'creme', None)
    if D:
        for x, y, z, R, wd in rod:
            c += dois(move(freio(.155, wd, D, 'ferro'), x, y, z))


MAFIA = dict(padrino=padrino, bandito=bandito, contrabando=contrabando, capo=capo, diva=diva, palermo=palermo)


def longe(nome, alvo=1300):
    """O carro inteiro numa malha só, com poucos triângulos, para quando ele está longe. Nada é cortado: cada face só sabe de que peça é."""
    limpa(); c = Carro(0); c.corta = False; MAFIA[nome](c); pele_ = [o for o in c.corpo if len(o.data.polygons)] + [troca_mat(o, {'vidro': 'vidro_esc'}) for o in c.vidro]; obs = pele_ + [o for o in c.fixo if len(o.data.polygons)]
    rodas = []
    for i, (x, y, z, r, larg) in enumerate(c.info['rodas']):                  # rodas simples: banda, faixa branca e calota
        w = c.extras['roda_d' if i == 0 else 'roda_t']; ms = {m.name for o in lista(w) for m in o.data.materials}; h = larg / 2; miolo = 'raio_verm' if nome == 'bandito' else 'cromo' if 'cromo' in ms else 'raio_creme'
        for k, o in enumerate(dois(giro([(r * .92, -h), (r, -h * .5), (r, h * .5), (r * .93, h), (r * .80, h * 1.01), (r * .62, h * .98), (r * .30, h * .75), (.004, h * 1.1)], 'x', (x, y, z), ['borracha'] * 4 + ['faixa' if 'faixa' in ms else 'borracha', miolo, 'cromo'], 11, tampa=False))):
            rodas.append(rotula(o, f'roda_{i * 2 + k}'))
    bpy.context.view_layer.update(); d0 = malha_de(obs); k = min(1.0, alvo / max(1, len(d0['idx']) / 3)); fino = []
    for o in obs:
        t = sum(len(f.vertices) - 2 for f in o.data.polygons); bb = np.array([v.co for v in o.data.vertices]); s = float(np.linalg.norm(bb.max(0) - bb.min(0)))
        if s < .16 or t < 4:
            continue
        q = max(.02, min(1.0, k * (1.7 if s > 1.5 else 1.0))); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = q; m.use_collapse_triangulate = True; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; suaviza(o, 60)
        for num, eixo, cont, onde in c.regioes if o in pele_ else ():
            a, b = EIXOS[eixo]; esta = lambda n, p, _: bool(_dentro(cont, np.array([[p[a], p[b]]]))[0] and onde(np.array([p]))[0])
            if any(esta(None, (f.center.x, f.center.z, -f.center.y), None) for f in o.data.polygons):
                novo = separa(o, esta); novo['peca'] = num; fino.append(novo)
        if len(o.data.polygons):
            fino.append(o)
    d = malha_de(fino + rodas); d['ext'][:, 3] = 0; d['ao'] = oclusao(d, [d], 40); return (nome + '_longe', d, None)


def com_longe(n):
    p, info = monta(n, 0); return p + [longe(n)], info



def main():
    pasta = os.environ.get('SAIDA', MODELOS); so = os.environ.get('SO', ''); ped = [a for a in sys.argv[1:] if a in MAFIA] or list(MAFIA); carros.CARROS = MAFIA; t0 = time.time()
    if so != 'p':
        if len(ped) > 1:
            fila = list(ped); vivos = []
            while fila or vivos:
                while fila and len(vivos) < 3:
                    vivos.append(subprocess.Popen([sys.executable, __file__, fila.pop(0)], env={**os.environ, 'SO': 'g'}))
                vivos = [p for p in vivos if p.poll() is None]; time.sleep(.2)
        else:
            grava(os.path.join(pasta, f'mafia_{ped[0]}.json'), [(ped[0], monta(ped[0], 1))])
    if so != 'g':
        grava(os.path.join(pasta, 'mafia.json' if len(ped) == len(MAFIA) else 'leve_' + '_'.join(ped) + '.json'), [(n, com_longe(n)) for n in ped])
    print(f'{time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__':
    main()
