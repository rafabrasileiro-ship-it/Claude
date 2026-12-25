#!/usr/bin/env python3
"""Cenas do jogo no Blender/Cycles (garagem, capas dos planetas, ícone): lê as malhas .bin do jogo, os materiais da tabela e os modelos CC0.
Eixos do Blender: x = direita, y para dentro da cena, z para cima; as malhas do jogo têm y trocado de sinal (ver Gfx.Mesh)."""
import bpy, os, re, struct, sys, math, numpy as np
from mathutils import Matrix, Vector
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from materiais import M, NAMES
from compacta import abre
RAIZ = AQUI + '/..'; GL = RAIZ + '/app/src/main/assets/gl/'; DADOS = RAIZ + '/dados/src/main/assets/gl/'; JAVA = RAIZ + '/app/src/main/java/com/rafa/metalracing/'
PH = os.environ.get('PH', ''); TMP = os.environ.get('CENA_TMP', '/tmp')

def novo():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try: bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
    except Exception: pass
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    c.max_bounces = 6; c.diffuse_bounces = 3; c.glossy_bounces = 4; c.transmission_bounces = 4; c.sample_clamp_indirect = 6; c.caustics_reflective = c.caustics_refractive = False
    c.use_denoising = True; s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    _mat.clear(); _img.clear(); return s

# ------------------------------------------------------------------ texturas e materiais do jogo
_img, _mat = {}, {}
def camadas():
    """Salva as 18 camadas do pacote de materiais como PNG (cor+cobertura, normal, rugosidade), uma vez."""
    if os.path.exists(TMP + '/mat17_r.png'): return
    sys.argv = [sys.argv[0], PH, TMP]; import texturas as T
    from PIL import Image
    u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    for i, (d, m, n, r, a) in enumerate(T.mat_layers()):
        Image.fromarray(u8(np.concatenate([d[..., :3], m[..., None]], -1))).save(TMP + '/mat%d_a.png' % i); n = n / np.linalg.norm(n, axis=-1, keepdims=True); Image.fromarray(u8(n * .5 + .5)).save(TMP + '/mat%d_n.png' % i); Image.fromarray(u8(r)).save(TMP + '/mat%d_r.png' % i)
def img(p, cor=True):
    k = (p, cor)
    if k not in _img:
        im = bpy.data.images.load(p, check_existing=False); im.colorspace_settings.name = 'sRGB' if cor else 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; _img[k] = im
    return _img[k]
