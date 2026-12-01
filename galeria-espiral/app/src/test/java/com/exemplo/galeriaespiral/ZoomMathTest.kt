package com.exemplo.galeriaespiral

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Matemática do zoom do visualizador: roda na JVM, sem tela. */
class ZoomMathTest {
    private val vw = 1080f
    private val vh = 2000f

    @Test
    fun fotoCabeNaAreaSemCortar() {
        val (w, h) = fitSize(vw, vh, 4f / 3f)            // paisagem: ocupa a largura
        assertEquals(vw, w, 0.01f)
        assertEquals(vw / (4f / 3f), h, 0.01f)
        val (pw, ph) = fitSize(vw, vh, 0.4f)             // bem em pé: ocupa a altura
        assertEquals(vh, ph, 0.01f)
        assertEquals(vh * 0.4f, pw, 0.01f)
    }

    @Test
    fun zoomMaximoVaiAteQuatroPixelsDeTelaPorPixelDaFoto() {
        // Foto de 4000 px cabendo em 1080 px: 1 px da foto = 0,27 px da tela; 4 px/px pede 14,8x.
        assertEquals(4f * 4000f / 1080f, maxZoomFor(4000f, 1080f), 0.01f)
        // Foto enorme (200 MP, 16000 px de largura): teto absoluto.
        assertEquals(ABSOLUTE_MAX_ZOOM, maxZoomFor(16000f, 200f), 0f)
        // Foto pequena ou de tamanho desconhecido: pelo menos 8x.
        assertEquals(MIN_MAX_ZOOM, maxZoomFor(300f, 1080f), 0f)
        assertEquals(MIN_MAX_ZOOM, maxZoomFor(0f, 1080f), 0f)
        assertTrue(maxZoomFor(4000f, 1080f) > 8f)
    }

    @Test
    fun zoomEmTornoDeUmPontoNaoMexeNaquelePonto() {
        val start = ZoomXf(2f, 40f, -30f)
        val p = Offset2(120f, 250f)
        val after = start.zoomedAround(5f, p.x, p.y)
        // O ponto da foto sob (p) continua sob (p): (p - x) / scale é o mesmo antes e depois.
        assertEquals((p.x - start.x) / start.scale, (p.x - after.x) / after.scale, 0.001f)
        assertEquals((p.y - start.y) / start.scale, (p.y - after.y) / after.scale, 0.001f)
    }

    private class Offset2(val x: Float, val y: Float)

    @Test
    fun fotoNuncaDeixaVaoNasBordasNemPassaDoTeto() {
        val (fw, fh) = fitSize(vw, vh, 4f / 3f)
        val far = ZoomXf(3f, 99999f, -99999f).clamped(vw, vh, fw, fh, 14.8f)
        assertEquals(3f, far.scale, 0f)
        assertEquals(maxPan(fw * 3f, vw), far.x, 0.01f)         // colada na borda
        assertEquals(-maxPan(fh * 3f, vh), far.y, 0.01f)
        // Largura 1080 x 3 = 3240: anda 1080 para cada lado. Altura 810 x 3 = 2430 > 2000: anda 215.
        assertEquals(1080f, far.x, 0.01f)
        assertEquals(-215f, far.y, 0.01f)
        // Zoom acima do teto volta ao teto; abaixo de 1 volta a 1 e centraliza.
        assertEquals(14.8f, ZoomXf(50f).clamped(vw, vh, fw, fh, 14.8f).scale, 0f)
        val small = ZoomXf(0.4f, 30f, 30f).clamped(vw, vh, fw, fh, 14.8f)
        assertEquals(1f, small.scale, 0f)
        assertEquals(0f, small.x, 0f)
        assertEquals(0f, small.y, 0f)
    }

    @Test
    fun fotoMenorQueAAreaNaoAndaNaquelaDirecao() {
        val (fw, fh) = fitSize(vw, vh, 4f / 3f)               // 1080 x 810: sobra altura
        val z = ZoomXf(2f, 9999f, 9999f).clamped(vw, vh, fw, fh, 14.8f)
        assertEquals(540f, z.x, 0.01f)                         // 2160 > 1080: pode andar 540 para cada lado
        assertEquals(0f, z.y, 0.01f)                           // 1620 < 2000: sem rolagem vertical
    }

