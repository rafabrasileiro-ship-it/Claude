# Fotos de estúdio das peças da oficina (Cycles): fundo transparente, sombra macia no chão, luz de caixa.
#
#   SO=img python arte/motores.py [carro ...]   ->  tex/motor_<carro>_<nível>.webp
#   python arte/pecas.py [peça ...]             ->  tex/peca_<peça>_<nível>.webp

import math
import os
import time

import bpy
import numpy as np
from PIL import Image
from mathutils import Vector

from kit import MATERIAIS, _p, srgb

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets')
# de onde cada tipo de motor é fotografado: (giro, subida, aperto do enquadramento)
ANGULO = dict(flecha=(38, 30, 1.0), canhao=(33, 27, 1.0), besouro=(152, 20, 1.0), gatuno=(32, 34, 1.0), brutus=(36, 27, 1.0), foguete=(134, 17, 1.0))


def _no(nt, tipo, **k):
    n = nt.nodes.new(tipo)
    for a, v in k.items():
        n.inputs[a].default_value = v
    return n


def tinta(m):
    """Transforma os números do jogo (cor, metal, aspereza, brilho, verniz) em material de verdade."""
    cor, metal, rug, bri, _, ver, _ = MATERIAIS[m.name]; c = (*[float(v) for v in srgb(cor)], 1)
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    b = _no(nt, 'ShaderNodeBsdfPrincipled'); s = nt.nodes.new('ShaderNodeOutputMaterial')
    b.inputs['Base Color'].default_value = c; b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = max(.09, rug); b.inputs['Coat Weight'].default_value = ver; b.inputs['Coat Roughness'].default_value = .06
    if bri > .05:
        b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = bri * 3.2
    # canto vivo levemente arredondado na luz: tira o ar de maquete
    bis = _no(nt, 'ShaderNodeBevel'); bis.samples = 3; bis.inputs['Radius'].default_value = .0035
    nt.links.new(bis.outputs['Normal'], b.inputs['Normal']); nt.links.new(b.outputs[0], s.inputs['Surface'])


def _caixa_de_luz(centro, alvo, larg, alt, watts, cor=(1, 1, 1)):
    l = bpy.data.lights.new('luz', 'AREA'); l.shape = 'RECTANGLE'; l.size = larg; l.size_y = alt; l.energy = watts; l.color = cor
    o = bpy.data.objects.new('luz', l); bpy.context.scene.collection.objects.link(o); p = Vector(_p(centro)); o.location = p; o.rotation_euler = (Vector(_p(alvo)) - p).to_track_quat('-Z', 'Y').to_euler()
    return o


