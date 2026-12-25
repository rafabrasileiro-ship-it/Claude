package com.rafa.metalracing;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Simulação completa da corrida (host / solo). No modo cliente só simula o carro local. */
final class Race {
    static final int P_BULLET = 0, P_PLASMA = 1, P_RAIL = 2, P_MISSILE = 3, P_MORTAR = 4, P_BULLET50 = 5;
    static final int H_MINE = 0, H_OIL = 1, H_NAPALM = 2;
    /** Efeitos sonoros: M60, míssil, explosão, estojos de munição, bala na lataria, nitro, contagem, largada, .50, EMP, morteiro, parafusadeira (reparo), dinheiro, batida, mina, óleo, napalm, botão. */
    static final int SFX_SHOT = 0, SFX_MISSILE = 1, SFX_BOOM = 2, SFX_AMMO = 3, SFX_HIT = 4, SFX_NITRO = 5, SFX_BEEP = 6, SFX_GO = 7, SFX_SHOT50 = 8, SFX_EMP = 9, SFX_MORTAR = 10, SFX_REPAIR = 11, SFX_CASH = 12, SFX_CRASH = 13, SFX_MINE = 14, SFX_OIL = 15, SFX_FIRE = 16, SFX_CLICK = 17, SFX_HOOD = 18, SFX_SLAM = 19, SFX_HOIST = 20, SFX_FIT = 21, SFX_START = 22, SFX_WELD = 23, SFX_WHEEL = 24;

    static final class Proj {
        int type, owner, target = -1, bounces; float fl, x, y, z, vx, vy, vz, ttl, mul = 1f; boolean alive = true; int hitMask;
    }
    static final class Hazard {
        int type, owner; float x, y, z, r, ttl, arm, mul = 1f, nx, ny, nz = 1f; boolean ownerLeft;   // n = para cima da superfície onde está
    }

    interface Listener {
        void say(int prio, String text);
        void popup(float x, float y, String text, int color);
        void explosion(float x, float y, float r);
        void sfx(int id);
        /** O mesmo, com o volume que a distância até o jogador deixa passar (0 a 1). */
        default void sfx(int id, float vol) { sfx(id); }
        /** Estojo ejetado pela metralhadora (posição, velocidade lateral, grande = .50). */
        default void casing(float x, float y, float z, float vx, float vy, boolean big) {}
        /** Impacto sem explosão, só para o desenho: 0 = bala na lataria, 1 = batida entre carros (p = força), 2 = pulso EMP (p = direção), 3 = bala na gaiola do globo ou na parede do tubo. */
        default void hit(int kind, float x, float y, float z, float p) {}
    }

    /** Ponta do cano da metralhadora no referencial do carro, em metros de pista: {frente, lado, altura}. side = -1/+1 nas armas duplas e no caça; 0 na simples. */
    static void muzzle(Loadout lo, int side, float[] o) {
        float[] e = Encaixes.P[lo.chassis]; int w = lo.weapon[Catalog.PRIMARY];
        boolean vulcan = w == Catalog.W_VULCAN || w == Catalog.W_VULCANX2, jet = lo.ch().shape == Catalog.SH_JET, dual = jet || Catalog.isDual(w);
        float tip = vulcan ? 1.19f : 1.41f, h = vulcan ? 0.36f : 0.305f, k = CarArt.SCALE;
        o[0] = (e[dual ? Encaixes.DX : Encaixes.GX] + tip) * k; o[1] = dual ? side * e[Encaixes.DY] * k : 0f; o[2] = (dual ? e[Encaixes.DZ] + (jet ? -h : h) : e[Encaixes.GZ] + h) * k;
    }
    private final float[] mz = new float[3];

    /** Eventos que precisam ir pela rede para jogadores remotos. */
    interface NetListener extends Listener {
        void impulse(Car c, float dvx, float dvy, float dvz);
        void slick(Car c);
        void pickup(Car c, int type);
        void respawned(Car c);
        /** Som num carro, para os aparelhos convidados. */
        default void sfxAt(int id, Car c) {}
    }

    final Track track;
    /** Batalha no Globo da Morte (kind 6): um contra um, por pontos. arena: globo e tubo, onde tudo acontece em três dimensões (senão, null). */
    final boolean battle; final Arena arena;
    final Catalog.Planet pl;
    final int planet, div;
    final List<Car> cars = new ArrayList<>();
    final List<Proj> projs = new ArrayList<>();
    final List<Hazard> hazards = new ArrayList<>();
    final float[] pickT;
    final boolean[] pickOn;
    final Random rnd;
    final boolean client;
    final int laps;
    Listener ui;
    NetListener net;
    float countdown = 3.6f, time;
    boolean aboutSaid;
    int phase; // 0 contagem, 1 corrida, 2 encerrando, 3 fim
    float endT;
    final List<Car> finishOrder = new ArrayList<>();
    int leaderId = -1; float leaderSayT;
    final int[] lapLeader = new int[12];
    int localId = 0;
    float sayCool;
    float hudShake;

    Race(int planet, int div, int raceIdx, boolean client, long seed, int laps) { this(planet, div, raceIdx, client, seed, laps, false); }

    Race(int planet, int div, int raceIdx, boolean client, long seed, int laps, boolean withLoop) { this(planet, div, raceIdx, client, seed, laps, withLoop ? 1 : 0); }

    Race(int planet, int div, int raceIdx, boolean client, long seed, int laps, int kind) {
        this.planet = planet; this.div = div; this.client = client; this.laps = laps;
        pl = Catalog.PLANETS[planet]; battle = kind == 6;
        track = new Track(planet, raceIdx, battle ? 2 : kind);
        rnd = new Random(seed);
        java.util.Arrays.fill(lapLeader, -1); arena = track.globe || track.tubo != null ? new Arena(this) : null;
        int np = arena != null ? arena.pick.length : track.pkIdx.length; pickT = new float[np]; pickOn = new boolean[np]; java.util.Arrays.fill(pickOn, true);
    }

