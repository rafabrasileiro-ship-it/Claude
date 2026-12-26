# As sete cidades e os lugares do campo: ruas calçadas, praças, casas alinhadas nas ruas e os marcos de cada lugar.
from casas import *  # noqa
import pickle
import shapely
from shapely.geometry import LineString, LinearRing, Polygon, Point, MultiPolygon, box
from shapely.ops import unary_union
from scipy import ndimage as nd

CALCADA = dict(rua=1.5, viela=.8)
AREAS = dict(lucera=(-75, -105, 250, 222), castelletto=(-662, -412, -470, -250), fastello=(-560, 484, -304, 714), villapace=(532, -512, 730, -292), portino=(-985, 306, -740, 570), conca=(-98, 736, 232, 930), vecchia=(1082, 284, 1328, 574))
DENS_CHAO = .42
RAMPAS = (-52, 158)      # descidas de carro para a praia de Conca Azzurra


def faixa(P, l, fecha=False):
    return (LinearRing(P) if fecha else LineString(P)).buffer(l, cap_style='flat', join_style='round', quad_segs=5)


def retangulo(c, n, w, d):
    n = unit2(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); return Polygon([c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2])


class Lugar:
    def __init__(self, nome, T, E, area=None, semente=1):
        self.nome, self.T, self.E = nome, T, E; self.M = Malha(nome); self.r = self.M.rng = np.random.RandomState(semente); self.area = area; self.casas, self.reserva, self.plantas, self.soltos, self.pracas = [], [], [], [], []; self._sol = None; self.lado = None
        self.ruas = {n: e for n, e in E.items() if e['cidade'] == nome}; self.fora = {n: e for n, e in E.items() if not e['cidade']}
        if area:
            b = box(*area).buffer(60); self.pol = {n: faixa(e['P'], e['hw'], e['fecha']) for n, e in self.ruas.items()}; self.rua = unary_union(list(self.pol.values()))
            self.ext = unary_union([faixa(e['P'], e['hw']).intersection(b) for e in self.fora.values()]); self.corr = unary_union([faixa(e['P'], e['hw'] + CALCADA[e['classe']] - .06, e['fecha']) for e in self.ruas.values()] + [faixa(e['P'], e['hw'] + 2.6).intersection(b) for e in self.fora.values()])
            x0, z0, x1, z1 = area; w, h = int((x1 - x0) / DENS_CHAO), int((z1 - z0) / DENS_CHAO); self.chao = Carta((x0, 0, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), (0, 1, 0), w, h); self.M.cartas.append(self.chao)

    def t(self, x, z):
        return float(le(self.T, x, z))

    # -------------------------------------------------------------- chão
    def piso(self, pol, camada, cor, dy=0.0, seg=4.0, grade=None, uv=None, prio=0, giro=0.0):
        """Superfície calçada que acompanha o terreno da cidade."""
        if pol.is_empty:
            return
        x0, z0, x1, z1 = self.area; m = CAMADAS[camada]; partes = [pol]
        if grade:
            a, b, c, d = pol.bounds; partes = [pol.intersection(box(x, z, x + grade, z + grade)) for x in np.arange(a, c, grade) for z in np.arange(b, d, grade)]
        P, I = [], []; cg, sg = math.cos(giro), math.sin(giro)
        for p in partes:
            for g in getattr(p, 'geoms', [p]):
                if g.geom_type != 'Polygon' or g.area < .02:
                    continue
                for tr in shapely.constrained_delaunay_triangles(g.segmentize(seg)).geoms:
                    q = list(tr.exterior.coords)[:3]
                    if (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0:
                        q = q[::-1]
                    P += q
        if not P:
            return
        P, inv = np.unique(np.round(P, 3), axis=0, return_inverse=True); y = le_varios(self.T, P) + dy; V = np.stack([P[:, 0], y, P[:, 1]], 1); st = np.stack([(P[:, 0] - x0) / (x1 - x0), (P[:, 1] - z0) / (z1 - z0)], 1).clip(0, 1)
        q = np.stack([P[:, 0] * cg - P[:, 1] * sg, P[:, 0] * sg + P[:, 1] * cg], 1) / m; self.M.poli(V, q, cor, self.M.cartas.index(self.chao), st, IND[camada], prio, tri=inv.reshape(-1, 3))

    def meio_fio(self, pol, h=.12, cor=PEDRA * .8, seg=4.0):
        """Degrau da calçada nas bordas da rua."""
        x0, z0, x1, z1 = self.area; ca = self.M.cartas.index(self.chao)
        for g in getattr(pol, 'geoms', [pol]):
            if g.geom_type != 'Polygon':
                continue
            for anel in [g.exterior] + list(g.interiors):
                q = np.array(anel.segmentize(seg).coords)
                for a, b in zip(q, q[1:]):
                    m = (a + b) / 2; t = unit2(b - a); n = np.array([-t[1], t[0]])
                    if not (self.rua.distance(Point(m)) < .06 or self.ext.distance(Point(m)) < .06):
                        continue
                    if pol.contains(Point(m + n * .05)):            # a face olha para o lado de n: tem de ser o da rua
                        a, b = b, a
                    s = [[(p[0] - x0) / (x1 - x0), (p[1] - z0) / (z1 - z0)] for p in (a, b)]; ya, yb = self.t(*a), self.t(*b); L = np.linalg.norm(b - a) / 4
                    self.M.poli([(a[0], ya - .4, a[1]), (b[0], yb - .4, b[1]), (b[0], yb + h, b[1]), (a[0], ya + h, a[1])], [[0, 0], [L, 0], [L, .15], [0, .15]],      # desce bem abaixo da rua: nas ladeiras as duas malhas não batem no mesmo ponto
                                cor, ca, [s[0], s[1], s[1], s[0]], IND['marmore'], 1)

    def calca(self, rua='calcamento', cor=BRANCO, calcada='laje', cor2=BRANCO, extra=None, tira=None):
        """Ruas e calçadas; os cruzamentos saem certos porque tudo é união de faixas."""
        alarga = unary_union([faixa(e['P'], e['hw'] + CALCADA[e['classe']], e['fecha']) for e in self.ruas.values()]); lado = alarga.difference(self.rua).difference(self.ext)
        if extra is not None:
            lado = lado.union(extra).difference(self.rua).difference(self.ext)
        if tira is not None:
            lado = lado.difference(tira)
        self.lado = lado; self.piso(self.rua, rua, cor); self.piso(lado, calcada, cor2, .12, grade=12); self.meio_fio(lado)

    # -------------------------------------------------------------- casas
    def guarda(self, *pols):
        self.reserva += [p for p in pols]

    def livre(self, pol, casa=True):
        q = pol.buffer(-.14)
        if any(q.intersects(p) for p in self.reserva) or q.intersects(self.corr) or any(q.intersects(c['pol']) for c in self.casas):
            return False
        z = [self.t(*p) for p in list(pol.exterior.coords)[:4]]; return min(z) > 2.0 and max(z) - min(z) < 3.4

    def lotes(self, rua, lados=(-1, 1), est=None, de=0, ate=None, prof=(8, 12), muda=None, recuo=0.0, larg=None, andares=None, folga=None):
        """Casas em fila ao longo de uma rua."""
        e = self.ruas[rua]; P = np.concatenate([e['P'], e['P'][:1]]) if e['fecha'] else e['P']; P = reamostra(P, 1.0); r = self.r; est = dict(est or ESTILOS[self.nome], **(muda or {})); larg = larg or est['larg']; andares = andares or est['andares']; T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); folga = est['folga'] if folga is None else folga
        for lado in lados:
            N = np.stack([-T[:, 1], T[:, 0]], 1) * lado; F = P + N * (e['hw'] + CALCADA[e['classe']] + recuo); a = de + r.uniform(0, 1.5); fim = ate or len(P) - 1
            while a < fim - 3:
                w0 = r.uniform(*larg); d0 = r.uniform(*prof); ok = False
                for w in (w0, w0 * .82, larg[0]):
                    if a + w > fim + 1:
                        continue
                    i, j = int(a), min(len(P) - 1, int(round(a + w))); A, B = F[i], F[j]; v = B - A; L = np.linalg.norm(v)
                    if L < w * .6:
                        continue
                    u = v / L; n = np.array([-u[1], u[0]]) * lado; sob = max(0, float(((F[i:j + 1] - A) @ n).max()))
                    for d in (d0, d0 * .8, 6.4, 5.2):
                        c = (A + B) / 2 + n * (sob + d / 2 + .02); pol = retangulo(c, -n, L, d)
                        if self.livre(pol):
                            ok = True; break
                    if ok:
                        break
                if ok:
                    fr = (A + B) / 2; yp = self.t(*fr) + .14; q = list(pol.exterior.coords)[:4]; y0 = min(self.t(*p) for p in q) - .7; nand = r.randint(andares[0], andares[1] + 1); self.casas.append(dict(pol=pol, c=c, n=-n, w=L, d=d, yp=yp, nand=nand, y0=y0, est=est, he=yp + nand * est['h'] + .3)); a += L + (r.uniform(2, 9) if r.rand() < folga else .02)
                else:
                    a += 1.3

    def constroi(self):
        """Ergue as casas guardadas; paredes coladas em vizinhas não são desenhadas."""
        arv = shapely.STRtree([c['pol'] for c in self.casas] + [p for p, h in self.altos]) if self.casas or self.altos else None; hs = [c['he'] for c in self.casas] + [h for p, h in self.altos]
        for i, c in enumerate(self.casas):
            def viz(p, y, i=i):
                return any(k != i and hs[k] > y and self_pol(arv, k).contains(Point(p)) for k in arv.query(Point(p)))
            self.M.bloco = self.celula(c['c']); casa(self.M, c['c'], c['n'], c['w'], c['d'], c['yp'], c['nand'], c['est'], self.r, c['y0'], viz, **c.get('op', {}))

    altos = ()

    def celula(self, p, t=95):
        return (int((p[0] + 1600) // t) * 64 + int((p[1] + 1600) // t))

    def poste(self, x, z, ang=0, **k):
        self.M.bloco = self.celula((x, z)); poste(self.M, x, z, self.t(x, z) + .1, ang, **k)

    def solto(self, tipo, x, z, ang=0.0, cor='#ffffff', dy=0.0):
        """Objeto que o carro pode derrubar."""
        p = Point(x, z)
        if any(q.contains(p) for q in self.solidas()):
            return
        self.soltos.append((tipo, float(x), float(self.t(x, z) + dy + (.12 if self.lado is not None and (self.lado.contains(p) or any(g.contains(p) for g in self.pracas)) else 0)), float(z), float(ang), cor))

    def solidas(self):
        if self._sol is None:
            self._sol = [c['pol'].buffer(.3) for c in self.casas]
        return self._sol

    def cafe(self, x, z, n=3, m=1, ang=0.0, cor='#b23a2c', passo=2.9):
        """Mesas de bar com guarda-sol."""
        c, s = math.cos(ang), math.sin(ang)
        for i in range(n):
            for j in range(m):
                a, b = (i - (n - 1) / 2) * passo, (j - (m - 1) / 2) * passo; X, Z = x + a * c - b * s, z + a * s + b * c; self.solto('mesa', X, Z, ang)
                if (i + j) % 2 == 0:
                    self.solto('sombra', X, Z, ang, cor)
                for k in range(self.r.randint(2, 4)):
                    t = ang + k * 2.1 + self.r.uniform(-.3, .3); self.solto('cadeira', X + math.cos(t) * .78, Z + math.sin(t) * .78, t + math.pi / 2, '#7a5a3a')

    def feira(self, x, z, n, ang, passo=3.6):
        """Barracas de feira com cestos na frente."""
        c, s = math.cos(ang), math.sin(ang); cs = ['#b23a2c', '#2f6a4a', '#d08a2c', '#2d5575']
        for i in range(n):
            a = (i - (n - 1) / 2) * passo; X, Z = x + a * c, z + a * s; self.solto('banca', X, Z, ang, cs[i % 4])
            for k in range(3):
                b = -.8 + k * .8; self.solto('cesto', X + b * c - 1.15 * s, Z + b * s + 1.15 * c, ang, ['#d9762b', '#b8322a', '#7f9b3a', '#e2b53a'][(i + k) % 4])

    def tralha(self, x, z, n, raio, tipos=('caixote', 'barril', 'cesto')):
        for k in range(n):
            a, d = self.r.uniform(0, 6.28), raio * math.sqrt(self.r.rand()); self.solto(self.r.choice(tipos), x + d * math.cos(a), z + d * math.sin(a), self.r.uniform(0, 3), self.r.choice(['#c69c68', '#a87a4c', '#b98d5e']))

    def postes(self, passo=26):
        """Lampiões ao longo das ruas, alternando os lados."""
        for n, e in self.ruas.items():
            P = reamostra(np.concatenate([e['P'], e['P'][:1]]) if e['fecha'] else e['P'], 1.0); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); s = 1
            for i in range(6, len(P) - 3, passo):
                nn = np.array([-T[i][1], T[i][0]]) * s; p = P[i] + nn * (e['hw'] + .38)
                if not self.rua.buffer(.2).contains(Point(p)) and not self.ext.buffer(.4).contains(Point(p)) and all(math.hypot(p[0] - l[0], p[1] - l[2]) > 12 for l in self.M.luzes):
                    self.poste(p[0], p[1])
                s = -s

    def placa(self, nome, p, n, y=None, h=2.1, w=1.7):
        """Placa esmaltada em dois pés; n = para onde ela olha."""
        n = unit2(n); u = np.array([n[1], -n[0]]); y = self.t(*p) if y is None else y; self.M.bloco = self.celula(p); a = math.atan2(u[1], u[0])
        for s in (-w * .36, w * .36):
            self.M.caixa(p[0] + u[0] * s, p[1] + u[1] * s, y - .4, y + h + .1, .07, .07, a, 'liso', PEDRA * .8, 2, 1)
        hh = w * 40 / 138; C = np.array([p[0] + n[0] * .06, y + h - hh, p[1] + n[1] * .06]); self.M.peca(C, u, n, nome, w, hh); self.M.peca((p[0] - n[0] * .06, y + h - hh, p[1] - n[1] * .06), -u, -n, nome, w, hh); self.M.batidas.append([p[0], p[1], u[0], u[1], w / 2, .1, y - 1, y + h])


def self_pol(arv, k):
    return arv.geometries[k]


def letreiro(M, P, s, y, nome, w=2.6):
    h = w * 40 / 138; P.vao(s, y, nome, w=w, h=h, off=.09, prio=1, acende=0, g='grade', cor=BRANCO)


# ------------------------------------------------------------------ cada cidade

def lucera(T, E):
    L = Lugar('lucera', T, E, AREAS['lucera'], 11); M, r, t = L.M, L.r, L.t; an = L.ruas['lucera_praca']; praca = Polygon(an['P']).buffer(-an['hw'])
    ig = ((110.5, 13.0), (0, 1), 12.5, 25.0); pa = ((43.6, 77.0), (1, 0), 21.0, 13.0); L.guarda(retangulo(ig[0], ig[1], ig[2] + .6, ig[3] + 8), retangulo((101.2, 21.8), (0, 1), 6.2, 6.6), retangulo(pa[0], pa[1], pa[2] + .4, pa[3] + .4))
    L.altos = [(retangulo(*ig), 72 + 10), (retangulo(*pa), 72 + 12)]
    for n in ('lucera_praca', 'lucera_sul', 'lucera_norte', 'lucera_leste', 'lucera_oeste', 'lucera_v1', 'lucera_v2', 'lucera_v3', 'lucera_v4'):
        L.lotes(n, (1,) if n == 'lucera_praca' and lado_fora(an) > 0 else (-1,) if n == 'lucera_praca' else (-1, 1), muda=dict(loja=.8, andares=(3, 4)) if n == 'lucera_praca' else None)
    L.calca(extra=None); L.piso(praca.difference(L.lado), 'piazza', BRANCO, .12, grade=9); L.constroi()
    M.bloco = L.celula((90, 60)); yp = t(91, 61) + .12; fonte(M, (91, 61), yp, 3.3)
    M.bloco = L.celula(ig[0]); igreja(M, *ig, t(110, 26) + .15, r, rgb('#e2c08c'), torre=31, lado=-1)
    M.bloco = L.celula(pa[0]); palazzo(M, *pa, t(51, 77) + .14, r, rgb('#dba463'), 3, 6)
    for x, z in ((66, 42), (116, 42), (66, 80), (116, 80), (91, 44), (91, 79)):
        L.poste(x, z)
    for x, z, a in ((78, 45, 0), (104, 45, 0), (78, 78, 0), (104, 78, 0), (68, 61, 1.57), (114, 61, 1.57)):
        M.bloco = L.celula((x, z)); banco(M, x, z, t(x, z) + .12, a)
    for x, z in ((71, 47), (111, 47), (71, 75), (111, 75)):
        L.plantas.append(('pinheiro', x, z, .7))                    # pinheiro-manso: tronco alto e limpo, a praça continua aberta embaixo
    L.pracas.append(praca); L.cafe(74, 39.6, 3, 1, 0, '#b23a2c'); L.cafe(104, 41, 3, 1, .05, '#2f6a4a'); L.cafe(72, 83, 3, 1, 0, '#d08a2c'); L.cafe(63.6, 62, 2, 2, 1.57, '#efe6d2'); L.feira(91, 73.5, 5, 0); L.feira(106, 66, 2, 1.2)
    for x, z in ((85, 55), (97, 55), (85, 67.4), (97, 67.4), (59.5, 74), (59.5, 81)):
        L.solto('vaso', x, z)
    L.tralha(112, 80, 5, 2); L.postes(28); L.placa('p_lucera', (108.8, 208), (0, 1)); L.placa('p_lucera', (232, 77), (1, .2)); L.placa('p_lucera', (-58, 71), (-1, 0)); return L


def lado_fora(e):
    """Lado (sinal) de fora de uma rua em anel."""
    P = e['P']; a = np.roll(P, -1, 0); s = float((P[:, 0] * a[:, 1] - a[:, 0] * P[:, 1]).sum()); return -1 if s > 0 else 1


def castelletto(T, E):
    L = Lugar('castelletto', T, E, AREAS['castelletto'], 23); M, r, t = L.M, L.r, L.t; an = L.ruas['castelletto_anel']; c = np.array([-558.0, -333.0]); f = lado_fora(an); L.lotes('castelletto_anel', (f,), muda=dict(folga=.16)); L.lotes('castelletto_leste'); L.lotes('castelletto_oeste'); L.lotes('castelletto_norte')
    dentro = Polygon(an['P']).buffer(-an['hw'] - 1.5); L.calca(cor=BRANCO * .96); L.constroi(); pc, cor = 'pedra_clara', np.array([.94, .90, .82]); R = 30.0; g = 52; V = [c + R * np.array([math.cos(math.radians(g + 36 + 72 * k)), math.sin(math.radians(g + 36 + 72 * k))]) for k in range(5)]; y = float(np.mean([t(*v) for v in V])); M.bloco = 1
    alt = [19.5, 16.5, 18, 16.5, 19.5]
    for k in range(5):
        torre_redonda(M, V[k], 4.6, y - 3, y + alt[k], pc, cor, 14, telha=k == 2)
    gd = np.array([math.cos(math.radians(g)), math.sin(math.radians(g))]); pg = (V[4] + V[0]) / 2
    for k in range(5):
        a, b = V[k], V[(k + 1) % 5]; u = unit2(b - a); a, b = a + u * 3.9, b - u * 3.9; n = np.array([-u[1], u[0]])
        if n @ (((a + b) / 2) - c) < 0:
            a, b = b, a; u = -u
        if k == 4:                                                  # o portão fica neste lado
            muralha(M, a, pg - u * 4.7, y, y, 10.5, pc, cor, 2.4, 3); muralha(M, pg + u * 4.7, b, y, y, 10.5, pc, cor, 2.4, 3); portal(M, pg, gd, 4.4, 5.6, t(*pg), 12.5, 4.2, pc, cor)
        else:
            muralha(M, a, b, y, y, 10.5, pc, cor, 2.4, 3)
    cur = Polygon(V).buffer(-1.2); cam = LineString([pg - gd * 6, pg + gd * 20]).buffer(2.6, cap_style='flat'); fora = dentro.buffer(1.5); L.piso(cur.union(cam).intersection(fora).difference(L.lado), 'laje', BRANCO * .94, .06, grade=8)
    k = c - gd * 13; torre_quadrada(M, k, math.radians(g + 90), 9.5, y - 2, y + 29, pc, cor * 1.03, 'ameias', 'arco', r); torre_quadrada(M, k + np.array([-gd[1], gd[0]]) * 1.5 - gd * 1.2, math.radians(g + 90), 4.4, y + 28, y + 37, pc, cor * 1.03, 'ameias', None)
    q = c + np.array([-gd[1], gd[0]]) * 15.5 - gd * 2; casa(M, q, np.array([gd[1], -gd[0]]), 17, 8.5, y + .1, 2, dict(ESTILOS['castelletto'], arco=1), r, y - 2, camada='pedra_clara', cor=cor, telhado='quatro', loja=False); L.guarda(fora)
    a = k + gd * 4.75; M.tubo((k[0], y + 37, k[1]), (k[0], y + 45, k[1]), .07, .04, 5, 'liso', FERRO, 1); bandeira(M, (k[0], y + 43.6, k[1]), np.array([.8, .6]), 3.2, 1.6)
    for s in (1, -1):
        p = pg + gd * 5 + np.array([-gd[1], gd[0]]) * s * 4.2; L.poste(*p)
    L.pracas = [cur.union(cam)]; q = c + gd * 8; L.tralha(q[0], q[1], 9, 6, ('barril', 'caixote')); L.feira(*(pg + gd * 14 + np.array([-gd[1], gd[0]]) * 7.5), 2, math.radians(g)); L.postes(30); L.placa('p_castelletto', (-480, -254.6), (1, .3)); L.placa('p_castelletto', (-650, -289.5), (-1, 0)); return L


def bandeira(M, p, d, w, h):
    """Bandeira italiana: três faixas."""
    p = np.asarray(p, 'f8'); D = np.array([d[0], 0, d[1]]); Y = np.array([0, 1., 0])
    for k, c in enumerate(('#2e8b4a', '#f3f0e6', '#c5342c')):
        a, b = p + D * w * k / 3, p + D * w * (k + 1) / 3; dy = [math.sin(k * 1.3) * .12, math.sin((k + 1) * 1.3) * .12]; q = [a + Y * dy[0], b + Y * dy[1], b + Y * (h + dy[1]), a + Y * (h + dy[0])]; M.quad(*q, 'liso', rgb(c), 1, 1); M.quad(q[1], q[0], q[3], q[2], 'liso', rgb(c) * .9, 1, 1)


def fastello(T, E):
    L = Lugar('fastello', T, E, AREAS['fastello'], 37); M, r, t = L.M, L.r, L.t; gar = ((-352, 594.5), (.18, -1), 15, 10); cel = ((-424, 474), (1, .2), 11, 19); cs = ((-386, 480), (-1, .1), 15, 10); L.guarda(retangulo(gar[0], gar[1], 30, 19), retangulo(*cel).buffer(3), retangulo(*cs).buffer(2))
    L.lotes('fastello_rua', prof=(8, 11)); L.lotes('fastello_norte', folga=.8, recuo=1.5, ate=52); L.lotes('fastello_sul', folga=.8, recuo=1.5); L.calca(cor=BRANCO * .97); L.constroi(); posto(L, *gar); celeiro(M, *cel, t(-424, 474), L); L.M.bloco = L.celula(cs[0]); casa(M, *cs, t(-393, 481) + .14, 2, ESTILOS['campo'], r, t(*cs[0]) - 1.5, telhado='quatro')
    for k in range(9):
        x, z = [(-436, 498), (-440, 494), (-444, 499), (-446, 486), (-437, 508), (-404, 465), (-399, 462), (-448, 512), (-452, 505)][k]; M.bloco = L.celula((x, z)); feno(M, x, z, t(x, z), .85, r.uniform(0, 3))
    ig = ((-505, 607), (0, -1), 9, 17); M.bloco = L.celula(ig[0]); igreja(M, *ig, t(-505, 597) + .1, r, rgb('#dcb27c'), torre=19, lado=1) if L.livre(retangulo(ig[0], ig[1], 11, 19)) else None
    L.tralha(-337.5, 591, 5, 1.6, ('barril', 'pneu')); L.tralha(-412, 487, 8, 5); L.tralha(-404, 556, 4, 1.2); L.cafe(-452, 588.5, 2, 1, 0, '#b23a2c'); L.postes(36); L.placa('p_fastello', (-322, 564.5), (1, 0)); L.placa('p_fastello', (-546, 598.6), (-1, .2)); return L


def posto(L, c, n, w, d):
    """Posto e oficina dos anos 30: garagem com dois portões, cobertura e bombas."""
    M, r, t = L.M, L.r, L.t; n = unit2(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); y = t(*(c + n * d / 2)) + .12; M.bloco = L.celula(c); cor = rgb('#efe3c4'); he = y + 5.2; b = c - n * 3; q = [b - u * w / 2 + n * d / 2, b + u * w / 2 + n * d / 2, b + u * w / 2 - n * d / 2, b - u * w / 2 - n * d / 2]
    for i in range(4):
        P = M.parede(q[i], q[(i + 1) % 4], y - 1.5, he, 'reboco', cor, .45)
        if i == 0:
            P.vao(3.2, y - .1, 'portao_verde', prio=0); P.vao(7.2, y - .1, 'portao_verde', prio=0); P.vao(11.7, y - .1, 'alimentari', w=3.3, prio=0, acende=255); letreiro(M, P, 5.2, y + 3.75, 'p_officina', 3.4); P.caixa(0, w, he - .25, he + .1, .25, 'marmore', rgb('#a3271c'), 1); P.caixa(0, w, y - 1.5, y + .7, .05, 'reboco', rgb('#a3271c') * 1.1, 1, 'ft')
        else:
            for s in np.arange(2, P.L - 1, 3.2):
                P.vao(s, y + 1.5, 'gradeada', prio=0)
    M.quad(*[(p[0], he, p[1]) for p in q], 'laje', rgb('#c9bda6'), .7); terraco(M, q, he, cor, 'reboco', .5); M.solidos.append(('caixa', b[0], b[1], u[0], u[1], w / 2 - .1, d / 2 - .1, he, he)); M.batidas.append([b[0], b[1], u[0], u[1], w / 2, d / 2, y - 2, he])
    f = b + n * (d / 2 + 4.2); yy = y + 3.9; a = math.atan2(u[1], u[0]); M.caixa(f[0], f[1], yy, yy + .35, 9, 5.4, a, 'reboco', rgb('#f3ead2'), .8, 0, fundo=True); M.caixa(f[0], f[1], yy + .08, yy + .24, 9.08, 5.48, a, 'liso', rgb('#a3271c'), 1.5, 1); M.copas.append((f[0], f[1], 3.3, yy, yy + .35, 1.0)); C = np.array([f[0], yy + .36, f[1]]) + np.array([n[0], 0, n[1]]) * 2.6; M.peca(C, u, n, 'p_benzina', 3.2, .93)
    for s in (-3.6, 3.6):
        p = f + u * s + n * 1.9; M.caixa(p[0], p[1], y - .3, yy, .32, .32, a, 'reboco', rgb('#f3ead2'), 1.2, 0); M.batidas.append([p[0], p[1], u[0], u[1], .16, .16, y - 1, yy])
    M.caixa(*(f + n * .4), y - .2, y + .16, 6.4, 1.0, a, 'marmore', PEDRA * .8, 1, 1)
    for s, k in ((-1.7, '#a3271c'), (0, '#23586b'), (1.7, '#a3271c')):
        p = f + u * s + n * .4; bomba(M, p[0], p[1], y + .16, a, rgb(k))
    area = Polygon([c - u * 14 + n * 16, c + u * 14 + n * 16, c + u * 14 - n * 8, c - u * 14 - n * 8]); L.piso(area.difference(L.rua).difference(L.ext).difference(L.lado), 'calcamento', BRANCO * .9, .05, grade=9); g = r
    for k in range(5):                                              # tambores e pneus
        p = b + u * (w / 2 + 1.0) + n * (d / 2 - 1.2 - k * .75); M.tubo((p[0], y, p[1]), (p[0], y + .9, p[1]), .3, .3, 9, 'liso', rgb(['#23586b', '#8a4a2a', '#3d5a3a'][k % 3]), 1, True); M.batidas.append([p[0], p[1], 1, 0, .28, .28, y - 1, y + .9])


def celeiro(M, c, n, w, d, y, L):
    n = unit2(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); M.bloco = L.celula(c); he = y + 5.4; inc = .5; hc = he + w / 2 * inc; q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]
    for i in range(4):
        P = M.parede(q[i], q[(i + 1) % 4], y - 1.5, he, 'pedra_solta' if i % 2 == 0 else 'tijolo', BRANCO * .95, .5, topo=hc if i % 2 == 0 else None)
        if i % 2 == 0:
            P.vao(w / 2, y - .05, 'portao', w=4.2, h=4.0, prio=0); P.vao(w / 2, y + 5.3, 'fresta', prio=0)
        else:
            for s in np.arange(2.5, d - 1, 3.4):
                P.vao(s, y + 3.1, 'gradeada', prio=0)
    duas_aguas(M, c, n, -u, d, w, he, .6, 'telha_velha', BRANCO, inc, g=.4); M.batidas.append([c[0], c[1], u[0], u[1], w / 2, d / 2, y - 2, he])


