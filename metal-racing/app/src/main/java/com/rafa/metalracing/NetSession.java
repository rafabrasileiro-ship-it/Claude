package com.rafa.metalracing;

import java.net.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Lobby + sincronização de corrida: host autoritativo, 20 Hz, UDP confiável por cima para eventos. */
final class NetSession implements Race.NetListener {
    /** Versão das regras (estatísticas, pistas, mensagens): só aparelhos com o mesmo número correm juntos. Subir quando elas mudarem. */
    static final int RULES = 113;
    static final int T_JOIN = 2, T_WELCOME = 3, T_FULL = 4, T_LOBBY = 5, T_SNAP = 7, T_STATE = 8, T_REL = 9, T_ACK = 10, T_LEAVE = 11, T_READY = 12;
    static final int E_START = 1, E_FIRE = 2, E_IMPULSE = 3, E_PICKUP = 4, E_SAY = 5, E_POPUP = 6, E_BOOM = 7, E_RESPAWN = 8, E_END = 9;
    static final String[] BOT_NAMES = Pilots.shortNames();
    static final int[] SLOT_COLORS = {0xFFE53935, 0xFF1E88E5, 0xFF43A047, 0xFFFDD835};

    final boolean host;
    Net.Transport tr;
    Net.Peer hostPeer;
    int mySlot;
    final String myName;
    Loadout myLo;
    int budget;      // 0 = sem orçamento (cada um usa a própria garagem); >0 = dinheiro igual para todos montarem o carro
    int planet, div, raceIdx;
    boolean duel;    // sala de batalha no Globo da Morte: só dois jogadores (ou um contra o computador)
    String status = "Conectando…";
    boolean connected, full, closed;
    volatile boolean startReady; // cliente: START recebido
    Race race;
    Race.Listener uiForClient;

    // lobby
    final String[] names = new String[4];
    final Loadout[] los = new Loadout[4];
    final boolean[] used = new boolean[4], ready = new boolean[4];

    // START
    int stPlanet, stDiv, stRace, stLaps; boolean stDuel;
    long stSeed;
    final int[] stKind = new int[4];
    final String[] stName = new String[4];
    final Loadout[] stLo = new Loadout[4];

    // fim
    boolean endReceived;
    final int[] endPlace = new int[4], endCash = new int[4], endKills = new int[4];
    final boolean[] endFinished = new boolean[4];

    private DatagramSocket beaconSock;
    private float beaconT, lobbyT, netT, joinT, hbT;
    private int lastSnapMs = -1;
    private long t0 = System.nanoTime();
    private long lastRx;

    private NetSession(boolean host, String name, Loadout lo) { this.host = host; myName = name; myLo = lo; }

    static NetSession createHost(String name, Loadout lo, int planet, int div, int raceIdx, String relayHost, String code) {
        NetSession s = new NetSession(true, name, lo);
        s.planet = planet; s.div = div; s.raceIdx = raceIdx;
        try {
            s.tr = new Net.Transport(true, relayHost, code);
            if (relayHost == null) s.beaconSock = new DatagramSocket();
            s.status = relayHost == null ? "Sala aberta na rede local" : "Sala online: " + code;
            s.connected = true;
        } catch (Exception e) { s.status = "Erro: " + e.getMessage(); s.closed = true; }
        s.mySlot = 0; s.used[0] = true; s.names[0] = name; s.los[0] = lo; s.ready[0] = true;
        return s;
    }

    static NetSession createClient(String name, Loadout lo, String lanHost, String relayHost, String code) {
        NetSession s = new NetSession(false, name, lo);
        try {
            s.tr = new Net.Transport(false, relayHost, code);
            Net.Peer p = new Net.Peer();
            p.id = 0;
            if (relayHost == null) { p.addr = new InetSocketAddress(InetAddress.getByName(lanHost), Net.PORT_GAME); s.tr.byAddr.put(p.addr, p); }
            else p.addr = s.tr.relayAddr;
            s.tr.bySlot[0] = p; s.hostPeer = p;
            s.status = "Entrando…";
        } catch (Exception e) { s.status = "Erro: " + e.getMessage(); s.closed = true; }
        return s;
    }

    int slots() { return duel ? 2 : 4; }
    /** Anfitrião: troca entre corrida e batalha; a batalha não aceita uma sala que já tenha mais de dois jogadores. */
    boolean setDuel(boolean d) { if (d && playerCount() > 2) return false; duel = d; for (int i = 1; i < 4; i++) ready[i] = false; return true; }
    int playerCount() { int n = 0; for (boolean u : used) if (u) n++; return n; }

    void close() {
        if (closed && tr == null) return;
        closed = true;
        final Net.Transport t = tr; final boolean h = host; final Net.Peer hp = hostPeer; final DatagramSocket bs = beaconSock;
        Thread th = new Thread(() -> {
            try {
                if (t != null) {
                    if (!h && hp != null) t.send(hp, new byte[]{T_LEAVE});
                    else if (h) for (int i = 1; i < 4; i++) t.send(t.bySlot[i], new byte[]{T_LEAVE});
                    Thread.sleep(80);
                    t.close();
                }
            } catch (Exception ignored) {}
            if (bs != null) bs.close();
        }, "net-close");
        th.start();
    }

    /** Host: garante o envio do resultado final (E_END) mesmo se o passo de rede já parou. */
    void flushEnd() { if (host && race != null && !endSent) sendEnd(); }

