package com.rafa.metalracing;

import android.opengl.GLES30;

import java.nio.ByteBuffer;
import java.nio.FloatBuffer;
import java.util.ArrayList;

/**
 * Motor 3D: câmera, luz do sol com mapa de sombras, materiais PBR com reflexo do ambiente, suavização de bordas e brilho.
 * Eixos do jogo: +x vai para a direita e para perto, +y para a esquerda e para perto, z para cima (sistema espelhado: por isso as
 * malhas do Blender são gravadas com y trocado de sinal). Tudo é chamado da thread do jogo, com o contexto GL ativo.
 */
final class Stage {
    static final int T_MAT = 0, T_PROP = 1;

    /** Um objeto a desenhar no quadro. */
    static final class Item {
        Gfx.Mesh m; final float[] node = new float[192]; int nNode; boolean inst;
        int first, count;                                      // trecho dos índices (count 0 = malha toda)
        final float[] paint = new float[3], paint2 = new float[3], slot = new float[3], flash = new float[3], lit = new float[8];
        float wear, soot, heat, hgt, dirt, roll, fade; boolean ghost, peek, cast, props, flip, fol, two; int matO;   // flip: peça espelhada (inverte o lado visível das faces); two: desenha os dois lados de cada superfície; fade: 0..1, some em retícula (só com peek); ghost: só faz sombra
        float bx, by, bz, br;                                  // esfera envolvente (para descartar o que está fora da tela)
        /** Matriz do nó k: linhas (r0, r1, r2) com a translação na 4ª coluna. */
        void node(int k, float a, float b, float c, float x, float d, float e, float f, float y, float g, float h, float i, float z) {
            int o = k * 12; float[] n = node;
            n[o] = a; n[o + 1] = b; n[o + 2] = c; n[o + 3] = x; n[o + 4] = d; n[o + 5] = e; n[o + 6] = f; n[o + 7] = y; n[o + 8] = g; n[o + 9] = h; n[o + 10] = i; n[o + 11] = z;
            if (k >= nNode) nNode = k + 1;
        }
        void place(int k, float x, float y, float z, float yaw, float s) {
            float c = (float) Math.cos(yaw) * s, q = (float) Math.sin(yaw) * s;
            node(k, c, -q, 0f, x, q, c, 0f, y, 0f, 0f, s, z);
        }
        Item reset(Gfx.Mesh mesh) {
            m = mesh; nNode = 0; inst = false; first = count = 0; wear = soot = heat = 0f; hgt = fade = 1f; dirt = roll = 0f; ghost = peek = props = flip = fol = false; matO = 0; cast = two = true; br = 0f;
            for (int i = 0; i < 3; i++) { paint[i] = paint2[i] = slot[i] = .5f; flash[i] = 0f; }
            for (int i = 0; i < 8; i++) lit[i] = 1f;
            return this;
        }
    }

    final Gfx.Files fs;
    int W, H, rw, rh;                    // tela e resolução interna
    int msaa = 4, shadowSize = 2048; float scale = 1f; boolean bloom = true, soft = true;
    float time;
    final ArrayList<Item> pool = new ArrayList<>(); int nItems;

    // luz e ar do cenário atual
    final float[] sun = {-.45f, .29f, .84f}, sunC = {3f, 2.8f, 2.5f}, fog = {.5f, .55f, .6f, .004f}, fogP = {60f, 0f, .3f, 0f};
    float exposure = .9f, envK = 1f, bloomK = 1f, vignette = .35f, saturation = 1.05f, radial = 0f, fade = 1f;
    final float[] lift = {0f, 0f, 0f}, gain = {1f, 1f, 1f}, dirtC = {.25f, .2f, .15f};
    final float[] lightP = new float[24], lightC = new float[24]; int nLights;
    Gfx.Env env;
    int propA, propN, propM; float folLayer = 1f; final float[] cover = {.8f, .82f, .86f};

    // câmera
    final float[] vp = new float[16], eye = new float[3], R = new float[3], U = new float[3], Fw = new float[3]; float camD, p00, p11, ndcX, ndcY, zn, zf, fx, fy, fz;
    private final float[] planes = new float[24], lvp = new float[16], shM = new float[16];
    private float shTexel;

    private Gfx.Prog obj, objPeek, objFol, objMir, depthFol, depth, bright, down, up, fin;
    int matA, matN, noise; private int matM, white;
    private int msFbo, msCol, msDep, shFbo, shTex, emptyVao; private Gfx.Target col; private Gfx.Target[] bl = new Gfx.Target[0];
    private int cw, ch, cs, css; private float csc; private boolean cb;

