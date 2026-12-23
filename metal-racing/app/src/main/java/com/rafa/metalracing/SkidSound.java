package com.rafa.metalracing;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;

/**
 * Som de derrapagem a partir de gravações reais de pneu (domínio público, CC0, Freesound; créditos em CREDITOS.md), recortadas,
 * filtradas e postas em laço: guincho de pneu no asfalto (carros leves), derrapagem grave e áspera (veículos pesados, diesel) e
 * derrapagem na terra (lama, gelo, óleo). O tom quase não muda com a velocidade (variar muito o tom fazia o som parecer motor/hélice).
 * É só mais um som: volume moderado, sobe e desce suavemente com a derrapagem do carro do jogador e respeita o volume de efeitos.
 */
final class SkidSound {
    private static final float MAXV = 0.38f;
    static final int ASPHALT = 0, HEAVY = 1, LOOSE = 2;
    private static final String[] NAMES = {"sfx_skid_asphalt", "sfx_skid_heavy", "sfx_skid_loose"};
    private SoundPool pool;
    private volatile ClipLoader clips;
    private int stream, curKind = -1;
    private float vol, sfxVol = 1f;

    /** Carrega os três sons e depois executa "then". */
    void load(Context ctx, Runnable then) {
        try {
            pool = new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
            clips = new ClipLoader(pool, ctx.getApplicationContext(), NAMES, then); clips.start();
        } catch (Exception e) { pool = null; clips = null; then.run(); }
    }

    /** slip = derrapagem lateral (m/s) do carro do jogador; speed em m/s; on = corrida em andamento; kind = ASPHALT, HEAVY ou LOOSE. */
    void update(float dt, float slip, float speed, boolean on, float sfxVolume, int kind) {
        ClipLoader cl = clips; int id = cl == null ? 0 : cl.get(kind); if (id == 0) return;
        sfxVol = sfxVolume;
        float target = on && speed > 9f ? Math.max(0f, Math.min(1f, (slip - 3f) / 9f)) : 0f;
        vol += (target - vol) * Math.min(1f, dt * (target > vol ? 14f : 7f));
        float v = vol * MAXV * sfxVol * (kind == LOOSE ? 0.8f : 1f);
        try {
            if (stream != 0 && kind != curKind) { pool.stop(stream); stream = 0; }
            if (v > 0.01f) {
                if (stream == 0) { stream = pool.play(id, v, v, 1, -1, 1f); curKind = kind; }
                else { pool.setVolume(stream, v, v); pool.setRate(stream, 0.97f + Math.min(0.06f, Math.max(0f, slip - 4f) / 100f)); }   // só um leve aperto com a derrapagem
            } else if (stream != 0) { pool.stop(stream); stream = 0; }
        } catch (Exception ignored) {}
    }

    void stop() { try { if (pool != null && stream != 0) pool.stop(stream); } catch (Exception ignored) {} stream = 0; vol = 0f; }
    void release() { if (clips != null) clips.stop = true; clips = null; try { if (pool != null) pool.release(); } catch (Exception ignored) {} pool = null; }
}
