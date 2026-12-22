"""Ferramentas de textura: leitura, mipmaps e compressão ETC2 (formato .tex lido por GlRes.java)."""
import struct, numpy as np, etcpak
from PIL import Image

SRGBA, RGBA, SRGB, RGB = 0x9279, 0x9278, 0x9275, 0x9274   # formatos ETC2 do OpenGL ES 3.0

def lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)

def load(path, size, mode='RGB'):
    im = Image.open(path)
    if im.mode in ('I;16', 'I'): im = Image.fromarray((np.asarray(im).astype(np.float32) / 257).clip(0, 255).astype(np.uint8))
    im = im.convert(mode)
    if im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    return a

def half(a): return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4

def mips_color(rgba):
    """rgba 0..1 com rgb em sRGB: média feita em luz linear."""
    out = []; c = np.concatenate([lin(rgba[..., :3]), rgba[..., 3:]], -1)
    while True:
        out.append(np.concatenate([srgb(c[..., :3]), c[..., 3:]], -1))
        if c.shape[0] <= 4: return out
        c = half(c)

def mips_nrm(xyz, rough, ao):
    """Empacota (rough, ny, ao, nx); a rugosidade cresce nos mips conforme a normal média encurta (Toksvig)."""
    out = []; n = xyz.copy(); r = rough.copy(); o = ao.copy()
    while True:
        l = np.sqrt((n ** 2).sum(-1)); u = n / np.maximum(l, 1e-5)[..., None]
        rr = np.sqrt(np.clip(r ** 4 + np.clip((1 - l) / np.maximum(l, .3), 0, .6) * 0.6, 0, 1)) ** .5
        out.append(np.stack([rr, -u[..., 1] * .5 + .5, o, u[..., 0] * .5 + .5], -1))   # y invertido: v cresce para baixo na imagem
        if n.shape[0] <= 4: return out
        n = half(n); r = half(r); o = half(o)

def enc(a, fmt):
    b = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    h, w = b.shape[:2]
    if fmt in (SRGBA, RGBA): return etcpak.compress_etc2_rgba(b.tobytes(), w, h)
    if b.shape[2] == 3: b = np.concatenate([b, np.full((h, w, 1), 255, np.uint8)], -1)
    return etcpak.compress_etc2_rgb(b.tobytes(), w, h)

def write(path, fmt, layers):
    """layers: lista (por camada) de listas de mips (float 0..1). Grava nível a nível, com todas as camadas juntas."""
    n = len(layers[0]); h, w = layers[0][0].shape[:2]; raw = 0
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sIIIII', b'MRTX', fmt, w, h, len(layers), n))
        for l in range(n):
            d = b''.join(enc(L[l], fmt) for L in layers)
            f.write(struct.pack('<I', len(d))); f.write(d); raw += len(d)
    return raw

def nrm_from_height(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k
    n = np.stack([-gx, -gy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)

def noise(size, cells, seed, oct=4, pers=.5):
    """Ruído de valor suave e repetível (tile)."""
    rng = np.random.default_rng(seed); out = np.zeros((size, size), np.float32); amp = 1; tot = 0
    for o in range(oct):
        c = cells * 2 ** o
        if c > size: break
        g = rng.random((c, c)).astype(np.float32); t = np.arange(size) * c / size; i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f); j = (i + 1) % c
        a = g[i][:, i] * (1 - f)[None, :] + g[i][:, j] * f[None, :]; b = g[j][:, i] * (1 - f)[None, :] + g[j][:, j] * f[None, :]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None]); tot += amp; amp *= pers
    return out / tot
