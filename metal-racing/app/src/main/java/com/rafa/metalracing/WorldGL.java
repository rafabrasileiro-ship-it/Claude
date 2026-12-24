package com.rafa.metalracing;

import android.opengl.GLES30;

import java.util.ArrayList;

/** Cenário de uma corrida no motor 3D: chão, pista, líquidos, muretas e estruturas (pórtico, looping, parafuso, dois níveis, globo). */
final class WorldGL implements Stage.Extra {
    /** Aparência de cada planeta. */
    static final class Look {
        float[] sun, sunC, fog, fogP, lift, gain, dust, cover = {.5f, .45f, .4f}; float exp, env, bloom = 1f, vig = .32f, sat = 1.06f, spec = 1f; float[][] g; int liq; int[] tint; float dark;
    }
    private static float[] f(float... a) { return a; }
    static final Look[] LOOKS = new Look[6];
    static {
        for (int i = 0; i < 6; i++) { LOOKS[i] = new Look(); LOOKS[i].lift = f(0, 0, 0); LOOKS[i].gain = f(1, 1, 1); }
        Look k = LOOKS[0];   // Chem VI: fundição no fim da tarde
        k.sun = f(-.62f, .34f, .70f); k.sunC = f(3.5f, 2.75f, 1.85f); k.env = .72f; k.exp = .66f; k.fog = f(.50f, .42f, .33f, .008f); k.fogP = f(8f, 0f, .30f, .05f); k.dust = f(.20f, .15f, .10f); k.liq = Track.ACID; k.gain = f(1.03f, 1f, .95f);
        k.g = new float[][]{{.165f, .19f, .21f, .115f}, {1.05f, 1.0f, .98f, 9.9f}, {1.15f, 1.5f, 2.15f, 17f}, {.42f, .47f, .53f, 3.9f}, {3.0f, 2.7f, 2.5f, 31f}, {.78f, .74f, .62f, 0f}, {.70f, .035f, .02f, 1f}, {.78f, .76f, .70f, 0}, {.115f, 11.1f, .52f, 0f}, {.45f, 1.0f, .06f, 1f}};
        k.tint = new int[]{0xFF8E8A82, 0xFFF2B705, 0xFF5C5248}; k.cover = f(.24f, .20f, .16f);
        k = LOOKS[1];   // Drakonis: lava e cinza
        k.sun = f(-.55f, .30f, .78f); k.sunC = f(2.2f, 1.30f, .72f); k.env = .42f; k.exp = .78f; k.fog = f(.16f, .070f, .045f, .013f); k.fogP = f(2f, 0f, .22f, .16f); k.dust = f(.075f, .06f, .055f); k.liq = Track.LAVA; k.dark = .55f; k.bloom = 1.15f; k.gain = f(1.06f, 1.0f, .90f);
        k.g = new float[][]{{.165f, .20f, .13f, .12f}, {1.0f, 1.12f, 1.30f, 23f}, {.20f, .21f, .235f, 9.3f}, {2.7f, 3.2f, 4.0f, 110f}, {1.7f, 1.55f, 1.55f, 31f}, {.80f, .62f, .45f, 0f}, {.85f, .16f, .01f, 1f}, {.05f, .045f, .045f, 0}, {0f, 11.0f, .56f, 0f}, {7f, 1.35f, .12f, 1f}};
        k.tint = new int[]{0xFF4A4446, 0xFF2C2628, 0xFF6B3A2A}; k.cover = f(.055f, .048f, .046f);
        k = LOOKS[2];   // Nho: gelo sob sol baixo
        k.sun = f(-.60f, .36f, .66f); k.sunC = f(3.1f, 2.70f, 2.2f); k.env = .92f; k.exp = .60f; k.fog = f(.62f, .74f, .90f, .009f); k.fogP = f(8f, 0f, .25f, .08f); k.dust = f(.75f, .80f, .86f); k.liq = Track.ICE; k.gain = f(.98f, 1f, 1.04f);
        k.g = new float[][]{{.165f, .16f, .09f, .14f}, {.62f, .66f, .74f, 5.2f}, {1.80f, 1.88f, 1.98f, 2.6f}, {2.05f, 2.14f, 2.18f, 3.8f}, {1.7f, 2.9f, 6.2f, 20f}, {.90f, .55f, .10f, 0f}, {.70f, .03f, .03f, .30f}, {.85f, .87f, .90f, 0}, {0f, 8.8f, .30f, 0f}, {.1f, .3f, .4f, 0f}};
        k.tint = new int[]{0xFFD9DEE4, 0xFFC62828, 0xFF7B8894}; k.cover = f(.80f, .84f, .90f);
        k = LOOKS[3];   // Bogmire: pântano com neblina
        k.sun = f(-.50f, .32f, .80f); k.sunC = f(2.05f, 1.95f, 1.35f); k.env = .70f; k.exp = .64f; k.fog = f(.25f, .31f, .22f, .011f); k.fogP = f(6f, 0f, .24f, .15f); k.dust = f(.09f, .075f, .04f); k.liq = 11; k.gain = f(.97f, 1.03f, .95f);
        k.g = new float[][]{{.165f, .19f, .17f, .13f}, {.44f, .44f, .42f, 4.4f}, {.80f, .80f, .66f, 16.5f}, {.66f, .74f, .58f, 10f}, {.70f, .78f, .75f, 7.9f}, {.72f, .72f, .60f, 0f}, {.62f, .55f, .03f, 1f}, {.05f, .05f, .045f, 0}, {.150f, 10.2f, .60f, 0f}, {.1f, .2f, .02f, 0f}};
        k.tint = new int[]{0xFF7A7D66, 0xFF4B5A32, 0xFF6D5A41}; k.cover = f(.075f, .105f, .022f);
        k = LOOKS[4];   // New Mojave: deserto ao sol
        k.sun = f(-.56f, .34f, .75f); k.sunC = f(4.1f, 3.35f, 2.45f); k.env = .74f; k.exp = .50f; k.fog = f(.86f, .66f, .45f, .008f); k.fogP = f(8f, 0f, .30f, .06f); k.dust = f(.55f, .36f, .20f); k.liq = 0; k.gain = f(1.03f, 1f, .95f);
        k.g = new float[][]{{.165f, .15f, .14f, .10f}, {2.6f, 2.75f, 3.2f, 22f}, {2.9f, 2.45f, 2.05f, 8.2f}, {.66f, .66f, .66f, 2.2f}, {.78f, .72f, .70f, 2.8f}, {.82f, .78f, .66f, 0f}, {.66f, .06f, .02f, .8f}, {.80f, .72f, .58f, 1f}, {0f, 9.4f, .30f, 0f}, {0f, 0f, 0f, 0f}};
        k.tint = new int[]{0xFFD8B58A, 0xFFB5452B, 0xFFC99A6B}; k.cover = f(.52f, .33f, .19f);
        k = LOOKS[5];   // Inferno Prime: arena neon à noite
        k.sun = f(-.50f, .30f, .81f); k.sunC = f(.62f, .70f, 1.25f); k.env = .55f; k.exp = .92f; k.fog = f(.050f, .030f, .105f, .012f); k.fogP = f(4f, 0f, .25f, .10f); k.dust = f(.05f, .045f, .07f); k.liq = 12; k.dark = 1f; k.bloom = 1.3f; k.vig = .4f; k.sat = 1.12f;
        k.g = new float[][]{{.165f, .17f, .16f, .15f}, {.85f, .85f, .95f, 17f}, {1.5f, 1.6f, 2.1f, 38f}, {1.0f, 1.05f, 1.4f, 14.5f}, {.62f, .64f, .92f, 25f}, {.35f, .95f, 1.3f, .55f}, {.75f, .02f, .55f, 1f}, {.03f, .55f, .75f, 2f}, {.16f, 13.0f, .0f, 0f}, {.12f, .5f, 1.1f, 1f}};
        k.tint = new int[]{0xFF3A3852, 0xFFE040FB, 0xFF22D3EE};
    }

