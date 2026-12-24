package com.rafa.metalracing;

import android.content.Context;
import android.media.SoundPool;

/** Carrega sons curtos (res/raw) um de cada vez, na fila de áudio: o próximo só começa quando o anterior termina, para não sobrecarregar o decodificador do aparelho. */
final class ClipLoader implements SoundPool.OnLoadCompleteListener {
    private final SoundPool pool; private final Context ctx; private final String[] names; private final int[] id; private final boolean[] ok; private final Runnable then; private int i = -1;
    private volatile int loaded;   // publica id e ok para a thread do jogo
    volatile boolean stop;

    ClipLoader(SoundPool pool, Context ctx, String[] names, Runnable then) {
        this.pool = pool; this.ctx = ctx; this.names = names; this.then = then; id = new int[names.length]; ok = new boolean[names.length];
    }
    void start() { pool.setOnLoadCompleteListener(this); next(); }
    /** Som pronto para tocar (0 = ainda não carregou ou não existe). */
    int get(int k) { return loaded > 0 && k >= 0 && k < id.length && ok[k] ? id[k] : 0; }

    private void next() {
        while (!stop && ++i < names.length) {
            int r = ctx.getResources().getIdentifier(names[i], "raw", ctx.getPackageName());
            if (r != 0 && (id[i] = pool.load(ctx, r, 1)) != 0) return;
        }
        if (!stop && then != null) then.run();
    }
    @Override public void onLoadComplete(SoundPool p, int s, int status) { if (!stop && i < names.length && id[i] == s) { ok[i] = status == 0; loaded++; next(); } }
}
