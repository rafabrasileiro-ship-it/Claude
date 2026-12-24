"""Veículos recuperados e refeitos: Frostbite (rali de neve), Rustbucket (picape de sucata), Hauler 4x4 (guincho), Swamp Rat (carro-barco do pântano) e Sandcrawler (blindado do deserto)."""
from especiais import *

def no_da_roda(M, n0, x, y, z, f):
    """Acrescenta peças às duas rodas criadas a partir do nó n0; f() desenha no referencial da roda (eixo em y, face para +y)."""
    for i, sg in enumerate((1, -1)):
        o = M.cur, M.free; M.cur = n0 + i; M.free = 255
        with M.at(x, sg * y, z, 0, 0, 0 if sg > 0 else pi): f()
        M.cur, M.free = o

def corrente(M, r, w, n=7, t=.013):
    """Corrente de neve sobre o pneu: travessas em zigue-zague e dois anéis laterais."""
    h = w / 2; rb = r * .80; n = n if Q > .8 else 7
    for i in range(n):
        a, b = 2 * pi * i / n, 2 * pi * (i + .5) / n; P = []
        for u, rr, yy in ((0, rb, h * 1.10), (.12, r * .96, h * 1.05), (.30, r + .030, h * .62), (.50, r + .034, 0), (.70, r + .030, -h * .62), (.88, r * .96, -h * 1.05), (1, rb, -h * 1.10)): q = a + (b - a) * u; P.append((math.cos(q) * rr, yy, math.sin(q) * rr))
        if i % 2: P = [(x, -y, z) for x, y, z in P]
        M.tube(P, t, 'steel', 4, smooth=False, wear=0, ang=100)
    for s in (1, -1): M.tube([(math.cos(q) * rb, s * h * 1.10, math.sin(q) * rb) for q in np.arange(16) * pi / 8], t, 'steel', 4, 1, closed=True, smooth=False, wear=0, ang=100)

def parabarro(M, k, x, z, r, L, H, w=.13, mat='paint', seg=22, n=5., a0=-.10, a1=pi + .10):
    """Para-lama quadrado de rali: salta da lateral numa caixa de meia-largura L e altura H em volta do arco de raio r."""
    q = k.hit('+y', x, z + r + .05); yb = q[0][1]; V = []; seg = qs(seg, 12)
    for a in np.linspace(a0, a1, seg):
        c, s = math.cos(a), math.sin(a); R = (abs(c / L) ** n + (max(s, 0) / H) ** n) ** (-1 / n); p = lambda rr, y: (x + c * rr, y, z + s * rr)
        V.append([p(r, yb - .12), p(r, yb + w), p(r + .022, yb + w + .006), p(max(R - .015, r + .04), yb + w * .94), p(R + .02, yb + w * .55), p(R + .055, yb - .02), p(R + .055, yb - .12)])
    with M.mirror(): M.loft(V, mat, ang=40, wear=.6)
    return yb

def estilhaco(M, x, r, L, H, w, yb, a0, a1, s0, s1, mat='white', n=5., off=.005):
    """Lasca de gelo pintada no para-lama de parabarro(): larga (s0..s1, de 0 = borda da roda a 3 = junto à carroceria) no ângulo a0 e terminando em ponta em a1."""
    P = []; m = 4; ns = qs(7, 5)
    for i, a in enumerate(np.linspace(a0, a1, ns)):
        c, q = math.cos(a), math.sin(a); R = (abs(c / L) ** n + (max(q, 0) / H) ** n) ** (-1 / n); u = 1 - i / (ns - 1) * .985; mid = (s0 + s1) / 2; h = (s1 - s0) / 2 * u
        A = np.array([(r + .022, w + .006), (max(R - .015, r + .04), w * .94), (R + .02, w * .55), (R + .055, -.02)]); f = lambda t: np.array([np.interp(t, range(4), A[:, 0]), np.interp(t, range(4), A[:, 1])])
        T = np.linspace(mid - h, mid + h, m); pt = lambda t, o: (lambda b, k: (x + c * (b[0] + o * k), yb + b[1] + o * (1 - k * .5), r + q * (b[0] + o * k)))(f(t), min(t, 1.6) / 1.6)
        P.append([pt(t, off) for t in T] + [pt(t, -.012) for t in T[::-1]])
    with M.mirror(): M.loft(P, mat, ang=40, wear=.2)

def neve(M, c, r, k=(1.6, 1., .42)): M.ball(c, r, 'snow', 12, 6, -.15, k=k)

