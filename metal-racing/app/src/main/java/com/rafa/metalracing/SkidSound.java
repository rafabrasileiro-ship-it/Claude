package com.rafa.metalracing;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;

/**
 * Som de derrapagem (laço de pneu cantando, "Car tire squeal skid loop" de audible-edge / Tom Haigh, CC-BY 3.0, via OpenGameArt).
 * É só mais um som: volume baixo (no máximo MAXV), sobe e desce suavemente com a derrapagem do carro do jogador e respeita o volume de efeitos.
 */
final class SkidSound {
    private static final float MAXV = 0.28f;
    private SoundPool pool;
    private int sid, stream;
    private boolean loaded;
    private float vol, sfxVol = 1f;

    SkidSound(Context ctx) {
        try {
            pool = new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
            int id = ctx.getResources().getIdentifier("sfx_skid_loop", "raw", ctx.getPackageName());
            if (id != 0) { sid = pool.load(ctx, id, 1); pool.setOnLoadCompleteListener((p, s, st) -> loaded = st == 0); }
        } catch (Exception e) { pool = null; }
    }

    /** slip = derrapagem lateral (m/s) do carro do jogador; speed em m/s; on = corrida em andamento. */
    void update(float dt, float slip, float speed, boolean on, float sfxVolume) {
        if (pool == null || !loaded) return;
        sfxVol = sfxVolume;
        float target = on && speed > 9f ? Math.max(0f, Math.min(1f, (slip - 3f) / 9f)) : 0f;
        vol += (target - vol) * Math.min(1f, dt * (target > vol ? 14f : 7f));
        float v = vol * MAXV * sfxVol;
        try {
            if (v > 0.01f) {
                if (stream == 0) stream = pool.play(sid, v, v, 1, -1, 1f);
                else { pool.setVolume(stream, v, v); pool.setRate(stream, 0.9f + Math.min(0.35f, speed / 160f)); }
            } else if (stream != 0) { pool.stop(stream); stream = 0; }
        } catch (Exception ignored) {}
    }

    void stop() { try { if (pool != null && stream != 0) pool.stop(stream); } catch (Exception ignored) {} stream = 0; vol = 0f; }
    void release() { try { if (pool != null) pool.release(); } catch (Exception ignored) {} pool = null; }
}
