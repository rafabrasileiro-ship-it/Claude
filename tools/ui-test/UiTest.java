package com.rafa.patriota;

import android.graphics.Canvas;
import android.view.MotionEvent;

import java.lang.reflect.Field;
import java.util.*;

/**
 * Teste de interface sem celular: roda o GameView real (Android, áudio e rede simulados; Java2D no lugar do Canvas)
 * e percorre as telas clicando nos botões, em várias proporções de tela e nas duas orientações.
 * Modos: smoke (rápido) | guard | brief | locked | campaign | stages | jetfull | monkey | coop | shots <pasta> <fase> | all.
 */
public class UiTest {
    static GameView gv;
    static MainActivity act;
    static Canvas cv;
    static int W, H;
    static long frameNo;
    static String trail = "";            // últimas ações (para o relatório de falhas)
    static final Map<String, Field> FC = new HashMap<>();

    static final int SC_SPLASH = 0, SC_MENU = 1, SC_SELECT = 2, SC_STAGES = 3, SC_OPTIONS = 4, SC_CREDITS = 5, SC_BRIEF = 6, SC_PLAY = 7, SC_PAUSE = 8, SC_OVER = 9, SC_WIN = 10, SC_COOP = 11, SC_WAIT = 12, SC_HELP = 13;
    static final int B_PLAY = 1, B_STAGES = 2, B_OPTIONS = 3, B_CREDITS = 4, B_BACK = 5, B_NEXT = 6, B_RESUME = 7, B_RESTART = 8, B_MENU = 9, B_CONTINUE = 10, B_COOP = 11,
            B_HELP = 17, B_ORIENT_H = 18, B_ORIENT_V = 19, B_HERO = 20, B_STAGE = 40, B_OPT = 60;

    static Field fld(String n) throws Exception { Field f = FC.get(n); if (f == null) { f = GameView.class.getDeclaredField(n); f.setAccessible(true); FC.put(n, f); } return f; }
    static Object get(String n) { try { return fld(n).get(gv); } catch (Exception e) { throw new RuntimeException(e); } }
    static int geti(String n) { return (Integer) get(n); }
    static float getf(String n) { return (Float) get(n); }
    static void set(String n, Object v) { try { fld(n).set(gv, v); } catch (Exception e) { throw new RuntimeException(e); } }
    static int scr() { return geti("screen"); }
    static Game game() { return (Game) get("game"); }
    static Jet jet() { return (Jet) get("jet"); }
    static boolean jetMode() { return (Boolean) get("jetMode"); }
    static void note(String s) { trail += s + " | "; if (trail.length() > 600) trail = trail.substring(trail.length() - 600); }

    static void newGame(int w, int h, boolean vertical) {
        android.content.Context.clearPrefs();
        act = new MainActivity();
        gv = new GameView(act);
        set("vertical", vertical);
        set("cleared", 99);
        gv.applyOrientation();                         // como o MainActivity faz no onCreate
        if ((h > w) != vertical) { int t = w; w = h; h = t; }   // o sistema abre na orientação pedida
        resize(w, h);
        trail = "";
    }

    static int cur = -1;
    static void resize(int w, int h) { W = w; H = h; cv = new Canvas(w, h); if (cur >= 0) CV[cur] = cv; gv.onSizeChanged(w, h, 0, 0); note("resize " + w + "x" + h); }

    /** o sistema gira a tela quando o jogo pede outra orientação. */
    static void syncRotation() { if ((H > W) != act.askedVertical) resize(H, W); }

    static void frame() { set("last", System.nanoTime() - 16_666_667L); frameNo++; gv.onDraw(cv); syncRotation(); }
    static void frames(int n) { for (int i = 0; i < n; i++) frame(); }

    static void ev(int action, int id, float x, float y) { gv.onTouchEvent(new MotionEvent(action, 0, new float[]{x}, new float[]{y}, new int[]{id})); }
    static void down(int id, float x, float y) { ev(MotionEvent.ACTION_DOWN, id, x, y); }
    static void move(int id, float x, float y) { ev(MotionEvent.ACTION_MOVE, id, x, y); }
    static void up(int id, float x, float y) { ev(MotionEvent.ACTION_UP, id, x, y); }

