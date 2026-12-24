package com.exemplo.galeriaespiral

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Color as AColor
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Shader
import android.graphics.drawable.BitmapDrawable
import android.net.Uri
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.click
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.printToString
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.doubleClick
import androidx.compose.ui.test.pinch
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.test.swipe
import androidx.compose.ui.test.swipeLeft
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.longClick
import androidx.test.core.app.ApplicationProvider
import coil.Coil
import coil.ImageLoader
import coil.decode.DataSource
import coil.intercept.Interceptor
import coil.request.ImageResult
import coil.request.SuccessResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper
import java.util.concurrent.TimeUnit
import java.io.File

/** Troca o carregamento real de imagens por "fotos" geradas (céu, sol e colinas) para os testes. */
private class FakePhotoInterceptor(private val context: Context) : Interceptor {
    override suspend fun intercept(chain: Interceptor.Chain): ImageResult {
        val id = (chain.request.data as? Uri)?.lastPathSegment?.toLongOrNull() ?: 0L
        val palettes = listOf(
            intArrayOf(0xFF2B3A6B.toInt(), 0xFFF4A35C.toInt(), 0xFF1F1630.toInt()),
            intArrayOf(0xFF78B6EA.toInt(), 0xFFE3F3FF.toInt(), 0xFF2F6B3B.toInt()),
            intArrayOf(0xFF1B1038.toInt(), 0xFFF08A6B.toInt(), 0xFF120A24.toInt()),
            intArrayOf(0xFFF0A363.toInt(), 0xFFFDE7BD.toInt(), 0xFF8E4F2A.toInt()),
            intArrayOf(0xFF0F2E3F.toInt(), 0xFFF3C98B.toInt(), 0xFF0A1B26.toInt()),
            intArrayOf(0xFFAAB9C9.toInt(), 0xFFEAEEF2.toInt(), 0xFF4A5A6B.toInt())
        )
        val p = palettes[(id % palettes.size).toInt()]
        val bmp = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        paint.shader = LinearGradient(0f, 0f, 0f, 96f, p[0], p[1], Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, 96f, 96f, paint)
        paint.shader = null
        paint.color = 0xFFFFF4C9.toInt()
        canvas.drawCircle(20f + (id * 13 % 56), 30f, 7f, paint)
        paint.color = p[2]
        canvas.drawOval(-30f + (id * 7 % 40), 66f, 70f, 120f, paint)
        canvas.drawOval(40f, 72f + (id % 5), 140f, 124f, paint)
        return SuccessResult(
            drawable = BitmapDrawable(context.resources, bmp),
            request = chain.request,
            dataSource = DataSource.MEMORY
        )
    }
}

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w390dp-h844dp-xhdpi")
class ScreensTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val outDir = File("build/screens").apply { mkdirs() }

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        // Como um usuário que desativou as animações: o "flutuar" das espirais (infinito) fica parado.
        android.provider.Settings.Global.putFloat(
            context.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 0f
        )
        Coil.setImageLoader(
            ImageLoader.Builder(context).components { add(FakePhotoInterceptor(context)) }.build()
        )
    }

    private fun fakeMedia(n: Int = 48): List<MediaItem> {
        val now = System.currentTimeMillis()
        val ratios = listOf(1.333f, 0.75f, 1.778f, 1f, 1.5f, 0.667f)
        val buckets = listOf("Câmera", "Câmera", "WhatsApp Images", "Capturas de tela", "Câmera", "Download", "Família")
        return List(n) { i ->
            val ratio = ratios[i % ratios.size]
            val isVideo = i % 11 == 3
            MediaItem(
                id = (i + 1).toLong(),
                uri = Uri.parse("content://media/external/images/media/${i + 1}"),
                name = "IMG_2026_%04d.jpg".format(i + 1),
                dateMillis = now - i * 7L * 3_600_000L,
                bucketName = buckets[i % buckets.size],
                sizeBytes = 1_200_000L + i * 97_000L,
                width = 4000,
                height = (4000 / ratio).toInt(),
                isVideo = isVideo,
                durationMs = if (isVideo) 12_000L + i * 1000L else 0L
            )
        }
    }

    private fun show(content: @Composable () -> Unit) {
        rule.setContent {
            GaleriaTheme { Surface(Modifier.fillMaxSize(), color = Color.Black) { content() } }
        }
        settle()
    }

    private fun settle() {
        repeat(6) {
            Thread.sleep(40)
            rule.waitForIdle()
        }
        // O relógio do Robolectric fica parado: avança para o crossfade do Coil terminar.
        ShadowLooper.idleMainLooper(700, TimeUnit.MILLISECONDS)
        rule.waitForIdle()
    }

    private fun shot(name: String) {
        settle()
        // Desenho de aquecimento: o crossfade do Coil só começa no primeiro desenho.
        val view = rule.activity.window.decorView
        val w = if (view.width > 0) view.width else 780
        val h = if (view.height > 0) view.height else 1688
        view.draw(Canvas(Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)))
        ShadowLooper.idleMainLooper(800, TimeUnit.MILLISECONDS)
        rule.waitForIdle()
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bitmap))
        File(outDir, "$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun screen(
        media: List<MediaItem> = fakeMedia(),
        tab: MainTab = MainTab.PHOTOS,
        mode: ViewMode = ViewMode.GRID,
        columns: Int = 3,
        list: ListSize = ListSize.MEDIUM,
        level: Int = 1,
        album: String? = null,
        viewer: Long? = null,
        sidebar: Boolean = false,
        style: GalleryStyle = GalleryStyle.MODERN,
        albumPanel: Boolean = false
    ) = show {
        var currentStyle by remember { mutableStateOf(style) }
        GalleryScreen(
            hasPermission = true, loaded = true, mediaList = media,
            favorites = setOf(2L), onToggleFavorite = {}, onRequestPermission = {},
            initialTab = tab, initialMode = mode, initialColumns = columns,
            initialListSize = list, initialAlbumLevel = level,
            initialAlbumName = album, initialViewerId = viewer,
            initialSidebarExpanded = sidebar,
            style = currentStyle, onStyleChange = { currentStyle = it },
            initialAlbumPanel = albumPanel
        )
    }

    @Test fun grade3() { screen(); shot("01_grade_3") }
    @Test fun grade5() { screen(columns = 5); shot("02_grade_5") }
    @Test fun listaP() { screen(mode = ViewMode.LIST, list = ListSize.SMALL); shot("03_lista_P") }
    @Test fun listaM() { screen(mode = ViewMode.LIST, list = ListSize.MEDIUM); shot("04_lista_M") }
    @Test fun listaG() { screen(mode = ViewMode.LIST, list = ListSize.LARGE); shot("05_lista_G") }
    @Test fun feed() { screen(mode = ViewMode.FEED); shot("06_feed") }
    @Test fun espiral() { screen(mode = ViewMode.SPIRAL_TOP); shot("07_espiral_por_cima") }
    @Test fun albumsP() { screen(tab = MainTab.ALBUMS, level = 0); shot("09_albuns_P") }
    @Test fun albumsM() { screen(tab = MainTab.ALBUMS, level = 1); shot("10_albuns_M") }
    @Test fun albumsG() { screen(tab = MainTab.ALBUMS, level = 2); shot("11_albuns_G") }
    @Test fun albumAberto() { screen(tab = MainTab.ALBUMS, album = "Câmera"); shot("12_album_aberto") }
    @Test fun visualizador() { screen(viewer = 2L); shot("13_visualizador") }

    // ---------- Zoom no visualizador (vale para qualquer modo de exibição) ----------

    private fun zoomLabel() = rule.onAllNodesWithText("Zoom", substring = true).fetchSemanticsNodes()

    @Test
    fun visualizadorToqueDuploAmpliaEDeNovoVolta() {
        screen(viewer = 2L)
        assertTrue("foto inteira: sem indicador de zoom", zoomLabel().isEmpty())
        rule.onRoot().performTouchInput { doubleClick(center) }
        settle()
        rule.onNodeWithText("Zoom 3,0×").assertExists()
        shot("51_visualizador_com_zoom")
        rule.onRoot().performTouchInput { doubleClick(center) }
        settle()
        assertTrue("voltou a caber na tela", zoomLabel().isEmpty())
    }

    @Test
    fun visualizadorPincaAmpliaAteOMaximoEVolta() {
        screen(viewer = 2L)
        // Abrir os dedos (de 20 px para 740 px) amplia muito; repetir bate no teto: 4 px de tela por pixel da foto.
        repeat(2) {
            rule.onRoot().performTouchInput {
                pinch(
                    start0 = Offset(center.x - 10f, center.y), end0 = Offset(center.x - 370f, center.y),
                    start1 = Offset(center.x + 10f, center.y), end1 = Offset(center.x + 370f, center.y)
                )
            }
            settle()
        }
        rule.onNodeWithText("Zoom máximo", substring = true).assertExists()
        shot("52_visualizador_zoom_maximo")
        // Fechar os dedos reduz até a foto inteira.
        repeat(2) {
            rule.onRoot().performTouchInput {
                pinch(
                    start0 = Offset(center.x - 370f, center.y), end0 = Offset(center.x - 10f, center.y),
                    start1 = Offset(center.x + 370f, center.y), end1 = Offset(center.x + 10f, center.y)
                )
            }
            settle()
        }
        assertTrue("reduziu até a foto inteira", zoomLabel().isEmpty())
    }

    @Test
    fun visualizadorComAFotoInteiraAindaTrocaDeFotoArrastando() {
        screen(viewer = 2L)
        rule.onNodeWithText("2 de 48", substring = true).assertExists()
        rule.onRoot().performTouchInput { swipeLeft(durationMillis = 300) }
        settle()
        rule.onNodeWithText("3 de 48", substring = true).assertExists()
    }

    @Test
    fun visualizadorAmpliadoArrastaAFotoEMantemAMesmaFoto() {
        screen(viewer = 2L)
        rule.onRoot().performTouchInput { doubleClick(center) }
        settle()
        rule.onNodeWithText("Zoom 3,0×").assertExists()
        // Um dedo, com a foto ampliada, anda pela foto em vez de trocar de foto.
        rule.onRoot().performTouchInput {
            swipeLeft(startX = center.x + 200f, endX = center.x - 100f, durationMillis = 300)
        }
        settle()
        rule.onNodeWithText("2 de 48", substring = true).assertExists()
        rule.onNodeWithText("Zoom 3,0×").assertExists()
    }

    @Test
    fun visualizadorAmpliadoNaBordaPassaParaAProximaFoto() {
        screen(viewer = 2L)
        rule.onRoot().performTouchInput { doubleClick(center) }
        settle()
        // Arrastar bastante para a esquerda: primeiro a foto encosta na borda direita, depois o pager troca de foto.
        repeat(4) {
            rule.onRoot().performTouchInput {
                swipeLeft(startX = center.x + 300f, endX = center.x - 300f, durationMillis = 300)
            }
            settle()
        }
        assertTrue("saiu da foto 2", rule.onAllNodesWithText("2 de 48", substring = true).fetchSemanticsNodes().isEmpty())
        assertTrue("a foto seguinte abre inteira", zoomLabel().isEmpty())
    }

    @Test
    fun zoomFuncionaAoAbrirAFotoPeloTabuleiro() {
        screen(mode = ViewMode.BOARD, style = tw)
        tocarNaCartaDoTabuleiro(19)
        rule.onRoot().performTouchInput { doubleClick(center) }
        settle()
        rule.onNodeWithText("Zoom 3,0×").assertExists()
    }

    @Test
    fun zoomFuncionaAoAbrirAFotoPelaEspiral() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        tocarNaFotoDaEspiral(SpiralStyle.TORNADO, 1)
        rule.onRoot().performTouchInput { doubleClick(center) }
        settle()
        rule.onNodeWithText("Zoom 3,0×").assertExists()
    }

    /** Decodificador falso: um "arquivo" grande, preto, com um quadrado branco no meio (de 45% a 55% de cada lado). */
    private class BigPhotoRegions(private val side: Int = 2000) : RegionSource {
        private val bmp = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888).also {
            val c = Canvas(it)
            c.drawColor(AColor.BLACK)
            val p = Paint().apply { color = AColor.WHITE }
            c.drawRect(side * 0.45f, side * 0.45f, side * 0.55f, side * 0.55f, p)
        }
        var recycled = false
        override val width get() = side
        override val height get() = side
        override val isRecycled get() = recycled
        override fun decodeRegion(rect: Rect, sample: Int): Bitmap {
            val part = Bitmap.createBitmap(bmp, rect.left, rect.top, rect.width(), rect.height())
            return if (sample == 1) part else Bitmap.createScaledBitmap(part, rect.width() / sample, rect.height() / sample, false)
        }
        override fun recycle() { recycled = true }
    }

    private fun renderBitmap(): Bitmap {
        settle()
        val view = rule.activity.window.decorView
        val w = if (view.width > 0) view.width else 780
        val h = if (view.height > 0) view.height else 1688
        view.draw(Canvas(Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)))     // desenho de aquecimento
        ShadowLooper.idleMainLooper(300, TimeUnit.MILLISECONDS)
        rule.waitForIdle()
        return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { view.draw(Canvas(it)) }
    }

    @Test
    fun visualizadorAmpliadoDesenhaODetalheDoOriginalExatamenteNoLugar() {
        val regions = BigPhotoRegions()
        val original = TileSourceFactory.open
        TileSourceFactory.open = { _, _ -> TileSource(regions, rotation = 0) }
        try {
            screen(viewer = 2L)
            rule.onRoot().performTouchInput { doubleClick(center) }          // zoom 3x no centro da foto
            settle()
            var bitmap = renderBitmap()
            var tries = 0
            // O detalhe chega depois de a foto parar (espera curta + decodificação em outra thread).
            while (AColor.red(bitmap.getPixel(390, 844)) < 200 && tries++ < 30) {
                rule.mainClock.advanceTimeBy(200)
                Thread.sleep(50)
                bitmap = renderBitmap()
            }
            // Zoom 3x sobre uma foto de 780 px: o quadrado (10% da foto) vira 234 px, centrado em (390, 844).
            fun px(x: Int, y: Int) = bitmap.getPixel(x, y)
            assertTrue("centro: branco do detalhe", AColor.red(px(390, 844)) > 240 && AColor.blue(px(390, 844)) > 240)
            assertTrue("dentro do quadrado, perto da borda (+-110)", AColor.red(px(390 + 110, 844 - 110)) > 240)
            assertTrue("fora do quadrado (+-125): preto do detalhe, não o céu da miniatura",
                AColor.red(px(390 + 125, 844)) < 40 && AColor.green(px(390 + 125, 844)) < 40)
            assertTrue("fora do quadrado em y", AColor.red(px(390, 844 + 125)) < 40 && AColor.blue(px(390, 844 + 125)) < 40)
            assertTrue("e ainda mais longe, o resto do detalhe", AColor.red(px(60, 400)) < 40)
            shot("53_visualizador_detalhe_do_original")
            // Voltar à foto inteira descarta o detalhe: de novo a miniatura.
            rule.onRoot().performTouchInput { doubleClick(center) }
            settle()
            rule.mainClock.advanceTimeBy(500)
            val whole = renderBitmap()
            assertTrue("foto inteira: não é mais o preto do detalhe", AColor.red(whole.getPixel(390 + 300, 844)) > 40 || AColor.blue(whole.getPixel(390 + 300, 844)) > 40)
        } finally {
            TileSourceFactory.open = original
        }
    }

    @Test
    fun detalheDoOriginalAcompanhaOZoomEmTornoDoPontoTocado() {
        val original = TileSourceFactory.open
        TileSourceFactory.open = { _, _ -> TileSource(BigPhotoRegions(), rotation = 0) }
        try {
            screen(viewer = 2L)
            // Toque duplo em (500, 1000): o ponto da foto sob o dedo não sai do lugar, então o centro da foto
            // (e o quadrado branco) vai para (390 - 2 x 110, 844 - 2 x 156) = (170, 532).
            rule.onRoot().performTouchInput { doubleClick(Offset(500f, 1000f)) }
            settle()
            var bitmap = renderBitmap()
            var tries = 0
            while (AColor.red(bitmap.getPixel(170, 532)) < 200 && tries++ < 30) {
                rule.mainClock.advanceTimeBy(200)
                Thread.sleep(50)
                bitmap = renderBitmap()
            }
            fun px(x: Int, y: Int) = bitmap.getPixel(x, y)
            assertTrue("centro da foto deslocado: branco", AColor.red(px(170, 532)) > 240 && AColor.blue(px(170, 532)) > 240)
            assertTrue("borda de dentro (+-110)", AColor.red(px(170 - 110, 532 + 110)) > 240)
            assertTrue("fora do quadrado: preto do detalhe", AColor.red(px(170 + 125, 532)) < 40 && AColor.red(px(170, 532 - 125)) < 40)
            assertTrue("onde o quadrado NÃO está mais (centro da tela): preto", AColor.red(px(390, 844)) < 40)
        } finally {
            TileSourceFactory.open = original
        }
    }

    @Test
    fun visualizadorTocarUmaVezAindaEscondeAsBarras() {
        screen(viewer = 2L)
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.onRoot().performTouchInput { click(center) }
        rule.mainClock.advanceTimeBy(500)          // o toque espera um instante para não ser o começo de um toque duplo
        settle()
        assertTrue(rule.onAllNodesWithContentDescription("Detalhes da foto").fetchSemanticsNodes().isEmpty())
    }

    // ---------- Grade com barra lateral de pastas ----------

    @Test
    fun gradeTemBarraLateralRecolhida() {
        screen()
        rule.onNodeWithContentDescription("Expandir pastas").assertExists()
        rule.onNodeWithContentDescription("Pasta Todas as fotos", substring = true).assertExists()
        rule.onNodeWithContentDescription("Pasta Câmera", substring = true).assertExists()
        shot("22_grade_barra_recolhida")
    }

    @Test
    fun barraExpandidaMostraNomesEFechaAoTocarFora() {
        screen(sidebar = true)
        rule.onNodeWithText("Todas as fotos").assertExists()   // nomes só aparecem expandida
        rule.onNodeWithText("WhatsApp Images").assertExists()
        shot("23_grade_barra_expandida")
        // Toca na película do lado direito (o centro dela fica por baixo do painel aberto).
        rule.onNodeWithContentDescription("Fechar barra de pastas")
            .performTouchInput { click(Offset(width - 24f, height / 2f)) }
        settle()
        rule.onNodeWithContentDescription("Expandir pastas").assertExists()
        assertTrue(
            "ainda há texto da pasta:\n" + rule.onRoot().printToString(),
            rule.onAllNodesWithText("WhatsApp Images").fetchSemanticsNodes().isEmpty()
        )
    }

    @Test
    fun trocarDePastaPelaBarraTrocaAGradeERecolhe() {
        screen(sidebar = true)
        rule.onNodeWithContentDescription("Pasta Câmera", substring = true).performClick()
        settle()
        rule.onNodeWithText("21 itens").assertExists()                       // contagem da grade
        rule.onNodeWithContentDescription("Pasta Câmera, 21 itens, selecionada").assertExists()
        rule.onNodeWithContentDescription("Expandir pastas").assertExists()  // recolheu sozinha
        // Volta para todas as fotos sem sair da grade.
        rule.onNodeWithContentDescription("Expandir pastas").performClick()
        settle()
        rule.onNodeWithContentDescription("Pasta Todas as fotos", substring = true).performClick()
        settle()
        rule.onNodeWithText("48 itens").assertExists()
        shot("24_grade_depois_de_trocar_de_pasta")
    }

    // ---------- Linha do tempo / fluxo ----------

    @Test
    fun linhaDoTempoMostraMaisRecenteEmDestaque() {
        screen(mode = ViewMode.TIMELINE)
        rule.onNodeWithText("Mais recente").assertExists()
        // "Hoje" aparece na pílula flutuante e no cabeçalho do primeiro dia.
        assertTrue(rule.onAllNodesWithText("Hoje").fetchSemanticsNodes().size >= 2)
        shot("25_linha_do_tempo")
    }

    @Test
    fun linhaDoTempoRolaEVoltaAosMaisRecentes() {
        screen(mode = ViewMode.TIMELINE)
        assertTrue(rule.onAllNodesWithText("Mais recentes").fetchSemanticsNodes().isEmpty())
        repeat(2) {
            rule.onRoot().performTouchInput { swipeUp(startY = height * 0.85f, endY = height * 0.2f, durationMillis = 300) }
            settle()
        }
        rule.onNodeWithText("Mais recentes").assertExists()
        shot("26_linha_do_tempo_rolada")
        rule.onNodeWithText("Mais recentes").performClick()
        settle()
        assertTrue(rule.onAllNodesWithText("Mais recentes").fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun linhaDoTempoTocarNaFotoAbreOVisualizador() {
        screen(mode = ViewMode.TIMELINE)
        rule.onAllNodesWithContentDescription("IMG_2026_0001.jpg")[0].performClick()
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
    }

    // ---------- Estilo TouchWiz (Galeria do Galaxy S3, Android 4.1.2) ----------

    private val tw = GalleryStyle.TOUCHWIZ

    /** Fotos da espiral curva projetadas como o app faz, e o canto da área da espiral na tela. */
    private fun helixStage(style: SpiralStyle, position: Float = 0f): Pair<List<HelixTile>, Offset> {
        val bounds = rule.onNodeWithContentDescription("Espiral de fotos", substring = true)
            .fetchSemanticsNode().boundsInRoot
        val density = 2f   // xhdpi
        val k = minOf(bounds.width / (DESIGN_W * density), bounds.height / (DESIGN_H * density)).coerceIn(0.6f, 1.5f)
        val tiles = helixTiles(helixSpecFor(style), position, 48, bounds.width, bounds.height, density * k)
        return tiles to Offset(bounds.left, bounds.top)
    }

    @Test
    fun twEspiralTornadoTemFotosCurvasComMoldura() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        rule.onNodeWithContentDescription("Espiral de fotos, em foco: IMG_2026_0001.jpg").assertExists()
        rule.onNodeWithText("1 de 48 · Câmera", substring = true).assertExists()
        val (tiles, _) = helixStage(SpiralStyle.TORNADO)
        assertTrue("várias fotos visíveis", tiles.size > 20)
        shot("40_tw_espiral_tornado_curva")
    }

    @Test
    fun twEspiralPorCimaTambemEnrolaAsFotos() {
        screen(mode = ViewMode.SPIRAL_TOP, style = tw)
        rule.onNodeWithContentDescription("Espiral de fotos, em foco: IMG_2026_0001.jpg").assertExists()
        shot("41_tw_espiral_por_cima_curva")
    }

    @Test
    fun twEspiralArrastarGiraEMudaAFotoEmFoco() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        rule.onNodeWithText("1 de 48", substring = true).assertExists()
        rule.onRoot().performTouchInput { swipeUp(startY = height * 0.72f, endY = height * 0.40f, durationMillis = 400) }
        settle()
        shot("42_tw_espiral_tornado_depois_de_arrastar")
        assertTrue(rule.onAllNodesWithText("1 de 48", substring = true).fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun twEspiralTocarNaFotoEmFocoAbreOVisualizador() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        val (tiles, origin) = helixStage(SpiralStyle.TORNADO)
        val focus = tiles.first { it.index == 0 }
        rule.onRoot().performTouchInput { click(Offset(origin.x + focus.centerX, origin.y + focus.centerY)) }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
    }

    /** Um ponto dentro da foto [tile] que não está coberto por nenhuma outra (null se ela está toda tapada). */
    private fun visiblePoint(tiles: List<HelixTile>, tile: HelixTile): Offset? {
        for (fy in listOf(0.5f, 0.3f, 0.7f, 0.15f, 0.85f)) for (c in 1 until tile.columns - 1) {
            val x = tile.x(c, 0) + (tile.x(c, 1) - tile.x(c, 0)) * fy
            val y = tile.y(c, 0) + (tile.y(c, 1) - tile.y(c, 0)) * fy
            if (tiles.hit(x, y)?.index == tile.index) return Offset(x, y)
        }
        return null
    }

    private fun tocarNaFotoDaEspiral(style: SpiralStyle, index: Int) {
        val (tiles, origin) = helixStage(style)
        val tile = tiles.first { it.index == index }
        val p = visiblePoint(tiles, tile)
        assertTrue("a foto $index tem uma parte à vista", p != null)
        rule.onRoot().performTouchInput { click(Offset(origin.x + p!!.x, origin.y + p.y)) }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()   // visualizador em tela cheia
        rule.onNodeWithText("${index + 1} de 48", substring = true).assertExists()
    }

    @Test
    fun twEspiralTocarEmOutraFotoAbreEssaFoto() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        tocarNaFotoDaEspiral(SpiralStyle.TORNADO, 1)     // ao lado da em foco, de frente
        shot("44_tw_espiral_foto_aberta")
    }

    @Test
    fun twEspiralTocarNumaFotoDeCostasAbreEssaFoto() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        val (tiles, _) = helixStage(SpiralStyle.TORNADO)
        // Face de trás (espelhada) com alguma parte à vista: a que fica bem atrás da foto em foco está toda tapada por ela.
        val back = tiles.first { it.facing < -0.5f && it.index in 1..10 && visiblePoint(tiles, it) != null }
        tocarNaFotoDaEspiral(SpiralStyle.TORNADO, back.index)
    }

    @Test
    fun twEspiralPorCimaTocarEmQualquerFotoAbre() {
        screen(mode = ViewMode.SPIRAL_TOP, style = tw)
        tocarNaFotoDaEspiral(SpiralStyle.TOP, 3)
    }

    @Test
    fun twEspiralTocarPertoDaFotoNoVaoTambemAbre() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        val (tiles, origin) = helixStage(SpiralStyle.TORNADO)
        val focus = tiles.first { it.index == 0 }
        val mid = focus.columns / 2
        // 6 px acima da borda de cima da foto em foco: fora dela, mas a menos de um dedo de distância.
        val p = Offset(focus.x(mid, 0), focus.y(mid, 0) - 6f)
        assertTrue("fora da foto", tiles.hit(p.x, p.y)?.index != 0)
        rule.onRoot().performTouchInput { click(Offset(origin.x + p.x, origin.y + p.y)) }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
    }

    @Test
    fun twEspiralFiltraPorAlbum() {
        screen(mode = ViewMode.SPIRAL_TOP, style = tw)
        rule.onNodeWithContentDescription("Álbum da espiral: Todas as fotos").performClick()
        settle()
        rule.onNodeWithText("21 itens").performClick()
        settle()
        rule.onNodeWithText("1 de 21 · Câmera", substring = true).assertExists()
        shot("43_tw_espiral_album_camera")
    }

    // ---------- Modo inicial: espiral tornado ----------

    @Test
    fun appAbreNoEspiralTornadoNoVisualTouchWiz() {
        // Sem pedir um modo: é assim que o app abre.
        show {
            GalleryScreen(
                hasPermission = true, loaded = true, mediaList = fakeMedia(),
                favorites = emptySet(), onToggleFavorite = {}, onRequestPermission = {},
                style = tw
            )
        }
        rule.onNodeWithContentDescription("Espiral de fotos, em foco: IMG_2026_0001.jpg").assertExists()
        rule.onNodeWithText("Espiral tornado").assertExists()               // título da barra azul
        rule.onNodeWithText("1 de 48 · Câmera", substring = true).assertExists()
        shot("45_tw_abre_no_espiral_tornado")
    }

    @Test
    fun appAbreNoEspiralTornadoNoVisualModerno() {
        show {
            GalleryScreen(
                hasPermission = true, loaded = true, mediaList = fakeMedia(),
                favorites = emptySet(), onToggleFavorite = {}, onRequestPermission = {},
                style = GalleryStyle.MODERN
            )
        }
        rule.onNodeWithText("Espiral tornado").assertExists()               // chip do modo atual
        rule.onNodeWithText("Arraste para cima ou para baixo · toque para abrir").assertExists()
    }

    // ---------- Tabuleiro (cartas em pé) ----------

    /** Cartas do tabuleiro projetadas como o app faz, e o canto da área do tabuleiro na tela. */
    private fun boardStage(position: Float = 0f, count: Int = 48): Pair<List<HelixTile>, Offset> {
        val bounds = rule.onNodeWithContentDescription("Tabuleiro de fotos", substring = true)
            .fetchSemanticsNode().boundsInRoot
        val density = 2f   // xhdpi
        val k = minOf(bounds.width / (DESIGN_W * density), bounds.height / (DESIGN_H * density)).coerceIn(0.6f, 1.5f)
        val tiles = boardTiles(BoardDefault, position, count, bounds.width, bounds.height, density * k)
        return tiles to Offset(bounds.left, bounds.top)
    }

    /** Fileiras acima da de baixo nesta tela (a tela do teste é mais alta que o palco de projeto). */
    private fun boardSlotsOnScreen(): Int {
        val bounds = rule.onNodeWithContentDescription("Tabuleiro de fotos", substring = true)
            .fetchSemanticsNode().boundsInRoot
        val k = minOf(bounds.width / (DESIGN_W * 2f), bounds.height / (DESIGN_H * 2f)).coerceIn(0.6f, 1.5f)
        return BoardDefault.slotsFor(bounds.height, 2f * k)
    }

    /** Descrição do tabuleiro parado no começo, com [count] fotos. */
    private fun boardLabelAtTop(count: Int = 48) =
        "Tabuleiro de fotos, mostrando de 1 a ${minOf(count, (boardSlotsOnScreen() + 1) * 3)} de $count"

    private fun tocarNaCartaDoTabuleiro(index: Int) {
        val (tiles, origin) = boardStage()
        val tile = tiles.first { it.index == index }
        rule.onRoot().performTouchInput { click(Offset(origin.x + tile.centerX, origin.y + tile.centerY)) }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()   // visualizador em tela cheia
        rule.onNodeWithText("${index + 1} de 48", substring = true).assertExists()
    }

    @Test
    fun twTabuleiroMostraSeteFileirasDeTresEmPerspectiva() {
        screen(mode = ViewMode.BOARD, style = tw)
        rule.onNodeWithText("Tabuleiro").assertExists()                     // título da barra azul
        rule.onNodeWithContentDescription(boardLabelAtTop()).assertExists()
        val (tiles, _) = boardStage()
        val slots = boardSlotsOnScreen()
        assertTrue("pelo menos sete fileiras de 3 à vista", slots >= 6)
        assertTrue("fileiras de 3", tiles.count { it.offset in 0f..slots.toFloat() } == (slots + 1) * 3)
        shot("46_tw_tabuleiro")
    }

    @Test
    fun tabuleiroTambemExisteNoVisualModerno() {
        screen(mode = ViewMode.BOARD)
        rule.onNodeWithContentDescription(boardLabelAtTop()).assertExists()
        rule.onNodeWithContentDescription("Álbum do tabuleiro: Todas as fotos").assertExists()
        shot("47_tabuleiro_moderno")
    }

    @Test
    fun tabuleiroTocarNaCartaDeBaixoAbreAFoto() {
        screen(mode = ViewMode.BOARD, style = tw)
        tocarNaCartaDoTabuleiro(19)                 // fileira de baixo, no meio
        shot("48_tw_tabuleiro_foto_aberta")
    }

    @Test
    fun tabuleiroTocarNumaCartaDoFundoAbreEssaFoto() {
        screen(mode = ViewMode.BOARD, style = tw)
        tocarNaCartaDoTabuleiro(1)                  // fileira de cima, a mais longe
    }

    @Test
    fun tabuleiroTocarNoVaoPertoDaCartaTambemAbre() {
        screen(mode = ViewMode.BOARD, style = tw)
        val (tiles, origin) = boardStage()
        val card = tiles.first { it.index == 19 }
        val p = Offset(card.centerX, card.y(0, 0) - 6f)          // 6 px acima da carta: no vão entre fileiras
        assertTrue("fora das cartas", tiles.hit(p.x, p.y) == null)
        rule.onRoot().performTouchInput { click(Offset(origin.x + p.x, origin.y + p.y)) }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
    }

    @Test
    fun tabuleiroArrastarParaCimaRolaAsFileiras() {
        screen(mode = ViewMode.BOARD, style = tw)
        rule.onNodeWithContentDescription(boardLabelAtTop()).assertExists()
        val before = boardLabelAtTop()
        rule.onRoot().performTouchInput { swipeUp(startY = height * 0.80f, endY = height * 0.35f, durationMillis = 400) }
        settle()
        shot("49_tw_tabuleiro_depois_de_rolar")
        assertTrue("rolou", rule.onAllNodesWithContentDescription(before).fetchSemanticsNodes().isEmpty())
        // Depois de rolar, tocar numa carta abre a foto que está sob o dedo (não mais a de antes).
        val bounds = rule.onNodeWithContentDescription("Tabuleiro de fotos", substring = true).fetchSemanticsNode().boundsInRoot
        val density = 2f
        val k = minOf(bounds.width / (DESIGN_W * density), bounds.height / (DESIGN_H * density)).coerceIn(0.6f, 1.5f)
        val label = rule.onNodeWithContentDescription("Tabuleiro de fotos", substring = true)
            .fetchSemanticsNode().config[SemanticsProperties.ContentDescription].first()
        val top = Regex("mostrando de (\\d+) a").find(label)!!.groupValues[1].toInt()   // 1ª foto à vista
        val tiles = boardTiles(BoardDefault, ((top - 1) / 3).toFloat(), 48, bounds.width, bounds.height, density * k)
        val front = tiles.first { it.offset == boardSlotsOnScreen().toFloat() && it.index % 3 == 1 }
        rule.onRoot().performTouchInput { click(Offset(bounds.left + front.centerX, bounds.top + front.centerY)) }
        settle()
        rule.onNodeWithText("${front.index + 1} de 48", substring = true).assertExists()
    }

    @Test
    fun tabuleiroArrastarParaBaixoNoInicioNaoPassaDoComeco() {
        screen(mode = ViewMode.BOARD, style = tw)
        rule.onRoot().performTouchInput { swipeDown(startY = height * 0.35f, endY = height * 0.80f, durationMillis = 400) }
        settle()
        rule.onNodeWithContentDescription(boardLabelAtTop()).assertExists()
    }

    @Test
    fun tabuleiroFiltraPorAlbumEFicaEncostadoEmbaixoComPoucasFotos() {
        screen(mode = ViewMode.BOARD, style = tw)
        rule.onNodeWithContentDescription("Álbum do tabuleiro: Todas as fotos").performClick()
        settle()
        rule.onNodeWithText("6 itens").performClick()                       // "Família": 6 fotos = 2 fileiras
        settle()
        rule.onNodeWithText("Família (6)").assertExists()                    // título da barra TouchWiz
        rule.onNodeWithContentDescription("Tabuleiro de fotos, mostrando de 1 a 6 de 6").assertExists()
        shot("50_tw_tabuleiro_album_com_poucas_fotos")
    }

    @Test
    fun twMenuDoTituloTemTabuleiro() {
        screen(style = tw)
        rule.onNodeWithText("Fotos").performClick()
        settle()
        rule.onNodeWithText("Tabuleiro").performClick()
        settle()
        rule.onNodeWithContentDescription("Tabuleiro de fotos", substring = true).assertExists()
    }

    @Test
    fun menuDoVisualModernoTemTabuleiro() {
        screen()
        rule.onNodeWithText("Grade").performClick()
        settle()
        rule.onNodeWithText("Tabuleiro").performClick()
        settle()
        rule.onNodeWithContentDescription("Tabuleiro de fotos", substring = true).assertExists()
        rule.onNodeWithText("Deslize para rolar · toque para abrir").assertExists()
    }

    @Test
    fun twAlbunsTemRotulosNomeContagemESemNavegacaoDeBaixo() {
        screen(tab = MainTab.ALBUMS, style = tw)
        rule.onNodeWithText("Álbuns").assertExists()                       // título da barra azul
        rule.onNodeWithText("Câmera(21)").assertExists()                   // rótulo "Nome(n)"
        rule.onNodeWithText("Capturas de tela(7)").assertExists()
        rule.onNodeWithContentDescription("Abrir câmera").assertExists()          // ícone de câmera da barra
        rule.onNodeWithContentDescription("Desativar efeito 3D").assertExists()
        assertTrue(rule.onAllNodesWithText("Fotos").fetchSemanticsNodes().isEmpty())  // sem barra de baixo
        shot("30_tw_albuns")
    }

    @Test
    fun twAbrirAlbumMostraTituloComContagemEPainelDePastas() {
        screen(tab = MainTab.ALBUMS, style = tw)
        rule.onNodeWithText("Câmera(21)").performClick()
        settle()
        rule.onNodeWithText("Câmera (21)").assertExists()                  // título "Nome (n)"
        rule.onNodeWithContentDescription("Voltar").assertExists()
        rule.onNodeWithContentDescription("Apresentação de slides").assertExists()
        // Painel lateral de pastas: abre, mostra o álbum atual e troca de álbum na hora.
        rule.onNodeWithContentDescription("Mostrar pastas").performClick()
        settle()
        rule.onNodeWithContentDescription("Álbum Câmera, 21 itens, selecionado").assertExists()
        shot("31_tw_album_com_painel")
        rule.onNodeWithContentDescription("Álbum WhatsApp Images, 7 itens").performClick()
        settle()
        rule.onNodeWithText("WhatsApp Images (7)").assertExists()
        rule.onNodeWithContentDescription("Álbum WhatsApp Images, 7 itens, selecionado").assertExists()
        rule.onNodeWithContentDescription("Ocultar pastas").performClick()
        settle()
        rule.onNodeWithContentDescription("Mostrar pastas").assertExists()
    }

    @Test
    fun twMenuSuspensoDoTituloTrocaDeVisualizacao() {
        screen(style = tw)
        rule.onNodeWithText("Fotos").performClick()                         // título é o "spinner"
        settle()
        rule.onNodeWithText("Linha do tempo").assertExists()
        rule.onNodeWithText("Espiral tornado").assertExists()
        rule.onNodeWithText("Linha do tempo").performClick()
        settle()
        rule.onNodeWithText("Mais recente").assertExists()
        // De volta para álbuns pelo mesmo menu.
        rule.onNodeWithText("Linha do tempo").performClick()
        settle()
        rule.onNodeWithText("Álbuns").performClick()
        settle()
        rule.onNodeWithText("Câmera(21)").assertExists()
    }

    @Test
    fun twEspiraisTambemTemSeletorDeAlbum() {
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        rule.onNodeWithContentDescription("Álbum da espiral: Todas as fotos").assertExists()
        rule.onNodeWithContentDescription("Álbum da espiral: Todas as fotos").performClick()
        settle()
        rule.onNodeWithText("21 itens").performClick()
        settle()
        rule.onNodeWithText("Câmera (21)").assertExists()                  // título da barra TouchWiz
        rule.onNodeWithText("1 de 21 · Câmera", substring = true).assertExists()
    }

    @Test
    fun twGradeTemCameraSlidesEPainelDePastas() {
        screen(style = tw)
        rule.onNodeWithContentDescription("Abrir câmera").assertExists()
        rule.onNodeWithContentDescription("Apresentação de slides").assertExists()
        rule.onNodeWithContentDescription("Mostrar pastas").assertExists()
        shot("32_tw_grade")
    }

    @Test
    fun twTrocaEntreOVisualTouchWizEOModerno() {
        screen(style = tw)
        rule.onNodeWithText("Fotos").performClick()
        settle()
        rule.onNodeWithText("Visual moderno").performClick()
        settle()
        rule.onNodeWithText("Galeria").assertExists()                       // título do visual moderno
        rule.onNodeWithText("Grade").performClick()                         // chip de modo
        settle()
        rule.onNodeWithText("Visual TouchWiz (Jelly Bean)").performClick()
        settle()
        rule.onNodeWithContentDescription("Abrir câmera").assertExists()          // voltou ao TouchWiz
    }

    @Test
    fun twApresentacaoDeSlidesAvancaSozinhaESePausaAoTocar() {
        screen(style = tw)
        rule.mainClock.autoAdvance = false
        rule.onNodeWithContentDescription("Apresentação de slides").performClick()
        rule.mainClock.advanceTimeBy(5000)          // cada slide fica 4,5 s: aqui já passou para o segundo
        rule.mainClock.autoAdvance = true
        rule.onRoot().performTouchInput { click(center) }   // pausa e mostra as barras
        rule.mainClock.advanceTimeBy(500)                   // o toque espera um instante (toque duplo é zoom)
        settle()
        rule.onNodeWithContentDescription("Iniciar apresentação").assertExists()
        rule.onNodeWithText("2 de 48", substring = true).assertExists()   // avançou da foto 1 para a 2
    }

    @Test
    fun twEntradaEmMuroTransformaAsCapasEDepoisAsEndireita() {
        // Com as animações ligadas, as capas entram inclinadas/menores e terminam planas.
        android.provider.Settings.Global.putFloat(
            ApplicationProvider.getApplicationContext<Context>().contentResolver,
            android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f
        )
        rule.mainClock.autoAdvance = false
        screen(tab = MainTab.ALBUMS, style = tw)
        val inicio = rule.onNodeWithText("Câmera(21)").fetchSemanticsNode().boundsInRoot
        rule.mainClock.autoAdvance = true
        settle()
        val fim = rule.onNodeWithText("Câmera(21)").fetchSemanticsNode().boundsInRoot
        println("MURO inicio=$inicio fim=$fim")
        assertTrue("o muro deveria mudar a posição/tamanho durante a entrada", inicio != fim)
        rule.onNodeWithText("Câmera(21)").performClick()    // continua clicável depois da animação
        settle()
        rule.onNodeWithText("Câmera (21)").assertExists()
    }

    @Test
    fun semPermissao() {
        show {
            GalleryScreen(
                hasPermission = false, loaded = false, mediaList = emptyList(),
                favorites = emptySet(), onToggleFavorite = {}, onRequestPermission = {}
            )
        }
        rule.onNodeWithText("Conceder acesso").assertExists()
        shot("14_sem_permissao")
    }

    @Test
    fun espiralArrastando() {
        screen(mode = ViewMode.SPIRAL_TOP)
        rule.onNodeWithText("1 de 48 · Câmera", substring = true).assertExists()
        rule.onRoot().performTouchInput { swipeUp(startY = height * 0.72f, endY = height * 0.32f, durationMillis = 400) }
        settle()
        shot("08_espiral_por_cima_depois_de_arrastar")
        // A posição mudou (o cartão não está mais na primeira foto).
        assertTrue(rule.onAllNodesWithText("1 de 48", substring = true).fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun menuTrocaDeModo() {
        screen()
        // Abre o menu pelo botão do modo atual: aparecem os dois modos de espiral.
        rule.onNodeWithText("Grade").performClick()
        settle()
        rule.onNodeWithText("Espiral por cima").assertExists()
        rule.onNodeWithText("Espiral tornado").assertExists()
        rule.onNodeWithText("Espiral por cima").performClick()
        settle()
        rule.onNodeWithText("Arraste para girar · toque para abrir").assertExists()
        // Troca para o tornado pelo mesmo menu.
        rule.onNodeWithText("Espiral por cima").performClick()
        settle()
        rule.onNodeWithText("Espiral tornado").performClick()
        settle()
        rule.onNodeWithText("Arraste para cima ou para baixo · toque para abrir").assertExists()
    }

    @Test fun espiralTornado() { screen(mode = ViewMode.SPIRAL_TORNADO); shot("18_espiral_tornado") }

    @Test
    fun tornadoArrastarParaCimaSobeAsFotos() {
        screen(mode = ViewMode.SPIRAL_TORNADO)
        rule.onNodeWithText("1 de 48", substring = true).assertExists()
        rule.onRoot().performTouchInput { swipeUp(startY = height * 0.72f, endY = height * 0.40f, durationMillis = 400) }
        settle()
        shot("19_espiral_tornado_depois_de_arrastar")
        assertTrue(rule.onAllNodesWithText("1 de 48", substring = true).fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun tornadoTocarNaFotoEmFocoAbreOVisualizador() {
        screen(mode = ViewMode.SPIRAL_TORNADO)
        val center = rule.onAllNodesWithContentDescription("IMG_2026_0001.jpg")[0].fetchSemanticsNode().boundsInRoot.center
        rule.onRoot().performTouchInput { click(center) }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
    }

    @Test
    fun tornadoTocarEmOutraFotoAbreEssaFoto() {
        screen(mode = ViewMode.SPIRAL_TORNADO)
        // A 2ª foto aparece logo abaixo/à direita da foto em foco. Fotos sobrepostas: vence a que está mais à frente.
        val b = rule.onAllNodesWithContentDescription("IMG_2026_0002.jpg")[0].fetchSemanticsNode().boundsInRoot
        val visiblePart = Offset(b.right - 20f, b.bottom - 20f)   // canto que não fica atrás da foto em foco
        rule.onRoot().performTouchInput { click(visiblePart) }
        settle()
        // Abre direto a foto tocada (não só a traz para a frente): o visualizador mostra "2 de 48".
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.onNodeWithText("2 de 48", substring = true).assertExists()
    }

    @Test
    fun espiralPorCimaFiltraPorAlbum() {
        screen(mode = ViewMode.SPIRAL_TOP)
        rule.onNodeWithContentDescription("Álbum da espiral: Todas as fotos").performClick()
        settle()
        rule.onNodeWithText("21 itens").performClick()   // item "Câmera" do menu
        settle()
        rule.onNodeWithText("1 de 21 · Câmera", substring = true).assertExists()
        rule.onNodeWithContentDescription("Álbum da espiral: Câmera").assertExists()
        shot("20_espiral_por_cima_album_camera")
    }

    @Test
    fun tornadoFiltraPorAlbumEVoltaParaTodas() {
        screen(mode = ViewMode.SPIRAL_TORNADO)
        rule.onNodeWithContentDescription("Álbum da espiral: Todas as fotos").performClick()
        settle()
        rule.onNodeWithText("21 itens").performClick()
        settle()
        rule.onNodeWithText("1 de 21 · Câmera", substring = true).assertExists()
        // Volta para todas as fotos pelo mesmo seletor.
        rule.onNodeWithContentDescription("Álbum da espiral: Câmera").performClick()
        settle()
        rule.onNodeWithText("Todas as fotos").performClick()
        settle()
        rule.onNodeWithText("1 de 48", substring = true).assertExists()
        shot("21_espiral_tornado_todas_as_fotos")
    }

    @Test
    fun albumAbertoPelaAbaDeAlbunsTambemFiltraAEspiral() {
        // Álbum aberto pela aba Álbuns: ao escolher "Todas as fotos" na espiral, volta para a aba Fotos.
        screen(tab = MainTab.ALBUMS, mode = ViewMode.SPIRAL_TORNADO, album = "Câmera")
        rule.onNodeWithText("1 de 21 · Câmera", substring = true).assertExists()
        rule.onNodeWithContentDescription("Álbum da espiral: Câmera").performClick()
        settle()
        rule.onNodeWithText("Todas as fotos").performClick()
        settle()
        rule.onNodeWithText("1 de 48", substring = true).assertExists()
    }

    @Test
    fun tocarNaFotoAbreVisualizadorEInfo() {
        screen()
        rule.onAllNodesWithContentDescription("IMG_2026_0001.jpg")[0].performClick()
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.onNodeWithContentDescription("Detalhes da foto").performClick()
        settle()
        rule.onNodeWithText("Resolução").assertExists()
        shot("15_visualizador_detalhes")
    }

    @Test
    fun selecionaTamanhoDaLista() {
        screen(mode = ViewMode.LIST)
        rule.onNodeWithText("G").performClick()
        settle()
        shot("16_lista_trocada_para_G")
    }

    // ==========================================
    // Versão 2: seleção, favoritos, lixeira, globo, gestos, vídeo, slides, dados da câmera e transições
    // ==========================================

    /** Um "aparelho" de mentira: a galeria lê dele e as ações o modificam, como o MediaStore faria. */
    private inner class World(initial: List<MediaItem> = fakeMedia()) {
        var media by mutableStateOf(initial)
        var favorites by mutableStateOf(setOf(2L))
        var trash by mutableStateOf(emptyList<MediaItem>())
        var version by mutableIntStateOf(0)
        val log = mutableListOf<String>()

        private fun ids(items: List<MediaItem>) = items.map { it.id }.sorted().joinToString(",")

        fun actions(canTrash: Boolean = true) = GalleryActions(
            canTrash = canTrash,
            share = { log.add("compartilhar ${ids(it)}") },
            delete = { items ->
                log.add("excluir ${ids(items)}")
                val inThirtyDays = System.currentTimeMillis() + 30 * 86_400_000L - 60_000L
                trash = items.map { it.copy(expiresMillis = inThirtyDays) } + trash
                media = media.filter { m -> items.none { it.id == m.id } }
                version++
            },
            restore = { items ->
                log.add("restaurar ${ids(items)}")
                media = (media + items.map { it.copy(expiresMillis = 0L) }).sortedByDescending { it.dateMillis }
                trash = trash.filter { t -> items.none { it.id == t.id } }
                version++
            },
            deleteForever = { items ->
                log.add("apagar ${ids(items)}")
                trash = trash.filter { t -> items.none { it.id == t.id } }
                version++
            },
            loadTrash = { trash }
        )

        fun open(
            mode: ViewMode = ViewMode.GRID, style: GalleryStyle = GalleryStyle.TOUCHWIZ, viewer: Long? = null,
            tab: MainTab = MainTab.PHOTOS, canTrash: Boolean = true
        ) = show {
            var currentStyle by remember { mutableStateOf(style) }
            val actions = remember { actions(canTrash) }
            GalleryScreen(
                hasPermission = true, loaded = true, mediaList = media,
                favorites = favorites,
                onToggleFavorite = { id -> favorites = if (id in favorites) favorites - id else favorites + id },
                onRequestPermission = {}, initialTab = tab, initialMode = mode, initialViewerId = viewer,
                style = currentStyle, onStyleChange = { currentStyle = it },
                actions = actions, mediaVersion = version
            )
        }
    }

    private fun back() {
        rule.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }
        settle()
    }

    private fun photo(n: Int) = rule.onNodeWithContentDescription("IMG_2026_%04d.jpg".format(n))

    private fun has(description: String, substring: Boolean = false) =
        rule.onAllNodesWithContentDescription(description, substring = substring).fetchSemanticsNodes().isNotEmpty()

    private fun hasText(text: String, substring: Boolean = false) =
        rule.onAllNodesWithText(text, substring = substring).fetchSemanticsNodes().isNotEmpty()

    // ---------- seleção ----------

    @Test
    fun segurarNumaFotoEntraNaSelecaoECompartilhaVarias() {
        val world = World()
        world.open()
        photo(1).performTouchInput { longClick() }
        settle()
        rule.onNodeWithText("1 selecionada").assertExists()
        photo(2).performClick()                                  // durante a seleção, o toque marca
        settle()
        rule.onNodeWithText("2 selecionadas").assertExists()
        assertTrue("não abriu o visualizador", !has("Detalhes da foto"))
        shot("60_selecao_na_grade")
        rule.onNodeWithContentDescription("Compartilhar selecionadas").performClick()
        settle()
        assertEquals(listOf("compartilhar 1,2"), world.log)
        assertTrue("compartilhar encerra a seleção", !hasText("selecionada", substring = true))
    }

    @Test
    fun excluirSelecionadasMandaParaALixeiraEElasSomemDaGrade() {
        val world = World()
        world.open(style = GalleryStyle.MODERN)
        photo(1).performTouchInput { longClick() }
        settle()
        photo(3).performClick()
        settle()
        rule.onNodeWithContentDescription("Mover selecionadas para a lixeira").performClick()
        settle()
        assertEquals(listOf("excluir 1,3"), world.log)
        assertTrue(!has("IMG_2026_0001.jpg") && !has("IMG_2026_0003.jpg"))
        assertTrue("sem nada marcado, a barra normal volta", !hasText("selecionada", substring = true))
        rule.onNodeWithText("46 itens").assertExists()
    }

    @Test
    fun semLixeiraOBotaoDizExcluir() {
        val world = World()
        world.open(canTrash = false)
        photo(1).performTouchInput { longClick() }
        settle()
        rule.onNodeWithContentDescription("Excluir selecionadas").assertExists()
        rule.onNodeWithText("1 selecionada").assertExists()
    }

    @Test
    fun voltarSaiDaSelecaoSemFecharNada() {
        World().open()
        photo(1).performTouchInput { longClick() }
        settle()
        back()
        assertTrue(!hasText("selecionada", substring = true))
        photo(1).performClick()                                  // o toque voltou a abrir
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
    }

    @Test
    fun favoritarSelecionadasCriaOAlbumFavoritos() {
        val world = World()
        world.open(tab = MainTab.ALBUMS)
        rule.onNodeWithText("★ Favoritos(1)").assertExists()     // o álbum virtual vem na frente
        rule.onNodeWithText("Câmera(21)").performClick()
        settle()
        photo(1).performTouchInput { longClick() }
        settle()
        photo(5).performClick()
        settle()
        rule.onNodeWithContentDescription("Favoritar selecionadas").performClick()
        settle()
        assertTrue(world.favorites.containsAll(setOf(1L, 2L, 5L)))
        back()                                                  // volta aos álbuns
        rule.onNodeWithText("★ Favoritos(3)").assertExists()
        rule.onNodeWithText("★ Favoritos(3)").performClick()
        settle()
        rule.onNodeWithText("★ Favoritos (3)").assertExists()
        shot("61_album_favoritos")
    }

    @Test
    fun segurarSelecionaTambemNasListasENaLinhaDoTempo() {
        val world = World()
        world.open(mode = ViewMode.LIST, style = GalleryStyle.MODERN)
        rule.onNodeWithText("IMG_2026_0002.jpg").performTouchInput { longClick() }
        settle()
        rule.onNodeWithText("1 selecionada").assertExists()
        rule.onNodeWithText("IMG_2026_0003.jpg").performClick()
        settle()
        rule.onNodeWithText("2 selecionadas").assertExists()
        shot("62_selecao_na_lista")
    }

    @Test
    fun segurarNaEspiralMarcaAFoto() {
        World().open(mode = ViewMode.SPIRAL_TORNADO)
        val (tiles, origin) = helixStage(SpiralStyle.TORNADO)
        val focus = tiles.first { it.index == 0 }
        rule.onRoot().performTouchInput { longClick(Offset(origin.x + focus.centerX, origin.y + focus.centerY)) }
        settle()
        rule.onNodeWithText("1 selecionada").assertExists()
        shot("63_selecao_na_espiral")
    }

    @Test
    fun segurarNoTabuleiroMarcaACarta() {
        World().open(mode = ViewMode.BOARD)
        val (tiles, origin) = boardStage()
        val card = tiles.first { it.index == 19 }
        rule.onRoot().performTouchInput { longClick(Offset(origin.x + card.centerX, origin.y + card.centerY)) }
        settle()
        rule.onNodeWithText("1 selecionada").assertExists()
        shot("64_selecao_no_tabuleiro")
    }

    // ---------- globo ----------

    /** Fotos do globo projetadas como o app faz (no começo: giro 0), e o canto da área do globo na tela. */
    private fun globeStage(count: Int = 48): Pair<List<GlobeTile>, Offset> {
        val bounds = rule.onNodeWithContentDescription("Globo de fotos", substring = true)
            .fetchSemanticsNode().boundsInRoot
        val density = 2f
        val k = minOf(bounds.width / (DESIGN_W * density), bounds.height / (DESIGN_H * density)).coerceIn(0.6f, 1.5f)
        val tiles = globeTiles(GlobeDefault, globeLayout(count), 0f, 0.16f, bounds.width, bounds.height, density * k)
        return tiles to Offset(bounds.left, bounds.top)
    }

    @Test
    fun globoApareceNoMenuEMostraAFotoMaisRecenteNaFrente() {
        screen(style = tw)
        rule.onNodeWithText("Fotos").performClick()
        settle()
        rule.onNodeWithText("Globo").performClick()
        settle()
        rule.onNodeWithContentDescription("Globo de fotos, em foco:", substring = true).assertExists()
        rule.onNodeWithContentDescription("Álbum do globo: Todas as fotos").assertExists()
        val layout = globeLayout(48)
        val focus = globeFocusIndex(layout, 0f)
        assertTrue("a foto em foco está na primeira coluna", focus < layout.rows)
        rule.onNodeWithText("${focus + 1} de 48", substring = true).assertExists()
        shot("65_tw_globo")
    }

    @Test
    fun globoNoVisualModernoETocarAbreAFotoTocada() {
        screen(mode = ViewMode.GLOBE)
        rule.onNodeWithText("Gire com o dedo · toque para abrir").assertExists()
        val (tiles, origin) = globeStage()
        val focus = globeFocusIndex(globeLayout(48), 0f)
        val other = tiles.last { it.front && it.index != focus && tiles.globeHit(it.centerX, it.centerY)?.index == it.index }
        rule.onRoot().performTouchInput { click(Offset(origin.x + other.centerX, origin.y + other.centerY)) }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.onNodeWithText("${other.index + 1} de 48", substring = true).assertExists()
    }

    @Test
    fun globoGiraComODedo() {
        screen(mode = ViewMode.GLOBE, style = tw)
        val before = globeFocusIndex(globeLayout(48), 0f) + 1
        rule.onNodeWithText("$before de 48", substring = true).assertExists()
        rule.onRoot().performTouchInput {
            swipeLeft(startX = center.x + 260f, endX = center.x - 260f, durationMillis = 500)
        }
        settle()
        assertTrue("girou para fotos mais antigas", !hasText("$before de 48", substring = true))
        shot("66_tw_globo_girado")
    }

    @Test
    fun segurarNoGloboMarcaAFotoEOToqueSeguinteMarcaOutra() {
        World().open(mode = ViewMode.GLOBE)
        val (tiles, origin) = globeStage()
        val front = tiles.filter { it.front && tiles.globeHit(it.centerX, it.centerY)?.index == it.index }.takeLast(2)
        rule.onRoot().performTouchInput { longClick(Offset(origin.x + front[1].centerX, origin.y + front[1].centerY)) }
        settle()
        rule.onNodeWithText("1 selecionada").assertExists()
        // A barra de seleção tem a mesma altura da barra normal: o globo não se move.
        rule.onRoot().performTouchInput { click(Offset(origin.x + front[0].centerX, origin.y + front[0].centerY)) }
        settle()
        rule.onNodeWithText("2 selecionadas").assertExists()
        shot("67_selecao_no_globo")
    }

    @Test
    fun globoComPoucasFotosNaoQuebra() {
        World(fakeMedia(3)).open(mode = ViewMode.GLOBE)
        rule.onNodeWithContentDescription("Globo de fotos, em foco:", substring = true).assertExists()
        shot("68_globo_com_tres_fotos")
    }

    // ---------- lixeira ----------

    @Test
    fun lixeiraPeloMenuMostraOPrazoERestaura() {
        val world = World()
        world.open()
        rule.onNodeWithText("Fotos").performClick()
        settle()
        rule.onNodeWithText("Lixeira").performClick()
        settle()
        rule.onNodeWithText("A lixeira está vazia").assertExists()
        rule.onNodeWithContentDescription("Fechar lixeira").performClick()
        settle()
        photo(1).performTouchInput { longClick() }
        settle()
        photo(2).performClick()
        settle()
        rule.onNodeWithContentDescription("Mover selecionadas para a lixeira").performClick()
        settle()
        rule.onNodeWithText("Fotos").performClick()
        settle()
        rule.onNodeWithText("Lixeira").performClick()
        settle()
        assertEquals(2, rule.onAllNodesWithText("30 dias").fetchSemanticsNodes().size)
        rule.onNodeWithText("Selecionar tudo").performClick()
        settle()
        shot("69_lixeira")
        rule.onNodeWithContentDescription("Restaurar selecionadas").performClick()
        settle()
        rule.onNodeWithText("A lixeira está vazia").assertExists()
        rule.onNodeWithContentDescription("Fechar lixeira").performClick()
        settle()
        rule.onNodeWithContentDescription("IMG_2026_0001.jpg").assertExists()
        assertEquals(listOf("excluir 1,2", "restaurar 1,2"), world.log)
    }

    @Test
    fun lixeiraApagaDeVezSoOQueFoiMarcado() {
        val world = World()
        world.trash = fakeMedia(3).map { it.copy(id = it.id + 100, expiresMillis = System.currentTimeMillis() + 86_000_000L) }
        world.open()
        rule.onNodeWithText("Fotos").performClick()
        settle()
        rule.onNodeWithText("Lixeira").performClick()
        settle()
        photo(1).performClick()                                  // na lixeira o toque marca
        settle()
        rule.onNodeWithContentDescription("Excluir definitivamente").performClick()
        settle()
        assertEquals(listOf("apagar 101"), world.log)
        assertEquals(2, world.trash.size)
        back()                                                   // nada marcado: voltar fecha a lixeira
        rule.onNodeWithContentDescription("Apresentação de slides").assertExists()
    }

    @Test
    fun semLixeiraOMenuNaoTemLixeira() {
        screen(style = tw)
        rule.onNodeWithText("Fotos").performClick()
        settle()
        rule.onNodeWithText("Globo").assertExists()
        assertTrue(!hasText("Lixeira"))
    }

    // ---------- visualizador ----------

    @Test
    fun arrastarParaBaixoFechaOVisualizador() {
        screen(viewer = 2L)
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.onRoot().performTouchInput { swipeDown(startY = height * 0.3f, endY = height * 0.75f, durationMillis = 250) }
        settle()
        assertTrue(!has("Detalhes da foto"))
        rule.onNodeWithContentDescription("IMG_2026_0001.jpg").assertExists()      // de volta à grade
    }

    @Test
    fun arrastarPoucoParaBaixoNaoFecha() {
        screen(viewer = 2L)
        rule.onRoot().performTouchInput {
            swipeDown(startY = height * 0.4f, endY = height * 0.47f, durationMillis = 600)
        }
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.onNodeWithText("2 de 48", substring = true).assertExists()
    }

    @Test
    fun comZoomArrastarParaBaixoAndaPelaFotoEmVezDeFechar() {
        screen(viewer = 2L)
        rule.onRoot().performTouchInput { doubleClick(center) }
        settle()
        rule.onRoot().performTouchInput { swipeDown(startY = height * 0.3f, endY = height * 0.75f, durationMillis = 250) }
        settle()
        rule.onNodeWithText("Zoom 3,0×").assertExists()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
    }

    @Test
    fun excluirPeloVisualizadorMostraAFotoVizinha() {
        val world = World()
        world.open(viewer = 2L)
        rule.onNodeWithText("2 de 48", substring = true).assertExists()
        rule.onNodeWithText("Lixeira").performClick()
        settle()
        assertEquals(listOf("excluir 2"), world.log)
        rule.onNodeWithText("2 de 47", substring = true).assertExists()     // a seguinte entrou no lugar
        rule.onNodeWithContentDescription("IMG_2026_0003.jpg").assertExists()
    }

    @Test
    fun excluirAUltimaFotoDaListaFechaOVisualizador() {
        val world = World(fakeMedia(1))
        world.open(viewer = 1L)
        rule.onNodeWithText("Lixeira").performClick()
        settle()
        assertTrue(!has("Detalhes da foto"))
        rule.onNodeWithText("Nenhuma foto ou vídeo encontrado").assertExists()
    }

    private fun withFakePlayer(block: (MutableList<FakePlayer>) -> Unit) {
        val original = VideoPlayers.create
        val players = mutableListOf<FakePlayer>()
        VideoPlayers.create = { FakePlayer().also { p -> players.add(p) } }
        try {
            block(players)
        } finally {
            VideoPlayers.create = original
        }
    }

    @Test
    fun videoTocaDentroDoAppEVoltarPrimeiroParaOVideo() = withFakePlayer { players ->
        screen(viewer = 4L)                                  // a 4ª é um vídeo
        rule.onNodeWithContentDescription("Reproduzir vídeo").performClick()
        settle()
        assertEquals(1, players.size)
        assertTrue("começou a tocar", players[0].playWhenReady)
        assertTrue("sem o botão grande por cima", !has("Reproduzir vídeo"))
        rule.onNodeWithContentDescription("Posição do vídeo").assertExists()
        rule.onNodeWithText("Compartilhar").assertExists()      // os botões continuam à mão
        rule.onNodeWithContentDescription("Pausar vídeo").performClick()
        settle()
        assertTrue("pausou", !players[0].playWhenReady)
        rule.onNodeWithContentDescription("Continuar vídeo").assertExists()
        rule.onNodeWithContentDescription("Silenciar").performClick()
        settle()
        rule.onNodeWithContentDescription("Ativar som").assertExists()
        // (Sem captura de tela aqui: o ambiente de teste não desenha a TextureView do vídeo.)
        back()                                               // primeiro volta do vídeo para a foto
        rule.onNodeWithContentDescription("Reproduzir vídeo").assertExists()
        rule.onNodeWithText("Compartilhar").assertExists()
        assertTrue("o reprodutor foi liberado", players[0].released)
        back()
        assertTrue("depois fecha o visualizador", !has("Detalhes da foto"))
    }

    @Test
    fun tocandoAsBarrasSomemSozinhasEOToqueAsTrazDeVolta() = withFakePlayer { players ->
        screen(viewer = 4L)
        rule.mainClock.autoAdvance = false
        rule.onNodeWithContentDescription("Reproduzir vídeo").performClick()
        rule.mainClock.advanceTimeBy(1000)
        rule.onNodeWithContentDescription("Pausar vídeo").assertExists()
        rule.mainClock.advanceTimeBy(3500)
        assertTrue("sumiram", !has("Pausar vídeo") && !hasText("Compartilhar"))
        rule.mainClock.autoAdvance = true
        rule.onNodeWithContentDescription("Vídeo IMG_2026_0004.jpg").performTouchInput { click(center) }
        settle()
        rule.onNodeWithContentDescription("Pausar vídeo").assertExists()
        assertTrue("o toque não pausa nem para o vídeo", players.single().playWhenReady && !players.single().released)
    }

    @Test
    fun deslizarSobreOVideoTrocaDeFotoEOEncerra() = withFakePlayer { players ->
        screen(viewer = 4L)
        rule.onNodeWithContentDescription("Reproduzir vídeo").performClick()
        settle()
        rule.onRoot().performTouchInput {
            swipe(Offset(width * 0.9f, height * 0.5f), Offset(width * 0.1f, height * 0.5f), durationMillis = 250)
        }
        settle()
        rule.onNodeWithText("5 de 48", substring = true).assertExists()
        assertTrue(players.single().released)
    }

    @Test
    fun arrastarOVideoParaBaixoFechaOVisualizador() = withFakePlayer { players ->
        screen(viewer = 4L)
        rule.onNodeWithContentDescription("Reproduzir vídeo").performClick()
        settle()
        rule.onRoot().performTouchInput { swipeDown(startY = height * 0.3f, endY = height * 0.75f, durationMillis = 250) }
        settle()
        assertTrue(!has("Detalhes da foto"))
        assertTrue(players.single().released)
    }

    @Test
    fun apresentacaoPeloVisualizadorAvancaEPausaNaFotoAtual() {
        screen(viewer = 2L)
        rule.mainClock.autoAdvance = false
        rule.onNodeWithContentDescription("Iniciar apresentação").performClick()
        rule.mainClock.advanceTimeBy(600)
        rule.onNodeWithContentDescription("Apresentação em andamento, toque para pausar").assertExists()
        assertTrue("sem barras durante a apresentação", !has("Fechar"))
        rule.mainClock.advanceTimeBy(SLIDE_MILLIS.toLong() + 1200L)
        val image = rule.activity.window.decorView.let { view ->
            Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888).also { view.draw(Canvas(it)) }
        }
        File(outDir, "71_apresentacao.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
        rule.mainClock.autoAdvance = true
        rule.onNodeWithContentDescription("Apresentação em andamento, toque para pausar").performTouchInput { click(center) }
        settle()
        rule.onNodeWithContentDescription("Iniciar apresentação").assertExists()
        rule.onNodeWithText("3 de 48", substring = true).assertExists()
    }

    @Test
    fun detalhesMostramCameraEExposicaoLidasDaFoto() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val file = File(context.cacheDir, "exif.jpg")
        file.outputStream().use { out ->
            Bitmap.createBitmap(64, 48, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 90, out)
        }
        android.media.ExifInterface(file.absolutePath).apply {
            setAttribute(android.media.ExifInterface.TAG_MAKE, "samsung")
            setAttribute(android.media.ExifInterface.TAG_MODEL, "GT-I9300")
            setAttribute(android.media.ExifInterface.TAG_F_NUMBER, "2.6")
            setAttribute(android.media.ExifInterface.TAG_EXPOSURE_TIME, "0.008")
            @Suppress("DEPRECATION")
            setAttribute(android.media.ExifInterface.TAG_ISO_SPEED_RATINGS, "80")
            setAttribute(android.media.ExifInterface.TAG_FOCAL_LENGTH, "37/10")
            saveAttributes()
        }
        val media = fakeMedia(2).mapIndexed { i, m -> if (i == 0) m.copy(uri = Uri.fromFile(file)) else m }
        screen(media = media, viewer = 1L)
        rule.onNodeWithContentDescription("Detalhes da foto").performClick()
        repeat(5) { settle() }
        rule.onNodeWithText("Samsung GT-I9300").assertExists()
        rule.onNodeWithText("f/2,6 · 1/125 s · ISO 80 · 3,7 mm").assertExists()
        shot("72_detalhes_com_camera")
    }

    // ---------- transição "herói" ----------

    private fun enableMotion() = android.provider.Settings.Global.putFloat(
        ApplicationProvider.getApplicationContext<Context>().contentResolver,
        android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f
    )

    private fun frame(name: String): Bitmap {
        val view = rule.activity.window.decorView
        val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bitmap))
        File(outDir, "$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return bitmap
    }

    @Test
    fun aMiniaturaCresceAteATelaCheiaEVolta() {
        enableMotion()
        screen(columns = 3)
        shot("73a_antes_de_tocar")                 // desenha as miniaturas, como numa tela de verdade
        rule.mainClock.autoAdvance = false
        photo(8).performClick()
        rule.waitForIdle()
        rule.mainClock.advanceTimeBy(HERO_MILLIS / 2L)
        frame("73_transicao_abrindo")
        rule.mainClock.autoAdvance = true
        settle()
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.mainClock.autoAdvance = false
        rule.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }
        rule.waitForIdle()
        rule.mainClock.advanceTimeBy(HERO_MILLIS / 2L)
        frame("74_transicao_fechando")
        rule.mainClock.autoAdvance = true
        settle()
        assertTrue(!has("Detalhes da foto"))
    }

    @Test
    fun aFotoSaiCurvaDaEspiralEVoltaParaLa() {
        enableMotion()
        rule.mainClock.autoAdvance = false
        screen(mode = ViewMode.SPIRAL_TORNADO, style = tw)
        rule.mainClock.advanceTimeBy(600)
        val (tiles, origin) = helixStage(SpiralStyle.TORNADO)
        val focus = tiles.first { it.index == 0 }
        rule.onRoot().performTouchInput { click(Offset(origin.x + focus.centerX, origin.y + focus.centerY)) }
        rule.mainClock.advanceTimeBy(HERO_MILLIS / 3L)
        frame("75_transicao_da_espiral")
        rule.mainClock.advanceTimeBy(HERO_MILLIS.toLong() * 2)
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        rule.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }
        rule.waitForIdle()
        rule.mainClock.advanceTimeBy(HERO_MILLIS * 3L / 4L)
        frame("76_transicao_de_volta_para_a_espiral")
        rule.mainClock.advanceTimeBy(HERO_MILLIS.toLong() * 2)
        assertTrue(!has("Detalhes da foto"))
    }

    @Test
    fun comAnimacoesDesligadasAbreDireto() {
        screen()
        rule.mainClock.autoAdvance = false
        photo(8).performClick()
        rule.waitForIdle()
        rule.mainClock.advanceTimeBy(100)
        rule.onNodeWithContentDescription("Detalhes da foto").assertExists()
        // Acima da foto, o preto do visualizador (no meio de uma transição ainda se veriam as miniaturas).
        val pixel = frame("77_abre_direto").getPixel(390, 300)
        assertTrue("fundo preto", AColor.red(pixel) < 12 && AColor.green(pixel) < 12 && AColor.blue(pixel) < 12)
        rule.mainClock.autoAdvance = true
    }
}

