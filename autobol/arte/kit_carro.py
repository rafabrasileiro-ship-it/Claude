# Ferramentas para carros e motores: cortar tampa com espessura, separar vidro com borracha, vincos na lataria,
# interior, piloto, rodas e faróis. Usa as formas básicas de kit.py e as mesmas coordenadas (x lado, y cima, z frente).

import os

from kit import *  # noqa
from kit import _mat, _p

FONTES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets', 'fontes')

#              cor        metal rug  brilho time verniz grupo
material('pintura', '#ffffff', 0.30, 0.34, 0, 1, 1)
material('pintura_esc', '#5c5c5c', 0.30, 0.36, 0, 1, 1)
material('branco', '#f1eee6', 0.04, 0.34, 0, 0, 1)
material('preto', '#0c0d0f', 0.0, 0.42, 0, 0, .75)
material('carbono', '#17181b', 0.25, 0.40, 0, 0, .8)
material('fosco', '#1b1d21', 0.1, 0.78)
material('interno', '#050506', 0.0, 0.95)
material('vao', '#020203', 0.0, 0.9)
material('batente', '#0b0c0e', 0.0, 0.7)
material('forro', '#26282d', 0.0, 0.82)
material('cofre', '#33363c', 0.35, 0.62)
material('banco', '#1c1d22', 0.0, 0.7)
material('costura', '#d8202a', 0.0, 0.6)
material('vidro', '#0a1a22', 0.46, 0.05)                      # nos vidros, "metal" é o quanto tampam o que está atrás
material('vidro_esc', '#04080c', 0.72, 0.05)
material('lente', '#dfeaf2', 0.10, 0.05)
material('lente_verm', '#c01008', 0.42, 0.05)
material('vedacao', '#0a0a0b', 0.0, 0.7)
material('cromo', '#dfe3e8', 1.0, 0.10)
material('aco', '#7a8088', 0.9, 0.36)
material('ferro', '#3a3d42', 0.85, 0.5)
material('borracha', '#141517', 0.0, 0.88)
material('letra', '#d9d6cc', 0.0, 0.75)
material('aro', '#cfd2d7', 0.95, 0.22, 0, 0, 0, 1)            # grupo 1: aro, muda de cor com o nível dos pneus
material('aro_esc', '#2a2c31', 0.8, 0.32, 0, 0, .4, 1)
material('aro_branco', '#efece4', 0.05, 0.35, 0, 0, .8, 1)
material('friso', '#8b9098', 0.9, 0.30, 0, 0, 0, 2)          # grupo 2: proteções, mudam com a blindagem
material('disco', '#8d9097', 0.95, 0.30)
material('pinca', '#d8202a', 0.1, 0.4, 0, 0, .8)
material('refletor', '#f2f4f7', 1.0, 0.16)
material('farol', '#fff3cf', 0.0, 0.22, 0.55)
material('led', '#e9f4ff', 0.0, 0.25, 0.85)
material('lanterna', '#ff1206', 0.0, 0.3, 0.32)
material('lanterna_esc', '#6e0a08', 0.0, 0.2, 0.05, 0, .8)
material('pisca', '#ff8a1a', 0.0, 0.25, 0.15, 0, .8)
material('luz', '#ffffff', 0.0, 0.4, 0.5, 1)
material('amarelo', '#ffc21a', 0.05, 0.4, 0, 0, .8)
material('cobre', '#c8743a', 1.0, 0.28)
material('ouro', '#e8b04a', 1.0, 0.20)
material('fogo', '#ff8a2a', 0.0, 0.6, 0.9)
material('queimado', '#5c4a52', 0.95, 0.33)
material('macacao', '#e9e6de', 0.0, 0.8)
material('macacao_time', '#ffffff', 0.0, 0.8, 0, 1)
material('luva', '#17181b', 0.0, 0.8)
material('capacete', '#ffffff', 0.05, 0.25, 0, 1, 1)
material('viseira', '#0a0c12', 0.6, 0.08, 0, 0, 1)
material('mostrador', '#7fe0ff', 0.0, 0.4, 0.35)
material('madeira', '#7a4a26', 0.0, 0.55, 0, 0, .3)


class Carro:
    """Peças de um carro separadas pelo papel que têm no jogo."""

    def __init__(self, det):
        self.det = det                        # 1 na garagem, 0 na partida
        self.corpo, self.vidro, self.capos, self.extras, self.info = [], [], {}, {}, {}
        self.fixo, self.motor, self.soltas, self.peles, self.cabine, self.regioes, self.lados, self.corta, self.lisa, self.dona = [], [], [], [], [], [], {}, True, None, None      # ver "peças que a batida solta"

    def __iadd__(self, obs):
        self.corpo += obs if isinstance(obs, list) else [obs]
        return self


# ---------------------------------------------------------------- mexer em malhas prontas

def _co(ob):
    me = ob.data
    a = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
    return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)


def _poe(ob, p):
    b = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype('f')
    ob.data.vertices.foreach_set('co', b.reshape(-1)); ob.data.update()
    return ob


def lista(obs):
    return obs if isinstance(obs, list) else [obs]


def move(obs, dx=0, dy=0, dz=0):
    for ob in lista(obs):
        _poe(ob, _co(ob) + np.array([dx, dy, dz], 'f'))
    return obs


def amplia(obs, s, c=(0, 0, 0)):
    s = np.array(s if hasattr(s, '__len__') else (s, s, s), 'f'); c = np.array(c, 'f')
    for ob in lista(obs):
        _poe(ob, (_co(ob) - c) * s + c)
    return obs


def gira(obs, eixo, ang, c=(0, 0, 0)):
    """Gira ang radianos em volta de um eixo que passa por c."""
    k = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[eixo] if isinstance(eixo, str) else eixo
    k = np.array(k, 'f'); k /= np.linalg.norm(k)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    R = np.eye(3) + math.sin(ang) * K + (1 - math.cos(ang)) * K @ K
    c = np.array(c, 'f')
    for ob in lista(obs):
        _poe(ob, ((_co(ob) - c) @ R.T + c).astype('f'))
    return obs


def copia(ob):
    if isinstance(ob, list):
        return [copia(o) for o in ob]
    o2 = bpy.data.objects.new(ob.name + '_c', ob.data.copy())
    bpy.context.scene.collection.objects.link(o2)
    return o2


def roda_copias(obs, n, eixo='x', c=(0, 0, 0), ini=0.0):
    """n cópias em volta de um eixo (raios de roda, pás, parafusos)."""
    r = []
    for k in range(n):
        r += lista(gira(copia(lista(obs)), eixo, ini + 2 * PI * k / n, c))
    for ob in lista(obs):
        bpy.data.objects.remove(ob)
    return r


