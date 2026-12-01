package com.vivacril.testedecor.ui

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.TextView

/** Interface cromaticamente NEUTRA (handoff 1.2): evita contraste simultâneo sobre a cor da parede. */
object Theme {
    val HUD_BG = Color.argb(199, 0x18, 0x18, 0x1B)   // #18181B a 78%
    const val TEXT = Color.WHITE
    val SURFACE = Color.parseColor("#F5F5F5")
    val INK = Color.parseColor("#111827")
    val PRIMARY = Color.parseColor("#007A89")        // teal da marca (pele do manual): só em botões primários
    val WHATSAPP = Color.parseColor("#0B8441")
    val CHIP_OFF = Color.argb(60, 255, 255, 255)
    val CHIP_ON = Color.WHITE
}

fun Context.dp(v: Int): Int = (v * resources.displayMetrics.density + 0.5f).toInt()

fun rounded(color: Int, radiusDp: Int, ctx: Context, strokeColor: Int? = null, strokePx: Int = 0) =
    GradientDrawable().apply {
        setColor(color); cornerRadius = ctx.dp(radiusDp).toFloat()
        if (strokeColor != null) setStroke(strokePx, strokeColor)
    }

/** Botão/rótulo com alvo de toque mínimo de 48dp. */
fun pill(ctx: Context, text: String, bg: Int = Theme.CHIP_OFF, fg: Int = Theme.TEXT, onClick: (() -> Unit)? = null): TextView =
    TextView(ctx).apply {
        this.text = text; setTextColor(fg); textSize = 14f; typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.CENTER
        minHeight = ctx.dp(48); minimumHeight = ctx.dp(48)
        setPadding(ctx.dp(14), 0, ctx.dp(14), 0)
        background = rounded(bg, 24, ctx)
        if (onClick != null) setOnClickListener { onClick() }
        isClickable = onClick != null
    }

fun setPillStyle(v: TextView, bg: Int, fg: Int) { v.setTextColor(fg); v.background = rounded(bg, 24, v.context) }

fun View.show(visible: Boolean) { visibility = if (visible) View.VISIBLE else View.GONE }