    Stage(Gfx.Files fs) {
        this.fs = fs;
        Gfx.reset();
        programs();
        matA = Gfx.texArray(fs, "mat_a.tex", true, 0); matN = Gfx.texArray(fs, "mat_n.tex", true, 0);
        noise = Gfx.genTex(GLES30.GL_TEXTURE_2D, GLES30.GL_LINEAR_MIPMAP_LINEAR, GLES30.GL_LINEAR, GLES30.GL_REPEAT);
        ByteBuffer nb = Gfx.readAll(fs, "ruido.raw");
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, 256, 256, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, nb);
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D);
        matM = matTable(Gfx.readAll(fs, "materiais.bin"));
        int[] t = new int[1];
        GLES30.glGenVertexArrays(1, t, 0); emptyVao = t[0];
        Gfx.check("Stage");
    }

    private void programs() {
        String def = soft ? "#define SOFT\n" : "";
        obj = prog("obj", Shaders.OBJ_V, Shaders.OBJ_F, def); objPeek = prog("objPeek", Shaders.OBJ_V, Shaders.OBJ_F, def + "#define PEEK\n"); objFol = prog("objFol", Shaders.OBJ_V, Shaders.OBJ_F, "#define FOL\n");
        depthFol = prog("depthFol", Shaders.DEPTH_V, Shaders.DEPTH_FOL_F, "");
        depth = prog("depth", Shaders.DEPTH_V, Shaders.DEPTH_F, "");
        bright = prog("bright", Shaders.FULL_V, Shaders.BRIGHT_F, ""); down = prog("down", Shaders.FULL_V, Shaders.DOWN_F, "");
        up = prog("up", Shaders.FULL_V, Shaders.UP_F, ""); fin = prog("final", Shaders.FULL_V, Shaders.FINAL_F, "");
    }
    static Gfx.Prog prog(String n, String v, String f, String def) {
        return new Gfx.Prog(n, v.replaceFirst("\n", "\n" + def), f.replaceFirst("\n", "\n" + def));
    }
    /** Refaz os programas de objeto com outro acabamento de sombra (soft). */
    void reprogram(boolean soft) {
        if (soft == this.soft) return;
        this.soft = soft;
        for (Gfx.Prog p : new Gfx.Prog[]{obj, objPeek, objFol, objMir, depthFol, depth, bright, down, up, fin}) if (p != null) GLES30.glDeleteProgram(p.id);
        objMir = null; programs();
    }
    /** Tabela de materiais (NMAT linhas de 4 vec4) numa textura lida no programa de vértices. */
    static int matTable(ByteBuffer b) {
        int t = Gfx.genTex(GLES30.GL_TEXTURE_2D, GLES30.GL_NEAREST, GLES30.GL_NEAREST, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA32F, 4, Shaders.NMAT, 0, GLES30.GL_RGBA, GLES30.GL_FLOAT, b);
        return t;
    }

    void size(int w, int h) { W = w; H = h; }

    // ------------------------------------------------------------------ câmera
    /** Câmera isométrica com leve perspectiva: o ponto (x,y,z) aparece em (ax, ay) da tela (0..1) com ppm pixels por metro. */
    void iso(float x, float y, float z, float ppm, float ax, float ay, float fovDeg) {
        final float el = (float) Math.toRadians(36.7), q = .70710678f, ce = (float) Math.cos(el), se = (float) Math.sin(el);
        camera(x, y, z, ppm, ax, ay, fovDeg, q, -q, 0f, -se * q, -se * q, ce);
    }

    /** Câmera geral: r = direita da tela, u = cima da tela (unitários e perpendiculares). */
    void camera(float x, float y, float z, float ppm, float ax, float ay, float fovDeg, float rx, float ry, float rz, float ux, float uy, float uz) {
        R[0] = rx; R[1] = ry; R[2] = rz; U[0] = ux; U[1] = uy; U[2] = uz;
        Fw[0] = ry * uz - rz * uy; Fw[1] = rz * ux - rx * uz; Fw[2] = rx * uy - ry * ux;   // direita × cima = para dentro da cena (sistema espelhado)
        float tn = (float) Math.tan(Math.toRadians(fovDeg) * .5);
        camD = H * .5f / (ppm * tn);
        fx = x; fy = y; fz = z;
        eye[0] = x - Fw[0] * camD; eye[1] = y - Fw[1] * camD; eye[2] = z - Fw[2] * camD;
        p11 = 1f / tn; p00 = p11 * H / W; ndcX = ax * 2f - 1f; ndcY = 1f - ay * 2f;
        zn = Math.max(camD * .06f, camD - 75f); zf = camD + far;
        float a = (zf + zn) / (zf - zn), b = 2f * zf * zn / (zf - zn);
        float ex = eye[0], ey = eye[1], ez = eye[2];
        float rd = -(rx * ex + ry * ey + rz * ez), ud = -(ux * ex + uy * ey + uz * ez), fd = -(Fw[0] * ex + Fw[1] * ey + Fw[2] * ez);
        float[] m = vp;
        for (int i = 0; i < 4; i++) {
            float rr = i < 3 ? R[i] : rd, uu = i < 3 ? U[i] : ud, ff = i < 3 ? Fw[i] : fd;
            m[i * 4] = p00 * rr + ndcX * ff; m[i * 4 + 1] = p11 * uu + ndcY * ff; m[i * 4 + 2] = a * ff - (i == 3 ? b : 0f); m[i * 4 + 3] = ff;
        }
        for (int k = 0; k < 6; k++) {
            float s = (k & 1) == 0 ? 1f : -1f; int r = k >> 1;
            float A = m[3] + s * m[r], B = m[7] + s * m[4 + r], C = m[11] + s * m[8 + r], D = m[15] + s * m[12 + r], l = (float) Math.sqrt(A * A + B * B + C * C);
            planes[k * 4] = A / l; planes[k * 4 + 1] = B / l; planes[k * 4 + 2] = C / l; planes[k * 4 + 3] = D / l;
        }
    }

    private float far = 160f;
    /** Câmera livre (abertura, pódio, fotos): do olho (ex,ey,ez) para o alvo, que aparece em (ax, ay) da tela; fov vertical em graus. */
    void look(float ex, float ey, float ez, float tx, float ty, float tz, float fov, float ax, float ay) { look(ex, ey, ez, tx, ty, tz, fov, ax, ay, 0f, 0f, 1f); }
    /** A mesma câmera com outra direção "para cima" (vx, vy, vz). */
    void look(float ex, float ey, float ez, float tx, float ty, float tz, float fov, float ax, float ay, float vx, float vy, float vz) {
        float a = tx - ex, b = ty - ey, c = tz - ez, l = (float) Math.sqrt(a * a + b * b + c * c); a /= l; b /= l; c /= l;
        float x = vy * c - vz * b, y = vz * a - vx * c, z = vx * b - vy * a, h = (float) Math.sqrt(x * x + y * y + z * z); if (h < 1e-5f) { x = 1f; y = z = 0f; h = 1f; } x /= h; y /= h; z /= h;   // direita = cima × frente; cima = frente × direita
        far = 900f; camera(tx, ty, tz, H * .5f / (l * (float) Math.tan(Math.toRadians(fov) * .5)), ax, ay, fov, x, y, z, b * z - c * y, c * x - a * z, a * y - b * x); far = 160f;
    }

    boolean open;   // câmera aberta (perseguição, largada, pódio): mostra o horizonte
    /** Na câmera aberta a sombra só cobre as redondezas: diz se a esfera pode entrar nela. */
    boolean shaded(float x, float y, float z, float r) { if (!open) return true; float a = x - eye[0], b = y - eye[1], c = z - eye[2], d = shBox * 1.9f + r; return a * a + b * b + c * c < d * d; }
    boolean visible(float x, float y, float z, float r) {
        if (open) { float a = x - eye[0], b = y - eye[1], c = z - eye[2]; if (r * r < (a * a + b * b + c * c) * 1.1e-4f) return false; }   // pequeno demais para aparecer
        for (int k = 0; k < 6; k++) if (planes[k * 4] * x + planes[k * 4 + 1] * y + planes[k * 4 + 2] * z + planes[k * 4 + 3] < -r) return false;
        return true;
    }

    /** Ponto do mundo → pixels da tela; o[2] = pixels por metro naquela distância. */
    void project(float x, float y, float z, float[] o) {
        float w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
        if (w < .01f) { o[0] = o[1] = -1e5f; o[2] = 0f; return; }
        float cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
        o[0] = (cx / w * .5f + .5f) * W; o[1] = (.5f - cy / w * .5f) * H; o[2] = p11 / w * H * .5f;
    }

    /** Ponto do plano z = zp sob o pixel normalizado (nx, ny em -1..1). */
    private void ground(float nx, float ny, float zp, float[] o) {
        float a = (nx - ndcX) / p00, b = (ny - ndcY) / p11;
        float dx = Fw[0] + R[0] * a + U[0] * b, dy = Fw[1] + R[1] * a + U[1] * b, dz = Fw[2] + R[2] * a + U[2] * b;
        float t = dz < -.05f ? (zp - eye[2]) / dz : 200f;
        t = Math.max(0f, Math.min(t, camD + 90f));
        o[0] = eye[0] + dx * t; o[1] = eye[1] + dy * t; o[2] = eye[2] + dz * t;
    }

    // ------------------------------------------------------------------ montagem do quadro
    void begin(float t) { time = t; nItems = 0; nLights = 0; }
    Item add(Gfx.Mesh m) {
        if (nItems == pool.size()) pool.add(new Item());
        return pool.get(nItems++).reset(m);
    }
    void light(float x, float y, float z, float radius, float r, float g, float b) {
        if (nLights >= 6) return;
        int i = nLights++ * 4;
        lightP[i] = x; lightP[i + 1] = y; lightP[i + 2] = z; lightP[i + 3] = 1f / (radius * radius); lightC[i] = r; lightC[i + 1] = g; lightC[i + 2] = b;
    }

    /** O que mais há para desenhar (pista, chão, partículas), em cada etapa. */
    interface Extra { void shadow(Stage s, float[] lightVp); void solid(Stage s); void blend(Stage s); default void back(Stage s) { } }

    private final float[] tmp = new float[3];
    float shZ0 = -2f, shZ1 = 14f, shBox;   // shBox > 0: as sombras cobrem só um quadrado de lado 2·shBox em volta do foco

    private void fitShadow() {
        float lx = sun[0], ly = sun[1], lz = sun[2], l = (float) Math.sqrt(lx * lx + ly * ly + lz * lz); lx /= l; ly /= l; lz /= l;
        float ax = -ly, ay = lx, al = (float) Math.sqrt(ax * ax + ay * ay); if (al < .01f) { ax = 1f; ay = 0f; al = 1f; } ax /= al; ay /= al;       // eixo horizontal
        float bx = ly * 0f - lz * ay, by = lz * ax - lx * 0f, bz = lx * ay - ly * ax;                                                             // L × a
        float a0 = 1e9f, a1 = -1e9f, b0 = 1e9f, b1 = -1e9f, c0 = 1e9f, c1 = -1e9f;
        for (int k = 0; k < 8; k++) {
            if (shBox > 0f) { tmp[0] = fx + ((k & 1) == 0 ? -shBox : shBox); tmp[1] = fy + ((k & 2) == 0 ? -shBox : shBox); tmp[2] = (k & 4) == 0 ? shZ0 : shZ1; }
            else ground((k & 1) == 0 ? -1f : 1f, (k & 2) == 0 ? -1f : 1f, fz + ((k & 4) == 0 ? shZ0 : shZ1), tmp);
            float a = tmp[0] * ax + tmp[1] * ay, b = tmp[0] * bx + tmp[1] * by + tmp[2] * bz, c = tmp[0] * lx + tmp[1] * ly + tmp[2] * lz;
            a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
        }
        float sa = (float) Math.ceil((a1 - a0) / 4f + .5f) * 4f, sb = (float) Math.ceil((b1 - b0) / 4f + .5f) * 4f;   // tamanho em degraus e centro preso à grade: a sombra não treme
        float ta = sa / css, tb = sb / css;
        float ca = Math.round((a0 + a1) * .5f / ta) * ta, cb = Math.round((b0 + b1) * .5f / tb) * tb;
        float z0 = c0 - 12f, z1 = c1 + 45f;
        shTexel = Math.max(ta, tb);
        float[] m = lvp;
        m[0] = 2f / sa * ax; m[4] = 2f / sa * ay; m[8] = 0f; m[12] = -2f * ca / sa;
        m[1] = 2f / sb * bx; m[5] = 2f / sb * by; m[9] = 2f / sb * bz; m[13] = -2f * cb / sb;
        float k = -2f / (z1 - z0); m[2] = k * lx; m[6] = k * ly; m[10] = k * lz; m[14] = 1f + 2f * z0 / (z1 - z0); // perto da luz = -1
        m[3] = m[7] = m[11] = 0f; m[15] = 1f;
        m[14] = 2f * z1 / (z1 - z0) - 1f;
        for (int c = 0; c < 4; c++) for (int r = 0; r < 3; r++) shM[c * 4 + r] = m[c * 4 + r] * .5f + (c == 3 ? .5f : 0f);
        shM[3] = shM[7] = shM[11] = 0f; shM[15] = 1f;
    }

    /** Uniformes comuns de luz para um programa que usa Shaders.LIGHT. Unidades 0..3: cor, relevo, ambiente, sombra; 4: ruído. */
    void frame(Gfx.Prog p) {
        p.use();
        p.m4("uVP", vp); p.f("uCam", eye[0], eye[1], eye[2]);
        float l = (float) Math.sqrt(sun[0] * sun[0] + sun[1] * sun[1] + sun[2] * sun[2]);
        p.f("uSun", sun[0] / l, sun[1] / l, sun[2] / l); p.f("uSunC", sunC[0], sunC[1], sunC[2]);
        p.v3("uSH", 9, env.sh); p.f("uExp", exposure); p.f("uEnvK", envK); p.f("uTime", time);
        p.f("uFog", fog[0], fog[1], fog[2], fog[3]); p.f("uFogP", camD + fogP[0], fogP[1], fogP[2], fogP[3]);
        p.m4("uShM", shM); p.f("uShS", css > 1 ? css : 0f, css > 1 ? 1f / css : 0f, Math.max(.02f, shTexel * 1.1f));
        p.v4("uLp", 6, lightP); p.v4("uLc", 6, lightC); p.i("uNL", nLights);
        p.i("uAlb", 0); p.i("uNrm", 1); p.i("uEnv", 2); p.i("uShadow", 3); p.i("uNoise", 4); p.i("uMt", 8);
    }
    static void bind(int unit, int target, int tex) { GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + unit); GLES30.glBindTexture(target, tex); }
    void bindCommon() {
        bind(2, GLES30.GL_TEXTURE_CUBE_MAP, env.tex); bind(3, GLES30.GL_TEXTURE_2D, shTex); bind(4, GLES30.GL_TEXTURE_2D, noise); bind(8, GLES30.GL_TEXTURE_2D, matM);
        bind(0, GLES30.GL_TEXTURE_2D_ARRAY, matA); bind(1, GLES30.GL_TEXTURE_2D_ARRAY, matN);
    }

    void render(Extra ex, float[] clear) { render(ex, clear, 0); }

    /** Desenha o quadro completo no framebuffer de saída. */
    void render(Extra ex, float[] clear, int outFbo) {
        targets();
        GLES30.glDisable(GLES30.GL_BLEND); GLES30.glEnable(GLES30.GL_DEPTH_TEST); GLES30.glDepthFunc(GLES30.GL_LEQUAL); GLES30.glDepthMask(true);
        GLES30.glEnable(GLES30.GL_CULL_FACE); GLES30.glCullFace(GLES30.GL_BACK); GLES30.glDisable(GLES30.GL_SCISSOR_TEST);
        if (css > 1) {
            fitShadow();
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shFbo);
            GLES30.glViewport(0, 0, css, css);
            GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT);
            GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL); GLES30.glPolygonOffset(1.6f, 3f);
            depth.use(); depth.m4("uVP", lvp);
            drawItems(depth, true);
            if (hasFol()) { depthFol.use(); depthFol.m4("uVP", lvp); depthFol.i("uAlb", 0); depthFol.f("uLayer", folLayer); bind(0, GLES30.GL_TEXTURE_2D_ARRAY, propA); GLES30.glDisable(GLES30.GL_CULL_FACE); drawItems(depthFol, true); GLES30.glEnable(GLES30.GL_CULL_FACE); depth.use(); }
            if (ex != null) ex.shadow(this, lvp);
            GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL);
        }
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, msFbo != 0 ? msFbo : col.fbo);
        GLES30.glViewport(0, 0, rw, rh);
        GLES30.glClearColor(tone(clear[0]), tone(clear[1]), tone(clear[2]), 0f);
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
        bindCommon();
        if (ex != null) ex.back(this);
        objects();
        if (ex != null) {
            ex.solid(this);
            GLES30.glEnable(GLES30.GL_BLEND); GLES30.glDepthMask(false);
            ex.blend(this);
            GLES30.glDisable(GLES30.GL_BLEND); GLES30.glDepthMask(true);
        }
        GLES30.glBindVertexArray(emptyVao);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST); GLES30.glDisable(GLES30.GL_CULL_FACE);
        if (msFbo != 0) {
            GLES30.glBindFramebuffer(GLES30.GL_READ_FRAMEBUFFER, msFbo); GLES30.glBindFramebuffer(GLES30.GL_DRAW_FRAMEBUFFER, col.fbo);
            GLES30.glBlitFramebuffer(0, 0, rw, rh, 0, 0, rw, rh, GLES30.GL_COLOR_BUFFER_BIT, GLES30.GL_NEAREST);
            GLES30.glInvalidateFramebuffer(GLES30.GL_READ_FRAMEBUFFER, 2, new int[]{GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_DEPTH_ATTACHMENT}, 0);
        } else GLES30.glInvalidateFramebuffer(GLES30.GL_FRAMEBUFFER, 1, new int[]{GLES30.GL_DEPTH_ATTACHMENT}, 0);
        if (bl.length > 0) {
            pass(bright, bl[0], col, 1f);
            for (int i = 1; i < bl.length; i++) pass(down, bl[i], bl[i - 1], .5f);
            GLES30.glEnable(GLES30.GL_BLEND); GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE);
            for (int i = bl.length - 1; i > 0; i--) { up.use(); up.f("uK", .85f); pass(up, bl[i - 1], bl[i], 1f); }
            GLES30.glDisable(GLES30.GL_BLEND);
        }
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, outFbo);
        GLES30.glViewport(0, 0, W, H);
        fin.use(); fin.i("uT", 0); fin.i("uB", 1);
        bind(1, GLES30.GL_TEXTURE_2D, bl.length > 0 ? bl[0].tex : white); bind(0, GLES30.GL_TEXTURE_2D, col.tex);
        fin.f("uBk", bl.length > 0 ? bloomK : 0f); fin.f("uRad", radial); fin.f("uVig", vignette); fin.f("uLift", lift[0], lift[1], lift[2]); fin.f("uGain", gain[0], gain[1], gain[2]);
        fin.f("uSat", saturation); fin.f("uFade", fade); fin.f("uAA", msFbo == 0 ? 1f / rw : 0f, 1f / rh);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
        GLES30.glBindVertexArray(0);
    }

    /** A mesma curva de cor dos materiais, para o fundo combinar com a névoa. */
    private float tone(float c) { c *= exposure; c = (c * (2.51f * c + .03f)) / (c * (2.43f * c + .59f) + .14f); return (float) Math.pow(Math.max(0f, Math.min(1f, c)), .4545); }
    private void pass(Gfx.Prog p, Gfx.Target to, Gfx.Target from, float k) {
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, to.fbo);
        GLES30.glViewport(0, 0, to.w, to.h);
        p.use(); p.i("uT", 0); p.f("uPx", k / from.w, k / from.h);
        bind(0, GLES30.GL_TEXTURE_2D, from.tex);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
    }

    void fullscreen() { GLES30.glBindVertexArray(emptyVao); GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3); }
    final float[] peek = {0f, 0f, 0f, 0f}; boolean win;   // janela aberta em torno do carro
    private boolean hasFol() { for (int i = 0; i < nItems; i++) if (pool.get(i).fol) return true; return false; }

    private void objects() {
        frame(obj);
        drawItems(obj, false);
        boolean any = false;
        for (int i = 0; i < nItems && !any; i++) any = pool.get(i).peek;
        if (hasFol()) { frame(objFol); GLES30.glDisable(GLES30.GL_CULL_FACE); drawItems(objFol, false); GLES30.glEnable(GLES30.GL_CULL_FACE); }
        if (any) { frame(objPeek); objPeek.f("uPeek", peek[0] * rw / W, rh - peek[1] * rh / H, win ? peek[2] * rh / H : 0f, peek[3]); GLES30.glDisable(GLES30.GL_CULL_FACE); drawItems(objPeek, false); GLES30.glEnable(GLES30.GL_CULL_FACE); }
    }

    private boolean mir; private final float[] vp0 = new float[16];
    /** Reflexo no piso: redesenha os objetos espelhados no plano z = z0. O alfa guarda a força do reflexo (k no piso, caindo com a altura), para o fundo ser misturado por ele. */
    void mirror(float z0, float k, float fall) {
        if (objMir == null) { objMir = prog("objMir", Shaders.OBJ_V, Shaders.OBJ_F, "#define MIR\n"); }
        System.arraycopy(vp, 0, vp0, 0, 16); float ez = eye[2];
        for (int r = 0; r < 4; r++) { vp[8 + r] = -vp0[8 + r]; vp[12 + r] = vp0[12 + r] + 2f * z0 * vp0[8 + r]; }
        eye[2] = 2f * z0 - ez;
        frame(objMir); objMir.f("uMir", z0, k, fall);
        mir = true; GLES30.glFrontFace(GLES30.GL_CW); drawItems(objMir, false); GLES30.glFrontFace(GLES30.GL_CCW); mir = false;
        System.arraycopy(vp0, 0, vp, 0, 16); eye[2] = ez;
    }

    private void drawItems(Gfx.Prog p, boolean shadow) {
        int uN = p.u("uNode"), uS = p.u("uScale"), uI = p.u("uInst"), uP = p.u("uPaint"), uP2 = p.u("uPaint2"), uSl = p.u("uSlot"), uL = p.u("uLit"), uD = p.u("uDirt"), uC = p.u("uCond"), uF = p.u("uFlash"), uR = p.u("uRoll"), uM = p.u("uMatO"), uFd = p == objPeek ? p.u("uFade") : -1;
        boolean pk = p == objPeek, props = false, flip = false, fo = p == objFol || p == depthFol, cull = true, auto = !shadow && !pk && !fo; int lastM = -1; if (!shadow) p.f("uCover", cover[0], cover[1], cover[2]);
        for (int i = 0; i < nItems; i++) {
            Item t = pool.get(i);
            int c = t.count > 0 ? t.count : t.m.count - t.first; if (c <= 0) continue;   // nunca lê índices além do fim da malha
            if (t.fol != fo || (shadow ? !t.cast || t.br > 0f && !shaded(t.bx, t.by, t.bz, t.br) : t.peek != pk && !fo || t.ghost)) continue;
            if (!shadow && t.br > 0f && !visible(t.bx, t.by, t.bz, t.br)) continue;
            if (t.flip != flip) { flip = t.flip; GLES30.glFrontFace(flip != mir ? GLES30.GL_CW : GLES30.GL_CCW); }
            if (auto && t.two == cull) { cull = !cull; if (cull) GLES30.glEnable(GLES30.GL_CULL_FACE); else GLES30.glDisable(GLES30.GL_CULL_FACE); }
            GLES30.glBindVertexArray(t.m.vao);
            GLES30.glUniform4fv(uN, t.nNode * 3, t.node, 0);
            GLES30.glUniform1f(uS, t.m.scale); GLES30.glUniform1i(uI, t.inst ? 1 : 0);
            if (!shadow) {
                if (t.props != props) {
                    props = t.props;
                    bind(0, GLES30.GL_TEXTURE_2D_ARRAY, props ? propA : matA); bind(1, GLES30.GL_TEXTURE_2D_ARRAY, props ? propN : matN); bind(8, GLES30.GL_TEXTURE_2D, props ? propM : matM);
                }
                if (t.matO != lastM) { lastM = t.matO; GLES30.glUniform1i(uM, lastM); }
                GLES30.glUniform3fv(uP, 1, t.paint, 0); GLES30.glUniform3fv(uP2, 1, t.paint2, 0); GLES30.glUniform3fv(uSl, 1, t.slot, 0); GLES30.glUniform1fv(uL, 8, t.lit, 0);
                GLES30.glUniform4f(uD, dirtC[0], dirtC[1], dirtC[2], t.dirt); GLES30.glUniform4f(uC, t.wear, t.soot, t.heat, t.hgt); GLES30.glUniform3fv(uF, 1, t.flash, 0); GLES30.glUniform1f(uR, t.roll); if (pk) GLES30.glUniform1f(uFd, t.fade);
            }
            if (t.inst) GLES30.glDrawElementsInstanced(GLES30.GL_TRIANGLES, c, GLES30.GL_UNSIGNED_SHORT, t.first * 2, t.nNode);
            else GLES30.glDrawElements(GLES30.GL_TRIANGLES, c, GLES30.GL_UNSIGNED_SHORT, t.first * 2);
        }
        if (flip) GLES30.glFrontFace(mir ? GLES30.GL_CW : GLES30.GL_CCW);
        if (!cull) GLES30.glEnable(GLES30.GL_CULL_FACE);
        if (props) { bind(0, GLES30.GL_TEXTURE_2D_ARRAY, matA); bind(1, GLES30.GL_TEXTURE_2D_ARRAY, matN); bind(8, GLES30.GL_TEXTURE_2D, matM); }
    }

    // ------------------------------------------------------------------ telas internas
    private void targets() {
        if (cw == W && ch == H && csc == scale && cs == msaa && css == shadowSize && cb == bloom && col != null) return;
        freeTargets();
        cw = W; ch = H; csc = scale; cs = msaa; css = shadowSize; cb = bloom;
        rw = Math.max(16, Math.round(W * scale)); rh = Math.max(16, Math.round(H * scale));
        col = new Gfx.Target(rw, rh, GLES30.GL_RGBA8, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, GLES30.GL_LINEAR);
        int[] t = new int[2];
        int samples = msaa;
        if (samples > 1) { GLES30.glGetIntegerv(GLES30.GL_MAX_SAMPLES, t, 0); samples = Math.min(samples, Math.max(1, t[0])); }
        GLES30.glGenRenderbuffers(2, t, 0); msCol = t[0]; msDep = t[1];
        if (samples > 1) {
            GLES30.glGenFramebuffers(1, t, 0); msFbo = t[0];
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, msFbo);
            GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, msCol); GLES30.glRenderbufferStorageMultisample(GLES30.GL_RENDERBUFFER, samples, GLES30.GL_RGBA8, rw, rh);
            GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_RENDERBUFFER, msCol);
            GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, msDep); GLES30.glRenderbufferStorageMultisample(GLES30.GL_RENDERBUFFER, samples, GLES30.GL_DEPTH_COMPONENT24, rw, rh);
        } else {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, col.fbo);
            GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, msDep); GLES30.glRenderbufferStorage(GLES30.GL_RENDERBUFFER, GLES30.GL_DEPTH_COMPONENT24, rw, rh);
        }
        GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_RENDERBUFFER, msDep);
        Gfx.Target.done("cena");
        if (bloom) {
            int n = 5, w = rw / 2, h = rh / 2;
            bl = new Gfx.Target[n];
            for (int i = 0; i < n; i++) { bl[i] = new Gfx.Target(Math.max(2, w), Math.max(2, h), GLES30.GL_RGBA8, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, GLES30.GL_LINEAR); w /= 2; h /= 2; }
        }
        if (css > 1) {
            shTex = Gfx.genTex(GLES30.GL_TEXTURE_2D, GLES30.GL_LINEAR, GLES30.GL_LINEAR, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_COMPARE_MODE, GLES30.GL_COMPARE_REF_TO_TEXTURE);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_COMPARE_FUNC, GLES30.GL_LEQUAL);
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24, css, css, 0, GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null);
            GLES30.glGenFramebuffers(1, t, 0); shFbo = t[0];
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shFbo);
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_TEXTURE_2D, shTex, 0);
            GLES30.glDrawBuffers(1, new int[]{GLES30.GL_NONE}, 0); GLES30.glReadBuffer(GLES30.GL_NONE);
            Gfx.Target.done("sombra");
        } else {   // sem sombras: uma textura de 1 ponto mantém o amostrador válido
            shTex = Gfx.genTex(GLES30.GL_TEXTURE_2D, GLES30.GL_NEAREST, GLES30.GL_NEAREST, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_COMPARE_MODE, GLES30.GL_COMPARE_REF_TO_TEXTURE);
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24, 1, 1, 0, GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null);
        }
        if (white == 0) {
            white = Gfx.genTex(GLES30.GL_TEXTURE_2D, GLES30.GL_NEAREST, GLES30.GL_NEAREST, GLES30.GL_CLAMP_TO_EDGE);
            ByteBuffer b = Gfx.direct(4); b.putInt(0, -1);
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, 1, 1, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, b);
        }
        Gfx.check("telas");
    }
    private void freeTargets() {
        if (col != null) col.free(); col = null;
        for (Gfx.Target b : bl) b.free(); bl = new Gfx.Target[0];
        if (msFbo != 0) GLES30.glDeleteFramebuffers(1, new int[]{msFbo}, 0); msFbo = 0;
        if (msCol != 0) GLES30.glDeleteRenderbuffers(2, new int[]{msCol, msDep}, 0); msCol = msDep = 0;
        if (shFbo != 0) GLES30.glDeleteFramebuffers(1, new int[]{shFbo}, 0); shFbo = 0;
        Gfx.delTex(shTex); shTex = 0;
    }
}
