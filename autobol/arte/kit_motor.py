# Peças de motor: bloco em V, em linha e boxer, cabeçotes, escapes, turbos, compressor, carburadores, cornetas, correias,
# bobinas e turbina a jato. Cada motor é montado na origem: y = 0 é o fundo do cofre e z aponta para a frente do carro.

from kit_carro import *  # noqa
from kit_carro import _co, _poe

#              cor        metal rug  brilho time verniz
material('aluminio', '#b9bcc0', .92, .38)
material('alu_escuro', '#70747a', .90, .46)
material('fundido', '#4a4d52', .70, .58)
material('ferrugem', '#6a4636', .55, .66)
material('laranja', '#e24c12', .0, .40, 0, 0, .8)
material('azul_motor', '#1c4fbe', .0, .40, 0, 0, .8)
material('vermelho', '#c3121c', .0, .40, 0, 0, .8)
material('enrugado', '#17181b', .0, .66)
material('amarelo_diesel', '#f2ae14', .0, .42, 0, 0, .7)
material('verde_diesel', '#1f8a45', .0, .42, 0, 0, .7)
material('mangueira', '#121315', .0, .62)
material('silicone_azul', '#1560e6', .0, .42, 0, 0, .5)
material('silicone_verm', '#d61b28', .0, .42, 0, 0, .5)
material('inox', '#a8acb2', 1.0, .24)
material('vela', '#f1efe8', .0, .4)
material('cabo_verm', '#d8202a', .0, .5)
material('cabo_azul', '#1d62e8', .0, .5)
material('cabo_lar', '#ff6410', .0, .5)
material('tit_ouro', '#c79349', 1.0, .24)
material('tit_roxo', '#7d4682', 1.0, .24)
material('tit_azul', '#3b62ae', 1.0, .24)
material('correia', '#0d0e0f', .0, .85)
material('latao', '#d0a63f', 1.0, .28)
material('ouro_fosco', '#d79a32', 1.0, .42)
material('ciano', '#00a8e0', .0, .4, .42)
material('roxo', '#8414ff', .0, .4, .55)
material('brasa', '#ff3a08', .0, .6, .50)
material('chama_azul', '#0a4dff', .0, .5, .55)
material('garrafa', '#1450d8', .0, .30, 0, 0, 1)
material('ceramica', '#dcd7c9', .0, .6)
material('papel_filtro', '#e9dcbb', .0, .8)
material('esponja', '#2a57c9', .0, .9)
TITANIO = [(.35, 'tit_ouro'), (.58, 'tit_roxo'), (.80, 'tit_azul'), (1, 'inox')]


class Motor:
    """fixo: peças paradas; giram: [(peças, eixo, centro, velocidade em rad/s com o motor em marcha)]."""

    def __init__(self):
        self.fixo, self.giram = [], []

    def __iadd__(self, obs):
        self.fixo += obs if isinstance(obs, list) else [obs]
        return self

    def roda(self, obs, eixo, centro, vel=20.0):
        self.giram.append((lista(obs), eixo, centro, vel))


# ---------------------------------------------------------------- formas

def para(obs, d, p=(0, 0, 0)):
    """Vira o eixo y da peça para a direção d e leva a origem até p."""
    d = np.array(d, float); d /= np.linalg.norm(d); e = np.cross((0, 1, 0), d); s = float(np.linalg.norm(e))
    if s > 1e-6:
        gira(obs, tuple(e / s), math.atan2(s, float(d[1])))
    elif d[1] < 0:
        gira(obs, 'x', PI)
    return move(obs, *p)


def curva3(pts, passo=.04, fecha=False):
    """Pontos de uma curva suave que passa por todos os pontos dados."""
    P = [np.array(p, float) for p in pts]; n = len(P); r = []
    if n == 2 and not fecha:
        return P
    for i in range(n if fecha else n - 1):
        a = P[(i - 1) % n] if fecha or i > 0 else 2 * P[0] - P[1]; b, c = P[i], P[(i + 1) % n]; d = P[(i + 2) % n] if fecha or i < n - 2 else 2 * P[-1] - P[-2]
        m = max(1, int(round(float(np.linalg.norm(c - b)) / passo)))
        for j in range(m):
            t = j / m; r.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return r + ([] if fecha else [P[-1]])


