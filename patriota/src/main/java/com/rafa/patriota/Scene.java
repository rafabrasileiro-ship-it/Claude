package com.rafa.patriota;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/** Cenários em camadas (parallax) pintados por código, sem imagens: cada camada vira um bitmap em cache. */
final class Scene {
    private Scene() {}

    static final float FLOOR_TOP = 255f;

    private static float off(float cam, float f, float tile) { return -((cam * f) % tile); }

    // ================================================================ camadas em bitmap
    // Cada plano de fundo (parallax) é pintado UMA vez num bitmap e depois só desliza: dá para detalhar à vontade
    // (janelas, placas, sombreado) gastando dois ou três desenhos por quadro em vez de milhares de retângulos.
    private interface Art { void paint(Canvas c, float w); }

    private static final class Layer { int key; Bitmap bmp; float w, y0, y1; int used; }

    private static final java.util.ArrayList<Layer> LAYERS = new java.util.ArrayList<>();
    private static final Paint BP = new Paint(Paint.FILTER_BITMAP_FLAG);
    private static final RectF DST = new RectF();
    private static int tick;
    private static final int MAX_LAYERS = 10;

    /** libera os bitmaps (memória baixa ou app fechado); são refeitos sozinhos quando precisar. */
    static void trim() {
        LAYERS.clear();
    }

    /** desenha a camada id do tema repetida a cada w unidades, com deslocamento da câmera * f. */
    private static void layer(Canvas c, int id, float scroll, float w, float y0, float y1, float dy, Art art) {
        int key = (texTheme * 32 + id) * 4 + Draw.q;
        Layer l = null;
        for (int i = 0; i < LAYERS.size(); i++) if (LAYERS.get(i).key == key) { l = LAYERS.get(i); break; }
        if (l == null) {
            if (LAYERS.size() >= MAX_LAYERS) { // descarta a menos usada
                int o = 0;
                for (int i = 1; i < LAYERS.size(); i++) if (LAYERS.get(i).used < LAYERS.get(o).used) o = i;
                LAYERS.remove(o); // sem recycle(): o quadro anterior ainda pode estar usando
            }
            l = new Layer(); l.key = key; l.w = w; l.y0 = y0; l.y1 = y1;
            float k = Draw.q == 0 ? 1.1f : Draw.q == 1 ? 1.6f : 2.1f;
            try {
                l.bmp = Bitmap.createBitmap(Math.max(1, (int) (w * k)), Math.max(1, (int) ((y1 - y0) * k)), Bitmap.Config.ARGB_8888);
                Canvas b = new Canvas(l.bmp);
                b.scale(l.bmp.getWidth() / w, l.bmp.getHeight() / (y1 - y0));
                b.translate(0, -y0);
                for (int i = -1; i <= 1; i++) { b.save(); b.translate(i * w, 0); art.paint(b, w); b.restore(); } // o que passa da borda emenda do outro lado
            } catch (OutOfMemoryError err) { l.bmp = null; }
            LAYERS.add(l);
        }
        l.used = ++tick;
        float o = -(((scroll % w) + w) % w);
        for (float x = o; x < 800; x += w) {
            if (l.bmp == null) { c.save(); c.translate(x, dy); art.paint(c, w); c.restore(); continue; } // sem memória: pinta direto
            DST.set(x, y0 + dy, x + w, y1 + dy);
            c.drawBitmap(l.bmp, null, DST, BP);
        }
    }

    // ---------------------------------------------------------------- pincéis
    private static float hs(float a) { float v = (float) Math.sin(a * 127.1f + 3.7f) * 43758.547f; return v - (float) Math.floor(v); }
    private static int al(int rgb, float a) { return ((int) Math.max(0, Math.min(255, a)) << 24) | (rgb & 0xFFFFFF); }
    private static float sn(float a) { return (float) Math.sin(a); }
    private static final Path PA = new Path();

    /** polígono sem contorno. */
    private static void pl(Canvas c, int col, float... p) {
        PA.reset(); PA.moveTo(p[0], p[1]);
        for (int i = 2; i < p.length; i += 2) PA.lineTo(p[i], p[i + 1]);
        PA.close(); Draw.P.setStyle(Paint.Style.FILL); Draw.P.setColor(col); c.drawPath(PA, Draw.P);
    }

    private static void r(Canvas c, int col, float l, float t, float rr, float b) { Draw.rect(c, col, l, t, rr, b); }

    private static void rr(Canvas c, int col, float l, float t, float r, float b, float rad) {
        Draw.P.setStyle(Paint.Style.FILL); Draw.P.setColor(col); c.drawRoundRect(l, t, r, b, rad, rad, Draw.P);
    }

    /** degradê vertical liso (só para bitmaps: uma faixa a cada 1,5 unidade). */
    private static void gv(Canvas c, float l, float t, float rt, float b, int a, int z) {
        int n = Math.max(2, (int) ((b - t) / 1.5f));
        float h = (b - t) / n;
        for (int i = 0; i < n; i++) r(c, Draw.mix(a, z, i / (float) (n - 1)), l, t + i * h, rt, t + (i + 1) * h + 0.6f);
    }

    /** degradê vertical de transparência. */
    private static void ga(Canvas c, int rgb, float a0, float a1, float l, float t, float rt, float b) {
        int n = Math.max(2, (int) ((b - t) / 3f));
        float h = (b - t) / n;
        for (int i = 0; i < n; i++) r(c, al(rgb, a0 + (a1 - a0) * i / (n - 1)), l, t + i * h, rt, t + (i + 1) * h);
    }

    private static void txt(Canvas c, String s, float x, float y, float size, int col) { Draw.text(c, s, x, y, size, col, Paint.Align.CENTER); }

    private static void cloud(Canvas c, float x, float y, float s, int top, int bot, float a) {
        for (int i = 0; i < 11; i++) {
            float u = (i / 10f - 0.5f) * 2, hh = 1f - u * u;
            Draw.puff(c, al(bot, a * 0.75f), x + u * 62 * s, y + 6 * s + hs(i + x) * 5 * s, (15 + 15 * hh) * s);
        }
        for (int i = 0; i < 10; i++) {
            float u = (i / 9f - 0.5f) * 2, hh = 1f - u * u;
            Draw.puff(c, al(top, a), x + u * 50 * s + hs(i * 3 + x) * 8 * s, y - hh * 15 * s, (12 + 17 * hh) * s);
        }
    }

    private static void clouds(Canvas c, float cam, float time, int id, int top, int bot, float a, float yy) {
        if (Draw.q == 0) return;
        layer(c, id, cam * 0.03f + time * 3f, 1100, 0, 200, 0, (b, w) -> {
            for (int i = 0; i < 6; i++) cloud(b, 90 + i * 185 + hs(i + yy) * 60, yy + hs(i * 7 + 2) * 74, 0.65f + hs(i * 5 + 1) * 0.75f, top, bot, a);
        });
    }

    /** prédio com volume: fachada em degradê, lateral na sombra, janelas variadas, cobertura com caixa d'água/antena. */
    private static void tower(Canvas c, float x, float w, float h, int col, int glass, int litW, float litK, int seed) {
        float t = FLOOR_TOP - h, sd = w * 0.2f;
        gv(c, x, t, x + w, FLOOR_TOP, Draw.shade(col, 0.16f), Draw.shade(col, -0.12f));
        r(c, 0x38000018, x + w - sd, t, x + w, FLOOR_TOP);           // lateral
        r(c, 0x40FFFFFF, x, t, x + 1.6f, FLOOR_TOP);                  // aresta iluminada
        int st = (int) (hs(seed * 3.3f) * 4);
        float wx = st == 1 ? w - sd : 7 + hs(seed) * 4, gy = st == 2 ? 8 : 11;
        for (float y = t + 9; y < FLOOR_TOP - 8; y += gy) {
            if (st == 1) { // pele de vidro com frisos
                r(c, Draw.mix(glass, 0xFFFFFFFF, 0.12f + 0.25f * hs(y + seed)), x + 3, y, x + w - sd - 3, y + gy - 3);
                continue;
            }
            for (float q = x + 5; q < x + w - 6; q += wx) {
                boolean side = q > x + w - sd - 2, on = hs(q * 1.3f + y * 2.1f + seed) < litK;
                int k = on ? litW : Draw.mix(glass, col, hs(q + y) * 0.35f);
                if (side) k = Draw.shade(k, -0.28f);
                r(c, k, q, y, q + (st == 2 ? wx - 1.5f : wx * 0.55f), y + gy * 0.55f);
                if (!on && !side) r(c, 0x38FFFFFF, q, y, q + wx * 0.2f, y + gy * 0.55f);
            }
            if (st == 3) r(c, 0x30000000, x, y + gy * 0.72f, x + w, y + gy * 0.72f + 1.4f); // sacadas
        }
        r(c, Draw.shade(col, -0.25f), x - 1.5f, t - 4, x + w + 1.5f, t);
        r(c, Draw.shade(col, 0.3f), x - 1.5f, t - 4, x + w + 1.5f, t - 2.8f);
        float hh = hs(seed * 9.1f);
        if (hh > 0.4f) { r(c, Draw.shade(col, -0.18f), x + w * 0.25f, t - 15, x + w * 0.6f, t - 4); r(c, Draw.shade(col, 0.1f), x + w * 0.25f, t - 15, x + w * 0.3f, t - 4); }
        if (hh > 0.62f) { r(c, 0xFF59626C, x + w * 0.72f, t - 34, x + w * 0.72f + 1.4f, t - 4); r(c, 0xFFE53935, x + w * 0.72f - 0.8f, t - 36, x + w * 0.72f + 2.2f, t - 33); }
    }

    /** antena treliçada (as torres de transmissão da avenida). */
    private static void antenna(Canvas c, float x, float base, float h, int col) {
        float a = 13;
        for (int i = 0; i < 9; i++) {
            float y0 = base - h * i / 9f, y1 = base - h * (i + 1) / 9f, a0 = a * (1 - i / 9.5f), a1 = a * (1 - (i + 1) / 9.5f);
            int k = (i & 1) == 0 ? col : 0xFFEFEFEF;
            Draw.line(c, k, x - a0, y0, x - a1, y1, 1.6f); Draw.line(c, k, x + a0, y0, x + a1, y1, 1.6f);
            Draw.line(c, k, x - a0, y0, x + a1, y1, 0.9f); Draw.line(c, k, x + a0, y0, x - a1, y1, 0.9f); Draw.line(c, k, x - a1, y1, x + a1, y1, 0.9f);
        }
        Draw.line(c, 0xFFD0D0D0, x, base - h, x, base - h - 16, 1.4f);
    }

    /** árvore de copa em tufos com luz e sombra. */
    private static void tree(Canvas c, float x, float base, float s, int leaf, int seed) {
        pl(c, 0xFF5A4031, x - 4.5f * s, base, x - 2.4f * s, base - 44 * s, x + 2.4f * s, base - 44 * s, x + 5 * s, base);
        Draw.line(c, 0xFF5A4031, x, base - 34 * s, x - 13 * s, base - 54 * s, 2.4f * s); Draw.line(c, 0xFF5A4031, x, base - 36 * s, x + 14 * s, base - 56 * s, 2.2f * s);
        for (int pass = 0; pass < 3; pass++) for (int i = 0; i < 15; i++) {
            float a = hs(i + seed * 3) * 6.28f, d = (float) Math.sqrt(hs(i * 5 + seed)) * (26 - pass * 5) * s;
            float cx = x + (float) Math.cos(a) * d * 1.15f - pass * 3 * s, cy = base - 66 * s + sn(a) * d * 0.8f - pass * 5 * s;
            Draw.circle(c, Draw.shade(leaf, pass == 0 ? -0.32f : pass == 1 ? 0f : 0.2f), cx, cy, (12 - pass * 3f) * s * (0.7f + 0.5f * hs(i + 40)));
        }
    }

    private static void palm(Canvas c, float x, float base, float h, int seed) {
        float lx = x, ly = base;
        for (int i = 1; i <= 10; i++) { float y = base - h * i / 10f, nx = x + sn(i * 0.16f) * 12; Draw.line(c, (i & 1) == 0 ? 0xFF8A6A4A : 0xFF76583C, lx, ly, nx, y, 5.4f - i * 0.22f); lx = nx; ly = y; }
        for (int i = 0; i < 11; i++) {
            float a = -2.95f + i * 0.29f + hs(i + seed) * 0.1f, len = 40 + hs(i * 3 + seed) * 10;
            float mx = lx + (float) Math.cos(a) * len * 0.55f, my = ly + sn(a) * len * 0.55f - 6, ex = lx + (float) Math.cos(a) * len, ey = ly + sn(a) * len * 0.5f + 16;
            int g = (i & 1) == 0 ? 0xFF2E8B45 : 0xFF46A85A;
            pl(c, g, lx, ly - 1, mx, my - 3.6f, ex, ey, mx, my + 3.6f); Draw.line(c, 0xFF1F6B34, lx, ly, mx, my, 1);
        }
        Draw.circle(c, 0xFF6B4A2A, lx - 3, ly + 3, 3); Draw.circle(c, 0xFF7B5A34, lx + 3, ly + 4, 3);
    }

    /** pessoa do público (camada estática; o balanço vem do deslocamento vertical da camada). sil != 0 = silhueta. */
    private static void fan(Canvas c, float x, float base, float s, int seed, int sil, int arms) {
        int[] sh = {0xFFC62828, 0xFFB71C1C, 0xFFE57373, 0xFF6A1B9A, 0xFF37474F, 0xFFD84315, 0xFFF4F4F4, 0xFF00695C};
        int[] sk = {Data.SK1, Data.SK2, Data.SK3, Data.SK4};
        int shirt = sil != 0 ? sil : sh[(int) (hs(seed * 1.7f) * 8)], skin = sil != 0 ? sil : sk[(int) (hs(seed * 2.9f) * 4)], hair = sil != 0 ? sil : Draw.shade(0xFF3A2A20, hs(seed) * 0.4f - 0.3f);
        float hy = base - 47 * s;
        r(c, sil != 0 ? sil : 0xFF2A2F3A, x - 5.4f * s, base - 20 * s, x - 0.6f * s, base); r(c, sil != 0 ? sil : 0xFF242832, x + 0.6f * s, base - 20 * s, x + 5.4f * s, base);
        rr(c, shirt, x - 7.6f * s, base - 40 * s, x + 7.6f * s, base - 17 * s, 4 * s);
        if (sil == 0) r(c, 0x26000000, x + 3 * s, base - 38 * s, x + 7.4f * s, base - 18 * s);
        for (int d = -1; d <= 1; d += 2) {
            boolean up = arms == 2 || (arms == 1 && d == (hs(seed) > 0.5f ? 1 : -1));
            Draw.line(c, up ? skin : shirt, x + d * 7 * s, base - 37 * s, x + d * (up ? 12 : 9.5f) * s, base - (up ? 56 : 24) * s, 3.4f * s);
        }
        Draw.circle(c, hair, x, hy - 1.6f * s, 6.4f * s); Draw.circle(c, skin, x, hy + 0.8f * s, 5.4f * s);
        if (sil == 0) r(c, hair, x - 5.4f * s, hy - 6 * s, x + 5.4f * s, hy - 2.6f * s);
    }

