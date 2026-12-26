# O que aparece quando o capô e o porta-malas dos carros da máfia abrem numa batida: motores de época, radiador, bateria e a carga escondida.
# Cada função devolve peças já no lugar certo do carro. D = 1: caprichado (carro do jogador); D = 0: poucas faces (trânsito).
from kit_carro import *  # noqa
from kit_motor import *  # noqa: os parafusos daqui são os do motor

material('verde_motor', '#33503a', .0, .46, 0, 0, .5)
material('cinza_motor', '#6d7276', .35, .50)
material('dourado', '#c99a3a', .85, .34)
material('esmalte_m', '#0b0c0e', 0.0, 0.36, 0, 0, .6)
material('juta', '#a98f62', 0.0, 0.9)


def ligacao(a, b, r=.024, sobe=.05):
    """Mangueira do motor até o radiador, com abraçadeiras."""
    a, b = np.array(a, float), np.array(b, float); m = (a + b) / 2 + np.array([0, sobe, 0]); return [cano([a, m, b], r, 'mangueira', 9, .05)] + [abraca(tuple(p + (q - p) * .12), tuple(q - p), r * 1.12) for p, q in ((a, m), (b, m))]


def em_linha(D, n, z0, z1, y0, y1, w=.19, bloco='fundido', cab='fundido', tampa=None, lado=1, filtro='esmalte_m', polia_=.065):
    """Motor em linha: n cilindros de z0 (atrás) a z1 (frente), do cárter (y0) ao topo (y1). Sem tampa = válvulas laterais, velas em cima."""
    L, zc, h, s = z1 - z0, (z0 + z1) / 2, y1 - y0, lado
    if not D:
        return [caixa(0, y0 + h * .44, zc, w, h * .80, L, bloco, .012, 1), caixa(0, y0 + h * .91, zc, w * .80, h * .16, L * .96, tampa or cab, .010, 1), caixa(s * w * .72, y0 + h * .66, zc, w * .38, h * .14, L * .84, 'ferrugem', 0), cilindro((-s * w * .85, y0 + h * .98, zc), .085, .09, 'y', filtro, 9), cilindro((0, y0 + h * .56, z1 + .06), .13, .012, 'z', 'preto', 8)]
    p = L * .94 / n; zs = [z0 + L * .03 + p * (i + .5) for i in range(n)]; yc = y0 + h * .80
    o = [caixa(0, y0 + h * .11, zc - L * .03, w * .66, h * .22, L * .88, 'esmalte_m', .022, 2, afina=(1.25, 1.06)), caixa(0, y0 + h * .225, zc, w * 1.10, .012, L * .97, 'cinza_motor', .003, 1), caixa(0, y0 + h * .50, zc, w, h * .54, L, bloco, .012, 2), caixa(0, y0 + h * .775, zc, w * 1.02, .008, L, 'cobre'), caixa(0, yc + h * .035, zc, w * 1.03, h * .085, L * .995, cab, .010, 2)]
    o += [caixa(-s * w * .505, y0 + h * .46, z0 + L * (.27 + .46 * k), .012, h * .30, L * .40, bloco, .008, 2) for k in (0, 1)] + [parafusos([(-s * w * .515, y0 + h * (.46 + a * .12), z0 + L * (.27 + .46 * k + b * .17)) for k in (0, 1) for a in (-1, 1) for b in (-1, 0, 1)], (-s, 0, 0), .008, .007)]
    o += [parafusos([(q * w * .44, yc + h * .078, z0 + L * .03 + p * i) for q in (1, -1) for i in range(n + 1)], (0, 1, 0), .009, .010)]
    dz = z0 + L * .46; dist = (-s * w * .30, yc + h * .14, dz)
    if tampa:
        o += [caixa(0, yc + h * .095, zc, w * .92, .010, L * .97, 'cinza_motor', .003, 1), caixa(0, yc + h * .15, zc, w * .80, h * .115, L * .94, tampa, .022, 3, afina=(.82, .98)), cilindro((0, yc + h * .225, z0 + L * .80), .024, .030, 'y', 'cromo', 14, b=.005)] + [caixa(0, yc + h * .212, z, .012, .008, L * .22, 'cinza_motor', .002, 1) for z in (z0 + L * .22, z0 + L * .50)]
        velas = [(s * w * .54, y0 + h * .72, z) for z in zs]; vd = (s, .35, 0)
    else:
        o += [caixa(0, yc + h * .085, z, w * .74, .016, p * .52, cab, .006, 1) for z in zs]; velas = [(s * w * .10, yc + h * .10, z) for z in zs]; vd = (0, 1, 0)
    dist = (-s * w * .74, yc + h * .05, dz); o += [cilindro((dist[0], y0 + h * .58, dz), .022, h * .30, 'y', 'cinza_motor', 10), cilindro(dist, .040, .070, 'y', 'preto', 16, b=.010)] + [caixa(-s * w * .60, y0 + h * .50, dz, .07, .05, .05, 'cinza_motor', .010, 1)]
    for i, q in enumerate(velas):
        q = np.array(q); d = np.array(vd, float); d /= np.linalg.norm(d); o += [para(cilindro((0, .018, 0), .0095, .040, 'y', 'vela', 8), d, tuple(q)), cano([q + d * .040, q + d * .075 + np.array([-s * .02, .02, 0]), np.array([dist[0] * .45, yc + h * (.27 if tampa else .20) + .004 * i, (q[2] * .5 + dz * .5)]), np.array([dist[0] + math.cos(i) * .022, dist[1] + .055, dz + math.sin(i) * .022])], .0052, 'cabo_verm' if tampa else 'preto', 5, .07)]
    # escape e admissão do mesmo lado: coletor de ferro e carburador com filtro
    ye, xe = y0 + h * .64, s * w * .84
    o += [cano([(s * w * .50, ye, z), (s * w * .70, ye, z), (xe, ye - .012, z)], .024, 'ferrugem', 9, .04) for z in zs[::2 if n > 6 else 1]] + [cano([(xe, ye - .010, z1 - L * .04), (xe, ye - .014, zc), (xe, ye - .012, z0 + L * .10), (xe * 1.02, ye - .10, z0 + L * .02), (xe * .98, y0 + h * .06, z0 - .02)], .033, 'ferrugem', 11, .05), cano([(s * w * .56, ye + h * .10, z0 + L * .16), (s * w * .66, ye + h * .11, zc), (s * w * .56, ye + h * .10, z1 - L * .16)], .023, 'cinza_motor', 9, .06)]
    cx = s * w * .92; o += move(carburador((0, 0, 0), .085, 'latao' if not tampa else 'cinza_motor', 2), cx, ye + h * .13, zc) + filtro_redondo((cx, ye + h * .13 + .055, zc), .098, .085, filtro, 'papel_filtro')
    # frente: polias, correia, dínamo, bomba d'água, hélice
    yv, yp = y0 + h * .20, y0 + h * .60; gx, gy = -s * w * .80, y0 + h * .46; zz = z1 + .035
    o += [caixa(0, (yv + yp) / 2, z1 + .008, w * .72, (yp - yv) * 1.25, .022, 'cinza_motor', .008, 1), cilindro((0, yp, z1 + .02), .050, .05, 'z', cab, 16, b=.008), cilindro((gx, gy, z1 - .13), .058, .22, 'z', 'esmalte_m', 18, b=.010), cilindro((gx, gy, z1 - .02), .060, .018, 'z', 'cinza_motor', 18)]
    o += polia((0, yv, zz), polia_, .030, 'aco') + polia((0, yp, zz), polia_ * .82, .030, 'aco') + polia((gx, gy, zz), .038, .030, 'aco') + [correia([(0, yv, polia_), (0, yp, polia_ * .82), (gx, gy, .038)], zz, .020)] + move(ventoinha(.165, 4, 'esmalte_m', .20, .06), 0, yp, zz + .045)
    return o


