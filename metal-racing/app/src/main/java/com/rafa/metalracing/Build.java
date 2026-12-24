package com.rafa.metalracing;

/** Construções em volta da pista: arquibancada, torres de luz, outdoors e as edificações típicas de cada planeta. */
final class Build {
    private final Props p; private final WorldGL w; private final Track t; private final Terrain ter; private final int planet;
    Build(Props p) { this.p = p; w = p.w; t = p.t; ter = p.ter; planet = p.planet; }
    private float rnd() { return p.rnd(); }
    private float rnd(float a, float b) { return a + (b - a) * p.rnd(); }
    private int pick(int... c) { return c[Math.min(c.length - 1, (int) (rnd() * c.length))]; }

    /** Procura lugar: {x, y, z, ângulo voltado para a pista, amostra, lado} ou null. */
    private float[] spot(float h, float rad, float d0, float d1, int tries, int flags) {
        for (int a = 0; a < tries; a++) {
            int i = (int) (rnd() * t.n) % t.n; if (t.kind == 3 && t.sec[i] != Track.TL_D) continue; float u = rnd(), d = d0 + (d1 - d0) * u * u + rad, sd = rnd() < .5f ? 1f : -1f; float x, y, an;
            if (t.globe) { double q = rnd() * 6.283; d += 30f; x = t.px[0] + (float) Math.cos(q) * d; y = t.py[0] + (float) Math.sin(q) * d; an = (float) (q + Math.PI); }
            else { x = t.px[i] + t.nx[i] * sd * d; y = t.py[i] + t.ny[i] * sd * d; an = (float) Math.atan2(-t.ny[i] * sd, -t.nx[i] * sd); }
            if (!p.ok(x, y, h, rad, 15.8f, flags)) continue;
            p.take(x, y, rad); return new float[]{x, y, ter.at(x, y), an, i, sd};
        }
        return null;
    }
    private final java.util.ArrayList<float[]> lamps = new java.util.ArrayList<>();
    /** Torres de luz não ficam coladas umas nas outras. */
    private boolean far(float[] s) { for (float[] q : lamps) if (Math.hypot(q[0] - s[0], q[1] - s[1]) < 34f) return false; lamps.add(s); return true; }
    private Kit kit(float[] s) { Kit k = new Kit(s[0], s[1], s[2], 90f); k.flat(s[0], s[1], s[2], s[3]); k.aoMin = .5f; k.aoH = 1.2f; return k; }

    void all() {
        final boolean plain = !t.globe && !t.tall();   // pista comum, no chão
        if (plain) stands(); else if (t.globe) for (int i = 0; i < 9; i++) { float a = i * .6981f + 3.927f, x = t.px[0] + (float) Math.cos(a) * 51f, y = t.py[0] + (float) Math.sin(a) * 51f; p.take(x, y, 13f); stand(new float[]{x, y, 0f, a + (float) Math.PI, 0, 1}, 24f, 9); }
        if (plain) signs();
        int n = t.globe ? 9 : Math.round(t.n * 3f / 95f);
        for (int i = 0; i < n * .55f; i++) { float[] s = spot(9f, 5.4f, 16f, 34f, 30, 0); if (s != null) billboard(s); }
        for (int i = 0; i < n * .8f; i++) { float[] s = spot(13f, 1.6f, 15.9f, 24f, 30, 0); if (s != null && far(s)) light(s); }
        if (planet == 0 || planet == 2 || planet == 4) tyres();
        switch (planet) {
            case 0:
                for (int i = 0; i < 9; i++) { float[] s = spot(21f, 7.5f, 24f, 85f, 60, 0); if (s != null) tank(s, rnd(5.2f, 7.2f), rnd(8f, 12f), pick(0xFFB9B4A6, 0xFF8D9A8B, 0xFFA8643C, 0xFF6F7F8C)); }
                for (int i = 0; i < 4; i++) { float[] s = spot(34f, 4f, 40f, 95f, 90, 0); if (s != null) chimney(s, rnd(26f, 34f)); }
                for (int i = 0; i < 5; i++) { float[] s = spot(10f, 12f, 26f, 80f, 60, 0); if (s != null) shed(s, 20f, 13f, 6.5f); }
                for (int i = 0; i < 22; i++) { float[] s = spot(8f, 5.6f, 17f, 60f, 40, 0); if (s != null) containers(s); }
                for (int i = 0; i < 7; i++) { float[] s = spot(5.2f, 9f, 17f, 40f, 40, 0); if (s != null) pipes(s); }
                break;
            case 1:
                for (int i = 0; i < 26; i++) { float[] s = spot(6f, 4.6f, 17f, 90f, 40, Props.ANYWET); if (s != null) basalt(s); }
                for (int i = 0; i < 4; i++) { float[] s = spot(26f, 4f, 36f, 95f, 90, 0); if (s != null) chimney(s, rnd(20f, 26f)); }
                for (int i = 0; i < 5; i++) { float[] s = spot(12f, 6.5f, 24f, 80f, 60, 0); if (s != null) tank(s, rnd(4.5f, 6f), rnd(6f, 9f), pick(0xFF5A4A44, 0xFF6B3A2A)); }
                for (int i = 0; i < 5; i++) { float[] s = spot(5.2f, 9f, 17f, 40f, 40, 0); if (s != null) pipes(s); }
                break;
            case 2:
                for (int i = 0; i < 22; i++) { float[] s = spot(6f, 3.4f, 17f, 80f, 40, Props.ANYWET); if (s != null) ice(s); }
                for (int i = 0; i < 9; i++) { float[] s = spot(8f, 5.6f, 17f, 55f, 40, 0); if (s != null) containers(s); }
                for (int i = 0; i < 3; i++) { float[] s = spot(9f, 7f, 28f, 80f, 60, 0); if (s != null) dome(s); }
                for (int i = 0; i < 3; i++) { float[] s = spot(24f, 2.4f, 36f, 90f, 90, 0); if (s != null) mast(s, 23f); }
                break;
            case 3:
                for (int i = 0; i < 9; i++) { float[] s = spot(8f, 5.6f, 19f, 70f, 60, Props.ANYWET); if (s != null) shack(s); }
                for (int i = 0; i < 4; i++) { float[] s = spot(11f, 6f, 26f, 80f, 60, 0); if (s != null) tank(s, rnd(4f, 5.5f), rnd(5f, 8f), pick(0xFF7D7A52, 0xFF8A5A3A)); }
                for (int i = 0; i < 2; i++) { float[] s = spot(24f, 2.4f, 36f, 90f, 90, 0); if (s != null) mast(s, 21f); }
                break;
            case 4:
                for (int i = 0; i < 9; i++) { float[] s = spot(11f, 6f, 22f, 75f, 60, 0); if (s != null) pumpjack(s); }
                for (int i = 0; i < 4; i++) { float[] s = spot(17f, 4f, 26f, 85f, 60, 0); if (s != null) waterTower(s); }
                for (int i = 0; i < 5; i++) { float[] s = spot(15f, 2.6f, 20f, 70f, 60, 0); if (s != null) windmill(s); }
                for (int i = 0; i < 6; i++) { float[] s = spot(8f, 5.6f, 18f, 55f, 40, 0); if (s != null) containers(s); }
                break;
            default:
                for (int i = 0; i < 26; i++) { float h = rnd(14f, 38f); float[] s = spot(h, 7.5f, 22f, 100f, 60, 0); if (s != null) tower(s, h); }
                for (int i = 0; i < 26; i++) { float[] s = spot(6f, 1.4f, 16.4f, 40f, 40, 0); if (s != null) pylon(s); }
                if (plain) for (int i = 30; i < t.n - 20; i += 34) arch(i);
        }
    }

