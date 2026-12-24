# Kit dos estádios: arquibancadas e paredes varridas pelo contorno do campo, módulos (arcos, colunas...) dobrados
# na mesma curva, luz do sol e do céu assada com o Cycles e exportação para o jogo.
#
# Contorno: retângulo de cantos redondos (W, L, rc) do campo. Todo ponto do estádio é (s, d, y):
#   s = distância andada em volta do campo (0 = meio do fundo, z = -L, indo para a direita), d = quanto para fora, y = altura.
# Módulos são modelados com x ao longo do contorno, y para cima e z apontando para o campo.

import time

from kit import *  # noqa
import kit

# material -> (canal de detalhe 0..2 ou -1, força do detalhe, brilho/reflexo 0..1)
DETALHE = {}


def mat(nome, cor, det=-1, forca=0.5, emi=0.0, brilho=0.0, rug=0.8):
    material(nome, cor, 0.0, rug, emi, 0.0)
    DETALHE[nome] = (det, forca, brilho)
    return nome


class Contorno:
    def __init__(self, W, L, rc):
        self.W, self.L, self.rc = W, L, rc

    def total(self, d=0.0):
        return 4 * (self.W - self.rc) + 4 * (self.L - self.rc) + 2 * PI * (self.rc + d)

    def ponto(self, s, d, ref=0.0):
        """s medido na distância ref; devolve x, z e a normal para fora (nx, nz). Aceita vetores."""
        s, d = np.broadcast_arrays(np.asarray(s, 'f8'), np.asarray(d, 'f8'))
        a, b, r = self.W - self.rc, self.L - self.rc, self.rc + ref
        q = PI / 2 * r
        T = 4 * a + 4 * b + 4 * q
        s = np.mod(s + a, T)                     # começa na ponta esquerda da reta do fundo
        lim = np.cumsum([0, 2 * a, q, 2 * b, q, 2 * a, q, 2 * b, q])
        x, z, nx, nz = (np.zeros(s.shape) for _ in range(4))
        retas = {0: ((-a, -self.L), (1, 0)), 2: ((self.W, -b), (0, 1)), 4: ((a, self.L), (-1, 0)), 6: ((-self.W, b), (0, -1))}
        cantos = {1: (a, -b, -PI / 2), 3: (a, b, 0), 5: (-a, b, PI / 2), 7: (-a, -b, PI)}
        for k in range(8):
            m = (s >= lim[k]) & ((s < lim[k + 1]) if k < 7 else True)
            if not m.any():
                continue
            u = s[m] - lim[k]
            if k % 2 == 0:
                (x0, z0), (tx, tz) = retas[k]
                n = (tz, -tx)
                x[m] = x0 + tx * u + n[0] * d[m]; z[m] = z0 + tz * u + n[1] * d[m]
                nx[m], nz[m] = n
            else:
                cx, cz, a0 = cantos[k]
                t = a0 + u / r
                nx[m] = np.cos(t); nz[m] = np.sin(t)
                x[m] = cx + nx[m] * (self.rc + d[m]); z[m] = cz + nz[m] * (self.rc + d[m])
        return x, z, nx, nz

    def escala(self, s, d):
        """Quanto um metro na borda do campo cresce na distância d (só cresce nas curvas)."""
        _, _, nx, nz = self.ponto(s, 0.0)
        return 1.0 if max(abs(float(nx)), abs(float(nz))) > 1 - 1e-9 else (self.rc + d) / self.rc

    def cortes(self, ref=0.0, passo_reta=4.0, passo_canto=3.0, s0=None, s1=None):
        """Pontos s bons para varrer: divide retas e cantos por igual."""
        a, b, r = self.W - self.rc, self.L - self.rc, self.rc + ref
        q = PI / 2 * r
        trechos = [2 * a, q, 2 * b, q, 2 * a, q, 2 * b, q]
        s, pts = -a, []
        for k, t in enumerate(trechos):
            n = max(1, int(round(t / (passo_reta if k % 2 == 0 else passo_canto))))
            pts += [s + t * i / n for i in range(n)]
            s += t
        pts.append(s)
        if s0 is None:
            return np.array(pts)
        T = self.total(ref)
        todos = sorted({round(p + k * T, 6) for p in pts for k in (-1, 0, 1) if s0 + .05 < p + k * T < s1 - .05})
        return np.array([s0] + todos + [s1])