    /** centro (em pixels) do botão de menu com este id na tela atual; null se não estiver desenhado. */
    static float[] btnPos(int id, boolean onlyEnabled) throws Exception {
        List<?> btns = (List<?>) get("btns"); int n = geti("btnN");
        for (int i = 0; i < n; i++) {
            Object b = btns.get(i);
            Field fi = b.getClass().getDeclaredField("id"); fi.setAccessible(true);
            Field fo = b.getClass().getDeclaredField("on"); fo.setAccessible(true);
            Field fr = b.getClass().getDeclaredField("r"); fr.setAccessible(true);
            if (fi.getInt(b) != id || (onlyEnabled && !fo.getBoolean(b))) continue;
            android.graphics.RectF r = (android.graphics.RectF) fr.get(b);
            return new float[]{getf("ox") + (r.left + r.right) / 2f * getf("sc"), getf("oy") + (r.top + r.bottom) / 2f * getf("sc")};
        }
        return null;
    }

    static void tapBtn(int id) throws Exception {
        frame();
        float[] p = btnPos(id, true);
        if (p == null) throw new IllegalStateException("botão " + id + " não aparece na tela " + scr() + " (" + W + "x" + H + ")");
        note("tap B" + id + "@s" + scr());
        down(0, p[0], p[1]); frame(); up(0, p[0], p[1]); frame();
    }

    static void tapAnywhere() { down(0, W / 2f, H / 2f); frame(); up(0, W / 2f, H / 2f); frame(); }

    static void toMenu() throws Exception {
        for (int i = 0; i < 200 && scr() == SC_SPLASH; i++) frame();
        if (scr() == SC_SPLASH) { tapAnywhere(); }
        if (scr() != SC_MENU) throw new IllegalStateException("não chegou ao menu: tela " + scr());
    }

    static void expect(int sc, String what) {
        if (scr() != sc) throw new IllegalStateException(what + ": esperava tela " + sc + " mas está em " + scr());
    }

    // ---------------------------------------------------------------- scenarios
    /** Menu → Fases → fase → herói → briefing → jogo. */
    static void startViaStageList(int stage) throws Exception {
        toMenu();
        tapBtn(B_STAGES); expect(SC_STAGES, "lista de fases");
        tapBtn(B_STAGE + stage); expect(SC_SELECT, "seleção de herói");
        tapBtn(B_NEXT); expect(SC_BRIEF, "briefing");
        frames(120);                                   // texto do rádio digitando
        tapBtn(B_NEXT); expect(SC_PLAY, "jogo");
    }

    static void forceWin() {
        if (jetMode()) { Jet j = jet(); j.camX = Jet.GOAL + 10; }
        else game().result = 1;
    }

    /** Campanha inteira: vence cada fase em sequência (briefing de todas, inclusive a do jet-ski). */
    static void campaign(int w, int h, boolean vertical) throws Exception {
        newGame(w, h, vertical);
        toMenu();
        tapBtn(B_PLAY); expect(SC_SELECT, "herói");
        tapBtn(B_NEXT); expect(SC_BRIEF, "briefing 0");
        frames(60);
        tapBtn(B_NEXT); expect(SC_PLAY, "jogo 0");
        int n = Data.STAGES.size();
        for (int k = 0; k < n; k++) {
            frames(120);
            forceWin();
            int guard = 0;
            while (scr() == SC_PLAY && guard++ < 600) frame();
            expect(SC_WIN, "vitória da fase " + k);
            frames(10);
            tapBtn(B_NEXT);
            if (k == n - 1) { expect(SC_CREDITS, "créditos"); break; }
            expect(SC_BRIEF, "briefing da fase " + (k + 1));
            frames(90);
            tapBtn(B_NEXT); expect(SC_PLAY, "jogo " + (k + 1));
        }
    }

