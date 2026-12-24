package com.rafa.metalracing;

import java.util.ArrayList;

/**
 * Forma do mundo de uma corrida: superfície da pista (com rampas, morros e curvas inclinadas), terreno em volta, penhascos dos vãos e dos trechos
 * sem mureta, e líquidos. Só geometria: quem desenha é WorldGL. O relevo nunca tapa a pista: a altura é limitada pela linha de visão da câmera.
 */
final class Terrain {
    static final float CELL = 3f, VERGE = 14.6f; final float reach;   // reach: até onde vai o terreno a partir da pista (nos dois níveis a câmera é mais alta e enxerga mais longe)
    static final int LIQ_NONE = 0;

    final Track t; final int planet; final float base;   // base: nível do chão (pista de dois níveis: o da reta de baixo)
    int nx, ny; float x0, y0;
    float[] h, dist, lat, wet, lev, ao; int[] near;
    final float[] halfS;   // altura do eixo em cada meia amostra (fim do trecho da amostra i)
    final boolean[] skip;  // amostras sem superfície (vão, fitas do looping de dois níveis)
    final float[] kerb; final ArrayList<Gfx.Ground> skirts = new ArrayList<>();   // skirts: taludes do acostamento (material do terreno)

    // ---- ruído
    private static float hash(int x, int y, int s) { int n = x * 374761393 + y * 668265263 + s * 69069; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) & 0xFFFFFF) / 16777215f; }
    static float vn(float x, float y, int s) {
        int ix = (int) Math.floor(x), iy = (int) Math.floor(y); float fx = x - ix, fy = y - iy; fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
        float a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
    static float fbm(float x, float y, int s, int oct) { float v = 0f, k = .5f, n = 0f; for (int i = 0; i < oct; i++) { v += vn(x, y, s + i * 17) * k; n += k; k *= .5f; x = x * 2.03f + 11.3f; y = y * 2.03f + 5.7f; } return v / n; }
    static float ridge(float x, float y, int s, int oct) { float v = 0f, k = .5f, n = 0f, w = 1f; for (int i = 0; i < oct; i++) { float q = 1f - Math.abs(vn(x, y, s + i * 17) * 2f - 1f); q *= q; v += q * k * w; w = Math.min(1f, q * 1.4f); n += k; k *= .5f; x = x * 2.03f + 11.3f; y = y * 2.03f + 5.7f; } return v / n; }
    static float sm(float a, float b, float x) { float q = Math.max(0f, Math.min(1f, (x - a) / (b - a))); return q * q * (3f - 2f * q); }

    Terrain(Track t, int planet) {
        this.t = t; this.planet = planet; base = t.kind == 3 ? Track.TL_ZD : 0f; reach = t.tall() ? 214f : t.globe ? 176f : 112f;
        int n = t.n; halfS = new float[n]; skip = new boolean[n]; kerb = new float[n];
        for (int i = 0; i < n; i++) {
            int z = t.zone[i];
            halfS[i] = t.kind == 3 ? t.rampZ[i] : z == Track.RAMP || z == Track.HILL ? t.rampZ[i] : 0f;
            skip[i] = z == Track.GAP || t.globe || t.tubo != null || (t.kind == 3 && t.sec[i] != Track.TL_U && t.sec[i] != Track.TL_D);
        }
        for (int i = 0; i < n; i++) { float m = 0f; for (int k = -5; k <= 5; k++) { int j = t.wrap(i + k); if (Math.abs(t.curv[j]) > .009f && !t.open[j] && t.zone[j] == Track.ASPH) m = Math.max(m, 1f - Math.max(0f, Math.abs(k) - 3f) / 3f); } kerb[i] = m; }
        for (int i = 0; i < n; i++) if (t.zone[i] != Track.ASPH || t.open[i]) kerb[i] = 0f;
        field();
    }

    /** O trecho i vai da meia amostra anterior à seguinte; nas quebras (looping, dois níveis) usa a própria amostra. Preenche {x, y, nx, ny} da ponta. */
    void row(int i, boolean end, float[] o) {
        int j = t.wrap(end ? i + 1 : i - 1); float dx = t.px[j] - t.px[i], dy = t.py[j] - t.py[i];
        boolean cut = dx * dx + dy * dy > 30f || (t.kind == 3 && Math.abs(t.rampZ[i] - t.rampZ[j]) > 1f);
        if (cut) { float q = end ? 1.5f : i == wrapExit() ? -3f : -1.5f; o[0] = t.px[i] + t.tx[i] * q; o[1] = t.py[i] + t.ty[i] * q; o[2] = t.nx[i]; o[3] = t.ny[i]; return; }
        float k = (end ? 1f : -1f) * Track.SPACING / 8f;
        o[0] = (t.px[i] + t.px[j]) * .5f + (t.tx[i] - t.tx[j]) * k; o[1] = (t.py[i] + t.py[j]) * .5f + (t.ty[i] - t.ty[j]) * k;
        float a = t.nx[i] + t.nx[j], b = t.ny[i] + t.ny[j], l = (float) Math.sqrt(a * a + b * b); o[2] = a / l; o[3] = b / l;
    }
    private int wrapExit() { return t.loopIdx < 0 ? -1 : t.wrap(t.loopIdx + 1); }
    private float zEnd(int i, boolean end) {   // altura do eixo na ponta do trecho i
        if (t.kind == 3) return t.rampZ[i];
        int z = t.zone[i]; if (z != Track.RAMP && z != Track.HILL) return 0f;
        if (end) return t.rampZ[i];
        int a = t.wrap(i - 1); return t.zone[a] == Track.RAMP || t.zone[a] == Track.HILL ? t.rampZ[a] : 0f;
    }
    /** Altura da superfície na ponta (end) do trecho i, à distância lateral d. */
    float edgeZ(int i, boolean end, float d) { int j = t.wrap(end ? i + 1 : i - 1); return zEnd(i, end) + (t.bankZ(i, d) + t.bankZ(j, d)) * .5f; }
    /** Altura contínua da pista (igual à malha desenhada). */
    float roadZ(float idxF, float d) { int i = t.wrap(Math.round(idxF)); float f = idxF - Math.round(idxF) + .5f; float a = edgeZ(i, false, d), b = edgeZ(i, true, d); return a + (b - a) * f; }

    // ------------------------------------------------------------------ campo de alturas
    private float hill(float x, float y, float e) {
        switch (planet) {
            case 0: return fbm(x * .03f, y * .03f, 3, 3) * 1.6f * sm(2f, 14f, e) + Math.max(0f, fbm(x * .022f, y * .022f, 9, 3) - .5f) * 34f * sm(8f, 34f, e);
            case 1: return ridge(x * .017f, y * .017f, 5, 5) * 24f * sm(2f, 44f, e) + fbm(x * .07f, y * .07f, 8, 2) * 1.5f * sm(1f, 9f, e);
            case 2: return fbm(x * .024f, y * .024f, 4, 3) * 9f * sm(1f, 36f, e) + Math.max(0f, ridge(x * .014f, y * .014f, 21, 5) - .38f) * 46f * sm(10f, 46f, e);
            case 3: return (fbm(x * .05f, y * .05f, 6, 3) - .25f) * 2.6f * sm(1f, 14f, e) + Math.max(0f, fbm(x * .02f, y * .02f, 31, 3) - .56f) * 30f * sm(12f, 40f, e);
            case 4: {
                float dune = (float) Math.pow(ridge(x * .016f + fbm(x * .02f, y * .02f, 2, 2) * .5f, y * .010f, 12, 2), 1.5) * 6f * sm(1f, 26f, e);
                float m = fbm(x * .015f, y * .015f, 41, 4) + fbm(x * .11f, y * .11f, 43, 2) * .05f, k = (sm(.555f, .578f, m) * 9f + sm(.60f, .622f, m) * 8f + sm(.645f, .665f, m) * 7f) * sm(9f, 20f, e);
                return dune * (1f - sm(.54f, .57f, m)) + k; }
            default: return 0f;
        }
    }
    private float pond(float x, float y, float e) {
        float n = fbm(x * .021f + 40f, y * .021f - 17f, 77, 3), thr = planet == 3 ? .56f : planet == 1 ? .44f : planet == 2 ? .42f : planet == 0 ? .41f : planet == 4 ? .36f : 0f;
        return thr <= 0f ? 0f : sm(thr, thr - .10f, n) * sm(3.5f, 11f, e);
    }

    private void field() {
        float mnx = 1e9f, mny = 1e9f, mxx = -1e9f, mxy = -1e9f; int n = t.n;
        for (int i = 0; i < n; i++) { mnx = Math.min(mnx, t.px[i]); mny = Math.min(mny, t.py[i]); mxx = Math.max(mxx, t.px[i]); mxy = Math.max(mxy, t.py[i]); }
        x0 = (float) Math.floor((mnx - reach) / CELL) * CELL; y0 = (float) Math.floor((mny - reach) / CELL) * CELL;
        nx = (int) Math.ceil((mxx + reach - x0) / CELL) + 1; ny = (int) Math.ceil((mxy + reach - y0) / CELL) + 1;
        int m = nx * ny; h = new float[m]; dist = new float[m]; lat = new float[m]; wet = new float[m]; lev = new float[m]; ao = new float[m]; near = new int[m];
        java.util.Arrays.fill(dist, 1e9f);
        int rc = (int) Math.ceil(reach / CELL) + 1;
        for (int i = 0; i < n; i++) {
            if (t.kind == 3 && t.sec[i] != Track.TL_D) continue;
            if (t.globe && i > 0) break;
            int cx = Math.round((t.px[i] - x0) / CELL), cy = Math.round((t.py[i] - y0) / CELL);
            for (int b = Math.max(0, cy - rc); b <= Math.min(ny - 1, cy + rc); b++) for (int a = Math.max(0, cx - rc); a <= Math.min(nx - 1, cx + rc); a++) {
                float dx = x0 + a * CELL - t.px[i], dy = y0 + b * CELL - t.py[i], q = dx * dx + dy * dy; int k = b * nx + a;
                if (q < dist[k]) { dist[k] = q; near[k] = i; }
            }
        }
        for (int k = 0; k < m; k++) { dist[k] = dist[k] > 1e8f ? 1e4f : (float) Math.sqrt(dist[k]); int i = near[k]; lat[k] = (x0 + k % nx * CELL - t.px[i]) * t.nx[i] + (y0 + k / nx * CELL - t.py[i]) * t.ny[i]; }
        // penhascos: distância (em amostras) até um vão ou trecho sem mureta
        float[] pd = new float[n]; java.util.Arrays.fill(pd, 99f);
        if (!t.globe && t.kind != 3) for (int i = 0; i < n; i++) if (t.zone[i] == Track.GAP || t.open[i]) for (int k = -6; k <= 6; k++) { int j = t.wrap(i + k); pd[j] = Math.min(pd[j], Math.abs(k)); }
        // linha de visão: quanto o terreno pode subir em cada ponto sem tapar a pista que está atrás dele
        float[] lim = new float[m];
        for (int b = 0; b < ny; b++) for (int a = 0; a < nx; a++) {
            int k = b * nx + a; float l = 60f;
            if (dist[k] < 15.5f) l = -.26f;
            else {
                if (a > 0 && b > 0) l = Math.min(l, lim[k - nx - 1] + CELL * 1.414f * .60f);
                if (a > 0) l = Math.min(l, lim[k - 1] + CELL * .52f);
                if (b > 0) l = Math.min(l, lim[k - nx] + CELL * .52f);
            }
            lim[k] = l;
        }
        for (int k = 0; k < m; k++) {
            if (dist[k] > reach + 6f) continue;
            float x = x0 + k % nx * CELL, y = y0 + k / nx * CELL, e = Math.max(0f, dist[k] - 15f), al = Math.abs(lat[k]); int i = near[k];
            if (t.globe) { h[k] = dist[k] > 76f ? Math.min(lim[k], hill(x, y, dist[k] - 76f)) : 0f; continue; }
            float z = Math.min(hill(x, y, e) - .26f, Math.max(-.26f, lim[k])), pn = 0f, along = pd[i];
            float dep = pond(x, y, e) * (along > 7f || pd[i] > 50f ? 1f : 0f);
            if (dep > 0f) { z -= (z + 2.6f) * dep; wet[k] = Math.max(wet[k], dep); lev[k] = 1f; }
            if (pd[i] < 50f) {   // cânion que atravessa a pista (vão) ou acompanha os dois lados (sem mureta)
                float dx = x - t.px[i], dy = y - t.py[i], sa = Math.abs(dx * t.tx[i] + dy * t.ty[i]) / CELL; boolean own = t.zone[i] == Track.GAP || t.open[i];
                float q = own ? 0f : Math.max(0f, along - .5f) * CELL + (fbm(x * .16f, y * .16f, 55, 2) - .5f) * 5f;
                pn = sm(5.5f, 1.5f, q) * sm(33f, 23f, al + (fbm(x * .1f, y * .1f, 56, 2) - .5f) * 10f);
                z += (-10f - fbm(x * .12f, y * .12f, 57, 2) * 3f - z) * pn; if (pn > .02f) { wet[k] = Math.max(wet[k], pn); lev[k] = 2f; }
            }
            if (dist[k] < 15.6f && al < 15.6f) {   // embaixo da pista: sempre abaixo da superfície
                if (al < 13.2f && pn < .5f) z = Math.min(z, -.62f); wet[k] = Math.max(wet[k], pn);
            }
            h[k] = base + z;
        }
        for (int k = 0; k < m; k++) if (lev[k] == 0f && wet[k] == 0f) {   // margens: os vizinhos de um líquido também ficam úmidos
            int a = k % nx, b = k / nx; float w = 0f, l = 0f;
            for (int q = 0; q < 4; q++) { int aa = a + (q == 0 ? 1 : q == 1 ? -1 : 0), bb = b + (q == 2 ? 1 : q == 3 ? -1 : 0); if (aa < 0 || bb < 0 || aa >= nx || bb >= ny) continue; int j = bb * nx + aa; if (wet[j] > w && lev[j] > 0f) { w = wet[j]; l = -lev[j]; } }
            if (l != 0f) { ao[k] = l; }
        }
        for (int k = 0; k < m; k++) if (ao[k] < 0f) { lev[k] = -ao[k]; wet[k] = .6f; }
        for (int k = 0; k < m; k++) {
            int a = k % nx, b = k / nx; float occ = 0f; int c = 0;
            for (int q = 0; q < 8; q++) { double an = q * Math.PI / 4; int r = q % 2 == 0 ? 2 : 1, aa = a + (int) Math.round(Math.cos(an)) * r, bb = b + (int) Math.round(Math.sin(an)) * r; if (aa < 0 || bb < 0 || aa >= nx || bb >= ny) continue; float dz = h[bb * nx + aa] - h[k]; occ += Math.max(0f, dz) / (r * CELL * (q % 2 == 0 ? 1f : 1.41f)); c++; }
            ao[k] = Math.max(.35f, 1f - .55f * occ / Math.max(1, c) * 1.6f);
        }
    }
    float at(float x, float y) {
        float u = (x - x0) / CELL, v = (y - y0) / CELL; int a = (int) Math.floor(u), b = (int) Math.floor(v); if (a < 0 || b < 0 || a >= nx - 1 || b >= ny - 1) return base;
        float f = u - a, g = v - b; int k = b * nx + a; return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + nx] * (1 - f) + h[k + nx + 1] * f) * g;
    }
    float distAt(float x, float y) { int a = Math.round((x - x0) / CELL), b = Math.round((y - y0) / CELL); return a < 0 || b < 0 || a >= nx || b >= ny ? 1e4f : dist[b * nx + a]; }
    float wetAt(float x, float y) { int a = Math.round((x - x0) / CELL), b = Math.round((y - y0) / CELL); return a < 0 || b < 0 || a >= nx || b >= ny ? 0f : wet[b * nx + a]; }
    float levelAt(float x, float y) { int a = Math.round((x - x0) / CELL), b = Math.round((y - y0) / CELL); return a < 0 || b < 0 || a >= nx || b >= ny ? 0f : lev[b * nx + a]; }
    float level(int k) { return base + (lev[k] >= 1.5f ? -4.2f : -1.0f); }

    // ------------------------------------------------------------------ malhas
    ArrayList<Gfx.Ground> terrain() {
        ArrayList<Gfx.Ground> out = new ArrayList<>(); final int B = 20; int[] id = new int[(B + 1) * (B + 1)];
        for (int by = 0; by < ny - 1; by += B) for (int bx = 0; bx < nx - 1; bx += B) {
            Gfx.Ground g = new Gfx.Ground(); java.util.Arrays.fill(id, -1);
            for (int j = by; j < Math.min(ny - 1, by + B); j++) for (int i = bx; i < Math.min(nx - 1, bx + B); i++) {
                int k = j * nx + i; if (Math.min(dist[k], dist[k + nx + 1]) > reach) continue; boolean cut = t.loopIdx >= 0 && (Math.abs(near[k] - t.loopIdx) < 8);
                if (!cut && dist[k] < 11.5f && dist[k + 1] < 11.5f && dist[k + nx] < 11.5f && dist[k + nx + 1] < 11.5f && wet[k] < .3f && !t.globe && t.tubo == null && Math.abs(t.bankZ(near[k], 12f)) + Math.abs(t.bankZ(near[k], -12f)) < .1f) continue;   // escondido sob a pista
                int[] q = new int[4];
                for (int c = 0; c < 4; c++) {
                    int a = i + (c == 1 || c == 2 ? 1 : 0), b = j + (c > 1 ? 1 : 0), li = (b - by) * (B + 1) + a - bx;
                    if (id[li] < 0) {
                        int m = b * nx + a; float gx = (h[Math.min(nx - 1, a + 1) + b * nx] - h[Math.max(0, a - 1) + b * nx]) / (2 * CELL), gy = (h[a + Math.min(ny - 1, b + 1) * nx] - h[a + Math.max(0, b - 1) * nx]) / (2 * CELL), l = (float) Math.sqrt(gx * gx + gy * gy + 1);
                        id[li] = g.vert(x0 + a * CELL, y0 + b * CELL, h[m], -gx / l, -gy / l, 1f / l, 0, 0, (base - level(m)) / 8f, 0, lev[m] > 0f ? Math.min(1f, wet[m] * 2f) : 0f, ao[m], 0, 0);
                    }
                    q[c] = id[li];
                }
                // diagonal pelo lado de menor desnível: cristas e cânions sem serrilhado
                if (Math.abs(h[k] - h[k + nx + 1]) <= Math.abs(h[k + 1] - h[k + nx])) g.quad(q[0], q[3], q[2], q[1]); else g.quad(q[1], q[0], q[3], q[2]);
            }
            if (g.count > 0) { g.cast = g.maxz - g.minz > 5f; out.add(g.upload()); }
        }
        return out;
    }

    /** Superfície dos líquidos: uma lâmina plana onde o terreno desce abaixo do nível. */
    ArrayList<Gfx.Ground> liquid(int kind) {
        ArrayList<Gfx.Ground> out = new ArrayList<>(); if (kind == 0) return out; final int B = 24;
        for (int by = 0; by < ny - 1; by += B) for (int bx = 0; bx < nx - 1; bx += B) {
            Gfx.Ground g = new Gfx.Ground();
            for (int j = by; j < Math.min(ny - 1, by + B); j++) for (int i = bx; i < Math.min(nx - 1, bx + B); i++) {
                int k = j * nx + i, w = -1; float mn = 1e9f; for (int c = 0; c < 4; c++) { int q = k + (c & 1) + (c >> 1) * nx; if (dist[q] > reach) continue; if (lev[q] > 0f && h[q] < mn) { mn = h[q]; w = q; } }
                if (w < 0 || mn > level(w) - .02f) continue;
                float z = level(w); int[] q = new int[4];
                for (int c = 0; c < 4; c++) { int a = i + (c == 1 || c == 2 ? 1 : 0), b = j + (c > 1 ? 1 : 0), m = b * nx + a; q[c] = g.vert(x0 + a * CELL, y0 + b * CELL, z, 0, 0, 1, 0, 0, Math.max(0f, z - h[m]) / 4f, 0, 0, 1, kind, 2); }
                g.quad(q[0], q[3], q[2], q[1]);
            }
            if (g.count > 0) out.add(g.upload());
        }
        return out;
    }

    static final float[] XS = {-VERGE, -13.3f, -12.2f, -9f, -6f, -3f, 0f, 3f, 6f, 9f, 12.2f, 13.3f, VERGE};

    /** Pista em trechos: superfície, acostamento, taludes dos trechos altos e paredes dos vãos. */
    ArrayList<Gfx.Ground> road() {
        ArrayList<Gfx.Ground> out = new ArrayList<>(); if (t.globe) return out; int n = t.n; final int B = 14; float[] a = new float[4], b = new float[4];
        // zona mais próxima e distância com sinal até a borda dela
        int[] zt = new int[n]; float[][] ze = new float[n][2];
        for (int i = 0; i < n; i++) {
            int z = t.zone[i] == Track.HILL ? 0 : t.zone[i]; if (z == Track.GAP) z = 0; int best = 99, bz = 0;
            if (z == 0) for (int k = 1; k <= 5; k++) for (int sg = -1; sg <= 1; sg += 2) { int q = t.zone[t.wrap(i + sg * k)]; if (q != 0 && q != Track.HILL && q != Track.GAP && k < best) { best = k; bz = q; } }
            zt[i] = z != 0 ? z : bz;
        }
        for (int i = 0; i < n; i++) for (int e = 0; e < 2; e++) {
            if (zt[i] == 0) { ze[i][e] = -16f; continue; }
            float p = i + (e == 0 ? -.5f : .5f), m = 6f; boolean in = t.zone[i] == zt[i];
            for (int k = -6; k <= 6; k++) { int j = t.wrap(i + k); boolean q = t.zone[j] == zt[i]; if (q != in) m = Math.min(m, Math.min(Math.abs(i + k - .5f - p), Math.abs(i + k + .5f - p))); }
            ze[i][e] = (in ? 1f : -1f) * m * Track.SPACING;
        }
        for (int s0 = 0; s0 < n; s0 += B) {
            Gfx.Ground g = new Gfx.Ground(), sk = new Gfx.Ground();
            for (int i = s0; i < Math.min(n, s0 + B); i++) {
                if (skip[i]) continue;
                row(i, false, a); row(i, true, b);
                boolean op = t.open[i], ramp = t.zone[i] == Track.RAMP, deck = t.kind == 3 && t.sec[i] == Track.TL_U; int m = XS.length; int[] r0 = new int[m], r1 = new int[m];
                boolean slab = op || ramp || deck; float sl = 0f;
                for (int e = 0; e < 2; e++) {
                    float[] c = e == 0 ? a : b;
                    for (int k = 0; k < m; k++) {
                        float d = XS[k]; if (slab) d = Math.max(-12.45f, Math.min(12.45f, d));
                        float z = edgeZ(i, e == 1, d), out1 = Math.max(0f, Math.abs(d) - 12.2f); if (!slab) z -= out1 * out1 * .035f;
                        float z1 = edgeZ(i, true, d), z2 = edgeZ(i, false, d), gs = (z1 - z2) / Track.SPACING, gd = (edgeZ(i, e == 1, Math.min(12f, d + 1f)) - edgeZ(i, e == 1, Math.max(-12f, d - 1f))) / Math.max(.5f, Math.min(12f, d + 1f) - Math.max(-12f, d - 1f));
                        if (t.zone[i] == Track.HILL) { int q = t.wrap(e == 1 ? i + 1 : i - 1); float g2 = (edgeZ(q, true, d) - edgeZ(q, false, d)) / Track.SPACING; gs = (gs + g2) * .5f; }
                        float nx = -gs * t.tx[i] - gd * c[2], ny = -gs * t.ty[i] - gd * c[3], l = (float) Math.sqrt(nx * nx + ny * ny + 1f);
                        float kb = (kerb[i] + kerb[t.wrap(e == 1 ? i + 1 : i - 1)]) * .5f, ed = Math.abs(d);
                        int v = g.vert(c[0] + c[2] * d, c[1] + c[3] * d, z, nx / l, ny / l, 1f / l, (i + (e == 0 ? -.5f : .5f)) * Track.SPACING, d, ze[i][e] / 32f + .5f, kb, op || deck ? 1f : 0f, ed > 11.9f && ed < 12.5f && !op ? .62f : 1f, zt[i], 1);
                        if (e == 0) r0[k] = v; else r1[k] = v;
                    }
                }
                for (int k = 0; k + 1 < m; k++) if (!slab || (k > 0 && k + 2 < m)) g.quad(r0[k], r0[k + 1], r1[k + 1], r1[k]);
                if (!slab) for (int sd = -1; sd <= 1; sd += 2) skirt(sk, i, sd, a, b);
            }
            if (g.count > 0) { g.cast = g.maxz > base + 1.5f; out.add(g.upload()); }
            if (sk.count > 0) { sk.cast = sk.maxz > base + 1.5f; skirts.add(sk.upload()); }
        }
        return out;
    }

    /** Está sobre o talude de um trecho alto (curva inclinada, morro, rampa)? */
    boolean onSlope(float x, float y, float rad) {
        int a = Math.round((x - x0) / CELL), b = Math.round((y - y0) / CELL); if (t.globe || t.kind == 3 || a < 0 || b < 0 || a >= nx || b >= ny) return false;
        int k = b * nx + a, i = near[k]; float sd = lat[k] >= 0f ? 1f : -1f, hh = Math.max(edgeZ(i, false, sd * 12f), edgeZ(i, true, sd * 12f)) - base; return hh > .8f && dist[k] < VERGE + 1.5f + hh * .62f + rad;
    }

    /** Talude do acostamento até o terreno (nos trechos altos, uma encosta). */
    private void skirt(Gfx.Ground g, int i, int sd, float[] a, float[] b) {
        int[][] v = new int[2][5];
        for (int e = 0; e < 2; e++) {
            float[] c = e == 0 ? a : b; float z = edgeZ(i, e == 1, sd * 12f) - .20f, hh = z - base;
            for (int k = 0; k < 5; k++) {
                float q = k / 4f, d = sd * (VERGE + .1f + q * (.5f + hh * .62f)), x = c[0] + c[2] * d, y = c[1] + c[3] * d, zz = z - q * (hh + .8f);
                float wob = hh > 1.5f && k > 0 && k < 4 ? (fbm(x * .22f, y * .22f, 91, 2) - .5f) * Math.min(2.4f, hh * .3f) : 0f; x += c[2] * sd * wob; y += c[3] * sd * wob;
                float sl = (hh + .8f) / (.5f + hh * .62f), l = (float) Math.sqrt(1 + sl * sl); if (k == 0) sl *= .3f;
                v[e][k] = g.vert(x, y, zz, c[2] * sd * sl / l, c[3] * sd * sl / l, 1f / l, 0, 0, 0, 0, 0, hh > 1.5f ? .7f + .3f * (1 - q) : 1f, 0, 3);
            }
        }
        for (int k = 0; k < 4; k++) if (sd > 0) g.quad(v[0][k], v[0][k + 1], v[1][k + 1], v[1][k]); else g.quad(v[0][k + 1], v[0][k], v[1][k], v[1][k + 1]);
    }
}
