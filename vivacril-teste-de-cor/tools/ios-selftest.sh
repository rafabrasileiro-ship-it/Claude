#!/usr/bin/env bash
# Roda o app (build de simulador) no Simulador do iOS e espera o autoteste embutido (linha "[SELFTEST] {json}").
# Uso (CI, macOS): tools/ios-selftest.sh <caminho/App.app> [pasta-de-saída]
set -uo pipefail
APP="$1"
OUT="${2:-selftest-out}"
BUNDLE_ID="com.vivacril.testedecor"
mkdir -p "$OUT"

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
echo "Simulador: $UDID"
xcrun simctl list devices | grep "$UDID" || true
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b
xcrun simctl install "$UDID" "$APP"

xcrun simctl launch --console --terminate-running-process "$UDID" "$BUNDLE_ID" > "$OUT/app.log" 2>&1 &
LAUNCH_PID=$!
for i in $(seq 1 240); do
  if grep -q '\[SELFTEST\]' "$OUT/app.log" 2>/dev/null; then break; fi
  sleep 1
done
sleep 4
xcrun simctl io "$UDID" screenshot "$OUT/tela.png" || true
kill "$LAUNCH_PID" 2>/dev/null || true
xcrun simctl terminate "$UDID" "$BUNDLE_ID" 2>/dev/null || true
xcrun simctl shutdown "$UDID" 2>/dev/null || true

LINE=$(grep '\[SELFTEST\]' "$OUT/app.log" | tail -1 || true)
if [ -z "$LINE" ]; then
  echo "::error::O app não reportou o autoteste. Últimas linhas do log:"
  tail -60 "$OUT/app.log"
  exit 1
fi
echo "${LINE#*\[SELFTEST\] }" > "$OUT/selftest.json"
python3 - "$OUT/selftest.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
for s in d["steps"]:
    print(("OK   " if s["ok"] else "FALHA"), s["name"], s.get("ms", ""), json.dumps(s.get("detail", s.get("error")), ensure_ascii=False))
sys.exit(0 if d["ok"] else 1)
PY