def tira(ob, some):
    """Apaga as faces em que some(normal, centro, material) for verdade (coordenadas do jogo)."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    ms = [m.name for m in ob.data.materials]
    fora = []
    for f in bm.faces:
        n, c = f.normal, f.calc_center_median()
        if some((n.x, n.z, -n.y), (c.x, c.z, -c.y), ms[f.material_index] if ms else ''):
            fora.append(f)
    bmesh.ops.delete(bm, geom=fora, context='FACES')
    bm.to_mesh(ob.data); bm.free()
    return ob


def separa(ob, quer):
    """Passa para um objeto novo as faces dos materiais em `quer` (nomes) ou em que quer(normal, centro, material) é verdade."""
    teste = quer if callable(quer) else (lambda n, c, m: m in quer)
    novo = copia(ob)
    tira(novo, lambda n, c, m: not teste(n, c, m)); tira(ob, teste)
    return novo


def pinta(ob, quer, mat):
    """Troca o material das faces em que quer(normal, centro, material) é verdade."""
    me = ob.data
    if mat not in [m.name for m in me.materials]:
        me.materials.append(_mat(mat))
    ms = [m.name for m in me.materials]; k = ms.index(mat)
    for f in me.polygons:
        n, c = f.normal, f.center
        if quer((n.x, n.z, -n.y), (c.x, c.z, -c.y), ms[f.material_index]):
            f.material_index = k
    return ob


def casca(ob, esp, dentro='forro', borda=None):
    """Dá espessura a uma superfície aberta: face de dentro e borda."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.normal_update()
    me = ob.data
    for m in [dentro] + ([borda] if borda else []):
        if m not in [q.name for q in me.materials]:
            me.materials.append(_mat(m))
    ms = [q.name for q in me.materials]; kd = ms.index(dentro)
    fs = list(bm.faces); mapa = {}
    for v in list(bm.verts):
        n = Vector((0, 0, 0))
        for f in v.link_faces:
            n += f.normal * f.calc_area()
        n = n.normalized() if n.length > 0 else Vector((0, 0, 1))
        mapa[v] = bm.verts.new(v.co - n * esp)
    abertas = [e for e in bm.edges if len(e.link_faces) == 1]
    for e in abertas:
        f = e.link_faces[0]; l = [q for q in f.loops if q.edge == e][0]
        a, b = l.vert, l.link_loop_next.vert
        try:
            nf = bm.faces.new((b, a, mapa[a], mapa[b])); nf.material_index = ms.index(borda) if borda else f.material_index; nf.smooth = False
        except ValueError:
            pass
    for f in fs:
        try:
            nf = bm.faces.new([mapa[v] for v in reversed(f.verts)]); nf.material_index = kd; nf.smooth = True
        except ValueError:
            pass
    bm.to_mesh(me); bm.free(); me.update()
    return ob


# ---------------------------------------------------------------- lataria

def lataria(linhas, zs, mats='pintura', escolhe=None, sub=2, vincos_z=(), tampas=True):
    """Superfície por linhas ao longo do carro, de baixo (centro) para cima (centro), só o lado +x.
    Cada linha: (x em função de z, y em função de z, força do vinco); número solto = constante."""
    f = lambda c, z: curva(c, z) if isinstance(c, (list, tuple)) else c
    secs = [(z, [(f(q[0], z), f(q[1], z)) for q in linhas]) for z in zs]
    return chapa(secs, [mats] if isinstance(mats, str) else mats, escolhe, sub, {j: q[2] for j, q in enumerate(linhas) if len(q) > 2 and q[2]}, vincos_z, tampas)


class Lisa:
    """Guarda a curvatura da lataria antes dos cortes e devolve as normais certas a cada pedaço depois deles:
    sem isso os cortes deixam o reflexo quebrado em volta das portas e das rodas."""

    def __init__(self, ob):
        me = ob.data; me.calc_loop_triangles(); nt = len(me.loop_triangles)
        tv = np.empty(nt * 3, 'i'); me.loop_triangles.foreach_get('vertices', tv); self.t = tv.reshape(-1, 3)
        tl = np.empty(nt * 3, 'i'); me.loop_triangles.foreach_get('loops', tl)
        no = np.empty(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', no); self.n = no.reshape(-1, 3)[tl].reshape(-1, 3, 3)
        co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); self.p = co.reshape(-1, 3)
        self.bvh = BVHTree.FromPolygons([tuple(p) for p in self.p], [tuple(int(i) for i in t) for t in self.t])

    folga = 1

    def aplica(self, obs, longe=.004, desvio=.55):
        longe *= self.folga
        for ob in lista(obs):
            me = ob.data; N = np.empty(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); mexeu = 0
            for f in me.polygons:
                c, fn = f.center, f.normal
                h = self.bvh.find_nearest(c, longe * 2.5)
                if h[0] is None or h[1].dot(fn) < desvio:
                    continue
                for li in f.loop_indices:
                    v = me.vertices[me.loops[li].vertex_index].co; q = v + (c - v) * .03
                    loc, nn, i, d = self.bvh.find_nearest(q, longe * 2.5)
                    if loc is None or nn.dot(fn) < desvio:
                        continue
                    a, b, cc = (self.p[k] for k in self.t[i]); e0, e1, e2 = b - a, cc - a, np.array(loc) - a
                    d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; den = d00 * d11 - d01 * d01
                    if abs(den) < 1e-14:
                        continue
                    w1, w2 = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
                    m = self.n[i][0] * (1 - w1 - w2) + self.n[i][1] * w1 + self.n[i][2] * w2; L = np.linalg.norm(m)
                    if L > .1:
                        N[li] = m / L; mexeu += 1
            if mexeu:
                me.normals_split_custom_set([tuple(x) for x in N])
        return obs


def pele(D, faz):
    """Lataria nos dois níveis de detalhe. faz(n) modela com n subdivisões. Na partida a malha é grossa, mas as normais
    vêm da versão fina: o reflexo continua liso com um quarto dos triângulos."""
    ob = faz(3 if D else 1); ref = ob if D else faz(3); lisa = Lisa(ref)
    if ref is not ob:
        bpy.data.objects.remove(ref); lisa.folga = 8
    return ob, lisa


def caixas_de_roda(ob, rodas, folga=.06, dentro=.05, mat='vao', n=40):
    """Recorta os para-lamas dos dois lados e forra por dentro."""
    for (x, y, z, r, larg) in rodas:
        a = x - larg / 2 - dentro
        for s in (1, -1):
            booleana(ob, cilindro((s * (a + 1.0), y, z), r + folga, 2.0, 'x', mat, n))
    return ob


# ---------------------------------------------------------------- contornos e cortes

def arredonda(cont, r, n=5):
    """Arredonda os cantos de um polígono 2D. r: um raio ou um por canto."""
    k = len(cont); rs = r if hasattr(r, '__len__') else [r] * k; s = []
    for i in range(k):
        p, a, b = np.array(cont[i], 'd'), np.array(cont[i - 1], 'd'), np.array(cont[(i + 1) % k], 'd')
        u, v = a - p, b - p; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u /= lu; v /= lv
        ang = math.acos(max(-1, min(1, float(u @ v)))); t = min(rs[i] / max(math.tan(ang / 2), 1e-6), lu * .49, lv * .49)
        if rs[i] <= 0 or ang > PI - .02:
            s.append(tuple(p)); continue
        p0, p1 = p + u * t, p + v * t
        for j in range(n + 1):
            q = j / n
            s.append(tuple((1 - q) ** 2 * p0 + 2 * q * (1 - q) * p + q * q * p1))
    return s


