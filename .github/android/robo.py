#!/usr/bin/env python3
"""Robô do emulador (CI): instala o APK de teste do True Lingo, usa o app com toques reais e guarda telas, log e som.

Uso: robo.py <apk> <pasta-de-saída>. Precisa de um emulador ligado e do adb. Sai com erro se o app fechar sozinho,
se o autoteste das vozes acusar falha ou se algum passo não encontrar o que deveria estar na tela.
"""
import array, math, operator, re, struct, subprocess, sys, time, unicodedata, wave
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

def nodes(of=("text", "content-desc", "hint")):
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
            for t in {n.get(k, "") for k in of}:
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
def scroll(dy=900): sh(f"input swipe 540 1400 540 {1400 - dy} {dy * 3 // 2}"); time.sleep(0.6)   # devagar, para a tela não seguir deslizando
def reach(what, pages=9):
    """Rola a tela para baixo até o texto aparecer inteiro (acima da barra de abas)."""
    for again in (True, False):
        for _ in range(pages):
            try:
                b = find(what, wait=0)
                if b[3] < 1780: return b
            except LookupError: pass
            scroll(650)
        if again: [sh("input swipe 540 700 540 1700 150") for _ in range(6)]; time.sleep(1)   # volta ao topo e procura de novo
    return find(what, wait=2)
def whole(name, wait=0.8):
    """Fotografa e confere: palavra que está sozinha (botão, nome) não pode aparecer partida em duas linhas, isto é, alta e estreita demais."""
    shot(name, wait); span = lambda t: sum(0.3 if c in "ijlIí" else 0.42 if c in "frt" else 0.93 if c in "mwMW" else 0.72 if c.isupper() else 0.6 for c in t)
    cut = [t for t, (x1, y1, x2, y2) in nodes(("text",)) if re.fullmatch(r"[^\W\d_]{5,}", t) and x2 - x1 < 0.5 * span(t) * (y2 - y1)]
    if cut: raise RuntimeError(f"palavra partida em {name}: {cut}")
def keyboard():
    """Altura da tela (px) em que começa o teclado aberto; None se estiver fechado."""
    if not re.search("nputShown=true", sh("dumpsys input_method")): return None
    d = sh("dumpsys window InputMethod"); f = re.search(r"[ m][fF]rame=\[-?\d+,(-?\d+)\]", d); g = re.search(r"mGivenContentInsets=\[\d+,(\d+)\]", d)
    return int(f[1]) + int(g[1]) if f and g else 0
def bar_height():
    """Altura (px) da barra de botões que o sistema informa aos apps; 0 se não informar."""
    seen = re.findall(r"type=(?:navigationBars|ITYPE_NAVIGATION_BAR)\b[^\n]*? frame=\[-?\d+, ?(-?\d+)\]\[-?\d+, ?(-?\d+)\]", sh("dumpsys window"))
    return max((int(b) - int(a) for a, b in seen), default=0)
def touch(keys, gap=0.06):
    """Toca nas teclas do teclado da tela (⌫ apaga), como uma pessoa. Devolve a altura em que o teclado começa."""
    for _ in range(20):
        if keyboard() is not None: break
        time.sleep(0.5)
    time.sleep(0.8); top = keyboard(); row = lambda k: top + (2016 - top) * k // 1000; at = {"⌫": (993, row(685))}
    for line, x, y in (("qwertyuiop", 54, 284), ("asdfghjkl", 108, 483), ("zxcvbnm", 216, 685)): at.update({c: (x + 108 * i, row(y)) for i, c in enumerate(line)})
    sh(f"; sleep {gap}; ".join("input tap %d %d" % at[k] for k in keys)); time.sleep(0.7); return top
