#!/usr/bin/env python3
"""Reorganiza malhas (.bin) e relevos (_n.tex) para o APK comprimir melhor, sem perda. Uso: compacta.py <assets/gl>   (pode rodar de novo: pula o que já está pronto)
Formato 'MRZ2': tamanho original, nº de trechos, {tipo, passo, bytes} por trecho e os dados. Tipos: 0 igual, 1 colunas de uint16 com diferenças,
2 índices uint16 com diferenças em zigue-zague, 3 planos de bytes. Quem desfaz é Gfx.readAll."""
import sys, os, struct, zlib, numpy as np
def cols(b, st): q = np.frombuffer(b, '<u2').reshape(-1, st // 2).astype(np.int32); d = q.copy(); d[1:] = (q[1:] - q[:-1]) & 65535; return d.astype('<u2').view(np.uint8).reshape(-1, st).T.tobytes()
def zig(b): q = np.frombuffer(b, '<u2').astype(np.int32); d = q.copy(); d[1:] = q[1:] - q[:-1]; d = ((d + 32768) % 65536) - 32768; z = ((d << 1) ^ (d >> 31)) & 65535; return z.astype('<u2').view(np.uint8).reshape(-1, 2).T.tobytes()
def planos(b, st): return np.frombuffer(b, np.uint8).reshape(-1, st).T.tobytes()
F = {0: lambda b, st: b, 1: cols, 2: lambda b, st: zig(b), 3: planos}
def pack(b, seg): return struct.pack('<4sII', b'MRZ2', len(b), len(seg)) + b''.join(struct.pack('<III', k, st, n) for k, st, n in seg) + b''.join(F[k](b[sum(s[2] for s in seg[:i]):sum(s[2] for s in seg[:i + 1])], st) for i, (k, st, n) in enumerate(seg))
def malha(b):
    m, nv, ni, nn, na, ng = struct.unpack('<4s5I', b[:24]); h = 24 + 4 + 24 + nn * 36 + na * 32 + ng * 8; r = len(b) - h - nv * 20 - ni * 2; assert r >= 0; return [(0, 0, h), (1, 20, nv * 20), (2, 2, ni * 2)] + ([(0, 0, r)] if r else [])
def tex(b):
    m, fmt, w, h, l, n = struct.unpack('<4s5I', b[:24]); o = 24; s = [(0, 0, 24)]; assert fmt in (0x9278, 0x9279)
    for k in range(n): z = struct.unpack('<I', b[o:o + 4])[0]; s += [(0, 0, 4), (3, 16, z)]; o += 4 + z
    assert o == len(b); return s
def abre(b):
    """Desfaz pack(); devolve os bytes originais (arquivo fora do formato volta igual)."""
    if b[:4] != b'MRZ2': return b
    _, tam, ns = struct.unpack_from('<4sII', b, 0); seg = [struct.unpack_from('<III', b, 12 + 12 * i) for i in range(ns)]; o = 12 + 12 * ns; out = []
    for k, st, n in seg:
        q = b[o:o + n]; o += n
        if k == 1: d = np.frombuffer(q, np.uint8).reshape(st, -1).T.copy().view('<u2').astype(np.int64); q = (np.cumsum(d, 0) & 65535).astype('<u2').tobytes()
        elif k == 2: z = np.frombuffer(np.frombuffer(q, np.uint8).reshape(2, -1).T.tobytes(), '<u2').astype(np.int64); q = (np.cumsum((z >> 1) ^ -(z & 1)) & 65535).astype('<u2').tobytes()
        elif k == 3: q = np.frombuffer(q, np.uint8).reshape(st, -1).T.tobytes()
        out.append(q)
    r = b''.join(out); assert len(r) == tam; return r
if __name__ == '__main__':
    D = sys.argv[1]
    t0 = t1 = 0
    for f in sorted(os.listdir(D)):
        p = D + '/' + f; b = open(p, 'rb').read()
        if b[:4] == b'MRM1': q = pack(b, malha(b))
        elif b[:4] == b'MRTX' and f.endswith('_n.tex'): q = pack(b, tex(b))
        else: continue
        t0 += len(zlib.compress(b, 9)); t1 += len(zlib.compress(q, 9)); open(p, 'wb').write(q)
    print('comprimido: %.1f MB -> %.1f MB' % (t0 / 1e6, t1 / 1e6))
