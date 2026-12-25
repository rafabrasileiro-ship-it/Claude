#!/usr/bin/env python3
# Sons do jogo: baixa gravações de domínio público (CC0), corta, mistura e grava os .mp3 em src/main/assets/sons/.
#   python arte/sons.py [nome ...]      (precisa de numpy e do ffmpeg)
# Os sons em volta contínua saem com um pedaço a mais no fim; a duração exata da volta vai para js/voltas.js.
import json, os, subprocess, sys, urllib.request
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(AQUI, '.cache', 'sons')
SAIDA = os.path.join(AQUI, '..', 'src', 'main', 'assets', 'sons')
VOLTAS_JS = os.path.join(AQUI, '..', 'src', 'main', 'assets', 'js', 'voltas.js')
SR = 44100
CAUDA = .45                      # segundos repetidos depois da volta, para o corte cair sempre dentro do som

BSB = 'https://bigsoundbank.com/UPLOAD/mp3/%s.mp3'
OGA = 'https://opengameart.org/sites/default/files/%s'
OUTROS = {'motor0': OGA % 'loop_0.wav', 'motor5': OGA % 'loop_5_0.wav', 'batida': OGA % 'qubodup-crash.ogg', 'canhao': OGA % 'cannon_fire_0.ogg', 'uuh': OGA % 'oooooooooo.ogg',
          'guerra': OGA % 'horde_war_drums_by_william_hector.wav', 'neon': OGA % 'dj_synth_wave_0.mp3', 'musica': OGA % 'Funked%20Up.mp3', 'fanfarra': OGA % 'fanfare_3.ogg', 'pinguim': OGA % 'penguin.zip'}
rng = np.random.default_rng(7)


# ------------------------------------------------------------------ ferramentas
def fonte(n):
    """Caminho da gravação, baixada na primeira vez. Números são do BigSoundBank."""
    url = OUTROS.get(n) or BSB % n
    arq = os.path.join(CACHE, str(n) + os.path.splitext(url)[1])
    if not os.path.exists(arq):
        os.makedirs(CACHE, exist_ok=True)
        b = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120).read()
        open(arq, 'wb').write(b)
    return arq


def le(n, ini=0, dura=None, canais=1):
    arq = n if os.path.exists(str(n)) else fonte(n)
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(ini)] + (['-t', str(dura)] if dura else []) + ['-i', arq, '-ac', str(canais), '-ar', str(SR), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, 'f4').astype('f8')
    return x.reshape(-1, 2) if canais == 2 else x


def seg(t):
    return int(round(t * SR))


def anda(x, v):
    """Toca mais rápido (v > 1, mais agudo) ou mais devagar (v < 1, mais grave)."""
    if v > 1:
        x = filtro(x, hi=SR / 2 / v * .95)
    t = np.arange(0, len(x) - 1, v); i = t.astype(int); f = t - i
    if x.ndim == 2:
        f = f[:, None]
    return x[i] * (1 - f) + x[np.minimum(i + 1, len(x) - 1)] * f


def filtro(x, lo=None, hi=None, n=3):
    m = len(x); N = 1 << int(np.ceil(np.log2(m + 2048))); f = np.fft.rfftfreq(N, 1 / SR); H = np.ones(len(f))
    if lo:
        H *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * n))
    if hi:
        H *= 1 / np.sqrt(1 + (f / hi) ** (2 * n))
    if x.ndim == 2:
        H = H[:, None]
    return np.fft.irfft(np.fft.rfft(x, N, axis=0) * H, N, axis=0)[:m]


def eco(x, t=1.6, mix=.4, hi=4200, antes=.018, semente=3):
    """Eco de estádio: devolve estéreo, mais comprido que a entrada."""
    r = np.random.default_rng(semente); n = seg(t); e = np.exp(-6.9 * np.arange(n) / n)[:, None]
    h = filtro(r.standard_normal((n, 2)) * e, 180, hi, 2); h /= np.sqrt((h ** 2).sum(0)); h = np.concatenate([np.zeros((seg(antes), 2)), h])
    s = x if x.ndim == 2 else np.stack([x, x], 1); m = len(s) + len(h); N = 1 << int(np.ceil(np.log2(m)))
    y = np.fft.irfft(np.fft.rfft(s, N, axis=0) * np.fft.rfft(h, N, axis=0), N, axis=0)[:m]
    y[:len(s)] = y[:len(s)] * mix + s * (1 - mix); y[len(s):] *= mix
    return y


