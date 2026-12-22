#!/usr/bin/env python3
"""Grava as vozes em inglês do app com o Kokoro-82M (Apache 2.0: uso comercial liberado).

Uso:
  npx tsx scripts/audio-jobs.ts                         # lista todo texto que o app fala (por pacote)
  python scripts/generate-audio.py [--workers 4]        # grava só o que falta e refaz os índices
  python scripts/generate-audio.py --index-only         # só refaz src/audio/packs/*

Cada personagem tem voz própria (scripts/voices.json). Falas curtas são sintetizadas em grupo (o modelo rende melhor)
e cortadas nos silêncios com os tempos reais de cada fonema, que também dão o instante exato de cada palavra.
Saída: src/audio/clips/*.ogg (Opus) e src/audio/packs/*.ts (um índice por nível, carregado só quando preciso).
"""
import argparse, hashlib, json, os, re, subprocess, sys, unicodedata
from pathlib import Path
import multiprocessing as mp

ROOT = Path(__file__).resolve().parent.parent
CLIPS = ROOT / "src/audio/clips"
PACKS = ROOT / "src/audio/packs"
JOBS = ROOT / "scripts/audio-jobs.json"
CACHE = ROOT / "scripts/audio-cache.json"       # arquivo -> [duração_ms, [início de cada palavra em ms]]
CAST = {k: v for k, v in json.loads((ROOT / "scripts/voices.json").read_text()).items() if k != "_"}
SAY = {k: v for k, v in json.loads((ROOT / "scripts/pronounce.json").read_text()).items() if k != "_"}
SR = 24000
FRAME = 600                                      # amostras por quadro de duração do Kokoro
BITRATE = "16k"
MASTERS = os.environ.get("TL_MASTERS")          # pasta opcional para as matrizes em FLAC
MAX_PS = 230                                     # fonemas por grupo
TERMINAL = ".!?…"

def sig(voice):
    return json.dumps(CAST[voice], sort_keys=True)

def clip_name(voice, text):
    return hashlib.sha1(f"{voice}|{sig(voice)}|{text}".encode()).hexdigest()[:12] + ".ogg"

def spoken(text):
    """Texto entregue ao sintetizador (aspas curvas e travessões viram pontuação simples)."""
    t = unicodedata.normalize("NFC", text).replace("’", "'").replace("“", "").replace("”", "").replace('"', "").replace(" — ", ", ").replace("–", "-")
    t = t.strip()
    if t and t[-1] not in TERMINAL:
        t = t.rstrip(",;:") + "."
    return t

# ───────────────────────── processo de síntese ─────────────────────────
_S = {}
def _init(threads):
    import warnings; warnings.filterwarnings("ignore")
    import torch
    torch.set_num_threads(threads)
    from kokoro import KPipeline
    pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    for w, ps in SAY.items():
        pipe.g2p.lexicon.golds[w] = ps
        pipe.g2p.lexicon.golds[w.lower()] = ps
    _S["pipe"] = pipe; _S["torch"] = torch; _S["mix"] = {}

def _voice(v):
    if v not in _S["mix"]:
        _S["mix"][v] = sum(w * _S["pipe"].load_single_voice(n) for n, w in CAST[v]["mix"].items())
    return _S["mix"][v]

def phon(text):
    """Fonemas do texto e, para cada palavra escrita (separada por espaço), a posição onde ela começa."""
    pipe = _S["pipe"]; vocab = pipe.model.vocab
    words = spoken(text).split()
    out = ""; starts = []
    _, toks = pipe.g2p(" ".join(words))
    group = ""; groups = []
    for t in toks:
        group += "".join(c for c in (t.phonemes or "") if c in vocab)
        if t.whitespace:
            groups.append(group); group = ""
    groups.append(group)
    if len(groups) != len(words):                 # o G2P juntou/separou palavras: faz uma a uma
        groups = []
        for w in words:
            _, tk = pipe.g2p(w)
            groups.append("".join(c for t in tk for c in (t.phonemes or "") if c in vocab))
    for g in groups:
        if out: out += " "
        starts.append(len(out)); out += g
    return out, starts

