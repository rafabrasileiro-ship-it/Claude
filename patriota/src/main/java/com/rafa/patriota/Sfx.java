package com.rafa.patriota;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.media.MediaPlayer;

import java.util.Locale;
import java.util.Random;

/** Efeitos sonoros e música gerados por código + voz por síntese (TTS) quando disponível. */
final class Sfx implements Game.Listener {
    private static final int RATE = 22050;
    private final AudioTrack[] fx = new AudioTrack[19];
    private AudioTrack musicBattle, musicTriumph;
    private AudioTrack currentMusic;
    private Context ctx;
    private MediaPlayer mp, mpAmb, mpStage;
    /** frase -> nome do arquivo em res/raw (sem extensão). Se o arquivo existir, toca a gravação. */
    private static final java.util.HashMap<String, String> CLIPS = new java.util.HashMap<>();
    static {
        CLIPS.put("E daí? Lamento, quer que eu faça o quê?", "voz_inicio");
        CLIPS.put("Tem que se fuder, porra!", "voz_combo");
        CLIPS.put("Acabou, porra!", "voz_acabou");
        CLIPS.put("Imbroxável!", "voz_imbroxavel");
        CLIPS.put("Isso aqui é uma maravilha, pô!", "voz_maravilha");
        CLIPS.put("O Brasil acabou!", "voz_lula_brasil_acabou");
        CLIPS.put("A maioria ali é militante.", "voz_maioria_militante");
        CLIPS.put("Jacaré!", "voz_jacare");
        CLIPS.put("Para de mentir, Lula!", "voz_para_de_mentir");
        CLIPS.put("Hahahaha!", "voz_risada");
        CLIPS.put("Bora pra rua, gente!", "voz_lula_bora_pra_rua");
        CLIPS.put("Boa noite.", "voz_boa_noite");
        CLIPS.put("Fuck you, Elon Musk!", "voz_xanxa_elon");
        CLIPS.put("Um forte abraço!", "voz_forte_abraco");
        CLIPS.put("Cara sem dente!", "voz_lula_cara_sem_dente");
        CLIPS.put("Por favor, me ajuda!", "voz_lula_me_ajuda");
        CLIPS.put("Se prepare!", "voz_lula_se_prepare");
        CLIPS.put("Lula!", "voz_lula_grito_1,voz_lula_grito_2,voz_lula_nome_1,voz_lula_nome_2,voz_lula_nome_3,voz_lula_nome_4");
        CLIPS.put("É Lula!", "voz_lula_e_lula_final");
        CLIPS.put("O maior presidente da história do Brasil!", "voz_lula_maior_presidente_1,voz_lula_maior_presidente_2");
        CLIPS.put("É Lula, é Lula!", "voz_lula_e_lula");
        CLIPS.put("Agora é Lula!", "voz_lula_agora_e_lula");
        CLIPS.put("(Mula sobre a fome)", "voz_lula_fome");
        CLIPS.put("(Mula no alto-falante)", "voz_lula_game");
        CLIPS.put("Filho da puta!", "voz_filho_da_puta_1,voz_filho_da_puta_2");
        CLIPS.put("Puta que o pariu!", "voz_puta_que_o_pariu");
        CLIPS.put("Porra!", "voz_porra");
        CLIPS.put("Que porra é essa?", "voz_que_porra_e_essa");
        CLIPS.put("Tá de sacanagem comigo?", "voz_sacanagem_comigo");
        CLIPS.put("Hahahahaha!", "voz_risada_fumo");
        CLIPS.put("Vagabundo!", "voz_vagabundo");
        CLIPS.put("Escrota!", "voz_escrota");
        CLIPS.put("Fudido!", "voz_fudido");
        CLIPS.put("Não tem credibilidade!", "voz_nao_tem_credibilidade");
        CLIPS.put("Canalhas!", "voz_canalhas");
        CLIPS.put("São uns idiotas úteis!", "voz_idiotas_uteis");
        CLIPS.put("São vagabundos!", "voz_sao_vagabundos");
        CLIPS.put("Vai pra puta que o pariu, porra!", "voz_vai_pra_puta");
        // falas extras do Jair (painel "Falas do Jair" nas opções escolhe em quais fases tocam)
        CLIPS.put("A petralhada vai chorar a noite toda!", "voz_petralhada");
        CLIPS.put("Decepção!", "voz_decepcao");
        CLIPS.put("Tá ok.", "voz_ta_ok");
        CLIPS.put("Tem que se fuder!", "voz_tem_que_se_fuder");
        CLIPS.put("Tem que dar vida, bora pra aqueles canalhas!", "voz_tem_que_dar_vida");
        CLIPS.put("Só você não estuprar, não sequestrar!", "voz_so_voce_nao_estuprar");
        CLIPS.put("Pervertidos!", "voz_pervertidos");
        CLIPS.put("A única coisa boa do Maranhão é o presídio de Pedrinhas!", "voz_pedrinhas");
        CLIPS.put("Presídios!", "voz_presidios_1,voz_presidios_2");
        CLIPS.put("Besteiras como seminário LGBT infantil!", "voz_seminario_lgbt");
        CLIPS.put("Respeitar!", "voz_respeitar");
        CLIPS.put("Kit gay!", "voz_kit_gay");
        CLIPS.put("Tá de brincadeira?", "voz_de_brincadeira");
        CLIPS.put("Homofobia!", "voz_homofobia");
        CLIPS.put("Órgão excretor!", "voz_orgao_excretor");
        CLIPS.put("Nós não podemos estimular crianças de 6 anos a serem homo...", "voz_criancas_6_anos");
        CLIPS.put("Vagabundos e marginais que vivem nas costas do governo!", "voz_vagabundos_marginais");
        CLIPS.put("Pode beijar à vontade!", "voz_pode_beijar");
        CLIPS.put("MST!", "voz_mst_1");
    }
    float sfxVol = 1f, voiceVol = 1f, musicVol = 0.6f;
    private final Random rnd = new Random(7);
    private android.os.Vibrator vib;
    boolean vibrateOn = true;
    private long lastVib;