    // ------------------------------------------------------------------ público
    private void stands() {
        for (int g = 0; g < 7; g++) {
            int i = g < 3 ? t.wrap(-14 + g * 11) : (int) (rnd() * t.n) % t.n; if (g >= 3 && (t.zone[i] == Track.GAP || t.inLoopZone(i))) continue;
            // lado de lá da pista (o que não a tapa)
            for (int q = 0; q < 2; q++) {
                float sd = (t.nx[i] + t.ny[i] < 0f ? 1f : -1f) * (q == 0 ? 1f : -1f), d = 23.5f + (q == 0 ? 0f : 9f), x = t.px[i] + t.nx[i] * sd * d, y = t.py[i] + t.ny[i] * sd * d, L = 26f;
                boolean ok = true; for (float a = -13f; a <= 13f && ok; a += 6.5f) ok = ter.distAt(x + t.tx[i] * a, y + t.ty[i] * a) > 21f && p.free(x + t.tx[i] * a, y + t.ty[i] * a, 6f) && !p.hides(x + t.tx[i] * a, y + t.ty[i] * a, ter.base, 9f, 5f);
                if (!ok) continue;
                for (float a = -13f; a <= 13f; a += 6.5f) p.take(x + t.tx[i] * a, y + t.ty[i] * a, 7f);
                stand(new float[]{x, y, ter.base, (float) Math.atan2(-t.ny[i] * sd, -t.nx[i] * sd), i, sd}, L, 9); break;
            }
        }
    }
    /** Arquibancada coberta com público. x aponta para a pista. */
    private void stand(float[] s, float L, int rows) {
        Kit k = kit(s); k.box(-7.5f, -L / 2 - .6f, -3f, 4.6f, L / 2 + .6f, .25f, Kit.CONCRETE); k.aoH = 0f;
        for (int r = 0; r < rows; r++) { float x = 3.6f - r * .95f, z = .55f + r * .52f; k.box(x - .95f, -L / 2, z - .5f, x, L / 2, z, Kit.CONCRETE, 2 | 32 | 4 | 8); k.box(x - .62f, -L / 2 + .2f, z + .02f, x - .22f, L / 2 - .2f, z + .10f, r % 3 == 0 ? Kit.RED : Kit.CREAM, 2 | 32); }
        float top = .55f + rows * .52f, bx = 3.6f - rows * .95f; k.box(bx - .3f, -L / 2, 0f, bx, L / 2, top + .9f, Kit.CONT);
        k.quad(bx, -L / 2, 0f, 3.8f, -L / 2, 0f, 3.8f, -L / 2, .6f, bx, -L / 2, top, Kit.CONCRETE); k.quad(3.8f, L / 2, 0f, bx, L / 2, 0f, bx, L / 2, top, 3.8f, L / 2, .6f, Kit.CONCRETE);
        for (float y = -L / 2; y <= L / 2 + .1f; y += L / 4) { k.beam(bx - .15f, y, 0f, bx - .15f, y, top + 4.2f, .26f, .26f, Kit.IRON); k.beam(bx - .15f, y, top + 4.2f, 2.6f, y, top + 3.4f, .18f, .28f, Kit.IRON); k.beam(bx - .15f, y, top + 2.4f, -1.5f, y, top + 3.8f, .12f, .12f, Kit.IRON); }
        // telhado recuado: deixa o público à vista da câmera
        k.quad(bx - .7f, -L / 2 - .5f, top + 4.5f, -2.2f, -L / 2 - .5f, top + 4.05f, -2.2f, L / 2 + .5f, top + 4.05f, bx - .7f, L / 2 + .5f, top + 4.5f, Kit.ZINC); k.quad(bx - .7f, L / 2 + .5f, top + 4.4f, -2.2f, L / 2 + .5f, top + 3.95f, -2.2f, -L / 2 - .5f, top + 3.95f, bx - .7f, -L / 2 - .5f, top + 4.4f, Kit.ZINC);
        k.quad(bx - .7f, -L / 2 - .5f, top + 4.4f, -2.2f, -L / 2 - .5f, top + 3.95f, -2.2f, -L / 2 - .5f, top + 4.05f, bx - .7f, -L / 2 - .5f, top + 4.5f, Kit.IRON); k.quad(-2.2f, L / 2 + .5f, top + 3.95f, bx - .7f, L / 2 + .5f, top + 4.4f, bx - .7f, L / 2 + .5f, top + 4.5f, -2.2f, L / 2 + .5f, top + 4.05f, Kit.IRON); k.quad(bx - .7f, L / 2 + .5f, top + 4.4f, bx - .7f, -L / 2 - .5f, top + 4.4f, bx - .7f, -L / 2 - .5f, top + 4.5f, bx - .7f, L / 2 + .5f, top + 4.5f, Kit.IRON);
        k.box(-2.35f, -L / 2 - .5f, top + 3.75f, -2.15f, L / 2 + .5f, top + 4.35f, Kit.RED, 2 | 32 | 16 | 4 | 8);
        k.box(3.95f, -L / 2, .25f, 4.1f, L / 2, 1.35f, Kit.BLACK, 2 | 32 | 1); for (int q = 0; q < 4; q++) { int c = pick(0, 1, 3, 5, 7, 8, 13, 20); float u = (c % 2) * 8f, v = (c / 2) * (16f / 12f), y0 = -L / 2 + q * L / 4 + .15f, y1 = y0 + L / 4 - .3f; k.plate(Kit.p(4.12f, y0, .3f), Kit.p(4.12f, y1, .3f), Kit.p(4.12f, y1, 1.3f), Kit.p(4.12f, y0, 1.3f), u + 8f, v, u, v + 16f / 12f, Kit.BANNER); }
        for (int r = 0; r < rows; r++) for (float y = -L / 2 + .5f; y < L / 2 - .3f; y += .74f) if (rnd() > .24f) person(k, 3.6f - r * .95f - .48f + rnd(-.05f, .05f), y + rnd(-.09f, .09f), .62f + r * .52f, rnd() < .33f);
        for (float y = -L / 2 + 3f; y < L / 2; y += 6f) { float x = bx - .2f; k.tube(x, y, top + 4.2f, x, y, top + 6.4f, .05f, 5, Kit.STEEL); k.box(x - .03f, y, top + 5.5f, x + .03f, y + 1.3f, top + 6.35f, pick(Kit.RED, Kit.BLUE, Kit.ORANGE, Kit.WHITE)); }
        WorldGL.Fixed f = w.done(k, false, pick(0xFF455A64, 0xFF6D4C41, 0xFF37474F), 0, 0); f.dirt = .2f;
    }

    private static final int[] SHIRT = {Kit.WHITE, 45, 43, Kit.BLUE, 46, Kit.CREAM, Kit.OLIVE, 45, 44, Kit.RED, 43, Kit.WHITE, 46, Kit.ORANGE, 45, 44}, PANTS = {45, 46, 44, 43, 45, 45}, HAIR = {Kit.BLACK, 45, 46, Kit.BLACK, 44, Kit.RED, Kit.BLUE, Kit.WHITE};
    /** Torcedor sentado ou de pé: pernas, tronco mais largo nos ombros, braços e cabeça com cabelo ou boné. */
    private void person(Kit k, float x, float y, float z, boolean up) {
        int sh = SHIRT[(int) (rnd() * 16) & 15], pa = PANTS[(int) (rnd() * 5.99f)], hr = HAIR[(int) (rnd() * 8) & 7], sk = rnd() < .62f ? Kit.SKIN : 46; float g = rnd(.92f, 1.08f), lean = rnd(-.04f, .06f);
        if (up) { for (int sd = -1; sd <= 1; sd += 2) k.box(x - .09f, y + sd * .10f - .075f, z - .06f, x + .08f, y + sd * .10f + .075f, z + .74f * g, pa, 2 | 4 | 8); z += .72f * g; }
        else { k.box(x - .10f, y - .18f, z, x + .34f, y + .18f, z + .16f, pa, 2 | 4 | 8 | 32); k.box(x + .22f, y - .16f, z - .42f, x + .34f, y + .16f, z, pa, 2 | 4 | 8); z += .10f; }
        float t0 = z, t1 = z + .54f * g, w0 = .155f, w1 = .225f * g, d0 = .10f, d1 = .115f, xt = x + lean;   // tronco: cintura estreita, ombros largos
        k.quad(x + d0, y - w0, t0, x + d0, y + w0, t0, xt + d1, y + w1, t1, xt + d1, y - w1, t1, sh); k.quad(x - d0, y - w0, t0, x + d0, y - w0, t0, xt + d1, y - w1, t1, xt - d1, y - w1, t1, sh); k.quad(x + d0, y + w0, t0, x - d0, y + w0, t0, xt - d1, y + w1, t1, xt + d1, y + w1, t1, sh);
        k.quad(xt - d1, y - w1, t1, xt + d1, y - w1, t1, xt + .05f, y, t1 + .07f, xt - .05f, y, t1 + .07f, sh); k.quad(xt + d1, y + w1, t1, xt - d1, y + w1, t1, xt - .05f, y, t1 + .07f, xt + .05f, y, t1 + .07f, sh);
        float hz = t1 + .06f; k.box(xt - .075f, y - .08f, hz, xt + .105f, y + .08f, hz + .20f, sk, 2 | 4 | 8); k.box(xt - .115f, y - .092f, hz + .13f, xt + .085f, y + .092f, hz + .27f, hr, 2 | 4 | 8 | 32); if (hr != Kit.BLACK && hr < 40) k.box(xt + .08f, y - .07f, hz + .17f, xt + .19f, y + .07f, hz + .20f, hr, 2 | 4 | 8 | 32);   // aba do boné
        for (int sd = -1; sd <= 1; sd += 2) {
            float ya = y + sd * (w1 + .035f);
            if (up && rnd() < .55f) { k.beam(xt, ya, t1 - .05f, xt + .08f, ya + sd * .13f, t1 + .30f, .09f, .09f, sh); k.beam(xt + .08f, ya + sd * .13f, t1 + .30f, xt + .10f, ya + sd * .05f, t1 + .56f, .075f, .075f, sk); }
            else { k.beam(xt, ya, t1 - .03f, xt + .06f, ya + sd * .03f, t1 - .30f, .09f, .09f, sh); k.beam(xt + .06f, ya + sd * .03f, t1 - .30f, xt + .27f, y + sd * .09f, t1 - .36f, .075f, .075f, sk); }
        }
    }

