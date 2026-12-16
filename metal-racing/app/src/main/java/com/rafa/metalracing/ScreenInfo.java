package com.rafa.metalracing;

/**
 * Medidas da tela do aparelho e área útil da interface.
 *
 * O jogo lê a resolução real (janela, densidade, recortes de câmera/barras do sistema) e calcula:
 *  - {@code dp}: tamanho de 1 dp lógico em pixels do buffer de desenho. Toda a interface é escrita em dp, então
 *    celulares de 360 dp de altura (Galaxy S9: 740×360 dp) e tablets recebem a mesma interface, só que em escalas diferentes;
 *  - a área útil ({@code ox, oy, uw, uh}): a tela menos recortes (notch), barras do sistema e uma folga até a borda física
 *    (cantos arredondados e bordas curvas, onde o toque falha). Menus e botões são desenhados só dentro dessa área;
 *  - um fator de redução quando a área útil é menor do que {@link #MIN_W}×{@link #MIN_H} dp, que é o menor tamanho
 *    para o qual todas as telas foram feitas. Assim nenhum botão fica fora da tela, mesmo em aparelhos pequenos ou com
 *    "tamanho da tela" aumentado nas configurações do Android.
 *
 * Esta classe não usa nenhuma API do Android (só números), então é testada na máquina de desenvolvimento com várias resoluções.
 */
final class ScreenInfo {
    /** Menor área útil (em dp lógicos) para a qual as telas foram dimensionadas. */
    static final float MIN_W = 560f, MIN_H = 296f;
    /** Folga até a borda física da tela, em dp. */
    static final float EDGE_DP = 18f;
    /** Opções de "tamanho da interface" (Configurações): automático, menor, maior. */
    static final float[] USER_SCALE = {1f, 0.85f, 1.3f};
    static final String[] USER_NAME = {"Automático", "Menor", "Maior"};

    // ---- entrada (px reais da tela, exceto buf*)
    int viewW, viewH;            // tamanho da janela na tela
    int bufW, bufH;              // tamanho do buffer de desenho (pode ser menor que a tela)
    float density = 1f;          // px reais por dp (DisplayMetrics.density)
    int cutL, cutT, cutR, cutB;  // recortes de câmera e barras do sistema visíveis
    float pref = 1f;             // preferência do jogador (USER_SCALE)

    // ---- saída (px do buffer)
    float ts = 1f;               // px do buffer por px real
    float dp = 1f;               // px do buffer por dp lógico, já com a redução
    float scale = 1f;            // redução aplicada (1 = nenhuma)
    float ox, oy, uw, uh;        // área útil da interface

    /** Calcula a saída a partir da entrada. */
    ScreenInfo compute() {
        ts = viewW > 0 ? bufW / (float) viewW : 1f;
        float base = Math.max(0.5f, density) * ts;                 // px do buffer por dp real
        float edge = EDGE_DP * base;
        float l = Math.max(0, cutL) * ts + edge, r = Math.max(0, cutR) * ts + edge;
        float t = Math.max(0, cutT) * ts + edge, b = Math.max(0, cutB) * ts + edge;
        // recortes absurdos (defeito do aparelho): usa só a folga
        if (bufW - l - r < bufW * 0.6f || bufH - t - b < bufH * 0.6f) { l = r = t = b = edge; }
        float aw = Math.max(1f, bufW - l - r), ah = Math.max(1f, bufH - t - b);
        float fit = Math.min(aw / (MIN_W * base), ah / (MIN_H * base));
        float cap = pref > 1f ? pref : 1.3f;                     // automático já amplia até 30% (celulares de ~6"); "maior" amplia mais, mas só se couber
        scale = Math.min(fit, cap);
        if (pref < 1f) scale = Math.min(scale, pref);            // "menor" encolhe sempre
        scale = Math.max(0.4f, scale);
        dp = base * scale;
        ox = l; oy = t; uw = aw; uh = ah;
        return this;
    }

    /** Tamanho da área útil em dp lógicos (já com a redução). */
    float uiWdp() { return uw / dp; }
    float uiHdp() { return uh / dp; }

    String describe() {
        return viewW + "x" + viewH + " px · " + Math.round(viewW / density) + "x" + Math.round(viewH / density) + " dp · densidade "
                + String.format(java.util.Locale.US, "%.2f", density) + " · buffer " + bufW + "x" + bufH
                + " · interface " + Math.round(uiWdp()) + "x" + Math.round(uiHdp()) + " dp (escala " + String.format(java.util.Locale.US, "%.2f", scale) + ")";
    }
}