    Sfx(Context context) {
        this.ctx = context.getApplicationContext();
        final Context ctx = context;
        try { vib = (android.os.Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE); } catch (Exception ignored) { }
        try {
            fx[Game.SFX_HIT] = track(noise(0.07f, 0.9f, 220));
            fx[Game.SFX_HEAVY] = track(thump(0.2f));
            fx[Game.SFX_JUMP] = track(sweep(0.16f, 300, 640, 0.5f));
            fx[Game.SFX_HURT] = track(sweep(0.18f, 260, 120, 0.7f));
            fx[Game.SFX_SPECIAL] = track(sweep(0.55f, 160, 900, 0.6f));
            fx[Game.SFX_ITEM] = track(arp(new float[]{660, 990}, 0.07f));
            fx[Game.SFX_BREAK] = track(noise(0.22f, 1f, 90));
            fx[Game.SFX_ROAR] = track(roar(0.8f));
            fx[Game.SFX_WIN] = track(arp(new float[]{523, 659, 784, 1047, 784, 1047}, 0.13f));
            fx[Game.SFX_LOSE] = track(arp(new float[]{330, 294, 262, 196}, 0.2f));
            fx[Game.SFX_THROW] = track(noise(0.09f, 0.4f, 700));
            fx[Game.SFX_PUNCH] = track(punchFx(0.11f, 0.5f, 170));
            fx[Game.SFX_KICK] = track(punchFx(0.17f, 0.6f, 105));
            fx[Game.SFX_WHIP] = track(whipFx());
            fx[Game.SFX_NEIGH] = track(neigh(0.85f));
            fx[Game.SFX_DODGE] = track(whoosh(0.2f));
            fx[Game.SFX_PARRY] = track(clang(0.32f));
            fx[Game.SFX_BOOM] = track(boom(0.75f));
            musicBattle = loop(song(true));
            musicTriumph = loop(song(false));
        } catch (Throwable ignored) { }
    }

