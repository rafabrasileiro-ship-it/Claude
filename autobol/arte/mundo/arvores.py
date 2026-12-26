# Plantas com cara de foto. Os moldes são modelos CC0 do Poly Haven (ver CREDITOS.md): cada árvore do jogo é montada juntando galhos deles num tronco.
# Sai daqui: o retrato de longe (8 ângulos, sol e céu separados, para a hora do dia poder mudar), os raminhos de folhas dos cartões de perto e a malha de perto.
# Uso: arvores.py baixa | prova tipo... | retrato tipo... | ramos tipo... | perto tipo... | capins | junta
from base import *  # noqa
import json, pickle, subprocess, time
import numpy as np

MODELOS = os.environ.get('MODELOS_ARVORES', os.path.join(TRAB, 'modelos')); SOL = np.array([-.55, .62, .56]); SOL = SOL / np.linalg.norm(SOL); CW, CH = 256, 320
# quadro do retrato: largura e altura (m)
DIM = dict(cipreste=(3.0, 11.8), pinheiro=(10.4, 11.6), pinheiro2=(10.4, 11.6), oliveira=(6.6, 5.6), carvalho=(10.4, 9.8), carvalho2=(10.4, 9.8), choupo=(4.6, 14.6), palmeira=(6.4, 9.6), arbusto=(3.9, 2.6), arbusto2=(3.9, 2.6))
TODOS = ['cipreste', 'pinheiro', 'oliveira', 'carvalho', 'choupo', 'palmeira', 'arbusto', 'carvalho2', 'pinheiro2', 'arbusto2']


PE = {}                                                             # deslocamento do pé (x, z do jogo)


def baixa(nomes):
    """Modelos glTF de 1k. Só guarda na pasta de trabalho; no repositório ficam apenas os retratos e as malhas prontas."""
    os.makedirs(MODELOS, exist_ok=True); pega = lambda u, a: subprocess.run(['curl', '-s', '-m', '110', '--retry', '3', '-A', 'curl/8', '--create-dirs', '-o', a, u], check=True)
    for n in nomes:
        j = os.path.join(MODELOS, n + '.json'); pega('https://api.polyhaven.com/files/' + n, j); d = json.load(open(j))['gltf']['1k']['gltf']; L = [(d['url'], n + '.gltf')] + [(q['url'], k) for k, q in d['include'].items() if '..' not in k]
        for u, k in L:
            a = os.path.join(MODELOS, n, k)
            if not os.path.exists(a):
                pega(u, a)


# ------------------------------------------------------------------ cena

def cena():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.use_denoising = False; c.max_bounces = 5; c.diffuse_bounces = 3; c.transmission_bounces = 3; c.transparent_max_bounces = 40; c.pixel_filter_type = 'BLACKMAN_HARRIS'
    s.render.film_transparent = True; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('FIOS', 2)); s.render.use_persistent_data = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; bpy.ops.preferences.addon_enable(module='io_scene_gltf2'); return s


def importa(nome):
    """{objeto: (folhas, galhos)}: cada modelo separado em folhas e madeira, já com a origem no pé."""
    import bpy
    antes = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(MODELOS, nome, nome + '.gltf')); r = {}
    for o in [o for o in bpy.data.objects if o not in antes and o.type == 'MESH']:
        o.data.transform(o.matrix_world); o.matrix_world.identity(); n = len(o.data.vertices); v = np.empty(n * 3, 'f4'); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3); b = v[v[:, 2] < v[:, 2].min() + .06 * np.ptp(v[:, 2])].mean(0); v -= [b[0], b[1], max(v[:, 2].min(), 0)]; o.data.vertices.foreach_set('co', v.ravel())
        partes = {}; q = np.empty(len(o.data.polygons), 'i4'); o.data.polygons.foreach_get('material_index', q)
        for i, m in enumerate(o.data.materials):
            k = 'folha' if any(p in m.name for p in ('leaves', 'twig')) and 'twigs' not in m.name or len(o.data.materials) == 1 else 'pau'; partes.setdefault(k, []).append(i)
        r[o.name] = {k: recorta(o, np.isin(q, i), f'{o.name}_{k}') for k, i in partes.items()}; bpy.data.objects.remove(o)
    return r


def recorta(o, faces, nome):
    """Cópia do objeto só com as faces pedidas (fora da cena; entra por instância)."""
    import bpy, bmesh
    m = o.data.copy(); m.name = nome; b = bmesh.new(); b.from_mesh(m); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.faces[i] for i in np.nonzero(~faces)[0]], context='FACES'); b.to_mesh(m); b.free(); return m


def corta(m, onde):
    """Pedaço de uma malha: onde(centros das faces) -> máscara."""
    import bpy
    n = len(m.polygons); c = np.empty(n * 3, 'f4'); m.polygons.foreach_get('center', c); o = bpy.data.objects.new('t', m); r = recorta(o, onde(c.reshape(-1, 3)), m.name + '_c'); bpy.data.objects.remove(o); return r


def separa(m):
    """Pés de planta enfileirados em x numa malha só: devolve um por um, com a origem no pé."""
    n = len(m.vertices); v = np.empty(n * 3, 'f4'); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); h, b = np.histogram(v[:, 0], 600); g, ini = [], None
    for i, c in enumerate(np.append(h, 0)):
        if c and ini is None:
            ini = i
        elif not c and ini is not None:
            g.append((b[ini], b[i])); ini = None
    r = []
    for a, z in g:
        w = v[(v[:, 0] >= a - 1e-4) & (v[:, 0] <= z + 1e-4)]
        if len(w) > 200:
            p = w[w[:, 2] < w[:, 2].min() + .08 * np.ptp(w[:, 2])].mean(0); r.append(desloca(corta(m, lambda c, a=a, z=z: (c[:, 0] >= a) & (c[:, 0] <= z)), (-p[0], -p[1], -w[:, 2].min())))
    return r


def sem_flor(m):
    """Tira as florzinhas brancas (pela cor da foto no meio de cada face): sobram folhas e talos."""
    im = next(n.image for mt in m.materials for n in mt.node_tree.nodes if n.type == 'TEX_IMAGE' and 'diff' in n.image.name); w, h = im.size; px = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(px); px = px.reshape(h, w, 4); n = len(m.loops); uv = np.empty(n * 2, 'f4'); m.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); s = np.empty(len(m.polygons), 'i4'); m.polygons.foreach_get('loop_start', s); q = np.empty(len(m.polygons), 'i4'); m.polygons.foreach_get('loop_total', q); c = np.add.reduceat(uv, s) / q[:, None]; f = px[(c[:, 1] % 1 * h).astype(int) % h, (c[:, 0] % 1 * w).astype(int) % w]
    verde = (f[:, 1] > f[:, 2] * 1.35) | (f[:, 1] < .10); return ilhas_ruins(m, verde)


def ilhas_ruins(m, bom, minimo=.6):
    """Joga fora as ilhas (folhas, pétalas) em que a maioria das faces não serve."""
    import bpy, scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    e = np.empty(len(m.edges) * 2, 'i4'); m.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); n = len(m.vertices); _, r = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False); s = np.empty(len(m.polygons), 'i4'); m.polygons.foreach_get('loop_start', s); l = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', l); k = r[l[s]]; t = np.bincount(k, bom.astype(float)) / np.maximum(np.bincount(k), 1); o = bpy.data.objects.new('t', m); q = recorta(o, t[k] >= minimo, m.name + '_v'); bpy.data.objects.remove(o); return q


def desloca(m, d):
    import mathutils
    m.transform(mathutils.Matrix.Translation(d)); return m


def poe(m, p=(0, 0, 0), az=0.0, tomba=0.0, esc=1.0, gira=0.0):
    """Uma instância: gira em volta de si, tomba para o lado do azimute az e vai para p (eixos do Blender: z para cima)."""
    import bpy, mathutils
    if m is None:
        return None
    o = bpy.data.objects.new(m.name, m); bpy.context.scene.collection.objects.link(o); R = mathutils.Matrix.Rotation(az, 4, 'Z') @ mathutils.Matrix.Rotation(tomba, 4, 'Y') @ mathutils.Matrix.Rotation(gira - az, 4, 'Z'); e = esc if hasattr(esc, '__len__') else (esc,) * 3; o.matrix_world = mathutils.Matrix.Translation(p) @ R @ mathutils.Matrix.Diagonal((*e, 1)); return o