# ================================================================ Frostbite: rali de neve com tração integral
def frostbite(M):
    X0, X1 = -1.94, 2.0; ax = (-1.22, 1.28); r, w = .42, .30; ra = .50
    k = body(X0, X1, [(X0, 1.02), (-1.7, 1.085), (.55, 1.115), (.82, 1.10), (1.5, 1.045), (1.88, .985), (X1, .92)], [(X0, .97), (-1.2, 1.02), (.6, 1.02), (1.5, .965), (X1, .885)], [(X0, .82), (0, .845), (X1, .805)],
             [(X0, .72), (X1, .69)], [(X0, .865), (0, .88), (X1, .845)], [(X0, .52), (-1.55, .42), (1.5, .40), (X1, .47)], .84, rn=(.24, .28), p=(6, 6), rs=.045, crown=.78, hw=.88, rc=.07, n=48)
    c = cabin(1.02, 1.63, [(1.02, -1.80), (1.63, -1.46)], [(1.02, .74), (1.63, .12)], [(1.02, .80), (1.25, .775), (1.63, .675)], rc=.11, bow=(.04, .10), crown=.03, re=.075, barrel=.022)
    for x in ax: well(k, x, r, ra, .72, .52)
    k.add(M); c.add(M); yb = .88
    for x in ax: yb = parabarro(M, k, x, r, ra, .60, .635, .135)
    yw = yb + .135 - w / 2 - .02
    for a0, a1, s0, s1 in ((-.09, 1.02, .05, 1.15), (-.09, 1.46, 1.05, 2.05), (-.09, 1.14, 1.95, 2.95)): estilhaco(M, ax[1], ra, .60, .635, .135, yb, a0, a1, s0, s1)
    for a0, a1, s0, s1 in ((pi + .09, 1.95, .05, 1.15), (pi + .09, 1.62, 1.05, 2.05), (pi + .09, 2.05, 1.95, 2.95)): estilhaco(M, ax[0], ra, .60, .635, .135, yb, a0, a1, s0, s1)
    for x, a, b in ((ax[1], pi + .09, 2.62), (ax[0], -.09, .52)): estilhaco(M, x, ra, .60, .635, .135, yb, a, b, .05, 1.4, 'blue')
    for i, x in enumerate(ax):
        n0 = len(M.nodes); wheel(M, x, yw, r, r, w, 'cinco', 'cravo', r * .60, steer=i == 1, mrim='white', seg=26); no_da_roda(M, n0, x, yw, r, lambda: corrente(M, r, w))
    susp(M, ax, yw - .10, r, .56, .44, mat='hazard')
    # vidros com linha de base única
    zb = 1.085; t = 1.55
    for P in ([(-.56, zb), (.40, zb), (.06, t), (-.55, t)], [(-1.50, zb), (-.66, zb), (-.65, t), (-1.32, t)]): glass(M, c, '+y', P, True, .035)
    glass(M, c, '+x', arco(.62, zb + .004, 1.13) + [(.53, t), (-.53, t)]); wipers(M, c, 1.135); glass(M, c, '-x', [(-.60, zb + .06), (.60, zb + .06), (.53, t), (-.53, t)])
    # pintura de gelo: estilhaços brancos e azul-escuros subindo da soleira, do bico e do teto
    G = [(-.60, .46), (.66, .46), (.66, .80), (.55, .66), (.46, .93), (.36, .70), (.24, .86), (.14, .62), (-.04, .93), (-.16, .66), (-.30, .88), (-.42, .62), (-.52, .80), (-.60, .66)]
    k.patch(M, '+y', G, 'white', .004, .002, .07, both=True); k.patch(M, '+y', [(-.60, .46), (.66, .46), (.66, .56), (.50, .52), (.42, .68), (.28, .54), (.12, .52), (-.06, .72), (-.18, .54), (-.42, .50), (-.60, .56)], 'blue', .007, .002, .07, both=True)
    k.patch(M, '+z', [(1.90, -.68), (1.90, .68), (1.50, .70), (1.66, .52), (1.18, .46), (1.52, .30), (1.36, .20), (1.62, .06), (1.10, -.04), (1.54, -.18), (1.30, -.30), (1.60, -.42), (1.02, -.52), (1.56, -.70)], 'white', .004, .002, .07)
    c.patch(M, '+z', [(.06, -.55), (.06, .55), (-.24, .55), (-.10, .40), (-.52, .30), (-.18, .16), (-.38, .04), (-.12, -.10), (-.60, -.22), (-.20, -.34), (-.30, -.55)], 'white', .004, .002, .08)
    # frente: grade larga, quatro faróis quadrados, barra de quatro auxiliares e protetor de cárter
    z = .80; k.patch(M, '+x', rrect_at(0, z, 1.58, .21), 'gasket', .006, .008, .05, r=.03); slats(M, k, '+x', -.36, .36, z - .09, z + .09, 5, 'iron', 0, .014, .014)
    for s in (1, -1):
        rectlamp(M, k, '+x', s * .67, z, .20, .15, 'lamp', 'black'); rectlamp(M, k, '+x', s * .455, z, .15, .15, 'lamp', 'black'); k.patch(M, '+x', rrect_at(s * .64, .60, .20, .05), 'amber', .02, .008, .05, r=.01)
        rectlamp(M, k, '-x', s * .62, .82, .32, .15, 'tail', 'black'); k.patch(M, '-x', rrect_at(s * .49, .82, .07, .13), 'white', .024, .005, .05, r=.01)
    bumper(M, k, True, .555, .20, .9, .10, 'plastic', wrap=.20); bumper(M, k, False, .58, .20, .9, .09, 'plastic', wrap=.24); k.patch(M, '+x', rrect_at(0, .555, .84, .11), 'grille', .125, .006, .06, r=.02)
    M.loft([[(2.04, y, a) for y, a in ((-.62, .44), (.62, .44), (.62, .475), (-.62, .475))], [(1.62, y, a) for y, a in ((-.50, .29), (.50, .29), (.50, .325), (-.50, .325))], [(1.10, y, a) for y, a in ((-.46, .28), (.46, .28), (.46, .315), (-.46, .315))]], 'steel', ang=20); rivets(M, [(1.84, y, .372) for y in (-.45, -.15, .15, .45)], (.33, 0, -.94), .02, .014)
    M.tube([(2.02, -.66, .66), (2.16, -.58, .70), (2.16, .58, .70), (2.02, .66, .66)], .026, 'black', 8)
    for y in (-.45, -.15, .15, .45): lamp(M, (2.24, y, .86), .125, (1, 0, .03), 'black'); M.lathe([(-.12, .03), (-.08, .10), (0, .132)], (2.23, y, .86), (1, 0, .03), 'white', 14, ang=60, cap=(1, 0)); M.tube([(2.16, y, .70), (2.18, y, .78)], .018, 'black', 6, smooth=False)
    # capô com respiros e tomada de ar
    for s in (1, -1):
        k.patch(M, '+z', [(1.02, s * .30), (1.36, s * .28), (1.36, s * .58), (1.02, s * .62)], 'gasket', .008, .006, .06, r=.03)
        for i in range(4): x = 1.07 + i * .082; q = k.hit('+z', x, s * .445); M.box(q[0] + [0, 0, .018], (.060, .28, .012), 'paint', .003, r=(0, .42, 0))
    M.loft([[(.98, a, 1.10 + b) for a, b in rrect(.30, .02, .008)], [(1.12, a, 1.145 + b) for a, b in rrect(.40, .11, .03)], [(1.42, a, 1.12 + b) for a, b in rrect(.42, .12, .03)]], 'paint', ang=45); M.box((1.424, 0, 1.12), (.010, .35, .075), 'gasket', 0)
    snorkel(M, .50, .84, 1.02, 1.74)
    # portas, soleira de alumínio e estribos
    k.line(M, '+y', [(.60, 1.0), (.62, .60), (.56, .48), (-.58, .48), (-.61, .60), (-.61, 1.01)], .012, both=True); handle(M, k, -.46, .925, 'black'); mirror_(M, .46, .77, 1.16, 'black', .12, 1.05)
    with M.mirror(): M.box((.02, .90, .415), (1.16, .13, .05), 'checker', .012); [M.box((x, .86, .455), (.05, .10, .07), 'black', .008) for x in (-.40, .44)]
    k.line(M, '+z', [(1.78, -.66), (.92, -.70), (.92, .70), (1.78, .66)], .011); k.line(M, '-x', [(-.62, .70), (.62, .70), (.68, .95), (-.68, .95)], .011, closed=True); plate(M, k, '-x', 0, .82, .34)
    # teto: bagageiro com esquis, pá, corda, caixa e barra de luz; o centro fica livre para a arma
    zr = 1.76
    with M.mirror():
        M.tube([(-1.44, .60, zr), (-1.36, .60, zr + .012), (-.06, .60, zr + .012), (.02, .60, zr)], .020, 'black', 7); [M.box((x, .615, zr - .06), (.05, .035, .12), 'black', .006) for x in (-1.36, -.70, -.06)]
        for j, m in enumerate(('red', 'white')):      # par de esquis de cada lado, pontas curvas
            y = .43 + j * .085; M.sweep([(-1.92, y, zr + .040), (-1.70, y, zr + .032), (-.90, y, zr + .032), (.06, y, zr + .032), (.24, y, zr + .055), (.36, y, zr + .115)], [(-.034, -.008), (.034, -.008), (.034, .008), (-.034, .008)], m, up=(0, 0, 1), wear=.2); M.box((-.86, y, zr + .055), (.22, .050, .030), 'black', .006)
        for x in (-1.28, -.20): M.box((x, .475, zr + .062), (.05, .20, .014), 'black', .004)
    for x in (-1.40, -.98, -.52, -.04): M.tube([(x, -.60, zr), (x, .60, zr)], .017, 'black', 6, smooth=False)
    M.box((-.86, 0, zr + .022), (.92, .70, .022), 'checker', .004)
    ledbar(M, .10, zr + .02, 1.02, .085); [M.box((.07, y, zr - .05), (.03, .04, .11), 'black', .005) for y in (-.40, .40)]
    M.tube([(-1.34, -.66, zr + .03), (-.10, -.66, zr + .03)], .016, 'wood', 6, smooth=False); M.box((-1.46, -.66, zr + .035), (.26, .19, .018), 'steel', .006, r=(0, .10, 0)); M.tube([(-.12, -.72, zr + .03), (-.12, -.60, zr + .03)], .016, 'wood', 6, smooth=False)      # pá de neve
    M.tube([(-.62 + math.cos(a) * .11, .70, zr - .10 + math.sin(a) * .11) for a in np.arange(12) * pi / 6], .030, 'orange', 7, 2, closed=True)                                       # corda
    # aerofólio alto de rali e para-barros vermelhos
    with M.mirror(): M.prism([(-1.78, 1.12), (-1.56, 1.16), (-1.80, 1.66), (-2.06, 1.66)], 'xz', .56, .60, 'paint', .008); M.prism([(-2.14, 1.55), (-1.62, 1.55), (-1.66, 1.80), (-2.16, 1.86)], 'xz', .735, .757, 'paint', .006)
    M.prism([(-2.12, 1.700), (-1.66, 1.640), (-1.66, 1.662), (-1.88, 1.712), (-2.13, 1.745)], 'xz', -.74, .74, 'paint', .006); M.prism([(-2.16, 1.815), (-1.92, 1.765), (-1.92, 1.782), (-2.17, 1.845)], 'xz', -.735, .735, 'white', .004)
    with M.mirror(): flap(M, -1.76, yw - .01, .56, .32, .40, 'red'); flap(M, .73, yw - .01, .50, .28, .34, 'red')
    M.box((-2.02, 0, .46), (.10, .60, .14), 'iron', .015); [M.lathe([(-.02, .045), (0, .060), (.02, .045), (0, .032), (-.02, .045)], (-2.10, s * .24, .46), (0, 1, 0), 'red', 12) for s in (1, -1)]
    tip(M, -2.02, -.56, .44, .045); tip(M, -2.02, -.44, .44, .045); M.tube([(-1.30, .30, 1.66), (-1.62, .30, 2.02)], .006, 'black', 5, smooth=False)
    for q, r_ in (((2.10, .52, .665), .07), ((2.08, -.30, .665), .09), ((1.34, .0, 1.185), .06), ((-1.18, .58, 1.80), .08), ((-.30, -.42, 1.80), .07), ((-2.06, .40, .69), .07), ((-1.98, -.62, 1.70), .06)): neve(M, q, r_)
    c.patch(M, '+z', [(-1.30, -.12), (-.66, -.12), (-.66, .12), (-1.30, .12)], 'slot', .004, .002, .08); k.patch(M, '+y', [(-.52, .945), (.52, .945), (.52, .985), (-.52, .985)], 'slot', .004, .002, .08, both=True)

# ================================================================ Rustbucket: picape de fazenda antiga, remendada com o que apareceu
def paralama(M, x, z, r, y0, y1, a0, a1, mat, t=.11, seg=20, s=1, cauda=0.):
    """Para-lama antigo, abaulado: arco de raio r; y1 = borda de fora (caída), y0 = lado de dentro, embutido no capô. cauda alonga a ponta de trás."""
    P = []; w = y1 - y0
    for a in np.linspace(a0, a1, qs(seg, 11)):
        c, n = math.cos(a), math.sin(a); e = 1 + cauda * max(0, -c) ** 3; f = lambda R, y: (x + c * R * e, s * y, z + n * R)
        P.append([f(r, y0), f(r, y1 - .035), f(r - .018, y1 - .012), f(r, y1 + .004), f(r + t * .40, y1 - .004), f(r + t * .78, y1 - w * .15), f(r + t, y1 - w * .40), f(r + t * 1.05, y0 + w * .25), f(r + t, y0)])
    M.loft(P, mat, ang=42, wear=.6)

