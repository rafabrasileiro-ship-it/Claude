package com.vivacril.testedecor.segmentation

/** Toque para escolher UMA parede: componente conexo da máscara que contém o ponto tocado. */
object WallRegionSelector {
    /**
     * @param mask máscara 0..1 (size x size). @param nx,ny ponto tocado normalizado (0..1, y para baixo).
     * @return seleção (1 = pertence à parede tocada) ou null se não há parede perto do toque.
     */
    fun select(mask: FloatArray, size: Int, nx: Float, ny: Float, threshold: Float = 0.15f, searchRadius: Int = 24): BooleanArray? {
        val sx = (nx * size).toInt().coerceIn(0, size - 1)
        val sy = (ny * size).toInt().coerceIn(0, size - 1)
        val seed = nearestWall(mask, size, sx, sy, threshold, searchRadius) ?: return null
        val sel = BooleanArray(size * size)
        val stack = IntArray(size * size)
        var sp = 0
        stack[sp++] = seed; sel[seed] = true
        while (sp > 0) {
            val p = stack[--sp]
            val x = p % size; val y = p / size
            if (x > 0) sp = push(mask, sel, stack, sp, p - 1, threshold)
            if (x < size - 1) sp = push(mask, sel, stack, sp, p + 1, threshold)
            if (y > 0) sp = push(mask, sel, stack, sp, p - size, threshold)
            if (y < size - 1) sp = push(mask, sel, stack, sp, p + size, threshold)
        }
        return sel
    }

    private fun push(mask: FloatArray, sel: BooleanArray, stack: IntArray, sp: Int, idx: Int, thr: Float): Int {
        if (sel[idx] || mask[idx] < thr) return sp
        sel[idx] = true; stack[sp] = idx
        return sp + 1
    }

    private fun nearestWall(mask: FloatArray, size: Int, x: Int, y: Int, thr: Float, r: Int): Int? {
        if (mask[y * size + x] >= thr) return y * size + x
        var best = -1; var bestD = Int.MAX_VALUE
        for (yy in maxOf(0, y - r)..minOf(size - 1, y + r)) for (xx in maxOf(0, x - r)..minOf(size - 1, x + r)) {
            if (mask[yy * size + xx] >= thr) {
                val d = (xx - x) * (xx - x) + (yy - y) * (yy - y)
                if (d < bestD && d <= r * r) { bestD = d; best = yy * size + xx }
            }
        }
        return if (best >= 0) best else null
    }
}
