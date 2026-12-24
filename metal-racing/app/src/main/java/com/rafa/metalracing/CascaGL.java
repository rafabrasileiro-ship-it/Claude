package com.rafa.metalracing;

import android.opengl.GLES30;

import java.util.ArrayList;

/**
 * O que se vê das pistas em casca: a gaiola do Globo da Morte com o fundo de chapas, e o tubo de concreto com teto de grade, anéis de aço, trilha de setas no
 * mergulho e torres. As superfícies só têm o lado de dentro: vista do alto, a metade mais próxima da câmera não tapa o que acontece lá dentro.
 */
final class CascaGL {
    private final WorldGL w; private final Track t; private final int planet; private final ArrayList<Gfx.Ground> skin = new ArrayList<>(); private final Gfx.Prog prog; private final float[] tb = new float[12];
    /** Cor das luzes do tubo em cada planeta. */
    static final float[][] GLOW = {{1.25f, .52f, .08f}, {1.3f, .26f, .03f}, {.20f, .72f, 1.25f}, {.42f, 1.15f, .16f}, {1.25f, .85f, .42f}, {1.2f, .10f, .85f}};
    private static final float[][] WALL = {{.92f, .88f, .82f}, {.50f, .45f, .46f}, {1.02f, 1.10f, 1.20f}, {.78f, .82f, .66f}, {1.20f, .92f, .68f}, {.36f, .34f, .56f}}, FLOOR = {{.40f, .39f, .38f}, {.26f, .24f, .25f}, {.55f, .60f, .66f}, {.34f, .35f, .30f}, {.52f, .44f, .36f}, {.17f, .17f, .26f}};
    /** Fundo de chapas do globo: até onde ele sobe (ângulo a partir de baixo). */
    static final float BOWL = .52f;

    CascaGL(WorldGL w) {
        this.w = w; t = w.t; planet = w.planet; prog = Stage.prog("casca", Shaders.GND_V, Shaders.CASCA_F, w.s.soft ? "#define SOFT\n" : ""); float[] g = GLOW[planet];
        float R = t.globe ? Car.GLOBE_R : Tubo.R; tb[0] = 1f / R; for (int i = 0; i < 3; i++) { tb[1 + i] = g[i]; tb[4 + i] = WALL[planet][i]; tb[8 + i] = FLOOR[planet][i]; } tb[11] = R * BOWL;
        if (t.globe) globe(); else { tube(); arrows(); rings(); towers(); }
    }
    int draw(Stage st) {
        if (skin.isEmpty()) return 0; Stage.bind(0, GLES30.GL_TEXTURE_2D_ARRAY, st.matA); Stage.bind(1, GLES30.GL_TEXTURE_2D_ARRAY, st.matN); w.prep(st, prog); prog.v4("uTb", 3, tb); if (t.tubo != null) prog.f("uLen", t.tubo.len); int n = 0;
        for (int i = 0; i < skin.size(); i++) { Gfx.Ground g = skin.get(i); if (st.visible(g.cx, g.cy, g.cz, g.cr)) { g.draw(); n += g.count / 3; } }
        Stage.bind(0, GLES30.GL_TEXTURE_2D_ARRAY, w.chA); Stage.bind(1, GLES30.GL_TEXTURE_2D_ARRAY, w.chN); return n;
    }
    void free() { for (Gfx.Ground g : skin) g.free(); skin.clear(); GLES30.glDeleteProgram(prog.id); }