def _area(cont):
    return sum(cont[i - 1][0] * cont[i][1] - cont[i][0] * cont[i - 1][1] for i in range(len(cont))) / 2


def desloca(cont, d):
    """Afasta o contorno para fora (d > 0) ou para dentro."""
    k = len(cont); s = 1 if _area(cont) > 0 else -1; r = []
    for i in range(k):
        p, a, b = np.array(cont[i], 'd'), np.array(cont[i - 1], 'd'), np.array(cont[(i + 1) % k], 'd')
        e0, e1 = p - a, b - p
        n0 = np.array([e0[1], -e0[0]]) / max(np.linalg.norm(e0), 1e-9) * s; n1 = np.array([e1[1], -e1[0]]) / max(np.linalg.norm(e1), 1e-9) * s
        m = n0 + n1; L = np.linalg.norm(m)
        m = n0 if L < 1e-6 else m / L
        r.append(tuple(p + m * d / max(.35, float(m @ n0))))
    return r


def prisma(cont, eixo, a, b, mat, topo=None):
    """Sólido fechado: contorno 2D esticado ao longo de um eixo. eixo y: (x, z); eixo z: (x, y); eixo x: (z, y)."""
    P = {'y': lambda q, t: (q[0], t, q[1]), 'z': lambda q, t: (q[0], q[1], t), 'x': lambda q, t: (t, q[1], q[0])}[eixo]
    n = len(cont); t2 = topo or cont
    v = [P(q, a) for q in cont] + [P(q, b) for q in t2]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return malha(v, f, mat, suave=False)


def cava(obs, cont, eixo, a, b, mat, topo=None):
    """Abre um buraco forrado (cabine, cofre do motor, farol, entrada de ar)."""
    for ob in lista(obs):
        booleana(ob, prisma(cont, eixo, a, b, mat, topo))
    return obs


material('corte_', '#ff00ff')


def abre(ob, cont, eixo, fundo, topo, mat_fundo, folga=.007, esp=.022, dentro='forro', para=1, sobra=.0):
    """Corta uma tampa na lataria. Devolve a tampa com espessura; no lugar dela fica o vão forrado até `fundo`.
    para: sentido do eixo em que está o lado de fora."""
    t = copia(ob)
    booleana(t, prisma(desloca(cont, -folga / 2 - sobra), eixo, fundo, topo, 'corte_'), 'INTERSECT')
    k = {'x': 0, 'y': 1, 'z': 2}[eixo]
    tira(t, lambda n, c, m: m == 'corte_' or n[k] * para < .02)
    if esp:
        casca(t, esp, dentro)
    booleana(ob, prisma(desloca(cont, folga / 2), eixo, fundo, topo, mat_fundo))
    return t


# ---------------------------------------------------------------- peças que a batida solta (os números são os de PECAS, em js/mundo/molde.js)
PECAS = ['corpo', 'motor', 'capo', 'mala', 'choque_d', 'choque_t', 'porta_de', 'porta_dd', 'porta_te', 'porta_td', 'bau', 'roda_0', 'roda_1', 'roda_2', 'roda_3']
LISAS = {}                                                               # a curvatura das cabines na versão leve
MOLDURA = 10                                                             # somado ao número da porta: moldura, borracha e vidro da janela dela
EIXOS = {'x': (2, 1), 'y': (0, 2), 'z': (0, 1)}                         # coordenadas do contorno em cada eixo de corte, como em prisma


def rotula(obs, nome, moldura=0):
    """Diz de que peça da física são os objetos. Nome terminado em _ escolhe o lado pelo x: e = +x, d = -x."""
    for ob in lista(obs):
        n = nome + ('e' if _co(ob)[:, 0].mean() > 0 else 'd') if nome[-1] == '_' else nome
        ob['peca'] = PECAS.index(n) + moldura
    return obs


def _dentro(cont, q):
    """Quais pontos 2D estão dentro do polígono."""
    r = np.zeros(len(q), bool); x, y = q[:, 0], q[:, 1]
    for i in range(len(cont)):
        (x0, y0), (x1, y1) = cont[i - 1], cont[i]
        if y0 != y1:
            r ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return r


def reparte(obs, cont, eixo, onde, quer=lambda p: True, folga=0):
    """Corta peças finas (frisos, borrachas, letras, chapa sem espessura) nas retas de um contorno. onde(pontos): quais contam;
    quer(pontos): se a peça toda pode ser cortada. Devolve (as de dentro, as de fora)."""
    k = EIXOS[eixo]; a, b = np.array(cont).min(0), np.array(cont).max(0); den, fora = [], []; bordas = [cont] if not folga else [desloca(cont, -folga / 2), desloca(cont, folga / 2)]
    for ob in lista(obs):
        p = _co(ob); q = p[:, k] if len(p) else p
        if not len(p) or ob.get('inteiro') or (q.max(0) <= a).any() or (q.min(0) >= b).any() or not onde(p).any() or not quer(p):
            fora.append(ob); continue
        if _dentro(bordas[0], q).all() and onde(p).all():
            den.append(ob); continue
        bm = bmesh.new(); bm.from_mesh(ob.data)
        for ct in bordas:
            for i in range(len(ct)):
                u, t = np.array(ct[i - 1], 'd'), np.array(ct[i], 'd') - np.array(ct[i - 1], 'd'); co, no = [0, 0, 0], [0, 0, 0]; co[k[0]], co[k[1]] = u; no[k[0]], no[k[1]] = t[1], -t[0]
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=_p(co), plane_no=_p(no), dist=1e-5)
        bm.to_mesh(ob.data); bm.free(); em = lambda ct: lambda n, c, m: bool(_dentro(ct, np.array([[c[k[0]], c[k[1]]]]))[0] and onde(np.array([c]))[0])
        novo = copia(ob); d, f = em(bordas[0]), em(bordas[-1]); tira(novo, lambda n, c, m: not d(n, c, m)); tira(ob, f)
        for w in ob.keys():
            novo[w] = ob[w]
        den += [novo] if len(novo.data.polygons) else []; fora += [ob] if len(ob.data.polygons) else []
    return den, fora


