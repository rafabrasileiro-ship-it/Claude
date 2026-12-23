"""Carrocerias: funções comuns (casco moldado, cabine, faróis, para-choques...) e cada veículo do jogo."""
from molde import *
from rodas import wheel

def body(x0, x1, zt, zs, ws, zm, wm, zb, wb, rn=(.55, .55), p=(4.2, 4.2), n=46, crown=.62, hw=.80, rs=.06, rc=.12, rb=.07, kz=(.10, .10), bulge=(), mat='paint', zc=None):
    """Casco da carroceria. Curvas (listas de pontos (x, valor)): zt topo no centro, zs ombro, ws meia-largura no ombro, (zm, wm) meia-altura e largura máxima,
    (zb, wb) soleira. rn/p = comprimento e expoente do arredondamento em planta (traseira, frente). bulge = [(x, ganho, raio)] para-lamas alargados."""
    n = qs(n, 14)
    f = [pchip(c) if hasattr(c, '__len__') else (lambda x, c=c: np.full_like(np.asarray(x, float), c)) for c in (zt, zs, ws, zm, wm, zb, wb)]
    u = np.linspace(0, 1, n); s = .5 - .5 * np.cos(u * pi); X = x0 + (x1 - x0) * (.45 * u + .55 * s); R = []
    for x in X:
        a, b, c, d, e, g, h = [float(q(x)) for q in f]; ky = kz_ = 1.
        for (ln, pw, kk, t) in ((rn[1], p[1], kz[1], (x - (x1 - rn[1])) / rn[1]), (rn[0], p[0], kz[0], ((x0 + rn[0]) - x) / rn[0])):
            if t > 0: t = min(t, 1); ky *= max(.0, 1 - (t * .975) ** pw) ** (1 / pw); kz_ *= 1 - kk * t ** 4
        bl = sum(w * math.exp(-((x - xb) / rr) ** 4) for xb, w, rr in bulge)
        c += bl * .8; e += bl; zc_ = (g + b) / 2 if zc is None else zc; hh = a - b
        P = [(0, g), (h * ky, g), (e * ky, d), (c * ky, b), (c * ky * hw, b + hh * crown), (0, a)]; P = [(y, zc_ + (z - zc_) * kz_) for y, z in P]
        half_ = fillet(P + [(-1, a), (-1, g)], [0, rb, .30, rs, rc, 0, 0, 0], 5)[:-2]
        # pontos extras nos trechos longos (lateral e capô) para reflexos mais fiéis
        q = [half_[0]]
        for i in range(1, len(half_)): q.append(half_[i])
        half_ = np.array(q); R.append(np.concatenate([[(x, y, z) for y, z in half_], [(x, -y, z) for y, z in half_[-2:0:-1]]]))
    k = grid_skin(R, mat); k.f = f; k.x = (x0, x1); return k

def cabin(z0, z1, xr, xf, w, rc=.16, bow=(.05, .10), crown=.045, re=.07, barrel=.02, n=9, mat='paint', dome=5):
    """Cabine: xr(z), xf(z), w(z) são listas de pontos (z, valor) entre a cintura z0 e o teto z1. bow = curvatura do vidro traseiro e do para-brisa em planta."""
    fr, ff, fw = pchip(xr), pchip(xf), pchip(w); R = []
    def loop(z, ins=0., s=1.):
        a, b, h = float(fr(min(z, z1))) + ins, float(ff(min(z, z1))) - ins, float(fw(min(z, z1))) - ins; cx = (a + b) / 2
        r = max(.02, rc - ins * .5); P = []; yy = np.linspace(-1, 1, 7)
        for y in yy: P.append((b - bow[1] * y * y - (0), y * (h - r)))
        P += [(b - bow[1] - r * (1 - math.sin(t)) , h - r * (1 - math.cos(t))) for t in np.linspace(pi / 2, 0, 5)[1:-1][::1]] if False else []
        A = [(b - bow[1] - r + r * math.cos(t), h - r + r * math.sin(t)) for t in np.linspace(0, pi / 2, 5)[1:]]
        sx = np.linspace(1, 0, 8)[1:-1]; S = [(a + bow[0] + r + (b - bow[1] - r - a - bow[0] - r) * t, h + barrel * (1 - (2 * t - 1) ** 2)) for t in sx]
        B = [(a + bow[0] + r - r * math.sin(t), h - r + r * math.cos(t)) for t in np.linspace(0, pi / 2, 5)]
        left = [(b - bow[1] * y * y, y * (h - r)) for y in np.linspace(0, 1, 4)] + A + S + B + [(a + bow[0] * y * y, y * (h - r)) for y in np.linspace(1, 0, 4)[1:]]
        L = left + [(x, -y) for x, y in left[-2:0:-1]]
        return [(cx + (x - cx) * s, y * s, z) for x, y in L]
    for i in range(n): R.append(loop(z0 + (z1 - re - z0) * i / (n - 1)))
    for i in range(1, 5): t = pi / 2 * i / 4; R.append(loop(z1 - re + re * math.sin(t), re * (1 - math.cos(t))))
    top = np.array(loop(z1, re)); cx, hx, hy = (top[:, 0].max() + top[:, 0].min()) / 2, np.ptp(top[:, 0]) / 2, np.ptp(top[:, 1]) / 2; dm = qs(dome, 3)
    for i in range(1, dm + 1): s = 1 - i / (dm + .25); R.append([(x, y, z1 + crown * max(0., 1 - ((x - cx) / hx) ** 2) * max(0., 1 - (y / hy) ** 2)) for x, y, _ in loop(z1, re, s)])
    return grid_skin(R, mat)

def well(k, x, z, r, yo, yi, mat='gasket', rr=(0, 0), seg=30):
    """Caixa de roda dos dois lados: cilindro de raio r do lado de fora (yo) até yi."""
    for s in (1, -1): k.cut_cyl((x, s * yi, z), (x, s * (yo + .3), z), r, mat, seg)

