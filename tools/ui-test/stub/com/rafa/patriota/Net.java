package com.rafa.patriota;
import java.util.ArrayList;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import android.bluetooth.BluetoothDevice;
/** Rede simulada: dois Net ligados em memória (host <-> convidado). */
final class Net {
  static final int IDLE = 0, LISTENING = 1, CONNECTING = 2, CONNECTED = 3, FAILED = 4;
  volatile int state = IDLE; volatile String info = ""; boolean host; volatile int rate = 30, rtt = -1;
  final ConcurrentHashMap<String, Object[]> found = new ConcurrentHashMap<>();
  Net peer; final ConcurrentLinkedQueue<byte[]> inbox = new ConcurrentLinkedQueue<>(); volatile byte[] inSnap;
  long bytes, msgs;
  static void link(Net a, Net b) { a.peer = b; b.peer = a; a.state = b.state = CONNECTED; a.host = true; b.host = false; }
  static boolean supported() { return true; } static boolean enabled() { return true; }
  static ArrayList<BluetoothDevice> paired() { ArrayList<BluetoothDevice> l = new ArrayList<>(); l.add(new BluetoothDevice()); l.add(new BluetoothDevice()); return l; }
  static String nameOf(BluetoothDevice d) { return "dev"; }
  static boolean wifiAvailable() { return true; }
  /** depois de um tempo a tentativa falha (cobre as telas de erro da dupla). */
  private void failLater(final int from, final String msg) { new Thread(() -> { try { Thread.sleep(250); } catch (InterruptedException e) { } if (state == from) { info = msg; state = FAILED; } }).start(); }
  void listen() { state = LISTENING; host = true; failLater(LISTENING, "Não foi possível abrir a sala."); } void connect(BluetoothDevice d) { state = CONNECTING; failLater(CONNECTING, "Não conectou."); }
  boolean isWifi() { return false; } void listenWifi(String n) { state = LISTENING; host = true; failLater(LISTENING, "Não foi possível abrir a sala no Wi-Fi."); }
  void scanWifi() { found.put("192.168.0.2", new Object[]{"Celular do amigo", System.currentTimeMillis()}); found.put("192.168.0.3", new Object[]{"Outro aparelho", System.currentTimeMillis()}); }
  void connectWifi(String ip, String n) { state = CONNECTING; failLater(CONNECTING, "Não conectou."); }
  boolean connected() { return state == CONNECTED; }
  void send(byte[] m) { if (state == CONNECTED && peer != null) { peer.inbox.add(m.clone()); bytes += m.length; msgs++; } }
  void sendSnap(byte[] m) { if (state == CONNECTED && peer != null) { peer.inSnap = m.clone(); bytes += m.length; msgs++; } }
  void ping() { }
  byte[] poll() { return inbox.poll(); } byte[] takeSnap() { byte[] m = inSnap; inSnap = null; return m; }
  void bye() { if (state == CONNECTED && peer != null) peer.inbox.add(new byte[]{Snap.M_BYE}); state = IDLE; }
  void close() { state = IDLE; inbox.clear(); inSnap = null; }
}