def porta(c, corpo, nome, baixo, x0, cabine=None, cima=None, raio=.035):
    """Corta uma porta dos dois lados do carro. baixo: contorno (z, y) na lataria; cima: contorno da moldura da janela na cabine;
    x0: onde começa a parede, por dentro. Frisos, maçanetas, borrachas e vidros que estão nela vão junto."""
    D = c.det; g = .008 if D else .013; n = 4 if D else 1; ct, tetos = arredonda(baixo, raio, n), cima and arredonda(cima, raio, n)
    for s, l in ((1, 'e'), (-1, 'd')):
        num = PECAS.index(nome + l); parede = lambda p, s=s: s * p[:, 0] > x0; alto = lambda p, s=s: s * p[:, 0] > .30
        if cima:
            c.regioes.append((num + MOLDURA, 'x', cima, alto))
            if c.corta:
                z0, z1 = min(q[0] for q in cima), max(q[0] for q in cima); cabine['inteiro'] = 1; c.dona = cabine; c.lisa = LISAS.get(cabine.name)
                if D:
                    m = copia(cabine); booleana(m, prisma(desloca(tetos, -g / 2), 'x', s * .30, s * 1.4, 'batente'), 'INTERSECT'); booleana(cabine, prisma(desloca(tetos, g / 2), 'x', s * .30, s * 1.4, 'batente')); m = [suaviza(m, 40)]
                else:                                                     # chapa sem espessura: separa a lateral uma vez e vai repartindo
                    if s not in c.lados:
                        c.lados[s] = [separa(cabine, lambda n, q, _: s * q[0] > .30)]
                    m, c.lados[s] = reparte(c.lados[s], cima, 'x', alto, folga=g); c.cabine += m
                anel, c.corpo = reparte(c.corpo, cima, 'x', alto, lambda p: np.ptp(p[:, 2]) < (z1 - z0) * 1.2)
                v = separa(c.vidro[0], lambda n, q, _: s * q[0] > .30 and z0 < q[2] < z1 and abs(n[0]) > .5); rotula(m + anel + [v], nome + l, MOLDURA); c.soltas += m + anel; c.vidro += [v]
        c.regioes.append((num, 'x', baixo, parede))
        if c.corta:
            t = copia(corpo); booleana(t, prisma(desloca(ct, -g / 2), 'x', s * x0, s * 1.6, 'batente'), 'INTERSECT'); booleana(corpo, prisma(desloca(ct, g / 2), 'x', s * x0, s * 1.6, 'batente'))
            den, c.corpo = reparte(c.corpo, baixo, 'x', parede); c.soltas += rotula([t] + den, nome + l); c.peles.append(t)


def tampa(c, corpo, nome, cont, eixo, a, b, fundo=None, y0=0.0, esp=.018, raio=.04):
    """Capô ou porta-malas: a pele da lataria dentro do contorno vira uma tampa com espessura. Embaixo fica um degrau plano em `a`
    e, dentro dele, o vão `fundo` (contorno (x, z) até a altura y0)."""
    D = c.det; g = .008 if D else .013; ct = arredonda(cont, raio, 4 if D else 1) if raio else cont; k = {'x': 0, 'y': 1, 'z': 2}[eixo]; perto = (lambda p: p[:, 0] < 9) if eixo == 'x' else lambda p: (p[:, k] - a) * (1 if b > a else -1) > -.02
    c.regioes.append((PECAS.index(nome), eixo, cont, perto))
    if not c.corta:
        return
    t = copia(corpo); booleana(t, prisma(desloca(ct, -g / 2), eixo, a, b, 'corte_'), 'INTERSECT'); tira(t, lambda n, q, m: m == 'corte_'); casca(t, esp if D else .012, 'forro', 'batente')
    booleana(corpo, prisma(desloca(ct, g / 2), eixo, a, b, 'cofre')); den, c.corpo = reparte(c.corpo, cont, eixo, perto); c.soltas += rotula([t] + den, nome); c.peles.append(t)
    if fundo:
        cava(corpo, arredonda(fundo, .03, 2 if D else 1), 'y', y0, 2.4, 'cofre')


def arremata(c, corpo, lisa, ang=32):
    """Depois dos cortes: devolve o brilho liso da lataria a cada pedaço e junta tudo de novo no carro."""
    for ob in [corpo] + c.peles:
        suaviza(ob, ang); lisa.aplica(ob)
    lat = [q for l in c.lados.values() for q in l]
    for ob in lat + c.cabine + ([c.dona] if c.dona else []):
        suaviza(ob, 40)
        if c.lisa:
            c.lisa.aplica(ob)
    c += [corpo] + lat + c.soltas
    for ob in c.corpo + c.soltas:
        if 'inteiro' in ob:
            del ob['inteiro']


