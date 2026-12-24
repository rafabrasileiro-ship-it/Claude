package com.exemplo.galeriaespiral

import android.content.Intent
import android.net.Uri
import coil.size.Dimension
import coil.size.Size
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.math.abs

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class NewLogicTest {

    private fun item(id: Long, video: Boolean = false) = MediaItem(
        id = id, uri = Uri.parse("content://media/external/images/media/$id"), name = "a$id.jpg",
        dateMillis = 0L, bucketName = "Câmera", sizeBytes = 1L, width = 100, height = 100,
        isVideo = video, durationMs = 0L
    )

    // ---------- fotos deitadas/em pé ----------

    @Test
    fun largurasEAlturasTrocamQuandoAFotoFoiGiradaPelaCamera() {
        assertEquals(4000 to 3000, displaySize(4000, 3000, 0))
        assertEquals(3000 to 4000, displaySize(4000, 3000, 90))
        assertEquals(4000 to 3000, displaySize(4000, 3000, 180))
        assertEquals(3000 to 4000, displaySize(4000, 3000, 270))
    }

    // ---------- miniaturas do sistema ----------

    @Test
    fun miniaturaDoSistemaSoParaTamanhosPequenos() {
        fun px(w: Int, h: Int) = Size(Dimension.Pixels(w), Dimension.Pixels(h))
        assertEquals(360, systemThumbnailSide(px(240, 240)))
        assertEquals(540, systemThumbnailSide(px(360, 100)))
        assertEquals(960, systemThumbnailSide(px(640, 640)))
        assertNull("grande demais: lê o original", systemThumbnailSide(px(641, 200)))
        assertNull("original", systemThumbnailSide(Size.ORIGINAL))
    }

    @Test
    fun miniaturaDoSistemaSoParaArquivosDoMediaStore() {
        assertTrue(hasSystemThumbnail(Uri.parse("content://media/external/images/media/3")))
        assertTrue(!hasSystemThumbnail(Uri.parse("content://com.outro.app/foto.jpg")))
        assertTrue(!hasSystemThumbnail(Uri.parse("file:///sdcard/foto.jpg")))
    }

    // ---------- dados da câmera ----------

    @Test
    fun tempoDeExposicaoAberturaEDistanciaFocal() {
        assertEquals("1/120 s", formatExposure(1.0 / 120))
        assertEquals("1/4 s", formatExposure(0.25))
        assertEquals("0,5 s", formatExposure(0.5))
        assertEquals("0,8 s", formatExposure(0.75))
        assertEquals("2 s", formatExposure(2.0))
        assertEquals("", formatExposure(0.0))
        assertEquals("f/1,8", formatAperture(1.8))
        assertEquals("f/2", formatAperture(2.0))
        assertEquals("26 mm", formatFocal(26.0))
    }

    @Test
    fun nomeDaCameraNaoRepeteAMarca() {
        assertEquals("Samsung SM-G991B", cameraName("samsung", "SM-G991B"))
        assertEquals("Canon EOS R6", cameraName("Canon", "Canon EOS R6"))
        assertEquals("Pixel 8", cameraName(null, "Pixel 8"))
        assertEquals("Xiaomi", cameraName("xiaomi", ""))
        assertEquals("", cameraName(null, null))
    }

    // ---------- lixeira ----------

    @Test
    fun prazoDaLixeiraEmDias() {
        val now = 1_000_000_000L
        val day = 86_400_000L
        assertEquals("", daysLeftLabel(0L, now))
        assertEquals("vence hoje", daysLeftLabel(now - 5, now))
        assertEquals("1 dia", daysLeftLabel(now + day / 2, now))
        assertEquals("12 dias", daysLeftLabel(now + 12 * day - 1000, now))
    }

    // ---------- compartilhar várias ----------

    @Test
    fun compartilharVariasFotosUsaEnvioMultiplo() {
        val send = shareIntent(listOf(item(1), item(2), item(3)))
        assertEquals(Intent.ACTION_SEND_MULTIPLE, send.action)
        assertEquals("image/*", send.type)
        assertEquals(3, send.clipData!!.itemCount)
        @Suppress("DEPRECATION")
        assertEquals(3, send.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)!!.size)
        assertTrue(send.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
        assertEquals("video/*", shareIntent(listOf(item(1, video = true))).type)
        assertEquals("*/*", shareIntent(listOf(item(1), item(2, video = true))).type)
    }

    // ---------- globo ----------

    @Test
    fun globoMostraCadaFotoExatamenteUmaVezPorVolta() {
        for (count in listOf(1, 2, 5, 13, 48, 85, 200, 1234)) {
            val layout = globeLayout(count)
            val seen = ArrayList<Int>()
            for (slot in 0 until layout.period) for (row in 0 until layout.rows) {
                val i = globeIndex(layout, slot, row)
                if (i >= 0) seen.add(i)
            }
            assertEquals("$count fotos", (0 until count).toList(), seen.sorted())
            // O giro que põe cada foto na frente a deixa em foco (a mesma coluna).
            for (i in 0 until count step maxOf(1, count / 17)) {
                val spin = globeSpinFor(layout, i, 0f)
                assertEquals(i / layout.rows, globeFocusIndex(layout, spin) / layout.rows)
                assertTrue("o menor giro", abs(spin) <= layout.period / 2f + 0.01f)
            }
        }
    }

    @Test
    fun globoNaoDeixaColunaVaziaAPartirDeSeisFotos() {
        for (count in 6..400) {
            val layout = globeLayout(count)
            assertTrue("$count fotos: ${layout.columns} colunas para ${layout.around} lugares", layout.columns >= layout.around)
        }
    }

    @Test
    fun globoProjetaAsFotosDeFrenteParaOsToquesEOrdenaDeTrasParaFrente() {
        val layout = globeLayout(48)
        val tiles = globeTiles(GlobeDefault, layout, spin = 0f, tilt = 0.16f, widthPx = 780f, heightPx = 1288f, unit = 2f)
        assertTrue("o globo todo tem várias fotos", tiles.size > 20)
        assertTrue("há fotos de frente e de trás", tiles.any { it.front } && tiles.any { !it.front })
        assertTrue("da mais longe para a mais perto", tiles.zipWithNext().all { (a, b) -> a.depth <= b.depth })
        assertTrue(tiles.all { t -> t.verts.all { it.isFinite() } && t.shade in 0f..1f && t.aspect >= 0.35f })
        val focus = globeFocusIndex(layout, 0f)
        val tile = tiles.single { it.index == focus }
        assertTrue("a foto em foco fica no meio da tela", abs(tile.centerX - 390f) < 2f)
        assertEquals("tocar no centro dela a escolhe", focus, tiles.globeHit(tile.centerX, tile.centerY)!!.index)
        assertNull("longe do globo não escolhe nada", tiles.globeHit(5f, 5f, slop = 24f))
    }

    @Test
    fun globoGirandoTrazAsProximasColunasEInclinarMostraOTopo() {
        val layout = globeLayout(48)
        fun front(spin: Float, tilt: Float) = globeTiles(GlobeDefault, layout, spin, tilt, 780f, 1288f, 2f)
            .filter { it.front }.map { it.index }.toSet()
        val start = front(0f, 0f)
        val turned = front(3f, 0f)
        assertTrue("outras fotos à vista depois de girar", turned.any { it !in start })
        val column = turned.maxOf { it } / layout.rows
        assertTrue("colunas mais antigas entraram", column >= 3)
        // Olhando de cima (inclinação positiva), a primeira fileira aparece mais para baixo na tela.
        fun yOfTopRow(tilt: Float) = globeTiles(GlobeDefault, layout, 0f, tilt, 780f, 1288f, 2f)
            .single { it.index == 0 }.centerY
        assertTrue(yOfTopRow(0.5f) > yOfTopRow(0f))
    }

    @Test
    fun malhaDoGloboTemDoisTriangulosPorQuadro() {
        val n = GLOBE_SUBDIVISIONS
        val indices = gridIndices(n)
        assertEquals(n * n * 6, indices.size)
        assertTrue(indices.all { it >= 0 && it < (n + 1) * (n + 1) })
        assertEquals("todos os vértices são usados", (n + 1) * (n + 1), indices.toSet().size)
    }

    // ---------- transição "herói" ----------

    @Test
    fun transicaoComecaNaMiniaturaETerminaNaTelaCheia() {
        val from = HeroShape.rect(android.graphics.RectF(10f, 20f, 110f, 120f).let {
            androidx.compose.ui.geometry.Rect(it.left, it.top, it.right, it.bottom)
        }).mesh
        assertArrayEquals(from, lerpStrip(from, 0f, 0f, 780f, 585f, 0f), 0.001f)
        assertArrayEquals(
            floatArrayOf(0f, 100f, 0f, 685f, 780f, 100f, 780f, 685f),
            lerpStrip(from, 0f, 100f, 780f, 585f, 1f), 0.001f
        )
        // Origem: recorte central quadrado de uma foto 4:3; destino: a foto inteira.
        val crop = centerCropRect(400f, 300f, 1f)
        assertArrayEquals(floatArrayOf(50f, 0f, 350f, 300f), crop, 0.001f)
        assertArrayEquals(floatArrayOf(50f, 0f, 50f, 300f, 350f, 0f, 350f, 300f), lerpTexs(crop, 400f, 300f, 1, 0f), 0.001f)
        assertArrayEquals(floatArrayOf(0f, 0f, 0f, 300f, 400f, 0f, 400f, 300f), lerpTexs(crop, 400f, 300f, 1, 1f), 0.001f)
        assertArrayEquals(floatArrayOf(0f, 551.5f, 780f, 585f), fitRect(780f, 1688f, 4f / 3f), 0.001f)
    }

    @Test
    fun registroDaTransicaoUsaOUltimoLugarRegistrado() {
        val registry = HeroRegistry()
        val a = HeroAnchor { id -> if (id == 1L) HeroShape.rect(androidx.compose.ui.geometry.Rect(0f, 0f, 1f, 1f)) else null }
        val b = HeroAnchor { id -> if (id == 1L) HeroShape.rect(androidx.compose.ui.geometry.Rect(0f, 0f, 2f, 1f)) else null }
        assertNull(registry.shapeFor(1L))
        registry.register(a)
        registry.register(b)
        assertEquals(2f, registry.shapeFor(1L)!!.cropAspect, 0f)
        registry.unregister(b)
        assertNotNull(registry.shapeFor(1L))
        assertNull(registry.shapeFor(2L))
    }

    // ---------- apresentação de slides ----------

    @Test
    fun cadaFotoTemSempreOMesmoMovimentoDeCamera() {
        for (id in 1L..200L) {
            val k = kenBurnsFor(id)
            assertEquals(k, kenBurnsFor(id))
            assertTrue(k.fromScale in 1f..1.16f && k.toScale in 1f..1.16f)
            assertTrue("sempre há movimento", abs(k.fromScale - k.toScale) >= 0.069f)
            assertTrue(abs(k.fromX) <= 0.026f && abs(k.toX) <= 0.026f)
        }
    }
}
