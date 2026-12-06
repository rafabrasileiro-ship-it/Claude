package com.rafa.metalracing;

import android.content.Context;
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

    Announcer(Context ctx) {
        try {
            tts = new TextToSpeech(ctx.getApplicationContext(), st -> {
                if (st == TextToSpeech.SUCCESS) {
                    int r = tts.setLanguage(Locale.US);
                    ready = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
                    tts.setPitch(0.6f); tts.setSpeechRate(1.12f);
                }
            });
        } catch (Exception ignored) {}
    }

    void say(int prio, String text) {
        long now = System.currentTimeMillis();
        if (now - lastSpoken < 900 && prio < 6) return; // cooldown
        if (now < lastEnd && prio <= curPrio) return;    // prioridade
        line = text; lineT = 3.2f;
        lastSpoken = now; curPrio = prio; lastEnd = now + 1800 + text.length() * 45L;
        if (ready && voiceOn) { try { tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ml" + now); } catch (Exception ignored) {} }
    }

    void update(float dt) { if (lineT > 0) lineT -= dt; }

    void shutdown() { try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception ignored) {} }
}
