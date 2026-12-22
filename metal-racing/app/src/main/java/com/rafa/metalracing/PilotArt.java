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
        Bitmap b = get(pilot); if (b == null) return false;
        c.drawBitmap(b, null, dst, p);
        return true;
    }

    /** Imagem da carta (carregada na primeira vez) ou nulo. */
    Bitmap get(int pilot) {
        if (pilot < 0 || pilot >= bmp.length) return null;
        if (!tried[pilot]) {
            tried[pilot] = true;
            BitmapFactory.Options o = new BitmapFactory.Options(); o.inScaled = false; o.inPreferredConfig = Bitmap.Config.ARGB_8888;
            String key = Pilots.ALL[pilot].key;
            try (java.io.InputStream in = ctx.getAssets().open("pilots/pilot_" + key + ".webp")) {   // 1ª tentativa: assets (não depende de resolução de recursos)
                bmp[pilot] = BitmapFactory.decodeStream(in, null, o);
            } catch (Throwable ignored) {}
            if (bmp[pilot] == null) {
                try {
                    int id = ctx.getResources().getIdentifier("pilot_" + key, "drawable", ctx.getPackageName());
                    if (id != 0) bmp[pilot] = BitmapFactory.decodeResource(ctx.getResources(), id, o);
                } catch (Throwable t) { android.util.Log.w("MetalRacing", "carta do piloto " + key + ": " + t); }
            }
            if (bmp[pilot] == null) android.util.Log.w("MetalRacing", "carta do piloto " + key + " não carregou");
        }
        return bmp[pilot];
    }
}