def env(x, sobe=.003, desce=.05):
    x = x.copy(); a, d = min(seg(sobe), len(x)), min(seg(desce), len(x)); w = np.ones(len(x)); w[:a] *= np.linspace(0, 1, a); w[len(x) - d:] *= np.cos(np.linspace(0, np.pi / 2, d)) ** 2
    return x * (w[:, None] if x.ndim == 2 else w)


def decai(x, t):
    w = np.exp(-6.9 * np.arange(len(x)) / seg(t)); return x * (w[:, None] if x.ndim == 2 else w)


def soma(*partes):
    """soma((som, instante, ganho), ...)"""
    st = any(p[0].ndim == 2 for p in partes); n = max(len(p[0]) + seg(p[1]) for p in partes); y = np.zeros((n, 2) if st else n)
    for x, t, g in partes:
        x = np.stack([x, x], 1) if st and x.ndim == 1 else x; i = seg(t); y[i:i + len(x)] += x * g
    return y


def baque(f0=120, f1=45, t=.22, g=1.0):
    """Pancada grave: seno que cai de tom."""
    n = seg(t); k = np.arange(n) / n; f = f1 + (f0 - f1) * np.exp(-5 * k); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-5 * k) * np.minimum(1, np.arange(n) / 60) * g


def nivela(x, rms=None, pico=.92):
    """Acerta o volume: pela média (sons contínuos) ou pelo pico (golpes). Segura os picos sem estalar."""
    if rms is not None:
        x = x * 10 ** (rms / 20) / max(1e-9, np.sqrt((x ** 2).mean()))
        return np.tanh(x / pico) * pico if np.abs(x).max() > pico else x
    return x * pico / max(1e-9, np.abs(x).max())


def volta(x, l, dis=.12, casa=False):
    """Trecho de l segundos que se emenda nele mesmo. casa=True procura o comprimento em que a onda encaixa (motores)."""
    d = seg(dis); n = seg(l)
    if casa:
        m = x.mean(1) if x.ndim == 2 else x; w = min(d * 2, len(m) // 3); a = m[:w]; melhor = (-9, n)
        for k in range(int(n * .82), min(int(n * 1.18), len(m) - w - d), 2):
            b = m[k:k + w]; c = (a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum() + 1e-12)
            if c > melhor[0]:
                melhor = (c, k)
        n = melhor[1]
    assert len(x) >= n + d, f'curto: {len(x) / SR:.2f}s para volta de {n / SR:.2f}s'
    w = np.linspace(0, 1, d); a, b = (1 - w, w) if casa else (np.cos(w * np.pi / 2), np.sin(w * np.pi / 2))
    if x.ndim == 2:
        a, b = a[:, None], b[:, None]
    p = x[d:n + d].copy(); p[n - d:] = x[n:n + d] * a + x[:d] * b
    return p


VOLTAS = {}


def grava(nome, x, kbps=80, laco=False):
    os.makedirs(SAIDA, exist_ok=True)
    if laco:
        VOLTAS[nome] = round(len(x) / SR, 6); c = seg(CAUDA); x = np.concatenate([x] * (1 + int(np.ceil(c / len(x)))))[:len(x) + c]
    arq = os.path.join(SAIDA, nome + '.mp3'); ca = 2 if x.ndim == 2 else 1; pico = float(np.abs(x).max())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ca), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', arq], input=x.astype('<f4').tobytes(), check=True)
    print(f'{nome:14s} {len(x) / SR:6.2f}s {"estéreo" if ca == 2 else "mono   "} pico {pico:.2f} média {20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9):6.1f} dB {os.path.getsize(arq) // 1024:4d} KB' + ('  volta %.3fs' % VOLTAS[nome] if laco else ''), flush=True)


# ------------------------------------------------------------------ motores: marcha lenta (_b) e giro alto (_a) de cada carro
def motor(nome, x, l, lo=None, hi=None, aperta=1.0, dis=.05, kb=72):
    x = filtro(x - x.mean(0), lo or 28, hi or 7000, 2); x = x / np.sqrt((x ** 2).mean())
    x = np.tanh(x * aperta * .42)                    # um pouco de peso, sem virar zumbido
    grava(nome, nivela(volta(x, l, dis, casa=True), rms=-15), kb, laco=True)


def m_flecha():
    b, a = le('motor0'), le('motor5')
    motor('m_flecha_b', np.tile(b, 3), 1.7, 35, 6500, 1.3); motor('m_flecha_a', np.tile(a, 4), 1.25, 60, 9000, 1.8)