def typing(word, times=4):
    """Escreve a palavra várias vezes, a primeira devagar e as outras depressa: nenhuma letra pode sumir, dobrar ou trocar de lugar.
    Num celular recém-ligado, o teclado do Google se recarrega uma vez e perde os toques daquele instante. O registro dele mostra
    quando foi; essa vez não conta, porque o app escreveu o que o teclado mandou."""
    got, void = [], []; clock = lambda: sh("date '+%m-%d %H:%M:%S.000'").strip(); since = clock()
    while len(got) < times:
        top = touch(word.lower(), 0.06 if got else 0.5)
        text = next((t for t, b in nodes() if fold(t).startswith(word[0].lower()) and b[3] <= top and len(t) < 3 * len(word) and " " not in t), "")
        if text.lower() != word.lower() and len(void) < 2 and "SET_KEYBOARD_LAYOUT" in sh(f"logcat -d -T '{since}' -s ProactiveUndoTriggerExtension"): void.append(text)
        else: got.append(text)
        since = clock()
        if len(got) < times: touch("⌫" * (len(text) + 3))
    say("  escrito tocando nas teclas:", got, *(["| com o teclado se recarregando:", void] if void else []))
    if any(g.lower() != word.lower() for g in got): raise RuntimeError(f"toquei {'-'.join(word)} e o campo mostrou {got}")
def above_keyboard(name, what):
    """O teclado abriu? O botão ficou acima dele?"""
    for _ in range(12):
        top = keyboard()
        if top is not None and (top == 0 or top > 600): break   # logo ao abrir, o Android às vezes informa uma altura impossível
        time.sleep(0.5)
    shot(name); b = find(what, wait=3); say("  teclado em y =", top, "| botão de", b[1], "a", b[3])
    if top is None: raise RuntimeError("o teclado não abriu")
    if top and b[3] > top: raise RuntimeError(f"o teclado cobre o botão ({b[3]} > {top})")
def allow(wait=5):
    """Responde "sim" ao pedido de permissão do Android."""
    try: tap(re.compile("^(While using the app|Durante o uso do app|Allow|Permitir)$", re.I), wait=wait)
    except LookupError: say("  (sem pedido de permissão)")