    // ------------------------------------------------------------------ placas
    /** Placas de aviso antes de curvas de 180°, looping, parafuso, rampas, morros e zonas; setas ao longo das curvas fechadas. */
    private void signs() {
        for (int h = 0; h < t.hpStart.length; h++) {
            float side = -t.hpDir[h]; int st = t.hpStart[h]; sign(st - 26, side, 6); sign(st - 18, side, 10); sign(st - 12, side, 9); sign(st - 6, side, 8);
            for (int k = st + 2; k <= t.hpEnd[h] - 1; k += 6) sign(k, side, -1);
        }
        if (t.loopIdx >= 0) sign(t.loopIdx - 14, 1f, 2); if (t.screwIdx >= 0) sign(t.screwIdx - 14, 1f, 3);
        for (int i = 0; i < t.n; i++) {
            int z = t.zone[i], b = t.zone[t.wrap(i - 1)]; if (z == b) continue;
            if (z == Track.RAMP && b != Track.GAP) sign(i - 14, 1f, 4); else if (z == Track.HILL) sign(i - 10, -1f, 5); else if (z == Track.LAVA || z == Track.ACID || z == Track.OIL || z == Track.ICE || z == Track.MUD) sign(i - 9, i % 2 == 0 ? 1f : -1f, 7);
        }
    }
    /** Placa quadrada de frente para a câmera; cell −1 = seta no sentido da corrida. */
    private void sign(int k, float sd, int cell) {
        k = t.wrap(k); if (!w.wall(k) || t.inLoopZone(k) && cell != 2 && cell != 3) return; float d = sd * 16f, x = t.px[k] + t.nx[k] * d, y = t.py[k] + t.ny[k] * d; if (ter.distAt(x, y) < 14.2f || !p.free(x, y, .8f)) return;
        p.take(x, y, 1.4f); float z = ter.edgeZ(k, true, sd * 12f) - .25f; Kit q = new Kit(x, y, z, 12f); q.flat(x, y, z, (float) Math.PI / 4); q.aoH = 0f; float a = 1.15f, z0 = 1.25f;
        if (cell < 0) { int j = t.wrap(k + 3); cell = t.tx[j] * .7071f - t.ty[j] * .7071f > 0f ? 0 : 1; }
        for (int e = -1; e <= 1; e += 2) q.tube(-.12f, e * .75f, -2.5f, -.12f, e * .75f, z0 + 2 * a - .2f, .06f, 6, Kit.STEEL);
        q.box(-.05f, -a - .07f, z0 - .07f, .03f, a + .07f, z0 + 2 * a + .07f, Kit.IRON); float u = (cell % 4) * 4f, v = (cell / 4) * 4f;
        q.plate(Kit.p(.045f, -a, z0), Kit.p(.045f, a, z0), Kit.p(.045f, a, z0 + 2 * a), Kit.p(.045f, -a, z0 + 2 * a), u + 4f, v, u, v + 4f, w.look.dark > .3f ? Kit.SIGN_E : Kit.SIGN);
        w.done(q, false).dirt = .1f;
    }

    // ------------------------------------------------------------------ comuns
    private void billboard(float[] s) {
        Kit k = kit(s); boolean led = planet == 5; float W = 9.6f, z0 = 3.6f, H = 3.2f;
        for (int e = -1; e <= 1; e += 2) { k.beam(-.35f, e * 3f, -1.5f, -.35f, e * 3f, z0 + H, .34f, .34f, Kit.IRON); k.beam(-.4f, e * 3f, z0 + .6f, -2.2f, e * 3f, -.6f, .16f, .16f, Kit.IRON); k.box(-.9f, e * 3f - .5f, -1f, .2f, e * 3f + .5f, .25f, Kit.CONCRETE); }
        k.aoH = 0f; k.box(-.2f, -W / 2, z0, .06f, W / 2, z0 + H, Kit.BLACK); k.box(-.05f, -W / 2 - .12f, z0 - .12f, .16f, W / 2 + .12f, z0, Kit.STEEL); k.box(-.05f, -W / 2 - .12f, z0 + H, .16f, W / 2 + .12f, z0 + H + .12f, Kit.STEEL);
        for (int q = 0; q < 2; q++) { int c = q == 1 ? pick(0, 22) : pick(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23); float u = (c % 2) * 8f, v = (c / 2) * (16f / 12f), a = z0 + .08f + (q == 0 ? 0f : H / 2), b = a + H / 2 - .12f; k.plate(Kit.p(.08f, -W / 2 + .1f, a), Kit.p(.08f, W / 2 - .1f, a), Kit.p(.08f, W / 2 - .1f, b), Kit.p(.08f, -W / 2 + .1f, b), u + 8f, v, u, v + 16f / 12f, led ? Kit.LED : Kit.PANEL); }
        for (int e = -1; e <= 1; e++) { k.beam(0f, e * 3.2f, z0 + H + .1f, 1.1f, e * 3.2f, z0 + H + .55f, .06f, .06f, Kit.IRON); k.box(.95f, e * 3.2f - .3f, z0 + H + .42f, 1.25f, e * 3.2f + .3f, z0 + H + .58f, Kit.BLACK); }
        WorldGL.Fixed f = w.done(k, false); f.dirt = .25f; f.hgt = 2f;
    }
    private void light(float[] s) {
        Kit k = kit(s); float H = 12.5f; k.box(-.8f, -.8f, -1f, .8f, .8f, .35f, Kit.CONCRETE); k.aoH = 0f;
        for (int e = 0; e < 3; e++) { double a = e * Math.PI * 2 / 3, b = (e + 1) * Math.PI * 2 / 3; float r0 = .55f, r1 = .24f; for (int q = 0; q < 8; q++) { float f0 = q / 8f, f1 = (q + 1) / 8f, ra = r0 + (r1 - r0) * f0, rb = r0 + (r1 - r0) * f1, z = .3f + f0 * H, z1 = .3f + f1 * H; if (q == 0) k.beam((float) Math.cos(a) * r0, (float) Math.sin(a) * r0, .3f, (float) Math.cos(a) * r1, (float) Math.sin(a) * r1, H, .10f, .10f, Kit.STEEL); double c = q % 2 == 0 ? a : b, d = q % 2 == 0 ? b : a; k.beam((float) Math.cos(c) * ra, (float) Math.sin(c) * ra, z, (float) Math.cos(d) * rb, (float) Math.sin(d) * rb, z1, .045f, .045f, Kit.IRON); } }
        k.box(.0f, -1.7f, H - .1f, .16f, 1.7f, H + .06f, Kit.IRON); k.box(.0f, -1.7f, H + .85f, .16f, 1.7f, H + 1.0f, Kit.IRON);
        for (int q = 0; q < 8; q++) { float y = -1.28f + (q % 4) * .85f, z = H + .05f + (q / 4) * .92f; k.box(.1f, y - .32f, z - .28f, .36f, y + .32f, z + .28f, Kit.BLACK); k.quad(.43f, y - .27f, z - .24f, .43f, y + .27f, z - .24f, .37f, y + .27f, z + .24f, .37f, y - .27f, z + .24f, Kit.LAMP); }
        w.done(k, false).dirt = .2f;
    }
    /** Pilhas de pneus pintados do lado de fora das curvas fechadas. */
    private void tyres() {
        if (t.globe || t.tall()) return; Kit k = null; int c = 0;
        for (int i = 0; i < t.n; i++) {
            boolean in = Math.abs(t.curv[i]) > .018f && w.wall(i) && t.bank[i] < .05f; if (!in) { if (k != null) { w.done(k, false); k = null; } continue; }
            if (k == null) k = new Kit(t.px[i], t.py[i], 0f, 90f); float sd = t.curv[i] > 0f ? -1f : 1f; float z = ter.edgeZ(i, true, sd * 12f) - .12f;
            for (int q = 0; q < 3; q++) { float a = (q - 1) * 1.02f, d = 13.75f; k.frame(t.px[i] + t.nx[i] * sd * d + t.tx[i] * a, t.py[i] + t.ny[i] * sd * d + t.ty[i] * a, z, 1, 0, 0, 0, 1, 0, false); k.aoMin = .4f; k.aoH = .5f; int m = ((i * 3 + q) / 3) % 2 == 0 ? Kit.TYRE : (c++ / 3 % 2 == 0 ? Kit.WHITE : Kit.RED); for (int h = 0; h < 3; h++) { float zz = h * .40f; k.lathe(0, 0, 10, m, .40f, zz + .01f, .50f, zz + .06f, .52f, zz + .20f, .50f, zz + .34f, .40f, zz + .39f, .28f, zz + .37f, .27f, zz + .1f); } }
        }
        if (k != null) w.done(k, false);
    }

