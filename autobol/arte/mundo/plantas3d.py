# Árvores e lavouras. Duas versões de cada árvore: a de perto, feita de tufos de folhas (malha exportada), e a de longe, um retrato em 8 ângulos com a
# luz separada em sol / céu / tronco, para o jogo poder mudar a hora do dia. Uso: plantas3d.py i/n (partes em paralelo) ou plantas3d.py oliveira (só o retrato dela), depois plantas3d.py junta
from base import *  # noqa
import json, pickle
import numpy as np

TIPOS = ['cipreste', 'pinheiro', 'oliveira', 'carvalho', 'choupo', 'palmeira', 'arbusto']
DIM = dict(cipreste=(3.0, 11.8), pinheiro=(10.4, 11.6), oliveira=(6.4, 5.4), carvalho=(9.6, 9.2), choupo=(4.6, 14.6), palmeira=(6.4, 9.6), arbusto=(3.9, 2.4))   # quadro do retrato: largura, altura (m)
CW, CH = 256, 320; SOL = np.array([-.55, .62, .56]); SOL = SOL / np.linalg.norm(SOL)
ATLAS = dict(carvalho=(0, 0, 256, 256), pinheiro=(256, 0, 256, 256), oliveira=(512, 0, 256, 256), cipreste=(768, 0, 256, 256), palma=(0, 256, 512, 256), capim=(512, 256, 256, 256), vinha=(0, 512, 512, 256), girassol=(512, 512, 512, 256), sebe=(0, 768, 512, 256), trigo=(512, 768, 512, 256), arbusto=(768, 256, 256, 256))


def esfera(r, n):
    v = r.normal(size=(n, 3)); return v / np.linalg.norm(v, axis=1, keepdims=True)


def bolas(tipo, r):
    """Tufos da copa: centro (x, y para cima, z) e raios."""
    if tipo == 'cipreste':
        t = np.linspace(.03, .97, 17); R = 1.18 * np.minimum(1, (t + .05) / .15) ** .7 * (1 - t) ** .55 * 1.12; return [((r.uniform(-.1, .1), .5 + a * 10.8, r.uniform(-.1, .1)), (q, .85, q)) for a, q in zip(t, R)]
    if tipo == 'choupo':
        t = np.linspace(.12, .96, 20); return [((r.uniform(-.55, .55), .6 + a * 13.2, r.uniform(-.55, .55)), (q * r.uniform(.8, 1.1), 1.0, q * r.uniform(.8, 1.1))) for a, q in zip(t, 1.55 * np.sin(np.clip(t * 1.05, 0, 1) * math.pi) ** .6 + .25)]
    if tipo == 'pinheiro':
        s = [((0, 9.6, 0), (2.4, 1.0, 2.4))]
        for k in range(8):
            a = k * 2 * math.pi / 8 + r.uniform(-.2, .2); d = r.uniform(2.3, 3.1); s.append(((d * math.cos(a), 9.0 + r.uniform(-.25, .45), d * math.sin(a)), (1.75 * r.uniform(.85, 1.1), .95, 1.75 * r.uniform(.85, 1.1))))
        return s
    if tipo == 'carvalho':
        s = [((0, 5.6, 0), (2.6, 2.3, 2.6)), ((.2, 7.1, .1), (1.9, 1.5, 1.9))]
        for k in range(11):
            a = k * 2.4 + r.uniform(-.3, .3); d = r.uniform(1.9, 2.8); s.append(((d * math.cos(a), r.uniform(3.7, 6.3), d * math.sin(a)), (1.55 * r.uniform(.85, 1.2), 1.25, 1.55 * r.uniform(.85, 1.2))))
        return s
    if tipo == 'oliveira':
        s = [((0, 3.4, 0), (1.15, .85, 1.15))]
        for k in range(8):
            a = k * 2.4 + r.uniform(-.3, .3); d = r.uniform(1.0, 1.55); s.append(((d * math.cos(a), r.uniform(2.2, 3.6), d * math.sin(a)), (.85 * r.uniform(.8, 1.15), .65, .85 * r.uniform(.8, 1.15))))
        return s
    return [((r.uniform(-.75, .75), .75 + r.uniform(-.15, .35), r.uniform(-.75, .75)), (.75 * r.uniform(.8, 1.15), .62, .75)) for k in range(6)]


