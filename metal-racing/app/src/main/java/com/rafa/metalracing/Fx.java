package com.rafa.metalracing;

import android.opengl.GLES30;

import java.nio.ByteBuffer;
import java.nio.ShortBuffer;
import java.util.Random;

/**
 * Efeitos do motor 3D: partículas (fumaça, fogo, faíscas, clarões), fitas de luz (nitro, traçantes), marcas no chão e tempo (neve, cinza, chuva).
 * A simulação é feita aqui, com vetores simples e sem criar objetos por quadro; o desenho sai em poucos lotes.
 */
final class Fx {
    static final int SMOKE = 0, BOOM = 1, STREAK = 2, GLOW = 3, FIRE = 4, RING = 5, CHIP = 6, SHIELD = 7;
    static final int R_NITRO = 0, R_TRACER = 1, R_FLAME = 2, R_POOL = 4, R_SKID = 5, R_SHADOW = 6, R_OIL = 7, R_SCORCH = 8;
    static final int MAX = 1300;

    final Random rnd = new Random(7);
    int n;
    final int[] type = new int[MAX], col = new int[MAX], var = new int[MAX];
    final float[] x = new float[MAX], y = new float[MAX], z = new float[MAX], vx = new float[MAX], vy = new float[MAX], vz = new float[MAX];
    final float[] life = new float[MAX], max = new float[MAX], s0 = new float[MAX], s1 = new float[MAX], rot = new float[MAX], vr = new float[MAX], drag = new float[MAX], grav = new float[MAX], str = new float[MAX], floor = new float[MAX], wait = new float[MAX];

    private final Stage s;
    private final Gfx.Prog pSm, pAd, rDk, rAd, wea;
    private final int texS, texA, texB;
    private final int[] vbo = new int[5], vao = new int[5];
    private ByteBuffer buf = Gfx.direct(MAX * 40 * 2);
    private final int[] idx = new int[MAX], key = new int[MAX], head = new int[257];

