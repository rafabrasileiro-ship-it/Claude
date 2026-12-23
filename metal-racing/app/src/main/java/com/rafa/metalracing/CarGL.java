package com.rafa.metalracing;

import java.util.HashMap;

/**
 * Monta o veículo completo no motor 3D: carroceria sobre a suspensão, rodas que giram e esterçam, armas nos encaixes, nitro, jatos e aerofólio.
 * Tudo é malha sólida com buffer de profundidade: nenhuma peça depende de ordem de desenho.
 */
final class CarGL {
    static final float K = CarArt.SCALE;
    static final String[] W_FRONT = {"w_m60", "w_m60", "w_vulcan", "w_vulcan"}, W_HEAVY = {"w_pod", "w_morteiro", "w_emp"}, W_REAR = {"w_minas", "w_oleo", "w_napalm", "w_flak"};

    /** Movimento visual da carroceria de um carro (molas da suspensão) e o que muda de aparência com o uso. */
    static final class Vis {
        float roll, pitch, heave, vr, vp, vh, lvx, lvy, steer, dist, dirt = .12f, roll2; boolean was = true, init;
        float soot;
    }

    /** Referencial do carro: origem no chão, sob o centro; T = frente, N = +y do carro, U = teto. */
    final float[] O = new float[3], T = {1, 0, 0}, N = {0, 1, 0}, U = {0, 0, 1};
    private final float[] base = new float[12], body = new float[12], tmp = new float[12], loc = new float[12], wm = new float[12];

    private final Stage s; private final HashMap<String, Gfx.Mesh> cache = new HashMap<>();
    CarGL(Stage s) { this.s = s; }

    Gfx.Mesh mesh(String n) {
        Gfx.Mesh m = cache.get(n);
        if (m == null) { m = new Gfx.Mesh(s.fs, n + ".bin"); cache.put(n, m); }
        return m;
    }
    boolean has(String n) { return cache.containsKey(n); }
    void put(String n, Gfx.Mesh m) { Gfx.Mesh o = cache.put(n, m); if (o != null && o != m) o.free(); }
    void drop(String n) { Gfx.Mesh m = cache.remove(n); if (m != null) m.free(); }
    static String car(int id, boolean hi) { return (id < 10 ? "v0" : "v") + id + (hi ? "" : "b"); }

    // ------------------------------------------------------------------ matrizes 3×4 (linhas)
    static void mul(float[] a, float[] b, float[] o) {
        for (int r = 0; r < 12; r += 4) {
            float x = a[r], y = a[r + 1], z = a[r + 2], w = a[r + 3];
            float p = x * b[0] + y * b[4] + z * b[8], q = x * b[1] + y * b[5] + z * b[9], t = x * b[2] + y * b[6] + z * b[10], u = x * b[3] + y * b[7] + z * b[11] + w;
            o[r] = p; o[r + 1] = q; o[r + 2] = t; o[r + 3] = u;
        }
    }
    static void set(float[] o, float a, float b, float c, float x, float d, float e, float f, float y, float g, float h, float i, float z) {
        o[0] = a; o[1] = b; o[2] = c; o[3] = x; o[4] = d; o[5] = e; o[6] = f; o[7] = y; o[8] = g; o[9] = h; o[10] = i; o[11] = z;
    }
    private static void node(Stage.Item t, int k, float[] m) { System.arraycopy(m, 0, t.node, k * 12, 12); if (k >= t.nNode) t.nNode = k + 1; }

    /** Ponto do carro (unidades do modelo, preso à carroceria) → mundo. Vale para o último carro montado. */
    void point(float x, float y, float z, float[] o) {
        for (int r = 0; r < 3; r++) o[r] = body[r * 4] * x + body[r * 4 + 1] * y + body[r * 4 + 2] * z + body[r * 4 + 3];
    }

    /** Direção presa à carroceria → mundo (unitária). */
    void dir(float x, float y, float z, float[] o) {
        float l = 0f; for (int r = 0; r < 3; r++) { o[r] = body[r * 4] * x + body[r * 4 + 1] * y + body[r * 4 + 2] * z; l += o[r] * o[r]; }
        l = (float) Math.sqrt(l) + 1e-9f; o[0] /= l; o[1] /= l; o[2] /= l;
    }
    /** Ponto do carro preso às rodas (sem a inclinação da suspensão) → mundo. */
    void ground(float x, float y, float z, float[] o) {
        for (int r = 0; r < 3; r++) o[r] = base[r * 4] * x + base[r * 4 + 1] * y + base[r * 4 + 2] * z + base[r * 4 + 3];
    }

