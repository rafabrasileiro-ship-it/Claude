"""Veículos recuperados e refeitos: Frostbite (rali de neve), Rustbucket (picape de sucata), Hauler 4x4 (guincho), Swamp Rat (carro-barco do pântano) e Sandcrawler (blindado do deserto)."""
from especiais import *

def no_da_roda(M, n0, x, y, z, f):
    """Acrescenta peças às duas rodas criadas a partir do nó n0; f() desenha no referencial da roda (eixo em y, face para +y)."""
    for i, sg in enumerate((1, -1)):
        o = M.cur, M.free; M.cur = n0 + i; M.free = 255
        with M.at(x, sg * y, z, 0, 0, 0 if sg > 0 else pi): f()
        M.cur, M.free = o

def corrente(M, r, w, n=9, t=.013):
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
    for i, x in enumerate(ax):
        n0 = len(M.nodes); wheel(M, x, yw, r, r, w, 'cinco', 'cravo', r * .60, steer=i == 1, mrim='white', seg=26); no_da_roda(M, n0, x, yw, r, lambda: corrente(M, r, w))
    susp(M, ax, yw - .10, r, .56, .44, mat='hazard')
    # vidros com linha de base única
    zb = 1.085; t = 1.55
    for P in ([(-.56, zb), (.40, zb), (.06, t), (-.55, t)], [(-1.50, zb), (-.66, zb), (-.65, t), (-1.32, t)]): glass(M, c, '+y', P, True, .035)
    glass(M, c, '+x', arco(.62, zb + .004, 1.13) + [(.53, t), (-.53, t)]); wipers(M, c, 1.135); glass(M, c, '-x', [(-.60, zb + .06), (.60, zb + .06), (.53, t), (-.53, t)])
    # pintura de gelo: estilhaços brancos e azul-escuros subindo da soleira, do bico e do teto
    G = [(-.60, .46), (.66, .46), (.66, .70), (.52, .62), (.44, .86), (.30, .66), (.20, .78), (.10, .60), (-.06, .92), (-.16, .64), (-.30, .74), (-.40, .56), (-.60, .68)]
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
    c.patch(M, '+z', [(-1.30, -.12), (-.66, -.12), (-.66, .12), (-1.30, .12)], 'slot', .004, .002, .08); k.patch(M, '+y', [(-.52, .945), (.52, .945), (.52, .985), (-.52, .985)], 'slot', .004, .002, .08, both=True)