def frente(D, y0, y1, z, larg, saida=None):
    """Colmeia do radiador atrás da grade e a mangueira de cima."""
    o = [caixa(0, (y0 + y1) / 2, z, larg, y1 - y0, .035 if D else .02, 'fosco'), caixa(0, y1 + .014, z, larg + .02, .04, .06, 'latao', .010 if D else 0, 2)]
    if D:
        o += [caixa(0, y, z - .020, larg * .95, .0035, .004, 'cinza_motor') for y in np.linspace(y0 + .015, y1 - .015, 18)] + [caixa(s * larg / 2, (y0 + y1) / 2, z, .018, y1 - y0, .05, 'latao', .004, 1) for s in (1, -1)]
        if saida:
            o += ligacao(saida, (larg * .22, y1 + .005, z - .02))
    return o


def acumulador(x, y, z, D):
    """Bateria de época: caixa preta, tampas de latão e cabos."""
    o = [caixa(x, y + .085, z, .15, .17, .22, 'preto', .008 if D else 0, 1)]
    if D:
        o += [cilindro((x + a, y + .178, z + b), .013, .016, 'y', 'latao', 10) for a in (-.03, .03) for b in (-.065, 0, .065)] + [cilindro((x, y + .182, z + b), .011, .026, 'y', 'aluminio', 8) for b in (-.092, .092)] + [cano([(x, y + .19, z + .092), (x - .06, y + .24, z + .10), (x - .12, y + .12, z + .02)], .009, 'cabo_verm', 7), cano([(x, y + .19, z - .092), (x - .05, y + .22, z - .14), (x - .10, y + .05, z - .16)], .009, 'preto', 7)]
    return o


