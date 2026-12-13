package com.rafa.metalracing;

import java.util.Random;

/**
 * Pista 2.5D: circuito fechado de retas e curvas (arcos de até 90°, reamostrado) + zonas de superfície e altura Z.
 * Equivale ao "grid de tiles + spline" do original: cada amostra tem um tipo de piso e uma altura.
 */
final class Track {
    static final int ASPH = 0, ICE = 1, MUD = 2, OIL = 3, ACID = 4, LAVA = 5, BOOST = 6, RAMP = 7, GAP = 8, MAG = 9, HILL = 10;

    static final float SPACING = 3f;
    static final float RAMP_H = 6.0f;

    final int n;
    final float halfW;
    final float[] px, py, tx, ty, nx, ny, curv;
    /** Curvas de 180°: amostra de entrada, de saída e sentido (+1 esquerda, -1 direita). */
    final int[] hpStart, hpEnd, hpDir;
    /** Looping (pista de teste): ponto de entrada (amostra), raio, lateral de entrada/saída e largura da fita; saída = onde o carro reaparece se cair. */
    static final float LOOP_R = 9f, LOOP_LAT0 = -4.5f, LOOP_LAT1 = 4.5f, LOOP_HALFW = 3.5f;
    final int loopIdx, loopExit;      // -1 = sem looping
    final int kind; final boolean globe;
    /** Curva inclinada de 180° (pista de teste): inclinação 0..1 por amostra e lado (+1 curva à esquerda); lado de fora mais alto. */
    static final float BANK_H = 10f;
    final float[] bank; final int bankSgn;
    final boolean[] reserved;         // trechos ocupados pelo looping, pela curva inclinada e pelo morro
    final byte[] zone;
    final boolean[] open;
    final float[] rampZ;
    final float length;
    final int planet, race;
    // pickups: tipo (0 grana, 1 chave, 2 munição), amostra, deslocamento lateral
    final int[] pkType, pkIdx;
    final float[] pkOff;

    static final class Proj { int idx; float idxF, d; }

    Track(int planet, int race) { this(planet, race, false); }

    Track(int planet, int race, boolean withLoop) { this(planet, race, withLoop ? 1 : 0); }