    // ================================================================ laço principal
    void update(float dt) {
        if (closed || tr == null) return;
        if (tr.relay) {
            if (tr.relayError != null) status = tr.relayError;
            if (tr.relaySlot < 0 && System.currentTimeMillis() - tr.lastRelayHello > 1000) tr.hello();
            if (!host && tr.relaySlot >= 0 && hostPeer != null) { /* slot atribuído */ }
            else if (!host && tr.relaySlot < 0) return;
        }
        Net.Packet p;
        long now = System.currentTimeMillis();
        while ((p = tr.in.poll()) != null) {
            try {
                if (p.peer != null) p.peer.lastSeen = now;
                if (!host) lastRx = now;
                handle(p);
            } catch (RuntimeException e) { /* pacote truncado, corrompido ou de outro programa na mesma porta: ignora */ }
        }
        if (lastRx == 0) lastRx = now;
        if (!host && connected && now - lastRx > 12000) { status = "Conexão perdida com o host"; closed = true; return; }
        if (host) for (int i = 1; i < 4; i++) {   // jogador que ficou mudo (sem sinal, queda de rede): sai da sala/corrida e o carro vira IA
            Net.Peer pe = tr.bySlot[i];
            if (pe != null && used[i] && pe.lastSeen > 0 && now - pe.lastSeen > 12000) {
                used[i] = false; ready[i] = false; pe.pending.clear(); pe.sentAt.clear();
                if (race != null) { Car c = race.byId(i); if (c != null) { c.remote = false; c.human = false; } }
            }
        }
        // reenvio confiável
        for (Net.Peer pe : peers()) {
            for (Iterator<Map.Entry<Integer, byte[]>> it = pe.pending.entrySet().iterator(); it.hasNext(); ) {
                Map.Entry<Integer, byte[]> e = it.next();
                Long at = pe.sentAt.get(e.getKey());
                if (at == null || now - at > 150) { tr.send(pe, e.getValue()); pe.sentAt.put(e.getKey(), now); }
            }
        }
        if (host) {
            beaconT -= dt; lobbyT -= dt;
            if (race == null && beaconT <= 0 && !tr.relay && beaconSock != null) { beaconT = 1f; Net.sendBeacon(beaconSock, myName, planet, playerCount(), duel); }
            if (race == null && lobbyT <= 0) { lobbyT = 0.25f; sendLobby(); }
        } else if (!connected) {
            joinT -= dt;
            if (joinT <= 0) { joinT = 0.5f; sendJoin(); }
        } else if (race == null) { hbT -= dt; if (hbT <= 0) { hbT = 1f; sendReady(); } }
    }

    private List<Net.Peer> peers() {
        List<Net.Peer> l = new ArrayList<>();
        if (host) { for (int i = 1; i < 4; i++) if (tr.bySlot[i] != null && used[i]) l.add(tr.bySlot[i]); }
        else if (hostPeer != null) l.add(hostPeer);
        return l;
    }

    // ================================================================ lobby
    private void sendJoin() {
        ByteBuffer b = ByteBuffer.allocate(128);
        b.put((byte) T_JOIN); putStr(b, myName); b.put(myLo.pack()); b.putShort((short) RULES);
        tr.send(hostPeer, Arrays.copyOf(b.array(), b.position()));
    }

    private void sendLobby() {
        ByteBuffer b = ByteBuffer.allocate(512);
        b.put((byte) T_LOBBY); b.put((byte) planet); b.put((byte) div); b.put((byte) raceIdx); b.put((byte) (duel ? 1 : 0)); b.putInt(budget);
        for (int i = 0; i < 4; i++) {
            b.put((byte) (used[i] ? (ready[i] ? 2 : 1) : 0));
            if (used[i]) { putStr(b, names[i]); b.put(los[i].pack()); }
        }
        byte[] d = Arrays.copyOf(b.array(), b.position());
        for (int i = 1; i < 4; i++) if (tr.bySlot[i] != null && used[i]) tr.send(tr.bySlot[i], d);
    }

    void setReady(boolean r) {
        ready[mySlot] = r;
        if (!host && connected) sendReady();
    }

    /** Cliente: pronto + carro montado (o host confere o orçamento). */
    private void sendReady() {
        ByteBuffer b = ByteBuffer.allocate(2 + Loadout.PACK);
        b.put((byte) T_READY); b.put((byte) (ready[mySlot] ? 1 : 0)); b.put(myLo.pack());
        tr.send(hostPeer, b.array());
    }

    /** Troca o carro desta máquina (modo orçamento ou volta à garagem). */
    void setLoadout(Loadout l) { myLo = l; los[mySlot] = l; if (!host && connected) sendReady(); }

    /** Host: define o orçamento da sala (0 = desligado) e reinicia o carro dos jogadores para o básico. */
    void setBudget(int b) { budget = Math.max(0, b); for (int i = 1; i < 4; i++) { if (used[i] && los[i] != null) los[i] = checked(los[i]); ready[i] = false; } }

    /** Com orçamento, um carro acima do valor (adulterado ou desatualizado) volta ao carro básico. */
    Loadout checked(Loadout l) { return budget > 0 && Catalog.loadoutCost(l) > budget ? Catalog.budgetBase() : l; }

