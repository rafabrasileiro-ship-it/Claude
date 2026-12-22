#!/usr/bin/env python3
"""Carro do ícone do aplicativo (Cycles), com fundo transparente. Uso: icone.py <saida.png> <lado> <amostras> [id armas az dist alt fov] ; env PH, CENA_TMP
Luz: frente quente e larga, contraluz de fogo dos dois lados e por trás, fio azul no teto."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cena import *
A = sys.argv; SAI, L, AM = A[1], int(A[2]), int(A[3]); ID = int(A[4]) if len(A) > 4 else 16; W = tuple(int(x) - 1 for x in A[5]) if len(A) > 5 else (2, 0, -1, 0); AZ, DI, AL, FO, TZ = (float(x) for x in (A[6].split(',') if len(A) > 6 else '17,8.4,1.2,50,1.25'.split(',')))
s = novo(); camadas(); veiculo(ID, 0, 0, 0, W, farol=1.15, freio=.3, sujo=.10, gasto=.35, po=(.10, .07, .05), st=-.35 if AZ > 0 else .35)
a = math.radians(AZ); d = (math.cos(a), math.sin(a)); r = (-d[1], d[0]); P = lambda f, l, z: (d[0] * f + r[0] * l, d[1] * f + r[1] * l, z); T = (0, 0, 1.)
ceu(PH + '/hdr/autoshop_01.hdr', 2.2, .5, .55)
luz('AREA', P(6.5, -2.5, 5.2), T, 620, (1, .95, .88), 4.6, 1.4); luz('AREA', P(7, 3.5, 1.6), T, 170, (1, .82, .62), 2.6, 2.6)
luz('AREA', P(-4.2, -4.8, 2.0), (0, 0, 1.1), 560, (1, .26, .03), 2.4, 3.); luz('AREA', P(-4.2, 4.8, 2.0), (0, 0, 1.1), 560, (1, .26, .03), 2.4, 3.); luz('AREA', P(-5, 0, 4.4), (0, 0, 1.4), 420, (1, .50, .16), 3.4, 1.6)
q = P(DI, 0, AL); camera(q, (0, 0, TZ), FO, L, L); sc = bpy.context.scene; sc.cycles.samples = AM; sc.render.film_transparent = True; f = sc.render.image_settings
try: f.media_type = 'IMAGE'
except Exception: pass
f.file_format = 'OPEN_EXR'; f.color_mode = 'RGBA'; f.color_depth = '32'; sc.render.filepath = SAI + '.exr'; bpy.ops.render.render(write_still=True); c = ler_exr(SAI + '.exr'); al = c[..., 3:4]
from PIL import Image
g = brilho(c, .05, 1.1, (L / 300, L / 120, L / 50)); m = aces(g / np.maximum(al, .02), .92); Image.fromarray((np.clip(np.concatenate([m, al], -1), 0, 1) * 255 + .5).astype(np.uint8)).save(SAI)
