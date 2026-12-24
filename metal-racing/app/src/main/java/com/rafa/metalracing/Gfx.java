package com.rafa.metalracing;

import android.opengl.GLES30;

import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.HashMap;

/** Peças básicas do motor 3D (OpenGL ES 3.0): arquivos de dados, programas, texturas, malhas e telas auxiliares. */
final class Gfx {
    private Gfx() { }

    /** De onde vêm os arquivos de dados: assets no aparelho, uma pasta nos testes. */
    interface Files { InputStream open(String name) throws IOException; }

    static final class Fail extends RuntimeException { Fail(String m) { super(m); } }

    /** Quantos arquivos e programas já foram carregados: move a barra de progresso. */
    static volatile int done;

    static ByteBuffer direct(int bytes) { return ByteBuffer.allocateDirect(bytes).order(ByteOrder.nativeOrder()); }
    static FloatBuffer floats(int n) { return direct(n * 4).asFloatBuffer(); }

    static ByteBuffer readAll(Files fs, String name) {
        done++;
        try (InputStream in = fs.open(name)) {
            byte[] t = new byte[Math.max(65536, in.available() + 16)]; int n = 0;
            for (int k; (k = in.read(t, n, t.length - n)) > 0; ) { n += k; if (n == t.length) t = java.util.Arrays.copyOf(t, n * 2); }
            if (n > 12 && t[0] == 'M' && t[1] == 'R' && t[2] == 'Z' && t[3] == '2') { t = unpack(t); n = t.length; }
            ByteBuffer b = direct(n); b.put(t, 0, n); b.flip();
            return b.order(ByteOrder.LITTLE_ENDIAN);
        } catch (IOException e) { throw new Fail("arquivo " + name + ": " + e); }
    }
    private static int i32(byte[] b, int o) { return b[o] & 255 | (b[o + 1] & 255) << 8 | (b[o + 2] & 255) << 16 | b[o + 3] << 24; }
    /** Desfaz a arrumação de arte/compacta.py (colunas e diferenças, que o APK comprime muito melhor). */
    private static byte[] unpack(byte[] s) {
        byte[] d = new byte[i32(s, 4)]; int ns = i32(s, 8), p = 12 + ns * 12, o = 0;
        for (int g = 0; g < ns; g++) {
            int kind = i32(s, 12 + g * 12), st = i32(s, 16 + g * 12), n = i32(s, 20 + g * 12);
            if (kind == 0) System.arraycopy(s, p, d, o, n);
            else if (kind == 3) { int c = n / st; for (int k = 0; k < st; k++) for (int i = 0, a = p + k * c, w = o + k; i < c; i++, w += st) d[w] = s[a + i]; }
            else if (kind == 1) { int c = n / st; for (int k = 0; k < st; k += 2) for (int i = 0, a = p + k * c, w = o + k, v = 0; i < c; i++, w += st) { v += s[a + i] & 255 | (s[a + c + i] & 255) << 8; d[w] = (byte) v; d[w + 1] = (byte) (v >> 8); } }
            else { int c = n / 2; for (int i = 0, w = o, v = 0; i < c; i++, w += 2) { int z = s[p + i] & 255 | (s[p + c + i] & 255) << 8; v += (z >>> 1) ^ -(z & 1); d[w] = (byte) v; d[w + 1] = (byte) (v >> 8); } }
            p += n; o += n;
        }
        return d;
    }

    static void check(String where) {
        int e = GLES30.glGetError();
        if (e != 0) throw new Fail(where + ": erro GL 0x" + Integer.toHexString(e));
    }

