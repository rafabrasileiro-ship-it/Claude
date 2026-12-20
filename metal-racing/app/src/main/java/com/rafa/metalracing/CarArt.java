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
        float hoodUp, L, W, hb, hoodStart, hoodF, gw = 0.80f, bwF = 0.92f;
        float[][] segs;             // faixas do corpo (calculadas uma vez)
        float[][] gh;               // perfil da cabine {x (fração), altura acima da cintura}; null = aberto
        float[] axles = {-0.31f, 0.31f};
        float wheelR = 0.9f, wheelW = 0.55f, ride = 0.40f;
        boolean open, hover, armored, bed, gunLow, tracks, intakes, jet, tractor, trike, drill, loco, apc, tatra;
        float bedEnd, cargoEnd = -9f, cargoH, trackA, trackB;
    }

    private static final float[][] GH_HATCH = {{-0.50f, 0.20f}, {-0.43f, 0.60f}, {-0.03f, 0.60f}, {0.14f, 0f}};
    private static final float[][] GH_SEDAN = {{-0.29f, 0f}, {-0.17f, 0.58f}, {0.03f, 0.58f}, {0.20f, 0f}};
    private static final float[][] GH_PICKUP = {{-0.07f, 0.62f}, {0.14f, 0.62f}, {0.28f, 0f}};
    private static final float[][] GH_SUV = {{-0.50f, 0.52f}, {-0.45f, 0.72f}, {0.02f, 0.72f}, {0.21f, 0f}};
    private static final float[][] GH_MUSCLE = {{-0.42f, 0.08f}, {-0.20f, 0.50f}, {-0.04f, 0.50f}, {0.07f, 0f}};
    private static final float[][] GH_OPALA = {{-0.31f, 0.14f}, {-0.22f, 0.56f}, {-0.03f, 0.56f}, {0.14f, 0f}};
    private static final float[][] GH_MAVERICK = {{-0.36f, 0.08f}, {-0.23f, 0.52f}, {-0.05f, 0.52f}, {0.12f, 0f}};
    private static final float[][] GH_WEDGE = {{-0.34f, 0f}, {-0.20f, 0.42f}, {-0.04f, 0.42f}, {0.12f, 0f}};
    private static final float[][] GH_JET = {{0.02f, 0f}, {0.09f, 0.62f}, {0.19f, 0.62f}, {0.31f, 0f}};
    private static final float[][] GH_TRACTOR = {{-0.14f, 1.5f}, {0.20f, 1.5f}, {0.30f, 0.52f}};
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
            case Catalog.SH_OPALA:  set(sp, 5.1f, 2.0f, 0.62f, 0.12f, 0.80f, GH_OPALA); break;
            case Catalog.SH_MAVERICK: set(sp, 4.6f, 1.95f, 0.60f, 0.10f, 0.78f, GH_MAVERICK); break;
            case Catalog.SH_PICKUP: set(sp, 5.3f, 2.25f, 0.80f, 0.28f, 0.88f, GH_PICKUP); sp.bed = true; sp.bedEnd = -0.08f; sp.axles = new float[]{-0.32f, 0.31f}; break;
            case Catalog.SH_SUV:    set(sp, 4.7f, 2.20f, 0.80f, 0.21f, 0.90f, GH_SUV); break;
            case Catalog.SH_DRILL:  set(sp, 4.8f, 2.25f, 0.82f, 0.30f, 0.80f, GH_SUV); sp.drill = true; break;
            case Catalog.SH_LOCO:   set(sp, 7.6f, 2.3f, 0.5f, 0.2f, 1.0f, null); sp.open = true; sp.loco = true; sp.bwF = 0.82f; sp.wheelR = 1.7f; sp.wheelW = 0.3f; sp.ride = 0.55f; sp.axles = new float[]{-0.30f, 0.30f}; break;
            case Catalog.SH_APC:    set(sp, 6.6f, 2.5f, 0.5f, 0.2f, 1.0f, null); sp.open = true; sp.apc = true; sp.bwF = 0.8f; sp.wheelR = 1.4f; sp.wheelW = 0.6f; sp.ride = 0.45f; sp.axles = new float[]{-0.29f, 0.2f}; break;
            case Catalog.SH_TATRA:  set(sp, 8.8f, 2.6f, 0.5f, 0.2f, 1.0f, null); sp.open = true; sp.tatra = true; sp.bwF = 0.78f; sp.wheelR = 1.45f; sp.wheelW = 0.6f; sp.ride = 0.5f; sp.axles = new float[]{-0.27f, 0.33f}; break;
            case Catalog.SH_MUSCLE: set(sp, 4.8f, 2.20f, 0.60f, 0.05f, 0.84f, GH_MUSCLE); break;
            case Catalog.SH_WEDGE:  set(sp, 4.6f, 2.20f, 0.50f, -0.06f, 0.42f, GH_WEDGE); sp.gw = 0.58f; sp.axles = new float[]{-0.30f, 0.30f}; sp.ride = 0.32f; sp.intakes = true; break;
            case Catalog.SH_BUGGY:  set(sp, 3.9f, 2.15f, 0.42f, 0.18f, 0.72f, null); sp.open = true; sp.bwF = 0.62f; sp.wheelR = 1.0f; sp.wheelW = 0.6f; sp.ride = 0.45f; break;
            case Catalog.SH_TRUCK:  set(sp, 6.2f, 2.45f, 0.85f, 0.44f, 0.95f, GH_TRUCK); sp.cargoEnd = 0.08f; sp.cargoH = 1.15f; sp.gunLow = true;
                                    sp.axles = new float[]{-0.38f, -0.17f, 0.31f}; sp.wheelR = 1.1f; sp.wheelW = 0.6f; sp.ride = 0.55f; break;
            case Catalog.SH_HALFTRACK: set(sp, 5.4f, 2.45f, 0.85f, 0.18f, 0.55f, GH_HTRACK); sp.armored = true; sp.tracks = true; sp.trackA = -0.47f; sp.trackB = 0.04f;
                                    sp.axles = new float[]{0.33f}; sp.wheelR = 1.0f; sp.wheelW = 0.6f; sp.ride = 0.5f; break;
            case Catalog.SH_HOVER:  set(sp, 4.6f, 2.30f, 0.50f, -0.02f, 0.45f, GH_WEDGE); sp.gw = 0.55f; sp.hover = true; sp.axles = new float[0]; sp.ride = 0.75f; break;
            case Catalog.SH_TRACTOR: set(sp, 7.4f, 2.5f, 0.95f, 0.30f, 1.0f, GH_TRACTOR); sp.tractor = true; sp.hoodUp = 0.52f; sp.gw = 0.92f; sp.axles = new float[]{-0.412f, -0.223f, 0.335f}; sp.wheelR = 1.3f; sp.wheelW = 0.76f; sp.ride = 1.0f; sp.gunLow = true; break;
            case Catalog.SH_TRIKE:  set(sp, 4.6f, 2.3f, 0.5f, 0.2f, 1.0f, null); sp.open = true; sp.trike = true; sp.bwF = 0.36f; sp.wheelR = 1.5f; sp.wheelW = 0.9f; sp.ride = 0.6f; sp.axles = new float[]{-0.22f, 0.36f}; break;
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
        float tip = vulcan ? 1.16f : 1.58f, fwd, lat, z;
        if (sp.jet) { fwd = jetGunX() + tip; lat = side * (sp.W * sp.bwF / 2f + 0.55f); z = sp.ride + sp.hb * 0.55f + 0.3f; }
        else {
            float nose = 0.5f * sp.L, ox = sp.gunLow ? nose + 0.15f : nose - 0.6f;
            fwd = ox + tip; lat = Catalog.isDual(weapon) ? side * sp.W * 0.26f : 0f;
            float hz = sp.hb + sp.hoodUp;
            if (!sp.gunLow) { float a = sp.hoodStart * sp.L, b = 0.5f * sp.L; if (ox > a) hz = sp.hb + (sp.hb * sp.hoodF - sp.hb) * Math.min(1f, (ox - a) / Math.max(0.01f, b - a)); z = sp.ride + hz + 0.3f; }
            else z = sp.ride + sp.hb * 0.25f + 0.3f;
        }
        return new float[]{fwd * SCALE, lat * SCALE, z * SCALE};
    }

    // ================================================================ primitivas
    private final float[] pwx = new float[4], pwy = new float[4], th = new float[4], pts16 = new float[32], pts8 = new float[16], cpt16 = new float[32], sides2 = new float[2], sides1 = new float[1];
    private static final float[] PLX = {1, 1, -1, -1}, PLY = {1, -1, -1, 1};
    private float x, y, c, s, yaw;   // pose do carro sendo desenhado
    private float ancX, ancY;        // âncora (tela) das texturas de pintura: acompanham o carro
    private boolean gloss;           // true enquanto desenha armas e tanques: filete de reflexo metálico nas faces de cima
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
        r.polyS(cv, Renderer.shade(color, lit), vsx[a], vsy[a], vsx[b], vsy[b], vsx[c2], vsy[c2], vsx[d], vsy[d]);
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
    private final float[] qx = new float[16], qy = new float[16], qz = new float[16];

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

    /** Prisma: base em z0, altura hF na frente (+x local) e hB atrás. Painéis grandes ganham chanfro claro no topo, sombra no pé, brilho e desgaste de pintura. */
    private void prism(float z0, float ox, float oy, float len, float wid, float hF, float hB, int side, int top, float lm) {
        item(ox - len / 2f, ox + len / 2f, oy - wid / 2f, oy + wid / 2f, z0 + Math.min(0f, Math.min(hF, hB)), z0 + Math.max(0f, Math.max(hF, hB)));
        if (tilt) { prismT(z0, ox, oy, len, wid, hF, hB, side, top, lm); return; }
        float cx = wx(ox, oy), cy = wy(ox, oy);
        th[0] = hF; th[1] = hF; th[2] = hB; th[3] = hB;
        for (int i = 0; i < 4; i++) {
            float lx = PLX[i] * len / 2, ly = PLY[i] * wid / 2;
            pwx[i] = cx + lx * c - ly * s; pwy[i] = cy + lx * s + ly * c;
        }
        final float zs = r.S * 0.95f;
        for (int i = 0; i < 4; i++) {
            int j = (i + 1) % 4;
            float ex = pwy[j] - pwy[i], ey = -(pwx[j] - pwx[i]);
            float mx = (pwx[i] + pwx[j]) / 2 - cx, my = (pwy[i] + pwy[j]) / 2 - cy;
            if (ex * mx + ey * my < 0) { ex = -ex; ey = -ey; }
            float l = (float) Math.hypot(ex, ey); if (l < 1e-6f) continue; ex /= l; ey /= l;
            if (ex + ey <= 0) continue;
            float lit = 0.55f + 0.45f * Math.max(0f, -ex * 0.5f + ey * 0.2f + 0.6f);
            float x0 = r.sx(pwx[i], pwy[i]), y0 = r.sy(pwx[i], pwy[i], z0), x1 = r.sx(pwx[j], pwy[j]), y1 = r.sy(pwx[j], pwy[j], z0);
            float x2 = r.sx(pwx[j], pwy[j]), y2 = r.sy(pwx[j], pwy[j], z0 + th[j]), x3 = r.sx(pwx[i], pwy[i]), y3 = r.sy(pwx[i], pwy[i], z0 + th[i]);
            r.polyS(cv, Renderer.shade(side, lit * 0.85f * lm), x0, y0, x1, y1, x2, y2, x3, y3);
            float hmin = Math.min(th[i], th[j]), ew = (i & 1) == 0 ? wid : len;
            if (hmin >= 0.28f && ew >= 0.55f) {
                float bh = Math.min(0.08f, hmin * 0.14f) * zs, ah = Math.min(0.16f, hmin * 0.26f) * zs;
                r.polyS(cv, Renderer.shade(side, lit * 0.85f * lm * 1.25f), x3, y3, x2, y2, x2, y2 + bh, x3, y3 + bh);          // chanfro claro na aresta de cima
                r.polyS(cv, Renderer.shade(side, lit * 0.85f * lm * 0.8f), x0, y0, x1, y1, x1, y1 - ah, x0, y0 - ah);          // sombra de contato na base
                   // desgaste da pintura nas laterais maiores
            }
        }
        float slope = (hB - hF) / Math.max(0.01f, len);
        float tl = Math.max(0.7f, Math.min(1.35f, 1.12f + slope * (-c * 0.5f + s * 0.2f) * 0.5f));
        float t0x = r.sx(pwx[0], pwy[0]), t0y = r.sy(pwx[0], pwy[0], z0 + hF), t1x = r.sx(pwx[1], pwy[1]), t1y = r.sy(pwx[1], pwy[1], z0 + hF);
        float t2x = r.sx(pwx[2], pwy[2]), t2y = r.sy(pwx[2], pwy[2], z0 + hB), t3x = r.sx(pwx[3], pwy[3]), t3y = r.sy(pwx[3], pwy[3], z0 + hB);
        r.polyS(cv, Renderer.shade(top, tl * lm), t0x, t0y, t1x, t1y, t2x, t2y, t3x, t3y);
        if (gloss && len >= 0.25f && wid >= 0.09f && Math.abs(hF - hB) < 0.01f) {
            // filete de reflexo metálico ao longo do comprimento, do lado voltado para a luz (canos, receptores, tanques, casulos)
            final float u0 = 0.24f, u1 = 0.40f;
            r.polyS(cv, Renderer.shade(top, tl * lm * 1.3f), t0x + (t1x - t0x) * u0, t0y + (t1y - t0y) * u0, t3x + (t2x - t3x) * u0, t3y + (t2y - t3y) * u0,
                    t3x + (t2x - t3x) * u1, t3y + (t2y - t3y) * u1, t0x + (t1x - t0x) * u1, t0y + (t1y - t0y) * u1);
        }
        if (len >= 0.9f && wid >= 0.9f) {
            // reflexo diagonal de luz sobre a tinta (faixa do lado +y para o lado -y) e desgaste
            float a0 = 0.10f, aw = 0.13f, ad = 0.38f;
            r.polyS(cv, Renderer.shade(top, tl * lm * 1.1f), t0x + (t3x - t0x) * a0, t0y + (t3y - t0y) * a0, t0x + (t3x - t0x) * (a0 + aw), t0y + (t3y - t0y) * (a0 + aw),
                    t1x + (t2x - t1x) * (a0 + aw + ad), t1y + (t2y - t1y) * (a0 + aw + ad), t1x + (t2x - t1x) * (a0 + ad), t1y + (t2y - t1y) * (a0 + ad));
            if (len * wid >= 1.6f) {
            }
        }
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
        item(ox - rad, ox + rad, oy, oy, oz - rad, oz + rad);
        float[] pts = pts16;
        for (int k = 0; k < 16; k++) {
            double a = k * Math.PI / 8 + Math.PI / 16;
            float lx = ox + (float) Math.cos(a) * rad, lz = oz + (float) Math.sin(a) * rad;
            if (tilt) { tw(lx, oy, lz); qx[k] = ow[0]; qy[k] = ow[1]; qz[k] = ow[2]; pts[k * 2] = r.sx(ow[0], ow[1]); pts[k * 2 + 1] = r.sy(ow[0], ow[1], ow[2]); continue; }
            pts[k * 2] = r.sx(wx(lx, oy), wy(lx, oy)); pts[k * 2 + 1] = r.sy(wx(lx, oy), wy(lx, oy), lz);
        }
        if (tilt && tBack(qx, qy, qz, 16)) return;
        r.polyS(cv, color, pts);
    }

    private void quad(int color, float ax, float ay, float az, float bx, float by, float bz, float cx2, float cy2, float cz, float dx, float dy, float dz) {
        item(Math.min(Math.min(ax, bx), Math.min(cx2, dx)), Math.max(Math.max(ax, bx), Math.max(cx2, dx)), Math.min(Math.min(ay, by), Math.min(cy2, dy)), Math.max(Math.max(ay, by), Math.max(cy2, dy)),
                Math.min(Math.min(az, bz), Math.min(cz, dz)), Math.max(Math.max(az, bz), Math.max(cz, dz)));
        if (tilt) {
            float[] lxs = {ax, bx, cx2, dx}, lys = {ay, by, cy2, dy}, lzs = {az, bz, cz, dz};
            for (int i = 0; i < 4; i++) { tw(lxs[i], lys[i], lzs[i]); qx[i] = ow[0]; qy[i] = ow[1]; qz[i] = ow[2]; }
            if (tBack(qx, qy, qz, 4)) return;
            r.polyS(cv, color, r.sx(qx[0], qy[0]), r.sy(qx[0], qy[0], qz[0]), r.sx(qx[1], qy[1]), r.sy(qx[1], qy[1], qz[1]),
                    r.sx(qx[2], qy[2]), r.sy(qx[2], qy[2], qz[2]), r.sx(qx[3], qy[3]), r.sy(qx[3], qy[3], qz[3]));
            return;
        }
        r.polyS(cv, color, r.sx(wx(ax, ay), wy(ax, ay)), r.sy(wx(ax, ay), wy(ax, ay), az), r.sx(wx(bx, by), wy(bx, by)), r.sy(wx(bx, by), wy(bx, by), bz),
                r.sx(wx(cx2, cy2), wy(cx2, cy2)), r.sy(wx(cx2, cy2), wy(cx2, cy2), cz), r.sx(wx(dx, dy), wy(dx, dy)), r.sy(wx(dx, dy), wy(dx, dy), dz));
    }

    /** Cor OPACA equivalente a pintar argb (translúcido) sobre a cor base: nenhuma superfície do veículo é translúcida. */
    private static int over(int base, int argb) {
        float t = (argb >>> 24) / 255f, u = 1f - t;
        int r = (int) (((base >> 16) & 255) * u + ((argb >> 16) & 255) * t), g = (int) (((base >> 8) & 255) * u + ((argb >> 8) & 255) * t), b = (int) ((base & 255) * u + (argb & 255) * t);
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }

    private static int mix(int a, int b, float t) {
        t = Math.max(0f, Math.min(1f, t));
        int ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
        return 0xFF000000 | ((int) (ar + (br - ar) * t) << 16) | ((int) (ag + (bg - ag) * t) << 8) | (int) (ab + (bb - ab) * t);
    }

    // ================================================================ ordem de pintura por profundidade
    // Cada primitiva (prisma, cilindro, quadrilátero...) é um "item" com uma caixa alinhada aos eixos do carro. Os polígonos são gravados
    // (Renderer.recOn) e, no fim do carro, os itens são pintados em ordem de profundidade: se duas caixas estão separadas ao longo de um
    // eixo, a do lado da câmera vem depois (decalques colados numa face seguem a face; o lado de trás fica coberto). Peças embutidas em
    // outras mantêm a ordem em que foram chamadas. A ordem só depende das caixas e do lado de que a câmera vê cada eixo: fica em cache.
    private boolean sorting;
    private int nIt;
    private int[] itP0 = new int[1024], itP1 = new int[1024];
    private float[] itB = new float[1024 * 6];
    private boolean[] itBd = new boolean[1024];
    private int[] adjOff = new int[1025], adjFill = new int[1025], predOff = new int[1025], stk = new int[1024], cur = new int[1024];
    private byte[] state = new byte[1024];
    private int[] eFrom = new int[8192], eTo = new int[8192], adj = new int[8192], pred = new int[8192];
    private final float[] dAx = new float[3];
    private static final float SEP_EPS = 0.02f;
    private boolean ovOn; private final float[] ovBox = new float[6];
    /** Até ovOn = false, todos os itens usam esta caixa (peças que se movem com a animação). */
    private void ovSet(float xa, float xb, float ya, float yb, float za, float zb) {
        ovBox[0] = Math.min(xa, xb); ovBox[1] = Math.max(xa, xb); ovBox[2] = Math.min(ya, yb); ovBox[3] = Math.max(ya, yb); ovBox[4] = Math.min(za, zb); ovBox[5] = Math.max(za, zb); ovOn = true;
    }

    private void growItems() {
        int m = itP0.length * 2;
        itP0 = java.util.Arrays.copyOf(itP0, m); itP1 = java.util.Arrays.copyOf(itP1, m); itB = java.util.Arrays.copyOf(itB, m * 6);
        itBd = java.util.Arrays.copyOf(itBd, m); adjOff = new int[m + 1]; adjFill = new int[m + 1]; predOff = new int[m + 1]; stk = new int[m]; cur = new int[m]; state = new byte[m];
    }

    /** Abre um item limitado pela caixa (coordenadas locais do carro); os polígonos desenhados a seguir pertencem a ele. */
    private void item(float xa, float xb, float ya, float yb, float za, float zb) {
        if (!sorting) return;
        if (ovOn) { xa = ovBox[0]; xb = ovBox[1]; ya = ovBox[2]; yb = ovBox[3]; za = ovBox[4]; zb = ovBox[5]; }   // peça animada: caixa fixa que envolve todo o movimento
        if (nIt > 0) itP1[nIt - 1] = r.recN;
        if (nIt == itP0.length) growItems();
        int k = nIt++, o = k * 6;
        itP0[k] = r.recN; itBd[k] = true;
        itB[o] = Math.min(xa, xb); itB[o + 1] = Math.max(xa, xb); itB[o + 2] = Math.min(ya, yb); itB[o + 3] = Math.max(ya, yb); itB[o + 4] = Math.min(za, zb); itB[o + 5] = Math.max(za, zb);
    }

    /** Item sem caixa conhecida (mantém a ordem de chamada em relação a todos). */
    private void itemFree() {
        if (!sorting) return;
        if (nIt > 0) itP1[nIt - 1] = r.recN;
        if (nIt == itP0.length) growItems();
        int k = nIt++;
        itP0[k] = r.recN; itBd[k] = false;
    }

    private void beginSort() {
        nIt = 0; r.recReset(); r.recOn = true; sorting = true;
        itemFree();
    }

    /** +1 se o item i deve ser pintado antes do j (está mais longe), -1 se depois, 0 se indeterminado. Eixos que se contradizem: as peças não se encobrem. */
    private int farther(int i, int j) {
        if (!itBd[i] || !itBd[j]) return 0;
        int oi = i * 6, oj = j * 6, v = 0;
        for (int k = 0; k < 3; k++) {
            float d = dAx[k];
            float imn = itB[oi + 2 * k], imx = itB[oi + 2 * k + 1], jmn = itB[oj + 2 * k], jmx = itB[oj + 2 * k + 1];
            if (imx - imn <= SEP_EPS && jmx - jmn <= SEP_EPS && Math.abs(imn - jmn) <= SEP_EPS) return 0;   // decalques no mesmo plano: vale a ordem de chamada
            if (Math.abs(d) < 0.02f) continue;
            boolean ij = itB[oi + 2 * k + 1] <= itB[oj + 2 * k] + SEP_EPS;   // i abaixo de j ao longo do eixo k
            boolean ji = itB[oj + 2 * k + 1] <= itB[oi + 2 * k] + SEP_EPS;
            if (ij == ji) continue;
            int f = (ij == (d > 0f)) ? 1 : -1;
            if (v != 0 && v != f) return 0;
            v = f;
        }
        return v;
    }

    /** Uma das caixas está (quase) toda dentro da outra: peça embutida, cuja ordem de chamada é parte do desenho. */
    private boolean boxesNested(int i, int j) {
        int oi = i * 6, oj = j * 6;
        boolean iIn = true, jIn = true;
        for (int k = 0; k < 6; k += 2) {
            float imn = itB[oi + k], imx = itB[oi + k + 1], jmn = itB[oj + k], jmx = itB[oj + k + 1];
            float ov = Math.min(imx, jmx) - Math.max(imn, jmn);
            if (ov < -SEP_EPS) return false;
            if (ov < (imx - imn) * 0.55f - SEP_EPS) iIn = false;
            if (ov < (jmx - jmn) * 0.55f - SEP_EPS) jIn = false;
        }
        return iIn || jIn;
    }

    private void addEdge(int a, int b) {
        if (ne == eFrom.length) { eFrom = java.util.Arrays.copyOf(eFrom, ne * 2); eTo = java.util.Arrays.copyOf(eTo, ne * 2); adj = new int[ne * 2]; pred = new int[ne * 2]; }
        eFrom[ne] = a; eTo[ne] = b; ne++;
    }
    private int ne;

    /** Ordens já calculadas: a ordem depende só das caixas dos itens e do lado de que a câmera os vê, não do ângulo exato. */
    private final java.util.HashMap<Long, int[]> orderCache = new java.util.HashMap<>();

    /** Ordena os itens gravados e os pinta. */
    private void flushSort(Canvas cv) {
        if (!sorting) return;
        if (nIt > 0) itP1[nIt - 1] = r.recN;
        sorting = false; r.recOn = false;
        final int n = nIt;
        // direção da câmera em cada eixo local do carro
        if (tilt) { dAx[0] = tT[0] + tT[1] + tT[2] * KZ; dAx[1] = tN[0] + tN[1] + tN[2] * KZ; dAx[2] = tU[0] + tU[1] + tU[2] * KZ; }
        else { dAx[0] = c + s; dAx[1] = c - s; dAx[2] = KZ; }
        long key = n * 0x9E3779B97F4A7C15L;
        for (int k = 0; k < 3; k++) key = key * 31 + (Math.abs(dAx[k]) < 0.02f ? 0 : dAx[k] > 0f ? 1 : 2);
        for (int i = 0; i < n; i++) {
            if (!itBd[i]) { key = key * 1000003L + 7; continue; }
            int o = i * 6;
            for (int k = 0; k < 6; k++) key = key * 1000003L + Math.round((itB[o + k] - (k >= 4 ? base : 0f)) * 4f);   // relativo à base: a altura do carro não muda a ordem
        }
        int[] perm = orderCache.get(key);
        if (perm == null || perm.length != n) {
            perm = computeOrder(n);
            if (orderCache.size() > 160) orderCache.clear();
            orderCache.put(key, perm);
        }
        for (int q = 0; q < n; q++) { int i = perm[q]; for (int pI = itP0[i]; pI < itP1[i]; pI++) r.recReplay(cv, pI); }
    }

    /** Ordem de pintura de todos os itens: seguem a ordem de chamada, e cada um traz antes de si (só quando preciso) os que estão mais longe da câmera. */
    private int[] computeOrder(int n) {
        ne = 0;
        for (int i = 0; i < n; i++) {
            if (!itBd[i]) continue;
            for (int j = i + 1; j < n; j++) {
                if (!itBd[j]) continue;
                int f = farther(i, j);
                if (f > 0) addEdge(i, j); else if (f < 0) addEdge(j, i);
                else if (boxesNested(i, j)) addEdge(i, j);   // peça embutida em outra: vale a ordem de chamada
            }
        }
        java.util.Arrays.fill(adjOff, 0, n + 1, 0); java.util.Arrays.fill(predOff, 0, n + 1, 0);
        for (int e = 0; e < ne; e++) { adjOff[eFrom[e] + 1]++; predOff[eTo[e] + 1]++; }
        for (int i = 0; i < n; i++) { adjOff[i + 1] += adjOff[i]; predOff[i + 1] += predOff[i]; }
        System.arraycopy(adjOff, 0, adjFill, 0, n + 1);
        for (int e = 0; e < ne; e++) adj[adjFill[eFrom[e]]++] = eTo[e];
        System.arraycopy(predOff, 0, adjFill, 0, n + 1);
        for (int i = 0; i < n; i++) for (int e = adjOff[i]; e < adjOff[i + 1]; e++) pred[adjFill[adj[e]]++] = i;   // predecessores de cada item em ordem crescente de índice
        java.util.Arrays.fill(state, 0, n, (byte) 0);
        int[] out = new int[n];
        int placed = 0, sp0 = 0;
        for (int s0 = 0; s0 < n; s0++) {
            if (state[s0] != 0) continue;
            stk[sp0] = s0; cur[s0] = predOff[s0]; state[s0] = 1; sp0++;
            while (sp0 > 0) {
                int nd = stk[sp0 - 1];
                if (cur[nd] < predOff[nd + 1]) {
                    int pr = pred[cur[nd]++];
                    if (state[pr] == 0) { state[pr] = 1; cur[pr] = predOff[pr]; stk[sp0++] = pr; }   // (state 1 = ciclo: ignora a aresta)
                } else { sp0--; state[nd] = 2; out[placed++] = nd; }
            }
        }
        return out;
    }

    // ================================================================ carro
    private static final int GLASS = 0xFF1E2F40, GLASS_TOP = 0xFF4A7BA6, GLASS_REAR = 0xFF3C6788;
    private static final int GUN = 0xFF37474F, GUN_DARK = 0xFF263238, STEEL = 0xFF90A4AE, CHROME = 0xFFCFD8DC, TIRE = 0xFF1A1A1A;

    // estado do carro corrente
    private Spec sp; private Loadout lo; private Catalog.Chassis ch;
    float heat;    // incandescência dos canos da Vulcan (0..1)
    private float emis;   // >0: cor emissiva (não escurece com a luz)
    float wheelA;   // giro das rodas (rad) acumulado pela distância percorrida
    float spinA;   // ângulo (rad) do bloco de canos da Vulcan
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
        beginSort();
        try { drawImpl0(cv, x, y, z, yaw, lo, slotColor, now, blink); }
        finally { flushSort(cv); }
    }

    private void drawImpl0(Canvas cv, float x, float y, float z, float yaw, Loadout lo, int slotColor, double now, boolean blink) {
        this.cv = cv; this.x = x; this.y = y; this.yaw = yaw;
        ancX = r.sx(x, y); ancY = r.sy(x, y, z);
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
        if (sp.trike) { roofTop = base + 1.47f; rx0 = -1.55f; rx1 = -0.35f; }   // grelha sobre o motor
        deckTop = sp.tractor ? base + TR_DECK : base + hb + (sp.cargoEnd > -1f ? sp.cargoH : 0f) + (sp.gh != null && sp.gh[0][0] <= -0.45f ? sp.gh[0][1] : 0f);

        if (sp.hover) {
            // colchão de ar: anéis opacos no chão (antes um disco azul translúcido)
            float cx = r.sx(x, y), cy = r.sy(x, y, z + 0.05f);
            r.p.setStyle(Paint.Style.STROKE); r.p.setStrokeWidth(2.2f);
            r.p.setColor(0xFF2A7FB0); r.oval(cv, cx - 2.4f * r.S, cy - 1.0f * r.S, cx + 2.4f * r.S, cy + 1.0f * r.S);
            r.p.setStrokeWidth(1.6f); r.p.setColor(0xFF40C4FF); r.oval(cv, cx - 2.05f * r.S, cy - 0.86f * r.S, cx + 2.05f * r.S, cy + 0.86f * r.S);
            r.p.setStyle(Paint.Style.FILL);
        }

        if (sp.tractor) { drawTractor(); return; }
        if (sp.trike) { drawTrike(); return; }
        if (sp.loco) { drawLoco(); return; }
        if (sp.apc) { drawApc(); return; }
        if (sp.tatra) { drawTatra(); return; }   // cavalo mecânico: desenho próprio, mesma ordem de camadas em qualquer ângulo

        sideGroup(-ns, false);                       // 1. lado oposto à câmera
        if (sp.jet && lo.weapon[1] == Catalog.W_MISSILE) jetBellyMissiles();   //    mísseis na barriga do caça (a fuselagem os cobre por cima)
        if (sp.jet) { if (frontNear) jetRear(); else jetNose(); }
        if (frontNear) rearEnd(false); else frontEnd(false);   // 2. ponta distante
        belt();                                      // 3. cintura (inclui itens do capô quando a frente está longe)
        sideDetails();                               //    detalhes pintados na lateral visível
        if (frontNear) deckItems();                  // 4. traseira alta (aerofólio, motor exposto)
        cabin();                                     // 5. cabine / cockpit
        if (frontNear) { roofItems(); hoodItems(); } // 6. teto e capô
        else { roofItems(); deckItems(); }
        if (frontNear) { frontEnd(true); hoodGun(); } else rearEnd(true);     // 7. ponta próxima
        if (sp.jet) { if (frontNear) jetNose(); else jetRear(); jetDetails(); }
        sideGroup(ns, true);                         // 8. lado da câmera
    }

    // ---------------------------------------------------------------- cintura
    private float hoodZ(float ox) {
        float a = sp.hoodStart * L, b = 0.5f * L;
        if (sp.tractor) return base + hb + (ox > a ? sp.hoodUp : 0f);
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
        if (ch.shape == Catalog.SH_OPALA || ch.shape == Catalog.SH_MAVERICK)   // friso lateral cromado e porta única longa
            vquad(-0.40f * L, 0.40f * L, oy, base + hb * 0.40f, base + hb * 0.45f, 0xFFCFD8DC);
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
        // maçaneta (com sombra), realce nas juntas, tampa do tanque e friso do arco das rodas
        vquad(doorB - 0.45f, doorB - 0.25f, oy, base + hb * 0.7f, base + hb * 0.78f, CHROME);
        vquad(doorB - 0.45f, doorB - 0.25f, oy, base + hb * 0.68f, base + hb * 0.7f, Renderer.shade(body, 0.4f));
        vquad(doorA + 0.025f, doorA + 0.045f, oy, base + 0.12f, base + hb - 0.03f, Renderer.shade(body, 0.7f));
        vquad(doorB + 0.025f, doorB + 0.045f, oy, base + 0.12f, base + hb - 0.03f, Renderer.shade(body, 0.7f));
        vquad(doorA - 0.5f, doorA - 0.3f, oy, base + hb * 0.55f, base + hb * 0.68f, 0xFF90A4AE);   // tampa do tanque
        vquad(doorA - 0.46f, doorA - 0.34f, oy, base + hb * 0.58f, base + hb * 0.65f, 0xFF37474F);
        for (float a : sp.axles) { float ax = a * L, rw = sp.wheelR * 0.62f, top = base - sp.ride + sp.wheelR + 0.10f; if (top > base + 0.05f && top < base + hb * 0.9f) vquad(ax - rw - 0.04f, ax + rw + 0.04f, oy, top, top + 0.05f, Renderer.shade(body, 0.7f)); }
        // superfície: linha de caráter, reflexo da chapa, respingos de lama, riscos e amassados (determinísticos por modelo)
        vquad(-0.44f * L, 0.44f * L, oy, base + hb * 0.60f, base + hb * 0.625f, Renderer.shade(body, 1.35f));
        vquad(-0.44f * L, 0.44f * L, oy, base + hb * 0.575f, base + hb * 0.60f, Renderer.shade(body, 0.8f));
        
        vquad(doorA + 0.12f, doorB - 0.12f, oy, base + hb * 0.30f, base + hb * 0.36f, Renderer.shade(body, 0.9f));              // painel da porta
        vquad(-0.46f * L, 0.46f * L, oy, base + 0.10f, base + 0.24f, Renderer.shade(body, 0.62f));                              // faixa de lama na saia
        int h = ch.name.hashCode() * 31 + ch.shape;
        for (int q = 0; q < 7; q++) {
            h = h * 1103515245 + 12345; float u = ((h >>> 8) & 1023) / 1023f; h = h * 1103515245 + 12345; float v = ((h >>> 8) & 1023) / 1023f;
            float px = (-0.42f + 0.84f * u) * L, pz = base + 0.14f + v * (hb - 0.3f);
            // (sem marcas translúcidas sobre a lataria)
        }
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
    /**
     * Capota do caça: bolha em gota com seção elíptica (malha de quadriláteros). Como a bolha é convexa, basta pintar as faces
     * voltadas para a câmera, em qualquer ordem: fica opaca e sem partes vazadas em qualquer ângulo. O vidro clareia para cima
     * (reflexo do céu) e tem brilho especular; molduras escuras no arco do para-brisa e no meio, e friso na base.
     */
    private static final float[][] CAN_BANDS = {{0.205f, 0.228f}, {0.545f, 0.566f}};   // molduras (frações do comprimento, a partir da frente)
    private static final float[] CAN_T = buildCanT(), CAN_TH = buildCanTh();
    private static float[] buildCanT() {
        java.util.TreeSet<Float> ts = new java.util.TreeSet<>();
        for (int i = 0; i <= 18; i++) ts.add(i / 18f);
        for (float[] b : CAN_BANDS) { ts.add(b[0]); ts.add(b[1]); }
        float[] r = new float[ts.size()]; int k = 0; for (float v : ts) r[k++] = v; return r;
    }
    private static float[] buildCanTh() {   // ângulos da seção: friso fino em cada base (0..5° e 175..180°) e o resto uniforme
        int n = 12; float[] r = new float[n + 3];
        r[0] = 0f; r[1] = (float) Math.toRadians(5);
        for (int j = 0; j <= n; j++) r[2 + j] = (float) (Math.toRadians(5) + (Math.PI - Math.toRadians(10)) * j / n);
        float[] o = new float[n + 4]; System.arraycopy(r, 0, o, 0, n + 3); o[n + 3] = (float) Math.PI; return o;
    }
    private float[] canX = new float[0], canY, canZ, canSX, canSY, axX, axY, axZ;

    private void jetCanopy() {
        final float[] ts = CAN_T, th = CAN_TH;
        final int NI = ts.length, NJ = th.length;
        if (canX.length != NI * NJ) { canX = new float[NI * NJ]; canY = new float[NI * NJ]; canZ = new float[NI * NJ]; canSX = new float[NI * NJ]; canSY = new float[NI * NJ]; axX = new float[NI]; axY = new float[NI]; axZ = new float[NI]; }
        float xf = 0.335f * L, xr = -0.03f * L, zt = base + hb, hmax = 0.74f * hb + 0.22f, wmax = bw * 0.27f;
        item(xr - 0.05f, xf + 0.05f, -wmax - 0.05f, wmax + 0.05f, zt - 0.05f, zt + hmax + 0.05f);
        for (int i = 0; i < NI; i++) {
            float t = ts[i], x = xf - (xf - xr) * t;          // t = 0 na frente (pé do para-brisa), 1 na cauda
            float sn = (float) Math.sin(Math.PI * Math.pow(t, 0.72));   // cume a ~38% da frente, cauda longa
            float h = Math.max(0.012f, hmax * (float) Math.pow(sn, 0.6)), w = Math.max(0.025f, wmax * (float) Math.pow(sn, 0.4));
            lp(x, 0, zt); axX[i] = ow[0]; axY[i] = ow[1]; axZ[i] = ow[2];
            for (int j = 0; j < NJ; j++) {
                lp(x, w * (float) Math.cos(th[j]), zt + h * (float) Math.sin(th[j]));
                int v = i * NJ + j;
                canX[v] = ow[0]; canY[v] = ow[1]; canZ[v] = ow[2]; canSX[v] = r.sx(ow[0], ow[1]); canSY[v] = r.sy(ow[0], ow[1], ow[2]);
            }
        }
        final float vl = (float) Math.sqrt(2 + KZ * KZ), hx0 = -0.35f, hy0 = 0.2f, hz0 = 0.9f, hl = (float) Math.sqrt(hx0 * hx0 + hy0 * hy0 + hz0 * hz0);
        float lx = hx0 / hl, ly = hy0 / hl, lz = hz0 / hl;
        float hx = lx + 1f / vl, hy = ly + 1f / vl, hz = lz + KZ / vl, hn = (float) Math.sqrt(hx * hx + hy * hy + hz * hz); hx /= hn; hy /= hn; hz /= hn;
        for (int i = 0; i < NI - 1; i++) {
            float tm = (ts[i] + ts[i + 1]) / 2f;
            boolean frame = false; for (float[] b : CAN_BANDS) if (tm > b[0] && tm < b[1]) frame = true;
            float cx = (axX[i] + axX[i + 1]) / 2f, cy = (axY[i] + axY[i + 1]) / 2f, cz = (axZ[i] + axZ[i + 1]) / 2f;
            for (int j = 0; j < NJ - 1; j++) {
                int a = i * NJ + j, b = (i + 1) * NJ + j, c2 = (i + 1) * NJ + j + 1, d = i * NJ + j + 1;
                float e1x = canX[b] - canX[a], e1y = canY[b] - canY[a], e1z = canZ[b] - canZ[a];
                float e2x = canX[d] - canX[a], e2y = canY[d] - canY[a], e2z = canZ[d] - canZ[a];
                float nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
                float nl = (float) Math.sqrt(nx * nx + ny * ny + nz * nz); if (nl < 1e-9f) continue;
                nx /= nl; ny /= nl; nz /= nl;
                float mx = (canX[a] + canX[c2]) / 2f - cx, my = (canY[a] + canY[c2]) / 2f - cy, mz = (canZ[a] + canZ[c2]) / 2f - cz;
                if (nx * mx + ny * my + nz * mz < 0f) { nx = -nx; ny = -ny; nz = -nz; }
                if (nx + ny + nz * KZ <= 0.001f) continue;   // de costas para a câmera
                float dif = Math.max(0f, nx * lx + ny * ly + nz * lz);
                int col;
                if (frame || j == 0 || j == NJ - 2) col = Renderer.shade(0xFF2A3A48, 0.7f + 0.5f * dif);   // moldura e friso da base
                else {
                    float up = Math.max(0f, Math.min(1f, (nz + 0.2f) / 1.2f));                                  // de lado escuro, em cima reflete o céu
                    col = Renderer.shade(mix(0xFF173049, 0xFF6EA6D4, up), 0.78f + 0.32f * dif);
                    if (tm < CAN_BANDS[0][0]) col = mix(col, 0xFF9CCBEA, 0.18f);                                  // para-brisa mais claro
                    float spec = (float) Math.pow(Math.max(0f, nx * hx + ny * hy + nz * hz), 28);
                    if (spec > 0.02f) col = mix(col, 0xFFFFFFFF, Math.min(0.85f, spec));
                }
                polyD(col, canSX[a], canSY[a], canSX[b], canSY[b], canSX[c2], canSY[c2], canSX[d], canSY[d]);
            }
        }
    }

    /** Quadrilátero dilatado ~0,5 px a partir do centro: faces vizinhas de uma malha se sobrepõem e não deixam frestas do antisserrilhado. */
    private void polyD(int col, float x0, float y0, float x1, float y1, float x2, float y2, float x3, float y3) {
        float cx = (x0 + x1 + x2 + x3) / 4f, cy = (y0 + y1 + y2 + y3) / 4f, d = 0.4f;
        float l0 = d / Math.max(1e-3f, (float) Math.hypot(x0 - cx, y0 - cy)), l1 = d / Math.max(1e-3f, (float) Math.hypot(x1 - cx, y1 - cy));
        float l2 = d / Math.max(1e-3f, (float) Math.hypot(x2 - cx, y2 - cy)), l3 = d / Math.max(1e-3f, (float) Math.hypot(x3 - cx, y3 - cy));
        r.polyS(cv, col, x0 + (x0 - cx) * l0, y0 + (y0 - cy) * l0, x1 + (x1 - cx) * l1, y1 + (y1 - cy) * l1,
                x2 + (x2 - cx) * l2, y2 + (y2 - cy) * l2, x3 + (x3 - cx) * l3, y3 + (y3 - cy) * l3);
    }

    private void cabin() {
        if (sp.open) { cockpit(); return; }
        if (sp.jet) { jetCanopy(); return; }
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
            }
            if (!roof && !sp.armored && (tilt || (wind ? frontNear : !frontNear))) {   // reflexo do céu no vidro (faixas claras inclinadas)
                for (int g = 0; g < 2; g++) {
                    float y0 = -gwid * (0.34f - g * 0.22f), y1 = y0 + gwid * (g == 0 ? 0.13f : 0.06f);
                    quad(g == 0 ? 0xFF3F6D96 : 0xFF38607F, xa, y1, zt + hB + 0.012f, xb, y1, zt + hF + 0.012f, xb, y0, zt + hF + 0.012f, xa, y0, zt + hB + 0.012f);
                }
            }
            if (!roof && wind && !sp.armored) {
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
        if (!sp.tractor && !sp.open && !sp.hover && !sp.jet && !sp.armored) {   // antena e aleta
            post(mid - len * 0.42f, -W * 0.3f, rt, rt + 0.8f, 0.022f, GUN_DARK, STEEL);
            box(rt, mid - len * 0.42f, -W * 0.3f, 0.12f, 0.1f, 0.05f, GUN_DARK);
        }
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
        float xs = 0.31f * L, len = 2.92f, zc = base + hb * 0.39f;
        item(xs - 0.05f, xs + len + 0.05f, -noseHW(0f) - 0.05f, noseHW(0f) + 0.05f, zc - noseHH(0f) - 0.05f, zc + noseHH(0f) + 0.05f);
        // nariz liso: seções de cantos arredondados que afinam até o radome (malha convexa: só as faces voltadas para a câmera)
        final int NI = 15, NJ = 20;
        if (nsX.length != (NI + 1) * NJ) { nsX = new float[(NI + 1) * NJ]; nsY = new float[(NI + 1) * NJ]; nsZ = new float[(NI + 1) * NJ]; nsSX = new float[(NI + 1) * NJ]; nsSY = new float[(NI + 1) * NJ]; nsAX = new float[NI + 1]; nsAY = new float[NI + 1]; nsAZ = new float[NI + 1]; }
        for (int i = 0; i <= NI; i++) {
            float t = i / (float) NI, x = xs + len * t;
            float a = noseHW(t), b = noseHH(t), ex = 2f / (2.8f - 0.8f * t);   // seção: quase retangular atrás, redonda no radome
            lp(x, 0, zc); nsAX[i] = ow[0]; nsAY[i] = ow[1]; nsAZ[i] = ow[2];
            for (int j = 0; j < NJ; j++) {
                double th = 2 * Math.PI * j / NJ; float cs = (float) Math.cos(th), sn = (float) Math.sin(th);
                float ly = a * Math.signum(cs) * (float) Math.pow(Math.abs(cs), ex), lz = b * Math.signum(sn) * (float) Math.pow(Math.abs(sn), ex);
                lp(x, ly, zc + lz);
                int v = i * NJ + j; nsX[v] = ow[0]; nsY[v] = ow[1]; nsZ[v] = ow[2]; nsSX[v] = r.sx(ow[0], ow[1]); nsSY[v] = r.sy(ow[0], ow[1], ow[2]);
            }
        }
        int mid = Renderer.shade(body, 0.85f);
        float lx = -0.35f, ly = 0.2f, lz = 0.9f, ll = (float) Math.sqrt(lx * lx + ly * ly + lz * lz); lx /= ll; ly /= ll; lz /= ll;
        for (int i = 0; i < NI; i++) {
            float tm = (i + 0.5f) / NI;
            int col = tm < 0.62f ? body : tm < 0.8f ? mid : JET_DARK;
            float cx = (nsAX[i] + nsAX[i + 1]) / 2f, cy = (nsAY[i] + nsAY[i + 1]) / 2f, cz = (nsAZ[i] + nsAZ[i + 1]) / 2f;
            for (int j = 0; j < NJ; j++) {
                int jn = (j + 1) % NJ, a = i * NJ + j, b = (i + 1) * NJ + j, c2 = (i + 1) * NJ + jn, d = i * NJ + jn;
                float e1x = nsX[b] - nsX[a], e1y = nsY[b] - nsY[a], e1z = nsZ[b] - nsZ[a], e2x = nsX[d] - nsX[a], e2y = nsY[d] - nsY[a], e2z = nsZ[d] - nsZ[a];
                float nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, nl = (float) Math.sqrt(nx * nx + ny * ny + nz * nz);
                if (nl < 1e-9f) continue;
                nx /= nl; ny /= nl; nz /= nl;
                if (nx * ((nsX[a] + nsX[c2]) / 2f - cx) + ny * ((nsY[a] + nsY[c2]) / 2f - cy) + nz * ((nsZ[a] + nsZ[c2]) / 2f - cz) < 0f) { nx = -nx; ny = -ny; nz = -nz; }
                if (nx + ny + nz * KZ <= 0.001f) continue;
                float dif = Math.max(0f, nx * lx + ny * ly + nz * lz);
                polyD(Renderer.shade(col, 0.6f + 0.56f * dif), nsSX[a], nsSY[a], nsSX[b], nsSY[b], nsSX[c2], nsSY[c2], nsSX[d], nsSY[d]);
            }
        }
        // ponta do radome tampada (a última seção é pequena)
        box(zc - hb * 0.02f, xs + len + 0.4f, 0, 0.9f, 0.05f, 0.05f, STEEL);                        // sonda de pitot
        float t0 = 0.12f, t1 = 0.65f;
        strip(xs + len * t0, xs + len * t1, 0, 0.03f, zc + noseHH(t0) + 0.01f, zc + noseHH(t1) + 0.01f, 0xFF37474F);   // linha de painel no dorso
    }
    private float[] nsX = new float[0], nsY, nsZ, nsSX, nsSY, nsAX, nsAY, nsAZ;
    /** Meia largura e meia altura do nariz do caça a uma fração t do comprimento (0 = junto à fuselagem, 1 = ponta do radome). */
    private float noseHW(float t) { return bw * (0.43f * (float) Math.pow(1f - Math.pow(t, 1.35), 0.62) + 0.02f); }
    private float noseHH(float t) { return hb * (0.39f * (float) Math.pow(1f - Math.pow(t, 1.5), 0.55) + 0.03f); }

    /** Duas turbinas com bocais, derivas verticais duplas e estabilizadores. */
    private void jetRear() {
        float t = -0.5f * L;
        for (int q = 0; q < 2; q++) {
            float sd = q == 0 ? -ns : ns;                                                                           // a turbina distante primeiro
            float oy = sd * W * 0.22f, nz = base + 0.02f + hb * 0.46f, nr = Math.min(W * 0.15f, hb * 0.44f);
            box(base + 0.02f, t - 0.15f, oy, 1.1f, W * 0.34f, hb * 0.92f, Renderer.shade(body, 0.85f));           // carenagem da turbina
            // bocal redondo: pétalas em anel que afinam para trás e o miolo incandescente
            cylG(t - 0.5f, oy, nz, t - 1.1f, oy, nz, nr * 0.93f, JET_NOZZLE, JET_NOZZLE, 0xFF2B1B14);
            for (int k = 0; k < 6; k++) { float xk = t - 0.52f - k * 0.1f; cylG(xk, oy, nz, xk - 0.05f, oy, nz, nr * (1f - 0.025f * k), k % 2 == 0 ? 0xFF8D6E63 : 0xFF3E2723, 0xFF5D4037, 0xFF3E2723); }   // pétalas
            emis = 0.85f;
            cylG(t - 1.08f, oy, nz, t - 1.12f, oy, nz, nr * 0.62f, 0xFFFF8F00, 0xFFFF8F00, mix(0xFFFF6F00, 0xFFFFC107, pulse(9f)));   // interior incandescente
            emis = 0f;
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
            float oy = sd * (bw / 2f - 0.05f), ix = -0.17f * L;
            box(base + 0.0f, ix, oy, 1.6f, 0.5f, hb * 0.5f, Renderer.shade(body, 0.8f));
            fquad(ix + 0.81f, oy - 0.22f, oy + 0.22f, base + 0.06f, base + hb * 0.44f, 0xFF0A0A0A);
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

    // ---------------------------------------------------------------- cavalo mecânico de capô 6x4 (desenho próprio, em camadas)
    // Ordem de pintura (a mesma em qualquer ângulo): lado distante -> ponta distante -> chassi, cintura, cabine e teto na ordem da câmera -> ponta próxima -> lado próximo.
    // Cada lado (|y| > bw/2) é um "corredor" separado do corpo central por um plano: o corredor próximo é sempre pintado depois do corpo e o distante antes.
    // Dentro de um corredor as peças ficam em faixas de x que não se cruzam; só o conjunto arco + pneu tem ordem própria (interior do arco, pneus, exterior do arco).

    private static final float TR_PODBACK = 0.5f;   // o capô e o para-choque avançam este tanto à frente dos paralamas dos faróis
    private static final float TR_DECK = 0.46f;   // altura do chassi baixo atrás da cabine
    private static final int TR_FRAME = 0xFF2B3036, TR_FRAME_TOP = 0xFF3A4148, TR_STEEL = 0xFF78909C, TR_CHROME = 0xFFD7DEE2, TR_CREAM = 0xFFF3E5C8, TR_RUBBER = 0xFF151515;

    private void drawTractor() {
        trSide(-ns, false);                                    // 1. lado distante
        if (frontNear) trTail(false); else trNose(false);      // 2. ponta distante
        if (frontNear) {
            trDeck(); deckItems(); trFifthWheel(); trStacks();  // 3. chassi traseiro (o mais distante) e o que fica sobre ele
            trBelt(); trCab(); trHood(); trRoof();              // 4. cintura, cabine, capô (à frente da cabine) e teto
            trNose(true);                                       // 5. ponta próxima
        } else {
            trBelt(); trHood(); trCab(); trRoof();
            trDeck(); trStacks(); trFifthWheel(); deckItems();
            trTail(true);
        }
        trSide(ns, true);                                       // 6. lado próximo
    }

    // ---------------------------------------------------------------- caminhão militar 8x8 (cabine avançada, lona)
    private void drawTatra() {
        tatraSide(-ns, false);
        tatraFrame();
        if (frontNear) { tatraBed(); tatraCab(); tatraFascia(); }
        else { tatraFascia(); tatraCab(); tatraBed(); }
        tatraSide(ns, true);
    }

    private void tatraSide(float side, boolean near) {
        float gz = base - sp.ride, rr = 0.72f, ww = 0.55f, y = side * (bw / 2f + ww / 2f - 0.05f), face = y + side * (ww / 2f + 0.005f);
        float[] ax = {3.0f, 1.45f, -2.45f, -3.95f};
        int hubC = Renderer.shade(body, 0.85f);
        for (float x : ax) {
            float hub = gz + rr;
            cylinderY(x, y, ww, rr, hub, side, 0xFF1A1A1A, 0xFF242424);
            if (near) {
                vcircle(x, face, hub, rr * 0.97f, 0xFF1B1B1B);
                for (int k = 0; k < 16; k++) { double a = k * Math.PI * 2 / 16; float cx = (float) Math.cos(a), cz = (float) Math.sin(a); vquad(x + cx * rr * 0.86f - 0.06f, x + cx * rr * 0.86f + 0.06f, face, hub + cz * rr * 0.86f - 0.06f, hub + cz * rr * 0.86f + 0.06f, 0xFF2E2E2E); }
                vcircle(x, face, hub, rr * 0.66f, 0xFF242424);
                vcircle(x, face, hub, rr * 0.52f, hubC);
                vcircle(x, face, hub, rr * 0.4f, Renderer.shade(body, 1.1f));
                vcircle(x, face, hub, rr * 0.14f, Renderer.shade(body, 0.6f));
                for (int k = 0; k < 8; k++) { double a = k * Math.PI / 4; vquad(x + (float) Math.cos(a) * rr * 0.3f - 0.03f, x + (float) Math.cos(a) * rr * 0.3f + 0.03f, face, hub + (float) Math.sin(a) * rr * 0.3f - 0.03f, hub + (float) Math.sin(a) * rr * 0.3f + 0.03f, Renderer.shade(body, 0.5f)); }
            }
        }
        // para-lamas sobre as rodas (dianteiro e traseiro) e caixas de equipamento entre os eixos
        float top = gz + 2 * rr + 0.05f, fy = side * (bw / 2f + 0.3f);
        box(top, 2.25f, fy, 2.2f, 0.7f, 0.07f, Renderer.shade(body, 0.85f));
        box(top, -3.2f, fy, 2.2f, 0.7f, 0.07f, Renderer.shade(body, 0.85f));
        box(base + 0.35f, -0.6f, side * (bw / 2f + 0.15f), 1.2f, 0.3f, 0.55f, Renderer.shade(body, 0.8f));   // caixa lateral
        gloss = true;
        cylG(-1.25f, side * (bw / 2f + 0.3f), base + 0.2f, 0.1f, side * (bw / 2f + 0.3f), base + 0.2f, 0.18f, 0xFF78909C, 0xFF90A4AE, 0xFF546E7A);   // tanque
        gloss = false;
        utility(side, near);
    }

    private void tatraFrame() {
        box(base + 0.3f, -0.4f, 0, 8.4f, bw * 0.8f, 0.3f, 0xFF2B2F2B);
    }

    /** Carroceria aberta coberta por lona. */
    private void tatraBed() {
        int tarp = mix(body, 0xFFA8A890, 0.3f);
        box(base + 0.6f, -2.6f, 0, 3.7f, bw, 0.55f, body);                                              // estrado e laterais
        box(base + 1.15f, -2.65f, 0, 3.6f, bw - 0.1f, 1.0f, tarp);                                       // lona
        box(base + 2.15f, -2.65f, 0, 3.5f, bw - 0.45f, 0.14f, Renderer.shade(tarp, 1.08f));              // teto arredondado da lona
        for (int sd = -1; sd <= 1; sd += 2) if (sd == ns) {
            float yy = sd * (bw / 2f - 0.05f + 0.012f);
            for (int k = 0; k < 4; k++) vquad(-4.2f + k * 0.95f, -4.17f + k * 0.95f, yy, base + 1.2f, base + 2.1f, Renderer.shade(tarp, 0.7f));   // correias
            vquad(-4.35f, -0.9f, yy, base + 0.62f, base + 0.66f, Renderer.shade(body, 0.6f));
        }
        fquad(-4.45f, -0.9f, 0.9f, base + 0.7f, base + 1.1f, Renderer.shade(body, 0.7f));
        for (int sd = -1; sd <= 1; sd += 2) glow(base + 0.75f, -4.4f, sd * 0.8f, 0.08f, 0.2f, 0.14f, 0xFFE53935, 1.25f);
        rearWeaponTatra();
    }
    private void rearWeaponTatra() { rearWeapon(-0.5f * L); }

    private void tatraCab() {
        int roof = Renderer.shade(body, 1.12f);
        box(base + 0.45f, 2.75f, 0, 2.3f, bw + 0.15f, 1.95f, body);                                       // cabine
        box(base + 2.4f, 2.75f, 0, 2.45f, bw + 0.25f, 0.1f, roof);                                         // teto
        box(base + 2.5f, 2.6f, 0, 1.6f, bw - 0.4f, 0.1f, Renderer.shade(roof, 0.95f));
        for (int sd = -1; sd <= 1; sd += 2) if (sd == ns) {
            float yy = sd * ((bw + 0.15f) / 2f + 0.012f);
            vquad(2.45f, 3.4f, yy, base + 1.35f, base + 2.25f, GLASS);                                      // janela da porta
            vquad(2.4f, 3.45f, yy, base + 1.3f, base + 1.35f, Renderer.shade(body, 0.6f));
            vquad(1.85f, 2.3f, yy, base + 1.5f, base + 2.1f, GLASS);                                        // janela traseira
            vquad(1.75f, 3.55f, yy, base + 0.75f, base + 0.8f, Renderer.shade(body, 0.7f));                  // friso
            vquad(2.4f, 2.9f, yy, base + 0.5f, base + 0.7f, 0xFF2B2F2B);                                    // degrau
        }
        // espelhos retrovisores altos e nervurados
        for (int sd = -1; sd <= 1; sd += 2) {
            box(base + 1.0f, 3.55f, sd * 1.45f, 0.14f, 0.2f, 1.45f, 0xFF212121);
            for (int k = 0; k < 5; k++) box(base + 1.1f + k * 0.26f, 3.55f, sd * 1.45f, 0.17f, 0.23f, 0.05f, 0xFF424242);
            cylG(3.65f, sd * 1.15f, base + 1.7f, 3.55f, sd * 1.4f, base + 1.7f, 0.04f, STEEL, STEEL, STEEL);
        }
        heavyWeapon(2.4f, base + 2.55f);
    }

    private void tatraFascia() {
        float nose = 0.5f * L;
        box(base + 0.45f, 4.15f, 0, 0.55f, bw + 0.15f, 1.15f, body);                                       // frente baixa
        box(base + 0.28f, 4.3f, 0, 0.3f, bw + 0.3f, 0.2f, 0xFF2B2F2B);                                    // para-choque
        box(base + 1.6f, 3.95f, 0, 0.4f, bw - 0.2f, 0.12f, Renderer.shade(body, 1.1f));                    // capô/faixa sob o para-brisa
        for (int sd = -1; sd <= 1; sd += 2) box(base + 0.35f, 4.35f, sd * 0.95f, 0.15f, 0.55f, 0.22f, 0xFF1C1C1C);   // blocos de faróis
        if (frontNear) {
            float fx0 = nose - 0.0f;
            fquad(4.435f, -0.95f, 0.95f, base + 1.65f, base + 2.6f, 0xFF1E2F40);                          // para-brisa
            fquad(4.44f, -0.95f, 0.95f, base + 1.62f, base + 1.68f, Renderer.shade(body, 0.55f));
            fquad(4.44f, -0.7f, 0.7f, base + 0.95f, base + 1.45f, 0xFF1A1A1A);                             // grade
            for (int k = 0; k < 4; k++) fquad(4.445f, -0.7f, 0.7f, base + 1.0f + k * 0.12f, base + 1.04f + k * 0.12f, 0xFF4A5240);
            fcircle(4.445f, 0, base + 1.2f, 0.17f, 0xFFB0B8A0);                                            // emblema redondo
            fquad(4.44f, -0.28f, 0.28f, base + 0.5f, base + 0.7f, 0xFFECEFF1);                              // placa
            for (int sd = -1; sd <= 1; sd += 2) {
                for (int k = 0; k < 3; k++) fcircle(4.4f, sd * (0.78f + k * 0.12f - 0.12f), base + 0.46f, 0.045f, 0xFFFFF59D);   // faróis em grupo
                fquad(4.44f, sd * 0.35f - 0.04f, sd * 0.35f + 0.04f, base + 0.58f, base + 0.7f, 0xFFD32F2F);   // ganchos de reboque
            }
        }
        frontWeapon(nose - 0.45f, base + 1.62f);
    }

    // ---------------------------------------------------------------- blindado 6x6 camuflado
    private static final int AP_TAN = 0xFFA9703F, AP_DARK = 0xFF3F4A28, AP_BRN = 0xFF7A4B26;

    private void drawApc() {
        apcSide(-ns, false);
        float z0 = base + 0.3f;
        if (frontNear) { apcRear(z0); apcFront(z0); apcDeck(z0); }
        else { apcFront(z0); apcDeck(z0); apcRear(z0); }
        apcTurret(z0 + 1.3f);
        apcSide(ns, true);
    }

    private void apcSide(float side, boolean near) {
        float gz = base - sp.ride, rr = 0.78f, ww = 0.5f, y = side * (bw / 2f + ww / 2f - 0.05f), face = y + side * (ww / 2f + 0.005f);
        float[] ax = {-2.0f, -0.4f, 1.3f};
        for (float x : ax) {
            float hub = gz + rr;
            cylinderY(x, y, ww, rr, hub, side, 0xFF1A1A1A, 0xFF242424);
            if (near) {
                vcircle(x, face, hub, rr * 0.97f, 0xFF1B1B1B);
                for (int k = 0; k < 14; k++) { double a = k * Math.PI * 2 / 14; float cx = (float) Math.cos(a), cz = (float) Math.sin(a); vquad(x + cx * rr * 0.86f - 0.05f, x + cx * rr * 0.86f + 0.05f, face, hub + cz * rr * 0.86f - 0.05f, hub + cz * rr * 0.86f + 0.05f, 0xFF2E2E2E); }   // garras do pneu
                vcircle(x, face, hub, rr * 0.62f, 0xFF222222);
                vcircle(x, face, hub, rr * 0.5f, 0xFF5A6537);
                vcircle(x, face, hub, rr * 0.4f, 0xFF4B5530);
                vcircle(x, face, hub, rr * 0.12f, 0xFF333A22);
                for (int k = 0; k < 8; k++) { double a = k * Math.PI / 4; vquad(x + (float) Math.cos(a) * rr * 0.28f - 0.025f, x + (float) Math.cos(a) * rr * 0.28f + 0.025f, face, hub + (float) Math.sin(a) * rr * 0.28f - 0.025f, hub + (float) Math.sin(a) * rr * 0.28f + 0.025f, 0xFF22281A); }
            }
        }
        // nitro/jump jets do Guarani ficam ocultos (o equipamento existe, mas não é desenhado)
    }

    /** Parte traseira alta do casco, com camuflagem e grade do radiador na lateral. */
    private void apcRear(float z0) {
        int c = body;
        box(z0, -1.2f, 0, 4.2f, bw, 1.25f, c);
        for (int sd = -1; sd <= 1; sd += 2) if (sd == ns) {
            float yy = sd * (bw / 2f + 0.012f);
            vquad(-3.2f, -2.2f, yy, z0 + 0.1f, z0 + 1.2f, AP_TAN);                                   // manchas de camuflagem
            vquad(-2.2f, -1.7f, yy, z0 + 0.45f, z0 + 1.2f, AP_BRN);
            vquad(-1.7f, -1.3f, yy, z0 + 0.1f, z0 + 0.8f, AP_TAN);
            vquad(-0.5f, -0.1f, yy, z0 + 0.1f, z0 + 1.2f, AP_DARK);
            vquad(-1.2f, -0.55f, yy, z0 + 0.35f, z0 + 1.0f, 0xFF20241A);                              // grade do radiador
            for (int k = 0; k < 7; k++) vquad(-1.18f, -0.57f, yy + sd * 0.004f, z0 + 0.4f + k * 0.085f, z0 + 0.43f + k * 0.085f, 0xFF4A5240);
            for (int k = 0; k < 6; k++) box(z0 + 0.15f + (k % 2) * 0.6f, -3.1f + k * 0.5f, sd * (bw / 2f), 0.05f, 0.03f, 0.05f, 0xFF2E3320);   // rebites
        }
        fquad(-3.3f - 0.0f, -bw / 2f, bw / 2f, z0 + 0.05f, z0 + 1.2f, AP_BRN);
        strip(-3.1f, 0.8f, 0, 0.45f, z0 + 1.255f, z0 + 1.255f, AP_TAN);
        strip(-1.0f, 0.8f, -0.5f, 0.3f, z0 + 1.255f, z0 + 1.255f, AP_DARK);
        box(z0 + 0.25f, -3.38f, 0, 0.2f, 1.2f, 0.18f, GUN_DARK);
        rearWeaponApc();
    }
    private void rearWeaponApc() { if (!frontNear) rearWeapon(-0.5f * L); }

    private void apcDeck(float z0) {
        // faróis sobre os cantos do convés (caixas com lente), espelhos e antena
        for (int sd = -1; sd <= 1; sd += 2) {
            box(z0 + 0.95f, 1.55f, sd * 0.92f, 0.3f, 0.3f, 0.28f, 0xFF3A3A30);
            glow(z0 + 1.0f, 1.7f, sd * 0.92f, 0.05f, 0.2f, 0.18f, 0xFFFFE082, 1.4f);
            box(z0 + 0.95f, 0.85f, sd * 1.22f, 0.12f, 0.1f, 0.5f, 0xFF212121);       // espelho
            box(z0 + 1.3f, 0.85f, sd * 1.22f, 0.07f, 0.28f, 0.4f, 0xFF2C2C2C);
        }
        box(z0 + 0.95f, 0.3f, 0, 0.9f, 1.0f, 0.05f, AP_DARK);                         // escotilha do motorista
        box(z0 + 1.0f, 0.3f, 0, 0.5f, 0.6f, 0.12f, 0xFF2B3320);
        post(-2.4f, 0.8f, z0 + 1.25f, z0 + 2.3f, 0.025f, 0xFF212121, 0xFF212121);    // antena
    }

    private void apcFront(float z0) {
        int c = body;
        box(z0, 1.2f, 0, 1.2f, bw, 0.98f, c);                                          // convés baixo
        prism(z0, 2.55f, 0, 1.5f, bw, 0.1f, 0.98f, c, Renderer.shade(c, 1.12f), 1f);   // nariz inclinado
        strip(0.6f, 3.2f, 0, 0.7f, z0 + 0.985f, z0 + 0.985f, 0xFF8A8F7A);              // chapa antiderrapante
        strip(0.6f, 3.2f, 0.7f, 0.4f, z0 + 0.985f, z0 + 0.985f, AP_TAN);
        strip(0.6f, 2.8f, -0.9f, 0.2f, z0 + 0.985f, z0 + 0.985f, AP_BRN);
        for (int sd = -1; sd <= 1; sd += 2) if (sd == ns) {
            float yy = sd * (bw / 2f + 0.012f);
            vquad(0.6f, 1.4f, yy, z0 + 0.15f, z0 + 0.95f, AP_BRN);
            vquad(1.4f, 1.9f, yy, z0 + 0.1f, z0 + 0.9f, AP_DARK);
            vquad(1.9f, 2.7f, yy, z0 + 0.1f, z0 + 0.5f, AP_TAN);
        }
        if (frontNear) {
            fquad(3.31f, -bw / 2f, bw / 2f, z0, z0 + 0.1f, AP_DARK);
            fquad(3.305f, -bw / 2f, -0.1f, z0, z0 + 0.1f, AP_TAN);
            fquad(3.31f, -0.5f, 0.5f, z0 + 0.0f, z0 + 0.09f, 0xFF212121);
            for (int sd = -1; sd <= 1; sd += 2) glow(z0 + 0.02f, 3.3f, sd * 0.8f, 0.04f, 0.2f, 0.08f, 0xFFFFE082, 1.3f);
        }
        frontWeapon(0.5f * L - 0.9f, z0 + 0.9f);
    }

    /** Torre remota sobre a parte traseira: base de caixas, caixa do sensor e a arma pesada no topo. */
    private void apcTurret(float zt) {
        float tx = -1.4f;
        box(zt, tx, 0, 1.3f, 1.2f, 0.4f, AP_DARK);
        box(zt + 0.05f, tx + 0.1f, 0, 1.0f, 1.3f, 0.3f, AP_BRN);
        box(zt + 0.4f, tx, 0, 1.0f, 0.95f, 0.45f, body);
        box(zt + 0.85f, tx - 0.05f, 0, 0.8f, 0.8f, 0.2f, AP_TAN);
        post(tx - 0.2f, -0.3f, zt + 1.05f, zt + 1.4f, 0.07f, GUN_DARK, GUN);          // coluna do sensor
        post(tx - 0.2f, 0.3f, zt + 1.05f, zt + 1.4f, 0.07f, GUN_DARK, GUN);
        box(zt + 1.4f, tx - 0.15f, 0, 0.6f, 0.5f, 0.4f, AP_BRN);                       // caixa do sensor
        glow(zt + 1.6f, tx + 0.17f, 0, 0.05f, 0.3f, 0.12f, 0xFF263238, 1.2f);
        glow(zt + 0.62f, tx + 0.52f, -0.22f, 0.05f, 0.18f, 0.12f, 0xFF90A4AE, 1.2f);
        heavyWeapon(tx + 0.1f, zt + 1.05f);
    }

    // ---------------------------------------------------------------- locomotiva a vapor
    private static final int LC_BLUE = 0xFF1F3FBF, LC_RED = 0xFFC62828, LC_BRASS = 0xFFD4A82A, LC_BLACK = 0xFF1B1B22;

    private void drawLoco() {
        locoSide(-ns, false);
        if (frontNear) { locoCab(); locoBoiler(); locoFront(); }
        else { locoFront(); locoBoiler(); locoCab(); }
        locoSide(ns, true);
    }

    /** Rodas de aço (duas motrizes grandes sem sobreposição, duas guias pequenas), bielas e pistão que movem a roda, e o equipamento de flanco. */
    private void locoSide(float side, boolean near) {
        float gz = base - sp.ride, y = side * (bw / 2f + 0.1f), yR = side * (bw / 2f + 0.34f);
        float ang = -wheelA;
        gloss = true;
        float[][] wh = {{-2.9f, 0.88f}, {-0.95f, 0.88f}, {1.9f, 0.48f}, {2.9f, 0.48f}};
        for (float[] w : wh) {
            float rr = w[1], hub = gz + rr, a0 = ang * (0.88f / rr);
            cylinderY(w[0], y, 0.14f, rr, hub, side, 0xFF17171B, LC_RED);
            if (near) {
                float face = y + side * 0.075f;
                vcircle(w[0], face, hub, rr * 0.88f, 0xFF14141A);
                ovSet(w[0] - rr, w[0] + rr, face, face, hub - rr, hub + rr);   // os raios giram: caixa fixa do disco
                for (int k = 0; k < 10; k++) {   // raios (giram com o carro)
                    double a = k * Math.PI / 5 + 0.2 + a0; float cx = (float) Math.cos(a), cz = (float) Math.sin(a), px = -cz * rr * 0.04f, pz = cx * rr * 0.04f;
                    quadRaw(LC_RED, w[0] + px, face, hub + pz, w[0] - px, face, hub - pz, w[0] + cx * rr * 0.86f - px, face, hub + cz * rr * 0.86f - pz, w[0] + cx * rr * 0.86f + px, face, hub + cz * rr * 0.86f + pz);
                }
                ovOn = false;
                vcircle(w[0], face, hub, rr * 0.2f, LC_RED);
                vcircle(w[0], face, hub, rr * 0.12f, LC_BRASS);
                vcircle(w[0], face, hub, rr * 0.05f, 0xFF3E2723);
            }
        }
        // mecanismo: o êmbolo no cilindro empurra a haste de cruzeta, a biela gira o pino de manivela e este gira a roda
        float hub = gz + 0.88f, cr = 0.32f, th = ang + (side > 0 ? 1.5708f : 0f);
        float p1x = -2.9f + cr * (float) Math.cos(th), p1z = hub + cr * (float) Math.sin(th);
        float p2x = -0.95f + cr * (float) Math.cos(th), p2z = hub + cr * (float) Math.sin(th);
        float dz = p2z - hub, xc = p2x + (float) Math.sqrt(1.5f * 1.5f - dz * dz);       // cruzeta: ponta da biela sobre o eixo do cilindro
        ovSet(-3.5f, 2.0f, Math.min(y, yR) - 0.1f, Math.max(y, yR) + 0.1f, hub - 0.45f, hub + 0.45f);   // o mecanismo se move: uma caixa fixa para todas as peças
        cylG(1.0f, yR, hub, 1.75f, yR, hub, 0.2f, LC_BRASS, 0xFFE6C34A, 0xFF8D6E1C);       // cilindro de vapor
        box(hub + 0.2f, 1.3f, yR, 0.4f, 0.3f, 0.12f, LC_BRASS);                              // caixa de válvulas
        cylG(xc, yR, hub, 1.0f, yR, hub, 0.04f, CHROME, CHROME, CHROME);                    // haste do êmbolo (entra e sai do cilindro)
        box(hub - 0.07f, xc - 0.07f, yR, 0.14f, 0.1f, 0.14f, STEEL);                          // cruzeta
        cylG(xc, yR, hub, p2x, yR, p2z, 0.055f, STEEL, CHROME, CHROME);                      // biela motriz
        cylG(p1x, yR, p1z, p2x, yR, p2z, 0.05f, STEEL, CHROME, CHROME);                      // biela de acoplamento
        cylG(p1x, y, p1z, p1x, yR, p1z, 0.05f, 0xFF455A64, 0xFF607D8B, 0xFF607D8B);          // pinos de manivela
        cylG(p2x, y, p2z, p2x, yR, p2z, 0.05f, 0xFF455A64, 0xFF607D8B, 0xFF607D8B);
        ovOn = false;
        gloss = false;
        utility(side, near);
    }

    private void locoCab() {
        float cx = -2.8f, cw = bw - 0.1f, tail = -0.5f * L;
        if (frontNear) rearWeapon(tail);
        box(base + 0.12f, cx, 0, 2.05f, bw, 0.2f, 0xFF1E1E24);
        box(base + 0.3f, cx, 0, 2.0f, cw, 2.64f, LC_BLUE);
        for (int sd = -1; sd <= 1; sd += 2) if (sd == ns) {
            float yy = sd * (cw / 2f + 0.012f);
            vquad(cx - 0.75f, cx - 0.15f, yy, base + 1.5f, base + 2.74f, 0xFF102030);              // janelas altas
            vquad(cx + 0.05f, cx + 0.65f, yy, base + 1.5f, base + 2.74f, 0xFF102030);
            vquad(cx - 0.9f, cx + 0.9f, yy, base + 2.78f, base + 2.82f, LC_BRASS);
            vquad(cx - 0.9f, cx + 0.9f, yy, base + 0.5f, base + 1.2f, LC_RED);
            vquad(cx - 0.92f, cx + 0.92f, yy, base + 0.35f, base + 0.39f, LC_BRASS);
        }
        fquad(tail + 0.02f, -0.7f, 0.7f, base + 0.5f, base + 1.3f, LC_RED);
        for (int sd = -1; sd <= 1; sd += 2) glow(base + 0.45f, tail + 0.02f, sd * 0.7f, 0.08f, 0.2f, 0.14f, 0xFFFFB300, 1.25f);
        box(base + 2.94f, cx, 0, 2.35f, cw + 0.2f, 0.12f, LC_RED);                                    // teto vermelho
        box(base + 3.06f, cx, 0, 2.15f, cw - 0.1f, 0.05f, Renderer.shade(LC_RED, 1.15f));
        for (int sx = -1; sx <= 1; sx += 2) for (int sd = -1; sd <= 1; sd += 2) post(cx + sx * 0.9f, sd * (cw / 2f - 0.05f), base + 2.94f, base + 2.94f, 0.04f, LC_BRASS, LC_BRASS);
        heavyWeapon(cx, base + 3.11f);
        if (!frontNear) rearWeapon(tail);
        box(base + 0.08f, tail + 0.15f, 0, 0.35f, 0.25f, 0.12f, GUN_DARK);                         // engate
    }

    private void locoBoiler() {
        float zc = base + 1.2f;
        gloss = true;
        box(base + 0.12f, 0.35f, 0, 4.6f, bw, 0.25f, 0xFF1E1E24);                                 // chassi sob a caldeira
        cylG(-1.8f, 0, zc, 2.55f, 0, zc, 0.775f, LC_BLACK, 0xFF2A2A33, 0xFF111116);                // caldeira
        noCap = true;
        for (int k = 0; k < 6; k++) { float bx = -1.3f + k * 0.65f; cylG(bx, 0, zc, bx + 0.1f, 0, zc, 0.80f, LC_BRASS, LC_BRASS, LC_BRASS); }   // cintas de latão (sem tampas)
        noCap = false;
        cylG(-1.8f, 0, zc + 0.65f, 2.3f, 0, zc + 0.65f, 0.03f, LC_BRASS, LC_BRASS, LC_BRASS);       // corrimão
        cylG(2.5f, 0, zc, 3.1f, 0, zc, 0.83f, 0xFF121217, 0xFF2A2A33, 0xFF16161C);                // caixa de fumaça
        post(-0.6f, 0, zc + 0.65f, zc + 0.93f, 0.26f, LC_BRASS, 0xFFE6C34A);                        // domo de vapor
        post(-0.6f, 0, zc + 0.93f, zc + 1.1f, 0.15f, LC_BRASS, 0xFFE6C34A);
        post(1.0f, 0, zc + 0.65f, zc + 0.95f, 0.24f, LC_BLUE, LC_BLUE);                              // domo de areia
        post(1.0f, 0, zc + 0.95f, zc + 1.05f, 0.15f, LC_BLUE, LC_BRASS);
        float[] fr = {0.16f, 0.17f, 0.2f, 0.26f, 0.34f, 0.44f, 0.55f};
        for (int i = 0; i < fr.length; i++) { float z0 = zc + 0.7f + i * 0.17f; post(2.35f, 0, z0, z0 + 0.19f, fr[i], i < 3 ? 0xFF101014 : 0xFF1C1C22, i == fr.length - 1 ? 0xFF050507 : 0xFF1C1C22); }
        post(2.35f, 0, zc + 1.85f, zc + 1.89f, 0.58f, LC_BRASS, 0xFF050507);
        post(1.8f, 0, zc + 0.65f, zc + 0.8f, 0.025f, LC_BRASS, LC_BRASS);                          // sino
        post(1.8f, 0, zc + 0.8f, zc + 0.95f, 0.09f, LC_BRASS, LC_BRASS);
        gloss = false;
    }

    private void locoFront() {
        float zc = base + 1.2f, tipX = 0.5f * L, bx = 2.95f, hw = bw / 2f, zb = base - 0.1f, ht = tipX - bx;
        // caixa do farol azul com lente grande
        box(zc + 0.85f, 2.95f, 0, 0.5f, 0.5f, 0.1f, LC_BLUE);
        box(zc + 0.95f, 2.95f, 0, 0.42f, 0.42f, 0.5f, LC_BLUE);
        box(zc + 1.45f, 2.95f, 0, 0.5f, 0.5f, 0.07f, LC_BRASS);
        glow(zc + 1.05f, 3.12f, 0, 0.04f, 0.3f, 0.3f, 0xFFFFF59D, 1.4f);
        if (frontNear) fcircle(3.17f, 0, zc + 1.2f, 0.18f, 0xFFFFF9C4);
        // limpa-trilhos: triângulo visto de cima (ponta à frente) e plano inclinado a 45° visto de lado
        int pb = Renderer.shade(LC_BLUE, 1.08f);
        if (facing(0.7071f, 0f, 0.7071f) > 0f) {
            quadRaw(pb, tipX, 0, zb, bx, -hw, zb + ht, bx, hw, zb + ht, tipX, 0, zb);
            for (int j = -4; j <= 4; j++) {
                float yb = j * hw / 4.5f, yt = yb * (1f - 0.03f);
                quadRaw(0xFF102060, tipX, yb * 0.02f - 0.012f, zb + 0.01f, tipX, yb * 0.02f + 0.012f, zb + 0.01f, bx, yb + 0.02f, zb + ht + 0.01f, bx, yb - 0.02f, zb + ht + 0.01f);
            }
        }
        if (facing(0.74f, 0.66f, 0f) > 0f) quadRaw(Renderer.shade(LC_BLUE, 0.8f), tipX, 0, zb, bx, hw, zb, bx, hw, zb + ht, tipX, 0, zb);
        if (facing(0.74f, -0.66f, 0f) > 0f) quadRaw(Renderer.shade(LC_BLUE, 0.65f), tipX, 0, zb, bx, -hw, zb, bx, -hw, zb + ht, tipX, 0, zb);
        box(base + 0.5f, 3.0f, 0, 0.1f, bw, 0.2f, LC_RED);
        if (frontNear) { fcircle(3.115f, 0, zc, 0.48f, 0xFF050507); fcircle(3.12f, 0, zc, 0.28f, LC_BRASS); fcircle(3.125f, 0, zc, 0.19f, LC_BLUE); fcircle(3.13f, 0, zc, 0.08f, 0xFFECEFF1); }
        frontWeapon(tipX - 0.6f, base + 0.7f);
    }

    // ---------------------------------------------------------------- triciclo de sucata (roda dianteira única, duas traseiras grandes, motor exposto)
    private static final int TRK_FRAME = 0xFF3A3F44;

    private void drawTrike() {
        trSideT(-ns, false);                                       // 1. lado distante (roda traseira, para-lama, equipamento do flanco)
        if (frontNear) {
            tRearT(); tFrameT(); tEngineT(); tRackT();             // 2. traseira e motor (distantes)
            tRiderT(); tTankT(); tFrontT(); tGunsT();              // 3. piloto, tanque, garfo e arma (próximos)
        } else {
            tGunsT(); tFrontT(); tFrameT(); tTankT(); tRiderT();   // 2. frente (distante), quadro, tanque e piloto
            tEngineT(); tRackT(); tRearT();                        // 3. motor, grelha e traseira (próximos)
        }
        trSideT(ns, true);                                         // 4. lado próximo
    }

    /** Roda traseira de um lado, com para-lama de chapa e espetos, e o equipamento de flanco (nitro, propulsores). */
    private void trSideT(float side, boolean near) {
        float rr = sp.wheelR * 0.5f, ww = sp.wheelW * 0.8f, inner = bw / 2f, xr = sp.axles[0] * L;
        float hub = base + 0.15f, oy = side * (inner + ww / 2f);
        cylinderY(xr, oy, ww, rr, hub, side, TIRE, 0xFF2C2C2C);
        if (near) wheelDecals(xr, side * (inner + ww + 0.005f), hub, sp.wheelR);
        // para-lama: chapa sobre a roda (cobre também o vão até o quadro) com abas mais baixas na frente e atrás
        float fw = ww + 0.12f, fy = side * (inner - 0.04f + fw / 2f), top = hub + rr + 0.04f;
        int fc = Renderer.shade(body, 0.92f);
        box(top, xr, fy, 0.92f, fw, 0.05f, fc);
        box(top - 0.10f, xr + 0.56f, fy, 0.26f, fw, 0.05f, Renderer.shade(body, 0.82f));
        box(top - 0.10f, xr - 0.56f, fy, 0.26f, fw, 0.05f, Renderer.shade(body, 0.82f));
        gloss = true;
        box(top + 0.05f, xr, side * (inner + ww + 0.07f), 1.24f, 0.03f, 0.03f, CHROME);                 // friso cromado na borda externa
        for (int k = -1; k <= 1; k++) post(xr + k * 0.42f, side * (inner + ww * 0.6f), top + 0.05f, top + 0.46f, 0.035f, CHROME, 0xFFECEFF1);
        for (int k = -2; k <= 2; k++) box(top + 0.05f, xr + k * 0.2f, side * (inner + ww + 0.07f), 0.035f, 0.035f, 0.035f, 0xFFECEFF1);   // rebites
        // mola e amortecedor entre o quadro e o eixo
        float sy2 = side * (inner - 0.05f);
        cylG(xr + 0.12f, sy2, hub + 0.02f, xr + 0.05f, sy2 * 0.8f, base + 0.30f, 0.045f, 0xFFFFB300, 0xFFFFD54F, 0xFFFFD54F);
        for (int k = 0; k < 3; k++) { float zz = hub + 0.06f + k * 0.08f; box(zz, xr + 0.1f - k * 0.02f, sy2 * (1f - 0.07f * k), 0.12f, 0.12f, 0.025f, 0xFFFFC107); }
        gloss = false;
        utility(side, near);
    }

    /** Traseira: engate com a arma traseira, barra de reboque e lanternas. */
    private void tRearT() {
        float tail = -0.5f * L;
        if (!frontNear) rearWeaponTrike(tail);
        box(base + 0.04f, tail + 0.04f, 0, 0.55f, 0.2f, 0.12f, GUN_DARK);                       // barra de reboque
        for (int sd = -1; sd <= 1; sd += 2) glow(base + 0.28f, tail + 0.25f, sd * 0.3f, 0.08f, 0.22f, 0.14f, 0xFFE53935, 1.25f);
        if (frontNear) rearWeaponTrike(tail);
    }
    private void rearWeaponTrike(float tail) { rearWeapon(tail); }

    private void tFrameT() {
        float xa = -0.5f * L + 0.25f, xb = sp.axles[1] * L - 0.45f;
        prism(base, (xa + xb) / 2f, 0, xb - xa, bw, 0.22f, 0.22f, TRK_FRAME, Renderer.shade(TRK_FRAME, 1.12f), 1f);
        strip(xa + 0.1f, xb - 0.1f, 0, bw * 0.12f, base + 0.225f, base + 0.225f, slot);
        {   // eixo traseiro com diferencial
            float xr0 = sp.axles[0] * L; gloss = true;
            cylG(xr0, -bw / 2f - 0.05f, base + 0.15f, xr0, bw / 2f + 0.05f, base + 0.15f, 0.07f, STEEL, STEEL, STEEL);
            cylG(xr0 - 0.08f, -0.2f, base + 0.15f, xr0 + 0.08f, 0.2f, base + 0.15f, 0.2f, 0xFF607D8B, 0xFF78909C, 0xFF78909C); gloss = false;
        }
        for (int k = 0; k < 5; k++) { float px = xa + 0.35f + k * (xb - xa - 0.7f) / 4f; box(base + 0.02f, px, 0, 0.07f, bw + 0.1f, 0.2f, GUN_DARK); }   // travessas
    }

    /** Motor V8 exposto entre as rodas, compressor cromado, escapes e a grelha (postes) que sustenta a arma de teto. */
    private void tEngineT() {
        float xe = -0.95f, tail = -0.5f * L, tip = tail - 0.19f;
        gloss = true;
        if (frontNear) tPipes(xe, tip);
        // postes da grelha: o mais distante primeiro, depois o motor, depois o mais próximo
        float pxFar = frontNear ? rx0 : rx1, pxNear = frontNear ? rx1 : rx0;
        for (int sd = -1; sd <= 1; sd += 2) post(pxFar, sd * 0.2f, base + 0.2f, base + 1.43f, 0.04f, GUN_DARK, GUN);
        box(base + 0.18f, xe, 0, 1.0f, 0.7f, 0.5f, 0xFF37474F);                                   // bloco
        for (int sd = -1; sd <= 1; sd += 2) {                                                     // cabeçotes
            box(base + 0.68f, xe, sd * 0.2f, 0.92f, 0.24f, 0.13f, 0xFF263238);
            for (int k = 0; k < 4; k++) box(base + 0.81f, xe - 0.33f + k * 0.22f, sd * 0.2f, 0.12f, 0.2f, 0.07f, CHROME);   // tampas de válvula
        }
        box(base + 0.8f, xe, 0, 0.56f, 0.44f, 0.26f, CHROME);                                      // compressor
        for (int k = 0; k < 4; k++) box(base + 0.68f, xe - 0.33f + k * 0.22f, 0, 0.05f, 0.72f, 0.06f, 0xFF212121);   // correia/fios de vela
        box(base + 0.9f, xe + 0.45f, 0, 0.1f, 0.5f, 0.3f, 0xFF455A64);                                // radiador
        fquad(xe + 0.505f, -0.2f, 0.2f, base + 0.9f, base + 1.2f, 0xFF212121);
        box(base + 0.15f, xe, 0, 0.5f, 0.55f, 0.08f, 0xFF212121);                                   // carter
        box(base + 1.06f, xe + 0.08f, 0, 0.32f, 0.28f, 0.2f, 0xFF212121);                          // tomada de ar
        glow(base + 1.07f, xe + 0.26f, 0, 0.04f, 0.2f, 0.12f, mix(0xFFFF6D00, 0xFFFFAB40, pulse(9f)), 1.3f);
        for (int sd = -1; sd <= 1; sd += 2) post(pxNear, sd * 0.2f, base + 0.2f, base + 1.43f, 0.04f, GUN_DARK, GUN);
        if (!frontNear) tPipes(xe, tip);
        gloss = false;
    }

    /** Escapes cromados que saem do motor entre as rodas e se abrem para fora atrás delas, terminando no ponto do nitro. */
    private void tPipes(float xe, float tip) {
        float yTip = W * 0.28f, bend = tip + 0.55f;
        for (int i = 0; i < 2; i++) {
            float sd = i == 0 ? -ns : ns;
            cylG(xe + 0.35f, sd * 0.28f, base + 0.74f, xe - 0.5f, sd * 0.30f, base + 0.56f, 0.07f, CHROME, 0xFFB0BEC5, 0xFF607D8B);
            cylG(xe - 0.5f, sd * 0.30f, base + 0.56f, bend, sd * 0.32f, base + 0.30f, 0.08f, CHROME, 0xFFB0BEC5, 0xFF607D8B);
            cylG(bend, sd * 0.32f, base + 0.30f, tip + 0.02f, sd * yTip, base + 0.02f, 0.085f, CHROME, 0xFFB0BEC5, 0xFF607D8B);
            cylG(tip + 0.30f, sd * (yTip - 0.04f), base + 0.06f, tip, sd * yTip, base + 0.02f, 0.14f, 0xFF90A4AE, 0xFFB0BEC5, 0xFF263238);   // megafone
        }
    }

    /** Plataforma da grelha com a arma pesada. */
    private void tRackT() {
        float mid = (rx0 + rx1) / 2f;
        box(base + 1.40f, mid, 0, rx1 - rx0 + 0.3f, 0.62f, 0.07f, GUN_DARK);
        box(base + 1.40f, mid, 0, 0.12f, 0.8f, 0.07f, GUN_DARK);
        heavyWeapon(mid, roofTop);
    }

    private void tRiderT() {
        float zs = base + 0.22f;
        int suit = Renderer.shade(slot, 0.7f), dark = 0xFF212121;
        // perna distante, banco, perna próxima ficam em volta do tanque: pernas nas laterais
        box(zs + 0.08f, 0.55f, -ns * 0.38f, 0.75f, 0.15f, 0.15f, suit);
        box(zs - 0.17f, 0.98f, -ns * 0.38f, 0.28f, 0.17f, 0.2f, dark);
        box(zs, 0.05f, 0, 0.7f, 0.55f, 0.18f, dark);                                             // banco
        box(zs + 0.18f, 0.0f, 0, 0.38f, 0.5f, 0.5f, suit);                                       // tronco
        box(zs + 0.68f, 0.05f, 0, 0.36f, 0.36f, 0.34f, slot);                                    // capacete
        if (frontNear) fquad(0.05f + 0.185f, -0.14f, 0.14f, zs + 0.8f, zs + 0.9f, 0xFF102030);   // viseira
        for (int sd = -1; sd <= 1; sd += 2) cylG(0.05f, sd * 0.28f, zs + 0.55f, 0.88f, sd * 0.5f, zs + 0.78f, 0.07f, suit, suit, 0xFF424242);   // braços até o guidão
        box(zs + 0.08f, 0.55f, ns * 0.38f, 0.75f, 0.15f, 0.15f, suit);
        box(zs - 0.17f, 0.98f, ns * 0.38f, 0.28f, 0.17f, 0.2f, dark);
    }

    private void tTankT() {
        float zt = base + 0.42f;
        prism(zt, 0.62f, 0, 0.9f, 0.5f, 0.34f, 0.30f, body, Renderer.shade(body, 1.08f), 1f);
        strip(0.2f, 1.0f, 0, 0.07f, zt + 0.33f, zt + 0.31f, slot);
        box(zt + 0.3f, 0.2f, 0, 0.1f, 0.18f, 0.09f, CHROME);                                      // tampa do tanque
        strip(0.2f, 1.0f, 0, 0.03f, zt + 0.335f, zt + 0.315f, 0xFFFFEB3B);
        box(zt - 0.04f, 0.62f, 0, 0.5f, 0.54f, 0.05f, GUN_DARK);                                   // cinta do tanque
    }

    /** Garfo, roda dianteira única, guidão e farol. */
    private void tFrontT() {
        float xf = sp.axles[1] * L, rf = 0.55f, wwF = 0.42f, hub = base - 0.05f, xh = xf - 0.45f;
        gloss = true;
        cylG(xh, -ns * 0.26f, base + 0.62f, xf, -ns * 0.26f, hub, 0.05f, CHROME, 0xFFB0BEC5, 0xFF607D8B);   // perna distante
        cylinderY(xf, 0, wwF, rf, hub, ns, TIRE, 0xFF2C2C2C);
        wheelDecals(xf, ns * (wwF / 2f + 0.005f), hub, rf * 2f);
        cylG(xh, ns * 0.26f, base + 0.62f, xf, ns * 0.26f, hub, 0.05f, CHROME, 0xFFB0BEC5, 0xFF607D8B);     // perna próxima
        cylG(xf, -0.3f, hub, xf, 0.3f, hub, 0.035f, GUN_DARK, GUN, GUN);                                    // eixo
        cylG(xf, ns * 0.23f, hub, xf, ns * 0.25f, hub, 0.3f, 0xFFB0BEC5, 0xFF90A4AE, 0xFF78909C);           // disco de freio
        cylG(xf - 0.05f, ns * 0.27f, hub + 0.25f, xf - 0.05f, ns * 0.27f, hub + 0.4f, 0.08f, 0xFFFFB300, 0xFFFFD54F, 0xFFFFD54F);   // pinça
        for (int sd = -1; sd <= 1; sd += 2) cylG(xh - 0.02f, sd * 0.26f, base + 0.56f, xh - 0.15f, sd * 0.26f, base + 0.35f, 0.075f, 0xFF212121, 0xFF424242, 0xFF424242);   // sanfona
        cylG(xh, -0.27f, base + 0.62f, xh, 0.27f, base + 0.62f, 0.055f, CHROME, 0xFFB0BEC5, 0xFF607D8B);    // mesa do garfo
        cylG(xh, 0, base + 0.6f, 0.88f, 0, base + 1.0f, 0.05f, STEEL, STEEL, STEEL);                        // coluna
        cylG(0.88f, -0.62f, base + 1.0f, 0.88f, 0.62f, base + 1.0f, 0.045f, CHROME, CHROME, CHROME);        // guidão
        for (int sd = -1; sd <= 1; sd += 2) cylG(0.88f, sd * 0.48f, base + 1.0f, 0.88f, sd * 0.64f, base + 1.0f, 0.075f, 0xFF212121, 0xFF424242, 0xFF424242);   // manoplas
        gloss = false;
        box(base + 0.46f, xh + 0.15f, 0, 0.24f, 0.4f, 0.34f, 0xFF263238);                                   // caixa do farol
        glow(base + 0.50f, xh + 0.18f, 0, 0.16f, 0.3f, 0.26f, 0xFFFFF59D, 1.35f);                          // farol
        // escoras que prendem as metralhadoras de guidão à mesa do garfo
        for (int sd = -1; sd <= 1; sd += 2) cylG(xh, sd * 0.27f, base + 0.62f, xh + 0.3f, sd * 0.56f, base + 0.52f, 0.045f, GUN_DARK, GUN, GUN);
    }

    private void tGunsT() {
        float ox = 0.5f * L - 0.6f;
        frontWeapon(ox, base + hb + 0.01f);
    }

    // ---- primitivas extras: normal -> mundo, cilindros, discos frontais e arcos de para-lama
    private float nwx, nwy, nwz;      // normal da última face testada, em coordenadas do mundo

    /** Normal local -> mundo (guardada em nw*); devolve o produto com a direção da câmera (> 0: a face olha para a câmera). */
    private float facing(float nlx, float nly, float nlz) {
        if (tilt) { nwx = tT[0] * nlx + tN[0] * nly + tU[0] * nlz; nwy = tT[1] * nlx + tN[1] * nly + tU[1] * nlz; nwz = tT[2] * nlx + tN[2] * nly + tU[2] * nlz; }
        else { nwx = nlx * c - nly * s; nwy = nlx * s + nly * c; nwz = nlz; }
        return nwx + nwy + nwz * KZ;
    }

    /** Cor de uma face curva a partir da última normal testada (mesma luz dos prismas: laterais mais escuras, topo mais claro). */
    private int shadeNw(int color, float bright) {
        float hl = (float) Math.sqrt(nwx * nwx + nwy * nwy);
        float side = hl > 1e-4f ? (0.55f + 0.45f * Math.max(0f, -nwx / hl * 0.5f + nwy / hl * 0.2f + 0.6f)) * 0.85f : 0.9f;
        float t = Math.max(0f, Math.min(1f, nwz));
        return Renderer.shade(color, (side * (1f - t) + 1.12f * t) * bright);
    }

    /** Quadrilátero com vértices em coordenadas locais (sem teste de face: quem chama já decidiu). */
    private void quadRaw(int color, float ax, float ay, float az, float bx, float by, float bz, float cx2, float cy2, float cz, float dx, float dy, float dz) {
        item(Math.min(Math.min(ax, bx), Math.min(cx2, dx)), Math.max(Math.max(ax, bx), Math.max(cx2, dx)), Math.min(Math.min(ay, by), Math.min(cy2, dy)), Math.max(Math.max(ay, by), Math.max(cy2, dy)),
                Math.min(Math.min(az, bz), Math.min(cz, dz)), Math.max(Math.max(az, bz), Math.max(cz, dz)));
        lp(ax, ay, az); float x0 = r.sx(ow[0], ow[1]), y0 = r.sy(ow[0], ow[1], ow[2]);
        lp(bx, by, bz); float x1 = r.sx(ow[0], ow[1]), y1 = r.sy(ow[0], ow[1], ow[2]);
        lp(cx2, cy2, cz); float x2 = r.sx(ow[0], ow[1]), y2 = r.sy(ow[0], ow[1], ow[2]);
        lp(dx, dy, dz); float x3 = r.sx(ow[0], ow[1]), y3 = r.sy(ow[0], ow[1], ow[2]);
        r.polyS(cv, color, x0, y0, x1, y1, x2, y2, x3, y3);
    }

    private static final int TUBE_N = 12;
    private final float[] tbx = new float[TUBE_N * 2], tby = new float[TUBE_N * 2], tbz = new float[TUBE_N * 2], tcap = new float[TUBE_N * 2];

    /** Cilindro de TUBE_N lados. axis 0: eixo ao longo de x, centrado em (cx,cy,cz) com comprimento len; axis 2: eixo vertical, base em cz e altura len. */
    private void tube(int axis, float cx, float cy, float cz, float len, float rad, int color, int capColor) {
        final int n = TUBE_N;
        if (axis == 0) item(cx - len / 2f, cx + len / 2f, cy - rad, cy + rad, cz - rad, cz + rad); else item(cx - rad, cx + rad, cy - rad, cy + rad, cz, cz + len);
        for (int k = 0; k < n; k++) {
            double a = k * Math.PI * 2 / n;
            float ca = (float) Math.cos(a) * rad, sa = (float) Math.sin(a) * rad;
            for (int e = 0; e < 2; e++) {
                if (axis == 0) lp(cx + (e == 0 ? -len / 2f : len / 2f), cy + ca, cz + sa);
                else lp(cx + ca, cy + sa, cz + (e == 0 ? 0f : len));
                tbx[e * n + k] = ow[0]; tby[e * n + k] = ow[1]; tbz[e * n + k] = ow[2];
            }
        }
        for (int k = 0; k < n; k++) {
            int j = (k + 1) % n;
            double am = (k + 0.5) * Math.PI * 2 / n;
            float cm = (float) Math.cos(am), sm = (float) Math.sin(am);
            if (facing(axis == 0 ? 0f : cm, axis == 0 ? cm : sm, axis == 0 ? sm : 0f) <= 0.001f) continue;
            r.polyS(cv, shadeNw(color, 1f),
                    r.sx(tbx[k], tby[k]), r.sy(tbx[k], tby[k], tbz[k]), r.sx(tbx[j], tby[j]), r.sy(tbx[j], tby[j], tbz[j]),
                    r.sx(tbx[n + j], tby[n + j]), r.sy(tbx[n + j], tby[n + j], tbz[n + j]), r.sx(tbx[n + k], tby[n + k]), r.sy(tbx[n + k], tby[n + k], tbz[n + k]));
        }
        for (int e = 0; e < 2; e++) {
            float sg = e == 0 ? -1f : 1f;
            if (facing(axis == 0 ? sg : 0f, 0f, axis == 2 ? sg : 0f) <= 0.001f) continue;
            for (int k = 0; k < n; k++) { tcap[k * 2] = r.sx(tbx[e * n + k], tby[e * n + k]); tcap[k * 2 + 1] = r.sy(tbx[e * n + k], tby[e * n + k], tbz[e * n + k]); }
            r.polyS(cv, shadeNw(capColor, 1f), tcap);
        }
    }

    private final float[] fcp = new float[20];
    /** Disco no plano frontal x = ox (faróis): só aparece quando a frente do carro está voltada para a câmera. */
    private void fcircle(float ox, float oy, float oz, float rad, int color) {
        item(ox, ox, oy - rad, oy + rad, oz - rad, oz + rad);
        if (facing(1f, 0f, 0f) <= 0.001f) return;
        for (int k = 0; k < 10; k++) {
            double a = k * Math.PI / 5 + Math.PI / 10;
            lp(ox, oy + (float) Math.cos(a) * rad, oz + (float) Math.sin(a) * rad);
            fcp[k * 2] = r.sx(ow[0], ow[1]); fcp[k * 2 + 1] = r.sy(ow[0], ow[1], ow[2]);
        }
        r.polyS(cv, color, fcp);
    }

    // arco de para-lama: perfil (x,z) em volta do(s) pneu(s), extrudado ao longo de y
    private final float[] shPX = new float[64], shPZ = new float[64], shNX = new float[64], shNZ = new float[64], arcX = new float[2];
    private int shN; private float shT;

    /** Perfil dos arcos (graus, de trás para a frente) em volta dos centros axs[0..na-1] (do mais traseiro ao mais dianteiro); o fim de um arco se liga ao começo do seguinte por uma ponte reta. xExt > 0 prolonga o teto para a frente. */
    private void buildArch(float[] axs, int na, float mz, float rs, float thick, float aRear, float aFront, float step, float xExt) {
        shN = 0; shT = thick;
        for (int k = 0; k < na; k++) {
            float a0 = aRear, a1 = aFront;
            int steps = Math.max(1, Math.round(Math.abs(a0 - a1) / step));
            for (int j = 0; j <= steps; j++) {
                double a = Math.toRadians(a0 + (a1 - a0) * j / steps);
                float cs = (float) Math.cos(a), sn = (float) Math.sin(a);
                shPX[shN] = axs[k] + rs * cs; shPZ[shN] = mz + rs * sn; shNX[shN] = cs; shNZ[shN] = sn; shN++;
            }
        }
        if (xExt > shPX[shN - 1]) { shPX[shN] = xExt; shPZ[shN] = shPZ[shN - 1]; shNX[shN] = 0f; shNZ[shN] = 1f; shN++; }
    }

    /** Face de dentro do arco (só as que a câmera enxerga): ficam atrás do pneu, então são pintadas antes dele. */
    private void archInner(float yA, float yB, int col) {
        for (int i = 0; i + 1 < shN; i++) {
            float nx = shNX[i] + shNX[i + 1], nz = shNZ[i] + shNZ[i + 1], l = (float) Math.sqrt(nx * nx + nz * nz);
            if (l < 1e-6f) continue;
            nx /= l; nz /= l;
            if (facing(-nx, 0f, -nz) <= 0.001f) continue;
            quadRaw(shadeNw(col, 0.5f), shPX[i], yA, shPZ[i], shPX[i + 1], yA, shPZ[i + 1], shPX[i + 1], yB, shPZ[i + 1], shPX[i], yB, shPZ[i]);
        }
    }

    /** Casca externa do arco, borda lateral voltada para a câmera e as duas pontas: ficam sobre o pneu, então são pintadas depois dele. */
    private void archOuter(float yA, float yB, int col) {
        for (int i = 0; i + 1 < shN; i++) {
            float nx = shNX[i] + shNX[i + 1], nz = shNZ[i] + shNZ[i + 1], l = (float) Math.sqrt(nx * nx + nz * nz);
            if (l < 1e-6f) continue;
            nx /= l; nz /= l;
            if (facing(nx, 0f, nz) <= 0.001f) continue;
            float ax = shPX[i] + shNX[i] * shT, az = shPZ[i] + shNZ[i] * shT, bx = shPX[i + 1] + shNX[i + 1] * shT, bz = shPZ[i + 1] + shNZ[i + 1] * shT;
            quadRaw(shadeNw(col, 1f), ax, yA, az, bx, yA, bz, bx, yB, bz, ax, yB, az);
        }
        float sgn = facing(0f, 1f, 0f) > 0.001f ? 1f : -1f;
        if (facing(0f, sgn, 0f) > 0.001f) {
            int cs = shadeNw(col, 0.8f);
            float y = sgn > 0 ? yB : yA;
            for (int i = 0; i + 1 < shN; i++) {
                float ax = shPX[i] + shNX[i] * shT, az = shPZ[i] + shNZ[i] * shT, bx = shPX[i + 1] + shNX[i + 1] * shT, bz = shPZ[i + 1] + shNZ[i + 1] * shT;
                quadRaw(cs, shPX[i], y, shPZ[i], shPX[i + 1], y, shPZ[i + 1], bx, y, bz, ax, y, az);
            }
        }
        for (int e = 0; e < 2; e++) {   // pontas abertas do arco
            int i = e == 0 ? 0 : shN - 1, j = e == 0 ? 1 : shN - 2;
            float tx = shPX[i] - shPX[j], tz = shPZ[i] - shPZ[j], tl = (float) Math.sqrt(tx * tx + tz * tz);
            if (tl < 1e-6f || facing(tx / tl, 0f, tz / tl) <= 0.001f) continue;
            float ax = shPX[i] + shNX[i] * shT, az = shPZ[i] + shNZ[i] * shT;
            quadRaw(shadeNw(col, 0.7f), shPX[i], yA, shPZ[i], shPX[i], yB, shPZ[i], ax, yB, az, ax, yA, az);
        }
    }

    // ---- lados: cada lado é desenhado de trás para a frente se a frente do carro estiver perto da câmera, e ao contrário se não estiver
    private void trSide(float side, boolean near) {
        if (frontNear) { trRear(side, near); trMid(side, near); trFront(side, near); }
        else { trFront(side, near); trMid(side, near); trRear(side, near); }
    }

    /** Truque traseiro: arco laranja sobre o terço superior da banda de rodagem dos dois eixos, rodado duplo e abas de lama. */
    /** Meia-largura do chassi traseiro: os pneus duplos ficam colados nele e o pneu externo alinha com o dianteiro. */
    private float rIn() { return bw / 2f - sp.wheelW * 0.8f - 0.06f; }

    private void trRear(float side, boolean near) {
        float ww = sp.wheelW * 0.8f, R = sp.wheelR * 0.5f, mz = base - sp.ride + sp.wheelR / 2f, inner = rIn();
        float x2 = sp.axles[0] * L, x1 = sp.axles[1] * L;                        // eixo traseiro e eixo da frente do truque
        float y0 = side * inner, y1 = side * (inner + 2f * ww + 0.06f);          // faixa coberta: os dois pneus
        float yA = Math.min(y0, y1) - 0.02f, yB = Math.max(y0, y1) + 0.02f;
        arcX[0] = x2; arcX[1] = x1;
        buildArch(arcX, 2, mz, R + 0.05f, 0.07f, 150f, 30f, 10f, Float.NaN);            // 30° a 150°: exatamente o terço superior do pneu
        if (frontNear) trFlap(side, x2 - R - 0.1f);                              // aba de lama atrás: a peça mais distante
        archInner(yA, yB, body);
        for (int k = 0; k < 2; k++) {                                            // por x: o eixo mais distante da câmera primeiro
            float ax = (frontNear ? k == 0 : k == 1) ? x2 : x1;
            for (int j = 0; j < 2; j++) {                                        // por y: no lado próximo o pneu externo é o mais perto da câmera; no distante, o interno
                int d = near ? j : 1 - j;                                        // 0 = pneu interno, 1 = externo
                tire(ax, side * (inner + ww / 2f + d * (ww + 0.06f)), ww, side, near && d == 1);
            }
        }
        archOuter(yA, yB, body);
        if (!frontNear) trFlap(side, x2 - R - 0.1f);
    }

    private void trFlap(float side, float fxp) {
        float ww = sp.wheelW * 0.8f, wid = 2f * ww + 0.06f - 0.12f, oy = side * (rIn() + (2f * ww + 0.06f) / 2f);
        box(base - 0.85f, fxp, oy, 0.06f, wid, 0.72f, TR_RUBBER);
        if (!frontNear) fquad(fxp - 0.032f, oy - wid / 2f + 0.08f, oy + wid / 2f - 0.08f, base - 0.77f, base - 0.64f, 0xFFB71C1C);
    }

    /** Para-lama dianteiro: arco alto sobre o pneu, teto reto até o farol e o nariz com o farol redondo. */
    private void trFront(float side, boolean near) {
        float ww = sp.wheelW * 0.8f, R = sp.wheelR * 0.5f, mz = base - sp.ride + sp.wheelR / 2f, inner = bw / 2f;
        float xf = sp.axles[2] * L, nose = 0.5f * L;
        float y0 = side * inner, y1 = side * (inner + ww + 0.1f);
        float yA = Math.min(y0, y1), yB = Math.max(y0, y1);
        arcX[0] = xf;
        buildArch(arcX, 1, mz, R + 0.1f, 0.08f, 180f, 90f, 10f, nose - TR_PODBACK - 0.04f);
        if (!frontNear) trPod(side, yA, yB);
        archInner(yA, yB, body);
        tire(xf, side * (inner + ww / 2f), ww, side, near);
        if (frontNear) trPod(side, yA, yB);
        archOuter(yA, yB, body);
    }

    /** Caixa do farol sob a ponta do para-lama dianteiro. */
    private void trPod(float side, float yA, float yB) {
        float xf = sp.axles[2] * L, R = sp.wheelR * 0.5f, nose = 0.5f * L;
        float x0 = xf + R + 0.05f, x1 = nose - TR_PODBACK - 0.06f, cy = (yA + yB) / 2f, wid = yB - yA - 0.02f;
        float zb = base - 0.52f, zt = base + 0.40f;
        box(zb, (x0 + x1) / 2f, cy, x1 - x0, wid, zt - zb, body);
        if (frontNear) {
            fcircle(x1 + 0.004f, cy, base - 0.1f, 0.27f, 0xFF90A4AE);            // aro cromado
            fcircle(x1 + 0.008f, cy, base - 0.1f, 0.22f, 0xFF455A64);
            fcircle(x1 + 0.012f, cy, base - 0.1f, 0.19f, 0xFFFFF59D);            // lente
            fcircle(x1 + 0.016f, cy, base - 0.1f, 0.09f, 0xFFFFFFFF);
            fquad(x1 + 0.006f, cy - 0.22f, cy + 0.22f, base + 0.2f, base + 0.27f, 0xFFFFA000);   // lanterna de posição
        }
    }

    /** Entre os eixos: tanque cromado (ou o utilitário), degrau da porta e retrovisor com haste. */
    private void trMid(float side, boolean near) {
        boolean util = lo.weapon[3] >= 0;
        if (frontNear) { trTank(side, near, util); trStep(side); trMirror(side); }
        else { trMirror(side); trStep(side); trTank(side, near, util); }
    }

    private void trTank(float side, boolean near, boolean util) {
        if (util) { utility(side, near); return; }
        float cy = side * (bw / 2f + 0.3f), cz = base + 0.04f, tx = -0.3f;
        box(cz - 0.1f, tx, side * (bw / 2f + 0.03f), 1.0f, 0.06f, 0.2f, 0xFF3A4148);          // suporte na lateral do chassi
        tube(0, tx, cy, cz, 1.3f, 0.26f, TR_CHROME, 0xFF9AA5AB);
        for (int e = -1; e <= 1; e += 2) box(cz - 0.29f, tx + e * 0.38f, cy, 0.1f, 0.6f, 0.58f, 0xFF4A5560);   // cintas
        box(cz + 0.26f, tx + 0.2f, cy, 0.2f, 0.2f, 0.06f, 0xFF212121);                          // tampa de abastecimento
    }

    private void trStep(float side) {
        float sx = 0.85f, cy = side * (bw / 2f + 0.24f);
        box(base + 0.1f, sx, cy, 0.8f, 0.48f, 0.08f, 0xFF3A3F44);
        for (int v = 0; v < 4; v++) strip(sx - 0.34f + v * 0.2f, sx - 0.26f + v * 0.2f, cy, 0.2f, base + 0.19f, base + 0.19f, 0xFF59626A);   // antiderrapante
        box(base + 0.18f, sx, side * (bw / 2f + 0.03f), 0.5f, 0.06f, 0.36f, 0xFF3A3F44);        // suporte
    }

    private void trMirror(float side) {
        float mx = 0.2f * L, zArm = base + hb + 0.55f;
        box(zArm, mx, side * (bw / 2f + 0.3f), 0.1f, 0.5f, 0.07f, TR_CHROME);                  // haste
        box(base + hb + 0.4f, mx, side * (bw / 2f + 0.62f), 0.12f, 0.16f, 0.7f, 0xFF212121);   // corpo do espelho
        if (!frontNear) fquad(mx - 0.061f, side * (bw / 2f + 0.62f) - 0.06f, side * (bw / 2f + 0.62f) + 0.06f, base + hb + 0.47f, base + hb + 1.02f, GLASS_TOP);   // espelho (voltado para trás)
    }

    /** Pneu (banda de rodagem + flancos); com decals = true desenha também aro, raios, cubo e parafusos na face externa. */
    private void tire(float ox, float oy, float ww, float side, boolean decals) {
        float wr = sp.wheelR, mz = base - sp.ride + wr / 2f, face = oy + side * (ww / 2f + 0.005f);
        cylinderY(ox, oy, ww, wr * 0.5f, mz, side, TIRE, 0xFF2C2C2C);
        if (decals) wheelDecals(ox, face, mz, wr);
    }

    // ---- corpo central
    /** Chassi baixo atrás da cabine. */
    private void trDeck() {
        float xa = -0.5f * L, xb = sp.gh[0][0] * L;
        prism(base, (xa + xb) / 2f, 0, xb - xa, 2f * rIn(), TR_DECK, TR_DECK, TR_FRAME, TR_FRAME_TOP, 1f);
        float zt = base + TR_DECK + 0.008f;
        for (int sd = -1; sd <= 1; sd += 2) strip(xa + 0.08f, xb - 0.04f, sd * 0.3f, 0.035f, zt, zt, 0xFF4E5860);   // longarinas
        float oy = ns * (rIn() + 0.004f);
        for (int k = 0; k < 4; k++) { float px = xa + 0.45f + k * 0.62f; vquad(px - 0.09f, px + 0.09f, oy, base + 0.15f, base + 0.27f, 0xFFFF8F00); }   // refletores
        vquad(xa, xb, oy, base + TR_DECK - 0.05f, base + TR_DECK, 0xFF4E5860);
    }

    /** Quinta roda sobre o chassi, centrada acima do truque. */
    private void trFifthWheel() {
        float fx0 = -2.3f, z0 = base + TR_DECK;
        box(z0, fx0, 0, 1.5f, 0.92f, 0.1f, 0xFF455A64);
        box(z0 + 0.1f, fx0, 0, 1.3f, 0.8f, 0.07f, TR_STEEL);
        float zt = z0 + 0.178f;
        strip(fx0 - 0.65f, fx0 + 0.05f, 0, 0.11f, zt, zt, 0xFF1B1F23);                           // fenda em V para o pino-rei
        strip(fx0 - 0.5f, fx0 - 0.46f, 0, 0.38f, zt, zt, 0xFF5C6B74);
        box(z0 + 0.1f, fx0 + 0.82f, 0, 0.14f, 0.8f, 0.1f, 0xFF455A64);                           // calço dianteiro
    }

    /** Escapamentos verticais cromados atrás da cabine (do lado distante para o próximo). */
    private void trStacks() {
        float xa = sp.gh[0][0] * L, sx = xa - 0.2f, z0 = base + TR_DECK, roofZ = base + hb + sp.gh[0][1];
        for (float sd : sides2) {
            float y = sd * 0.36f;
            tube(2, sx, y, z0, 0.62f, 0.19f, 0xFFB0BEC5, 0xFF607D8B);                            // silencioso
            tube(2, sx, y, z0 + 0.62f, roofZ + 0.38f - z0 - 0.62f, 0.095f, TR_CHROME, 0xFF607D8B);   // tubo
            for (int k = 0; k < 3; k++) { float z = z0 + 0.95f + k * 0.62f; box(z, sx, y, 0.22f, 0.22f, 0.06f, 0xFF37474F); box(z, (sx + xa) / 2f, y, xa - sx, 0.1f, 0.05f, 0xFF455A64); }   // abraçadeiras e suportes
            box(roofZ + 0.38f, sx, y, 0.3f, 0.3f, 0.05f, 0xFF455A64);                            // aba do topo
        }
    }

    /** Cintura laranja sob a cabine e o capô (largura inteira), com a faixa do piloto, respiros e frisos. */
    private void trBelt() {
        float xa = sp.gh[0][0] * L, xb = 0.5f * L, hz = base + hb, hs = sp.hoodStart * L;
        prism(base, (xa + xb) / 2f, 0, xb - xa, bw, hb, hb, body, Renderer.shade(body, 1.04f), 1f);
        float oy = ns * (bw / 2f + 0.005f);
        vquad(xa, xb, oy, base, base + 0.09f, Renderer.shade(body, 0.45f));                     // soleira
    }

    /** Capô alto e plano: o topo fica na altura da base da janela lateral e do para-brisa. */
    private void trHood() {
        float xb = 0.5f * L, hs = sp.hoodStart * L, up = sp.hoodUp, z0 = base + hb, hz = z0 + up;
        prism(z0, (hs + xb) / 2f, 0, xb - hs, bw, up, up, body, Renderer.shade(body, 1.04f), 1f);
        float zt = hz + 0.01f;
        strip(hs + 0.1f, xb - 0.06f, 0, W * 0.15f, zt, zt, slot);
        for (int v = 0; v < 3; v++) strip(hs + 0.15f + v * 0.16f, hs + 0.22f + v * 0.16f, 0, W * 0.3f, zt + 0.004f, zt + 0.004f, Renderer.shade(body, 0.55f));   // grade de ventilação
        float oy = ns * (bw / 2f + 0.005f);
        vquad(hs + 0.1f, xb - 0.15f, oy, hz - 0.36f, hz - 0.30f, TR_CREAM);                     // friso creme do capô
        vquad(hs + 0.1f, xb - 0.15f, oy, hz - 0.12f, hz - 0.09f, Renderer.shade(body, 0.6f));   // vinco
        for (int v = 0; v < 4; v++) { float px = hs + 0.3f + v * 0.12f; vquad(px, px + 0.05f, oy, hz - 0.28f, hz - 0.16f, Renderer.shade(body, 0.5f)); }   // aletas laterais do capô
    }

    /** Cabine (laranja, com janelas pintadas) e para-brisa inclinado de vidro. */
    private void trCab() {
        float[][] gh = sp.gh; int n = gh.length - 1;
        float gwid = W * sp.gw, zt = base + hb;
        int roofCol = Renderer.shade(body, 1.05f);
        for (int k = 0; k < n; k++) {
            int i = frontNear ? k : n - 1 - k;
            float[] pa = gh[i], pb = gh[i + 1];
            float xa = pa[0] * L, xb = pb[0] * L, hB = pa[1], hF = pb[1];
            boolean roof = Math.abs(hB - hF) < 0.001f, glass = !roof && i == 1;
            prism(zt, (xa + xb) / 2f, 0, xb - xa, gwid, hF, hB, body, roof ? roofCol : glass ? GLASS_TOP : Renderer.shade(body, 1.04f), 1f);
            if (roof) {
                float zr = zt + hF + 0.01f;
                strip(xa + 0.05f, xb - 0.05f, 0, W * 0.15f, zr, zr, slot);
                trCabSide(xa, xb, zt, gwid);
                if (!frontNear) {   // parede traseira: vidro, moldura e para-lama de lama
                    fquad(xa - 0.004f, -0.78f, 0.78f, zt + 0.5f, zt + 1.28f, Renderer.shade(body, 0.55f));
                    fquad(xa - 0.008f, -0.72f, 0.72f, zt + 0.56f, zt + 1.22f, GLASS);
                    fquad(xa - 0.012f, -0.6f, -0.3f, zt + 0.7f, zt + 1.2f, 0xFF2C4560);
                }
            } else if (glass) {
                float t = 0.35f, px = xa + (xb - xa) * t, pz = zt + hB + (hF - hB) * t;
                strip(px - 0.03f, px + 0.03f, -gwid * 0.15f, gwid * 0.2f, pz + 0.01f, pz + 0.01f, 0xFF212121);   // limpador
                float u0 = 0.08f, u1 = 0.92f, za = zt + hB + (hF - hB) * u0 + 0.012f, zb = zt + hB + (hF - hB) * u1 + 0.012f, xa0 = xa + (xb - xa) * u0, xb0 = xa + (xb - xa) * u1;
                quad(0xFF2C4560, xa0, -0.95f, za, xa0, -0.62f, za, xb0, -0.2f, zb, xb0, -0.53f, zb);         // reflexo diagonal no vidro
                quad(0xFF273F58, xa0, -0.45f, za, xa0, -0.33f, za, xb0, 0.08f, zb, xb0, -0.04f, zb);
                // colunas A
                for (int sd = -1; sd <= 1; sd += 2) quad(Renderer.shade(body, 0.75f), xa0, sd * (gwid / 2f - 0.01f), za, xa0, sd * (gwid / 2f - 0.1f), za, xb0, sd * (gwid / 2f - 0.1f), zb, xb0, sd * (gwid / 2f - 0.01f), zb);
            }
        }
    }

    /** Janelas, portas e puxador na lateral da cabine voltada para a câmera (plano y = ns·gwid/2). */
    private void trCabSide(float xa, float xb, float zt, float gwid) {
        float oy = ns * (gwid / 2f + 0.006f);
        int frame = Renderer.shade(body, 0.58f), seam = Renderer.shade(body, 0.5f);
        float wa = -0.12f, wb = 1.02f, wz0 = zt + 0.52f, wz1 = zt + 1.36f;
        vquad(wa - 0.06f, wb + 0.06f, oy, wz0 - 0.06f, wz1 + 0.06f, frame);                    // porta: moldura e vidro
        vquad(wa, wb, oy, wz0, wz1, GLASS);
        quad(0xFF2C4560, wa + 0.12f, oy, wz0, wa + 0.34f, oy, wz0, wa + 0.64f, oy, wz1, wa + 0.42f, oy, wz1);
        quad(0xFF273F58, wa + 0.5f, oy, wz0, wa + 0.6f, oy, wz0, wa + 0.9f, oy, wz1, wa + 0.8f, oy, wz1);
        vquad(-0.98f, -0.34f, oy, zt + 0.66f, zt + 1.26f, frame);                              // janelinha traseira
        vquad(-0.93f, -0.39f, oy, zt + 0.71f, zt + 1.21f, GLASS);
        vquad(-0.24f, -0.20f, oy, base + 0.12f, zt + 1.4f, seam);                               // costuras da porta
        vquad(1.14f, 1.18f, oy, base + 0.12f, zt + 1.4f, seam);
        vquad(-0.24f, 1.18f, oy, zt + 1.39f, zt + 1.43f, seam);
        vquad(-0.02f, 0.2f, oy, zt + 0.22f, zt + 0.3f, TR_CHROME);                              // puxador
        vquad(0.46f, 1.08f, oy, base + 0.18f, base + 0.52f, 0xFF161616);                        // vão do degrau
    }

    /** Teto: defletor (sem arma pesada), pala-sol com lanternas e, por fim, os itens genéricos do teto (arma pesada). */
    private void trRoof() {
        float roofZ = base + hb + sp.gh[0][1], gwid = W * sp.gw;
        if (lo.weapon[1] < 0) box(roofZ, -0.35f, 0, 1.2f, 0.9f, 0.1f, Renderer.shade(body, 0.92f));
        box(roofZ - 0.1f, 1.46f, 0, 0.4f, gwid, 0.12f, Renderer.shade(body, 0.75f));            // pala-sol
        for (int k = -2; k <= 2; k++) glow(roofZ + 0.02f, 1.6f, k * gwid * 0.18f, 0.1f, 0.18f, 0.1f, 0xFFFFA000, 1.4f);   // luzes de posição
        roofItems();
    }

    // ---- pontas
    private void trNose(boolean visible) {
        float nose = 0.5f * L, hz = base + hb * sp.hoodF + sp.hoodUp;
        if (!visible) frontWeapon(nose + 0.15f, base + hb * 0.25f);
        box(base + 0.02f, nose + 0.1f, 0, 0.34f, bw, 0.3f, TR_CHROME);                           // para-choque largo
        box(base - 0.2f, nose + 0.06f, 0, 0.2f, bw * 0.96f, 0.14f, STEEL);                       // barra inferior
        for (int sd = -1; sd <= 1; sd += 2) glow(base + hb * 0.12f, nose + 0.1f, sd * bw * 0.32f, 0.36f, 0.26f, 0.2f, 0xFFFFF59D, 1.4f);   // faróis auxiliares
        if (!visible) return;
        fquad(nose + 0.27f + 0.004f, -0.3f, 0.3f, base + 0.04f, base + 0.14f, 0xFFECEFF1);       // placa
        fquad(nose + 0.006f, -bw / 2f, bw / 2f, hz - 0.06f, hz, TR_CHROME);                       // friso cromado do topo
        for (int sd = -1; sd <= 1; sd += 2) {
            float yc = sd * (bw * 0.16f), za = base + hb * 0.36f, zb = hz - 0.08f;
            fquad(nose + 0.012f, yc - 0.3f, yc + 0.3f, za - 0.05f, zb + 0.05f, TR_CHROME);       // moldura cromada
            fquad(nose + 0.018f, yc - 0.27f, yc + 0.27f, za, zb, 0xFF2B2B2B);                     // fundo escuro
            for (int v = 0; v < 8; v++) { float yy = yc - 0.24f + v * 0.068f; fquad(nose + 0.024f, yy, yy + 0.04f, za + 0.02f, zb - 0.02f, 0xFFF5EBCB); }   // aletas verticais creme
        }
        frontWeapon(nose + 0.15f, base + hb * 0.25f);
    }

    private void trTail(boolean visible) {
        float tail = -0.5f * L;
        if (visible) {
            box(base - 0.1f, tail - 0.04f, 0, 0.14f, 2f * rIn() * 0.96f, 0.3f, 0xFF212121);              // travessa traseira
            for (int sd = -1; sd <= 1; sd += 2) { glow(base + 0.1f, tail - 0.005f, sd * 0.3f, 0.08f, 0.26f, 0.22f, 0xFFE53935, 1.25f);   // lanternas
                fquad(tail - 0.06f, sd * 0.3f - 0.1f, sd * 0.3f + 0.1f, base + 0.28f, base + 0.3f, over(0xFFEF5350, 0x88FFCDD2)); }
            box(base + 0.2f, tail - 0.1f, 0, 0.1f, 2f * rIn() * 0.9f, 0.04f, 0xFF455A64);                 // friso cromado traseiro
            fquad(tail - 0.115f, -0.25f, 0.25f, base - 0.04f, base + 0.1f, 0xFFECEFF1);          // placa
        }
        rearWeapon(tail);
    }

    // ---------------------------------------------------------------- pontas
    // broca giratoria: faixas em espiral deslizam sozinhas, sempre girando (independe da velocidade)
    private void drillBit(boolean near) {
        float nose = 0.5f * L, z = base + hb * 0.34f, x0 = nose + 0.12f, len = 1.75f, r0 = 0.46f;
        int ph = (int) (now * 16);
        int n = 14;
        if (near) cylG(nose + 0.02f, 0, z, x0 + 0.3f, 0, z, 0.52f, 0xFF37474F, 0xFF263238, 0xFF455A64);
        else cylG(x0 + 0.3f, 0, z, nose + 0.02f, 0, z, 0.52f, 0xFF37474F, 0xFF455A64, 0xFF263238);
        for (int k = 0; k < n; k++) {
            int i = near ? k : n - 1 - k;
            float t0 = i / (float) n, t1 = (i + 1) / (float) n;
            float xa = x0 + 0.3f + t0 * len, xb = x0 + 0.3f + t1 * len;
            float ra = r0 * (1 - t0) + 0.03f, rb = r0 * (1 - t1) + 0.03f;
            boolean lite = ((i + ph) & 1) == 0;
            int c = lite ? 0xFFECEFF1 : 0xFF607D8B;
            if (near) cylG(xa, 0, z, xb, 0, z, (ra + rb) * 0.5f, c, mix(c, 0xFF000000, 0.3f), mix(c, 0xFF000000, 0.3f));
            else cylG(xb, 0, z, xa, 0, z, (ra + rb) * 0.5f, c, mix(c, 0xFF000000, 0.3f), mix(c, 0xFF000000, 0.3f));
        }
    }

    private void frontEnd(boolean visible) {
        float fz = base + hb * sp.hoodF, nose = 0.5f * L;
        if (sp.drill && !visible) drillBit(false);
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
                fquad(nose + 0.012f, -0.23f, 0.23f, base + 0.095f, base + 0.105f, 0xFF455A64);   // texto da placa
                fquad(nose + 0.012f, -W * 0.46f, W * 0.46f, base + 0.2f, base + 0.24f, 0xFF37474F);   // spoiler/para-choque
                fquad(nose + 0.014f, -W * 0.46f, W * 0.46f, base + 0.24f, base + 0.255f, over(0xFF37474F, 0x40FFFFFF));
                for (int sd = -1; sd <= 1; sd += 2) fquad(nose + 0.012f, sd * W * 0.34f - W * 0.11f, sd * W * 0.34f + W * 0.11f, base + hb * sp.hoodF * 0.4f, base + hb * sp.hoodF * 0.4f + 0.04f, 0xFF424242);   // aro dos faróis
                fquad(nose + 0.012f, -W * 0.23f, W * 0.23f, base + hb * 0.62f, base + hb * 0.66f, Renderer.shade(body, 0.6f));   // moldura da grade
                fquad(nose + 0.012f, -0.02f, 0.02f, base + hb * 0.15f, base + hb * 0.62f, 0xFF424242);
            }
            if (ch.shape == Catalog.SH_OPALA) {   // grade larga preta com frisos cromados e faróis retangulares
                fquad(nose + 0.02f, -W * 0.40f, W * 0.40f, base + hb * 0.30f, base + hb * 0.62f, 0xFF0E0E0E);
                for (int v = 0; v < 5; v++) fquad(nose + 0.025f, -W * 0.40f, W * 0.40f, base + hb * (0.33f + v * 0.055f), base + hb * (0.345f + v * 0.055f), 0xFFB0BEC5);
                fquad(nose + 0.03f, -0.03f, 0.03f, base + hb * 0.30f, base + hb * 0.62f, 0xFFB0BEC5);
                fquad(nose + 0.03f, -W * 0.47f, W * 0.47f, base + 0.12f, base + 0.2f, 0xFFCFD8DC);   // para-choque cromado
            } else if (ch.shape == Catalog.SH_MAVERICK) {   // grade fina em trapézio, faróis redondos
                fquad(nose + 0.02f, -W * 0.28f, W * 0.28f, base + hb * 0.28f, base + hb * 0.56f, 0xFF1B1B1B);
                for (int v = 0; v < 4; v++) fquad(nose + 0.025f, -W * 0.28f, W * 0.28f, base + hb * (0.31f + v * 0.06f), base + hb * (0.325f + v * 0.06f), 0xFFCFD8DC);
                fquad(nose + 0.03f, -W * 0.48f, W * 0.48f, base + 0.1f, base + 0.17f, 0xFFCFD8DC);
                for (int sd = -1; sd <= 1; sd += 2) fcircle(nose + 0.035f, sd * W * 0.37f, base + hb * 0.46f, 0.2f, 0xFFECEFF1);
            }
            if (!sp.tractor) for (int sd = -1; sd <= 1; sd += 2) {
                float hz = base + hb * sp.hoodF * 0.52f;
                glow(hz, nose - 0.04f, sd * W * 0.34f, 0.1f, W * 0.20f, Math.min(0.22f, hb * sp.hoodF * 0.4f), 0xFFFFF59D, 1.35f);
                float lh = Math.min(0.22f, hb * sp.hoodF * 0.4f);
                fquad(nose + 0.03f, sd * W * 0.34f - W * 0.05f, sd * W * 0.34f + W * 0.01f, hz + lh * 0.55f, hz + lh * 0.85f, over(0xFFFFF9C4, 0x99FFFFFF));   // brilho da lente
            }
            if (sp.gunLow) frontWeapon(nose + 0.15f, base + hb * 0.25f);
            if (sp.drill) drillBit(true);
        }
    }

    private void rearEnd(boolean visible) {
        float tail = -0.5f * L;
        if (!visible) rearWeapon(tail);
        if (visible) {
            for (int sd = -1; sd <= 1; sd += 2) {
                glow(base + hb * 0.45f, tail + 0.04f, sd * W * 0.35f, 0.1f, W * 0.20f, 0.20f, sp.hover ? 0xFFE040FB : 0xFFE53935, 1.25f);
            }
            if (ch.shape == Catalog.SH_OPALA) {   // faixa de lanternas em toda a largura
                fquad(tail - 0.012f, -W * 0.46f, W * 0.46f, base + hb * 0.38f, base + hb * 0.58f, 0xFF7F0F10);
                fquad(tail - 0.013f, -W * 0.46f, W * 0.46f, base + hb * 0.38f, base + hb * 0.42f, 0xFFE53935);
                fquad(tail - 0.014f, -0.05f, 0.05f, base + hb * 0.38f, base + hb * 0.58f, 0xFFCFD8DC);
            }
            if (!sp.hover) {
                fquad(tail - 0.005f, -0.25f, 0.25f, base + 0.08f, base + 0.24f, 0xFFECEFF1);
                fquad(tail - 0.007f, -W * 0.45f, W * 0.45f, base + 0.28f, base + 0.31f, 0xFF37474F);   // para-choque
                for (int sd = -1; sd <= 1; sd += 2) fquad(tail - 0.008f, sd * W * 0.35f - W * 0.07f, sd * W * 0.35f + W * 0.07f, base + hb * 0.45f + 0.13f, base + hb * 0.45f + 0.17f, over(sp.hover ? 0xFFEA80FC : 0xFFEF5350, 0x88FFCDD2));   // brilho das lanternas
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
        if (!sp.hover && !sp.open && !sp.tractor && !sp.armored && !sp.jet) {   // retrovisor externo
            float mx = sp.gh[sp.gh.length - 1][0] * L - 0.05f, my = side * (bw / 2f + 0.14f), mzz = base + hb + 0.04f;
            box(mzz - 0.04f, mx, side * (bw / 2f + 0.04f), 0.06f, 0.1f, 0.05f, GUN_DARK);
            box(mzz, mx, my, 0.12f, 0.16f, 0.13f, Renderer.shade(body, 0.9f));
            if (near) vquad(mx - 0.045f, mx + 0.045f, my + side * 0.082f, mzz + 0.02f, mzz + 0.11f, 0xFF90A4AE);
        }
        utility(side, near);
        if (sp.hover) {
            for (int e = -1; e <= 1; e += 2) glow(base - 0.35f, e * 0.32f * L, side * (bw / 2f - 0.3f), 0.8f, 0.45f, 0.35f, 0xFF40C4FF, 1.3f);
            return;
        }
        wheels(side, near);
    }

    // ---------------------------------------------------------------- pneu redondo (cilindro com eixo em y local)
    private static final int CYL_N = 28;
    private final float[] cqx = new float[CYL_N * 2], cqy = new float[CYL_N * 2], cqz = new float[CYL_N * 2], cpt = new float[CYL_N * 2];
    private final float[] cdir = new float[3];

    /** Ponto local -> mundo (respeita o referencial inclinado) em ow[]. */
    private void lp(float lx, float ly, float lz) {
        if (tilt) { tw(lx, ly, lz); return; }
        ow[0] = wx(lx, ly); ow[1] = wy(lx, ly); ow[2] = lz;
    }

    private float lit(float nx, float ny, float nz, float base) { return Math.max(0.45f, Math.min(1.2f, base + 0.5f * nz + 0.15f * (nx + ny))); }

    /** Cilindro de eixo qualquer, de p0 a p1 (coordenadas locais do carro), com raio rad; só desenha as facetas voltadas para a câmera e a tampa que a câmera vê. */
    private boolean noCap;   // cintas e anéis: só a superfície lateral (a tampa cobriria a peça por trás)
    private void cylG(float x0, float y0, float z0, float x1, float y1, float z1, float rad, int col, int cap0, int cap1) {
        final int n = 16;
        float dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, dl = (float) Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dl < 1e-5f) return;
        item(Math.min(x0, x1) - rad, Math.max(x0, x1) + rad, Math.min(y0, y1) - rad, Math.max(y0, y1) + rad, Math.min(z0, z1) - rad, Math.max(z0, z1) + rad);
        dx /= dl; dy /= dl; dz /= dl;
        float ux = 0, uy = 0, uz = 1;
        if (Math.abs(dz) > 0.9f) { ux = 1; uz = 0; }
        float e1x = dy * uz - dz * uy, e1y = dz * ux - dx * uz, e1z = dx * uy - dy * ux;
        float il = 1f / (float) Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z); e1x *= il; e1y *= il; e1z *= il;
        float e2x = dy * e1z - dz * e1y, e2y = dz * e1x - dx * e1z, e2z = dx * e1y - dy * e1x;
        for (int k = 0; k < n; k++) {
            double a = k * Math.PI * 2 / n; float ca = (float) Math.cos(a) * rad, sa = (float) Math.sin(a) * rad;
            float ox = ca * e1x + sa * e2x, oy = ca * e1y + sa * e2y, oz = ca * e1z + sa * e2z;
            lp(x0 + ox, y0 + oy, z0 + oz); cqx[k] = ow[0]; cqy[k] = ow[1]; cqz[k] = ow[2];
            lp(x1 + ox, y1 + oy, z1 + oz); cqx[n + k] = ow[0]; cqy[n + k] = ow[1]; cqz[n + k] = ow[2];
        }
        float mx = (x0 + x1) / 2f, my = (y0 + y1) / 2f, mz = (z0 + z1) / 2f;
        lp(mx, my, mz); float cx0 = ow[0], cy0 = ow[1], cz0 = ow[2];
        for (int k = 0; k < n; k++) {
            int j = (k + 1) % n;
            double am = (k + 0.5) * Math.PI * 2 / n; float ca = (float) Math.cos(am), sa = (float) Math.sin(am);
            lp(mx + ca * e1x + sa * e2x, my + ca * e1y + sa * e2y, mz + ca * e1z + sa * e2z);
            float nx = ow[0] - cx0, ny = ow[1] - cy0, nz = ow[2] - cz0;
            if (nx + ny + nz * KZ <= 0f) continue;
            float gl = gloss ? 1f + 0.35f * Math.max(0f, 1f - Math.abs(nx * 0.7f + ny * 0.7f + nz * 0.4f - 0.55f) * 2.2f) : 1f;
            r.polyS(cv, emis > 0f ? mix(Renderer.shade(col, lit(nx, ny, nz, 0.62f) * gl), col, emis) : Renderer.shade(col, lit(nx, ny, nz, 0.62f) * gl), r.sx(cqx[k], cqy[k]), r.sy(cqx[k], cqy[k], cqz[k]), r.sx(cqx[j], cqy[j]), r.sy(cqx[j], cqy[j], cqz[j]),
                    r.sx(cqx[n + j], cqy[n + j]), r.sy(cqx[n + j], cqy[n + j], cqz[n + j]), r.sx(cqx[n + k], cqy[n + k]), r.sy(cqx[n + k], cqy[n + k], cqz[n + k]));
        }
        if (noCap) return;
        lp(mx + dx, my + dy, mz + dz); float f = (ow[0] - cx0) + (ow[1] - cy0) + (ow[2] - cz0) * KZ;
        if (Math.abs(f) < 1e-4f) return;
        int off = f > 0 ? n : 0;
        for (int k = 0; k < n; k++) { cpt16[k * 2] = r.sx(cqx[off + k], cqy[off + k]); cpt16[k * 2 + 1] = r.sy(cqx[off + k], cqy[off + k], cqz[off + k]); }
        r.polyS(cv, f > 0 ? cap1 : cap0, cpt16);
    }

    /** Cilindro horizontal ao longo de x (cano). */
    private void barrel(float xa, float xb, float oy, float oz, float rad, int col) { cylG(xa, oy, oz, xb, oy, oz, rad, col, Renderer.shade(col, 0.8f), Renderer.shade(col, 0.5f)); }
    /** Cilindro vertical. */
    private void post(float ox, float oy, float za, float zb, float rad, int col, int top) { cylG(ox, oy, za, ox, oy, zb, rad, col, Renderer.shade(col, 0.7f), top); }

    /** Cilindro de raio rad e largura wid centrado em (ox, oy, mz); a banda de rodagem tem a cor tread e as faces a cor cap. */
    private void cylinderY(float ox, float oy, float wid, float rad, float mz, float side, int tread, int cap) {
        int n = CYL_N;
        item(ox - rad, ox + rad, oy - wid / 2f, oy + wid / 2f, mz - rad, mz + rad);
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
            r.polyS(cv, Renderer.shade(tread, lit(nx, ny, nz, 0.62f) * ((k & 1) == 0 ? 1f : 0.8f)), r.sx(cqx[k], cqy[k]), r.sy(cqx[k], cqy[k], cqz[k]), r.sx(cqx[j], cqy[j]), r.sy(cqx[j], cqy[j], cqz[j]),
                    r.sx(cqx[n + j], cqy[n + j]), r.sy(cqx[n + j], cqy[n + j], cqz[n + j]), r.sx(cqx[n + k], cqy[n + k]), r.sy(cqx[n + k], cqy[n + k], cqz[n + k]));
        }
        // face visível (a que aponta para a câmera): a externa do lado da câmera, a interna do lado oposto
        lp(ox, oy + 1f, mz); float dx = ow[0] - cx0, dy = ow[1] - cy0, dz = ow[2] - cz0;   // direção +y local no mundo
        float f = dx + dy + dz * KZ;
        if (Math.abs(f) < 1e-4f) return;
        int off = f > 0 ? n : 0;
        for (int k = 0; k < n; k++) { cpt[k * 2] = r.sx(cqx[off + k], cqy[off + k]); cpt[k * 2 + 1] = r.sy(cqx[off + k], cqy[off + k], cqz[off + k]); }
        r.polyS(cv, Renderer.shade(cap, 0.95f), cpt);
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
        for (float a : sp.axles) {
            float ox = a * L;
            float oy = oy0, face = face0;
            float mz = gz + wr / 2f;
            cylinderY(ox, oy, ww, wr * 0.5f, mz, side, TIRE, 0xFF2C2C2C);
            if (near) wheelDecals(ox, face, mz, wr);
        }
    }

    /** Flanco, aro, raios, cubo, parafusos e disco de freio na face externa do pneu (plano y = face). */
    private void wheelDecals(float ox, float face, float mz, float wr) {
        float rr = wr * 0.33f;
        final float dk = 0.67f;   // sombra do aro no flanco (antes uma película preta translúcida): agora embutida nas cores, tudo opaco
        vcircle(ox, face, mz, wr * 0.465f, 0xFF2E2E2E);                         // ombro do pneu
        vcircle(ox, face, mz, wr * 0.43f, Renderer.shade(0xFF1F1F1F, dk));
        vcircle(ox, face, mz, wr * 0.40f, Renderer.shade(0xFF262626, dk));      // flanco do pneu
        vcircle(ox, face, mz, rr * 1.1f, Renderer.shade(0xFF37474F, dk));        // lábio do aro
        vcircle(ox, face, mz, rr, Renderer.shade(0xFFB0BEC5, dk));               // aro
        int spoke = Renderer.shade(0xFF78909C, dk), bolt = Renderer.shade(0xFFCFD8DC, dk);
        for (int k = 0; k < 5; k++) {                                           // raios
            double ang = k * Math.PI * 2 / 5 + 0.3;
            float dx = (float) Math.cos(ang) * rr * 0.75f, dz = (float) Math.sin(ang) * rr * 0.75f;
            vquad(ox + dx - 0.04f, ox + dx + 0.04f, face, mz + dz - 0.04f, mz + dz + 0.04f, spoke);
        }
        vcircle(ox, face, mz, rr * 0.35f, Renderer.shade(0xFF455A64, dk));       // cubo
        for (int k = 0; k < 6; k++) { double an = k * Math.PI / 3; vquad(ox + (float) Math.cos(an) * rr * 0.55f - 0.03f, ox + (float) Math.cos(an) * rr * 0.55f + 0.03f, face, mz + (float) Math.sin(an) * rr * 0.55f - 0.03f, mz + (float) Math.sin(an) * rr * 0.55f + 0.03f, bolt); }   // parafusos da roda
        vquad(ox - wr * 0.3f, ox + wr * 0.3f, face, mz - wr * 0.47f, mz - wr * 0.43f, 0xFF616161);   // disco de freio visível
        vquad(ox + rr * 0.15f, ox + rr * 0.8f, face, mz - rr * 0.8f, mz - rr * 0.35f, 0xFFC62828);   // pinça de freio
        int flank = Renderer.shade(0xFF262626, dk), rim = Renderer.shade(0xFFB0BEC5, dk);
        vquad(ox - wr * 0.2f, ox + wr * 0.05f, face, mz + wr * 0.41f, mz + wr * 0.425f, over(flank, 0x40FFFFFF));   // letras do flanco (brilho)
        vquad(ox - rr * 0.75f, ox - rr * 0.2f, face, mz + rr * 0.55f, mz + rr * 0.68f, over(rim, 0x80FFFFFF));   // brilho do cromado no aro (luz vem de cima/trás)
        vquad(ox - wr * 0.34f, ox - wr * 0.12f, face, mz + wr * 0.39f, mz + wr * 0.42f, over(flank, 0x22FFFFFF));   // brilho do flanco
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
        if (!sp.hover && !sp.tractor && !sp.armored) {
            float ha = sp.hoodStart * L + 0.7f, hbx = nose - 0.7f;
            if (hbx - ha > 0.7f) for (int sd = -1; sd <= 1; sd += 2) for (int v = 0; v < 3; v++) {
                float yy = sd * (W * 0.16f + v * 0.07f);
                strip(ha, hbx, yy, 0.018f, hoodZ(ha) + 0.012f, hoodZ(hbx) + 0.012f, Renderer.shade(body, 0.62f));   // vincos do capô
            }
        }
        if (!frontNear) hoodGun();   // de frente para a câmera a arma é pintada depois da ponta (faróis e grade), para não ser encoberta por ela
    }

    private void hoodGun() {
        if (sp.gunLow || sp.jet) return;
        float ox = 0.5f * L - 0.6f;
        frontWeapon(ox, hoodZ(ox) + 0.01f);
    }

    /** Arma frontal: M60 7,62 (simples ou dupla) ou Vulcan .50 BMG rotativa (simples ou dupla). */
    private void frontWeapon(float ox, float z0) { frontWeapon(ox, z0, 0f, 0); }

    /** fixedSide != 0: arma montada em oyFixed (pilone lateral) em vez de no eixo do capô. */
    private void frontWeapon(float ox, float z0, float oyFixed, int fixedSide) {
        int w = lo.weapon[0];
        if (w < 0) return;
        gloss = true;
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
                barrel(ox + 0.1f, ox + 1.5f, oy, z0 + 0.17f, 0.065f, GUN_DARK);                       // cano cilíndrico
                barrel(ox + 0.1f, ox + 0.62f, oy, z0 + 0.17f, 0.105f, GUN);                           // camisa perfurada
                for (int k = 0; k < 3; k++) barrel(ox + 0.5f + k * 0.3f, ox + 0.56f + k * 0.3f, oy, z0 + 0.17f, 0.09f, 0xFF455A64);   // anéis
                barrel(ox + 1.34f, ox + 1.58f, oy, z0 + 0.17f, 0.095f, STEEL);                        // quebra-chamas
                strip(ox + 0.05f, ox + 0.5f, oy, 0.03f, z0 + 0.34f, z0 + 0.34f, 0xFFB0BEC5);
                for (int k = 0; k < 4; k++) strip(ox - 0.55f + k * 0.18f, ox - 0.5f + k * 0.18f, oy, 0.1f, z0 + 0.325f, z0 + 0.325f, 0xFF607D8B);   // aletas do receptor
            } else {
                // Vulcan .50 (80% do tamanho): carcaça maciça, tambor de munição, caixa lateral e bloco de seis canos
                final float k = 0.8f;
                if (!frontNear) vulcanCluster(ox, oy, z0 + 0.23f * k, k);
                float rx = ox - 0.3f * k, ry = oy;
                box(z0, rx, ry, 0.8f * k, 0.52f * k, 0.44f * k, 0xFF2F3B42);                                         // carcaça do motor
                box(z0 + 0.44f * k, rx - 0.04f * k, ry, 0.6f * k, 0.4f * k, 0.07f * k, 0xFF607D8B);                  // tampa superior
                box(z0 + 0.08f * k, rx + 0.34f * k, ry, 0.14f * k, 0.56f * k, 0.3f * k, 0xFF455A64);                 // anel de montagem
                post(rx - 0.18f * k, ry, z0 + 0.44f * k, z0 + 0.72f * k, 0.2f * k, 0xFF4E5B31, 0xFF6B7A4A);          // tambor de munição
                post(rx - 0.18f * k, ry, z0 + 0.72f * k, z0 + 0.78f * k, 0.22f * k, 0xFF90A4AE, 0xFFB0BEC5);         // aro do tambor
                float sdv = sd == 0 ? 1f : -sd;
                box(z0 + 0.05f * k, rx - 0.05f * k, ry + sdv * 0.38f * k, 0.46f * k, 0.22f * k, 0.3f * k, 0xFFC89B2A);   // caixa de latão
                box(z0 + 0.3f * k, rx - 0.05f * k, ry + sdv * 0.38f * k, 0.46f * k, 0.22f * k, 0.04f * k, 0xFF8D6E19);
                for (int q = 0; q < 3; q++) strip(rx - 0.4f * k + q * 0.15f * k, rx - 0.36f * k + q * 0.15f * k, ry, 0.2f * k, z0 + 0.52f * k, z0 + 0.52f * k, 0xFF90A4AE);   // aletas de refrigeração
                box(z0 + 0.51f * k, rx + 0.1f * k, ry, 0.5f * k, 0.07f * k, 0.05f * k, 0xFFB0BEC5);                  // trilho superior
                for (int q = 0; q < 4; q++) box(z0 + 0.51f * k, rx - 0.06f * k + q * 0.11f * k, ry, 0.03f * k, 0.1f * k, 0.06f * k, 0xFF263238);   // fendas do trilho
                post(rx + 0.42f * k, ry, z0 - 0.05f * k, z0, 0.12f * k, 0xFF263238, 0xFF37474F);                    // haste de montagem
                for (int sdd = -1; sdd <= 1; sdd += 2) {
                    post(rx - 0.15f * k, ry + sdd * 0.27f * k, z0 + 0.06f * k, z0 + 0.38f * k, 0.035f * k, 0xFFB0BEC5, 0xFFCFD8DC);   // parafusos laterais
                    post(rx + 0.15f * k, ry + sdd * 0.27f * k, z0 + 0.06f * k, z0 + 0.38f * k, 0.035f * k, 0xFFB0BEC5, 0xFFCFD8DC);
                }
                for (int q = 0; q < 5; q++) strip(rx - 0.55f * k + q * 0.09f * k, rx - 0.51f * k + q * 0.09f * k, ry + sdv * 0.2f * k, 0.03f * k, z0 + 0.42f * k, z0 + 0.5f * k, 0xFFFFD54F);   // elos da fita de munição
                if (frontNear) fquad(rx + 0.41f * k, ry - 0.2f * k, ry + 0.2f * k, z0 + 0.4f * k, z0 + 0.43f * k, 0xFFFFC107);    // faixa de aviso
                if (frontNear) vulcanCluster(ox, oy, z0 + 0.23f * k, k);
            }
        }
        gloss = false;
    }

    /** Arma pesada no teto: casulo de mísseis, morteiro ou bobina EMP. */
    private void heavyWeapon(float mid, float z0) {
        int w = lo.weapon[1];
        if (w < 0) return;
        gloss = true;
        if (w == Catalog.W_MISSILE) {
            if (!sp.jet) missilePod(mid, z0);   // no F-14 o casulo vai na barriga (jetBellyMissiles)
        } else if (w == Catalog.W_MORTAR) {
            mortarGun(mid, z0);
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
        gloss = false;
    }

    /** Lança-mísseis compacto: pedestal giratório, berço e seis tubos cilíndricos (2 x 3) com mísseis finos dentro (escala K_POD). */
    private static final float K_POD = 0.68f;
    private void missilePod(float mid, float z0) {
        final float k = K_POD;
        post(mid, 0, z0, z0 + 0.16f * k, 0.24f * k, 0xFF37474F, 0xFF546E7A);                          // pedestal giratório
        box(z0 + 0.16f * k, mid, 0, 0.7f * k, 0.8f * k, 0.08f * k, GUN_DARK);                          // berço
        float pz = z0 + 0.24f * k, back = mid - 0.62f * k, front = mid + 0.66f * k, rr = 0.15f * k, ds = 0.33f * k, dz = 0.31f * k;
        float zc0 = pz + 0.19f * k;
        // tubos ordenados do mais distante ao mais próximo
        int nt = 6; float[] key = new float[nt]; int[] ord = new int[nt];
        for (int q = 0; q < nt; q++) { lp(mid, ((q % 3) - 1) * ds, zc0 + (q / 3) * dz); key[q] = ow[0] + ow[1] + ow[2] * KZ; ord[q] = q; }
        for (int i = 1; i < nt; i++) { int v = ord[i], j = i - 1; while (j >= 0 && key[ord[j]] > key[v]) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }
        boolean fwd = frontNear;   // chapa traseira só pintada antes dos tubos quando a câmera vê a frente
        if (fwd) box(pz, back - 0.04f * k, 0, 0.1f * k, 1.12f * k, 0.88f * k, 0xFF3C4A2A);
        for (int q = 0; q < nt; q++) {
            int id = ord[q];
            float oy = ((id % 3) - 1) * ds, oz = zc0 + (id / 3) * dz;
            barrel(back, front, oy, oz, rr, 0xFF556B2F);                                                // tubo
            barrel(back + 0.25f * k, back + 0.31f * k, oy, oz, rr + 0.018f * k, 0xFFFFD600);              // anéis de aviso
            barrel(front - 0.33f * k, front - 0.27f * k, oy, oz, rr + 0.018f * k, 0xFF33402A);
            barrel(front - 0.03f * k, front, oy, oz, rr + 0.012f * k, 0xFF3A4826);                        // lábio da boca do tubo
            // míssil fino: corpo, aletas de cauda recolhidas, ogiva cônica e buscador de vidro
            cylG(front - 0.06f * k, oy, oz, front + 0.1f * k, oy, oz, 0.058f * k, 0xFF7A8A55, 0xFF7A8A55, 0xFF1B2A30);
            barrel(front + 0.01f * k, front + 0.03f * k, oy, oz, 0.064f * k, 0xFFB0BEC5);                  // anel de identificação
            cylG(front + 0.1f * k, oy, oz, front + 0.17f * k, oy, oz, 0.05f * k, 0xFF455A64, 0xFF455A64, 0xFF37474F);
            cylG(front + 0.17f * k, oy, oz, front + 0.22f * k, oy, oz, 0.036f * k, 0xFF37474F, 0xFF37474F, 0xFF263238);
            cylG(front + 0.22f * k, oy, oz, front + 0.26f * k, oy, oz, 0.022f * k, 0xFF26A8C8, 0xFF26A8C8, 0xFF80DEEA);   // buscador
            if (frontNear) fquad(back - 0.095f * k, oy - 0.06f * k, oy + 0.06f * k, oz - 0.06f * k, oz + 0.06f * k, 0xFF1B1B1B);   // bocal de escape no fundo
        }
        if (!fwd) box(pz, back - 0.04f * k, 0, 0.1f * k, 1.12f * k, 0.88f * k, 0xFF3C4A2A);
        float tz = zc0 + dz + rr + 0.01f * k;                                                            // cinta superior, logo acima da fileira de cima
        box(tz, mid - 0.1f * k, 0, 1.0f * k, 1.04f * k, 0.035f * k, 0xFF33402A);
        post(mid - 0.35f * k, 0.28f * k, tz + 0.035f * k, tz + 0.12f * k, 0.09f * k, 0xFF37474F, 0xFF263238);   // cúpula do sensor
        cylG(mid - 0.35f * k, 0.28f * k, tz + 0.12f * k, mid - 0.35f * k, 0.28f * k, tz + 0.17f * k, 0.055f * k, 0xFF26A8C8, 0xFF26A8C8, 0xFF80DEEA);   // lente
        box(tz + 0.035f * k, mid + 0.25f * k, -0.28f * k, 0.5f * k, 0.33f * k, 0.06f * k, 0xFF455A64);   // painel de antena
        for (int q = 0; q < 3; q++) strip(mid + 0.06f * k + q * 0.14f * k, mid + 0.1f * k + q * 0.14f * k, -0.28f * k, 0.11f * k, tz + 0.1f * k, tz + 0.1f * k, 0xFF263238);
        for (int q = 0; q < 5; q++) { float px = mid - 0.5f * k + q * 0.24f * k; strip(px, px + 0.12f * k, 0, 0.028f * k, tz + 0.04f * k, tz + 0.04f * k, q % 2 == 0 ? 0xFFFFD600 : 0xFF212121); }
        for (int sd = -1; sd <= 1; sd += 2) strip(mid - 0.45f * k, mid + 0.45f * k, sd * 0.5f * k, 0.045f * k, tz + 0.04f * k, tz + 0.04f * k, 0xFFFFD600);
    }

    /**
     * F-14: lançadores de mísseis na barriga do caça, um sob cada lado do ventre (como os pilones de barriga do caça real),
     * pendurados por pilones: dois tubos lado a lado em cada um, com mísseis finos. Desenhados antes da fuselagem, que os cobre
     * por cima; o do lado da câmera aparece abaixo da borda da fuselagem.
     */
    private void jetBellyMissiles() {
        float xm = 0.17f * L, half = 0.125f * L, back = xm - half, front = xm + half;   // à frente das garrafas de nitro e atrás do trem do nariz
        float rr = 0.11f, zTop = base - 0.2f, zc = zTop - 0.03f - rr;
        for (int pass = 0; pass < 2; pass++) {
            float sd = pass == 0 ? -ns : ns, yc = sd * 0.7f;                                          // o lançador distante primeiro
            box(zTop, xm, yc, 0.15f * L, 0.12f, 0.2f, JET_DARK);                                        // pilone até o ventre
            box(zTop - 0.03f, xm, yc, 0.2f * L, 0.5f, 0.03f, GUN_DARK);                                 // berço
            if (frontNear) box(zc - rr - 0.02f, back - 0.035f, yc, 0.07f, 0.5f, 2 * rr + 0.04f, 0xFF3C4A2A);   // chapa de trás
            for (int t = 0; t < 2; t++) {
                float oy = yc + (t == 0 ? -sd : sd) * 0.125f;                                           // o tubo distante primeiro
                barrel(back, front, oy, zc, rr, 0xFF5E7533);                                             // tubo
                barrel(back + 0.25f, back + 0.31f, oy, zc, rr + 0.015f, 0xFFFFD600);                       // anéis de aviso
                barrel(front - 0.36f, front - 0.3f, oy, zc, rr + 0.015f, 0xFF33402A);
                barrel(front - 0.03f, front, oy, zc, rr + 0.01f, 0xFF3A4826);                              // lábio da boca
                cylG(front - 0.06f, oy, zc, front + 0.12f, oy, zc, 0.046f, 0xFF7A8A55, 0xFF7A8A55, 0xFF1B2A30);   // míssil fino
                barrel(front + 0.01f, front + 0.03f, oy, zc, 0.052f, 0xFFB0BEC5);
                cylG(front + 0.12f, oy, zc, front + 0.2f, oy, zc, 0.038f, 0xFF455A64, 0xFF455A64, 0xFF37474F);
                cylG(front + 0.2f, oy, zc, front + 0.26f, oy, zc, 0.027f, 0xFF37474F, 0xFF37474F, 0xFF263238);
                cylG(front + 0.26f, oy, zc, front + 0.3f, oy, zc, 0.016f, 0xFF26A8C8, 0xFF26A8C8, 0xFF80DEEA);   // buscador
            }
            if (!frontNear) box(zc - rr - 0.02f, back - 0.035f, yc, 0.07f, 0.5f, 2 * rr + 0.04f, 0xFF3C4A2A);
        }
    }

    /** Morteiro: placa de base, anel giratório, mancais, bipé, culatra e tubo cilíndrico inclinado com abraçadeiras. */
    private void mortarGun(float mid, float z0) {
        int tube = 0xFF4E5B31;
        box(z0, mid, 0, 1.05f, 1.05f, 0.1f, GUN);                                                    // placa de base
        for (int sd = -1; sd <= 1; sd += 2) for (int fb = -1; fb <= 1; fb += 2) box(z0 + 0.1f, mid + fb * 0.42f, sd * 0.42f, 0.1f, 0.1f, 0.05f, STEEL);   // parafusos
        post(mid - 0.05f, 0, z0 + 0.1f, z0 + 0.26f, 0.4f, 0xFF455A64, 0xFF607D8B);                  // anel giratório
        float bx0 = mid - 0.12f, bz0 = z0 + 0.34f, bx1 = mid + 0.5f, bz1 = z0 + 1.2f;
        for (int sd = -1; sd <= 1; sd += 2) {                                                         // mancais e bipé
            box(z0 + 0.26f, mid - 0.05f, sd * 0.34f, 0.2f, 0.14f, 0.32f, 0xFFFFB300);
            cylG(mid + 0.1f, sd * 0.2f, z0 + 0.5f, mid + 0.5f, sd * 0.42f, z0 + 0.1f, 0.04f, STEEL, STEEL, STEEL);
        }
        cylG(bx0 - 0.1f, 0, bz0 - 0.05f, bx0 + 0.12f, 0, bz0 + 0.2f, 0.3f, 0xFF3A4524, 0xFF2B331A, 0xFF2B331A);   // culatra
        cylG(bx0, 0, bz0, bx1, 0, bz1, 0.25f, tube, 0xFF3A4524, 0xFF0A0A0A);                          // tubo
        for (int q = 1; q <= 3; q++) {                                                                // abraçadeiras
            float t = q * 0.22f; float cx = bx0 + (bx1 - bx0) * t, cz = bz0 + (bz1 - bz0) * t;
            cylG(cx - 0.03f, 0, cz - 0.045f, cx + 0.03f, 0, cz + 0.045f, 0.285f, 0xFF607D8B, 0xFF455A64, 0xFF455A64);
        }
        cylG(bx0 + (bx1 - bx0) * 0.86f, 0, bz0 + (bz1 - bz0) * 0.86f, bx1, 0, bz1, 0.3f, 0xFF5D6B3A, 0xFF3A4524, 0xFF0A0A0A);   // boca reforçada
        box(z0 + 0.26f, mid - 0.3f, 0, 0.3f, 0.4f, 0.4f, 0xFF3E4A25);                                  // caixa de granadas
    }

    /** Arma traseira presa no engate: dispensador de minas, tambor de óleo, tanques de napalm ou bateria flak. */
    /** Vulcan: seis canos cilíndricos em torno de um eixo central, que giram (spinA) enquanto a arma dispara. */
    private void vulcanCluster(float ox, float oy, float zc, float k) {
        final int N = 6; final float R = 0.15f * k, rb = 0.062f * k, xa = ox + 0.1f * k, xb = ox + 1.45f * k;
        final float rr = R + rb + 0.04f * k;   // os canos giram: todas as peças do conjunto usam a mesma caixa
        ovBox[0] = xa - 0.12f * k; ovBox[1] = xb; ovBox[2] = oy - rr; ovBox[3] = oy + rr; ovBox[4] = zc - rr; ovBox[5] = zc + rr; ovOn = true;
        try { vulcanBarrels(ox, oy, zc, k, N, R, rb, xa, xb); } finally { ovOn = false; }
    }

    private void vulcanBarrels(float ox, float oy, float zc, float k, final int N, final float R, final float rb, final float xa, final float xb) {
        float[] key = new float[N + 1]; int[] ord = new int[N + 1];
        for (int q = 0; q <= N; q++) {
            float ly = oy, lz = zc;
            if (q < N) { double a = spinA + q * Math.PI * 2 / N; ly += (float) Math.cos(a) * R; lz += (float) Math.sin(a) * R; }
            lp((xa + xb) / 2f, ly, lz); key[q] = ow[0] + ow[1] + ow[2] * KZ; ord[q] = q;
        }
        for (int i = 1; i <= N; i++) { int v = ord[i], j = i - 1; while (j >= 0 && key[ord[j]] > key[v]) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }   // do mais distante ao mais próximo
        for (int q = 0; q <= N; q++) {
            int id = ord[q];
            if (id == N) {   // eixo central e flanges
                barrel(xa - 0.12f * k, xb - 0.05f * k, oy, zc, 0.085f * k, 0xFF37474F);
                barrel(xa - 0.1f * k, xa + 0.06f * k, oy, zc, R + rb + 0.03f * k, STEEL);
                barrel(ox + 0.62f * k, ox + 0.7f * k, oy, zc, R + rb + 0.02f * k, 0xFF546E7A);
                barrel(xb - 0.2f * k, xb - 0.12f * k, oy, zc, R + rb + 0.025f * k, STEEL);
                continue;
            }
            double a = spinA + id * Math.PI * 2 / N; float ly = oy + (float) Math.cos(a) * R, lz = zc + (float) Math.sin(a) * R;
            int bc = id == 0 ? 0xFF90A4AE : 0xFF78909C;
            if (heat > 0.01f) {   // cano incandescente: vermelho escuro -> laranja -> amarelo-branco, cor emissiva
                int hc = heatColor(heat); bc = mix(bc, hc, Math.min(1f, heat * 1.8f));
                emis = Math.min(1f, heat * 1.3f);
                cylG(xa, ly, lz, xb, ly, lz, rb, bc, bc, mix(0xFF111111, hc, heat));
                emis = 0f;
                if (heat > 0.25f) glow(lz - 0.02f, xb, ly, 0.03f * k, 0.05f, 0.05f, hc, 1.3f);   // brilho na boca do cano
            } else barrel(xa, xb, ly, lz, rb, bc);
            barrel(xa + 0.28f * k, xa + 0.34f * k, ly, lz, rb + 0.012f * k, 0xFF546E7A);   // braçadeira de cada cano
        }
        // flanges e parafusos já desenhados com o eixo; trava dianteira
    }

    /** Cor de ferro aquecido: 0 = aço, ~0.3 vermelho escuro, ~0.65 laranja, 1 = amarelo quase branco. */
    private static int heatColor(float h) {
        if (h < 0.35f) return mix(0xFF78909C, 0xFF9B1C0C, h / 0.35f);
        if (h < 0.7f) return mix(0xFF9B1C0C, 0xFFFF5A14, (h - 0.35f) / 0.35f);
        return mix(0xFFFF5A14, 0xFFFFD27A, (h - 0.7f) / 0.3f);
    }

    private void rearWeapon(float tail) {
        int w = lo.weapon[2];
        if (w < 0) return;
        gloss = true;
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
                    post(px, py, z0 + 0.3f, z0 + 0.85f, 0.09f, GUN_DARK, 0xFF0A0A0A);
                    post(px, py, z0 + 0.85f, z0 + 0.91f, 0.105f, 0xFFFF9100, 0xFF0A0A0A);
                }
            }
        }
        gloss = false;
    }

    /** Utilitário: garrafas de nitro (azuis) ou propulsores de salto nas laterais. */
    private void utility(float side, boolean near) {
        int w = lo.weapon[3];
        float off = (fx & Catalog.FX_PLATES) != 0 ? 0.32f : 0.17f;
        float oy = side * (bw / 2f + off);
        float ux = sp.tractor ? -0.3f : sp.trike ? 0.62f : sp.loco ? 0.6f : sp.apc ? 0.4f : sp.tatra ? -0.55f : 0f;   // no cavalo mecânico fica entre a cabine e o truque traseiro, no lugar do tanque
        gloss = true;
        if (w == Catalog.W_NITRO) {
            float len = Math.min(L * 0.28f, 1.3f);
            box(base + 0.02f, ux, oy, len, 0.3f, 0.3f, 0xFF1565C0);
            for (int e = -1; e <= 1; e += 2) box(base + 0.04f, ux + e * (len / 2f + 0.05f), oy, 0.1f, 0.26f, 0.26f, CHROME);
            strip(ux - len * 0.25f, ux + len * 0.25f, oy, 0.06f, base + 0.325f, base + 0.325f, 0xFFFFFFFF);
            if (near) vquad(ux - len * 0.3f, ux + len * 0.3f, oy + side * 0.151f, base + 0.12f, base + 0.2f, 0xFF00E5FF);
        } else if (w == Catalog.W_JETS) {
            for (int e = -1; e <= 1; e += 2) {
                float px = ux + e * (sp.tractor ? 0.06f : 0.12f) * L;
                box(base - 0.1f, px, oy, 0.5f, 0.36f, 0.45f, GUN);
                glow(base - 0.22f, px, oy, 0.38f, 0.26f, 0.12f, mix(0xFFFF6D00, 0xFFFFAB40, pulse(11f)), 1.35f);
                box(base + 0.35f, px, oy, 0.56f, 0.4f, 0.06f, 0xFFFFB300);
            }
        }
        gloss = false;
    }
}