class Acervo:
    """Junta triângulos soltos: posição, normal, uv (metros) e material."""

    def __init__(self):
        self.p, self.n, self.u, self.m = [], [], [], []
        self.nomes = []

    def _id(self, nome):
        if nome not in MATERIAIS:
            raise KeyError(nome)
        if nome not in self.nomes:
            self.nomes.append(nome)
        return self.nomes.index(nome)

    def solto(self, p, n, u, nome):
        p = np.asarray(p, 'f4').reshape(-1, 3)
        self.p.append(p); self.n.append(np.asarray(n, 'f4').reshape(-1, 3)); self.u.append(np.asarray(u, 'f4').reshape(-1, 2))
        self.m.append(np.full(len(p), self._id(nome), 'i4') if isinstance(nome, str) else np.array([self._id(x) for x in nome], 'i4'))

    def grade(self, P, N, U, nome, fecha=False):
        """P, N: (i, j, 3); U: (i, j, 2). Vira triângulos, com a frente para o lado de N.
        nome: um material, ou uma matriz (i, j) de nomes, um por vértice (as cores se misturam na passagem)."""
        a, b, c, d = (slice(None, -1), slice(None, -1)), (slice(1, None), slice(None, -1)), (slice(1, None), slice(1, None)), (slice(None, -1), slice(1, None))
        def quad(X):
            return np.stack([X[a], X[b], X[c], X[a], X[c], X[d]], 2).reshape(-1, X.shape[-1])
        p, n, u = quad(P), quad(N), quad(U)
        por_vertice = not isinstance(nome, str)
        if por_vertice:
            M = np.array([[self._id(x) for x in linha] for linha in nome], 'i4')[..., None]; m = quad(M)
        t = p.reshape(-1, 3, 3)
        g = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        inv = np.einsum('ij,ij->i', g, n.reshape(-1, 3, 3).sum(1)) < 0
        for X in (p, n, u) + ((m,) if por_vertice else ()):
            Y = X.reshape(-1, 3, X.shape[-1]); Y[inv] = Y[inv][:, ::-1]
        bom = np.linalg.norm(g, axis=1) > 1e-7
        k = np.repeat(bom, 3)
        self.solto(p[k], n[k], u[k], [self.nomes[i] for i in m[k][:, 0]] if por_vertice else nome)

    def objetos(self, obs, uvesc=1.0):
        """Peças do kit (objetos do Blender), com uv por projeção em caixa."""
        d = colhe(obs)
        self.solto(d['p'], d['n'], d['u'] * uvesc, d['m'])
        for o in obs:
            bpy.data.objects.remove(o)

    def modulo(self, d, cont, s, dist, ref=None, y=0.0, esc=1.0, espelha=False, dobra=True, uvs=True):
        """Instala um módulo (dicionário de colhe()) no contorno, dobrado na curva."""
        p, n, u = d['p'] * esc, d['n'].copy(), d['u']
        aperta = 1.0
        if ref is None:                          # s medido na borda do campo: na curva a largura do módulo continua a mesma
            ref, aperta = 0.0, cont.escala(s, dist)
        if espelha:
            p = p * (-1, 1, 1); n = n * (-1, 1, 1)
        if dobra:
            x, z, nx, nz = cont.ponto(s + p[:, 0] / aperta, dist - p[:, 2], ref)
        else:
            x0, z0, nx, nz = (float(v) for v in cont.ponto(s, dist, ref))
            tx, tz = -nz, nx
            x, z = x0 + tx * p[:, 0] - nx * p[:, 2], z0 + tz * p[:, 0] - nz * p[:, 2]
        tx, tz = -nz, nx
        q = np.stack([x, p[:, 1] + y, z], 1)
        m = np.stack([tx * n[:, 0] - nx * n[:, 2], n[:, 1], tz * n[:, 0] - nz * n[:, 2]], 1)
        if uvs and dobra:
            u = u + np.array([(s % 64), y]) * (np.abs(n[:, 1:2]) < .7)
        if espelha:
            q = q.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3); m = m.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3)
            u = u.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2); mm = [d['m'][i] for i in range(0, len(d['m']))]
            self.solto(q, m, u, mm)
        else:
            self.solto(q, m, u, d['m'])

    def poe(self, d, pos=(0, 0, 0), giro_y=0.0, esc=1.0):
        """Instala um módulo solto no mundo."""
        c, s = math.cos(giro_y), math.sin(giro_y)
        R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
        e = np.asarray(esc, 'f4')
        n = d['n'] / e; n = n / np.maximum(1e-6, np.linalg.norm(n, axis=1, keepdims=True))
        self.solto((d['p'] * e) @ R.T + np.asarray(pos), n @ R.T, d['u'] * float(np.mean(e)), d['m'])

    def varre(self, cont, perfil, mats, s=None, ref=0.0, passo=(4.0, 3.0), sub=0.0, liso=False, faixa=None):
        """Varre um perfil [(d, y), ...] pelo contorno. Anda de dentro para fora/para cima: a frente olha para o campo e para o céu."""
        per = [tuple(q) for q in perfil]
        mats = [mats] * (len(per) - 1) if isinstance(mats, str) else mats
        s = cont.cortes(ref, *passo) if s is None else np.asarray(s, 'f8')
        if faixa is not None:
            s = cont.cortes(ref, *passo, *faixa)
        v0 = 0.0
        for (d0, y0), (d1, y1), nome in zip(per[:-1], per[1:], mats):
            comp = math.hypot(d1 - d0, y1 - y0)
            if nome is None or comp < 1e-6:
                v0 += comp
                continue
            k = max(1, int(math.ceil(comp / sub))) if sub else 1
            t = np.linspace(0, 1, k + 1)
            D, Y = d0 + (d1 - d0) * t, y0 + (y1 - y0) * t
            S, DD = np.meshgrid(s, D, indexing='ij'); YY = np.broadcast_to(Y, S.shape)
            x, z, nx, nz = cont.ponto(S, DD, ref)
            nd, ny = -(y1 - y0) / comp, (d1 - d0) / comp
            self.grade(np.stack([x, YY, z], -1), np.stack([nx * nd, np.full(S.shape, ny), nz * nd], -1),
                       np.stack([S, v0 + t[None, :] * comp + np.zeros(S.shape)], -1), nome)
            v0 += comp

    def fim(self):
        d = dict(p=np.concatenate(self.p), n=np.concatenate(self.n), u=np.concatenate(self.u), m=np.concatenate(self.m))
        chave = np.concatenate([np.round(d['p'], 3), np.round(d['n'], 1), np.round(d['u'], 2), d['m'][:, None].astype('f4')], 1)
        _, prim, inv = np.unique(chave, axis=0, return_index=True, return_inverse=True)
        t = inv.reshape(-1, 3)
        t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        r = {k: v[prim] for k, v in d.items()}
        r['i'] = t.astype('u4')
        # ordem dos triângulos ao redor do campo: ajuda a placa de vídeo do celular
        c = r['p'][t].mean(1)
        r['i'] = r['i'][np.argsort(np.round(np.arctan2(c[:, 0], c[:, 2]), 1), kind='stable')]
        r['nomes'] = self.nomes
        return r