    private static final String OLD = "Versões diferentes do jogo: atualize os dois aparelhos";
    // ================================================================ recepção
    private void handle(Net.Packet p) {
        ByteBuffer b = ByteBuffer.wrap(p.data);
        int t = b.get() & 0xFF;
        Net.Peer peer = p.peer;
        if (host) {
            if (t == T_JOIN) {
                if (peer == null && !tr.relay) peer = tr.peerFor(p.from, true);
                if (peer == null) { tr.sendRaw(p.from, new byte[]{T_FULL}); return; }
                if (race != null || !used[peer.id] && playerCount() >= slots()) { tr.send(peer, new byte[]{T_FULL}); if (!used[peer.id]) tr.forget(peer); return; }
                String nm = getStr(b); byte[] lb = new byte[Loadout.PACK]; b.get(lb); if (b.remaining() < 2 || b.getShort() != RULES) { tr.send(peer, new byte[]{T_FULL, 1}); if (!used[peer.id]) tr.forget(peer); return; }
                peer.lastSeen = System.currentTimeMillis(); peer.name = nm; peer.lo = Loadout.unpack(lb, 0);
                int s = peer.id; used[s] = true; names[s] = peer.name; los[s] = checked(peer.lo); ready[s] = false;
                tr.send(peer, new byte[]{T_WELCOME, (byte) s, (byte) (RULES >> 8), (byte) RULES});
                return;
            }
            if (peer == null) return;
            switch (t) {
                case T_READY: {
                    ready[peer.id] = b.get() != 0;
                    if (b.remaining() >= Loadout.PACK && race == null) {
                        byte[] lb = new byte[Loadout.PACK]; b.get(lb);
                        peer.lo = Loadout.unpack(lb, 0); los[peer.id] = checked(peer.lo);
                    }
                    break;
                }
                case T_LEAVE: used[peer.id] = false; ready[peer.id] = false; if (race != null) { Car c = race.byId(peer.id); if (c != null) { c.remote = false; c.human = false; } } break;
                case T_STATE: onState(peer, b); break;
                case T_REL: onRel(peer, b); break;
                case T_ACK: { int seq = b.getInt(); peer.pending.remove(seq); peer.sentAt.remove(seq); break; }
                default: break;
            }
        } else {
            switch (t) {
                case T_WELCOME: { int sl = b.get(); if (b.remaining() < 2 || b.getShort() != RULES) { full = true; status = OLD; break; } mySlot = sl; } connected = true; used[mySlot] = true; status = "Conectado"; break;
                case T_FULL: full = true; status = b.hasRemaining() ? OLD : "Sala cheia ou corrida em andamento"; break;
                case T_LOBBY: onLobby(b); break;
                case T_SNAP: onSnap(b); break;
                case T_REL: onRel(hostPeer, b); break;
                case T_ACK: { int seq = b.getInt(); hostPeer.pending.remove(seq); hostPeer.sentAt.remove(seq); break; }
                case T_LEAVE: status = "O host encerrou a sala"; closed = true; break;
                default: break;
            }
        }
    }

    private void onLobby(ByteBuffer b) {
        planet = b.get(); div = b.get(); raceIdx = b.get(); duel = b.get() != 0; budget = b.getInt();
        for (int i = 0; i < 4; i++) {
            int u = b.get();
            used[i] = u > 0; ready[i] = u == 2;
            if (u > 0) { names[i] = getStr(b); byte[] lb = new byte[Loadout.PACK]; b.get(lb); los[i] = Loadout.unpack(lb, 0); }
        }
        used[mySlot] = true;
    }

    // ================================================================ confiável
    private void relSend(Net.Peer p, ByteBuffer body) {
        byte[] pl = Arrays.copyOf(body.array(), body.position());
        byte[] m = new byte[5 + pl.length];
        m[0] = T_REL; int seq = p.nextSeq++;
        ByteBuffer.wrap(m, 1, 4).putInt(seq);
        System.arraycopy(pl, 0, m, 5, pl.length);
        if (p.pending.size() > 300) { Integer first = p.pending.keySet().iterator().next(); p.pending.remove(first); p.sentAt.remove(first); }   // par sem responder: não acumula sem limite
        p.pending.put(seq, m); p.sentAt.put(seq, System.currentTimeMillis());
        tr.send(p, m);
    }

    private void relAll(ByteBuffer body) { for (Net.Peer p : peers()) relSend(p, copy(body)); }

    private static ByteBuffer copy(ByteBuffer b) { ByteBuffer c = ByteBuffer.allocate(b.capacity()); c.put(b.array(), 0, b.position()); return c; }

    private void onRel(Net.Peer p, ByteBuffer b) {
        int seq = b.getInt();
        ByteBuffer a = ByteBuffer.allocate(5); a.put((byte) T_ACK); a.putInt(seq);
        tr.send(p, a.array());
        byte[] body = new byte[b.remaining()]; b.get(body);
        if (seq == p.expect) {
            deliver(p, body); p.expect++;
            byte[] n;
            while ((n = p.ooo.remove(p.expect)) != null) { deliver(p, n); p.expect++; }
        } else if (seq > p.expect && p.ooo.size() < 64) p.ooo.put(seq, body);
    }

    private ByteBuffer ev(int kind) { ByteBuffer b = ByteBuffer.allocate(900); b.put((byte) kind); return b; }

