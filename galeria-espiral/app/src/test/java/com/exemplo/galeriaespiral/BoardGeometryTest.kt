package com.exemplo.galeriaespiral

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Geometria do tabuleiro (cartas em pé): roda na JVM, sem tela. */
class BoardGeometryTest {
    private val spec = BoardDefault
    private val w = 780f
    private val h = 1288f
    private val unit = 2f
    private val slots = spec.slotsFor(h, unit)      // 6: 7 fileiras na tela de projeto (390 x 644 dp)

    private fun tiles(position: Float = 0f, count: Int = 60) = boardTiles(spec, position, count, w, h, unit)
    private fun List<HelixTile>.byIndex(i: Int) = first { it.index == i }
    private fun HelixTile.width() = x(1, 1) - x(0, 1)
    private fun HelixTile.height() = y(0, 1) - y(0, 0)

    @Test
    fun fotosFicamEmFileirasDeTresDaEsquerdaParaADireita() {
        val all = tiles()
        for (row in 0..6) {
            val a = all.byIndex(row * 3)
            val b = all.byIndex(row * 3 + 1)
            val c = all.byIndex(row * 3 + 2)
            assertTrue(a.centerX < b.centerX && b.centerX < c.centerX)
            assertEquals(a.centerY, b.centerY, 0.5f)
            assertEquals(b.centerX, w / 2f, 1f)
        }
        // Sete fileiras à vista, de 3: 21 cartas (mais as que se apagam ao sair pelo topo, que não existem na posição 0).
        assertEquals(6, slots)
        assertEquals(21, tiles().count { it.offset in 0f..slots.toFloat() })
    }

    @Test
    fun fileiraDeBaixoEMaiorEMaisClaraQueADeCima() {
        val all = tiles()
        val bottom = all.byIndex(18)       // fileira 6, a de baixo
        val top = all.byIndex(0)           // fileira 0, a mais longe
        assertTrue(bottom.centerY > top.centerY)
        assertTrue(bottom.width() > top.width() * 1.5f)
        assertEquals(1f, bottom.shade[0], 0.001f)
        assertEquals(spec.fogFloor, top.shade[0], 0.001f)
        // Cada fileira é menor e mais escura que a de baixo dela.
        for (row in 0 until 6) {
            val far = all.byIndex(row * 3 + 1)
            val near = all.byIndex((row + 1) * 3 + 1)
            assertTrue(far.width() < near.width())
            assertTrue(far.shade[0] < near.shade[0])
            assertTrue(far.centerY < near.centerY)
        }
    }

    @Test
    fun asFileirasSeAproximamParaOFundo() {
        val all = tiles()
        fun gap(row: Int) = all.byIndex((row + 1) * 3).centerY - all.byIndex(row * 3).centerY
        // A distância entre fileiras diminui com o afastamento (como num chão visto em perspectiva).
        for (row in 0 until 5) assertTrue(gap(row) < gap(row + 1))
    }

    @Test
    fun colunasConvergemParaOCentroNoFundo() {
        val all = tiles()
        val farLeft = all.byIndex(0).centerX
        val nearLeft = all.byIndex(18).centerX
        val farRight = all.byIndex(2).centerX
        val nearRight = all.byIndex(20).centerX
        assertTrue(farLeft > nearLeft)
        assertTrue(farRight < nearRight)
    }

    @Test
    fun cartaMantemAProporcaoEAsBordasDeCimaSaoMaisEstreitas() {
        val bottom = tiles().byIndex(19)
        assertEquals(spec.cardAspect, bottom.width() / bottom.height(), spec.cardAspect * 0.04f)
        // A borda de cima da carta está mais longe: um pouco mais estreita que a de baixo.
        val topEdge = bottom.x(1, 0) - bottom.x(0, 0)
        assertTrue(topEdge < bottom.width())
        assertTrue(topEdge > bottom.width() * 0.9f)
    }

    @Test
    fun fileirasNaoSeSobrepoemEHaUmVaoEntreElas() {
        val all = tiles()
        for (row in 0 until 6) {
            val far = all.byIndex(row * 3 + 1)
            val near = all.byIndex((row + 1) * 3 + 1)
            // y cresce para baixo: a base da carta mais longe fica acima do topo da mais perto.
            assertTrue("fileira $row", far.y(0, 1) < near.y(0, 0))
        }
    }

