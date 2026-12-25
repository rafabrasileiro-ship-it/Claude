# Atlas de portas, janelas, lojas e grades: cada peça é modelada no Blender e renderizada de frente, com sombra de contato.
# Saída: tex/fachadas.webp (cor; transparência = vidro nas janelas, recorte nas grades) e fachadas.json (onde está cada peça).
#   TRAB_MUNDO=... python fachadas.py
from base import *  # noqa
import json
import bpy
from PIL import Image, ImageDraw, ImageFont, ImageFilter

PX = 92                        # pontos por metro
LW, LH = 2048, 1024
FONTES = os.path.join(SAIDA, 'fontes')

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
MAT = {}


def cor(h):
    h = h.lstrip('#'); return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4)) + (1,)


def mat(nome, c, rug=.8, ruido=.12, esc=9.0, metal=0, veio=None):
    """Cor com manchas leves; veio = madeira (riscos ao longo de um eixo)."""
    if nome in MAT:
        return MAT[nome]
    m = bpy.data.materials.new(nome); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rug; b.inputs['Metallic'].default_value = metal
    t = n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = esc; t.inputs['Detail'].default_value = 6; co = n.nodes.new('ShaderNodeTexCoord'); mp = n.nodes.new('ShaderNodeMapping'); n.links.new(co.outputs['Object'], mp.inputs['Vector']); n.links.new(mp.outputs['Vector'], t.inputs['Vector'])
    if veio:
        mp.inputs['Scale'].default_value = veio
    r = n.nodes.new('ShaderNodeValToRGB'); c = cor(c); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72
    r.color_ramp.elements[0].color = tuple(v * (1 - ruido * 2.2) for v in c[:3]) + (1,); r.color_ramp.elements[1].color = tuple(min(1, v * (1 + ruido)) for v in c[:3]) + (1,)
    n.links.new(t.outputs['Fac'], r.inputs['Fac']); n.links.new(r.outputs['Color'], b.inputs['Base Color']); MAT[nome] = m; return m


def pedra(): return mat('pedra', '#cfc3aa', .9, .16, 7)
def madeira(c='#6b4427', n=None): return mat('mad' + (n or c), c, .62, .22, 5, 0, (1, 12, 1))
def vidro(): return mat('vidro', '#1d2830', .12, .3, 1.6)
def ferro(): return mat('ferro', '#23262a', .5, .2, 20, .4)
def folha(c): return mat('folha' + c, c, .6, .13, 6)


def caixa(x0, x1, y0, y1, z0, z1, m, ch=.006):
    """Caixa vista de frente: x para a direita, y para cima, z para fora da parede."""
    me = bpy.data.meshes.new('c'); v = [(x, -z, y) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); o = bpy.data.objects.new('c', me); cena.collection.objects.link(o); o.data.materials.append(m)
    if ch:
        b = o.modifiers.new('b', 'BEVEL'); b.width = min(ch, (x1 - x0) * .3, (y1 - y0) * .3, (z1 - z0) * .3); b.segments = 2
    return o


def disco(cx, cy, r, z0, z1, m, a0=0, a1=180, r0=0, seg=28):
    """Setor de anel (arco de pedra, bandeira de porta)."""
    v, f = [], []
    for i in range(seg + 1):
        a = math.radians(a0 + (a1 - a0) * i / seg); c, s = math.cos(a), math.sin(a)
        for rr in (r0, r):
            for z in (z0, z1):
                v.append((cx + rr * c, -z, cy + rr * s))
        if i:
            p, q = (i - 1) * 4, i * 4
            f += [(p + 1, p + 3, q + 3, q + 1), (p + 2, q + 2, q + 3, p + 3), (p, p + 1, q + 1, q), (p, q, q + 2, p + 2)]
    me = bpy.data.meshes.new('d'); me.from_pydata(v, [], f); o = bpy.data.objects.new('d', me); cena.collection.objects.link(o); o.data.materials.append(m); return o