    private void deliver(Net.Peer p, byte[] body) {
        ByteBuffer b = ByteBuffer.wrap(body);
        int k = b.get();
        if (host) {
            if (k == E_FIRE && race != null) {
                int slot = b.get(); float x = b.getFloat(), y = b.getFloat(), yaw = b.getFloat(), vx = b.getFloat(), vy = b.getFloat();
                Car c = race.byId(p.id);
                if (c != null && c.alive && race.arena != null) { float z = b.getFloat(), hx = b.getFloat(), hy = b.getFloat(), hz = b.getFloat(), vz = b.getFloat(); race.arena.fire(c, slot, x, y, z, hx, hy, hz, vx, vy, vz); }
                else if (c != null && c.alive) race.spawnFire(c, slot, x, y, yaw, vx, vy);
            }
            return;
        }
        switch (k) {
            case E_START: onStart(b); break;
            case E_IMPULSE: { int id = b.get(); float dx = b.getFloat(), dy = b.getFloat(), dz = b.getFloat();
                if (race != null) { Car c = race.byId(id); if (c != null && !c.remote && c.shell) { boolean lift = dz > 500f; c.gvx += dx; c.gvy += dy; c.gvz += lift ? dz - 1000f : dz; if (lift) c.gOn = false; } else if (c != null && !c.remote) { c.vx += dx; c.vy += dy; if (dz > 0) { c.vz = dz; c.grounded = false; c.z += 0.2f; } } } break; }
            case E_PICKUP: { int id = b.get(), type = b.get();
                if (race != null) { Car c = race.byId(id); if (c != null && !c.remote) { applyPickup(c, type); if (uiForClient != null) uiForClient.sfx(Race.pickSfx(type)); } } break; }
            case E_SAY: { int pr = b.get(); String s = getStr(b); if (uiForClient != null) uiForClient.say(pr, s); break; }
            case E_POPUP: { float x = b.getFloat(), y = b.getFloat(); int col = b.getInt(); String s = getStr(b); if (uiForClient != null) uiForClient.popup(x, y, s, col); break; }
            case E_BOOM: { float x = b.getFloat(), y = b.getFloat(), r = b.getFloat(), z = b.getFloat(); if (race != null) race.exZ = z; if (uiForClient != null) { uiForClient.explosion(x, y, r); uiForClient.sfx(Race.SFX_BOOM, race != null ? race.ear(x, y, z) : 1f); } break; }
            case E_RESPAWN: { int id = b.get(); float x = b.getFloat(), y = b.getFloat(), yaw = b.getFloat(), vx = b.getFloat(), vy = b.getFloat();
                if (race != null) { Car c = race.byId(id); if (c != null && !c.remote && race.arena != null) { float z = b.getFloat(), hx = b.getFloat(), hy = b.getFloat(), hz = b.getFloat(), vz = b.getFloat(); race.arena.back(c, x, y, z, hx, hy, hz, vx, vy, vz); } else if (c != null && !c.remote) race.applyRespawn(c, x, y, yaw, vx, vy); } break; }
            case E_END: {
                for (int i = 0; i < 4; i++) { endFinished[i] = b.get() != 0; endPlace[i] = b.get(); endCash[i] = b.getInt(); endKills[i] = b.get(); }
                endReceived = true; break; }
            default: break;
        }
    }

    static void applyPickup(Car c, int t) {
        if (t == 2) {
            for (int s = 0; s <= 2; s++) if (c.lo.weapon[s] >= 0) c.ammo[s] += Math.max(1, c.lapAmmo(s) / 2);
            c.util = Math.min(c.utilMax, c.util + 1f); c.heat = 0; c.overheated = false;
        }
    }

    // ================================================================ início de corrida
    /** Host: monta a Race com os humanos conectados + bots, e avisa os clientes. */
    Race hostStart(int laps) {
        long seed = System.nanoTime();
        stPlanet = planet; stDiv = div; stRace = raceIdx; stLaps = laps; stSeed = seed; stDuel = duel;
        int riv = -1; if (duel) { for (int i = 1; i < 4 && riv < 0; i++) if (used[i]) riv = i; if (riv < 0) riv = 1; }   // rival: o jogador que entrou ou o computador
        for (int i = 0; i < 4; i++) {
            if (duel && i != 0 && i != riv) { stKind[i] = -1; stName[i] = ""; stLo[i] = Catalog.budgetBase(); }
            else if (used[i]) { stKind[i] = 1; stName[i] = names[i]; stLo[i] = checked(los[i]); }
            else { stKind[i] = 0; stName[i] = BOT_NAMES[i]; stLo[i] = duel ? Loadout.forDuel(planet, div, 1 + (int) ((seed >>> 8) % 3)) : Loadout.forBot(planet, div, i); }
        }
        ByteBuffer b = ev(E_START);
        b.put((byte) planet); b.put((byte) div); b.put((byte) raceIdx); b.put((byte) laps); b.put((byte) (duel ? 1 : 0)); b.putLong(seed);
        for (int i = 0; i < 4; i++) { b.put((byte) stKind[i]); putStr(b, stName[i]); b.put(stLo[i].pack()); }
        relAll(b);
        race = buildRace(false);
        race.net = this;
        return race;
    }

    private void onStart(ByteBuffer b) {
        stPlanet = b.get(); stDiv = b.get(); stRace = b.get(); stLaps = b.get(); stDuel = b.get() != 0; stSeed = b.getLong();
        for (int i = 0; i < 4; i++) { stKind[i] = b.get(); stName[i] = getStr(b); byte[] lb = new byte[Loadout.PACK]; b.get(lb); stLo[i] = Loadout.unpack(lb, 0); }
        startReady = true;
    }