def tronco(tipo, r):
    """Galhos: (p0, p1, r0, r1)."""
    if tipo == 'cipreste':
        return [((0, 0, 0), (0, 1.2, 0), .17, .14)]
    if tipo == 'choupo':
        return [((0, 0, 0), (0, 8, 0), .24, .12), ((0, 3, 0), (.5, 6.5, .2), .09, .04)]
    if tipo == 'pinheiro':
        g = [((0, 0, 0), (.18, 3.2, .05), .34, .27), ((.18, 3.2, .05), (0, 7.2, 0), .27, .21)]; c = bolas(tipo, np.random.RandomState(1))[1:]; return g + [((0, 6.6 + .2 * (k % 3), 0), (p[0] * .85, p[1] - .4, p[2] * .85), .13, .05) for k, (p, _) in enumerate(c)]
    if tipo == 'carvalho':
        g = [((0, 0, 0), (0, 2.6, 0), .38, .30)]; return g + [((0, 2.3 + .2 * (k % 3), 0), (2.2 * math.cos(k * 1.26), 5.2 + .4 * (k % 2), 2.2 * math.sin(k * 1.26)), .17, .06) for k in range(5)]
    if tipo == 'oliveira':
        g = [((0, 0, 0), (.12, .85, .05), .30, .22)]; return g + [((.12, .8, .05), (1.0 * math.cos(k * 2.1), 2.7, 1.0 * math.sin(k * 2.1)), .15, .05) for k in range(3)]
    if tipo == 'palmeira':
        return [((0, 0, 0), (.15, 3.5, 0), .24, .19), ((.15, 3.5, 0), (.1, 7.1, 0), .19, .17)]
    return [((0, 0, 0), (0, .5, 0), .05, .03)]


def folhas(tipo, r):
    """Folhas de verdade para o retrato: quads pequenos. Devolve vértices (n, 4, 3)."""
    if tipo == 'palmeira':
        Q = []
        for k in range(34):
            a = k * 2.4; el = r.uniform(-.35, 1.15) if k > 8 else r.uniform(.7, 1.3); L = 3.1 * r.uniform(.85, 1.05); p = np.array([.1, 7.15, 0.]); d = np.array([math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)])
            for s in range(26):
                q = p + d * L / 26; lado = np.cross(d, [0, 1, 0]); lado /= max(np.linalg.norm(lado), 1e-6); c = .55 * math.sin(math.pi * min(1, (s + 2) / 27)) ** .7
                for z in (-1, 1):
                    t = p + lado * z * c + d * .22 - np.array([0, .16 * c, 0]); w = d * .035; Q.append([p - w, p + w, t + w * .4, t - w * .4])
                p = q; d = d + np.array([0, -.055 - .012 * s * .3, 0]); d /= np.linalg.norm(d)
        return np.array(Q)
    B = bolas(tipo, np.random.RandomState(1)); n = dict(cipreste=15000, pinheiro=17000, oliveira=6500, carvalho=17000, choupo=11000, arbusto=5000)[tipo]; tam = dict(cipreste=.13, pinheiro=.20, oliveira=.15, carvalho=.22, choupo=.18, arbusto=.13)[tipo]; ar = np.array([a[0] * a[1] + a[1] * a[2] + a[0] * a[2] for _, a in B]); q = r.choice(len(B), n, p=ar / ar.sum()); C = np.array([b[0] for b in B])[q]; R = np.array([b[1] for b in B])[q]; d = esfera(r, n); P = C + d * R * (1 - .42 * r.rand(n)[:, None] ** 1.6) * (1 + .14 * r.normal(size=(n, 1)))
    N = d * .8 + esfera(r, n) * .7; N /= np.linalg.norm(N, axis=1, keepdims=True); U = np.cross(N, esfera(r, n)); U /= np.linalg.norm(U, axis=1, keepdims=True); V = np.cross(N, U)
    if tipo == 'cipreste':
        V = np.array([0, 1., 0]) + d * .25 + .18 * r.normal(size=(n, 3)); V /= np.linalg.norm(V, axis=1, keepdims=True); U = np.cross(V, N); U /= np.maximum(np.linalg.norm(U, axis=1, keepdims=True), 1e-6)
    a = tam * r.uniform(.7, 1.3, (n, 1)); b = a * dict(cipreste=2.2, oliveira=1.9, pinheiro=1.0).get(tipo, 1.25); return np.stack([P - U * a / 2 - V * b / 2, P + U * a / 2 - V * b / 2, P + U * a / 2 + V * b / 2, P - U * a / 2 + V * b / 2], 1)


def cena_nova():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.use_denoising = False; s.render.film_transparent = True; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'; s.cycles.max_bounces = 3; s.cycles.transparent_max_bounces = 8; s.cycles.filter_width = 1.2; s.render.threads_mode = 'FIXED'; s.render.threads = 1; s.world = bpy.data.worlds.new('m'); return s


def malha_bl(nome, V, F, mat, cor=None):
    import bpy
    m = bpy.data.meshes.new(nome); V = np.asarray(V, 'f4').reshape(-1, 3); m.from_pydata([(a, -c, b) for a, b, c in V], [], F); m.materials.append(mat)
    if cor is not None:
        k = m.color_attributes.new('cor', 'FLOAT_COLOR', 'POINT'); k.data.foreach_set('color', np.concatenate([np.asarray(cor, 'f4'), np.ones((len(cor), 1), 'f4')], 1).ravel())
    o = bpy.data.objects.new(nome, m); bpy.context.scene.collection.objects.link(o); return o