def vao(L, H, x0, x1, y0, y1, m, arco=False, fundo=-.32):
    """Pano de parede com um buraco (reto ou em arco), as laterais do buraco e o escuro lá atrás."""
    r = (x1 - x0) / 2; cx = (x0 + x1) / 2; ym = y1 - r if arco else y1; esc = mat('escuro', '#17130f', 1, 0)
    if x0 > 0: caixa(0, x0, 0, H, -.03, 0, m, 0)
    if x1 < L: caixa(x1, L, 0, H, -.03, 0, m, 0)
    if y0 > 0: caixa(x0, x1, 0, y0, -.03, 0, m, 0)
    caixa(x0 - .02, x0, y0, ym, -.16, -.001, m, 0); caixa(x1, x1 + .02, y0, ym, -.16, -.001, m, 0); caixa(x0 - .3, x1 + .3, max(0, y0 - .02), H, fundo - .02, fundo, esc, 0)
    if not arco:
        caixa(x0, x1, y1, H, -.03, 0, m, 0); caixa(x0, x1, y1, y1 + .02, -.16, -.001, m, 0); return ym
    v, f, n = [], [], 24
    for i in range(n + 1):
        a = math.pi * i / n; px, py = cx + r * math.cos(a), ym + r * math.sin(a); v += [(px, 0, py), (px, 0, H), (px, .16, py)]
        if i:
            p, q = (i - 1) * 3, i * 3; f += [(p, p + 1, q + 1, q), (p, q, q + 2, p + 2)]
    me = bpy.data.meshes.new('a'); me.from_pydata(v, [], f); o = bpy.data.objects.new('a', me); cena.collection.objects.link(o); o.data.materials.append(m); return ym


def caixilho(x0, x1, y0, y1, z, col, lin, m, e=.035, vid=True):
    if vid:
        caixa(x0, x1, y0, y1, z - .05, z - .03, vidro(), 0)
    caixa(x0, x0 + e, y0, y1, z - .03, z + .02, m); caixa(x1 - e, x1, y0, y1, z - .03, z + .02, m); caixa(x0, x1, y0, y0 + e, z - .03, z + .02, m); caixa(x0, x1, y1 - e, y1, z - .03, z + .02, m)
    for i in range(1, col):
        x = x0 + (x1 - x0) * i / col; w = .03 if col == 2 else .014; caixa(x - w, x + w, y0, y1, z - .03, z + .025, m)
    for j in range(1, lin):
        y = y0 + (y1 - y0) * j / lin; caixa(x0, x1, y - .012, y + .012, z - .03, z + .015, m)


def persiana(x0, x1, y0, y1, z, c, aberta=True):
    m = folha(c); e = .055; caixa(x0, x0 + e, y0, y1, z, z + .04, m); caixa(x1 - e, x1, y0, y1, z, z + .04, m)
    ym = y0 + (y1 - y0) * .48
    for a in (y0, ym - e / 2, y1 - e):
        caixa(x0, x1, a, a + e, z, z + .04, m)
    caixa(x0 + e, x1 - e, y0 + e, y1 - e, z - .005, z + .004, mat('fundo' + c, c, .9, .3, 6), 0)
    y = y0 + e + .01
    while y < y1 - e - .01:
        if not (ym - e / 2 - .02 < y < ym + e / 2):
            o = caixa(x0 + e, x1 - e, y, y + .032, z + .004, z + .014, m, 0); o.rotation_euler = (0, 0, 0)
            me = o.data
            for v in me.vertices:                                   # ripa inclinada: a borda de baixo sai para a frente
                if v.co.z < y + .01:
                    v.co.y -= .022
        y += .048


def cortina(x0, x1, y0, y1, z, c='#d8d0bd'):
    m = mat('cort' + c, c, .95, .06, 4); n = 7
    for i in range(n):
        a = x0 + (x1 - x0) * i / n; caixa(a, a + (x1 - x0) / n * .8, y0, y1, z, z + .012, m, .004)


def moldura(x0, x1, y0, y1, e, z, m, base=True):
    caixa(x0 - e, x0, y0, y1 + e, 0, z, m); caixa(x1, x1 + e, y0, y1 + e, 0, z, m); caixa(x0 - e, x1 + e, y1, y1 + e, 0, z + .01, m)
    if base:
        caixa(x0 - e - .06, x1 + e + .06, y0 - .09, y0, 0, z + .08, m)


