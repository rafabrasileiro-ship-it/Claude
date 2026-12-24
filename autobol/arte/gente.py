# Gente do Autobol: figurinhas da torcida (atlas de recortes) e os cinco goleiros gigantes (goleiros.json).
#   python arte/gente.py torcida | goleiros
#
# Torcida: cada recorte guarda vermelho = claro/escuro, verde = roupa que muda de cor, azul = pele. O jogo pinta na hora.

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa
import kit
from mathutils import Matrix
from PIL import Image

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'main', 'assets')


def elip(c, r, m, n=12, tampa=None):
    """Elipsoide; r = número ou (rx, ry, rz)."""
    r = (r, r, r) if not isinstance(r, tuple) else r
    k = max(4, n // 2 + 1)
    per = [(math.sin(PI * i / k), -math.cos(PI * i / k)) for i in range(k + 1)]
    per[0], per[-1] = (.0005, -1), (.0005, 1)
    ob = giro(per, 'y', (0, 0, 0), m, n, tampa=False)
    for v in ob.data.vertices:
        x, y, z = v.co.x, v.co.z, -v.co.y
        v.co = (x * r[0] + c[0], -(z * r[2] + c[2]), y * r[1] + c[1])
    arruma_normais(ob)
    return suaviza(ob, 80)


def membro(pts, raios, m, n=9):
    """Braço ou perna: tubo de raio variável com juntas redondas."""
    raios = raios if isinstance(raios, (list, tuple)) else [raios] * len(pts)
    out = []
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        out.append(cone(a, b, raios[i], raios[i + 1], m, n))
    for p, r in zip(pts, raios):
        out.append(elip(p, r * .995, m, n))
    return out


def cone(a, b, r0, r1, m, n=10):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized(); l = d.orthogonal().normalized(); u = d.cross(l)
    v = [tuple(p + (l * math.cos(2 * PI * i / n) + u * math.sin(2 * PI * i / n)) * r) for p, r in ((a, r0), (b, r1)) for i in range(n)]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    return suaviza(malha(v, f, m), 50)


# ================================================================== torcida
CELULA = (1.4, 2.1)               # metros que cabem num recorte
COLS, LINS, PX = 4, 3, 128        # 4 poses x 3 figuras; 128 px de largura por recorte

for nome, cinza in (('t_roupa', .92), ('t_pele', .95), ('t_escuro', .10), ('t_medio', .34), ('t_claro', .92), ('t_cinza', .6)):
    material(nome, (cinza,) * 3, 0, .8)


def bracos(pose, o, y, comp=.30, r=.055, m='t_pele', mao=.075, manga=None):
    """pose 0 = parado, 1 = palmas, 2 = braços para cima, 3 = um braço."""
    B = []
    for s in (1, -1):
        om = (s * o, y, 0)
        p = pose if pose < 3 else (2 if s > 0 else 0)
        if p == 0:
            co, ma = (s * (o + .07), y - comp, .06), (s * (o - .02), y - comp * 1.75, .22)
        elif p == 1:
            co, ma = (s * (o + .13), y - comp * .7, .20), (s * .05, y - .04, .42)
        else:
            co, ma = (s * (o + .22), y + comp * .55, .04), (s * (o + .20), y + comp * 1.75, .06)
        B += membro([om, co, ma], [r * 1.15, r, r * .85], m)
        if manga:
            k = .55
            B += [cone(om, tuple(om[i] + (co[i] - om[i]) * k for i in range(3)), r * 1.45, r * 1.5, manga, 9)]
        B += [elip(ma, mao, m, 8)]
    return B


def pessoa(pose, tipo):
    """Torcedor moderno: 0 = cabelo curto, 1 = cabelo comprido, 2 = boné e barriga."""
    g = 1.18 if tipo == 2 else 1.0
    o = [elip((0, 1.13, 0), (.235 * g, .36, .16 * g), 't_roupa', 14), elip((0, 1.33, 0), (.26 * g, .15, .14), 't_roupa', 12)]
    for s in (1, -1):
        o += membro([(s * .10, .82, 0), (s * .12, .46, .05), (s * .12, .08, 0)], [.115 * g, .09, .07], 't_medio') + [elip((s * .12, .05, .06), (.075, .06, .14), 't_claro', 8)]
    o += [elip((0, 1.68, .01), (.145, .175, .155), 't_pele', 14), cone((0, 1.42, 0), (0, 1.55, 0), .07, .065, 't_pele', 8)]
    o += [elip((s * .055, 1.70, .150), .019, 't_escuro', 6) for s in (1, -1)]
    o += [elip((0, 1.625, .142), (.055 if pose else .035, .034 if pose else .01, .02), 't_escuro', 8)]
    if tipo == 0:
        o += [elip((0, 1.76, -.02), (.158, .125, .165), 't_escuro', 12)]
    elif tipo == 1:
        o += [elip((0, 1.75, -.025), (.168, .145, .17), 't_escuro', 12), elip((0, 1.55, -.10), (.185, .27, .10), 't_escuro', 12)]
    else:
        o += [elip((0, 1.77, -.01), (.162, .11, .168), 't_roupa', 12), caixa(0, 1.765, .19, .22, .03, .16, 't_roupa', .01)]
    return o + bracos(pose, .255 * g, 1.36, manga='t_roupa')


def romano(pose, tipo):
    """Toga: 0 = homem com louros, 1 = mulher com véu, 2 = legionário."""
    o = [giro([(.30, 0), (.27, .35), (.21, .85), (.235, 1.15), (.20, 1.40), (.07, 1.50)], 'y', (0, 0, 0), 't_roupa', 14, tampa=False)]
    if tipo < 2:
        o += [tubo([(.24, 1.38, .02), (.10, 1.24, .19), (-.10, 1.0, .25), (-.24, .78, .16)], .062, 't_claro', 7), tubo([(.24, 1.38, -.02), (.05, 1.2, -.20), (-.22, .9, -.18)], .06, 't_claro', 7)]
        for a in range(5):
            x = -.20 + a * .10
            o += [tubo([(x, .08, .27 - abs(x) * .3), (x * .8, .8, .19)], .014, 't_cinza', 4)]
    else:
        o += [elip((0, 1.18, 0), (.25, .28, .17), 't_cinza', 14), giro([(.245, .72), (.30, .52)], 'y', (0, 0, 0), 't_medio', 14, tampa=False)]
    for s in (1, -1):
        o += [elip((s * .11, .04, .10), (.07, .05, .13), 't_pele', 8)]
    o += [elip((0, 1.68, .01), (.145, .175, .155), 't_pele', 14), cone((0, 1.42, 0), (0, 1.55, 0), .07, .065, 't_pele', 8)]
    o += [elip((s * .055, 1.70, .150), .019, 't_escuro', 6) for s in (1, -1)] + [elip((0, 1.625, .142), (.055 if pose else .035, .034 if pose else .01, .02), 't_escuro', 8)]
    if tipo == 0:
        o += [elip((0, 1.76, -.02), (.158, .12, .165), 't_medio', 12), giro([(.165, -.02), (.18, 0), (.165, .02)], 'y', (0, 1.76, 0), 't_cinza', 12, tampa=False)]
    elif tipo == 1:
        o += [elip((0, 1.74, -.03), (.175, .16, .17), 't_roupa', 12), elip((0, 1.45, -.12), (.20, .30, .09), 't_roupa', 12)]
    else:
        o += [elip((0, 1.77, -.01), (.17, .14, .175), 't_cinza', 12), elip((0, 1.93, -.02), (.035, .10, .20), 't_roupa', 10)]
    return o + bracos(pose, .235, 1.36, manga='t_roupa')


def pinguim(pose, tipo):
    """0 = de cachecol, 1 = de gorro, 2 = filhote."""
    e = .74 if tipo == 2 else 1.0
    corpo = 't_cinza' if tipo == 2 else 't_escuro'
    o = [elip((0, .72, 0), (.36, .66, .32), corpo, 16), elip((0, .66, .10), (.27, .54, .26), 't_claro', 14), elip((0, 1.36, .02), (.235, .235, .225), corpo, 14)]
    o += [elip((s * .085, 1.36, .135), (.095, .115, .10), 't_claro', 10) for s in (1, -1)] + [elip((s * .075, 1.40, .225), .024, 't_escuro', 6) for s in (1, -1)]
    o += [cone((0, 1.31, .20), (0, 1.27, .37), .058, .008, 't_pele', 8)] + [elip((s * .14, .04, .16), (.10, .045, .17), 't_pele', 8) for s in (1, -1)]
    for s in (1, -1):
        p = pose if pose < 3 else (2 if s > 0 else 0)
        a = [(s * .42, .62, .02), (s * .56, .92, .06), (s * .60, 1.42, .04)][p]
        o += [chapinha((s * .31, 1.06, 0), a, .115, corpo)]
    if tipo == 0:
        o += [giro([(.24, -.06), (.285, 0), (.24, .06)], 'y', (0, 1.14, 0), 't_roupa', 14, tampa=False), caixa(.13, .92, .30, .12, .36, .05, 't_roupa', .02)]
    elif tipo == 1:
        o += [elip((0, 1.50, 0), (.235, .16, .23), 't_roupa', 14), elip((0, 1.68, 0), .075, 't_claro', 8)]
    else:
        for x in o:
            for v in x.data.vertices:
                v.co *= e
        o += [giro([(.17, -.045), (.215, 0), (.17, .045)], 'y', (0, .85, 0), 't_roupa', 12, tampa=False)]
    return o


def chapinha(a, b, larg, m):
    """Nadadeira achatada de a até b."""
    a, b = Vector(a), Vector(b); d = b - a
    c = (a + b) / 2
    o = elip((0, 0, 0), (larg * .42, d.length * .56, larg), m, 10)
    q = Vector((0, 0, 1)).rotation_difference(Vector(kit._p(d.normalized())))
    for v in o.data.vertices:
        v.co = q @ v.co + Vector(kit._p(c))
    return o


def lunar(pose, tipo):
    """0 = astronauta, 1 = ET verde de três olhos, 2 = ET baixinho de antenas."""
    if tipo == 0:
        o = [elip((0, 1.08, 0), (.29, .36, .21), 't_claro', 14), caixa(0, 1.20, -.20, .42, .52, .20, 't_cinza', .05), caixa(0, 1.10, .20, .20, .14, .05, 't_roupa', .02)]
        for s in (1, -1):
            o += membro([(s * .13, .80, 0), (s * .15, .44, .04), (s * .15, .12, 0)], [.14, .12, .11], 't_claro') + [elip((s * .15, .07, .05), (.12, .08, .17), 't_cinza', 8)]
            o += [giro([(.145, -.03), (.16, 0), (.145, .03)], 'y', (s * .15, .52, .03), 't_roupa', 10, tampa=False)]
        o += [elip((0, 1.70, 0), (.245, .245, .235), 't_claro', 14), elip((0, 1.70, .075), (.195, .165, .185), 't_medio', 12), elip((.07, 1.76, .235), (.035, .045, .02), 't_claro', 6)]
        return o + bracos(pose, .30, 1.34, .30, .085, 't_claro', .10, 't_claro') + [giro([(.10, -.03), (.115, 0), (.10, .03)], 'y', (s * .37, 1.22 if pose == 0 else 1.44, .03), 't_roupa', 10, tampa=False) for s in (1, -1)]
    if tipo == 1:
        o = [giro([(.26, 0), (.22, .4), (.17, .95), (.19, 1.18), (.09, 1.32)], 'y', (0, 0, 0), 't_roupa', 14, tampa=False), elip((0, 1.62, 0), (.235, .27, .20), 't_pele', 14)]
        o += [elip((x, 1.68, .165), (.062, .075, .05), 't_claro', 8) for x in (-.125, 0, .125)] + [elip((x, 1.68, .212), (.028, .036, .02), 't_escuro', 6) for x in (-.125, 0, .125)]
        o += [elip((0, 1.50, .165), (.08, .03 if pose else .012, .03), 't_escuro', 8), cone((0, 1.25, 0), (0, 1.45, 0), .06, .07, 't_pele', 8)]
        return o + bracos(pose, .20, 1.20, .34, .045, 't_pele', .07, 't_roupa')
    o = [elip((0, .62, 0), (.33, .50, .28), 't_pele', 14), elip((0, .48, .03), (.31, .30, .29), 't_roupa', 14), elip((0, .92, .22), (.15, .16, .10), 't_claro', 12), elip((0, .92, .31), (.065, .075, .04), 't_escuro', 8)]
    o += [elip((0, .66, .29), (.10, .045 if pose else .015, .03), 't_escuro', 8)] + [elip((s * .15, .05, .08), (.12, .06, .17), 't_pele', 8) for s in (1, -1)]
    o += sum(([tubo([(s * .10, 1.08, 0), (s * .16, 1.28, .02), (s * .20, 1.42, .03)], .016, 't_pele', 5), elip((s * .20, 1.45, .03), .055, 't_roupa', 8)] for s in (1, -1)), [])
    return o + bracos(pose, .27, .86, .24, .05, 't_pele', .075)


FIGURAS = dict(romanos=romano, brasil=pessoa, toquio=pessoa, pinguins=pinguim, lua=lunar)


def torcida(quais):
    for nome in quais:
        limpa()
        sc = bpy.context.scene
        for lin in range(LINS):
            for col in range(COLS):
                obs = FIGURAS[nome](col, lin)
                dx, dy = (col - (COLS - 1) / 2) * CELULA[0], ((LINS - 1) / 2 - lin) * CELULA[1] - CELULA[1] / 2 + .03
                for o in obs:
                    o.data.transform(Matrix.Translation((dx, 0, dy)))
        sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2
        W, H = COLS * PX, int(LINS * PX * CELULA[1] / CELULA[0])
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
        sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw' if 'Raw' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
        sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'
        cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(COLS * CELULA[0], LINS * CELULA[1])
        co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, -20, 0); co.rotation_euler = (PI / 2, 0, 0); sc.camera = co
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
        fundo = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
        L = bpy.data.lights.new('s', 'SUN'); lo = bpy.data.objects.new('s', L); sc.collection.objects.link(lo)
        lo.rotation_mode = 'QUATERNION'; lo.rotation_quaternion = Vector(kit._p((.5, .9, .8))).to_track_quat('Z', 'Y'); L.angle = .3
        ims = []
        for passe in ('luz', 'mascara'):
            for m in bpy.data.materials:
                if m.name not in MATERIAIS:
                    continue
                m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); sai = nt.nodes.new('ShaderNodeOutputMaterial')
                if passe == 'luz':
                    b = nt.nodes.new('ShaderNodeBsdfDiffuse'); c = MATERIAIS[m.name][0][0]; b.inputs[0].default_value = (c, c, c, 1)
                else:
                    b = nt.nodes.new('ShaderNodeEmission'); b.inputs[0].default_value = (0, 1.0 if m.name == 't_roupa' else 0, 1.0 if m.name == 't_pele' else 0, 1)
                nt.links.new(b.outputs[0], sai.inputs[0])
            fundo.inputs[0].default_value = (1, 1, 1, 1); fundo.inputs[1].default_value = .30 if passe == 'luz' else 0; L.energy = 2.1 if passe == 'luz' else 0
            sc.cycles.samples = 48 if passe == 'luz' else 16
            arq = os.path.join(os.environ.get('CACHE_TEX', '/tmp'), f'torcida_{nome}_{passe}.png'); sc.render.filepath = arq
            bpy.ops.render.render(write_still=True)
            ims.append(np.asarray(Image.open(arq).convert('RGBA'), 'f4') / 255)
        luz, mas = ims
        a = luz[..., 3]; r = np.clip(luz[..., 0], 0, 1)
        out = np.stack([r, mas[..., 1], mas[..., 2], a], 2)
        # espalha a cor para fora da borda: evita contorno preto quando a imagem encolhe
        cor = out[..., :3] * (a[..., None] > .5); peso = (a > .5).astype('f4')
        for _ in range(6):
            viz = sum(np.roll(np.roll(cor, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)); pv = sum(np.roll(np.roll(peso, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1))
            novo = (peso == 0) & (pv > 0); cor[novo] = viz[novo] / pv[novo][:, None]; peso[novo] = 1
        out[..., :3] = cor
        im = Image.fromarray((out * 255).round().astype('u1'), 'RGBA')
        dest = os.path.join(RAIZ, 'tex', f'torcida_{nome}.png'); im.save(dest, optimize=True)
        print(nome, im.size, os.path.getsize(dest) // 1024, 'KB', flush=True)


# ================================================================== goleiros
def g_materiais():
    material('time', '#ffffff', 0, .62, 0, 1); material('time_metal', '#ffffff', .35, .32, 0, 1); material('luz_time', '#ffffff', 0, .4, .55, 1)
    material('pele', '#c98a5e', 0, .55); material('pele_e', '#a96b45', 0, .6); material('preto', '#121317', 0, .5); material('branco', '#f3f1ea', 0, .5)
    material('bronze', '#c98a3c', .95, .30); material('ouro', '#f0b93c', 1, .22); material('aco', '#b9c0c8', .95, .28); material('couro', '#6b3f22', 0, .7)
    material('luva', '#e9dcb8', 0, .6); material('olho', '#ffffff', 0, .2); material('pupila', '#0a0a0c', 0, .15); material('cinza', '#8b929b', .2, .5); material('escuro', '#2a2f38', .3, .45)
    material('laranja', '#ff9a1f', 0, .45); material('pena', '#15202e', 0, .55); material('barriga', '#f6f7f8', 0, .6); material('visor', '#f2a93a', 1, .10); material('sola', '#30343c', 0, .8)
    material('tela', '#07121c', .2, .1); material('ciano', '#7df3ff', 0, .3, .8)


def olhos(y, z, dx=.055, r=.030, m='olho'):
    return sum(([elip((s * dx, y, z), (r, r * 1.2, r * .7), m, 10), elip((s * dx, y, z + r * .55), (r * .5, r * .62, r * .4), 'pupila', 8)] for s in (1, -1)), [])


def luvona(y, m='luva', punho='time', e=1.0):
    """Luva de goleiro na ponta do braço (braço aponta para baixo a partir do ombro)."""
    o = [caixa(0, y - .13 * e, 0, .10 * e, .22 * e, .21 * e, m, .045, 2), giro([(.085 * e, -.05), (.10 * e, 0), (.085 * e, .05)], 'y', (0, y + .02, 0), punho, 14, tampa=False)]
    o += [membro([(0, y - .22 * e, z * e), (0, y - .35 * e, z * 1.25 * e)], [.036 * e, .033 * e], m, 7) for z in (-.075, -.025, .025, .075)][0]
    for z in (-.025, .025, .075):
        o += membro([(0, y - .22 * e, z * e), (0, y - .36 * e, z * 1.2 * e)], [.036 * e, .033 * e], m, 7)
    return o + membro([(0, y - .08 * e, .10 * e), (0, y - .20 * e, .17 * e)], [.036 * e, .032 * e], m, 7)


def gladiador():
    T = [elip((0, 1.17, 0), (.27, .33, .19), 'bronze', 20), elip((0, 1.33, .01), (.31, .16, .19), 'bronze', 18)]
    T += [elip((s * .12, 1.27, .13), (.12, .10, .075), 'bronze', 14) for s in (1, -1)] + [elip((s * .055, y, .165), (.05, .045, .03), 'bronze', 8) for s in (1, -1) for y in (1.12, 1.02)]
    T += [giro([(.255, .86), (.275, .90), (.255, .95)], 'y', (0, 0, 0), 'couro', 20, tampa=False), caixa(0, .905, .25, .11, .09, .05, 'ouro', .02)]
    T += [giro([(.25, .88), (.36, .56)], 'y', (0, 0, 0), 'time', 24, tampa=False), giro([(.25, .87), (.33, .58)], 'y', (0, 0, 0), 'couro', 24, tampa=False)]
    for k in range(12):
        a = 2 * PI * k / 12
        T += [cone((math.cos(a) * .27, .87, math.sin(a) * .23), (math.cos(a) * .375, .60, math.sin(a) * .345), .036, .040, 'couro', 6), elip((math.cos(a) * .375, .60, math.sin(a) * .345), .034, 'ouro', 6)]
    T += [cone((0, 1.40, 0), (0, 1.56, 0), .085, .08, 'pele', 12), elip((0, 1.66, .01), (.125, .155, .135), 'pele', 16)]
    # elmo com aba, grade e crista
    T += [giro([(.165, 1.60), (.172, 1.70), (.150, 1.80), (.09, 1.87), (.001, 1.895)], 'y', (0, 0, -.005), 'bronze', 24, tampa=False), giro([(.165, 1.69), (.25, 1.665), (.255, 1.68), (.168, 1.715)], 'y', (0, 0, 0), 'ouro', 24, tampa=False)]
    T += [tubo([(math.sin(a) * .155, 1.57 + b, math.cos(a) * .155) for a in np.linspace(-1.1, 1.1, 9)], .011, 'bronze', 5) for b in (0, .05, .10)] + [tubo([(math.sin(a) * .156, 1.55, math.cos(a) * .156), (math.sin(a) * .158, 1.69, math.cos(a) * .158)], .011, 'bronze', 5) for a in (-1.1, -.55, 0, .55, 1.1)]
    T += olhos(1.655, .115, .05, .026)
    cr = [(math.sin(a), math.cos(a)) for a in np.linspace(-1.15, 1.75, 13)]
    v = [(s * .035, 1.70 + c * r, -n * r) for s in (1, -1) for r in (.17, .335) for n, c in cr]; k = 13
    f = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [(2 * k + i, 3 * k + i, 3 * k + i + 1, 2 * k + i + 1) for i in range(k - 1)] + [(k + i, k + i + 1, 3 * k + i + 1, 3 * k + i) for i in range(k - 1)] + [(0, k, 3 * k, 2 * k), (k - 1, 3 * k - 1, 4 * k - 1, 2 * k - 1)]
    T += [suaviza(malha(v, f, 'time'), 40)]
    def perna():
        return membro([(0, 0, 0), (0, -.38, .03), (0, -.76, 0)], [.115, .085, .062], 'pele', 12) + [cone((0, -.40, .045), (0, -.72, .02), .092, .072, 'bronze', 12), elip((0, -.38, .075), (.075, .075, .05), 'ouro', 10), caixa(0, -.795, .055, .13, .05, .30, 'couro', .02), elip((0, -.76, .06), (.058, .05, .12), 'pele', 10)]
    def braco(d):
        b = membro([(0, 0, 0), (0, -.29, .02), (0, -.56, .05)], [.10, .078, .06], 'pele', 12) + [elip((0, .02, 0), (.135, .11, .135), 'bronze', 14)]
        if d:
            b += [giro([(.088 - i * .003, -.05 - i * .055), (.108 - i * .003, -.075 - i * .055), (.088 - i * .003, -.10 - i * .055)], 'y', (0, 0, .015), 'aco', 14, tampa=False) for i in range(8)]
            return b + [o for o in luvona(-.58, 'couro', 'ouro', .95)]
        esc = [giro([(.001, .10), (.10, .085), (.12, .05), (.40, .015), (.46, -.02), (.47, -.04), (.44, -.05), (.001, -.03)], 'x', (-.13, -.42, .05), ['ouro', 'ouro', 'time_metal', 'ouro', 'ouro', 'couro', 'couro'], 32, tampa=False)]
        for q in range(8):
            a = 2 * PI * q / 8
            esc += [elip((-.155, -.42 + math.cos(a) * .28, .05 + math.sin(a) * .28), (.02, .045, .045), 'ouro', 8)]
        return b + [espelha_so(o) for o in esc]
    return dict(tronco=T, perna=perna(), braco_d=braco(True), braco_e=braco(False))


def espelha_so(o):
    e = espelha(o); bpy.data.objects.remove(o); return e


def goleiro():
    T = [elip((0, 1.14, 0), (.255, .34, .185), 'time', 20), elip((0, 1.33, 0), (.29, .16, .17), 'time', 18), elip((0, .86, 0), (.235, .17, .175), 'preto', 18)]
    T += par(elip((.20, 1.38, 0), (.13, .10, .15), 'preto', 14)) + [giro([(.105, 1.44), (.125, 1.50), (.10, 1.53)], 'y', (0, 0, 0), 'preto', 16, tampa=False)]
    pts, fs = texto('1', .34, None, None)
    al = bpy.data.objects[T[0].name]
    T += [adesivo(al, pts, fs, (0, 1.16, .5), (1, 0, 0), (0, 1, 0), 'branco', .012, .06), adesivo(al, pts * 1.35, fs, (0, 1.16, -.5), (-1, 0, 0), (0, 1, 0), 'branco', .012, .06)]
    T += [cone((0, 1.42, 0), (0, 1.56, 0), .078, .074, 'pele', 12), elip((0, 1.68, .01), (.130, .165, .140), 'pele', 18), elip((0, 1.655, .150), (.026, .034, .034), 'pele_e', 8)]
    T += par(elip((.132, 1.67, 0), (.02, .035, .028), 'pele_e', 8)) + olhos(1.70, .122, .050, .026) + par(membro([(.012, 1.615, .152), (.055, 1.608, .143), (.092, 1.625, .115)], [.017, .020, .009], 'preto', 7)[0])
    T += par(tubo([(.022, 1.745, .142), (.075, 1.752, .122)], .010, 'preto', 5)) + [elip((0, 1.74, -.03), (.142, .10, .135), 'preto', 14)]
    T += [elip((0, 1.80, -.01), (.158, .062, .165), 'couro', 16), caixa(0, 1.785, .165, .20, .018, .12, 'couro', .008, inclina=0), elip((0, 1.862, -.01), .016, 'couro', 6)]
    def perna():
        return [cone((0, .02, 0), (0, -.26, .01), .135, .125, 'preto', 14)] + membro([(0, -.24, .01), (0, -.38, .03)], [.088, .078], 'pele', 12) + membro([(0, -.40, .03), (0, -.74, 0)], [.088, .066], 'time', 12) + [giro([(.090, -.43), (.097, -.40), (.090, -.37)], 'y', (0, 0, .03), 'branco', 14, tampa=False), elip((0, -.765, .05), (.072, .055, .155), 'preto', 12), caixa(0, -.81, .05, .12, .025, .28, 'branco', .01)]
    def braco(d):
        return membro([(0, 0, 0), (0, -.29, .02), (0, -.56, .05)], [.105, .085, .066], 'time', 12) + [giro([(.074, -.50), (.082, -.48), (.076, -.45)], 'y', (0, 0, .042), 'preto', 14, tampa=False)] + luvona(-.60, 'luva', 'preto', 1.15)
    return dict(tronco=T, perna=perna(), braco_d=braco(True), braco_e=braco(False))


def robo():
    T = [caixa(0, 1.18, 0, .56, .50, .34, 'branco', .09, 3, afina=(1.12, 1.08)), caixa(0, .88, 0, .30, .16, .24, 'escuro', .04), caixa(0, .80, 0, .40, .10, .28, 'cinza', .03)]
    T += [caixa(0, 1.26, .175, .34, .16, .06, 'tela', .025), caixa(0, 1.26, .200, .26, .030, .02, 'luz_time'), caixa(0, 1.05, .160, .22, .10, .06, 'time', .02)] + par(caixa(.235, 1.10, .150, .035, .30, .05, 'luz_time', .01))
    T += [giro([(.075, 1.42), (.075, 1.52)], 'y', (0, 0, 0), 'escuro', 14), caixa(0, 1.68, 0, .42, .32, .32, 'branco', .08, 3), caixa(0, 1.68, .140, .34, .22, .06, 'tela', .03)]
    T += par(giro([(.001, .012), (.042, .010), (.045, 0)], 'z', (.085, 1.70, .172), 'ciano', 14, tampa=False)) + [tubo([(-.06, 1.615, .172), (0, 1.60, .175), (.06, 1.615, .172)], .010, 'ciano', 5)]
    T += par(cilindro((.225, 1.68, 0), .065, .06, 'x', 'time', 16, b=.015)) + par(tubo([(.12, 1.83, -.04), (.16, 1.98, -.06)], .012, 'aco', 6)) + par(elip((.163, 2.0, -.06), .030, 'luz_time', 8))
    T += [caixa(0, 1.20, -.22, .36, .36, .14, 'escuro', .04)] + [caixa(0, 1.10 + i * .07, -.30, .26, .028, .02, 'luz_time') for i in range(3)]
    def perna():
        return [elip((0, 0, 0), .10, 'escuro', 12), caixa(0, -.18, .01, .15, .26, .17, 'branco', .04), cilindro((0, -.36, .02), .068, .20, 'x', 'escuro', 14, b=.012), caixa(0, -.56, .02, .17, .30, .20, 'branco', .05, afina=(.85, .85)), caixa(0, -.50, .125, .06, .16, .02, 'luz_time'), caixa(0, -.775, .05, .21, .09, .34, 'escuro', .035)]
    def braco(d):
        return [elip((0, .01, 0), .125, 'time', 16), cone((0, -.05, 0), (0, -.27, .02), .058, .058, 'escuro', 12), cilindro((0, -.30, .02), .072, .16, 'x', 'cinza', 14, b=.012), caixa(0, -.45, .04, .17, .24, .19, 'branco', .05), caixa(0, -.45, .138, .05, .16, .015, 'luz_time')] + luvona(-.60, 'escuro', 'luz_time', 1.3)
    return dict(tronco=T, perna=perna(), braco_d=braco(True), braco_e=braco(False))


def pinguim_g():
    T = [elip((0, .98, 0), (.40, .60, .34), 'pena', 26), elip((0, .90, .085), (.315, .52, .285), 'barriga', 24), elip((0, 1.58, .01), (.25, .245, .24), 'pena', 22)]
    T += [elip((s * .095, 1.585, .125), (.115, .135, .125), 'barriga', 16) for s in (1, -1)] + olhos(1.62, .232, .085, .036)
    T += [cone((0, 1.545, .21), (0, 1.505, .42), .066, .010, 'laranja', 14), cone((0, 1.515, .21), (0, 1.480, .36), .046, .008, 'laranja', 12)]
    T += [giro([(.265, -.075), (.315, -.02), (.315, .03), (.25, .075)], 'y', (0, 1.35, .01), 'time', 24, tampa=False), caixa(.16, 1.08, .325, .15, .44, .06, 'time', .025, inclina=-.02), caixa(.16, .885, .345, .152, .04, .062, 'branco', .01)]
    T += [elip((0, 1.76, 0), (.225, .17, .22), 'time', 20), giro([(.225, -.04), (.255, 0), (.225, .04)], 'y', (0, 1.72, .0), 'branco', 22, tampa=False), elip((0, 1.945, 0), .075, 'branco', 12), cone((0, .52, -.26), (0, .36, -.50), .14, .02, 'pena', 10)]
    def perna():
        return [cone((0, -.28, 0), (0, -.70, .02), .15, .085, 'pena', 14), elip((0, -.775, .09), (.135, .055, .21), 'laranja', 14)] + [elip((x, -.785, .27), (.045, .042, .075), 'laranja', 8) for x in (-.075, 0, .075)]
    def braco(d):
        c = elip((0, -.28, .01), (.055, .34, .15), 'pena', 16)
        return [c, giro([(.10, -.03), (.115, 0), (.10, .03)], 'y', (0, -.50, .01), 'time', 14, tampa=False)] + luvona(-.55, 'luva', 'time', 1.35)
    return dict(tronco=T, perna=perna(), braco_d=braco(True), braco_e=braco(False))


def astronauta():
    T = [elip((0, 1.13, 0), (.30, .35, .225), 'branco', 22), elip((0, 1.32, 0), (.32, .17, .20), 'branco', 18), elip((0, .84, 0), (.255, .17, .20), 'branco', 18), giro([(.265, -.03), (.285, 0), (.265, .03)], 'y', (0, .93, 0), 'time', 22, tampa=False)]
    T += [caixa(0, 1.20, -.27, .46, .60, .24, 'cinza', .06, 3), caixa(0, 1.20, -.40, .30, .40, .05, 'branco', .03)] + par(cilindro((.13, .86, -.28), .06, .12, 'y', 'escuro', 14, r2=.045))
    T += [caixa(0, 1.18, .215, .28, .19, .09, 'cinza', .03)] + [cilindro((x, 1.21, .265), .022, .02, 'z', m, 10) for x, m in ((-.08, 'laranja'), (-.02, 'ciano'), (.04, 'ouro'))] + [caixa(.02, 1.145, .263, .18, .035, .015, 'time')]
    T += [giro([(.20, 1.44), (.225, 1.48), (.20, 1.52)], 'y', (0, 0, 0), 'aco', 22, tampa=False), elip((0, 1.70, 0), (.255, .255, .245), 'branco', 26), elip((0, 1.70, .080), (.205, .175, .200), 'visor', 24)]
    T += [tubo([(math.cos(a) * .213, 1.70 + math.sin(a) * .182, .115 + .02 * abs(math.sin(a))) for a in np.linspace(0, 2 * PI, 25)[:-1]], .020, 'time', 7, fecha=True)] + par(cilindro((.255, 1.70, 0), .055, .05, 'x', 'time', 16, b=.012)) + [tubo([(.25, 1.72, -.05), (.27, 1.95, -.08)], .010, 'aco', 5), elip((.27, 1.97, -.08), .022, 'laranja', 8)]
    def perna():
        return membro([(0, 0, 0), (0, -.38, .03), (0, -.68, 0)], [.145, .12, .115], 'branco', 14) + [giro([(.128, -.03), (.142, 0), (.128, .03)], 'y', (0, -.22, .015), 'time', 16, tampa=False), elip((0, -.38, .085), (.085, .095, .06), 'cinza', 12), giro([(.12, -.69), (.135, -.66), (.12, -.62)], 'y', (0, 0, 0), 'aco', 16, tampa=False), elip((0, -.755, .05), (.115, .075, .185), 'branco', 14), caixa(0, -.805, .05, .20, .04, .34, 'sola', .015)]
    def braco(d):
        return membro([(0, 0, 0), (0, -.29, .02), (0, -.55, .05)], [.135, .11, .092], 'branco', 14) + [giro([(.118, -.03), (.135, 0), (.118, .03)], 'y', (0, -.17, .01), 'time', 16, tampa=False), giro([(.095, -.52), (.11, -.50), (.095, -.47)], 'y', (0, 0, .045), 'aco', 16, tampa=False)] + luvona(-.60, 'cinza', 'time', 1.25)
    return dict(tronco=T, perna=perna(), braco_d=braco(True), braco_e=braco(False))


GOLEIROS = dict(gladiador=gladiador, goleiro=goleiro, robo=robo, pinguim=pinguim_g, astronauta=astronauta)
OMBRO = dict(gladiador=(.33, 1.36), goleiro=(.30, 1.37), robo=(.40, 1.34), pinguim=(.385, 1.24), astronauta=(.37, 1.35))
QUADRIL = dict(gladiador=(.13, .82), goleiro=(.12, .83), robo=(.13, .80), pinguim=(.16, .80), astronauta=(.14, .82))
TAM = 2.0


def goleiros():
    g, meta = Glb(), {}
    for nome, faz in GOLEIROS.items():
        t0 = time.time(); limpa(); g_materiais()
        partes = {k: solda(coleta(v)) for k, v in faz().items()}
        (ox, oy), (qx, qy) = OMBRO[nome], QUADRIL[nome]
        onde = dict(tronco=[(0, 0, 0)], braco_d=[(-ox, oy, 0)], braco_e=[(ox, oy, 0)], perna=[(-qx, qy, 0), (qx, qy, 0)])
        tudo = [{'pos': partes[k]['pos'] + np.array(o, 'f4'), 'idx': partes[k]['idx']} for k, os_ in onde.items() for o in os_]
        nv = nt = 0
        for k, d in partes.items():
            mundo = dict(d); mundo['pos'] = d['pos'] + np.array(onde[k][0], 'f4')
            ao = oclusao(mundo, tudo, 40, .5, chao=False, forca=.85)
            d['ao'] = ao; d['pos'] = d['pos'] * TAM
            a, b = g.peca(nome + '_' + k, d); nv += a; nt += b
        meta[nome] = dict(ombro=[ox * TAM, oy * TAM], quadril=[qx * TAM, qy * TAM])
        print(f'{nome}: {nv} vertices, {nt} triangulos, {time.time() - t0:.1f}s', flush=True)
    arq = os.path.join(RAIZ, 'modelos', 'goleiros.json'); g.grava(arq, meta); print(os.path.getsize(arq) // 1024, 'KB')


import time  # noqa: E402

if __name__ == '__main__':
    oque = sys.argv[1] if len(sys.argv) > 1 else 'torcida'
    if oque == 'torcida':
        torcida(sys.argv[2:] or list(FIGURAS))
    else:
        goleiros()