    private static void placard(Canvas c, float x, float base, float w, float h, String s, int bg, int fg, float rotk) {
        r(c, 0xFF7A5A3A, x - 1, base - 40, x + 1, base);
        pl(c, bg, x - w / 2, base - 40 - h + rotk, x + w / 2, base - 40 - h - rotk, x + w / 2, base - 40 - rotk, x - w / 2, base - 40 + rotk);
        float sz = Math.min(h * 0.6f, 9); Draw.P.setTextSize(sz); while (sz > 4 && Draw.P.measureText(s) > w - 4) { sz -= 0.5f; Draw.P.setTextSize(sz); }
        txt(c, s, x, base - 40 - h / 2 + sz * 0.36f, sz, fg);
    }

    /** loja com vitrine, toldo listrado e letreiro. */
    private static void shop(Canvas c, float x, float w, String name, int wall, int awn, int sign) {
        gv(c, x, 176, x + w, FLOOR_TOP, Draw.shade(wall, 0.08f), Draw.shade(wall, -0.15f));
        r(c, sign, x + 4, 180, x + w - 4, 197); r(c, 0x40FFFFFF, x + 4, 180, x + w - 4, 182);
        float sz = 11; Draw.P.setTextSize(sz); while (sz > 5 && Draw.P.measureText(name) > w - 14) { sz -= 0.5f; Draw.P.setTextSize(sz); }
        txt(c, name, x + w / 2, 188.5f + sz * 0.36f, sz, 0xFFFFFFFF);
        gv(c, x + 7, 212, x + w - 30, FLOOR_TOP - 7, 0xFF35526A, 0xFF9CC4D8);
        r(c, 0x50FFE9B0, x + 9, 236, x + w - 32, FLOOR_TOP - 8);
        for (int i = 0; i < (int) ((w - 40) / 11); i++) r(c, Draw.mix(0xFFE0A040, 0xFF4080C0, hs(i + x)), x + 11 + i * 11, 238 - hs(i * 3 + x) * 8, x + 18 + i * 11, FLOOR_TOP - 8);
        pl(c, 0x38FFFFFF, x + 14, 212, x + 26, 212, x + 12, FLOOR_TOP - 7, x + 7, FLOOR_TOP - 7, x + 7, 224);
        r(c, 0xFF2A3440, x + w - 26, 210, x + w - 7, FLOOR_TOP); r(c, 0xFF7FA6BC, x + w - 24, 213, x + w - 9, FLOOR_TOP - 3);
        int n = Math.max(3, (int) (w / 11)); float sw = w / n;
        for (int i = 0; i < n; i++) { int k = (i & 1) == 0 ? awn : 0xFFF5F0E6; pl(c, k, x + i * sw, 198, x + (i + 1) * sw, 198, x + (i + 1) * sw + 2, 211, x + i * sw - 1, 211); Draw.circle(c, k, x + (i + 0.5f) * sw, 211, sw / 2); }
        r(c, 0x30000000, x, 214, x + w, 219);
    }

    /** carro visto de lado. */
    private static void car(Canvas c, float x, float base, int col, int kind) {
        float L = kind == 2 ? 170 : 74, H = kind == 2 ? 50 : 14;
        Draw.oval(c, 0x50000000, x + L / 2, base, L / 2 + 4, 3.4f);
        if (kind == 2) { // ônibus articulado
            rr(c, col, x, base - 58, x + L, base - 6, 6); r(c, Draw.shade(col, 0.28f), x + 3, base - 57, x + L - 3, base - 54); r(c, Draw.shade(col, -0.3f), x, base - 18, x + L, base - 6);
            for (int i = 0; i < 9; i++) { gv(c, x + 6 + i * 18, base - 49, x + 21 + i * 18, base - 30, 0xFF2B4050, 0xFF8FB4C6); if (hs(i + x) > 0.35f) { Draw.circle(c, 0xFF3A2A24, x + 14 + i * 18, base - 36, 4); r(c, Draw.mix(0xFFC04040, 0xFF4060A0, hs(i)), x + 9 + i * 18, base - 32, x + 19 + i * 18, base - 30); } }
            r(c, 0xFFFFC107, x + L - 34, base - 57, x + L - 6, base - 51); txt(c, "875A PAULISTA", x + L - 20, base - 52, 4.4f, 0xFF101010);
        } else {
            float c0 = kind == 1 ? 10 : 16, c1 = kind == 1 ? 58 : 56, ht = kind == 1 ? 32 : 27;
            pl(c, Draw.shade(col, -0.08f), x + c0 - 6, base - 15, x + c0 + 4, base - ht, x + c1 - 6, base - ht, x + c1 + 7, base - 15);
            pl(c, 0xFF22303C, x + c0 - 2, base - 16, x + c0 + 6, base - ht + 2.5f, x + 34, base - ht + 2.5f, x + 34, base - 16); pl(c, 0xFF2C3D4B, x + 37, base - 16, x + 37, base - ht + 2.5f, x + c1 - 8, base - ht + 2.5f, x + c1 + 3, base - 16);
            pl(c, 0x50FFFFFF, x + c0 + 4, base - 16, x + c0 + 10, base - ht + 3, x + c0 + 15, base - ht + 3, x + c0 + 9, base - 16);
            rr(c, col, x, base - 17, x + L, base - 5, 5); r(c, Draw.shade(col, 0.35f), x + 3, base - 16.4f, x + L - 3, base - 15); r(c, Draw.shade(col, -0.35f), x + 2, base - 7.5f, x + L - 2, base - 5);
            r(c, 0xFFFFF3C0, x + L - 4, base - 14, x + L, base - 11); r(c, 0xFFE53935, x, base - 14, x + 3, base - 11); r(c, Draw.shade(col, -0.4f), x + 35, base - 15, x + 35.8f, base - 7);
        }
        for (int i = 0; i < 2; i++) { float wx = x + (i == 0 ? L * 0.2f : L * 0.8f); Draw.circle(c, 0xFF141414, wx, base - 5, 6.4f); Draw.circle(c, 0xFF9AA3AA, wx, base - 5, 3.2f); Draw.circle(c, 0xFF50575C, wx, base - 5, 1.4f); }
    }

    /** bandeira tremulando (desenhada ao vivo). kind 0 = vermelha com estrela torta, 1 = Brasil. */
    private static void flag(Canvas c, float x, float top, float base, float w, float h, int kind, float time) {
        r(c, 0xFF6D5A4A, x - 1, top, x + 1, base);
        int n = Draw.q == 0 ? 2 : 6;
        float ph = time * 5 + x * 0.07f, a = h * 0.12f;
        PA.reset(); PA.moveTo(x, top);
        for (int i = 1; i <= n; i++) PA.lineTo(x + w * i / n, top + sn(ph - i * 0.9f) * a * i / n);
        for (int i = n; i >= 0; i--) PA.lineTo(x + w * i / n, top + h + sn(ph - i * 0.9f) * a * i / n);
        PA.close(); Draw.P.setStyle(Paint.Style.FILL); Draw.P.setColor(kind == 1 ? 0xFF149447 : 0xFFD0272B); c.drawPath(PA, Draw.P);
        float my = top + h / 2 + sn(ph - 2.7f) * a * 0.5f;
        if (kind == 1) { pl(c, 0xFFFFDF00, x + w * 0.1f, my, x + w / 2, my - h * 0.38f, x + w * 0.9f, my + sn(ph - 4.5f) * a * 0.3f, x + w / 2, my + h * 0.38f); Draw.circle(c, 0xFF1D3E9A, x + w / 2, my, h * 0.2f); }
        else { Draw.circle(c, 0xFFFFFFFF, x + w / 2, my, h * 0.26f); Draw.circle(c, 0xFFD0272B, x + w / 2, my, h * 0.13f); }
        if (Draw.q >= 1) for (int i = 1; i < n; i += 2) { float fy = sn(ph - i * 0.9f) * a * i / n; r(c, 0x18000000, x + w * i / n, top + fy, x + w * (i + 1) / n, top + h + fy); }
    }

    private static void birds(Canvas c, float time, float y, int col) {
        if (Draw.q == 0) return;
        for (int i = 0; i < 6; i++) {
            float x = (time * 26 + i * 17 + (i > 3 ? 330 : 0)) % 960 - 60, yy = y + (i % 3) * 7 + sn(time + i) * 4, f = sn(time * 9 + i * 1.7f) * 3.6f;
            Draw.line(c, col, x - 5, yy - f, x, yy, 1.3f); Draw.line(c, col, x, yy, x + 5, yy - f, 1.3f);
        }
    }

    private static void sun(Canvas c, float x, float y, float rad, int core, int halo) {
        Draw.puff(c, al(halo, 90), x, y, rad * 6.5f); Draw.puff(c, al(halo, 120), x, y, rad * 3); Draw.circle(c, core, x, y, rad);
    }

    /** céu em degradê (bitmap estreito esticado). */
    private static void sky(Canvas c, int top, int mid, int bot) {
        layer(c, 0, 0, 800, 0, FLOOR_TOP + 1, 0, (b, w) -> { gv(b, 0, 0, w, 130, top, mid); gv(b, 0, 130, w, FLOOR_TOP + 1, mid, bot); });
    }

    // ================================================================ ar e luz por cima da cena
    private static Bitmap vig;

    /** Pós-processamento: partículas do ambiente, raios de luz, tom de cor e vinheta suave. */
    static void post(Canvas c, int theme) {
        float sw = R3.vw, sh = R3.vh, t = Draw.time;
        if (theme == Data.TH_FAZENDA) embers(c, t, dusk);
        if (Draw.q >= 1) air(c, theme, t, sw, sh);
        if (Draw.q < 2) return;
        int tint;
        switch (theme) {
            case Data.TH_PORTAO: tint = 0x1EFF7A3D; break;
            case Data.TH_QUARENT: tint = 0x16A5C8E0; break;
            case Data.TH_PALCO: tint = 0x14501090; break;
            case Data.TH_NOVELA: tint = 0x12FFB060; break;
            case Data.TH_JORNAL: tint = 0x10207FE0; break;
            case Data.TH_FAZENDA: tint = ((int) (12 + 30 * dusk) << 24) | (l3(0xFFFFE8B0, 0xFFFF7A30, 0xFF1A1030, dusk) & 0xFFFFFF); break;
            default: tint = 0x0EFFE0A0;
        }
        Draw.rect(c, tint, 0, 0, sw, sh);
        if (vig == null) {
            int vw = 48, vh = 48; int[] px = new int[vw * vh];
            for (int y = 0; y < vh; y++) for (int x = 0; x < vw; x++) {
                float dx = (x + 0.5f) / vw * 2 - 1, dy = (y + 0.5f) / vh * 2 - 1, d = (float) Math.sqrt(dx * dx * 0.8f + dy * dy * 0.75f);
                float a = Math.max(0f, (d - 0.62f) / 0.65f); px[y * vw + x] = ((int) (120 * Math.min(1f, a * a)) << 24) | 0x080414;
            }
            vig = Bitmap.createBitmap(vw, vh, Bitmap.Config.ARGB_8888); vig.setPixels(px, 0, vw, 0, 0, vw, vh);
        }
        DST.set(0, 0, sw, sh);
        c.drawBitmap(vig, null, DST, BP);
        Draw.P.setStyle(Paint.Style.FILL);
    }

    private static void shafts(Canvas c, int rgb, float a, float sw, float bot, float t) {
        for (int i = 0; i < 4; i++) {
            float x = sw * (0.08f + 0.27f * i) + sn(t * 0.2f + i) * 14, k = a * (0.65f + 0.35f * sn(t * 0.5f + i * 2.1f)), w = 26 + 18 * hs(i + 3);
            pl(c, al(rgb, k), x, -10, x + w, -10, x + w - 90, bot, x - 150, bot);
            pl(c, al(rgb, k * 0.7f), x + w * 0.25f, -10, x + w * 0.7f, -10, x + w * 0.4f - 100, bot, x - 100, bot);
        }
    }

    private static void air(Canvas c, int theme, float t, float sw, float sh) {
        boolean hi = Draw.q >= 2;
        int n = hi ? 26 : 12;
        switch (theme) {
            case Data.TH_PAULISTA: // papel picado e sol entre os prédios
                if (hi) shafts(c, 0xFFF2C0, 20, sw, sh * 0.8f, t);
                for (int i = 0; i < n; i++) {
                    float u = (t * (0.05f + hs(i) * 0.05f) + hs(i + 20)) % 1f, x = (hs(i + 5) * (sw + 60) + sn(t * 1.3f + i) * 24 + u * 60) % (sw + 60) - 30, y = u * (sh + 20) - 10, f = Math.abs(sn(t * 5 + i)) * 3 + 0.8f;
                    r(c, al((i % 3) == 0 ? 0xE53935 : (i % 3) == 1 ? 0xFFFFFF : 0xFFD54F, 190), x, y, x + 3.4f, y + f);
                }
                break;
            case Data.TH_QUARENT: // garoa e neblina
                for (int i = 0; i < n * 2; i++) {
                    float u = (t * (0.9f + hs(i) * 0.5f) + hs(i + 20)) % 1f, x = hs(i + 5) * (sw + 80) - u * 50, y = u * (sh + 40) - 20;
                    Draw.line(c, al(0xDCEBF5, 90), x, y, x - 3, y + 15, 1.1f);
                }
                if (hi) for (int i = 0; i < 5; i++) Draw.puff(c, al(0xDDE8EE, 44), (t * 14 + i * sw * 0.28f) % (sw + 320) - 160, sh * (0.5f + 0.1f * hs(i)), 130);
                break;
            case Data.TH_CAMPUS: // folhas caindo e sol
                if (hi) shafts(c, 0xFFF6C8, 24, sw, sh * 0.75f, t);
                for (int i = 0; i < n; i++) {
                    float u = (t * (0.06f + hs(i) * 0.05f) + hs(i + 20)) % 1f, x = (hs(i + 5) * (sw + 60) + sn(t * 1.6f + i * 2) * 30 + u * 90) % (sw + 60) - 30, y = u * (sh + 20) - 10, a = t * 3 + i;
                    float ca = (float) Math.cos(a) * 3.4f, sa = sn(a) * 2f; pl(c, al((i % 3) == 0 ? 0xE8A33A : (i % 3) == 1 ? 0x7CB342 : 0xC0CA33, 210), x - ca, y - sa, x + sa, y - ca * 0.4f, x + ca, y + sa, x - sa, y + ca * 0.4f);
                }
                break;
            case Data.TH_PORTAO: // brasas e poeira dourada
                for (int i = 0; i < n; i++) { float u = (t * (0.05f + hs(i) * 0.06f) + hs(i + 20)) % 1f; Draw.puff(c, al(0xFFB060, 150 * (1 - u) * (0.5f + 0.5f * sn(t * 4 + i))), (hs(i + 5) * sw + sn(t + i) * 30 + sw) % sw, sh * (1 - u), 3.6f); }
                if (hi) shafts(c, 0xFF9A50, 20, sw, sh * 0.8f, t);
                break;
            case Data.TH_PALCO: { // confete e lasers
                int[] k = {0xFF4081, 0x40C4FF, 0xFFD740, 0x69F0AE};
                for (int i = 0; i < n * 3 / 2; i++) { float u = (t * (0.09f + hs(i) * 0.07f) + hs(i + 20)) % 1f, x = (hs(i + 5) * sw + sn(t * 2 + i) * 16 + sw) % sw, y = u * (sh + 20) - 10; r(c, al(k[i & 3], 220), x, y, x + 3.6f, y + Math.abs(sn(t * 6 + i)) * 4 + 0.8f); }
                if (hi) for (int i = 0; i < 4; i++) { float a = 1.57f + sn(t * (0.7f + i * 0.13f) + i * 1.7f) * 0.75f; Draw.line(c, al(k[i], 60), sw * (0.2f + 0.2f * i), -6, sw * (0.2f + 0.2f * i) + (float) Math.cos(a) * sh * 1.2f, sn(a) * sh * 1.2f, 2.4f); }
                break;
            }
            case Data.TH_TRIBUNAL: if (hi) shafts(c, 0xFFFFFF, 22, sw, sh * 0.8f, t); // segue: poeira no ar
            default:
                if (hi && theme != Data.TH_FAZENDA) for (int i = 0; i < 14; i++) Draw.puff(c, al(0xFFF6DA, 60 + 50 * sn(t * 1.2f + i * 2)), (hs(i) * sw + t * 5 + sn(t * 0.6f + i) * 20) % sw, (hs(i + 9) * sh + sn(t * 0.5f + i * 3) * 16), 2.6f);
        }
    }