    /** Cada fase pela lista, joga alguns segundos com toques aleatórios, perde, continua, reinicia, pausa e volta ao menu. */
    static void perStage(int w, int h, boolean vertical, int stage, long seed) throws Exception {
        newGame(w, h, vertical);
        startViaStageList(stage);
        Random r = new Random(seed);
        playMonkey(r, 60 * 12);
        // pausa e continua
        down(0, W - 10, 10); frame(); up(0, W - 10, 10);
        if (scr() == SC_PAUSE) { tapBtn(B_RESUME); expect(SC_PLAY, "retomar"); }
        playMonkey(r, 60 * 3);
        // game over → continuar
        if (jetMode()) { Jet j = jet(); j.sync(); for (int i = 0; i < j.np; i++) j.ps[i].hp = 0; j.hp = 0; j.endT = 0.01f; }
        else { game().p.hp = 0; }
        for (int i = 0; i < 400 && scr() == SC_PLAY; i++) frame();
        if (scr() == SC_OVER) { tapBtn(B_CONTINUE); expect(SC_PLAY, "continuar"); playMonkey(r, 60 * 3); }
        // reiniciar pelo pause
        set("screen", SC_PAUSE);
        tapBtn(B_RESTART); expect(SC_PLAY, "reiniciar");
        playMonkey(r, 60 * 4);
        set("screen", SC_PAUSE);
        tapBtn(B_MENU); expect(SC_MENU, "menu");
        frames(30);
    }

    // ---------------------------------------------------------------- monkey
    static final float[][] PTR = new float[8][];

    static void playMonkey(Random r, int nframes) {
        for (int f = 0; f < nframes; f++) {
            if (scr() != SC_PLAY) { frame(); continue; }
            for (int id = 0; id < 4; id++) {
                float[] p = PTR[id];
                if (p == null) {
                    if (r.nextInt(18) == 0) { p = new float[]{r.nextFloat() * W, r.nextFloat() * H}; PTR[id] = p; down(id, p[0], p[1]); }
                } else if (r.nextInt(40) == 0) { up(id, p[0], p[1]); PTR[id] = null; }
                else { p[0] = Math.max(0, Math.min(W, p[0] + (r.nextFloat() - 0.5f) * W * 0.2f)); p[1] = Math.max(0, Math.min(H, p[1] + (r.nextFloat() - 0.5f) * H * 0.1f)); move(id, p[0], p[1]); }
            }
            frame();
        }
        for (int id = 0; id < 4; id++) if (PTR[id] != null) { up(id, PTR[id][0], PTR[id][1]); PTR[id] = null; }
    }

    /** Passeia aleatoriamente por todas as telas (botões, voltar, pausa, rotação), em qualquer orientação. */
    static void monkey(int w, int h, boolean vertical, long seed, int nframes) throws Exception {
        newGame(w, h, vertical);
        Random r = new Random(seed);
        toMenu();
        for (int f = 0; f < nframes; f++) {
            int s = scr();
            if (s == SC_PLAY) {
                playMonkey(r, 1 + r.nextInt(120));
                int k = r.nextInt(40);
                if (k == 0) forceWin(); else if (k == 1) { if (jetMode()) { Jet j = jet(); j.sync(); for (int i = 0; i < j.np; i++) j.ps[i].hp = 0; j.hp = 0; j.endT = 0.01f; } else game().p.hp = 0; }
                else if (k == 2) { note("pause()"); gv.pause(); gv.resume(); }
                else if (k == 3) { note("onBack"); gv.onBack(); }
                else if (k == 4) { down(0, W - 10, 10); frame(); up(0, W - 10, 10); }
                continue;
            }
            frame();
            int k = r.nextInt(14);
            if (k < 8) {
                // toca num botão aleatório da tela
                List<?> btns = (List<?>) get("btns"); int n = geti("btnN");
                if (n > 0) {
                    try {
                        Object b = btns.get(r.nextInt(n));
                        Field fr = b.getClass().getDeclaredField("r"); fr.setAccessible(true);
                        android.graphics.RectF rc = (android.graphics.RectF) fr.get(b);
                        float x = getf("ox") + (rc.left + rc.right) / 2f * getf("sc"), y = getf("oy") + (rc.top + rc.bottom) / 2f * getf("sc");
                        Field fi = b.getClass().getDeclaredField("id"); fi.setAccessible(true);
                        note("tap B" + fi.getInt(b) + "@s" + s);
                        down(0, x, y); frame(); up(0, x, y);
                    } catch (NoSuchFieldException e) { throw new RuntimeException(e); }
                }
            } else if (k == 8) { note("onBack@s" + s); gv.onBack(); }
            else if (k == 9) { float x = r.nextFloat() * W, y = r.nextFloat() * H; note("tap@" + (int) x + "," + (int) y + " s" + s); down(0, x, y); frame(); up(0, x, y); }
            else if (k == 10) { note("pause/resume@s" + s); gv.pause(); gv.resume(); }
            else if (k == 11) { resize(H, W); }                       // giro de tela pelo sistema
            else frames(1 + r.nextInt(30));
            if (s == SC_BRIEF && r.nextInt(3) == 0) frames(120);
        }
    }