def cano(pts, r, mats='cromo', n=8, passo=.04, fecha=False, tampa=True):
    """Tubo por uma curva suave, sem torcer nas curvas. r: número ou função de 0 a 1; mats: nome ou [(até que fração, nome)]."""
    ps = curva3(pts, passo, fecha); k = len(ps); T = []
    for i in range(k):
        a = ps[(i - 1) % k] if fecha or i > 0 else ps[i]; b = ps[(i + 1) % k] if fecha or i < k - 1 else ps[i]; d = b - a; T.append(d / max(1e-9, np.linalg.norm(d)))
    e = np.cross(T[0], (0, 1, 0) if abs(T[0][1]) < .9 else (0, 0, 1)); e /= np.linalg.norm(e); v, f, idx = [], [], []; fr = [(1.1, mats)] if isinstance(mats, str) else mats; nomes = [m for _, m in fr]
    for i in range(k):
        if i:
            e = e - T[i] * float(np.dot(e, T[i])); e /= np.linalg.norm(e)
        g = np.cross(T[i], e); t = i / max(1, k - 1); q = r(t) if callable(r) else r
        for j in range(n):
            a = 2 * PI * j / n; v.append(tuple(ps[i] + (e * math.cos(a) + g * math.sin(a)) * q))
    for i in range(k if fecha else k - 1):
        m = next(q for q, (ate, _) in enumerate(fr) if (i + .5) / max(1, k - 1) <= ate)
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n; c, d = ((i + 1) % k) * n + (j + 1) % n, ((i + 1) % k) * n + j; f.append((a, b, c, d)); idx.append(m)
    if tampa and not fecha:
        f += [tuple(range(n)), tuple(range((k - 1) * n, k * n))]; idx += [0, len(fr) - 1]
    return suaviza(malha(v, f, nomes, idx), 50)


def parafusos(ps, d=(0, 1, 0), r=.009, h=.008, mat='aco'):
    """Cabeças sextavadas nos pontos ps, saindo na direção d."""
    d = np.array(d, float); d /= np.linalg.norm(d); a = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); a /= np.linalg.norm(a); b = np.cross(d, a); v, f = [], []
    for p in ps:
        k = len(v); p = np.array(p, float)
        for alt, q in ((0, r), (h, r * .92)):
            v += [tuple(p + d * alt + (a * math.cos(PI * j / 3) + b * math.sin(PI * j / 3)) * q) for j in range(6)]
        f += [(k + j, k + (j + 1) % 6, k + 6 + (j + 1) % 6, k + 6 + j) for j in range(6)] + [tuple(range(k + 6, k + 12))]
    return suaviza(malha(v, f, mat), 20)


def escrita(t, tam, p, u, v, mat='branco', fonte='barlow-800i', aperta=1.0):
    """Letreiro plano com centro em p e eixos u (leitura) e v (altura da letra)."""
    q, f = letras(t, tam, fonte, aperta, 2); p, u, v = (np.array(k, float) for k in (p, u, v))
    return virada(malha([tuple(p + u * a + v * b) for a, b in q], f, mat), tuple(np.cross(u, v)))


def corneta(r, h, mat='aluminio', n=14):
    """Corneta de admissão em pé, com a boca aberta para cima."""
    return giro([(r * .60, 0), (r * .60, h * .40), (r * .68, h * .70), (r * .86, h * .90), (r * 1.06, h * .98), (r * 1.06, h), (r * .92, h * .975), (r * .74, h * .86), (r * .56, h * .62), (r * .52, h * .30), (0, h * .30)], 'y', (0, 0, 0), [mat] * 8 + ['interno'] * 2, n)


def abraca(p, d, r, larg=.018, mat='inox', n=12):
    """Abraçadeira de mangueira."""
    return para(cilindro((0, 0, 0), r, larg, 'y', mat, n), d, p)


def ventoinha(r, n=6, mat='preto', cubo=.22, fundo=.05, torce=.5, eixo='z'):
    """Pás em volta do eixo z (ou x), centradas na origem."""
    v = []; k = 3
    for i in range(k + 1):
        t = cubo + (1 - cubo) * i / k; a = torce * (1.25 - .5 * i / k); w = r * (.20 + .12 * i / k)
        for s in (-1, 1):
            for e in (-.006, .006):
                v.append((s * w * math.cos(a), t * r, s * w * math.sin(a) * fundo / .05 * .5 + e))
    f = []
    for i in range(k):
        a, b = i * 4, (i + 1) * 4; f += [(a, a + 2, b + 2, b), (a + 1, b + 1, b + 3, a + 3), (a, b, b + 1, a + 1), (a + 2, a + 3, b + 3, b + 2)]
    f += [(0, 1, 3, 2), (k * 4, k * 4 + 2, k * 4 + 3, k * 4 + 1)]
    o = roda_copias([suaviza(malha(v, f, mat), 40)], n, 'z') + [cilindro((0, 0, 0), r * cubo * 1.15, .04, 'z', 'aco', 14, b=.006)]
    return gira(o, 'y', PI / 2) if eixo == 'x' else o