def m_canhao():
    motor('m_canhao_b', le('0534', 13.8, 4.6), 3.0, 24, 5200, 1.4, .16); motor('m_canhao_a', anda(le('0534', 13.8, 4.6), 2.4), 1.35, 45, 7500, 2.0, .08)


def m_besouro():
    motor('m_besouro_b', anda(le('0603', .85, 1.2), .52), 1.5, 45, 4200, 1.5); motor('m_besouro_a', anda(le('0603', 2.95, 1.0), .72), .95, 60, 6000, 1.6)


def m_gatuno():
    motor('m_gatuno_b', le('0281', 11.0, 1.05), .62, 30, 6500, 1.3, .05); motor('m_gatuno_a', le('0281', 10.35, .72), .45, 60, 9000, 1.6, .05)


def m_brutus():
    motor('m_brutus_b', le('1147', 17.6, 3.0), 2.2, 22, 4200, 1.4, .08); motor('m_brutus_a', le('1147', 7.6, 1.5), .9, 34, 5200, 1.7, .08)


def m_foguete():
    r = le('1486', 2, 6); n = len(r); t = np.arange(n) / SR
    ronco = filtro(anda(np.tile(r, 2), .30)[:n], 45, 420, 2); ronco /= np.sqrt((ronco ** 2).mean()); sopro = filtro(r, 700, 5200, 2); sopro /= np.sqrt((sopro ** 2).mean())
    l = 2.4; zum = lambda f, g: g * np.sin(2 * np.pi * round(f * l) / l * t + .7 * np.sin(2 * np.pi * round(5 * l) / l * t))
    for nome, y in (('m_foguete_b', ronco * 1.0 + sopro * .16 + zum(410, .10) + zum(820, .05)), ('m_foguete_a', ronco * .62 + sopro * .55 + zum(930, .16) + zum(1860, .08) + zum(2790, .03))):
        grava(nome, nivela(volta(y, l, .25), rms=-15), 80, laco=True)


# ------------------------------------------------------------------ torcida e ambiente
def coro(vozes, dura, n, tom, atraso, ganho=(.4, 1), semente=1):
    """Muita gente a partir de pouca: repete as vozes com tom, instante e lugar sorteados."""
    r = np.random.default_rng(semente); y = np.zeros((seg(dura), 2))
    for _ in range(n):
        v = anda(vozes[int(r.integers(len(vozes)))], r.uniform(*tom)); i = seg(r.uniform(0, atraso)); v = v[:max(0, len(y) - i)]; p = r.uniform(.1, .9); g = r.uniform(*ganho)
        y[i:i + len(v)] += v[:, None] * np.array([np.cos(p * np.pi / 2), np.sin(p * np.pi / 2)]) * g
    return y


def multidao():
    r = np.random.default_rng(5); base = [le('3515', a, 15) for a in (4, 22, 41, 60, 78, 92)] + [le('0825', a, 15) for a in (3, 21, 40, 60)]; base = [env(b / np.sqrt((b ** 2).mean()), .5, .5) for b in base]
    y = coro(base, 16, 34, (.84, 1.2), 1.5, semente=5); pal = le('0021', 6, 15.5); y[:len(pal)] += filtro(pal, 300, 2200)[:, None] / np.sqrt((pal ** 2).mean()) * .9
    y = filtro(y, 140, 3600, 2)[seg(1.6):]; y = eco(y, 1.8, .55)[:len(y)][seg(.6):]
    grava('multidao', nivela(volta(y, 12, .9), rms=-19), 96, laco=True)


