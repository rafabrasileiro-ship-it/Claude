#!/usr/bin/env python3
# Formato dos modelos do jogo: um .json com a descrição das peças (igual à do glTF) e os vetores comprimidos (gzip) em base64.
#   python arte/empacota.py modelo.glb [...]      converte arquivos .glb feitos por kit.Glb para .json, na mesma pasta
#
# É texto porque nem todo servidor de páginas aceita .glb. Para comprimir bem, cada vetor vai arrumado antes do gzip:
# primeiro todos os primeiros bytes, depois todos os segundos... e, no lugar de cada valor, só a diferença para o vizinho.
# Quem desfaz isso é js/modelo.js.
import base64
import gzip
import json
import struct
import sys

import numpy as np

INDICE = 34963          # bufferView.target de uma lista de índices


def arruma(b, passo, indice):
    if indice:
        t = {2: '<i2', 4: '<i4'}[passo]; q = np.frombuffer(b, t); d = q - np.concatenate([[0], q[:-1]]).astype(t)   # dá a volta sem perder nada
        return ((d << 1) ^ (d >> (8 * passo - 1))).astype(t).view('u1').reshape(-1, passo).T.tobytes()              # negativos pequenos viram números pequenos
    a = np.frombuffer(b, 'u1').reshape(-1, passo).T
    return np.concatenate([a[:, :1], a[:, 1:] - a[:, :-1]], 1).tobytes()


def empacota(g, dados):
    """g: descrição glTF; dados: bytes do buffer. Devolve o texto do .json."""
    tam = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}; itens = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}; partes = []
    for a in g['accessors']:
        v = g['bufferViews'][a['bufferView']]; o = v['byteOffset']
        partes.append(arruma(dados[o:o + v['byteLength']], v.get('byteStride') or tam[a['componentType']] * itens[a['type']], v.get('target') == INDICE))
    return json.dumps({**g, 'gz': 1, 'dados': base64.b64encode(gzip.compress(b''.join(partes), 9, mtime=0)).decode()}, separators=(',', ':'))


if __name__ == '__main__':
    for arq in sys.argv[1:]:
        b = open(arq, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]
        open(arq[:-4] + '.json', 'w').write(empacota(json.loads(b[20:20 + n]), b[28 + n:]))
