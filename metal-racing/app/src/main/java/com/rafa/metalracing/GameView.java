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
    enum St { MENU, CAMPAIGN, PICK_CAR, PICK_WEAPON, WORKSHOP, LOBBY, SETTINGS, RACE, PODIUM }
    // controles
    static final int C_L = 0, C_R = 1, C_GAS = 2, C_BRK = 3, C_FIRE = 4, C_ORD = 5, C_REAR = 6, C_UTIL = 7, C_PAUSE = 8, C_COUNT = 9;

    final Activity act;
    final Save save;
    final AudioEngine audio = new AudioEngine();
    final MusicPlayer music;
    final Announcer ann;
    final Renderer rd = new Renderer();
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Path path = new Path();
    final float density; float dp;
    /** Pixels do buffer por pixel da tela (o buffer pode ser menor que a tela, ver surfaceChanged). */
    float ts = 1f;
    final android.graphics.Matrix touchM = new android.graphics.Matrix();
    Thread thread; volatile boolean running; SurfaceHolder holder;
    int W, H;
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
    boolean paused; String toast; float toastT;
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
        act = a; save = new Save(a); ann = new Announcer(a);
        density = dp = a.getResources().getDisplayMetrics().density;
        getHolder().addCallback(this);
        tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        for (int i = 0; i < C_COUNT; i++) ctlR[i] = new RectF();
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
        int vw = getWidth(), vh = getHeight();
        int cap = Build.VERSION.SDK_INT >= 26 ? 1080 : 720;
        int sh = Math.min(vw, vh);
        if (vw > 0 && sh > cap) {
            float k = cap / (float) sh;
            h.setFixedSize(Math.round(vw * k), Math.round(vh * k));
        }
        if (Build.VERSION.SDK_INT >= 30) {
            applyRate(h.getSurface(), 0);
        }
        degraded = false; retries = 0; badWin = 0;
    }
    @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int hh) {
        ts = getWidth() > 0 ? w / (float) getWidth() : 1f;
        dp = density * ts;
        touchM.setScale(ts, ts);
        W = w; H = hh; rd.resize(w, hh, dp); layoutControls();
        if (thread == null) { running = true; thread = new Thread(this, "game"); thread.start(); }
    }
    @Override public void surfaceDestroyed(SurfaceHolder h) { stopThread(); }

    void stopThread() { running = false; try { if (thread != null) thread.join(500); } catch (Exception ignored) {} thread = null; }

    void onResume() { audio.start(); audio.pause(false); music.setList(musicList()); music.pause(false); }
    void onPause() { audio.pause(true); music.pause(true); if (st == St.RACE && !paused && mode != 2) paused = true; save.save(); }
    void onDestroy() { stopThread(); audio.release(); music.release(); ann.shutdown(); closeNet(); if (disc != null) disc.close(); save.save(); }

    boolean onBack() {
        switch (st) {
            case RACE: paused = !paused; return true;
            case MENU: return false;
            case LOBBY: if (lobbyMode == 0) { go(St.MENU); } else { closeNet(); lobbyMode = 0; } return true;
            case PICK_CAR: go(pickMode == 0 ? St.MENU : St.WORKSHOP); return true;
            case PICK_WEAPON: if (pickMode == 0) go(St.PICK_CAR); else go(St.WORKSHOP); return true;
            case WORKSHOP: go(preRace ? St.CAMPAIGN : St.MENU); return true;
            default: go(st == St.PODIUM && mode == 0 ? St.CAMPAIGN : St.MENU); return true;
        }
    }

    void go(St s) {
        st = s; scroll = 0; tapX = -1;
        music.setList(musicList());
        if (s == St.LOBBY && lobbyMode == 0 && disc == null) disc = new Net.Discovery();
        if (s != St.LOBBY && disc != null) { disc.close(); disc = null; }
    }

    void toast(String t) { toast = t; toastT = 2.5f; }

    void closeNet() { if (net != null) { net.close(); net = null; } }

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
        pickRate();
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
    }

    // ================================================================ lógica
    void update(float dt) {
        ann.update(dt);
        if (toastT > 0) toastT -= dt;
        turn += dt * 0.8f;
        if (net != null) net.update(dt);
        if (st == St.LOBBY && net != null) lobbyUpdate();
        if (st != St.RACE || race == null) return;
        if (paused) { java.util.Arrays.fill(ctl, false); joyOn = false; }
        if (paused && mode != 2) return;
        float step = FRAME; float dtl = Math.min(dt, 0.05f);
        acc += dtl;
        while (acc >= step - 1e-5f) { applyInput(); race.step(step); acc = Math.max(0f, acc - step); if (race.phase == 3) break; }
        rd.alpha = Math.min(1f, acc / step);
        if (net != null) net.tickRace(dtl);
        for (int i = 0; i < race.cars.size(); i++) { Car c = race.cars.get(i); if (c.remote) NetSession.interpolate(c, now); }
        trails(dtl);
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
        boolean auto = save.autoGas;
        c.throttle = ctl[C_GAS] || (auto && !ctl[C_BRK]) ? 1f : 0f;
        c.brake = ctl[C_BRK] ? 1f : 0f;
        if (c.finished) { c.throttle = 0.5f; c.brake = 0; }
        if (raceGo) {
            if (ctl[C_FIRE]) fire(c, Catalog.PRIMARY);
            if (ctl[C_ORD] && !prevCtl[C_ORD]) fire(c, Catalog.ORDNANCE);
            if (ctl[C_REAR] && !prevCtl[C_REAR]) fire(c, Catalog.REAR);
            if (ctl[C_UTIL] && !prevCtl[C_UTIL]) {
                if (c.lo.weapon[3] == Catalog.W_JETS) c.wantJet = true; else { if (c.util >= 1f && c.nitroT <= 0) audio.play(Race.SFX_NITRO); c.wantNitro = true; }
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
        mode = m; finishing = false; paused = false; acc = 0; steerSmooth = 0; finishShow = 0; rd.clearFx();
        if (m == 2) return;
        int pl = save.planet, dv = save.div, rc = save.race;
        int laps = m == 3 ? 100000 : m == 1 ? 2 : 4;
        race = new Race(pl, dv, rc + (m == 1 ? 1 : 0), false, System.nanoTime(), laps, m == 1 ? 1 : m == 3 ? 2 : 0);   // 1 = pista de teste (looping, curva inclinada, morro); 3 = Globo da Morte
        me = new Car(0, save.name, save.lo.copy(), NetSession.SLOT_COLORS[0]);
        me.human = true; me.local = true;
        int grid = Math.max(0, Math.min(3, 4 - save.lastPlace));
        if (m == 1 || m == 3) grid = 0;
        race.addCar(me, grid);
        if (m == 0) {
            int slot = 1;
            for (int g = 0; g < 4; g++) {
                if (g == grid) continue;
                Car b = new Car(slot, NetSession.BOT_NAMES[slot], Loadout.forBot(pl, dv, slot), NetSession.SLOT_COLORS[slot]);
                b.aiSpeedScale = 0.85f + 0.025f * pl + 0.03f * dv - 0.012f * slot;
                race.addCar(b, g); slot++;
            }
        }
        race.localId = 0; race.ui = this;
        beginRaceCommon();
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
        rd.resize(W, H, dp); layoutControls();
        ann.say(1, "Welcome to " + race.pl.name + "!");
        for (int i = 0; i < C_COUNT; i++) { ctl[i] = false; prevCtl[i] = false; }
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
        if (mode != 1) {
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
        final NetSession n = net; net = null;
        if (n != null) new Thread(() -> { try { for (int i = 0; i < 40; i++) { n.update(0.05f); Thread.sleep(50); } } catch (Exception ignored) {} n.close(); }).start();
    }

    // ---------------------------------------------------------------- Race.Listener
    @Override public void say(int prio, String text) { ann.say(prio, text); }
    @Override public void popup(float x, float y, String text, int color) { rd.popup(x, y, text, color); }
    @Override public void explosion(float x, float y, float r) {
        rd.explosion(x, y, r);
        if (me != null && Math.hypot(me.x - x, me.y - y) > 60) rd.shake *= 0.3f;
    }
    @Override public void sfx(int id) { audio.play(id); }

    // ================================================================ toque
    @Override public boolean onTouchEvent(MotionEvent ev) {
        if (ts == 1f) return handleTouch(ev);
        MotionEvent e = MotionEvent.obtain(ev); // toque em pixels da tela -> pixels do buffer
        e.transform(touchM);
        try { return handleTouch(e); } finally { e.recycle(); }
    }

    boolean handleTouch(MotionEvent e) {
        int a = e.getActionMasked();
        if (st == St.RACE && !paused) { raceTouch(e); return true; }
        if (st == St.RACE && paused) { /* menu de pausa usa toques simples */ }
        float x = e.getX(), y = e.getY();
        if (a == MotionEvent.ACTION_DOWN) { downX = x; downY = y; lastY = y; dragging = false; }
        else if (a == MotionEvent.ACTION_MOVE) {
            if (Math.abs(y - downY) > 12 * dp) dragging = true;
            if (dragging) { scroll -= y - lastY; scroll = Math.max(0, Math.min(maxScroll, scroll)); lastY = y; }
        } else if (a == MotionEvent.ACTION_UP) { if (!dragging) { tapX = x; tapY = y; } }
        return true;
    }

    void raceTouch(MotionEvent e) {
        for (int i = 0; i < C_COUNT; i++) ctl[i] = false;
        joyOn = false;
        int up = e.getActionMasked() == MotionEvent.ACTION_UP || e.getActionMasked() == MotionEvent.ACTION_CANCEL ? 0 : -1;
        int skip = e.getActionMasked() == MotionEvent.ACTION_POINTER_UP ? e.getActionIndex() : -1;
        boolean tapPause = false;
        for (int i = 0; i < e.getPointerCount(); i++) {
            if (up == 0 || i == skip) continue;
            float x = e.getX(i), y = e.getY(i);
            boolean hit = false;
            for (int k = 0; k < C_COUNT; k++) {
                if (k == C_GAS && save.autoGas) continue;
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

    void layoutControls() {
        float b = 96 * dp;
        float m = 14 * dp;
        ctlR[C_L].set(m, H - m - b, m + b, H - m);
        ctlR[C_R].set(m + b + 14 * dp, H - m - b, m + b * 2 + 14 * dp, H - m);
        float fx = W - 104 * dp, fy = H - 96 * dp, fr = 54 * dp, sr = 40 * dp;
        ctlR[C_FIRE].set(fx - fr, fy - fr, fx + fr, fy + fr);
        setCircle(C_ORD, fx - 96 * dp, fy - 74 * dp, sr);
        setCircle(C_REAR, fx - 112 * dp, fy + 12 * dp, sr);
        setCircle(C_UTIL, fx + 6 * dp, fy - 112 * dp, sr);
        setCircle(C_BRK, fx - 214 * dp, fy + 30 * dp, 46 * dp);
        setCircle(C_GAS, fx - 214 * dp, fy - 62 * dp, 46 * dp);
        ctlR[C_PAUSE].set(W - 52 * dp, 8 * dp, W - 8 * dp, 52 * dp);
    }
    void setCircle(int k, float cx, float cy, float r) { ctlR[k].set(cx - r, cy - r, cx + r, cy + r); }

    // ================================================================ desenho
    void draw(Canvas c, float dt) {
        float tx = tapX, ty = tapY; // snapshot
        if (st == St.RACE && race != null) { drawRaceScreen(c, dt); }
        else {
            drawBackdrop(c);
            switch (st) {
                case MENU: drawMenu(c); break;
                case CAMPAIGN: drawCampaign(c); break;
                case PICK_CAR: drawPickCar(c); break;
                case PICK_WEAPON: drawPickWeapon(c); break;
                case WORKSHOP: drawWorkshop(c); break;
                case LOBBY: drawLobby(c); break;
                case SETTINGS: drawSettings(c); break;
                case PODIUM: drawPodium(c); break;
                default: break;
            }
        }
        if (toastT > 0 && toast != null) {
            tp.setTextAlign(Paint.Align.CENTER); tp.setTextSize(16 * dp);
            float w = tp.measureText(toast) + 36 * dp;
            p.setColor(0xDD000000); p.setStyle(Paint.Style.FILL);
            c.drawRoundRect(rr(W / 2f - w / 2, H * 0.82f, W / 2f + w / 2, H * 0.82f + 40 * dp), 12 * dp, 12 * dp, p);
            tp.setColor(0xFFFFFFFF); c.drawText(toast, W / 2f, H * 0.82f + 27 * dp, tp);
        }
        if (tapX == tx && tapY == ty) tapX = -1; // tap não consumido some após um frame
    }

    // ---------------------------------------------------------------- cache de desenho (nada é alocado por quadro)
    private final RectF tmpR = new RectF();
    /** RectF reaproveitado: só para uso imediato numa chamada de desenho. */
    RectF rr(float l, float t, float r, float b) { tmpR.set(l, t, r, b); return tmpR; }
    private LinearGradient bgGrad, titleGrad; private int gradH = -1;
    private final java.util.HashMap<Long, LinearGradient> btnGrad = new java.util.HashMap<>();
    private void grads() {
        if (gradH == H) return;
        gradH = H; btnGrad.clear();
        bgGrad = new LinearGradient(0, 0, 0, H, 0xFF14060A, 0xFF2B0F10, Shader.TileMode.CLAMP);
        titleGrad = new LinearGradient(0, H * 0.1f, 0, H * 0.3f, 0xFFFFFFFF, 0xFFFF3D00, Shader.TileMode.CLAMP);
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
        p.setStyle(Paint.Style.FILL); c.drawRect(0, 0, W, H, p); p.setShader(null);
        // faixas metálicas em movimento
        p.setColor(0x14FF3D00);
        for (int i = 0; i < 9; i++) {
            float off = (float) ((now * 40 + i * 140 * dp) % (W + 400 * dp)) - 200 * dp;
            path.rewind(); path.moveTo(off, H); path.lineTo(off + 90 * dp, H); path.lineTo(off + 300 * dp, 0); path.lineTo(off + 210 * dp, 0); path.close(); c.drawPath(path, p);
        }
        // carro girando decorativo
        if (st == St.MENU || st == St.CAMPAIGN) {
            rd.camX = 0; rd.camY = 0; rd.camZ = 0; rd.S = H / 26f; rd.shakeX = rd.shakeY = 0;
            c.save(); c.translate(W * 0.74f, H * 0.14f);
            rd.drawCarModel(c, 0, 0, 0, turn, save.lo, NetSession.SLOT_COLORS[0], now, false);
            c.restore(); rd.S = H / 34f;
        }
    }

    void text(Canvas c, String s, float x, float y, float size, int color, Paint.Align al) {
        tp.setTextSize(size * dp); tp.setTextAlign(al); tp.setColor(0xAA000000); c.drawText(s, x + 1.5f * dp, y + 1.5f * dp, tp); tp.setColor(color); c.drawText(s, x, y, tp);
    }

    boolean button(Canvas c, String label, float x, float y, float w, float h, int color) {
        boolean hit = tapIn(x, y, w, h);
        p.setStyle(Paint.Style.FILL);
        p.setShader(btnGradient(color, h));
        c.save(); c.translate(x, y); c.drawRoundRect(rr(0, 0, w, h), 10 * dp, 10 * dp, p); c.restore(); p.setShader(null);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(0x66FFFFFF); c.drawRoundRect(rr(x, y, x + w, y + h), 10 * dp, 10 * dp, p);
        float size = 17; tp.setTextSize(size * dp);
        while (tp.measureText(label) > w - 12 * dp && size > 9) { size -= 1; tp.setTextSize(size * dp); }
        text(c, label, x + w / 2, y + h / 2 + size * 0.36f * dp, size, 0xFFFFFFFF, Paint.Align.CENTER);
        if (hit) audio.play(Race.SFX_PICK);
        return hit;
    }

    static int shadeI(int c, float f) { int r = Math.min(255, (int) (((c >> 16) & 255) * f)), g = Math.min(255, (int) (((c >> 8) & 255) * f)), b = Math.min(255, (int) ((c & 255) * f)); return 0xFF000000 | r << 16 | g << 8 | b; }

    String money(int v) { return String.format(Locale.US, "$%,d", v); }

    // ---------------------------------------------------------------- MENU
    void drawMenu(Canvas c) {
        tp.setTextSize(52 * dp); tp.setTextAlign(Paint.Align.LEFT);
        grads();
        tp.setShader(titleGrad);
        tp.setColor(0xFFFFFFFF); c.drawText("METAL RACING", 36 * dp, H * 0.24f, tp); tp.setShader(null); p.setShader(null);
        text(c, "Combate • Corrida • Heavy Metal", 40 * dp, H * 0.24f + 26 * dp, 14, 0xFFFFAB91, Paint.Align.LEFT);
        text(c, money(save.cash), 40 * dp, H * 0.24f + 54 * dp, 20, 0xFF69F0AE, Paint.Align.LEFT);
        float bw = Math.min(300 * dp, W * 0.42f), bh = 50 * dp, x = 36 * dp, y = H * 0.40f, g = 10 * dp;
        if (button(c, save.started ? "CAMPANHA" : "NOVA CAMPANHA", x, y, bw, bh, 0xFFD84315)) { if (save.started) go(St.CAMPAIGN); else startNewGame(); }
        if (button(c, "MULTIPLAYER (1-4)", x, y + (bh + g), bw, bh, 0xFF1565C0)) { lobbyMode = 0; closeNet(); go(St.LOBBY); }
        if (button(c, "OFICINA", x, y + (bh + g) * 2, bw, bh, 0xFF6A1B9A)) { if (save.started) openWorkshop(false); else startNewGame(); }
        if (button(c, "CONFIGURAÇÕES", x, y + (bh + g) * 3, bw, bh, 0xFF455A64)) go(St.SETTINGS);
        text(c, "♪ " + music.title(), W - 20 * dp, H - 16 * dp, 12, 0xFFBDBDBD, Paint.Align.RIGHT);
    }

    // ---------------------------------------------------------------- CAMPANHA
    void drawCampaign(Canvas c) {
        Catalog.Planet pl = Catalog.PLANETS[save.planet];
        float x = 36 * dp;
        text(c, "PLANETA " + (save.planet + 1) + ": " + pl.name.toUpperCase(), x, 56 * dp, 30, pl.accent | 0xFF000000, Paint.Align.LEFT);
        text(c, pl.theme + (pl.gravity < 1 ? "  •  gravidade " + pl.gravity + "g" : ""), x, 82 * dp, 15, 0xFFE0E0E0, Paint.Align.LEFT);
        text(c, Catalog.DIV_NAME[save.div] + " — corrida " + (save.race + 1) + "/" + Catalog.racesIn(save.div), x, 118 * dp, 20, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, "Pontos: " + save.points + " / " + Catalog.pointsNeeded(save.div) + " para avançar", x, 144 * dp, 16, 0xFFFFD54F, Paint.Align.LEFT);
        text(c, "Prêmio 1º lugar: " + money(Save.prize(1, save.planet)) + "   •   Seu dinheiro: " + money(save.cash), x, 168 * dp, 14, 0xFF69F0AE, Paint.Align.LEFT);
        text(c, "Carro: " + save.lo.ch().name + "   •   Armas: " + save.weaponCount() + "/3   •   Largada: " + Math.max(1, Math.min(4, 5 - save.lastPlace)) + "º", x, 190 * dp, 14, 0xFFB0BEC5, Paint.Align.LEFT);
        float bw = Math.min(280 * dp, W * 0.4f), bh = 48 * dp, y = H * 0.50f, g = 10 * dp;
        if (button(c, "PRÓXIMA CORRIDA ▶", x, y, bw, bh, 0xFFD84315)) openWorkshop(true);
        if (button(c, "OFICINA", x, y + bh + g, bw, bh, 0xFF6A1B9A)) openWorkshop(false);
        if (button(c, "PISTA DE TESTE", x, y + (bh + g) * 2, bw, bh, 0xFF00897B)) startRace(1);
        if (button(c, "GLOBO DA MORTE", x + bw + 24 * dp, y + (bh + g) * 2, 280 * dp, bh, 0xFFB71C1C)) startRace(3);
        if (button(c, "VOLTAR", x, y + (bh + g) * 3, bw, bh, 0xFF455A64)) go(St.MENU);
        // seletor de planeta
        float sx0 = x + bw + 24 * dp;
        if (save.maxPlanet > 0) {
            if (button(c, "◀ Planeta", sx0, y, 130 * dp, 44 * dp, 0xFF37474F) && save.planet > 0) { save.planet--; save.div = 0; save.race = 0; save.points = 0; save.save(); }
            if (button(c, "Planeta ▶", sx0 + 140 * dp, y, 130 * dp, 44 * dp, 0xFF37474F) && save.planet < save.maxPlanet) { save.planet++; save.div = 0; save.race = 0; save.points = 0; save.save(); }
        }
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
            case Catalog.SH_BUGGY: return "Buggy de gaiola: leve, ótimo na terra e nos saltos, porém frágil.";
            case Catalog.SH_MUSCLE: return "Muscle car: V8 enorme e muita velocidade nas retas.";
            case Catalog.SH_WEDGE: return "Aero em cunha: muito rápido e colado ao chão, sofre no terreno ruim.";
            case Catalog.SH_TRUCK: return "Caminhão blindado: lento, mas é um tanque de guerra.";
            case Catalog.SH_HALFTRACK: return "Half-track: esteiras para neve e lama e blindagem pesada.";
            default: return "Hover: flutua sobre óleo, lama e ácido. O mais rápido da galáxia.";
        }
    }

    static String slotName(int cat) {
        return cat == 0 ? "Arma frontal (capô)" : cat == 1 ? "Arma pesada (teto)" : cat == 2 ? "Arma traseira (engate)" : "Utilitário (laterais)";
    }

    void startNewGame() { pickMode = 0; pickIdx = 0; go(St.PICK_CAR); }

    void openWorkshop(boolean before) { preRace = before; go(St.WORKSHOP); }

    /** Plataforma giratória com o carro. */
    void turntable(Canvas c, float cx, float cy, float scale, Loadout l) {
        rd.camX = 0; rd.camY = 0; rd.camZ = 0; rd.S = scale; rd.shakeX = rd.shakeY = 0;
        float r = scale * 4.0f;
        p.setStyle(Paint.Style.FILL); p.setColor(0x66000000); c.drawOval(rr(cx - r, cy - r * 0.5f + scale * 0.3f, cx + r, cy + r * 0.5f + scale * 0.6f), p);
        p.setColor(0x33FF8A65); c.drawOval(rr(cx - r * 0.86f, cy - r * 0.43f + scale * 0.3f, cx + r * 0.86f, cy + r * 0.43f + scale * 0.4f), p);
        c.save(); c.translate(cx - W / 2f, cy - H * 0.60f + scale * 0.6f);
        rd.drawCarModel(c, 0, 0, 0, turn, l, NetSession.SLOT_COLORS[0], now, false);
        c.restore(); rd.S = H / 34f;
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

    /** Quebra o texto em linhas que cabem em w. */
    void para(Canvas c, String s, float x, float y, float w, float size, int color) {
        tp.setTextSize(size * dp);
        String[] words = s.split(" "); StringBuilder line = new StringBuilder();
        for (String wd : words) {
            String t = line.length() == 0 ? wd : line + " " + wd;
            if (tp.measureText(t) > w && line.length() > 0) { text(c, line.toString(), x, y, size, color, Paint.Align.LEFT); y += size * 1.35f * dp; line = new StringBuilder(wd); }
            else line = new StringBuilder(t);
        }
        if (line.length() > 0) text(c, line.toString(), x, y, size, color, Paint.Align.LEFT);
    }

    int[] carList() { return pickMode == 0 ? Catalog.STARTER_CARS : Catalog.ORDER; }

    void drawPickCar(Canvas c) {
        int[] list = carList();
        pickIdx = Math.max(0, Math.min(list.length - 1, pickIdx));
        int ci = list[pickIdx]; Catalog.Chassis ch = Catalog.CHASSIS[ci];
        boolean starter = pickMode == 0;
        text(c, starter ? "ESCOLHA SEU CARRO" : "CONCESSIONÁRIA", 24 * dp, 40 * dp, 26, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, starter ? "Passo 1 de 2 — o carro inicial é grátis" : "Seu dinheiro: " + money(save.cash), 24 * dp, 62 * dp, 14, starter ? 0xFFFFAB91 : 0xFF69F0AE, Paint.Align.LEFT);
        float lw = W * 0.55f;
        // prévia: carro sem armas extras
        Loadout l = new Loadout(); l.chassis = ci;
        if (starter) { l.weapon[0] = -1; l.weapon[3] = -1; }
        else { for (int i = 0; i < 4; i++) { l.weapon[i] = save.lo.weapon[i]; l.wlvl[i] = save.lo.wlvl[i]; } System.arraycopy(save.partLvl[ci], 0, l.part, 0, 6); }
        turntable(c, lw * 0.5f, H * 0.50f, H / 13f, l);
        float ab = 56 * dp;
        if (button(c, "◀", 16 * dp, H * 0.46f, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + list.length - 1) % list.length;
        if (button(c, "▶", lw - ab - 8 * dp, H * 0.46f, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + 1) % list.length;
        text(c, (pickIdx + 1) + " / " + list.length, lw * 0.5f, H * 0.86f, 14, 0xFFB0BEC5, Paint.Align.CENTER);
        // painel de dados
        float px = lw + 8 * dp, pw = W - px - 16 * dp, py = 20 * dp, ph = H - py - 84 * dp;
        panel(c, px, py, pw, ph);
        float x = px + 16 * dp, y = py + 34 * dp, iw = pw - 32 * dp;
        boolean locked = !starter && ch.unlock > save.maxPlanet;
        text(c, ch.name, x, y, 22, locked ? 0xFF9E9E9E : 0xFFFFFFFF, Paint.Align.LEFT); y += 22 * dp;
        text(c, ch.kind.toUpperCase(), x, y, 13, 0xFFFF8A65, Paint.Align.LEFT); y += 20 * dp;
        para(c, classDesc(ch), x, y, iw, 12.5f, 0xFFE0E0E0); y += 40 * dp;
        Car t = new Car(9, "t", l, 0);
        bar(c, "Velocidade", (ch.baseSpeed - 34f) / 15f, x, y, iw, 0xFFFF7043); y += 20 * dp;
        bar(c, "Aceleração", t.accel / 22f, x, y, iw, 0xFFFFCA28); y += 20 * dp;
        bar(c, "Controle", (ch.turn - 1.7f) / 1.15f, x, y, iw, 0xFF66BB6A); y += 20 * dp;
        bar(c, "Blindagem", (ch.hp - 80f) / 130f, x, y, iw, 0xFF42A5F5); y += 20 * dp;
        bar(c, "Terreno", ch.surfRes / 0.9f, x, y, iw, 0xFFAB47BC); y += 20 * dp;
        text(c, "HP " + ch.hp + "  •  " + (int) ch.mass + " kg  •  munição x" + (ch.tier == 1 ? "1" : ch.tier == 2 ? "1,5" : "2"), x, y + 14 * dp, 12, 0xFFB0BEC5, Paint.Align.LEFT);
        // ações
        float bh = 50 * dp, bw = Math.min(260 * dp, pw * 0.62f), by = H - bh - 18 * dp;
        if (button(c, "VOLTAR", px, by, pw - bw - 10 * dp, bh, 0xFF455A64)) go(starter ? St.MENU : St.WORKSHOP);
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
        text(c, starter ? "ESCOLHA SUA ARMA" : (empty ? "ACRESCENTAR ARMA" : "TROCAR ARMA") + " — " + Catalog.WEAPON_CAT[cat].toUpperCase(), 24 * dp, 40 * dp, 26, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, starter ? "Passo 2 de 2 — a primeira arma é grátis; outras são compradas na oficina" : "Seu dinheiro: " + money(save.cash), 24 * dp, 62 * dp, 14, starter ? 0xFFFFAB91 : 0xFF69F0AE, Paint.Align.LEFT);
        // fichas de seleção
        float cx = 24 * dp, cy = 74 * dp, chh = 34 * dp, cwid = Math.min(170 * dp, (W - 48 * dp) / list.length - 6 * dp);
        for (int i = 0; i < list.length; i++) {
            String nm = Catalog.WEAPONS[list[i][0]][list[i][1]].name;
            if (button(c, nm, cx + i * (cwid + 6 * dp), cy, cwid, chh, i == pickIdx ? 0xFFD84315 : 0xFF37474F)) pickIdx = i;
        }
        float lw = W * 0.52f;
        Loadout l = new Loadout();
        if (starter) { l.chassis = pickCar; l.weapon[0] = -1; l.weapon[3] = -1; l.weapon[cat] = wi; }
        else { l = save.lo.copy(); l.weapon[cat] = wi; l.wlvl[cat] = save.wLvl[cat][wi]; }
        turntable(c, lw * 0.5f, H * 0.60f, H / 14f, l);
        float ab = 56 * dp;
        if (button(c, "◀", 16 * dp, H * 0.52f, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + list.length - 1) % list.length;
        if (button(c, "▶", lw - ab - 8 * dp, H * 0.52f, ab, ab, 0xFF37474F)) pickIdx = (pickIdx + 1) % list.length;
        float px = lw + 8 * dp, pw = W - px - 16 * dp, py = cy + chh + 12 * dp, ph = H - py - 84 * dp;
        panel(c, px, py, pw, ph);
        float x = px + 16 * dp, y = py + 32 * dp, iw = pw - 32 * dp;
        text(c, wd.name, x, y, 21, 0xFFFFFFFF, Paint.Align.LEFT); y += 20 * dp;
        text(c, slotName(cat).toUpperCase(), x, y, 12.5f, 0xFFFF8A65, Paint.Align.LEFT); y += 20 * dp;
        para(c, Catalog.WEAPON_DESC[cat][wi], x, y, iw, 12.5f, 0xFFE0E0E0); y += 42 * dp;
        int lvl = starter ? 0 : save.wLvl[cat][wi];
        if (wd.dmg > 0) text(c, "Dano: " + Math.round(wd.dmg * Catalog.wDmgMul(lvl)) + (cat == 0 ? " por tiro" : ""), x, y, 13, 0xFFFFCC80, Paint.Align.LEFT);
        else text(c, "Dano: — (efeito especial)", x, y, 13, 0xFFFFCC80, Paint.Align.LEFT);
        y += 18 * dp;
        text(c, String.format(Locale.US, "Recarga: %.2f s", wd.cooldown * Catalog.wCdMul(lvl)), x, y, 13, 0xFFB3E5FC, Paint.Align.LEFT); y += 18 * dp;
        text(c, cat == 3 ? "Carga: " + (wd.ammo + Catalog.wAmmoBonus(cat, lvl)) + " por corrida" : "Munição: " + (wd.ammo + Catalog.wAmmoBonus(cat, lvl)) + " por volta", x, y, 13, 0xFFC5E1A5, Paint.Align.LEFT); y += 18 * dp;
        if (!starter) text(c, "Nível " + (lvl + 1) + "/" + (Catalog.WEAPON_MAX_LVL + 1) + " — melhore na oficina", x, y, 12, 0xFFB0BEC5, Paint.Align.LEFT);
        float bh = 50 * dp, bw = Math.min(280 * dp, pw * 0.64f), by = H - bh - 18 * dp, bx = px + pw - bw;
        if (button(c, "VOLTAR", px, by, pw - bw - 10 * dp, bh, 0xFF455A64)) { if (starter) { pickIdx = 0; go(St.PICK_CAR); } else go(St.WORKSHOP); }
        if (starter) {
            if (button(c, "COMEÇAR CAMPANHA ▶", bx, by, bw, bh, 0xFFD84315)) {
                save.choose(pickCar, cat, wi);
                toast("Carro e arma prontos. Boa sorte, " + save.name + "!");
                openWorkshop(true);
            }
            return;
        }
        boolean owned = save.ownWeapon[cat][wi], equipped = save.lo.weapon[cat] == wi;
        int price = Catalog.weaponBuyPrice(cat, wi);
        if (equipped) button(c, "EQUIPADA", bx, by, bw, bh, 0xFF2E7D32);
        else if (owned) { if (button(c, "EQUIPAR (já é sua)", bx, by, bw, bh, 0xFF1565C0)) { save.lo.weapon[cat] = wi; save.sync(); save.save(); go(St.WORKSHOP); } }
        else if (button(c, (empty ? "ACRESCENTAR " : "COMPRAR ") + money(price), bx, by, bw, bh, save.cash >= price ? 0xFFEF6C00 : 0xFF6D4C41)) {
            if (save.cash < price) toast("Dinheiro insuficiente");
            else { save.cash -= price; save.ownWeapon[cat][wi] = true; save.lo.weapon[cat] = wi; save.sync(); save.save(); toast(wd.name + " instalada!"); go(St.WORKSHOP); }
        }
    }

    static final int[] UPG_CATS = {Catalog.ENGINE, Catalog.SUSP, Catalog.BRAKES, Catalog.AERO, Catalog.ARMOR};

    void drawWorkshop(Canvas c) {
        save.sync();
        float lw = W * 0.36f;
        text(c, "OFICINA", 20 * dp, 38 * dp, 26, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, money(save.cash), lw - 8 * dp, 38 * dp, 20, 0xFF69F0AE, Paint.Align.RIGHT);
        if (preRace) text(c, "Próxima: " + Catalog.PLANETS[save.planet].name + " — corrida " + (save.race + 1) + "/" + Catalog.racesIn(save.div), 20 * dp, 60 * dp, 13, 0xFFFFD54F, Paint.Align.LEFT);
        turntable(c, lw * 0.5f, H * 0.33f, H / 17f, save.lo);
        Catalog.Chassis ch = save.lo.ch();
        text(c, ch.name + " (" + ch.kind + ")", lw * 0.5f, H * 0.55f, 15, 0xFFFFFFFF, Paint.Align.CENTER);
        drawRadar(c, lw * 0.5f, H * 0.70f, Math.min(lw * 0.24f, H * 0.10f));
        float bx = 14 * dp, bw = lw - 24 * dp, half = (bw - 8 * dp) / 2;
        if (button(c, "TROCAR / COMPRAR CARRO", bx, H - 104 * dp, bw, 40 * dp, 0xFF6A1B9A)) { pickMode = 1; pickIdx = indexOf(Catalog.ORDER, save.lo.chassis); go(St.PICK_CAR); }
        if (preRace) {
            if (button(c, "VOLTAR", bx, H - 56 * dp, half * 0.7f, 44 * dp, 0xFF455A64)) { save.save(); go(St.CAMPAIGN); }
            if (button(c, "LARGAR! ▶", bx + half * 0.7f + 8 * dp, H - 56 * dp, bw - half * 0.7f - 8 * dp, 44 * dp, 0xFFD84315)) { save.save(); startRace(0); }
        } else {
            if (button(c, "TESTAR", bx, H - 56 * dp, half, 44 * dp, 0xFF00897B)) { save.save(); startRace(1); }
            if (button(c, "VOLTAR", bx + half + 8 * dp, H - 56 * dp, half, 44 * dp, 0xFF455A64)) { save.save(); go(St.MENU); }
        }
        // lista de upgrades
        float tx = lw + 8 * dp, top = 10 * dp, rw = W - tx - 10 * dp, rowH = 64 * dp, g = 6 * dp;
        float total = 30 * dp + UPG_CATS.length * (rowH + g) + (rowH + 20 * dp + g) + 30 * dp + 4 * (rowH + g) + 20 * dp;
        maxScroll = Math.max(0, total - (H - top));
        c.save(); c.clipRect(tx, top, W, H); c.translate(0, -scroll);
        float y = top;
        text(c, "ARMAS (" + save.weaponCount() + "/3) — acrescentar arma é pago", tx + 4 * dp, y + 20 * dp, 15, 0xFFFF8A65, Paint.Align.LEFT); y += 30 * dp;
        for (int cat = 0; cat < 4; cat++) { weaponRow(c, tx, y, rw, rowH, cat); y += rowH + g; }
        text(c, "UPGRADES DO CARRO — " + ch.name, tx + 4 * dp, y + 20 * dp, 15, 0xFFFF8A65, Paint.Align.LEFT); y += 30 * dp;
        for (int cat : UPG_CATS) { partRow(c, tx, y, rw, rowH, cat); y += rowH + g; }
        tireRow(c, tx, y, rw, rowH + 20 * dp); y += rowH + 20 * dp + g;
        c.restore();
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

    void partRow(Canvas c, float x, float y, float w, float h, int cat) {
        int lvl = save.partLvl[save.lo.chassis][cat];
        Catalog.Part[] ps = Catalog.PARTS[cat];
        rowBg(c, x, y, w, h, false);
        text(c, Catalog.PART_CAT[cat] + ": " + ps[lvl].name, x + 12 * dp, y + 22 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT);
        pips(c, x + 12 * dp, y + 30 * dp, lvl, ps.length);
        boolean max = lvl >= ps.length - 1;
        text(c, max ? "Nível máximo" : "Próximo: " + ps[lvl + 1].name + " — " + partInfo(cat, ps[lvl + 1]), x + 12 * dp, y + 54 * dp, 11, 0xFFB0BEC5, Paint.Align.LEFT);
        float bw = 130 * dp, bh = 40 * dp;
        if (max) { buttonAt(c, "MÁXIMO", x + w - bw - 8 * dp, y + (h - bh) / 2, bw, bh, 0xFF2E7D32); return; }
        int price = ps[lvl + 1].price;
        if (buttonAt(c, "MELHORAR " + money(price), x + w - bw - 8 * dp, y + (h - bh) / 2, bw, bh, save.cash >= price ? 0xFFEF6C00 : 0xFF6D4C41)) {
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
        text(c, partInfo(Catalog.TIRES, ps[cur]), x + 12 * dp, y + 40 * dp, 11, 0xFFB0BEC5, Paint.Align.LEFT);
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
        float bw = 130 * dp, bh = 40 * dp, sw = 86 * dp;
        if (wi < 0) {
            text(c, Catalog.WEAPON_CAT[cat] + ": vazio", x + 12 * dp, y + 24 * dp, 15, 0xFF9E9E9E, Paint.Align.LEFT);
            text(c, cat == 0 ? "Canhão no capô: Vulcan, Plasma ou Railgun" : cat == 1 ? "No teto: mísseis, morteiro ou EMP" : cat == 2 ? "No engate: minas, óleo, napalm ou flak" : "Nitro ou propulsores de salto", x + 12 * dp, y + 46 * dp, 11.5f, 0xFFB0BEC5, Paint.Align.LEFT);
            if (buttonAt(c, "+ ACRESCENTAR", x + w - bw - 8 * dp, y + (h - bh) / 2, bw, bh, 0xFFEF6C00)) { pickMode = 1; wpSlot = cat; pickIdx = 0; go(St.PICK_WEAPON); }
            return;
        }
        Catalog.Weapon wd = Catalog.WEAPONS[cat][wi];
        int lvl = save.wLvl[cat][wi];
        text(c, Catalog.WEAPON_CAT[cat] + ": " + wd.name, x + 12 * dp, y + 22 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT);
        pips(c, x + 12 * dp, y + 30 * dp, lvl, Catalog.WEAPON_MAX_LVL + 1);
        boolean max = lvl >= Catalog.WEAPON_MAX_LVL;
        String eff;
        if (cat == Catalog.UTILITY || wd.dmg <= 0) {
            eff = "Nível " + (lvl + 1) + ": recarga -" + Math.round((1 - Catalog.wCdMul(lvl)) * 100) + "%" + (Catalog.wAmmoBonus(cat, lvl) > 0 ? ", +" + Catalog.wAmmoBonus(cat, lvl) + (cat == Catalog.UTILITY ? " carga" : " munição") : "");
            if (lvl < Catalog.WEAPON_MAX_LVL) eff += "  →  próximo: recarga -" + Math.round((1 - Catalog.wCdMul(lvl + 1)) * 100) + "%" + (Catalog.wAmmoBonus(cat, lvl + 1) > Catalog.wAmmoBonus(cat, lvl) ? ", +" + (Catalog.wAmmoBonus(cat, lvl + 1) - Catalog.wAmmoBonus(cat, lvl)) + (cat == Catalog.UTILITY ? " carga" : " munição") : "");
        } else eff = "Nível " + (lvl + 1) + ": dano +" + Math.round((Catalog.wDmgMul(lvl) - 1) * 100) + "%, recarga -" + Math.round((1 - Catalog.wCdMul(lvl)) * 100) + "%"
                + (Catalog.wAmmoBonus(cat, lvl) > 0 ? ", +" + Catalog.wAmmoBonus(cat, lvl) + " munição" : "");
        if (!max && cat != Catalog.UTILITY && wd.dmg > 0) eff += "  →  próximo: dano +" + Math.round((Catalog.wDmgMul(lvl + 1) - 1) * 100) + "%";
        text(c, eff, x + 12 * dp, y + 54 * dp, 11, 0xFFB0BEC5, Paint.Align.LEFT);
        float ux = x + w - bw - 8 * dp;
        if (buttonAt(c, "TROCAR", ux - sw - 6 * dp, y + (h - bh) / 2, sw, bh, 0xFF37474F)) { pickMode = 1; wpSlot = cat; pickIdx = wi; go(St.PICK_WEAPON); }
        if (max) { buttonAt(c, "MÁXIMO", ux, y + (h - bh) / 2, bw, bh, 0xFF2E7D32); return; }
        int price = Catalog.weaponUpgradePrice(cat, wi, lvl + 1);
        if (buttonAt(c, "MELHORAR " + money(price), ux, y + (h - bh) / 2, bw, bh, save.cash >= price ? 0xFFEF6C00 : 0xFF6D4C41)) {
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
        float spd = (t.baseSpeed - 32f) / 28f, acc = t.accel / 26f, hnd = (t.latGrip * 0.5f + t.downforce * 0.5f + t.ch.turn * 0.2f - 0.2f) / 1.6f;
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
        text(c, "CONFIGURAÇÕES", 24 * dp, 40 * dp, 26, 0xFFFFFFFF, Paint.Align.LEFT);
        float x = 24 * dp, w = W - 48 * dp, rh = 48 * dp, y = 64 * dp, g = 8 * dp, half = (w - g) / 2;
        maxScroll = Math.max(0, 9 * (rh + g) - (H - y - 70 * dp));
        c.save(); c.clipRect(0, y - 4 * dp, W, H - 60 * dp); c.translate(0, -scroll);
        if (button(c, "Nome: " + save.name, x, y, half, rh, 0xFF37474F)) prompt("Seu nome", save.name, s -> { if (!s.isEmpty()) { save.name = s.substring(0, Math.min(14, s.length())); save.save(); } });
        if (button(c, "Controle: " + CTRL[save.control], x + half + g, y, half, rh, 0xFF37474F)) { save.control = (save.control + 1) % 3; save.save(); }
        y += rh + g;
        if (button(c, "Acelerar sozinho: " + (save.autoGas ? "SIM" : "NÃO"), x, y, half, rh, 0xFF37474F)) { save.autoGas = !save.autoGas; save.save(); }
        if (button(c, "Narrador (voz): " + (save.voice ? "LIGADO" : "DESLIGADO"), x + half + g, y, half, rh, 0xFF37474F)) { save.voice = !save.voice; ann.voiceOn = save.voice; save.save(); }
        y += rh + g;
        if (button(c, "Música: " + (int) (save.musicVol * 100) + "%  (toque p/ +)", x, y, half, rh, 0xFF37474F)) { save.musicVol = save.musicVol >= 0.95f ? 0f : save.musicVol + 0.15f; music.setVolume(save.musicVol); save.save(); }
        if (button(c, "Efeitos: " + (int) (save.sfxVol * 100) + "%  (toque p/ +)", x + half + g, y, half, rh, 0xFF37474F)) { save.sfxVol = save.sfxVol >= 0.95f ? 0f : save.sfxVol + 0.2f; audio.sfxVol = save.sfxVol; save.save(); }
        y += rh + g;
        text(c, "Trilha: rock nas corridas, Maximum Carnage e Biker Mice from Mars nos menus.", x, y + 20 * dp, 13, 0xFFB0BEC5, Paint.Align.LEFT); y += 28 * dp;
        y += g;
        if (button(c, "Servidor relay online: " + (save.relayHost.isEmpty() ? "(não definido)" : save.relayHost), x, y, w, rh, 0xFF37474F)) prompt("Endereço do relay (ex.: meuservidor.com)", save.relayHost, s -> { save.relayHost = s.trim(); save.save(); });
        y += rh + g;
        if (button(c, "Apagar progresso", x, y, w, rh, 0xFF8E0000)) confirm("Apagar todo o progresso?", () -> { save.resetProgress(); save.sync(); save.save(); go(St.MENU); });
        c.restore();
        if (button(c, "VOLTAR", x, H - 52 * dp, 200 * dp, 42 * dp, 0xFF455A64)) { save.save(); go(St.MENU); }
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
        if (net.closed && st == St.LOBBY) { toast(net.status); closeNet(); lobbyMode = 0; }
    }

    static String randomCode() { String a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; Random r = new Random(); StringBuilder sb = new StringBuilder(); for (int i = 0; i < 5; i++) sb.append(a.charAt(r.nextInt(a.length()))); return sb.toString(); }

    void drawLobby(Canvas c) {
        text(c, "MULTIPLAYER — 1 a 4 aparelhos", 24 * dp, 40 * dp, 24, 0xFFFFFFFF, Paint.Align.LEFT);
        float x = 24 * dp, bw = Math.min(300 * dp, W * 0.42f), bh = 48 * dp, g = 10 * dp, y = 70 * dp;
        if (net == null) {
            text(c, "Wi-Fi local / hotspot (sem internet)", x, y + 6 * dp, 14, 0xFFB0BEC5, Paint.Align.LEFT); y += 16 * dp;
            if (button(c, "CRIAR SALA (LAN)", x, y, bw, bh, 0xFF1565C0)) {
                net = NetSession.createHost(save.name, save.lo.copy(), save.planet, save.div, save.race, null, null); lobbyMode = 1; audioMulticast();
            }
            y += bh + g;
            text(c, "Online (código de sala via relay)", x, y + 14 * dp, 14, 0xFFB0BEC5, Paint.Align.LEFT); y += 24 * dp;
            if (button(c, "CRIAR SALA ONLINE", x, y, bw, bh, 0xFF6A1B9A)) {
                if (save.relayHost.isEmpty()) { toast("Defina o servidor relay em Configurações"); }
                else { onlineCode = randomCode(); net = NetSession.createHost(save.name, save.lo.copy(), save.planet, save.div, save.race, save.relayHost, onlineCode); lobbyMode = 1; }
            }
            y += bh + g;
            if (button(c, "ENTRAR COM CÓDIGO", x, y, bw, bh, 0xFF6A1B9A)) {
                if (save.relayHost.isEmpty()) toast("Defina o servidor relay em Configurações");
                else prompt("Código da sala (5 letras)", "", s -> { String code = s.trim().toUpperCase(); if (code.length() == 5) { net = NetSession.createClient(save.name, save.lo.copy(), null, save.relayHost, code); lobbyMode = 1; } });
            }
            y += bh + g;
            if (button(c, "VOLTAR", x, y, bw, 42 * dp, 0xFF455A64)) go(St.MENU);
            // salas LAN encontradas
            float lx = x + bw + 30 * dp; float ly = 90 * dp;
            text(c, "Salas encontradas na rede:", lx, ly, 16, 0xFFFFFFFF, Paint.Align.LEFT);
            List<Net.Beacon> l = disc != null ? disc.list() : new java.util.ArrayList<>();
            if (l.isEmpty()) text(c, "procurando…", lx, ly + 30 * dp, 14, 0xFF90A4AE, Paint.Align.LEFT);
            ly += 14 * dp;
            for (Net.Beacon b : l) {
                if (button(c, "ENTRAR: " + b.name + "  (" + Catalog.PLANETS[Math.max(0, Math.min(5, b.planet))].name + ", " + b.players + "/4)", lx, ly, W - lx - 24 * dp, 46 * dp, 0xFF2E7D32)) {
                    net = NetSession.createClient(save.name, save.lo.copy(), b.host, null, null); lobbyMode = 1; audioMulticast();
                }
                ly += 54 * dp;
            }
        } else {
            boolean host = net.host;
            text(c, host ? "Você é o HOST" + (net.tr != null && net.tr.relay ? " — código: " + onlineCode : "") : "Conectado à sala", x, 76 * dp, 17, 0xFFFFD54F, Paint.Align.LEFT);
            text(c, net.status, x, 98 * dp, 13, 0xFF90A4AE, Paint.Align.LEFT);
            float sy = 112 * dp;
            for (int i = 0; i < 4; i++) {
                float yy = sy + i * 54 * dp;
                p.setStyle(Paint.Style.FILL); p.setColor(0xFF1E1E26); c.drawRoundRect(rr(x, yy, W * 0.62f, yy + 48 * dp), 10 * dp, 10 * dp, p);
                p.setColor(NetSession.SLOT_COLORS[i]); c.drawRect(x, yy + 8 * dp, x + 6 * dp, yy + 40 * dp, p);
                if (net.used[i]) {
                    text(c, net.names[i] + (i == 0 ? " (host)" : ""), x + 18 * dp, yy + 21 * dp, 16, 0xFFFFFFFF, Paint.Align.LEFT);
                    text(c, net.los[i] != null ? net.los[i].ch().name : "", x + 18 * dp, yy + 40 * dp, 12, 0xFFB0BEC5, Paint.Align.LEFT);
                    text(c, net.ready[i] ? "PRONTO" : "…", W * 0.62f - 14 * dp, yy + 30 * dp, 13, net.ready[i] ? 0xFF69F0AE : 0xFF90A4AE, Paint.Align.RIGHT);
                } else text(c, "IA (robô)", x + 18 * dp, yy + 30 * dp, 15, 0xFF607D8B, Paint.Align.LEFT);
            }
            float bx = W * 0.66f, bw2 = W - bx - 24 * dp;
            if (host) {
                text(c, "Planeta: " + Catalog.PLANETS[net.planet].name + " • " + Catalog.DIV_NAME[net.div], bx, 100 * dp, 14, 0xFFFFFFFF, Paint.Align.LEFT);
                if (button(c, "INICIAR CORRIDA", bx, 120 * dp, bw2, 52 * dp, 0xFFD84315)) { Race r = net.hostStart(4); net.race = r; startNetRace(r); }
            } else {
                if (button(c, net.ready[net.mySlot] ? "CANCELAR PRONTO" : "ESTOU PRONTO", bx, 120 * dp, bw2, 52 * dp, 0xFF2E7D32)) net.setReady(!net.ready[net.mySlot]);
                text(c, "Aguardando o host iniciar…", bx, 196 * dp, 13, 0xFF90A4AE, Paint.Align.LEFT);
            }
            if (button(c, "SAIR DA SALA", bx, H - 70 * dp, bw2, 46 * dp, 0xFF455A64)) { closeNet(); lobbyMode = 0; }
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
        text(c, mode == 1 ? "TESTE CONCLUÍDO" : "RESULTADO", W / 2f, 52 * dp, 32, 0xFFFFD54F, Paint.Align.CENTER);
        float bw = Math.min(420 * dp, W * 0.6f), x = W / 2f - bw / 2, y = 76 * dp;
        String[] ord = {"1º", "2º", "3º", "4º"};
        if (results != null) for (int i = 0; i < results.size(); i++) {
            Car r = results.get(i);
            p.setStyle(Paint.Style.FILL); p.setColor(r == me ? 0xFF3E2723 : 0xFF1E1E26); c.drawRoundRect(rr(x, y, x + bw, y + 44 * dp), 10 * dp, 10 * dp, p);
            text(c, ord[i], x + 14 * dp, y + 30 * dp, 22, i == 0 ? 0xFFFFD54F : 0xFFFFFFFF, Paint.Align.LEFT);
            p.setColor(r.color); c.drawRect(x + 56 * dp, y + 8 * dp, x + 62 * dp, y + 36 * dp, p);
            text(c, r.name + (r == me ? "  (você)" : ""), x + 74 * dp, y + 28 * dp, 17, 0xFFFFFFFF, Paint.Align.LEFT);
            text(c, r.kills + " ☠", x + bw - 14 * dp, y + 28 * dp, 15, 0xFFFF8A80, Paint.Align.RIGHT);
            y += 50 * dp;
        }
        if (mode != 1) {
            text(c, "Prêmio: " + money(gainPrize) + "   Bônus: " + money(gainCash - gainPrize) + "   Total: " + money(gainCash), W / 2f, y + 22 * dp, 17, 0xFF69F0AE, Paint.Align.CENTER);
            if (mode == 0) text(c, "+" + gainPts + " pontos", W / 2f, y + 48 * dp, 17, 0xFFFFD54F, Paint.Align.CENTER);
            if (!podiumMsg.isEmpty()) text(c, podiumMsg, W / 2f, y + 76 * dp, 15, 0xFFFFFFFF, Paint.Align.CENTER);
        }
        if (button(c, mode == 0 ? "OFICINA ▶ PRÓXIMA CORRIDA" : "CONTINUAR", W / 2f - 150 * dp, H - 62 * dp, 300 * dp, 48 * dp, 0xFFD84315)) { race = null; me = null; if (mode == 0) openWorkshop(true); else if (mode == 1) openWorkshop(false); else go(St.MENU); }
    }

    // ---------------------------------------------------------------- CORRIDA + HUD
    void drawRaceScreen(Canvas c, float dt) {
        rd.drawRace(c, race, me, paused ? 0f : dt, now);
        drawHud(c);
        if (paused) drawPause(c);
    }

    static String ordinal(int n) { return n + "º"; }

    void drawHud(Canvas c) {
        // topo-esquerda
        float x = 12 * dp, y = 10 * dp;
        p.setStyle(Paint.Style.FILL); p.setColor(0x99000000); c.drawRoundRect(rr(x, y, x + 150 * dp, y + 82 * dp), 10 * dp, 10 * dp, p);
        text(c, ordinal(Math.max(1, me.place)) + " / " + race.cars.size(), x + 10 * dp, y + 32 * dp, 28, me.place == 1 ? 0xFFFFD54F : 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, "VOLTA " + Math.min(race.laps, me.lap + 1) + "/" + race.laps, x + 10 * dp, y + 54 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, money(me.cashRace), x + 10 * dp, y + 74 * dp, 15, 0xFF69F0AE, Paint.Align.LEFT);
        // minimapa + legenda do locutor
        float ms = Math.min(150 * dp, W * 0.2f);
        if (!race.track.globe) rd.drawMinimap(c, race, W / 2f - ms / 2, 8 * dp, ms);
        if (ann.lineT > 0) {
            tp.setTextSize(14 * dp); tp.setTextAlign(Paint.Align.CENTER);
            float w = tp.measureText(ann.line) + 28 * dp;
            p.setColor(0xAA000000); c.drawRoundRect(rr(W / 2f - w / 2, 8 * dp + ms * 0.62f + 6 * dp, W / 2f + w / 2, 8 * dp + ms * 0.62f + 34 * dp), 10 * dp, 10 * dp, p);
            text(c, ann.line, W / 2f, 8 * dp + ms * 0.62f + 26 * dp, 14, 0xFFFFCC80, Paint.Align.CENTER);
        }
        // topo-direita: integridade e calor
        float rx = W - 250 * dp, ry = 12 * dp;
        p.setColor(0x99000000); c.drawRoundRect(rr(rx, ry, rx + 190 * dp, ry + 60 * dp), 10 * dp, 10 * dp, p);
        int segs = 10; float fill = Math.max(0, me.hp) / me.maxHp;
        for (int i = 0; i < segs; i++) {
            boolean on = (i + 1) / (float) segs <= fill + 0.05f;
            p.setColor(on ? (fill > 0.5f ? 0xFF66BB6A : fill > 0.25f ? 0xFFFFCA28 : 0xFFEF5350) : 0x44FFFFFF);
            c.drawRect(rx + 10 * dp + i * 17 * dp, ry + 10 * dp, rx + 10 * dp + i * 17 * dp + 14 * dp, ry + 26 * dp, p);
        }
        p.setColor(0x44FFFFFF); c.drawRect(rx + 10 * dp, ry + 36 * dp, rx + 180 * dp, ry + 48 * dp, p);
        p.setColor(me.overheated ? 0xFFFF1744 : 0xFFFF9800); c.drawRect(rx + 10 * dp, ry + 36 * dp, rx + 10 * dp + 170 * dp * me.heat, ry + 48 * dp, p);
        text(c, me.overheated ? "SUPERAQUECIDO" : "CALOR", rx + 14 * dp, ry + 47 * dp, 9.5f, 0xFFFFFFFF, Paint.Align.LEFT);
        // pausa
        p.setColor(0x99000000); c.drawRoundRect(ctlR[C_PAUSE], 10 * dp, 10 * dp, p);
        text(c, "II", ctlR[C_PAUSE].centerX(), ctlR[C_PAUSE].centerY() + 7 * dp, 20, 0xFFFFFFFF, Paint.Align.CENTER);

        drawControls(c);

        // faixas centrais
        if (race.phase == 0) {
            int n = (int) Math.ceil(race.countdown);
            text(c, n > 0 ? String.valueOf(n) : "GO!", W / 2f, H * 0.45f, 90, 0xFFFFD54F, Paint.Align.CENTER);
        } else if (race.time < 1.2f) text(c, "VAI!", W / 2f, H * 0.45f, 80, 0xFF69F0AE, Paint.Align.CENTER);
        if (!me.alive) text(c, me.fell ? "FORA DA PISTA!" : me.loopCrash ? (race.track.globe ? "BATEU NA GAIOLA!" : "SEM VELOCIDADE PARA O LOOPING!") : "DESTRUÍDO!", W / 2f, H * 0.42f, me.loopCrash ? 30 : 40, 0xFFFF5252, Paint.Align.CENTER);
        if (me.finished) text(c, "BANDEIRADA! " + ordinal(me.place), W / 2f, H * 0.38f, 44, 0xFFFFD54F, Paint.Align.CENTER);
        if (me.alive && me.speed() > 6 && race.phase == 1) {
            int i = me.idx; float dot = (me.vx * race.track.tx[i] + me.vy * race.track.ty[i]) / me.speed();
            if (dot < -0.4f) text(c, "CONTRAMÃO!", W / 2f, H * 0.3f, 34, 0xFFFF5252, Paint.Align.CENTER);
        }
        float kmh = me.speed() * 3.6f;
        text(c, (int) kmh + " km/h", W - 20 * dp, 90 * dp, 16, 0xFFFFFFFF, Paint.Align.RIGHT);
        Track tr = race.track;
        float gg = 26f * race.pl.gravity;
        if (tr.globe && me.alive && race.phase == 1) {
            float vf = (float) Math.sqrt(5f * gg * Car.GLOBE_R) * 3.6f;
            text(c, "GLOBO DA MORTE · volta completa na vertical a partir de " + (int) Math.ceil(vf) + " km/h", W / 2f, H * 0.2f, 19, kmh >= vf ? 0xFF69F0AE : 0xFFFFD54F, Paint.Align.CENTER);
        }
        if (tr.bankSgn != 0 && me.alive && race.phase == 1) {
            int d = tr.hpStart[0] - 9 - me.idx;
            if (d > -2 && d < 45) {
                float vi = tr.bankIdealSpeed(gg) * 3.6f;
                text(c, "CURVA INCLINADA · sem esterçar a " + (int) vi + " km/h  (mais rápido: sobe · mais lento: desce)", W / 2f, H * 0.27f, 18, Math.abs(kmh - vi) < vi * 0.12f ? 0xFF69F0AE : 0xFFFFD54F, Paint.Align.CENTER);
            }
        }
        if (tr.hillStart >= 0 && me.alive && race.phase == 1) {
            int d = tr.hillStart - me.idx;
            if (d > -2 && d < 45) text(c, "MORRO À FRENTE · subida longa e alta, descida íngreme (em alta velocidade o carro decola no topo)", W / 2f, H * 0.27f, 18, 0xFFFFD54F, Paint.Align.CENTER);
        }
        if (tr.loopIdx >= 0 && me.alive && !me.inLoop && race.phase == 1) {
            int d = tr.loopIdx - me.idx;
            if (d > -2 && d < 55) {
                boolean ok = kmh >= race.loopVmin() * 3.6f;
                text(c, "LOOPING À FRENTE · mínimo " + (int) Math.ceil(race.loopVmin() * 3.6f) + " km/h · a saída é na reta ao lado", W / 2f, H * 0.2f, 20, ok ? 0xFF69F0AE : 0xFFFFD54F, Paint.Align.CENTER);
            }
        }
    }

    void drawControls(Canvas c) {
        p.setStyle(Paint.Style.FILL);
        if (save.control == 0) {
            drawBtn(c, C_L, "◀", 0x55FFFFFF, 40);
            drawBtn(c, C_R, "▶", 0x55FFFFFF, 40);
        } else if (save.control == 1) {
            float ox = joyOn ? joyOx : W * 0.15f, oy = joyOn ? joyOy : H - 100 * dp;
            p.setColor(0x33FFFFFF); c.drawCircle(ox, oy, 56 * dp, p);
            p.setColor(0x88FFFFFF); c.drawCircle(ox + (joyOn ? Math.max(-48 * dp, Math.min(48 * dp, joyDx)) : 0), oy, 28 * dp, p);
        } else text(c, "INCLINE O APARELHO", 120 * dp, H - 30 * dp, 13, 0x99FFFFFF, Paint.Align.LEFT);
        if (!save.autoGas) drawBtn(c, C_GAS, "GÁS", 0x6600C853, 17);
        drawBtn(c, C_BRK, "FREIO", 0x66FF1744, 15);
        // disparo principal + anel de calor
        RectF f = ctlR[C_FIRE];
        p.setColor(ctl[C_FIRE] ? 0xCCFF5722 : 0x88FF3D00); c.drawCircle(f.centerX(), f.centerY(), f.width() / 2, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5 * dp); p.setColor(me.overheated ? 0xFFFF1744 : 0xAAFFC107);
        c.drawArc(rr(f.left + 4 * dp, f.top + 4 * dp, f.right - 4 * dp, f.bottom - 4 * dp), -90, 360 * me.heat, false, p); p.setStyle(Paint.Style.FILL);
        if (me.lo.weapon[0] >= 0) text(c, "x" + me.ammo[0], f.centerX(), f.bottom - 10 * dp, 12, 0xFFFFFFFF, Paint.Align.CENTER);
        if (me.lo.weapon[0] >= 0) text(c, "FOGO", f.centerX(), f.centerY() + 6 * dp, 17, 0xFFFFFFFF, Paint.Align.CENTER);
        else text(c, "SEM ARMA", f.centerX(), f.centerY() + 5 * dp, 11, 0x99FFFFFF, Paint.Align.CENTER);
        drawWeaponBtn(c, C_ORD, 1, "PESADA");
        drawWeaponBtn(c, C_REAR, 2, "TRASEIRA");
        // nitro / jets
        RectF u = ctlR[C_UTIL];
        p.setColor(ctl[C_UTIL] ? 0xCC00B0FF : 0x8800B0FF); c.drawCircle(u.centerX(), u.centerY(), u.width() / 2, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5 * dp); p.setColor(0xFFB3E5FC);
        float frac = me.utilMax > 0 ? me.util / me.utilMax : 0;
        c.drawArc(rr(u.left + 4 * dp, u.top + 4 * dp, u.right - 4 * dp, u.bottom - 4 * dp), -90, 360 * Math.min(1f, frac), false, p); p.setStyle(Paint.Style.FILL);
        text(c, me.lo.weapon[3] == Catalog.W_JETS ? "JATO" : "NITRO", u.centerX(), u.centerY() + 4 * dp, 12, 0xFFFFFFFF, Paint.Align.CENTER);
        text(c, String.valueOf((int) me.util), u.centerX(), u.centerY() + 18 * dp, 11, 0xFFE1F5FE, Paint.Align.CENTER);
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
        text(c, nm, r.centerX(), r.centerY() - 2 * dp, 11, 0xFFFFFFFF, Paint.Align.CENTER);
        if (w >= 0) text(c, "x" + me.ammo[slot], r.centerX(), r.centerY() + 14 * dp, 14, 0xFFFFFFFF, Paint.Align.CENTER);
    }

    void drawPause(Canvas c) {
        p.setStyle(Paint.Style.FILL); p.setColor(0xAA000000); c.drawRect(0, 0, W, H, p);
        text(c, "PAUSADO", W / 2f, H * 0.2f, 36, 0xFFFFFFFF, Paint.Align.CENTER);
        float bw = 300 * dp, x = W / 2f - bw / 2, y = H * 0.28f, bh = 46 * dp, g = 10 * dp;
        if (button(c, "CONTINUAR", x, y, bw, bh, 0xFFD84315)) paused = false;
        if (button(c, "♪ " + music.title() + "  ▶▶", x, y + bh + g, bw, bh, 0xFF37474F)) music.next();
        if (button(c, "Controle: " + CTRL[save.control], x, y + (bh + g) * 2, bw, bh, 0xFF37474F)) { save.control = (save.control + 1) % 3; tiltBase = tilt; save.save(); }
        if (button(c, "Narrador: " + (save.voice ? "LIGADO" : "DESLIGADO"), x, y + (bh + g) * 3, bw, bh, 0xFF37474F)) { save.voice = !save.voice; ann.voiceOn = save.voice; save.save(); }
        if (button(c, "ABANDONAR CORRIDA", x, y + (bh + g) * 4, bw, bh, 0xFF8E0000)) { paused = false; quitRace(); }
    }
}
