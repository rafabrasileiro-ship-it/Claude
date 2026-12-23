#!/usr/bin/env python3
"""Robô do emulador (CI): instala o APK de teste do True Lingo, usa o app com toques reais e guarda telas, log e som.

Uso: robo.py <apk> <pasta-de-saída>. Precisa de um emulador ligado e do adb. Sai com erro se o app fechar sozinho,
se o autoteste das vozes acusar falha ou se algum passo não encontrar o que deveria estar na tela.
"""
import re, shutil, subprocess, sys, time, unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

APK, OUT = sys.argv[1], Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
PKG = "br.com.conservalingo.app"
problems = []

def adb(*a, raw=False, timeout=90):
    r = subprocess.run(["adb", *a], capture_output=True, timeout=timeout)
    return r.stdout if raw else (r.stdout + r.stderr).decode("utf8", "replace")
def sh(cmd, **k): return adb("shell", cmd, **k)
def say(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)
def shot(name, wait=0.8):
    time.sleep(wait); (OUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p", raw=True))
fold = lambda s: "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn").strip()

def nodes():
    """Tudo o que está na tela: [(texto, (x1, y1, x2, y2))]"""
    for _ in range(4):
        sh("rm -f /sdcard/tela.xml"); msg = sh("uiautomator dump /sdcard/tela.xml")
        x = adb("exec-out", "cat", "/sdcard/tela.xml", raw=True).decode("utf8", "replace")
        if "<hierarchy" in x: break
        time.sleep(1)
    else: say("  (sem leitura da tela:", msg.strip()[:90], ")"); return []
    out = []
    for n in ET.fromstring(x[x.index("<hierarchy"):]).iter("node"):
        b = [int(v) for v in re.findall(r"-?\d+", n.get("bounds", ""))]
        if len(b) == 4 and b[2] > b[0] and b[3] > b[1]:
            for t in {n.get("text", ""), n.get("content-desc", ""), n.get("hint", "")}:
                if t: out.append((t, tuple(b)))
    return out
def find(what, wait=14, last=False):
    """Procura um texto (começo do texto, sem ligar para acentos e maiúsculas)."""
    rx = what if isinstance(what, re.Pattern) else None; end = time.time() + wait; seen = []
    while True:
        seen = nodes(); hit = [b for t, b in seen if (rx.search(t) if rx else fold(t).startswith(fold(what)))]
        if hit: return hit[-1 if last else 0]
        if time.time() > end: raise LookupError(f"não achei {what!r}; na tela: {[t for t, _ in seen][:28]}")
        time.sleep(0.6)
def tap(what, **k):
    b = find(what, **k); sh(f"input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}"); say("  toque:", what if isinstance(what, str) else what.pattern); time.sleep(0.5); return b
def scroll(dy=900): sh(f"input swipe 540 1500 540 {1500 - dy} 400"); time.sleep(0.8)
def back(): sh("input keyevent 4"); time.sleep(0.9)
def alive(): return bool(sh(f"pidof {PKG}").strip())
def launch(*extra):
    sh(f"am force-stop {PKG}"); time.sleep(0.6)
    out = sh(f"am start -W {' '.join(extra)} -n {PKG}/.MainActivity"); m = re.search(r"TotalTime: (\d+)", out); say("abertura:", m[1] + " ms" if m else out.strip()[-200:])
def step(name):
    def deco(f):
        say("▶", name)
        try: f(); say("  ok")
        except Exception as e:
            problems.append(f"{name}: {e}"); say("  ✖", e); shot("falha-" + re.sub(r"\W+", "-", fold(name)), 0)
        if not alive(): problems.append(f"{name}: o app fechou"); say("  ✖ o app fechou"); launch(); time.sleep(4)
    return deco

sh("wm size 1080x2160"); sh("wm density 480")            # 360 × 720 dp: o celular de 6 polegadas mais apertado
sh("cmd overlay enable com.android.internal.systemui.navbar.threebutton")  # barra com os três botões do sistema
for k in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"): sh(f"settings put global {k} 0")
sh("locale; settings put system system_locales pt-BR"); time.sleep(3)
say("Android", sh("getprop ro.build.version.release").strip(), "API", sh("getprop ro.build.version.sdk").strip(), sh("getprop ro.product.cpu.abilist").strip())
say("instalação:", adb("install", "-r", "-g", APK, timeout=300).strip()[-60:])
sh(f"pm revoke {PKG} android.permission.RECORD_AUDIO")
adb("logcat", "-G", "8M"); adb("logcat", "-c")

@step("primeira abertura e boas-vindas")
def _():
    launch(); find("Vamos começar", wait=60); shot("01-ola")
    tap("Vamos começar"); tap("Seu primeiro nome"); sh("input text Rafael"); time.sleep(0.5); sh("input keyevent 111"); tap("Homem"); shot("02-quem")
    tap("Continuar"); tap(re.compile("Honrar minha família")); shot("03-ancora"); tap("Continuar"); shot("04-meta"); tap("Continuar"); shot("05-inicio")
    tap(re.compile("Começar do zero")); find(re.compile("^Nível 1:")); shot("06-trilha")