def uv_caixa(p, n):
    a = np.abs(n)
    u = np.where((a[:, 1] > .7)[:, None], p[:, [0, 2]], np.where((a[:, 0] > a[:, 2])[:, None], p[:, [2, 1]], p[:, [0, 1]]))
    return u.astype('f4')


def colhe(obs):
    """Objetos do kit -> módulo (triângulos soltos com material por nome)."""
    P, N, M = [], [], []
    for ob in obs:
        d = coleta([ob])
        P.append(d['pos']); N.append(d['nor'])
        me = ob.data
        nt = len(me.loop_triangles)
        tm = np.empty(nt, 'i'); me.loop_triangles.foreach_get('material_index', tm)
        nomes = [m.name for m in me.materials]
        M += [nomes[i] for i in np.repeat(tm, 3)]
    p, n = np.concatenate(P), np.concatenate(N)
    return dict(p=p, n=n, u=uv_caixa(p, n), m=M)


def junta(*ds):
    return dict(p=np.concatenate([d['p'] for d in ds]), n=np.concatenate([d['n'] for d in ds]), u=np.concatenate([d['u'] for d in ds]), m=sum((list(d['m']) for d in ds), []))


# ------------------------------------------------------------------ módulos

def arco(larg, alt, vao, nasce, prof, frente, dentro, fundo=None, n=10, moldura=None, sal=.10, lmold=.35, soleira=0.0):
    """Painel de largura `larg` e altura `alt` com um vão em arco: `vao` = largura, `nasce` = altura onde a curva começa."""
    r, h, A = vao / 2, larg / 2, Acervo()
    ts = np.linspace(PI, 0, n + 1)
    pts = [(math.cos(t) * r, nasce + math.sin(t) * r) for t in ts]
    F = (0, 0, 1)

    def quad(a, b, c, d, nor, m):
        p = np.array([a, b, c, a, c, d], 'f4')
        if np.dot(np.cross(p[1] - p[0], p[2] - p[0]) + np.cross(p[4] - p[3], p[5] - p[3]), nor) < 0:
            p = p[[0, 2, 1, 3, 5, 4]]
        nn = np.tile(np.array(nor, 'f4'), (6, 1))
        A.solto(p, nn, uv_caixa(p, nn), m)
    for x0, x1 in ((-h, -r), (r, h)):             # pilares dos lados
        for y0, y1 in ((0, soleira), (soleira, nasce), (nasce, alt)):
            if y1 > y0:
                quad((x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0), F, frente)
    if soleira > 0:
        quad((-r, 0, 0), (r, 0, 0), (r, soleira, 0), (-r, soleira, 0), F, frente)
        quad((-r, soleira, 0), (r, soleira, 0), (r, soleira, -prof), (-r, soleira, -prof), (0, 1, 0), dentro)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):  # acima da curva
        quad((x0, y0, 0), (x1, y1, 0), (x1, alt, 0), (x0, alt, 0), F, frente)
    linha = [(-r, soleira)] + pts + [(r, soleira)]
    for (x0, y0), (x1, y1) in zip(linha, linha[1:]):
        k = math.hypot(y1 - y0, x1 - x0) or 1
        quad((x0, y0, 0), (x1, y1, 0), (x1, y1, -prof), (x0, y0, -prof), ((y1 - y0) / k, -(x1 - x0) / k, 0), dentro)
    if fundo:
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            quad((x0, soleira, -prof), (x1, soleira, -prof), (x1, y1, -prof), (x0, y0, -prof), F, fundo)
    if moldura:                                   # arquivolta saliente
        q = r + lmold
        for t0, t1 in zip(ts, ts[1:]):
            def P(t, rr, z):
                return (math.cos(t) * rr, nasce + math.sin(t) * rr, z)
            tm = (t0 + t1) / 2; c, sn = math.cos(tm), math.sin(tm)
            quad(P(t0, r, sal), P(t1, r, sal), P(t1, q, sal), P(t0, q, sal), F, moldura)
            quad(P(t0, q, 0), P(t1, q, 0), P(t1, q, sal), P(t0, q, sal), (c, sn, 0), moldura)
            quad(P(t0, r, 0), P(t1, r, 0), P(t1, r, sal), P(t0, r, sal), (-c, -sn, 0), moldura)
    return dict(p=np.concatenate(A.p), n=np.concatenate(A.n), u=np.concatenate(A.u), m=[A.nomes[i] for i in np.concatenate(A.m)])