    /** kind: 0 = pista normal; 1 = pista de teste (looping, curva inclinada, morro); 2 = Globo da Morte. */
    Track(int planet, int race, int kind) {
        this.planet = planet; this.race = race; this.kind = kind; this.globe = kind == 2;
        boolean withLoop = kind == 1;
        this.halfW = 12f;
        float[][] pts = null;
        for (int attempt = 0; attempt < (withLoop ? 4000 : 240); attempt++) {
            int hp = withLoop ? (attempt < 3500 ? 1 : 0) : attempt < 120 ? 1 + (race >= 2 ? 1 : 0) : attempt < 200 ? 1 : 0;   // sem 180° só como último recurso
            float[][] c = controlLoop(new Random(planet * 7919L + race * 104729L + attempt * 31L), race, hp);
            pts = c == null ? null : resample(c);
            if (validate(pts, withLoop ? 60 : 40)) break;
        }
        pts = startOnStraight(pts);
        n = pts[0].length;
        px = pts[0]; py = pts[1];
        tx = new float[n]; ty = new float[n]; nx = new float[n]; ny = new float[n]; curv = new float[n];
        for (int i = 0; i < n; i++) {
            int a = (i + n - 1) % n, b = (i + 1) % n;
            float dx = px[b] - px[a], dy = py[b] - py[a];
            float l = (float) Math.hypot(dx, dy);
            tx[i] = dx / l; ty[i] = dy / l; nx[i] = -ty[i]; ny[i] = tx[i];
        }
        float[] raw = new float[n];
        for (int i = 0; i < n; i++) {
            int b = (i + 1) % n;
            float cr = tx[i] * ty[b] - ty[i] * tx[b];
            raw[i] = cr / SPACING;
        }
        for (int i = 0; i < n; i++) {
            float s = 0;
            for (int k = -3; k <= 3; k++) s += raw[(i + k + n) % n];
            curv[i] = s / 7f;
        }
        length = n * SPACING;
        // detecta as curvas de 180°: trechos contínuos de curva fechada (raio < 125 m) que somam ≥ 150°
        java.util.ArrayList<int[]> hp = new java.util.ArrayList<>();
        float run = 0; int rs = 0; boolean in = false;
        for (int i = 0; i <= n; i++) {
            boolean cur = i < n && Math.abs(curv[i]) > 0.008f;
            if (cur) {
                if (!in) { in = true; rs = i; run = 0; }
                int b = (i + 1) % n;
                run += (float) Math.asin(Math.max(-1f, Math.min(1f, tx[i] * ty[b] - ty[i] * tx[b])));
            } else if (in) {
                in = false;
                if (Math.abs(run) >= 2.62f) hp.add(new int[]{rs, i - 1, run > 0 ? 1 : -1});
            }
        }
        hpStart = new int[hp.size()]; hpEnd = new int[hp.size()]; hpDir = new int[hp.size()];
        for (int i = 0; i < hp.size(); i++) { hpStart[i] = hp.get(i)[0]; hpEnd[i] = hp.get(i)[1]; hpDir[i] = hp.get(i)[2]; }
        zone = new byte[n]; open = new boolean[n]; rampZ = new float[n];
        int li = -1, le = -1;
        if (withLoop) {   // no fim da reta de largada: bastante pista para ganhar velocidade
            int e = 0;
            while (e < n - 40 && Math.abs(curv[e + 1]) < 0.0035f) e++;
            li = Math.max(26, e - 8);
            le = li + (int) Math.ceil((LOOP_R + 9f) / SPACING);
        }
        loopIdx = li; loopExit = le;
        reserved = new boolean[n]; bank = new float[n];
        if (li >= 0) for (int k = li - 12; k <= le + 12; k++) reserved[wrap(k)] = true;
        int bs = 0;
        if (kind == 1 && hpStart.length > 0) {
            int a = hpStart[0] - 9, b = hpEnd[0] + 9;
            for (int k = a; k <= b; k++) {
                bank[wrap(k)] = Math.min(1f, Math.min((k - a) / 9f, (b - k) / 9f));
                reserved[wrap(k)] = true;
            }
            bs = hpDir[0];
        }
        bankSgn = bs;
        bankK = bankKappa();
        if (kind == 1) putHill(new Random(planet * 53L + race * 17L + 3));
        placeZones(new Random(planet * 31L + race * 977L + 5));
        int pc = 10;
        pkType = new int[pc]; pkIdx = new int[pc]; pkOff = new float[pc];
        Random r = new Random(planet * 13L + race * 71L + 9);
        for (int i = 0; i < pc; i++) {
            pkType[i] = i % 5 == 0 ? 1 : i % 5 == 2 ? 2 : 0;
            int idx = (int) ((i + 0.5f) / pc * n) + r.nextInt(8);
            for (int tries = 0; tries < 30 && (zone[idx % n] == GAP || zone[idx % n] == RAMP || zone[(idx + 4) % n] == GAP || reserved[idx % n]); tries++) idx += 5;
            pkIdx[i] = idx % n;
            pkOff[i] = (i % 3 - 1) * 5f;
        }
    }

    static final float MAX_TURN = (float) (Math.PI / 2);   // maior mudança de direção de uma curva: 90°
    static final float MIN_CORNER_R = 32f;                  // raio mínimo do eixo da pista nas curvas