def caixote(x, y, z, a, h, b, D, mat='madeira', nome=None):
    """Caixote de ripas."""
    if not D:
        return [caixa(x, y + h / 2, z, a, h, b, mat)]
    o = [caixa(x, y + h / 2, z, a * .97, h * .97, b * .97, 'juta')] + [caixa(x, y + h * (k + .5) / 3, z + s * b / 2, a, h * .28, .012, mat, .003, 1) for k in range(3) for s in (1, -1)] + [caixa(x + s * a / 2, y + h * (k + .5) / 3, z, .012, h * .28, b, mat, .003, 1) for k in range(3) for s in (1, -1)] + [caixa(x + a * (k - 1) / 3, y + h, z, a * .28, .012, b, mat, .003, 1) for k in range(3)]
    return o + ([escrita(nome, h * .30, (x, y + h * .5, z - b / 2 - .0075), (-1, 0, 0), (0, 1, 0), 'preto')] if nome else [])


def estojo(x, y, z, D, ang=0.0, e=1.0):
    """Estojo de violino. O que tem dentro ninguém pergunta."""
    cont = [(-.36, -.10), (-.22, -.13), (-.08, -.085), (.10, -.10), (.26, -.055), (.36, -.045), (.36, .045), (.26, .055), (.10, .10), (-.08, .085), (-.22, .13), (-.36, .10)]; cont = [q for q in arredonda([(b, a) for a, b in cont], .05, 3 if D else 1)]
    o = [prisma(cont, 'y', y, y + .11, 'preto')]
    if D:
        bisel(o[0], .012, 2); o += [caixa(x_, y + .07, z_, .028, .030, .010, 'latao', .003, 1) for x_, z_ in ((.118, -.10), (.105, .12))] + [cano([(.105, y + .06, -.03), (.150, y + .065, -.02), (.150, y + .065, .05), (.105, y + .06, .06)], .008, 'couro', 6)]
    return move(gira(amplia(o, e, (0, y, 0)), 'y', ang), x, 0, z)


# ---------------------------------------------------------------- um por carro

def padrino(D):
    """Oito cilindros em linha, comprido e silencioso."""
    return em_linha(D, 8, .92, 1.70, .50, .955, .17, 'cinza_motor', 'aluminio', None, 1, 'esmalte_m', .060)


def bandito(D):
    """V8 de válvulas laterais: o motor preferido de quem precisa sumir."""
    if not D:
        return [caixa(0, .60, 1.27, .26, .26, .62, 'verde_motor', .02, 1)] + [q for s in (1, -1) for q in [gira(caixa(s * .16, .76, 1.27, .17, .07, .60, 'aluminio', .01, 1), 'z', -s * .75, (s * .16, .76, 0))]] + [cilindro((0, .86, 1.27), .10, .09, 'y', 'esmalte_m', 9), cilindro((0, .72, 1.63), .14, .012, 'z', 'preto', 8)]
    m = Motor(); v = MotorV(m, 4, .135, 45, cy=.145, deck=.165, w=.155, cab=.034, bloco='verde_motor', cabecote='aluminio', tampa='aluminio', carter='verde_motor'); L = v.L
    m += [suaviza(prisma([(-.13, .295), (.13, .295), (.10, .345), (-.10, .345)], 'z', -L * .44, L * .44, 'aluminio'), 25)] + carburador((0, .345, 0), .11, 'latao', 2) + filtro_redondo((0, .415, 0), .125, .085, 'esmalte_m')
    frente_v(m, v, L / 2, .070, .046, .165, mat='aco'); v.cabos(m, (0, .33, L * .40), 'preto'); m += [cilindro((0, .355, L * .42), .040, .060, 'y', 'preto', 14, b=.008)]
    v.escapes(m, .024, (.30, .05, -.42), 'ferrugem', desce=.10, sai=.04); o = m.fixo + [q for obs, *_ in m.giram for q in obs]; return move(o, 0, .455, 1.27)