def gritos():
    v = [le('0236'), le('0237')]; v = [x / np.sqrt((x ** 2).mean()) for x in v]; pal = le('0021', 4, 7); pal /= np.sqrt((pal ** 2).mean())
    y = coro(v, 7.2, 46, (.58, 1.0), .75, semente=9); y = filtro(y, 130, 6500, 2); t = np.arange(len(y)) / SR; y *= np.interp(t, [0, .25, 1.2, 3.6, 7.2], [.5, 1, 1, .7, 0])[:, None]
    p = np.stack([pal, np.roll(pal, 7001)], 1); p *= np.interp(np.arange(len(p)) / SR, [0, .6, 2.2, 5, 7], [0, .3, 1, .9, 0])[:, None]
    grava('festa', nivela(env(eco(soma((y, 0, 1), (p, .1, 2.2)), 2.2, .42)[:seg(7.6)], .02, 1.4), rms=-14), 112)
    y = coro(v, 3.4, 22, (.62, 1.05), .35, semente=10); y *= np.interp(np.arange(len(y)) / SR, [0, .15, .8, 2.4, 3.4], [.4, 1, .85, .25, 0])[:, None]
    grava('viva', nivela(env(eco(filtro(y, 160, 5500, 2), 1.6, .45)[:seg(3.8)], .02, .9), rms=-17), 96)
    u = le('uuh'); u /= np.sqrt((u ** 2).mean()); y = coro([u], 3.2, 60, (.40, .92), .30, semente=11); y *= np.interp(np.arange(len(y)) / SR, [0, .3, 1.0, 2.6, 3.2], [.25, 1, .8, .15, 0])[:, None]
    grava('uuh', nivela(env(eco(filtro(y, 130, 2600, 2), 1.7, .42)[:seg(3.6)], .03, .9), rms=-16), 96)


def compasso(n, ini, l, dis=.04, folga=.018):
    """Volta de música: início e comprimento já escolhidos; acerta o comprimento na amostra em que a onda melhor se repete."""
    x = le(n, ini, l + folga + dis + 1.2, 2); m = filtro(x.mean(1), 60, 1800); w = seg(.9); a = m[:w]; k0, k1 = seg(l - folga), seg(l + folga)
    c = [(a * m[k:k + w]).sum() / np.sqrt((a * a).sum() * (m[k:k + w] ** 2).sum()) for k in range(k0, k1, 4)]; k = k0 + 4 * int(np.argmax(c))
    print('   compasso: %.3fs, encaixe %.2f' % (k / SR, max(c))); return volta(x[:k + seg(dis) + 1], k / SR, dis)


def batucada():
    grava('batucada', nivela(filtro(compasso('3384', 144.427, 16.792), 45, 9000, 2), rms=-17), 112, laco=True)


def tambores():
    x = le('guerra', canais=2); n = 60 / 130 * 32; x = np.concatenate([x, x[:seg(.2)]])[:seg(n + .06)]; y = volta(x, n, .02); m = len(y)       # 8 compassos a 130 BPM
    grava('tambores', nivela(filtro(eco(np.concatenate([y, y]), 1.1, .22)[m:2 * m], 35, 7000, 2), rms=-17), 104, laco=True)


def neon():
    grava('neon', nivela(filtro(compasso('neon', 216.596, 8.73), 40, 9000, 2), rms=-17), 104, laco=True)


def vento():
    x = le('0155', 1, 40); a = x[:seg(18)]; b = x[seg(20):seg(38)]; y = np.stack([a[:len(b)] + .4 * b, b + .4 * a[:len(b)]], 1); grava('vento', nivela(volta(filtro(y, 90, 3200, 2), 14, 2.5), rms=-20), 72, laco=True)


def pinguins():
    import zipfile
    z = zipfile.ZipFile(fonte('pinguim')); v = []
    for n in z.namelist():
        if n.endswith('.flac'):
            arq = os.path.join(CACHE, os.path.basename(n)); open(arq, 'wb').write(z.read(n)); x = le(arq); v.append(env(x / np.sqrt((x ** 2).mean()), .004, .04))
    L = 11.0; r = np.random.default_rng(4); y = np.zeros((seg(L), 2))
    for i in range(330):             # soma em círculo: já nasce emendado
        x = anda(v[int(r.integers(len(v)))], r.uniform(.55, 1.35)); k = (seg(r.uniform(0, L)) + np.arange(len(x))) % len(y); p = r.uniform(.05, .95); y[k] += x[:, None] * np.array([np.cos(p * np.pi / 2), np.sin(p * np.pi / 2)]) * r.uniform(.12, 1) ** 1.6
    y3 = eco(np.concatenate([y, y, y]), 1.5, .5, 5000)[len(y):2 * len(y)]; grava('pinguins', nivela(filtro(y3, 200, 6500, 2), rms=-20), 96, laco=True)
    f = np.zeros((seg(4.2), 2)); r = np.random.default_rng(6)
    for i in range(260):
        x = anda(v[int(r.integers(len(v)))], r.uniform(.62, 1.5)); t = r.beta(1.3, 2.6) * 3.6; k = seg(t); x = x[:len(f) - k]; p = r.uniform(.05, .95); f[k:k + len(x)] += x[:, None] * np.array([np.cos(p * np.pi / 2), np.sin(p * np.pi / 2)]) * r.uniform(.3, 1)
    grava('pinguins_festa', nivela(env(eco(filtro(f, 200, 7000, 2), 1.6, .4)[:seg(5)], .02, 1.0), rms=-15), 96)


