package com.exemplo.galeriaespiral

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.media.ExifInterface
import android.net.Uri
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * O decodificador de regiões do zoom. O BitmapRegionDecoder do Robolectric é só um simulador (devolve
 * bitmaps em branco), então aqui o decodificador é um falso, apoiado num bitmap de verdade: o que se
 * testa é a lógica do app (recorte, rotação do EXIF, redução, fechamento).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34])
class ZoomTilesTest {
    private val context: Context get() = ApplicationProvider.getApplicationContext()

    /** Arquivo de 2000 x 1000: metade esquerda vermelha, metade direita azul, um quadrado verde no canto de cima à esquerda. */
    private fun raw(): Bitmap {
        val bmp = Bitmap.createBitmap(2000, 1000, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val paint = Paint()
        paint.color = Color.rgb(230, 20, 20)
        canvas.drawRect(0f, 0f, 1000f, 1000f, paint)
        paint.color = Color.rgb(20, 20, 230)
        canvas.drawRect(1000f, 0f, 2000f, 1000f, paint)
        paint.color = Color.rgb(20, 230, 20)
        canvas.drawRect(0f, 0f, 200f, 100f, paint)
        return bmp
    }

    private class FakeRegions(private val bmp: Bitmap) : RegionSource {
        var recycled = false
        var lastRect: Rect? = null
        var lastSample = 0
        override val width get() = bmp.width
        override val height get() = bmp.height
        override val isRecycled get() = recycled
        override fun decodeRegion(rect: Rect, sample: Int): Bitmap {
            lastRect = Rect(rect)
            lastSample = sample
            val part = Bitmap.createBitmap(bmp, rect.left, rect.top, rect.width(), rect.height())
            return if (sample == 1) part else Bitmap.createScaledBitmap(part, rect.width() / sample, rect.height() / sample, true)
        }
        override fun recycle() { recycled = true }
    }

    private fun red(c: Int) = Color.red(c) > 180 && Color.blue(c) < 80 && Color.green(c) < 80
    private fun blue(c: Int) = Color.blue(c) > 180 && Color.red(c) < 80 && Color.green(c) < 80
    private fun green(c: Int) = Color.green(c) > 180 && Color.red(c) < 80 && Color.blue(c) < 80

    @Test
    fun decodificaSoOPedacoPedidoNoTamanhoOriginal() = runBlocking {
        val fake = FakeRegions(raw())
        val src = TileSource(fake, rotation = 0)
        assertEquals(2000, src.width)
        assertEquals(1000, src.height)
        val right = src.decode(PxRect(1000f, 0f, 2000f, 1000f), sample = 1)!!
        assertEquals(1000, right.bitmap.width)
        assertTrue("metade direita é azul", blue(right.bitmap.getPixel(500, 500)))
        assertEquals(1000f, right.region.left, 0f)
        assertEquals(2000f, right.region.right, 0f)
        assertEquals(Rect(1000, 0, 2000, 1000), fake.lastRect)
        assertTrue("metade esquerda é vermelha", red(src.decode(PxRect(0f, 0f, 1000f, 1000f), 1)!!.bitmap.getPixel(500, 500)))
    }

    @Test
    fun reduzOPedacoPeloFatorMasContinuaCobrindoAMesmaRegiao() = runBlocking {
        val fake = FakeRegions(raw())
        val tile = TileSource(fake, 0).decode(PxRect(0f, 0f, 2000f, 1000f), sample = 4)!!
        assertEquals(4, fake.lastSample)
        assertEquals(500, tile.bitmap.width)
        assertEquals(250, tile.bitmap.height)
        assertEquals(2000f, tile.region.width, 0f)
    }

    @Test
    fun pedacoQuePassaDasBordasEAparadoEArredondadoParaFora() = runBlocking {
        val fake = FakeRegions(raw())
        val tile = TileSource(fake, 0).decode(PxRect(-50f, -50f, 5000f, 5000f), sample = 1)!!
        assertEquals(2000f, tile.region.width, 0f)
        assertEquals(1000f, tile.region.height, 0f)
        val frac = TileSource(fake, 0).decode(PxRect(10.4f, 20.2f, 110.6f, 120.1f), sample = 1)!!
        assertEquals(Rect(10, 20, 111, 121), fake.lastRect)         // sempre cobre o que aparece
        assertEquals(101, frac.bitmap.width)
    }

    @Test
    fun fotoGiradaNoExifDecodificaEmPe() = runBlocking {
        // EXIF 6 (90° horário): o arquivo deitado 2000 x 1000 aparece em pé, 1000 x 2000, com a metade
        // vermelha (esquerda do arquivo) EM CIMA e o quadrado verde (canto superior esquerdo do arquivo) no canto
        // superior direito da foto em pé (girar 90° horário leva o canto de cima à esquerda para o de cima à direita).
        val fake = FakeRegions(raw())
        val src = TileSource(fake, rotation = 90)
        assertEquals(1000, src.width)
        assertEquals(2000, src.height)
        val top = src.decode(PxRect(0f, 0f, 1000f, 1000f), sample = 1)!!
        assertEquals(1000, top.bitmap.width)
        assertEquals(1000, top.bitmap.height)
        assertTrue("em cima é vermelho", red(top.bitmap.getPixel(500, 500)))
        val bottom = src.decode(PxRect(0f, 1000f, 1000f, 2000f), sample = 1)!!
        assertTrue("embaixo é azul", blue(bottom.bitmap.getPixel(500, 500)))
        // O pedaço de cima 1000 x 500 vem do arquivo como 500 x 1000 (e é girado de volta).
        val strip = src.decode(PxRect(0f, 0f, 1000f, 500f), sample = 1)!!
        assertEquals(Rect(0, 0, 500, 1000), fake.lastRect)
        assertEquals(1000, strip.bitmap.width)
        assertEquals(500, strip.bitmap.height)
        // O quadrado verde (200 x 100 no arquivo) fica 100 x 200, colado no canto superior direito da foto em pé.
        val corner = src.decode(PxRect(900f, 0f, 1000f, 200f), sample = 1)!!
        assertEquals(100, corner.bitmap.width)
        assertEquals(200, corner.bitmap.height)
        assertTrue("canto da foto em pé = quadrado verde", green(corner.bitmap.getPixel(50, 100)))
    }

    @Test
    fun foto180GrausEPonteCabeca() = runBlocking {
        val src = TileSource(FakeRegions(raw()), rotation = 180)
        assertEquals(2000, src.width)
        assertEquals(1000, src.height)
        val left = src.decode(PxRect(0f, 0f, 1000f, 1000f), sample = 1)!!
        assertTrue("a esquerda da foto virada é a metade azul do arquivo", blue(left.bitmap.getPixel(500, 500)))
        // O quadrado verde, canto superior esquerdo do arquivo, vai para o canto inferior direito.
        val corner = src.decode(PxRect(1800f, 900f, 2000f, 1000f), sample = 1)!!
        assertTrue(green(corner.bitmap.getPixel(100, 50)))
    }

    @Test
    fun foto270GrausTambemFicaEmPe() = runBlocking {
        val src = TileSource(FakeRegions(raw()), rotation = 270)
        assertEquals(1000, src.width)
        assertEquals(2000, src.height)
        val top = src.decode(PxRect(0f, 0f, 1000f, 1000f), sample = 1)!!
        assertTrue("em cima é azul", blue(top.bitmap.getPixel(500, 500)))
        // O quadrado verde (canto superior esquerdo do arquivo) vai para o canto inferior esquerdo da foto em pé.
        val corner = src.decode(PxRect(0f, 1800f, 100f, 2000f), sample = 1)!!
        assertTrue(green(corner.bitmap.getPixel(50, 100)))
    }

    @Test
    fun depoisDeFechadoNaoDecodificaMais() = runBlocking {
        val fake = FakeRegions(raw())
        val src = TileSource(fake, 0)
        src.close()
        assertTrue(fake.recycled)
        assertNull(src.decode(PxRect(0f, 0f, 100f, 100f), sample = 1))
    }

    @Test
    fun falhaDoDecodificadorViraNullEmVezDeQuebrar() = runBlocking {
        val broken = object : RegionSource {
            override val width = 100
            override val height = 100
            override val isRecycled = false
            override fun decodeRegion(rect: Rect, sample: Int): Bitmap = throw OutOfMemoryError("sem memória")
            override fun recycle() {}
        }
        // OutOfMemoryError não é Exception: o runCatching a captura (é um Throwable).
        assertNull(TileSource(broken, 0).decode(PxRect(0f, 0f, 50f, 50f), 1))
    }

    @Test
    fun orientacaoEspelhadaNaoAbre() = runBlocking {
        val bmp = Bitmap.createBitmap(40, 20, Bitmap.Config.ARGB_8888)
        val file = File(context.cacheDir, "mirror.jpg")
        file.outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        val exif = ExifInterface(file.absolutePath)
        exif.setAttribute(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_FLIP_HORIZONTAL.toString())
        exif.saveAttributes()
        assertNull(TileSource.open(context, Uri.fromFile(file)))
    }
}