    /** A proteção contra erros: erro pontual volta ao menu; erro repetido mostra o aviso; erro no toque também é contido. */
    static void guardTest() throws Exception {
        newGame(360, 800, true);
        toMenu();
        // 1) erro pontual no desenho (fase inexistente no briefing)
        set("stageSel", 999); set("screen", SC_BRIEF);
        frame();
        expect(SC_MENU, "voltou ao menu após erro de desenho");
        String m = (String) get("crashMsg");
        if (m == null || m.isEmpty()) throw new IllegalStateException("sem mensagem de erro");
        System.out.println("     (erro simulado 1 -> " + m + ")");
        frames(30);
        if (System.getProperty("shot") != null) shot(System.getProperty("shot") + "/erro_aviso_menu.png");
        // 2) erro repetido no menu: tela de aviso e retomada pelo toque
        Object saved = get("btns");
        set("btns", null);
        frames(8);
        if (!(Boolean) get("crashed")) throw new IllegalStateException("devia estar na tela de erro depois de erros repetidos");
        System.out.println("     (erro repetido -> tela de aviso: " + get("crashMsg") + ")");
        if (System.getProperty("shot") != null) shot(System.getProperty("shot") + "/erro_tela_aviso.png");
        set("btns", saved);
        tapAnywhere();
        if ((Boolean) get("crashed")) throw new IllegalStateException("o toque não retomou o jogo");
        frames(20); expect(SC_MENU, "menu depois de retomar");
        // 3) erro no tratamento do toque
        frame();
        set("crashMsg", "");
        set("btns", null);
        down(0, W / 2f, H / 2f);                               // não pode propagar a exceção
        String m3 = (String) get("crashMsg");
        if (m3 == null || m3.isEmpty()) throw new IllegalStateException("o erro de toque não foi registrado");
        System.out.println("     (erro no toque -> " + m3 + ")");
        set("btns", saved);
        up(0, W / 2f, H / 2f);
        frames(20); expect(SC_MENU, "menu depois do erro de toque");
        // 4) ciclo de vida
        gv.pause(); gv.resume(); gv.onBack();
        frames(10);
    }

    // ---------------------------------------------------------------- dupla: dois GameView ligados em memória
    static final GameView[] V = new GameView[2];
    static final Canvas[] CV = new Canvas[2];
    static final MainActivity[] AC = new MainActivity[2];
    static void use(int i) { cur = i; gv = V[i]; cv = CV[i]; act = AC[i]; }
    static void both(int n) { for (int k = 0; k < n; k++) { use(0); frame(); use(1); frame(); } }

    static void monkeyOne(Random r, float[][] ptr) {
        for (int id = 0; id < 4; id++) {
            float[] p = ptr[id];
            if (p == null) { if (r.nextInt(18) == 0) { p = new float[]{r.nextFloat() * W, r.nextFloat() * H}; ptr[id] = p; down(id, p[0], p[1]); } }
            else if (r.nextInt(40) == 0) { up(id, p[0], p[1]); ptr[id] = null; }
            else { p[0] = Math.max(0, Math.min(W, p[0] + (r.nextFloat() - 0.5f) * W * 0.2f)); p[1] = Math.max(0, Math.min(H, p[1] + (r.nextFloat() - 0.5f) * H * 0.1f)); move(id, p[0], p[1]); }
        }
    }

