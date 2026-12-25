"""Sons de derrapagem por tipo de veículo: derivados das três gravações CC0 já no jogo (ver CREDITOS.md) e de síntese.
Uso: python3 arte/derrapagens.py  (grava app/src/main/res/raw/sfx_skid_{offroad,truck,steel,track,air}.ogg)"""
import numpy as np, subprocess, os
SR = 44100
RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'src', 'main', 'res', 'raw')
T, X = int(3.6 * SR), int(.45 * SR)
N = T + X
def load(name):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{RAW}/sfx_skid_{name}.ogg', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).astype(float)
def speed(y, r, n=N, start=0):
    """Toca a gravação (que é um laço) na velocidade r: r < 1 deixa mais grave."""
    pos = (start + np.arange(n) * r) % len(y)
    return np.interp(pos, np.arange(len(y) + 1), np.append(y, y[0]))
def band(y, lo, hi):
    Y = np.fft.rfft(y); f = np.fft.rfftfreq(len(y), 1 / SR)
    Y *= (1 / (1 + (lo / (f + 1e-3)) ** 6)) * (1 / (1 + (f / hi) ** 6))
    return np.fft.irfft(Y, len(y))
def unit(y): return y / (y.std() + 1e-12)
def noise(lo, hi, seed): return unit(band(np.random.default_rng(seed).standard_normal(N), lo, hi))
def slow(rate, seed, lo):
    """Envoltória aleatória lenta entre lo e 1."""
    e = noise(.05, rate, seed); e = (e - e.min()) / (e.max() - e.min()); return lo + (1 - lo) * e
def hits(rate, ms, seed):
    """Pancadas em instantes irregulares (sem período fixo, para não soar como hélice)."""
    r = np.random.default_rng(seed); d = np.zeros(N); k = 0; L = int(SR * ms / 1000)
    shape = np.exp(-np.arange(L) / (L / 4)) * np.minimum(1, np.arange(L) / 60)
    while True:
        k += max(400, int(r.gamma(4, SR / rate / 4)))
        if k + L >= N: return d
        d[k:k + L] += shape * r.uniform(.5, 1)
def ring(freqs, seed):
    """Tons metálicos (parciais sem relação harmônica) com altura oscilando ao acaso."""
    t = np.zeros(N)
    for i, (f, a) in enumerate(freqs):
        fi = f * (1 + .012 * noise(.05, 6, seed + i) + .004 * noise(20, 300, seed + 40 + i))
        t += a * np.sin(2 * np.pi * np.cumsum(fi) / SR) * slow(5 + i, seed + 80 + i, .2)
    return unit(t)
def save(name, y):
    a = np.linspace(0, np.pi / 2, X); out = y[:T].copy(); out[:X] = y[:X] * np.sin(a) + y[T:] * np.cos(a)   # laço sem emenda
    ref = load('heavy'); out = out - out.mean(); out *= ref.std() / out.std()
    pk = np.abs(out).max()
    if pk > .95: out = np.tanh(out / .8) * .8
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4', f'{RAW}/sfx_skid_{name}.ogg'], input=out.astype(np.float32).tobytes(), check=True)
    print(name, 'rms %.3f pico %.2f' % (out.std(), np.abs(out).max()))
asf, pes, solto = load('asphalt'), load('heavy'), load('loose')
# fora de estrada (pneu grande de cravos): guincho rebaixado, ronco dos cravos raspando aos trancos
save('offroad', .7 * unit(speed(asf, .68)) + .7 * unit(speed(pes, .85, start=9000)) + .75 * noise(90, 420, 1) * (.35 + hits(26, 45, 2)) + .25 * noise(900, 2600, 3) * slow(8, 4, .2))
# cavalo mecânico (Jacaré): pneus duplos de carreta, gemido muito grave que "quica" e chiado de ar da borracha arrastada
gemido = unit(band(speed(pes, .55) + .6 * speed(asf, .40, start=20000), 70, 2400))
save('truck', gemido * (.45 + .9 * np.clip(hits(9, 130, 5), 0, 1)) + .9 * noise(40, 170, 6) * (.3 + hits(9, 160, 5)) + .3 * ring([(212, 1), (318, .7), (437, .4)], 7) + .22 * noise(1500, 5000, 8) * slow(3, 9, .3))
# rodas de aço (locomotiva): ferro raspando no asfalto
save('steel', .8 * ring([(2310, 1), (3170, .8), (4390, .55), (5630, .3), (1270, .35)], 10) + .8 * noise(1800, 8000, 11) * slow(40, 12, .25) + .45 * noise(200, 900, 13) * (.4 + hits(14, 40, 14)))
# esteira (meia-lagarta): sapatas batendo e arrastando pedrisco
clank = ring([(640, 1), (1130, .7), (1870, .5)], 15) * hits(22, 35, 16)
save('track', 1.5 * unit(clank) + .8 * unit(speed(solto, .7)) + .6 * noise(60, 300, 17) * (.3 + hits(22, 50, 16)))
# flutuante (sem pneu): só o ar sendo empurrado de lado
save('air', noise(250, 1400, 18) * slow(2.5, 19, .45) + .5 * noise(1800, 6000, 20) * slow(4, 21, .3) + .25 * noise(60, 220, 22))