def galho(P, R, mat, n=9, sx=1.0, sy=1.0):
    """Tubo por uma linha de pontos, com casca que não estica (u em volta, v pelo comprimento)."""
    import bpy
    P = np.asarray(P, 'f8'); R = np.asarray(R, 'f8'); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); a = np.cross(T[0], [.3, 1, .1]); a /= np.linalg.norm(a); V, U, F = [], [], []; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for p, t, r, l in zip(P, T, R, L):
        a = a - t * (a @ t); a /= np.linalg.norm(a); b = np.cross(t, a)
        for i in range(n + 1):
            g = 2 * math.pi * i / n; V.append(p + (a * math.cos(g) + b * math.sin(g)) * r); U.append((i / n * sx, l * sy))
    for k in range(len(P) - 1):
        for i in range(n):
            q = k * (n + 1) + i; F.append((q, q + 1, q + n + 2, q + n + 1))
    m = bpy.data.meshes.new('galho'); m.from_pydata([tuple(v) for v in V], [], F); uv = m.uv_layers.new(name='UVMap'); lo = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', lo); uv.data.foreach_set('uv', np.array(U, 'f4')[lo].ravel()); m.materials.append(mat); m.shade_smooth(); return m


def casca(foto, nome='casca'):
    """Material de casca com foto que se repete."""
    import bpy
    m = bpy.data.materials.new(nome); m.use_nodes = True; n = m.node_tree.nodes; t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(foto); m.node_tree.links.new(t.outputs[0], n['Principled BSDF'].inputs[0]); n['Principled BSDF'].inputs['Roughness'].default_value = .95; return m


def curva(p0, p1, sobe=0.0, n=7, torto=0.0, r=None):
    t = np.linspace(0, 1, n)[:, None]; p0, p1 = np.array(p0, 'f8'), np.array(p1, 'f8'); q = p0 + (p1 - p0) * t; q[:, 2] += sobe * (t[:, 0] ** 2 - t[:, 0]); 
    if r is not None and torto:
        q[1:-1] += r.normal(size=(n - 2, 3)) * torto
    return q


# ------------------------------------------------------------------ as receitas

def monta(tipo):
    """Põe a árvore na cena. Devolve as listas de objetos (folhas, madeira)."""
    import bpy
    r = np.random.RandomState(sum(map(ord, tipo))); F, M = [], []; CASCA = lambda n: os.path.join(os.environ.get('CACHE_TEX', TRAB), f'ph_{n}_Diffuse_1k.jpg'); ang = lambda k: k * 2.39996
    if tipo == 'oliveira':
        for q in importa('island_tree_02').values():               # podada em volta, como nos olivais
            fo, pa = corta(q['folha'], lambda c: np.hypot(c[:, 0], c[:, 1]) < 2.02 + .16 * np.sin(np.arctan2(c[:, 1], c[:, 0]) * 5)), corta(q['pau'], lambda c: np.hypot(c[:, 0], c[:, 1]) < 1.95)
            F.append(poe(fo, esc=1.56)); M.append(poe(pa, esc=1.56)); F.append(poe(fo, (0, 0, .02), gira=2.2, esc=(1.5, 1.5, 1.6)))
    elif tipo.startswith('carvalho'):
        q = list(importa('tree_small_02').values())[0]; f = 1.95; c = [np.empty(len(q['pau'].vertices) * 3, 'f4')]; q['pau'].vertices.foreach_get('co', c[0]); v = c[0].reshape(-1, 3); eixo = v[np.abs(v[:, 2] - f) < .08].mean(0); alto = lambda c: c[:, 2] > f; co = {k: desloca(corta(m, alto if k == 'pau' else lambda c: c[:, 2] > 0), (-eixo[0], -eixo[1], -f)) for k, m in q.items()}
        e = 1.75; tr = corta(q['pau'], lambda c: c[:, 2] <= f + .05); g0 = r.uniform(0, 6.28); M.append(poe(tr, esc=(e * 1.55, e * 1.55, e * .92), gira=g0)); topo = np.array([eixo[0] * e * 1.55, eixo[1] * e * 1.55, f * e * .92]); c0, s0 = math.cos(g0), math.sin(g0); topo = np.array([topo[0] * c0 - topo[1] * s0, topo[0] * s0 + topo[1] * c0, topo[2] - .15])
        L = [(0, 0.05, 2.05)] + [(ang(k) * 1.0 + r.uniform(-.2, .2), r.uniform(.66, .86), r.uniform(1.42, 1.62)) for k in range(7)] + [(ang(k) + 1, r.uniform(.30, .50), r.uniform(1.75, 1.95)) for k in range(5)]
        for a, t, s in L:
            g = r.uniform(0, 6.28)
            for k, l in (('folha', F), ('pau', M)):
                l.append(poe(co[k], topo, a, t, (s, s, s * .97), g))
    elif tipo == 'choupo':
        q = list(importa('searsia_lucida').values())[:4]; m = casca(CASCA('bark_brown_01')); M.append(poe(galho(curva((0, 0, -.1), (.1, .05, 13.2), n=8, torto=.05, r=r), np.linspace(.26, .03, 8), m, 9, 1, .5)))
        for k in range(92):
            t = (k + .5) / 92; h = 1.0 + 11.6 * t ** .93; R = 1.28 * math.sin(min(1, t * 1.02 + .06) * math.pi) ** .55 * (1.12 - .50 * t); a = ang(k); d = R * r.uniform(.25, .78); o = q[k % 4]; s = r.uniform(.78, 1.05) * (1.08 - .45 * t)
            for w, l in (('folha', F), ('pau', M)):
                l.append(poe(o[w], (d * math.cos(a), d * math.sin(a), h), a, r.uniform(.06, .26), (s, s, s * 1.15), r.uniform(0, 6.28)))
    elif tipo == 'cipreste':
        q = list(importa('searsia_lucida').values())[2:6]; m = casca(CASCA('bark_brown_01')); M.append(poe(galho(curva((0, 0, -.1), (0, 0, 10.6), n=5), np.linspace(.17, .03, 5), m, 7, 1, .5)))
        for k in range(330):
            t = (k + .5) / 330; h = .18 + 10.6 * t; R = .98 * min(1, (t + .035) / .13) ** .7 * (1 - t) ** .52 * 1.05; a = ang(k); d = max(0, R - .26) * math.sqrt(r.uniform(.45, 1)); s = r.uniform(.52, .74)
            for w, l in (('folha', F),):
                l.append(poe(q[k % 4][w], (d * math.cos(a), d * math.sin(a), h - .1), a, r.uniform(-.02, .13), (s, s, s * 1.25), r.uniform(0, 6.28)))
    elif tipo.startswith('pinheiro'):
        q = list(importa('pine_sapling_small').values()); m = casca(CASCA('pine_bark')); b = r.uniform(-.35, .35, 2); topo = np.array([b[0], b[1], 7.0]); P = curva((0, 0, -.1), topo, n=15); t_ = np.linspace(0, 1, 15); P[:, 0] += .22 * np.sin(t_ * 3.3 + r.uniform(0, 6)) * t_ * (1 - t_) * 4; P[:, 1] += .18 * np.sin(t_ * 4.1 + r.uniform(0, 6)) * t_ * (1 - t_) * 4; M.append(poe(galho(P, .24 + .12 * (1 - t_) + .10 * np.exp(-t_ * 22), m, 13, 2, .5)))
        nb = 13
        for k in range(nb):
            a = ang(k) + r.uniform(-.25, .25); d = 3.9 * math.sqrt((k + 1.2) / nb) * r.uniform(.88, 1.0); z = 9.75 - .055 * d * d + r.uniform(-.15, .2); p = np.array([topo[0] * .5 + d * math.cos(a), topo[1] * .5 + d * math.sin(a), z]); i = 10 + k % 5; C = curva(P[min(i, 14)], p - [0, 0, .5], sobe=1.5 * (.3 + d / 5), n=9); C[1:-1] += np.sin(np.linspace(0, 6, 7) + k)[:, None] * [.07, .06, .03]; M.append(poe(galho(C, np.linspace(.14, .03, 9), m, 7, 1, .5)))
            for j in range(26):
                g = ang(j) + k; e = 1.30 * math.sqrt((j + .4) / 26); s = r.uniform(1.0, 1.34); x = (p[0] + e * math.cos(g), p[1] + e * math.sin(g), p[2] - .62 - .20 * e * e - (.62 if j % 3 == 1 else 0) + r.uniform(-.12, .12)); dir_ = math.atan2(x[1], x[0]); tb = r.uniform(.1, .5) * min(1, math.hypot(x[0], x[1]) / 3.6)
                for w, l in (('folha', F), ('pau', M)):
                    l.append(poe(q[(j + k) % 3][w], x, dir_, tb, (s * 1.05, s * 1.05, s * .88), r.uniform(0, 6.28)))
    elif tipo == 'arbusto':
        q = list(importa('searsia_lucida').values())
        for k in range(16):
            a = ang(k); d = 1.12 * math.sqrt(k / 16); s = r.uniform(.74, 1.0) * (1.10 - .36 * d)
            for w, l in (('folha', F), ('pau', M)):
                l.append(poe(q[k % 4][w], (d * math.cos(a), d * math.sin(a), -.05 - .10 * d), a, .16 + .52 * d, s, r.uniform(0, 6.28)))
    elif tipo == 'arbusto2':                                       # loureiro: folhas grandes, copa fechada
        m = list(importa('shrub_04').values())[0]['folha']; q = [desloca(corta(m, lambda c, k=k: np.abs(c[:, 0] - (.05 + .155 * k)) < .078), (-(.03 + .155 * k), 0, 0)) for k in range(4)]
        for k in range(430):
            u = (k + .5) / 430; e = math.asin(min(1, .02 + 1.0 * u)); a = ang(k); R = r.uniform(.12, 1) ** .4; d = np.array([math.cos(a) * math.cos(e) * 1.42, math.sin(a) * math.cos(e) * 1.42, .12 + 1.72 * math.sin(e)]) * R * (1 + .12 * math.sin(a * 3 + e * 4)); l = poe(q[k % 4], tuple(d - np.array([0, 0, .25])), a, r.uniform(.1, .4) + (1.0 - u) * .75, r.uniform(2.3, 3.2), r.uniform(0, 6.28)); F.append(l)
    elif tipo == 'palmeira':
        import plantas3d as v; m = bpy.data.materials.new('folha'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.105, .145, .038, 1); Q = v.folhas('palmeira', np.random.RandomState(2)); F.append(v.malha_bl('folhas', Q, [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(len(Q))], m)); c = casca(CASCA('bark_brown_01'))
        for p0, p1, r0, r1 in v.tronco('palmeira', r):
            M.append(poe(galho([(a, -c_, b) for a, b, c_ in (p0, p1)], [r0, r1], c, 10, 1, .6)))
    F, M = [o for o in F if o and len(o.data.polygons)], [o for o in M if o and len(o.data.polygons)]; bpy.context.view_layer.update()
    if tipo.startswith('carvalho'):                                # a copa pende para um lado: centra a copa no quadro e anota onde ficou o pé
        import mathutils
        c = np.mean([list(o.matrix_world @ (sum((mathutils.Vector(b) for b in o.bound_box), mathutils.Vector()) / 8)) for o in F], 0); d = mathutils.Vector((-c[0] * .8, -c[1] * .8, 0)); PE[tipo] = (float(d[0]), float(-d[1]))
        for o in F + M:
            o.matrix_world = mathutils.Matrix.Translation(d) @ o.matrix_world
        bpy.context.view_layer.update()
    return F, M