def villapace(T, E):
    L = Lugar('villapace', T, E, AREAS['villapace'], 41); M, r, t = L.M, L.r, L.t; ig = ((641.5, -470), (-1, 0), 9.6, 18); vi = ((664, -356), (0, -1), 23, 13); L.guarda(retangulo((641.5, -471), (-1, 0), 17, 19), box(640, -372 + 0, 690, -334), box(643, -402, 685, -346))
    L.lotes('villapace_rua'); L.lotes('villapace_leste', (1, -1), folga=.6); L.lotes('villapace_oeste', folga=.35); L.calca(cor=BRANCO * .98); L.constroi(); M.bloco = L.celula(ig[0]); igreja(M, *ig, t(632, -470) + .14, r, rgb('#e8cfa0'), torre=23, lado=1)
    M.bloco = L.celula(vi[0]); y = t(664, -350) + .5; villa(M, *vi, y, r); g = t(664, -372) + .08
    # jardim da villa: terraço, balaustrada, canteiros e a alameda de ciprestes
    for x in (650, 656, 672, 678):
        L.solto('vaso', x, -345.5, dy=.22)
    x0, x1, zf = 646, 682, -346.5; L.piso(box(x0, -349.4, x1, zf + 4), 'laje', BRANCO, .22, grade=9); C = [(x0, zf + 4), (660.6, zf + 4)], [(667.4, zf + 4), (x1, zf + 4)]
    for a, b in C:
        n = int(abs(b[0] - a[0]) / 2.16); w = (b[0] - a[0]) / n
        for k in range(n):
            x = a[0] + w * (k + .5); yy = t(x, zf + 4) + .22; M.peca((x, yy, zf + 4), (1, 0), (0, 1), 'balaustre', w, .95); M.peca((x, yy, zf + 4), (-1, 0), (0, -1), 'balaustre', w, .95)
        M.batidas.append([(a[0] + b[0]) / 2, zf + 4, 1, 0, abs(b[0] - a[0]) / 2, .2, t(*a) - 1, t(*a) + 1.2])
    return villa_fim(L)