def janela(w, h, c, estado, fino=False, cort=True):
    """Janela com persianas. estado: aberta, fechada, meia."""
    e = .10; L = w + 2 * e + (w if estado != 'fechada' else 0) + .02; cx = L / 2; x0, x1 = cx - w / 2, cx + w / 2; y0 = .13; y1 = y0 + h; caixilho_m = madeira('#e9e2d0', 'clara')
    vao(L, h + .13 + e, x0, x1, y0, y1, mat('parede', '#d9cdb4', .95, .05, 3))
    if cort:
        cortina(x0 + .02, x0 + w * .30, y0 + .05, y1, -.17); cortina(x1 - w * .28, x1 - .02, y0 + .05, y1, -.17)
    if estado != 'fechada':
        caixilho(x0, x1, y0, y1, -.10, 2, 3, caixilho_m, vid=False); moldura(x0, x1, y0, y1, e, .03, pedra())
    if estado == 'aberta':
        persiana(x0 - e - w / 2 + .02, x0 - e + .02, y0, y1, .035, c); persiana(x1 + e - .02, x1 + e + w / 2 - .02, y0, y1, .035, c)
    elif estado == 'fechada':
        moldura(x0, x1, y0, y1, e, .03, pedra()); persiana(x0, cx - .004, y0, y1, -.03, c); persiana(cx + .004, x1, y0, y1, -.03, c)
    else:
        persiana(x0 - e - w / 2 + .02, x0 - e + .02, y0, y1, .035, c); persiana(cx + .004, x1, y0, y1, -.03, c); caixa(x1 + e, L, 0, .001, 0, .001, pedra(), 0)
    return L, h + .13 + e, [(x0 + .035, y0 + .035, x1 - .035 if estado == 'aberta' else cx, y1 - .035)] if estado != 'fechada' else []


def arco_janela(w, h, bif=False):
    e = .16; L = w + 2 * e; cx = L / 2; r = w / 2; y0 = .14; ym = y0 + h - r; m = mat('pedra2', '#d9ccb0', .9, .15, 6)
    vao(L, y0 + h + e, e, L - e, y0, y0 + h, mat('pedrap', '#c4b594', .95, .16, 5), True)
    n = 9
    for i in range(n):
        disco(cx, ym, r + e, .0, .05, m, 180 * i / n + .8, 180 * (i + 1) / n - .8, r, 4)
    for s in (0, 1):
        y = y0; k = 0
        while y < ym - .02:
            q = min(ym, y + .27); x = 0 if s == 0 else L - e; caixa(x + (.03 if k % 2 else 0) * (1 - s), x + e - (.03 if k % 2 else 0) * s, y + .004, q - .004, 0, .05, m); y = q; k += 1
    caixa(0, L, y0 - .12, y0, 0, .13, m)
    if bif:
        caixa(cx - .05, cx + .05, y0, ym - .02, -.12, -.02, m, .02); q = r / 2
        for s in (-1, 1):
            disco(cx + s * q, ym - .02, q + .02, -.12, -.03, m, 0, 180, q - .05)
        disco(cx, ym + q * .95, .15, -.10, -.03, m, 0, 360, .09)
        return L, y0 + h + e, [(e + .04, y0, cx - .06, ym - .05), (cx + .06, y0, L - e - .04, ym - .05)]
    f = madeira('#4a3020', 'esc'); caixa(cx - .02, cx + .02, y0, ym + r - .02, -.14, -.09, f)
    for j in range(1, 5):
        y = y0 + (h - .1) * j / 5; q = math.sqrt(max(0, r * r - max(0, y - ym) ** 2)); caixa(cx - q, cx + q, y - .013, y + .013, -.14, -.09, f)
    return L, y0 + h + e, [(e + .05, y0 + .03, L - e - .05, ym + r * .55)]