    void axes(float yaw) {
        float c = (float) Math.cos(yaw), q = (float) Math.sin(yaw);
        T[0] = c; T[1] = q; T[2] = 0f; N[0] = -q; N[1] = c; N[2] = 0f; U[0] = U[1] = 0f; U[2] = 1f;
    }
    /** Recalcula N = U × T e volta a deixar T perpendicular a U. */
    void ortho() {
        float d = T[0] * U[0] + T[1] * U[1] + T[2] * U[2];
        T[0] -= d * U[0]; T[1] -= d * U[1]; T[2] -= d * U[2];
        float l = (float) Math.sqrt(T[0] * T[0] + T[1] * T[1] + T[2] * T[2]); if (l < 1e-5f) { T[0] = 1f; T[1] = T[2] = 0f; l = 1f; }
        T[0] /= l; T[1] /= l; T[2] /= l;
        N[0] = U[1] * T[2] - U[2] * T[1]; N[1] = U[2] * T[0] - U[0] * T[2]; N[2] = U[0] * T[1] - U[1] * T[0];
    }

    /** Molas da suspensão: inclina para trás ao acelerar, mergulha ao frear, aderna nas curvas e absorve a queda. */
    void tick(Vis v, Car c, float dt, float bump) {
        if (dt <= 0f) return;
        float fx = (float) Math.cos(c.iyaw), fy = (float) Math.sin(c.iyaw);
        if (!v.init) { v.init = true; v.lvx = c.vx; v.lvy = c.vy; v.steer = c.steer; }
        float ax = (c.vx - v.lvx) / dt, ay = (c.vy - v.lvy) / dt; v.lvx = c.vx; v.lvy = c.vy;
        float al = Math.max(-45f, Math.min(45f, ax * fx + ay * fy)), at = Math.max(-45f, Math.min(45f, -ax * fy + ay * fx));
        boolean air = !c.grounded && !c.inLoop;
        if (v.was && !c.grounded) v.vh += 0f;
        if (!v.was && c.grounded) v.vh -= Math.min(3.2f, 1.1f + Math.abs(c.vz) * .08f + 1.2f);
        v.was = c.grounded || c.inLoop;
        float soft = c.ch.shape == Catalog.SH_LOCO || c.ch.shape == Catalog.SH_HALFTRACK || c.ch.shape == Catalog.SH_APC ? .35f : c.ch.shape == Catalog.SH_JET ? .5f : c.ch.shape == Catalog.SH_WEDGE ? .6f : 1f;
        float tr = air ? 0f : at * .0021f * soft, tp = air ? 0f : al * .0016f * soft, th = air ? .09f * soft : 0f;
        int n = Math.max(1, (int) Math.ceil(dt / .009f)); float h = dt / n;
        for (int i = 0; i < n; i++) {
            v.vr += ((tr - v.roll) * 150f - v.vr * 13f) * h; v.roll += v.vr * h;
            v.vp += ((tp - v.pitch) * 150f - v.vp * 13f) * h; v.pitch += v.vp * h;
            v.vh += ((th - v.heave) * 190f - v.vh * 12f) * h; v.heave += v.vh * h;
        }
        v.roll = Math.max(-.11f, Math.min(.11f, v.roll)); v.pitch = Math.max(-.09f, Math.min(.09f, v.pitch)); v.heave = Math.max(-.13f, Math.min(.12f, v.heave));
        if (bump > 0f) { v.vh += ((float) Math.random() - .5f) * bump; v.vr += ((float) Math.random() - .5f) * bump * .5f; }
        v.steer += (c.steer - v.steer) * Math.min(1f, dt * 14f);
        v.dist = c.wheelA * .55f;
        float want = c.alive ? Math.max(0f, Math.min(1f, (.62f - c.hp / Math.max(1f, c.maxHp)) * 1.7f)) : 1f; v.soot += (want - v.soot) * Math.min(1f, dt * 3f);
    }

    static float lin(int c) { return (float) Math.pow((c & 255) / 255f, 2.2f) * .62f; }
    static void color(float[] o, int c) { o[0] = lin(c >> 16); o[1] = lin(c >> 8); o[2] = lin(c); }

    // aparência do carro a montar (preenchida por quem chama)
    float steer, dist, spinA, heat, soot, wear, dirt, nitro, brake, head, recoil, time; int slotColor, pin; boolean blink, emp, hi, shadow = true;

