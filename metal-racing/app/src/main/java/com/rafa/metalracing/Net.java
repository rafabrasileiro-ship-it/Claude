package com.rafa.metalracing;

import java.net.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentLinkedQueue;

/** Transporte UDP: LAN direto (porta 47778 + beacon 47777) ou relay online por código de sala. */
final class Net {
    static final int PORT_DISCOVERY = 47777, PORT_GAME = 47778, PORT_RELAY = 47779;

    static final class Peer {
        int id; SocketAddress addr; long lastSeen;
        // confiável
        int nextSeq = 1, expect = 1;
        final Map<Integer, byte[]> pending = new TreeMap<>();
        final Map<Integer, Long> sentAt = new HashMap<>();
        final Map<Integer, byte[]> ooo = new HashMap<>();
        // lobby
        String name = "Jogador"; Loadout lo = new Loadout(); boolean ready;
    }

    static final class Packet { Peer peer; SocketAddress from; byte[] data; }

    static final class Beacon { String name; int planet, players; boolean duel; String host; long seen; }

    // ---------------------------------------------------------------- transporte
    static final class Transport {
        final DatagramSocket sock;
        final boolean relay;
        final SocketAddress relayAddr;
        final String code;
        final ConcurrentLinkedQueue<Packet> in = new ConcurrentLinkedQueue<>();
        final Map<SocketAddress, Peer> byAddr = new HashMap<>();
        final Peer[] bySlot = new Peer[4];
        volatile boolean running = true;
        volatile int relaySlot = -1; // -1 = aguardando
        volatile String relayError;
        final boolean isHost;
        long lastRelayHello;

        Transport(boolean isHost, String relayHost, String code) throws Exception {
            this.isHost = isHost; this.relay = relayHost != null; this.code = code;
            if (relay) {
                sock = new DatagramSocket();
                String h = relayHost.trim().replaceFirst("^[a-zA-Z]+://", "").replaceAll("/.*$", "");
                int port = PORT_RELAY, ci = h.lastIndexOf(':');
                if (ci > 0 && h.indexOf(':') == ci) {   // endereço:porta (IPv4 ou nome)
                    try { port = Integer.parseInt(h.substring(ci + 1).trim()); } catch (Exception ignored) {}
                    h = h.substring(0, ci);
                }
                if (port < 1 || port > 65535) port = PORT_RELAY;
                relayAddr = new InetSocketAddress(InetAddress.getByName(h), port);
            } else {
                DatagramSocket s;
                if (isHost) { s = new DatagramSocket(null); s.setReuseAddress(true); s.bind(new InetSocketAddress(PORT_GAME)); }
                else s = new DatagramSocket();
                sock = s; relayAddr = null;
            }
            sock.setBroadcast(true);
            Thread t = new Thread(this::loop, "net-rx"); t.setDaemon(true); t.start();
            if (relay) hello();
        }

        void hello() {
            try {
                byte[] c = code.getBytes(StandardCharsets.US_ASCII);
                byte[] b = new byte[1 + c.length];
                b[0] = (byte) (isHost ? 0xF1 : 0xF2);
                System.arraycopy(c, 0, b, 1, c.length);
                sock.send(new DatagramPacket(b, b.length, relayAddr));
                lastRelayHello = System.currentTimeMillis();
            } catch (Exception ignored) {}
        }

        /** Devolve a vaga de quem não pôde entrar (rede local). */
        synchronized void forget(Peer p) { if (relay || p == null) return; bySlot[p.id] = null; byAddr.remove(p.addr); }

        synchronized Peer peerFor(SocketAddress a, boolean create) {
            Peer p = byAddr.get(a);
            if (p == null && create) {
                for (int i = 1; i < 4; i++) if (bySlot[i] == null) { p = new Peer(); p.id = i; p.addr = a; bySlot[i] = p; byAddr.put(a, p); break; }
            }
            return p;
        }