    /**
     * Circuito de retas e curvas: um polígono fechado (em estrela, sem cruzamentos) em que nenhum vértice
     * muda a direção em mais de 90°; cada vértice vira um arco circular tangente às duas retas.
     * Devolve a poligonal densa nos arcos (retas só com os extremos) ou null se não couber.
     */
    private static float[][] controlLoop(Random r, int race, int hairpins) {
        int k = 9 + r.nextInt(4) + (race >= 3 ? 1 : 0);
        float R = 175f * (1f + 0.05f * race);
        float sx = 1.30f + r.nextFloat() * 0.30f;
        float[] vx = new float[k], vy = new float[k];
        for (int i = 0; i < k; i++) {
            double th = 2 * Math.PI * (i + (r.nextFloat() - 0.5f) * 0.55f) / k;
            double rr = R * (0.58 + 0.60 * r.nextFloat());
            vx[i] = (float) (rr * Math.cos(th) * sx); vy[i] = (float) (rr * Math.sin(th));
        }
        // suaviza vértices cuja curva passaria de 90°
        for (int pass = 0; pass < 60; pass++) {
            boolean ok = true;
            for (int i = 0; i < k; i++) {
                int a = (i + k - 1) % k, b = (i + 1) % k;
                if (turn(vx, vy, a, i, b) > MAX_TURN * 0.97f) {
                    vx[i] = 0.5f * vx[i] + 0.25f * (vx[a] + vx[b]); vy[i] = 0.5f * vy[i] + 0.25f * (vy[a] + vy[b]); ok = false;
                }
            }
            if (ok) break;
        }
        // curvas de 180°: dois vértices seguidos de 90° ligados por um único arco de raio longo (o trecho entre eles some)
        int[] hpAt = new int[hairpins];
        int made = 0;
        for (int h = 0; h < hairpins; h++) {
            int start = r.nextInt(k), found = -1;
            for (int t = 0; t < k && found < 0; t++) {
                int c = (start + t) % k;
                boolean far = true;
                for (int q = 0; q < made; q++) { int dd = Math.abs(c - hpAt[q]); dd = Math.min(dd, k - dd); if (dd < 4) far = false; }
                if (far && hairpinAt(vx, vy, k, c, r)) found = c;
            }
            if (found < 0) return null;
            hpAt[made++] = found;
        }
        float[] fix = new float[k];
        for (int q = 0; q < made; q++) {
            int i = hpAt[q], j = (i + 1) % k, a = (i + k - 1) % k, m = (i + 2) % k;
            float mid = (float) Math.hypot(vx[j] - vx[i], vy[j] - vy[i]);
            float rc = mid / ((float) Math.tan(turn(vx, vy, a, i, j) / 2) + (float) Math.tan(turn(vx, vy, i, j, m) / 2));
            if (rc < 50f) return null;
            fix[i] = rc; fix[j] = -rc;      // negativo = segundo vértice do par
        }
        java.util.ArrayList<float[]> pts = new java.util.ArrayList<>();
        for (int i = 0; i < k; i++) {
            int a = (i + k - 1) % k, b = (i + 1) % k;
            float inx = vx[i] - vx[a], iny = vy[i] - vy[a], onx = vx[b] - vx[i], ony = vy[b] - vy[i];
            float li = (float) Math.hypot(inx, iny), lo = (float) Math.hypot(onx, ony);
            inx /= li; iny /= li; onx /= lo; ony /= lo;
            float phi = (float) Math.acos(Math.max(-1f, Math.min(1f, inx * onx + iny * ony)));
            if (phi > MAX_TURN + 0.01f) return null;
            if (phi < 0.06f) { pts.add(new float[]{vx[i], vy[i]}); continue; }
            float tan = (float) Math.tan(phi / 2);
            float want = 34f + r.nextFloat() * 30f;
            float rc = Math.min(want, 0.46f * Math.min(li, lo) / tan);
            if (fix[i] != 0) {
                rc = Math.abs(fix[i]);
                if (rc * tan > 0.7f * (fix[i] > 0 ? li : lo)) return null;
            } else if (fix[a] < 0 || fix[b] > 0) {
                // vizinho de uma curva de 180°: o trecho que sobra é curto, limita ao que cabe
                rc = Math.min(rc, 0.3f * Math.min(li, lo) / tan);
            }
            if (rc < MIN_CORNER_R) return null;
            float t = rc * tan;
            float ax = vx[i] - inx * t, ay = vy[i] - iny * t;                   // início do arco
            float sign = inx * ony - iny * onx > 0 ? 1f : -1f;                  // 1 = curva à esquerda
            float cx = ax - iny * rc * sign, cy = ay + inx * rc * sign;         // centro
            float a0 = (float) Math.atan2(ay - cy, ax - cx);
            int steps = Math.max(2, (int) Math.ceil(rc * phi / 1.5f));
            for (int s = 0; s <= steps; s++) {
                float ang = a0 + sign * phi * s / steps;
                pts.add(new float[]{cx + rc * (float) Math.cos(ang), cy + rc * (float) Math.sin(ang)});
            }
        }
        float[][] c = new float[2][pts.size()];
        for (int i = 0; i < c[0].length; i++) { c[0][i] = pts.get(i)[0]; c[1][i] = pts.get(i)[1]; }
        return c;
    }