@step("primeira lição com 🔊 e 🐢")
def _():
    tap(re.compile("^Nível 1:")); shot("07-nivel"); tap(re.compile("Começar o nível", re.I)); shot("08-licao"); tap("Começar")
    for i in range(4):
        s = [t for t, _ in nodes()]
        if any(fold(t).startswith("devagar") for t in s): break
        tap(re.compile("^(Entendi|Continuar)$", re.I))
    tap("Devagar"); time.sleep(1.5); tap("Ouvir"); shot("09-exercicio")
    b = find(re.compile("^Continuar$", re.I)); say("  botão CONTINUAR em y =", b[1], "a", b[3], "de 2160")

@step("botão voltar do celular")
def _():
    back(); back()
    try: find(re.compile("^Nível 1:"), wait=6)
    except LookupError: back(); find(re.compile("^Nível 1:"), wait=6)
    shot("10-volta")

@step("autoteste das vozes")
def _():
    ear = subprocess.Popen(["parec", "-d", "fone.monitor", "--rate=24000", "--channels=1", "--format=s16le", "--file-format=wav", str(OUT / "som.wav")]) if shutil.which("parec") else None
    launch("-a android.intent.action.VIEW", "-d truelingo://autoteste"); end = time.time() + 420
    while time.time() < end:
        log = sh("logcat -d -s ReactNativeJS:*")
        if "[teste] FIM" in log or "'[teste]', 'FIM'" in log: break
        if not alive(): raise RuntimeError("o app fechou durante o autoteste")
        time.sleep(4)
    else: raise TimeoutError("o autoteste não terminou")
    if ear: ear.terminate()
    rows = [l.split("ReactNativeJS:", 1)[-1].strip() for l in log.splitlines() if "[teste]" in l]
    (OUT / "autoteste.txt").write_text("\n".join(rows)); print("\n".join(rows), flush=True)
    if any("ERRO" in r for r in rows): raise RuntimeError("; ".join(r for r in rows if "ERRO" in r)[:600])

@step("crônica com palavras que aparecem com a voz")
def _():
    launch(); find(re.compile("^Nível 45:"), wait=60); shot("20-trilha-45"); tap(re.compile("^Nível 45:")); shot("21-nivel-45")
    tap(re.compile("^Continuar: lição 8", re.I)); shot("22-cronica"); tap("Começar")
    for i in range(6): shot(f"23-cronica-{i}", 0.5)
    time.sleep(6); shot("24-cronica")
    back()

@step("diálogo do nível 45")
def _():
    for _ in range(4):
        if any(re.search("Diálogo Familiar", t) for t, _ in nodes()): break
        scroll(700)
    tap(re.compile("Diálogo Familiar")); shot("25-dialogo"); tap("Começar"); tap(re.compile("OUVIR$", re.I))
    for i in range(3): shot(f"26-dialogo-{i}", 0.9)
    back(); back()

@step("abas")
def _():
    launch(); find("Praticar", wait=60)
    for t in ("Praticar", "Caderno", "Honra", "Família"): tap(re.compile(f"^{t}$")); shot(f"30-{fold(t)}", 1.5)
    tap(re.compile("^Praticar$")); tap(re.compile("Ouvido Afiado")); shot("31-ouvido"); back()

@step("fala: permissão do microfone")
def _():
    tap(re.compile("^Trilha$")); tap(re.compile("^Nível 45:"))
    for _ in range(4):
        if any(re.search("Fala & Precisão", t) for t, _ in nodes()): break
        scroll(700)
    tap(re.compile("Fala & Precisão")); tap("Começar")
    for i in range(3):
        if any(fold(t) == "falar" or re.search(r"FALAR$", t) for t, _ in nodes()): break
        tap(re.compile("^(Entendi|Continuar)$", re.I))
    shot("40-fala"); tap(re.compile("FALAR$", re.I)); shot("41-permissao", 2)
    try: tap(re.compile("While using|Durante o uso|Allow|Permitir", re.I), wait=5)
    except LookupError: say("  (sem pedido de permissão)")
    shot("42-ouvindo", 2); time.sleep(6); shot("43-depois")

log = sh("logcat -d"); (OUT / "logcat.txt").write_text(log)
(OUT / "memoria.txt").write_text(sh(f"dumpsys meminfo {PKG}"))
m = re.search(r"TOTAL PSS:\s+(\d+)", (OUT / "memoria.txt").read_text()); say("memória em uso:", f"{int(m[1]) / 1024:.0f} MB" if m else "?")
for pat in ("FATAL EXCEPTION", "Fatal signal", f"ANR in {PKG}"):
    for l in log.splitlines():
        if pat in l: problems.append(l.strip()[:200])
js = [l.strip()[-260:] for l in log.splitlines() if " E ReactNativeJS" in l]; problems += js[:10]
print("\n" + ("✔ Android: tudo certo" if not problems else "✖ Problemas:\n- " + "\n- ".join(problems)))
sys.exit(bool(problems))