def grade_janela(w, h):
    e = .11; L = w + 2 * e; y0 = .10; vao(L, y0 + h + e, e, L - e, y0, y0 + h, mat('parede', '#d9cdb4', .95, .05, 3))
    moldura(e, L - e, y0, y0 + h, e, .03, pedra(), False); caixa(0, L, y0 - .1, y0, 0, .07, pedra())
    for i in range(1, 6):
        x = e + w * i / 6; caixa(x - .012, x + .012, y0, y0 + h, -.01, .02, ferro())
    for j in (1, 2, 3):
        y = y0 + h * j / 4; caixa(e, L - e, y - .012, y + .012, -.012, .028, ferro())
    return L, y0 + h + e, [(e + .02, y0 + .02, L - e - .02, y0 + h - .02)]


def porta(w, h, c, arco=False, folhas=2, bandeira=False):
    e = .17; L = w + 2 * e; cx = L / 2; r = w / 2; hr = h - r if arco else h; m = pedra(); f = madeira(c)
    H = h + e; vao(L, H, e, L - e, 0, h, mat('pedrap', '#c4b594', .95, .16, 5), arco)
    if arco:
        n = 9
        for i in range(n):
            disco(cx, hr, r + e, 0, .06, m, 180 * i / n + .7, 180 * (i + 1) / n - .7, r, 4)
        if bandeira:
            for a in range(0, 181, 30):
                q = caixa(-.012, .012, 0, r - .03, -.03, .0, ferro()); q.rotation_euler = (0, math.radians(a - 90), 0); q.location = (cx, 0, hr)
        else:
            disco(cx, hr, r - .01, -.10, -.05, f)
    for s in (0, 1):
        y = 0; k = 0
        while y < hr - .02:
            q = min(hr, y + .34); x = 0 if s == 0 else L - e; caixa(x, x + e, y + .004, q - .004, 0, .05 + .012 * (k % 2), m); y = q; k += 1
    if not arco:
        caixa(-.02, L + .02, h, H, 0, .07, m)
    lf = w / folhas
    for i in range(folhas):
        a = e + lf * i + .006; b = e + lf * (i + 1) - .006; caixa(a, b, .02, hr - .01, -.11, -.06, f)
        np_ = 3
        for j in range(np_):
            y0, y1 = .10 + (hr - .16) * j / np_, .10 + (hr - .16) * (j + 1) / np_ - .07; caixa(a + .08, b - .08, y0, y1, -.07, -.045, f, .02); caixa(a + .13, b - .13, y0 + .05, y1 - .05, -.05, -.03, f, .015)
        caixa((b - .07) if i == 0 else (a + .04), (b - .04) if i == 0 else (a + .07), 1.0, 1.14, -.06, -.01, mat('latao', '#b08a3c', .3, .1, 10, .9))
    caixa(0, L, 0, .10, 0, .10, m)
    return L, H, [(e + .05, hr + .05, L - e - .05, hr + r * .75)] if bandeira else []


def tabuas(w, h, c, arco=False, metal=False):
    """Portão largo de tábuas (garagem, celeiro, oficina)."""
    e = .16; L = w + 2 * e; cx = L / 2; H = h + e; r = w * .75; m = pedra(); f = madeira(c); vao(L, H, e, L - e, 0, h, mat('pedrap', '#c4b594', .95, .16, 5))
    n = int(w / .16)
    for i in range(n):
        a, b = e + w * i / n, e + w * (i + 1) / n; caixa(a + .004, b - .004, .03, h - .01, -.06, -.03 + .004 * (i % 3), f)
    for s in (0, 1):
        a, b = (e, cx - .01) if s == 0 else (cx + .01, L - e)
        for y in (.35, h - .45):
            caixa(a + .03, b - .03, y, y + .13, -.03, .005, f)
        g = math.atan2(h - .95, b - a - .1); d = math.hypot(h - .95, b - a - .1); q = caixa(-d / 2, d / 2, -.055, .055, -.03, .003, f); q.rotation_euler = (0, -g if s == 0 else g, 0); q.location = ((a + b) / 2, 0, h / 2 + .02)
        for y in (.41, h - .39):
            caixa(a if s == 0 else b - .5, a + .5 if s == 0 else b, y - .03, y + .03, .0, .02, ferro())
    caixa(0, e, 0, H, 0, .06, m); caixa(L - e, L, 0, H, 0, .06, m); caixa(0, L, h, H, 0, .08, madeira('#5a3d26', 'viga')); return L, H, []


