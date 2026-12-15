package com.rafa.metalracing;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

import java.util.IdentityHashMap;

/**
 * Modelos isométricos dos veículos e das armas montadas neles.
 * Tudo é feito de prismas (caixas com topo inclinado) desenhados do mais distante para o mais próximo da câmera.
 * Eixos locais: +x = frente do carro, +y = lado esquerdo; câmera olha de (+x,+y) do mundo.
 */
final class CarArt {
    private final Renderer r;
    CarArt(Renderer r) { this.r = r; }

    // ================================================================ especificação das carrocerias
    static final class Spec {
        float L, W, hb, hoodStart, hoodF, gw = 0.80f, bwF = 0.92f;
        float[][] segs;             // faixas do corpo (calculadas uma vez)
        float[][] gh;               // perfil da cabine {x (fração), altura acima da cintura}; null = aberto
        float[] axles = {-0.31f, 0.31f};
        float wheelR = 0.9f, wheelW = 0.55f, ride = 0.40f;
        boolean open, hover, armored, bed, gunLow, tracks, intakes, jet, tractor;
        float bedEnd, cargoEnd = -9f, cargoH, trackA, trackB;
    }

    private static final float[][] GH_HATCH = {{-0.50f, 0.20f}, {-0.43f, 0.60f}, {-0.03f, 0.60f}, {0.14f, 0f}};
    private static final float[][] GH_SEDAN = {{-0.29f, 0f}, {-0.17f, 0.58f}, {0.03f, 0.58f}, {0.20f, 0f}};
    private static final float[][] GH_PICKUP = {{-0.07f, 0.62f}, {0.14f, 0.62f}, {0.28f, 0f}};
    private static final float[][] GH_SUV = {{-0.50f, 0.52f}, {-0.45f, 0.72f}, {0.02f, 0.72f}, {0.21f, 0f}};
    private static final float[][] GH_MUSCLE = {{-0.42f, 0.08f}, {-0.20f, 0.50f}, {-0.04f, 0.50f}, {0.07f, 0f}};
    private static final float[][] GH_WEDGE = {{-0.34f, 0f}, {-0.20f, 0.42f}, {-0.04f, 0.42f}, {0.12f, 0f}};
    private static final float[][] GH_JET = {{0.02f, 0f}, {0.09f, 0.62f}, {0.19f, 0.62f}, {0.31f, 0f}};
    private static final float[][] GH_TRACTOR = {{-0.14f, 1.5f}, {0.17f, 1.5f}, {0.26f, 0.15f}, {0.30f, 0f}};
    private static final float[][] GH_TRUCK = {{0.12f, 0.85f}, {0.36f, 0.85f}, {0.44f, 0.20f}};
    private static final float[][] GH_HTRACK = {{-0.14f, 0.55f}, {0.08f, 0.55f}, {0.18f, 0.28f}};

    private static final IdentityHashMap<Catalog.Chassis, Spec> CACHE = new IdentityHashMap<>();

    static synchronized Spec spec(Catalog.Chassis ch) {
        Spec sp = CACHE.get(ch);
        if (sp != null) return sp;
        sp = new Spec();
        switch (ch.shape) {
            case Catalog.SH_HATCH:  set(sp, 3.9f, 2.05f, 0.62f, 0.14f, 0.82f, GH_HATCH); break;
            case Catalog.SH_SEDAN:  set(sp, 4.9f, 2.10f, 0.66f, 0.20f, 0.86f, GH_SEDAN); break;
            case Catalog.SH_PICKUP: set(sp, 5.3f, 2.25f, 0.80f, 0.28f, 0.88f, GH_PICKUP); sp.bed = true; sp.bedEnd = -0.08f; sp.axles = new float[]{-0.32f, 0.31f}; break;
            case Catalog.SH_SUV:    set(sp, 4.7f, 2.20f, 0.80f, 0.21f, 0.90f, GH_SUV); break;
            case Catalog.SH_MUSCLE: set(sp, 4.8f, 2.20f, 0.60f, 0.05f, 0.84f, GH_MUSCLE); break;
            case Catalog.SH_WEDGE:  set(sp, 4.6f, 2.20f, 0.50f, -0.06f, 0.42f, GH_WEDGE); sp.gw = 0.58f; sp.axles = new float[]{-0.30f, 0.30f}; sp.ride = 0.32f; sp.intakes = true; break;
            case Catalog.SH_BUGGY:  set(sp, 3.9f, 2.15f, 0.42f, 0.18f, 0.72f, null); sp.open = true; sp.bwF = 0.62f; sp.wheelR = 1.0f; sp.wheelW = 0.6f; sp.ride = 0.45f; break;
            case Catalog.SH_TRUCK:  set(sp, 6.2f, 2.45f, 0.85f, 0.44f, 0.95f, GH_TRUCK); sp.cargoEnd = 0.08f; sp.cargoH = 1.15f; sp.gunLow = true;
                                    sp.axles = new float[]{-0.38f, -0.17f, 0.31f}; sp.wheelR = 1.1f; sp.wheelW = 0.6f; sp.ride = 0.55f; break;
            case Catalog.SH_HALFTRACK: set(sp, 5.4f, 2.45f, 0.85f, 0.18f, 0.55f, GH_HTRACK); sp.armored = true; sp.tracks = true; sp.trackA = -0.47f; sp.trackB = 0.04f;
                                    sp.axles = new float[]{0.33f}; sp.wheelR = 1.0f; sp.wheelW = 0.6f; sp.ride = 0.5f; break;
            case Catalog.SH_HOVER:  set(sp, 4.6f, 2.30f, 0.50f, -0.02f, 0.45f, GH_WEDGE); sp.gw = 0.55f; sp.hover = true; sp.axles = new float[0]; sp.ride = 0.75f; break;
            case Catalog.SH_TRACTOR: set(sp, 7.4f, 2.5f, 0.95f, 0.30f, 1.0f, GH_TRACTOR); sp.tractor = true; sp.axles = new float[]{-0.46f, -0.28f, 0.335f}; sp.wheelR = 1.3f; sp.wheelW = 0.76f; sp.ride = 1.0f; sp.gunLow = true; break;
            case Catalog.SH_JET:    set(sp, 7.6f, 2.5f, 0.78f, 0.31f, 0.55f, GH_JET); sp.jet = true; sp.axles = new float[]{-0.30f, 0.36f}; sp.wheelR = 0.5f; sp.wheelW = 0.34f; sp.ride = 1.15f; sp.bwF = 0.86f; break;
            default:                set(sp, 4.4f, 2.20f, 0.70f, 0.15f, 0.85f, GH_SEDAN); break;
        }
        float sc = 0.92f + (ch.mass - 1000f) / 1400f * 0.2f;
        if (ch.shape != Catalog.SH_TRUCK && ch.shape != Catalog.SH_HALFTRACK && ch.shape != Catalog.SH_JET && ch.shape != Catalog.SH_TRACTOR) { sp.L *= sc; sp.W *= 0.94f + 0.06f * sc; }
        if ((ch.fx & Catalog.FX_BIGTIRE) != 0) { sp.wheelR = 1.45f; sp.wheelW = 0.78f; sp.ride = 0.85f; }
        else if ((ch.fx & Catalog.FX_LIFT) != 0) { sp.wheelR = Math.max(sp.wheelR, 1.15f); sp.ride = Math.max(sp.ride, 0.62f); }
        CACHE.put(ch, sp);
        return sp;
    }

    private static void set(Spec sp, float L, float W, float hb, float hs, float hf, float[][] gh) {
        sp.L = L; sp.W = W; sp.hb = hb; sp.hoodStart = hs; sp.hoodF = hf; sp.gh = gh;
    }

    /** Posição da ponta do cano da metralhadora no mundo, relativa ao centro do carro: {frente, lado, altura}. side = -1/+1 só para armas duplas ou do caça. */
    static float[] muzzle(Catalog.Chassis ch, int weapon, int side) {
        Spec sp = spec(ch);
        boolean vulcan = weapon == Catalog.W_VULCAN || weapon == Catalog.W_VULCANX2;
        float tip = vulcan ? 1.32f : 1.58f, fwd, lat, z;
        if (sp.jet) { fwd = jetGunX() + tip; lat = side * (sp.W * sp.bwF / 2f + 0.55f); z = sp.ride + sp.hb * 0.55f + 0.3f; }
        else {
            float nose = 0.5f * sp.L, ox = sp.gunLow ? nose + 0.15f : nose - 0.6f;
            fwd = ox + tip; lat = Catalog.isDual(weapon) ? side * sp.W * 0.26f : 0f;
            float hz = sp.hb;
            if (!sp.gunLow) { float a = sp.hoodStart * sp.L, b = 0.5f * sp.L; if (ox > a) hz = sp.hb + (sp.hb * sp.hoodF - sp.hb) * Math.min(1f, (ox - a) / Math.max(0.01f, b - a)); z = sp.ride + hz + 0.3f; }
            else z = sp.ride + sp.hb * 0.25f + 0.3f;
        }
        return new float[]{fwd * SCALE, lat * SCALE, z * SCALE};
    }

    // ================================================================ primitivas
    private final float[] pwx = new float[4], pwy = new float[4], th = new float[4], pts16 = new float[16], sides2 = new float[2], sides1 = new float[1];
    private static final float[] PLX = {1, 1, -1, -1}, PLY = {1, -1, -1, 1};
    private float x, y, c, s, yaw;   // pose do carro sendo desenhado
    private Canvas cv;

    private float wx(float ox, float oy) { return x + c * ox - s * oy; }
    private float wy(float ox, float oy) { return y + s * ox + c * oy; }

    // ---- modo inclinado (looping e curva inclinada): o carro é desenhado num referencial (frente, esquerda, teto) qualquer
    private boolean tilt;
    private final float[] tT = new float[3], tN = new float[3], tU = new float[3];
    private float tz;
    private final float[] ow = new float[3], v3 = new float[24], vsx = new float[8], vsy = new float[8];
    private static final float KZ = 2f * Renderer.AY / 0.95f;

    /** Ponto local (frente, esquerda, altura absoluta) -> mundo (ow) e tela (vsx/vsy não usados aqui). */
    private void tw(float lx, float ly, float lz) {
        float lh = lz - tz;
        ow[0] = x + tT[0] * lx + tN[0] * ly + tU[0] * lh;
        ow[1] = y + tT[1] * lx + tN[1] * ly + tU[1] * lh;
        ow[2] = tz + tT[2] * lx + tN[2] * ly + tU[2] * lh;
    }
    private float tsx(float lx, float ly, float lz) { tw(lx, ly, lz); return r.sx(ow[0], ow[1]); }
    private float tsy(float lx, float ly, float lz) { tw(lx, ly, lz); return r.sy(ow[0], ow[1], ow[2]); }