    /** cor acima do cenário (menus com o celular em pé, onde sobra céu). */
    private static final int[] TOP = {0xFF2F7FCB, 0xFF7F93A4, 0xFF3D94DE, 0xFF2B1B57, 0xFF14121C, 0xFF07030F, 0xFF1B2A6B, 0xFF040B1C, 0xFF1F6FC4, 0xFF6FB4E6};

    static void bg(Canvas c, int theme, float cam, float time, boolean lite) {
        texTheme = theme;
        if (!inGame) r(c, TOP[theme], 0, -1600, 800, 2);
        switch (theme) {
            case Data.TH_PAULISTA: paulista(c, cam, time); break;
            case Data.TH_QUARENT: quarentena(c, cam, time); break;
            case Data.TH_CAMPUS: campus(c, cam, time); break;
            case Data.TH_PORTAO: portao(c, cam, time); break;
            case Data.TH_NOVELA: novela(c, cam, time); break;
            case Data.TH_PALCO: palco(c, cam, time); break;
            case Data.TH_BBB: bbb(c, cam, time); break;
            case Data.TH_JORNAL: jornal(c, cam, time); break;
            case Data.TH_FAZENDA: fazenda(c, cam, time, lite); break;
            default: tribunal(c, cam, time); break;
        }
        r(c, FL[theme], 0, FLOOR_TOP, 800, 1500); // o piso 3D cobre no jogo; nos menus aparece este
        if (Draw.q >= 1) for (int i = 0; i < 6; i++) r(c, ((0x42 - i * 0x0B) << 24), 0, FLOOR_TOP + i * 9, 800, FLOOR_TOP + 9 + i * 9);
    }

    private static final int[] FL = {0xFF4B4B50, 0xFF5A5F66, 0xFF5BA85A, 0xFF3C3C44, 0xFF8B5A2B, 0xFF2B1B55, 0xFFD7B98E, 0xFF5E7485, 0xFFDCD3C3, 0xFF7C5634};
    private static int texTheme;
    static boolean inGame;

    // ---------------------------------------------------------------- 1. Paulista
    private static void paulista(Canvas c, float cam, float time) {
        sky(c, 0xFF2F7FCB, 0xFF86BFE8, 0xFFFFE6C2);
        sun(c, 640, 92, 17, 0xFFFFF8DC, 0xFFE9A0);
        clouds(c, cam, time, 1, 0xFFFFFF, 0xC9D6E6, 215, 64);
        layer(c, 2, cam * 0.09f, 900, 50, FLOOR_TOP, 0, (b, w) -> {
            for (int i = 0; i < 17; i++) tower(b, i * 53, 47, 66 + hs(i * 3.1f) * 84, 0xFF93AECB, 0xFFB4CBE0, 0xFFE8F1F8, 0.2f, i + 60);
            ga(b, 0xFFE9CE, 20, 160, 0, 120, w, FLOOR_TOP);
        });
        birds(c, time, 88, 0xAA33465A);
        layer(c, 3, cam * 0.24f, 1200, 14, FLOOR_TOP, 0, (b, w) -> {
            int[] k = {0xFF7C8CA3, 0xFF9C8878, 0xFF6C8093, 0xFFA59A8E, 0xFF5E7691};
            for (int i = 0; i < 15; i++) { float bw = 58 + hs(i * 2.7f) * 24; tower(b, i * 80, bw, 88 + hs(i * 5.3f) * 88, k[i % 5], 0xFF8FB4CC, 0xFFFFEFB0, 0.14f, i + 7); }
            antenna(b, 196, 140, 104, 0xFFD84B3C); antenna(b, 838, 130, 96, 0xFFD84B3C);
            ga(b, 0xFFE3C4, 0, 100, 0, 150, w, FLOOR_TOP);
        });
        if (Draw.q >= 1) { // helicóptero da reportagem
            float hx = (time * 34) % 1150 - 150, hy = 74 + sn(time * 0.8f) * 7;
            Draw.oval(c, 0xFFE8E8E8, hx, hy, 15, 6.5f); Draw.oval(c, 0xFF33506A, hx + 7, hy - 1, 6, 4.4f); r(c, 0xFFD6D6D6, hx - 36, hy - 2.6f, hx - 10, hy + 0.6f); pl(c, 0xFFE53935, hx - 38, hy - 9, hx - 32, hy - 9, hx - 30, hy + 1, hx - 38, hy + 1);
            float rw = 24 * Math.abs(sn(time * 32)) + 3; Draw.line(c, 0x99303030, hx - rw, hy - 9.5f, hx + rw, hy - 9.5f, 1.6f); Draw.line(c, 0xFF606060, hx - 9, hy + 9, hx + 11, hy + 9, 1.3f);
        }
        layer(c, 4, cam * 0.52f, 1500, 60, FLOOR_TOP, 0, (b, w) -> {
            // museu: caixa suspensa entre dois pórticos vermelhos
            tree(b, 60, FLOOR_TOP, 1.15f, 0xFF3F8F46, 1); tree(b, 645, FLOOR_TOP, 1.2f, 0xFF3A8A44, 2);
            gv(b, 104, 206, 600, FLOOR_TOP, 0xFFB9CBD6, 0xFFDCE3E4); // vão livre, com a cidade ao fundo
            for (int i = 0; i < 9; i++) r(b, 0x503F5A70, 120 + i * 54, 214 - hs(i) * 6, 150 + i * 54, FLOOR_TOP - 6);
            for (int i = 0; i < 26; i++) fan(b, 116 + i * 18.4f, FLOOR_TOP, 0.62f + hs(i) * 0.1f, i + 3, 0, (i % 4) == 0 ? 1 : 0);
            ga(b, 0x000000, 110, 10, 104, 196, 600, 222);
            gv(b, 98, 132, 606, 196, 0xFF3C5870, 0xFF7FA3B8);
            for (int i = 0; i < 33; i++) { r(b, 0x70C9E2EE, 100 + i * 15.4f, 136, 111 + i * 15.4f, 162); r(b, 0x50A6C8DA, 100 + i * 15.4f, 167, 111 + i * 15.4f, 193); }
            pl(b, 0x40FFFFFF, 210, 132, 262, 132, 214, 196, 162, 196); pl(b, 0x30FFFFFF, 440, 132, 470, 132, 422, 196, 392, 196);
            r(b, 0xFFB9B4AA, 98, 162, 606, 167); r(b, 0xFFCFC9BD, 98, 193, 606, 199); r(b, 0xFFDAD4C8, 98, 128, 606, 134);
            gv(b, 74, 106, 630, 129, 0xFFE8483F, 0xFFB82420); r(b, 0x60FFFFFF, 74, 106, 630, 108);
            for (int s = 0; s < 2; s++) { float px = s == 0 ? 74 : 604; gv(b, px, 106, px + 26, FLOOR_TOP, 0xFFE8483F, 0xFF9E1E1B); r(b, 0x40000000, px + 18, 129, px + 26, FLOOR_TOP); }
            txt(b, "MASPE", 352, 124.5f, 17, 0xFFFFFFFF);
            r(b, 0xFFB71C1C, 300, 138, 404, 190); txt(b, "EXPOSIÇÃO", 352, 156, 12, 0xFFFFE082); txt(b, "ARTE NA RUA", 352, 174, 12, 0xFFFFFFFF);
            // quarteirão comercial
            tower(b, 690, 120, 186, 0xFFB58A6B, 0xFF7FA0B4, 0xFFFFE9A8, 0.2f, 31); shop(b, 690, 118, "PASTEL DO JAPA", 0xFFC79A74, 0xFFD32F2F, 0xFF7B1F1F);
            tower(b, 812, 96, 160, 0xFF7D8E9C, 0xFF9CC4DA, 0xFFFFE9A8, 0.2f, 35); shop(b, 812, 96, "FARMÁCIA 24h", 0xFFB7C6CE, 0xFF2E9B57, 0xFF14713B);
            // prédio em pirâmide com telão
            for (int i = 0; i < 24; i++) { float y = FLOOR_TOP - i * 7.6f, hw = 104 - i * 3.6f; r(b, (i & 1) == 0 ? 0xFF6F747B : 0xFF8B929A, 1030 - hw, y - 7.6f, 1030 + hw, y); if ((i & 1) == 0) r(b, 0x60BFE0F0, 1030 - hw + 4, y - 5.6f, 1030 + hw - 4, y - 2); }
            tower(b, 1146, 110, 176, 0xFF9A6A5C, 0xFF88A9BC, 0xFFFFE9A8, 0.25f, 44); shop(b, 1146, 108, "CAFÉ PAULISTA", 0xFFB07A62, 0xFF6D4C41, 0xFF3E2723);
            tower(b, 1258, 100, 150, 0xFF6C7F90, 0xFF9CC4DA, 0xFFFFE9A8, 0.2f, 48); shop(b, 1258, 98, "BANCO DO POVÃO", 0xFFCED6DA, 0xFFF9A825, 0xFF1565C0);
            shop(b, 1366, 100, "LIVRARIA CULTURAL", 0xFF9FA8B0, 0xFF00838F, 0xFF004D57); tower(b, 1372, 84, 78, 0xFF9FA8B0, 0xFF9CC4DA, 0xFFFFE9A8, 0.2f, 50); shop(b, 1366, 100, "LIVRARIA CULTURAL", 0xFF9FA8B0, 0xFF00838F, 0xFF004D57);
            tree(b, 1140, FLOOR_TOP, 0.95f, 0xFF4B9A4E, 6);
        });
        // telão do prédio em pirâmide
        float bx = tile(cam * 0.52f, 1500, 1030);
        if (bx > -120 && bx < 920) { int k = (int) (time * 0.5f) % 3; r(c, 0xFF11161C, bx - 34, 148, bx + 34, 192); r(c, k == 0 ? 0xFFB71C1C : k == 1 ? 0xFF1565C0 : 0xFFEF6C00, bx - 31, 151, bx + 31, 189); txt(c, k == 0 ? "AO VIVO" : k == 1 ? "28°C" : "TRÂNSITO", bx, 170, 11, 0xFFFFFFFF); txt(c, k == 0 ? "AVENIDA PARADA" : k == 1 ? "SÃO PAULO" : "412 km parados", bx, 182, 6.4f, 0xFFFFF3C0); }
        layer(c, 5, cam * 0.8f, 1300, 185, FLOOR_TOP + 1, 0, (b, w) -> {
            car(b, 30, FLOOR_TOP, 0xFFF2F2F2, 0); car(b, 122, FLOOR_TOP, 0xFF263238, 1); car(b, 330, FLOOR_TOP, 0xFFC62828, 2); car(b, 560, FLOOR_TOP, 0xFFFBC02D, 0); car(b, 700, FLOOR_TOP, 0xFF1565C0, 1);
            car(b, 960, FLOOR_TOP, 0xFF8D9BA4, 0); car(b, 1050, FLOOR_TOP, 0xFF6A1B9A, 1); car(b, 1190, FLOOR_TOP, 0xFF2E7D32, 0);
        });
        crowd(c, cam * 0.88f, time, 0, 0);
    }

    /** posição na tela de um ponto x de uma camada repetida a cada w (o mais próximo do centro). */
    private static float tile(float scroll, float w, float x) { float v = x - (((scroll % w) + w) % w); if (v < -200) v += w; return v; }

    private static final String[][] PLACAS = {{"FORA!", "GREVE JÁ", "NÃO PASSARÃO", "ELE NÃO", "LUTA", "+ PÃO"}, {"FIQUE EM CASA", "USE MÁSCARA", "2 METROS!", "LOCKDOWN", "GEL JÁ", "#MEDO"},
            {"GREVE GERAL", "ABAIXO A PROVA", "+ BOLSA", "OCUPA UFB", "DCE LIVRE", "CIRANDA 18h"}, {"FORA!", "OCUPA", "JUSTIÇA", "LUTA", "NÃO!", "RESISTE"}};

