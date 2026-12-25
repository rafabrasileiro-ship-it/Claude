#!/usr/bin/env python3
"""HDRI (CC0) -> cubemap pré-filtrado (GGX) + iluminação difusa (harmônicos esféricos L2). Uso: ambientes.py <pasta ph> <dados/src/main/assets/gl>
Formato .env: 'MREN', tamanho, níveis, 27 floats (SH da irradiância/pi), e os níveis RGB9_E5 (6 faces cada, eixos do mundo: z para cima)."""
import sys, os, struct, numpy as np
PH, OUT = sys.argv[1] + '/hdr/', sys.argv[2] + '/'

def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); t = b[i:j].split(); h, w = int(t[1]), int(t[3]); d = np.frombuffer(b, np.uint8, offset=j + 1)
    out = np.zeros((h, w, 4), np.uint8); k = 0; d = d.tobytes()
    for y in range(h):
        assert d[k] == 2 and d[k + 1] == 2; k += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = d[k]; k += 1
                if n > 128: row += bytes([d[k]]) * (n - 128); k += 1; x += n - 128
                else: row += d[k:k + n]; k += n; x += n
            out[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    e = out[..., 3:].astype(np.int32)
    return (out[..., :3].astype(np.float32) + .5) * np.exp2(e - 136).astype(np.float32) * (e > 0)

def shrink(a, k): h, w = a.shape[:2]; return a.reshape(h // k, k, w // k, k, 3).mean((1, 3))

def face_dirs(n):
    t = (np.arange(n) + .5) / n * 2 - 1; s, t = np.meshgrid(t, t); o = np.ones_like(s)
    F = [(o, -t, -s), (-o, -t, s), (s, o, t), (s, -o, -t), (s, -t, o), (-s, -t, -o)]
    d = np.stack([np.stack(f, -1) for f in F]); return d / np.linalg.norm(d, axis=-1, keepdims=True)

def sample(eq, d, rot):
    h, w = eq.shape[:2]
    u = ((np.arctan2(d[..., 1], d[..., 0]) + rot) / (2 * np.pi) + .5) % 1 * w - .5; v = np.arccos(np.clip(d[..., 2], -1, 1)) / np.pi * h - .5
    x0 = np.floor(u).astype(int); y0 = np.floor(v).astype(int); fx = (u - x0)[..., None]; fy = (v - y0)[..., None]
    g = lambda y, x: eq[np.clip(y, 0, h - 1), x % w]
    return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy

def rgb9e5(c):
    c = np.clip(c, 0, 65408).astype(np.float64); m = c.max(-1); e = np.maximum(-16, np.floor(np.log2(np.maximum(m, 1e-10)))) + 16
    s = np.exp2(e - 24); q = np.floor(m / s + .5); e = np.where(q == 512, e + 1, e); s = np.exp2(e - 24)
    v = np.floor(c / s[..., None] + .5).astype(np.uint32)
    return (v[..., 0] | v[..., 1] << 9 | v[..., 2] << 18 | e.astype(np.uint32) << 27).astype('<u4')

def basis(d): x, y, z = d[..., 0], d[..., 1], d[..., 2]; return [0.282095 + 0 * x, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]

def estudio(p):
    """Panorama da garagem (garagem.py ambiente) + caixas de luz macias na frente do carro, que só aparecem nos reflexos."""
    eq = np.load(p).astype(np.float32); h, w = eq.shape[:2]; y, x = np.mgrid[0:h, 0:w]; az = ((x + .5) / w - .5) * 360; el = 90 - (y + .5) / h * 180
    sm = lambda a, b, t: (lambda q: q * q * (3 - 2 * q))(np.clip((t - a) / (b - a), 0, 1))
    for a, e, wa, we, c in ((-128, 33, 21, 6.5, (6.2, 5.9, 5.4)), (126, 30, 17, 5.5, (4.2, 4.5, 5.0)), (0, 62, 40, 5, (3., 2.9, 2.7))):
        d = np.maximum(np.abs(az - a) * np.cos(np.radians(el)) / wa, np.abs(el - e) / we); eq = np.maximum(eq, (1 - sm(.80, 1.0, d))[..., None] * np.array(c, np.float32))
    return eq

def make(src, name, base, sun_az, level, clamp, sat=1.0, tint=(1, 1, 1), sky=None):
    est = src.endswith('.npy'); eq = estudio(src) if est else shrink(read_hdr(PH + src + '.hdr'), 2)
    h, w = eq.shape[:2]; v = (np.arange(h) + .5) / h * np.pi; u = ((np.arange(w) + .5) / w - .5) * 2 * np.pi
    L = eq @ np.array([.3, .59, .11], np.float32); k = np.unravel_index(np.argmax(shrink(eq, 4).sum(-1)), (h // 4, w // 4)); az = ((k[1] + .5) * 4 / w - .5) * 2 * np.pi; el = 90 - (k[0] + .5) * 4 / h * 180
    rot = np.pi / 2 if est else 0 if sun_az is None else az - sun_az
    wgt = np.sin(v)[:, None] * (np.pi / h) * (2 * np.pi / w)
    mean = 1. if est else (L * wgt).sum() / (4 * np.pi)
    eq = eq / mean; m = eq.max(-1, keepdims=True); eq = eq * np.minimum(1, clamp / np.maximum(m, 1e-6))   # o sol direto é uma luz à parte
    l = (eq @ np.array([.3, .59, .11], np.float32))[..., None]; eq = np.maximum(0, l + (eq - l) * sat) * np.array(tint, np.float32)
    mean = ((eq @ np.array([.3, .59, .11], np.float32)) * wgt).sum() / (4 * np.pi); eq *= 1 if est else level / mean
    # SH
    st = np.sin(v)[:, None]; dv = np.stack([st * np.cos(u - rot)[None], st * np.sin(u - rot)[None], np.repeat(np.cos(v)[:, None], w, 1)], -1)
    A = [1, 2 / 3, 2 / 3, 2 / 3] + [1 / 4] * 5; sh = [(eq * (b * wgt)[..., None]).sum((0, 1)) * a for b, a in zip(basis(dv), A)]
    q4, q8 = shrink(eq, 2), shrink(eq, 4); lv = 0; nn = base; n = 5; data = []
    for i in range(n):
        D = face_dirs(nn); r = i / (n - 1); a = max(r * r, 1e-3)
        if i == 0: c = sample(eq if base >= 256 else q4, D, rot)
        else:
            N = D.reshape(-1, 3); up = np.where(np.abs(N[:, 2:3]) < .9, np.array([[0, 0, 1.]]), np.array([[1., 0, 0]])); T = np.cross(up, N); T /= np.linalg.norm(T, axis=1, keepdims=True); B = np.cross(N, T)
            S = 384; acc = np.zeros((len(N), 3)); tw = np.zeros((len(N), 1)); E = q4 if r <= .3 else q8
            for s in range(S):
                x1 = (s + .5) / S; x2 = int('{:010b}'.format(s)[::-1], 2) / 1024
                ct = np.sqrt((1 - x1) / (1 + (a * a - 1) * x1)); sn = np.sqrt(max(0, 1 - ct * ct)); ph = 2 * np.pi * x2
                H = T * (sn * np.cos(ph)) + B * (sn * np.sin(ph)) + N * ct; R = 2 * ct * H - N; nl = (R * N).sum(1, keepdims=True); ok = nl > 0
                acc += sample(E, R, rot) * nl * ok; tw += nl * ok
            c = (acc / tw).reshape(6, nn, nn, 3)
        data.append(rgb9e5(c)); nn //= 2
    with open(OUT + name + '.env', 'wb') as f:
        f.write(struct.pack('<4sII', b'MREN', base, n)); f.write(np.array(sh, '<f4').tobytes())
        for d in data: f.write(d.tobytes())
    print(name, src, 'sol az %.0f el %.0f' % (np.degrees(az), el), 'média', round(float(mean), 3), os.path.getsize(OUT + name + '.env') // 1024, 'KB')

if __name__ == '__main__':
    SUN = np.arctan2(0.35, -0.55)
    J = {'garagem': (os.environ.get('GARAGEM', 'autoshop_01'), 'garagem', 256, None, 1.0, 14, 1.0), '0': ('abandoned_tank_farm_01', 'ceu0', 128, SUN, 1.0, 8, .8, (1.0, .97, .88)), '1': ('the_sky_is_on_fire', 'ceu1', 128, SUN, 1.0, 8, 1.15, (1.1, .9, .85)),
         '2': ('snowy_field', 'ceu2', 128, SUN, 1.0, 8, .9), '3': ('misty_pines', 'ceu3', 128, SUN, 1.0, 8, 1.0, (.95, 1.0, .92)), '4': ('goegap_road', 'ceu4', 128, SUN, 1.0, 8, 1.0, (1.05, 1, .92)), '5': ('shanghai_bund', 'ceu5', 128, SUN, 1.0, 10, 1.2)}
    for k in (sys.argv[3:] or J): make(*J[k])
