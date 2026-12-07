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
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.widget.EditText;

import java.util.List;
import java.util.Locale;
import java.util.Random;

/** Loop do jogo, máquina de estados, telas (menu/garagem/lobby/…), HUD e controles multitoque. */
final class GameView extends SurfaceView implements SurfaceHolder.Callback, Runnable, Race.Listener {
    enum St { MENU, CAMPAIGN, GARAGE, LOBBY, SETTINGS, RACE, PODIUM }
    // controles
    static final int C_L = 0, C_R = 1, C_GAS = 2, C_BRK = 3, C_FIRE = 4, C_ORD = 5, C_REAR = 6, C_UTIL = 7, C_PAUSE = 8, C_COUNT = 9;

    final Activity act;
    final Save save;
    final AudioEngine audio = new AudioEngine();
    final Announcer ann;
    final Renderer rd = new Renderer();
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG);
    final Path path = new Path();
    final float dp;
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
        dp = a.getResources().getDisplayMetrics().density;
        getHolder().addCallback(this);
        tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        for (int i = 0; i < C_COUNT; i++) ctlR[i] = new RectF();
        setFocusable(true);
        ann.voiceOn = save.voice;
        audio.musicVol = save.musicVol; audio.sfxVol = save.sfxVol;
    }

    // ================================================================ ciclo de vida
    @Override public void surfaceCreated(SurfaceHolder h) { holder = h; }
    @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int hh) {
        W = w; H = hh; rd.resize(w, hh, dp); layoutControls();
        if (thread == null) { running = true; thread = new Thread(this, "game"); thread.start(); }
    }
    @Override public void surfaceDestroyed(SurfaceHolder h) { stopThread(); }

    void stopThread() { running = false; try { if (thread != null) thread.join(500); } catch (Exception ignored) {} thread = null; }

    void onResume() { audio.start(); audio.setSong(save.song); audio.pause(false); }
    void onPause() { audio.pause(true); if (st == St.RACE && !paused && mode != 2) paused = true; save.save(); }
    void onDestroy() { stopThread(); audio.release(); ann.shutdown(); closeNet(); if (disc != null) disc.close(); save.save(); }

    boolean onBack() {
        switch (st) {
            case RACE: paused = !paused; return true;
            case MENU: return false;
            case LOBBY: if (lobbyMode == 0) { go(St.MENU); } else { closeNet(); lobbyMode = 0; } return true;
            default: go(st == St.PODIUM && mode == 0 ? St.CAMPAIGN : St.MENU); return true;
        }
    }

    void go(St s) {
        st = s; scroll = 0; tapX = -1;
        if (s == St.LOBBY && lobbyMode == 0 && disc == null) disc = new Net.Discovery();
        if (s != St.LOBBY && disc != null) { disc.close(); disc = null; }
    }

    void toast(String t) { toast = t; toastT = 2.5f; }

    void closeNet() { if (net != null) { net.close(); net = null; } }

    // ================================================================ laço
    @Override public void run() {
        long last = System.nanoTime();
        float acc = 0;
        while (running) {
            long t = System.nanoTime();
            float dt = Math.min(0.05f, (t - last) / 1e9f); last = t;
            now = t / 1e9;
            if (holder == null || !holder.getSurface().isValid()) { try { Thread.sleep(20); } catch (Exception ignored) {} continue; }
            update(dt);
            Canvas c = null;
            try {
                c = Build.VERSION.SDK_INT >= 26 ? holder.getSurface().lockHardwareCanvas() : holder.lockCanvas();
                if (c != null) draw(c, dt);
            } catch (Exception ignored) {
            } finally { if (c != null) try { holder.getSurface().unlockCanvasAndPost(c); } catch (Exception ignored) {} }
            long spent = (System.nanoTime() - t) / 1_000_000L;
            if (spent < 14) try { Thread.sleep(14 - spent); } catch (Exception ignored) {}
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
        float step = 1f / 60f; float dtl = Math.min(dt, 0.05f);
        acc += dtl;
        while (acc >= step) { applyInput(); race.step(step); acc -= step; if (race.phase == 3) break; }
        if (net != null) net.tickRace(dtl);
        for (Car c : race.cars) if (c.remote) NetSession.interpolate(c, now);
        trails(dtl);
        if (race.phase == 3 && !finishing) finishRace();
        if (mode == 2 && net != null && net.closed && race.phase < 3) { toast(net.status); quitRace(); }
    }
    float acc; boolean finishing;

    void trails(float dt) {
        for (Car c : race.cars) {
            if (!c.alive || c.remote) continue;
            float sp = c.speed();
            if (c.grounded && sp > 8 && Math.random() < 0.5) {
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
        mode = m; finishing = false; paused = false; acc = 0; steerSmooth = 0; finishShow = 0; rd.fx.clear(); rd.pops.clear();
        if (m == 2) return;
        int pl = save.planet, dv = save.div, rc = save.race;
        int laps = m == 1 ? 2 : 4;
        race = new Race(pl, dv, rc + (m == 1 ? 1 : 0), false, System.nanoTime(), laps);
        me = new Car(0, save.name, save.lo.copy(), NetSession.SLOT_COLORS[0]);
        me.human = true; me.local = true;
        int grid = Math.max(0, Math.min(3, 4 - save.lastPlace));
        if (m == 1) grid = 0;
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
        mode = 2; finishing = false; paused = false; acc = 0; steerSmooth = 0; rd.fx.clear(); rd.pops.clear();
        race = r; me = r.byId(net.mySlot);
        me.refill(r.pl);
        r.ui = this;
        if (net.host) { r.net = net; } else net.uiForClient = this;
        beginRaceCommon();
    }

    void beginRaceCommon() {
        me.local = true; me.human = true; me.refill(race.pl);
        // posição inicial da câmera
        rd.camX = me.x; rd.camY = me.y;
        tiltBase = tilt; tiltCal = true;
        st = St.RACE; scroll = 0;
        audio.setSong(songFor(race.planet));
        rd.resize(W, H, dp); layoutControls();
        ann.say(1, "Welcome to " + race.pl.name + "!");
        for (int i = 0; i < C_COUNT; i++) { ctl[i] = false; prevCtl[i] = false; }
    }

    int songFor(int planet) { return save.song; }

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
    @Override public boolean onTouchEvent(MotionEvent e) {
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
                case GARAGE: drawGarage(c); break;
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
            c.drawRoundRect(new RectF(W / 2f - w / 2, H * 0.82f, W / 2f + w / 2, H * 0.82f + 40 * dp), 12 * dp, 12 * dp, p);
            tp.setColor(0xFFFFFFFF); c.drawText(toast, W / 2f, H * 0.82f + 27 * dp, tp);
        }
        if (tapX == tx && tapY == ty) tapX = -1; // tap não consumido some após um frame
    }

    void drawBackdrop(Canvas c) {
        p.setShader(new LinearGradient(0, 0, 0, H, 0xFF14060A, 0xFF2B0F10, Shader.TileMode.CLAMP));
        p.setStyle(Paint.Style.FILL); c.drawRect(0, 0, W, H, p); p.setShader(null);
        // faixas metálicas em movimento
        p.setColor(0x14FF3D00);
        for (int i = 0; i < 9; i++) {
            float off = (float) ((now * 40 + i * 140 * dp) % (W + 400 * dp)) - 200 * dp;
            path.rewind(); path.moveTo(off, H); path.lineTo(off + 90 * dp, H); path.lineTo(off + 300 * dp, 0); path.lineTo(off + 210 * dp, 0); path.close(); c.drawPath(path, p);
        }
        // carro girando decorativo
        if (st == St.MENU || st == St.CAMPAIGN) {
            rd.camX = 0; rd.camY = 0; rd.S = H / 26f; rd.shakeX = rd.shakeY = 0;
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
        p.setShader(new LinearGradient(x, y, x, y + h, shadeI(color, 1.25f), shadeI(color, 0.7f), Shader.TileMode.CLAMP));
        c.drawRoundRect(new RectF(x, y, x + w, y + h), 10 * dp, 10 * dp, p); p.setShader(null);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(0x66FFFFFF); c.drawRoundRect(new RectF(x, y, x + w, y + h), 10 * dp, 10 * dp, p);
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
        p.setShader(new LinearGradient(0, H * 0.1f, 0, H * 0.3f, 0xFFFFFFFF, 0xFFFF3D00, Shader.TileMode.CLAMP));
        tp.setShader(new LinearGradient(0, H * 0.1f, 0, H * 0.3f, 0xFFFFFFFF, 0xFFFF3D00, Shader.TileMode.CLAMP));
        tp.setColor(0xFFFFFFFF); c.drawText("METAL RACING", 36 * dp, H * 0.24f, tp); tp.setShader(null); p.setShader(null);
        text(c, "Combate • Corrida • Heavy Metal", 40 * dp, H * 0.24f + 26 * dp, 14, 0xFFFFAB91, Paint.Align.LEFT);
        text(c, money(save.cash), 40 * dp, H * 0.24f + 54 * dp, 20, 0xFF69F0AE, Paint.Align.LEFT);
        float bw = Math.min(300 * dp, W * 0.42f), bh = 50 * dp, x = 36 * dp, y = H * 0.40f, g = 10 * dp;
        if (button(c, "CAMPANHA", x, y, bw, bh, 0xFFD84315)) go(St.CAMPAIGN);
        if (button(c, "MULTIPLAYER (1-4)", x, y + (bh + g), bw, bh, 0xFF1565C0)) { lobbyMode = 0; closeNet(); go(St.LOBBY); }
        if (button(c, "GARAGEM", x, y + (bh + g) * 2, bw, bh, 0xFF6A1B9A)) go(St.GARAGE);
        if (button(c, "CONFIGURAÇÕES", x, y + (bh + g) * 3, bw, bh, 0xFF455A64)) go(St.SETTINGS);
        text(c, "♪ " + Catalog.SONGS[save.song], W - 20 * dp, H - 16 * dp, 12, 0xFFBDBDBD, Paint.Align.RIGHT);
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
        text(c, "Chassi: " + save.lo.ch().name + "   •   Largada: " + Math.max(1, Math.min(4, 5 - save.lastPlace)) + "º", x, 190 * dp, 14, 0xFFB0BEC5, Paint.Align.LEFT);
        float bw = Math.min(280 * dp, W * 0.4f), bh = 48 * dp, y = H * 0.50f, g = 10 * dp;
        if (button(c, "CORRER!", x, y, bw, bh, 0xFFD84315)) startRace(0);
        if (button(c, "GARAGEM", x, y + bh + g, bw, bh, 0xFF6A1B9A)) go(St.GARAGE);
        if (button(c, "PISTA DE TESTE", x, y + (bh + g) * 2, bw, bh, 0xFF00897B)) startRace(1);
        if (button(c, "VOLTAR", x, y + (bh + g) * 3, bw, bh, 0xFF455A64)) go(St.MENU);
        // seletor de planeta
        float sx0 = x + bw + 24 * dp;
        if (save.maxPlanet > 0) {
            if (button(c, "◀ Planeta", sx0, y, 130 * dp, 44 * dp, 0xFF37474F) && save.planet > 0) { save.planet--; save.div = 0; save.race = 0; save.points = 0; save.save(); }
            if (button(c, "Planeta ▶", sx0 + 140 * dp, y, 130 * dp, 44 * dp, 0xFF37474F) && save.planet < save.maxPlanet) { save.planet++; save.div = 0; save.race = 0; save.points = 0; save.save(); }
        }
    }

    // ---------------------------------------------------------------- GARAGEM
    static final String[] TABS = {"Chassi", "Motor", "Suspensão", "Pneus", "Freios", "Aero", "Blindagem", "Frontal", "Pesada", "Traseira", "Utilitário"};

    void drawGarage(Canvas c) {
        float lw = W * 0.38f;
        text(c, "GARAGEM", 20 * dp, 36 * dp, 24, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, money(save.cash), lw - 10 * dp, 36 * dp, 20, 0xFF69F0AE, Paint.Align.RIGHT);
        // plataforma giratória
        rd.camX = 0; rd.camY = 0; rd.S = H / 30f; rd.shakeX = rd.shakeY = 0;
        c.save(); c.translate(lw * 0.5f, H * 0.34f);
        p.setStyle(Paint.Style.FILL); p.setColor(0x55000000); c.drawOval(new RectF(-120 * dp, -22 * dp, 120 * dp, 38 * dp), p);
        p.setColor(0x33FF8A65); c.drawOval(new RectF(-100 * dp, -14 * dp, 100 * dp, 28 * dp), p);
        rd.drawCarModel(c, 0, 0, 0, turn, save.lo, NetSession.SLOT_COLORS[0], now, false);
        c.restore(); rd.S = H / 34f;
        text(c, save.lo.ch().name + " (" + save.lo.ch().kind + ")", lw * 0.5f, H * 0.47f, 15, 0xFFFFFFFF, Paint.Align.CENTER);
        drawRadar(c, lw * 0.5f, H * 0.69f, Math.min(lw * 0.30f, H * 0.13f));
        float bx = 14 * dp, bw = lw * 0.5f - 18 * dp;
        if (button(c, "TESTAR", bx, H - 52 * dp, bw, 40 * dp, 0xFF00897B)) { save.save(); startRace(1); }
        if (button(c, "VOLTAR", bx + bw + 8 * dp, H - 52 * dp, bw, 40 * dp, 0xFF455A64)) { save.save(); go(St.MENU); }

        // abas
        float tx = lw + 6 * dp, ty = 8 * dp, th = 34 * dp;
        float cw = (W - tx - 8 * dp) / 6f;
        for (int i = 0; i < TABS.length; i++) {
            float x = tx + (i % 6) * cw, y = ty + (i / 6) * (th + 4 * dp);
            if (button(c, TABS[i], x + 2 * dp, y, cw - 4 * dp, th, i == tab ? 0xFFD84315 : 0xFF37474F)) { tab = i; scroll = 0; }
        }
        // lista
        float top = ty + (th + 4 * dp) * 2 + 6 * dp, rowH = 66 * dp;
        c.save(); c.clipRect(tx, top, W, H);
        int count = tabCount();
        maxScroll = Math.max(0, count * rowH - (H - top) + 10 * dp);
        for (int i = 0; i < count; i++) {
            float y = top + i * rowH - scroll;
            if (y > H || y + rowH < top) continue;
            drawGarageRow(c, tx, y, W - tx - 8 * dp, rowH - 6 * dp, i);
        }
        c.restore();
    }

    int tabCount() {
        if (tab == 0) return Catalog.CHASSIS.length;
        if (tab <= 6) return Catalog.PARTS[tab - 1].length;
        int cat = tab - 7;
        return Catalog.WEAPONS[cat].length + (cat == 1 || cat == 2 ? 1 : 0);
    }

    void drawGarageRow(Canvas c, float x, float y, float w, float h, int i) {
        String name, info; int price; boolean owned, equipped, locked = false;
        if (tab == 0) {
            i = Catalog.ORDER[i];
            Catalog.Chassis ch = Catalog.CHASSIS[i];
            name = ch.name + " — " + ch.kind; price = ch.price; owned = save.ownChassis[i]; equipped = save.lo.chassis == i; locked = ch.unlock > save.maxPlanet;
            info = "HP " + ch.hp + "  Vel " + (int) ch.baseSpeed + "  Massa " + (int) ch.mass + "  Slots " + ch.tier + (locked ? "  🔒 Planeta " + (ch.unlock + 1) : "");
        } else if (tab <= 6) {
            int cat = tab - 1; Catalog.Part pt = Catalog.PARTS[cat][i];
            name = pt.name; price = pt.price; owned = save.ownPart[cat][i]; equipped = save.lo.part[cat] == i;
            info = partInfo(cat, pt);
        } else {
            int cat = tab - 7; boolean optional = cat == 1 || cat == 2;
            if (optional && i == 0) { name = "— Vazio —"; price = 0; owned = true; equipped = save.lo.weapon[cat] == -1; info = "Sem arma neste compartimento"; }
            else {
                int wi = optional ? i - 1 : i; Catalog.Weapon wd = Catalog.WEAPONS[cat][wi];
                name = wd.name; price = wd.price; owned = save.ownWeapon[cat][wi]; equipped = save.lo.weapon[cat] == wi;
                info = wd.ammo > 0 ? "Munição " + wd.ammo + (cat == 3 ? " cargas" : "") + "  Recarga " + wd.cooldown + "s" : "Munição infinita • superaquece  Recarga " + wd.cooldown + "s";
            }
        }
        p.setStyle(Paint.Style.FILL); p.setColor(equipped ? 0xFF2E5E2E : 0xFF1E1E26); c.drawRoundRect(new RectF(x, y, x + w, y + h), 10 * dp, 10 * dp, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * dp); p.setColor(equipped ? 0xFF69F0AE : 0xFF3A3A48); c.drawRoundRect(new RectF(x, y, x + w, y + h), 10 * dp, 10 * dp, p);
        text(c, name, x + 12 * dp, y + 24 * dp, 16, locked ? 0xFF757575 : 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, info, x + 12 * dp, y + 46 * dp, 11.5f, 0xFFB0BEC5, Paint.Align.LEFT);
        float bw = 110 * dp, bh = 40 * dp;
        String lab; int col;
        if (equipped) { lab = "EQUIPADO"; col = 0xFF2E7D32; }
        else if (owned) { lab = "EQUIPAR"; col = 0xFF1565C0; }
        else if (locked) { lab = "BLOQUEADO"; col = 0xFF424242; }
        else { lab = money(price); col = save.cash >= price ? 0xFFEF6C00 : 0xFF6D4C41; }
        if (button(c, lab, x + w - bw - 8 * dp, y + (h - bh) / 2, bw, bh, col) && !equipped && !locked) garageAct(i, owned, price);
    }

    String partInfo(int cat, Catalog.Part pt) {
        switch (cat) {
            case Catalog.ENGINE: return "Torque " + (int) pt.v[0] + "  +" + (int) pt.v[1] + " vel  Nitro +" + (int) (pt.v[2] * 100) + "%";
            case Catalog.SUSP: return "Amortecimento " + (int) (pt.v[0] * 100) + "%  Anti-rolagem " + (int) (pt.v[1] * 100) + "%";
            case Catalog.TIRES: return "Lat " + pt.v[0] + "  Long " + pt.v[1] + "  Gelo " + (int) (pt.v[3] * 100) + "%  Lama " + (int) (pt.v[4] * 100) + "%";
            case Catalog.BRAKES: return "Frenagem " + (int) pt.v[0] + "  Entrada em curva +" + (int) (pt.v[1] * 100) + "%";
            case Catalog.AERO: return "Downforce " + (int) (pt.v[0] * 100) + "%  Arrasto " + (int) (pt.v[1] * 100) + "%";
            default: return "+" + (int) pt.v[0] + " HP  Cinético -" + (int) (pt.v[1] * 100) + "%  Explosivo -" + (int) (pt.v[2] * 100) + "%  Recarga x" + pt.v[3];
        }
    }

    void garageAct(int i, boolean owned, int price) {
        if (!owned) {
            if (save.cash < price) { toast("Dinheiro insuficiente"); return; }
            save.cash -= price;
        }
        if (tab == 0) { save.ownChassis[i] = true; save.lo.chassis = i; }
        else if (tab <= 6) { save.ownPart[tab - 1][i] = true; save.lo.part[tab - 1] = i; }
        else {
            int cat = tab - 7; boolean optional = cat == 1 || cat == 2;
            if (optional && i == 0) save.lo.weapon[cat] = -1;
            else { int wi = optional ? i - 1 : i; save.ownWeapon[cat][wi] = true; save.lo.weapon[cat] = wi; }
        }
        save.save();
    }

    void drawRadar(Canvas c, float cx, float cy, float r) {
        Car t = new Car(9, "t", save.lo.copy(), 0);
        float spd = (t.baseSpeed - 32f) / 28f, acc = t.accel / 26f, hnd = (t.latGrip * 0.5f + t.downforce * 0.5f + t.ch.turn * 0.2f - 0.2f) / 1.6f;
        float brk = (t.brakeDecel - 20f) / 36f, arm = (t.maxHp - 90f) / 240f;
        float fp = 0; Loadout l = save.lo;
        fp += l.weapon[0] == 0 ? 0.25f : l.weapon[0] == 1 ? 0.45f : 0.6f;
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
        if (button(c, "Música: " + (int) (save.musicVol * 100) + "%  (toque p/ +)", x, y, half, rh, 0xFF37474F)) { save.musicVol = save.musicVol >= 0.95f ? 0f : save.musicVol + 0.15f; audio.musicVol = save.musicVol; save.save(); }
        if (button(c, "Efeitos: " + (int) (save.sfxVol * 100) + "%  (toque p/ +)", x + half + g, y, half, rh, 0xFF37474F)) { save.sfxVol = save.sfxVol >= 0.95f ? 0f : save.sfxVol + 0.2f; audio.sfxVol = save.sfxVol; save.save(); }
        y += rh + g;
        text(c, "Trilha sonora (sintetizada):", x, y + 20 * dp, 14, 0xFFB0BEC5, Paint.Align.LEFT); y += 28 * dp;
        for (int i = 0; i < Catalog.SONGS.length; i++) {
            if (button(c, (i == save.song ? "▶ " : "") + Catalog.SONGS[i], x + (i % 2) * (half + g), y, half, 42 * dp, i == save.song ? 0xFFD84315 : 0xFF37474F)) { save.song = i; audio.setSong(i); save.save(); }
            if (i % 2 == 1) y += 42 * dp + g;
        }
        y += g;
        if (button(c, "Servidor relay online: " + (save.relayHost.isEmpty() ? "(não definido)" : save.relayHost), x, y, w, rh, 0xFF37474F)) prompt("Endereço do relay (ex.: meuservidor.com)", save.relayHost, s -> { save.relayHost = s.trim(); save.save(); });
        y += rh + g;
        if (button(c, "Apagar progresso", x, y, w, rh, 0xFF8E0000)) confirm("Apagar todo o progresso?", () -> { act.runOnUiThread(() -> { save.cash = 5000; save.planet = save.div = save.race = save.points = save.maxPlanet = 0; java.util.Arrays.fill(save.ownChassis, false); save.ownChassis[0] = true; for (boolean[] r : save.ownPart) { java.util.Arrays.fill(r, false); r[0] = true; } for (boolean[] r : save.ownWeapon) java.util.Arrays.fill(r, false); save.ownWeapon[0][0] = true; save.ownWeapon[3][0] = true; Loadout n = new Loadout(); save.lo.chassis = 0; System.arraycopy(n.part, 0, save.lo.part, 0, 6); System.arraycopy(n.weapon, 0, save.lo.weapon, 0, 4); save.save(); }); });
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
                p.setStyle(Paint.Style.FILL); p.setColor(0xFF1E1E26); c.drawRoundRect(new RectF(x, yy, W * 0.62f, yy + 48 * dp), 10 * dp, 10 * dp, p);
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
            p.setStyle(Paint.Style.FILL); p.setColor(r == me ? 0xFF3E2723 : 0xFF1E1E26); c.drawRoundRect(new RectF(x, y, x + bw, y + 44 * dp), 10 * dp, 10 * dp, p);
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
        if (button(c, "CONTINUAR", W / 2f - 130 * dp, H - 62 * dp, 260 * dp, 48 * dp, 0xFFD84315)) { race = null; me = null; go(mode == 0 ? St.CAMPAIGN : mode == 1 ? St.GARAGE : St.MENU); }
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
        p.setStyle(Paint.Style.FILL); p.setColor(0x99000000); c.drawRoundRect(new RectF(x, y, x + 150 * dp, y + 82 * dp), 10 * dp, 10 * dp, p);
        text(c, ordinal(Math.max(1, me.place)) + " / " + race.cars.size(), x + 10 * dp, y + 32 * dp, 28, me.place == 1 ? 0xFFFFD54F : 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, "VOLTA " + Math.min(race.laps, me.lap + 1) + "/" + race.laps, x + 10 * dp, y + 54 * dp, 15, 0xFFFFFFFF, Paint.Align.LEFT);
        text(c, money(me.cashRace), x + 10 * dp, y + 74 * dp, 15, 0xFF69F0AE, Paint.Align.LEFT);
        // minimapa + legenda do locutor
        float ms = Math.min(150 * dp, W * 0.2f);
        rd.drawMinimap(c, race, W / 2f - ms / 2, 8 * dp, ms);
        if (ann.lineT > 0) {
            tp.setTextSize(14 * dp); tp.setTextAlign(Paint.Align.CENTER);
            float w = tp.measureText(ann.line) + 28 * dp;
            p.setColor(0xAA000000); c.drawRoundRect(new RectF(W / 2f - w / 2, 8 * dp + ms * 0.62f + 6 * dp, W / 2f + w / 2, 8 * dp + ms * 0.62f + 34 * dp), 10 * dp, 10 * dp, p);
            text(c, ann.line, W / 2f, 8 * dp + ms * 0.62f + 26 * dp, 14, 0xFFFFCC80, Paint.Align.CENTER);
        }
        // topo-direita: integridade e calor
        float rx = W - 250 * dp, ry = 12 * dp;
        p.setColor(0x99000000); c.drawRoundRect(new RectF(rx, ry, rx + 190 * dp, ry + 60 * dp), 10 * dp, 10 * dp, p);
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
        if (!me.alive) text(c, me.fell ? "FORA DA PISTA!" : "DESTRUÍDO!", W / 2f, H * 0.42f, 40, 0xFFFF5252, Paint.Align.CENTER);
        if (me.finished) text(c, "BANDEIRADA! " + ordinal(me.place), W / 2f, H * 0.38f, 44, 0xFFFFD54F, Paint.Align.CENTER);
        if (me.alive && me.speed() > 6 && race.phase == 1) {
            int i = me.idx; float dot = (me.vx * race.track.tx[i] + me.vy * race.track.ty[i]) / me.speed();
            if (dot < -0.4f) text(c, "CONTRAMÃO!", W / 2f, H * 0.3f, 34, 0xFFFF5252, Paint.Align.CENTER);
        }
        float kmh = me.speed() * 3.6f;
        text(c, (int) kmh + " km/h", W - 20 * dp, 90 * dp, 16, 0xFFFFFFFF, Paint.Align.RIGHT);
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
        c.drawArc(new RectF(f.left + 4 * dp, f.top + 4 * dp, f.right - 4 * dp, f.bottom - 4 * dp), -90, 360 * me.heat, false, p); p.setStyle(Paint.Style.FILL);
        text(c, "FOGO", f.centerX(), f.centerY() + 6 * dp, 17, 0xFFFFFFFF, Paint.Align.CENTER);
        drawWeaponBtn(c, C_ORD, 1, "PESADA");
        drawWeaponBtn(c, C_REAR, 2, "TRASEIRA");
        // nitro / jets
        RectF u = ctlR[C_UTIL];
        p.setColor(ctl[C_UTIL] ? 0xCC00B0FF : 0x8800B0FF); c.drawCircle(u.centerX(), u.centerY(), u.width() / 2, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(5 * dp); p.setColor(0xFFB3E5FC);
        float frac = me.utilMax > 0 ? me.util / me.utilMax : 0;
        c.drawArc(new RectF(u.left + 4 * dp, u.top + 4 * dp, u.right - 4 * dp, u.bottom - 4 * dp), -90, 360 * Math.min(1f, frac), false, p); p.setStyle(Paint.Style.FILL);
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
        if (button(c, "♪ " + Catalog.SONGS[save.song], x, y + bh + g, bw, bh, 0xFF37474F)) { save.song = (save.song + 1) % Catalog.SONGS.length; audio.setSong(save.song); save.save(); }
        if (button(c, "Controle: " + CTRL[save.control], x, y + (bh + g) * 2, bw, bh, 0xFF37474F)) { save.control = (save.control + 1) % 3; tiltBase = tilt; save.save(); }
        if (button(c, "Narrador: " + (save.voice ? "LIGADO" : "DESLIGADO"), x, y + (bh + g) * 3, bw, bh, 0xFF37474F)) { save.voice = !save.voice; ann.voiceOn = save.voice; save.save(); }
        if (button(c, "ABANDONAR CORRIDA", x, y + (bh + g) * 4, bw, bh, 0xFF8E0000)) { paused = false; quitRace(); }
    }
}
