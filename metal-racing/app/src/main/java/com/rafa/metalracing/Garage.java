package com.rafa.metalracing;

import android.opengl.GLES30;

import java.nio.ByteBuffer;
import java.util.ArrayList;

/**
 * Garagem dos menus: o cenário é uma imagem pronta (renderizada com a mesma câmera) e o carro é o modelo 3D completo, com sombra macia,
 * reflexo no piso, faróis e poeira no ar. As telas dizem qual carro mostrar, onde e com que zoom.
 */
final class Garage implements Stage.Extra {
    /** Câmera do cenário: distância e altura do ponto de foco, inclinação e o trecho do fundo coberto pela imagem (em tangentes). */
    private static final float D = 17f, ZC = 1.25f, EL = (float) Math.toRadians(9), XM = .86f, YB = .26f, YT = .38f, TN = .2647f, Z0 = .034f;
    private static final int KEEP = 6;
    private final Stage s; private final CarGL cg; private final Fx fx; private final Gfx.Env env; private final int plate, vao; private final Gfx.Prog pPlate, pShad;
    private final float[] a3 = new float[3], d3 = new float[3]; static final float[] BLACK = {0f, 0f, 0f};
    final Bench bench;   // a troca de peças acontece aqui

    // o que a tela pede
    Loadout show; float wantX = .62f, wantY = .60f, wantZ = 1f, wantDim = 1f; int slot = NetSession.SLOT_COLORS[0]; boolean sway; int[] near = {};
    // estado
    private float ax = .62f, ay = .60f, zoom = 1f, dim = 1f, time, tick, yaw = 2.15f, vel, idle, pulse = 1f, boost; private boolean first = true; private int ticks; private Loadout cur;
    private final ArrayList<String> recent = new ArrayList<>();

    Garage(Stage s, CarGL cg, Fx fx) {
        this.s = s; this.cg = cg; this.fx = fx;
        env = new Gfx.Env(s.fs, "garagem.env"); plate = Fx.tex2(s.fs, "garagem.tex");
        pPlate = new Gfx.Prog("garagem", Shaders.FULL_V, Shaders.PLATE_F); pShad = new Gfx.Prog("piso", Shaders.SOFTSH_V, Shaders.SOFTSH_F);
        int[] t = new int[1]; GLES30.glGenVertexArrays(1, t, 0); vao = t[0];
        bench = new Bench(this, s, cg, fx);
        Gfx.check("garagem");
    }

    /** Luz e ar da garagem (ao voltar de uma corrida). */
    void apply() {
        s.env = env; set(s.sun, -.30f, .62f, .74f); set(s.sunC, 2.5f, 2.35f, 2.15f); set(s.lift, 0f, 0f, 0f); set(s.gain, 1f, 1f, 1f); set(s.dirtC, .25f, .2f, .15f);
        s.fog[3] = 0f; s.fogP[0] = 500f; s.fogP[1] = s.fogP[2] = s.fogP[3] = 0f; s.exposure = 1f; s.envK = 1f; s.bloomK = .8f; s.vignette = .22f; s.saturation = 1.04f; s.radial = 0f; s.fade = 1f; s.shBox = 9f; s.shZ0 = -.5f; s.shZ1 = 8f;
        fx.clear(); Fx.Layer l = Fx.layer(70, .10f, .06f, .035f, .010f, 0f, .35f, 1f, .72f, .45f, .55f, 1f, true); l.half = 7.5f; fx.weather = new Fx.Layer[]{l}; fx.weatherZ = 0f; fx.weatherK = 1f;
    }
    private static void set(float[] o, float a, float b, float c) { o[0] = a; o[1] = b; o[2] = c; }

    /** O dedo girou o carro (em pixels da tela): o lado virado para o jogador acompanha o dedo, como quem gira uma miniatura na mesa. */
    void drag(float dx) { aim = false; vel = 0f; yaw -= dx * 7.5f / Math.max(1f, s.W); idle = 0f; }
    void fling(float v) { vel = Math.max(-7f, Math.min(7f, -v * 7.5f / Math.max(1f, s.W))); idle = 0f; }