    // ---------------------------------------------------------------- API
    private MediaPlayer mpMoto;

    @Override public void sfx(int id) {
        if (id == Game.SFX_MOTO) { playMoto(); return; }
        if (sfxVol <= 0 || id < 0 || id >= fx.length || fx[id] == null) return;
        try {
            AudioTrack t = fx[id];
            t.setVolume(sfxVol);
            t.stop();
            t.setPlaybackHeadPosition(0);
            t.play();
        } catch (Throwable ignored) { }
    }

    /** motor da moto no especial: tocado à parte para não cortar a voz do herói. */
    private void playMoto() {
        if (sfxVol <= 0) return;
        try {
            int rid = ctx.getResources().getIdentifier("sfx_moto", "raw", ctx.getPackageName());
            if (rid == 0) return;
            if (mpMoto != null) { try { mpMoto.release(); } catch (Throwable ignored) { } }
            MediaPlayer m = MediaPlayer.create(ctx, rid);
            mpMoto = m;
            if (m == null) return;
            float v = sfxVol * 0.8f;
            m.setVolume(v, v);
            m.setOnCompletionListener(x -> { try { x.release(); } catch (Throwable ignored) { } if (mpMoto == x) mpMoto = null; });
            m.start();
        } catch (Throwable ignored) { }
    }

    @Override public void voice(String line) {
        if (voiceVol <= 0) return;
        playClip(line);
    }

    @Override public boolean hasClip(String line) {
        String name = CLIPS.get(line);
        if (name == null) return false;
        try {
            for (String n : name.split(",")) if (ctx.getResources().getIdentifier(n, "raw", ctx.getPackageName()) == 0) return false;
            return true;
        } catch (Throwable t) { return false; }
    }

    private boolean playClip(String line) {
        String name = CLIPS.get(line);
        if (name == null) return false;
        if (name.indexOf(',') >= 0) { String[] opts = name.split(","); name = opts[rnd.nextInt(opts.length)]; }
        try {
            int id = ctx.getResources().getIdentifier(name, "raw", ctx.getPackageName());
            if (id == 0) return false;
            final boolean amb = name.startsWith("voz_lula");
            MediaPlayer oldP = amb ? mpAmb : mp;
            if (oldP != null) { try { oldP.release(); } catch (Throwable ignored) { } }
            MediaPlayer m = MediaPlayer.create(ctx, id);
            if (amb) mpAmb = m; else mp = m;
            if (m == null) return false;
            float v = amb ? voiceVol * 0.8f : voiceVol;
            m.setVolume(v, v);
            m.setOnCompletionListener(x -> { try { x.release(); } catch (Throwable ignored) { } if (mp == x) mp = null; if (mpAmb == x) mpAmb = null; });
            m.start();
            return true;
        } catch (Throwable t) { return false; }
    }

    @Override public void vibrate(int ms) {
        if (!vibrateOn || vib == null) return;
        long now = System.currentTimeMillis();
        if (now - lastVib < 80) return;
        lastVib = now;
        try { vib.vibrate(ms); } catch (Throwable ignored) { }
    }

    /** Música de fundo de uma fase (arquivo em loop, volume mais baixo para as falas aparecerem). */
    boolean stageMusic(String resName) {
        stopStageMusic();
        try {
            try { if (currentMusic != null) currentMusic.pause(); } catch (Throwable ignored) { }
            currentMusic = null;
            int id = ctx.getResources().getIdentifier(resName, "raw", ctx.getPackageName());
            if (id == 0) return false;
            MediaPlayer m = MediaPlayer.create(ctx, id);
            if (m == null) return false;
            m.setLooping(true);
            float v = Math.min(1f, musicVol * 0.45f);
            m.setVolume(v, v);
            if (musicVol > 0) m.start();
            mpStage = m;
            return true;
        } catch (Throwable t) { return false; }
    }

