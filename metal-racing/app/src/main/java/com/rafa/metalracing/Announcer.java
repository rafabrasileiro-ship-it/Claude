package com.rafa.metalracing;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.speech.tts.TextToSpeech;

import java.util.Locale;

/** Locutor: fila com prioridade e cooldown; fala via TTS (se houver) e sempre mostra legenda. */
final class Announcer {
    private TextToSpeech tts;           // fila de áudio
    private volatile boolean ready;
    boolean voiceOn = true;
    String line = ""; float lineT;
    private int curPrio = -1; private long lastEnd;
    private long lastSpoken;

    // vozes gravadas do Larry Huffman (res/raw/larry_*.ogg): cada fala do jogo, por contexto, usa o clipe correspondente em vez do TTS
    private SoundPool pool;
    private volatile ClipLoader clips; private final Context app;
    private final java.util.HashMap<String, Long> clipAt = new java.util.HashMap<>();

    /** Carrega as falas gravadas, uma de cada vez. */
    void load() { Som.post(this::open); }
    private void open() {
        try {
            pool = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).build();
            String[] n = new String[KEYS.length]; for (int i = 0; i < n.length; i++) n[i] = "larry_" + KEYS[i];
            clips = new ClipLoader(pool, app, n, null); clips.start();
        } catch (Exception ignored) { pool = null; clips = null; }
    }
    private int clip(String k) { ClipLoader c = clips; if (c == null || k == null) return 0; for (int i = 0; i < KEYS.length; i++) if (KEYS[i].equals(k)) return c.get(i); return 0; }

    static final String[] KEYS = {"largada_carnage", "largada_carnage_alt", "pre_stage_set", "pre_about_to_blow", "lider_is_in_the_lead", "pos_finishes_second", "pos_takes_third",
        "morte_another_time_zone", "morte_road_kill", "kill_first_place_knockout", "arma_get_hammered", "arma_avoid_mines", "arma_light_them_up", "arma_jams_into_burst",
        "acidente_spin_out", "volta_last_lap", "acidente_wipe_out", "acidente_ouch", "arma_unleash_hot_fury", "lider_dominating", "errado_wrong_way", "reacao_whoa", "pickup_power_up",
        "nome_joaquim", "nome_passatao", "nome_bigode", "nome_macumba", "nome_chibata", "nome_karen", "nome_tonho", "nome_fumaca"};
    /** Nomes gravados pelo Larry e o instante (ms) em que a frase seguinte deve entrar. */
    static final String[] NAMES = Pilots.shortNames();
    static final int[] NAME_MS = {840, 1690, 650, 900, 570, 750, 1370, 1060};   // duração de cada nome (Joaquim, Passatão, Bigode, Macumba, Chibata, Karen, Tonho, Fumaça)
    private static final java.util.HashSet<String> NAMED = new java.util.HashSet<>(java.util.Arrays.asList("lider_is_in_the_lead", "pos_finishes_second", "pos_takes_third", "morte_another_time_zone", "kill_first_place_knockout", "arma_avoid_mines", "errado_wrong_way"));

    /** Escolhe o clipe do Larry para a fala do jogo (null = sem clipe, usa o TTS). */
    static String clipFor(String t) {
        if (t.startsWith("Let the carnage")) return "largada_carnage";
        if (t.startsWith("Welcome to")) return "pre_stage_set";
        if (t.contains("another time zone")) return "morte_another_time_zone";
        if (t.contains("first-place knockout")) return "kill_first_place_knockout";
        if (t.contains("blows ")) return "arma_get_hammered";
        if (t.contains("gets blown away")) return "morte_road_kill";
        if (t.equals("Final lap!")) return "volta_last_lap";
        if (t.contains("surges into the lead")) return "lider_is_in_the_lead";
        if (t.contains("hits the cage") || t.contains("can't make the loop")) return "acidente_wipe_out";
        if (t.contains("nails the")) return "reacao_whoa";
        if (t.equals("Power's up!")) return "pickup_power_up";
        if (t.startsWith("Spin out")) return "acidente_spin_out";
        if (t.startsWith("Ouch")) return "acidente_ouch";
        if (t.contains("should avoid mines")) return "arma_avoid_mines";
        if (t.startsWith("Light them up")) return "arma_light_them_up";
        if (t.startsWith("Jams into burst")) return "arma_jams_into_burst";
        if (t.contains("hot fury")) return "arma_unleash_hot_fury";
        if (t.contains("finishes second")) return "pos_finishes_second";
        if (t.contains("takes third")) return "pos_takes_third";
        if (t.contains("about to blow")) return "pre_about_to_blow";
        if (t.contains("dominating")) return "lider_dominating";
        if (t.contains("wrong way")) return "errado_wrong_way";
        return null;
    }

    Announcer(Context ctx) {
        app = ctx.getApplicationContext();
        Som.post(() -> tts = new TextToSpeech(app, st -> { if (st == TextToSpeech.SUCCESS) Som.post(this::voice); }));
    }

    private void voice() {
        if (tts == null) return;
        int r = tts.setLanguage(Locale.US);
        tts.setPitch(0.6f); tts.setSpeechRate(1.12f);
        ready = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
    }
    /** Toca o clipe na hora t (ms). Fala que ficou presa na fila perdeu a vez: não toca atrasada. */
    private void play(int id, long t) { Som.post(() -> { if (pool != null && System.currentTimeMillis() - t < 1200) pool.play(id, 1f, 1f, 1, 0, 1f); }, Math.max(0, t - System.currentTimeMillis())); }

    void say(int prio, String text) {
        long now = System.currentTimeMillis();
        if (now - lastSpoken < 900 && prio < 6) return; // cooldown
        if (now < lastEnd && prio <= curPrio) return;    // prioridade
        if (!text.contains("nails the")) { line = text; lineT = 3.2f; }   // sem legenda para looping/parafuso
        lastSpoken = now; curPrio = prio; lastEnd = now + 1800 + text.length() * 45L;
        String ck = clipFor(text);
        final int cid = clip(ck);
        if (voiceOn && "reacao_whoa".equals(ck) && Math.random() >= 0.2) return;   // "Whoa!" só em 1 de cada 5 ocorrências
        if (voiceOn && cid != 0) {
            long last = clipAt.containsKey(ck) ? clipAt.get(ck) : 0L;
            if (now - last > 4000 || prio >= 7) {
                clipAt.put(ck, now);
                int ni = -1;
                if (NAMED.contains(ck)) for (int i = 0; i < NAMES.length; i++) if (text.startsWith(NAMES[i] + " ")) ni = i;
                int nid = ni >= 0 ? clip("nome_" + Pilots.ALL[ni].key) : 0;
                if (nid != 0) play(nid, now);   // "Olaf" … "is in another time zone!"
                play(cid, nid != 0 ? now + NAME_MS[ni] : now);
            }
            return;
        }
        if (ready && voiceOn) Som.post(() -> { if (tts != null) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ml" + now); });
    }

    void update(float dt) { if (lineT > 0) lineT -= dt; }

    void shutdown() {
        ClipLoader c = clips; if (c != null) c.stop = true; clips = null; ready = false;
        Som.post(() -> { if (pool != null) pool.release(); pool = null; });
        Som.post(() -> { TextToSpeech t = tts; tts = null; if (t != null) { t.stop(); t.shutdown(); } });
    }
}