    Car addCar(Car c, int gridPos) {
        cars.add(c); c.grid = gridPos; if (arena != null) { c.refill(pl); arena.place(c, gridPos); return c; }
        int row = gridPos / 2, col = gridPos % 2;
        int idx = track.wrap(-4 - Math.round(row * 4.5f));
        float off = col == 0 ? -4.5f : 4.5f;
        float h = track.headingAt(idx);
        c.refill(pl);
        c.place(track.px[idx] + track.nx[idx] * off, track.py[idx] + track.ny[idx] * off, h);
        c.idx = idx;
        track.project(c.x, c.y, idx, c.pr);
        c.lastF = c.pr.idxF; c.progress = -(float) (4 + Math.round(row * 4.5f)) ; c.lastSafe = idx;
        c.gate = -1; c.counted = c.lastF; c.gx = Float.NaN;   // atrás da linha de largada: o próximo ponto de passagem é a própria linha
        c.invuln = 0;
        return c;
    }

    /** Velocidade mínima de entrada para completar o looping (contato garantido no topo da hélice). */
    float screwVmin() { return Track.screwVmin(26f * pl.gravity, track.screwTurns); }
    float loopVmin() { return Track.loopVmin(26f * pl.gravity); }

    Car byId(int id) { for (Car c : cars) if (c.id == id) return c; return null; }

    void say(int prio, String t) { if (ui != null) ui.say(prio, t); if (net != null) net.say(prio, t); }
    void popup(float x, float y, String t, int col) { if (ui != null) ui.popup(x, y, t, col); if (net != null) net.popup(x, y, t, col); }
    void sfx(int id) { if (ui != null) ui.sfx(id); }
    /** Som num carro (tiro, bala na lataria, batida...): mais baixo quanto mais longe do jogador. */
    void sfx(int id, Car c) { if (net != null) net.sfxAt(id, c); if (ui != null) ui.sfx(id, ear(c.x, c.y, c.z)); }
    /** Quanto de um som em (x, y, z) chega ao jogador: inteiro até 12 m, metade a 40 m, nada além de 170 m. */
    float ear(float x, float y, float z) {
        Car m = null; for (int i = 0; i < cars.size(); i++) if (cars.get(i).local) m = cars.get(i);
        if (m == null) return 1f; float dx = x - m.x, dy = y - m.y, dz = z - m.z, d = (float) Math.sqrt(dx * dx + dy * dy + dz * dz);
        return d < 12f ? 1f : d > 170f ? 0f : 1f / (1f + (d - 12f) * .035f);
    }
    void boom(float x, float y, float r) {
        if (ui != null) { ui.explosion(x, y, r); ui.sfx(SFX_BOOM, ear(x, y, exZ)); }
        if (net != null) net.explosion(x, y, r);
    }

    // ---------------------------------------------------------------- disparo
    /** Consome recursos/cooldown localmente. Retorna true se o disparo deve acontecer. */
    boolean tryFire(Car c, int slot) {
        if (!c.alive || phase == 0 || c.fell) return false;
        int w = c.lo.weapon[slot];
        if (w < 0 || c.cd[slot] > 0) return false;
        Catalog.Weapon wd = Catalog.WEAPONS[slot][w];
        if (slot == Catalog.PRIMARY) {
            if (c.overheated || c.ammo[0] <= 0) return false;
            c.ammo[0] = Math.max(0, c.ammo[0] - (Catalog.isDual(w) ? 2 : 1));
            float heatPer = (w == Catalog.W_M60 ? 0.04f : w == Catalog.W_M60X2 ? 0.06f : w == Catalog.W_VULCAN ? 0.06f : 0.09f) * pl.heat / (0.7f + 0.3f * c.recharge) * Catalog.wCdMul(c.lo.wlvl[slot]);
            c.heat += heatPer;
            if (c.heat >= 1f) { c.overheated = true; c.heat = 1f; }
        } else if (slot == Catalog.ORDNANCE || slot == Catalog.REAR) {
            if (c.ammo[slot] <= 0) return false;
            c.ammo[slot]--;
        } else return false;
        c.cd[slot] = wd.cooldown * Catalog.wCdMul(c.lo.wlvl[slot]);
        return true;
    }

    /** Cria o efeito do disparo (host / solo). */
    private float r_cas() { return (float) Math.random(); }

