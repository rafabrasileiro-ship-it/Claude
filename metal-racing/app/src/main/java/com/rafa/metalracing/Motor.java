package com.rafa.metalracing;

import android.opengl.GLES30;

import java.util.HashSet;

/**
 * Liga o motor 3D ao jogo: cria o contexto, carrega em segundo plano (com progresso), desenha a garagem ou a corrida a cada quadro,
 * ajusta a qualidade ao aparelho e, se algo falhar, devolve o jogo ao desenho antigo em Canvas (dead).
 */
final class Motor {
    static final int LEVELS = 5;
    private static final float[] SCALE = {1f, .85f, .75f, .62f, .5f};
    private static final int[] MSAA = {4, 4, 2, 2, 0}, SHADOW = {2048, 2048, 1024, 1024, 512};
    /** Tempo máximo de um quadro 3D (ms) para manter 60 por segundo com folga, e abaixo do qual vale a pena subir a qualidade. */
    private static final float SLOW = 12.5f, QUICK = 6.5f;
    /** Nível de cada opção do jogador: automática, máxima, alta, média, baixa. */
    static final int[] OPTION = {-1, 0, 1, 2, 4};

    final GlHost host = new GlHost(); private final Gfx.Files fs; private final Save save;
    Stage s; Fx fx; CarGL cg; Garage gar; RaceGL race; private WorldGL world; private Gfx.Env sky;
    private volatile boolean busy, quit; private volatile Throwable err; volatile boolean dead; String why = "";
    private boolean booted, inRace; private int level = 1, from, steps = 1; private float bar; private String what = "";
    /** A tela desenhada por último cobre tudo com uma imagem opaca: este quadro 3D pode ser poupado. */
    boolean hide;
    // medição durante a corrida
    private float win; private int winN, bad;

    Motor(Gfx.Files fs, Save save) { this.fs = fs; this.save = save; }

    // ------------------------------------------------------------------ situação
    /** Carregando (ou por carregar): as telas devem mostrar o progresso e a corrida não pode andar. */
    boolean loading() { return !dead && (busy || !booted); }
    /** A corrida r ainda não tem mundo 3D pronto. */
    boolean holds(Race r) { return !dead && (busy || !booted || race == null || race.r != r); }
    float progress() { return bar; }
    int level() { return level; }

    private void bar(float dt) {
        float p = Math.min(.985f, (Gfx.done - from) / (float) Math.max(1, steps));
        bar = Math.max(bar, bar + (p - bar) * Math.min(1f, dt * 7f)); if (bar < .97f) bar += dt * .008f;
    }

    // ------------------------------------------------------------------ carga em segundo plano
    private void load(String what, int steps, final Runnable job) {
        this.what = what; this.steps = steps; from = Gfx.done; bar = 0f; busy = true; host.detach();
        Thread t = new Thread(() -> {
            long t0 = System.nanoTime();
            try { job.run(); GLES30.glFinish(); Gfx.check(this.what); } catch (Throwable e) { err = e; }
            android.util.Log.i("MetalRacing", "carga " + this.what + ": " + (System.nanoTime() - t0) / 1000000 + " ms, " + (Gfx.done - from) + " passos, nivel " + level);
            host.detach(); if (quit) host.close();
            busy = false;
        }, "carga");
        t.setPriority(Thread.NORM_PRIORITY + 1); t.start();
    }

    private void open() {
        if (!host.open()) throw new Gfx.Fail("sem OpenGL ES 3");
        if (!host.attach()) throw new Gfx.Fail("contexto");
        String v = GLES30.glGetString(GLES30.GL_VERSION); android.util.Log.i("MetalRacing", "GL " + v + " | " + GLES30.glGetString(GLES30.GL_RENDERER));
    }

