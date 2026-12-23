package com.rafa.metalracing;

/**
 * Pista suspensa: o parafuso da campanha e as transições da pista de dois níveis. O caminho é uma lista de nós igualmente espaçados, com o
 * ponto, a frente, o teto (normal do piso), a curvatura no plano do teto e a meia-largura. As formas saem de arte/fitas.py, que as desenha
 * pela força que o carro sente: o piso se inclina junto com ela, e por isso o carro vai apertado contra a fita do começo ao fim.
 * s = metros percorridos sobre o eixo da fita. Eixos: x ao longo da reta de entrada, y à esquerda, z para cima.
 */
final class Fita {
    private static final int K = 11, HW = 10;
    private final float[] v; private final int n; private final float ds;
    /** Comprimento do caminho e avanço (m) entre a entrada e a saída, medido na reta. */
    final float len, adv;
    /** Meia-largura da pista normal: o deslocamento lateral do carro encolhe na mesma proporção em que a fita estreita. */
    static final float FULL = 12f;

    /** d = nós de 8 inteiros: x, y, z (mm), teto x, y, z (1/10.000), curvatura (1/100.000 por m) e meia-largura (mm). Com meia = true só vem a metade de entrada; a de saída é igual, girada 180°. */
    Fita(float ds, int[] d, boolean half) {
        this.ds = ds; int m = d.length / 8; n = half ? 2 * m - 1 : m; v = new float[n * K]; float mx = d[(m - 1) * 8] * .001f;
        for (int i = 0; i < m; i++) {
            int a = i * 8; float x = d[a] * .001f, y = d[a + 1] * .001f, z = d[a + 2] * .001f, p = d[a + 3] * 1e-4f, q = d[a + 4] * 1e-4f, r = d[a + 5] * 1e-4f, k = d[a + 6] * 1e-5f, w = d[a + 7] * .001f;
            node(i, x, y, z, p, q, r, k, w); if (half) node(n - 1 - i, 2f * mx - x, -y, z, -p, -q, r, k, w);
        }
        for (int i = 0; i < n; i++) {   // frente: derivada do caminho pelos nós vizinhos
            int a = i * K, b = Math.max(0, i - 1) * K, c = Math.min(n - 1, i + 1) * K, b2 = Math.max(0, i - 2) * K, c2 = Math.min(n - 1, i + 2) * K; float[] t = new float[3];
            for (int j = 0; j < 3; j++) t[j] = i < 2 || i > n - 3 ? v[c + j] - v[b + j] : (8f * (v[c + j] - v[b + j]) - (v[c2 + j] - v[b2 + j]));
            if (i == 0 || i == n - 1) { t[1] = t[2] = 0f; }   // nas pontas a fita emenda na reta
            float l = (float) Math.sqrt(t[0] * t[0] + t[1] * t[1] + t[2] * t[2]); for (int j = 0; j < 3; j++) v[a + 3 + j] = t[j] / l;
        }
        len = (n - 1) * ds; adv = v[(n - 1) * K];
    }
    private void node(int i, float x, float y, float z, float p, float q, float r, float k, float w) { int a = i * K; v[a] = x; v[a + 1] = y; v[a + 2] = z; v[a + 6] = p; v[a + 7] = q; v[a + 8] = r; v[a + 9] = k; v[a + HW] = w; }

    private float lerp(float s, int j) { float f = Math.max(0f, Math.min(len, s)) / ds; int i = Math.min(n - 2, (int) f); f -= i; return v[i * K + j] + (v[(i + 1) * K + j] - v[i * K + j]) * f; }
    float half(float s) { return lerp(s, HW); }
    float height(float s) { return lerp(s, 2); }
    /** Curvatura (1/m) no plano do teto. */
    float bend(float s) { return lerp(s, 9); }

    /**
     * Quadro em s com deslocamento lateral u (±12 m na entrada): o = {ponto, frente, teto, lateral}, a lateral só se couber em o.
     * side = -1 espelha a fita (o parafuso gira para o outro lado).
     */
    void at(float s, float u, float side, float[] o) {
        float f = Math.max(0f, Math.min(len, s)) / ds; int i = Math.min(n - 2, (int) f), a = i * K, b = a + K; f -= i; float g = 1f - f, l = 0f, d = 0f;
        float h1 = f * f * (3f - 2f * f), h0 = 1f - h1, m0 = f * g * g * ds, m1 = -f * f * g * ds, e = 6f * f * g / ds, q0 = g * (1f - 3f * f), q1 = f * (3f * f - 2f);
        for (int j = 0; j < 3; j++) {
            float k = j == 1 ? side : 1f; o[j] = (v[a + j] * h0 + v[b + j] * h1 + v[a + 3 + j] * m0 + v[b + 3 + j] * m1) * k;
            o[3 + j] = ((v[b + j] - v[a + j]) * e + v[a + 3 + j] * q0 + v[b + 3 + j] * q1) * k; l += o[3 + j] * o[3 + j]; o[6 + j] = (v[a + 6 + j] * g + v[b + 6 + j] * f) * k;
        }
        l = 1f / (float) Math.sqrt(l); for (int j = 3; j < 6; j++) { o[j] *= l; d += o[j] * o[3 + j]; }
        l = 0f; for (int j = 0; j < 3; j++) { o[6 + j] -= o[3 + j] * d; l += o[6 + j] * o[6 + j]; } l = 1f / (float) Math.sqrt(l); for (int j = 6; j < 9; j++) o[j] *= l;
        float wx = o[7] * o[5] - o[8] * o[4], wy = o[8] * o[3] - o[6] * o[5], wz = o[6] * o[4] - o[7] * o[3]; u *= (v[a + HW] * g + v[b + HW] * f) / FULL;
        o[0] += u * wx; o[1] += u * wy; o[2] += u * wz; if (o.length > 11) { o[9] = wx; o[10] = wy; o[11] = wz; }
    }

    /** Aperto do carro contra a fita (m/s²) com velocidade² = v2: curvatura mais gravidade; negativo = ele se solta. */
    float press(float s, float v2, float g) { return v2 * lerp(s, 9) + g * lerp(s, 8); }

    /** Menor velocidade de entrada (m/s) com que o carro vai colado até o fim; climb = parte da subida que o motor não repõe (0 = velocidade constante). */
    float vmin(float g, float climb) {
        float need = 0f;
        for (int i = 0; i < n; i++) { float k = v[i * K + 9], up = v[i * K + 8], v2 = 16f; if (up < 0f) v2 = Math.max(v2, k > 1e-5f ? -g * up / k : 1e4f); need = Math.max(need, v2 + 2f * g * climb * v[i * K + 2]); }
        return (float) Math.sqrt(need);
    }
}