def material(nome, alb, trans=0.0, atrib=False):
    import bpy
    m = bpy.data.materials.new(nome); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); o = n.new('ShaderNodeOutputMaterial'); d = n.new('ShaderNodeBsdfDiffuse'); t = n.new('ShaderNodeBsdfTranslucent'); x = n.new('ShaderNodeMixShader'); x.inputs[0].default_value = trans; l.new(d.outputs[0], x.inputs[1]); l.new(t.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs[0])
    if atrib:
        a = n.new('ShaderNodeVertexColor'); a.layer_name = 'cor'; l.new(a.outputs[0], d.inputs[0]); l.new(a.outputs[0], t.inputs[0])
    else:
        d.inputs[0].default_value = t.inputs[0].default_value = (alb, alb, alb, 1)
    return m


def tubos(G, n=7):
    V, F = [], []
    for p0, p1, r0, r1 in G:
        p0, p1 = np.array(p0, 'f8'), np.array(p1, 'f8'); e = p1 - p0; e /= np.linalg.norm(e); a = np.cross(e, [1, 0, .3]); a /= np.linalg.norm(a); b = np.cross(e, a); k = len(V)
        for p, r in ((p0, r0), (p1, r1)):
            V += [p + (a * math.cos(2 * math.pi * i / n) + b * math.sin(2 * math.pi * i / n)) * r for i in range(n)]
        F += [(k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + n + i) for i in range(n)]
    return V, F


def le16(arq):
    """PNG de 16 bits lido pelo próprio Blender (o Pillow reduz para 8)."""
    import bpy
    im = bpy.data.images.load(arq); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1]


def camera(larg, alt, az, cy, W, H):
    import bpy
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; s.render.resolution_x, s.render.resolution_y = W, H; s.render.resolution_percentage = 100; c.ortho_scale = max(larg, alt); c.sensor_fit = 'VERTICAL' if alt >= larg else 'HORIZONTAL'; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
    # o quadro tem proporção própria: o ponto deixa de ser quadrado
    px, py = larg / W, alt / H
    if px > py:
        s.render.pixel_aspect_x, s.render.pixel_aspect_y = px / py, 1; c.sensor_fit = 'VERTICAL'; c.ortho_scale = alt
    else:
        s.render.pixel_aspect_x, s.render.pixel_aspect_y = 1, py / px; c.sensor_fit = 'HORIZONTAL'; c.ortho_scale = larg
    # az: de onde se olha, no plano x-z do jogo. Um pouco de cima
    el = math.radians(6); d = 60; x, y, z = d * math.cos(el) * math.sin(az), cy + d * math.sin(el), d * math.cos(el) * math.cos(az); o.location = (x, -z, y); import mathutils; o.rotation_euler = (mathutils.Vector((0, 0, cy)) - o.location).to_track_quat('-Z', 'Y').to_euler(); return o


def retrato(tipo):
    """8 ângulos x (sol, céu, tronco)."""
    import bpy
    r = np.random.RandomState(1); s = cena_nova(); f = material('f', .8, .35); t = material('t', .8); Q = folhas(tipo, np.random.RandomState(2)); malha_bl('folhas', Q, [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(len(Q))], f); V, F = tubos(tronco(tipo, r)); tr = malha_bl('tronco', V, F, t); g = 40; malha_bl('chao', [(-g, 0, -g), (-g, 0, g), (g, 0, g), (g, 0, -g)], [(0, 1, 2, 3)], material('c', .3)).visible_camera = False
    l = bpy.data.lights.new('sol', 'SUN'); l.energy = math.pi; l.angle = .03; o = bpy.data.objects.new('sol', l); s.collection.objects.link(o); import mathutils; o.rotation_euler = mathutils.Vector((-SOL[0], SOL[2], -SOL[1])).to_track_quat('-Z', 'Y').to_euler(); w = s.world; w.use_nodes = True; bg = w.node_tree.nodes['Background']; L, A = DIM[tipo]; sai = np.zeros((CH, CW * 8, 4), 'f4')
    for k in range(8):
        c = camera(L, A, k * math.pi / 4, A / 2 - .12, CW, CH); P = []
        for passe in ('sol', 'ceu', 'mascara'):
            l.energy = math.pi if passe == 'sol' else 0; bg.inputs[1].default_value = 1 if passe == 'ceu' else 0; bg.inputs[0].default_value = (1, 1, 1, 1); s.cycles.samples = 28 if passe != 'mascara' else 16; vl = bpy.context.view_layer
            if passe == 'mascara':
                for m, e in ((f, 0), (t, 1)):
                    n = m.node_tree.nodes; em = n.get('em') or n.new('ShaderNodeEmission'); em.name = 'em'; em.inputs[0].default_value = (e, e, e, 1); out = [q for q in n if q.type == 'OUTPUT_MATERIAL'][0]; ant = out.inputs[0].links[0].from_socket; m['ant'] = ant.node.name; m.node_tree.links.new(em.outputs[0], out.inputs[0])
            arq = os.path.join(TRAB, f'a_{tipo}_{k}_{passe}.png'); s.render.filepath = arq; bpy.ops.render.render(write_still=True); P.append(le16(arq)); os.remove(arq)
            if passe == 'mascara':
                for m in (f, t):
                    n = m.node_tree.nodes; out = [q for q in n if q.type == 'OUTPUT_MATERIAL'][0]; m.node_tree.links.new(n[m['ant']].outputs[0], out.inputs[0])
        a = P[0][..., 3]; q = np.stack([P[0][..., 0] / .8, P[1][..., 0] / .8, P[2][..., 0]], -1) / np.maximum(a, 1e-3)[..., None]; sai[:, k * CW:(k + 1) * CW] = np.dstack([np.clip(q, 0, 1), a]); bpy.data.objects.remove(c)
    np.save(os.path.join(TRAB, f'ret_{tipo}.npy'), sai)