    /** Constrói a Race (host ou cliente) a partir dos dados de START. */
    Race buildRace(boolean client) {
        Race r = new Race(stPlanet, stDiv, stRace, client, stSeed, stDuel ? 100000 : stLaps, stDuel ? 6 : 0);
        for (int i = 0; i < 4; i++) {
            if (stKind[i] < 0) continue;
            Car c = new Car(i, stName[i], stLo[i], SLOT_COLORS[i]);
            c.human = stKind[i] == 1;
            c.local = i == mySlot;
            c.remote = i != mySlot && (client || (c.human && i != 0));
            if (!client && i != mySlot && !c.human) c.aiSpeedScale = 0.85f + 0.025f * stPlanet + 0.03f * stDiv - 0.015f * i;
            r.addCar(c, stDuel ? Math.min(1, i) : i);
            c.rx = c.x; c.ry = c.y; c.rz = c.z; c.ryaw = c.yaw;
        }
        r.localId = mySlot;
        race = r;
        if (client) r.ui = null;
        if (!host) r.net = null;
        startReady = false;
        return r;
    }

    // ================================================================ passo de rede em corrida
    void tickRace(float dt) {
        if (race == null || closed) return;
        netT += dt;
        if (netT < 0.05f) return;
        netT -= 0.05f;
        if (host) sendSnap(); else sendState();
        if (host && race.phase == 3 && !endSent) sendEnd();
    }

    private boolean endSent;

    private void sendEnd() {
        endSent = true;
        List<Car> st = race.standings();
        ByteBuffer b = ev(E_END);
        for (int i = 0; i < 4; i++) {
            Car c = race.byId(i); if (c == null) { b.put((byte) 0); b.put((byte) 4); b.putInt(0); b.put((byte) 0); endPlace[i] = 4; continue; }
            int pl = st.indexOf(c) + 1;
            b.put((byte) (c.finished ? 1 : 0)); b.put((byte) pl); b.putInt(c.cashRace); b.put((byte) c.kills);
            endFinished[i] = c.finished; endPlace[i] = pl; endCash[i] = c.cashRace; endKills[i] = c.kills;
        }
        relAll(b);
        endReceived = true;
    }

    private int nowMs() { return (int) ((System.nanoTime() - t0) / 1_000_000L); }

    private void sendSnap() {
        ByteBuffer b = ByteBuffer.allocate(1400);
        b.put((byte) T_SNAP); b.putInt(nowMs());
        b.put((byte) race.phase); b.putFloat(race.countdown); b.putFloat(race.time);
        b.put((byte) race.cars.size());
        for (Car c : race.cars) {
            b.put((byte) c.id);
            b.putFloat(c.x); b.putFloat(c.y); b.putFloat(c.z); b.putFloat(c.yaw); b.putFloat(c.vx); b.putFloat(c.vy);
            b.putShort((short) Math.max(0, c.hp)); b.putFloat(c.progress);
            int f = (c.alive ? 1 : 0) | (c.finished ? 2 : 0) | (c.shieldT > 0 ? 4 : 0) | (c.empT > 0 ? 8 : 0) | (c.nitroT > 0 ? 16 : 0)
                    | (c.boostT > 0 ? 32 : 0) | (c.burnT > 0 ? 64 : 0) | (c.slickT > 0 ? 128 : 0);
            b.put((byte) f); b.put((byte) c.lap); b.put((byte) (c.place | (c.nitroT > 0 && c.nitroLvl >= 2 ? 0x80 : 0)));
            putLoop(b, c); if (race.arena != null) putShell(b, c);
        }
        int np = Math.min(40, race.projs.size());
        b.put((byte) np);
        for (int i = 0; i < np; i++) {
            Race.Proj p = race.projs.get(i);
            b.put((byte) p.type); b.putFloat(p.x); b.putFloat(p.y); b.putFloat(p.z); b.put((byte) Math.round(Math.atan2(p.vy, p.vx) / Math.PI * 127));
            if (race.arena != null) { b.putShort((short) (p.vx * 100f)); b.putShort((short) (p.vy * 100f)); b.putShort((short) (p.vz * 100f)); }
        }
        int nh = Math.min(30, race.hazards.size());
        b.put((byte) nh);
        for (int i = 0; i < nh; i++) {
            Race.Hazard h = race.hazards.get(i);
            b.put((byte) h.type); b.putFloat(h.x); b.putFloat(h.y); b.put((byte) (h.arm > 0 ? 0 : 1)); b.put((byte) Math.min(255, (int) (h.ttl * 20))); if (race.arena != null) b.putFloat(h.z);
        }
        short mask = 0;
        for (int i = 0; i < race.pickOn.length && i < 15; i++) if (race.pickOn[i]) mask |= 1 << i;
        b.putShort(mask); b.put((byte) nSnd); b.put(snd, 0, nSnd); nSnd = 0;
        byte[] d = Arrays.copyOf(b.array(), b.position());
        for (Net.Peer p : peers()) tr.send(p, d);
    }

