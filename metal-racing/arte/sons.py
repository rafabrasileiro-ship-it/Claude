#!/usr/bin/env python3
"""Efeitos sonoros do jogo: recorta, filtra e mistura gravações CC0 do Freesound.

uso: python -I sons.py <pasta dos originais> <pasta de saída> [nome ...]
A pasta dos originais tem uma subpasta por número do Freesound com o arquivo .ogg dentro.
Saída: um WAV mono de 16 bits, 44,1 kHz, por efeito (os nomes são os que AudioEngine.java lê)."""
import glob, os, subprocess, sys, wave
import numpy as np

R = 44100
ORIG, OUT = sys.argv[1], sys.argv[2]


def t(num, a, b, db=0., hp=0, lp=0, tom=1., sobe=.002, desce=.05, em=0., cai=0.):
    """Trecho [a, b] s da gravação `num`: ganho db, corte de graves/agudos, tom, rampas de entrada e saída, posição na mistura, queda exponencial em `cai` s."""
    f = glob.glob(os.path.join(ORIG, str(num), '*.ogg'))[0]
    fil = ['atrim=start=%.4f:end=%.4f' % (a, b), 'asetpts=N/SR/TB']
    if hp: fil += ['highpass=f=%d:p=2' % hp]
    if lp: fil += ['lowpass=f=%d:p=2' % lp]
    if tom != 1.: fil += ['asetrate=%d' % round(R * tom), 'aresample=%d' % R]
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'aresample=%d,aformat=channel_layouts=mono,' % R + ','.join(fil), '-f', 'f32le', '-ar', str(R), '-ac', '1', '-'], stdout=subprocess.PIPE, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    n = len(x); i = max(1, int(sobe * R)); o = min(n, max(1, int(desce * R)))
    x = x * np.minimum(1., np.arange(n) / i)
    if cai: x *= np.exp(-np.arange(n) / R / cai)
    x[n - o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    return x * 10 ** (db / 20), int(em * R)


def norma(p, db=0.):
    """Leva o pico do trecho a 0 dB (+ db): assim as misturas não dependem do volume da gravação."""
    x, em = p; return x / max(1e-9, np.abs(x).max()) * 10 ** (db / 20), em


def junta(partes, aperta=1., pico=.9):
    """Soma os trechos; `aperta` > 1 comprime os picos (mais corpo); normaliza."""
    n = max(len(x) + em for x, em in partes); y = np.zeros(n)
    for x, em in partes: y[em:em + len(x)] += x
    y /= np.abs(y).max()
    if aperta > 1: y = np.tanh(y * aperta) / np.tanh(aperta)
    k = np.nonzero(np.abs(y) > .002)[0]; y = y[:k[-1] + 1]; y[-220:] *= np.linspace(1, 0, min(220, len(y)))
    return y / np.abs(y).max() * pico


SONS = {
    # um tiro de M60 com o ferrolho e a fita de munição batendo
    'tiro_m60': lambda: junta([norma(t(882745, .098, .42, hp=70, desce=.24)), norma(t(538302, .105, .20, hp=90, desce=.06), -9)], 2.2),
    # um tiro de calibre .50
    'tiro_50': lambda: junta([norma(t(668071, .018, .36, hp=45, desce=.22)), norma(t(239138, .455, .75, hp=45, lp=2500, desce=.2), -5)], 2.6),
    # lança-foguetes: estampido e o sopro do míssil indo embora
    'missil': lambda: junta([norma(t(249298, 7.865, 9.3, hp=50, desce=.9, cai=.6)), norma(t(857959, 0, 1.5, hp=120, sobe=.03, desce=.9), -9)], 1.6),
    # os dois tubos do morteiro, um logo depois do outro
    'morteiro': lambda: junta([norma(t(163458, .008, .42, desce=.2)), norma(t(163458, .008, .42, tom=.9, desce=.2, em=.105), -2), norma(t(184382, 6.0, 6.75, hp=50, desce=.5, cai=.3), -7)], 1.7),
    # explosão e os pedaços de lataria caindo
    'explosao': lambda: junta([norma(t(171971, 0, 1.5, hp=32, desce=.8, cai=.5)), norma(t(165808, 2.165, 4.0, hp=32, desce=.9), -5), norma(t(587443, .04, 1.5, hp=300, desce=.5, em=.38), -15)], 1.6),
    # cunhete de munição cheio dando uma chacoalhada
    'municao': lambda: junta([norma(t(240329, 1.325, 1.50, hp=150, desce=.12), -9), norma(t(531074, 1.085, 1.50, hp=300, sobe=.008, desce=.08)), norma(t(337236, 11.31, 11.75, hp=700, sobe=.01, desce=.2, em=.015), -7), norma(t(531074, 27.70, 27.92, hp=300, sobe=.005, desce=.1, em=.40), -3)], 2.2),
    # chave de impacto da oficina
    'reparo': lambda: junta([norma(t(349398, .035, .60, hp=80, desce=.05))], 1.5),
    # caixa registradora e saco de moedas
    'dinheiro': lambda: junta([norma(t(184438, .092, 1.25, hp=160, desce=.6)), norma(t(565700, .12, .85, hp=500, sobe=.05, desce=.4, em=.02), -7)], 1.6),
    # bala na lataria
    'bala_lata': lambda: junta([norma(t(399550, .112, .34, hp=260, desce=.17))], 1.6),
    'nitro': lambda: junta([norma(t(404333, .01, 2.1, hp=45, desce=1.1)), norma(t(413312, .02, 1.7, lp=700, hp=40, desce=1.), -7)], 1.5),
    # contagem na bigorna
    'bigorna': lambda: junta([norma(t(270588, .427, .95, desce=.2))], 1.5),
    # buzina de ar na largada
    'buzina': lambda: junta([norma(t(131930, .335, 1.02, sobe=.004, desce=.05)), norma(t(131930, 1.98, 2.45, sobe=.05, desce=.25, em=.635)), norma(t(546528, .06, 1.35, hp=70, sobe=.02, desce=.35), -4)], 1.3),
    'emp': lambda: junta([norma(t(881278, 0, 1.5, desce=.8)), norma(t(675760, 1.5, 2.3, hp=700, desce=.5), -8)], 1.5),
    'batida': lambda: junta([norma(t(151624, 0, .54, hp=45, desce=.2)), norma(t(488589, .118, .7, hp=60, desce=.35), -5), norma(t(587443, 8.09, 8.6, hp=500, desce=.3, em=.03), -14)], 1.6),
    # mina largada no chão e armada
    'mina': lambda: junta([norma(t(835169, .035, .42, tom=.74, hp=70, desce=.2)), norma(t(182275, .235, .46, hp=200, desce=.12, em=.3), -3)], 1.4),
    # tambor de óleo despejando
    'oleo': lambda: junta([norma(t(524817, .01, .62, hp=40, desce=.3), -2), norma(t(807962, .08, 1.25, hp=90, sobe=.02, desce=.6, em=.05))], 1.4),
    # napalm pegando fogo
    'napalm': lambda: junta([norma(t(855898, 0, 1.2, hp=40, desce=.6)), norma(t(674902, .42, 2.0, hp=40, sobe=.05, desce=1.1, em=.03, cai=.8), -4)], 1.5),
    # oficina: trinco e capô subindo; capô batendo; talha de corrente; peça pesada encaixando; partida do motor; solda; roda caindo no chão
    'capo_abre': lambda: junta([norma(t(630546, .0, 1.15, hp=70, desce=.35)), norma(t(865230, 6.70, 7.05, hp=60, desce=.2), -8)], 1.7),
    'capo_bate': lambda: junta([norma(t(655895, .86, 1.75, hp=38, desce=.5)), norma(t(579215, .86, 1.36, hp=60, desce=.3, em=.09), -7)], 1.8),
    'talha': lambda: junta([norma(t(453383, 5.20, 6.95, hp=120, sobe=.12, desce=.45)), norma(t(453383, 3.0, 4.6, hp=60, lp=1800, sobe=.25, desce=.6), -7)], 1.8),
    'encaixe': lambda: junta([norma(t(151624, 0, .5, hp=38, lp=1400, tom=.82, desce=.3)), norma(t(835169, .035, .42, tom=.62, hp=90, desce=.25), -4), norma(t(655895, .95, 1.4, hp=38, tom=.85, desce=.3), -5)], 1.9),
    'partida': lambda: junta([norma(t(410137, 2.80, 3.74, hp=80, desce=.12), -5), norma(t(413906, 13.4, 15.4, hp=38, tom=.92, sobe=.10, desce=1.15, em=.62, cai=1.1))], 2.0),
    'solda': lambda: junta([norma(t(393820, 5.62, 7.02, hp=180, sobe=.01, desce=.25))], 1.5),
    'roda': lambda: junta([norma(t(151624, 0, .34, hp=34, lp=420, tom=.7, desce=.25)), norma(t(151624, 0, .3, hp=34, lp=380, tom=.78, desce=.22, em=.27), -9)], 1.6),
    # interruptor de painel
    'clique': lambda: junta([norma(t(795663, .0275, .16, hp=250, desce=.1))], 1.2),
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); tot = 0
    for nome in (sys.argv[3:] or SONS):
        y = SONS[nome](); tot += len(y)
        w = wave.open(os.path.join(OUT, nome + '.wav'), 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
        w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
        e = np.sqrt(np.convolve(y ** 2, np.ones(2205) / 2205, 'same')); print('%-10s %.2f s  pico %.2f  corpo %.1f dB  começo %.0f ms' % (nome, len(y) / R, np.abs(y).max(), 20 * np.log10(e.max()), 1000 * np.nonzero(np.abs(y) > .25)[0][0] / R))
    print('total %.1f s' % (tot / R))