    /** Acrescenta ao quadro todas as peças do veículo na pose (O, T, N, U). v = suspensão (null = parado). */
    void add(Loadout lo, Vis v) {
        Catalog.Chassis ch = lo.ch(); int id = lo.chassis; float[] P = Encaixes.P[id];
        set(base, T[0] * K, N[0] * K, U[0] * K, O[0], T[1] * K, N[1] * K, U[1] * K, O[1], T[2] * K, N[2] * K, U[2] * K, O[2]);
        float ro = v == null ? 0f : v.roll, pi = v == null ? 0f : v.pitch, he = v == null ? 0f : v.heave;
        if (ch.shape == Catalog.SH_HOVER) he += .05f * (float) Math.sin(time * 2.3f);
        // inclina em torno do centro de rolagem (z = 0,45): arfagem em y, rolagem em x
        float cp = (float) Math.cos(pi), sp = (float) Math.sin(pi), cr = (float) Math.cos(ro), sr = (float) Math.sin(ro); final float zc = .45f;
        set(loc, cp, -sp * sr, -sp * cr, sp * cr * zc, 0f, cr, -sr, sr * zc, sp, cp * sr, cp * cr, zc + he - cp * cr * zc);
        mul(base, loc, body);
        Gfx.Mesh m = mesh(car(id, hi));
        Stage.Item t = item(m, ch, body);
        t.dirt = dirt; t.hgt = Math.min(1.25f, P[Encaixes.H] * .62f); t.wear = wear; t.soot = soot;
        t.roll = -dist / (K * .16f); t.roll -= (float) Math.floor(t.roll);
        for (int n = 0; n < m.nNodes; n++) {
            int o = n * 8; float x = m.nPar[o], y = m.nPar[o + 1], z = m.nPar[o + 2], r = m.nPar[o + 3], a = m.nPar[o + 4], b = m.nPar[o + 5], cc = m.nPar[o + 6], d = m.nPar[o + 7];
            switch (m.nType[n]) {
                case Gfx.N_WHEEL: {
                    float st = a * steer * (ch.shape == Catalog.SH_TRIKE ? .55f : .48f), ph = cc * dist / (K * Math.max(.1f, r)), cs = (float) Math.cos(st), ss = (float) Math.sin(st), c1 = (float) Math.cos(ph), s1 = (float) Math.sin(ph);
                    // Rz(esterço) · Ry(giro): o topo da roda vai para a frente
                    set(loc, cs * c1, -ss, cs * s1, x, ss * c1, cs, ss * s1, y, -s1, 0f, c1, z);
                    mul(base, loc, tmp); break; }
                case Gfx.N_SPIN: {
                    float ph = a == 2f ? spinA : a == 3f ? time * 26f : a == 4f ? time * 22f : time * 7f, c1 = (float) Math.cos(ph), s1 = (float) Math.sin(ph);
                    if (a == 3f) set(loc, c1, -s1, 0f, x, s1, c1, 0f, y, 0f, 0f, 1f, z); else set(loc, 1f, 0f, 0f, x, 0f, c1, -s1, y, 0f, s1, c1, z);
                    mul(body, loc, tmp); break; }
                case Gfx.N_ROD: {
                    float th = a - dist / (K * Math.max(.1f, cc)), rc = r * (float) Math.cos(th), rs = r * (float) Math.sin(th);
                    if (b < .5f) set(loc, 1f, 0f, 0f, x + rc, 0f, 1f, 0f, y, 0f, 0f, 1f, z + rs);
                    else if (b < 1.5f) { float q = -rs / d, c1 = (float) Math.sqrt(1f - q * q); set(loc, c1, 0f, -q, x + rc, 0f, 1f, 0f, y, q, 0f, c1, z + rs); }
                    else set(loc, 1f, 0f, 0f, x + rc + (float) Math.sqrt(d * d - rs * rs) - d, 0f, 1f, 0f, y, 0f, 0f, 1f, z);
                    mul(base, loc, tmp); break; }
                default: System.arraycopy(body, 0, tmp, 0, 12);
            }
            node(t, n, tmp);
        }
        weapons(lo, ch, P, m);
    }

    private Stage.Item item(Gfx.Mesh m, Catalog.Chassis ch, float[] at) {
        Stage.Item t = s.add(m);
        color(t.paint, pin != 0 ? pin : ch.color); color(t.slot, slotColor); t.paint2[0] = t.paint2[1] = t.paint2[2] = .5f;
        t.cast = shadow; t.heat = heat; t.dirt = dirt * .35f; t.hgt = .01f; t.wear = wear; t.soot = soot * .8f;
        float pul = .5f + .5f * (float) Math.sin(time * 5f);
        t.lit[1] = head; t.lit[2] = brake; int bk = (int) (time * 5f) & 3; t.lit[3] = bk < 2 ? 1.6f : .12f; t.lit[4] = bk < 2 ? .12f : 1.6f; t.lit[5] = nitro; t.lit[7] = .75f + .25f * pul;
        if (blink) { t.flash[0] = .16f; t.flash[1] = .62f; t.flash[2] = 1.5f; }   // contorno de energia: o carro continua sólido
        if (emp) { float f = Math.random() < .5 ? .9f : .15f; t.flash[0] = .05f * f; t.flash[1] = .22f * f; t.flash[2] = .60f * f; }
        t.bx = O[0] + U[0] * 2f; t.by = O[1] + U[1] * 2f; t.bz = O[2] + U[2] * 2f; t.br = 9.5f;
        return t;
    }

