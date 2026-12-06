package com.rafa.metalracing;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;

import java.util.Random;

/** Mixer único (música procedural + efeitos) sobre um AudioTrack em streaming. */
final class AudioEngine {
    private static final int RATE = MetalSynth.RATE;
    private AudioTrack track;
    private Thread thread;
    private volatile boolean running, paused;
    private volatile short[] music;
    private int musicPos;
    volatile float musicVol = 0.5f, sfxVol = 0.8f;
    volatile boolean musicOn = true;
    int song = -1;
    private final short[][] sfx = new short[10][];
    private final int[] vId = new int[10], vPos = new int[10];
    private final Object lock = new Object();

    AudioEngine() {
        Random r = new Random(5);
        sfx[Race.SFX_SHOT] = tone(r, 0.07f, 900, 300, 0.35f, true);
        sfx[Race.SFX_MISSILE] = tone(r, 0.35f, 300, 900, 0.3f, true);
        sfx[Race.SFX_BOOM] = tone(r, 0.55f, 120, 30, 0.9f, true);
        sfx[Race.SFX_PICK] = tone(r, 0.18f, 700, 1500, 0.35f, false);
        sfx[Race.SFX_HIT] = tone(r, 0.09f, 200, 80, 0.6f, true);
        sfx[Race.SFX_NITRO] = tone(r, 0.5f, 200, 1200, 0.3f, true);
        sfx[Race.SFX_BEEP] = tone(r, 0.14f, 880, 880, 0.4f, false);
        sfx[Race.SFX_GO] = tone(r, 0.45f, 1320, 1320, 0.45f, false);
        sfx[Race.SFX_RAIL] = tone(r, 0.3f, 1800, 120, 0.5f, false);
        sfx[Race.SFX_EMP] = tone(r, 0.5f, 400, 1600, 0.4f, true);
        for (int i = 0; i < vId.length; i++) vId[i] = -1;
    }

    private static short[] tone(Random r, float sec, float f0, float f1, float vol, boolean noise) {
        int n = (int) (sec * RATE);
        short[] o = new short[n];
        double ph = 0;
        float lp = 0;
        for (int i = 0; i < n; i++) {
            float t = i / (float) n;
            double f = f0 + (f1 - f0) * t;
            ph += f / RATE;
            float env = (1f - t) * (1f - t) * Math.min(1f, i / 40f);
            float v = ph - Math.floor(ph) < 0.5 ? 1f : -1f;
            if (noise) { lp += ((r.nextFloat() * 2 - 1) - lp) * (f0 > f1 ? 0.2f : 0.5f); v = v * 0.3f + lp * 1.4f; }
            o[i] = (short) (v * env * vol * 16000);
        }
        return o;
    }

    void start() {
        if (running) return;
        int min = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        try {
            track = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(Math.max(min, 8192)).setTransferMode(AudioTrack.MODE_STREAM).build();
            track.play();
        } catch (Exception e) { track = null; return; }
        running = true;
        thread = new Thread(this::loop, "audio-mix");
        thread.setPriority(Thread.MAX_PRIORITY);
        thread.start();
    }

    private void loop() {
        short[] buf = new short[1024];
        while (running) {
            short[] m = music;
            boolean mOn = musicOn && !paused && m != null;
            float mv = musicVol, sv = sfxVol;
            synchronized (lock) {
                for (int i = 0; i < buf.length; i++) {
                    float v = 0;
                    if (mOn) { v += m[musicPos] * mv; if (++musicPos >= m.length) musicPos = 0; }
                    for (int k = 0; k < vId.length; k++) {
                        if (vId[k] < 0) continue;
                        short[] s = sfx[vId[k]];
                        v += s[vPos[k]++] * sv;
                        if (vPos[k] >= s.length) vId[k] = -1;
                    }
                    if (v > 32000) v = 32000; else if (v < -32000) v = -32000;
                    buf[i] = (short) v;
                }
            }
            try { track.write(buf, 0, buf.length); } catch (Exception e) { break; }
        }
    }

    void play(int id) {
        if (!running || id < 0 || id >= sfx.length || sfx[id] == null) return;
        synchronized (lock) {
            for (int k = 0; k < vId.length; k++) if (vId[k] < 0) { vId[k] = id; vPos[k] = 0; return; }
            vId[0] = id; vPos[0] = 0;
        }
    }

    /** Renderiza a faixa em segundo plano e troca quando pronta. */
    void setSong(int idx) {
        if (idx == song) return;
        song = idx;
        final int want = idx;
        new Thread(() -> {
            short[] pcm = MetalSynth.render(want);
            if (song == want) { synchronized (lock) { music = pcm; musicPos = 0; } }
        }, "synth").start();
    }

    void pause(boolean p) { paused = p; }

    void release() {
        running = false;
        try { if (thread != null) thread.join(300); } catch (Exception ignored) {}
        try { if (track != null) { track.stop(); track.release(); } } catch (Exception ignored) {}
        track = null;
    }
}