    /** multidão em duas fileiras que pulam fora de compasso, com cartazes e bandeiras. */
    private static void crowd(Canvas c, float scroll, float time, int set, int sil) {
        float j0 = Draw.q == 0 ? 0 : -Math.abs(sn(time * 4.2f)) * 3.2f, j1 = Draw.q == 0 ? 0 : -Math.abs(sn(time * 4.2f + 1.3f)) * 3.6f;
        layer(c, 8, scroll * 0.96f, 1000, 160, FLOOR_TOP + 5, j0, (b, w) -> {
            for (int i = 0; i < 17; i++) { float x = 14 + i * 59 + hs(i) * 26; if (hs(i * 3 + set) > 0.3f) fan(b, x, FLOOR_TOP + 1, 0.82f, i + set * 31, sil == 0 ? 0 : Draw.shade(sil, 0.1f), i % 3); if (i % 5 == 2) placard(b, x + 9, FLOOR_TOP - 6, 46, 16, PLACAS[set][i % 6], 0xFFF7F3E8, 0xFFB71C1C, (hs(i) - 0.5f) * 4); }
        });
        if (Draw.q >= 1) for (int i = 0; i < 3; i++) { float fx = tile(scroll, 1000, 160 + i * 330); if (fx > -60 && fx < 860) flag(c, fx, 172 + j1, FLOOR_TOP - 4, 40, 25, set == 3 ? 0 : 0, time + i); }
        layer(c, 9, scroll, 1000, 160, FLOOR_TOP + 5, j1, (b, w) -> {
            for (int i = 0; i < 12; i++) { float x = 30 + i * 84 + hs(i + 9) * 36; if (hs(i * 7 + set) > 0.34f) fan(b, x, FLOOR_TOP + 4, 0.95f, i + 50 + set * 17, sil, (i + 1) % 3); if (i % 4 == 1) placard(b, x + 11, FLOOR_TOP - 6, 50, 18, PLACAS[set][(i + 3) % 6], i % 8 == 1 ? 0xFFC62828 : 0xFFFFF59D, i % 8 == 1 ? 0xFFFFFFFF : 0xFF222222, (hs(i) - 0.5f) * 5); }
        });
    }

    // ---------------------------------------------------------------- 2. Quarentena
    private static void quarentena(Canvas c, float cam, float time) {
        sky(c, 0xFF7F93A4, 0xFFA9BAC6, 0xFFD5DEE2);
        clouds(c, cam, time, 1, 0xB9C5CE, 0x8896A2, 230, 40);
        layer(c, 2, cam * 0.1f, 900, 50, FLOOR_TOP, 0, (b, w) -> { for (int i = 0; i < 16; i++) tower(b, i * 56, 50, 70 + hs(i * 4.1f) * 80, 0xFF9AABB8, 0xFFB4C5D0, 0xFFF2F6F8, 0.3f, i + 90); ga(b, 0xD5DEE2, 40, 190, 0, 110, w, FLOOR_TOP); });
        layer(c, 3, cam * 0.45f, 1400, 60, FLOOR_TOP, 0, (b, w) -> {
            // hospital de campanha
            gv(b, 60, 104, 470, FLOOR_TOP, 0xFFF0F4F5, 0xFFC3D0D6); r(b, 0x30000020, 400, 104, 470, FLOOR_TOP); r(b, 0xFF8FA3AE, 54, 98, 476, 106);
            for (int y = 0; y < 5; y++) for (int i = 0; i < 13; i++) { if (y < 2 && i > 3 && i < 8) continue; r(b, hs(i * 3 + y) > 0.6f ? 0xFFFFF4C4 : 0xFF7C9AAB, 74 + i * 30, 116 + y * 26, 92 + i * 30, 131 + y * 26); r(b, 0x50FFFFFF, 74 + i * 30, 116 + y * 26, 79 + i * 30, 131 + y * 26); }
            r(b, 0xFFFFFFFF, 196, 110, 312, 158); r(b, 0xFFD32F2F, 206, 126, 236, 136); r(b, 0xFFD32F2F, 216, 116, 226, 146); txt(b, "HOSPITAL", 274, 138, 13, 0xFFB71C1C);
            r(b, 0xFF37525F, 214, 214, 300, FLOOR_TOP); r(b, 0xFF9CC2D2, 218, 218, 255, FLOOR_TOP); r(b, 0xFF9CC2D2, 259, 218, 296, FLOOR_TOP); r(b, 0xFFD32F2F, 206, 203, 308, 214); txt(b, "EMERGÊNCIA", 257, 212, 8, 0xFFFFFFFF);
            // tendas de testagem
            for (int i = 0; i < 3; i++) { float x = 520 + i * 118; pl(b, 0xFFF7FAFA, x, 212, x + 52, 176, x + 104, 212); pl(b, 0xFFD2DEE3, x + 52, 176, x + 104, 212, x + 74, 212); r(b, 0xFFE4ECEF, x + 4, 212, x + 100, 222); r(b, 0xFF26A69A, x + 4, 218, x + 100, 222); r(b, 0xFF90A4AE, x + 6, 212, x + 9, FLOOR_TOP); r(b, 0xFF90A4AE, x + 95, 212, x + 98, FLOOR_TOP); gv(b, x + 9, 222, x + 95, FLOOR_TOP, 0xFF5B7380, 0xFF94A9B3); txt(b, i == 1 ? "TESTE" : "VACINA", x + 52, 210, 9, 0xFF00796B); fan(b, x + 34, FLOOR_TOP, 0.75f, i + 5, 0xFFF3F7F8, 0); fan(b, x + 70, FLOOR_TOP, 0.75f, i + 9, 0, 1); }
            // comércio fechado
            tower(b, 890, 130, 150, 0xFF8E9AA2, 0xFFA7BCC7, 0xFFF2F6F8, 0.2f, 71);
            for (int s = 0; s < 3; s++) { float x = 892 + s * 150; gv(b, x, 178, x + 142, FLOOR_TOP, 0xFFA5ADB1, 0xFF7F898E); r(b, 0xFF55636B, x + 6, 184, x + 136, 200); txt(b, s == 0 ? "BAR DO ZÉ" : s == 1 ? "BARBEARIA" : "PADARIA", x + 71, 196, 10, 0xFFE8EDEF); for (int k = 0; k < 11; k++) r(b, (k & 1) == 0 ? 0xFF8A949A : 0xFFB2BBC0, x + 10, 205 + k * 4.6f, x + 132, 209.6f + k * 4.6f); pl(b, 0xFFFFF59D, x + 42, 218, x + 102, 214, x + 104, 238, x + 44, 242); txt(b, "FECHADO", x + 73, 231, 10, 0xFFB71C1C); }
            tower(b, 1070, 120, 176, 0xFF7B8B96, 0xFFA7BCC7, 0xFFF2F6F8, 0.25f, 74);
            for (int s = 0; s < 3; s++) { float x = 892 + s * 150; if (s == 1) { gv(b, x, 178, x + 142, FLOOR_TOP, 0xFFA5ADB1, 0xFF7F898E); r(b, 0xFF55636B, x + 6, 184, x + 136, 200); txt(b, "BARBEARIA", x + 71, 196, 10, 0xFFE8EDEF); for (int k = 0; k < 11; k++) r(b, (k & 1) == 0 ? 0xFF8A949A : 0xFFB2BBC0, x + 10, 205 + k * 4.6f, x + 132, 209.6f + k * 4.6f); } }
            r(b, 0xFF263238, 0, 60, 3, 60); // (borda)
            // painel de aviso
            r(b, 0xFF455A64, 846, 150, 850, FLOOR_TOP); r(b, 0xFF1C262B, 806, 118, 890, 164); txt(b, "MANTENHA", 848, 136, 11, 0xFFFFA000); txt(b, "2 METROS", 848, 152, 11, 0xFFFFA000);
            ga(b, 0xD5DEE2, 0, 60, 0, 190, w, FLOOR_TOP);
        });
        // ambulância com giroflex
        layer(c, 4, cam * 0.82f, 1200, 190, FLOOR_TOP + 1, 0, (b, w) -> {
            for (int i = 0; i < 2; i++) { float x = 120 + i * 640; rr(b, 0xFFF6F8F8, x, FLOOR_TOP - 48, x + 108, FLOOR_TOP - 6, 5); pl(b, 0xFFF6F8F8, x + 104, FLOOR_TOP - 40, x + 118, FLOOR_TOP - 38, x + 132, FLOOR_TOP - 22, x + 132, FLOOR_TOP - 6, x + 100, FLOOR_TOP - 6); r(b, 0xFFE53935, x, FLOOR_TOP - 26, x + 132, FLOOR_TOP - 20); pl(b, 0xFF31444F, x + 108, FLOOR_TOP - 36, x + 116, FLOOR_TOP - 34, x + 126, FLOOR_TOP - 23, x + 108, FLOOR_TOP - 23); r(b, 0xFF31444F, x + 70, FLOOR_TOP - 42, x + 96, FLOOR_TOP - 29); txt(b, "AMBULÂNCIA", x + 36, FLOOR_TOP - 31, 8, 0xFFD32F2F); for (int k = 0; k < 2; k++) { Draw.circle(b, 0xFF141414, x + 24 + k * 82, FLOOR_TOP - 5, 7); Draw.circle(b, 0xFF9AA3AA, x + 24 + k * 82, FLOOR_TOP - 5, 3.4f); } }
            car(b, 420, FLOOR_TOP, 0xFF607D8B, 0); car(b, 1010, FLOOR_TOP, 0xFFB0BEC5, 1);
        });
        for (int i = 0; i < 2; i++) { float ax = tile(cam * 0.82f, 1200, 182 + i * 640); if (ax < -40 || ax > 840) continue; boolean on = ((int) (time * 6) & 1) == 0; Draw.puff(c, on ? 0xB0FF2020 : 0xB02050FF, ax, FLOOR_TOP - 51, 26); r(c, on ? 0xFFFF5050 : 0xFF5080FF, ax - 8, FLOOR_TOP - 53, ax + 8, FLOOR_TOP - 48); }
        layer(c, 5, cam * 0.92f, 360, 205, FLOOR_TOP + 1, 0, (b, w) -> { // cavaletes e fita zebrada
            for (int i = 0; i < 2; i++) { float x = i * 180; r(b, 0xFF37474F, x + 10, 212, x + 13, FLOOR_TOP); for (int s = 0; s < 12; s++) pl(b, (s & 1) == 0 ? 0xFFFFD600 : 0xFF212121, x + 13 + s * 14.75f, 217 + sn(s * 0.26f) * 5, x + 28 + s * 14.75f, 217 + sn((s + 1) * 0.26f) * 5, x + 25 + s * 14.75f, 224 + sn((s + 1) * 0.26f) * 5, x + 10 + s * 14.75f, 224 + sn(s * 0.26f) * 5); }
        });
    }

    // ---------------------------------------------------------------- 3. Campus
    private static void campus(Canvas c, float cam, float time) {
        sky(c, 0xFF3D94DE, 0xFF93CDF2, 0xFFE9F6E4);
        sun(c, 150, 88, 18, 0xFFFFFBE0, 0xFFF0A0);
        clouds(c, cam, time, 1, 0xFFFFFF, 0xCADCEA, 225, 56);
        layer(c, 2, cam * 0.12f, 1000, 130, FLOOR_TOP, 0, (b, w) -> {
            for (int k = 0; k < 3; k++) for (int x = -20; x < 1020; x += 6) { float y = 176 + k * 20 + sn(x * 0.0126f * (k + 1)) * 13 + sn(x * 0.00628f + k * 2) * 11; r(b, k == 0 ? 0xFF9CC7BE : k == 1 ? 0xFF80B791 : 0xFF66A56C, x, y, x + 7, FLOOR_TOP); }
            for (int i = 0; i < 40; i++) Draw.circle(b, Draw.mix(0xFF4E8F56, 0xFF7DB46A, hs(i)), i * 25 + 6, 236 + hs(i * 3) * 12, 9 + hs(i + 4) * 8);
        });
        birds(c, time, 104, 0x99405468);
        layer(c, 3, cam * 0.5f, 1500, 56, FLOOR_TOP, 0, (b, w) -> {
            // prédio histórico com escadaria e relógio
            gv(b, 90, 146, 710, FLOOR_TOP, 0xFFF2E3BF, 0xFFD2BB8C); r(b, 0xFFB89F6D, 84, 142, 716, 149); r(b, 0xFFFFF4D8, 84, 139, 716, 142);
            for (int i = 0; i < 6; i++) for (int y = 0; y < 2; y++) for (int s = 0; s < 2; s++) { float x = (s == 0 ? 106 : 526) + i * 30; if (i > 5) continue; r(b, 0xFFFFF6E0, x - 2, 158 + y * 46, x + 18, 190 + y * 46); gv(b, x, 160 + y * 46, x + 16, 188 + y * 46, 0xFF4F6E86, 0xFFA4C6D6); r(b, 0xFFFFF6E0, x + 7.4f, 160 + y * 46, x + 8.6f, 188 + y * 46); r(b, 0xFFFFF6E0, x, 173 + y * 46, x + 16, 174 + y * 46); }
            pl(b, 0xFFE6D3A6, 276, 122, 400, 76, 524, 122); pl(b, 0xFFF8EBC8, 300, 118, 400, 82, 500, 118); r(b, 0xFFE6D3A6, 276, 122, 524, 140); r(b, 0xFFFFF8E4, 276, 122, 524, 124); txt(b, "UNIVERSIDADE FEDERAL DO BALACOBACO", 400, 135, 9, 0xFF6D4C2E);
            Draw.circle(b, 0xFF6D4C2E, 400, 104, 11); Draw.circle(b, 0xFFFFFDF2, 400, 104, 9.4f); Draw.line(b, 0xFF222222, 400, 104, 400, 97, 1.4f); Draw.line(b, 0xFF222222, 400, 104, 405, 107, 1.4f);
            r(b, 0xFF8C7547, 284, 140, 516, 240); for (int i = 0; i < 3; i++) { gv(b, 322 + i * 58, 166, 356 + i * 58, 240, 0xFF4A3524, 0xFF7A5A3A); Draw.circle(b, 0xFF9CC0CE, 339 + i * 58, 166, 17); r(b, 0xFF4A3524, 322 + i * 58, 166, 356 + i * 58, 170); }
            for (int i = 0; i < 6; i++) { float x = 284 + i * 43; gv(b, x, 146, x + 16, 240, 0xFFFFFDF3, 0xFFE2D4AE); r(b, 0x30604820, x + 11, 146, x + 16, 240); r(b, 0xFFFFF4D6, x - 3, 140, x + 19, 146); r(b, 0xFFEBDDB6, x - 3, 236, x + 19, 241); }
            for (int i = 0; i < 4; i++) r(b, Draw.shade(0xFFE6D8B2, -0.07f * i), 270 - i * 8, 240 + i * 4, 530 + i * 8, 244 + i * 4);
            r(b, 0xFFC62828, 120, 192, 282, 206); txt(b, "GREVE POR TEMPO INDETERMINADO", 201, 202, 7.6f, 0xFFFFFFFF); r(b, 0xFF1A1A1A, 530, 192, 690, 206); txt(b, "ASSEMBLEIA: HOJE, AMANHÃ E DEPOIS", 610, 202, 7.4f, 0xFFFFEB3B);
            // bloco moderno de tijolo com mural
            gv(b, 860, 120, 1240, FLOOR_TOP, 0xFFB56A4C, 0xFF8E4B34); for (int y = 0; y < 34; y++) r(b, 0x18000000, 860, 122 + y * 4, 1240, 123 + y * 4); r(b, 0xFFE9E4DA, 854, 114, 1246, 122);
            for (int y = 0; y < 3; y++) { r(b, 0xFFE9E4DA, 860, 134 + y * 40, 1040, 160 + y * 40); for (int i = 0; i < 8; i++) { gv(b, 864 + i * 22, 137 + y * 40, 883 + i * 22, 157 + y * 40, 0xFF3F5C70, 0xFF98BBCB); } }
            r(b, 0xFFF6D36B, 1060, 134, 1226, 244); Draw.circle(b, 0xFFE4572E, 1108, 190, 34); Draw.circle(b, 0xFF17BEBB, 1176, 182, 26); pl(b, 0xFF2E282A, 1100, 244, 1142, 166, 1184, 244); txt(b, "PENSE", 1143, 156, 19, 0xFF2E282A); txt(b, "(se der tempo)", 1143, 234, 9, 0xFFFFFFFF);
            for (int i = 0; i < 26; i++) Draw.circle(b, Draw.mix(0xFF2F7A3B, 0xFF6DB656, hs(i * 3)), 846 + hs(i) * 26, 128 + i * 5, 7); // hera
            // xerox e cantina
            shop(b, 1290, 120, "XEROX 10 CENTAVOS", 0xFFDAD2BE, 0xFF1976D2, 0xFF37474F);
            tree(b, 760, FLOOR_TOP, 1.35f, 0xFF4FA34E, 11); tree(b, 812, FLOOR_TOP, 1f, 0xFF66B257, 12); tree(b, 1268, FLOOR_TOP, 1.25f, 0xFF469A48, 13); tree(b, 1452, FLOOR_TOP, 1.4f, 0xFF58AA50, 14); tree(b, 40, FLOOR_TOP, 1.2f, 0xFF4B9E4B, 15);
        });
        layer(c, 4, cam * 0.8f, 900, 215, FLOOR_TOP + 1, 0, (b, w) -> { // cerca viva florida
            for (int i = 0; i < 100; i++) Draw.circle(b, Draw.mix(0xFF2F7D36, 0xFF5FAE50, hs(i * 3.3f)), i * 9 + 4, 250 - hs(i * 5) * 7, 8 + hs(i) * 3);
            for (int i = 0; i < 70; i++) Draw.circle(b, (i % 3) == 0 ? 0xFFFF6F91 : (i % 3) == 1 ? 0xFFFFE066 : 0xFFFFFFFF, hs(i * 7) * 900, 243 + hs(i * 9) * 10, 1.7f);
        });
        crowd(c, cam * 0.86f, time, 2, 0);
    }

