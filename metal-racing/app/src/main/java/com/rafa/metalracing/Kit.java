package com.rafa.metalracing;

import java.util.ArrayList;

/** Construtor de peças sólidas (caixas, vigas, tubos, chapas) num referencial local, usado nas muretas e nas estruturas da pista. */
final class Kit {
    // índices da tabela de materiais (arte/materiais.py)
    static final int PAINT = 0, PAINT2 = 1, SLOT = 2, MATTE = 3, WORN = 4, CHROME = 5, STEEL = 6, IRON = 7, RUST = 8, TYRE = 9, PLASTIC = 10, GLASS = 11, WOOD = 19, CHECKER = 20, ZINC = 21,
        HAZARD = 26, BLACK = 27, WHITE = 28, RED = 29, N_CYAN = 33, N_MAG = 34, N_ORA = 35, N_GRE = 36, CONCRETE = 37, INDUST = 40, PANEL = 41, LED = 42, SIGN = 50, SIGN_E = 51, SNOW = 52, OLIVE = 55, STONE = 58, STONE2 = 59, STONE3 = 60, NET = 61, BANNER = 62, ICE = 63, LAMP = 12, BEACON = 15, SKIN = 53, CONT = 38, BRICK = 39, BLUE = 30, ORANGE = 31, CREAM = 32, CLOTH = 43, GRILLE = 48;

    /** Malhas prontas e suas origens (x, y, z). */
    final ArrayList<Gfx.Mesh> meshes = new ArrayList<>(); final ArrayList<float[]> at = new ArrayList<>();
    private Gfx.Builder b; private final float range;
    final float[] O = new float[3], X = {1, 0, 0}, Y = {0, 1, 0}, Z = {0, 0, 1}; private boolean mir;
    float aoMin = .55f, aoH = .9f, u0;   // escurecimento junto ao chão; deslocamento da textura

    Kit(float ox, float oy, float oz, float range) { this.range = range; b = new Gfx.Builder(ox, oy, oz, range); }
    boolean empty() { return b.count == 0 && meshes.isEmpty(); }
    /** Fecha a malha atual (e começa outra na nova origem). */
    void flush(float ox, float oy, float oz) {
        if (b.count > 0) { meshes.add(b.build()); at.add(new float[]{b.ox, b.oy, b.oz}); }
        b = new Gfx.Builder(ox, oy, oz, range);
    }
    private void room(int v) { if (b.full(v)) flush(b.ox, b.oy, b.oz); }

    /** Referencial: origem e eixos X e Y (Z = X × Y; se mirror, o oposto). */
    void frame(float ox, float oy, float oz, float xx, float xy, float xz, float yx, float yy, float yz, boolean mirror) {
        O[0] = ox; O[1] = oy; O[2] = oz; X[0] = xx; X[1] = xy; X[2] = xz; Y[0] = yx; Y[1] = yy; Y[2] = yz; mir = mirror; float s = mirror ? -1f : 1f;
        Z[0] = s * (xy * yz - xz * yy); Z[1] = s * (xz * yx - xx * yz); Z[2] = s * (xx * yy - xy * yx);
    }
    void flat(float ox, float oy, float oz, float yaw) { float c = (float) Math.cos(yaw), q = (float) Math.sin(yaw); frame(ox, oy, oz, c, q, 0, -q, c, 0, false); }

    int v(float x, float y, float z, float nx, float ny, float nz, float u, float w, int mat, float ao) {
        return b.vert(O[0] + X[0] * x + Y[0] * y + Z[0] * z, O[1] + X[1] * x + Y[1] * y + Z[1] * z, O[2] + X[2] * x + Y[2] * y + Z[2] * z,
            X[0] * nx + Y[0] * ny + Z[0] * nz, X[1] * nx + Y[1] * ny + Z[1] * nz, X[2] * nx + Y[2] * ny + Z[2] * nz, u, w, mat, 0, ao, 0f);
    }
    /** Emite a face a-b-c-d (anti-horária vista de fora, no referencial local). */
    void q(int a, int b1, int c, int d) { if (mir) b.quad(a, b1, c, d); else b.quad(a, d, c, b1); }
    void t(int a, int b1, int c) { if (mir) b.tri(a, b1, c); else b.tri(a, c, b1); }
    private float ao(float z) { return aoH <= 0f ? 1f : aoMin + (1f - aoMin) * Math.max(0f, Math.min(1f, z / aoH)); }

