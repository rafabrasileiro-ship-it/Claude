package com.rafa.metalracing;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Som de derrapagem a partir de gravações reais de pneu (domínio público, CC0, Freesound; créditos em CREDITOS.md), recortadas,
 * filtradas e postas em laço: guincho de pneu no asfalto (carros leves), derrapagem grave e áspera (veículos pesados, diesel) e
 * derrapagem na terra (lama, gelo, óleo). O tom quase não muda com a velocidade (variar muito o tom fazia o som parecer motor/hélice).
 * É só mais um som: volume moderado, sobe e desce suavemente com a derrapagem do carro do jogador e respeita o volume de efeitos.
 * O jogo só calcula volume e tom; quem fala com o SoundPool é a fila de áudio (Som).
 */
final class SkidSound {
    private static final float MAXV = 0.38f;
    static final int ASPHALT = 0, HEAVY = 1, LOOSE = 2;
    private static final String[] NAMES = {"sfx_skid_asphalt", "sfx_skid_heavy", "sfx_skid_loose"};
    private volatile ClipLoader clips;
    private float vol;                                                       // thread do jogo
    private volatile float wantV, wantR = 1f; private volatile int wantK; private volatile boolean on;   // o que o jogo pede; on: há som tocando
    private final AtomicBoolean queued = new AtomicBoolean();
    private SoundPool pool; private int stream, curKind = -1;                // fila de áudio

    /** Carrega os três sons e depois executa "then". */
    void load(Context ctx, Runnable then) {
        final Context app = ctx.getApplicationContext();
        Som.post(() -> {
            try {
                pool = new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
                clips = new ClipLoader(pool, app, NAMES, then); clips.start();
            } catch (RuntimeException e) { pool = null; clips = null; then.run(); }
        });
    }

    /** slip = derrapagem lateral (m/s) do carro do jogador; speed em m/s; race = corrida em andamento; kind = ASPHALT, HEAVY ou LOOSE. */
    void update(float dt, float slip, float speed, boolean race, float sfxVolume, int kind) {
        if (clips == null) return;
        float target = race && speed > 9f ? Math.max(0f, Math.min(1f, (slip - 3f) / 9f)) : 0f;
        vol += (target - vol) * Math.min(1f, dt * (target > vol ? 14f : 7f));
        float v = vol * MAXV * sfxVolume * (kind == LOOSE ? 0.8f : 1f);
        if (v <= 0.01f) { if (on) want(0f, 1f, kind); return; }
        want(v, 0.97f + Math.min(0.06f, Math.max(0f, slip - 4f) / 100f), kind);   // só um leve aperto com a derrapagem
    }
    private void want(float v, float r, int kind) { wantV = v; wantR = r; wantK = kind; if (queued.compareAndSet(false, true)) Som.post(this::apply); }
    private void apply() {
        queued.set(false); ClipLoader cl = clips; if (pool == null || cl == null) return;
        float v = wantV, r = wantR; int kind = wantK, id = cl.get(kind);
        if (stream != 0 && (v <= 0f || kind != curKind || id == 0)) { pool.stop(stream); stream = 0; }
        if (v > 0f && id != 0) {
            if (stream == 0) { stream = pool.play(id, v, v, 1, -1, 1f); curKind = kind; }
            else { pool.setVolume(stream, v, v); pool.setRate(stream, r); }
        }
        on = stream != 0;
    }

    void stop() { vol = 0f; want(0f, 1f, wantK); }
    void release() { ClipLoader c = clips; if (c != null) c.stop = true; clips = null; Som.post(() -> { if (pool != null) pool.release(); pool = null; stream = 0; on = false; }); }
}
