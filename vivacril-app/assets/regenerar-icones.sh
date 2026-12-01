#!/usr/bin/env bash
# Regenera ícones e splash do Android a partir de assets/ e reaplica o fundo sólido do ícone adaptativo
# (o @capacitor/assets reescreve os XMLs apontando para uma imagem de fundo que não usamos).
set -euo pipefail
cd "$(dirname "$0")/.."
npx --yes @capacitor/assets@3 generate --android --iconBackgroundColor '#FFFFFF' --splashBackgroundColor '#FFFFFF' --assetPath assets
RES=android/app/src/main/res
for f in ic_launcher ic_launcher_round; do
cat > "$RES/mipmap-anydpi-v26/$f.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%" />
    </foreground>
</adaptive-icon>
XML
done
rm -f "$RES"/mipmap-*/ic_launcher_background.png
echo "Ícones regenerados (fundo: @color/ic_launcher_background em res/values/ic_launcher_background.xml)."
