package com.rafa.metalracing;

import java.util.Random;

/**
 * Pista 2.5D: curva fechada (spline Catmull-Rom reamostrada) + zonas de superfície e altura Z.
 * Equivale ao "grid de tiles + spline" do original: cada amostra tem um tipo de piso e uma altura.
 */
final class Track {
    static final int ASPH = 0, ICE = 1, MUD = 2, OIL = 3, ACID = 4, LAVA = 5, BOOST = 6, RAMP = 7, GAP = 8, MAG = 9;

    static final float SPACING = 3f;
    static final float RAMP_H = 6.0f;

    final int n;
    final float halfW;
    final float[] px, py, tx, ty, nx, ny, curv;
    final byte[] zone;
    final boolean[] open;
    final float[] rampZ;
    final float length;
    final int planet, race;
    // pickups: tipo (0 grana, 1 chave, 2 munição), amostra, deslocamento lateral
    final int[] pkType, pkIdx;
    final float[] pkOff;

    static final class Proj { int idx; float idxF, d; }

    Track(int planet, int race) {
        this.planet = planet; this.race = race;
        this.halfW = 12f;
        float[][] pts = null;
        for (int attempt = 0; attempt < 60; attempt++) {
            pts = resample(controlLoop(new Random(planet * 7919L + race * 104729L + attempt * 31L), race));
            if (validate(pts)) break;
        }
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
        zone = new byte[n]; open = new boolean[n]; rampZ = new float[n];
        placeZones(new Random(planet * 31L + race * 977L + 5));
        int pc = 10;
        pkType = new int[pc]; pkIdx = new int[pc]; pkOff = new float[pc];
        Random r = new Random(planet * 13L + race * 71L + 9);
        for (int i = 0; i < pc; i++) {
            pkType[i] = i % 5 == 0 ? 1 : i % 5 == 2 ? 2 : 0;
            int idx = (int) ((i + 0.5f) / pc * n) + r.nextInt(8);
            for (int tries = 0; tries < 30 && (zone[idx % n] == GAP || zone[idx % n] == RAMP || zone[(idx + 4) % n] == GAP); tries++) idx += 5;
            pkIdx[i] = idx % n;
            pkOff[i] = (i % 3 - 1) * 5f;
        }
    }

    private static float[][] controlLoop(Random r, int race) {
        int m = 36;
        float R = 165f * (1f + 0.06f * race);
        float a2 = 0.05f + r.nextFloat() * 0.10f, a3 = 0.04f + r.nextFloat() * 0.10f, a5 = 0.02f + r.nextFloat() * 0.05f;
        float p2 = r.nextFloat() * 6.28f, p3 = r.nextFloat() * 6.28f, p5 = r.nextFloat() * 6.28f;
        float sx = 1.35f + r.nextFloat() * 0.25f;
        float[][] c = new float[2][m];
        for (int k = 0; k < m; k++) {
            double th = 2 * Math.PI * k / m;
            double rr = R * (1 + a2 * Math.cos(2 * th + p2) + a3 * Math.cos(3 * th + p3) + a5 * Math.cos(5 * th + p5));
            c[0][k] = (float) (rr * Math.cos(th) * sx);
            c[1][k] = (float) (rr * Math.sin(th));
        }
        return c;
    }

    private static float[][] resample(float[][] c) {
        int m = c[0].length, sub = 24;
        float[] dx = new float[m * sub + 1], dy = new float[m * sub + 1];
        int q = 0;
        for (int k = 0; k < m; k++) {
            int i0 = (k + m - 1) % m, i1 = k, i2 = (k + 1) % m, i3 = (k + 2) % m;
            for (int s = 0; s < sub; s++, q++) {
                float t = s / (float) sub, t2 = t * t, t3 = t2 * t;
                dx[q] = 0.5f * ((2 * c[0][i1]) + (-c[0][i0] + c[0][i2]) * t + (2 * c[0][i0] - 5 * c[0][i1] + 4 * c[0][i2] - c[0][i3]) * t2 + (-c[0][i0] + 3 * c[0][i1] - 3 * c[0][i2] + c[0][i3]) * t3);
                dy[q] = 0.5f * ((2 * c[1][i1]) + (-c[1][i0] + c[1][i2]) * t + (2 * c[1][i0] - 5 * c[1][i1] + 4 * c[1][i2] - c[1][i3]) * t2 + (-c[1][i0] + 3 * c[1][i1] - 3 * c[1][i2] + c[1][i3]) * t3);
            }
        }
        dx[q] = dx[0]; dy[q] = dy[0];
        int total = q;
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

    private boolean validate(float[][] p) {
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
        if (minR < 38f) return false;
        for (int i = 0; i < n; i += 2)
            for (int j = i + 45; j < n; j += 2) {
                if (i + n - j < 45) continue;
                if (Math.hypot(p[0][i] - p[0][j], p[1][i] - p[1][j]) < 62f) return false;
            }
        return true;
    }

    // ---------- zonas ----------
    private boolean free(int s, int len, int margin) {
        for (int k = -margin; k < len + margin; k++) if (zone[(s + k + n * 4) % n] != ASPH || open[(s + k + n * 4) % n]) return false;
        return true;
    }

    private int pickStart(Random r, int len, float maxCurv) {
        for (int t = 0; t < 400; t++) {
            int s = 25 + r.nextInt(n - 50);
            float c = 0;
            for (int k = -6; k < len + 6; k++) c = Math.max(c, Math.abs(curv[(s + k + n) % n]));
            if (c <= maxCurv && free(s, len, 8)) return s;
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
        int s = pickStart(r, ramp + gap, 0.0055f);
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
        switch (planet) {
            case 0:
                for (int i = 0; i < 3 + extra; i++) put(OIL, 30, r, c);
                for (int i = 0; i < 2 + extra; i++) put(ACID, 24, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                putJump(24, r);
                break;
            case 1:
                for (int i = 0; i < 3 + extra; i++) put(LAVA, 24, r, c);
                for (int i = 0; i < 2; i++) putJump(26, r);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                break;
            case 2:
                for (int i = 0; i < 4 + extra; i++) put(ICE, 66, r, 0.006f);
                put(BOOST, 15, r, c);
                break;
            case 3:
                for (int i = 0; i < 4 + extra; i++) put(MUD, 54, r, 0.006f);
                for (int i = 0; i < 3; i++) put(ACID, 24, r, c);
                putJump(24, r);
                break;
            case 4:
                for (int i = 0; i < 3; i++) putJump(32 + extra * 2, r);
                for (int i = 0; i < 2; i++) put(MUD, 40, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                putOpen(60, r);
                break;
            default:
                for (int i = 0; i < 3; i++) put(MAG, 90, r, 0.006f);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                for (int i = 0; i < 2; i++) putJump(30, r);
                for (int i = 0; i < 3; i++) putOpen(60, r);
                break;
        }
    }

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
        if (z == RAMP) {
            int a = wrap(i - 1);
            float prev = zone[a] == RAMP ? rampZ[a] : 0f;
            float f = Math.max(0f, Math.min(1f, p.idxF - i + 0.5f));
            return prev + (rampZ[i] - prev) * f;
        }
        return 0f;
    }

    float headingAt(int idx) { int i = wrap(idx); return (float) Math.atan2(ty[i], tx[i]); }
}