def lin(c): return tuple(((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c)
def hexa(h): return lin(((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255))

class No:
    """Atalho para montar nós de material."""
    def __init__(s, nome):
        s.m = bpy.data.materials.new(nome); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.t.nodes.new('ShaderNodeOutputMaterial'); s.bs = s.t.nodes.new('ShaderNodeBsdfPrincipled'); s.l(s.bs.outputs[0], s.out.inputs[0])
    def n(s, tipo, **k):
        x = s.t.nodes.new('ShaderNode' + tipo)
        for a, v in k.items(): setattr(x, a, v)
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def tex(s, p, uv, cor=True): x = s.n('TexImage', image=img(p, cor)); s.l(uv, x.inputs[0]); return x
    def math(s, op, a, b=None, c=None, clamp=False):
        x = s.n('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: s.l(v, x.inputs[i])
        return x.outputs[0]
    def mix(s, f, a, b, modo='MIX'):
        x = s.n('Mix', data_type='RGBA', blend_type=modo); x.inputs[0].default_value = 1
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            elif isinstance(v, tuple): x.inputs[i].default_value = (*v[:3], 1)
            else: s.l(v, x.inputs[i])
        return x.outputs[2]
    def set(s, nome, v):
        i = s.bs.inputs[nome]
        if isinstance(v, (int, float)): i.default_value = v
        elif isinstance(v, tuple): i.default_value = (*v[:3], 1)
        else: s.l(v, i)
    def ruido(s, esc, det=4, obj=True):
        x = s.n('TexNoise'); x.inputs['Scale'].default_value = esc; x.inputs['Detail'].default_value = det; c = s.n('TexCoord'); s.l(c.outputs['Object'], x.inputs[0]); return x.outputs[0]

def do_jogo(i, cor=(.5, .5, .5), cor2=(.5, .5, .5), slot=(.5, .5, .5), luz=1., canal=None, sujo=.25, po=(.25, .2, .15), gasto=.25):
    """Material i da tabela do jogo, com as cores de pintura dadas (lineares)."""
    canal = canal or {}; k = (i, cor, cor2, slot, luz, tuple(sorted(canal.items())), sujo, gasto)
    if k in _mat: return _mat[k]
    camadas(); r = M[NAMES[i]]; c0, modo, cam, uvk, rel, rug, met, ver, emi, can, mais, suj, desg, ef = r[:3], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], int(r[11]), r[12], r[13], r[14], r[15]
    N = No(NAMES[i]); uv = N.n('UVMap'); mp = N.n('Mapping'); mp.inputs['Scale'].default_value = (uvk, -uvk, 1); N.l(uv.outputs[0], mp.inputs[0]); uv = mp.outputs[0]
    a = N.tex(TMP + '/mat%d_a.png' % cam, uv); ro = N.tex(TMP + '/mat%d_r.png' % cam, uv, False); comp = 1 / .78 if modo == 0 and cam == 0 else 1
    if modo > 0:
        p = [cor, cor2, slot, (1., 1., 1.)][int(modo) - 1]; p = tuple(x * y for x, y in zip(p, c0)); s = N.n('SeparateColor'); N.l(a.outputs[0], s.inputs[0]); f = N.math('MULTIPLY_ADD', s.outputs[0], .35, .72); base = N.mix(1, p, N.n('CombineColor').outputs[0], 'MULTIPLY')
        cc = N.n('CombineColor'); [N.l(f, cc.inputs[q]) for q in range(3)]; base = N.mix(1, p, cc.outputs[0], 'MULTIPLY'); alb = N.mix(a.outputs[1], a.outputs[0], base)
    else: alb = N.mix(1, a.outputs[0], tuple(x * comp for x in c0), 'MULTIPLY')
    rough = N.math('MULTIPLY_ADD', ro.outputs[0], rug, mais, True); metal = met
    if desg > 0 and gasto > 0:
        at = N.n('Attribute', attribute_name='gasto'); w = N.math('MULTIPLY', N.math('ADD', N.math('MULTIPLY', N.math('MULTIPLY', at.outputs[2], desg * gasto * 2.2), N.math('ADD', N.ruido(3.), .25)), -.30), 6, clamp=True); w = N.math('MINIMUM', N.math('MAXIMUM', w, 0), 1)
        alb = N.mix(w, alb, (.33, .31, .29)); rough = N.math('ADD', N.math('MULTIPLY', rough, N.math('SUBTRACT', 1, w)), N.math('MULTIPLY', w, .42)); metal = N.math('ADD', N.math('MULTIPLY', met, N.math('SUBTRACT', 1, w)), N.math('MULTIPLY', w, .9))
    if sujo > 0 and suj > 0:
        g = N.n('NewGeometry'); z = N.n('SeparateXYZ'); N.l(g.outputs['Position'], z.inputs[0]); h = N.math('SUBTRACT', 1, N.math('MULTIPLY', z.outputs[2], .62), clamp=True)
        d = N.math('MULTIPLY', N.math('SUBTRACT', N.math('MULTIPLY', N.math('ADD', N.math('MULTIPLY', h, .9), .12), N.math('MULTIPLY_ADD', N.ruido(1.1, 6), 1.5, .1)), .42 - sujo * .75), suj, clamp=True); d = N.math('MINIMUM', d, .85); alb = N.mix(d, alb, po); rough = N.math('ADD', N.math('MULTIPLY', rough, N.math('SUBTRACT', 1, d)), N.math('MULTIPLY', d, .92)); ver = N.math('MULTIPLY', N.math('SUBTRACT', 1, N.math('MULTIPLY', d, .9)), ver)
    N.set('Base Color', alb); N.set('Roughness', rough); N.set('Metallic', metal); N.set('Coat Weight', ver if not isinstance(ver, (int, float)) else float(ver)); N.bs.inputs['Coat Roughness'].default_value = .03
    if rel > .01: nm = N.n('NormalMap'); nm.inputs['Strength'].default_value = rel * .8; nt = N.tex(TMP + '/mat%d_n.png' % cam, uv, False); N.l(nt.outputs[0], nm.inputs['Color']); N.l(nm.outputs[0], N.bs.inputs['Normal'])
    e = emi * canal.get(can, luz if can == 0 else {1: .0, 2: .25, 3: .3, 4: .3, 5: 0., 7: 1.}.get(can, 1.))
    if e > 0: N.set('Emission Color', alb); N.bs.inputs['Emission Strength'].default_value = e * 3
    if NAMES[i] == 'glass': N.set('Base Color', (.01, .013, .016)); N.set('Roughness', .04); N.set('Metallic', 0.); N.bs.inputs['Coat Weight'].default_value = 1
    _mat[k] = N.m; return N.m

# ------------------------------------------------------------------ malhas do jogo
_bin, _gru = {}, {}   # _gru: grupos de índices (início, quantidade) de cada malha
def ler(nome):
    if nome in _bin: return _bin[nome]
    b = abre(open((GL if os.path.exists(GL + nome + '.bin') else DADOS) + nome + '.bin', 'rb').read()); mg, nv, ni, nn, na, ng = struct.unpack_from('<6I', b, 0); assert mg == 0x314D524D; sc = struct.unpack_from('<f', b, 24)[0]; p = 24 + 28
    no = [struct.unpack_from('<i8f', b, p + i * 36) for i in range(nn)]; p += nn * 36; an = [struct.unpack_from('<i7f', b, p + i * 32) for i in range(na)]; p += na * 32; _gru[nome] = [struct.unpack_from('<2I', b, p + i * 8) for i in range(ng)]; p += ng * 8
    v = np.frombuffer(b, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('i', 'u1', 4)], count=nv, offset=p); ix = np.frombuffer(b, '<u2', ni, p + nv * 20).reshape(-1, 3)
    _bin[nome] = (sc, no, an, v, ix); return _bin[nome]

def malha(nome, matriz=None, cor=(.5, .5, .5), nos=None, esp=False, grupo=None, **km):
    """Objeto do Blender com a malha do jogo; matriz 4×4 (coordenadas do Blender); nos = {nó: matriz 4×4 no referencial do jogo}."""
    sc, no, an, v, ix = ler(nome); ix = ix if grupo is None else ix[_gru[nome][grupo][0] // 3:sum(_gru[nome][grupo]) // 3]; co = v['p'][:, :3] / 32767. * sc; nr = v['n'][:, :3] / 127.
    if no:
        co, nr = co.copy(), nr.copy(); q = v['i'][:, 1]
        for k, t in enumerate(no):
            m = (nos or {}).get(k); w = q == k
            if m is None: m = repouso(t)
            co[w] = co[w] @ m[:3, :3].T + m[:3, 3]; nr[w] = nr[w] @ m[:3, :3].T
    co = co * [1, -1, 1]; nr = nr * [1, -1, 1]; me = bpy.data.meshes.new(nome); me.from_pydata(co.tolist(), [], (ix if not esp else ix[:, ::-1]).tolist())
    uv = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); uv.data.foreach_set('uv', (v['u'][li] / 256.).astype(np.float32).ravel())
    g = me.attributes.new('gasto', 'FLOAT', 'POINT'); g.data.foreach_set('value', np.abs(v['p'][:, 3] / 32767.).astype(np.float32))
    mi = v['i'][:, 0]; us = sorted(set(mi.tolist())); fm = mi[ix[:, 0]]; ms = [do_jogo(k, cor, **km) for k in us]
    for q in ms: me.materials.append(q)
    me.polygons.foreach_set('material_index', np.searchsorted(us, fm).astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.validate(clean_customdata=False); me.update(); nr = nr / np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-6); lv = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); me.normals_split_custom_set(nr[lv].tolist())
    o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o)
    if matriz is not None: o.matrix_world = matriz
    return o

