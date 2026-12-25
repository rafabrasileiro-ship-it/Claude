#!/usr/bin/env python3
"""Lê as malhas prontas e grava Encaixes.java (pontos das armas usados pela simulação e pelo desenho). Uso: encaixes.py <assets/gl> <Encaixes.java>"""
import sys, struct, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compacta import abre
A, OUT = sys.argv[1], sys.argv[2]
def ler(n):
    b = abre(open(os.path.join(A, n), 'rb').read()); m, nv, ni, nn, na, ng = struct.unpack_from('<6I', b, 0); sc = struct.unpack_from('<f', b, 24)[0]; box = struct.unpack_from('<6f', b, 28); o = 52
    nodes = []
    for _ in range(nn): t = struct.unpack_from('<I8f', b, o); o += 36; nodes.append(t)
    an = []
    for _ in range(na): t = struct.unpack_from('<I7f', b, o); o += 32; an.append(t)
    return box, nodes, an
L = []
for i in range(31):
    box, nodes, an = ler('v%02d.bin' % i); g = lambda t: [a[1:] for a in an if a[0] == t]
    f, d, h, r = g(1)[0], g(11)[0], g(2)[0], g(3)[0]; h2 = (g(12) or [h])[0]; ex = [e for e in g(5)]; e = max(ex, key=lambda e: abs(e[1])) if ex else (box[0], .4, .4, -1, 0, 0, 1)
    ax = [n for n in nodes if n[0] == 1]; rear = min(ax, key=lambda n: n[1]) if ax else (1, box[0] * .7, .8, .3, .4, 0, 0, 0, 0)
    L.append([f[0], f[2], d[0], abs(d[1]), d[2], h[0], h[2], h2[0], h2[2], r[0], r[2], e[0], abs(e[1]), e[2], 1 if e[5] > .5 else 0, rear[1], abs(rear[2]) or .5, box[0], box[3], max(-box[1], box[4]), box[5]])
s = '''package com.rafa.metalracing;

/** Pontos de apoio e medidas de cada chassi, tirados das malhas 3D (arquivo gerado por arte/encaixes.py). Unidades do carro: na corrida valem x1,5. */
final class Encaixes {
    private Encaixes() { }
    static final int GX = 0, GZ = 1, DX = 2, DY = 3, DZ = 4, HX = 5, HZ = 6, TX = 7, TZ = 8, RX = 9, RZ = 10, EX = 11, EY = 12, EZ = 13, EUP = 14, WX = 15, WY = 16, X0 = 17, X1 = 18, HW = 19, H = 20;
    /** Por chassi: metralhadora x,z | dupla x,y,z | arma pesada x,z | pesada no dorso x,z | traseira x,z | escapamento x,y,z,para cima | eixo de trás x,y | traseira, frente, meia-largura e altura do modelo. */
    static final float[][] P = {
'''
for i, l in enumerate(L): s += '        {' + ', '.join(('%.3f' % v).rstrip('0').rstrip('.') + 'f' for v in l) + '},   // %d\n' % i
s += '    };\n}\n'
open(OUT, 'w').write(s); print(s[:1800])
