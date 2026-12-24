package com.exemplo.galeriaespiral

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

// ==========================================
// GEOMETRIA DO GLOBO
//
// As fotos são pedaços curvos da superfície de uma esfera, em colunas (longitude) e fileiras (latitude). O item
// i fica na coluna i / fileiras e na fileira i % fileiras: a primeira coluna (as fotos mais recentes) começa de
// frente. Com muitas fotos a volta tem mais colunas do que cabem na esfera: girando, novas colunas entram por
// trás (onde quase não se vê) e todas as fotos aparecem. Tudo aqui é matemática pura, em "dp de projeto".
// ==========================================

internal const val GLOBE_SUBDIVISIONS = 5       // cada foto é uma malha de 5 x 5 quadros (curva lisa)

internal class GlobeSpec(
    val radius: Float = 168f,
    val minAround: Int = 6,                     // colunas em uma volta: no mínimo...
    val maxAround: Int = 14,                    // ...e no máximo
    val maxRows: Int = 6,
    val latSpanDeg: Float = 58f,                // as fileiras vão de -58° a +58°
    val fill: Float = 0.91f,                    // fração da célula ocupada pela foto (o resto é vão)
    val cameraRadii: Float = 3.4f,
    val anchorY: Float = 0.46f,                 // centro da esfera no palco (fração da altura)
    val backBrightness: Float = 0.16f           // as de trás, vistas através do globo
)

internal val GlobeDefault = GlobeSpec()

/** Como as fotos se distribuem: fileiras, colunas existentes e colunas em uma volta da esfera. */
internal class GlobeLayout(val items: Int, val rows: Int, val columns: Int, val around: Int) {
    /** Período da numeração das colunas: com poucas fotos, a volta tem um vão atrás. */
    val period: Int = maxOf(columns, around)
    val stepRad: Float = 2f * PI.toFloat() / around
}

internal fun globeLayout(items: Int, spec: GlobeSpec = GlobeDefault): GlobeLayout {
    if (items <= 0) return GlobeLayout(0, 1, 0, spec.minAround)
    // Poucas fotos: menos fileiras, para a volta ficar completa (uma coluna vazia na frente deixa ver o avesso).
    val rows = sqrt(items / 2.4f).roundToInt().coerceIn(1, spec.maxRows)
        .coerceAtMost(maxOf(1, items / spec.minAround))
    val columns = (items + rows - 1) / rows
    val around = columns.coerceIn(spec.minAround, spec.maxAround)
    return GlobeLayout(items, rows, columns, around)
}

/** Índice da foto na coluna visível [slot] (número qualquer, dá a volta) e fileira [row]; -1 se vazio. */
internal fun globeIndex(layout: GlobeLayout, slot: Int, row: Int): Int {
    if (layout.items == 0) return -1
    val column = Math.floorMod(slot, layout.period)
    if (column >= layout.columns) return -1
    val index = column * layout.rows + row
    return if (index < layout.items) index else -1
}

/** A foto em foco: de frente, na fileira do meio (ou na última da coluna, se ela for incompleta). */
internal fun globeFocusIndex(layout: GlobeLayout, spin: Float): Int {
    if (layout.items == 0) return 0
    var column = Math.floorMod(spin.roundToInt(), layout.period)
    if (column >= layout.columns) column = if (column - layout.columns < layout.period - column) layout.columns - 1 else 0
    val row = (layout.rows - 1) / 2
    return minOf(column * layout.rows + row, layout.items - 1)
}

/** O menor giro (em colunas) que deixa a coluna da foto [index] de frente, partindo de [spin]. */
internal fun globeSpinFor(layout: GlobeLayout, index: Int, spin: Float): Float {
    val column = index / layout.rows
    val period = layout.period.toFloat()
    val turns = ((spin - column) / period).roundToInt()
    return column + turns * period
}