def repouso(t, dist=0., st=0.):
    ty, x, y, z, r, a, b, c, d = t; m = np.eye(4)
    if ty == 1:
        s = a * st * .48; cs, ss = math.cos(s), math.sin(s); m[:3, :3] = [[cs, -ss, 0], [ss, cs, 0], [0, 0, 1]]; m[:3, 3] = x, y, z
    elif ty == 2: m[:3, 3] = x, y, z
    elif ty == 3:
        rc, rs = r * math.cos(a), r * math.sin(a)
        if b < .5: m[:3, 3] = x + rc, y, z + rs
        elif b < 1.5: q = -rs / d; c1 = math.sqrt(1 - q * q); m[:3, :3] = [[c1, 0, -q], [0, 1, 0], [q, 0, c1]]; m[:3, 3] = x + rc, y, z + rs
        else: m[:3, 3] = x + rc + math.sqrt(d * d - rs * rs) - d, y, z
    return m

def tabela():
    t = open(JAVA + 'Encaixes.java', encoding='utf-8').read(); idx = {a.strip(): int(b) for a, b in re.findall(r'(\w+) = (\d+)', t)}
    rows = [[float(x.strip().rstrip('f')) for x in r.split(',') if x.strip()] for r in re.findall(r'\{([-\d.f, E]+)\}', t)]; return idx, [r for r in rows if len(r) >= 20]