    // ---------------------------------------------------------------- 3b. Portão ao entardecer
    private static void portao(Canvas c, float cam, float time) {
        sky(c, 0xFF2B1B57, 0xFFC4506A, 0xFFFFC26B);
        sun(c, 520, 196, 40, 0xFFFFF0B0, 0xFFB050);
        clouds(c, cam, time, 1, 0xFF9A72, 0x7A3A6A, 190, 74);
        layer(c, 2, cam * 0.12f, 900, 60, FLOOR_TOP, 0, (b, w) -> { for (int i = 0; i < 16; i++) tower(b, i * 57, 51, 54 + hs(i * 4.7f) * 76, 0xFF6A3A62, 0xFF87486A, 0xFFFFD980, 0.4f, i + 120); antenna(b, 420, 150, 80, 0xFF4A2850); ga(b, 0xFF9A5A, 0, 150, 0, 150, w, FLOOR_TOP); });
        birds(c, time, 96, 0xCC2A1430);
        layer(c, 3, cam * 0.55f, 1000, 70, FLOOR_TOP, 0, (b, w) -> {
            int st = 0xFF6E5562, dk = 0xFF2C1A30;
            for (int s = 0; s < 2; s++) { float x = s == 0 ? 210 : 590; gv(b, x, 118, x + 58, FLOOR_TOP, Draw.shade(st, 0.22f), Draw.shade(st, -0.3f)); for (int y = 0; y < 9; y++) r(b, 0x28000000, x, 126 + y * 15, x + 58, 127.4f + y * 15); r(b, 0x60FFB070, s == 0 ? x + 54 : x, 118, s == 0 ? x + 58 : x + 4, FLOOR_TOP); r(b, Draw.shade(st, 0.1f), x - 6, 110, x + 64, 119); pl(b, Draw.shade(st, -0.1f), x + 2, 110, x + 29, 92, x + 56, 110); }
            for (int i = 0; i <= 24; i++) { float a = (float) (Math.PI * i / 24), px = 429 - (float) Math.cos(a) * 170, py = 122 - sn(a) * 32; Draw.circle(b, dk, px, py, 2.4f); if (i % 2 == 0) Draw.line(b, dk, px, py, px, 134, 1.4f); }
            r(b, dk, 268, 130, 590, 152); txt(b, "UNIVERSIDADE FEDERAL", 429, 147, 15, 0xFFFFD08A);
            for (int i = 0; i < 27; i++) { float x = 274 + i * 12; r(b, dk, x, 156, x + 2.4f, FLOOR_TOP); pl(b, dk, x - 1.4f, 158, x + 1.2f, 150, x + 3.8f, 158); } r(b, dk, 268, 172, 590, 175); r(b, dk, 268, 232, 590, 235);
            for (int s = 0; s < 2; s++) for (int i = 0; i < 9; i++) { float x = (s == 0 ? -140 : 656) + i * 39; gv(b, x, 196, x + 39, FLOOR_TOP, Draw.shade(st, -0.05f), Draw.shade(st, -0.45f)); r(b, 0x30000000, x, 196, x + 1.4f, FLOOR_TOP); r(b, dk, x + 18, 170, x + 20, 196); r(b, Draw.shade(st, 0.15f), x, 192, x + 39, 197); }
            for (int s = 0; s < 2; s++) { float x = s == 0 ? -140 : 656; r(b, dk, x, 176, x + 351, 178); }
            txt(b, "OCUPA TUDO", 760, 236, 22, 0xB0E53935); txt(b, "FORA TODOS", 70, 234, 20, 0xA0FFFFFF);
            tree(b, 150, 236, 1.3f, 0xFF3D2A3A, 21); tree(b, 930, 240, 1.4f, 0xFF442C3C, 22);
        });
        layer(c, 4, cam * 0.8f, 1100, 190, FLOOR_TOP + 1, 0, (b, w) -> { car(b, 300, FLOOR_TOP, 0xFF37474F, 1); txt(b, "POLÍCIA", 336, FLOOR_TOP - 7, 7, 0xFFFFFFFF); car(b, 850, FLOOR_TOP, 0xFF4A2A3A, 0); });
        float ax = tile(cam * 0.8f, 1100, 336); if (ax > -40 && ax < 840) { boolean on = ((int) (time * 6) & 1) == 0; Draw.puff(c, on ? 0xC0FF2020 : 0xC02050FF, ax, FLOOR_TOP - 35, 34); r(c, on ? 0xFFFF5050 : 0xFF5080FF, ax - 9, FLOOR_TOP - 37, ax + 9, FLOOR_TOP - 32); }
        crowd(c, cam * 0.88f, time, 3, 0xFF1C1022);
        if (Draw.q >= 1) for (int i = 0; i < 4; i++) { float fx = tile(cam * 0.88f, 1000, 90 + i * 250); if (fx > -40 && fx < 840) { r(c, 0xFF1C1022, fx - 1, 204, fx + 1, FLOOR_TOP); Draw.puff(c, 0x90FF8030, fx, 198, 24); fire(c, fx, 206, 17, 5, time, i * 1.3f); } }
    }

    // ---------------------------------------------------------------- 4.1 Novela
    /** estrutura do teto do estúdio: treliça com refletores. */
    private static void truss(Canvas b, float w, float y, int col) {
        r(b, col, 0, y, w, y + 2.4f); r(b, col, 0, y + 17, w, y + 19.4f);
        for (float x = 0; x < w; x += 20) { Draw.line(b, col, x, y + 1, x + 10, y + 18, 1.4f); Draw.line(b, col, x + 10, y + 18, x + 20, y + 1, 1.4f); }
        for (float x = 50; x < w; x += 100) { r(b, 0xFF15181C, x - 1, y + 19, x + 1, y + 25); pl(b, 0xFF23282E, x - 9, y + 25, x + 9, y + 25, x + 13, y + 40, x - 13, y + 40); r(b, 0xFFFFF6D0, x - 12, y + 39, x + 12, y + 42); }
    }

    private static void novela(Canvas c, float cam, float time) {
        layer(c, 0, 0, 800, 0, FLOOR_TOP, 0, (b, w) -> gv(b, 0, 0, w, FLOOR_TOP, 0xFF14121C, 0xFF3A3040));
        layer(c, 2, cam * 0.45f, 1400, 60, FLOOR_TOP, 0, (b, w) -> {
            // mansão cenográfica
            gv(b, 20, 84, 900, FLOOR_TOP, 0xFFFBEFD6, 0xFFDDBF8F); r(b, 0xFFC9A66B, 20, 84, 900, 92); r(b, 0xFFFFF9EA, 20, 92, 900, 95);
            for (int i = 0; i < 22; i++) r(b, 0x14A07030, 40 + i * 40, 96, 41 + i * 40, 214);
            gv(b, 20, 214, 900, FLOOR_TOP, 0xFFFFFAF0, 0xFFE6D3B4); r(b, 0xFFC9A66B, 20, 212, 900, 215);
            for (int i = 0; i < 4; i++) { // janelões com cortina de veludo e pôr do sol pintado
                float x = 60 + i * 230; r(b, 0xFFB8904F, x - 6, 104, x + 96, 210); gv(b, x, 110, x + 90, 208, 0xFF6C4E9A, 0xFFFFA65A); Draw.circle(b, 0xFFFFE7A0, x + 46, 176, 12); pl(b, 0xFF4A3A62, x, 208, x, 188, x + 30, 178, x + 58, 192, x + 90, 182, x + 90, 208); r(b, 0xFFF7E9C8, x + 44, 110, x + 46.5f, 208); r(b, 0xFFF7E9C8, x, 150, x + 90, 152);
                for (int k = 0; k < 5; k++) { int cu = (k & 1) == 0 ? 0xFFB01E2A : 0xFF8A121E; pl(b, cu, x - 8 + k * 6, 102, x - 2 + k * 6, 102, x - 6 + k * 3.4f, 214, x - 10 + k * 3.2f, 214); pl(b, cu, x + 98 - k * 6, 102, x + 92 - k * 6, 102, x + 96 - k * 3.4f, 214, x + 100 - k * 3.2f, 214); }
                pl(b, 0xFFC42A38, x - 10, 98, x + 100, 98, x + 100, 110, x + 72, 118, x + 45, 109, x + 18, 118, x - 10, 110); r(b, 0xFFE0B050, x - 12, 96, x + 102, 99);
            }
            for (int i = 0; i < 3; i++) { float x = 176 + i * 230; r(b, 0xFFB8862E, x - 2, 116, x + 42, 168); r(b, 0xFF2E3A2E, x + 2, 120, x + 38, 164); Draw.circle(b, Data.SK1, x + 20, 138, 8); pl(b, i == 1 ? 0xFF8E1B4A : 0xFF20304A, x + 6, 164, x + 12, 148, x + 28, 148, x + 34, 164); r(b, 0xFF3A2418, x + 12, 128, x + 28, 133); }
            // escadaria
            for (int i = 0; i < 12; i++) { gv(b, 960 + i * 14, 244 - i * 11, 1180, 256 - i * 11, 0xFFFFFFFF, 0xFFD8C6A6); r(b, 0xFFB01E2A, 990 + i * 14, 244 - i * 11, 1150, 248 - i * 11); }
            gv(b, 900, 84, 960, FLOOR_TOP, 0xFFFBEFD6, 0xFFDDBF8F); for (int i = 0; i < 12; i++) r(b, 0xFFB8862E, 962 + i * 14, 214 - i * 11, 964 + i * 14, 244 - i * 11); Draw.line(b, 0xFF7A4A1E, 958, 216, 1130, 82, 4);
            // fundo do set: chapas de madeira escoradas (dá para ver que é cenário)
            for (int i = 0; i < 2; i++) { float x = 1210 + i * 92; gv(b, x, 96, x + 84, FLOOR_TOP, 0xFFB98C58, 0xFF8C6438); r(b, 0xFF6B4A28, x, 96, x + 5, FLOOR_TOP); r(b, 0xFF6B4A28, x + 79, 96, x + 84, FLOOR_TOP); r(b, 0xFF6B4A28, x, 160, x + 84, 165); Draw.line(b, 0xFF6B4A28, x + 5, 165, x + 79, 250, 4); txt(b, i == 0 ? "CENA 47" : "NÃO PISE", x + 42, 134, 11, 0xFF3A2614); }
            ga(b, 0x140C10, 130, 0, 0, 60, w, 130);
        });
        for (int i = 0; i < 2; i++) { // lustres de cristal
            float x = tile(cam * 0.45f, 1400, 290 + i * 460); if (x < -60 || x > 860) continue;
            float s = sn(time * 0.9f + i) * 2; Draw.line(c, 0xFFB8862E, x, 40, x + s, 92, 1.6f); Draw.puff(c, 0x70FFE9A0, x + s, 104, 62); pl(c, 0xFFD9A93A, x + s - 30, 100, x + s + 30, 100, x + s + 18, 108, x + s - 18, 108);
            for (int k = -3; k <= 3; k++) { r(c, 0xFFFFFFFF, x + s + k * 9 - 1, 90, x + s + k * 9 + 1, 100); Draw.puff(c, 0xE0FFF0B0, x + s + k * 9, 88, 5 + sn(time * 6 + k) * 0.6f); Draw.circle(c, 0xC0E6F6FF, x + s + k * 8, 113 + (k & 1) * 4, 2); }
        }
        layer(c, 3, cam * 0.62f, 800, 30, 110, 0, (b, w) -> truss(b, w, 54, 0xFF59616B));
        studioSign(c, tile(cam * 0.62f, 1200, 420), time, "GRAVANDO");
    }

    private static void studioSign(Canvas c, float x, float time, String s) {
        if (x < -80 || x > 880) return;
        boolean on = ((int) (time * 1.6f) & 1) == 0;
        rr(c, 0xFF101216, x - 44, 98, x + 44, 118, 4); if (on) Draw.puff(c, 0x80FF2020, x, 108, 56);
        rr(c, on ? 0xFFE5201C : 0xFF5A1512, x - 41, 101, x + 41, 115, 3); txt(c, s, x, 112, 10, on ? 0xFFFFFFFF : 0xFFB08080);
    }

