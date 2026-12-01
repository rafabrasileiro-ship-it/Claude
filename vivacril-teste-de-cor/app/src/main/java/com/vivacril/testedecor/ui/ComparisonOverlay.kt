package com.vivacril.testedecor.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration

/**
 * Camada transparente sobre o GL: desenha a cortina (linha branca + alça ◀ ▶) e trata os gestos:
 * arrastar a alça, toque curto (selecionar parede / calibrar), segurar (ver original), pincel.
 */
class ComparisonOverlay(ctx: Context) : View(ctx) {
    interface Listener {
        fun onSplit(x: Float)
        fun onTap(nx: Float, ny: Float)
        fun onHold(active: Boolean)
        fun onBrush(nx: Float, ny: Float)
    }

    var listener: Listener? = null
    var curtainVisible = true
        set(v) { field = v; invalidate() }
    var holdToCompare = false
    var brushActive = false
    var splitX = 0.5f
        set(v) { field = v.coerceIn(0.02f, 0.98f); invalidate() }

    private val slop = ViewConfiguration.get(ctx).scaledTouchSlop
    private val holdMs = 350L
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; strokeWidth = ctx.dp(2).toFloat() }
    private val knob = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; setShadowLayer(ctx.dp(4).toFloat(), 0f, 0f, Color.argb(120, 0, 0, 0)) }
    private val arrow = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#18181B") }
    private var downX = 0f; private var downY = 0f
    private var dragging = false; private var moved = false; private var holding = false
    private val holdRunnable = Runnable { if (!moved) { holding = true; listener?.onHold(true) } }

    override fun onDraw(c: Canvas) {
        if (!curtainVisible) return
        val x = splitX * width
        c.drawRect(x - line.strokeWidth / 2, 0f, x + line.strokeWidth / 2, height.toFloat(), line)
        val cy = height / 2f; val r = context.dp(22).toFloat()
        c.drawCircle(x, cy, r, knob)
        val a = r * 0.38f
        val l = Path().apply { moveTo(x - r * 0.25f, cy - a); lineTo(x - r * 0.25f - a, cy); lineTo(x - r * 0.25f, cy + a); close() }
        val rr = Path().apply { moveTo(x + r * 0.25f, cy - a); lineTo(x + r * 0.25f + a, cy); lineTo(x + r * 0.25f, cy + a); close() }
        c.drawPath(l, arrow); c.drawPath(rr, arrow)
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        val nx = (e.x / width).coerceIn(0f, 1f); val ny = (e.y / height).coerceIn(0f, 1f)
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = e.x; downY = e.y; moved = false; holding = false
                dragging = curtainVisible && !brushActive && Math.abs(e.x - splitX * width) < context.dp(40)
                if (brushActive) listener?.onBrush(nx, ny)
                else if (holdToCompare && !dragging) postDelayed(holdRunnable, holdMs)
            }
            MotionEvent.ACTION_MOVE -> {
                if (Math.abs(e.x - downX) > slop || Math.abs(e.y - downY) > slop) { moved = true; removeCallbacks(holdRunnable) }
                if (brushActive) listener?.onBrush(nx, ny)
                else if (dragging) { splitX = nx; listener?.onSplit(splitX) }
            }
            MotionEvent.ACTION_UP -> {
                removeCallbacks(holdRunnable)
                if (holding) listener?.onHold(false)
                else if (!moved && !dragging && !brushActive) listener?.onTap(nx, ny)
                holding = false; dragging = false
            }
            MotionEvent.ACTION_CANCEL -> { removeCallbacks(holdRunnable); if (holding) listener?.onHold(false); holding = false; dragging = false }
        }
        return true
    }
}
