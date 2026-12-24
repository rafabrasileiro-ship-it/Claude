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
    float baseS, zoom = 1f;   // S = baseS·zoom: a câmera se afasta perto do looping para enquadrar a fita inteira
    float camX, camY, camZ, shake, shakeX, shakeY;   // camZ: altura do ponto que a câmera acompanha (o carro não sai da tela em morros e saltos)
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final CarArt art = new CarArt(this);
    final Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Path path = new Path();
    float originX, originY;

    /** Pedaço de carro que voa na explosão (roda, motor ou lataria). */
    static final class Deb { float x, y, z, vx, vy, vz, rot, vrot, life, max, w, l, h; int type, color; }
    private final List<Deb> debris = new ArrayList<>();
    private int debrisBody = 0xFFD84315;
    static final class Fx { float x, y, z, vx, vy, vz, life, max, size; int color; boolean ring, buoy, brass, smoke; float ringR, rot, vrot; }
    static final class Pop { float x, y, life; String text; int color; }
    final List<Fx> fx = new ArrayList<>();
    final List<Pop> pops = new ArrayList<>();
    private final Random rnd = new Random();

    private Object[] oObj = new Object[0];
    private float[] oDep = new float[0];
    /** Fração do passo de física já decorrida (0..1), para interpolar a pose dos carros. */
    float alpha = 1f; float fxAcc; boolean emit = true; // partículas continuam a 60 por segundo, mesmo com o desenho a 120

    // decoração cacheada
    private Race decoFor;
    float[][] props; // x,y,w,h,type,color
    private float[] pools;   // x,y,r
    private float[] mini;    // minimapa normalizado
    private float miniMinX, miniMinY, miniScale;

    Renderer() { tp.setTypeface(android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)); }

    void resize(float w, float h, float dp) { W = w; H = h; this.dp = dp; S = baseS = h / 34f; zoom = 1f; }

    /** Falhas de desenho são registradas uma vez por tipo (o laço de desenho roda a 120 quadros por segundo). */
    private String lastFault;
    void fault(String where, Throwable e) {
        String key = where + ":" + e;
        if (key.equals(lastFault)) return;
        lastFault = key;
        try { android.util.Log.e("MetalRacing", "falha ao desenhar " + where, e); } catch (Throwable ignored) {}
    }

    /** Caixa da projeção: com box ligado, cada ponto projetado alarga [bx0,bx1]×[by0,by1] (só para medir a prévia do carro nos menus). */
    boolean box; float bx0, bx1, by0, by1;
    float sx(float x, float y) {
        float v = W / 2f + ((x - camX) - (y - camY)) * AX * S + shakeX;
        if (box) { if (v < bx0) bx0 = v; if (v > bx1) bx1 = v; }
        return v;
    }
    float sy(float x, float y, float z) {
        float v = H * 0.60f + ((x - camX) + (y - camY)) * AY * S - (z - camZ) * S * 0.95f + shakeY;
        if (box) { if (v < by0) by0 = v; if (v > by1) by1 = v; }
        return v;
    }

    // ---------------------------------------------------------------- efeitos
    void explosion(float x, float y, float r) {
        Fx f = newFx(); f.x = x; f.y = y; f.z = lastRace != null && (lastRace.track.tall() || lastRace.arena != null) ? lastRace.exZ : 0f; f.ring = true; f.max = f.life = 0.45f; f.ringR = r; f.color = 0xFFFFC107; fx.add(f);
        for (int i = 0; i < 18; i++) {
            Fx q = newFx(); q.x = x; q.y = y; q.z = 0.5f;
            float a = rnd.nextFloat() * 6.28f, s = 4 + rnd.nextFloat() * r * 1.6f;
            q.vx = (float) Math.cos(a) * s; q.vy = (float) Math.sin(a) * s; q.vz = 3 + rnd.nextFloat() * 9;
            q.max = q.life = 0.5f + rnd.nextFloat() * 0.5f; q.size = 0.5f + rnd.nextFloat() * 1.0f;
            q.color = rnd.nextBoolean() ? 0xFFFF7A1A : 0xFFFFE082; fx.add(q);
        }
        if (r >= 10.5f) spawnDebris(x, y);
        shake = Math.min(1f, shake + r / 14f);
    }

    /** Roda, motor e lataria voam para todos os lados, para fora da pista, e somem. */
    private void spawnDebris(float x, float y) {
        int body = debrisBody; float bd = 1e9f;
        if (lastRace != null) for (Car c : lastRace.cars) { float d = (float) Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; body = c.lo.ch().color; } }
        addWreck(x, y, body);
        for (int i = 0; i < 4; i++) addDeb(x, y, 0, body, 0.9f, 0.9f, 0.5f);            // rodas
        addDeb(x, y, 1, 0xFF607D8B, 1.2f, 1.4f, 0.9f);                                  // motor
        addDeb(x, y, 1, 0xFF37474F, 0.8f, 0.8f, 0.6f);                                  // câmbio
        for (int i = 0; i < 6; i++) addDeb(x, y, 2, body, 1.2f + rnd.nextFloat() * 1.2f, 0.9f + rnd.nextFloat() * 1.0f, 0.15f);   // lataria
        for (int i = 0; i < 3; i++) addDeb(x, y, 2, 0xFF455A64, 0.8f, 0.8f, 0.15f);     // chapas e ferragens
    }
    private void addDeb(float x, float y, int type, int color, float l, float w, float h) {
        if (debris.size() > 40) return;
        Deb d = new Deb(); float a = rnd.nextFloat() * 6.2832f, sp = 12f + rnd.nextFloat() * 22f;
        d.x = x; d.y = y; d.z = 0.8f; d.vx = (float) Math.cos(a) * sp; d.vy = (float) Math.sin(a) * sp; d.vz = 8f + rnd.nextFloat() * 14f;
        d.rot = rnd.nextFloat() * 6.28f; d.vrot = (rnd.nextFloat() - 0.5f) * 16f;
        d.type = type; d.color = type == 0 ? 0xFF1A1A1A : color; d.l = l * 1.6f; d.w = w * 1.6f; d.h = h * 1.6f; d.max = d.life = 2.2f + rnd.nextFloat() * 0.6f;
        debris.add(d);
    }
    /** Carcaça incendiada que fica no lugar do carro destruído, soltando fogo e fumaça. */
    static final class Wreck { float x, y, life, rot; int color; }
    private final List<Wreck> wrecks = new ArrayList<>();
    private void addWreck(float x, float y, int body) {
        if (wrecks.size() > 8) wrecks.remove(0);
        Wreck w = new Wreck(); w.x = x; w.y = y; w.life = 9f; w.rot = rnd.nextFloat() * 6.28f; w.color = body; wrecks.add(w);
    }
    private void updateWrecks(float dt) {
        for (int i = wrecks.size() - 1; i >= 0; i--) {
            Wreck w = wrecks.get(i);
            w.life -= dt; if (w.life <= 0) { wrecks.remove(i); continue; }
            if (!emit || fx.size() > 230) continue;
            float k = Math.min(1f, w.life / 2f);   // nos últimos 2 s o fogo vai apagando
            float ox = (rnd.nextFloat() - 0.5f) * 2.6f, oy = (rnd.nextFloat() - 0.5f) * 2.6f;
            if (rnd.nextFloat() < 0.7f * k) { Fx f = newFx(); f.buoy = true; f.x = w.x + ox; f.y = w.y + oy; f.z = 0.8f; f.vz = 3f + rnd.nextFloat() * 3f; f.max = f.life = 0.35f + rnd.nextFloat() * 0.3f; f.size = 0.9f + rnd.nextFloat() * 0.8f; f.color = rnd.nextBoolean() ? 0xFFFF6A00 : 0xFFFFD54F; fx.add(f); }
            if (rnd.nextFloat() < 0.5f) { Fx f = newFx(); f.buoy = true; f.x = w.x + ox; f.y = w.y + oy; f.z = 1.6f; f.vz = 3.5f + rnd.nextFloat() * 2f; f.vx = 1.2f + rnd.nextFloat(); f.vy = -0.8f; f.max = f.life = 1.6f + rnd.nextFloat() * 1.2f; f.size = 1.1f + rnd.nextFloat() * 0.9f; f.color = rnd.nextBoolean() ? 0xFF2B2B2B : 0xFF4A4A4A; fx.add(f); }
        }
    }
    private void drawWrecks(Canvas cv) {
        for (int i = 0; i < wrecks.size(); i++) {
            Wreck w = wrecks.get(i);
            float cx = sx(w.x, w.y), cy = sy(w.x, w.y, 0);
            if (cx < -30 * S || cx > W + 30 * S || cy < -30 * S || cy > H + 30 * S) continue;
            p.setStyle(Paint.Style.FILL); p.setColor(0x66000000); oval(cv, cx - 3.2f * S, cy - 1.3f * S, cx + 3.2f * S, cy + 1.3f * S);
            box(cv, w.x, w.y, 0.3f, w.rot, 4.6f, 2.7f, 0.9f, 0xFF1C1C1C, 1f);                  // chassi carbonizado
            box(cv, w.x - 0.4f, w.y + 0.2f, 1.2f, w.rot + 0.3f, 2.3f, 2.0f, 0.7f, shade(w.color, 0.25f), 1f);   // cabine retorcida
            float pul = 0.5f + 0.5f * (float) Math.sin(texT * 14 + w.rot * 5);
            p.setColor(((int) (70 + 60 * pul) << 24) | 0xFF6A00); oval(cv, cx - 2.6f * S, cy - 1.2f * S, cx + 2.6f * S, cy + 1.2f * S);   // brasa
        }
    }
    private Race lastRace;
    private void updateDebris(float dt) {
        for (int i = debris.size() - 1; i >= 0; i--) {
            Deb d = debris.get(i);
            d.life -= dt; if (d.life <= 0) { debris.remove(i); continue; }
            d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.vz -= 24f * dt; d.rot += d.vrot * dt;
            if (d.z < 0f) { d.z = 0f; d.vz *= -0.35f; d.vx *= 0.7f; d.vy *= 0.7f; d.vrot *= 0.7f; if (d.type == 0 && Math.abs(d.vz) > 1f) { d.vx *= 1.1f; d.vy *= 1.1f; } }
        }
    }
    private void drawDebris(Canvas cv) {
        for (int i = 0; i < debris.size(); i++) {
            Deb d = debris.get(i);
            float a = Math.min(1f, d.life / 0.5f);   // some no último meio segundo
            float cx = sx(d.x, d.y), cy = sy(d.x, d.y, 0);
            if (cx < -20 * S || cx > W + 20 * S || cy < -20 * S || cy > H + 20 * S) continue;
            p.setStyle(Paint.Style.FILL); p.setColor(((int) (0x55 * a) << 24)); oval(cv, cx - d.l * 0.6f * S, cy - d.l * 0.25f * S, cx + d.l * 0.6f * S, cy + d.l * 0.25f * S);
            if (a < 1f) { cv.saveLayerAlpha(cx - 4 * S, cy - 8 * S, cx + 4 * S, cy + 4 * S, (int) (255 * a)); }
            box(cv, d.x, d.y, d.z, d.rot, d.l, d.w, d.h, d.color, 1f);
            if (d.type == 0) box(cv, d.x, d.y, d.z + d.h, d.rot, d.l * 0.4f, d.w * 0.4f, 0.05f, 0xFFB0BEC5, 1f);
            if (a < 1f) cv.restore();
        }
    }

    /** Partículas reaproveitadas: evita criar objetos a cada faísca. */
    private final List<Fx> fxPool = new ArrayList<>();
    private Fx newFx() {
        if (fxPool.isEmpty()) return new Fx();
        Fx f = fxPool.remove(fxPool.size() - 1);
        f.z = f.vx = f.vy = f.vz = f.size = f.ringR = 0; f.ring = false; f.buoy = false; f.brass = false; f.smoke = false; f.rot = f.vrot = 0;
        return f;
    }

    /** Estojo de latão: cilindro minúsculo que sai pelo lado da arma, gira no ar, quica e fica no chão por um instante. */
    void casing(float x, float y, float z, float vx, float vy, boolean big) {
        if (fx.size() > 300) return;
        Fx q = newFx(); q.brass = true; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = 3f + rnd.nextFloat() * 3f;
        q.rot = rnd.nextFloat() * 6.28f; q.vrot = (rnd.nextBoolean() ? 1 : -1) * (10f + rnd.nextFloat() * 14f);
        q.max = q.life = 1.1f + rnd.nextFloat() * 0.5f; q.size = big ? 1.25f : 1f; q.color = 0xFFD7A93A; fx.add(q);
    }

    void clearFx() { fxPool.addAll(fx); fx.clear(); pops.clear(); debris.clear(); wrecks.clear(); }

    void popup(float x, float y, String t, int c) { Pop q = new Pop(); q.x = x; q.y = y; q.text = t; q.color = c; q.life = 1.4f; pops.add(q); if (pops.size() > 12) pops.remove(0); }

    void spark(float x, float y, float z, int color, float vx, float vy, float life, float size) {
        if (fx.size() > 400) return;
        Fx q = newFx(); q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = 1.5f + rnd.nextFloat() * 2; q.max = q.life = life; q.size = size; q.color = color; fx.add(q);
    }

    private void updateFx(float dt) {
        for (int i = fx.size() - 1; i >= 0; i--) {
            Fx f = fx.get(i);
            f.life -= dt; if (f.life <= 0) { int last = fx.size() - 1; fx.set(i, fx.get(last)); fx.remove(last); fxPool.add(f); continue; }
            f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
            if (f.smoke) {   // fumaça: sobe e desacelera, com redemoinhos suaves e uma leve deriva de vento
                f.vx *= 1f - 1.4f * dt; f.vy *= 1f - 1.4f * dt; f.vz += (0.9f - f.vz) * Math.min(1f, 1.6f * dt) - 14f * dt;
                float sw = (float) Math.sin(f.rot + f.life * 4.2f) * 2.2f * dt, cw = (float) Math.cos(f.rot * 1.7f + f.life * 3.1f) * 2.2f * dt;
                f.vx += sw + 0.6f * dt; f.vy += cw;
                continue;
            }
            if (f.buoy) { f.vx *= 1f - 0.6f * dt; f.vy *= 1f - 0.6f * dt; continue; }   // fogo e fumaça: sobem sem cair
            f.vz -= 14f * dt;
            if (f.brass) { f.rot += f.vrot * dt; if (f.z <= 0.02f && f.vz < 0) { f.z = 0.02f; f.vz *= -0.4f; f.vx *= 0.5f; f.vy *= 0.5f; f.vrot *= 0.5f; } continue; }
            if (f.z < 0) { f.z = 0; f.vz *= -0.3f; }
        }
        for (int i = pops.size() - 1; i >= 0; i--) { Pop q = pops.get(i); q.life -= dt; q.y -= 0f; if (q.life <= 0) pops.remove(i); }
        shake = Math.max(0f, shake - dt * 2.2f);
    }

    // ---------------------------------------------------------------- cenário
    void prepare(Race r) {
        if (decoFor == r) return;
        decoFor = r;
        Track t = r.track; Random q = new Random(r.planet * 17L + 3);
        buildGuard(t);
        List<float[]> pr = new ArrayList<>();
        // pedras, blocos e tocos pequenos nas margens (nenhum pode cobrir a pista, os muros ou os carros)
        for (int tries = 0, got = 0; tries < 900 && got < 150; tries++) {
            int k = q.nextInt(t.n);
            float off = (t.halfW + 6f + q.nextFloat() * 70f) * (q.nextBoolean() ? 1 : -1);
            float x = t.px[k] + t.nx[k] * off, y = t.py[k] + t.ny[k] * off;
            boolean ok = true;
            for (int j = 0; j < t.n && ok; j += 2) if (Math.hypot(x - t.px[j], y - t.py[j]) < t.halfW + 5f) ok = false;
            if (!ok) continue;
            float[] it = new float[]{x, y, 1.5f + q.nextFloat() * 3f, 1.5f + q.nextFloat() * 6f, q.nextInt(3), q.nextFloat()};
            if (occludesTrack(x, y, it[2] * 0.8f, it[3] * (it[4] == 1 ? 1.6f : 1f))) continue;
            pr.add(it); got++;
        }
        // cenário de fundo do planeta: grandes marcos que ficam ATRÁS ou AO LADO da pista na tela (nunca à frente dela)
        for (int tries = 0, got = 0; tries < 1500 && got < 110; tries++) {
            int k = q.nextInt(t.n);
            float w = 7f + q.nextFloat() * 8f;
            float off = (t.halfW + 6f + w * 0.9f + q.nextFloat() * 55f) * (q.nextBoolean() ? 1 : -1);
            float x = t.px[k] + t.nx[k] * off, y = t.py[k] + t.ny[k] * off;
            boolean ok = true;
            for (int j = 0; j < t.n && ok; j += 2) if (Math.hypot(x - t.px[j], y - t.py[j]) < t.halfW + 4f + w * 0.9f) ok = false;
            if (!ok) continue;
            float[] it = new float[]{x, y, w, 12f + q.nextFloat() * 22f, 10 + q.nextInt(3), q.nextFloat()};
            if (occludesTrack(x, y, sceneryR(r.planet, (int) it[4] - 10, w), sceneryH(r.planet, (int) it[4] - 10, w, it[3]))) continue;
            pr.add(it); got++;
        }
        // placas das curvas de 180°: aviso antes da entrada e setas ao longo do lado externo do arco
        for (int h = 0; h < t.hpStart.length; h++) {
            float side = -t.hpDir[h];                       // lado externo: oposto ao centro da curva
            for (int back : new int[]{26, 12}) {            // ≈ 78 m e 36 m antes
                int k = t.wrap(t.hpStart[h] - back);
                addSign(pr, t, k, side * (t.halfW + 3.5f), back > 20 ? 10 : 11, t.hpDir[h]);
            }
            for (int k = t.hpStart[h] + 2; k <= t.hpEnd[h] - 1; k += 7) addSign(pr, t, k, side * (t.halfW + 3.5f), 12, t.hpDir[h]);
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
            float u = miniU(t, t.px[i], t.py[i]), v = miniV(t, t.px[i], t.py[i], t.rampZ[i]);
            mnx = Math.min(mnx, u); mxx = Math.max(mxx, u); mny = Math.min(mny, v); mxy = Math.max(mxy, v);
        }
        miniMinX = mnx; miniMinY = mny; miniScale = 1f / Math.max(mxx - mnx, mxy - mny);
        int m = t.n / 4;
        mini = new float[m * 2];
        for (int i = 0; i < m; i++) {
            float u = miniU(t, t.px[i * 4], t.py[i * 4]), v = miniV(t, t.px[i * 4], t.py[i * 4], t.rampZ[i * 4]);
            mini[i * 2] = (u - mnx) * miniScale; mini[i * 2 + 1] = (v - mny) * miniScale;
        }
    }

    /** Minimapa: vista isométrica da planta; na pista de dois níveis (retas sobrepostas) a planta é a própria reta e a altura separa as duas, como um oval. */
    private static float miniU(Track t, float x, float y) { return t.kind == 3 ? x : x - y; }
    private static float miniV(Track t, float x, float y, float z) { return t.kind == 3 ? -z * 9f : (x + y) * 0.57f; }

    // ---- visibilidade da pista: o cenário nunca pode ficar entre a câmera e a pista
    private float[] guard = new float[0];   // pares (u, v) em coordenadas de tela unitárias (S = 1) ao longo da pista, dos muros e das estruturas altas
    private int guardN;
    static final float GU = 3.6f, GV_UP = 4.8f, GV_DN = 1.4f;   // meia-largura e alcance vertical (carro/muro/trilho) de cada ponto protegido

    private void guardAdd(float x, float y, float z) {
        if (guardN * 2 + 2 > guard.length) guard = java.util.Arrays.copyOf(guard, Math.max(1024, guard.length * 2));
        guard[guardN * 2] = (x - y) * AX; guard[guardN * 2 + 1] = (x + y) * AY - z * 0.95f; guardN++;
    }

    private float[] gGround = new float[0];   // só a superfície da pista e os muros (z = 0 e z da rampa): usado para as placas
    private int gGroundN;

    private void buildGuard(Track t) {
        guardN = 0; gGroundN = 0;
        float hw = t.halfW + 2.5f;
        if (t.kind == 3) {   // as fitas das transições (de z = -30 até 8) também não podem ficar atrás do cenário
            float[] f = new float[12];
            for (int b = 0; b < 2; b++) for (float q = 0f; q <= Track.TL_Q + 0.01f; q += 3f) for (float d = -hw; d <= hw + 0.01f; d += 6f) {
                Track.tlFrame(b == 1, q, d, f);
                guardAdd(f[0], f[1], f[2]);
            }
        }
        for (int i = 0; i < t.n; i++) {
            if (t.kind == 3 && t.sec[i] != Track.TL_U && t.sec[i] != Track.TL_D) continue;
            boolean hi = t.zone[i] == Track.RAMP || t.zone[i] == Track.HILL;
            float z0 = hi ? t.rampZ[i] : 0f;
            boolean struct = t.kind != 3 && t.inLoopZone(i);
            for (float d = -hw; d <= hw + 0.01f; d += 3f) {
                float x = t.px[i] + t.nx[i] * d, y = t.py[i] + t.ny[i] * d;
                guardAdd(x, y, z0);
                if (gGroundN * 2 + 2 > gGround.length) gGround = java.util.Arrays.copyOf(gGround, Math.max(1024, gGround.length * 2));
                gGround[gGroundN * 2] = (x - y) * AX; gGround[gGroundN * 2 + 1] = (x + y) * AY - z0 * 0.95f; gGroundN++;
                if (struct) for (float z = 4f; z <= 18f; z += 4f) guardAdd(x, y, z);   // looping e parafuso: a fita sobe até ~16 m
            }
        }
    }

    /** O volume (raio r no chão, altura h) cobriria, na tela, alguma parte da pista? */
    boolean occludesTrack(float x, float y, float rad, float h) {
        float uc = (x - y) * AX, vc = (x + y) * AY, ru = 1.732f * rad + GU, top = vc - rad - 0.95f * h, bot = vc + rad;
        for (int i = 0; i < guardN; i++) {
            float du = guard[i * 2] - uc; if (du > ru || du < -ru) continue;
            float vq = guard[i * 2 + 1];
            if (top < vq + GV_DN && bot > vq - GV_UP) return true;
        }
        return false;
    }

    /** A placa (quadro em pé, g = {x,y,tx,ty,tipo,sentido,nx,ny}) taparia a superfície da pista na tela? */
    boolean signOccludes(float[] g) {
        boolean warn = g[4] < 12;
        float hw = (warn ? 2.3f : 2.0f) + 0.35f, zb = 1.85f, zt = 2.2f + (warn ? 4.4f : 2.6f) + 0.35f;
        float u1 = (g[0] + g[6] * hw - (g[1] + g[7] * hw)) * AX, u2 = (g[0] - g[6] * hw - (g[1] - g[7] * hw)) * AX;
        float k1 = (g[0] + g[6] * hw + g[1] + g[7] * hw) * AY, k2 = (g[0] - g[6] * hw + g[1] - g[7] * hw) * AY;
        float umin = Math.min(u1, u2), umax = Math.max(u1, u2);
        float vmin = Math.min(k1, k2) - zt * 0.95f, vmax = Math.max(k1, k2) - zb * 0.95f;
        for (int i = 0; i < gGroundN; i++) {
            float u = gGround[i * 2]; if (u < umin - 2.7f || u > umax + 2.7f) continue;
            float v = gGround[i * 2 + 1];
            if (vmin < v + 1.4f && vmax > v - 1.4f) return true;
        }
        return false;
    }

    static float sceneryR(int planet, int k, float w) { return planet == 1 || planet == 2 ? w * 1.9f : planet == 5 && k != 0 ? w * 1.6f : w * 1.3f + 1.5f; }

    static float sceneryH(int planet, int k, float w, float h) {
        switch (planet) {
            case 0: return k == 0 ? h * 1.3f + 1.6f : h * 0.45f + 3.4f;
            case 1: return h * 1.1f + 1.5f;
            case 2: return h * 1.3f;
            case 3: return Math.max(h * 0.7f, h * 0.55f + w * 0.5f);
            case 4: return k == 2 ? h * 0.5f : h * 0.84f;
            default: return k == 0 ? h * 1.4f + 4.1f : h * 0.72f + 0.5f;
        }
    }

    /** Placa em pé ao lado da pista, de frente para quem vem pela pista. {x,y,tx,ty,tipo,sentido,_,_}; tipo 10 = aviso 180°, 11 = aviso 180° (próxima), 12 = seta. */
    private void addSign(List<float[]> pr, Track t, int k, float off, int kind, int dir) {
        int i = t.wrap(k);
        float sg = Math.signum(off), a = Math.abs(off);
        // lado externo da curva se não tapar a pista; senão o lado oposto, ou mais afastada
        for (float o : new float[]{sg * a, -sg * a, sg * (a + 6f), -sg * (a + 6f), sg * (a + 12f), -sg * (a + 12f)}) {
            float[] g = {t.px[i] + t.nx[i] * o, t.py[i] + t.ny[i] * o, t.tx[i], t.ty[i], kind, dir, t.nx[i], t.ny[i]};
            if (signOccludes(g)) continue;
            pr.add(g); return;
        }
    }

    static int shade(int c, float f) {
        int r = Math.min(255, (int) (((c >> 16) & 255) * f)), g = Math.min(255, (int) (((c >> 8) & 255) * f)), b = Math.min(255, (int) ((c & 255) * f));
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }

    /** Triângulo e quadrilátero sem alocar (o varargs criaria um float[] a cada chamada). */
    void poly(Canvas cv, int color, float x0, float y0, float x1, float y1, float x2, float y2) {
        path.rewind(); path.moveTo(x0, y0); path.lineTo(x1, y1); path.lineTo(x2, y2);
        path.close(); p.setStyle(Paint.Style.FILL); p.setColor(color); cv.drawPath(path, p);
    }

    void poly(Canvas cv, int color, float x0, float y0, float x1, float y1, float x2, float y2, float x3, float y3) {
        path.rewind(); path.moveTo(x0, y0); path.lineTo(x1, y1); path.lineTo(x2, y2); path.lineTo(x3, y3);
        path.close(); p.setStyle(Paint.Style.FILL); p.setColor(color); cv.drawPath(path, p);
    }


    // ---------------------------------------------------------------- texturas (tiles 64x64 em sombreamento translúcido, projetados no plano do chão)
    static final int T_GROUND = 0, T_ASPH = 1, T_ICE = 2, T_MUD = 3, T_LAVA = 4, T_METAL = 5, T_WALL = 6, T_ACID = 7, T_SHEEN = 8, T_MACRO = 9, T_PAINT = 10, T_ROCK = 11;
    private final android.graphics.Shader[] texSh = new android.graphics.Shader[12];
    private final android.graphics.Matrix texM = new android.graphics.Matrix();
    private final float[] texV = new float[9];
    private final Paint texP = new Paint(Paint.ANTI_ALIAS_FLAG);
    private static final float TEX_WS = 0.2f;   // metros de mundo por pixel do tile

    private static void dot(int[] a, int x, int y, int r, int col) {
        for (int dy = -r; dy <= r; dy++) for (int dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy > r * r + r) continue;
            a[(((y + dy) & 63) << 6) + ((x + dx) & 63)] = col;
        }
    }
    private static void seg(int[] a, int x0, int y0, int x1, int y1, int col) {
        int n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); if (n == 0) n = 1;
        for (int i = 0; i <= n; i++) a[(((y0 + (y1 - y0) * i / n) & 63) << 6) + ((x0 + (x1 - x0) * i / n) & 63)] = col;
    }
    private static int[] genTile(int kind) {
        int[] a = new int[4096]; Random q = new Random(1000 + kind * 77L);
        switch (kind) {
            case T_GROUND:
                for (int i = 0; i < 150; i++) dot(a, q.nextInt(64), q.nextInt(64), q.nextInt(4) == 0 ? 2 : 1, q.nextBoolean() ? 0x30000000 : 0x1EFFFFFF);
                for (int i = 0; i < 10; i++) dot(a, q.nextInt(64), q.nextInt(64), 4, 0x16000000);
                break;
            case T_ASPH:   // asfalto: manchas de tom, brita fina, pedras maiores, trincas ramificadas e junta de piche
                for (int i = 0; i < 7; i++) dot(a, q.nextInt(64), q.nextInt(64), 9 + q.nextInt(5), q.nextBoolean() ? 0x14000000 : 0x10FFFFFF);
                for (int i = 0; i < 520; i++) { int v = q.nextInt(4); dot(a, q.nextInt(64), q.nextInt(64), 0, v == 0 ? 0x44000000 : v == 1 ? 0x30FFFFFF : v == 2 ? 0x26B0B0B0 : 0x38202020); }
                for (int i = 0; i < 34; i++) { int x = q.nextInt(64), y = q.nextInt(64); dot(a, x, y, 1, 0x3CC8C8C8); dot(a, x + 1, y + 1, 0, 0x50000000); }
                for (int k = 0; k < 2; k++) { int x = q.nextInt(64), y = q.nextInt(64); for (int i = 0; i < 9; i++) { int nx = x + q.nextInt(9) - 4, ny = y + q.nextInt(9) - 4; seg(a, x, y, nx, ny, 0x50000000); if (q.nextInt(5) == 0) seg(a, nx, ny, nx + q.nextInt(7) - 3, ny + q.nextInt(7) - 3, 0x3C000000); x = nx; y = ny; } }
                seg(a, 0, 40, 63, 40, 0x44000000); seg(a, 0, 41, 63, 41, 0x22FFFFFF);
                break;
            case T_ICE:
                for (int i = 0; i < 40; i++) { int x = q.nextInt(64), y = q.nextInt(64); seg(a, x, y, x + q.nextInt(15) - 7, y + q.nextInt(9) - 4, q.nextBoolean() ? 0x90FFFFFF : 0x502196F3); }
                for (int i = 0; i < 40; i++) dot(a, q.nextInt(64), q.nextInt(64), 0, 0x80FFFFFF);
                break;
            case T_MUD:
                for (int i = 0; i < 26; i++) dot(a, q.nextInt(64), q.nextInt(64), 1 + q.nextInt(3), 0x55000000);
                for (int i = 0; i < 90; i++) dot(a, q.nextInt(64), q.nextInt(64), 0, 0x40FFD6A0);
                break;
            case T_LAVA:
                for (int k = 0; k < 8; k++) { int x = q.nextInt(64), y = q.nextInt(64); for (int i = 0; i < 7; i++) { int nx = x + q.nextInt(11) - 5, ny = y + q.nextInt(11) - 5; seg(a, x, y, nx, ny, 0xA0FFEE58); x = nx; y = ny; } }
                for (int i = 0; i < 16; i++) dot(a, q.nextInt(64), q.nextInt(64), 2, 0x50300000);
                break;
            case T_ACID:
                for (int i = 0; i < 14; i++) { int cx = q.nextInt(64), cy = q.nextInt(64), r = 2 + q.nextInt(3); for (int t = 0; t < 16; t++) { double an = t * Math.PI / 8; dot(a, cx + (int) Math.round(Math.cos(an) * r), cy + (int) Math.round(Math.sin(an) * r), 0, 0x90E8FFB0); } }
                for (int i = 0; i < 60; i++) dot(a, q.nextInt(64), q.nextInt(64), 0, 0x40003000);
                break;
            case T_METAL:
                for (int y = 0; y < 64; y++) { int c = q.nextInt(3) == 0 ? 0x30FFFFFF : q.nextInt(3) == 0 ? 0x30000000 : 0; if (c != 0) seg(a, 0, y, 63, y, c); }
                for (int y = 0; y < 64; y += 32) for (int x = 0; x < 64; x += 32) { dot(a, x + 4, y + 4, 1, 0x80000000); dot(a, x + 28, y + 4, 1, 0x80000000); dot(a, x + 4, y + 28, 1, 0x80000000); dot(a, x + 28, y + 28, 1, 0x80000000); }
                for (int x = 0; x < 64; x += 32) seg(a, x, 0, x, 63, 0x60000000);
                for (int y = 0; y < 64; y += 32) seg(a, 0, y, 63, y, 0x60000000);
                break;
            case T_SHEEN:   // faixas diagonais de brilho (reflexo da luz) + pontos de brilho
                for (int y = 0; y < 64; y++) for (int x = 0; x < 64; x++) {
                    float f = (x + y) % 64, d1 = Math.abs(f - 20f) / 11f, d2 = Math.abs(f - 47f) / 4f;
                    float v = Math.max(0f, 1f - d1); v = v * v * 0.55f + Math.max(0f, 1f - d2) * 0.35f;
                    if (v > 0.01f) a[(y << 6) + x] = ((int) (v * 230) << 24) | 0xFFFFFF;
                }
                break;
            case T_MACRO:   // detalhe em escala maior: manchas, remendos, rachaduras longas e juntas (aparece só em ampliação)
                for (int i = 0; i < 9; i++) dot(a, q.nextInt(64), q.nextInt(64), 7 + q.nextInt(6), q.nextBoolean() ? 0x12000000 : 0x0EFFFFFF);
                for (int k = 0; k < 4; k++) { int x = q.nextInt(64), y = q.nextInt(64); for (int i = 0; i < 14; i++) { int nx = x + q.nextInt(9) - 3, ny = y + q.nextInt(9) - 4; seg(a, x, y, nx, ny, 0x42000000); if (q.nextInt(4) == 0) seg(a, nx, ny, nx + q.nextInt(9) - 4, ny + q.nextInt(9) - 4, 0x2C000000); x = nx; y = ny; } }
                for (int i = 0; i < 3; i++) { int x = q.nextInt(48), y = q.nextInt(48), w = 8 + q.nextInt(12), h = 8 + q.nextInt(10); seg(a, x, y, x + w, y, 0x38000000); seg(a, x, y + h, x + w, y + h, 0x38000000); seg(a, x, y, x, y + h, 0x38000000); seg(a, x + w, y, x + w, y + h, 0x38000000); }
                for (int i = 0; i < 30; i++) { int x = q.nextInt(64), y = q.nextInt(64); dot(a, x, y, 1, 0x30000000); dot(a, x - 1, y - 1, 0, 0x40FFFFFF); }
                break;
            case T_PAINT:   // pintura de lataria: grão fino, riscos, lascas com ferrugem e poeira
                for (int i = 0; i < 230; i++) dot(a, q.nextInt(64), q.nextInt(64), 0, q.nextInt(3) == 0 ? 0x22FFFFFF : 0x1C000000);
                for (int i = 0; i < 12; i++) { int x = q.nextInt(64), y = q.nextInt(64); seg(a, x, y, x + q.nextInt(15) - 7, y + q.nextInt(7) - 3, 0x34FFFFFF); }
                for (int i = 0; i < 7; i++) { int x = q.nextInt(64), y = q.nextInt(64); dot(a, x, y, 1, 0x3C3E2723); dot(a, x - 1, y - 1, 0, 0x30FFFFFF); }
                for (int i = 0; i < 4; i++) dot(a, q.nextInt(64), q.nextInt(64), 8 + q.nextInt(4), 0x0C000000);
                break;
            case T_ROCK:    // rocha/terra: veios, fendas, grãos claros e escuros
                for (int i = 0; i < 8; i++) { int cx = q.nextInt(64), cy = q.nextInt(64); int col = q.nextBoolean() ? 0x12000000 : 0x0CFFFFFF; for (int t = 0; t < 12; t++) dot(a, cx + q.nextInt(15) - 7, cy + q.nextInt(11) - 5, 2 + q.nextInt(3), col); }   // manchas irregulares (sem círculos perfeitos)
                for (int k = 0; k < 5; k++) { int x = q.nextInt(64), y = q.nextInt(64); for (int i = 0; i < 8; i++) { int nx = x + q.nextInt(11) - 5, ny = y + q.nextInt(7) - 1; seg(a, x, y, nx, ny, 0x46000000); seg(a, x + 1, y + 1, nx + 1, ny + 1, 0x22FFFFFF); x = nx; y = ny; } }
                for (int i = 0; i < 200; i++) dot(a, q.nextInt(64), q.nextInt(64), 0, q.nextBoolean() ? 0x34000000 : 0x26FFFFFF);
                for (int i = 0; i < 12; i++) { int x = q.nextInt(64), y = q.nextInt(64); dot(a, x, y, 1, 0x2A000000); dot(a, x - 1, y - 1, 0, 0x40FFFFFF); }
                break;
            default: // WALL: blocos de concreto
                for (int y = 0; y < 64; y += 16) { seg(a, 0, y, 63, y, 0x70000000); for (int x = (y / 16 % 2) * 16; x < 64; x += 32) seg(a, x, y, x, y + 15, 0x60000000); }
                for (int i = 0; i < 120; i++) dot(a, q.nextInt(64), q.nextInt(64), 0, q.nextBoolean() ? 0x35000000 : 0x25FFFFFF);
        }
        // detalhe extra por superfície (mais grão, relevo e desgaste)
        Random q2 = new Random(5000 + kind * 31L);
        switch (kind) {
            case T_GROUND:   // pedregulhos com luz/sombra, tufos e rachaduras de terra seca
                for (int i = 0; i < 260; i++) dot(a, q2.nextInt(64), q2.nextInt(64), 0, q2.nextBoolean() ? 0x38000000 : 0x2CFFFFFF);
                for (int i = 0; i < 22; i++) { int x = q2.nextInt(64), y = q2.nextInt(64), r = 1 + q2.nextInt(2); dot(a, x, y, r, 0x28000000); dot(a, x - 1, y - 1, 0, 0x50FFFFFF); dot(a, x + r, y + r, 0, 0x60000000); }
                for (int k = 0; k < 3; k++) { int x = q2.nextInt(64), y = q2.nextInt(64); for (int i = 0; i < 6; i++) { int nx = x + q2.nextInt(9) - 4, ny = y + q2.nextInt(9) - 4; seg(a, x, y, nx, ny, 0x34000000); x = nx; y = ny; } }
                break;
            case T_ASPH:     // marcas de pneu, remendos, óleo seco, brita clara e escura
                for (int k = 0; k < 2; k++) { int y0 = q2.nextInt(64); for (int x = 0; x < 64; x++) { int y = y0 + (int) Math.round(Math.sin(x * 0.18 + k) * 2); dot(a, x, y, 0, 0x22000000); dot(a, x, y + 3, 0, 0x1C000000); } }
                for (int i = 0; i < 3; i++) { int x = q2.nextInt(50), y = q2.nextInt(50), w = 6 + q2.nextInt(8), h = 5 + q2.nextInt(7); seg(a, x, y, x + w, y, 0x40000000); seg(a, x, y + h, x + w, y + h, 0x40000000); seg(a, x, y, x, y + h, 0x40000000); seg(a, x + w, y, x + w, y + h, 0x40000000); }
                for (int i = 0; i < 6; i++) dot(a, q2.nextInt(64), q2.nextInt(64), 2 + q2.nextInt(2), 0x16000000);
                for (int i = 0; i < 380; i++) dot(a, q2.nextInt(64), q2.nextInt(64), 0, q2.nextInt(3) == 0 ? 0x3CFFFFFF : 0x30000000);
                break;
            case T_ICE:      // fraturas, bolhas e cristais
                for (int i = 0; i < 18; i++) { int x = q2.nextInt(64), y = q2.nextInt(64); seg(a, x, y, x + q2.nextInt(21) - 10, y + q2.nextInt(21) - 10, 0x60FFFFFF); }
                for (int i = 0; i < 24; i++) { int x = q2.nextInt(64), y = q2.nextInt(64); dot(a, x, y, 1, 0x30FFFFFF); dot(a, x + 1, y + 1, 0, 0x60FFFFFF); }
                break;
            case T_MUD:      // poças rasas, marcas de pneu e seixos
                for (int i = 0; i < 12; i++) { int x = q2.nextInt(64), y = q2.nextInt(64); dot(a, x, y, 2, 0x40000000); dot(a, x - 1, y - 1, 0, 0x50FFFFFF); }
                for (int i = 0; i < 160; i++) dot(a, q2.nextInt(64), q2.nextInt(64), 0, q2.nextBoolean() ? 0x30000000 : 0x28FFE0B0);
                break;
            case T_LAVA:     // crosta escura com veios incandescentes
                for (int i = 0; i < 40; i++) dot(a, q2.nextInt(64), q2.nextInt(64), 1, 0x40200000);
                for (int k = 0; k < 6; k++) { int x = q2.nextInt(64), y = q2.nextInt(64); for (int i = 0; i < 5; i++) { int nx = x + q2.nextInt(13) - 6, ny = y + q2.nextInt(13) - 6; seg(a, x, y, nx, ny, 0x80FF7043); x = nx; y = ny; } }
                break;
            case T_ACID:
                for (int i = 0; i < 20; i++) { int x = q2.nextInt(64), y = q2.nextInt(64); dot(a, x, y, 1, 0x50C6FF00); dot(a, x, y, 0, 0x90F4FF81); }
                break;
            case T_METAL:    // chapa xadrez, riscos e ferrugem
                for (int y = 0; y < 64; y += 8) for (int x = (y / 8 % 2) * 4; x < 64; x += 8) { seg(a, x, y, x + 3, y + 3, 0x40FFFFFF); seg(a, x, y + 1, x + 3, y + 4, 0x30000000); }
                for (int i = 0; i < 14; i++) { int x = q2.nextInt(64), y = q2.nextInt(64); seg(a, x, y, x + q2.nextInt(17) - 8, y + q2.nextInt(5) - 2, 0x38FFFFFF); }
                for (int i = 0; i < 10; i++) dot(a, q2.nextInt(64), q2.nextInt(64), 1 + q2.nextInt(2), 0x1E8D4B00);
                break;
            case T_WALL:     // concreto com poros, rachaduras e manchas de umidade
                for (int i = 0; i < 160; i++) dot(a, q2.nextInt(64), q2.nextInt(64), 0, q2.nextBoolean() ? 0x40000000 : 0x28FFFFFF);
                for (int i = 0; i < 3; i++) { int x = q2.nextInt(64), y = q2.nextInt(64); for (int j = 0; j < 5; j++) { int nx = x + q2.nextInt(7) - 3, ny = y + 2 + q2.nextInt(4); seg(a, x, y, nx, ny, 0x48000000); x = nx; y = ny; } }
                break;
            default: break;
        }
        return a;
    }
    private android.graphics.Shader texShader(int kind) {
        if (texSh[kind] == null) {
            android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(64, 64, android.graphics.Bitmap.Config.ARGB_8888);
            b.setPixels(genTile(kind), 0, 64, 0, 0, 64, 64);
            texSh[kind] = new android.graphics.BitmapShader(b, android.graphics.Shader.TileMode.REPEAT, android.graphics.Shader.TileMode.REPEAT);
        }
        return texSh[kind];
    }
    private static int texFor(int zone) {
        switch (zone) {
            case Track.ICE: return T_ICE; case Track.MUD: return T_MUD; case Track.LAVA: return T_LAVA; case Track.ACID: return T_ACID;
            case Track.BOOST: case Track.MAG: case Track.RAMP: return T_METAL;
            default: return T_ASPH;
        }
    }
    /** Cobre o último polígono desenhado (path) com a textura; plano horizontal na altura z (acompanha o mundo) ou, com wall, plano fixo na tela. */
    private void texOver(Canvas cv, int kind, float z, boolean wall) {
        android.graphics.Shader sh = texShader(kind);
        float a, b, c, d;
        if (wall) { a = 0.5f * dp; b = 0; c = 0; d = 0.5f * dp; }
        else { float k = TEX_WS * S; a = k * AX; b = k * AY; c = -k * AX; d = k * AY; }
        texV[0] = a; texV[1] = c; texV[2] = sx(0, 0); texV[3] = b; texV[4] = d; texV[5] = sy(0, 0, wall ? 0f : z); texV[6] = 0; texV[7] = 0; texV[8] = 1;
        texM.setValues(texV); sh.setLocalMatrix(texM);
        texP.setShader(sh); texP.setStyle(Paint.Style.FILL);
        cv.drawPath(path, texP);
        if (!wall && (kind == T_ASPH || kind == T_GROUND || kind == T_MUD || kind == T_ICE)) {   // 2ª camada em escala maior (detalhe de longe e de perto)
            android.graphics.Shader m2 = texShader(T_MACRO);
            float k2 = TEX_WS * S * 3.3f;
            texV[0] = k2 * AX; texV[1] = -k2 * AX; texV[2] = sx(0, 0) + 11f * S; texV[3] = k2 * AY; texV[4] = k2 * AY; texV[5] = sy(0, 0, z) + 5f * S;
            texM.setValues(texV); m2.setLocalMatrix(texM);
            texP.setShader(m2); cv.drawPath(path, texP);
        }
        texP.setShader(null);
    }
    /** Cobre o último polígono (path) com um tile ancorado em (ax, ay) na tela (a textura acompanha o objeto); scale = pixels de tela por pixel do tile. */
    void texAt(Canvas cv, int kind, float ax, float ay, float scale) {
        android.graphics.Shader sh = texShader(kind);
        texV[0] = scale; texV[1] = 0; texV[2] = ax; texV[3] = 0; texV[4] = scale; texV[5] = ay; texV[6] = 0; texV[7] = 0; texV[8] = 1;
        texM.setValues(texV); sh.setLocalMatrix(texM);
        texP.setShader(sh); texP.setStyle(Paint.Style.FILL);
        cv.drawPath(path, texP);
        texP.setShader(null);
    }
    private double texT;
    private static float sheenFor(int zone) {
        switch (zone) {
            case Track.OIL: return 0.55f; case Track.ICE: return 0.45f; case Track.BOOST: case Track.MAG: case Track.RAMP: return 0.4f;
            case Track.ACID: return 0.3f; case Track.LAVA: return 0.25f; case Track.MUD: return 0.06f; default: return 0.2f;
        }
    }
    /** Reflexo: brilho especular em faixas que desliza com a câmera (paralaxe) e cintila, sobre o último polígono (path). */
    private void sheen(Canvas cv, float strength, float z) {
        android.graphics.Shader sh = texShader(T_SHEEN);
        float k = TEX_WS * 5f * S;   // fixo no mundo (não desliza): manchas de brilho largas e foscas, como asfalto molhado/polido
        texV[0] = k * AX; texV[1] = -k * AX; texV[2] = sx(0, 0); texV[3] = k * AY; texV[4] = k * AY; texV[5] = sy(0, 0, z); texV[6] = 0; texV[7] = 0; texV[8] = 1;
        texM.setValues(texV); sh.setLocalMatrix(texM);
        texP.setShader(sh); texP.setStyle(Paint.Style.FILL);
        texP.setAlpha((int) (255 * Math.min(1f, strength)));
        cv.drawPath(path, texP);
        texP.setShader(null); texP.setAlpha(255);
    }
    /** Fecha frestas (anti-aliasing) entre polígonos vizinhos: contorno da mesma cor. */
    private void seam(Canvas cv, int color) {
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.2f); p.setColor(color); cv.drawPath(path, p); p.setStyle(Paint.Style.FILL);
    }

    /** Elipse sem alocar RectF. */
    final RectF rf = new RectF();
    void oval(Canvas cv, float l, float t, float r, float b) { rf.set(l, t, r, b); cv.drawOval(rf, p); }

    void poly(Canvas cv, int color, float... xy) {
        path.rewind(); path.moveTo(xy[0], xy[1]);
        for (int i = 2; i < xy.length; i += 2) path.lineTo(xy[i], xy[i + 1]);
        path.close(); p.setStyle(Paint.Style.FILL); p.setColor(color); cv.drawPath(path, p);
    }

    // ---- polígonos "sólidos" (veículos): cada aresta é empurrada para fora um fio de cabelo, de modo que faces vizinhas se sobreponham e o
    //      anti-aliasing não deixe frestas por onde o fundo (chão, pista) apareça através do carro.
    static final float SEAM = 0.34f;   // unidades do canvas (o carro é escalado 1,5x: ~0,5 px na tela)
    private final float[] sdx = new float[64], sdy = new float[64], snx = new float[64], sny = new float[64];

    void polyS(Canvas cv, int color, float x0, float y0, float x1, float y1, float x2, float y2) {
        sdx[0] = x0; sdy[0] = y0; sdx[1] = x1; sdy[1] = y1; sdx[2] = x2; sdy[2] = y2; solid(cv, color, 3);
    }
    void polyS(Canvas cv, int color, float x0, float y0, float x1, float y1, float x2, float y2, float x3, float y3) {
        sdx[0] = x0; sdy[0] = y0; sdx[1] = x1; sdy[1] = y1; sdx[2] = x2; sdy[2] = y2; sdx[3] = x3; sdy[3] = y3; solid(cv, color, 4);
    }
    void polyS(Canvas cv, int color, float... xy) {
        int n = Math.min(64, xy.length / 2);
        for (int i = 0; i < n; i++) { sdx[i] = xy[i * 2]; sdy[i] = xy[i * 2 + 1]; }
        solid(cv, color, n);
    }
    private void solid(Canvas cv, int color, int n) {
        float a2 = 0f, per = 0f;
        for (int i = 0; i < n; i++) {
            int j = i + 1 == n ? 0 : i + 1;
            float ex = sdx[j] - sdx[i], ey = sdy[j] - sdy[i];
            a2 += sdx[i] * sdy[j] - sdx[j] * sdy[i];
            float l = (float) Math.sqrt(ex * ex + ey * ey);
            per += l;
            if (l > 1e-4f) { snx[i] = ey / l; sny[i] = -ex / l; } else { snx[i] = Float.NaN; sny[i] = 0f; }
        }
        float area = Math.abs(a2) * 0.5f;
        // frisos e faixas finas quase não engordam (a espessura delas é o desenho); faces grandes ganham a folga inteira
        float d = per > 1e-4f ? Math.min(SEAM, 0.12f * (2f * area / per)) : 0f;
        if (d < 0.01f || area < 1e-3f) {
            path.rewind(); path.moveTo(sdx[0], sdy[0]);
            for (int i = 1; i < n; i++) path.lineTo(sdx[i], sdy[i]);
        } else {
            float sg = a2 >= 0f ? d : -d;     // normal para fora = sinal da área * (ey, -ex); embute d
            for (int i = 0; i < n; i++) if (Float.isNaN(snx[i])) { int q = i == 0 ? n - 1 : i - 1; int g = 0; while (Float.isNaN(snx[q]) && g++ < n) q = q == 0 ? n - 1 : q - 1; if (Float.isNaN(snx[q])) { snx[i] = 0f; sny[i] = 0f; } else { snx[i] = snx[q]; sny[i] = sny[q]; } }
            path.rewind();
            for (int i = 0; i < n; i++) {
                int pI = i == 0 ? n - 1 : i - 1;
                float ax = snx[pI], ay = sny[pI], bx = snx[i], by = sny[i];
                float k = Math.max(0.34f, 1f + ax * bx + ay * by);
                float ox = (ax + bx) * sg / k, oy = (ay + by) * sg / k;
                if (i == 0) path.moveTo(sdx[i] + ox, sdy[i] + oy); else path.lineTo(sdx[i] + ox, sdy[i] + oy);
            }
        }
        path.close(); p.setStyle(Paint.Style.FILL); p.setColor(color); cv.drawPath(path, p);
    }

    /** Índices da pista do nível mais baixo ao mais alto (pista de dois níveis: a laje de cima é pintada por último). */
    private int[] ordCache; private Track ordFor;
    private int[] levelOrder(Track t) {
        if (ordFor == t && ordCache != null) return ordCache;
        java.util.ArrayList<Integer> a = new java.util.ArrayList<>();
        for (int i = 0; i < t.n; i++) if (straightQuad(t, i)) a.add(i);   // as transições e as amostras de entrada (cuja seguinte já é fita) não têm laje
        java.util.Collections.sort(a, (u, v) -> {
            float zu = Math.round(t.rampZ[u] * 2f), zv = Math.round(t.rampZ[v] * 2f);
            return zu != zv ? Float.compare(zu, zv) : Integer.compare(u, v);
        });
        int[] o = new int[a.size()];
        for (int i = 0; i < o.length; i++) o[i] = a.get(i);
        ordFor = t; ordCache = o;
        return o;
    }

    /** Pista de dois níveis: a amostra i tem laje (ela e a seguinte são de reta; o resto é fita de transição, desenhada à parte). */
    private static boolean straightQuad(Track t, int i) {
        int a = t.sec[i], b = t.sec[(i + 1) % t.n];
        return (a == Track.TL_U || a == Track.TL_D) && (b == Track.TL_U || b == Track.TL_D);
    }

    private void drawWall(Canvas cv, Track t, int i) {
        int n = t.n, j = (i + 1) % n;
        float cx = sx(t.px[i], t.py[i]), cy = sy(t.px[i], t.py[i], t.kind == 3 ? t.rampZ[i] : 0f);
        if (cx < -60 * dp - 20 * S || cx > W + 60 * dp + 20 * S || cy < -300 || cy > H + 300) return;
        if (t.open[i] || i == t.loopIdx) return;
        for (int side = -1; side <= 1; side += 2) {
            float hw = t.halfW * side;
            float x0 = t.px[i] + t.nx[i] * hw, y0 = t.py[i] + t.ny[i] * hw, x1 = t.px[j] + t.nx[j] * hw, y1 = t.py[j] + t.ny[j] * hw;
            boolean ri = t.zone[i] == Track.RAMP || t.zone[i] == Track.HILL, rj = t.zone[j] == Track.RAMP || t.zone[j] == Track.HILL;
            float zz0 = (ri ? t.rampZ[i] : 0) + t.bankZ(i, hw), zz1 = (rj ? t.rampZ[j] : ri ? t.rampZ[i] : 0) + t.bankZ(j, hw);
            int col = (i / 4) % 2 == 0 ? 0xFFB71C1C : 0xFFECEFF1;
            float W3 = 1.3f;   // topo = borda + 1,3 para cima
            poly(cv, shade(col, side > 0 ? 0.85f : 1.0f), sx(x0, y0), sy(x0, y0, zz0 + W3), sx(x1, y1), sy(x1, y1, zz1 + W3), sx(x1, y1), sy(x1, y1, zz1), sx(x0, y0), sy(x0, y0, zz0));
            texOver(cv, T_WALL, 0f, true);
        }
    }

    // ---------------------------------------------------------------- corrida
    void drawRace(Canvas cv, Race r, Car focus, float dt, double now) {
        prepare(r);
        fxAcc += dt; emit = fxAcc >= 1f / 60f - 0.0005f; if (emit) fxAcc = Math.max(0f, fxAcc - 1f / 60f);
        lastRace = r;
        updateFx(dt); updateDebris(dt); updateWrecks(dt);
        for (int i = 0; i < r.cars.size(); i++) r.cars.get(i).pose(alpha);
        Track t = r.track; Catalog.Planet pl = r.pl;
        float fx0 = focus.ix, fy0 = focus.iy;
        float tx = fx0 + focus.vx * 0.45f, ty = fy0 + focus.vy * 0.45f, tz = t.tall() ? focus.iz : Math.max(0f, focus.iz) * 0.55f;   // acompanha também a altura
        float zt = 1f;
        if (t.loopIdx >= 0) {
            int rel = t.wrap(focus.idx - t.loopIdx + t.n / 2) - t.n / 2;
            if (focus.inLoop || focus.loopFail || (focus.alive && rel >= -14 && rel <= 14)) zt = 0.66f;   // perto do looping: afasta a câmera
            if (focus.inLoop && !focus.onScrew) {   // na fita a câmera enquadra o looping inteiro: o carro sobe 16 m e não pode sair da tela
                int li = t.loopIdx;
                tx = t.px[li] + t.nx[li] * t.loopDir * Track.LOOP_SHIFT * 0.5f; ty = t.py[li] + t.ny[li] * t.loopDir * Track.LOOP_SHIFT * 0.5f;
                tz = 2f;
            }
        }
        if (t.screwIdx >= 0) {
            int rel = t.wrap(focus.idx - t.screwIdx + t.n / 2) - t.n / 2;
            if (focus.inLoop && focus.onScrew ? focus.screwX < Track.screwLen(t.screwTurns) - 32f : focus.alive && !focus.inLoop && rel >= -14 && rel <= 2) zt = Math.min(zt, 0.66f);
        }
        if (t.kind == 3) {   // transições (meio-parafuso + meio-looping): câmera afastada e sem adiantar o foco, antes, durante e logo depois
            boolean near = focus.loopFail || (focus.inLoop && focus.onTL);
            if (!near && focus.alive) for (int b = 0; b < 2 && !near; b++) {
                if (t.tlEntry[b] < 0) continue;
                near = (t.tlEntry[b] - focus.idx + t.n) % t.n <= 14 || (focus.idx - t.tlExit[b] + t.n) % t.n <= 8;
            }
            if (near) zt = 0.5f;
            if (focus.inLoop && focus.onTL) { tx = fx0; ty = fy0; }
        }
        if (t.tubo != null) zt = 0.8f; else if (t.globe) zt = 0.62f;
        zoom += (zt - zoom) * Math.min(1f, dt * 2.5f);
        S = baseS * zoom;
        float k = Math.min(1f, dt * 4.5f);
        camX += (tx - camX) * k; camY += (ty - camY) * k; camZ += (tz - camZ) * k;
        if (Math.abs(camX - tx) > 120 || Math.abs(camY - ty) > 120) { camX = tx; camY = ty; camZ = tz; }
        shakeX = (rnd.nextFloat() - 0.5f) * shake * 14f * dp; shakeY = (rnd.nextFloat() - 0.5f) * shake * 14f * dp;
        if (t.globe) { camX = t.px[0]; camY = t.py[0]; camZ = Car.GLOBE_R * 0.84f; }   // câmera fixa no centro do globo

        texT = now;
        cv.drawColor(pl.ground);
        path.rewind(); path.addRect(0, 0, W, H, Path.Direction.CW); texOver(cv, T_GROUND, 0f, false);
        // pools
        p.setStyle(Paint.Style.FILL);
        int poolCol = r.planet == 1 ? 0xFFFF5A00 : r.planet == 3 ? 0xFF7CB342 : r.planet == 2 ? 0xFFEAF6FF : r.planet == 0 ? 0xFF1A1410 : r.planet == 4 ? 0xFF9E4B2A : 0xFF3B1E6E;
        for (int i = 0; i < (t.globe ? 0 : pools.length); i += 3) {
            float x = pools[i], y = pools[i + 1], rr = pools[i + 2];
            float cx = sx(x, y), cy = sy(x, y, 0);
            if (cx < -rr * S * 2 || cx > W + rr * S * 2 || cy < -rr * S || cy > H + rr * S) continue;
            p.setColor(poolCol); oval(cv, cx - rr * S * 1.73f / 1.0f * 0.5f, cy - rr * S * 0.5f, cx + rr * S * 0.87f, cy + rr * S * 0.5f);
        }
        // pista
        int n = r.arena != null ? 0 : t.n;   // globo e tubo não têm fita de asfalto no chão
        int[] ord = t.kind == 3 ? levelOrder(t) : null;   // pista de dois níveis: do nível mais baixo ao mais alto
        for (int pp = 0; pp < (ord != null ? 1 : 2); pp++) for (int ii = 0; ii < (ord != null ? ord.length : n); ii++) for (int sub = 0; sub < (ord != null ? 2 : 1); sub++) {
            int i = ord != null ? ord[ii] : ii, pass = ord != null ? sub : pp;
            if (i == t.loopIdx) continue;   // entre o pé da entrada e o da saída do looping não há pista (a fita faz a ligação)
            int j = (i + 1) % n;
            float cx = sx(t.px[i], t.py[i]), cy = sy(t.px[i], t.py[i], t.kind == 3 ? t.rampZ[i] : 0f);
            if (cx < -200 * dp - 30 * S || cx > W + 200 * dp + 30 * S || cy < -30 * S - 100 || cy > H + 30 * S + 100) continue;
            int z = t.zone[i];
            if (z == Track.GAP) {
                if (pass == 0) continue;
                float hw = t.halfW;
                float lx0 = t.px[i] + t.nx[i] * hw, ly0 = t.py[i] + t.ny[i] * hw, rx0 = t.px[i] - t.nx[i] * hw, ry0 = t.py[i] - t.ny[i] * hw;
                float lx1 = t.px[j] + t.nx[j] * hw, ly1 = t.py[j] + t.ny[j] * hw, rx1 = t.px[j] - t.nx[j] * hw, ry1 = t.py[j] - t.ny[j] * hw;
                poly(cv, 0xFF05030A, sx(lx0, ly0), sy(lx0, ly0, -2), sx(lx1, ly1), sy(lx1, ly1, -2), sx(rx1, ry1), sy(rx1, ry1, -2), sx(rx0, ry0), sy(rx0, ry0, -2));
                continue;
            }
            boolean rise = z == Track.RAMP || z == Track.HILL;
            int pa = (i + n - 1) % n;
            float z0 = t.rampZ[i], z1 = t.zone[j] == Track.RAMP || t.zone[j] == Track.HILL ? t.rampZ[j] : (rise ? t.rampZ[i] : 0f);
            if (rise) { z0 = i > 0 && (t.zone[pa] == Track.RAMP || t.zone[pa] == Track.HILL) ? t.rampZ[pa] : 0f; z1 = t.rampZ[i]; }
            if (t.kind == 3) z0 = z1 = t.rampZ[i];   // as duas retas são planas
            float hw = t.halfW;
            float lx0 = t.px[i] + t.nx[i] * hw, ly0 = t.py[i] + t.ny[i] * hw, rx0 = t.px[i] - t.nx[i] * hw, ry0 = t.py[i] - t.ny[i] * hw;
            float lx1 = t.px[j] + t.nx[j] * hw, ly1 = t.py[j] + t.ny[j] * hw, rx1 = t.px[j] - t.nx[j] * hw, ry1 = t.py[j] - t.ny[j] * hw;
            float zl0 = z0 + t.bankZ(i, hw), zr0 = z0 + t.bankZ(i, -hw), zl1 = z1 + t.bankZ(j, hw), zr1 = z1 + t.bankZ(j, -hw);
            boolean banked = t.bank[i] > 0f || t.bank[j] > 0f;
            int base = pl.road;
            switch (z) {
                case Track.HILL: base = shade(pl.road, (i % 4 < 2) ? 1.38f : 1.2f); break;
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
            if (pass == 0) {   // 1ª passada: todas as laterais (o "casco" sob a pista) antes de qualquer superfície, para nada transparecer por cima
                if (!(rise || banked)) continue;
                int ds = shade(base, 0.55f), dd = shade(base, 0.7f);
                float tk = t.kind == 3 ? 1.4f : 0f;   // pista de dois níveis: a laje tem espessura (nos outros mapas a lateral desce até o chão)
                float ux0 = 0f, uy0 = 0f, ux1 = 0f, uy1 = 0f;
                float bl0 = t.kind == 3 ? zl0 - tk : 0f, bl1 = t.kind == 3 ? zl1 - tk : 0f, br0 = t.kind == 3 ? zr0 - tk : 0f, br1 = t.kind == 3 ? zr1 - tk : 0f;
                poly(cv, ds, sx(lx0, ly0), sy(lx0, ly0, zl0), sx(lx1, ly1), sy(lx1, ly1, zl1), sx(lx1 + ux1, ly1 + uy1), sy(lx1 + ux1, ly1 + uy1, bl1), sx(lx0 + ux0, ly0 + uy0), sy(lx0 + ux0, ly0 + uy0, bl0)); seam(cv, ds); texOver(cv, T_ASPH, 0f, true);
                poly(cv, dd, sx(rx0, ry0), sy(rx0, ry0, zr0), sx(rx1, ry1), sy(rx1, ry1, zr1), sx(rx1 + ux1, ry1 + uy1), sy(rx1 + ux1, ry1 + uy1, br1), sx(rx0 + ux0, ry0 + uy0), sy(rx0 + ux0, ry0 + uy0, br0)); seam(cv, dd); texOver(cv, T_ASPH, 0f, true);
                continue;
            }
            poly(cv, base, sx(lx0, ly0), sy(lx0, ly0, zl0), sx(lx1, ly1), sy(lx1, ly1, zl1), sx(rx1, ry1), sy(rx1, ry1, zr1), sx(rx0, ry0), sy(rx0, ry0, zr0));
            if (rise || banked) seam(cv, base);
            texOver(cv, texFor(z), (zl0 + zr0 + zl1 + zr1) * 0.25f, false);
            if (z == Track.ASPH && !banked && !rise) {   // faixas escuras de desgaste dos pneus (asfalto polido pelo uso)
                for (int sd = -1; sd <= 1; sd += 2) {
                    float o0 = sd * 5.5f - 1.7f, o1 = sd * 5.5f + 1.7f;
                    float ax = t.px[i] + t.nx[i] * o0, ay = t.py[i] + t.ny[i] * o0, bx = t.px[i] + t.nx[i] * o1, by = t.py[i] + t.ny[i] * o1;
                    float cx2 = t.px[j] + t.nx[j] * o1, cy2 = t.py[j] + t.ny[j] * o1, dx2 = t.px[j] + t.nx[j] * o0, dy2 = t.py[j] + t.ny[j] * o0;
                    poly(cv, 0x1C000000, sx(ax, ay), sy(ax, ay, 0), sx(bx, by), sy(bx, by, 0), sx(cx2, cy2), sy(cx2, cy2, 0), sx(dx2, dy2), sy(dx2, dy2, 0));
                }
            }
            sheen(cv, sheenFor(z) * (banked ? 1.15f : 1f), (zl0 + zr0 + zl1 + zr1) * 0.25f);
            if (z == Track.BOOST || z == Track.MAG) { // chevrons
                float mx = (t.px[i] + t.px[j]) / 2, my = (t.py[i] + t.py[j]) / 2;
                int ch = z == Track.BOOST ? 0xFF8A5A00 : 0xFFD1B3FF;
                if (i % 2 == 0) poly(cv, ch, sx(mx - t.tx[i] * 1.4f + t.nx[i] * 4, my - t.ty[i] * 1.4f + t.ny[i] * 4), sy(mx, my, 0), sx(mx + t.tx[i] * 1.4f, my + t.ty[i] * 1.4f), sy(mx, my, 0), sx(mx - t.tx[i] * 1.4f - t.nx[i] * 4, my - t.ty[i] * 1.4f - t.ny[i] * 4), sy(mx, my, 0));
            }
            if (i % 6 < 3 && !rise && !banked) { // faixa central tracejada
                float mx = t.px[i], my = t.py[i], mx2 = t.px[j], my2 = t.py[j];
                poly(cv, 0x55FFFFFF, sx(mx + t.nx[i] * 0.25f, my + t.ny[i] * 0.25f), sy(mx, my, 0), sx(mx2 + t.nx[j] * 0.25f, my2 + t.ny[j] * 0.25f), sy(mx2, my2, 0), sx(mx2 - t.nx[j] * 0.25f, my2 - t.ny[j] * 0.25f), sy(mx2, my2, 0), sx(mx - t.nx[i] * 0.25f, my - t.ny[i] * 0.25f), sy(mx, my, 0));
            }
            // linha de largada/chegada
            if (i == 0) {   // faixa quadriculada: 2 fileiras de 12 quadrados de lado a lado da pista
                final int NC = 12; final float d = 1.5f;
                for (int row = 0; row < 2; row++) for (int c = 0; c < NC; c++) {
                    float a0 = -hw + c * 2f * hw / NC, a1 = a0 + 2f * hw / NC, d0 = row * d, d1 = d0 + d;
                    float x0 = t.px[0] + t.nx[0] * a0 + t.tx[0] * d0, y0 = t.py[0] + t.ny[0] * a0 + t.ty[0] * d0;
                    float x1 = t.px[0] + t.nx[0] * a1 + t.tx[0] * d0, y1 = t.py[0] + t.ny[0] * a1 + t.ty[0] * d0;
                    float x2 = t.px[0] + t.nx[0] * a1 + t.tx[0] * d1, y2 = t.py[0] + t.ny[0] * a1 + t.ty[0] * d1;
                    float x3 = t.px[0] + t.nx[0] * a0 + t.tx[0] * d1, y3 = t.py[0] + t.ny[0] * a0 + t.ty[0] * d1;
                    poly(cv, (c + row) % 2 == 0 ? 0xFFF5F5F5 : 0xFF111111, sx(x0, y0), sy(x0, y0, 0), sx(x1, y1), sy(x1, y1, 0), sx(x2, y2), sy(x2, y2, 0), sx(x3, y3), sy(x3, y3, 0));
                }
            }
            if (ord != null && pass == 1) drawWall(cv, t, i);
        }
        // paredes
        for (int i = 0; i < n && ord == null; i++) drawWall(cv, t, i);
        if (t.tubo != null) { for (float[] pr : props) { float cx = sx(pr[0], pr[1]), cy = sy(pr[0], pr[1], 0); if (cx > -80 && cx < W + 80 && cy > -200 && cy < H + 120) try { drawProp(cv, pr, r.planet); } catch (RuntimeException e) { fault("objeto", e); } } drawTube(cv, t, pl, focus, false); }
        if (t.globe) drawGlobeBack(cv, t);
        // pickups e hazards
        if (r.arena != null) for (int i = 0; i < r.pickOn.length; i++) {
            if (!r.pickOn[i]) continue; float[] a = r.arena.pick[i]; float u = 1.4f + (float) Math.sin(now * 3 + i) * 0.3f, x = a[0] + a[3] * u, y = a[1] + a[4] * u, cx = sx(x, y), cy = sy(x, y, a[2] + a[5] * u);
            if (cx > -40 && cx < W + 40 && cy > -40 && cy < H + 40) pickup(cv, cx, cy, r.arena.pickType[i]);
        }
        for (int i = 0; i < (r.arena != null ? 0 : r.pickOn.length); i++) {
            if (!r.pickOn[i]) continue;
            int idx = t.pkIdx[i];
            float x = t.px[idx] + t.nx[idx] * t.pkOff[i], y = t.py[idx] + t.ny[idx] * t.pkOff[i];
            float pz = t.kind == 3 ? t.rampZ[idx] : 0f;
            float cx = sx(x, y), cy = sy(x, y, pz + 0.8f + (float) Math.sin(now * 3 + i) * 0.3f);
            int pt = t.pkType[i];
            p.setStyle(Paint.Style.FILL); p.setColor(0x44000000); oval(cv, cx - 1.6f * S, sy(x, y, pz) - 0.5f * S, cx + 1.6f * S, sy(x, y, pz) + 0.5f * S);
            pickup(cv, cx, cy - S, pt);
        }
        for (int i_h = 0; i_h < r.hazards.size(); i_h++) { Race.Hazard h = r.hazards.get(i_h);
            float cx = sx(h.x, h.y), cy = sy(h.x, h.y, h.z);
            if (cx < -20 * S || cx > W + 20 * S || cy < -12 * S || cy > H + 12 * S) continue;
            if (h.type == Race.H_MINE) {
                p.setStyle(Paint.Style.FILL); p.setColor(0xFF263238); oval(cv, cx - 1.4f * S, cy - 0.7f * S, cx + 1.4f * S, cy + 0.7f * S);
                p.setColor(h.arm > 0 ? ((int) (now * 8) % 2 == 0 ? 0xFFFF1744 : 0xFF550000) : 0xFF880000);
                cv.drawCircle(cx, cy - 0.4f * S, 0.35f * S, p);
            } else {
                p.setStyle(Paint.Style.FILL);
                p.setColor(h.type == Race.H_OIL ? 0xCC0B0A10 : 0xAAFF6D00);
                float rr = h.r * S;
                oval(cv, cx - rr * 0.87f, cy - rr * 0.5f, cx + rr * 0.87f, cy + rr * 0.5f);
                if (h.type == Race.H_NAPALM) { p.setColor(0xCCFFEB3B); oval(cv, cx - rr * 0.5f, cy - rr * 0.3f - (float) Math.sin(now * 12) * 3, cx + rr * 0.5f, cy + rr * 0.2f); }
            }
        }
        if (t.loopIdx >= 0) drawLoop(cv, t);
        if (t.screwIdx >= 0) drawScrew(cv, t);
        if (t.kind == 3) drawTL(cv, t);
        // objetos ordenados por profundidade: props + carros
        int no = 0;
        if (oObj.length < props.length + r.cars.size()) { oObj = new Object[props.length + r.cars.size() + 8]; oDep = new float[oObj.length]; }
        for (float[] pr : props) {
            if (r.arena != null) break;
            float cx = sx(pr[0], pr[1]), cy = sy(pr[0], pr[1], 0);
            if (cx < -80 || cx > W + 80 || cy < -200 || cy > H + 120) continue;
            oObj[no] = pr; oDep[no++] = pr[0] + pr[1];
        }
        for (int ci = 0; ci < r.cars.size(); ci++) {
            Car c = r.cars.get(ci);
            if (!c.alive) continue;
            float cx = sx(c.ix, c.iy), cy = sy(c.ix, c.iy, r.arena != null ? c.iz : 0);   // fora da tela: não desenha
            if (cx < -12 * S || cx > W + 12 * S || cy < -14 * S || cy > H + 8 * S) continue;
            oObj[no] = c; oDep[no++] = c.ix + c.iy;
        }
        for (int i = 1; i < no; i++) { // inserção: lista pequena e quase ordenada de um quadro para o outro
            Object o = oObj[i]; float d = oDep[i]; int j = i - 1;
            while (j >= 0 && oDep[j] > d) { oObj[j + 1] = oObj[j]; oDep[j + 1] = oDep[j]; j--; }
            oObj[j + 1] = o; oDep[j + 1] = d;
        }
        for (int i = 0; i < no; i++) {
            Object o = oObj[i]; oObj[i] = null;
            try {
                if (o instanceof float[]) drawProp(cv, (float[]) o, r.planet);
                else drawRaceCar(cv, r, (Car) o, now);
            } catch (RuntimeException e) { fault("objeto", e); }   // um objeto com defeito não pode apagar o resto do quadro (nem o HUD)
        }
        if (t.globe) drawGlobeFront(cv, t);
        if (t.tubo != null) drawTube(cv, t, pl, focus, true);
        // projéteis
        for (int i_q = 0; i_q < r.projs.size(); i_q++) { Race.Proj q = r.projs.get(i_q);
            float cx = sx(q.x, q.y), cy = sy(q.x, q.y, q.z);
            if (cx < -26 * S || cx > W + 26 * S || cy < -26 * S || cy > H + 26 * S) continue;
            float ang = (float) Math.atan2(q.vy, q.vx);
            switch (q.type) {
                case Race.P_BULLET50: p.setColor(0xFFFFB74D); p.setStrokeWidth(0.55f * S); p.setStyle(Paint.Style.STROKE);
                    cv.drawLine(cx, cy, sx(q.x - (float) Math.cos(ang) * 4.2f, q.y - (float) Math.sin(ang) * 4.2f), sy(q.x - (float) Math.cos(ang) * 4.2f, q.y - (float) Math.sin(ang) * 4.2f, q.z), p); break;
                case Race.P_BULLET: p.setColor(0xFFFFF176); p.setStrokeWidth(0.35f * S); p.setStyle(Paint.Style.STROKE);
                    cv.drawLine(cx, cy, sx(q.x - (float) Math.cos(ang) * 3f, q.y - (float) Math.sin(ang) * 3f), sy(q.x - (float) Math.cos(ang) * 3f, q.y - (float) Math.sin(ang) * 3f, q.z), p); break;
                case Race.P_PLASMA: p.setStyle(Paint.Style.FILL); p.setColor(0x6600E5FF); cv.drawCircle(cx, cy, 1.1f * S, p); p.setColor(0xFFB2EBF2); cv.drawCircle(cx, cy, 0.5f * S, p); break;
                case Race.P_RAIL: p.setColor(0xFFE1F5FE); p.setStrokeWidth(0.5f * S); p.setStyle(Paint.Style.STROKE);
                    cv.drawLine(cx, cy, sx(q.x - (float) Math.cos(ang) * 22f, q.y - (float) Math.sin(ang) * 22f), sy(q.x - (float) Math.cos(ang) * 22f, q.y - (float) Math.sin(ang) * 22f, q.z), p); break;
                case Race.P_MISSILE: {   // míssil fino: corpo esguio com ogiva escura, aletas e chama de escape
                    float ux = (float) Math.cos(ang), uy = (float) Math.sin(ang), px2 = -uy, py2 = ux;
                    float mtx = q.x - ux * 1.2f, mty = q.y - uy * 1.2f, hx = q.x + ux * 0.2f, hy = q.y + uy * 0.2f;
                    float msp = (float) Math.hypot(q.vx, q.vy), acc = Math.max(0f, Math.min(1f, (msp - 25f) / 80f));   // 0 = acabou de sair, 1 = velocidade máxima
                    float flame = (0.55f + 2.0f * acc) * (0.85f + 0.3f * rnd.nextFloat());
                    p.setStyle(Paint.Style.FILL); p.setColor(((int) (70 + 60 * (1f - acc)) << 24) | 0xFFB74D); cv.drawCircle(sx(mtx, mty), sy(mtx, mty, q.z), (0.35f + 0.5f * (1f - acc)) * S, p);   // clarão da ignição
                    p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND);
                    p.setStrokeWidth((0.26f + 0.2f * acc) * S); p.setColor(0xCCFF9800);
                    cv.drawLine(sx(mtx, mty), sy(mtx, mty, q.z), sx(mtx - ux * flame, mty - uy * flame), sy(mtx - ux * flame, mty - uy * flame, q.z), p);
                    p.setStrokeWidth((0.12f + 0.09f * acc) * S); p.setColor(acc > 0.6f ? 0xFFE3F2FD : 0xFFFFF59D);
                    cv.drawLine(sx(mtx, mty), sy(mtx, mty, q.z), sx(mtx - ux * flame * 0.6f, mty - uy * flame * 0.6f), sy(mtx - ux * flame * 0.6f, mty - uy * flame * 0.6f, q.z), p);
                    p.setStrokeWidth(0.17f * S); p.setColor(0xFF6B7A4A);                                 // corpo
                    cv.drawLine(sx(mtx, mty), sy(mtx, mty, q.z), sx(hx - ux * 0.3f, hy - uy * 0.3f), sy(hx - ux * 0.3f, hy - uy * 0.3f, q.z), p);
                    p.setColor(0xFF8D9A6E); p.setStrokeWidth(0.06f * S);                                 // reflexo no corpo
                    cv.drawLine(sx(mtx + ux * 0.1f, mty + uy * 0.1f), sy(mtx + ux * 0.1f, mty + uy * 0.1f, q.z + 0.05f), sx(hx - ux * 0.35f, hy - uy * 0.35f), sy(hx - ux * 0.35f, hy - uy * 0.35f, q.z + 0.05f), p);
                    p.setColor(0xFF263238); p.setStrokeWidth(0.14f * S);                                 // ogiva
                    cv.drawLine(sx(hx - ux * 0.3f, hy - uy * 0.3f), sy(hx - ux * 0.3f, hy - uy * 0.3f, q.z), sx(hx, hy), sy(hx, hy, q.z), p);
                    p.setColor(0xFF90A4AE); p.setStrokeWidth(0.08f * S);                                 // aletas
                    cv.drawLine(sx(mtx + px2 * 0.27f, mty + py2 * 0.27f), sy(mtx + px2 * 0.27f, mty + py2 * 0.27f, q.z), sx(mtx - px2 * 0.27f, mty - py2 * 0.27f), sy(mtx - px2 * 0.27f, mty - py2 * 0.27f, q.z), p);
                    cv.drawLine(sx(mtx + ux * 0.2f, mty + uy * 0.2f), sy(mtx + ux * 0.2f, mty + uy * 0.2f, q.z + 0.27f), sx(mtx + ux * 0.2f, mty + uy * 0.2f), sy(mtx + ux * 0.2f, mty + uy * 0.2f, q.z - 0.27f), p);
                    p.setStrokeCap(Paint.Cap.BUTT);
                    if (emit) {
                        if (rnd.nextInt(2) == 0) spark(mtx - ux * flame, mty - uy * flame, q.z, 0xFFFFAB40, 0, 0, 0.22f, 0.5f + 0.3f * acc);
                        if (rnd.nextFloat() < 0.35f + 0.5f * acc) spark(mtx - ux * (flame + 0.5f), mty - uy * (flame + 0.5f), q.z, 0xFF9E9E9E, 0, 0, 0.32f + 0.22f * acc, 0.8f);   // rastro de fumaça
                    }
                    break; }
                case Race.P_MORTAR: p.setStyle(Paint.Style.FILL); p.setColor(0x55000000); cv.drawCircle(cx, sy(q.x, q.y, 0), 0.8f * S, p); p.setColor(0xFF8D6E63); cv.drawCircle(cx, cy, 0.8f * S, p); break;
                default: break;
            }
        }
        drawWrecks(cv); drawDebris(cv);
        // partículas
        p.setStyle(Paint.Style.FILL);
        for (int i_f = 0; i_f < fx.size(); i_f++) { Fx f = fx.get(i_f);
            float a = Math.max(0f, f.life / f.max);
            if (f.ring) {
                float rr = f.ringR * (1f - a) * S * 1.3f + 4;
                p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(3 * dp); p.setColor((((int) (a * 255)) << 24) | 0x00FFC107);
                oval(cv, sx(f.x, f.y) - rr, sy(f.x, f.y, f.z) - rr * 0.57f, sx(f.x, f.y) + rr, sy(f.x, f.y, f.z) + rr * 0.57f);
                p.setStyle(Paint.Style.FILL);
                continue;
            }
            float px = sx(f.x, f.y), py = sy(f.x, f.y, f.z);
            if (px < -40 || px > W + 40 || py < -40 || py > H + 40) continue;
            if (f.smoke) {   // fiapo de fumaça: pequeno no escapamento, se abre, clareia e some; sempre translúcido para não formar uma massa
                float age = 1f - a, rad = f.size * S * (0.5f + 2.6f * (float) Math.pow(age, 0.6));
                float fade = (float) Math.pow(a, 1.2f) * Math.min(1f, age * 12f + 0.3f);
                int g0 = f.color & 0xFF, grey = Math.min(0xB4, g0 + (int) (age * 0x50));
                int col = (grey << 16) | (grey << 8) | grey;
                p.setStyle(Paint.Style.FILL);
                float dn = f.vrot > 0f ? f.vrot : 1f;
                p.setColor((((int) Math.min(255f, fade * 26 * dn)) << 24) | col); cv.drawCircle(px, py, rad * 1.35f, p);
                p.setColor((((int) Math.min(255f, fade * 46 * dn)) << 24) | col); cv.drawCircle(px, py, rad * 0.85f, p);
                p.setColor((((int) Math.min(255f, fade * 40 * dn)) << 24) | (col >> 1 & 0x7F7F7F)); cv.drawCircle(px - rad * 0.12f, py + rad * 0.08f, rad * 0.4f, p);
                continue;
            }
            if (f.brass) {   // estojo cilíndrico minúsculo, na cor de latão levemente dourado
                float cl = 0.13f * f.size * S, ca = (float) Math.cos(f.rot), sa = (float) Math.sin(f.rot);
                p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND);
                p.setStrokeWidth(0.13f * f.size * S + 1f); p.setColor(0xFFB8862B);
                cv.drawLine(px - ca * cl, py - sa * cl * 0.7f, px + ca * cl, py + sa * cl * 0.7f, p);
                p.setStrokeWidth(Math.max(1f, 0.06f * f.size * S)); p.setColor(0xFFF3D77A);
                cv.drawLine(px - ca * cl, py - sa * cl * 0.7f - 0.5f, px + ca * cl, py + sa * cl * 0.7f - 0.5f, p);
                p.setStrokeCap(Paint.Cap.BUTT); p.setStyle(Paint.Style.FILL);
                continue;
            }
            p.setColor((((int) (a * 230)) << 24) | (f.color & 0xFFFFFF));
            cv.drawCircle(px, py, f.buoy && (f.color & 0xFFFFFF) < 0x606060 ? f.size * S * (1.6f - a * 0.9f) : f.size * S * (0.4f + a * 0.6f), p);
        }
        // popups
        tp.setTextAlign(Paint.Align.CENTER); tp.setTextSize(15 * dp);
        for (int i_q = 0; i_q < pops.size(); i_q++) { Pop q = pops.get(i_q);
            float a = Math.min(1f, q.life / 0.5f);
            float yy = sy(q.x, q.y, 3f + (1.4f - q.life) * 4f);
            tp.setColor(0xFF000000 | 0); tp.setAlpha((int) (a * 160)); cv.drawText(q.text, sx(q.x, q.y) + 2, yy + 2, tp);
            tp.setColor(q.color); tp.setAlpha((int) (a * 255)); cv.drawText(q.text, sx(q.x, q.y), yy, tp);
        }
        tp.setAlpha(255);
    }

    /** Ponto da placa: u = lateral (para a esquerda de quem dirige), v = altura. */
    private float bx, by;
    private float spx(float[] g, float u, float v) { bx = g[0] + g[6] * u; by = g[1] + g[7] * u; return sx(bx, by); }
    private float spy(float[] g, float v) { return sy(bx, by, v); }

    private void drawSign(Canvas cv, float[] g) {
        float dir = g[5], pw = 0.35f;
        // poste
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(0.45f * S); p.setColor(0xFF455A64);
        float x0 = spx(g, 0, 0), y0 = spy(g, 0), y1 = spy(g, 2.4f);
        cv.drawLine(x0, y0, x0, y1, p);
        boolean warn = g[4] < 12;
        float hw = warn ? 2.3f : 2.0f, zb = 2.2f, zt = zb + (warn ? 4.4f : 2.6f);
        // quadro preto e fundo amarelo
        p.setStyle(Paint.Style.FILL);
        poly(cv, 0xFF111111, spx(g, -hw - pw, 0), spy(g, zb - pw), spx(g, hw + pw, 0), spy(g, zb - pw), spx(g, hw + pw, 0), spy(g, zt + pw), spx(g, -hw - pw, 0), spy(g, zt + pw));
        poly(cv, warn ? 0xFFFFC107 : 0xFFFFD600, spx(g, -hw, 0), spy(g, zb), spx(g, hw, 0), spy(g, zb), spx(g, hw, 0), spy(g, zt), spx(g, -hw, 0), spy(g, zt));
        p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xFF111111);
        if (warn) {
            // seta de retorno em U (curva para o lado em que a pista vira); sinal "dir" espelha
            p.setStrokeWidth(0.5f * S);
            float m = dir, zc = zb + 2.3f;
            float ax = spx(g, -0.9f * m, 0), ay = spy(g, zb + 0.6f), bxp = spx(g, -0.9f * m, 0), byp = spy(g, zc);
            cv.drawLine(ax, ay, bxp, byp, p);
            float cx2 = spx(g, 0, 0), cy2 = spy(g, zc + 0.9f);
            cv.drawLine(bxp, byp, cx2, cy2, p);
            float dx2 = spx(g, 0.9f * m, 0), dy2 = spy(g, zc);
            cv.drawLine(cx2, cy2, dx2, dy2, p);
            float ex = spx(g, 0.9f * m, 0), ey = spy(g, zb + 1.1f);
            cv.drawLine(dx2, dy2, ex, ey, p);
            // ponta da seta
            cv.drawLine(ex, ey, spx(g, 0.5f * m, 0), spy(g, zb + 1.6f), p);
            cv.drawLine(ex, ey, spx(g, 1.3f * m, 0), spy(g, zb + 1.6f), p);
            // distância (aviso próximo = faixa preta embaixo)
            if (g[4] == 11) { p.setStrokeWidth(0.35f * S); cv.drawLine(spx(g, -1.6f, 0), spy(g, zt - 0.4f), spx(g, 1.6f, 0), spy(g, zt - 0.4f), p); }
        } else {
            // chevron apontando para o lado da curva
            p.setStrokeWidth(0.55f * S);
            float m = dir, zc = zb + 1.3f;
            float tipx = spx(g, 0.9f * m, 0), tipy = spy(g, zc);
            cv.drawLine(spx(g, -0.7f * m, 0), spy(g, zc + 0.9f), tipx, tipy, p);
            cv.drawLine(spx(g, -0.7f * m, 0), spy(g, zc - 0.9f), tipx, tipy, p);
        }
        p.setStrokeCap(Paint.Cap.BUTT); p.setStyle(Paint.Style.FILL);
    }


    // ---------------------------------------------------------------- looping
    private float lpx, lpy, lpz;
    private final float[] loopLn = new float[4 * 400];
    private final Path loopFill = new Path();
    static final int LOOP_N = 48;

    /** Ponto da fita do looping: th = ângulo no círculo, u = deslocamento lateral em relação ao centro da fita (que se afasta uma largura de pista por volta). */
    private void loopPt(Track t, float th, float u) {
        int i = t.loopIdx;
        float lat = t.loopDir * Track.loopLat(th) + u;
        float sg = Track.LOOP_R * (float) Math.sin(th);
        lpx = t.px[i] + t.tx[i] * sg + t.nx[i] * lat;
        lpy = t.py[i] + t.ty[i] * sg + t.ny[i] * lat;
        lpz = Track.LOOP_R * (1f - (float) Math.cos(th));
    }

    private int loopLine(int cnt, float x0, float y0, float z0, float x1, float y1, float z1) {
        loopLn[cnt++] = sx(x0, y0); loopLn[cnt++] = sy(x0, y0, z0); loopLn[cnt++] = sx(x1, y1); loopLn[cnt++] = sy(x1, y1, z1);
        return cnt;
    }

    private void loopBatch(Canvas cv, int cnt, float width, int color) {
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(width); p.setColor(color);
        cv.drawLines(loopLn, 0, cnt, p);
    }

    /**
     * Fita do looping: círculo vertical com a largura da pista, em hélice (termina ao lado da entrada), com piso de tela de metal
     * (fios e travessas), trilhos laranja e apoios; o carro aparece através dela.
     */
    private void drawLoop(Canvas cv, Track t) {
        int i = t.loopIdx;
        float hw = t.halfW, R = Track.LOOP_R, dirSh = t.loopDir * Track.LOOP_SHIFT;
        float mx = t.px[i] + t.nx[i] * dirSh * 0.5f, my = t.py[i] + t.ny[i] * dirSh * 0.5f;
        float cx = sx(mx, my), cy = sy(mx, my, R);
        if (cx < -42 * S || cx > W + 42 * S || cy < -30 * S || cy > H + 30 * S) return;
        final int N = LOOP_N;
        final float TWO_PI = 2f * (float) Math.PI;
        // faixas de aviso na reta de entrada (amarelas) e de saída (verdes), de lado a lado da pista
        for (int k = 0; k < 4; k++) {
            float d0 = -11f + k * 2.4f;
            float ax = t.px[i] + t.tx[i] * d0, ay = t.py[i] + t.ty[i] * d0;
            float bx = t.tx[i] * 1.2f, by = t.ty[i] * 1.2f, wx = t.nx[i] * hw, wy = t.ny[i] * hw;
            poly(cv, 0xCCFFC107, sx(ax - wx, ay - wy), sy(ax - wx, ay - wy, 0), sx(ax + wx, ay + wy), sy(ax + wx, ay + wy, 0), sx(ax + wx + bx, ay + wy + by), sy(ax + wx + bx, ay + wy + by, 0), sx(ax - wx + bx, ay - wy + by), sy(ax - wx + bx, ay - wy + by, 0));
            d0 = 3f + k * 2.4f;
            ax = t.px[i] + t.nx[i] * dirSh + t.tx[i] * d0; ay = t.py[i] + t.ny[i] * dirSh + t.ty[i] * d0;
            poly(cv, 0xCC69F0AE, sx(ax - wx, ay - wy), sy(ax - wx, ay - wy, 0), sx(ax + wx, ay + wy), sy(ax + wx, ay + wy, 0), sx(ax + wx + bx, ay + wy + by), sy(ax + wx + bx, ay + wy + by, 0), sx(ax - wx + bx, ay - wy + by), sy(ax - wx + bx, ay - wy + by, 0));
        }
        // apoios do chão até os trilhos
        int cnt = 0;
        for (int k = 1; k < 8; k++) {
            if (k == 3 || k == 5) continue;
            float th = k * (float) Math.PI / 4f;
            loopPt(t, th, -hw); float ax = lpx, ay = lpy, az = lpz;
            cnt = loopLine(cnt, ax, ay, az, ax, ay, 0f);
            loopPt(t, th, hw); ax = lpx; ay = lpy; az = lpz;
            cnt = loopLine(cnt, ax, ay, az, ax, ay, 0f);
        }
        loopBatch(cv, cnt, 0.5f * S, 0xFF1E2327);
        // tela: enchimento muito transparente (um só polígono, sem somar a transparência onde a fita se sobrepõe)
        path.rewind();
        for (int k = 0; k <= N; k++) { loopPt(t, TWO_PI * k / N, -hw); float px_ = sx(lpx, lpy), py_ = sy(lpx, lpy, lpz); if (k == 0) path.moveTo(px_, py_); else path.lineTo(px_, py_); }
        for (int k = N; k >= 0; k--) { loopPt(t, TWO_PI * k / N, hw); path.lineTo(sx(lpx, lpy), sy(lpx, lpy, lpz)); }
        path.close();
        p.setStyle(Paint.Style.FILL); p.setColor(0x9038424A); cv.drawPath(path, p); texOver(cv, T_METAL, 0f, true);
        // travessas e fios longitudinais
        cnt = 0;
        for (int k = 0; k <= N; k++) {
            float th = TWO_PI * k / N;
            loopPt(t, th, -hw); float ax = lpx, ay = lpy, az = lpz;
            loopPt(t, th, hw);
            cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz);
        }
        for (int w = 1; w <= 4; w++) {
            float u = -hw + 2f * hw * w / 5f;
            loopPt(t, 0f, u); float ax = lpx, ay = lpy, az = lpz;
            for (int k = 1; k <= N; k++) {
                loopPt(t, TWO_PI * k / N, u);
                cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz);
                ax = lpx; ay = lpy; az = lpz;
            }
        }
        loopBatch(cv, cnt, 0.2f * S, 0xFF2B3238);
        loopBatch(cv, cnt, 0.07f * S, 0xFF6F7D88);
        // trilhos laterais
        cnt = 0;
        for (int side = -1; side <= 1; side += 2) {
            loopPt(t, 0f, side * hw); float ax = lpx, ay = lpy, az = lpz;
            for (int k = 1; k <= N; k++) {
                loopPt(t, TWO_PI * k / N, side * hw);
                cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz);
                ax = lpx; ay = lpy; az = lpz;
            }
        }
        loopBatch(cv, cnt, 1.5f * S, 0xFF1B2024);
        loopBatch(cv, cnt, 0.8f * S, 0xFF6B7A86);
        loopBatch(cv, cnt, 0.22f * S, 0xFFC5D0D8);
        p.setStyle(Paint.Style.FILL);
    }


    // ---------------------------------------------------------------- pista de dois níveis: fitas de transição
    private final float[] tlg = new float[12];
    static final int TL_N = 54;

    private void tlPt(boolean b, float q, float u) {
        Track.tlFrame(b, q, u, tlg);
        lpx = tlg[0]; lpy = tlg[1]; lpz = tlg[2];
    }

    /** Faixa de aviso (largura da pista, 1,2 m de comprimento) na reta da amostra i, d0 metros adiante dela (negativo = atrás). */
    private void tlStripe(Canvas cv, Track t, int i, float d0, int color) {
        float hw = t.halfW, z = t.rampZ[i];
        float ax = t.px[i] + t.tx[i] * d0, ay = t.py[i] + t.ty[i] * d0, bx = t.tx[i] * 1.2f, by = t.ty[i] * 1.2f, wx = t.nx[i] * hw, wy = t.ny[i] * hw;
        poly(cv, color, sx(ax - wx, ay - wy), sy(ax - wx, ay - wy, z), sx(ax + wx, ay + wy), sy(ax + wx, ay + wy, z), sx(ax + wx + bx, ay + wy + by), sy(ax + wx + bx, ay + wy + by, z), sx(ax - wx + bx, ay - wy + by), sy(ax - wx + bx, ay - wy + by, z));
    }

    /**
     * Fitas das duas transições (meio-parafuso + meio-looping) com a mesma tela de metal e os mesmos trilhos do looping e do parafuso;
     * faixas amarelas antes de cada entrada e verdes depois de cada saída. O carro aparece através da tela.
     */
    private void drawTL(Canvas cv, Track t) {
        float hw = t.halfW;
        final int N = TL_N;
        for (int b = 0; b < 2; b++) {
            if (t.tlEntry[b] < 0) continue;
            for (int k = 0; k < 4; k++) { tlStripe(cv, t, t.tlEntry[b], -11f + k * 2.4f, 0xCCFFC107); tlStripe(cv, t, t.tlExit[b], 3f + k * 2.4f, 0xCC69F0AE); }
            boolean bb = b == 1;
            tlPt(bb, Track.TL_Q * 0.5f, 0f);
            float cx = sx(lpx, lpy), cy = sy(lpx, lpy, lpz);
            if (cx < -64 * S || cx > W + 64 * S || cy < -64 * S || cy > H + 64 * S) continue;
            path.rewind();   // tela: um só polígono translúcido (a transparência não soma onde a fita se sobrepõe na tela)
            for (int k = 0; k <= N; k++) { tlPt(bb, Track.TL_Q * k / N, -hw); float px_ = sx(lpx, lpy), py_ = sy(lpx, lpy, lpz); if (k == 0) path.moveTo(px_, py_); else path.lineTo(px_, py_); }
            for (int k = N; k >= 0; k--) { tlPt(bb, Track.TL_Q * k / N, hw); path.lineTo(sx(lpx, lpy), sy(lpx, lpy, lpz)); }
            path.close();
            p.setStyle(Paint.Style.FILL); p.setColor(0x9038424A); cv.drawPath(path, p); texOver(cv, T_METAL, 0f, true);
            int cnt = 0;
            for (int k = 0; k <= N; k++) {   // travessas
                tlPt(bb, Track.TL_Q * k / N, -hw); float ax = lpx, ay = lpy, az = lpz;
                tlPt(bb, Track.TL_Q * k / N, hw);
                cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz);
            }
            for (int w = 1; w <= 4; w++) {   // fios longitudinais
                float u = -hw + 2f * hw * w / 5f;
                tlPt(bb, 0f, u); float ax = lpx, ay = lpy, az = lpz;
                for (int k = 1; k <= N; k++) { tlPt(bb, Track.TL_Q * k / N, u); cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz); ax = lpx; ay = lpy; az = lpz; }
            }
            loopBatch(cv, cnt, 0.2f * S, 0xFF2B3238);
            loopBatch(cv, cnt, 0.07f * S, 0xFF6F7D88);
            cnt = 0;
            for (int sd = -1; sd <= 1; sd += 2) {   // trilhos laterais
                tlPt(bb, 0f, sd * hw); float ax = lpx, ay = lpy, az = lpz;
                for (int k = 1; k <= N; k++) { tlPt(bb, Track.TL_Q * k / N, sd * hw); cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz); ax = lpx; ay = lpy; az = lpz; }
            }
            loopBatch(cv, cnt, 1.5f * S, 0xFF1B2024);
            loopBatch(cv, cnt, 0.8f * S, 0xFF6B7A86);
            loopBatch(cv, cnt, 0.22f * S, 0xFFC5D0D8);
            p.setStyle(Paint.Style.FILL);
        }
    }

    // ---------------------------------------------------------------- parafuso
    private final float[] scf = new float[9];
    static final int SCREW_N = 64;

    private void screwPt(Track t, float x, float u) {
        int i = t.screwIdx;
        Track.screwFrame(x, u, t.screwDir, t.screwTurns, scf);
        lpx = t.px[i] + t.tx[i] * scf[0] + t.nx[i] * scf[1];
        lpy = t.py[i] + t.ty[i] * scf[0] + t.ny[i] * scf[1];
        lpz = scf[2];
    }

    /** Fita do parafuso: mesma tela de metal do looping, mas girando em torno do eixo da reta. */
    private void drawScrew(Canvas cv, Track t) {
        int i = t.screwIdx;
        float hw = t.halfW, L = Track.screwLen(t.screwTurns), A = Track.screwAdv(t.screwTurns);
        float mx = t.px[i] + t.tx[i] * A * 0.5f, my = t.py[i] + t.ty[i] * A * 0.5f;
        float cx = sx(mx, my), cy = sy(mx, my, 9f);
        if (cx < -60 * S || cx > W + 60 * S || cy < -50 * S || cy > H + 50 * S) return;
        final int N = SCREW_N;
        float wx = t.nx[i] * hw, wy = t.ny[i] * hw;
        for (int k = 0; k < 4; k++) {   // faixas de aviso na entrada (amarelas) e na saída (verdes)
            float d0 = -11f + k * 2.4f, bx = t.tx[i] * 1.2f, by = t.ty[i] * 1.2f;
            float ax = t.px[i] + t.tx[i] * d0, ay = t.py[i] + t.ty[i] * d0;
            poly(cv, 0xCCFFC107, sx(ax - wx, ay - wy), sy(ax - wx, ay - wy, 0), sx(ax + wx, ay + wy), sy(ax + wx, ay + wy, 0), sx(ax + wx + bx, ay + wy + by), sy(ax + wx + bx, ay + wy + by, 0), sx(ax - wx + bx, ay - wy + by), sy(ax - wx + bx, ay - wy + by, 0));
            ax = t.px[i] + t.tx[i] * (A + 3f + k * 2.4f); ay = t.py[i] + t.ty[i] * (A + 3f + k * 2.4f);
            poly(cv, 0xCC69F0AE, sx(ax - wx, ay - wy), sy(ax - wx, ay - wy, 0), sx(ax + wx, ay + wy), sy(ax + wx, ay + wy, 0), sx(ax + wx + bx, ay + wy + by), sy(ax + wx + bx, ay + wy + by, 0), sx(ax - wx + bx, ay - wy + by), sy(ax - wx + bx, ay - wy + by, 0));
        }
        int cnt = 0;
        for (int k = 4; k < N; k += 6) {   // apoios dos trilhos até o chão
            float x = L * k / N;
            for (int sd = -1; sd <= 1; sd += 2) {
                screwPt(t, x, sd * hw);
                if (lpz > 1.2f) cnt = loopLine(cnt, lpx, lpy, lpz, lpx, lpy, 0f);
            }
        }
        loopBatch(cv, cnt, 0.5f * S, 0xFF1E2327);
        path.rewind();
        for (int k = 0; k <= N; k++) { screwPt(t, L * k / N, -hw); float px_ = sx(lpx, lpy), py_ = sy(lpx, lpy, lpz); if (k == 0) path.moveTo(px_, py_); else path.lineTo(px_, py_); }
        for (int k = N; k >= 0; k--) { screwPt(t, L * k / N, hw); path.lineTo(sx(lpx, lpy), sy(lpx, lpy, lpz)); }
        path.close();
        p.setStyle(Paint.Style.FILL); p.setColor(0x9038424A); cv.drawPath(path, p); texOver(cv, T_METAL, 0f, true);
        cnt = 0;
        for (int k = 0; k <= N; k++) {   // travessas
            screwPt(t, L * k / N, -hw); float ax = lpx, ay = lpy, az = lpz;
            screwPt(t, L * k / N, hw);
            cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz);
        }
        for (int w = 1; w <= 4; w++) {   // fios longitudinais
            float u = -hw + 2f * hw * w / 5f;
            screwPt(t, 0f, u); float ax = lpx, ay = lpy, az = lpz;
            for (int k = 1; k <= N; k++) { screwPt(t, L * k / N, u); cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz); ax = lpx; ay = lpy; az = lpz; }
        }
        loopBatch(cv, cnt, 0.2f * S, 0xFF2B3238);
        loopBatch(cv, cnt, 0.07f * S, 0xFF6F7D88);
        cnt = 0;
        for (int sd = -1; sd <= 1; sd += 2) {   // trilhos laranja
            screwPt(t, 0f, sd * hw); float ax = lpx, ay = lpy, az = lpz;
            for (int k = 1; k <= N; k++) { screwPt(t, L * k / N, sd * hw); cnt = loopLine(cnt, ax, ay, az, lpx, lpy, lpz); ax = lpx; ay = lpy; az = lpz; }
        }
        loopBatch(cv, cnt, 1.5f * S, 0xFF1B2024);
        loopBatch(cv, cnt, 0.8f * S, 0xFF6B7A86);
        loopBatch(cv, cnt, 0.22f * S, 0xFFC5D0D8);
        p.setStyle(Paint.Style.FILL);
    }

    /** Carro no parafuso: frente = tangente da trajetória, teto = normal da fita (quadro de Track.screwFrame levado para o mundo). */
    private void drawScrewCar(Canvas cv, Track t, float x, float y, float z, float yaw, Car c, double now) {
        int i = t.screwIdx;
        Track.screwFrame(c.screwX, 0f, t.screwDir, t.screwTurns, scf);
        aT[0] = t.tx[i] * scf[3] + t.nx[i] * scf[4]; aT[1] = t.ty[i] * scf[3] + t.ny[i] * scf[4]; aT[2] = scf[5];
        aU[0] = t.tx[i] * scf[6] + t.nx[i] * scf[7]; aU[1] = t.ty[i] * scf[6] + t.ny[i] * scf[7]; aU[2] = scf[8];
        aN[0] = aU[1] * aT[2] - aU[2] * aT[1]; aN[1] = aU[2] * aT[0] - aU[0] * aT[2]; aN[2] = aU[0] * aT[1] - aU[1] * aT[0];
        tiltedBody(cv, x, y, z, yaw, c, now);
    }

    // caixas orientadas com inclinação (carro no looping)
    private final float[] tfx = new float[8 * 64], tfd = new float[64];
    private final int[] tfc = new int[64];
    private int tfn;
    private final float[] tvx = new float[8], tvy = new float[8], tvz = new float[8];
    private static final int[][] BOXF = {{0, 1, 2, 3}, {4, 5, 6, 7}, {0, 1, 5, 4}, {3, 2, 6, 7}, {0, 3, 7, 4}, {1, 2, 6, 5}};

    /** Acrescenta as faces visíveis de uma caixa (eixos ex,ey,ez em mundo; a,b,c = meias medidas). */
    private void tbox(float cx, float cy, float cz, float[] ex, float[] ey, float[] ez, float a, float b, float c, int color) {
        final float KZ = 2f * AY / 0.95f;
        for (int v = 0; v < 8; v++) {
            float sa = (v & 1) == 0 ? -a : a, sb = (v & 2) == 0 ? -b : b, sc = (v & 4) == 0 ? -c : c;
            tvx[v] = cx + ex[0] * sa + ey[0] * sb + ez[0] * sc; tvy[v] = cy + ex[1] * sa + ey[1] * sb + ez[1] * sc; tvz[v] = cz + ex[2] * sa + ey[2] * sb + ez[2] * sc;
        }
        for (int ax = 0; ax < 3; ax++) for (int sgn = -1; sgn <= 1; sgn += 2) {
            float[] e = ax == 0 ? ex : ax == 1 ? ey : ez;
            float vis = (e[0] + e[1] + e[2] * KZ) * sgn;
            if (vis <= 0.001f) continue;
            if (tfn >= 64) return;
            float dx = 0, dy = 0, dz = 0;
            // vértices da face, em ordem de contorno
            int[] f = ax == 0 ? (sgn > 0 ? FACE_X1 : FACE_X0) : ax == 1 ? (sgn > 0 ? FACE_Y1 : FACE_Y0) : (sgn > 0 ? FACE_Z1 : FACE_Z0);
            for (int k = 0; k < 4; k++) {
                tfx[tfn * 8 + k * 2] = sx(tvx[f[k]], tvy[f[k]]); tfx[tfn * 8 + k * 2 + 1] = sy(tvx[f[k]], tvy[f[k]], tvz[f[k]]);
                dx += tvx[f[k]]; dy += tvy[f[k]]; dz += tvz[f[k]];
            }
            float lit = 0.62f + 0.38f * Math.max(0f, (e[0] * -0.35f + e[1] * 0.2f + e[2] * 0.9f) * sgn);
            tfd[tfn] = (dx + dy) / 4f + dz / 4f * KZ;
            tfc[tfn] = shade(color, lit);
            tfn++;
        }
    }
    private static final int[] FACE_X0 = {0, 2, 6, 4}, FACE_X1 = {1, 3, 7, 5}, FACE_Y0 = {0, 1, 5, 4}, FACE_Y1 = {2, 3, 7, 6}, FACE_Z0 = {0, 1, 3, 2}, FACE_Z1 = {4, 5, 7, 6};

    private final float[] aT = new float[3], aN = new float[3], aU = new float[3], ctr = new float[3];

    /** Parte (caixa) do carro em coordenadas locais: centro (lx,ly,lz) e meias medidas. */
    private void part(float x, float y, float z, float lx, float ly, float lz, float a, float b, float c, int color) {
        float wx = x + aT[0] * lx + aN[0] * ly + aU[0] * lz, wy = y + aT[1] * lx + aN[1] * ly + aU[1] * lz, wz = z + aT[2] * lx + aN[2] * ly + aU[2] * lz;
        tbox(wx, wy, wz, aT, aN, aU, a, b, c, color);
    }

    /**
     * Carro simplificado na fita do looping (pitch = θ), com faces ordenadas por profundidade. Quadro da hélice: a frente é a tangente
     * (R·cosθ ao longo da reta, ℓ'(θ) para o lado, R·senθ para cima) e o teto é a normal da fita (−senθ ao longo da reta, cosθ para cima).
     */
    private void drawTiltedCar(Canvas cv, float x, float y, float z, float yaw, float pitch, int dir, Car c, double now) {
        float cy_ = (float) Math.cos(yaw), sy_ = (float) Math.sin(yaw), cp = (float) Math.cos(pitch), sp_ = (float) Math.sin(pitch);
        float ld = Track.loopLatD(pitch) * dir, R = Track.LOOP_R, k = 1f / (float) Math.sqrt(R * R + ld * ld);
        float fT = R * cp * k, fN = ld * k, fZ = R * sp_ * k;   // frente, no sistema (reta, esquerda, cima)
        aT[0] = cy_ * fT - sy_ * fN; aT[1] = sy_ * fT + cy_ * fN; aT[2] = fZ;
        aU[0] = -cy_ * sp_; aU[1] = -sy_ * sp_; aU[2] = cp;
        aN[0] = aU[1] * aT[2] - aU[2] * aT[1]; aN[1] = aU[2] * aT[0] - aU[0] * aT[2]; aN[2] = aU[0] * aT[1] - aU[1] * aT[0];   // esquerda = cima × frente
        tiltedBody(cv, x, y, z, yaw, c, now);
    }

    /** Carro numa transição da pista de dois níveis: frente, teto e lateral vêm do quadro da fita (Track.tlFrame) na posição q = screwX. */
    private final float[] tlf = new float[12];
    private void drawTLCar(Canvas cv, float x, float y, float z, float yaw, Car c, double now) {
        Track.tlFrame(c.tlB, c.screwX, 0f, tlf);
        aT[0] = tlf[3]; aT[1] = tlf[4]; aT[2] = tlf[5];
        aU[0] = tlf[6]; aU[1] = tlf[7]; aU[2] = tlf[8];
        aN[0] = tlf[9]; aN[1] = tlf[10]; aN[2] = tlf[11];
        tiltedBody(cv, x, y, z, yaw, c, now);
    }

    /** Carro deitado no plano da curva inclinada: o teto acompanha a normal da pista e as quatro rodas ficam sobre ela. */
    private void drawBankedCar(Canvas cv, float x, float y, float z, float yaw, float slope, float nx, float ny, Car c, double now) {
        float cy_ = (float) Math.cos(yaw), sy_ = (float) Math.sin(yaw);
        float ul = (float) Math.sqrt(1f + slope * slope);
        aU[0] = -slope * nx / ul; aU[1] = -slope * ny / ul; aU[2] = 1f / ul;
        float f0x = cy_, f0y = sy_, f0z = slope * (cy_ * nx + sy_ * ny);
        float dot = f0x * aU[0] + f0y * aU[1] + f0z * aU[2];
        float tx_ = f0x - dot * aU[0], ty_ = f0y - dot * aU[1], tz_ = f0z - dot * aU[2], tl = (float) Math.sqrt(tx_ * tx_ + ty_ * ty_ + tz_ * tz_);
        aT[0] = tx_ / tl; aT[1] = ty_ / tl; aT[2] = tz_ / tl;
        aN[0] = aU[1] * aT[2] - aU[2] * aT[1]; aN[1] = aU[2] * aT[0] - aU[0] * aT[2]; aN[2] = aU[0] * aT[1] - aU[1] * aT[0];
        tiltedBody(cv, x, y, z, yaw, c, now);
    }

    /**
     * Corpo do carro no referencial inclinado já em aT/aN/aU. Com o teto voltado para a câmera usa o modelo completo (CarArt);
     * de cabeça para baixo (topo do looping) usa o modelo de caixas, que ordena as faces por profundidade.
     */
    private void tiltedBody(Canvas cv, float x, float y, float z, float yaw, Car c, double now) {
        final float kz = 2f * AY / 0.95f;
        if (aU[0] + aU[1] + aU[2] * kz > -9f) {
            try {
                art.spinA = c.spinA; art.wheelA = c.wheelA; art.heat = c.barrelHeat;
                art.drawTilted(cv, x, y, z, yaw, c.lo, c.color, now, c.invuln > 0 && ((int) (now * 12) % 2 == 0), aT, aN, aU);
                return;
            } catch (RuntimeException e) { fault("carro inclinado", e); }
        }
        carBoxes(cv, x, y, z, c, now);
    }

    private void carBoxes(Canvas cv, float x, float y, float z, Car c, double now) {
        CarArt.Spec sp = CarArt.spec(c.ch);
        tfn = 0;
        float L = sp.L, bw = sp.W * sp.bwF, hb = sp.hb, ride = sp.ride + 0.2f;
        int body = c.invuln > 0 && ((int) (now * 12) % 2 == 0) ? 0xFFFFFFFF : c.ch.color;
        part(x, y, z, 0, 0, ride + hb / 2, L / 2, bw / 2, hb / 2, body);                                 // carroceria
        part(x, y, z, -0.06f * L, 0, ride + hb + hb * 0.32f, 0.22f * L, bw * 0.4f, hb * 0.32f, shade(body, 0.92f));   // cabine
        part(x, y, z, -0.06f * L, 0, ride + hb + hb * 0.42f, 0.225f * L, bw * 0.41f, hb * 0.14f, 0xFF263238);          // vidros
        part(x, y, z, 0.28f * L, 0, ride + hb + 0.04f, 0.2f * L, bw * 0.13f, 0.04f, c.color);                          // faixa da cor do piloto
        if (c.lo.weapon[0] >= 0) part(x, y, z, 0.05f * L, 0, ride + hb + hb * 0.85f, 0.12f * L, 0.18f, 0.12f, 0xFF212121);
        // para-choques, faróis e lanternas
        part(x, y, z, L / 2, 0, ride + hb * 0.28f, 0.1f, bw / 2, hb * 0.2f, 0xFF546E7A);
        part(x, y, z, -L / 2, 0, ride + hb * 0.28f, 0.1f, bw / 2, hb * 0.2f, 0xFF455A64);
        for (int sd = -1; sd <= 1; sd += 2) {
            part(x, y, z, L / 2, sd * bw * 0.32f, ride + hb * 0.68f, 0.06f, 0.22f, 0.13f, 0xFFFFF59D);
            part(x, y, z, -L / 2, sd * bw * 0.32f, ride + hb * 0.68f, 0.06f, 0.22f, 0.12f, 0xFFE53935);
        }
        float wr = Math.min(sp.wheelR, 0.8f) * 0.55f, ww = sp.wheelW * 0.5f;
        if (sp.hover) {
            // sem rodas (eixos = 0): duas saias de ar luminosas, uma de cada lado, sob a carroceria
            for (int sd = -1; sd <= 1; sd += 2)
                part(x, y, z, 0, sd * (bw / 2 - 0.05f), ride * 0.5f, L * 0.4f, 0.26f, Math.max(0.2f, ride * 0.45f), 0xFF00B8D4);
        } else {
            if (sp.tracks) {   // meia-lagarta: esteiras laterais
                float xa = sp.trackA * L, xb = sp.trackB * L, th = Math.min(sp.wheelR, 1f) * 0.9f;
                for (int sd = -1; sd <= 1; sd += 2)
                    part(x, y, z, (xa + xb) / 2f, sd * (sp.W / 2f - 0.34f), th / 2f, (xb - xa) / 2f, 0.34f, th / 2f, 0xFF263238);
            }
            // os chassis têm 0 (hover), 1 (meia-lagarta), 2 ou 3 (caminhão) eixos: nunca assumir 2
            for (int ax = 0; ax < sp.axles.length; ax++) for (int sd = -1; sd <= 1; sd += 2)
                { part(x, y, z, sp.axles[ax] * L, sd * (bw / 2 + ww * 0.3f), wr, wr, ww / 2, wr, 0xFF111111);
                  part(x, y, z, sp.axles[ax] * L, sd * (bw / 2 + ww * 0.3f + ww * 0.5f), wr, wr * 0.5f, 0.03f, wr * 0.5f, 0xFF90A4AE); }
        }
        // ordena (inserção) e desenha
        for (int i = 1; i < tfn; i++) {
            float d = tfd[i]; int col = tfc[i];
            float f0 = tfx[i * 8], f1 = tfx[i * 8 + 1], f2 = tfx[i * 8 + 2], f3 = tfx[i * 8 + 3], f4 = tfx[i * 8 + 4], f5 = tfx[i * 8 + 5], f6 = tfx[i * 8 + 6], f7 = tfx[i * 8 + 7];
            int j = i - 1;
            while (j >= 0 && tfd[j] > d) {
                System.arraycopy(tfx, j * 8, tfx, (j + 1) * 8, 8); tfd[j + 1] = tfd[j]; tfc[j + 1] = tfc[j]; j--;
            }
            tfx[(j + 1) * 8] = f0; tfx[(j + 1) * 8 + 1] = f1; tfx[(j + 1) * 8 + 2] = f2; tfx[(j + 1) * 8 + 3] = f3;
            tfx[(j + 1) * 8 + 4] = f4; tfx[(j + 1) * 8 + 5] = f5; tfx[(j + 1) * 8 + 6] = f6; tfx[(j + 1) * 8 + 7] = f7;
            tfd[j + 1] = d; tfc[j + 1] = col;
        }
        for (int i = 0; i < tfn; i++)
            poly(cv, tfc[i], tfx[i * 8], tfx[i * 8 + 1], tfx[i * 8 + 2], tfx[i * 8 + 3], tfx[i * 8 + 4], tfx[i * 8 + 5], tfx[i * 8 + 6], tfx[i * 8 + 7]);
    }

    // ---------------------------------------------------------------- Globo da Morte
    private static float[] GSEG;   // segmentos da gaiola (esfera unitária): ax,ay,az,bx,by,bz
    private float[] gfar = new float[0], gnear = new float[0];

    private static void buildGlobe() {
        java.util.ArrayList<float[]> l = new java.util.ArrayList<>();
        int MER = 8, SEGM = 32;
        for (int m = 0; m < MER; m++) {
            double ph = Math.PI * m / MER;
            for (int k = 0; k < SEGM; k++) {
                double a0 = 2 * Math.PI * k / SEGM, a1 = 2 * Math.PI * (k + 1) / SEGM;
                l.add(new float[]{(float) (Math.cos(a0) * Math.cos(ph)), (float) (Math.cos(a0) * Math.sin(ph)), (float) Math.sin(a0),
                        (float) (Math.cos(a1) * Math.cos(ph)), (float) (Math.cos(a1) * Math.sin(ph)), (float) Math.sin(a1)});
            }
        }
        for (int la = -2; la <= 2; la++) {
            double lat = Math.toRadians(la * 30), r = Math.cos(lat), zz = Math.sin(lat);
            for (int k = 0; k < 36; k++) {
                double a0 = 2 * Math.PI * k / 36, a1 = 2 * Math.PI * (k + 1) / 36;
                l.add(new float[]{(float) (r * Math.cos(a0)), (float) (r * Math.sin(a0)), (float) zz, (float) (r * Math.cos(a1)), (float) (r * Math.sin(a1)), (float) zz});
            }
        }
        GSEG = new float[l.size() * 6];
        for (int i = 0; i < l.size(); i++) System.arraycopy(l.get(i), 0, GSEG, i * 6, 6);
    }

    private void globeLines(Canvas cv, Track t, boolean near) {
        if (GSEG == null) buildGlobe();
        final float R = Car.GLOBE_R, KZ = 2f * AY / 0.95f, cx = t.px[0], cy = t.py[0];
        int ns = GSEG.length / 6;
        if (gfar.length < ns * 4) { gfar = new float[ns * 4]; gnear = new float[ns * 4]; }
        float[] out = near ? gnear : gfar;
        int cnt = 0;
        for (int i = 0; i < ns; i++) {
            int o = i * 6;
            float ax = GSEG[o], ay = GSEG[o + 1], az = GSEG[o + 2], bx = GSEG[o + 3], by = GSEG[o + 4], bz = GSEG[o + 5];
            boolean isNear = (ax + bx) + (ay + by) + (az + bz) * KZ > 0f;
            if (isNear != near) continue;
            out[cnt++] = sx(cx + ax * R, cy + ay * R); out[cnt++] = sy(cx + ax * R, cy + ay * R, R + az * R);
            out[cnt++] = sx(cx + bx * R, cy + by * R); out[cnt++] = sy(cx + bx * R, cy + by * R, R + bz * R);
        }
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth((near ? 0.12f : 0.1f) * S); p.setColor(near ? 0x88ECEFF1 : 0x88607D8B);
        cv.drawLines(out, 0, cnt, p);
        p.setStyle(Paint.Style.FILL);
    }

    private void drawGlobeBack(Canvas cv, Track t) {
        float cx = t.px[0], cy = t.py[0], R = Car.GLOBE_R;
        p.setStyle(Paint.Style.FILL); p.setColor(0x55000000);
        float sx0 = sx(cx, cy), sy0 = sy(cx, cy, 0);
        oval(cv, sx0 - R * 1.3f * S, sy0 - R * 0.62f * S, sx0 + R * 1.3f * S, sy0 + R * 0.62f * S);
        p.setColor(0xFF37474F); oval(cv, sx0 - 3.2f * S, sy0 - 1.6f * S, sx0 + 3.2f * S, sy0 + 1.6f * S);   // base
        globeLines(cv, t, false);
    }

    private void drawGlobeFront(Canvas cv, Track t) { globeLines(cv, t, true); }

    private void drawGlobeCar(Canvas cv, Car c, double now) {
        float ux = c.iux, uy = c.iuy, uz = c.iuz;           // teto voltado ao centro
        float tx = c.ihx, ty = c.ihy, tz = c.ihz, d = tx * ux + ty * uy + tz * uz;
        tx -= d * ux; ty -= d * uy; tz -= d * uz;
        float tl = (float) Math.sqrt(tx * tx + ty * ty + tz * tz);
        if (tl < 1e-4f) { tx = 1; ty = 0; tz = 0; tl = 1; }
        tx /= tl; ty /= tl; tz /= tl;
        aT[0] = tx; aT[1] = ty; aT[2] = tz; aU[0] = ux; aU[1] = uy; aU[2] = uz;
        aN[0] = uy * tz - uz * ty; aN[1] = uz * tx - ux * tz; aN[2] = ux * ty - uy * tx;
        carBoxes(cv, c.ix, c.iy, c.iz, c, now);
        float cx = sx(c.ix + ux, c.iy + uy), cy = sy(c.ix + ux, c.iy + uy, c.iz + uz);
        if (c.shieldT > 0) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.5f * dp); p.setColor(0xAA40C4FF); cv.drawCircle(cx, cy, 5f * S, p); p.setStyle(Paint.Style.FILL); }
        if (emit && c.nitroT > 0) for (int i = 0; i < 2; i++) spark(c.ix - tx * 3.4f + ux * 0.6f, c.iy - ty * 3.4f + uy * 0.6f, c.iz - tz * 3.4f + uz * 0.6f, c.nitroLvl >= 2 ? 0xFFFFB300 : 0xFF40C4FF, c.vx * 0.5f, c.vy * 0.5f, 0.18f, 1.1f);
        if (emit && c.hp < c.maxHp * 0.3f && rnd.nextInt(3) == 0) spark(c.ix + ux, c.iy + uy, c.iz + uz, 0xFF424242, 0, 0, 0.8f, 1.1f);
        if (!c.local) { tp.setTextSize(9 * dp); tp.setTextAlign(Paint.Align.CENTER); tp.setColor(c.color); cv.drawText(c.name, cx, cy - 5.6f * S, tp); }
    }
    private void pickup(Canvas cv, float cx, float cy, int pt) {
        p.setStyle(Paint.Style.FILL); p.setColor(pt == 0 ? 0xFF66BB6A : pt == 1 ? 0xFFEF5350 : 0xFF29B6F6);
        cv.drawCircle(cx, cy, 1.3f * S, p);
        tp.setColor(0xFFFFFFFF); tp.setTextAlign(Paint.Align.CENTER); tp.setTextSize(1.7f * S);
        cv.drawText(pt == 0 ? "$" : pt == 1 ? "+" : "A", cx, cy + 0.6f * S, tp);
    }

    // ---------------------------------------------------------------- pista-tubo
    private static final int TK = 16; private Track tubeFor; private float[] tpt, tdep; private int tns; private Integer[] tord; private float[] tln = new float[0];
    /** Anéis do tubo a cada 5 m: TK pontos por anel (0 = piso, crescendo para o lado L), e a ordem dos trechos do fundo para a frente. */
    private void buildTube(Track t) {
        tubeFor = t; Tubo b = t.tubo; tns = Math.round(b.len / 5f); tpt = new float[tns * TK * 3]; tdep = new float[tns]; tord = new Integer[tns]; float[] q = new float[15]; final float KZ = 2f * AY / 0.95f;
        for (int i = 0; i < tns; i++) {
            b.at(i * b.len / tns, q); tdep[i] = q[0] + q[1] + q[2] * KZ; tord[i] = i;
            for (int k = 0; k < TK; k++) { double a = 2 * Math.PI * k / TK; float sa = (float) Math.sin(a), ca = (float) Math.cos(a); for (int j = 0; j < 3; j++) tpt[(i * TK + k) * 3 + j] = q[j] + Tubo.R * (q[9 + j] * sa - q[6 + j] * ca); }
        }
        java.util.Arrays.sort(tord, (x, y) -> Float.compare(tdep[x], tdep[y]));
    }
    /** front = false: metade de trás do tubo, com o piso e a parede cheios; true: a metade voltada para a câmera, só em linhas finas, para não esconder o carro. */
    private void drawTube(Canvas cv, Track t, Catalog.Planet pl, Car focus, boolean front) {
        if (tubeFor != t) buildTube(t); final float KZ = 2f * AY / 0.95f; int fi = (int) (focus.ts / t.tubo.len * tns), cnt = 0; if (tln.length < tns * TK * 8) tln = new float[tns * TK * 8];
        for (int pass = front ? 1 : 0; pass < 2; pass++) for (int o = 0; o < tns; o++) {   // primeiro as outras retas, depois o trecho do carro
            int i = tord[o], j = (i + 1) % tns, d = Math.abs(((i - fi) % tns + tns + tns / 2) % tns - tns / 2); if ((d < 26 ? 1 : 0) != pass) continue;
            int c0 = i * TK * 3, c1 = j * TK * 3; float mx = sx(tpt[c0], tpt[c0 + 1]), my = sy(tpt[c0], tpt[c0 + 1], tpt[c0 + 2]); if (mx < -30 * S || mx > W + 30 * S || my < -30 * S || my > H + 34 * S) continue;
            float ox = 0, oy = 0, oz = 0; for (int k = 0; k < TK; k += TK / 2) { ox += tpt[c0 + k * 3] * .5f; oy += tpt[c0 + k * 3 + 1] * .5f; oz += tpt[c0 + k * 3 + 2] * .5f; }
            for (int k = 0; k < TK; k++) {
                int e = (k + 1) % TK, a = c0 + k * 3, b = c1 + k * 3, f = c1 + e * 3, g = c0 + e * 3;
                float nx = (tpt[a] + tpt[g]) * .5f - ox, ny = (tpt[a + 1] + tpt[g + 1]) * .5f - oy, nz = (tpt[a + 2] + tpt[g + 2]) * .5f - oz; if ((nx + ny + nz * KZ > 0f) != front && (pass == 1 || front)) continue;
                float ax = sx(tpt[a], tpt[a + 1]), ay = sy(tpt[a], tpt[a + 1], tpt[a + 2]), bx = sx(tpt[b], tpt[b + 1]), by = sy(tpt[b], tpt[b + 1], tpt[b + 2]), gx = sx(tpt[g], tpt[g + 1]), gy = sy(tpt[g], tpt[g + 1], tpt[g + 2]);
                boolean solid = !front && nx + ny + nz * KZ <= 0f && (k < 5 || k >= TK - 5);   // piso e paredes até um pouco acima da metade; o resto é grade
                if (solid) { float fx = sx(tpt[f], tpt[f + 1]), fy = sy(tpt[f], tpt[f + 1], tpt[f + 2]); int m = k < TK / 2 ? k : TK - 1 - k; int col = shade(pl.road, (1.45f - m * 0.13f) * (i % 4 < 2 ? 1f : 0.94f)); poly(cv, col, ax, ay, bx, by, fx, fy, gx, gy); if (k == 0 && i % 4 < 2) line(cv, 0xCCFFFFFF, 0.28f, ax, ay, bx, by); }
                tln[cnt++] = ax; tln[cnt++] = ay; tln[cnt++] = bx; tln[cnt++] = by; if (i % 2 == 0) { tln[cnt++] = ax; tln[cnt++] = ay; tln[cnt++] = gx; tln[cnt++] = gy; }
            }
            if (!front && (o == tns - 1 || cnt > 0)) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(0.09f * S); p.setColor(0x33000000); cv.drawLines(tln, 0, cnt, p); p.setStyle(Paint.Style.FILL); cnt = 0; }
        }
        if (front) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(0.10f * S); p.setColor(0x55CFD8DC); cv.drawLines(tln, 0, cnt, p); p.setStyle(Paint.Style.FILL); return; }
        Tubo b = t.tubo; float[] q = tq;   // setas sobre a trajetória do mergulho
        for (float s = b.dive0 - 32f; s < b.dive1 + 14f; s += 7f) {
            if (Math.abs(s - focus.ts) > 110f) continue; 
            for (int k = 0; k < 6; k++) { float ds = k == 0 ? 3.2f : k == 1 || k == 5 ? 0f : k == 3 ? 1f : -2.2f, w = k == 0 || k == 3 ? 0f : k < 3 ? 1.7f : -1.7f, th = b.path(s + ds) + w / Tubo.R; b.at(s + ds, q); float sa = (float) Math.sin(th) * Tubo.R, ca = (float) Math.cos(th) * Tubo.R, x = q[0] + q[9] * sa - q[6] * ca, y = q[1] + q[10] * sa - q[7] * ca, z = q[2] + q[11] * sa - q[8] * ca; chev[k * 2] = sx(x, y); chev[k * 2 + 1] = sy(x, y, z); }
            poly(cv, s < (b.dive0 + b.dive1) * .5f ? 0xFFFFC107 : 0xFF66E05A, chev);
        }
    }
    private final float[] tq = new float[15], chev = new float[12];
    private void line(Canvas cv, int col, float w, float x0, float y0, float x1, float y1) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w * S); p.setColor(col); cv.drawLine(x0, y0, x1, y1, p); p.setStyle(Paint.Style.FILL); }

    private void drawProp(Canvas cv, float[] pr, int planet) {
        if (pr.length > 6) { drawSign(cv, pr); return; }
        int type = (int) pr[4];
        if (type >= 10) { drawScenery(cv, pr, planet, type - 10); return; }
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
        contactShadow(cv, pr[0], pr[1], pr[2] * 0.85f, 0x3A);
        boxVar = 0.86f + 0.26f * pr[5]; boxFinish = true; boxTexScale = 0.8f;
        boxTex = planet == 2 ? T_ICE : planet == 3 ? T_MUD : planet == 5 ? T_METAL : T_ROCK;
        box(cv, pr[0], pr[1], 0, 0f, pr[2], pr[2], h, col, 1f);
        boxTex = -1; boxFinish = false; boxVar = 1f;
        if (planet == 5 && type != 0) { p.setColor(0x88FFFFFF & col | 0x88000000); }
    }

    /** Pirâmide/cone de 4 faces: base quadrada de lado w em z0, ápice em z0+h. */
    void cone(Canvas cv, float cx, float cy, float z0, float w, float h, int color) {
        float[] ex = {1, -1, -1, 1}, ey = {1, 1, -1, -1};
        for (int pass = 0; pass < 2; pass++) for (int i = 0; i < 4; i++) {
            int j = (i + 1) % 4;
            float mx = (ex[i] + ex[j]) / 2, my = (ey[i] + ey[j]) / 2;
            boolean front = mx + my > 0;
            if (front != (pass == 1)) continue;
            float ax = cx + ex[i] * w / 2, ay = cy + ey[i] * w / 2, bx = cx + ex[j] * w / 2, by = cy + ey[j] * w / 2;
            float lit = 0.6f + 0.4f * Math.max(0f, -mx * 0.5f + my * 0.2f + 0.6f);
            float x0 = sx(ax, ay), y0 = sy(ax, ay, z0), x1 = sx(bx, by), y1 = sy(bx, by, z0), x2 = sx(cx, cy), y2 = sy(cx, cy, z0 + h);
            poly(cv, shade(color, (front ? lit : 0.5f) * boxVar), x0, y0, x1, y1, x2, y2);
            if (!front) continue;
            if (boxTex >= 0 && w >= 1.2f) texAt(cv, boxTex, sx(cx, cy), sy(cx, cy, z0), 0.7f * dp * boxTexScale);
            if (boxFinish && h >= 2f) {   // base escurecida (oclusão do chão)
                float f = 0.28f;
                poly(cv, 0x30000000, x0, y0, x1, y1, x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, x0 + (x2 - x0) * f, y0 + (y2 - y0) * f);
            }
        }
    }

    // acabamento de caixas e cones do cenário e dos obstáculos: textura ancorada no objeto, sombra no pé, chanfro claro no topo e variação de tom
    private int boxTex = -1; private float boxTexScale = 1f, boxVar = 1f; private boolean boxFinish;

    /** Sombra de contato: elipse escura e achatada sob o objeto, deslocada para longe da luz (vem de -x, +y). */
    private void contactShadow(Canvas cv, float x, float y, float rad, int alpha) {
        float cx = sx(x + rad * 0.22f, y - rad * 0.12f), cy = sy(x + rad * 0.22f, y - rad * 0.12f, 0);
        p.setStyle(Paint.Style.FILL); p.setColor(alpha << 24);
        oval(cv, cx - rad * 1.3f * S, cy - rad * 0.62f * S, cx + rad * 1.3f * S, cy + rad * 0.62f * S);
    }

    /** Cenário ao fundo, por planeta. pr = {x, y, largura, altura, tipo+10, aleatório}. */
    private void drawScenery(Canvas cv, float[] pr, int planet, int k) {
        float x = pr[0], y = pr[1], w = pr[2], h = pr[3], rn = pr[5];
        contactShadow(cv, x, y, sceneryR(planet, k, w) * 0.62f, 0x38);
        boxVar = 0.88f + 0.22f * rn; boxFinish = true; boxTexScale = 1.2f;
        boxTex = planet == 0 ? (k == 0 ? T_WALL : T_METAL) : planet == 2 ? T_ICE : planet == 3 ? T_MUD : planet == 5 ? (k == 0 ? T_METAL : T_WALL) : T_ROCK;
        try { drawSceneryBody(cv, pr, planet, k); } finally { boxTex = -1; boxFinish = false; boxVar = 1f; }
    }

    private void drawSceneryBody(Canvas cv, float[] pr, int planet, int k) {
        float x = pr[0], y = pr[1], w = pr[2], h = pr[3], rn = pr[5];
        switch (planet) {
            case 0:   // Chem VI: fundição — chaminés e galpões com janelas em brasa
                if (k == 0) {
                    box(cv, x, y, 0, 0f, w * 0.5f, w * 0.5f, h * 1.3f, 0xFF6D4C41, 1f);
                    box(cv, x, y, h * 1.3f, 0f, w * 0.56f, w * 0.56f, 1.2f, 0xFF212121, 1f);
                    for (int q = 1; q < 5; q++) box(cv, x, y, h * 1.3f * q / 5f, 0f, w * 0.56f, w * 0.56f, 0.4f, 0xFF4E342E, 1f);   // anéis de tijolo
                    box(cv, x + w * 0.4f, y, 0, 0f, 0.5f, 0.5f, h * 1.1f, 0xFF90A4AE, 1f);   // escada de serviço
                    p.setStyle(Paint.Style.FILL); p.setColor(0x55555555);
                    float t0 = (float) (texT * 0.4 + rn * 6) % 1f;
                    for (int q = 0; q < 3; q++) { float tt = (t0 + q / 3f) % 1f; float cx = sx(x, y), cy = sy(x, y, h * 1.3f + 2 + tt * 14); oval(cv, cx - (1.5f + tt * 3) * S, cy - (1f + tt * 2) * S, cx + (1.5f + tt * 3) * S, cy + (1f + tt * 2) * S); }
                } else {
                    box(cv, x, y, 0, 0f, w * 1.6f, w, h * 0.45f, 0xFF546E7A, 1f);
                    box(cv, x, y, h * 0.45f, 0f, w * 1.7f, w * 1.1f, 0.8f, 0xFF37474F, 1f);
                    for (int q = -1; q <= 1; q++) box(cv, x + q * w * 0.4f, y - w * 0.51f, h * 0.12f, 0f, w * 0.22f, 0.2f, h * 0.2f, 0xFFFF9800, 1.3f);
                    for (int q = -2; q <= 2; q++) box(cv, x + q * w * 0.3f, y, h * 0.45f + 0.8f, 0f, w * 0.12f, w * 0.9f, 0.7f, 0xFF263238, 1f);   // telhado de zinco
                    box(cv, x + w * 0.5f, y + w * 0.2f, h * 0.45f + 0.8f, 0f, 1.2f, 1.2f, 2.4f, 0xFF455A64, 1f);   // exaustor
                    box(cv, x - w * 0.9f, y, 0, 0f, 0.6f, 0.6f, h * 0.35f, 0xFF8D6E63, 1f);   // cano vertical
                }
                break;
            case 1:   // Drakonis: vulcões com cratera de lava
                cone(cv, x, y, 0, w * 2.4f, h * 1.1f, 0xFF3E2723);
                cone(cv, x + w * 0.9f, y - w * 0.3f, 0, w * 1.0f, h * 0.45f, 0xFF4E342E);   // cone parasita
                box(cv, x + w * 0.3f, y + w * 0.9f, 0, 0f, w * 0.9f, 0.5f, 0.4f, 0xFFFF5A00, 1.6f);   // veio de lava na base
                box(cv, x, y, h * 1.1f - 1f, 0f, w * 0.5f, w * 0.5f, 1.4f, 0xFFFF5A00, 1.5f);
                break;
            case 2:   // Nho: espigões de gelo
                cone(cv, x, y, 0, w * 1.6f, h * 1.3f, 0xFFE3F2FD);
                cone(cv, x + w * 0.9f, y - w * 0.4f, 0, w, h * 0.8f, 0xFF81D4FA);
                cone(cv, x - w * 0.8f, y + w * 0.5f, 0, w * 0.6f, h * 0.45f, 0xFFB3E5FC);
                box(cv, x, y + w * 0.9f, 0, 0f, w * 1.2f, 0.7f, 0.6f, 0xFFFFFFFF, 1.1f);   // neve acumulada
                break;
            case 3:   // Bogmire: árvores mortas e juncos
                box(cv, x, y, 0, 0f, 1.1f, 1.1f, h * 0.7f, 0xFF4E342E, 1f);
                box(cv, x, y, h * 0.55f, 0f, w * 0.9f, w * 0.9f, w * 0.5f, 0xFF33691E, 1f);
                box(cv, x + 1.5f, y - 1f, h * 0.7f, 0f, w * 0.6f, w * 0.6f, w * 0.4f, 0xFF558B2F, 1f);
                for (int q = 0; q < 4; q++) box(cv, x + 2f + q * 0.7f, y + 1.8f, 0, 0f, 0.15f, 0.15f, 2.2f + q * 0.4f, 0xFF8BC34A, 1f);   // juncos
                box(cv, x - 1.6f, y + 0.6f, h * 0.45f, 0.5f, 2.4f, 0.4f, 0.4f, 0xFF4E342E, 1f);   // galho seco
                break;
            case 4:   // New Mojave: mesas e cactos
                if (k == 2) {
                    box(cv, x, y, 0, 0f, 1.2f, 1.2f, h * 0.5f, 0xFF558B2F, 1f);
                    box(cv, x + 1.5f, y, h * 0.2f, 0f, 1.5f, 0.8f, 0.8f, 0xFF558B2F, 1f);
                    box(cv, x + 2f, y, h * 0.2f, 0f, 0.8f, 0.8f, h * 0.22f, 0xFF558B2F, 1f);
                } else {
                    box(cv, x, y, 0, 0f, w * 2f, w * 1.6f, h * 0.5f, 0xFF8E4A2A, 1f);
                    box(cv, x, y, h * 0.5f, 0f, w * 1.5f, w * 1.2f, h * 0.2f, 0xFFBF6B3C, 1f);
                    box(cv, x + w * 1.2f, y + w * 0.3f, 0, 0f, w * 0.5f, w * 0.4f, h * 0.18f, 0xFFA05A34, 1f);   // blocos caídos
                    box(cv, x - w * 0.5f, y + w * 0.9f, 0, 0f, w * 0.7f, w * 0.3f, 0.5f, 0xFFD7A678, 1f);
                    box(cv, x, y, h * 0.7f, 0f, w * 1.0f, w * 0.8f, h * 0.12f, 0xFFD98E5F, 1f);
                }
                break;
            default:  // Inferno Prime: torres de néon e arquibancada do coliseu
                if (k == 0) {
                    box(cv, x, y, 0, 0f, w * 0.7f, w * 0.7f, h * 1.4f, 0xFF1A1030, 1f);
                    int neon = rn < 0.5f ? 0xFFFF00E5 : 0xFF00E5FF;
                    for (int q = 1; q < 6; q++) box(cv, x, y, h * 1.4f * q / 6f, 0f, w * 0.76f, w * 0.76f, 0.35f, neon, 1.4f);
                    box(cv, x, y, h * 1.4f, 0f, w * 0.3f, w * 0.3f, 3.5f, 0xFF455A64, 1f);   // antena
                    box(cv, x, y, h * 1.4f + 3.5f, 0f, 0.5f, 0.5f, 0.5f, 0xFFFF1744, 1.8f);  // luz de aviso
                } else {
                    for (int q = 0; q < 4; q++) box(cv, x, y, q * h * 0.18f, 0f, w * (3f - q * 0.4f), w * (1.6f - q * 0.2f), h * 0.18f, q % 2 == 0 ? 0xFF2A2440 : 0xFF3B2A66, 1f);
                    box(cv, x, y, h * 0.72f, 0f, w * 1.6f, w * 0.3f, 0.4f, 0xFFFF00E5, 1.4f);
                }
                break;
        }
    }

    // ---------------------------------------------------------------- caixas e carros
    private final float[] bwx = new float[4], bwy = new float[4];
    private static final float[] BLX = {1, 1, -1, -1}, BLY = {1, -1, -1, 1};

    /** Caixa orientada. Desenha só as faces voltadas para a câmera (normal·(1,1) > 0). */
    void box(Canvas cv, float cx, float cy, float z0, float yaw, float len, float wid, float h, int color, float lightMul) {
        float c = (float) Math.cos(yaw), s = (float) Math.sin(yaw);
        float[] wx = bwx, wy = bwy;
        for (int i = 0; i < 4; i++) { float lx = BLX[i] * len / 2, ly = BLY[i] * wid / 2; wx[i] = cx + lx * c - ly * s; wy[i] = cy + lx * s + ly * c; }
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
            float x0 = sx(wx[i], wy[i]), y0 = sy(wx[i], wy[i], z0), x1 = sx(wx[j], wy[j]), y1 = sy(wx[j], wy[j], z0);
            float x2 = x1, y2 = sy(wx[j], wy[j], z0 + h), x3 = x0, y3 = sy(wx[i], wy[i], z0 + h);
            poly(cv, shade(color, lit * 0.85f * lightMul * boxVar), x0, y0, x1, y1, x2, y2, x3, y3);
            if (boxTex >= 0 && lightMul <= 1.05f && h >= 1.6f && Math.max(len, wid) >= 1.6f) texAt(cv, boxTex, sx(cx, cy), sy(cx, cy, z0), 0.55f * dp * boxTexScale);
            if (boxFinish && lightMul <= 1.05f && h >= 1.6f) {
                float zs = S * 0.95f, ah = Math.min(0.9f, h * 0.22f) * zs, bh = Math.min(0.22f, h * 0.07f) * zs;
                poly(cv, 0x3A000000, x0, y0, x1, y1, x1, y1 - ah, x0, y0 - ah);       // sombra no pé (oclusão do chão)
                poly(cv, 0x28FFFFFF, x3, y3, x2, y2, x2, y2 + bh, x3, y3 + bh);       // chanfro claro na aresta de cima
            }
        }
        poly(cv, shade(color, 1.12f * lightMul * boxVar), sx(wx[0], wy[0]), sy(wx[0], wy[0], z0 + h), sx(wx[1], wy[1]), sy(wx[1], wy[1], z0 + h),
                sx(wx[2], wy[2]), sy(wx[2], wy[2], z0 + h), sx(wx[3], wy[3]), sy(wx[3], wy[3], z0 + h));
        if (boxTex >= 0 && lightMul <= 1.05f && len * wid >= 3f && h >= 0.8f) texAt(cv, boxTex, sx(cx, cy), sy(cx, cy, z0 + h), 0.55f * dp * boxTexScale);
    }

    private final Track.Proj shP = new Track.Proj();

    private void drawRaceCar(Canvas cv, Race r, Car c, double now) {
        if (r.arena != null) { drawGlobeCar(cv, c, now); return; }
        float x = c.ix, y = c.iy, z = c.iz, yaw = c.iyaw;
        // chão sob o carro (curva inclinada, rampa, morro): a sombra fica na pista, não no nível zero
        Track tk = r.track; float gz = 0f, slope = 0f, bnx = 0f, bny = 0f;
        if (tk.bankSgn != 0 || tk.hillStart >= 0 || tk.kind != 0) {
            tk.project(x, y, c.idx, shP);
            int bi = tk.wrap(shP.idx);
            if (c.z > -0.5f || tk.kind == 3) { float g = tk.groundZ(shP); if (g > -50f) gz = tk.kind == 3 ? g : Math.max(0f, g); }
            float b = tk.bankSgn != 0 ? tk.bank[bi] : 0f;
            if (b > 0.02f && c.z > -0.5f && Math.abs(z - gz) < 1.5f) { slope = -tk.bankSgn * Track.BANK_H * b / (2f * tk.halfW); bnx = tk.nx[bi]; bny = tk.ny[bi]; }
        }
        if (c.inLoop && c.onTL) {   // transição da pista de dois níveis: o carro acompanha a fita (de ponta-cabeça no topo), sem sombra no chão
            drawTLCar(cv, x, y, z, yaw, c, now);
            if (c.alive) { if (c.ch.shape == Catalog.SH_JET) afterburner(cv, x, y, z, yaw, c, now); else if (c.nitroT > 0 || c.boostT > 0) nitroFlames(cv, c, x, y, z, yaw, now); }
            if (c.shieldT > 0) { float cx = sx(x, y), cy = sy(x, y, z + 1f); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.5f * dp); p.setColor(0xAA40C4FF); oval(cv, cx - 6 * S, cy - 3.6f * S, cx + 6 * S, cy + 3.6f * S); }
            if (!c.local) { float cx = sx(x, y), cy = sy(x, y, z + 1f); tp.setTextSize(9 * dp); tp.setTextAlign(Paint.Align.CENTER); tp.setColor(c.color); cv.drawText(c.name, cx, sy(x, y, z + 6.3f), tp); }
            return;
        }
        float sx0 = sx(x, y), sy0 = sy(x, y, gz);
        p.setStyle(Paint.Style.FILL); p.setColor(0x55000000);
        float sh = 1f / (1f + Math.max(0, z - gz) * 0.12f) * CarArt.spec(c.ch).L / 4.4f * CarArt.SCALE;
        oval(cv, sx0 - 3.4f * S * sh, sy0 - 1.3f * S * sh, sx0 + 3.4f * S * sh, sy0 + 1.3f * S * sh);
        if (z < (tk.kind == 3 ? gz - 8f : -1f)) return;
        if (c.inLoop && c.onScrew) drawScrewCar(cv, r.track, x, y, z, yaw, c, now);
        else if (c.inLoop || c.loopFail || Math.abs(c.ipitch) > 0.02f) drawTiltedCar(cv, x, y, z, yaw, c.ipitch, r.track.loopDir, c, now);
        else if (slope != 0f) drawBankedCar(cv, x, y, z, yaw, slope, bnx, bny, c, now);
        else { carSpin = c.spinA; carWheel = c.wheelA; carHeat = c.barrelHeat; drawCarModel(cv, x, y, tk.kind == 3 ? z : Math.max(z, 0f), yaw, c.lo, c.color, now, c.invuln > 0 && ((int) (now * 12) % 2 == 0)); }
        // efeitos de estado
        float cx = sx(x, y), cy = sy(x, y, z + 1f);
        if (c.shieldT > 0) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.5f * dp); p.setColor(0xAA40C4FF); oval(cv, cx - 6 * S, cy - 3.6f * S, cx + 6 * S, cy + 3.6f * S); }
        if (c.empT > 0) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2f * dp); p.setColor((int) (now * 20) % 2 == 0 ? 0xFF80D8FF : 0xFFFFFFFF); cv.drawCircle(cx + (float) Math.sin(now * 30) * 6, cy - S, 1.5f * S, p); }
        if (emit && c.alive) { exhaustSmoke(c, x, y, z, yaw); tireSmoke(c, x, y, z, yaw); }
        if (emit && c.burnT > 0 && rnd.nextInt(2) == 0) spark(x, y, z + 1f, 0xFFFF7A1A, (rnd.nextFloat() - 0.5f) * 3, (rnd.nextFloat() - 0.5f) * 3, 0.5f, 0.7f);
        if (c.ch.shape == Catalog.SH_JET && c.alive) afterburner(cv, x, y, z, yaw, c, now);
        else if ((c.nitroT > 0 || c.boostT > 0) && c.alive) nitroFlames(cv, c, x, y, z, yaw, now);
        if (emit && c.hp < c.maxHp * 0.3f && rnd.nextInt(3) == 0) spark(x, y, z + 1.2f, 0xFF424242, (rnd.nextFloat() - 0.5f) * 2, (rnd.nextFloat() - 0.5f) * 2, 0.8f, 1.1f);
        // nome
        if (!c.local) { tp.setTextSize(9 * dp); tp.setTextAlign(Paint.Align.CENTER); tp.setColor(c.color); cv.drawText(c.name, cx, sy(x, y, z + 6.3f), tp); }
    }

    /** Ponta do escapamento i (0/1) em coordenadas locais do carro (já multiplicadas pela escala): {x, y, z, vertical?1:0}. */
    private float[] exhaustTip(CarArt.Spec sp, boolean tractor, boolean hover, int i, float[] o) {
        float k = CarArt.SCALE, sd = i == 0 ? 1f : -1f;
        if (sp.loco) { o[0] = 2.35f * k; o[1] = 0f; o[2] = (sp.ride + 3.0f) * k; o[3] = 1f; }
        else if (tractor) { o[0] = (sp.gh[0][0] * sp.L - 0.2f) * k; o[1] = sd * 0.36f * k; o[2] = (sp.ride + sp.hb + sp.gh[0][1] + 0.4f) * k; o[3] = 1f; }
        else if (hover) { o[0] = (-0.5f * sp.L - 0.1f) * k; o[1] = sd * sp.W * 0.22f * k; o[2] = (sp.ride + 0.15f) * k; o[3] = 0f; }
        else { o[0] = (-0.5f * sp.L - 0.19f) * k; o[1] = sd * sp.W * 0.28f * k; o[2] = sp.ride * k; o[3] = 0f; }
        return o;
    }
    private final float[] tipBuf = new float[4];

    /** Fumaça pelas pontas dos escapamentos: preta nos veículos a diesel (picapes, caminhões, half-track, Jacaré) e cinza fina nos demais; mais forte ao acelerar. */
    private void exhaustSmoke(Car c, float x, float y, float z, float yaw) {
        int sh = c.ch.shape;
        if (sh == Catalog.SH_JET || sh == Catalog.SH_HOVER) return;
        boolean tractor = sh == Catalog.SH_TRACTOR || sh == Catalog.SH_LOCO, diesel = sh == Catalog.SH_PICKUP || sh == Catalog.SH_TRUCK || sh == Catalog.SH_HALFTRACK || sh == Catalog.SH_APC || sh == Catalog.SH_TATRA || tractor;
        CarArt.Spec sp = CarArt.spec(c.ch);
        float cs = (float) Math.cos(yaw), sn = (float) Math.sin(yaw);
        float load = c.throttle > 0.5f ? 1f : 0.35f;
        if (c.nitroT > 0 || c.boostT > 0) load = 1.6f;
        if (fx.size() > 330 || rnd.nextFloat() > (sh == Catalog.SH_LOCO ? 0.8f : diesel ? 0.42f : 0.3f) * load) return;
        float[] t = exhaustTip(sp, tractor, false, rnd.nextBoolean() ? 0 : 1, tipBuf);
        float wx = x + cs * t[0] - sn * t[1], wy = y + sn * t[0] + cs * t[1];
        Fx f = newFx(); f.buoy = true; f.x = wx; f.y = wy; f.z = z + t[2];
        float back = tractor ? 0.6f : 2.2f + 1.5f * load;
        f.vx = -cs * back + c.vx * 0.55f + (rnd.nextFloat() - 0.5f) * 0.8f; f.vy = -sn * back + c.vy * 0.55f + (rnd.nextFloat() - 0.5f) * 0.8f;
        f.vz = (tractor ? 3.2f : 1.4f) + rnd.nextFloat() * 1.2f;
        f.max = f.life = (diesel ? 0.9f : 0.7f) + rnd.nextFloat() * 0.7f; f.size = (diesel ? 0.28f : 0.22f) + 0.2f * rnd.nextFloat() + 0.08f * load;
        f.color = diesel ? (rnd.nextInt(3) == 0 ? 0xFF2E2E2E : 0xFF141414) : (rnd.nextInt(2) == 0 ? 0xFF8A8A8A : 0xFF9E9E9E);
        f.smoke = true; f.rot = rnd.nextFloat() * 6.28f; if (!diesel) f.vrot = 0.8f;
        fx.add(f);
    }

    /** Fumaça cinza dos pneus traseiros, só em derrapagem (em todos os veículos de rodas). */
    private void tireSmoke(Car c, float x, float y, float z, float yaw) {
        int sh = c.ch.shape;
        if (sh == Catalog.SH_LOCO) { if (!c.grounded || c.speed() < 6f || fx.size() > 400) return; }   // rodas de aço faíscam em qualquer velocidade, mais forte ao derrapar
        else if (sh == Catalog.SH_JET || sh == Catalog.SH_HOVER || !c.grounded || c.speed() < 12f || c.lateralSlip < 7f || fx.size() > 330) return;
        CarArt.Spec sp = CarArt.spec(c.ch);
        float k = CarArt.SCALE, cs = (float) Math.cos(yaw), sn = (float) Math.sin(yaw);
        if (sh == Catalog.SH_LOCO) {   // rodas de aço: nada de fumaça de pneu, só faíscas raspando no asfalto
            float inten = Math.max(Math.min(2f, (c.lateralSlip - 5f) / 5f), 0.25f + Math.min(0.3f, c.speed() / 150f));
            float[] axs = {-2.9f, -0.95f};
            for (int sd = -1; sd <= 1; sd += 2) for (float axl : axs) {
                if (rnd.nextFloat() > 1.4f * inten + 0.15f) continue;
                float lx = axl * k, ly = sd * (sp.W * 0.5f + 0.1f) * k;
                float px = x + cs * lx - sn * ly, py = y + sn * lx + cs * ly;
                for (int n = 0; n < 6; n++) {
                    int col = rnd.nextInt(3) == 0 ? 0xFFFFFFFF : rnd.nextBoolean() ? 0xFFFFD54F : 0xFFFF9100;
                    spark(px, py, 0.15f, col, c.vx * 0.3f + (rnd.nextFloat() - 0.5f) * 12f + sd * -sn * 4f, c.vy * 0.3f + (rnd.nextFloat() - 0.5f) * 12f + sd * cs * 4f, 0.3f + rnd.nextFloat() * 0.45f, 0.14f + rnd.nextFloat() * 0.12f);
                }
            }
            return;
        }
        float ax = Float.MAX_VALUE; for (float a : sp.axles) ax = Math.min(ax, a);
        float intensity = Math.min(1.6f, (c.lateralSlip - 5f) / 6f);
        for (int sd = -1; sd <= 1; sd += 2) {
            if (rnd.nextFloat() > 0.55f * intensity) continue;
            float lx = ax * sp.L * k, ly = sd * (sp.W * 0.5f + 0.2f) * k;
            Fx f = newFx(); f.x = x + cs * lx - sn * ly; f.y = y + sn * lx + cs * ly; f.z = 0.25f;
            f.vx = c.vx * 0.35f + (rnd.nextFloat() - 0.5f) * 1.4f; f.vy = c.vy * 0.35f + (rnd.nextFloat() - 0.5f) * 1.4f; f.vz = 0.8f + rnd.nextFloat() * 0.8f;
            f.max = f.life = 0.8f + rnd.nextFloat() * 0.7f; f.size = 0.55f + 0.35f * rnd.nextFloat() + 0.2f * intensity;
            f.color = 0xFF9A9A9A; f.smoke = true; f.rot = rnd.nextFloat() * 6.28f; f.vrot = 2.0f;
            fx.add(f);
        }
    }

    /** Chama azul do nitro nas pontas dos escapamentos (para cima nas chaminés do Jacaré). */
    private void nitroFlames(Canvas cv, Car c, float x, float y, float z, float yaw, double now) {
        CarArt.Spec sp = CarArt.spec(c.ch);
        boolean tractor = c.ch.shape == Catalog.SH_TRACTOR || c.ch.shape == Catalog.SH_LOCO, hover = c.ch.shape == Catalog.SH_HOVER;
        float k = CarArt.SCALE, cs = (float) Math.cos(yaw), sn = (float) Math.sin(yaw);
        boolean til = c.inLoop && c.onTL;   // numa transição da pista de dois níveis a chama segue o eixo inclinado do carro (aT/aN/aU já preenchidos)
        boolean n2 = c.nitroT > 0 && c.nitroLvl >= 2;   // dois nitros acumulados: chama amarelo-alaranjada com núcleo azul, maior
        int cOut = n2 ? 0x99FF6D00 : 0x882979FF, cMid = n2 ? 0xDDFFC400 : 0xCC40C4FF, cCore = n2 ? 0xFF2F80FF : 0xFFE3F2FD;
        for (int i = 0; i < 2; i++) {
            float[] t = exhaustTip(sp, tractor, hover, i, tipBuf);
            float tx = til ? x + aT[0] * t[0] + aN[0] * t[1] + aU[0] * t[2] : x + cs * t[0] - sn * t[1];
            float ty = til ? y + aT[1] * t[0] + aN[1] * t[1] + aU[1] * t[2] : y + sn * t[0] + cs * t[1];
            float tz = til ? z + aT[2] * t[0] + aN[2] * t[1] + aU[2] * t[2] : z + t[2];
            float len = (2.6f + 1.6f * (float) Math.abs(Math.sin(now * 47 + i * 2.1))) * (tractor ? 0.9f : 1f) * (n2 ? 1.3f : 1f), wd = 0.3f * k * (n2 ? 1.2f : 1f);
            if (tractor) { if (!til) bentFlame(cv, c, tx, ty, tz, cs, sn, len, 0.28f * k * S); continue; }   // chaminé: a chama sobe e o vento a deita para trás
            float ex = til ? tx - aT[0] * len : tx - cs * len, ey = til ? ty - aT[1] * len : ty - sn * len, ez = til ? tz - aT[2] * len : tz - 0.1f;
            float px = til ? aN[0] * wd : -sn * wd, py = til ? aN[1] * wd : cs * wd, pz = til ? aN[2] * wd : 0f;
            float sx0 = sx(tx, ty), sy0 = sy(tx, ty, tz), sx1 = sx(ex, ey), sy1 = sy(ex, ey, ez);
            float ox = sx(tx + px, ty + py) - sx0, oy = sy(tx + px, ty + py, tz + pz) - sy0;
            poly(cv, cOut, sx0 + ox, sy0 + oy, sx0 - ox, sy0 - oy, sx1, sy1);
            poly(cv, cMid, sx0 + ox * 0.62f, sy0 + oy * 0.62f, sx0 - ox * 0.62f, sy0 - oy * 0.62f, sx0 + (sx1 - sx0) * 0.78f, sy0 + (sy1 - sy0) * 0.78f);
            poly(cv, cCore, sx0 + ox * 0.3f, sy0 + oy * 0.3f, sx0 - ox * 0.3f, sy0 - oy * 0.3f, sx0 + (sx1 - sx0) * (n2 ? 0.58f : 0.45f), sy0 + (sy1 - sy0) * (n2 ? 0.58f : 0.45f));
            if (emit) spark(ex, ey, ez, n2 ? (rnd.nextBoolean() ? 0xFFFF9800 : 0xFFFFEB3B) : rnd.nextBoolean() ? 0xFF40C4FF : 0xFFFFFFFF, -c.vx * 0.1f - (til ? aT[0] : cs) * 3f, -c.vy * 0.1f - (til ? aT[1] : sn) * 3f, 0.2f, 0.16f);
        }
    }

    private final float[] bfx = new float[10], bfy = new float[10], bfz = new float[10], bfs = new float[40];
    /**
     * Chama do nitro numa chaminé vertical: sai para cima e o vento relativo a curva para trás conforme a velocidade do carro
     * (parado: reta para cima; a ~45 m/s, deitada quase na horizontal). Fita afunilada em três camadas (azul, azul-claro e núcleo branco).
     */
    private void bentFlame(Canvas cv, Car c, float tx, float ty, float tz, float cs, float sn, float len, float w0) {
        float v = c.speed(), bend = Math.min(1f, v / 45f) * 1.35f;   // ângulo final em relação à vertical (rad)
        final int N = 9;
        boolean n2 = c.nitroT > 0 && c.nitroLvl >= 2;
        float[] lens = {1f, 0.78f, n2 ? 0.6f : 0.45f}, wid = {1f, 0.62f, 0.3f}; int[] col = n2 ? new int[]{0x99FF6D00, 0xDDFFC400, 0xFF2F80FF} : new int[]{0x882979FF, 0xCC40C4FF, 0xFFE3F2FD};
        if (n2) { len *= 1.3f; w0 *= 1.2f; }
        for (int layer = 0; layer < 3; layer++) {
            float L = len * lens[layer] * (1f + 0.25f * Math.min(1f, v / 45f)), px = tx, py = ty, pz = tz;
            for (int k = 0; k <= N; k++) {
                float s = k / (float) N;
                if (k > 0) { float ph = bend * (float) Math.pow(s - 0.5f / N, 1.4), d = L / N; px += -cs * (float) Math.sin(ph) * d; py += -sn * (float) Math.sin(ph) * d; pz += (float) Math.cos(ph) * d; }
                bfx[k] = sx(px, py); bfy[k] = sy(px, py, pz);
                if (layer == 0) { bfz[k] = pz; }
            }
            if (layer == 0 && emit) spark(px, py, pz, n2 ? (rnd.nextBoolean() ? 0xFFFF9800 : 0xFFFFEB3B) : rnd.nextBoolean() ? 0xFF40C4FF : 0xFFFFFFFF, -c.vx * 0.1f - cs * 3f, -c.vy * 0.1f - sn * 3f, 0.2f, 0.16f);
            for (int k = 0; k <= N; k++) {
                int a = Math.max(0, k - 1), b = Math.min(N, k + 1);
                float dx = bfx[b] - bfx[a], dy = bfy[b] - bfy[a], dl = (float) Math.hypot(dx, dy);
                if (dl < 1e-4f) { dx = 0; dy = -1; dl = 1; }
                float w = w0 * wid[layer] * (float) Math.pow(1f - k / (float) N, 0.8), nx = -dy / dl * w, ny = dx / dl * w;
                bfs[k * 2] = bfx[k] + nx; bfs[k * 2 + 1] = bfy[k] + ny;
                bfs[(2 * N + 1 - k) * 2] = bfx[k] - nx; bfs[(2 * N + 1 - k) * 2 + 1] = bfy[k] - ny;
            }
            poly(cv, col[layer], bfs);
        }
    }

    /** Pós-combustão das duas turbinas do caça: chamas longas e tremulantes com núcleo azul-branco (maiores com nitro). */
    private void afterburner(Canvas cv, float x, float y, float z, float yaw, Car c, double now) {
        boolean on = c.nitroT > 0 || c.boostT > 0, n2 = c.nitroT > 0 && c.nitroLvl >= 2;
        CarArt.Spec sp = CarArt.spec(c.ch);
        float K = CarArt.SCALE, cs = (float) Math.cos(yaw), sn = (float) Math.sin(yaw);
        float len = (on ? (n2 ? 12f : 9f) : 1.6f + Math.min(2f, c.speed() * 0.04f)) * (0.85f + 0.3f * (float) Math.abs(Math.sin(now * 40)));
        float zz = z + (sp.ride + sp.hb * 0.55f) * K;
        if (c.inLoop && c.onTL) {   // numa transição da pista de dois níveis (aT/aN/aU já preenchidos): chama ao longo do eixo inclinado do carro
            float zo = (sp.ride + sp.hb * 0.55f) * K, w = 0.9f * K;
            for (int sd = -1; sd <= 1; sd += 2) {
                float lx = -0.5f * sp.L * K - 1.1f * K, ly = sd * sp.W * 0.22f * K;
                float nx = x + aT[0] * lx + aN[0] * ly + aU[0] * zo, ny = y + aT[1] * lx + aN[1] * ly + aU[1] * zo, nz = z + aT[2] * lx + aN[2] * ly + aU[2] * zo;
                float bx = -aT[0], by = -aT[1], bz = -aT[2], wx = aN[0] * w, wy = aN[1] * w, wz = aN[2] * w;
                float tx = nx + bx * len, ty = ny + by * len, tz = nz + bz * len;
                if (on) poly(cv, 0x99FF6D00, sx(nx + wx, ny + wy), sy(nx + wx, ny + wy, nz + wz), sx(nx - wx, ny - wy), sy(nx - wx, ny - wy, nz - wz), sx(tx, ty), sy(tx, ty, tz));
                poly(cv, on ? 0xCCFFD54F : 0x8840C4FF, sx(nx + wx * 0.6f, ny + wy * 0.6f), sy(nx + wx * 0.6f, ny + wy * 0.6f, nz + wz * 0.6f), sx(nx - wx * 0.6f, ny - wy * 0.6f), sy(nx - wx * 0.6f, ny - wy * 0.6f, nz - wz * 0.6f), sx(nx + bx * len * 0.7f, ny + by * len * 0.7f), sy(nx + bx * len * 0.7f, ny + by * len * 0.7f, nz + bz * len * 0.7f));
                poly(cv, on ? (n2 ? 0xFF2F80FF : 0xFFE3F2FD) : 0xAAB3E5FC, sx(nx + wx * 0.25f, ny + wy * 0.25f), sy(nx + wx * 0.25f, ny + wy * 0.25f, nz + wz * 0.25f), sx(nx - wx * 0.25f, ny - wy * 0.25f), sy(nx - wx * 0.25f, ny - wy * 0.25f, nz - wz * 0.25f), sx(nx + bx * len * 0.4f, ny + by * len * 0.4f), sy(nx + bx * len * 0.4f, ny + by * len * 0.4f, nz + bz * len * 0.4f));
                if (on && emit) spark(tx, ty, tz, rnd.nextBoolean() ? 0xFFFF9800 : 0xFFFFEB3B, -c.vx * 0.05f, -c.vy * 0.05f, 0.35f, 0.9f);
            }
            return;
        }
        for (int sd = -1; sd <= 1; sd += 2) {
            float lx = -0.5f * sp.L * K - 1.1f * K, ly = sd * sp.W * 0.22f * K;
            float nx = x + cs * lx - sn * ly, ny = y + sn * lx + cs * ly;
            float tx = nx - cs * len, ty = ny - sn * len, wx = -sn * 0.9f * K, wy = cs * 0.9f * K;
            if (on) poly(cv, 0x99FF6D00, sx(nx + wx, ny + wy), sy(nx + wx, ny + wy, zz), sx(nx - wx, ny - wy), sy(nx - wx, ny - wy, zz), sx(tx, ty), sy(tx, ty, zz - 0.3f));
            poly(cv, on ? 0xCCFFD54F : 0x8840C4FF, sx(nx + wx * 0.6f, ny + wy * 0.6f), sy(nx + wx * 0.6f, ny + wy * 0.6f, zz), sx(nx - wx * 0.6f, ny - wy * 0.6f), sy(nx - wx * 0.6f, ny - wy * 0.6f, zz), sx(nx - cs * len * 0.7f, ny - sn * len * 0.7f), sy(nx, ny, zz - 0.2f));
            poly(cv, on ? (n2 ? 0xFF2F80FF : 0xFFE3F2FD) : 0xAAB3E5FC, sx(nx + wx * 0.25f, ny + wy * 0.25f), sy(nx + wx * 0.25f, ny + wy * 0.25f, zz), sx(nx - wx * 0.25f, ny - wy * 0.25f), sy(nx - wx * 0.25f, ny - wy * 0.25f, zz), sx(nx - cs * len * 0.4f, ny - sn * len * 0.4f), sy(nx, ny, zz - 0.1f));
            if (on && emit) spark(tx, ty, zz, rnd.nextBoolean() ? 0xFFFF9800 : 0xFFFFEB3B, -c.vx * 0.05f, -c.vy * 0.05f, 0.35f, 0.9f);
        }
    }

    /** Modelo do carro em coordenadas de mundo (também usado na garagem). */
    float carHeat;
    float carWheel = Float.NaN;
    float carSpin = Float.NaN;   // giro da Vulcan quando o modelo é de um carro em corrida (NaN = animação ociosa)
    void drawCarModel(Canvas cv, float x, float y, float z, float yaw, Loadout lo, int slotColor, double now, boolean blink) {
        art.spinA = Float.isNaN(carSpin) ? (float) (now * 2.0) : carSpin;
        art.wheelA = Float.isNaN(carWheel) ? (float) (now * 2.5) : carWheel; carWheel = Float.NaN;
        art.heat = carHeat; carSpin = Float.NaN; carHeat = 0f;
        art.draw(cv, x, y, z, yaw, lo, slotColor, now, blink);
    }

    // ---------------------------------------------------------------- HUD parcial: minimapa
    void drawMinimap(Canvas cv, Race r, float left, float top, float size) {
        prepare(r);
        p.setStyle(Paint.Style.FILL); p.setColor(0x88000000);
        rf.set(left, top, left + size, top + size * 0.62f); cv.drawRoundRect(rf, 8 * dp, 8 * dp, p);
        float pad = 8 * dp, w = size - pad * 2;
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.5f * dp); p.setColor(0xFFB0BEC5);
        path.rewind();
        for (int i = 0; i < mini.length / 2; i++) {
            float x = left + pad + mini[i * 2] * w, y = top + pad + mini[i * 2 + 1] * w;
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
        }
        path.close(); cv.drawPath(path, p);
        p.setStyle(Paint.Style.FILL);
        for (int i_c = 0; i_c < r.cars.size(); i_c++) { Car c = r.cars.get(i_c);
            if (!c.alive) continue;
            float x = c.remote ? c.rx : c.x, y = c.remote ? c.ry : c.y;
            float u = (miniU(r.track, x, y) - miniMinX) * miniScale, v = (miniV(r.track, x, y, c.remote ? c.rz : c.z) - miniMinY) * miniScale;
            p.setColor(c.color); cv.drawCircle(left + pad + u * w, top + pad + v * w, (c.local ? 5 : 3.6f) * dp, p);
        }
    }
}