    // ------------------------------------------------------------------ indústria
    private void containers(float[] s) {
        int n = 1 + (int) (rnd() * 3); boolean two = rnd() < .5f;
        for (int q = 0; q < n; q++) {
            Kit k = kit(s); float z = q == 0 || q == 1 && two ? 0f : 3.75f, y = q == 0 ? -1.9f : q == 1 && two ? 1.95f : rnd(-1.9f, 1.9f), L = 4.45f, W = 1.75f, H = 3.7f, a = rnd(-.05f, .05f); float ca = (float) Math.cos(s[3] + a), sa = (float) Math.sin(s[3] + a);
            // comprido ao longo da pista
            k.frame(s[0] + (float) Math.cos(s[3]) * y, s[1] + (float) Math.sin(s[3]) * y, s[2] + z, -sa, ca, 0, -ca, -sa, 0, false); if (z > 0f) k.aoH = 0f;
            k.box(-L + .08f, -W + .06f, .12f, L - .08f, W - .06f, H - .06f, Kit.CONT, 4 | 8 | 1); k.box(-L + .08f, -W + .06f, H - .10f, L - .08f, W - .06f, H - .05f, Kit.CONT, 32); k.box(L - .1f, -W + .1f, .12f, L - .02f, W - .1f, H - .1f, Kit.CONT, 2);
            for (int e = -1; e <= 1; e += 2) for (int f = -1; f <= 1; f += 2) k.box(e * L - .09f, f * W - .09f, 0f, e * L + .09f, f * W + .09f, H, Kit.CONT);
            for (int f = -1; f <= 1; f += 2) { k.box(-L, f * W - .07f, 0f, L, f * W + .07f, .2f, Kit.CONT); k.box(-L, f * W - .07f, H - .16f, L, f * W + .07f, H, Kit.CONT); k.box(f * L - .07f, -W, 0f, f * L + .07f, W, .2f, Kit.CONT); k.box(f * L - .07f, -W, H - .16f, f * L + .07f, W, H, Kit.CONT); }
            for (int e = 0; e < 4; e++) k.tube(L + .04f, -1.2f + e * .8f, .3f, L + .04f, -1.2f + e * .8f, H - .3f, .035f, 5, Kit.STEEL);
            if (planet == 2) { k.aoH = 0f; k.prism(-L - .05f, L + .05f, new float[]{-W - .05f, H - .02f, -W, H + .14f, -.8f, H + .24f, .9f, H + .22f, W, H + .13f, W + .05f, H - .02f}, Kit.SNOW, true); }
            WorldGL.Fixed f = w.done(k, false, pick(0xFFB5432E, 0xFF2F5D7C, 0xFF3E6B45, 0xFFC98A2B, 0xFF8C8F92, 0xFF7A3B5E, 0xFFD8D3C4), 0, 0); f.dirt = .45f;
        }
    }
    private void tank(float[] s, float R, float H, int c) {
        Kit k = kit(s); k.box(-R - .8f, -R - .8f, -2.5f, R + .8f, R + .8f, .18f, Kit.CONCRETE); k.aoH = 2f;
        k.lathe(0, 0, 32, Kit.WORN, R, .15f, R, H * .34f, R, H * .67f, R, H); k.aoH = 0f; k.lathe(0, 0, 32, Kit.WORN, R + .06f, H - .02f, R + .06f, H + .12f, R * .5f, H + R * .14f, .4f, H + R * .2f, 0f, H + R * .2f); for (int e = 1; e < 3; e++) k.lathe(0, 0, 32, Kit.IRON, R + .01f, H * .333f * e - .09f, R + .07f, H * .333f * e - .06f, R + .07f, H * .333f * e + .06f, R + .01f, H * .333f * e + .09f);
        for (int e = 0; e < 20; e++) { double a = e * Math.PI / 10, b = a + Math.PI / 10; float q = R - .15f; k.tube((float) Math.cos(a) * q, (float) Math.sin(a) * q, H + .1f, (float) Math.cos(a) * q, (float) Math.sin(a) * q, H + 1.2f, .035f, 4, Kit.INDUST); for (float z = .65f; z < 1.3f; z += .55f) k.tube((float) Math.cos(a) * q, (float) Math.sin(a) * q, H + z, (float) Math.cos(b) * q, (float) Math.sin(b) * q, H + z, .03f, 4, Kit.INDUST); }
        for (int e = 0; e < 26; e++) {   // escada em caracol
            double a = -.9 + e * .075 * 5.5 / R; float z = .3f + (H - .2f) * e / 25f; k.frame(s[0], s[1], s[2], (float) Math.cos(s[3] + a), (float) Math.sin(s[3] + a), 0, -(float) Math.sin(s[3] + a), (float) Math.cos(s[3] + a), 0, false); k.box(R, -.24f, z - .05f, R + .85f, .24f, z, Kit.STEEL); if (e % 2 == 0) k.tube(R + .82f, 0, z, R + .82f, 0, z + 1f, .03f, 4, Kit.INDUST);
        }
        k.flat(s[0], s[1], s[2], s[3]); k.tube(R - .2f, 1.2f, .7f, R + 1.6f, 1.2f, .7f, .32f, 10, Kit.WORN); k.tube(R + 1.6f, 1.2f, .7f, R + 1.6f, 1.2f, -1f, .32f, 10, Kit.WORN); k.lathe(R + 1.6f, 1.2f, 10, Kit.RED, .05f, 1.0f, .30f, 1.05f, .30f, 1.12f, .05f, 1.15f);
        int cell = pick(0, 4, 11, 13); float u = (cell % 2) * 8f, v = (cell / 2) * (16f / 12f), rr = R + .03f; for (int e = 0; e < 8; e++) { double a = -.44 + e * .11, b = a + .11; k.plate(Kit.p((float) Math.cos(a) * rr, (float) Math.sin(a) * rr, H * .70f), Kit.p((float) Math.cos(b) * rr, (float) Math.sin(b) * rr, H * .70f), Kit.p((float) Math.cos(b) * rr, (float) Math.sin(b) * rr, H * .70f + rr * .15f), Kit.p((float) Math.cos(a) * rr, (float) Math.sin(a) * rr, H * .70f + rr * .15f), u + 8f - e, v, u + 7f - e, v + 16f / 12f, Kit.BANNER); }
        WorldGL.Fixed f = w.done(k, false, c, 0, 0); f.dirt = .5f; f.hgt = 3f;
    }
    private void chimney(float[] s, float H) {
        Kit k = kit(s); k.box(-3f, -3f, -2f, 3f, 3f, .8f, Kit.CONCRETE); k.aoH = 4f; int n = 8;
        for (int e = 0; e < n; e++) { float a = e / (float) n, b = (e + 1) / (float) n, ra = 2.3f - .9f * a, rb = 2.3f - .9f * b; k.lathe(0, 0, 24, planet == 0 && e >= 4 ? (e % 2 == 0 ? Kit.RED : Kit.WHITE) : Kit.BRICK, ra, .7f + a * H, rb, .7f + b * H); }
        k.aoH = 0f; k.lathe(0, 0, 24, Kit.STONE, 1.42f, H + .3f, 1.62f, H + .4f, 1.62f, H + 1.0f, 1.15f, H + 1.0f, 1.1f, H - .4f); k.lathe(0, 0, 16, planet == 1 ? Kit.N_ORA : Kit.BLACK, 1.12f, H - .1f, 0f, H - .1f); for (float z = H * .5f; z < H; z += H * .3f) { k.lathe(0, 0, 24, Kit.STEEL, 1.9f, z, 2.5f, z + .02f, 2.5f, z + .12f, 1.8f, z + .14f); for (int e = 0; e < 12; e++) { double a = e * Math.PI / 6, b = a + Math.PI / 6; k.tube((float) Math.cos(a) * 2.45f, (float) Math.sin(a) * 2.45f, z, (float) Math.cos(a) * 2.45f, (float) Math.sin(a) * 2.45f, z + 1.1f, .03f, 4, Kit.STEEL); k.tube((float) Math.cos(a) * 2.45f, (float) Math.sin(a) * 2.45f, z + 1.1f, (float) Math.cos(b) * 2.45f, (float) Math.sin(b) * 2.45f, z + 1.1f, .03f, 4, Kit.STEEL); } }
        for (int e = 0; e < 4; e++) { double a = e * Math.PI / 2 + .6; float x = (float) Math.cos(a) * 1.72f, y = (float) Math.sin(a) * 1.72f; k.box(x - .14f, y - .14f, H + .5f, x + .14f, y + .14f, H + .8f, Kit.BEACON); }
        for (float z = 1f; z < H; z += .5f) k.box(2.35f - .9f * z / H, -.25f, z, 2.45f - .9f * z / H, .25f, z + .05f, Kit.STEEL);
        w.done(k, false).dirt = .4f; w.smokes.add(new float[]{s[0], s[1], s[2] + H + 1.2f, planet == 1 ? 1f : 0f});
    }
    private void shed(float[] s, float L, float W, float H) {
        Kit k = kit(s); float hx = W / 2, hy = L / 2; k.box(-hx - .3f, -hy - .3f, -2.5f, hx + .3f, hy + .3f, .15f, Kit.CONCRETE); k.box(-hx, -hy, .1f, hx, hy, 1.5f, Kit.BRICK, 15); k.aoH = 0f; k.box(-hx + .05f, -hy + .05f, 1.5f, hx - .05f, hy - .05f, H, Kit.CONT, 15);
        float R = 2.2f; k.quad(hx + .4f, -hy - .4f, H - .1f, hx + .4f, hy + .4f, H - .1f, 0, hy + .4f, H + R, 0, -hy - .4f, H + R, Kit.ZINC); k.quad(0, -hy - .4f, H + R, 0, hy + .4f, H + R, -hx - .4f, hy + .4f, H - .1f, -hx - .4f, -hy - .4f, H - .1f, Kit.ZINC);
        for (int e = -1; e <= 1; e += 2) { if (e < 0) { k.quad(-hx, -hy + .05f, H, hx, -hy + .05f, H, 0, -hy + .05f, H + R, 0, -hy + .05f, H + R - .01f, Kit.CONT); } else k.quad(hx, hy - .05f, H, -hx, hy - .05f, H, 0, hy - .05f, H + R, 0, hy - .05f, H + R - .01f, Kit.CONT); }
        for (float y = -hy + 2f; y < hy - 1f; y += 3f) { if (Math.abs(y) < 2.6f) continue; k.box(hx - .02f, y - .9f, 3f, hx + .06f, y + .9f, 4.6f, Kit.IRON, 2 | 4 | 8 | 16 | 32); for (int q = 0; q < 3; q++) k.box(hx + .05f, y - .82f + q * .57f, 3.08f, hx + .08f, y - .30f + q * .57f, 4.52f, rnd() < .45f ? Kit.LAMP : Kit.GLASS, 2); }
        k.box(hx - .05f, -2.4f, .1f, hx + .1f, 2.4f, 4.6f, Kit.IRON, 2 | 4 | 8 | 32); for (int q = 0; q < 9; q++) k.box(hx + .08f, -2.2f, .2f + q * .47f, hx + .15f, 2.2f, .62f + q * .47f, Kit.WORN, 2 | 16 | 32); k.box(hx + .1f, -2.6f, 4.8f, hx + .9f, 2.6f, 4.95f, Kit.HAZARD);
        for (int e = 0; e < 3; e++) { float y = -hy * .6f + e * hy * .6f; k.lathe(1.2f, y, 12, Kit.STEEL, .55f, H + R * .62f, .55f, H + R + .7f, .85f, H + R + .8f, .8f, H + R + 1.1f, 0f, H + R + 1.35f); }
        w.done(k, false, pick(0xFF7E8B8F, 0xFF9A6A48, 0xFF6C7F6A), 0, 0).dirt = .5f;
    }
    private void pipes(float[] s) {
        Kit k = kit(s); float L = 8.5f; for (float y = -L; y <= L + .1f; y += L) { for (int e = -1; e <= 1; e += 2) k.beam(e * .9f, y, -1.5f, e * .9f, y, 4.3f, .22f, .22f, Kit.INDUST); k.beam(-1.2f, y, 2.6f, 1.2f, y, 2.6f, .2f, .2f, Kit.INDUST); k.beam(-1.2f, y, 4.2f, 1.2f, y, 4.2f, .2f, .2f, Kit.INDUST); }
        k.aoH = 0f; float[] r = {.34f, .24f, .30f, .20f}, x = {-.55f, .5f, .45f, -.45f}, z = {3.05f, 2.95f, 4.62f, 4.52f}; int[] m = {Kit.WORN, Kit.STEEL, Kit.ZINC, Kit.RUST};
        for (int q = 0; q < 4; q++) { k.tube(x[q], -L - .8f, z[q], x[q], L + .8f, z[q], r[q], 12, m[q]); for (float y = -L + 2.8f; y < L; y += 5.6f) k.tube(x[q], y - .08f, z[q], x[q], y + .08f, z[q], r[q] * 1.35f, 12, Kit.IRON); for (int e = -1; e <= 1; e += 2) { k.tube(x[q], e * (L + .8f), z[q] + r[q] * .6f, x[q], e * (L + .8f), -1.2f, r[q], 12, m[q]); k.lathe(x[q], e * (L + .8f), 12, m[q], r[q], z[q] + r[q] * .55f, r[q] * .7f, z[q] + r[q] * .95f, 0f, z[q] + r[q] * 1.05f); } }
        w.done(k, false, pick(0xFFD9A514, 0xFF8A8F92, 0xFFB5482A), 0, 0).dirt = .4f;
    }