def coluna(h, r, m, n=12, base=True, capitel=True, achata=1.0):
    per = []
    if base:
        per += [(r * 1.45, 0), (r * 1.45, r * .35), (r * 1.25, r * .55), (r * 1.05, r * .75)]
    else:
        per += [(r, 0)]
    per += [(r, h * .35), (r * .86, h - (r * 1.6 if capitel else 0))]
    if capitel:
        per += [(r * 1.0, h - r * 1.5), (r * 1.15, h - r * .9), (r * 1.55, h - r * .45), (r * 1.55, h)]
    return giro(per, 'y', (0, 0, 0), m, n, tampa=False)


def lugares(cont, d, passo, faixas, corredores=(), larg_corr=1.5, rng=None, tremor=.12):
    """Posições s (na referência 0) dos lugares de uma fileira na distância d, com espaço igual entre as pessoas."""
    out = []
    for s0, s1 in faixas:
        g = np.arange(s0, s1, .1)
        x, z, _, _ = cont.ponto(g, d, 0.0)
        ac = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(z)))])
        n = int(ac[-1] / passo)
        if n < 1:
            continue
        alvo = (np.arange(n) + .5) * ac[-1] / n + (rng.uniform(-tremor, tremor, n) if rng is not None else 0)
        ss = np.interp(alvo, ac, g)
        esc = ac[-1] / (s1 - s0)
        for c in corredores:
            ss = ss[np.abs(ss - c) * esc > larg_corr / 2 + .25]
        out.append(ss)
    return np.concatenate(out) if out else np.zeros(0)


