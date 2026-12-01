"""Ícone "tela dividida": esquerda = parede original (neutra), direita = parede pintada (faixas nas cores da marca),
no centro a linha branca com alça ◀ ▶ da cortina Antes/Depois. Gera camadas adaptativas + PNGs legados.
Uso: python3 tools/gen_icon.py   (a partir de vivacril-teste-de-cor/)"""
from PIL import Image, ImageDraw, ImageFilter
import os

RES = 'nativo-android/app/src/main/res'          # app nativo
CAP_RES = 'android/app/src/main/res'               # Capacitor Android (se existir)
IOS_ICONSET = 'ios/App/App/Assets.xcassets/AppIcon.appiconset'
WEB_ICONS = 'web/public/icons'
S = 4                      # supersampling
N = 108 * 4 * S            # camada adaptativa a 432 px x supersampling
LEFT = ('#E3E0D8', '#CFCBC1')                       # parede neutra (gradiente leve)
RIGHT = ['#00A4B7', '#FFC600', '#FF198F']           # teal, amarelo, rosa da marca (site)
INK = '#18181B'

def vgrad(size, c1, c2):
    a = Image.new('RGB', (1, 2)); a.putpixel((0, 0), tuple(int(c1[i:i+2], 16) for i in (1, 3, 5))); a.putpixel((0, 1), tuple(int(c2[i:i+2], 16) for i in (1, 3, 5)))
    return a.resize(size, Image.BILINEAR)

def background():
    im = Image.new('RGB', (N, N))
    half = N // 2
    im.paste(vgrad((half, N), *LEFT), (0, 0))
    vis = int(N * 0.9167) - half            # largura visível da metade direita (zona segura de 72dp)
    bw = vis // 3
    for i, c in enumerate(RIGHT):           # faixas iguais na área visível; a última vai até a borda
        x0 = half + i * bw; x1 = N if i == 2 else x0 + bw
        im.paste(Image.new('RGB', (x1 - x0, N), c), (x0, 0))
    # luz suave diagonal, igual nos dois lados (a mesma luz sobre a parede antes e depois)
    light = Image.new('L', (N, N))
    d = ImageDraw.Draw(light)
    for y in range(N):
        d.line([(0, y), (N, y)], fill=int(40 * (1 - y / N)))
    white = Image.new('RGB', (N, N), 'white')
    return Image.composite(white, im, light.point(lambda v: v)).convert('RGB') if False else Image.blend(im, Image.composite(white, im, light), 0.55)

