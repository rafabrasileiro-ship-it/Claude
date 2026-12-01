package com.vivacril.testedecor.segmentation

import android.content.Context
import org.tensorflow.lite.Interpreter
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel

/**
 * Segmentação semântica on-device (LiteRT/TFLite, CPU + XNNPACK).
 * Modelo: DeepLabV3+ MobileNetEdgeTPUv2-XS, ADE20K 32 classes, entrada 512x512 int8, saída = mapa de classes.
 * Classe 1 = "wall" (verificado empiricamente no modelo; ver README).
 */
class WallSegmenter(context: Context) : AutoCloseable {
    companion object {
        const val SIZE = 512
        const val WALL_CLASS = 1
        private const val MODEL = "models/wall_segmenter_ade20k_int8.tflite"
    }

    private val interpreter: Interpreter
    private val input = ByteBuffer.allocateDirect(SIZE * SIZE * 3).order(ByteOrder.nativeOrder())
    private val output = ByteBuffer.allocateDirect(SIZE * SIZE * 4).order(ByteOrder.nativeOrder())

    init {
        val fd = context.assets.openFd(MODEL)
        val map = FileInputStream(fd.fileDescriptor).channel.map(FileChannel.MapMode.READ_ONLY, fd.startOffset, fd.declaredLength)
        interpreter = Interpreter(map, Interpreter.Options().setNumThreads(4))
    }

    /** @param argb pixels 512x512 em pé. @return 1 = parede, 0 = outra coisa. */
    fun segment(argb: IntArray): ByteArray {
        input.rewind()
        for (p in argb) {
            input.put(((p shr 16 and 255) - 128).toByte())
            input.put(((p shr 8 and 255) - 128).toByte())
            input.put(((p and 255) - 128).toByte())
        }
        input.rewind(); output.rewind()
        interpreter.run(input, output)
        output.rewind()
        val f = output.asFloatBuffer()
        return ByteArray(SIZE * SIZE) { if (Math.round(f.get(it)) == WALL_CLASS) 1 else 0 }
    }

    override fun close() = interpreter.close()
}