def cores():
    t = open(JAVA + 'Catalog.java', encoding='utf-8').read(); out = []
    for l in re.findall(r'new Chassis\((.*)\)', t):
        h = re.findall(r'0x[0-9A-Fa-f]{8}', l); out.append(int(h[0], 16) & 0xFFFFFF if h else 0x888888)
    return out

def veiculo(id, x, y, yaw, armas=(0, -1, -1, 0), cor=None, z=0., K=1.5, st=0., farol=0., freio=.25, nitro=0., sujo=.2, gasto=.25, po=(.25, .2, .15), slot=0xE53935, pitch=0., roll=0., hi=True):
    """Vehículo completo no mundo do Blender; yaw em radianos (0 = frente para +x), armas como em Loadout.weapon."""
    idx, P = tabela(); P = P[id]; E = lambda k: P[idx[k]]; cor = hexa(cor if cor is not None else cores()[id]); cor = tuple(c * .62 for c in cor); km = dict(slot=tuple(c * .62 for c in hexa(slot)), canal={1: farol, 2: freio, 5: nitro}, sujo=sujo, gasto=gasto, po=po)
    W = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'Y') @ Matrix.Rotation(roll, 4, 'X') @ Matrix.Scale(K, 4); nome = 'v%02d' % id + ('' if hi else 'b'); sc, no, an, v, ix = ler(nome); obs = [malha(nome, W, cor, {k: repouso(t, 0, -st) for k, t in enumerate(no)}, **km)]
    def monta(n, px, py, pz, lado=1, pend=False, ky=1.):
        h = -1 if pend else 1; L = Matrix.Translation((px, -py, pz)) @ Matrix.Diagonal((1, lado * h * ky, h, 1)); obs.append(malha(n, W @ L, cor, None, **km))
    jet = id == 18; w = armas[0]; F = ['w_m60', 'w_m60', 'w_vulcan', 'w_vulcan']
    if w >= 0:
        if jet: [monta(F[w], E('DX'), s * E('DY'), E('DZ'), s, True) for s in (-1, 1)]
        elif w & 1: [monta(F[w], E('DX'), s * E('DY'), E('DZ'), s) for s in (-1, 1)]
        else: monta(F[w], E('GX'), 0, E('GZ'))
    if armas[1] >= 0:
        if jet and armas[1] == 0: monta('w_podf', E('HX'), 0, E('HZ'))
        else: monta(['w_pod', 'w_morteiro', 'w_emp'][armas[1]], E('TX'), 0, E('TZ'))
    if armas[2] >= 0: monta(['w_minas', 'w_oleo', 'w_napalm', 'w_flak'][armas[2]], E('RX'), 0, E('RZ'))
    for t, ax, ay, az, dx, dy, dz, k in an:
        if id == 27: break
        if t == 4 and armas[3] == 0: [monta('w_nitro', ax, s * abs(ay), az, s) for s in (-1, 1)]
        if t == 6 and armas[3] == 1: [monta('w_jatos', ax, s * abs(ay), az, s) for s in (-1, 1)]
    return obs

# ------------------------------------------------------------------ modelos e texturas do Poly Haven
_gl = {}
def modelo(nome, x, y, z=0., yaw=0., esc=1., obs=None, rx=0., ry=0.):
    """Instância de um modelo CC0 (glTF) já em metros; esc multiplica."""
    if nome not in _gl or _gl[nome][0].name not in bpy.data.objects:
        antes = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=PH + '/mdl/' + nome + '/' + nome + '.gltf'); L = [o for o in bpy.data.objects if o not in antes]; ms = [o for o in L if o.type == 'MESH']; ms.sort(key=lambda o: o.name)
        for o in ms: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); o.hide_render = True
        [bpy.data.objects.remove(o) for o in L if o.type != 'MESH']; _gl[nome] = ms
    ms = _gl[nome]; ms = [ms[i] for i in obs] if obs is not None else ms; lo = np.min([np.min([v.co[:] for v in o.data.vertices], 0) for o in ms], 0); hi = np.max([np.max([v.co[:] for v in o.data.vertices], 0) for o in ms], 0); c = (lo + hi) / 2; out = []
    for o in ms:
        n = bpy.data.objects.new(nome, o.data); bpy.context.scene.collection.objects.link(n); n.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Scale(esc, 4) @ Matrix.Translation((-c[0], -c[1], -lo[2])); out.append(n)
    return out

