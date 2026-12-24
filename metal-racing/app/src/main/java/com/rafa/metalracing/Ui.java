package com.rafa.metalracing;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import java.util.HashMap;

/**
 * Peças da interface: cores, letras, painéis, botões, barras, imagens e animações de entrada.
 * Todas as medidas são em dp dentro da área útil (0..W, 0..H); {@link #begin} aplica a escala ao canvas.
 */
final class Ui {
    static final int BG = 0xFF0B0C0F, TXT = 0xFFE9EDF2, DIM = 0xFFA3ADBA, MUTE = 0xFF6B7683, ORANGE = 0xFFFF6A1A, AMBER = 0xFFFFB020, CYAN = 0xFF35C8FF, GREEN = 0xFF53E07A, RED = 0xFFFF4B4B, INK = 0xFF150A04, GLASS = 0xC20C0F14, LINE = 0x2EFFFFFF;
    static final int L = 0, C = 1, R = 2;                       // alinhamento
    static final int PRIMARY = 0, DARK = 1, OK = 2, DANGER = 3, BUY = 4, LOCKED = 5, ON = 6;   // tipos de botão
    private static final Paint.Align[] AL = {Paint.Align.LEFT, Paint.Align.CENTER, Paint.Align.RIGHT};
    private static final float CAP_T = .64f, CAP_S = .688f;     // altura das maiúsculas: Teko e Saira Condensed

    /** Sem animações de entrada nem carga em segundo plano (testes e fotos). */
    static boolean still;