    // ================================================================ globo
    private void globe() {
        final float C = Car.GLOBE_R, R = C + .20f, cx = t.px[0], cy = t.py[0]; final int M = 32, P = 18, SEG = 27;
        Kit k = new Kit(cx, cy, C, 60f); k.frame(cx, cy, C, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f; float[] a = new float[3], b = new float[3];
        for (int i = 0; i < M; i += 4) for (int j = 0; j < SEG; j++) { double az = i * Math.PI * 2 / M, p0 = j * Math.PI / SEG, p1 = p0 + Math.PI / SEG; sph(a, R, p0, az); sph(b, R, p1, az); k.tube(a[0], a[1], a[2], b[0], b[1], b[2], .17f, 7, Kit.INDUST); }   // costelas grossas e o aro do meio: sempre à vista
        for (int i = 0; i < 56; i++) { sph(a, R, Math.PI / 2, i * Math.PI / 28); sph(b, R, Math.PI / 2, (i + 1) * Math.PI / 28); k.tube(a[0], a[1], a[2], b[0], b[1], b[2], .22f, 7, Kit.RED); }
        w.done(k, true, WorldGL.STEEL_C[planet], 0, 0);
        for (int o = 0; o < 8; o++) for (int h = 0; h < 3; h++) {   // grade fina em 24 gomos: os que ficam entre a câmera e o interior só fazem sombra
            k = new Kit(cx, cy, C, 60f); k.frame(cx, cy, C, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f; double az0 = o * Math.PI / 4;
            for (int i = 1; i < 4; i++) for (int j = Math.max(3, h * SEG / 3); j < Math.min(SEG - 3, (h + 1) * SEG / 3); j++) { double az = az0 + i * Math.PI * 2 / M, p0 = j * Math.PI / SEG, p1 = p0 + Math.PI / SEG; sph(a, R, p0, az); sph(b, R, p1, az); k.tube(a[0], a[1], a[2], b[0], b[1], b[2], .07f, 5, Kit.STEEL); }
            for (int j = Math.max(2, h * P / 3 + (h == 1 ? 1 : 0)); j < (h == 2 ? P : (h + 1) * P / 3 + (h == 0 ? 1 : 0)); j++) { if (j == P / 2) continue; int n = j < 4 || j > P - 4 ? 4 : 7; double p = j * Math.PI / P, d = Math.PI / 4 / n; for (int i = 0; i < n; i++) { sph(a, R, p, az0 + i * d); sph(b, R, p, az0 + (i + 1) * d); k.tube(a[0], a[1], a[2], b[0], b[1], b[2], .07f, 5, Kit.STEEL); } }
            WorldGL.Fixed f = w.done(k, true, WorldGL.STEEL_C[planet], 0, 0); sph(a, 1f, h == 0 ? .60 : h == 1 ? Math.PI / 2 : Math.PI - .60, az0 + Math.PI / 8); f.ox = a[0]; f.oy = a[1]; f.oz = a[2];
        }
        // pés, escoras e mureta em volta
        k = new Kit(cx, cy, 0, 60f); k.frame(cx, cy, 0, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f;
        for (int i = 0; i < 12; i++) { double g = (i + .5) * Math.PI / 6; float c = (float) Math.cos(g), q = (float) Math.sin(g); k.tube(c * 27f, q * 27f, -.5f, c * 19.4f, q * 19.4f, 9.6f, .34f, 8, Kit.INDUST); k.tube(c * 27f, q * 27f, .2f, c * 11.6f, q * 11.6f, 2.8f, .20f, 6, Kit.IRON); k.tube(c * 23.2f, q * 23.2f, 4.5f, c * 15.6f, q * 15.6f, 5.6f, .16f, 6, Kit.IRON); k.box(c * 27f - 1f, q * 27f - 1f, -.6f, c * 27f + 1f, q * 27f + 1f, .4f, Kit.STONE); }
        for (int i = 0; i < 52; i++) { double g0 = i * Math.PI / 26, g1 = g0 + Math.PI / 26; k.beam((float) Math.cos(g0) * 38f, (float) Math.sin(g0) * 38f, .55f, (float) Math.cos(g1) * 38f, (float) Math.sin(g1) * 38f, .55f, .3f, 1.1f, i % 2 == 0 ? Kit.RED : Kit.WHITE); }
        w.done(k, false, WorldGL.STEEL_C[planet], 0, 0);
        // fundo de chapas
        Gfx.Ground g = new Gfx.Ground(); final int N = 56, L = 8; int[][] v = new int[L + 1][N + 1];
        for (int j = 0; j <= L; j++) for (int i = 0; i <= N; i++) { float p = BOWL * j / L, az = i * 6.2831853f / N; sph(a, C + .03f, p, az); float n = C + .03f; v[j][i] = g.vert(cx + a[0], cy + a[1], C + a[2], -a[0] / n, -a[1] / n, -a[2] / n, C * p, az, 0, 0, 0, 1f, 2, 0); }
        for (int j = 0; j < L; j++) for (int i = 0; i < N; i++) g.quad(v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]);
        g.cast = false; skin.add(g.upload());
    }
    private static void sph(float[] o, float R, double p, double az) { float s = (float) Math.sin(p) * R; o[0] = s * (float) Math.cos(az); o[1] = s * (float) Math.sin(az); o[2] = -(float) Math.cos(p) * R; }

    // ================================================================ tubo
    private final float[] q = new float[15], e3 = new float[3];
    /** Ponto a r metros do eixo, no ângulo th a partir do piso, no quadro q; e3 = direção para fora. */
    private void at(float[] o, float r, float th) { float s = (float) Math.sin(th), c = (float) Math.cos(th); for (int i = 0; i < 3; i++) { e3[i] = q[9 + i] * s - q[6 + i] * c; o[i] = q[i] + e3[i] * r; } }
    /** Passo das malhas em s: curto no mergulho e nas voltas. */
    private float step(float s) { Tubo b = t.tubo; b.at(s + 1f, q); float c = (float) Math.sqrt(q[12] * q[12] + q[13] * q[13] + q[14] * q[14]); return c > .018f ? 2f : c > .001f ? 3f : 6f; }

    private void tube() {
        final Tubo b = t.tubo; final int N = 48; final float R = Tubo.R + .03f; float[] p = new float[3]; float s = 0f;
        while (s < b.len - .01f) {
            Gfx.Ground g = new Gfx.Ground(); int[] r0 = null; float end = Math.min(b.len, s + 48f);
            for (boolean go = true; go; ) {
                b.at(Math.min(s, b.len - .001f), q); int[] r1 = new int[N + 1];
                for (int i = 0; i <= N; i++) { float th = (i - N / 2) * 6.2831853f / N; at(p, R, th); r1[i] = g.vert(p[0], p[1], p[2], -e3[0], -e3[1], -e3[2], s, th * Tubo.R, 0, 0, 0, 1f, 0, 0); }
                if (r0 != null) for (int i = 0; i < N; i++) g.quad(r0[i], r0[i + 1], r1[i + 1], r1[i]);
                r0 = r1; if (s >= end - .01f) go = false; else { float d = step(s); s = end - s < d * 1.4f ? end : s + d; }
            }
            g.cast = false; skin.add(g.upload());
        }
    }
    /** Setas de luz que correm pela trajetória do mergulho: sobem pela parede antes da crista e voltam ao piso na saída. */
    private void arrows() {
        final Tubo b = t.tubo; final float s0 = b.dive0 - 34f, s1 = b.dive1 + 16f, W = 1.7f; final int N = 6; float[] p = new float[3]; Gfx.Ground g = null; int[] r0 = null; float l = 0f, th0 = b.path(s0); int k = 0;
        for (float s = s0; s <= s1; s += 1f) {
            if (g == null) g = new Gfx.Ground(); float th = b.path(s), dy = (th - th0) * Tubo.R; l += (float) Math.sqrt(1f + dy * dy); th0 = th; float dp = (b.path(s + .5f) - b.path(s - .5f)) * Tubo.R, h = 1f / (float) Math.sqrt(1f + dp * dp); int[] r1 = new int[N + 1];
            for (int i = 0; i <= N; i++) { float e = (i - N / 2) * 2f * W / N; b.at(s - e * dp * h, q); at(p, Tubo.R - .05f, th + e * h / Tubo.R); r1[i] = g.vert(p[0], p[1], p[2], -e3[0], -e3[1], -e3[2], l, e, (s - s0) / (s1 - s0), 0, 0, 1f, 1, 0); }
            if (r0 != null) for (int i = 0; i < N; i++) g.quad(r0[i], r0[i + 1], r1[i + 1], r1[i]); r0 = r1;
        }
        g.cast = false; skin.add(g.upload());
    }
    /** Anéis e longarinas de aço por fora do concreto, em gomos de 60°: os que ficam entre a câmera do alto e a pista não são desenhados (a sombra continua). */
    private void rings() {
        final Tubo b = t.tubo; float[] a = new float[3], c = new float[3]; final float R = Tubo.R + .32f; int m = Math.round(b.len / 12f); float st = b.len / m;
        for (int i0 = 0; i0 < m; ) {
            int i1 = Math.min(m, i0 + (step(i0 * st) > 5f && step(i0 * st + 47f) > 5f ? 4 : 2)); float mid = (i0 + i1) * .5f * st;
            for (int g = 0; g < 6; g++) {
                b.at(i0 * st, q); Kit k = new Kit(q[0], q[1], q[2], 70f); k.aoH = 0f; k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false); float g0 = g * 1.0471976f - 3.1415927f;
                for (int i = i0; i < i1; i++) {
                    b.at(i * st, q); if (i % 4 != 0) for (int j = 0; j < 4; j++) { at(a, R, g0 + j * .2617994f); at(c, R, g0 + (j + 1) * .2617994f); k.tube(a[0], a[1], a[2], c[0], c[1], c[2], .15f, 5, Kit.IRON); }
                    for (int j = 0; j < 3; j++) { float s = (i + j / 3f) * st, th = g0 + .5235988f; b.at(s, q); at(a, R, th); b.at(Math.min(b.len - .001f, s + st / 3f), q); at(c, R, th); k.tube(a[0], a[1], a[2], c[0], c[1], c[2], .13f, 5, Kit.IRON); }
                }
                WorldGL.Fixed f = w.done(k, false, WorldGL.STEEL_C[planet], 0, 0); b.at(mid, q); at(a, 1f, g0 + .5235988f); f.ox = e3[0]; f.oy = e3[1]; f.oz = e3[2];
            }
            i0 = i1;
        }
        for (int i = 0; i < m; i += 4) {   // um anel grosso a cada 48 m, sempre à vista
            b.at(i * st, q); Kit k = new Kit(q[0], q[1], q[2], 70f); k.aoH = 0f; k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false);
            for (int j = 0; j < 32; j++) { at(a, R, j * .19634954f); at(c, R, (j + 1) * .19634954f); k.tube(a[0], a[1], a[2], c[0], c[1], c[2], .26f, 6, Kit.INDUST); }
            w.done(k, true, WorldGL.STEEL_C[planet], 0, 0);
        }
    }
    /** A maior altura, de z para baixo, em que uma peça em (x, y) passa por fora do tubo, com folga (na ladeira a parede de baixo fica mais longe do eixo, a prumo). */
    private float under(float x, float y, float z, float s) {
        final Tubo b = t.tubo; final float R = Tubo.R + .6f;
        for (int i = 0; i < 60; i++, z -= .15f) { float m = 1e9f; for (float d = -10f; d <= 10f; d += 1f) { b.at(b.wrap(s + d), q); float dx = q[0] - x, dy = q[1] - y, dz = q[2] - z; m = Math.min(m, dx * dx + dy * dy + dz * dz); } if (m > R * R) break; }
        return z;
    }
    /** Berços de concreto na parte baixa e torres treliçadas nos trechos altos. */
    private void towers() {
        final Tubo b = t.tubo; int m = Math.round(b.len / 36f); float st = b.len / m; float[] a = new float[3];
        for (int i = 0; i < m; i++) {
            float s = (i + .5f) * st; b.at(s, q); float co = (float) Math.sqrt(q[3] * q[3] + q[4] * q[4]), dn = 1f / co, dz = .9f * Math.abs(q[5]) / co, z = q[2] - Tubo.R * dn - dz; Kit k = new Kit(q[0], q[1], z * .5f, 60f); k.aoH = 0f; float yaw = (float) Math.atan2(q[4], q[3]);
            if (z < 4f) { k.flat(q[0], q[1], 0f, yaw); for (int sd = -1; sd <= 1; sd += 2) { k.box(-.9f, sd > 0 ? 3.4f : -8.4f, -1f, .9f, sd > 0 ? 8.4f : -3.4f, z + .45f, Kit.CONCRETE); k.beam(0f, sd * 5.2f, z + .2f, 0f, sd * 9.6f, z + 3.6f, 1.2f, .7f, Kit.CONCRETE); } w.done(k, false); continue; }
            float x = q[0], y = q[1], cx = (float) Math.cos(yaw) * .8f, cy = (float) Math.sin(yaw) * .8f, y0 = 7.5f, top = q[2] - 9.9f * dn, low = q[2] - 13.1f * dn; for (int e = -1; e <= 1; e += 2) { low = under(x + e * cx, y + e * cy, low, s); for (int sd = -1; sd <= 1; sd += 2) top = under(x + e * cx - sd * cy * y0 / .8f, y + e * cy + sd * cx * y0 / .8f, top, s); }
            float y1 = y0 + top * .13f; k.flat(x, y, 0f, yaw);   // duas pernas que se abrem para baixo; as travessas ficam todas abaixo do tubo
            for (int sd = -1; sd <= 1; sd += 2) { for (int e = -1; e <= 1; e += 2) k.beam(e * 1.6f, sd * y1, -1f, e * .8f, sd * y0, top, .55f, .55f, Kit.INDUST); k.box(-2.6f, sd * y1 - 1.3f, -1f, 2.6f, sd * y1 + 1.3f, .5f, Kit.CONCRETE); }
            int n = low < 3f ? 0 : Math.max(1, Math.round(low / 7f)); for (int j = 0; j < n; j++) { float za = low * j / n, zb = low * (j + 1) / n, ya = y1 + (y0 - y1) * za / top, yb = y1 + (y0 - y1) * zb / top, xa = 1.6f - .8f * za / top, xb = 1.6f - .8f * zb / top; for (int e = -1; e <= 1; e += 2) { k.beam(e * xa, -ya, za, e * xb, yb, zb, .26f, .26f, Kit.IRON); k.beam(e * xa, ya, za, e * xb, -yb, zb, .26f, .26f, Kit.IRON); k.beam(e * xb, -yb, zb, e * xb, yb, zb, .28f, .28f, Kit.IRON); } for (int sd = -1; sd <= 1; sd += 2) k.beam(-xa, sd * ya, za, xb, sd * yb, zb, .22f, .22f, Kit.IRON); }
            w.done(k, false, WorldGL.STEEL_C[planet], 0, 0);
        }
    }
}