    final Stage s; final Track t; final int planet; final Look look; final Terrain ter;
    private ArrayList<Gfx.Ground> terr, road, liq;
    /** Malha fixa do cenário: posição de origem, raio, e se é uma estrutura que pode ser vazada diante do carro. */
    static final class Fixed { Gfx.Mesh m; float x, y, z, r, cx, cy, cz; boolean peek, cast = true, sign; float dirt = .55f, hgt = 1.1f, soot, spin, swing, yaw; int c0, c1, c2; }
    final ArrayList<Fixed> fixed = new ArrayList<>(); final ArrayList<float[]> smokes = new ArrayList<>();   // chaminés: x, y, z, tipo
    private Gfx.Prog pRoad, pTerr, pLiq, pDepth; int chA, chN;
    private final float[] o4 = new float[4];
    final float hw = 12f, BAR = 12.35f; Props props;

    WorldGL(Stage s, Track t, int planet) {
        this.s = s; this.t = t; this.planet = planet; look = LOOKS[planet];
        ter = new Terrain(t, planet);
        String def = s.soft ? "#define SOFT\n" : "";
        pRoad = Stage.prog("pista", Shaders.GND_V, Shaders.ROAD_F, def); pTerr = Stage.prog("terreno", Shaders.GND_V, Shaders.TERR_F, def); pLiq = Stage.prog("liquido", Shaders.GND_V, Shaders.LIQ_F, def); pDepth = Stage.prog("sombra chão", Shaders.GND_DEPTH_V, Shaders.DEPTH_F, "");
        chA = Gfx.texArray(s.fs, "chao" + planet + "_a.tex", true, 0); chN = Gfx.texArray(s.fs, "chao" + planet + "_n.tex", true, 0);
        terr = ter.terrain(); road = ter.road(); terr.addAll(ter.skirts); liq = ter.liquid(look.liq);
        barriers(); structures(); props = new Props(this);
        Gfx.check("mundo");
    }

    void apply() {
        Look k = look;
        for (int i = 0; i < 3; i++) { s.sun[i] = k.sun[i]; s.sunC[i] = k.sunC[i]; s.lift[i] = k.lift[i]; s.gain[i] = k.gain[i]; s.dirtC[i] = k.dust[i]; }
        for (int i = 0; i < 4; i++) { s.fog[i] = k.fog[i]; s.fogP[i] = k.fogP[i]; }
        if (t.kind == 3) { s.fog[3] *= 1.7f; s.fogP[0] += 14f; } s.fogP[1] = ter.base; s.exposure = k.exp; s.envK = k.env; s.bloomK = k.bloom; s.vignette = k.vig; s.saturation = k.sat;
    }

