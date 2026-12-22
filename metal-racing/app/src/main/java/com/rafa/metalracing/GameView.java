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
    enum St { TESTS, PILOT, MENU, CAMPAIGN, PICK_CAR, PICK_WEAPON, WORKSHOP, LOBBY, SETTINGS, RACE, PODIUM }
    // controles
    static final int C_L = 0, C_R = 1, C_GAS = 2, C_BRK = 3, C_FIRE = 4, C_ORD = 5, C_REAR = 6, C_UTIL = 7, C_PAUSE = 8, C_COUNT = 9;

    final Activity act;
    final Save save;
    final AudioEngine audio = new AudioEngine();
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
    Thread thread; volatile boolean running; SurfaceHolder holder;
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
    volatile float tapX = -1, tapY = -1; float downX, downY, lastY, scroll, maxScroll; boolean dragging;
    final boolean[] ctl = new boolean[C_COUNT], prevCtl = new boolean[C_COUNT];
    final RectF[] ctlR = new RectF[C_COUNT];
    boolean joyOn; float joyOx, joyOy, joyDx;
    float tilt, tiltBase; boolean tiltCal;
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
        act = a; save = new Save(a); motor = new Motor(n -> act.getAssets().open("gl/" + n, android.content.res.AssetManager.ACCESS_STREAMING), save); ann = new Announcer(a); skid = new SkidSound(a); pilotArt = new PilotArt(a);
        density = dp = a.getResources().getDisplayMetrics().density;
        getHolder().addCallback(this);
        setZOrderMediaOverlay(true); getHolder().setFormat(android.graphics.PixelFormat.TRANSLUCENT);   // a imagem 3D fica na superfície de baixo
        tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        for (int i = 0; i < C_COUNT; i++) { ctlR[i] = new RectF(); ctlDef[i] = new RectF(); }
        setFocusable(true);
        ann.voiceOn = save.voice;
        audio.sfxVol = save.sfxVol;
        music = new MusicPlayer(a); music.setVolume(save.musicVol);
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
        if (vw > 0 && sh > cap) { float k = cap / (float) sh; h.setFixedSize(Math.round(vw * k), Math.round(vh * k)); }
    }
    /** Superfície do motor 3D, embaixo desta. */
    void glSurface(android.view.SurfaceView v) {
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
        int l = in.getSystemWindowInsetLeft(), t = in.getSystemWindowInsetTop(), r = in.getSystemWindowInsetRight(), b = in.getSystemWindowInsetBottom();
        if (Build.VERSION.SDK_INT >= 28) {
            android.view.DisplayCutout dc = in.getDisplayCutout();
            if (dc != null) { l = Math.max(l, dc.getSafeInsetLeft()); t = Math.max(t, dc.getSafeInsetTop()); r = Math.max(r, dc.getSafeInsetRight()); b = Math.max(b, dc.getSafeInsetBottom()); }
        }
        boolean ch = l != insL || t != insT || r != insR || b != insB;
        insL = l; insT = t; insR = r; insB = b;
        return ch;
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
        switch (st) {
            case RACE: paused = !paused; return true;
            case MENU: return false;
            case LOBBY: if (lobbyMode == 0) { go(St.MENU); } else { closeNet(); lobbyMode = 0; } return true;
            case PICK_CAR: if (pickMode == 0) { pilotNew = true; pilotView = -1; go(St.PILOT); } else go(St.WORKSHOP); return true;
            case PICK_WEAPON: if (pickMode == 0) go(St.PICK_CAR); else go(St.WORKSHOP); return true;
            case WORKSHOP: if (save.sandbox) { save.sync(); if (net != null) net.setLoadout(save.lo.copy()); go(St.LOBBY); } else go(preRace ? St.CAMPAIGN : St.MENU); return true;
            case TESTS: go(St.MENU); return true;
            case PILOT: pilotView = -1; pilotPre = false; if (pilotNew) { pilotNew = false; go(St.MENU); } else go(St.CAMPAIGN); return true;
            default: go(st == St.PODIUM && mode == 0 ? St.CAMPAIGN : St.MENU); return true;
        }
    }

    void go(St s) {
        st = s; scroll = 0; tapX = -1;
        updateGestureExclusion();
        music.setList(musicList());
        if (s == St.LOBBY && lobbyMode == 0 && disc == null) disc = new Net.Discovery();
        if (s != St.LOBBY && disc != null) { disc.close(); disc = null; }
    }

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
        if (degraded && hz > 65f) hz = 60f;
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
        while (running) {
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
        motor.host.thread(false);
    }
    private boolean gl; private float veil = 1f;   // gl: há imagem 3D neste quadro; veil: véu preto que se abre quando a imagem aparece

    // ================================================================ lógica
    void update(float dt) {
        ann.update(dt);
        skid.update(dt, me != null ? me.lateralSlip : 0f, me != null ? me.speed() : 0f, st == St.RACE && !paused && race != null && me != null && me.alive && me.grounded && race.phase == 1, save.sfxVol, skidKind());
        if (!paused) editLayout = false;
        if (toastT > 0) toastT -= dt;
        for (int i = msgs.size() - 1; i >= 0; i--) { Object[] m = msgs.get(i); m[2] = (Float) m[2] - dt; if ((Float) m[2] <= 0f) msgs.remove(i); }
        turn += dt * 0.8f;
        if (inviteCode != null) consumeInvite();
        if (net != null) net.update(dt);
        if ((st == St.LOBBY || (st == St.WORKSHOP && save.sandbox) || (st == St.PICK_CAR && save.sandbox) || (st == St.PICK_WEAPON && save.sandbox)) && net != null) lobbyUpdate();
        if (st != St.RACE || race == null) return;
        if (paused) { java.util.Arrays.fill(ctl, false); joyOn = false; }
        if (paused && mode != 2) return;
        if (motor.holds(race) && mode != 2) return;   // o mundo 3D da corrida ainda está carregando
        float step = FRAME; float dtl = Math.min(dt, 0.05f);
        acc += dtl;
        while (acc >= step - 1e-5f) { applyInput(); race.step(step); acc = Math.max(0f, acc - step); if (race.phase == 3) break; }
        rd.alpha = Math.min(1f, acc / step);
        if (net != null) net.tickRace(dtl);
        for (int i = 0; i < race.cars.size(); i++) { Car c = race.cars.get(i); if (c.remote) NetSession.interpolate(c, now); }
        if (motor.dead) trails(dtl);
        if (race.phase == 3 && !finishing) finishRace();
        if (mode == 2 && net != null && net.closed && race.phase < 3) { toast(net.status); quitRace(); }
    }
    float acc; boolean finishing;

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
        if (race.client) { if (net != null) net.sendFire(slot, c); audio.play(slot == 0 ? Race.SFX_SHOT : Race.SFX_MISSILE); }
        else race.spawnFire(c, slot, c.x, c.y, c.yaw, c.vx, c.vy);
    }

    // ---------------------------------------------------------------- iniciar/terminar corrida
    void startRace(int m) {
        final boolean drift = m == 5;   // 5 = pista DRIFT (física de derrapagem)
        if (drift) m = 1;
        final boolean twoLvl = m == 4;   // 4 = pista de teste de dois níveis (duas retas sobrepostas ligadas por meio-parafuso + meio-looping, sem curvas); é um teste como o 1
        if (twoLvl) m = 1;
        mode = m; finishing = false; paused = false; acc = 0; steerSmooth = 0; finishShow = 0; rd.clearFx();
        if (m == 2) return;
        int pl = save.planet, dv = save.div, rc = save.race;
        int laps = m == 3 ? 100000 : m == 1 ? 2 : 4;
        race = new Race(pl, dv, rc + (m == 1 ? 1 : 0), false, System.nanoTime(), laps, drift ? 4 : twoLvl ? 3 : m == 1 ? 1 : m == 3 ? 2 : 0);   // 1 = pista de teste (looping, curva inclinada, morro); 3 = Globo da Morte
        me = new Car(0, m == 0 || m == 1 ? Pilots.ALL[save.pilot].shortName : save.name, save.lo.copy(), NetSession.SLOT_COLORS[0]);
        if (m == 0 || m == 1) me.setPilot(save.pilot);
        me.human = true; me.local = true;
        int grid = Math.max(0, Math.min(3, 4 - save.lastPlace));
        if (m == 1 || m == 3) grid = 0;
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
        if (net.host) { r.net = net; } else net.uiForClient = this;
        beginRaceCommon();
    }

    void beginRaceCommon() {
        me.local = true; me.human = true; me.refill(race.pl);
        // posição inicial da câmera
        rd.camX = me.x; rd.camY = me.y; rd.camZ = 0;
        tiltBase = tilt; tiltCal = true;
        st = St.RACE; scroll = 0;
        music.setList(MusicPlayer.RACE);
        rd.resize(bufW, bufH, dp); layoutControls();
        ann.say(1, "Welcome to " + race.pl.name + "!");
        for (int i = 0; i < C_COUNT; i++) { ctl[i] = false; prevCtl[i] = false; }
    }

    /** Aceleração automática: opção das configurações, sempre ligada no multiplayer (sem botão de gás na tela). */
    private boolean gasAuto() { return save.autoGas || mode == 2; }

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
        go(mode == 0 ? St.CAMPAIGN : St.MENU);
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
            gainPrize = Save.prize(place, race.planet);
            gainCash = gainPrize + cash;
            save.cash += gainCash;
        }
        if (mode == 0) {
            gainPts = Catalog.PTS[Math.max(0, Math.min(3, place - 1))];
            save.points += gainPts; save.race++; save.lastPlace = place;
            if (save.race >= Catalog.racesIn(save.div)) {
                if (save.points >= Catalog.pointsNeeded(save.div)) {
                    if (save.div == 0) { save.div = 1; podiumMsg = "Divisão A desbloqueada em " + Catalog.PLANETS[save.planet].name + "!"; }
                    else if (save.planet < 5) { save.planet++; save.div = 0; save.maxPlanet = Math.max(save.maxPlanet, save.planet); podiumMsg = "Novo planeta: " + Catalog.PLANETS[save.planet].name + "! Novos chassis na loja."; }
                    else podiumMsg = "CAMPEÃO DA GALÁXIA! Você venceu o Metal Racing!";
                } else podiumMsg = "Pontos insuficientes (" + save.points + "/" + Catalog.pointsNeeded(save.div) + "). A divisão recomeça.";
                save.race = 0; save.points = 0;
            }
        }
        save.save();
        if (net != null && net.host) net.flushEnd();
        st = St.PODIUM; scroll = 0;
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
        if (me == null || Math.abs(x - me.x) + Math.abs(y - me.y) > 20f) return;   // só os eventos do jogador
        for (Object[] m : msgs) if (m[0].equals(text)) { m[2] = 1.6f; return; }
        msgs.add(new Object[]{text, color, 1.6f}); if (msgs.size() > 3) msgs.remove(0);
    }
    @Override public void explosion(float x, float y, float r) {
        RaceGL g = motor.race; float s0 = g != null ? g.shake : 0f;
        if (g != null) g.explosion(x, y, r); else rd.explosion(x, y, r);
        if (me != null && Math.hypot(me.x - x, me.y - y) > 60) { if (g != null) g.shake = Math.max(s0, g.shake * .3f); else rd.shake *= 0.3f; }
    }
    @Override public void sfx(int id) { audio.play(id); }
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
        if (st == St.RACE && paused && editLayout) { layoutTouch(e); return true; }
        float x = e.getX() - ox, y = e.getY() - oy;   // toque no espaço da interface (área útil)
        if (st == St.PICK_CAR) {   // barra de zoom da prévia (borda esquerda): arrastar muda o zoom, sem virar toque
            float[] zb = zoomBar();
            if (a == MotionEvent.ACTION_DOWN && x >= zb[0] && x <= zb[2] && y >= zb[1] && y <= zb[3]) { zoomDrag = true; setZoomFromY(y); return true; }
            if (zoomDrag) {
                if (a == MotionEvent.ACTION_MOVE) setZoomFromY(y);
                else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) zoomDrag = false;
                return true;
            }
        }
        if (a == MotionEvent.ACTION_DOWN) { downX = x; downY = y; lastY = y; dragging = false; }
        else if (a == MotionEvent.ACTION_MOVE) {
            if (Math.abs(y - downY) > 12 * dp) dragging = true;
            if (dragging) { scroll -= y - lastY; scroll = Math.max(0, Math.min(maxScroll, scroll)); lastY = y; }
        } else if (a == MotionEvent.ACTION_UP) { if (!dragging) { tapX = x; tapY = y; } }
        return true;
    }

    /** Modo de reposicionar botões: arrastar um botão o move; toques soltos vão para os botões CONCLUÍDO / RESTAURAR. */
    void layoutTouch(MotionEvent e) {
        int a = e.getActionMasked();
        float x = e.getX() - ox, y = e.getY() - oy;
        if (a == MotionEvent.ACTION_DOWN) {
            dragCtl = -1;
            for (int k = C_PAUSE - 1; k >= 0 && dragCtl < 0; k--) {
                if (k == C_GAS && gasAuto()) continue;
                if ((k == C_L || k == C_R) && save.control != 0) continue;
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
        boolean tapPause = false;
        for (int i = 0; i < e.getPointerCount(); i++) {
            if (up == 0 || i == skip) continue;
            float x = e.getX(i) - ox, y = e.getY(i) - oy;
            boolean hit = false;
            for (int k = 0; k < C_COUNT; k++) {
                if (k == C_GAS && gasAuto()) continue;
                if ((k == C_L || k == C_R) && save.control != 0) continue;
                RectF r = ctlR[k]; float m = 8 * dp;
                if (x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m) { ctl[k] = true; hit = true; if (k == C_PAUSE && e.getActionMasked() == MotionEvent.ACTION_DOWN) tapPause = true; break; }
            }
            if (!hit && save.control == 1 && x < W * 0.45f) {
                if (!joyOn) { if (!joyWasOn || e.getActionMasked() == MotionEvent.ACTION_DOWN || e.getActionMasked() == MotionEvent.ACTION_POINTER_DOWN) { joyOx = x; joyOy = y; } joyOn = true; }
                joyDx = x - joyOx;
            }
        }
        joyWasOn = joyOn;
        if (ctl[C_PAUSE]) { ctl[C_PAUSE] = false; if (tapPause && mode != 2) paused = true; else if (tapPause) paused = true; }
    }
    boolean joyWasOn;

    boolean tapIn(float x, float y, float w, float h) {
        if (tapX >= x && tapX <= x + w && tapY >= y && tapY <= y + h) { tapX = -1; return true; }
        return false;
    }

    float ck = 1f;   // escala do conjunto de botões da corrida (diminui em telas baixas para não passar do topo)

    void layoutControls() {
        float hd = H / dp;
        ck = Math.max(0.7f, Math.min(1f, (hd - 86f) / 248f));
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
        ctlR[C_PAUSE].set(W - 62 * dp, 2 * dp, W - 2 * dp, 34 * dp);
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
    void draw(Canvas c, float dt) {
        float tx = tapX, ty = tapY; // snapshot
        if (!motor.dead) {
            c.drawColor(0, android.graphics.PorterDuff.Mode.CLEAR);   // a imagem 3D está na superfície de baixo
            if (motor.loading() || (st == St.RACE && race != null && motor.holds(race))) { veil = 1f; drawLoading(c); tapX = -1; return; }
            if (!gl) veil = 1f; else veil = Math.max(0f, veil - dt * 2.8f);
        }
        if (st == St.RACE && race != null) {
            // o mundo usa o buffer inteiro; se algo falhar nele, o HUD (botões) continua sendo desenhado
            if (motor.dead) try { rd.drawRace(c, race, me, paused ? 0f : dt, now); } catch (RuntimeException e) { rd.fault("corrida", e); }
            else if (motor.race != null && !paused) motor.race.labels(c, tp, p, dp, dt);
            c.save(); c.translate(ox, oy);
            try { if (paused) drawPause(c); else drawHud(c); } catch (RuntimeException e) { rd.fault("HUD", e); }
        } else {
            if (motor.dead) drawBackdrop(c);
            c.save(); c.translate(ox, oy);
            try {
                switch (st) {
                    case MENU: drawMenu(c); break;
                    case CAMPAIGN: drawCampaign(c); break;
                    case PILOT: drawPilot(c); break;
                    case TESTS: drawTests(c); break;
                    case PICK_CAR: drawPickCar(c); break;
                    case PICK_WEAPON: drawPickWeapon(c); break;
                    case WORKSHOP: drawWorkshop(c); break;
                    case LOBBY: drawLobby(c); break;
                    case SETTINGS: drawSettings(c); break;
                    case PODIUM: drawPodium(c); break;
                    default: break;
                }
            } catch (RuntimeException e) { rd.fault("tela " + st, e); }
        }
        if (toastT > 0 && toast != null) {
            tp.setTextAlign(Paint.Align.CENTER); tp.setTextSize(16 * dp);
            float w = Math.min(W - 16 * dp, tp.measureText(toast) + 36 * dp);
            p.setColor(0xDD000000); p.setStyle(Paint.Style.FILL);
            c.drawRoundRect(rr(W / 2f - w / 2, H - 46 * dp, W / 2f + w / 2, H - 6 * dp), 12 * dp, 12 * dp, p);
            textFit(c, toast, W / 2f, H - 18 * dp, 16, 0xFFFFFFFF, Paint.Align.CENTER, w - 20 * dp);
        }
        c.restore();
        if (!motor.dead && veil > 0f) c.drawColor((int) (veil * veil * 255f) << 24);
        if (tapX == tx && tapY == ty) tapX = -1; // tap não consumido some após um frame
    }

    void drawLoading(Canvas c) {
        c.drawColor(0xFF0B0C0F); p.setStyle(Paint.Style.FILL);
        p.setColor(0xFF2A2F37); c.drawRect(bufW * .3f, bufH * .8f, bufW * .7f, bufH * .8f + 6 * dp, p);
        p.setColor(0xFFFF6A1A); c.drawRect(bufW * .3f, bufH * .8f, bufW * (.3f + .4f * motor.progress()), bufH * .8f + 6 * dp, p);
    }

    // ---------------------------------------------------------------- cache de desenho (nada é alocado por quadro)
    private final RectF tmpR = new RectF();
    /** RectF reaproveitado: só para uso imediato numa chamada de desenho. */
    RectF rr(float l, float t, float r, float b) { tmpR.set(l, t, r, b); return tmpR; }
    private LinearGradient bgGrad, titleGrad; private int gradH = -1; private float titleKey = -1;
    private final java.util.HashMap<Long, LinearGradient> btnGrad = new java.util.HashMap<>();
    private void grads() {
        if (gradH == bufH) return;
        gradH = bufH; btnGrad.clear();
        bgGrad = new LinearGradient(0, 0, 0, bufH, 0xFF14060A, 0xFF2B0F10, Shader.TileMode.CLAMP);
    }
    /** Degradê do título (branco no alto, laranja na base), na linha de base e no tamanho dados. */
    private LinearGradient titleGradient(float base, float size) {
        float key = base * 1000f + size;
        if (titleGrad == null || key != titleKey) { titleGrad = new LinearGradient(0, base - size * 0.8f, 0, base, 0xFFFFFFFF, 0xFFFF3D00, Shader.TileMode.CLAMP); titleKey = key; }
        return titleGrad;
    }
    /** Degradê vertical de botão em coordenadas locais (0..h), guardado por cor e altura. */
    private LinearGradient btnGradient(int color, float h) {
        grads();
        long key = ((long) color << 32) | (Math.round(h) & 0xFFFFFFFFL);
        LinearGradient g = btnGrad.get(key);
        if (g == null) { g = new LinearGradient(0, 0, 0, h, shadeI(color, 1.25f), shadeI(color, 0.7f), Shader.TileMode.CLAMP); btnGrad.put(key, g); }
        return g;
    }

    void drawBackdrop(Canvas c) {
        grads();
        p.setShader(bgGrad);
        p.setStyle(Paint.Style.FILL); c.drawRect(0, 0, bufW, bufH, p); p.setShader(null);
        // faixas metálicas em movimento
        p.setColor(0x14FF3D00);
        for (int i = 0; i < 9; i++) {
            float off = (float) ((now * 40 + i * 140 * dp) % (bufW + 400 * dp)) - 200 * dp;
            path.rewind(); path.moveTo(off, bufH); path.lineTo(off + 90 * dp, bufH); path.lineTo(off + 300 * dp, 0); path.lineTo(off + 210 * dp, 0); path.close(); c.drawPath(path, p);
        }
    }

    /** Modelo do carro (isométrico) com o ponto do chão em (cx, cy) do canvas; s = pixels por metro. */
    void carAt(Canvas c, float cx, float cy, float s, float yaw, Loadout l) {
        if (!motor.dead) { if (motor.gar != null) { motor.gar.show = l; motor.gar.wantX = (cx + ox) / bufW; } return; }
        rd.camX = 0; rd.camY = 0; rd.camZ = 0; rd.S = s; rd.shakeX = rd.shakeY = 0;
        c.save(); c.translate(cx - rd.W / 2f, cy - rd.H * 0.60f);
        rd.drawCarModel(c, 0, 0, 0, yaw, l, NetSession.SLOT_COLORS[0], now, false);
        c.restore(); rd.S = rd.baseS;
    }

    /** Gancho de teste (nulo no jogo): informa cada texto e botão desenhado, para conferir se tudo cabe na tela. */
    interface Probe { void text(String s, float x, float y, float sizePx, float widthPx, Paint.Align al, boolean label, boolean list); void button(String label, float x, float y, float w, float h, boolean list, boolean hit); }
    Probe probe;
    private boolean inButton, inList;
    private float pk = 1f, pox, poy;   // transformação (escala + deslocamento) do painel em desenho, só para o gancho de teste
    void probeXform(float k, float x, float y) { pk = k; pox = x; poy = y; }

    void text(Canvas c, String s, float x, float y, float size, int color, Paint.Align al) {
        tp.setTextSize(size * dp); tp.setTextAlign(al);
        if (probe != null) probe.text(s, x * pk + pox, y * pk + poy, size * dp * pk, tp.measureText(s) * pk, al, inButton, inList);
        tp.setColor(0xAA000000); c.drawText(s, x + 1.5f * dp, y + 1.5f * dp, tp); tp.setColor(color); c.drawText(s, x, y, tp);
    }

    /** Texto que encolhe (até 60%) para caber em maxW px; o que ainda não couber é cortado com reticências. */
    void textFit(Canvas c, String s, float x, float y, float size, int color, Paint.Align al, float maxW) {
        tp.setTextSize(size * dp);
        float w = tp.measureText(s), k = w > maxW ? Math.max(0.6f, maxW / w) : 1f;
        if (w * k > maxW + 0.5f) {
            tp.setTextSize(size * k * dp);
            int n = s.length();
            while (n > 1 && tp.measureText(s.substring(0, n) + "…") > maxW) n--;
            s = s.substring(0, n) + "…";
        }
        text(c, s, x, y, size * k, color, al);
    }

    boolean button(Canvas c, String label, float x, float y, float w, float h, int color) {
        boolean hit = tapIn(x, y, w, h);
        if (probe != null) probe.button(label, x, y, w, h, inList, hit);
        p.setStyle(Paint.Style.FILL);
        p.setShader(btnGradient(color, h));
        c.save(); c.translate(x, y); c.drawRoundRect(rr(0, 0, w, h), 10 * dp, 10 * dp, p); c.restore(); p.setShader(null);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(0x66FFFFFF); c.drawRoundRect(rr(x, y, x + w, y + h), 10 * dp, 10 * dp, p);
        float size = Math.min(22f, h / dp * 0.46f); tp.setTextSize(size * dp);
        while (tp.measureText(label) > w - 12 * dp && size > 8) { size -= 0.5f; tp.setTextSize(size * dp); }
        inButton = true;
        textFit(c, label, x + w / 2, y + h / 2 + size * 0.36f * dp, size, 0xFFFFFFFF, Paint.Align.CENTER, w - 8 * dp);
        inButton = false;
        if (hit) audio.play(Race.SFX_PICK);
        return hit;
    }

    static int shadeI(int c, float f) { int r = Math.min(255, (int) (((c >> 16) & 255) * f)), g = Math.min(255, (int) (((c >> 8) & 255) * f)), b = Math.min(255, (int) ((c & 255) * f)); return 0xFF000000 | r << 16 | g << 8 | b; }

    String money(int v) { return String.format(new Locale("pt", "BR"), "R$ %,d", v); }

    // ---------------------------------------------------------------- MENU
    void drawMenu(Canvas c) {
        float hd = H / dp, ty = Math.max(54f, Math.min(88f, hd * 0.2f));
        carAt(c, W * 0.74f, H * 0.56f, Math.min(H / 9f, W / 14f), turn, save.lo);
        tp.setTextSize(50 * dp); tp.setTextAlign(Paint.Align.LEFT);
        tp.setShader(titleGradient(ty * dp, 50 * dp));
        tp.setColor(0xFFFFFFFF); c.drawText("METAL RACING", 6 * dp, ty * dp, tp); tp.setShader(null); p.setShader(null);
        text(c, "Combate • Corrida • Heavy Metal", 8 * dp, (ty + 22) * dp, 14, 0xFFFFAB91, Paint.Align.LEFT);
        text(c, money(save.cash), 8 * dp, (ty + 46) * dp, 20, 0xFF69F0AE, Paint.Align.LEFT);
        // 4 botões na vertical: a altura se ajusta ao espaço que sobra (celulares de 360 dp de altura)
        float g = 6 * dp, y0 = (ty + 54) * dp, bw = Math.min(300 * dp, W * 0.46f), x = 6 * dp;
        float bh = Math.max(24 * dp, Math.min(48 * dp, (H - y0 - 4 * g - 4 * dp) / 5f));
        if (button(c, save.started ? "CAMPANHA" : "NOVA CAMPANHA", x, y0, bw, bh, 0xFFD84315)) { if (save.started) go(St.CAMPAIGN); else startNewGame(); }
        if (button(c, "MULTIPLAYER (1-4)", x, y0 + (bh + g), bw, bh, 0xFF1565C0)) { lobbyMode = 0; closeNet(); go(St.LOBBY); }
        if (button(c, "OFICINA", x, y0 + (bh + g) * 2, bw, bh, 0xFF6A1B9A)) { if (save.started) openWorkshop(false); else startNewGame(); }
        if (button(c, "PISTA DE TESTES", x, y0 + (bh + g) * 3, bw, bh, 0xFF00897B)) go(St.TESTS);
        if (button(c, "CONFIGURAÇÕES", x, y0 + (bh + g) * 4, bw, bh, 0xFF455A64)) go(St.SETTINGS);
        text(c, "♪ " + music.title(), W - 4 * dp, H - 4 * dp, 12, 0xFFBDBDBD, Paint.Align.RIGHT);
    }

    // ---------------------------------------------------------------- CAMPANHA
    void drawCampaign(Canvas c) {
        Catalog.Planet pl = Catalog.PLANETS[save.planet];
        carAt(c, W * 0.82f, H * 0.34f, Math.min(H / 12f, W / 20f), turn, save.lo);
        float x = 6 * dp;
        text(c, "PLANETA " + (save.planet + 1) + ": " + pl.name.toUpperCase(), x, 30 * dp, 28, pl.accent | 0xFF000000, Paint.Align.LEFT);
        text(c, pl.theme + (pl.gravity < 1 ? "  •  gravidade " + pl.gravity + "g" : ""), x, 52 * dp, 14, 0xFFE0E0E0, Paint.Align.LEFT);
        text(c, Catalog.DIV_NAME[save.div] + " — corrida " + (save.race + 1) + "/" + Catalog.racesIn(save.div), x, 80 * dp, 19, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, "Pontos: " + save.points + " / " + Catalog.pointsNeeded(save.div) + " para avançar", x, 102 * dp, 15, 0xFFFFD54F, Paint.Align.LEFT);
        text(c, "Prêmio 1º lugar: " + money(Save.prize(1, save.planet)) + "   •   Seu dinheiro: " + money(save.cash), x, 122 * dp, 13, 0xFF69F0AE, Paint.Align.LEFT);
        text(c, "Carro: " + save.lo.ch().name + "   •   Armas: " + save.weaponCount() + "/3   •   Largada: " + Math.max(1, Math.min(4, 5 - save.lastPlace)) + "º", x, 140 * dp, 13, 0xFFB0BEC5, Paint.Align.LEFT);
        // 3 linhas × 2 colunas de botões, encostadas embaixo (cabem em 320 dp de altura)
        float g = 8 * dp, bh = Math.max(38 * dp, Math.min(46 * dp, H * 0.13f)), bw = Math.min(270 * dp, W * 0.42f);
        float y0 = Math.min(H - (3 * bh + 2 * g), Math.max(156 * dp, H * 0.5f));
        if (button(c, "PRÓXIMA CORRIDA ▶", x, y0, bw, bh, 0xFFD84315)) { pilotPre = true; pilotView = -1; go(St.PILOT); }
        float hb = (bw - 8 * dp) / 2;
        if (button(c, "OFICINA", x, y0 + bh + g, hb, bh, 0xFF6A1B9A)) openWorkshop(false);
        if (button(c, "PILOTO", x + hb + 8 * dp, y0 + bh + g, hb, bh, 0xFF00838F)) go(St.PILOT);
        if (button(c, "VOLTAR", x, y0 + (bh + g) * 2, bw, bh, 0xFF455A64)) go(St.MENU);
        float x2 = x + bw + 16 * dp, w2 = Math.min(270 * dp, W - x2 - 4 * dp);
        if (save.maxPlanet > 0) {
            float hw = (w2 - 8 * dp) / 2;
            if (button(c, "◀ Planeta", x2, y0, hw, bh, 0xFF37474F) && save.planet > 0) { save.planet--; save.div = 0; save.race = 0; save.points = 0; save.save(); }
            if (button(c, "Planeta ▶", x2 + hw + 8 * dp, y0, hw, bh, 0xFF37474F) && save.planet < save.maxPlanet) { save.planet++; save.div = 0; save.race = 0; save.points = 0; save.save(); }
        }
    }

    /** Bandeira quadriculada tremulando (mastro à esquerda); cx = centro, top = topo, w = largura. */
    void drawCheckeredFlag(Canvas c, float cx, float top, float w) {
        final int NX = 12, NY = 7; float h = w * 0.58f, cw = w / NX, ch = h / NY, x0 = cx - w / 2f, t = (float) (now * 6.0);
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xFF90A4AE); c.drawRect(x0 - 5 * dp, top - 4 * dp, x0 - 1.5f * dp, top + h + 38 * dp, p);   // mastro
        p.setColor(0xFFFFD54F); c.drawCircle(x0 - 3.2f * dp, top - 5 * dp, 4 * dp, p);
        for (int i = 0; i < NX; i++) {
            float amp = (1.5f + i * 0.9f) * dp;
            float yA = (float) Math.sin(t - i * 0.55) * amp, yB = (float) Math.sin(t - (i + 1) * 0.55) * (1.5f + (i + 1) * 0.9f) * dp;
            for (int j = 0; j < NY; j++) {
                boolean white = (i + j) % 2 == 0;
                float shade = 0.82f + 0.18f * (float) Math.cos(t - i * 0.55);   // reflexo ondulando
                int g = Math.max(0, Math.min(255, (int) ((white ? 245 : 22) * shade)));
                p.setColor(0xFF000000 | g << 16 | g << 8 | g);
                path.rewind();
                path.moveTo(x0 + i * cw, top + j * ch + yA); path.lineTo(x0 + (i + 1) * cw, top + j * ch + yB);
                path.lineTo(x0 + (i + 1) * cw, top + (j + 1) * ch + yB); path.lineTo(x0 + i * cw, top + (j + 1) * ch + yA); path.close();
                c.drawPath(path, p);
            }
        }
    }

    // ---------------------------------------------------------------- PISTA DE TESTES
    void drawTests(Canvas c) {
        float x = 6 * dp, g = 8 * dp, bw = Math.min(300 * dp, W * 0.46f);
        text(c, "PISTA DE TESTES", x, 34 * dp, 28, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, "Pistas para testar a física, fora da campanha.", x, 56 * dp, 13, 0xFFB0BEC5, Paint.Align.LEFT);
        float y0 = 72 * dp, bh = Math.max(34 * dp, Math.min(46 * dp, (H - y0 - 5 * g) / 5f));
        if (button(c, "TESTE", x, y0, bw, bh, 0xFF00897B)) startRace(1);
        if (button(c, "DOIS NÍVEIS", x, y0 + (bh + g), bw, bh, 0xFF00695C)) startRace(4);
        if (button(c, "GLOBO DA MORTE", x, y0 + (bh + g) * 2, bw, bh, 0xFFB71C1C)) startRace(3);
        if (button(c, "DRIFT", x, y0 + (bh + g) * 3, bw, bh, 0xFFE65100)) startRace(5);
        if (button(c, "VOLTAR", x, y0 + (bh + g) * 4, bw, bh, 0xFF455A64)) go(St.MENU);
    }

    // ---------------------------------------------------------------- PILOTO
    boolean pilotPre;   // escolha de piloto antes da corrida
    boolean pilotNew;   // escolha de piloto no início de uma campanha nova (passo 1 de 3)
    int pilotView = -1;
    final RectF pilotR = new RectF();

    void drawPilot(Canvas c) {
        if (pilotView < 0) pilotView = save.pilot;
        final int N = Pilots.ALL.length, COLS = 4, ROWS = 2;
        Pilots.Pilot pi = Pilots.ALL[pilotView];
        float top = 34 * dp, gap = 6 * dp, m = 8 * dp;
        float ch = (H - top - m - gap) / ROWS, cw = ch * 330f / 480f;
        float maxW = W * 0.62f;
        if (COLS * cw + (COLS - 1) * gap > maxW) { cw = (maxW - (COLS - 1) * gap) / COLS; ch = cw * 480f / 330f; }
        text(c, pilotNew ? "PASSO 1/3: PILOTO" : "ESCOLHA SEU PILOTO", m, 24 * dp, 20, 0xFFFFFFFF, Paint.Align.LEFT);
        int[] col = {0xFFFFD54F, 0xFFFF9800, 0xFFFF5722};
        for (int i = 0; i < N; i++) {
            Pilots.Pilot q = Pilots.ALL[i];
            float cx0 = m + (i % COLS) * (cw + gap), cy0 = top + (i / COLS) * (ch + gap);
            pilotR.set(cx0, cy0, cx0 + cw, cy0 + ch);
            if (tapIn(cx0, cy0, cw, ch)) pilotView = i;
            if (!pilotArt.draw(c, i, pilotR)) { p.setStyle(Paint.Style.FILL); p.setColor(0xFF37474F); c.drawRoundRect(pilotR, 6 * dp, 6 * dp, p); text(c, q.shortName, cx0 + cw / 2, cy0 + ch / 2, 11, 0xFFFFFFFF, Paint.Align.CENTER); }
            // cobre as barras antigas da carta e desenha os atributos atuais (sem rótulos: a carta é pequena)
            float bx = cx0 + cw * 0.05f, by = cy0 + ch * 0.725f, bw2 = cw * 0.34f, bh2 = ch * 0.125f, rowH = bh2 / 3f;
            p.setStyle(Paint.Style.FILL); p.setColor(0xFF222222); c.drawRect(bx, by, bx + bw2, by + bh2, p);
            int[] val = {q.speed, q.armor, q.weapon};
            for (int r = 0; r < 3; r++) {
                float ry = by + r * rowH, px0 = bx + bw2 * 0.08f, pw = (bw2 * 0.86f) / 5f;
                for (int k = 0; k < 5; k++) { p.setColor(k < val[r] ? col[r] : 0xFF555555); c.drawRect(px0 + k * pw, ry + rowH * 0.2f, px0 + (k + 1) * pw - 0.8f * dp, ry + rowH * 0.8f, p); }
            }
            if (i == pilotView) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(3 * dp); p.setColor(0xFFFFD54F); c.drawRoundRect(rr(cx0 - 1.5f * dp, cy0 - 1.5f * dp, cx0 + cw + 1.5f * dp, cy0 + ch + 1.5f * dp), 6 * dp, 6 * dp, p); }
            else if (i == save.pilot) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(0xFF69F0AE); c.drawRoundRect(rr(cx0, cy0, cx0 + cw, cy0 + ch), 6 * dp, 6 * dp, p); }
            p.setStyle(Paint.Style.FILL);
        }
        // painel do piloto selecionado, à direita das cartas
        float px = m + COLS * cw + (COLS - 1) * gap + 16 * dp, pw = W - px - m;
        textFit(c, pi.full, px, top + 22 * dp, 22, 0xFFFFD54F, Paint.Align.LEFT, pw);
        if (pilotView == save.pilot) text(c, "ESCOLHIDO", px, top + 42 * dp, 12, 0xFF69F0AE, Paint.Align.LEFT);
        String[] lab = {"Velocidade máx.", "Blindagem (vida)", "Dano das armas"};
        int[] pct = {Math.round((pi.speedMul() - 1f) * 100), Math.round((pi.armorMul() - 1f) * 100), Math.round((pi.weaponMul() - 1f) * 100)};
        for (int r = 0; r < 3; r++) textFit(c, String.format(java.util.Locale.US, "%s %+d%%", lab[r], pct[r]), px, top + (68 + r * 20) * dp, 14, 0xFFE0E0E0, Paint.Align.LEFT, pw);
        textFit(c, "Os outros 7 correm contra você.", px, top + 138 * dp, 11, 0xFF90A4AE, Paint.Align.LEFT, pw);
        float bh = Math.max(34 * dp, Math.min(44 * dp, H * 0.12f)), g = 8 * dp, y1 = H - m - bh, y0 = y1 - bh - g;
        if (button(c, pilotPre || pilotNew ? "ESCOLHER ▶" : pilotView == save.pilot ? "ESCOLHIDO ✓" : "ESCOLHER", px, y0, pw, bh, pilotPre || pilotNew || pilotView != save.pilot ? 0xFFD84315 : 0xFF2E7D32)) { save.pilot = pilotView; save.save(); if (pilotNew) { pilotNew = false; pilotView = -1; pickMode = 0; pickIdx = 0; go(St.PICK_CAR); return; } if (pilotPre) { pilotPre = false; pilotView = -1; openWorkshop(true); } return; }
        if (button(c, "VOLTAR", px, y1, pw, bh, 0xFF455A64)) { pilotView = -1; pilotPre = false; if (pilotNew) { pilotNew = false; go(St.MENU); } else go(St.CAMPAIGN); }
    }

    // ---------------------------------------------------------------- ESCOLHA DE CARRO / ARMA E OFICINA
    int pickMode;       // 0 = escolha inicial (grátis), 1 = concessionária / comprar arma
    int pickIdx, pickCar, wpSlot = -1;
    boolean preRace;    // oficina aberta antes de uma corrida da campanha

    static String classDesc(Catalog.Chassis ch) {
        switch (ch.shape) {
            case Catalog.SH_HATCH: return "Hatch leve e ágil: acelera rápido e faz curvas fechadas, mas aguenta pouco dano.";
            case Catalog.SH_SEDAN: return "Sedã equilibrado: boa velocidade, estável nas curvas, blindagem média.";
            case Catalog.SH_PICKUP: return "Picape robusta: pesada, resiste a pancadas e a terreno ruim.";
            case Catalog.SH_SUV: return "SUV alto e resistente: mais blindagem e tração fora do asfalto, menos ágil.";
            case Catalog.SH_OPALA: return "Opala cupê de duas portas dos anos 80: capô longo, motor 6 cilindros forte e blindagem reforçada.";
            case Catalog.SH_MAVERICK: return "Maverick cupê dos anos 70: compacto, V8 nervoso e fácil de guiar.";
            case Catalog.SH_JET: return "Caça F-14 sem asas: duas turbinas e velocidade absurda; o nitro acende o pós-combustão. Rodas de trem de pouso e centro de gravidade alto: péssimo nas curvas.";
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
            case Catalog.SH_HALFTRACK: return "Half-track: esteiras para neve e lama e blindagem pesada.";
            default: return "Hover: flutua sobre óleo, lama e ácido. O mais rápido da galáxia.";
        }
    }


    static String slotName(int cat) {
        return cat == 0 ? "Arma frontal (capô)" : cat == 1 ? "Arma pesada (teto)" : cat == 2 ? "Arma traseira (engate)" : "Utilitário (laterais)";
    }

    void startNewGame() { pickMode = 0; pickIdx = 0; pilotNew = true; pilotPre = false; pilotView = -1; go(St.PILOT); }   // 1º passo: o piloto

    /** Carro que a garagem mostra ao abrir o jogo. */
    int previewCar() { return save.started ? save.lo.chassis : Catalog.STARTER_CARS[0]; }

    void openWorkshop(boolean before) { preRace = before; go(St.WORKSHOP); }

    /** Plataforma giratória com o carro, que cabe entre topY e botY (px). Veículo grande (caça, cavalo mecânico, caminhões) encolhe
     *  até caber: não cobre mais o título, as abas nem o nome do carro. */
    void turntable(Canvas c, float cx, float cy, float scale, Loadout l, float topY, float botY) {
        float r = scale * 4.0f;
        p.setStyle(Paint.Style.FILL); p.setColor(0x66000000); c.drawOval(rr(cx - r, cy - r * 0.5f + scale * 0.3f, cx + r, cy + r * 0.5f + scale * 0.6f), p);
        p.setColor(0x33FF8A65); c.drawOval(rr(cx - r * 0.86f, cy - r * 0.43f + scale * 0.3f, cx + r * 0.86f, cy + r * 0.43f + scale * 0.4f), p);
        float oy = cy + scale * 0.6f;
        float[] e = previewExtent(c, l);
        float fit = 1f;
        if (e[0] * scale > oy - topY) fit = (oy - topY) / (e[0] * scale);
        if (e[1] * scale > botY - oy) fit = Math.min(fit, (botY - oy) / (e[1] * scale));
        if (e[2] > PREV_SIDE) fit = Math.min(fit, PREV_SIDE / e[2]);
        carAt(c, cx, oy, scale * Math.max(0.4f, fit), turn, l);
    }

    /** Meia largura máxima da prévia, em unidades da escala (a de um carro comum, girando). */
    static final float PREV_SIDE = 6.8f;
    final java.util.HashMap<Long, float[]> prevExt = new java.util.HashMap<>();

    /** Extensão da prévia numa volta inteira, em unidades da escala: {acima, abaixo, para o lado} da origem do carro. Medida uma vez
     *  por combinação de chassi, peças e armas: desenha o veículo sem pintar nada (recorte vazio) em 8 ângulos, que incluem os
     *  extremos da vista isométrica, e lê a caixa da projeção. */
    float[] previewExtent(Canvas c, Loadout l) {
        long key = l.chassis;
        for (int i = 0; i < 4; i++) key = (key * 16 + (l.weapon[i] + 1)) * 8 + l.wlvl[i];
        for (int i = 0; i < l.part.length; i++) key = key * 8 + l.part[i];
        float[] e = prevExt.get(key);
        if (e != null) return e;
        final float s = 20f;
        e = new float[3];
        c.save(); c.clipRect(0, 0, 0, 0);
        try {
            for (int k = 0; k < 8; k++) {
                rd.box = true; rd.bx0 = rd.by0 = Float.MAX_VALUE; rd.bx1 = rd.by1 = -Float.MAX_VALUE;
                carAt(c, 0, 0, s, k * (float) Math.PI / 4f, l);
                rd.box = false;
                if (rd.bx1 < rd.bx0) continue;
                float ox = rd.W / 2f, oy = rd.H * 0.60f, k2 = CarArt.SCALE / s;   // o desenho é ampliado em SCALE em torno da origem do carro
                e[0] = Math.max(e[0], (oy - rd.by0) * k2); e[1] = Math.max(e[1], (rd.by1 - oy) * k2);
                e[2] = Math.max(e[2], Math.max(ox - rd.bx0, rd.bx1 - ox) * k2);
            }
        } catch (RuntimeException ex) { e[0] = e[1] = e[2] = 0f; }
        finally { rd.box = false; c.restore(); }
        prevExt.put(key, e);
        return e;
    }

    void panel(Canvas c, float x, float y, float w, float h) {
        p.setStyle(Paint.Style.FILL); p.setColor(0xCC15151C); c.drawRoundRect(rr(x, y, x + w, y + h), 14 * dp, 14 * dp, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(0xFF3A3A48); c.drawRoundRect(rr(x, y, x + w, y + h), 14 * dp, 14 * dp, p);
    }

    void bar(Canvas c, String label, float v, float x, float y, float w, int col) {
        text(c, label, x, y + 12 * dp, 12, 0xFFCFD8DC, Paint.Align.LEFT);
        float bx = x + 96 * dp, bw = w - 96 * dp, bh = 10 * dp;
        p.setStyle(Paint.Style.FILL); p.setColor(0xFF2A2A34); c.drawRoundRect(rr(bx, y + 3 * dp, bx + bw, y + 3 * dp + bh), 5 * dp, 5 * dp, p);
        p.setColor(col); c.drawRoundRect(rr(bx, y + 3 * dp, bx + bw * Math.max(0.05f, Math.min(1f, v)), y + 3 * dp + bh), 5 * dp, 5 * dp, p);
    }

    /** Quebra o texto em linhas de até w px (tamanho em dp); passando de maxLines, a última linha termina em "…". Resultado em wrapBuf. */
    private final java.util.ArrayList<String> wrapBuf = new java.util.ArrayList<>();

    /** Corta o texto com reticências para caber em w px (o tamanho do texto já deve estar em tp). */
    String cut(String s, float w) {
        if (tp.measureText(s) <= w) return s;
        int n = s.length();
        while (n > 1 && tp.measureText(s.substring(0, n) + "…") > w) n--;
        return s.substring(0, n) + "…";
    }

    int wrap(String s, float w, float size, int maxLines) {
        wrapBuf.clear(); tp.setTextSize(size * dp);
        String[] words = s.split(" ");
        StringBuilder line = new StringBuilder();
        for (int i = 0; i < words.length; i++) {
            int len = line.length();
            if (len > 0) line.append(' ');
            line.append(words[i]);
            if (len > 0 && tp.measureText(line.toString()) > w) {
                line.setLength(len);                                   // a palavra não coube: fica para a próxima linha
                if (wrapBuf.size() == maxLines - 1) {                  // última linha permitida: junta o resto e corta
                    for (int k = i; k < words.length; k++) line.append(' ').append(words[k]);
                    wrapBuf.add(cut(line.toString(), w));
                    return wrapBuf.size();
                }
                wrapBuf.add(line.toString()); line.setLength(0); line.append(words[i]);
            }
        }
        if (line.length() > 0) wrapBuf.add(cut(line.toString(), w));
        return wrapBuf.size();
    }

    /** Parágrafo com quebra de linha; devolve o y da próxima linha. */
    float para(Canvas c, String s, float x, float y, float w, float size, int color, int maxLines) {
        int n = wrap(s, w, size, maxLines);
        for (int i = 0; i < n; i++) { text(c, wrapBuf.get(i), x, y, size, color, Paint.Align.LEFT); y += size * 1.32f * dp; }
        return y;
    }

    int[] carList() { return pickMode == 0 ? Catalog.STARTER_CARS : Catalog.ORDER; }

    /** Painel de informações: o conteúdo (desenhado a partir de (0,0), em dp) encolhe se não couber na altura disponível. */
    private float panelScale(float contentDp, float availPx) { return Math.min(1f, availPx / (contentDp * dp)); }

    float carZoom = 1f;          // zoom da prévia na escolha de veículo (1x a 3x)
    boolean zoomDrag;
    /** Área da barra de zoom (lado esquerdo): {x0, y0, x1, y1} em px da interface. */
    float[] zoomBar() { return new float[]{0, 62 * dp, 26 * dp, H - 40 * dp}; }
    void setZoomFromY(float y) {
        float[] z = zoomBar(); float t = (y - (z[1] + 10 * dp)) / (z[3] - z[1] - 20 * dp);
        carZoom = 3f - 2f * Math.max(0f, Math.min(1f, t));
    }

    /** Prévia em escala real: o veículo aparece no mesmo tamanho que tem na corrida (vezes o zoom), sem encolher para caber. */
    void turntableScaled(Canvas c, float cx, float cy, Loadout l) {
        float scale = rd.baseS / ts * 1.9f * carZoom, r = scale * 4.0f;
        p.setStyle(Paint.Style.FILL); p.setColor(0x66000000); c.drawOval(rr(cx - r, cy - r * 0.5f + scale * 0.3f, cx + r, cy + r * 0.5f + scale * 0.6f), p);
        p.setColor(0x33FF8A65); c.drawOval(rr(cx - r * 0.86f, cy - r * 0.43f + scale * 0.3f, cx + r * 0.86f, cy + r * 0.43f + scale * 0.4f), p);
        carAt(c, cx, cy + scale * 0.6f, scale, turn, l);
    }

    void drawPickCar(Canvas c) {
        int[] list = carList();
        pickIdx = Math.max(0, Math.min(list.length - 1, pickIdx));
        int ci = list[pickIdx]; Catalog.Chassis ch = Catalog.CHASSIS[ci];
        boolean starter = pickMode == 0;
        float lw = W * 0.62f, bh = 42 * dp, g = 8 * dp;
        text(c, starter ? "ESCOLHA SEU CARRO" : "CONCESSIONÁRIA", 4 * dp, 28 * dp, 24, 0xFFFFFFFF, Paint.Align.LEFT);
        textFit(c, starter ? "Passo 2/3: carro (grátis)" : "Seu dinheiro: " + money(save.cash), 4 * dp, 48 * dp, 13, starter ? 0xFFFFAB91 : 0xFF69F0AE, Paint.Align.LEFT, lw - 8 * dp);
        // prévia: carro sem armas extras
        Loadout l = new Loadout(); l.chassis = ci;
        if (starter) { l.weapon[0] = -1; l.weapon[3] = -1; }
        else { for (int i = 0; i < 4; i++) { l.weapon[i] = save.lo.weapon[i]; l.wlvl[i] = save.lo.wlvl[i]; } System.arraycopy(save.partLvl[ci], 0, l.part, 0, 6); }
        float cy = H * 0.52f, ab = 46 * dp;
        c.save(); c.clipRect(0, 0, lw, H);
        turntableScaled(c, lw * 0.5f, cy + H * 0.08f, l);
        c.restore();
        // barra de zoom discreta, na borda esquerda
        float[] zb = zoomBar(); float zx = 12 * dp, zt = zb[1] + 10 * dp, zbm = zb[3] - 10 * dp, kn = zt + (3f - carZoom) / 2f * (zbm - zt);
        p.setStyle(Paint.Style.FILL); p.setColor(0x44FFFFFF); c.drawRoundRect(rr(zx - 2 * dp, zt, zx + 2 * dp, zbm), 2 * dp, 2 * dp, p);
        p.setColor(zoomDrag ? 0xCCFF8A65 : 0x88FF8A65); c.drawCircle(zx, kn, 7 * dp, p);
        if (button(c, "◀", 30 * dp, cy - ab / 2, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + list.length - 1) % list.length;
        if (button(c, "▶", lw - ab, cy - ab / 2, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + 1) % list.length;
        text(c, (pickIdx + 1) + " / " + list.length, lw * 0.5f, H - 12 * dp, 14, 0xFFB0BEC5, Paint.Align.CENTER);
        // painel de dados
        float px = lw + 4 * dp, pw = W - px, ph = H - bh - g, pad = 12 * dp, iw = pw - 2 * pad;
        panel(c, px, 0, pw, ph);
        boolean locked = !starter && ch.unlock > save.maxPlanet;
        int dl = wrap(classDesc(ch), iw, 12, 4);
        float k = panelScale(158 + dl * 15.84f, ph - 2 * pad);
        c.save(); c.translate(px + pad, pad); c.scale(k, k); probeXform(k, px + pad, pad);
        float y = 22 * dp;
        textFit(c, ch.name, 0, y, 22, locked ? 0xFF9E9E9E : 0xFFFFFFFF, Paint.Align.LEFT, iw / k); y += 20 * dp;
        textFit(c, ch.kind.toUpperCase(), 0, y, 12.5f, 0xFFFF8A65, Paint.Align.LEFT, iw / k); y += 16 * dp;
        y = para(c, classDesc(ch), 0, y, iw / k, 12, 0xFFE0E0E0, 4) - 6 * dp;
        Car t = new Car(9, "t", l, 0);
        float iwk = iw / k;
        bar(c, "Velocidade", (t.baseSpeed - 34f) / 15f, 0, y, iwk, 0xFFFF7043); y += 18 * dp;
        bar(c, "Aceleração", t.accel / 22f, 0, y, iwk, 0xFFFFCA28); y += 18 * dp;
        bar(c, "Controle", (t.turn - 1.7f) / 1.15f, 0, y, iwk, 0xFF66BB6A); y += 18 * dp;
        bar(c, "Blindagem", (t.maxHp - 80f) / 130f, 0, y, iwk, 0xFF42A5F5); y += 18 * dp;
        bar(c, "Terreno", ch.surfRes / 0.9f, 0, y, iwk, 0xFFAB47BC); y += 18 * dp;
        textFit(c, "HP " + (int) t.maxHp + "  •  munição x" + (ch.tier == 1 ? "1" : ch.tier == 2 ? "1,5" : "2"), 0, y + 12 * dp, 12, 0xFFB0BEC5, Paint.Align.LEFT, iwk);
        c.restore(); probeXform(1f, 0, 0);
        // ações
        float by = H - bh, bw = Math.min(250 * dp, pw * 0.62f);
        if (button(c, "VOLTAR", px, by, pw - bw - 8 * dp, bh, 0xFF455A64)) { if (starter) { pilotNew = true; pilotView = -1; go(St.PILOT); } else go(St.WORKSHOP); }
        float bx = px + pw - bw;
        if (starter) {
            if (button(c, "ESCOLHER ▶", bx, by, bw, bh, 0xFFD84315)) { pickCar = ci; pickIdx = 0; go(St.PICK_WEAPON); }
            return;
        }
        boolean owned = save.ownChassis[ci], using = save.lo.chassis == ci;
        if (using) button(c, "EM USO", bx, by, bw, bh, 0xFF2E7D32);
        else if (owned) { if (button(c, "USAR ESTE", bx, by, bw, bh, 0xFF1565C0)) { save.lo.chassis = ci; save.sync(); save.save(); toast(ch.name + " pronto na oficina"); } }
        else if (locked) button(c, "🔒 PLANETA " + (ch.unlock + 1), bx, by, bw, bh, 0xFF424242);
        else if (button(c, "COMPRAR " + money(ch.price), bx, by, bw, bh, save.cash >= ch.price ? 0xFFEF6C00 : 0xFF6D4C41)) {
            if (save.cash < ch.price) toast("Dinheiro insuficiente");
            else confirm("Comprar " + ch.name + " por " + money(ch.price) + "?", () -> {
                if (save.cash < ch.price || save.ownChassis[ci]) return;
                save.cash -= ch.price; save.ownChassis[ci] = true; save.lo.chassis = ci; save.sync(); save.save(); toast(ch.name + " comprado!");
            });
        }
    }

    /** Opções da tela de arma: {categoria, arma}. */
    int[][] weaponList() {
        if (pickMode == 0) return Catalog.STARTER_WEAPONS;
        int cat = wpSlot;
        int[][] r = new int[Catalog.WEAPONS[cat].length][];
        for (int i = 0; i < r.length; i++) r[i] = new int[]{cat, i};
        return r;
    }

    void drawPickWeapon(Canvas c) {
        int[][] list = weaponList();
        pickIdx = Math.max(0, Math.min(list.length - 1, pickIdx));
        int cat = list[pickIdx][0], wi = list[pickIdx][1];
        Catalog.Weapon wd = Catalog.WEAPONS[cat][wi];
        boolean starter = pickMode == 0;
        boolean empty = !starter && save.lo.weapon[cat] < 0;
        float bh = 42 * dp, g = 8 * dp;
        textFit(c, starter ? "ESCOLHA SUA ARMA" : (empty ? "ACRESCENTAR ARMA" : "TROCAR ARMA") + " — " + Catalog.WEAPON_CAT[cat].toUpperCase(), 4 * dp, 28 * dp, 24, 0xFFFFFFFF, Paint.Align.LEFT, W - 8 * dp);
        textFit(c, starter ? "Passo 3/3: arma (grátis)" : "Seu dinheiro: " + money(save.cash), 4 * dp, 46 * dp, 13, starter ? 0xFFFFAB91 : 0xFF69F0AE, Paint.Align.LEFT, W - 8 * dp);
        // fichas de seleção
        float cx = 2 * dp, cy = 54 * dp, chh = 30 * dp, cwid = Math.min(170 * dp, (W - 4 * dp) / list.length - 6 * dp);
        for (int i = 0; i < list.length; i++) {
            String nm = Catalog.WEAPONS[list[i][0]][list[i][1]].name;
            if (button(c, nm, cx + i * (cwid + 6 * dp), cy, cwid, chh, i == pickIdx ? 0xFFD84315 : 0xFF37474F)) pickIdx = i;
        }
        float lw = W * 0.5f, topY = cy + chh + 6 * dp, botY = H - bh - g;
        Loadout l = new Loadout();
        if (starter) { l.chassis = pickCar; l.weapon[0] = -1; l.weapon[3] = -1; l.weapon[cat] = wi; }
        else { l = save.lo.copy(); l.weapon[cat] = wi; l.wlvl[cat] = save.wLvl[cat][wi]; }
        float mid = topY + (botY - topY) * 0.55f, ab = 46 * dp;
        turntable(c, lw * 0.5f, mid, Math.min(H / 14f, lw / 8.5f), l, topY - 2 * dp, H - 4 * dp);
        if (button(c, "◀", 0, mid - ab / 2, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + list.length - 1) % list.length;
        if (button(c, "▶", lw - ab, mid - ab / 2, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + 1) % list.length;
        float px = lw + 4 * dp, pw = W - px, ph = botY - topY, pad = 12 * dp, iw = pw - 2 * pad;
        panel(c, px, topY, pw, ph);
        int lvl = starter ? 0 : save.wLvl[cat][wi];
        int dl = wrap(Catalog.WEAPON_DESC[cat][wi], iw, 12, 4);
        float k = panelScale(54 + dl * 15.84f + 3 * 17 + (starter ? 0 : 16) + 6, ph - 2 * pad);
        c.save(); c.translate(px + pad, topY + pad); c.scale(k, k); probeXform(k, px + pad, topY + pad);
        float y = 18 * dp;
        text(c, wd.name, 0, y, 20, 0xFFFFFFFF, Paint.Align.LEFT); y += 18 * dp;
        text(c, slotName(cat).toUpperCase(), 0, y, 12, 0xFFFF8A65, Paint.Align.LEFT); y += 18 * dp;
        y = para(c, Catalog.WEAPON_DESC[cat][wi], 0, y, iw / k, 12, 0xFFE0E0E0, 4) + 2 * dp;
        if (wd.dmg > 0) text(c, "Dano: " + Math.round(wd.dmg * Catalog.wDmgMul(lvl)) + (cat == 0 ? " por tiro" : ""), 0, y, 13, 0xFFFFCC80, Paint.Align.LEFT);
        else text(c, "Dano: — (efeito especial)", 0, y, 13, 0xFFFFCC80, Paint.Align.LEFT);
        y += 17 * dp;
        text(c, String.format(Locale.US, "Recarga: %.2f s", wd.cooldown * Catalog.wCdMul(lvl)), 0, y, 13, 0xFFB3E5FC, Paint.Align.LEFT); y += 17 * dp;
        text(c, cat == 3 ? "Carga: " + (wd.ammo + Catalog.wAmmoBonus(cat, wi, lvl)) + " por corrida" : "Munição: " + (wd.ammo + Catalog.wAmmoBonus(cat, wi, lvl)) + " por volta", 0, y, 13, 0xFFC5E1A5, Paint.Align.LEFT); y += 17 * dp;
        if (!starter) text(c, "Nível " + (lvl + 1) + "/" + (Catalog.WEAPON_MAX_LVL + 1) + " — melhore na oficina", 0, y, 12, 0xFFB0BEC5, Paint.Align.LEFT);
        c.restore(); probeXform(1f, 0, 0);
        float by = H - bh, bw = Math.min(260 * dp, pw * 0.64f), bx = px + pw - bw;
        if (button(c, "VOLTAR", px, by, pw - bw - 8 * dp, bh, 0xFF455A64)) { if (starter) { pickIdx = 0; go(St.PICK_CAR); } else go(St.WORKSHOP); }
        if (starter) {
            if (button(c, "COMEÇAR ▶", bx, by, bw, bh, 0xFFD84315)) {
                save.choose(pickCar, cat, wi);
                toast("Carro e arma prontos. Boa sorte, " + save.name + "!");
                openWorkshop(true);
            }
            return;
        }
        boolean owned = save.ownWeapon[cat][wi], equipped = save.lo.weapon[cat] == wi;
        int price = Catalog.weaponBuyPrice(cat, wi);
        if (equipped) button(c, "EQUIPADA", bx, by, bw, bh, 0xFF2E7D32);
        else if (owned) { if (button(c, "EQUIPAR", bx, by, bw, bh, 0xFF1565C0)) { save.lo.weapon[cat] = wi; save.sync(); save.save(); go(St.WORKSHOP); } }
        else if (button(c, (empty ? "ACRESCENTAR " : "COMPRAR ") + money(price), bx, by, bw, bh, save.cash >= price ? 0xFFEF6C00 : 0xFF6D4C41)) {
            if (save.cash < price) toast("Dinheiro insuficiente");
            else { save.cash -= price; save.ownWeapon[cat][wi] = true; save.lo.weapon[cat] = wi; save.sync(); save.save(); toast(wd.name + " instalada!"); go(St.WORKSHOP); }
        }
    }

    static final int[] UPG_CATS = {Catalog.ENGINE, Catalog.SUSP, Catalog.BRAKES, Catalog.AERO, Catalog.ARMOR};

    // alturas (dp) dos itens da lista da oficina
    static final float WS_HEAD = 26, WS_WEAPON = 78, WS_PART = 70, WS_TIRE = 96, WS_GAP = 6;

    void drawWorkshop(Canvas c) {
        save.sync();
        float lw = Math.max(210 * dp, W * 0.34f);
        text(c, save.sandbox ? "ORÇAM." : "OFICINA", 4 * dp, 30 * dp, save.sandbox ? 18 : 24, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, money(save.cash), lw - 6 * dp, 30 * dp, 19, 0xFF69F0AE, Paint.Align.RIGHT);
        if (preRace) textFit(c, "Próxima: " + Catalog.PLANETS[save.planet].name + " — corrida " + (save.race + 1) + "/" + Catalog.racesIn(save.div), 4 * dp, 48 * dp, 12, 0xFFFFD54F, Paint.Align.LEFT, lw - 8 * dp);
        Catalog.Chassis ch = save.lo.ch();
        // botões embaixo da coluna esquerda; o carro e o radar ocupam o que sobra
        float bh1 = 36 * dp, bh2 = 40 * dp, gg = 6 * dp, bx = 2 * dp, bw = lw - 8 * dp, half = (bw - 6 * dp) / 2;
        float yB = H - bh2, yA = yB - gg - bh1, top = 56 * dp, room = yA - 6 * dp - top;
        boolean radar = room >= 250 * dp;       // o radar só aparece em telas altas
        float cy = radar ? top + room * 0.26f : top + room * 0.40f, nameY = radar ? top + room * 0.50f : yA - 12 * dp;
        turntable(c, lw * 0.5f, cy, Math.min(H / 17f, lw / 9f), save.lo, top, nameY - 15 * dp);
        textFit(c, ch.name + " (" + ch.kind + ")", lw * 0.5f, nameY, 15, 0xFFFFFFFF, Paint.Align.CENTER, lw - 8 * dp);
        if (radar) drawRadar(c, lw * 0.5f, top + room * 0.76f, Math.min(lw * 0.22f, room * 0.15f));
        if (button(c, "TROCAR CARRO", bx, yA, bw, bh1, 0xFF6A1B9A)) { pickMode = 1; pickIdx = indexOf(Catalog.ORDER, save.lo.chassis); go(St.PICK_CAR); }
        if (save.sandbox) {
            if (button(c, "PRONTO", bx, yB, bw, bh2, 0xFF2E7D32)) { save.sync(); if (net != null) net.setLoadout(save.lo.copy()); go(St.LOBBY); }
        } else if (preRace) {
            float vw = bw * 0.38f;
            if (button(c, "VOLTAR", bx, yB, vw, bh2, 0xFF455A64)) { save.save(); go(St.CAMPAIGN); }
            if (button(c, "LARGAR! ▶", bx + vw + 6 * dp, yB, bw - vw - 6 * dp, bh2, 0xFFD84315)) { save.save(); startRace(0); }
        } else {
            if (button(c, "TESTAR", bx, yB, half, bh2, 0xFF00897B)) { save.save(); startRace(1); }
            if (button(c, "VOLTAR", bx + half + 6 * dp, yB, half, bh2, 0xFF455A64)) { save.save(); go(St.MENU); }
        }
        // lista de armas e upgrades (rola com o dedo)
        float tx = lw + 6 * dp, rw = W - tx - 8 * dp;
        float total = (2 * WS_HEAD + 4 * WS_WEAPON + 5 * WS_PART + WS_TIRE + 10 * WS_GAP + 4) * dp;
        maxScroll = Math.max(0, total - H);
        scroll = Math.max(0, Math.min(maxScroll, scroll));
        c.save(); c.clipRect(tx - 2 * dp, 0, W, H); c.translate(0, -scroll); inList = true;
        float y = 2 * dp;
        textFit(c, "ARMAS (" + save.weaponCount() + "/3) — acrescentar arma é pago", tx + 4 * dp, y + 19 * dp, 14, 0xFFFF8A65, Paint.Align.LEFT, rw - 8 * dp); y += WS_HEAD * dp;
        for (int cat = 0; cat < 4; cat++) { weaponRow(c, tx, y, rw, WS_WEAPON * dp, cat); y += (WS_WEAPON + WS_GAP) * dp; }
        text(c, "UPGRADES DO CARRO — " + ch.name, tx + 4 * dp, y + 19 * dp, 14, 0xFFFF8A65, Paint.Align.LEFT); y += WS_HEAD * dp;
        for (int cat : UPG_CATS) { partRow(c, tx, y, rw, WS_PART * dp, cat); y += (WS_PART + WS_GAP) * dp; }
        tireRow(c, tx, y, rw, WS_TIRE * dp);
        inList = false; c.restore();
        if (maxScroll > 0) {   // barra de rolagem: avisa que a lista continua
            float th = Math.max(28 * dp, H * H / (H + maxScroll)), tyy = (H - th) * scroll / maxScroll;
            p.setStyle(Paint.Style.FILL); p.setColor(0x66FFFFFF); c.drawRoundRect(rr(W - 5 * dp, tyy, W - 2 * dp, tyy + th), 2 * dp, 2 * dp, p);
        }
    }

    static int indexOf(int[] a, int v) { for (int i = 0; i < a.length; i++) if (a[i] == v) return i; return 0; }

    void rowBg(Canvas c, float x, float y, float w, float h, boolean hi) {
        p.setStyle(Paint.Style.FILL); p.setColor(hi ? 0xFF22301F : 0xFF1E1E26); c.drawRoundRect(rr(x, y, x + w, y + h), 10 * dp, 10 * dp, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(0xFF3A3A48); c.drawRoundRect(rr(x, y, x + w, y + h), 10 * dp, 10 * dp, p);
    }

    /** Pontos de nível (●●○○). */
    void pips(Canvas c, float x, float y, int lvl, int max) {
        p.setStyle(Paint.Style.FILL);
        for (int i = 0; i < max; i++) { p.setColor(i <= lvl ? 0xFFFFC107 : 0xFF424242); c.drawRoundRect(rr(x + i * 16 * dp, y, x + i * 16 * dp + 12 * dp, y + 6 * dp), 3 * dp, 3 * dp, p); }
    }

    static final float ROW_BTN_W = 112, ROW_BTN_H = 30;

    void partRow(Canvas c, float x, float y, float w, float h, int cat) {
        int lvl = save.partLvl[save.lo.chassis][cat];
        Catalog.Part[] ps = Catalog.PARTS[cat];
        rowBg(c, x, y, w, h, false);
        float bw = ROW_BTN_W * dp, bh = ROW_BTN_H * dp, bx = x + w - bw - 8 * dp, tw = bx - (x + 12 * dp) - 8 * dp;
        textFit(c, Catalog.PART_CAT[cat] + ": " + ps[lvl].name, x + 12 * dp, y + 22 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT, tw);
        pips(c, x + 12 * dp, y + 30 * dp, lvl, ps.length);
        boolean max = lvl >= ps.length - 1;
        para(c, max ? "Nível máximo" : "Próximo: " + ps[lvl + 1].name + " — " + partInfo(cat, ps[lvl + 1]), x + 12 * dp, y + 50 * dp, tw, 11, 0xFFB0BEC5, 2);
        if (max) { buttonAt(c, "MÁXIMO", bx, y + (h - bh) / 2, bw, bh, 0xFF2E7D32); return; }
        int price = ps[lvl + 1].price;
        if (buttonAt(c, "MELHORAR " + money(price), bx, y + (h - bh) / 2, bw, bh, save.cash >= price ? 0xFFEF6C00 : 0xFF6D4C41)) {
            if (save.cash < price) toast("Dinheiro insuficiente");
            else { save.cash -= price; save.partLvl[save.lo.chassis][cat] = lvl + 1; save.sync(); save.save(); toast(Catalog.PART_CAT[cat] + " melhorado!"); }
        }
    }

    static final String[] TIRE_SHORT = {"Slick", "Off-Road", "Spike", "Lama", "Mag"};

    void tireRow(Canvas c, float x, float y, float w, float h) {
        int ci = save.lo.chassis, cur = save.partLvl[ci][Catalog.TIRES];
        Catalog.Part[] ps = Catalog.PARTS[Catalog.TIRES];
        rowBg(c, x, y, w, h, false);
        text(c, "Pneus: " + ps[cur].name, x + 12 * dp, y + 22 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT);
        para(c, partInfo(Catalog.TIRES, ps[cur]), x + 12 * dp, y + 40 * dp, w - 24 * dp, 11, 0xFFB0BEC5, 2);
        float cw = Math.min(120 * dp, (w - 24 * dp) / ps.length - 6 * dp), cy = y + h - 36 * dp;
        for (int i = 0; i < ps.length; i++) {
            boolean own = (save.tireOwn[ci] & (1 << i)) != 0;
            String lab = TIRE_SHORT[i] + (i == cur ? " ✓" : own ? "" : " " + money(ps[i].price));
            if (buttonAt(c, lab, x + 12 * dp + i * (cw + 6 * dp), cy, cw, 30 * dp, i == cur ? 0xFF2E7D32 : own ? 0xFF1565C0 : 0xFF5D4037) && i != cur) {
                if (!own) { if (save.cash < ps[i].price) { toast("Dinheiro insuficiente"); continue; } save.cash -= ps[i].price; save.tireOwn[ci] |= 1 << i; }
                save.partLvl[ci][Catalog.TIRES] = i; save.sync(); save.save();
            }
        }
    }

    void weaponRow(Canvas c, float x, float y, float w, float h, int cat) {
        int wi = save.lo.weapon[cat];
        rowBg(c, x, y, w, h, wi >= 0);
        float bw = ROW_BTN_W * dp, bh = ROW_BTN_H * dp, bx = x + w - bw - 8 * dp, tw = bx - (x + 12 * dp) - 8 * dp;
        if (wi < 0) {
            textFit(c, Catalog.WEAPON_CAT[cat] + ": vazio", x + 12 * dp, y + 26 * dp, 15, 0xFF9E9E9E, Paint.Align.LEFT, tw);
            para(c, cat == 0 ? "Metralhadora no capô: M60 ou Vulcan .50 BMG (simples ou dupla)" : cat == 1 ? "No teto: mísseis, morteiro ou EMP" : cat == 2 ? "No engate: minas, óleo, napalm ou flak" : "Nitro ou propulsores de salto", x + 12 * dp, y + 46 * dp, tw, 11.5f, 0xFFB0BEC5, 2);
            if (buttonAt(c, "+ ACRESCENTAR", bx, y + (h - bh) / 2, bw, bh, 0xFFEF6C00)) { pickMode = 1; wpSlot = cat; pickIdx = 0; go(St.PICK_WEAPON); }
            return;
        }
        Catalog.Weapon wd = Catalog.WEAPONS[cat][wi];
        int lvl = save.wLvl[cat][wi];
        textFit(c, Catalog.WEAPON_CAT[cat] + ": " + wd.name, x + 12 * dp, y + 22 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT, tw);
        pips(c, x + 12 * dp, y + 30 * dp, lvl, Catalog.WEAPON_MAX_LVL + 1);
        boolean max = lvl >= Catalog.WEAPON_MAX_LVL;
        String eff;
        if (cat == Catalog.UTILITY || wd.dmg <= 0) {
            eff = "Nível " + (lvl + 1) + ": recarga -" + Math.round((1 - Catalog.wCdMul(lvl)) * 100) + "%" + (Catalog.wAmmoBonus(cat, wi, lvl) > 0 ? ", +" + Catalog.wAmmoBonus(cat, wi, lvl) + (cat == Catalog.UTILITY ? " carga" : " munição") : "");
            if (lvl < Catalog.WEAPON_MAX_LVL) eff += "  →  próximo: recarga -" + Math.round((1 - Catalog.wCdMul(lvl + 1)) * 100) + "%" + (Catalog.wAmmoBonus(cat, wi, lvl + 1) > Catalog.wAmmoBonus(cat, wi, lvl) ? ", +" + (Catalog.wAmmoBonus(cat, wi, lvl + 1) - Catalog.wAmmoBonus(cat, wi, lvl)) + (cat == Catalog.UTILITY ? " carga" : " munição") : "");
        } else eff = "Nível " + (lvl + 1) + ": dano +" + Math.round((Catalog.wDmgMul(lvl) - 1) * 100) + "%, recarga -" + Math.round((1 - Catalog.wCdMul(lvl)) * 100) + "%"
                + (Catalog.wAmmoBonus(cat, wi, lvl) > 0 ? ", +" + Catalog.wAmmoBonus(cat, wi, lvl) + " munição" : "");
        if (!max && cat != Catalog.UTILITY && wd.dmg > 0) eff += "  →  próximo: dano +" + Math.round((Catalog.wDmgMul(lvl + 1) - 1) * 100) + "%";
        para(c, eff, x + 12 * dp, y + 52 * dp, tw, 11, 0xFFB0BEC5, 2);
        float by1 = y + 8 * dp, by2 = y + h - 8 * dp - bh;       // dois botões empilhados à direita
        if (buttonAt(c, "TROCAR", bx, by1, bw, bh, 0xFF37474F)) { pickMode = 1; wpSlot = cat; pickIdx = wi; go(St.PICK_WEAPON); }
        if (max) { buttonAt(c, "MÁXIMO", bx, by2, bw, bh, 0xFF2E7D32); return; }
        int price = Catalog.weaponUpgradePrice(cat, wi, lvl + 1);
        if (buttonAt(c, "MELHORAR " + money(price), bx, by2, bw, bh, save.cash >= price ? 0xFFEF6C00 : 0xFF6D4C41)) {
            if (save.cash < price) toast("Dinheiro insuficiente");
            else { save.cash -= price; save.wLvl[cat][wi] = lvl + 1; save.sync(); save.save(); toast(wd.name + " nível " + (lvl + 2) + "!"); }
        }
    }

    /** Botão dentro de uma lista rolada (o canvas já está transladado por -scroll). */
    boolean buttonAt(Canvas c, String label, float x, float y, float w, float h, int color) {
        float ty = tapY; boolean inList = tapX >= 0;
        if (inList) tapY = ty + scroll;           // converte o toque para o espaço da lista
        boolean hit = button(c, label, x, y, w, h, color);
        if (!hit && inList && tapX >= 0) tapY = ty;
        return hit;
    }

    String partInfo(int cat, Catalog.Part pt) {
        switch (cat) {
            case Catalog.ENGINE: return (int) pt.v[3] + " cv  Torque " + (int) pt.v[0] + "  Vel máx. +" + (int) pt.v[1] + "  Nitro +" + (int) (pt.v[2] * 100) + "%";
            case Catalog.SUSP: return "Amortecimento " + (int) (pt.v[0] * 100) + "%  Anti-rolagem " + (int) (pt.v[1] * 100) + "%";
            case Catalog.TIRES: return "Aderência " + pt.v[0] + "  Asfalto " + (int) (pt.v[2] * 100) + "%  Gelo " + (int) (pt.v[3] * 100) + "%  Lama " + (int) (pt.v[4] * 100) + "%";
            case Catalog.BRAKES: return "Frenagem " + (int) pt.v[0] + "  Entrada em curva +" + (int) (pt.v[1] * 100) + "%";
            case Catalog.AERO: return "Downforce " + (int) (pt.v[0] * 100) + "%  Arrasto " + (int) (pt.v[1] * 100) + "%";
            default: return "+" + (int) pt.v[0] + " HP  Cinético -" + (int) (pt.v[1] * 100) + "%  Explosivo -" + (int) (pt.v[2] * 100) + "%";
        }
    }

    void drawRadar(Canvas c, float cx, float cy, float r) {
        Car t = new Car(9, "t", save.lo.copy(), 0);
        float spd = (t.baseSpeed - 32f) / 28f, acc = t.accel / 26f, hnd = (t.latGrip * 0.5f + t.downforce * 0.5f + t.turn * 0.2f - 0.2f) / 1.6f;
        float brk = (t.brakeDecel - 20f) / 36f, arm = (t.maxHp - 90f) / 240f;
        float fp = 0; Loadout l = save.lo;
        fp += l.weapon[0] < 0 ? 0f : l.weapon[0] == 0 ? 0.25f : l.weapon[0] == 1 ? 0.45f : 0.6f;
        if (l.weapon[1] >= 0) fp += 0.25f; if (l.weapon[2] >= 0) fp += 0.2f; if (l.weapon[3] >= 0) fp += 0.1f;
        float[] v = {spd, acc, hnd, brk, arm, fp};
        String[] lab = {"Vel", "Acel", "Grip", "Freio", "Armadura", "Fogo"};
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.2f * dp);
        for (int ring = 1; ring <= 4; ring++) {
            path.rewind();
            for (int i = 0; i < 6; i++) { double a = -Math.PI / 2 + i * Math.PI / 3; float rr = r * ring / 4f; float x = cx + (float) Math.cos(a) * rr, y = cy + (float) Math.sin(a) * rr; if (i == 0) path.moveTo(x, y); else path.lineTo(x, y); }
            path.close(); p.setColor(0x44FFFFFF); c.drawPath(path, p);
        }
        path.rewind();
        for (int i = 0; i < 6; i++) {
            double a = -Math.PI / 2 + i * Math.PI / 3; float rr = r * Math.max(0.08f, Math.min(1f, v[i]));
            float x = cx + (float) Math.cos(a) * rr, y = cy + (float) Math.sin(a) * rr; if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
            text(c, lab[i], cx + (float) Math.cos(a) * (r + 14 * dp), cy + (float) Math.sin(a) * (r + 12 * dp) + 4 * dp, 10.5f, 0xFFCFD8DC, Paint.Align.CENTER);
        }
        path.close(); p.setStyle(Paint.Style.FILL); p.setColor(0x88FF5722); c.drawPath(path, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(0xFFFF8A65); c.drawPath(path, p);
    }

    // ---------------------------------------------------------------- CONFIGURAÇÕES
    static final String[] CTRL = {"Botões (clássico)", "Joystick flutuante", "Inclinação (acelerômetro)"};

    void drawSettings(Canvas c) {
        text(c, "CONFIGURAÇÕES", 4 * dp, 30 * dp, 26, 0xFFFFFFFF, Paint.Align.LEFT);
                // grade de 2 colunas × 5 linhas: tudo cabe sem rolar, mesmo com 320 dp de altura
        float x = 4 * dp, w = W - 8 * dp, g = 8 * dp, half = (w - g) / 2, y = 44 * dp;
        float rh = Math.max(34 * dp, Math.min(44 * dp, (H - y - 44 * dp - 4 * g) / 5f));
        if (button(c, "Nome: " + save.name, x, y, half, rh, 0xFF37474F)) prompt("Seu nome", save.name, s -> { if (!s.isEmpty()) { save.name = s.substring(0, Math.min(14, s.length())); save.save(); } });
        if (button(c, "Controle: " + CTRL[save.control], x + half + g, y, half, rh, 0xFF37474F)) { save.control = (save.control + 1) % 3; save.save(); }
        y += rh + g;
        if (button(c, "Gás: " + (save.autoGas ? "AUTO" : "BOTÃO"), x, y, half, rh, 0xFF37474F)) { save.autoGas = !save.autoGas; save.save(); }
        if (button(c, "Voz: " + (save.voice ? "SIM" : "NÃO"), x + half + g, y, half, rh, 0xFF37474F)) { save.voice = !save.voice; ann.voiceOn = save.voice; save.save(); }
        y += rh + g;
        if (button(c, "Música: " + (int) (save.musicVol * 100) + "%", x, y, half, rh, 0xFF37474F)) { save.musicVol = save.musicVol >= 0.95f ? 0f : save.musicVol + 0.15f; music.setVolume(save.musicVol); save.save(); }
        if (button(c, "Efeitos: " + (int) (save.sfxVol * 100) + "%", x + half + g, y, half, rh, 0xFF37474F)) { save.sfxVol = save.sfxVol >= 0.95f ? 0f : save.sfxVol + 0.2f; audio.sfxVol = save.sfxVol; save.save(); }
        y += rh + g;
        if (button(c, "Interface: " + ScreenInfo.USER_NAME[save.uiSize], x, y, half, rh, 0xFF37474F)) { save.uiSize = (save.uiSize + 1) % 3; save.save(); applyScreen(getWidth(), getHeight()); }
        if (button(c, "Relay: " + (save.relayHost.isEmpty() ? "—" : save.relayHost), x + half + g, y, half, rh, 0xFF37474F)) prompt("Endereço do relay (ex.: meuservidor.com ou 1.2.3.4:5000)", save.relayHost, s -> { save.relayHost = s.trim(); save.save(); });
        y += rh + g;
        if (button(c, "VOLTAR", x, y, half, rh, 0xFF455A64)) { save.save(); go(St.MENU); }
        if (button(c, "Apagar tudo", x + half + g, y, half, rh, 0xFF8E0000)) confirm("Apagar todo o progresso?", () -> { save.resetProgress(); save.sync(); save.save(); go(St.MENU); });
        y += rh + g;
        textFit(c, "Trilha: rock nas corridas, Maximum Carnage e Biker Mice from Mars nos menus.", x, y + 8 * dp, 12, 0xFFB0BEC5, Paint.Align.LEFT, w);
        textFit(c, "Tela: " + scr.describe(), x, y + 23 * dp, 10.5f, 0xFF78909C, Paint.Align.LEFT, w);
    }

    interface Str { void run(String s); }

    void prompt(String title, String init, Str cb) {
        act.runOnUiThread(() -> {
            EditText et = new EditText(act); et.setText(init); et.setSingleLine(true);
            new AlertDialog.Builder(act).setTitle(title).setView(et).setPositiveButton("OK", (d, w) -> cb.run(et.getText().toString())).setNegativeButton("Cancelar", null).show();
        });
    }

    void confirm(String msg, Runnable ok) {
        act.runOnUiThread(() -> new AlertDialog.Builder(act).setMessage(msg).setPositiveButton("Sim", (d, w) -> ok.run()).setNegativeButton("Não", null).show());
    }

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

    void drawLobby(Canvas c) {
        text(c, "MULTIPLAYER — 1 a 4 aparelhos", 4 * dp, 28 * dp, 22, 0xFFFFFFFF, Paint.Align.LEFT);
        float x = 4 * dp, bw = Math.min(300 * dp, W * 0.44f), bh = 40 * dp, g = 8 * dp, y = 40 * dp;
        if (net == null) {
            text(c, "Wi-Fi local / hotspot (sem internet)", x, y + 12 * dp, 13, 0xFFB0BEC5, Paint.Align.LEFT); y += 18 * dp;
            if (button(c, "SALA LAN", x, y, bw, bh, 0xFF1565C0)) {
                net = NetSession.createHost(save.name, save.lo.copy(), save.planet, save.div, save.race, null, null); lobbyMode = 1; audioMulticast();
            }
            y += bh + g;
            text(c, "Online (código de sala via relay)", x, y + 12 * dp, 13, 0xFFB0BEC5, Paint.Align.LEFT); y += 18 * dp;
            if (button(c, "SALA ONLINE", x, y, bw, bh, 0xFF6A1B9A)) {
                if (save.relayHost.isEmpty()) { toast("Defina o servidor relay em Configurações"); }
                else { onlineCode = randomCode(); net = NetSession.createHost(save.name, save.lo.copy(), save.planet, save.div, save.race, save.relayHost, onlineCode); lobbyMode = 1; }
            }
            y += bh + g;
            if (button(c, "ENTRAR", x, y, bw, bh, 0xFF6A1B9A)) {
                if (save.relayHost.isEmpty()) toast("Defina o servidor relay em Configurações");
                else prompt("Código da sala (5 letras)", "", s -> { String code = s.trim().toUpperCase(); if (code.length() == 5) { net = NetSession.createClient(save.name, save.lo.copy(), null, save.relayHost, code); lobbyMode = 1; } });
            }
            y += bh + g;
            if (button(c, "VOLTAR", x, y, bw, bh, 0xFF455A64)) go(St.MENU);
            // salas LAN encontradas (as que não cabem na altura ficam de fora; a lista se atualiza sozinha)
            float lx = x + bw + 24 * dp, ly = 58 * dp, lwid = W - lx - 4 * dp, rowH = 46 * dp;
            textFit(c, "Salas encontradas na rede:", lx, ly, 15, 0xFFFFFFFF, Paint.Align.LEFT, lwid);
            List<Net.Beacon> l = disc != null ? disc.list() : new java.util.ArrayList<>();
            if (l.isEmpty()) text(c, "procurando…", lx, ly + 26 * dp, 14, 0xFF90A4AE, Paint.Align.LEFT);
            ly += 10 * dp;
            int rows = Math.max(1, (int) ((H - ly) / rowH));
            for (int i = 0; i < l.size() && i < rows; i++) {
                Net.Beacon b = l.get(i);
                if (button(c, "ENTRAR: " + b.name + "  (" + Catalog.PLANETS[Math.max(0, Math.min(5, b.planet))].name + ", " + b.players + "/4)", lx, ly, lwid, 40 * dp, 0xFF2E7D32)) {
                    net = NetSession.createClient(save.name, save.lo.copy(), b.host, null, null); lobbyMode = 1; audioMulticast();
                }
                ly += rowH;
            }
        } else {
            boolean host = net.host;
            textFit(c, host ? "Você é o HOST" + (net.tr != null && net.tr.relay ? " — código: " + onlineCode : "") : "Conectado à sala", x, 56 * dp, 17, 0xFFFFD54F, Paint.Align.LEFT, W * 0.6f);
            textFit(c, net.status, x, 74 * dp, 13, 0xFF90A4AE, Paint.Align.LEFT, W * 0.6f);
            float sy = 84 * dp, rowH = 44 * dp, gap = 6 * dp, sw = W * 0.6f;
            for (int i = 0; i < 4; i++) {
                float yy = sy + i * (rowH + gap);
                p.setStyle(Paint.Style.FILL); p.setColor(0xFF1E1E26); c.drawRoundRect(rr(x, yy, x + sw, yy + rowH), 10 * dp, 10 * dp, p);
                p.setColor(NetSession.SLOT_COLORS[i]); c.drawRect(x, yy + 8 * dp, x + 6 * dp, yy + rowH - 8 * dp, p);
                if (net.used[i]) {
                    textFit(c, net.names[i] + (i == 0 ? " (host)" : ""), x + 18 * dp, yy + 20 * dp, 16, 0xFFFFFFFF, Paint.Align.LEFT, sw - 110 * dp);
                    textFit(c, net.los[i] != null ? net.los[i].ch().name : "", x + 18 * dp, yy + 37 * dp, 12, 0xFFB0BEC5, Paint.Align.LEFT, sw - 110 * dp);
                    text(c, net.ready[i] ? "PRONTO" : "…", x + sw - 12 * dp, yy + 28 * dp, 13, net.ready[i] ? 0xFF69F0AE : 0xFF90A4AE, Paint.Align.RIGHT);
                } else text(c, "IA (robô)", x + 18 * dp, yy + 28 * dp, 15, 0xFF607D8B, Paint.Align.LEFT);
            }
            float bx = x + sw + 14 * dp, bw2 = W - bx - 4 * dp;
            float sh = 24 * dp, sg = 4 * dp;
            if (host) {
                textFit(c, "Planeta: " + Catalog.PLANETS[net.planet].name + " • " + Catalog.DIV_NAME[net.div], bx, 90 * dp, 13, 0xFFFFFFFF, Paint.Align.LEFT, bw2);
                if (button(c, "INICIAR", bx, 94 * dp, bw2, 36 * dp, 0xFFD84315)) { Race r = net.hostStart(4); net.race = r; startNetRace(r); }
                textFit(c, net.budget > 0 ? "ORÇAMENTO: " + money(net.budget) : "Orçamento: livre", bx, 140 * dp, 12, 0xFFFFD54F, Paint.Align.LEFT, bw2);
                float y1 = 146 * dp;
                float q = (bw2 - 3 * sg) / 4f;
                int cur = net.budget > 0 ? net.budget : 20000;
                int[] pv = {0, 10000, 50000, 100000}; String[] pn = {"Livre", "10k", "50k", "100k"};
                for (int k = 0; k < 4; k++) if (button(c, pn[k], bx + (q + sg) * k, y1, q, sh, net.budget == pv[k] ? 0xFF2E7D32 : 0xFF37474F)) net.setBudget(pv[k]);
                y1 += sh + sg;
                if (button(c, "-10k", bx, y1, q, sh, 0xFF455A64)) net.setBudget(Math.max(1000, cur - 10000));
                if (button(c, "-1k", bx + (q + sg), y1, q, sh, 0xFF455A64)) net.setBudget(Math.max(1000, cur - 1000));
                if (button(c, "+1k", bx + (q + sg) * 2, y1, q, sh, 0xFF455A64)) net.setBudget(Math.min(500000, cur + 1000));
                if (button(c, "+10k", bx + (q + sg) * 3, y1, q, sh, 0xFF455A64)) net.setBudget(Math.min(500000, cur + 10000));
                y1 += sh + sg + 2 * dp;
                if (net.budget > 0 && button(c, "MEU CARRO", bx, y1, bw2, 28 * dp, 0xFF00796B)) { save.sync(); go(St.WORKSHOP); }
            } else {
                if (button(c, net.ready[net.mySlot] ? "CANCELAR" : "PRONTO", bx, 98 * dp, bw2, 40 * dp, 0xFF2E7D32)) net.setReady(!net.ready[net.mySlot]);
                textFit(c, net.budget > 0 ? "ORÇAMENTO: " + money(net.budget) : "Orçamento: livre", bx, 156 * dp, 12, 0xFFFFD54F, Paint.Align.LEFT, bw2);
                if (net.budget > 0 && button(c, "MEU CARRO", bx, 164 * dp, bw2, 30 * dp, 0xFF00796B)) { save.sync(); go(St.WORKSHOP); }
                textFit(c, "Aguardando host…", bx, 208 * dp, 13, 0xFF90A4AE, Paint.Align.LEFT, bw2);
            }
            boolean inv = host && net.tr != null && net.tr.relay;
            float hw = inv ? (bw2 - 6 * dp) / 2 : bw2;
            if (inv && button(c, "CONVIDAR", bx, H - 34 * dp, hw, 34 * dp, 0xFF6A1B9A)) shareInvite();
            if (button(c, "SAIR", inv ? bx + hw + 6 * dp : bx, H - 34 * dp, hw, 34 * dp, 0xFF455A64)) { closeNet(); lobbyMode = 0; }
        }
    }

    android.net.wifi.WifiManager.MulticastLock mlock;
    void audioMulticast() {
        try {
            android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) act.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null && (mlock == null || !mlock.isHeld())) { mlock = wm.createMulticastLock("metalracing"); mlock.acquire(); }
        } catch (Exception ignored) {}
    }

    // ---------------------------------------------------------------- PÓDIO
    void drawPodium(Canvas c) {
        text(c, mode == 1 ? "TESTE CONCLUÍDO" : "RESULTADO", W / 2f, 34 * dp, 30, 0xFFFFD54F, Paint.Align.CENTER);
        // esquerda: classificação; direita: prêmio e botão
        float lx = 4 * dp, lw = W * 0.5f - 10 * dp, y = 50 * dp, rh = Math.min(42 * dp, (H - y - 4 * dp) / 4.4f), gap = 6 * dp;
        String[] ord = {"1º", "2º", "3º", "4º"};
        if (results != null) for (int i = 0; i < results.size() && i < 4; i++) {
            Car r = results.get(i);
            p.setStyle(Paint.Style.FILL); p.setColor(r == me ? 0xFF3E2723 : 0xFF1E1E26); c.drawRoundRect(rr(lx, y, lx + lw, y + rh), 10 * dp, 10 * dp, p);
            text(c, ord[i], lx + 12 * dp, y + rh * 0.68f, 20, i == 0 ? 0xFFFFD54F : 0xFFFFFFFF, Paint.Align.LEFT);
            p.setColor(r.color); c.drawRect(lx + 50 * dp, y + 8 * dp, lx + 56 * dp, y + rh - 8 * dp, p);
            textFit(c, r.name + (r == me ? "  (você)" : ""), lx + 66 * dp, y + rh * 0.66f, 17, 0xFFFFFFFF, Paint.Align.LEFT, lw - 66 * dp - 56 * dp);
            text(c, r.kills + " ☠", lx + lw - 12 * dp, y + rh * 0.66f, 15, 0xFFFF8A80, Paint.Align.RIGHT);
            y += rh + gap;
        }
        float rx = W * 0.5f + 10 * dp, rw = W - rx - 4 * dp, ry = 70 * dp;
        if (mode != 1) {
            textFit(c, "Prêmio: " + money(gainPrize), rx, ry, 17, 0xFF69F0AE, Paint.Align.LEFT, rw); ry += 24 * dp;
            textFit(c, "Bônus: " + money(gainCash - gainPrize), rx, ry, 17, 0xFF69F0AE, Paint.Align.LEFT, rw); ry += 24 * dp;
            textFit(c, "Total: " + money(gainCash), rx, ry, 20, 0xFFB9F6CA, Paint.Align.LEFT, rw); ry += 28 * dp;
            if (mode == 0) { text(c, "+" + gainPts + " pontos", rx, ry, 18, 0xFFFFD54F, Paint.Align.LEFT); ry += 24 * dp; }
            if (!podiumMsg.isEmpty()) para(c, podiumMsg, rx, ry, rw, 14, 0xFFFFFFFF, 4);
        }
        if (button(c, mode == 0 ? "OFICINA ▶" : "CONTINUAR", rx, H - 46 * dp, rw, 46 * dp, 0xFFD84315)) { race = null; me = null; if (mode == 0) openWorkshop(true); else if (mode == 1) openWorkshop(false); else go(St.MENU); }
    }

    // ---------------------------------------------------------------- CORRIDA + HUD
    static String ordinal(int n) { return n + "º"; }

    float hintY;   // base da próxima legenda de aviso (sobe a cada aviso empilhado)

    /**
     * Aviso da Pista de teste, como legenda de filme: embaixo, centralizado, texto quebrado sobre uma faixa escura,
     * entre os botões da esquerda e os da direita (não cobre nenhum botão).
     */
    void hint(Canvas c, String s, int color) { hint(c, s, color, 0); }

    void hint(Canvas c, String s, int color, float bigSize) {
        float cx = W / 2f, left = 0, right = W;
        for (int i = 0; i < C_COUNT; i++) {
            if (i == C_PAUSE || ctlR[i].bottom < H * 0.5f) continue;
            if (ctlR[i].centerX() < cx) left = Math.max(left, ctlR[i].right); else right = Math.min(right, ctlR[i].left);
        }
        float half = Math.min(cx - left, right - cx) - 8 * dp;
        float hw = Math.min(2 * half, 460 * dp);
        if (hw < 300 * dp) {   // sem vão entre os botões: a mensagem continua centralizada, mas sobe para logo acima deles
            float top = H;
            for (int i = 0; i < C_COUNT; i++) if (i != C_PAUSE && ctlR[i].bottom >= H * 0.5f) top = Math.min(top, ctlR[i].top);
            hintY = Math.min(hintY, top - 6 * dp);
            hw = Math.min(W - 16 * dp, 420 * dp);
        }
        float size = bigSize > 0 ? bigSize : hw < 270 * dp ? 12.5f : 14.5f;
        int n = wrap(s, hw - 20 * dp, size, 3);
        float mx = 0; for (int i = 0; i < n; i++) mx = Math.max(mx, tp.measureText(wrapBuf.get(i)));
        float bw = Math.min(hw, mx + 22 * dp), lh = size * 1.32f * dp, bh = n * lh + 10 * dp;
        float top = hintY - bh;
        p.setStyle(Paint.Style.FILL); p.setColor(0xB0000000);
        c.drawRoundRect(rr(cx - bw / 2, top, cx + bw / 2, hintY), 8 * dp, 8 * dp, p);
        float ty = top + 5 * dp + size * dp * 0.95f;
        for (int i = 0; i < n; i++) { text(c, wrapBuf.get(i), cx, ty, size, color, Paint.Align.CENTER); ty += lh; }
        hintY = top - 4 * dp;
    }

    void drawHud(Canvas c) {
        float m2 = 2 * dp;
        // topo-esquerda: posição, volta e dinheiro
        p.setStyle(Paint.Style.FILL); p.setColor(0x99000000); c.drawRoundRect(rr(m2, m2, m2 + 150 * dp, m2 + 80 * dp), 10 * dp, 10 * dp, p);
        text(c, ordinal(Math.max(1, me.place)) + " / " + race.cars.size(), m2 + 10 * dp, m2 + 31 * dp, 28, me.place == 1 ? 0xFFFFD54F : 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, race.laps > 999 ? "VOLTA " + (me.lap + 1) : "VOLTA " + Math.min(race.laps, me.lap + 1) + "/" + race.laps, m2 + 10 * dp, m2 + 53 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, money(me.cashRace), m2 + 10 * dp, m2 + 73 * dp, 15, 0xFF69F0AE, Paint.Align.LEFT);
        // minimapa + legenda do locutor (entre o placar e o painel da direita)
        float ms = Math.min(150 * dp, W * 0.18f), ly = m2;
        if (!race.track.globe) { rd.drawMinimap(c, race, W / 2f - ms / 2, m2, ms); ly = m2 + ms * 0.62f; }
        ly = Math.max(ly + 6 * dp, 84 * dp);     // abaixo do painel da direita (que vai até 80 dp)
        hintY = H - 8 * dp;
        if (ann.lineT > 0 && ann.line != null) hint(c, ann.line, 0xFFFFCC80);
        for (Object[] m : msgs) hint(c, (String) m[0], (Integer) m[1]);
        // topo-direita: integridade, calor e velocidade (ao lado do botão de pausa)
        float rx = W - 64 * dp - 6 * dp - 190 * dp, ry = m2;
        p.setColor(0x99000000); c.drawRoundRect(rr(rx, ry, rx + 190 * dp, ry + 78 * dp), 10 * dp, 10 * dp, p);
        int segs = 10; float fill = Math.max(0, me.hp) / me.maxHp;
        for (int i = 0; i < segs; i++) {
            boolean on = (i + 1) / (float) segs <= fill + 0.05f;
            p.setColor(on ? (fill > 0.5f ? 0xFF66BB6A : fill > 0.25f ? 0xFFFFCA28 : 0xFFEF5350) : 0x44FFFFFF);
            c.drawRect(rx + 10 * dp + i * 17 * dp, ry + 8 * dp, rx + 10 * dp + i * 17 * dp + 14 * dp, ry + 24 * dp, p);
        }
        p.setColor(0x44FFFFFF); c.drawRect(rx + 10 * dp, ry + 32 * dp, rx + 180 * dp, ry + 44 * dp, p);
        p.setColor(me.overheated ? 0xFFFF1744 : 0xFFFF9800); c.drawRect(rx + 10 * dp, ry + 32 * dp, rx + 10 * dp + 170 * dp * me.heat, ry + 44 * dp, p);
        text(c, me.overheated ? "SUPERAQUECIDO" : "CALOR", rx + 14 * dp, ry + 43 * dp, 9.5f, 0xFFFFFFFF, Paint.Align.LEFT);
        float kmh = me.speed() * 3.6f;
        text(c, (int) kmh + " km/h", rx + 180 * dp, ry + 71 * dp, 16, 0xFFFFFFFF, Paint.Align.RIGHT);
        // pausa
        p.setColor(0x99000000); c.drawRoundRect(ctlR[C_PAUSE], 10 * dp, 10 * dp, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.5f * dp); p.setColor(ctl[C_PAUSE] ? 0xFFFFD54F : 0x88FFFFFF); c.drawRoundRect(ctlR[C_PAUSE], 10 * dp, 10 * dp, p); p.setStyle(Paint.Style.FILL);
        text(c, "PAUSE", ctlR[C_PAUSE].centerX(), ctlR[C_PAUSE].centerY() + 5 * dp, 13, 0xFFFFFFFF, Paint.Align.CENTER);

        drawControls(c);

        // mensagens: tudo na parte de baixo, centralizado
        if (race.phase == 0) {
            int n = (int) Math.ceil(race.countdown);
            hint(c, n > 0 ? String.valueOf(n) : "GO!", 0xFFFFD54F, 40);
        } else if (race.time < 1.2f) hint(c, "VAI!", 0xFF69F0AE, 36);
        if (!me.alive) hint(c, me.fell ? "FORA DA PISTA!" : me.loopCrash && race.track.globe ? "BATEU NA GAIOLA!" : "DESTRUÍDO!", 0xFFFF5252);
        if (me.finished) { drawCheckeredFlag(c, W / 2f, 16 * dp, Math.min(W * 0.2f, 110 * dp)); }
        if (me.alive && me.speed() > 6 && race.phase == 1 && !race.track.globe) {
            int i = me.idx; float dot = (me.vx * race.track.tx[i] + me.vy * race.track.ty[i]) / me.speed();
            if (dot < -0.4f) hint(c, "CONTRAMÃO!", 0xFFFF5252);
        }
        Track tr = race.track;
        float gg = 26f * race.pl.gravity;
        if (tr.globe && me.alive && race.phase == 1) {
            float vf = (float) Math.sqrt(5f * gg * Car.GLOBE_R) * 3.6f;
            hint(c, "GLOBO DA MORTE · volta completa na vertical a partir de " + (int) Math.ceil(vf) + " km/h", kmh >= vf ? 0xFF69F0AE : 0xFFFFD54F);
        }
        if (tr.hillStart >= 0 && me.alive && race.phase == 1) {
            int d = tr.hillStart - me.idx;
            if (d > -2 && d < 45) hint(c, "MORRO À FRENTE · subida longa e alta, descida íngreme (em alta velocidade o carro decola no topo)", 0xFFFFD54F);
        }
    }

    void drawControls(Canvas c) {
        p.setStyle(Paint.Style.FILL);
        if (save.control == 0) {
            drawBtn(c, C_L, "◀", 0x55FFFFFF, 32 * ck);
            drawBtn(c, C_R, "▶", 0x55FFFFFF, 32 * ck);
        } else if (save.control == 1) {
            float jx = joyOn ? joyOx : W * 0.14f, jy = joyOn ? joyOy : H - 66 * dp;
            p.setColor(0x33FFFFFF); c.drawCircle(jx, jy, 56 * dp, p);
            p.setColor(0x88FFFFFF); c.drawCircle(jx + (joyOn ? Math.max(-48 * dp, Math.min(48 * dp, joyDx)) : 0), jy, 28 * dp, p);
        } else text(c, "INCLINE O APARELHO", 110 * dp, H - 14 * dp, 13, 0x99FFFFFF, Paint.Align.LEFT);
        if (!gasAuto()) drawBtn(c, C_GAS, "GÁS", 0x6600C853, 14 * ck);
        drawBtn(c, C_BRK, "FREIO", 0x66FF1744, 12 * ck);
        // disparo principal + anel de calor
        RectF f = ctlR[C_FIRE];
        p.setColor(ctl[C_FIRE] ? 0xCCFF5722 : 0x88FF3D00); c.drawCircle(f.centerX(), f.centerY(), f.width() / 2, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5 * dp); p.setColor(me.overheated ? 0xFFFF1744 : 0xAAFFC107);
        c.drawArc(rr(f.left + 4 * dp, f.top + 4 * dp, f.right - 4 * dp, f.bottom - 4 * dp), -90, 360 * me.heat, false, p); p.setStyle(Paint.Style.FILL);
        if (me.lo.weapon[0] >= 0) text(c, "x" + me.ammo[0], f.centerX(), f.bottom - 10 * dp * ck, 12 * ck, 0xFFFFFFFF, Paint.Align.CENTER);
        if (me.lo.weapon[0] >= 0) text(c, "FOGO", f.centerX(), f.centerY() + 5 * dp * ck, 14 * ck, 0xFFFFFFFF, Paint.Align.CENTER);
        else text(c, "SEM ARMA", f.centerX(), f.centerY() + 5 * dp * ck, 11 * ck, 0x99FFFFFF, Paint.Align.CENTER);
        drawWeaponBtn(c, C_ORD, 1, "PESADA");
        drawWeaponBtn(c, C_REAR, 2, "TRASEIRA");
        // nitro / jets
        RectF u = ctlR[C_UTIL];
        p.setColor(me.nitroT > 0 && me.nitroLvl >= 2 ? (ctl[C_UTIL] ? 0xCCFF8F00 : 0x99FF8F00) : ctl[C_UTIL] ? 0xCC00B0FF : 0x8800B0FF); c.drawCircle(u.centerX(), u.centerY(), u.width() / 2, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5 * dp); p.setColor(0xFFB3E5FC);
        float frac = me.utilMax > 0 ? me.util / me.utilMax : 0;
        c.drawArc(rr(u.left + 4 * dp, u.top + 4 * dp, u.right - 4 * dp, u.bottom - 4 * dp), -90, 360 * Math.min(1f, frac), false, p); p.setStyle(Paint.Style.FILL);
        text(c, me.lo.weapon[3] == Catalog.W_JETS ? "JATO" : "NITRO", u.centerX(), u.centerY() + 4 * dp * ck, 12 * ck, 0xFFFFFFFF, Paint.Align.CENTER);
        text(c, String.valueOf((int) me.util), u.centerX(), u.centerY() + 18 * dp * ck, 11 * ck, 0xFFE1F5FE, Paint.Align.CENTER);
    }

    void drawBtn(Canvas c, int k, String s, int col, float size) {
        RectF r = ctlR[k];
        p.setStyle(Paint.Style.FILL); p.setColor(ctl[k] ? (col | 0xAA000000) : col);
        if (k == C_L || k == C_R) c.drawRoundRect(r, 18 * dp, 18 * dp, p); else c.drawCircle(r.centerX(), r.centerY(), r.width() / 2, p);
        text(c, s, r.centerX(), r.centerY() + size * 0.35f * dp, size, 0xFFFFFFFF, Paint.Align.CENTER);
    }

    void drawWeaponBtn(Canvas c, int k, int slot, String fallback) {
        RectF r = ctlR[k]; int w = me.lo.weapon[slot];
        boolean ok = w >= 0 && me.ammo[slot] > 0;
        p.setStyle(Paint.Style.FILL); p.setColor(!ok ? 0x44555555 : ctl[k] ? 0xCCFFC107 : 0x88FF9800);
        c.drawCircle(r.centerX(), r.centerY(), r.width() / 2, p);
        String nm = w < 0 ? "—" : slot == 1 ? new String[]{"MÍSSIL", "MORTEIRO", "EMP"}[w] : new String[]{"MINA", "ÓLEO", "NAPALM", "FLAK"}[w];
        textFit(c, nm, r.centerX(), r.centerY() - 2 * dp * ck, 9 * ck, 0xFFFFFFFF, Paint.Align.CENTER, r.width() - 6 * dp);
        if (w >= 0) text(c, "x" + me.ammo[slot], r.centerX(), r.centerY() + 11 * dp * ck, 11 * ck, 0xFFFFFFFF, Paint.Align.CENTER);
    }

    void drawPause(Canvas c) {
        if (editLayout) { drawEditLayout(c); return; }
        p.setStyle(Paint.Style.FILL); p.setColor(0xAA000000); c.drawRect(-ox, -oy, bufW - ox, bufH - oy, p);   // escurece o buffer inteiro
        text(c, "PAUSADO", W / 2f, 38 * dp, 32, 0xFFFFFFFF, Paint.Align.CENTER);
        // 6 botões que se ajustam à altura disponível
        float g = 6 * dp, y0 = 50 * dp, bh = Math.max(30 * dp, Math.min(44 * dp, (H - y0 - 5 * g - 4 * dp) / 6f)), bw = Math.min(300 * dp, W * 0.6f), x = W / 2f - bw / 2;
        if (button(c, "CONTINUAR", x, y0, bw, bh, 0xFFD84315)) { paused = false; editLayout = false; }
        if (button(c, "♪ " + music.title() + "  ▶▶", x, y0 + bh + g, bw, bh, 0xFF37474F)) music.next();
        if (button(c, "Controle: " + CTRL[save.control], x, y0 + (bh + g) * 2, bw, bh, 0xFF37474F)) { save.control = (save.control + 1) % 3; tiltBase = tilt; save.save(); }
        if (button(c, "Voz: " + (save.voice ? "SIM" : "NÃO"), x, y0 + (bh + g) * 3, bw, bh, 0xFF37474F)) { save.voice = !save.voice; ann.voiceOn = save.voice; save.save(); }
        if (button(c, "REPOSICIONAR BOTÕES", x, y0 + (bh + g) * 4, bw, bh, 0xFF00796B)) { editLayout = true; dragCtl = -1; }
        if (button(c, "ABANDONAR CORRIDA", x, y0 + (bh + g) * 5, bw, bh, 0xFF8E0000)) { paused = false; quitRace(); }
    }

    /** Tela de reposicionar: os botões aparecem onde estão e podem ser arrastados. */
    void drawEditLayout(Canvas c) {
        p.setStyle(Paint.Style.FILL); p.setColor(0x88000000); c.drawRect(-ox, -oy, bufW - ox, bufH - oy, p);
        drawControls(c);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2f * dp);
        for (int k = 0; k < C_PAUSE; k++) {
            if (k == C_GAS && gasAuto()) continue;
            if ((k == C_L || k == C_R) && save.control != 0) continue;
            p.setColor(k == dragCtl ? 0xFFFFD54F : 0xCC69F0AE);
            if (k == C_L || k == C_R) c.drawRoundRect(ctlR[k], 18 * dp, 18 * dp, p); else c.drawCircle(ctlR[k].centerX(), ctlR[k].centerY(), ctlR[k].width() / 2 + 2 * dp, p);
        }
        p.setStyle(Paint.Style.FILL);
        text(c, "ARRASTE OS BOTÕES PARA O LUGAR QUE PREFERIR", W / 2f, 24 * dp, 15, 0xFFFFFFFF, Paint.Align.CENTER);
        float bw = Math.min(190 * dp, W * 0.3f), bh = 36 * dp, y = 34 * dp, gap = 10 * dp;
        if (button(c, "CONCLUÍDO", W / 2f - bw - gap / 2, y, bw, bh, 0xFF2E7D32)) { editLayout = false; save.save(); }
        if (button(c, "RESTAURAR PADRÃO", W / 2f + gap / 2, y, bw, bh, 0xFF37474F)) { java.util.Arrays.fill(save.ctlOff, 0f); layoutControls(); save.save(); }
    }
}
