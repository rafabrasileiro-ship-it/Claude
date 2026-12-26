# Kit de modelagem do Autobol: formas básicas, chapas por "linhas-guia", sombra de contato e exportação.
# Roda com o Blender como módulo do Python:  pip install bpy numpy  →  python arte/carros.py
#
# Todas as medidas são nas coordenadas do jogo: x para o lado, y para cima, z para a frente do carro (metros).

import json
import math
import struct

import bpy  # antes de bmesh e mathutils, que vêm dentro dele
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from empacota import empacota

PI = math.pi

# ---------------------------------------------------------------- materiais
# nome: (cor sRGB, metal, rugosidade, brilho próprio, pintura do time, verniz, grupo que o jogo pode recolorir)
MATERIAIS = {}
VAOS = {'cofre', 'forro'}                                       # forro do cofre do motor e das tampas: só aparece quando elas abrem


def material(nome, cor, metal=0.0, rug=0.5, brilho=0.0, time=0.0, verniz=0.0, grupo=0):
    MATERIAIS[nome] = (cor, metal, rug, brilho, time, verniz, grupo)
    return nome


def limpa():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _p(v):
    """jogo (x, y, z) -> Blender (x, -z, y)"""
    return (v[0], -v[2], v[1])


def _mat(nome):
    if nome not in MATERIAIS:
        raise KeyError('material desconhecido: ' + nome)
    m = bpy.data.materials.get(nome)
    return m or bpy.data.materials.new(nome)


def malha(verts, faces, mats, idx=None, nome='peca', suave=True):
    """Cria um objeto. mats: nome ou lista; idx: índice do material de cada face."""
    me = bpy.data.meshes.new(nome)
    me.from_pydata([_p(v) for v in verts], [], faces)
    if isinstance(mats, str):
        mats = [mats]
    for m in mats:
        me.materials.append(_mat(m))
    if idx is not None:
        me.polygons.foreach_set('material_index', idx)
    me.polygons.foreach_set('use_smooth', [suave] * len(me.polygons))
    me.validate()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(ob)
    arruma_normais(ob)
    return ob