    private void onSnap(ByteBuffer b) {
        if (race == null) return;
        int ms = b.getInt();
        if (lastSnapMs >= 0 && ms - lastSnapMs < 0) return;
        lastSnapMs = ms;
        double now = System.nanoTime() / 1e9;
        race.phase = b.get(); race.countdown = b.getFloat(); race.time = b.getFloat();
        int n = b.get();
        for (int i = 0; i < n; i++) {
            int id = b.get();
            float x = b.getFloat(), y = b.getFloat(), z = b.getFloat(), yaw = b.getFloat(), vx = b.getFloat(), vy = b.getFloat();
            float hp = b.getShort(), prog = b.getFloat();
            int f = b.get() & 0xFF, lap = b.get(), placeB = b.get() & 0xFF, place = placeB & 0x7F;
            int ls = b.get() & 0xFF; float lpitch = b.getFloat(), lscrew = b.getFloat();
            Car c = race.byId(id); if (race.arena != null) getShell(b, c, x, y, z, vx, vy, c != null && !c.local, true);
            if (c == null) continue;
            boolean wasAlive = c.alive;
            c.progress = prog; c.lap = lap; c.place = place;
            c.finished = (f & 2) != 0;
            c.hp = hp;
            c.shieldT = (f & 4) != 0 ? 0.3f : 0f;
            if (c.local) {
                boolean alive = (f & 1) != 0;
                if (!alive && c.alive) { c.alive = false; c.vx = c.vy = 0; c.gvx = c.gvy = c.gvz = c.gsp = 0f; }
                if ((f & 8) != 0) c.empT = Math.max(c.empT, 0.3f);
                if ((f & 64) != 0) c.burnT = Math.max(c.burnT, 0.3f);
                if ((f & 128) != 0) { if (c.slickT <= 0) { c.slickSpin = 3f; c.spinT = 0.9f; } c.slickT = Math.max(c.slickT, 0.3f); }
                continue;
            }
            c.alive = (f & 1) != 0;
            c.nitroT = (f & 16) != 0 ? 0.3f : 0f; c.nitroLvl = (f & 16) != 0 ? ((placeB & 0x80) != 0 ? 2 : 1) : 0; c.boostT = (f & 32) != 0 ? 0.3f : 0f; c.empT = (f & 8) != 0 ? 0.3f : 0f; c.burnT = (f & 64) != 0 ? 0.3f : 0f;
            c.x = x; c.y = y; c.z = z; c.yaw = yaw; c.vx = vx; c.vy = vy;
            applyLoop(c, ls, lpitch, lscrew);
            pushSample(c, now, x, y, z, yaw, vx, vy);
            if (!c.alive && wasAlive) c.respawnT = 2.5f;
        }
        race.projs.clear();
        int np = b.get() & 0xFF;
        for (int i = 0; i < np; i++) {
            Race.Proj p = new Race.Proj(); p.type = b.get(); p.x = b.getFloat(); p.y = b.getFloat(); p.z = b.getFloat();
            double a = b.get() / 127.0 * Math.PI; p.vx = (float) Math.cos(a); p.vy = (float) Math.sin(a);
            if (race.arena != null) { p.vx = b.getShort() * .01f; p.vy = b.getShort() * .01f; p.vz = b.getShort() * .01f; }
            race.projs.add(p);
        }
        race.hazards.clear();
        int nh = b.get() & 0xFF;
        for (int i = 0; i < nh; i++) {
            Race.Hazard h = new Race.Hazard(); h.type = b.get(); h.x = b.getFloat(); h.y = b.getFloat(); h.arm = b.get() == 0 ? 1f : 0f; h.ttl = (b.get() & 0xFF) / 20f;
            h.r = h.type == Race.H_MINE ? 2.8f : h.type == Race.H_OIL ? 2.75f : 5f; if (race.arena != null) { h.z = b.getFloat(); race.arena.lean(h); }
            race.hazards.add(h);
        }
        short mask = b.getShort();
        for (int i = 0; i < race.pickOn.length && i < 15; i++) race.pickOn[i] = (mask & (1 << i)) != 0;
        for (int i = b.get() / 2; i > 0; i--) {   // sons dos outros carros; os do próprio disparo já tocaram na hora
            int id = b.get(); Car c = race.byId(b.get()); if (c == null || uiForClient == null || c.local && id != Race.SFX_HIT && id != Race.SFX_CRASH) continue;
            uiForClient.sfx(id, race.ear(c.x, c.y, c.z)); if (id == Race.SFX_HIT) uiForClient.hit(0, c.x + (c.shell ? c.upx * .9f : 0f), c.y + (c.shell ? c.upy * .9f : 0f), c.z + (c.shell ? c.upz * .9f : .9f), c.id);
        }
    }

    static void pushSample(Car c, double now, float x, float y, float z, float yaw, float vx, float vy) {
        float[][] buf = c.buf;
        if (c.bufN > 0 && now - buf[(c.bufN - 1) % 8][0] < 0.004) return;
        float[] s = buf[c.bufN % 8];
        s[0] = (float) (now % 100000.0); s[1] = x; s[2] = y; s[3] = z; s[4] = yaw; s[5] = vx; s[6] = vy; s[7] = c.rpitchIn;
        if (c.shell) { s[8] = c.ghx; s[9] = c.ghy; s[10] = c.ghz; s[11] = c.gvz; s[12] = c.upx; s[13] = c.upy; s[14] = c.upz; }
        c.bufN++;
    }