def tabua(M, a, b, h, t=.028, mat='wood', gira=0.):
    """Tábua entre dois pontos, com a face larga (h) na vertical."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); M.box((a + b) / 2, (L, t, h), mat, 0, r=(gira, -math.asin(d[2] / L), math.atan2(d[1], d[0])))

def galinha(M, x, y, z, rz=0., k=1.):
    with M.at(x, y, z, 0, 0, rz, k):
        M.ball((0, 0, .13), .11, 'cream', 12, 7, k=(1.25, .85, 1.)); M.ball((-.13, 0, .19), .06, 'cream', 8, 5, k=(1.2, .5, 1.2)); M.tube([(.09, 0, .17), (.13, 0, .25), (.14, 0, .30)], [.055, .040, .036], 'cream', 8); M.ball((.145, 0, .315), .042, 'cream', 8, 5)
        M.cyl((.18, 0, .312), (.225, 0, .300), .016, 'amber', .002, seg=6); M.box((.145, 0, .362), (.07, .012, .035), 'red', .003); M.box((.175, 0, .275), (.02, .012, .035), 'red', .003)

def rustbucket(M):
    ax = (-1.72, 1.66); rr, rf = .44, .40; wr, wf = .30, .25; yr, yf = .80, .78; zd = .98                      # zd = piso da carroceria de madeira
    # capô estreito com a lateral aberta e motor à mostra
    h = body(.46, 2.36, [(.46, 1.135), (1.5, 1.125), (2.1, 1.075), (2.36, 1.0)], [(.46, 1.02), (1.6, 1.0), (2.36, .90)], [(.46, .60), (1.2, .47), (2.36, .33)], [(.46, .80), (2.36, .74)], [(.46, .62), (1.2, .49), (2.36, .35)], [(.46, .50), (2.36, .48)], [(.46, .60), (1.2, .46), (2.36, .32)], rn=(.05, .20), p=(8, 3.2), rs=.13, crown=.60, hw=.72, rc=.20, n=34, mat='worn')
    h.cut_box((1.34, 0, .80), (.86, 1.4, .27), 'gasket')
    # cabine arredondada dos anos 40
    b = body(-.80, .70, 1.10, 1.05, .78, .78, .80, .47, .74, rn=(.16, .12), p=(4, 5), rs=.07, crown=.7, hw=.88, rc=.08, n=22, mat='worn')
    c = cabin(1.06, 1.74, [(1.06, -.76), (1.45, -.72), (1.74, -.55)], [(1.06, .62), (1.74, .28)], [(1.06, .76), (1.45, .73), (1.74, .60)], rc=.22, bow=(.05, .07), crown=.055, re=.13, barrel=.02, mat='worn')
    with M.textura(1.02, True): h.add(M, 40); b.add(M, 40); c.add(M, 40)
    # para-lamas: o da direita veio de outro carro
    with M.textura(1.02, True): paralama(M, ax[1], rf, rf + .075, .30, .95, -.20, pi + .22, 'worn', cauda=.16)
    paralama(M, ax[1], rf, rf + .075, .30, .95, -.20, pi + .22, 'zinc', s=-1, cauda=.16)
    with M.mirror():
        M.box((.12, .80, .40), (1.86, .26, .045), 'checker', .012); M.box((.12, .925, .385), (1.86, .025, .075), 'rust', .006); [M.box((x, .62, .42), (.07, .30, .05), 'iron', .008) for x in (-.62, .20, .86)]      # estribos
    # rodas: tala fina na frente, mais largas atrás
    wheel(M, ax[1], yf, rf, rf, wf, 'aco', 'rua', rf * .62, steer=True, mrim='rust', seg=26); wheel(M, ax[0], yr, rr, rr, wr, 'aco', 'cravo', rr * .56, mrim='rust', seg=26)
    M.cyl((ax[1], -.70, rf), (ax[1], .70, rf), .045, 'iron', seg=9)
    with M.mirror(): shock(M, (ax[1] - .05, .52, rf + .03), (ax[1] - .10, .40, .84), mat='hazard'); M.tube([(ax[1], .56, rf), (.86, .40, .50)], .026, 'rust', 6, smooth=False)
    # chassi, eixo traseiro com feixe de molas
    with M.mirror(): M.box((-.30, .36, .54), (4.9, .08, .14), 'rust', .012)
    for x in (-2.55, -1.25, .60, 2.0): M.box((x, 0, .54), (.09, .72, .10), 'rust', .01)
    axle(M, ax[0], rr, yr - .16, .15, .06)
    # vidros: para-brisa bipartido, um canto trincado remendado com fita
    zb, t = 1.115, 1.60
    for s in (1, -1): glass(M, c, '+x', [(s * .025, zb), (s * .60, zb), (s * .50, t), (s * .025, t)], r=.05, frame='rust')
    glass(M, c, '+y', [(-.44, zb), (.44, zb), (.24, t), (-.42, t)], True, .06, 'gasket'); glass(M, c, '-x', [(-.40, 1.20), (.40, 1.20), (.36, 1.56), (-.36, 1.56)], r=.10)
    c.line(M, '+x', [(-.58, 1.46), (-.44, 1.34), (-.50, 1.20)], .028, 'zinc', .018); c.line(M, '+x', [(-.44, 1.34), (-.28, 1.30)], .024, 'zinc', .018)
    M.loft([[(.24, y, z) for y, z in ((-.50, 1.685), (.50, 1.685), (.50, 1.715), (-.50, 1.715))], [(.38, y, z) for y, z in ((-.57, 1.655), (.57, 1.655), (.57, 1.680), (-.57, 1.680))], [(.58, y, z) for y, z in ((-.60, 1.575), (.60, 1.575), (.60, 1.594), (-.60, 1.594))]], 'rust', ang=30); M.tube([(.40, .0, 1.56), (.52, .0, 1.60)], .012, 'iron', 5, smooth=False)       # quebra-sol
    # portas: a da direita é de outra picape
    D = [(.52, 1.08), (.56, .70), (.50, .53), (-.46, .53), (-.52, .66), (-.52, 1.08)]
    b.line(M, '+y', D, .014, both=True); b.patch(M, '-y', [(.50, 1.03), (.535, .70), (.48, .555), (-.44, .555), (-.495, .66), (-.495, 1.03)], 'indust', .006, .004, .07, r=.03); b.patch(M, '-y', [(-.30, .60), (.02, .58), (.06, .74), (-.24, .78)], 'rust', .011, .003, .06)
    b.patch(M, '+y', [(-.40, .58), (.10, .56), (.14, .76), (-.34, .80)], 'zinc', .008, .004, .06); q = b.hit('+y', -.13, .68)[0][1]; rivets(M, [(x, q + .012, z) for x in (-.33, -.13, .07) for z in (.605, .745)], (0, 1, 0), .016, .010)
    for s in (1, -1): y = b.hit('+y' if s > 0 else '-y', -.38, .94)[0][1]; M.cyl((-.38, y, .94), (-.38, y + s * .05, .94), .016, 'chrome', seg=7); M.box((-.33, y + s * .055, .94), (.13, .018, .026), 'chrome', .006)
    M.tube([(.50, .78, 1.12), (.56, .94, 1.20)], .014, 'iron', 6, smooth=False); M.cyl((.575, .97, 1.24), (.555, .97, 1.24), .085, 'chrome', seg=14); M.cyl((.555, .97, 1.24), (.545, .97, 1.24), .075, 'glass', seg=14)
    # grade alta de barras verticais, faróis em bojos (o direito é um farol de milha amarelo)
    h.patch(M, '+x', fillet(np.array([(-.24, .56), (.24, .56), (.27, .88), (.14, .97), (-.14, .97), (-.27, .88)]), .05, 3), 'gasket', .006, .006, .05); slats(M, h, '+x', -.20, .20, .585, .93, 8, 'steel', 1, .016, .014); h.line(M, '+x', [(-.255, .56), (.255, .56), (.285, .88), (.145, .985), (-.145, .985), (-.285, .88)], .026, 'chrome', .014, closed=True); h.line(M, '+x', [(0, .56), (0, .99)], .030, 'chrome', .024)
    for s, r, ring, lens, mt in ((1, .125, 'chrome', 'lamp', 'worn'), (-1, .095, 'black', 'amber', 'black')):
        p = np.array((2.06, s * .60, .985)); M.lathe([(-.24, .012), (-.20, r * .50), (-.12, r * .86), (-.02, r * 1.04), (.0, r * 1.05)], p, (1, 0, 0), mt, 16, ang=60, cap=(1, 0)); lamp(M, p, r, (1, 0, 0), ring, lens); M.tube([(1.98, s * .60, .90), (1.92, s * .60, .80)], .028, 'iron', 7, smooth=False)
    # para-choque de viga de madeira com correntes; chifres no capô
    M.box((2.62, 0, .50), (.15, 1.92, .20), 'wood', .018); [M.box((2.62, y, .50), (.17, .07, .22), 'rust', .006) for y in (-.80, -.34, .34, .80)]; [M.bolt((2.706, y, z), (1, 0, 0), .022, .016) for y in (-.80, -.34, .34, .80) for z in (.45, .55)]
    with M.mirror(): M.box((2.42, .34, .50), (.32, .07, .10), 'rust', .008); M.tube([(2.20, .03, 1.075), (2.24, .20, 1.10), (2.30, .40, 1.17), (2.36, .52, 1.34)], [.046, .042, .030, .005], 'cream', 9)
    M.box((2.20, 0, 1.065), (.12, .16, .07), 'leather', .02); chain(M, crom([(2.71, -.62, .46), (2.73, -.36, .36), (2.73, 0, .32), (2.73, .36, .36), (2.71, .62, .46)], 4), .036, .011)
    # motor V8 com escapes: chaminé do lado direito e descarga lateral do esquerdo
    berco(M, 1.34, .43, 1, 1.10, .84, .86, .62, (1.34, .85, 60, 3.6))
    M.tube([(1.00, -.46, .66), (.90, -.62, .74), (.80, -.86, .80), (.74, -.92, .98), (.74, -.92, 1.86)], .052, 'rust', 10); M.cyl((.74, -.92, 1.02), (.74, -.92, 1.52), .074, 'grille', seg=12); [M.cyl((.74, -.92, z), (.74, -.92, z + .03), .078, 'steel', seg=12) for z in (1.02, 1.49)]; M.box((.66, -.92, 1.93), (.16, .11, .012), 'iron', .003, r=(0, .7, 0)); M.anchor(5, (.74, -.92, 1.90), (-.35, 0, 1), 1)
    M.tube([(1.00, .46, .66), (.86, .66, .52), (.60, .86, .31), (-.90, .86, .31)], .046, 'copper', 9); tip(M, -.96, .86, .31, .048, (-1, .25, 0), .12)
    # carroceria de tábuas com fueiros
    for x in (-2.62, -2.05, -1.40, -.98): M.box((x, 0, .80), (.10, 1.70, .12), 'wood', .008)
    with M.mirror(): M.box((-1.78, .40, .68), (1.86, .10, .13), 'wood', .010)
    for i in range(9): M.box((-1.80, -.80 + i * .20, .885), (1.92, .188, .04), 'wood', 0)
    M.box((-1.80, .925, .875), (1.96, .03, .10), 'rust', .006); M.box((-1.80, -.925, .875), (1.96, .03, .10), 'rust', .006); M.box((-2.775, 0, .875), (.03, 1.85, .10), 'rust', .006)
    g = np.random.default_rng(5)
    for s in (1, -1):
        for i, x in enumerate((-.90, -1.50, -2.10, -2.70)): M.box((x, s * .885, 1.10), (.07, .05, .50), 'wood', .008, r=(0, g.normal(0, .02), 0)); M.box((x, s * .915, .93), (.09, .02, .06), 'iron', 0)
        for j, z in enumerate((.98, 1.13, 1.28)):
            if s > 0 and j == 1: tabua(M, (-.88, s * .855, z), (-1.96, s * .855, z - .01), .11); tabua(M, (-2.02, s * .855, z - .03), (-2.72, s * .855, z + .02), .11, mat='hazard'); continue
            if s < 0 and j == 2: tabua(M, (-.88, s * .855, z), (-2.14, s * .855, z - .02), .11); continue                # tábua quebrada
            tabua(M, (-.88, s * .855, z + g.normal(0, .008)), (-2.72, s * .855, z + g.normal(0, .010)), .11)
    M.box((-1.86, -.835, 1.10), (.62, .016, .34), 'indust', .003, r=(0, .06, 0))                                          # telha remendando a lateral
    for z in (1.00, 1.15, 1.30, 1.45): M.box((-.90, 0, z), (.03, 1.70, .12), 'wood', 0)
    with M.mirror(): M.box((-.935, .55, 1.22), (.05, .07, .66), 'wood', .008)
    for z in (.98, 1.14): M.box((-2.72, 0, z), (.03, 1.66, .11), 'wood', 0)
    chain(M, crom([(-2.70, -.86, 1.30), (-2.74, -.4, 1.22), (-2.74, 0, 1.20), (-2.74, .4, 1.22), (-2.70, .86, 1.30)], 4), .036, .011)
    # carga: base da arma pesada, estepe, tambor, engradado com galinha, canos e galão
    M.box((-1.86, 0, .945), (.96, .62, .08), 'iron', .012); rivets(M, [(x, y, .985) for x in (-2.28, -1.44) for y in (-.26, .26)], (0, 0, 1), .024, .016)
    M.lathe([(0, .19), (.03, .20), (.16, .20), (.17, .21), (.19, .21), (.20, .20), (.36, .20), (.37, .21), (.39, .21), (.40, .20), (.54, .20), (.57, .19)], (-1.16, -.60, .905), (0, 0, 1), 'rust', 18, (1, 1), 40); M.cyl((-1.10, -.52, 1.475), (-1.10, -.52, 1.495), .035, 'steel', seg=8)
    tyre_spare(M, (-1.06, .50, 1.27), .37, .22, pi / 2, .0, 'aco'); jerry(M, (-1.40, .70, 1.14), (0, 0, pi / 2), 'olive')
    with M.at(-2.42, .56, .905):
        M.box((0, 0, .02), (.44, .42, .03), 'wood', .004); [M.box((sx * .21, sy * .20, .20), (.03, .03, .38), 'wood', 0) for sx in (1, -1) for sy in (1, -1)]
        for z in (.10, .20, .30): [M.box((0, sy * .215, z), (.44, .014, .035), 'wood', 0) for sy in (1, -1)]; [M.box((sx * .225, 0, z), (.014, .42, .035), 'wood', 0) for sx in (1, -1)]
        for i in range(4): M.box((-.165 + i * .11, 0, .392), (.05, .42, .014), 'wood', 0)
        galinha(M, .0, .0, .035, -.6, .95)
    galinha(M, -2.40, .56, 1.305, .5, .85)
    for i, (y, z, r, m) in enumerate(((-.74, .955, .045, 'rust'), (-.63, .950, .040, 'copper'), (-.69, 1.035, .038, 'steel'), (-.50, .945, .035, 'rust'))): M.lathe([(0, r), (1.0 + i * .06, r), (1.0 + i * .06, r * .7), (.02, r * .7)], (-2.62 - i * .05, y, z), (1, 0, 0), m, 9, ang=40)
    # traseira: lanternas trocadas, placa torta, engate e cocho
    M.lathe([(-.03, .05), (0, .062), (.012, .062)], (-2.80, .70, .78), (-1, 0, 0), 'rust', 12, cap=(1, 1)); M.cyl((-2.812, .70, .78), (-2.826, .70, .78), .052, 'tail', seg=12); M.box((-2.80, -.70, .78), (.04, .22, .10), 'black', .01); M.box((-2.825, -.70, .78), (.02, .19, .075), 'tail', .006); M.box((-2.80, -.36, .74), (.012, .34, .12), 'cream', .004, r=(.16, 0, 0))
    M.box((-2.70, 0, .52), (.12, 1.70, .13), 'rust', .012); M.box((-2.84, 0, .48), (.22, .10, .06), 'iron', .01); M.ball((-2.92, 0, .545), .036, 'chrome', 10, 6)
    with M.mirror(): flap(M, -2.32, yr, .66, .32, .36); arch(M, ax[0], rr, rr + .05, yr - .17, yr + .19, .28, pi - .28, 'checker', .014, 10)
    # tanque de combustível improvisado, lampião e teto remendado
    tank(M, (-1.02, -.70, .60), .52, .15, 'red', 2, 16); M.box((-.98, .72, .58), (.44, .24, .26), 'wood', .012); [M.box((x, .725, .58), (.03, .25, .27), 'iron', .004) for x in (-1.14, -.82)]
    c.patch(M, '+z', [(-.42, -.38), (-.06, -.40), (-.04, .02), (-.40, -.02)], 'rust', .006, .004, .08); rivets(M, [(x, y, c.hit('+z', x, y)[0][2] + .010) for x in (-.38, -.08) for y in (-.35, -.19, -.03)], (0, 0, 1), .016, .010)
    M.lathe([(-.24, .025), (-.10, .030), (-.02, .060), (.02, .125), (.026, .125), (-.01, .05), (-.08, .022)], (.02, .34, 1.86), (1, 0, 0), 'brass', 16, cap=(1, 1), ang=50); M.box((-.10, .34, 1.81), (.06, .04, .06), 'iron', .006)      # corneta
    M.tube([(-.60, -.62, 1.10), (-.64, -.66, 2.15)], .005, 'black', 4, smooth=False); M.box((-.70, -.665, 2.06), (.14, .006, .10), 'red', 0, r=(0, .1, .1))
    c.patch(M, '+z', [(-.40, .06), (.20, .06), (.20, .24), (-.40, .24)], 'slot', .004, .003, .08); h.patch(M, '+z', [(.80, -.14), (1.92, -.11), (1.92, .11), (.80, .14)], 'slot', .004, .003, .08)

# ================================================================ Hauler 4x4: guincho pesado de resgate
def giroflex(M, x, z, w=1.2):
    """Barra de luzes âmbar do teto."""
    M.box((x, 0, z), (.24, w, .05), 'black', .012); M.box((x, 0, z + .075), (.20, w * .24, .10), 'white', .02, 2)
    with M.mirror():
        for y in (w * .19, w * .36): M.lathe([(0, .078), (.055, .078), (.090, .062), (.108, .030), (.110, .001)], (x, y + .02, z + .025), (0, 0, 1), 'amber', 14, ang=60); M.cyl((x, y + .02, z + .02), (x, y + .02, z + .045), .088, 'black', seg=14)
    for y in (-w * .30, w * .30): M.box((x, y, z - .05), (.05, .05, .08), 'black', .006)

def cone(M, x, y, z, k=1.):
    with M.at(x, y, z, 0, 0, 0, k): M.box((0, 0, .012), (.28, .28, .024), 'black', 0); M.lathe([(.024, .105), (.15, .080), (.24, .062), (.33, .044), (.42, .028), (.425, .018)], (0, 0, 0), (0, 0, 1), 'red', 12, (0, 1), 50, mats=['red', 'white', 'red', 'white', 'red'])

def gancho(M, x, y, z, k=1.):
    """Moitão com gancho, pendurado em (x, y, z)."""
    with M.at(x, y, z, 0, 0, 0, k):
        M.box((0, 0, -.09), (.15, .10, .18), 'hazard', .02); M.cyl((0, -.058, -.07), (0, .058, -.07), .05, 'steel', seg=12); M.cyl((0, 0, -.18), (0, 0, -.25), .026, 'steel', seg=8)
        M.tube([(0, 0, -.25), (.02, 0, -.31), (.085, 0, -.37), (.07, 0, -.46), (-.01, 0, -.49), (-.085, 0, -.44), (-.09, 0, -.38)], [.026, .030, .034, .036, .034, .026, .012], 'red', 9)

def hauler(M):
    k, c = pickup(M, lift=.30, bull=True, roda=.50); S0, SH, RF = .60, 1.22, 1.86; X0, X1 = -2.76, 2.62; r = .50; ax = (-1.70, 1.66); yw = .84; zp = SH - .39                      # zp = piso da caçamba
    # pintura de resgate: faixa branca com filetes pretos e barra zebrada na soleira
    for m, a, b, o in (('white', .80, .97, .004), ('black', .985, 1.005, .004), ('black', .765, .785, .004)): k.patch(M, '+y', [(-.98, a), (.98, a), (.98, b), (-.98, b)], m, o, .003, .08, both=True)
    k.patch(M, '+y', [(-.98, .645), (.98, .645), (.98, .735), (-.98, .735)], 'hazard', .004, .003, .08, both=True)
    k.patch(M, '+z', [(1.24, .50), (2.44, .44), (2.44, .62), (1.24, .68)], 'white', .004, .003, .08); k.patch(M, '+z', [(1.24, -.68), (2.44, -.62), (2.44, -.44), (1.24, -.50)], 'white', .004, .003, .08)
    # caixa de ferramentas atravessada: base da arma pesada
    zt = 1.41; M.box((-1.10, 0, (zp + zt) / 2), (.66, 1.52, zt - zp), 'checker', .015); M.box((-1.10, 0, zt + .012), (.70, 1.56, .03), 'checker', .008)
    with M.mirror(): M.box((-.755, .42, zt - .08), (.025, .14, .09), 'steel', .008); M.box((-1.10, .765, 1.16), (.44, .02, .26), 'steel', .006); M.box((-1.10, .782, 1.20), (.10, .02, .03), 'black', .004)
    # lança do guincho: base giratória, cavalete, braço telescópico zebrado, cilindro, cabo e gancho
    M.cyl((-2.02, 0, zp - .02), (-2.02, 0, zp + .10), .34, 'iron', bev=.02, seg=22); M.box((-2.02, 0, zp + .20), (.52, .50, .22), 'black', .02); rivets(M, [(-2.02 + .29 * math.cos(a), .29 * math.sin(a), zp + .10) for a in np.arange(8) * pi / 4 + .39], (0, 0, 1), .024, .02)
    p0, p1, p2 = np.array((-1.72, 0, zp + .36)), np.array((-3.16, 0, 2.14)), np.array((-3.50, 0, 2.372)); d = (p1 - p0) / np.linalg.norm(p1 - p0); u = np.array((-d[2], 0, d[0])) * -1
    sec = lambda a, b: fillet([(-a, -b), (a, -b), (a, b), (-a, b)], .014, 2)
    M.sweep([p0 + (p1 - p0) * t for t in (0, .5, 1)], sec(.085, .10), 'hazard', up=(0, 0, 1), ang=40); M.sweep([p0 + d * 1.2, p1 + d * .42], sec(.060, .075), 'steel', up=(0, 0, 1), ang=40); M.sweep([p1 - d * .06, p1 + d * .03], sec(.10, .115), 'black', up=(0, 0, 1), ang=40)
    with M.mirror():
        M.box((-1.78, .125, zp + .36), (.28, .05, .30), 'black', .015); M.cyl((-1.72, .10, zp + .36), (-1.72, .175, zp + .36), .055, 'steel', seg=12)
        M.tube([(-1.62, .62, zp + .02), (-2.36, .20, 1.52)], .036, 'black', 8, smooth=False); M.tube([(-2.44, .62, zp + .02), (-2.36, .20, 1.52)], .036, 'black', 8, smooth=False)
        a, b = np.array((-2.16, .13, zp + .24)), p0 + d * 1.12 + [0, .13, 0]; m = a + (b - a) * .55; M.cyl(a, m, .048, 'black', seg=12, bev=.008); M.cyl(m, b, .028, 'chrome', seg=10)
        M.box(p1 + d * .42 + [0, .055, .0], (.20, .022, .20), 'black', .006)
    tipo = p1 + d * .46; M.cyl(tipo + [0, -.045, 0], tipo + [0, .045, 0], .095, 'steel', seg=16, bev=.012); M.cyl(tipo + [0, -.085, 0], tipo + [0, .085, 0], .028, 'iron', seg=8)
    M.cyl((-1.46, -.20, zp + .52), (-1.46, .20, zp + .52), .085, 'steel', seg=14); [M.cyl((-1.46, s * .20, zp + .52), (-1.46, s * .225, zp + .52), .13, 'black', seg=16) for s in (1, -1)]; M.box((-1.46, 0, zp + .44), (.16, .54, .10), 'black', .01)
    off = np.array((0, 0, .13)); M.tube([(-1.46, 0, zp + .60), p0 + d * .5 + off, p1 + off * .95, tipo + [.03, 0, .098]], .011, 'steel', 5, smooth=False); M.tube([tipo + [-.092, 0, .0], (tipo[0] - .092, 0, 2.05)], .011, 'steel', 5, smooth=False); gancho(M, tipo[0] - .092, 0, 2.07, .92)
    # caixas laterais, correntes, cones, galões e estepe
    with M.mirror():
        M.box((-1.80, .865, SH + .115), (1.52, .20, .19), 'checker', .012); M.box((-1.80, .865, SH + .218), (1.56, .23, .02), 'steel', .005)
        for x in (-2.30, -1.80, -1.30): M.box((x, .972, SH + .13), (.10, .018, .045), 'black', .004)
    cone(M, -2.52, .52, zp + .02, .95); [cone(M, -2.52, .52, zp + .02 + i * .075, .95) for i in (1, 2)]; jerry(M, (-2.56, -.38, zp + .25), (0, 0, pi / 2), 'red'); jerry(M, (-2.38, -.38, zp + .25), (0, 0, pi / 2), 'blue')
    chain(M, crom([(-2.30, .22, 1.48), (-2.42, .34, 1.20), (-2.30, .46, 1.04), (-2.0, .55, 1.00), (-1.80, .56, 1.08)], 4), .032, .011)
    # traseira: berço de reboque dobrado, painel zebrado, faróis de serviço, argolas
    M.box((X0 - .012, 0, S0 + .295), (.02, 1.36, .11), 'hazard', 0) if False else k.patch(M, '-x', rrect_at(0, SH - .30, 1.30, .13), 'hazard', .010, .004, .06)
    M.box((-2.98, 0, .47), (.42, .16, .12), 'iron', .015); M.box((-3.16, 0, .45), (.12, 1.44, .11), 'hazard', .012)
    with M.mirror(): M.box((-3.30, .62, .44), (.36, .10, .09), 'black', .012); M.box((-3.46, .62, .50), (.07, .14, .12), 'black', .012); M.lathe([(-.02, .055), (0, .075), (.02, .055), (0, .036), (-.02, .055)], (-2.98, .42, .60), (0, 1, 0), 'red', 12)
    for s in (1, -1): lamp(M, (-2.40, s * .66, 1.60), .075, (-1, 0, -.15), 'black'); M.lathe([(-.10, .02), (-.07, .06), (0, .080)], (-2.40, s * .66, 1.60), (-1, 0, -.15), 'black', 12, ang=60, cap=(1, 0)); M.tube([(-2.40, s * .66, 1.54), (-2.40, s * .72, SH + .22)], .018, 'black', 6, smooth=False)
    with M.mirror(): flap(M, -2.34, yw, .60, .36, .36, 'black')
    # teto e frente: giroflex, barra de led, snorkel, guincho, para-lamas parafusados
    giroflex(M, -.12, RF + .095); snorkel(M, .84, -.86, SH - .06, RF + .10); ledbar(M, X1 + .32, SH + .055, .74, .085); winch(M, X1 + .24, S0 + .27, .72)
    with M.mirror():
        for x in ax:
            for a in np.linspace(.30, pi - .30, 7):
                q = k.hit('+y', x + math.cos(a) * (r + .125), r + math.sin(a) * (r + .125))
                if q is not None: M.bolt(q[0], (0, 1, 0), .020, .016)
        M.tube([(1.02, .86, .47), (.94, 1.01, .43), (-.90, 1.01, .43), (-1.0, .86, .47)], .036, 'black', 8); [M.box((x, .985, .455), (.34, .13, .02), 'checker', .005) for x in (-.45, .50)]
    M.tube([(-.60, .62, RF - .05), (-.74, .66, 2.70)], .006, 'black', 4, smooth=False); M.tube([(1.20, -.80, SH + .0), (1.20, -.80, SH + .06)], .02, 'black', 6, smooth=False)
    # tomada de ar do capô e extintor
    M.loft([[(1.40, a, SH + .005 + b) for a, b in rrect(.30, .02, .008)], [(1.56, a, SH + .05 + b) for a, b in rrect(.40, .11, .03)], [(1.90, a, SH + .035 + b) for a, b in rrect(.44, .12, .03)]], 'paint', ang=45); M.box((1.904, 0, SH + .04), (.010, .37, .075), 'gasket', 0)
    M.lathe([(0, .055), (.02, .075), (.30, .075), (.36, .05), (.38, .022), (.43, .022)], (-1.52, -.70, zp + .02), (0, 0, 1), 'red', 14, (1, 1), 50)

# ================================================================ Swamp Rat: barco de fundo chato sobre pneus de trator, com hélice de aerobarco
def cranio(M, x, y, z, rz=0., k=1.):
    """Crânio de jacaré (focinho para +x)."""
    with M.at(x, y, z, 0, 0, rz, k):
        M.loft([[(px, a, pz + b) for a, b in rrect(w, h, min(w, h) * .35, 3)] for px, w, h, pz in ((-.22, .10, .06, .11), (-.18, .27, .15, .10), (-.04, .31, .17, .11), (.08, .25, .13, .10), (.22, .17, .085, .085), (.42, .14, .065, .075), (.52, .155, .075, .075), (.575, .08, .045, .07))], 'cream', ang=50)
        M.loft([[(px, a, pz + b) for a, b in rrect(w, h, h * .4, 3)] for px, w, h, pz in ((-.20, .24, .05, -.01), (.0, .27, .06, -.02), (.24, .16, .05, -.01), (.50, .11, .045, .005), (.55, .06, .03, .01))], 'cream', ang=50)
        with M.mirror():
            M.ball((.0, .10, .175), .055, 'gasket', 9, 6, k=(1.2, .8, .7)); M.ball((.535, .035, .10), .018, 'gasket', 6, 4)
            for i in range(9): u = i / 8; px = .06 + u * .46; w = float(np.interp(px, (.06, .22, .42, .52), (.118, .076, .060, .066))); M.cyl((px, w, .055), (px + .004, w + .006, .012), .013, 'white', .002, seg=5, wear=0)

def helice(M, x, z, R=.55, n=3):
    """Hélice de aerobarco (nó giratório 4: eixo x, rápido)."""
    with M.node(2, x, 0, z, 0, 4):
        M.cyl((x - .06, 0, z), (x + .07, 0, z), .075, 'steel', seg=14, bev=.01); M.lathe([(0, .078), (.05, .070), (.10, .045), (.13, .001)], (x - .06, 0, z), (-1, 0, 0), 'red', 14, ang=60)
        for j in range(n):
            a = 2 * pi * j / n; e = np.array((0, math.cos(a), math.sin(a))); t = np.array((0, -math.sin(a), math.cos(a))); ax_ = np.array((1., 0, 0)); R_ = []; m = []
            for i, q in enumerate((.06, .16, .30, .42, .50, R - .012, R)):
                c = float(np.interp(q, (.06, .16, .34, R), (.05, .085, .088, .058))); b = math.radians(float(np.interp(q, (.06, R), (52, 17)))); h = float(np.interp(q, (.06, .2, R), (.030, .016, .007))); u = t * math.cos(b) + ax_ * math.sin(b); v = ax_ * math.cos(b) - t * math.sin(b)
                R_.append([np.array((x, 0, z)) + e * q + u * p * c + v * o * h for p, o in ((-1, 0), (-.5, .8), (.2, 1), (1, 0), (.2, -.7), (-.5, -.5))]); m.append(['wood' if q < .42 else 'orange'] * 6)
            M.loft(R_, 'wood', ang=40, wear=.2, mats=m)

def swamp(M):
    ax = (-1.22, 1.40); rr, rf, wr, wf = .72, .64, .50, .40; yr, yf = .94, .90; zd = 1.10; W = .58                     # zd = borda do casco
    pl = [(-1.72, .90), (-.4, 1.0), (1.05, .96), (1.75, .74), (2.10, .52)]
    k = pskin([(-1.72, .66), (-1.60, .58), (1.22, .58), (1.80, .78), (2.10, 1.06), (2.06, 1.13), (1.70, 1.13), (.9, zd), (-1.72, zd)], 'xz', -W, W, .028, 2, taper=[(.58, .80), (.80, .97), (1.13, 1.0)], plan=pl)
    k.cut_box((-.08, 0, 1.10), (1.12, .88, .70), 'matte'); k.add(M, 30); w = lambda x: W * float(np.interp(x, [p[0] for p in pl], [p[1] for p in pl]))
    # verdugo de borracha, rebites, chapa de zinco no fundo e manchas de camuflagem e lama
    with M.mirror():
        M.tube([(x, w(x) + .012, zd - .035 + max(0, x - 1.2) * .035) for x in (-1.70, -1.1, -.4, .4, 1.05, 1.42, 1.75, 2.08)], .032, 'tyre', 8, 2)
        rivets(M, [(x, w(x) * .985, .875) for x in np.linspace(-1.55, 1.30, 15)], (0, 1, 0), .017, .012); M.tube([(.50, .44, zd + .01), (-.64, .44, zd + .01)], .026, 'black', 7, smooth=False)
    for x in (.50, -.64): M.tube([(x, -.44, zd + .01), (x, .44, zd + .01)], .026, 'black', 7, smooth=False)
    for i, (cx, cz, a, b, m) in enumerate(((-1.25, .92, .62, .28, 'olive'), (-.45, .82, .70, .24, 'brownC'), (.55, .95, .66, .22, 'olive'), (1.30, .88, .50, .24, 'brownC'))): k.patch(M, '+y', blob(cx, cz, a, b, 40 + i), m, .003, .002, .08, both=True)
    for i, (cx, cy, a, b, m) in enumerate(((1.62, .30, .50, .26, 'olive'), (.85, -.34, .52, .30, 'brownC'), (-1.35, .32, .50, .30, 'olive'), (1.90, -.12, .28, .22, 'brownC'))): k.patch(M, '+z', blob(cx, cy, a, b, 50 + i), m, .003, .002, .08)
    for i, x in enumerate((-1.40, -.70, .10, .85)): k.patch(M, '+y', blob(x, .69, .60, .15, 60 + i), 'dirtm', .006, .002, .08, both=True)
    k.patch(M, '+z', [(.74, -.15), (1.92, -.11), (1.92, .11), (.74, .15)], 'slot', .006, .003, .08)
    # flutuadores de zinco com estribo
    with M.mirror():
        M.lathe([(0, .02), (.05, .10), (.14, .16), (.24, .175), (.92, .175), (1.02, .16), (1.10, .10), (1.14, .02)], (-.46, .80, .56), (1, 0, 0), 'zinc', 18, (1, 1), 50)
        for x in (-.18, .10, .40): M.lathe([(-.03, .177), (-.03, .190), (.03, .190), (.03, .177)], (x, .80, .56), (1, 0, 0), 'rust', 18, ang=30); M.box((x, .60, .62), (.06, .24, .05), 'rust', .006)
    # cabine: banco, piloto, volante, painel
    M.box((-.08, 0, .762), (1.08, .84, .02), 'checker', 0); seat(M, -.24, 0, .80, 'leather'); driver(M, -.12, 0, .88); swheel(M, .28, 0, 1.24); M.box((.47, 0, 1.17), (.10, .72, .17), 'black', .03, 2, r=(0, .4, 0)); [M.cyl((.43, y, 1.20), (.415, y, 1.206), .045, 'chrome', seg=12) for y in (-.22, .0, .22)]
    # gaiola com teto de lona, capim amarrado e barra de luz
    zt, tb, r = 1.98, 'olive', .034
    with M.mirror():
        M.tube([(.66, .50, zd - .02), (.40, .47, 1.62), (.30, .45, zt), (-.60, .45, zt + .02), (-.68, .48, zd - .02)], r, tb, 8, 3); M.tube([(-.62, .46, 1.60), (.44, .47, 1.55)], r * .8, tb, 7, smooth=False); M.tube([(-.63, .46, zt - .08), (-1.30, .50, zd)], r * .9, tb, 7, smooth=False)
    for x, z in ((.30, zt), (-.60, zt + .02), (-.15, zt + .01)): M.tube([(x, -.45, z), (x, .45, z)], r, tb, 8, smooth=False)
    M.loft([[(x, y, z) for y, z in ((-.50, zt + d - .02), (.50, zt + d - .02), (.50, zt + d + .02), (.0, zt + d + .035), (-.50, zt + d + .02))] for x, d in ((.36, .045), (.0, .055), (-.30, .055), (-.66, .065))], 'canvas', ang=30); M.box((-.18, 0, zt + .095), (.54, .54, .03), 'iron', .008)
    g = np.random.default_rng(3)
    for i in range(13):
        a = i / 13 * 2 * pi; p = np.array((-.15 + .52 * math.cos(a), .52 * math.sin(a), zt + .02)); q = p + np.array((.20 * math.cos(a) - .10, .16 * math.sin(a), .10 + .12 * g.random())); M.tube([p, (p + q) / 2 + [0, 0, .05], q], [.012, .010, .002], 'olive' if i % 3 else 'dirtm', 4, 2)
    lightbar(M, .40, zt + .04, .84, 4, .078)
    # motor, transmissão por correia e hélice carenada
    xf, zf, R = -1.66, 1.80, .62; berco(M, -1.04, 1.13, -1, 1.0, .80, .86, 1.2, (-1.05, 1.55, 196, 4.2)); M.box((-1.06, 0, 1.13), (.60, .56, .06), 'iron', .01)
    M.cyl((-1.40, 0, 1.30), (-1.52, 0, 1.30), .075, 'steel', seg=14); M.cyl((-1.40, 0, zf), (xf - .02, 0, zf), .045, 'steel', seg=10); M.cyl((-1.44, 0, zf), (-1.52, 0, zf), .13, 'steel', seg=16)
    with M.mirror(): M.sweep([(-1.48, .078, 1.30), (-1.48, .13, zf)], [(-.030, -.010), (.030, -.010), (.030, .010), (-.030, .010)], 'tyre', up=(0, 1, 0), ang=30); M.tube([(-1.42, .30, zd), (-1.42, .05, zf)], .026, tb, 7, smooth=False)
    helice(M, xf, zf, .56)
    aro = lambda x, R_, n=26: [(x, math.cos(a) * R_, zf + math.sin(a) * R_) for a in np.arange(n) * 2 * pi / n]
    for x in (-1.50, -1.84): M.tube(aro(x, R), .024, tb, 7, 1, closed=True, smooth=False)
    for i in range(10): a = i * pi / 5 + .314; M.tube([(-1.50, math.cos(a) * R, zf + math.sin(a) * R), (-1.84, math.cos(a) * R, zf + math.sin(a) * R), (-1.88, math.cos(a) * .10, zf + math.sin(a) * .10)], .011, 'steel', 5, smooth=False)
    for R_ in (.10, .27, .44): M.tube(aro(-1.875 if R_ < .2 else -1.865 if R_ < .4 else -1.852, R_, 20), .009, 'steel', 4, 1, closed=True, smooth=False, ang=100)
    for i in range(5): a = i * 2 * pi / 5 + pi / 2; M.tube([(-1.50, math.cos(a) * R, zf + math.sin(a) * R), (-1.46, math.cos(a) * .12, zf + math.sin(a) * .12)], .011, 'steel', 5, smooth=False)
    with M.mirror(): M.tube([(-1.50, .60, zf - .16), (-1.44, .52, zd - .02)], .030, tb, 7, smooth=False); M.tube([(-1.84, .60, zf - .16), (-1.68, .50, zd - .02)], .030, tb, 7, smooth=False)
    # lemes de chapa com dobradiças
    with M.mirror():
        l = pskin(fillet(np.array([(-1.96, zf - .46), (-2.26, zf - .42), (-2.32, zf + .26), (-2.24, zf + .46), (-1.96, zf + .50)]), .06, 3), 'xz', .25, .29, .010, 1, mat='worn')
        with M.textura(1.02): l.add(M, 30)
        for sd in ('+y', '-y'): l.patch(M, sd, blob(-2.12, zf + .10, .34, .34, 70), 'olive', .003, .001, .1); l.patch(M, sd, [(-2.27, zf + .26), (-1.99, zf + .26), (-1.99, zf + .38), (-2.27, zf + .38)], 'slot', .006, .001, .1)
        M.tube([(-1.95, .27, zf - .60), (-1.95, .27, zf + .60)], .016, 'steel', 6, smooth=False); [M.box((-2.05, .27, zf + q), (.22, .056, .035), 'steel', .004) for q in (-.34, .02, .43)]
        for z in (zf - .59, zf + .59): M.tube([(-1.84, .27, zf - .555 if z < zf else zf + .555), (-1.95, .27, z)], .014, 'steel', 6, smooth=False)
    M.tube([(-2.20, -.27, zf + .02), (-2.20, .27, zf + .02)], .012, 'steel', 6, smooth=False)
    # escapes para cima, snorkel, galões, remo, corda e lampião
    with M.mirror(): M.tube([(-1.30, .36, 1.16), (-1.40, .48, 1.22), (-1.46, .60, 1.24)], .042, 'copper', 8)
    for s in (1, -1): tip(M, -1.56, s * .64, 1.30, .052, (-1, s * .25, .55), .13)
    snorkel(M, -.78, -.52, 1.06, 2.22); jerry(M, (.74, .43, 1.35), (0, 0, 0), 'olive'); jerry(M, (.74, -.43, 1.35), (0, 0, 0), 'red')
    M.tube([(-1.40, -.62, 1.20), (.42, -.60, 1.36)], .016, 'wood', 6, smooth=False); M.loft([[(.40 + d, -.60 + a, 1.358 + d * .088 + b) for a, b in rrect(w_, .018, .006, 2)] for d, w_ in ((0, .03), (.10, .12), (.34, .14), (.42, .09))], 'wood', ang=50)
    M.tube([(1.10 + math.cos(a) * .13, .32 + math.sin(a) * .11, 1.13 + .035 * (i // 10)) for i, a in enumerate(np.arange(30) * pi / 5)], .018, 'canvas', 6, 1)
    # proa: crânio de jacaré, para-choque de impulsão, guincho, faróis
    cranio(M, 1.80, 0, 1.14, 0, .92); M.tube([(1.92, -.60, .66), (2.22, -.40, .74), (2.22, .40, .74), (1.92, .60, .66)], .038, tb, 8); M.tube([(2.22, -.30, .74), (2.16, -.26, 1.04), (2.16, .26, 1.04), (2.22, .30, .74)], .028, tb, 7); winch(M, 2.20, .86, .50)
    for s in (1, -1): lamp(M, (1.86, s * .40, 1.24), .088, (1, 0, .02), 'chrome'); M.lathe([(-.12, .02), (-.08, .078), (0, .093)], (1.845, s * .40, 1.24), (1, 0, .02), 'black', 12, cap=(1, 0)); M.tube([(1.80, s * .40, 1.16), (1.78, s * .38, 1.10)], .02, 'black', 6, smooth=False)
    # suspensão, rodas e para-lamas curtos
    for x, y, r_, w_, st in ((ax[0], yr, rr, wr, False), (ax[1], yf, rf, wf, True)):
        q = -1 if x < 0 else 1
        with M.mirror():
            yo = y - w_ * .55
            for z_ in (.0, .20): M.tube([(x - .24, .44, .64 + z_), (x, yo, r_ + z_ - .10)], .024, 'steel', 6, smooth=False); M.tube([(x + .24, .44, .64 + z_), (x, yo, r_ + z_ - .10)], .024, 'steel', 6, smooth=False)
            shock(M, (x - .02, yo - .06, r_ + .02), (x - .10 * q, .50, 1.18), .034, 'hazard'); M.cyl((x, yo - .02, r_), (x, yo + .06, r_), .09, 'iron', seg=10); M.cyl((x, .3, .72), (x, yo, r_), .028, 'iron', seg=7)
        wheel(M, x, y, r_, r_, w_, 'aco', 'trator', steer=st, mrim='steel', seg=24, rr=r_ * .52, well=.0)
        arch(M, x, r_, r_ + .075, y - w_ * .5, y + w_ * .52, .62, pi - .62, 'paint', .018, 10)
        with M.mirror(): M.tube([(x, y - w_ * .5, r_ * 2 + .08), (x, .50, 1.12)], .020, 'iron', 6, smooth=False)
    M.tube([(-1.72, -.40, .72), (-1.92, -.32, .66), (-1.92, .32, .66), (-1.72, .40, .72)], .034, tb, 8)
    for s in (1, -1): lamp(M, (-1.745, s * .40, .95), .055, (-1, 0, 0), 'black', 'tail'); M.box((-1.738, s * .24, .95), (.03, .10, .07), 'amber', .006)

# ================================================================ Sandcrawler: blindado de expedição do deserto
def esteira(M, x, y, z, L=1.55, h=.30):
    """Prancha furada de desatolar, presa na lateral."""
    M.box((x, y, z), (L, .026, h), 'zinc', 0); n = 7
    for i in range(n):
        for d in (-.075, .075): M.cyl((x - L / 2 + L * (i + .5) / n, y + .010, z + d), (x - L / 2 + L * (i + .5) / n, y + .0155, z + d), .046, 'gasket', seg=8, cap=(0, 1), wear=0)
    for q in (-1, 1): M.box((x, y + .010, z + q * (h / 2 - .012)), (L, .028, .024), 'steel', 0); M.box((x + q * L * .30, y + .012, z), (.05, .035, h + .04), 'black', 0)

def casulo(M, x, y, z):
    """Casulo lateral com duas metralhadoras."""
    M.lathe([(-.06, .30), (.02, .30), (.06, .27), (.15, .21), (.21, .11), (.225, .001)], (x, y, z), (0, 1, 0), 'worn', 18, ang=50); rivets(M, [(x + .275 * math.cos(a), y + .035, z + .275 * math.sin(a)) for a in np.arange(8) * pi / 4], (0, 1, 0), .016, .012)
    M.box((x + .16, y + .17, z), (.26, .10, .20), 'iron', .015)
    for d in (-.05, .05): M.cyl((x + .26, y + .17, z + d), (x + .86, y + .19, z + d), .020, 'gun', seg=8); M.cyl((x + .30, y + .17, z + d), (x + .62, y + .182, z + d), .034, 'gun', seg=9, bev=.004); M.cyl((x + .84, y + .189, z + d), (x + .92, y + .192, z + d), .028, 'black', seg=8)

def sandcrawler(M):
    k, b = brutus(M, True)
    # camuflagem de deserto
    for i, (x, z, a, h, m) in enumerate(((-2.62, 1.98, 1.1, .60, 'brownC'), (-1.45, 1.60, 1.3, .42, 'tanC'), (-.35, 2.02, .9, .62, 'brownC'), (-1.75, 2.42, 1.3, .36, 'tanC'), (-.60, 2.50, .8, .26, 'brownC'))):
        for sd, q in (('+y', 0), ('-y', .35)): b.patch(M, sd, blob(x + q, z, a, h, 80 + i + int(q * 20)), m, .003, 0, .14)
    for i, (x, z, a, h, m) in enumerate(((.62, 1.52, .5, .62, 'brownC'), (1.30, 1.62, .7, .34, 'tanC'), (2.45, 1.55, .9, .26, 'brownC'))):
        for sd in ('+y', '-y'): k.patch(M, sd, blob(x, z, a, h, 95 + i), m, .003, 0, .14)
    for i, (x, y, a, h, m, q) in enumerate(((2.55, .66, .9, .6, 'brownC', k), (2.25, -.70, 1.0, .5, 'tanC', k), (.95, -.52, .8, .5, 'brownC', k), (.80, .56, .6, .4, 'tanC', k), (-2.5, .45, .9, .7, 'brownC', b), (-1.95, -.5, 1.0, .6, 'tanC', b), (-.35, .5, .9, .5, 'tanC', b))): q.patch(M, '+z', blob(x, y, a, h, 110 + i), m, .003, 0, .14)
    # casulos, pranchas de desatolar, galões, tambores de água
    with M.mirror():
        casulo(M, -2.36, 1.20, 2.10); esteira(M, -1.02, 1.262, 1.47); [jerry(M, (-2.52 + i * .22, 1.31, 1.60), (0, 0, 0), ('olive', 'red')[i]) for i in range(2)]; M.box((-2.41, 1.30, 1.34), (.52, .22, .03), 'iron', .006)
        tank(M, (-1.68, 1.16, .98), .66, .165, 'blue', 2, 14)
    # teto: anel da torre, bagageiro com carga, painel solar, toldo enrolado
    xt, zt = -1.10, 2.68; M.lathe([(0, .62), (.05, .62), (.06, .565), (.13, .565), (.15, .535), (.15, .001)], (xt, 0, zt), (0, 0, 1), 'iron', 28, ang=30); rivets(M, [(xt + .592 * math.cos(a), .592 * math.sin(a), zt + .052) for a in np.arange(12) * pi / 6], (0, 0, 1), .020, .014)
    for y in (-.76, .76): M.tube([(-2.98, y, 2.70), (-2.98, y, 2.94), (-1.82, y, 2.94), (-1.82, y, 2.70)], .022, 'black', 6, smooth=False)
    for x in (-2.98, -1.82): M.tube([(x, -.76, 2.94), (x, .76, 2.94)], .022, 'black', 6, smooth=False)
    M.box((-2.42, 0, 2.715), (1.10, 1.46, .03), 'checker', 0); M.box((-2.66, .36, 2.86), (.46, .62, .26), 'wood', .008); [M.box((-2.66 + d, .36, 2.86), (.05, .64, .275), 'iron', 0) for d in (-.14, .14)]; M.box((-2.10, .42, 2.82), (.40, .50, .18), 'olive', .02)
    for i, m in enumerate(('canvas', 'brownC')): M.lathe([(0, .10), (.02, .115), (.86, .115), (.88, .10)], (-2.86, -.30 - i * .24, 2.84), (1, 0, 0), m, 12, (1, 1), 50); [M.lathe([(-.02, .118), (-.02, .126), (.02, .126), (.02, .118)], (-2.86 + d, -.30 - i * .24, 2.84), (1, 0, 0), 'black', 12, ang=30) for d in (.22, .66)]
    M.box((-.16, -.02, 2.712), (.50, 1.30, .035), 'black', .006); M.box((-.16, -.02, 2.732), (.45, 1.25, .012), 'panel', 0)
    M.lathe([(0, .07), (.02, .085), (2.86, .085), (2.88, .07)], (-2.84, -1.00, 2.60), (1, 0, 0), 'canvas', 12, (1, 1), 50); [M.box((x, -.98, 2.60), (.04, .20, .19), 'black', .006) for x in (-2.6, -1.75, -.9, -.1)]
    M.tube([(-2.7, .985, 2.56), (-1.0, .985, 2.56)], .017, 'wood', 6, smooth=False); M.box((-.88, .985, 2.56), (.28, .022, .19), 'steel', .006); [M.box((x, .965, 2.55), (.04, .07, .08), 'black', 0) for x in (-2.4, -1.3)]
    # prato de comunicação e antenas com flâmula
    M.tube([(-3.02, .90, 2.30), (-3.02, .90, 3.0)], .020, 'iron', 6, smooth=False)
    with M.at(-3.00, .90, 3.10, 0, -.55, .5): M.lathe([(.075, .25), (.03, .16), (.0, .05), (-.012, .05), (.018, .165), (.068, .262)], (0, 0, 0), (0, 0, 1), 'white', 18, ang=50); M.tube([(.17, 0, .04), (0, 0, .20)], .008, 'steel', 4, smooth=False); M.tube([(-.17, 0, .04), (0, 0, .20)], .008, 'steel', 4, smooth=False); M.ball((0, 0, .20), .026, 'red', 8, 5)
    M.tube([(-3.04, -.98, 2.20), (-3.10, -1.0, 3.75)], [.013, .006], 'black', 5, smooth=False); M.prism([(-3.10, 3.70), (-3.54, 3.60), (-3.10, 3.48)], 'xz', -1.004, -.996, 'slot', 0)
    # captação de ar com filtro ciclônico, cabo de aço, barra de led, faróis de busca, placa protetora
    M.tube([(1.95, 1.02, 1.72), (1.76, 1.08, 1.90), (1.52, 1.00, 2.50), (1.50, .98, 2.74)], .052, 'plastic', 10); M.lathe([(0, .055), (.02, .125), (.10, .14), (.12, .14)], (1.50, .98, 2.72), (0, 0, 1), 'black', 16, ang=40); M.lathe([(0, .125), (.10, .118), (.12, .10)], (1.50, .98, 2.84), (0, 0, 1), 'glass', 16, ang=40); M.lathe([(0, .135), (.03, .135), (.05, .04), (.05, .001)], (1.50, .98, 2.96), (0, 0, 1), 'black', 16, ang=40)
    zc = lambda x: 1.62 + (3.04 - x) * .2034 + .016; M.tube([(x, y, zc(x)) for x, y in ((2.92, .56), (2.5, .60), (2.02, .56), (1.96, .42), (2.10, .34), (2.5, .36), (2.92, .34))], .016, 'steel', 6, 3)
    ledbar(M, 3.35, 1.56, .86, .09); M.loft([[(3.26, y, z) for y, z in ((-.95, .62), (.95, .62), (.95, .66), (-.95, .66))], [(2.90, y, z) for y, z in ((-.85, .50), (.85, .50), (.85, .54), (-.85, .54))]], 'steel', ang=25)
    hatchlid(M, .98, -.40, 2.60, .25, 'worn')