def flare(M, k, x, z, r, a0, a1, w=.055, t=.03, mat='plastic', seg=16, yo=None, off=0.):
    """Alargador: aba ao longo do arco da caixa de roda, apoiada na lateral do casco."""
    P = []; H = []; seg = qs(seg, 9)
    for a in np.linspace(a0, a1, seg * 2):      # só onde existe lateral em volta do arco (carros elevados; arco que sobe até o capô)
        h = k.hit('+y', x + math.cos(a) * (r + .03), z + math.sin(a) * (r + .03))
        if h is not None: H.append((a, h[0][1]))
    if len(H) < 4: return
    ym = max(h[1] for h in H); ok = [a for a, y in H if y > ym - .075]
    if len(ok) < 4: return
    a0, a1 = ok[0], ok[-1]
    for a in np.linspace(a0, a1, seg):
        px, pz = x + math.cos(a) * r, z + math.sin(a) * r; h = k.hit('+y', x + math.cos(a) * (r + .03), z + math.sin(a) * (r + .03)); y = h[0][1] if h is not None else (P[-1][1] if P else yo)
        if yo is not None: y = max(y, yo) if h is None else y
        P.append((px, y, pz))
    P = np.array(P); V = []; n = len(P)
    for i, a in enumerate(np.linspace(a0, a1, seg)):
        c, s = math.cos(a), math.sin(a); x_, y, z_ = P[i]; tp = math.sin(pi * i / (n - 1)) ** .35 if n > 2 else 1; W = w * (.35 + .65 * tp)
        V.append([(x_ - c * .012, y - .10, z_ - s * .012), (x_ - c * .012, y + W * .92, z_ - s * .012), (x_ + c * t * .5, y + W, z_ + s * t * .5), (x_ + c * t * 1.6, y + W * .75, z_ + s * t * 1.6), (x_ + c * t * 3.4, y + off - .004, z_ + s * t * 3.4), (x_ + c * t * 3.4, y - .10, z_ + s * t * 3.4)])
    with M.mirror(): M.loft(V, mat, ang=42, wear=.5)

def lamp(M, p, r, d=(1, 0, 0), ring='chrome', lens='lamp', depth=.05, seg=20, bulb=True, w=.012):
    """Farol redondo: aro, fundo e lente abaulada."""
    B = frame_to(d); p = np.array(p, float)
    M.lathe([(-depth * 1.5, .001), (-depth * 1.5, r * .62), (-depth, r * 1.02), (.004, r * 1.10), (.014, r * 1.06), (.010, r * .96), (-.004, r * .93)], p, B, ring, seg, ang=40, wear=.2)
    M.lathe([(-.006, r * .95), (.010, r * .72), (.018, r * .40), (.021, .001)], p, B, lens, seg, ang=60, wear=0)

def plan(k, side, z, ys):
    """Contorno em planta da frente/traseira do casco na altura z."""
    P = []
    for y in ys:
        h = k.hit(side, y, z)
        if h is not None: P.append(h[0])
    return np.array(P)

def bumper(M, k, front, z, h, w, t=.06, mat='plastic', wrap=.55, n=19, gap=.012, r=.025, zs=None, taper=1.):
    """Para-choque que acompanha a planta do casco e contorna os cantos até as caixas de roda. wrap = comprimento lateral depois do canto."""
    x0, x1 = k.x; xe = x1 if front else x0; s = 1 if front else -1; zq = z if zs is None else zs; P = []
    for x in np.linspace(xe - s * wrap, xe - s * .06, 8):
        q = k.hit('+y', x, zq)
        if q is not None: P.append(q[0] + np.array([0, gap + t * .3, 0]))
    ym = P[-1][1] if len(P) else w
    F = []
    for y in np.linspace(ym * .90, 0, 7):
        q = k.hit('+x' if front else '-x', y, zq)
        if q is not None: F.append(q[0] + np.array([s * (gap + t * .3), 0, 0]))
    L = np.array(P + F); L[:, 2] = z; L = np.concatenate([L, (L * [1, -1, 1])[::-1][1:]]); L = crom(L, 2); L = np.array([(*p[:2], z) for p in LineString(L[:, :2]).simplify(.0016).coords])      # sem pontos sobrando nos trechos retos
    sec = fillet([(-t * .7, -h / 2), (t * .5, -h / 2 * taper), (t * .5, h / 2 * taper), (-t * .7, h / 2)], r, 3)
    M.sweep(L if front else L[::-1], sec if not front else sec, mat, up=(0, 0, 1), wear=.8, ang=38)

def mirror_(M, x, y, z, mat='paint', arm=.10, k=1., glass=True):
    with M.mirror():
        M.tube([(x, y - .02, z - .05), (x + .01, y + arm * .6, z - .03), (x, y + arm, z)], .014, 'plastic', 6, 3)
        M.loft([[(x - .045 * k, y + arm - .02 + a * 1.0, z + b) for a, b in rrect(.19 * k, .13 * k, .03, 3)], [(x + .02 * k, y + arm - .02 + a, z + b) for a, b in rrect(.20 * k, .135 * k, .04, 3)], [(x + .055 * k, y + arm - .02 + a * .75, z + b * .72) for a, b in rrect(.20 * k, .135 * k, .04, 3)]], mat, ang=50)
        if glass: M.box((x - .048 * k, y + arm - .02, z), (.008, .165 * k, .105 * k), 'chrome', .003)

def plate(M, k, side, y, z, w=.40, h=.13):
    q = k.hit(side, y, z)
    if q is None: return
    s = 1 if side == '+x' else -1; x = q[0][0] + s * .016; M.box((x, y, z), (.012, w, h), 'white', .004, wear=.3); M.box((x + s * .004, y, z), (.010, w * .86, h * .55), 'black', .002, wear=0)

def tip(M, x, y, z, r, d=(-1, 0, 0), L=.16, mat='chrome'):
    """Ponteira de escapamento com fundo escuro; marca o ponto da chama (encaixe 5)."""
    d = np.array(d, float); d /= np.linalg.norm(d); p = np.array([x, y, z], float); B = frame_to(d); M.anchor(5, p, d, r / .045)
    M.lathe([(-L, .001), (-L, r * .9), (0, r), (.004, r * .96), (0, r * .84), (-L * .4, r * .80)], p, B, mat, 14, ang=35); M.lathe([(-L * .4, r * .82), (-L * .4, .001)], p, B, 'gasket', 12)

def handle(M, k, x, z, mat='chrome', w=.13):
    q = k.hit('+y', x, z)
    if q is not None:
        with M.mirror(): M.box(q[0] + np.array([0, .014, 0]), (w, .022, .028), mat, .008, wear=.2)

def wiper(M, c, xs=((.05, .12, .55), (.0, -.42, .55))):
    for dx, y, ln in xs: pass


def stripes(M, sk, y0, w, xr, mat='slot', side='+z', extra=None):
    """Faixa central sobre capô/teto/tampa (recortada por trechos de x) + filetes laterais opcionais."""
    for a, b in xr:
        for k in sk:
            sk_ = k; 
            if y0 == 0: sk_.patch(M, side, [(a, -w / 2), (b, -w / 2), (b, w / 2), (a, w / 2)], mat, .0035, .003, .09)
            else:
                for s in (1, -1): sk_.patch(M, side, [(a, s * y0 - w / 2), (b, s * y0 - w / 2), (b, s * y0 + w / 2), (a, s * y0 + w / 2)], mat, .0035, .003, .09)