    /** Interpolação Hermite com atraso de 100 ms para carros remotos. */
    static void interpolate(Car c, double now) {
        if (c.shell) { slide(c, now); return; }
        if (c.bufN < 2) { c.rx = c.x; c.ry = c.y; c.rz = c.z; c.ryaw = c.yaw; c.rpitch = c.rpitchIn; return; }
        float t = (float) ((now - 0.10) % 100000.0);
        int newest = c.bufN - 1;
        float[] a = null, b = null;
        for (int i = newest; i > Math.max(0, newest - 6); i--) {
            float[] s1 = c.buf[i % 8], s0 = c.buf[(i - 1) % 8];
            if (s0[0] <= t && t <= s1[0]) { a = s0; b = s1; break; }
        }
        if (a == null) { // fora da janela: usa a amostra mais recente com extrapolação curta
            float[] s = c.buf[newest % 8];
            float dt = Math.min(0.15f, Math.max(0f, t - s[0]));
            c.rx = s[1] + s[5] * dt; c.ry = s[2] + s[6] * dt; c.rz = s[3]; c.ryaw = s[4]; c.rpitch = s[7];
            return;
        }
        float dt = b[0] - a[0];
        float u = dt > 1e-4f ? (t - a[0]) / dt : 1f;
        float u2 = u * u, u3 = u2 * u;
        float h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        c.rx = h00 * a[1] + h10 * dt * a[5] + h01 * b[1] + h11 * dt * b[5];
        c.ry = h00 * a[2] + h10 * dt * a[6] + h01 * b[2] + h11 * dt * b[6];
        c.rz = a[3] + (b[3] - a[3]) * u;
        c.ryaw = a[4] + Car.wrapAngle(b[4] - a[4]) * u;
        c.rpitch = a[7] + Car.wrapAngle(b[7] - a[7]) * u;
    }

    /** Interpolação do carro remoto numa casca: posição, nariz e teto. */
    private static void slide(Car c, double now) {
        float t = (float) ((now - 0.10) % 100000.0); int newest = c.bufN - 1; float[] a = null, b = null; c.ryaw = c.yaw;
        if (c.bufN < 2) { c.rx = c.x; c.ry = c.y; c.rz = c.z; c.ihx = c.ghx; c.ihy = c.ghy; c.ihz = c.ghz; c.iux = c.upx; c.iuy = c.upy; c.iuz = c.upz; return; }
        for (int i = newest; i > Math.max(0, newest - 6); i--) { float[] s1 = c.buf[i % 8], s0 = c.buf[(i - 1) % 8]; if (s0[0] <= t && t <= s1[0]) { a = s0; b = s1; break; } }
        float u = 0f; if (a == null) {   // sem amostra nova: segue em frente por um instante, encostado na parede
            a = b = c.buf[newest % 8]; float dt = Math.min(.15f, Math.max(0f, t - a[0])), R = Car.GLOBE_R, k = c.gOn ? R : 0f, x = a[5] * dt - a[12] * k, y = a[6] * dt - a[13] * k, z = a[11] * dt - a[14] * k, l = c.gOn ? R / (float) Math.sqrt(x * x + y * y + z * z) : 1f;
            c.rx = a[1] + a[12] * k + x * l; c.ry = a[2] + a[13] * k + y * l; c.rz = a[3] + a[14] * k + z * l;
        } else {
            float d = b[0] - a[0], w; u = d > 1e-4f ? (t - a[0]) / d : 1f; w = u * u; float h01 = w * (3f - 2f * u), h00 = 1f - h01, h10 = (w * u - 2f * w + u) * d, h11 = (w * u - w) * d;
            c.rx = h00 * a[1] + h10 * a[5] + h01 * b[1] + h11 * b[5]; c.ry = h00 * a[2] + h10 * a[6] + h01 * b[2] + h11 * b[6]; c.rz = h00 * a[3] + h10 * a[11] + h01 * b[3] + h11 * b[11];
            float jx = b[1] - a[1], jy = b[2] - a[2], jz = b[3] - a[3]; if (jx * jx + jy * jy + jz * jz > 81f) { u = 1f; c.rx = b[1]; c.ry = b[2]; c.rz = b[3]; }   // renasceu em outro ponto: não atravessa o globo
        }
        float v = 1f - u; c.ihx = a[8] * v + b[8] * u; c.ihy = a[9] * v + b[9] * u; c.ihz = a[10] * v + b[10] * u; c.iux = a[12] * v + b[12] * u; c.iuy = a[13] * v + b[13] * u; c.iuz = a[14] * v + b[14] * u;
        float l = (float) Math.sqrt(c.iux * c.iux + c.iuy * c.iuy + c.iuz * c.iuz); if (l > 1e-3f) { c.iux /= l; c.iuy /= l; c.iuz /= l; }
    }

    /** Carro na casca: nariz, velocidade vertical, contato com a parede e pontos. O teto sai da posição. */
    private static void putShell(ByteBuffer b, Car c) { b.putShort((short) (c.ghx * 32767f)); b.putShort((short) (c.ghy * 32767f)); b.putShort((short) (c.ghz * 32767f)); b.putFloat(c.gvz); b.put((byte) ((c.gOn ? 1 : 0) | Math.min(127, c.score) << 1)); }
    private void getShell(ByteBuffer b, Car c, float x, float y, float z, float vx, float vy, boolean move, boolean points) {
        float hx = b.getShort() / 32767f, hy = b.getShort() / 32767f, hz = b.getShort() / 32767f, vz = b.getFloat(); int f = b.get() & 0xFF; if (c == null) return; if (points) c.score = f >> 1; if (move) race.arena.set(c, x, y, z, hx, hy, hz, vx, vy, vz, (f & 1) != 0);
    }

    static void putLoop(ByteBuffer b, Car c) {
        b.put((byte) ((c.inLoop ? 1 : 0) | (c.loopFail ? 2 : 0) | (c.onScrew ? 4 : 0) | (c.onTL ? 8 : 0) | (c.tlB ? 16 : 0)));
        b.putFloat(Float.isNaN(c.pitch) ? 0f : c.pitch); b.putFloat(c.screwX);
    }

