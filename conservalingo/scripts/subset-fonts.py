#!/usr/bin/env python3
"""Gera assets/fonts/: as letras do app só com os caracteres que ele usa (de 3,1 MB para uma fração disso).

Uso: pip install fonttools && python scripts/subset-fonts.py   (rode de novo se um texto trouxer um caractere novo; `npm test` avisa)
Ficam: tudo o que aparece em src/, o alfabeto latino completo com acentos (para nomes digitados) e a pontuação.
A licença (SIL OFL 1.1, em assets/fonts/OFL.txt) permite recortar; como "Merriweather" é nome reservado, a versão recortada tem outro nome interno.
"""
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / "assets/fonts"; PKG = ROOT / "node_modules/@expo-google-fonts"
FONTS = {"Serif-Regular": "merriweather/400Regular/Merriweather_400Regular.ttf", "Serif-Bold": "merriweather/700Bold/Merriweather_700Bold.ttf",
         "Sans-Regular": "inter/400Regular/Inter_400Regular.ttf", "Sans-Medium": "inter/500Medium/Inter_500Medium.ttf", "Sans-Bold": "inter/700Bold/Inter_700Bold.ttf"}

def wanted():
    chars = {c for f in (ROOT / "src").rglob("*") if f.suffix in (".ts", ".tsx", ".json") and "packs" not in f.parts for c in f.read_text("utf8")}
    chars |= {chr(c) for r in ((0x20, 0x7F), (0xA0, 0x180), (0x2010, 0x2028), (0x2030, 0x2040)) for c in range(*r)}
    return {ord(c) for c in chars | set("€™−×÷≤≥≈←↑→↓•") if ord(c) >= 0x20}

def main():
    OUT.mkdir(parents=True, exist_ok=True); codes = wanted(); before = after = 0
    for name, src in FONTS.items():
        font = TTFont(PKG / src); had = set(font.getBestCmap()); before += (PKG / src).stat().st_size
        o = Options(); o.hinting = True; o.notdef_outline = True; o.name_IDs = ["*"]; o.recalc_timestamp = False
        s = Subsetter(o); s.populate(unicodes=codes); s.subset(font)
        for r in font["name"].names:                 # nome interno próprio (exigência da licença para versões modificadas)
            if r.nameID in (1, 3, 4, 6, 16, 18, 25): r.string = f"TrueLingo-{name}" if r.nameID in (3, 6, 25) else f"True Lingo {name.replace('-', ' ')}"
        font.save(OUT / f"{name}.ttf"); after += (OUT / f"{name}.ttf").stat().st_size
        kept = set(TTFont(OUT / f"{name}.ttf").getBestCmap()); assert codes & had <= kept, f"{name}: perdeu {sorted(codes & had - kept)[:9]}"
        print(f"{name:14} {len(kept):4} de {len(had)} caracteres, {(OUT / f'{name}.ttf').stat().st_size // 1024} KB")
    (ROOT / "scripts/font-chars.txt").write_text("".join(chr(c) for c in sorted(codes)), "utf8")   # conferido por validate-content.ts
    print(f"✔ {before / 1e6:.2f} MB → {after / 1e6:.2f} MB")

if __name__ == "__main__": main()
