package com.rafa.metalracing;

import java.util.Random;

/**
 * Sintetizador/sequenciador de heavy metal 100% em código (guitarra saturada, baixo, lead, bateria).
 * Gera PCM 44,1 kHz em memória, em loop contínuo — sem arquivos de áudio no APK.
 * As composições são originais, escritas "no estilo" (andamento/tonalidade/groove) de cada faixa.
 */
final class MetalSynth {
    static final int RATE = 44100;

    private static final class Song {
        final int bpm, root, drums; final boolean swing; final String riff, lead; final int leadOct;
        Song(int bpm, int root, int drums, boolean swing, String riff, String lead, int leadOct) {
            this.bpm = bpm; this.root = root; this.drums = drums; this.swing = swing; this.riff = riff; this.lead = lead; this.leadOct = leadOct;
        }
    }

    private static final Song[] SONGS = {
        // 0 Chug Paranoia — Mi menor, 164 BPM
        new Song(164, 40, 0, false,
            "0 0 - 0 0 - 3 - 5 - 5 3 0 - - -  0 0 - 0 0 - 7 - 5 - 3 - 2 3 - -  0 0 - 0 0 - 3 - 5 - 5 3 0 - - -  5 5 - 5 3 3 - 3 2 2 - 2 0 - 12 -",
            "24 - - - 27 - 29 - 31 - - - 29 - 27 -  24 - - - 27 - 29 - 34 - - - 31 - - -  36 - 34 - 31 - 29 - 27 - 24 - 27 - - -  29 - 31 - 29 - 27 - 24 - - - - - - -", 12),
        // 1 Estrada Selvagem — Mi maior, 146 BPM, shuffle
        new Song(146, 40, 1, true,
            "0 0 - 0 0 - 0 0 - 3 - 5 - 7 - -  0 0 - 0 0 - 0 0 5 - 5 - 3 - 0 -  0 0 - 0 0 - 0 0 - 3 - 5 - 7 - -  7 7 - 7 5 5 - 5 3 - 0 - 0 - - -",
            "28 - 31 - 35 - 31 - 28 - 31 - 35 - - -  28 - 31 - 33 - 31 - 28 - - - - - - -  28 - 31 - 35 - 31 - 40 - 38 - 35 - - -  33 - 35 - 33 - 31 - 28 - - - - - - -", 12),
        // 2 Estrela da Rodovia — Sol menor, 172 BPM, semicolcheias
        new Song(172, 43, 5, false,
            "0 0 0 0 0 0 0 0 3 3 3 3 5 5 5 5  7 7 7 7 7 7 7 7 5 5 5 5 3 3 3 3  0 0 0 0 0 0 0 0 3 3 3 3 5 5 5 5  10 10 10 10 8 8 8 8 7 7 7 7 5 5 5 5",
            "24 27 31 34 31 27 24 27 29 32 36 32 29 32 36 39  31 34 38 41 38 34 31 34 36 39 43 39 36 39 43 46  24 27 31 34 31 27 24 27 29 32 36 32 29 32 36 39  34 - 36 - 38 - 36 - 34 - 31 - - - - -", 12),
        // 3 Osso Duro — Sol blues, 112 BPM, stomp
        new Song(112, 43, 3, false,
            "0 - - 0 - - 0 - 3 - - 0 - - - -  0 - - 0 - - 0 - 3 - - 5 - - 3 -  0 - - 0 - - 0 - 3 - - 0 - - - -  5 - - 5 - - 3 - 0 - - - 7 - - -",
            "- - - - 12 - 15 - 16 - 15 - 12 - - -  - - - - 12 - 15 - 16 - 19 - 16 - - -  - - - - 12 - 15 - 16 - 15 - 12 - - -  19 - - - 16 - 15 - 12 - - - - - - -", 12),
        // 4 Detetive Noir — Fá menor, 132 BPM, ostinato
        new Song(132, 41, 4, true,
            "0 - 0 - 0 3 0 - 0 - 0 - 5 - 3 -  0 - 0 - 0 3 0 - 0 - 0 - 7 - 5 -  0 - 0 - 0 3 0 - 0 - 0 - 5 - 3 -  8 - 8 - 7 - 7 - 5 - 3 - 0 - - -",
            "- - 24 - - - 27 - 24 - - - 29 - - -  - - 24 - - - 27 - 24 - - - 31 - - -  - - 24 - - - 27 - 24 - - - 29 - - -  32 - 31 - 29 - 27 - 24 - - - - - - -", 12),
        // 5 Amor de Radar — Fá# menor, 156 BPM, galope
        new Song(156, 42, 2, false,
            "0 - 0 0 - 0 0 - 0 - 0 0 - 0 3 -  0 - 0 0 - 0 0 - 0 - 0 0 - 0 5 -  0 - 0 0 - 0 0 - 0 - 0 0 - 0 3 -  7 - 7 7 - 5 5 - 3 - 3 3 - 0 0 -",
            "24 - - 27 - - 29 - - 31 - - 29 - 27 -  24 - - 27 - - 29 - - 34 - - 31 - - -  24 - - 27 - - 29 - - 31 - - 36 - - -  34 - 31 - 29 - 27 - 24 - - - - - - -", 12),
    };