    // arma comprada ou melhorada: o carro mostra o lado certo, a câmera chega perto, a peça nova desce, encaixa e é soldada
    private static final float COME = .5f, LAND = 1.65f, DONE = 3.8f; private int fgSlot = -1, fgW, fgL; private float fg, fgX, fgY, fgZ, fgYaw; private boolean aim, fgAll, fgAt;
    /** slot recebe a arma w no nível l: inteira (all) ou só a peça do nível. Começa quando o carro da vaga já é o atualizado. */
    void forge(int slot, int w, int l, boolean all) { fgSlot = slot; fgW = w; fgL = l; fgAll = all; fg = 0f; aim = true; fgAt = false; }
    void calm() { fgSlot = -1; }
    private static float soft(float u) { u = Math.max(0f, Math.min(1f, u)); return u * u * (3f - 2f * u); }
    /** Guarda o ponto do carro onde a peça encaixa e o ângulo que a deixa à vista (peça só de um lado: o carro vira esse lado). */
    private void spot() {
        int n = cg.addN; if (n == 0) { calm(); return; } float c = (float) Math.cos(yaw), si = (float) Math.sin(yaw), side = 0f; for (int i = 0; i < n; i++) side += cg.addAt[i * 3 + 1] * c - cg.addAt[i * 3] * si;
        boolean rear = fgSlot == Catalog.REAR; fgYaw = rear ? -.72f : cg.addLow ? 2.8f : 2.2f; if (rear ? side < -.1f : side > .1f) fgYaw = 3.1415927f - fgYaw;
        int b = 0; float bv = -1e9f, sw = (float) Math.sin(fgYaw), cw = (float) Math.cos(fgYaw); for (int i = 0; i < n; i++) { float x = cg.addAt[i * 3] * c + cg.addAt[i * 3 + 1] * si, y = cg.addAt[i * 3 + 1] * c - cg.addAt[i * 3] * si, v = x * sw + y * cw; if (v > bv + .01f) { bv = v; b = i; fgX = x; fgY = y; fgZ = cg.addAt[i * 3 + 2]; } }
        fgAt = true;
    }
    private void forging(float dt) {
        boolean hit = fg >= LAND && fg - dt < LAND;
        for (int i = 0; i < cg.addN; i++) {
            float x = cg.addAt[i * 3], y = cg.addAt[i * 3 + 1], z = cg.addAt[i * 3 + 2];
            if (hit) bench.weld(x, y, z, 14); else if (fg > LAND + .15f && fg < LAND + 1f && fx.r() < dt * 38f) bench.weld(x + fx.rr() * .12f, y + fx.rr() * .12f, z + fx.rr() * .08f, 3);
        }
        if (hit) bench.snd(Race.SFX_FIT); if (fg >= LAND + .15f && fg - dt < LAND + .15f) bench.snd(Race.SFX_WELD);
    }