def arquibancada(A, cont, d0, y0, n, piso, degrau, m_espelho, m_piso, faixas, lug, corredores=(), passo=.92, m_corredor=None, rng=None, larg_corr=1.5, quem=0, vazio=0.0, passo_s=(4.0, 3.0)):
    """Fileiras em degraus. Guarda em `lug` (x, y, z, nx, nz, quem) de cada lugar. Devolve (d, y) do fim."""
    for k in range(n):
        d, y = d0 + k * piso, y0 + k * degrau
        for f in faixas:
            A.varre(cont, [(d, y), (d, y + degrau), (d + piso, y + degrau)], [m_espelho, m_piso], faixa=f, passo=passo_s)
        if lug is not None:
            ss = lugares(cont, d + piso * .62, passo, faixas, corredores, larg_corr, rng)
            if vazio:
                ss = ss[rng.random(len(ss)) > vazio]
            x, z, nx, nz = cont.ponto(ss, d + piso * .62, 0.0)
            lug.append(np.stack([x, np.full(len(ss), y + degrau), z, nx, nz, np.full(len(ss), quem)], 1))
        if m_corredor:                            # degraus dos corredores
            for c in corredores:
                if not any(a + 1 < c < b - 1 for a, b in faixas):
                    continue
                A.modulo(M_DEGRAU(larg_corr, degrau / 2, piso * .5, m_corredor), cont, c, d + piso * .5, 0.0, y + degrau * .5, dobra=False)
                A.modulo(M_DEGRAU(larg_corr, degrau * .5, piso * .5, m_corredor), cont, c, d, 0.0, y, dobra=False)
    return d0 + n * piso, y0 + n * degrau


_deg = {}


def M_DEGRAU(lx, ly, lz, m):
    """Caixinha de degrau: frente em z = 0, encostada para trás; só frente, tampo e lados."""
    k = (round(lx, 3), round(ly, 3), round(lz, 3), m)
    if k not in _deg:
        A = Acervo(); h = lx / 2
        for q, nn in (([(-h, 0, 0), (h, 0, 0), (h, ly, 0), (-h, ly, 0)], (0, 0, 1)), ([(-h, ly, 0), (h, ly, 0), (h, ly, -lz), (-h, ly, -lz)], (0, 1, 0)),
                      ([(h, 0, 0), (h, 0, -lz), (h, ly, -lz), (h, ly, 0)], (1, 0, 0)), ([(-h, 0, -lz), (-h, 0, 0), (-h, ly, 0), (-h, ly, -lz)], (-1, 0, 0))):
            p = np.array([q[0], q[1], q[2], q[0], q[2], q[3]], 'f4'); N = np.tile(np.array(nn, 'f4'), (6, 1))
            A.solto(p, N, uv_caixa(p, N), m)
        _deg[k] = dict(p=np.concatenate(A.p), n=np.concatenate(A.n), u=np.concatenate(A.u), m=[m] * sum(len(p) for p in A.p))
    return _deg[k]


# ------------------------------------------------------------------ luz (Cycles)

def _linear(c):
    c = np.asarray(srgb(c), 'f8')
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def _mat_ciclos(nome, emi_escala):
    m = bpy.data.materials.new('c_' + nome)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    cor, metal, rug, bri, tim = MATERIAIS[nome]
    c = _linear(cor)
    sai = nt.nodes.new('ShaderNodeOutputMaterial')
    if bri > 0:
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*c, 1); e.inputs[1].default_value = bri * emi_escala
        nt.links.new(e.outputs[0], sai.inputs[0])
    else:
        b = nt.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (*np.minimum(c, .85), 1)
        nt.links.new(b.outputs[0], sai.inputs[0])
    return m


