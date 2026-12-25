package com.rafa.metalracing;

import android.graphics.Canvas;
import android.graphics.Paint;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.Random;

/** A corrida no motor 3D: câmera, carros em todas as poses, tiros, minas, itens, explosões, destroços, marcas no chão, luzes e clima. */
final class RaceGL implements Stage.Extra {
    final Stage s; final Race r; final Track t; final WorldGL w; final CarGL cg; final Fx fx;
    float camX, camY, camZ, zoom = 1f, shake, alpha = 1f; private boolean first = true; boolean warm, podium, hi;   // hi: malhas completas (fotos); warm: quadros de aquecimento durante a carga; podium: câmera se aproxima do carro parado
    private float time, tick60; private int ticks; private float blur;
    private final Random rnd = new Random(3);
    private final float[] a3 = new float[3], b3 = new float[3], d3 = new float[3], f12 = new float[12], sc = new float[9];
    private final Track.Proj pr = new Track.Proj();
    private final int dustC; private final float dustK;
    private final boolean shell, flat;   // shell: globo ou tubo (tudo em três dimensões); flat: pista comum, em que nada fica abaixo do nível do chão

    /** O que o desenho precisa lembrar de cada carro. */
    private static final class St {
        final CarGL.Vis v = new CarGL.Vis(); float pit, rol, gz, ax, ay, az, bx, by, bz, la, wet, emp, nx, ny, nz, off, seen = -9f, rode = -9f; boolean mark, floor, init; int pin, faixa; boolean burn; float carry, sx, sy, sz; final float[] f = new float[6];   // burn/carry/f/s: rastro de fogo do Chronos; n: nariz do último quadro (visto em seen); off: desvio que ainda falta desfazer
    }
    private final IdentityHashMap<Car, St> st = new IdentityHashMap<>();
    private St of(Car c) { St q = st.get(c); if (q == null) { st.put(c, q = new St()); pintura(c, q); } return q; }

    /** Modelo repetido na pista: o primeiro fica com a cor de fábrica e os outros correm pintados na cor do piloto, com a faixa clara. */
    private void pintura(Car c, St q) {
        q.faixa = c.color; boolean rep = false; for (Car o : r.cars) rep |= o.id < c.id && o.lo.chassis == c.lo.chassis; if (!rep) return;
        int a = c.ch.color, b = c.color, dr = (a >> 16 & 255) - (b >> 16 & 255), dg = (a >> 8 & 255) - (b >> 8 & 255), db = (a & 255) - (b & 255);
        if (dr * dr + dg * dg + db * db < 90 * 90) q.pin = 0xFFE4E0D8; else { q.pin = b; q.faixa = 0xFFF2EFE8; }   // cor de fábrica parecida com a do piloto: carro branco, faixa na cor dele
    }

    RaceGL(Stage s, Race r, WorldGL w, CarGL cg, Fx fx) {
        this.s = s; this.r = r; this.w = w; this.cg = cg; this.fx = fx; t = r.track; shell = r.arena != null; flat = !shell && t.kind != 3;
        float[] d = w.look.dust; dustC = rgb(d[0], d[1], d[2], 1.25f); dustK = r.planet == 4 ? .62f : r.planet == 2 ? .5f : r.planet == 1 ? .28f : r.planet == 3 ? .06f : 0f;
        fx.clear(); fx.weather = t.globe ? new Fx.Layer[0] : weather(r.planet); fx.weatherZ = Math.min(0f, w.ter.base);
        w.apply(); parts();
    }
    void free() { w.free(); for (Gfx.Mesh m : deb) m.free(); if (sky != null) android.opengl.GLES30.glDeleteProgram(sky.id); sky = null; }

    /** Cor linear → cor de partícula (o shader eleva ao quadrado). */
    private static int rgb(float a, float b, float c, float k) { return 0xFF000000 | ch(a * k) << 16 | ch(b * k) << 8 | ch(c * k); }
    private static int ch(float f) { return Math.max(0, Math.min(255, Math.round((float) Math.sqrt(Math.max(0f, f)) * 255f))); }
    private static int al(int c, float a) { return (c & 0xFFFFFF) | Math.max(0, Math.min(255, Math.round(a * 255f))) << 24; }

    private static Fx.Layer[] weather(int p) {
        switch (p) {
            case 0: return new Fx.Layer[]{Fx.layer(190, -1.2f, .9f, .10f, .030f, 0f, .5f, 1f, .78f, .48f, .42f, 1f, true)};                                            // poeira de fundição ao sol
            case 1: return new Fx.Layer[]{Fx.layer(300, -.9f, .7f, -1.0f, .050f, 0f, .8f, .055f, .05f, .048f, .85f, 0f, false), Fx.layer(230, .6f, -.5f, 1.7f, .034f, 0f, 1.0f, 1f, .34f, .05f, .95f, 1f, true)};   // cinza e brasas
            case 2: return new Fx.Layer[]{Fx.layer(1500, -3.4f, 2.2f, -3.2f, .046f, 0f, .5f, .93f, .96f, 1f, .85f, 0f, false)};                                         // neve
            case 3: return new Fx.Layer[]{Fx.layer(90, .3f, -.2f, .04f, .050f, 0f, 1.7f, .60f, 1f, .16f, .9f, 1f, true)};                                              // vaga-lumes
            case 4: return new Fx.Layer[]{Fx.layer(260, -17f, 11f, -.3f, .022f, 1.5f, 0f, .84f, .62f, .40f, .20f, 0f, false), Fx.layer(120, -6f, 4f, .1f, .032f, 0f, .4f, .90f, .70f, .46f, .45f, 0f, false)};       // areia ao vento
            default: return new Fx.Layer[]{Fx.layer(1000, -2.6f, 1.7f, -22f, .015f, .42f, 0f, .42f, .50f, .80f, .26f, 0f, true)};                                       // chuva fina
        }
    }

    // ------------------------------------------------------------------ câmera
    /** Esquece o aquecimento: a corrida começa com a câmera perto do carro e se afasta durante a contagem. */
    void restart() { first = snap = true; side = 0; orbit = 0f; time = 0f; tick60 = 0f; st.clear(); fx.clear(); }
    /** Câmera da corrida: 0 clássica (do alto), 1 perseguição (atrás do carro). */
    int mode;
    private boolean open, snap = true; private int side; private float orbit, fovS = 58f;      // open: o céu aparece no quadro
    private final float[] A = new float[9], B = new float[9], F = {1f, 0f, 0f}, V = {0f, 0f, 1f}, last = new float[9], at = new float[3];   // {olho, alvo, fov, posição do alvo na tela}

