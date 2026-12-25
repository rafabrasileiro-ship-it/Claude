#!/usr/bin/env python3
"""Gera as malhas dos veículos. Uso: veiculos.py <assets/gl> [id...]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from carros import *
from pesados import *
from caminhoes import *
from especiais import *
from recuperados import *
from gangster import gangster
from tempo import chronos
OUT = sys.argv[1] + '/'

def c11(M): k, c, dz = hatch(M); stripes(M, [k], 0, .26, [(.86, 1.66)]); stripes(M, [c], 0, .26, [(-1.25, .02)])
def c12(M):
    k, c, dz = hatch(M, kit=True); stripes(M, [k], 0, .20, [(.86, 1.66)]); stripes(M, [c], 0, .20, [(-1.25, .02)])
    for s in (1, -1): stripes(M, [k], .17, .07, [(.86, 1.66)], 'white'); stripes(M, [c], .17, .07, [(-1.25, .02)], 'white'); break
def c13(M): k, c, dz = hatch(M, rally=True, lift=.05); stripes(M, [k], 0, .22, [(.86, 1.62)]); stripes(M, [c], 0, .22, [(-1.25, -.55)]); k.patch(M, '+y', [(-1.72, .62 + dz), (1.6, .56 + dz), (1.6, .66 + dz), (-1.72, .80 + dz)], 'black', .004, .003, .08, both=True)
def c05(M): frostbite(M)
def c14(M): k, c = sedan(M); stripes(M, [k], 0, .24, [(1.16, 2.24), (-2.26, -1.56)]); stripes(M, [c], 0, .24, [(-.92, .34)])
def c15(M): k, c = sedan(M, True); stripes(M, [k], 0, .24, [(1.16, 2.24), (-2.26, -1.56)]); stripes(M, [c], 0, .24, [(-.92, -.26), (.06, .34)])
def c02(M): k, c = musc(M, 'marauder'); stripes(M, [k], 0, .30, [(1.76, 2.26)]); stripes(M, [c], 0, .34, [(-.84, .12)])
def c16(M): k, c = musc(M, 'maverick'); stripes(M, [k], 0, .22, [(1.0, 1.28), (1.96, 2.2)]); stripes(M, [c], 0, .22, [(-.90, .08)])
def c17(M): k, c = musc(M, 'opala'); stripes(M, [k], 0, .20, [(1.0, 2.24), (-2.36, -1.66)]); stripes(M, [c], 0, .20, [(-.80, .20)])
def c03(M): k, c = wedge(M); stripes(M, [k], 0, .22, [(1.22, 1.98)]); stripes(M, [c], 0, .22, [(-.56, .08)])
def c08(M): k, c = wedge(M, True); stripes(M, [k], 0, .26, [(1.22, 1.86)])

def c20(M): suv(M)
def c25(M): suv(M, True)
def c23(M): pickup(M, True, bull=True)
def c21(M): rustbucket(M)
def c22(M): hauler(M)
def c00(M): buggy(M, 0)
def c01(M): buggy(M, 1)
def c07(M): swamp(M)

def c04(M): brutus(M)
def c09(M): sandcrawler(M)
def c06(M): avalanche(M)
def c19(M): jacare(M)
def c27(M): guarani(M)
def c28(M): tatra(M)
def c29(M): gangster(M)
def c30(M): chronos(M)

def c26(M): baron(M)
def c24(M): trike(M)
def c10(M): havoc(M)
def c18(M): f14(M)

CARS = {26: ('Steam Baron', c26), 24: ('Ratrod Trike', c24), 10: ('Havoc X-1', c10), 18: ('Jet F-14', c18), 4: ('Brutus 6x6', c04), 9: ('Sandcrawler', c09), 6: ('Avalanche', c06), 19: ('Jacaré', c19), 27: ('Guarani 6x6', c27), 28: ('Tatra 8x8', c28), 20: ('Sahara Hunter', c20), 25: ('Penetrator', c25), 23: ('Thunder Titan', c23), 21: ('Rustbucket', c21), 22: ('Hauler 4x4', c22), 0: ('Scrapper', c00), 1: ('Dirt Devil', c01), 7: ('Swamp Rat', c07), 11: ('Pocket Rocket', c11), 12: ('Street GTI', c12), 13: ('Turbo Hornet', c13), 5: ('Frostbite', c05), 14: ('Road Sentinel', c14), 15: ('Highway Patrol', c15), 2: ('Marauder', c02), 16: ('Maverick', c16), 17: ('Opala', c17), 3: ('Vulcan Interceptor', c03), 8: ('Dune Wraith', c08), 29: ('Bootlegger', c29), 30: ('Chronos', c30)}
# ---------------------------------------------------------------- encaixes: g = metralhadora central (x[, z]), G = par (x, y[, z]), h = arma pesada (x[, z]), r = traseira (x, z),
# n = nitro (x, y, z, comprimento), j = jatos de salto ((x1, x2), y, z), w = aerofólio (x, z, largura). Sem z: apoia na peça mais alta naquele ponto.
def sil(x, y, z, k=1., d=.42): return dict(n=(x, y, z, k), j=((x - d, x + d), y, z))
MT = {
 11: dict(g=(1.10,), G=(1.10, .42), h=(-.62,), r=(-2.02, .44), w=(-1.50, None, .86), **sil(.02, .90, .40, .92)),
 12: dict(g=(1.10,), G=(1.10, .44), h=(-.55,), r=(-2.06, .44), **sil(.02, .97, .42, .92)),
 13: dict(g=(1.12,), G=(1.12, .30), h=(-.95,), r=(-2.06, .50), **sil(.02, .97, .47, .92)),
 5: dict(g=(1.30,), G=(1.44, .36), h=(-.86, 1.795), r=(-2.12, .50), **sil(.02, .97, .62, .90)),
 14: dict(g=(1.55,), G=(1.55, .48), h=(-.36,), r=(-2.70, .46), w=(-2.06, None, 1.), **sil(.02, .99, .44, 1.05, .5)),
 15: dict(g=(1.55,), G=(1.55, .48), h=(-.62,), r=(-2.70, .46), w=(-2.06, None, 1.), **sil(.02, .99, .44, 1.05, .5)),
 2: dict(g=(1.98,), G=(1.60, .56), h=(-.36,), r=(-2.62, .46), **sil(.05, 1.02, .46, 1.0, .46)),
 16: dict(g=(1.12,), G=(1.42, .54), h=(-.38,), r=(-2.50, .46), w=(-1.98, None, .98), **sil(.06, .93, .44, 1.0, .46)),
 17: dict(g=(1.55,), G=(1.55, .48), h=(-.30,), r=(-2.76, .46), w=(-2.14, None, 1.), **sil(.04, .93, .46, 1.05, .5)),
 3: dict(g=(1.36,), G=(1.36, .50), h=(-.28,), r=(-2.42, .44), **sil(.02, 1.01, .36, 1.0, .46)),
 8: dict(g=(1.36,), G=(1.36, .50), h=(-1.30,), r=(-2.42, .44), **sil(.02, 1.01, .36, 1.0, .46)),
 20: dict(g=(1.45,), G=(1.45, .48), h=(-.28,), r=(-2.84, .88), **sil(.0, 1.06, .86, .95, .40)),
 25: dict(g=(.06,), G=(1.52, .68), h=(-1.55,), r=(-2.46, .60), **sil(.0, 1.04, .72, .95, .42)),
 23: dict(g=(1.18,), G=(1.60, .56), h=(-1.72, 1.60), r=(-3.02, .98), **sil(-.02, 1.06, 1.04, .98, .42)),
 21: dict(g=(1.40,), G=(1.40, .30), h=(-1.86, .985), r=(-2.98, .50), **sil(-.02, 1.00, .60, .92, .42)),
 22: dict(g=(1.30,), G=(1.50, .52), h=(-1.10, 1.437), r=(-3.02, .88), **sil(.0, 1.00, .83, 1.05, .5)),
 0: dict(g=(1.30,), G=(1.02, .34), h=(-.16,), r=(-1.98, .50), **sil(.02, .60, .52, .86, .36)),
 1: dict(g=(1.22,), G=(1.02, .34), h=(-.18,), r=(-1.98, .60), **sil(.02, .66, .60, .86, .36)),
 7: dict(g=(1.22,), G=(1.06, .30), h=(-.18, 2.09), r=(-2.18, .52), **sil(.02, .74, .96, .92, .40)),
 4: dict(g=(2.36,), G=(2.36, .60), h=(-1.90,), r=(-3.40, .94), **sil(.62, 1.24, 1.36, 1.0, .40)),
 9: dict(g=(2.36,), G=(2.36, .60), h=(-1.10, 2.835), r=(-3.40, .94), **sil(.62, 1.24, 1.36, 1.0, .40)),
 6: dict(g=(1.75,), G=(1.75, .44), h=(-1.55,), r=(-2.86, .86), **sil(.20, 1.17, 1.22, .95, .46)),
 19: dict(g=(2.10,), G=(2.10, .36), h=(-.52,), r=(-3.92, .84), **sil(-.10, 1.20, 1.16, 1.05, .46)),
 27: dict(g=(2.62,), G=(2.62, .46), h=(-1.12,), r=(-3.44, 1.02), n=(0, 0, 0, 0), j=((0, 0), 0, 0)),
 28: dict(g=(4.52, 1.10), G=(4.52, .84, 1.06), h=(3.30,), r=(-4.92, 1.10), **sil(-.52, 1.30, 1.30, 1.1, .46)),
 26: dict(g=(3.36,), G=(3.30, .66), h=(-2.72,), r=(-4.14, 1.02), **sil(2.10, 1.14, 1.62, 1.0, .46)),
 24: dict(g=(1.02, 1.60), G=(1.20, .34, 1.40), h=(-1.04,), r=(-1.78, .78), n=(.22, .47, .66, .62), j=((.08, .40), .47, .60)),
 10: dict(g=(1.66,), G=(1.62, .30), h=(-1.40,), r=(-2.72, .98), **sil(-.10, 1.02, .92, .80, .34)),
 18: dict(g=(.10, 1.545), G=(.10, 1.33, 1.545), h=(.44, .905), r=(-3.34, 1.16), n=(-.98, 1.09, 1.29, .90), j=((-1.0, 1.02), .62, .96)),
 30: dict(g=(1.20,), G=(1.20, .40), h=(-.20,), r=(-2.16, .46), **sil(.02, .93, .42, .94)),
 29: dict(g=(1.15,), G=(1.15, .27), h=(-.55,), r=(-2.20, .52), **sil(.02, .90, .50, .90, .36)),
}

def encaixes(M, i):
    m = MT[i]; z = lambda x, y=0.: M.top(x, y) or 1.
    q = m['g']; M.anchor(1, (q[0], 0, q[1] if len(q) > 1 else z(q[0])))
    q = m['G']; M.anchor(11, (q[0], q[1], q[2] if len(q) > 2 else z(q[0], q[1])))
    q = m['h']; M.anchor(2, (q[0], 0, q[1] if len(q) > 1 else z(q[0])))
    M.anchor(3, (m['r'][0], 0, m['r'][1])); n = m['n']; M.anchor(4, n[:3], k=n[3]); xs, y, zz = m['j']
    for x in xs: M.anchor(6, (x, y, zz), k=1. if n[3] else 0.)
    if i == 18: M.anchor(12, (-.95, 0, z(-.95)))   # arma pesada de costas (morteiro/EMP): no dorso do caça
    if m.get('w'): x, zw, k = m['w']; M.anchor(8, (x, 0, zw if zw else z(x, .5)), k=k)
    zm = np.concatenate(M.V)[..., 2].max()
    c = M.center('lamp', lambda c, n: (n[:, 0] > .4) & (c[:, 1] > .12) & (c[:, 2] < zm * .72) & (c[:, 0] > 0))
    if c is None: c = M.center('nCyan', lambda c, n: (c[:, 1] > .1) & (c[:, 0] > .8))
    if c is None: c = np.array([2.0, .0, .7])
    M.anchor(9, c); t = M.center('tail', lambda c, n: (c[:, 1] > .05) & (c[:, 0] < 0)); t = np.array([-2.6, .5, .9]) if t is None else t; M.anchor(10, t)

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for i in ([int(a) for a in sys.argv[2:]] or CARS):
        n, f = CARS[i]; M = Model(n)
        try: f(M); encaixes(M, i); finish(M, OUT + ('v%02d.bin' if Q > .8 else 'v%02db.bin') % i, samples=96 if Q > .8 else 64)
        except Exception: import traceback; print('FALHA', n); traceback.print_exc(limit=-4)
