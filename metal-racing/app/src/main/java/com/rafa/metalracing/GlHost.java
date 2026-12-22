package com.rafa.metalracing;

import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLSurface;
import android.view.Surface;

/**
 * Contexto OpenGL ES 3 do jogo e a janela onde a imagem 3D aparece. O contexto é um só e passa de mão em mão: a thread do jogo desenha
 * com ele e, durante os carregamentos, o empresta à thread de carga. A thread da interface só entrega e retira a janela.
 */
final class GlHost {
    private Surface win; private int ww, wh, gen, seen;      // janela entregue pela interface e quantas vezes ela mudou
    private EGLDisplay dpy = EGL14.EGL_NO_DISPLAY; private EGLConfig cfg; private EGLContext ctx = EGL14.EGL_NO_CONTEXT;
    private EGLSurface es = EGL14.EGL_NO_SURFACE, pb = EGL14.EGL_NO_SURFACE; private boolean onWin, live;
    int w, h;                                                // tamanho da janela em uso
    boolean lost;                                            // o sistema descartou o contexto: é preciso recriar tudo

    /** Thread da interface: janela nova (ou de outro tamanho). s nulo = vai ser destruída: espera a thread do jogo largá-la. */
    synchronized void window(Surface s, int w, int h) {
        win = s; ww = w; wh = h; gen++;
        if (s != null) return;
        long end = System.nanoTime() + 600_000_000L;
        while (live && es != EGL14.EGL_NO_SURFACE) {
            long ms = (end - System.nanoTime()) / 1_000_000L; if (ms <= 0) break;
            try { wait(ms); } catch (InterruptedException e) { break; }
        }
    }

    /** Cria o contexto. false = o aparelho não tem OpenGL ES 3. */
    boolean open() {
        try {
            dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); int[] v = new int[2];
            if (dpy == EGL14.EGL_NO_DISPLAY || !EGL14.eglInitialize(dpy, v, 0, v, 1)) return false;
            int[] at = {EGL14.EGL_RENDERABLE_TYPE, 0x40, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT | EGL14.EGL_PBUFFER_BIT, EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_NONE}, n = new int[1];
            EGLConfig[] c = new EGLConfig[64];
            if (!EGL14.eglChooseConfig(dpy, at, 0, c, 0, c.length, n, 0) || n[0] == 0) return false;
            int best = -1;   // 8 bits por cor, sem alfa, sem profundidade e sem amostras: o motor tem as próprias telas
            for (int i = 0; i < n[0]; i++) {
                if (get(c[i], EGL14.EGL_RED_SIZE) != 8) continue;
                int s = get(c[i], EGL14.EGL_ALPHA_SIZE) + get(c[i], EGL14.EGL_DEPTH_SIZE) + get(c[i], EGL14.EGL_STENCIL_SIZE) + 40 * get(c[i], EGL14.EGL_SAMPLES);
                if (best < 0 || s < best) { best = s; cfg = c[i]; }
            }
            if (cfg == null) cfg = c[0];
            ctx = EGL14.eglCreateContext(dpy, cfg, EGL14.EGL_NO_CONTEXT, new int[]{EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE}, 0);
            if (ctx == null || ctx == EGL14.EGL_NO_CONTEXT) return false;
            pb = EGL14.eglCreatePbufferSurface(dpy, cfg, new int[]{EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE}, 0);
            lost = false;
            return pb != null && pb != EGL14.EGL_NO_SURFACE;
        } catch (RuntimeException e) { return false; }
    }
    private int get(EGLConfig c, int a) { int[] v = new int[1]; EGL14.eglGetConfigAttrib(dpy, c, a, v, 0); return v[0]; }

    /** Ativa o contexto nesta thread sem janela (carregamentos). */
    synchronized boolean attach() { onWin = false; return dpy != EGL14.EGL_NO_DISPLAY && EGL14.eglMakeCurrent(dpy, pb, pb, ctx); }
    /** Solta o contexto desta thread. */
    synchronized void detach() { onWin = false; if (dpy != EGL14.EGL_NO_DISPLAY) EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); }

    /** Thread do jogo, uma vez por quadro: larga a janela que mudou ou foi retirada. */
    synchronized void poll() {
        if (gen == seen) return;
        seen = gen;
        if (es != EGL14.EGL_NO_SURFACE) {
            if (onWin) { EGL14.eglMakeCurrent(dpy, pb, pb, ctx); onWin = false; }
            EGL14.eglDestroySurface(dpy, es); es = EGL14.EGL_NO_SURFACE;
        }
        notifyAll();
    }
    /** A thread do jogo começou (true) ou vai terminar (false: solta a janela e o contexto). */
    synchronized void thread(boolean on) {
        live = on;
        if (!on) detach();
        if (!on && es != EGL14.EGL_NO_SURFACE) { EGL14.eglDestroySurface(dpy, es); es = EGL14.EGL_NO_SURFACE; }
        notifyAll();
    }

    /** Começa um quadro: contexto ativo na janela. false = não há janela agora. */
    synchronized boolean begin() {
        poll();
        if (win == null || !win.isValid()) return false;
        if (es == EGL14.EGL_NO_SURFACE) {
            try { es = EGL14.eglCreateWindowSurface(dpy, cfg, win, new int[]{EGL14.EGL_NONE}, 0); } catch (RuntimeException e) { es = EGL14.EGL_NO_SURFACE; }
            if (es == null || es == EGL14.EGL_NO_SURFACE) { es = EGL14.EGL_NO_SURFACE; return false; }
            w = ww; h = wh; onWin = false;
        }
        if (!onWin) { if (!EGL14.eglMakeCurrent(dpy, es, es, ctx)) { fail(); return false; } onWin = true; }
        return true;
    }
    /** Mostra o quadro. false = a janela ou o contexto se perdeu (veja lost). */
    boolean swap() {
        if (EGL14.eglSwapBuffers(dpy, es)) return true;
        synchronized (this) { fail(); }
        return false;
    }
    private void fail() {
        int e = EGL14.eglGetError();
        if (e == EGL14.EGL_CONTEXT_LOST) { lost = true; close(); return; }
        EGL14.eglMakeCurrent(dpy, pb, pb, ctx); onWin = false;
        if (es != EGL14.EGL_NO_SURFACE) { EGL14.eglDestroySurface(dpy, es); es = EGL14.EGL_NO_SURFACE; }
        notifyAll();
    }
    /** Encerra o contexto. */
    synchronized void close() {
        if (dpy == EGL14.EGL_NO_DISPLAY) return;
        EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); onWin = false;
        if (es != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, es);
        if (pb != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, pb);
        if (ctx != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(dpy, ctx);
        es = pb = EGL14.EGL_NO_SURFACE; ctx = EGL14.EGL_NO_CONTEXT; dpy = EGL14.EGL_NO_DISPLAY; notifyAll();
    }
}