def contrabando(D):
    """Seis cilindros de caminhão, com tampa verde."""
    return em_linha(D, 6, .94, 1.66, .58, 1.075, .20, 'verde_motor', 'verde_motor', 'verde_motor', -1, 'esmalte_m', .068)


def capo(D):
    """V8 com tampas douradas e um filtro do tamanho de uma pizza."""
    if not D:
        return [caixa(0, .58, 1.40, .30, .24, .70, 'azul_motor', .02, 1)] + [gira(caixa(s * .20, .72, 1.40, .15, .09, .66, 'dourado', .015, 1), 'z', -s * .75, (s * .20, .72, 0)) for s in (1, -1)] + [cilindro((0, .845, 1.40), .19, .08, 'y', 'preto', 12), cilindro((0, .70, 1.80), .17, .012, 'z', 'preto', 8)]
    m = Motor(); v = MotorV(m, 4, .145, 45, cy=.150, deck=.180, w=.160, cab=.062, bloco='azul_motor', cabecote='azul_motor', tampa='dourado', carter='azul_motor'); L = v.L
    m += [suaviza(prisma([(-.150, .335), (.150, .335), (.125, .370), (-.125, .370)], 'z', -L * .46, L * .46, 'azul_motor'), 25)] + carburador((0, .368, 0), .135, 'latao', 4) + filtro_redondo((0, .425, 0), .215, .085, 'preto', nome='OTTO') + [cano([(0, .465, .20), (0, .462, .30), (.03, .455, .40)], lambda t: .038 - .008 * t, 'preto', 12, .05)]
    frente_v(m, v, L / 2, .080, .052, .175, mat='aco'); v.cabos(m, (0, .37, -L * .44), 'preto'); m += [cilindro((0, .40, -L * .46), .044, .070, 'y', 'preto', 16, b=.010)]; v.letreiro(m, 'CAPO 320', .042, 'preto')
    v.escapes(m, .026, (.34, .04, -.48), 'ferrugem', desce=.12, sai=.05); o = m.fixo + [q for obs, *_ in m.giram for q in obs]; return move(o, 0, .425, 1.42)


