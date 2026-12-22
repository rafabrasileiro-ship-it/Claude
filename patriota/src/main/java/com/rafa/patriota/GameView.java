package com.rafa.patriota;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Random;

/** Telas (menus, briefing, jogo, HUD), entrada por toque e laço principal. */
final class GameView extends View {
    static final int SC_SPLASH = 0, SC_MENU = 1, SC_SELECT = 2, SC_STAGES = 3, SC_OPTIONS = 4, SC_CREDITS = 5,
            SC_BRIEF = 6, SC_PLAY = 7, SC_PAUSE = 8, SC_OVER = 9, SC_WIN = 10, SC_COOP = 11, SC_WAIT = 12, SC_HELP = 13;

    // ids de botões de menu
    private static final int B_ORIENT_H = 18, B_ORIENT_V = 19, B_PLAY = 1, B_STAGES = 2, B_OPTIONS = 3, B_CREDITS = 4, B_BACK = 5, B_HELP = 17, B_NEXT = 6,
            B_RESUME = 7, B_RESTART = 8, B_MENU = 9, B_CONTINUE = 10, B_COOP = 11, B_HOST = 12, B_JOIN = 13, B_BTSET = 14, B_HOSTW = 15, B_JOINW = 16, B_DEV = 80, B_ARENA = 95, B_HERO = 20, B_STAGE = 40, B_OPT = 60;

    private final Sfx sfx;
    private final Game game;
    private final Snap.Relay relay;
    private final Net net = new Net();
    private final SharedPreferences prefs;
    private final Random rnd = new Random();

    private int screen = SC_SPLASH;
    private float screenT;
    private int cleared;
    private int hero, stageSel;
    private boolean fromStageList;
    private int sfxLv = 3, voiceLv = 3, musicLv = 2, sensLv = 1, gfx = 2, vibOn = 1;
    private String unlockMsg = "";

    // tela: "desenho" = espaço 800 x 450 dos menus (centralizado); "jogo" = espaço virtual do mundo 3D (preenche a tela inteira)
    private float sc = 1, ox, oy;                     // desenho: escala e deslocamento em pixels
    private float ex0, ey0, ex1, ey1;                 // desenho: limites visíveis da tela (podem passar de 0..800 / 0..450)
    private float psc = 1, pox, poy, pvw = 800, pvh = 450; // jogo: escala, deslocamento e tamanho virtual
    private float safeL, safeT, safeR, safeB;         // áreas ocupadas por recortes (câmera) da tela, em pixels
    private boolean port;                             // tela em pé neste momento
    private boolean vertical = true;                         // preferência: jogar com o celular na vertical
    private int vw, vh;
    private long last;
    private boolean running = true;
    private float briefT;

    private final Draw.Look[] kindLooks = new Draw.Look[Data.KINDS.length];
    private final Draw.Look[] heroLooks = new Draw.Look[6];
    private Draw.Look heroTorn;
    private Draw.Look helenao;

    // ---- botões de menu
    private static final class Btn { final RectF r = new RectF(); int id; boolean on; }
    private final ArrayList<Btn> btns = new ArrayList<>();
    private int btnN;
    private int downBtn = -1;

    // ---- controles de toque
    private final int[] role = new int[32];
    private float joyCx, joyCy, joyX, joyY;
    private boolean joyActive;
    private final boolean[] btnDown = new boolean[4];
    private float u; // unidade de tamanho dos controles (px)

    private final ArrayList<Ent> drawList = new ArrayList<>();
    private final Jet jet;
    // ---- modo dupla (Bluetooth)
    private boolean coop;            // sessão em dupla ativa
    private int coopSub;             // 0 escolha, 1 criando sala, 2 lista de aparelhos, 3 conectando
    private boolean coopWifi;       // true = Wi-Fi, false = Bluetooth
    private float pingT, fpsAcc, fpsT;
    private int autoMax = 2;
    private final ArrayList<String[]> wifiList = new ArrayList<>();
    private int partnerHero = -1;
    private String netMsg = "";
    private float netMsgT, snapT, moveT;
    private float sentJx, sentJy, curJx, curJy;
    private int pendingBt;           // ação à espera da permissão (1 criar, 2 entrar)
    private ArrayList<android.bluetooth.BluetoothDevice> devices = new ArrayList<>();
    private boolean jetMode;
    private static final Comparator<Ent> BY_Y = (a, b) -> Float.compare(a.y, b.y);

    GameView(Context ctx) {
        super(ctx);
        prefs = ctx.getSharedPreferences("patriota", Context.MODE_PRIVATE);
        sfx = new Sfx(ctx);
        relay = new Snap.Relay(sfx);
        game = new Game(relay);
        jet = new Jet(relay);
        java.util.Arrays.fill(role, -1);
        loadPrefs();
        buildLooks();
        setKeepScreenOn(true);
        last = System.nanoTime();
    }

    // ---------------------------------------------------------------- preferências
    private void loadPrefs() {
        try {
            cleared = prefs.getInt("cleared", 0);
            sfxLv = prefs.getInt("sfx", 3); voiceLv = prefs.getInt("voice", 3); musicLv = prefs.getInt("music", 2);
            sensLv = prefs.getInt("sens", 1); gfx = prefs.getInt("gfx", 2); vibOn = prefs.getInt("vib", 1);
            hero = prefs.getInt("hero", 0);
            Game.diff = Math.max(0, Math.min(2, prefs.getInt("diff", 1)));
            for (int i = 0; i < best.length; i++) best[i] = Math.max(0, Math.min(4, prefs.getInt("nota" + i, 0)));
            arenaBest = prefs.getInt("arenaPts", 0); arenaWave = prefs.getInt("arenaOnda", 0);
            vertical = prefs.getInt("vert", 1) == 1; // o jogo abre em pé; o jogador pode trocar no menu
        } catch (Exception ignored) { }
        if (hero < 0 || hero > 5 || !heroUnlocked(hero)) hero = 0;
        Draw.q = gfx == 3 ? 2 : gfx;
        applyAudio();
    }

    private void savePrefs() {
        try {
            SharedPreferences.Editor ed = prefs.edit();
            for (int i = 0; i < best.length; i++) ed.putInt("nota" + i, best[i]);
            ed.putInt("diff", Game.diff).putInt("arenaPts", arenaBest).putInt("arenaOnda", arenaWave).putInt("cleared", cleared).putInt("sfx", sfxLv).putInt("voice", voiceLv).putInt("music", musicLv)
                    .putInt("sens", sensLv).putInt("gfx", gfx).putInt("vib", vibOn).putInt("hero", hero).putInt("vert", vertical ? 1 : 0).apply();
        } catch (Exception ignored) { }
    }

    private void applyAudio() {
        sfx.sfxVol = sfxLv / 3f; sfx.voiceVol = voiceLv / 3f; sfx.vibrateOn = vibOn == 1;
        sfx.setMusicVol(musicLv / 3f * 0.8f);
    }

    private boolean heroUnlocked(int h) { return h == 0 || h >= 4 || cleared >= h; }

    private void buildLooks() {
        for (int i = 0; i < Data.KINDS.length; i++) {
            Data.Kind k = Data.KINDS[i];
            Draw.Look l = new Draw.Look();
            l.skin = k.skin; l.shirt = k.shirt; l.pants = k.pants; l.hair = k.hair; l.acc = k.acc; l.scale = k.scale; l.joint = k.joint;
            if (i == Data.K_CHEFAO || i == Data.K_DOMINGAO || i == Data.K_ATILA) l.girth = 1.2f;
            kindLooks[i] = l;
        }
        for (int i = 0; i < 6; i++) {
            Draw.Look l = new Draw.Look();
            int[] c = Data.HERO_COL[i];
            l.skin = c[0]; l.shirt = c[1]; l.pants = c[2]; l.hair = c[3]; l.hero = i;
            if (i == 1) l.girth = 1.25f;
            if (i == 5) l.girth = 1.13f;
            heroLooks[i] = l;
        }
        heroTorn = new Draw.Look();
        int[] c = Data.HERO_COL[0];
        heroTorn.skin = c[0]; heroTorn.shirt = c[1]; heroTorn.pants = c[2]; heroTorn.hair = c[3]; heroTorn.hero = 0; heroTorn.torn = true;
        helenao = new Draw.Look();
        helenao.scale = 1.4f; helenao.skin = Data.SK1; helenao.shirt = 0xFF556B2F; helenao.pants = 0xFF3E4A28; helenao.hair = 0xFFBBBBBB;
    }

    // ---------------------------------------------------------------- ciclo de vida
    void pause() { try { pause0(); } catch (Throwable t) { crash(t); } }

    private void pause0() {
        running = false;
        sfx.pauseAll();
        if (screen == SC_PLAY) screen = SC_PAUSE;
        resetTouch();
    }

    void resume() { try { resume0(); } catch (Throwable t) { crash(t); } }

    private void resume0() {
        running = true;
        last = System.nanoTime();
        sfx.resumeAll();
        postInvalidateOnAnimation();
    }

    void release() {
        try { net.close(); } catch (Throwable ignored) { }
        try { sfx.release(); } catch (Throwable ignored) { }
    }

    boolean onBack() { try { return onBack0(); } catch (Throwable t) { crash(t); return true; } }

    private boolean onBack0() {
        switch (screen) {
            case SC_PLAY: screen = SC_PAUSE; resetTouch(); return true;
            case SC_PAUSE: screen = SC_PLAY; last = System.nanoTime(); return true;
            case SC_MENU: case SC_SPLASH: return false;
            case SC_COOP: if (coopSub != 0) { net.close(); coopSub = 0; } else goMenu(); return true;
            case SC_WAIT: endCoop(""); return true;
            case SC_SELECT: case SC_STAGES: case SC_BRIEF: if (coop) { onButton(B_BACK); return true; } goMenu(); return true;
            case SC_OVER: case SC_WIN: if (coop) { endCoop(""); return true; } goMenu(); return true;
            default: goMenu(); return true;
        }
    }

    private void goMenu() {
        screen = SC_MENU; screenT = 0; sfx.music(2);
        resetTouch();
    }