    final GameView g; final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG), bp = new Paint(Paint.FILTER_BITMAP_FLAG);
    final Path path = new Path(); private final RectF rf = new RectF(); private final Rect rs = new Rect();
    final Typeface head, big, body, semi, bold;
    Canvas c; float W, H, L0, T0, R0, B0, dp = 1f;             // área útil e, em volta dela, as bordas da tela inteira
    float t, a = 1f;                                            // tempo desde que a tela abriu; opacidade geral
    boolean list; float scroll;                                 // desenhando dentro de uma lista rolada

    Ui(GameView g) {
        this.g = g; Typeface[] f = new Typeface[5]; String[] n = {"teko600", "teko700", "sairac500", "sairac600", "sairac700"};
        for (int i = 0; i < 5; i++) try { f[i] = Typeface.createFromAsset(g.act.getAssets(), "letras/" + n[i] + ".ttf"); } catch (RuntimeException e) { f[i] = i == 2 ? Typeface.DEFAULT : Typeface.DEFAULT_BOLD; }
        head = f[0]; big = f[1]; body = f[2]; semi = f[3]; bold = f[4];
    }

    // ------------------------------------------------------------------ quadro
    void begin(Canvas c, float dt) {
        this.c = c; dp = g.dp; W = g.W / dp; H = g.H / dp; L0 = -g.ox / dp; T0 = -g.oy / dp; R0 = (g.bufW - g.ox) / dp; B0 = (g.bufH - g.oy) / dp; t += dt; a = 1f; list = false;
        c.save(); c.translate(g.ox, g.oy); c.scale(dp, dp);
    }
    void end() { c.restore(); }
    /** Depois de uma falha no meio de uma tela: pilha e listas voltam ao começo. */
    void reset() { sp = 0; a = 1f; list = flat = inLab = false; scroll = 0f; p.setShader(null); p.setAlpha(255); }
    /** Há uma pergunta aberta por cima: a tela de baixo não recebe toques. */
    boolean mute;
    /** Nova tela: as animações de entrada recomeçam. */
    void enter() { t = 0f; }
    /** Avanço suave (0..1) de um elemento que entra com o atraso dado, em segundos. */
    float in(float delay) { if (still) return 1f; float k = Math.max(0f, Math.min(1f, (t - delay) / .32f)); k = 1f - k; return 1f - k * k * k; }
    private final float[] stack = new float[16]; private int sp;
    /** Elemento entrando: desliza de (dx, dy) até o lugar enquanto aparece. */
    void push(float dx, float dy, float delay) { float k = in(delay); stack[sp++] = a; a *= k; c.save(); c.translate(dx * (1f - k), dy * (1f - k)); }
    void pop() { c.restore(); a = stack[--sp]; }
    int col(int argb) { return a >= .999f ? argb : (int) ((argb >>> 24) * a + .5f) << 24 | argb & 0xFFFFFF; }
    static int alpha(int rgb, float k) { return (int) (Math.max(0f, Math.min(1f, k)) * 255f) << 24 | rgb & 0xFFFFFF; }
    static int mix(int x, int y, float k) { int o = 0; for (int s = 0; s < 32; s += 8) o |= (int) ((x >>> s & 255) * (1f - k) + (y >>> s & 255) * k + .5f) << s; return o; }

    // ------------------------------------------------------------------ formas
    Paint fill(int color) { p.setShader(null); p.setStyle(Paint.Style.FILL); p.setColor(col(color)); return p; }
    Paint line(int color, float w) { p.setShader(null); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w); p.setColor(col(color)); return p; }
    void rect(float x, float y, float w, float h, int color) { c.drawRect(x, y, x + w, y + h, fill(color)); }
    void round(float x, float y, float w, float h, float r, int color) { rf.set(x, y, x + w, y + h); c.drawRoundRect(rf, r, r, fill(color)); }
    /** Retângulo com dois cantos chanfrados (alto à esquerda e baixo à direita), a forma de todos os botões e painéis. */
    Path cut(float x, float y, float w, float h, float k) {
        path.rewind(); path.moveTo(x + k, y); path.lineTo(x + w, y); path.lineTo(x + w, y + h - k); path.lineTo(x + w - k, y + h); path.lineTo(x, y + h); path.lineTo(x, y + k); path.close(); return path;
    }
    void panel(float x, float y, float w, float h) { panel(x, y, w, h, GLASS, LINE); }
    void panel(float x, float y, float w, float h, int f, int l) {
        c.drawPath(cut(x, y, w, h, 9f), fill(f)); c.drawPath(path, line(l, 1f));
        rect(x + 9f, y, Math.min(46f, w * .4f), 1.6f, alpha(ORANGE, .9f));
    }
    private final HashMap<Long, LinearGradient> grads = new HashMap<>();
    /** Degradê de (0,0) a (x,y), guardado; quem usa translada o canvas. */
    LinearGradient grad(float x, float y, int c0, int c1) {
        long k = ((long) c0 * 31 + c1) * 1000003L + Math.round(x * 8f) * 4099L + Math.round(y * 8f); LinearGradient g = grads.get(k);
        if (g == null) { if (grads.size() > 160) grads.clear(); g = new LinearGradient(0, 0, x, y, c0, c1, Shader.TileMode.CLAMP); grads.put(k, g); }
        return g;
    }
    /** Área com degradê horizontal (gx ≠ 0) ou vertical. */
    void shade(float x, float y, float w, float h, boolean horizontal, int c0, int c1) {
        p.setStyle(Paint.Style.FILL); p.setColor(0xFF000000); p.setAlpha((int) (255 * a)); p.setShader(horizontal ? grad(w, 0, c0, c1) : grad(0, h, c0, c1));
        c.save(); c.translate(x, y); c.drawRect(0, 0, w, h, p); c.restore(); p.setShader(null); p.setAlpha(255);
    }
    private final HashMap<Integer, android.graphics.RadialGradient> halos = new HashMap<>();
    /** Mancha redonda que some nas bordas; a opacidade vem da cor. */
    void glow(float cx, float cy, float r, int color) {
        android.graphics.RadialGradient q = halos.get(color & 0xFFFFFF); if (q == null) { if (halos.size() > 24) halos.clear(); q = new android.graphics.RadialGradient(0f, 0f, 100f, new int[]{0xFF000000 | color, (color & 0xFFFFFF) | 0x73000000, color & 0xFFFFFF}, new float[]{0f, .45f, 1f}, Shader.TileMode.CLAMP); halos.put(color & 0xFFFFFF, q); }
        p.setStyle(Paint.Style.FILL); p.setColor(0xFF000000); p.setAlpha((int) ((color >>> 24) * a)); p.setShader(q); c.save(); c.translate(cx, cy); c.scale(r / 100f, r / 100f); c.drawCircle(0f, 0f, 100f, p); c.restore(); p.setShader(null); p.setAlpha(255);
    }
    void icon(int i, float cx, float cy, float size, int color) { Icon.draw(c, i, cx, cy, size, fill(color)); }

    // ------------------------------------------------------------------ texto
    float width(String s, float size, Typeface f) { tp.setTypeface(f); tp.setTextSize(size); return tp.measureText(s); }
    private boolean inLab;
    void text(String s, float x, float y, float size, int color, int al, Typeface f) {
        tp.setTypeface(f); tp.setTextSize(size); tp.setTextAlign(AL[al]); tp.setShader(null);
        if (g.probe != null) g.probe.text(s, x * dp, y * dp, size * dp, tp.measureText(s) * dp, AL[al], inLab, list);
        if (!flat) { tp.setColor(col(0xA0000000)); c.drawText(s, x + .7f, y + .9f, tp); }
        tp.setColor(col(color)); c.drawText(s, x, y, tp);
    }
    private boolean flat;   // sem sombra (letra escura sobre botão claro)
    void head(String s, float x, float y, float size, int color, int al) { text(s, x, y, size, color, al, head); }
    void body(String s, float x, float y, float size, int color, int al) { text(s, x, y, size, color, al, semi); }
    /** Texto que encolhe (até 60%) para caber em maxW; o que ainda não couber é cortado com reticências. */
    void fit(String s, float x, float y, float size, int color, int al, Typeface f, float maxW) {
        float w = width(s, size, f), k = w > maxW ? Math.max(.6f, maxW / w) : 1f;
        if (w * k > maxW + .3f) { tp.setTextSize(size * k); s = cutText(s, maxW); }
        text(s, x, y, size * k, color, al, f);
    }
    private String cutText(String s, float w) { if (tp.measureText(s) <= w) return s; int n = s.length(); while (n > 1 && tp.measureText(s.substring(0, n) + "…") > w) n--; return s.substring(0, n) + "…"; }
    float cap(Typeface f) { return f == head || f == big ? CAP_T : CAP_S; }
    /** Texto centrado na altura yc (pela altura das maiúsculas). */
    void mid(String s, float x, float yc, float size, int color, int al, Typeface f, float maxW) {
        float w = width(s, size, f); if (w > maxW) size *= Math.max(.6f, maxW / w);
        fit(s, x, yc + size * cap(f) * .5f, size, color, al, f, maxW);
    }
    final java.util.ArrayList<String> lines = new java.util.ArrayList<>();
    /** Quebra o texto em até max linhas de largura w (resultado em lines). */
    int wrap(String s, float w, float size, Typeface f, int max) {
        lines.clear(); tp.setTypeface(f); tp.setTextSize(size); String[] q = s.split(" "); StringBuilder b = new StringBuilder();
        for (int i = 0; i < q.length; i++) {
            int len = b.length(); if (len > 0) b.append(' '); b.append(q[i]);
            if (len > 0 && tp.measureText(b.toString()) > w) {
                b.setLength(len);
                if (lines.size() == max - 1) { for (int k = i; k < q.length; k++) b.append(' ').append(q[k]); lines.add(cutText(b.toString(), w)); return lines.size(); }
                lines.add(b.toString()); b.setLength(0); b.append(q[i]);
            }
        }
        if (b.length() > 0) lines.add(cutText(b.toString(), w));
        return lines.size();
    }
    /** Parágrafo; devolve a linha de base seguinte. */
    float para(String s, float x, float y, float w, float size, int color, int max) {
        int n = wrap(s, w, size, body, max); for (int i = 0; i < n; i++) { text(lines.get(i), x, y, size, color, L, body); y += size * 1.24f; } return y;
    }

    // ------------------------------------------------------------------ toque
    boolean tap(float x, float y, float w, float h) {
        float tx = g.tapX, ty = g.tapY; if (tx < 0 || mute) return false; tx /= dp; ty = ty / dp + (list ? scroll : 0f);
        if (tx >= x && tx <= x + w && ty >= y && ty <= y + h && (!list || ty - scroll >= listTop)) { g.tapX = -1; return true; }
        return false;
    }
    float listTop;
    boolean down(float x, float y, float w, float h) { if (!g.pressed || mute) return false; float px = g.pressX / dp, py = g.pressY / dp + (list ? scroll : 0f); return px >= x && px <= x + w && py >= y && py <= y + h; }

    // ------------------------------------------------------------------ botões
    private static final String GLYPH = "◀▶✓♪";
    private static final class Lab { String s; int lead = -1, trail = -1; }
    private final HashMap<String, Lab> labs = new HashMap<>();
    /** Separa os sinais do rótulo (◀ ▶ ▶▶ ✓ ♪ 🔒), que são desenhados como ícones. */
    private Lab lab(String s) {
        Lab q = labs.get(s); if (q != null) return q; if (labs.size() > 300) labs.clear(); q = new Lab(); String r = s;
        if (r.startsWith("🔒")) { q.lead = Icon.LOCK; r = r.substring("🔒".length()).trim(); }
        else if (r.startsWith("♪")) { q.lead = Icon.NOTE; r = r.substring(1).trim(); }
        else if (r.startsWith("◀")) { q.lead = Icon.LEFT; r = r.substring(1).trim(); }
        else if (r.startsWith("+ ")) { q.lead = Icon.PLUS; r = r.substring(2).trim(); }
        if (r.endsWith("▶▶")) { q.trail = Icon.NEXT; r = r.substring(0, r.length() - 2).trim(); }
        else if (r.endsWith("▶")) { q.trail = Icon.RIGHT; r = r.substring(0, r.length() - 1).trim(); }
        else if (r.endsWith("✓")) { q.trail = Icon.CHECK; r = r.substring(0, r.length() - 1).trim(); }
        q.s = r; labs.put(s, q); return q;
    }
    /** Só a lógica do botão (para cartões desenhados por quem chama): informa o teste, toca o som e diz se foi tocado. */
    boolean hit(String label, float x, float y, float w, float h) {
        boolean k = tap(x, y, w, h); if (g.probe != null) g.probe.button(label, x * dp, y * dp, w * dp, h * dp, list, k);
        if (k) g.audio.play(Race.SFX_CLICK); return k;
    }
    boolean btn(String label, float x, float y, float w, float h, int kind) { return btn(label, -1, x, y, w, h, kind); }
    boolean btn(String label, int icon, float x, float y, float w, float h, int kind) {
        boolean k = hit(label, x, y, w, h), dn = down(x, y, w, h); float cc = Math.min(8f, h * .24f); Lab q = lab(label);
        c.save(); if (dn) c.scale(.975f, .95f, x + w * .5f, y + h * .5f);
        int ink = TXT; boolean solid = kind == PRIMARY || kind == OK || kind == BUY || kind == ON;
        if (solid) {
            int c0 = kind == OK ? 0xFF6BE88E : kind == BUY ? 0xFFFFC94A : 0xFFFF8F38, c1 = kind == OK ? 0xFF1FA653 : kind == BUY ? 0xFFF08A0C : 0xFFEE4B0C; ink = INK;
            c.save(); c.translate(x, y); cut(0, 0, w, h, cc); p.setStyle(Paint.Style.FILL); p.setColor(0xFF000000); p.setAlpha((int) (255 * a)); p.setShader(grad(0, h, c0, c1)); c.drawPath(path, p); p.setShader(null); p.setAlpha(255);
            if (kind == PRIMARY && !still) {   // reflexo que atravessa o botão de tempos em tempos
                float s = ((float) (g.now % 3.6) / 3.6f * 2.6f - .4f) * (w + h); if (s > -h && s < w + h) { c.clipRect(cc * .5f, 0, w - cc * .5f, h); path.rewind(); path.moveTo(s, h); path.lineTo(s + 13f, h); path.lineTo(s + 13f + h * .5f, 0); path.lineTo(s + h * .5f, 0); path.close(); c.drawPath(path, fill(0x4DFFFFFF)); }
            }
            c.restore(); c.drawRect(x + cc, y, x + w, y + 1f, fill(0x66FFFFFF));
        } else {
            int f = kind == DANGER ? 0xC8380C10 : kind == LOCKED ? 0xB0101216 : 0xD0161A21, l = kind == DANGER ? 0x99FF5A5A : kind == LOCKED ? 0x1CFFFFFF : dn ? 0xCCFF6A1A : 0x38FFFFFF;
            c.drawPath(cut(x, y, w, h, cc), fill(dn ? mix(f, 0xFFFF6A1A, .18f) : f)); c.drawPath(path, line(l, 1f));
            ink = kind == DANGER ? 0xFFFF9A9A : kind == LOCKED ? MUTE : TXT;
        }
        // rótulo com os ícones, centrado
        if (icon < 0) icon = q.lead; float size = Math.min(27f, h * .60f), is = Math.min(22f, h * .50f), gap = q.s.isEmpty() ? 0f : 5f, ex = (icon >= 0 ? is + gap : 0f) + (q.trail >= 0 ? is * .8f + gap * .6f : 0f), room = w - 12f - ex, tw = q.s.isEmpty() ? 0f : width(q.s, size, head);
        if (tw > room) { float m = Math.max(.55f, room / tw); size *= m; tw *= m; }
        tw = Math.min(tw, room); float x0 = x + (w - tw - ex) * .5f, yc = y + h * .5f; flat = solid; inLab = true;
        if (icon >= 0) { Icon.draw(c, icon, x0 + is * .5f, yc, is, fill(solid ? ink : kind == LOCKED ? MUTE : kind == DANGER ? ink : AMBER)); x0 += is + gap; }
        if (!q.s.isEmpty()) fit(q.s, x0, yc + size * CAP_T * .5f, size, ink, L, head, room + .5f);
        if (q.trail >= 0) Icon.draw(c, q.trail, x0 + tw + gap * .6f + is * .4f, yc, is, fill(ink));
        flat = inLab = false; c.restore();
        return k;
    }
    /** Botão redondo pequeno só com ícone. */
    boolean chip(String label, int icon, float cx, float cy, float r) {
        boolean k = hit(label, cx - r - 3f, cy - r - 3f, 2 * r + 6f, 2 * r + 6f), dn = down(cx - r - 3f, cy - r - 3f, 2 * r + 6f, 2 * r + 6f);
        c.drawCircle(cx, cy, r, fill(dn ? 0xE0FF6A1A : 0xB8101318)); c.drawCircle(cx, cy, r, line(dn ? 0xFFFFC08A : 0x4DFFFFFF, 1f)); icon(icon, cx, cy, r * 1.25f, dn ? INK : TXT); return k;
    }
    /** Opções lado a lado; devolve a que foi tocada ou −1. */
    int seg(String[] op, int cur, float x, float y, float w, float h) {
        int o = -1, n = op.length; float q = w / n; c.drawPath(cut(x, y, w, h, 7f), fill(0xD00E1116)); c.drawPath(path, line(0x33FFFFFF, 1f));
        for (int i = 0; i < n; i++) {
            float xx = x + i * q; if (hit(op[i], xx, y, q, h)) o = i; boolean s = i == cur;
            if (s) { c.save(); c.translate(xx + 2f, y + 2f); cut(0, 0, q - 4f, h - 4f, 5f); p.setStyle(Paint.Style.FILL); p.setColor(0xFF000000); p.setAlpha((int) (255 * a)); p.setShader(grad(0, h, 0xFFFF8F38, 0xFFEE4B0C)); c.drawPath(path, p); p.setShader(null); p.setAlpha(255); c.restore(); }
            else if (i > 0 && i != cur + 1) rect(xx, y + h * .28f, 1f, h * .44f, 0x26FFFFFF);
            flat = s; inLab = true; mid(op[i], xx + q * .5f, y + h * .5f, Math.min(20f, h * .60f), s ? INK : down(xx, y, q, h) ? AMBER : DIM, C, head, q - 7f); flat = inLab = false;
        }
        return o;
    }
    /** Controle deslizante de 0 a 1; devolve o novo valor ou −1. */
    float slider(String label, float v, float x, float y, float w, float h) {
        boolean dn = down(x, y, w, h); float o = -1f; if (g.probe != null) g.probe.button(label, x * dp, y * dp, w * dp, h * dp, list, false);
        float x0 = x + 8f, x1 = x + w - 8f; if (dn) o = (g.pressX / dp - x0) / (x1 - x0); else if (tapOver(x, y, w, h)) { o = (g.tapX / dp - x0) / (x1 - x0); g.tapX = -1; }
        if (o != -1f) { o = Math.round(Math.max(0f, Math.min(1f, o)) * 20f) / 20f; v = o; }
        float yc = y + h * .5f, k = x0 + (x1 - x0) * v; round(x0, yc - 2.5f, x1 - x0, 5f, 2.5f, 0x40FFFFFF);
        c.save(); c.translate(x0, yc - 2.5f); p.setStyle(Paint.Style.FILL); p.setColor(0xFF000000); p.setAlpha((int) (255 * a)); p.setShader(grad(x1 - x0, 0, 0xFFEE4B0C, AMBER)); rf.set(0, 0, k - x0, 5f); c.drawRoundRect(rf, 2.5f, 2.5f, p); p.setShader(null); p.setAlpha(255); c.restore();
        c.drawCircle(k, yc, dn ? 9f : 7f, fill(0xFFFFFFFF)); c.drawCircle(k, yc, dn ? 5f : 3.5f, fill(ORANGE)); return o;
    }
    private boolean tapOver(float x, float y, float w, float h) { float tx = g.tapX / dp, ty = g.tapY / dp; return !mute && g.tapX >= 0 && tx >= x && tx <= x + w && ty >= y && ty <= y + h; }

    // ------------------------------------------------------------------ peças compostas
    /** Etiqueta pequena com ícone; devolve a largura usada. */
    float tag(String s, int icon, float x, float y, float h, int color) {
        float size = h * .66f, w = width(s, size, bold) + (icon >= 0 ? h * .86f : 0f) + 11f; c.drawPath(cut(x, y, w, h, h * .28f), fill(alpha(color, .20f))); c.drawPath(path, line(alpha(color, .60f), .8f));
        float tx = x + 5.5f; if (icon >= 0) { icon(icon, tx + h * .36f, y + h * .5f, h * .74f, color); tx += h * .86f; } mid(s, tx, y + h * .5f, size, mix(color, 0xFFFFFFFF, .45f), L, bold, 999f); return w;
    }
    /** Dinheiro do jogador, alinhado à direita em x. */
    void cash(int v, float x, float yc, float size) { String s = g.money(v); float w = width(s, size, head); icon(Icon.CASH, x - w - size * .52f, yc, size * .86f, GREEN); mid(s, x, yc, size, 0xFFB6F7C8, R, head, 999f); }
    /** Níveis: n acesos de max. */
    void pips(float x, float y, int n, int max, float w) { for (int i = 0; i < max; i++) { c.drawPath(cut(x + i * (w + 3f), y, w, 5f, 1.6f), fill(i < n ? AMBER : 0x33FFFFFF)); } }
    static final int[] STAT_ICON = {Icon.SPEED, Icon.ACCEL, Icon.STEER, Icon.SHIELD, Icon.TERRAIN}, STAT_COLOR = {0xFFFF7A33, 0xFFFFC233, 0xFF53E07A, 0xFF4DA8FF, 0xFFC58BFF};
    /** Característica de 0 a 100: ícone, nome, número e barra (a parte ganha com peças aparece mais clara). */
    void stat(int i, int base, int v, float x, float y, float w, float h) {
        int k = STAT_COLOR[i]; float yc = y + h * .5f, nw = 24f, bx = x + 17f + Math.min(74f, w * .36f), bw = x + w - nw - bx, m = in(.12f + i * .05f);
        icon(STAT_ICON[i], x + 6.5f, yc, Math.min(14f, h * .9f), k); mid(Catalog.STAT[i], x + 17f, yc, Math.min(12.5f, h * .80f), TXT, L, semi, bx - x - 20f);
        c.drawPath(cut(bx, yc - 3.2f, bw, 6.4f, 2f), fill(0x2EFFFFFF)); float lo = Math.min(base, v) / 100f * m, hi = Math.max(base, v) / 100f * m;
        if (hi > .02f) { if (v > base) { c.drawPath(cut(bx, yc - 3.2f, Math.max(5f, bw * hi), 6.4f, 2f), fill(mix(k, 0xFFFFFFFF, .62f))); } else if (v < base) c.drawPath(cut(bx, yc - 3.2f, Math.max(5f, bw * hi), 6.4f, 2f), fill(0x80FF4B4B)); if (lo > .02f) c.drawPath(cut(bx, yc - 3.2f, Math.max(5f, bw * lo), 6.4f, 2f), fill(k)); }
        for (int q = 1; q < 4; q++) rect(bx + bw * q / 4f, yc - 3.2f, .8f, 6.4f, 0x66000000);
        mid(String.valueOf(Math.round(v * m)), x + w, yc, Math.min(17f, h * 1.12f), v > base ? mix(k, 0xFFFFFFFF, .5f) : TXT, R, head, nw);
    }
    void stats(int[] base, int[] v, float x, float y, float w, float h) { for (int i = 0; i < 5; i++) stat(i, base[i], v[i], x, y + i * h, w, h); }

    /** Barra do alto: voltar, título, legenda e dinheiro. Devolve true se tocaram em voltar. */
    boolean top(String title, String sub, boolean cash) {
        shade(L0, T0, R0 - L0, 44f - T0, false, 0xC8000000, 0x00000000); shade(L0, T0, R0 - L0, 96f - T0, false, 0xB0000000, 0x00000000); push(0f, -14f, 0f);   // dois degraus: apaga o letreiro da garagem atrás do título
        boolean k = hit("VOLTAR", 0, 0, 44f, 34f), dn = down(0, 0, 44f, 34f); c.drawPath(cut(0, 1f, 38f, 30f, 7f), fill(dn ? 0xE0FF6A1A : 0xC8161A21)); c.drawPath(path, line(0x40FFFFFF, 1f)); icon(Icon.BACK, 19f, 16f, 20f, dn ? INK : TXT);
        float room = W - 48f; if (cash) { cash(g.save.cash, W, 16f, 24f); room -= width(g.money(g.save.cash), 24f, head) + 34f; }
        float w = Math.min(room, width(title, 28f, head)); mid(title, 48f, 16.5f, 28f, TXT, L, head, room); if (sub != null && room - w > 60f) mid(sub, 48f + w + 10f, 17.5f, 13f, AMBER, L, semi, room - w - 12f);
        pop(); return k;
    }

    // ------------------------------------------------------------------ imagens
    private final HashMap<String, Bitmap> arts = new HashMap<>(); private final java.util.HashSet<String> asked = new java.util.HashSet<>();
    /** Imagem de assets/arte (carregada em segundo plano; nulo enquanto não chega ou se não existir). */
    Bitmap art(final String name) {
        synchronized (arts) { Bitmap b = arts.get(name); if (b != null || !asked.add(name)) return b; }
        Runnable r = () -> { Bitmap b = null; try (java.io.InputStream in = g.act.getAssets().open("arte/" + name)) { b = android.graphics.BitmapFactory.decodeStream(in); } catch (Throwable ignored) { } if (b != null) synchronized (arts) { arts.put(name, b); } };
        if (still) r.run(); else { Thread th = new Thread(r, "arte"); th.setPriority(Thread.MIN_PRIORITY + 1); th.start(); }
        synchronized (arts) { return arts.get(name); }
    }
    /** Solta as imagens grandes que não estão em uso (ao entrar na corrida). */
    void dropArt(String keep) { synchronized (arts) { java.util.Iterator<String> it = arts.keySet().iterator(); while (it.hasNext()) { String n = it.next(); if (!n.equals(keep)) { it.remove(); asked.remove(n); } } } }
    /** Preenche o retângulo com a imagem, recortando o que sobra; zoom ≥ 1 aproxima em torno de (fx, fy). */
    boolean image(Bitmap b, float x, float y, float w, float h, float zoom, float fx, float fy, float bright) {
        if (b == null) return false; float bw = b.getWidth(), bh = b.getHeight(), k = Math.min(bw / w, bh / h) / zoom, sw = w * k, sh = h * k, sx = (bw - sw) * fx, sy = (bh - sh) * fy;
        rs.set(Math.round(sx), Math.round(sy), Math.round(sx + sw), Math.round(sy + sh)); rf.set(x, y, x + w, y + h); bp.setAlpha((int) (255 * a)); c.drawBitmap(b, rs, rf, bp); if (bright < 1f) c.drawRect(rf, fill(alpha(0, 1f - bright))); return true;
    }
}
