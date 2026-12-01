package com.exemplo.galeriaespiral

import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.sin

// ==========================================
// GEOMETRIA DA ESPIRAL CURVA (estilo TouchWiz)
//
// As fotos formam uma faixa em hélice enrolada num cilindro, como o rótulo de uma garrafa:
// cada foto é um pedaço curvo da superfície, não um cartão plano. A câmera olha o cilindro
// de lado (tornado) ou de cima (por cima). Quem está na face de trás é visto "por dentro":
// a foto aparece espelhada na horizontal e mais escura, como no TouchWiz do Jelly Bean.
//
// Tudo aqui é matemática pura (sem Compose), medida em "dp de projeto" (palco 390 x 644)
// e convertida para pixels com `unit`.
// ==========================================

internal const val HELIX_COLUMNS = 14   // fatias verticais por foto; mais fatias = curva mais lisa

internal class HelixSpec(
    val perTurn: Float,        // fotos por volta completa
    val radius: Float,         // raio do cilindro na borda
    val decay: Float,          // fator do raio a cada foto (1 = cilindro reto; < 1 = funil)
    val rise: Float,           // quanto o eixo avança a cada foto (para baixo, no raio da borda)
    val tileHeight: Float,     // altura da foto
    val tileSpan: Float,       // fração do passo angular ocupada pela foto (o resto é vão)
    val elevationDeg: Float,   // altura da câmera: 0 = de lado, 90 = de cima
    val cameraRadii: Float,    // distância da câmera, em raios
    val anchorY: Float,        // posição vertical do eixo no palco (fração da altura)
    val tMin: Float,           // faixa de fotos desenhada, em relação à foto em foco
    val tMax: Float,
    val dragDpPerItemY: Float, // quanto o dedo anda na vertical para avançar uma foto
    val dragDpPerItemX: Float  // idem na horizontal (a foto da frente acompanha o dedo)
) {
    /** Proporção largura/altura de cada foto sobre a superfície (o recorte usa isso). */
    val tileAspect: Float get() = tileSpan * (2f * PI.toFloat() / perTurn) * radius / tileHeight
}

/** "Espiral tornado": cilindro visto de lado, as fotos sobem enroladas como um rótulo. */
internal val HelixTornado = HelixSpec(
    // Passo da hélice (8 x 24,5 = 196) ~2x a altura da foto: as de trás (meia volta adiante) caem
    // exatamente no vão entre duas voltas da frente e aparecem inteiras, espelhadas e mais escuras.
    perTurn = 8f, radius = 138f, decay = 1f, rise = 24.5f, tileHeight = 96f, tileSpan = 0.92f,
    elevationDeg = 16f, cameraRadii = 3.4f, anchorY = 0.22f, tMin = -12f, tMax = 24f,
    dragDpPerItemY = 60f, dragDpPerItemX = 105f
)

/** "Espiral por cima": a mesma faixa enrolada num funil visto de cima; as fotos mergulham no centro. */
internal val HelixTop = HelixSpec(
    perTurn = 10f, radius = 186f, decay = 0.96f, rise = 16f, tileHeight = 118f, tileSpan = 0.92f,
    elevationDeg = 50f, cameraRadii = 3.2f, anchorY = 0.45f, tMin = -3f, tMax = 24f,
    dragDpPerItemY = 60f, dragDpPerItemX = 105f
)

internal fun helixSpecFor(style: SpiralStyle): HelixSpec = if (style == SpiralStyle.TOP) HelixTop else HelixTornado

/**
 * Uma foto já projetada na tela. [verts] guarda x,y de cada vértice em faixa de triângulos:
 * topo da fatia 0, base da fatia 0, topo da fatia 1, base da fatia 1, e assim por diante.
 * A fatia c mostra a coluna c/[HELIX_COLUMNS] da imagem, da esquerda para a direita.
 */