    /** Uma arma: malha m no ponto (x, y, z) da carroceria; side = -1 espelha a peça; roll180 = pendurada (de cabeça para baixo). */
    private Stage.Item mount(String name, Catalog.Chassis ch, float x, float y, float z, float kx, int side, boolean hang) {
        Gfx.Mesh m = mesh(name);
        float h = hang ? -1f : 1f, my = side * h;
        set(loc, kx, 0f, 0f, x, 0f, my * (kx == 1f ? 1f : 1f), 0f, y, 0f, 0f, h, z);
        mul(body, loc, wm);
        Stage.Item t = item(m, ch, wm); t.flip = side < 0;
        for (int n = 0; n < m.nNodes; n++) {
            if (m.nType[n] == Gfx.N_SPIN) {
                int o = n * 8; float c1 = (float) Math.cos(spinA * side), s1 = (float) Math.sin(spinA * side);
                set(loc, 1f, 0f, 0f, m.nPar[o], 0f, c1, -s1, m.nPar[o + 1], 0f, s1, c1, m.nPar[o + 2]); mul(wm, loc, tmp); node(t, n, tmp);
            } else node(t, n, wm);
        }
        return t;
    }

    private void weapons(Loadout lo, Catalog.Chassis ch, float[] P, Gfx.Mesh car) {
        boolean jet = ch.shape == Catalog.SH_JET; int w = lo.weapon[0];
        if (w >= 0) {
            String n = W_FRONT[w];
            if (jet) for (int sd = -1; sd <= 1; sd += 2) mount(n, ch, P[Encaixes.DX] - recoil, sd * P[Encaixes.DY], P[Encaixes.DZ], 1f, sd, true);
            else if (Catalog.isDual(w)) for (int sd = -1; sd <= 1; sd += 2) mount(n, ch, P[Encaixes.DX] - recoil, sd * P[Encaixes.DY], P[Encaixes.DZ], 1f, sd, false);
            else mount(n, ch, P[Encaixes.GX] - recoil, 0f, P[Encaixes.GZ], 1f, 1, false);
        }
        w = lo.weapon[1];
        if (w >= 0) {
            if (jet && w == Catalog.W_MISSILE) mount("w_podf", ch, P[Encaixes.HX], 0f, P[Encaixes.HZ], 1f, 1, false);
            else { Stage.Item t = mount(W_HEAVY[w], ch, P[Encaixes.TX], 0f, P[Encaixes.TZ], 1f, 1, false); if (w == Catalog.W_EMP) t.lit[5] = .45f + .4f * (float) Math.sin(time * 6f); }
        }
        w = lo.weapon[2];
        if (w >= 0) mount(W_REAR[w], ch, P[Encaixes.RX], 0f, P[Encaixes.RZ], 1f, 1, false);
        w = lo.weapon[3];
        boolean hide = ch.shape == Catalog.SH_APC;   // o Guarani leva o nitro e os jatos por dentro da blindagem
        for (int i = 0; i < car.nAnch && !hide; i++) {
            int o = i * 7; float x = car.aPar[o], y = Math.abs(car.aPar[o + 1]), z = car.aPar[o + 2], k = car.aPar[o + 6];
            if (car.aType[i] == 4 && w == Catalog.W_NITRO) for (int sd = -1; sd <= 1; sd += 2) { Stage.Item t = mount("w_nitro", ch, x, sd * y, z, k, sd, false); t.lit[5] = nitro; }
            if (car.aType[i] == 6 && w == Catalog.W_JETS) for (int sd = -1; sd <= 1; sd += 2) mount("w_jatos", ch, x, sd * y, z, 1f, sd, false);
            if (car.aType[i] == 8 && ((ch.fx & Catalog.FX_SPOILER) != 0 || lo.part[Catalog.AERO] >= 2)) { Stage.Item t = mount("w_asa", ch, x, 0f, z, 1f, 1, false); for (int q = 0; q < t.nNode; q++) for (int r = 0; r < 3; r++) t.node[q * 12 + r * 4 + 1] *= k; }
        }
    }
}