def foreground():
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    c = N // 2
    lw = int(N * 0.028)
    # sombra
    sh = Image.new('RGBA', (N, N), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.rectangle([c - lw // 2, 0, c + lw // 2, N], fill=(0, 0, 0, 90))
    r = int(N * 0.115)
    sd.ellipse([c - r, c - r + 6 * S, c + r, c + r + 6 * S], fill=(0, 0, 0, 110))
    sh = sh.filter(ImageFilter.GaussianBlur(5 * S)); im.alpha_composite(sh)
    d = ImageDraw.Draw(im)
    d.rectangle([c - lw // 2, 0, c + lw // 2, N], fill='white')
    d.ellipse([c - r, c - r, c + r, c + r], fill='white')
    a = r * 0.42; g = r * 0.12
    d.polygon([(c - g, c - a), (c - g - a, c), (c - g, c + a)], fill=INK)
    d.polygon([(c + g, c - a), (c + g + a, c), (c + g, c + a)], fill=INK)
    return im

def down(im, px): return im.resize((px, px), Image.LANCZOS)

bg, fg = background(), foreground()
DENS = {'ldpi': 0.75, 'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for dname, k in DENS.items():
    d = f'{RES}/mipmap-{dname}'; os.makedirs(d, exist_ok=True)
    ad = round(108 * k)
    down(bg, ad).convert('RGB').save(f'{d}/ic_launcher_background.png')
    down(fg, ad).save(f'{d}/ic_launcher_foreground.png')
    # legados (48dp): quadrado com cantos arredondados e redondo
    lp = round(48 * k)
    full = Image.alpha_composite(bg.convert('RGBA'), fg)
    crop = full.crop((int(N * 0.0833), int(N * 0.0833), int(N * 0.9167), int(N * 0.9167)))   # zona de 72dp
    big = crop.resize((lp * S, lp * S), Image.LANCZOS)
    m = Image.new('L', big.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, big.size[0] - 1, big.size[1] - 1], radius=int(big.size[0] * 0.22), fill=255)
    sq = Image.new('RGBA', big.size, (0, 0, 0, 0)); sq.paste(big, (0, 0), m); down(sq, lp).save(f'{d}/ic_launcher.png')
    m = Image.new('L', big.size, 0); ImageDraw.Draw(m).ellipse([0, 0, big.size[0] - 1, big.size[1] - 1], fill=255)
    rd = Image.new('RGBA', big.size, (0, 0, 0, 0)); rd.paste(big, (0, 0), m); down(rd, lp).save(f'{d}/ic_launcher_round.png')

for n in ('ic_launcher', 'ic_launcher_round'):
    open(f'{RES}/mipmap-anydpi-v26/{n}.xml', 'w').write('''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
''')
if os.path.exists(f'{RES}/values/ic_launcher_background.xml'): os.remove(f'{RES}/values/ic_launcher_background.xml')

# ---- Capacitor Android: mesmas camadas adaptativas ----
if os.path.isdir('android/app/src/main/res'):
    import shutil
    for dname in DENS:
        for n in ('ic_launcher_background.png', 'ic_launcher_foreground.png', 'ic_launcher.png', 'ic_launcher_round.png'):
            src = f'{RES}/mipmap-{dname}/{n}'
            os.makedirs(f'{CAP_RES}/mipmap-{dname}', exist_ok=True)
            shutil.copyfile(src, f'{CAP_RES}/mipmap-{dname}/{n}')
    os.makedirs(f'{CAP_RES}/mipmap-anydpi-v26', exist_ok=True)
    for n in ('ic_launcher.xml', 'ic_launcher_round.xml'):
        shutil.copyfile(f'{RES}/mipmap-anydpi-v26/{n}', f'{CAP_RES}/mipmap-anydpi-v26/{n}')

# ---- quadrado cheio (sem cantos arredondados, sem transparência): iOS, PWA maskable, apple-touch ----
square = Image.alpha_composite(bg.convert('RGBA'), fg).convert('RGB')
vis = square.crop((int(N * 0.0833), int(N * 0.0833), int(N * 0.9167), int(N * 0.9167)))      # zona de 72dp
def sq(px, src=vis): return src.resize((px, px), Image.LANCZOS)
os.makedirs(WEB_ICONS, exist_ok=True)
sq(180).save(f'{WEB_ICONS}/apple-touch-icon.png')
sq(512, square).save(f'{WEB_ICONS}/icon-maskable-512.png')             # maskable: conteúdo no centro, fundo até a borda
full = Image.alpha_composite(bg.convert('RGBA'), fg).crop((int(N * 0.0833), int(N * 0.0833), int(N * 0.9167), int(N * 0.9167)))
for px in (192, 512):
    big = full.resize((px * 2, px * 2), Image.LANCZOS)
    m = Image.new('L', big.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, big.size[0] - 1, big.size[1] - 1], radius=int(big.size[0] * 0.22), fill=255)
    o = Image.new('RGBA', big.size, (0, 0, 0, 0)); o.paste(big, (0, 0), m); down(o, px).save(f'{WEB_ICONS}/icon-{px}.png')
if os.path.isdir(IOS_ICONSET):
    sq(1024).save(f'{IOS_ICONSET}/AppIcon-512@2x.png')                 # iOS: 1024x1024, opaco, sem cantos (o sistema arredonda)

# versão 512 (loja / divulgação)
full = Image.alpha_composite(bg.convert('RGBA'), fg).crop((int(N * 0.0833), int(N * 0.0833), int(N * 0.9167), int(N * 0.9167)))
big = full.resize((512 * 2, 512 * 2), Image.LANCZOS)
m = Image.new('L', big.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, big.size[0] - 1, big.size[1] - 1], radius=int(big.size[0] * 0.22), fill=255)
o = Image.new('RGBA', big.size, (0, 0, 0, 0)); o.paste(big, (0, 0), m); down(o, 512).save('dist/icone-vivacril-teste-de-cor-512.png')
print('ok')
