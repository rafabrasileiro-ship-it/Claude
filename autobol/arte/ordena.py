#!/usr/bin/env python3
# Muda a ordem dos triângulos dos carros: primeiro o que se vê de fora (lataria), por último o que fica escondido (forro, assoalho, cofre).
#   python arte/ordena.py modelo.json [...]
#
# O desenho fica igual. A diferença é que a placa de vídeo descarta sem pintar o que já está atrás de alguma coisa, então menos pontos são
# pintados duas ou três vezes. carros.py e mafia.py chamam isto sozinhos no fim.
import base64
import gzip
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from empacota import INDICE, empacota                        # noqa: E402

TAM = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}; ITENS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
# de onde o carro costuma ser visto: giro em volta dele (0 = de trás), altura da câmera em graus e quanto essa vista conta
VISTAS = [(0, 12, 3), (0, 24, 3), (30, 14, 2), (-30, 14, 2), (62, 12, 1.5), (-62, 12, 1.5), (90, 10, 1), (-90, 10, 1), (135, 12, 1), (-135, 12, 1), (180, 12, 1)]


def desarruma(g):
    """O contrário de empacota.empacota: devolve os bytes do buffer."""
    cru = np.frombuffer(gzip.decompress(base64.b64decode(g['dados'])), 'u1'); buf = np.zeros(g['buffers'][0]['byteLength'], 'u1'); p = 0
    for a in g['accessors']:
        v = g['bufferViews'][a['bufferView']]; s = v.get('byteStride') or TAM[a['componentType']] * ITENS[a['type']]; n = v['byteLength'] // s; b = cru[p:p + n * s].reshape(s, n); o = v['byteOffset']; p += n * s
        if v.get('target') == INDICE:
            t = {2: '<u2', 4: '<u4'}[s]; z = b.T.copy().view(t).reshape(-1); d = (z >> 1) ^ (0 - (z & 1)).astype(t); buf[o:o + n * s] = np.cumsum(d, dtype=t).view('u1')
        else:
            buf[o:o + n * s] = np.cumsum(b, 1, dtype='u1').T.reshape(-1)
    return buf


def grupos(T, N):
    """Pedaços de até 64 triângulos seguidos que se encostam e olham mais ou menos para o mesmo lado."""
    dono = np.empty(len(T), 'i4'); g = -1; n = 0; vistos = set(); soma = np.zeros(3)
    for i, (t, q) in enumerate(zip(T.tolist(), N)):
        encosta = t[0] in vistos or t[1] in vistos or t[2] in vistos
        if g < 0 or n >= 64 or (n >= 4 and not encosta) or (n >= 8 and q @ soma < .3 * math.sqrt(soma @ soma)):
            g += 1; n = 0; vistos = set(); soma = np.zeros(3)
        dono[i] = g; n += 1; vistos.update(t); soma += q
    return dono, g + 1


def ordem(P, T, semente=7):
    """Nova ordem dos triângulos. P em metros."""
    rng = np.random.default_rng(semente); a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1) / 2; n /= np.maximum(area[:, None] * 2, 1e-12)
    dono, G = grupos(T, n); lado = max(np.ptp(P, 0).max(), .1); px = lado / 190; q = np.maximum(1, np.ceil(area / (px * px) * 7)).astype(int); t = np.repeat(np.arange(len(T)), q); peso = (area / q)[t]
    u, v = rng.random(len(t)), rng.random(len(t)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; S = a[t] + (b - a)[t] * u[:, None] + (c - a)[t] * v[:, None]; meio = (P.max(0) + P.min(0)) / 2; pinta, ve = np.zeros(G), np.zeros(G)
    for giro, alto, conta in VISTAS:
        h, e = math.radians(giro), math.radians(alto); olho = meio + np.array([math.sin(h) * math.cos(e), math.sin(e), -math.cos(h) * math.cos(e)]) * lado * 2.1; fr = meio - olho; fr /= np.linalg.norm(fr)
        di = np.cross(fr, [0, 1, 0]); di /= np.linalg.norm(di); ci = np.cross(di, fr); d = S - olho; z = d @ fr; k = np.einsum('ij,ij->i', n[t], d) < 0; esc = lado * 2.1 / px          # só o lado de fora de cada face é pintado
        X = np.floor(d @ di / z * esc).astype(int) + 512; Y = np.floor(d @ ci / z * esc).astype(int) + 512; k &= (X >= 0) & (X < 1024) & (Y >= 0) & (Y < 1024); w = Y[k] * 1024 + X[k]; zz = z[k]; fundo = np.full(1 << 20, 1e9); np.minimum.at(fundo, w, zz)
        perto = zz < fundo[w] + px * 1.6; r = conta * peso[k] * np.abs(np.einsum('ij,ij->i', n[t[k]], d[k])) / zz ** 3; pinta += np.bincount(dono[t[k]], r, G); ve += np.bincount(dono[t[k]], r * perto, G)
    razao = np.where(pinta > 0, ve / np.maximum(pinta, 1e-12), 0); faixa = np.digitize(-razao, [-.62, -.36, -.16, -.03]); return np.argsort(faixa[dono], kind='stable'), razao, dono


def arquivo(arq, serve=lambda nome: '_vidro' not in nome):
    """Reordena todas as malhas do arquivo, no lugar."""
    g = json.load(open(arq)); buf = desarruma(g); antes = os.path.getsize(arq); n = 0
    for no in g['nodes']:
        p = g['meshes'][no['mesh']]['primitives'][0]
        if not serve(no['name']) or 'indices' not in p:
            continue
        a, i = g['accessors'][p['attributes']['POSITION']], g['accessors'][p['indices']]; v, w = g['bufferViews'][a['bufferView']], g['bufferViews'][i['bufferView']]
        P = buf[v['byteOffset']:v['byteOffset'] + v['byteLength']].view('<i2').reshape(a['count'], -1)[:, :3] / 32767 * no['scale'][0]; I = buf[w['byteOffset']:w['byteOffset'] + w['byteLength']].view({5123: '<u2', 5125: '<u4'}[i['componentType']]); T = I.reshape(-1, 3).astype('i8')
        if len(T) < 200:
            continue
        I[:] = T[ordem(P, T)[0]].reshape(-1); n += 1
    g.pop('dados'); g.pop('gz', None); open(arq, 'w').write(empacota(g, buf.tobytes())); print(f'{os.path.basename(arq)}: {n} malhas em outra ordem, {antes // 1024} -> {os.path.getsize(arq) // 1024} KB', flush=True)


if __name__ == '__main__':
    for x in sys.argv[1:]:
        arquivo(x)
