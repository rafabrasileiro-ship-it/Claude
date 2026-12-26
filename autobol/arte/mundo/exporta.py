# Junta tudo o que os outros scripts geraram e grava os arquivos que o jogo lê em assets/mundo.
# Cada .json tem uma lista de vetores comprimidos (gzip + base64); quem abre é js/pacote.js.
from solo import *  # noqa
from malha import CAMADAS, IND
import base64, gzip, json

DEST = os.path.join(SAIDA, 'mundo'); os.makedirs(DEST, exist_ok=True)


class Pacote:
    """Vetores inteiros, um componente de cada vez, só com a diferença para o vizinho e os bytes separados: comprime bem melhor."""

    def __init__(self):
        self.v, self.b = [], []

    def add(self, nome, a, esc=1.0, bits=16, grade=False, sem_delta=False):
        a = np.asarray(a); a = a.reshape(len(a), -1) if not grade else a; q = np.round(a / esc).astype('i8'); info = dict(n=nome, c=q.shape[1], q=len(q), b=bits, e=esc)
        if grade:
            r = q.copy(); r[1:] -= q[:-1]; r[:, 1:] -= r[:, :-1].copy(); d = r.ravel(); info['g'] = 1
        else:
            d = q.T.ravel() if sem_delta else np.concatenate([np.diff(q[:, k], prepend=0) for k in range(q.shape[1])]) if len(q) else np.zeros(0, 'i8'); info['s'] = 1 if sem_delta else 0
        z = np.where(d >= 0, d * 2, -d * 2 - 1); assert len(z) == 0 or z.max() < 2 ** bits, (nome, z.max(), bits); z = z.astype({8: '<u1', 16: '<u2', 32: '<u4'}[bits]); self.v.append(info); self.b.append(z.view('u1').reshape(-1, bits // 8).T.tobytes()); return self

    def salva(self, nome, **extra):
        t = json.dumps(dict(extra, v=self.v, dados=base64.b64encode(gzip.compress(b''.join(self.b), 9, mtime=0)).decode()), separators=(',', ':'), ensure_ascii=False); arq = os.path.join(DEST, nome); open(arq, 'w').write(t); print(f'{nome:24s} {len(t) // 1024:5d} KB'); return self


def ar(v, n=2):
    return [round(float(x), n) for x in v]


def relevo_():
    h = np.asarray(so['H'], 'f8'); w = np.clip((-h - 1) / 2.5, 0, 1); h = h * (1 - w) + np.minimum(nd.gaussian_filter(np.minimum(h, 1), 5), -.9) * w      # fundo do mar sem degraus: a cor da água segue a profundidade
    from solo import desdobra as _des
    u, v = _des(np.round(h / .02) * .02); Pacote().add('h', h, .02, 16, grade=True).add('u', u, .1, 16, grade=True).add('v', v, .1, 16, grade=True).salva('relevo.json', n=1025, lado=3200)      # u, v: a foto do chão desdobrada nos barrancos


def estradas_():
    p = Pacote(); L = []; P, Y = [], []
    from terreno import ordem
    for n in ordem(E):
        e = E[n]; L.append(dict(n=n, q=len(e['P']), hw=e['hw'], t=e['tipo'], f=int(e['fecha']), c=e['cidade'] or 0)); P.append(e['P']); Y.append(np.stack([e['ye'], e['y'], e['yd'], (e['ponte'] if 'ponte' in e else np.zeros(len(e['P']), bool)).astype(float)], 1))
    p.add('p', np.concatenate(P), .02, 32).add('y', np.concatenate(Y), .01, 32).salva('estradas.json', e=L)


def cidade_(nome):
    c = C[nome]; lz = luz['xy'][nome]; W, H1 = luz['meta']['parede']; Wc, Hc = luz['meta']['chao']; p = Pacote(); grupos = {}; o = np.array([(c['area'][0] + c['area'][2]) / 2, 0, (c['area'][1] + c['area'][3]) / 2]) if c['area'] and nome != 'campo' else np.zeros(3)
    xy = np.array(lz, 'f8')
    for g, G in c['G'].items():
        if not G['n']:
            continue
        ca, st = G['ca'], np.clip(G['st'], 0, 1); eh = (ca == 0) & (nome != 'campo'); q = xy[ca]; u = (q[:, 0] + st[:, 0] * (q[:, 2] - 1) + .5) / np.where(eh, Wc, W); v = (q[:, 1] + st[:, 1] * (q[:, 3] - 1) + .5) / np.where(eh, Hc, H1); pos = G['pos'] - o; uv = np.asarray(G['uv'], 'f8').copy(); partes = {'': ~eh} if g != 'muro' or nome == 'campo' else {'': ~eh, '_chao': eh}
        for suf, m in partes.items():
            if not m.any():
                continue
            novo = np.full(len(m), -1); novo[m] = np.arange(m.sum()); idx, faixas = [], []; tot = 0; P = pos[m]
            for pr in range(3):
                t = G['idx'][pr]; t = t[m[t[:, 0]]] if len(t) else t
                if not len(t):
                    continue
                ordem_ = np.argsort(t[:, 3], kind='stable'); t = t[ordem_]
                for b in np.unique(t[:, 3]):
                    f = novo[t[t[:, 3] == b, :3]]; V = P[f.ravel()]; c0, c1 = V.min(0), V.max(0); ce = (c0 + c1) / 2; faixas.append([pr, int(b), tot, f.size] + ar(ce, 1) + [round(float(np.linalg.norm(V - ce, axis=1).max()), 1)]); idx.append(f.ravel()); tot += f.size
            n = g + suf; cor_ = np.clip(np.asarray(G['cor'], 'f8')[m], 0, 1.3) / 1.3 * 255; cam = G['cam'][m]; UV = uv[m]
            if g == 'muro':                                          # a textura repete: tira a parte inteira de cada pedaço (carta) para sobrar precisão
                k = ca[m]; base_ = np.full((ca.max() + 1, 2), 1e9); np.minimum.at(base_, k, np.floor(UV)); UV = UV - base_[k] if suf == '' else UV - np.floor(UV.min(0))
            p.add(n + '_p', P, .004, 32).add(n + '_uv', UV, 1 / 512 if g == 'muro' else 1 / 8192, 32).add(n + '_st', np.stack([u, v], 1)[m], 1 / 65535, 32).add(n + '_c', np.concatenate([cor_, cam[:, None]], 1), 1, 16).add(n + '_i', np.concatenate(idx), 1, 32); grupos[n] = faixas
    b = np.array(c['batidas'], 'f8').reshape(-1, 8); p.add('b', b[:, [0, 1, 4, 5, 6, 7]], .02, 32).add('ba', np.arctan2(b[:, 3], b[:, 2]), .001, 16); ex = dict(o=ar(o), g=grupos, luzes=[ar(l) for l in c['luzes']])
    if c['area'] and nome != 'campo':                                # chão para a física: altura lisa + mapa de rua (1) e calçada (2)
        a = c['area']; d = .5; w, h = int((a[2] - a[0]) / d), int((a[3] - a[1]) / d); im = Image.new('L', (w, h), 0); dw = ImageDraw.Draw(im); f = lambda q: [((x - a[0]) / d, (z - a[1]) / d) for x, z in q]
        for pol, v in [(x, 2) for x in c['pracas']] + [(c['pav'], 2), (c['rua'], 1)]:
            for q in getattr(pol, 'geoms', [pol]):
                if q.geom_type == 'Polygon' and not q.is_empty:
                    m = Image.new('L', (w, h), 0); dm = ImageDraw.Draw(m); dm.polygon(f(q.exterior.coords), fill=1)
                    for i in q.interiors:
                        dm.polygon(f(i.coords), fill=0)
                    im.paste(v, mask=Image.fromarray(np.asarray(m) * 255))
        j0, j1, i0, i1 = int((a[0] + 1600) // PASSO), int((a[2] + 1600) // PASSO) + 2, int((a[1] + 1600) // PASSO), int((a[3] + 1600) // PASSO) + 2; p.add('piso', np.asarray(im).astype('i8'), 1, 8, grade=True).add('t', so['T'][i0:i1, j0:j1], .01, 16, grade=True); ex.update(piso=[a[0], a[1], d, w, h], t=[i0, j0])
    p.salva(f'cidade_{nome}.json', **ex)


def verde_():
    p = Pacote(); q = {}; mo = {}
    for t in TIPOS:
        L = [a for a in so['plantas'] if a[0] == t]; L.sort(key=lambda a: (int((a[2] + 1600) // 100), int((a[1] + 1600) // 100))); p.add('a_' + t, np.array([[a[1], a[2]] for a in L]), .05, 32).add('s_' + t, np.array([[a[3] * 100, (a[4] % 6.28318) * 40.5] for a in L]), 1, 16); q[t] = [RAIO[t], ALTURA[t]]
    for t, m in P3['P'].items():                                     # modelos de arvores.py: malha de perto e o lugar do retrato
        p.add('m_' + t + '_p', m['pos'], .002, 32).add('m_' + t + '_uv', m['uv'], 1 / 4096, 16).add('m_' + t + '_n', m['nor'], 1 / 127, 16).add('m_' + t + '_l', np.stack([m['sol'], m['ceu'], m['tronco']], 1), 1 / 255, 16).add('m_' + t + '_i', m['idx'], 1, 16); mo[t] = dict(d=list(m['dim']), q=m['quadro'], t=m['tinta'], f=m['folha'], c=m['casca'])
    for k, n in ((VINHA, 'vinha'), (GIRASSOL, 'girassol')):
        L = so['fila'][k]; L.sort(key=lambda a: (int((a[1] + 1600) // 50), int((a[0] + 1600) // 50))); p.add('f_' + n, np.array([[a[0], a[1]] for a in L]), .05, 32).add('g_' + n, np.array([a[2] % math.pi for a in L]), math.pi / 255, 16)
    L = sorted(so['rochas'], key=lambda a: (int((a[1] + 1600) // 100), int((a[0] + 1600) // 100))); p.add('rocha', np.array(L), .02, 32)
    for k, m in enumerate(pickle.load(open(os.path.join(TRAB, 'pedras.pkl'), 'rb'))):      # malhas de pedras.py
        p.add(f'r_{k}_p', m['p'], .001, 32).add(f'r_{k}_uv', m['uv'], 1 / 4096, 16).add(f'r_{k}_i', m['i'], 1, 16)
    p.salva('verde.json', tipos=q, modelos=mo)


def lugares_():
    x = C['campo']['extra']; s = []
    for c in C.values():
        s += [[t] + ar((a, y, z, g)) + [k] for t, a, y, z, g, k in c['soltos']]
    s += [['feno', *ar((a, float(le(so['H'], a, z)), z, g)), '#ffffff'] for t, a, z, g in so['soltos']]; s += [['paracarro', *ar(q), '#ffffff'] for q in x['paracarros']]
    d = dict(soltos=s, fazendas=[dict(n=f[0], c=ar(f[1], 1), a=ar(f[2], 1), e=ar(f[3], 1), r=f[4], i=int(f[5])) for f in x['fazendas']], pontos={k: ar(v, 1) for k, v in x['pontos'].items()}, abadia=ar(x['abadia'], 1), telegrafo=[[ar(q) for q in l] for l in x['telegrafo']], portoes=[ar(q, 1) for q in C['vecchia'].get('portoes') or []], pier=C['conca']['pier'], camadas=list(CAMADAS), rio=[ar(q, 1) + [round(float(a), 2), round(float(w), 1)] for q, a, w in zip(info['rio'][::3], le_varios(info['agua'], info['rio'][::3]), le_varios(info['larg'], info['rio'][::3]))])
    t = json.dumps(d, separators=(',', ':'), ensure_ascii=False); open(os.path.join(DEST, 'lugares.json'), 'w').write(t); print('lugares.json', len(t) // 1024, 'KB', len(s), 'soltos')


def imagens():
    for a, n, q in (('chao.png', 'chao', 80), ('luz_terra.png', 'luz_terra', 82), ('luz_chao.png', 'luz_chao', 84), ('luz_parede.png', 'luz_parede', 86)):
        im = Image.open(os.path.join(TRAB, a)).convert('RGB'); im.save(os.path.join(DEST, n + '.webp'), quality=q, method=5); print(n, im.size, os.path.getsize(os.path.join(DEST, n + '.webp')) // 1024, 'KB')
    w = np.load(os.path.join(TRAB, 'mistura.npy')); im = Image.fromarray(w[..., 1:]).resize((1024, 1024), Image.BOX); im.save(os.path.join(DEST, 'mistura.webp'), quality=84, method=5); print('mistura', os.path.getsize(os.path.join(DEST, 'mistura.webp')) // 1024, 'KB')


if __name__ == '__main__':
    H, E, info = pickle.load(open(os.path.join(TRAB, 'terreno.pkl'), 'rb')); so = pickle.load(open(os.path.join(TRAB, 'solo.pkl'), 'rb')); C = {}; quais = sys.argv[1:] or ['relevo', 'estradas', 'cidades', 'verde', 'lugares', 'imagens']
    for f in sorted(glob.glob(os.path.join(TRAB, 'c_*.pkl'))):
        d = pickle.load(open(f, 'rb')); C[d['nome']] = d
    if 'cidades' in quais:
        luz = pickle.load(open(os.path.join(TRAB, 'luz.pkl'), 'rb'))
        for n in C:
            cidade_(n)
    if 'verde' in quais:
        P3 = pickle.load(open(os.path.join(TRAB, 'plantas3d.pkl'), 'rb')); verde_()
    for n, f in (('relevo', relevo_), ('estradas', estradas_), ('lugares', lugares_), ('imagens', imagens)):
        if n in quais:
            f()