    // ------------------------------------------------------------------ vulcão
    private void basalt(float[] s) {
        Kit k = kit(s); k.aoMin = .45f; k.aoH = 2.2f; float R = 1.0f;
        for (int a = -3; a <= 3; a++) for (int b = -3; b <= 3; b++) {
            float x = (a + b * .5f) * R * 1.76f, y = b * R * 1.53f, d = (float) Math.sqrt(x * x + y * y); if (d > 4.7f || rnd() < .12f) continue; float h = Math.max(.35f, 5.6f - d * 1.05f + rnd(-1.1f, .9f)); if (s[5] < 0) h *= .9f;
            float[] c = new float[14]; for (int q = 0; q <= 6; q++) { double an = q * Math.PI / 3 + Math.PI / 6; c[q * 2] = x + (float) Math.cos(an) * R; c[q * 2 + 1] = y + (float) Math.sin(an) * R; }
            for (int q = 0; q < 6; q++) { k.u0 = rnd() * 7f; k.quad(c[q * 2], c[q * 2 + 1], -2f, c[q * 2 + 2], c[q * 2 + 3], -2f, c[q * 2 + 2], c[q * 2 + 3], h, c[q * 2], c[q * 2 + 1], h, Kit.STONE); }
            float ao = k.aoH; k.aoH = 0f; k.quad(c[0], c[1], h, c[2], c[3], h, c[4], c[5], h, c[6], c[7], h, Kit.STONE2); k.quad(c[0], c[1], h, c[6], c[7], h, c[8], c[9], h, c[10], c[11], h, Kit.STONE2); k.aoH = ao;
        }
        k.u0 = 0f; w.done(k, false, 0xFF4B4548, 0xFF5C5556, 0).dirt = .3f;
    }