def _malha_ciclos(p, idx, nome, mats=None, m=None):
    me = bpy.data.meshes.new(nome)
    q = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype('f4')
    me.vertices.add(len(q)); me.vertices.foreach_set('co', q.reshape(-1))
    idx = np.asarray(idx, 'i4').reshape(-1, 3)
    me.loops.add(idx.size); me.loops.foreach_set('vertex_index', idx.reshape(-1))
    me.polygons.add(len(idx)); me.polygons.foreach_set('loop_start', np.arange(0, idx.size, 3, 'i4'))
    if mats:
        for x in mats:
            me.materials.append(x)
        me.polygons.foreach_set('material_index', np.asarray(m, 'i4'))
    me.update(calc_edges=True)
    ob = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def assa(geos, sondas, sol, ceu, emi=6.0, amostras=96, amostras_sol=24, rebatidas=4):
    """Luz que chega em cada sonda (posição, normal). geos: lista de dicionários de Acervo.fim() que fazem sombra e rebatem luz.
    sol: dict(dir, cor, forca, angulo) ou None; ceu: função(nt) que monta o mundo, ou (cor de cima, cor do horizonte, força).
    Devolve (total rgb, sol 0..1) por sonda."""
    limpa()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
    sc.cycles.max_bounces = rebatidas; sc.cycles.diffuse_bounces = rebatidas; sc.cycles.sample_clamp_indirect = 8
    sc.cycles.use_adaptive_sampling = False; sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.render.bake.margin = 0
    for g in geos:
        ob = _malha_ciclos(g['p'], g['i'], 'geo', [_mat_ciclos(n, emi) for n in g['nomes']], g['m'][g['i'][:, 0]])
        ob.visible_camera = True
    # mundo
    w = bpy.data.worlds.new('ceu'); sc.world = w; w.use_nodes = True
    nt = w.node_tree
    fundo = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground')
    if callable(ceu):
        ceu(nt, fundo)
    else:
        cima, hor, forca = ceu
        tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB')
        nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[2], r.inputs[0]); nt.links.new(r.outputs[0], fundo.inputs[0])
        r.color_ramp.elements[0].color = (*_linear(hor), 1); r.color_ramp.elements[1].color = (*_linear(cima), 1)
        r.color_ramp.elements[0].position = .0; r.color_ramp.elements[1].position = .7
        fundo.inputs[1].default_value = forca
    lamp = None
    if sol:
        L = bpy.data.lights.new('sol', 'SUN'); L.energy = sol['forca'] * PI; L.color = tuple(_linear(sol['cor'])); L.angle = math.radians(sol.get('angulo', 1.5))
        lamp = bpy.data.objects.new('sol', L); sc.collection.objects.link(lamp)
        lamp.rotation_mode = 'QUATERNION'; lamp.rotation_quaternion = Vector(_pv(sol['dir'])).to_track_quat('Z', 'Y')
    # sondas: um triângulo minúsculo por ponto, que não faz sombra em ninguém
    p, n = sondas
    n = n / np.maximum(1e-6, np.linalg.norm(n, axis=1, keepdims=True))
    t = np.cross(n, np.where(np.abs(n[:, 1:2]) < .9, np.array([[0, 1., 0]]), np.array([[1., 0, 0]]))); t /= np.linalg.norm(t, axis=1, keepdims=True)
    b = np.cross(n, t)
    e = .05
    V = np.stack([p + t * e, p + (-t * .5 + b * .87) * e, p + (-t * .5 - b * .87) * e], 1).reshape(-1, 3)
    I = np.arange(len(V)).reshape(-1, 3)
    g = np.cross(V[I[0, 1]] - V[I[0, 0]], V[I[0, 2]] - V[I[0, 0]])
    if np.dot(g, n[0]) < 0:
        I = I[:, ::-1]
    neutro = bpy.data.materials.new('sonda'); neutro.use_nodes = True
    ob = _malha_ciclos(V, I, 'sondas', [neutro], np.zeros(len(I), 'i4'))
    ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = ob.visible_transmission = ob.visible_volume_scatter = False
    ca = ob.data.color_attributes.new('luz', 'FLOAT_COLOR', 'POINT'); ob.data.color_attributes.active_color = ca
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.scene.objects:
        o.select_set(o is ob)

    def roda(spp, filtro):
        sc.cycles.samples = spp
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=filtro, target='VERTEX_COLORS', use_clear=True)
        a = np.empty(len(V) * 4, 'f4'); ob.data.color_attributes['luz'].data.foreach_get('color', a)
        return a.reshape(-1, 3, 4)[:, :, :3].mean(1)
    # a cor de difusão das sondas não entra (pass_filter sem COLOR)
    total = roda(amostras, {'DIRECT', 'INDIRECT'})
    vis = np.zeros(len(p), 'f4')
    if sol:
        forca, fundo.inputs[1].default_value = fundo.inputs[1].default_value, 0.0
        for m in bpy.data.materials:
            for no in (m.node_tree.nodes if m.node_tree else []):
                if no.type == 'EMISSION':
                    no.inputs[1].default_value = 0
        so = roda(amostras_sol, {'DIRECT'})
        dv = np.asarray(sol['dir'], 'f8'); dv /= np.linalg.norm(dv)
        nl = np.maximum(n @ dv, 0)
        cheio = _linear(sol['cor']).max() * sol['forca']
        vis = np.where(nl > .02, np.clip(so.max(1) / np.maximum(cheio * nl, 1e-4), 0, 1), 0)
        return total, vis.astype('f4'), so
    return total, vis, np.zeros_like(total)


