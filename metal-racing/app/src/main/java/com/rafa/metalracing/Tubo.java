package com.rafa.metalracing;

/**
 * Eixo da pista-tubo: um circuito fechado no espaço. A reta alta desemboca, por um mergulho em S, na reta que fica 40 m abaixo; no fim dela o tubo dá a
 * volta e sobe de leve até a reta alta. A posição de um carro é a distância s ao longo do eixo (0 = linha de largada) e o lugar em volta dele.
 */
final class Tubo {
    /** Raio da superfície de rodagem, altura do mergulho, raios das duas curvas dele (crista e saída), inclinação máxima e quanto cada curva leva para apertar e abrir. */
    static float R = 12f, DROP = 40f, RA = 28f, RB = 66f, PHI = (float) Math.toRadians(55), EASE = 12f;
    /** Retas alta (da largada ao mergulho) e baixa, e o trecho reto antes da largada. */
    static float L1 = 250f, L2 = 300f, PRE = 70f;
    /** Altura do piso da reta baixa, raio das duas voltas de 180°, raio das curvas suaves da subida e a inclinação dela. */
    static final float Z0 = 1.2f, RU = 46f, RG = 260f, CLIMB = (float) Math.toRadians(6.6);
    private static final float DS = .5f;

    final float len;
    /** Distâncias no eixo: começo e fim do mergulho, fim da reta baixa, começo e fim da subida. */
    final float dive0, dive1, low1, up0, up1;
    private final int n; private final float step;
    private final float[] q;   // por estação: x, y, z, rumo, inclinação, curvatura em planta, curvatura vertical
    private float[] b = new float[7 * 8192]; private int m; private double x, y, z, h, p, kh, kv, s;