# ------------------------------------------------------------------ câmera, luz e passes

def camera(larg, alt, az, cy, W, H, el=6):
    import bpy, mathutils
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; s.render.resolution_x, s.render.resolution_y = W, H; s.render.resolution_percentage = 100; c.clip_end = 200; px, py = larg / W, alt / H
    if px > py:
        s.render.pixel_aspect_x, s.render.pixel_aspect_y = px / py, 1; c.sensor_fit = 'VERTICAL'; c.ortho_scale = alt
    else:
        s.render.pixel_aspect_x, s.render.pixel_aspect_y = 1, py / px; c.sensor_fit = 'HORIZONTAL'; c.ortho_scale = larg
    e = math.radians(el); d = 60; x, y, z = d * math.cos(e) * math.sin(az), cy + d * math.sin(e), d * math.cos(e) * math.cos(az); o.location = (x, -z, y); o.rotation_euler = (mathutils.Vector((0, 0, cy)) - o.location).to_track_quat('-Z', 'Y').to_euler(); return o


def le16(arq):
    import bpy
    im = bpy.data.images.load(arq); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1]


def sol_e_ceu(ang_=.02):
    import bpy, mathutils
    s = bpy.context.scene; l = bpy.data.lights.new('sol', 'SUN'); l.energy = math.pi; l.angle = ang_; o = bpy.data.objects.new('sol', l); s.collection.objects.link(o); o.rotation_euler = mathutils.Vector((-SOL[0], SOL[2], -SOL[1])).to_track_quat('-Z', 'Y').to_euler(); bg = s.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); return l, bg


def materiais(objs):
    r = {}
    for m in {o.data.name: o.data for o in objs}.values():          # só os materiais que alguma face usa
        q = np.empty(len(m.polygons), 'i4'); m.polygons.foreach_get('material_index', q); r.update({m.materials[i].name: m.materials[i] for i in np.unique(q) if m.materials[i]})
    return set(r.values())


def emite(mats, valor=None):
    """Troca a saída por luz própria: a cor pura da textura (valor None) ou um valor fixo, respeitando o recorte da folha. Devolve como desfazer."""
    volta = []
    for m in mats:
        t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); s = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); ant = s.inputs[0].links[0].from_socket; e = t.nodes.new('ShaderNodeEmission'); x = t.nodes.new('ShaderNodeMixShader'); tr = t.nodes.new('ShaderNodeBsdfTransparent'); al = b.inputs['Alpha']
        if al.links:
            t.links.new(al.links[0].from_socket, x.inputs[0])
        else:
            x.inputs[0].default_value = 1
        if valor is None and b.inputs[0].links:
            t.links.new(b.inputs[0].links[0].from_socket, e.inputs[0])
        else:
            v = (valor,) * 3 if valor is not None else tuple(b.inputs[0].default_value)[:3]; e.inputs[0].default_value = (*v, 1)
        t.links.new(tr.outputs[0], x.inputs[1]); t.links.new(e.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], s.inputs[0]); volta.append((t, ant, s))
    return lambda: [t.links.new(a, s.inputs[0]) for t, a, s in volta]


def fosca(mats, passa=.35):
    """Folha de verdade deixa passar luz; brilho não entra no retrato."""
    for m in mats:
        t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = .8
        for k in ('Roughness', 'Metallic', 'Normal'):
            for l in list(b.inputs[k].links):
                if k != 'Normal':
                    t.links.remove(l)
        for k in ('Specular IOR Level', 'Metallic'):
            b.inputs[k].default_value = 0
        if passa:
            tl = t.nodes.new('ShaderNodeBsdfTranslucent'); mx = t.nodes.new('ShaderNodeMixShader'); tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx2 = t.nodes.new('ShaderNodeMixShader'); s = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); al = b.inputs['Alpha']; so = al.links[0].from_socket if al.links else None
            if b.inputs[0].links:
                t.links.new(b.inputs[0].links[0].from_socket, tl.inputs[0])
            else:
                tl.inputs[0].default_value = b.inputs[0].default_value
            for l in list(al.links):
                t.links.remove(l)
            al.default_value = 1; mx.inputs[0].default_value = passa; t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tl.outputs[0], mx.inputs[2]); mx2.inputs[0].default_value = 1
            if so:
                t.links.new(so, mx2.inputs[0]); n = t.nodes.new('NodeReroute'); t.links.new(so, al)      # o Alpha continua ligado: emite() lê dele
            t.links.new(tr.outputs[0], mx2.inputs[1]); t.links.new(mx.outputs[0], mx2.inputs[2]); t.links.new(mx2.outputs[0], s.inputs[0])


def tira(nome):
    import bpy
    s = bpy.context.scene; arq = os.path.join(TRAB, f'_{nome}_{os.getpid()}.png'); s.render.filepath = arq; bpy.ops.render.render(write_still=True); a = le16(arq); os.remove(arq); return a


def prova(tipo):
    """Uma vista grande com sol e céu, só para olhar."""
    from PIL import Image
    t0 = time.time(); s = cena(); F, M = monta(tipo); fosca(materiais(F)); fosca(materiais(M), 0); L, A = DIM[tipo]; l, bg = sol_e_ceu(); bg.inputs[0].default_value = (.55, .68, .95, 1); bg.inputs[1].default_value = .8; l.energy = 7; l.color = (1, .92, .8); s.cycles.samples = 20; W = int(720 * L / A) if L < A else 720; H = int(W * A / L); camera(L, A, 2.6, A / 2 - .12, W, H); print(tipo, 'montou', round(time.time() - t0, 1), 's', len(F), len(M), flush=True)
    a = tira('prova'); q = a[..., 3:]; c = a[..., :3] + np.array([.42, .55, .72]) * (1 - q); c = c / (1 + .35 * c); Image.fromarray((np.clip(np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055), 0, 1) * 255).astype('u1')).save(os.path.join(MODELOS, f'prova_{tipo}.png')); print(tipo, 'pronto', round(time.time() - t0, 1), 's', flush=True)


def lum(c):
    return c @ np.array([.2126, .7152, .0722], 'f4')


