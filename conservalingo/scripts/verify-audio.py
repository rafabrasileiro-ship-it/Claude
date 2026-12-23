#!/usr/bin/env python3
"""Confere os clipes por reconhecimento de fala (Whisper): o que se ouve tem de ser o que está escrito.

Uso: python scripts/verify-audio.py [--root .] [--pack L001 L002 …] [--new]   (--new: só o que ainda não foi conferido)
Junta vários clipes por janela de 30 s (rápido), compara por texto e por som, e reconfere os suspeitos sozinhos.
Grava scripts/audio-verified.json (aprovados) e imprime os reprovados.
"""
import argparse, importlib.util, json, re, subprocess, sys, difflib
from pathlib import Path
import multiprocessing as mp
import numpy as np

SR = 16000
NUM = {"0":"zero","1":"one","2":"two","3":"three","4":"four","5":"five","6":"six","7":"seven","8":"eight","9":"nine","10":"ten","11":"eleven","12":"twelve","15":"fifteen","20":"twenty","30":"thirty","40":"forty","50":"fifty","60":"sixty","100":"one hundred"}
def norm(s):
    s = s.lower().replace("’", "'").replace("mr.", "mister").replace("mrs.", "missus").replace("dr.", "doctor").replace("%", " percent").replace("$", "")
    s = re.sub(r"[^a-z0-9' ]", " ", s)
    return " ".join(NUM.get(w, w) for w in s.split())
def snd(s):
    """Chave sonora grosseira: homófonos e variações de grafia contam como iguais."""
    s = norm(s).replace("'", "").replace(" ", "")
    for a, b in (("ght","t"),("ph","f"),("wh","w"),("wr","r"),("kn","n"),("ck","k"),("ce","se"),("ci","si"),("cy","si"),("c","k"),("z","s"),("ee","i"),("ea","i"),("ie","i"),("ei","i"),("y","i"),("oo","u"),("ou","u"),("ow","u"),("ai","e"),("ay","e"),("ei","e"),("e","i")):
        s = s.replace(a, b)
    return re.sub(r"(.)\1+", r"\1", s)
def close(t, h):
    return max(difflib.SequenceMatcher(None, norm(t), norm(h)).ratio(), difflib.SequenceMatcher(None, snd(t), snd(h)).ratio())

_W = {}
def _init(model, threads):
    from faster_whisper import WhisperModel
    _W["m"] = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=threads)
def load(f):
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(f), "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"], capture_output=True).stdout
    return np.frombuffer(r, np.float32)
def window(items):
    """items: [(arquivo, texto)] → [(arquivo, texto, ouvido)]"""
    gap = np.zeros(int(0.7 * SR), np.float32); buf = [gap]; pos = len(gap); spans = []
    for f, t in items:
        y = load(f); spans.append((pos / SR, (pos + len(y)) / SR)); buf += [y, gap]; pos += len(y) + len(gap)
    segs, _ = _W["m"].transcribe(np.concatenate(buf), language="en", beam_size=2, word_timestamps=True, condition_on_previous_text=False, vad_filter=False)
    words = [w for s in segs for w in (s.words or [])]
    out = []
    for (f, t), (a, b) in zip(items, spans):
        h = "".join(w.word for w in words if a - 0.35 <= (w.start + w.end) / 2 <= b + 0.35).strip()
        out.append((str(f), t, h))
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--pack", nargs="*"); ap.add_argument("--new", action="store_true")
    ap.add_argument("--workers", type=int, default=2); ap.add_argument("--threads", type=int, default=2)
    a = ap.parse_args(); root = Path(a.root)
    ok_file = root / "scripts/audio-verified.json"
    ok = set(json.loads(ok_file.read_text())) if ok_file.exists() else set()
    clips = {}
    spec = importlib.util.spec_from_file_location("gravador", root / "scripts/generate-audio.py"); rec = importlib.util.module_from_spec(spec); spec.loader.exec_module(rec)
    jobs = json.loads((root / "scripts/audio-jobs.json").read_text()); rec.CLIPS.mkdir(parents=True, exist_ok=True); rec.restore(jobs)
    for pack, rows in jobs.items():
        if a.pack and pack not in a.pack: continue
        for v, t, *_ in rows:
            n = rec.clip_name(v, t)
            if (rec.CLIPS / n).exists() and not (a.new and n in ok): clips[n] = (v, t)
    dur = {k: v[0] / 1000 for k, v in json.loads((root / "scripts/audio-cache.json").read_text()).items()}
    wins = []; cur = []; size = 0.7
    for f, (v, t) in sorted(clips.items(), key=lambda x: (len(x[1][1].split()) < 2, x[1][0], x[1][1])):
        d = dur.get(f, 2) + 0.7
        if cur and size + d > 28: wins.append(cur); cur = []; size = 0.7
        cur.append((root / "src/audio/clips" / f, t)); size += d
    if cur: wins.append(cur)
    ctx = mp.get_context("spawn"); sus = []
    with ctx.Pool(a.workers, initializer=_init, initargs=("base.en", a.threads)) as pool:
        for res in pool.imap_unordered(window, wins):
            for f, t, h in res:
                if close(t, h) >= 0.86: ok.add(Path(f).name)
                else: sus.append((Path(f), t))
    first = len(sus); bad = []
    if sus:                                        # segunda opinião: modelo maior, clipe sozinho
        with ctx.Pool(a.workers, initializer=_init, initargs=("small.en", a.threads)) as pool:
            for res in pool.imap_unordered(window, [[s] for s in sus]):
                for f, t, h in res:
                    if close(t, h) >= (0.8 if len(t.split()) > 1 else 0.6): ok.add(Path(f).name)
                    else: bad.append((Path(f).name, clips[Path(f).name][0], t, h))
    ok_file.write_text(json.dumps(sorted(ok & set(p.name for p in (root / "src/audio/clips").glob("*"))), separators=(",", ":")))
    for b in sorted(bad, key=lambda x: x[1]): print("  ✖", *b, sep=" | ")
    print(f"{len(clips) - len(bad)}/{len(clips)} clipes conferidos por reconhecimento de fala ({first} precisaram de segunda opinião)")

if __name__ == "__main__": main()
