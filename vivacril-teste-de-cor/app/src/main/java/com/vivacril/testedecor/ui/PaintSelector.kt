package com.vivacril.testedecor.ui

import android.content.Context
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import com.vivacril.testedecor.data.PaintColor
import com.vivacril.testedecor.data.ProductLine

/** Seletor inferior: nome/LRV da cor, faixa de cores da linha e faixa de linhas (polegar alcança). */
class PaintSelector(ctx: Context) : LinearLayout(ctx) {
    var onChanged: ((ProductLine, PaintColor) -> Unit)? = null
    private var products: List<ProductLine> = emptyList()
    private var product: ProductLine? = null
    private var color: PaintColor? = null
    private val label = TextView(ctx).apply { setTextColor(Theme.TEXT); textSize = 14f; setPadding(ctx.dp(16), ctx.dp(6), ctx.dp(16), 0) }
    private val swatches = LinearLayout(ctx).apply { orientation = HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(12), 0, ctx.dp(12), 0) }
    private val chips = LinearLayout(ctx).apply { orientation = HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(12), 0, ctx.dp(12), 0) }

    init {
        orientation = VERTICAL
        addView(label)
        addView(HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false; addView(swatches) },
            LayoutParams(LayoutParams.MATCH_PARENT, ctx.dp(60)))
        addView(HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false; addView(chips) },
            LayoutParams(LayoutParams.MATCH_PARENT, ctx.dp(52)))
    }

    fun setCatalog(list: List<ProductLine>) {
        products = list
        chips.removeAllViews()
        list.forEach { p ->
            val chip = pill(context, p.shortName) { selectProduct(p) }
            chip.tag = p.id
            chips.addView(chip, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply { setMargins(context.dp(4), 0, context.dp(4), 0) })
        }
        if (list.isNotEmpty()) selectProduct(list.first())
    }

    fun current(): Pair<ProductLine, PaintColor>? = if (product != null && color != null) product!! to color!! else null

    private fun selectProduct(p: ProductLine) {
        product = p
        for (i in 0 until chips.childCount) {
            val c = chips.getChildAt(i) as TextView
            if (c.tag == p.id) setPillStyle(c, Theme.CHIP_ON, Theme.INK) else setPillStyle(c, Theme.CHIP_OFF, Theme.TEXT)
        }
        swatches.removeAllViews()
        p.colors.forEach { c ->
            val v = View(context).apply {
                tag = c
                background = rounded(c.argb, 24, context, Color.argb(160, 255, 255, 255), context.dp(1))
                setOnClickListener { selectColor(p, c) }
                contentDescription = c.name
            }
            swatches.addView(v, LayoutParams(context.dp(48), context.dp(48)).apply { setMargins(context.dp(4), context.dp(6), context.dp(4), context.dp(6)) })
        }
        selectColor(p, p.colors.first())
    }

    private fun selectColor(p: ProductLine, c: PaintColor) {
        color = c
        for (i in 0 until swatches.childCount) {
            val v = swatches.getChildAt(i)
            val on = v.tag === c
            v.background = rounded((v.tag as PaintColor).argb, 24, context, if (on) Color.WHITE else Color.argb(160, 255, 255, 255), context.dp(if (on) 3 else 1))
        }
        label.text = "${c.name} · LRV ${c.lrv}% · ${p.shortName}"
        onChanged?.invoke(p, c)
    }
}