def chooser():
    """A janela de compartilhar do Android está aberta?"""
    return bool(re.search("Chooser|Resolver|intentresolver", sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'")))
def future_text():
    """Quantos pontos da tela têm a cor do texto das falas que ainda não foram ditas. Tem de ser quase zero: as palavras surgem com a voz."""
    raw = adb("exec-out", "screencap", raw=True); w, h = struct.unpack("<II", raw[:8]); at = len(raw) - w * h * 4; n = 0
    for y in range(h * 39 // 100, h * 79 // 100, 2):
        row = raw[at + (y * w + 290) * 4:at + (y * w + 790) * 4]
        for r, g, b in zip(row[0::4], row[1::4], row[2::4]):
            if (177 <= r <= 181 and 186 <= g <= 190 and 197 <= b <= 201) or (182 <= r <= 186 and 190 <= g <= 194 and 200 <= b <= 204): n += 1
    return n
def guess():
    """Responde qualquer coisa: toca na opção (ou palavra) mais próxima do VERIFICAR. Falso se não houver o que tocar."""
    seen = nodes(); y = next((b[1] for t, b in seen if fold(t) == "verificar"), 0)
    words = [b for t, b in seen if re.fullmatch(r"[A-Za-zÀ-ÿ'’ ,.!?]+", t) and fold(t) not in ("verificar", "enunciado", "ouvir", "ouvir devagar") and 500 < b[1] < y - 60]
    if not words: return False
    b = max(words, key=lambda b: b[1]); sh(f"input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}"); time.sleep(0.4)
    tap(re.compile("^Verificar$", re.I)); tap(re.compile("^Continuar$", re.I)); time.sleep(0.8); return True
def back(): sh("input keyevent 4"); time.sleep(0.9)
def leave():
    """Botão voltar no meio de uma lição. Se o app perguntar antes de sair, a resposta é sair."""
    back()
    if any(fold(t).startswith("quer mesmo sair") for t, _ in nodes()): tap(re.compile("^Sair$", re.I)); time.sleep(0.5)
def alive(): return bool(sh(f"pidof {PKG}").strip())
def launch(*extra):
    sh(f"am force-stop {PKG}"); time.sleep(0.6)
    out = sh(f"am start -W {' '.join(extra)} -n {PKG}/.MainActivity"); m = re.search(r"TotalTime: (\d+)", out); say("abertura:", m[1] + " ms" if m else out.strip()[-200:])
EMU = Path("/tmp/som-emulador.wav")      # o emulador grava aqui tudo o que o Android toca (QEMU_AUDIO_DRV=wav)
def heard(raw, rate=44100, channels=2, gap=0.62):
    """Separa o som em falas (silêncio de `gap` s entre elas) e mede cada uma: [(início s, duração s, tom Hz)]."""
    a = array.array("h"); a.frombytes(raw[:len(raw) // 4 * 4]); k = max(1, round(rate / 8800)); hz = rate / k; a = a[::channels]
    x = [sum(a[i:i + k]) / k for i in range(0, len(a) - k, k)]; w = int(hz / 50); e = [math.sqrt(sum(v * v for v in x[i:i + w]) / w) for i in range(0, len(x) - w, w)]
    if not e or max(e) < 50: return []
    loud = [i for i, v in enumerate(e) if v > max(e) * 0.03]; talk = []
    for i in loud:
        if talk and i - talk[-1][1] < gap * 50: talk[-1][1] = i
        else: talk.append([i, i])
    out = []; n = int(hz * 0.04); lo, hi = int(hz / 340), int(hz / 70)
    for i, j in talk:
        if j - i < 15: continue
        f = []
        for c in range(i * w, j * w - n - hi, w * 2):
            y = x[c:c + n + hi]; m = sum(y) / len(y); y = [v - m for v in y]; e0 = sum(v * v for v in y[:n]) or 1
            if math.sqrt(e0 / n) < max(e) * 0.25: continue
            r = {}
            for L in range(lo, hi):
                z = y[L:L + n]; r[L] = sum(map(operator.mul, y, z)) / math.sqrt(e0 * (sum(v * v for v in z) or 1))
            top = max(r.values())
            if top > 0.6: f.append(hz / next(L for L in range(lo, hi) if r[L] > 0.92 * top and r[L] >= max(r.get(L - 1, -1), r.get(L + 1, -1))))
        out.append((i / 50, (j - i + 1) / 50, sorted(f)[len(f) // 2] if f else 0))
    return out

def step(name):
    def deco(f):
        say("▶", name)
        try: f(); say("  ok")
        except Exception as e:
            problems.append(f"{name}: {e}"); say("  ✖", e); shot("falha-" + re.sub(r"\W+", "-", fold(name)), 0)
        if not alive(): problems.append(f"{name}: o app fechou"); say("  ✖ o app fechou"); launch(); time.sleep(4)
    return deco

def voice_check(at):
    """Compara, no som que saiu do aparelho, a mesma frase no 🐢 e no 🔊: mais devagar, mas no mesmo tom."""
    raw = EMU.read_bytes() if EMU.exists() else b""
    if len(raw) - at < 200000: say("  (o emulador não gravou som)"); return
    channels, rate = struct.unpack("<HI", raw[22:28]); raw = raw[max(at, 44):]; raw = raw[:len(raw) // 4 * 4]
    with wave.open(str(OUT / "som.wav"), "wb") as f: f.setnchannels(channels); f.setsampwidth(2); f.setframerate(rate); f.writeframes(raw)
    talk = heard(raw, rate, channels)
    for t, d, hz in talk: say(f"  som em {t:6.2f} s: dura {d:5.2f} s, tom {hz:4.0f} Hz")
    if len(talk) < 3: say("  (falas de menos para comparar)"); return
    (_, slow, a), (_, normal, b), (_, slow2, c) = talk[:3]; say(f"  🐢 {slow / normal:.2f}× mais longa que 🔊; tom {a:.0f} e {c:.0f} Hz contra {b:.0f} Hz")
    if not 1.25 < slow / normal < 1.65: raise RuntimeError(f"o 🐢 do 1º toque dura {slow / normal:.2f}× a fala normal (esperado perto de 1,43×)")
    if max(abs(a / b - 1), abs(c / b - 1)) > 0.07: raise RuntimeError(f"o 🐢 mudou o tom da voz: {a:.0f}/{c:.0f} Hz contra {b:.0f} Hz")

sh("wm size 1080x2160"); sh("wm density 480")            # 360 × 720 dp: o celular de 6 polegadas mais apertado
sh("cmd overlay enable com.android.internal.systemui.navbar.threebutton")  # barra com os três botões do sistema
for k in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"): sh(f"settings put global {k} 0")
sh("settings put system system_locales pt-BR"); sh("settings put secure show_ime_with_hard_keyboard 1"); time.sleep(3)
for _ in range(4):   # às vezes a barra troca de botões e continua com a altura antiga (metade): mudar o zoom depois da troca faz o sistema montá-la de novo
    sh("wm density 470"); time.sleep(2); sh("wm density 480"); time.sleep(3); bar = bar_height(); say("barra do sistema:", bar, "px")
    if bar == 144: break   # 48 dp
say("Android", sh("getprop ro.build.version.release").strip(), "API", sh("getprop ro.build.version.sdk").strip(), sh("getprop ro.product.cpu.abilist").strip())
say("instalação:", adb("install", "-r", "-g", APK, timeout=300).strip()[-60:])
for p in ("RECORD_AUDIO", "POST_NOTIFICATIONS"): sh(f"pm revoke {PKG} android.permission.{p}")   # o robô responde aos pedidos como uma pessoa
adb("logcat", "-G", "8M"); adb("logcat", "-c")

@step("primeira abertura e boas-vindas")
def _():
    launch(); find("Vamos começar", wait=60); shot("01-ola")
    tap("Vamos começar"); tap("Seu primeiro nome"); above_keyboard("02-teclado", re.compile("^Continuar$", re.I)); wrong = None
    try: typing("Rafael", 6)   # campo com sugestões: é onde o teclado mais mexe no texto
    except RuntimeError as e: wrong = e   # segue até o fim das boas-vindas e só então acusa
    shot("02-nome"); back(); tap("Homem"); shot("02-quem")
    tap("Continuar"); reach(re.compile("Honrar minha família")); tap(re.compile("Honrar minha família")); shot("03-ancora"); tap("Continuar"); shot("04-meta"); tap("Continuar"); shot("05-inicio")
    tap(re.compile("Começar do zero")); find(re.compile("^Nível 1:")); shot("06-trilha")
    if wrong: raise wrong

@step("primeira lição com 🔊 e 🐢")
def _():
    tap(re.compile("^Nível 1:")); shot("07-nivel"); tap(re.compile("Começar o nível", re.I), wait=5); shot("08-licao"); reach(re.compile("^Começar$", re.I)); tap("Começar")
    for i in range(12):
        s = [fold(t) for t, _ in nodes()]
        if any("devagar" in t for t in s): break
        if "verificar" in s: guess()
        else: tap(re.compile("^(Entendi|Continuar)$", re.I)); time.sleep(0.6)
    tap(re.compile("devagar", re.I)); time.sleep(1.5); tap(re.compile("^(🔊 )?Ouvir$", re.I)); shot("09-exercicio"); guess_ok = guess(); say("  respondeu:", guess_ok); shot("09-depois")
    b = find(re.compile("^(Continuar|Verificar)$", re.I)); say("  botão de baixo em y =", b[1], "a", b[3], "de 2160")
    if b[3] > 2160 - (bar or 144): raise RuntimeError(f"o botão encosta na barra do sistema ({b[3]} > {2160 - (bar or 144)})")

@step("botão voltar do celular")
def _():
    tap(re.compile("^Continuar$", re.I)); back(); find("Quer mesmo sair?", wait=6); whole("10-sair", 0.6)   # no meio da lição, pergunta antes
    back(); find("Sair da lição", wait=6)   # voltar de novo só fecha a pergunta
    if any(fold(t).startswith("quer mesmo sair") for t, _ in nodes()): raise RuntimeError("a pergunta não fechou com o botão voltar")
    leave(); find("Começar o nível", wait=6); back(); find(re.compile("^Nível 1:"), wait=6); shot("10-volta")

@step("autoteste das vozes")
def _():
    at = EMU.stat().st_size if EMU.exists() else 0
    launch("-a android.intent.action.VIEW", "-d truelingo://autoteste"); end = time.time() + 420
    while time.time() < end:
        log = sh("logcat -d -s ReactNativeJS:*")
        if "[teste] FIM" in log or "'[teste]', 'FIM'" in log: break
        if not alive(): raise RuntimeError("o app fechou durante o autoteste")
        time.sleep(4)
    else: raise TimeoutError("o autoteste não terminou")
    rows = [l.split("ReactNativeJS:", 1)[-1].strip() for l in log.splitlines() if "[teste]" in l]
    (OUT / "autoteste.txt").write_text("\n".join(rows)); print("\n".join(rows), flush=True)
    voice_check(at)
    if any("ERRO" in r for r in rows): raise RuntimeError("; ".join(r for r in rows if "ERRO" in r)[:600])
    if any(int(m[1]) != int(m[2]) for r in rows if (m := re.search(r"'(\d+) de (\d+)'", r))): raise RuntimeError("o autoteste mostrou palavras a mais ou a menos")
    late = [int(m[1]) for r in rows if (m := re.search(r"atraso máx (\d+) ms", r))]; say("  maior atraso entre a voz e as palavras (ms):", late)
    if max(late, default=0) > 220: raise RuntimeError(f"as palavras se afastam da voz: {late} ms")

@step("crônica com palavras que aparecem com a voz")
def _():
    launch(); find(re.compile("^Nível 45:"), wait=60); shot("20-trilha-45"); tap(re.compile("^Nível 45:")); shot("21-nivel-45")
    tap(re.compile("^Continuar: lição 8", re.I), wait=5); shot("22-cronica"); reach("Começar a crônica"); tap("Começar a crônica")
    for i in range(6): shot(f"23-cronica-{i}", 0.5)
    time.sleep(6); shot("24-cronica")
    leave()

@step("diálogo do nível 45")
def _():
    reach(re.compile("^Diálogo Familiar:")); tap(re.compile("^Diálogo Familiar:")); shot("25-dialogo"); reach(re.compile("^Começar$", re.I)); tap("Começar"); tap(re.compile("OUVIR$", re.I))
    early = []
    for i in range(6): early.append(future_text()); shot(f"26-dialogo-{i}", 0.9)
    say("  texto das próximas falas à vista (pontos):", early)
    if max(early) > 400: raise RuntimeError(f"as próximas falas aparecem antes de serem ditas {early}")
    leave()

@step("exercício de escrita com o teclado aberto")
def _():
    reach(re.compile("^Produção Escrita")); tap(re.compile("^Produção Escrita")); reach(re.compile("^Começar$", re.I)); tap("Começar"); time.sleep(1)
    field = re.compile("^(Escreva em inglês|Escreva o que você ouviu)$")
    for _ in range(6):   # passa pelos exercícios de montar a frase até chegar ao de escrever
        seen = nodes()
        if any(field.search(t) for t, _ in seen): break
        if not guess(): scroll(500)
    shot("27-escrita"); tap(field); above_keyboard("27-escrita-teclado", re.compile("^Verificar$", re.I)); say("  tipo do teclado:", ", ".join(sorted(set(re.findall(r"inputType=0x\w+", sh("dumpsys input_method"))))))
    typing("neighbor"); shot("27-escrita-digitada"); tap(re.compile("^Verificar$", re.I)); shot("27-escrita-corrigida", 1.5)
    if keyboard() is not None: raise RuntimeError("o teclado ficou aberto sobre a correção")
    leave()

@step("abas")
def _():
    launch(); find("Praticar", wait=60)
    for t in ("Praticar", "Caderno", "Honra", "Família"): tap(re.compile(f"^{t}$")); shot(f"30-{fold(t)}", 1.5)
    reach(re.compile("^PIN dos pais$")); tap(re.compile("^PIN dos pais$")); above_keyboard("32-pin", re.compile("^Criar PIN$", re.I)); sh("input text 1234"); tap(re.compile("^Criar PIN$", re.I)); shot("32-familia", 1.5)
    if keyboard() is not None: raise RuntimeError("o teclado continuou aberto depois de criar o PIN")
    tap(re.compile("^Praticar$")); reach(re.compile("Ouvido Afiado")); tap(re.compile("Ouvido Afiado")); shot("31-ouvido"); back()

@step("rádio, biblioteca, retratos e novo perfil: palavras inteiras")
def _():
    launch(); find("Praticar", wait=60); tap(re.compile("^Praticar$")); reach("Programa 1:"); tap("Programa 1:"); whole("50-radio", 1.5); back()
    reach("Biblioteca Clássica"); tap("Biblioteca Clássica"); whole("51-estante", 1.2); reach(re.compile("Abrir$")); tap(re.compile("Abrir$")); whole("52-leitura", 1.2); back(); back()
    tap("Rafael: retrato"); reach("As famílias"); scroll(400); whole("53-retratos", 1.2); back()
    tap(re.compile("^Família$")); reach(re.compile("^PIN dos pais$")); tap(re.compile("^PIN dos pais$")); time.sleep(1); sh("input text 1234"); tap(re.compile("^Entrar$", re.I)); reach(re.compile("^Menina$", re.I), 16); whole("54-novo-perfil")

@step("diploma: compartilhar a imagem")
def _():
    tap(re.compile("^Honra$")); reach(re.compile("^Ver o diploma$", re.I)); shot("33-honra"); tap(re.compile("^Ver o diploma$", re.I)); shot("33-diploma", 3)
    reach(re.compile("^Compartilhar o diploma$", re.I)); tap(re.compile("^Compartilhar o diploma$", re.I)); time.sleep(4); shot("34-compartilhar")
    if not chooser(): raise RuntimeError("a janela de compartilhar não abriu")
    back(); time.sleep(1); back()

def family():
    """Entra no Painel Familiar com o PIN criado antes e troca para o outro perfil."""
    tap(re.compile("^Família$")); reach(re.compile("^PIN dos pais$")); tap(re.compile("^PIN dos pais$")); time.sleep(1); sh("input text 1234"); tap(re.compile("^Entrar$", re.I)); time.sleep(1)
    reach(re.compile("^Usar este perfil$", re.I), 14); tap(re.compile("^Usar este perfil$", re.I)); time.sleep(1)

def father():
    """Volta ao perfil do pai, se um passo anterior parou no do filho."""
    if any(fold(t).startswith("miguel: retrato") for t, _ in nodes()): family(); find(re.compile("^Rafael: retrato"))

@step("diploma do filho: só com o PIN da família")
def _():
    family(); find(re.compile("^Miguel: retrato")); tap(re.compile("^Honra$")); reach(re.compile("^Ver o diploma$", re.I), 14); tap(re.compile("^Ver o diploma$", re.I)); time.sleep(3)
    reach(re.compile("^Compartilhar o diploma$", re.I)); tap(re.compile("^Compartilhar o diploma$", re.I)); find("Chame um responsável"); above_keyboard("35-pin-diploma", "PIN da família")
    sh("input text 1111"); find("PIN incorreto"); shot("35-pin-errado")
    if chooser(): raise RuntimeError("compartilhou com o PIN errado")
    sh("input text 1234"); time.sleep(4); shot("35-pin-certo")
    if not chooser(): raise RuntimeError("a janela de compartilhar não abriu com o PIN certo")
    back(); time.sleep(1); back(); family(); find(re.compile("^Rafael: retrato"))

@step("letra do sistema em 130% e zoom da tela no máximo")
def _():
    launch(); find("Praticar", wait=60); father()
    before = (re.search(r"Override density: (\d+)", sh("wm density")) or [None, None])[1]
    sh("settings put system font_scale 1.3"); sh("wm density 540")   # 1080 px viram 320 pontos de largura
    try:
        launch(); find(re.compile("^Nível 45:"), wait=60); shot("60-grande-trilha", 1.5); tap(re.compile("^Nível 45:")); shot("61-grande-nivel"); scroll(1000); shot("62-grande-licoes")
        for t in ("Praticar", "Caderno", "Honra"): tap(re.compile(f"^{t}$")); shot(f"63-grande-{fold(t)}", 1.2)
        tap(re.compile("^Trilha$")); reach(re.compile("^Diálogo Familiar:"), 14); tap(re.compile("^Diálogo Familiar:")); reach(re.compile("^Começar$", re.I)); tap("Começar"); whole("64-grande-dialogo", 1.2)
        tap(re.compile("^Praticar$", re.I)); whole("65-grande-exercicio", 1.2)
        launch(); find("Praticar", wait=60); tap(re.compile("^Praticar$")); reach("Programa 1:", 14); tap("Programa 1:"); whole("66-grande-radio", 1.5); back()
    finally:
        sh("settings put system font_scale 1.0"); sh(f"wm density {before or 'reset'}")

@step("lembrete diário: o aviso chega na hora")
def _():
    adb("root"); adb("wait-for-device"); time.sleep(3); sh("settings put global auto_time 0"); day = sh("date +%m%d").strip(); year = sh("date +%Y").strip()
    clock = lambda hm: say("  relógio:", sh(f"date {day}{hm}{year}.00").strip()); clock("1740")
    launch(); find("Praticar", wait=60); father(); tap(re.compile("^Honra$")); reach(re.compile("^Lembrar às 18 horas$")); tap(re.compile("^Lembrar às 18 horas$")); shot("35-pedido", 2); allow()
    find(re.compile("^Combinado: por volta das 18h")); shot("36-lembrete"); time.sleep(3)
    n = len(re.findall(r"RTC_WAKEUP[^\n]*" + re.escape(PKG), sh("dumpsys alarm"))); say("  avisos marcados no Android:", n)
    sh("input keyevent 3"); clock("1905")
    for _ in range(30):
        d = sh(f"dumpsys notification --noredact | grep -A 60 'pkg={PKG}'"); m = re.search(r"android\.title=\w+ \((.*?)\)\s*$", d, re.M)
        if m: break
        time.sleep(4)
    else: raise TimeoutError("o aviso não chegou")
    say("  aviso recebido:", m[1]); sh("cmd statusbar expand-notifications"); shot("37-aviso", 2)
    tap(re.compile(re.escape(m[1][:18]))); find("Praticar", wait=30); shot("38-aberto-pelo-aviso")

@step("fala: permissão do microfone")
def _():
    father(); tap(re.compile("^Trilha$")); tap(re.compile("^Nível 45:")); reach(re.compile("^Fala & Precisão")); tap(re.compile("^Fala & Precisão")); reach(re.compile("^Começar$", re.I)); tap("Começar")
    for i in range(3):
        if any(fold(t) == "falar" or re.search(r"FALAR$", t) for t, _ in nodes()): break
        tap(re.compile("^(Entendi|Continuar)$", re.I))
    shot("40-fala"); tap(re.compile("FALAR$", re.I)); shot("41-permissao", 2); allow()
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