def _pv(v):
    return (v[0], -v[2], v[1])


def sondas_de(d):
    """Um ponto de medida por vértice, um pouco para dentro da face e afastado da superfície (evita quina preta)."""
    p, n, t = d['p'].astype('f8'), d['n'].astype('f8'), d['i']
    c = p[t].mean(1)
    soma, k = np.zeros_like(p), np.zeros(len(p))
    for j in range(3):
        np.add.at(soma, t[:, j], c); np.add.at(k, t[:, j], 1)
    v = soma / np.maximum(k, 1)[:, None] - p
    m = np.linalg.norm(v, axis=1, keepdims=True)
    v = v / np.maximum(m, 1e-6) * np.minimum(m * .3, .22)
    n = n / np.maximum(1e-6, np.linalg.norm(n, axis=1, keepdims=True))
    v -= n * np.minimum(0, (v * n).sum(1, keepdims=True))        # em superfície convexa o meio das faces fica para dentro: não enterra a sonda
    return (p + v + n * (.03 + np.minimum(m * .012, .25))).astype('f4'), n.astype('f4')


# ------------------------------------------------------------------ exportação

LUZ_MAX = 4.0        # a luz assada é guardada como raiz quadrada de luz / LUZ_MAX


def cod_luz(l):
    return np.round(np.sqrt(np.clip(l / LUZ_MAX, 0, 1)) * 255).astype('u1')