def retrato(tipo):
    """8 ângulos. R = sol, G = céu, B = 1 onde é madeira; sol e céu já vêm com o claro e escuro de cada folha, e a cor média vai à parte."""
    t0 = time.time(); s = cena(); F, M = monta(tipo); mf, mm = materiais(F), materiais(M); fosca(mf); fosca(mm, 0); L, A = DIM[tipo]; l, bg = sol_e_ceu(); sai = np.zeros((CH, CW * 8, 4), 'f4'); cor, pes = np.zeros((2, 3)), np.zeros(2); s.cycles.samples = 24
    for k in range(8):
        c = camera(L, A, k * math.pi / 4, A / 2 - .12, CW, CH); l.energy = math.pi; bg.inputs[1].default_value = 0; a = tira('sol'); l.energy = 0; bg.inputs[1].default_value = 1; b = tira('ceu'); bg.inputs[1].default_value = 0; volta = emite(mf, 0), emite(mm, 1); m = tira('mas'); [v() for v in volta]; volta = emite(mf | mm); q = tira('cor'); [v() for v in (volta,)]
        al = a[..., 3]; mk = m[..., 0] / np.maximum(m[..., 3], 1e-3); sai[:, k * CW:(k + 1) * CW] = np.dstack([lum(a[..., :3]) / np.maximum(al, 1e-3), lum(b[..., :3]) / np.maximum(b[..., 3], 1e-3), mk, al])
        for i, w in enumerate((al * (mk < .1), al * (mk > .9))):
            cor[i] += (q[..., :3] * w[..., None]).sum((0, 1)); pes[i] += (w * q[..., 3]).sum()
        import bpy; bpy.data.objects.remove(c)
    cor = cor / np.maximum(pes, 1)[:, None]; n = np.where(sai[..., 2] > .5, lum(cor[1]), lum(cor[0])); sai[..., :2] /= np.maximum(n, .01)[..., None]; np.savez(os.path.join(TRAB, f'ret2_{tipo}.npz'), a=sai, cor=cor, pe=np.array(PE.get(tipo, (0, 0)))); print(tipo, 'folha', cor[0].round(3), 'casca', cor[1].round(3), 'sol máx', np.percentile(sai[..., 0][sai[..., 3] > .5], [50, 95, 99]).round(2), 'céu', np.percentile(sai[..., 1][sai[..., 3] > .5], [50, 95]).round(2), round(time.time() - t0), 's', flush=True)


def pontos_da_copa(F, n=90000):
    """Lugares das folhas (eixos do jogo) espalhados pela copa inteira."""
    r = np.random.RandomState(3); T = [len(o.data.polygons) for o in F]; S = sum(T); V = []; cache = {}
    for o, q in zip(F, T):
        k = max(1, int(n * q / S)); m = o.data; c = cache.get(m.name)
        if c is None:
            c = np.empty(q * 3, 'f4'); m.polygons.foreach_get('center', c); c = cache[m.name] = c.reshape(-1, 3)
        p = c[r.randint(0, q, k)]; M = np.array(o.matrix_world); V.append(p @ M[:3, :3].T + M[:3, 3])
    p = np.concatenate(V); return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype('f8')


class Volume:
    """Quanta folha existe em cada canto: a luz enfraquece ao atravessar."""
    def __init__(self, P, lado=.25):
        self.l = lado; self.o = P.min(0) - 1; n = np.ceil((np.ptp(P, 0) + 2) / lado).astype(int); g = np.zeros(n); i = ((P - self.o) / lado).astype(int); np.add.at(g, tuple(i.T), 1); from scipy import ndimage as nd; g = nd.gaussian_filter(g, .8); self.g = np.minimum(g / np.percentile(g[g > .5], 75), 2.0)

    def passa(self, P, d, k, alc=7.0, ini=.25, passo=.22):
        d = np.asarray(d, 'f8'); d = d / np.linalg.norm(d); s = np.zeros(len(P))
        for t in np.arange(ini, alc, passo):
            i = ((P + d * t - self.o) / self.l).astype(int); ok = ((i >= 0) & (i < self.g.shape)).all(1); s[ok] += self.g[tuple(i[ok].T)] * passo
        return np.exp(-k * s)


# ------------------------------------------------------------------ raminhos (cartões de perto)

RAMOS = dict(carvalho=4, oliveira=3, pinheiro=3, choupo=3, cipreste=3, arbusto=3, arbusto2=3)
TAM = dict(carvalho=1.5, oliveira=1.15, pinheiro=1.35, choupo=1.45, cipreste=1.25, arbusto=1.05, arbusto2=.95)       # lado do cartão (m)


def ilhas(m, dentro):
    """Só as folhas inteiras cujo meio cai em dentro(centros)."""
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    n, q = len(m.vertices), len(m.polygons); e = np.empty(len(m.edges) * 2, 'i4'); m.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); _, r = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False); v = np.empty(n * 3, 'f4'); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); k = np.bincount(r); c = np.stack([np.bincount(r, v[:, i]) / k for i in range(3)], 1); ok = dentro(c); s = np.empty(q, 'i4'); m.polygons.foreach_get('loop_start', s); l = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', l); return ok[r[l[s]]]


def ramos(tipo):
    """Células de 256 x 256: um raminho visto de fora, com a sombra de uma folha na outra."""
    import bpy, mathutils
    t0 = time.time(); T = TAM[tipo]; sai = []; r = np.random.RandomState(5)
    for v in range(RAMOS[tipo]):
        s = cena(); F, M = [], []; ang = lambda k: k * 2.39996
        if tipo in ('carvalho', 'oliveira'):                       # um punhado da borda da copa, olhado de fora
            q = list(importa('tree_small_02' if tipo == 'carvalho' else 'island_tree_02').values())[0]; e = 1.6; n = len(q['folha'].polygons); c = np.empty(n * 3, 'f4'); q['folha'].polygons.foreach_get('center', c); c = c.reshape(-1, 3); me = c.mean(0); raio = T * .49 / e; cs = c[r.randint(0, n, 40000)]; op = []
            for k in range(260):                                   # onde a borda da copa é mais cheia, com o centro para dentro
                p = cs[r.randint(0, len(cs))]; al = p - me; al = al / np.linalg.norm(al); al[2] = max(al[2], -.1); al /= np.linalg.norm(al); u = cs - p; pr = u @ al; la = np.linalg.norm(u - pr[:, None] * al, axis=1); op.append((((la < raio) & (np.abs(pr) < raio * .8)).sum() * (1.6 if ((la < raio) & (pr > raio * .8)).sum() < 12 else .4), tuple(p), tuple(al)))
            op.sort(key=lambda o: -o[0]); boas = []
            for o in op:
                if all(np.linalg.norm(np.array(o[1]) - np.array(b[1])) > raio * 1.1 for b in boas):
                    boas.append(o)
            p, al = np.array(boas[v][1]), np.array(boas[v][2])
            for k, l in (('folha', F), ('pau', M)):
                m = q[k]; f = ilhas(m, lambda c: np.linalg.norm((c - p) * (1, 1, 1), axis=1) < raio * (1 + .10 * np.sin(np.arctan2(c[:, 2] - p[2], c[:, 0] - p[0]) * 5 + v))) if k == 'folha' else None
                if k == 'pau':
                    f = np.empty(len(m.polygons) * 3, 'f4'); m.polygons.foreach_get('center', f); f = np.linalg.norm(f.reshape(-1, 3) - p, axis=1) < raio * .86
                o = bpy.data.objects.new('t', m); l.append(poe(desloca(recorta(o, f, 'ramo'), tuple(-p)), esc=e))
            olho = al
        elif tipo == 'pinheiro':
            q = list(importa('pine_sapling_small').values()); olho = np.array([.55, -.75, .55])
            for k in range(5):
                a = ang(k) + v; d = .30 * math.sqrt(k / 5)
                for w, l in (('folha', F), ('pau', M)):
                    l.append(poe(q[(k + v) % 3][w], (d * math.cos(a), d * math.sin(a), -.52 + .06 * k), a, .3 + .45 * (k > 0), r.uniform(.80, 1.0), r.uniform(0, 6.28)))
        elif tipo == 'arbusto2':
            m = list(importa('shrub_04').values())[0]['folha']; q = [desloca(corta(m, lambda c, k=k: np.abs(c[:, 0] - (.05 + .155 * k)) < .078), (-(.03 + .155 * k), 0, 0)) for k in range(4)]; olho = np.array([.1, -1, .25])
            for k in range(13):
                a = ang(k) + v; d = .27 * math.sqrt(k / 13); F.append(poe(q[(k + v) % 4], (d * math.cos(a), d * .6 * math.sin(a) - .05, -.36 + .30 * r.rand()), a, r.uniform(.1, .5) + d, r.uniform(2.0, 2.9), r.uniform(0, 6.28)))
        else:
            q = list(importa('searsia_lucida').values()); olho = np.array([.1, -1, .12]); n = dict(choupo=4, arbusto=3, cipreste=11)[tipo]
            for k in range(n):
                a = ang(k) + v; fr = r.uniform(-1, 1); dx = dict(choupo=.20, arbusto=.22, cipreste=.26)[tipo] * fr; e = dict(choupo=.80, arbusto=.62, cipreste=.52)[tipo] * r.uniform(.85, 1.1); b = q[(k + v) % 3 + (2 if tipo != 'cipreste' else 3)]; z = -T * .47 + (r.uniform(0, .52) * (1 - abs(fr)) if tipo == 'cipreste' else r.uniform(0, .12)); alt = max(p[2] for p in b['folha'].vertices[0:0] or [mathutils.Vector((0, 0, 1))])
                for w, l in (('folha', F), ('pau', M)):
                    if w == 'pau' and tipo == 'cipreste':
                        continue
                    l.append(poe(b[w], (dx, r.uniform(-.1, .1), z), 0 if fr > 0 else math.pi, abs(fr) * .30, (e, e, e * (1.15 if tipo != 'arbusto' else 1)), r.uniform(0, 6.28)))
        F, M = [o for o in F if o], [o for o in M if o]; fosca(materiais(F)); fosca(materiais(M), 0); l, bg = sol_e_ceu(.5); s.cycles.samples = 40; olho = olho / np.linalg.norm(olho); c = camera(T, T, 0, 0, 256, 256); c.location = tuple(olho * 20); c.rotation_euler = (-c.location).to_track_quat('-Z', 'Y').to_euler(); l_ = [o for o in s.objects if o.type == 'LIGHT'][0]; l_.rotation_euler = mathutils.Vector(tuple(-(olho * .7 + np.array([-.35, 0, .75])))).to_track_quat('-Z', 'Y').to_euler(); l.energy = 1.35; bg.inputs[1].default_value = .62; a = tira('ramo'); a[..., :3] /= np.maximum(a[..., 3:], 1e-3); sai.append(a)
    np.save(os.path.join(TRAB, f'ramo_{tipo}.npy'), np.stack(sai)); print(tipo, [round(float((a[..., 3] > .4).mean()), 2) for a in sai], [lum(a[a[..., 3] > .5][:, :3]).mean().round(3) for a in sai], round(time.time() - t0), 's', flush=True)