    /** Primeira carga: programas, texturas comuns, garagem e o carro do jogador. */
    private void boot(int car, int w, int h) {
        open();
        int o = OPTION[Math.max(0, Math.min(4, save.gfx))]; level = o >= 0 ? o : save.gfxLevel >= 0 ? save.gfxLevel : 1;
        s = new Stage(fs); if (level > 2) s.reprogram(false); fx = new Fx(s); cg = new CarGL(s);
        gar = new Garage(s, cg, fx); gar.apply(); gar.preload(car);
        for (String[] a : new String[][]{CarGL.W_FRONT, CarGL.W_HEAVY, CarGL.W_REAR, {"w_podf", "w_nitro", "w_jatos", "w_asa"}}) for (String n : a) cg.mesh(n);
        Loadout l = new Loadout(); l.chassis = car; gar.show = l;
        if (o < 0 && save.gfxLevel < 0) {   // primeira vez neste aparelho: mede e escolhe a qualidade
            level = measure(level, w, h, (fb) -> gar.draw(.016f, fb), false);
            if (level > 2) s.reprogram(false);
        }
    }

    private interface Shot { void draw(int fbo); }
    /** Mede o quadro no nível dado e procura o melhor que o aparelho sustenta. */
    private int measure(int lv, int w, int h, Shot shot, boolean fine) {
        s.size(w, h); Gfx.Target out = new Gfx.Target(w, h, GLES30.GL_RGBA8, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, GLES30.GL_NEAREST); boolean fell = false; float ms = 0f;
        for (int k = 0; k < LEVELS; k++) {
            quality(lv, false); ms = 1e9f;
            for (int i = 0; i < 6; i++) { long t = System.nanoTime(); shot.draw(out.fbo); GLES30.glFinish(); float d = (System.nanoTime() - t) / 1e6f; if (i > 1) ms = Math.min(ms, d); if (i > 2 && d > 60f) break; }
            Gfx.done++;
            if (ms > SLOW && lv < LEVELS - 1) { lv += ms > SLOW * 2f && lv < LEVELS - 2 ? 2 : 1; fell = true; }
            else if (ms < QUICK && lv > 0 && !fell) lv--;
            else break;
        }
        out.free(); android.util.Log.i("MetalRacing", "qualidade: nivel " + lv + " (" + ms + " ms)");
        return lv;
    }
    /** Aplica o nível às telas internas; a garagem nunca desce abaixo de 80% da resolução. */
    private void quality(int lv, boolean garage) {
        s.scale = garage ? Math.max(.8f, SCALE[lv]) : SCALE[lv]; s.msaa = garage ? Math.max(2, MSAA[lv]) : MSAA[lv]; s.shadowSize = garage ? Math.max(1024, SHADOW[lv]) : SHADOW[lv]; s.bloom = lv < 4;
    }
    /** O jogador mudou a opção de qualidade. */
    void option() {
        int o = OPTION[Math.max(0, Math.min(4, save.gfx))]; bad = 0;
        if (o >= 0) level = o; else level = save.gfxLevel >= 0 ? save.gfxLevel : 1;
    }

    /** Mundo da corrida: céu, pista, terreno, estruturas, carros e, no automático, a medição da qualidade. */
    private void world(Race r, Car me, int w, int h) {
        if (!host.attach()) throw new Gfx.Fail("contexto");
        drop();
        HashSet<String> need = new HashSet<>(); for (int i = 0; i < r.cars.size(); i++) need.add(CarGL.car(r.cars.get(i).lo.chassis, false));
        for (int i = 0; i < r.cars.size(); i++) { Loadout l = r.cars.get(i).lo; if (CarGL.bare(l.chassis)) need.add(CarGL.engine(l.part[Catalog.ENGINE], false)); if (l.part[Catalog.TIRES] > 0) need.add(CarGL.tyres(l.chassis, l.part[Catalog.TIRES])); }
        for (int i = 0; i < Catalog.CHASSIS.length; i++) { String n = CarGL.car(i, false); if (!need.contains(n)) cg.drop(n); }
        gar.bench.leave(); for (int i = 0; i < 6; i++) { String n = CarGL.engine(i, false); if (!need.contains(n)) cg.drop(n); if (i > 0) cg.drop(CarGL.engine(i, true)); }
        s.shBox = 0f; s.shZ0 = -2f; s.shZ1 = 14f; s.radial = 0f; s.fade = 1f; fx.weatherK = level < 3 ? 1f : level < 4 ? .7f : .45f;
        sky = new Gfx.Env(fs, "ceu" + r.planet + ".env"); s.env = sky;
        world = new WorldGL(s, r.track, r.planet); RaceGL g = new RaceGL(s, r, world, cg, fx); g.mode = save.cam;
        for (String n : need) cg.mesh(n);
        for (String n : new String[]{"w_missil", "w_granada", "w_mina", "w_capsula", "w_grana", "w_municao", "w_reparo"}) cg.mesh(n);
        for (int i = 0; i < 2 && i < r.cars.size(); i++) for (int k = 0; k < 4; k++) if (r.cars.get(i).lo.weapon[k] >= 0) Gfx.done++;
        s.size(w, h); g.warm = true;
        Car c = me != null ? me : r.cars.get(0); quality(level, false);
        if (save.gfx == 0) { int lv = measure(level, w, h, (fb) -> g.draw(c, 0f, 1.0, fb), true); if (lv != level) { level = lv; } save.gfxLevel = level; }
        else { g.draw(c, 0f, 1.0, 0); g.draw(c, 0f, 1.0, 0); }
        g.warm = false; g.restart(); race = g;
    }
    private void drop() {
        if (race != null) race.free(); race = null; world = null;
        if (sky != null) sky.free(); sky = null;
    }