    @Test
    fun foiVistoTudoSemZoomEOMeioComZoomDois() {
        val (fw, fh) = fitSize(vw, vh, 1f)
        val all = visibleImageRect(ZoomXf(), vw, vh, fw, fh, 4000f, 4000f)
        assertEquals(0f, all.left, 0.01f)
        assertEquals(4000f, all.right, 0.01f)
        val center = visibleImageRect(ZoomXf(2f), vw, vh, fw, fh, 4000f, 4000f)
        assertEquals(1000f, center.left, 0.5f)                 // zoom 2x: metade central da foto em x
        assertEquals(3000f, center.right, 0.5f)
        // Com margem de 25% alarga um pouco; nunca passa da foto.
        val padded = visibleImageRect(ZoomXf(2f), vw, vh, fw, fh, 4000f, 4000f, margin = 0.25f)
        assertEquals(500f, padded.left, 0.5f)                  // 25% de 2000 px de cada lado
        assertEquals(3500f, padded.right, 0.5f)
        assertEquals(0f, visibleImageRect(ZoomXf(), vw, vh, fw, fh, 4000f, 4000f, margin = 0.5f).left, 0f)
    }

    @Test
    fun andarPelaFotoMudaOPedacoVisivel() {
        val (fw, fh) = fitSize(vw, vh, 1f)
        // Deslocar a foto 540 px para a direita (zoom 2x) mostra a parte da esquerda.
        val left = visibleImageRect(ZoomXf(2f, 540f, 0f), vw, vh, fw, fh, 4000f, 4000f)
        assertEquals(0f, left.left, 0.5f)
        assertEquals(2000f, left.right, 0.5f)
    }

    @Test
    fun decodificaNaResolucaoDaTelaSemEstourarAMemoria() {
        assertEquals(1, tileSampleSize(1000f, 1400f))          // área já é maior que o pedaço: sem redução
        assertEquals(4, tileSampleSize(4000f, 1400f))          // 4000 / 4 = 1000 ≥ 993
        assertEquals(1, tileSampleSize(1400f, 1400f))
        assertTrue(tileSampleSize(16000f, 1400f) >= 8)
        // O pedaço decodificado nunca fica com menos de ~70% dos pixels da área.
        for (region in listOf(1500f, 2500f, 4000f, 9000f, 16000f)) {
            val s = tileSampleSize(region, 1400f)
            assertTrue("região $region", region / s >= 1400f / 1.42f)
        }
    }

    @Test
    fun orientacaoDoExif() {
        assertEquals(0, exifRotation(1))
        assertEquals(0, exifRotation(0))
        assertEquals(90, exifRotation(6))
        assertEquals(180, exifRotation(3))
        assertEquals(270, exifRotation(8))
        assertNull(exifRotation(2))                            // espelhada: sem detalhe por regiões
        assertNull(exifRotation(5))
    }

    @Test
    fun retanguloDaFotoGiradaVoltaParaOArquivo() {
        val rawW = 4000
        val rawH = 3000                                         // arquivo deitado; exibida em pé (3000 x 4000)
        // 90° horário: o canto superior esquerdo da foto em pé é o canto inferior esquerdo do arquivo.
        val topLeft = orientedToRaw(PxRect(0f, 0f, 100f, 200f), 90, rawW, rawH)
        assertEquals(0f, topLeft.left, 0f); assertEquals(200f, topLeft.right, 0f)
        assertEquals(2900f, topLeft.top, 0f); assertEquals(3000f, topLeft.bottom, 0f)
        // A foto inteira em pé é o arquivo inteiro.
        val whole = orientedToRaw(PxRect(0f, 0f, 3000f, 4000f), 90, rawW, rawH)
        assertEquals(0f, whole.left, 0f); assertEquals(4000f, whole.right, 0f)
        assertEquals(0f, whole.top, 0f); assertEquals(3000f, whole.bottom, 0f)
        // 180°: o canto superior esquerdo vira o inferior direito.
        val r180 = orientedToRaw(PxRect(0f, 0f, 100f, 50f), 180, rawW, rawH)
        assertEquals(3900f, r180.left, 0f); assertEquals(4000f, r180.right, 0f)
        assertEquals(2950f, r180.top, 0f); assertEquals(3000f, r180.bottom, 0f)
        // 270°: o canto superior esquerdo da foto é o superior direito do arquivo.
        val r270 = orientedToRaw(PxRect(0f, 0f, 100f, 200f), 270, rawW, rawH)
        assertEquals(3800f, r270.left, 0f); assertEquals(4000f, r270.right, 0f)
        assertEquals(0f, r270.top, 0f); assertEquals(100f, r270.bottom, 0f)
        // Sem rotação: o mesmo retângulo.
        val same = orientedToRaw(PxRect(10f, 20f, 30f, 40f), 0, rawW, rawH)
        assertEquals(10f, same.left, 0f); assertEquals(40f, same.bottom, 0f)
    }

    @Test
    fun ladoMaiorELadoMenor() {
        assertEquals(4000 to 3000, longShort(3000, 4000))
        assertEquals(4000 to 3000, longShort(4000, 3000))
    }
}