# ------------------------------------------------------------------ capins, vinha, girassol e trigo (cartões de 512 x 256)

LARG = dict(capim=1.1, seco=1.1, ervas=1.1, trigo=2.0, vinha=3.0, girassol=2.6, palma=3.2)


def capins(nome):
    import bpy, mathutils
    t0 = time.time(); s = cena(); r = np.random.RandomState(11); L = LARG[nome]; A = L / 2; F, M = [], []; C = os.environ.get('CACHE_TEX', TRAB)
    def tinge(mats, f):                                             # palha: fica só o claro e escuro da foto, com outra cor
        for m in mats:
            tr_ = m.node_tree; b = next(n for n in tr_.nodes if n.type == 'BSDF_PRINCIPLED'); k = b.inputs[0].links[0].from_socket if b.inputs[0].links else None
            if k:
                w = tr_.nodes.new('ShaderNodeRGBToBW'); x = tr_.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*f, 1); tr_.links.new(k, w.inputs[0]); tr_.links.new(w.outputs[0], x.inputs[6]); tr_.links.new(x.outputs[2], b.inputs[0])
    def liso(cor, n='m'):
        m = bpy.data.materials.new(n); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (*cor, 1); return m
    def fileira(P, n, h0, h1, frente=.16, borda=0.0):
        for k in range(n):
            u = np.clip(r.normal() * .42, -.86, .86); x = u * L / 2; o = P[r.randint(0, len(P))]; b = o['folha'] if isinstance(o, dict) else o; alt = b.vertices and max(v.co[2] for v in b.vertices); e = r.uniform(h0, h1) / alt * (1 - .62 * abs(u) ** 1.6); z = r.uniform(-frente, frente)      # moita: alta no meio, rala nas pontas
            for w in ('folha', 'pau'):
                m = o.get(w) if isinstance(o, dict) else (o if w == 'folha' else None)
                if m is not None:
                    (F if w == 'folha' else M).append(poe(m, (x, z, -.01), 0 if u > 0 else math.pi, abs(u) * .38, e, r.uniform(0, 6.28)))
    if nome == 'capim':
        a = list(importa('grass_medium_02').values()); b = list(importa('grass_medium_01').values())[:9]; fileira(a[2:], 17, .24, .50); fileira(a[:3], 15, .12, .26); fileira(b, 26, .06, .16)
    elif nome == 'seco':
        a = list(importa('grass_medium_02').values()); tinge(materiais([type('o', (), dict(data=q['folha']))() for q in a]), (3.3, 2.45, 1.25)); fileira(a[1:], 22, .24, .52); fileira(a[:3], 20, .10, .28)
    elif nome == 'ervas':
        a = [dict(folha=q) for o in importa('shrub_01').values() for q in separa(o['folha'])]; b = list(importa('grass_medium_02').values()); c = list(importa('dandelion_01').values()) + list(importa('weed_plant_02').values()); d = list(importa('shrub_03').values()); fileira(a, 18, .14, .36); fileira(b[1:], 14, .16, .42); fileira(c, 8, .05, .12); fileira(d, 3, .28, .46)
    elif nome == 'vinha':
        a = [dict(folha=sem_flor(q)) for o in importa('shrub_01').values() for q in separa(o['folha'])]; ma, fe, uv = casca(os.path.join(C, 'ph_bark_brown_01_Diffuse_1k.jpg')), liso((.10, .10, .11)), liso((.030, .012, .045))
        for k in range(-1, 5):
            x = (k + .5) * .75 - 1.5; M.append(poe(galho(curva((x, 0, -.05), (x + .08 * r.normal(), .02, .72), n=6, torto=.022, r=r), np.linspace(.034, .022, 6), ma, 7, 1, .6)))
            for s_ in (-1, 1):
                M.append(poe(galho(curva((x, .01, .68), (x + s_ * .40, .0, .80), sobe=.1, n=5), np.linspace(.018, .009, 5), ma, 5, 1, .6)))
        for x in (-1.5, 0, 1.5):
            M.append(poe(galho([(x, .06, -.05), (x, .06, 1.44)], [.040, .036], ma, 8, 1, .4)))
        for h in (.72, 1.05, 1.36):
            M.append(poe(galho([(-1.7, .04, h), (1.7, .04, h)], [.0035, .0035], fe, 4)))
        for k in range(330):
            x = (k + r.rand()) / 330 * L - L / 2; h = .62 + .80 * r.rand() ** .75 + .05 * math.sin(x * 6.283 / L * 4); o = a[r.randint(0, len(a))]['folha']; e = r.uniform(1.25, 1.85) * (.6 if h > 1.3 else 1)
            for dx in (-L, 0, L):
                if abs(x + dx) < L / 2 + .4:
                    F.append(poe(o, (x + dx, r.uniform(-.13, .13), h - .16), r.uniform(0, 6.28), r.uniform(.1, 1.5), e, r.uniform(0, 6.28)))
        import bmesh
        me = bpy.data.meshes.new('uva'); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.011); bm.to_mesh(me); bm.free(); me.materials.append(uv); me.shade_smooth()
        for k in range(24):
            x, h = r.uniform(-1.42, 1.42), r.uniform(.62, .80)
            for q in range(34):
                f_ = q / 34; M.append(poe(me, (x + r.normal() * .022 * (1 - f_), -.15 + r.normal() * .016 * (1 - f_), h - f_ * .13)))
    elif nome == 'girassol':
        a = [dict(folha=sem_flor(q)) for o in importa('shrub_01').values() for q in separa(o['folha'])]; vd, am, mi = liso((.075, .115, .030)), liso((.80, .42, .015)), liso((.060, .030, .012)); import bmesh
        def petala():
            m = bpy.data.meshes.new('p'); V, Q = [], []; n = 5
            for i in range(n + 1):
                t_ = i / n; w = .0125 * math.sin(math.pi * min(1, t_ * .86 + .14)) ** .8; V += [(-w, .045 + .062 * t_, .010 * math.sin(t_ * 2.6)), (0, .045 + .062 * t_, .010 * math.sin(t_ * 2.6) - .0035), (w, .045 + .062 * t_, .010 * math.sin(t_ * 2.6))]
            for i in range(n):
                for j in range(2):
                    k_ = i * 3 + j; Q.append((k_, k_ + 1, k_ + 4, k_ + 3))
            m.from_pydata(V, [], Q); m.materials.append(am); m.shade_smooth(); return m
        pe = petala(); di = bpy.data.meshes.new('d'); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=.058)
        for v in bm.verts:
            v.co.z *= .34; v.co *= 1 + .05 * math.sin(v.co.x * 900) * math.sin(v.co.y * 900)
        bm.to_mesh(di); bm.free(); di.materials.append(mi)
        folha1 = a[1]['folha']; k = -1; xs = np.linspace(-L / 2, L / 2, 14)[:-1] + r.uniform(-.045, .045, 13)
        for x0 in xs:
            for x in (x0 - L, x0, x0 + L):
                if abs(x) > L / 2 + .3:
                    continue
                q = np.random.RandomState(int((x0 + 5) * 1000)); h, y = q.uniform(.98, 1.16), q.uniform(-.12, .12); P = curva((x, y, -.03), (x + q.normal() * .04, y - .05, h), n=7, torto=.008, r=q); P = np.vstack([P, P[-1] + [0, -.035, .030], P[-1] + [0, -.075, .020]]); M.append(poe(galho(P, np.linspace(.014, .009, 9), vd, 6)))
                for j in range(7):
                    f_ = .10 + .76 * j / 7; an = j * 2.4 + q.uniform(0, 1); b = P[int(f_ * 6)]; F.append(poe(folha1, (b[0], b[1], b[2] - .02), an, 1.15 + q.uniform(-.25, .25), 1.75 * (1.2 - .5 * f_), q.uniform(0, 6.28)))
                c = P[-1]; R0 = mathutils.Matrix.Rotation(math.pi / 2 - q.uniform(.05, .5), 4, 'X') @ mathutils.Matrix.Rotation(q.uniform(-.35, .35), 4, 'Y'); T0 = mathutils.Matrix.Translation(tuple(c)); o = bpy.data.objects.new('d', di); s.collection.objects.link(o); o.matrix_world = T0 @ R0; M.append(o)
                for j in range(38):
                    o = bpy.data.objects.new('p', pe); s.collection.objects.link(o); o.matrix_world = T0 @ R0 @ mathutils.Matrix.Rotation(j * 2 * math.pi / 19 + (.16 if j > 18 else 0), 4, 'Z') @ mathutils.Matrix.Rotation(q.uniform(-.25, .12) + (.18 if j > 18 else 0), 4, 'X') @ mathutils.Matrix.Diagonal((1, q.uniform(.85, 1.12), 1, 1)); F.append(o)
    elif nome == 'palma':                                          # uma folha de palmeira deitada, base à esquerda
        ms = [liso(c, f'p{i}') for i, c in enumerate([(.085, .125, .030), (.105, .145, .036), (.125, .155, .045), (.095, .130, .034)])]; ha = liso((.19, .17, .07)); t_ = np.linspace(0, 1, 40); eixo = np.stack([-1.56 + 3.0 * t_, 0 * t_, .80 + .16 * np.sin(t_ * 2.5)], 1); M.append(poe(galho(eixo, np.linspace(.020, .004, 40), ha, 6)))
        for lado in (-1, 1):
            for k in range(118):
                f_ = .05 + .95 * (k + .5) / 118; b = np.array([np.interp(f_, t_, eixo[:, i]) for i in range(3)]); c = .66 * math.sin(min(1, f_ * .90 + .10) * math.pi) ** .55 * r.uniform(.90, 1.06) + .03; d = np.array([.62 + .35 * f_ + r.normal() * .05, -.10 + r.normal() * .16, lado * 1.0]); d /= np.linalg.norm(d); la = np.cross(d, [0, 1, .25 * lado]); la /= np.linalg.norm(la); V, Q = [], []; n = 7
                for i in range(n):
                    u = i / (n - 1); w = .0165 * (1 - u ** 2.2) * min(1, .35 + u * 4) + .0006; q = b + d * c * u + np.array([.05, 0, -.20]) * c * u ** 2.2; V += [tuple(q - la * w), tuple(q + np.array([0, -.004, 0])), tuple(q + la * w)]
                for i in range(n - 1):
                    for j in range(2):
                        a_ = i * 3 + j; Q.append((a_, a_ + 1, a_ + 4, a_ + 3))
                me = bpy.data.meshes.new('fio'); me.from_pydata(V, [], Q); me.materials.append(ms[r.randint(0, 4)]); F.append(poe(me))
    elif nome == 'trigo':
        cores = [(.46, .30, .10), (.56, .38, .14), (.40, .27, .10), (.50, .36, .16)]; ms = [liso(c, f't{i}') for i, c in enumerate(cores)]; import bmesh
        def pe_de_trigo(q, m):
            V, Q = [], []; h = q.uniform(.66, .88); cu = q.uniform(.02, .16); n = 7
            def fita(P, w, giro):
                k_ = len(V); la = np.array([math.cos(giro), math.sin(giro), 0])
                for p_, w_ in zip(P, w):
                    V.extend([tuple(p_ - la * w_), tuple(p_ + la * w_)])
                for i in range(len(P) - 1):
                    Q.append((k_ + 2 * i, k_ + 2 * i + 1, k_ + 2 * i + 3, k_ + 2 * i + 2))
            t_ = np.linspace(0, 1, n); P = np.stack([cu * t_ ** 3, 0 * t_, h * t_ - .25 * cu * t_ ** 4], 1); fita(P, np.full(n, .0022), 0); fita(P, np.full(n, .0022), 1.57)
            d = np.array([.55 * cu * 6, 0, 1.0]); d /= np.linalg.norm(d); b = P[-1]
            for i in range(9):                                     # espiga: grãos e barbas
                for l_ in (-1, 1):
                    c = b + d * (.009 * i); la = np.array([d[2] * l_, 0, -d[0] * l_]); g = c + la * .0055; fita([c, g + d * .008, g + d * .017], [.001, .0042, .0008], 1.57 if i % 2 else .4); fita([g + d * .012, g + d * .065 + la * .016], [.0007, .0003], .8)
            for i in range(2):
                a0 = P[1 + i]; g = q.uniform(0, 6.28); l_ = np.array([math.cos(g), math.sin(g), 0]); u = np.linspace(0, 1, 6)[:, None]; fita(a0 + l_ * u * .22 + np.array([0, 0, 1]) * (.20 * u - .30 * u ** 2), .0045 * (1 - u[:, 0] ** 2) + .0005, g + 1.57)
            me = bpy.data.meshes.new('trigo'); me.from_pydata(V, [], Q); me.materials.append(m); return me
        q = [pe_de_trigo(r, ms[i % 4]) for i in range(18)]
        for k in range(560):
            x, y = r.uniform(-L / 2, L / 2), r.uniform(-.16, .16); g, tb, e, az, o = r.uniform(0, 6.28), r.uniform(0, .13), r.uniform(.86, 1.08), r.uniform(0, 6.28), q[r.randint(0, 18)]
            for dx in (-L, 0, L):
                if abs(x + dx) < L / 2 + .3:
                    F.append(poe(o, (x + dx, y, -.02), az, tb, e, g))
    F, M = [o for o in F if o], [o for o in M if o]; fosca(materiais(F), .30); fosca(materiais(M), 0); l, bg = sol_e_ceu(.12); s.cycles.samples = 40; c = camera(L, A, 0, A / 2, 512, 256, 4); l_ = [o for o in s.objects if o.type == 'LIGHT'][0]; l_.rotation_euler = mathutils.Vector((.45, .62, -.72)).to_track_quat('-Z', 'Y').to_euler(); l.energy = 2.0; bg.inputs[1].default_value = .62; a = tira('cap'); a[..., :3] /= np.maximum(a[..., 3:], 1e-3); volta = emite(materiais(F) | materiais(M)); q = tira('cor'); np.savez(os.path.join(TRAB, f'cap_{nome}.npz'), a=a, cor=(q[..., :3] * q[..., 3:]).sum((0, 1)) / max(q[..., 3].sum(), 1)); print(nome, len(F), 'cobre', round(float((a[..., 3] > .4).mean()), 2), 'cor', a[a[..., 3] > .5][:, :3].mean(0).round(3), round(time.time() - t0), 's', flush=True)


