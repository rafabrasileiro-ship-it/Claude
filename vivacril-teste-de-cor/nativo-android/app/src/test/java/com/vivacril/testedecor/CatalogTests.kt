package com.vivacril.testedecor

import com.vivacril.testedecor.color.ColorScience
import com.vivacril.testedecor.data.CatalogRepository
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class CatalogTests {
    private val products = CatalogRepository.parse(File("../../shared/assets/catalog/vivacril_catalog.json").readText())

    @Test fun hasTheTenLinesOfTheHandoff() {
        assertEquals(10, products.size)
        val names = products.map { it.name }
        listOf("Látex Acrílico Fosco", "Tinta Emborrachada", "Tinta Térmica Refletiva", "Cimento Queimado",
            "Arenatto Dubai – Pedras Naturais", "Arenatto Fosco e Cristal", "Arenatto Perolizado",
            "Grafiato Hidrorepelente", "Textura Acrílica Hidrorepelente", "Tinta para Pisos e Cimentados").forEach { assertTrue(it, it in names) }
    }
    @Test fun everyColorIsValid() {
        for (p in products) {
            assertTrue(p.id, p.colors.isNotEmpty())
            for (c in p.colors) {
                assertTrue("${p.id}/${c.name} hex", Regex("#[0-9A-F]{6}").matches(c.hex))
                assertTrue("${p.id}/${c.name} lrv", c.lrv in 0..100)
                assertTrue(c.lrvFraction in 0.05f..0.95f)
                assertEquals(3, c.rgb.size)
            }
        }
    }
    @Test fun siteColorsHaveLrvDerivedFromHex() {
        val cimento = products.first { it.id == "cimento-queimado" }
        for (c in cimento.colors) assertEquals(c.name, ColorScience.lrvFromHex(c.hex), c.lrv)
    }
    @Test fun texturedFinishesReferenceExistingTextures() {
        for (p in products) {
            if (p.shaderFinish == 0) assertNull(p.id, p.texture)
            else { assertNotNull(p.id, p.texture); assertTrue(p.texture, File("../../shared/assets/textures/${p.texture}").exists()) }
            assertTrue(p.shaderFinish in 0..5)
        }
    }
    @Test fun uniqueIds() = assertEquals(products.size, products.map { it.id }.toSet().size)
}
