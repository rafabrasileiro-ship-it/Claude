package com.rafa.metalracing;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.view.Display;
import android.view.MotionEvent;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.widget.EditText;

import java.util.List;
import java.util.Locale;
import java.util.Random;

/** Loop do jogo, máquina de estados, telas (menu/garagem/lobby/…), HUD e controles multitoque. */
final class GameView extends SurfaceView implements SurfaceHolder.Callback, Runnable, Race.Listener {
    /** Modo de jogo da batalha no globo contra o computador (0 campanha, 1 teste, 2 multiplayer, 3 treino no globo). */
    static final int DUEL = 4;
    boolean netDuel;   // a sala do multiplayer foi aberta pela tela da batalha
    enum St { TESTS, PILOT, MENU, CAMPAIGN, PICK_CAR, PICK_WEAPON, WORKSHOP, LOBBY, SETTINGS, RACE, PODIUM, PRIZE, CREDITS, DUEL, BENCH }
    // controles
    static final int C_L = 0, C_R = 1, C_GAS = 2, C_BRK = 3, C_FIRE = 4, C_ORD = 5, C_REAR = 6, C_UTIL = 7, C_PAUSE = 8, C_COUNT = 9;

    final Activity act;
    final Save save;
    final AudioEngine audio = new AudioEngine(getContext().getAssets());
    final MusicPlayer music;
    final Announcer ann;
    final SkidSound skid;
    final PilotArt pilotArt;
    final Renderer rd = new Renderer();
    final Motor motor;   // motor 3D (garagem e corrida); o Renderer antigo só entra se o aparelho não tiver OpenGL ES 3
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Path path = new Path();
    float density, dp;
    /** Pixels do buffer por pixel da tela (o buffer pode ser menor que a tela, ver surfaceChanged). */
    float ts = 1f;
    final android.graphics.Matrix touchM = new android.graphics.Matrix();
    volatile Thread thread; volatile boolean running; SurfaceHolder holder;
    /**
     * Área útil da interface: W×H px do buffer, com origem em (ox, oy). Menus e HUD são desenhados e tocados nesse
     * espaço (veja ScreenInfo); o mundo da corrida e o fundo usam o buffer inteiro (bufW×bufH).
     */
    int W, H, bufW, bufH;
    float ox, oy;
    final ScreenInfo scr = new ScreenInfo();
    int insL, insT, insR, insB;   // recortes de câmera e barras do sistema (px reais da tela)
    St st = St.MENU;
    double now;

    // toque
    volatile float tapX = -1, tapY = -1; float downX, downY, lastX, lastY, scroll, maxScroll; boolean dragging;
    volatile boolean pressed; volatile float pressX, pressY;    // dedo na tela (botões acendem, controles deslizantes acompanham)
    private float flickX, flickY, scrollV; private long lastEv;  // velocidade do dedo (px/s) e da lista depois de solta
    final boolean[] ctl = new boolean[C_COUNT], prevCtl = new boolean[C_COUNT];
    final RectF[] ctlR = new RectF[C_COUNT];
    boolean joyOn; float joyOx, joyOy, joyDx;
    volatile float tilt; float tiltBase; boolean tiltCal;
    float steerSmooth;

    // jogo
    Race race; Car me; int mode; // 0 campanha, 1 teste, 2 rede
    NetSession net;
    boolean paused, editLayout; String toast; float toastT;
    int dragCtl = -1; float dragX, dragY;
    final RectF[] ctlDef = new RectF[C_COUNT];
    float finishShow;
    // podium
    List<Car> results; int gainPts, gainCash, gainPrize; String podiumMsg = "";
    // garagem
    int tab; float turn;
    // lobby
    int lobbyMode; Net.Discovery disc; String onlineCode = "";
    // sombra de dano
    float lastHp;

    GameView(Activity a) {
        super(a);
        act = a; save = new Save(a); motor = new Motor(n -> act.getAssets().open("gl/" + n, android.content.res.AssetManager.ACCESS_STREAMING), save); ann = new Announcer(a); skid = new SkidSound(); pilotArt = new PilotArt(a);
        density = dp = a.getResources().getDisplayMetrics().density;
        getHolder().addCallback(this);
        setZOrderMediaOverlay(true); getHolder().setFormat(android.graphics.PixelFormat.TRANSLUCENT);   // a imagem 3D fica na superfície de baixo
        tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        for (int i = 0; i < C_COUNT; i++) { ctlR[i] = new RectF(); ctlDef[i] = new RectF(); }
        setFocusable(true);
        ann.voiceOn = save.voice;
        audio.sfxVol = save.sfxVol;
        music = new MusicPlayer(a); music.setVolume(save.musicVol);
        ui = new Ui(this); screens = new Screens(this, ui); hud = new Hud(this, ui); tp.setTypeface(ui.semi);
    }