    @Test
    fun rolarSobeAsFileirasEApagaAsQueSaemPeloTopo() {
        val at0 = tiles(0f).byIndex(3)           // fileira 1
        val at1 = tiles(1f).byIndex(3)           // agora é a de cima
        assertTrue(at1.centerY < at0.centerY)
        assertTrue(at1.width() < at0.width())
        // Meia fileira a menos: a fileira 0 já está saindo (mais escura que o piso da neblina)...
        val leaving = tiles(1f).byIndex(0)
        assertTrue(leaving.shade[0] < spec.fogFloor * 0.7f)
        // ...e três fileiras depois ela já não existe.
        assertTrue(tiles(3f).none { it.index < 3 })
        // Uma fileira nova aparece embaixo.
        assertTrue(tiles(1f).any { it.index == 21 })
    }

    @Test
    fun rolagemFracionariaMoveSuavementeEntreAsFileiras() {
        val a = tiles(0f).byIndex(9).centerY
        val b = tiles(0.5f).byIndex(9).centerY
        val c = tiles(1f).byIndex(9).centerY
        assertTrue(b < a && c < b)
    }

    @Test
    fun poucasFotosFicamEncostadasEmbaixoENaoRolam() {
        val five = boardRange(5, slots)
        assertEquals(five.start, five.endInclusive, 0f)
        val all = boardTiles(spec, five.start, 5, w, h, unit)
        assertEquals(5, all.size)
        assertEquals(slots.toFloat(), all.byIndex(3).offset, 0.001f)       // a última fileira fica embaixo
        assertEquals(1f, all.byIndex(3).shade[0], 0.001f)
        // A última fileira tem só 2 cartas, alinhadas à esquerda como numa grade.
        assertTrue(all.none { it.index > 4 })
    }

    @Test
    fun rolagemTerminaQuandoAUltimaFileiraChegaEmbaixo() {
        // 60 fotos = 20 fileiras: o topo vai de 0 até 13 (a última fileira, a 19, chega à posição de baixo).
        assertEquals(0f, boardRange(60, slots).start, 0f)
        assertEquals(13f, boardRange(60, slots).endInclusive, 0f)
        assertEquals(0f, boardRange(21, slots).start, 0f)           // 7 fileiras cabem de uma vez
        assertEquals(0f, boardRange(21, slots).endInclusive, 0f)
    }

    @Test
    fun tocarNoCentroDaCartaAcertaEla() {
        val all = tiles()
        for (i in listOf(0, 4, 10, 19, 20)) {
            val t = all.byIndex(i)
            assertEquals(i, all.hit(t.centerX, t.centerY)?.index)
        }
        assertNull(all.hit(-50f, -50f))
    }

    @Test
    fun tocarNoVaoPertoDeUmaCartaAbreEssaCarta() {
        val all = tiles()
        val t = all.byIndex(19)
        val inGap = t.centerX to t.y(0, 0) - 8f       // 8 px acima da borda de cima
        assertNull(all.hit(inGap.first, inGap.second))
        assertEquals(19, all.hit(inGap.first, inGap.second, slop = 24f)?.index)
    }

    @Test
    fun telasMaisAltasMostramMaisFileirasETelasBaixasNaoPassamDoMinimo() {
        fun slotsFor(heightDp: Float) = spec.slotsFor(heightDp * unit, unit)
        assertEquals(6, slotsFor(644f))
        assertEquals(6, slotsFor(420f))                       // tela baixa: nunca menos de 7 fileiras
        assertTrue(slotsFor(735f) > 6)
        assertTrue(slotsFor(900f) >= slotsFor(735f))
        assertEquals(spec.maxSlots, slotsFor(3000f))          // e há um teto
        // Em tela mais alta a fileira mais longe ainda cabe inteira, sem passar do topo.
        val tall = 735f * unit
        val far = boardTiles(spec, 0f, 90, w, tall, unit).minByOrNull { it.centerY }!!
        assertTrue(far.y(0, 0) >= tall * spec.topMargin * 0.9f)
    }

    @Test
    fun fileiraQueEntraPorBaixoSurgeDoEscuroEEmRepousoNaoApareceMeia() {
        assertTrue("em repouso, só as 7 fileiras", tiles(0f).none { it.index >= 21 })
        val entering = tiles(0.5f).filter { it.index in 21..23 }
        assertEquals(3, entering.size)
        assertTrue(entering.all { it.shade[0] in 0.01f..0.9f })     // ainda escura
        assertTrue(tiles(0.9f).filter { it.index in 21..23 }.all { it.shade[0] > entering[0].shade[0] })
    }

    @Test
    fun semFotosNaoDesenhaNada() {
        assertTrue(boardTiles(spec, 0f, 0, w, h, unit).isEmpty())
        assertEquals(1, boardTiles(spec, boardRange(1, slots).start, 1, w, h, unit).size)
    }

    @Test
    fun modoInicialEOEspiralTornado() {
        assertEquals(ViewMode.SPIRAL_TORNADO, DefaultViewMode)
    }
}