# ------------------------------------------------------------------ bola, batidas e lances
def bola():
    for i, (t, v) in enumerate(((.29, 1.0), (2.40, .94), (10.68, .9))):
        x = env(le('1044', t, .34), .001, .15); grava(f'chute{i + 1}', nivela(soma((anda(x, v), 0, 1), (baque(150, 60, .16), .004, .5))), 72)
    x = env(le('1044', 10.68, .4), .001, .2); z = env(le('1801', .1, .7), .02, .3); bum = filtro(le('1807'), 40, 2600)
    grava('chutao', nivela(np.tanh(soma((anda(x, .78), 0, 1.0), (baque(170, 42, .38), .003, .95), (bum / np.abs(bum).max(), .004, .35), (z, .05, .35)) * 1.5)), 88)
    x = env(le('canhao', .34, 2.4), .002, 1.0); grava('canhao', nivela(np.tanh(soma((x / np.abs(x).max(), 0, 1.0), (baque(130, 32, .6), 0, .9), (anda(env(le('1044', 10.68, .4), .001, .2), .7), .004, .5)) * 1.6)), 88)
    for i, t in enumerate((.165, 5.935)):
        x = env(filtro(le('1045', t, .3), 70, 5000), .001, .14); grava(f'quique{i + 1}', nivela(soma((x / np.abs(x).max(), 0, 1), (baque(130, 70, .1), .002, .35))), 64)
    a = anda(env(le('3590', 5.695, 2.2), .001, 1.0), .60); b = anda(env(le('3589', .175, 1.5), .001, .8), .43); grava('trave', nivela(env(soma((filtro(a, 120, 5000), 0, 1.0), (filtro(b, 90, 3500), .002, .7), (baque(140, 70, .14), 0, .5))[:seg(2.0)], .001, 1.4)), 80)
    x = le('2460', .1, .5); y = filtro(le('0655', .22, .35), 50, 1500); grava('defesa', nivela(soma((env(x / np.abs(x).max(), .001, .2), 0, .8), (env(y / np.abs(y).max(), .001, .2), .002, .9), (baque(120, 60, .14), 0, .4))), 72)


def batidas():
    lata = le('batida'); lata = env(lata / np.abs(lata).max(), .001, .2); chapa = le('1771', .04, .9); chapa /= np.abs(chapa).max(); barras = le('1776', .05, 1.4); barras /= np.abs(barras).max()
    porta = [env(le('0655', t, .4), .001, .2) for t in (.22, 6.96, 10.21)]; porta = [p / np.abs(p).max() for p in porta]
    grava('batida1', nivela(np.tanh(soma((porta[0], 0, 1), (anda(lata, .9), .004, .55), (env(anda(chapa, 1.1), .001, .4), .01, .22)) * 1.4)), 80)
    grava('batida2', nivela(np.tanh(soma((anda(porta[1], .92), 0, 1), (anda(lata, .74), .003, .6), (env(anda(barras, 1.25), .001, .5), .015, .24)) * 1.4)), 80)
    grava('batida3', nivela(np.tanh(soma((anda(porta[2], 1.08), 0, 1), (anda(lata, 1.12), .002, .5), (env(anda(chapa, .8), .001, .5), .02, .20)) * 1.4)), 80)
    grava('batidao', nivela(np.tanh(soma((anda(porta[0], .72), 0, 1), (anda(porta[1], .85), .03, .6), (anda(lata, .55), .004, .9), (anda(barras, .8), .03, .40), (baque(110, 34, .45), 0, .8)) * 1.7)), 88)
    p = [env(le('0971', t, .4), .001, .22) for t in (.31, 4.41)]; p = [q / np.abs(q).max() for q in p]
    grava('parede', nivela(np.tanh(soma((anda(p[0], .85), 0, 1), (anda(lata, .62), .003, .35), (baque(120, 48, .2), 0, .4)) * 1.3)), 72)