def porta(xc, zc, R, xb, zb, x1, zs, x2=None, n=5):
    """Contorno da porta traseira: desce da cintura (xb, zb), acompanha a caixa de roda (centro xc, zc e raio R) até a soleira zs e sobe na coluna B em x1."""
    a0 = math.acos(min(1, max(-1, (xb - xc) / R))); a1 = max(0., math.asin(min(1, max(-1, (zs - zc) / R))))
    arc = [(xc + math.cos(a) * R, zc + math.sin(a) * R) for a in np.linspace(a0, a1, n)]
    return [(xb, zb)] + [(x, z) for x, z in arc if z > zs + .02] + [(xc + math.cos(a1) * R, zs), (x1, zs), (x1 if x2 is None else x2, zb)]

def hatch(M, kit=False, rally=False, lift=0., mirrorc='paint'):
    """Hatch compacto de duas portas. kit = saias, alargadores e aerofólio; rally = faróis auxiliares e barra; lift = suspensão elevada."""
    dz = lift; ax = (-1.17, 1.20); rw = .36 + lift * .28; zw = rw; ra = rw + .065
    wd = .06 if kit or rally else .02
    k = body(-1.84, 1.86, [(-1.84, .86), (-1.6, .93), (.55, .97), (.75, .945), (1.4, .86), (1.72, .79), (1.86, .72)], [(-1.84, .80), (-1.2, .845), (.6, .855), (1.5, .77), (1.86, .69)], [(-1.84, .80), (0, .835), (1.86, .775)],
             [(-1.84, .58), (1.86, .52)], [(-1.84, .855), (0, .88), (1.86, .83)], [(-1.84, .34), (-1.5, .25), (1.45, .22), (1.86, .27)], .83, rn=(.40, .50), p=(5, 4.2), bulge=[(ax[0], wd, .55), (ax[1], wd, .55)], rs=.05, crown=.70, hw=.84)
    for o in range(len(k.V)): k.V[o][2] += dz
    k.bvh(); zz = lambda z: z + dz
    c = cabin(zz(.86), zz(1.43), [(zz(.86), -1.74), (zz(1.43), -1.36)], [(zz(.86), .80), (zz(1.43), .10)], [(zz(.86), .80), (zz(1.1), .775), (zz(1.43), .655)], rc=.13, bow=(.05, .13), crown=.035, re=.085, barrel=.03)
    for x in ax: well(k, x, zw, ra, .7, .52)
    k.add(M); c.add(M)
    m = 'plastic' if not kit or rally else 'paint'
    for x in ax: flare(M, k, x, zw, ra, -.22 + (.0 if x > 0 else 0), pi + .22, .05 if kit or rally else .025, .022, m)
    wheel(M, ax[0], .755 + wd, zw, rw, .25 + wd * .6, 'esporte' if kit else 'aco' if not rally else 'cinco', 'rua' if not lift else 'cravo', mrim='chrome' if kit else 'steel' if not rally else 'white'); wheel(M, ax[1], .755 + wd, zw, rw, .25 + wd * .6, 'esporte' if kit else 'aco' if not rally else 'cinco', 'rua' if not lift else 'cravo', steer=True, mrim='chrome' if kit else 'steel' if not rally else 'white')
    # vidros
    g = lambda P, sk=c, side='+y', both=True, **q: sk.patch(M, side, [(a, zz(b)) for a, b in P], 'gasket', .005, .004, .08, r=.045, both=both, **q)
    v = lambda P, sk=c, side='+y', both=True, **q: sk.patch(M, side, [(a, zz(b)) for a, b in P], 'glass', .010, .008, .08, r=.04, both=both, **q)
    A = [(-.555, .925), (.42, .925), (-.02, 1.33), (-.535, 1.35)]; B = [(-1.42, .955), (-.655, .928), (-.635, 1.35), (-1.22, 1.33)]
    for P in (A, B):
        c_ = np.mean(P, 0); g([tuple(c_ + (np.array(q) - c_) * np.array([1.05, 1.10])) for q in P]); v(P)
    W = [(-.60, .915), (.60, .915), (.50, 1.36), (-.50, 1.36)]; g([(a * 1.05, .905 if b < 1 else 1.375) for a, b in W], side='+x', both=False); v(W, side='+x', both=False)
    W = [(-.60, .99), (.60, .99), (.50, 1.35), (-.50, 1.35)]; g([(a * 1.05, .98 if b < 1 else 1.365) for a, b in W], side='-x', both=False); v(W, side='-x', both=False)
    for y0, y1 in ((-.05, .42), (-.48, -.02)):      # limpadores
        a, b = c.hit('+x', y0, zz(.93)), c.hit('+x', y1, zz(.96))
        if a and b: M.tube([a[0] + [.02, 0, 0], b[0] + [.02, 0, 0]], .008, 'black', 5, smooth=False)
    # frente
    k.patch(M, '+x', [(-.74, zz(.545)), (.74, zz(.545)), (.72, zz(.70)), (-.72, zz(.70))], 'grille', .006, .01, .06, r=.04)
    if kit:
        for z in (.545, .70): k.line(M, '+x', [(-.72, zz(z)), (.72, zz(z))], .016, 'red', .010)
    for z in (.585, .62, .655): k.line(M, '+x', [(-.46, zz(z)), (.46, zz(z))], .010, 'black', .012)
    for s in (1, -1):
        q = k.hit('+x', s * .585, zz(.622)); lamp(M, q[0] + [.012, 0, 0], .072, (1, 0, 0), 'chrome')
        if kit: q = k.hit('+x', s * .405, zz(.622)); lamp(M, q[0] + [.010, 0, 0], .058, (1, 0, 0), 'black')
        k.patch(M, '+x', [(s * .70, zz(.40)), (s * .52, zz(.40)), (s * .52, zz(.45)), (s * .70, zz(.45))], 'amber', .05, .006, .05)
    bumper(M, k, True, zz(.415), .19, .85, .07, 'plastic' if not kit else 'paint', wrap=.42); bumper(M, k, False, zz(.45), .19, .85, .07, 'plastic' if not kit else 'paint', wrap=.42)
    k.patch(M, '+x', [(-.42, zz(.27)), (.42, zz(.27)), (.46, zz(.34)), (-.46, zz(.34))], 'grille', .03, .01, .08)
    plate(M, k, '-x', 0, zz(.45)); 
    # traseira
    for s in (1, -1):
        k.patch(M, '-x', [(s * .50, zz(.62)), (s * .755, zz(.62)), (s * .755, zz(.77)), (s * .50, zz(.77))], 'tail', .014, .012, .06, r=.02); k.patch(M, '-x', [(s * .50, zz(.62)), (s * .57, zz(.62)), (s * .57, zz(.77)), (s * .50, zz(.77))], 'white', .021, .006, .06, r=.01)
    k.line(M, '-x', [(-.62, zz(.57)), (.62, zz(.57)), (.70, zz(.80)), (-.70, zz(.80))], .012, closed=True)
    # laterais
    k.line(M, '+y', [(.60, zz(.85)), (.63, zz(.44)), (.56, zz(.29)), (-.58, zz(.29)), (-.605, zz(.40)), (-.605, zz(.86))], .012, both=True)
    k.line(M, '+y', [(-1.6, zz(.60)), (1.55, zz(.56))], .035, 'plastic' if not kit else 'red', .006, both=True) if not rally else None
    k.line(M, '+z', [(1.62, -.60), (.86, -.66), (.86, .66), (1.62, .60)], .011)
    handle(M, k, -.46, zz(.765), 'plastic'); mirror_(M, .50, .76, zz(.99), mirrorc)
    k.line(M, '+y', [(-1.70, zz(.665)), (-1.58, zz(.665)), (-1.58, zz(.775)), (-1.70, zz(.775))], .009, closed=True)
    if kit or rally:
        with M.mirror(): M.box((.02, .86, zz(.235)), (1.62, .10, .07), 'paint' if kit and not rally else 'plastic', .02)
        with M.at(-1.44, 0, zz(1.405)):      # aerofólio de teto
            M.prism([(-.22, .03), (.22, -.01), (.22, .02), (-.20, .065)], 'xz', -.60, .60, 'paint', .008, r=.01)
            with M.mirror(): M.box((-.02, .60, .01), (.42, .02, .12), 'paint', .008)
    tip(M, -1.90, -.52, zz(.25), .04); 
    if kit: tip(M, -1.90, -.42, zz(.25), .04)
    M.tube([(-1.30, -.3, zz(1.46)), (-1.55, -.3, zz(1.80))], .006, 'black', 5, smooth=False)
    if rally:
        for y in (-.42, -.14, .14, .42):
            q = k.hit('+x', y, zz(.60)); M.box((q[0][0] + .06, y, zz(.62)), (.04, .03, .26), 'iron', .004); lamp(M, (q[0][0] + .13, y, zz(.74)), .10, (1, 0, 0), 'black')
        M.tube([(1.92, -.62, zz(.50)), (1.98, -.60, zz(.62)), (1.98, .60, zz(.62)), (1.92, .62, zz(.50))], .022, 'iron', 8)
        for s in (1, -1): k.patch(M, '+z', [(1.0, s * .25), (1.25, s * .25), (1.25, s * .45), (1.0, s * .45)], 'gasket', .012, .01, .08, r=.02)
        M.box((-.35, 0, zz(1.50)), (.34, .30, .09), 'paint', .03, 2, top=(.7, .8))      # entrada de ar no teto
        M.box((-.175, 0, zz(1.50)), (.02, .22, .05), 'gasket', .0)
    return k, c, dz