    /** Tenta transformar o vértice i e o seguinte numa curva de 180° (raio ≥ 50 m). Só altera os vértices se der certo. */
    private static boolean hairpinAt(float[] vx, float[] vy, int k, int i, Random r) {
        int p = (i + k - 1) % k, j = (i + 1) % k, m = (i + 2) % k, n2 = (i + 3) % k, p2 = (i + k - 2) % k;
        float sxI = vx[i], syI = vy[i], sxJ = vx[j], syJ = vy[j], sxM = vx[m], syM = vy[m];
        float dx = vx[i] - vx[p], dy = vy[i] - vy[p], dl = (float) Math.hypot(dx, dy);
        dx /= dl; dy /= dl;
        float L = 125f + r.nextFloat() * 45f, M = 1.25f * L + r.nextFloat() * 60f;
        float li = Math.max(dl, 1.1f * L);
        vx[i] = vx[p] + dx * li; vy[i] = vy[p] + dy * li;
        vx[j] = vx[i] - dy * L; vy[j] = vy[i] + dx * L;       // 90° à esquerda
        vx[m] = vx[j] - dx * M; vy[m] = vy[j] - dy * M;       // volta paralela, sentido oposto
        boolean ok = turn(vx, vy, p2, p, i) <= MAX_TURN * 0.98f && turn(vx, vy, j, m, n2) <= MAX_TURN * 0.98f;
        if (ok) {
            float tp = (float) Math.tan(turn(vx, vy, p2, p, i) / 2), tm = (float) Math.tan(turn(vx, vy, j, m, n2) / 2);
            float lp = (float) Math.hypot(vx[p] - vx[p2], vy[p] - vy[p2]), lm = (float) Math.hypot(vx[n2] - vx[m], vy[n2] - vy[m]);
            ok = 0.3f * Math.min(lp, li) / Math.max(tp, 0.01f) >= MIN_CORNER_R && 0.3f * Math.min(M, lm) / Math.max(tm, 0.01f) >= MIN_CORNER_R;
        }
        if (!ok) { vx[i] = sxI; vy[i] = syI; vx[j] = sxJ; vy[j] = syJ; vx[m] = sxM; vy[m] = syM; }
        return ok;
    }

    private static float turn(float[] x, float[] y, int a, int i, int b) {
        float ix = x[i] - x[a], iy = y[i] - y[a], ox = x[b] - x[i], oy = y[b] - y[i];
        float d = (ix * ox + iy * oy) / ((float) Math.hypot(ix, iy) * (float) Math.hypot(ox, oy));
        return (float) Math.acos(Math.max(-1f, Math.min(1f, d)));
    }