def loja(w, h, c, letreiro, fundo='#f1e6cf', tinta='#7a1d16'):
    """Vitrine de madeira com letreiro."""
    f = madeira(c); L, H = w, h; caixa(0, L, 0, H, -.4, -.3, mat('escuro', '#1c1712', 1, 0), 0); caixa(0, L, 0, .55, -.05, .04, f); caixa(0, L, H - .55, H, -.05, .10, f, .02); caixa(-.01, L + .01, H - .07, H, 0, .18, f, .02)
    pw = 1.0; x = .08; vid = []
    for a, b, porta_ in ((.10, L / 2 - pw / 2 - .08, 0), (L / 2 - pw / 2, L / 2 + pw / 2, 1), (L / 2 + pw / 2 + .08, L - .10, 0)):
        y0 = .08 if porta_ else .62; y1 = H - .62; caixilho(a, b, y0, y1, -.02, 1 if porta_ else 2, 3 if porta_ else 2, f, .05, False); vid.append((a + .05, y0 + .05, b - .05, y1 - .05))
        if porta_:
            caixa(a, b, 0, .8, -.05, .0, f)
            for k in range(1):
                caixa(b - .12, b - .08, 1.0, 1.2, -.02, .03, mat('latao', '#b08a3c', .3, .1, 10, .9))
        else:
            for k in range(5):
                g = np.random.RandomState(int(a * 100) + k); c2 = ['#b5432a', '#d9a441', '#5e7d3a', '#8c5a3c', '#cfc3aa', '#7a2f2f'][g.randint(6)]; xx = a + .1 + (b - a - .3) * k / 5; hh = .15 + g.rand() * .32; caixa(xx, xx + .16, y0, y0 + hh, -.26, -.14, mat('prod' + c2, c2, .6), .03)
    for a in (0, L - .08):
        caixa(a, a + .08, .0, H - .5, -.02, .09, f, .015)
    placa = (0.12, H - .50, L - .12, H - .13); caixa(placa[0], placa[2], placa[1], placa[3], .10, .115, mat('placa' + fundo, fundo, .7, .05, 4)); return L, H, vid, (placa, letreiro, tinta)


def corrimao(w, h):
    """Grade de ferro de sacada (recorte)."""
    m = ferro(); caixa(0, w, h - .05, h, -.02, .03, m, .01); caixa(0, w, .06, .09, -.01, .02, m, 0); n = int(w / .115)
    for i in range(n + 1):
        x = w * i / n; g = .018 if i in (0, n) else .009; caixa(max(0, x - g), min(w, x + g), 0, h, -.01, .012, m, 0)
        if 0 < i < n and i % 2:
            disco(x, h * .62, .05, -.006, .008, m, 0, 360, .036, 14)
    return w, h, []


def muro_balaustre(w, h):
    """Balaustrada de pedra (recorte)."""
    m = mat('pedra2', '#d9ccb0', .9, .15, 6); caixa(0, w, h - .13, h, -.1, .1, m, .02); caixa(0, w, 0, .12, -.1, .1, m, .02); n = int(w / .27)
    for i in range(n):
        x = w * (i + .5) / n
        for a, b, r in ((.12, .20, .075), (.20, .30, .05), (.30, .50, .085), (.50, .62, .055), (.62, .70, .04), (.70, h - .13, .07)):
            caixa(x - r, x + r, a, b, -.07, .07, m, .02)
    return w, h, []


def flores(w, h, c1, c2):
    """Jardineira com gerânios (recorte)."""
    g = np.random.RandomState(int(w * 100) + len(c1 + c2)); caixa(.04, w - .04, 0, .2, -.1, .1, mat('barro', '#a8593a', .9, .12, 7), .02)
    for k in range(int(260 * w)):
        x = g.uniform(.03, w - .03); y = .2 + abs(g.normal(0, .12)) + (.05 if .2 < x < w - .2 else 0); r = g.uniform(.018, .04)
        if y + r > h or y < .1:
            continue
        cc = c1 if g.rand() < .42 else c2 if g.rand() < .3 else ['#3f6b2c', '#54823a', '#2f5524'][g.randint(3)]; o = caixa(x - r, x + r, y - r, y + r, g.uniform(-.05, .12), g.uniform(.13, .17), mat('fl' + cc, cc, .8, .18, 10), 0); o.rotation_euler = (0, 0, 0)
        for v in o.data.vertices:
            v.co.x += g.uniform(-.012, .012); v.co.z += g.uniform(-.012, .012)
    return w, h, []