    /** Quadrilátero plano com normal própria; textura em metros. */
    void quad(float ax, float ay, float az, float bx, float by, float bz, float cx, float cy, float cz, float dx, float dy, float dz, int mat) {
        room(4);
        float ux = bx - ax, uy = by - ay, uz = bz - az, wx = dx - ax, wy = dy - ay, wz = dz - az, nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = (float) Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (l < 1e-7f) return; nx /= l; ny /= l; nz /= l;
        float lu = (float) Math.sqrt(ux * ux + uy * uy + uz * uz), lw = (float) Math.sqrt(wx * wx + wy * wy + wz * wz), cu = cx - ax, cv = cy - ay, cw = cz - az, uu = (cu * ux + cv * uy + cw * uz) / lu, ww = (cu * wx + cv * wy + cw * wz) / lw;
        q(v(ax, ay, az, nx, ny, nz, u0, 0, mat, ao(az)), v(bx, by, bz, nx, ny, nz, u0 + lu, 0, mat, ao(bz)), v(cx, cy, cz, nx, ny, nz, u0 + uu, ww, mat, ao(cz)), v(dx, dy, dz, nx, ny, nz, u0, lw, mat, ao(dz)));
    }
    void box(float x0, float y0, float z0, float x1, float y1, float z1, int mat) { box(x0, y0, z0, x1, y1, z1, mat, 63); }
    /** Caixa; faces: 1 −x, 2 +x, 4 −y, 8 +y, 16 −z, 32 +z. */
    void box(float x0, float y0, float z0, float x1, float y1, float z1, int mat, int f) {
        if ((f & 1) != 0) quad(x0, y1, z0, x0, y0, z0, x0, y0, z1, x0, y1, z1, mat);
        if ((f & 2) != 0) quad(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1, mat);
        if ((f & 4) != 0) quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, mat);
        if ((f & 8) != 0) quad(x1, y1, z0, x0, y1, z0, x0, y1, z1, x1, y1, z1, mat);
        if ((f & 16) != 0) quad(x0, y1, z0, x1, y1, z0, x1, y0, z0, x0, y0, z0, mat);
        if ((f & 32) != 0) quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, mat);
    }
    /** Perfil (y, z) extrudado de x0 a x1; o lado de fora fica à esquerda de quem percorre os pontos olhando para −x (de −y para +y pelo alto). */
    void prism(float x0, float x1, float[] p, int mat, boolean caps) {
        int n = p.length / 2; float w = 0f;
        for (int i = 0; i + 1 < n; i++) {
            float ay = p[i * 2], az = p[i * 2 + 1], by = p[i * 2 + 2], bz = p[i * 2 + 3], dy = by - ay, dz = bz - az, l = (float) Math.sqrt(dy * dy + dz * dz); if (l < 1e-5f) continue;
            room(4); float ny = -dz / l, nz = dy / l;
            q(v(x0, ay, az, 0, ny, nz, u0 + x0, w, mat, ao(az)), v(x1, ay, az, 0, ny, nz, u0 + x1, w, mat, ao(az)), v(x1, by, bz, 0, ny, nz, u0 + x1, w + l, mat, ao(bz)), v(x0, by, bz, 0, ny, nz, u0 + x0, w + l, mat, ao(bz)));
            w += l;
        }
        if (!caps) return;
        for (int e = 0; e < 2; e++) {
            float x = e == 0 ? x0 : x1, nx = e == 0 ? -1f : 1f; room(n); int[] id = new int[n];
            for (int i = 0; i < n; i++) id[i] = v(x, p[i * 2], p[i * 2 + 1], nx, 0, 0, p[i * 2], p[i * 2 + 1], mat, ao(p[i * 2 + 1]) * .8f);
            for (int i = 1; i + 1 < n; i++) if (e == 0) t(id[0], id[i], id[i + 1]); else t(id[0], id[i + 1], id[i]);
        }
    }
    /** Viga de seção retangular (w × h) do ponto a ao ponto b; h fica o mais vertical possível. */
    void beam(float ax, float ay, float az, float bx, float by, float bz, float w, float h, int mat) { rod(ax, ay, az, bx, by, bz, w * .5f, h * .5f, 4, mat); }
    void tube(float ax, float ay, float az, float bx, float by, float bz, float r, int n, int mat) { rod(ax, ay, az, bx, by, bz, r, r, n, mat); }
    private void rod(float ax, float ay, float az, float bx, float by, float bz, float rw, float rh, int n, int mat) {
        float dx = bx - ax, dy = by - ay, dz = bz - az, l = (float) Math.sqrt(dx * dx + dy * dy + dz * dz); if (l < 1e-5f) return; dx /= l; dy /= l; dz /= l;
        float sx, sy, sz; if (Math.abs(dz) < .97f) { sx = dy; sy = -dx; sz = 0f; } else { sx = 0f; sy = -1f; sz = 0f; }
        float k = sx * dx + sy * dy + sz * dz; sx -= k * dx; sy -= k * dy; sz -= k * dz; k = (float) Math.sqrt(sx * sx + sy * sy + sz * sz); sx /= k; sy /= k; sz /= k;
        float hx = sy * dz - sz * dy, hy = sz * dx - sx * dz, hz = sx * dy - sy * dx;   // s × d = para cima
        boolean sq = n == 4; float per = 0f;
        for (int i = 0; i < n; i++) {
            room(4); int[] id = new int[4]; float a0 = (i - .5f) * 2f * (float) Math.PI / n, a1 = a0 + 2f * (float) Math.PI / n, c0 = (float) Math.cos(a0), s0 = (float) Math.sin(a0), c1 = (float) Math.cos(a1), s1 = (float) Math.sin(a1), sc = sq ? 1.41421f : 1f, ca = (float) Math.cos((a0 + a1) / 2), sa = (float) Math.sin((a0 + a1) / 2);
            float ed = (float) Math.hypot((c1 - c0) * rw * sc, (s1 - s0) * rh * sc);
            for (int j = 0; j < 4; j++) {
                float c = j == 0 || j == 3 ? c0 : c1, s = j == 0 || j == 3 ? s0 : s1, x = j < 2 ? ax : bx, y = j < 2 ? ay : by, z = j < 2 ? az : bz, nc = sq ? ca : c, ns = sq ? sa : s, u = c * rw * sc, w = s * rh * sc;
                float nx = sx * nc + hx * ns, ny = sy * nc + hy * ns, nz = sz * nc + hz * ns;
                id[j] = v(x + sx * u + hx * w, y + sy * u + hy * w, z + sz * u + hz * w, nx, ny, nz, u0 + (j < 2 ? 0f : l), per + (j == 0 || j == 3 ? 0f : ed), mat, ao(z + hz * w) * (ns < -.5f ? .8f : 1f));
            }
            q(id[1], id[0], id[3], id[2]); per += ed;
        }
        for (int e = 0; e < 2; e++) {
            room(n); int[] id = new int[n]; float x = e == 0 ? ax : bx, y = e == 0 ? ay : by, z = e == 0 ? az : bz, sg = e == 0 ? -1f : 1f, sc = sq ? 1.41421f : 1f;
            for (int i = 0; i < n; i++) { float a = (i + (sq ? .5f : 0f)) * 2f * (float) Math.PI / n, u = (float) Math.cos(a) * rw * sc, w = (float) Math.sin(a) * rh * sc; id[i] = v(x + sx * u + hx * w, y + sy * u + hy * w, z + sz * u + hz * w, dx * sg, dy * sg, dz * sg, u, w, mat, ao(z)); }
            for (int i = 1; i + 1 < n; i++) if (e == 0) t(id[0], id[i], id[i + 1]); else t(id[0], id[i + 1], id[i]);
        }
    }
    /** Sólido de revolução em torno do eixo z do referencial: pares (raio, altura) de baixo para cima. */
    void lathe(float x, float y, int n, int mat, float... rz) {
        int m = rz.length / 2; float w = 0f;
        for (int i = 0; i + 1 < m; i++) {
            float r0 = rz[i * 2], z0 = rz[i * 2 + 1], r1 = rz[i * 2 + 2], z1 = rz[i * 2 + 3], dr = r1 - r0, dz = z1 - z0, l = (float) Math.sqrt(dr * dr + dz * dz); if (l < 1e-5f) continue;
            float nr = dz / l, nz = -dr / l; room((n + 1) * 2); int[] a = new int[n + 1], c = new int[n + 1];
            for (int j = 0; j <= n; j++) { double t = 2 * Math.PI * j / n; float cs = (float) Math.cos(t), sn = (float) Math.sin(t), u = (float) t * Math.max(r0, r1); a[j] = v(x + cs * r0, y + sn * r0, z0, cs * nr, sn * nr, nz, u, w, mat, ao(z0)); c[j] = v(x + cs * r1, y + sn * r1, z1, cs * nr, sn * nr, nz, u, w + l, mat, ao(z1)); }
            for (int j = 0; j < n; j++) q(a[j], a[j + 1], c[j + 1], c[j]);
            w += l;
        }
    }
    /** Placa com uma célula do atlas de anúncios/sinais: cantos a (baixo-esquerda), b (baixo-direita), c, d; u, v em 0..16 (1/16 da camada). */
    void plate(float[] a, float[] b1, float[] c, float[] d, float ua, float va, float ub, float vb, int mat) {
        room(4); float ux = b1[0] - a[0], uy = b1[1] - a[1], uz = b1[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = (float) Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
        q(v(a[0], a[1], a[2], nx, ny, nz, ua, vb, mat, 1), v(b1[0], b1[1], b1[2], nx, ny, nz, ub, vb, mat, 1), v(c[0], c[1], c[2], nx, ny, nz, ub, va, mat, 1), v(d[0], d[1], d[2], nx, ny, nz, ua, va, mat, 1));
    }
    static float[] p(float x, float y, float z) { return new float[]{x, y, z}; }
}