# ================================================================ sedãs e cupês (três volumes)
def glass(M, k, side, P, both=False, r=.045, frame='gasket', grow=.022, off=.010, mat='glass'):
    """Vidro com guarnição preta em volta."""
    pg = Polygon(fillet(P, r)); fr = pg.buffer(grow, join_style=2)
    k.patch(M, side, list(fr.exterior.coords)[:-1], frame, off * .5, .004, .08, both=both, holes=[list(pg.buffer(-.016).exterior.coords)[:-1]]);      # só a moldura: embaixo do vidro não aparece
    k.patch(M, side, list(pg.exterior.coords)[:-1], mat, off, .008, .08, both=both)

def arco(y, zq, zc, n=7):
    """Base curva do para-brisa: cantos em zq (linha das janelas laterais) e centro em zc (acima do capô abaulado)."""
    return [(a, zc + (zq - zc) * (a / y) ** 2) for a in np.linspace(-y, y, n)]

def wipers(M, c, z, ys=((-.05, .42), (-.52, -.05)), dz=.035):
    for a, b in ys:
        p, q = c.hit('+x', a, z), c.hit('+x', b, z + dz)
        if p and q: M.tube([p[0] + [.018, 0, .004], q[0] + [.022, 0, 0]], .008, 'black', 5, smooth=False)

def rectlamp(M, k, side, y, z, w, h, mat='lamp', rim='chrome', off=.012, r=.018):
    k.patch(M, side, rrect_at(y, z, w + .035, h + .035), rim, off * .7, .008, .06, r=r); k.patch(M, side, rrect_at(y, z, w, h), mat, off + .006, .012, .05, r=r)
def rrect_at(y, z, w, h): return [(y - w / 2, z - h / 2), (y + w / 2, z - h / 2), (y + w / 2, z + h / 2), (y - w / 2, z + h / 2)]

def slats(M, k, side, y0, y1, z0, z1, n, mat='chrome', vert=0, off=.014, w=.012):
    for i in range(n): z = z0 + (z1 - z0) * (i + .5) / n; k.line(M, side, [(y0, z), (y1, z)], w, mat, off)
    for i in range(vert): y = y0 + (y1 - y0) * (i + .5) / vert; k.line(M, side, [(y, z0), (y, z1)], w, mat, off)

