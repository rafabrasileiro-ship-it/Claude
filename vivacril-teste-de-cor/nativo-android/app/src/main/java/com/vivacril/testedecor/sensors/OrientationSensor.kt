package com.vivacril.testedecor.sensors

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.vivacril.testedecor.astro.CameraPose
import kotlin.math.sqrt

/**
 * Orientação do aparelho: vetor de rotação (fusão giroscópio + acelerômetro + bússola) para saber para onde a câmera
 * aponta, e o giroscópio cru para medir o quanto o celular está se movendo (estabiliza a máscara).
 */
class OrientationSensor(context: Context) : SensorEventListener {
    private val sm = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val rotation = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
    private val gyro = sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE)
    private val matrix = FloatArray(9)
    @Volatile private var haveMatrix = false
    @Volatile var accuracy = SensorManager.SENSOR_STATUS_UNRELIABLE; private set
    /** Velocidade angular suavizada, rad/s. */
    @Volatile var motionRadPerSec = 0f; private set

    val hasRotation get() = rotation != null
    val hasGyroscope get() = gyro != null

    fun start() {
        rotation?.let { sm.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
        gyro?.let { sm.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME) }
    }

    fun stop() { sm.unregisterListener(this) }

    /** Para onde a câmera aponta agora, em norte VERDADEIRO (aplica a declinação magnética). Null sem sensor/leitura. */
    fun pose(declinationDeg: Double): CameraPose? =
        if (!haveMatrix) null else CameraPose.fromRotationMatrix(synchronized(matrix) { matrix.copyOf() }, declinationDeg)

    override fun onSensorChanged(e: SensorEvent) {
        when (e.sensor.type) {
            Sensor.TYPE_ROTATION_VECTOR -> {
                synchronized(matrix) { SensorManager.getRotationMatrixFromVector(matrix, e.values) }
                haveMatrix = true; accuracy = e.accuracy
            }
            Sensor.TYPE_GYROSCOPE -> {
                val w = sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2])
                motionRadPerSec = 0.7f * motionRadPerSec + 0.3f * w
            }
        }
    }

    override fun onAccuracyChanged(s: Sensor, a: Int) { if (s.type == Sensor.TYPE_ROTATION_VECTOR) accuracy = a }
}
