package com.rafa.metalracing;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Som de derrapagem por tipo de veículo: asfalto, pesado e piso solto são gravações reais (domínio público, CC0, Freesound; créditos em
 * CREDITOS.md); fora de estrada, cavalo mecânico, rodas de aço, esteira e flutuante vêm delas e de síntese (arte/derrapagens.py).
 * O tom segue o tamanho do pneu e o peso do carro. Cada som entra e sai em fade; quando o piso muda, um sai enquanto o outro entra.
 * O jogo só calcula volumes e tom; quem fala com o SoundPool é a fila de áudio (Som).
 */
final class SkidSound {
    private static final float MAXV = 0.38f, FADE_IN = 0.22f, FADE_OUT = 0.40f;   // segundos
    static final int ASPHALT = 0, HEAVY = 1, LOOSE = 2, OFFROAD = 3, TRUCK = 4, STEEL = 5, TRACK = 6, AIR = 7;
    private static final String[] NAMES = {"sfx_skid_asphalt", "sfx_skid_heavy", "sfx_skid_loose", "sfx_skid_offroad", "sfx_skid_truck", "sfx_skid_steel", "sfx_skid_track", "sfx_skid_air"};
    private static final float[] LEVEL = {1f, 1f, .8f, 1f, 1.1f, .85f, 1f, .7f};
    /** Raio do pneu maior de cada veículo (m), na ordem de Catalog.CHASSIS, tirado dos modelos. */
    private static final float[] RADIUS = {.50f, .56f, .39f, .38f, .60f, .42f, .47f, .72f, .38f, .60f, .45f, .36f, .36f, .37f, .36f, .36f, .37f, .37f, .56f, .60f, .56f, .44f, .50f, .74f, .60f, .47f, .90f, .66f, .70f, .45f, .35f};

    /** Qual som o veículo faz; loose = lama, gelo ou óleo. */
    static int kindOf(int chassis, boolean loose) {
        Catalog.Chassis c = Catalog.CHASSIS[chassis];
        if (c.hover) return AIR;
        if (loose) return LOOSE;
        switch (c.shape) {
            case Catalog.SH_LOCO: return STEEL;
            case Catalog.SH_HALFTRACK: return TRACK;
            case Catalog.SH_TRACTOR: return TRUCK;
            case Catalog.SH_TRUCK: case Catalog.SH_APC: case Catalog.SH_TATRA: return HEAVY;
            case Catalog.SH_PICKUP: case Catalog.SH_SUV: case Catalog.SH_DRILL: return OFFROAD;
            default: return (c.fx & (Catalog.FX_BIGTIRE | Catalog.FX_LIFT)) != 0 ? OFFROAD : ASPHALT;
        }
    }

    /** Tom (velocidade de toque): pneu pequeno e carro leve soam mais agudos. */
    static float pitchOf(int chassis, int kind) {
        float r = chassis < RADIUS.length ? RADIUS[chassis] : .4f, m = Catalog.CHASSIS[chassis].mass, p;
        if (kind == STEEL || kind == TRACK || kind == TRUCK || kind == AIR) return 1f;
        if (kind == HEAVY) p = (float) Math.pow(.64f / r, .5);
        else if (kind == OFFROAD) p = (float) (Math.pow(.56f / r, .45) * Math.pow(1900f / m, .15));
        else p = (float) (Math.pow(.40f / r, .45) * Math.pow(1300f / m, .18));
        return Math.max(.8f, Math.min(1.2f, p));
    }

    private volatile ClipLoader clips;
    private final float[] env = new float[NAMES.length];                      // thread do jogo
    private boolean sounding;
    private static final class Want { final float[] v = new float[NAMES.length]; float rate = 1f; }
    private volatile Want want = new Want();                                  // o que o jogo pede
    private final AtomicBoolean queued = new AtomicBoolean();
    private SoundPool pool; private final int[] stream = new int[NAMES.length];   // fila de áudio

    /** Carrega os sons e depois executa "then". */
    void load(Context ctx, Runnable then) {
        final Context app = ctx.getApplicationContext();
        Som.post(() -> {
            try {
                pool = new SoundPool.Builder().setMaxStreams(NAMES.length).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
                clips = new ClipLoader(pool, app, NAMES, then); clips.start();
            } catch (RuntimeException e) { pool = null; clips = null; then.run(); }
        });
    }

    /** slip = derrapagem lateral (m/s) do carro do jogador; speed em m/s; race = corrida em andamento; kind e pitch: kindOf e pitchOf. */
    void update(float dt, float slip, float speed, boolean race, float sfxVolume, int kind, float pitch) {
        if (clips == null) return;
        float target = race && speed > 9f ? Math.max(0f, Math.min(1f, (slip - 3f) / 9f)) : 0f;
        Want w = new Want(); boolean any = false;
        for (int k = 0; k < env.length; k++) {
            float t = k == kind ? target : 0f;
            env[k] = t > env[k] ? Math.min(t, env[k] + dt / FADE_IN) : Math.max(t, env[k] - dt / FADE_OUT);   // rampa: nunca começa nem para de repente
            float e = env[k]; w.v[k] = e * e * (3f - 2f * e) * MAXV * LEVEL[k] * sfxVolume;                   // curva suave nas duas pontas
            any |= w.v[k] > 0f;
        }
        if (!any && !sounding) return;
        w.rate = pitch * (0.97f + Math.min(0.06f, Math.max(0f, slip - 4f) / 100f));   // só um leve aperto com a derrapagem
        sounding = any; post(w);
    }
    private void post(Want w) { want = w; if (queued.compareAndSet(false, true)) Som.post(this::apply); }
    private void apply() {
        queued.set(false); ClipLoader cl = clips; if (pool == null || cl == null) return;
        Want w = want;
        for (int k = 0; k < stream.length; k++) {
            float v = w.v[k]; int id = cl.get(k);
            if (stream[k] != 0 && (v <= 0f || id == 0)) { pool.stop(stream[k]); stream[k] = 0; }
            if (v > 0f && id != 0) {
                if (stream[k] == 0) stream[k] = pool.play(id, v, v, 1, -1, w.rate);
                else { pool.setVolume(stream[k], v, v); pool.setRate(stream[k], w.rate); }
            }
        }
    }

    /** Silêncio imediato (o aplicativo saiu da frente). */
    void stop() { java.util.Arrays.fill(env, 0f); sounding = false; post(new Want()); }
    void release() { ClipLoader c = clips; if (c != null) c.stop = true; clips = null; Som.post(() -> { if (pool != null) pool.release(); pool = null; java.util.Arrays.fill(stream, 0); }); }
}