def sedan(M, police=False):
    ax = (-1.44, 1.48); rw = .36; ra = .43
    k = body(-2.42, 2.42, [(-2.42, .90), (-2.2, .945), (-1.3, .955), (.9, .965), (1.2, .955), (2.1, .905), (2.42, .82)], [(-2.42, .85), (-1, .885), (1, .885), (2.1, .845), (2.42, .79)], [(-2.42, .87), (0, .90), (2.42, .87)],
             [(-2.42, .55), (2.42, .52)], [(-2.42, .92), (0, .955), (2.42, .92)], [(-2.42, .36), (-2.0, .27), (1.9, .25), (2.42, .30)], .90, rn=(.32, .34), p=(6, 6), rs=.045, crown=.78, hw=.90, rc=.06, n=52)
    c = cabin(.90, 1.43, [(.90, -1.42), (1.43, -.98)], [(.90, 1.02), (1.43, .42)], [(.90, .83), (1.15, .80), (1.43, .69)], rc=.12, bow=(.06, .11), crown=.03, re=.07, barrel=.025)
    for x in ax: well(k, x, rw, ra, .75, .56)
    if police:   # portas e teto brancos
        k.add(M); c.mt = ['white'] * len(c.F); c.add(M); k.patch(M, '+y', porta(ax[0], rw, .50, -1.03, .875, .92, .31, .94, 7), 'white', .003, .002, .10, both=True)
    else: k.add(M); c.add(M)
    for x in ax: flare(M, k, x, rw, ra, -.12, pi + .12, .012, .014, 'chrome' if not police else 'black')
    for i, x in enumerate(ax): wheel(M, x, .80, rw, rw, .25, 'cal' if not police else 'aco', steer=i == 1, mrim='steel' if not police else 'black')
    for P in ([(-.275, .945), (.63, .945), (.20, 1.335), (-.265, 1.35)], [(-.945, .955), (-.365, .945), (-.355, 1.35), (-.865, 1.335)], [(-1.185, .97), (-1.015, .958), (-.935, 1.315), (-.965, 1.30)]): glass(M, c, '+y', P, True, .035, 'chrome' if not police else 'gasket', .014)
    glass(M, c, '+x', arco(.64, .952, .985) + [(.54, 1.375), (-.54, 1.375)], grow=.024); glass(M, c, '-x', [(-.64, .985), (.64, .985), (.54, 1.37), (-.54, 1.37)], grow=.024); wipers(M, c, .985)
    # frente: grade, faróis duplos retangulares e piscas
    k.patch(M, '+x', rrect_at(0, .665, .80, .20), 'gasket', .008, .006, .05, r=.02); slats(M, k, '+x', -.38, .38, .575, .755, 7, 'chrome', 13); k.line(M, '+x', [(-.41, .56), (.41, .56), (.41, .77), (-.41, .77)], .022, 'chrome', .016, closed=True)
    for s in (1, -1):
        rectlamp(M, k, '+x', s * .52, .665, .16, .125); rectlamp(M, k, '+x', s * .70, .665, .16, .125); k.patch(M, '+y' if s > 0 else '-y', rrect_at(2.28, .665, .12, .13), 'amber', .012, .008, .05, r=.015)
        rectlamp(M, k, '-x', s * .63, .665, .36, .15, 'tail', 'chrome'); k.patch(M, '-x', rrect_at(s * .50, .665, .07, .13), 'white', .022, .006, .05, r=.01)
    bumper(M, k, True, .44, .17, .95, .11, 'chrome' if not police else 'black', wrap=.36); bumper(M, k, False, .45, .17, .95, .11, 'chrome' if not police else 'black', wrap=.36)
    bumper(M, k, True, .44, .045, .95, .135, 'gasket', wrap=.34); bumper(M, k, False, .45, .045, .95, .135, 'gasket', wrap=.34)
    plate(M, k, '-x', 0, .67); k.line(M, '+y', [(-2.30, .53), (2.30, .53)], .04, 'chrome' if not police else 'gasket', .008, both=True)
    k.line(M, '+y', porta(ax[0], rw, .50, -1.03, .87, -.32, .33, n=8), .011, both=True); k.line(M, '+y', [(-.32, .33), (.90, .33), (.94, .87)], .011, both=True)
    for x in (-.89, -.17): handle(M, k, x, .78, 'chrome' if not police else 'black')
    k.line(M, '+z', [(2.22, -.74), (1.12, -.76), (1.12, .76), (2.22, .74)], .011); k.line(M, '+z', [(-2.28, -.72), (-1.52, -.72), (-1.52, .72), (-2.28, .72)], .011)
    k.line(M, '+z', [(1.14, 0), (2.36, 0)], .02, 'chrome' if not police else 'black', .006); mirror_(M, .74, .84, 1.0, 'chrome' if not police else 'black')
    tip(M, -2.50, -.58, .27, .038); tip(M, -2.50, .58, .27, .038); M.tube([(1.0, .72, .95), (.90, .74, 1.75)], .006, 'black', 5, smooth=False)
    if police:
        M.box((-.10, 0, 1.495), (.24, 1.10, .05), 'black', .015)                                                  # barra de luzes
        for y, m in ((.36, 'beaconR'), (-.36, 'beaconB')): M.loft([[(-.10 + a, y + b, 1.52) for a, b in rrect(.22, .44, .05)], [(-.10 + a, y + b, 1.60) for a, b in rrect(.20, .43, .05)], [(-.10 + a * .7, y + b * .92, 1.625) for a, b in rrect(.20, .43, .05)]], m, ang=60)
        M.box((-.10, 0, 1.56), (.20, .24, .09), 'chrome', .02)
        for s in (1, -1): M.box((2.60, s * .40, .55), (.05, .07, .52), 'black', .012)                               # quebra-mato
        for z in (.42, .60, .76): M.tube([(2.62, -.62, z), (2.65, -.40, z), (2.65, .40, z), (2.62, .62, z)], .026, 'black', 8)
        lamp(M, (.80, .92, 1.06), .055, (1, .1, 0), 'chrome'); M.tube([(-2.0, .5, .93), (-2.0, .5, 1.60)], .006, 'black', 5, smooth=False)
    return k, c

