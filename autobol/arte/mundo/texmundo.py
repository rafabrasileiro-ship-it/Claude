# Texturas do mundo aberto. Fotos CC0 (Poly Haven, ambientCG) viram: muros.webp (18 camadas empilhadas), chao_det.webp (grãos do terreno), pistas.webp
# (asfalto, estrada estreita, terra branca), agua.webp (ondinhas) e os três céus. Uso: texmundo.py [muros] [det] [pistas] [agua] [ceus]
from base import *  # noqa
from malha import CAMADAS, rgb
from texturas import ph, acg, cinza, neutro, borra_ciclico, baixa, CACHE
from PIL import Image, ImageFilter
import json

TEX = os.path.join(SAIDA, 'tex')


def lin(a):
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


def camada(im, media, contraste=1.0, passa=90, tam=512, satura=1.0, corte=None, gira=False):
    """Textura repetível: tira manchas grandes, acerta a cor média e o contraste."""
    if corte:
        w, h = im.size; im = im.crop([int(v * s) for v, s in zip(corte, (w, h, w, h))])
    if gira:
        im = im.transpose(Image.ROTATE_90)
    a = np.asarray(im.resize((tam, tam), Image.LANCZOS), 'f4') / 255
    if passa:
        g = np.stack([borra_ciclico(a[..., i], passa) for i in range(3)], -1); a = a - g + a.mean((0, 1))
    m = a.mean((0, 1)); c = a - m; l = c @ np.array([.3, .59, .11], 'f4'); c = l[..., None] + (c - l[..., None]) * satura; return np.clip(rgb(media) + c * contraste, 0, 1)


