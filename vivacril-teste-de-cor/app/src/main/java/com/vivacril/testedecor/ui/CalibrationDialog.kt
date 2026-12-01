package com.vivacril.testedecor.ui

import android.app.AlertDialog
import android.content.Context

object CalibrationDialog {
    const val INSTRUCTIONS =
        "Calibrar luz: segure uma folha A4 branca encostada na parede e toque no centro da folha."

    fun show(ctx: Context, calibrated: Boolean, onStart: () -> Unit, onClear: () -> Unit) {
        val items = if (calibrated) arrayOf("Calibrar de novo", "Remover calibração") else arrayOf("Calibrar com folha branca")
        AlertDialog.Builder(ctx)
            .setTitle("Calibrar luz")
            .setMessage("Segure uma folha A4 branca encostada na parede, com a luz do cômodo ligada, e toque no centro da folha. " +
                "Isso ajusta a cor da luz e a intensidade para a tinta ficar integrada ao ambiente.")
            .setItems(items) { _, i -> if (i == 0) onStart() else onClear() }
            .setNegativeButton("Cancelar", null)
            .show()
    }
}