        private void loop() {
            byte[] buf = new byte[2048];
            while (running) {
                try {
                    DatagramPacket dp = new DatagramPacket(buf, buf.length);
                    sock.receive(dp);
                    int len = dp.getLength();
                    if (len < 1) continue;
                    Packet p = new Packet();
                    if (relay) {
                        int t = buf[0] & 0xFF;
                        if (t == 0xF2 && len >= 2) { relaySlot = buf[1]; continue; }
                        if (t == 0xF3) { relayError = "Sala não encontrada"; continue; }
                        if (t != 0xF0 || len < 3) continue;
                        int from = buf[1];
                        synchronized (this) {
                            Peer pr = bySlot[from & 3];
                            if (pr == null) { pr = new Peer(); pr.id = from & 3; pr.addr = relayAddr; bySlot[from & 3] = pr; }
                            p.peer = pr;
                        }
                        p.from = relayAddr; p.data = Arrays.copyOfRange(buf, 2, len);
                    } else {
                        p.from = dp.getSocketAddress();
                        p.data = Arrays.copyOfRange(buf, 0, len);
                        synchronized (this) { p.peer = byAddr.get(p.from); }
                    }
                    in.add(p);
                } catch (Exception e) { if (!running) break; }
            }
        }

        void sendRaw(SocketAddress a, byte[] d) {
            try { sock.send(new DatagramPacket(d, d.length, a)); } catch (Exception ignored) {}
        }

        void send(Peer p, byte[] d) {
            if (p == null) return;
            if (relay) {
                byte[] c = code.getBytes(StandardCharsets.US_ASCII);
                byte[] b = new byte[1 + c.length + 1 + d.length];
                b[0] = (byte) 0xF0; System.arraycopy(c, 0, b, 1, c.length); b[1 + c.length] = (byte) p.id;
                System.arraycopy(d, 0, b, 2 + c.length, d.length);
                sendRaw(relayAddr, b);
            } else sendRaw(p.addr, d);
        }

        void close() { running = false; try { sock.close(); } catch (Exception ignored) {} }
    }

    // ---------------------------------------------------------------- descoberta LAN
    static final class Discovery {
        final Map<String, Beacon> found = new HashMap<>();
        DatagramSocket sock; volatile boolean running = true;

        Discovery() {
            try {
                sock = new DatagramSocket(null); sock.setReuseAddress(true); sock.bind(new InetSocketAddress(PORT_DISCOVERY));
                Thread t = new Thread(() -> {
                    byte[] b = new byte[512];
                    while (running) {
                        try {
                            DatagramPacket dp = new DatagramPacket(b, b.length);
                            sock.receive(dp);
                            ByteBuffer bb = ByteBuffer.wrap(b, 0, dp.getLength());
                            if (bb.get() != 1) continue;
                            Beacon be = new Beacon();
                            be.planet = bb.get(); be.players = bb.get();
                            int l = bb.get(); byte[] nm = new byte[l]; bb.get(nm); be.name = new String(nm, StandardCharsets.UTF_8); be.duel = bb.hasRemaining() && bb.get() == 1;
                            be.host = dp.getAddress().getHostAddress(); be.seen = System.currentTimeMillis();
                            synchronized (found) { found.put(be.host, be); }
                        } catch (Exception e) { if (!running) break; }
                    }
                }, "net-disc");
                t.setDaemon(true); t.start();
            } catch (Exception ignored) {}
        }

        List<Beacon> list() {
            long now = System.currentTimeMillis();
            List<Beacon> r = new ArrayList<>();
            synchronized (found) {
                for (Iterator<Beacon> it = found.values().iterator(); it.hasNext(); ) {
                    Beacon b = it.next();
                    if (now - b.seen > 4000) it.remove(); else r.add(b);
                }
            }
            return r;
        }

        void close() { running = false; try { sock.close(); } catch (Exception ignored) {} }
    }

    static void sendBeacon(DatagramSocket s, String name, int planet, int players, boolean duel) {
        try {
            byte[] nm = name.getBytes(StandardCharsets.UTF_8);
            byte[] b = new byte[5 + nm.length]; b[4 + nm.length] = (byte) (duel ? 1 : 0);
            b[0] = 1; b[1] = (byte) planet; b[2] = (byte) players; b[3] = (byte) nm.length;
            System.arraycopy(nm, 0, b, 4, nm.length);
            Set<InetAddress> targets = new HashSet<>();
            targets.add(InetAddress.getByName("255.255.255.255"));
            try {
                for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    if (!ni.isUp() || ni.isLoopback()) continue;
                    for (InterfaceAddress ia : ni.getInterfaceAddresses()) if (ia.getBroadcast() != null) targets.add(ia.getBroadcast());
                }
            } catch (Exception ignored) {}
            for (InetAddress a : targets) { try { s.send(new DatagramPacket(b, b.length, a, PORT_DISCOVERY)); } catch (Exception ignored) {} }
        } catch (Exception ignored) {}
    }
}