def lances():
    z1, z2, z3 = le('1796'), le('1801'), le('1798'); trava = le('1506', .80, .3); trava /= np.abs(trava).max(); chave = le('3061', .03, .5); chave /= np.abs(chave).max()
    grava('bote', nivela(env(soma((anda(z3 / np.abs(z3).max(), .72), 0, 1), (anda(filtro(z1, 200, 4000), 1.3), .02, .5)), .005, .2)), 72)
    grava('mergulho', nivela(env(anda(z1, .9), .01, .3)), 64)
    a = env(anda(le('3590', 5.695, 1.0), 1.15), .001, .7); grava('roubo', nivela(soma((anda(z2 / np.abs(z2).max(), 1.25), 0, .8), (trava, .17, .9), (a / np.abs(a).max(), .185, .30), (baque(190, 80, .12), .17, .6))), 80)
    grava('domina', nivela(soma((anda(trava, .8), .02, .7), (filtro(env(chave, .001, .3), 80, 1800), 0, .8), (baque(180, 90, .1), 0, .5))), 64)
    ar = le('1486', 3, 3); ar /= np.sqrt((ar ** 2).mean()); n = seg(1.0); t = np.arange(n) / SR
    s = filtro(ar[:n], 500, 7000) * np.interp(t, [0, .04, .25, 1], [0, 1, .5, 0]) + filtro(anda(ar, .35)[:n], 50, 500) * np.interp(t, [0, .06, .4, 1], [0, 1.6, .9, 0]); grava('turbo', nivela(np.tanh(soma((s, 0, .5), (baque(90, 38, .5), 0, .8)))), 80)
    ar = le('1486', 7, 6); ar /= np.sqrt((ar ** 2).mean()); g = anda(ar, .3); y = filtro(g, 45, 700, 2)[:seg(3.2)] * 1.3 + filtro(ar, 900, 6500, 2)[:seg(3.2)] * .45; grava('turbo_v', nivela(volta(y, 2.4, .4), rms=-17), 80, laco=True)
    n = seg(.55); t = np.arange(n) / SR; q = np.cumsum(np.interp(t, [0, .32, .55], [240, 980, 1240])) / SR; e = np.interp(t, [0, .03, .32, .55], [0, 1, .8, 0]); z = (np.sin(2 * np.pi * q) + .5 * np.sin(4 * np.pi * q) + .33 * np.sin(6 * np.pi * q) + .2 * np.sin(10 * np.pi * q)) * e
    grava('pastilha', nivela(env(soma((filtro(z, 200, 6000), 0, .35), (filtro(ar[:n], 1200, 8000) * e, 0, .25), (anda(trava, 1.3), 0, .4)), .002, .15)), 72)
    b = env(le('1827', .04, .36), .003, .06); grava('pede', nivela(eco(b, .5, .16)[:seg(.6)]), 72)


def chao():
    x = le('2370', .55, 1.7); grava('derrapa', nivela(volta(filtro(x, 250, 7000, 2), 1.2, .22), rms=-17), 72, laco=True)
    x = le('1284', 6, 8); grava('terra', nivela(volta(np.tanh(filtro(x / np.sqrt((x ** 2).mean()), 130, 5200, 2) * .8), 3.0, .5), rms=-18), 72, laco=True)
    x = le('1284', 9, 8); ar = le('1486', 12, 8); y = filtro(anda(x, 1.35), 1300, 9000, 2); m = min(len(y), len(ar)); y = y[:m] / np.sqrt((y[:m] ** 2).mean()) + .35 * filtro(ar[:m], 1500, 7000) / np.sqrt((ar[:m] ** 2).mean()); grava('gelo', nivela(volta(y, 2.6, .5), rms=-20), 72, laco=True)


# ------------------------------------------------------------------ juiz, buzinas e cerimônia
def juiz():
    a = lambda t, d: env(le('1017', t, d), .004, .03)
    grava('apito1', nivela(eco(a(2.255, .24), .9, .28)[:seg(1.0)], pico=.8), 80)
    grava('apito2', nivela(eco(a(.31, .56), 1.1, .28)[:seg(1.5)], pico=.8), 80)
    grava('apito3', nivela(eco(le('1017', 7.61, 1.22), 1.3, .28)[:seg(2.3)], pico=.8), 80)


