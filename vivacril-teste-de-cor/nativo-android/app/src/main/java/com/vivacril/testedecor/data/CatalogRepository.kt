package com.vivacril.testedecor.data

import android.content.Context
import org.json.JSONObject

object CatalogRepository {
    fun load(context: Context): List<ProductLine> =
        parse(context.assets.open("catalog/vivacril_catalog.json").bufferedReader().use { it.readText() })

    fun parse(json: String): List<ProductLine> {
        val arr = JSONObject(json).getJSONArray("products")
        return (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            val cs = o.getJSONArray("colors")
            ProductLine(
                id = o.getString("id"),
                name = o.getString("name"),
                category = o.getString("category"),
                finishType = o.getString("finishType"),
                shaderFinish = o.getInt("shaderFinish"),
                texture = if (o.isNull("texture")) null else o.getString("texture"),
                patternStrength = o.getDouble("patternStrength").toFloat(),
                patternScale = o.getDouble("patternScale").toFloat(),
                url = o.optString("url"),
                colors = (0 until cs.length()).map { j ->
                    val c = cs.getJSONObject(j)
                    PaintColor(c.getString("name"), c.getString("hex"), c.getInt("lrv"))
                },
            )
        }
    }
}