    // ------------------------------------------------------------------ gelo
    private void ice(float[] s) {
        Kit k = kit(s); k.aoMin = .6f; k.aoH = 1f; int n = 4 + (int) (rnd() * 5);
        for (int i = 0; i < n; i++) {
            double a = rnd() * 6.283; float d = i == 0 ? 0f : rnd(.7f, 2.2f), h = (i == 0 ? rnd(4f, 6f) : rnd(1.2f, 3.4f)), R = h * rnd(.13f, .2f), tx = (float) Math.cos(a) * d * .42f, ty = (float) Math.sin(a) * d * .42f, x = (float) Math.cos(a) * d, y = (float) Math.sin(a) * d; float ph = rnd() * 6f;
            float[][] b = new float[7][], m = new float[7][]; for (int q = 0; q <= 6; q++) { double an = q * Math.PI / 3 + ph; float cx = (float) Math.cos(an) * R, cy = (float) Math.sin(an) * R; b[q] = Kit.p(x + cx, y + cy, -1f); m[q] = Kit.p(x + tx + cx * .85f, y + ty + cy * .85f, h * .72f); }
            float px = x + tx * 1.35f, py = y + ty * 1.35f; for (int q = 0; q < 6; q++) { k.quad(b[q][0], b[q][1], b[q][2], b[q + 1][0], b[q + 1][1], b[q + 1][2], m[q + 1][0], m[q + 1][1], m[q + 1][2], m[q][0], m[q][1], m[q][2], Kit.ICE); k.quad(m[q][0], m[q][1], m[q][2], m[q + 1][0], m[q + 1][1], m[q + 1][2], px, py, h, px - .001f, py, h, Kit.ICE); }
        }
        k.aoH = 0f; k.lathe(0, 0, 14, Kit.SNOW, 3.2f, -.35f, 2.5f, .12f, 1.5f, .34f, 0f, .42f); WorldGL.Fixed f = w.done(k, false); f.dirt = 0f;
    }
    private void dome(float[] s) {
        Kit k = kit(s); k.lathe(0, 0, 24, Kit.STONE, 5.6f, -2f, 5.6f, .5f, 5.2f, .6f); k.aoH = 0f; float[] p = new float[18]; for (int i = 0; i < 9; i++) { double a = i * Math.PI / 16; p[i * 2] = (float) Math.cos(a) * 5.2f; p[i * 2 + 1] = .6f + (float) Math.sin(a) * 5.2f; } k.lathe(0, 0, 24, Kit.WHITE, p);
        for (int e = 0; e < 8; e++) for (int i = 0; i < 8; i++) { double a = e * Math.PI / 4, b0 = i * Math.PI / 16, b1 = b0 + Math.PI / 16; float r = 5.24f; k.tube((float) (Math.cos(b0) * Math.cos(a)) * r, (float) (Math.cos(b0) * Math.sin(a)) * r, .6f + (float) Math.sin(b0) * r, (float) (Math.cos(b1) * Math.cos(a)) * r, (float) (Math.cos(b1) * Math.sin(a)) * r, .6f + (float) Math.sin(b1) * r, .06f, 4, Kit.IRON); }
        k.box(4.2f, -1.2f, 0f, 6.8f, 1.2f, 2.6f, Kit.CONT, 2 | 4 | 8 | 32); k.box(6.75f, -.6f, .1f, 6.86f, .6f, 2.1f, Kit.IRON, 2 | 4 | 8 | 32); k.box(6.8f, -.5f, 2.2f, 6.9f, .5f, 2.45f, Kit.N_ORA); k.prism(4.0f, 6.9f, new float[]{-1.3f, 2.58f, -1.2f, 2.8f, 0f, 2.9f, 1.2f, 2.8f, 1.3f, 2.58f}, Kit.SNOW, true); k.lathe(0, 0, 20, Kit.SNOW, 2.9f, 4.95f, 1.9f, 5.7f, .9f, 6.0f, 0f, 6.08f);
        w.done(k, false, 0xFFC25A1E, 0, 0).dirt = .1f;
    }
    private void mast(float[] s, float H) {
        Kit k = kit(s); k.box(-1.3f, -1.3f, -1.5f, 1.3f, 1.3f, .4f, Kit.CONCRETE); k.aoH = 0f; int n = 14; for (int e = 0; e < 4; e++) { double a = e * Math.PI / 2 + .785, b = a + Math.PI / 2; k.beam((float) Math.cos(a) * 1.4f, (float) Math.sin(a) * 1.4f, .3f, (float) Math.cos(a) * .35f, (float) Math.sin(a) * .35f, H, .13f, .13f, Kit.INDUST); for (int q = 0; q < n; q++) { float f0 = q / (float) n, f1 = (q + 1) / (float) n, ra = 1.4f - 1.05f * f0, rb = 1.4f - 1.05f * f1; double c = q % 2 == 0 ? a : b, d = q % 2 == 0 ? b : a; k.beam((float) Math.cos(c) * ra, (float) Math.sin(c) * ra, .3f + f0 * (H - .3f), (float) Math.cos(d) * rb, (float) Math.sin(d) * rb, .3f + f1 * (H - .3f), .06f, .06f, Kit.STEEL); } }
        k.tube(0, 0, H, 0, 0, H + 3f, .06f, 5, Kit.STEEL); k.box(-.18f, -.18f, H + 3f, .18f, .18f, H + 3.35f, Kit.BEACON); for (int e = 0; e < 2; e++) { float z = H * (.72f + e * .16f); k.frame(s[0], s[1], s[2] + z, 0, 0, 1, -(float) Math.sin(s[3] + e), (float) Math.cos(s[3] + e), 0, false); k.lathe(0, 0, 14, Kit.WHITE, .15f, -1.2f, .7f, -1.05f, 1.15f, -.75f, 1.05f, -.72f, .3f, -1.0f, 0f, -1.02f); }
        w.done(k, false, 0xFFD84315, 0, 0).dirt = .1f;
    }