    private void stopStageMusic() {
        if (mpStage != null) { try { mpStage.release(); } catch (Throwable ignored) { } mpStage = null; }
    }

    void music(int which) { // 0 nada, 1 batalha, 2 triunfo
        stopStageMusic();
        AudioTrack want = which == 1 ? musicBattle : which == 2 ? musicTriumph : null;
        if (want == currentMusic && want != null) { try { want.setVolume(musicVol); } catch (Throwable ignored) { } return; }
        try { if (currentMusic != null) { currentMusic.pause(); } } catch (Throwable ignored) { }
        currentMusic = want;
        if (want != null && musicVol > 0) {
            try { want.setVolume(musicVol); want.play(); } catch (Throwable ignored) { }
        }
    }

    void pauseAll() {
        try { if (currentMusic != null) currentMusic.pause(); } catch (Throwable ignored) { }
        try { if (mp != null) mp.pause(); } catch (Throwable ignored) { }
        try { if (mpAmb != null) mpAmb.pause(); } catch (Throwable ignored) { }
        try { if (mpStage != null) mpStage.pause(); } catch (Throwable ignored) { }
    }

    void resumeAll() {
        try { if (mpStage != null && musicVol > 0) mpStage.start(); } catch (Throwable ignored) { }
        try { if (currentMusic != null && musicVol > 0) { currentMusic.setVolume(musicVol); currentMusic.play(); } } catch (Throwable ignored) { }
    }

    void setMusicVol(float v) {
        musicVol = v;
        try { if (mpStage != null) { mpStage.setVolume(Math.min(1f, v * 0.45f), Math.min(1f, v * 0.45f)); if (v <= 0) mpStage.pause(); else mpStage.start(); } } catch (Throwable ignored) { }
        try {
            if (currentMusic != null) { currentMusic.setVolume(v); if (v <= 0) currentMusic.pause(); else currentMusic.play(); }
        } catch (Throwable ignored) { }
    }

    void release() {
        try { for (AudioTrack t : fx) if (t != null) t.release(); } catch (Throwable ignored) { }
        try { if (musicBattle != null) musicBattle.release(); if (musicTriumph != null) musicTriumph.release(); } catch (Throwable ignored) { }
        try { if (mp != null) mp.release(); } catch (Throwable ignored) { }
        try { if (mpAmb != null) mpAmb.release(); } catch (Throwable ignored) { }
        try { if (mpMoto != null) mpMoto.release(); } catch (Throwable ignored) { }
        stopStageMusic();
    }

    // ---------------------------------------------------------------- síntese
    private AudioTrack track(short[] pcm) {
        AudioTrack t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(pcm.length * 2)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build();
        t.write(pcm, 0, pcm.length);
        return t;
    }

    private AudioTrack loop(short[] pcm) {
        AudioTrack t = track(pcm);
        t.setLoopPoints(0, pcm.length, -1);
        return t;
    }

    private short[] noise(float sec, float amp, float tone) {
        int n = (int) (sec * RATE);
        short[] s = new short[n];
        for (int i = 0; i < n; i++) {
            float env = 1f - (float) i / n;
            float v = (rnd.nextFloat() * 2 - 1) * 0.7f + (float) Math.sin(2 * Math.PI * tone * i / RATE) * 0.6f;
            s[i] = (short) (v * env * env * amp * 11000);
        }
        return s;
    }

    /** impacto de soco/chute: pancada grave abafada + estalo curto de ruído; amplitude baixa para ficar sob as vozes. */
    private short[] punchFx(float sec, float amp, float f0) {
        int n = (int) (sec * RATE);
        short[] s = new short[n];
        double ph = 0; float lp = 0;
        for (int i = 0; i < n; i++) {
            float t = (float) i / n;
            ph += 2 * Math.PI * (f0 - f0 * 0.5f * t) / RATE;
            float env = (1f - t) * (1f - t);
            lp += 0.35f * ((rnd.nextFloat() * 2 - 1) - lp); // ruído filtrado = som "carnudo"
            float v = (float) Math.sin(ph) * 0.9f + lp * (i < n / 4 ? 0.9f : 0.2f);
            s[i] = (short) (v * env * amp * 12000);
        }
        return s;
    }

