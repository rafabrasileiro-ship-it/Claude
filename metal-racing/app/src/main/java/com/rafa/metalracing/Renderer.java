package com.rafa.metalracing;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Desenho isométrico 2.5D (30° / 45°) da corrida e dos carros, só com Canvas. */
final class Renderer {
    static final float AX = 0.866f, AY = 0.5f;

    float W, H, S, dp;
    float camX, camY, shake, shakeX, shakeY;
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Path path = new Path();
    float originX, originY;

    static final class Fx { float x, y, z, vx, vy, vz, life, max, size; int color; boolean ring; float ringR; }
    static final class Pop { float x, y, life; String text; int color; }
    final List<Fx> fx = new ArrayList<>();
    final List<Pop> pops = new ArrayList<>();
    private final Random rnd = new Random();

    // decoração cacheada
    private Race decoFor;
    private float[][] props; // x,y,w,h,type,color
    private float[] pools;   // x,y,r
    private float[] mini;    // minimapa normalizado
    private float miniMinX, miniMinY, miniScale;

    Renderer() { tp.setTypeface(android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)); }

    void resize(float w, float h, float dp) { W = w; H = h; this.dp = dp; S = h / 34f; }

    float sx(float x, float y) { return W / 2f + ((x - camX) - (y - camY)) * AX * S + shakeX; }
    float sy(float x, float y, float z) { return H * 0.60f + ((x - camX) + (y - camY)) * AY * S - z * S * 0.95f + shakeY; }

    // ---------------------------------------------------------------- efeitos
    void explosion(float x, float y, float r) {
        Fx f = new Fx(); f.x = x; f.y = y; f.ring = true; f.max = f.life = 0.45f; f.ringR = r; f.color = 0xFFFFC107; fx.add(f);
        for (int i = 0; i < 18; i++) {
            Fx q = new Fx(); q.x = x; q.y = y; q.z = 0.5f;
            float a = rnd.nextFloat() * 6.28f, s = 4 + rnd.nextFloat() * r * 1.6f;
            q.vx = (float) Math.cos(a) * s; q.vy = (float) Math.sin(a) * s; q.vz = 3 + rnd.nextFloat() * 9;
            q.max = q.life = 0.5f + rnd.nextFloat() * 0.5f; q.size = 0.5f + rnd.nextFloat() * 1.0f;
            q.color = rnd.nextBoolean() ? 0xFFFF7A1A : 0xFFFFE082; fx.add(q);
        }
        shake = Math.min(1f, shake + r / 14f);
    }

    void popup(float x, float y, String t, int c) { Pop q = new Pop(); q.x = x; q.y = y; q.text = t; q.color = c; q.life = 1.4f; pops.add(q); if (pops.size() > 12) pops.remove(0); }

    void spark(float x, float y, float z, int color, float vx, float vy, float life, float size) {
        if (fx.size() > 260) return;
        Fx q = new Fx(); q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = 1.5f + rnd.nextFloat() * 2; q.max = q.life = life; q.size = size; q.color = color; fx.add(q);
    }

    private void updateFx(float dt) {
        for (int i = fx.size() - 1; i >= 0; i--) {
            Fx f = fx.get(i);
            f.life -= dt; if (f.life <= 0) { fx.remove(i); continue; }
            f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vz -= 14f * dt;
            if (f.z < 0) { f.z = 0; f.vz *= -0.3f; }
        }
        for (int i = pops.size() - 1; i >= 0; i--) { Pop q = pops.get(i); q.life -= dt; q.y -= 0f; if (q.life <= 0) pops.remove(i); }
        shake = Math.max(0f, shake - dt * 2.2f);
    }

    // ---------------------------------------------------------------- cenário
    private void prepare(Race r) {
        if (decoFor == r) return;
        decoFor = r;
        Track t = r.track; Random q = new Random(r.planet * 17L + 3);
        List<float[]> pr = new ArrayList<>();
        for (int i = 0; i < 170; i++) {
            int k = q.nextInt(t.n);
            float off = (t.halfW + 6f + q.nextFloat() * 70f) * (q.nextBoolean() ? 1 : -1);
            float x = t.px[k] + t.nx[k] * off, y = t.py[k] + t.ny[k] * off;
            boolean ok = true;
            for (int j = 0; j < t.n && ok; j += 2) if (Math.hypot(x - t.px[j], y - t.py[j]) < t.halfW + 5f) ok = false;
            if (!ok) continue;
            pr.add(new float[]{x, y, 1.5f + q.nextFloat() * 3f, 1.5f + q.nextFloat() * 6f, q.nextInt(3), q.nextFloat()});
        }
        props = pr.toArray(new float[0][]);
        List<Float> pl = new ArrayList<>();
        for (int i = 0; i < 40; i++) {
            int k = q.nextInt(t.n);
            float off = (t.halfW + 12f + q.nextFloat() * 50f) * (q.nextBoolean() ? 1 : -1);
            float x = t.px[k] + t.nx[k] * off, y = t.py[k] + t.ny[k] * off, rr = 5 + q.nextFloat() * 10;
            boolean ok = true;
            for (int j = 0; j < t.n && ok; j += 2) if (Math.hypot(x - t.px[j], y - t.py[j]) < t.halfW + rr + 2) ok = false;
            if (ok) { pl.add(x); pl.add(y); pl.add(rr); }
        }
        pools = new float[pl.size()];
        for (int i = 0; i < pools.length; i++) pools[i] = pl.get(i);
        // minimapa
        float mnx = 1e9f, mny = 1e9f, mxx = -1e9f, mxy = -1e9f;
        for (int i = 0; i < t.n; i++) {
            float u = t.px[i] - t.py[i], v = (t.px[i] + t.py[i]) * 0.57f;
            mnx = Math.min(mnx, u); mxx = Math.max(mxx, u); mny = Math.min(mny, v); mxy = Math.max(mxy, v);
        }
        miniMinX = mnx; miniMinY = mny; miniScale = 1f / Math.max(mxx - mnx, mxy - mny);
        int m = t.n / 4;
        mini = new float[m * 2];
        for (int i = 0; i < m; i++) {
            float u = t.px[i * 4] - t.py[i * 4], v = (t.px[i * 4] + t.py[i * 4]) * 0.57f;
            mini[i * 2] = (u - mnx) * miniScale; mini[i * 2 + 1] = (v - mny) * miniScale;
        }
    }

    private static int shade(int c, float f) {
        int r = Math.min(255, (int) (((c >> 16) & 255) * f)), g = Math.min(255, (int) (((c >> 8) & 255) * f)), b = Math.min(255, (int) ((c & 255) * f));
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }

    private void poly(Canvas cv, int color, float... xy) {
        path.rewind(); path.moveTo(xy[0], xy[1]);
        for (int i = 2; i < xy.length; i += 2) path.lineTo(xy[i], xy[i + 1]);
        path.close(); p.setStyle(Paint.Style.FILL); p.setColor(color); cv.drawPath(path, p);
    }

    // ---------------------------------------------------------------- corrida
    void drawRace(Canvas cv, Race r, Car focus, float dt, double now) {
        prepare(r);
        updateFx(dt);
        Track t = r.track; Catalog.Planet pl = r.pl;
        float fx0 = focus.rx, fy0 = focus.ry;
        if (!focus.remote) { fx0 = focus.x; fy0 = focus.y; }
        float tx = fx0 + focus.vx * 0.45f, ty = fy0 + focus.vy * 0.45f;
        float k = Math.min(1f, dt * 4.5f);
        camX += (tx - camX) * k; camY += (ty - camY) * k;
        if (Math.abs(camX - tx) > 120 || Math.abs(camY - ty) > 120) { camX = tx; camY = ty; }
        shakeX = (rnd.nextFloat() - 0.5f) * shake * 14f * dp; shakeY = (rnd.nextFloat() - 0.5f) * shake * 14f * dp;

        cv.drawColor(pl.ground);
        // pools
        p.setStyle(Paint.Style.FILL);
        int poolCol = r.planet == 1 ? 0xFFFF5A00 : r.planet == 3 ? 0xFF7CB342 : r.planet == 2 ? 0xFFEAF6FF : r.planet == 0 ? 0xFF1A1410 : r.planet == 4 ? 0xFF9E4B2A : 0xFF3B1E6E;
        for (int i = 0; i < pools.length; i += 3) {
            float x = pools[i], y = pools[i + 1], rr = pools[i + 2];
            float cx = sx(x, y), cy = sy(x, y, 0);
            if (cx < -rr * S * 2 || cx > W + rr * S * 2 || cy < -rr * S || cy > H + rr * S) continue;
            p.setColor(poolCol); cv.drawOval(new RectF(cx - rr * S * 1.73f / 1.0f * 0.5f, cy - rr * S * 0.5f, cx + rr * S * 0.87f, cy + rr * S * 0.5f), p);
        }
        // pista
        int n = t.n;
        float[] ex = new float[4];
        for (int i = 0; i < n; i++) {
            int j = (i + 1) % n;
            float cx = sx(t.px[i], t.py[i]), cy = sy(t.px[i], t.py[i], 0);
            if (cx < -200 * dp - 30 * S || cx > W + 200 * dp + 30 * S || cy < -30 * S - 100 || cy > H + 30 * S + 100) continue;
            int z = t.zone[i];
            if (z == Track.GAP) {
                float hw = t.halfW;
                float lx0 = t.px[i] + t.nx[i] * hw, ly0 = t.py[i] + t.ny[i] * hw, rx0 = t.px[i] - t.nx[i] * hw, ry0 = t.py[i] - t.ny[i] * hw;
                float lx1 = t.px[j] + t.nx[j] * hw, ly1 = t.py[j] + t.ny[j] * hw, rx1 = t.px[j] - t.nx[j] * hw, ry1 = t.py[j] - t.ny[j] * hw;
                poly(cv, 0xFF05030A, sx(lx0, ly0), sy(lx0, ly0, -2), sx(lx1, ly1), sy(lx1, ly1, -2), sx(rx1, ry1), sy(rx1, ry1, -2), sx(rx0, ry0), sy(rx0, ry0, -2));
                continue;
            }
            float z0 = t.rampZ[i], z1 = t.zone[j] == Track.RAMP ? t.rampZ[j] : (z == Track.RAMP ? t.rampZ[i] : 0f);
            if (z == Track.RAMP) z0 = i > 0 && t.zone[(i + n - 1) % n] == Track.RAMP ? t.rampZ[(i + n - 1) % n] : 0f;
            if (z == Track.RAMP) z1 = t.rampZ[i];
            float hw = t.halfW;
            float lx0 = t.px[i] + t.nx[i] * hw, ly0 = t.py[i] + t.ny[i] * hw, rx0 = t.px[i] - t.nx[i] * hw, ry0 = t.py[i] - t.ny[i] * hw;
            float lx1 = t.px[j] + t.nx[j] * hw, ly1 = t.py[j] + t.ny[j] * hw, rx1 = t.px[j] - t.nx[j] * hw, ry1 = t.py[j] - t.ny[j] * hw;
            int base = pl.road;
            switch (z) {
                case Track.ICE: base = 0xFFBDE6FF; break;
                case Track.MUD: base = 0xFF5A4630; break;
                case Track.OIL: base = 0xFF14121C; break;
                case Track.ACID: base = 0xFF8BC34A; break;
                case Track.LAVA: base = 0xFFFF6A1A; break;
                case Track.BOOST: base = 0xFFFFD21A; break;
                case Track.RAMP: base = shade(pl.road, 1.5f); break;
                case Track.MAG: base = 0xFF6A3DB8; break;
                default: if ((i / 6) % 2 == 0) base = shade(base, 1.06f); break;
            }
            if (t.open[i] && z == Track.ASPH) base = shade(base, 0.9f);
            if (z == Track.RAMP) { // laterais da rampa
                poly(cv, shade(base, 0.55f), sx(lx0, ly0), sy(lx0, ly0, z0), sx(lx1, ly1), sy(lx1, ly1, z1), sx(lx1, ly1), sy(lx1, ly1, 0), sx(lx0, ly0), sy(lx0, ly0, 0));
                poly(cv, shade(base, 0.7f), sx(rx0, ry0), sy(rx0, ry0, z0), sx(rx1, ry1), sy(rx1, ry1, z1), sx(rx1, ry1), sy(rx1, ry1, 0), sx(rx0, ry0), sy(rx0, ry0, 0));
            }
            poly(cv, base, sx(lx0, ly0), sy(lx0, ly0, z0), sx(lx1, ly1), sy(lx1, ly1, z1), sx(rx1, ry1), sy(rx1, ry1, z1), sx(rx0, ry0), sy(rx0, ry0, z0));
            if (z == Track.BOOST || z == Track.MAG) { // chevrons
                float mx = (t.px[i] + t.px[j]) / 2, my = (t.py[i] + t.py[j]) / 2;
                int ch = z == Track.BOOST ? 0xFF8A5A00 : 0xFFD1B3FF;
                if (i % 2 == 0) poly(cv, ch, sx(mx - t.tx[i] * 1.4f + t.nx[i] * 4, my - t.ty[i] * 1.4f + t.ny[i] * 4), sy(mx, my, 0), sx(mx + t.tx[i] * 1.4f, my + t.ty[i] * 1.4f), sy(mx, my, 0), sx(mx - t.tx[i] * 1.4f - t.nx[i] * 4, my - t.ty[i] * 1.4f - t.ny[i] * 4), sy(mx, my, 0));
            }
            if (i % 6 < 3 && z != Track.RAMP) { // faixa central tracejada
                float mx = t.px[i], my = t.py[i], mx2 = t.px[j], my2 = t.py[j];
                poly(cv, 0x55FFFFFF, sx(mx + t.nx[i] * 0.25f, my + t.ny[i] * 0.25f), sy(mx, my, 0), sx(mx2 + t.nx[j] * 0.25f, my2 + t.ny[j] * 0.25f), sy(mx2, my2, 0), sx(mx2 - t.nx[j] * 0.25f, my2 - t.ny[j] * 0.25f), sy(mx2, my2, 0), sx(mx - t.nx[i] * 0.25f, my - t.ny[i] * 0.25f), sy(mx, my, 0));
            }
            // linha de largada/chegada
            if (i == 0) {
                for (int c = 0; c < 6; c++) {
                    float a0 = -hw + c * hw / 3f, a1 = a0 + hw / 3f;
                    float x0 = t.px[0] + t.nx[0] * a0, y0 = t.py[0] + t.ny[0] * a0, x1 = t.px[0] + t.nx[0] * a1, y1 = t.py[0] + t.ny[0] * a1;
                    float d = 1.5f;
                    poly(cv, c % 2 == 0 ? 0xFFFFFFFF : 0xFF111111, sx(x0, y0), sy(x0, y0, 0), sx(x1, y1), sy(x1, y1, 0), sx(x1 + t.tx[0] * d, y1 + t.ty[0] * d), sy(x1, y1, 0), sx(x0 + t.tx[0] * d, y0 + t.ty[0] * d), sy(x0, y0, 0));
                }
            }
        }
        // paredes
        for (int i = 0; i < n; i++) {
            int j = (i + 1) % n;
            float cx = sx(t.px[i], t.py[i]), cy = sy(t.px[i], t.py[i], 0);
            if (cx < -60 * dp - 20 * S || cx > W + 60 * dp + 20 * S || cy < -300 || cy > H + 300) continue;
            if (t.open[i]) continue;
            for (int side = -1; side <= 1; side += 2) {
                float hw = t.halfW * side;
                float x0 = t.px[i] + t.nx[i] * hw, y0 = t.py[i] + t.ny[i] * hw, x1 = t.px[j] + t.nx[j] * hw, y1 = t.py[j] + t.ny[j] * hw;
                float zz0 = t.zone[i] == Track.RAMP ? t.rampZ[i] : 0, zz1 = t.zone[j] == Track.RAMP ? t.rampZ[j] : zz0;
                int col = (i / 4) % 2 == 0 ? 0xFFB71C1C : 0xFFECEFF1;
                poly(cv, shade(col, side > 0 ? 0.85f : 1.0f), sx(x0, y0), sy(x0, y0, zz0 + 1.3f), sx(x1, y1), sy(x1, y1, zz1 + 1.3f), sx(x1, y1), sy(x1, y1, zz1), sx(x0, y0), sy(x0, y0, zz0));
            }
        }
        // pickups e hazards
        for (int i = 0; i < r.pickOn.length; i++) {
            if (!r.pickOn[i]) continue;
            int idx = t.pkIdx[i];
            float x = t.px[idx] + t.nx[idx] * t.pkOff[i], y = t.py[idx] + t.ny[idx] * t.pkOff[i];
            float cx = sx(x, y), cy = sy(x, y, 0.8f + (float) Math.sin(now * 3 + i) * 0.3f);
            int pt = t.pkType[i];
            p.setStyle(Paint.Style.FILL); p.setColor(0x44000000); cv.drawOval(new RectF(cx - 1.6f * S, sy(x, y, 0) - 0.5f * S, cx + 1.6f * S, sy(x, y, 0) + 0.5f * S), p);
            p.setColor(pt == 0 ? 0xFF66BB6A : pt == 1 ? 0xFFEF5350 : 0xFF29B6F6);
            cv.drawCircle(cx, cy - S, 1.3f * S, p);
            tp.setColor(0xFFFFFFFF); tp.setTextAlign(Paint.Align.CENTER); tp.setTextSize(1.7f * S);
            cv.drawText(pt == 0 ? "$" : pt == 1 ? "+" : "A", cx, cy - S + 0.6f * S, tp);
        }
        for (Race.Hazard h : r.hazards) {
            float cx = sx(h.x, h.y), cy = sy(h.x, h.y, 0);
            if (h.type == Race.H_MINE) {
                p.setStyle(Paint.Style.FILL); p.setColor(0xFF263238); cv.drawOval(new RectF(cx - 1.4f * S, cy - 0.7f * S, cx + 1.4f * S, cy + 0.7f * S), p);
                p.setColor(h.arm > 0 ? ((int) (now * 8) % 2 == 0 ? 0xFFFF1744 : 0xFF550000) : 0xFF880000);
                cv.drawCircle(cx, cy - 0.4f * S, 0.35f * S, p);
            } else {
                p.setStyle(Paint.Style.FILL);
                p.setColor(h.type == Race.H_OIL ? 0xCC0B0A10 : 0xAAFF6D00);
                float rr = h.r * S;
                cv.drawOval(new RectF(cx - rr * 0.87f, cy - rr * 0.5f, cx + rr * 0.87f, cy + rr * 0.5f), p);
                if (h.type == Race.H_NAPALM) { p.setColor(0xCCFFEB3B); cv.drawOval(new RectF(cx - rr * 0.5f, cy - rr * 0.3f - (float) Math.sin(now * 12) * 3, cx + rr * 0.5f, cy + rr * 0.2f), p); }
            }
        }
        // objetos ordenados por profundidade: props + carros
        List<Object> objs = new ArrayList<>();
        List<Float> depth = new ArrayList<>();
        for (float[] pr : props) {
            float cx = sx(pr[0], pr[1]), cy = sy(pr[0], pr[1], 0);
            if (cx < -80 || cx > W + 80 || cy < -200 || cy > H + 120) continue;
            objs.add(pr); depth.add(pr[0] + pr[1]);
        }
        for (Car c : r.cars) { if (!c.alive) continue; objs.add(c); depth.add((c.remote ? c.rx + c.ry : c.x + c.y)); }
        Integer[] ord = new Integer[objs.size()];
        for (int i = 0; i < ord.length; i++) ord[i] = i;
        java.util.Arrays.sort(ord, (a, b) -> Float.compare(depth.get(a), depth.get(b)));
        for (int oi : ord) {
            Object o = objs.get(oi);
            if (o instanceof float[]) drawProp(cv, (float[]) o, r.planet);
            else drawRaceCar(cv, r, (Car) o, now);
        }
        // projéteis
        for (Race.Proj q : r.projs) {
            float cx = sx(q.x, q.y), cy = sy(q.x, q.y, q.z);
            float ang = (float) Math.atan2(q.vy, q.vx);
            switch (q.type) {
                case Race.P_BULLET: p.setColor(0xFFFFF176); p.setStrokeWidth(0.35f * S); p.setStyle(Paint.Style.STROKE);
                    cv.drawLine(cx, cy, sx(q.x - (float) Math.cos(ang) * 3f, q.y - (float) Math.sin(ang) * 3f), sy(q.x - (float) Math.cos(ang) * 3f, q.y - (float) Math.sin(ang) * 3f, q.z), p); break;
                case Race.P_PLASMA: p.setStyle(Paint.Style.FILL); p.setColor(0x6600E5FF); cv.drawCircle(cx, cy, 1.1f * S, p); p.setColor(0xFFB2EBF2); cv.drawCircle(cx, cy, 0.5f * S, p); break;
                case Race.P_RAIL: p.setColor(0xFFE1F5FE); p.setStrokeWidth(0.5f * S); p.setStyle(Paint.Style.STROKE);
                    cv.drawLine(cx, cy, sx(q.x - (float) Math.cos(ang) * 22f, q.y - (float) Math.sin(ang) * 22f), sy(q.x - (float) Math.cos(ang) * 22f, q.y - (float) Math.sin(ang) * 22f, q.z), p); break;
                case Race.P_MISSILE: p.setStyle(Paint.Style.FILL); p.setColor(0xFFFF9800); cv.drawCircle(sx(q.x - (float) Math.cos(ang) * 1.5f, q.y - (float) Math.sin(ang) * 1.5f), sy(q.x, q.y, q.z), 0.8f * S, p);
                    p.setColor(0xFFECEFF1); cv.drawCircle(cx, cy, 0.7f * S, p);
                    if (rnd.nextInt(2) == 0) spark(q.x, q.y, q.z, 0xFFFFAB40, 0, 0, 0.35f, 0.7f); break;
                case Race.P_MORTAR: p.setStyle(Paint.Style.FILL); p.setColor(0x55000000); cv.drawCircle(cx, sy(q.x, q.y, 0), 0.8f * S, p); p.setColor(0xFF8D6E63); cv.drawCircle(cx, cy, 0.8f * S, p); break;
                default: break;
            }
        }
        // partículas
        p.setStyle(Paint.Style.FILL);
        for (Fx f : fx) {
            float a = Math.max(0f, f.life / f.max);
            if (f.ring) {
                float rr = f.ringR * (1f - a) * S * 1.3f + 4;
                p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(3 * dp); p.setColor((((int) (a * 255)) << 24) | 0x00FFC107);
                cv.drawOval(new RectF(sx(f.x, f.y) - rr, sy(f.x, f.y, 0) - rr * 0.57f, sx(f.x, f.y) + rr, sy(f.x, f.y, 0) + rr * 0.57f), p);
                p.setStyle(Paint.Style.FILL);
                continue;
            }
            p.setColor((((int) (a * 230)) << 24) | (f.color & 0xFFFFFF));
            cv.drawCircle(sx(f.x, f.y), sy(f.x, f.y, f.z), f.size * S * (0.4f + a * 0.6f), p);
        }
        // popups
        tp.setTextAlign(Paint.Align.CENTER); tp.setTextSize(15 * dp);
        for (Pop q : pops) {
            float a = Math.min(1f, q.life / 0.5f);
            float yy = sy(q.x, q.y, 3f + (1.4f - q.life) * 4f);
            tp.setColor(0xFF000000 | 0); tp.setAlpha((int) (a * 160)); cv.drawText(q.text, sx(q.x, q.y) + 2, yy + 2, tp);
            tp.setColor(q.color); tp.setAlpha((int) (a * 255)); cv.drawText(q.text, sx(q.x, q.y), yy, tp);
        }
        tp.setAlpha(255);
    }

    private void drawProp(Canvas cv, float[] pr, int planet) {
        int type = (int) pr[4];
        int col;
        switch (planet) {
            case 0: col = type == 0 ? 0xFF6D4C41 : type == 1 ? 0xFF546E7A : 0xFF8D6E63; break;
            case 1: col = type == 0 ? 0xFF212121 : type == 1 ? 0xFF3E2723 : 0xFF4E342E; break;
            case 2: col = type == 0 ? 0xFFE3F2FD : type == 1 ? 0xFF81D4FA : 0xFFB3E5FC; break;
            case 3: col = type == 0 ? 0xFF33691E : type == 1 ? 0xFF558B2F : 0xFF4E342E; break;
            case 4: col = type == 0 ? 0xFFBF6B3C : type == 1 ? 0xFFD98E5F : 0xFF8E4A2A; break;
            default: col = type == 0 ? 0xFF311B92 : type == 1 ? 0xFFAA00FF : 0xFF00E5FF; break;
        }
        float h = pr[3] * (type == 1 ? 1.6f : 1f);
        box(cv, pr[0], pr[1], 0, 0f, pr[2], pr[2], h, col, 1f);
        if (planet == 5 && type != 0) { p.setColor(0x88FFFFFF & col | 0x88000000); }
    }

    // ---------------------------------------------------------------- caixas e carros
    /** Caixa orientada. Desenha só as faces voltadas para a câmera (normal·(1,1) > 0). */
    void box(Canvas cv, float cx, float cy, float z0, float yaw, float len, float wid, float h, int color, float lightMul) {
        float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        float[] lx = {len / 2, len / 2, -len / 2, -len / 2}, ly = {wid / 2, -wid / 2, -wid / 2, wid / 2};
        float[] wx = new float[4], wy = new float[4];
        for (int i = 0; i < 4; i++) { wx[i] = cx + lx[i] * c - ly[i] * s; wy[i] = cy + lx[i] * s + ly[i] * c; }
        for (int i = 0; i < 4; i++) {
            int j = (i + 1) % 4;
            float ex = wy[j] - wy[i], ey = -(wx[j] - wx[i]); // normal externa (sentido anti-horário)
            ex = -ex; ey = -ey;
            // normal externa de aresta i->j em polígono horário/anti: calcula e verifica com o centro
            float mx = (wx[i] + wx[j]) / 2 - cx, my = (wy[i] + wy[j]) / 2 - cy;
            if (ex * mx + ey * my < 0) { ex = -ex; ey = -ey; }
            float l = (float) Math.hypot(ex, ey); ex /= l; ey /= l;
            if (ex + ey <= 0) continue;
            float lit = 0.55f + 0.45f * Math.max(0f, -ex * 0.5f + ey * 0.2f + 0.6f);
            poly(cv, shade(color, lit * 0.85f * lightMul), sx(wx[i], wy[i]), sy(wx[i], wy[i], z0), sx(wx[j], wy[j]), sy(wx[j], wy[j], z0),
                    sx(wx[j], wy[j]), sy(wx[j], wy[j], z0 + h), sx(wx[i], wy[i]), sy(wx[i], wy[i], z0 + h));
        }
        poly(cv, shade(color, 1.12f * lightMul), sx(wx[0], wy[0]), sy(wx[0], wy[0], z0 + h), sx(wx[1], wy[1]), sy(wx[1], wy[1], z0 + h),
                sx(wx[2], wy[2]), sy(wx[2], wy[2], z0 + h), sx(wx[3], wy[3]), sy(wx[3], wy[3], z0 + h));
    }

    private void drawRaceCar(Canvas cv, Race r, Car c, double now) {
        float x = c.remote ? c.rx : c.x, y = c.remote ? c.ry : c.y, z = c.remote ? c.rz : c.z, yaw = c.remote ? c.ryaw : c.yaw;
        // sombra
        float sx0 = sx(x, y), sy0 = sy(x, y, 0);
        p.setStyle(Paint.Style.FILL); p.setColor(0x55000000);
        float sh = 1f / (1f + Math.max(0, z) * 0.12f);
        cv.drawOval(new RectF(sx0 - 3.4f * S * sh, sy0 - 1.2f * S * sh, sx0 + 3.4f * S * sh, sy0 + 1.2f * S * sh), p);
        if (z < -1) return;
        drawCarModel(cv, x, y, Math.max(z, 0f), yaw, c.lo, c.color, now, c.invuln > 0 && ((int) (now * 12) % 2 == 0));
        // efeitos de estado
        float cx = sx(x, y), cy = sy(x, y, z + 1f);
        if (c.shieldT > 0) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.5f * dp); p.setColor(0xAA40C4FF); cv.drawOval(new RectF(cx - 4 * S, cy - 2.4f * S, cx + 4 * S, cy + 2.4f * S), p); }
        if (c.empT > 0) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2f * dp); p.setColor((int) (now * 20) % 2 == 0 ? 0xFF80D8FF : 0xFFFFFFFF); cv.drawCircle(cx + (float) Math.sin(now * 30) * 6, cy - S, 1.5f * S, p); }
        if (c.burnT > 0 && rnd.nextInt(2) == 0) spark(x, y, z + 1f, 0xFFFF7A1A, (rnd.nextFloat() - 0.5f) * 3, (rnd.nextFloat() - 0.5f) * 3, 0.5f, 0.7f);
        if (c.nitroT > 0 || c.boostT > 0) {
            float bx = x - (float) Math.cos(yaw) * 3f, by = y - (float) Math.sin(yaw) * 3f;
            spark(bx, by, z + 0.6f, 0xFF40C4FF, -c.vx * 0.1f, -c.vy * 0.1f, 0.3f, 0.9f);
            spark(bx, by, z + 0.6f, 0xFFFFFFFF, -c.vx * 0.1f, -c.vy * 0.1f, 0.2f, 0.5f);
        }
        if (c.grounded && c.speed() > 12f && c.lateralSlip > 5f) spark(x, y, 0.1f, 0xFFB0B0B0, 0, 0, 0.5f, 0.9f);
        if (c.hp < c.maxHp * 0.3f && rnd.nextInt(3) == 0) spark(x, y, z + 1.2f, 0xFF424242, (rnd.nextFloat() - 0.5f) * 2, (rnd.nextFloat() - 0.5f) * 2, 0.8f, 1.1f);
        // nome
        if (!c.local) { tp.setTextSize(9 * dp); tp.setTextAlign(Paint.Align.CENTER); tp.setColor(c.color); cv.drawText(c.name, cx, sy(x, y, z + 4.2f), tp); }
    }

    /** Modelo do carro em coordenadas de mundo (também usado na garagem). */
    void drawCarModel(Canvas cv, float x, float y, float z, float yaw, Loadout lo, int slotColor, double now, boolean blink) {
        Catalog.Chassis ch = lo.ch();
        float k = 0.85f + (ch.mass - 1000f) / 1400f * 0.5f;
        float len = 4.4f * k, wid = 2.3f * (ch.kind.equals("Pesado") || ch.kind.equals("Half-Track") || ch.kind.equals("Gunship") ? 1.15f : 1f) * (0.9f + 0.1f * k), hgt = 0.9f * k;
        int body = blink ? 0xFFFFFFFF : ch.color;
        if (ch.shape != Catalog.SH_CLASSIC) { drawRoadCar(cv, x, y, z, yaw, lo, ch, slotColor, now, body); return; }
        float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        float h0 = ch.hover ? 0.7f : 0.45f;
        if (ch.hover) { p.setStyle(Paint.Style.FILL); p.setColor(0x6640C4FF); float cx = sx(x, y), cy = sy(x, y, z + 0.1f); cv.drawOval(new RectF(cx - 2.2f * S, cy - 0.9f * S, cx + 2.2f * S, cy + 0.9f * S), p); }
        else {
            boolean tracks = ch.kind.equals("Half-Track");
            float wl = tracks ? len * 0.9f : 0.9f * k, ww = tracks ? 0.7f : 0.5f, wh = tracks ? 0.8f : 0.9f * (ch.kind.equals("Monster Buggy") ? 1.5f : 1f);
            for (int side = -1; side <= 1; side += 2) {
                float yo = side * (wid / 2f);
                if (tracks) box(cv, x + (-s) * yo, y + c * yo, z, yaw, wl, ww, wh, 0xFF263238, 1f);
                else for (int e = -1; e <= 1; e += 2) {
                    float xo = e * len * 0.32f;
                    box(cv, x + c * xo - s * yo, y + s * xo + c * yo, z, yaw, wl, ww, wh, 0xFF1C1C1C, 1f);
                }
            }
        }
        box(cv, x, y, z + h0, yaw, len, wid * 0.92f, hgt, body, 1f);
        // cabine
        box(cv, x - c * len * 0.08f, y - s * len * 0.08f, z + h0 + hgt, yaw, len * 0.42f, wid * 0.7f, hgt * 0.75f, shade(body, 0.8f), 1f);
        box(cv, x - c * len * 0.08f, y - s * len * 0.08f, z + h0 + hgt + hgt * 0.45f, yaw, len * 0.2f, wid * 0.62f, hgt * 0.28f, 0xFF90CAF9, 1f);
        // faixa da cor do jogador
        box(cv, x + c * len * 0.34f, y + s * len * 0.34f, z + h0 + hgt, yaw, len * 0.22f, wid * 0.9f, 0.14f, slotColor, 1f);
        // arma frontal
        int w0 = lo.weapon[0];
        float bl = w0 == 2 ? 2.6f : w0 == 1 ? 1.8f : 1.4f;
        for (int sd = -1; sd <= 1; sd += 2)
            box(cv, x + c * (len * 0.30f + bl * 0.3f) + (-s) * sd * wid * 0.22f, y + s * (len * 0.30f + bl * 0.3f) + c * sd * wid * 0.22f, z + h0 + hgt, yaw, bl, 0.28f, 0.28f, 0xFF455A64, 1f);
        // aerofólio
        if (lo.part[Catalog.AERO] >= 2) {
            box(cv, x - c * len * 0.5f, y - s * len * 0.5f, z + h0 + hgt * 0.9f, yaw, 0.7f, wid * 1.0f, 0.12f, shade(slotColor, 0.9f), 1f);
        }
    }


    // ---------------------------------------------------------------- carrocerias de rua (hatch, sedã, picape, SUV)
    private final float[] pwx = new float[4], pwy = new float[4];
    private static final float[] PLX = {1, 1, -1, -1}, PLY = {1, -1, -1, 1};

    /** Prisma orientado: base em z0, altura hF na frente (+x local) e hB atrás — permite tetos e para-brisas inclinados. */
    private void prism(Canvas cv, float x, float y, float z0, float yaw, float ox, float oy, float len, float wid,
                       float hF, float hB, int side, int top, float lm) {
        float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        float cx = x + c * ox - s * oy, cy = y + s * ox + c * oy;
        float[] th = {hF, hF, hB, hB};
        for (int i = 0; i < 4; i++) {
            float lx = PLX[i] * len / 2, ly = PLY[i] * wid / 2;
            pwx[i] = cx + lx * c - ly * s; pwy[i] = cy + lx * s + ly * c;
        }
        for (int i = 0; i < 4; i++) {
            int j = (i + 1) % 4;
            float ex = pwy[j] - pwy[i], ey = -(pwx[j] - pwx[i]);
            float mx = (pwx[i] + pwx[j]) / 2 - cx, my = (pwy[i] + pwy[j]) / 2 - cy;
            if (ex * mx + ey * my < 0) { ex = -ex; ey = -ey; }
            float l = (float) Math.hypot(ex, ey); if (l < 1e-6f) continue; ex /= l; ey /= l;
            if (ex + ey <= 0) continue;
            float lit = 0.55f + 0.45f * Math.max(0f, -ex * 0.5f + ey * 0.2f + 0.6f);
            poly(cv, shade(side, lit * 0.85f * lm), sx(pwx[i], pwy[i]), sy(pwx[i], pwy[i], z0), sx(pwx[j], pwy[j]), sy(pwx[j], pwy[j], z0),
                    sx(pwx[j], pwy[j]), sy(pwx[j], pwy[j], z0 + th[j]), sx(pwx[i], pwy[i]), sy(pwx[i], pwy[i], z0 + th[i]));
        }
        float slope = (hB - hF) / Math.max(0.01f, len);
        float tl = Math.max(0.7f, Math.min(1.35f, 1.12f + slope * (-c * 0.5f + s * 0.2f) * 0.5f));
        poly(cv, shade(top, tl * lm), sx(pwx[0], pwy[0]), sy(pwx[0], pwy[0], z0 + hF), sx(pwx[1], pwy[1]), sy(pwx[1], pwy[1], z0 + hF),
                sx(pwx[2], pwy[2]), sy(pwx[2], pwy[2], z0 + hB), sx(pwx[3], pwy[3]), sy(pwx[3], pwy[3], z0 + hB));
    }

    private void pbox(Canvas cv, float x, float y, float z0, float yaw, float ox, float oy, float len, float wid, float h, int color, float lm) {
        prism(cv, x, y, z0, yaw, ox, oy, len, wid, h, h, color, color, lm);
    }

    /** Faixa colada na superfície (altura zA em xa, zB em xb). */
    private void strip(Canvas cv, float x, float y, float yaw, float xa, float xb, float oy, float hw, float zA, float zB, int color) {
        float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        float[] lx = {xa, xb, xb, xa}, ly = {oy + hw, oy + hw, oy - hw, oy - hw}, lz = {zA, zB, zB, zA};
        poly(cv, color, sx(x + lx[0] * c - ly[0] * s, y + lx[0] * s + ly[0] * c), sy(x + lx[0] * c - ly[0] * s, y + lx[0] * s + ly[0] * c, lz[0]),
                sx(x + lx[1] * c - ly[1] * s, y + lx[1] * s + ly[1] * c), sy(x + lx[1] * c - ly[1] * s, y + lx[1] * s + ly[1] * c, lz[1]),
                sx(x + lx[2] * c - ly[2] * s, y + lx[2] * s + ly[2] * c), sy(x + lx[2] * c - ly[2] * s, y + lx[2] * s + ly[2] * c, lz[2]),
                sx(x + lx[3] * c - ly[3] * s, y + lx[3] * s + ly[3] * c), sy(x + lx[3] * c - ly[3] * s, y + lx[3] * s + ly[3] * c, lz[3]));
    }

    // perfis do teto: {posição x (fração do comprimento), altura acima da cintura}
    private static final float[][] GH_HATCH = {{-0.50f, 0.20f}, {-0.43f, 0.60f}, {-0.03f, 0.60f}, {0.14f, 0f}};
    private static final float[][] GH_SEDAN = {{-0.29f, 0f}, {-0.17f, 0.58f}, {0.03f, 0.58f}, {0.20f, 0f}};
    private static final float[][] GH_PICKUP = {{-0.07f, 0.62f}, {0.14f, 0.62f}, {0.28f, 0f}};
    private static final float[][] GH_SUV = {{-0.50f, 0.52f}, {-0.45f, 0.72f}, {0.02f, 0.72f}, {0.21f, 0f}};
    private static final int GLASS = 0xFF1E2F40;

    private void drawRoadCar(Canvas cv, float x, float y, float z, float yaw, Loadout lo, Catalog.Chassis ch, int slotColor, double now, int body) {
        final float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        final boolean frontNear = c + s > 0;
        final int fx = ch.fx;
        final boolean lift = (fx & Catalog.FX_LIFT) != 0, big = (fx & Catalog.FX_BIGTIRE) != 0;
        final float sc = 0.92f + (ch.mass - 1000f) / 1400f * 0.2f;
        float L, W, hb, hoodStart, hoodF; float[][] gh;
        switch (ch.shape) {
            case Catalog.SH_HATCH:  L = 3.9f; W = 2.05f; hb = 0.62f; hoodStart = 0.14f; hoodF = 0.82f; gh = GH_HATCH; break;
            case Catalog.SH_SEDAN:  L = 4.9f; W = 2.10f; hb = 0.66f; hoodStart = 0.20f; hoodF = 0.86f; gh = GH_SEDAN; break;
            case Catalog.SH_PICKUP: L = 5.3f; W = 2.25f; hb = 0.80f; hoodStart = 0.28f; hoodF = 0.88f; gh = GH_PICKUP; break;
            default:                L = 4.7f; W = 2.20f; hb = 0.80f; hoodStart = 0.21f; hoodF = 0.90f; gh = GH_SUV; break;
        }
        L *= sc; W *= 0.94f + 0.06f * sc;
        final float wh = big ? 1.45f : lift ? 1.15f : 0.9f, ww = big ? 0.75f : 0.55f;
        final float base = z + (big ? 0.85f : lift ? 0.62f : 0.40f);
        final float bw = W * 0.92f;
        final int dark = 0xFF1C1C1C;
        final int glassTop = 0xFF7FB2E5, rearGlassTop = 0xFF5C8DB5;
        final int roofCol = shade(body, 1.05f), sideGlass = GLASS, pillar = shade(body, 0.72f);
        final float nearSide = (c - s) >= 0 ? 1f : -1f;
        final boolean pickup = ch.shape == Catalog.SH_PICKUP;
        final float bedEnd = -0.08f; // início da cabine da picape
        float rt = 0; for (float[] g : gh) rt = Math.max(rt, g[1]);
        final float roofTop = base + hb + rt;
        final float hoodZ0 = base + hb, hoodZ1 = base + hb * hoodF;

        // sombra projetada pelo próprio chassi
        // 1) rodas do lado oposto à câmera
        wheels(cv, x, y, z, yaw, L, W, wh, ww, -nearSide, false);
        if ((fx & Catalog.FX_PLATES) != 0) plate(cv, x, y, base, yaw, L, bw, hb, -nearSide, body);
        // 2) acessórios da ponta distante
        if (!frontNear) frontParts(cv, x, y, base, yaw, L, W, hb, hoodF, fx, now, false);
        // 3) cintura: do fundo para perto da câmera
        int nseg = pickup ? 3 : 2;
        for (int k = 0; k < nseg; k++) {
            int i = frontNear ? k : nseg - 1 - k;
            if (pickup && i == 0) bed(cv, x, y, base, yaw, L, W, hb, bedEnd, body, fx, frontNear, nearSide);
            else {
                boolean hood = i == nseg - 1;
                float xa = (pickup ? (i == 1 ? bedEnd : hoodStart) : (i == 0 ? -0.5f : hoodStart)) * L;
                float xb = (hood ? 0.5f : (pickup ? hoodStart : hoodStart)) * L;
                if (pickup && i == 1) xb = hoodStart * L;
                if (!pickup && i == 0) xb = hoodStart * L;
                if (hood) {
                    prism(cv, x, y, base, yaw, (xa + xb) / 2, 0, xb - xa, bw * 0.97f, hb * hoodF, hb, body, shade(body, 1.04f), 1f);
                    strip(cv, x, y, yaw, xa, xb - 0.05f, 0, W * 0.15f, hoodZ0 + 0.01f, hoodZ1 + 0.01f, slotColor);
                    if ((fx & Catalog.FX_STRIPES) != 0) for (int sd = -1; sd <= 1; sd += 2)
                        strip(cv, x, y, yaw, xa, xb - 0.05f, sd * W * 0.30f, W * 0.04f, hoodZ0 + 0.01f, hoodZ1 + 0.01f, 0xFFF5F5F5);
                    barrels(cv, x, y, hoodZ0 * 0.5f + hoodZ1 * 0.5f, yaw, L, W, lo.weapon[0]);
                } else {
                    prism(cv, x, y, base, yaw, (xa + xb) / 2, 0, xb - xa, bw, hb, hb, body, shade(body, 1.04f), 1f);
                    if (!pickup || i == 1) {
                        float xs = Math.max(xa, -0.5f * L);
                        strip(cv, x, y, yaw, xs, xb, 0, W * 0.15f, base + hb + 0.01f, base + hb + 0.01f, slotColor);
                        if ((fx & Catalog.FX_STRIPES) != 0) for (int sd = -1; sd <= 1; sd += 2)
                            strip(cv, x, y, yaw, xs, xb, sd * W * 0.30f, W * 0.04f, base + hb + 0.01f, base + hb + 0.01f, 0xFFF5F5F5);
                    }
                }
            }
        }
        // 4) acessórios traseiros que ficam atrás da cabine (aerofólio, estepe)
        if (frontNear) rearParts(cv, x, y, base, yaw, L, W, hb, wh, fx, lo, slotColor, ch);
        // 5) cabine
        for (int k = 0; k < gh.length - 1; k++) {
            int i = frontNear ? k : gh.length - 2 - k;
            float[] pa = gh[i], pb = gh[i + 1];
            if (pa[1] <= 0f && pb[1] <= 0f) continue;
            float xa = pa[0] * L, xb = pb[0] * L;
            float hB = pa[1], hF = pb[1];
            boolean roof = Math.abs(hB - hF) < 0.001f;
            boolean wind = hF < hB;
            int side = roof ? sideGlass : pillar;
            int top = roof ? roofCol : wind ? glassTop : rearGlassTop;
            prism(cv, x, y, base + hb, yaw, (xa + xb) / 2, 0, xb - xa, W * 0.80f, hF, hB, side, top, 1f);
            if (roof) {
                strip(cv, x, y, yaw, xa + 0.05f, xb - 0.05f, 0, W * 0.15f, roofTop + 0.01f, roofTop + 0.01f, slotColor);
                if ((fx & Catalog.FX_STRIPES) != 0) for (int sd = -1; sd <= 1; sd += 2)
                    strip(cv, x, y, yaw, xa + 0.05f, xb - 0.05f, sd * W * 0.30f, W * 0.04f, roofTop + 0.01f, roofTop + 0.01f, 0xFFF5F5F5);
            }
        }
        // 6) acessórios do teto
        roofParts(cv, x, y, yaw, L, W, roofTop, gh, fx, now);
        if (!frontNear) rearParts(cv, x, y, base, yaw, L, W, hb, wh, fx, lo, slotColor, ch);
        // 7) rodas do lado da câmera e acessórios da ponta próxima
        if (frontNear) frontParts(cv, x, y, base, yaw, L, W, hb, hoodF, fx, now, true);
        wheels(cv, x, y, z, yaw, L, W, wh, ww, nearSide, true);
        if ((fx & Catalog.FX_PLATES) != 0) plate(cv, x, y, base, yaw, L, bw, hb, nearSide, body);
    }

    private void wheels(Canvas cv, float x, float y, float z, float yaw, float L, float W, float wh, float ww, float side, boolean near) {
        for (int e = -1; e <= 1; e += 2) {
            float ox = e * 0.31f * L, oy = side * (W / 2f - ww / 2f + 0.04f);
            pbox(cv, x, y, z, yaw, ox, oy, wh * 1.05f, ww, wh, 0xFF1C1C1C, 1f);
            if (near) pbox(cv, x, y, z + wh * 0.25f, yaw, ox, side * (W / 2f + 0.05f), wh * 0.5f, 0.05f, wh * 0.5f, 0xFFB0BEC5, 1f);
        }
    }

    private void plate(Canvas cv, float x, float y, float base, float yaw, float L, float bw, float hb, float side, int body) {
        pbox(cv, x, y, base + 0.08f, yaw, -0.02f * L, side * (bw / 2f + 0.07f), L * 0.60f, 0.14f, hb * 0.85f, 0xFF455A64, 1f);
        pbox(cv, x, y, base + hb * 0.55f, yaw, -0.02f * L, side * (bw / 2f + 0.12f), L * 0.52f, 0.06f, 0.10f, 0xFFFFB300, 1f);
    }

    /** Caçamba da picape. */
    private void bed(Canvas cv, float x, float y, float base, float yaw, float L, float W, float hb, float bedEnd, int body, int fx, boolean frontNear, float nearSide) {
        float xa = -0.5f * L, xb = bedEnd * L, bw = W * 0.92f, floor = hb * 0.55f, mid = (xa + xb) / 2f, len = xb - xa;
        int inner = shade(body, 0.55f);
        pbox(cv, x, y, base, yaw, mid, 0, len, bw, floor, inner, 1f);
        float wt = 0.16f;
        // tampa traseira: antes das laterais se a traseira está longe da câmera
        if (frontNear) pbox(cv, x, y, base, yaw, xa + wt / 2, 0, wt, bw, hb, body, 1f);
        pbox(cv, x, y, base, yaw, mid, -nearSide * (bw / 2f - wt / 2f), len, wt, hb, body, 1f);
        if ((fx & Catalog.FX_TOOLBOX) != 0) pbox(cv, x, y, base + floor, yaw, mid + 0.2f, 0, len * 0.45f, bw * 0.5f, 0.35f, 0xFF616161, 1f);
        else { pbox(cv, x, y, base + floor, yaw, mid + 0.3f, -0.3f, 0.5f, 0.5f, 0.5f, 0xFF6D4C41, 1f); pbox(cv, x, y, base + floor, yaw, mid - 0.4f, 0.35f, 0.55f, 0.45f, 0.4f, 0xFF4E342E, 1f); }
        pbox(cv, x, y, base, yaw, mid, nearSide * (bw / 2f - wt / 2f), len, wt, hb, body, 1f);
        if (!frontNear) pbox(cv, x, y, base, yaw, xa + wt / 2, 0, wt, bw, hb, body, 1f);
        // parede traseira da cabine
        pbox(cv, x, y, base, yaw, xb - 0.04f, 0, 0.08f, bw, hb, shade(body, 0.85f), 1f);
    }

    private void barrels(Canvas cv, float x, float y, float zTop, float yaw, float L, float W, int w0) {
        float bl = w0 == 2 ? 2.6f : w0 == 1 ? 1.8f : 1.4f;
        for (int sd = -1; sd <= 1; sd += 2)
            pbox(cv, x, y, zTop + 0.02f, yaw, L * 0.30f + bl * 0.3f, sd * W * 0.22f, bl, 0.28f, 0.28f, 0xFF455A64, 1f);
    }

    /** Faróis, grade e santantônio — ponta dianteira. near: desenhado depois do corpo (lado da câmera). */
    private void frontParts(Canvas cv, float x, float y, float base, float yaw, float L, float W, float hb, float hoodF, int fx, double now, boolean near) {
        float fz = base + hb * hoodF;
        if ((fx & Catalog.FX_BULLBAR) != 0) {
            pbox(cv, x, y, base + 0.05f, yaw, L * 0.5f + 0.2f, 0, 0.22f, W * 0.78f, hb * 0.85f, 0xFF37474F, 1f);
            pbox(cv, x, y, base + 0.05f, yaw, L * 0.5f + 0.2f, 0, 0.26f, W * 0.22f, hb * 0.85f + 0.18f, 0xFF263238, 1f);
        }
        if (near) {
            pbox(cv, x, y, base + hb * 0.15f, yaw, L * 0.5f - 0.03f, 0, 0.08f, W * 0.40f, hb * 0.5f, 0xFF212121, 1f);
            for (int sd = -1; sd <= 1; sd += 2)
                pbox(cv, x, y, base + hb * hoodF * 0.45f, yaw, L * 0.5f - 0.03f, sd * W * 0.33f, 0.09f, W * 0.20f, 0.22f, 0xFFFFF59D, 1.35f);
        }
    }

    private void rearParts(Canvas cv, float x, float y, float base, float yaw, float L, float W, float hb, float wh, int fx, Loadout lo, int slotColor, Catalog.Chassis ch) {
        boolean wing = (fx & Catalog.FX_SPOILER) != 0 || lo.part[Catalog.AERO] >= 2;
        if (wing) {
            float ox = -L * 0.5f + 0.18f, top = base + hb + 0.40f;
            for (int sd = -1; sd <= 1; sd += 2) pbox(cv, x, y, base + hb, yaw, ox, sd * W * 0.34f, 0.10f, 0.10f, 0.40f, 0xFF263238, 1f);
            pbox(cv, x, y, top, yaw, ox, 0, 0.62f, W * 0.98f, 0.10f, shade(slotColor, 0.9f), 1f);
        }
        if ((fx & Catalog.FX_SPARE) != 0)
            pbox(cv, x, y, base + 0.18f, yaw, -L * 0.5f - 0.22f, 0, 0.42f, 0.95f, wh * 0.85f, 0xFF212121, 1f);
        // lanternas (só aparecem se a traseira está voltada para a câmera)
        float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        if (c + s < 0) for (int sd = -1; sd <= 1; sd += 2)
            pbox(cv, x, y, base + hb * 0.45f, yaw, -L * 0.5f + 0.03f, sd * W * 0.34f, 0.09f, W * 0.22f, 0.20f, 0xFFE53935, 1.25f);
    }

    private void roofParts(Canvas cv, float x, float y, float yaw, float L, float W, float roofTop, float[][] gh, int fx, double now) {
        float rx0 = 0, rx1 = 0;
        for (int i = 0; i < gh.length - 1; i++) if (gh[i][1] > 0 && Math.abs(gh[i][1] - gh[i + 1][1]) < 0.001f) { rx0 = gh[i][0] * L; rx1 = gh[i + 1][0] * L; break; }
        float mid = (rx0 + rx1) / 2f, len = Math.abs(rx1 - rx0);
        if ((fx & Catalog.FX_RACK) != 0) {
            for (int sd = -1; sd <= 1; sd += 2) pbox(cv, x, y, roofTop, yaw, mid, sd * W * 0.26f, len * 0.9f, 0.08f, 0.14f, 0xFF263238, 1f);
            pbox(cv, x, y, roofTop + 0.10f, yaw, mid - len * 0.2f, 0, 0.1f, W * 0.62f, 0.07f, 0xFF263238, 1f);
            pbox(cv, x, y, roofTop + 0.10f, yaw, mid + len * 0.2f, 0, 0.1f, W * 0.62f, 0.07f, 0xFF263238, 1f);
        }
        if ((fx & Catalog.FX_LIGHTBAR) != 0) {
            pbox(cv, x, y, roofTop + 0.04f, yaw, mid + len * 0.30f, 0, 0.22f, W * 0.66f, 0.15f, 0xFFFFF59D, 1.3f);
        }
        if ((fx & Catalog.FX_SIREN) != 0) {
            boolean a = (int) (now * 7) % 2 == 0;
            pbox(cv, x, y, roofTop + 0.02f, yaw, mid, -W * 0.18f, 0.3f, W * 0.28f, 0.16f, a ? 0xFFFF1744 : 0xFF5C1020, a ? 1.4f : 1f);
            pbox(cv, x, y, roofTop + 0.02f, yaw, mid, W * 0.18f, 0.3f, W * 0.28f, 0.16f, a ? 0xFF1A2A5C : 0xFF2979FF, a ? 1f : 1.4f);
        }
        if ((fx & Catalog.FX_SNORKEL) != 0) {
            pbox(cv, x, y, roofTop - 0.9f, yaw, rx1 + 0.12f, W * 0.43f, 0.12f, 0.12f, 1.25f, 0xFF212121, 1f);
        }
    }

    // ---------------------------------------------------------------- HUD parcial: minimapa
    void drawMinimap(Canvas cv, Race r, float left, float top, float size) {
        prepare(r);
        p.setStyle(Paint.Style.FILL); p.setColor(0x88000000);
        cv.drawRoundRect(new RectF(left, top, left + size, top + size * 0.62f), 8 * dp, 8 * dp, p);
        float pad = 8 * dp, w = size - pad * 2;
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.5f * dp); p.setColor(0xFFB0BEC5);
        path.rewind();
        for (int i = 0; i < mini.length / 2; i++) {
            float x = left + pad + mini[i * 2] * w, y = top + pad + mini[i * 2 + 1] * w;
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
        }
        path.close(); cv.drawPath(path, p);
        p.setStyle(Paint.Style.FILL);
        for (Car c : r.cars) {
            if (!c.alive) continue;
            float x = c.remote ? c.rx : c.x, y = c.remote ? c.ry : c.y;
            float u = (x - y - miniMinX) * miniScale, v = ((x + y) * 0.57f - miniMinY) * miniScale;
            p.setColor(c.color); cv.drawCircle(left + pad + u * w, top + pad + v * w, (c.local ? 5 : 3.6f) * dp, p);
        }
    }
}
