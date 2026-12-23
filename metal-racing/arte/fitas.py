"""Formas das pistas suspensas: parafuso de uma e de duas voltas e transição da pista de dois níveis → Fitas.java

    python fitas.py ../app/src/main/java/com/rafa/metalracing/Fitas.java        (precisa de numpy e scipy; leva uns 3 minutos)

A fita é desenhada pela força que o carro sente. Ao longo do caminho há três controles suaves (curvas B):
    kn  curvatura no plano do teto: é ela que aperta o carro contra o piso;
    kw  curvatura lateral: só o atrito dos pneus a segura;
    ro  giro da pista em torno do eixo, em rad/m.
Eles são integrados (posição e quadro frente/teto/lateral) e ajustados por mínimos quadrados para que a forma feche (sai na mesma reta, na mesma
altura) com aperto positivo em todas as velocidades de projeto, quase nenhuma força lateral, giro lento e constante e bordas acima do chão.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.interpolate import BSpline, CubicSpline
from scipy.optimize import least_squares

G = 26.0   # gravidade do jogo (m/s²)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * x * (x * (6 * x - 15) + 10)


def basis(n, m):
    """n controles cúbicos avaliados em m pontos de [0, 1]."""
    k = 3
    t = np.concatenate([[0] * k, np.linspace(0, 1, n - k + 1), [1] * k])
    x = np.linspace(0, 1, m)
    b = np.zeros((m, n))
    for i in range(n):
        c = np.zeros(n)
        c[i] = 1
        b[:, i] = BSpline(t, c, k)(x)
    b[-1, -1] = 1.0
    return b


def integrate(kn, kw, ro, ds):
    """Caminho e quadro (T, U, W = U×T) a partir da reta: T' = kn·U + kw·W, giro ro em torno de T. Entradas (lote, nós)."""
    b, m = kn.shape
    P, T, U, W = (np.zeros((b, m, 3)) for _ in range(4))
    p = np.zeros((b, 3))
    t = np.tile([1., 0, 0], (b, 1))
    u = np.tile([0, 0, 1.], (b, 1))
    w = np.cross(u, t)
    T[:, 0], U[:, 0], W[:, 0] = t, u, w
    for i in range(m - 1):
        a, c, r = (.5 * (q[:, i] + q[:, i + 1])[:, None] for q in (kn, kw, ro))
        om = -r * t - a * w + c * u
        th = np.linalg.norm(om, axis=1, keepdims=True) * ds
        ax = om * ds / np.maximum(th, 1e-12)

        def rot(v, f):
            cs, sn = np.cos(th * f), np.sin(th * f)
            return v * cs + np.cross(ax, v) * sn + ax * np.sum(ax * v, 1, keepdims=True) * (1 - cs)
        p = p + rot(t, .5) * ds * (1 - th ** 2 / 24)
        t, u = rot(t, 1.), rot(u, 1.)
        w = np.cross(u, t)
        P[:, i + 1], T[:, i + 1], U[:, i + 1], W[:, i + 1] = p, t, u, w
    return P, T, U, W


def fit(res, q0, iters):
    def jac(q):
        h = 1e-5
        r = res(np.vstack([q, q + h * np.eye(len(q))]))
        return ((r[1:] - r[0]) / h).T
    return least_squares(lambda q: res(q)[0], q0, jac=jac, max_nfev=iters, method='trf').x