    static void coopSetup(boolean vertical) throws Exception {
        android.content.Context.clearPrefs();
        int w = vertical ? 360 : 800, h = vertical ? 800 : 360;
        for (int i = 0; i < 2; i++) {
            AC[i] = new MainActivity(); V[i] = new GameView(AC[i]); gv = V[i]; act = AC[i]; cur = i;
            set("vertical", vertical); set("cleared", 99); set("hero", i == 0 ? 0 : 1);
            gv.applyOrientation();
            W = w; H = h; cv = new Canvas(w, h); CV[i] = cv; gv.onSizeChanged(w, h, 0, 0);
            toMenu();
        }
        use(0); Object a = get("net"); use(1); Object b = get("net");
        for (int i = 0; i < 2; i++) { use(i); set("screen", SC_COOP); set("coopWifi", true); }
        Net.link((Net) a, (Net) b);
        both(3);
        use(0); expect(SC_SELECT, "anfitrião: seleção de herói"); use(1); expect(SC_SELECT, "convidado: seleção de herói");
        trail = "";
    }

    static void waitBoth(int sc0, int sc1, String what, int maxFrames) {
        for (int f = 0; f < maxFrames; f++) {
            use(0); boolean ok0 = scr() == sc0; use(1); boolean ok1 = scr() == sc1;
            if (ok0 && ok1) return;
            both(1);
        }
        use(0); int a = scr(); use(1); int b = scr();
        throw new IllegalStateException(what + ": esperava (" + sc0 + "," + sc1 + ") mas está em (" + a + "," + b + ")");
    }

    /** Dupla: campanha inteira nos dois celulares (jogar, vencer, game over, continuar, próxima fase...). */
    static void coopCampaign(boolean vertical, long seed, float secs) throws Exception {
        coopSetup(vertical);
        Random r = new Random(seed);
        float[][][] ptr = new float[2][4][];
        use(0); tapBtn(B_NEXT); expect(SC_STAGES, "anfitrião: lista de fases");
        use(1); tapBtn(B_NEXT); expect(SC_WAIT, "convidado: aguardando");
        use(0); tapBtn(B_STAGE); expect(SC_BRIEF, "anfitrião: briefing"); frames(60);
        tapBtn(B_NEXT);
        int n = Data.STAGES.size();
        for (int k = 0; k < n; k++) {
            waitBoth(SC_PLAY, SC_PLAY, "início da fase " + k, 120);
            for (int f = 0; f < (int) (60 * secs); f++) for (int i = 0; i < 2; i++) { use(i); if (scr() == SC_PLAY) monkeyOne(r, ptr[i]); frame(); }
            for (int i = 0; i < 2; i++) {
                use(i);
                for (int id = 0; id < 4; id++) if (ptr[i][id] != null) { up(id, ptr[i][id][0], ptr[i][id][1]); ptr[i][id] = null; }
                if (scr() == SC_PAUSE) { tapBtn(B_RESUME); expect(SC_PLAY, "retomar depois do toque aleatório no pause"); }
            }
            // derrota e continuar (em algumas fases)
            if (k == 3 || k == 8) {
                use(0);
                if (jetMode()) { Jet j = jet(); j.result = 2; j.endT = 0; } else game().result = 2;
                waitBoth(SC_OVER, SC_OVER, "derrota da fase " + k, 240);
                use(0); tapBtn(B_CONTINUE);
                waitBoth(SC_PLAY, SC_PLAY, "continuar na fase " + k, 240);
                both(60);
            }
            use(0); forceWin();
            waitBoth(SC_WIN, SC_WIN, "vitória da fase " + k, 900);
            both(20);
            use(0); tapBtn(B_NEXT);
            if (k == n - 1) { waitBoth(SC_MENU, SC_MENU, "fim da campanha", 240); break; }
            expect(SC_BRIEF, "anfitrião: briefing da fase " + (k + 1)); frames(60);
            tapBtn(B_NEXT);
        }
    }

    static void shot(String f) throws Exception { javax.imageio.ImageIO.write(cv.img, "png", new java.io.File(f)); System.out.println("     -> " + f); }