    /** esquiva: sopro de ar que passa. */
    private short[] whoosh(float sec) {
        int n = (int) (sec * RATE); short[] s = new short[n]; float lp = 0;
        for (int i = 0; i < n; i++) { float t = (float) i / n, e = (float) Math.sin(Math.PI * t); lp += (0.05f + 0.4f * e) * ((rnd.nextFloat() * 2 - 1) - lp); s[i] = (short) (lp * e * 15000); }
        return s;
    }

    /** aparo: metal batendo (parciais inarmônicas que somem devagar). */
    private short[] clang(float sec) {
        int n = (int) (sec * RATE); short[] s = new short[n]; double[] f = {1180, 1873, 2710, 3390};
        for (int i = 0; i < n; i++) { double v = 0; float t = (float) i / RATE; for (int k = 0; k < 4; k++) v += Math.sin(2 * Math.PI * f[k] * t) * Math.exp(-t * (9 + k * 6)) / (k + 1.5); s[i] = (short) (v * 8500 * (1f - (float) i / n)); }
        return s;
    }

    /** explosão: ronco grave com estouro de ruído abafado. */
    private short[] boom(float sec) {
        int n = (int) (sec * RATE); short[] s = new short[n]; float lp = 0; double ph = 0;
        for (int i = 0; i < n; i++) { float t = (float) i / n, e = (1 - t) * (1 - t); lp += (0.45f * e + 0.03f) * ((rnd.nextFloat() * 2 - 1) - lp); ph += 2 * Math.PI * (78 - 45 * t) / RATE; s[i] = (short) (Math.max(-1, Math.min(1, lp * 1.7f + Math.sin(ph) * 0.6f)) * e * 17000); }
        return s;
    }

    private short[] thump(float sec) {
        int n = (int) (sec * RATE);
        short[] s = new short[n];
        double ph = 0;
        for (int i = 0; i < n; i++) {
            float f = 110 - 70f * i / n;
            ph += 2 * Math.PI * f / RATE;
            float env = 1f - (float) i / n;
            float v = (float) Math.sin(ph) * 0.8f + (rnd.nextFloat() * 2 - 1) * 0.3f * env;
            s[i] = (short) (v * env * 14000);
        }
        return s;
    }

    private short[] sweep(float sec, float f0, float f1, float amp) {
        int n = (int) (sec * RATE);
        short[] s = new short[n];
        double ph = 0;
        for (int i = 0; i < n; i++) {
            float f = f0 + (f1 - f0) * i / n;
            ph += 2 * Math.PI * f / RATE;
            float env = 1f - 0.8f * i / n;
            s[i] = (short) ((Math.sin(ph) > 0 ? 1 : -1) * 7000 * amp * env);
        }
        return s;
    }

    private short[] arp(float[] notes, float each) {
        int per = (int) (each * RATE);
        short[] s = new short[per * notes.length];
        for (int k = 0; k < notes.length; k++) {
            double period = RATE / notes[k];
            for (int i = 0; i < per; i++) {
                float env = 1f - 0.7f * i / per;
                s[k * per + i] = (short) (((i % period) < period / 2 ? 1 : -1) * 7500 * env);
            }
        }
        return s;
    }

    /** chicote: assobio curto subindo + estalo seco. */
    private short[] whipFx() {
        int n = (int) (0.2f * RATE), crack = (int) (0.13f * RATE);
        short[] s = new short[n];
        float lp = 0, prev = 0;
        for (int i = 0; i < n; i++) {
            float w = rnd.nextFloat() * 2 - 1, v;
            if (i < crack) { float t = (float) i / crack; lp += (0.08f + 0.5f * t) * (w - lp); v = (lp - prev * 0.6f) * t * t * 0.5f; prev = lp; }
            else { float t = (float) (i - crack) / (n - crack); v = w * (1f - t) * (1f - t) * (1f - t) * 1.5f; }
            s[i] = (short) (Math.max(-1f, Math.min(1f, v)) * 9000);
        }
        return s;
    }