def fotografa_cena(arq, giro, sobe, aperto=1.0, larg=480, alt=360, amostras=40, chao=True, fov=26):
    """Enquadra tudo o que está na cena e grava uma foto com fundo transparente."""
    sc = bpy.context.scene; obs = [o for o in sc.objects if o.type == 'MESH' and len(o.data.polygons)]
    for m in {m for o in obs for m in o.data.materials if m}:
        tinta(m)
    P = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in obs]); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1) if tuple(round(x, 6) for x in _p((0, 0, 1))) == (0, -1, 0) else P
    lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2; a, e = math.radians(giro), math.radians(sobe)
    para_tras = np.array((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))); lado = np.array((math.cos(a), 0, -math.sin(a))); cima = np.cross(para_tras, lado)
    tx = math.tan(math.radians(fov) / 2) * .92 * aperto; ty = tx * alt / larg
    # a menor distância que mostra todos os pontos, com o centro ajustado para não sobrar mais de um lado
    for _ in range(3):
        q = P - c; X, Y, Z = q @ lado, q @ cima, q @ para_tras; d = max((Z + np.abs(X) / tx).max(), (Z + np.abs(Y) / ty).max())
        u, v = X / (d - Z), Y / (d - Z); c = c + lado * (u.max() + u.min()) / 2 * d * .97 + cima * (v.max() + v.min()) / 2 * d * .97
    q = P - c; X, Y, Z = q @ lado, q @ cima, q @ para_tras; d = max((Z + np.abs(X) / tx).max(), (Z + np.abs(Y) / ty).max())
    cam = bpy.data.cameras.new('cam'); cam.angle = math.radians(fov); cam.clip_start = .01; oc = bpy.data.objects.new('cam', cam); sc.collection.objects.link(oc); oc.location = _p(c + para_tras * d); oc.rotation_euler = (Vector(_p(c)) - oc.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = oc
    r = float(np.linalg.norm(hi - lo)) / 2; k = r * r
    vai = lambda f, s, l: c + para_tras * f * r + lado * l * r + np.array((0, 1, 0)) * s * r
    _caixa_de_luz(vai(1.2, 2.6, -2.2), c, 2.4 * r, 1.6 * r, 46 * k, (1, .96, .90)); _caixa_de_luz(vai(.4, 1.0, 3.2), c, .8 * r, 2.6 * r, 30 * k, (.86, .93, 1)); _caixa_de_luz(vai(-2.6, 2.2, .6), c, 3.0 * r, .8 * r, 52 * k); _caixa_de_luz(vai(3.2, .5, -.6), c, 1.6 * r, .7 * r, 9 * k)
    w = bpy.data.worlds.new('mundo'); sc.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB'); bg = nt.nodes.new('ShaderNodeBackground'); so = nt.nodes.new('ShaderNodeOutputWorld')
    rp.color_ramp.elements[0].position = .42; rp.color_ramp.elements[0].color = (.07, .065, .06, 1); rp.color_ramp.elements[1].position = .75; rp.color_ramp.elements[1].color = (.62, .68, .78, 1); q1 = rp.color_ramp.elements.new(.52); q1.color = (.90, .90, .88, 1); q2 = rp.color_ramp.elements.new(.58); q2.color = (.12, .13, .16, 1)
    mp = nt.nodes.new('ShaderNodeMath'); mp.operation = 'MULTIPLY_ADD'; mp.inputs[1].default_value = .5; mp.inputs[2].default_value = .5
    nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], mp.inputs[0]); nt.links.new(mp.outputs[0], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], so.inputs[0]); bg.inputs[1].default_value = .55
    if chao:
        t = 8 * r; y = float(lo[1]) - .002; me = bpy.data.meshes.new('chao'); me.from_pydata([_p((c[0] + x * t, y, c[2] + z * t)) for x, z in ((-1, -1), (-1, 1), (1, 1), (1, -1))], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('chao', me); sc.collection.objects.link(o); o.is_shadow_catcher = True
    sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = amostras; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 5; cy.glossy_bounces = 4; cy.diffuse_bounces = 2; cy.caustics_reflective = False
    sc.render.film_transparent = True; sc.render.resolution_x = larg; sc.render.resolution_y = alt; sc.render.resolution_percentage = 100; sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.exposure = 0
    f = sc.render.image_settings; f.file_format = 'PNG'; f.color_mode = 'RGBA'; f.compression = 0; png = arq + '.png'; sc.render.filepath = png; bpy.ops.render.render(write_still=True)
    # a sombra some antes da borda da foto e o preto dela nunca passa de 60%
    im = np.asarray(Image.open(png).convert('RGBA')).astype('f'); y, x = np.mgrid[0:alt, 0:larg]; borda = np.minimum(np.minimum(x, larg - 1 - x) / (larg * .13), np.minimum(y, alt - 1 - y) / (alt * .13)).clip(0, 1); borda = borda * borda * (3 - 2 * borda)
    so = (im[..., :3].max(2) < 10) & (im[..., 3] < 250); im[..., 3] = np.where(so, im[..., 3] * .62 * borda, im[..., 3]); Image.fromarray(im.round().astype('u1'), 'RGBA').save(arq, quality=86, method=6, alpha_quality=90); os.remove(png)


def fotografa(carros):
    import motores
    pasta = os.environ.get('SAIDA', os.path.join(ASSETS, 'tex')); niveis = [int(v) for v in os.environ.get('NIVEIS', '1,2,3,4,5').split(',')]
    for nome in carros:
        for nv in niveis:
            t0 = time.time(); m = motores.monta(nome, nv); arq = os.path.join(pasta, f'motor_{nome}_{nv}.webp'); fotografa_cena(arq, *ANGULO[nome], chao=nome != 'foguete', amostras=int(os.environ.get('AMOSTRAS', 40)))
            print(arq, os.path.getsize(arq) // 1024, 'KB', f'{time.time() - t0:.0f} s', flush=True)