# ------------------------------------------------------------------ tufos e fileiras (cor pronta, com a própria sombra)

def forma(tipo):
    """Contorno de uma folha no plano (u, v), da base para a ponta."""
    if tipo == 'carvalho':
        t = np.linspace(0, 1, 9); w = .30 * np.sin(t * math.pi) ** .8 * (1 + .30 * np.cos(t * 6 * math.pi)); return np.concatenate([np.stack([w, t], 1), np.stack([-w, t], 1)[::-1][1:-1]])
    if tipo == 'vinha':
        a = np.linspace(-math.pi / 2, 1.5 * math.pi, 16)[:-1]; q = .46 * (1 + .22 * np.cos(5 * (a - math.pi / 2))); return np.stack([q * np.cos(a), .45 + q * np.sin(a)], 1)
    t = np.linspace(0, 1, 6); w = dict(oliveira=.11, cipreste=.10, agulha=.018, capim=.03).get(tipo, .2) * np.sin(np.clip(t * .97 + .03, 0, 1) * math.pi) ** .7; return np.concatenate([np.stack([w, t], 1), np.stack([-w, t], 1)[::-1][1:-1]])


def espalha_folhas(P, D, N, tam, f, cor, r, var=.16):
    """Uma folha por ponto: D = para onde cresce, N = face."""
    D = D / np.linalg.norm(D, axis=1, keepdims=True); U = np.cross(D, N); U /= np.maximum(np.linalg.norm(U, axis=1, keepdims=True), 1e-6); N = np.cross(U, D); k = len(f); V = P[:, None] + (U[:, None] * f[None, :, :1] + D[:, None] * f[None, :, 1:2]) * tam[:, None, None] + N[:, None] * (np.abs(f[None, :, :1]) * .35 * tam[:, None, None]); c = np.asarray(cor)[None] * (1 + var * r.normal(size=(len(P), 1))) * (1 + .5 * var * r.normal(size=(len(P), 3))); return V.reshape(-1, 3), [tuple(range(k * i, k * i + k)) for i in range(len(P))], np.repeat(np.clip(c, .01, 1), k, 0)


