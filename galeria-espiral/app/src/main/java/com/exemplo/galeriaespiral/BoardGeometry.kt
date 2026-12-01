package com.exemplo.galeriaespiral

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.ln

// ==========================================
// GEOMETRIA DO TABULEIRO (cartas em pé)
//
// As fotos ficam em fileiras de 3, como cartas em pé sobre um tabuleiro inclinado para trás: a fileira
// de baixo é a mais perto (maior e mais clara); as de cima ficam menores, mais juntas e vão sumindo
// no escuro, como na entrada da Galeria do Galaxy S3 (Jelly Bean). As colunas convergem para o fundo.
//
// Cada foto é um quadrilátero (um "HelixTile" de 1 fatia): o mesmo molde das fotos da espiral, então o
// desenho (faixa de triângulos com textura) e o teste de toque são os mesmos.
//
// Tudo é matemática pura, em "dp de projeto" (palco 390 x 644), convertida para pixels com `unit`.
// ==========================================

internal class BoardSpec(
    val columns: Int = 3,
    val minSlots: Int = 6,         // fileiras acima da de baixo, no mínimo (a de cima é a "0"): 7 fileiras à vista
    val maxSlots: Int = 12,        // ...e no máximo (telas altas mostram mais fileiras)
    val topMargin: Float = 0.08f,  // espaço livre no topo, como fração da altura (o texto de ajuda fica ali)
    val nearFadeRows: Float = 0.9f, // fileiras que levam para aparecer, vindo de baixo
    val falloff: Float = 0.12f,    // quanto cada fileira encolhe ao se afastar (0 = sem perspectiva)
    val cardWidth: Float = 112f,   // largura do cartão na fileira de baixo
    val colPitch: Float = 126f,    // distância entre colunas na fileira de baixo
    val rowPitch: Float = 102f,    // distância entre fileiras na fileira de baixo
    val cardRows: Float = 0.78f,   // altura do cartão, em fileiras (o resto é vão)
    val nearBaseY: Float = 0.90f,  // base da fileira de baixo, como fração da altura da tela
    val fogFloor: Float = 0.45f,   // brilho da fileira mais longe que aparece inteira (1 = sem neblina)
    val fadeRows: Float = 1.6f,    // fileiras que levam para apagar de vez ao sair pelo topo
    val dragDpPerRow: Float = 80f  // quanto o dedo anda na vertical para rolar uma fileira
) {
    /** Proporção largura/altura do cartão na fileira de baixo (o recorte da foto usa isso). */
    val cardAspect: Float
        get() = cardWidth / (rowPitch / falloff.coerceAtLeast(1e-4f) * ln((1f + falloff * cardRows) / 1f))

    /** Altura (px) da base de uma fileira que está [tau] fileiras além da de baixo. */
    fun yAt(tau: Float, heightPx: Float, unit: Float): Float {
        val reach = if (falloff < 1e-4f) rowPitch * tau else rowPitch / falloff * ln(1f + falloff * tau)
        return heightPx * nearBaseY - reach * unit
    }

    /**
     * Quantas fileiras ficam acima da de baixo nesta tela: as que couberem até o topo (de [minSlots] a
     * [maxSlots]). Numa tela de 390 x 644 dp são 6 (7 fileiras); numa mais alta, mais.
     */
    fun slotsFor(heightPx: Float, unit: Float): Int {
        var n = minSlots
        while (n < maxSlots && yAt(n + 1 + cardRows, heightPx, unit) >= heightPx * topMargin) n++
        return n
    }
}

/** O tabuleiro padrão: 3 colunas, 7 fileiras à vista. */
internal val BoardDefault = BoardSpec()

internal fun boardRows(itemCount: Int, spec: BoardSpec = BoardDefault) =
    (itemCount + spec.columns - 1) / spec.columns