    // ------------------------------------------------------------------ quadro
    /** Desenha o quadro 3D na janela de baixo. false = ainda não há imagem: a interface deve cobrir a tela toda. */
    boolean frame(GameView g, float dt) {
        if (dead) return false;
        if (busy) { host.poll(); bar(dt); return false; }
        if (err != null) { die(err); return false; }
        if (host.lost) { host.lost = false; booted = false; race = null; world = null; sky = null; }   // o sistema descartou o contexto: refaz tudo
        final int w = g.bufW, h = g.bufH; if (w <= 0 || h <= 0) return false;
        if (!booted) { booted = true; inRace = false; final int car = g.previewCar(); load("inicial", 41, () -> boot(car, w, h)); return false; }
        final Race r = g.st == GameView.St.RACE || g.st == GameView.St.PODIUM ? g.race : null; final Car me = g.me;
        if (r != null && (race == null || race.r != r)) { inRace = true; load("corrida", 56, () -> world(r, me, w, h)); return false; }
        if (hide) { hide = false; if (r == null && !inRace) { host.poll(); return true; } }
        try {
            if (!host.begin()) return false;
            if (r == null && inRace) { inRace = false; drop(); gar.apply(); }
            s.size(host.w, host.h);
            if (r != null) { quality(level, false); race.alpha = g.rd.alpha; race.mode = save.cam; race.podium = g.st == GameView.St.PODIUM; race.draw(me != null ? me : r.cars.get(0), g.paused && g.mode != 2 || race.podium ? 0f : dt, g.now, 0, dt); watch(dt, g); }
            else { quality(level, true); gar.draw(dt, 0); }
            if (host.swap()) return true;
        } catch (RuntimeException e) { die(e); }
        return false;
    }

    /** No automático: duas janelas seguidas abaixo de 50 quadros por segundo baixam um nível. */
    private void watch(float dt, GameView g) {
        if (save.gfx != 0 || g.paused || dt > .2f) { win = 0f; winN = 0; return; }
        win += dt; if (++winN < 100) return;
        float ms = win / winN * 1000f; win = 0f; winN = 0;
        bad = ms > 20.5f ? bad + 1 : 0;
        if (bad >= 2 && level < LEVELS - 1) { level++; bad = 0; save.gfxLevel = level; android.util.Log.i("MetalRacing", "qualidade cai para " + level + " (" + ms + " ms)"); }
    }

    private void die(Throwable e) {
        dead = true; why = String.valueOf(e); android.util.Log.e("MetalRacing", "motor 3D desligado: " + why, e);
        try { host.close(); } catch (RuntimeException ignored) { }
        s = null; fx = null; cg = null; gar = null; race = null; world = null; sky = null;
    }

    /** O aplicativo está encerrando. */
    void quit() { quit = true; if (!busy) host.close(); }
}