internal class HelixTile(
    val index: Int,
    val verts: FloatArray,
    val shade: FloatArray,      // brilho 0..1 de cada fatia (as de costas e as de lado ficam mais escuras)
    val depth: Float,           // maior = mais perto da câmera
    val facing: Float,          // +1 de frente, 0 de lado, -1 de costas (espelhada)
    val offset: Float           // posição em relação à foto em foco (0 = em foco)
) {
    val columns: Int get() = shade.size

    val centerX: Float
    val centerY: Float

    init {
        var sx = 0f
        var sy = 0f
        val n = verts.size / 2
        for (i in 0 until n) { sx += verts[2 * i]; sy += verts[2 * i + 1] }
        centerX = sx / n
        centerY = sy / n
    }

    /** x do vértice [row] (0 = topo, 1 = base) da fatia [col]. */
    fun x(col: Int, row: Int) = verts[(2 * col + row) * 2]
    fun y(col: Int, row: Int) = verts[(2 * col + row) * 2 + 1]

    /** O ponto está dentro do contorno da foto? (contorno: borda de cima, depois a de baixo de volta) */
    fun contains(px: Float, py: Float): Boolean {
        val total = 2 * columns
        var inside = false
        var j = total - 1
        for (k in 0 until total) {
            val xi = outlineX(k)
            val yi = outlineY(k)
            val xj = outlineX(j)
            val yj = outlineY(j)
            if ((yi > py) != (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside
            j = k
        }
        return inside
    }

    // k-ésimo ponto do contorno: 0..columns-1 pela borda de cima, depois pela de baixo, de volta.
    private fun outlineX(k: Int) = if (k < columns) x(k, 0) else x(2 * columns - 1 - k, 1)
    private fun outlineY(k: Int) = if (k < columns) y(k, 0) else y(2 * columns - 1 - k, 1)
}

/**
 * Projeta as fotos da hélice. [position] é a foto em foco (fracionária enquanto rola);
 * [spin] gira o conjunto (radianos) e [bobPx] o sobe e desce de "flutuar".
 * Devolve só as que aparecem na tela, da mais longe para a mais perto (ordem de desenho).
 */
internal fun helixTiles(
    spec: HelixSpec,
    position: Float,
    itemCount: Int,
    widthPx: Float,
    heightPx: Float,
    unit: Float,
    spin: Float = 0f,
    bobPx: Float = 0f
): List<HelixTile> {
    if (itemCount <= 0) return emptyList()
    val slices = HELIX_COLUMNS
    val first = floor(position + spec.tMin).toInt().coerceAtLeast(0)
    val last = ceil(position + spec.tMax).toInt().coerceAtMost(itemCount - 1)
    val cx = widthPx / 2f
    val cy = heightPx * spec.anchorY + bobPx
    val elev = spec.elevationDeg * PI.toFloat() / 180f
    val sinE = sin(elev)
    val cosE = cos(elev)
    val cameraDist = spec.cameraRadii * spec.radius
    val lnDecay = if (spec.decay == 1f) 0f else ln(spec.decay)
    val turn = 2f * PI.toFloat() / spec.perTurn
    val margin = 40f * unit
    val out = ArrayList<HelixTile>()

    for (i in first..last) {
        val t = i - position
        val verts = FloatArray(4 * (slices + 1))
        val shade = FloatArray(slices + 1)
        var depthSum = 0f
        var behindCamera = false
        var minX = Float.MAX_VALUE
        var maxX = -Float.MAX_VALUE
        var minY = Float.MAX_VALUE
        var maxY = -Float.MAX_VALUE

        for (c in 0..slices) {
            val tau = t + (c / slices.toFloat() - 0.5f) * spec.tileSpan
            val theta = tau * turn + spin
            val scale = if (lnDecay == 0f) 1f else spec.decay.pow(tau)
            val r = spec.radius * scale
            val axis = if (lnDecay == 0f) spec.rise * tau else spec.rise * (scale - 1f) / lnDecay
            val sinT = sin(theta)
            val cosT = cos(theta)
            for (row in 0..1) {
                val y = axis + (row - 0.5f) * spec.tileHeight * scale
                val x3 = r * sinT
                val z3 = r * cosT
                // Câmera olhando de cima: o que está na frente desce na tela, o fundo sobe.
                val yCam = y * cosE + z3 * sinE
                val zCam = z3 * cosE - y * sinE
                val gap = cameraDist - zCam
                if (gap < 8f) { behindCamera = true; break }
                val persp = cameraDist / gap
                val sx = cx + x3 * persp * unit
                val sy = cy + yCam * persp * unit
                val v = (2 * c + row) * 2
                verts[v] = sx
                verts[v + 1] = sy
                depthSum += zCam
                if (sx < minX) minX = sx
                if (sx > maxX) maxX = sx
                if (sy < minY) minY = sy
                if (sy > maxY) maxY = sy
            }
            if (behindCamera) break
            // Luz vinda da câmera: de frente claro, de lado médio, de costas escuro.
            val front = (cosT + 1f) / 2f
            val far = 0.55f + 0.45f * scale.coerceAtMost(1f)
            shade[c] = ((0.36f + 0.64f * front) * far).coerceIn(0f, 1f)
        }
        if (behindCamera) continue
        if (maxX < -margin || minX > widthPx + margin || maxY < -margin || minY > heightPx + margin) continue

        out += HelixTile(
            index = i, verts = verts, shade = shade,
            depth = depthSum / (2 * (slices + 1)),
            facing = cos(t * turn + spin),
            offset = t
        )
    }
    out.sortBy { it.depth }
    return out
}

/**
 * Foto mais à frente sob o ponto (ou null), para toques. Com [slop] > 0, se o dedo caiu num vão
 * entre fotos vale a mais à frente dentro desse raio (em px): dedos são largos e as fotos de
 * lado ou de trás são estreitas.
 */
internal fun List<HelixTile>.hit(px: Float, py: Float, slop: Float = 0f): HelixTile? {
    for (k in lastIndex downTo 0) if (this[k].contains(px, py)) return this[k]
    if (slop <= 0f) return null
    val d = slop
    val dd = slop * 0.7071f
    val probes = floatArrayOf(d, 0f, -d, 0f, 0f, d, 0f, -d, dd, dd, -dd, dd, dd, -dd, -dd, -dd)
    for (k in lastIndex downTo 0) {
        for (j in probes.indices step 2) if (this[k].contains(px + probes[j], py + probes[j + 1])) return this[k]
    }
    return null
}