    // ------------------------------------------------------------------ programas
    static final class Prog {
        final int id; final String name;
        private final HashMap<String, Integer> loc = new HashMap<>();
        Prog(String name, String vs, String fs) {
            this.name = name; done++;
            int v = shader(GLES30.GL_VERTEX_SHADER, vs, name), f = shader(GLES30.GL_FRAGMENT_SHADER, fs, name);
            id = GLES30.glCreateProgram();
            GLES30.glAttachShader(id, v); GLES30.glAttachShader(id, f);
            GLES30.glLinkProgram(id);
            int[] ok = new int[1];
            GLES30.glGetProgramiv(id, GLES30.GL_LINK_STATUS, ok, 0);
            if (ok[0] == 0) throw new Fail("programa " + name + ": " + GLES30.glGetProgramInfoLog(id));
            GLES30.glDeleteShader(v); GLES30.glDeleteShader(f);
        }
        private static int shader(int type, String src, String name) {
            int s = GLES30.glCreateShader(type);
            GLES30.glShaderSource(s, src);
            GLES30.glCompileShader(s);
            int[] ok = new int[1];
            GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0);
            if (ok[0] == 0) throw new Fail("shader " + name + ": " + GLES30.glGetShaderInfoLog(s));
            return s;
        }
        int u(String n) {
            Integer l = loc.get(n);
            if (l == null) { l = GLES30.glGetUniformLocation(id, n); loc.put(n, l); }
            return l;
        }
        void use() { GLES30.glUseProgram(id); }
        void i(String n, int v) { GLES30.glUniform1i(u(n), v); }
        void f(String n, float v) { GLES30.glUniform1f(u(n), v); }
        void f(String n, float a, float b) { GLES30.glUniform2f(u(n), a, b); }
        void f(String n, float a, float b, float c) { GLES30.glUniform3f(u(n), a, b, c); }
        void f(String n, float a, float b, float c, float d) { GLES30.glUniform4f(u(n), a, b, c, d); }
        void v3(String n, int count, float[] v) { GLES30.glUniform3fv(u(n), count, v, 0); }
        void v4(String n, int count, float[] v) { GLES30.glUniform4fv(u(n), count, v, 0); }
        void m4(String n, float[] v) { GLES30.glUniformMatrix4fv(u(n), 1, false, v, 0); }
    }

    // ------------------------------------------------------------------ texturas
    private static float aniso = -1f;
    private static float aniso() {
        if (aniso < 0f) {
            String e = GLES30.glGetString(GLES30.GL_EXTENSIONS);
            aniso = e != null && e.contains("GL_EXT_texture_filter_anisotropic") ? 4f : 1f;
        }
        return aniso;
    }
    /** O contexto foi refeito: esquece o que valia para o anterior. */
    static void reset() { aniso = -1f; }

    static int genTex(int target, int min, int mag, int wrap) {
        int[] t = new int[1];
        GLES30.glGenTextures(1, t, 0);
        GLES30.glBindTexture(target, t[0]);
        GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_MIN_FILTER, min);
        GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_MAG_FILTER, mag);
        GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_WRAP_S, wrap);
        GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_WRAP_T, wrap);
        return t[0];
    }

    /** Textura em camadas (.tex: ETC2 com todos os níveis já prontos). skip = quantos níveis maiores deixar de fora (aparelhos fracos). */
    static int texArray(Files fs, String name, boolean repeat, int skip) {
        ByteBuffer b = readAll(fs, name);
        if (b.getInt() != 0x5854524D) throw new Fail(name + ": formato");
        int fmt = b.getInt(), w = b.getInt(), h = b.getInt(), layers = b.getInt(), levels = b.getInt();
        int t = genTex(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_LINEAR_MIPMAP_LINEAR, GLES30.GL_LINEAR, repeat ? GLES30.GL_REPEAT : GLES30.GL_CLAMP_TO_EDGE);
        if (aniso() > 1f) GLES30.glTexParameterf(GLES30.GL_TEXTURE_2D_ARRAY, 0x84FE, aniso());
        GLES30.glTexStorage3D(GLES30.GL_TEXTURE_2D_ARRAY, levels - skip, fmt, Math.max(1, w >> skip), Math.max(1, h >> skip), layers);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_MAX_LEVEL, levels - 1 - skip);
        for (int l = 0; l < levels; l++) {      // uma camada por vez: é o caminho mais usado (e mais bem testado) nos aparelhos
            int size = b.getInt(), at = b.position(), one = size / layers;
            for (int k = 0; k < layers && l >= skip; k++) {
                b.limit(at + (k + 1) * one).position(at + k * one);
                GLES30.glCompressedTexSubImage3D(GLES30.GL_TEXTURE_2D_ARRAY, l - skip, 0, 0, k, Math.max(1, w >> l), Math.max(1, h >> l), 1, fmt, one, b);
            }
            b.limit(b.capacity()).position(at + size);
        }
        check(name);
        return t;
    }

    /** Monta uma textura em camadas a partir de vários arquivos de uma camada (mesmo tamanho e formato). */
    static int texStack(Files fs, java.util.List<String> names, String suf) {
        int t = genTex(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_LINEAR_MIPMAP_LINEAR, GLES30.GL_LINEAR, GLES30.GL_REPEAT);
        if (aniso() > 1f) GLES30.glTexParameterf(GLES30.GL_TEXTURE_2D_ARRAY, 0x84FE, Math.min(4f, aniso()));
        for (int k = 0; k < names.size(); k++) {
            ByteBuffer b = readAll(fs, names.get(k) + suf);
            if (b.getInt() != 0x5854524D) throw new Fail(names.get(k) + ": formato");
            int fmt = b.getInt(), w = b.getInt(), h = b.getInt(); b.getInt(); int levels = b.getInt();
            if (k == 0) { GLES30.glTexStorage3D(GLES30.GL_TEXTURE_2D_ARRAY, levels, fmt, w, h, names.size()); GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D_ARRAY, GLES30.GL_TEXTURE_MAX_LEVEL, levels - 1); }
            for (int l = 0; l < levels; l++) {
                int size = b.getInt(), p = b.position(); b.limit(p + size);
                GLES30.glCompressedTexSubImage3D(GLES30.GL_TEXTURE_2D_ARRAY, l, 0, 0, k, Math.max(1, w >> l), Math.max(1, h >> l), 1, fmt, size, b);
                b.limit(b.capacity()); b.position(p + size);
            }
        }
        check("pilha " + suf);
        return t;
    }

    /** Ambiente (.env): cubemap pré-filtrado + luz difusa em harmônicos esféricos. */
    static final class Env {
        int tex, levels; final float[] sh = new float[27];
        Env(Files fs, String name) {
            ByteBuffer b = readAll(fs, name);
            if (b.getInt() != 0x4E45524D) throw new Fail(name + ": formato");
            int n = b.getInt(); levels = b.getInt();
            for (int i = 0; i < 27; i++) sh[i] = b.getFloat();
            tex = genTex(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_LINEAR_MIPMAP_LINEAR, GLES30.GL_LINEAR, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MAX_LEVEL, levels - 1);
            for (int l = 0; l < levels; l++) {
                int s = n >> l, sz = s * s * 4;
                for (int f = 0; f < 6; f++) {
                    GLES30.glTexImage2D(GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + f, l, GLES30.GL_RGB9_E5, s, s, 0, GLES30.GL_RGB, GLES30.GL_UNSIGNED_INT_5_9_9_9_REV, b);
                    b.position(b.position() + sz);
                }
            }
            check(name);
        }
        void free() { delTex(tex); tex = 0; }
    }

    static void delTex(int... t) { for (int x : t) if (x != 0) GLES30.glDeleteTextures(1, new int[]{x}, 0); }

    // ------------------------------------------------------------------ malhas
    static final int STRIDE = 20;
    /** Tipos de nó (parte que se move) e de ponto de encaixe gravados no arquivo da malha. */
    static final int N_BODY = 0, N_WHEEL = 1, N_SPIN = 2, N_ROD = 3, N_HOOD = 4;

    /**
     * Malha com vértices de 20 bytes: posição (3 × int16) + desgaste, normal (3 × int8), uv (2 × int16, em 1/256) e índices
     * de material, nó, oclusão e reserva (4 × uint8).
     */
    static final class Mesh {
        int vao, vbo, ibo, count, verts; float scale = 1f;
        final float[] box = new float[6];
        int nNodes = 1; int[] nType = {0}; float[] nPar = new float[8];      // por nó: tipo e {x,y,z,raio,a,b,c,d}
        int nAnch; int[] aType; float[] aPar;                                // por encaixe: tipo e {x,y,z,dx,dy,dz,tam}
        int[] gStart, gCount;                                                // grupos opcionais de triângulos (0 = sempre)
        Mesh() { }
        Mesh(Files fs, String name) { this(readAll(fs, name), name); }
        /** Malha a partir do arquivo já lido (a leitura pode ter sido feita em outra thread). */
        Mesh(ByteBuffer b, String name) {
            if (b.getInt() != 0x314D524D) throw new Fail(name + ": formato");
            verts = b.getInt(); count = b.getInt(); nNodes = b.getInt(); nAnch = b.getInt(); int ng = b.getInt();
            scale = b.getFloat();
            for (int i = 0; i < 6; i++) box[i] = b.getFloat();
            nType = new int[nNodes]; nPar = new float[nNodes * 8];
            for (int i = 0; i < nNodes; i++) { nType[i] = b.getInt(); for (int k = 0; k < 8; k++) nPar[i * 8 + k] = b.getFloat(); }
            aType = new int[nAnch]; aPar = new float[nAnch * 7];
            for (int i = 0; i < nAnch; i++) { aType[i] = b.getInt(); for (int k = 0; k < 7; k++) aPar[i * 7 + k] = b.getFloat(); }
            gStart = new int[ng]; gCount = new int[ng];
            for (int i = 0; i < ng; i++) { gStart[i] = b.getInt(); gCount[i] = b.getInt(); }
            int vb = verts * STRIDE, p = b.position();
            upload(slice(b, p, vb), vb, slice(b, p + vb, count * 2), count * 2, GLES30.GL_STATIC_DRAW);
        }
        /** Primeiro encaixe do tipo t (índice) ou -1. */
        int anchor(int t) { for (int i = 0; i < nAnch; i++) if (aType[i] == t) return i; return -1; }

        void upload(ByteBuffer v, int vb, ByteBuffer ix, int ib, int usage) {
            int[] t = new int[2];
            GLES30.glGenVertexArrays(1, t, 0); vao = t[0];
            GLES30.glGenBuffers(2, t, 0); vbo = t[0]; ibo = t[1];
            GLES30.glBindVertexArray(vao);
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo);
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, vb, v, usage);
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, ibo);
            GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, ib, ix, usage);
            GLES30.glEnableVertexAttribArray(0); GLES30.glVertexAttribPointer(0, 4, GLES30.GL_SHORT, true, STRIDE, 0);
            GLES30.glEnableVertexAttribArray(1); GLES30.glVertexAttribPointer(1, 4, GLES30.GL_BYTE, true, STRIDE, 8);
            GLES30.glEnableVertexAttribArray(2); GLES30.glVertexAttribPointer(2, 2, GLES30.GL_SHORT, false, STRIDE, 12);
            GLES30.glEnableVertexAttribArray(3); GLES30.glVertexAttribIPointer(3, 4, GLES30.GL_UNSIGNED_BYTE, STRIDE, 16);
            GLES30.glBindVertexArray(0);
        }
        void free() {
            if (vao == 0) return;
            GLES30.glDeleteVertexArrays(1, new int[]{vao}, 0); GLES30.glDeleteBuffers(2, new int[]{vbo, ibo}, 0);
            vao = 0;
        }
    }

    static ByteBuffer slice(ByteBuffer b, int pos, int len) {
        ByteBuffer d = b.duplicate(); d.position(pos); d.limit(pos + len);
        return d.slice().order(ByteOrder.nativeOrder());
    }

    /** Construtor de malhas em tempo de execução (pista, muretas, estruturas), no mesmo formato das malhas prontas. */
    static final class Builder {
        ByteBuffer v = direct(1 << 16), ix = direct(1 << 15); int verts, count; float scale;
        float minx = 1e9f, miny = 1e9f, minz = 1e9f, maxx = -1e9f, maxy = -1e9f, maxz = -1e9f;
        final float ox, oy, oz;   // origem: as posições são guardadas em relação a ela
        Builder(float ox, float oy, float oz, float range) { this.ox = ox; this.oy = oy; this.oz = oz; scale = range; }
        static ByteBuffer grow(ByteBuffer b, int need) {
            if (b.remaining() >= need) return b;
            ByteBuffer c = direct(b.capacity() * 2); b.flip(); c.put(b); return c;
        }
        private static short s16(float f) { return (short) Math.round(Math.max(-1f, Math.min(1f, f)) * 32767f); }
        static byte s8(float f) { return (byte) Math.round(Math.max(-1f, Math.min(1f, f)) * 127f); }
        int vert(float x, float y, float z, float nx, float ny, float nz, float u, float w, int mat, int node, float ao, float wear) {
            v = grow(v, STRIDE);
            v.putShort(s16((x - ox) / scale)).putShort(s16((y - oy) / scale)).putShort(s16((z - oz) / scale)).putShort(s16(wear));
            v.put(s8(nx)).put(s8(ny)).put(s8(nz)).put((byte) 0);
            v.putShort((short) Math.round(Math.max(-32767, Math.min(32767, u * 256f)))).putShort((short) Math.round(Math.max(-32767, Math.min(32767, w * 256f))));
            v.put((byte) mat).put((byte) node).put((byte) Math.round(Math.max(0f, Math.min(1f, ao)) * 255f)).put((byte) 0);
            minx = Math.min(minx, x); miny = Math.min(miny, y); minz = Math.min(minz, z); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); maxz = Math.max(maxz, z);
            return verts++;
        }
        void tri(int a, int b, int c) { ix = grow(ix, 6); ix.putShort((short) a).putShort((short) b).putShort((short) c); count += 3; }
        void quad(int a, int b, int c, int d) { tri(a, b, c); tri(a, c, d); }
        boolean full(int more) { return verts + more > 65000; }
        Mesh build() {
            Mesh m = new Mesh();
            m.verts = verts; m.count = count; m.scale = scale;
            m.box[0] = minx; m.box[1] = miny; m.box[2] = minz; m.box[3] = maxx; m.box[4] = maxy; m.box[5] = maxz;
            v.flip(); ix.flip();
            m.upload(v, verts * STRIDE, ix, count * 2, GLES30.GL_STATIC_DRAW);
            return m;
        }
    }

    // ------------------------------------------------------------------ malhas do chão (32 bytes por vértice; ver Shaders.GND_V)
    static final class Ground {
        ByteBuffer v = direct(1 << 16), ix = direct(1 << 15); int verts, count, vao, vbo, ibo; boolean cast;
        float minx = 1e9f, miny = 1e9f, minz = 1e9f, maxx = -1e9f, maxy = -1e9f, maxz = -1e9f, cx, cy, cz, cr;
        int vert(float x, float y, float z, float nx, float ny, float nz, float s, float d, float a, float b, float c, float ao, int zone, int kind) {
            v = Builder.grow(v, 32);
            v.putFloat(x).putFloat(y).putFloat(z).put(Builder.s8(nx)).put(Builder.s8(ny)).put(Builder.s8(nz)).put((byte) 0).putFloat(s).putFloat(d);
            v.put(u8(a)).put(u8(b)).put(u8(c)).put(u8(ao)).put((byte) zone).put((byte) kind).put((byte) 0).put((byte) 0);
            minx = Math.min(minx, x); miny = Math.min(miny, y); minz = Math.min(minz, z); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); maxz = Math.max(maxz, z);
            return verts++;
        }
        private static byte u8(float f) { return (byte) Math.round(Math.max(0f, Math.min(1f, f)) * 255f); }
        void quad(int a, int b, int c, int d) { ix = Builder.grow(ix, 12); ix.putShort((short) a).putShort((short) b).putShort((short) c).putShort((short) a).putShort((short) c).putShort((short) d); count += 6; }
        Ground upload() {
            int[] t = new int[2];
            v.flip(); ix.flip();
            GLES30.glGenVertexArrays(1, t, 0); vao = t[0]; GLES30.glGenBuffers(2, t, 0); vbo = t[0]; ibo = t[1];
            GLES30.glBindVertexArray(vao);
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, verts * 32, v, GLES30.GL_STATIC_DRAW);
            GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, ibo); GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, count * 2, ix, GLES30.GL_STATIC_DRAW);
            for (int i = 0; i < 5; i++) GLES30.glEnableVertexAttribArray(i);
            GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, 32, 0); GLES30.glVertexAttribPointer(1, 4, GLES30.GL_BYTE, true, 32, 12); GLES30.glVertexAttribPointer(2, 2, GLES30.GL_FLOAT, false, 32, 16);
            GLES30.glVertexAttribPointer(3, 4, GLES30.GL_UNSIGNED_BYTE, true, 32, 24); GLES30.glVertexAttribIPointer(4, 4, GLES30.GL_UNSIGNED_BYTE, 32, 28);
            GLES30.glBindVertexArray(0);
            cx = (minx + maxx) / 2; cy = (miny + maxy) / 2; cz = (minz + maxz) / 2;
            cr = (float) Math.sqrt((maxx - minx) * (maxx - minx) + (maxy - miny) * (maxy - miny) + (maxz - minz) * (maxz - minz)) / 2;
            v = ix = null;
            return this;
        }
        void draw() { GLES30.glBindVertexArray(vao); GLES30.glDrawElements(GLES30.GL_TRIANGLES, count, GLES30.GL_UNSIGNED_SHORT, 0); }
        void free() { if (vao == 0) return; GLES30.glDeleteVertexArrays(1, new int[]{vao}, 0); GLES30.glDeleteBuffers(2, new int[]{vbo, ibo}, 0); vao = 0; }
    }

    // ------------------------------------------------------------------ telas auxiliares
    static final class Target {
        int fbo, tex, w, h;
        Target(int w, int h, int ifmt, int fmt, int type, int filter) {
            this.w = w; this.h = h;
            tex = genTex(GLES30.GL_TEXTURE_2D, filter, filter, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
            int[] f = new int[1];
            GLES30.glGenFramebuffers(1, f, 0); fbo = f[0];
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo);
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, tex, 0);
            done("tela " + w + "x" + h);
        }
        static void done(String what) {
            int s = GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER);
            if (s != GLES30.GL_FRAMEBUFFER_COMPLETE) throw new Fail(what + ": framebuffer 0x" + Integer.toHexString(s));
        }
        void free() { delTex(tex); GLES30.glDeleteFramebuffers(1, new int[]{fbo}, 0); tex = fbo = 0; }
    }
}