def screw(turns, Lx, romax, hw0=12., hw1=9., nc=20, m=181, V=(37., 46., 57.), wts=(1., 1., .6), E=.5, slope=.42, Nt=2.4):
    """Metade de entrada do parafuso (a de saída é ela girada 180°): no meio T é horizontal, U = ±z e y = 0. E = parte da subida que o motor não repõe."""
    B = basis(nc, m)
    free = np.arange(2, nc)   # as pontas começam em zero, com derivada zero
    nf = len(free)
    s0, end, sq = Lx * 1.06 / 2, np.pi * turns, np.sqrt(1. / (m - 1))

    def geom(q):
        q = np.atleast_2d(q)
        S = s0 * np.exp(q[:, -1] * .1)
        C = np.zeros((3, len(q), nc))
        for j, sc in enumerate((.03, .01, .1)):
            C[j][:, free] = q[:, j * nf:(j + 1) * nf] * sc
        kn, kw, ro = (c @ B.T for c in C)
        P, T, U, W = integrate(kn * S[:, None], kw * S[:, None], ro * S[:, None], 1. / (m - 1))
        return S, kn, kw, ro, P * S[:, None, None], T, U, W

    def res(q):
        S, kn, kw, ro, P, T, U, W = geom(q)
        ds = S[:, None] / (m - 1)
        hw = hw0 + (hw1 - hw0) * smooth(P[:, :, 0] / (Lx / 2) / .5)
        sg = 1. if turns % 2 == 0 else -1.
        roll = np.cumsum(.5 * (ro[:, 1:] + ro[:, :-1]) * ds, 1)[:, -1]
        R = [200 * np.stack([(P[:, -1, 0] - Lx / 2) / 10, P[:, -1, 1] / 10, T[:, -1, 2], W[:, -1, 2]], 1), 20 * (U[:, -1, 2] - sg)[:, None], 20 * (roll - end)[:, None]]
        for v0, wt in zip(V, wts):
            v2 = np.maximum(v0 * v0 - 2 * G * E * P[:, :, 2], 200.)
            N, L = (v2 * kn + G * U[:, :, 2]) / G, (v2 * kw + G * W[:, :, 2]) / G
            R += [wt * 1.6 * sq * L, wt * 8 * sq * np.maximum(0, .75 - N), wt * .16 * sq * (N - Nt), wt * 3 * sq * np.maximum(0, np.abs(L) - .55 * np.maximum(N, .2))]
        up = np.abs(W[:, :, 2])
        need = hw * up + .3 * smooth((np.arange(m)[None, :] * ds) / 10) * (up > .01)   # bordas acima do chão
        R += [4 * sq * np.maximum(0, need - P[:, :, 2]), 8 * sq * np.maximum(0, -P[:, :, 2]), 20 * sq * np.maximum(0, np.abs(T[:, :, 1]) - slope), 10 * sq * np.maximum(0, np.abs(T[:, :, 2]) - .45)]
        d2 = lambda a, sc: sc * np.diff(a, 2, axis=1) * (m - 1) ** 1.5
        R += [d2(ro, .02), d2(kn, .04), d2(kw, .05), 3 * sq * np.maximum(0, -ro * 10), 60 * sq * np.maximum(0, ro / romax - 1)]
        return np.concatenate(R, 1)

    q0 = np.zeros(3 * nf + 1)
    xs = np.linspace(0, 1, nc)[free]
    q0[2 * nf:3 * nf] = 2 * np.pi * turns / (Lx * .75) / .1 * smooth(xs / .6)
    q0[:nf] = .6 * smooth(xs / .4)
    S, kn, kw, ro, P, T, U, W = (a[0] for a in geom(fit(res, q0, 60)))
    hw = hw0 + (hw1 - hw0) * smooth(P[:, 0] / P[-1, 0] / .5)
    return f'parafuso {turns} volta(s)', S, kn, kw, P, U, W, hw, V, E