VERDE, MARROM, AZUL, CLARO = '#2f5a3c', '#6a4226', '#5f7f8c', '#9a8f78'
PECAS = [
    ('jan_verde', lambda: janela(1.05, 1.62, VERDE, 'aberta')), ('jan_marrom', lambda: janela(1.05, 1.62, MARROM, 'aberta')), ('jan_azul', lambda: janela(1.05, 1.62, AZUL, 'aberta')), ('jan_meia', lambda: janela(1.05, 1.62, VERDE, 'meia')),
    ('fec_verde', lambda: janela(1.05, 1.62, VERDE, 'fechada')), ('fec_marrom', lambda: janela(1.05, 1.62, MARROM, 'fechada')), ('fec_azul', lambda: janela(1.05, 1.62, AZUL, 'fechada')), ('jan_baixa', lambda: janela(.95, .95, MARROM, 'aberta', cort=False)), ('jan_baixav', lambda: janela(.95, .95, VERDE, 'aberta', cort=False)),
    ('arco', lambda: arco_janela(.95, 1.75)), ('bifora', lambda: arco_janela(1.35, 1.95, True)), ('gradeada', lambda: grade_janela(.85, 1.05)), ('fresta', lambda: grade_janela(.42, .62)),
    ('porta_arco', lambda: porta(1.45, 2.75, '#5a3820', True, 2, True)), ('porta_verde', lambda: porta(1.25, 2.35, '#2c4d38')), ('porta_simples', lambda: porta(1.0, 2.2, '#6b4427', False, 1)), ('porta_igreja', lambda: porta(2.3, 4.1, '#4a2d1a', True, 2)),
    ('portao', lambda: tabuas(2.7, 2.7, '#7a5434')), ('portao_verde', lambda: tabuas(2.9, 2.8, '#3f5f4a')),
    ('bar', lambda: loja(3.6, 3.1, '#5b2f1c', 'BAR CENTRALE', '#f1e6cf', '#7a1d16')), ('padaria', lambda: loja(3.6, 3.1, '#8a5a2c', 'PANETTERIA', '#5a2a17', '#f3dfb0')), ('barbeiro', lambda: loja(3.2, 3.1, '#27455c', 'BARBIERE', '#f1e6cf', '#1c3a58')), ('alimentari', lambda: loja(3.6, 3.1, '#2f5a3c', 'ALIMENTARI', '#e9dcc0', '#234a30')), ('sarto', lambda: loja(3.2, 3.1, '#2a2522', 'SARTORIA', '#1d1a18', '#d8b563')),
    ('corrimao', lambda: corrimao(2.0, 1.0)), ('balaustre', lambda: muro_balaustre(2.16, .95)), ('flores_v', lambda: flores(1.1, .55, '#c4202a', '#e86a6a')), ('flores_r', lambda: flores(1.1, .55, '#d95c96', '#f3b3cf')), ('flores_a', lambda: flores(1.1, .55, '#e8a21c', '#f2e2a0')),
]