    void spawnFire(Car c, int slot, float x, float y, float yaw, float vx, float vy) {
        int w = c.lo.weapon[slot];
        if (w < 0) return; if (arena != null) { arena.fire(c, slot); return; }
        float fx = (float) Math.cos(yaw), fy = (float) Math.sin(yaw);
        float sp = (float) Math.hypot(vx, vy);
        final float mul = Catalog.wDmgMul(c.lo.wlvl[slot]) * c.pilotWeapon;
        int nProj = projs.size(), nHaz = hazards.size();
        if (slot == Catalog.PRIMARY) {
            c.notePrimaryShot();
            boolean dual = Catalog.isDual(w), heavy = w == Catalog.W_VULCAN || w == Catalog.W_VULCANX2;
            boolean jet = c.ch.shape == Catalog.SH_JET;
            int shots = jet ? (dual ? 2 : 1) : (dual ? 2 : 1);
            for (int k = 0; k < shots; k++) {
                Proj p = new Proj();
                p.owner = c.id;
                int side = jet ? (dual ? (k == 0 ? 1 : -1) : ((c.gunAlt++ & 1) == 0 ? 1 : -1)) : (dual ? (k == 0 ? 1 : -1) : 0);   // o tiro sai da ponta do cano
                muzzle(c.lo, side, mz);
                p.x = x + fx * mz[0] - fy * mz[1]; p.y = y + fy * mz[0] + fx * mz[1];
                p.z = c.z + Math.max(0.6f, mz[2]);
                float v = heavy ? 150f : 125f;
                p.type = heavy ? P_BULLET50 : P_BULLET; p.vx = fx * v + vx * 0.4f; p.vy = fy * v + vy * 0.4f; p.ttl = heavy ? 0.9f : 0.8f;
                projs.add(p);
                if (ui != null) {   // estojo: sai pelo lado da arma que atirou (arma simples: lado direito)
                    float lx = -fy, ly = fx, es = side == 0 ? -1f : side, tip = heavy ? 1.6f : 1.9f;
                    float ex = p.x - fx * (tip + 0.2f) + lx * es * 0.25f, ey = p.y - fy * (tip + 0.2f) + ly * es * 0.25f;
                    float sv = 3.5f + r_cas() * 2.5f;
                    ui.casing(ex, ey, p.z - 0.05f, vx * 0.8f + lx * es * sv - fx * 0.8f, vy * 0.8f + ly * es * sv - fy * 0.8f, heavy);
                }
            }
            sfx(heavy ? SFX_SHOT50 : SFX_SHOT, c);
            if (c.local && heavy) say(2, "Jams into burst!");
        } else if (slot == Catalog.ORDNANCE) {
            if (w == Catalog.W_MISSILE) {
                Proj p = new Proj(); p.type = P_MISSILE; p.owner = c.id; p.x = x + fx * 2.4f; p.y = y + fy * 2.4f; p.z = c.z + 0.8f;
                p.vx = fx * (sp + 12f); p.vy = fy * (sp + 12f); p.ttl = 3.5f;
                float best = 1e9f;
                for (int i_o = 0; i_o < cars.size(); i_o++) { Car o = cars.get(i_o);
                    if (o == c || !o.alive) continue;
                    float dx = o.x - x, dy = o.y - y, dist = (float) Math.hypot(dx, dy);
                    if (dist > 150f || dist < 3f) continue;
                    float ang = Math.abs(Car.wrapAngle((float) Math.atan2(dy, dx) - yaw));
                    if (ang < Math.toRadians(35) && dist < best) { best = dist; p.target = o.id; }
                }
                projs.add(p); sfx(SFX_MISSILE, c);
            } else if (w == Catalog.W_MORTAR) {
                for (int k = 0; k < 2; k++) {
                    Proj p = new Proj(); p.type = P_MORTAR; p.fl = c.z; p.owner = c.id; p.x = x + fx * 2f; p.y = y + fy * 2f; p.z = c.z + 1f;
                    float spread = (k == 0 ? -0.08f : 0.08f);
                    float a = yaw + spread;
                    p.vx = (float) Math.cos(a) * (sp + 38f); p.vy = (float) Math.sin(a) * (sp + 38f); p.vz = 12f + k * 2f; p.ttl = 4f;
                    projs.add(p);
                }
                sfx(SFX_MORTAR, c);
                if (c.local) say(3, "Unleash this hot fury!");
            } else {
                for (int i_o = 0; i_o < cars.size(); i_o++) { Car o = cars.get(i_o);
                    if (o == c || !o.alive) continue;
                    float dx = o.x - x, dy = o.y - y, dist = (float) Math.hypot(dx, dy);
                    float ang = Math.abs(Car.wrapAngle((float) Math.atan2(dy, dx) - yaw));
                    if (dist < 34f && ang < Math.toRadians(40)) { o.empT = 2.5f; o.nitroT = 0; popupAt(o, "EMP!", 0xFF40C4FF); }
                }
                projs.add(emp(c.x, c.y)); if (ui != null) ui.hit(2, c.x, c.y, c.z, yaw);
                sfx(SFX_EMP, c);
            }
        } else if (slot == Catalog.REAR) {
            if (w == Catalog.W_FLAK) {
                c.shieldT = 3f;
                for (Proj p : projs) if ((p.type == P_MISSILE || p.type == P_MORTAR) && p.owner != c.id && Math.hypot(p.x - x, p.y - y) < 16f) p.alive = false;
                for (int i_o = 0; i_o < cars.size(); i_o++) { Car o = cars.get(i_o);
                    if (o == c || !o.alive) continue;
                    float dx = o.x - x, dy = o.y - y;
                    if (Math.hypot(dx, dy) < 10f && dx * fx + dy * fy < 0) { dmg(o, 20f * mul, Car.EXPL, c.id, 0); }
                }
                boomSmall(x, y);
            } else {
                Hazard h = new Hazard(); h.z = c.z; h.owner = c.id; h.x = x - fx * 3.4f; h.y = y - fy * 3.4f;
                if (w == Catalog.W_MINE) { h.type = H_MINE; h.r = 2.8f; h.ttl = 40f; h.arm = 0.4f; }
                else if (w == Catalog.W_OIL) { h.type = H_OIL; h.r = 2.75f; h.ttl = 4f; h.x = x - fx * 8f; h.y = y - fy * 8f; }
                else { h.type = H_NAPALM; h.r = 5.0f; h.ttl = 4f; }
                hazards.add(h); sfx(h.type == H_MINE ? SFX_MINE : h.type == H_OIL ? SFX_OIL : SFX_FIRE, c);
                if (c.local) say(3, w == Catalog.W_MINE ? c.name + " should avoid mines!" : w == Catalog.W_NAPALM ? "Light them up!" : "Oil slick!");
            }
        }
        final float base = slot == Catalog.PRIMARY ? Catalog.WEAPONS[0][w].dmg / 3.5f : 1f;   // o dano-base do projétil é 3,5; escala pela arma
        for (int i = nProj; i < projs.size(); i++) projs.get(i).mul = mul * base;
        for (int i = nHaz; i < hazards.size(); i++) hazards.get(i).mul = mul;
    }

    private Proj emp(float x, float y) { Proj p = new Proj(); p.type = -1; p.x = x; p.y = y; p.ttl = 0.01f; p.alive = false; return p; }
    void boomSmall(float x, float y) { if (ui != null) { ui.explosion(x, y, 8f); ui.sfx(SFX_BOOM, .6f * ear(x, y, exZ)); } if (net != null) net.explosion(x, y, 8f); }
    private void popupAt(Car c, String t, int col) { popup(c.x, c.y, t, col); }

    // ---------------------------------------------------------------- dano
    void dmg(Car c, float amt, int kind, int owner, float ignoreKin) {
        if (c == null || !c.alive) return;
        if (battle) amt *= arena.fury();
        float d = c.damage(amt, kind, ignoreKin);
        if (d > 0 && owner >= 0 && owner != c.id) { c.lastHitBy = owner; c.lastHitT = time; }
        if (d > 0 && c.local) hudShake = Math.min(1f, hudShake + d / 40f);
        if (c.hp <= 0 && !client) destroy(c);
    }