    /** relincho: tom agudo que sobe e desce tremendo. */
    private short[] neigh(float sec) {
        int n = (int) (sec * RATE);
        short[] s = new short[n];
        double ph = 0;
        for (int i = 0; i < n; i++) {
            float t = (float) i / n;
            float f = (t < 0.18f ? 700 + 900 * (t / 0.18f) : 1600 - 1000 * ((t - 0.18f) / 0.82f)) * (1f + 0.06f * (float) Math.sin(t * sec * 2 * Math.PI * 13));
            ph += 2 * Math.PI * f / RATE;
            float trem = 0.65f + 0.35f * (float) Math.sin(t * sec * 2 * Math.PI * 13);
            float env = (float) Math.sin(Math.PI * Math.min(1f, t * 1.05f)) * trem;
            float v = (float) (Math.sin(ph) * 0.55 + Math.sin(ph * 2) * 0.25 + Math.sin(ph * 3) * 0.12) + (rnd.nextFloat() * 2 - 1) * 0.08f;
            s[i] = (short) (v * env * 7000);
        }
        return s;
    }

    private short[] roar(float sec) {
        int n = (int) (sec * RATE);
        short[] s = new short[n];
        double ph = 0;
        for (int i = 0; i < n; i++) {
            float t = (float) i / n;
            float f = 70 + (float) Math.sin(t * 40) * 18 + 30 * (1 - t);
            ph += 2 * Math.PI * f / RATE;
            float saw = (float) ((ph / (2 * Math.PI)) % 1.0) * 2 - 1;
            float env = (float) Math.sin(Math.PI * Math.min(1f, t * 1.2f));
            s[i] = (short) ((saw * 0.6f + (rnd.nextFloat() * 2 - 1) * 0.5f) * env * 12000);
        }
        return s;
    }

    /** Trilha 8 bits: batalha (menor, rápida) ou triunfo (maior). */
    private short[] song(boolean battle) {
        float bpm = battle ? 150 : 128;
        int step = (int) (RATE * 60f / bpm / 2f); // colcheia
        float[] root = battle ? new float[]{110f, 110f, 130.8f, 110f, 98f, 98f, 82.4f, 98f}
                : new float[]{130.8f, 130.8f, 164.8f, 130.8f, 196f, 196f, 174.6f, 196f};
        float[] lead = battle
                ? new float[]{440, 0, 523, 440, 659, 0, 587, 523, 392, 0, 494, 392, 587, 0, 523, 494}
                : new float[]{523, 659, 784, 659, 1047, 0, 784, 0, 698, 880, 1047, 880, 784, 0, 659, 0};
        int steps = 16;
        short[] s = new short[step * steps];
        for (int k = 0; k < steps; k++) {
            float bf = root[k / 2] * (k % 2 == 1 ? 2f : 1f);
            float lf = lead[k];
            for (int i = 0; i < step; i++) {
                int idx = k * step + i;
                float env = 1f - 0.6f * i / step;
                float v = 0;
                double bp = RATE / bf;
                v += ((idx % bp) < bp / 2 ? 1 : -1) * 0.5f * (battle ? 1f : 0.8f);
                if (lf > 0) { double lp = RATE / lf; v += ((idx % lp) < lp * 0.25 ? 1 : -1) * 0.28f * env; }
                if (k % 2 == 0 && i < step / 6) v += (rnd.nextFloat() * 2 - 1) * 0.5f * (1f - (float) i / (step / 6f)); // bumbo/caixa
                s[idx] = (short) (v * 4200);
            }
        }
        return s;
    }
}
