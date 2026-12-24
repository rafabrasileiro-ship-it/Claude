#!/usr/bin/env python3
"""Separa os pneus nas malhas dos veículos para o jogo poder trocá-los. Uso: separa.py <assets/gl> <id...>   (depois de capo.py; pode rodar de novo; compacta.py vem em seguida)
Reordena os triângulos de vNN.bin e vNNb.bin em 4 grupos: 0 = carroceria e aros, 1 = aro em destaque (a roda que a oficina mostra), 2 = pneu em destaque, 3 = os outros pneus.
Encaixe 26, um por roda: nó, raio, meia largura do pneu, raio do aro, deslocamento do pneu de dentro (0 = não tem), sinais (1 = roda dupla, 2 = em destaque, 4 = roda de aço) e sombra do para-lama (0..255).
Encaixe 27: apoio do cavalete (x, y, z) e o quanto o cubo aparece para fora do meio da roda (dx)."""
import sys, os, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from compacta import abre
from materiais import NAMES
REC = np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('i', 'u1', 4)]); PNEU = NAMES.index('tyre')
ATRAS = {24}            # a roda de trás é a mais interessante

def separa(path, vid):
    b = abre(open(path, 'rb').read()); mg, nv, ni, nn, na, ng = struct.unpack_from('<6I', b, 0); assert mg == 0x314D524D; head = b[24:52]; sc = struct.unpack_from('<f', b, 24)[0]; o = 52
    nodes = [struct.unpack_from('<I8f', b, o + 36 * i) for i in range(nn)]; rawn = b[o:o + 36 * nn]; o += 36 * nn; anch = [struct.unpack_from('<I7f', b, o + 32 * i) for i in range(na)]; o += 32 * na + 8 * ng
    v = np.frombuffer(b, REC, nv, o); T = np.frombuffer(b, '<u2', ni, o + 20 * nv).reshape(-1, 3); P = v['p'][:, :3] * (sc / 32767.); nd = v['i'][:, 1]; mt = v['i'][:, 0]; R = np.hypot(P[:, 0], P[:, 2])
    anch = [a for a in anch if a[0] not in (26, 27)]; G = np.zeros(len(T), int); rodas = []
    for k, n in enumerate(nodes):
        if n[0] != 1 or n[5 - 1 + 0] <= 0: continue
        m = nd == k; ty = m & (mt == PNEU)
        if ty.any():
            y = P[ty, 1]; rr = float(R[ty].min()) + .012; dual = abs(y.min() + y.max()) > .1; hw = float(min(abs(y.min()), abs(y.max()))) if dual else float(np.abs(y).max()); far = y[np.argmax(np.abs(y))]
            off = float(np.sign(far) * (abs(far) - hw)) if dual else 0.; q = v['i'][ty, 3]; rodas.append([k, n[4], hw, rr, off, 1 if dual else 0, float(np.bincount(q).argmax())])
        elif vid == 26: q = m & (R > n[4] * .95); y = P[q, 1]; rodas.append([k, n[4], float(y.max() - y.min()) / 2, n[4], float(y.max() + y.min()) / 2, 4, 0.])
    if rodas:
        c = [r for r in rodas if nodes[r[0]][2] > .1]; d = (min if vid in ATRAS else max)(c, key=lambda r: nodes[r[0]][1]); d[5] += 2
        tk = nd[T[:, 0]]; tm = (mt[T] == PNEU).all(1); tr = R[T].min(1)
        for r in rodas:
            m = tk == r[0]; p = m & (tm | (tr > r[3] * 1.075)) if not r[5] & 4 else m & False      # correntes e cravos de gelo saem junto com o pneu
            G[p] = 2 if r is d else 3
            if r is d: G[m & ~p] = 1
        for r in rodas: anch.append((26, *r))
        # apoio do cavalete e ponta do cubo
        n = nodes[d[0]]; wx, wy, wz, r = n[1:5]; B = P[T[(nd[T] == 0).all(1)]]; e = -1 if vid in ATRAS else 1
        def debaixo(x, y):
            a, b1, c1 = B[:, 0], B[:, 1], B[:, 2]; s = lambda p, q: (q[:, 0] - p[:, 0]) * (y - p[:, 1]) - (q[:, 1] - p[:, 1]) * (x - p[:, 0]); s0, s1, s2 = s(a, b1), s(b1, c1), s(c1, a); k = ((s0 >= 0) & (s1 >= 0) & (s2 >= 0)) | ((s0 <= 0) & (s1 <= 0) & (s2 <= 0)); A = s0 + s1 + s2; k &= np.abs(A) > 1e-9
            return min(((s1[k] * a[k, 2] + s2[k] * b1[k, 2] + s0[k] * c1[k, 2]) / A[k]).tolist(), default=None)
        L = [(z, dy, dx) for dy in (.10, .22, .34, .5, .7) for dx in (1.55, 1.8, 2.1, 2.5) for z in [debaixo(wx - e * dx * r, wy - dy)] if z is not None and z > .12]; best = None
        if L: z, dy, dx = next((q for q in L if q[0] <= max(.5, 1.25 * r)), min(L)); best = (wx - e * dx * r, wy - dy, z)
        V0 = P[nd == 0]; q = (np.hypot(V0[:, 0] - wx, V0[:, 2] - wz) < r * .28) & (np.abs(V0[:, 1] - wy) < 1.2 * r); tip = float(V0[q, 1].max() - wy) if q.any() else -.5
        best = best or (wx - e * 1.8 * r, wy - .3, .3); anch.append((27, *best, tip, 0., 0., 0.))
        if not path.endswith('b.bin'): print('%2d roda %2d r %.2f larg %.2f aro %.2f  cavalete %s  cubo %.2f  %d rodas%s' % (vid, d[0], d[1], 2 * d[2], d[3], tuple(round(x, 2) for x in best), tip, len(rodas), ' com duplas' if any(r[5] & 1 for r in rodas) else ''))
    else: print(vid, 'sem rodas')
    o = np.argsort(G, kind='stable'); T = T[o]; G = G[o]; gr = [(int(np.argmax(G == g)) * 3 if (G == g).any() else 0, int((G == g).sum()) * 3) for g in range(4)]
    for g in range(1, 4): gr[g] = (sum(c for _, c in gr[:g]), gr[g][1])      # grupos vazios começam onde o anterior acaba
    with open(path, 'wb') as f:
        f.write(struct.pack('<6I', mg, nv, ni, nn, len(anch), 4)); f.write(head); f.write(rawn); [f.write(struct.pack('<I7f', *a)) for a in anch]; [f.write(struct.pack('<2I', *g)) for g in gr]; f.write(v.tobytes()); f.write(T.astype('<u2').tobytes())

if __name__ == '__main__':
    for i in map(int, sys.argv[2:]):
        for s in ('', 'b'): separa('%s/v%02d%s.bin' % (sys.argv[1], i, s), i)