    Fx(Stage s) {
        this.s = s;
        String soft = s.soft ? "#define SOFT\n" : "";
        pSm = Stage.prog("fumaça", Shaders.PART_V, Shaders.PART_F, ""); pAd = Stage.prog("fogo", Shaders.PART_V, Shaders.PART_F, "#define ADD\n");
        rDk = Stage.prog("fita", Shaders.RIB_V, Shaders.RIB_F, soft); rAd = Stage.prog("fita luz", Shaders.RIB_V, Shaders.RIB_F, "#define ADD\n");
        wea = Stage.prog("tempo", Shaders.WEA_V, Shaders.WEA_F, "");
        texS = tex2(s.fs, "fumaca.tex"); texA = tex2(s.fs, "fogo_a.tex"); texB = tex2(s.fs, "fogo_b.tex");
        GLES30.glGenBuffers(5, vbo, 0); GLES30.glGenVertexArrays(5, vao, 0);
        ShortBuffer q = Gfx.direct(QMAX * 12).asShortBuffer();
        for (int i = 0; i < QMAX; i++) { int b = i * 4; q.put((short) b).put((short) (b + 1)).put((short) (b + 2)).put((short) (b + 2)).put((short) (b + 1)).put((short) (b + 3)); }
        q.flip();
        for (int k = 0; k < 3; k++) {
            GLES30.glBindVertexArray(vao[1 + k]);
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, vbo[4]);
            if (k == 0) GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, QMAX * 12, q, GLES30.GL_STATIC_DRAW);
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[1 + k]);
            for (int i = 0; i < 4; i++) GLES30.glEnableVertexAttribArray(i);
            GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, 28, 0); GLES30.glVertexAttribPointer(1, 2, GLES30.GL_FLOAT, false, 28, 12);
            GLES30.glVertexAttribPointer(2, 4, GLES30.GL_UNSIGNED_BYTE, true, 28, 20); GLES30.glVertexAttribPointer(3, 4, GLES30.GL_UNSIGNED_BYTE, true, 28, 24);
        }
        GLES30.glBindVertexArray(vao[0]);
        for (int i = 0; i < 4; i++) { GLES30.glEnableVertexAttribArray(i); GLES30.glVertexAttribDivisor(i, 1); }
        GLES30.glBindVertexArray(0);
        Gfx.check("efeitos");
    }

    /** Folha de animação (.tex de uma camada, dois canais) como textura 2D comum. */
    static int tex2(Gfx.Files fs, String name) {
        ByteBuffer b = Gfx.readAll(fs, name);
        if (b.getInt() != 0x5854524D) throw new Gfx.Fail(name + ": formato");
        int fmt = b.getInt(), w = b.getInt(), h = b.getInt(); b.getInt(); int levels = b.getInt();
        int t = Gfx.genTex(GLES30.GL_TEXTURE_2D, GLES30.GL_LINEAR_MIPMAP_LINEAR, GLES30.GL_LINEAR, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAX_LEVEL, levels - 1);
        for (int l = 0; l < levels; l++) {
            int size = b.getInt(), p = b.position(); b.limit(p + size);
            GLES30.glCompressedTexImage2D(GLES30.GL_TEXTURE_2D, l, fmt, Math.max(1, w >> l), Math.max(1, h >> l), 0, size, b);
            b.limit(b.capacity()); b.position(p + size);
        }
        Gfx.check(name);
        return t;
    }

    void free() {
        for (Gfx.Prog p : new Gfx.Prog[]{pSm, pAd, rDk, rAd, wea}) GLES30.glDeleteProgram(p.id);
        Gfx.delTex(texS, texA, texB); GLES30.glDeleteBuffers(5, vbo, 0); GLES30.glDeleteVertexArrays(5, vao, 0);
    }

    void clear() { n = 0; nSk = 0; hSk = 0; nMk = 0; }

    // ------------------------------------------------------------------ partículas
    float r() { return rnd.nextFloat(); }
    float rr() { return rnd.nextFloat() * 2f - 1f; }

    /** Cria uma partícula e devolve o índice (para ajustar os demais parâmetros). a = tamanho inicial, b = final (meia-medida em metros). */
    int emit(int t, float px, float py, float pz, float ux, float uy, float uz, float lf, float a, float b, int argb) {
        int i = n < MAX ? n++ : rnd.nextInt(MAX);
        type[i] = t; col[i] = argb; var[i] = rnd.nextInt(4);
        x[i] = px; y[i] = py; z[i] = pz; vx[i] = ux; vy[i] = uy; vz[i] = uz; life[i] = max[i] = lf; s0[i] = a; s1[i] = b;
        rot[i] = t == STREAK ? .035f : r() * 6.2832f; vr[i] = 0f; drag[i] = 0f; grav[i] = 0f; str[i] = 1f; floor[i] = -1e9f; wait[i] = 0f;
        return i;
    }

    void update(float dt) {
        if (dt <= 0f) return;
        for (int i = 0; i < n; i++) {
            if (wait[i] > 0f) { wait[i] -= dt; continue; }
            life[i] -= dt;
            if (life[i] <= 0f) { int j = --n; if (i != j) copy(j, i); i--; continue; }
            float k = drag[i] > 0f ? (float) Math.exp(-drag[i] * dt) : 1f;
            vx[i] *= k; vy[i] *= k; vz[i] = vz[i] * k - grav[i] * dt;
            x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; if (type[i] != STREAK) rot[i] += vr[i] * dt;
            if (z[i] < floor[i]) { z[i] = floor[i]; vz[i] = -vz[i] * .38f; vx[i] *= .6f; vy[i] *= .6f; vr[i] *= .5f; }
        }
        for (int i = 0; i < nSk; i++) skL[i] -= dt;
        for (int i = 0; i < nMk; i++) if ((mk[i * 8 + 5] -= dt) <= 0f) { System.arraycopy(mk, --nMk * 8, mk, i * 8, 8); i--; }
    }
    private void copy(int a, int b) {
        type[b] = type[a]; col[b] = col[a]; var[b] = var[a]; x[b] = x[a]; y[b] = y[a]; z[b] = z[a]; vx[b] = vx[a]; vy[b] = vy[a]; vz[b] = vz[a]; life[b] = life[a]; max[b] = max[a];
        s0[b] = s0[a]; s1[b] = s1[a]; rot[b] = rot[a]; vr[b] = vr[a]; drag[b] = drag[a]; grav[b] = grav[a]; str[b] = str[a]; floor[b] = floor[a]; wait[b] = wait[a];
    }

    private static byte u8(float f) { return (byte) Math.round(Math.max(0f, Math.min(1f, f)) * 255f); }
    private static float clamp(float f) { return Math.max(0f, Math.min(1f, f)); }

    private void put(int i) {
        float age = 1f - life[i] / max[i], sz = s0[i] + (s1[i] - s0[i]) * (type[i] == RING || type[i] == GLOW ? 1f - (1f - age) * (1f - age) : (float) Math.sqrt(age)), a = (col[i] >>> 24) / 255f, k = str[i], ax = 0f, ay = 0f, az = 0f, w = rot[i];
        switch (type[i]) {
            case SMOKE: a *= Math.min(1f, age * 14f + .15f) * (1f - age * age * .6f); break;
            case BOOM: break;
            case STREAK: { float v = (float) Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i]), l = Math.max(sz * 1.5f, v * rot[i]) / Math.max(.01f, v); ax = vx[i] * l; ay = vy[i] * l; az = vz[i] * l; w = 0f; a *= 1f - age * age; break; }
            case GLOW: a *= (1f - age) * (1f - age); break;
            case FIRE: k = .10f + .62f * age * age + .10f * (1f - k); a *= Math.min(1f, age * 12f + .25f); break;
            case RING: a *= (float) Math.pow(1f - age, 1.6); break;
            case CHIP: { float c = (float) Math.cos(rot[i]), q = (float) Math.sin(rot[i]), l = s1[i]; ax = c * l; ay = q * l; az = (float) Math.sin(rot[i] * 1.7f) * l; sz = s0[i]; w = 0f; a *= Math.min(1f, life[i] * 4f); break; }
            default: break;
        }
        put(x[i], y[i], z[i], sz, ax, ay, az, w, col[i], a, type[i], var[i], age, k);
    }
    private void put(float px, float py, float pz, float size, float ax, float ay, float az, float w, int c, float a, int t, int v, float age, float k) {
        buf.putFloat(px).putFloat(py).putFloat(pz).putFloat(size).putFloat(ax).putFloat(ay).putFloat(az).putFloat(w);
        buf.put((byte) (c >> 16)).put((byte) (c >> 8)).put((byte) c).put(u8(a)).put((byte) t).put((byte) v).put(u8(age)).put(u8(k));
    }

    // partículas de um quadro só (escudos, clarões contínuos)
    private final float[] once = new float[64 * 14]; private int nOnce;
    void now(int t, float px, float py, float pz, float size, float w, int c, float a, float k) {
        if (nOnce >= 64) return;
        int o = nOnce++ * 14; float[] q = once;
        q[o] = px; q[o + 1] = py; q[o + 2] = pz; q[o + 3] = size; q[o + 4] = 0f; q[o + 5] = 0f; q[o + 6] = 0f; q[o + 7] = w; q[o + 8] = Float.intBitsToFloat(c & 0xFFFFFF); q[o + 9] = a; q[o + 10] = t; q[o + 11] = k;
    }

    private int cntS, cntA;
    private void build() {
        buf.clear();
        int m = 0, need = (n * 2 + 64) * 40; if (buf.capacity() < need) buf = Gfx.direct(need);
        float fx = s.Fw[0], fy = s.Fw[1], fz = s.Fw[2], o = s.fx * fx + s.fy * fy + s.fz * fz;
        java.util.Arrays.fill(head, 0);
        for (int i = 0; i < n; i++) {   // fumaça: do mais longe ao mais perto (ordenação por faixas de profundidade)
            if (wait[i] > 0f || type[i] != SMOKE && type[i] != BOOM && type[i] != CHIP && type[i] != FIRE) continue;
            if (!s.visible(x[i], y[i], z[i], Math.max(s0[i], s1[i]) * 1.5f)) continue;
            int k = Math.max(0, Math.min(255, (int) (128f - (x[i] * fx + y[i] * fy + z[i] * fz - o) * 2.2f))); key[m] = i; idx[m++] = k; head[k + 1]++;
        }
        for (int i = 0; i < 256; i++) head[i + 1] += head[i];
        cntS = m;
        for (int i = 0; i < m; i++) { int at = head[idx[i]]++; ord[at] = key[i]; }
        for (int i = 0; i < m; i++) put(ord[i]);
        cntA = 0;
        for (int i = 0; i < n; i++) if (wait[i] <= 0f && type[i] != SMOKE && type[i] != CHIP && s.visible(x[i], y[i], z[i], Math.max(s0[i], s1[i]) * 1.5f + 1f)) { put(i); cntA++; }
        for (int i = 0; i < nOnce; i++) { int q = i * 14; put(once[q], once[q + 1], once[q + 2], once[q + 3], 0f, 0f, 0f, once[q + 7], Float.floatToRawIntBits(once[q + 8]), once[q + 9], (int) once[q + 10], 0, 0f, once[q + 11]); cntA++; }
        nOnce = 0; buf.flip();
    }
    private final int[] ord = new int[MAX];

    private void batch(Gfx.Prog p, int first, int cnt) {
        if (cnt <= 0) return;
        s.frame(p); p.f("uR", s.R[0], s.R[1], s.R[2]); p.f("uU", s.U[0], s.U[1], s.U[2]);
        p.i("uSm", 5); p.i("uFa", 6); p.i("uFb", 7);
        Stage.bind(5, GLES30.GL_TEXTURE_2D, texS); Stage.bind(6, GLES30.GL_TEXTURE_2D, texA); Stage.bind(7, GLES30.GL_TEXTURE_2D, texB);
        GLES30.glBindVertexArray(vao[0]); GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0]); int o = first * 40;
        GLES30.glVertexAttribPointer(0, 4, GLES30.GL_FLOAT, false, 40, o); GLES30.glVertexAttribPointer(1, 4, GLES30.GL_FLOAT, false, 40, o + 16);
        GLES30.glVertexAttribPointer(2, 4, GLES30.GL_UNSIGNED_BYTE, true, 40, o + 32); GLES30.glVertexAttribPointer(3, 4, GLES30.GL_UNSIGNED_BYTE, true, 40, o + 36);
        GLES30.glDrawArraysInstanced(GLES30.GL_TRIANGLE_STRIP, 0, 4, cnt);
    }

    // ------------------------------------------------------------------ fitas: 3 lotes (chão escuro, luz no chão, ar)
    private static final int QMAX = 3000;
    static final int GROUND = 0, POOL = 1, AIR = 2;
    private final ByteBuffer[] rb = {Gfx.direct(1 << 16), Gfx.direct(1 << 13), Gfx.direct(1 << 15)}; private final int[] rq = new int[3];
    /** Quadrilátero a-b (começo: esquerda, direita) e c-d (fim); u = −1..1 de lado, v = 0..1 ao longo. */
    void quad(int lot, int t, float seed, float k, float pull, int c, float a0, float a1, float ax, float ay, float az, float bx, float by, float bz, float cx, float cy, float cz, float dx, float dy, float dz, float u0, float u1, float v0, float v1) {
        if (rq[lot] >= QMAX) return;
        ByteBuffer b = rb[lot];
        if (b.remaining() < 112) { ByteBuffer g = Gfx.direct(b.capacity() * 2); b.flip(); g.put(b); rb[lot] = b = g; }
        rv(b, ax, ay, az, u0, v0, c, a0, t, seed, k, pull); rv(b, bx, by, bz, u1, v0, c, a0, t, seed, k, pull); rv(b, cx, cy, cz, u0, v1, c, a1, t, seed, k, pull); rv(b, dx, dy, dz, u1, v1, c, a1, t, seed, k, pull);
        rq[lot]++;
    }
    private void rv(ByteBuffer b, float px, float py, float pz, float u, float v, int c, float a, int t, float seed, float k, float pull) {
        b.putFloat(px).putFloat(py).putFloat(pz).putFloat(u).putFloat(v).put((byte) (c >> 16)).put((byte) (c >> 8)).put((byte) c).put(u8(a)).put((byte) t).put(u8(seed)).put(u8(k)).put(u8(pull / 5.1f));
    }

    /** Fita reta voltada para a câmera, do ponto p na direção d (unitária), comprimento len e meia-largura w. */
    void beam(int t, float px, float py, float pz, float dx, float dy, float dz, float len, float w, int c, float a, float seed, float k, float pull) {
        float ex = s.eye[0] - px, ey = s.eye[1] - py, ez = s.eye[2] - pz, sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex, l = (float) Math.sqrt(sx * sx + sy * sy + sz * sz);
        float el = (float) Math.sqrt(ex * ex + ey * ey + ez * ez); l = Math.max(l, el * .25f); sx *= w / l; sy *= w / l; sz *= w / l;
        float qx = px + dx * len, qy = py + dy * len, qz = pz + dz * len;
        quad(AIR, t, seed, k, pull, c, a, a, px - sx, py - sy, pz - sz, px + sx, py + sy, pz + sz, qx - sx, qy - sy, qz - sz, qx + sx, qy + sy, qz + sz, -1f, 1f, 0f, 1f);
    }
    /** Fita curva: pontos (x, y, z) em seq. */
    void curve(int t, float[] pt, int m, float w, int c, float a, float seed, float k, float pull) {
        float lx = 0, ly = 0, lz = 0;
        for (int i = 0; i < m; i++) {
            int p = Math.max(0, i - 1) * 3, q = Math.min(m - 1, i + 1) * 3, o = i * 3;
            float dx = pt[q] - pt[p], dy = pt[q + 1] - pt[p + 1], dz = pt[q + 2] - pt[p + 2], ex = s.eye[0] - pt[o], ey = s.eye[1] - pt[o + 1], ez = s.eye[2] - pt[o + 2];
            float sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex, l = (float) Math.sqrt(sx * sx + sy * sy + sz * sz) + 1e-6f; sx *= w / l; sy *= w / l; sz *= w / l;
            if (i > 0) quad(AIR, t, seed, k, pull, c, a, a, pt[o - 3] - lx, pt[o - 2] - ly, pt[o - 1] - lz, pt[o - 3] + lx, pt[o - 2] + ly, pt[o - 1] + lz, pt[o] - sx, pt[o + 1] - sy, pt[o + 2] - sz, pt[o] + sx, pt[o + 1] + sy, pt[o + 2] + sz, -1f, 1f, (i - 1f) / (m - 1), i / (m - 1f));
            lx = sx; ly = sy; lz = sz;
        }
    }
    /** Retângulo no chão centrado em (px,py,pz), com eixos A (meio comprimento) e B (meia largura). */
    void decal(int lot, int t, float seed, float k, float pull, int c, float a, float px, float py, float pz, float ax, float ay, float az, float bx, float by, float bz) {
        quad(lot, t, seed, k, pull, c, a, a, px - ax - bx, py - ay - by, pz - az - bz, px - ax + bx, py - ay + by, pz - az + bz, px + ax - bx, py + ay - by, pz + az - bz, px + ax + bx, py + ay + by, pz + az + bz, -1f, 1f, -1f, 1f);
    }

    /** Retângulo no chão que começa em (px,py,pz) e segue por L, com meia-largura B (luz do farol). */
    void decal2(int lot, int t, float pull, int c, float a, float px, float py, float pz, float lx, float ly, float lz, float bx, float by, float bz) {
        quad(lot, t, 0f, 0f, pull, c, a, a, px - bx, py - by, pz - bz, px + bx, py + by, pz + bz, px + lx - bx, py + ly - by, pz + lz - bz, px + lx + bx, py + ly + by, pz + lz + bz, -1f, 1f, 0f, 1f);
    }

    private void lot(int k, Gfx.Prog p) {
        if (rq[k] == 0) return;
        s.frame(p);
        GLES30.glBindVertexArray(vao[1 + k]);
        GLES30.glDrawElements(GLES30.GL_TRIANGLES, rq[k] * 6, GLES30.GL_UNSIGNED_SHORT, 0);
    }

    // ------------------------------------------------------------------ marcas de pneu e de queimado
    private static final int SK = 700; static final float SK_LIFE = 14f;
    private final float[] sk = new float[SK * 13], skL = new float[SK]; private int nSk, hSk;
    /** Trecho de marca de pneu: dois pontos no chão com meia-largura (wx, wy) e força nas pontas. */
    void skid(float ax, float ay, float az, float bx, float by, float bz, float wx, float wy, float a0, float a1, int c) {
        int i = hSk; hSk = (hSk + 1) % SK; if (nSk < SK) nSk++;
        int o = i * 13; sk[o] = ax; sk[o + 1] = ay; sk[o + 2] = az; sk[o + 3] = bx; sk[o + 4] = by; sk[o + 5] = bz; sk[o + 6] = wx; sk[o + 7] = wy; sk[o + 8] = a0; sk[o + 9] = a1; sk[o + 10] = Float.intBitsToFloat(c & 0xFFFFFF);
        skL[i] = SK_LIFE;
    }
    private final float[] mk = new float[24 * 8]; private int nMk;
    /** Mancha de queimado no chão. */
    void scorch(float px, float py, float pz, float rad) {
        if (nMk == 24) { System.arraycopy(mk, 8, mk, 0, 23 * 8); nMk = 23; }
        int o = nMk++ * 8; mk[o] = px; mk[o + 1] = py; mk[o + 2] = pz; mk[o + 3] = rad; mk[o + 4] = r(); mk[o + 5] = 26f;
    }
    private void marks() {
        for (int i = 0; i < nMk; i++) { int o = i * 8; float rad = mk[o + 3]; if (s.visible(mk[o], mk[o + 1], mk[o + 2], rad * 1.5f)) decal(GROUND, R_SCORCH, mk[o + 4], 0f, .12f, 0, .8f * Math.min(1f, mk[o + 5] / 5f), mk[o], mk[o + 1], mk[o + 2] + .02f, rad, 0, 0, 0, rad, 0); }
        for (int i = 0; i < nSk; i++) {
            if (skL[i] <= 0f) continue;
            int o = i * 13; if (!s.visible(sk[o], sk[o + 1], sk[o + 2], 2f)) continue;
            float f = Math.min(1f, skL[i] / 4f), wx = sk[o + 6], wy = sk[o + 7];
            quad(GROUND, R_SKID, 0f, 0f, .10f, Float.floatToRawIntBits(sk[o + 10]), sk[o + 8] * f, sk[o + 9] * f, sk[o] - wx, sk[o + 1] - wy, sk[o + 2], sk[o] + wx, sk[o + 1] + wy, sk[o + 2], sk[o + 3] - wx, sk[o + 4] - wy, sk[o + 5], sk[o + 3] + wx, sk[o + 4] + wy, sk[o + 5], -1f, 1f, 0f, 1f);
        }
    }

    // ------------------------------------------------------------------ tempo
    /** Uma camada de tempo: count partículas; vel; {tamanho, comprimento (0 = redonda), balanço}; cor e força; pisca; soma = luz (senão cobre). */
    static final class Layer { int count; float vx, vy, vz, size, len, sway, r, g, b, a, blink; boolean add; float half = 44f, base; }
    static Layer layer(int count, float vx, float vy, float vz, float size, float len, float sway, float r, float g, float b, float a, float blink, boolean add) {
        Layer l = new Layer(); l.count = count; l.vx = vx; l.vy = vy; l.vz = vz; l.size = size; l.len = len; l.sway = sway; l.r = r; l.g = g; l.b = b; l.a = a; l.blink = blink; l.add = add; return l;
    }
    Layer[] weather = {}; float weatherK = 1f, weatherZ;

    private void sky() {
        if (weather.length == 0 || weatherK <= 0f) return;
        wea.use(); wea.m4("uVP", s.vp); wea.f("uCam", s.eye[0], s.eye[1], s.eye[2]); wea.f("uR", s.R[0], s.R[1], s.R[2]); wea.f("uU", s.U[0], s.U[1], s.U[2]); wea.f("uTime", s.time);
        GLES30.glBindVertexArray(vao[4]);
        for (Layer l : weather) {
            if (l.add) add(); else over();
            wea.f("uVel", l.vx, l.vy, l.vz); wea.f("uBox", s.fx, s.fy, weatherZ + l.base, l.half); wea.f("uKind", 0f, l.size, l.len, l.sway); wea.f("uCol", l.r, l.g, l.b, l.a); wea.f("uKind2", l.len, l.blink, l.add ? .8f : 0f, 0f);
            GLES30.glDrawArraysInstanced(GLES30.GL_TRIANGLE_STRIP, 0, 4, Math.round(l.count * weatherK));
        }
    }

    private static void over() { GLES30.glBlendFuncSeparate(GLES30.GL_ONE, GLES30.GL_ONE_MINUS_SRC_ALPHA, GLES30.GL_ZERO, GLES30.GL_ONE_MINUS_SRC_ALPHA); }
    private static void add() { GLES30.glBlendFuncSeparate(GLES30.GL_ONE, GLES30.GL_ONE, GLES30.GL_ONE, GLES30.GL_ONE); }

    void skip() { nOnce = 0; for (int k = 0; k < 3; k++) { rb[k].clear(); rq[k] = 0; } }

    /** Desenha tudo por cima da cena sólida (profundidade testada, mas não gravada). */
    void draw() {
        marks(); build();
        GLES30.glDisable(GLES30.GL_CULL_FACE);
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0]); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, Math.max(40, buf.limit()), buf.limit() > 0 ? buf : null, GLES30.GL_STREAM_DRAW);
        for (int k = 0; k < 3; k++) if (rq[k] > 0) { ByteBuffer b = rb[k]; b.flip(); GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[1 + k]); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, b.limit(), b, GLES30.GL_STREAM_DRAW); }
        over(); lot(GROUND, rDk);
        add(); lot(POOL, rAd);
        over(); lot(AIR, rDk); batch(pSm, 0, cntS);
        add(); lot(AIR, rAd); batch(pAd, cntS, cntA);
        sky();
        for (int k = 0; k < 3; k++) { rb[k].clear(); rq[k] = 0; }
        GLES30.glBindVertexArray(0); GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
    }
}