# ------------------------------------------------------------------ malha de perto

CARTOES = dict(carvalho=230, carvalho2=230, oliveira=150, pinheiro=190, choupo=120, cipreste=140, arbusto=46, arbusto2=64)
EM_PE = ('choupo', 'cipreste', 'arbusto')                            # o raminho cresce para cima
CEUS = [(0, 1, 0), (.75, .62, 0), (-.75, .62, 0), (0, .62, .75), (0, .62, -.75)]
FOLHAS = dict(carvalho=[(0, 0), (1, 0), (2, 0)], oliveira=[(3, 0), (4, 0)], pinheiro=[(5, 0), (6, 0)], cipreste=[(7, 0), (0, 1)], choupo=[(1, 1), (2, 1)], arbusto=[(3, 1), (4, 1)], arbusto2=[(5, 1), (6, 1)])      # colunas e linhas de 256 px
FAIXAS = dict(palma=(0, 2), vinha=(2, 2), girassol=(4, 2), trigo=(6, 2), capim=(0, 3), seco=(2, 3), ervas=(4, 3))


def enxuga(malhas, alvo, solda=2e-4):
    """Junta as malhas (já no lugar), solda e reduz a uns `alvo` triângulos. Devolve vértices (eixos do jogo) e triângulos."""
    import bpy, bmesh
    b = bmesh.new()
    for o in malhas:
        m = o.data.copy(); m.transform(o.matrix_world); b.from_mesh(m)
    for l in list(b.loops.layers.uv):
        b.loops.layers.uv.remove(l)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=solda); bmesh.ops.triangulate(b, faces=b.faces); m = bpy.data.meshes.new('x'); b.to_mesh(m); b.free(); m.materials.clear(); o = bpy.data.objects.new('x', m); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, alvo / max(len(m.polygons), 1)); g = bpy.context.evaluated_depsgraph_get(); q = o.evaluated_get(g).to_mesh(); V = np.empty(len(q.vertices) * 3, 'f4'); q.vertices.foreach_get('co', V); V = V.reshape(-1, 3); q.calc_loop_triangles(); T = np.empty(len(q.loop_triangles) * 3, 'i4'); q.loop_triangles.foreach_get('vertices', T); bpy.data.objects.remove(o); return np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1).astype('f8'), T.reshape(-1, 3)