def ph(nome, esc=1., cor=(1, 1, 1), rug=1., rmais=0., met=0., nor=1., coat=0., relevo=0.):
    """Material a partir de uma textura CC0, projetada em caixa (metros × esc)."""
    k = ('ph', nome, esc, cor, rug, rmais, met, nor, coat)
    if k in _mat: return _mat[k]
    d = PH + '/tex/' + nome + '/'; N = No(nome); g = N.n('NewGeometry'); mp = N.n('Mapping'); mp.inputs['Scale'].default_value = (esc, esc, esc); N.l(g.outputs['Position'], mp.inputs[0])
    def t(f, c): x = N.n('TexImage', image=img(d + f, c), projection='BOX', projection_blend=.15); N.l(mp.outputs[0], x.inputs[0]); return x.outputs[0]
    N.set('Base Color', N.mix(1, t('dif.jpg', True), cor, 'MULTIPLY')); N.set('Roughness', N.math('MULTIPLY_ADD', t('rou.jpg', False), rug, rmais, True)); N.set('Metallic', met); N.bs.inputs['Coat Weight'].default_value = coat
    if nor > 0: nm = N.n('NormalMap'); nm.inputs['Strength'].default_value = nor; N.l(t('nor.jpg', False), nm.inputs['Color']); N.l(nm.outputs[0], N.bs.inputs['Normal'])
    _mat[k] = N.m; return N.m

def liso(nome, cor, rug=.5, met=0., emi=0., coat=0.):
    k = ('l', nome, cor, rug, met, emi, coat)
    if k in _mat: return _mat[k]
    N = No(nome); N.set('Base Color', cor); N.set('Roughness', rug); N.set('Metallic', met); N.bs.inputs['Coat Weight'].default_value = coat
    if emi > 0: N.set('Emission Color', cor); N.bs.inputs['Emission Strength'].default_value = emi
    _mat[k] = N.m; return N.m

def obj(nome, vs, fs, mat, suave=False, bisel=0.):
    me = bpy.data.meshes.new(nome); me.from_pydata(vs, [], fs); me.update(); me.materials.append(mat); o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o)
    if suave: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if bisel > 0: b = o.modifiers.new('b', 'BEVEL'); b.width = bisel; b.segments = 2; b.limit_method = 'ANGLE'
    return o
def caixa(x0, y0, z0, x1, y1, z1, mat, bisel=0.):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    return obj('caixa', v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, bisel=bisel)
def tubo(a, b, r, mat, n=16):
    a, b = Vector(a), Vector(b); d = b - a; bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=d.length, location=(a + b) / 2); o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.data.materials.append(mat); o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); o.data.set_sharp_from_angle(angle=.6); return o
def torno(x, y, z, perfil, mat, n=64):
    """Sólido de revolução: pares (raio, altura)."""
    vs, fs = [], []
    for r, h in perfil: vs += [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n), z + h) for i in range(n)]
    for k in range(len(perfil) - 1): fs += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    o = obj('torno', vs, fs, mat, True); o.data.set_sharp_from_angle(angle=.6); return o
def luz(tipo, pos, alvo, potencia, cor=(1, 1, 1), tam=1., tam2=None, ang=None, mostra=False):
    l = bpy.data.lights.new('luz', tipo); l.energy = potencia; l.color = cor
    if tipo == 'AREA': l.shape = 'RECTANGLE' if tam2 else 'DISK'; l.size = tam; l.size_y = tam2 or tam
    elif tipo in ('POINT', 'SPOT'): l.shadow_soft_size = tam
    elif tipo == 'SUN': l.angle = math.radians(tam)
    if tipo == 'SPOT': l.spot_size = math.radians(ang or 50); l.spot_blend = .6
    o = bpy.data.objects.new('luz', l); bpy.context.scene.collection.objects.link(o); o.location = pos; d = Vector(alvo) - Vector(pos); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('-Z', 'Y'); o.visible_camera = mostra; return o