    /** Reamostra a poligonal fechada em pontos com espaçamento uniforme (SPACING). */
    private static float[][] resample(float[][] c) {
        int m = c[0].length;
        float[] dx = new float[m + 1], dy = new float[m + 1];
        System.arraycopy(c[0], 0, dx, 0, m); System.arraycopy(c[1], 0, dy, 0, m);
        dx[m] = dx[0]; dy[m] = dy[0];
        int total = m;
        float[] cum = new float[total + 1];
        for (int i = 1; i <= total; i++) cum[i] = cum[i - 1] + (float) Math.hypot(dx[i] - dx[i - 1], dy[i] - dy[i - 1]);
        int n = Math.round(cum[total] / SPACING);
        float step = cum[total] / n;
        float[][] out = new float[2][n];
        int j = 0;
        for (int i = 0; i < n; i++) {
            float target = i * step;
            while (j < total - 1 && cum[j + 1] < target) j++;
            float f = (target - cum[j]) / Math.max(1e-4f, cum[j + 1] - cum[j]);
            out[0][i] = dx[j] + (dx[j + 1] - dx[j]) * f;
            out[1][i] = dy[j] + (dy[j + 1] - dy[j]) * f;
        }
        return out;
    }

    /** Maior trecho reto: devolve {início, comprimento} em amostras. */
    private static int[] longestStraight(float[][] p) {
        int n = p[0].length, best = 0, bestLen = 0, run = 0, start = 0;
        float[] cr = new float[n];
        for (int i = 0; i < n; i++) {
            int a = (i + n - 1) % n, b = (i + 1) % n;
            float ax = p[0][i] - p[0][a], ay = p[1][i] - p[1][a], bx = p[0][b] - p[0][i], by = p[1][b] - p[1][i];
            cr[i] = Math.abs(ax * by - ay * bx) / (SPACING * SPACING);
        }
        for (int i = 0; i < 2 * n; i++) {
            if (cr[i % n] < 0.0035f) { if (run == 0) start = i; run++; if (run > bestLen && run <= n) { bestLen = run; best = start; } }
            else run = 0;
        }
        return new int[]{best % n, bestLen};
    }

    private boolean validate(float[][] p, int minStraight) {
        if (p == null) return false;
        int n = p[0].length;
        float minR = 1e9f;
        for (int i = 0; i < n; i++) {
            int a = (i + n - 3) % n, b = (i + 3) % n;
            float ax = p[0][i] - p[0][a], ay = p[1][i] - p[1][a], bx = p[0][b] - p[0][i], by = p[1][b] - p[1][i];
            float cr = Math.abs(ax * by - ay * bx), la = (float) Math.hypot(ax, ay), lb = (float) Math.hypot(bx, by);
            float cx = p[0][b] - p[0][a], cy = p[1][b] - p[1][a];
            float lc = (float) Math.hypot(cx, cy);
            if (cr > 1e-3f) minR = Math.min(minR, la * lb * lc / (2 * cr));
        }
        if (minR < MIN_CORNER_R - 3f) return false;
        for (int i = 0; i < n; i += 2)
            for (int j = i + 45; j < n; j += 2) {
                if (i + n - j < 45) continue;
                if (Math.hypot(p[0][i] - p[0][j], p[1][i] - p[1][j]) < 62f) return false;
            }
        return longestStraight(p)[1] >= minStraight;   // reta de largada com ≥ 120 m (≥ 180 m na pista com looping)
    }

    /** Gira o laço para que a linha de largada fique na reta mais longa, com o grid atrás dela. */
    private static float[][] startOnStraight(float[][] p) {
        int n = p[0].length;
        int[] s = longestStraight(p);
        int off = (s[0] + Math.min(26, s[1] / 2 + 8)) % n;
        float[][] o = new float[2][n];
        for (int i = 0; i < n; i++) { o[0][i] = p[0][(i + off) % n]; o[1][i] = p[1][(i + off) % n]; }
        return o;
    }

    // ---------- zonas ----------
    boolean inLoopZone(int i) { return loopIdx >= 0 && i >= loopIdx - 10 && i <= loopExit + 10; }