/** Uma foto do globo já projetada: malha (N+1)x(N+1) de vértices, da esquerda para a direita, de cima para baixo. */
internal class GlobeTile(
    val index: Int,
    val verts: FloatArray,
    val shade: Float,
    val depth: Float,            // z do centro depois da inclinação: maior = mais perto
    val front: Boolean,          // voltada para a câmera (só estas respondem ao toque)
    val aspect: Float            // largura/altura na superfície: o recorte usa isso
) {
    private val side = GLOBE_SUBDIVISIONS + 1

    fun x(a: Int, b: Int) = verts[(b * side + a) * 2]
    fun y(a: Int, b: Int) = verts[(b * side + a) * 2 + 1]

    // Centro da foto: média dos quatro vértices do meio (há um número par deles em cada direção).
    val centerX: Float get() = middle(0)
    val centerY: Float get() = middle(1)

    private fun middle(axis: Int): Float {
        val a = GLOBE_SUBDIVISIONS / 2
        val b = (GLOBE_SUBDIVISIONS + 1) / 2
        var sum = 0f
        for (i in intArrayOf(a, b)) for (j in intArrayOf(a, b)) sum += verts[(j * side + i) * 2 + axis]
        return sum / 4f
    }

    // Meio da foto COMO APARECE na tela (entre as bordas opostas). Perto dos polos é diferente do centro na
    // superfície, que na perspectiva fica quase encostado numa das bordas: os símbolos vão neste ponto.
    val visualX: Float get() = betweenEdges(0)
    val visualY: Float get() = betweenEdges(1)

    private fun betweenEdges(axis: Int): Float {
        val n = GLOBE_SUBDIVISIONS
        var sum = 0f
        for (i in intArrayOf(n / 2, (n + 1) / 2)) {
            sum += verts[i * 2 + axis] + verts[(n * side + i) * 2 + axis]              // em cima e embaixo
            sum += verts[i * side * 2 + axis] + verts[(i * side + n) * 2 + axis]       // esquerda e direita
        }
        return sum / 8f
    }

    /** Contorno da foto (borda de cima, direita, baixo e esquerda), para toques. */
    fun outline(): FloatArray {
        val n = GLOBE_SUBDIVISIONS
        val out = FloatArray(8 * n)
        var k = 0
        fun add(a: Int, b: Int) { out[k++] = x(a, b); out[k++] = y(a, b) }
        for (a in 0 until n) add(a, 0)
        for (b in 0 until n) add(n, b)
        for (a in n downTo 1) add(a, n)
        for (b in n downTo 1) add(0, b)
        return out
    }

    fun contains(px: Float, py: Float): Boolean {
        val o = outline()
        val count = o.size / 2
        var inside = false
        var j = count - 1
        for (i in 0 until count) {
            val xi = o[2 * i]
            val yi = o[2 * i + 1]
            val xj = o[2 * j]
            val yj = o[2 * j + 1]
            if ((yi > py) != (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside
            j = i
        }
        return inside
    }
}

/**
 * Projeta o globo. [spin] é a coluna de frente (fracionária enquanto gira) e [tilt] a inclinação em radianos
 * (positiva = olhando de cima). Devolve da mais longe para a mais perto (ordem de desenho).
 */
internal fun globeTiles(
    spec: GlobeSpec,
    layout: GlobeLayout,
    spin: Float,
    tilt: Float,
    widthPx: Float,
    heightPx: Float,
    unit: Float
): List<GlobeTile> {
    if (layout.items == 0) return emptyList()
    val n = GLOBE_SUBDIVISIONS
    val step = layout.stepRad
    val latSpan = spec.latSpanDeg * PI.toFloat() / 180f
    // Altura angular de cada fileira: nunca muito mais alta que a largura (senão as poucas fileiras esticam).
    val rowStep = if (layout.rows > 1) minOf(2f * latSpan / (layout.rows - 1), step * 1.15f) else step
    val radius = spec.radius
    val camera = spec.cameraRadii * radius
    val horizon = radius * radius / camera        // z acima disto: face voltada para a câmera
    val sinT = sin(tilt)
    val cosT = cos(tilt)
    val cx = widthPx / 2f
    val cy = heightPx * spec.anchorY

    val first = floor(spin - layout.around / 2f).toInt()
    val out = ArrayList<GlobeTile>()
    for (slot in first..first + layout.around) {
        val theta = (slot - spin) * step
        // Só meia volta para cada lado: a coluna exatamente atrás aparece uma vez só.
        if (theta <= -PI.toFloat() || theta > PI.toFloat()) continue
        for (row in 0 until layout.rows) {
            val index = globeIndex(layout, slot, row)
            if (index < 0) continue
            val phi = (row - (layout.rows - 1) / 2f) * rowStep           // positivo = para baixo
            val w = step * spec.fill
            val h = rowStep * spec.fill
            val verts = FloatArray(2 * (n + 1) * (n + 1))
            var behindCamera = false
            for (b in 0..n) {
                val p = phi + (b / n.toFloat() - 0.5f) * h
                for (a in 0..n) {
                    val t = theta + (a / n.toFloat() - 0.5f) * w
                    val x = radius * cos(p) * sin(t)
                    val y = radius * sin(p)
                    val z = radius * cos(p) * cos(t)
                    val yCam = y * cosT + z * sinT
                    val zCam = z * cosT - y * sinT
                    val gap = camera - zCam
                    if (gap < 8f) { behindCamera = true }
                    val persp = camera / maxOf(gap, 8f)
                    val v = (b * (n + 1) + a) * 2
                    verts[v] = cx + x * persp * unit
                    verts[v + 1] = cy + yCam * persp * unit
                }
            }
            if (behindCamera) continue
            val centerZ = radius * cos(phi) * cos(theta)
            val depth = centerZ * cosT - radius * sin(phi) * sinT
            val facing = (depth / radius).coerceIn(-1f, 1f)
            val front = depth > horizon
            // Atrás: fraquinho, sumindo de vez no ponto mais distante (onde colunas novas entram).
            val shade = if (front) {
                (0.42f + 0.58f * ((depth - horizon) / (radius - horizon)).coerceIn(0f, 1f))
            } else {
                spec.backBrightness * (1f + facing).coerceIn(0f, 1f)
            }
            // A foto mais estreita perto dos polos: o recorte acompanha, sem esticar.
            val aspect = (cos(phi) * w / h).coerceAtLeast(0.35f)
            out.add(GlobeTile(index, verts, shade, depth, front, aspect))
        }
    }
    out.sortBy { it.depth }
    return out
}

/** A foto de frente mais próxima sob o ponto; com [slop], vale um vizinho dentro desse raio. */
internal fun List<GlobeTile>.globeHit(px: Float, py: Float, slop: Float = 0f): GlobeTile? {
    for (k in lastIndex downTo 0) if (this[k].front && this[k].contains(px, py)) return this[k]
    if (slop <= 0f) return null
    val d = slop
    val dd = slop * 0.7071f
    val probes = floatArrayOf(d, 0f, -d, 0f, 0f, d, 0f, -d, dd, dd, -dd, dd, dd, -dd, -dd, -dd)
    for (k in lastIndex downTo 0) {
        if (!this[k].front) continue
        for (j in probes.indices step 2) if (this[k].contains(px + probes[j], py + probes[j + 1])) return this[k]
    }
    return null
}