    void destroy(Car c) {
        if (!c.alive) return;
        c.alive = false; c.hp = 0; c.respawnT = 2.5f + c.skipT; c.skipT = 0f; c.deaths++;
        c.vx = c.vy = 0; if (arena != null) { c.gvx = c.gvy = c.gvz = 0f; c.gsp = 0f; exZ = c.z; }
        if (c.fell) {   // caiu para fora do circuito: renasce no centro da pista, no ponto (da pista) onde explodiu
            Track.Proj tp = new Track.Proj();
            track.project(c.x, c.y, c.idx, tp);
            c.fallOut = Math.abs(tp.d) > track.halfW; c.fallIdx = tp.idx;
        }
        boom(c.x, c.y, 11f);
        Car k = (c.lastHitBy >= 0 && time - c.lastHitT < 6f) ? byId(c.lastHitBy) : null;
        if (c.fell) {
            say(5, c.name + " is in another time zone!");
        } else if (k != null && k != c) {
            say(6, k.name + (k.kills % 2 == 0 ? " scores a first-place knockout!" : " blows " + c.name + " away!"));
        } else say(4, c.name + " gets blown away!");
        if (battle) { if (k != null && k != c) k.kills++; arena.point(c); }
        else if (k != null && k != c) {
            k.kills++; k.attackBonus++; k.cashRace += 1000;
            popup(k.x, k.y, "Bônus de ataque! R$ 1.000", 0xFFFFD54F);
        }
        c.lastHitBy = -1;
    }

    void respawn(Car c) {
        if (arena != null) { arena.respawn(c); return; }
        int i = c.fell ? track.wrap(c.lastSafe - 12) : c.lastSafe;
        if (c.fell && c.fallOut) {   // queda para fora da pista: centro da pista no ponto onde explodiu (se esse ponto não for vão/rampa/looping, senão o último trecho seguro)
            int fi = track.wrap(c.fallIdx), zz = track.zoneAt(fi);
            i = (zz == Track.GAP || zz == Track.RAMP || track.inLoopZone(fi)) ? c.lastSafe : fi;
        }
        if (track.gates != null) {   // o renascimento nunca leva o carro para outra parte do circuito: fica perto de onde a contagem de voltas o tem
            float a = lapDelta(i, c.counted);
            if (a > 80f || a < -track.n / 4f) i = (int) c.counted;
        }
        i = track.safeRespawn(i);   // nunca recomeça dentro de um vão (nem logo antes dele, sem espaço para ganhar velocidade)
        c.fallOut = false; c.overWall = false;
        c.inLoop = false; c.onScrew = false; c.onTL = false; c.loopFail = false; c.loopCrash = false;
        track.project(track.px[i], track.py[i], i, c.pr);
        c.place(track.px[i], track.py[i], track.headingAt(i));
        if (track.kind == 3) c.z = track.rampZ[i];
        c.vx = (float) Math.cos(c.yaw) * 14f; c.vy = (float) Math.sin(c.yaw) * 14f;
        c.hp = c.maxHp; c.alive = true; c.invuln = 2.2f;
        c.fell = false; c.idx = i;
        float d = c.pr.idxF - c.lastF;
        if (d > track.n / 2f) d -= track.n; else if (d < -track.n / 2f) d += track.n;
        c.progress += d; c.lastF = c.pr.idxF;
        c.heat = 0; c.overheated = false;
    }

    float exZ;   // altura do evento que explode (pista de dois níveis, globo e tubo)
    void explode(float x, float y, float r, float dmgAmt, int owner, boolean selfHit, float launch) {
        boom(x, y, r);
        for (int i_c = 0; i_c < cars.size(); i_c++) { Car c = cars.get(i_c);
            if (!c.alive) continue;
            if (c.id == owner && !selfHit) continue;
            float d = (float) Math.hypot(c.x - x, c.y - y);
            if (d > r + 1.2f || track.kind == 3 && Math.abs(c.z - exZ) > 5f) continue;
            float f = 1f - Math.min(1f, d / (r + 1.2f)) * 0.55f;
            dmg(c, dmgAmt * f, Car.EXPL, owner, 0);
            float nx = d > 0.1f ? (c.x - x) / d : 0f, ny = d > 0.1f ? (c.y - y) / d : 1f;
            if (!c.remote) { c.vx += nx * 9f * f; c.vy += ny * 9f * f; if (launch > 0) { c.vz = launch * f; c.grounded = false; c.z += 0.2f; } }
            else if (net != null) net.impulse(c, nx * 9f * f, ny * 9f * f, launch * f);
        }
    }

    // ---------------------------------------------------------------- passo
    void step(float dt) {
        if (phase == 0) {
            float prev = countdown;
            countdown -= dt;
            if (!aboutSaid && countdown < 1.0f && countdown > 0f) { aboutSaid = true; say(5, "It's about to blow!"); }
            if ((int) Math.ceil(prev) != (int) Math.ceil(countdown) && countdown > 0) sfx(SFX_BEEP);
            if (countdown <= 0) { phase = 1; sfx(SFX_GO); say(9, "Let the carnage begin!"); }
        } else time += dt;
        boolean go = phase != 0;

        for (int i = 0; i < cars.size(); i++) cars.get(i).savePrev();
        for (int i_c = 0; i_c < cars.size(); i_c++) { Car c = cars.get(i_c);
            if (c.remote) {
                if (client) continue;
                if (!c.alive) { c.respawnT -= dt; if (c.respawnT <= 0) { respawn(c); if (net != null) net.respawned(c); } }
                else remoteTrack(c);
                continue;
            }
            if (!c.alive) {
                if (!client) { c.respawnT -= dt; if (c.respawnT <= 0) respawn(c); }
                continue;
            }
            if (!c.human && !client) AI.drive(c, this, dt);
            if (c.finished && c.human) { c.throttle = 0.6f; c.brake = 0; }
            c.update(dt, track, pl, go);
            boolean onOil = c.surface == Track.OIL && c.grounded;   // rodou no óleo da pista (entrando rápido)
            if (onOil && !c.wasOil && c.speed() > 12f && !c.ch.hover) say(4, "Spin out!");
            c.wasOil = onOil;
            if (!track.globe && c.alive && c.grounded && phase == 1 && c.speed() > 8f && Math.cos(Car.wrapAngle(c.yaw - track.headingAt(c.idx))) < -0.5f) {   // contramão
                c.wrongT += dt;
                if (c.wrongT > 1.5f && !c.wrongSaid) { c.wrongSaid = true; say(3, c.name + " is headed the wrong way!"); }
            } else { c.wrongT = 0f; c.wrongSaid = false; }
            if (c.globeCrash) { c.globeCrash = false; if (c.invuln <= 0f || track.tubo != null) { c.hp = 0; c.loopCrash = true; say(5, c.name + " hits the cage!"); } }
            if (c.loopDone) { c.loopDone = false; say(3, c.name + (track.kind == 3 ? (c.z > -10f ? " nails the corkscrew!" : " nails the loop!") : c.rodeScrew ? " nails the corkscrew!" : " nails the loop!")); }
            if (c.loopFail && c.grounded && !c.inLoop) {   // caiu do looping: explode ao tocar o chão e reaparece depois dele
                c.loopFail = false; c.loopCrash = true; c.hp = 0; c.fell = false;
                say(5, c.name + " can't make the loop!");
            }
            if (c.fell && !client) destroy(c);
            if (c.hp <= 0 && c.alive && !client) destroy(c);
        }
        if (client) { if (arena != null) arena.drift(dt); return; }

        if (arena != null) { arena.step(dt); if (track.tubo != null) stepProgress(dt); return; }
        collide(dt);
        stepProj(dt);
        stepHazards(dt);
        stepPickups(dt);
        stepProgress(dt);
    }