    private boolean free(int s, int len, int margin) {
        for (int k = -margin; k < len + margin; k++) if (reserved[(s + k + n * 4) % n]) return false;
        for (int k = -margin; k < len + margin; k++) if (zone[(s + k + n * 4) % n] != ASPH || open[(s + k + n * 4) % n]) return false;
        return true;
    }

    /** Procura um trecho livre; se a pista tiver poucas retas, afrouxa o limite de curvatura e a folga em etapas. */
    private int pickStart(Random r, int len, float maxCurv) { return pickStart(r, len, maxCurv, 3f); }

    private int pickStart(Random r, int len, float maxCurv, float maxLoosen) {
        for (int tier = 0; tier < 3; tier++) {
            float lim = maxCurv * Math.min(maxLoosen, 1f + tier * 0.9f);
            int pad = tier == 0 ? 6 : 3;
            for (int t = 0; t < 400; t++) {
                int s = 25 + r.nextInt(n - 50);
                float c = 0;
                for (int k = -pad; k < len + pad; k++) c = Math.max(c, Math.abs(curv[(s + k + n) % n]));
                if (c <= lim && free(s, len, pad + 2)) return s;
            }
        }
        return -1;
    }

    private void put(int type, float meters, Random r, float maxCurv) {
        int len = Math.max(2, Math.round(meters / SPACING));
        int s = pickStart(r, len, maxCurv);
        if (s < 0) return;
        for (int k = 0; k < len; k++) zone[(s + k) % n] = (byte) type;
    }

    private void putJump(float gapM, Random r) {
        int ramp = Math.round(18f / SPACING), gap = Math.round(gapM / SPACING);
        int s = pickStart(r, ramp + gap, 0.0055f, 1.6f);
        if (s < 0) return;
        for (int k = 0; k < ramp; k++) { zone[(s + k) % n] = RAMP; rampZ[(s + k) % n] = RAMP_H * (k + 1) / ramp; }
        for (int k = 0; k < gap; k++) zone[(s + ramp + k) % n] = GAP;
    }

    private void putOpen(float meters, Random r) {
        int len = Math.round(meters / SPACING);
        int s = pickStart(r, len, 0.004f);
        if (s < 0) return;
        for (int k = 0; k < len; k++) open[(s + k) % n] = true;
    }

