package com.vivacril.testedecor.ui

import android.app.AlertDialog
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.Switch
import android.widget.TextView
import com.vivacril.testedecor.sensors.NaturalLightController

/** Painel "Luz natural": dados ao vivo do sol/câmera, liga/desliga o efeito e simula outro horário do dia. */
object NaturalLightDialog {
    fun show(ctx: Context, c: NaturalLightController, onChange: () -> Unit) {
        val h = Handler(Looper.getMainLooper())
        val info = TextView(ctx).apply { textSize = 14f; setTextColor(Theme.INK); setPadding(0, 0, 0, ctx.dp(12)) }
        val sw = Switch(ctx).apply { text = "Aplicar luz natural na cor simulada"; isChecked = c.apply; setTextColor(Theme.INK); minHeight = ctx.dp(48) }
        val simLabel = TextView(ctx).apply { textSize = 14f; setTextColor(Theme.INK) }
        val seek = SeekBar(ctx).apply { max = 1439; progress = c.simMinuteOfDay ?: currentMinute() }
        fun label() { val m = c.simMinuteOfDay; simLabel.text = if (m == null) "Horário: agora" else String.format("Horário simulado: %02d:%02d", m / 60, m % 60) }
        val refresh = object : Runnable { override fun run() { info.text = c.details(c.snapshot()); h.postDelayed(this, 500) } }

        sw.setOnCheckedChangeListener { _, on -> c.apply = on; onChange() }
        seek.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(s: SeekBar, p: Int, fromUser: Boolean) { if (fromUser) { c.simMinuteOfDay = p; label(); onChange() } }
            override fun onStartTrackingTouch(s: SeekBar) {}
            override fun onStopTrackingTouch(s: SeekBar) {}
        })
        label()
        val body = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(20), ctx.dp(12), ctx.dp(20), 0)
            addView(info); addView(sw); addView(simLabel); addView(seek)
        }
        refresh.run()
        AlertDialog.Builder(ctx).setTitle("Luz natural").setView(body)
            .setNeutralButton("Voltar para agora") { _, _ -> c.simMinuteOfDay = null; onChange() }
            .setPositiveButton("Fechar", null)
            .setOnDismissListener { h.removeCallbacks(refresh) }
            .show()
    }

    private fun currentMinute(): Int = java.time.LocalTime.now().let { it.hour * 60 + it.minute }
}