def grava(a, nome, q=82, **k):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); arq = os.path.join(TEX, nome); im.save(arq, quality=q, method=6, **k); print(nome, im.size, os.path.getsize(arq) // 1024, 'KB')


def muros():
    d = lambda i, r='1k': ph(i, 'Diffuse', r); L = {}
    L['reboco'] = camada(d('painted_plaster_wall'), '#f0ede6', .9, 60); L['reboco_gasto'] = camada(d('plaster_stone_wall_01'), '#e2d9ca', .85, 120); L['reboco_tijolo'] = camada(d('damaged_plaster'), '#d8c3ae', 1.0, 150)
    L['pedra_amarela'] = camada(d('yellow_stone_wall'), '#cdb68c', 1.0, 80); L['pedra_solta'] = camada(d('stone_wall'), '#b3a68f', 1.05, 80); L['pedra_cinza'] = camada(d('castle_wall_slates'), '#a39d90', 1.0, 80); L['pedra_clara'] = camada(d('white_sandstone_bricks_03'), '#d4c9b2', 1.0, 80); L['tijolo'] = camada(d('castle_brick_02_white'), '#bb8c6b', .9, 80)
    L['telha'] = camada(d('clay_roof_tiles_02'), '#b4785a', 1.05, 80, satura=.62); L['telha_velha'] = camada(d('clay_roof_tiles'), '#a27a62', 1.05, 80, satura=.75)
    L['calcamento'] = camada(d('cobblestone_floor_08'), '#98928a', 1.0, 80); L['piazza'] = camada(d('herringbone_pavement'), '#b39f86', 1.0, 80); L['laje'] = camada(d('granite_tile_03'), '#b8b0a2', 1.0, 80); L['asfalto'] = camada(d('asphalt_04'), '#6b6967', 1.0, 80); L['cascalho'] = camada(d('gravel_floor'), '#dccfb2', .9, 60); L['madeira'] = camada(d('wood_shutter'), '#b1885c', 1.0, 60)
    L['marmore'] = camada(acg('Marble012', 'Color'), '#ece8df', .8, 60, satura=.5); r = np.random.RandomState(5); L['liso'] = np.clip(.965 + .02 * np.stack([borra_ciclico(r.rand(512, 512).astype('f4'), 2.0)] * 3, -1) - .01, 0, 1)
    f = [L[n] for n in CAMADAS]; grava(np.concatenate(f, 0), 'muros.webp', 80); im = Image.new('RGB', (6 * 256, 3 * 256))
    for i, a in enumerate(f):
        im.paste(Image.fromarray((a * 255).astype('u1')).resize((256, 256)), (i % 6 * 256, i // 6 * 256))
    im.save(os.path.join(TRAB, 'muros_p.png'))


def alturas():
    """Relevo de cada camada de muros.webp (vai no alfa da textura): .5 é a face, os vãos ficam mais escuros. A força já vem na amplitude."""
    F = dict(reboco=('painted_plaster_wall', .30), reboco_gasto=('plaster_stone_wall_01', .75), reboco_tijolo=('damaged_plaster', .85), pedra_amarela=('yellow_stone_wall', 1.0), pedra_solta=('stone_wall', 1.05), pedra_cinza=('castle_wall_slates', 1.0), pedra_clara=('white_sandstone_bricks_03', .85), tijolo=('castle_brick_02_white', .8), telha=('clay_roof_tiles_02', 1.3), telha_velha=('clay_roof_tiles', 1.3),
             calcamento=('cobblestone_floor_08', 1.1), piazza=('herringbone_pavement', .8), laje=('granite_tile_03', .55), asfalto=('asphalt_04', .5), cascalho=('gravel_floor', .8), madeira=('wood_shutter', .9)); sai = []
    for n in CAMADAS:
        if n not in F:
            sai.append(np.full((512, 512), .5, 'f4')); continue
        id, k = F[n]; a = np.asarray(ph(id, 'Displacement').convert('F').resize((512, 512), Image.LANCZOS), 'f4'); a = a / max(a.max(), 1); a = a - borra_ciclico2(a, 70); a = a / max(np.percentile(np.abs(a), 96), 1e-4); sai.append(np.clip(.5 + a * .42 * k / 1.3, 0, 1))
    im = Image.fromarray((np.concatenate(sai, 0) * 255 + .5).astype('u1')); arq = os.path.join(TEX, 'muros_alt.webp'); im.convert('RGB').save(arq, quality=78, method=6); print('muros_alt', im.size, os.path.getsize(arq) // 1024, 'KB'); f = Image.new('L', (6 * 256, 3 * 256))
    for i, a in enumerate(sai):
        f.paste(Image.fromarray((a * 255).astype('u1')).resize((256, 256)), (i % 6 * 256, i // 6 * 256))
    f.save(os.path.join(TRAB, 'muros_alt_p.png'))


def det():
    """Claro e escuro do chão de perto: capim seco (R), terra com pedrinhas (G) e rocha (B)."""
    from scipy import ndimage as nd
    def f(ids, passa, forca, nit=.5):
        a = 0
        for i, k in ids:
            b = np.asarray(ph(i, 'Diffuse').convert('L').resize((1024, 1024), Image.LANCZOS), 'f4') / 255; b = b + nit * (b - nd.gaussian_filter(b, 1.6, mode='wrap')); b = b - borra_ciclico2(b, passa); a = a + b / b.std() * k
        return np.clip(.5 + a / a.std() * .155 * forca, 0, 1)
    grava(np.stack([f([('withered_grass', 1.0), ('leafy_grass', .35)], 36, 1.0), f([('stony_dirt_path', 1.0), ('farm_soil', .8)], 40, .95), f([('rock_face_03', 1.0)], 60, 1.05)], -1), 'chao_det.webp', 84)


def aereo():
    """O campo visto do alto (46 m por repetição): só a variação de cor em volta da média, para multiplicar a cor de cada lugar da ilha."""
    from scipy import ndimage as nd
    def f(i, k, sat):
        a = lin(np.asarray(ph(i, 'Diffuse').convert('RGB').resize((1024, 1024), Image.LANCZOS), 'f4') / 255); a = a / np.maximum(np.stack([nd.gaussian_filter(a[..., c], 170, mode='wrap') for c in range(3)], -1), .004); l = a.mean(-1, keepdims=True); return np.clip(l + (a - l) * sat, .05, 4) ** k
    a, b = f('aerial_grass_rock', .85, .55), f('rocky_terrain_02', .95, .45); r = np.random.RandomState(21).rand(1024, 1024).astype('f4'); m = nd.gaussian_filter(r, 90, mode='wrap'); m = suave(-.6, .6, (m - m.mean()) / m.std())[..., None]; c = a * m + b * (1 - m); c = c / c.mean((0, 1)); p = lin(np.asarray(ph('aerial_rocks_02', 'Diffuse').convert('RGB').resize((1024, 1024), Image.LANCZOS), 'f4') / 255) @ [.35, .55, .1]; p = np.sqrt(p); p = p - nd.gaussian_filter(p, 200, mode='wrap'); p = np.clip(.5 + p / p.std() * .2, 0, 1)      # no alfa: lajes de pedra com tufos de mato no meio, para as montanhas
    grava(np.dstack([srgb(np.clip(c * .25, 0, 1)), p]), 'aereo.webp', 80, alpha_quality=70, exact=True)


def pistas():
    """Três faixas lado a lado, u = largura (com acostamento), v = 12 m que se repetem. Alfa = onde há pista."""
    W, H = 512, 1024; r = np.random.RandomState(8); y, x = np.mgrid[0:H, 0:W]; u = (x + .5) / W; v = (y + .5) / H; ru = lambda n, s: borra_ciclico2(r.rand(H, W).astype('f4'), s) * n
    def base(id, esc, media, k):                                    # esc: metros que a foto cobre; a faixa tem 8 m
        a = camada(ph(id, 'Diffuse'), media, k, 60, 1024); X, Y = (u * 8 / esc * 1024).astype(int) % 1024, (v * 12 * round(12 / esc) / (12 / esc) / 12 * (12 / esc) * 1024).astype(int) % 1024; return a[Y, X]
    m1, m2, m3 = (np.clip((borra_ciclico2(r.rand(H, W).astype('f4'), s) - .5) * k + .5, 0, 1) for s, k in ((40, 42), (14, 16), (5, 6))); sai = []; d = np.minimum(u, 1 - u)          # distância da borda (0 a .5)
    # statale: asfalto cinza, trilhas escuras de pneu, linha branca gasta
    a = base('asphalt_04', 4, '#74716d', 1.0); tr = np.exp(-((np.abs(u - .5) - .235) / .055) ** 2) + .6 * np.exp(-((np.abs(u - .5) - .10) / .04) ** 2); a = a * (1 - .13 * tr[..., None] * (.6 + .8 * m1[..., None])) * (.93 + .14 * m1[..., None])
    lin_ = (np.abs(u - .5) < .0105) & ((v * 2) % 1 < .5); bor = (np.abs(d - .085) < .008); t = (lin_ * .85 + bor * .55) * np.clip(1.35 - 1.3 * m3 - .35 * m2, 0, 1); a = a * (1 - t[..., None]) + rgb('#e7e2d4') * t[..., None]; bo = d - .042 - .028 * (m2 - .5) - .02 * (m3 - .5); al = np.clip(bo / .02, 0, 1); po = np.clip((.080 - d + .03 * (m2 - .5)) / .03, 0, 1)[..., None]; a = a * (1 - .5 * po) + rgb('#b9ab8c') * .5 * po; sai.append(np.dstack([a, al]))
    # provinciale: asfalto velho, remendos e rachaduras
    a = base('asphalt_02', 4, '#827c73', 1.05); a = a * (.90 + .20 * m1[..., None]) * (1 - .09 * tr[..., None])
    for k in range(7):
        cx, cy, w, h = r.uniform(.16, .84), r.uniform(.04, .96), r.uniform(.05, .16), r.uniform(.03, .10); dy = np.abs((v - cy + .5) % 1 - .5); q = np.clip((w - np.abs(u - cx) + .012 * (m3 - .5)) / .006, 0, 1) * np.clip((h - dy + .012 * (m3 - .5)) / .006, 0, 1); a = a * (1 - (q * .10)[..., None])
    for k in range(9):                                              # rachaduras
        px_, py, an = r.uniform(.15, .85), r.uniform(0, 1), r.uniform(-.4, .4) + (1.57 if r.rand() < .35 else 0)
        for s in range(70):
            i, j = int(py * H) % H, int(np.clip(px_, .08, .92) * W); a[i, j:j + 2] *= .55; an += r.uniform(-.45, .45) * .5; px_ += math.sin(an) * .0042 * 1.5; py += math.cos(an) * .0042 / 1.5
    bo = d - .05 - .05 * (m2 - .5) - .03 * (m3 - .5); al = np.clip(bo / .02, 0, 1); po = np.clip((.12 - d + .05 * (m2 - .5)) / .05, 0, 1)[..., None]; a = a * (1 - .6 * po) + rgb('#bcab86') * .6 * po; sai.append(np.dstack([a, al]))
    # bianca: cascalho claro com dois sulcos e capim no meio
    a = base('gravel_road', 4, '#d9ccac', .85); s = np.exp(-((np.abs(u - .5) - .19) / .085) ** 2)[..., None]; a = a * (1 - .12 * (1 - s)) + rgb('#e9dfc6') * .10 * s; me = np.clip(1 - np.abs(u - .5) / .075 + 1.6 * (m2 - .62), 0, 1)[..., None] * .75; a = a * (1 - me) + (rgb('#a3995c') * (.8 + .4 * m3[..., None])) * me; bo = d - .075 - .10 * (m2 - .5) - .05 * (m3 - .5); al = np.clip(bo / .05, 0, 1); sai.append(np.dstack([a, al]))
    im = np.concatenate(sai, 1); grava(im, 'pistas.webp', 84); Image.fromarray((np.clip(im[..., :3] * im[..., 3:] + rgb('#96994f') * (1 - im[..., 3:]), 0, 1) * 255).astype('u1')).resize((1152, 768)).save(os.path.join(TRAB, 'pistas_p.png'))


def borra_ciclico2(a, r):
    from scipy import ndimage as nd
    return nd.gaussian_filter(a, r, mode='wrap')


def agua():
    """Inclinação das ondinhas (R, G) e espuma (B), repetível."""
    n = 256; r = np.random.RandomState(4); k = np.fft.fftfreq(n) * n; kx, ky = np.meshgrid(k, k); q = np.hypot(kx, ky); f = np.where(q > 0, np.exp(-((np.log(np.maximum(q, 1e-3)) - math.log(9)) / .75) ** 2) / np.maximum(q, 1) ** .6, 0) * (.35 + np.abs(np.cos(np.arctan2(ky, kx) - .6)) ** 2); h = np.fft.ifft2(np.fft.fft2(r.randn(n, n)) * f).real; gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)), (np.roll(h, -1, 0) - np.roll(h, 1, 0)); s = max(gx.std(), gy.std()); e = borra_ciclico2(r.rand(n, n), 2.0); e2 = borra_ciclico2(r.rand(n, n), 7); c = np.abs(e - e.mean()) / e.std(); esp = np.clip(1.1 - 1.5 * c, 0, 1) * np.clip(.6 + 2.5 * (e2 - e2.mean()) / e2.std() * .3, 0, 1); grava(np.stack([.5 + gx / s * .16, .5 + gy / s * .16, esp], -1), 'agua.webp', 88)


def ceu(nome, id, larg=2048, corte=.55, ganho=1.0, fim=None):
    """Panorama com o sol girado para o lado certo (o mesmo da luz assada: u do sol = 0,5)."""
    j = json.load(open(baixa('https://api.polyhaven.com/files/' + id, 'ph_' + id + '.json'))); im = Image.open(baixa(j['tonemapped']['url'], f'ph_{id}_tm.jpg')).convert('RGB').resize((larg, larg // 2), Image.LANCZOS); a = np.asarray(im, 'f4') / 255; l = borra_ciclico2(a[:larg // 4 + 40].sum(-1), 6); i, k = np.unravel_index(np.argmax(l), l.shape); print(nome, id, 'sol em', round(k / larg, 3), 'altura', round(90 - i / (larg / 2) * 180, 1), 'graus'); a = np.roll(a, larg // 2 - k, 1)[:int(larg // 2 * corte)]; a = a * ganho
    if fim is not None:
        a = fim(a)
    grava(a, f'ceu_mundo_{nome}.webp', 80)


def luar(a):
    """Noite: as nuvens do céu de dia, acesas pela lua, sobre azul-escuro com estrelas."""
    h, w = a.shape[:2]; r = np.random.RandomState(12); y, x = np.mgrid[0:h, 0:w]; el = 1 - y / (h / .55 * .5) ; el = np.clip(el, -.1, 1); nu = np.clip((a[..., 0] / np.maximum(a[..., 2], .05) - .52) / .42, 0, 1)
    fundo = np.array([.020, .034, .085]) + np.array([.050, .075, .125]) * np.exp(-np.clip(el, 0, 1) * 5.5)[..., None]; lua = np.exp(-(((x / w - .5) * 2 * np.cos(el * 1.57)) ** 2 + (el - .42) ** 2) / .10)[..., None]
    fx = np.exp(-((el - .55 - .28 * np.sin(x / w * 6.283 + 2.2)) / .16) ** 2) * (.45 + .9 * np.clip(borra_ciclico2(r.rand(h, w).astype('f4'), 14) - .5, -.02, .02) * 25)
    c = fundo + np.array([.050, .055, .080]) * np.clip(fx, 0, 1)[..., None] * .55 + np.array([.10, .12, .17]) * lua; e = np.zeros((h, w)); n = 5200; i, j = (r.rand(n) ** .8 * h).astype(int), r.randint(0, w, n); np.maximum.at(e, (i, j), r.rand(n) ** 7 * .95 + .10); e = np.maximum(e, borra_ciclico2(np.where(e > .5, e, 0).astype('f4'), .7) * 3.2)
    c = c + (e * np.clip(el * 6, 0, 1) * (1 - nu) ** 2)[..., None] * np.array([.92, .96, 1.0]); lum = a.mean(-1, keepdims=True); return np.clip(c * (1 - .75 * nu[..., None]) + nu[..., None] * lum ** 1.6 * (np.array([.105, .130, .190]) + np.array([.20, .22, .26]) * lua), 0, 1)


def ceus():
    ceu('dia', 'kloofendal_48d_partly_cloudy_puresky'); ceu('tarde', 'qwantani_sunset_puresky'); ceu('noite', 'kloofendal_48d_partly_cloudy_puresky', fim=luar)


if __name__ == '__main__':
    for f in sys.argv[1:] or ('muros', 'alturas', 'det', 'aereo', 'pistas', 'agua', 'ceus'):
        globals()[f]()