    /** Uma face (4 vértices em v3 por índice) com cor sombreada pela normal; descartada se estiver de costas para a câmera. */
    private void tface(int a, int b, int c2, int d, float cxm, float cym, float czm, int color, float lm, float bright) {
        float ex1 = v3[b * 3] - v3[a * 3], ey1 = v3[b * 3 + 1] - v3[a * 3 + 1], ez1 = v3[b * 3 + 2] - v3[a * 3 + 2];
        float ex2 = v3[d * 3] - v3[a * 3], ey2 = v3[d * 3 + 1] - v3[a * 3 + 1], ez2 = v3[d * 3 + 2] - v3[a * 3 + 2];
        float nx = ey1 * ez2 - ez1 * ey2, ny = ez1 * ex2 - ex1 * ez2, nz = ex1 * ey2 - ey1 * ex2;
        float fx = (v3[a * 3] + v3[c2 * 3]) / 2f - cxm, fy = (v3[a * 3 + 1] + v3[c2 * 3 + 1]) / 2f - cym, fz = (v3[a * 3 + 2] + v3[c2 * 3 + 2]) / 2f - czm;
        if (nx * fx + ny * fy + nz * fz < 0f) { nx = -nx; ny = -ny; nz = -nz; }
        float l = (float) Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-8f) return;
        nx /= l; ny /= l; nz /= l;
        if (nx + ny + nz * KZ <= 0.001f) return;
        float lit = (0.62f + 0.38f * Math.max(0f, nx * -0.35f + ny * 0.2f + nz * 0.9f)) * bright * lm;
        r.poly(cv, Renderer.shade(color, lit), vsx[a], vsy[a], vsx[b], vsy[b], vsx[c2], vsy[c2], vsx[d], vsy[d]);
    }

    /** Decalque (quad/roda) no referencial inclinado: some se a face aponta para longe da câmera (normal voltada para fora do carro). */
    private boolean tBack(float[] px, float[] py, float[] pz, int n) {
        tw(0, 0, base + hb / 2f);
        float cx = ow[0], cy = ow[1], cz = ow[2];
        float mx = 0, my = 0, mz = 0;
        for (int i = 0; i < n; i++) { mx += px[i]; my += py[i]; mz += pz[i]; }
        mx /= n; my /= n; mz /= n;
        float ax = px[1] - px[0], ay = py[1] - py[0], az = pz[1] - pz[0];
        float bx = px[n - 1] - px[0], by = py[n - 1] - py[0], bz = pz[n - 1] - pz[0];
        float nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        if (nx * (mx - cx) + ny * (my - cy) + nz * (mz - cz) < 0f) { nx = -nx; ny = -ny; nz = -nz; }
        return nx + ny + nz * KZ <= 0f;
    }
    private final float[] qx = new float[8], qy = new float[8], qz = new float[8];

    private void prismT(float z0, float ox, float oy, float len, float wid, float hF, float hB, int side, int top, float lm) {
        th[0] = hF; th[1] = hF; th[2] = hB; th[3] = hB;
        float cxm = 0, cym = 0, czm = 0;
        for (int i = 0; i < 4; i++) {
            float lx = ox + PLX[i] * len / 2, ly = oy + PLY[i] * wid / 2;
            for (int k = 0; k < 2; k++) {
                float lz = k == 0 ? z0 : z0 + th[i];
                tw(lx, ly, lz);
                int v = i + 4 * k;
                v3[v * 3] = ow[0]; v3[v * 3 + 1] = ow[1]; v3[v * 3 + 2] = ow[2];
                vsx[v] = r.sx(ow[0], ow[1]); vsy[v] = r.sy(ow[0], ow[1], ow[2]);
                cxm += ow[0]; cym += ow[1]; czm += ow[2];
            }
        }
        cxm /= 8f; cym /= 8f; czm /= 8f;
        tface(0, 1, 5, 4, cxm, cym, czm, side, lm, 0.85f);
        tface(1, 2, 6, 5, cxm, cym, czm, side, lm, 0.85f);
        tface(2, 3, 7, 6, cxm, cym, czm, side, lm, 0.85f);
        tface(3, 0, 4, 7, cxm, cym, czm, side, lm, 0.85f);
        tface(0, 1, 2, 3, cxm, cym, czm, side, lm, 0.55f);       // fundo (aparece quando o carro está de cabeça para baixo)
        tface(4, 5, 6, 7, cxm, cym, czm, top, lm, 1.12f);
    }

    /** Prisma: base em z0, altura hF na frente (+x local) e hB atrás. */
    private void prism(float z0, float ox, float oy, float len, float wid, float hF, float hB, int side, int top, float lm) {
        if (tilt) { prismT(z0, ox, oy, len, wid, hF, hB, side, top, lm); return; }
        float cx = wx(ox, oy), cy = wy(ox, oy);
        th[0] = hF; th[1] = hF; th[2] = hB; th[3] = hB;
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
            r.poly(cv, Renderer.shade(side, lit * 0.85f * lm), r.sx(pwx[i], pwy[i]), r.sy(pwx[i], pwy[i], z0), r.sx(pwx[j], pwy[j]), r.sy(pwx[j], pwy[j], z0),
                    r.sx(pwx[j], pwy[j]), r.sy(pwx[j], pwy[j], z0 + th[j]), r.sx(pwx[i], pwy[i]), r.sy(pwx[i], pwy[i], z0 + th[i]));
        }
        float slope = (hB - hF) / Math.max(0.01f, len);
        float tl = Math.max(0.7f, Math.min(1.35f, 1.12f + slope * (-c * 0.5f + s * 0.2f) * 0.5f));
        r.poly(cv, Renderer.shade(top, tl * lm), r.sx(pwx[0], pwy[0]), r.sy(pwx[0], pwy[0], z0 + hF), r.sx(pwx[1], pwy[1]), r.sy(pwx[1], pwy[1], z0 + hF),
                r.sx(pwx[2], pwy[2]), r.sy(pwx[2], pwy[2], z0 + hB), r.sx(pwx[3], pwy[3]), r.sy(pwx[3], pwy[3], z0 + hB));
    }

    private void box(float z0, float ox, float oy, float len, float wid, float h, int color) { prism(z0, ox, oy, len, wid, h, h, color, color, 1f); }
    private void glow(float z0, float ox, float oy, float len, float wid, float h, int color, float lm) { prism(z0, ox, oy, len, wid, h, h, color, color, lm); }

    /** Faixa plana colada numa superfície (altura zA em xa, zB em xb). */
    private void strip(float xa, float xb, float oy, float hw, float zA, float zB, int color) {
        quad(color, xa, oy + hw, zA, xb, oy + hw, zB, xb, oy - hw, zB, xa, oy - hw, zA);
    }

    /** Retângulo vertical no plano lateral y = oy (detalhes pintados na lateral voltada para a câmera). */
    private void vquad(float xa, float xb, float oy, float za, float zb, int color) {
        quad(color, xa, oy, za, xb, oy, za, xb, oy, zb, xa, oy, zb);
    }

    /** Retângulo vertical no plano frontal/traseiro x = ox. */
    private void fquad(float ox, float ya, float yb, float za, float zb, int color) {
        quad(color, ox, ya, za, ox, yb, za, ox, yb, zb, ox, ya, zb);
    }

    /** Octógono vertical no plano y = oy (rodas). */
    private void vcircle(float ox, float oy, float oz, float rad, int color) {
        float[] pts = pts16;
        for (int k = 0; k < 8; k++) {
            double a = k * Math.PI / 4 + Math.PI / 8;
            float lx = ox + (float) Math.cos(a) * rad, lz = oz + (float) Math.sin(a) * rad;
            if (tilt) { tw(lx, oy, lz); qx[k] = ow[0]; qy[k] = ow[1]; qz[k] = ow[2]; pts[k * 2] = r.sx(ow[0], ow[1]); pts[k * 2 + 1] = r.sy(ow[0], ow[1], ow[2]); continue; }
            pts[k * 2] = r.sx(wx(lx, oy), wy(lx, oy)); pts[k * 2 + 1] = r.sy(wx(lx, oy), wy(lx, oy), lz);
        }
        if (tilt && tBack(qx, qy, qz, 8)) return;
        r.poly(cv, color, pts);
    }

    private void quad(int color, float ax, float ay, float az, float bx, float by, float bz, float cx2, float cy2, float cz, float dx, float dy, float dz) {
        if (tilt) {
            float[] lxs = {ax, bx, cx2, dx}, lys = {ay, by, cy2, dy}, lzs = {az, bz, cz, dz};
            for (int i = 0; i < 4; i++) { tw(lxs[i], lys[i], lzs[i]); qx[i] = ow[0]; qy[i] = ow[1]; qz[i] = ow[2]; }
            if (tBack(qx, qy, qz, 4)) return;
            r.poly(cv, color, r.sx(qx[0], qy[0]), r.sy(qx[0], qy[0], qz[0]), r.sx(qx[1], qy[1]), r.sy(qx[1], qy[1], qz[1]),
                    r.sx(qx[2], qy[2]), r.sy(qx[2], qy[2], qz[2]), r.sx(qx[3], qy[3]), r.sy(qx[3], qy[3], qz[3]));
            return;
        }
        r.poly(cv, color, r.sx(wx(ax, ay), wy(ax, ay)), r.sy(wx(ax, ay), wy(ax, ay), az), r.sx(wx(bx, by), wy(bx, by)), r.sy(wx(bx, by), wy(bx, by), bz),
                r.sx(wx(cx2, cy2), wy(cx2, cy2)), r.sy(wx(cx2, cy2), wy(cx2, cy2), cz), r.sx(wx(dx, dy), wy(dx, dy)), r.sy(wx(dx, dy), wy(dx, dy), dz));
    }

    private static int mix(int a, int b, float t) {
        t = Math.max(0f, Math.min(1f, t));
        int ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
        return 0xFF000000 | ((int) (ar + (br - ar) * t) << 16) | ((int) (ag + (bg - ag) * t) << 8) | (int) (ab + (bb - ab) * t);
    }

    // ================================================================ carro
    private static final int GLASS = 0xFF1E2F40, GLASS_TOP = 0xFF7FB2E5, GLASS_REAR = 0xFF5C8DB5;
    private static final int GUN = 0xFF37474F, GUN_DARK = 0xFF263238, STEEL = 0xFF90A4AE, CHROME = 0xFFCFD8DC, TIRE = 0xFF1A1A1A;

    // estado do carro corrente
    private Spec sp; private Loadout lo; private Catalog.Chassis ch;
    private int body, slot, fx; private double now;
    private float base, bw, L, W, hb, roofTop, rx0, rx1, deckTop, ns;
    private boolean frontNear;

    /** Carros e armas montadas são desenhados 50% maiores em todas as dimensões (a pista não muda). */
    static final float SCALE = 1.5f;

    void draw(Canvas cv, float x, float y, float z, float yaw, Loadout lo, int slotColor, double now, boolean blink) {
        tilt = false;
        float ax = r.sx(x, y), ay = r.sy(x, y, z);
        cv.save(); cv.scale(SCALE, SCALE, ax, ay);
        try { drawImpl(cv, x, y, z, yaw, lo, slotColor, now, blink); } finally { cv.restore(); }
    }

    /** Desenha o carro detalhado num referencial inclinado: frente fT, esquerda fN e teto fU (vetores unitários no mundo). */
    void drawTilted(Canvas cv, float x, float y, float z, float yaw, Loadout lo, int slotColor, double now, boolean blink, float[] fT, float[] fN, float[] fU) {
        System.arraycopy(fT, 0, tT, 0, 3); System.arraycopy(fN, 0, tN, 0, 3); System.arraycopy(fU, 0, tU, 0, 3);
        tilt = true; tz = z;
        float ax = r.sx(x, y), ay = r.sy(x, y, z);
        cv.save(); cv.scale(SCALE, SCALE, ax, ay);
        try { drawImpl(cv, x, y, z, yaw, lo, slotColor, now, blink); } finally { tilt = false; cv.restore(); }
    }

    private void drawImpl(Canvas cv, float x, float y, float z, float yaw, Loadout lo, int slotColor, double now, boolean blink) {
        this.cv = cv; this.x = x; this.y = y; this.yaw = yaw;
        c = (float) Math.cos(yaw); s = (float) Math.sin(yaw);
        ch = lo.ch(); sp = spec(ch); this.lo = lo; this.now = now;
        body = blink ? 0xFFFFFFFF : ch.color; slot = slotColor; fx = ch.fx;
        L = sp.L; W = sp.W; hb = sp.hb; bw = W * sp.bwF;
        base = z + sp.ride + (sp.hover ? (float) Math.sin(now * 5) * 0.08f : 0f);
        frontNear = tilt ? tT[0] + tT[1] + tT[2] * KZ > 0 : c + s > 0;
        ns = (tilt ? tN[0] + tN[1] + tN[2] * KZ >= 0 : (c - s) >= 0) ? 1f : -1f;
        sides2[0] = -ns; sides2[1] = ns;
        // teto e área útil do teto
        if (sp.open) { roofTop = base + hb + 0.95f; rx0 = -0.22f * L; rx1 = 0.08f * L; }
        else {
            float mx = 0; for (float[] g : sp.gh) mx = Math.max(mx, g[1]);
            roofTop = base + hb + mx; rx0 = rx1 = 0;
            for (int i = 0; i < sp.gh.length - 1; i++)
                if (sp.gh[i][1] > 0 && Math.abs(sp.gh[i][1] - sp.gh[i + 1][1]) < 0.001f) { rx0 = sp.gh[i][0] * L; rx1 = sp.gh[i + 1][0] * L; break; }
        }
        deckTop = base + hb + (sp.cargoEnd > -1f ? sp.cargoH : 0f) + (sp.gh != null && sp.gh[0][0] <= -0.45f ? sp.gh[0][1] : 0f);

        if (sp.hover) {
            r.p.setStyle(Paint.Style.FILL); r.p.setColor(0x5540C4FF);
            float cx = r.sx(x, y), cy = r.sy(x, y, z + 0.05f);
            r.oval(cv, cx - 2.4f * r.S, cy - 1.0f * r.S, cx + 2.4f * r.S, cy + 1.0f * r.S);
        }

        sideGroup(-ns, false);                       // 1. lado oposto à câmera
        if (sp.jet) { if (frontNear) jetRear(); else jetNose(); }
        if (frontNear) rearEnd(false); else frontEnd(false);   // 2. ponta distante
        belt();                                      // 3. cintura (inclui itens do capô quando a frente está longe)
        sideDetails();                               //    detalhes pintados na lateral visível
        if (frontNear) deckItems();                  // 4. traseira alta (aerofólio, motor exposto)
        cabin();                                     // 5. cabine / cockpit
        if (frontNear) { roofItems(); hoodItems(); } // 6. teto e capô
        else { roofItems(); deckItems(); }
        if (frontNear) frontEnd(true); else rearEnd(true);     // 7. ponta próxima
        if (sp.jet) { if (frontNear) jetNose(); else jetRear(); jetDetails(); }
        if (sp.tractor) tractorDetails();
        sideGroup(ns, true);                         // 8. lado da câmera
    }

    // ---------------------------------------------------------------- cintura
    private float hoodZ(float ox) {
        float a = sp.hoodStart * L, b = 0.5f * L;
        if (ox <= a) return base + hb;
        float t = Math.min(1f, (ox - a) / Math.max(0.01f, b - a));
        return base + hb + (hb * sp.hoodF - hb) * t;
    }

    private void belt() {
        // segmentos de trás para a frente: [xa, xb, tipo]  tipo 0 plano, 1 capô, 2 caçamba, 3 baú
        float[][] segs = sp.segs;
        if (segs == null) { // depende só do formato: calcula uma vez
            float hs = sp.hoodStart;
            if (sp.bed) segs = new float[][]{{-0.5f, sp.bedEnd, 2}, {sp.bedEnd, hs, 0}, {hs, 0.5f, 1}};
            else if (sp.cargoEnd > -1f) segs = new float[][]{{-0.5f, sp.cargoEnd, 3}, {sp.cargoEnd, hs, 0}, {hs, 0.5f, 1}};
            else if (hs > -0.5f) segs = new float[][]{{-0.5f, hs, 0}, {hs, 0.5f, 1}};
            else segs = new float[][]{{-0.5f, 0.5f, 1}};
            sp.segs = segs;
        }
        int n = segs.length;
        int bodyTop = Renderer.shade(body, 1.04f);
        for (int k = 0; k < n; k++) {
            float[] g = segs[frontNear ? k : n - 1 - k];
            float xa = g[0] * L, xb = g[1] * L; int type = (int) g[2];
            if (xb - xa < 0.01f) continue;
            switch (type) {
                case 1: {
                    if (sp.jet) break;   // o nariz do caça é montado em jetNose()
                    prism(base, (xa + xb) / 2, 0, xb - xa, bw * 0.97f, hb * sp.hoodF, hb, body, bodyTop, 1f);
                    float z0 = base + hb + 0.01f, z1 = base + hb * sp.hoodF + 0.01f;
                    strip(xa, xb - 0.06f, 0, W * 0.15f, z0, z1, slot);
                    if ((fx & Catalog.FX_STRIPES) != 0) for (int sd = -1; sd <= 1; sd += 2) strip(xa, xb - 0.06f, sd * W * 0.30f, W * 0.04f, z0, z1, 0xFFF5F5F5);
                    // grade de ventilação do capô
                    if (!sp.open) for (int v = 0; v < 3; v++) strip(xa + 0.15f + v * 0.16f, xa + 0.22f + v * 0.16f, 0, W * 0.3f, z0 + 0.005f, z0 + 0.005f, Renderer.shade(body, 0.55f));
                    if (!frontNear) hoodItems();
                    break;
                }
                case 2: bed(xa, xb); break;
                case 3: {
                    int box = Renderer.shade(body, 0.78f);
                    prism(base, (xa + xb) / 2, 0, xb - xa, bw, hb + sp.cargoH, hb + sp.cargoH, box, Renderer.shade(box, 1.05f), 1f);
                    // nervuras no teto do baú
                    for (int v = 0; v < 4; v++) { float px = xa + (v + 0.5f) * (xb - xa) / 4f; strip(px - 0.05f, px + 0.05f, 0, bw * 0.48f, base + hb + sp.cargoH + 0.01f, base + hb + sp.cargoH + 0.01f, Renderer.shade(box, 0.7f)); }
                    strip(xa + 0.2f, xb - 0.2f, 0, W * 0.15f, base + hb + sp.cargoH + 0.02f, base + hb + sp.cargoH + 0.02f, slot);
                    break;
                }
                default: {
                    prism(base, (xa + xb) / 2, 0, xb - xa, bw, hb, hb, body, bodyTop, 1f);
                    float zt = base + hb + 0.01f;
                    strip(xa + 0.04f, xb, 0, W * 0.15f, zt, zt, slot);
                    if ((fx & Catalog.FX_STRIPES) != 0) for (int sd = -1; sd <= 1; sd += 2) strip(xa + 0.04f, xb, sd * W * 0.30f, W * 0.04f, zt, zt, 0xFFF5F5F5);
                }
            }
        }
    }

    /** Caçamba da picape. */
    private void bed(float xa, float xb) {
        float floor = hb * 0.55f, mid = (xa + xb) / 2f, len = xb - xa, wt = 0.16f;
        int inner = Renderer.shade(body, 0.55f);
        box(base, mid, 0, len, bw, floor, inner);
        for (int v = 0; v < 4; v++) strip(xa + 0.2f, xb - 0.1f, -bw * 0.3f + v * bw * 0.2f, 0.03f, base + floor + 0.01f, base + floor + 0.01f, Renderer.shade(inner, 0.7f));
        if (frontNear) box(base, xa + wt / 2, 0, wt, bw, hb, body);
        box(base, mid, -ns * (bw / 2f - wt / 2f), len, wt, hb, body);
        if ((fx & Catalog.FX_TOOLBOX) != 0) {
            box(base + floor, xb - 0.35f, 0, 0.5f, bw * 0.86f, 0.38f, 0xFF757575);
            strip(xb - 0.55f, xb - 0.15f, 0, bw * 0.4f, base + floor + 0.39f, base + floor + 0.39f, 0xFF9E9E9E);
        }
        box(base, mid, ns * (bw / 2f - wt / 2f), len, wt, hb, body);
        if (!frontNear) box(base, xa + wt / 2, 0, wt, bw, hb, body);
        box(base, xb - 0.04f, 0, 0.08f, bw, hb, Renderer.shade(body, 0.85f));
    }

    /** Linhas de porta, soleira e caixas de roda pintadas na lateral voltada para a câmera. */
    private void sideDetails() {
        if (sp.hover) { vquad(-0.45f * L, 0.42f * L, ns * (bw / 2f + 0.005f), base + hb * 0.35f, base + hb * 0.5f, slot); return; }
        float oy = ns * (bw / 2f + 0.005f);
        int dark = 0xFF111111;
        // soleira
        vquad(-0.46f * L, 0.46f * L, oy, base, base + 0.10f, Renderer.shade(body, 0.45f));
        // caixas de roda
        for (float a : sp.axles) {
            float ax = a * L, rw = sp.wheelR * 0.62f, top = base - sp.ride + sp.wheelR + 0.10f;
            if (top > base) vquad(ax - rw, ax + rw, oy, base, Math.min(top, base + hb * 0.9f), dark);
        }
        if (sp.open || sp.armored) {
            if (sp.armored) for (int v = 0; v < 5; v++) { float px = (-0.4f + v * 0.2f) * L; vquad(px - 0.03f, px + 0.03f, oy, base + hb * 0.55f, base + hb * 0.62f, 0xFF9E9E9E); }
            return;
        }
        // portas
        float doorA = sp.bed ? sp.bedEnd * L + 0.1f : (sp.cargoEnd > -1f ? sp.cargoEnd * L + 0.1f : -0.15f * L);
        float doorB = sp.gh[sp.gh.length - 1][0] * L - 0.1f;
        int seam = Renderer.shade(body, 0.5f);
        vquad(doorA - 0.025f, doorA + 0.025f, oy, base + 0.12f, base + hb - 0.03f, seam);
        vquad(doorB - 0.025f, doorB + 0.025f, oy, base + 0.12f, base + hb - 0.03f, seam);
        if (sp.L > 4.3f && !sp.bed && sp.cargoEnd < -1f) { float m = (doorA + doorB) / 2f; vquad(m - 0.025f, m + 0.025f, oy, base + 0.12f, base + hb - 0.03f, seam); }
        // maçaneta
        vquad(doorB - 0.45f, doorB - 0.25f, oy, base + hb * 0.7f, base + hb * 0.78f, CHROME);
        detailSide(oy);
    }

    /** Detalhes extras na lateral: linha de cintura, rebites, respiros, riscos de pintura e tanque. */
    private void detailSide(float oy) {
        int dk = Renderer.shade(body, 0.62f), lt = Renderer.shade(body, 1.3f);
        vquad(-0.46f * L, 0.46f * L, oy, base + hb * 0.5f, base + hb * 0.53f, dk);            // vinco de cintura
        vquad(-0.46f * L, 0.46f * L, oy, base + hb * 0.53f, base + hb * 0.555f, lt);          // realce acima do vinco
        for (int v = 0; v < 9; v++) { float px = (-0.42f + v * 0.105f) * L; vquad(px - 0.025f, px + 0.025f, oy, base + hb * 0.14f, base + hb * 0.14f + 0.05f, 0xFF9E9E9E); }   // rebites
        float vx = 0.28f * L; for (int v = 0; v < 3; v++) vquad(vx + v * 0.12f, vx + v * 0.12f + 0.06f, oy, base + hb * 0.62f, base + hb * 0.9f, 0xFF161616);   // respiro lateral
        vquad(-0.3f * L, -0.16f * L, oy, base + hb * 0.27f, base + hb * 0.31f, lt);           // risco de pintura
        vquad(0.02f * L, 0.14f * L, oy, base + hb * 0.34f, base + hb * 0.37f, dk);
        vquad(-0.12f * L, -0.02f * L, oy, base + hb * 0.78f, base + hb * 0.82f, Renderer.shade(body, 0.8f));   // mancha de fuligem
    }

    // ---------------------------------------------------------------- cabine
    private void cabin() {
        if (sp.open) { cockpit(); return; }
        float[][] gh = sp.gh; int n = gh.length - 1;
        float gwid = W * sp.gw;
        int pillar = Renderer.shade(body, 0.72f), roofCol = Renderer.shade(body, 1.05f);
        // retrovisor do lado distante
        mirror(-ns);
        for (int k = 0; k < n; k++) {
            int i = frontNear ? k : n - 1 - k;
            float[] pa = gh[i], pb = gh[i + 1];
            if (pa[1] <= 0f && pb[1] <= 0f) continue;
            float xa = pa[0] * L, xb = pb[0] * L, hB = pa[1], hF = pb[1];
            boolean roof = Math.abs(hB - hF) < 0.001f, wind = hF < hB;
            int side = sp.armored ? Renderer.shade(body, 0.62f) : roof ? GLASS : pillar;
            int top = roof ? roofCol : sp.armored ? 0xFF263238 : wind ? GLASS_TOP : GLASS_REAR;
            prism(base + hb, (xa + xb) / 2, 0, xb - xa, gwid, hF, hB, side, top, 1f);
            float zt = base + hb;
            if (roof) {
                strip(xa + 0.05f, xb - 0.05f, 0, W * 0.15f, zt + hF + 0.01f, zt + hF + 0.01f, slot);
                if ((fx & Catalog.FX_STRIPES) != 0) for (int sd = -1; sd <= 1; sd += 2)
                    strip(xa + 0.05f, xb - 0.05f, sd * W * 0.30f, W * 0.04f, zt + hF + 0.01f, zt + hF + 0.01f, 0xFFF5F5F5);
                float oy = ns * (gwid / 2f + 0.005f);
                if (sp.armored) vquad(xa + 0.15f, xb - 0.15f, oy, zt + hF * 0.45f, zt + hF * 0.62f, 0xFF4FC3F7); // fenda de visão
                else {
                    // colunas e moldura das janelas
                    float m = (xa + xb) / 2f;
                    vquad(m - 0.07f, m + 0.07f, oy, zt, zt + hF, pillar);
                    vquad(xa, xb, oy, zt + hF - 0.07f, zt + hF, pillar);
                    vquad(xa, xb, oy, zt, zt + 0.06f, pillar);
                    if (Math.abs(hB - hF) < 0.001f && xa > -0.49f * L) vquad(xa, xa + 0.08f, oy, zt, zt + hF, pillar);
                }
            } else if (wind && !sp.armored) {
                // limpador de para-brisa
                float t = 0.35f; float px = xa + (xb - xa) * t, pz = zt + hB + (hF - hB) * t;
                strip(px - 0.03f, px + 0.03f, -gwid * 0.15f, gwid * 0.2f, pz + 0.01f, pz + 0.01f, 0xFF212121);
            }
        }
        mirror(ns);
    }

    private void mirror(float side) {
        if (sp.hover || sp.armored || sp.gh == null) return;
        float mxp = sp.gh[sp.gh.length - 1][0] * L - 0.25f;
        float oy = side * (W * sp.gw / 2f + 0.14f);
        box(base + hb + 0.12f, mxp, oy, 0.16f, 0.24f, 0.18f, body);
        if (side == ns) fquad(mxp - 0.081f, oy - 0.1f, oy + 0.1f, base + hb + 0.15f, base + hb + 0.27f, GLASS_TOP);
    }

    /** Cockpit aberto do buggy: banco, piloto e gaiola. */
    private void cockpit() {
        float zt = base + hb;
        box(zt - 0.15f, -0.08f * L, 0, 0.55f, 0.75f, 0.55f, 0xFF212121);          // banco
        box(zt, 0.0f, 0, 0.45f, 0.62f, 0.45f, Renderer.shade(slot, 0.7f));         // tronco
        box(zt + 0.45f, 0.02f, 0, 0.42f, 0.42f, 0.40f, slot);                       // capacete
        if (frontNear) fquad(0.23f, -0.17f, 0.17f, zt + 0.55f, zt + 0.72f, 0xFF102030); // viseira
        box(zt + 0.2f, 0.32f, 0, 0.14f, 0.32f, 0.22f, 0xFF424242);                   // volante
        float h = 0.95f, cx0 = rx0, cx1 = rx1, oy = W * 0.32f;
        int bar = 0xFF424242;
        // gaiola: colunas (mais distantes primeiro)
        float xa = frontNear ? cx0 : cx1, xb = frontNear ? cx1 : cx0;
        box(zt, xa, -ns * oy, 0.1f, 0.1f, h, bar); box(zt, xb, -ns * oy, 0.1f, 0.1f, h, bar);
        box(zt, xa, ns * oy, 0.1f, 0.1f, h, bar); box(zt, xb, ns * oy, 0.1f, 0.1f, h, bar);
        for (int sd = -1; sd <= 1; sd += 2) box(zt + h, (cx0 + cx1) / 2f, sd * oy, cx1 - cx0 + 0.1f, 0.1f, 0.09f, bar);
        box(zt + h, cx0, 0, 0.1f, oy * 2f, 0.09f, bar);
        box(zt + h, cx1, 0, 0.1f, oy * 2f, 0.09f, bar);
        // diagonal traseira
        prism(zt, cx0 - 0.25f, 0, 0.5f, 0.08f, h, 0.05f, bar, bar, 1f);
    }

    // ---------------------------------------------------------------- traseira alta
    private void deckItems() {
        boolean wing = (fx & Catalog.FX_SPOILER) != 0 || lo.part[Catalog.AERO] >= 2;
        if (sp.open) {
            // motor exposto
            float ex = -0.36f * L, zt = base + hb;
            box(zt, ex, 0, 0.9f, bw * 0.7f, 0.45f, 0xFF616161);
            box(zt + 0.45f, ex, 0, 0.7f, bw * 0.5f, 0.12f, 0xFF9E9E9E);
            for (int sd = -1; sd <= 1; sd += 2) box(zt + 0.2f, ex - 0.3f, sd * 0.3f, 0.12f, 0.12f, 0.75f, CHROME);
            if ((fx & Catalog.FX_SNORKEL) != 0) box(zt, ex + 0.3f, ns * bw * 0.25f, 0.12f, 0.12f, 1.35f, 0xFF212121);
        }
        if (sp.hover) {
            // derivas
            for (int sd = -1; sd <= 1; sd += 2) prism(base + hb, -0.42f * L, sd * W * 0.32f, 0.9f, 0.08f, 0.15f, 0.85f, Renderer.shade(body, 0.8f), slot, 1f);
        }
        if (wing) {
            float ox = -L * 0.5f + 0.22f, legs = sp.hover ? 0.85f : 0.42f;
            for (int sd = -1; sd <= 1; sd += 2) box(deckTop, ox, sd * W * 0.34f, 0.10f, 0.10f, legs, GUN_DARK);
            prism(deckTop + legs, ox, 0, 0.65f, W * 1.02f, 0.06f, 0.14f, Renderer.shade(slot, 0.9f), Renderer.shade(slot, 0.95f), 1f);
            for (int sd = -1; sd <= 1; sd += 2) box(deckTop + legs - 0.1f, ox, sd * W * 0.51f, 0.7f, 0.04f, 0.3f, GUN_DARK);
        }
    }

    // ---------------------------------------------------------------- teto
    private void roofItems() {
        float mid = (rx0 + rx1) / 2f, len = Math.max(0.6f, Math.abs(rx1 - rx0));
        float rt = roofTop;
        if ((fx & Catalog.FX_RACK) != 0) {
            for (int sd = -1; sd <= 1; sd += 2) box(rt, mid, sd * W * 0.27f, len * 0.92f, 0.08f, 0.14f, GUN_DARK);
            for (int k = -1; k <= 1; k++) box(rt + 0.1f, mid + k * len * 0.3f, 0, 0.09f, W * 0.62f, 0.06f, GUN_DARK);
            rt += 0.16f;
        }
        if ((fx & Catalog.FX_SPARE) != 0) {
            box(rt, mid - len * 0.22f, 0, 0.95f, 0.95f, 0.26f, TIRE);
            strip(mid - len * 0.22f - 0.25f, mid - len * 0.22f + 0.25f, 0, 0.25f, rt + 0.27f, rt + 0.27f, 0xFF9E9E9E);
        }
        if ((fx & Catalog.FX_LIGHTBAR) != 0) {
            box(rt, mid + len * 0.38f, 0, 0.18f, W * 0.7f, 0.05f, GUN_DARK);
            for (int k = -2; k <= 2; k++) glow(rt + 0.05f, mid + len * 0.38f, k * W * 0.13f, 0.18f, W * 0.1f, 0.15f, 0xFFFFF59D, 1.35f);
        }
        if ((fx & Catalog.FX_SIREN) != 0) {
            boolean a = (int) (now * 7) % 2 == 0;
            box(rt, mid, 0, 0.32f, W * 0.62f, 0.05f, GUN_DARK);
            glow(rt + 0.05f, mid, -W * 0.16f, 0.3f, W * 0.28f, 0.16f, a ? 0xFFFF1744 : 0xFF5C1020, a ? 1.4f : 1f);
            glow(rt + 0.05f, mid, W * 0.16f, 0.3f, W * 0.28f, 0.16f, a ? 0xFF1A2A5C : 0xFF2979FF, a ? 1f : 1.4f);
            rt += 0.05f;
        }
        if ((fx & Catalog.FX_SNORKEL) != 0 && !sp.open)
            box(base + hb - 0.2f, rx1 + 0.12f, W * 0.44f, 0.13f, 0.13f, rt - base - hb + 0.55f, 0xFF212121);
        heavyWeapon(mid, rt);
    }


    // ---------------------------------------------------------------- caça F-14 sem asas
    private static final int JET_DARK = 0xFF263238, JET_NOZZLE = 0xFF5D4037;

    /** Nariz longo e fino de caça: fuselagem que afina até o radome pontudo, com sonda de pitot. */
    private void jetNose() {
        float xs = 0.31f * L;
        float[][] sg = {   // {início, comprimento, largura/bw, altura inicial/hb, altura final/hb}
            {0f, 0.55f, 0.86f, 0.78f, 0.70f}, {0.55f, 0.60f, 0.64f, 0.70f, 0.58f}, {1.15f, 0.60f, 0.44f, 0.58f, 0.47f},
            {1.75f, 0.62f, 0.28f, 0.47f, 0.36f}, {2.37f, 0.55f, 0.15f, 0.36f, 0.24f}};
        for (int i = 0; i < sg.length; i++) {
            float[] g = sg[i]; boolean tip = i >= 3;
            int col = tip ? (i == 4 ? JET_DARK : Renderer.shade(body, 0.85f)) : body;
            prism(base + hb * (0.78f - g[3]) * 0.5f, xs + g[0] + g[1] / 2f, 0, g[1], bw * g[2], hb * g[3], hb * g[4], col, Renderer.shade(col, 1.1f), 1f);
        }
        box(base + hb * 0.2f, xs + 2.92f + 0.4f, 0, 0.9f, 0.05f, 0.05f, STEEL);                   // sonda de pitot
        strip(xs + 0.35f, xs + 1.9f, 0, 0.03f, base + hb * 0.74f, base + hb * 0.55f, 0xFF37474F);   // linha de painel no dorso
    }

    /** Duas turbinas com bocais, derivas verticais duplas e estabilizadores. */
    private void jetRear() {
        float t = -0.5f * L;
        for (int sd = -1; sd <= 1; sd += 2) {
            float oy = sd * W * 0.22f;
            box(base + 0.02f, t - 0.15f, oy, 1.1f, W * 0.34f, hb * 0.92f, Renderer.shade(body, 0.85f));           // carenagem da turbina
            box(base + 0.12f, t - 0.8f, oy, 0.6f, W * 0.3f, hb * 0.7f, JET_NOZZLE);                                // bocal
            for (int k = 0; k < 6; k++) { float a = k * 0.5f; box(base + 0.12f, t - 0.5f - a * 0.12f, oy, 0.05f, W * 0.31f, hb * 0.72f, k % 2 == 0 ? 0xFF8D6E63 : 0xFF3E2723); }   // pétalas
            glow(base + 0.16f, t - 1.12f, oy, 0.06f, W * 0.22f, hb * 0.5f, 0xFFFF8F00, 0.9f);                    // interior incandescente
            box(base + hb * 0.78f, t + 0.25f, sd * W * 0.38f, 1.5f, 0.12f, 1.9f, Renderer.shade(body, 0.95f));    // deriva vertical
            box(base + hb * 0.78f + 1.9f, t + 0.05f, sd * W * 0.38f, 0.9f, 0.14f, 0.1f, 0xFFB71C1C);               // marca na ponta
            box(base + hb * 0.25f, t + 0.4f, sd * (W / 2f + 0.55f), 1.5f, 1.2f, 0.1f, Renderer.shade(body, 0.8f)); // estabilizador
        }
    }

    /** Metralhadoras montadas nos tocos das asas, uma de cada lado. */
    private void jetGuns() {
        if (lo.weapon[0] < 0) return;
        for (int sd = -1; sd <= 1; sd += 2) {
            float oy = sd * (bw / 2f + 0.55f);
            box(base + hb * 0.28f, -0.02f * L, oy, 1.1f, 0.3f, hb * 0.26f, Renderer.shade(body, 0.7f));   // pilone
            frontWeapon(jetGunX(), base + hb * 0.55f, oy, sd);
        }
    }
    static float jetGunX() { return -0.4f; }

    /** Entradas de ar, tomadas, restos das asas, trem de pouso e marcas pintadas. */
    private void jetDetails() {
        float yS = ns * (bw / 2f);
        for (int sd = -1; sd <= 1; sd += 2) {   // tomadas de ar retangulares sob a cabine
            float oy = sd * (bw / 2f - 0.05f);
            box(base + 0.05f, 0.18f * L, oy, 1.6f, 0.5f, hb * 0.78f, Renderer.shade(body, 0.8f));
            fquad(0.18f * L + 0.81f, oy - 0.22f, oy + 0.22f, base + 0.12f, base + hb * 0.7f, 0xFF0A0A0A);
            box(base + hb * 0.4f, -0.02f * L, sd * (bw / 2f + 0.25f), 1.6f, 0.9f, 0.1f, Renderer.shade(body, 0.7f));   // toco da asa
            box(base + hb * 0.42f, -0.02f * L, sd * (bw / 2f + 0.8f), 0.6f, 0.25f, 0.14f, 0xFFB0BEC5);                   // ponto de fixação
        }
        jetGuns();
        // trem de pouso: pernas altas e finas
        float gz = base - sp.ride;
        for (float a : sp.axles) for (int sd = -1; sd <= 1; sd += 2) {
            if (a > 0 && sd < 0) continue;
            float oy = a > 0 ? 0f : sd * (bw / 2f - 0.1f);
            box(gz + sp.wheelR, a * L, oy, 0.22f, 0.22f, sp.ride - sp.wheelR + 0.1f, 0xFF90A4AE);
            box(gz + sp.wheelR * 1.8f, a * L - 0.25f, oy, 0.08f, 0.08f, (sp.ride - sp.wheelR) * 0.6f, 0xFF607D8B);   // compasso
        }
        // marcações: faixa, numeração, estrela e linhas de painel
        vquad(-0.46f * L, 0.12f * L, yS + ns * 0.01f, base + hb * 0.5f, base + hb * 0.56f, 0xFFECEFF1);
        for (int k = 0; k < 5; k++) { float px = (-0.40f + k * 0.04f) * L; vquad(px, px + 0.08f, yS + ns * 0.01f, base + hb * 0.22f, base + hb * 0.38f, k % 2 == 0 ? 0xFF0D47A1 : 0xFFECEFF1); }
        for (int k = 0; k < 4; k++) { float px = (-0.2f + k * 0.17f) * L; vquad(px, px + 0.035f, yS + ns * 0.01f, base + 0.1f, base + hb - 0.05f, Renderer.shade(body, 0.55f)); }
        vquad(0.36f * L, 0.40f * L, yS + ns * 0.01f, base + hb * 0.45f, base + hb * 0.5f, 0xFFFFC107);
    }

    // ---------------------------------------------------------------- cavalo mecânico de capô (estilo caminhão clássico)
    private void tractorDetails() {
        float nose = 0.5f * L, cabH = 1.5f, roof = base + hb + cabH, hz = base + hb * sp.hoodF;
        float tx = -0.17f * L;
        // quinta roda sobre o chassi, atrás da cabine
        box(base + hb * 0.02f, -0.33f * L, 0, 1.6f, bw * 0.55f, hb * 0.28f, 0xFF212121);
        box(base + hb * 0.3f, -0.33f * L, 0, 1.4f, bw * 0.5f, 0.12f, 0xFF455A64);
        box(base + hb * 0.3f, -0.33f * L - 0.55f, 0, 0.18f, 0.4f, 0.1f, 0xFF90A4AE);
        for (int sd = -1; sd <= 1; sd += 2) {
            float yy = sd * (bw / 2f + 0.22f);
            box(base - 0.12f, tx, yy, 1.3f, 0.42f, 0.42f, 0xFFCFD8DC);                       // tanque cromado
            box(base - 0.05f, tx + 0.35f, yy, 0.1f, 0.44f, 0.44f, 0xFF616161);               // cintas
            box(base - 0.05f, tx - 0.35f, yy, 0.1f, 0.44f, 0.44f, 0xFF616161);
            box(base + hb * 0.62f, -0.365f * L, sd * (bw / 2f - 0.2f), 2.2f, 0.62f, 0.34f, 0xFF161616);    // para-lamas do truque
            box(base + hb * 0.5f, -0.155f * L - 0.35f, sd * (bw / 2f - 0.14f), 0.22f, 0.22f, roof - base - hb * 0.5f + 0.35f, body);   // escapamento vertical atrás da cabine
            box(roof + 0.3f, -0.155f * L - 0.35f, sd * (bw / 2f - 0.14f), 0.3f, 0.3f, 0.07f, 0xFFCFD8DC);
            box(base + hb * 0.15f, 0.12f * L, sd * (bw / 2f + 0.02f), 0.8f, 0.45f, 0.3f, 0xFF424242);    // degrau
        }
        box(roof, -0.04f * L, 0, 1.5f, 1.0f, 0.16f, Renderer.shade(body, 0.9f));                          // aerofólio/entrada de ar do teto
        box(roof - 0.04f, 0.17f * L + 0.32f, 0, 0.75f, bw * 0.98f, 0.12f, Renderer.shade(body, 0.75f));   // para-sol
        for (int sd = -1; sd <= 1; sd += 2) {                                                              // retrovisores com haste
            box(base + hb + 0.55f, 0.2f * L, sd * (bw / 2f + 0.3f), 0.1f, 0.5f, 0.07f, 0xFFCFD8DC);
            box(base + hb + 0.4f, 0.2f * L, sd * (bw / 2f + 0.62f), 0.12f, 0.16f, 0.7f, 0xFF212121);
        }
        // lateral: portas, friso do capô e para-lamas
        float yS = ns * (bw / 2f);
        vquad(0.05f * L, 0.05f * L + 0.06f, yS + ns * 0.012f, base + hb * 0.15f, base + hb + cabH - 0.15f, Renderer.shade(body, 0.55f));
        vquad(0.16f * L, 0.16f * L + 0.06f, yS + ns * 0.012f, base + hb * 0.15f, base + hb + cabH - 0.15f, Renderer.shade(body, 0.55f));
        vquad(0.30f * L, nose - 0.5f, yS + ns * 0.012f, hz - 0.35f, hz - 0.3f, 0xFFF3E5C8);               // friso creme no capô
        if (!frontNear) return;
        // ---- frente: capô curto, duas grades verticais, faróis redondos e para-choque cromado
        box(base + hb * 0.02f, nose + 0.1f, 0, 0.34f, bw * 1.04f, 0.3f, 0xFFCFD8DC);                      // para-choque largo
        box(base - 0.2f, nose + 0.06f, 0, 0.2f, bw * 0.98f, 0.14f, 0xFF90A4AE);                            // barra inferior
        fquad(nose + 0.1f + 0.18f, -0.3f, 0.3f, base + 0.02f, base + 0.12f, 0xFFECEFF1);                    // placa
        for (int sd = -1; sd <= 1; sd += 2) {
            float yc = sd * (bw * 0.16f);
            float za = base + hb * 0.36f, zb = hz - 0.04f;
            fquad(nose + 0.012f, yc - 0.3f, yc + 0.3f, za - 0.05f, zb + 0.05f, 0xFFCFD8DC);                // moldura cromada
            fquad(nose + 0.018f, yc - 0.27f, yc + 0.27f, za, zb, 0xFF2B2B2B);                              // fundo escuro
            for (int v = 0; v < 8; v++) { float yy = yc - 0.24f + v * 0.068f; fquad(nose + 0.024f, yy, yy + 0.04f, za + 0.02f, zb - 0.02f, 0xFFF5EBCB); }   // aletas verticais creme
            // para-lama dianteiro: baixo, arredondado, abaixo do topo do capô; farol redondo na frente dele
            float fz0 = base + hb * 0.18f, fh = hb * 0.7f - hb * 0.18f, fy = sd * (bw / 2f + 0.12f);
            box(fz0, 0.355f * L, fy, 1.9f, 0.66f, fh, body);
            box(fz0 + fh, 0.355f * L, fy, 1.5f, 0.5f, 0.1f, Renderer.shade(body, 1.1f));                    // arredondamento do topo
            glow(base + hb * 0.26f, 0.355f * L + 0.95f - 0.06f, fy, 0.16f, 0.4f, 0.4f, 0xFFFFF59D, 1.5f);   // farol redondo
            glow(base + hb * 0.12f, nose + 0.1f, sd * bw * 0.32f, 0.36f, 0.26f, 0.2f, 0xFFFFF59D, 1.4f);   // farol auxiliar no para-choque
            glow(roof - 0.02f, 0.17f * L + 0.6f, sd * bw * 0.34f, 0.1f, 0.16f, 0.1f, 0xFFFFA000, 1.4f);          // luzes de posição
        }
        glow(roof - 0.02f, 0.17f * L + 0.6f, 0, 0.1f, 0.16f, 0.1f, 0xFFFFA000, 1.4f);
    }

    // ---------------------------------------------------------------- pontas
    private void frontEnd(boolean visible) {
        float fz = base + hb * sp.hoodF, nose = 0.5f * L;
        if ((fx & Catalog.FX_BULLBAR) != 0) {
            float bx = nose + 0.22f;
            box(base - 0.05f, bx, 0, 0.14f, W * 0.82f, 0.14f, 0xFF37474F);
            box(base + hb * 0.55f, bx, 0, 0.14f, W * 0.82f, 0.14f, 0xFF37474F);
            for (int sd = -1; sd <= 1; sd += 2) box(base - 0.05f, bx, sd * W * 0.2f, 0.18f, 0.14f, hb * 0.95f + 0.1f, GUN_DARK);
        }
        if (sp.gunLow && !visible) frontWeapon(nose + 0.15f, base + hb * 0.25f);
        if (visible) {
            if (!sp.hover && !sp.tractor) {
                fquad(nose + 0.005f, -W * 0.22f, W * 0.22f, base + hb * 0.15f, base + Math.min(hb * 0.62f, hb * sp.hoodF - 0.05f), 0xFF151515); // grade
                for (int v = 1; v < 4; v++) { float zz = base + hb * (0.15f + v * 0.11f); fquad(nose + 0.01f, -W * 0.21f, W * 0.21f, zz, zz + 0.025f, 0xFF616161); }
                fquad(nose + 0.01f, -0.25f, 0.25f, base + 0.04f, base + 0.14f, 0xFFECEFF1); // placa
                for (int sd = -1; sd <= 1; sd += 2) fquad(nose + 0.012f, sd * W * 0.34f - W * 0.11f, sd * W * 0.34f + W * 0.11f, base + hb * sp.hoodF * 0.4f, base + hb * sp.hoodF * 0.4f + 0.04f, 0xFF424242);   // aro dos faróis
                fquad(nose + 0.012f, -W * 0.23f, W * 0.23f, base + hb * 0.62f, base + hb * 0.66f, Renderer.shade(body, 0.6f));   // moldura da grade
                fquad(nose + 0.012f, -0.02f, 0.02f, base + hb * 0.15f, base + hb * 0.62f, 0xFF424242);
            }
            if (!sp.tractor) for (int sd = -1; sd <= 1; sd += 2) {
                float hz = base + hb * sp.hoodF * 0.52f;
                glow(hz, nose - 0.04f, sd * W * 0.34f, 0.1f, W * 0.20f, Math.min(0.22f, hb * sp.hoodF * 0.4f), 0xFFFFF59D, 1.35f);
            }
            if (sp.gunLow) frontWeapon(nose + 0.15f, base + hb * 0.25f);
        }
    }

    private void rearEnd(boolean visible) {
        float tail = -0.5f * L;
        if (!visible) rearWeapon(tail);
        if (visible) {
            for (int sd = -1; sd <= 1; sd += 2)
                glow(base + hb * 0.45f, tail + 0.04f, sd * W * 0.35f, 0.1f, W * 0.20f, 0.20f, sp.hover ? 0xFFE040FB : 0xFFE53935, 1.25f);
            if (!sp.hover) {
                fquad(tail - 0.005f, -0.25f, 0.25f, base + 0.08f, base + 0.24f, 0xFFECEFF1);
                for (int sd = -1; sd <= 1; sd += 2) box(base - 0.05f, tail - 0.08f, sd * W * 0.28f, 0.22f, 0.13f, 0.13f, CHROME); // escapamentos
            } else for (int sd = -1; sd <= 1; sd += 2) glow(base + 0.1f, tail - 0.05f, sd * W * 0.22f, 0.12f, 0.45f, 0.3f, 0xFF40C4FF, 1.35f);
            rearWeapon(tail);
        }
    }

    // ---------------------------------------------------------------- laterais
    private void sideGroup(float side, boolean near) {
        if ((fx & Catalog.FX_PLATES) != 0) {
            float py = side * (bw / 2f + 0.07f);
            box(base + 0.08f, -0.02f * L, py, L * 0.58f, 0.14f, hb * 0.85f, 0xFF455A64);
            if (near) for (int v = 0; v < 4; v++) { float px = (-0.25f + v * 0.15f) * L; vquad(px - 0.04f, px + 0.04f, side * (bw / 2f + 0.145f), base + hb * 0.15f, base + hb * 0.25f, 0xFFB0BEC5); }
            box(base + hb * 0.6f, -0.02f * L, side * (bw / 2f + 0.15f), L * 0.5f, 0.05f, 0.09f, 0xFFFFB300);
        }
        if (sp.intakes) {
            box(base, -0.22f * L, side * (bw / 2f + 0.08f), L * 0.36f, 0.2f, hb * 0.85f, Renderer.shade(body, 0.75f));
            if (near) fquad(-0.04f * L + 0.005f, side * (bw / 2f - 0.01f), side * (bw / 2f + 0.17f), base + 0.1f, base + hb * 0.75f, 0xFF111111);
        }
        utility(side, near);
        if (sp.hover) {
            for (int e = -1; e <= 1; e += 2) glow(base - 0.35f, e * 0.32f * L, side * (bw / 2f - 0.3f), 0.8f, 0.45f, 0.35f, 0xFF40C4FF, 1.3f);
            return;
        }
        wheels(side, near);
    }

    // ---------------------------------------------------------------- pneu redondo (cilindro com eixo em y local)
    private static final int CYL_N = 16;
    private final float[] cqx = new float[CYL_N * 2], cqy = new float[CYL_N * 2], cqz = new float[CYL_N * 2], cpt = new float[CYL_N * 2];
    private final float[] cdir = new float[3];

    /** Ponto local -> mundo (respeita o referencial inclinado) em ow[]. */
    private void lp(float lx, float ly, float lz) {
        if (tilt) { tw(lx, ly, lz); return; }
        ow[0] = wx(lx, ly); ow[1] = wy(lx, ly); ow[2] = lz;
    }

    private float lit(float nx, float ny, float nz, float base) { return Math.max(0.45f, Math.min(1.2f, base + 0.5f * nz + 0.15f * (nx + ny))); }

    /** Cilindro de raio rad e largura wid centrado em (ox, oy, mz); a banda de rodagem tem a cor tread e as faces a cor cap. */
    private void cylinderY(float ox, float oy, float wid, float rad, float mz, float side, int tread, int cap) {
        int n = CYL_N;
        for (int k = 0; k < n; k++) {
            double a = k * Math.PI * 2 / n;
            float lx = ox + (float) Math.cos(a) * rad, lz = mz + (float) Math.sin(a) * rad;
            lp(lx, oy - wid / 2f, lz); cqx[k] = ow[0]; cqy[k] = ow[1]; cqz[k] = ow[2];
            lp(lx, oy + wid / 2f, lz); cqx[n + k] = ow[0]; cqy[n + k] = ow[1]; cqz[n + k] = ow[2];
        }
        lp(ox, oy, mz); float cx0 = ow[0], cy0 = ow[1], cz0 = ow[2];
        // banda de rodagem: só as faixas voltadas para a câmera (convexo: não se sobrepõem)
        for (int k = 0; k < n; k++) {
            int j = (k + 1) % n;
            double am = (k + 0.5) * Math.PI * 2 / n;
            lp(ox + (float) Math.cos(am), oy, mz + (float) Math.sin(am)); float nx = ow[0] - cx0, ny = ow[1] - cy0, nz = ow[2] - cz0;
            if (nx + ny + nz * KZ <= 0f) continue;
            r.poly(cv, Renderer.shade(tread, lit(nx, ny, nz, 0.62f)), r.sx(cqx[k], cqy[k]), r.sy(cqx[k], cqy[k], cqz[k]), r.sx(cqx[j], cqy[j]), r.sy(cqx[j], cqy[j], cqz[j]),
                    r.sx(cqx[n + j], cqy[n + j]), r.sy(cqx[n + j], cqy[n + j], cqz[n + j]), r.sx(cqx[n + k], cqy[n + k]), r.sy(cqx[n + k], cqy[n + k], cqz[n + k]));
        }
        // face visível (a que aponta para a câmera): a externa do lado da câmera, a interna do lado oposto
        lp(ox, oy + 1f, mz); float dx = ow[0] - cx0, dy = ow[1] - cy0, dz = ow[2] - cz0;   // direção +y local no mundo
        float f = dx + dy + dz * KZ;
        if (Math.abs(f) < 1e-4f) return;
        int off = f > 0 ? n : 0;
        for (int k = 0; k < n; k++) { cpt[k * 2] = r.sx(cqx[off + k], cqy[off + k]); cpt[k * 2 + 1] = r.sy(cqx[off + k], cqy[off + k], cqz[off + k]); }
        r.poly(cv, Renderer.shade(cap, 0.95f), cpt);
    }

    private void wheels(float side, boolean near) {
        float wr = sp.wheelR, ww = sp.wheelW, gz = base - sp.ride;
        // pneus inteiramente fora da carroceria (sem trecho embutido): nenhum lado aparece mais largo que o outro em qualquer ângulo
        ww *= 0.8f;
        float inner = bw / 2f, outer = inner + ww;
        float oy0 = side * (inner + ww / 2f), face0 = side * (outer + 0.005f);
        if (sp.tracks) {
            float xa = sp.trackA * L, xb = sp.trackB * L, mid = (xa + xb) / 2f, tl = xb - xa;
            float tw0 = 0.6f, toy = side * (bw / 2f + tw0 / 2f);   // esteira inteiramente fora da carroceria (mesma regra dos pneus: sem trecho embutido)
            prism(gz, mid, toy, tl, tw0, wr * 0.95f, wr * 0.95f, 0xFF212121, 0xFF37474F, 1f);
            if (near) {
                float fo = side * (bw / 2f + tw0 + 0.005f);
                for (int k = 0; k < 4; k++) {
                    float px = xa + (k + 0.5f) * tl / 4f;
                    vquad(px - 0.28f, px + 0.28f, fo, gz + 0.12f, gz + 0.68f, 0xFF616161);
                    vquad(px - 0.08f, px + 0.08f, fo, gz + 0.32f, gz + 0.48f, 0xFF263238);
                }
                for (int k = 0; k < 10; k++) { float px = xa + (k + 0.5f) * tl / 10f; vquad(px - 0.04f, px + 0.04f, fo, gz + wr * 0.85f, gz + wr * 0.95f, 0xFF455A64); }
            }
        }
                if (sp.tractor) {   // para-lamas laranja do truque: cobre só o terço superior da banda de rodagem (laterais dos pneus livres)
            float R = wr * 0.5f, mzF = gz + wr / 2f, topF = gz + wr;
            float wTot = 2 * ww + 0.06f + 0.05f, cy = side * (inner + (2 * ww + 0.06f) / 2f);
            float xa0 = sp.axles[0] * L, xa1 = sp.axles[1] * L, ex = 0.94f * R;
            float xm = (xa0 + xa1) / 2f, ln = Math.abs(xa1 - xa0) + 2 * ex + 0.12f;
            box(topF + 0.03f, xm, cy, ln, wTot, 0.1f, body);
            for (float xe : new float[]{xa0 - ex - 0.04f, xa1 + ex + 0.04f})
                box(mzF + R / 3f, xe, cy, 0.1f, wTot, topF + 0.13f - (mzF + R / 3f), body);
            box(mzF + R / 3f, xm, cy, 0.1f, wTot, 0.04f, Renderer.shade(body, 0.6f));
        }
for (float a : sp.axles) for (int dd = 0; dd < (sp.tractor && a < 0 ? 2 : 1); dd++) {   // truque traseiro do cavalo: rodado duplo
            float ox = a * L, dOff = dd * (ww + 0.06f);
            float oy = oy0 + side * dOff, face = face0 + side * dOff;
            float mz = gz + wr / 2f;
            cylinderY(ox, oy, ww, wr * 0.5f, mz, side, TIRE, 0xFF2C2C2C);
            if (near) {
                float rr = wr * 0.33f;
                vcircle(ox, face, mz, wr * 0.40f, 0xFF262626);                          // flanco do pneu
                vcircle(ox, face, mz, rr, 0xFFB0BEC5);                                   // aro
                for (int k = 0; k < 5; k++) {                                           // raios
                    double ang = k * Math.PI * 2 / 5 + 0.3;
                    float dx = (float) Math.cos(ang) * rr * 0.75f, dz = (float) Math.sin(ang) * rr * 0.75f;
                    vquad(ox + dx - 0.04f, ox + dx + 0.04f, face, mz + dz - 0.04f, mz + dz + 0.04f, 0xFF78909C);
                }
                vcircle(ox, face, mz, rr * 0.35f, 0xFF455A64);                           // cubo
                for (int k = 0; k < 6; k++) { double an = k * Math.PI / 3; vquad(ox + (float) Math.cos(an) * rr * 0.55f - 0.03f, ox + (float) Math.cos(an) * rr * 0.55f + 0.03f, face, mz + (float) Math.sin(an) * rr * 0.55f - 0.03f, mz + (float) Math.sin(an) * rr * 0.55f + 0.03f, 0xFFCFD8DC); }   // parafusos da roda
                vcircle(ox, face, mz, wr * 0.46f, 0x55000000);                           // sombra do aro no flanco
                vquad(ox - wr * 0.3f, ox + wr * 0.3f, face, mz - wr * 0.47f, mz - wr * 0.43f, 0xFF616161);   // disco de freio visível
            }
        }
    }

    // ================================================================ armas
    private float pulse(float speed) { return 0.5f + 0.5f * (float) Math.sin(now * speed); }

    private void hoodItems() {
        if (sp.jet) return;
        float nose = 0.5f * L;
        if (ch.shape == Catalog.SH_MUSCLE) {
            // compressor (blower) sobre o capô
            float bx = sp.hoodStart * L + 0.55f, z0 = hoodZ(bx);
            box(z0, bx, 0, 0.6f, 0.62f, 0.32f, CHROME);
            for (int v = 0; v < 3; v++) strip(bx - 0.25f, bx + 0.25f, -0.2f + v * 0.2f, 0.03f, z0 + 0.33f, z0 + 0.33f, 0xFF78909C);
            box(z0 + 0.32f, bx + 0.05f, 0, 0.42f, 0.5f, 0.2f, GUN_DARK);
        }
        if (!sp.gunLow) {
            float ox = nose - 0.6f;
            frontWeapon(ox, hoodZ(ox) + 0.01f);
        }
    }

    /** Arma frontal: M60 7,62 (simples ou dupla) ou Vulcan .50 BMG rotativa (simples ou dupla). */
    private void frontWeapon(float ox, float z0) { frontWeapon(ox, z0, 0f, 0); }

    /** fixedSide != 0: arma montada em oyFixed (pilone lateral) em vez de no eixo do capô. */
    private void frontWeapon(float ox, float z0, float oyFixed, int fixedSide) {
        int w = lo.weapon[0];
        if (w < 0) return;
        boolean dual = Catalog.isDual(w) && fixedSide == 0, vulcan = w == Catalog.W_VULCAN || w == Catalog.W_VULCANX2;
        float[] sides = dual ? sides2 : sides1;
        sides1[0] = fixedSide;
        int spin = (int) (now * 30) % 3;
        for (float sd : sides) {
            float oy = fixedSide != 0 ? oyFixed : sd * W * 0.26f;
            if (!vulcan) {
                // M60: receptor, caixa de fita lateral, cano longo com quebra-chamas e bipé
                box(z0, ox - 0.25f, oy, 0.8f, 0.3f, 0.32f, GUN);
                box(z0 + 0.04f, ox - 0.3f, oy + (sd == 0 ? 0.3f : -sd * 0.3f), 0.32f, 0.22f, 0.26f, 0xFF4E5B31);
                box(z0 + 0.1f, ox + 0.75f, oy, 1.3f, 0.12f, 0.12f, GUN_DARK);
                box(z0 + 0.08f, ox + 1.45f, oy, 0.22f, 0.2f, 0.2f, STEEL);
                strip(ox + 0.05f, ox + 0.5f, oy, 0.03f, z0 + 0.34f, z0 + 0.34f, 0xFFB0BEC5);
                for (int k = 0; k < 3; k++) strip(ox + 0.25f + k * 0.38f, ox + 0.3f + k * 0.38f, oy, 0.07f, z0 + 0.225f, z0 + 0.225f, 0xFF455A64);   // anéis do cano
                for (int k = 0; k < 4; k++) strip(ox - 0.55f + k * 0.18f, ox - 0.5f + k * 0.18f, oy, 0.1f, z0 + 0.325f, z0 + 0.325f, 0xFF607D8B);   // aletas do receptor
                strip(ox + 1.5f, ox + 1.58f, oy, 0.05f, z0 + 0.285f, z0 + 0.285f, 0xFF212121);   // boca do cano
            } else {
                // Vulcan .50: bloco de canos giratórios, mais grosso e longo
                box(z0, ox - 0.3f, oy, 0.8f, 0.52f, 0.46f, GUN);
                box(z0 + 0.05f, ox - 0.35f, oy - (sd == 0 ? -0.34f : sd * 0.34f), 0.42f, 0.22f, 0.3f, 0xFFFFB300);
                box(z0 + 0.07f, ox + 0.6f, oy, 1.15f, 0.4f, 0.36f, GUN_DARK);
                for (int k = 0; k < 3; k++) strip(ox + 0.05f, ox + 1.15f, oy + (k - 1) * 0.12f, 0.03f, z0 + 0.43f, z0 + 0.43f, k == spin ? 0xFFCFD8DC : 0xFF78909C);
                box(z0 + 0.05f, ox + 1.25f, oy, 0.14f, 0.46f, 0.42f, STEEL);
                for (int k = 0; k < 5; k++) strip(ox + 0.1f + k * 0.2f, ox + 0.16f + k * 0.2f, oy, 0.18f, z0 + 0.365f, z0 + 0.365f, 0xFF546E7A);   // anéis do bloco de canos
                for (int k = 0; k < 3; k++) strip(ox - 0.6f + k * 0.15f, ox - 0.55f + k * 0.15f, oy, 0.24f, z0 + 0.465f, z0 + 0.465f, 0xFF78909C);
            }
        }
    }

    /** Arma pesada no teto: casulo de mísseis, morteiro ou bobina EMP. */
    private void heavyWeapon(float mid, float z0) {
        int w = lo.weapon[1];
        if (w < 0) return;
        if (w == Catalog.W_MISSILE) {
            box(z0, mid, 0, 0.3f, 0.3f, 0.14f, GUN_DARK);
            float pz = z0 + 0.14f, front = mid + 0.62f;
            if (!frontNear) warheads(front, pz);
            box(pz, mid, 0, 1.25f, 1.15f, 0.56f, 0xFF556B2F);
            for (int sd = -1; sd <= 1; sd += 2) strip(mid - 0.55f, mid + 0.55f, sd * 0.45f, 0.06f, pz + 0.57f, pz + 0.57f, 0xFFFFD600);
            strip(mid - 0.3f, mid + 0.3f, 0, 0.12f, pz + 0.57f, pz + 0.57f, 0xFF33402A);
            if (frontNear) warheads(front, pz);
        } else if (w == Catalog.W_MORTAR) {
            box(z0, mid, 0, 1.0f, 1.0f, 0.22f, GUN);
            for (int sd = -1; sd <= 1; sd += 2) box(z0 + 0.22f, mid - 0.25f, sd * 0.38f, 0.22f, 0.16f, 0.3f, 0xFFFFB300);
            // tubo inclinado para a frente: segmentos subindo
            int tube = 0xFF4E5B31;
            for (int kk = 0; kk < 4; kk++) { float k = frontNear ? kk : 3 - kk; box(z0 + 0.22f + k * 0.2f, mid - 0.05f + k * 0.16f, 0, 0.42f, 0.46f, 0.42f, k == 3 ? 0xFF5D6B3A : tube); }
            strip(mid + 0.33f, mid + 0.61f, 0, 0.16f, z0 + 1.245f, z0 + 1.245f, 0xFF0A0A0A);
            box(z0 + 0.22f, mid, 0, 0.7f, 0.62f, 0.1f, GUN_DARK);
        } else {
            // EMP: mastro com bobinas e esfera pulsante
            box(z0, mid, 0, 0.18f, 0.18f, 0.7f, GUN_DARK);
            float p = pulse(10f);
            int ca = mix(0xFF1565C0, 0xFF40C4FF, p), cb = mix(0xFF40C4FF, 0xFF1565C0, p);
            glow(z0 + 0.18f, mid, 0, 0.95f, 0.95f, 0.09f, ca, 1.2f);
            glow(z0 + 0.38f, mid, 0, 0.72f, 0.72f, 0.09f, cb, 1.2f);
            glow(z0 + 0.56f, mid, 0, 0.5f, 0.5f, 0.09f, ca, 1.2f);
            glow(z0 + 0.7f, mid, 0, 0.36f, 0.36f, 0.34f, mix(0xFFB3E5FC, 0xFFFFFFFF, p), 1.4f);
        }
    }

    /** Mísseis Hellfire: seis mísseis finos (2 fileiras x 3) apontando para a frente, com ogiva escura, corpo verde-oliva e quatro aletas pequenas. */
    private void warheads(float front, float pz) {
        for (int row = 1; row >= 0; row--)
            for (int col = -1; col <= 1; col++) {
                float oy = col * 0.34f, zz = pz + 0.1f + row * 0.25f, x0 = front - 0.55f;
                box(zz, x0 + 0.3f, oy, 0.9f, 0.1f, 0.1f, 0xFF6B7A4A);               // corpo fino
                box(zz + 0.01f, x0 + 0.82f, oy, 0.2f, 0.08f, 0.08f, 0xFF263238);    // buscador/ogiva
                box(zz + 0.045f, x0 - 0.02f, oy, 0.14f, 0.22f, 0.02f, 0xFF455A64);   // aletas traseiras (horizontais)
                box(zz - 0.045f, x0 - 0.02f, oy, 0.14f, 0.02f, 0.2f, 0xFF455A64);    // aletas traseiras (verticais)
                box(zz + 0.03f, x0 + 0.42f, oy, 0.06f, 0.02f, 0.14f, 0xFF90A4AE);    // faixa de identificação
            }
    }

    /** Arma traseira presa no engate: dispensador de minas, tambor de óleo, tanques de napalm ou bateria flak. */
    private void rearWeapon(float tail) {
        int w = lo.weapon[2];
        if (w < 0) return;
        float ox = tail - 0.5f, z0 = base - 0.05f;
        box(z0 + 0.05f, tail - 0.18f, 0, 0.4f, 0.22f, 0.12f, GUN_DARK); // engate
        switch (w) {
            case Catalog.W_MINE: {
                box(z0, ox, 0, 0.7f, 1.3f, 0.55f, 0xFFFFC107);
                for (int k = 0; k < 4; k++) strip(ox - 0.33f, ox + 0.33f, -0.45f + k * 0.3f, 0.07f, z0 + 0.56f, z0 + 0.56f, 0xFF212121);
                glow(z0 + 0.56f, ox + 0.15f, 0, 0.14f, 0.14f, 0.1f, (int) (now * 4) % 2 == 0 ? 0xFFFF1744 : 0xFF5C1020, 1.4f);
                if (!frontNear) fquad(ox - 0.355f, -0.35f, 0.35f, z0 + 0.08f, z0 + 0.2f, 0xFF111111);
                break;
            }
            case Catalog.W_OIL: {
                box(z0, ox, 0, 0.8f, 0.85f, 0.88f, 0xFF1B1B1B);
                box(z0 + 0.38f, ox, 0, 0.82f, 0.87f, 0.14f, 0xFFFF6F00);
                box(z0 + 0.12f, ox, 0, 0.83f, 0.88f, 0.05f, 0xFF616161); box(z0 + 0.74f, ox, 0, 0.83f, 0.88f, 0.05f, 0xFF616161);
                strip(ox - 0.2f, ox + 0.2f, 0.1f, 0.12f, z0 + 0.885f, z0 + 0.885f, 0xFF424242);
                box(z0 + 0.12f, ox - 0.55f, 0, 0.35f, 0.14f, 0.14f, 0xFF424242);
                box(z0 + 0.06f, ox - 0.72f, 0, 0.08f, 0.5f, 0.12f, 0xFF212121);
                break;
            }
            case Catalog.W_NAPALM: {
                float[] sides = sides2;
                for (float sd : sides) {
                    box(z0, ox, sd * 0.32f, 0.6f, 0.5f, 0.85f, 0xFFD84315);
                    box(z0 + 0.85f, ox, sd * 0.32f, 0.3f, 0.3f, 0.1f, 0xFF3E2723);
                    strip(ox - 0.28f, ox + 0.28f, sd * 0.32f, 0.2f, z0 + 0.5f, z0 + 0.5f, 0xFFFFD600);
                }
                box(z0 + 0.2f, ox - 0.45f, 0, 0.36f, 0.26f, 0.26f, GUN_DARK);
                glow(z0 + 0.24f, ox - 0.66f, 0, 0.08f, 0.2f, 0.18f, mix(0xFFFF6D00, 0xFFFFE57F, pulse(14f)), 1.4f);
                break;
            }
            default: {
                box(z0, ox, 0, 0.85f, 1.15f, 0.3f, 0xFF455A64);
                for (int a = 1; a >= -1; a -= 2) for (int b = -1; b <= 1; b += 2) {
                    float px = ox + a * 0.2f * (frontNear ? -1 : 1), py = b * 0.27f * ns;
                    box(z0 + 0.3f, px, py, 0.17f, 0.17f, 0.55f, GUN_DARK);
                    box(z0 + 0.85f, px, py, 0.17f, 0.17f, 0.06f, 0xFFFF9100);
                }
            }
        }
    }

    /** Utilitário: garrafas de nitro (azuis) ou propulsores de salto nas laterais. */
    private void utility(float side, boolean near) {
        int w = lo.weapon[3];
        float off = (fx & Catalog.FX_PLATES) != 0 ? 0.32f : 0.17f;
        float oy = side * (bw / 2f + off);
        if (w == Catalog.W_NITRO) {
            float len = Math.min(L * 0.28f, 1.3f);
            box(base + 0.02f, 0, oy, len, 0.3f, 0.3f, 0xFF1565C0);
            for (int e = -1; e <= 1; e += 2) box(base + 0.04f, e * (len / 2f + 0.05f), oy, 0.1f, 0.26f, 0.26f, CHROME);
            strip(-len * 0.25f, len * 0.25f, oy, 0.06f, base + 0.325f, base + 0.325f, 0xFFFFFFFF);
            if (near) vquad(-len * 0.3f, len * 0.3f, oy + side * 0.151f, base + 0.12f, base + 0.2f, 0xFF00E5FF);
        } else if (w == Catalog.W_JETS) {
            for (int e = -1; e <= 1; e += 2) {
                float px = e * 0.12f * L;
                box(base - 0.1f, px, oy, 0.5f, 0.36f, 0.45f, GUN);
                glow(base - 0.22f, px, oy, 0.38f, 0.26f, 0.12f, mix(0xFFFF6D00, 0xFFFFAB40, pulse(11f)), 1.35f);
                box(base + 0.35f, px, oy, 0.56f, 0.4f, 0.06f, 0xFFFFB300);
            }
        }
    }
}