    private void placeZones(Random r) {
        int extra = race / 2;
        float c = 0.004f;
        // saltos primeiro: precisam das retas mais longas
        switch (planet) {
            case 0: case 3: putJump(24, r); break;
            case 1: putJump(26, r); putJump(26, r); break;
            case 4: for (int i = 0; i < 3; i++) putJump(32 + extra * 2, r); break;
            case 5: putJump(30, r); putJump(30, r); break;
            default: break;
        }
        switch (planet) {
            case 0:
                for (int i = 0; i < 3 + extra; i++) put(OIL, 30, r, c);
                for (int i = 0; i < 2 + extra; i++) put(ACID, 24, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                break;
            case 1:
                for (int i = 0; i < 3 + extra; i++) put(LAVA, 24, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                break;
            case 2:
                for (int i = 0; i < 4 + extra; i++) put(ICE, 66, r, 0.006f);
                put(BOOST, 15, r, c);
                break;
            case 3:
                for (int i = 0; i < 4 + extra; i++) put(MUD, 54, r, 0.006f);
                for (int i = 0; i < 3; i++) put(ACID, 24, r, c);
                break;
            case 4:
                for (int i = 0; i < 2; i++) put(MUD, 40, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                putOpen(60, r);
                break;
            default:
                for (int i = 0; i < 3; i++) put(MAG, 90, r, 0.006f);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                for (int i = 0; i < 3; i++) putOpen(60, r);
                break;
        }
    }


    static final float HILL_H = 12f;

    /** Morro: subida longa e levemente íngreme (≈ 8°) até 12 m de altura, seguida de descida muito íngreme (≈ 53°). */
    private void putHill(Random r) {
        for (int climb = 30; climb >= 18; climb -= 4) {
            int len = climb + 4;
            for (int t = 0; t < 700; t++) {
                int s = 30 + r.nextInt(n - 70);
                boolean ok = true; float mc = 0;
                for (int k = -6; k < len + 6 && ok; k++) {
                    int i = wrap(s + k);
                    if (reserved[i] || zone[i] != ASPH || open[i]) ok = false;
                    mc = Math.max(mc, Math.abs(curv[i]));
                }
                if (!ok || mc > 0.007f) continue;
                for (int k = 0; k < len; k++) {
                    int i = wrap(s + k);
                    zone[i] = HILL;
                    rampZ[i] = k < climb ? HILL_H * (k + 1) / climb : k == climb ? HILL_H : HILL_H * (climb + 3 - k) / 3f;
                }
                for (int k = -8; k < len + 8; k++) reserved[wrap(s + k)] = true;
                hillStart = s; hillLen = len;
                return;
            }
        }
    }
    int hillStart = -1, hillLen;

    /** Altura extra da curva inclinada na posição lateral d (lado de fora mais alto). */
    float bankZ(int i, float d) {
        if (bankSgn == 0) return 0f;
        float b = bank[wrap(i)];
        if (b <= 0f) return 0f;
        float dd = Math.max(-halfW, Math.min(halfW, d));
        return BANK_H * b * (0.5f - bankSgn * dd / (2f * halfW));
    }

    /** Velocidade em que a inclinação sustenta a curva sem esterçar: v² = g·tanφ / curvatura. */
    float bankKappa() {
        float k = 0; int c = 0;
        for (int i = 0; i < n; i++) if (bank[i] >= 1f) { k += Math.abs(curv[i]); c++; }
        return c > 0 ? k / c : 0.014f;
    }

    float bankIdealSpeed(float g) {
        if (bankSgn == 0) return 0f;
        return (float) Math.sqrt(g * (BANK_H / (2f * halfW)) / Math.max(1e-4f, bankK));
    }
    float bankK;

    // ---------- consultas ----------
    int wrap(int i) { return ((i % n) + n) % n; }

    /** Projeta (x,y) no spline. hint < 0 = busca completa. */
    void project(float x, float y, int hint, Proj out) {
        int best = 0; float bd = Float.MAX_VALUE;
        if (hint < 0) {
            for (int i = 0; i < n; i++) {
                float dx = x - px[i], dy = y - py[i], d = dx * dx + dy * dy;
                if (d < bd) { bd = d; best = i; }
            }
        } else {
            for (int k = -10; k <= 10; k++) {
                int i = wrap(hint + k);
                float dx = x - px[i], dy = y - py[i], d = dx * dx + dy * dy;
                if (d < bd) { bd = d; best = i; }
            }
        }
        float dx = x - px[best], dy = y - py[best];
        float along = (dx * tx[best] + dy * ty[best]) / SPACING;
        out.idx = best;
        out.idxF = best + Math.max(-1f, Math.min(1f, along));
        out.d = dx * nx[best] + dy * ny[best];
    }

    int zoneAt(int idx) { return zone[wrap(idx)]; }

    /** Altura do chão (≈ -100 = vazio). */
    float groundZ(Proj p) {
        int i = wrap(p.idx);
        if (Math.abs(p.d) > halfW + 0.5f && open[i]) return -100f;
        int z = zone[i];
        if (z == GAP) return -100f;
        float base = 0f;
        if (z == RAMP || z == HILL) {
            int a = wrap(i - 1);
            float prev = zone[a] == RAMP || zone[a] == HILL ? rampZ[a] : 0f;
            float f = Math.max(0f, Math.min(1f, p.idxF - i + 0.5f));
            base = prev + (rampZ[i] - prev) * f;
        }
        return base + bankZ(i, p.d);
    }

    float headingAt(int idx) { int i = wrap(idx); return (float) Math.atan2(ty[i], tx[i]); }
}
