#!/usr/bin/env python3
"""Peças de roda da oficina, em medida padrão (o jogo estica cada uma para o veículo). Uso: pneus.py <assets/gl> [t_1 ... t_4 | f_0 ... f_3 | s_0 ... s_3 | o_banquinho | o_cavalete]
t_1..4 = pneus Off-Road, Spike, Mud-Terrain e Mag-Grip: raio 1, largura .8, aro .60, eixo em y, face para +y (com DETALHE=.5 gera a versão de corrida, t_Nb).
f_0..3 = freio no cubo, aro de raio 1: disco simples, ventilado, furado com pinça esportiva e ABS.      s_0..3 = suspensão, roda de raio 1, cubo na origem, para dentro = -y.
o_banquinho = apoio da próxima peça (tampo em z = .55), o_cavalete = segura o veículo sem a roda (apoio em z = 1)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rodas import *
OUT = sys.argv[1] + '/'
RR, H = .60, .40
FINO = Q > .8

# ---------------------------------------------------------------- pneus
def carcaca(M, R, seg=44, mid=None, largo=1.03):
    """Lona e flancos; R = raio no fundo do desenho."""
    side = [(H * .80, RR - .012), (H * .93, RR + .025), (H * largo, RR + .13), (H * largo, RR + .20), (H * .985, R - .075), (H * .86, R - .012)]; mid = mid or [(H * .5, R), (0, R + .003), (-H * .5, R)]
    M.lathe([(a, b) for a, b in (side + mid + [(-a, b) for a, b in side[::-1]])[::-1]], (0, 0, 0), AX, 'tyre', seg, ang=48, wear=0)
def anel(M, r0, r1, mat, y=H * 1.03, alto=.010, seg=44):
    """Faixa em relevo nos dois flancos."""
    for s in (1, -1): M.lathe([(s * (y - .01), r1 + .006), (s * (y + alto), r1), (s * (y + alto), r0), (s * (y - .01), r0 - .006)][::s], (0, 0, 0), AX, mat, seg, ang=40, wear=0)
def gomo(M, b, R, poly, alto, mat='tyre', topo=.86, base=-.02):
    """Bloco do desenho: polígono (x = ao longo do giro, y = eixo) erguido do raio R, mais estreito em cima."""
    P = np.array(poly, float); c = P.mean(0)
    with M.at(math.cos(b) * R, 0, math.sin(b) * R, 0, -b + pi / 2, 0): M.loft([[(x, y, base) for x, y in P], [(*(c + (p - c) * topo), alto) for p in P]], mat, cap=(0, 1), ang=28, wear=0)
def flanco(M, b, R, s, lx, lr, ly=.030, mat='tyre', y=H, dr=0.):
    """Garra que desce pelo flanco a partir do raio R."""
    with M.at(math.cos(b) * R, 0, math.sin(b) * R, 0, -b + pi / 2, 0): M.box((0, s * (y + ly * .3), -lr / 2 + dr), (lx, ly, lr), mat, .010 if FINO else 0, top=(1.12, 1), wear=0, ang=30)
esp = lambda P, s: [(x, y * s) for x, y in P]

def t1(M):
    """Off-Road: blocos altos que se encaixam, ombros recortados e letras brancas."""
    R = .955; n = 18 if FINO else 13; carcaca(M, R, 44 if FINO else 32)
    for i in range(n):
        a = 2 * pi * i / n; k = 18 / n
        for s in (1, -1):
            b = a + (pi / n if s > 0 else 0); gomo(M, b, R, [(x * k, y * s) for x, y in ([(-.098, .215), (.050, .195), (.105, .245), (.105, .410), (-.105, .410), (-.105, .300)] if FINO else [(-.10, .05), (.10, .05), (.10, .41), (-.10, .41)])], .088); flanco(M, b, R + .06, s, .17 * k, .20 if FINO else .17)
            if FINO: gomo(M, b + pi / n * .9, R, [(x * s, y * s) for x, y in [(-.125, .010), (-.020, .020), (.045, .075), (.130, .085), (.110, .165), (-.045, .160), (-.125, .095)]], .082)
    if FINO:
        for s in (1, -1):
            for q in range(2):
                for j in range(9):
                    if j in (3, 4): continue
                    b = q * pi + pi / 2 + (j - 4) * .118
                    with M.at(math.cos(b) * .775, s * H * 1.03, math.sin(b) * .775, 0, -b + pi / 2, 0): [M.box((dx, 0, dz), d, 'white', 0, wear=0) for dx, dz, d in (((0, 0, (.060, .022, .090)),) if j % 3 == 0 else ((-.022, 0, (.018, .022, .090)), (.022, 0, (.018, .022, .090)), (0, .035 * (1 if j % 2 else -1), (.044, .022, .018))))]
    anel(M, .845, .855, 'white', seg=44 if FINO else 32) if FINO else anel(M, .790, .845, 'white', seg=32, alto=.014)

def t2(M):
    """Spike: borracha macia de gomos estreitos e duas fileiras de pregos de aço por lado."""
    R = .962; n = 24 if FINO else 14; carcaca(M, R, 44 if FINO else 32)
    for i in range(n):
        a = 2 * pi * i / n; k = 24 / n
        for s in (1, -1):
            for y0, w, d in ((.310, .165, 0), (.105, .165, .5)):
                b = a + d * 2 * pi / n
                if not FINO:
                    if y0 > .2: gomo(M, b, R, esp([(-.075 * k, .03), (.060 * k, .03), (.080 * k, .40), (-.055 * k, .40)], s), .058)
                    continue
                for u0, u1 in ((-.088, -.010), (.010, .088)): gomo(M, b, R, esp([(u0 - .030, y0 - w / 2), (u1 - .030, y0 - w / 2), (u1 + .030, y0 + w / 2), (u0 + .030, y0 + w / 2)], s), .058, topo=.92)
                if y0 > .2 or i % 2 == 0: M.lathe([(0, .036), (.014, .034), (.018, .021), (.052, .017), (.074, .004)], (math.cos(b) * (R + .056), s * y0, math.sin(b) * (R + .056)), (math.cos(b), 0, math.sin(b)), 'chrome', 7, ang=35, wear=0)
            if not FINO: M.lathe([(0, .042), (.07, .006)], (math.cos(a) * (R + .05), s * .22, math.sin(a) * (R + .05)), (math.cos(a), 0, math.sin(a)), 'chrome', 6, ang=35, wear=0)
    anel(M, .735, .800, 'blue', seg=44 if FINO else 32, alto=.012)
    if FINO: anel(M, .812, .820, 'white', seg=44)

def t3(M):
    """Mud-Terrain: garras em V, altas e separadas, que descem pelo flanco."""
    R = .885; n = 13 if FINO else 10; carcaca(M, R, 40 if FINO else 32)
    for i in range(n):
        a = 2 * pi * i / n; k = 13 / n
        for s in (1, -1):
            b = a + (pi / n if s > 0 else 0); P = [(-.150 * k, -.010), (-.005 * k, -.025), (.090 * k, .170), (.155 * k, .425), (-.040 * k, .425), (-.065 * k, .200)] if FINO else [(-.14 * k, 0), (.02 * k, 0), (.15 * k, .425), (-.03 * k, .425)]
            gomo(M, b, R, esp(P, s), .165, topo=.84); flanco(M, b + .064 * k, R + .125, s, .165 * k, .245, .055)
            if FINO: flanco(M, b + .064 + pi / n, R + .03, s, .085, .110, .040)
    anel(M, .700, .752, 'orange', seg=44 if FINO else 32, alto=.012)

def t4(M):
    """Mag-Grip: banda lisa com três anéis magnéticos acesos, sapatas de aço nos ombros e bobinas no flanco."""
    R = .955; carcaca(M, R, 48 if FINO else 32); sg = 48 if FINO else 32
    for y in (.108, -.108): M.lathe([(y + .076, R - .01), (y + .070, 1.008), (y - .070, 1.008), (y - .076, R - .01)], (0, 0, 0), AX, 'tyre', sg, ang=35, wear=0)
    for y in (0, .205, -.205): M.lathe([(y + .024, R - .01), (y + .024, .992), (y - .024, .992), (y - .024, R - .01)], (0, 0, 0), AX, 'nCyan', sg, ang=30, wear=0)
    n = 16 if FINO else 9
    for i in range(n):
        b = 2 * pi * i / n; w = 2 * pi * R / n * .36
        for s in (1, -1):
            with M.at(math.cos(b) * R, 0, math.sin(b) * R, 0, -b + pi / 2, 0):
                P = [(.238, -.015), (.238, .058), (.375, .056), (.442, .010), (.442, -.120), (.405, -.120), (.405, -.015)]; M.loft([[(x, y * s, z) for y, z in P] for x in (-w, w)], 'steel', ang=28, wear=.8)
                if FINO: M.cyl((0, s * .305, .050), (0, s * .305, .066), .022, 'iron', seg=6, cap=(0, 1))
    if FINO:
        for i in range(16):
            b = 2 * pi * (i + .5) / 16
            for s in (1, -1): M.cyl((math.cos(b) * .690, s * .400, math.sin(b) * .690), (math.cos(b) * .775, s * .400, math.sin(b) * .775), .030, 'copper', seg=8, bev=.004)
    anel(M, .790, .822, 'nCyan', seg=sg, alto=.016); anel(M, .655, .675, 'steel', seg=sg, alto=.014)

# ---------------------------------------------------------------- freios (aro de raio 1)
def arco(M, r0, r1, y0, y1, a0, a1, mat, n=10, ch=.03, wear=.6):
    """Setor de anel com chanfro nas quinas."""
    sec = [(r0 + ch, y0), (r1 - ch, y0), (r1, y0 + ch), (r1, y1 - ch), (r1 - ch, y1), (r0 + ch, y1), (r0, y1 - ch), (r0, y0 + ch)]
    M.loft([[(r * math.cos(a), y, r * math.sin(a)) for r, y in sec] for a in np.linspace(a0, a1, n)], mat, ang=32, wear=wear)
def pol(r, a, y=0.): return np.array([r * math.cos(a), y, r * math.sin(a)])
def cubo(M, mat='iron', rf=.37, y=.10):
    """Flange, ponta de eixo e cinco prisioneiros."""
    M.lathe([(-.16, .001), (-.16, .20), (-.04, .22), (-.02, rf), (y - .015, rf), (y, rf - .02), (y, .19), (y + .015, .17), (y + .115, .155), (y + .135, .12), (y + .135, .001)], (0, 0, 0), AX, mat, 28, ang=32, wear=.6)
    for i in range(5): a = 2 * pi * i / 5 + pi / 2; M.cyl(pol(.275, a, y - .02), pol(.275, a, y + .16), .026, 'steel', seg=10, bev=.006); M.cyl(pol(.275, a, y + .02), pol(.275, a, y + .06), .046, 'chrome', seg=6, bev=.006)
def disco(M, r0, r1, y0, y1, mat, seg=52): M.lathe([(y0, r0), (y0, r1 - .008), (y0 + .008, r1), (y1 - .008, r1), (y1, r1 - .008), (y1, r0), (y0, r0)], (0, 0, 0), AX, mat, seg, ang=30, wear=.7)
A0 = math.radians(200)            # pinça: atrás e um pouco abaixo do cubo, à esquerda de quem olha o lado de fora

def f0(M):
    cubo(M, 'rust'); disco(M, .34, .66, -.030, .025, 'iron'); M.lathe([(.026, .62), (.0275, .62), (.0275, .42), (.026, .42)][::-1], (0, 0, 0), AX, 'chrome', 48, ang=30, wear=1)
    arco(M, .42, .74, -.115, .115, A0 - .30, A0 + .30, 'rust'); M.lathe([(0, .10), (.05, .095), (.06, .07), (.06, .001)], pol(.57, A0, .11), (0, 1, 0), 'iron', 18); [M.bolt(pol(.68, A0 + d, .115), (0, 1, 0), .030, .03, 'iron') for d in (-.22, .22)]
    M.tube([pol(.60, A0, -.11), pol(.55, A0 - .2, -.35), pol(.40, A0 - .3, -.60)], .022, 'gasket', 8, 5)
def f1(M):
    cubo(M, 'iron', .39); [disco(M, .36, .75, y - .014, y + .014, 'chrome') for y in (.034, -.034)]; [M.box(pol(.60, 2 * pi * i / 36), (.27, .045, .016), 'iron', 0, r=(0, -2 * pi * i / 36, 0)) for i in range(36)]
    M.lathe([(-.02, .40), (.10, .385)], (0, 0, 0), AX, 'iron', 32); [M.box(pol(.60, 2 * pi * i / 8 + .2, .0485), (.24, .002, .018), 'gasket', 0, r=(0, -2 * pi * i / 8 - .5, 0)) for i in range(8)]
    arco(M, .46, .83, -.140, .140, A0 - .36, A0 + .36, 'steel', 12, .04); arco(M, .56, .76, .135, .165, A0 - .24, A0 + .24, 'iron', 8, .02); [M.bolt(pol(.77, A0 + d, .14), (0, 1, 0), .032, .035, 'chrome') for d in (-.29, .29)]
    M.tube([pol(.70, A0, -.13), pol(.62, A0 - .2, -.38), pol(.45, A0 - .3, -.62)], .024, 'black', 8, 5)
def furado(M, r0, r1, mat, bell, nb, rb):
    """Disco furado e riscado, com o miolo preso por pinos."""
    [disco(M, r0, r1, y - .013, y + .013, mat, 60) for y in (.036, -.036)]; [M.box(pol((r0 + r1) / 2, 2 * pi * i / 40), (r1 - r0 - .02, .048, .014), 'iron', 0, r=(0, -2 * pi * i / 40 - .25, 0)) for i in range(40)]
    for i in range(12):
        for j, f in enumerate((.16, .40, .64, .88)): a = 2 * pi * i / 12 + j * .115; p = pol(r0 + (r1 - r0) * f, a, .048); M.cyl(p, p + [0, .0022, 0], .0185, 'gasket', seg=10, cap=(0, 1), wear=0)
        if i % 2: a = 2 * pi * i / 12 + .26; M.box(pol((r0 + r1) / 2, a + .22, .0495), (r1 - r0 - .06, .0025, .017), 'gasket', 0, r=(0, -a - .75, 0))
    M.lathe([(.02, r0 + .02), (.055, r0 + .01), (.075, r0 - .05), (.10, .36)], (0, 0, 0), AX, bell, 40, ang=32); [M.cyl(pol(r0 + .005, 2 * pi * i / nb, .045), pol(r0 + .005, 2 * pi * i / nb, .074), .026, rb, seg=10, bev=.004) for i in range(nb)]
def pinca(M, mat, r0, r1, l, pistoes, friso):
    """Pinça fixa de vários pistões."""
    for y0, y1 in ((.075, .185), (-.185, -.075)): arco(M, r0, r1, y0, y1, A0 - l, A0 + l, mat, 16, .035)
    arco(M, r1 - .055, r1 + .035, -.15, .15, A0 - l * .96, A0 - l * .42, mat, 7, .025); arco(M, r1 - .055, r1 + .035, -.15, .15, A0 + l * .42, A0 + l * .96, mat, 7, .025); arco(M, r1 - .05, r1 + .015, -.16, .16, A0 - .05, A0 + .05, mat, 4, .02)
    for i in range(pistoes): a = A0 + l * (.72 * (2 * (i + .5) / pistoes - 1)); M.lathe([(0, .098), (.020, .094), (.032, .070), (.032, .001)], pol((r0 + r1) / 2 - .01, a, .178), (0, 1, 0), mat, 20, ang=35); M.cyl(pol((r0 + r1) / 2 - .01, a, .205), pol((r0 + r1) / 2 - .01, a, .216), .030, friso, seg=6)
    [M.bolt(pol(r1 - .05, A0 + d * l, .185), (0, 1, 0), .026, .025, 'chrome') for d in (-.9, -.45, .45, .9)]; arco(M, r0 + .025, r0 + .055, .184, .192, A0 - l * .8, A0 + l * .8, friso, 12, .003)
    M.tube([pol(r0 + .10, A0 + l * .85, .20), pol(r0 - .02, A0 + l * 1.06, .10), pol(r0 - .02, A0 + l * 1.06, -.10), pol(r0 + .10, A0 + l * .85, -.20)], .013, 'steel', 8, 5); M.tube([pol(.70, A0, -.18), pol(.60, A0 - .2, -.42), pol(.45, A0 - .3, -.65)], .024, friso, 8, 6)
def f2(M): cubo(M, 'steel', .39); furado(M, .43, .80, 'chrome', 'black', 10, 'steel'); pinca(M, 'red', .47, .86, .46, 2, 'white')
def f3(M):
    cubo(M, 'black', .40); furado(M, .45, .83, 'gun', 'black', 12, 'brass'); pinca(M, 'blue', .47, .89, .56, 3, 'brass')
    M.lathe([(-.12, .30), (-.12, .44), (-.075, .44), (-.075, .30)], (0, 0, 0), AX, 'steel', 44, ang=30); [M.box(pol(.455, 2 * pi * i / 44, -.0975), (.040, .044, .030), 'chrome', 0, r=(0, -2 * pi * i / 44, 0)) for i in range(44)]      # coroa dentada do sensor
    a = math.radians(62); M.box(pol(.66, a, .105), (.20, .075, .13), 'black', .015, r=(0, -a, 0)); M.box(pol(.66, a, .146), (.13, .006, .065), 'steel', .002, r=(0, -a, 0)); M.cyl(pol(.70, a + .05, .148), pol(.70, a + .05, .156), .016, 'nCyan', seg=10); M.box(pol(.60, a, .150), (.045, .004, .040), 'nCyan', 0, r=(0, -a, 0))
    M.cyl(pol(.56, a, .06), pol(.47, a, -.06), .034, 'steel', seg=12, bev=.005); M.tube([pol(.74, a, .10), pol(.86, a + .12, .04), pol(.84, a + .30, -.20), pol(.62, a + .40, -.62)], .020, 'nCyan', 8, 7); M.tube([pol(.74, a - .06, .12), pol(.90, a + .10, .06), pol(.88, a + .32, -.18), pol(.66, a + .44, -.62)], .016, 'black', 8, 7)

# ---------------------------------------------------------------- suspensões (roda de raio 1; o cubo na origem)
def mola(M, a, b, R, fio, voltas, mat):
    """Mola helicoidal de a até b, com as pontas assentadas."""
    a, b = np.array(a, float), np.array(b, float); B = frame_to(b - a); L = np.linalg.norm(b - a); n = int(voltas * 14); P = []
    for i in range(n + 1): t = i / n; u = min(1, max(0, (t - .06) / .88)); q = 2 * pi * voltas * t; P.append(a + B @ np.array([R * math.cos(q), R * math.sin(q), fio + (L - 2 * fio) * u]))
    M.tube(P, fio, mat, 8, 1, smooth=False, ang=80, wear=.5)
def haste(M, a, b, perfil, seg=20):
    """Perfil torneado ao longo do eixo a→b: [(fração, raio, material)...]."""
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a)
    for (t0, r0, m), (t1, r1, _) in zip(perfil, perfil[1:]): M.cyl(a + (b - a) * t0, a + (b - a) * t1, r0, m, seg=seg, bev=.008 if r0 > .05 else 0)
def manga(M, mat='iron', braco='iron', tubo=.045):
    """Manga de eixo, cubo com prisioneiros e braço inferior."""
    M.loft([[(-w, -.27, z), (w, -.27, z), (w * .9, -.12, z), (-w * .9, -.12, z)] for z, w in ((-.36, .07), (-.22, .15), (0, .19), (.20, .13), (.34, .06))], mat, ang=35)
    with M.group(1): M.lathe([(-.14, .001), (-.14, .20), (-.02, .22), (-.005, .30), (.055, .30), (.070, .28), (.070, .15), (.15, .13), (.165, .10), (.165, .001)], (0, 0, 0), AX, mat, 26, ang=32); [M.cyl(pol(.215, 2 * pi * i / 5 + pi / 2, .05), pol(.215, 2 * pi * i / 5 + pi / 2, .20), .021, 'steel', seg=8) for i in range(5)]
    for s in (1, -1): M.tube([(s * .03, -.20, -.33), (s * .22, -.55, -.30), (s * .40, -1.15, -.24)], tubo, braco, 10, 4)
    M.tube([(-.20, -.52, -.305), (.20, -.52, -.305)], tubo * .8, braco, 8, 2); M.ball((0, -.20, -.36), .065, 'steel', 14, 8); M.tube([(-.17, -.20, .02), (-.30, -.60, .02), (-.30, -1.15, .04)], .028, 'steel', 8, 4)      # barra de direção
BX, TX = np.array([0, -.30, -.10]), np.array([0, -.40, 1.26])
eixo = lambda t, dx=0.: BX + (TX - BX) * t + np.array([dx, 0, 0])
def prato(M, p, r, mat, h=.030): M.lathe([(-h, .05), (-h, r), (h * .3, r), (h, r * .82), (h, .05)], p, TX - BX, mat, 24, ang=32)

def s0(M):
    manga(M, 'rust', 'rust'); haste(M, BX, TX, [(0, .080, 'rust'), (.44, .030, 'iron'), (1, 0, 0)]); prato(M, eixo(.30), .215, 'rust'); prato(M, eixo(.95), .215, 'rust'); mola(M, eixo(.32), eixo(.94), .165, .029, 5.2, 'rust')
def s1(M):
    manga(M, 'iron', 'black', .050); haste(M, BX, TX, [(0, .092, 'black'), (.46, .036, 'chrome'), (1, 0, 0)]); M.cyl(eixo(.12), eixo(.30), .096, 'steel', seg=20, bev=.006); prato(M, eixo(.38), .215, 'black'); prato(M, eixo(.95), .215, 'black'); mola(M, eixo(.40), eixo(.94), .162, .032, 6.4, 'red')
    M.tube([(.20, -.25, -.20), (.42, -.45, -.10), (.60, -.80, -.05), (.60, -1.15, -.05)], .034, 'red', 10, 5); M.tube([(.20, -.25, -.20), (.16, -.30, .12)], .020, 'steel', 8, 2, smooth=False)      # barra estabilizadora
def s2(M):
    manga(M, 'steel', 'steel', .050); haste(M, BX, TX, [(0, .094, 'steel'), (.12, .090, 'brass'), (.58, .040, 'chrome'), (1, 0, 0)]); [M.lathe([(-.006, .090), (0, .099), (.006, .090)], eixo(t), TX - BX, 'brass', 22, ang=60) for t in np.linspace(.14, .56, 24)]
    [M.lathe([(-.020, .085), (-.020, .150), (.020, .150), (.020, .085)], eixo(t), TX - BX, 'blue', 12, ang=20) for t in (.300, .345)]; mola(M, eixo(.365), eixo(.93), .160, .034, 6.2, 'blue'); prato(M, eixo(.945), .205, 'steel')
    M.box(eixo(1.0), (.52, .30, .030), 'black', .010); [M.bolt(eixo(1.0) + [x, y, .012], (0, 0, 1), .030, .03, 'chrome') for x in (-.20, .20) for y in (-.09, .09)]; M.cyl(eixo(.99), eixo(1.06), .060, 'red', seg=14, bev=.006)
def s3(M):
    manga(M, 'black', 'orange', .062); M.prism([(-.10, -.18), (.10, -.18), (.34, -1.1), (-.34, -1.1)], 'xy', -.335, -.275, 'orange', .010); [M.cyl((0, y, -.274), (0, y, -.270), r, 'gasket', seg=14) for y, r in ((-.42, .06), (-.62, .085), (-.86, .11))]
    for s in (1, -1):
        d = s * .235; haste(M, eixo(0, d), eixo(1, d), [(0, .080, 'chrome'), (.42, .034, 'chrome'), (1, 0, 0)]); prato(M, eixo(.27, d), .178, 'black'); prato(M, eixo(.95, d), .178, 'black'); mola(M, eixo(.285, d), eixo(.94, d), .134, .026, 7.4, 'orange')
        q = eixo(.06, d) + [s * .17, .02, 0]; M.lathe([(0, .001), (0, .062), (.02, .070), (.34, .070), (.36, .060), (.38, .036), (.38, .001)], q, (0, -.08, 1), 'blue', 18, ang=32); [M.lathe([(-.008, .069), (-.008, .076), (.008, .076), (.008, .069)], q + np.array([0, -.08, 1]) * h, (0, -.08, 1), 'black', 18, ang=30) for h in (.08, .28)]
        M.tube([q + [0, -.03, .38], q + [-s * .03, -.02, .47], eixo(.38, d) + [s * .10, 0, .04], eixo(.33, d) + [s * .06, 0, 0]], .018, 'steel', 8, 5)
    M.box(eixo(1.0), (.86, .30, .040), 'orange', .012); [M.bolt(eixo(1.0) + [x, y, .016], (0, 0, 1), .032, .03, 'chrome') for x in (-.36, 0, .36) for y in (-.09, .09)]; M.box(BX + [0, 0, .02], (.62, .16, .10), 'black', .02)

# ---------------------------------------------------------------- apoios
def banquinho(M):
    """Banco baixo de mecânico com rodízios: apoio da próxima peça."""
    M.lathe([(.44, .001), (.44, .42), (.47, .50), (.53, .52), (.55, .49), (.55, .001)], (0, 0, 0), np.eye(3), 'red', 40, ang=40); M.lathe([(.435, .43), (.435, .515), (.470, .530), (.485, .520)], (0, 0, 0), np.eye(3), 'chrome', 40, ang=40); M.lathe([(.5505, .40), (.5505, .001)], (0, 0, 0), np.eye(3), 'gasket', 32)
    M.cyl((0, 0, .14), (0, 0, .44), .055, 'chrome', seg=16); M.cyl((0, 0, .12), (0, 0, .28), .080, 'black', seg=16, bev=.01)
    for i in range(5):
        a = 2 * pi * i / 5 + .3; c = np.array([math.cos(a), math.sin(a), 0]); M.loft([[tuple(c * d + np.array([-c[1], c[0], 0]) * w * s1 + [0, 0, z + h * s2]) for s1, s2 in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for d, w, h, z in ((.05, .055, .035, .16), (.50, .035, .022, .115))], 'black', ang=30)
        M.cyl(tuple(c * .48 + [0, 0, .05]), tuple(c * .48 + [0, 0, .12]), .018, 'steel', seg=8); t = np.array([-c[1], c[0], 0]); M.cyl(tuple(c * .50 - t * .028 + [0, 0, .046]), tuple(c * .50 + t * .028 + [0, 0, .046]), .046, 'gasket', seg=16, bev=.008)
def cavalete(M):
    """Cavalete de apoio: quatro pernas, coluna dentada e berço no alto (z = 1)."""
    for a, b in ((1, 1), (1, -1), (-1, 1), (-1, -1)): M.loft([[(a * (x - .035), b * (y - .035), z), (a * (x + .035), b * (y - .035), z), (a * (x + .035), b * (y + .035), z), (a * (x - .035), b * (y + .035), z)] for x, y, z in ((.34, .30, 0), (.10, .10, .62))], 'red', ang=30); M.box((a * .34, b * .30, .012), (.13, .13, .024), 'red', .008)
    for z, x, y in ((.20, .265, .235), (.44, .175, .163)):
        for s in (1, -1): M.box((0, s * y, z), (2 * x, .018, .055), 'red', .004); M.box((s * x, 0, z), (.018, 2 * y, .055), 'red', .004)
    M.box((0, 0, .60), (.26, .26, .10), 'red', .014); M.box((0, 0, .68), (.110, .110, .52), 'steel', .010); [M.box((.058, 0, .665 + .030 * i), (.020, .075, .014), 'iron', 0) for i in range(8)]
    M.box((0, 0, .935), (.30, .15, .05), 'steel', .012); [M.box((s * .135, 0, .985), (.045, .15, .075), 'steel', .010) for s in (1, -1)]; M.tube([(.14, .08, .60), (.24, .10, .62), (.34, .11, .56)], .018, 'black', 8, 4)

T = {'t_1': t1, 't_2': t2, 't_3': t3, 't_4': t4, 'f_0': f0, 'f_1': f1, 'f_2': f2, 'f_3': f3, 's_0': s0, 's_1': s1, 's_2': s2, 's_3': s3, 'o_banquinho': banquinho, 'o_cavalete': cavalete}
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in (sys.argv[2:] or T):
        M = Model(n)
        try: T[n](M); finish(M, OUT + n + ('.bin' if FINO else 'b.bin'), ground=None, dist=.30, samples=96 if FINO else 64)
        except Exception: import traceback; print('FALHA', n); traceback.print_exc(limit=-4)
