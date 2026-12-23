#!/usr/bin/env python3
"""Tabela de materiais do motor 3D (64 × 16 floats) e textura de ruído. Uso: materiais.py <assets/gl>"""
import struct, sys, os
# camadas do pacote mat: 0 pintura, 1 pintura gasta, 2 aço, 3 ferro escuro, 4 ferrugem, 5 borracha, 6 couro, 7 lona, 8 madeira, 9 xadrez, 10 zinco, 11 contêiner,
#                        12 concreto, 13 pintura industrial, 14 tijolo, 15 plástico, 16 painéis, 17 sinais
# modo: 0 cor × textura, 1 pintura do jogador, 2 segunda cor, 3 cor da vaga, 4 cor fixa só onde a textura tem tinta
def m(cor=(1, 1, 1), modo=0, cam=0, uv=.5, rel=1, rug=1, met=0, ver=0, emi=0, canal=0, mais=0, suj=1, desg=0, ef=0):
    return (*cor, modo, cam, uv, rel, rug, met, ver, emi, canal, mais, suj, desg, ef)
M = {
 'paint':   m(modo=1, ver=1, rel=.5, rug=1, mais=.12, desg=.7, uv=.7),
 'paint2':  m(modo=2, ver=1, rel=.5, rug=1, mais=.12, desg=.7, uv=.7),
 'slot':    m(modo=3, ver=1, rel=.5, rug=1, mais=.1, desg=.5, uv=.7),
 'matte':   m(modo=1, rel=1, rug=1.3, mais=.38, desg=1, uv=.9),
 'worn':    m(modo=1, cam=1, uv=.45, rel=1, ver=.35, desg=.9),
 'chrome':  m((1.5, 1.5, 1.52), cam=2, uv=.8, rel=.15, rug=.22, met=1, suj=.55),
 'steel':   m((.95, .96, 1), cam=2, uv=.8, met=1, suj=.8),
 'iron':    m((.9, .92, .95), cam=3, uv=.8, met=.85, rel=.8),
 'rust':    m(cam=4, uv=.5, met=.25),
 'tyre':    m((.85, .85, .87), cam=5, uv=1.6, rel=.8, suj=.9),
 'plastic': m(cam=15, uv=1.2, rel=.7, suj=.9),
 'glass':   m((.016, .022, .027), cam=0, rel=0, rug=.12, ver=1, suj=.45, mais=.02),
 'lamp':    m((1.25, 1.18, 1.0), cam=0, rel=0, rug=.2, ver=1, emi=2.2, canal=1, suj=.3),
 'tail':    m((.62, .02, .012), cam=0, rel=0, rug=.3, ver=1, emi=2.2, canal=2, suj=.3),
 'amber':   m((1.2, .42, .02), cam=0, rel=0, rug=.3, ver=1, emi=1.6, suj=.3),
 'beaconR': m((1.0, .03, .02), cam=0, rel=0, rug=.3, ver=1, emi=2.6, canal=3, suj=.2),
 'beaconB': m((.03, .12, 1.0), cam=0, rel=0, rug=.3, ver=1, emi=2.6, canal=4, suj=.2),
 'leather': m((.55, .33, .20), cam=6, uv=1.2),
 'canvas':  m((.62, .60, .46), cam=7, uv=.8, rel=1.2),
 'wood':    m(cam=8, uv=.5),
 'checker': m((1.0, 1.0, 1.02), cam=9, uv=.9, met=.9, rug=.9),
 'zinc':    m(cam=10, uv=.4, met=.5),
 'brass':   m((1.45, 1.02, .42), cam=2, uv=.8, rel=.3, rug=.6, met=1, suj=.6),
 'copper':  m((1.2, .72, .5), cam=2, uv=.8, rel=.5, rug=.8, met=1, suj=.7),
 'gun':     m((.72, .76, .84), cam=3, uv=1.2, met=1, rel=.6, rug=.75, desg=.6),
 'barrel':  m((.72, .76, .84), cam=3, uv=1.2, met=1, rel=.5, rug=.7, desg=.4, ef=1),
 'hazard':  m((1.12, .56, .03), modo=4, cam=13, uv=.45, rel=1, ver=.12, mais=.04, desg=1),
 'black':   m((.022, .022, .024), cam=0, ver=.9, mais=.1, desg=.35, uv=.7),
 'white':   m((1.0, 1.0, .97), cam=0, ver=.9, mais=.12, desg=.5, uv=.7),
 'red':     m((.60, .022, .018), cam=0, ver=1, mais=.1, desg=.5, uv=.7),
 'blue':    m((.02, .13, .72), cam=0, ver=1, mais=.06, desg=.4, uv=.7),
 'orange':  m((1.05, .28, .02), cam=0, ver=1, mais=.1, desg=.5, uv=.7),
 'cream':   m((1.05, .92, .66), cam=0, ver=1, mais=.12, desg=.5, uv=.7),
 'nCyan':   m((.10, .80, 1.2), cam=0, rel=0, rug=.3, ver=1, emi=2.4, suj=.1),
 'nMag':    m((1.2, .08, .75), cam=0, rel=0, rug=.3, ver=1, emi=2.4, suj=.1),
 'nOra':    m((1.25, .36, .03), cam=0, rel=0, rug=.3, ver=1, emi=2.4, suj=.1),
 'nGre':    m((.12, 1.1, .16), cam=0, rel=0, rug=.3, ver=1, emi=2.2, suj=.1),
 'concrete':m(cam=12, uv=.35),
 'cont':    m(modo=1, cam=11, uv=.4, rel=1, ver=.15, desg=.7),
 'brick':   m(cam=14, uv=.35),
 'indust':  m(modo=1, cam=13, uv=.5, ver=.1),
 'panel':   m(cam=16, uv=.0625, rel=0, rug=.8, ver=.3, suj=.6),
 'led':     m(cam=16, uv=.0625, rel=0, rug=.5, ver=.5, emi=1.7, canal=7, suj=.1),
 'cloth':   m((.42, .42, .46), cam=7, uv=1.6),
 'tanC':    m((.62, .40, .21), cam=0, rug=1.3, mais=.38, desg=1, uv=.9),
 'darkC':   m((.10, .13, .055), cam=0, rug=1.3, mais=.38, desg=1, uv=.9),
 'brownC':  m((.20, .095, .04), cam=0, rug=1.3, mais=.38, desg=1, uv=.9),
 'jetglow': m((.25, .62, 1.2), cam=0, rel=0, ver=0, emi=2.2, canal=5, suj=0),
 'grille':  m((.6, .6, .62), cam=15, uv=2.0, met=.4, rug=.8, suj=.7),
 'gasket':  m((.35, .35, .36), cam=15, uv=1.5, rug=1.1, suj=.8),
 'sign':    m(cam=17, uv=.0625, rel=0, rug=.8, ver=.3, suj=.6),
 'signE':   m(cam=17, uv=.0625, rel=0, rug=.5, ver=.5, emi=2.2, canal=7, suj=.1),
 'snow':    m((1.25, 1.28, 1.33), cam=12, uv=.3, rel=.35, rug=1, suj=0),
 'skin':    m((.75, .48, .34), cam=6, uv=2, rel=.4),
 'dirtm':   m((1, .8, .6), cam=12, uv=.3),
 'olive':   m((.17, .20, .085), cam=0, rug=1.3, mais=.38, desg=1, uv=.9),
 'track':   m((.75, .75, .78), cam=3, uv=.9, met=.5, rug=1.1, suj=1, ef=2),
 'cash':    m((.16, .34, .14), cam=12, uv=2.5, rug=1.1, suj=.2),
 'stone':   m(modo=1, cam=12, uv=.36, rel=1.1),
 'stone2':  m(modo=2, cam=12, uv=.36, rel=1.1),
 'stone3':  m(modo=3, cam=12, uv=.36, rel=1.1),
 'net':     m((.55, .57, .6), cam=2, uv=.8, met=1, rug=1.4, suj=.6),
 'banner':  m(cam=16, uv=.0625, rel=.0, rug=.9, ver=.15, suj=.55),
 'ice':     m((.62, .86, 1.0), cam=12, uv=.16, rel=.5, rug=.32, ver=1, suj=.0),
}
NAMES = list(M); IDX = {k: i for i, k in enumerate(NAMES)}
assert len(M) <= 64
if __name__ == '__main__':
    import numpy as np
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    out = sys.argv[1] + '/'
    rows = [M[k] for k in NAMES] + [m()] * (64 - len(M))
    # as camadas de pintura (0) têm brilho médio .78: compensa para a cor final ser a da tabela
    b = b''
    for r in rows:
        r = list(r)
        if r[3] == 0 and r[4] == 0: r[0] /= .78; r[1] /= .78; r[2] /= .78
        b += struct.pack('<16f', *r)
    open(out + 'materiais.bin', 'wb').write(b)
    from tex import noise
    N = 256; rng = np.random.default_rng(11)
    P = rng.random((14, 14, 2)); y, x = np.mgrid[0:N, 0:N] / N * 14; d1 = np.full((N, N), 9.); d2 = d1.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            iy, ix = np.floor(y).astype(int) + dy, np.floor(x).astype(int) + dx; q = P[iy % 14, ix % 14]; d = np.hypot(iy + q[..., 0] - y, ix + q[..., 1] - x)
            d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    st = lambda a: np.clip((a - a.mean()) / (a.std() * 5) + .5, 0, 1)
    a = np.stack([st(noise(N, 4, 21, 5)), st(noise(N, 8, 22, 5, .6)), np.clip((d2 - d1) * 1.6, 0, 1), st(noise(N, 64, 23, 2))], -1)
    open(out + 'ruido.raw', 'wb').write((a * 255 + .5).astype(np.uint8).tobytes())
    print(len(M), 'materiais')