def quadro(nome):
    """Renderiza uma célula do atlas de folhagem."""
    import bpy, mathutils
    x, y, w, h = ATLAS[nome]; s = cena_nova(); r = np.random.RandomState(9); m = material('m', .5, .3, True); L = lambda c: np.array([((int(c[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]); larg, alt = (w / h, 1.0); pecas = []
    def poe(P, D, N, tam, f, cor, var=.16):
        pecas.append(espalha_folhas(np.asarray(P), np.asarray(D), np.asarray(N), np.asarray(tam), forma(f), L(cor), r, var))
    def haste(G, cor):
        V, F = tubos(G, 5); pecas.append((np.array(V), F, np.tile(L(cor), (len(V), 1))))
    if nome in ('carvalho', 'oliveira', 'arbusto'):
        n = dict(carvalho=230, oliveira=330, arbusto=300)[nome]; a = r.uniform(0, 2 * math.pi, n); q = np.sqrt(r.rand(n)) * .43; P = np.stack([q * np.cos(a), .5 + q * np.sin(a), r.uniform(-.12, .12, n) + .16 * (1 - q / .45)], 1); D = np.stack([np.cos(a), np.sin(a), 0 * a], 1) * .8 + r.normal(size=(n, 3)) * .6; N = np.array([0, 0, 1.]) + r.normal(size=(n, 3)) * .55; poe(P, D, N, r.uniform(.7, 1.25, n) * dict(carvalho=.135, oliveira=.15, arbusto=.10)[nome], dict(carvalho='carvalho', oliveira='oliveira', arbusto='larga')[nome], '#b9c08a' if nome == 'carvalho' else '#c3c6a4' if nome == 'oliveira' else '#b4ba84'); haste([((0, .5, -.1), (.4 * math.cos(k * 1.1), .5 + .4 * math.sin(k * 1.1), -.02), .012, .005) for k in range(6)], '#6d5a44')
    elif nome == 'pinheiro':
        for k in range(46):
            a = r.uniform(0, 2 * math.pi); q = math.sqrt(r.rand()) * .33; c = np.array([q * math.cos(a), .5 + q * math.sin(a), r.uniform(-.1, .12)]); n = 34; d = esfera(r, n) + np.array([math.cos(a), math.sin(a) + .5, .5]) * .5; poe(np.tile(c, (n, 1)), d, esfera(r, n), r.uniform(.10, .16, n), 'agulha', '#a9b678', .2)
    elif nome == 'cipreste':
        n = 620; u = r.uniform(-1, 1, n); v = r.rand(n); P = np.stack([u * .30 * np.sin(np.clip(v * .92 + .08, 0, 1) * math.pi) ** .6, .06 + v * .80, r.uniform(-.06, .06, n)], 1); D = np.stack([u * .35, np.ones(n), r.normal(size=n) * .25], 1) + r.normal(size=(n, 3)) * .14; poe(P, D, np.array([0, 0, 1.]) + r.normal(size=(n, 3)) * .5, r.uniform(.08, .16, n), 'cipreste', '#a7b283', .2)
    elif nome == 'palma':
        n = 150; t = np.linspace(.02, .99, n // 2); eixo = np.stack([-.95 + 1.86 * t, .5 + .12 * np.sin(t * 2.4), 0 * t], 1); c = .42 * np.sin(np.clip(t * .93 + .07, 0, 1) * math.pi) ** .6 + .03
        for z in (-1, 1):
            poe(eixo, np.stack([.75 + 0 * t, z * np.ones_like(t), -.15 + 0 * t], 1), np.tile([0, 0, 1.], (len(t), 1)) + r.normal(size=(len(t), 3)) * .2, c * 1.02, 'capim', '#b7bf7c', .12)
        haste([(eixo[i], eixo[i + 6], .014 * (1 - i / 80), .014 * (1 - (i + 6) / 80)) for i in range(0, 68, 6)], '#a79a5e')
    elif nome in ('capim', 'trigo'):
        n = 150 if nome == 'capim' else 620; X = r.uniform(-.36, .36, n) if nome == 'capim' else r.uniform(-1.0, 1.0, n); al = r.uniform(.45, .92, n) * (np.cos(X / .42 * 1.2) * .5 + .5 if nome == 'capim' else 1); poe(np.stack([X, 0 * X - .02, r.uniform(-.08, .08, n)], 1), np.stack([r.normal(size=n) * .16 + X * (.7 if nome == 'capim' else .03), np.ones(n), r.normal(size=n) * .1], 1), np.array([0, 0, 1.]) + r.normal(size=(n, 3)) * .4, al, 'capim', '#c9bd7c' if nome == 'capim' else '#dcc078', .14)
    elif nome in ('vinha', 'sebe'):
        if nome == 'vinha':
            haste([((k * .5 - 1 + .02, 0, 0), (k * .5 - 1 + .02, .34, .02), .022, .016) for k in range(1, 4)] + [((k - 1, 0, -.04), (k - 1, .98, -.04), .022, .02) for k in (0, 1, 2)] + [((-1, h_, -.03), (1, h_, -.03), .006, .006) for h_ in (.42, .66, .9)], '#8a7355')
        n = 900 if nome == 'vinha' else 1900; X = r.uniform(-1.04, 1.04, n); b = .34 if nome == 'vinha' else .0; t = r.rand(n); H = b + (.90 + .07 * np.sin(X * 9) + .05 * np.sin(X * 23) - b) * t ** .9; P = np.stack([X, H - .05, r.uniform(-.09, .09, n)], 1); poe(P, np.stack([r.normal(size=n) * .8, r.normal(size=n) * .7 + .2, r.normal(size=n) * .3], 1), np.array([0, 0, 1.]) + r.normal(size=(n, 3)) * .55, r.uniform(.07, .125, n) * (1 if nome == 'vinha' else .8), 'vinha' if nome == 'vinha' else 'larga', '#a9b560' if nome == 'vinha' else '#98a565', .18)
        if nome == 'vinha':
            for k in range(26):
                x_, y_ = r.uniform(-.95, .95), r.uniform(.33, .5)
                for q in range(16):
                    p = np.array([x_, y_, .1]) + np.array([r.normal() * .017, -q * .0055, r.normal() * .012]); a = np.linspace(0, 2 * math.pi, 7)[:-1]; pecas.append((np.stack([p[0] + .012 * np.cos(a), p[1] + .012 * np.sin(a), p[2] + 0 * a], 1), [tuple(range(6))], np.tile(L('#4a2f4f') * r.uniform(.7, 1.3), (6, 1))))
    elif nome == 'girassol':
        for k in range(15):
            x_ = -.96 + k * .135 + r.uniform(-.03, .03); al = r.uniform(.70, .86); z = r.uniform(-.06, .06); haste([((x_, 0, z), (x_ + .01, al, z), .010, .008)], '#8f9a4a'); n = 7; h_ = np.linspace(.18, al - .12, n); s_ = np.where(np.arange(n) % 2, 1, -1); poe(np.stack([x_ + 0 * h_, h_, z + 0 * h_], 1), np.stack([s_ * 1.0, .15 + 0 * h_, .4 + 0 * h_], 1), np.array([0, .8, .6]) + r.normal(size=(n, 3)) * .2, r.uniform(.12, .17, n), 'larga', '#93a34a', .1); c = np.array([x_ + .01, al, z + .05]); a = np.linspace(0, 2 * math.pi, 17)[:-1]; poe(np.tile(c, (16, 1)) + np.stack([np.cos(a), np.sin(a), 0 * a], 1) * .034, np.stack([np.cos(a), np.sin(a), .12 + 0 * a], 1), np.tile([0, 0, 1.], (16, 1)), np.full(16, .062), 'oliveira2', '#f4be2a', .06); a = np.linspace(0, 2 * math.pi, 13)[:-1]; pecas.append((np.stack([c[0] + .042 * np.cos(a), c[1] + .042 * np.sin(a), c[2] + .012 + 0 * a], 1), [tuple(range(12))], np.tile(L('#5a3a1e'), (12, 1))))
    for i, (V, F, c) in enumerate(pecas):
        malha_bl(f'p{i}', V, F, m, c)
    l = bpy.data.lights.new('sol', 'SUN'); l.energy = 2.3; l.angle = .15; o = bpy.data.objects.new('sol', l); s.collection.objects.link(o); d = np.array([-.45, .75, .65]); o.rotation_euler = mathutils.Vector((-d[0], d[2], -d[1])).to_track_quat('-Z', 'Y').to_euler(); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = .55; s.cycles.samples = 64
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2.0 if w > h else 1.0; c.sensor_fit = 'HORIZONTAL'; k = bpy.data.objects.new('c', c); s.collection.objects.link(k); s.camera = k; k.location = (0, -10, .5); k.rotation_euler = (math.pi / 2, 0, 0); s.render.resolution_x, s.render.resolution_y = w, h; arq = os.path.join(TRAB, f'q_{nome}.png'); s.render.filepath = arq; bpy.ops.render.render(write_still=True); a = le16(arq); os.remove(arq); np.save(os.path.join(TRAB, f'fol_{nome}.npy'), a)


# ------------------------------------------------------------------ malha de perto

MIOLO = dict(cipreste=(.72, .90), choupo=(.50, .84), carvalho=(.60, .66), pinheiro=(.62, .42), arbusto=(.60, .62), oliveira=(.50, .48))      # tamanho do miolo em relação à copa: largura, altura


def densidade(B, P, d, passos=14, alc=7.0):
    """Quanto de copa existe no caminho de cada ponto na direção d."""
    T = np.zeros(len(P))
    for t in np.linspace(.35, alc, passos):
        Q = P + d * t; m = np.zeros(len(P))
        for c, a in B:
            m = np.maximum(m, (((Q - np.array(c)) / np.array(a)) ** 2).sum(1) < 1)
        T += m * alc / passos
    return T


def perto(tipo):
    """Cartões de folhas com normal arredondada, sol e céu por vértice. Devolve dict de listas."""
    r = np.random.RandomState(6); V, U, N, S, C, M, I = [], [], [], [], [], [], []; B = bolas(tipo, np.random.RandomState(1)) if tipo != 'palmeira' else []; cel = {'choupo': 'carvalho', 'palmeira': 'palma'}.get(tipo, tipo); x, y, w, h = ATLAS[cel]; uv = np.array([[x, y + h], [x + w, y + h], [x + w, y], [x, y]]) / 1024.0; cen = np.mean([b[0] for b in B], 0) if B else np.array([0, 7.1, 0.])
    def cartao(q, n, gira=True):
        k = len(V); t = uv if not gira or r.rand() < .5 else uv[[1, 0, 3, 2]]
        for p, a, m in zip(q, t, n):
            V.append(p); U.append(a); N.append(m / np.linalg.norm(m)); M.append(0)
        I.extend([k, k + 1, k + 2, k, k + 2, k + 3])
    if tipo == 'palmeira':
        for k in range(15):
            a = k * 2.4; el = [.9, .55, .15][k % 3] + r.uniform(-.1, .1); p = np.array([.1, 7.1, 0.]); d = np.array([math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)]); la = np.array([-math.sin(a), 0, math.cos(a)]); L = 3.0; seg = 4; pts = [p]
            for s in range(seg):
                p = p + d * L / seg; pts.append(p); d = d + np.array([0, -.42, 0]); d /= np.linalg.norm(d)
            for s in range(seg):
                q = [pts[s] - la * .75, pts[s + 1] - la * .75, pts[s + 1] + la * .75, pts[s] + la * .75]; k0 = len(V); e = np.array([[x + w * s / seg, y + h], [x + w * (s + 1) / seg, y + h], [x + w * (s + 1) / seg, y], [x + w * s / seg, y]]) / 1024
                for p_, u_ in zip(q, e):
                    V.append(p_); U.append(u_); N.append(np.array([0, 1., 0]) * .8 + (p_ - cen) / 4); M.append(0)
                I.extend([k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3])
    else:
        nc = dict(cipreste=92, pinheiro=84, oliveira=64, carvalho=112, choupo=88, arbusto=26)[tipo]; tam = dict(cipreste=1.55, pinheiro=2.5, oliveira=1.5, carvalho=2.35, choupo=1.75, arbusto=1.2)[tipo]; ar = np.array([a[0] * a[1] + a[0] * a[2] for _, a in B]); cont = np.maximum(1, np.round(ar / ar.sum() * nc)).astype(int)
        for (c, a), m in zip(B, cont):
            for k in range(m):
                g = (k + r.rand()) * 2.4; e = 1 - 2 * (k + .5) / m if m > 1 else r.uniform(-.2, .8); e = e * .8 + .12; d = np.array([math.cos(g) * math.sqrt(1 - e * e), e, math.sin(g) * math.sqrt(1 - e * e)])
                if tipo == 'cipreste':
                    d = np.array([math.cos(g), .12, math.sin(g)]); p = np.array(c) + d * np.array(a) * .62; up = np.array([-d[0] * .10, 1, -d[2] * .10]); u = np.cross(up, d); u /= np.linalg.norm(u); s = tam * r.uniform(.85, 1.15); fw = .62; q = [p - u * s * fw / 2 - up * s / 2, p + u * s * fw / 2 - up * s / 2, p + u * s * fw / 2 + up * s / 2, p - u * s * fw / 2 + up * s / 2]
                else:
                    p = np.array(c) + d * np.array(a) * .60; n = d + r.normal(size=3) * .38; n /= np.linalg.norm(n); u = np.cross(n, r.normal(size=3)); u /= np.linalg.norm(u); v = np.cross(n, u); s = tam * r.uniform(.8, 1.15) * (.75 + .25 * min(a[0] / 1.5, 1.2)); q = [p - u * s / 2 - v * s / 2, p + u * s / 2 - v * s / 2, p + u * s / 2 + v * s / 2, p - u * s / 2 + v * s / 2]
                cartao(q, [.75 * (z - np.array(c)) / np.array(a) + .45 * (z - cen) / 3 + d * .4 for z in q])
    if tipo in MIOLO:                                               # miolo fechado, para não ver o céu através da copa
        n, m = (7, 7) if tipo in ('cipreste', 'choupo') else (8, 5); k = len(V); lo = np.min([np.array(c) - a for c, a in B], 0); hi = np.max([np.array(c) + a for c, a in B], 0); f = MIOLO[tipo]
        for i in range(m + 1):
            t = i / m; el = (t - .5) * math.pi; yy = (lo[1] + hi[1]) / 2 + (hi[1] - lo[1]) / 2 * f[1] * (math.sin(el) if tipo not in ('cipreste', 'choupo') else 2 * t - 1)
            for j in range(n + 1):
                a = j / n * 2 * math.pi; d = np.array([math.cos(a), 0, math.sin(a)]); R0 = 0                      # raio da copa nesta altura e direção
                for q in np.linspace(.1, 6, 60):
                    if any((((np.array([0, yy, 0]) + d * q - np.array(c)) / np.array(e)) ** 2).sum() < 1 for c, e in B):
                        R0 = q
                q = R0 * f[0] * (1 if 0 < i < m else .02) * (1 + .10 * math.sin(j % n * 2.6 + i * 1.7)); V.append(np.array([0, yy, 0]) + d * q); U.append([(x + w * (.18 + .64 * abs(((j * 2 / n) % 2) - 1))) / 1024, (y + h * (.22 + .6 * abs(((i * 1.5 / m) % 2) - 1))) / 1024]); N.append(d + np.array([0, (2 * t - 1) * .8, 0])); M.append(.5)
        for i in range(m):
            for j in range(n):
                a = k + i * (n + 1) + j; I.extend([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2])
    P = np.array(V); Nn = np.array(N); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
    if B:
        S = np.exp(-densidade(B, P, SOL) * .55); C = np.mean([np.exp(-densidade(B, P, q / np.linalg.norm(q), 8, 5) * .45) for q in np.array([[0, 1, 0], [.7, .6, 0], [-.7, .6, 0], [0, .6, .7], [0, .6, -.7]])], 0)
    else:
        S = np.clip(.6 + .4 * (P[:, 1] - 6) / 2, .25, 1); C = np.clip(.55 + .45 * (P[:, 1] - 5.5) / 2.5, .3, 1)
    S, C = list(S), list(C); V2, F2 = tubos(tronco(tipo, r)[:6 if tipo in ('carvalho', 'pinheiro') else 4], 5); G = tronco(tipo, r)[:6 if tipo in ('carvalho', 'pinheiro') else 4]; k = len(V)
    for i, (p0, p1, r0, r1) in enumerate(G):
        c0, c1 = np.array(p0), np.array(p1)
        for j in range(10):
            p = V2[i * 10 + j]; V.append(p); n = p - (c0 if j < 5 else c1); N.append(n / np.linalg.norm(n)); U.append([(j % 5) / 5 * .8, p[1] * .4]); M.append(1); S.append(.35 if j >= 5 or i else .8); C.append(.45 if j >= 5 or i else .7)
    for f in F2:
        I.extend([k + f[0], k + f[2], k + f[1], k + f[0], k + f[3], k + f[2]])
    return dict(pos=np.array(V, 'f4'), uv=np.array(U, 'f4'), nor=np.concatenate([Nn, np.array(N[len(Nn):])]).astype('f4'), sol=np.array(S, 'f4'), ceu=np.array(C, 'f4'), tronco=np.array(M), idx=np.array(I))


def junta():
    from PIL import Image
    from scipy import ndimage as nd
    def dilata(a):                                                  # cor continua para fora do recorte: sem auréola clara
        m = a[..., 3] > .35; i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); b = a.copy(); b[..., :3] = a[i[0], i[1], :3]; return b
    sr = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, 1) ** (1 / 2.4) - .055)
    A = np.zeros((1024, 1024, 4), 'f4')
    for n, (x, y, w, h) in ATLAS.items():
        a = np.load(os.path.join(TRAB, f'fol_{n}.npy')); a[..., :3] /= np.maximum(a[..., 3:], 1e-3); a = dilata(a); a[..., :3] = sr(np.clip(a[..., :3] * (1.15 if n not in ('trigo', 'capim') else 1.0), 0, 1)); A[y:y + h, x:x + w] = a
    im = Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype('u1')); im.save(os.path.join(SAIDA, 'tex', 'folhas.webp'), quality=84, method=6, exact=True); R = np.zeros((CH * len(TIPOS), CW * 8, 4), 'f4')
    for k, t in enumerate(TIPOS):
        a = np.load(os.path.join(TRAB, f'ret_{t}.npy'))
        for j in range(8):
            c = a[:, j * CW:(j + 1) * CW]; c = dilata(c); c[..., :2] = np.sqrt(np.clip(c[..., :2], 0, 1)); c[[0, -1]] *= [1, 1, 1, 0]; c[:, [0, -1]] *= [1, 1, 1, 0]; R[k * CH:(k + 1) * CH, j * CW:(j + 1) * CW] = c
    ir = Image.fromarray((np.clip(R, 0, 1) * 255 + .5).astype('u1')); ir.save(os.path.join(SAIDA, 'tex', 'arvores.webp'), quality=86, method=6, exact=True)
    for n in ('folhas', 'arvores'):
        print(n, os.path.getsize(os.path.join(SAIDA, 'tex', n + '.webp')) // 1024, 'KB')
    P = {t: perto(t) for t in TIPOS}; pickle.dump(P, open(os.path.join(TRAB, 'plantas3d.pkl'), 'wb')); print({t: len(p['idx']) // 3 for t, p in P.items()})
    f = Image.new('RGB', (2048, 1160), (120, 150, 190)); f.paste(im, (0, 0), im); v = np.dstack([np.clip((R[..., :1] ** 2 * [1.0, .93, .78] + R[..., 1:2] ** 2 * [.30, .36, .46]) * (np.where(R[..., 2:3] > .5, [.42, .34, .26], [.36, .42, .19])), 0, 1), R[..., 3]]); v[..., :3] = sr(v[..., :3]); v = Image.fromarray((np.clip(v, 0, 1) * 255).astype('u1')); f.paste(v, (1024, 0), v); f.resize((1400, 793)).save(os.path.join(TRAB, 'plantas_p.png'))


if __name__ == '__main__':
    if sys.argv[1] == 'junta':
        junta()
    elif sys.argv[1] in TIPOS:
        for t in sys.argv[1:]:
            retrato(t)
    else:
        i, n = map(int, sys.argv[1].split('/')); T = [('r', t) for t in TIPOS] + [('q', q) for q in ATLAS]
        for k, (a, b) in enumerate(T):
            if k % n == i:
                (retrato if a == 'r' else quadro)(b)