def diva(D):
    """Quatro cilindros de corrida: dois comandos, tampas vermelhas e quatro cornetas."""
    if not D:
        return [caixa(0, .50, 1.10, .20, .30, .56, 'cinza_motor', .015, 1)] + [caixa(s * .065, .675, 1.10, .085, .06, .55, 'vermelho', .02, 1) for s in (1, -1)] + [caixa(-.17, .62, 1.10, .11, .09, .42, 'aluminio', .01, 1), caixa(.17, .56, 1.10, .10, .07, .46, 'ferrugem', 0), cilindro((0, .52, 1.42), .13, .012, 'z', 'preto', 8)]
    n, z0, z1, y0 = 4, .83, 1.37, .33; L, zc = z1 - z0, (z0 + z1) / 2; p = L * .93 / n; zs = [z0 + L * .035 + p * (i + .5) for i in range(n)]
    o = [caixa(0, y0 + .045, zc, .15, .09, L * .92, 'aluminio', .015, 2, afina=(1.2, 1.05)), caixa(0, y0 + .165, zc, .18, .16, L, 'cinza_motor', .012, 2)] + [caixa(0, y0 + .10 + k * .03, zc, .186, .008, L * .9, 'cinza_motor', .003, 1) for k in range(4)] + [caixa(0, y0 + .275, zc, .20, .075, L, 'aluminio', .010, 2)] + move(tampa_dohc(L, .215, 0, 'vermelho', n, p, 'preto', 'aluminio'), 0, y0 + .31, zc)
    o += [escrita('BIALBERO', .040, (s * .064, y0 + .3695, zc), (0, 0, -s), (-s, 0, 0), 'branco') for s in (1, -1)]
    for i, z in enumerate(zs):                                            # admissão de um lado, escape do outro
        o += [cano([(-.10, y0 + .285, z), (-.15, y0 + .295, z), (-.175, y0 + .300, z)], .021, 'aluminio', 10, .03), cano([(.10, y0 + .265, z), (.155, y0 + .245, z), (.185, y0 + .16, z - .03), (.20, y0 + .06, zc - .10 + (i - 1.5) * .03), (.20, y0 + .02, z0 - .02)], .0185, 'inox', 10, .04)] + [gira(move(corneta(.036, .075, 'aluminio'), -.235, y0 + .300, z), 'z', PI / 2, (-.235, y0 + .300, z))]
        o += [cano([(0, y0 + .385, z), (-.02, y0 + .43, z - .02), (-.03, y0 + .42, z0 - .02), (-.03, y0 + .34, z0 - .045)], .0055, 'cabo_verm', 5, .06)]
    for z in (zs[0] + p / 2, zs[2] + p / 2):
        o += [caixa(-.205, y0 + .300, z, .065, .085, p * 1.75, 'aluminio', .012, 2), caixa(-.205, y0 + .355, z, .055, .030, p * 1.3, 'latao', .008, 1), cilindro((-.205, y0 + .245, z), .024, .035, 'y', 'latao', 10)]
    yv, yp, zz = y0 + .09, y0 + .22, z1 + .032; o += [cilindro((-.03, y0 + .325, z0 - .045), .034, .05, 'z', 'preto', 14, b=.006), cilindro((.125, y0 + .14, z1 - .08), .046, .14, 'z', 'esmalte_m', 16, b=.008)] + polia((0, yv, zz), .055, .026) + polia((0, yp, zz), .046, .026) + polia((.125, y0 + .14, zz), .032, .026) + [correia([(0, yv, .055), (0, yp, .046), (.125, y0 + .14, .032)], zz, .018)] + move(ventoinha(.14, 5, 'esmalte_m', .2, .05), 0, yp, zz + .04)
    return o


def palermo(D):
    """Dois cilindros a ar, atrás, com a turbina que faz o barulhinho dele."""
    if not D:
        return [caixa(0, .48, -1.28, .26, .22, .26, 'cinza_motor', .02, 1), caixa(-.05, .64, -1.33, .30, .16, .14, 'esmalte_m', .03, 1), cilindro((.16, .62, -1.30), .055, .16, 'y', 'esmalte_m', 9), cilindro((0, .36, -1.42), .055, .40, 'x', 'ferrugem', 8)]
    z = -1.27; o = [caixa(0, .46, z, .24, .20, .24, 'aluminio', .020, 2), caixa(0, .36, z, .20, .06, .22, 'cinza_motor', .015, 2)] + [caixa(0, .57 + k * .012, z + .02, .25, .005, .20, 'cinza_motor', .002, 1) for k in range(8)] + [caixa(0, .685, z + .02, .24, .045, .19, 'aluminio', .014, 2), caixa(0, .715, z + .02, .19, .030, .15, 'esmalte_m', .012, 2)]
    o += [suaviza(giro([(.115, -.02), (.125, .0), (.125, .055), (.100, .075), (.030, .078), (.0, .078)], 'z', (-.045, .585, -1.485), 'esmalte_m', 26, tampa=False), 40), caixa(-.045, .585, -1.44, .26, .24, .07, 'esmalte_m', .030, 3)] + [caixa(-.045 + math.cos(a) * .062, .585 + math.sin(a) * .062, -1.494 - 0, .016, .016, .006, 'interno', .004, 1) for a in np.linspace(0, 2 * PI, 13)[:-1]]
    o += polia((0, .385, -1.455), .060, .026, 'aco', vira=True) + polia((-.045, .585, -1.50), .040, .024, 'aco', vira=True) + [gira(correia([(0, .385, .060), (.045, .585, .040)], 1.478, .018, .008), 'y', PI)] + [cilindro((.150, .640, -1.36), .060, .17, 'y', 'esmalte_m', 18, b=.012), cilindro((.150, .732, -1.36), .030, .016, 'y', 'cromo', 12), cano([(.150, .56, -1.36), (.12, .53, -1.34), (.08, .60, -1.30), (.04, .66, -1.28)], .022, 'mangueira', 9, .03)]
    o += carburador((.02, .735, -1.26), .062, 'latao', 2) + [cano([(-.06, .43, -1.38), (-.10, .36, -1.42), (-.17, .33, -1.44)], .018, 'ferrugem', 8, .04), cano([(.06, .43, -1.38), (.10, .36, -1.42), (.17, .33, -1.44)], .018, 'ferrugem', 8, .04), cilindro((0, .335, -1.45), .050, .42, 'x', 'ferrugem', 16, b=.014)]
    o += [cano([(-.10, .66, -1.24), (-.16, .70, -1.30), (-.17, .60, -1.38)], .005, 'cabo_verm', 5), cilindro((-.17, .55, -1.36), .026, .09, 'y', 'alu_escuro', 12), parafusos([(s * .10, .712, z + .02 + k * .07) for s in (1, -1) for k in (-1, 1)], (0, 1, 0), .008, .008)]
    return o