class GlbEstadio(Glb):
    UV = 320.0       # metros que o uv de 16 bits alcança para cada lado

    def _pos(self, p):
        meio = (p.max(0) + p.min(0)) / 2
        esc = float(np.abs(p - meio).max()) or 1.0
        q = np.zeros((len(p), 4), '<i2'); q[:, :3] = np.round((p - meio) / esc * 32767)
        return q, meio, esc

    def fixo(self, nome, d, luz, extras=None):
        """Peça parada, com a luz já pronta em cada vértice."""
        q, meio, esc = self._pos(d['p'])
        nn = d['n'] / np.maximum(1e-6, np.linalg.norm(d['n'], axis=1, keepdims=True))
        b = np.zeros((len(q), 4), 'i1'); b[:, :3] = np.round(nn * 127)
        lz = np.zeros((len(q), 4), 'u1'); lz[:, :3] = cod_luz(luz); lz[:, 3] = 255
        tab = np.array([(*srgb(MATERIAIS[m][0]), MATERIAIS[m][3]) for m in d['nomes']], 'f4')
        det = np.zeros((len(d['nomes']), 4), 'f4')
        for i, m in enumerate(d['nomes']):
            c, f, br = DETALHE.get(m, (-1, 0, 0))
            if c >= 0:
                det[i, c] = f
            det[i, 3] = br
        u = np.round(np.clip(d['u'], -self.UV, self.UV) / self.UV * 32767).astype('<i2')
        at = {'POSITION': self._acc(q, 5122, 'VEC3', True, limites=True, passo=8), 'NORMAL': self._acc(b, 5120, 'VEC3', True, passo=4),
              'COLOR_0': self._acc(lz, 5121, 'VEC4', True), '_MAT': self._acc(np.round(tab[d['m']] * 255).astype('u1'), 5121, 'VEC4', True),
              '_DET': self._acc(np.round(det[d['m']] * 255).astype('u1'), 5121, 'VEC4', True), 'TEXCOORD_0': self._acc(u, 5122, 'VEC2', True)}
        gr = len(q) >= 65535
        ia = self._acc(d['i'].astype('<u4' if gr else '<u2').reshape(-1, 1), 5125 if gr else 5123, 'SCALAR', alvo=34963)
        self._no(nome, {'attributes': at, 'indices': ia}, meio, esc, extras)
        return len(q), len(d['i'])

    def _no(self, nome, prim, meio, esc, extras):
        self.meshes.append({'name': nome, 'primitives': [prim]})
        no = {'name': nome, 'mesh': len(self.meshes) - 1, 'scale': [esc] * 3, 'translation': [float(x) for x in meio]}
        if extras:
            no['extras'] = extras
        self.nodes.append(no)

    def placas(self, nome, p, n, uv, idx, luz, extras=None):
        """Quadros com textura colorida própria (uv 0..1) e luz pronta."""
        q, meio, esc = self._pos(p)
        b = np.zeros((len(q), 4), 'i1'); b[:, :3] = np.round(n * 127)
        lz = np.zeros((len(q), 4), 'u1'); lz[:, :3] = cod_luz(luz); lz[:, 3] = 255
        at = {'POSITION': self._acc(q, 5122, 'VEC3', True, limites=True, passo=8), 'NORMAL': self._acc(b, 5120, 'VEC3', True, passo=4),
              'COLOR_0': self._acc(lz, 5121, 'VEC4', True), 'TEXCOORD_0': self._acc(uv.astype('<f4'), 5126, 'VEC2')}
        ia = self._acc(np.asarray(idx, '<u2').reshape(-1, 1), 5123, 'SCALAR', alvo=34963)
        self._no(nome, {'attributes': at, 'indices': ia}, meio, esc, extras)

    def pontos(self, nome, p, dados, extras=None):
        """Lugares da torcida: posição e 4 bytes (luz rgb e sorteio). Embaralhados: aparelho fraco desenha só os primeiros."""
        k = np.random.default_rng(3).permutation(len(p)); p, dados = p[k], dados[k]
        q, meio, esc = self._pos(p)
        at = {'POSITION': self._acc(q, 5122, 'VEC3', True, limites=True, passo=8), 'COLOR_0': self._acc(dados.astype('u1'), 5121, 'VEC4', True)}
        self._no(nome, {'attributes': at, 'mode': 0}, meio, esc, extras)

    def mapa(self, nome, img, extras):
        """Imagem crua RGBA8 (h, w, 4), por exemplo a luz do chão."""
        h, w, _ = img.shape
        at = {'COLOR_0': self._acc(img.reshape(-1, 4).astype('u1'), 5121, 'VEC4', True)}
        self._no(nome, {'attributes': at, 'mode': 0}, (0, 0, 0), 1.0, dict(w=w, h=h, **extras))


def chao_sondas(W, L, gd, passo=.4, margem=1.0):
    x0, z0 = -(W + margem), -(L + gd + margem)
    nx, nz = int(round(-2 * x0 / passo)) + 1, int(round(-2 * z0 / passo)) + 1
    X, Z = np.meshgrid(np.linspace(x0, -x0, nx), np.linspace(z0, -z0, nz))
    p = np.stack([X, np.full(X.shape, .04), Z], -1).reshape(-1, 3)
    return p.astype('f4'), np.tile(np.array([[0, 1, 0]], 'f4'), (len(p), 1)), dict(w=nx, h=nz, x0=x0, z0=z0)