    // ------------------------------------------------------------------ malhas completas, lidas fora da thread do jogo
    private boolean reading; private volatile ByteBuffer got; private volatile String gotName;
    void request(final String n) {
        if (reading) return;
        reading = true;
        Thread t = new Thread(() -> { ByteBuffer b = null; try { b = Gfx.readAll(s.fs, n + ".bin"); } catch (Throwable ignored) { } got = b; gotName = n; }, "malha");
        t.start();
    }
    private void take() {
        if (gotName == null) return;
        String n = gotName; ByteBuffer b = got; got = null; gotName = null; reading = false;
        if (b == null) throw new Gfx.Fail("malha " + n);
        if (n.startsWith("t_")) { cg.raw(n, b); return; }
        cg.put(n, new Gfx.Mesh(b, n)); if (n.charAt(0) == 'v') touch(n);
    }
    private void touch(String n) {
        recent.remove(n); recent.add(0, n);
        while (recent.size() > KEEP) { String o = recent.remove(recent.size() - 1); cg.drop(o); cg.drop("c" + o.substring(1)); cg.drop("k" + o.substring(1)); cg.forget(Integer.parseInt(o.substring(1))); }
    }
    /** Carrega já (na thread de carga) a malha completa de um carro. */
    void preload(int id) { String n = CarGL.car(id, true); cg.mesh(n); if (CarGL.lid(id)) cg.mesh(CarGL.cap(id)); if (CarGL.bare(id)) cg.mesh(CarGL.engine(0, true)); touch(n); }
    /** A malha n já pode ser desenhada? Se não, vai para a fila de leitura. */
    boolean ready(String n) { if (n.startsWith("t_") ? cg.hasRaw(n) : cg.has(n)) return true; request(n); return false; }
    private boolean ready(int id, int engine, int tyre, boolean kit) { return ready(CarGL.car(id, true)) && (!kit || ready(CarGL.kit(id, true))) && (!CarGL.lid(id) || ready(CarGL.cap(id))) && (!CarGL.bare(id) || ready(CarGL.engine(engine, true))) && (tyre == 0 || ready(CarGL.tyre(tyre, true))); }

    /** Escolhe o carro do quadro: enquanto a malha nova não chega, o anterior continua na tela. */
    private void pick() {
        take();
        if (show == null) return;
        if (!ready(show.chassis, show.part[Catalog.ENGINE], show.part[Catalog.TIRES], CarGL.kitted(show))) return;
        if (cur == null || cur.chassis != show.chassis) { if (cur != null) { pulse = 0f; boost = 1f; } touch(CarGL.car(show.chassis, true)); }
        cur = show;
        for (int id : near) if (!ready(id, 0, 0, false)) break;
    }

    // ------------------------------------------------------------------ quadro
    void draw(float dt, int out) {
        dt = Math.min(dt, .1f); time += dt; if (time > 900f) time -= 900f;
        tick += dt; ticks = 0; while (tick >= 1f / 60f - .0005f && ticks < 4) { tick -= 1f / 60f; ticks++; } if (ticks == 4 || tick < 0f) tick = 0f;
        pick();
        if (bench.turn(dt)) { calm(); bench.draw(dt, ticks, out); return; }
        float k = first ? 1f : Math.min(1f, dt * 6.5f); first = false;
        ax += (wantX - ax) * k; ay += (wantY - ay) * k; zoom += (wantZ - zoom) * Math.min(1f, k * 2.4f); dim += (wantDim - dim) * k;
        pulse = Math.min(1f, pulse + dt * 3.2f); boost = Math.max(0f, boost - dt * 1.7f); idle += dt;
        vel *= (float) Math.exp(-2.2f * dt); yaw += vel * dt;
        if (idle > 2.6f || boost > 0f) { float a = Math.min(1f, (idle - 2.6f) * .8f); if (sway) { float w = 2.15f + .42f * (float) Math.sin(time * .22f), d = w - yaw; d -= (float) Math.floor(d / 6.2831853f + .5f) * 6.2831853f; yaw += d * Math.min(1f, dt * 1.3f) * Math.max(0f, a); } else yaw += dt * (.38f * Math.max(0f, a) + 5.5f * boost * boost); }
        if (Math.abs(yaw) > 60f) yaw %= 6.2831853f;
        float near = 0f; if (fgSlot >= 0 && fgAt) { fg += dt; near = soft(Math.min(fg / COME, (DONE - fg) / .8f)); if (fg >= DONE) calm(); else if (aim) { float d = fgYaw - yaw; d -= (float) Math.floor(d / 6.2831853f + .5f) * 6.2831853f; yaw += d * Math.min(1f, dt * 5.5f); idle = 0f; } }
        fx.update(dt);
        float ce = (float) Math.cos(EL), se = (float) Math.sin(EL);
        float zm = zoom, cx = ax, cy = ay, ppm = s.H / (2f * D * TN);
        if (near > 0f && cur != null) {   // aproxima e leva a peça para o meio da vaga
            zm += Math.max(0f, 1.9f * Math.min(1.05f, zoom / Screens.fits(cur, 8.6f)) - zoom) * near; float c = (float) Math.cos(yaw), si = (float) Math.sin(yaw), px = fgX * c - fgY * si, py = fgX * si + fgY * c, pz = fgZ - ZC, q = ppm * zm * D / (D - ce * py - se * pz) * near;
            cx -= px * q / s.W; cy += (ce * pz - se * py) * q / s.H;
        }
        s.camera(0f, 0f, ZC, ppm * zm, cx, cy, (float) Math.toDegrees(2.0 * Math.atan(TN / zm)), 1f, 0f, 0f, 0f, -se, ce);
        s.begin(time); float light = .25f + .75f * pulse * pulse; s.exposure = light; s.fade = bench.veil;
        if (cur != null) car(dt);
        for (int i = 0; i < 4; i++) { double a = Math.PI / 4 + i * Math.PI / 2; s.light(4.3f * (float) Math.cos(a), 4.3f * (float) Math.sin(a), .22f, 4.6f, 2.6f, .72f, .10f); }
        s.render(this, BLACK, out);
    }