    /** Host: acompanha progresso de carros controlados por outros aparelhos. */
    void remoteTrack(Car c) {
        if (arena != null) return;
        if (track.kind == 3 && c.inLoop && c.onTL) {   // numa transição da pista de dois níveis as retas se sobrepõem em planta: o progresso vem da posição q na fita
            float f = track.tlEntry[c.tlB ? 1 : 0] + Math.max(0f, Math.min(Track.TL_Q, c.screwX)) / Track.SPACING, d = f - c.lastF;
            if (d > track.n / 2f) d -= track.n; else if (d < -track.n / 2f) d += track.n;
            c.progress += d; c.lastF = f >= track.n ? f - track.n : f;
            c.idx = track.wrap(Math.round(f));
            return;
        }
        track.project(c.x, c.y, c.idx, c.pr);
        c.idx = c.pr.idx;
        float d = c.pr.idxF - c.lastF;
        if (d > track.n / 2f) d -= track.n; else if (d < -track.n / 2f) d += track.n;
        c.progress += d; c.lastF = c.pr.idxF;
        int z = track.zoneAt(c.idx);
        if (track.screwIdx >= 0 && c.inLoop && c.onScrew) { c.lastSafe = track.screwExit; c.skipT = track.screwPenalty(c.x, c.y); }   // o outro aparelho está no parafuso: se cair, volta depois dele
        else if (!c.inLoop && c.z > (track.kind == 3 ? track.rampZ[c.idx] : 0f) - 0.5f && z != Track.GAP && z != Track.RAMP && Math.abs(c.pr.d) < track.halfW && (track.kind == 3 || !track.inLoopZone(c.idx))) { c.lastSafe = c.idx; c.skipT = 0f; }
    }

    /** Cliente: reposiciona o carro local após respawn ordenado pelo host. */
    void applyRespawn(Car c, float x, float y, float yaw, float vx, float vy) {
        c.place(x, y, yaw); c.vx = vx; c.vy = vy;
        c.hp = c.maxHp; c.alive = true; c.fell = false; c.invuln = 2.2f; c.heat = 0; c.overheated = false;
        track.project(x, y, track.kind == 3 ? track.nearestLevel(x, y, yaw) : -1, c.pr); c.idx = c.pr.idx; c.lastF = c.pr.idxF; c.lastSafe = c.idx;
        if (track.kind == 3) c.z = track.rampZ[c.idx];
    }