# ---------------------------------------------------------------- a parte de baixo, que aparece quando o carro capota

def chassi(c, y, meia, z0, z1, eixo_t, eixo_d, bitola, D, escape=1, quadro=True, motor_atras=False):
    """Longarinas, travessas, cardã, diferencial, feixes de mola, eixo da frente e escapamento."""
    n = 8 if D else 5; o = []; yt, yd = y + .02, y - .01
    if quadro:
        o += [caixa(s * meia, y, (z0 + z1) / 2, .075, .105, z1 - z0, 'fosco', .010 if D else 0, 1) for s in (1, -1)] + [caixa(0, y, z0 + (z1 - z0) * k, meia * 2, .07, .07, 'fosco', .008 if D else 0, 1) for k in ((.02, .24, .46, .68, .90, .985) if D else (.02, .40, .97))]
    o += [tubo([(-bitola + .10, yt, eixo_t), (bitola - .10, yt, eixo_t)], .036, 'fosco', n), giro([(.004, -.125), (.070, -.105), (.115, -.030), (.115, .030), (.070, .105), (.004, .125)], 'z', (0, yt, eixo_t), 'ferro', 14 if D else 7, tampa=False), tubo([(-bitola + .12, yd, eixo_d), (-meia * .8, yd - .045, eixo_d), (meia * .8, yd - .045, eixo_d), (bitola - .12, yd, eixo_d)], .030, 'fosco', n)]
    if not motor_atras:
        o += [tubo([(0, yt - .005, eixo_t + .12), (0, yt + .015, eixo_d - .72)], .032, 'ferro', n)]
    if D:
        for s in (1, -1):
            for ze, yy in ((eixo_t, yt), (eixo_d, yd - .02)):
                o += [malha([(s * (meia + .10) + a * .028, yy + .045 - .085 * (1 - (2 * t - 1) ** 2) * (k + 1) * .30 + b * .006, ze + (t - .5) * (1.0 - k * .26)) for t in np.linspace(0, 1, 9) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(8) for j in range(4)], 'ferro') for k in range(3)]
        o += [cilindro((0, yt + .02, eixo_d - .74), .055, .16, 'z', 'ferro', 14, b=.010)] if not motor_atras else []
    if escape:
        x = escape * meia * .55; o += [tubo(resample([(x * .8, y - .04, eixo_d - .45), (x, y - .055, (eixo_d + eixo_t) / 2 + .2), (x, y - .055, eixo_t + .42)], .3 if D else .8, alisa=1 if D else 0), .024, 'ferrugem', n), giro([(.024, -.34), (.068, -.29), (.075, -.20), (.075, .20), (.068, .29), (.024, .34)], 'z', (x, y - .06, (eixo_d + eixo_t) / 2 - .15), 'ferrugem', 14 if D else 7, tampa=False)]
    c.fixo += o


MOTOR = dict(padrino=padrino, bandito=bandito, contrabando=contrabando, capo=capo, diva=diva, palermo=palermo)


def cofre(c, nome, *coisas):
    """Motor e companhia no vão do capô. Na versão caprichada o motor é uma peça à parte: só é desenhado quando dá para ver."""
    if not c.corta:
        return
    m = rotula(MOTOR[nome](c.det), 'motor'); outras = [q for l in coisas for q in l]
    for ob in m + outras:
        ob['vao'] = 1
    c.fixo += outras
    if c.det:
        c.motor += m
    else:
        c.fixo += m


def carga(c, *coisas):
    """O que vai escondido no porta-malas."""
    if c.corta:
        o = [q for l in coisas for q in l]
        for ob in o:
            ob['vao'] = 1
        c.fixo += o