    private void car(float dt) {
        cg.axes(yaw); cg.O[0] = cg.O[1] = 0f; cg.O[2] = Z0;
        cg.steer = .55f * (float) Math.max(-1, Math.min(1, Math.sin(time * .31f) * 1.6f)); cg.dist = 0f; cg.spinA = 0f; cg.heat = 0f; cg.soot = 0f; cg.wear = .16f; cg.dirt = .05f; cg.time = time; cg.slotColor = slot; cg.hi = true; cg.shadow = true;
        cg.nitro = 0f; cg.brake = .35f; cg.head = 1f; cg.recoil = 0f; cg.blink = cg.emp = false;
        cg.hood = 0f; cg.engine = true; boolean on = fgSlot >= 0 && cur.weapon[fgSlot] == fgW && cur.wlvl[fgSlot] == fgL; if (on) { float u = Math.min(1f, (fg - COME) / (LAND - COME)); cg.addSlot = fgSlot; cg.addAll = fgAll; cg.addN = 0; cg.addUp = u < 0f ? -1f : u >= 1f ? 0f : .04f + 1.5f * (1f - u) * (1f - u) * (1f + .7f * u); }
        cg.add(cur, null); if (on) { if (!fgAt) spot(); else forging(dt); } cg.addSlot = -1;
        Gfx.Mesh m = cg.mesh(CarGL.car(cur.chassis, true)); int sh = cur.ch().shape;
        for (int i = 0; i < m.nAnch; i++) {
            int o = i * 7, t = m.aType[i]; if (t != 9 && t != 5 && t != 7) continue;
            cg.point(m.aPar[o], m.aPar[o + 1], m.aPar[o + 2], a3); cg.dir(m.aPar[o + 3], m.aPar[o + 4], m.aPar[o + 5], d3);
            if (t == 9) {   // farol aceso: o clarão cresce quando aponta para a câmera
                float ex = s.eye[0] - a3[0], ey = s.eye[1] - a3[1], ez = s.eye[2] - a3[2], l = (float) Math.sqrt(ex * ex + ey * ey + ez * ez), f = (d3[0] * ex + d3[1] * ey + d3[2] * ez) / l;
                if (f > .2f) { f = (f - .2f) / .8f; fx.now(Fx.GLOW, a3[0] + d3[0] * .12f, a3[1] + d3[1] * .12f, a3[2], .55f + .5f * f, 0f, 0xFFF0D8, .75f * f * f, 1f); }
            } else if (sh == Catalog.SH_LOCO && t == 7) for (int k = 0; k < ticks; k++) if (fx.r() < .16f) { int j = fx.emit(Fx.SMOKE, a3[0], a3[1], a3[2], .25f + fx.rr() * .15f, fx.rr() * .15f, 1.3f + fx.r() * .4f, 2.6f + fx.r(), .28f, 1.25f, 0x4A1C1917); fx.vr[j] = fx.rr() * .5f; }
            else if (sh == Catalog.SH_JET && t == 5) fx.beam(Fx.R_NITRO, a3[0], a3[1], a3[2], d3[0], d3[1], d3[2], 1.1f + .15f * (float) Math.sin(time * 37f + i), .50f, 0x60FFFF, .55f, i * .3f, 0f, .4f);
        }
    }