    static int songCount() { return SONGS.length; }

    private static int[] parse(String s, int len) {
        String[] t = s.trim().split("\\s+");
        int[] r = new int[len];
        for (int i = 0; i < len; i++) {
            String x = t[i % t.length];
            r[i] = x.equals("-") ? Integer.MIN_VALUE : Integer.parseInt(x);
        }
        return r;
    }

    private static double hz(int midi) { return 440.0 * Math.pow(2.0, (midi - 69) / 12.0); }
    private static float sat(float x, float k) { x *= k; return x / (1f + Math.abs(x)); }

    static short[] render(int index) {
        Song s = SONGS[index % SONGS.length];
        int steps = 128;
        double stepSec = 60.0 / s.bpm / 4.0;
        int stepLen = (int) (stepSec * RATE);
        int total = stepLen * steps;
        float[] mix = new float[total];
        int[] riff = parse(s.riff, 64), lead = parse(s.lead, 64);
        Random rnd = new Random(index * 99 + 1);

        for (int st = 0; st < steps; st++) {
            int off = st * stepLen + (s.swing && st % 2 == 1 ? stepLen / 3 : 0);
            int n = riff[st % 64];
            int nextN = riff[(st + 1) % 64];
            boolean sustain = nextN == Integer.MIN_VALUE;
            if (n != Integer.MIN_VALUE) {
                int midi = s.root + n;
                float gate = sustain ? 1.7f : 0.7f;
                note(mix, off, (int) (stepLen * gate), hz(midi), 1, 0.30f, sustain ? 6f : 14f);        // guitarra (quinta + oitava)
                note(mix, off, (int) (stepLen * gate), hz(midi + 7), 1, 0.20f, sustain ? 6f : 14f);
                note(mix, off, (int) (stepLen * gate), hz(midi + 12), 1, 0.12f, sustain ? 6f : 14f);
                bass(mix, off, (int) (stepLen * (sustain ? 1.8f : 0.9f)), hz(midi - 12), 0.34f);
            }
            int ln = lead[st % 64];
            if (ln != Integer.MIN_VALUE) {
                int nn = lead[(st + 1) % 64];
                float g = nn == Integer.MIN_VALUE ? 2.6f : 0.95f;
                int pm = s.root + ln + (st >= 64 ? s.leadOct : 0) - 12 + 12;
                leadNote(mix, off, (int) (stepLen * g), hz(pm + 12), 0.17f);
            }
            drums(mix, off, stepLen, st % 16, s.drums, st, rnd);
        }
        short[] out = new short[total];
        float peak = 0.001f;
        for (float v : mix) peak = Math.max(peak, Math.abs(v));
        float k = 0.88f / peak;
        for (int i = 0; i < total; i++) out[i] = (short) (sat(mix[i] * k, 1.15f) * 30000);
        return out;
    }

    private static void note(float[] m, int off, int len, double f, float amp, float vol, float decay) {
        double ph = 0, ph2 = 0.3, inc = f / RATE;
        for (int i = 0; i < len; i++) {
            float t = i / (float) RATE;
            float env = (float) Math.exp(-decay * t) * Math.min(1f, i / 80f) * (i > len - 200 ? (len - i) / 200f : 1f);
            float saw = (float) (2 * (ph - Math.floor(ph + 0.5))) + (float) (2 * (ph2 - Math.floor(ph2 + 0.5))) * 0.8f;
            float v = sat(saw * 1.2f, 4.5f) * env * vol * amp;
            add(m, off + i, v);
            ph += inc; ph2 += inc * 1.006;
        }
    }

