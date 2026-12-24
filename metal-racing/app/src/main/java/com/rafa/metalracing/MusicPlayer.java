package com.rafa.metalracing;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;

import java.util.Random;

/** Trilha sonora real (res/raw): uma lista para os menus e outra para as corridas, em ordem aleatória. */
final class MusicPlayer {
    static final int MENU = 0, RACE = 1;
    private static final int[][] RES = {
        {R.raw.menu_carnage_intro, R.raw.menu_carnage_streets, R.raw.menu_carnage_supervillains, R.raw.menu_carnage_stage,
         R.raw.menu_bikers_city, R.raw.menu_bikers_island, R.raw.menu_bikers_vs_race},
        {R.raw.race_bad_to_the_bone, R.raw.race_highway_star, R.raw.race_paranoid, R.raw.race_peter_gunn, R.raw.race_born_to_be_wild}};
    private static final String[][] NAMES = {
        {"Maximum Carnage – Intro", "Maximum Carnage – Streets", "Maximum Carnage – Supervillains", "Maximum Carnage – Stage",
         "Biker Mice from Mars – City", "Biker Mice from Mars – Island", "Biker Mice from Mars – Vs. Race"},
        {"Bad to the Bone", "Highway Star", "Paranoid", "Peter Gunn", "Born to Be Wild"}};

    // tudo abaixo vive na fila de áudio (Som): as chamadas de fora só deixam o pedido lá, e os avisos do MediaPlayer chegam nela
    private final Context ctx;
    private final Random rnd = new Random();
    private final int[][] order = new int[2][];
    private final int[] pos = new int[2];
    private final boolean[] played = new boolean[2];
    private MediaPlayer mp;
    private int list = -1, cur = -1, errors;
    private float vol = 0.5f;
    private boolean paused, prepared;
    private volatile String title = "";
    private float gain() { return list == MENU ? 1.3f : 1f; }   // as faixas dos menus são ~1,5 dB mais baixas que as de corrida

    MusicPlayer(Context c) {
        ctx = c.getApplicationContext();
        for (int l = 0; l < 2; l++) { order[l] = shuffled(RES[l].length, -1); pos[l] = 0; }
    }

    private int[] shuffled(int n, int notFirst) {
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = i;
        for (int i = n - 1; i > 0; i--) { int j = rnd.nextInt(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
        if (n > 1 && a[0] == notFirst) { int t = a[0]; a[0] = a[n - 1]; a[n - 1] = t; }
        return a;
    }

    /** Muda a lista (menu/corrida); se já estiver nela, a faixa atual continua tocando. */
    void setList(int l) {
        Som.post(() -> {
            if (l == list && mp != null) return;
            list = l; errors = 0;
            if (played[l]) advance();   // voltou a esta lista: sorteia a próxima faixa (não recomeça a que tocou por último)
            else { played[l] = true; startCurrent(); }
        });
    }

    /** Garante que a trilha da lista atual esteja tocando (reinicia se o player falhou ou ainda não começou, ex.: logo na abertura do app). */
    void ensurePlaying() {
        Som.post(() -> {
            if (list < 0 || paused) return;
            if (mp == null) { errors = 0; startCurrent(); return; }
            if (!prepared) return;
            try { if (!mp.isPlaying()) mp.start(); } catch (IllegalStateException e) { startCurrent(); }
        });
    }

    void next() { Som.post(() -> { if (list >= 0) { errors = 0; advance(); } }); }

    private void advance() {
        if (++pos[list] >= order[list].length) { int last = order[list][order[list].length - 1]; order[list] = shuffled(order[list].length, last); pos[list] = 0; }
        startCurrent();
    }

    private void startCurrent() {
        releasePlayer();
        if (list < 0) return;
        cur = order[list][pos[list]]; title = NAMES[list][cur];
        try {
            final MediaPlayer m = new MediaPlayer(); mp = m;
            m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            AssetFileDescriptor a = ctx.getResources().openRawResourceFd(RES[list][cur]);
            try { m.setDataSource(a.getFileDescriptor(), a.getStartOffset(), a.getLength()); } finally { a.close(); }
            float g = Math.min(1f, vol * gain()); m.setVolume(g, g);
            m.setOnPreparedListener(p -> { if (p == mp) { errors = 0; prepared = true; if (!paused) p.start(); } });
            m.setOnCompletionListener(p -> { if (p == mp) advance(); });
            m.setOnErrorListener((p, w, e) -> { if (p == mp) failed(); return true; });
            m.prepareAsync();
        } catch (java.io.IOException | RuntimeException e) { releasePlayer(); }
    }
    /** O player quebrou (faixa ruim ou serviço de mídia caído): tenta a próxima faixa, cada vez mais devagar, até 6 vezes. */
    private void failed() {
        releasePlayer(); if (++errors >= 6) return;
        Som.post(() -> { if (mp == null && list >= 0) advance(); }, 400L * errors);
    }

    private void releasePlayer() {
        MediaPlayer m = mp; mp = null; prepared = false;
        if (m != null) m.release();
    }

    void setVolume(float v) {
        Som.post(() -> {
            vol = Math.max(0f, Math.min(1f, v));
            if (mp != null) { float g = Math.min(1f, vol * gain()); mp.setVolume(g, g); }
        });
    }

    void pause(boolean p) {
        Som.post(() -> {
            paused = p;
            if (mp != null && prepared) { if (p) { if (mp.isPlaying()) mp.pause(); } else if (!mp.isPlaying()) mp.start(); }
        });
    }

    /** Nome da faixa atual. */
    String title() { return title; }

    void release() { Som.post(() -> { releasePlayer(); list = -1; title = ""; }); }
}
