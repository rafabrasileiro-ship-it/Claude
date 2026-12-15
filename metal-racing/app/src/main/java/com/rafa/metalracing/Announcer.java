package com.rafa.metalracing;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.speech.tts.TextToSpeech;

import java.util.Locale;

/** Locutor: fila com prioridade e cooldown; fala via TTS (se houver) e sempre mostra legenda. */
final class Announcer {
    private TextToSpeech tts;
    private boolean ready;
    boolean voiceOn = true;
    String line = ""; float lineT;
    private int curPrio = -1; private long lastEnd;
    private long lastSpoken;

    // vozes gravadas do Larry Huffman (res/raw/larry_*.ogg): cada fala do jogo, por contexto, usa o clipe correspondente em vez do TTS
    private SoundPool pool;
    private final java.util.HashMap<String, Integer> clips = new java.util.HashMap<>();
    private final java.util.HashMap<String, Long> clipAt = new java.util.HashMap<>();

    private void loadClips(Context ctx) {
        try {
            pool = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).build();
            for (String k : KEYS) {
                int id = ctx.getResources().getIdentifier("larry_" + k, "raw", ctx.getPackageName());
                if (id != 0) clips.put(k, pool.load(ctx, id, 1));
            }
        } catch (Exception ignored) { pool = null; }
    }

    static final String[] KEYS = {"largada_carnage", "largada_carnage_alt", "pre_stage_set", "pre_about_to_blow", "lider_is_in_the_lead", "pos_finishes_second", "pos_takes_third",
        "morte_another_time_zone", "morte_road_kill", "kill_first_place_knockout", "arma_get_hammered", "arma_avoid_mines", "arma_light_them_up", "arma_jams_into_burst",
        "acidente_spin_out", "volta_last_lap", "acidente_wipe_out", "acidente_ouch", "arma_unleash_hot_fury", "lider_dominating", "errado_wrong_way", "reacao_whoa", "pickup_power_up",
        "nome_joaquim", "nome_passatao", "nome_bigode", "nome_macumba", "nome_chibata", "nome_karen", "nome_tonho", "nome_fumaca"};
    /** Nomes gravados pelo Larry e o instante (ms) em que a frase seguinte deve entrar. */
    static final String[] NAMES = Pilots.shortNames();
    static final int[] NAME_MS = {840, 1690, 650, 900, 570, 750, 1370, 1060};   // duração de cada nome (Joaquim, Passatão, Bigode, Macumba, Chibata, Karen, Tonho, Fumaça)
    private static final java.util.HashSet<String> NAMED = new java.util.HashSet<>(java.util.Arrays.asList("lider_is_in_the_lead", "pos_finishes_second", "pos_takes_third", "morte_another_time_zone", "kill_first_place_knockout", "arma_avoid_mines", "errado_wrong_way"));
    private final android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());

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

    /** Legenda/voz de reserva em português para as falas do jogo (as chaves em inglês continuam sendo o gatilho dos clipes). */
    static String pt(String t) {
        String[][] suf = {{" is in another time zone!", " está em outro fuso horário!"}, {" scores a first-place knockout!", " marca um nocaute de primeiro lugar!"},
            {" gets blown away!", " foi pelos ares!"}, {" surges into the lead!", " assume a liderança!"}, {" hits the cage!", " bateu na gaiola!"},
            {" can't make the loop!", " não completa o looping!"}, {" nails the loop!", " manda bem no looping!"}, {" nails the corkscrew!", " manda bem no parafuso!"},
            {" is dominating the race!", " domina a corrida!"}, {" finishes second!", " termina em segundo!"}, {" takes third!", " chega em terceiro!"},
            {" takes the checkered flag!", " cruza a bandeira quadriculada!"}, {" should avoid mines!", " deveria evitar as minas!"}, {" is headed the wrong way!", " está indo na contramão!"}};
        for (String[] r : suf) if (t.endsWith(r[0])) return t.substring(0, t.length() - r[0].length()) + r[1];
        int b = t.indexOf(" blows ");
        if (b > 0 && t.endsWith(" away!")) return t.substring(0, b) + " acaba com " + t.substring(b + 7, t.length() - 6) + "!";
        if (t.startsWith("Welcome to ")) return "Bem-vindo a " + t.substring(11);
        if (t.startsWith("Lap ")) return "Volta " + t.substring(4);
        switch (t) {
            case "Let the carnage begin!": return "Que comece a carnificina!";
            case "It's about to blow!": return "Vai explodir!";
            case "Final lap!": return "Última volta!";
            case "Jams into burst!": return "Rajada sem parar!";
            case "Unleash this hot fury!": return "Liberando a fúria!";
            case "Light them up!": return "Acende eles!";
            case "Oil slick!": return "Mancha de óleo!";
            case "Spin out!": return "Rodou!";
            case "Ouch!": return "Ai!";
            case "Power's up!": return "Poder ativado!";
            default: return t;
        }
    }

    Announcer(Context ctx) {
        loadClips(ctx);
        try {
            tts = new TextToSpeech(ctx.getApplicationContext(), st -> {
                if (st == TextToSpeech.SUCCESS) {
                    int r = tts.setLanguage(new Locale("pt", "BR"));
                    ready = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
                    tts.setPitch(0.7f); tts.setSpeechRate(1.12f);
                }
            });
        } catch (Exception ignored) {}
    }

    void say(int prio, String text) {
        long now = System.currentTimeMillis();
        if (now - lastSpoken < 900 && prio < 6) return; // cooldown
        if (now < lastEnd && prio <= curPrio) return;    // prioridade
        String shown = pt(text);
        line = shown; lineT = 3.2f;
        lastSpoken = now; curPrio = prio; lastEnd = now + 1800 + text.length() * 45L;
        String ck = clipFor(text);
        Integer cid = ck != null ? clips.get(ck) : null;
        if (voiceOn && cid != null && pool != null) {
            long last = clipAt.containsKey(ck) ? clipAt.get(ck) : 0L;
            if (now - last > 4000 || prio >= 7) {
                clipAt.put(ck, now);
                int ni = -1;
                if (NAMED.contains(ck)) for (int i = 0; i < NAMES.length; i++) if (text.startsWith(NAMES[i] + " ")) ni = i;
                Integer nid = ni >= 0 ? clips.get("nome_" + Pilots.ALL[ni].key) : null;
                try {
                    if (nid != null) {   // "Olaf" … "is in another time zone!"
                        pool.play(nid, 1f, 1f, 1, 0, 1f);
                        final int fc = cid;
                        handler.postDelayed(() -> { try { pool.play(fc, 1f, 1f, 1, 0, 1f); } catch (Exception ignored) {} }, NAME_MS[ni]);
                    } else pool.play(cid, 1f, 1f, 1, 0, 1f);
                } catch (Exception ignored) {}
            }
            return;
        }
        if (ready && voiceOn) { try { tts.speak(shown, TextToSpeech.QUEUE_FLUSH, null, "ml" + now); } catch (Exception ignored) {} }
    }

    void update(float dt) { if (lineT > 0) lineT -= dt; }

    void shutdown() { try { if (pool != null) pool.release(); } catch (Exception ignored) {}
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception ignored) {} }
}