    private static void bass(float[] m, int off, int len, double f, float vol) {
        double ph = 0, inc = f / RATE;
        for (int i = 0; i < len; i++) {
            float env = (float) Math.exp(-3.5 * i / RATE) * Math.min(1f, i / 60f) * (i > len - 200 ? (len - i) / 200f : 1f);
            float sq = ph - Math.floor(ph) < 0.5 ? 1f : -1f;
            float sine = (float) Math.sin(2 * Math.PI * ph);
            add(m, off + i, (sq * 0.5f + sine * 0.7f) * env * vol);
            ph += inc;
        }
    }

    private static void leadNote(float[] m, int off, int len, double f, float vol) {
        double ph = 0;
        for (int i = 0; i < len; i++) {
            float t = i / (float) RATE;
            double vib = 1.0 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1f, t * 4f);
            ph += f * vib / RATE;
            float env = Math.min(1f, i / 120f) * (float) Math.exp(-1.2 * t) * (i > len - 400 ? (len - i) / 400f : 1f);
            float saw = (float) (2 * (ph - Math.floor(ph + 0.5)));
            add(m, off + i, sat(saw, 2.2f) * env * vol);
        }
    }

    private static void drums(float[] m, int off, int stepLen, int s, int style, int absStep, Random r) {
        boolean kick, snare, hat, open = false, crash = absStep % 64 == 0;
        switch (style) {
            case 1: kick = s == 0 || s == 6 || s == 8 || s == 14; snare = s == 4 || s == 12; hat = s % 2 == 0; break;
            case 2: kick = s == 0 || s == 3 || s == 4 || s == 8 || s == 11 || s == 12; snare = s == 4 || s == 12; hat = s % 2 == 0; break;
            case 3: kick = s == 0 || s == 8 || s == 10; snare = s == 4 || s == 12; hat = s % 4 == 0; open = s == 14; break;
            case 4: kick = s == 0 || s == 7 || s == 10; snare = s == 4 || s == 12; hat = s % 2 == 0; break;
            case 5: kick = s % 4 == 0 || s == 7 || s == 15; snare = s == 4 || s == 12; hat = true; break;
            default: kick = s == 0 || s == 2 || s == 6 || s == 8 || s == 10; snare = s == 4 || s == 12; hat = s % 2 == 0; break;
        }
        if (kick) {
            int len = (int) (RATE * 0.16);
            double ph = 0;
            for (int i = 0; i < len; i++) {
                double f = 52 + 110 * Math.exp(-i / (RATE * 0.025));
                ph += f / RATE;
                add(m, off + i, (float) (Math.sin(2 * Math.PI * ph) * Math.exp(-i / (RATE * 0.06)) * 0.55));
            }
        }
        if (snare) {
            int len = (int) (RATE * 0.17);
            for (int i = 0; i < len; i++) {
                float e = (float) Math.exp(-i / (RATE * 0.05));
                add(m, off + i, ((r.nextFloat() * 2 - 1) * 0.35f + (float) Math.sin(2 * Math.PI * 190 * i / RATE) * 0.15f) * e);
            }
        }
        if (hat) {
            int len = (int) (RATE * (open ? 0.12 : 0.04));
            float prev = 0;
            for (int i = 0; i < len; i++) {
                float nz = r.nextFloat() * 2 - 1; float hp = nz - prev; prev = nz;
                add(m, off + i, hp * 0.10f * (float) Math.exp(-i / (RATE * (open ? 0.05 : 0.012))));
            }
        }
        if (crash) {
            int len = (int) (RATE * 0.7);
            float prev = 0;
            for (int i = 0; i < len; i++) {
                float nz = r.nextFloat() * 2 - 1; float hp = nz - prev; prev = nz;
                add(m, off + i, hp * 0.12f * (float) Math.exp(-i / (RATE * 0.25)));
            }
        }
    }

    private static void add(float[] m, int i, float v) { m[i % m.length] += v; }
}