    // ---------------------------------------------------------------- 4.2 Palco
    private static void palco(Canvas c, float cam, float time) {
        layer(c, 0, 0, 800, 0, FLOOR_TOP, 0, (b, w) -> gv(b, 0, 0, w, FLOOR_TOP, 0xFF07030F, 0xFF3A1470));
        float o = tile(cam * 0.3f, 1100, 550);
        // telão: raios girando atrás do letreiro
        float cy = 138, R = 330;
        for (int i = 0; i < 16; i += 2) { double a0 = i * Math.PI / 8 + time * 0.25f, a1 = a0 + Math.PI / 8; pl(c, (i & 2) == 0 ? 0x50FF2D8A : 0x5030B0FF, o, cy, o + (float) Math.cos(a0) * R * 1.6f, cy + (float) Math.sin(a0) * R, o + (float) Math.cos(a1) * R * 1.6f, cy + (float) Math.sin(a1) * R); }
        // equalizador de LED
        int n = Draw.q == 0 ? 16 : 40; float ew = 800f / n; int[] k = {0xFFFF2D8A, 0xFFB14CFF, 0xFF3D7BFF, 0xFF1FD6E0, 0xFFFFC23D};
        float eo = (cam * 0.3f) % ew;
        for (int i = 0; i <= n; i++) {
            float x = i * ew - eo; int id = (int) Math.floor((cam * 0.3f) / ew) + i;
            float h = 18 + 74 * Math.abs(sn(time * (2.2f + hs(id) * 2.4f) + id)) * (0.5f + 0.5f * hs(id + 5));
            r(c, al(k[((id % 5) + 5) % 5], 200), x + 1.5f, 232 - h, x + ew - 1.5f, 232); r(c, 0xD0FFFFFF, x + 1.5f, 228 - h, x + ew - 1.5f, 230 - h);
        }
        layer(c, 2, cam * 0.3f, 1100, 40, FLOOR_TOP, 0, (b, w) -> {
            for (int y = 0; y < 48; y++) r(b, 0x30000000, 0, 44 + y * 4, w, 45.4f + y * 4); // trama do LED
            // letreiro com lâmpadas
            rr(b, 0xFF5A0E3C, 390, 78, 710, 160, 14); rr(b, 0xFFFFC23D, 394, 82, 706, 156, 12); rr(b, 0xFFC2185B, 399, 87, 701, 151, 9); txt(b, "DOMINGÃO", 550, 124, 44, 0xFFFFFFFF); txt(b, "DO BALACOBACO", 550, 143, 15, 0xFFFFE27A);
            for (int s = 0; s < 2; s++) { float x = s == 0 ? 60 : 860; rr(b, 0xFF120826, x, 92, x + 180, 178, 8); gv(b, x + 5, 97, x + 175, 173, 0xFF5B2BD0, 0xFFFF4FA0); Draw.circle(b, 0xFFFFD24A, x + 90, 128, 20); txt(b, s == 0 ? "♪ ♫" : "SHOW", x + 90, 136, 20, 0xFF5A0E3C); txt(b, "PLATEIA, PALMAS!", x + 90, 165, 11, 0xFFFFFFFF); }
        });
        if (Draw.q >= 1) for (int i = 0; i < 26; i++) { float u = i / 26f * 4, x, y; if (u < 1) { x = -156 + 312 * u; y = 80; } else if (u < 2) { x = 156; y = 80 + 78 * (u - 1); } else if (u < 3) { x = 156 - 312 * (u - 2); y = 158; } else { x = -156; y = 158 - 78 * (u - 3); } boolean on = ((i + (int) (time * 6)) % 3) != 0; if (on) Draw.puff(c, 0xE0FFF2B0, o + x, y, 6); else Draw.circle(c, 0xFF8A6A20, o + x, y, 2); }
        // globo espelhado
        float gx = tile(cam * 0.3f, 1100, 300); if (gx > -60 && gx < 860) { Draw.line(c, 0xFF9090A0, gx, 30, gx, 76, 1.2f); Draw.puff(c, 0x70FFFFFF, gx, 92, 46); Draw.circle(c, 0xFF8E95B8, gx, 92, 17); for (int i = 0; i < 26; i++) { float a = hs(i) * 6.28f + time * 0.8f, yy = (hs(i + 7) * 2 - 1) * 14, rx = (float) Math.sqrt(17 * 17 - yy * yy) * (float) Math.cos(a); if (sn(a) > 0) r(c, (i % 3) == 0 ? 0xFFFFFFFF : k[i % 5], gx + rx - 1.6f, 92 + yy - 1.6f, gx + rx + 1.6f, 92 + yy + 1.6f); } }
        // canhões de luz
        for (int i = 0; i < 5; i++) { float a = sn(time * 0.8f + i * 1.7f) * 130, bx = 60 + i * 170; pl(c, al(k[i], 46), bx - 6, 40, bx + 6, 40, bx + a + 62, FLOOR_TOP, bx + a - 62, FLOOR_TOP); pl(c, al(0xFFFFFF, 26), bx - 3, 40, bx + 3, 40, bx + a + 22, FLOOR_TOP, bx + a - 22, FLOOR_TOP); }
        layer(c, 3, cam * 0.6f, 800, 20, 100, 0, (b, w) -> truss(b, w, 40, 0xFF4A4460));
        // plateia de costas
        float j0 = -Math.abs(sn(time * 5)) * 4, j1 = -Math.abs(sn(time * 5 + 1.5f)) * 4;
        layer(c, 4, cam * 0.7f, 900, 180, FLOOR_TOP + 6, j0, (b, w) -> { for (int i = 0; i < 24; i++) fan(b, i * 37.5f + hs(i) * 10, FLOOR_TOP + 4, 0.86f, i, 0xFF26104A, i % 3); });
        layer(c, 5, cam * 0.8f, 900, 180, FLOOR_TOP + 6, j1, (b, w) -> { for (int i = 0; i < 20; i++) { float x = i * 45 + hs(i + 3) * 14; fan(b, x, FLOOR_TOP + 6, 1f, i + 9, 0xFF120624, (i + 1) % 3); if (i % 3 == 0) Draw.line(b, 0xFFFF6AC0, x + 12, FLOOR_TOP - 51, x + 15, FLOOR_TOP - 66, 2.4f); else if (i % 3 == 1) Draw.line(b, 0xFF60F0FF, x - 12, FLOOR_TOP - 51, x - 14, FLOOR_TOP - 66, 2.4f); } });
    }

    // ---------------------------------------------------------------- 4.3 BBB
    private static void bbb(Canvas c, float cam, float time) {
        sky(c, 0xFF1B2A6B, 0xFF7A4FB0, 0xFFFF9FA8);
        layer(c, 2, cam * 0.5f, 1500, 44, FLOOR_TOP, 0, (b, w) -> {
            // muro colorido da casa
            gv(b, 0, 96, 420, FLOOR_TOP, 0xFF12C2D6, 0xFF0B8A9E); for (int i = 0; i < 11; i++) r(b, 0x18FFFFFF, i * 40, 96, 20 + i * 40, FLOOR_TOP); r(b, 0xFFFFFFFF, 0, 92, 420, 97);
            rr(b, 0xFFF9357F, 300, 178, 404, FLOOR_TOP, 6); rr(b, 0xFF4A1030, 308, 186, 396, FLOOR_TOP, 4); txt(b, "CONFESSIONÁRIO", 352, 200, 8, 0xFFFFD0E4); r(b, 0xFFFFD54F, 384, 222, 388, 230);
            // sala com sofá, painel de almofadas e neon
            gv(b, 420, 70, 960, FLOOR_TOP, 0xFFFF5C9A, 0xFFD42A6A); r(b, 0xFFFFFFFF, 416, 66, 964, 71);
            for (int i = 0; i < 9; i++) for (int j = 0; j < 3; j++) { int q = ((i + j) & 1) == 0 ? 0xFFFFC1DA : 0xFFFF9DC2; rr(b, Draw.shade(q, -0.2f), 440 + i * 30, 112 + j * 30, 469 + i * 30, 141 + j * 30, 6); rr(b, q, 440 + i * 30, 111 + j * 30, 467 + i * 30, 138 + j * 30, 6); r(b, 0x70FFFFFF, 445 + i * 30, 114 + j * 30, 458 + i * 30, 116 + j * 30); Draw.circle(b, 0xFFB01858, 454 + i * 30, 125 + j * 30, 1.8f); }
            rr(b, 0xFF5E2BC8, 446, 214, 706, 248, 10); rr(b, 0xFF7C48E8, 452, 222, 700, 240, 6); for (int i = 0; i < 5; i++) { int q = (i % 3) == 0 ? 0xFFFFD54F : (i % 3) == 1 ? 0xFF26C6DA : 0xFFFF7043; pl(b, q, 470 + i * 46, 236, 474 + i * 46, 212, 496 + i * 46, 214, 494 + i * 46, 237); }
            // cozinha
            r(b, 0xFFFFF4E0, 730, 100, 940, FLOOR_TOP); for (int i = 0; i < 5; i++) { r(b, 0xFF26C6DA, 736 + i * 41, 108, 772 + i * 41, 146); r(b, 0xFFFFFFFF, 752 + i * 41, 138, 760 + i * 41, 140); } r(b, 0xFF455A64, 730, 206, 940, 212); r(b, 0xFFFF7043, 730, 212, 940, FLOOR_TOP); r(b, 0xFFE8EDF0, 890, 120, 936, FLOOR_TOP); r(b, 0xFFB0BEC5, 890, 176, 936, 178); r(b, 0xFF90A4AE, 896, 150, 899, 170); txt(b, "XEPA", 810, 236, 18, 0xFFFFF3E0);
            // jardim e piscina
            gv(b, 960, 130, 1500, FLOOR_TOP, 0xFF6BD08A, 0xFF2F9E5C); for (int i = 0; i < 27; i++) r(b, 0x20004020, 960 + i * 20, 130, 962 + i * 20, 212); r(b, 0xFFF9A825, 956, 126, 1500, 131);
            palm(b, 1010, FLOOR_TOP, 132, 1); palm(b, 1440, FLOOR_TOP, 146, 2); palm(b, 1470, FLOOR_TOP, 104, 3);
            r(b, 0xFFFFFFFF, 1040, 208, 1410, 214); gv(b, 1046, 214, 1404, FLOOR_TOP, 0xFF20C4E8, 0xFF0A86C0); r(b, 0xFFE8EDF0, 1350, 196, 1353, 236); r(b, 0xFFE8EDF0, 1366, 196, 1369, 236); for (int i = 0; i < 3; i++) r(b, 0xFFE8EDF0, 1350, 208 + i * 8, 1369, 210 + i * 8);
            Draw.circle(b, 0xFFFF4081, 1130, 226, 17); Draw.circle(b, 0xFF18B4DA, 1130, 224, 9); pl(b, 0xFFFFD54F, 1210, 228, 1290, 222, 1296, 232, 1216, 238);
            ga(b, 0x200030, 0, 46, 0, 190, w, FLOOR_TOP);
        });
        // olho gigante que segue a briga
        for (int i = 0; i < 2; i++) { float x = tile(cam * 0.5f, 1500, i == 0 ? 160 : 1230), y = i == 0 ? 150 : 150; if (x < -90 || x > 890) continue; float g = sn(time * 0.9f + i) * 16, bl = (time + i * 2) % 5f, op = bl < 0.16f ? Math.abs(bl - 0.08f) / 0.08f : 1f;
            Draw.puff(c, 0x50FFFFFF, x, y, 90); Draw.oval(c, 0xFF1A1040, x, y, 60, 45 * op + 3); Draw.oval(c, 0xFFFFFFFF, x, y, 56, 41 * op + 1); if (op > 0.6f) { Draw.circle(c, 0xFF3A49D6, x + g, y, 24); Draw.circle(c, 0xFF5E7BFF, x + g, y, 18); Draw.circle(c, 0xFF08060F, x + g, y, 11); Draw.circle(c, 0xFFFFFFFF, x + g - 7, y - 8, 4.6f); } }
        float nx = tile(cam * 0.5f, 1500, 575); if (nx > -160 && nx < 960) { boolean on = sn(time * 9) > -0.93f; if (on) Draw.puff(c, 0x60FFFF80, nx, 90, 100); txt(c, "BIG BOSTA BRASIL", nx, 98, 23, on ? 0xFFFFF59D : 0xFF9A7A60); }
        if (Draw.q >= 1) for (int i = 0; i < 9; i++) { float x = tile(cam * 0.5f, 1500, 1060 + i * 38); if (x > -30 && x < 820) Draw.line(c, 0xB0FFFFFF, x + sn(time * 2 + i) * 6, 222 + (i % 3) * 9, x + 20 + sn(time * 2 + i) * 6, 222 + (i % 3) * 9, 1.6f); }
        // varal de luzes
        if (Draw.q >= 1) for (int i = 0; i < 30; i++) { float x = i * 30 - (cam * 0.7f) % 30; int id = (int) Math.floor(cam * 0.7f / 30) + i; float y = 60 + 14 * Math.abs(sn(id * 0.52f)); int kk = ((id % 4) + 4) % 4; int lc = kk == 0 ? 0xFFEB3B : kk == 1 ? 0xFF4081 : kk == 2 ? 0x40E0FF : 0x9CFF57; Draw.puff(c, al(lc, 150 + 90 * sn(time * 3 + id)), x, y + 4, 8); Draw.circle(c, 0xFF000000 | lc, x, y + 4, 2.4f); Draw.line(c, 0xFF2A2040, x, y, x + 30, 60 + 14 * Math.abs(sn((id + 1) * 0.52f)), 1); }
        // câmeras de vigilância
        for (int i = 0; i < 2; i++) { float x = tile(cam * 0.5f, 1500, 424 + i * 536), a = sn(time * 0.7f + i * 2) * 9; if (x < -40 || x > 840) continue; r(c, 0xFFDDDDDD, x - 2, 72, x + 2, 84); pl(c, 0xFFF2F2F2, x - 12, 84 + a * 0.3f, x + 12, 84 - a * 0.3f, x + 12, 95 - a * 0.3f, x - 12, 95 + a * 0.3f); Draw.circle(c, 0xFF101010, x + a, 91, 4); if (((int) (time * 2) & 1) == 0) Draw.puff(c, 0xF0FF2020, x - 8, 87, 4); }
    }

    // ---------------------------------------------------------------- 4.4 Jornal
    private static final String TICK = "URGENTE: SINAL DA TORRE INSTÁVEL   •   JAIR É VISTO NA REDAÇÃO   •   DÓLAR SOBE, DESCE E FICA CONFUSO   •   PREVISÃO: PANCADAS A QUALQUER MOMENTO   •   ";