def musc(M, kind):
    """Cupês dos anos 70. kind: 'marauder' (fastback com compressor), 'maverick' ou 'opala'."""
    q = kind; mv, op, mr = q == 'maverick', q == 'opala', q == 'marauder'
    X0, X1 = {'marauder': (-2.36, 2.42), 'maverick': (-2.24, 2.36), 'opala': (-2.48, 2.44)}[q]; ax = {'marauder': (-1.36, 1.50), 'maverick': (-1.28, 1.44), 'opala': (-1.42, 1.50)}[q]
    H = {'marauder': 1.31, 'maverick': 1.34, 'opala': 1.40}[q]; rr, rf = (.39, .36) if mr else (.37, .355); hip = {'marauder': .085, 'maverick': .05, 'opala': .03}[q]
    zt = {'marauder': [(-2.36, .84), (-2.1, .88), (-1.2, .93), (.7, .925), (1.0, .915), (2.1, .84), (2.42, .74)], 'maverick': [(-2.24, .82), (-2.0, .875), (-1.2, .92), (.6, .93), (.9, .92), (2.0, .85), (2.36, .76)], 'opala': [(-2.48, .88), (-2.25, .925), (-1.2, .945), (.8, .955), (1.1, .945), (2.1, .885), (2.44, .81)]}[q]
    zs = {'marauder': [(-2.36, .80), (-1.4, .875), (-.4, .815), (1.4, .815), (2.42, .72)], 'maverick': [(-2.24, .79), (-1.3, .865), (-.4, .83), (1.3, .81), (2.36, .73)], 'opala': [(-2.48, .84), (-1.2, .885), (.8, .865), (2.44, .78)]}[q]
    k = body(X0, X1, zt, zs, [(X0, .85), (-1.3, .90), (.0, .865), (1.4, .875), (X1, .83)], [(X0, .56), (X1, .50)], [(X0, .90), (-1.3, .945), (0, .92), (1.4, .925), (X1, .89)], [(X0, .36), (X0 + .4, .24), (1.8, .22), (X1, .28)], .86,
             rn=(.34, .42), p=(5, 4.6), bulge=[(ax[0], hip, .52), (ax[1], hip * .6, .5)], rs=.05, crown=.74, hw=.86, rc=.10, n=52)
    ca = {'marauder': dict(xr=[(.86, -1.98), (1.1, -1.42), (H, -.72)], xf=[(.86, .86), (H, .20)]), 'maverick': dict(xr=[(.86, -1.86), (1.1, -1.34), (H, -.80)], xf=[(.86, .80), (H, .16)]), 'opala': dict(xr=[(.88, -1.55), (1.15, -1.20), (H, -.86)], xf=[(.88, .92), (H, .28)])}[q]
    c = cabin(.86 if not op else .88, H, ca['xr'], ca['xf'], [(.86, .80), (1.1, .765), (H, .64)], rc=.13, bow=(.05, .13), crown=.03, re=.075, barrel=.03)
    for x, r in zip(ax, (rr, rf)): well(k, x, r, r + .065, .74, .54)
    if op: k.add(M); c.add(M)
    else: k.add(M); c.add(M)
    trim = 'chrome' if op else 'black'
    for x, r in zip(ax, (rr, rf)): flare(M, k, x, r, r + .065, -.12, pi + .12, .014, .014, trim if op else 'paint')
    wheel(M, ax[0], .775 + hip * .8, rr, rr, .31 if mr else .28, 'classico' if not op else 'cal', mrim='chrome'); wheel(M, ax[1], .785 + hip * .5, rf, rf, .25, 'classico' if not op else 'cal', steer=True, mrim='chrome')
    zb = .945 if op else .925; zq = H - .085
    if mr: W = [[(-.62, zb), (.50, zb), (.08, zq), (-.44, zq)], [(-1.02, zb + .05), (-.70, zb + .02), (-.53, zq - .01), (-.66, zq - .06)]]
    elif mv: W = [[(-.52, zb), (.44, zb), (.02, zq), (-.42, zq)], [(-1.04, zb + .04), (-.60, zb + .01), (-.50, zq), (-.70, zq - .03)]]
    else: W = [[(-.48, zb), (.52, zb), (.08, zq), (-.44, zq)], [(-1.10, zb + .01), (-.56, zb), (-.52, zq), (-.84, zq - .01)]]
    for P in W: glass(M, c, '+y', P, True, .035, trim, .013)
    glass(M, c, '+x', arco(.60, zb + .003, .957 if not op else .975) + [(.49, H - .055), (-.49, H - .055)], grow=.022, frame=trim if op else 'gasket'); wipers(M, c, .96)
    # vidro traseiro: visto de cima, porque é muito inclinado
    if op: glass(M, c, '-x', [(-.58, 1.0), (.58, 1.0), (.48, H - .06), (-.48, H - .06)], grow=.022, frame='chrome')
    else: glass(M, c, '+z', [(-1.66 if mr else -1.58, -.50), (-1.66 if mr else -1.58, .50), (-.88 if mr else -.94, .43), (-.88 if mr else -.94, -.43)], grow=.022, r=.05)
    zg = {'marauder': .60, 'maverick': .60, 'opala': .635}[q]; xe = X1
    if mr:      # grade larga com faróis duplos embutidos
        k.patch(M, '+x', [(-.80, zg - .085), (.80, zg - .085), (.80, zg + .085), (-.80, zg + .085)], 'gasket', .006, .008, .05, r=.03); slats(M, k, '+x', -.36, .36, zg - .075, zg + .075, 6, 'iron')
        for s in (1, -1):
            for y in (.67, .47): p = k.hit('+x', s * y, zg); lamp(M, p[0] + [.012, 0, 0], .072)
        k.line(M, '+x', [(-.82, zg - .10), (.82, zg - .10), (.82, zg + .10), (-.82, zg + .10)], .018, 'chrome', .012, closed=True)
    elif mv:    # grade trapezoidal e faróis redondos
        k.patch(M, '+x', [(-.44, zg - .09), (.44, zg - .09), (.52, zg + .09), (-.52, zg + .09)], 'gasket', .006, .008, .05, r=.02); slats(M, k, '+x', -.44, .44, zg - .08, zg + .08, 7, 'iron'); k.line(M, '+x', [(-.46, zg - .10), (.46, zg - .10), (.54, zg + .10), (-.54, zg + .10)], .018, 'chrome', .012, closed=True)
        for s in (1, -1): p = k.hit('+x', s * .665, zg + .005); lamp(M, p[0] + [.014, 0, 0], .092); k.patch(M, '+x', rrect_at(s * .66, .455, .16, .05), 'amber', .03, .006, .05)
    else:       # Opala: grade preta larga com moldura cromada e faróis retangulares
        k.patch(M, '+x', rrect_at(0, zg, 1.56, .19), 'gasket', .006, .008, .05, r=.02); slats(M, k, '+x', -.48, .48, zg - .08, zg + .08, 5, 'chrome', 0, .014, .009); k.line(M, '+x', [(-.79, zg - .10), (.79, zg - .10), (.79, zg + .10), (-.79, zg + .10)], .020, 'chrome', .014, closed=True); k.line(M, '+x', [(0, zg - .09), (0, zg + .09)], .02, 'chrome', .016)
        for s in (1, -1): rectlamp(M, k, '+x', s * .625, zg, .24, .13); k.patch(M, '+y' if s > 0 else '-y', rrect_at(X1 - .20, zg, .13, .10), 'amber', .012, .008, .05, r=.015)
    # lanternas
    zl = {'marauder': .62, 'maverick': .62, 'opala': .68}[q]
    if op:
        k.patch(M, '-x', rrect_at(0, zl, 1.60, .17), 'chrome', .008, .008, .06, r=.02)
        for s in (1, -1):
            k.patch(M, '-x', rrect_at(s * .57, zl, .40, .12), 'tail', .018, .012, .05, r=.015)
            k.patch(M, '-x', rrect_at(s * .29, zl, .12, .12), 'white', .018, .010, .05, r=.015)
        k.patch(M, '-x', rrect_at(0, zl, .40, .12), 'black', .016, .008, .05, r=.015)
    elif mr:
        k.patch(M, '-x', rrect_at(0, zl, 1.62, .17), 'gasket', .008, .008, .06, r=.02); k.patch(M, '-x', rrect_at(0, zl, 1.50, .075), 'tail', .018, .014, .05, r=.02)
        for i in range(-5, 6): k.line(M, '-x', [(i * .135, zl - .05), (i * .135, zl + .05)], .016, 'black', .022)
    else:
        for s in (1, -1):
            for i in range(3): rectlamp(M, k, '-x', s * (.40 + i * .15), zl, .115, .13, 'tail', 'chrome')
    bz = .43; bumper(M, k, True, bz, .12 if not op else .16, .92, .10, 'chrome', wrap=.34); bumper(M, k, False, bz + .02, .12 if not op else .16, .92, .10, 'chrome', wrap=.34); plate(M, k, '-x', 0, .53 if not op else .68)
    # portas, capô e tampa
    d0, d1 = (-.60, .62) if not op else (-.52, .66); k.line(M, '+y', [(d0, .86), (d0 - .04, .31), (d1, .31), (d1 + .02, .86)], .011, both=True); handle(M, k, d0 + .14, .775)
    k.line(M, '+z', [(X1 - .24, -.70), (.96, -.74), (.96, .74), (X1 - .24, .70)], .011); xt = {'marauder': -2.02, 'maverick': -1.90, 'opala': -1.62}[q]; k.line(M, '+z', [(X0 + .12, -.70), (xt, -.72), (xt, .72), (X0 + .12, .70)], .011)
    mirror_(M, .60, .81, .985, 'chrome' if op else 'paint')
    if op: k.line(M, '+y', [(X0 + .1, .845), (-1.2, .885), (.8, .862), (X1 - .1, .79)], .016, 'chrome', .006, both=True); k.line(M, '+y', [(-1.0, .285), (1.05, .285)], .035, 'chrome', .006, both=True); c.line(M, '+y', [(-1.24, .92), (.60, .92)], .016, 'chrome', .008, both=True)
    if mv:
        k.patch(M, '+y', [(-2.05, .60), (2.1, .54), (2.1, .60), (-2.05, .73)], 'black', .004, .003, .08, both=True)
        for s in (1, -1): k.patch(M, '+z', [(1.05, s * .30), (2.12, s * .26), (2.12, s * .50), (1.05, s * .58)], 'black', .004, .004, .08, r=.03)
        M.box((1.62, 0, .905), (.62, .34, .07), 'paint', .025, 2, top=(.75, .8), shear=(-.04, 0)); M.box((1.93, 0, .905), (.02, .27, .035), 'gasket', 0)
        M.prism([(-2.36, .90), (-2.10, .87), (-2.10, .89), (-2.37, .955)], 'xz', -.80, .80, 'paint', .008)          # lábio traseiro
    if mr:
        blower(M, 1.36, .90); k.patch(M, '+z', [(1.02, -.24), (1.72, -.24), (1.72, .24), (1.02, .24)], 'gasket', .004, .004, .08, r=.05)
        for s in (1, -1): k.patch(M, '+z', [(1.02, s * .27), (2.28, s * .27), (2.28, s * .40), (1.02, s * .40)], 'white', .004, .003, .08); c.patch(M, '+z', [(-.84, s * .27), (.12, s * .27), (.12, s * .40), (-.84, s * .40)], 'white', .004, .003, .08)
        with M.mirror():
            M.tube([(.98, .92, .30), (.80, 1.0, .23), (-.55, 1.0, .23), (-.72, 1.02, .235)], .055, 'chrome', 10); M.tube([(.92, .93, .38), (.78, 1.0, .30), (.55, 1.0, .25)], .04, 'chrome', 8)
        for s in (1, -1): M.anchor(5, (-.74, s * 1.02, .235), (-1, 0, 0), .8)
        M.prism([(-2.44, .92), (-2.16, .86), (-2.14, .885), (-2.45, .99)], 'xz', -.84, .84, 'paint', .01)
    else:
        for s in (1, -1): tip(M, X0 - .08, s * .52, .26, .04)
    M.tube([(.92, -.72, .93), (.84, -.74, 1.60)], .006, 'black', 5, smooth=False)
    return k, c