    // ---------------------------------------------------------------- layout
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        vw = w; vh = h;
        port = h > w;
        // menus: o desenho de 800 x 450 cabe inteiro na tela; o que sobra é preenchido pelo fundo
        sc = Math.min(w / 800f, h / 450f);
        ox = (w - 800 * sc) / 2f; oy = (h - 450 * sc) / 2f;
        ex0 = -ox / sc; ey0 = -oy / sc; ex1 = 800 - ex0; ey1 = 450 - ey0;
        u = Math.min(w, h) * 0.108f;
        // jogo: na horizontal a altura virtual é 450 e a largura acompanha a tela (>= 800); na vertical a largura virtual é 450
        if (port) { psc = w / 450f; pox = 0; poy = 0; pvw = 450; pvh = h / psc; }
        else {
            psc = h / 450f; pvw = w / psc;
            if (pvw < 800) { psc = w / 800f; pvw = 800; }
            pox = 0; poy = (h - 450 * psc) / 2f; pvh = 450;
        }
        readInsets();
    }

    @Override protected void onAttachedToWindow() { super.onAttachedToWindow(); readInsets(); requestApplyInsets(); }

    @Override public android.view.WindowInsets onApplyWindowInsets(android.view.WindowInsets in) { readInsets(in); return super.onApplyWindowInsets(in); }

    private void readInsets() {
        try { if (android.os.Build.VERSION.SDK_INT >= 23) readInsets(getRootWindowInsets()); } catch (Throwable ignored) { }
    }

    /** recortes da tela (câmera frontal, cantos arredondados): os controles e o placar ficam fora deles. */
    private void readInsets(android.view.WindowInsets in) {
        safeL = safeT = safeR = safeB = 0;
        if (in == null || android.os.Build.VERSION.SDK_INT < 28) return;
        try {
            android.view.DisplayCutout dc = in.getDisplayCutout();
            if (dc != null) { safeL = dc.getSafeInsetLeft(); safeT = dc.getSafeInsetTop(); safeR = dc.getSafeInsetRight(); safeB = dc.getSafeInsetBottom(); }
        } catch (Throwable ignored) { }
    }

    private boolean playLike() { return screen == SC_PLAY || screen == SC_PAUSE || screen == SC_OVER || screen == SC_WIN; }

    /** câmera 3D e janela do jogo de acordo com a orientação da tela. */
    private void applyView(boolean play) {
        if (!play) { R3.setLandscape(800); return; }
        if (port) {
            R3.setPortrait(450, pvh);
            Game.W = (int) R3.xfar; Game.PW = (int) (R3.xfar * 0.5f); Game.CAMOFF = 140;
        } else {
            R3.setLandscape(pvw);
            Game.W = (int) pvw; Game.PW = Game.W; Game.CAMOFF = Game.W * 0.4375f;
        }
    }

    /** pede ao sistema a orientação escolhida no menu. */
    void applyOrientation() {
        MainActivity a = act();
        if (a != null) a.setVertical(vertical);
    }

    /** preenche toda a tela (inclusive o que sobra além do desenho de 800 x 450). */
    private void fill(Canvas c, int color) { Draw.rect(c, color, ex0 - 2, ey0 - 2, ex1 + 2, ey1 + 2); }

    /** fundo de cenário (feito para 800 x 450) ampliado até cobrir a tela toda, inclusive com o celular em pé. */
    private void bgDesign(Canvas c, boolean lake, int theme, float cam, float time) {
        boolean lite = Draw.q == 0; Scene.inGame = false;
        float w = ex1 - ex0, h = ey1 - ey0, k = Math.max(w / 800f, h * (port ? 0.72f : 1f) / 450f);
        c.save();
        c.clipRect(ex0, ey0, ex1, ey1);
        c.translate(400 - 400 * k, port ? ey0 + h * 0.62f - Scene.FLOOR_TOP * k : ey0 + (h - 450 * k) * 0.5f);
        c.scale(k, k);
        if (lake) { Draw.rect(c, 0xFF8FC4DE, 0, -1600, 800, 2); Scene.lake(c, cam, time, lite); Draw.rect(c, 0xFF2A8FB4, 0, Scene.FLOOR_TOP, 800, 1500); } else Scene.bg(c, theme, cam, time, lite);
        c.restore();
    }

    // ---------------------------------------------------------------- proteção contra erros
    // Um erro inesperado numa tela não pode derrubar o aplicativo: o jogo registra, volta ao menu principal e segue.
    private String crashMsg = "";
    private float crashT;
    private int crashRun;          // quadros seguidos com erro
    private boolean crashed;       // erros repetidos: mostra uma tela simples de aviso até o toque

    private void crash(Throwable t) {
        try {
            android.util.Log.e("Patriota", "erro recuperado", t);
            String where = "";
            for (StackTraceElement e : t.getStackTrace()) {
                String cn = e.getClassName();
                if (cn.startsWith("com.rafa.patriota")) { where = " em " + cn.substring(cn.lastIndexOf('.') + 1) + "." + e.getMethodName() + ":" + e.getLineNumber(); break; }
            }
            crashMsg = t.getClass().getSimpleName() + where;
            crashT = 10f;
            crashRun++;
            if (crashRun >= 3) crashed = true;
            try { net.close(); } catch (Throwable ignored) { }
            coop = false; game.mirror = false; game.local = 0; game.np = 1; relay.rec = false; partnerHero = -1; coopSub = 0;
            jetMode = false; jet.mirror = false;
            Draw.noShadow = false; Draw.atkArm = 0; R3.neutral();
            screen = SC_MENU; screenT = 0; last = System.nanoTime();
            try { resetTouch(); sfx.music(2); } catch (Throwable ignored) { }
            postInvalidateOnAnimation();
        } catch (Throwable ignored) { }
    }

    /** aviso de erro recuperado (rodapé do menu). */
    private void drawCrashNote(Canvas c, float dt) {
        if (crashT <= 0) return;
        crashT -= dt;
        float y1 = ey1;
        Draw.rect(c, 0xCC000000, ex0, y1 - 44, ex1, y1);
        Draw.text(c, "O jogo se recuperou de um erro e voltou ao menu.", 400, y1 - 27, 13, 0xFFFFD400, Paint.Align.CENTER);
        Draw.text(c, crashMsg, 400, y1 - 11, 11, 0xFFDDDDDD, Paint.Align.CENTER);
    }

    // ---------------------------------------------------------------- desenho
    @Override protected void onDraw(Canvas c) {
        int saved = c.getSaveCount();
        try {
            if (crashed) {
                c.drawColor(0xFF000000);
                Draw.text(c, "O jogo encontrou um erro", vw / 2f, vh / 2f - vh * 0.03f, Math.max(14, Math.min(vw, vh) * 0.05f), 0xFFFFD400, Paint.Align.CENTER);
                Draw.text(c, crashMsg, vw / 2f, vh / 2f + vh * 0.01f, Math.max(10, Math.min(vw, vh) * 0.032f), 0xFFDDDDDD, Paint.Align.CENTER);
                Draw.text(c, "Toque na tela para tentar de novo", vw / 2f, vh / 2f + vh * 0.06f, Math.max(12, Math.min(vw, vh) * 0.04f), 0xFFFFFFFF, Paint.Align.CENTER);
                postInvalidateOnAnimation();
                return;
            }
            drawFrame(c);
            crashRun = 0;
        } catch (Throwable t) {
            try { c.restoreToCount(saved); } catch (Throwable ignored) { }
            crash(t);
        }
    }

    private void drawFrame(Canvas c) {
        long now = System.nanoTime();
        float dt = Math.min(0.05f, (now - last) / 1e9f);
        last = now;
        if (!running) return;
        if (gfx == 3 && screen == SC_PLAY) {
            // gráficos automáticos: se o quadro demora, baixa a qualidade; se sobra folga, sobe
            fpsAcc += dt; fpsT += 1;
            if (fpsAcc >= 2f) {
                float avg = fpsAcc / fpsT;
                if (avg > 1f / 42f && Draw.q > 0) { Draw.q--; autoMax = Draw.q; }
                else if (avg < 1f / 57f && Draw.q < autoMax) Draw.q++;
                fpsAcc = 0; fpsT = 0;
            }
        }
        screenT += dt;
        if (netMsgT > 0) netMsgT -= dt;
        Draw.time += dt;
        pollNet();
        c.drawColor(0xFF000000);
        btnN = 0;
        applyView(playLike());
        if (playLike()) {
            drawPlay(c, dt);
            if (screen == SC_PLAY) drawControls(c);
            postInvalidateOnAnimation();
            return;
        }
        c.save();
        c.translate(ox, oy);
        c.scale(sc, sc);
        switch (screen) {
            case SC_SPLASH: drawSplash(c); if (screenT > 2.2f) { screen = SC_MENU; screenT = 0; sfx.music(2); } break;
            case SC_MENU: drawMenu(c); break;
            case SC_SELECT: drawSelect(c); break;
            case SC_STAGES: drawStages(c); break;
            case SC_OPTIONS: drawOptions(c); break;
            case SC_CREDITS: drawCredits(c); break;
            case SC_HELP: drawHelp(c); break;
            case SC_COOP: drawCoop(c); break;
            case SC_WAIT: drawWait(c); break;
            case SC_BRIEF: drawBrief(c, dt); break;
            default: break;
        }
        drawCrashNote(c, dt);
        c.restore();
        postInvalidateOnAnimation();
    }

    // ---- utilidades de UI
    /** espaço reservado à direita do texto (nota da fase). */
    private float btnPad;

    private void addBtn(Canvas c, int id, float l, float t, float r, float b, String label, boolean on, int color) {
        Btn bt;
        if (btnN < btns.size()) bt = btns.get(btnN); else { bt = new Btn(); btns.add(bt); }
        btnN++;
        bt.r.set(l, t, r, b); bt.id = id; bt.on = on;
        boolean pressed = downBtn == id && on;
        int fill = !on ? 0xFF555555 : pressed ? Draw.shade(color, 0.35f) : color;
        Draw.P.setStyle(Paint.Style.FILL);
        Draw.P.setColor(0x88000000);
        c.drawRoundRect(l + 3, t + 4, r + 3, b + 4, 12, 12, Draw.P);
        Draw.P.setColor(fill);
        c.drawRoundRect(l, t, r, b, 12, 12, Draw.P);
        rrect(c, 0x2AFFFFFF, l + 3, t + 3, r - 3, t + (b - t) * 0.46f, 9); rrect(c, 0x26000000, l + 3, b - (b - t) * 0.2f, r - 3, b - 2, 9);
        Draw.P.setStyle(Paint.Style.STROKE); Draw.P.setStrokeWidth(2.5f); Draw.P.setColor(on ? 0xFFFFD400 : 0xFF8A8A8A);
        c.drawRoundRect(l, t, r, b, 12, 12, Draw.P);
        Draw.P.setStyle(Paint.Style.FILL);
        float size = Math.min(22f, (b - t) * 0.5f);
        Draw.P.setTextSize(size);
        while (Draw.P.measureText(label) > (r - l) - 16 - btnPad * 2 && size > 10) { size -= 1; Draw.P.setTextSize(size); }
        Draw.text(c, label, (l + r) / 2 - btnPad * 0.7f, (t + b) / 2 + size * 0.36f, size, on ? 0xFFFFFFFF : 0xFFAAAAAA, Paint.Align.CENTER);
    }

    private void title(Canvas c, String s, float y) {
        Draw.text(c, s, 400, y, 34, 0xFFFFD400, Paint.Align.CENTER);
    }

    private void panelBg(Canvas c, int theme) {
        bgDesign(c, false, theme, screenT * 40, screenT);
        fill(c, 0x99000000);
    }

    private void wrap(Canvas c, String text, float x, float y, float maxW, float size, int color, Paint.Align al) {
        Draw.P.setTextSize(size);
        String[] words = text.split(" ");
        StringBuilder line = new StringBuilder();
        float yy = y;
        for (String w : words) {
            String test = line.length() == 0 ? w : line + " " + w;
            if (w.equals("\n")) { Draw.text(c, line.toString(), x, yy, size, color, al); line.setLength(0); yy += size * 1.25f; continue; }
            if (Draw.P.measureText(test) > maxW && line.length() > 0) {
                Draw.text(c, line.toString(), x, yy, size, color, al);
                line.setLength(0); line.append(w); yy += size * 1.25f;
            } else { line.setLength(0); line.append(test); }
        }
        if (line.length() > 0) Draw.text(c, line.toString(), x, yy, size, color, al);
    }

    // ---------------------------------------------------------------- modo dupla (Bluetooth)
    private final Game.Listener noVoice = new Game.Listener() {
        @Override public void sfx(int id) { sfx.sfx(id); }
        @Override public void voice(String line) { /* as falas tocam no celular do anfitrião */ }
        @Override public boolean hasClip(String line) { return sfx.hasClip(line); }
        @Override public void vibrate(int ms) { sfx.vibrate(ms); }
    };

    private MainActivity act() { return getContext() instanceof MainActivity ? (MainActivity) getContext() : null; }

    private int localIdx() { return coop && !net.host ? 1 : 0; }

    private boolean guestMode() { return coop && !net.host; }

    /** Próxima fase da campanha; -1 se acabou. */
    private int nextStage() {
        int nx = stageSel + 1;
        return nx < Data.STAGES.size() ? nx : -1;
    }

    private String dots() { return "...".substring(0, 1 + (int) (screenT * 2) % 3); }

    private void coopMsg(String m) { netMsg = m; netMsgT = 5f; }

    private boolean btReady() {
        if (!Net.supported()) { coopMsg("Este aparelho não tem Bluetooth."); pendingBt = 0; return false; }
        MainActivity a = act();
        if (a != null && !a.hasBtPerm()) { a.askBtPerm(); return false; }
        return true;
    }

    void onBtPermission(boolean ok) { try { onBtPermission0(ok); } catch (Throwable t) { crash(t); } }

    private void onBtPermission0(boolean ok) {
        int a = pendingBt; pendingBt = 0;
        if (!ok) { coopMsg("Sem a permissão de Bluetooth não dá para jogar em dupla."); return; }
        if (a == 1) startHost(); else if (a == 2) openDevices();
    }

    private void startHost() {
        if (!Net.enabled()) { coopMsg("Ligue o Bluetooth do celular e tente de novo."); return; }
        net.listen(); coopSub = 1;
    }

    private void openDevices() {
        if (!Net.enabled()) { coopMsg("Ligue o Bluetooth do celular e tente de novo."); return; }
        devices = Net.paired(); coopSub = 2;
    }

    private void beginCoop() {
        coop = true; partnerHero = -1; fromStageList = false; stageSel = 0;
        screen = SC_SELECT; screenT = 0; coopSub = 0;
        net.send(Snap.msg(Snap.M_HERO, hero, 0, 0));
    }

    private void endCoop(String msg) {
        if (coop || net.state != Net.IDLE) net.bye();
        coop = false; game.mirror = false; game.local = 0; game.np = 1; relay.rec = false; partnerHero = -1;
        coopSub = 0;
        goMenu();
        if (!msg.isEmpty()) coopMsg(msg);
    }

    private void startGuest(int stage, int hostHero, int myHero) {
        stageSel = stage; jetMode = Data.stage(stage).jet; hero = myHero;
        game.resetMirror(); relay.rec = false;
        if (jetMode) { jet.start(hostHero, myHero); jet.mirror = true; jet.local = 1; jet.ps[0].maxHp = jet.ps[1].maxHp = 0; jet.ps[0].x = jet.ps[1].x = 0; jet.camX = 0; jet.adopt(1); }
        screen = SC_PLAY; screenT = 0; resetTouch(); curJx = curJy = sentJx = sentJy = 0;
        playStageMusic(stage);
        last = System.nanoTime();
    }

    private void pollNet() {
        if (screen == SC_COOP) {
            int st = net.state;
            if (st == Net.CONNECTED) beginCoop();
            else if (st == Net.IDLE) return;
            else if (st == Net.FAILED) { coopMsg(net.info); net.close(); coopSub = 0; }
            return;
        }
        if (!coop) return;
        if (net.state != Net.CONNECTED) { endCoop(net.info.isEmpty() ? "Conexão perdida." : net.info); return; }
        byte[] m;
        while ((m = net.poll()) != null) {
            switch (m[0]) {
                case Snap.M_HERO: if (m.length > 1) partnerHero = Math.max(0, Math.min(5, m[1])); break;
                case Snap.M_START: if (guestMode() && m.length > 3) startGuest(m[1], m[2], m[3]); break;
                case Snap.M_INPUT: if (!guestMode()) { if (jetMode) Snap.applyInputJet(jet, m); else if (!game.mirror && game.np == 2) Snap.applyInput(game, m); } break;
                case Snap.M_BYE: endCoop("O amigo saiu da partida."); return;
                default: break;
            }
        }
    }

    private void drawCoop(Canvas c) {
        if (port) { drawCoopP(c); return; }
        panelBg(c, Data.TH_PAULISTA);
        title(c, "2 JOGADORES", 44);
        if (coopSub == 0) {
            String[] help = {"Os dois heróis jogam na mesma tela: o dobro de inimigos e chefões com o dobro de vida.",
                    "Wi-Fi é o mais rápido e fluido: os dois celulares na mesma rede (ou no ponto de acesso de um deles).",
                    "Um jogador CRIA A SALA; o outro toca em ENTRAR. O anfitrião escolhe a fase ."};
            for (int i = 0; i < help.length; i++) Draw.text(c, help[i], 400, 80 + i * 22, 13, 0xFFFFFFFF, Paint.Align.CENTER);
            addBtn(c, B_HOSTW, 60, 160, 390, 216, "CRIAR SALA — Wi-Fi (recomendado)", true, 0xFF1B8F3A);
            addBtn(c, B_JOINW, 410, 160, 740, 216, "ENTRAR NA SALA — Wi-Fi", true, 0xFF1D3E9A);
            addBtn(c, B_HOST, 60, 232, 390, 282, "Criar sala — Bluetooth", true, 0xFF2E7D32);
            addBtn(c, B_JOIN, 410, 232, 740, 282, "Entrar na sala — Bluetooth", true, 0xFF283593);
            addBtn(c, B_BTSET, 60, 298, 740, 340, "Parear aparelhos (só para Bluetooth): abrir config.", true, 0xFF6A4C93);
        } else if (coopSub == 1) {
            String dots = dots();
            Draw.text(c, "Sala criada (" + (coopWifi ? "Wi-Fi" : "Bluetooth") + ")! Aguardando o amigo" + dots, 400, 170, 24, 0xFFFFFFFF, Paint.Align.CENTER);
            Draw.text(c, "No outro celular: DUPLA > ENTRAR NA SALA > toque no nome deste aparelho.", 400, 210, 14, 0xFFDDDDDD, Paint.Align.CENTER);
        } else if (coopSub == 2 && coopWifi) {
            wifiList.clear();
            java.util.ArrayList<String> keys = new java.util.ArrayList<>(net.found.keySet());
            java.util.Collections.sort(keys);
            for (String k : keys) { Object[] v = net.found.get(k); if (v != null) wifiList.add(new String[]{k, (String) v[0]}); }
            if (wifiList.isEmpty()) {
                Draw.text(c, "Procurando salas na rede" + dots(), 400, 150, 20, 0xFFFFFFFF, Paint.Align.CENTER);
                Draw.text(c, "O amigo precisa tocar em CRIAR SALA — Wi-Fi, na mesma rede.", 400, 180, 14, 0xFFDDDDDD, Paint.Align.CENTER);
            } else {
                Draw.text(c, "Salas encontradas — toque na do amigo:", 400, 80, 15, 0xFFFFFFFF, Paint.Align.CENTER);
                for (int i = 0; i < Math.min(8, wifiList.size()); i++) {
                    int col = i / 4, row = i % 4;
                    float x0 = 40 + col * 370, y0 = 100 + row * 62;
                    addBtn(c, B_DEV + i, x0, y0, x0 + 350, y0 + 52, wifiList.get(i)[1], true, 0xFF1D3E9A);
                }
            }
        } else if (coopSub == 2) {
            if (devices.isEmpty()) {
                Draw.text(c, "Nenhum aparelho pareado.", 400, 150, 20, 0xFFFFFFFF, Paint.Align.CENTER);
                Draw.text(c, "Volte e use PAREAR APARELHOS; depois entre de novo aqui.", 400, 180, 14, 0xFFDDDDDD, Paint.Align.CENTER);
            } else {
                Draw.text(c, "Toque no aparelho do anfitrião (que já criou a sala):", 400, 80, 15, 0xFFFFFFFF, Paint.Align.CENTER);
                for (int i = 0; i < Math.min(8, devices.size()); i++) {
                    int col = i / 4, row = i % 4;
                    float x0 = 40 + col * 370, y0 = 100 + row * 62;
                    addBtn(c, B_DEV + i, x0, y0, x0 + 350, y0 + 52, Net.nameOf(devices.get(i)), true, 0xFF1D3E9A);
                }
            }
        } else {
            String dots = dots();
            Draw.text(c, "Conectando a " + net.info + dots, 400, 190, 22, 0xFFFFFFFF, Paint.Align.CENTER);
        }
        if (netMsgT > 0) Draw.text(c, netMsg, 400, 360, 15, 0xFFFFAB91, Paint.Align.CENTER);
        addBtn(c, B_BACK, 30, 392, 230, 440, coopSub == 0 ? "VOLTAR" : "CANCELAR", true, 0xFF7B1FA2);
    }

    private void drawWait(Canvas c) {
        if (port) { drawWaitP(c); return; }
        panelBg(c, Data.TH_CAMPUS);
        title(c, "PRONTO!", 70);
        R3.icon(c, heroLooks[hero], 400, 290, 1.6f, 0, Draw.P_WIND);
        Draw.text(c, "Seu herói: " + Data.HERO_NAME[hero], 400, 305, 18, 0xFFFFD400, Paint.Align.CENTER);
        Draw.text(c, "Aguardando o anfitrião escolher a fase" + dots(), 400, 110, 18, 0xFFFFFFFF, Paint.Align.CENTER);
        addBtn(c, B_BACK, 30, 392, 230, 440, "SAIR DA SALA", true, 0xFF7B1FA2);
    }

    /** Barra de vida do parceiro (modo dupla). */
    private void drawPartnerHud(Canvas c, Game g) {
        int oi = 1 - g.local;
        Game.PS q = g.ps[oi];
        if (q.p == null) return;
        hudBegin(c); c.translate(hudSh() - safeR / hudU(), 0);
        Draw.rect(c, 0x99000000, 560, 56, 792, 92);
        c.save(); c.clipRect(562, 58, 592, 90);
        Draw.noShadow = true;
        R3.portrait(c, heroLooks[q.hero], 577, 76, 0.62f);
        Draw.noShadow = false;
        c.restore();
        Draw.text(c, (oi == 0 ? "1P " : "2P ") + Data.HERO_NAME[q.hero] + (Game.isDown(q.p) ? " (caído)" : ""), 598, 68, 11, oi == 0 ? 0xFF76FF03 : 0xFF40C4FF, Paint.Align.LEFT);
        float f = Math.max(0f, q.p.hp / q.p.maxHp);
        Draw.rect(c, 0xFF000000, 597, 72, 789, 82);
        Draw.rect(c, f > 0.3f ? 0xFF2E9B3A : 0xFFE53935, 598, 73, 598 + 190 * f, 81);
        Draw.text(c, (net.isWifi() ? "Wi-Fi" : "Bluetooth") + (net.rtt >= 0 && net.rtt < 5000 ? " " + net.rtt + " ms" : ""), 790, 102, 10, 0xFFBBBBBB, Paint.Align.RIGHT);
        Draw.rect(c, 0xFF000000, 597, 84, 789, 89);
        Draw.rect(c, 0xFFC9A400, 598, 85, 598 + 190 * Math.min(1f, q.meter / 100f), 88);
        c.restore();
    }

    // ---------------------------------------------------------------- telas com o celular em pé
    // o espaço de desenho tem 800 de largura e (ey1 - ey0) de altura; T = topo, H = altura.

    private void titleP(Canvas c, String s) { Draw.text(c, s, 400, ey0 + 70, 40, 0xFFFFD400, Paint.Align.CENTER); }

    private void drawSelectP(Canvas c) {
        float T = ey0, H = ey1 - ey0;
        panelBg(c, Data.TH_CAMPUS);
        titleP(c, coop ? "ESCOLHA SEU PERSONAGEM (DUPLA)" : "ESCOLHA SEU PERSONAGEM");
        float ch = (H - 100 - 150 - 28) / 3f, k = ch > 450 ? 1.5f : 1.2f;
        for (int i = 0; i < 6; i++) {
            float x0 = 20 + (i % 2) * 390, x1 = x0 + 370, y0 = T + 100 + (i / 2) * (ch + 14), y1 = y0 + ch;
            boolean ok = heroUnlocked(i), sel = i == hero;
            Draw.rect(c, sel ? 0xCC1B8F3A : 0xCC222222, x0, y0, x1, y1);
            Draw.P.setStyle(Paint.Style.STROKE); Draw.P.setStrokeWidth(sel ? 5 : 2); Draw.P.setColor(sel ? 0xFFFFD400 : 0xFF888888);
            c.drawRect(x0, y0, x1, y1, Draw.P); Draw.P.setStyle(Paint.Style.FILL);
            float cx = (x0 + x1) / 2;
            R3.icon(c, heroLooks[i], cx, y0 + ch * 0.50f, k, 0, i == hero ? Draw.P_WIND : Draw.P_IDLE);
            Draw.text(c, Data.HERO_NAME[i], cx, y0 + ch * 0.58f, 20, 0xFFFFFFFF, Paint.Align.CENTER);
            String[] ds = Data.HERO_DESC[i].split("\n");
            for (int q = 0; q < ds.length; q++) Draw.text(c, ds[q], cx, y0 + ch * 0.58f + 26 + q * 20, 14, 0xFFDDDDDD, Paint.Align.CENTER);
            Draw.text(c, "HP " + (int) Data.HERO_HP[i] + "  VEL " + (int) (Data.HERO_SPD[i] * 100) + "  DANO " + (int) (Data.HERO_DMG[i] * 100), cx, y1 - 62, 13, 0xFFFFD400, Paint.Align.CENTER);
            if (!ok) {
                Draw.rect(c, 0xCC000000, x0, y0, x1, y1);
                Draw.text(c, "BLOQUEADO", cx, y0 + ch * 0.45f, 26, 0xFFFF5252, Paint.Align.CENTER);
                Draw.text(c, "Vença a fase " + Data.STAGES.get(i - 1).id, cx, y0 + ch * 0.45f + 28, 16, 0xFFFFFFFF, Paint.Align.CENTER);
            }
            addBtn(c, B_HERO + i, x0 + 20, y1 - 50, x1 - 20, y1 - 10, ok ? (sel ? "ESCOLHER ✔" : "ESCOLHER") : "—", ok, ok ? 0xFF1D3E9A : 0xFF555555);
        }
        float by = ey1 - 110;
        addBtn(c, B_BACK, 40, by, 380, by + 80, "VOLTAR", true, 0xFF7B1FA2);
        addBtn(c, B_NEXT, 420, by, 760, by + 80, coop && localIdx() == 1 ? "PRONTO ▶" : "AVANÇAR ▶", true, 0xFF1B8F3A);
    }

    private void drawStagesP(Canvas c) {
        float T = ey0, H = ey1 - ey0;
        panelBg(c, Data.TH_PAULISTA);
        titleP(c, "SELEÇÃO DE FASES");
        int n = Data.STAGES.size();
        float step = Math.min(110f, (H - 100 - 130) / n), h = step * 0.86f;
        for (int i = 0; i < n; i++) {
            float y0 = T + 100 + i * step;
            boolean ok = i <= cleared;
            String name = Data.STAGES.get(i).id + " · " + Data.STAGES.get(i).title.split(" — ")[0];
            btnPad = best[i] > 0 ? 24 : 0;
            addBtn(c, B_STAGE + i, 50, y0, 750, y0 + h, ok ? name : "🔒 " + Data.STAGES.get(i).id + " · bloqueada", ok, ok ? (i < cleared ? 0xFF1B8F3A : 0xFF1D3E9A) : 0xFF555555);
            btnPad = 0;
            grade(c, i, 712, y0 + h / 2, h * 0.32f);
        }
        addBtn(c, B_BACK, 40, ey1 - 100, 380, ey1 - 20, "VOLTAR", true, 0xFF7B1FA2);
    }

    private String[] optLabels() {
        return new String[]{"Efeitos sonoros: " + LV[sfxLv], "Volume das vozes: " + LV[voiceLv], "Música: " + LV[musicLv],
                "Sensibilidade do analógico: " + new String[]{"Baixa", "Normal", "Alta"}[sensLv],
                "Gráficos 3D: " + new String[]{"Leve", "Normal", "Alta", "Automático"}[gfx], "Vibração: " + (vibOn == 1 ? "Ligada" : "Desligada"),
                "Dificuldade: " + new String[]{"Fácil", "Normal", "Difícil"}[Game.diff]};
    }

    private void drawOptionsP(Canvas c) {
        float T = ey0, H = ey1 - ey0;
        panelBg(c, Data.TH_QUARENT);
        titleP(c, "OPÇÕES");
        String[] t = optLabels();
        float step = Math.min(130f, (H - 100 - 130) / 7f), h = step * 0.82f;
        for (int i = 0; i < t.length; i++) addBtn(c, B_OPT + i, 60, T + 110 + i * step, 740, T + 110 + i * step + h, t[i], true, i == 6 ? 0xFFC62828 : 0xFF1D3E9A);
        addBtn(c, B_BACK, 40, ey1 - 100, 380, ey1 - 20, "VOLTAR", true, 0xFF7B1FA2);
    }

    private void drawHelpP(Canvas c) {
        float T = ey0, H = ey1 - ey0;
        panelBg(c, Data.TH_CAMPUS);
        titleP(c, "COMO JOGAR");
        String[][] rows = {
            {"ANALÓGICO", "Move o herói: para cima avança pela fase, para os lados troca de faixa. Segure para o lado e aperte A para arremessar um inimigo agarrado."},
            {"A", "Combo de 4: soco, soco, chute e gancho, que joga o inimigo para cima. Continue batendo nele no ar! Segure A por 1 s para a onda de choque."},
            {"B", "Pula. No ar, aperte A para a voadora de lado (losango aberto)."},
            {"C", "Com o analógico: ESQUIVA (perfeita = câmera lenta e golpe forte). Parado: agarra ou pega item. Segure: defesa. Defender bem na hora APARA e devolve o golpe."},
            {"D", "Especial: gasta meia barra de Patriotismo. Com a barra cheia sai o ESPECIAL MÁXIMO: quase o dobro do dano e ainda cura."},
        };
        float rh = Math.min(190f, (H - 100 - 240) / 5f), y = T + 100;
        for (String[] r : rows) {
            Draw.rect(c, 0xCC222222, 30, y, 770, y + rh - 10);
            Draw.rect(c, 0xFFFFD400, 30, y, 170, y + rh - 10);
            Draw.text(c, r[0], 100, y + rh / 2 + 4, r[0].length() > 2 ? 17 : 34, 0xFF111111, Paint.Align.CENTER);
            Draw.wrapText(c, r[1], 184, y + 34, 570, 18, 0xFFFFFFFF);
            y += rh;
        }
        Draw.wrapText(c, "Botijão de gás: chute nos inimigos e saia de perto! A cavalo: A = chicote, C = investida, D = 5 coices.", 40, y + 22, 720, 17, 0xFFFFE082);
        addBtn(c, B_BACK, 40, ey1 - 100, 380, ey1 - 20, "VOLTAR", true, 0xFF7B1FA2);
    }

    private void drawBriefP(Canvas c, float dt) {
        float T = ey0, H = ey1 - ey0;
        Data.Stage st = Data.stage(stageSel);
        bgDesign(c, st.jet, st.theme0(), screenT * (st.jet ? 40 : 20), screenT);
        fill(c, 0xAA000000);
        Draw.text(c, "MISSÃO " + st.id, 400, T + 80, 44, 0xFFFFD400, Paint.Align.CENTER);
        { float z = 24; Draw.P.setTextSize(z); while (z > 14 && Draw.P.measureText(st.title) > 740) { z--; Draw.P.setTextSize(z); } Draw.text(c, st.title, 400, T + 125, z, 0xFFFFFFFF, Paint.Align.CENTER); }
        // Coronel Helenão
        float py0 = T + H * 0.15f, ph = 300;
        c.save();
        c.clipRect(40, py0, 280, py0 + ph);
        Draw.rect(c, 0xFF2E3B2A, 40, py0, 280, py0 + ph);
        R3.icon(c, helenao, 160, py0 + ph - 20, 1.9f, 0, Draw.P_IDLE);
        c.restore();
        Draw.P.setStyle(Paint.Style.STROKE); Draw.P.setStrokeWidth(4); Draw.P.setColor(0xFFFFD400);
        c.drawRect(40, py0, 280, py0 + ph, Draw.P); Draw.P.setStyle(Paint.Style.FILL);
        Draw.text(c, "CORONEL HELENÃO", 160, py0 + ph + 30, 18, 0xFFFFD400, Paint.Align.CENTER);
        Draw.text(c, "(via rádio)", 160, py0 + ph + 54, 15, 0xFFBBBBBB, Paint.Align.CENTER);
        briefT += dt * 45;
        String full = "“" + st.briefing + "”";
        int cnt = Math.min(full.length(), (int) briefT);
        Draw.rect(c, 0xCC101810, 300, py0, 780, py0 + ph + 60);
        wrap(c, full.substring(0, cnt), 316, py0 + 34, 450, 20, 0xFFFFFFFF, Paint.Align.LEFT);
        float y = py0 + ph + 110;
        Draw.wrapText(c, st.jet ? "Controles: analógico à esquerda (para cima avança) • A bate de frente nas baleias • B pula as ondas"
                : "Controles: analógico à esquerda (para cima avança) • A soco (segure 1s = onda de choque) • B pulo (B+A voadora)", 40, y, 720, 16, 0xFFDDDDDD);
        Draw.wrapText(c, st.jet ? "C turbo • D chama os patriotas de jet-ski (gasta 50 de Patriotismo)"
                : "Direção+C esquiva • C agarra/pega • C segurado defende (na hora certa, apara) • D especial (barra cheia = máximo)", 40, y + 70, 720, 16, 0xFFDDDDDD);
        Draw.text(c, coop ? "Dupla: " + Data.HERO_NAME[hero] + " + " + (partnerHero >= 0 ? Data.HERO_NAME[partnerHero] : "(amigo escolhendo...)") : "Personagem: " + Data.HERO_NAME[hero], 400, y + 160, 20, 0xFFFFD400, Paint.Align.CENTER);
        float by = ey1 - 110;
        addBtn(c, B_BACK, 40, by, 380, by + 80, "VOLTAR", true, 0xFF7B1FA2);
        addBtn(c, B_NEXT, 420, by, 760, by + 80, cnt < full.length() ? "AVANÇAR ▶▶" : "AVANÇAR ▶", !coop || partnerHero >= 0, 0xFF1B8F3A);
    }

    private void drawWaitP(Canvas c) {
        float T = ey0, H = ey1 - ey0;
        panelBg(c, Data.TH_CAMPUS);
        titleP(c, "PRONTO!");
        R3.icon(c, heroLooks[hero], 400, T + H * 0.5f, 2.6f, 0, Draw.P_WIND);
        Draw.text(c, "Seu herói: " + Data.HERO_NAME[hero], 400, T + H * 0.5f + 50, 24, 0xFFFFD400, Paint.Align.CENTER);
        Draw.text(c, "Aguardando o anfitrião escolher a fase" + dots(), 400, T + 160, 20, 0xFFFFFFFF, Paint.Align.CENTER);
        addBtn(c, B_BACK, 40, ey1 - 100, 380, ey1 - 20, "SAIR DA SALA", true, 0xFF7B1FA2);
    }

    private void drawCoopP(Canvas c) {
        float T = ey0, H = ey1 - ey0;
        panelBg(c, Data.TH_PAULISTA);
        titleP(c, "2 JOGADORES");
        if (coopSub == 0) {
            Draw.wrapText(c, "Os dois heróis jogam na mesma tela: o dobro de inimigos e chefões com o dobro de vida. Wi-Fi é o mais rápido e fluido: os dois celulares na mesma rede (ou no ponto de acesso de um deles). Um jogador CRIA A SALA; o outro toca em ENTRAR. O anfitrião escolhe a fase.", 50, T + 120, 700, 18, 0xFFFFFFFF);
            String[] lab = {"CRIAR SALA — Wi-Fi (recomendado)", "ENTRAR NA SALA — Wi-Fi", "Criar sala — Bluetooth", "Entrar na sala — Bluetooth", "Parear aparelhos (Bluetooth): abrir config."};
            int[] id = {B_HOSTW, B_JOINW, B_HOST, B_JOIN, B_BTSET};
            int[] col = {0xFF1B8F3A, 0xFF1D3E9A, 0xFF2E7D32, 0xFF283593, 0xFF6A4C93};
            float y0 = T + H * 0.30f, step = Math.min(120f, H * 0.085f);
            for (int i = 0; i < 5; i++) addBtn(c, id[i], 60, y0 + i * step, 740, y0 + i * step + step * 0.85f, lab[i], true, col[i]);
        } else if (coopSub == 1) {
            Draw.wrapText(c, "Sala criada (" + (coopWifi ? "Wi-Fi" : "Bluetooth") + ")! Aguardando o amigo" + dots(), 60, T + H * 0.35f, 680, 26, 0xFFFFFFFF);
            Draw.wrapText(c, "No outro celular: DUPLA > ENTRAR NA SALA > toque no nome deste aparelho.", 60, T + H * 0.35f + 80, 680, 18, 0xFFDDDDDD);
        } else if (coopSub == 2) {
            java.util.ArrayList<String> names = new java.util.ArrayList<>();
            if (coopWifi) {
                wifiList.clear();
                java.util.ArrayList<String> keys = new java.util.ArrayList<>(net.found.keySet());
                java.util.Collections.sort(keys);
                for (String k : keys) { Object[] v = net.found.get(k); if (v != null) { wifiList.add(new String[]{k, (String) v[0]}); names.add((String) v[0]); } }
            } else for (android.bluetooth.BluetoothDevice d : devices) names.add(Net.nameOf(d));
            if (names.isEmpty()) {
                Draw.wrapText(c, coopWifi ? "Procurando salas na rede" + dots() + " O amigo precisa tocar em CRIAR SALA — Wi-Fi, na mesma rede." : "Nenhum aparelho pareado. Volte e use PAREAR APARELHOS; depois entre de novo aqui.", 60, T + H * 0.3f, 680, 22, 0xFFFFFFFF);
            } else {
                Draw.text(c, coopWifi ? "Salas encontradas — toque na do amigo:" : "Toque no aparelho do anfitrião (que já criou a sala):", 400, T + 130, 18, 0xFFFFFFFF, Paint.Align.CENTER);
                for (int i = 0; i < Math.min(8, names.size()); i++) addBtn(c, B_DEV + i, 60, T + 160 + i * 100, 740, T + 160 + i * 100 + 84, names.get(i), true, 0xFF1D3E9A);
            }
        } else {
            Draw.text(c, "Conectando a " + net.info + dots(), 400, T + H * 0.4f, 24, 0xFFFFFFFF, Paint.Align.CENTER);
        }
        if (netMsgT > 0) Draw.wrapText(c, netMsg, 50, ey1 - 160, 700, 17, 0xFFFFAB91);
        addBtn(c, B_BACK, 40, ey1 - 100, 380, ey1 - 20, coopSub == 0 ? "VOLTAR" : "CANCELAR", true, 0xFF7B1FA2);
    }

    // ---- telas
    private void drawSplash(Canvas c) {
        fill(c, 0xFF0B8A3A);
        Draw.poly(c, 0xFFFFD400, 400, 40, 760, 225, 400, 410, 40, 225);
        Draw.circle(c, 0xFF1D3E9A, 400, 225, 120);
        Draw.rect(c, 0xFFFFFFFF, 290, 215, 510, 235);
        Draw.text(c, "OPERAÇÃO", 400, 150, 40, 0xFFFFFFFF, Paint.Align.CENTER);
        Draw.text(c, "PATRIOTA 3D", 400, 290, 46, 0xFFFFD400, Paint.Align.CENTER);
        Draw.text(c, "Paródia satírica — qualquer semelhança é mera coincidência", 400, 435, 14, 0xFFFFFFFF, Paint.Align.CENTER);
    }

    /** menu principal com a tela em pé: usa a altura toda (o espaço de desenho tem 800 de largura e bem mais de 450 de altura). */
    private void drawMenuPortrait(Canvas c) {
        float T = ey0, H = ey1 - ey0;
        bgDesign(c, false, Data.TH_PAULISTA, screenT * 30, screenT);
        fill(c, 0x44000814);
        logo(c, "OPERAÇÃO", 400, T + H * 0.075f, 60);
        logo(c, "PATRIOTA 3D", 400, T + H * 0.075f + 64, 60);
        Draw.text(c, "Beat 'em up de rua — Jair Bonossauro", 400, T + H * 0.075f + 100, 20, 0xFFFFFFFF, Paint.Align.CENTER);
        R3.icon(c, heroLooks[hero], 400, T + H * 0.37f, 2.5f, 0, Draw.P_IDLE);
        float y = T + H * 0.40f;
        Draw.text(c, "JOGAR COM O CELULAR NA:", 400, y, 15, 0xFFFFFFFF, Paint.Align.CENTER);
        float bh = Math.min(70f, H * 0.04f);
        addBtn(c, B_ORIENT_H, 60, y + 12, 390, y + 12 + bh, "HORIZONTAL", true, vertical ? 0xFF37474F : 0xFF1B8F3A);
        addBtn(c, B_ORIENT_V, 410, y + 12, 740, y + 12 + bh, "VERTICAL", true, vertical ? 0xFF1B8F3A : 0xFF37474F);
        String[] lab = {"JOGAR (MODO HISTÓRIA)", "2 JOGADORES", "SELEÇÃO DE FASES", arenaLabel(), "COMO JOGAR", "OPÇÕES", "CRÉDITOS"};
        int[] id = {B_PLAY, B_COOP, B_STAGES, B_ARENA, B_HELP, B_OPTIONS, B_CREDITS};
        int[] col = {0xFF1B8F3A, 0xFFC62828, 0xFF1D3E9A, 0xFFD84315, 0xFF00838F, 0xFF6A4C93, 0xFFB35C00};
        float y0 = T + H * 0.485f, step = H * 0.064f, h = step * 0.84f;
        for (int i = 0; i < 7; i++) addBtn(c, id[i], 110, y0 + i * step, 690, y0 + i * step + h, lab[i], true, col[i]);
        if (netMsgT > 0) Draw.text(c, netMsg, 400, ey1 - 60, 16, 0xFFFFAB91, Paint.Align.CENTER);
        Draw.text(c, "Progresso: " + Math.min(cleared, Data.STAGES.size()) + "/" + Data.STAGES.size() + " fases", 400, ey1 - 24, 16, 0xFFFFFFFF, Paint.Align.CENTER);
    }

    private String arenaLabel() { return arenaWave > 0 ? "ARENA (recorde: onda " + arenaWave + ")" : "ARENA — SOBREVIVÊNCIA"; }

    /** letreiro do jogo com sombra grossa e brilho passando. */
    private void logo(Canvas c, String t, float x, float y, float size) {
        for (int i = 4; i >= 1; i--) Draw.text(c, t, x + i * 0.9f, y + i * 1.1f, size, i > 2 ? 0xFF0B4A22 : 0xFF14803A, Paint.Align.CENTER);
        Draw.text(c, t, x, y, size, 0xFFFFD400, Paint.Align.CENTER);
        c.save(); Draw.P.setTextSize(size); float w = Draw.P.measureText(t), sx = x - w / 2 - 60 + (screenT * 190) % (w + 420);
        c.clipRect(sx, y - size, sx + 34, y + size * 0.3f); Draw.text(c, t, x, y, size, 0xFFFFF9C4, Paint.Align.CENTER); c.restore();
    }

    private void drawMenu(Canvas c) {
        if (port) { drawMenuPortrait(c); return; }
        bgDesign(c, false, Data.TH_PAULISTA, screenT * 30, screenT);
        fill(c, 0x44000814);
        logo(c, "OPERAÇÃO PATRIOTA 3D", 400, 66, 44);
        Draw.text(c, "Beat 'em up de rua — Jair Bonossauro", 400, 96, 16, 0xFFFFFFFF, Paint.Align.CENTER);
        R3.icon(c, heroLooks[hero], 150, 405, 1.9f, 0, Draw.P_IDLE);
        c.save(); c.translate(0, 0);
        addBtn(c, B_PLAY, 290, 104, 560, 148, "JOGAR (MODO HISTÓRIA)", true, 0xFF1B8F3A);
        addBtn(c, B_COOP, 290, 156, 560, 200, "2 JOGADORES", true, 0xFFC62828);
        addBtn(c, B_STAGES, 290, 208, 560, 252, "SELEÇÃO DE FASES", true, 0xFF1D3E9A);
        addBtn(c, B_HELP, 290, 260, 560, 304, "COMO JOGAR", true, 0xFF00838F);
        addBtn(c, B_OPTIONS, 290, 312, 560, 356, "OPÇÕES", true, 0xFF6A4C93);
        addBtn(c, B_CREDITS, 290, 364, 560, 408, "CRÉDITOS", true, 0xFFB35C00);
        if (netMsgT > 0) { Draw.text(c, netMsg, 400, 418, 15, 0xFFFFAB91, Paint.Align.CENTER); }
        // orientação do celular durante o jogo
        Draw.text(c, "JOGAR COM O CELULAR NA:", 690, 122, 11, 0xFFFFFFFF, Paint.Align.CENTER);
        addBtn(c, B_ORIENT_H, 590, 130, 790, 172, "HORIZONTAL", true, vertical ? 0xFF37474F : 0xFF1B8F3A);
        addBtn(c, B_ARENA, 590, 250, 790, 304, arenaLabel(), true, 0xFFD84315);
        addBtn(c, B_ORIENT_V, 590, 180, 790, 222, "VERTICAL", true, vertical ? 0xFF1B8F3A : 0xFF37474F);
        c.restore();
        Draw.text(c, "Progresso: " + Math.min(cleared, Data.STAGES.size()) + "/" + Data.STAGES.size() + " fases", 790, 440, 14, 0xFFFFFFFF, Paint.Align.RIGHT);
    }

    private void drawHelp(Canvas c) {
        if (port) { drawHelpP(c); return; }
        panelBg(c, Data.TH_CAMPUS);
        title(c, "COMO JOGAR", 44);
        String[][] rows = {
            {"ANALÓGICO", "Move o herói. Segure para o lado e aperte A para arremessar um inimigo agarrado."},
            {"A", "Combo de 4: soco, soco, chute e gancho, que joga o inimigo para cima. Continue batendo nele no ar! Segure A por 1 s para a onda de choque."},
            {"B", "Pula. No ar, aperte A para a voadora de lado (losango aberto)."},
            {"C", "Com o analógico: ESQUIVA (perfeita = câmera lenta e golpe forte). Parado: agarra ou pega item. Segure: defesa. Defender bem na hora APARA e devolve o golpe."},
            {"D", "Especial: gasta meia barra de Patriotismo. Com a barra cheia sai o ESPECIAL MÁXIMO: quase o dobro do dano e ainda cura."},
        };
        float y = 82;
        for (String[] r : rows) {
            Draw.rect(c, 0xCC222222, 40, y, 760, y + 52);
            Draw.rect(c, 0xFFFFD400, 40, y, 150, y + 52);
            Draw.text(c, r[0], 95, y + 33, r[0].length() > 2 ? 17 : 28, 0xFF111111, Paint.Align.CENTER);
            Draw.wrapText(c, r[1], 160, y + 20, 590, 14, 0xFFFFFFFF);
            y += 58;
        }
        Draw.text(c, "Botijão de gás: chute nos inimigos e saia de perto! A cavalo: A = chicote, C = investida, D = 5 coices.", 215, 424, 12, 0xFFFFE082, Paint.Align.LEFT);
        addBtn(c, B_BACK, 30, 395, 190, 440, "VOLTAR", true, 0xFF7B1FA2);
    }

    private void drawSelect(Canvas c) {
        if (port) { drawSelectP(c); return; }
        panelBg(c, Data.TH_CAMPUS);
        title(c, coop ? "ESCOLHA SEU PERSONAGEM (DUPLA)" : "ESCOLHA SEU PERSONAGEM", 44);
        for (int i = 0; i < 6; i++) {
            float x0 = 6 + i * 132, x1 = x0 + 126;
            boolean ok = heroUnlocked(i);
            boolean sel = i == hero;
            Draw.rect(c, sel ? 0xCC1B8F3A : 0xCC222222, x0, 70, x1, 360);
            Draw.P.setStyle(Paint.Style.STROKE); Draw.P.setStrokeWidth(sel ? 5 : 2); Draw.P.setColor(sel ? 0xFFFFD400 : 0xFF888888);
            c.drawRect(x0, 70, x1, 360, Draw.P); Draw.P.setStyle(Paint.Style.FILL);
            R3.icon(c, heroLooks[i], (x0 + x1) / 2, 222, 1.15f, 0, i == hero ? Draw.P_WIND : Draw.P_IDLE);
            Draw.text(c, Data.HERO_NAME[i], (x0 + x1) / 2, 245, 11, 0xFFFFFFFF, Paint.Align.CENTER);
            String[] ds = Data.HERO_DESC[i].split("\n");
            for (int k = 0; k < ds.length; k++) { float z = 9.6f; Draw.P.setTextSize(z); while (z > 6 && Draw.P.measureText(ds[k]) > 118) { z -= 0.3f; Draw.P.setTextSize(z); } Draw.text(c, ds[k], (x0 + x1) / 2, 268 + k * 14, z, 0xFFDDDDDD, Paint.Align.CENTER); }
            Draw.text(c, "HP " + (int) Data.HERO_HP[i] + "  VEL " + (int) (Data.HERO_SPD[i] * 100) + "  DANO " + (int) (Data.HERO_DMG[i] * 100), (x0 + x1) / 2, 314, 8.5f, 0xFFFFD400, Paint.Align.CENTER);
            if (!ok) {
                Draw.rect(c, 0xCC000000, x0, 70, x1, 360);
                Draw.text(c, "BLOQUEADO", (x0 + x1) / 2, 200, 18, 0xFFFF5252, Paint.Align.CENTER);
                Draw.text(c, "Vença a fase " + Data.STAGES.get(i - 1).id, (x0 + x1) / 2, 224, 12, 0xFFFFFFFF, Paint.Align.CENTER);
            }
            addBtn(c, B_HERO + i, x0 + 10, 325, x1 - 10, 352, ok ? (sel ? "ESCOLHER ✔" : "ESCOLHER") : "—", ok, ok ? 0xFF1D3E9A : 0xFF555555);
        }
        addBtn(c, B_BACK, 30, 385, 230, 435, "VOLTAR", true, 0xFF7B1FA2);
        addBtn(c, B_NEXT, 570, 385, 770, 435, coop && localIdx() == 1 ? "PRONTO ▶" : "AVANÇAR ▶", true, 0xFF1B8F3A);
    }

    private void grade(Canvas c, int i, float x, float y, float r) {
        if (best[i] <= 0) return;
        Draw.circle(c, 0xFF10161C, x, y, r); Draw.ring(c, GRC[best[i]], x, y, r, 2.5f);
        Draw.text(c, GR[best[i]], x, y + r * 0.48f, r * 1.35f, GRC[best[i]], Paint.Align.CENTER);
    }

    private void drawStages(Canvas c) {
        if (port) { drawStagesP(c); return; }
        panelBg(c, Data.TH_PAULISTA);
        title(c, "SELEÇÃO DE FASES", 44);
        int n = Data.STAGES.size();
        for (int i = 0; i < n; i++) {
            int col = i / 5, row = i % 5;
            float x0 = 30 + col * 385, y0 = 62 + row * 64;
            boolean solo = false;
            boolean ok = i <= cleared && !solo;
            String name = Data.STAGES.get(i).id + " · " + Data.STAGES.get(i).title.split(" — ")[0];
            btnPad = best[i] > 0 ? 24 : 0;
            addBtn(c, B_STAGE + i, x0, y0, x0 + 365, y0 + 56, solo ? Data.STAGES.get(i).id + " · só no modo solo" : ok ? name : "🔒 " + Data.STAGES.get(i).id + " · bloqueada", ok, ok ? (i < cleared ? 0xFF1B8F3A : 0xFF1D3E9A) : 0xFF555555);
            btnPad = 0;
            grade(c, i, x0 + 340, y0 + 28, 17);
        }
        addBtn(c, B_BACK, 30, 392, 230, 438, "VOLTAR", true, 0xFF7B1FA2);
    }

    private static final String[] LV = {"0%", "33%", "66%", "100%"};

    private void drawOptions(Canvas c) {
        if (port) { drawOptionsP(c); return; }
        panelBg(c, Data.TH_QUARENT);
        title(c, "OPÇÕES", 44);
        String[] t = optLabels();
        for (int i = 0; i < t.length; i++) { float x0 = i == 6 ? 215 : 30 + (i % 2) * 375, y0 = 76 + (i / 2) * 76; addBtn(c, B_OPT + i, x0, y0, x0 + 365, y0 + 60, t[i], true, i == 6 ? 0xFFC62828 : 0xFF1D3E9A); }
        addBtn(c, B_BACK, 30, 395, 190, 440, "VOLTAR", true, 0xFF7B1FA2);
    }

    private void drawCredits(Canvas c) {
        bgDesign(c, false, Data.TH_TRIBUNAL, screenT * 90, screenT);
        fill(c, 0x55000000);
        // motociata triunfal
        R3.zoom = 1f; R3.light(Data.TH_TRIBUNAL, 0, screenT);
        R3.begin(0);
        for (int i = 0; i < 5; i++) {
            float x = ((screenT * 260 + i * 210) % 1300) - 200;
            float z = 10 + (i % 2) * 60;
            R3.moto(c, x, z, 1, false);
            R3.person(c, x - 6, 8, z, 1, heroLooks[i % 4], 0, 0, Draw.P_SPEC, 0, 0, -1, false, false);
        }
        R3.flush(c);
        String[] lines = {"OPERAÇÃO PATRIOTA 3D", "", "Um beat 'em up satírico", "", "Design de jogo: Rafa", "Programação: Claude", "", "Personagens: Jair Bonossauro, Coronel Helenão,",
                "Patriota do Caminhão, Tiozão do Zap, Véio da Havan-a", "", "Chefes: Doutor Atila-mento, Reitor Desconstruído,", "Apresentador Domingão, William Boné,", "Xerxes de Moraes e Mula", "",
                "Obra de ficção e paródia.", "Qualquer semelhança é mera coincidência.", "", "Obrigado por jogar!"};
        float y = (port ? ey1 + 10 : 460) - (screenT * 38) % (lines.length * 26 + (port ? ey1 - ey0 + 70 : 520));
        for (String s : lines) { Draw.text(c, s, 400, y, 20, 0xFFFFFFFF, Paint.Align.CENTER); y += 26; }
        addBtn(c, B_BACK, 30, 395, 190, 440, "VOLTAR", true, 0xFF7B1FA2);
    }

    private void drawBrief(Canvas c, float dt) {
        if (port) { drawBriefP(c, dt); return; }
        Data.Stage st = Data.stage(stageSel);
        bgDesign(c, st.jet, st.theme0(), screenT * (st.jet ? 40 : 20), screenT);
        fill(c, 0xAA000000);
        Draw.text(c, "MISSÃO " + st.id, 400, 44, 30, 0xFFFFD400, Paint.Align.CENTER);
        Draw.text(c, st.title, 400, 72, 18, 0xFFFFFFFF, Paint.Align.CENTER);
        // Coronel Helenão
        c.save();
        c.clipRect(30, 95, 190, 255);
        Draw.rect(c, 0xFF2E3B2A, 30, 95, 190, 255);
        R3.icon(c, helenao, 110, 330, 1.5f, 0, Draw.P_IDLE);
        c.restore();
        Draw.P.setStyle(Paint.Style.STROKE); Draw.P.setStrokeWidth(3); Draw.P.setColor(0xFFFFD400);
        c.drawRect(30, 95, 190, 255, Draw.P); Draw.P.setStyle(Paint.Style.FILL);
        Draw.text(c, "CORONEL HELENÃO", 110, 275, 13, 0xFFFFD400, Paint.Align.CENTER);
        Draw.text(c, "(via rádio)", 110, 291, 11, 0xFFBBBBBB, Paint.Align.CENTER);
        // texto
        briefT += dt * 45;
        String full = "“" + st.briefing + "”";
        int cnt = Math.min(full.length(), (int) briefT);
        Draw.rect(c, 0xCC101810, 210, 95, 770, 255);
        wrap(c, full.substring(0, cnt), 226, 125, 530, 19, 0xFFFFFFFF, Paint.Align.LEFT);
        // dicas de controle
        Draw.text(c, st.jet ? "Controles: analógico à esquerda • A bate de frente nas baleias • B pula as ondas • C turbo"
                : "Controles: analógico à esquerda • A soco (segure 1s = onda de choque) • B pulo (B+A voadora)", 400, 322, 13, 0xFFDDDDDD, Paint.Align.CENTER);
        Draw.text(c, st.jet ? "D chama os patriotas de jet-ski (gasta 50 de Patriotismo)"
                : "Direção+C esquiva • C agarra/pega • C segurado defende (na hora certa, apara) • D especial (barra cheia = máximo)", 400, 342, 13, 0xFFDDDDDD, Paint.Align.CENTER);
        Draw.text(c, coop ? "Dupla: " + Data.HERO_NAME[hero] + " + " + (partnerHero >= 0 ? Data.HERO_NAME[partnerHero] : "(amigo escolhendo...)") : "Personagem: " + Data.HERO_NAME[hero], 400, 372, 15, 0xFFFFD400, Paint.Align.CENTER);
        addBtn(c, B_BACK, 30, 392, 210, 440, "VOLTAR", true, 0xFF7B1FA2);
        addBtn(c, B_NEXT, 560, 392, 770, 440, cnt < full.length() ? "AVANÇAR ▶▶" : "AVANÇAR ▶", !coop || partnerHero >= 0, 0xFF1B8F3A);
    }

    // ---------------------------------------------------------------- jogo
    private void startStage(int idx) {
        stageSel = idx;
        jetMode = Data.stage(idx).jet;
        game.mirror = false; game.local = 0; relay.rec = coop; relay.ev.clear();
        if (jetMode) { if (coop) { int ph = partnerHero >= 0 ? partnerHero : 0; jet.start(hero, ph); net.send(Snap.msg(Snap.M_START, idx, hero, ph)); } else jet.start(hero); }
        else if (coop) { game.start(idx, hero, partnerHero >= 0 ? partnerHero : 0); net.send(Snap.msg(Snap.M_START, idx, hero, partnerHero >= 0 ? partnerHero : 0)); }
        else game.start(idx, hero);
        screen = SC_PLAY; screenT = 0;
        hpTr = 1f; bossSeen = null; bossT = 0; comboShown = 0;
        resetTouch();
        playStageMusic(idx);
        last = System.nanoTime();
    }

    private void playStageMusic(int idx) {
        if (Data.stage(idx).jet && sfx.stageMusic("musica_jetski")) { /* som de jet-ski de fundo */ } else if (Data.stage(idx).horse && sfx.stageMusic("amb_fogo")) { /* fogo crepitando na plantação */ } else if (idx == Data.ST_GROBO1 && sfx.stageMusic("voz_jornal_vinheta")) { /* vinheta do telejornal como música de fundo */ } else sfx.music(1);
    }

    /** espaço do jogo: o mundo 3D preenche a tela inteira (escala psc, tamanho virtual pvw x pvh). */
    private void worldBegin(Canvas c) {
        c.save();
        c.translate(pox, poy);
        c.scale(psc, psc);
        c.clipRect(0, 0, pvw, pvh);
    }

    /** espaço dos menus/avisos (800 x 450 centralizado) sobre a tela de jogo. */
    private void designBegin(Canvas c) {
        c.save();
        c.translate(ox, oy);
        c.scale(sc, sc);
    }

    /** espaço do HUD (desenhado para 800 de largura): na horizontal ancorado nos cantos da tela, na vertical reduzido para caber. */
    private static final float HS = 450f / 800f;
    private float hudSh() { return port ? 0 : pvw - 800; }
    private float hudU() { return port ? psc * HS : psc; }
    private void hudBegin(Canvas c) {
        c.save();
        if (port) { c.translate(0, safeT); c.scale(psc * HS, psc * HS); }
        else { c.translate(pox, poy); c.scale(psc, psc); }
    }

    private void drawPlay(Canvas c, float dt) {
        if (jetMode) { drawJetPlay(c, dt); return; }
        Game g = game;
        if (g.mirror) {
            // celular convidado: o estado chega do anfitrião
            byte[] m = net.takeSnap();
            if (m != null) { Snap.read(g, m, noVoice); g.adopt(1); }
            if (g.stage == null || g.ps[0].p == null) {
                designBegin(c);
                fill(c, 0xFF000000);
                Draw.text(c, "Sincronizando com o anfitrião...", 400, 225, 20, 0xFFFFFFFF, Paint.Align.CENTER);
                c.restore();
                return;
            }
            Snap.smooth(g, dt);
            pingT += dt; if (pingT > 1f) { pingT = 0; net.ping(); }
            if (screen == SC_PLAY || screen == SC_PAUSE) {
                if (g.result == 2) { onOver(); }
                else if (g.result == 1) onWin();
            } else if ((screen == SC_OVER || screen == SC_WIN) && g.result == 0) {
                screen = SC_PLAY; screenT = 0; resetTouch(); playStageMusic(stageSel);
            }
            if (screen == SC_PLAY && (Math.abs(curJx - sentJx) > 0.03f || Math.abs(curJy - sentJy) > 0.03f || ((curJx == 0 && curJy == 0) && (sentJx != 0 || sentJy != 0)))) {
                sentJx = curJx; sentJy = curJy; net.send(Snap.msgInput(Snap.I_MOVE, curJx, curJy));
            }
        } else if (screen == SC_PLAY) {
            g.update(dt);
            if (g.result == 2) { onOver(); }
            else if (g.result == 1) onWin();
        } else {
            // animação leve de efeitos mesmo em overlays
            if (screen == SC_WIN || screen == SC_OVER) g.update(0);
        }
        worldBegin(c);
        if (g.shake > 0 && screen == SC_PLAY) c.translate((rnd.nextFloat() - 0.5f) * g.shake, (rnd.nextFloat() - 0.5f) * g.shake);
        if (coop && !g.mirror && net.connected()) {
            snapT += dt;
            if (snapT >= 1f / net.rate) { snapT = 0; net.sendSnap(Snap.write(g, relay)); }
        }
        R3.world(c, g, kindLooks, heroLooks, heroTorn, Draw.q == 0);
        drawOverlays(c);
        drawFx(c, g.fxs, g.camX);
        Scene.post(c, g.theme());
        drawPops(c, g.pops);
        c.restore();
        if (g.blurT > 0) {
            worldBegin(c);
            Draw.rect(c, ((int) (Math.min(1f, g.blurT) * 150) << 24) | 0xFFFFFF, 0, 0, pvw, pvh);
            for (int i = 0; i < 12; i++) Draw.circle(c, 0x66FFFFFF, (i * 97 + g.time * 40) % pvw, (i * 53) % pvh, 18 + (i % 4) * 8);
            c.restore();
        }
        drawBossIntro(c, g, dt);
        drawHud(c);
        if (g.np == 2) drawPartnerHud(c, g);
        drawEndOverlays(c, g.score, g.p.hp, g.p.maxHp);
    }

    private void drawEndOverlays(Canvas c, int scoreV, float hpV, float maxHpV) {
        if (screen == SC_PLAY) return;
        designBegin(c);
        drawEndOverlays0(c, scoreV, hpV, maxHpV);
        c.restore();
    }

    private void drawEndOverlays0(Canvas c, int scoreV, float hpV, float maxHpV) {
        float bl = port ? 190 : 280, br = 800 - bl; // em pé os botões são mais largos
        if (screen == SC_PAUSE) {
            fill(c, 0xAA000000);
            title(c, "PAUSADO", 110);
            addBtn(c, B_RESUME, bl, 140, br, 196, "CONTINUAR", true, 0xFF1B8F3A);
            addBtn(c, B_RESTART, bl, 208, br, 264, "REINICIAR FASE", !guestMode(), 0xFF1D3E9A);
            addBtn(c, B_MENU, bl, 276, br, 332, "MENU PRINCIPAL", true, 0xFFB35C00);
        } else if (screen == SC_OVER) {
            fill(c, 0xBB200000);
            boolean ar = !jetMode && game.arena();
            Draw.text(c, ar ? "FIM DA ARENA" : "GAME OVER", 400, 100, 54, 0xFFFF5252, Paint.Align.CENTER);
            Draw.text(c, ar ? "Você chegou à onda " + game.wave() + " e derrotou " + game.kills : "CORONEL HELENÃO (rádio): “Levanta, recruta!”", 400, 145, 20, 0xFFFFFFFF, Paint.Align.CENTER);
            Draw.text(c, "Pontuação: " + scoreV + (ar ? "   •   Recorde: " + arenaBest + " (onda " + arenaWave + ")" : ""), 400, 178, 18, 0xFFFFD400, Paint.Align.CENTER);
            if (ar && !unlockMsg.isEmpty()) Draw.text(c, unlockMsg, 400, 208, 22, 0xFF76FF03, Paint.Align.CENTER);
            addBtn(c, B_CONTINUE, bl, 225, br, 285, guestMode() ? "Aguardando o anfitrião..." : ar ? "TENTAR DE NOVO" : "CONTINUAR", !guestMode(), 0xFF1B8F3A);
            addBtn(c, B_MENU, bl, 300, br, 350, "MENU PRINCIPAL", true, 0xFFB35C00);
        } else if (screen == SC_WIN) {
            fill(c, 0xBB001A00);
            int gd = Math.max(1, winGrade);
            Draw.text(c, "MISSÃO CUMPRIDA!", 400, 62, 42, 0xFFFFD400, Paint.Align.CENTER);
            Draw.text(c, Data.stage(stageSel).title, 400, 88, 16, 0xFFFFFFFF, Paint.Align.CENTER);
            rrect(c, 0xCC0B1410, 130, 102, 670, 250, 14);
            // linhas de estatística que entram uma a uma e, no fim, o carimbo da nota
            String[] a = jetMode ? new String[]{"Pontuação", "Vida restante", "Baleias"} : new String[]{"Pontuação", "Tempo", "Dano sofrido", "Maior combo", "Derrotados", "Aparos"};
            String[] v = jetMode ? new String[]{"" + scoreV, (int) hpV + " / " + (int) maxHpV, "" + jet.kills}
                    : new String[]{"" + scoreV, String.format("%d:%02d", (int) game.stageT / 60, (int) game.stageT % 60), "" + (int) game.dmgTaken, "" + game.maxCombo, "" + game.kills, "" + game.parries};
            for (int i = 0; i < a.length; i++) if (screenT > 0.25f + i * 0.13f) {
                Draw.text(c, a[i], 155, 128 + i * 22, 16, 0xFFB0BEC5, Paint.Align.LEFT); Draw.text(c, v[i], 440, 128 + i * 22, 17, 0xFFFFFFFF, Paint.Align.RIGHT);
            }
            float gt = screenT - 1.15f;
            if (gt > 0) {
                float k = gt < 0.18f ? 2.6f - gt / 0.18f * 1.6f : 1f;
                Draw.ring(c, GRC[gd], 560, 170, 56 * k, 6); Draw.circle(c, 0x40000000 | (GRC[gd] & 0xFFFFFF), 560, 170, 50 * k);
                Draw.text(c, GR[gd], 560, 170 + 27 * k, 76 * k, GRC[gd], Paint.Align.CENTER);
                Draw.text(c, newBest ? "NOVA MELHOR NOTA" : "NOTA", 560, 243, 11, 0xFFFFFFFF, Paint.Align.CENTER);
            }
            if (!unlockMsg.isEmpty()) Draw.text(c, unlockMsg, 400, port ? 418 : 412, 18, 0xFF76FF03, Paint.Align.CENTER);
            boolean more = nextStage() >= 0;
            if (guestMode()) addBtn(c, B_NEXT, bl, 262, br, 322, "Aguardando o anfitrião...", false, 0xFF1B8F3A);
            else if (more) addBtn(c, B_NEXT, bl, 262, br, 322, "PRÓXIMA MISSÃO ▶", true, 0xFF1B8F3A);
            else addBtn(c, B_NEXT, bl, 262, br, 322, "VER CRÉDITOS ▶", true, 0xFF1B8F3A);
            addBtn(c, B_MENU, bl, 336, br, 386, "MENU PRINCIPAL", true, 0xFFB35C00);
        }
    }

    private int winGrade = 1;
    private boolean newBest;

    private void onWin() {
        screen = SC_WIN; screenT = 0; resetTouch();
        unlockMsg = "";
        int before = cleared;
        winGrade = stageGrade(); newBest = false;
        if (stageSel < best.length) { newBest = winGrade > best[stageSel]; if (newBest) best[stageSel] = winGrade; }
        if (stageSel != Data.ARENA) cleared = Math.max(cleared, stageSel + 1);
        if (cleared > before && cleared >= 1 && cleared <= 3) unlockMsg = "Desbloqueado: " + Data.HERO_NAME[cleared] + "!";
        savePrefs();
        sfx.music(2);
        sfx.voice("Um forte abraço!");
    }

    // ---------------------------------------------------------------- fase do jet-ski
    private void drawJetPlay(Canvas c, float dt) {
        Jet j = jet;
        if (j.mirror) {
            byte[] m = net.takeSnap();
            if (m != null) { Snap.readJet(j, m, noVoice); }
            if (j.ps[0].maxHp == 0 || j.ps[1].maxHp == 0) {
                designBegin(c);
                fill(c, 0xFF000000);
                Draw.text(c, "Sincronizando com o anfitrião...", 400, 225, 20, 0xFFFFFFFF, Paint.Align.CENTER);
                c.restore();
                return;
            }
            j.smooth(dt);
            pingT += dt; if (pingT > 1f) { pingT = 0; net.ping(); }
            if (screen == SC_PLAY || screen == SC_PAUSE) {
                if (j.result == 2) { onOver(); }
                else if (j.result == 1) onWin();
            } else if ((screen == SC_OVER || screen == SC_WIN) && j.result == 0) {
                screen = SC_PLAY; screenT = 0; resetTouch(); playStageMusic(stageSel);
            }
            if (screen == SC_PLAY && (Math.abs(curJx - sentJx) > 0.03f || Math.abs(curJy - sentJy) > 0.03f || ((curJx == 0 && curJy == 0) && (sentJx != 0 || sentJy != 0)))) {
                sentJx = curJx; sentJy = curJy; net.send(Snap.msgInput(Snap.I_MOVE, curJx, curJy));
            }
        } else if (screen == SC_PLAY) {
            j.update(dt);
            if (j.result == 2) { onOver(); }
            else if (j.result == 1) onWin();
        } else if (screen == SC_WIN || screen == SC_OVER) j.update(0);
        j.sync();
        if (coop && !j.mirror && net.connected()) {
            snapT += dt;
            if (snapT >= 1f / net.rate) { snapT = 0; net.sendSnap(Snap.writeJet(j, relay)); }
        }
        worldBegin(c);
        if (j.shake > 0 && screen == SC_PLAY) c.translate((rnd.nextFloat() - 0.5f) * j.shake, (rnd.nextFloat() - 0.5f) * j.shake);
        R3.jetWorld(c, j, heroLooks, Draw.q == 0);
        for (Jet.Whale w : j.whales) {
            if (w.dying || w.x < j.camX - 100 || w.x > j.camX + Game.W + 100) continue;
            R3.proj(w.x, 70 * w.size + w.h, R3.zOf(w.y));
            float sx = R3.px, sy = R3.py;
            Draw.text(c, w.type == 0 ? "Baleia Dino" : "Baleia Gilmar", sx, sy - 6, 12, 0xFFFFFFFF, Paint.Align.CENTER);
            Draw.rect(c, 0xAA000000, sx - 24, sy, sx + 24, sy + 4);
            Draw.rect(c, 0xFFE53935, sx - 24, sy, sx - 24 + 48 * Math.max(0, w.hp) / w.maxHp, sy + 4);
        }
        drawFx(c, j.fxs, j.camX);
        Scene.post(c, Data.TH_PAULISTA);
        drawPops(c, j.pops);
        c.restore();
        drawJetHud(c);
        if (j.np == 2) drawJetPartner(c, j);
        drawEndOverlays(c, j.score, j.ps[j.local].hp, j.ps[j.local].maxHp);
    }

    private void drawJetPartner(Canvas c, Jet j) {
        Jet.JS q = j.ps[1 - j.local];
        int oi = 1 - j.local;
        hudBegin(c); c.translate(hudSh() - safeR / hudU(), 0);
        Draw.rect(c, 0x99000000, 560, 56, 792, 92);
        c.save(); c.clipRect(562, 58, 592, 90);
        Draw.noShadow = true;
        R3.portrait(c, heroLooks[q.hero], 577, 76, 0.62f);
        Draw.noShadow = false;
        c.restore();
        Draw.text(c, (oi == 0 ? "1P " : "2P ") + Data.HERO_NAME[q.hero] + (q.hp <= 0 ? " (caído)" : ""), 598, 68, 11, oi == 0 ? 0xFF76FF03 : 0xFF40C4FF, Paint.Align.LEFT);
        float f = Math.max(0f, q.hp / q.maxHp);
        Draw.rect(c, 0xFF000000, 597, 72, 789, 82);
        Draw.rect(c, f > 0.3f ? 0xFF2E9B3A : 0xFFE53935, 598, 73, 598 + 190 * f, 81);
        Draw.text(c, (net.isWifi() ? "Wi-Fi" : "Bluetooth") + (net.rtt >= 0 && net.rtt < 5000 ? " " + net.rtt + " ms" : ""), 790, 102, 10, 0xFFBBBBBB, Paint.Align.RIGHT);
        Draw.rect(c, 0xFF000000, 597, 84, 789, 89);
        Draw.rect(c, 0xFFC9A400, 598, 85, 598 + 190 * Math.min(1f, q.meter / 100f), 88);
        c.restore();
    }

    private void drawJetHud(Canvas c) {
        Jet j = jet;
        j.adopt(j.local);
        float sh = hudSh(), lm = safeL / hudU(), rm = safeR / hudU();
        hudBegin(c);
        c.save(); c.translate(lm, 0);
        heroPanel(c, heroLooks[j.hero], Data.HERO_NAME[j.hero] + " (jet-ski)", j.hp / j.maxHp, j.meter, j.meter >= 50 ? "D: PATRIOTAS!" : "PATRIOTISMO", j.time);
        if (j.combo >= 2) Draw.text(c, "COMBO x" + j.combo, 74, 82, 14, 0xFFFFD400, Paint.Align.LEFT);
        c.restore();
        c.save(); c.translate(sh - rm, 0);
        Draw.text(c, String.format("%07d", j.score), 730, 30, 22, 0xFFFFFFFF, Paint.Align.RIGHT);
        Draw.text(c, "Baleias: " + j.kills, 730, 48, 12, 0xFFDDDDDD, Paint.Align.RIGHT);
        rrect(c, 0x99101820, 744, 8, 792, 50, 10);
        rrect(c, 0xFFFFFFFF, 758, 19, 764, 39, 2);
        rrect(c, 0xFFFFFFFF, 772, 19, 778, 39, 2);
        c.restore();
        c.save(); c.translate(sh / 2f, 0);
        // progresso da travessia
        Draw.rect(c, 0xAA000000, 290, 10, 610, 24);
        Draw.rect(c, 0xFF1B8F3A, 292, 12, 292 + 316 * j.progress(), 22);
        Draw.circle(c, 0xFFFFD400, 292 + 316 * j.progress(), 17, 7);
        Draw.text(c, "TRAVESSIA DO LAGO", 450, 40, 12, 0xFFFFFFFF, Paint.Align.CENTER);
        Draw.text(c, "CAIS", 610, 40, 11, 0xFFFFD400, Paint.Align.RIGHT);
        if (j.specialT > 0) Draw.text(c, "PATRIOTAS DE JET-SKI!", 400, 70, 20, 0xFFFFE082, Paint.Align.CENTER);
        if (j.time < 6f) Draw.text(c, "A bater de frente • B pula • C turbo • D chama os patriotas", 400, port ? 100 : 436, 13, 0xFFFFFFFF, Paint.Align.CENTER);
        c.restore();
        c.restore();
    }

    // entrada: despacha para o modo de jogo atual
    private void inPress(int b) { if (jetMode && jet.mirror) net.send(Snap.msgInput(Snap.I_PRESS, b, 0)); else if (jetMode) jet.press(b); else if (game.mirror) net.send(Snap.msgInput(Snap.I_PRESS, b, 0)); else game.press(b); }
    private void inRelease(int b) { if (jetMode && jet.mirror) net.send(Snap.msgInput(Snap.I_RELEASE, b, 0)); else if (jetMode) jet.release(b); else if (game.mirror) net.send(Snap.msgInput(Snap.I_RELEASE, b, 0)); else game.release(b); }
    private void inMove(float x, float y) { if (jetMode && jet.mirror) { curJx = x; curJy = y; } else if (jetMode) jet.setMove(x, y); else if (game.mirror) { curJx = x; curJy = y; } else game.setMove(x, y); }


    /** Marcadores 2D sobre o mundo 3D: avisos de ataque, barras de vida e auras. */
    private void drawOverlays(Canvas c) {
        Game g = game;
        for (int pi = 0; pi < g.np; pi++) {
            g.use(pi);
            Ent o = g.p;
            float pz = R3.zOf(o.y);
            if (g.penT > 0) R3.ringFx(c, o.x, o.h + 2, pz, 46 + (float) Math.sin(g.time * 12) * 3, 0xAA40C4FF, 4);
            if (g.powT > 0) R3.ringFx(c, o.x, o.h + 2, pz, 36 + (float) Math.sin(g.time * 18) * 4, 0xCC80D8FF, 5);
            if (g.charged) R3.ringFx(c, o.x, o.h + 2, pz, 40 + (float) Math.sin(g.time * 20) * 6, 0xCCFFD400, 5);
            if (g.np == 2 && o.st != Game.S_DEAD) {
                R3.proj(o.x, o.h + 112 * R3.BIG, pz);
                boolean me = pi == g.local;
                Draw.text(c, (pi == 0 ? "1P" : "2P") + (me ? " ▼" : ""), R3.px, R3.py - 2, 14, pi == 0 ? 0xFF76FF03 : 0xFF40C4FF, Paint.Align.CENTER);
            }
        }
        g.use(g.local);
        for (int i = 0; i < g.ents.size(); i++) {
            Ent e = g.ents.get(i);
            if (e.type != Ent.ENEMY || !e.alive) continue;
            Data.Kind k = Data.KINDS[e.kind];
            R3.proj(e.x, e.h + 100 * k.scale * R3.BIG, R3.zOf(e.y));
            float sx = R3.px, sy = R3.py;
            if (e.st == Game.S_WIND) Draw.text(c, "!", sx, sy - 4, 24, 0xFFFF5252, Paint.Align.CENTER);
            if (e.confT > 0) Draw.text(c, "? ? ?", sx, sy - 4, 16, 0xFF66BB6A, Paint.Align.CENTER);
            if (e.elite && !e.dying) Draw.text(c, "★ ELITE", sx, sy, 10, 0xFFFFD400, Paint.Align.CENTER);
            if (!k.boss && e.hp < e.maxHp && !e.dying) {
                float bw = 36;
                Draw.rect(c, 0xAA000000, sx - bw / 2, sy + 2, sx + bw / 2, sy + 6);
                Draw.rect(c, 0xFFE53935, sx - bw / 2, sy + 2, sx - bw / 2 + bw * Math.max(0, e.hp) / e.maxHp, sy + 6);
            }
        }
    }

    private void drawPops(Canvas c, ArrayList<Game.Pop> pops) {
        for (Game.Pop q : pops) {
            float a = Math.max(0f, Math.min(1f, (q.life - q.t) / 0.35f));
            float row = Math.max(Game.Y0, Math.min(Game.Y1, q.y + 95));
            R3.proj(q.x, (row - q.y) * 1.25f, R3.zOf(row));
            float tx = Math.max(60, Math.min(R3.vw - 60, R3.px));
            Draw.text(c, q.s, tx, Math.max(20, R3.py), 15, ((int) (a * 255) << 24) | (q.color & 0xFFFFFF), Paint.Align.CENTER);
        }
    }

    private void drawFx(Canvas c, ArrayList<Game.Fx> list, float camX) {
        for (Game.Fx f : list) {
            float k = Math.min(1f, f.t / f.life);
            int a = (int) ((1f - k) * 255);
            int col = (a << 24) | (f.color & 0xFFFFFF);
            float fz = R3.zOf(f.y);
            R3.proj(f.x, f.h * R3.BIG, fz);
            float sx = R3.px, sy = R3.py;
            switch (f.kind) {
                case Game.FX_RING:
                    R3.ringFx(c, f.x, 2, fz, f.r * k, col, 6 * (1f - k) + 2);
                    if (Draw.q >= 1) R3.ringFx(c, f.x, 2, fz, f.r * k * 0.7f, (a / 2 << 24) | (f.color & 0xFFFFFF), 3);
                    break;
                case Game.FX_SPARK: {
                    float r = f.r * (0.4f + k);
                    for (int i = 0; i < 6; i++) {
                        float ang = i * 1.047f + f.x;
                        Draw.line(c, col, sx + (float) Math.cos(ang) * r * 0.4f, sy + (float) Math.sin(ang) * r * 0.4f, sx + (float) Math.cos(ang) * r, sy + (float) Math.sin(ang) * r, 3);
                    }
                    break;
                }
                case Game.FX_LINE: {
                    R3.proj(f.x2, 40, R3.zOf(f.y2));
                    Draw.line(c, col, sx, sy, R3.px, R3.py, 4);
                    break;
                }
                case Game.FX_DUST: { // poeira discreta: baforadas esfumadas que sobem e se desfazem
                    float r = f.r * (0.6f + k * 1.5f);
                    int da = (int) ((1f - k) * (1f - k) * 120);
                    Draw.puff(c, (da << 24) | (f.color & 0xFFFFFF), sx, sy - 7 * k, r);
                    Draw.puff(c, ((da * 2 / 3) << 24) | (f.color & 0xFFFFFF), sx - r * 0.7f, sy - 3 * k, r * 0.7f);
                    break;
                }
                case Game.FX_BOOM: {
                    Draw.puff(c, ((int) ((1f - k) * 150) << 24) | 0x8A8078, sx, sy - 14 * k, f.r * (0.5f + k * 1.2f));
                    Draw.puff(c, ((int) ((1f - k) * 110) << 24) | 0xB8AFA6, sx + f.r * 0.5f * k, sy - 22 * k, f.r * (0.3f + k * 0.9f));
                    for (int i = 0; i < 7; i++) {
                        float ang = i * 0.9f;
                        Draw.circle(c, col, sx + (float) Math.cos(ang) * f.r * k * 1.2f, sy + (float) Math.sin(ang) * f.r * k - 20 * k + 30 * k * k, 5 * (1f - k) + 1);
                    }
                    break;
                }
                case Game.FX_NUM: { // número do dano: salta e some
                    float up = (1f - (1f - k) * (1f - k)) * 26, sz = Math.min(26, 11 + f.r * 0.45f) * (k < 0.15f ? 1.35f : 1f);
                    Draw.text(c, String.valueOf(Math.max(1, Math.round(f.r))), sx, sy - up, sz, ((int) (Math.min(1f, (1f - k) * 2.5f) * 255) << 24) | (f.color & 0xFFFFFF), Paint.Align.CENTER);
                    break;
                }
                case Game.FX_HIT: { // estouro do impacto: estrela + clarão
                    float r = f.r * (0.55f + 0.6f * k), rot = f.x * 0.7f;
                    if (Draw.q >= 1) Draw.puff(c, (a * 2 / 3 << 24) | (f.color & 0xFFFFFF), sx, sy, r * 1.7f);
                    star(c, col, sx, sy, r, r * 0.34f * (1f - k), 8, rot); star(c, (a << 24) | 0xFFFFFF, sx, sy, r * 0.6f, r * 0.25f * (1f - k), 8, rot + 0.3f);
                    for (int i = 0; i < 5; i++) { float an = rot + i * 1.31f, d = r * (0.8f + k * 1.3f); Draw.line(c, col, sx + (float) Math.cos(an) * d, sy + (float) Math.sin(an) * d, sx + (float) Math.cos(an) * d * 1.25f, sy + (float) Math.sin(an) * d * 1.25f, 2.4f); }
                    break;
                }
                case Game.FX_SLASH: { // rastro do chute/gancho
                    R3.proj(f.x + f.x2 * 30, f.h * R3.BIG, fz);
                    float base = (float) Math.atan2(R3.py - sy, R3.px - sx), turn = f.x2 >= 0 ? 1 : -1, r = f.r;
                    float a0 = f.y2 > 0 ? 1.5f : 1.1f, a1 = f.y2 > 0 ? -1.9f : -0.9f, h1 = a0 + (a1 - a0) * Math.min(1f, k * 2.2f), h0 = a0 + (a1 - a0) * Math.max(0f, k * 1.6f - 0.6f);
                    float[] pts = new float[28];
                    for (int i = 0; i < 7; i++) {
                        float u = i / 6f, an = base + turn * (h0 + (h1 - h0) * u), th = r * 0.42f * u;
                        pts[i * 2] = sx + (float) Math.cos(an) * r; pts[i * 2 + 1] = sy + (float) Math.sin(an) * r;
                        pts[(13 - i) * 2] = sx + (float) Math.cos(an) * (r - th); pts[(13 - i) * 2 + 1] = sy + (float) Math.sin(an) * (r - th);
                    }
                    Draw.poly(c, (a * 3 / 4 << 24) | (f.color & 0xFFFFFF), pts);
                    break;
                }
                case Game.FX_FIRE: { // explosão do botijão
                    for (int i = 0; i < 9; i++) {
                        float an = i * 0.7f + f.x, d = f.r * (0.2f + 0.75f * (float) Math.sqrt(k)) * (0.6f + (i % 3) * 0.25f), rr = f.r * (0.45f + 0.35f * k) * (1f - (i % 2) * 0.25f);
                        int cc = k < 0.25f ? 0xFFF3B0 : k < 0.5f ? 0xFF9A20 : k < 0.7f ? 0xC0401A : 0x4A4440;
                        Draw.puff(c, ((int) (a * 0.85f) << 24) | cc, sx + (float) Math.cos(an) * d, sy + (float) Math.sin(an) * d * 0.7f - 46 * k, rr);
                    }
                    if (k < 0.2f) Draw.circle(c, ((int) (255 * (1 - k * 5)) << 24) | 0xFFFFFF, sx, sy, f.r * 0.9f);
                    for (int i = 0; i < 10; i++) { float an = i * 0.63f + 0.2f, d = f.r * 2f * k; Draw.circle(c, (a << 24) | 0xFFC14D, sx + (float) Math.cos(an) * d, sy + (float) Math.sin(an) * d * 0.8f - 60 * k + 110 * k * k, 3.4f * (1f - k) + 0.6f); }
                    break;
                }
                default: break;
            }
        }
    }

    private static void star(Canvas c, int col, float x, float y, float r, float in, int n, float rot) {
        float[] p = new float[n * 4];
        for (int i = 0; i < n * 2; i++) { float an = rot + (float) Math.PI * i / n, d = (i & 1) == 0 ? r * ((i & 2) == 0 ? 1f : 0.7f) : in; p[i * 2] = x + (float) Math.cos(an) * d; p[i * 2 + 1] = y + (float) Math.sin(an) * d; }
        Draw.poly(c, col, p);
    }

    // ---------------------------------------------------------------- HUD
    private float hpTr = 1f, bossTr = 1f, bossT, rankPop;
    private Ent bossTrOf, bossSeen;
    private int comboShown;
    private final int[] best = new int[16];
    private int arenaBest, arenaWave;
    private static final String[] GR = {"–", "C", "B", "A", "S"};
    private static final int[] GRC = {0xFF9E9E9E, 0xFFB0BEC5, 0xFF64B5F6, 0xFF81C784, 0xFFFFD400};

    private static void rrect(Canvas c, int col, float l, float t, float r, float b, float rad) {
        if (r <= l) return;
        Draw.P.setStyle(Paint.Style.FILL); Draw.P.setColor(col); c.drawRoundRect(l, t, r, b, rad, rad, Draw.P);
    }

    /** painel do herói: retrato, vida (com rastro do dano) e Patriotismo em duas cargas. */
    private void heroPanel(Canvas c, Draw.Look lk, String name, float hp, float meter, String lab, float time) {
        hp = Math.max(0f, Math.min(1f, hp));
        if (hpTr < hp) hpTr = hp; else hpTr += (hp - hpTr) * 0.05f;
        rrect(c, 0x8A0B0F14, 4, 4, 324, 70, 12);
        rrect(c, 0xFFFFD400, 7, 7, 67, 67, 10); rrect(c, 0xFF2C5E3F, 9.5f, 9.5f, 64.5f, 64.5f, 8);
        c.save(); c.clipRect(10, 10, 64, 64);
        Draw.circle(c, 0x30FFFFFF, 37, 40, 24);
        Draw.noShadow = true;
        R3.portrait(c, lk, 37, 38, 1.05f);
        Draw.noShadow = false;
        c.restore();
        Draw.text(c, name, 75, 21, 13, 0xFFFFFFFF, Paint.Align.LEFT);
        rrect(c, 0xFF05080B, 73, 26, 281, 43, 6);
        rrect(c, 0xFFFF8A65, 76, 29, 76 + 202 * hpTr, 40, 4);
        int hc = hp > 0.55f ? 0xFF35B34A : hp > 0.28f ? 0xFFF9A825 : ((int) (time * 6) & 1) == 0 ? 0xFFFF1744 : 0xFFB71C1C;
        if (hp > 0.015f) { rrect(c, hc, 76, 29, 76 + 202 * hp, 40, 4); rrect(c, 0x45FFFFFF, 78, 30, 74 + 202 * hp, 33.5f, 2); }
        for (int i = 0; i < 2; i++) {
            float x0 = 73 + i * 83, f = Math.max(0f, Math.min(1f, (meter - i * 50) / 50f));
            rrect(c, 0xFF05080B, x0, 48, x0 + 80, 60, 5);
            if (f > 0.03f) { int mc = f >= 1f ? (((int) (time * 6) & 1) == 0 ? 0xFFFFEE58 : 0xFFFFB300) : 0xFFB08A10; rrect(c, mc, x0 + 2.5f, 50.5f, x0 + 2.5f + 75 * f, 57.5f, 3); }
        }
        Draw.text(c, lab, 242, 58, 10, meter >= 50 ? 0xFFFFEE58 : 0xFFCFD8DC, Paint.Align.LEFT);
    }

    private static final int[] CR_N = {5, 10, 18, 28, 40};
    private static final String[] CR_S = {"BOM!", "BRABO!", "ARRETADO!", "MITO!", "LENDÁRIO!"};
    private static final int[] CR_C = {0xFFB3E5FC, 0xFF80D8FF, 0xFFFFD54F, 0xFFFF9100, 0xFFFF1744};

    /** contador de combo com nota de estilo, à direita. */
    private void drawCombo(Canvas c, Game g) {
        if (g.combo != comboShown) { if (g.combo > comboShown) rankPop = 0.18f; comboShown = g.combo; }
        if (rankPop > 0) rankPop -= 0.016f;
        if (g.combo < 2) return;
        int r = -1; for (int i = 0; i < CR_N.length; i++) if (g.combo >= CR_N[i]) r = i;
        float y = g.np == 2 ? 140 : 104, k = 1f + Math.max(0, rankPop) * 1.8f;
        int col = r < 0 ? 0xFFFFFFFF : CR_C[r];
        Draw.text(c, String.valueOf(g.combo), 734, y, 40 * k, col, Paint.Align.RIGHT);
        Draw.text(c, "GOLPES", 786, y - 2, 11, 0xFFFFFFFF, Paint.Align.RIGHT);
        if (r >= 0) Draw.text(c, CR_S[r], 786, y + 21, 18, col, Paint.Align.RIGHT);
        rrect(c, 0x88000000, 690, y + 27, 786, y + 31, 2); rrect(c, col, 690, y + 27, 690 + 96 * Math.max(0, Math.min(1f, g.comboTimer / 1.8f)), y + 31, 2);
    }

    /** entrada do chefe: tarjas de cinema e o nome atravessando a tela. */
    private void drawBossIntro(Canvas c, Game g, float dt) {
        if (g.bossRef != bossSeen) { bossSeen = g.bossRef; if (bossSeen != null) bossT = 2.3f; }
        if (bossT <= 0 || bossSeen == null) return;
        if (screen == SC_PLAY) bossT -= dt;
        float k = Math.min(1f, Math.min((2.3f - bossT) / 0.25f, Math.max(0, bossT) / 0.3f)), w = pvw, h = pvh, my = h * (port ? 0.42f : 0.5f), bar = h * 0.07f * k;
        worldBegin(c);
        if (!port) { Draw.rect(c, 0xFF000000, 0, 0, w, bar); }
        Draw.rect(c, 0xFF000000, 0, h - bar, w, h);
        float hh = 34 * k;
        Draw.poly(c, 0xD0B71C1C, 0, my - hh, w, my - hh - 14, w, my + hh - 14, 0, my + hh);
        Draw.poly(c, 0xFFFFD400, 0, my - hh - 4, w, my - hh - 18, w, my - hh - 14, 0, my - hh);
        Draw.poly(c, 0xFFFFD400, 0, my + hh, w, my + hh - 14, w, my + hh - 10, 0, my + hh + 4);
        if (k > 0.4f) {
            float sl = (bossT - 1.15f) * 26, sz = port ? 25 : 38;
            String nm = Data.KINDS[bossSeen.kind].name.toUpperCase(); Draw.P.setTextSize(sz); while (sz > 14 && Draw.P.measureText(nm) > w - 60) { sz--; Draw.P.setTextSize(sz); }
            Draw.text(c, "CHEFÃO", w / 2 - sl, my - 18, 13, 0xFFFFE082, Paint.Align.CENTER);
            Draw.text(c, nm, w / 2 + sl, my + sz * 0.42f, sz, 0xFFFFFFFF, Paint.Align.CENTER);
        }
        c.restore();
    }

    /** fim de jogo: na arena, guarda o recorde. */
    private void onOver() {
        screen = SC_OVER; screenT = 0; resetTouch(); sfx.music(0); unlockMsg = "";
        if (!jetMode && game.arena()) {
            if (game.score > arenaBest || game.wave() > arenaWave) unlockMsg = "NOVO RECORDE!";
            arenaBest = Math.max(arenaBest, game.score); arenaWave = Math.max(arenaWave, game.wave()); savePrefs();
        }
    }

    private int stageGrade() {
        if (!jetMode) return game.grade();
        float f = jet.ps[jet.local].hp / Math.max(1f, jet.ps[jet.local].maxHp);
        return f > 0.8f ? 4 : f > 0.55f ? 3 : f > 0.3f ? 2 : 1;
    }

    private void drawHud(Canvas c) {
        Game g = game;
        float sh = hudSh(), lm = safeL / hudU(), rm = safeR / hudU();
        hudBegin(c);
        c.save(); c.translate(lm, 0);
        Draw.Look lk = (g.hero == 0 && g.stageIdx == Data.STAGES.size() - 1) ? heroTorn : heroLooks[g.hero];
        heroPanel(c, lk, Data.HERO_NAME[g.hero], g.p.hp / g.p.maxHp, g.meter, g.meter >= 99.5f ? "D: MÁXIMO!" : g.meter >= 50 ? "D: ESPECIAL!" : "PATRIOTISMO", g.time);
        float yy = 80;
        if (g.weapon >= 0) { Draw.text(c, Data.ITEM_NAME[g.weapon] + " x" + g.wUses, 74, yy, 11, 0xFFFFFFFF, Paint.Align.LEFT); yy += 13; }
        if (g.coffeeT > 0) { Draw.text(c, "Café " + (int) g.coffeeT + "s", 74, yy, 11, 0xFFFFD27F, Paint.Align.LEFT); yy += 13; }
        if (g.penT > 0) { Draw.text(c, "Invencível " + (int) g.penT + "s", 74, yy, 11, 0xFF40C4FF, Paint.Align.LEFT); yy += 13; }
        if (g.cloroImmune) { Draw.text(c, "Imune ao álcool", 74, yy, 11, 0xFFFFFFFF, Paint.Align.LEFT); yy += 13; }
        if (g.slowT > 0) { Draw.text(c, "LENTO", 74, yy, 11, 0xFFFFA000, Paint.Align.LEFT); yy += 13; }
        if (g.rootT > 0) { Draw.text(c, "PRESO!", 74, yy, 11, 0xFFFFEB3B, Paint.Align.LEFT); }
        c.restore();
        // pontuação e pausa
        c.save(); c.translate(sh - rm, 0);
        Draw.text(c, String.format("%07d", g.score), 730, 30, 22, 0xFFFFFFFF, Paint.Align.RIGHT);
        Draw.text(c, g.arena() ? "ONDA " + g.wave() + (arenaWave > 0 ? "  •  recorde " + arenaWave : "") : "Fase " + Data.stage(stageSel).id, 730, 48, 12, 0xFFDDDDDD, Paint.Align.RIGHT);
        rrect(c, 0x99101820, 744, 8, 792, 50, 10);
        rrect(c, 0xFFFFFFFF, 758, 19, 764, 39, 2);
        rrect(c, 0xFFFFFFFF, 772, 19, 778, 39, 2);
        drawCombo(c, g);
        if (g.goT > 0 && ((int) (g.time * 3) & 1) == 0) {
            Draw.text(c, "VÁ ▶", 735, 230, 30, 0xFFFFD400, Paint.Align.CENTER);
        }
        c.restore();
        c.save(); c.translate(sh / 2f, 0);
        // chefe
        Ent b = g.bossRef;
        if (b != null && b.alive) {
            float f = Math.max(0f, b.hp / b.maxHp);
            if (bossTr < f || bossTrOf != b) { bossTr = f; bossTrOf = b; } else bossTr += (f - bossTr) * 0.04f;
            rrect(c, 0xDD0B0F14, 294, 7, 606, 27, 7);
            rrect(c, 0xFFFFE0B2, 298, 11, 298 + 304 * bossTr, 23, 4);
            if (f > 0.01f) { int bc = b.rage ? (((int) (g.time * 8) & 1) == 0 ? 0xFFFF1744 : 0xFFFF6D00) : 0xFFD32F2F; rrect(c, bc, 298, 11, 298 + 304 * f, 23, 4); rrect(c, 0x40FFFFFF, 300, 12, 296 + 304 * f, 16, 2); }
            if (b.shield > 0) rrect(c, 0xFF80DEEA, 298, 23, 298 + 304 * Math.min(1f, b.shield / 45f), 27, 2);
            Draw.text(c, Data.KINDS[b.kind].name.toUpperCase() + (b.rage ? "  —  EM FÚRIA" : ""), 450, 42, 13, b.rage ? 0xFFFF8A80 : 0xFFFFFFFF, Paint.Align.CENTER);
        }
        for (Ent x : g.ents) {
            if (x.type == Ent.ENEMY && x.alive && x.kind == Data.K_XANXA) {
                float f = Math.max(0f, x.hp / x.maxHp);
                Draw.rect(c, 0xFF000000, 298, 44, 602, 58);
                Draw.rect(c, 0xFF8D6E63, 300, 46, 300 + 300 * f, 56);
                Draw.text(c, "XANXA", 450, 70, 12, 0xFFFFFFFF, Paint.Align.CENTER);
                break;
            }
        }
        // rádio
        if (g.radioT > 0 && g.radio != null && !g.radio.isEmpty()) {
            Draw.rect(c, 0xCC101810, 150, 60, 650, 118);
            Draw.P.setStyle(Paint.Style.STROKE); Draw.P.setStrokeWidth(2); Draw.P.setColor(0xFF76FF03);
            c.drawRect(150, 60, 650, 118, Draw.P); Draw.P.setStyle(Paint.Style.FILL);
            Draw.text(c, "CORONEL HELENÃO (rádio)", 158, 76, 11, 0xFF76FF03, Paint.Align.LEFT);
            wrap(c, "“" + g.radio + "”", 158, 96, 480, 15, 0xFFFFFFFF, Paint.Align.LEFT);
        }
        c.restore();
        c.restore();
    }

    // ---------------------------------------------------------------- controles virtuais
    /** margem inferior dos controles (a barra de gestos do sistema fica embaixo, principalmente em pé). */
    private float padB() { return (port ? 0.7f * u : 0.1f * u) + safeB; }

    private float bx(int i) {
        float cx = vw - 2.35f * u - safeR, R = 1.1f * u;
        return i == 0 ? cx + R : i == 1 ? cx : i == 2 ? cx - R : cx;
    }

    private float by(int i) {
        float cy = vh - 2.25f * u - padB(), R = 1.1f * u;
        return i == 0 ? cy : i == 1 ? cy + R : i == 2 ? cy : cy - R;
    }

    private void drawControls(Canvas c) {
        Paint p = Draw.P;
        float R = 1.45f * u;
        float jx0 = joyActive ? joyCx : 2.6f * u + safeL, jy0 = joyActive ? joyCy : vh - 2.6f * u - padB();
        p.setStyle(Paint.Style.FILL);
        p.setColor(joyActive ? 0x44FFFFFF : 0x22FFFFFF);
        c.drawCircle(jx0, jy0, R, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(3); p.setColor(0x88FFFFFF);
        c.drawCircle(jx0, jy0, R, p);
        p.setStyle(Paint.Style.FILL); p.setColor(joyActive ? 0xAAFFFFFF : 0x55FFFFFF);
        c.drawCircle(jx0 + joyX * R * 0.7f, jy0 + joyY * R * 0.7f, 0.62f * u, p);
        String[] lab = {"A", "B", "C", "D"};
        String[] sub = jetMode ? new String[]{"BATER", "PULO", "TURBO", "PATRIOTAS"} : new String[]{"SOCO", "PULO", !game.mounted && joyActive && joyX * joyX + joyY * joyY > 0.12f ? "ESQUIVA" : game.mounted ? "INVESTIDA" : "AGARRA", game.meter >= 99.5f ? "MÁXIMO" : "ESPECIAL"};
        int[] col = {0xFFD32F2F, 0xFF1976D2, 0xFF388E3C, 0xFFFBC02D};
        for (int i = 0; i < 4; i++) {
            float x = bx(i), y = by(i), r = (i == 0 ? 0.88f : 0.76f) * u;
            boolean glow = i == 3 && (jetMode ? jet.meter : game.meter) >= 50 && (((int) ((jetMode ? jet.time : game.time) * 6)) & 1) == 0;
            p.setStyle(Paint.Style.FILL);
            p.setColor(btnDown[i] ? 0xDD000000 | (col[i] & 0xFFFFFF) : (glow ? 0xBB000000 | (col[i] & 0xFFFFFF) : 0x60000000 | (col[i] & 0xFFFFFF)));
            c.drawCircle(x, y, r, p);
            p.setColor(0x24FFFFFF); c.drawCircle(x, y - r * 0.16f, r * 0.78f, p);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(4); p.setColor(0xCCFFFFFF);
            c.drawCircle(x, y, r, p);
            p.setStyle(Paint.Style.FILL);
            p.setTextAlign(Paint.Align.CENTER); p.setFakeBoldText(true); p.setColor(0xFFFFFFFF);
            p.setTextSize(r * 0.8f); c.drawText(lab[i], x, y + r * 0.1f, p);
            p.setTextSize(r * 0.3f); c.drawText(sub[i], x, y + r * 0.58f, p);
            p.setFakeBoldText(false);
        }
    }

    private void resetTouch() {
        java.util.Arrays.fill(role, -1);
        joyActive = false; joyX = joyY = 0;
        for (int i = 0; i < 4; i++) btnDown[i] = false;
        downBtn = -1;
        try { inMove(0, 0); if (jetMode) inRelease(Game.BC); else if (game.p != null) inRelease(Game.BA); } catch (Exception ignored) { }
    }

    // ---------------------------------------------------------------- toque
    @Override public boolean onTouchEvent(MotionEvent e) {
        try {
            if (crashed) { if (e.getActionMasked() == MotionEvent.ACTION_UP) { crashed = false; crashRun = 0; last = System.nanoTime(); } return true; }
            touch0(e);
        } catch (Throwable t) { crash(t); }
        return true;
    }

    private void touch0(MotionEvent e) {
        int a = e.getActionMasked();
        int idx = e.getActionIndex();
        switch (a) {
            case MotionEvent.ACTION_DOWN:
            case MotionEvent.ACTION_POINTER_DOWN:
                touchDown(e.getPointerId(idx), e.getX(idx), e.getY(idx));
                break;
            case MotionEvent.ACTION_MOVE:
                for (int i = 0; i < e.getPointerCount(); i++) touchMove(e.getPointerId(i), e.getX(i), e.getY(i));
                break;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_POINTER_UP:
                touchUp(e.getPointerId(idx), e.getX(idx), e.getY(idx));
                break;
            case MotionEvent.ACTION_CANCEL:
                resetTouch();
                break;
            default: break;
        }
    }

    private float vx(float x) { return (x - ox) / sc; }
    private float vy(float y) { return (y - oy) / sc; }

    private Btn hit(float x, float y) {
        float X = vx(x), Y = vy(y);
        for (int i = 0; i < btnN; i++) { Btn b = btns.get(i); if (b.on && b.r.contains(X, Y)) return b; }
        return null;
    }

    /** toque no botão de pausa (canto superior direito do HUD). */
    private boolean pauseHit(float x, float y) {
        float hu = hudU(), X, Y;
        if (port) { X = x / hu - 0; Y = (y - safeT) / hu; }
        else { X = (x - pox) / hu - hudSh(); Y = (y - poy) / hu; }
        X += safeR / hu;
        return X > 728 && X < 806 && Y < 62;
    }

    private void touchDown(int id, float x, float y) {
        if (id >= role.length) return;
        if (screen == SC_PLAY) {
            if (pauseHit(x, y)) { screen = SC_PAUSE; resetTouch(); return; }
            for (int i = 0; i < 4; i++) {
                float dx = x - bx(i), dy = y - by(i), r = (i == 0 ? 0.88f : 0.76f) * u * 1.25f;
                if (dx * dx + dy * dy <= r * r) {
                    role[id] = i + 1; btnDown[i] = true; inPress(i);
                    return;
                }
            }
            if (x < vw * 0.55f && !joyActive) {
                role[id] = 0; joyActive = true; joyCx = x; joyCy = y; joyX = joyY = 0;
                float R = 1.45f * u;
                joyCx = Math.max(R, Math.min(vw - R, joyCx)); joyCy = Math.max(R, Math.min(vh - R, joyCy));
            }
            return;
        }
        if (screen == SC_SPLASH) { screen = SC_MENU; screenT = 0; sfx.music(2); return; }
        Btn b = hit(x, y);
        downBtn = b != null ? b.id : -1;
        if (screen == SC_BRIEF && b == null) briefT += 40;
    }

    private void touchMove(int id, float x, float y) {
        if (id >= role.length || role[id] != 0) return;
        float R = 1.45f * u;
        float dx = x - joyCx, dy = y - joyCy;
        float d = (float) Math.sqrt(dx * dx + dy * dy);
        if (d > R) { // base acompanha o dedo
            joyCx += dx / d * (d - R); joyCy += dy / d * (d - R);
            dx = x - joyCx; dy = y - joyCy; d = R;
        }
        float nx = dx / R, ny = dy / R;
        joyX = nx; joyY = ny;
        float dead = 0.18f;
        float mag = (float) Math.sqrt(nx * nx + ny * ny);
        float gain = sensLv == 0 ? 0.8f : sensLv == 1 ? 1.15f : 1.6f;
        if (mag < dead) { inMove(0, 0); return; }
        float k = Math.min(1f, (mag - dead) / (1f - dead) * gain) / mag;
        // na vertical, "para cima" na tela é avançar pela fase e os lados são as faixas
        if (port) inMove(-ny * k, nx * k); else inMove(nx * k, ny * k);
    }

    private void touchUp(int id, float x, float y) {
        if (id >= role.length) return;
        int r = role[id];
        role[id] = -1;
        if (screen == SC_PLAY) {
            if (r == 0) { joyActive = false; joyX = joyY = 0; inMove(0, 0); }
            else if (r >= 1 && r <= 4) { btnDown[r - 1] = false; inRelease(r - 1); }
            return;
        }
        Btn b = hit(x, y);
        int pressed = downBtn;
        downBtn = -1;
        if (b != null && b.id == pressed) onButton(b.id);
    }

    private void onButton(int id) {
        switch (id) {
            case B_ORIENT_H: case B_ORIENT_V: {
                boolean v = id == B_ORIENT_V;
                if (v != vertical) { vertical = v; savePrefs(); applyOrientation(); }
                break;
            }
            case B_PLAY: fromStageList = false; stageSel = 0; screen = SC_SELECT; screenT = 0; break;
            case B_ARENA: fromStageList = false; stageSel = Data.ARENA; screen = SC_SELECT; screenT = 0; break;
            case B_STAGES: screen = SC_STAGES; screenT = 0; break;
            case B_COOP: net.close(); coopSub = 0; screen = SC_COOP; screenT = 0; break;
            case B_HOSTW:
                if (!Net.wifiAvailable()) { coopMsg("Conecte os dois celulares na mesma rede Wi-Fi (ou ligue o ponto de acesso de um deles)."); break; }
                coopWifi = true; net.listenWifi(android.os.Build.MODEL); coopSub = 1; break;
            case B_JOINW:
                if (!Net.wifiAvailable()) { coopMsg("Conecte os dois celulares na mesma rede Wi-Fi (ou ligue o ponto de acesso de um deles)."); break; }
                coopWifi = true; net.scanWifi(); coopSub = 2; break;
            case B_HOST: coopWifi = false; pendingBt = 1; if (btReady()) { pendingBt = 0; startHost(); } break;
            case B_JOIN: coopWifi = false; pendingBt = 2; if (btReady()) { pendingBt = 0; openDevices(); } break;
            case B_BTSET: { MainActivity a = act(); if (a != null) a.openBtSettings(); break; }
            case B_OPTIONS: screen = SC_OPTIONS; screenT = 0; break;
            case B_HELP: screen = SC_HELP; screenT = 0; break;
            case B_CREDITS: screen = SC_CREDITS; screenT = 0; sfx.music(2); break;
            case B_BACK:
                if (coop) {
                    if (screen == SC_BRIEF) screen = SC_STAGES; else if (screen == SC_STAGES) screen = SC_SELECT; else endCoop("");
                    screenT = 0; break;
                }
                if (screen == SC_COOP) { if (coopSub != 0) { net.close(); coopSub = 0; } else goMenu(); break; }
                if (screen == SC_BRIEF) { screen = fromStageList ? SC_STAGES : SC_SELECT; }
                else if (screen == SC_SELECT && fromStageList) screen = SC_STAGES;
                else goMenu();
                screenT = 0;
                break;
            case B_NEXT:
                if (screen == SC_SELECT && coop) {
                    savePrefs(); net.send(Snap.msg(Snap.M_HERO, hero, 0, 0));
                    if (net.host) { screen = SC_STAGES; screenT = 0; } else { screen = SC_WAIT; screenT = 0; }
                }
                else if (screen == SC_SELECT) { screen = SC_BRIEF; briefT = 0; screenT = 0; savePrefs(); }
                else if (screen == SC_BRIEF) { startStage(stageSel); }
                else if (screen == SC_WIN) {
                    int nx = nextStage();
                    if (nx >= 0) { stageSel = nx; screen = SC_BRIEF; briefT = 0; screenT = 0; sfx.music(2); }
                    else if (coop) endCoop(""); else { screen = SC_CREDITS; screenT = 0; }
                }
                break;
            case B_RESUME: screen = SC_PLAY; last = System.nanoTime(); resetTouch(); break;
            case B_RESTART: startStage(stageSel); break;
            case B_MENU: if (coop) endCoop(""); else goMenu(); break;
            case B_CONTINUE:
                if (!jetMode && game.arena()) { startStage(stageSel); break; }
                if (jetMode) jet.continueGame(); else game.continueGame();
                screen = SC_PLAY; resetTouch(); last = System.nanoTime(); playStageMusic(stageSel);
                break;
            default:
                if (id >= B_HERO && id < B_HERO + 6) { int h = id - B_HERO; if (heroUnlocked(h)) { hero = h; savePrefs(); if (coop) net.send(Snap.msg(Snap.M_HERO, hero, 0, 0)); } }
                else if (id >= B_DEV && id < B_DEV + 8) { int d = id - B_DEV; if (coopWifi) { if (d < wifiList.size()) { net.connectWifi(wifiList.get(d)[0], wifiList.get(d)[1]); coopSub = 3; } }
                    else if (d < devices.size()) { net.connect(devices.get(d)); coopSub = 3; } }
                else if (id >= B_STAGE && id < B_STAGE + 20) {
                    int s = id - B_STAGE;
                    if (coop) { if (s <= cleared && s < Data.STAGES.size()) { stageSel = s; screen = SC_BRIEF; briefT = 0; screenT = 0; } }
                    else if (s <= cleared && s < Data.STAGES.size()) { stageSel = s; fromStageList = true; screen = SC_SELECT; screenT = 0; }
                } else if (id >= B_OPT && id < B_OPT + 10) {
                    switch (id - B_OPT) {
                        case 0: sfxLv = (sfxLv + 1) % 4; sfx.sfx(Game.SFX_ITEM); break;
                        case 1: voiceLv = (voiceLv + 1) % 4; break;
                        case 2: musicLv = (musicLv + 1) % 4; break;
                        case 3: sensLv = (sensLv + 1) % 3; break;
                        case 4: gfx = (gfx + 1) % 4; Draw.q = gfx == 3 ? 2 : gfx; break;
                        case 5: vibOn = 1 - vibOn; break;
                        case 6: Game.diff = (Game.diff + 1) % 3; break;
                        default: break;
                    }
                    applyAudio(); savePrefs();
                    if (id - B_OPT == 1) sfx.voice("Vagabundo!");
                }
        }
    }
}