def render(nome, faz, arq):
    for o in list(cena.collection.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    r = faz(); L, H, vid = r[:3]; letra = r[3] if len(r) > 3 else None; w, h = max(4, round(L * PX)), max(4, round(H * PX))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(L, H); cam.location = (L / 2, -8, H / 2); cam.rotation_euler = (math.pi / 2, 0, 0); cena.collection.objects.link(cam); cena.camera = cam
    sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sol.data.energy = 1.5; sol.data.angle = .5; sol.rotation_euler = (math.radians(42), 0, math.radians(-28)); cena.collection.objects.link(sol)
    cena.render.resolution_x, cena.render.resolution_y = w, h; cena.render.filepath = arq; bpy.ops.render.render(write_still=True)
    # segunda passada rápida: onde é parede (vira a cor da casa no jogo)
    for o in cena.collection.objects:
        if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('pared') or o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('pedrap'):
            o.is_holdout = True
    n = cena.cycles.samples; cena.cycles.samples = 6; cena.cycles.use_denoising = False; cena.render.filepath = arq.replace('f_', 'm_'); bpy.ops.render.render(write_still=True); cena.cycles.samples = n; cena.cycles.use_denoising = True


def mede(nome, faz):
    for o in list(cena.collection.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    return faz()


PLACAS = {'p_' + n.lower().replace(' ', '_').replace('à', 'a'): (n, a, b) for n, a, b in [(x, '#f3efe4', '#20303c') for x in ('LUCERA', 'CASTELLETTO', 'FASTELLO', 'VILLAPACE', 'PORTINO', 'CONCA AZZURRA', 'CITTÀ VECCHIA')] +
          [('OFFICINA', '#1f3f63', '#f3e6c6'), ('BENZINA', '#a3271c', '#f6ead0'), ('GRAND HOTEL', '#23434a', '#e9c877'), ('POLIZIA', '#1c2b4a', '#f1f1ee'), ('TRATTORIA', '#efe3c6', '#7a1d16'), ('CINEMA', '#7a1d16', '#f0d48a'), ('BANCA', '#dcd3bf', '#3a3128')]}


def placa(txt, fundo, tinta):
    w, h = 138, 40; im = Image.new('RGBA', (w * 4, h * 4), fundo); d = ImageDraw.Draw(im); d.rectangle([8, 8, w * 4 - 9, h * 4 - 9], outline=tinta, width=6); f = fonte(txt, w * 4 * .86, h * 4 * .52); b = d.textbbox((0, 0), txt, font=f); d.text(((w * 4 - b[0] - b[2]) / 2, (h * 4 - b[1] - b[3]) / 2), txt, font=f, fill=tinta)
    return np.asarray(im.resize((w, h), Image.LANCZOS)).copy()


def main():
    cena.render.engine = 'CYCLES'; cena.cycles.samples = 40; cena.cycles.use_denoising = True; cena.render.film_transparent = True; cena.view_settings.view_transform = 'Standard'; cena.render.image_settings.file_format = 'PNG'; cena.render.image_settings.color_mode = 'RGBA'
    mu = bpy.data.worlds.new('m'); cena.world = mu; mu.use_nodes = True; mu.node_tree.nodes['Background'].inputs[0].default_value = (1, .98, .95, 1); mu.node_tree.nodes['Background'].inputs[1].default_value = .78
    ims = {}
    parte = [a for a in sys.argv[1:] if '/' in a]; parte = tuple(map(int, parte[0].split('/'))) if parte else (0, 1)
    for k, (nome, faz) in enumerate(PECAS):
        if k % parte[1] == parte[0]:
            render(nome, faz, os.path.join(TRAB, f'f_{nome}.png'))
    if parte[1] > 1:
        return                                                      # python fachadas.py 0/3 & 1/3 & 2/3, depois "python fachadas.py junta"
    monta()


def monta():
    ims = {}
    for nome, faz in PECAS:
        r = mede(nome, faz); w, h = max(4, round(r[0] * PX)), max(4, round(r[1] * PX)); vid = r[2]; letra = r[3] if len(r) > 3 else None
        arq = os.path.join(TRAB, f'f_{nome}.png'); im = Image.open(arq).convert('RGBA'); a = np.asarray(im).copy()
        recorte = nome in ('corrimao', 'balaustre') or nome.startswith('flores')
        if letra:
            (x0, y0, x1, y1), txt, tinta = letra; d = ImageDraw.Draw(im); q = 1.0
            fz = [f for f in os.listdir(FONTES) if 'cinzel' in f.lower() or 'shrik' in f.lower()]
            f = fonte(txt, (x1 - x0) * PX * .9, (y1 - y0) * PX * .74); b = d.textbbox((0, 0), txt, font=f); d.text(((x0 + x1) / 2 * PX - (b[0] + b[2]) / 2, h - (y0 + y1) / 2 * PX - (b[1] + b[3]) / 2), txt, font=f, fill=tinta); a = np.asarray(im).copy()
        if not recorte:
            a[..., 3] = 255
            for (x0, y0, x1, y1) in vid:                            # vidro: marca na transparência (128) para acender à noite
                i0, i1, j0, j1 = int(h - y1 * PX), int(h - y0 * PX), int(x0 * PX), int(x1 * PX); reg = a[i0:i1, j0:j1, :3].astype('f4').mean(-1); m = reg < 118; a[i0:i1, j0:j1, 3] = np.where(m, 128, 255)
                # reflexo do céu no vidro
                g = np.linspace(1, 0, i1 - i0)[:, None, None] * np.array([26, 34, 42]); a[i0:i1, j0:j1, :3] = np.clip(a[i0:i1, j0:j1, :3] + g * m[..., None], 0, 255)
            m = np.asarray(Image.open(arq.replace('f_', 'm_')).convert('RGBA'))[..., 3] < 110; base = np.array([216, 204, 180] if nome.startswith(('jan', 'fec', 'grad', 'fres')) else [205, 190, 158], 'f4')
            v = np.clip((a[..., :3] / base).mean(-1) * 200, 0, 255); a[m, :3] = v[m][:, None]; a[m, 3] = 0      # 200 = parede sem sombra
        ims[nome] = a
    for n, v in PLACAS.items():
        ims[n] = placa(*v)
    # arruma no atlas por altura
    pos, x, y, alt, M = {}, 0, 0, 0, 6
    for nome in sorted(ims, key=lambda n: -ims[n].shape[0]):
        h, w = ims[nome].shape[:2]
        if x + w + M > LW:
            x = 0; y += alt + M; alt = 0
        if y + h > LH:
            raise SystemExit(f'não coube: {nome}')
        pos[nome] = (x, y, w, h); x += w + M; alt = max(alt, h)
    at = np.zeros((LH, LW, 4), 'u1')
    for nome, (x, y, w, h) in pos.items():                          # borda repetida em volta para não vazar cor da vizinha
        i0, j0 = np.arange(-3, h + 3).clip(0, h - 1), np.arange(-3, w + 3).clip(0, w - 1); q = ims[nome][i0][:, j0]; a, b = max(0, y - 3), max(0, x - 3); q = q[a - (y - 3):, b - (x - 3):]; q = q[:LH - a, :LW - b]; at[a:a + q.shape[0], b:b + q.shape[1]] = q
    print('altura usada', max(y + h for x, y, w, h in pos.values()))
    # cor por baixo do recorte: espalha para não escurecer a borda
    at = at[:944]; Image.fromarray(at).save(os.path.join(TRAB, 'fachadas.png')); dest = os.path.join(SAIDA, 'tex', 'fachadas.webp'); Image.fromarray(at).save(dest, quality=86, method=6, exact=True, alpha_quality=100); print(os.path.getsize(dest) // 1024, 'KB')
    json.dump({n: dict(uv=[p[0] / LW, p[1] / 944, (p[0] + p[2]) / LW, (p[1] + p[3]) / 944], m=[round(p[2] / PX, 3), round(p[3] / PX, 3)]) for n, p in pos.items()}, open(os.path.join(TRAB, 'fachadas.json'), 'w'), indent=0)


def fonte(txt, larg, alt):
    import glob, io
    try:
        from fontTools.ttLib import TTFont
        arq = [f for f in glob.glob(os.path.join(FONTES, '*.woff2')) if 'cinzel' in f.lower()][0]; t = TTFont(arq); t.flavor = None; b = io.BytesIO(); t.save(b); dados = b.getvalue()
    except Exception as e:
        print('fonte', e); return ImageFont.load_default(int(alt))
    for tam in range(int(alt * 1.3), 6, -1):
        f = ImageFont.truetype(io.BytesIO(dados), tam); b = f.getbbox(txt)
        if b[2] - b[0] <= larg and b[3] - b[1] <= alt:
            return f
    return f


if __name__ == '__main__':
    import time
    t = time.time(); monta() if 'junta' in sys.argv else main(); print('fachadas', round(time.time() - t, 1), 's')