def villa_fim(L):
    M, r, t = L.M, L.r, L.t
    for z in np.arange(-398, -346, 6.5):
        for x in (658.6, 669.4):
            if not L.corr.buffer(1.2).contains(Point(x, z)) and z < -343.5:
                L.plantas.append(('cipreste', x, z, 1.0))
    L.piso(box(660.6, -403, 667.4, -342.6).difference(L.rua).difference(L.lado), 'cascalho', BRANCO, .06, grade=9); L.postes(34); L.placa('p_villapace', (601.8, -306), (.1, 1)); L.placa('p_villapace', (607, -488), (-.2, -1)); return L


def villa(M, c, n, w, d, y, r):
    """Villa toscana: simétrica, torre-mirante no meio e escada na frente."""
    n = unit2(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); cor = rgb('#e6c27e'); he = y + 9.6; q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]
    for i in range(4):
        P = M.parede(q[i], q[(i + 1) % 4], y - 2, he, 'reboco', cor, .4, beiral=(.8, he - .3)); nc = 7 if i % 2 == 0 else 4; dx = P.L / nc
        for k in range(nc):
            s = dx * (k + .5)
            if i % 2 == 0 and k == nc // 2:
                P.vao(s, y - .1, 'porta_arco', w=2.3, h=3.7, prio=0); sacada(M, P, s, y + 4.5, 3.0, 1.1); P.vao(s, y + 4.6, 'arco', w=1.6, h=2.7, prio=0)
            else:
                P.vao(s, y + 1.0, 'jan_verde', h=2.3, prio=0); P.vao(s, y + 5.3, 'jan_verde', h=2.2, prio=0)
        for s in (0, P.L - .55):
            P.caixa(s, s + .55, y - 2, he, .08, 'marmore', PEDRA, 1, 'fl')
        P.caixa(0, P.L, y + 4.35, y + 4.6, .1, 'marmore', PEDRA, 1); P.caixa(0, P.L, he - .4, he - .1, .3, 'marmore', PEDRA, 1); P.caixa(0, P.L, y - 2, y + .5, .07, 'pedra_clara', BRANCO * .9, 1, 'ft')
    quatro_aguas(M, c, u, n, w, d, he, .8, 'telha', BRANCO, .30); P, _ = torre_quadrada(M, c, math.atan2(u[1], u[0]), 5.6, he, he + 5.6, 'reboco', cor * 1.02, 'telhado', None)
    for p in P:
        for s in (1.5, 4.1):
            p.vao(s, he + 2.2, 'arco', w=1.0, h=1.9, prio=0)
        p.caixa(0, 5.6, he + 1.7, he + 1.9, .08, 'marmore', PEDRA, 1)
    M.batidas.append([c[0], c[1], u[0], u[1], w / 2, d / 2, y - 3, he])
    for k in range(6):
        p = c + n * (1 if k < 3 else -1) * (d / 2 + .5 + k % 3 * .42); M.caixa(p[0], p[1], y - 1.2, y - .06 - k % 3 * .15, 4.6 + k % 3 * .5, .44 + .4, math.atan2(u[1], u[0]), 'marmore', PEDRA, 1.2, 1)