def texto(t, fonte, tam, prof, mat, x, y, z, bisel=.02, alinha='CENTER', rx=math.pi / 2, esp=1., rz=0.):
    c = bpy.data.curves.new(t, 'FONT'); c.body = t; c.font = bpy.data.fonts.load(fonte, check_existing=True); c.size = tam; c.extrude = prof; c.bevel_depth = bisel; c.bevel_resolution = 1; c.align_x = alinha; c.align_y = 'CENTER'; c.space_character = esp; c.materials.append(mat)
    o = bpy.data.objects.new(t, c); bpy.context.scene.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (rx, 0, rz); return o
def camera(pos, alvo, fov_v, w, h, sx=0., sy=0., foco=None, fstop=4., rolo=0.):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); s = bpy.context.scene; s.collection.objects.link(o); s.camera = o; o.location = pos; d = Vector(alvo) - Vector(pos); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('-Z', 'Y') @ Matrix.Rotation(rolo, 3, 'Z').to_quaternion()
    c.sensor_fit = 'VERTICAL'; c.sensor_height = 24; c.lens = 12 / math.tan(math.radians(fov_v) / 2); c.shift_x = sx; c.shift_y = sy; c.clip_end = 5000; s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100
    if foco: c.dof.use_dof = True; c.dof.focus_distance = foco; c.dof.aperture_fstop = fstop
    return o
def ceu(hdr, giro=0., forca=1., sat=1.):
    w = bpy.data.worlds.new('ceu'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputWorld'); b = t.nodes.new('ShaderNodeBackground'); t.links.new(b.outputs[0], o.inputs[0]); b.inputs[1].default_value = forca
    if hdr is None: b.inputs[0].default_value = (0, 0, 0, 1); return b
    if isinstance(hdr, tuple): b.inputs[0].default_value = (*hdr, 1); return b
    e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(hdr); m = t.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value = (0, 0, giro); c = t.nodes.new('ShaderNodeTexCoord'); t.links.new(c.outputs['Generated'], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0]); h = t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; t.links.new(e.outputs[0], h.inputs['Color']); t.links.new(h.outputs[0], b.inputs[0]); return b

def render(arq, amostras, exr=True, prof=False):
    """Renderiza e devolve a imagem linear (H×W×4, topo primeiro); com prof=True devolve também a distância à câmera."""
    s = bpy.context.scene; s.cycles.samples = amostras; s.render.film_transparent = False; s.view_layers[0].use_pass_z = prof; s.use_nodes = False if hasattr(s, 'use_nodes') else None
    f = s.render.image_settings
    try: f.media_type = 'MULTI_LAYER_IMAGE' if prof else 'IMAGE'
    except Exception: pass
    f.file_format = 'OPEN_EXR_MULTILAYER' if prof else 'OPEN_EXR'; f.color_depth = '32'; s.render.filepath = arq + '.exr'; bpy.ops.render.render(write_still=True)
    return ler_exr(arq + '.exr', prof)
def ler_exr(p, prof=False):
    if not prof:
        im = bpy.data.images.load(p, check_existing=False); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1]
    import OpenEXR
    c = z = None
    for q in OpenEXR.File(p).parts:
        for k, v in q.channels.items():
            a = v.pixels
            if 'Combined' in k and a.ndim == 3: c = a[..., :3]
            elif 'Depth' in k or k.endswith('.Z') or k == 'Z': z = a if a.ndim == 2 else a[..., 0]
    return c.astype(np.float32), z.astype(np.float32)

def aces(c, exp=1.): c = np.maximum(c, 0) * exp; return np.clip((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0, 1) ** (1 / 2.2)
def brilho(c, forca=.12, lim=1.2, raios=(3, 8, 20, 48)):
    """Halo em volta das luzes fortes (imagem linear)."""
    from scipy.ndimage import gaussian_filter as gf
    b = np.maximum(c[..., :3] - lim, 0); b = b / (1 + b * .12); o = c[..., :3].copy()
    for r in raios: o += np.stack([gf(b[..., k], r) for k in range(3)], -1) * forca
    return o
def salva(a, p, q=90):
    from PIL import Image
    im = Image.fromarray((np.clip(a[..., :3], 0, 1) * 255 + .5).astype(np.uint8)); im.save(p, quality=q) if p.endswith(('jpg', 'webp')) else im.save(p)
