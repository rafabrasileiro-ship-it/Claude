"""Regenera web/src/astro/wmm2025.js a partir do WMM_2025.COF (NOAA). Uso: python3 tools/gen_wmm.py"""
rows = []; epoch = None
for line in open('tools/WMM_2025.COF'):
    p = line.split()
    if not p: continue
    if epoch is None: epoch = float(p[0]); continue
    if p[0].startswith('9999'): break
    rows.append((int(p[0]), int(p[1]), *map(float, p[2:6])))
out = "// GERADO por tools/gen_wmm.py a partir de WMM_2025.COF (NOAA/NCEI, domínio público). Válido 2025.0–2030.0.\n"
out += "export const WMM_EPOCH = %s;\n// [n, m, g, h, gDot, hDot] em nT e nT/ano\nexport const WMM_COEFFS = [\n" % epoch
for r in rows: out += "  [%d, %d, %s, %s, %s, %s],\n" % r
out += "];\n"
open('web/src/astro/wmm2025.js', 'w').write(out)