def portino(T, E):
    L = Lugar('portino', T, E, AREAS['portino'], 53); M, r, t = L.M, L.r, L.t; e = L.ruas['portino_cais']; P = e['P']; N = e['n']; mar = np.array([-960.0, 440]); s = np.sign(((mar - P) * N).sum(1)); N = N * s[:, None]; baixo = np.nonzero(e['y'] < 4.3)[0]; i0, i1 = max(14, int(baixo[0])), min(len(P) - 14, int(baixo[-1]) + 1); A = P[i0:i1] + N[i0:i1] * e['hw']; W = np.interp(np.arange(i1 - i0), [0, 8, i1 - i0 - 9, i1 - i0 - 1], [3.5, 10.5, 10.5, 3.5])[:, None]; B = P[i0:i1] + N[i0:i1] * (e['hw'] + W); cais = Polygon(np.concatenate([A, B[::-1]])).buffer(0); L.cais = B
    ig = ((-846, 352), (-.75, .66), 9.5, 17); L.guarda(cais, retangulo(ig[0], ig[1], 17, 18)); fora = -s[len(s) // 2]; L.lotes('portino_cais', (int(-s[len(s) // 2]),), muda=dict(andares=(4, 5), loja=.62), prof=(7, 9)); L.lotes('portino_alta'); L.lotes('portino_leste', muda=dict(andares=(2, 3)), folga=.2); L.calca(cor=BRANCO * .95, extra=cais); L.constroi()
    M.bloco = L.celula(ig[0])
    if True:
        igreja(M, *ig, t(-852, 357) + .14, r, rgb('#f1dcb6'), torre=22, lado=1)
    # nas ladeiras, antes e depois do cais, um parapeito do lado do mar
    for q, canto in ((np.arange(2, i0 + 1), B[0]), (np.arange(len(P) - 3, i1 - 2, -1), B[-1])):
        l = P[q] + N[q] * (e['hw'] + 2.15); M.bloco = L.celula(l[len(l) // 2]); muro(M, l[:-6], .85, .38, t, 'pedra_cinza', BRANCO * .95, fundo=2.2, depois=l[-6]); muro(M, l[-7:], .85, .38, t, 'pedra_cinza', BRANCO * .95, fundo=5, antes=l[-8]); muro(M, [l[-1], canto], .85, .38, t, 'pedra_cinza', BRANCO * .95, fundo=5)
        for p, f_ in ((l[0], 2.2), (l[-1], 5), (canto, 5)):          # pilares nas pontas e na quina com o cais
            y = t(*p); d = l[-1] - l[-3] if f_ == 5 else l[1] - l[0]; g = math.atan2(d[1], d[0]); M.caixa(p[0], p[1], y - f_, y + 1.12, .58, .58, g, 'pedra_cinza', BRANCO * .95); M.caixa(p[0], p[1], y + 1.12, y + 1.24, .74, .74, g, 'marmore', PEDRA * .92, 1, 1); M.batidas.append([p[0], p[1], math.cos(g), math.sin(g), .29, .29, y - 1, y + 1.24])
    # muro do cais, até o fundo da água
    for a, b in zip(B[::3], np.concatenate([B[3::3], B[-1:]])):
        if np.linalg.norm(b - a) < .3:
            continue
        M.bloco = L.celula(a); W_ = (b, a) if np.cross(np.append(b - a, 0), np.append(mar - a, 0))[2] < 0 else (a, b); ya, yb = t(*W_[0]) + .12, t(*W_[1]) + .12; p, q = W_; M.quad((p[0], -3.5, p[1]), (q[0], -3.5, q[1]), (q[0], yb, q[1]), (p[0], ya, p[1]), 'pedra_cinza', BRANCO * .9, .7); m = (a + b) / 2; tt = unit2(b - a); M.batidas.append([m[0], m[1], tt[0], tt[1], np.linalg.norm(b - a) / 2 + .1, .12, -4, max(ya, yb) + .34])
        nn = unit2(mar - m); mm = m - nn * .25; M.caixa(mm[0], mm[1], min(ya, yb) - .1, max(ya, yb) + .22, np.linalg.norm(b - a) + .1, .5, math.atan2(tt[1], tt[0]), 'marmore', PEDRA * .9, 1, 1)
    for k in range(4, len(B) - 4, 7):                               # cabeços de amarração e barcos
        p = B[k] - N[i0 + k] * .9; y = t(*p) + .12; M.bloco = L.celula(p); cabeco(M, p[0], p[1], y); M.batidas.append([p[0], p[1], 1, 0, .16, .16, y - 1, y + .54])
    cores = '#2f6f8f #c9432e #e3b23c #3d7a55 #e8e2d2 #2b4a78 #d9713a #7c2f3a'.split(); n = 0
    for k in range(4, len(B) - 3, 4):
        nn = N[i0 + k]; tt = np.array([-nn[1], nn[0]]); p = B[k] + nn * (2.2 + (n % 2) * 3.9); M.bloco = L.celula(p); g = 1 if n % 3 == 0 else -1; q = [B[min(len(B) - 1, max(0, k + d))] - N[i0 + k] * .35 for d in (3 * g, -3 * g)]      # as pontas do cabo, na beira do cais
        q = sorted(q, key=lambda v: -(v - p) @ tt * -g); barco(M, p, math.atan2(tt[1], tt[0]) + (math.pi if n % 3 == 0 else 0), .0, r.uniform(5.2, 7.6), rgb(cores[n % 8]), rgb('#f0e8d6'), 1 if n % 4 == 1 else 0, n, [np.array([v[0], t(*v) + .36, v[1]]) for v in q]); n += 1
    for k, (x, z) in enumerate(((-985, 428), (-1010, 470), (-965, 470), (-1035, 425))):
        M.bloco = L.celula((x, z)); barco(M, np.array([x, z]), r.uniform(0, 6), 0, 7.5, rgb(cores[(k * 3 + 1) % 8]), rgb('#f0e8d6'), 2 if k != 2 else 0, 40 + k)
    # molhe com farolete
    a = B[-1] + np.array([-2.0, -2.0]); mo = [a, a + np.array([-26, -20]), a + np.array([-62, -34]), a + np.array([-92, -38])]; y = 2.1
    mo[0] = a - unit2(mo[1] - a) * 4.2; h = 2.6; U_ = [unit2(q - p) for p, q in zip(mo, mo[1:])]; esq = []      # começa dentro do cais
    esq = []      # quinas em meia-esquadria: sem frestas nas dobras
    for k in range(len(mo)):
        a, b = U_[max(0, k - 1)], U_[min(len(U_) - 1, k)]; m = unit2(a + b); m = np.array([-m[1], m[0]]); esq.append(m * h / max(.5, m @ np.array([-a[1], a[0]])))
    for k_, (p, q) in enumerate(zip(mo, mo[1:])):
        u = U_[k_]; nn = np.array([-u[1], u[0]]); M.bloco = L.celula(p); e0, e1 = esq[k_], esq[k_ + 1]
        for s_ in (1, -1):
            x, z = (p + e0, q + e1) if s_ == 1 else (q - e1, p - e0); M.quad((x[0], -4, x[1]), (z[0], -4, z[1]), (z[0], y, z[1]), (x[0], y, x[1]), 'pedra_cinza', BRANCO * .92, .8)
        M.quad(*[(v[0], y, v[1]) for v in (p + e0, q + e1, q - e1, p - e0)], 'laje', BRANCO * .9, .8); c = (p + q) / 2; M.batidas.append([c[0], c[1], u[0], u[1], np.linalg.norm(q - p) / 2, h, -5, y])
        for k in np.arange(1.2, np.linalg.norm(q - p), 2.3):        # pedras do lado de fora
            fora_ = 1 if nn @ np.array([.3, 1]) > 0 else -1
            for d, y_, r_ in ((r.uniform(.5, 1.1), r.uniform(.35, .9), r.uniform(.95, 1.35)), (r.uniform(2.0, 2.9), r.uniform(-.5, .05), r.uniform(1.0, 1.5))):
                v = p + u * (k + r.uniform(-.5, .5)) + nn * (h + d) * fora_; pedregulho(M, v[0], y_, v[1], r_, r, cor=r.uniform(.72, .98))
    f = mo[-1]; M.tubo((f[0], -4, f[1]), (f[0], y + .8, f[1]), 3.6, 3.4, 12, 'pedra_cinza', BRANCO * .95, 0, True); farol_torre(M, f, y + .8, 8.5, 1.25, rgb('#c5342c')); M.batidas.append([f[0], f[1], 1, 0, 1.2, 1.2, 0, 10])
    for k in range(6, len(B) - 6, 8):                               # mesas do cais, entre a rua e os barcos
        p = (A[k] * .55 + B[k] * .45); tt = np.array([-N[i0 + k][1], N[i0 + k][0]]); L.pracas = [cais]; L.cafe(p[0], p[1], 3, 1, math.atan2(tt[1], tt[0]), ['#2f6fa8', '#b23a2c', '#e8b23a', '#3f8f6a'][k // 8 % 4]) if k // 8 % 3 != 2 else L.tralha(p[0], p[1], 8, 2.4)
    for k in range(6):                                              # caixotes, barris, redes e cabos
        j_ = int(round(5 + k * (len(B) - 11) / 5)); nn = N[i0 + j_]; p = B[j_] - nn * 2.3; tt = np.array([-nn[1], nn[0]]); y = t(*p) + .12; M.bloco = L.celula(p); L.pracas = [cais]
        rede(M, p[0], p[1], y, r.uniform(.75, 1.05), ['#8c4a3a', '#4f6b52', '#a98a4e'][k % 3], r); q = p + tt * 1.7 + nn * .7; rolo_de_cabo(M, q[0], q[1], t(*q) + .12)
        for j, (a, b, o) in enumerate(((-1.7, .5, 'caixote'), (-2.4, .25, 'caixote'), (-1.95, -.35, 'cesto'), (-3.1, .55, 'barril'))[:4 - k % 2]):
            v = p + tt * a + nn * b; L.solto(o, v[0], v[1], r.uniform(0, 3), ['#c69c68', '#a87a4c', '#7f9b3a', '#b98d5e'][j])
    L.postes(24); L.placa('p_portino', (-757, 453), (1, .4)); L.placa('p_portino', (-930, 312.4), (-.6, -1)); L.placa('p_portino', (-934, 562.4), (-.6, .8)); return L


def farol_torre(M, c, y, h, r0, cor, faixas=3):
    """Farol: torre cônica com faixas, varanda e lanterna."""
    x, z = c; n = 14
    for k in range(faixas * 2 - 1):
        a, b = k / (faixas * 2 - 1), (k + 1) / (faixas * 2 - 1); M.tubo((x, y + h * a, z), (x, y + h * b, z), r0 * (1 - .32 * a), r0 * (1 - .32 * b), n, 'reboco', cor if k % 2 == 0 else rgb('#f4efe3'), 0)
    t = y + h; r = r0 * .68; M.tubo((x, t, z), (x, t + .25, z), r + .55, r + .55, n, 'marmore', PEDRA, 0, True); M.tubo((x, t + .25, z), (x, t + .25 + r * 1.3, z), r * .72, r * .72, 10, 'liso', np.array([1.2, 1.15, .95]), 0); M.tubo((x, t + .25 + r * 1.3, z), (x, t + .25 + r * 2.0, z), r * .95, 0, 10, 'liso', cor * .8, 0); M.luzes.append((x, t + .3 + r * .6, z, 2.5)); M.solidos.append(('disco', x, z, r0 * .8, t))
    for k in range(10):
        a = 2 * math.pi * k / 10; M.caixa(x + math.cos(a) * (r + .48), z + math.sin(a) * (r + .48), t + .25, t + 1.1, .05, .05, a, 'liso', FERRO, 2, 1)


def conca(T, E):
    L = Lugar('conca', T, E, AREAS['conca'], 67); M, r, t = L.M, L.r, L.t; e = L.ruas['conca_orla']; P, N = e['P'], e['n']; s = np.sign(N[:, 1]); N = N * s[:, None]; A, B = P + N * e['hw'], P + N * (e['hw'] + 5.2); passeio = Polygon(np.concatenate([A, B[::-1]])).buffer(0); ho = ((116, 831), (-.10, 1), 32, 14); L.guarda(passeio, retangulo(ho[0], ho[1], 33, 17), retangulo((44, 903), (0, 1), 9, 90)); lado = int(-s[len(s) // 2])
    L.lotes('conca_orla', (lado,), muda=dict(loja=.7)); L.lotes('conca_norte'); L.lotes('conca_tras', folga=.3); L.lotes('conca_tras2', folga=.3); L.calca(cor=BRANCO, calcada='laje', extra=passeio); L.constroi()
    M.bloco = L.celula(ho[0]); hotel(L, *ho)
    B = reamostra(B - N * .2, 2.16)
    for a, b in zip(B, B[1:]):                                      # balaustrada do calçadão
        c = (a + b) / 2; u = unit2(b - a); n = np.array([-u[1], u[0]]); y = min(t(*a), t(*b)) + .12
        if abs(c[0] - 44) < 3.2 or any(abs(c[0] - x) < 3.6 for x in RAMPAS):
            continue
        M.bloco = L.celula(c); M.peca((c[0], y, c[1]), u, n, 'balaustre', 2.16, .95); M.peca((c[0], y, c[1]), -u, -n, 'balaustre', 2.16, .95); M.batidas.append([c[0], c[1], u[0], u[1], 1.1, .16, y - 2, y + .95])
    for a, b in zip(B[::2], np.concatenate([B[2::2], B[-1:]])):     # arrimo do calçadão
        if np.linalg.norm(a - b) < .3:
            continue
        a2, b2 = (a, b) if (b - a)[0] > 0 else (b, a); M.bloco = L.celula(a); M.quad((a2[0], t(*a2) - 3.4, a2[1] + .2), (b2[0], t(*b2) - 3.4, b2[1] + .2), (b2[0], t(*b2) + .12, b2[1] + .2), (a2[0], t(*a2) + .12, a2[1] + .2), 'pedra_clara', BRANCO * .95, .8)
    cs = [('#d8443a', '#f7f1e4'), ('#2f6fa8', '#f7f1e4'), ('#e8b23a', '#f7f1e4'), ('#3f8f6a', '#f7f1e4')]
    for i, x in enumerate(np.arange(-74, 196, 5.4)):                 # guarda-sóis em fileiras na areia
        for j in range(4):
            z = 880 + ((x - 60) / 150.0) ** 2 * 34 + 5 * j + 6; y = float(le(L.H, x, z))
            if abs(x - 44) < 7 or y < .8 or y > 4.4 or r.rand() < .12:
                continue
            c1, c2 = cs[int((x + 74) // 62) % 4]; M.bloco = L.celula((x, z)); guarda_sol(M, x, z, y, 1.35, rgb(c1), rgb(c2))
            for q in (-.75, .75):                                    # espreguiçadeiras
                M.caixa(x + q, z + .3, y + .18, y + .28, .6, 1.7, 0, 'liso', rgb(c1) * .5 + .5, 1.5, 2)
    for i in range(14):                                             # cabines listradas
        x = -88 + i * 2.6; z = 884 + ((x - 60) / 150.0) ** 2 * 34 + 2; y = float(le(L.H, x, z)); c1, c2 = cs[i % 4]; M.bloco = L.celula((x, z)); M.caixa(x, z, y - 1, y + 2.3, 1.9, 1.7, 0, 'madeira', rgb(c1) * 1.1, 1, 1)
        M.quad((x - 1.1, y + 2.25, z + 1.0), (x + 0, y + 3.0, z + 1.0), (x + 0, y + 3.0, z - 1.0), (x - 1.1, y + 2.25, z - 1.0), 'liso', rgb(c2), 1.2, 1); M.quad((x, y + 3.0, z + 1.0), (x + 1.1, y + 2.25, z + 1.0), (x + 1.1, y + 2.25, z - 1.0), (x, y + 3.0, z - 1.0), 'liso', rgb(c2) * .95, 1.2, 1); M.tri((x - .95, y + 2.3, z + .85), (x + .95, y + 2.3, z + .85), (x, y + 2.95, z + .85), 'madeira', rgb(c1) * 1.1, 1.2, 1); M.batidas.append([x, z, 1, 0, .95, .85, y - 1, y + 2.4])
    L.pracas = [passeio]
    for x in np.arange(-62, 206, 27):
        k = int(np.argmin(np.abs(P[:, 0] - x))); p = P[k] + N[k] * (e['hw'] + 2.7); tt = np.array([-N[k][1], N[k][0]])
        if abs(x - 44) > 9:
            L.cafe(p[0], p[1], 3, 1, math.atan2(tt[1], tt[0]), ['#2f6fa8', '#d8443a', '#e8b23a', '#3f8f6a'][int(x) // 27 % 4])
    pier(L, 44, 872, 985); L.postes(30)
    for x in np.arange(-70, 200, 18):                               # pinheiros e palmeiras do calçadão
        k = int(np.argmin(np.abs(P[:, 0] - x))); p = P[k] + N[k] * (e['hw'] + 2.9)
        if abs(p[0] - 44) > 6:
            L.plantas.append(('palmeira', p[0], p[1], r.uniform(.9, 1.15)))
    L.placa('p_conca_azzurra', (74.6, 750), (.3, -1)); L.placa('p_conca_azzurra', (-86, 879), (-1, .3)); L.placa('p_conca_azzurra', (222, 900.4), (1, .5)); return L


def hotel(L, c, n, w, d):
    M, r, t = L.M, L.r, L.t; n = unit2(n); u = np.array([n[1], -n[0]]); c = np.asarray(c, 'f8'); y = t(*(c + n * d / 2)) + .15; cor = rgb('#f4e3c2'); hf = 3.5; na = 5; he = y + 1 + na * hf; q = [c - u * w / 2 + n * d / 2, c + u * w / 2 + n * d / 2, c + u * w / 2 - n * d / 2, c - u * w / 2 - n * d / 2]
    for i in range(4):
        P = M.parede(q[i], q[(i + 1) % 4], y - 1.5, he, 'reboco', cor, .4); nc = 11 if i % 2 == 0 else 5; dx = P.L / nc
        for a in range(na):
            for k in range(nc):
                s = dx * (k + .5)
                if a == 0:
                    P.vao(s, y - .05, 'porta_arco' if i == 0 else 'arco', w=1.8, h=3.2, prio=0, acende=255); continue
                P.vao(s, y + 1 + a * hf + .25, 'jan_azul', h=2.2, prio=0)
                if i == 0 and k % 2 == 1:
                    sacada(M, P, s, y + 1 + a * hf + .2, 2.4, 1.0)
            if a:
                P.caixa(0, P.L, y + 1 + a * hf - .1, y + 1 + a * hf + .1, .1, 'marmore', PEDRA * 1.02, 1)
        for s in np.linspace(0, P.L - .6, 4 if i % 2 == 0 else 2):
            P.caixa(s, s + .6, y - 1.5, he, .12, 'marmore', PEDRA * 1.03, 1, 'fl')
        P.caixa(-.1, P.L + .1, he - .4, he + .1, .6, 'marmore', PEDRA * 1.03, 1)
        if i == 0:
            letreiro(M, P, P.L / 2, y + 4.05 - .35, 'p_grand_hotel', 5.0)
    M.quad(*[(p[0], he + .1, p[1]) for p in q], 'laje', BRANCO, .8); terraco(M, q, he + .1, cor, 'reboco', 1.0); M.solidos.append(('caixa', c[0], c[1], u[0], u[1], w / 2 - .1, d / 2 - .1, he, he)); M.batidas.append([c[0], c[1], u[0], u[1], w / 2, d / 2, y - 2, he])
    for s in (-1, 1):
        k = c + u * s * (w / 2 - 3.2); torre_quadrada(M, k, math.atan2(u[1], u[0]), 5.4, he, he + 4.6, 'reboco', cor, 'telhado', 'arco', None, .9)
    f = c + n * (d / 2 + 1.6); M.caixa(f[0], f[1], y + 3.4, y + 3.6, 7, 3.2, math.atan2(u[1], u[0]), 'liso', rgb('#23434a'), 1.2, 1, fundo=True)


def pier(L, x, z0, z1):
    M, t = L.M, L.t; y = t(x, z0) - .55; m = rgb('#b98f63')
    for z in np.arange(z0, z1, 7.0):
        M.bloco = L.celula((x, z)); M.quad((x - 2, y, z + 7), (x + 2, y, z + 7), (x + 2, y, z), (x - 2, y, z), 'madeira', m, .8, 0, giro=1); M.quad((x - 2, y - .25, z), (x - 2, y - .25, z + 7), (x - 2, y, z + 7), (x - 2, y, z), 'madeira', m * .8, 1, 0); M.quad((x + 2, y - .25, z + 7), (x + 2, y - .25, z), (x + 2, y, z), (x + 2, y, z + 7), 'madeira', m * .8, 1, 0)
        for s in (-1.8, 1.8):
            M.tubo((x + s, -5, z + 3.5), (x + s, y + .9, z + 3.5), .15, .15, 6, 'madeira', m * .75, 1, True)
            M.caixa(x + s, z + 3.5, y + .78, y + .86, 7, .08, math.pi / 2, 'madeira', m * .9, 1.5, 1)
    M.batidas.append([x - 1.9, (z0 + z1) / 2 + 3, 0, 1, (z1 - z0) / 2 + 4, .1, y - 1, y + 1]); M.batidas.append([x + 1.9, (z0 + z1) / 2 + 3, 0, 1, (z1 - z0) / 2 + 4, .1, y - 1, y + 1]); L.pier = (x, z0, z1 + 7, y)
    M.caixa(x, z1 + 10, y - .25, y, 11, 8, 0, 'madeira', m, .8, 0); g = z1 + 11
    for sx in (-5, 5):
        for sz in (-3, 3):
            M.tubo((x + sx, -6, z1 + 10 + sz), (x + sx, y, z1 + 10 + sz), .18, .18, 6, 'madeira', m * .75, 1)
    M.caixa(x, g, y, y + 2.7, 5.5, 4, 0, 'madeira', rgb('#f1ead8'), .8, 0); quatro_aguas(M, (x, g), np.array([1., 0]), np.array([0, 1.]), 5.5, 4, y + 2.7, .8, 'liso', rgb('#2f6fa8'), .45); M.batidas.append([x, g, 1, 0, 2.75, 2, y - 1, y + 3])


def vecchia(T, E):
    L = Lugar('vecchia', T, E, AREAS['vecchia'], 71); M, r, t = L.M, L.r, L.t; c = np.array([1231.0, 391.0]); R = 97; pc, cor = 'pedra_amarela', np.array([.93, .88, .80]); cat = ((1246, 342.5), (0, 1), 14, 23); pol = ((1181, 413.5), (0, -1), 14, 11)
    pz = Polygon([(1229.2, 384.4), (1229.2, 357), (1264, 357), (1264, 386.0)]); L.guarda(retangulo((1246, 341), (0, 1), 15, 28), retangulo((1235.6, 350.6), (0, 1), 6.6, 7), pz, retangulo(*pol)); muro_pol = Polygon([c + R * np.array([math.cos(a), math.sin(a)]) for a in np.linspace(0, 2 * math.pi, 15)[:-1] + .11]); L.guarda(muro_pol.exterior.buffer(3.2)); L.altos = [(retangulo(*cat), 70), (retangulo(*pol), 60)]
    # torres altas das famílias, no meio das casas
    tor = []
    for (x, z) in ((1206, 372), (1212, 424), (1240, 412), (1252, 428), (1282, 372), (1274, 412), (1190, 366), (1262, 336)):
        for q in range(60):
            p = np.array([x, z]) + r.uniform(-9, 9, 2) * (q > 0); l = r.uniform(5.0, 6.4); a = r.uniform(-.2, .2); po = retangulo(p, (math.sin(a), math.cos(a)), l, l)
            if L.livre(po):
                h = r.uniform(27, 42); tor.append((p, a, l, h)); L.guarda(po); L.altos.append((po, 40 + h)); break
    f = lado_fora(L.ruas['vecchia_anel'])
    for n in ('vecchia_anel', 'vecchia_meio', 'vecchia_alta', 'vecchia_porta', 'vecchia_sul'):
        L.lotes(n)
    L.calca(cor=BRANCO * .95); L.piso(pz.difference(L.lado).difference(L.rua), 'piazza', BRANCO * .96, .12, grade=9); L.constroi()
    for p, a, l, h in tor:
        M.bloco = L.celula(p); y = t(*p); torre_quadrada(M, p, a, l, y - 2, y + h, r.choice(['pedra_amarela', 'tijolo', 'pedra_solta']), BRANCO * r.uniform(.88, 1.02), 'telhado' if r.rand() < .35 else 'ameias', 'fresta', r)
    M.bloco = L.celula(cat[0]); igreja(M, *cat, t(1246, 356) + .14, r, BRANCO * .96, cam='pedra_clara', torre=36, lado=-1); M.bloco = L.celula(pol[0]); P = None; casa(M, pol[0], pol[1], pol[2], pol[3], t(1181, 408) + .14, 3, dict(ESTILOS['vecchia'], arco=1, sacada=0), r, t(*pol[0]) - 1.5, camada='pedra_clara', cor=BRANCO * .95, telhado='quatro', loja=False)
    d = t(1181, 407) + 3.35; M.peca((1181, d, 407.8), (-1, 0), (0, -1), 'p_polizia', 3.2, .93)
    fonte(M, (1247, 372), t(1247, 372) + .12, 2.4)
    # muralha: panos retos entre torres; onde passa uma rua, abre um portão
    V = np.array(muro_pol.exterior.coords)[:-1]; ruas = [e for e in E.values()]
    for k in range(len(V)):
        a, b = V[k], V[(k + 1) % len(V)]; ya, yb = t(*a), t(*b); M.bloco = 2 + k // 5; linha = LineString([a, b]); furos = []
        for e in ruas:
            x = linha.intersection(LineString(e['P']))
            if not x.is_empty:
                furos.append((np.array([x.centroid.x, x.centroid.y]), e))
        u = unit2(b - a); n = np.array([-u[1], u[0]]); n = n if n @ ((a + b) / 2 - c) > 0 else -n; seg = [(a + u * 2.6, b - u * 2.6)]
        for p, e in furos:
            i = int(np.argmin(np.hypot(*(e['P'] - p).T))); tg = unit2(e['P'][min(i + 1, len(e['P']) - 1)] - e['P'][max(i - 1, 0)]); tg = tg if tg @ n > 0 else -tg; y = t(*p); portal(M, p, tg, 7.6, 6.4, y, 10.5, 4.6, pc, cor); L.portoes = getattr(L, 'portoes', []) + [p]; nova = []
            for s0, s1 in seg:
                k0, k1 = (p - s0) @ u - 6.2, (p - s0) @ u + 6.2; tot = (s1 - s0) @ u
                if k0 > 1.5: nova.append((s0, s0 + u * min(k0, tot)))
                if k1 < tot - 1.5: nova.append((s0 + u * max(k1, 0), s1))
            seg = nova
        for s0, s1 in seg:
            A, B_ = (s0, s1) if np.array([-u[1], u[0]]) @ n > 0 else (s1, s0); q = [t(*s0), t(*s1)]; muralha(M, A, B_, q[0], q[1], 7.2, pc, cor, 2.0, 9)
        torre_quadrada(M, a, math.atan2(n[1], n[0]), 5.4, ya - 9, ya + 11.5, pc, cor, 'ameias', 'fresta', r)
    L.pracas = [pz]; L.cafe(1236, 379, 2, 2, 0, '#7a1d16'); L.cafe(1258, 363, 2, 2, 0, '#2f6a4a'); L.feira(1247, 381.5, 3, 0); L.tralha(1232, 362, 4, 1.5); L.postes(24)
    for x, z in ((1233, 380), (1260, 380), (1233, 361.5), (1260, 361.5)):
        L.poste(x, z)
    L.placa('p_citta_vecchia', (1097, 385), (-1, 0)); L.placa('p_citta_vecchia', (1122, 545), (-.5, 1)); return L


CIDADES = dict(lucera=lucera, castelletto=castelletto, fastello=fastello, villapace=villapace, portino=portino, conca=conca, vecchia=vecchia)


def faz(nome):
    H, E, info = pickle.load(open(os.path.join(TRAB, 'terreno.pkl'), 'rb')); Lugar.H = H
    if nome == 'campo':
        import campo; L = campo.faz(H, E, info)
    else:
        L = CIDADES[nome](info['TG'], E)
    L.M.fecha(); v = sum(G['n'] for G in L.M.G.values()); t = [sum(len(G['idx'][p]) for G in L.M.G.values()) for p in (0, 1, 2)]; tx = sum(c.w * c.h for c in L.M.cartas)
    print(f"{nome:12s} casas {len(L.casas):3d}  vértices {v:6d}  triângulos {t}  cartas {len(L.M.cartas)} ({tx} pontos)  batidas {len(L.M.batidas)}  luzes {len(L.M.luzes)}")
    pickle.dump(dict(nome=nome, G=L.M.G, cartas=L.M.cartas, solidos=L.M.solidos, copas=L.M.copas, luzes=L.M.luzes, batidas=L.M.batidas, plantas=L.plantas, soltos=L.soltos, pracas=L.pracas, casas=[(c['pol'], c['he']) for c in L.casas], pav=getattr(L, 'lado', None), rua=getattr(L, 'rua', None), reserva=L.reserva, area=L.area, cais=getattr(L, 'cais', None), pier=getattr(L, 'pier', None), portoes=getattr(L, 'portoes', None), extra={k: getattr(L, k) for k in ('pontos', 'fazendas', 'caminhos', 'telegrafo', 'paracarros', 'pontes', 'abadia') if hasattr(L, k)}), open(os.path.join(TRAB, f'c_{nome}.pkl'), 'wb'))


if __name__ == '__main__':
    for n in (sys.argv[1:] or CIDADES):
        faz(n)