def polia(p, r, larg=.032, mat='aco', eixo='z', furos=0, vira=False):
    """Polia de correia com canal; o lado bonito olha para +z (ou −z, com vira)."""
    if vira:
        return gira(polia((-p[0], p[1], -p[2]), r, larg, mat, eixo, furos), 'y', PI)
    h = larg / 2; o = [giro([(0, h * .5), (r * .30, h * .5), (r * .30, h * 1.5), (r * .42, h * .6), (r * .80, h * .4), (r * .86, h), (r, h), (r * .93, h * .3), (r * .93, -h * .3), (r, -h), (0, -h)], eixo, p, mat, 24)]
    if furos:
        o += [cilindro((p[0] + math.cos(a) * r * .60, p[1] + math.sin(a) * r * .60, p[2] + h * .5), r * .12, .004, 'z', 'interno', 10) for a in np.linspace(0, 2 * PI, furos, endpoint=False)]
    return o


def correia(polias, z, larg=.028, esp=.010, mat='correia', n=72, eixo='z'):
    """Correia esticada em volta das polias [(x, y, r)], no plano z."""
    P = np.array([(x + math.cos(a) * r, y + math.sin(a) * r) for x, y, r in polias for a in np.linspace(0, 2 * PI, 48, endpoint=False)]); P = P[np.lexsort((P[:, 1], P[:, 0]))]
    def meia(pts):
        h = []
        for p in pts:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h[:-1]
    H = np.array(meia(P) + meia(P[::-1])); d = np.linalg.norm(np.roll(H, -1, 0) - H, axis=1); s = np.concatenate([[0], np.cumsum(d)]); H2 = np.concatenate([H, H[:1]]); t = np.linspace(0, s[-1], n, endpoint=False)
    q = np.stack([np.interp(t, s, H2[:, 0]), np.interp(t, s, H2[:, 1])], 1); g = np.roll(q, -1, 0) - np.roll(q, 1, 0); g /= np.linalg.norm(g, axis=1, keepdims=True); m = np.stack([g[:, 1], -g[:, 0]], 1); v, f = [], []
    for k, l in ((0, -1), (0, 1), (esp, 1), (esp, -1)):
        v += [(x, y, z + l * larg / 2) for x, y in q + m * k]
    for a in range(4):
        for i in range(n):
            f.append((a * n + i, a * n + (i + 1) % n, ((a + 1) % 4) * n + (i + 1) % n, ((a + 1) % 4) * n + i))
    o = suaviza(malha(v, f, mat), 40)
    return gira(o, 'y', PI / 2) if eixo == 'x' else o


# ---------------------------------------------------------------- admissão

def filtro_redondo(p, r, h, tampa='cromo', papel='papel_filtro', nome=None):
    """Filtro de ar clássico: prato, elemento de papel e tampa com borboleta."""
    x, y, z = p; dentes = [(x + math.cos(a) * r * k, z + math.sin(a) * r * k) for i in range(48) for a, k in ((2 * PI * i / 48, .90 if i % 2 else .94),)]
    o = [giro([(r * .3, 0), (r * .97, 0), (r, h * .06), (r, h * .16), (r * .92, h * .18), (0, h * .18)], 'y', p, 'preto', 28), prisma(dentes, 'y', y + h * .16, y + h * .74, papel),
         giro([(r * .92, h * .72), (r, h * .74), (r, h * .86), (r * .94, h * .93), (r * .55, h * .98), (r * .50, h * .93), (r * .10, h * .95), (0, h * .95)], 'y', p, tampa, 32), cilindro((x, y + h * 1.02, z), .012, h * .18, 'y', 'cromo', 8), caixa(x, y + h * 1.12, z, .055, .014, .010, 'cromo', .003, 1)]
    if nome:
        o.append(escrita(nome, r * .34, (x, y + h * .985, z + r * .74), (1, 0, 0), (0, 0, -1), 'vermelho'))
    return o