def level(Q=144., dx=72., zd=-33., Lr=80., hw=12., nc=30, m=221, V=(34., 46., 66.), wts=(1., 1., .5), romax=.065, knmax=.078):
    """Transição de cima para baixo da pista de dois níveis: meia volta de parafuso que emenda num meio-looping."""
    B = basis(nc, m)
    free = np.arange(2, nc - 2)
    nf, ds, sq = len(free), Q / (m - 1), np.sqrt(1. / (m - 1))

    def geom(q):
        q = np.atleast_2d(q)
        C = np.zeros((3, len(q), nc))
        for j, sc in enumerate((.03, .01, .1)):
            C[j][:, free] = q[:, j * nf:(j + 1) * nf] * sc
        kn, kw, ro = (c @ B.T for c in C)
        return (kn, kw, ro) + integrate(kn, kw, ro, ds)

    def res(q):
        kn, kw, ro, P, T, U, W = geom(q)
        roll = np.cumsum(.5 * (ro[:, 1:] + ro[:, :-1]) * ds, 1)[:, -1]
        R = [30 * np.stack([(P[:, -1, 0] - dx) / 3, P[:, -1, 1] / 3, (P[:, -1, 2] - zd) / 3, T[:, -1, 1] * 5, T[:, -1, 2] * 5, W[:, -1, 2] * 5, W[:, -1, 0] * 5, T[:, -1, 0] + 1, U[:, -1, 2] - 1], 1), 20 * (roll - np.pi)[:, None]]
        for v0, wt in zip(V, wts):
            N, L = (v0 * v0 * kn + G * U[:, :, 2]) / G, (v0 * v0 * kw + G * W[:, :, 2]) / G
            R += [wt * 1.6 * sq * L / (v0 / 45.), wt * 8 * sq * np.maximum(0, .7 - N), wt * 3 * sq * np.maximum(0, np.abs(L) - .55 * np.maximum(N, .2))]
        d2 = lambda a, sc: sc * np.diff(a, 2, axis=1) * (m - 1) ** 1.5
        R += [60 * sq * np.maximum(0, ro / romax - 1), 60 * sq * np.maximum(0, kn / knmax - 1), 3 * sq * np.maximum(0, -ro * 10), 3 * sq * np.maximum(0, hw * np.abs(W[:, :, 2]) - (P[:, :, 2] - zd) - .02),
              d2(ro, .008), d2(kn, .012), d2(kw, .02), 6 * sq * P[:, :, 1] / 10]
        return np.concatenate(R, 1)

    q0 = np.zeros(3 * nf)
    xs, f = np.linspace(0, 1, nc)[free], Lr / Q
    q0[2 * nf:] = np.pi / (Lr * .75) / .1 * smooth(xs / (f * .35)) * smooth((f * 1.05 - xs) / (f * .35))
    q0[:nf] = np.pi / (Q - Lr) / .03 * smooth((xs - f * .8) / .12)
    kn, kw, ro, P, T, U, W = (a[0] for a in geom(fit(res, q0, 50)))
    return 'dois níveis', Q, kn, kw, P, U, W, np.full(m, hw), V, 0.


def report(name, S, kn, kw, P, U, W, hw, V, E):
    print(f'{name}: {S:.1f} m, altura {P[:, 2].min():.1f} a {P[:, 2].max():.1f} m, lateral {P[:, 1].min():.1f} a {P[:, 1].max():.1f} m')
    for v0 in V:
        v2 = np.maximum(v0 * v0 - 2 * G * E * P[:, 2], 50.)
        N, L = (v2 * kn + G * U[:, 2]) / G, (v2 * kw + G * W[:, 2]) / G
        print(f'   {v0:.0f} m/s: aperto {N.min():.2f} a {N.max():.2f} g, força lateral até {np.abs(L).max():.2f} g')


def rows(S, P, U, kn, hw, half, step=2.):
    s, n = np.linspace(0, S, len(kn)), int(round(S / step))
    t = np.linspace(0, S, n + 1)
    p, u, k, h = (CubicSpline(s, a)(t) for a in (P, U, kn, hw))
    if half:
        p[0], p[-1, 1], u[0] = 0, 0, [0, 0, 1]
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    r = np.column_stack([np.round(p * 1000), np.round(u * 10000), np.round(k * 1e5), np.round(h * 1000)]).astype(int)
    return S / n, ',\n        '.join(', '.join(','.join(map(str, q)) for q in r[i:i + 4]) for i in range(0, len(r), 4))


if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex:
        jobs = [ex.submit(screw, 1, 120., .09), ex.submit(screw, 2, 180., .1), ex.submit(level)]
        out = [j.result() for j in jobs]
    o = ('package com.rafa.metalracing;\n\n/** Formas das pistas suspensas (arquivo gerado por arte/fitas.py; ver Fita). Cada nó: x, y, z em mm, teto em 1/10.000, '
         'curvatura em 1/100.000 e meia-largura em mm. */\nfinal class Fitas {\n    private Fitas() { }\n')
    for (name, S, kn, kw, P, U, W, hw, V, E), var, doc in zip(out, ('UMA', 'DUAS', 'NIVEIS'), (
            'Parafuso de uma volta (metade de entrada).', 'Parafuso de duas voltas (metade de entrada).', 'Transição de dois níveis: meio parafuso e meio looping, de cima para baixo.')):
        report(name, S, kn, kw, P, U, W, hw, V, E)
        e, txt = rows(S, P, U, kn, hw, var != 'NIVEIS')
        o += f'    /** {doc} */\n    static final Fita {var} = new Fita({float(e)!r}f, new int[]{{\n        {txt}}}, {str(var != "NIVEIS").lower()});\n'
    open(sys.argv[1], 'w', encoding='utf-8').write(o + '}\n')
