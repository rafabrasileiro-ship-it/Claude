# Baixa texturas CC0 (Poly Haven e ambientCG) e monta os arquivos compactos que o jogo usa em src/main/assets/tex.
#   python arte/texturas.py [piso] [det] [ceu] [terra]
#
# piso_<estádio>.jpg: vermelho/verde = relevo (normal), azul = claro/escuro. As cores do chão ficam no código.
# det_<estádio>.jpg:  cada canal é um grão diferente em tons de cinza (0,5 = neutro) para paredes e arquibancadas.
# ceu_<estádio>.jpg:  metade de cima do céu, panorama equiretangular.

import io
import json
import os
import subprocess
import sys
import zipfile

import numpy as np
from PIL import Image, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '..', 'src', 'main', 'assets', 'tex')
CACHE = os.environ.get('CACHE_TEX', os.path.join(AQUI, '.cache'))


def baixa(url, nome):
    arq = os.path.join(CACHE, nome)
    if not os.path.exists(arq):
        os.makedirs(CACHE, exist_ok=True)
        subprocess.run(['curl', '-sfL', '--retry', '3', '-o', arq, url], check=True)
    return arq


def ph(id, mapa, res='1k'):
    """Poly Haven: mapa = 'Diffuse', 'nor_gl', 'AO', 'Displacement'..."""
    j = json.load(open(baixa('https://api.polyhaven.com/files/' + id, 'ph_' + id + '.json')))
    u = j[mapa][res]['jpg']['url']
    return Image.open(baixa(u, f'ph_{id}_{mapa}_{res}.jpg')).convert('RGB')


def acg(id, mapa, res='1K'):
    """ambientCG: mapa = 'Color', 'NormalGL', 'AmbientOcclusion', 'Displacement'..."""
    z = zipfile.ZipFile(baixa(f'https://ambientcg.com/get?file={id}_{res}-JPG.zip', f'acg_{id}_{res}.zip'))
    return Image.open(io.BytesIO(z.read(f'{id}_{res}-JPG_{mapa}.jpg'))).convert('RGB')


def cinza(im, tam):
    a = np.asarray(im.resize((tam, tam), Image.LANCZOS), 'f4') / 255
    return a @ np.array([.3, .59, .11], 'f4')


def borra_ciclico(a, r):
    b = np.tile(a, (3, 3)); n = a.shape[0]
    im = Image.fromarray(np.clip(b * 255, 0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(im, 'f4')[n:2 * n, n:2 * n] / 255


def neutro(a, passa_alta=0, forca=1.0):
    """Média 0,5 e contraste padronizado; tira manchas grandes se passa_alta > 0 (evita ver a repetição)."""
    if passa_alta:
        a = a - borra_ciclico(a, passa_alta) + a.mean()
    a = (a - a.mean()) / max(a.std(), 1e-4)
    return np.clip(.5 + a * .16 * forca, 0, 1)


def salva(canais, nome, q=84):
    im = Image.fromarray((np.stack(canais, 2) * 255).round().clip(0, 255).astype('u1'))
    os.makedirs(SAIDA, exist_ok=True)
    arq = os.path.join(SAIDA, nome)
    im.save(arq, quality=q, subsampling=0, optimize=True)
    print(nome, im.size, os.path.getsize(arq) // 1024, 'KB')


def piso(nome, cor, normal, tam=1024, passa_alta=60, forca=1.0, relevo=1.0, q=82):
    n = np.asarray(normal.resize((tam, tam), Image.LANCZOS), 'f4') / 255
    r, g = (.5 + (n[:, :, i] - n[:, :, i].mean()) * relevo for i in (0, 1))
    salva([np.clip(r, 0, 1), np.clip(g, 0, 1), neutro(cinza(cor, tam), passa_alta, forca)], f'piso_{nome}.jpg', q)


def detalhe(nome, *ims, tam=512, forca=(1, 1, 1)):
    salva([neutro(cinza(im, tam), 50, f) for im, f in zip(ims, forca)], f'det_{nome}.jpg', 82)


def ceu(nome, id, larg=2048, corte=.56, ganho=1.0):
    j = json.load(open(baixa('https://api.polyhaven.com/files/' + id, 'ph_' + id + '.json')))
    im = Image.open(baixa(j['tonemapped']['url'], f'ph_{id}_tm.jpg')).convert('RGB').resize((larg, larg // 2), Image.LANCZOS)
    im = im.crop((0, 0, larg, int(larg // 2 * corte)))
    arq = os.path.join(SAIDA, f'ceu_{nome}.jpg'); os.makedirs(SAIDA, exist_ok=True)
    im.save(arq, quality=80, optimize=True); print(arq.split('/')[-1], im.size, os.path.getsize(arq) // 1024, 'KB')


def terra(tam=512):
    """A Terra vista da Lua, com o Brasil de frente: foto da câmera EPIC (NASA/NOAA, domínio público), 20/12/2016."""
    im = Image.open(baixa('https://epic.gsfc.nasa.gov/archive/natural/2016/12/20/png/epic_1b_20161220162057.png', 'epic_terra.png')).convert('RGB')
    a = np.asarray(im, 'f4') / 255; m = a.max(2) > .06; ys, xs = np.where(m); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    im = im.crop((x0, y0, x1 + 1, y1 + 1)).resize((tam, tam), Image.LANCZOS); a = np.asarray(im, 'f4') / 255
    c = a.mean(2, keepdims=True); a = np.clip((c + (a - c) * 1.55 - .06) * 1.28, 0, 1) ** .95                      # mais cor e contraste
    arq = os.path.join(SAIDA, 'ceu_lua.jpg'); Image.fromarray((a * 255).astype('u1')).save(arq, quality=86, optimize=True); print('ceu_lua.jpg', tam, os.path.getsize(arq) // 1024, 'KB')


if __name__ == '__main__':
    q = sys.argv[1:] or ['piso', 'det', 'ceu']
    if 'piso' in q:
        piso('coliseu', ph('sandy_gravel', 'Diffuse'), ph('sandy_gravel', 'nor_gl'), relevo=1.3)
        piso('maracana', acg('Grass005', 'Color'), acg('Grass005', 'NormalGL'), q=74)
        piso('toquio', acg('Concrete034', 'Color'), acg('Concrete034', 'NormalGL'), tam=512, relevo=.8)
        piso('antartida', acg('Ice003', 'Color'), acg('Ice003', 'NormalGL'), passa_alta=0)
        piso('lua', ph('moon_meteor_01', 'Diffuse'), ph('moon_meteor_01', 'nor_gl'), relevo=1.2)
    if 'det' in q:
        detalhe('coliseu', ph('large_sandstone_blocks_01', 'Diffuse'), acg('Marble012', 'Color'), ph('medieval_blocks_02', 'Diffuse'))
        detalhe('maracana', acg('Concrete034', 'Color'), ph('concrete_panels', 'Diffuse'), acg('Fabric030', 'Color'))
        detalhe('toquio', acg('Concrete034', 'Color'), ph('concrete_panels', 'Diffuse'), acg('Fabric030', 'Color'))
        detalhe('antartida', ph('snow_02', 'Diffuse'), acg('Ice001', 'Color'), acg('Snow013', 'Color'))
        detalhe('lua', ph('moon_01', 'Diffuse'), ph('moon_macro_01', 'Diffuse'), acg('Concrete034', 'Color'))
    if 'terra' in q:
        terra()
    if 'ceu' in q:
        ceu('coliseu', 'kloppenheim_06_puresky')
        ceu('maracana', 'kloofendal_48d_partly_cloudy_puresky')
        terra()