    /** Capturas da fase do jet-ski: lista de fases, briefing e jogo (vertical e horizontal). */
    static void shots(String dir, int stage, boolean vertical, int w, int h) throws Exception {
        String tag = (vertical ? "v" : "h") + stage;
        newGame(w, h, vertical);
        toMenu(); frames(30); shot(dir + "/" + tag + "_menu.png");
        tapBtn(B_STAGES); frames(20); shot(dir + "/" + tag + "_fases.png");
        tapBtn(B_STAGE + stage); frames(20); shot(dir + "/" + tag + "_heroi.png");
        tapBtn(B_NEXT); frames(240); shot(dir + "/" + tag + "_briefing.png");
        tapBtn(B_NEXT); expect(SC_PLAY, "jogo");
        // segura o analógico para a frente (vertical: para cima; horizontal: para a direita)
        float jx = vertical ? W * 0.2f : W * 0.15f, jy = vertical ? H * 0.8f : H * 0.7f;
        down(1, jx, jy); frames(2);
        move(1, vertical ? jx : jx + W * 0.08f, vertical ? jy - H * 0.06f : jy); frames(60 * 7); shot(dir + "/" + tag + "_jogo.png");
        frames(60 * 6); shot(dir + "/" + tag + "_jogo2.png");
        up(1, jx, jy);
    }

    /** Jogo novo/parcial: lista de fases e seleção de herói com itens bloqueados (progresso 0..10). */
    static void lockedScreens(boolean vertical) throws Exception {
        for (int cl : new int[]{0, 1, 2, 3, 5, 9, 10}) {
            newGame(360, 800, vertical); set("cleared", cl); toMenu();
            tapBtn(B_STAGES); expect(SC_STAGES, "lista de fases (progresso " + cl + ")");
            frames(5);
            for (int st = 0; st < Data.STAGES.size(); st++) {
                frame();
                float[] p = btnPos(B_STAGE + st, false);
                if (p == null) continue;
                note("fase " + st + " (progresso " + cl + ")");
                down(0, p[0], p[1]); frame(); up(0, p[0], p[1]); frame();
                if (scr() == SC_SELECT) {
                    frames(5);
                    for (int h = 0; h < 6; h++) { float[] q = btnPos(B_HERO + h, false); if (q != null) { down(0, q[0], q[1]); frame(); up(0, q[0], q[1]); frame(); } }
                    tapBtn(B_BACK); expect(SC_STAGES, "volta à lista");
                }
            }
        }
    }

    /** Travessia do Lago inteira, jogada de verdade (sem pular o percurso): vai até o cais e vence. */
    static void jetFull(boolean vertical, boolean heroInvulnerable) throws Exception {
        newGame(360, 800, vertical);
        startViaStageList(8);
        Random r = new Random(5);
        Jet j = jet();
        int f = 0;
        for (; f < 60 * 130 && scr() == SC_PLAY; f++) {
            if (f % 20 == 0) j.setMove(0.3f + r.nextFloat() * 0.7f, r.nextFloat() * 2 - 1);
            if (r.nextInt(25) == 0) j.press(Game.BA);
            if (r.nextInt(60) == 0) j.press(Game.BB);
            if (r.nextInt(90) == 0) { j.press(Game.BC); }
            if (r.nextInt(120) == 0) { j.release(Game.BC); }
            if (j.meter >= 50 && r.nextInt(50) == 0) j.press(Game.BD);
            if (heroInvulnerable) { j.ps[0].hp = j.ps[0].maxHp; j.hp = j.maxHp; }
            frame();
        }
        if (scr() != SC_WIN) throw new IllegalStateException("não chegou ao cais em " + f + " quadros (tela " + scr() + ", progresso " + j.progress() + ")");
        System.out.println("     (cais depois de " + f / 60 + " s; baleias derrotadas: " + j.kills + ", pontos " + j.score + ")");
        frames(60);
    }

    // ---------------------------------------------------------------- driver
    static int fails;

    static void run(String name, Runnable0 t) {
        long t0 = System.currentTimeMillis();
        try { t.run(); System.out.println("OK   " + name + "  (" + (System.currentTimeMillis() - t0) + " ms)"); }
        catch (Throwable e) {
            fails++;
            System.out.println("FAIL " + name + ": " + e);
            StackTraceElement[] st = e.getStackTrace();
            for (int i = 0; i < Math.min(7, st.length); i++) System.out.println("       at " + st[i]);
            if (e.getCause() != null) System.out.println("     causa: " + e.getCause());
            System.out.println("     últimas ações: " + trail);
        }
    }
    interface Runnable0 { void run() throws Exception; }