    /** Altura da tela em que a câmera de cima põe o alvo: a mesma na chegada do voo da largada, nas tremidas e no resto da corrida, senão a imagem salta. */
    private float topY() { return t.globe ? .46f : shell ? .57f : .60f; }
    private void camera(Car me, float dt, float real) {
        open = s.open = false; s.shBox = 0f; classic(me, podium ? real : dt);
        if (cine != null) { peek = false; s.radial = 0f; view(cine, false); return; }
        float q = shake * shake * .030f, sx = fx.rr() * q, sy = fx.rr() * q;
        A[0] = s.eye[0]; A[1] = s.eye[1]; A[2] = s.eye[2]; A[3] = camX; A[4] = camY; A[5] = camZ; A[6] = 26f; A[7] = .5f; A[8] = topY(); boolean low = false;
        if (mode == 1) { chase(me, dt); low = true; peek = me.inLoop && me.alive && rideW < .5f || shell && !t.globe; }
        if (podium) {   // volta lenta em torno do carro, com o mundo parado
            if (orbit == 0f) { System.arraycopy(last, 0, B, 0, 9); a0 = (float) Math.atan2(B[1] - B[4], B[0] - B[3]); } orbit += real; Car c = star(me); float k = ease(orbit / 2.2f), a = a0 + .16f * orbit + 1.1f * k, d = 5.6f + 1.05f * len(c);
            shot(A, c, a, d, 1.5f + .13f * d, 40f, .56f, .62f); blend(B, A, k, 0f); peek = false; view(A, true); return;
        }
        if (r.phase == 0 && !warm) {   // antes da largada: o carro visto de perto; depois a câmera voa até o lugar
            if (side == 0) side = clear(me); orbit += dt; float k = ease((2.35f - r.countdown) / 1.75f), d = 5.0f + 1.0f * len(me); fly = k;
            if (k < 1f && shell) { near(B, me, d); blend(B, A, k, 0f); peek = false; view(A, true); return; }
            if (k < 1f) { shot(B, me, me.iyaw + side * .0174533f + Math.signum(side) * .13f * Math.min(orbit, 9f), d, 1.25f + .10f * d, 37f, .52f, .60f); blend(B, A, k, low ? .30f : .06f); peek = false; view(A, true); return; }
        }
        A[7] += sx * s.H / s.W; A[8] += sy; System.arraycopy(A, 0, last, 0, 9);
        if (low) view(A, true); else if (q > 0f) s.iso(camX, camY, camZ, s.H / 34f * zoom * 1.2f, A[7], A[8], 26f);
        if (peek) {   // abre uma janela nas fitas do looping e do parafuso que ficam entre a câmera e o carro
            float z = me.iz + 1f, cw = s.vp[3] * me.ix + s.vp[7] * me.iy + s.vp[11] * z + s.vp[15]; s.project(me.ix, me.iy, z, a3);
            s.peek[0] = a3[0]; s.peek[1] = a3[1]; s.peek[2] = a3[2] * 6.2f; s.peek[3] = 1f / Math.max(1f, cw - 4.5f);
        }
    }
    private float a0;
    private static float ease(float x) { x = Math.max(0f, Math.min(1f, x)); return x * x * x * (x * (x * 6f - 15f) + 10f); }
    private static float len(Car c) { float[] P = Encaixes.P[c.lo.chassis]; return (P[Encaixes.X1] - P[Encaixes.X0]) * CarGL.K; }
    private float fly = 1f;   // 0 a 1: quanto do voo da largada já passou (a inclinação da câmera de trás entra junto com ele)
    private void view(float[] c, boolean sky) {
        open = s.open = true; s.shBox = 46f; if (sky && mode == 1 && !podium) { float k = r.phase == 0 ? fly : 1f, x = V[0] * k, y = V[1] * k, z = 1f + (V[2] - 1f) * k, l = 1f / Math.max(1e-3f, (float) Math.sqrt(x * x + y * y + z * z)); s.look(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], x * l, y * l, z * l); }
        else s.look(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8]);
    }
    /** Carro do pódio: o do jogador ou, se ele não estiver na pista, o primeiro colocado que estiver. */
    private Car star(Car me) { if (me.alive) return me; Car b = me; int p = 99; for (int i = 0; i < r.cars.size(); i++) { Car c = r.cars.get(i); if (c.alive && c.place < p) { p = c.place; b = c; } } return b; }
    /** Abertura dentro da casca: o olho fica perto da parede, do lado mais alto do carro e um pouco à frente dele, e gira devagar. */
    private void near(float[] o, Car c, float d) {
        float lx = c.iuy * c.ihz - c.iuz * c.ihy, ly = c.iuz * c.ihx - c.iux * c.ihz, lz = c.iux * c.ihy - c.iuy * c.ihx, a = .75f + .13f * Math.min(orbit, 9f), sg = lz > .02f || lz > -.02f && side > 0 ? 1f : -1f, u = (float) Math.cos(a) * d, w = (float) Math.sin(a) * d * sg, R = r.arena.R;
        float h = 1.35f + .10f * d + (w * w + (t.globe ? u * u : 0f)) / (2f * R), up = .45f + .22f * Encaixes.P[c.lo.chassis][Encaixes.H] * CarGL.K;
        o[0] = c.ix + c.ihx * u + lx * w + c.iux * h; o[1] = c.iy + c.ihy * u + ly * w + c.iuy * h; o[2] = c.iz + c.ihz * u + lz * w + c.iuz * h; o[3] = c.ix + c.iux * up; o[4] = c.iy + c.iuy * up; o[5] = c.iz + c.iuz * up; o[6] = 42f; o[7] = .52f; o[8] = .58f;
    }
    /** Olho a uma distância d do carro, no azimute a (mundo) e na altura h. */
    private void shot(float[] o, Car c, float a, float d, float h, float fov, float ax, float ay) {
        float g = Math.max(t.tall() ? -1e9f : 0f, c.iz), up = .22f * Encaixes.P[c.lo.chassis][Encaixes.H] * CarGL.K; o[0] = c.ix + (float) Math.cos(a) * d; o[1] = c.iy + (float) Math.sin(a) * d; o[2] = g + h; o[3] = c.ix; o[4] = c.iy; o[5] = g + .45f + up; o[6] = fov; o[7] = ax; o[8] = ay;
    }
    /** Lado (graus em relação ao nariz) de onde o carro aparece na largada sem outro carro na frente da câmera. */
    private int clear(Car me) {
        int best = -36; float bs = -1e9f; for (int a : new int[]{-36, 36, -64, 64, -105, 105, -145, 145}) {
            float m = 9f, d = 5f + len(me); for (int j = 0; j < 4; j++) { float w = me.iyaw + a * .0174533f + Math.signum(a) * .11f * j, ex = (float) Math.cos(w), ey = (float) Math.sin(w); for (int i = 0; i < r.cars.size(); i++) { Car c = r.cars.get(i); if (c == me || !c.alive) continue; float x = c.ix - me.ix, y = c.iy - me.iy, u = Math.max(0f, Math.min(d + 2f, x * ex + y * ey)); m = Math.min(m, (float) Math.hypot(x - ex * u, y - ey * u) - len(c) * .5f); } }
            float sc2 = Math.min(m, 2.2f) * 10f - Math.abs(Math.abs(a) - 36) * .05f; if (sc2 > bs + .01f) { bs = sc2; best = a; }
        }
        return best;
    }
    /** Leva a câmera de p (k = 0) até o (k = 1) girando em torno do alvo; o resultado fica em o. */
    private static void blend(float[] p, float[] o, float k, float hop) {
        if (k >= 1f) return; float ax = p[0] - p[3], ay = p[1] - p[4], az = p[2] - p[5], bx = o[0] - o[3], by = o[1] - o[4], bz = o[2] - o[5], da = (float) Math.sqrt(ax * ax + ay * ay + az * az), db = (float) Math.sqrt(bx * bx + by * by + bz * bz);
        float ta = (float) Math.atan2(ay, ax), tb = (float) Math.atan2(by, bx), ea = (float) Math.asin(az / da), eb = (float) Math.asin(bz / db), dt = tb - ta; dt -= (float) Math.floor(dt / 6.2831853f + .5f) * 6.2831853f;
        float a = ta + dt * k, e = ea + (eb - ea) * k + hop * 4f * k * (1f - k), d = da * (float) Math.pow(db / da, k); for (int i = 3; i < 9; i++) o[i] = p[i] + (o[i] - p[i]) * k;
        o[0] = o[3] + (float) (Math.cos(e) * Math.cos(a)) * d; o[1] = o[4] + (float) (Math.cos(e) * Math.sin(a)) * d; o[2] = o[5] + (float) Math.sin(e) * d;
    }
    /** Câmera de perseguição: atrás do carro e alta o bastante para ver, por cima do teto dele, a pista a 25 m; no looping e no parafuso ela gira junto com a pista. */
    private void chase(Car me, float dt) {
        St q = of(me); boolean dead = !me.alive; if (!dead) pose(me, q, 0f); float[] T = cg.T, U = cg.U, O = cg.O; boolean ride = (me.inLoop || shell) && !dead, fresh = snap, air = shell && !me.gOn; if (dead && !shell) { at[2] = Math.max(at[2], .4f); }
        if (!dead) {
            if (snap || Math.abs(O[0] - at[0]) + Math.abs(O[1] - at[1]) + (shell ? Math.abs(O[2] - at[2]) : 0f) > (shell ? 13f : 40f)) { snap = false; fresh = true; for (int i = 0; i < 3; i++) { F[i] = T[i]; V[i] = ride ? U[i] : i == 2 ? 1f : 0f; } }
            at[0] = O[0]; at[1] = O[1]; at[2] = O[2]; float kf = Math.min(1f, dt * (ride ? 15f : 6.5f)), ku = Math.min(1f, dt * (air ? 3.5f : ride ? 12f : 4f)); boolean fly = me.loopFail || air;
            for (int i = 0; i < 3; i++) { if (!fly) F[i] += ((i == 2 && !ride ? T[2] * .75f : T[i]) - F[i]) * kf; V[i] += ((ride ? U[i] : i == 2 ? 1f : 0f) - V[i]) * ku; }
        }
        float l = (float) Math.sqrt(F[0] * F[0] + F[1] * F[1] + F[2] * F[2]); if (l < 1e-3f) { F[0] = 1f; l = 1f; } for (int i = 0; i < 3; i++) F[i] /= l; l = F[0] * V[0] + F[1] * V[1] + F[2] * V[2]; for (int i = 0; i < 3; i++) V[i] -= F[i] * l; l = (float) Math.sqrt(V[0] * V[0] + V[1] * V[1] + V[2] * V[2]); if (l < 1e-3f) { V[2] = 1f; l = 1f; } for (int i = 0; i < 3; i++) V[i] /= l;
        float v = Math.min(1f, me.speed() / 62f), H = Encaixes.P[me.lo.chassis][Encaixes.H] * CarGL.K, want = 58f + 11f * v + (me.nitroT > 0 && !dead ? me.nitroLvl >= 2 ? 9f : 6f : 0f), lg = len(me), d = (4.3f + .72f * lg + .35f * Math.max(0f, H - 2.6f)) * (1f + .10f * v), hr = 1.7f + .52f * H, h = Math.max(hr, H * (25f + d) / (25f + .5f * lg) + .25f); fovS += (want - fovS) * Math.min(1f, dt * 3.5f); if (dt == 0f && fovS == 58f) fovS = want;
        for (int i = 0; i < 3; i++) { A[i] = at[i] - F[i] * d + V[i] * h; A[i + 3] = at[i] + F[i] * 9f + V[i] * (.9f + .28f * H); } if (!ride && !shell && t.kind != 3) A[2] = Math.max(A[2], at[2] * .5f + 1.2f);
        // na fita (looping, parafuso, dois níveis) o olho vai pela trilha do carro, por dentro da curva: nada fica entre a câmera e ele
        if (!dead) trail(O, U, fresh); if (ride) out = way; float dr = d + 1.5f; boolean on = !dead && !me.loopFail && !air && (ride || way - out < dr + 2f) && back(dr);
        rideW += ((on ? 1f : 0f) - rideW) * (fresh ? 1f : Math.min(1f, dt * 7f)); if (rideW < .002f) rideW = 0f;
        if (rideW > 0f && back(dr)) for (int i = 0; i < 3; i++) { A[i] += (pt[i] + pt[3 + i] * hr - A[i]) * rideW; A[i + 3] += (at[i] + F[i] * 2.4f + V[i] * (.5f + .28f * H) - A[i + 3]) * rideW; }
        float n = dead ? 0f : over(me, H, ride ? 3f : 5.5f); lift += (n - lift) * (fresh ? 1f : Math.min(1f, dt * (n > lift ? 8f : 2.2f))); for (int i = 0; i < 3; i++) A[i] += V[i] * lift; A[6] = fovS; A[7] = .5f; A[8] = .52f;
    }
    private float lift, rideW, way, out = -99f; private final float[] tr = new float[160 * 7], pt = new float[6]; private int trN, trH;
    /** Guarda o caminho do carro a cada 25 cm: posição, teto e distância percorrida (way). */
    private void trail(float[] O, float[] U, boolean clear) {
        if (clear) { trN = 0; way = 0f; out = -99f; }
        int k = trH * 7; float dx = O[0] - tr[k], dy = O[1] - tr[k + 1], dz = O[2] - tr[k + 2], l = trN == 0 ? 0f : (float) Math.sqrt(dx * dx + dy * dy + dz * dz); if (trN > 0) { way = tr[k + 6] + l; if (l < .25f) return; }
        trH = (trH + 1) % 160; if (trN < 160) trN++; k = trH * 7; for (int i = 0; i < 3; i++) { tr[k + i] = O[i]; tr[k + 3 + i] = U[i]; } tr[k + 6] = way;
    }
    /** Ponto da trilha d metros atrás do carro (posição e teto em pt); falso se a trilha ainda é curta. */
    private boolean back(float d) {
        float g = way - d; int b = -1; for (int j = 0; j < trN; j++) {
            int a = (trH - j + 160) % 160 * 7; if (tr[a + 6] > g) { b = a; continue; }
            float k = b < 0 ? 0f : (g - tr[a + 6]) / Math.max(1e-3f, tr[b + 6] - tr[a + 6]); for (int i = 0; i < 6; i++) pt[i] = b < 0 ? tr[a + i] : tr[a + i] + (tr[b + i] - tr[a + i]) * k; return true;
        }
        return false;
    }
    /** Quanto a câmera precisa subir para não entrar em outro carro nem perder o do jogador atrás dele (H = altura do carro do jogador). */
    private float over(Car me, float H, float max) {
        float need = 0f, k = CarGL.K; float[] T = cg.T, U = cg.U, O = cg.O;
        for (int i = 0; i < r.cars.size(); i++) {
            Car c = r.cars.get(i); if (c == me || !c.alive || Math.abs(A[0] - c.ix) + Math.abs(A[1] - c.iy) + Math.abs(A[2] - c.iz) > 28f) continue;
            pose(c, of(c), 0f); float[] P = Encaixes.P[c.lo.chassis]; float up = V[0] * U[0] + V[1] * U[1] + V[2] * U[2]; if (up < .3f) continue; float top = P[Encaixes.H] * k + .9f;
            float sx = T[1] * U[2] - T[2] * U[1], sy = T[2] * U[0] - T[0] * U[2], sz = T[0] * U[1] - T[1] * U[0];
            for (int j = 0; j < 7; j++) {   // pontos da linha de visão, do olho até perto do carro do jogador
                float f = j * .11f, x = A[0] + (at[0] + V[0] * .6f * H - A[0]) * f - O[0], y = A[1] + (at[1] + V[1] * .6f * H - A[1]) * f - O[1], z = A[2] + (at[2] + V[2] * .6f * H - A[2]) * f - O[2];
                float u = x * T[0] + y * T[1] + z * T[2], v = Math.max(0f, Math.abs(x * sx + y * sy + z * sz) - P[Encaixes.HW] * k), h = x * U[0] + y * U[1] + z * U[2]; u = Math.max(0f, Math.max(P[Encaixes.X0] * k - u, u - P[Encaixes.X1] * k));
                float w = 1f - Math.min(1f, (float) Math.sqrt(u * u + v * v) / 1.7f); if (w <= 0f || h < -2f) continue; need = Math.max(need, w * w * (3f - 2f * w) * (top - h) / ((1f - f) * up));
            }
        }
        return Math.max(0f, Math.min(max, need));
    }
    /** O olho está dentro deste carro? (último recurso: melhor não desenhá-lo do que mostrar o avesso dele) */
    private boolean inside(Car c) {
        float[] P = Encaixes.P[c.lo.chassis], T = cg.T, N = cg.N, U = cg.U, O = cg.O; float k = CarGL.K, x = s.eye[0] - O[0], y = s.eye[1] - O[1], z = s.eye[2] - O[2], u = x * T[0] + y * T[1] + z * T[2], v = x * N[0] + y * N[1] + z * N[2], h = x * U[0] + y * U[1] + z * U[2];
        return u > P[Encaixes.X0] * k - .35f && u < P[Encaixes.X1] * k + .35f && Math.abs(v) < P[Encaixes.HW] * k + .35f && h > -.4f && h < P[Encaixes.H] * k + .5f;
    }
    private float lead = 1f;   // 0 na fita .. 1 na pista: quanto a câmera olha adiante do carro
    /** x limitado aos poucos a ±m. */
    private static float soft(float x, float m) { x /= m; return m * x / (float) Math.sqrt(1f + x * x); }
    /** Câmera clássica, do alto: aproxima no looping, no parafuso e na pista de dois níveis. */
    private void classic(Car me, float dt) {
        if (shell) { inside(me, dt); return; }
        // a mira vai à frente do carro, nos eixos da tela; para cima ela anda menos, senão o carro encosta na borda de baixo (ali a perspectiva já mostra mais pista)
        // ao sair da fita a câmera primeiro alcança o carro (ritmo maior), depois volta a olhar adiante
        lead = me.inLoop ? 0f : Math.min(1f, lead + dt * 1.5f); float ld = lead * lead * (3f - 2f * lead), rate = me.inLoop ? 4.5f : 10f - 5.5f * ld;
        float q = .70710678f, vr = (me.vx - me.vy) * q, vu = -(me.vx + me.vy) * q, lr = vr / rate + soft(vr * .228f, 16f) * ld, lu = vu / rate + soft(vu * .228f, vu > 0f ? 5f : 11f) * ld;
        float tx = me.ix + (lr - lu) * q, ty = me.iy - (lr + lu) * q, tz = t.kind == 3 ? me.iz : Math.max(0f, me.iz) * .55f, zt = 1f;
        if (t.loopIdx >= 0) {
            int rel = t.wrap(me.idx - t.loopIdx + t.n / 2) - t.n / 2;
            if (me.inLoop || me.loopFail || (me.alive && rel >= -14 && rel <= 14)) zt = .66f;
            if (me.inLoop && !me.onScrew) { int li = t.loopIdx; float k = t.loopDir * Track.LOOP_SHIFT * .5f; float b = Math.max(0f, Math.min(1f, (me.loopTh - 4.4f) / 1.6f)); b = b * b * (3f - 2f * b); tx = (t.px[li] + t.nx[li] * k) * (1f - b) + me.ix * b; ty = (t.py[li] + t.ny[li] * k) * (1f - b) + me.iy * b; tz = 2f; }   // no fim da volta já segue o carro, que sai 12 m ao lado
        }
        if (t.screwIdx >= 0) {
            int rel = t.wrap(me.idx - t.screwIdx + t.n / 2) - t.n / 2;
            if (me.inLoop && me.onScrew) { tx = me.ix + me.vx * .2f; ty = me.iy + me.vy * .2f; tz = me.iz * .85f; }
            if (me.inLoop && me.onScrew ? me.screwX < Track.screwLen(t.screwTurns) - 32f : me.alive && !me.inLoop && rel >= -14 && rel <= 2) zt = Math.min(zt, .60f);   // abre de novo antes da saída: a próxima curva precisa aparecer
        }
        if (t.kind == 3) {
            boolean near = me.loopFail || (me.inLoop && me.onTL);
            if (!near && me.alive) for (int b = 0; b < 2 && !near; b++) if (t.tlEntry[b] >= 0) near = (t.tlEntry[b] - me.idx + t.n) % t.n <= 14 || (me.idx - t.tlExit[b] + t.n) % t.n <= 8;
            if (near) zt = .5f;
            if (me.inLoop && me.onTL) { tx = me.ix; ty = me.iy; }
        }
        peek = zt < .95f;
        boolean fast = me.alive && (me.nitroT > 0 || me.boostT > 0);
        if (fast) zt *= .95f;
        if (first) { first = false; zoom = zt; camX = tx; camY = ty; camZ = tz; }
        zoom += (zt - zoom) * Math.min(1f, dt * 2.5f);
        float k = Math.min(1f, dt * rate);
        camX += (tx - camX) * k; camY += (ty - camY) * k; camZ += (tz - camZ) * k;
        if (Math.abs(camX - tx) > 120f || Math.abs(camY - ty) > 120f) { camX = tx; camY = ty; camZ = tz; }
        float want = fast ? (me.nitroLvl >= 2 ? .095f : .065f) * Math.min(1f, me.speed() / 40f) : 0f;
        blur += (want - blur) * Math.min(1f, dt * 5f); s.radial = blur < .004f ? 0f : blur;
        shake = Math.max(0f, shake - dt * 2.2f);
        s.iso(camX, camY, camZ, s.H / 34f * zoom * 1.2f, .5f, topY(), 26f);
    }
    /** Câmera do alto dentro de uma casca: no tubo acompanha o carro; no globo fica perto do centro e abre o bastante para o carro (na batalha, os dois) caber na tela. */
    private void inside(Car me, float dt) {
        float tx, ty, tz, zt, rate; boolean snapTo = first; peek = !t.globe;
        if (t.tubo != null) {   // mira à frente do carro, ao longo do eixo, na altura entre o piso e ele
            float s0 = me.ts, v = me.alive ? me.speed() : 0f; Tubo b = t.tubo; b.at(s0, q15); float fx0 = q15[0] - q15[6] * Tubo.R, fy0 = q15[1] - q15[7] * Tubo.R, fz0 = q15[2] - q15[8] * Tubo.R, k = .45f; tx = fx0 + (me.ix - fx0) * k; ty = fy0 + (me.iy - fy0) * k; tz = fz0 + (me.iz - fz0) * k;
            b.at(s0 + Math.min(15f, v * .3f), q15); float h = .85f; tx += (q15[0] - q15[6] * Tubo.R - fx0) * h; ty += (q15[1] - q15[7] * Tubo.R - fy0) * h; tz += (q15[2] - q15[8] * Tubo.R - fz0) * h; boolean dive = s0 > b.dive0 - 60f && s0 < b.dive1 + 20f; zt = dive ? .80f : .92f; rate = 9f;
            if (Math.abs(camX - tx) + Math.abs(camY - ty) > 60f) snapTo = true;
        } else {
            final float R = Car.GLOBE_R; float gx = t.px[0], gy = t.py[0]; Car o = r.battle ? r.arena.foe(me) : null; if (o != null && !o.alive) o = null; float ax = me.ix - gx, ay = me.iy - gy, az = me.iz - R, k = o == null ? .70f : .34f;
            if (o != null) { ax += o.ix - gx; ay += o.iy - gy; az += o.iz - R; } tx = gx + ax * k; ty = gy + ay * k; tz = R + az * k; float need = 0f, asp = s.W / (float) s.H;   // metade da altura da vista (m) para caber cada carro, com folga para os botões
            for (int i = 0; i < 2; i++) { Car c = i == 0 ? me : o; if (c == null) continue; float dx = c.ix - tx, dy = c.iy - ty, dz = c.iz - tz, sx = Math.abs(dx * .70710678f - dy * .70710678f), sy = -.4226f * (dx + dy) + .8018f * dz; need = Math.max(need, Math.max(sy > 0f ? (sy + 8f) / .92f : (7.5f - sy) / 1.08f, (sx + 11f) / asp)); }
            zt = Math.max(.54f, Math.min(.92f, 14.17f / Math.max(1f, need))); rate = o == null ? 5f : 4.5f;
        }
        if (snapTo) { first = false; zoom = zt; camX = tx; camY = ty; camZ = tz; }
        zoom += (zt - zoom) * Math.min(1f, dt * (zt < zoom ? 4f : 1.3f)); float k = Math.min(1f, dt * rate); camX += (tx - camX) * k; camY += (ty - camY) * k; camZ += (tz - camZ) * k;
        float want = me.alive && me.nitroT > 0f && !t.globe ? (me.nitroLvl >= 2 ? .095f : .065f) * Math.min(1f, me.speed() / 40f) : 0f; blur += (want - blur) * Math.min(1f, dt * 5f); s.radial = blur < .004f ? 0f : blur; shake = Math.max(0f, shake - dt * 2.2f);
        s.iso(camX, camY, camZ, s.H / 34f * zoom * 1.2f, .5f, topY(), 26f);
    }
    private final float[] q15 = new float[15];
    /** Câmera livre {olho xyz, alvo xyz, fov, posição do alvo na tela ax, ay}; nulo = câmera do jogo. */
    float[] cine; float skyK = 1f; private Gfx.Prog sky;
    @Override public void back(Stage st) {
        if (!open) return;
        if (sky == null) sky = Stage.prog("céu", Shaders.FULL_V, Shaders.SKY_F, "");
        android.opengl.GLES30.glDisable(android.opengl.GLES30.GL_DEPTH_TEST); android.opengl.GLES30.glDepthMask(false); android.opengl.GLES30.glDisable(android.opengl.GLES30.GL_CULL_FACE);
        st.frame(sky); float a = 1f / st.p00, b = 1f / st.p11;
        sky.f("uA", st.Fw[0] - st.R[0] * a * st.ndcX - st.U[0] * b * st.ndcY, st.Fw[1] - st.R[1] * a * st.ndcX - st.U[1] * b * st.ndcY, st.Fw[2] - st.R[2] * a * st.ndcX - st.U[2] * b * st.ndcY);
        sky.f("uB", st.R[0] * a, st.R[1] * a, st.R[2] * a); sky.f("uC", st.U[0] * b, st.U[1] * b, st.U[2] * b); sky.f("uSk", .92f, .62f, skyK, w.look.dark > .5f ? 2.2f : .8f);
        Stage.bind(5, android.opengl.GLES30.GL_TEXTURE_2D, w.sky()); sky.i("uSky", 5); st.fullscreen(); android.opengl.GLES30.glEnable(android.opengl.GLES30.GL_DEPTH_TEST); android.opengl.GLES30.glDepthMask(true); android.opengl.GLES30.glEnable(android.opengl.GLES30.GL_CULL_FACE);
    }
    private boolean peek; boolean dry;   // dry: só simula, sem desenhar (testes)

    // ------------------------------------------------------------------ luzes: as seis mais importantes do quadro
    private final float[] li = new float[40 * 8]; private int nl;
    private void light(float x, float y, float z, float rad, float cr, float cg_, float cb, float pri) {
        if (nl >= 40 || !s.visible(x, y, z, rad)) return;
        float lk = r.planet == 2 ? .30f : r.planet == 4 ? .62f : 1f; cr *= lk; cg_ *= lk; cb *= lk;   // neve e areia refletem demais
        int o = nl++ * 8; li[o] = x; li[o + 1] = y; li[o + 2] = z; li[o + 3] = rad; li[o + 4] = cr; li[o + 5] = cg_; li[o + 6] = cb;
        float dx = x - s.fx, dy = y - s.fy; li[o + 7] = pri / (1f + (dx * dx + dy * dy) * .0016f);
    }
    private void lights() {
        if (t.globe) { float q = 1.1f + 2.4f * w.look.dark; light(t.px[0], t.py[0], Car.GLOBE_R + 3f, 46f, q, q * .96f, q * .88f, 70f); }   // refletores da arena
        for (int k = 0; k < 6; k++) {
            int b = -1; float v = 0f; for (int i = 0; i < nl; i++) if (li[i * 8 + 7] > v) { v = li[i * 8 + 7]; b = i; }
            if (b < 0) break;
            int o = b * 8; s.light(li[o], li[o + 1], li[o + 2], li[o + 3], li[o + 4], li[o + 5], li[o + 6]); li[o + 7] = 0f;
        }
        nl = 0;
    }
    /** Clarões passageiros (explosões): x, y, z, raio, r, g, b, vida, vida total. */
    private final float[] fl = new float[12 * 9]; private int nf;
    private void flash(float x, float y, float z, float rad, float cr, float cg_, float cb, float lf) {
        if (nf == 12) { System.arraycopy(fl, 9, fl, 0, 11 * 9); nf = 11; }
        int o = nf++ * 9; fl[o] = x; fl[o + 1] = y; fl[o + 2] = z; fl[o + 3] = rad; fl[o + 4] = cr; fl[o + 5] = cg_; fl[o + 6] = cb; fl[o + 7] = fl[o + 8] = lf;
    }

    // ------------------------------------------------------------------ quadro
    void draw(Car me, float dt, double now, int out) { draw(me, dt, now, out, dt); }
    /** dt = tempo da simulação (0 na pausa); real = tempo de verdade, para a câmera. */
    private Car own;   // carro do jogador neste quadro
    void draw(Car me, float dt, double now, int out, float real) {
        own = me;
        time = (float) (now % 900.0);
        tick60 += dt; ticks = 0; while (tick60 >= 1f / 60f - .0005f && ticks < 4) { tick60 -= 1f / 60f; ticks++; } if (ticks == 4 || tick60 < 0f) tick60 = 0f;
        fx.update(dt);
        for (int i = 0; i < r.cars.size(); i++) r.cars.get(i).pose(alpha);
        camera(me, dt, real);
        s.begin(time);
        w.gate(s.eye, me.ix, me.iy, me.iz + .8f, len(me), me.vx, me.vy, dt); w.lens(s.eye, r.phase == 0 && !warm ? Math.min(1f, Math.min(fly, 1f - fly) * 6f) : 0f); s.win = peek; w.place(s.fx, s.fy, s.fz, peek);
        for (int i = 0; i < r.cars.size(); i++) { Car c = r.cars.get(i); if (c.alive) car(c, dt); else of(c).mark = false; }
        items(); hazards(); shots(); debris(dt); smokestacks(); drawArcs(dt);
        for (int i = 0; i < nf; i++) {
            int o = i * 9; float k = fl[o + 7] / fl[o + 8]; light(fl[o], fl[o + 1], fl[o + 2], fl[o + 3], fl[o + 4] * k * k, fl[o + 5] * k * k, fl[o + 6] * k * k, 90f * k);
            if ((fl[o + 7] -= dt) <= 0f) { System.arraycopy(fl, --nf * 9, fl, o, 9); i--; }
        }
        lights();
        if (dry) fx.skip(); else s.render(this, w.look.fog, out);
    }
    @Override public void shadow(Stage st, float[] lvp) { w.shadow(st, lvp); }
    @Override public void solid(Stage st) { w.solid(st); }
    @Override public void blend(Stage st) { fx.draw(); }

    // ------------------------------------------------------------------ carros
    private float ground(float x, float y, int hint) { t.project(x, y, hint, pr); return t.groundZ(pr); }

    /** Pose do carro no referencial cg.O/T/U: pista plana, inclinada, rampa, salto, looping, parafuso, dois níveis e globo. */
    private void pose(Car c, St q, float dt) {
        float cy = (float) Math.cos(c.iyaw), sy = (float) Math.sin(c.iyaw); float[] T = cg.T, U = cg.U, O = cg.O;
        O[0] = c.ix; O[1] = c.iy; O[2] = c.iz; q.floor = false;
        if (shell) {   // a parede é côncava: o carro sobe o bastante para as rodas a tocarem
            float[] P = Encaixes.P[c.lo.chassis]; float R = t.globe ? Car.GLOBE_R : Tubo.R, wx = P[Encaixes.WX] * CarGL.K, wy = P[Encaixes.WY] * CarGL.K, h = c.gOn ? (wy * wy + (t.globe ? wx * wx : 0f)) / (2f * R) : 0f;
            U[0] = c.iux; U[1] = c.iuy; U[2] = c.iuz; T[0] = c.ihx; T[1] = c.ihy; T[2] = c.ihz; for (int i = 0; i < 3; i++) O[i] += U[i] * h; cg.ortho(); return;
        }
        if (c.inLoop && (c.onTL || c.onScrew)) { ride(c, c.onTL ? c.tlB ? 2 : 1 : 0); steady(q, true); return; }
        if (c.inLoop || c.loopFail || Math.abs(c.ipitch) > .02f) {
            float cp = (float) Math.cos(c.ipitch), sp = (float) Math.sin(c.ipitch), ld = Track.loopLatD(c.ipitch) * t.loopDir, R = Track.LOOP_R, k = 1f / (float) Math.sqrt(R * R + ld * ld), fT = R * cp * k, fN = ld * k;
            T[0] = cy * fT - sy * fN; T[1] = sy * fT + cy * fN; T[2] = R * sp * k; U[0] = -cy * sp; U[1] = -sy * sp; U[2] = cp; cg.ortho(); steady(q, true); return;
        }
        float g = ground(c.ix, c.iy, c.idx); boolean over = g < -50f; float low = t.kind == 3 ? t.rampZ[t.wrap(c.idx)] : 0f;
        if (over) g = low; if (t.kind != 3) g = Math.max(0f, g); q.gz = g; q.floor = !over;
        if (c.grounded && !over && O[2] < g) O[2] = g;
        float tp = 0f, tr = 0f, k;
        if (!over && O[2] - g < .5f) {   // rodas no chão: acompanha a rampa, o morro e a curva inclinada
            float a = 1.9f, b = 1.25f, gf = ground(c.ix + cy * a, c.iy + sy * a, c.idx), gr = ground(c.ix - cy * a, c.iy - sy * a, c.idx), gl = ground(c.ix - sy * b, c.iy + cy * b, c.idx), gd = ground(c.ix + sy * b, c.iy - cy * b, c.idx);
            if (gf > -50f && gr > -50f) tp = (gf - gr) / (2f * a); if (gl > -50f && gd > -50f) tr = (gl - gd) / (2f * b); k = 15f;
        } else { tp = Math.max(-.62f, Math.min(.5f, c.vz / Math.max(9f, c.speed()) * .8f)); tr = q.rol; k = 3.2f; }   // no ar o nariz segue a trajetória
        if (!q.init || dt <= 0f && q.pit == 0f) { q.init = true; q.pit = tp; q.rol = tr; } else { float m = Math.min(1f, dt * k); q.pit += (tp - q.pit) * m; q.rol += (tr - q.rol) * m; }
        T[0] = cy; T[1] = sy; T[2] = q.pit; U[0] = -cy * q.pit + sy * q.rol; U[1] = -sy * q.pit - cy * q.rol; U[2] = 1f;
        float l = (float) Math.sqrt(U[0] * U[0] + U[1] * U[1] + U[2] * U[2]); U[0] /= l; U[1] /= l; U[2] /= l; cg.ortho(); steady(q, false);
    }
    /** Ao entrar numa fita ou sair dela o nariz passa da direção em que o carro vinha para a nova em alguns quadros, e não de uma vez: o giro em torno do teto que passar de 3 rad/s vira um desvio que some aos poucos. */
    private void steady(St q, boolean ribbon) {
        float[] T = cg.T, N = cg.N;
        if (q.seen != time) {
            float e = time - q.seen, a = 0f; if (ribbon) q.rode = time; float w = time - q.rode;   // w < 0: o relógio visual recomeçou
            if (e > 0f && e < .1f && w >= 0f && w < .35f) { a = (float) Math.atan2(q.nx * N[0] + q.ny * N[1] + q.nz * N[2], q.nx * T[0] + q.ny * T[1] + q.nz * T[2]); a = Math.abs(a) > 2f ? 0f : Math.signum(a) * Math.max(0f, Math.abs(a) - 3f * e) * (float) Math.exp(-7f * e); }
            q.off = a; q.seen = time;
        }
        if (q.off != 0f) { float k = (float) Math.cos(q.off), n = (float) Math.sin(q.off); for (int i = 0; i < 3; i++) T[i] = T[i] * k + N[i] * n; cg.ortho(); }
        q.nx = T[0]; q.ny = T[1]; q.nz = T[2];
    }

    /** Pose na fita, tirada da posição desenhada (já suavizada entre passos): as rodas seguem a trajetória da faixa em que o carro está, e não a do centro da pista. */
    private void ride(Car c, int f) {
        float s = c.screwX, u = 0f; float[] T = cg.T, U = cg.U;
        for (int it = 0; it < 4; it++) {
            t.ride(f, s, 0f, f12); float x = c.ix - f12[0], y = c.iy - f12[1], z = c.iz - f12[2], d = Math.max(-4f, Math.min(4f, x * f12[3] + y * f12[4] + z * f12[5])); s += d; u = x * f12[9] + y * f12[10] + z * f12[11]; if (Math.abs(d) < .01f) break;
        }
        float ax = f12[3], ay = f12[4], az = f12[5]; for (int i = 0; i < 3; i++) U[i] = f12[6 + i]; u = Math.max(-12f, Math.min(12f, u * t.halfW / t.rideHalf(f, s)));
        t.ride(f, s + .5f, u, f12); for (int i = 0; i < 3; i++) T[i] = f12[i]; t.ride(f, s - .5f, u, f12); for (int i = 0; i < 3; i++) T[i] -= f12[i];
        if (T[0] * T[0] + T[1] * T[1] + T[2] * T[2] < .04f) { T[0] = ax; T[1] = ay; T[2] = az; }   // logo antes da fita ou logo depois dela (posição desenhada um passo atrás): vale a direção da ponta
        cg.ortho();
    }

    private void car(Car c, float dt) {
        St q = of(c); boolean seen = s.visible(c.ix, c.iy, c.iz + 1.5f, 9f);
        float rough = c.grounded && c.surface == Track.MUD ? 2.2f : dustK > .4f && c.grounded ? .7f : 0f;
        cg.tick(q.v, c, dt, ticks > 0 ? rough * Math.min(1f, c.speed() / 30f) : 0f);
        if (!seen) { q.mark = false; return; }
        pose(c, q, dt); if (open && inside(c)) { q.mark = false; return; }
        CarGL.Vis v = q.v; int sh = c.ch.shape; boolean n2 = c.nitroT > 0 && c.nitroLvl >= 2, nit = c.nitroT > 0 || c.boostT > 0;
        float dirty = Math.min(.8f, .10f + dustK * .75f + (c.surface == Track.MUD && c.grounded ? .8f : 0f)); v.dirt += (dirty - v.dirt) * Math.min(1f, dt * (c.surface == Track.MUD ? 1.2f : .04f));
        cg.steer = v.steer; cg.dist = v.dist; cg.spinA = c.spinA; cg.heat = c.barrelHeat; cg.soot = v.soot; cg.wear = .22f + .5f * v.soot; cg.dirt = v.dirt; cg.time = time; cg.slotColor = q.faixa; cg.pin = q.pin; cg.hi = hi; cg.shadow = true;
        cg.nitro = nit ? 1f : 0f; cg.brake = c.brake > .1f ? 1.7f : .30f + .4f * w.look.dark; cg.head = .12f + .88f * w.look.dark; cg.recoil = Math.max(0f, .055f * (1f - c.sinceShot / .075f)); cg.blink = c.invuln > 0 && ((int) (time * 12f) & 1) == 0; cg.emp = c.empT > 0;
        cg.add(c.lo, v); cg.pin = 0;
        ground(c, q);
        effects(c, q, sh, nit, n2);
        if (sh == Catalog.SH_CHRONOS) fireTrail(c, q);
    }

    /** Sombra de contato, farol no chão e marcas de pneu. */
    private void ground(Car c, St q) {
        float[] P = Encaixes.P[c.lo.chassis], T = cg.T, N = cg.N, O = cg.O; float K = CarGL.K; if (shell) { wall(c, q, P, K); return; }
        boolean plain = q.floor && !c.inLoop && !c.loopFail && !t.globe; float h = O[2] - q.gz;
        if (plain && h < 4.5f) {
            float m = (P[Encaixes.X0] + P[Encaixes.X1]) * .5f * K, hl = (P[Encaixes.X1] - P[Encaixes.X0]) * .5f * K * 1.10f, hw = P[Encaixes.HW] * K * 1.22f, z = q.gz + .025f, up = c.ch.hover ? .75f : 1f;
            fx.decal(Fx.GROUND, Fx.R_SHADOW, 0f, 0f, .07f, 0, .74f * up * (1f - h / 4.5f), O[0] + T[0] * m, O[1] + T[1] * m, z + T[2] * m, T[0] * hl, T[1] * hl, T[2] * hl, N[0] * hw, N[1] * hw, N[2] * hw);
        }
        float dk = w.look.dark;
        if (plain && dk > .1f && h < 2f) {   // faróis no chão à frente
            float f = P[Encaixes.X1] * K, len = 9.5f; float m = f + len;
            fx.decal2(Fx.POOL, Fx.R_POOL, .06f, 0xFFF1D8, .62f * dk, O[0] + T[0] * f, O[1] + T[1] * f, q.gz + .05f + T[2] * f, T[0] * len * 2f, T[1] * len * 2f, T[2] * len * 2f, N[0] * 4.6f, N[1] * 4.6f, N[2] * 4.6f);
        }
        int sh = c.ch.shape; boolean rubber = sh != Catalog.SH_HOVER && sh != Catalog.SH_LOCO;
        float slip = Math.max(c.lateralSlip - 4.5f, c.spinT > 0 ? 8f : 0f); if (c.brake > .6f && c.speed() > 11f && c.surface != Track.ICE) slip = Math.max(slip, 3.2f);
        float a = plain && c.grounded && rubber && c.speed() > 5f ? Math.max(0f, Math.min(.78f, slip * .11f)) : 0f;
        if (a > .02f) {
            float x = P[Encaixes.WX], y = P[Encaixes.WY]; cg.ground(x, y, 0f, a3); cg.ground(x, -y, 0f, b3);
            float dx = a3[0] - q.ax, dy = a3[1] - q.ay, d2 = dx * dx + dy * dy;
            if (!q.mark || d2 > 60f) { q.mark = true; q.la = 0f; } else if (d2 > .16f) {
                float l = (float) Math.sqrt(d2), wd = .17f * (sh == Catalog.SH_TATRA || sh == Catalog.SH_APC || sh == Catalog.SH_TRUCK || sh == Catalog.SH_TRACTOR ? 1.7f : 1f), wx = -dy / l * wd, wy = dx / l * wd; int col = c.surface == Track.MUD ? r.planet == 4 ? 0x7C5A3A : 0x3A2A1C : c.surface == Track.ICE ? 0x6E7E8C : 0x1A1918;
                fx.skid(q.ax, q.ay, q.az, a3[0], a3[1], a3[2] + .02f, wx, wy, q.la, a, col); fx.skid(q.bx, q.by, q.bz, b3[0], b3[1], b3[2] + .02f, wx, wy, q.la, a, col); q.la = a;
            } else return;
            q.ax = a3[0]; q.ay = a3[1]; q.az = a3[2] + .02f; q.bx = b3[0]; q.by = b3[1]; q.bz = b3[2] + .02f;
        } else q.mark = false;
    }

    /** Na casca: sombra de contato, luz dos faróis, fumaça dos pneus e fagulhas encostadas na parede. */
    private void wall(Car c, St q, float[] P, float K) {
        float[] T = cg.T, N = cg.N, O = cg.O, U = cg.U; q.mark = false; boolean solid = !t.globe || U[2] > .86f; if (!c.gOn) return; float v = c.speed();
        if (solid) {
            float m = (P[Encaixes.X0] + P[Encaixes.X1]) * .5f * K, hl = (P[Encaixes.X1] - P[Encaixes.X0]) * .5f * K * 1.10f, hw = P[Encaixes.HW] * K * 1.22f;
            fx.decal(Fx.GROUND, Fx.R_SHADOW, 0f, 0f, .10f, 0, .74f * (c.ch.hover ? .75f : 1f), O[0] + T[0] * m, O[1] + T[1] * m, O[2] + T[2] * m, T[0] * hl, T[1] * hl, T[2] * hl, N[0] * hw, N[1] * hw, N[2] * hw);
            float dk = w.look.dark, f = P[Encaixes.X1] * K; if (dk > .1f && !t.globe) fx.decal2(Fx.POOL, Fx.R_POOL, .10f, 0xFFF1D8, .62f * dk, O[0] + T[0] * f, O[1] + T[1] * f, O[2] + T[2] * f, T[0] * 17f, T[1] * 17f, T[2] * 17f, N[0] * 3.2f, N[1] * 3.2f, N[2] * 3.2f);
        }
        boolean loco = c.ch.shape == Catalog.SH_LOCO; float x = P[Encaixes.WX], y = P[Encaixes.WY], slip = Math.min(1.5f, (c.lateralSlip - 4.5f) / 6f); if (c.spinT > 0f) slip = 1.2f; if (c.brake > .6f && v > 12f) slip = Math.max(slip, .5f);
        for (int k = 0; k < ticks; k++) for (int sd = -1; sd <= 1; sd += 2) {
            cg.ground(x, sd * y, .12f, a3);
            if (loco || t.globe && fx.r() < .10f) { if (v > 6f) for (int e = 0; e < (loco ? 3 : 1); e++) spark(a3[0], a3[1], a3[2], c.vx * .35f + U[0] * 3f + fx.rr() * 4f, c.vy * .35f + U[1] * 3f + fx.rr() * 4f, c.vz * .35f + U[2] * 3f + fx.rr() * 4f, .2f + fx.r() * .3f, .03f, fx.r() < .3f ? 0xFFF4D0 : 0xFFA030, 1f); if (loco) continue; }
            if (slip > .05f && v > 7f && !c.ch.hover && fx.r() < .6f * slip) puff(a3[0], a3[1], a3[2], c, .40f, 1.9f, .8f + fx.r() * .7f, 0xE4E2DE, .36f + .12f * slip);
        }
    }

    private final float[] cv = new float[33];
    private void effects(Car c, St q, int sh, boolean nit, boolean n2) {
        float K = CarGL.K, v = c.speed(); float[] T = cg.T, U = cg.U, N = cg.N, O = cg.O, P = Encaixes.P[c.lo.chassis]; Gfx.Mesh m = cg.mesh(CarGL.car(c.lo.chassis, false));
        boolean jet = sh == Catalog.SH_JET, loco = sh == Catalog.SH_LOCO, hover = sh == Catalog.SH_HOVER;
        boolean diesel = loco || sh == Catalog.SH_PICKUP || sh == Catalog.SH_TRUCK || sh == Catalog.SH_HALFTRACK || sh == Catalog.SH_APC || sh == Catalog.SH_TATRA || sh == Catalog.SH_TRACTOR;
        float load = nit ? 1.6f : c.throttle > .5f ? 1f : .35f;
        for (int i = 0; i < m.nAnch; i++) {
            if (m.aType[i] != 5 && !(loco && m.aType[i] == 7)) continue;
            int o = i * 7; cg.point(m.aPar[o], m.aPar[o + 1], m.aPar[o + 2], a3); cg.dir(m.aPar[o + 3], m.aPar[o + 4], m.aPar[o + 5], d3); float sz = m.aPar[o + 6], ups = m.aPar[o + 5];
            if (jet) { burner(c, i, sz, nit, n2, v); continue; }
            if (nit) flame(c, i, sz, ups, n2, v, loco);
            if (hover) continue;
            for (int k = 0; k < ticks; k++) if (fx.r() < (loco ? .95f : diesel ? .62f : .26f) * load * (m.nAnch > 12 ? .8f : 1f) / Math.max(1, exhausts(m) * .6f)) {
                float back = ups > .5f ? .4f : 2.2f + 1.5f * load, z0 = loco ? .50f : diesel ? .38f : .22f;
                float b = fx.r() / 60f; int j = fx.emit(Fx.SMOKE, a3[0] - c.vx * b, a3[1] - c.vy * b, a3[2], d3[0] * back + c.vx * .5f + fx.rr() * .4f, d3[1] * back + c.vy * .5f + fx.rr() * .4f, Math.max(0f, d3[2]) * 2.4f + (loco ? 2.6f : .7f) + fx.r() * .7f, (loco ? 1.5f : diesel ? 1.0f : .7f) + fx.r() * .6f, z0, loco ? 2.0f : diesel ? 1.25f : .80f, diesel ? al(loco ? 0x241F1C : 0x2C2927, loco ? mode == 1 && c == own ? .30f : .66f : .34f + .1f * load) : al(0xB4B2AE, .20f + .06f * load));
                fx.drag[j] = 1.6f; fx.vr[j] = fx.rr() * .8f;
            }
        }
        float mx = 0f; for (int side = -1; side <= 1; side++) if (c.sinceShot < .05f) mx = Math.max(mx, muzzleFlash(c, side, jet));
        // estado do carro
        float L = (P[Encaixes.X1] - P[Encaixes.X0]) * .5f * K;
        if (c.shieldT > 0) { float a = Math.min(1f, c.shieldT * 2.5f); fx.now(Fx.SHIELD, O[0] + U[0] * 1.2f, O[1] + U[1] * 1.2f, O[2] + U[2] * 1.2f, Math.max(3.4f, L * 1.12f), 0f, 0x55C8FF, a, U[2] > .93f && c.grounded && !shell ? 1f : 0f); light(O[0], O[1], O[2] + 2.5f, 9f, .25f * a, .75f * a, 1.6f * a, 12f); }
        if (c.empT > 0 && fx.r() < .8f) {
            for (int k = 0; k < 3; k++) arc(O[0] + fx.rr() * L, O[1] + fx.rr() * L, O[2] + .4f + fx.r() * 1.8f, O[0] + fx.rr() * L, O[1] + fx.rr() * L, O[2] + .3f + fx.r() * 2f, .4f, .05f, 0x9FDcFF);
            light(O[0], O[1], O[2] + 2f, 7f, .3f, .8f, 1.8f, 10f);
        }
        for (int k = 0; k < ticks; k++) {
            float hx = P[Encaixes.X1] * .45f * K, px = O[0] + T[0] * hx, py = O[1] + T[1] * hx, pz = O[2] + T[2] * hx + P[Encaixes.H] * .45f * K;
            if (c.burnT > 0 && fx.r() < .72f) fire(O[0] + fx.rr() * 1.6f, O[1] + fx.rr() * 1.6f, O[2] + .3f + .9f * fx.r(), .34f + .30f * fx.r(), c.vx * .70f, c.vy * .70f);
            float hp = c.hp / Math.max(1f, c.maxHp);
            if (hp < .32f && fx.r() < .42f) { int j = fx.emit(Fx.SMOKE, px + fx.rr() * .4f, py + fx.rr() * .4f, pz, c.vx * .45f + fx.rr() * .6f, c.vy * .45f + fx.rr() * .6f, 1.8f + fx.r(), 1.1f + fx.r() * .7f, .35f, 1.5f, al(0x1C1917, .62f)); fx.drag[j] = 1.2f; fx.vr[j] = fx.rr(); }
            if (hp < .18f && fx.r() < .4f) fire(px + fx.rr() * .4f, py + fx.rr() * .4f, pz, .42f, c.vx * .6f, c.vy * .6f);
            if (c.grounded && !c.inLoop && !shell) wheels(c, q, sh, loco, jet, hover, v);
        }
    }
    private static int exhausts(Gfx.Mesh m) { int n = 0; for (int i = 0; i < m.nAnch; i++) if (m.aType[i] == 5) n++; return n; }

    static final int FL = 0x90FFFF;   // na chama, o vermelho da cor é a força do brilho em volta
    /** Chama do nitro na ponta do escapamento em a3/d3; nas chaminés ela sobe e o vento a deita para trás conforme a velocidade. */
    /** Chronos no nitro: as rodas de trás deixam duas linhas de fogo no chão, que seguem queimando e marcam o asfalto. */
    private void fireTrail(Car c, St q) {
        if (!(c.alive && c.nitroT > 0f && (c.grounded || c.inLoop) && c.speed() > 6f)) { q.burn = false; return; }
        float[] P = Encaixes.P[c.lo.chassis], f = q.f; float x = P[Encaixes.WX], y = P[Encaixes.WY]; cg.ground(x, y, 0f, a3); cg.ground(x, -y, 0f, b3);
        float mx = (a3[0] + b3[0]) * .5f, my = (a3[1] + b3[1]) * .5f, mz = (a3[2] + b3[2]) * .5f;
        float dx = mx - (f[0] + f[3]) * .5f, dy = my - (f[1] + f[4]) * .5f, dz = mz - (f[2] + f[5]) * .5f, d = (float) Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (!q.burn || d > 12f) { q.burn = true; q.carry = 0f; q.sx = mx; q.sy = my; q.sz = mz; d = 0f; }
        else {
            float step = .75f, s0 = step - q.carry;
            for (float s = s0; s <= d; s += step) { float u = s / d; for (int w = 0; w < 2; w++) { float[] to = w == 0 ? a3 : b3; int o = w * 3; blaze(f[o] + (to[0] - f[o]) * u, f[o + 1] + (to[1] - f[o + 1]) * u, f[o + 2] + (to[2] - f[o + 2]) * u); } }
            q.carry = (q.carry + d) % step;
        }
        float ex = mx - q.sx, ey = my - q.sy, l = (float) Math.sqrt(ex * ex + ey * ey);
        if (l > 1.8f) {   // chão queimado sob o fogo (um trecho a cada 1,8 m, para não gastar as marcas de pneu)
            float wx = -ey / l * .22f, wy = ex / l * .22f, hx = (a3[0] - b3[0]) * .5f, hy = (a3[1] - b3[1]) * .5f, hz = (a3[2] - b3[2]) * .5f;
            for (int sd = -1; sd <= 1; sd += 2) fx.skid(q.sx + sd * hx, q.sy + sd * hy, q.sz + sd * hz + .03f, mx + sd * hx, my + sd * hy, mz + sd * hz + .03f, wx, wy, .85f, .85f, 0x120A06);
            q.sx = mx; q.sy = my; q.sz = mz;
        }
        System.arraycopy(a3, 0, f, 0, 3); System.arraycopy(b3, 0, f, 3, 3);
        light(mx, my, mz + .8f, 9f, 2.2f, .9f, .22f, 11f);
    }
    private void blaze(float x, float y, float z) {
        float sz = .36f + .15f * fx.r();
        int j = fx.emit(Fx.FIRE, x + fx.rr() * .08f, y + fx.rr() * .08f, z + sz * .7f, fx.rr() * .15f, fx.rr() * .15f, .25f + fx.r() * .45f, 1.5f + fx.r() * .9f, sz, sz * 1.25f, 0xFFFFE8D0); fx.vr[j] = fx.rr() * .3f; fx.drag[j] = .5f;
        if (fx.r() < .04f) { int k = fx.emit(Fx.SMOKE, x, y, z + .7f, 0f, 0f, 1.1f + fx.r(), 1.2f + fx.r() * .6f, .35f, 1.3f, al(0x1C1917, .34f)); fx.vr[k] = fx.rr(); }
    }

    private void flame(Car c, int i, float sz, float ups, boolean n2, float v, boolean loco) {
        float len = (2.6f + 1.6f * (float) Math.abs(Math.sin(time * 47f + i * 2.1f))) * (n2 ? 1.35f : 1f) * (ups > .5f ? 1f : 1f), wd = (.36f + .10f * sz) * (n2 ? 1.25f : 1f) * (loco ? 1.5f : 1f), seed = (i * .37f) % 1f, k = n2 ? 1f : 0f;
        if (ups > .5f) {
            float w1 = Math.min(1f, v / 45f), bend = w1 * 1.35f, px = a3[0], py = a3[1], pz = a3[2], cs = cg.T[0], sn = cg.T[1], tz = cg.T[2]; float h = (float) Math.sqrt(cs * cs + sn * sn) + 1e-6f; int M = 9; len *= (1f + .25f * w1) * .9f; float d = len / (M - 1);
            for (int j = 0; j < M; j++) {
                cv[j * 3] = px; cv[j * 3 + 1] = py; cv[j * 3 + 2] = pz; float ph = bend * (float) Math.pow((j + .5f) / M, .9f), a = (float) Math.sin(ph), b = (float) Math.cos(ph);
                px += (cg.U[0] * b - cs * a) * d; py += (cg.U[1] * b - sn * a) * d; pz += (cg.U[2] * b - tz * a) * d;
            }
            fx.curve(Fx.R_NITRO, cv, M, wd, FL, 1f, seed, k, .5f);
        } else fx.beam(Fx.R_NITRO, a3[0], a3[1], a3[2], d3[0], d3[1], d3[2], len, wd, FL, 1f, seed, k, .5f);
        for (int j = 0; j < ticks; j++) if (fx.r() < .5f) spark(a3[0], a3[1], a3[2], d3[0] * 14f + c.vx * .4f, d3[1] * 14f + c.vy * .4f, d3[2] * 14f + fx.rr() * 2f, .22f, .035f, n2 ? 0xFFB040 : 0x8FD0FF, 3f);
        float g = .75f + .25f * (float) Math.sin(time * 61f + i); if (n2) light(a3[0] + d3[0] * 1.6f, a3[1] + d3[1] * 1.6f, a3[2] + d3[2] * 1.6f + .4f, 10f, 5.2f * g, 2.3f * g, .5f * g, 16f); else light(a3[0] + d3[0] * 1.6f, a3[1] + d3[1] * 1.6f, a3[2] + d3[2] * 1.6f + .4f, 9f, .7f * g, 1.9f * g, 5f * g, 15f);
    }
    /** Pós-combustão do caça: sempre acesa, enorme com nitro. */
    private void burner(Car c, int i, float sz, boolean nit, boolean n2, float v) {
        float len = (nit ? n2 ? 12f : 9f : 1.6f + Math.min(2f, .04f * v)) * (.85f + .3f * (float) Math.abs(Math.sin(time * 40f + i))), wd = nit ? .95f * (n2 ? 1.15f : 1f) : .62f;
        if (mode == 1) len *= nit ? .5f : .8f;   // visto por trás, um jato comprido taparia a pista
        fx.beam(Fx.R_NITRO, a3[0], a3[1], a3[2], d3[0], d3[1], d3[2], len, wd, nit ? 0x48FFFF : FL, nit ? 1f : .85f, i * .3f, nit ? n2 ? 1f : .5f : 0f, .4f);
        float g = (nit ? 1f : .22f) * (.8f + .2f * (float) Math.sin(time * 50f + i)); light(a3[0] + d3[0] * 2f, a3[1] + d3[1] * 2f, a3[2] + .5f, nit ? 13f : 7f, nit ? 6f * g : 1.4f * g, nit ? 2.9f * g : 2.6f * g, nit ? .8f * g : 6f * g, nit ? 17f : 5f);
        if (nit) for (int j = 0; j < ticks; j++) if (fx.r() < .6f) spark(a3[0] + d3[0] * len * .5f, a3[1] + d3[1] * len * .5f, a3[2], d3[0] * 18f + c.vx * .3f + fx.rr() * 2f, d3[1] * 18f + c.vy * .3f + fx.rr() * 2f, fx.rr() * 2f, .35f, .05f, 0xFFA030, 2f);
    }

    private float muzzleFlash(Car c, int side, boolean jet) {
        int wp = c.lo.weapon[Catalog.PRIMARY]; if (wp < 0) return 0f; boolean dual = jet || Catalog.isDual(wp);
        if (dual ? side == 0 : side != 0) return 0f;
        if (jet && !Catalog.isDual(wp) && ((c.gunAlt & 1) == 1 ? 1 : -1) != side) return 0f;   // tiro alternado do caça
        Race.muzzle(c.lo, side, b3); cg.point(b3[0] / CarGL.K, b3[1] / CarGL.K, b3[2] / CarGL.K, a3); cg.dir(1f, 0f, 0f, d3);
        float k = 1f - c.sinceShot / .05f, z = (wp == Catalog.W_VULCAN || wp == Catalog.W_VULCANX2 ? 1.25f : 1f) * (.75f + .5f * fx.r());
        fx.beam(Fx.R_FLAME, a3[0], a3[1], a3[2], d3[0], d3[1], d3[2], 1.5f * z, .26f * z, 0xFFFFFF, k, fx.r(), 0f, .8f);
        fx.now(Fx.GLOW, a3[0] + d3[0] * .35f, a3[1] + d3[1] * .35f, a3[2], .85f * z, 0f, 0xFFC870, k, 1f);
        light(a3[0] + d3[0] * .8f, a3[1] + d3[1] * .8f, a3[2] + .4f, 7f, 5.5f * k, 3.4f * k, 1.2f * k, 14f);
        if (ticks > 0 && fx.r() < .3f) { int j = fx.emit(Fx.SMOKE, a3[0], a3[1], a3[2], c.vx * .6f + d3[0] * 3f, c.vy * .6f + d3[1] * 3f, .8f, .5f, .12f, .5f, al(0xC8C4BC, .20f)); fx.drag[j] = 2f; }
        return 1f;
    }

    /** Fumaça, poeira, lama, neve e faíscas saindo das rodas de trás. */
    private void wheels(Car c, St q, int sh, boolean loco, boolean jet, boolean hover, float v) {
        float[] P = Encaixes.P[c.lo.chassis]; float x = P[Encaixes.WX], y = P[Encaixes.WY]; int zone = c.surface;
        t.project(c.ix, c.iy, c.idx, pr); float off = Math.abs(pr.d); boolean wall = off > t.halfW - 1.42f && !t.open[t.wrap(pr.idx)] && v > 8f; float wd = pr.d > 0f ? 1f : -1f; int wi = t.wrap(pr.idx);
        if (wall) {   // raspando na mureta
            for (int k = 0; k < 3; k++) { float e = fx.rr() * 2.4f; spark(c.ix + t.tx[wi] * e + t.nx[wi] * wd * 1.3f, c.iy + t.ty[wi] * e + t.ny[wi] * wd * 1.3f, c.iz + .5f + fx.r() * .5f, c.vx * .55f - t.nx[wi] * wd * fx.r() * 5f, c.vy * .55f - t.ny[wi] * wd * fx.r() * 5f, fx.r() * 4f, .3f + fx.r() * .3f, .03f, 0xFFC060, 1f); }
        }
        for (int sd = -1; sd <= 1; sd += 2) {
            if (loco) {   // rodas de aço: fagulhas raspando no asfalto
                float in = Math.max(Math.min(2f, (c.lateralSlip - 5f) / 5f), .25f + Math.min(.3f, v / 150f)); if (v < 6f) continue;
                for (int ax = 0; ax < 2; ax++) { if (fx.r() > 1.1f * in + .1f) continue; cg.ground(ax == 0 ? -2.9f : -.95f, sd * y, .06f, a3); for (int k = 0; k < 4; k++) spark(a3[0], a3[1], a3[2] + .05f, c.vx * .35f + fx.rr() * 6f + cg.N[0] * sd * 3f, c.vy * .35f + fx.rr() * 6f + cg.N[1] * sd * 3f, 1f + fx.r() * 4.5f, .3f + fx.r() * .4f, .035f, fx.r() < .3f ? 0xFFF4D0 : 0xFFA030, 1f); }
                continue;
            }
            cg.ground(x, sd * y, .12f, a3); float px = a3[0], py = a3[1], pz = a3[2];
            if (zone == Track.MUD && v > 5f && !hover) { for (int k = 0; k < 3; k++) if (fx.r() < .6f) { int j = fx.emit(Fx.CHIP, px, py, pz, c.vx * .35f + fx.rr() * 3f, c.vy * .35f + fx.rr() * 3f, 2.5f + fx.r() * 4.5f, .5f + fx.r() * .4f, r.planet == 4 ? .014f + .026f * fx.r() : .025f + .05f * fx.r(), r.planet == 4 ? .024f : .045f, al(r.planet == 4 ? 0xC09A6C : 0x3B2A1A, .95f)); fx.grav[j] = 16f; fx.vr[j] = fx.rr() * 9f; fx.str[j] = 0f; } if (fx.r() < .25f) puff(px, py, pz, c, .4f, r.planet == 4 ? 1.9f : 1.3f, .8f, r.planet == 4 ? dustC : 0x4A3826, .4f); continue; }
            if (zone == Track.ACID && v > 5f && !hover) { if (fx.r() < .6f) { int j = fx.emit(Fx.STREAK, px, py, pz, c.vx * .4f + fx.rr() * 3f, c.vy * .4f + fx.rr() * 3f, 2f + fx.r() * 3.5f, .4f + fx.r() * .3f, .035f, .035f, 0xE070C020); fx.grav[j] = 14f; } if (fx.r() < .25f) puff(px, py, pz, c, .35f, 1.2f, .8f, 0xA8C878, .34f); continue; }
            if (zone == Track.LAVA && !hover) { if (fx.r() < .7f) fire(px, py, pz + .1f, .42f, c.vx * .4f, c.vy * .4f); if (fx.r() < .5f) spark(px, py, pz, c.vx * .4f + fx.rr() * 4f, c.vy * .4f + fx.rr() * 4f, 2f + fx.r() * 5f, .7f, .035f, 0xFF7A20, 1f); continue; }
            if (zone == Track.ICE && v > 6f) { if (fx.r() < .30f + .06f * c.lateralSlip) puff(px, py, pz, c, .30f, 1.2f, .7f, 0xF2F8FF, .42f); continue; }
            if (hover) { if (dustK > .4f && v > 10f && fx.r() < .3f) puff(px, py, pz, c, .4f, 1.6f, .8f, dustC, .25f); continue; }
            float slip = Math.min(1.6f, (c.lateralSlip - 5f) / 6f); if (c.spinT > 0) slip = 1.2f; if (c.brake > .6f && v > 14f) slip = Math.max(slip, .45f);
            if (slip > .05f && v > 9f && zone != Track.OIL && fx.r() < .62f * slip) puff(px, py, pz, c, .42f, 2.1f, .9f + fx.r() * .8f, dustK > .4f ? dustC : 0xE4E2DE, .40f + .12f * slip);
            float dk = dustK * Math.min(1.2f, v / 32f); if (off > 8.6f) dk = Math.max(dk * 1.35f, .16f * Math.min(1f, v / 25f));
            if (dk > .03f && fx.r() < dk * .75f) puff(px, py, pz, c, .30f, 1.7f, .8f + fx.r() * .7f, dustC, .20f + .16f * dk);
        }
    }
    private void puff(float x, float y, float z, Car c, float a, float b, float lf, int col, float op) {
        int j = fx.emit(Fx.SMOKE, x, y, z + .1f, c.vx * .32f + fx.rr() * .9f, c.vy * .32f + fx.rr() * .9f, .7f + fx.r() * .9f, lf, a, b * (.8f + .4f * fx.r()), al(col, op)); fx.drag[j] = 1.9f; fx.vr[j] = fx.rr() * 1.2f;
    }
    private void spark(float x, float y, float z, float vx, float vy, float vz, float lf, float sz, int col, float drag) { int j = fx.emit(Fx.STREAK, x, y, z, vx, vy, vz, lf, sz, sz * .5f, 0xFF000000 | col); fx.grav[j] = 15f; fx.drag[j] = drag; fx.floor[j] = flat ? .03f : -1e9f; }
    private void fire(float x, float y, float z, float sz, float vx, float vy) { int j = fx.emit(Fx.FIRE, x, y, z, vx + fx.rr() * .6f, vy + fx.rr() * .6f, 1.8f + fx.r() * 1.8f, .35f + fx.r() * .35f, sz, sz * 1.35f, 0xFFFFE8D0); fx.vr[j] = fx.rr() * .6f; fx.drag[j] = .8f; }

    private final float[] ar = new float[10 * 7]; private int nar;
    private void arcs(float ax, float ay, float az, float bx, float by, float bz) { int o = nar * 7; if (nar < 10) nar++; else o = rnd.nextInt(10) * 7; ar[o] = ax; ar[o + 1] = ay; ar[o + 2] = az; ar[o + 3] = bx; ar[o + 4] = by; ar[o + 5] = bz; ar[o + 6] = .22f; }
    private void drawArcs(float dt) { for (int i = 0; i < nar; i++) { int o = i * 7; arc(ar[o], ar[o + 1], ar[o + 2], ar[o + 3], ar[o + 4], ar[o + 5], 1.1f, .09f, 0x8FD4FF); if ((ar[o + 6] -= dt) <= 0f) { System.arraycopy(ar, --nar * 7, ar, o, 7); i--; } } }
    /** Raio elétrico em ziguezague. */
    private void arc(float ax, float ay, float az, float bx, float by, float bz, float amp, float wd, int col) {
        int M = 8; for (int i = 0; i < M; i++) { float k = i / (M - 1f), e = i == 0 || i == M - 1 ? 0f : amp; cv[i * 3] = ax + (bx - ax) * k + fx.rr() * e; cv[i * 3 + 1] = ay + (by - ay) * k + fx.rr() * e; cv[i * 3 + 2] = az + (bz - az) * k + fx.rr() * e; }
        fx.curve(Fx.R_TRACER, cv, M, wd, col, 1f, 0f, 0f, .9f);
    }

    // ------------------------------------------------------------------ itens, minas e tiros
    private static final int[] PICK = {0x57E08A, 0xFF5A4A, 0x4FC3FF};
    private void items() {
        for (int i = 0; i < r.pickOn.length; i++) {
            if (!r.pickOn[i]) continue; if (shell) { item(i); continue; }
            int k = t.pkIdx[i], ty = t.pkType[i]; float x = t.px[k] + t.nx[k] * t.pkOff[i], y = t.py[k] + t.ny[k] * t.pkOff[i], z = t.kind == 3 ? t.rampZ[k] : Math.max(0f, t.groundZ(at(k, t.pkOff[i])));
            if (!s.visible(x, y, z + 1f, 3f)) continue;
            float bob = .55f + .22f * (float) Math.sin(time * 3f + i), sz = 2.35f; Stage.Item it = s.add(cg.mesh(ty == 0 ? "w_grana" : ty == 1 ? "w_reparo" : "w_municao"));
            it.place(0, x, y, z + bob, time * 1.5f + i, sz); it.bx = x; it.by = y; it.bz = z + 1.5f; it.br = 3f; it.dirt = 0f; it.wear = .05f; float g = .22f + .10f * (float) Math.sin(time * 4f + i); int c = PICK[ty]; it.flash[0] = (c >> 16 & 255) / 255f * g; it.flash[1] = (c >> 8 & 255) / 255f * g; it.flash[2] = (c & 255) / 255f * g;
            float p = (time * .8f + i * .37f) % 1f; fx.now(Fx.RING, x, y, z + .06f, 1.9f, 0f, c, .85f, .6f); fx.now(Fx.RING, x, y, z + .07f, .8f + 1.6f * p, 0f, c, .7f * (1f - p), .5f); fx.now(Fx.GLOW, x, y, z + bob + .8f, 2.6f, 0f, c, .16f, 1f);
        }
    }
    /** Item preso à parede da casca: gira em torno da normal dela. */
    private void item(int i) {
        float[] p = r.arena.pick[i]; int ty = r.arena.pickType[i], c = PICK[ty]; float x = p[0], y = p[1], z = p[2]; if (!s.visible(x, y, z, 4f)) return;
        float near = 1f; if (r.phase == 0 && !warm) {   // na abertura a câmera passa perto da parede: um item colado nela taparia o carro
            float ex = s.eye[0] - x, ey = s.eye[1] - y, ez = s.eye[2] - z; near = Math.max(0f, Math.min(1f, ((float) Math.sqrt(ex * ex + ey * ey + ez * ez) - 8f) / 5f)); if (near <= 0f) return;
        }
        float bob = .60f + .22f * (float) Math.sin(time * 3f + i), g = .22f + .10f * (float) Math.sin(time * 4f + i), sz = (t.globe ? 3.0f : 2.5f) * near; Stage.Item it = s.add(cg.mesh(ty == 0 ? "w_grana" : ty == 1 ? "w_reparo" : "w_municao")); stand(it, x + p[3] * bob, y + p[4] * bob, z + p[5] * bob, p[3], p[4], p[5], time * 1.5f + i, sz);
        it.bx = x; it.by = y; it.bz = z; it.br = 4f; it.dirt = 0f; it.wear = .05f; it.flash[0] = (c >> 16 & 255) / 255f * g; it.flash[1] = (c >> 8 & 255) / 255f * g; it.flash[2] = (c & 255) / 255f * g;
        fx.now(Fx.GLOW, x + p[3] * 1.4f, y + p[4] * 1.4f, z + p[5] * 1.4f, 3.0f + .5f * (float) Math.sin(time * 4f + i), 0f, c, .34f * near, 1f); light(x + p[3] * 2f, y + p[4] * 2f, z + p[5] * 2f, 6f, it.flash[0] * 5f, it.flash[1] * 5f, it.flash[2] * 5f, 3f);
    }
    /** Põe a malha em pé numa superfície de normal n (unitária), girada de ang em torno dela, com escala k. */
    private void stand(Stage.Item it, float x, float y, float z, float nx, float ny, float nz, float ang, float k) {
        float ux, uy, uz; if (Math.abs(nx) < .8f) { ux = 1f - nx * nx; uy = -nx * ny; uz = -nx * nz; } else { ux = -ny * nx; uy = 1f - ny * ny; uz = -ny * nz; } float l = 1f / (float) Math.sqrt(ux * ux + uy * uy + uz * uz); ux *= l; uy *= l; uz *= l; float vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
        float c = (float) Math.cos(ang) * k, n = (float) Math.sin(ang) * k; it.node(0, ux * c + vx * n, vx * c - ux * n, nx * k, x, uy * c + vy * n, vy * c - uy * n, ny * k, y, uz * c + vz * n, vz * c - uz * n, nz * k, z);
    }
    private Track.Proj at(int idx, float d) { pr.idx = idx; pr.idxF = idx; pr.d = d; return pr; }

    private void hazards() {
        for (int i = 0; i < r.hazards.size(); i++) {
            Race.Hazard h = r.hazards.get(i); if (!s.visible(h.x, h.y, h.z, h.r + 3f)) continue; float z = flat ? Math.max(0f, h.z) : h.z, nx = h.nx, ny = h.ny, nz = h.nz, ux = 1f, uy = 0f, uz = 0f, vx = 0f, vy = 1f, vz = 0f;
            if (shell) { if (Math.abs(nx) < .8f) { ux = 1f - nx * nx; uy = -nx * ny; uz = -nx * nz; } else { ux = -ny * nx; uy = 1f - ny * ny; uz = -ny * nz; } float l = 1f / (float) Math.sqrt(ux * ux + uy * uy + uz * uz); ux *= l; uy *= l; uz *= l; vx = ny * uz - nz * uy; vy = nz * ux - nx * uz; vz = nx * uy - ny * ux; }   // dois eixos na parede
            if (h.type == Race.H_MINE) {
                Stage.Item it = s.add(cg.mesh("w_mina")); stand(it, h.x + nx * .02f, h.y + ny * .02f, z + nz * .02f, nx, ny, nz, h.x, 3.2f); it.bx = h.x; it.by = h.y; it.bz = z; it.br = 2f; boolean on = h.arm > 0 ? ((int) (time * 9f) & 1) == 0 : ((int) (time * 2.6f) & 1) == 0; it.lit[3] = on ? 2.4f : .1f; it.dirt = .1f;
                if (on) { fx.now(Fx.GLOW, h.x + nx * .62f, h.y + ny * .62f, z + nz * .62f, 1.5f, 0f, 0xFF3020, .8f, 1f); light(h.x + nx * .9f, h.y + ny * .9f, z + nz * .9f, 4.5f, 3.4f, .25f, .15f, 4f); }
            } else {
                float a = Math.min(1f, h.ttl / 1.2f), pull = shell ? .35f : .08f, o1 = h.r * 1.35f, o2 = h.r * 1.15f;
                if (h.type == Race.H_OIL) fx.decal(Fx.GROUND, Fx.R_OIL, (Math.abs(h.x) * .13f) % 1f, 0f, pull, 0, .96f * a, h.x + nx * .03f, h.y + ny * .03f, z + nz * .03f, ux * o1, uy * o1, uz * o1, vx * o1, vy * o1, vz * o1);
                else {
                    fx.decal(Fx.GROUND, Fx.R_SCORCH, (Math.abs(h.x) * .13f) % 1f, 0f, pull, 0, .8f * a, h.x + nx * .03f, h.y + ny * .03f, z + nz * .03f, ux * o2, uy * o2, uz * o2, vx * o2, vy * o2, vz * o2);
                    for (int k = 0; k < ticks * 4; k++) { double g = fx.r() * 6.2832; float e = h.r * (float) Math.sqrt(fx.r()) * .95f; float gc = (float) Math.cos(g) * e, gs = (float) Math.sin(g) * e; if (fx.r() < .62f * a) fire(h.x + ux * gc + vx * gs + nx * .1f, h.y + uy * gc + vy * gs + ny * .1f, z + uz * gc + vz * gs + nz * .1f, .80f + .55f * fx.r(), 0f, 0f); }
                    if (ticks > 0 && fx.r() < .30f * a) { int j = fx.emit(Fx.SMOKE, h.x + fx.rr() * h.r * .6f, h.y + fx.rr() * h.r * .6f, z + 1.4f, -.8f, .6f, 2.6f, 1.6f + fx.r(), .8f, 2.6f, al(0x1A1614, .5f)); fx.vr[j] = fx.rr() * .7f; }
                    float g = a * (.8f + .2f * (float) Math.sin(time * 23f + i)); light(h.x + nx * 1.6f, h.y + ny * 1.6f, z + nz * 1.6f, 13f, 6.5f * g, 2.6f * g, .5f * g, 20f);
                }
            }
        }
    }

    private void shots() {
        float lag = (1f - alpha) / 60f;
        for (int i = 0; i < r.projs.size(); i++) {
            Race.Proj q = r.projs.get(i); if (!q.alive) continue; float q3 = shell ? q.vz : 0f, x = q.x - q.vx * lag, y = q.y - q.vy * lag, z = q.z - q3 * lag; if (!s.visible(x, y, z, 6f)) continue;
            float v = (float) Math.sqrt(q.vx * q.vx + q.vy * q.vy + q3 * q3) + 1e-4f, ux = q.vx / v, uy = q.vy / v, uz = q3 / v;
            float ex = s.eye[0] - x, ey = s.eye[1] - y, ez = s.eye[2] - z, fina = Math.min(1f, .05f * (float) Math.sqrt(ex * ex + ey * ey + ez * ez));   // perto da câmera a traçante afina, em vez de virar um jato
            switch (q.type) {
                case Race.P_BULLET: fx.beam(Fx.R_TRACER, x - ux * 3.4f, y - uy * 3.4f, z - uz * 3.4f, ux, uy, uz, 3.4f, .13f * fina, 0xFFC04A, .4f + .6f * fina, 0f, 0f, .6f); break;
                case Race.P_BULLET50: fx.beam(Fx.R_TRACER, x - ux * 4.8f, y - uy * 4.8f, z - uz * 4.8f, ux, uy, uz, 4.8f, .19f * fina, 0xFF8A2A, .4f + .6f * fina, 0f, 0f, .6f); break;
                case Race.P_RAIL: fx.beam(Fx.R_TRACER, x - ux * 22f, y - uy * 22f, z, ux, uy, 0f, 22f, .22f, 0xB0E4FF, 1f, 0f, 0f, .6f); break;
                case Race.P_PLASMA: fx.now(Fx.GLOW, x, y, z, 1.5f, 0f, 0x40E0FF, 1f, 1f); break;
                case Race.P_MISSILE: {
                    float ac = Math.max(0f, Math.min(1f, (v - 25f) / 80f)); Stage.Item it = s.add(cg.mesh("w_missil")); aim(it, x, y, z, ux, uy, uz, 1.75f); it.bx = x; it.by = y; it.bz = z; it.br = 2f; it.dirt = 0f;
                    float fl = (.9f + 2.2f * ac) * (.85f + .3f * fx.r()), bx = x - ux * .85f, by = y - uy * .85f, bz = z - uz * .85f;
                    fx.beam(Fx.R_FLAME, bx, by, bz, -ux, -uy, -uz, fl, .24f + .14f * ac, 0xFFFFFF, 1f, fx.r(), 0f, .5f); fx.now(Fx.GLOW, bx - ux * .3f, by - uy * .3f, bz - uz * .3f, 1.5f, 0f, 0xFF9A40, .7f, 1f); light(bx - ux, by - uy, bz - uz + .3f, 9f, 5f, 2.6f, .8f, 13f);
                    int m = ticks * (1 + (int) (v / 60f)); for (int k = 0; k < m; k++) { float e = .6f + k * v / 60f / Math.max(1, m) * ticks; int j = fx.emit(Fx.SMOKE, bx - ux * e, by - uy * e, bz - uz * e, q.vx * .04f + fx.rr() * .35f, q.vy * .04f + fx.rr() * .35f, .35f, .85f + fx.r() * .55f, .20f, .85f, al(0xDAD6D0, .52f)); fx.vr[j] = fx.rr(); fx.drag[j] = 1.5f; }
                    break; }
                case Race.P_MORTAR: {
                    if (!shell) z += q.vz * -lag; Stage.Item it = s.add(cg.mesh("w_granada")); float a = (float) Math.atan2(uy, ux), p = time * 14f + i, c = (float) Math.cos(a), n = (float) Math.sin(a), cp = (float) Math.cos(p), sp = (float) Math.sin(p), k = 2.6f;
                    it.node(0, c * cp * k, -n * k, c * sp * k, x, n * cp * k, c * k, n * sp * k, y, -sp * k, 0f, cp * k, z); it.bx = x; it.by = y; it.bz = z; it.br = 2f; it.dirt = 0f;
                    for (int j = 0; j < ticks; j++) if (fx.r() < .7f) { int e = fx.emit(Fx.SMOKE, x, y, z, 0f, 0f, .4f, .6f, .14f, .5f, al(0xB8B4AE, .34f)); fx.vr[e] = fx.rr(); }
                    break; }
                default: break;
            }
        }
    }

    /** Aponta a malha (que olha para +x) na direção unitária u. */
    private static void aim(Stage.Item it, float x, float y, float z, float ux, float uy, float uz, float k) {
        float h = (float) Math.sqrt(ux * ux + uy * uy), sx = h < 1e-3f ? 0f : -uy / h, sy = h < 1e-3f ? 1f : ux / h, wx = uy * 0f - uz * sy, wy = uz * sx - ux * 0f, wz = ux * sy - uy * sx;   // lado = z × u; topo = u × lado
        it.node(0, ux * k, sx * k, wx * k, x, uy * k, sy * k, wy * k, y, uz * k, 0f, wz * k, z);
    }

    // ------------------------------------------------------------------ explosões, estojos, impactos
    void explosion(float x, float y, float rad) {
        float z = 0f; Car dead = null;
        for (int i = 0; i < r.cars.size(); i++) { Car c = r.cars.get(i); if (!c.alive && Math.abs(c.x - x) + Math.abs(c.y - y) < .6f) dead = c; }
        if (shell) z = r.exZ; else if (dead != null) z = t.kind == 3 || dead.z > 0f ? dead.z : 0f; else if (t.kind == 3) z = r.exZ; else z = Math.max(0f, ground(x, y, -1));
        float d = (float) Math.hypot(x - camX, y - camY); shake = Math.min(1f, shake + rad / 11f * Math.max(0f, 1f - d / 70f));
        if (d > 95f) return;
        boolean big = rad >= 10.5f; float k = rad / 11f; int i;
        i = fx.emit(Fx.BOOM, x, y, z + 2.0f * k + .4f, 0f, 0f, 1.1f, big ? 2.0f : 1.5f, 6.8f * k, 8.2f * k, 0xFF5A524A); fx.rot[i] = fx.rr() * .5f;
        for (int n = big ? 3 : 1, e = 0; e < n; e++) { i = fx.emit(Fx.BOOM, x + fx.rr() * 2.6f * k, y + fx.rr() * 2.6f * k, z + (1.2f + 2.6f * fx.r()) * k, fx.rr() * .8f, fx.rr() * .8f, 1.4f, 1.3f + fx.r() * .5f, 3.6f * k, 4.8f * k, 0xFF4A443E); fx.rot[i] = fx.rr() * 1.2f; fx.wait[i] = .05f + .09f * e; }
        i = fx.emit(Fx.GLOW, x, y, z + 2f * k, 0f, 0f, 0f, .16f, 9f * k, 13f * k, 0xA0FFB870);
        i = fx.emit(Fx.RING, x, y, z + .12f, 0f, 0f, 0f, .40f, 1f, rad * 1.2f, 0x90FFA850); fx.str[i] = .6f; fx.var[i] = 1;
        for (int e = Math.round(34 * k); e > 0; e--) { double a = fx.r() * 6.2832; float v = 9f + 24f * fx.r(); spark(x, y, z + 1f, (float) Math.cos(a) * v, (float) Math.sin(a) * v, 3f + 15f * fx.r(), .45f + .8f * fx.r(), .045f + .03f * fx.r(), fx.r() < .35f ? 0xFFF0C0 : 0xFF9A30, .7f); }
        for (int e = Math.round(9 * k); e > 0; e--) { i = fx.emit(Fx.SMOKE, x + fx.rr() * 1.8f, y + fx.rr() * 1.8f, z + 1.5f + fx.r() * 2f, fx.rr() * 1.4f - .7f, fx.rr() * 1.4f + .5f, 2.2f + fx.r() * 2f, 2.0f + fx.r() * 1.6f, 1.3f * k, 3.9f * k, al(0x26211E, .55f)); fx.vr[i] = fx.rr() * .5f; fx.drag[i] = .5f; fx.wait[i] = .22f + .25f * fx.r(); }
        for (int e = Math.round(12 * k); e > 0; e--) { double a = fx.r() * 6.2832; float v = 9f + 7f * fx.r(); i = fx.emit(Fx.SMOKE, x + (float) Math.cos(a) * 1.4f, y + (float) Math.sin(a) * 1.4f, z + .4f, (float) Math.cos(a) * v, (float) Math.sin(a) * v, .9f, .8f + fx.r() * .5f, .7f * k, 2.2f * k, al(dustK > 0f ? dustC : 0x9A948C, .34f)); fx.drag[i] = 3.2f; fx.vr[i] = fx.rr(); }
        for (int e = big ? 9 : 4; e > 0; e--) { double a = fx.r() * 6.2832; float v = 5f + 9f * fx.r(); i = fx.emit(Fx.FIRE, x, y, z + 1f, (float) Math.cos(a) * v, (float) Math.sin(a) * v, 5f + 9f * fx.r(), .5f + .5f * fx.r(), .85f * k, .30f * k, 0xFFFFE8D0); fx.grav[i] = 15f; fx.vr[i] = fx.rr() * 2f; }
        flash(x, y, z + 3f * k, 27f * k, 13f, 5.8f, 1.5f, big ? .95f : .6f);
        if (!shell && (z < .6f || t.kind == 3)) fx.scorch(x, y, z, rad * .46f);
        if (big) wreck(x, y, z, dead);
    }
    void casing(float x, float y, float z, float vx, float vy, boolean big) {
        int i = fx.emit(Fx.CHIP, x, y, z, vx, vy, 3f + 3f * fx.r(), 1.1f + .5f * fx.r(), big ? .055f : .042f, big ? .13f : .095f, 0xFFE0A848); fx.grav[i] = 14f; fx.vr[i] = 12f + 14f * fx.r(); fx.floor[i] = shell ? -1e9f : t.kind == 3 ? z - 1.6f : .05f; fx.str[i] = 1f;
    }
    void hit(int kind, float x, float y, float z, float p) {
        if (Math.hypot(x - camX, y - camY) > 60) return;
        if (kind == 3) { for (int i = 0; i < 4; i++) spark(x, y, z, fx.rr() * 7f, fx.rr() * 7f, fx.rr() * 7f, .15f + .2f * fx.r(), .028f, fx.r() < .5f ? 0xFFF0C0 : 0xFFB040, 1.5f); fx.emit(Fx.GLOW, x, y, z, 0, 0, 0, .08f, .6f, .9f, 0xFFFFC060); }
        else if (kind == 0) { for (int i = 0; i < 5; i++) spark(x + fx.rr() * .4f, y + fx.rr() * .4f, z + fx.rr() * .3f, fx.rr() * 9f, fx.rr() * 9f, 1f + fx.r() * 6f, .18f + .22f * fx.r(), .03f, fx.r() < .5f ? 0xFFF0C0 : 0xFFB040, 1.5f); fx.emit(Fx.GLOW, x, y, z, 0, 0, 0, .09f, .9f, 1.2f, 0xFFFFC060); }
        else if (kind == 1) { int n = Math.min(26, (int) (p * 1.6f)); for (int i = 0; i < n; i++) spark(x + fx.rr() * .6f, y + fx.rr() * .6f, z + fx.rr() * .4f, fx.rr() * 12f, fx.rr() * 12f, 1f + fx.r() * 6f, .25f + .4f * fx.r(), .035f, fx.r() < .4f ? 0xFFF0C0 : 0xFFA038, 1.2f); if (p > 7f) { fx.emit(Fx.GLOW, x, y, z, 0, 0, 0, .12f, 1.6f, 2.4f, 0xFFFFC878); shake = Math.min(1f, shake + .12f); } }
        else {
            z = flat ? Math.max(0f, z) : z; int i = fx.emit(Fx.RING, x, y, z + .5f, 0f, 0f, 0f, .60f, 2f, 34f, 0xC050B8FF); fx.str[i] = .7f; fx.var[i] = 1; i = fx.emit(Fx.RING, x, y, z + 1.4f, 0f, 0f, 0f, .46f, 1f, 23f, 0xA08898FF); fx.str[i] = .5f; fx.var[i] = 1;
            fx.emit(Fx.GLOW, x, y, z + 1.4f, 0f, 0f, 0f, .24f, 4f, 7f, 0x9060B8FF); flash(x, y, z + 3f, 22f, 1.2f, 3.4f, 8f, .5f);
            for (int e = 0; e < 7; e++) { float a = p + fx.rr() * .75f, l = 12f + 18f * fx.r(); arcs(x, y, z + 1.1f, x + (float) Math.cos(a) * l, y + (float) Math.sin(a) * l, z + .4f + fx.r() * 1.6f); }
            for (int e = 0; e < 26; e++) { float a = p + fx.rr() * .7f, v = 24f + 26f * fx.r(); int j = fx.emit(Fx.STREAK, x, y, z + 1.2f, (float) Math.cos(a) * v, (float) Math.sin(a) * v, fx.rr() * 5f, .3f + .3f * fx.r(), .05f, .02f, 0xFF90D8FF); fx.drag[j] = 1.6f; }
        }
    }

    // ------------------------------------------------------------------ destroços
    private static final class Deb { Gfx.Mesh m; float x, y, z, vx, vy, vz, ax, ay, az, an, sp, life, k, gz, s; int col; boolean fire; }
    private static final class Wreck { Loadout lo; int col; float x, y, z, yaw, rol, life; }
    private final ArrayList<Deb> debs = new ArrayList<>(), dPool = new ArrayList<>(); private final ArrayList<Wreck> wrecks = new ArrayList<>();
    private final Gfx.Mesh[] deb = new Gfx.Mesh[6];

    /** Peças que voam na explosão: roda, motor, câmbio, porta, capô e chapa. */
    private void parts() {
        for (int i = 0; i < deb.length; i++) {
            Kit k = new Kit(0, 0, 0, 4f); k.aoH = 0f; k.frame(0, 0, 0, 1, 0, 0, 0, 1, 0, false);
            if (i == 0) { k.lathe(0, 0, 18, Kit.TYRE, .30f, -.16f, .50f, -.17f, .60f, -.10f, .62f, 0f, .60f, .10f, .50f, .17f, .30f, .16f); k.lathe(0, 0, 14, Kit.STEEL, .02f, -.05f, .20f, -.08f, .31f, -.15f, .31f, .15f, .20f, .06f, .02f, .09f); }
            else if (i == 1) { k.box(-.55f, -.32f, -.35f, .55f, .32f, .22f, Kit.IRON); for (int sd = -1; sd <= 1; sd += 2) { k.box(-.48f, sd * .30f - .14f, .16f, .48f, sd * .30f + .14f, .44f, Kit.STEEL); for (int e = 0; e < 4; e++) k.tube(-.36f + e * .24f, sd * .42f, .30f, -.42f + e * .22f, sd * .68f, .02f, .055f, 6, Kit.RUST); } k.lathe(0, 0, 12, Kit.CHROME, .22f, .44f, .24f, .60f, .10f, .66f, .01f, .66f); k.tube(.55f, 0, -.05f, .68f, 0, -.05f, .26f, 12, Kit.IRON); }
            else if (i == 2) { k.lathe(0, 0, 12, Kit.STEEL, .02f, -.62f, .13f, -.60f, .16f, -.20f, .28f, .02f, .34f, .30f, .34f, .44f, .02f, .46f); k.tube(0, 0, -.6f, 0, 0, -1.25f, .05f, 8, Kit.RUST); }
            else if (i == 3) { k.box(-.62f, -.045f, -.40f, .62f, .045f, .14f, Kit.PAINT); k.beam(-.50f, 0, .12f, -.26f, 0, .52f, .06f, .06f, Kit.PAINT); k.beam(.58f, 0, .12f, .44f, 0, .52f, .06f, .06f, Kit.PAINT); k.beam(-.28f, 0, .52f, .46f, 0, .52f, .06f, .06f, Kit.PAINT); }
            else if (i == 4) { float[] pf = {.62f, 0f, .58f, .05f, .30f, .16f, 0f, .12f, -.30f, .17f, -.58f, .06f, -.62f, 0f, -.56f, .02f, -.30f, .12f, 0f, .07f, .30f, .11f, .56f, .01f}; k.prism(-.55f, .55f, pf, Kit.PAINT, false); }
            else { k.box(-.34f, -.22f, -.012f, .30f, .20f, .012f, Kit.WORN); k.box(.02f, -.22f, .010f, .10f, .26f, .06f, Kit.RUST); }
            k.flush(0, 0, 0); deb[i] = k.meshes.get(0);
        }
    }

    private void wreck(float x, float y, float z, Car c) {
        int pin = c != null ? of(c).pin : 0, col = c == null ? 0xFF6E6A66 : pin != 0 ? pin : c.ch.color;
        for (int i = 0; i < 17; i++) {
            Deb d = dPool.isEmpty() ? new Deb() : dPool.remove(dPool.size() - 1); int k = i < 4 ? 0 : i == 4 ? 1 : i == 5 ? 2 : i < 9 ? 3 : i < 12 ? 4 : 5; d.m = deb[k]; d.col = col;
            double a = fx.r() * 6.2832; float v = 8f + 17f * fx.r(); d.x = x + (float) Math.cos(a) * .8f; d.y = y + (float) Math.sin(a) * .8f; d.z = z + 1f; d.vx = (float) Math.cos(a) * v; d.vy = (float) Math.sin(a) * v; d.vz = 8f + 14f * fx.r();
            float ax = fx.rr(), ay = fx.rr(), az = fx.rr(), l = (float) Math.sqrt(ax * ax + ay * ay + az * az) + 1e-3f; d.ax = ax / l; d.ay = ay / l; d.az = az / l; d.an = fx.r() * 6f; d.sp = 5f + 11f * fx.r(); d.life = 3.4f + 1.8f * fx.r(); d.k = k == 0 ? 1.0f : k < 3 ? 1.25f : 1.35f; d.gz = t.kind == 3 ? z : shell ? -1e9f : 0f; d.s = c != null ? c.ts : 0f; d.fire = i % 3 == 0; debs.add(d);
        }
        while (debs.size() > 60) dPool.add(debs.remove(0));
        if (c != null && !shell && !c.fell && !c.loopCrash && !c.inLoop) { Wreck q = new Wreck(); q.lo = c.lo; q.col = pin; q.x = x; q.y = y; q.z = z; q.yaw = c.iyaw; q.rol = fx.rr() * .10f; q.life = 9f; wrecks.add(q); if (wrecks.size() > 5) wrecks.remove(0); }
    }

    private final float[] n4 = new float[4];
    private void debris(float dt) {
        for (int i = 0; i < debs.size(); i++) {
            Deb d = debs.get(i); d.life -= dt; if (d.life <= 0f) { dPool.add(d); debs.remove(i--); continue; }
            d.vz -= 24f * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.an += d.sp * dt; float rest = d.gz + .16f;
            if (shell && dt > 0f) {   // quica por dentro da casca
                d.s = r.arena.wall(d.x, d.y, d.z, d.s, n4); float over = n4[3] - r.arena.R + .2f; if (over > 0f) { float vn = d.vx * n4[0] + d.vy * n4[1] + d.vz * n4[2]; d.x -= n4[0] * over; d.y -= n4[1] * over; d.z -= n4[2] * over; if (vn > 0f) { float e = vn * 1.35f; d.vx = (d.vx - e * n4[0]) * .8f; d.vy = (d.vy - e * n4[1]) * .8f; d.vz = (d.vz - e * n4[2]) * .8f; d.sp *= .8f; } }
            }
            if (d.z < rest) { d.z = rest; if (Math.abs(d.vz) > 3f && ticks > 0) for (int e = 0; e < 3; e++) spark(d.x, d.y, rest, d.vx * .3f + fx.rr() * 4f, d.vy * .3f + fx.rr() * 4f, fx.r() * 4f, .3f, .03f, 0xFFB050, 1f); d.vz = Math.abs(d.vz) > 1.5f ? -d.vz * .35f : 0f; d.vx *= .7f; d.vy *= .7f; d.sp *= .72f; }
            if (d.fire && d.life > 1f) for (int e = 0; e < ticks; e++) { float b = fx.r() / 60f; if (fx.r() < .8f) fire(d.x - d.vx * b, d.y - d.vy * b, d.z + .15f - d.vz * b, .32f, d.vx * .7f, d.vy * .7f); if (fx.r() < .8f) { int j = fx.emit(Fx.SMOKE, d.x - d.vx * b, d.y - d.vy * b, d.z + .25f - d.vz * b, d.vx * .15f, d.vy * .15f, .9f, .8f + fx.r() * .6f, .30f, 1.05f, al(0x241F1C, .42f)); fx.vr[j] = fx.rr(); } }
            if (!s.visible(d.x, d.y, d.z, 2f)) continue;
            float ex = s.eye[0] - d.x, ey = s.eye[1] - d.y, ez = s.eye[2] - d.z, perto = Math.min(1f, .2f * (float) Math.sqrt(ex * ex + ey * ey + ez * ez) - .5f); if (perto <= 0f) continue;   // peça que voa na direção da câmera encolhe, em vez de tapar a tela
            Stage.Item it = s.add(d.m); float c = (float) Math.cos(d.an), n = (float) Math.sin(d.an), q = 1f - c, a = d.ax, b = d.ay, e = d.az, k = d.k * perto * Math.min(1f, d.life * 2.5f);
            it.node(0, (c + a * a * q) * k, (a * b * q - e * n) * k, (a * e * q + b * n) * k, d.x, (a * b * q + e * n) * k, (c + b * b * q) * k, (b * e * q - a * n) * k, d.y, (a * e * q - b * n) * k, (b * e * q + a * n) * k, (c + e * e * q) * k, d.z);
            CarGL.color(it.paint, d.col); it.soot = .75f; it.wear = .7f; it.dirt = 0f; it.bx = d.x; it.by = d.y; it.bz = d.z; it.br = 2f;
        }
        for (int i = 0; i < wrecks.size(); i++) {
            Wreck q = wrecks.get(i); q.life -= dt; if (q.life <= 0f) { wrecks.remove(i--); continue; }
            if (!s.visible(q.x, q.y, q.z + 1f, 9f)) continue;
            float sink = Math.max(0f, 1.6f - q.life) * 1.5f, cy = (float) Math.cos(q.yaw), sy = (float) Math.sin(q.yaw); cg.T[0] = cy; cg.T[1] = sy; cg.T[2] = 0f; cg.U[0] = sy * q.rol; cg.U[1] = -cy * q.rol; cg.U[2] = 1f; cg.ortho(); cg.O[0] = q.x; cg.O[1] = q.y; cg.O[2] = q.z - .36f - sink;
            cg.steer = 0f; cg.dist = 0f; cg.spinA = 0f; cg.heat = 0f; cg.soot = 1.15f; cg.wear = .85f; cg.dirt = 0f; cg.nitro = 0f; cg.brake = 0f; cg.head = 0f; cg.recoil = 0f; cg.blink = cg.emp = cg.hi = false; cg.slotColor = 0xFF2A2624; int i0 = s.nItems; cg.pin = q.col; cg.add(q.lo, null); cg.pin = 0;
            Stage.Item it = s.pool.get(i0); for (int n = 0; n < it.m.nNodes; n++) if (it.m.nType[n] == Gfx.N_WHEEL) java.util.Arrays.fill(it.node, n * 12, n * 12 + 12, 0f);   // as rodas voaram
            float a = Math.min(1f, q.life / 2.2f), hz = q.z + .7f;
            for (int k = 0; k < ticks; k++) {
                if (fx.r() < .55f * a) fire(q.x + cy * fx.rr() * 2f - sy * fx.rr(), q.y + sy * fx.rr() * 2f + cy * fx.rr(), hz + fx.r() * .5f, .62f, 0f, 0f);
                if (fx.r() < .30f * a) { int j = fx.emit(Fx.SMOKE, q.x + fx.rr(), q.y + fx.rr(), hz + 1f, -1.0f + fx.rr() * .4f, .75f + fx.rr() * .4f, 2.4f + fx.r(), 1.9f + fx.r() * 1.2f, .6f, 2.5f, al(0x1E1A18, .52f)); fx.vr[j] = fx.rr() * .6f; }
            }
            float g = a * (.8f + .2f * (float) Math.sin(time * 21f + i)); light(q.x, q.y, q.z + 2.4f, 10f, 4.4f * g, 1.8f * g, .4f * g, 9f);
        }
    }

    private void smokestacks() {
        int k = 0;
        for (int i = 0; i < w.smokes.size() && k < 4; i++) {
            float[] q = w.smokes.get(i); if (!s.visible(q[0], q[1], q[2] + 3f, 8f)) continue; k++; boolean hot = q[3] > .5f;
            for (int e = 0; e < ticks; e++) {
                if (fx.r() < .13f) { int j = fx.emit(Fx.SMOKE, q[0] + fx.rr() * .5f, q[1] + fx.rr() * .5f, q[2], -1.1f + fx.rr() * .3f, .8f + fx.rr() * .3f, 2.6f + fx.r() * .8f, 4.2f + fx.r() * 1.5f, 1.0f, 3.9f, al(hot ? 0x2A2320 : 0xA8A29A, hot ? .5f : .38f)); fx.vr[j] = fx.rr() * .3f; }
                if (hot && fx.r() < .10f) spark(q[0], q[1], q[2], fx.rr() * 2f, fx.rr() * 2f, 5f + fx.r() * 4f, 1.2f, .04f, 0xFF7A28, .5f);
            }
        }
    }

    // ------------------------------------------------------------------ textos sobre a cena
    private static final class Pop { float x, y, z, life; String text; int color; }
    private final ArrayList<Pop> pops = new ArrayList<>();
    void popup(float x, float y, String text, int color) { Pop q = new Pop(); q.x = x; q.y = y; q.text = text; q.color = color; q.life = 1.4f; if (!flat) for (Car c : r.cars) if (Math.abs(c.x - x) + Math.abs(c.y - y) < 1f) q.z = c.z; pops.add(q); if (pops.size() > 12) pops.remove(0); }

    /** Nomes e vida dos rivais e avisos que sobem (bônus, itens). */
    private final android.graphics.Path tri = new android.graphics.Path();
    void labels(Canvas cv, Paint tp, Paint bar, float dp, float dt, GameView g) {
        boolean quiet = r.phase == 0 && r.countdown > 1.2f;
        tp.setTextAlign(Paint.Align.CENTER);
        for (int i = 0; i < r.cars.size(); i++) {
            Car c = r.cars.get(i); if (c.local && c.alive && r.battle && mode == 0 && !open) {   // na batalha vista de cima, uma seta mostra qual é o carro do jogador
                s.project(c.ix, c.iy, c.iz + 3.6f, a3); float x = a3[0], y = a3[1] - (3f + 1.5f * (float) Math.sin(time * 5f)) * dp, h = 8f * dp; tri.reset(); tri.moveTo(x - h, y - h * 1.1f); tri.lineTo(x + h, y - h * 1.1f); tri.lineTo(x, y); tri.close(); bar.setStyle(Paint.Style.STROKE); bar.setStrokeWidth(3f * dp); bar.setColor(0xB0000000); cv.drawPath(tri, bar); bar.setStyle(Paint.Style.FILL); bar.setColor(0xFFFFC83D); cv.drawPath(tri, bar); }
            if (c.local || !c.alive || quiet) continue;
            float up = Encaixes.P[c.lo.chassis][Encaixes.H] * CarGL.K + 1.35f; if (shell) s.project(c.ix, c.iy, c.iz + up + 1.2f, a3); else s.project(c.ix, c.iy, Math.max(c.iz, t.kind == 3 ? -1e9f : 0f) + up, a3); if (a3[0] < -90 * dp || a3[0] > s.W + 90 * dp || a3[1] < -10 * dp || a3[1] > s.H + 20 * dp) continue; float al = Math.min(1f, (a3[2] / s.H * 34f - .28f) * 9f) * g.clear(a3[0], a3[1]); if (al <= .02f) continue; int A1 = (int) (255f * al), A2 = (int) (150f * al);   // os muito distantes não têm nome
            tp.setTextSize(10.5f * dp); float x = a3[0], y = a3[1], h = 17f * dp, f = Math.max(0f, Math.min(1f, c.hp / Math.max(1f, c.maxHp)));
            tp.setColor(0xB0000000); tp.setAlpha(A2); cv.drawText(c.name, x + dp, y + dp, tp); tp.setColor(0xFF000000 | mix(c.color, 0xFFFFFF, .35f)); tp.setAlpha(A1); cv.drawText(c.name, x, y, tp);
            bar.setStyle(Paint.Style.FILL); bar.setColor(0x90000000); bar.setAlpha(A2); cv.drawRect(x - h - dp, y + 2.6f * dp, x + h + dp, y + 6.4f * dp, bar); bar.setColor(f > .5f ? 0xFF5BD068 : f > .25f ? 0xFFFFC23D : 0xFFFF4B3A); bar.setAlpha(A1); cv.drawRect(x - h, y + 3.6f * dp, x - h + 2f * h * f, y + 5.4f * dp, bar);
        }
        tp.setTextSize(16f * dp);
        for (int i = 0; i < pops.size(); i++) {
            Pop q = pops.get(i); q.life -= dt; if (q.life <= 0f) { pops.remove(i--); continue; }
            float a = Math.min(1f, q.life / .5f); s.project(q.x, q.y, q.z + 3f + (1.4f - q.life) * 4f, a3);
            tp.setColor(0xFF000000); tp.setAlpha((int) (a * 170f)); cv.drawText(q.text, a3[0] + 1.6f * dp, a3[1] + 1.6f * dp, tp); tp.setColor(q.color); tp.setAlpha((int) (a * 255f)); cv.drawText(q.text, a3[0], a3[1], tp);
        }
        tp.setAlpha(255);
    }
    private static int mix(int a, int b, float k) { int o = 0; for (int i = 0; i < 24; i += 8) o |= Math.round((a >> i & 255) * (1f - k) + (b >> i & 255) * k) << i; return o; }
    void clear() { fx.clear(); pops.clear(); debs.clear(); wrecks.clear(); nf = 0; shake = 0f; }
}
