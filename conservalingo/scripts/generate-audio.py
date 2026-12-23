#!/usr/bin/env python3
"""Grava as vozes em inglês do app com o Kokoro-82M (Apache 2.0: uso comercial liberado).

Uso:
  npx tsx scripts/audio-jobs.ts                         # lista todo texto que o app fala (por pacote)
  python scripts/generate-audio.py [--workers 4]        # grava só o que falta e refaz os índices
  python scripts/generate-audio.py --index-only         # só refaz src/audio/packs/*

Cada personagem tem voz própria (scripts/voices.json). Falas curtas são sintetizadas em grupo (o modelo rende melhor)
e cortadas nas pausas de verdade; palavras soltas são gravadas depois de uma frase de apoio, para não perderem a
primeira consoante. Os tempos reais de cada fonema dão o instante exato em que cada palavra começa.
Saída: src/audio/packs/*.bin (as falas de cada nível em um arquivo, Ogg/Opus) e *.ts (o índice, carregado só quando preciso).
A pasta src/audio/clips/ é só de trabalho (um .ogg por fala) e é recriada a partir dos pacotes.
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
RECIPE = "3"                                     # mude ao alterar o corte ou o tratamento: refaz todos os clipes
CARRIER = "Now repeat after me:"                 # frase de apoio das palavras soltas (cortada fora do clipe)
LAG = 0.035                                      # o modelo marca cada palavra ~35 ms depois do som real

def sig(voice):
    return json.dumps(CAST[voice], sort_keys=True)

def clip_name(voice, text):
    return hashlib.sha1(f"{RECIPE}|{voice}|{sig(voice)}|{text}".encode()).hexdigest()[:12] + ".ogg"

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

def _pauses(audio, floor=-46.0, least=0.04):
    """Trechos de silêncio [(início, fim)] em amostras. Realça os agudos antes de medir, para 's', 'f' e 'th' contarem como som."""
    import numpy as np
    n = SR // 200
    pre = np.append(audio[0], audio[1:] - 0.95 * audio[:-1])
    r = np.sqrt((pre[:len(pre) // n * n].reshape(-1, n) ** 2).mean(1))
    quiet = np.append(20 * np.log10(r / (r.max() or 1) + 1e-9) < floor, False)
    out = []; i = 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while quiet[j]: j += 1
            if (j - i) * n >= least * SR: out.append((i * n, j * n))
            i = j
        else: i += 1
    return out

def _finish(voice, text, audio, marks, dest):
    """Corta silêncio, aplica o timbre, normaliza o volume e grava em Opus. Devolve (duração, marcas)."""
    import numpy as np
    from scipy.signal import resample_poly
    s = CAST[voice]["shift"]
    if abs(s - 1) > 1e-3:
        audio = resample_poly(audio, 100, int(round(100 * s))); marks = [m / s for m in marks]
    gaps = _pauses(audio, -50.0, 0.01)
    a = max(0, gaps[0][1] - int(0.03 * SR)) if gaps and gaps[0][0] == 0 else 0
    b = min(len(audio), gaps[-1][0] + int(0.08 * SR)) if gaps and gaps[-1][1] >= len(audio) - SR // 100 else len(audio)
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
    ms = [int(max(0, round(((m - a) / SR - LAG) * 1000))) for m in marks][:n]
    return [int(len(audio) / SR * 1000), ms]

def _say(voice, texts, slower=1.0):
    """Sintetiza os textos de uma vez. Devolve (áudio, itens [(texto, 1º fonema, fim, início das palavras)], instante de cada fonema)."""
    import numpy as np
    c = CAST[voice]; items = []; ps = ""
    for t in texts:
        p, st = phon(t)
        if ps: ps += " "
        items.append((t, len(ps), len(ps) + len(p), [len(ps) + x for x in st])); ps += p
    audio, dur = _synth(ps, voice, c["speed"] / c["shift"] * slower)
    edge = np.concatenate([[0], np.cumsum(dur)]) * FRAME   # edge[i+1] = início do i-ésimo fonema
    return audio, items, lambda i: int(min(edge[i + 1], len(audio)))

def _cut(audio, lo, hi, least):
    """Ponto de corte na maior pausa entre lo e hi (logo antes do som seguinte), ou None se não houver pausa clara."""
    gaps = [(a, b) for a, b in _pauses(audio) if a < hi and b > lo and b - a >= least * SR]
    if not gaps: return None
    a, b = max(gaps, key=lambda g: g[1] - g[0])
    return max((a + b) // 2, b - int(0.06 * SR))

def run_solo(voice, text):
    """Grava um texto sozinho; se for muito curto, depois da frase de apoio, que é cortada fora."""
    if len(text.split()) > 3:
        audio, items, at = _say(voice, [text])
        return _finish(voice, text, audio, [at(x) for x in items[0][3]], CLIPS / clip_name(voice, text))
    audio, items, at = _say(voice, [CARRIER, text], 0.93)
    (_, _, e0, _), (_, s1, _, st) = items
    # A frase de apoio termina em ponto: a pausa fica entre o último som dela e o 2º fonema do texto.
    cut = _cut(audio, at(e0 - 2), at(min(s1 + 1, st[0] + 2)), 0.05)
    if cut is None: cut = max(0, at(s1) - int(0.12 * SR)); print(f"  ! sem pausa antes de {voice}|{text}", flush=True)
    return _finish(voice, text, audio[cut:], [at(x) - cut for x in st], CLIPS / clip_name(voice, text))

def run_group(args):
    """Sintetiza um grupo de falas da mesma voz e corta uma a uma. Onde não houver pausa clara, grava a fala sozinha."""
    voice, texts = args
    if len(texts) == 1: return {clip_name(voice, texts[0]): run_solo(voice, texts[0])}
    audio, items, at = _say(voice, texts)
    cuts = [0] + [_cut(audio, at(e0 - 2), at(s1 + 1), 0.09) for (_, _, e0, _), (_, s1, _, _) in zip(items, items[1:])] + [len(audio)]
    out = {}
    for (t, _, _, st), a, b in zip(items, cuts, cuts[1:]):
        name = clip_name(voice, t)
        out[name] = run_solo(voice, t) if a is None or b is None else _finish(voice, t, audio[a:b], [at(x) - a for x in st], CLIPS / name)
    return out

def group(voice, texts):
    """Agrupa falas curtas até ~MAX_PS fonemas (estimado pelas letras)."""
    cur = []; size = 0
    for t in texts:
        if len(t.split()) < 3:                    # palavras e pares de palavras: uma gravação para cada
            yield voice, [t]; continue
        n = len(t) + 3
        if cur and (size + n > MAX_PS or len(cur) >= 10):
            yield voice, cur; cur = []; size = 0
        cur.append(t); size += n
    if cur: yield voice, cur

HEAD = "// GERADO por scripts/generate-audio.py — não editar à mão.\n"
ROW = re.compile(r'^  ("(?:[^"\\]|\\.)*"): \[(\d+), (\d+), ', re.M)

def write_packs(packs, cache):
    """Junta as falas de cada pacote em um arquivo só (packs/L001.bin) e grava o índice (packs/L001.ts).
    Dez mil arquivinhos deixariam o app maior e a compilação lenta. Fala repetida em dois pacotes é gravada uma vez."""
    PACKS.mkdir(parents=True, exist_ok=True)
    keep = {"index.ts"}; total = 0; home = {}
    q = lambda s: json.dumps(s, ensure_ascii=False)
    names = sorted(packs)
    for pack in sorted(packs, key=lambda n: (n != "words", n)):
        rows = []; blob = bytearray(); here = {}
        for v, t, *key in packs[pack]:
            n = clip_name(v, t); k = v + "|" + (key[0] if key else t)
            if n not in cache or not (CLIPS / n).exists(): continue
            if home.get((n, k)): rows.append(f"  {q(k)}: {q(home[(n, k)])},"); continue
            if n not in here:
                data = (CLIPS / n).read_bytes(); here[n] = (len(blob), len(data)); blob += data
            home[(n, k)] = pack
            rows.append(f"  {q(k)}: [{here[n][0]}, {here[n][1]}, {json.dumps(cache[n][1], separators=(',', ':'))}, {cache[n][0]}],")
        total += len(rows); keep |= {f"{pack}.ts", f"{pack}.bin"}
        (PACKS / f"{pack}.bin").write_bytes(blob)
        (PACKS / f"{pack}.ts").write_text(HEAD + "import type { Pack } from './index';\nconst clips: Pack['clips'] = {\n" + "\n".join(rows) + f"\n}};\nexport default {{ file: require('./{pack}.bin'), ext: 'ogg', clips }} as Pack;\n")
    (PACKS / "index.ts").write_text(HEAD +
        "/** [posição e tamanho no arquivo do pacote (bytes), início (ms) de cada palavra, duração (ms)] */\nexport type Clip = [number, number, number[], number];\n"
        "/** 'voz|texto' → clipe (ou o nome do pacote que já tem essa fala). Cada pacote só é carregado quando o app precisa dele. */\n"
        "export interface Pack { file: number; ext: 'ogg' | 'm4a'; clips: Record<string, Clip | string> }\n"
        "export const PACKS: Record<string, () => Pack> = {\n" + "\n".join(f"  {q(n)}: () => require('./{n}').default," for n in names) + "\n};\n")
    for f in PACKS.iterdir():
        if f.name not in keep and not f.name.endswith((".ios.ts", ".ios.bin")): f.unlink()
    return total

def restore(packs):
    """A pasta clips/ não vai para o Git: recria os clipes soltos a partir dos pacotes, para só gravar o que falta."""
    n = 0
    for pack, jobs in packs.items():
        ts, blob = PACKS / f"{pack}.ts", PACKS / f"{pack}.bin"
        if not ts.exists() or not blob.exists(): continue
        data = blob.read_bytes(); at = {json.loads(m[1]): (int(m[2]), int(m[3])) for m in ROW.finditer(ts.read_text())}
        for v, t, *key in jobs:
            f = CLIPS / clip_name(v, t); pos = at.get(v + "|" + (key[0] if key else t))
            if pos and not f.exists(): f.write_bytes(data[pos[0]:sum(pos)]); n += 1
    if n: print(f"{n} clipes recuperados dos pacotes", flush=True)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--index-only", action="store_true")
    ap.add_argument("--redo", nargs="*", default=[], help="nomes de clipes para refazer individualmente")
    a = ap.parse_args()
    packs = json.loads(JOBS.read_text())
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    CLIPS.mkdir(parents=True, exist_ok=True)
    restore(packs)
    want = {}
    for jobs in packs.values():
        for v, t, *_ in jobs: want[clip_name(v, t)] = (v, t)
    redo = set(a.redo)
    for attempt in range(0 if a.index_only else 4):  # se um processo cair, o que faltou é gravado na volta seguinte
        todo = {}; solo = []
        for n, (v, t) in want.items():
            if n in redo: solo.append((v, [t]))
            elif n not in cache or not (CLIPS / n).exists(): todo.setdefault(v, []).append(t)
        redo = set()
        groups = solo + [g for v, ts in todo.items() for g in group(v, sorted(ts, key=lambda x: (-len(x) // 40, x)))]
        if not groups: break
        print(f"{sum(len(g[1]) for g in groups)} falas em {len(groups)} grupos", flush=True)
        ctx = mp.get_context("spawn")
        # maxtasksperchild: o PyTorch guarda memória para cada tamanho de frase; trocar o processo de tempos em tempos a devolve
        with ctx.Pool(a.workers, initializer=_init, initargs=(1,), maxtasksperchild=90) as pool:
            it = pool.imap_unordered(run_group, groups)
            for i in range(1, len(groups) + 1):
                try: cache.update(it.next(timeout=180))
                except mp.TimeoutError: print("  ! um processo parou de responder; recomeçando com o que falta", flush=True); break
                if i % 40 == 0 or i == len(groups):
                    CACHE.write_text(json.dumps(cache, separators=(",", ":"), sort_keys=True))
                    print(f"{i}/{len(groups)} grupos", flush=True)
    # remove clipes que ninguém mais usa
    cache = {n: cache[n] for n in sorted(want) if n in cache}
    if not a.index_only:
        for f in CLIPS.glob("*"):
            if f.name not in want: f.unlink()
        CACHE.write_text(json.dumps(cache, separators=(",", ":"), sort_keys=True))
    total = write_packs(packs, cache)
    size = sum(f.stat().st_size for f in PACKS.glob("*.bin") if not f.name.endswith(".ios.bin"))
    print(f"✔ {len(cache)} clipes · {sum(c[0] for c in cache.values())/3.6e6:.2f} h · {size/1e6:.1f} MB · {total} entradas em {len(packs)} pacotes")

if __name__ == "__main__":
    main()