    public static void main(String[] a) throws Exception {
        String what = a.length > 0 ? a[0] : "all";
        Draw.q = Integer.getInteger("q", 1);
        int[][] sizes = {{360, 800}, {360, 792}, {405, 900}, {450, 800}, {600, 800}, {500, 520}, {360, 1000}};
        if (what.equals("brief")) {
            // reproduz o relato: abrir o briefing da Travessia do Lago
            for (boolean v : new boolean[]{true, false}) {
                final boolean vv = v;
                run("briefing jet-ski " + (v ? "vertical" : "horizontal"), () -> { newGame(360, 800, vv); startViaStageList(8); });
            }
        }
        if (what.equals("all") || what.equals("coop")) {
            for (boolean v : new boolean[]{true, false}) {
                final boolean vv = v;
                run("dupla (campanha) " + (v ? "vertical" : "horizontal"), () -> coopCampaign(vv, 77, Float.parseFloat(System.getProperty("secs", "5"))));
            }
        }
        if (what.equals("all") || what.equals("jetfull")) {
            for (boolean v : new boolean[]{true, false}) {
                final boolean vv = v;
                run("travessia completa " + (v ? "vertical" : "horizontal"), () -> jetFull(vv, true));
            }
        }
        if (what.equals("shots")) {
            String dir = a[1]; new java.io.File(dir).mkdirs();
            Draw.q = 2;
            final int stg = Integer.parseInt(a[2]);
            run("capturas vertical", () -> shots(dir, stg, true, 540, 1200));
            run("capturas horizontal", () -> shots(dir, stg, false, 1200, 540));
        }
        if (what.equals("all") || what.equals("locked") || what.equals("smoke")) {
            for (boolean v : new boolean[]{true, false}) {
                final boolean vv = v;
                run("listas com itens bloqueados " + (v ? "vertical" : "horizontal"), () -> lockedScreens(vv));
            }
        }
        if (what.equals("smoke")) {
            // verificação rápida (~1 min): proteção contra erros, briefing do jet-ski e campanha inteira nas duas orientações
            run("proteção contra erros", () -> guardTest());
            for (boolean v : new boolean[]{true, false}) {
                final boolean vv = v;
                run("briefing jet-ski " + (v ? "vertical" : "horizontal"), () -> { newGame(360, 800, vv); startViaStageList(8); });
                run("campanha " + (vv ? "360x800" : "800x360"), () -> campaign(360, 800, vv));
            }
        }
        if (what.equals("all") || what.equals("guard")) run("proteção contra erros", () -> guardTest());
        if (what.equals("all") || what.equals("campaign")) {
            for (int[] s : sizes) for (boolean v : new boolean[]{true, false}) {
                final int w = s[0], h = s[1]; final boolean vv = v;
                run("campanha " + (vv ? w + "x" + h : h + "x" + w), () -> campaign(w, h, vv));
            }
        }
        if (what.equals("all") || what.equals("stages")) {
            for (int st = 0; st < Data.STAGES.size(); st++) for (boolean v : new boolean[]{true, false}) {
                final int ss = st; final boolean vv = v;
                run("fase " + Data.STAGES.get(st).id + (v ? " vertical" : " horizontal"), () -> perStage(360, 800, vv, ss, 100 + ss));
            }
        }
        if (what.equals("all") || what.equals("monkey")) {
            int runs = Integer.getInteger("runs", 6), nf = Integer.getInteger("nf", 400);
            for (int i = 0; i < runs; i++) {
                final int[] s = sizes[i % sizes.length]; final boolean vv = i % 2 == 0; final long seed = Long.getLong("seed", 1000L) + i;
                run("monkey #" + i + " " + s[0] + "x" + s[1] + (vv ? " vert" : " horiz") + " seed " + seed, () -> monkey(s[0], s[1], vv, seed, nf));
            }
        }
        System.out.println(fails == 0 ? "TUDO OK" : ("FALHAS: " + fails));
        System.exit(fails == 0 ? 0 : 1);
    }
}
