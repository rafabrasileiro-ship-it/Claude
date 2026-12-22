#!/usr/bin/env python3
"""Garagem dos menus: fundo renderizado (sem o carro) e o ambiente em 360° que o carro reflete. Uso: garagem.py <pasta de saída> <previa|fundo|ambiente | tex <assets/gl> <previa|fundo>>
A câmera é a mesma de Garage.java: olha para (0, 0, 1.25) a 17 m, 9° acima; o fundo cobre a tangente ±0,86 na horizontal e −0,26..+0,38 na vertical."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cena import *
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SAI, MODO = sys.argv[1] + '/', sys.argv[2]; FT = os.environ['FONTES'] + '/'
D, ZC, EL, XM, YB, YT = 17., 1.25, math.radians(9), .86, .26, .38

def pintura_chao():
    """Decalque do piso: faixas de segurança, marcações e textos gastos. 32 × 32 m, 100 px/m; centro (0, -4)."""
    k = 100; n = 32 * k; im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = lambda x, y: ((x + 16) * k, (12 - y) * k)
    am, br = (232, 160, 20, 255), (205, 205, 200, 255)
    a = Image.new('L', (n, n), 0); q = ImageDraw.Draw(a); x, y = c(0, 0); q.ellipse((x - 6.35 * k, y - 6.35 * k, x + 6.35 * k, y + 6.35 * k), fill=255); q.ellipse((x - 5.72 * k, y - 5.72 * k, x + 5.72 * k, y + 5.72 * k), fill=0)
    f = Image.new('RGBA', (n, n), (18, 18, 18, 255)); fd = ImageDraw.Draw(f)
    for i in range(48):
        t0, t1 = i * 7.5, i * 7.5 + 3.75; pt = [(x + r * k * math.cos(math.radians(t + s)), y + r * k * math.sin(math.radians(t + s))) for r, t, s in ((5.6, t0, 0), (6.5, t0, 4), (6.5, t1, 4), (5.6, t1, 0))]; fd.polygon(pt, fill=am)
    im.paste(f, (0, 0), a)
    for sx in (-1, 1):
        for y0, y1 in ((-19, -7.4), (7.2, 11)): d.rectangle((*c(sx * 7.6 - .09, y1), *c(sx * 7.6 + .09, y0)), fill=br)
        d.rectangle((*c(min(sx * 7.5, sx * 15.8), -7.4), *c(max(sx * 7.5, sx * 15.8), -7.55)), fill=br)
    fo = ImageFont.truetype(FT + 'blackops.ttf', 190)
    for t, x0, y0 in (('BOX 07', -11.8, -9.2), ('PERIGO', 11.8, -9.2)):
        t2 = Image.new('RGBA', (1200, 260), (0, 0, 0, 0)); ImageDraw.Draw(t2).text((600, 130), t, fill=br if t[0] == 'B' else am, font=fo, anchor='mm'); X, Y = c(x0, y0); im.alpha_composite(t2, (int(X - 600), int(Y - 130)))
    rng = np.random.default_rng(3); from tex import noise
    w = noise(n, 6, 3, 5)[..., None]; w2 = noise(n, 64, 4, 3)[..., None]; a = np.asarray(im).astype(np.float32) / 255; a[..., 3:] *= np.clip((w * .6 + w2 * .55 - .40) * 6, .05, .92); p = TMP + '/piso.png'; Image.fromarray((a * 255).astype(np.uint8)).save(p); return p

def piso():
    N = No('piso'); g = N.n('NewGeometry'); mp = N.n('Mapping'); mp.inputs['Scale'].default_value = (.16, .16, .16); N.l(g.outputs['Position'], mp.inputs[0]); d = PH + '/tex/hangar_concrete_floor/'
    def t(f, c): x = N.n('TexImage', image=img(d + f, c)); N.l(mp.outputs[0], x.inputs[0]); return x.outputs[0]
    base = N.mix(1, t('dif.jpg', True), (.20, .21, .23), 'MULTIPLY'); m2 = N.n('Mapping'); m2.inputs['Location'].default_value = (.5, .625, 0); m2.inputs['Scale'].default_value = (1 / 32, 1 / 32, 1); N.l(g.outputs['Position'], m2.inputs[0]); pi = N.n('TexImage', image=img(pintura_chao(), True), extension='CLIP'); N.l(m2.outputs[0], pi.inputs[0])
    N.set('Base Color', N.mix(N.math('MULTIPLY', pi.outputs[1], .85), base, pi.outputs[0])); r = N.math('MULTIPLY_ADD', N.math('SUBTRACT', N.ruido(.42, 6), .36), .80, .12, True); r = N.math('MAXIMUM', N.math('MINIMUM', r, .55), .07); N.set('Roughness', N.math('ADD', r, N.math('MULTIPLY', t('rou.jpg', False), .10))); N.bs.inputs['Specular IOR Level'].default_value = .75
    nm = N.n('NormalMap'); nm.inputs['Strength'].default_value = .12; N.l(t('nor.jpg', False), nm.inputs['Color']); N.l(nm.outputs[0], N.bs.inputs['Normal']); return N.m

def viga(x, y0, y1, z0, z1, eixo, m, l=.34):
    """Perfil I em pé (eixo z) ou deitado (eixo x)."""
    if eixo == 'z': caixa(x - l / 2, y0, z0, x + l / 2, y0 + .05, z1, m); caixa(x - l / 2, y1 - .05, z0, x + l / 2, y1, z1, m); caixa(x - .03, y0, z0, x + .03, y1, z1, m)
    else: caixa(z0, x - l / 2, y0, z1, x + l / 2, y0 + .06, m); caixa(z0, x - l / 2, y1 - .06, z1, x + l / 2, y1, m); caixa(z0, x - .03, y0, z1, x + .03, y1, m)

def armario(x, y, yaw, cor, w=1.5, h=1.55, p=.75, gav=6):
    antes = set(bpy.data.objects); m = liso('lata%s' % (cor,), cor, .32, 0, 0, .6); pr = liso('puxador', (.6, .6, .62), .25, 1); caixa(-w / 2, -p / 2, .16, w / 2, p / 2, h, m, .02); caixa(-w / 2 - .02, -p / 2 - .02, h, w / 2 + .02, p / 2 + .02, h + .06, liso('tampo', (.03, .03, .035), .5), .01); z = .22
    for i in range(gav): a = (h - .28) / gav; caixa(-w / 2 + .05, -p / 2 - .025, z, w / 2 - .05, -p / 2, z + a - .035, m, .008); caixa(-w / 2 + .12, -p / 2 - .06, z + a - .075, w / 2 - .12, -p / 2 - .03, z + a - .05, pr); z += a
    for sx in (-1, 1): [tubo((sx * (w / 2 - .15) - .03, sy * (p / 2 - .12), .08), (sx * (w / 2 - .15) + .03, sy * (p / 2 - .12), .08), .08, liso('roda', (.02, .02, .02), .7)) for sy in (-1, 1)]
    M4 = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(yaw, 4, 'Z'); bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - antes: o.matrix_world = M4 @ o.matrix_world

def pneus(x, y, n, s=1.55):
    rng = np.random.default_rng(int(abs(x * 7 + y * 3))); z = 0
    for i in range(n): o = modelo('old_tyre', x + rng.normal(0, .05), y + rng.normal(0, .05), z, rng.random() * 6, s, rx=math.pi / 2)[0]; bpy.context.view_layer.update(); c = [o.matrix_world @ Vector(b) for b in o.bound_box]; lo = min(p.z for p in c); o.location.z += z - lo; z += max(p.z for p in c) - lo - .02

def cena():
    s = novo(); ceu((.0035, .0045, .007)); W, YP, HT = 19., 11.5, 9.4
    aco = liso('aco', (.055, .06, .07), .42, .6); acoE = liso('acoE', (.022, .024, .028), .5, .5); preto = liso('preto', (.012, .012, .014), .6); conc = ph('dirty_concrete', .22, (.34, .34, .36), 1, 0, 0, .8); chapa = ph('box_profile_metal_sheet', .28, (.17, .20, .25), .9, .1, .3, .7); tij = ph('factory_brick', .25, (.36, .33, .32), 1, 0, 0, 1)
    am = liso('amarelo', (.78, .42, .02), .38, 0, 0, .4); ver = (.42, .018, .012); azul = (.02, .07, .20)
    obj('piso', [(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [(0, 1, 2, 3)], piso())
    # prato giratório: só anéis concêntricos (o carro gira e o prato parece girar com ele)
    prato = liso('prato', (.075, .078, .088), .21, .9); torno(0, 0, 0, [(0, .032), (4.97, .032), (5.0, .012)], prato, 160)
    for r in (1.6, 3.3): torno(0, 0, 0, [(r, .033), (r + .05, .033)], liso('sulco', (.012, .012, .014), .6), 160)
    torno(0, 0, 0, [(4.45, .0335), (4.62, .0335)], liso('anel', (.34, .35, .37), .22, 1), 160)
    torno(0, 0, 0, [(5.02, .022), (5.13, .022)], liso('led', (1., .27, .03), .4, 0, 9), 160); torno(0, 0, 0, [(5.15, 0), (5.16, .045), (5.44, .045), (5.50, 0)], aco, 160)
    for i in range(40): a = i * math.pi / 20; torno(5.30 * math.cos(a), 5.30 * math.sin(a), .045, [(.045, 0), (.045, .02), (0, .022)], liso('paraf', (.4, .4, .42), .3, 1), 8)
    # parede do fundo: concreto embaixo, chapa em cima, colunas
    caixa(-W, YP, 0, W, YP + .4, 2.7, conc); caixa(-W, YP + .08, 2.7, W, YP + .4, HT, chapa); caixa(-W, YP - .05, 2.62, W, YP + .05, 2.80, aco); fa = No('faixa'); ge = fa.n('NewGeometry'); se = fa.n('SeparateXYZ'); fa.l(ge.outputs['Position'], se.inputs[0]); fr = fa.math('FRACT', fa.math('MULTIPLY', fa.math('ADD', se.outputs[0], se.outputs[2]), 1.6)); fa.set('Base Color', fa.mix(fa.math('GREATER_THAN', fr, .5), (.62, .34, .015), (.012, .012, .012))); fa.set('Roughness', .5); caixa(-W, YP - .03, 2.30, W, YP + .02, 2.55, fa.m)
    for x in (-19, -13., -6.9, 6.9, 13., 19): viga(x, YP - .42, YP, 0, HT, 'z', am if abs(x) < 7 else aco, .42); caixa(x - .32, YP - .52, 0, x + .32, YP + .02, .5, conc, .03)
    for sx in (-1, 1):
        caixa(sx * W - .2, -30, 0, sx * W + .2, YP, 2.7, tij); caixa(sx * W - .1, -30, 2.7, sx * W + .1, YP, HT, chapa)
        for y in (5.5, -.5, -6.5, -12.5): caixa(sx * W - sx * .5 - .06, y - .2, 0, sx * W, y + .2, HT, aco)
        for i, z in enumerate((3.4, 3.75, 4.3)): tubo((sx * (W - .45), -30, z), (sx * (W - .45), YP, z), (.09, .07, .16)[i], [liso('cano1', (.30, .03, .02), .4, .3), aco, liso('cano2', (.35, .30, .24), .4, .8)][i])
    # teto: tesouras, calhas de luz e dutos
    caixa(-W, -30, HT, W, YP, HT + .2, liso('teto', (.03, .032, .036), .8))
    for y in (8.5, 3., -2.5, -8.): viga(y, HT - .75, HT - .1, -W, W, 'x', acoE, .3)
    for x, f in ((-10.2, 1.), (-3.4, 1.), (3.4, 1.), (10.2, 1.)): caixa(x - .20, -11, HT - 1.12, x + .20, 8.0, HT - 1.0, preto); caixa(x - .11, -10.8, HT - 1.15, x + .11, 7.8, HT - 1.12, liso('calha', (1., .93, .84), .5, 0, 13 * f))
    tubo((-W, 10.2, 8.0), (W, 10.2, 8.0), .42, ph('box_profile_metal_sheet', 1.2, (.40, .41, .43), .8, 0, .8, .4), 28)
    for x in range(-18, 19, 3): torno(0, 0, 0, [(.44, 0), (.44, .06)], aco, 28).matrix_world = Matrix.Translation((x, 10.2, 8.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    # letreiro: letras de aço com luz por trás
    q = [texto('METAL RACING', FT + 'russo.ttf', 2.02, .16, liso('letra', (.70, .71, .74), .20, 1), 0, YP - .66, 5.45, .03, esp=1.02), texto('METAL RACING', FT + 'russo.ttf', 2.02, .02, liso('halo', (1., .20, .015), .5, 0, 11), 0, YP - .20, 5.45, .07, esp=1.02)]
    for o in q: o.data.shear = .18
    caixa(-6.4, YP - .16, 3.92, 6.4, YP - .10, 3.98, liso('fio', (1., .20, .015), .5, 0, 7)); caixa(-6.4, YP - .16, 6.92, 6.4, YP - .10, 6.98, liso('fio', (1., .20, .015), .5, 0, 7)); caixa(-6.6, YP - .12, 3.8, 6.6, YP + .06, 7.10, liso('fundo', (.018, .019, .023), .35, .5))
    # doca com a porta de enrolar meio aberta e luz fria do lado de fora
    x0, x1 = -12.55, -7.35; caixa(x0, YP - .06, 1.45, x1, YP - .01, 4.9, ph('worn_shutter', .32, (.42, .46, .55), .9, 0, .4, 1)); caixa(x0, YP - .02, 0, x1, YP + .42, 1.45, preto); obj('fora', [(x0, YP - .03, .02), (x1, YP - .03, .02), (x1, YP - .03, 1.42), (x0, YP - .03, 1.42)], [(0, 1, 2, 3)], liso('fora', (.62, .80, 1.), .5, 0, 9)); caixa(x0, YP - .12, 1.36, x1, YP - .02, 1.50, fa.m); caixa(x0 - .1, YP - .5, 4.9, x1 + .1, YP, 5.6, aco, .03)
    texto('DOCA 07', FT + 'teko700.ttf', .62, .01, liso('doca', (1., .85, .55), .5, 0, 3), (x0 + x1) / 2, YP - .53, 5.22, 0)
    # parede das armas
    x0, x1 = 7.35, 12.55; caixa(x0, YP - .16, 1.0, x1, YP - .06, 4.9, ph('metal_grate_rusty', .5, (.12, .13, .15), 1, 0, .6, 1)); km = dict(sujo=0., gasto=.2, canal={1: 0, 5: 0})
    for z in (.93, 4.93): caixa(x0, YP - .34, z - .05, x1, YP - .10, z + .03, aco); caixa(x0 + .1, YP - .33, z - .075, x1 - .1, YP - .28, z - .05, liso('fita', (.55, .85, 1.), .5, 0, 20))
    def arma(n, x, z, e, ry=0., rz=0.): malha(n, Matrix.Translation((x, YP - .55, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Scale(e, 4), (.10, .12, .08), **km)
    arma('w_vulcan', 8.9, 4.0, 2.3); arma('w_m60', 11.4, 3.95, 2.3); arma('w_missil', 8.7, 2.95, 2.6); arma('w_missil', 8.7, 2.62, 2.6); arma('w_missil', 11.5, 2.95, 2.6, 0, math.pi); arma('w_flak', 11.3, 1.75, 1.9, 0, .5); arma('w_nitro', 8.4, 1.75, 2.4)
    # bancada, armários, pneus, tambores, caixas
    caixa(7.3, YP - 1.5, .92, 12.6, YP - .2, 1.0, ph('wood_planks_dirt', .5, (.55, .45, .38)), .01); [caixa(x, YP - 1.4, 0, x + .1, YP - .3, .92, aco) for x in (7.4, 9.9, 12.4)]
    armario(-15.2, 9.9, 0, ver); armario(-16.9, 9.9, 0, ver, h=1.9, gav=7); armario(14.6, 9.7, 0, azul, 1.7, 1.75); armario(10.9, 6.0, -2.55, ver, 1.5, 1.35, gav=5); pneus(-9.9, 6.9, 5); pneus(-11.5, 7.5, 4); pneus(-10.7, 5.6, 3); pneus(15.8, 3.6, 4); pneus(17.0, 2.3, 3); pneus(-12.6, -5.0, 4); pneus(-13.7, -3.7, 3)
    [modelo('Barrel_01' if i % 2 else 'barrel_03', x, y, z, i * 1.7, 1.55) for i, (x, y, z) in enumerate(((-15.4, 4.6, 0), (-16.6, 5.0, 0), (-15.9, 3.4, 0), (16.2, 8.8, 0), (17.3, 8.4, 0), (12.9, -4.2, 0), (13.9, -3.1, 0)))]
    [modelo('wooden_military_crate', x, y, z, r, 2.4, [0]) for x, y, z, r in ((8.7, 9.4, 1.0, .1), (13.8, 6.3, 0, .4), (14.0, 6.2, 1.02, .2), (-14.0, .9, 0, -.3))]; modelo('covered_car', 15.0, -.6, 0, 1.25, 1.5); modelo('portable_generator', -14.8, -.9, 0, .8, 1.5); modelo('utility_box_01', 6.0, YP - .35, .9, 0, 1.4); modelo('utility_box_02', -5.9, YP - .35, .6, 0, 1.4); modelo('propane_tank', -4.6, 10.4, 0, 0, 1.6); modelo('propane_tank', -3.9, 10.6, 0, 1, 1.6)
    # contêiner aberto à esquerda
    ct = do_jogo(NAMES.index('cont'), tuple(c * .62 for c in hexa(0xB5451F)), sujo=.35); caixa(-18.6, 5.9, 0, -13.7, 9.0, 0.01, aco)
    # luzes
    luz('AREA', (-3.4, -1.5, HT - 1.2), (-3.4, -1.5, 0), 2100, (1, .95, .88), .3, 16); luz('AREA', (3.4, -1.5, HT - 1.2), (3.4, -1.5, 0), 2100, (1, .95, .88), .3, 16)
    luz('AREA', (-1.5, -13, 7.6), (0, 0, .8), 520, (1, .96, .92), 5, 2.4); luz('SPOT', (-10, YP - .9, 6.6), (-10.5, 7, 0), 700, (1, .72, .42), .15, ang=70); luz('SPOT', (15.5, 8, 7.6), (15.2, 6.5, 0), 900, (1, .74, .45), .15, ang=80); luz('SPOT', (-16, 6, 7.6), (-15.6, 6, 0), 900, (1, .74, .45), .15, ang=80)
    luz('SPOT', (9.95, 5.2, 7.4), (9.95, YP, 2.9), 1500, (.90, .95, 1.), .2, ang=62); luz('SPOT', (-4, 5.0, 8.2), (-1.5, YP, 1.2), 900, (1, .86, .66), .3, ang=75); luz('SPOT', (4, 5.0, 8.2), (2.5, YP, 1.2), 900, (1, .86, .66), .3, ang=75); luz('SPOT', (-15.8, 6.5, 8.2), (-15.8, YP, 1.8), 900, (1, .86, .66), .3, ang=75); luz('SPOT', (15.5, 5, 8.2), (15.5, YP, 1.8), 800, (1, .86, .66), .3, ang=75)
    luz('AREA', (-18, -4, 5), (0, 0, 1), 420, (1., .36, .08), 3, 1.2); luz('AREA', (18, -4, 5), (0, 0, 1), 380, (.20, .62, 1.), 3, 1.2)
    return s

def acaba(nome, dest=None):
    """Névoa leve com a distância, halo das luzes, curva de cor e gravação (PNG e, se dest, garagem.tex em ETC2)."""
    q = np.load(SAI + 'garagem_%s.npz' % nome); c = q['c'].astype(np.float32); z = q['z']; h = 1 - np.exp(-np.maximum(0, np.minimum(z, 40) - 14) * .016); c = c * (1 - h[..., None]) + np.array([.055, .050, .055]) * h[..., None]
    k = c.shape[0] / 1208; a = aces(brilho(c, .10, 1.2, [max(1, r * k) for r in (4, 12, 34, 90)]), 1.0).astype(np.float32); salva(a, SAI + 'garagem_%s.png' % nome); print(nome, a.shape)
    if dest:
        import tex; rng = np.random.default_rng(1); a = np.clip(a + rng.normal(0, .006, a.shape[:2])[..., None], 0, 1).astype(np.float32); print('garagem.tex', tex.write(dest + '/garagem.tex', tex.RGB, [[a]]) // 1024, 'KB')

if MODO == 'tex': acaba(sys.argv[4], sys.argv[3]); sys.exit()
cena(); fov = 2 * math.degrees(math.atan((YB + YT) / 2)); ey = (0, -D * math.cos(EL), ZC + D * math.sin(EL))
if MODO in ('previa', 'fundo'):
    k = 1500 if MODO == 'fundo' else 640; w, h = int(2 * XM * k) // 4 * 4, int((YB + YT) * k) // 4 * 4; camera(ey, (0, 0, ZC), fov, w, h, 0, (YT - YB) / 2 / (YB + YT), 17.2, 5.6 if MODO == 'fundo' else 5.6); c, z = render(SAI + 'garagem_' + MODO, 96 if MODO == 'fundo' else 40, prof=True); np.savez_compressed(SAI + 'garagem_%s.npz' % MODO, c=c.astype(np.float16), z=z.astype(np.float32)); acaba(MODO)
else:
    cam = camera((0, 0, 1.15), (0, 1, 1.15), 90, 1024, 512); cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'; c = render(SAI + 'garagem_amb', 96)[..., :3]; np.save(SAI + 'garagem_amb.npy', c); salva(aces(c, .9), SAI + 'garagem_amb.png')