def arruma_normais(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def para_fora(ob):
    """Em superfície aberta o Blender pode escolher o lado errado: garante que as faces olhem para longe do meio da peça."""
    me = ob.data
    meio = sum((v.co for v in me.vertices), Vector()) / max(1, len(me.vertices))
    if sum(f.normal.dot(f.center - meio) * f.area for f in me.polygons) < 0:
        me.flip_normals()
    return ob


def aplica(ob, tipo, **kw):
    m = ob.modifiers.new('m', tipo)
    for k, v in kw.items():
        setattr(m, k, v)
    dg = bpy.context.evaluated_depsgraph_get()
    nova = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.remove(m)
    velha = ob.data
    ob.data = nova
    bpy.data.meshes.remove(velha)
    return ob


def bisel(ob, larg=0.03, segs=2, angulo=30, material=-1):
    return aplica(ob, 'BEVEL', width=larg, segments=segs, limit_method='ANGLE', angle_limit=math.radians(angulo),
                  material=material, use_clamp_overlap=True, harden_normals=False)


def subdivide(ob, n=1):
    return aplica(ob, 'SUBSURF', levels=n, render_levels=n)


def booleana(ob, ferramenta, op='DIFFERENCE', apaga=True):
    aplica(ob, 'BOOLEAN', object=ferramenta, operation=op, solver='EXACT', material_mode='TRANSFER')
    if apaga:
        bpy.data.objects.remove(ferramenta)
    return ob


def suaviza(ob, angulo=35):
    """Sombreado liso com quinas vivas acima do ângulo."""
    me = ob.data
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    bm = bmesh.new()
    bm.from_mesh(me)
    lim = math.radians(angulo)
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < lim and \
            (e.link_faces[0].material_index == e.link_faces[1].material_index or e.calc_face_angle(0) < lim * 0.6)
    bm.to_mesh(me)
    bm.free()
    return ob


# ---------------------------------------------------------------- formas

def caixa(cx, cy, cz, lx, ly, lz, mat, b=0.0, segs=2, afina=(1, 1), inclina=0.0):
    """Caixa centrada; afina = escala (x, z) do topo; inclina = topo desloca em z."""
    v = []
    for sy in (-1, 1):
        for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            fx, fz = (afina if sy > 0 else (1, 1))
            v.append((cx + sx * lx / 2 * fx, cy + sy * ly / 2, cz + sz * lz / 2 * fz + (inclina if sy > 0 else 0)))
    f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    ob = malha(v, f, mat)
    if b > 0:
        bisel(ob, b, segs)
    return suaviza(ob)


def giro(perfil, eixo, centro, mat, n=24, tampa=True, ini=0.0, fim=2 * PI):
    """Sólido de revolução. perfil: [(raio, ao longo do eixo)]; mat: nome ou lista por trecho do perfil."""
    volta = abs(fim - ini - 2 * PI) < 1e-6
    k = n if volta else n + 1
    v, f, idx = [], [], []
    mats = mat if isinstance(mat, list) else [mat] * (len(perfil) - 1)
    nomes = list(dict.fromkeys(mats))
    for r, a in perfil:
        for i in range(k):
            t = ini + (fim - ini) * i / n
            c, s = math.cos(t) * r, math.sin(t) * r
            p = {'x': (a, c, s), 'y': (c, a, s), 'z': (c, s, a)}[eixo]
            v.append((p[0] + centro[0], p[1] + centro[1], p[2] + centro[2]))
    for j in range(len(perfil) - 1):
        for i in range(n):
            a, b = j * k + i, j * k + (i + 1) % k
            f.append((a, b, b + k, a + k))
            idx.append(nomes.index(mats[j]))
    if tampa and volta:
        if perfil[0][0] > 1e-4:
            f.append(tuple(range(k))); idx.append(nomes.index(mats[0]))
        if perfil[-1][0] > 1e-4:
            f.append(tuple(range((len(perfil) - 1) * k, len(perfil) * k))); idx.append(nomes.index(mats[-1]))
    ob = malha(v, f, nomes, idx)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()
    return suaviza(ob, 40)


def cilindro(centro, r, comp, eixo, mat, n=20, r2=None, b=0.0):
    h = comp / 2
    r2 = r if r2 is None else r2
    per = [(r, -h), (r2, h)] if b <= 0 else [(r - b, -h), (r, -h + b), (r2, h - b), (r2 - b, h)]
    return giro(per, eixo, centro, mat, n)


def tubo(pontos, r, mat, n=8, fecha=False, achata=1.0):
    """Tubo ao longo de uma linha de pontos."""
    ps = [Vector(p) for p in pontos]
    k = len(ps)
    v, f = [], []
    cima = Vector((0, 1, 0))
    for i, p in enumerate(ps):
        a = ps[(i - 1) % k] if fecha or i > 0 else ps[i]
        b = ps[(i + 1) % k] if fecha or i < k - 1 else ps[i]
        d = (b - a).normalized()
        lado = d.cross(cima)
        if lado.length < 1e-3:
            lado = d.cross(Vector((0, 0, 1)))
        lado.normalize()
        up = lado.cross(d).normalized()
        for j in range(n):
            t = 2 * PI * j / n
            v.append(tuple(p + lado * math.cos(t) * r + up * math.sin(t) * r * achata))
    for i in range(k if fecha else k - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            c, d = ((i + 1) % k) * n + (j + 1) % n, ((i + 1) % k) * n + j
            f.append((a, b, c, d))
    if not fecha:
        f.append(tuple(range(n))); f.append(tuple(range((k - 1) * n, k * n)))
    return suaviza(malha(v, f, mat), 50)


def curva(chaves, x):
    """Interpola [(posição, valor)] com curva suave que não passa do ponto (Hermite monotônica)."""
    ks = sorted(chaves)
    if x <= ks[0][0]:
        return ks[0][1]
    if x >= ks[-1][0]:
        return ks[-1][1]
    n = len(ks)
    d = [(ks[i + 1][1] - ks[i][1]) / (ks[i + 1][0] - ks[i][0]) for i in range(n - 1)]
    m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]
    for i in range(n - 1):
        if ks[i][0] <= x <= ks[i + 1][0]:
            h = ks[i + 1][0] - ks[i][0]
            t = (x - ks[i][0]) / h
            return ((1 + 2 * t) * (1 - t) ** 2 * ks[i][1] + t * (1 - t) ** 2 * h * m[i]
                    + t * t * (3 - 2 * t) * ks[i + 1][1] + t * t * (t - 1) * h * m[i + 1])


def chapa(secoes, mats, escolhe=None, sub=2, vincos=(), vincos_z=(), tampas=True):
    """Lataria por seções. secoes: [(z, [(x, y), ...])], meia seção de baixo (centro) para cima (centro), x >= 0.
    escolhe(i, j) -> índice do material da face entre as seções i/i+1 e os pontos j/j+1.
    vincos: {j: força} para linhas ao longo do carro; vincos_z: {i: força} para seções inteiras."""
    m = len(secoes[0][1])
    v, f, idx = [], [], []
    anel = []                                    # índices dos pontos da volta completa em cada seção
    for z, pts in secoes:
        linha = {}
        for j, (x, y) in enumerate(pts):
            if x < 1e-6:
                linha[(j, 1)] = linha[(j, -1)] = len(v); v.append((0, y, z))
            else:
                linha[(j, 1)] = len(v); v.append((x, y, z))
                linha[(j, -1)] = len(v); v.append((-x, y, z))
        anel.append(linha)
    for i in range(len(secoes) - 1):
        for j in range(m - 1):
            for s in (1, -1):
                q = [anel[i][(j, s)], anel[i][(j + 1, s)], anel[i + 1][(j + 1, s)], anel[i + 1][(j, s)]]
                if s < 0:
                    q.reverse()
                q = list(dict.fromkeys(q))
                if len(q) > 2:
                    f.append(tuple(q)); idx.append(escolhe(i, j) if escolhe else 0)
    if tampas:
        for i in (0, len(secoes) - 1):
            for j in range(m - 1):
                q = list(dict.fromkeys([anel[i][(j, 1)], anel[i][(j + 1, 1)], anel[i][(j + 1, -1)], anel[i][(j, -1)]]))
                if len(q) > 2:
                    f.append(tuple(q)); idx.append(escolhe(-1 if i == 0 else len(secoes), j) if escolhe else 0)
    ob = para_fora(malha(v, f, mats, idx))
    if sub:
        vj, vz = dict(vincos), dict(vincos_z)
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bm.verts.ensure_lookup_table()
        cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
        par = {}
        for i in range(len(secoes)):
            for j in range(m):
                for s in (1, -1):
                    par[anel[i][(j, s)]] = (i, j)
        for e in bm.edges:
            (i0, j0), (i1, j1) = par[e.verts[0].index], par[e.verts[1].index]
            if j0 == j1 and i0 != i1 and j0 in vj:
                e[cl] = vj[j0]
            if i0 == i1 and i0 in vz:
                e[cl] = max(e[cl], vz[i0])
        bm.to_mesh(ob.data); bm.free()
        subdivide(ob, sub)
    return ob


def chapa_guias(guias, zs, mats, escolhe=None, sub=2, vincos=(), vincos_z=()):
    """Lataria definida por linhas-guia ao longo do carro, como num desenho de projeto:
    yb fundo, ws soleira, wm meia largura máxima, ym altura dela, wt borda do capô, yt altura dela, yc centro do capô."""
    secs = []
    for z in zs:
        g = {k: curva(c, z) for k, c in guias.items()}
        ys = g.get('ys', g['yb'] + 0.07)
        secs.append((z, [(0, g['yb']), (g['ws'] * 0.9, g['yb']), (g['ws'], ys), (g['wm'], g['ym']), (g['wt'], g['yt']),
                         (g['wt'] * 0.55, g['yc'] - (g['yc'] - g['yt']) * 0.22), (0, g['yc'])]))
    return chapa(secs, mats, escolhe, sub, vincos, vincos_z)


def cabine(base, topo, mats=('vidro', 'pintura'), b=0.07, segs=2, teto=True, bojo=0.0):
    """Cabine em tronco de pirâmide: faces de vidro, colunas e teto pintados.
    base/topo: (z traseira, z dianteira, meia largura trás, meia largura frente, y trás, y frente)."""
    def anel(q):
        zt, zf, wt, wf, yt, yf = q
        return [(-wt, yt, zt), (wt, yt, zt), (wf, yf, zf), (-wf, yf, zf)]
    v = anel(base) + anel(topo)
    f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
    ob = malha(v, f, list(mats), [0, 0, 0, 0, 1 if teto else 0])
    bisel(ob, b, segs, 5, material=1)
    return suaviza(ob, 32)


def para_lamas(cx, cy, cz, r, larg, mat, a0=-12, a1=192, esp=0.09, n=16, lado=1):
    """Aba de para-lama em arco sobre a roda (do lado de fora)."""
    v, f = [], []
    for i in range(n + 1):
        t = math.radians(a0 + (a1 - a0) * i / n)
        c, s = math.cos(t), math.sin(t)
        for rr, x in ((r, 0), (r, larg), (r + esp * 0.55, larg), (r + esp, larg * 0.55), (r + esp, 0)):
            v.append((cx + lado * x, cy + s * rr, cz + c * rr))
    for i in range(n):
        for j in range(5):
            a, b = i * 5 + j, i * 5 + (j + 1) % 5
            f.append((a, b, b + 5, a + 5))
    f.append(tuple(range(5))); f.append(tuple(range(n * 5, n * 5 + 5)))
    return suaviza(malha(v, f, mat), 40)


def espelha(ob):
    """Cópia do outro lado (x -> -x)."""
    me = ob.data.copy()
    n = len(me.vertices)
    co = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', co)
    co[0::3] *= -1
    me.vertices.foreach_set('co', co)
    me.flip_normals()
    o2 = bpy.data.objects.new(ob.name + '_e', me)
    bpy.context.scene.collection.objects.link(o2)
    return o2


def virada(ob, para):
    """Garante que uma superfície aberta fique de frente para a direção dada."""
    me = ob.data
    d = Vector(_p(para))
    if sum((f.normal.dot(d) * f.area for f in me.polygons), 0) < 0:
        me.flip_normals()
    return ob


def par(ob):
    return [ob, espelha(ob)]


def texto(t, tam, mat, pos, normal='x', gira=0.0, fundo=None):
    """Letras/números achatados, colados na lataria com 'cola'."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = t; cu.size = tam; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 3
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    pts = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', pts)
    pts = pts.reshape(-1, 3)
    faces = [tuple(p.vertices) for p in me.polygons]
    return pts[:, :2], faces


def adesivo(alvo, pts, faces, centro, u, v, mat, folga=0.012, corta=0.12):
    """Projeta um desenho plano (pontos 2D) sobre a lataria. u, v: eixos do desenho no espaço do jogo."""
    bm = bmesh.new()
    vs = [bm.verts.new((p[0], p[1], 0)) for p in pts]
    for f in faces:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(4):                            # refina para acompanhar as curvas
        longas = [e for e in bm.edges if e.calc_length() > corta]
        if not longas:
            break
        bmesh.ops.subdivide_edges(bm, edges=longas, cuts=1)
        bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    c, u, v = Vector(centro), Vector(u), Vector(v)
    n = u.cross(v).normalized()
    bvh = BVHTree.FromObject(alvo, bpy.context.evaluated_depsgraph_get()) if not isinstance(alvo, BVHTree) else alvo
    verts, fora = [], set()
    for p in bm.verts:
        w = c + u * p.co.x + v * p.co.y
        o, d = Vector(_p(w + n * 1.5)), Vector(_p(-n))
        hit = bvh.ray_cast(o, d, 3.0)
        if hit[0] is None:
            fora.add(p.index)                     # passou da lataria: esse pedaço não existe
        q = hit[0] + hit[1] * folga if hit[0] is not None else Vector(_p(w))
        verts.append((q.x, q.z, -q.y))
    fs = [tuple(x.index for x in f.verts) for f in bm.faces if not any(x.index in fora for x in f.verts)]
    bm.free()
    return malha(verts, fs, mat)


def disco(r, n=28):
    return [(math.cos(2 * PI * i / n) * r, math.sin(2 * PI * i / n) * r) for i in range(n)], [tuple(range(n))]


# ---------------------------------------------------------------- junta, sombra de contato, exporta

def srgb(c):
    if isinstance(c, str):
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return c


def coleta(obs, uv=False):
    """Triangula e junta objetos num dicionário de vetores (um vértice por canto de face diferente)."""
    P, N, C, M, X, U = [], [], [], [], [], []
    for ob in obs:
        me = ob.data
        me.calc_loop_triangles()
        nl = len(me.loops)
        co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        no = np.empty(nl * 3, 'f'); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
        lv = np.empty(nl, 'i'); me.loops.foreach_get('vertex_index', lv)
        nt = len(me.loop_triangles)
        tl = np.empty(nt * 3, 'i'); me.loop_triangles.foreach_get('loops', tl)
        tm = np.empty(nt, 'i'); me.loop_triangles.foreach_get('material_index', tm); tm = np.repeat(tm, 3)
        p = co[lv[tl]]; n = no[tl]
        P.append(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)); N.append(np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1))
        cs, ms, xs = [], [], []; peca, vao = ob.get('peca', 0) / 255, ob.get('vao', 0)   # peça da física e lugar escondido por uma tampa (ver kit_carro.py)
        for m in me.materials:
            cor, metal, rug, bri, tim, ver, gru = MATERIAIS[m.name]
            cs.append(srgb(cor)); ms.append((metal, rug, bri, tim)); xs.append((ver, gru / 255, peca, vao or m.name in VAOS))
        C.append(np.array(cs, 'f')[tm]); M.append(np.array(ms, 'f')[tm]); X.append(np.array(xs, 'f')[tm])
        if uv:
            U.append(np.zeros((len(tl), 2), 'f'))
    d = dict(pos=np.concatenate(P), nor=np.concatenate(N), cor=np.concatenate(C), pbr=np.concatenate(M), ext=np.concatenate(X))
    if uv:
        d['uv'] = np.concatenate(U)
    return d


def solda(d, casas=(4, 2, 2, 2, 3, 4)):
    """Une cantos iguais e devolve vetores + índice."""
    casas = [c for k, c in zip(('pos', 'nor', 'cor', 'pbr', 'ext', 'uv'), casas) if k in d]
    ks = [k for k in ('pos', 'nor', 'cor', 'pbr', 'ext', 'uv') if k in d]
    chave = np.concatenate([np.round(d[k], c) for k, c in zip(ks, casas)], 1)
    _, prim, inv = np.unique(chave, axis=0, return_index=True, return_inverse=True)
    r = {k: d[k][prim] for k in ks}
    idx = inv.reshape(-1).astype('u4')
    t = idx.reshape(-1, 3)
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    r['idx'] = t.reshape(-1)
    return r


def oclusao(d, obstaculos, raios=72, alcance=1.6, chao=True, forca=1.0, semente=3):
    """Sombra de contato por vértice: quanto do céu cada ponto enxerga."""
    rng = np.random.default_rng(semente)
    tri = [o['pos'].reshape(-1, 3) if 'idx' not in o else o['pos'][o['idx']] for o in obstaculos]
    pts = np.concatenate(tri)
    faces = np.arange(len(pts)).reshape(-1, 3)
    bvh = BVHTree.FromPolygons([tuple(p) for p in pts], [tuple(f) for f in faces])
    u, w = rng.random(raios), rng.random(raios)
    r, th = np.sqrt(u), 2 * PI * w
    base = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - u)], 1)
    ao = np.ones(len(d['pos']), 'f')
    for i, (p, n) in enumerate(zip(d['pos'], d['nor'])):
        n = Vector(n)
        if n.length < 0.1:
            continue
        n.normalize()
        t = n.orthogonal().normalized()
        b = n.cross(t)
        o = Vector(p) + n * 0.012
        soma = 0.0
        for q in base:
            dr = t * q[0] + b * q[1] + n * q[2]
            h = bvh.ray_cast(o, dr, alcance)
            if h[0] is not None:
                soma += (h[3] / alcance) ** 0.6 * 0.9
            elif chao and dr.y < -0.02 and o.y / -dr.y < alcance:
                soma += 0.35 + 0.65 * min(1, o.y / -dr.y / alcance)
            else:
                soma += 1
        ao[i] = 1 - (1 - soma / raios) * forca
    return ao


def escondido(d, obstaculos, raios=40, alcance=3.0, semente=5):
    """De 0 a 1 por vértice: 1 = lugar que não se vê de fora (forro, bancos, cofre). Com a lataria amassada, o jogo desenha isso sempre atrás da chapa."""
    rng = np.random.default_rng(semente); tri = [o['pos'].reshape(-1, 3) if 'idx' not in o else o['pos'][o['idx']] for o in obstaculos]; pts = np.concatenate(tri)
    bvh = BVHTree.FromPolygons([tuple(p) for p in pts], [tuple(f) for f in np.arange(len(pts)).reshape(-1, 3)]); u, w = rng.random(raios), rng.random(raios); r, th = np.sqrt(u), 2 * PI * w; base = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - u)], 1); s = np.zeros(len(d['pos']), 'f')
    for i, (p, n) in enumerate(zip(d['pos'], d['nor'])):
        n = Vector(n)
        if n.length < .1:
            continue
        n.normalize(); t = n.orthogonal().normalized(); b = n.cross(t); o = Vector(p) + n * .012; s[i] = sum(bvh.ray_cast(o, t * q[0] + b * q[1] + n * q[2], alcance)[0] is None for q in base) / raios
    q = np.clip((s - .10) / .22, 0, 1); return 1 - q * q * (3 - 2 * q)


class Glb:
    """Junta as peças de um modelo com vetores compactos (KHR_mesh_quantization). Grava .json para o jogo ou .glb para abrir em outros programas."""

    def __init__(self):
        self.bin = bytearray(); self.bv = []; self.acc = []; self.meshes = []; self.nodes = []

    def _acc(self, dados, comp, tipo, norm=False, alvo=34962, limites=False, passo=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        bv = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': dados.nbytes, 'target': alvo}
        if passo:
            bv['byteStride'] = passo
        self.bin += dados.tobytes()
        self.bv.append(bv)
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[tipo]
        a = {'bufferView': len(self.bv) - 1, 'componentType': comp, 'count': dados.shape[0], 'type': tipo}
        if norm:
            a['normalized'] = True
        if limites:
            a['min'] = [int(x) for x in dados[:, :n].min(0)]; a['max'] = [int(x) for x in dados[:, :n].max(0)]
        self.acc.append(a)
        return len(self.acc) - 1

    def peca(self, nome, d, pos=(0, 0, 0), extras=None, fina=False, caixa=None):
        """d: pos, nor, cor (rgb 0-1), ao (0-1), pbr (metal, rug, brilho, time), ext (verniz, grupo), idx, uv opcional.
        fina: normais com 16 bits, para superfície que espelha. caixa: (centro, escala) de outra peça, para as duas usarem o mesmo material."""
        p = d['pos']
        meio, esc = caixa or ((p.max(0) + p.min(0)) / 2, 0)
        esc = esc or float(np.abs(p - meio).max()) or 1.0; self.caixa = (meio, esc)
        q = np.zeros((len(p), 4), '<i2'); q[:, :3] = np.round((p - meio) / esc * 32767)
        at = {'POSITION': self._acc(q, 5122, 'VEC3', True, limites=True, passo=8)}
        if 'nor' in d:
            n = d['nor'] / np.maximum(1e-6, np.linalg.norm(d['nor'], axis=1, keepdims=True))
            if fina:
                b = np.zeros((len(p), 4), '<i2'); b[:, :3] = np.round(n * 32767)
                at['NORMAL'] = self._acc(b, 5122, 'VEC3', True, passo=8)
            else:
                b = np.zeros((len(p), 4), 'i1'); b[:, :3] = np.round(n * 127)
                at['NORMAL'] = self._acc(b, 5120, 'VEC3', True, passo=4)
        if 'cor' in d:
            c = np.ones((len(p), 4), 'f'); c[:, :3] = d['cor'][:, :3]
            if 'ao' in d:
                c[:, 3] = d['ao']
            at['COLOR_0'] = self._acc(np.round(np.clip(c, 0, 1) * 255).astype('u1'), 5121, 'VEC4', True)
        if 'pbr' in d:
            at['_PBR'] = self._acc(np.round(np.clip(d['pbr'], 0, 1) * 255).astype('u1'), 5121, 'VEC4', True)
        if 'ext' in d and fina:
            at['_EXT'] = self._acc(np.round(np.clip(d['ext'], 0, 1) * 255).astype('u1'), 5121, 'VEC4', True)
        if 'uv' in d:
            at['TEXCOORD_0'] = self._acc(d['uv'].astype('<f4'), 5126, 'VEC2')
        idx = d['idx'].astype('<u2' if len(p) < 65535 else '<u4').reshape(-1, 1)
        ia = self._acc(idx, 5123 if len(p) < 65535 else 5125, 'SCALAR', alvo=34963)
        self.meshes.append({'name': nome, 'primitives': [{'attributes': at, 'indices': ia}]})
        no = {'name': nome, 'mesh': len(self.meshes) - 1, 'scale': [esc] * 3,
              'translation': [float(meio[i] + pos[i]) for i in range(3)]}
        if extras:
            no['extras'] = extras
        self.nodes.append(no)
        return len(p), len(d['idx']) // 3

    def grava(self, arq, extras=None):
        g = {'asset': {'version': '2.0', 'generator': 'autobol/arte'}, 'scene': 0,
             'scenes': [{'nodes': list(range(len(self.nodes)))}], 'nodes': self.nodes, 'meshes': self.meshes,
             'accessors': self.acc, 'bufferViews': self.bv, 'buffers': [{'byteLength': len(self.bin) + (-len(self.bin) % 4)}],
             'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
        if extras:
            g['scenes'][0]['extras'] = extras
        if arq.endswith('.json'):
            open(arq, 'w').write(empacota(g, bytes(self.bin)))
            return
        j = json.dumps(g, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        with open(arq, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(b)))
            f.write(struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
