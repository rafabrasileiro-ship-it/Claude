package com.rafa.metalracing;

import android.os.Handler;
import android.os.HandlerThread;

/**
 * Fila de áudio: toda conversa com o serviço de som do Android (música, locutor, derrapagem) acontece numa thread só dela.
 * Se o serviço demorar ou cair, quem espera é o som: o jogo continua desenhando e a interface continua respondendo.
 */
final class Som {
    private static Handler fila;

    private static synchronized Handler fila() {
        if (fila == null) { HandlerThread t = new HandlerThread("som", android.os.Process.THREAD_PRIORITY_DEFAULT); t.start(); fila = new Handler(t.getLooper()); }
        return fila;
    }
    static void post(Runnable r) { post(r, 0); }
    /** Executa r na fila de áudio daqui a ms milissegundos. Uma falha do som nunca derruba o jogo. */
    static void post(Runnable r, long ms) { fila().postDelayed(() -> { try { r.run(); } catch (RuntimeException ignored) { } }, ms); }
}
