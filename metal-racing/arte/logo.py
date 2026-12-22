#!/usr/bin/env python3
"""Logotipo METAL RACING em metal 3D (Cycles), com fundo transparente. Uso: logo.py <saida.png> <largura> <amostras> <linha|bloco> ; env PH, CENA_TMP, FONTES
Letras inclinadas: METAL em aço escovado e riscado, RACING em tinta laranja lascada nas quinas, sobre uma chapa escura parafusada."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cena import *
SAI, W, AM = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); LINHA = sys.argv[4] != 'bloco'; FT = os.environ['FONTES'] + '/sairac900.ttf'

def desgaste(N, raio=.035, corte=.13):
    """Máscara das quinas (normal arredondada × normal da malha), quebrada por ruído."""
    b = N.n('Bevel', samples=8); b.inputs['Radius'].default_value = raio; g = N.n('NewGeometry'); d = N.n('VectorMath', operation='DOT_PRODUCT'); N.l(b.outputs[0], d.inputs[0]); N.l(g.outputs['Normal'], d.inputs[1])
    e = N.math('SUBTRACT', 1, d.outputs['Value']); q = N.math('MULTIPLY', e, N.math('MULTIPLY_ADD', N.ruido(9, 8), 3.2, -.75)); return N.math('MULTIPLY', N.math('SUBTRACT', q, corte), 26, clamp=True)
def riscos(N, ex=1.6, ey=46., ez=46.):
    c = N.n('TexCoord'); m = N.n('Mapping'); m.inputs['Scale'].default_value = (ex, ey, ez); m.inputs['Rotation'].default_value = (0, .21, 0); N.l(c.outputs['Object'], m.inputs[0]); x = N.n('TexNoise'); x.inputs['Scale'].default_value = 1; x.inputs['Detail'].default_value = 5; N.l(m.outputs[0], x.inputs[0]); return x.outputs[0]
def aco():
    N = No('aco_logo'); r = riscos(N); r2 = riscos(N, 7., 120., 120.); n = N.ruido(2.1, 7); e = desgaste(N)
    g = N.n('NewGeometry'); sz = N.n('SeparateXYZ'); N.l(g.outputs['Position'], sz.inputs[0]); fz = N.math('FRACT', N.math('MULTIPLY', N.math('SUBTRACT', sz.outputs[2], 0 if LINHA else .75), 1.28)); k = N.math('MULTIPLY', N.math('MULTIPLY_ADD', r, .46, .34), N.math('MULTIPLY_ADD', fz, .75, .55)); cc = N.n('CombineColor'); N.l(k, cc.inputs[0]); N.l(N.math('MULTIPLY', k, 1.01), cc.inputs[1]); N.l(N.math('MULTIPLY', k, 1.04), cc.inputs[2]); suj = N.math('MULTIPLY', N.math('SUBTRACT', n, .52), 5, clamp=True)
    base = N.mix(N.math('MULTIPLY', suj, .55), cc.outputs[0], (.085, .06, .045)); base = N.mix(e, base, (.86, .86, .88)); N.set('Base Color', base); N.set('Metallic', N.math('MULTIPLY_ADD', suj, -.35, 1.)); N.set('Roughness', N.math('ADD', N.math('MULTIPLY', r2, .24), N.math('MULTIPLY_ADD', suj, .22, .15)))
    b = N.n('Bump'); b.inputs['Strength'].default_value = .35; b.inputs['Distance'].default_value = .012; N.l(N.math('ADD', N.math('MULTIPLY', r2, .5), N.math('MULTIPLY', n, 1.2)), b.inputs['Height']); N.l(b.outputs[0], N.bs.inputs['Normal']); return N.m
def tinta(c1, c2):
    N = No('tinta_logo'); e = desgaste(N, .04, .11); n = N.ruido(3.3, 9); lasca = N.math('MAXIMUM', e, N.math('MULTIPLY', N.math('SUBTRACT', N.math('MULTIPLY_ADD', n, 1., N.math('MULTIPLY', N.ruido(15, 6), .35)), .80), 40, clamp=True))
    g = N.n('NewGeometry'); s = N.n('SeparateXYZ'); N.l(g.outputs['Position'], s.inputs[0]); t = N.math('MULTIPLY_ADD', s.outputs[2], 1.45, -.06, True); cor = N.mix(t, c1, c2); r2 = riscos(N, 7., 120., 120.)
    N.set('Base Color', N.mix(lasca, cor, N.mix(r2, (.20, .17, .15), (.62, .60, .60)))); N.set('Metallic', N.math('MULTIPLY', lasca, .95)); N.set('Roughness', N.math('ADD', N.math('MULTIPLY', lasca, .06), N.math('MULTIPLY_ADD', N.ruido(5, 5), .16, .20)))
    N.set('Coat Weight', N.math('MULTIPLY_ADD', lasca, -1, 1)); N.bs.inputs['Coat Roughness'].default_value = .06; b = N.n('Bump'); b.inputs['Strength'].default_value = .5; b.inputs['Distance'].default_value = .010; N.l(N.math('MULTIPLY', lasca, -1), b.inputs['Height']); N.l(b.outputs[0], N.bs.inputs['Normal']); return N.m
def chapa():
    N = No('chapa_logo'); e = desgaste(N, .03, .10); n = N.ruido(2.6, 8); N.set('Base Color', N.mix(e, N.mix(n, (.006, .007, .009), (.030, .030, .034)), (.42, .38, .34))); N.set('Metallic', .9); N.set('Roughness', N.math('MULTIPLY_ADD', n, .35, .26)); return N.m

SH = .22
def letras(t, tam, prof, mat, y, z, off=0., bis=.02, larg=None, x=0.):
    c = bpy.data.curves.new(t, 'FONT'); c.body = t; c.font = bpy.data.fonts.load(FT, check_existing=True); c.size = tam; c.extrude = prof; c.bevel_depth = bis; c.bevel_resolution = 2; c.offset = off; c.shear = SH; c.align_x = 'CENTER'; c.space_character = 1.02; c.resolution_u = 10
    o = bpy.data.objects.new(t, c); bpy.context.scene.collection.objects.link(o); o.data.materials.append(mat); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (x, y, z); bpy.context.view_layer.update()
    return o
def larg(o): return o.dimensions.x

s = novo(); mA, mT, mC = aco(), tinta((.50, .018, .002), (1., .30, .012)), chapa(); PR, BI = .15, .028
def par(t, tam, mat, x, z):
    """Letras com a chapa escura por trás; x = borda esquerda na linha de base."""
    o = letras(t, tam, PR, mat, 0, z, bis=BI); w = larg(o); o.location.x = x + w / 2; q = letras(t, tam, PR * .8, mC, .16, z, off=.062, bis=.02, x=x + w / 2); return w
if LINHA: a = par('METAL', 1., mA, 0, 0); b = par('RACING', 1., mT, a + .10, 0); LT, AL = a + .10 + b, .70
else:
    k = 1.8995 / 1.6912; a = par('METAL', k, mA, SH * .75, .75); b = par('RACING', 1., mT, 0, 0); LT, AL = max(a + SH * .75, b), .75 + .70 * k
# luz: oficina para o reflexo, faixa fria por cima, lados azul e laranja e contraluz quente
X, Z = LT / 2, AL / 2; ceu(PH + '/hdr/autoshop_01.hdr', 1.2, .55, .7); e = LT / 2
luz('AREA', (X - .6, -5, Z + 4.4), (X, 0, Z), 230 * e, (1, .97, .92), 3.6 * e, .6); luz('AREA', (X + 2.2 * e, -4.2, Z + 1.), (X, 0, Z - .2), 62 * e, (1, .70, .42), 1.2, 2.6); luz('AREA', (X - 2.4 * e, -3.2, Z - 1.4), (X, 0, Z), 46 * e, (.42, .66, 1), 1.2, 2.6); luz('AREA', (X, 2.4, Z + 3.2), (X, 0, Z), 240 * e, (1, .50, .16), 3 * e, .5)
MX, MZ = .16, .16; asp = (LT + 2 * MX + SH * .1) / (AL + 2 * MZ); H = int(round(W / asp)); dist = 16.; fv = 2 * math.degrees(math.atan((AL / 2 + MZ) / dist)) * 1.04
c = camera((X, -dist, Z - 2.6), (X + .02, 0, Z), fv, W, H); sc = bpy.context.scene; sc.cycles.samples = AM; sc.render.film_transparent = True; f = sc.render.image_settings; f.file_format = 'PNG'; f.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -.15; sc.render.filepath = SAI; bpy.ops.render.render(write_still=True)