def buzinas():
    b = env(le('1049', .02, 1.36), .004, .08); b /= np.abs(b).max(); y = soma((b, 0, 1), (anda(b, .84), .01, .7), (anda(b, .67), .0, .6)); grava('buzina', nivela(env(eco(filtro(y, 110, 5200), 2.2, .35)[:seg(3.2)], .003, 1.2), pico=.9), 96)
    n = le('0261', .05, 3.2); n = env(n / np.abs(n).max(), .05, .7); y = soma((anda(n, 1.5), 0, .8), (anda(n, 1.0), 0, .8), (anda(n, 2.25), .02, .3)); grava('trombeta', nivela(env(eco(filtro(y, 70, 3200), 2.0, .35)[:seg(3.4)], .02, 1.1), pico=.9), 96)
    g = le('1483', .12, 5); grava('gongo', nivela(env(eco(filtro(g, 50, 6000), 1.6, .2)[:seg(4.4)], .001, 1.6)), 88)
    p = [filtro(le(i), 40, 3200) for i in ('1807', '1808')]; p = [q / np.abs(q).max() for q in p]; e = [anda(p[i % 2], v) for i, v in enumerate((.42, .55, .36, .6, .48))]; y = soma(*[(q, t, g) for q, t, g in zip(e, (0, .27, .62, .86, 1.3), (1, .8, .95, .6, .85))]); grava('fogos', nivela(np.tanh(eco(y, 2.0, .5, 2600)[:seg(3.4)] * 2.2)), 88)
    t1, t2 = le('2338', .09, 1.1), le('2339', .1, 1.6); t1 /= np.abs(t1).max(); t2 /= np.abs(t2).max(); grava('conta', nivela(soma((env(t1, .001, .5), 0, 1), (baque(110, 52, .3), 0, .5))), 72)
    c = env(le('2311', .03, 2.4), .001, 1.6); grava('vai', nivela(soma((env(anda(t2, .85), .001, .7), 0, 1), (baque(120, 40, .5), 0, .7), (c / np.abs(c).max(), .005, .35))), 88)
    f = le('fanfarra', .15, 2.75, 2); r = le('2402', .3, 1.9); grava('taca', nivela(env(eco(soma((env(r / np.abs(r).max(), .3, .1), 0, .5), (f / np.abs(f).max(), 1.55, 1.0), (c / np.abs(c).max(), 1.6, .3)), 1.8, .28)[:seg(5.6)], .02, .8)), 104)


def telas():
    k = le('3061', .03, .3); grava('clique', nivela(env(anda(filtro(k, 250, 9000), 1.5), .001, .08), pico=.7), 64)
    w = le('0964', .31, .5); grava('troca', nivela(env(filtro(w, 120, 9000), .004, .12), pico=.7), 72)
    p = env(le('0655', .22, .45), .001, .25); grava('confirma', nivela(soma((p / np.abs(p).max(), 0, 1), (anda(le('1506', .80, .3), .9), .05, .5)), pico=.85), 72)
    x = le('musica', canais=2); grava('musica', nivela(volta(np.concatenate([x, x[:seg(.3)]]), len(x) / SR, .02), rms=-17), 104, laco=True)


def oficina():
    """Capô, chave de impacto, guincho de corrente, motor encaixando, partida e moedas."""
    um = lambda x: x / np.abs(x).max()
    trava = um(env(le('1506', .80, .3), .001, .12)); tampa = um(env(le('0119'), .001, .12)); mala = um(env(le('1512', 6.45, .5), .002, .25)); chapa = um(env(le('1771', .04, 1.0), .001, .8)); ar = le('1486', 5, 3); ar /= np.sqrt((ar ** 2).mean())
    n = seg(1.0); t = np.arange(n) / SR; sopro = filtro(ar[:n], 900, 6500) * np.interp(t, [0, .10, .30, .75, 1.0], [0, .15, .9, .35, 0]); range_ = filtro(anda(um(le('1512', .05, .35)), .55)[:seg(.6)], 90, 2600)
    grava('capo', nivela(env(soma((trava, 0, .9), (anda(tampa, 1.25), .015, .55), (um(env(range_, .02, .25)), .10, .35), (sopro, .10, .16), (baque(150, 80, .10), .82, .55), (anda(trava, .7), .80, .5)), .001, .1)), 80)
    x = le('0964', 4.35, .60); y = le('0965', .15, .42); grava('chave', nivela(env(soma((um(filtro(x, 90, 9000)), 0, 1), (um(filtro(y, 90, 9000)), .56, .8)), .004, .08)), 80)
    x = le('1133', 6.0, 1.25); grava('guincho', nivela(env(um(filtro(x, 140, 8500)), .03, .3)), 72)
    grava('encaixe', nivela(np.tanh(soma((mala, 0, 1.0), (anda(tampa, .8), .004, .8), (anda(chapa, .85), .006, .30), (anda(trava, .8), .11, .55), (baque(120, 36, .45), 0, .95)) * 1.5)), 88)
    x = le('0872', .42, .95); grava('arranque', nivela(env(um(filtro(x, 80, 7000)), .01, .12)), 80)
    x = le('0193', .13, .95); y = le('0194', 5.95, .6); grava('moedas', nivela(env(soma((um(filtro(x, 300)), 0, 1), (um(filtro(y, 300)), .16, .7)), .001, .3)), 80)