    // ------------------------------------------------------------------ pântano
    private void shack(float[] s) {
        s[2] = Math.max(s[2], ter.base - 1f); Kit k = kit(s); float z = 1.5f, hx = 2.6f, hy = 3.4f, H = 2.9f; for (int a = -1; a <= 1; a += 2) for (int b = -1; b <= 1; b++) k.tube(a * (hx + .1f), b * hy, -3f, a * (hx + .1f), b * hy, z, .17f, 6, Kit.WOOD); k.aoMin = .65f; k.aoH = 3f;
        k.box(-hx - .3f, -hy - .3f, z - .15f, hx + 1.9f, hy + .3f, z, Kit.WOOD); k.box(-hx, -hy, z, hx, hy, z + H, Kit.WOOD, 15); k.aoH = 0f; k.quad(hx + 1.5f, -hy - .5f, z + H - .15f, hx + 1.5f, hy + .5f, z + H - .15f, -.4f, hy + .5f, z + H + 1.4f, -.4f, -hy - .5f, z + H + 1.4f, Kit.ZINC); k.quad(-.4f, -hy - .5f, z + H + 1.4f, -.4f, hy + .5f, z + H + 1.4f, -hx - .5f, hy + .5f, z + H - .1f, -hx - .5f, -hy - .5f, z + H - .1f, Kit.ZINC);
        for (int e = -1; e <= 1; e += 2) { if (e < 0) k.quad(-hx, -hy, z + H, hx, -hy, z + H, -.4f, -hy, z + H + 1.35f, -.41f, -hy, z + H + 1.35f, Kit.WOOD); else k.quad(hx, hy, z + H, -hx, hy, z + H, -.4f, hy, z + H + 1.35f, -.39f, hy, z + H + 1.35f, Kit.WOOD); k.beam(hx + 1.7f, e * hy, z, hx + 1.4f, e * hy, z + H - .1f, .13f, .13f, Kit.WOOD); k.beam(hx + 1.75f, 0, z + .9f, hx + 1.75f, e * hy, z + .9f, .08f, .1f, Kit.WOOD); }
        k.box(hx, -.5f, z, hx + .06f, .6f, z + 2.1f, Kit.RUST, 2 | 4 | 8 | 32); k.box(hx, 1.2f, z + 1f, hx + .05f, 2.4f, z + 1.9f, Kit.LAMP, 2 | 4 | 8 | 32); k.box(hx, -2.5f, z + 1f, hx + .05f, -1.3f, z + 1.9f, Kit.LAMP, 2 | 4 | 8 | 32); for (int e = 0; e < 2; e++) { float y = e == 0 ? 1.8f : -1.9f; k.box(hx + .04f, y - .04f, z + 1f, hx + .08f, y + .04f, z + 1.9f, Kit.WOOD); k.box(hx + .04f, y - .6f, z + 1.42f, hx + .08f, y + .6f, z + 1.5f, Kit.WOOD); }
        for (int q = 0; q < 5; q++) k.box(hx + 1.9f + q * .32f, .4f, z - .35f - q * .32f, hx + 2.25f + q * .32f, 1.8f, z - .25f - q * .32f, Kit.WOOD); k.tube(-1.2f, 1.6f, z + H, -1.2f, 1.6f, z + H + 2.2f, .14f, 7, Kit.RUST);
        w.done(k, false).dirt = .5f;
    }

