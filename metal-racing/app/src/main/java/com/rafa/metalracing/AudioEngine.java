package com.rafa.metalracing;

import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Random;

/** Efeitos sonoros: gravações curtas de assets/sons (armas, itens, batidas, botões) somadas por uma thread própria sobre um AudioTrack em streaming.
 *  A música fica no MusicPlayer; a derrapagem, no SkidSound. */
final class AudioEngine {
    private static final int RATE = 44100, VOICES = 14, SAME = 3, BLOCK = 1024;
    /** Um arquivo por efeito, na ordem de Race.SFX_*; WAV mono de 16 bits a 44,1 kHz (feitos por arte/sons.py). */
    static final String[] FILE = {"tiro_m60", "missil", "explosao", "municao", "bala_lata", "nitro", "bigorna", "buzina", "tiro_50", "emp", "morteiro", "reparo", "dinheiro", "batida", "mina", "oleo", "napalm", "clique", "capo_abre", "capo_bate", "talha", "encaixe", "partida", "solda", "roda"};
    /** Volume de cada um: o que se repete muito (tiros, balas na lataria) fica mais baixo. */
    private static final float[] VOL = {.30f, .55f, .85f, .80f, .30f, .55f, .50f, .55f, .36f, .60f, .55f, .60f, .75f, .60f, .60f, .60f, .60f, .45f, .50f, .60f, .42f, .65f, .70f, .45f, .60f};
    /** Quanto o tom varia de uma vez para a outra, para a repetição não soar mecânica. */
    private static final float[] VARY = {.05f, .04f, .08f, .05f, .10f, .02f, 0f, 0f, .05f, .02f, .05f, .03f, 0f, .10f, .05f, .05f, .05f, 0f, .02f, .03f, .05f, .03f, .02f, .05f, .05f};

    private final AssetManager assets;
    private final short[][] sfx = new short[FILE.length][];
    private volatile Thread thread;
    private volatile boolean running, paused;
    volatile float sfxVol = 0.8f;
    private final int[] vId = new int[VOICES]; private final double[] vPos = new double[VOICES]; private final float[] vRate = new float[VOICES], vVol = new float[VOICES];
    private final Object lock = new Object();
    private final Random rnd = new Random();

    AudioEngine(AssetManager assets) { this.assets = assets; java.util.Arrays.fill(vId, -1); }

    void start() {
        if (running) return;
        running = true;
        thread = new Thread(this::loop, "audio-mix");
        thread.setPriority(Thread.MAX_PRIORITY);
        thread.start();
    }

    /** Amostras de um WAV mono de 16 bits (null se o arquivo não servir). */
    static short[] wav(byte[] b, int n) {
        if (n < 44 || b[0] != 'R' || b[1] != 'I') return null;
        for (int p = 12; p + 8 <= n; ) {
            int len = b[p + 4] & 255 | (b[p + 5] & 255) << 8 | (b[p + 6] & 255) << 16 | (b[p + 7] & 255) << 24;
            if (b[p] == 'd' && b[p + 1] == 'a' && b[p + 2] == 't' && b[p + 3] == 'a') {
                if (len < 0 || len > n - p - 8) len = n - p - 8;
                short[] s = new short[len / 2]; for (int i = 0; i < s.length; i++) s[i] = (short) (b[p + 8 + 2 * i] & 255 | b[p + 9 + 2 * i] << 8);
                return s;
            }
            if (len < 0) return null; p += 8 + len + (len & 1);
        }
        return null;
    }
    private void load() {
        byte[] tmp = new byte[16384];
        for (int i = 0; i < FILE.length && running; i++) {
            if (sfx[i] != null) continue;
            try (InputStream in = assets.open("sons/" + FILE[i] + ".wav")) {
                ByteArrayOutputStream o = new ByteArrayOutputStream(Math.max(65536, in.available())); for (int k; (k = in.read(tmp)) > 0; ) o.write(tmp, 0, k);
                byte[] b = o.toByteArray(); short[] s = wav(b, b.length); synchronized (lock) { sfx[i] = s; }
            } catch (Exception e) { android.util.Log.w("MetalRacing", "som " + FILE[i] + ": " + e); }
        }
    }