def blower(M, x, z):
    """Compressor com dois carburadores e tomadas de ar, saindo do capô."""
    M.box((x, 0, z + .06), (.56, .34, .14), 'steel', .02); M.box((x - .02, 0, z + .20), (.50, .28, .18), 'chrome', .035, 2)
    for i in range(6): M.box((x - .20 + i * .075, 0, z + .20), (.016, .30, .19), 'steel', .003)
    M.cyl((x + .24, 0, z + .20), (x + .32, 0, z + .20), .115, 'iron', seg=18, bev=.01); M.cyl((x + .32, 0, z + .20), (x + .35, 0, z + .20), .06, 'chrome', seg=14)
    M.box((x + .29, .0, z + .06), (.05, .16, .30), 'gasket', .01)
    for dx in (-.13, .11): M.box((x + dx, 0, z + .325), (.20, .20, .07), 'steel', .012); M.cyl((x + dx, 0, z + .35), (x + dx, 0, z + .40), .075, 'chrome', seg=14)
    M.loft([[(x - .22, a, z + .40 + b) for a, b in rrect(.30, .02, .008)], [(x - .20, a, z + .47 + b) for a, b in rrect(.40, .15, .04)], [(x + .16, a, z + .475 + b) for a, b in rrect(.42, .15, .04)], [(x + .26, a, z + .47 + b) for a, b in rrect(.44, .17, .04)]], 'chrome', ang=50)
    M.box((x + .262, 0, z + .47), (.01, .37, .11), 'gasket', .0)
    for s in (1, -1): M.cyl((x + .27, s * .10, z + .47), (x + .255, s * .10, z + .47), .045, 'red', seg=12)

