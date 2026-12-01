#!/usr/bin/env bash
# Roda o app (build de simulador) no Simulador do iOS e espera o autoteste embutido (linha "[SELFTEST] {json}").
# Uso (CI, macOS): tools/ios-selftest.sh <caminho/App.app> [pasta-de-saída]
set -uo pipefail
APP="$1"
OUT="${2:-selftest-out}"
BUNDLE_ID="com.vivacril.testedecor"
mkdir -p "$OUT"
log() { echo "[$(date +%H:%M:%S)] $*"; }

UDID=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devs = json.load(sys.stdin)["devices"]
best = None
for rt in sorted(devs):
    if "iOS" not in rt: continue
    for d in devs[rt]:
        if d.get("isAvailable") and d["name"].startswith("iPhone") and "SE" not in d["name"]:
            best = (rt, d["udid"], d["name"])
print(best[1] if best else "")
')
if [ -z "$UDID" ]; then echo "Nenhum simulador de iPhone disponível"; xcrun simctl list devices available; exit 2; fi
log "Simulador escolhido: $UDID"
xcrun simctl list devices | grep "$UDID" || true

log "Iniciando o simulador..."
xcrun simctl boot "$UDID" 2>&1 || true
BOOTED=0
for i in $(seq 1 120); do                       # até 10 min
  if xcrun simctl list devices | grep "$UDID" | grep -q "(Booted)"; then BOOTED=1; break; fi
  sleep 5
done
if [ "$BOOTED" != 1 ]; then echo "::error::o simulador não iniciou a tempo"; exit 3; fi
sleep 10                                        # deixa o SpringBoard assentar
log "Simulador pronto. Instalando o app..."
xcrun simctl install "$UDID" "$APP" || { echo "::error::falha ao instalar o app"; exit 4; }

# log do sistema (os console.log do WebView passam pelo Capacitor e viram linhas do processo "App")
xcrun simctl spawn "$UDID" log stream --style compact --level debug --predicate 'process == "App"' > "$OUT/syslog.txt" 2>&1 &
LOG_PID=$!

log "Abrindo o app (pseudo-terminal: saída linha a linha)..."
xcrun simctl launch --console-pty --terminate-running-process "$UDID" "$BUNDLE_ID" > "$OUT/app.log" 2>&1 &
LAUNCH_PID=$!

FOUND=""
for i in $(seq 1 300); do                       # até 5 min
  if grep -qs '\[SELFTEST\]' "$OUT/app.log"; then FOUND=app.log; break; fi
  if grep -qs '\[SELFTEST\]' "$OUT/syslog.txt"; then FOUND=syslog.txt; break; fi
  if [ $((i % 30)) -eq 0 ]; then log "aguardando o autoteste ($i s)... linhas no log do app: $(wc -l < "$OUT/app.log" | tr -d ' ')"; fi
  sleep 1
done
log "Autoteste encontrado em: ${FOUND:-nenhum}"
sleep 5
xcrun simctl io "$UDID" screenshot "$OUT/tela.png" 2>&1 || true
kill "$LAUNCH_PID" "$LOG_PID" 2>/dev/null || true
xcrun simctl terminate "$UDID" "$BUNDLE_ID" 2>/dev/null || true
xcrun simctl shutdown "$UDID" 2>/dev/null || true

if [ -z "$FOUND" ]; then
  echo "::error::O app não reportou o autoteste. Últimas linhas do log do app:"
  tail -40 "$OUT/app.log"
  echo "--- log do sistema (processo App) ---"
  tail -60 "$OUT/syslog.txt"
  exit 1
fi
LINE=$(grep -h '\[SELFTEST\]' "$OUT/$FOUND" | tail -1)
echo "${LINE#*\[SELFTEST\] }" > "$OUT/selftest.json"
python3 - "$OUT/selftest.json" <<'PY'
import json, sys
raw = open(sys.argv[1]).read().strip()
d = json.loads(raw)
for s in d["steps"]:
    print(("OK   " if s["ok"] else "FALHA"), s["name"], s.get("ms", ""), json.dumps(s.get("detail", s.get("error")), ensure_ascii=False))
sys.exit(0 if d["ok"] else 1)
PY
