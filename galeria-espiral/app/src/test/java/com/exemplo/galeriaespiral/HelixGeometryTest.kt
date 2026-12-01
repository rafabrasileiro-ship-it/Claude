package com.exemplo.galeriaespiral

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Geometria da espiral curva: roda na JVM, sem tela. */
class HelixGeometryTest {
    private val w = 780f
    private val h = 1288f
    private val unit = 2f

    private fun tiles(spec: HelixSpec = HelixTornado, position: Float = 0f, count: Int = 80) =
        helixTiles(spec, position, count, w, h, unit)

    private fun List<HelixTile>.byIndex(i: Int) = first { it.index == i }

    @Test
    fun fotoDeFrenteLeDaEsquerdaParaADireita() {
        val front = tiles().byIndex(0)
        assertTrue("de frente", front.facing > 0.99f)
        for (c in 1 until front.columns) assertTrue(front.x(c, 0) > front.x(c - 1, 0))
    }

    @Test
    fun fotoDeCostasFicaEspelhadaNaHorizontal() {
        // Meia volta depois (4 fotos de 8): a foto está na face de trás do cilindro, vista por dentro.
        val back = tiles().byIndex(4)
        assertTrue("de costas", back.facing < -0.99f)
        // A coluna 0 da imagem (esquerda) aparece à DIREITA da coluna final: imagem espelhada.
        for (c in 1 until back.columns) assertTrue(back.x(c, 0) < back.x(c - 1, 0))
    }

    @Test
    fun fotoAcompanhaACurvaDoCilindro() {
        val front = tiles().byIndex(0)
        val mid = front.columns / 2
        // A borda de cima não é uma reta (a faixa sobe junto com a hélice, mas o meio, mais perto
        // da câmera, desce em relação à corda entre as pontas).
        val chordMid = (front.y(0, 0) + front.y(front.columns - 1, 0)) / 2f
        assertTrue(front.y(mid, 0) - chordMid > 2f)
        // Na curva, as fatias do meio são mais largas que as das pontas (a superfície vira de lado).
        val centerStep = front.x(mid + 1, 0) - front.x(mid, 0)
        val edgeStep = front.x(front.columns - 1, 0) - front.x(front.columns - 2, 0)
        assertTrue(centerStep > edgeStep)
    }

    @Test
    fun frenteEMaiorEMaisClaraQueOFundo() {
        val all = tiles()
        val front = all.byIndex(0)
        val back = all.byIndex(4)
        fun width(t: HelixTile) = (0 until t.columns).maxOf { t.x(it, 0) } - (0 until t.columns).minOf { t.x(it, 0) }
        assertTrue(width(front) > width(back) * 1.3f)
        assertTrue(front.shade[front.columns / 2] > back.shade[back.columns / 2] + 0.3f)
    }

    @Test
    fun desenhaDeTrasParaAFrente() {
        val all = tiles()
        for (i in 1 until all.size) assertTrue(all[i].depth >= all[i - 1].depth)
        assertTrue(all.last().facing > 0.8f)   // a mais perto está de frente
    }

    @Test
    fun fotoEmFocoFicaNoCentroEAvancarAFazSubir() {
        val before = tiles(position = 0f).byIndex(0)
        assertEquals(w / 2f, before.centerX, 3f)
        // Avançar uma foto: a foto 1 vira a em foco e a 0 sobe (e gira para a esquerda).
        val after = tiles(position = 1f)
        assertTrue(after.byIndex(0).centerY < before.centerY)
        assertTrue(after.byIndex(0).centerX < before.centerX)
        assertEquals(w / 2f, after.byIndex(1).centerX, 3f)
    }

    @Test
    fun tocarNoCentroDaFotoDeFrenteAcertaEla() {
        val all = tiles()
        val front = all.byIndex(0)
        assertEquals(0, all.hit(front.centerX, front.centerY)?.index)
        assertNull(all.hit(-50f, -50f))
    }

    @Test
    fun espiralPorCimaEstreitaParaODentro() {
        val all = tiles(HelixTop)
        fun width(t: HelixTile) = (0 until t.columns).maxOf { t.x(it, 0) } - (0 until t.columns).minOf { t.x(it, 0) }
        val near = all.byIndex(0)
        val deep = all.byIndex(10)   // uma volta adiante (10 fotos por volta), mesma direção
        assertTrue(width(deep) < width(near) * 0.85f)
        assertTrue(all.size > 12)
    }

    @Test
    fun poucasFotosNaoQuebram() {
        assertEquals(1, tiles(count = 1).size)
        assertTrue(helixTiles(HelixTornado, 0f, 0, w, h, unit).isEmpty())
    }
}