    @Override public void back(Stage st) {
        if (cur != null) st.mirror(Z0, .40f, .42f);
        plate(st, plate, XM, XM, YB, YT, dim * (.45f + .55f * pulse), time);
        if (cur != null && st.shadowSize > 1) shade(st, cur, yaw, 0f, 0f, Z0, 7.4f);
        done(st);
    }
    /** Fundo pronto atrás do que já foi desenhado: cobre as tangentes −xl..xr e −yb..yt da câmera com que a imagem foi feita. */
    void plate(Stage st, int plate, float xl, float xr, float yb, float yt, float bright, float time) {
        GLES30.glBindVertexArray(vao); GLES30.glDepthMask(true); GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST); GLES30.glDepthMask(false); GLES30.glDisable(GLES30.GL_CULL_FACE); GLES30.glEnable(GLES30.GL_BLEND);
        GLES30.glBlendFuncSeparate(GLES30.GL_ONE_MINUS_DST_ALPHA, GLES30.GL_DST_ALPHA, GLES30.GL_ZERO, GLES30.GL_ZERO);
        pPlate.use(); Stage.bind(0, GLES30.GL_TEXTURE_2D, plate); pPlate.i("uT", 0);
        pPlate.f("uMap", 2f / (st.p00 * (xl + xr)), -2f / (st.p11 * (yb + yt)), ((-1f - st.ndcX) / st.p00 + xl) / (xl + xr), (yt + (1f + st.ndcY) / st.p11) / (yb + yt));
        pPlate.f("uK", bright, .012f, (time * 7.3f) % 1f);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
    }
    /** Sombra macia do veículo no piso z0, com a origem dele em (ox, oy); half = meio lado do quadrado sombreado. */
    void shade(Stage st, Loadout l, float yaw, float ox, float oy, float z0, float half) {
        float[] P = Encaixes.P[l.chassis]; float K = CarGL.K; int sh = l.ch().shape;
        GLES30.glBlendFuncSeparate(GLES30.GL_DST_COLOR, GLES30.GL_ZERO, GLES30.GL_ZERO, GLES30.GL_ONE);
        st.frame(pShad); pShad.f("uZ", z0, half); pShad.f("uO", ox, oy, half); pShad.i("uShadow", 3);
        pShad.f("uBox", (float) Math.cos(yaw), (float) Math.sin(yaw), (P[Encaixes.X1] - P[Encaixes.X0]) * .5f * K, P[Encaixes.HW] * K);
        pShad.f("uK", sh == Catalog.SH_JET ? .62f : sh == Catalog.SH_HOVER ? .65f : .82f, .42f, .42f, (P[Encaixes.X0] + P[Encaixes.X1]) * .5f * K);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4);
    }
    static void done(Stage st) {
        GLES30.glDisable(GLES30.GL_BLEND); GLES30.glEnable(GLES30.GL_DEPTH_TEST); GLES30.glDepthMask(true); GLES30.glEnable(GLES30.GL_CULL_FACE);
        st.bindCommon();
    }
    @Override public void shadow(Stage st, float[] lvp) { }
    @Override public void solid(Stage st) { }
    @Override public void blend(Stage st) { fx.draw(); }

    void free() { bench.free(); env.free(); Gfx.delTex(plate); GLES30.glDeleteProgram(pPlate.id); GLES30.glDeleteProgram(pShad.id); GLES30.glDeleteVertexArrays(1, new int[]{vao}, 0); }
}