/** Reprodutor de mentira: guarda o que o app pediu, sem decodificar nada. */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
private class FakePlayer : androidx.media3.common.SimpleBasePlayer(android.os.Looper.getMainLooper()) {
    var released = false
    private var wanted = false

    override fun getState(): State = State.Builder()
        .setAvailableCommands(
            androidx.media3.common.Player.Commands.Builder().addAll(
                androidx.media3.common.Player.COMMAND_PLAY_PAUSE,
                androidx.media3.common.Player.COMMAND_PREPARE,
                androidx.media3.common.Player.COMMAND_SET_MEDIA_ITEM,
                androidx.media3.common.Player.COMMAND_RELEASE
            ).build()
        )
        .setPlayWhenReady(wanted, androidx.media3.common.Player.PLAY_WHEN_READY_CHANGE_REASON_USER_REQUEST)
        .build()

    override fun handleSetMediaItems(
        mediaItems: MutableList<androidx.media3.common.MediaItem>, startIndex: Int, startPositionMs: Long
    ): com.google.common.util.concurrent.ListenableFuture<*> = done()

    override fun handlePrepare(): com.google.common.util.concurrent.ListenableFuture<*> = done()

    override fun handleSetPlayWhenReady(playWhenReady: Boolean): com.google.common.util.concurrent.ListenableFuture<*> {
        wanted = playWhenReady
        return done()
    }

    override fun handleRelease(): com.google.common.util.concurrent.ListenableFuture<*> {
        released = true
        return done()
    }

    private fun done() = com.google.common.util.concurrent.Futures.immediateVoidFuture()
}