def carburador(p, w=.13, mat='latao', bocas=4, cor='interno'):
    """Carburador em pé: corpo, cubas e bocas."""
    x, y, z = p; a = w * .62; o = [caixa(x, y + a * .32, z, w, a * .64, w * 1.05, mat, .010, 1), caixa(x, y + a * .74, z, w * .94, a * .26, w * .94, mat, .010, 1)]
    o += [caixa(x, y + a * .40, z + s * w * .64, w * .74, a * .50, w * .26, mat, .012, 1) for s in (1, -1)] + [parafusos([(x + i * w * .28, y + a * (.40 + j * .16), z + s * w * .775) for i in (-1, 1) for j in (-1, 1)], (0, 0, s), .006, .006) for s in (1, -1)]
    q = [(i * w * .23, j * w * .23) for i in (-1, 1) for j in (-1, 1)] if bocas == 4 else [(0, j * w * .23) for j in (-1, 1)]
    o += [giro([(w * .20, a * .84), (w * .20, a * 1.0), (w * .165, a * 1.0), (w * .15, a * .80), (0, a * .80)], 'y', (x + i, y, z + j), [mat, mat, cor, cor], 14) for i, j in q]
    return o + [cano([(x + w * .52, y + a * .5, z - w * .4), (x + w * .60, y + a * .62, z), (x + w * .52, y + a * .5, z + w * .4)], .005, 'aco', 5)]


def turbo(r, d, p, frio='aluminio', quente='ferrugem', saida=0.0, roda='aluminio'):
    """Turbocompressor. d: para onde aponta a boca de ar (eixo x ou z). Devolve (peças paradas, rotor)."""
    def caracol(R, q0, q1, y, mat, s=1, fora=1.1):
        k = 15; T = 1.72 * PI; pts = [(math.cos(s * T * i / k) * (R + q0 * .4 + (q1 - q0) * .55 * i / k), y, math.sin(s * T * i / k) * (R + q0 * .4 + (q1 - q0) * .55 * i / k)) for i in range(k + 1)]
        e = np.array(pts[-1]) - np.array(pts[-2]); e /= np.linalg.norm(e); pts += [tuple(np.array(pts[-1]) + e * r * f) for f in (fora * .45, fora)]
        return cano(pts, lambda t: q0 + (q1 - q0) * min(1, t * 1.12), mat, 12, 9), pts[-1], tuple(e)
    a, pa, ea = caracol(r * .56, r * .15, r * .31, 0, frio); b, pb, eb = caracol(r * .48, r * .15, r * .27, -r * 1.05, quente, -1, .7)
    o = [a, b, abraca(pa, ea, r * .345, r * .12), giro([(0, -r * .30), (r * .66, -r * .30), (r * .74, -r * .18), (r * .74, r * .10), (r * .52, r * .22), (r * .47, r * .34), (r * .47, r * .60), (r * .54, r * .62), (r * .54, r * .70), (r * .44, r * .70), (r * .40, r * .46), (r * .38, r * .05), (0, r * .05)], 'y', (0, 0, 0), [frio] * 9 + ['alu_escuro', 'interno', 'interno'], 26),
         giro([(0, -r * .30), (r * .30, -r * .30), (r * .24, -r * .42), (r * .24, -r * .70), (r * .60, -r * .76), (r * .62, -r * 1.30), (r * .40, -r * 1.36), (r * .36, -r * 1.55), (r * .30, -r * 1.55), (r * .30, -r * 1.3), (0, -r * 1.3)], 'y', (0, 0, 0), ['fundido'] * 3 + [quente] * 5 + ['interno'] * 2, 20),
         parafusos([(math.cos(t) * r * .62, r * .10, math.sin(t) * r * .62) for t in np.linspace(0, 2 * PI, 7)[:-1]], (0, 1, 0), r * .055, r * .05), cilindro((0, -r * .55, r * .30), r * .09, r * .22, 'z', 'latao', 8)]
    pas = []
    for i in range(8):                                     # rotor: cone e pás torcidas
        t0 = 2 * PI * i / 8; v = [(math.cos(t0 + dt) * q, y, math.sin(t0 + dt) * q) for q, y, dt in ((r * .07, r * .44, 0), (r * .36, r * .40, .30), (r * .38, r * .10, .75), (r * .20, r * .08, .55))]
        v += [(math.cos(t0 + dt + .09) * q, y, math.sin(t0 + dt + .09) * q) for q, y, dt in ((r * .07, r * .44, 0), (r * .36, r * .40, .30), (r * .38, r * .10, .75), (r * .20, r * .08, .55))]
        pas.append(malha(v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], roda, suave=False))
    rot = pas + [giro([(0, r * .52), (r * .06, r * .50), (r * .09, r * .42), (r * .14, r * .22), (r * .30, r * .07), (0, r * .06)], 'y', (0, 0, 0), roda, 12)]
    for l in (o, rot):
        gira(l, 'y', saida); para(l, d, p)
    return o, rot