    // ------------------------------------------------------------------ deserto
    private void pumpjack(float[] s) {
        Kit k = kit(s); k.frame(s[0], s[1], s[2], -(float) Math.sin(s[3]), (float) Math.cos(s[3]), 0, -(float) Math.cos(s[3]), -(float) Math.sin(s[3]), 0, false); k.box(-5f, -1.5f, -1.5f, 4.4f, 1.5f, .3f, Kit.CONCRETE);
        for (int e = -1; e <= 1; e += 2) { k.beam(-1.2f, e * 1.2f, .3f, .2f, e * .35f, 6.4f, .24f, .24f, Kit.INDUST); k.beam(1.8f, e * 1.2f, .3f, .2f, e * .35f, 6.4f, .24f, .24f, Kit.INDUST); k.beam(-.75f, e * .95f, 2.3f, 1.3f, e * .95f, 2.3f, .14f, .14f, Kit.INDUST); }
        k.box(-4.4f, -.7f, .3f, -2.6f, .7f, 1.7f, Kit.WORN); k.box(-4.9f, -.5f, .3f, -4.4f, .5f, 1.2f, Kit.IRON); k.lathe(4.3f, 0, 10, Kit.IRON, .3f, -1f, .3f, 1.1f, .45f, 1.15f, .45f, 1.35f, .12f, 1.4f, .12f, 2.2f, 0f, 2.25f); int c = pick(0xFFC98A2B, 0xFF3E6B45, 0xFFB5432E, 0xFF2F5D7C); w.done(k, false, c, 0, 0).dirt = .5f;
        // balancim (gira em torno do mancal)
        k = new Kit(0, 0, 0, 12f); k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f; k.beam(-4.2f, 0, .2f, 3.7f, 0, .2f, .34f, .6f, Kit.INDUST); k.prism(-.17f, .17f, new float[]{0, 0}, Kit.INDUST, false);
        for (int q = 0; q < 6; q++) { double a = -.55 + q * .2, b = a + .2; float r = 4.35f; k.quad(r * (float) Math.cos(a), -.32f, r * (float) Math.sin(a) + .2f, r * (float) Math.cos(a), .32f, r * (float) Math.sin(a) + .2f, r * (float) Math.cos(b), .32f, r * (float) Math.sin(b) + .2f, r * (float) Math.cos(b), -.32f, r * (float) Math.sin(b) + .2f, Kit.INDUST); for (int e = -1; e <= 1; e += 2) { if (e < 0) k.quad(3.3f, -.32f, r * (float) Math.sin(a) + .2f, r * (float) Math.cos(a), -.32f, r * (float) Math.sin(a) + .2f, r * (float) Math.cos(b), -.32f, r * (float) Math.sin(b) + .2f, 3.3f, -.32f, r * (float) Math.sin(b) + .2f, Kit.INDUST); else k.quad(3.3f, .32f, r * (float) Math.sin(b) + .2f, r * (float) Math.cos(b), .32f, r * (float) Math.sin(b) + .2f, r * (float) Math.cos(a), .32f, r * (float) Math.sin(a) + .2f, 3.3f, .32f, r * (float) Math.sin(a) + .2f, Kit.INDUST); } }
        k.box(-4.6f, -.7f, -.5f, -3.4f, .7f, .7f, Kit.IRON); WorldGL.Fixed f = w.done(k, false, c, 0, 0); f.x = s[0] - (float) Math.sin(s[3]) * .2f; f.y = s[1] + (float) Math.cos(s[3]) * .2f; f.z = s[2] + 6.5f; f.cx = f.x; f.cy = f.y; f.cz = f.z; f.r = 5.5f; f.yaw = s[3] + (float) Math.PI / 2; f.swing = .24f; f.dirt = .2f; f.hgt = .01f;
    }
    private void waterTower(float[] s) {
        Kit k = kit(s); for (int e = 0; e < 4; e++) { double a = e * Math.PI / 2 + .785, b = a + Math.PI / 2; float c = (float) Math.cos(a), q = (float) Math.sin(a), c1 = (float) Math.cos(b), q1 = (float) Math.sin(b); k.beam(c * 3.4f, q * 3.4f, -1f, c * 2.5f, q * 2.5f, 9.2f, .26f, .26f, Kit.RUST); for (int z = 0; z < 3; z++) { float r0 = 3.3f - z * .28f, r1 = r0 - .28f, h = z * 3f + .3f; k.beam(c * r0, q * r0, h, c1 * r1, q1 * r1, h + 3f, .07f, .07f, Kit.IRON); k.beam(c1 * r0, q1 * r0, h, c * r1, q * r1, h + 3f, .07f, .07f, Kit.IRON); k.beam(c * r1, q * r1, h + 3f, c1 * r1, q1 * r1, h + 3f, .14f, .14f, Kit.RUST); } }
        k.aoH = 0f; k.lathe(0, 0, 20, Kit.WOOD, .4f, 8.7f, 3.2f, 9.2f, 3.3f, 9.35f, 3.2f, 13.6f); k.lathe(0, 0, 20, Kit.ZINC, 3.55f, 13.45f, 1.8f, 14.7f, 0f, 15.6f); for (int e = 0; e < 5; e++) k.lathe(0, 0, 20, Kit.IRON, 3.24f, 9.7f + e * .85f, 3.30f, 9.72f + e * .85f, 3.30f, 9.82f + e * .85f, 3.24f, 9.84f + e * .85f); k.tube(0, 0, -1f, 0, 0, 8.8f, .2f, 8, Kit.STEEL); w.done(k, false).dirt = .3f;
    }
    private void windmill(float[] s) {
        Kit k = kit(s); float H = 11.5f; k.aoH = 0f; for (int e = 0; e < 4; e++) { double a = e * Math.PI / 2 + .785, b = a + Math.PI / 2; float c = (float) Math.cos(a), q = (float) Math.sin(a), c1 = (float) Math.cos(b), q1 = (float) Math.sin(b); k.beam(c * 1.7f, q * 1.7f, -1f, c * .2f, q * .2f, H, .12f, .12f, Kit.STEEL); for (int z = 0; z < 6; z++) { float r0 = 1.6f - z * .24f, r1 = r0 - .24f, h = z * 1.85f + .2f; k.beam(c * r0, q * r0, h, c1 * r1, q1 * r1, h + 1.85f, .05f, .05f, Kit.IRON); k.beam(c * r1, q * r1, h + 1.85f, c1 * r1, q1 * r1, h + 1.85f, .06f, .06f, Kit.IRON); } }
        k.box(-.9f, -.16f, H - .1f, .5f, .16f, H + .3f, Kit.RUST); k.box(-3.4f, -.03f, H - .1f, -2.0f, .03f, H + 1.1f, Kit.RED); k.beam(-2.2f, 0, H + .2f, -.6f, 0, H + .1f, .06f, .06f, Kit.IRON); w.done(k, false).dirt = .1f;
        k = new Kit(0, 0, 0, 4f); k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false); k.aoH = 0f; for (int q = 0; q < 16; q++) { double a = q * Math.PI / 8; float c = (float) Math.cos(a), n = (float) Math.sin(a), c1 = (float) Math.cos(a + .26), n1 = (float) Math.sin(a + .26); for (int sd = 0; sd < 2; sd++) { float x = sd == 0 ? .02f : -.02f; float[] A = {x - .1f, c * .55f, n * .55f}, B = {x - .1f, c * 1.95f, n * 1.95f}, C = {x + .12f, c1 * 1.95f, n1 * 1.95f}, D = {x + .12f, c1 * .55f, n1 * .55f}; if (sd == 0) k.quad(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], D[0], D[1], D[2], Kit.ZINC); else k.quad(D[0], D[1], D[2], C[0], C[1], C[2], B[0], B[1], B[2], A[0], A[1], A[2], Kit.ZINC); } k.tube(0, c * 1.4f, n * 1.4f, 0, (float) Math.cos(a + .3927) * 1.4f, (float) Math.sin(a + .3927) * 1.4f, .025f, 4, Kit.IRON); } k.box(-.2f, -.2f, -.2f, .2f, .2f, .2f, Kit.IRON);
        WorldGL.Fixed f = w.done(k, false); f.x = s[0] + (float) Math.cos(s[3]) * .75f; f.y = s[1] + (float) Math.sin(s[3]) * .75f; f.z = s[2] + H + .1f; f.cx = f.x; f.cy = f.y; f.cz = f.z; f.r = 2.2f; f.yaw = s[3]; f.spin = rnd(1.2f, 2.6f); f.dirt = .1f; f.hgt = .01f;
    }

    // ------------------------------------------------------------------ cidade neon
    private void tower(float[] s, float H) {
        Kit k = kit(s); float a = rnd(3.4f, 5.2f), b = rnd(3.4f, 5.2f); int n = pick(Kit.N_CYAN, Kit.N_MAG, Kit.N_ORA, Kit.N_CYAN); k.aoH = 6f; k.aoMin = .5f; float z0 = -2f, top = H; int tiers = H > 24f ? 3 : 2;
        for (int e = 0; e < tiers; e++) {
            float z1 = top * (e == tiers - 1 ? 1f : (.45f + e * .27f)), q = 1f - e * .22f, x = a * q, y = b * q; k.box(-x, -y, z0, x, y, z1, Kit.STONE, 15 | 32); float ao = k.aoH; k.aoH = 0f;
            for (int c = 0; c < 4; c++) { float cx = (c & 1) == 0 ? -x : x, cy = (c & 2) == 0 ? -y : y; if (c == 3 || c == 1) k.box(cx - .09f, cy - .09f, Math.max(0f, z0), cx + .09f, cy + .09f, z1 + .1f, n); }
            k.box(-x - .1f, -y - .1f, z1 - .25f, x + .1f, y + .1f, z1 + .12f, Kit.BLACK); k.box(-x - .13f, -y - .13f, z1 - .1f, x + .13f, y + .13f, z1 + .0f, n, 15);
            for (float z = Math.max(1.5f, z0 + 1f); z < z1 - 1.2f; z += 1.7f) {   // janelas
                for (float u = -y + .7f; u < y - .8f; u += 1.15f) if (rnd() < .5f) k.box(x, u, z, x + .04f, u + .8f, z + .95f, rnd() < .62f ? Kit.LAMP : n, 2); else k.box(x, u, z, x + .03f, u + .8f, z + .95f, Kit.GLASS, 2);
                for (float u = -x + .7f; u < x - .8f; u += 1.15f) for (int sd = -1; sd <= 1; sd += 2) { if (rnd() < .5f) continue; k.box(u, sd * y - .04f, z, u + .8f, sd * y + .04f, z + .95f, rnd() < .62f ? Kit.LAMP : n, sd < 0 ? 4 : 8); }
            }
            z0 = z1; k.aoH = 0f;
        }
        if (rnd() < .6f) { int c = pick(0, 3, 8, 10, 15, 18, 20); float u = (c % 2) * 8f, v = (c / 2) * (16f / 12f), zz = top * .30f; k.box(a + .1f, -b + .3f, zz - .15f, a + .3f, b - .3f, zz + (2f * b - .6f) / 6f + .15f, Kit.BLACK); k.plate(Kit.p(a + .33f, -b + .4f, zz), Kit.p(a + .33f, b - .4f, zz), Kit.p(a + .33f, b - .4f, zz + (2f * b - .8f) / 6f), Kit.p(a + .33f, -b + .4f, zz + (2f * b - .8f) / 6f), u + 8f, v, u, v + 16f / 12f, Kit.LED); }
        k.tube(0, 0, top, 0, 0, top + 4f, .08f, 5, Kit.STEEL); k.box(-.2f, -.2f, top + 4f, .2f, .2f, top + 4.4f, Kit.BEACON); WorldGL.Fixed f = w.done(k, false, pick(0xFF4A4668, 0xFF3B4256, 0xFF544058), 0, 0); f.dirt = 0f;
    }
    private void pylon(float[] s) {
        Kit k = kit(s); int n = pick(Kit.N_CYAN, Kit.N_MAG); k.lathe(0, 0, 8, Kit.STONE, 1.3f, -1f, 1.3f, .3f, .9f, .5f); k.aoH = 0f; k.lathe(0, 0, 6, Kit.BLACK, .5f, .4f, .32f, 5.2f, .5f, 5.4f, .2f, 5.8f, 0f, 5.8f); for (float z = 1f; z < 5f; z += .9f) k.lathe(0, 0, 12, n, .55f, z, .72f, z + .04f, .72f, z + .14f, .55f, z + .18f); w.done(k, false).dirt = 0f;
    }
    /** Arco de neon sobre a pista. */
    private void arch(int i) {
        if (!w.wall(i) || !w.wall(t.wrap(i + 1)) || t.inLoopZone(i) || t.zone[i] == Track.RAMP || t.zone[i] == Track.HILL || t.bank[i] > .05f || i < 12) return; for (int e = -9; e <= 9; e++) if (t.zone[t.wrap(i + e)] == Track.GAP || t.zone[t.wrap(i + e)] == Track.RAMP) return;
        Kit k = new Kit(t.px[i], t.py[i], 0f, 60f); k.frame(t.px[i], t.py[i], 0f, t.tx[i], t.ty[i], 0, t.nx[i], t.ny[i], 0, false); k.aoH = 0f; int n = 16; float R = 14.4f, H = 9.2f; int m = i % 68 < 34 ? Kit.N_CYAN : Kit.N_MAG;
        for (int e = 0; e < n; e++) { double a = e * Math.PI / n, b = a + Math.PI / n; float ya = (float) Math.cos(a) * R, yb = (float) Math.cos(b) * R, za = (float) Math.pow(Math.sin(a), .7) * H, zb = (float) Math.pow(Math.max(0, Math.sin(b)), .7) * H; k.beam(0, ya, za, 0, yb, zb, .5f, .34f, Kit.BLACK); for (int sd = -1; sd <= 1; sd += 2) k.tube(sd * .28f, ya * .985f, za * .985f, sd * .28f, yb * .985f, zb * .985f, .06f, 5, m); }
        for (int sd = -1; sd <= 1; sd += 2) k.box(-.8f, sd * R - .7f, -1f, .8f, sd * R + .7f, .7f, Kit.STONE); w.done(k, true).dirt = 0f;
    }
}
