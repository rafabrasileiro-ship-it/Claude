package com.rafa.metalracing;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

/** Carrega e desenha a carta de um piloto (res/drawable-nodpi/pilot_*.webp). */
final class PilotArt {
    private final Bitmap[] bmp = new Bitmap[Pilots.ALL.length];
    private final boolean[] tried = new boolean[Pilots.ALL.length];
    private final Paint p = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Context ctx;
    PilotArt(Context c) { ctx = c; }

    /** Desenha a carta em dst; false se a imagem não existir. */
    boolean draw(Canvas c, int pilot, RectF dst) {
        if (pilot < 0 || pilot >= bmp.length) return false;
        if (!tried[pilot]) {
            tried[pilot] = true;
            try {
                int id = ctx.getResources().getIdentifier("pilot_" + Pilots.ALL[pilot].key, "drawable", ctx.getPackageName());
                if (id != 0) bmp[pilot] = BitmapFactory.decodeResource(ctx.getResources(), id);
            } catch (Exception ignored) {}
        }
        if (bmp[pilot] == null) return false;
        c.drawBitmap(bmp[pilot], null, dst, p);
        return true;
    }
}