def _synth(ps, voice, speed):
    pack = _voice(voice)
    r = _S["pipe"].model(ps, pack[min(len(ps), 510) - 1], speed, return_output=True)
    return r.audio.numpy(), r.pred_dur.numpy()

def _finish(voice, text, audio, marks, dest):
    """Corta silêncio, aplica o timbre, normaliza o volume e grava em Opus. Devolve (duração, marcas)."""
    import numpy as np
    from scipy.signal import resample_poly
    s = CAST[voice]["shift"]
    if abs(s - 1) > 1e-3:
        audio = resample_poly(audio, 100, int(round(100 * s))); marks = [m / s for m in marks]
    env = np.abs(audio); peak = env.max() or 1
    k = SR // 200
    smooth = np.convolve(env, np.ones(k) / k, "same")
    on = np.nonzero(smooth > peak * 0.012)[0]
    a = max(0, on[0] - int(0.025 * SR)) if len(on) else 0
    b = min(len(audio), on[-1] + int(0.07 * SR)) if len(on) else len(audio)
    audio = audio[a:b].astype(np.float64)
    voiced = np.abs(audio) > np.abs(audio).max() * 0.05
    rms = np.sqrt((audio[voiced] ** 2).mean()) if voiced.any() else 1
    audio = audio * min(0.135 / rms, 0.94 / (np.abs(audio).max() or 1) * 1.35)
    audio = np.tanh(audio * 1.02)                 # limita picos sem estalar
    f = int(0.006 * SR); audio[:f] *= np.linspace(0, 1, f); audio[-f:] *= np.linspace(1, 0, f)
    audio = np.concatenate([audio, np.zeros(int(0.05 * SR))])
    if MASTERS:                                   # matriz sem perda: permite trocar de codec sem regravar
        import soundfile as sf
        sf.write(str(Path(MASTERS) / (dest.stem + ".flac")), audio.astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", "-c:a", "libopus", "-b:a", BITRATE,
                    "-vbr", "on", "-application", "voip", "-frame_duration", "60", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", str(dest)],
                   input=audio.astype(np.float32).tobytes(), check=True)
    n = len(text.split())
    ms = [int(max(0, round((m - a) / SR * 1000))) for m in marks][:n]
    return [int(len(audio) / SR * 1000), ms]

def run_group(args):
    """Sintetiza um grupo de falas da mesma voz e corta uma a uma."""
    voice, texts = args
    import numpy as np
    c = CAST[voice]; speed = c["speed"] / c["shift"]
    items = []; ps = ""
    for t in texts:
        p, st = phon(t)
        if ps: ps += " "
        items.append((t, len(ps), len(ps) + len(p), [len(ps) + x for x in st])); ps += p
    audio, dur = _synth(ps, voice, speed)
    edge = np.concatenate([[0], np.cumsum(dur)]) * FRAME   # edge[i+1] = início do i-ésimo fonema
    at = lambda i: int(min(edge[i + 1], len(audio)))
    k = SR // 100
    smooth = np.convolve(np.abs(audio), np.ones(k) / k, "same")
    cuts = [0]
    for (_, _, e0, _), (_, s1, _, _) in zip(items, items[1:]):
        lo, hi = at(e0 - 1), max(at(e0 - 1) + 240, at(s1))   # do ponto final até o 1º fonema da próxima fala
        cuts.append(lo + int(np.argmin(smooth[lo:hi])))
    cuts.append(len(audio))
    out = {}
    for (t, _, _, st), a, b in zip(items, cuts, cuts[1:]):
        name = clip_name(voice, t)
        out[name] = _finish(voice, t, audio[a:b], [at(x) - a for x in st], CLIPS / name)
    return out