    void free() {
        props.free();
        for (Gfx.Ground g : terr) g.free(); for (Gfx.Ground g : road) g.free(); for (Gfx.Ground g : liq) g.free();
        for (Fixed x : fixed) x.m.free(); fixed.clear();
        for (Gfx.Prog p : new Gfx.Prog[]{pRoad, pTerr, pLiq, pDepth}) GLES30.glDeleteProgram(p.id);
        Gfx.delTex(chA); Gfx.delTex(chN); Gfx.delTex(sky); sky = 0;
    }
    private int sky;
    /** Horizonte do planeta (só as câmeras baixas o mostram): carregado na primeira vez que faz falta. */
    int sky() {
        if (sky == 0) { sky = Fx.tex2(s.fs, "horizonte" + planet + ".tex"); GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT); }
        return sky;
    }

    // ------------------------------------------------------------------ desenho do chão
    @Override public void shadow(Stage st, float[] lvp) {
        pDepth.use(); pDepth.m4("uVP", lvp);
        for (Gfx.Ground g : road) if (g.cast && st.shaded(g.cx, g.cy, g.cz, g.cr) && st.visible(g.cx, g.cy, g.cz, g.cr + 30f)) g.draw();
        for (Gfx.Ground g : terr) if (g.cast && st.shaded(g.cx, g.cy, g.cz, g.cr) && st.visible(g.cx, g.cy, g.cz, g.cr + 25f)) g.draw();
    }
    private void prep(Stage st, Gfx.Prog p) {
        st.frame(p); float[] u = new float[40];
        for (int i = 0; i < 10; i++) System.arraycopy(look.g[i], 0, u, i * 4, 4);
        u[35] = ter.base; p.v4("uG", 10, u); p.f("uLen", t.n * Track.SPACING);
    }
    int drawn;
    @Override public void solid(Stage st) {
        Stage.bind(0, GLES30.GL_TEXTURE_2D_ARRAY, chA); Stage.bind(1, GLES30.GL_TEXTURE_2D_ARRAY, chN); drawn = 0;
        prep(st, pRoad); for (Gfx.Ground g : road) if (st.visible(g.cx, g.cy, g.cz, g.cr)) { g.draw(); drawn += g.count / 3; }
        prep(st, pTerr); for (Gfx.Ground g : terr) if (st.visible(g.cx, g.cy, g.cz, g.cr)) { g.draw(); drawn += g.count / 3; }
        if (!liq.isEmpty()) { prep(st, pLiq); for (Gfx.Ground g : liq) if (st.visible(g.cx, g.cy, g.cz, g.cr)) { g.draw(); drawn += g.count / 3; } }
    }
    @Override public void blend(Stage st) { }

    /** Põe no quadro as malhas fixas e os adereços visíveis. */
    void place(float px, float py, float pz, boolean peek) {
        props.place(1f);
        for (Fixed x : fixed) {
            if (!s.visible(x.cx, x.cy, x.cz, x.r + 6f)) continue;
            Stage.Item it = s.add(x.m); it.two = false;
            if (x.spin != 0f || x.swing != 0f) {   // gira em torno do próprio eixo x (cata-vento) ou balança em torno do eixo y (bomba de petróleo)
                float c = (float) Math.cos(x.yaw), q = (float) Math.sin(x.yaw), a = x.swing != 0f ? x.swing * (float) Math.sin(s.time * 1.3f + x.x) : s.time * x.spin, ca = (float) Math.cos(a), sa = (float) Math.sin(a);
                if (x.swing != 0f) it.node(0, c * ca, -q, c * sa, x.x, q * ca, c, q * sa, x.y, -sa, 0f, ca, x.z); else it.node(0, c, -q * ca, q * sa, x.x, q, c * ca, -c * sa, x.y, 0f, sa, ca, x.z);
            } else it.place(0, x.x, x.y, x.z, 0f, 1f); it.bx = x.cx; it.by = x.cy; it.bz = x.cz; it.br = x.r; it.dirt = x.dirt; it.hgt = x.hgt; it.cast = x.cast; it.wear = .55f; it.soot = x.soot;
            CarGL.color(it.paint, x.c0); CarGL.color(it.paint2, x.c1); CarGL.color(it.slot, x.c2); float pul = .5f + .5f * (float) Math.sin(s.time * 2.2f + x.x * .05f); it.lit[7] = .75f + .35f * pul; it.lit[1] = 1f;
            it.peek = peek && x.peek && (x.cx - px) + (x.cy - py) + (x.cz - pz) * 1.4f > -x.r * .6f;
            if (x.sign && sign < 1f) { it.peek = true; it.fade = sign; it.ghost = sign <= 0f; }
        }
    }
    private float[] gate; private float sign = 1f;   // gate: posição e sentido do pórtico; sign: quanto o painel dele aparece
    /** O painel do pórtico se apaga enquanto estiver entre a câmera (e) e o carro do jogador; a treliça, vazada, continua no lugar. v = velocidade ao longo da pista. */
    void gate(float[] e, float x, float y, float z, float len, float vx, float vy, float dt) {
        if (gate == null) return; float h0 = gate[2] + 7.2f, h1 = gate[2] + 9.6f, to = 1f;
        if (e[2] > h0 && z < h0) {
            float k0 = (h0 - z) / (e[2] - z), k1 = Math.min(1f, (h1 - z) / (e[2] - z)), dx = x - gate[0], dy = y - gate[1], ex = e[0] - x, ey = e[1] - y, a = dx * gate[3] + dy * gate[4], b = ex * gate[3] + ey * gate[4], u = a + b * k0, v = a + b * k1;
            float d = u * v <= 0f ? 0f : Math.min(Math.abs(u), Math.abs(v)), l = Math.abs((dx + ex * k0) * gate[4] - (dy + ey * k0) * gate[3]); if (l < 17f && d < 2.2f + len * .5f + Math.abs(vx * gate[3] + vy * gate[4]) * .16f) to = 0f;
        }
        sign += Math.max(-dt * 7f, Math.min(dt * 5f, to - sign));
    }
    Fixed keep(Gfx.Mesh m, float[] at, boolean peek) {
        Fixed x = new Fixed(); x.m = m; x.x = at[0]; x.y = at[1]; x.z = at[2]; float[] b = m.box; x.cx = (b[0] + b[3]) / 2; x.cy = (b[1] + b[4]) / 2; x.cz = (b[2] + b[5]) / 2;
        x.r = (float) Math.sqrt((b[3] - b[0]) * (b[3] - b[0]) + (b[4] - b[1]) * (b[4] - b[1]) + (b[5] - b[2]) * (b[5] - b[2])) / 2; x.peek = peek; x.c0 = look.tint[0]; x.c1 = look.tint[1]; x.c2 = look.tint[2]; fixed.add(x); return x;
    }
    Fixed done(Kit k, boolean peek) { return done(k, peek, 0, 0, 0); }
    /** Guarda as malhas do kit; c0..c2 = cores das peças pintáveis (0 = as do planeta). */
    Fixed done(Kit k, boolean peek, int c0, int c1, int c2) { k.flush(0, 0, 0); Fixed f = null; for (int i = 0; i < k.meshes.size(); i++) { f = keep(k.meshes.get(i), k.at.get(i), peek); if (c0 != 0) f.c0 = c0; if (c1 != 0) f.c1 = c1; if (c2 != 0) f.c2 = c2; } return f; }

    // ------------------------------------------------------------------ muretas
    boolean wall(int i) { return !t.globe && !ter.skip[i] && !t.open[i] && i != t.loopIdx; }

    private final float[] a4 = new float[4], b4 = new float[4];
    /** Referencial da mureta do lado sd no trecho i: x ao longo da pista, y para fora, z para cima. Devolve o comprimento. */
    private float edgeFrame(Kit k, int i, int sd, float off) {
        ter.row(i, false, a4); ter.row(i, true, b4); if (i == t.wrap(t.loopIdx + 1) && t.loopIdx >= 0) { }
        float d = sd * off, z0 = ter.edgeZ(i, false, sd * 12f), z1 = ter.edgeZ(i, true, sd * 12f), ax = a4[0] + a4[2] * d, ay = a4[1] + a4[3] * d, bx = b4[0] + b4[2] * d, by = b4[1] + b4[3] * d;
        float dx = bx - ax, dy = by - ay, dz = z1 - z0, l = (float) Math.sqrt(dx * dx + dy * dy + dz * dz), h = (float) Math.sqrt(dx * dx + dy * dy);
        k.frame((ax + bx) / 2, (ay + by) / 2, (z0 + z1) / 2, dx / l, dy / l, dz / l, -dy / h * sd, dx / h * sd, 0f, sd < 0);
        return l;
    }

    private void barriers() {
        if (t.globe) return;
        final int B = 16;
        for (int s0 = 0; s0 < t.n; s0 += B) {
            int m = t.wrap(s0 + B / 2); Kit k = new Kit(t.px[m], t.py[m], t.rampZ[m] * (t.kind == 3 ? 1f : 0f), 80f);
            for (int i = s0; i < Math.min(t.n, s0 + B); i++) if (wall(i)) for (int sd = -1; sd <= 1; sd += 2) { float l = edgeFrame(k, i, sd, BAR); k.u0 = (i - s0) * 3f; segment(k, i, sd, l); }
            if (!k.empty()) done(k, false);
        }
    }
    private static float rnd(int a, int b) { int n = a * 374761393 + b * 668265263; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) & 0xFFFFFF) / 16777215f; }

    private static final float[] JERSEY = {-.02f, 0f, 0f, .10f, .16f, .34f, .22f, .92f, .40f, .92f, .46f, .34f, .62f, .10f, .64f, 0f};
    private void segment(Kit k, int i, int sd, float l) {
        float h = l * .5f; boolean curve = Math.abs(t.curv[i]) > .009f, ad = !curve && (i / 2) % 9 < 5 && t.zone[i] == Track.ASPH; float r = rnd(i, sd);
        k.aoMin = .5f; k.aoH = .55f;
        switch (planet) {
            case 0: {   // defensa metálica dupla sobre base de concreto
                k.prism(-h + .02f, h - .02f, new float[]{.02f, 0f, .02f, .30f, .08f, .36f, .40f, .36f, .46f, .30f, .46f, 0f}, Kit.STONE, true);
                k.box(-h - .06f, .20f, .30f, -h + .06f, .34f, 1.30f, Kit.IRON);
                for (int e = 0; e < 2; e++) { float zc = .60f + e * .42f; k.prism(-h, h, new float[]{.18f, zc - .17f, .05f, zc - .13f, .04f, zc - .06f, .13f, zc, .04f, zc + .06f, .05f, zc + .13f, .18f, zc + .17f, .22f, zc + .16f, .19f, zc, .22f, zc - .16f, .18f, zc - .17f}, curve ? (((i & 1) == 0) ? Kit.RED : Kit.WHITE) : Kit.STEEL, !wall(t.wrap(i - 1)) || !wall(t.wrap(i + 1))); }
                if ((i & 3) == 0) k.box(-h - .05f, .0f, .76f, -h + .05f, .05f, .86f, Kit.N_ORA);
                break; }
            case 1: {   // blocos de basalto com fita de luz
                float g = .035f; k.prism(-h + g, h - g, new float[]{-.02f, 0f, .02f, .62f, .10f, .70f, .10f, .80f, .02f, .86f, .06f, 1.16f, .18f, 1.28f, .52f, 1.28f, .64f, 1.10f, .72f, 0f}, r < .5f ? Kit.STONE : Kit.STONE2, true);
                k.box(-h + .15f, .085f, .715f, h - .15f, .12f, .785f, Kit.N_ORA, 4);
                k.box(-h - .10f, .12f, 0f, -h + .10f, .60f, 1.34f, Kit.IRON);
                break; }
            case 2: {   // blocos vermelhos e brancos cobertos de neve
                k.prism(-h + .02f, h - .02f, new float[]{-.04f, 0f, 0f, .16f, .10f, .40f, .14f, 1.02f, .20f, 1.08f, .52f, 1.08f, .58f, 1.02f, .62f, .40f, .74f, .16f, .78f, 0f}, (i & 1) == 0 ? Kit.RED : Kit.WHITE, true);
                float a = .06f + .10f * r; k.aoH = 0f; k.prism(-h - .01f, h + .01f, new float[]{.10f, 1.04f, .10f, 1.12f + a * .5f, .20f, 1.17f + a, .38f, 1.20f + a, .54f, 1.15f + a, .64f, 1.08f, .64f, 1.02f}, Kit.SNOW, true);
                k.prism(-h - .02f, h + .02f, new float[]{-.42f - r * .2f, -.02f, -.20f, .10f + r * .10f, .04f, .20f + r * .10f, .3f, .22f}, Kit.SNOW, false);
                break; }
            case 3: {   // pranchas de madeira em mourões, com pneus na base
                for (int q = 0; q < 3; q++) { float z = .20f + q * .36f, j = (rnd(i * 3 + q, sd) - .5f) * .05f; k.u0 = i * 3f + q * 1.7f; k.box(-h - .03f, .06f + (q & 1) * .02f, z + j, h + .03f, .13f + (q & 1) * .02f, z + .29f + j, Kit.WOOD, 63); }
                k.box(-h - .09f, .13f, 0f, -h + .09f, .33f, 1.32f + r * .12f, Kit.WOOD); k.box(-.07f, .13f, 0f, .07f, .27f, 1.2f, Kit.RUST);
                if (curve) for (int q = 0; q < 3; q++) k.prism(-h + q * l / 3 + .03f, -h + (q + 1) * l / 3 - .03f, new float[]{-.42f, 0f, -.50f, .10f, -.50f, .20f, -.42f, .29f, -.44f, .32f, -.51f, .42f, -.51f, .52f, -.43f, .60f, .02f, .60f}, Kit.TYRE, true);
                break; }
            case 4: {   // concreto castigado com faixa pintada e trilho enferrujado
                k.prism(-h + .03f, h - .03f, JERSEY, Kit.STONE, true); k.box(-h + .03f, .185f, .50f, h - .03f, .24f, .78f, curve ? ((i & 1) == 0 ? Kit.RED : Kit.WHITE) : Kit.STONE2, 4);
                k.beam(-h - .02f, .31f, 1.20f, h + .02f, .31f, 1.20f, .10f, .16f, Kit.RUST); k.box(-h - .05f, .26f, .85f, -h + .05f, .36f, 1.25f, Kit.RUST); k.box(-.05f, .26f, .85f, .05f, .36f, 1.15f, Kit.RUST);
                k.aoH = 0f; if (r > .35f) k.prism(-h, h, new float[]{.55f, .30f * r, 1.0f, .24f * r, 1.6f, -.03f}, Kit.STONE3, false);
                break; }
            default: {  // painel escuro com tubos de neon: ciano de um lado, magenta do outro
                int n = sd > 0 ? Kit.N_MAG : Kit.N_CYAN;
                k.prism(-h + .02f, h - .02f, new float[]{-.02f, 0f, .0f, .16f, .12f, .30f, .12f, .98f, .02f, 1.06f, .02f, 1.24f, .10f, 1.30f, .44f, 1.30f, .52f, 1.20f, .56f, 0f}, Kit.BLACK, true);
                k.box(-h, -.005f, 1.10f, h, .03f, 1.20f, n, 4 | 32 | 16); k.box(-h + .02f, .0f, .055f, h - .02f, .005f, .10f, n, 4); k.box(-h - .05f, .02f, 0f, -h + .05f, .56f, 1.32f, Kit.STEEL);
            }
        }
        if (ad && planet != 3) {   // faixa de patrocinador de 6 m (dois trechos)
            int pair = i / 2, cell = (pair * 7 + (sd > 0 ? 5 : 0)) % 24, half = i & 1; float u0 = (cell % 2) * 8f, v0 = (cell / 2) * (16f / 12f), v1 = v0 + 16f / 12f;
            float ua = u0 + (sd < 0 ? half : 1 - half) * 4f, ub = ua + 4f, y0 = planet == 1 ? -.01f : planet == 2 ? .095f : planet == 5 ? .10f : planet == 4 ? .17f : -.01f, z0 = planet == 5 ? .34f : planet == 1 ? .10f : planet == 0 ? .42f : planet == 2 ? .36f : .36f, z1 = z0 + (planet == 1 ? .50f : planet == 0 ? .76f : .60f); if (planet == 1) y0 = -.025f;
            k.aoH = 0f; k.box(-h, y0 + .004f, z0, h, y0 + .03f, z1, Kit.BLACK, 1 | 2 | 8 | 16 | 32);
            // visto de dentro da pista: à direita do observador fica +x quando sd < 0
            if (sd < 0) k.plate(Kit.p(-h, y0, z0), Kit.p(h, y0, z0), Kit.p(h, y0, z1), Kit.p(-h, y0, z1), ua, v0, ub, v1, Kit.BANNER); else k.plate(Kit.p(-h, y0, z0), Kit.p(h, y0, z0), Kit.p(h, y0, z1), Kit.p(-h, y0, z1), ub, v0, ua, v1, Kit.BANNER);
        }
    }

    // ------------------------------------------------------------------ estruturas da pista
    private final float[] fr = new float[12];
    /** Faixas de aviso atravessadas na pista a partir de (x, y, z): amarelas antes da entrada, verdes depois da saída. */
    private void stripes(Kit k, float x, float y, float z, float tx, float ty, float from, int mat) {
        for (int i = 0; i < 4; i++) { float d = from + i * 2.4f; k.frame(x + tx * d, y + ty * d, z, tx, ty, 0, -ty, tx, 0, false); k.aoH = 0f; k.box(0f, -hw + .75f, .0f, 1.2f, hw - .75f, .03f, mat, 32); }
    }

    /** Quadro da fita: ponto do eixo, frente, teto e lateral (12 valores) na posição q. */
    interface Ribbon { void at(float q, float[] o); }

    /** Fita vazada de aço: longarinas, travessas e guarda-rodas nas bordas. w = forma que dá a largura em cada ponto (nulo = largura da pista). */
    private void ribbon(Ribbon r, Fita w, float len, float step) {
        int n = Math.round(len / step); step = len / n; float[] a = new float[12], b = new float[12], c = new float[12]; r.at(len / 2, a); Kit k = new Kit(a[0], a[1], a[2], 80f); k.aoH = 0f;
        for (int i = 0; i < n; i++) {
            float q0 = i * step, q1 = q0 + step, h0 = w == null ? hw : w.half(q0), h1 = w == null ? hw : w.half(q1); r.at(q0, a); r.at(q1, b); r.at(q0 + step / 2, c);
            if (i % 14 == 0 && i > 0) k.flush(c[0], c[1], c[2]);
            k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false); k.u0 = i * step;
            for (int j = 0; j <= 8; j++) {   // longarinas sob a grade
                float f = -1f + j * .25f; boolean e = j == 0 || j == 8; rail(k, a, b, f * h0, f * h1, -.20f, e ? .30f : .13f, e ? .34f : .20f, e ? Kit.INDUST : Kit.IRON, i == 0 ? 1 : i == n - 1 ? 2 : 0);
            }
            for (int e = 0; e < 2; e++) {   // travessas (o piso)
                float q = q0 + (e + .5f) * step / 2f, h = w == null ? hw : w.half(q); r.at(q, c); k.frame(c[0], c[1], c[2], c[3], c[4], c[5], c[9], c[10], c[11], side(c));
                k.box(-.095f * step, -h, -.10f, .095f * step, h, .0f, (i % 4 == 0 && e == 0) ? Kit.INDUST : Kit.STEEL, 63);
            }
            k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false);
            for (int sd = -1; sd <= 1; sd += 2) rail(k, a, b, sd * h0, sd * h1, .42f, .16f, .12f, (i / 2) % 2 == 0 ? Kit.RED : Kit.WHITE, i == 0 ? 1 : i == n - 1 ? 2 : 0);
            k.frame(a[0], a[1], a[2], a[3], a[4], a[5], a[9], a[10], a[11], side(a));
            for (int sd = -1; sd <= 1; sd += 2) { k.box(-.05f, sd * h0 - .05f, 0f, .05f, sd * h0 + .05f, .42f, Kit.IRON); if (i % 3 == 0) k.box(-.09f, sd * h0 - .09f + sd * .10f, .30f, .09f, sd * h0 + .09f + sd * .10f, .48f, planet == 5 ? (sd > 0 ? Kit.N_MAG : Kit.N_CYAN) : Kit.N_ORA); }
        }
        done(k, true, STEEL_C[planet], 0, 0);
    }
    private static final int[] STEEL_C = {0xFFD9A514, 0xFFB5482A, 0xFFC62828, 0xFF9A9A4A, 0xFFB5452B, 0xFF5E35B1};

    /**
     * Sustentação de uma fita: a cada passo um anel de oito lados que gira junto com o piso, como a rosca de um parafuso, preso a ele por escoras e
     * apoiado em dois pés até o chão; por baixo do piso corre um tubo mestre. Onde a curva é fechada (o meio-looping) os anéis dão lugar só ao tubo.
     */
    private void cage(Ribbon r, Fita w, boolean rev, float len, float pass, float ground) {
        float[] a = new float[12], b = new float[12]; r.at(len / 2, a); Kit k = new Kit(a[0], a[1], a[2], 80f); k.aoH = 0f; final float D = 1.55f;
        int m = Math.round(len / 3f); float st = len / m, lx = 0, ly = 0, lz = 0; boolean on = false;
        for (int i = 0; i <= m; i++) {   // tubo mestre e escoras em V
            float q = i * st, h = .55f * (w == null ? hw : w.half(rev ? len - q : q)); r.at(q, a); float x = a[0] - a[6] * D, y = a[1] - a[7] * D, z = a[2] - a[8] * D; boolean now = z > ground + .5f;
            if (i % 10 == 0) k.flush(a[0], a[1], a[2]); k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false);
            if (now && on) k.tube(lx, ly, lz, x, y, z, .34f, 8, Kit.INDUST);
            if (now) for (int sd = -1; sd <= 1; sd += 2) k.tube(x, y, z, a[0] + a[9] * h * sd - a[6] * .3f, a[1] + a[10] * h * sd - a[7] * .3f, a[2] + a[11] * h * sd - a[8] * .3f, .12f, 6, Kit.IRON);
            on = now; lx = x; ly = y; lz = z;
        }
        int g = Math.round(len / pass); pass = len / g; float[] px = new float[9], py = new float[9], pz = new float[9];
        for (int i = 1; i < g; i++) {
            float q = i * pass; r.at(q, a); if (w != null && w.bend(rev ? len - q : q) > .045f || a[2] - ground < 1.2f && a[8] > .97f) continue;
            float h = w == null ? hw : w.half(rev ? len - q : q), R = 1.082f * (h + .7f), c = .33f * R; k.flush(a[0], a[1], a[2]); k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false);
            for (int e = 0; e <= 8; e++) { double an = Math.PI / 8 + e * Math.PI / 4; float u = (float) Math.cos(an) * R, v = c + (float) Math.sin(an) * R; px[e] = a[0] + a[9] * u + a[6] * v; py[e] = a[1] + a[10] * u + a[7] * v; pz[e] = a[2] + a[11] * u + a[8] * v; }
            for (int e = 0; e < 8; e++) bar(k, px[e], py[e], pz[e], px[e + 1], py[e + 1], pz[e + 1], .36f, ground, Kit.INDUST);
            for (int sd = -1; sd <= 1; sd += 2) {
                float u0 = sd * h, u1 = sd * R * .924f, up = -.2f; bar(k, a[0] + a[9] * u0 + a[6] * up, a[1] + a[10] * u0 + a[7] * up, a[2] + a[11] * u0 + a[8] * up, a[0] + a[9] * u1 + a[6] * up, a[1] + a[10] * u1 + a[7] * up, a[2] + a[11] * u1 + a[8] * up, .3f, ground, Kit.IRON);
                float u = sd * R * .383f, v = c - R * .924f; bar(k, a[0] + a[9] * u + a[6] * v, a[1] + a[10] * u + a[7] * v, a[2] + a[11] * u + a[8] * v, a[0] + a[9] * u - a[6] * .3f, a[1] + a[10] * u - a[7] * .3f, a[2] + a[11] * u - a[8] * .3f, .26f, ground, Kit.IRON);
                int far = 0; for (int e = 1; e < 8; e++) if (sd * (nxy(px[e], py[e], a) - nxy(px[far], py[far], a)) > .05f) far = e;   // pé: do canto mais aberto do anel até o chão
                if (pz[far] > ground + 1.5f) { k.tube(px[far], py[far], ground - 1f, px[far], py[far], pz[far], .30f, 8, Kit.INDUST); k.flat(px[far], py[far], ground, 0f); k.box(-.8f, -.8f, -1f, .8f, .8f, .3f, Kit.CONCRETE); k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false); }
            }
        }
        done(k, true, STEEL_C[planet], 0, 0);
    }
    /** Distância lateral (em planta) de um ponto ao eixo da fita em a. */
    private static float nxy(float x, float y, float[] a) { float l = Math.max(1e-3f, (float) Math.hypot(a[3], a[4])); return ((y - a[1]) * a[3] - (x - a[0]) * a[4]) / l; }
    /** Viga entre dois pontos, cortada no nível do chão. */
    private static void bar(Kit k, float x0, float y0, float z0, float x1, float y1, float z1, float w, float g, int mat) {
        g -= .4f; if (z0 < g && z1 < g) return; if (z0 < g) { float f = (g - z0) / (z1 - z0); x0 += (x1 - x0) * f; y0 += (y1 - y0) * f; z0 = g; } else if (z1 < g) { float f = (g - z1) / (z0 - z1); x1 += (x0 - x1) * f; y1 += (y0 - y1) * f; z1 = g; }
        k.beam(x0, y0, z0, x1, y1, z1, w, w, mat);
    }
    /** true quando (frente, lateral, teto) forma base espelhada em relação à regra da mão direita. */
    private static boolean side(float[] c) { float x = c[4] * c[11] - c[5] * c[10], y = c[5] * c[9] - c[3] * c[11], z = c[3] * c[10] - c[4] * c[9]; return x * c[6] + y * c[7] + z * c[8] < 0f; }
    private static void rail(Kit k, float[] a, float[] b, float ua, float ub, float up, float w, float h, int mat, int cap) {
        // barra que segue a fita: seção retangular orientada pelo teto local
        float[][] p = new float[8][];
        for (int e = 0; e < 2; e++) { float[] c = e == 0 ? a : b; for (int q = 0; q < 4; q++) { float du = (e == 0 ? ua : ub) + (q == 1 || q == 2 ? w / 2 : -w / 2), dz = up + (q > 1 ? h / 2 : -h / 2); p[e * 4 + q] = new float[]{c[0] + c[9] * du + c[6] * dz, c[1] + c[10] * du + c[7] * dz, c[2] + c[11] * du + c[8] * dz}; } }
        boolean m = side(a);
        for (int e = 0; e < 2; e++) if ((cap & 1 << e) != 0) { float[] A = p[e * 4], B = p[e * 4 + 1], C = p[e * 4 + 2], D = p[e * 4 + 3]; if (m == (e == 0)) k.quad(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], D[0], D[1], D[2], mat); else k.quad(A[0], A[1], A[2], D[0], D[1], D[2], C[0], C[1], C[2], B[0], B[1], B[2], mat); }
        for (int q = 0; q < 4; q++) { int n = (q + 1) % 4; float[] A = p[q], B = p[4 + q], C = p[4 + n], D = p[n]; if (m) k.quad(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], D[0], D[1], D[2], mat); else k.quad(A[0], A[1], A[2], D[0], D[1], D[2], C[0], C[1], C[2], B[0], B[1], B[2], mat); }
    }

    private void structures() {
        if (t.globe) { globe(); return; }
        gantry(); edges();
        if (t.loopIdx >= 0) {
            final int i = t.loopIdx; final float R = Track.LOOP_R, dir = t.loopDir;
            ribbon((q, o) -> {
                float th = q / R, sn = (float) Math.sin(th), cs = (float) Math.cos(th), la = dir * Track.loopLat(th), ld = dir * Track.loopLatD(th), h = 1f / (float) Math.sqrt(R * R + ld * ld);
                float f = R * cs * h, l = ld * h, u = R * sn * h;   // frente em (pista, lateral, cima)
                o[0] = t.px[i] + t.tx[i] * R * sn + t.nx[i] * la; o[1] = t.py[i] + t.ty[i] * R * sn + t.ny[i] * la; o[2] = R * (1f - cs) + .02f;
                o[3] = t.tx[i] * f + t.nx[i] * l; o[4] = t.ty[i] * f + t.ny[i] * l; o[5] = u; o[6] = -t.tx[i] * sn; o[7] = -t.ty[i] * sn; o[8] = cs;
                o[9] = t.nx[i]; o[10] = t.ny[i]; o[11] = 0f;
            }, null, 2f * (float) Math.PI * R, 1.05f);
            Kit k = new Kit(t.px[i] + t.nx[i] * dir * 12f, t.py[i] + t.ny[i] * dir * 12f, 0, 80f); stripes(k, t.px[i], t.py[i], .02f, t.tx[i], t.ty[i], -11f, Kit.INDUST);
            stripes(k, t.px[i] + t.nx[i] * dir * Track.LOOP_SHIFT, t.py[i] + t.ny[i] * dir * Track.LOOP_SHIFT, .02f, t.tx[i], t.ty[i], 3f, Kit.N_GRE);
            // arcos de sustentação dos dois lados
            for (int sd = 0; sd < 2; sd++) { float la = sd == 0 ? -dir * 13.6f : dir * (Track.LOOP_SHIFT + 13.6f); k.frame(t.px[i] + t.nx[i] * la, t.py[i] + t.ny[i] * la, 0, t.tx[i], t.ty[i], 0, t.nx[i], t.ny[i], 0, false); for (int e = -1; e <= 1; e += 2) k.beam(e * 9.4f, 0, -1f, e * 1.2f, 0, 17.0f, .42f, .42f, Kit.INDUST); for (int e = 1; e < 5; e++) { float z = e * 3.5f, x = 9.4f - z * .46f; k.beam(-x, 0, z, x, 0, z, .2f, .2f, Kit.IRON); } }
            k.frame(t.px[i], t.py[i], 0, t.tx[i], t.ty[i], 0, t.nx[i], t.ny[i], 0, false);
            for (int e = -1; e <= 1; e += 2) k.beam(e * 1.2f, -dir * 13.6f, 16.7f, e * 1.2f, dir * (Track.LOOP_SHIFT + 13.6f), 16.7f, .34f, .34f, Kit.INDUST);
            done(k, true);
        }
        if (t.screwIdx >= 0) {
            final int i = t.screwIdx; final Fita w = Track.screw(t.screwTurns);
            Ribbon r = (q, o) -> { t.ride(0, q, 0f, o); o[2] += .03f; };
            ribbon(r, w, w.len, 1.35f); cage(r, w, false, w.len, 16f, 0f);
            Kit k = new Kit(t.px[i] + t.tx[i] * w.adv / 2, t.py[i] + t.ty[i] * w.adv / 2, 0, 110f); stripes(k, t.px[i], t.py[i], .02f, t.tx[i], t.ty[i], -11f, Kit.INDUST); stripes(k, t.px[i] + t.tx[i] * w.adv, t.py[i] + t.ty[i] * w.adv, .02f, t.tx[i], t.ty[i], 3f, Kit.N_GRE);
            done(k, true);
        }
        if (t.kind == 3) {
            for (int b = 0; b < 2; b++) { final boolean B = b == 1; Ribbon r = (q, o) -> t.ride(B ? 2 : 1, q, 0f, o); ribbon(r, null, Track.TL_Q, 1.2f); cage(r, Fitas.NIVEIS, B, Track.TL_Q, 16f, ter.base); }
            Kit k = new Kit(350f, 0, -15f, 60f);   // pilares da reta de cima
            for (float x = 12f; x < Track.TL_X0 - 5f; x += 36f) {
                k.flush(x, 0, -15f); k.frame(x, 0, 0, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f;
                for (int sd = -1; sd <= 1; sd += 2) { k.beam(0, sd * 15.4f, Track.TL_ZD - 1f, 0, sd * 13.2f, -1.0f, 1.0f, 1.0f, Kit.CONCRETE); k.box(-1.5f, sd * 15.4f - 1.5f, Track.TL_ZD - 1f, 1.5f, sd * 15.4f + 1.5f, Track.TL_ZD + .7f, Kit.CONCRETE); }
                k.beam(0, -14f, -1.7f, 0, 14f, -1.7f, 1.1f, 1.3f, Kit.CONCRETE); k.beam(0, -15f, -12f, 0, 15f, -12f, .7f, .8f, Kit.CONCRETE);
            }
            done(k, false); deck();
            Kit w = new Kit(0, 0, 0, 90f);
            for (int e = 0; e < 2; e++) { int en = t.tlEntry[e], ex = t.tlExit[e]; w.flush(t.px[en], t.py[en], t.rampZ[en]); stripes(w, t.px[en], t.py[en], t.rampZ[en] + .02f, t.tx[en], t.ty[en], -11f, Kit.INDUST); w.flush(t.px[ex], t.py[ex], t.rampZ[ex]); stripes(w, t.px[ex], t.py[ex], t.rampZ[ex] + .02f, t.tx[ex], t.ty[ex], 3f, Kit.N_GRE); }
            done(w, false);
        }
    }

    /** Parte de baixo e laterais das pistas elevadas (dois níveis), dos trechos sem mureta e das rampas. */
    private void deck() {
        for (int s0 = 0; s0 < t.n; s0 += 12) {
            Kit k = new Kit(t.px[s0], t.py[s0], t.rampZ[s0], 60f);
            for (int i = s0; i < Math.min(t.n, s0 + 12); i++) {
                if (ter.skip[i] || t.sec[i] != Track.TL_U) continue;
                k.flat(t.px[i], t.py[i], t.rampZ[i], (float) Math.atan2(t.ty[i], t.tx[i])); k.aoH = 0f; k.u0 = i * 3f;
                k.box(-1.5f, -12.5f, -.55f, 1.5f, 12.5f, -.06f, Kit.CONCRETE, 4 | 8 | 16);
                for (int sd = -1; sd <= 1; sd++) k.box(-1.5f, sd * 8f - .35f, -1.5f, 1.5f, sd * 8f + .35f, -.55f, Kit.IRON, 4 | 8 | 16);
            }
            if (!k.empty()) done(k, false);
        }
    }

    /** Cabeceiras dos vãos, laterais das rampas e pontes dos trechos sem mureta. */
    private void edges() {
        if (t.kind == 3) return; int n = t.n; float[] a = new float[4], b = new float[4]; Kit k = null; int run = 0;
        for (int i = 0; i < n; i++) {
            boolean ramp = t.zone[i] == Track.RAMP, op = t.open[i], g1 = ter.skip[t.wrap(i + 1)], g0 = ter.skip[t.wrap(i - 1)];
            if (ter.skip[i] || !(ramp || op || g0 || g1)) { if (k != null) { done(k, false); k = null; } continue; }
            if (k == null || ++run > 14) { if (k != null) done(k, false); k = new Kit(t.px[i], t.py[i], 0f, 70f); run = 0; }
            ter.row(i, false, a); ter.row(i, true, b); k.aoH = 0f; k.u0 = i * 3f; float w = 12.45f; boolean side = ramp || op;
            if (side) for (int sd = -1; sd <= 1; sd += 2) {   // lateral: faixa de aviso em cima, estrutura embaixo
                float z0 = ter.edgeZ(i, false, sd * 12f), z1 = ter.edgeZ(i, true, sd * 12f), d = sd * w, ax = a[0] + a[2] * d, ay = a[1] + a[3] * d, bx = b[0] + b[2] * d, by = b[1] + b[3] * d, lo = op ? -1.5f : -1.2f, h0 = Math.min(.5f, z0 - lo), h1 = Math.min(.5f, z1 - lo);
                k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false); int m = op ? Kit.CONCRETE : Kit.CONT;
                if (sd < 0) { k.quad(ax, ay, z0 - h0, bx, by, z1 - h1, bx, by, z1, ax, ay, z0, Kit.HAZARD); k.quad(ax, ay, op ? z0 + lo : lo, bx, by, op ? z1 + lo : lo, bx, by, z1 - h1, ax, ay, z0 - h0, m); }
                else { k.quad(bx, by, z1 - h1, ax, ay, z0 - h0, ax, ay, z0, bx, by, z1, Kit.HAZARD); k.quad(bx, by, op ? z1 + lo : lo, ax, ay, op ? z0 + lo : lo, ax, ay, z0 - h0, bx, by, z1 - h1, m); }
                if (ramp && i % 2 == 0) { float x = (ax + bx) / 2, y = (ay + by) / 2, z = (z0 + z1) / 2; k.beam(x + a[2] * sd * .1f, y + a[3] * sd * .1f, -1f, x + a[2] * sd * .1f, y + a[3] * sd * .1f, z - .1f, .22f, .22f, Kit.INDUST); }
                if (op && i % 2 == 0) { k.frame(ax, ay, z0, t.tx[i], t.ty[i], 0, t.nx[i], t.ny[i], 0, false); k.box(-.12f, -.12f, 0f, .12f, .12f, .55f, Kit.BLACK); k.box(-.15f, -.15f, .55f, .15f, .15f, .72f, planet == 5 ? Kit.N_CYAN : Kit.N_ORA); }
            }
            if (op && i % 5 == 2) {   // pilares da ponte
                k.frame(t.px[i], t.py[i], 0, t.tx[i], t.ty[i], 0, t.nx[i], t.ny[i], 0, false); k.aoH = 0f;
                for (int sd = -1; sd <= 1; sd += 2) k.box(-.9f, sd * 10.6f - .9f, -14f, .9f, sd * 10.6f + .9f, -1.4f, Kit.CONCRETE, 15); k.box(-1.1f, -12.6f, -2.6f, 1.1f, 12.6f, -1.45f, Kit.CONCRETE);
            }
            for (int e = 0; e < 2; e++) if (e == 0 ? g0 : g1) {   // cabeceira: face vertical até o fundo do cânion
                float[] c = e == 0 ? a : b; float z = ter.edgeZ(i, e == 1, 0f), q = e == 0 ? -1f : 1f; k.frame(c[0], c[1], z, t.tx[i] * q, t.ty[i] * q, 0, -t.ty[i] * q, t.tx[i] * q, 0, false); k.aoH = 0f;
                k.box(-.35f, -w, -.62f, .05f, w, .02f, Kit.HAZARD); k.box(-.9f, -w - 1.2f, -z - 13f, -.02f, w + 1.2f, -.62f, Kit.CONCRETE, 1 | 2 | 4 | 8 | 32);
                for (float y = -10f; y <= 10.1f; y += 4f) k.box(-.3f, y - .35f, -z - 13f, .28f, y + .35f, -.62f, ramp ? Kit.INDUST : Kit.CONCRETE, 2 | 4 | 8);
                for (float y = -9f; y <= 9.1f; y += 6f) k.box(.04f, y - .28f, -.46f, .10f, y + .28f, -.18f, planet == 5 ? Kit.N_CYAN : Kit.N_ORA);
            }
        }
        if (k != null) done(k, false);
    }

    /** Pórtico de largada e chegada: torres treliçadas, viga e painel de LED. */
    private void gantry() {
        int i = 0; float z = ter.roadZ(0f, 0f); Kit k = new Kit(t.px[0], t.py[0], z, 60f); float px = t.px[0] + t.tx[0] * 1.5f, py = t.py[0] + t.ty[0] * 1.5f;
        k.frame(px, py, z, t.tx[0], t.ty[0], 0, t.nx[0], t.ny[0], 0, false); k.aoMin = .6f; k.aoH = .8f; final float H = 7.6f, Y = 14.2f;
        for (int sd = -1; sd <= 1; sd += 2) {
            float y = sd * Y; k.box(-1.15f, y - 1.15f, -1f, 1.15f, y + 1.15f, .42f, Kit.STONE);
            for (int e = 0; e < 4; e++) { float a = (e & 1) == 0 ? -.55f : .55f, b = (e & 2) == 0 ? -.55f : .55f; k.box(a - .09f, y + b - .09f, .4f, a + .09f, y + b + .09f, H + 1.5f, Kit.INDUST); }
            for (float h = .6f; h < H + .4f; h += 1.1f) for (int e = 0; e < 4; e++) {
                float a = e < 2 ? -.55f : -.55f, s0 = (((int) (h / 1.1f)) & 1) == 0 ? 1f : -1f, c = e % 2 == 0 ? -.55f : .55f;
                if (e < 2) k.beam(-.55f * s0, y + c, h, .55f * s0, y + c, h + 1.1f, .07f, .07f, Kit.IRON); else k.beam(c, y - .55f * s0, h, c, y + .55f * s0, h + 1.1f, .07f, .07f, Kit.IRON);
            }
            k.box(-.28f, y - .25f, H + 1.5f, .28f, y + .25f, H + 1.95f, Kit.BLACK); k.box(-.22f, y - .19f, H + 1.95f, .22f, y + .19f, H + 2.25f, Kit.N_ORA);
        }
        for (int e = 0; e < 4; e++) { float a = (e & 1) == 0 ? -.55f : .55f, h = (e & 2) == 0 ? H : H + 1.5f; k.beam(a, -Y, h, a, Y, h, .16f, .16f, Kit.INDUST); }
        int m = 0; for (float y = -Y + .55f; y < Y - .6f; y += 1.5f, m++) for (int e = -1; e <= 1; e += 2) { float a = e * .55f, u = (m & 1) == 0 ? H : H + 1.5f, w = (m & 1) == 0 ? H + 1.5f : H; k.beam(a, y, u, a, Math.min(Y - .55f, y + 1.5f), w, .07f, .07f, Kit.IRON); if (e > 0) k.beam(-a, y, H + 1.5f, a, y, H + 1.5f, .06f, .06f, Kit.IRON); }
        Kit b = new Kit(t.px[0], t.py[0], z, 60f); b.frame(px, py, z, t.tx[0], t.ty[0], 0, t.nx[0], t.ny[0], 0, false); b.aoMin = .6f; b.aoH = .8f; gate = new float[]{px, py, z, t.tx[0], t.ty[0]};
        for (int e = -1; e <= 1; e += 2) {   // painel de LED dos dois lados: legível de quem chega e de quem olha de frente
            float x = e * .72f; b.box(Math.min(x, x - e * .14f), -8.2f, H - .28f, Math.max(x, x - e * .14f), 8.2f, H + 1.78f, Kit.BLACK); for (int sd = -1; sd <= 1; sd += 2) b.box(Math.min(x, x - e * .10f), sd > 0 ? 8.2f : -12.68f, H - .23f, Math.max(x, x - e * .10f), sd > 0 ? 12.68f : -8.2f, H + 1.73f, Kit.BLACK); float q = x + e * .02f;
            if (e < 0) b.plate(Kit.p(q, 8f, H - .15f), Kit.p(q, -8f, H - .15f), Kit.p(q, -8f, H + 1.65f), Kit.p(q, 8f, H + 1.65f), 16f, 12f, 0f, 14f, Kit.SIGN_E); else b.plate(Kit.p(q, -8f, H - .15f), Kit.p(q, 8f, H - .15f), Kit.p(q, 8f, H + 1.65f), Kit.p(q, -8f, H + 1.65f), 16f, 12f, 0f, 14f, Kit.SIGN_E);
            for (int sd = -1; sd <= 1; sd += 2) { float y0 = sd > 0 ? 8.4f : -12.6f, y1 = y0 + 4.2f; if (e < 0) b.plate(Kit.p(q, y1, H - .15f), Kit.p(q, y0, H - .15f), Kit.p(q, y0, H + 1.65f), Kit.p(q, y1, H + 1.65f), 12f, 8f, 16f, 9.8f, Kit.SIGN); else b.plate(Kit.p(q, y0, H - .15f), Kit.p(q, y1, H - .15f), Kit.p(q, y1, H + 1.65f), Kit.p(q, y0, H + 1.65f), 12f, 8f, 16f, 9.8f, Kit.SIGN); }
        }
        for (float y = -10f; y <= 10.1f; y += 4f) { k.box(-.30f, y - .18f, H - .34f, .30f, y + .18f, H - .08f, Kit.BLACK); k.box(-.24f, y - .13f, H - .36f, .24f, y + .13f, H - .34f, 12); }   // refletores apontados para baixo
        done(k, true, new int[]{0xFFC9A227, 0xFFB5482A, 0xFFC62828, 0xFF8A8F5A, 0xFFB5452B, 0xFF4527A0}[planet], 0, 0); int n0 = fixed.size(); done(b, true); for (int j = n0; j < fixed.size(); j++) fixed.get(j).sign = true;
    }

    /** Globo da morte: grade esférica de aço com anéis e pés. */
    private void globe() {
        final float R = Car.GLOBE_R + .15f; Kit k = new Kit(t.px[0], t.py[0], R, 60f); k.frame(t.px[0], t.py[0], R, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f; final int M = 20, P = 12;
        for (int i = 0; i < M; i++) for (int j = 0; j < 24; j++) {
            double a = i * Math.PI * 2 / M, p0 = -Math.PI / 2 + j * Math.PI / 24, p1 = p0 + Math.PI / 24; float r = i % 5 == 0 ? .10f : .055f;
            k.tube((float) (Math.cos(p0) * Math.cos(a)) * R, (float) (Math.cos(p0) * Math.sin(a)) * R, (float) Math.sin(p0) * R, (float) (Math.cos(p1) * Math.cos(a)) * R, (float) (Math.cos(p1) * Math.sin(a)) * R, (float) Math.sin(p1) * R, r, 5, i % 5 == 0 ? Kit.INDUST : Kit.STEEL);
        }
        for (int j = 1; j < P; j++) for (int i = 0; i < 40; i++) {
            double p = -Math.PI / 2 + j * Math.PI / P, a0 = i * Math.PI / 20, a1 = a0 + Math.PI / 20; float c = (float) Math.cos(p) * R, z = (float) Math.sin(p) * R, r = j == P / 2 ? .14f : .055f;
            k.tube((float) Math.cos(a0) * c, (float) Math.sin(a0) * c, z, (float) Math.cos(a1) * c, (float) Math.sin(a1) * c, z, r, 5, j == P / 2 ? Kit.RED : Kit.STEEL);
        }
        done(k, true);
        k = new Kit(t.px[0], t.py[0], 0, 60f); k.frame(t.px[0], t.py[0], 0, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f;
        for (int i = 0; i < 8; i++) { double a = (i + .5) * Math.PI / 4; float c = (float) Math.cos(a), q = (float) Math.sin(a); k.tube(c * 13.5f, q * 13.5f, -.5f, c * 9.3f, q * 9.3f, 4.6f, .22f, 8, Kit.INDUST); k.tube(c * 13.5f, q * 13.5f, .2f, c * 4.2f, q * 4.2f, 1.0f, .12f, 6, Kit.IRON); k.box(c * 13.5f - .7f, q * 13.5f - .7f, -.5f, c * 13.5f + .7f, q * 13.5f + .7f, .3f, Kit.STONE); }
        for (int i = 0; i < 32; i++) { double a0 = i * Math.PI / 16, a1 = a0 + Math.PI / 16; k.beam((float) Math.cos(a0) * 24f, (float) Math.sin(a0) * 24f, .55f, (float) Math.cos(a1) * 24f, (float) Math.sin(a1) * 24f, .55f, .3f, 1.1f, i % 2 == 0 ? Kit.RED : Kit.WHITE); }
        done(k, false);
    }
}