def compressor(p, w, h, L, mat='aluminio', dentes=9):
    """Compressor volumétrico (blower) deitado ao longo de z, com nervuras em cima."""
    x, y, z = p; c = [(-w / 2, 0), (w / 2, 0), (w / 2, h * .30)]; q = [(math.cos(a) * w / 2, h * .30 + math.sin(a) * h * .70) for a in np.linspace(0, PI, dentes * 4 + 1)][1:-1]
    for i, (a, b) in enumerate(q):
        k = 1.0 if (i // 2) % 2 else .90; c.append((a * k, h * .30 + (b - h * .30) * k))
    c.append((-w / 2, h * .30)); o = [suaviza(prisma([(x + a, y + b) for a, b in c], 'z', z - L / 2, z + L / 2, mat), 30)]
    for s in (1, -1):
        o += [bisel(prisma([(x + a * 1.04, y + b * 1.03) for a, b in [(-w / 2, 0), (w / 2, 0), (w / 2, h * .32)] + [(math.cos(t) * w / 2, h * .32 + math.sin(t) * h * .68) for t in np.linspace(0, PI, 15)][1:-1] + [(-w / 2, h * .32)]], 'z', z + s * (L / 2 + .012) - .014, z + s * (L / 2 + .012) + .014, 'cromo'), .004, 1)]
        o += [parafusos([(x + math.cos(t) * w * .43, y + h * .34 + math.sin(t) * h * .55, z + s * (L / 2 + .025)) for t in np.linspace(.2, PI - .2, 6)] + [(x + i * w * .38, y + h * .10, z + s * (L / 2 + .025)) for i in (-1, 0, 1)], (0, 0, s), .008, .008)]
    return o


def chapeu(p, w, h, L, mat='cromo', bocas=3, borboleta='vermelho'):
    """Tomada de ar com borboletas, aberta para a frente."""
    x, y, z = p; o = [bisel(prisma([(z - L * .50, y), (z + L * .30, y), (z + L * .52, y + h * .34), (z + L * .52, y + h), (z + L * .10, y + h), (z - L * .50, y + h * .46)], 'x', x - w / 2, x + w / 2, mat), .010, 2)]
    for i in range(bocas):
        cx = x + (i - (bocas - 1) / 2) * w / bocas * .94; r = min(w / bocas * .43, h * .29); q = z + L * .52
        o += [giro([(r * 1.10, -.004), (r * 1.10, .012), (r * .96, .012), (r * .94, -.002), (0, -.002)], 'z', (cx, y + h * .67, q), [mat, mat, 'interno', 'interno'], 18), giro([(0, .006), (r * .84, .006), (r * .84, .010), (0, .012)], 'z', (cx, y + h * .67, q), borboleta, 16), caixa(cx, y + h * .67, q + .013, r * 1.8, .008, .006, 'aco')]
    return o


# ---------------------------------------------------------------- blocos

def tampa_ohv(L, w, y, mat, borda='aluminio'):
    """Tampa de válvulas lisa, com aba, parafusos e bocal de óleo (no eixo local da bancada)."""
    o = [caixa(0, y + .008, 0, w, .016, L, borda, .004, 1), caixa(0, y + .042, 0, w * .86, .060, L * .965, mat, .022, 3, afina=(.80, .96))]
    return o + [caixa(k * w * .16, y + .074, 0, .010, .006, L * .74, borda, .002, 1) for k in (-1, 1)] + [parafusos([(s * w * .44, y + .016, t * L * .46) for s in (1, -1) for t in (-1, -.35, .35, 1)], (0, 1, 0), .008, .008)]


def tampa_dohc(L, w, y, mat, n, p, bobina='preto', centro='alu_escuro'):
    """Cabeçote de corrida: dois comandos, bobinas no meio."""
    o = [caixa(0, y + .008, 0, w, .016, L, 'aluminio', .004, 1), caixa(0, y + .024, 0, w * .34, .026, L * .97, centro, .004, 1)]
    for s in (1, -1):
        o += [suaviza(prisma([(s * w * .30 + math.cos(t) * w * .165, y + .014 + math.sin(t) * .044) for t in np.linspace(0, PI, 11)], 'z', -L * .487, L * .487, mat), 40), cilindro((s * w * .30, y + .022, L * .492), w * .11, .012, 'z', 'aluminio', 14), parafusos([(s * w * .47, y + .016, t * L * .46) for t in (-1, -.5, 0, .5, 1)], (0, 1, 0), .007, .007)]
    for i in range(n):
        z = (i - (n - 1) / 2) * p; o += [caixa(0, y + .046, z, w * .19, .030, p * .46, bobina, .006, 1), cilindro((0, y + .066, z), w * .045, .016, 'y', 'cabo_verm', 8)]
    return o


class MotorV:
    """Motor em V. n cilindros por bancada a cada p metros; meio = metade do ângulo (graus); cy = altura do virabrequim."""

    def __init__(self, m, n, p, meio, cy=.17, deck=.21, w=.15, cab=.075, bloco='aluminio', cabecote='aluminio', tampa='enrugado', estilo='ohv', carter='alu_escuro', bobina='preto'):
        self.n, self.p, self.a, self.cy, self.deck, self.w, self.cab, self.L = n, p, math.radians(meio), cy, deck, w, cab, n * p + .05
        L = self.L; b = [caixa(0, deck / 2 + .02, 0, w * .96, deck - .04, L, bloco, .008, 1), caixa(0, deck + .004, 0, w * 1.02, .008, L * 1.005, 'cobre'), caixa(0, deck + .008 + cab / 2, 0, w, cab, L, cabecote, .010, 1)]
        zs = self.zs = [(i - (n - 1) / 2) * p for i in range(n)]
        b += [caixa(w * .50, deck + .045, z, .020, .058, p * .62, cabecote, .006, 1) for z in zs] + [caixa(-w * .50, deck + .040, z, .020, .058, p * .62, cabecote, .006, 1) for z in zs]
        b += [caixa(w * .49, deck * .62, z, .016, deck * .46, p * .74, bloco, .010, 1) for z in zs]
        b += tampa_dohc(L, w * 1.06, deck + cab + .008, tampa, n, p, bobina) if estilo == 'dohc' else tampa_ohv(L, w, deck + cab + .008, tampa)
        gira(b, 'z', -self.a); move(b, 0, cy, 0); m += b; m += [espelha(o) for o in b]
        c = w * .52
        m += suaviza(prisma([(-c * 1.5, cy - .02), (-c * 1.2, cy - .07), (c * 1.2, cy - .07), (c * 1.5, cy - .02), (c * 1.35, cy + .10), (0, cy + deck * .80), (-c * 1.35, cy + .10)], 'z', -L * .49, L * .49, bloco), 25)
        m += caixa(0, cy - .07 - (cy - .07) * .46, -L * .06, c * 2.1, (cy - .07) * .92, L * .86, carter, .018, 2, afina=(1.12, 1.06)); m += [caixa(0, cy - .074, 0, c * 2.5, .012, L * .97, 'aluminio', .003, 1)]

    def onde(self, s, x, y, z):
        """Ponto da bancada s (1 ou -1): x para fora (escape), y ao longo do cilindro."""
        return (s * (x * math.cos(self.a) + y * math.sin(self.a)), self.cy - x * math.sin(self.a) + y * math.cos(self.a), z)

    def dir(self, s, x, y):
        a, b = self.onde(s, x, y, 0), self.onde(s, 0, 0, 0)
        return np.array([a[0] - b[0], a[1] - b[1], 0.0])

    def escapes(self, m, r, fim, mats='inox', dz=0.0, desce=.16, sai=.07, junta_r=None, flange='aco'):
        """Um cano por cilindro até o coletor; fim = (x, y, z) da ponta do lado +x."""
        for s in (1, -1):
            f = np.array([s * fim[0], fim[1], fim[2]], float); k = np.array([f[0], f[1], f[2] + (.16 if dz <= 0 else -.16)])
            for i, z in enumerate(self.zs):
                p = np.array(self.onde(s, self.w * .55, self.deck + .045, z)); e = self.dir(s, 1, -.10); e /= np.linalg.norm(e); q = p + e * sai; g = q + np.array([s * .015, -desce * .55, dz * .4]); t = 2 * PI * i / self.n; j = k + np.array([math.cos(t) * r * 1.05, math.sin(t) * r * 1.05, 0])
                m += cano([p, q, g, (j + g) / 2 + np.array([s * .012, -.012, 0]), j], r, mats, 9, .05)
                m += para(caixa(0, 0, 0, r * 3.0, .010, r * 2.6, flange, .003, 1), e, tuple(p))
            m += cano([k + (k - f) * .16, k + (f - k) * .35, f], lambda t: (junta_r or r * 2.1) * (1.10 - .28 * min(1, t * 1.6)), mats if isinstance(mats, str) else mats[-1][1], 12, .05)

    def cabos(self, m, origem, mat='cabo_verm', raio=.0055):
        """Velas e cabos até o distribuidor."""
        for s in (1, -1):
            for i, z in enumerate(self.zs):
                p = self.onde(s, self.w * .55, self.deck + .062, z + self.p * .26); q = self.onde(s, self.w * .74, self.deck + .10, z + self.p * .26); t = self.onde(s, self.w * .30, self.deck + self.cab + .115, z + self.p * .2)
                m += [para(cilindro((0, .016, 0), .009, .034, 'y', 'vela', 8), self.dir(s, 1, .35), p), cano([q, self.onde(s, self.w * .62, self.deck + self.cab + .085, z + self.p * .24), t, (origem[0] + s * .05, origem[1] + .055 + .006 * i, (z + origem[2]) / 2), (origem[0] + s * .018, origem[1] + .02, origem[2])], raio, mat, 5, .06)]

    def letreiro(self, m, t, tam, mat='branco', fonte='barlow-800i', frente=1):
        """Nome gravado nas duas tampas, para ler de fora."""
        for s in (1, -1):
            h = self.deck + self.cab + .008 + .0775; u = (0, 0, -s); v = self.dir(s, -1, 0); v /= np.linalg.norm(v); m += escrita(t, tam, self.onde(s, 0, h, 0), u, v, mat, fonte, 1.0)


def frente_v(m, v, z, r=.085, bomba=.05, ventilador=0, alt='direito', mat='aco', vel=26):
    """Tampa da frente, polias, alternador, correia e ventilador."""
    cy = v.cy; m += [bisel(prisma([(-.115, cy - .06), (.115, cy - .06), (.085, cy + .14), (-.085, cy + .14)], 'z', z - .03, z + .012, 'aluminio'), .008, 1), cilindro((0, cy + .135, z + .012), .060, .05, 'z', 'aluminio', 18, b=.008), parafusos([(s * .098, cy + dy, z + .012) for s in (1, -1) for dy in (-.04, .03, .10)], (0, 0, 1), .008, .008)]
    ax, ay = v.onde(1, .02, v.deck * .80, 0)[:2]; ax += .055; m += [cilindro((ax, ay, z - .035), .052, .10, 'z', 'aluminio', 18, b=.012), cilindro((ax, ay, z - .02), .054, .012, 'z', 'alu_escuro', 18)] + [caixa(ax + math.cos(t) * .036, ay + math.sin(t) * .036, z + .017, .010, .010, .004, 'interno') for t in np.linspace(0, 2 * PI, 9)[:-1]]
    bx, by = v.onde(-1, .02, v.deck * .74, 0)[:2]; bx -= .045; m += [cilindro((bx, by, z - .03), .044, .08, 'z', 'fundido', 16, b=.010)]
    P = [(0, cy, r), (0, cy + .135, bomba), (ax, ay, .036), (bx, by, .040)]; zz = z + .045
    m += correia(P, zz)
    m.roda(polia((0, cy, zz), r, .036, mat, furos=5), 'z', (0, cy, zz), vel); m.roda(polia((ax, ay, zz), .036, .034, mat), 'z', (ax, ay, zz), vel * 2.2)
    g = polia((0, cy + .135, zz), bomba, .034, mat)
    if ventilador:
        g += move(ventoinha(ventilador, 6, 'preto', .20), 0, cy + .135, zz + .045)
    m.roda(g, 'z', (0, cy + .135, zz), vel * 1.4)
    m += polia((bx, by, zz), .040, .034, mat)


def cilindro_aletado(p, r, comp, mat='fundido', n=9, seg=18):
    """Cilindro refrigerado a ar, deitado ao longo de x."""
    e = comp / n; per = [(0, 0)]
    for i in range(n):
        per += [(r * .80, i * e), (r * .80, i * e + e * .45), (r, i * e + e * .50), (r, i * e + e * .95)]
    return suaviza(giro(per + [(0, comp)], 'x', p, mat, seg), 25)


# ---------------------------------------------------------------- elétrico

def bobina(p, eixo, r, comp, n=10, fio='cobre', nucleo='ferro', seg=22):
    """Carretel com espiras de cobre."""
    e = comp / n; per = [(0, -comp / 2 - e), (r * 1.12, -comp / 2 - e), (r * 1.12, -comp / 2)]; mats = [nucleo, nucleo]
    for i in range(n):
        a = -comp / 2 + i * e; per += [(r * .90, a + e * .04), (r, a + e * .28), (r, a + e * .72), (r * .90, a + e * .96)]; mats += [fio if i else nucleo, fio, fio, fio]
    per += [(r * 1.12, comp / 2), (r * 1.12, comp / 2 + e), (0, comp / 2 + e)]; mats += [nucleo] * 3
    return suaviza(giro(per, eixo, p, mats, seg), 35)


def toro(p, eixo, R, r, mat, n=32, k=10, ini=0.0, fim=2 * PI):
    """Anel de seção redonda em volta do eixo."""
    v, f = [], []; fecha = abs(fim - ini - 2 * PI) < 1e-6; m = n if fecha else n + 1
    for i in range(m):
        t = ini + (fim - ini) * i / n
        for j in range(k):
            a = 2 * PI * j / k; q = R + r * math.cos(a); c, s, h = math.cos(t) * q, math.sin(t) * q, r * math.sin(a); w = {'x': (h, c, s), 'y': (c, h, s), 'z': (c, s, h)}[eixo]; v.append((w[0] + p[0], w[1] + p[1], w[2] + p[2]))
    for i in range(n):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k; f.append((a, b, ((i + 1) % m) * k + (j + 1) % k, ((i + 1) % m) * k + j))
    return suaviza(malha(v, f, mat), 50)


def enrola(p, eixo, R, r, fio, voltas, mat='cobre', k=9, n=5):
    """Fio enrolado em volta de um anel."""
    N = voltas * k; pts = []
    for i in range(N):
        t = 2 * PI * i / N; a = 2 * PI * i / k; q = R + r * math.cos(a); c, s, h = math.cos(t) * q, math.sin(t) * q, r * math.sin(a); w = {'x': (h, c, s), 'y': (c, h, s), 'z': (c, s, h)}[eixo]; pts.append((w[0] + p[0], w[1] + p[1], w[2] + p[2]))
    return cano(pts, fio, mat, n, 9, fecha=True)


def dissipador(p, lx, ly, lz, n, mat='alu_escuro', eixo='x'):
    """Caixa eletrônica com aletas em cima."""
    x, y, z = p; o = [caixa(x, y + ly * .32, z, lx, ly * .64, lz, mat, .010, 2)]
    for i in range(n):
        t = (i + .5) / n - .5; o.append(caixa(x + (t * lx * .92 if eixo == 'x' else 0), y + ly * .80, z + (t * lz * .92 if eixo == 'z' else 0), (lx * .92 / n * .42) if eixo == 'x' else lx * .9, ly * .40, (lz * .92 / n * .42) if eixo == 'z' else lz * .9, mat))
    return o


# ---------------------------------------------------------------- jato

def pas_jato(r0, r1, n, corda, torce, mat, z=0.0, esp=.05):
    """Coroa de pás de turbina em volta do eixo z."""
    v, f = [], []
    for i in range(n):
        t0 = 2 * PI * i / n; k = len(v)
        for q, tw in ((r0, torce), (r1, torce * .62)):
            for s in (-1, 1):
                for e in (-.5, .5):
                    t = t0 + (s * corda * math.sin(tw) + e * esp * corda) / q; v.append((math.cos(t) * q, math.sin(t) * q, z + s * corda * math.cos(tw) * .5))
        f += [(k, k + 2, k + 6, k + 4), (k + 1, k + 5, k + 7, k + 3), (k, k + 4, k + 5, k + 1), (k + 2, k + 3, k + 7, k + 6), (k + 4, k + 6, k + 7, k + 5)]
    return malha(v, f, mat, suave=False)


def petalas(r0, r1, z0, z1, n, mats, esp=.012, folga=.93):
    """Bocal de placas sobrepostas, de z0 (raio r0) até z1 (raio r1)."""
    v, f, idx = [], [], []
    for i in range(n):
        a, k = 2 * PI * i / n, len(v); h = PI / n * folga
        for t, (z, r) in enumerate(((z0, r0), ((z0 + z1) / 2, (r0 + r1) / 2 + abs(r0 - r1) * .18), (z1, r1))):
            for e in (0, esp):
                for g in (-h, h):
                    v.append((math.cos(a + g) * (r + e), math.sin(a + g) * (r + e), z))
        for t in range(2):
            q = k + t * 4; f += [(q + 2, q + 3, q + 7, q + 6), (q, q + 4, q + 5, q + 1), (q, q + 2, q + 6, q + 4), (q + 1, q + 5, q + 7, q + 3)]; idx += [0, 1, 0, 0]
        f += [(k, k + 1, k + 3, k + 2), (k + 8, k + 10, k + 11, k + 9)]; idx += [0, 0]
    return suaviza(malha(v, f, mats, idx), 25)