    private static AudioTrack open() {
        int min = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioTrack t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(Math.max(min, 8192)).setTransferMode(AudioTrack.MODE_STREAM).build();
        t.play();
        return t;
    }

    /** A própria thread do mixer lê os arquivos, abre, alimenta e fecha a saída de som. Em segundo plano ela dorme; se o serviço de som cair, abre outra saída. */
    private void loop() {
        load();
        short[] buf = new short[BLOCK]; float[] acc = new float[BLOCK]; AudioTrack t = null;
        while (running && Thread.currentThread() == thread) {
            try {
                if (paused) { if (t != null) { t.release(); t = null; } synchronized (lock) { while (paused && running) lock.wait(); } continue; }
                if (t == null) t = open();
                mix(buf, acc);
                if (t.write(buf, 0, buf.length) < 0) throw new IllegalStateException("saída de som perdida");
            } catch (InterruptedException e) { break; } catch (RuntimeException e) {
                if (t != null) try { t.release(); } catch (RuntimeException ignored) { }
                t = null; try { Thread.sleep(500); } catch (InterruptedException x) { break; }
            }
        }
        if (t != null) try { t.release(); } catch (RuntimeException ignored) { }
    }

    /** Soma as vozes; acima de 60% do volume máximo a soma é comprimida aos poucos, em vez de cortada. */
    void mix(short[] buf, float[] acc) {
        java.util.Arrays.fill(acc, 0f); final float sv = sfxVol / 32768f; boolean any = false;
        synchronized (lock) {
            for (int k = 0; k < VOICES; k++) {
                if (vId[k] < 0) continue; any = true;
                final short[] s = sfx[vId[k]]; final double step = vRate[k]; final float g = vVol[k] * sv; double p = vPos[k]; final int last = s.length - 1;
                for (int i = 0; i < acc.length; i++) { int j = (int) p; if (j >= last) { p = last; break; } float f = (float) (p - j); acc[i] += (s[j] + (s[j + 1] - s[j]) * f) * g; p += step; }
                vPos[k] = p; if (p >= last) vId[k] = -1;
            }
        }
        if (!any) { java.util.Arrays.fill(buf, (short) 0); return; }
        for (int i = 0; i < buf.length; i++) {
            float v = acc[i], a = v < 0 ? -v : v; if (a > .6f) { float u = (a - .6f) * 2.5f; a = .6f + .4f * u / (1f + u); v = v < 0 ? -a : a; }
            buf[i] = (short) (v * 32000f);
        }
    }

    void play(int id) { play(id, 1f); }
    /** Toca um efeito; vol = quanto a distância deixa passar (1 = junto do jogador). Só entrega o pedido: quem fala com o serviço de som é a thread do mixer. */
    void play(int id, float vol) {
        if (!running || paused || id < 0 || id >= sfx.length || vol <= .02f || sfxVol <= 0f) return;
        synchronized (lock) {
            if (sfx[id] == null || sfx[id].length < 2) return;
            float v = vol * VOL[id]; int free = -1, old = -1, worst = -1, n = 0;
            for (int k = 0; k < VOICES; k++) {
                if (vId[k] < 0) { free = k; continue; }
                if (vId[k] == id) { if (vPos[k] < RATE * .03) { vVol[k] = Math.max(vVol[k], v); return; } n++; if (old < 0 || vPos[k] > vPos[old]) old = k; }   // dois ao mesmo tempo (armas duplas): um só, no volume do mais próximo
                if (worst < 0 || left(k) < left(worst)) worst = k;
            }
            int k = n >= SAME ? old : free >= 0 ? free : worst;
            vId[k] = id; vPos[k] = 0; vVol[k] = v; vRate[k] = 1f + (rnd.nextFloat() * 2f - 1f) * VARY[id];
        }
    }
    /** O que ainda falta soar de uma voz: a que menos faz falta cede o lugar. */
    private double left(int k) { return (sfx[vId[k]].length - vPos[k]) * vVol[k]; }

    void pause(boolean p) { synchronized (lock) { paused = p; if (p) java.util.Arrays.fill(vId, -1); lock.notifyAll(); } }

    void release() { synchronized (lock) { running = false; lock.notifyAll(); } }
}