    private void collide(float dt) {
        int n = cars.size();
        for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) {
            Car a = cars.get(i), b = cars.get(j);
            if (!a.alive || !b.alive) continue;
            if (a.inLoop && b.inLoop) { if (a.onScrew == b.onScrew && a.onTL == b.onTL && a.tlB == b.tlB) rails(a, b, dt); continue; }
            float dx = b.x - a.x, dy = b.y - a.y, d = (float) Math.hypot(dx, dy);
            if (d >= 5.4f || d < 0.01f || Math.abs(a.z - b.z) > 2f) continue;
            float nx = dx / d, ny = dy / d;
            float rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
            float inv = 1f / a.mass + 1f / b.mass;
            float push = (5.4f - d) * 0.5f;
            if (!a.remote && !a.inLoop) { a.x -= nx * push; a.y -= ny * push; }   // quem está na fita não sai do lugar em planta
            if (!b.remote && !b.inLoop) { b.x += nx * push; b.y += ny * push; }
            if (rel > 3f && ui != null) ui.hit(1, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(a.z, b.z) + 0.8f, rel);
            if (rel > 0) {
                float jn = (1f + 0.35f) * rel / inv;
                float ax = -nx * jn / a.mass, ay = -ny * jn / a.mass, bx = nx * jn / b.mass, by = ny * jn / b.mass;
                if (!a.remote) { a.vx += ax; a.vy += ay; } else if (net != null) net.impulse(a, ax, ay, 0);
                if (!b.remote) { b.vx += bx; b.vy += by; } else if (net != null) net.impulse(b, bx, by, 0);
                if (rel > 7f) {
                    dmg(a, rel * 0.30f * b.mass / (a.mass + b.mass) * 2f, Car.KIN, b.id, 0);
                    dmg(b, rel * 0.30f * a.mass / (a.mass + b.mass) * 2f, Car.KIN, a.id, 0);
                    sfx(SFX_CRASH, a);
                }
            }
        }
    }

    private final float[] fr = new float[12];
    /** Ângulo já percorrido no looping. O carro de outro aparelho só traz a inclinação, que é o mesmo ângulo. */
    private static float turn(Car c) { return c.remote ? c.pitch : c.loopTh; }
    /** Posição lateral na fita. A do carro de outro aparelho não vem pela rede: sai do ponto em que ele está. */
    private float across(Car c) {
        if (!c.remote) return c.loopLat; Track t = track;
        if (!c.onScrew && !c.onTL) { int i = t.loopIdx; return (c.x - t.px[i]) * t.nx[i] + (c.y - t.py[i]) * t.ny[i] - t.loopDir * Track.loopLat(c.pitch); }
        int w = c.onTL ? c.tlB ? 2 : 1 : 0; t.ride(w, c.screwX, 0f, fr); return ((c.x - fr[0]) * fr[9] + (c.y - fr[1]) * fr[10] + (c.z - fr[2]) * fr[11]) * t.halfW / t.rideHalf(w, c.screwX);
    }
    /** Dois carros na mesma fita (looping, parafuso, dois níveis) andam como sobre trilhos: eles escorregam para os lados até caberem e o de trás cede, de uma vez, a velocidade que tinha a mais. */
    private void rails(Car a, Car b, float dt) {
        float ds = a.onScrew || a.onTL ? b.screwX - a.screwX : (turn(b) - turn(a)) * Track.LOOP_R; if (Math.abs(ds) >= 5.4f) return; float dl = across(b) - across(a), d = (float) Math.hypot(ds, dl); if (d >= 5.4f) return;
        float k = Math.min(4f * dt, (5.4f - d) * .5f) * (dl >= 0f ? 1f : -1f);
        if (!a.remote) a.loopLat = Math.max(-10f, Math.min(10f, a.loopLat - k)); if (!b.remote) b.loopLat = Math.max(-10f, Math.min(10f, b.loopLat + k));
        Car r = ds > 0f ? a : b, f = r == a ? b : a; float rel = r.loopV - f.loopV; if (r.remote || f.remote || rel <= 0f || Math.abs(dl) > 3.4f) return;
        float g = 26f * pl.gravity, min = 1.005f * (a.onScrew ? Track.screwVmin(g, track.screwTurns) : a.onTL ? Track.tlVmin(g) : Track.loopVmin(g)), jn = 1.35f * rel / (1f / a.mass + 1f / b.mass);
        r.loopV = Math.min(r.loopV, Math.max(min, r.loopV - jn / r.mass)); f.loopV += jn / f.mass; if (rel > 3f && ui != null) ui.hit(1, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(a.z, b.z) + .8f, rel);
        if (rel > 7f) { dmg(a, rel * .60f * b.mass / (a.mass + b.mass), Car.KIN, b.id, 0); dmg(b, rel * .60f * a.mass / (a.mass + b.mass), Car.KIN, a.id, 0); sfx(SFX_CRASH, a); }
    }

    private boolean segHit(float x0, float y0, float x1, float y1, Car c, float r) {
        float dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
        float t = l2 < 1e-6f ? 0f : ((c.x - x0) * dx + (c.y - y0) * dy) / l2;
        t = Math.max(0f, Math.min(1f, t));
        float qx = x0 + dx * t - c.x, qy = y0 + dy * t - c.y;
        return qx * qx + qy * qy < r * r;
    }

    private void stepProj(float dt) {
        float g = 26f * pl.gravity;
        for (int i = projs.size() - 1; i >= 0; i--) {
            Proj p = projs.get(i);
            if (!p.alive) { projs.remove(i); continue; }
            float ox = p.x, oy = p.y;
            exZ = p.type == P_MORTAR ? p.fl : p.z - 0.9f;
            p.ttl -= dt;
            if (p.type == P_MISSILE) {
                Car t = p.target >= 0 ? byId(p.target) : null;
                if (t != null && t.alive) {
                    float want = (float) Math.atan2(t.y - p.y, t.x - p.x);
                    float cur = (float) Math.atan2(p.vy, p.vx);
                    float diff = Car.wrapAngle(want - cur);
                    float step = Math.max(-3.2f * dt, Math.min(3.2f * dt, diff));
                    float sp = Math.min(105f, (float) Math.hypot(p.vx, p.vy) + 46f * dt);
                    cur += step;
                    p.vx = (float) Math.cos(cur) * sp; p.vy = (float) Math.sin(cur) * sp;
                    // escudo de flak desvia
                    if (t.shieldT > 0 && Math.hypot(t.x - p.x, t.y - p.y) < 14f) { p.alive = false; boomSmall(p.x, p.y); continue; }
                }
            }
            if (p.type == P_MISSILE && (p.target < 0 || byId(p.target) == null || !byId(p.target).alive)) {   // sem alvo: também acelera em linha reta
                float sp0 = (float) Math.hypot(p.vx, p.vy);
                if (sp0 > 0.1f) { float sp1 = Math.min(105f, sp0 + 46f * dt), k = sp1 / sp0; p.vx *= k; p.vy *= k; }
            }
            if (p.type == P_MORTAR) {
                p.vz -= g * dt; p.z += p.vz * dt;
                if (p.z <= p.fl + 0.2f && p.vz < 0) {
                    p.bounces++; p.z = p.fl + 0.2f; p.vz = Math.max(5f, -p.vz * 0.55f); p.vx *= 0.72f; p.vy *= 0.72f;
                    if (p.bounces >= 3) { explode(p.x, p.y, 8f, 34f * p.mul, p.owner, false, 5f); p.alive = false; continue; }
                }
            }
            p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.ttl <= 0) {
                if (p.type == P_MISSILE || p.type == P_MORTAR) explode(p.x, p.y, p.type == P_MISSILE ? 7f : 8f, (p.type == P_MISSILE ? 40f : 34f) * p.mul, p.owner, false, 0);
                p.alive = false; continue;
            }
            for (int i_c = 0; i_c < cars.size(); i_c++) { Car c = cars.get(i_c);
                if (c.id == p.owner || !c.alive) continue;
                if (p.type == P_MORTAR) {
                    if (p.z - p.fl < 3.5f && p.z > p.fl - 3f && Math.hypot(c.x - p.x, c.y - p.y) < 4.5f) { explode(p.x, p.y, 8f, 34f * p.mul, p.owner, false, 5f); p.alive = false; break; }
                    continue;
                }
                if (Math.abs(c.z + 0.8f - p.z) > 4f) continue;
                if (!segHit(ox, oy, p.x, p.y, c, 2.85f)) continue;
                if ((p.hitMask & (1 << c.id)) != 0) continue;
                switch (p.type) {
                    case P_BULLET50: case P_BULLET: dmg(c, 3.5f * p.mul, Car.KIN, p.owner, 0); p.alive = false; sfx(SFX_HIT, c); if (ui != null) ui.hit(0, c.x - p.vx * 0.013f, c.y - p.vy * 0.013f, p.z, c.id); break;
                    case P_PLASMA: dmg(c, 9f * p.mul, Car.ENERGY, p.owner, 0.25f); c.burnT = Math.max(c.burnT, 0.6f); p.alive = false; sfx(SFX_HIT, c); break;
                    case P_RAIL:
                        dmg(c, 52f * p.mul, Car.KIN, p.owner, 0); p.hitMask |= 1 << c.id;
                        float l = (float) Math.hypot(p.vx, p.vy);
                        if (!c.remote) { c.vx += p.vx / l * 14f; c.vy += p.vy / l * 14f; } else if (net != null) net.impulse(c, p.vx / l * 14f, p.vy / l * 14f, 0);
                        sfx(SFX_HIT, c); break;
                    case P_MISSILE:
                        if (c.shieldT > 0) { p.alive = false; boomSmall(p.x, p.y); }
                        else { explode(p.x, p.y, 7f, 40f * p.mul, p.owner, false, 0); p.alive = false; }
                        break;
                    default: break;
                }
                if (!p.alive) break;
            }
        }
    }

    private void stepHazards(float dt) {
        for (int i = hazards.size() - 1; i >= 0; i--) {
            Hazard h = hazards.get(i);
            h.ttl -= dt; if (h.arm > 0) h.arm -= dt;
            exZ = h.z;
            if (h.ttl <= 0) { hazards.remove(i); continue; }
            for (int i_c = 0; i_c < cars.size(); i_c++) { Car c = cars.get(i_c);
                if (!c.alive || (track.kind == 3 ? Math.abs(c.z - h.z) > 4f : c.z > 2.5f)) continue;
                float d = (float) Math.hypot(c.x - h.x, c.y - h.y);
                if (h.type == H_MINE) {
                    if (h.arm <= 0 && d < h.r + 0.8f && (c.id != h.owner || h.ttl < 38.5f)) {
                        say(4, "Ouch!");
                        explode(h.x, h.y, 7f, 55f * h.mul, h.owner, true, 13f);
                        hazards.remove(i); break;
                    }
                } else if (h.type == H_OIL && c.id == h.owner && !h.ownerLeft) {
                    // quem solta o óleo só fica vulnerável depois de sair da poça (e voltar a entrar nela)
                    if (d >= h.r + 1f) h.ownerLeft = true;
                } else if (d < h.r) {
                    if (h.type == H_OIL && !c.ch.hover) {
                        if (c.slickT <= 0 && !c.remote) { c.slickSpin = (rnd.nextBoolean() ? 1 : -1) * 3.2f; c.spinT = 0.9f; say(4, "Spin out!"); }
                        c.slickT = 0.35f;
                        if (c.remote && net != null) net.slick(c);
                    } else if (h.type == H_NAPALM) {
                        c.burnT = Math.max(c.burnT, 0.5f);
                        if (c.hp - 14f * dt <= 0 || true) { c.lastHitBy = h.owner; c.lastHitT = time; }
                    }
                }
            }
        }
    }

    private void stepPickups(float dt) {
        for (int i = 0; i < pickOn.length; i++) {
            if (!pickOn[i]) { pickT[i] -= dt; if (pickT[i] <= 0) pickOn[i] = true; continue; }
            int idx = track.pkIdx[i];
            float px = track.px[idx] + track.nx[idx] * track.pkOff[i], py = track.py[idx] + track.ny[idx] * track.pkOff[i];
            for (int i_c = 0; i_c < cars.size(); i_c++) { Car c = cars.get(i_c);
                if (!c.alive || c.z - (track.kind == 3 ? track.rampZ[idx] : 0f) > 2f || Math.hypot(c.x - px, c.y - py) > 3.4f) continue;
                pickOn[i] = false; pickT[i] = 12f;
                picked(c, track.pkType[i]);
                break;
            }
        }
    }

    static int pickSfx(int t) { return t == 0 ? SFX_CASH : t == 1 ? SFX_REPAIR : SFX_AMMO; }
    /** Som do disparo da arma de um lugar (para quem atira num aparelho convidado, em que o disparo é criado pelo anfitrião). -1: o flak já soa pela explosão que o anfitrião avisa. */
    static int fireSfx(Loadout l, int slot) {
        int w = l.weapon[slot]; if (slot == Catalog.PRIMARY) return w == Catalog.W_VULCAN || w == Catalog.W_VULCANX2 ? SFX_SHOT50 : SFX_SHOT;
        if (slot == Catalog.ORDNANCE) return w == Catalog.W_MISSILE ? SFX_MISSILE : w == Catalog.W_MORTAR ? SFX_MORTAR : SFX_EMP; return w == Catalog.W_MINE ? SFX_MINE : w == Catalog.W_OIL ? SFX_OIL : w == Catalog.W_FLAK ? -1 : SFX_FIRE;
    }
    /** O carro apanhou um item: 0 = dinheiro, 1 = reparo, 2 = munição. O som é só para quem dirige. */
    void picked(Car c, int t) {
        if (c.local) sfx(pickSfx(t));
        if (t == 0) { c.cashRace += 1000; popup(c.x, c.y, "+R$ 1.000", 0xFF69F0AE); }
        else if (t == 1) { c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.5f); popup(c.x, c.y, "+50% de blindagem", 0xFF69F0AE); }
        else {
            for (int s = 0; s <= 2; s++) if (c.lo.weapon[s] >= 0) c.ammo[s] += Math.max(1, c.lapAmmo(s) / 2);
            c.util = Math.min(c.utilMax, c.util + 1f); c.heat = 0; c.overheated = false;
            popup(c.x, c.y, "Munição!", 0xFF40C4FF);
            if (c.local) say(2, "Power's up!");
        }
        if (c.remote && net != null) net.pickup(c, t);
    }

    /** Distância de b até a ao longo do circuito, em amostras, pelo caminho mais curto (negativa = a está atrás de b). */
    private float lapDelta(float a, float b) { float d = a - b, n = track.n; while (d > n / 2f) d -= n; while (d < -n / 2f) d += n; return d; }

    /** +1 ou -1 se o carro cruzou de verdade, desde a última conferência, a linha do ponto i para a frente ou para trás. */
    private int crossed(Car c, int i) {
        if (Float.isNaN(c.gx) || Math.abs(lapDelta(c.lastF, i)) > 30f) return 0;   // (longe desse ponto no circuito: é outro trecho que passa por perto)
        float ax = c.gx - track.px[i], ay = c.gy - track.py[i], bx = c.x - track.px[i], by = c.y - track.py[i];
        float a0 = ax * track.tx[i] + ay * track.ty[i], a1 = bx * track.tx[i] + by * track.ty[i];
        if ((a0 < 0f) == (a1 < 0f) || Math.abs(a1 - a0) > 30f || Math.abs(bx * track.nx[i] + by * track.ny[i]) > track.halfW + 8f) return 0;   // (salto de mais de 30 m é renascimento ou rede, não travessia)
        return a1 < 0f ? -1 : 1;
    }

    /**
     * Contagem de voltas por pontos de passagem. A posição calculada sobre a pista só ordena os carros dentro de um trecho; a volta só anda quando o
     * carro passa, em ordem, pelos quatro pontos do circuito (track.gates): cruzando a linha do ponto ou já rodando na pista logo depois dele.
     * Uma conta que se perca (voo para fora da pista, pancada, renascimento, atraso de rede) não tem como dar nem tirar uma volta.
     */
    private void lapGate(Car c) {
        final int[] g = track.gates; final int n = track.n; final float far = c.remote ? n / 3f : n / 5f;   // carro de outro aparelho pode saltar por atraso da rede
        int cur = Math.floorMod(c.gate, 4), next = (cur + 1) % 4, cross = c.inLoop ? 0 : crossed(c, g[next]) > 0 ? 1 : crossed(c, g[cur]) < 0 ? -1 : 0;
        final int at = track.wrap(Math.round(c.lastF)); float rx = c.x - track.px[at], ry = c.y - track.py[at], reach = track.halfW + 4f;
        boolean road = !c.inLoop && (c.remote || c.grounded) && rx * rx + ry * ry <= reach * reach;   // só vale se o carro está de fato nesse ponto da pista
        float ahead = lapDelta(c.lastF, g[next]), behind = lapDelta(c.lastF, g[cur]);
        if (cross > 0 || cross == 0 && road && ahead > .5f && ahead <= far) c.gate++;
        else if (cross < 0 || road && behind < -.5f && behind >= -far) c.gate--;
        cur = Math.floorMod(c.gate, 4);
        float len = (cur == 3 ? n : g[cur + 1]) - g[cur], off = Math.max(0f, Math.min(len - .01f, lapDelta(c.lastF, g[cur])));
        c.counted = g[cur] + off; c.progress = Math.floorDiv(c.gate, 4) * n + c.counted;
        c.gx = c.x; c.gy = c.y;
    }

    private void stepProgress(float dt) {
        int n = track.n;
        for (int i_c = 0; i_c < cars.size(); i_c++) { Car c = cars.get(i_c);
            if (track.gates != null && c.alive) lapGate(c);
            int lapNow = Math.max(0, (int) Math.floor(c.progress / n));
            if (lapNow > c.lap && !c.finished) {
                c.lap = lapNow;
                if (c.place == 1) c.firstLaps++; else c.firstLaps = 0;
                if (c.firstLaps >= 2 && c.lap < laps) say(5, c.name + " is dominating the race!");
                if (!c.remote) for (int s = 0; s <= 2; s++) c.ammo[s] = c.lapAmmo(s); // nova volta: recarrega a cota, sem acumular a sobra
                if (c.lap < laps) {
                    if (lapLeader[c.lap] < 0) {
                        lapLeader[c.lap] = c.id; c.cashRace += 500; popup(c.x, c.y, "Bônus de volta! R$ 500", 0xFF69F0AE);
                    }
                    if (c.local) say(3, c.lap == laps - 1 ? "Final lap!" : "Lap " + (c.lap + 1) + "!");
                }
            }
            if (!c.finished && c.progress >= laps * n) {
                c.finished = true; finishOrder.add(c);
                // instante exato da travessia: dois carros que cruzam a linha no mesmo passo não empatam
                c.finishTime = time - Math.min(dt, (c.progress - laps * n) * Track.SPACING / Math.max(5f, c.speed()));
                say(7, finishOrder.size() == 2 ? c.name + " finishes second!" : finishOrder.size() == 3 ? c.name + " takes third!" : c.name + " takes the checkered flag!");
            }
        }
        // ranking
        List<Car> order = new ArrayList<>(cars);
        order.sort((a, b) -> {
            if (a.finished != b.finished) return a.finished ? -1 : 1;
            if (a.finished) return Float.compare(a.finishTime, b.finishTime);
            int q = Float.compare(b.progress, a.progress); return q != 0 ? q : a.grid - b.grid;
        });
        for (int i = 0; i < order.size(); i++) order.get(i).place = i + 1;
        if (phase == 1 && !order.isEmpty()) {
            Car lead = order.get(0);
            sayCool -= dt;
            if (leaderId != lead.id) {
                if (leaderId >= 0 && sayCool <= 0 && time > 5f) { say(2, lead.name + " surges into the lead!"); sayCool = 8f; }
                leaderId = lead.id;
            }
        }
        // fim
        boolean humansDone = true, allDone = true, anyHuman = false;
        for (int i_c = 0; i_c < cars.size(); i_c++) { Car c = cars.get(i_c); if (c.human) { anyHuman = true; if (!c.finished) humansDone = false; } if (!c.finished) allDone = false; }
        if (!anyHuman) humansDone = false;
        if (phase == 1 && (humansDone || allDone)) { phase = 2; endT = 3.5f; }
        if (phase == 2) { endT -= dt; if (endT <= 0 || allDone) phase = 3; }
        if (phase == 1 && !finishOrder.isEmpty() && time - finishOrder.get(0).finishTime > 70f) phase = 3;
    }

    /** Posição final (1..n) já com os não-terminados ordenados por progresso. */
    List<Car> standings() {
        List<Car> o = new ArrayList<>(cars); if (battle) { arena.rank(); o.sort((a, b) -> a.place - b.place); return o; }
        o.sort((a, b) -> {
            if (a.finished != b.finished) return a.finished ? -1 : 1;
            if (a.finished) return Float.compare(a.finishTime, b.finishTime);
            return Float.compare(b.progress, a.progress);
        });
        return o;
    }
}