def cadeias(ob, dentro=None, minimo=.12):
    """Linhas de borda: entre o que é `dentro` (materiais) e o resto, ou as bordas abertas. Devolve [(pontos, fecha)]."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    ms = [m.name for m in ob.data.materials]
    if dentro is None:
        es = [e for e in bm.edges if len(e.link_faces) == 1]
    else:
        q = lambda f: ms[f.material_index] in dentro
        es = [e for e in bm.edges if len(e.link_faces) == 2 and q(e.link_faces[0]) != q(e.link_faces[1])]
    liga = {}
    for e in es:
        for a, b in (e.verts, reversed(e.verts)):
            liga.setdefault(a.index, []).append(b.index)
    bm.verts.ensure_lookup_table(); P = {i: (bm.verts[i].co.x, bm.verts[i].co.z, -bm.verts[i].co.y) for i in liga}; bm.free()
    usadas, sai = set(), []
    pontas = [i for i, v in liga.items() if len(v) != 2] + list(liga)
    for i0 in pontas:
        for prox in liga[i0]:
            if (i0, prox) in usadas:
                continue
            c = [i0]; a, b = i0, prox
            while True:
                usadas.add((a, b)); usadas.add((b, a)); c.append(b)
                op = [j for j in liga[b] if (b, j) not in usadas]
                if not op or (b == i0):
                    break
                a, b = b, op[0]
            fecha = c[0] == c[-1]; pts = [P[i] for i in (c[:-1] if fecha else c)]
            comp = sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
            if comp > minimo:
                sai.append((pts, fecha))
    return sai


def resample(pts, passo, fecha=False, alisa=0):
    p = np.array(pts, 'd')
    for _ in range(alisa):
        if fecha:
            p = p * .5 + (np.roll(p, 1, 0) + np.roll(p, -1, 0)) * .25
        else:
            q = p.copy(); q[1:-1] = p[1:-1] * .5 + (p[:-2] + p[2:]) * .25; p = q
    if fecha:
        p = np.concatenate([p, p[:1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); L = d[-1]
    n = max(3 if fecha else 1, int(round(L / passo)))
    s = np.linspace(0, L, n + 1)
    r = np.stack([np.interp(s, d, p[:, k]) for k in range(p.shape[1])], 1)
    return [tuple(x) for x in (r[:-1] if fecha else r)]


def cordao(ob, r, mat, dentro=None, n=6, passo=.035, alisa=2, minimo=.12):
    """Fio (borracha, friso) em cima das bordas do objeto."""
    sai = []
    for pts, fecha in cadeias(ob, dentro, minimo):
        ps = resample(pts, passo, fecha, alisa)
        if len(ps) > 2:
            sai.append(tubo(ps, r, mat, n, fecha))
    return sai


def separa_vidro(ob, esp=.022, borracha=.009, mat='vidro', det=1, vedacao='vedacao'):
    """Tira o vidro da cabine, põe a borracha em volta e dá espessura ao que sobrou. Devolve (vidro, borrachas)."""
    v = separa(ob, {mat})
    b = cordao(v, borracha, vedacao, n=6 if det else 4, passo=.035 if det else .11)
    if det:
        casca(ob, esp)
    return v, b


def arvore(ob):
    return BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())


def vinco(alvo, pts, centro, u, v, larg=.008, mat='vao', folga=.0022, passo=.04, fecha=False, fundo=.45, longe=1.5):
    """Linha fina colada na lataria (vão de porta, friso). pts: linha 2D nos eixos u, v do jogo, vista de fora."""
    bvh = alvo if isinstance(alvo, BVHTree) else arvore(alvo)
    c, u, v = Vector(centro), Vector(u), Vector(v); n = u.cross(v).normalized()
    ps = []
    k = len(pts)
    for i in range(k if fecha else k - 1):
        a, b = np.array(pts[i], 'd'), np.array(pts[(i + 1) % k], 'd'); m = max(1, int(math.ceil(np.linalg.norm(b - a) / passo)))
        ps += [a + (b - a) * j / m for j in range(m)]
    if not fecha:
        ps.append(np.array(pts[-1], 'd'))
    N = len(ps); L = []
    for i, p in enumerate(ps):
        a = ps[(i - 1) % N] if fecha or i else p; b = ps[(i + 1) % N] if fecha or i < N - 1 else p
        t = b - a; t = t / max(np.linalg.norm(t), 1e-9); nn = np.array([-t[1], t[0]]); par_ = []
        for s in (1, -1):
            q = p + nn * s * larg / 2; w = c + u * q[0] + v * q[1]
            h = bvh.ray_cast(Vector(_p(w + n * longe)), Vector(_p(-n)), longe + fundo)
            par_.append(None if h[0] is None else h[0] + h[1] * folga)
        L.append(par_)
    vs, fs = [], []
    ind = {}
    def vi(i, s):
        if (i, s) not in ind:
            q = L[i][s]; ind[(i, s)] = len(vs); vs.append((q.x, q.z, -q.y))
        return ind[(i, s)]
    for i in range(N if fecha else N - 1):
        j = (i + 1) % N
        if None in L[i] or None in L[j] or (L[i][0] - L[j][0]).length > passo * 3.5:
            continue
        fs.append((vi(i, 0), vi(j, 0), vi(j, 1), vi(i, 1)))
    if not fs:
        return []
    ob = malha(vs, fs, mat)
    return [virada(ob, tuple(n))]


def dois(obs):
    """O mesmo dos dois lados do carro."""
    return [x for ob in lista(obs) for x in par(ob)]


# eixos de quem olha o carro de cada lado: (u, v)
LADO = ((0, 0, -1), (0, 1, 0))
CIMA = ((1, 0, 0), (0, 0, -1))           # pontos (x, -z): ver de_cima
FRENTE = ((1, 0, 0), (0, 1, 0))
TRAS = ((-1, 0, 0), (0, 1, 0))


def de_cima(cont):
    """Contorno (x, z) nos eixos de CIMA."""
    return [(x, -z) for x, z in cont]


def moldura(ob, mat, larg, borda):
    """Em volta de cada janela plana, uma coluna de `larg` metros; o miolo continua sendo vidro."""
    me = ob.data
    if borda not in [m.name for m in me.materials]:
        me.materials.append(_mat(borda))
    ms = [m.name for m in me.materials]; bm = bmesh.new(); bm.from_mesh(me); kv, kb = ms.index(mat), ms.index(borda)
    r = bmesh.ops.inset_individual(bm, faces=[f for f in bm.faces if f.material_index == kv], thickness=larg, depth=0, use_even_offset=True)
    for f in r['faces']:
        f.material_index = kb
    bm.to_mesh(me); bm.free()
    return ob


def bolinha(x, y, z, r, D):
    """Bola de futebol em miniatura: gomos pretos em volta dos 12 vértices do icosaedro."""
    n = 64 if D == 2 else 20 if D else 10
    ob = giro([(max(1e-5, math.sin(PI * k / n)) * r, -math.cos(PI * k / n) * r) for k in range(n + 1)], 'y', (0, 0, 0), 'branco', n * 2, tampa=False)
    f = (1 + 5 ** .5) / 2; V = [Vector(v).normalized() for a in (1, -1) for b in (f, -f) for v in ((0, a, b), (a, b, 0), (b, 0, a))]
    pinta(ob, lambda nn, c, m: max(Vector(c).normalized().dot(v) for v in V) > .925, 'preto')
    return [move(gira(suaviza(ob, 180), 'z', .4), x, y, z)]


# ---------------------------------------------------------------- letras

_FONTES = {}


def letras(t, tam, fonte=None, aperta=1.0, res=3):
    """Texto como desenho plano (pontos, faces) para usar com adesivo()."""
    cu = bpy.data.curves.new('t', 'FONT')
    if fonte:
        nome = '_f_' + fonte
        f = bpy.data.fonts.get(nome)
        if not f:
            f = bpy.data.fonts.load(os.path.join(FONTES, fonte + '.woff2')); f.name = nome
        cu.font = f
    cu.body = t; cu.size = tam; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = res; cu.space_character = aperta
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
    pts = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', pts); pts = pts.reshape(-1, 3)[:, :2]
    return pts, [tuple(p.vertices) for p in me.polygons]


def letras_em_volta(t, raio, tam, x, mat, meio=PI / 2, fonte=None, res=2):
    """Texto em arco na lateral do pneu (face +x). meio: ângulo do centro do texto."""
    pts, fs = letras(t, tam, fonte, 1.12, res)
    if not len(pts):
        return []
    y0 = (pts[:, 1].max() + pts[:, 1].min()) / 2
    a = meio + pts[:, 0] / raio; r = raio + pts[:, 1] - y0          # visto de +x, a direita é -z
    ob = malha([(x, math.sin(b) * q, math.cos(b) * q) for b, q in zip(a, r)], fs, mat)
    return [virada(ob, (1, 0, 0))]


# ---------------------------------------------------------------- rodas e freios (lado +x, face de fora em +x)

def raio_de_aro(r0, r1, w0, w1, e0, e1, x0, x1, mat, b=.004, entorta=0.0):
    """Um raio de roda: barra afinada do cubo à borda. w: largura, e: espessura, x: posição da face da frente."""
    v = []
    for q in (0, .5, 1):
        r = r0 + (r1 - r0) * q; w = w0 + (w1 - w0) * q; e = e0 + (e1 - e0) * q; x = x0 + (x1 - x0) * q ** 1.6; d = entorta * math.sin(PI * q * .5)
        v += [(x - e, r, d - w / 2), (x, r, d - w / 2 * .78), (x, r, d + w / 2 * .78), (x - e, r, d + w / 2)]
    f = [(0, 1, 2, 3), (11, 10, 9, 8)]
    for i in (0, 4):
        f += [(i + j, i + (j + 1) % 4, i + 4 + (j + 1) % 4, i + 4 + j) for j in range(4)]
    ob = malha(v, f, mat)
    if b:
        bisel(ob, b, 1, 25)
    return suaviza(ob, 30)


def pneu(r, larg, aro, tipo, D, letra=None, cor_letra='letra'):
    h = larg / 2; n = 48 if D else 32; obs = []
    if tipo in ('liso', 'rua'):
        per = [(aro * .985, -h * .80), (aro * 1.05, -h * .93), (aro + (r - aro) * .45, -h * 1.0), (r * .93, -h * .97), (r * .975, -h * .86), (r * .995, -h * .66)]
        sulcos = [(-.36, .05), (0, .055), (.36, .05)] if tipo == 'rua' and D else []
        for s, w in sulcos:
            per += [(r, h * s - larg * w * .5), (r - .016, h * s - larg * w * .36), (r - .016, h * s + larg * w * .36), (r, h * s + larg * w * .5)]
        per += [(r * .995, h * .66), (r * .975, h * .86), (r * .93, h * .97), (aro + (r - aro) * .45, h * 1.0), (aro * 1.05, h * .93), (aro * .985, h * .80)]
        obs.append(giro(per, 'x', (0, 0, 0), 'borracha', n, tampa=False))
        if tipo == 'rua' and D:                                              # frisos do ombro
            c = [caixa(s * h * .82, r * .982, 0, h * .26, .014, .012, 'interno', 0) for s in (1, -1)]
            obs += roda_copias(c, 44, 'x')
    else:                                                                    # terra e trator: cravos em volta
        g = {'terra': .055, 'trator': .10}[tipo] * (r / .46 if tipo == 'terra' else 1)
        rb = r - g * .55
        obs.append(giro([(aro * .985, -h * .80), (aro * 1.05, -h * .92), (aro + (rb - aro) * .5, -h), (rb * .95, -h * .95), (rb, -h * .72), (rb, h * .72), (rb * .95, h * .95), (aro + (rb - aro) * .5, h), (aro * 1.05, h * .92), (aro * .985, h * .80)],
                         'x', (0, 0, 0), 'borracha', n, tampa=False))
        if tipo == 'terra':
            m = 26 if D else 20
            for s, d in ((-1, 0), (1, .5)):
                a = [caixa(s * h * .30, rb + g * .38, 0, h * .46, g * 1.1, 2 * PI * r / m * .56, 'borracha', .006 if D else 0, 1, afina=(.86, .82)),
                     caixa(s * h * .84, rb + g * .10, 0, h * .40, g * 1.25, 2 * PI * r / m * .46, 'borracha', .006 if D else 0, 1, afina=(.9, .8))]
                gira(a[1:], 'x', PI / m)
                obs += roda_copias(a, m, 'x', ini=2 * PI * d / m)
        else:
            m = 16 if D else 13
            for s in (-1, 1):                                                # barras inclinadas, em "V"
                q = [(.02, -.62), (.02, -.10), (.55, .34), (1.02, .52), (1.04, .06), (.58, -.16)]
                pas = 2 * PI * r / m * .80
                v = []
                for alt, k in ((0, 1.0), (g * 1.12, .86)):
                    cx = sum(a for a, _ in q) / 6; cz = sum(b for _, b in q) / 6
                    for a, b in q:
                        xx = (cx + (a - cx) * k) * h; zz = (cz + (b - cz) * k) * pas; cai = max(0, xx / h - .72) * g * 2.2
                        v.append((s * xx, rb - g * .1 + alt - cai, zz))
                bar = malha(v, [tuple(range(6)), tuple(range(11, 5, -1))] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)], 'borracha')
                if D:
                    bisel(bar, .008, 1, 30)
                obs += roda_copias(suaviza(bar, 25), m, 'x', ini=0 if s > 0 else PI / m)
    if letra:
        rl = aro + (r - aro) * .50; tam = (r - aro) * .52
        for k in range(2):
            obs += letras_em_volta(letra, rl, tam, h * 1.002 + (.003 if D else .005), cor_letra, PI / 2 + PI * k, 'barlow-800', 2 if D else 1)
    return obs


def parafusos(m, raio, x, r, mat, D):
    return roda_copias(cilindro((x, raio, 0), r, r * 1.2, 'x', mat, 6 if D else 5), m, 'x')


def aro(rr, larg, estilo, D):
    """rr: raio do aro; a face de fora fica perto de +larg/2."""
    h = larg / 2; n = 40 if D else 26; o = []
    base = {'besouro': 'aro_branco', 'gatuno': 'aro_esc', 'flecha': 'aro_esc'}.get(estilo, 'aro')
    fundo = -h * .55
    borda = [(rr * .985, h * .80), (rr * 1.035, h * .92), (rr * 1.03, h * .985), (rr * .985, h * .97), (rr * .955, h * .88), (rr * .93, h * .55), (rr * .90, h * .20), (rr * .88, fundo)]
    o.append(giro(borda, 'x', (0, 0, 0), ['aro' if estilo == 'flecha' else base] * 5 + [base] * 2, n, tampa=False))
    o.append(giro([(rr * .88, fundo), (.03, fundo)], 'x', (0, 0, 0), 'interno', n, tampa=False))
    fr = h * .70
    if estilo == 'flecha':                                                  # dez raios finos em Y, porca central
        for s in (-1, 1):
            o += roda_copias(raio_de_aro(rr * .26, rr * .93, rr * .10, rr * .075, .035, .022, fr, h * .84, base, .004 if D else 0, s * rr * .13), 7 if D else 7, 'x', ini=s * .02)
        o += [giro([(rr * .30, fr - .05), (rr * .30, fr), (rr * .20, fr + .012), (rr * .13, fr + .05), (rr * .11, fr + .075), (.004, fr + .078)], 'x', (0, 0, 0), [base, base, 'pinca', 'pinca', 'cromo'], 18, tampa=False)]
    elif estilo == 'canhao':                                                # cinco raios largos de liga, borda funda
        o += roda_copias(raio_de_aro(rr * .20, rr * .94, rr * .34, rr * .26, .06, .04, h * .74, h * .52, base, .012 if D else .006), 5, 'x')
        if D:
            o += roda_copias(raio_de_aro(rr * .38, rr * .80, rr * .10, rr * .10, .01, .01, h * .715, h * .60, 'ferro', 0), 5, 'x')
            o += parafusos(5, rr * .235, h * .76, .016, 'aco', D)
        o += [giro([(rr * .33, h * .55), (rr * .33, h * .72), (rr * .29, h * .78), (rr * .15, h * .79), (rr * .13, h * .95), (rr * .10, h * 1.0), (.004, h * 1.02)], 'x', (0, 0, 0), [base, base, base, 'cromo', 'cromo', 'cromo'], 20, tampa=False)]
    elif estilo == 'besouro':                                               # chapa branca com furos e anel de parafusos
        o.append(giro([(rr * .93, h * .50), (rr * .80, h * .66), (rr * .56, h * .74), (rr * .46, h * .60), (rr * .30, h * .58), (rr * .28, h * .70), (.004, h * .74)], 'x', (0, 0, 0), [base] * 4 + ['cromo'] * 2, n, tampa=False))
        o += roda_copias(cilindro((h * .705, rr * .68, 0), rr * .085, .03, 'x', 'interno', 12 if D else 8), 10, 'x')
        o.append(giro([(rr * .93, h * .88), (rr * .93, h * 1.02), (rr * 1.02, h * 1.02), (rr * 1.02, h * .88)], 'x', (0, 0, 0), 'friso', n, tampa=False))
        o += parafusos(16 if D else 8, rr * .975, h * 1.03, .011, 'aco', D) + parafusos(5, rr * .38, h * .62, .016, 'aco', D)
    elif estilo == 'gatuno':                                                # disco de lâminas com anel aceso
        for k in range(1):
            pas = raio_de_aro(rr * .30, rr * .92, rr * .22, rr * .36, .018, .014, h * .80, h * .72, base, .004 if D else 0, rr * .22)
            o += roda_copias(pas, 11, 'x')
        o.append(giro([(rr * .955, h * .885), (rr * .93, h * .90), (rr * .905, h * .885)], 'x', (0, 0, 0), 'luz', n, tampa=False))
        o += [giro([(rr * .34, h * .5), (rr * .34, h * .80), (rr * .27, h * .88), (.004, h * .90)], 'x', (0, 0, 0), base, 20, tampa=False)]
        o += [giro([(rr * .20, h * .895), (rr * .17, h * .905), (rr * .14, h * .895)], 'x', (0, 0, 0), 'luz', 20, tampa=False)]
    elif estilo == 'brutus':                                                # aço fundo com oito furos e cubo planetário
        o.append(giro([(rr * .90, h * .10), (rr * .74, h * .26), (rr * .52, h * .30), (rr * .44, h * .46), (rr * .40, h * .46)], 'x', (0, 0, 0), base, n, tampa=False))
        o += roda_copias(cilindro((h * .255, rr * .66, 0), rr * .10, .06, 'x', 'interno', 14 if D else 8), 8, 'x')
        o += [giro([(rr * .40, h * .30), (rr * .40, h * .70), (rr * .36, h * .78), (rr * .20, h * .80), (rr * .18, h * .92), (.004, h * .95)], 'x', (0, 0, 0), ['friso', 'friso', 'friso', 'cromo', 'cromo'], 24, tampa=False)]
        o += parafusos(10 if D else 6, rr * .47, h * .48, .022, 'cromo', D) + parafusos(8, rr * .28, h * .81, .016, 'aco', D)
        if D:
            o += parafusos(20, rr * .975, h * .97, .014, 'aco', D)
    elif estilo == 'foguete':                                               # raios de arame cruzados e porca de borboleta
        m = 20 if D else 10
        for s in (-1, 1):
            for k in range(m):
                a, b = 2 * PI * k / m, 2 * PI * k / m + s * .42
                o.append(tubo([(h * .62 if s > 0 else h * .36, math.cos(a) * rr * .20, math.sin(a) * rr * .20), (h * (.55 if s > 0 else .30), math.cos(b) * rr * .92, math.sin(b) * rr * .92)], .0062 if D else .009, base, 5 if D else 4))
        o += [giro([(rr * .22, h * .20), (rr * .22, h * .66), (rr * .16, h * .74), (rr * .13, h * .92), (.004, h * .97)], 'x', (0, 0, 0), 'cromo', 18, tampa=False)]
        o += roda_copias(caixa(h * .93, rr * .13, 0, .03, rr * .22, .035, 'cromo', .008, 1), 2, 'x')
    return o


def freio(rr, larg, D, cor='pinca'):
    """Disco ventilado e pinça (parados: vão no corpo do carro)."""
    if not D:
        return []
    x = -larg * .06
    o = [giro([(rr * .80, x - .016), (rr * .80, x + .016), (rr * .42, x + .016), (rr * .42, x + .05), (rr * .10, x + .05)], 'x', (0, 0, 0), ['disco', 'disco', 'ferro', 'ferro'], 32, tampa=False)]
    o += roda_copias(cilindro((x + .0165, rr * .62, 0), .008, .004, 'x', 'interno', 6), 22, 'x')
    c = caixa(x, rr * .66, 0, .10, rr * .34, rr * .62, cor, .02, 2, afina=(1, .82))
    return o + lista(gira(c, 'x', -PI * .62))


# ---------------------------------------------------------------- interior

def banco(x, y, z, D, e=1.0, cor='banco'):
    """Banco concha; y é o assoalho."""
    q = lambda *a, **k: caixa(*a, **k)
    b = .05 if D else .03; s = 2 if D else 1
    o = [q(x, y + .13 * e, z + .02, .46 * e, .15 * e, .50 * e, cor, b, s), q(x, y + .47 * e, z - .25 * e, .44 * e, .62 * e, .13 * e, cor, b, s, afina=(.86, 1), inclina=-.13 * e)]
    if D:
        for k in (1, -1):
            o += [q(x + k * .21 * e, y + .20 * e, z + .02, .09 * e, .17 * e, .46 * e, cor, .035, 2), q(x + k * .20 * e, y + .44 * e, z - .21 * e, .09 * e, .44 * e, .17 * e, cor, .035, 2, inclina=-.09 * e)]
            o += [tubo([(x + k * .095 * e, y + .79 * e, z - .33 * e), (x + k * .085 * e, y + .55 * e, z - .175 * e), (x + k * .06 * e, y + .26 * e, z - .10 * e)], .018, 'costura', 5, achata=.35)]
        o += [q(x, y + .84 * e, z - .37 * e, .25 * e, .16 * e, .10 * e, cor, .04, 2)]
    return o


def volante(x, y, z, D, r=.15, incl=.42):
    """Volante com o eixo inclinado para trás."""
    n = 20 if D else 10
    o = [tubo([(x + math.cos(2 * PI * k / n) * r, y + math.sin(2 * PI * k / n) * r, z) for k in range(n)], .017, 'preto', 6 if D else 4, True)]
    if D:
        o += [tubo([(x + math.cos(a) * r, y + math.sin(a) * r, z), (x, y, z + .025)], .011, 'aco', 5) for a in (PI * .08, PI * .92, PI * 1.5)]
        o += [cilindro((x, y, z + .02), .035, .03, 'z', 'costura', 12)]
    o += [tubo([(x, y, z + .02), (x, y, z + .34)], .02, 'preto', 6)]
    return gira(o, 'x', incl, (x, y, z))


def painel(x, y, z, larg, D, mostr=(0,)):
    """Painel com mostradores acesos virados para trás. mostr: posições em x, em volta do motorista."""
    o = [caixa(0, y, z, larg, .17, .24, 'forro', .04, 2, afina=(.96, .7), inclina=.03)]
    if D:
        for m in mostr:
            o += [cilindro((x + m, y + .035, z - .118), .048, .02, 'z', 'preto', 16, b=.004), cilindro((x + m, y + .035, z - .130), .037, .004, 'z', 'mostrador', 16)]
            o += [caixa(x + m + .008, y + .045, z - .133, .006, .034, .002, 'lanterna')]
    return o


def piloto(x, y, z, D, e=1.0, mao=(.13, .47, .40), faixa='branco'):
    """Piloto sentado; y é o assoalho, z o meio do assento. mao: onde segura o volante, a partir do quadril."""
    n = 18 if D else 10
    P = lambda a, b, c: (x + a * e, y + b * e, z + c * e)
    o = []
    # tronco
    t = [(.10, .22, .02), (.165, .34, -.02), (.19, .50, -.05), (.17, .60, -.08), (.075, .665, -.10)]
    v, f = [], []
    k = 12 if D else 8
    for r, h, dz in t:
        for i in range(k):
            a = 2 * PI * i / k
            v.append(P(math.cos(a) * r, h, dz + math.sin(a) * r * .62))
    for j in range(len(t) - 1):
        f += [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for i in range(k)]
    f += [tuple(range(k)), tuple(range((len(t) - 1) * k, len(t) * k))]
    o.append(suaviza(malha(v, f, 'macacao'), 60))
    # capacete, viseira e faixa
    hc = (0, .80, -.075); R = .132
    per = [(.004, -.118), (.085, -.112), (.112, -.06), (.130, .0), (.118, .062), (.080, .105), (.004, .124)]
    cap = giro(per, 'y', (0, 0, 0), 'capacete', n * (2 if D else 1), tampa=False)
    amplia(cap, (1, 1.05, 1.14)); amplia(cap, e); move(cap, x + hc[0] * e, y + hc[1] * e, z + hc[2] * e); o.append(cap)
    vis = giro([(.1235, -.034), (.137, -.012), (.1375, .022), (.127, .05)], 'y', (0, 0, 0), 'viseira', 14 if D else 8, tampa=False, ini=PI * .5 - 1.12, fim=PI * .5 + 1.12)
    amplia(vis, (1, 1.05, 1.16)); amplia(vis, e); move(vis, x + hc[0] * e, y + hc[1] * e, z + hc[2] * e); o.append(vis)
    if D:
        fx = [(math.cos(a) * .1405 * 1.14 * .985, math.sin(a) * .1255 * 1.05) for a in np.linspace(.62, PI - .15, 14)]
        vv = [(s * .024, b, c) for c, b in fx for s in (1, -1)]
        q = malha(vv, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(fx) - 1)], faixa); virada(q, (0, 1, 0))
        amplia(q, e); move(q, x + hc[0] * e, y + hc[1] * e, z + hc[2] * e); o.append(q)
    # braços e pernas
    for s in (1, -1):
        ps = [P(s * .175, .575, -.07), P(s * .245, .40, .08), P(s * mao[0], mao[1], mao[2])]
        o += [tubo(ps, .048 * e, 'macacao_time' if D else 'macacao', 8 if D else 5), cilindro(ps[2], .045 * e, .07 * e, 'z', 'luva', 8 if D else 5, b=.012 * e if D else 0)]
        if D:
            o += [tubo([P(s * .09, .22, .05), P(s * .11, .33, .38), P(s * .10, .10, .72)], .062 * e, 'macacao', 8)]
    return o


def farol(x, y, z, r, D, aro_=.0, prof=.09, mat='cromo'):
    """Farol redondo virado para a frente: refletor fundo, lâmpada acesa e lente de vidro à parte. Devolve (partes, lente)."""
    n = 28 if D else 16
    o = [giro([(r * 1.16, -prof * .4), (r * 1.18, .0), (r * 1.10, r * .16), (r * .99, r * .10), (r * .97, 0)] if D else [(r * 1.17, -prof * .3), (r * 1.12, r * .14), (r * .97, 0)], 'z', (x, y, z), mat, n, tampa=False)]
    if D:
        o += [virada(giro([(r * .97, 0), (r * .80, -prof * .55), (r * .42, -prof * .95), (.004, -prof)], 'z', (x, y, z), 'refletor', n, tampa=False), (0, 0, 1))]
        o += [giro([(r * .26, -prof * .95), (r * .27, -prof * .30), (r * .16, -prof * .05), (.003, 0)], 'z', (x, y, z), ['cromo', 'farol', 'farol'], 14, tampa=False)]
    else:
        o += [virada(giro([(r * .97, 0), (r * .62, -prof * .75), (.004, -prof)], 'z', (x, y, z), 'refletor', n, tampa=False), (0, 0, 1)), giro([(r * .34, -prof * .9), (r * .34, -prof * .25), (.004, 0)], 'z', (x, y, z), 'farol', 8, tampa=False)]
        return o, [giro([(r * .985, r * .06), (r * .60, r * .20), (.004, r * .26)], 'z', (x, y, z), 'vidro', n, tampa=False)]
    lente = giro([(r * .985, r * .06), (r * .80, r * .17), (r * .45, r * .245), (.004, r * .27)], 'z', (x, y, z), 'vidro', n, tampa=False)
    return o, [lente]


def macaneta(x, y, z, D, comp=.17, mat='cromo'):
    if not D:
        return []
    return [caixa(x, y, z, .02, .05, comp * 1.15, 'interno', .008, 1), tubo([(x + .006, y + .004, z + comp / 2), (x + .034, y + .006, z + comp * .36), (x + .034, y + .006, z - comp * .36), (x + .006, y + .004, z - comp / 2)], .0115, mat, 6)]


def retrovisor(x, y, z, D, larg=.17, alt=.10, haste=((-.10, -.08, .02),), mat='pintura'):
    """Espelho do lado +x; a haste sai do ponto (x + haste) até ele."""
    o = [caixa(x, y, z, larg, alt, .10, mat, .035 if D else .02, 3 if D else 1, afina=(.94, .8))]
    o += [caixa(x, y, z - .052, larg * .84, alt * .74, .006, 'refletor', .002 if D else 0, 1)]
    for hx, hy, hz in haste:
        o += [tubo([(x + hx, y + hy, z + hz), (x + hx * .25, y + hy * .25, z + hz * .4)], .013, 'preto', 6)]
    return o


def mola(a, b, r, fio, voltas, mat, D):
    """Mola helicoidal entre dois pontos."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length; d.normalize(); u = d.orthogonal().normalized(); w = d.cross(u); n = int(voltas * (12 if D else 7))
    return tubo([tuple(a + d * L * i / n + (u * math.cos(2 * PI * voltas * i / n) + w * math.sin(2 * PI * voltas * i / n)) * r) for i in range(n + 1)], fio, mat, 6 if D else 4)


def grelha(x0, x1, y0, y1, z, nx, ny, fio, mat):
    """Tela de arame reta (grade), no plano xy."""
    o = []
    for i in range(nx):
        x = x0 + (x1 - x0) * (i + .5) / nx; o.append(caixa(x, (y0 + y1) / 2, z, fio, y1 - y0, fio, mat))
    for j in range(ny):
        y = y0 + (y1 - y0) * (j + .5) / ny; o.append(caixa((x0 + x1) / 2, y, z, x1 - x0, fio, fio, mat))
    return o


# ---------------------------------------------------------------- exportação

def malha_de(obs):
    return solda(coleta(obs))
