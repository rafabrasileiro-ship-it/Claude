package com.rafa.patriota;

import android.graphics.Canvas;

import java.util.*;

/**
 * Ferramentas de desenvolvimento (sem celular):
 *   gallery <pasta> <fases,separadas,por,vírgula> [h|v|hv] [segundos]  capturas de jogo com um robô lutando + custo de desenho
 *   balance [partidas] [herói]                                        o robô joga cada fase só na lógica: vitórias, tempo, vida, combos
 *   model <arquivo.png>                                               personagens de perto
 */
public class Dev {
    static boolean smart = true;

    /** robô simples: vai até o inimigo mais próximo, bate, defende/esquiva de golpes anunciados e usa o especial. */
    static void bot(Game g, Random r, int f) {
        if (g.p == null) return;
        Ent p = g.p, best = null; float bd = 1e9f;
        for (Ent e : g.ents) {
            if (!e.alive || e.dying) continue;
            if (e.type != Ent.ENEMY && e.type != Ent.DESK) continue;
            float d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y) * 2 + (e.invul ? 500 : 0) + (e.st == Game.S_DOWN ? 200 : 0);
            if (d < bd) { bd = d; best = e; }
        }
        if (best == null) {
            float ty = 350, tx = 1e9f;
            for (Ent e : g.ents) if (e.alive && e.type == Ent.ITEM && !(e.kind >= Data.IT_JBL && e.kind <= Data.IT_FACA) && e.x > g.camX && e.x < g.camX + Game.PW) { tx = e.x; ty = e.y; break; }
            g.setMove(tx > p.x ? 1 : -1, Math.max(-1, Math.min(1, (ty - p.y) / 20f)));
            g.release(Game.BC); return;
        }
        float dx = best.x - p.x, dy = best.y - p.y;
        boolean threat = false;
        for (Ent e : g.ents) if (e.type == Ent.ENEMY && e.alive && e.st == Game.S_WIND && Math.abs(e.x - p.x) < 130 && Math.abs(e.y - p.y) < 40) threat = true;
        if (smart && threat && r.nextInt(100) < 6) { g.setMove(dx > 0 ? -1 : 1, r.nextBoolean() ? 1 : -1); g.press(Game.BC); return; }
        if (f % 9 == 0) g.release(Game.BC);
        float want = 46;
        float mx = Math.abs(dx) > want ? Math.signum(dx) : (Math.signum(dx) != p.face ? Math.signum(dx) * 0.4f : 0);
        g.setMove(mx, Math.max(-1, Math.min(1, dy / 12f)));
        if (Math.abs(dx) < 64 && Math.abs(dy) < 22 && f % 8 == 0) { g.press(Game.BA); g.release(Game.BA); }
        if (g.meter >= 50 && r.nextInt(200) == 0) g.press(Game.BD);
        if (r.nextInt(260) == 0) g.press(Game.BB);
    }

    // ---------------------------------------------------------------- mecânicas novas (com verificação)
    static int bad;
    static void ok(boolean b, String m) { System.out.println((b ? "ok  " : "FALHOU: ") + m); if (!b) bad++; }
    static Game fight() { Game g = new Game(quiet); g.start(1, 0); for (int i = 0; i < 90; i++) g.update(1 / 60f); g.ents.clear(); g.spDone = new boolean[0]; g.sps.clear(); g.segT = 0; g.p.inv = 0; g.p.x = g.camX + 300; g.p.y = 350; g.p.face = 1; return g; }
    static final Game.Listener quiet = new Game.Listener() { public void sfx(int i) { } public void voice(String s) { } public boolean hasClip(String s) { return false; } public void vibrate(int m) { } };
    static Ent foe(Game g, float dx) { Ent e = g.spawnEnemy(Data.K_MST, 1); e.x = g.p.x + dx; e.y = g.p.y; e.face = -1; e.elite = false; e.hp = e.maxHp = 500; e.cd = 99; return e; }
    static void step(Game g, int n) { for (int i = 0; i < n; i++) g.update(1 / 60f); }
    static boolean popped(Game g, String s) { for (Game.Pop q : g.pops) if (q.s.contains(s)) return true; return false; }

    static void mechanics() {
        Game g = fight(); Ent e = foe(g, 45); float maxH = 0; int steps = 0;
        for (int i = 0; i < 120; i++) { if (i % 6 == 0) { g.press(Game.BA); g.release(Game.BA); } g.update(1 / 60f); maxH = Math.max(maxH, e.h); steps = Math.max(steps, g.comboStep); }
        ok(steps == 4 && maxH > 40, "combo de 4 com gancho que lança (h=" + maxH + ")"); ok(e.hp < 450, "malabarismo tira vida no ar (sobrou " + e.hp + " de 500)"); step(g, 200); ok(e.h == 0, "cai no chão");
        g = fight(); e = foe(g, 45); e.st = Game.S_WIND; e.t = 0.38f; float hp = g.p.hp; g.setMove(0, 1); g.press(Game.BC); step(g, 6); ok(g.p.st == Game.S_DODGE, "esquiva"); step(g, 20); ok(g.p.hp == hp && popped(g, "ESQUIVA PERFEITA"), "esquiva perfeita sem dano"); g.release(Game.BC); g.setMove(0, 0);
        g = fight(); e = foe(g, 60); e.y = g.p.y + 27; e.st = Game.S_WIND; e.t = 0.2f; e.confT = 0; g.press(Game.BC); step(g, 7); e.y = g.p.y; ok(g.p.st == Game.S_GUARD, "defesa"); e.t = 0.449f; hp = g.p.hp; step(g, 12); ok(g.parries == 1 && g.p.hp == hp && e.st == Game.S_HURT, "aparo atordoa"); g.release(Game.BC);
        g = fight(); e = foe(g, 220); g.press(Game.BC); Ent pj = g.spawnProj(Game.PJ_BOOK, g.p.x + 60, g.p.y, 36, -270, 0, 0, 8, false, 3f, false, false, 10); step(g, 60); ok(e.hp < 500, "aparo devolve o projétil (vida " + e.hp + ")"); g.release(Game.BC);
        g = fight(); e = foe(g, 160); Ent b = new Ent(); b.type = Ent.CRATE; b.kind = Data.BARREL; b.x = g.p.x + 40; b.y = g.p.y; b.hp = b.maxHp = 3; g.ents.add(b); g.press(Game.BA); step(g, 70); ok(!b.alive && e.hp < 480, "botijão chutado explode no inimigo"); ok(g.p.hp > 80, "herói longe não se fere");
        g = fight(); e = foe(g, 60); g.meter = 100; g.press(Game.BD); step(g, 10); ok(g.spMax && g.meter == 0, "especial máximo"); step(g, 120); ok(!g.spMax && e.hp < 450, "especial máximo acerta e termina");
        g = fight(); e = g.spawnEnemy(Data.K_CHEFAO, 1); e.hp = e.maxHp * 0.3f; step(g, 30); ok(e.rage, "chefe em fúria");
        g = new Game(quiet); g.start(Data.ARENA, 0); Random r = new Random(3); Game.diff = 0; int f = 0;
        for (; f < 60 * 900 && g.result == 0 && g.wave() < 12; f++) { bot(g, r, f); g.update(1 / 60f); if (g.p.hp < 40) g.p.hp = 100; } Game.diff = 1;
        ok(g.wave() >= 12, "arena chega à onda " + g.wave() + " em " + f / 60 + " s");
    }

    /** telas e momentos especiais: <dir> <h|v> */
    static void screens(String dir, char o) throws Exception {
        new java.io.File(dir).mkdirs(); boolean v = o == 'v';
        java.lang.reflect.Method m = GameView.class.getDeclaredMethod("startStage", int.class); m.setAccessible(true);
        float z = Float.parseFloat(System.getProperty("z", "1"));
        UiTest.newGame((int) (540 * z), (int) (1170 * z), v); UiTest.toMenu(); UiTest.set("cleared", 9); int[] best = (int[]) UiTest.get("best"); for (int i = 0; i < 9; i++) best[i] = i % 4 + 1;
        String[] nm = {"menu", "heroi", "fases", "opcoes", "", "briefing", "", "", "", "", "", "", "", "ajuda"}; int[] sc = {1, 2, 3, 4, 6, 13};
        for (int k : sc) { UiTest.set("screen", k); UiTest.set("screenT", 0f); UiTest.frames(100); UiTest.shot(dir + "/" + o + "_" + (k == 6 ? "briefing" : k == 13 ? "ajuda" : nm[k - 1]) + ".png"); }
        m.invoke(UiTest.gv, 0); Game g = UiTest.game(); UiTest.frames(120); g.ents.removeIf(e -> e.type == Ent.ENEMY); g.p.x = g.camX + 330; g.p.y = 350; g.p.face = 1;
        Ent a = foe(g, 45), b = foe(g, 200); b.y = 380; a.hp = 200; b.elite = true; b.hp = 180;
        for (int i = 0; i < 62; i++) { if (i % 6 == 0) { g.press(0); g.release(0); } UiTest.frame(); } UiTest.shot(dir + "/" + o + "_combo.png");
        Ent k = new Ent(); k.type = Ent.CRATE; k.kind = Data.BARREL; k.x = g.p.x + 90; k.y = 355; k.hp = 3; k.life = 0.1f; g.ents.add(k); a.x = k.x + 40; UiTest.frames(22); UiTest.shot(dir + "/" + o + "_explosao.png");
        Ent w = g.spawnEnemy(Data.K_CHEFAO, 1); UiTest.frames(50); UiTest.shot(dir + "/" + o + "_chefe.png"); UiTest.frames(110); w.hp = w.maxHp * 0.35f; w.st = 0; g.combo = 21; g.comboTimer = 1.8f; UiTest.frames(30); UiTest.shot(dir + "/" + o + "_furia.png");
        g.maxCombo = 23; UiTest.frames(120); g.result = 1; UiTest.frames(130); UiTest.shot(dir + "/" + o + "_vitoria.png");
        m.invoke(UiTest.gv, Data.ARENA); UiTest.frames(200); UiTest.shot(dir + "/" + o + "_arena.png"); g.result = 2; UiTest.frames(30); UiTest.shot(dir + "/" + o + "_fimarena.png");
    }

    static void gallery(String dir, String list, String ori, float secs) throws Exception {
        new java.io.File(dir).mkdirs();
        Draw.q = Integer.getInteger("q", 2);
        java.lang.reflect.Method m = GameView.class.getDeclaredMethod("startStage", int.class); m.setAccessible(true);
        for (String s : list.split(",")) for (char o : ori.toCharArray()) {
            boolean v = o == 'v'; int st = Integer.parseInt(s);
            float z = Float.parseFloat(System.getProperty("z", "1"));
            UiTest.newGame((int) (540 * z), (int) (1170 * z), v);
            Draw.q = Integer.getInteger("q", 2);
            UiTest.toMenu();
            UiTest.set("hero", Integer.getInteger("hero", 0));
            m.invoke(UiTest.gv, st);
            Random r = new Random(7);
            int seg = Integer.getInteger("seg", 0);
            Game g = UiTest.game();
            if (!UiTest.jetMode() && seg > 0) { g.segIdx = seg; g.camX = Game.lockX(seg) - 40; g.camMin = g.camX; g.camMax = Game.lockX(seg); g.p.x = g.camX + 200; }
            if (UiTest.jetMode()) UiTest.jet().setMove(1, 0);
            int n = (int) (secs * 60);
            for (int f = 0; f < n; f++) {   // só a lógica (rápido); desenha no fim
                if (UiTest.jetMode()) { UiTest.jet().hp = UiTest.jet().maxHp; UiTest.jet().update(1 / 60f); } else { bot(g, r, f); g.p.hp = Math.max(g.p.hp, g.p.maxHp * 0.6f); g.update(1 / 60f); }
            }
            for (int k = 0; k < 3; k++) UiTest.frame();
            android.graphics.Canvas.calls = 0; long t0 = System.nanoTime();
            UiTest.frame();
            System.out.println("fase " + st + " " + o + ": " + android.graphics.Canvas.calls + " chamadas, " + R3.lastN + " faces, " + (System.nanoTime() - t0) / 1000000 + " ms");
            UiTest.shot(dir + "/" + o + st + (seg > 0 ? "s" + seg : "") + ".png");
        }
    }

    static final Game.Listener MUTE = new Game.Listener() {
        public void sfx(int id) { } public void voice(String s) { } public boolean hasClip(String s) { return false; } public void vibrate(int ms) { }
    };

    static void balance(int runs, int hero) {
        smart = !Boolean.getBoolean("dumb");
        for (int st = 0; st < Data.STAGES.size(); st++) {
            if (Data.STAGES.get(st).jet) continue;
            int wins = 0; float time = 0, hp = 0, cmb = 0, fr = 0;
            for (int k = 0; k < runs; k++) {
                Game g = new Game(MUTE); g.rnd.setSeed(k * 31 + st);
                R3.setLandscape(975); Game.W = 975; Game.PW = 975; Game.CAMOFF = 975 * 0.4375f;
                g.start(st, hero); Random r = new Random(k);
                int f = 0;
                for (; f < 60 * 400 && g.result == 0; f++) { bot(g, r, f); g.update(1 / 60f); }
                if (g.result == 1) { wins++; time += f / 60f; hp += g.p.hp / g.p.maxHp; }
                else fr += g.segIdx;
                cmb += g.maxCombo;
            }
            System.out.printf("fase %-4s vitórias %d/%d  tempo %.0fs  vida final %.0f%%  combo máx %.0f  (derrota no bloco %.1f)%n", Data.STAGES.get(st).id, wins, runs,
                    wins > 0 ? time / wins : 0, wins > 0 ? 100 * hp / wins : 0, cmb / runs, runs > wins ? fr / (runs - wins) : 0);
        }
    }

    static void model(String out) throws Exception {
        UiTest.newGame(1200, 700, false); Draw.q = 2;
        Canvas c = new Canvas(1300, 760); c.drawColor(0xFF8FA6B8);
        Draw.Look[] hs = (Draw.Look[]) UiTest.get("heroLooks"), ks = (Draw.Look[]) UiTest.get("kindLooks");
        for (int i = 0; i < 6; i++) R3.icon(c, hs[i], 110 + i * 215, 340, 2.7f, 0, Draw.P_IDLE);
        int[] k = {0, 3, 7, 12, 20, 22, 21, 18}; for (int i = 0; i < k.length; i++) { float s = ks[k[i]].scale; R3.icon(c, ks[k[i]], 90 + i * 160, 730, 2.6f / s, 20, i % 2 == 0 ? Draw.P_IDLE : Draw.P_PUNCH); }
        javax.imageio.ImageIO.write(c.img, "png", new java.io.File(out));
    }

    public static void main(String[] a) throws Exception {
        switch (a[0]) {
            case "gallery": gallery(a[1], a[2], a.length > 3 ? a[3] : "hv", a.length > 4 ? Float.parseFloat(a[4]) : 5); break;
            case "balance": balance(a.length > 1 ? Integer.parseInt(a[1]) : 10, a.length > 2 ? Integer.parseInt(a[2]) : 0); break;
            case "model": model(a[1]); break;
            case "mec": mechanics(); if (bad > 0) System.exit(1); break;
            case "screens": screens(a[1], a[2].charAt(0)); break;
            default: System.out.println("modo desconhecido");
        }
        System.exit(0);
    }
}