def mundo():
    """Mundo aberto: buzinas de época, mar, bichos, sino e coisas quebrando."""
    um = lambda x: x / np.abs(x).max()
    grava('ahuga', nivela(env(filtro(le('2542', .02, 1.4), 90, 7500), .004, .16), pico=.85), 72)
    b = um(le('0258', .30, 1.02)); n = seg(.95 / 1.0); x = b[:n] + anda(np.concatenate([b, b]), .794)[:n] * .9; grava('dupla', nivela(volta(filtro(x, 160, 5200, 2), .80, .06, casa=True), rms=-15), 72, laco=True)
    b = um(le('0850', 4.7, 1.9)); grava('fina', nivela(volta(filtro(anda(b, 1.22), 260, 6500, 2), .90, .06, casa=True), rms=-16), 64, laco=True)
    grava('mar', nivela(volta(filtro(le('0265', 8, 26.5), 60, 6500, 2), 22, 3), rms=-20), 56, laco=True)
    x = filtro(le('2749', 96, 24.5), 900, 9500, 3); grava('passaros', nivela(volta(x, 21, 2.5), rms=-22), 64, laco=True)
    grava('cigarras', nivela(volta(filtro(le('3002', 9, 10.5), 1800, 9500, 2), 8.5, 1.5), rms=-22), 56, laco=True)
    x = filtro(le('1020', 15.0, 13.4), 1500, 9500); y = filtro(le('1470', 20, 13.4), 1500, 8000); grava('grilos', nivela(volta(um(x)[:len(y)] + um(y)[:len(x)] * .16, 11.2, .9), rms=-23), 56, laco=True)
    x = le('0830', .0, 9.0); e = np.convolve(np.abs(x), np.ones(900) / 900, 'same'); k = int(np.argmax(e[:seg(2.4)])); k = max(0, k - seg(.07)); grava('sino', nivela(env(filtro(x[k:k + seg(6.2)], 60, 7000), .004, 3.2), pico=.8), 64)
    c = le('0516', 3.95, 1.0); g = le('1299', .98, .5); grava('madeira', nivela(env(soma((um(filtro(c, 80, 8000)), 0, 1), (um(g), .0, .55), (um(anda(g, .8)), .11, .35)), .001, .3)), 72)
    v = le('2681', 11.55, .9); p = le('1022', 16.35, .8); grava('caco', nivela(env(soma((um(filtro(anda(v, .72), 200, 6500)), 0, .75), (um(p), 0, .9), (baque(130, 60, .12), 0, .4)), .001, .35)), 72)
    x = le('0487', 5.9, .8); grava('garrafa', nivela(env(filtro(x, 300, 10000), .001, .3), pico=.8), 64)


FAZ = dict(motores=lambda: [f() for f in (m_flecha, m_canhao, m_besouro, m_gatuno, m_brutus, m_foguete)], multidao=multidao, gritos=gritos, batucada=batucada, tambores=tambores, neon=neon, vento=vento, pinguins=pinguins,
           bola=bola, batidas=batidas, lances=lances, chao=chao, juiz=juiz, buzinas=buzinas, telas=telas, oficina=oficina, mundo=mundo)

if __name__ == '__main__':
    if os.path.exists(VOLTAS_JS):
        VOLTAS.update(json.loads(open(VOLTAS_JS, encoding='utf-8').read().split('=', 1)[1].strip().rstrip(';')))
    for q in [a for a in sys.argv[1:] if a in FAZ] or list(FAZ):
        FAZ[q]()
    open(VOLTAS_JS, 'w', encoding='utf-8').write('// Duração exata, em segundos, de cada som que toca em volta. Escrito por arte/sons.py.\nexport const VOLTAS = ' + json.dumps(dict(sorted(VOLTAS.items())), indent=1) + ';\n')
    print('total: %d KB em %d arquivos' % (sum(os.path.getsize(os.path.join(SAIDA, f)) for f in os.listdir(SAIDA)) // 1024, len(os.listdir(SAIDA))))