    static void applyLoop(Car c, int ls, float pitch, float screwX) {
        c.inLoop = (ls & 1) != 0; c.loopFail = (ls & 2) != 0; c.onScrew = (ls & 4) != 0; c.onTL = (ls & 8) != 0; c.tlB = (ls & 16) != 0;
        c.rpitchIn = pitch; c.pitch = pitch; c.screwX = screwX;
    }

    // ---------------------------------------------------------------- cliente → host
    private void sendState() {
        Car c = race.byId(mySlot);
        if (c == null) return;
        ByteBuffer b = ByteBuffer.allocate(128);
        b.put((byte) T_STATE);
        b.putFloat(c.x); b.putFloat(c.y); b.putFloat(c.z); b.putFloat(c.yaw); b.putFloat(c.vx); b.putFloat(c.vy);
        b.put((byte) (c.fell ? 1 : 0));
        putLoop(b, c);
        b.putFloat(c.selfDmg); c.selfDmg = 0;
        b.put((byte) Math.min(255, (int) (c.util * 10))); if (race.arena != null) putShell(b, c);
        tr.send(hostPeer, Arrays.copyOf(b.array(), b.position()));
    }

    private void onState(Net.Peer p, ByteBuffer b) {
        if (race == null) return;
        Car c = race.byId(p.id);
        if (c == null || !c.alive) return;
        float x = b.getFloat(), y = b.getFloat(), z = b.getFloat(), yaw = b.getFloat(), vx = b.getFloat(), vy = b.getFloat();
        boolean fell = b.get() != 0;
        int ls = b.get() & 0xFF; float lpitch = b.getFloat(), lscrew = b.getFloat();
        float sd = b.getFloat();
        c.x = x; c.y = y; c.z = z; c.yaw = yaw; c.vx = vx; c.vy = vy; if (race.arena != null) { b.get(); getShell(b, c, x, y, z, vx, vy, true, false); }
        applyLoop(c, ls, lpitch, lscrew);
        pushSample(c, System.nanoTime() / 1e9, x, y, z, yaw, vx, vy);
        if (fell) c.fell = true;
        if (sd > 0 && sd < 200) { c.hp -= sd; if (c.hp <= 0) race.destroy(c); }
    }

    /** Cliente: avisa o host de um disparo local. */
    void sendFire(int slot, Car c) {
        ByteBuffer b = ev(E_FIRE);
        b.put((byte) slot); b.putFloat(c.x); b.putFloat(c.y); b.putFloat(c.yaw); b.putFloat(c.vx); b.putFloat(c.vy);
        if (race.arena != null) { b.putFloat(c.z); b.putFloat(c.ghx); b.putFloat(c.ghy); b.putFloat(c.ghz); b.putFloat(c.gvz); }
        relSend(hostPeer, b);
    }

    // ---------------------------------------------------------------- Race.NetListener (host → clientes)
    @Override public void say(int prio, String text) { ByteBuffer b = ev(E_SAY); b.put((byte) prio); putStr(b, text); relAll(b); }
    @Override public void popup(float x, float y, String text, int color) { ByteBuffer b = ev(E_POPUP); b.putFloat(x); b.putFloat(y); b.putInt(color); putStr(b, text); relAll(b); }
    @Override public void explosion(float x, float y, float r) { ByteBuffer b = ev(E_BOOM); b.putFloat(x); b.putFloat(y); b.putFloat(r); b.putFloat(race != null ? race.exZ : 0f); relAll(b); }
    @Override public void sfx(int id) {}
    /** Sons dos carros desde o último pacote (som, carro): vão junto com o estado, sem confirmação. */
    private final byte[] snd = new byte[24]; private int nSnd;
    @Override public void sfxAt(int id, Car c) { for (int i = 0; i < nSnd; i += 2) if (snd[i] == id && snd[i + 1] == c.id) return; if (nSnd < snd.length) { snd[nSnd++] = (byte) id; snd[nSnd++] = (byte) c.id; } }
    @Override public void impulse(Car c, float dvx, float dvy, float dvz) {
        Net.Peer p = tr.bySlot[c.id]; if (p == null) return;
        ByteBuffer b = ev(E_IMPULSE); b.put((byte) c.id); b.putFloat(dvx); b.putFloat(dvy); b.putFloat(dvz); relSend(p, b);
    }
    @Override public void slick(Car c) {}
    @Override public void pickup(Car c, int type) {
        Net.Peer p = tr.bySlot[c.id]; if (p == null) return;
        ByteBuffer b = ev(E_PICKUP); b.put((byte) c.id); b.put((byte) type); relSend(p, b);
    }
    @Override public void respawned(Car c) {
        Net.Peer p = tr.bySlot[c.id]; if (p == null) return;
        ByteBuffer b = ev(E_RESPAWN); b.put((byte) c.id); b.putFloat(c.x); b.putFloat(c.y); b.putFloat(c.yaw); b.putFloat(c.vx); b.putFloat(c.vy);
        if (race != null && race.arena != null) { b.putFloat(c.z); b.putFloat(c.ghx); b.putFloat(c.ghy); b.putFloat(c.ghz); b.putFloat(c.gvz); } relSend(p, b);
    }

    // ---------------------------------------------------------------- util
    static void putStr(ByteBuffer b, String s) {
        byte[] d = s.getBytes(StandardCharsets.UTF_8);
        int l = Math.min(60, d.length); b.put((byte) l); b.put(d, 0, l);
    }

    static String getStr(ByteBuffer b) {
        int l = b.get() & 0xFF; byte[] d = new byte[l]; b.get(d); return new String(d, StandardCharsets.UTF_8);
    }
}