    // ================================================================ ciclo de vida
    @Override public void surfaceCreated(SurfaceHolder h) {
        holder = h;
        // Limita a resolução do buffer: o compositor amplia de graça. Telas 1440p desenham em 1080p
        // e o Canvas por software (Android 7) desenha em 720p.
        cap(h, getWidth(), getHeight());
        if (Build.VERSION.SDK_INT >= 30) {
            applyRate(h.getSurface(), 0);
        }
        degraded = false; retries = 0; badWin = 0;
    }
    static void cap(SurfaceHolder h, int vw, int vh) {
        int cap = Build.VERSION.SDK_INT >= 26 ? 1080 : 720, sh = Math.min(vw, vh);
        if (vw > 0 && sh > cap) { float k = cap / (float) sh; h.setFixedSize(Math.round(vw * k), Math.round(vh * k)); } else h.setSizeFromLayout();
    }
    /** Tela dividida, janela redimensionada ou aparelho dobrável: refaz o limite do buffer e a escala da interface. */
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        super.onSizeChanged(w, h, ow, oh); if (ow <= 0 || oh <= 0) return;
        post(() -> { cap(getHolder(), getWidth(), getHeight()); if (bufW > 0) applyScreen(getWidth(), getHeight()); });
    }
    /** Superfície do motor 3D, embaixo desta. */
    void glSurface(android.view.SurfaceView v) {
        v.addOnLayoutChangeListener((x, l, t, r, b, l0, t0, r0, b0) -> { if (r0 > l0 && (r - l != r0 - l0 || b - t != b0 - t0)) v.post(() -> cap(v.getHolder(), v.getWidth(), v.getHeight())); });
        v.getHolder().addCallback(new SurfaceHolder.Callback() {
            @Override public void surfaceCreated(SurfaceHolder h) { cap(h, v.getWidth(), v.getHeight()); }
            @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int hh) { motor.host.window(h.getSurface(), w, hh); }
            @Override public void surfaceDestroyed(SurfaceHolder h) { motor.host.window(null, 0, 0); }
        });
    }
    @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int hh) {
        bufW = w; bufH = hh;
        if (Build.VERSION.SDK_INT >= 23) { try { readInsets(getRootWindowInsets()); } catch (Exception ignored) {} }
        applyScreen(getWidth(), getHeight());
        if (thread == null) { running = true; thread = new Thread(this, "game"); thread.start(); }
    }

    /** Recortes (notch) e barras do sistema visíveis: a interface fica fora deles. */
    @Override public android.view.WindowInsets onApplyWindowInsets(android.view.WindowInsets in) {
        if (readInsets(in) && bufW > 0) applyScreen(getWidth(), getHeight());
        return super.onApplyWindowInsets(in);
    }

    @SuppressWarnings("deprecation")
    private boolean readInsets(android.view.WindowInsets in) {
        if (in == null) return false;
        int l, t, r, b;
        if (Build.VERSION.SDK_INT >= 30) { int[] q = Api30.insets(in); l = q[0]; t = q[1]; r = q[2]; b = q[3]; }   // só o que está à vista
        else { l = in.getSystemWindowInsetLeft(); t = in.getSystemWindowInsetTop(); r = in.getSystemWindowInsetRight(); b = in.getSystemWindowInsetBottom(); }
        if (Build.VERSION.SDK_INT >= 28) {
            android.view.DisplayCutout dc = in.getDisplayCutout();
            if (dc != null) { l = Math.max(l, dc.getSafeInsetLeft()); t = Math.max(t, dc.getSafeInsetTop()); r = Math.max(r, dc.getSafeInsetRight()); b = Math.max(b, dc.getSafeInsetBottom()); }
        }
        boolean ch = l != insL || t != insT || r != insR || b != insB;
        insL = l; insT = t; insR = r; insB = b;
        return ch;
    }

    /** Separada para o Android antigo nem precisar conhecer estas classes. */
    private static final class Api30 {
        static int[] insets(android.view.WindowInsets in) { android.graphics.Insets q = in.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout()); return new int[]{q.left, q.top, q.right, q.bottom}; }
    }

    /** Lê a densidade do aparelho e recalcula a área útil, a escala (dp) e os controles. */
    void applyScreen(int viewW, int viewH) {
        try { density = act.getResources().getDisplayMetrics().density; } catch (Exception ignored) {}
        ScreenInfo s = scr;
        s.viewW = viewW > 0 ? viewW : bufW; s.viewH = viewH > 0 ? viewH : bufH;
        s.bufW = bufW; s.bufH = bufH; s.density = density;
        s.cutL = insL; s.cutT = insT; s.cutR = insR; s.cutB = insB;
        s.pref = ScreenInfo.USER_SCALE[Math.max(0, Math.min(2, save.uiSize))];
        s.compute();
        ts = s.ts; dp = s.dp; ox = s.ox; oy = s.oy; W = Math.round(s.uw); H = Math.round(s.uh);
        touchM.setScale(ts, ts);
        rd.resize(bufW, bufH, dp);
        layoutControls();
        android.util.Log.i("MetalRacing", "tela: " + s.describe());
    }
    @Override public void surfaceDestroyed(SurfaceHolder h) { stopThread(); }

    void stopThread() { running = false; try { if (thread != null) thread.join(900); } catch (Exception ignored) {} thread = null; }

    void onResume() { audio.start(); audio.pause(false); music.setList(musicList()); music.pause(false); }
    void onPause() { skid.stop(); audio.pause(true); music.pause(true); if (st == St.RACE && !paused && mode != 2) paused = true; save.save(); }
    void onDestroy() { stopThread(); motor.quit(); audio.release(); music.release(); ann.shutdown(); skid.release(); closeNet(); if (disc != null) disc.close(); save.save(); }

    boolean onBack() {
        if (dlg != null) { dlg = null; return true; }
        switch (st) {
            case RACE: paused = !paused; return true;
            case MENU: return false;
            case LOBBY: if (lobbyMode == 0) { go(netDuel ? St.DUEL : St.MENU); } else { closeNet(); lobbyMode = 0; } return true;
            case PICK_CAR: if (pickMode == 0) { pilotNew = true; pilotView = -1; go(St.PILOT); } else go(St.WORKSHOP); return true;
            case PICK_WEAPON: if (pickMode == 0) go(St.PICK_CAR); else go(St.WORKSHOP); return true;
            case BENCH: closeBench(); return true;
            case WORKSHOP: if (save.sandbox) { save.sync(); if (net != null) net.setLoadout(save.lo.copy()); go(St.LOBBY); } else go(preRace ? St.CAMPAIGN : St.MENU); return true;
            case TESTS: case DUEL: go(St.MENU); return true;
            case CREDITS: go(St.SETTINGS); return true;
            case PRIZE: prizeDone(false); return true;
            case PILOT: pilotView = -1; pilotPre = false; if (pilotNew) { pilotNew = false; go(St.MENU); } else go(St.CAMPAIGN); return true;
            default: go(st == St.PODIUM && mode == 0 ? St.CAMPAIGN : St.MENU); return true;
        }
    }

    void go(St s) {
        if (save.award != 0 && !save.sandbox && (s == St.CAMPAIGN || s == St.WORKSHOP)) { afterPrize = s; s = St.PRIZE; audio.play(Race.SFX_GO); }   // há um veículo ganho que o jogador ainda não viu
        if (s != st) carZoom = 1f;
        st = s; scroll = maxScroll = scrollV = 0; tapX = -1; pressed = false; ui.enter();
        updateGestureExclusion();
        music.setList(musicList());
        if (s == St.LOBBY && lobbyMode == 0 && disc == null) disc = new Net.Discovery();
        if (s != St.LOBBY && disc != null) { disc.close(); disc = null; }
    }

    // ---- entrega do veículo-prêmio: uma vez por planeta terminado, antes da campanha ou da oficina
    private St afterPrize = St.CAMPAIGN;
    int prizePlanet() { return Math.min(5, Integer.numberOfTrailingZeros(save.award)); }
    void prizeDone(boolean use) { int p = prizePlanet(); save.award &= save.award - 1; if (use) save.use(Catalog.PRIZE_CAR[p]); else save.save(); go(afterPrize); }

    // ---- convite por link
    volatile String inviteCode, inviteRelay;
    void pendingInvite(String code, String relay) { inviteRelay = relay; inviteCode = code; }

    void consumeInvite() {
        String code = inviteCode; if (code == null) return;
        inviteCode = null;
        code = code.trim().toUpperCase();
        String relay = inviteRelay != null && !inviteRelay.trim().isEmpty() ? inviteRelay.trim() : save.relayHost;
        if (code.length() != 5) { toast("Convite inválido"); return; }
        if (relay == null || relay.isEmpty()) { toast("Convite sem servidor. Defina o relay em Configurações"); return; }
        race = null; me = null;
        closeNet();
        lobbyMode = 1;
        net = NetSession.createClient(save.name, save.lo.copy(), null, relay, code);
        go(St.LOBBY);
        toast("Entrando na sala " + code + "…");
    }

    String inviteLink() {
        String r = save.relayHost == null ? "" : save.relayHost.trim();
        String l = "metalracing://entrar/" + onlineCode;
        if (!r.isEmpty()) l += "?r=" + android.net.Uri.encode(r);
        return l;
    }

    void shareInvite() {
        final String txt = "Vem correr comigo no Metal Racing! Abra o link com o app instalado:\n" + inviteLink() + "\n(Código da sala: " + onlineCode + ")";
        act.runOnUiThread(() -> {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_SEND);
            i.setType("text/plain"); i.putExtra(android.content.Intent.EXTRA_TEXT, txt);
            act.startActivity(android.content.Intent.createChooser(i, "Convidar amigo"));
        });
    }

    void toast(String t) { toast = t; toastT = 2.5f; }

    void closeNet() { if (net != null) { net.close(); net = null; } leaveBudget(); }
    int budgetApplied;
    void leaveBudget() { if (save.sandbox) save.leaveBudget(); budgetApplied = 0; }

    // ================================================================ laço
    static final float FRAME = 1f / 60f;      // passo fixo da física (a física não muda com a taxa de quadros)
    static final int MAX_HZ = 120;
    private long frameNo; private boolean limit;
    private float hz = 60f, rateSum; private int rateN; private boolean degraded; private int rateApplied, badWin, retries; private long degradedAt;

    /** Informa ao sistema a taxa desejada (Android 11+). */
    private void applyRate(Surface s, int want) {
        if (Build.VERSION.SDK_INT < 30 || s == null || !s.isValid()) return;
        int w = want > 0 ? want : Math.round(hz);
        if (w == rateApplied) return;
        try {
            if (Build.VERSION.SDK_INT >= 31) s.setFrameRate(w, Surface.FRAME_RATE_COMPATIBILITY_FIXED_SOURCE, Surface.CHANGE_FRAME_RATE_ALWAYS);
            else s.setFrameRate(w, Surface.FRAME_RATE_COMPATIBILITY_FIXED_SOURCE);
            rateApplied = w;
        } catch (Exception ignored) {}
    }

    /** Taxa alvo: a da tela, no máximo 120. Se o aparelho não sustenta, cai para 60. */
    private void pickRate() {
        Display d = getDisplay();
        float r = d == null ? 60f : d.getRefreshRate();
        hz = r < 30f ? 60f : Math.min(r, MAX_HZ);
        if ((degraded || st != St.RACE) && hz > 65f) hz = 60f;   // menus a 60 quadros: economiza bateria
        limit = r > hz + 5f;
        applyRate(holder != null ? holder.getSurface() : null, 0);
    }

    /**
     * Laço a 120 quadros por segundo (ou à taxa da tela, até 120 Hz). O ritmo vem do vsync:
     * unlockCanvasAndPost bloqueia até haver buffer livre. Se a tela for mais rápida que o alvo,
     * um limitador de prazo absoluto segura a média. A física roda em passos fixos de 1/60 s e o
     * desenho interpola entre eles, então cada quadro de 8,3 ms mostra um movimento novo.
     * Se a média de tempo por quadro ficar 30% acima do período alvo, o jogo cai para 60 fps.
     */
    @Override public void run() {
        try { android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_DISPLAY); } catch (Exception ignored) {}
        long last = System.nanoTime(), deadline = last;
        motor.host.thread(true); pickRate();
        while (running && Thread.currentThread() == thread) {   // uma thread antiga que demorou a parar não convive com a nova
            long t = System.nanoTime();
            if (holder == null || !holder.getSurface().isValid()) { try { Thread.sleep(20); } catch (Exception ignored) {} last = System.nanoTime(); continue; }
            float dt = (t - last) / 1e9f; last = t;
            float per = 1f / hz;
            if (Math.abs(dt - per) < Math.min(0.002f, per * 0.25f)) dt = per; // tremor do vsync: conta como um quadro exato
            if (dt < 0.05f) { rateSum += dt; rateN++; }
            dt = Math.max(0f, Math.min(0.1f, dt));
            now = t / 1e9;
            update(dt);
            gl = motor.frame(this, dt);
            Canvas c = null;
            try {
                c = Build.VERSION.SDK_INT >= 26 ? holder.getSurface().lockHardwareCanvas() : holder.lockCanvas();
                if (c != null) draw(c, dt);
            } catch (Exception ignored) {
            } finally { if (c != null) try { holder.getSurface().unlockCanvasAndPost(c); } catch (Exception ignored) {} }
            if (++frameNo % 120 == 0) {
                // só cai para 60 após duas janelas seguidas ruins (ignora engasgos isolados) e tenta voltar a 120 depois de 20 s
                if (hz > 65f && !degraded && rateN > 60) {
                    badWin = rateSum / rateN > 1.3f / hz ? badWin + 1 : 0;
                    if (badWin >= 2) { degraded = true; degradedAt = System.nanoTime(); badWin = 0; }
                } else if (degraded && retries < 3 && System.nanoTime() - degradedAt > 20_000_000_000L) { degraded = false; retries++; badWin = 0; }
                rateSum = 0; rateN = 0;
                pickRate();
            }
            if (!limit) { deadline = System.nanoTime(); continue; }
            long periodNs = (long) (1e9f / hz);
            deadline += periodNs;
            long t2 = System.nanoTime();
            if (t2 - deadline > periodNs) deadline = t2; // atrasou mais de um quadro: recomeça a contagem
            long wait = deadline - 1_000_000L - t2;
            if (wait > 500_000L) try { Thread.sleep(wait / 1_000_000L, (int) (wait % 1_000_000L)); } catch (Exception ignored) {}
        }
        if (thread == null || Thread.currentThread() == thread) motor.host.thread(false); else motor.host.detach();
    }
    private boolean gl; private float veil = 1f;   // gl: há imagem 3D neste quadro; veil: véu preto que se abre quando a imagem aparece

    // ================================================================ lógica
    private boolean sounds;
    void update(float dt) {
        if (!sounds && !motor.loading()) { sounds = true; act.runOnUiThread(() -> skid.load(act, ann::load)); }   // depois da carga gráfica
        ann.update(dt);
        skid.update(dt, me != null ? me.lateralSlip : 0f, me != null ? me.speed() : 0f, st == St.RACE && !paused && race != null && me != null && me.alive && me.grounded && race.phase == 1, save.sfxVol, skidKind());
        if (!paused) editLayout = false;
        if (toastT > 0) toastT -= dt;
        for (int i = msgs.size() - 1; i >= 0; i--) { Object[] m = msgs.get(i); m[2] = (Float) m[2] - dt; if ((Float) m[2] <= 0f) msgs.remove(i); }
        turn += dt * 0.8f;
        if (scrollV != 0f && !pressed) { scroll = Math.max(0f, Math.min(maxScroll, scroll + scrollV * dt)); scrollV *= (float) Math.exp(-3.6f * dt); if (Math.abs(scrollV) < 8f * dp) scrollV = 0f; }
        if (inviteCode != null) consumeInvite();
        if (net != null) net.update(dt);
        if ((st == St.LOBBY || (st == St.WORKSHOP && save.sandbox) || (st == St.PICK_CAR && save.sandbox) || (st == St.PICK_WEAPON && save.sandbox) || (st == St.BENCH && save.sandbox)) && net != null) lobbyUpdate();
        if (!motor.dead && motor.gar != null && !motor.loading()) for (int k; (k = motor.gar.bench.sound()) >= 0; ) audio.play(k);   // ferramentas da bancada
        if (st != St.RACE || race == null) return;
        if (paused) { java.util.Arrays.fill(ctl, false); joyOn = false; }
        if (paused && mode != 2) return;
        if (motor.holds(race) && mode != 2) return;   // o mundo 3D da corrida ainda está carregando
        float step = FRAME; float dtl = Math.min(dt, 0.05f);
        acc += dtl;
        while (acc >= step - 1e-5f) { applyInput(); race.step(step); acc = Math.max(0f, acc - step); if (race.phase == 3) break; }
        rd.alpha = Math.min(1f, acc / step); feel();
        if (net != null) net.tickRace(dtl);
        for (int i = 0; i < race.cars.size(); i++) { Car c = race.cars.get(i); if (c.remote) NetSession.interpolate(c, now); }
        if (motor.dead) trails(dtl);
        if (race.phase == 3 && !finishing) finishRace();
        if (mode == 2 && net != null && net.closed && race.phase < 3) { toast(net.status); quitRace(); }
    }
    float acc; boolean finishing; private float hpSeen; private int nitroSeen; private boolean airSeen, deadSeen;
    /** Vibração: pancadas e tiros recebidos, nitro, pouso e explosão do próprio carro. */
    private void feel() {
        if (me == null) return; float lost = hpSeen - me.hp; hpSeen = me.hp; int n = me.nitroT > 0f ? Math.max(1, me.nitroLvl) : 0;
        if (!me.alive && !deadSeen) buzz(320, 255); else if (me.alive && lost > 1.2f) buzz(Math.min(130, 22 + (int) (lost * 3f)), Math.min(255, 70 + (int) (lost * 9f)));
        else if (n > nitroSeen) buzz(70, 120 + 60 * n); else if (airSeen && me.grounded && me.speed() > 9f) buzz(38, 150);
        deadSeen = !me.alive; nitroSeen = n; airSeen = me.alive && !me.grounded && !me.inLoop;
    }

    void trails(float dt) {
        for (int i_c = 0; i_c < race.cars.size(); i_c++) { Car c = race.cars.get(i_c);
            if (!c.alive || c.remote) continue;
            float sp = c.speed();
            if (c.grounded && sp > 8 && Math.random() < 30f * dt) {
                float bx = c.x - (float) Math.cos(c.yaw) * 2.3f, by = c.y - (float) Math.sin(c.yaw) * 2.3f;
                rd.spark(bx, by, 0.3f, 0xFF9E9E9E, -c.vx * 0.05f, -c.vy * 0.05f, 0.35f, 0.5f);
            }
        }
    }

    void applyInput() {
        Car c = me;
        if (c == null || !c.alive) return;
        boolean raceGo = race.phase != 0;
        float target = 0;
        if (save.control == 2) { float v = (tilt - tiltBase) / 3.2f; target = Math.max(-1f, Math.min(1f, v)); }
        else if (save.control == 1 && joyOn) target = Math.max(-1f, Math.min(1f, joyDx / (48 * dp)));
        else { if (ctl[C_L]) target -= 1; if (ctl[C_R]) target += 1; }
        // ramp suave
        steerSmooth += (target - steerSmooth) * Math.min(1f, 10f / 60f * 1.4f);
        c.steer = steerSmooth; // yaw positivo = sentido horário na tela = curva à direita
        boolean auto = gasAuto();
        c.throttle = ctl[C_GAS] || (auto && !ctl[C_BRK]) ? 1f : 0f;
        c.brake = ctl[C_BRK] ? 1f : 0f;
        if (c.finished) { c.throttle = 0.5f; c.brake = 0; }
        if (raceGo) {
            if (ctl[C_FIRE]) fire(c, Catalog.PRIMARY);
            if (ctl[C_ORD] && !prevCtl[C_ORD]) fire(c, Catalog.ORDNANCE);
            if (ctl[C_REAR] && !prevCtl[C_REAR]) fire(c, Catalog.REAR);
            if (ctl[C_UTIL] && !prevCtl[C_UTIL]) {
                if (c.lo.weapon[3] == Catalog.W_JETS) c.wantJet = true; else { if (c.util >= 1f && (c.nitroT <= 0 || c.nitroLvl < 2)) audio.play(Race.SFX_NITRO); c.wantNitro = true; }
            }
        }
        System.arraycopy(ctl, 0, prevCtl, 0, C_COUNT);
    }

    void fire(Car c, int slot) {
        if (!race.tryFire(c, slot)) return;
        if (race.client) { if (net != null) net.sendFire(slot, c); if (slot == 0) c.notePrimaryShot(); audio.play(Race.fireSfx(c.lo, slot)); }
        else race.spawnFire(c, slot, c.x, c.y, c.yaw, c.vx, c.vy);
    }

    // ---------------------------------------------------------------- iniciar/terminar corrida
    void startRace(int m) {
        // 0 campanha, 1 pista de teste, 3 globo (treino), 4 dois níveis, 5 drift, 6 tubo, 7 batalha no globo contra o computador; 4, 5 e 6 são testes como o 1
        final int kind = m == 7 ? 6 : m == 6 ? 5 : m == 5 ? 4 : m == 4 ? 3 : m == 3 ? 2 : m == 1 ? 1 : 0; final boolean duel = m == 7; if (m > 3) m = duel ? DUEL : 1;
        mode = m; finishing = false; paused = false; acc = 0; steerSmooth = 0; finishShow = 0; rd.clearFx();
        if (m == 2) return;
        int pl = save.planet, dv = save.div, rc = Catalog.trackOf(dv, save.race);
        int laps = m == 3 || duel ? 100000 : m == 1 ? 2 : 4;
        race = new Race(pl, dv, m == 1 ? save.race + 1 : rc, false, System.nanoTime(), laps, kind); if (m == 0 || duel) race.countdown = 4.2f;   // 1 = pista de teste (looping, curva inclinada, morro); 3 = Globo da Morte
        me = new Car(0, m != 3 ? Pilots.ALL[save.pilot].shortName : save.name, save.lo.copy(), NetSession.SLOT_COLORS[0]);
        if (m != 3) me.setPilot(save.pilot);
        me.human = true; me.local = true;
        int grid = Math.max(0, Math.min(3, 4 - save.lastPlace));
        if (m != 0) grid = 0;
        race.addCar(me, grid);
        if (m == 0) {
            int slot = 1;
            for (int g = 0; g < 4; g++) {
                if (g == grid) continue;
                int bp = botPilot(slot, rc);
                Car b = new Car(slot, Pilots.ALL[bp].shortName, Loadout.forBot(pl, dv, slot), NetSession.SLOT_COLORS[slot]);
                b.setPilot(bp);
                b.aiSpeedScale = 0.85f + 0.025f * pl + 0.03f * dv - 0.012f * slot;
                race.addCar(b, g); slot++;
            }
        }
        if (duel) {   // o rival muda a cada batalha: piloto, veículo e armas
            int slot = 1 + (int) (System.nanoTime() / 1000 % 3), bp = botPilot(1, (int) (System.nanoTime() / 7000 % 7)); Car b = new Car(1, Pilots.ALL[bp].shortName, Loadout.forDuel(pl, dv, slot), NetSession.SLOT_COLORS[1]);
            b.setPilot(bp); b.aiSpeedScale = .85f + .025f * pl + .03f * dv; race.addCar(b, 1);
        }
        race.localId = 0; race.ui = this;
        beginRaceCommon();
    }

    /** Piloto do bot do slot: os 7 que o jogador não escolheu, em rodízio a cada corrida. */
    int botPilot(int slot, int rc) {
        int k = (slot - 1 + rc) % (Pilots.ALL.length - 1);
        return k >= save.pilot ? k + 1 : k;
    }

    void startNetRace(Race r) {
        mode = 2; finishing = false; paused = false; acc = 0; steerSmooth = 0; rd.clearFx();
        race = r; me = r.byId(net.mySlot);
        me.refill(r.pl);
        r.ui = this;
        if (net.host) { r.net = net; r.countdown = 9f; } else net.uiForClient = this;   // tempo para todos os aparelhos carregarem a pista
        beginRaceCommon();
    }

    void beginRaceCommon() {
        me.local = true; me.human = true; me.refill(race.pl);
        // posição inicial da câmera
        rd.camX = me.x; rd.camY = me.y; rd.camZ = 0;
        tiltBase = tilt; tiltCal = true;
        go(St.RACE); hpSeen = me.hp;
        music.setList(MusicPlayer.RACE);
        rd.resize(bufW, bufH, dp); layoutControls();
        ann.say(1, "Welcome to " + race.pl.name + "!");
        for (int i = 0; i < C_COUNT; i++) { ctl[i] = false; prevCtl[i] = false; }
    }

    /** Aceleração automática: opção das configurações, sempre ligada no multiplayer (sem botão de gás na tela). */
    boolean gasAuto() { return save.autoGas || mode == 2; }

    /** Tipo do som de derrapagem do carro do jogador: piso solto (lama, gelo, óleo), pneu pesado (diesel) ou asfalto. */
    private int skidKind() {
        if (me == null) return SkidSound.ASPHALT;
        if (me.surface == Track.MUD || me.surface == Track.ICE || me.surface == Track.OIL) return SkidSound.LOOSE;
        int sh = me.ch.shape;
        return sh == Catalog.SH_PICKUP || sh == Catalog.SH_TRUCK || sh == Catalog.SH_HALFTRACK || sh == Catalog.SH_TRACTOR || sh == Catalog.SH_LOCO || sh == Catalog.SH_APC || sh == Catalog.SH_TATRA ? SkidSound.HEAVY : SkidSound.ASPHALT;
    }

    int musicList() { return st == St.RACE || st == St.PODIUM ? MusicPlayer.RACE : MusicPlayer.MENU; }

    void quitRace() {
        if (net != null) { closeNet(); }
        race = null; me = null;
        go(mode == 0 ? St.CAMPAIGN : mode == DUEL ? St.DUEL : St.MENU);
    }

    void finishRace() {
        finishing = true;
        results = race.standings();
        int place = results.indexOf(me) + 1;
        int cash = me.cashRace;
        if (mode == 2 && net != null && !net.host) {
            if (!net.endReceived && endWait < 3f) { endWait += 0.05f; finishing = false; return; }
            if (net.endReceived) { place = net.endPlace[net.mySlot]; cash = net.endCash[net.mySlot]; }
            // cliente: ordem final conforme host
            if (net.endReceived) { final NetSession n = net; results.sort((a, b) -> Integer.compare(n.endPlace[a.id], n.endPlace[b.id])); }
        }
        endWait = 0;
        gainPts = 0; gainCash = 0; gainPrize = 0; podiumMsg = "";
        if (mode != 1 && !save.sandbox) {
            gainPrize = race.battle ? Save.duelPrize(place == 1, race.planet) : Save.prize(place, race.planet);
            gainCash = gainPrize + cash;
            save.cash += gainCash;
        }
        if (mode == 0) {
            gainPts = Catalog.PTS[Math.max(0, Math.min(3, place - 1))];
            save.points += gainPts; save.race++; save.lastPlace = place;
            if (save.race >= Catalog.racesIn(save.div)) {
                if (save.points >= Catalog.pointsNeeded(save.div)) {
                    if (save.div == 0) { save.div = 1; podiumMsg = "Divisão A desbloqueada em " + Catalog.PLANETS[save.planet].name + "!"; }
                    else {
                        boolean novo = save.planet == save.maxPlanet; int had = save.award; save.finish(save.planet); String prize = save.award != had ? " Veículo-prêmio: " + Catalog.CHASSIS[Catalog.PRIZE_CAR[save.planet]].name + "." : "";
                        if (save.planet < 5) { save.planet++; save.div = 0; save.maxPlanet = Math.max(save.maxPlanet, save.planet); podiumMsg = "Próximo planeta: " + Catalog.PLANETS[save.planet].name + "!" + prize + (novo ? " Há veículos novos à venda." : ""); }
                        else podiumMsg = "CAMPEÃO DA GALÁXIA! Você venceu o Metal Racing!" + prize;
                    }
                } else podiumMsg = "Pontos insuficientes (" + save.points + "/" + Catalog.pointsNeeded(save.div) + "). A divisão recomeça.";
                save.race = 0; save.points = 0;
            }
        }
        save.save();
        if (net != null && net.host) net.flushEnd();
        go(St.PODIUM);
        if (net != null && !net.host) { /* mantém rede até sair */ }
        closeNetLater();
    }
    float endWait;
    void closeNetLater() {
        final NetSession n = net; net = null; leaveBudget();
        if (n != null) new Thread(() -> { try { for (int i = 0; i < 40; i++) { n.update(0.05f); Thread.sleep(50); } } catch (Exception ignored) {} n.close(); }).start();
    }

    // ---------------------------------------------------------------- Race.Listener
    @Override public void say(int prio, String text) { ann.say(prio, text); }
    /** Mensagens do jogo (bônus, looping, etc.): sempre na parte de baixo da tela, centralizadas. */
    final java.util.ArrayList<Object[]> msgs = new java.util.ArrayList<>();
    @Override public void popup(float x, float y, String text, int color) {
        if (me == null || Math.abs(x - me.x) + Math.abs(y - me.y) > (race != null && race.battle ? 4f : 20f)) return;   // só os eventos do jogador
        for (Object[] m : msgs) if (m[0].equals(text)) { m[2] = 1.6f; return; }
        msgs.add(new Object[]{text, color, 1.6f}); if (msgs.size() > 3) msgs.remove(0);
    }
    @Override public void explosion(float x, float y, float r) {
        RaceGL g = motor.race; float s0 = g != null ? g.shake : 0f;
        if (g != null) g.explosion(x, y, r); else rd.explosion(x, y, r);
        if (me != null && Math.hypot(me.x - x, me.y - y) > 60) { if (g != null) g.shake = Math.max(s0, g.shake * .3f); else rd.shake *= 0.3f; }
    }
    @Override public void sfx(int id) { audio.play(id); }
    @Override public void sfx(int id, float vol) { audio.play(id, vol); }
    @Override public void casing(float x, float y, float z, float vx, float vy, boolean big) { if (motor.race != null) motor.race.casing(x, y, z, vx, vy, big); else rd.casing(x, y, z, vx, vy, big); }
    @Override public void hit(int kind, float x, float y, float z, float k) { if (motor.race != null) motor.race.hit(kind, x, y, z, k); }

    // ================================================================ toque
    @Override public boolean onTouchEvent(MotionEvent ev) {
        if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) music.ensurePlaying();   // se a música do menu não começou, o primeiro toque a inicia
        if (ts == 1f) return handleTouch(ev);
        MotionEvent e = MotionEvent.obtain(ev); // toque em pixels da tela -> pixels do buffer
        e.transform(touchM);
        try { return handleTouch(e); } finally { e.recycle(); }
    }

    boolean handleTouch(MotionEvent e) {
        int a = e.getActionMasked();
        if (st == St.RACE && !paused) { raceTouch(e); return true; }
        if (st == St.RACE && paused && editLayout && dlg == null) { layoutTouch(e); return true; }
        float x = e.getX() - ox, y = e.getY() - oy;   // toque no espaço da interface (área útil)
        pressX = x; pressY = y; long t = e.getEventTime(); float el = Math.max(.001f, (t - lastEv) / 1000f); Garage gar = motor.dead ? null : motor.gar;
        if ((st == St.PICK_CAR || st == St.PICK_WEAPON || st == St.WORKSHOP || st == St.PRIZE || st == St.BENCH) && dlg == null) {   // garagem: a pinça com dois dedos aproxima o veículo (até 3x)
            if (e.getPointerCount() > 1) {
                float d = (float) Math.hypot(e.getX(1) - e.getX(0), e.getY(1) - e.getY(0)); if (a == MotionEvent.ACTION_POINTER_DOWN || pinch <= 0f) { pinch = Math.max(20f, d); pinchZ = carZoom; }
                else if (a == MotionEvent.ACTION_MOVE) carZoom = Math.max(1f, Math.min(3f, pinchZ * d / pinch));
                dragging = turnCar = pinched = true; pressed = false; if (a == MotionEvent.ACTION_POINTER_UP) pinch = 0f; return true;
            }
            pinch = 0f; if (pinched) { pinched = false; lastX = x; lastY = y; lastEv = t; flickX = flickY = 0f; }   // o dedo que ficou continua girando o carro, sem salto
        }
        if (a == MotionEvent.ACTION_DOWN) { downX = lastX = x; downY = lastY = y; dragging = false; turnCar = false; pressed = true; scrollV = flickX = flickY = 0f; lastEv = t; }
        else if (a == MotionEvent.ACTION_MOVE) {
            if (!dragging && dlg == null && st != St.SETTINGS) {   // para o lado gira o carro da garagem; para cima ou para baixo rola a lista
                if (gar != null && (st == St.PICK_CAR || st == St.PICK_WEAPON || st == St.WORKSHOP || st == St.PRIZE || st == St.MENU || st == St.BENCH) && Math.abs(x - downX) > 12 * dp) { dragging = turnCar = true; lastX = x; }
                else if (Math.abs(y - downY) > 12 * dp && (maxScroll > 0f || st != St.PICK_CAR)) { dragging = true; lastY = y; }
            }
            if (t > lastEv) { flickX += ((x - lastX) / el - flickX) * .5f; flickY += ((y - lastY) / el - flickY) * .5f; lastEv = t; }
            if (dragging) { pressed = false; if (turnCar) { if (gar != null) { if (st == St.BENCH) gar.bench.drag(x - lastX); else gar.drag(x - lastX); } } else scroll = Math.max(0, Math.min(maxScroll, scroll - (y - lastY))); }
            lastX = x; lastY = y;
        } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
            pressed = false; if (a == MotionEvent.ACTION_UP && !dragging) { tapX = x; tapY = y; }
            if (dragging && t - lastEv < 90) { if (turnCar) { if (gar != null && st != St.BENCH) gar.fling(flickX); } else scrollV = -flickY; } dragging = false;
        }
        return true;
    }
    private boolean turnCar;
    /** O dedo está girando o veículo agora. */
    boolean turning() { return dragging && turnCar; }

    /** Modo de reposicionar botões: arrastar um botão o move; toques soltos vão para os botões CONCLUÍDO / RESTAURAR. */
    void layoutTouch(MotionEvent e) {
        int a = e.getActionMasked();
        float x = e.getX() - ox, y = e.getY() - oy;
        if (a == MotionEvent.ACTION_DOWN) {
            dragCtl = -1;
            for (int k = C_PAUSE - 1; k >= 0 && dragCtl < 0; k--) {
                if (!shown(k)) continue;
                RectF r = ctlR[k]; float m = 6 * dp;
                if (x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m) dragCtl = k;
            }
            dragX = x; dragY = y;
        } else if (a == MotionEvent.ACTION_MOVE && dragCtl >= 0) {
            save.ctlOff[dragCtl * 2] += (x - dragX) / W; save.ctlOff[dragCtl * 2 + 1] += (y - dragY) / H;
            dragX = x; dragY = y;
            layoutControls();
        } else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
            if (dragCtl >= 0) save.save(); else if (a == MotionEvent.ACTION_UP) { tapX = x; tapY = y; }
            dragCtl = -1;
        }
    }

    void raceTouch(MotionEvent e) {
        for (int i = 0; i < C_COUNT; i++) ctl[i] = false;
        joyOn = false;
        int up = e.getActionMasked() == MotionEvent.ACTION_UP || e.getActionMasked() == MotionEvent.ACTION_CANCEL ? 0 : -1;
        int skip = e.getActionMasked() == MotionEvent.ACTION_POINTER_UP ? e.getActionIndex() : -1;
        boolean tapPause = false; int act = e.getActionMasked(), fresh = act == MotionEvent.ACTION_DOWN ? 0 : act == MotionEvent.ACTION_POINTER_DOWN ? e.getActionIndex() : -1;
        for (int i = 0; i < e.getPointerCount(); i++) {
            if (up == 0 || i == skip) continue;
            float x = e.getX(i) - ox, y = e.getY(i) - oy;
            boolean hit = false;
            for (int k = 0; k < C_COUNT; k++) {
                if (!shown(k)) continue;
                RectF r = ctlR[k]; float m = 8 * dp;
                if (x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m) { ctl[k] = true; hit = true; if (i == fresh && k == C_PAUSE) tapPause = true; break; }
            }
            if (!hit && save.control == 1 && x < W * 0.45f) {
                if (!joyOn) { if (!joyWasOn || e.getActionMasked() == MotionEvent.ACTION_DOWN || e.getActionMasked() == MotionEvent.ACTION_POINTER_DOWN) { joyOx = x; joyOy = y; } joyOn = true; }
                joyDx = x - joyOx;
            }
        }
        joyWasOn = joyOn;
        if (ctl[C_PAUSE]) { ctl[C_PAUSE] = false; if (tapPause) paused = true; }
    }
    boolean joyWasOn;

    /** O botão k da corrida aparece na tela (depende do tipo de controle e do acelerador automático). */
    /** 0 = ponto sobre um botão da corrida, 1 = longe deles (os nomes dos rivais somem atrás dos botões). */
    float clear(float x, float y) {
        float m = 1f; for (int i = 0; i < C_COUNT; i++) { RectF q = ctlR[i]; if (q.width() <= 0f || !shown(i)) continue; float ox = Math.max(0f, Math.abs(x - q.centerX()) - q.width() * .5f), oy = Math.max(0f, Math.abs(y - q.centerY()) - q.height() * .5f); m = Math.min(m, ((float) Math.sqrt(ox * ox + oy * oy) / dp - 9f) / 16f); }
        return Math.max(0f, m);
    }
    boolean shown(int k) { return !(k == C_GAS && gasAuto()) && !((k == C_L || k == C_R) && save.control != 0); }

    float ck = 1f;   // escala do conjunto de botões da corrida (diminui em telas baixas para não passar do topo)

    void layoutControls() {
        float hd = H / dp;
        ck = Math.max(0.7f, Math.min(1f, (hd - 86f) / 248f)) * Math.min(1f, 1.3f / Math.max(.4f, scr.scale));   // no tablet a interface cresce, os botões da corrida não
        float d = dp * ck, m = 1 * dp, b = 70 * d;
        float bw = b * 1.3f;   // botões de direção um pouco mais largos (mesma altura)
        ctlR[C_L].set(m, H - m - b, m + bw, H - m);
        ctlR[C_R].set(m + bw + 8 * d, H - m - b, m + bw * 2 + 8 * d, H - m);
        float fx = W - m - 40 * d, fy = H - m - 56 * d, fr = 40 * d, sr = 29 * d;
        ctlR[C_FIRE].set(fx - fr, fy - fr, fx + fr, fy + fr);
        setCircle(C_ORD, fx - 70 * d, fy - 54 * d, sr);
        setCircle(C_REAR, fx - 82 * d, fy + 10 * d, sr);
        setCircle(C_UTIL, fx + 2 * d, fy - 82 * d, sr);
        setCircle(C_BRK, fx - 156 * d, fy + 22 * d, 34 * d);
        setCircle(C_GAS, fx - 156 * d, fy - 46 * d, 34 * d);
        ctlR[C_PAUSE].set(W - 36 * dp, 0, W, 34 * dp);
        for (int k = 0; k < C_PAUSE; k++) {   // posições personalizadas (fração da tela), mantidas dentro da tela
            ctlDef[k].set(ctlR[k]);
            float ox_ = save.ctlOff[k * 2] * W, oy_ = save.ctlOff[k * 2 + 1] * H;
            ctlR[k].offset(ox_, oy_);
            float cx_ = Math.max(0, -ctlR[k].left) + Math.min(0, W - ctlR[k].right), cy_ = Math.max(0, -ctlR[k].top) + Math.min(0, H - ctlR[k].bottom);
            ctlR[k].offset(cx_, cy_);
            save.ctlOff[k * 2] = (ctlR[k].left - ctlDef[k].left) / W; save.ctlOff[k * 2 + 1] = (ctlR[k].top - ctlDef[k].top) / H;
        }
        updateGestureExclusion();
    }
    void setCircle(int k, float cx, float cy, float r) { ctlR[k].set(cx - r, cy - r, cx + r, cy + r); }

    /** Android 10+: na corrida, os cantos de baixo (onde ficam os botões) não disparam o gesto de voltar. */
    void updateGestureExclusion() {
        if (Build.VERSION.SDK_INT < 29 || getWidth() <= 0) return;
        final boolean racing = st == St.RACE;
        final int vw = getWidth(), vh = getHeight();
        final int h = Math.min(vh, Math.round(200 * density));
        float lmax = 0, rmin = W;
        for (int k = 0; k < C_PAUSE; k++) { if (ctlR[k].bottom < H * 0.5f) continue; if (ctlR[k].centerX() < W / 2f) lmax = Math.max(lmax, ctlR[k].right); else rmin = Math.min(rmin, ctlR[k].left); }
        final int wl = Math.round((ox + lmax + 8 * dp) / ts), wr = Math.round((ox + rmin - 8 * dp) / ts);
        post(() -> {
            try {
                java.util.ArrayList<android.graphics.Rect> r = new java.util.ArrayList<>();
                if (racing) { r.add(new android.graphics.Rect(0, vh - h, wl, vh)); r.add(new android.graphics.Rect(Math.max(0, wr), vh - h, vw, vh)); }
                setSystemGestureExclusionRects(r);
            } catch (Exception ignored) {}
        });
    }


    // ================================================================ desenho
    final Ui ui; final Screens screens; final Hud hud;
    private float open;            // tempo da tela de abertura; ela fica até tudo carregar, por no mínimo OPEN segundos
    private static final float OPEN = 1.8f; private float loadT; private boolean opened;

    void draw(Canvas c, float dt) {
        float tx = tapX, ty = tapY; // snapshot
        open += dt; ui.mute = dlg != null;
        if (!motor.dead) c.drawColor(0, android.graphics.PorterDuff.Mode.CLEAR);   // a imagem 3D está na superfície de baixo
        boolean hold = !motor.dead && st == St.RACE && race != null && motor.holds(race);
        if (!opened && !Ui.still && (motor.loading() || open < OPEN) || !motor.dead && motor.loading() && !hold) { veil = 1f; ui.begin(c, dt); screens.opening(open, motor.dead ? 1f : motor.progress()); ui.end(); tapX = -1; return; }
        if (!opened) { opened = true; ui.enter(); }
        if (hold) { veil = 1f; loadT += dt; ui.begin(c, dt); screens.loading(race, loadT, motor.progress()); ui.end(); tapX = -1; return; }
        if (loadT > 0f) { loadT = 0f; ui.dropArt(null); ui.enter(); }
        if (!motor.dead) { if (!gl) veil = 1f; else veil = Math.max(0f, veil - dt * 2.8f); }
        boolean run = st == St.RACE && race != null;
        if (run) {   // o mundo usa o buffer inteiro; se algo falhar nele, o painel (botões) continua sendo desenhado
            if (motor.dead) try { rd.drawRace(c, race, me, paused ? 0f : dt, now); } catch (RuntimeException e) { rd.fault("corrida", e); }
            else if (motor.race != null && !paused) motor.race.labels(c, tp, p, dp, dt, this);
        } else if (motor.dead) drawBackdrop(c);
        ui.begin(c, dt); int depth = c.save();
        try { if (!run) screens.draw(st); else if (paused) hud.paused(); else hud.draw(dt); } catch (RuntimeException e) { rd.fault("tela " + st, e); }
        c.restoreToCount(depth); ui.reset(); if (!motor.dead && veil > 0f) { ui.rect(ui.L0, ui.T0, ui.R0 - ui.L0, ui.B0 - ui.T0, (int) (veil * veil * 255f) << 24); }
        if (toastT > 0 && toast != null) screens.toast(toast, toastT);
        ui.mute = false; Dlg d = dlg; if (d != null) screens.dialog(d, dt);
        ui.end();
        if (tapX == tx && tapY == ty) tapX = -1; // tap não consumido some após um frame
    }

    // ---------------------------------------------------------------- perguntas dentro do jogo
    /** Pergunta com duas respostas, desenhada por cima da tela atual. */
    static final class Dlg { final String title, msg, yes; final Runnable run; float t; Dlg(String a, String b, String c, Runnable r) { title = a; msg = b; yes = c; run = r; } }
    volatile Dlg dlg;
    void ask(String title, String msg, String yes, Runnable run) { dlg = new Dlg(title, msg, yes, run); }

    interface Str { void run(String s); }
    void prompt(String title, String init, Str cb) {
        act.runOnUiThread(() -> {
            EditText et = new EditText(act); et.setText(init); et.setSingleLine(true); et.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_EXTRACT_UI | android.view.inputmethod.EditorInfo.IME_FLAG_NO_FULLSCREEN);
            new AlertDialog.Builder(act, android.R.style.Theme_DeviceDefault_Dialog_Alert).setTitle(title).setView(et).setPositiveButton("OK", (d, w) -> cb.run(et.getText().toString())).setNegativeButton("Cancelar", null).show();
        });
    }

    // ---------------------------------------------------------------- vibração
    private volatile android.os.Vibrator vib; private volatile boolean vibTried; private double buzzAt;
    /** Vibra por ms milissegundos com a força dada (1 a 255), se o jogador quiser e o aparelho tiver. */
    void buzz(int ms, int amp) {
        if (!save.vibra || now - buzzAt < .07) return; buzzAt = now;
        if (!vibTried || vib != null) Som.post(() -> vibrate(ms, amp));
    }
    private void vibrate(int ms, int amp) {   // na fila de áudio: o jogo não espera pelo sistema
        try {
            if (!vibTried) { vib = (android.os.Vibrator) act.getSystemService(Context.VIBRATOR_SERVICE); if (vib != null && !vib.hasVibrator()) vib = null; vibTried = true; }
            if (vib == null) return;
            if (Build.VERSION.SDK_INT >= 26) vib.vibrate(android.os.VibrationEffect.createOneShot(ms, Math.max(1, Math.min(255, amp)))); else vib.vibrate(ms);
        } catch (Throwable ignored) { vib = null; }
    }

    // ---------------------------------------------------------------- desenho de reserva em Canvas (aparelho sem OpenGL ES 3)
    private LinearGradient bgGrad; private int gradH = -1;
    void drawBackdrop(Canvas c) {
        if (gradH != bufH) { gradH = bufH; bgGrad = new LinearGradient(0, 0, 0, bufH, 0xFF14060A, 0xFF2B0F10, Shader.TileMode.CLAMP); }
        p.setShader(bgGrad);
        p.setStyle(Paint.Style.FILL); c.drawRect(0, 0, bufW, bufH, p); p.setShader(null);
        // faixas metálicas em movimento
        p.setColor(0x14FF3D00);
        for (int i = 0; i < 9; i++) {
            float off = (float) ((now * 40 + i * 140 * dp) % (bufW + 400 * dp)) - 200 * dp;
            path.rewind(); path.moveTo(off, bufH); path.lineTo(off + 90 * dp, bufH); path.lineTo(off + 300 * dp, 0); path.lineTo(off + 210 * dp, 0); path.close(); c.drawPath(path, p);
        }
    }

    /** Modelo antigo do carro (isométrico) com o ponto do chão em (cx, cy) do canvas; s = pixels por metro. */
    void carAt(Canvas c, float cx, float cy, float s, float yaw, Loadout l) {
        rd.camX = 0; rd.camY = 0; rd.camZ = 0; rd.S = s; rd.shakeX = rd.shakeY = 0;
        c.save(); c.translate(cx - rd.W / 2f, cy - rd.H * 0.60f);
        rd.drawCarModel(c, 0, 0, 0, yaw, l, NetSession.SLOT_COLORS[0], now, false);
        c.restore(); rd.S = rd.baseS;
    }

    /** Gancho de teste (nulo no jogo): informa cada texto e botão desenhado, para conferir se tudo cabe na tela. */
    interface Probe { void text(String s, float x, float y, float sizePx, float widthPx, Paint.Align al, boolean label, boolean list); void button(String label, float x, float y, float w, float h, boolean list, boolean hit); }
    Probe probe;

    private static final Locale BR = new Locale("pt", "BR"); private final java.util.HashMap<Integer, String> moneyS = new java.util.HashMap<>();
    String money(int v) { String s = moneyS.get(v); if (s == null) { if (moneyS.size() > 400) moneyS.clear(); moneyS.put(v, s = String.format(BR, "R$ %,d", v)); } return s; }

    // ---------------------------------------------------------------- estado das telas
    static final String[] CAM = {"POR CIMA", "POR TRÁS"};
    boolean pilotPre;   // escolha de piloto antes da corrida
    boolean pilotNew;   // escolha de piloto no início de uma campanha nova (passo 1 de 3)
    int pilotView = -1;
    final RectF pilotR = new RectF();
    int pickMode;       // 0 = escolha inicial (grátis), 1 = concessionária / comprar arma
    int pickIdx, pickCar, wpSlot = -1;
    boolean preRace;    // oficina aberta antes de uma corrida da campanha
    static final int[] UPG_CATS = {Catalog.ENGINE, Catalog.SUSP, Catalog.BRAKES, Catalog.AERO, Catalog.ARMOR};
    static final String[] TIRE_SHORT = {"Slick", "Off-Road", "Spike", "Lama", "Mag"};

    static String classDesc(Catalog.Chassis ch) {
        switch (ch.name) {   // veículos com história própria
            case "Frostbite": return "Rali de neve com tração nas quatro: correntes nos pneus, faróis de milha e esquis no teto. Ágil e seguro onde os outros escorregam.";
            case "Swamp Rat": return "Barco de fundo chato sobre pneus de trator, com hélice de aerobarco. Passa por lama e pântano como se fossem asfalto.";
            case "Sandcrawler": return "Blindado de expedição do deserto, 6x6, com casulos laterais, torre no teto e tudo para sobreviver às dunas. Lento e quase indestrutível.";
            case "Rustbucket": return "Picape de fazenda remendada com o que apareceu: V8 à mostra, caçamba de tábuas e uma galinha de mascote. Vai bem em qualquer lugar.";
            case "Hauler 4x4": return "Guincho de resgate elevado, com lança telescópica e gancho. Resistente e bom fora de estrada, mas sem pressa.";
        }
        switch (ch.shape) {
            case Catalog.SH_HATCH: return "Hatch leve e ágil: acelera rápido e faz curvas fechadas, mas aguenta pouco dano.";
            case Catalog.SH_SEDAN: return "Sedã equilibrado: boa velocidade, estável nas curvas, blindagem média.";
            case Catalog.SH_PICKUP: return "Picape robusta: pesada, resiste a pancadas e a terreno ruim.";
            case Catalog.SH_SUV: return "SUV alto e resistente: mais blindagem e tração fora do asfalto, menos ágil.";
            case Catalog.SH_OPALA: return "Opala cupê de duas portas dos anos 80: capô longo, motor 6 cilindros forte e blindagem reforçada.";
            case Catalog.SH_MAVERICK: return "Maverick cupê dos anos 70: compacto, V8 nervoso e fácil de guiar.";
            case Catalog.SH_JET: return "Caça F-14 de ferro-velho, sem asas, sobre chassi de caminhão. Duas turbinas e velocidade absurda; o nitro acende o pós-combustão. Alto e leve na frente: péssimo nas curvas.";
            case Catalog.SH_BUGGY: return "Buggy de gaiola: leve, ótimo na terra e nos saltos, porém frágil.";
            case Catalog.SH_MUSCLE: return "Muscle car: V8 enorme e muita velocidade nas retas.";
            case Catalog.SH_WEDGE: return "Aero em cunha: muito rápido e colado ao chão, sofre no terreno ruim.";
            case Catalog.SH_TRACTOR: return "Jacaré: cavalo mecânico clássico de capô, duas rodas na frente e truque traseiro de rodado duplo. Rápido e ágil para o tamanho, mas com menos blindagem.";
            case Catalog.SH_TRUCK: return "Caminhão blindado: lento, mas é um tanque de guerra.";
            case Catalog.SH_TATRA: return "Caminhão militar 8x8: cabine avançada, quatro eixos de pneus enormes e carroceria coberta por lona. Pesadíssimo e quase imparável fora de estrada.";
            case Catalog.SH_APC: return "Blindado 6x6 camuflado: casco inclinado, torre no teto e três eixos de pneus enormes. Aguenta muito dano e passa por qualquer terreno.";
            case Catalog.SH_LOCO: return "Locomotiva a vapor: caldeira, chaminé fumegante e cabine de época. Pesada e resistente, acelera devagar mas é difícil de parar.";
            case Catalog.SH_DRILL: return "Perfuratriz blindada: broca giratória no nariz, chassi reforçado e boa tração. Pesado nas curvas, mas aguenta muito dano.";
            case Catalog.SH_TRIKE: return "Triciclo de sucata: motor V8 exposto, uma roda na frente e duas grandes atrás. Leve, ágil e rápido, mas frágil.";
            case Catalog.SH_CHRONOS: return "Esportivo dos anos 80 virado máquina do tempo: inox, portas asa de gaivota, motor de reator atrás. Com o nitro, deixa dois rastros de fogo no asfalto.";
            case Catalog.SH_GANGSTER: return "Sedã dos anos 30: preto, capô longo, para-lamas soltos, estribos e pneus de faixa branca. Pesado e resistente, anda melhor na reta que nas curvas.";
            case Catalog.SH_HALFTRACK: return "Half-track: esteiras para neve e lama e blindagem pesada.";
            default: return "Hover: flutua sobre óleo, lama e ácido. O mais rápido da galáxia.";
        }
    }

    static String slotName(int cat) {
        return cat == 0 ? "Arma frontal (capô)" : cat == 1 ? "Arma pesada (teto)" : cat == 2 ? "Arma traseira (engate)" : "Utilitário (laterais)";
    }

    void startNewGame() { pickMode = 0; pickIdx = 0; pilotNew = true; pilotPre = false; pilotView = -1; go(St.PILOT); }   // 1º passo: o piloto

    /** Carro que a garagem mostra ao abrir o jogo. */
    int previewCar() { return save.started ? save.lo.chassis : Catalog.COVER_CAR; }

    void openWorkshop(boolean before) { preRace = before; go(St.WORKSHOP); }
    // ---- bancada: a troca de uma peça, vista de perto
    int benchCat, tirePick; private float shopScroll;
    void openBench(int cat, int tire) { if (st == St.WORKSHOP) shopScroll = scroll; benchCat = cat; tirePick = tire; go(St.BENCH); }
    /** Volta à oficina no ponto da lista em que o jogador estava. */
    void closeBench() { float s = shopScroll; go(St.WORKSHOP); if (st == St.WORKSHOP) scroll = s; }

    int[] carList() { return pickMode == 0 ? Catalog.STARTER_CARS : Catalog.ORDER; }

    float carZoom = 1f; private float pinch, pinchZ; private boolean pinched;   // zoom do veículo na garagem (1x a 3x), pela pinça

    /** Opções da tela de arma: {categoria, arma}. */
    int[][] weaponList() {
        if (pickMode == 0) return Catalog.STARTER_WEAPONS;
        int cat = wpSlot;
        int[][] r = new int[Catalog.WEAPONS[cat].length][];
        for (int i = 0; i < r.length; i++) r[i] = new int[]{cat, i};
        return r;
    }

    static int indexOf(int[] a, int v) { for (int i = 0; i < a.length; i++) if (a[i] == v) return i; return 0; }

    // ---------------------------------------------------------------- multiplayer
    // ---------------------------------------------------------------- LOBBY / MULTIPLAYER
    void lobbyUpdate() {
        if (net == null) return;
        if (!net.host && net.startReady && race == null) { Race r = net.buildRace(true); startNetRace(r); }
        if (net.closed) { toast(net.status); closeNet(); lobbyMode = 0; if (st != St.LOBBY) go(St.LOBBY); return; }
        if (net != null && race == null && net.budget != budgetApplied && (net.host || net.connected)) {   // o orçamento da sala mudou: perfil temporário novo
            budgetApplied = net.budget;
            if (budgetApplied > 0) save.enterBudget(budgetApplied); else save.leaveBudget();
            save.sync(); net.setLoadout(save.lo.copy());
        }
    }

    static String randomCode() { String a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; Random r = new Random(); StringBuilder sb = new StringBuilder(); for (int i = 0; i < 5; i++) sb.append(a.charAt(r.nextInt(a.length()))); return sb.toString(); }

    android.net.wifi.WifiManager.MulticastLock mlock;
    void audioMulticast() {
        try {
            android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) act.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null && (mlock == null || !mlock.isHeld())) { mlock = wm.createMulticastLock("metalracing"); mlock.acquire(); }
        } catch (Exception ignored) {}
    }
}
