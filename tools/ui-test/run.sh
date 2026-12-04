#!/bin/bash
# Teste de interface sem celular (precisa de JDK 17+). Uso: tools/ui-test/run.sh [smoke|guard|brief|campaign|stages|monkey|coop|shots <pasta> <fase>|all]
# Roda o GameView real numa JVM e percorre menus, briefings e fases clicando nos botões; qualquer exceção aparece como FAIL.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
SRC=$HERE/../../patriota/src/main/java/com/rafa/patriota
OUT=${TMPDIR:-/tmp}/patriota-ui-test
rm -rf "$OUT"; mkdir -p "$OUT"
javac -nowarn -d "$OUT" "$HERE"/stub/android/*/*.java "$HERE"/stub/com/rafa/patriota/*.java "$HERE"/shim/android/graphics/*.java \
  "$SRC"/Data.java "$SRC"/Ent.java "$SRC"/Draw.java "$SRC"/Scene.java "$SRC"/R3.java "$SRC"/Game.java "$SRC"/Jet.java "$SRC"/Snap.java "$SRC"/GameView.java "$HERE"/UiTest.java
exec java -Xmx1g -Djava.awt.headless=true -cp "$OUT" com.rafa.patriota.UiTest "${@:-smoke}"