    private static void jornal(Canvas c, float cam, float time) {
        layer(c, 0, 0, 800, 0, FLOOR_TOP, 0, (b, w) -> gv(b, 0, 0, w, FLOOR_TOP, 0xFF040B1C, 0xFF1D4F96));
        layer(c, 2, cam * 0.18f, 900, 70, FLOOR_TOP, 0, (b, w) -> { for (int i = 0; i < 16; i++) tower(b, i * 57, 50, 56 + hs(i * 3.7f) * 92, 0xFF1B3A6A, 0xFF23508A, 0xFFFFE28A, 0.42f, i + 200); antenna(b, 300, 130, 58, 0xFFE05040); });
        layer(c, 3, cam * 0.45f, 1200, 40, FLOOR_TOP, 0, (b, w) -> {
            for (int i = 0; i < 12; i++) { r(b, 0xFF0D2546, i * 100, 40, 5 + i * 100, FLOOR_TOP); r(b, 0x5080C0FF, 5 + i * 100, 40, 6.2f + i * 100, FLOOR_TOP); } // caixilhos da janela panorâmica
            r(b, 0xFF0D2546, 0, 122, w, 125);
            // painel central curvo
            rr(b, 0xFF081429, 330, 70, 870, 214, 12); r(b, 0xFF3FA0FF, 338, 210, 862, 212);
            // mezanino da redação
            for (int s = 0; s < 2; s++) { float x0 = s == 0 ? 0 : 890; gv(b, x0, 196, x0 + 310, 206, 0xFF2C5C94, 0xFF173860); for (int i = 0; i < 4; i++) { float x = x0 + 16 + i * 76; r(b, 0xFF0C1C34, x, 160, x + 58, 196); gv(b, x + 3, 163, x + 55, 193, 0xFF5FD0FF, 0xFF1C6CC0); for (int q = 0; q < 4; q++) r(b, 0xB0FFFFFF, x + 7, 168 + q * 6, x + 20 + hs(i + q) * 28, 170 + q * 6); fan(b, x + 29, 240, 0.7f, i + 3, 0xFF0A1730, 0); } gv(b, x0, 224, x0 + 310, FLOOR_TOP, 0xFF22497C, 0xFF0F2747); r(b, 0xFF58B8FF, x0, 224, x0 + 310, 226); }
        });
        float x = tile(cam * 0.45f, 1200, 600);
        if (x < -320) x += 1200;
        if (x > -300 && x < 1100) { // telão ao vivo: globo, gráficos e tarja correndo
            c.save(); c.clipRect(x - 262, 78, x + 262, 208);
            r(c, 0xFF0B2F66, x - 262, 78, x + 262, 208);
            if (Draw.q >= 1) for (int i = 0; i < 14; i++) { float gx = x - 262 + ((i * 40 + time * 12) % 560); r(c, 0x183FA0FF, gx, 78, gx + 1.4f, 208); if (i < 7) r(c, 0x183FA0FF, x - 262, 84 + i * 20, x + 262, 85 + i * 20); }
            Draw.puff(c, 0x703FA0FF, x, 132, 90); Draw.circle(c, 0xFF1565C0, x, 132, 46);
            for (int i = 0; i < 7; i++) { float a = ((i * 0.9f + time * 0.5f) % 6.28f); if (sn(a) < 0) continue; float gx = x - (float) Math.cos(a) * 40; Draw.oval(c, 0xFF5FD08A, gx, 118 + (i % 3) * 14, 13 * sn(a) + 1, 8); }
            for (int i = 0; i < 3; i++) Draw.ring(c, 0x90BFE3FF, x, 132, 46 - i * 15, 1.4f);
            txt(c, "TN", x, 146, 40, 0xFFFFFFFF);
            for (int i = 0; i < 9; i++) { float h = 12 + 40 * Math.abs(sn(time * 0.8f + i * 0.7f)); r(c, (i & 1) == 0 ? 0xFF4FC3F7 : 0xFFFFB74D, x + 96 + i * 17, 176 - h, x + 107 + i * 17, 176); }
            float ly = 150; for (int i = 0; i < 9; i++) { float ny = 116 + 28 * sn(time * 0.6f + i * 1.1f) + i * -2; if (i > 0) Draw.line(c, 0xFF76FF03, x - 260 + i * 18, ly, x - 242 + i * 18, ny, 2.4f); ly = ny; }
            r(c, 0xFFC62828, x - 262, 184, x + 262, 204); Draw.P.setTextSize(13); float tw = Draw.P.measureText(TICK), sx = x - 262 - (time * 55) % Math.max(1, tw); Draw.text(c, TICK, sx, 199, 13, 0xFFFFFFFF, Paint.Align.LEFT); Draw.text(c, TICK, sx + tw, 199, 13, 0xFFFFFFFF, Paint.Align.LEFT);
            c.restore();
            Draw.ring(c, 0x00000000, x, 132, 1, 1);
        }
        layer(c, 4, cam * 0.62f, 800, 20, 100, 0, (b, w) -> truss(b, w, 40, 0xFF2C4468));
        studioSign(c, tile(cam * 0.62f, 1200, 160), time, "NO AR");
    }

    // ---------------------------------------------------------------- 5 Tribunal
    private static void tribunal(Canvas c, float cam, float time) {
        sky(c, 0xFF1F6FC4, 0xFF7FBEEC, 0xFFF3EFDC);
        sun(c, 690, 84, 16, 0xFFFFFDF0, 0xFFF2B8);
        clouds(c, cam, time, 1, 0xFFFFFF, 0xC4D4E6, 235, 72);
        layer(c, 2, cam * 0.1f, 1000, 120, FLOOR_TOP, 0, (b, w) -> { // esplanada ao longe
            for (int i = 0; i < 9; i++) { float x = 20 + i * 50; gv(b, x, 200, x + 38, 244, 0xFFB9CBD8, 0xFF98AEBE); for (int k = 0; k < 6; k++) r(b, 0x505B7C94, x + 2, 204 + k * 6, x + 36, 207 + k * 6); }
            gv(b, 560, 224, 860, 244, 0xFFE6EDF2, 0xFFB6C7D3); gv(b, 696, 140, 708, 224, 0xFFE9F0F4, 0xFFB9CAD6); gv(b, 714, 140, 726, 224, 0xFFDCE6EC, 0xFFA9BDCB);
            pl(b, 0xFFF3F7FA, 590, 224, 604, 212, 640, 208, 676, 212, 690, 224); pl(b, 0xFFF3F7FA, 746, 210, 846, 210, 824, 222, 770, 222);
            gv(b, 0, 243, w, FLOOR_TOP, 0xFF86B46A, 0xFF6BA055);
        });
        layer(c, 3, cam * 0.5f, 1400, 60, FLOOR_TOP, 0, (b, w) -> {
            // palácio: laje branca, colunas em vela e vidro atrás
            gv(b, 130, 118, 1010, 236, 0xFF27465C, 0xFF8DB2C4); for (int i = 0; i < 37; i++) r(b, 0xFF1C3446, 132 + i * 24, 118, 133.6f + i * 24, 236); r(b, 0xFF1C3446, 130, 176, 1010, 178);
            for (int i = 0; i < 18; i++) if (hs(i * 3) > 0.5f) r(b, 0x60FFE6A8, 134 + i * 48, 180, 156 + i * 48, 234);
            pl(b, 0x30FFFFFF, 300, 118, 380, 118, 320, 236, 240, 236); pl(b, 0x28FFFFFF, 720, 118, 760, 118, 700, 236, 660, 236);
            gv(b, 96, 88, 1044, 118, 0xFFFFFFFF, 0xFFE2E5E6); r(b, 0xFFBFC6C9, 96, 115, 1044, 119); txt(b, "SUBLIME TRIBUNAL NACIONAL", 570, 109, 19, 0xFF56616A);
            for (int i = 0; i < 9; i++) { float x = 110 + i * 112; pl(b, 0xFFFDFDFC, x, 118, x + 22, 118, x + 15, 150, x + 40, 236, x - 18, 236, x + 7, 150); pl(b, 0xFFCDD3D6, x + 14, 118, x + 22, 118, x + 15, 150, x + 40, 236, x + 20, 236, x + 11, 150); }
            for (int i = 0; i < 4; i++) r(b, Draw.shade(0xFFF4F2EC, -0.06f * i), 84 - i * 9, 236 + i * 4.8f, 1056 + i * 9, 241 + i * 4.8f);
            // estátua da Justiça
            float x = 1190; gv(b, x - 34, 220, x + 34, FLOOR_TOP, 0xFFE9E4D8, 0xFFB9B2A2); gv(b, x - 24, 164, x + 24, 220, 0xFFF6F2E8, 0xFFC9C2B2); r(b, 0x30000000, x + 10, 164, x + 24, 220);
            gv(b, x - 17, 108, x + 17, 164, 0xFFFBF8F0, 0xFFD5CEBE); Draw.circle(b, 0xFFF4F0E6, x, 98, 12); r(b, 0xFFB9B2A2, x - 12, 94, x + 12, 99); r(b, 0xFFDAD3C3, x - 30, 158, x + 30, 164); r(b, 0xFFC9C2B2, x - 3, 116, x + 1, 164); r(b, 0xFFE9E4D8, x - 14, 114, x + 12, 119);
            palm(b, 1310, FLOOR_TOP, 128, 5); palm(b, 1360, FLOOR_TOP, 104, 6); palm(b, 40, FLOOR_TOP, 116, 7);
            gv(b, 1056, 246, 1400, FLOOR_TOP, 0xFF7DB863, 0xFF5E9A4C); gv(b, 0, 246, 74, FLOOR_TOP, 0xFF7DB863, 0xFF5E9A4C);
        });
        float o = cam * 0.74f;
        for (int i = 0; i < 6; i++) { float x = tile(o, 1100, i * 183 + 40); if (x > -70 && x < 830) flag(c, x, 128, FLOOR_TOP, 50, 32, 1, time + i * 0.7f); }
        birds(c, time, 110, 0x99506478);
    }

    // ---------------------------------------------------------------- Fazenda invadida (MST) — do dia para a noite
    /** 0 = dia claro, 0.5 = pôr do sol, 1 = noite com a plantação em chamas. */
    static float dusk;

    private static int l3(int a, int b, int c3, float d) { return d < 0.5f ? Draw.mix(a, b, d * 2) : Draw.mix(b, c3, (d - 0.5f) * 2); }

    /** língua de fogo animada (três camadas de cor). */
    private static void fire(Canvas c, float x, float y, float h, float w, float t, float seed) {
        float f1 = (float) Math.sin(t * 9 + seed * 5) * 0.18f, f2 = (float) Math.sin(t * 13 + seed * 9) * 0.2f;
        Draw.poly(c, 0xFED84315, x - w, y, x - w * 0.5f, y - h * (0.55f + f2), x - w * 0.15f, y - h * 0.4f, x + w * f1, y - h * (1f + f1), x + w * 0.3f, y - h * 0.45f, x + w * 0.6f, y - h * (0.7f - f2), x + w, y);
        Draw.poly(c, 0xFEFF9800, x - w * 0.6f, y, x - w * 0.2f, y - h * (0.5f + f1), x + w * f2 * 0.6f, y - h * (0.72f + f2), x + w * 0.3f, y - h * 0.4f, x + w * 0.6f, y);
        Draw.poly(c, 0xFEFFF176, x - w * 0.3f, y, x + w * f1 * 0.4f, y - h * (0.38f + f1 * 0.5f), x + w * 0.3f, y);
    }

    private static void mstFlag(Canvas c, float x, float y, float h, float time, boolean lite, boolean text) {
        Draw.rect(c, 0xFF5D4037, x, y - h, x + 3, y);
        float w = lite ? 0 : (float) Math.sin(time * 5 + x * 0.05f) * 3;
        Draw.poly(c, 0xFFD32F2F, x + 3, y - h, x + 43, y - h + w, x + 43, y - h + 26 + w, x + 3, y - h + 26);
        Draw.circle(c, 0xFFFFFFFF, x + 23, y - h + 13 + w * 0.5f, 8);
        Draw.circle(c, 0xFF2E7D32, x + 23, y - h + 13 + w * 0.5f, 4);
        if (text) Draw.text(c, "MST", x + 23, y - h + 36, 9, 0xFFD32F2F, Paint.Align.CENTER);
    }