/**
 * Faixa de valores de rolagem (em fileiras; é a fileira que está no topo). [slots] é o número de fileiras
 * acima da de baixo ([BoardSpec.slotsFor]). Com poucas fotos o conjunto fica encostado embaixo, com a
 * última fileira na posição de baixo, e não rola.
 */
internal fun boardRange(itemCount: Int, slots: Int, spec: BoardSpec = BoardDefault): ClosedFloatingPointRange<Float> {
    val last = (boardRows(itemCount, spec) - 1 - slots).toFloat()
    return if (last >= 0f) 0f..last else last..last
}

/**
 * Projeta as fotos do tabuleiro. [position] é a fileira (fracionária enquanto rola) que está no topo.
 * Devolve só as que aparecem na tela, da mais longe para a mais perto (ordem de desenho).
 * Em cada [HelixTile]: `index` é a posição da foto; `offset` é a fileira em relação ao topo
 * (0 = topo, [BoardSpec.slotsFor] = embaixo); `depth` maior = mais perto.
 */
internal fun boardTiles(
    spec: BoardSpec,
    position: Float,
    itemCount: Int,
    widthPx: Float,
    heightPx: Float,
    unit: Float
): List<HelixTile> {
    if (itemCount <= 0) return emptyList()
    val c = spec.falloff
    val rows = boardRows(itemCount, spec)
    val slots = spec.slotsFor(heightPx, unit).toFloat()
    val cx = widthPx / 2f
    val margin = 30f * unit
    val firstRow = floor(position - spec.fadeRows - 0.5f).toInt().coerceAtLeast(0)
    val lastRow = ceil(position + slots + 2.5f).toInt().coerceAtMost(rows - 1)

    // Distância em fileiras além da de baixo -> tamanho (1 na de baixo) e altura na tela.
    fun scaleAt(tau: Float) = 1f / (1f + c * tau)
    fun yAt(tau: Float) = spec.yAt(tau, heightPx, unit)

    val out = ArrayList<HelixTile>()
    for (row in firstRow..lastRow) {
        val d = row - position                       // 0 = topo; slots = embaixo
        val tau = slots - d                          // quanto além da fileira de baixo
        val tauTop = tau + spec.cardRows             // a borda de cima do cartão é mais longe
        if (1f + c * tau < 0.25f) continue           // quase em cima da câmera: fora
        val sBottom = scaleAt(tau)
        val sTop = scaleAt(tauTop)
        val yBottom = yAt(tau)
        val yTop = yAt(tauTop)
        if (yTop > heightPx + margin || yBottom < -margin) continue

        // Neblina: some com a distância, se apaga de vez ao sair pelo topo e surge do escuro vindo de baixo.
        val farness = (tau / slots).coerceIn(0f, 1f)
        val fog = 1f - (1f - spec.fogFloor) * farness
        val fadeFar = if (d < 0f) (1f + d / spec.fadeRows).coerceIn(0f, 1f) else 1f
        val fadeNear = if (d > slots) (1f - (d - slots) / spec.nearFadeRows).coerceIn(0f, 1f) else 1f
        val brightness = fog * fadeFar * fadeNear
        if (brightness <= 0.01f) continue

        for (col in 0 until spec.columns) {
            val index = row * spec.columns + col
            if (index >= itemCount) break
            val xCenter = (col - (spec.columns - 1) / 2f) * spec.colPitch
            val half = spec.cardWidth / 2f
            // Faixa de triângulos: topo da esquerda, base da esquerda, topo da direita, base da direita.
            val verts = floatArrayOf(
                cx + (xCenter - half) * sTop * unit, yTop,
                cx + (xCenter - half) * sBottom * unit, yBottom,
                cx + (xCenter + half) * sTop * unit, yTop,
                cx + (xCenter + half) * sBottom * unit, yBottom
            )
            out += HelixTile(
                index = index,
                verts = verts,
                shade = floatArrayOf(brightness, brightness),
                depth = -tau,
                facing = 1f,
                offset = d
            )
        }
    }
    out.sortBy { it.depth }
    return out
}