def group(voice, texts):
    """Agrupa falas curtas até ~MAX_PS fonemas (estimado pelas letras)."""
    cur = []; size = 0
    for t in texts:
        n = len(t) + 3
        if cur and (size + n > MAX_PS or len(cur) >= 10):
            yield voice, cur; cur = []; size = 0
        cur.append(t); size += n
    if cur: yield voice, cur

def write_packs(packs, cache):
    PACKS.mkdir(parents=True, exist_ok=True)
    keep = {"index.ts"}
    q = lambda s: json.dumps(s, ensure_ascii=False)
    total = 0
    for pack, jobs in packs.items():
        rows = []
        for v, t, *key in jobs:
            n = clip_name(v, t)
            if n not in cache: continue
            rows.append(f"  {q(v + '|' + (key[0] if key else t))}: [require('../clips/{n}'), {json.dumps(cache[n][1], separators=(',', ':'))}, {cache[n][0]}],")
        total += len(rows); keep.add(f"{pack}.ts")
        (PACKS / f"{pack}.ts").write_text("// GERADO por scripts/generate-audio.py — não editar à mão.\nimport type { Pack } from './index';\nconst pack: Pack = {\n" + "\n".join(rows) + "\n};\nexport default pack;\n")
    names = sorted(packs)
    (PACKS / "index.ts").write_text(
        "// GERADO por scripts/generate-audio.py — não editar à mão.\n"
        "/** [clipe, início (ms) de cada palavra, duração (ms)] */\nexport type Clip = [number, number[], number];\n"
        "/** 'voz|texto' → clipe. Cada pacote só é carregado quando o app precisa dele. */\nexport type Pack = Record<string, Clip>;\n"
        "export const PACKS: Record<string, () => Pack> = {\n" + "\n".join(f"  {q(n)}: () => require('./{n}').default," for n in names) + "\n};\n")
    for f in PACKS.glob("*.ts"):
        if f.name not in keep: f.unlink()
    return total

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--index-only", action="store_true")
    ap.add_argument("--redo", nargs="*", default=[], help="nomes de clipes para refazer individualmente")
    a = ap.parse_args()
    packs = json.loads(JOBS.read_text())
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    CLIPS.mkdir(parents=True, exist_ok=True)
    want = {}
    for jobs in packs.values():
        for v, t, *_ in jobs: want[clip_name(v, t)] = (v, t)
    todo = {}
    solo = []
    for n, (v, t) in want.items():
        if n in a.redo: solo.append((v, [t]))
        elif n not in cache or not (CLIPS / n).exists(): todo.setdefault(v, []).append(t)
    if not a.index_only and (todo or solo):
        groups = solo + [g for v, ts in todo.items() for g in group(v, sorted(ts, key=lambda x: (-len(x) // 40, x)))]
        print(f"{sum(len(g[1]) for g in groups)} falas em {len(groups)} grupos", flush=True)
        ctx = mp.get_context("spawn")
        with ctx.Pool(a.workers, initializer=_init, initargs=(1,)) as pool:
            for i, res in enumerate(pool.imap_unordered(run_group, groups), 1):
                cache.update(res)
                if i % 40 == 0 or i == len(groups):
                    CACHE.write_text(json.dumps(cache, separators=(",", ":"), sort_keys=True))
                    print(f"{i}/{len(groups)} grupos", flush=True)
    # remove clipes que ninguém mais usa
    for f in CLIPS.glob("*"):
        if f.name not in want: f.unlink()
    cache = {n: cache[n] for n in sorted(want) if n in cache}
    CACHE.write_text(json.dumps(cache, separators=(",", ":"), sort_keys=True))
    total = write_packs(packs, cache)
    size = sum(f.stat().st_size for f in CLIPS.glob("*.ogg"))
    print(f"✔ {len(cache)} clipes · {sum(c[0] for c in cache.values())/3.6e6:.2f} h · {size/1e6:.1f} MB · {total} entradas em {len(packs)} pacotes")

if __name__ == "__main__":
    main()