def grandes(m, n):
    """As n maiores ilhas (galhos grossos vêm soltos nos modelos)."""
    import bpy, scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    N = len(m.vertices); e = np.empty(len(m.edges) * 2, 'i4'); m.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); _, r = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(N, N)), directed=False); v = np.empty(N * 3, 'f4'); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); a = np.empty(len(m.polygons), 'f4'); m.polygons.foreach_get('area', a); s = np.empty(len(m.polygons), 'i4'); m.polygons.foreach_get('loop_start', s); l = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', l); k = r[l[s]]; area = np.bincount(k, a, minlength=r.max() + 1); bons = np.argsort(-area)[:n]; o = bpy.data.objects.new('t', m); q = recorta(o, np.isin(k, bons), m.name + '_g'); bpy.data.objects.remove(o); return q


def madeira(tipo, M):
    """[(objetos, triângulos)]: o tronco e os galhos que aparecem de perto."""
    import bpy
    if tipo == 'oliveira':
        g = grandes(M[0].data, 34); o = bpy.data.objects.new('g', g); o.matrix_world = M[0].matrix_world; return [([o], 760)]
    if tipo.startswith('carvalho'):
        g = grandes(M[1].data, 2); L = []
        for m in M[1:]:
            o = bpy.data.objects.new('g', g); o.matrix_world = m.matrix_world; L.append(o)
        return [([M[0]], 260), (L, 520)]
    if tipo == 'pinheiro':
        t = [m for m in M if m.data.name.startswith('galho')]; return [([t[0]], 150)] + [([g], 34) for g in t[1:]]
    if tipo in ('choupo', 'cipreste', 'palmeira'):
        t = [m for m in M if m.data.name.startswith('galho')]; return [([g], 60 if tipo == 'palmeira' else 50) for g in t]
    return []


def perto(tipo):
    """Cartões de raminhos espalhados onde o modelo tem folha, com sol e céu por vértice, mais o tronco enxuto."""
    from scipy import ndimage as nd
    t0 = time.time(); r = np.random.RandomState(6); cena(); F, M = monta(tipo); V, U, N, T, I = [], [], [], [], []; quad = lambda k: [k, k + 1, k + 2, k, k + 2, k + 3]; uni = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-6); P = pontos_da_copa(F, 70000); vol = Volume(P); cen = np.array([0, (P[:, 1].min() + P[:, 1].max()) / 2, 0]) if tipo != 'palmeira' else np.array([.1, 7.1, 0]); cen[[0, 2]] = P[:, [0, 2]].mean(0)
    TI, TV, TN, k0 = [], [], [], 0                                  # madeira primeiro: tapa o que vem atrás
    for ob, alvo in madeira(tipo, M):
        v, f = enxuga(ob, alvo); n = np.zeros_like(v); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        for j in range(3):
            np.add.at(n, f[:, j], g)
        TV.append(v); TN.append(uni(n)); TI.append(f + k0); k0 += len(v)
    V = [v for a in TV for v in a]; N = [n for a in TN for n in a]; U = [(0, 0)] * len(V); T = [1] * len(V); I = [int(i) for a in TI for i in a.ravel()]
    if tipo == 'palmeira':
        c, l = FAIXAS['palma']
        for k in range(26):
            a = k * 2.39996; el = [1.05, .72, .40, .05][k % 4] + r.uniform(-.1, .1); p = np.array([.12, 7.1, 0.]); d = np.array([math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)]); la = np.array([-math.sin(a), 0, math.cos(a)]); c1 = 3.05; seg = 5; pts = [p]
            for s in range(seg):
                p = p + d * c1 / seg; pts.append(p); d = uni(d + np.array([0, -.36, 0]))
            for lado in (-1, 1):                                    # as duas metades caem um pouco: forma de telhado
                for s in range(seg):
                    k1 = len(V); q0, q1 = pts[s], pts[s + 1]; ab = la * lado * .70 + np.array([0, -.20, 0])
                    for q_, x_, y_ in ((q0, s / seg, .5), (q1, (s + 1) / seg, .5), (q1 + ab, (s + 1) / seg, .5 - .5 * lado), (q0 + ab, s / seg, .5 - .5 * lado)):
                        V.append(q_); U.append(((c + 2 * x_) / 8, (l + .06 + .88 * y_) / 4)); N.append(uni(np.array([0, 1., 0]) * .7 + la * lado * .3 + (q_ - cen) / 5)); T.append(0)
                    I += quad(k1)
    else:
        cel, lado = FOLHAS[tipo.replace('carvalho2', 'carvalho')], TAM[tipo.replace('carvalho2', 'carvalho')]; e = 4; G = nd.gaussian_filter(vol.g, e); gr = np.stack(np.gradient(G), -1); def_ = lambda q: gr[tuple(np.clip(((q - vol.o) / vol.l).astype(int), 0, np.array(vol.g.shape) - 1).T)]
        cand = P[r.permutation(len(P))[:9000]]; ab = np.mean([vol.passa(cand, d, .55, 5) for d in CEUS], 0); lat = np.max([vol.passa(cand, d, .55, 5) for d in ((1, .1, 0), (-1, .1, 0), (0, .1, 1), (0, .1, -1), (0, 1, 0), (0, -1, 0))], 0); peso = (lat ** 1.5 + .06); ordem = np.argsort(-(r.rand(len(cand)) ** (1 / peso))); a, b = .05, 3.0
        for _ in range(14):                                         # distância entre cartões que dá a quantidade pedida
            m = (a + b) / 2; ok = []; g = {}
            for i in ordem:
                c = cand[i]; ch = tuple((c / m).astype(int))
                if all(((c - q) ** 2).sum() > m * m for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for q in g.get((ch[0] + dx, ch[1] + dy, ch[2] + dz), ())):
                    ok.append(i); g.setdefault(ch, []).append(c)
            a, b = (m, b) if len(ok) > CARTOES[tipo] else (a, m)
        ok = sorted(ok, key=lambda i: -lat[i]); fora = uni(-uni(def_(cand)) * 1.0 + uni(cand - cen) * .5)
        for i in ok:
            c, o = cand[i], fora[i]; s = lado * r.uniform(.88, 1.16) * (.80 + .20 * lat[i])
            if tipo in EM_PE:
                h = uni(o * [1, .15, 1] + r.normal(size=3) * .22); up = uni(np.array([0, 1, 0]) + o * [1, 0, 1] * (.22 if tipo != 'arbusto' else .45) + r.normal(size=3) * .07); n = uni(h - up * (h @ up)); u = np.cross(up, n); s *= 1.05
            else:
                n = uni(o * (1 if tipo != 'pinheiro' else .55) + np.array([0, .15 if tipo != 'pinheiro' else .75, 0]) + r.normal(size=3) * .34); up = np.array([0, 1, 0]) + o * .3 + r.normal(size=3) * .35; up = uni(up - n * (up @ n)); u = np.cross(up, n)
            x, y = cel[r.randint(0, len(cel))]; k = len(V); vira = r.rand() < .5; c = c - o * s * .10
            for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = c + u * s / 2 * a_ + up * s / 2 * b_; V.append(q); e_ = 1 / 256; U.append(((x + (.5 + (.5 - e_) * a_ * (-1 if vira else 1))) / 8, (y + .5 - (.5 - e_) * b_) / 4)); N.append(uni(o * .75 + uni(q - cen) * .45 + n * .30)); T.append(0)
            I += quad(k)
    V, N, T = np.array(V, 'f8'), np.array(N, 'f8'), np.array(T); S = vol.passa(V + N * .10, SOL, .34); C = np.mean([vol.passa(V + N * .10, d, .30) for d in CEUS], 0); pau = T > .5; C[pau] *= np.clip(.55 + V[pau, 1] * .5, 0, 1); R = np.load(os.path.join(TRAB, f'ret2_{tipo}.npz')); q = R['a']; m = (q[..., 3] > .5) & (q[..., 2] < .3); nl = np.clip((N @ SOL) * .62 + .38, 0, None); fo = ~pau; alvo = q[m][:, 0].mean(), q[m][:, 1].mean(); at = (S * nl)[fo].mean(), (C * (.72 + .28 * N[:, 1]))[fo].mean(); print(tipo, len(I) // 3, 'tri', len(V), 'vert', 'sol', round(float(at[0]), 3), '->', round(float(alvo[0]), 3), 'céu', round(float(at[1]), 3), '->', round(float(alvo[1]), 3), round(time.time() - t0), 's', flush=True)
    d = dict(pos=V.astype('f4') - np.array([R['pe'][0], 0, R['pe'][1]], 'f4') * 0, uv=np.array(U, 'f4'), nor=N.astype('f4'), sol=np.clip(S, 0, 1).astype('f4'), ceu=np.clip(C, 0, 1).astype('f4'), tronco=T, idx=np.array(I), alvo=np.array(alvo), pe=R['pe']); pickle.dump(d, open(os.path.join(TRAB, f'perto_{tipo}.pkl'), 'wb'))


# ------------------------------------------------------------------ arquivos do jogo

ARV = (2048, 2048)                                                   # retratos: onde fica cada planta (x, y, largura e altura de um dos 8 ângulos)
QUADROS = dict(cipreste=(0, 0, 128, 320), choupo=(1024, 0, 128, 320), palmeira=(0, 320, 256, 320), pinheiro=(0, 640, 256, 288), carvalho=(0, 928, 256, 288), carvalho2=(0, 1216, 256, 288), oliveira=(0, 1504, 256, 224), arbusto=(0, 1728, 256, 160), arbusto2=(0, 1888, 256, 160))
CLARO = .20                                                          # brilho médio de cada célula de folha


def dilata(a):
    """A cor continua para fora do recorte: sem auréola clara."""
    from scipy import ndimage as nd
    m = a[..., 3] > .35; i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); b = a.copy(); b[..., :3] = a[i[0], i[1], :3]; return b