    /** x0, y0 = linha de largada; rumo = direção da reta alta; lado = para onde ele dá a volta (+1 esquerda do eixo L, -1 direita). */
    Tubo(float x0, float y0, float rumo, int lado) {
        x = x0; y = y0; z = DROP + R + Z0; h = rumo; put();
        run(L1, 0, 0); dive0 = (float) s;
        // cada curva do mergulho aperta em EASE m, segue no seu raio e abre em EASE m; o que faltar para os 40 m é um trecho reto inclinado
        double phi = PHI, ls; while ((ls = (DROP - drop(phi, RA) - drop(phi, RB)) / Math.sin(phi)) < 0) phi -= .002;
        arc(phi, -1.0 / RA); run((float) ls, 0, 0); arc(phi, 1.0 / RB); p = 0; dive1 = (float) s;
        double c = Math.cos(rumo), d = Math.sin(rumo), far = (x - x0) * c + (y - y0) * d + L2 + PRE; run(L2, 0, 0); low1 = (float) s;
        turn(lado); double a = CLIMB, rise = DROP + R + Z0 - z, lc = (rise - 2 * RG * (1 - Math.cos(a))) / Math.sin(a), flat = (far - 2 * RG * Math.sin(a) - lc * Math.cos(a)) * .5;
        run((float) flat, 0, 0); up0 = (float) s; run((float) (RG * a), 0, 1.0 / RG); run((float) lc, 0, 0); run((float) (RG * a), 0, -1.0 / RG); p = 0; up1 = (float) s; run((float) flat, 0, 0);
        turn(lado); run(PRE, 0, 0);
        // fecha o circuito: o resto da integração (centímetros) é repartido por toda a volta
        len = (float) s; n = m - 1; step = len / n; q = new float[7 * (n + 1)]; double ex = x - x0, ey = y - y0, ez = z - DROP - R - Z0; erro = (float) Math.sqrt(ex * ex + ey * ey + ez * ez);
        for (int i = 0; i <= n; i++) { for (int j = 0; j < 7; j++) q[i * 7 + j] = b[i * 7 + j]; float u = i / (float) n; q[i * 7] -= ex * u; q[i * 7 + 1] -= ey * u; q[i * 7 + 2] -= ez * u; }
        b = null;
    }
    final float erro;
    private void arc(double phi, double k) { double e = EASE; bend(e, 0, 0, k); bend(phi / Math.abs(k) - e, 0, 0, 0); bend(e, 0, 0, -k); kv = 0; }
    /** Quanto uma curva do mergulho desce, da horizontal até a inclinação phi. */
    private static double drop(double phi, double r) {
        double l = phi * r + EASE, z = 0, p = 0; int c = 400; for (int i = 0; i < c; i++) { double u = (i + .5) * l / c, k = Math.min(1, Math.min(u, l - u) / EASE) / r; z += Math.sin(p + k * l / c * .5) * l / c; p += k * l / c; } return z;
    }
    private void put() { int o = m++ * 7; b[o] = (float) x; b[o + 1] = (float) y; b[o + 2] = (float) z; b[o + 3] = (float) h; b[o + 4] = (float) p; b[o + 5] = (float) kh; b[o + 6] = (float) kv; }
    /** Trecho de comprimento l com curvaturas constantes (planta, vertical). */
    private void run(float l, double ch, double cv) { kh = ch; kv = cv; bend(l, 0, 0, 0); kh = kv = 0; }
    private void turn(int lado) { double k = lado / (double) RU, e = 24; bend(e, k, 0, 0); bend(Math.PI * RU - e, 0, 0, 0); bend(e, -k, 0, 0); kh = 0; }
    /** Trecho de comprimento l em que as curvaturas mudam de dh e dv, por igual. */
    private void bend(double l, double dh, double dz, double dv) {
        int c = Math.max(1, (int) Math.round(l / DS)); double u = l / c;
        for (int i = 0; i < c; i++) {
            double ah = kh + dh / c * .5, av = kv + dv / c * .5, hm = h + kh * u * .5, pm = p + kv * u * .5; x += Math.cos(pm) * Math.cos(hm) * u; y += Math.cos(pm) * Math.sin(hm) * u; z += Math.sin(pm) * u;
            h += ah * u; p += av * u; kh += dh / c; kv += dv / c; s += u; put();
        }
    }
    /** Trajetória do mergulho: ângulo em volta do tubo (rad, 0 = piso) em que o carro se apoia na parede do lado de lá, em cada ponto do eixo. */
    static final float SIDE = -1.25f;
    float path(float s) {
        float m = (dive0 + dive1) * .5f; return SIDE * (s < m ? soft((s - dive0 + 24f) / 36f) : 1f - soft((s - m) / (dive1 - m + 6f)));
    }
    private static float soft(float x) { x = Math.max(0f, Math.min(1f, x)); return x * x * (3f - 2f * x); }
    float wrap(float s) { s %= len; return s < 0f ? s + len : s; }
    /** Quadro do eixo em s: o = {ponto, frente T, cima U, lado L, curvatura K}. */
    void at(float s, float[] o) {
        float f = wrap(s) / step; int i = Math.min(n - 1, (int) f), a = i * 7; f -= i; float g = 1f - f, h = q[a + 3] * g + q[a + 10] * f, p = q[a + 4] * g + q[a + 11] * f, ch = q[a + 5] * g + q[a + 12] * f, cv = q[a + 6] * g + q[a + 13] * f;
        o[0] = q[a] * g + q[a + 7] * f; o[1] = q[a + 1] * g + q[a + 8] * f; o[2] = q[a + 2] * g + q[a + 9] * f;
        float ca = (float) Math.cos(h), sa = (float) Math.sin(h), cb = (float) Math.cos(p), sb = (float) Math.sin(p);
        o[3] = cb * ca; o[4] = cb * sa; o[5] = sb; o[6] = -sb * ca; o[7] = -sb * sa; o[8] = cb; o[9] = -sa; o[10] = ca; o[11] = 0f;
        o[12] = cv * o[6] + ch * o[9]; o[13] = cv * o[7] + ch * o[10]; o[14] = cv * o[8];
    }
    /** Ponto do eixo mais perto de (x, y, z), a partir de um palpite; deixa o quadro em o. */
    float near(float s, float x, float y, float z, float[] o) {
        for (int it = 0; it < 6; it++) {
            at(s, o); float dx = x - o[0], dy = y - o[1], dz = z - o[2], d = dx * o[3] + dy * o[4] + dz * o[5], j = Math.max(.25f, 1f - (dx * o[12] + dy * o[13] + dz * o[14])); d /= j; s = wrap(s + d); if (Math.abs(d) < 1e-3f) break;
        }
        at(s, o); return s;
    }
    /** Eixo em planta, em amostras iguais (cerca de d metros): {x[], y[], altura do piso[]}. */
    float[][] samples(float d) {
        int n = Math.round(len / d); float[][] r = new float[3][n]; float[] o = new float[15];
        for (int i = 0; i < n; i++) { at(i * len / n, o); r[0][i] = o[0]; r[1][i] = o[1]; r[2][i] = o[2] - R; }
        return r;
    }
}