# ================================================================ supercarros em cunha
def wedge(M, dune=False):
    X0, X1 = -2.16, 2.18; ax = (-1.30, 1.32); rr, rf = .38, .345; fl = .075 if not dune else .10
    k = body(X0, X1, [(X0, .80), (-1.7, .87), (-.9, .885), (.2, .80), (1.2, .69), (1.75, .58), (2.0, .49), (X1, .40)], [(X0, .76), (-1.4, .82), (-.2, .72), (.7, .70), (1.32, .735), (1.75, .60), (2.0, .47), (X1, .375)], [(X0, .86), (-1.2, .90), (0, .87), (1.3, .87), (X1, .80)],
             [(X0, .50), (0, .46), (X1, .34)], [(X0, .92), (-1.2, .97), (0, .93), (1.3, .92), (X1, .86)], [(X0, .30), (-1.8, .19), (1.9, .16), (X1, .20)], .88, rn=(.22, .50), p=(6, 3.6), bulge=[(ax[0], fl, .50), (ax[1], fl * .6, .46)], rs=.035, crown=.80, hw=.88, rc=.08, n=54, zc=None)
    c = cabin(.68, 1.13, [(.68, -1.72), (.9, -1.50), (1.13, -.62)], [(.68, 1.18), (1.13, .12)], [(.68, .80), (.86, .765), (1.13, .54)], rc=.12, bow=(.02, .20), crown=.02, re=.06, barrel=.02, n=10)
    for x, r in zip(ax, (rr, rf)): well(k, x, r, r + .055, .78, .56)
    k.cut_prism([(-.92, .70), (-.42, .62), (-.50, .50), (-.95, .50)], 'xz', 1.3, .74); k.cut_prism([(-.92, .70), (-.42, .62), (-.50, .50), (-.95, .50)], 'xz', -1.3, -.74)     # tomadas de ar laterais
    k.add(M); c.add(M)
    for x, r in zip(ax, (rr, rf)): flare(M, k, x, r, r + .055, -.10, pi + .10, .035, .02, 'paint' if not dune else 'plastic')
    wheel(M, ax[0], .80 + fl * .8, rr, rr, .34, 'cinco', mrim='steel' if not dune else 'brass', seg=32); wheel(M, ax[1], .80 + fl * .5, rf, rf, .27, 'cinco', steer=True, mrim='steel' if not dune else 'brass', seg=32)
    glass(M, c, '+z', [(.98, -.62), (.98, .62), (.16, .43), (.16, -.43)], r=.05); glass(M, c, '+y', [(-.52, .80), (.58, .76), (.02, 1.055), (-.40, 1.06)], True, .03)
    p, q = c.hit('+z', .92, -.1), c.hit('+z', .42, .28)
    if p and q: M.tube([p[0] + [0, 0, .015], q[0] + [0, 0, .015]], .008, 'black', 5, smooth=False)
    # tampa do motor com persianas
    for i in range(7):
        x = -.72 - i * .13; a = c.hit('+z', x, 0)
        if a: M.box(a[0] + [0, 0, .012], (.085, .72 - i * .02, .016), 'black', .004, r=(0, .30, 0))
    c.line(M, '+z', [(-.64, -.42), (-1.60, -.44), (-1.60, .44), (-.64, .42)], .012, closed=True)
    # frente: faróis escamoteáveis abertos em fita, piscas e divisor
    for s in (1, -1):
        k.patch(M, '+z', [(1.62, s * .42), (1.92, s * .40), (1.86, s * .74), (1.60, s * .76)], 'gasket', .004, .004, .06, r=.03); k.patch(M, '+z', [(1.70, s * .45), (1.86, s * .44), (1.82, s * .70), (1.68, s * .72)], 'lamp', .016, .014, .05, r=.03)
        k.patch(M, '+x', rrect_at(s * .56, .345, .26, .045), 'amber', .010, .006, .05, r=.01)
        k.patch(M, '-x', rrect_at(s * .60, .62, .40, .13), 'gasket', .008, .006, .05, r=.02)
        for i in range(3): p = k.hit('-x', s * (.47 + i * .13), .62); lamp(M, p[0] - [.012, 0, 0], .052, (-1, 0, 0), 'black', ('tail', 'tail', 'amber')[i])
    k.patch(M, '-x', rrect_at(0, .60, .62, .17), 'grille', .008, .006, .06, r=.02); plate(M, k, '-x', 0, .43)
    M.prism(list(map(tuple, [(1.30, -.94), (2.05, -.88), (2.30, -.55), (2.36, 0), (2.30, .55), (2.05, .88), (1.30, .94)])), 'xy', .125, .155, 'black', .008)     # divisor dianteiro
    with M.mirror():
        M.box((0, .93, .20), (1.62, .10, .09), 'black', .02); M.box((-.70, .90, .60), (.34, .03, .02), 'black', .004, r=(0, .12, 0)); M.box((-.70, .90, .55), (.34, .03, .02), 'black', .004, r=(0, .08, 0))
    for i in range(6): M.box((-2.10, -.45 + i * .18, .22), (.34, .016, .13), 'black', .004)                              # difusor
    M.box((-2.05, 0, .28), (.30, 1.20, .02), 'black', .004)
    k.line(M, '+y', [(.62, .70), (.70, .30), (-.42, .27), (-.38, .72)], .011, both=True); k.line(M, '+z', [(1.98, -.62), (1.10, -.72), (1.10, .72), (1.98, .62)], .011); mirror_(M, .56, .74, .86, 'paint', .13, .9)
    if not dune:      # asa traseira
        with M.mirror(): M.prism([(-2.02, .84), (-1.72, .86), (-1.88, 1.18), (-2.10, 1.18)], 'xz', .62, .66, 'paint', .008)
        M.prism([(-2.30, 1.215), (-1.80, 1.165), (-1.80, 1.185), (-2.05, 1.22), (-2.31, 1.255)], 'xz', -.92, .92, 'paint', .006)
        with M.mirror(): M.box((-2.05, .925, 1.20), (.54, .018, .13), 'paint', .005)
    else:             # versão do deserto: faróis de longo alcance, entrada no teto e lábio traseiro
        for y in (-.36, -.12, .12, .36): p = k.hit('+z', 1.98, y); lamp(M, p[0] + [.02, 0, .10], .085, (1, 0, .05), 'black'); M.cyl(p[0], p[0] + [0, 0, .06], .015, 'iron', seg=6)
        M.loft([[(-1.05, a, 1.12 + b) for a, b in rrect(.20, .03, .01)], [(-.6, a, 1.20 + b) for a, b in rrect(.34, .13, .04)], [(-.22, a, 1.21 + b) for a, b in rrect(.36, .15, .05)]], 'paint', ang=50); M.box((-.218, 0, 1.21), (.01, .30, .10), 'gasket', 0)
        M.prism([(-2.28, .93), (-1.84, .85), (-1.82, .875), (-2.29, .995)], 'xz', -.90, .90, 'paint', .01)
        for s in (1, -1): k.patch(M, '+z', [(1.12, s * .20), (1.58, s * .20), (1.58, s * .34), (1.12, s * .34)], 'black', .004, .003, .08)
    for y in (-.30, -.19, .19, .30): tip(M, -2.24, y, .33, .045)
    return k, c