def sr(a):
    return np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, 1) ** (1 / 2.4) - .055)


def junta():
    from PIL import Image
    from scipy import ndimage as nd
    A = np.zeros((1024, 2048, 4), 'f4'); info = {}
    def celula(a, x, y, f):
        a = dilata(a.astype('f4')); c = a[..., :3] * f; m = np.maximum(c.max(-1, keepdims=True), 1e-6); c = np.where(m > .8, c * (.8 + .2 * np.tanh((m - .8) / .2)) / m, c); h, w = a.shape[:2]; A[y:y + h, x:x + w] = np.dstack([sr(np.clip(c, 0, 1)), np.clip(a[..., 3] * 1.02, 0, 1)])
    for t, cel in FOLHAS.items():
        q = np.load(os.path.join(TRAB, f'ramo_{t}.npy')); q = q[np.argsort([-(a[..., 3] > .4).mean() for a in q])][:len(cel)]; f = CLARO / np.mean([lum(a[a[..., 3] > .5][:, :3]).mean() for a in q])
        for a, (x, y) in zip(q, cel):
            celula(a, x * 256, y * 256, f)
    for t, (x, y) in FAIXAS.items():
        a = np.load(os.path.join(TRAB, f'cap_{t}.npz'))['a']; f = CLARO / lum(a[a[..., 3] > .5][:, :3]).mean(); celula(a, x * 256, y * 256, f); info[t] = round(float(1 / f), 3)
    im = Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype('u1')); im.save(os.path.join(SAIDA, 'tex', 'folhas.webp'), quality=84, method=6, exact=True)
    B = np.zeros((ARV[1], ARV[0], 4), 'f4'); P = {}
    for t, (x, y, w, h) in QUADROS.items():
        z = np.load(os.path.join(TRAB, f'ret2_{t}.npz')); a, cor = z['a'], z['cor']
        for j in range(8):
            c = a[:, j * CW:(j + 1) * CW]; p_ = c.copy(); p_[..., :3] *= p_[..., 3:]; c = np.stack([np.asarray(Image.fromarray(p_[..., k]).resize((w, h), Image.BOX if (w, h) != (CW, CH) else Image.NEAREST)) for k in range(4)], -1).copy(); c[..., :3] /= np.maximum(c[..., 3:], 1e-3); al = c[..., 3]; af = np.clip(al + (al - nd.gaussian_filter(al, 1.2)) * .5, 0, 1); c[..., 3] = af; c = dilata(c); c[..., :2] = np.sqrt(np.clip(c[..., :2] / 1.5, 0, 1)); c[..., 2] = c[..., 2] > .5; c[[0, -1]] *= [1, 1, 1, 0]; c[:, [0, -1]] *= [1, 1, 1, 0]; B[y:y + h, x + j * w:x + (j + 1) * w] = c
        q = pickle.load(open(os.path.join(TRAB, f'perto_{t}.pkl'), 'rb')); fo = q['tronco'] < .5; nl = np.clip((q['nor'] @ SOL) * .62 + .38, 0, None); P[t] = q; k = float(lum(cor[0])) / (CLARO if t != 'palmeira' else CLARO); s = float(q['alvo'][0] / (q['sol'] * nl)[fo].mean()); u = float(q['alvo'][1] / (q['ceu'] * (.72 + .28 * q['nor'][:, 1]))[fo].mean()); ca = cor[1] if cor[1].sum() > .02 else np.array([.17, .125, .08]); q.update(tinta=[round(k * s, 4), round(k * u, 4)], folha=[round(float(v), 4) for v in cor[0]], casca=[round(float(v), 4) for v in ca], quadro=[x, y, w, h], dim=DIM[t]); print(t, len(q['idx']) // 3, 'tri', q['tinta'], q['folha'], q['casca'])
    ib = Image.fromarray((np.clip(B, 0, 1) * 255 + .5).astype('u1')); ib.save(os.path.join(SAIDA, 'tex', 'arvores.webp'), quality=82, method=6, exact=True); C = os.environ.get('CACHE_TEX', TRAB); G = []
    for n in ('bark_brown_01', 'pine_bark', None):                   # cascas em tons de cinza: comum, pinheiro, oliveira
        c = Image.open(os.path.join(C, f'ph_{n}_Diffuse_1k.jpg') if n else next(os.path.join(MODELOS, 'island_tree_02', d, f) for d in ('textures',) for f in os.listdir(os.path.join(MODELOS, 'island_tree_02', d)) if f == 'island_tree_02_diff_1k.jpg')).convert('L').resize((512, 512), Image.LANCZOS); a = np.asarray(c, 'f4') / 255; a = a ** 2.2; a = a / np.maximum(nd.gaussian_filter(a, 60, mode='wrap'), .02) * .5; G.append(np.clip(a, 0, 1))
    Image.fromarray((np.stack(G, -1) * 255).astype('u1')).save(os.path.join(SAIDA, 'tex', 'casca.webp'), quality=80, method=6)
    for n in ('folhas', 'arvores', 'casca'):
        print(n, os.path.getsize(os.path.join(SAIDA, 'tex', n + '.webp')) // 1024, 'KB')
    pickle.dump(dict(P=P, faixas=info), open(os.path.join(TRAB, 'plantas3d.pkl'), 'wb')); f = Image.new('RGB', (2048, 3072), (120, 145, 185)); f.paste(im, (0, 0), im); v = np.zeros_like(B)
    for t, (x, y, w, h) in QUADROS.items():
        s = (slice(y, y + h), slice(x, x + 8 * w)); b = B[s]; c = np.where(b[..., 2:3] > .5, P[t]['casca'], P[t]['folha']) * (b[..., :1] ** 2 * 1.5 * np.array([3.2, 2.9, 2.4]) + b[..., 1:2] ** 2 * 1.5 * np.array([.75, .9, 1.2])); v[s] = np.dstack([sr(np.clip(c, 0, 1)), b[..., 3]])
    v = Image.fromarray((np.clip(v, 0, 1) * 255).astype('u1')); f.paste(v, (0, 1024), v); f.save(os.path.join(TRAB, 'plantas_p.png'))


if __name__ == '__main__':
    f = sys.argv[1]
    if f == 'baixa':
        baixa(['island_tree_02', 'tree_small_02', 'searsia_lucida', 'pine_sapling_small', 'grass_medium_01', 'grass_medium_02', 'shrub_01', 'shrub_03', 'shrub_04', 'dandelion_01', 'weed_plant_02'])
    elif f == 'junta':
        junta()
    else:
        for t in sys.argv[2:]:
            globals()[f](t)