    private static void fazenda(Canvas c, float cam, float time, boolean lite) {
        float d = dusk;
        // céu: azul de dia, laranja no pôr do sol, noite avermelhada pelo incêndio
        Draw.grad(c, 0, 0, 800, FLOOR_TOP, l3(0xFF5E9FD6, 0xFF5B3468, 0xFF0A0916, d), l3(0xFFEADFC0, 0xFFFF9A4A, 0xFF8A2A10, d));
        if (d > 0.55f) { // estrelas e lua (meio encobertas pela fumaça)
            float sa = (d - 0.55f) / 0.45f;
            for (int i = 0; i < 46; i++) {
                float tw = 0.6f + 0.4f * (float) Math.sin(time * 2.5f + i * 1.7f);
                Draw.rect(c, al(0xFFFFFF, 200 * sa * tw * (1f - hs(i + 9) * 0.5f)), hs(i) * 800, hs(i + 50) * 150, hs(i) * 800 + 1.6f, hs(i + 50) * 150 + 1.6f);
            }
            Draw.puff(c, al(0xFFE0B0, 70 * sa), 130, 62, 46);
            Draw.circle(c, al(0xFFE9C8, 235 * sa), 130, 62, 16); Draw.circle(c, al(0xD9BFA0, 120 * sa), 125, 58, 4); Draw.circle(c, al(0xD9BFA0, 110 * sa), 135, 68, 3);
        }
        float sy = 70 + d * 300; // sol descendo
        if (sy < FLOOR_TOP + 30) {
            int sc = Draw.mix(0xFFFFF59D, 0xFFFF5722, Math.min(1f, d * 1.8f));
            Draw.puff(c, al(sc, 90), 610, sy, 90); Draw.circle(c, sc, 610, sy, 26);
        }
        // clarão do incêndio no horizonte
        float glowA = 40 + 190 * d, flick = 0.9f + 0.1f * (float) Math.sin(time * 7);
        float og = off(cam, 0.1f, 400);
        for (int i = -1; i < 4; i++) Draw.puff(c, al(0xFF6A1A, glowA * flick * (0.7f + 0.3f * hs(i + 3))), og + i * 400 + 150, FLOOR_TOP - 6, 170 + 80 * d);
        // serras ao longe
        float o = off(cam, 0.08f, 800);
        int hill = l3(0xFF86A070, 0xFF6B4046, 0xFF1C1014, d);
        for (int k = -1; k < 3; k++) {
            float x0 = o + k * 800;
            Draw.poly(c, hill, x0, FLOOR_TOP, x0, 208, x0 + 160, 178, x0 + 340, 212, x0 + 520, 186, x0 + 700, 204, x0 + 800, 208, x0 + 800, FLOOR_TOP);
        }
        // colunas de fumaça distantes, inclinadas pelo vento
        if (!lite) {
            float os = off(cam, 0.16f, 520);
            int smk = l3(0xFF6A625C, 0xFF3E2C2A, 0xFF1A1212, d);
            for (int k = -1; k < 3; k++) {
                float bx = os + k * 520 + 120;
                for (int i = 0; i < 9; i++) {
                    float u = (i + (time * 0.12f + k * 0.37f) % 1f) / 9f;
                    Draw.puff(c, al(smk, (110 + 90 * d) * (1f - u * 0.75f)), bx + u * 150 + (float) Math.sin(u * 7 + k) * 10, 236 - u * 230, 16 + u * 62);
                }
            }
        }
        // sede da fazenda, celeiro e caixa d'água tomados pelo movimento
        int wall = l3(0xFFE8DCC0, 0xFFC9905E, 0xFF2A1A1C, d), roof = l3(0xFFA1503A, 0xFF7A3626, 0xFF1A0E0E, d), barn = l3(0xFF9E3B2E, 0xFF7E2A20, 0xFF200F10, d), wood = l3(0xFF6D4C41, 0xFF4E2E22, 0xFF120A0A, d);
        int win = d > 0.45f ? 0xFFFF9D3A : 0xFF6A8CA8;
        float om = off(cam, 0.35f, 1300);
        for (int k = -1; k < 2; k++) {
            float x0 = om + k * 1300;
            if (x0 > 820 || x0 < -1200) continue;
            // casa sede
            Draw.rect(c, wall, x0 + 120, 176, x0 + 330, FLOOR_TOP);
            Draw.poly(c, roof, x0 + 104, 180, x0 + 225, 132, x0 + 346, 180);
            Draw.rect(c, Draw.shade(wall, -0.2f), x0 + 120, 236, x0 + 330, FLOOR_TOP);
            for (int i = 0; i < 4; i++) { Draw.rect(c, win, x0 + 138 + i * 50, 196, x0 + 162 + i * 50, 222); Draw.rect(c, wood, x0 + 149 + i * 50, 196, x0 + 151 + i * 50, 222); }
            Draw.rect(c, 0xFFD32F2F, x0 + 150, 228, x0 + 300, 244);
            Draw.text(c, "FAZENDA OCUPADA", x0 + 225, 240, 11, 0xFFFFFFFF, Paint.Align.CENTER);
            mstFlag(c, x0 + 222, 134, 46, time, lite, false);
            // celeiro
            Draw.rect(c, barn, x0 + 520, 160, x0 + 700, FLOOR_TOP);
            Draw.poly(c, roof, x0 + 506, 164, x0 + 560, 124, x0 + 660, 124, x0 + 714, 164);
            Draw.rect(c, wood, x0 + 580, 196, x0 + 640, FLOOR_TOP);
            Draw.line(c, Draw.shade(barn, 0.3f), x0 + 580, 196, x0 + 640, FLOOR_TOP, 2); Draw.line(c, Draw.shade(barn, 0.3f), x0 + 640, 196, x0 + 580, FLOOR_TOP, 2);
            Draw.text(c, "MST", x0 + 610, 186, 20, 0xFFFFFFFF, Paint.Align.CENTER);
            if (d > 0.5f) { fire(c, x0 + 690, 160, 40 * d, 22, time, k + 2); fire(c, x0 + 540, 162, 30 * d, 16, time, k + 5); }
            // caixa d'água e cata-vento
            Draw.rect(c, wood, x0 + 868, 170, x0 + 872, FLOOR_TOP); Draw.rect(c, wood, x0 + 908, 170, x0 + 912, FLOOR_TOP);
            Draw.line(c, wood, x0 + 870, 250, x0 + 910, 190, 2); Draw.line(c, wood, x0 + 910, 250, x0 + 870, 190, 2);
            Draw.rect(c, Draw.shade(wall, -0.25f), x0 + 858, 138, x0 + 922, 172);
            Draw.poly(c, roof, x0 + 852, 138, x0 + 890, 120, x0 + 928, 138);
            Draw.rect(c, wood, x0 + 1040, 130, x0 + 1043, FLOOR_TOP);
            for (int b = 0; b < 6; b++) { double a = b * Math.PI / 3 + (lite ? 0 : time * 1.6f); Draw.line(c, Draw.shade(wall, -0.1f), x0 + 1041, 130, x0 + 1041 + (float) Math.cos(a) * 20, 130 + (float) Math.sin(a) * 20, 3); }
            mstFlag(c, x0 + 1150, FLOOR_TOP, 70, time, lite, false);
        }
        // plantação: fileiras de pés de milho/cana, uns verdes, outros já queimados, com fogo avançando
        float op = off(cam, 0.6f, 600);
        Draw.rect(c, l3(0xFF7C9A3A, 0xFF6B5A2A, 0xFF1A0F0A, d), 0, 222, 800, FLOOR_TOP);
        for (int row = 0; row < 3; row++) {
            float by = 232 + row * 11, hgt = 20 + row * 7;
            float orow = off(cam, 0.6f + row * 0.08f, 600);
            for (int i = -1; i < 105; i++) {
                float x = orow + i * 8 + row * 3;
                if (x < -10 || x > 810) continue;
                int wi = ((i % 75) + 75) % 75;
                float h = hs(wi * 3.1f + row * 17);
                boolean burnt = h < d * 1.15f - 0.08f;
                int col = burnt ? 0xFF140C08 : l3(h > 0.5f ? 0xFF7CB342 : 0xFFA4B03A, h > 0.5f ? 0xFF8A7A2A : 0xFF9A6A2A, 0xFF3A2414, d);
                Draw.line(c, col, x, by, x + (h - 0.5f) * 6, by - hgt * (burnt ? 0.6f : 0.8f + h * 0.4f), 2.2f);
                if (!burnt && !lite) Draw.line(c, col, x + 1, by - hgt * 0.5f, x + 6, by - hgt * 0.7f, 1.6f);
            }
            if (!lite || row == 2) for (int i = -1; i < 12; i++) {
                float x = orow + i * 75 + row * 31;
                int wi = ((i % 8) + 8) % 8;
                float h = hs(wi * 7.3f + row * 5);
                if (h < 0.22f + d * 0.78f) {
                    float fh = (14 + 34 * d) * (0.6f + h) * (0.7f + row * 0.25f);
                    if (!lite) Draw.puff(c, al(0xFF8A2A, 90 + 80 * d), x, by - fh * 0.4f, fh * 1.3f);
                    fire(c, x, by + 2, fh, 9 + 7 * d + row * 2, time, wi + row * 3);
                }
            }
        }
        // acampamento: barracas de lona preta, bandeiras do MST e cerca de arame
        float on = off(cam, 0.85f, 640);
        int tarp = l3(0xFF26262B, 0xFF1E1A1E, 0xFF0C0A0C, d);
        for (int i = -1; i < 3; i++) {
            float x = on + i * 640;
            Draw.poly(c, tarp, x + 60, FLOOR_TOP, x + 110, 206, x + 160, FLOOR_TOP);
            Draw.poly(c, Draw.shade(tarp, 0.12f), x + 110, 206, x + 160, FLOOR_TOP, x + 196, FLOOR_TOP - 6, x + 146, 204);
            Draw.poly(c, 0xFF0A0A0A, x + 96, FLOOR_TOP, x + 110, 226, x + 124, FLOOR_TOP);
            Draw.line(c, wood, x + 110, 200, x + 110, 210, 2);
            mstFlag(c, x + 210, FLOOR_TOP, 78, time, lite, true);
            Draw.poly(c, tarp, x + 380, FLOOR_TOP, x + 420, 216, x + 460, FLOOR_TOP);
            Draw.poly(c, Draw.shade(tarp, 0.12f), x + 420, 216, x + 460, FLOOR_TOP, x + 488, FLOOR_TOP - 5, x + 448, 214);
            if (d > 0.3f) Draw.puff(c, al(0xFFA040, 60 * d), x + 300, FLOOR_TOP - 14, 60);
        }
        float of = off(cam, 1f, 90);
        for (int i = -1; i < 11; i++) {
            float x = of + i * 90;
            Draw.rect(c, wood, x, FLOOR_TOP - 26, x + 4, FLOOR_TOP);
        }
        Draw.line(c, 0xFF8A8A8A, 0, FLOOR_TOP - 20, 800, FLOOR_TOP - 20, 1); Draw.line(c, 0xFF8A8A8A, 0, FLOOR_TOP - 10, 800, FLOOR_TOP - 10, 1);
    }

    /** Fagulhas e cinzas do incêndio: sobem em redemoinho, estalam e caem por todo o cenário. */
    static void embers(Canvas c, float time, float d) {
        float sw = R3.vw, sh = R3.vh, fy = R3.portrait ? R3.ftop : 250;
        int n = (int) (((Draw.q == 0 ? 10 : 22) + (Draw.q == 0 ? 20 : 70) * d) * (sw * sh / 360000f));
        for (int i = 0; i < n; i++) {
            float sp = 0.10f + hs(i) * 0.14f;
            float t = (time * sp + hs(i + 31)) % 1f;
            boolean rising = (i & 3) == 0;
            float x = (hs(i + 77) * (sw + 100) + t * (120 + hs(i + 5) * 160) * sw / 800f + (float) Math.sin(t * 11 + i) * 18) % (sw + 60) - 30;
            float y = rising ? fy - t * (fy + 20) + (float) Math.sin(t * 8 + i) * 10 : -20 + t * (sh + 50);
            float fl = 0.55f + 0.45f * (float) Math.sin(time * 17 + i * 5.3f);
            float fade = rising ? 1f - t : Math.min(1f, (1f - t) * 3f);
            boolean ash = (i % 7) == 3;
            if (ash) { Draw.rect(c, al(0x2A2420, 170 * fade), x, y, x + 2.4f, y + 1.6f); continue; }
            int col = (i % 3) == 0 ? 0xFFE082 : (i % 3) == 1 ? 0xFF8F00 : 0xFF5722;
            float dx = 5 + hs(i + 5) * 5, dy = rising ? -5 : 7;
            Draw.line(c, al(col, 230 * fl * fade), x, y, x - dx, y - dy, 1.3f + hs(i + 2));
            if (Draw.q >= 2 && (i & 1) == 0) Draw.puff(c, al(0xFF7A20, 90 * fl * fade), x, y, 5 + hs(i) * 4);
        }
        // estalos: pequenas explosões de fagulhas na linha do fogo
        for (int k = 0; k < 2; k++) {
            float tt = time * (2.2f + k * 0.9f) + k * 0.5f;
            float bucket = (float) Math.floor(tt), age = tt - bucket;
            if (hs(bucket + k * 13) > 0.35f + 0.4f * (1f - d)) continue;
            float bx = hs(bucket * 1.7f + k) * sw, by = fy - 40 + hs(bucket * 2.3f) * 38;
            for (int j = 0; j < 6; j++) {
                double a = j * 1.05 + bucket;
                float r0 = age * 10, r1 = age * 22 + 3;
                Draw.line(c, al(0xFFE082, 255 * (1f - age)), bx + (float) Math.cos(a) * r0, by + (float) Math.sin(a) * r0 * 0.8f - age * 8, bx + (float) Math.cos(a) * r1, by + (float) Math.sin(a) * r1 * 0.8f - age * 8, 1.4f);
            }
        }
        Draw.P.setStyle(Paint.Style.FILL);
        if (d > 0.2f) Draw.rect(c, al(0xFF5A00, (d - 0.2f) * 22 * (0.8f + 0.2f * (float) Math.sin(time * 9))), 0, 0, sw, sh);
    }

    // ---------------------------------------------------------------- Lago (jet-ski)
    static void lake(Canvas c, float cam, float time, boolean lite) {
        Draw.grad(c, 0, 0, 800, FLOOR_TOP, 0xFF5FA8E0, 0xFFFBE5C4);
        Draw.circle(c, 0x33FFF3C0, 600, 150, 70);
        Draw.circle(c, 0x55FFF3C0, 600, 150, 44);
        Draw.circle(c, 0xFFFFF6D8, 600, 150, 26);
        // colinas distantes
        float o = off(cam, 0.08f, 800);
        for (int k = -1; k < 3; k++) {
            float x0 = o + k * 800;
            Draw.poly(c, 0xFF7F9FB0, x0, FLOOR_TOP, x0, 215, x0 + 200, 190, x0 + 420, 222, x0 + 620, 196, x0 + 800, 218, x0 + 800, FLOOR_TOP);
        }
        // Brasília ao longe: Congresso, Catedral e Ponte JK
        float o2 = off(cam, 0.16f, 1600);
        for (int k = -1; k < 2; k++) {
            float x0 = o2 + k * 1600;
            if (x0 > 820 || x0 < -1700) continue;
            Draw.rect(c, 0xFF6C8296, x0 + 300, 214, x0 + 520, FLOOR_TOP);
            Draw.rect(c, 0xFF5E7388, x0 + 340, 188, x0 + 372, 214); Draw.rect(c, 0xFF5E7388, x0 + 448, 188, x0 + 480, 214);
            Draw.poly(c, 0xFF5E7388, x0 + 300, 214, x0 + 350, 202, x0 + 400, 214);
            Draw.poly(c, 0xFF5E7388, x0 + 420, 214, x0 + 470, 202, x0 + 520, 214);
            Draw.rect(c, 0xFF55697D, x0 + 540, 198, x0 + 556, FLOOR_TOP); Draw.rect(c, 0xFF55697D, x0 + 560, 198, x0 + 576, FLOOR_TOP);
            Draw.poly(c, 0xFF778EA2, x0 + 640, FLOOR_TOP, x0 + 660, 204, x0 + 700, 204, x0 + 720, FLOOR_TOP);
            // arcos da ponte
            for (int a = 0; a < 3; a++) {
                float ax = x0 + 800 + a * 260;
                Draw.P.setStyle(Paint.Style.STROKE); Draw.P.setStrokeWidth(5); Draw.P.setColor(0xFF8A9DAE);
                Draw.RF.set(ax, 168, ax + 240, 330);
                c.drawArc(Draw.RF, 180, 180, false, Draw.P);
                Draw.P.setStyle(Paint.Style.FILL);
            }
            Draw.rect(c, 0xFF7C90A1, x0 + 800, 246, x0 + 1600, 252);
        }
        Draw.rect(c, 0x22FFFFFF, 0, 200, 800, FLOOR_TOP);
    }
}
