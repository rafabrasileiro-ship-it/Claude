package com.rafa.metalracing;

import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/** Painel da corrida: posição, classificação, minimapa, integridade, velocidade, botões, mensagens, pausa e a arrumação dos botões. Medidas em dp. */
final class Hud {
    private static final int L = Ui.L, C = Ui.C, R = Ui.R;
    private final GameView g; private final Ui u; private final Save save; private final RectF rf = new RectF();
    private Race cur; private final Path map = new Path(); private float mapX, mapY, mapK, mapH; private float hpShow = 1f, hurt, last, placeT, spd; private int place;
    Hud(GameView g, Ui u) { this.g = g; this.u = u; save = g.save; }

    private void reset(Race r) { cur = r; hpShow = 1f; hurt = 0f; last = g.me.hp; place = g.me.place; placeT = 0f; spd = 0f; sMe = sFoe = 0; kMe = kFoe = 0f; trace(r.track); }
    // minimapa: a pista vista do mesmo ângulo da câmera clássica (na de dois níveis, vista de lado)
    private static float mu(Track t, float x, float y) { return t.kind == 3 ? x : x - y; }
    private Race loopFor; private float loopV;   // Globo da Morte: velocidade com que este carro completa a volta na vertical
    private static float mv(Track t, float x, float y, float z) { return t.kind == 3 ? -z * 9f : t.tubo != null ? (x + y) * .57f - z * 1.13f : (x + y) * .57f; }
    private void trace(Track t) {
        map.rewind(); if (t.globe) return; float x0 = 1e9f, x1 = -1e9f, y0 = 1e9f, y1 = -1e9f; for (int i = 0; i < t.n; i += 2) { float x = mu(t, t.px[i], t.py[i]), y = mv(t, t.px[i], t.py[i], t.rampZ[i]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        mapK = 1f / Math.max(x1 - x0, (y1 - y0) / .56f); mapX = (x0 + x1) * .5f; mapY = y0; mapH = (y1 - y0) * mapK; for (int i = 0; i < t.n; i += 3) { float x = (mu(t, t.px[i], t.py[i]) - mapX) * mapK * 100f, y = (mv(t, t.px[i], t.py[i], t.rampZ[i]) - mapY) * mapK * 100f; if (i == 0) map.moveTo(x, y); else map.lineTo(x, y); } map.close();
    }
    private void minimap(Race r) {
        Track t = r.track; float w = Math.min(132f, u.W * .19f), cx = u.W * .5f, y0 = 5f, q = w / 100f; u.glow(cx, y0 + mapH * w * .5f, w * .78f, 0x73000000);
        u.c.save(); u.c.translate(cx, y0); u.c.scale(q, q); Paint p = u.line(0xB3000000, 6.4f / q); p.setStrokeJoin(Paint.Join.ROUND); u.c.drawPath(map, p); u.c.drawPath(map, u.line(0xF2E4EAF1, 2.7f / q)); u.c.restore();
        float sx = cx + (mu(t, t.px[0], t.py[0]) - mapX) * mapK * w, sy = y0 + (mv(t, t.px[0], t.py[0], t.rampZ[0]) - mapY) * mapK * w; u.rect(sx - 1.6f, sy - 5f, 3.2f, 10f, Ui.ORANGE);
        for (int k = 0; k < 2; k++) for (int i = 0; i < r.cars.size(); i++) { Car c = r.cars.get(i); if (!c.alive || c == g.me != (k == 1)) continue; float x = cx + (mu(t, c.ix, c.iy) - mapX) * mapK * w, y = y0 + (mv(t, c.ix, c.iy, c.iz) - mapY) * mapK * w, d = k == 1 ? 5f : 3.6f; u.c.drawCircle(x, y, d + 1.3f, u.fill(k == 1 ? 0xFFFFFFFF : 0xD0000000)); u.c.drawCircle(x, y, d, u.fill(c.color)); }
    }

    // ------------------------------------------------------------------ corrida
    void draw(float dt) {
        final Race race = g.race; final Car me = g.me; float W = u.W, H = u.H; if (race != cur) reset(race);
        float hp = Math.max(0f, me.hp) / me.maxHp; if (me.hp < last - .5f) hurt = Math.min(1f, hurt + (last - me.hp) / me.maxHp * 4f + .15f); last = me.hp; hurt = Math.max(0f, hurt - dt * 1.9f); hpShow += (hp - hpShow) * Math.min(1f, dt * (hp > hpShow ? 9f : 2.6f));
        if (me.place != place && race.phase == 1) { place = me.place; placeT = 1f; } placeT = Math.max(0f, placeT - dt * 2.4f); float kmh = me.speed() * 3.6f; spd += (kmh - spd) * Math.min(1f, dt * 14f);
        show = race.phase == 0 && !g.motor.dead && !Ui.still ? Math.max(0f, Math.min(1f, (1.75f - race.countdown) / .5f)) : 1f;   // durante a abertura da largada só aparecem o nome da corrida e o semáforo
        // dano: as bordas da tela ficam vermelhas
        float v = Math.max(hurt * .75f, me.alive && hp < .25f && hp > 0f ? .22f + .14f * (float) Math.sin(g.now * 7) : 0f); if (v > .02f) { final int k = 0xFFFF1810, z = 0x00FF1810; float b = 58f; u.a = v * .62f; u.shade(u.L0, u.T0, b, u.B0 - u.T0, true, k, z); u.shade(u.R0 - b, u.T0, b, u.B0 - u.T0, true, z, k); u.shade(u.L0, u.T0, u.R0 - u.L0, b * .7f, false, k, z); u.shade(u.L0, u.B0 - b * .7f, u.R0 - u.L0, b * .7f, false, z, k); u.a = 1f; }
        u.a = show; if (show > .01f) panel(race, me, hp, kmh, dt);
        u.a = 1f; messages(race, me, kmh); lesson(race, me, dt);
    }
    // primeira corrida: uma dica por vez, embaixo; passa quando o jogador faz o que ela pede ou depois de alguns segundos
    private float learnT, learnK;
    private void lesson(Race race, Car me, float dt) {
        if (save.learn >= Save.LESSONS || g.mode == 2 || race.phase != 1 || !me.alive || me.finished || me.inLoop || g.paused || race.arena != null || hintY < u.H - 60f) return;
        if (learnT == 0f) learnK = 0f; learnT += dt; if (learnT < .8f) return;
        String s; int ic; boolean ok, skip = false; switch (save.learn) {
            case 0: s = save.control == 1 ? "Arraste o direcional para virar" : save.control == 2 ? "Incline o aparelho para virar" : g.gasAuto() ? "Segure as setas para virar" : "Setas para virar, pedal para acelerar"; ic = Icon.STEER; if (Math.abs(me.steer) > .3f) learnK += dt; ok = learnK > 1f && learnT > 4f; break;
            case 1: s = "Segure o gatilho para atirar"; ic = Icon.GUN; skip = me.lo.weapon[Catalog.PRIMARY] < 0; if (me.sinceShot < .2f) learnK += dt; ok = learnK > .5f && learnT > 3f; break;
            default: s = "NITRO dá impulso. Dois se somam!"; ic = Icon.BOLT; skip = me.lo.weapon[3] != 0 || me.util < 1f && me.nitroT <= 0f; ok = me.nitroT > 0f;
        }
        if (!skip) hint(s, 0xFFFFD36A, ic, 0f); if (skip || ok || learnT > 10f) { save.learn++; learnT = 0f; g.save.save(); }
    }
    private float show = 1f;

    private void panel(Race race, Car me, float hp, float kmh, float dt) {
        float W = u.W, H = u.H; u.glow(u.L0, u.T0, 235f, 0xA0000000); u.glow(u.R0, u.T0, 265f, 0xA0000000);
        // posição, volta, dinheiro e classificação
        if (race.battle) score(race, me, dt); else {
        int pl = Math.max(1, me.place), n = race.cars.size(), pc = pl == 1 ? 0xFFFFD36A : pl == 2 ? 0xFFE6EDF5 : pl == 3 ? 0xFFFFB27A : Ui.TXT; float s = 1f + .35f * placeT * placeT; u.c.save(); u.c.scale(s, s, 14f, 24f); u.text(String.valueOf(pl), 0, 45f, 66f, pc, L, u.big); float pw = u.width(String.valueOf(pl), 66f, u.big); u.text("º", pw + 1f, 24f, 28f, pc, L, u.big); u.c.restore(); if (n > 1) u.text("/ " + n, pw + 13f, 45f, 25f, Ui.DIM, L, u.head);
        u.icon(Icon.FLAG, 7f, 58f, 14f, Ui.DIM); u.text(race.laps > 999 ? "VOLTA " + (me.lap + 1) : "VOLTA " + Math.min(race.laps, me.lap + 1) + " / " + race.laps, 17f, 63.5f, 18f, Ui.TXT, L, u.head); u.icon(Icon.CASH, 7f, 76f, 14f, Ui.GREEN); u.text(g.money(me.cashRace), 17f, 81.5f, 18f, 0xFFB6F7C8, L, u.head);
        if (n > 1 && H - 71f * g.ck > 156f) for (int p = 1; p <= n && p <= 4; p++) for (int i = 0; i < n; i++) { Car q = race.cars.get(i); if (q.place != p) continue; float y = 91f + (p - 1) * 14.5f; boolean m = q == me; if (m) u.shade(-3f, y - 1f, 92f, 13f, true, 0x80FF6A1A, 0x00FF6A1A); u.rect(1f, y + 1f, 3f, 9.5f, q.color); u.text(p + "", 9f, y + 9.8f, 12.5f, m ? 0xFFFFE0BC : Ui.DIM, L, u.head); u.fit(q.name, 18f, y + 9.6f, 10.8f, q.alive ? m ? 0xFFFFE0BC : Ui.TXT : Ui.MUTE, L, u.semi, 72f); break; }
        }
        // minimapa
        if (!race.track.globe) minimap(race);
        // integridade, calor e velocidade
        RectF pr = g.ctlR[GameView.C_PAUSE]; float xr = pr.left / u.dp - 8f, bw = Math.min(168f, W * .26f), x0 = xr - bw; int hc = hp > .5f ? 0xFF5BE584 : hp > .25f ? 0xFFFFC233 : 0xFFFF4B4B; u.icon(Icon.SHIELD, x0 - 10f, 9f, 16f, hc); float q = bw / 12f;
        for (int i = 0; i < 12; i++) { float a = i / 12f, f = Math.max(0f, Math.min(1f, (hp - a) * 12f)), f2 = Math.max(0f, Math.min(1f, (hpShow - a) * 12f)); slant(x0 + i * q, 3f, q - 2f, 12f, 0x40FFFFFF, 1f); if (f2 > f + .02f) slant(x0 + i * q, 3f, q - 2f, 12f, 0xCCFFFFFF, f2); if (f > .04f) slant(x0 + i * q, 3f, q - 2f, 12f, hc, f); }
        u.icon(Icon.HEAT, x0 - 10f, 22f, 13f, me.overheated ? Ui.RED : Ui.DIM); slant(x0, 19.5f, bw - 2f, 4.6f, 0x40FFFFFF, 1f); if (me.heat > .01f) slant(x0, 19.5f, bw - 2f, 4.6f, me.overheated ? ((int) (g.now * 8) & 1) == 0 ? 0xFFFF4B4B : 0xFFFFB0A0 : Ui.mix(0xFFFFC233, 0xFFFF5A1F, me.heat), Math.min(1f, me.heat)); if (me.overheated) u.text("SUPERAQUECIDO", x0, 36f, 11f, 0xFFFF8A80, L, u.bold);
        u.text("km/h", xr, 57f, 12f, Ui.DIM, R, u.semi); u.text(String.valueOf(Math.round(spd)), xr - 27f, 58f, 50f, me.nitroT > 0 ? me.nitroLvl >= 2 ? 0xFFFFC25A : 0xFF9BE4FF : Ui.TXT, R, u.big);
        pause(pr); controls();
    }

    /** Batalha no globo: pontos de cada um, tempo que falta e a integridade do rival. */
    private void score(Race race, Car me, float dt) {
        Car o = race.arena.foe(me); if (o == null) return; if (me.score != sMe) { if (me.score > sMe) kMe = 1f; sMe = me.score; } if (o.score != sFoe) { if (o.score > sFoe) kFoe = 1f; sFoe = o.score; } kMe = Math.max(0f, kMe - dt * 2.4f); kFoe = Math.max(0f, kFoe - dt * 2.4f);
        float x = big(String.valueOf(me.score), 0f, kMe, 0xFFFFD36A); u.text("×", x + 8f, 39f, 34f, Ui.DIM, L, u.head); big(String.valueOf(o.score), x + 31f, kFoe, 0xFFE6EDF5);
        float left = Math.max(0f, Arena.LIMIT - race.time); boolean end = race.arena.sudden(); String s = end ? "PONTO DECISIVO" : String.format(java.util.Locale.US, "%d:%02d", (int) Math.ceil(left) / 60, (int) Math.ceil(left) % 60);
        u.icon(Icon.TROPHY, 7f, 58f, 14f, Ui.DIM); u.text("ATÉ " + Arena.GOAL + " PONTOS", 17f, 63.5f, 18f, Ui.TXT, L, u.head); u.icon(Icon.TIME, 7f, 76f, 14f, end || left < 30f ? 0xFFFF8A80 : Ui.DIM); u.text(s, 17f, 81.5f, 18f, end || left < 30f ? 0xFFFF8A80 : Ui.TXT, L, u.head);
        if (u.H - 71f * g.ck > 142f) for (int i = 0; i < 2; i++) { Car q = i == 0 ? me : o; float y = 91f + i * 19f, k = Math.max(0f, q.hp) / q.maxHp; if (i == 0) u.shade(-3f, y - 1f, 92f, 17f, true, 0x80FF6A1A, 0x00FF6A1A); u.rect(1f, y + 1f, 3f, 13f, q.color); u.fit(q.name, 9f, y + 9.4f, 10.8f, q.alive ? i == 0 ? 0xFFFFE0BC : Ui.TXT : Ui.MUTE, L, u.semi, 80f); u.rect(9f, y + 11.6f, 76f, 2.4f, 0x40FFFFFF); if (k > 0f) u.rect(9f, y + 11.6f, 76f * Math.min(1f, k), 2.4f, k > .5f ? 0xFF5BE584 : k > .25f ? 0xFFFFC233 : 0xFFFF4B4B); }
    }
    private int sMe, sFoe; private float kMe, kFoe;
    private float big(String s, float x, float k, int c) { float e = 1f + .35f * k * k; u.c.save(); u.c.scale(e, e, x + 14f, 24f); u.text(s, x, 45f, 66f, c, L, u.big); u.c.restore(); return x + u.width(s, 66f, u.big); }

    private void messages(Race race, Car me, float kmh) {
        float W = u.W, H = u.H;
        // mensagens: sempre embaixo, centralizadas
        hintY = H - 5f; if (g.ann.lineT > 0 && g.ann.line != null) hint(g.ann.line, 0xFFFFD9A8, Icon.VOICE, 0f); for (int i = 0; i < g.msgs.size(); i++) { Object[] m = g.msgs.get(i); hint((String) m[0], (Integer) m[1], -1, 0f); }
        if (race.phase == 0) start(race); else if (race.time < 1.3f) lamps("VAI!", 3, true, 1f);
        if (!me.alive) hint(me.fell ? "FORA DA PISTA!" : me.loopCrash && race.track.globe ? "BATEU NA GAIOLA!" : "DESTRUÍDO!", 0xFFFF7A70, Icon.SKULL, 24f);
        if (me.finished) flag(W * .5f, 8f, Math.min(W * .2f, 112f));
        if (me.alive && me.speed() > 6 && race.phase == 1 && !race.track.globe) { int i = me.idx; if ((me.vx * race.track.tx[i] + me.vy * race.track.ty[i]) / me.speed() < -.4f) hint("CONTRAMÃO!", 0xFFFF7A70, Icon.WARN, 24f); }
        Track t = race.track; if (t.globe && !race.battle && me.alive && race.phase == 1) { if (loopFor != race) { loopFor = race; loopV = Casca.loopSpeed(me, 26f * race.pl.gravity) * 3.6f; } float vf = loopV; if (vf > 40f) hint("Volta na vertical: " + (int) Math.ceil(vf) + " km/h", kmh >= vf ? Ui.GREEN : 0xFFFFD36A, Icon.LOOP, 0f); }
        if (t.hillStart >= 0 && me.alive && race.phase == 1) { int d = t.hillStart - me.idx; if (d > -2 && d < 45) hint("Morro à frente: em alta velocidade o carro decola no topo", 0xFFFFD36A, Icon.TERRAIN, 0f); }
    }
    /** Trecho inclinado de barra, preenchido até k. */
    private void slant(float x, float y, float w, float h, int color, float k) { float d = h * .38f; w *= k; u.path.rewind(); u.path.moveTo(x + d, y); u.path.lineTo(x + w + d, y); u.path.lineTo(x + w, y + h); u.path.lineTo(x, y + h); u.path.close(); u.c.drawPath(u.path, u.fill(color)); }

    // ------------------------------------------------------------------ largada
    private void start(Race r) {
        int n = (int) Math.ceil(r.countdown); if (show < .5f) {   // nome da corrida sobre a abertura
            float k = Math.min(1f, orbit(r) * 3f) * Math.min(1f, (r.countdown - 1.9f) * 3f); if (k > 0f) { u.a = k; float x = 2f - 18f * (1f - k); u.shade(u.L0, u.H - 130f, u.R0 - u.L0, u.B0 - u.H + 130f, false, 0x00050608, 0xC8050608); u.text(r.pl.name.toUpperCase(), x, u.H - 40f, 46f, Ui.mix(r.pl.accent | 0xFF000000, 0xFFFFFFFF, .3f), L, u.big); u.text(g.mode == 0 ? Catalog.DIV_NAME[save.div] + ", corrida " + (save.race + 1) + " de " + Catalog.racesIn(save.div) + "  •  " + r.laps + " voltas" : r.battle ? "Batalha no Globo da Morte  •  vence quem chegar a " + Arena.GOAL + " pontos" : r.laps < 999 ? r.laps + " voltas" : "Treino livre", x + 1f, u.H - 23f, 15f, Ui.AMBER, L, u.semi); u.a = 1f; }
        }
        if (n > 3) return;
        lamps(n > 0 ? String.valueOf(n) : "VAI!", 4 - n, n <= 0, r.countdown - (n - 1)); 
    }
    private float first = -1f; private Race firstOf; private float orbit(Race r) { if (firstOf != r) { firstOf = r; first = r.countdown; } return first - r.countdown; }
    /** Semáforo da largada com o número; f = fração que falta do segundo atual (1 → 0). */
    private void lamps(String s, int on, boolean go, float f) {
        float w = 196f, h = 58f, x = u.W * .5f - w * .5f, y = hintY - h; if (show < .5f && u.W < 700f) x = u.W - w - 6f; float e = show < .5f ? 1f : Math.max(.55f, Math.min(1f, gap() / w)); u.c.save(); u.c.scale(e, e, u.W * .5f, hintY); u.c.drawPath(u.cut(x, y, w, h, 13f), u.fill(0xD8090B0E)); u.c.drawPath(u.cut(x, y, w, h, 13f), u.line(go ? 0xB353E07A : 0x59FFFFFF, 1.3f)); float k = 1f + .45f * Math.max(0f, f - .72f) / .28f; if (go) k = 1f; float cx = x + 40f, cy = y + h * .5f;
        for (int i = 0; i < 3; i++) { float lx = x + (go ? 108f : 88f) + i * (go ? 32f : 38f), r = go ? 12f : 14f; boolean l = i < on; int c = go ? 0xFF53E07A : 0xFFFF3B30; if (l) u.glow(lx, cy, r * 2.1f, Ui.alpha(c, .55f)); u.c.drawCircle(lx, cy, r, u.fill(l ? c : 0xFF24282F)); if (l) u.c.drawCircle(lx - r * .28f, cy - r * .3f, r * .34f, u.fill(0x99FFFFFF)); u.c.drawCircle(lx, cy, r, u.line(0x66000000, 1.4f)); }
        u.c.save(); u.c.scale(k, k, cx, cy); u.mid(s, go ? cx + 9f : cx, cy, go ? 42f : 54f, go ? 0xFF9BF5B4 : 0xFFFFD36A, C, u.big, 90f); u.c.restore(); u.c.restore(); hintY -= h * e + 4f;
    }

    // ------------------------------------------------------------------ mensagens
    private float hintY;
    /** Largura livre no rodapé, em torno do centro da tela, entre os botões da esquerda e os da direita. */
    private float gap() {
        float cx = u.W * .5f, l = 0f, r = u.W; for (int i = 0; i < GameView.C_PAUSE; i++) { RectF q = g.ctlR[i]; if (!g.shown(i) || q.bottom < g.H * .5f) continue; if (q.centerX() < cx * u.dp) l = Math.max(l, q.right / u.dp); else r = Math.min(r, q.left / u.dp); }
        return 2f * (Math.min(cx - l, r - cx) - 8f);
    }
    /** Mensagem na parte de baixo, centralizada entre os botões da esquerda e os da direita (as seguintes empilham para cima). */
    private void hint(String s, int color, int icon, float big) {
        s = s.replace("R$ ", "R$\u00A0");   // o valor não se separa do cifrão
        android.graphics.Typeface f = big > 0f ? u.head : u.semi; float sz = big > 0f ? big : 14f, ex = icon >= 0 ? sz * 1.35f + 4f : 0f, cx = u.W * .5f, gap = gap(); u.tp.setTypeface(f); u.tp.setTextSize(sz); float need = u.tp.measureText(s) + ex + 27f, hw = Math.min(gap, 460f); boolean up = false;
        if (need > gap) { if (big > 0f && need * .70f <= gap) { sz *= (gap - 31f) / (need - 31f) * .97f; ex = icon >= 0 ? sz * 1.35f + 4f : 0f; } else if (gap < 200f && need - 27f - ex > 2.1f * (gap - 26f - ex)) { up = true; hw = Math.min(u.W - 16f, 420f); } }
        int n = u.wrap(s, hw - 26f - ex, sz, f, 3); float mx = 0f; for (int i = 0; i < n; i++) mx = Math.max(mx, u.tp.measureText(u.lines.get(i)));
        float w = mx + ex + 24f, lh = sz * (big > 0f ? 1.02f : 1.24f), h = n * lh + 9f, x = cx - w * .5f; if (up) for (int i = 0; i < GameView.C_PAUSE; i++) { RectF q = g.ctlR[i]; if (g.shown(i) && q.bottom > g.H * .5f && q.right / u.dp > x - 4f && q.left / u.dp < x + w + 4f) hintY = Math.min(hintY, q.top / u.dp - 5f); }   // não cabe entre os botões: sobe para logo acima dos que estão no caminho
        float y = hintY - h; u.c.drawPath(u.cut(x, y, w, h, 7f), u.fill(0xC4080A0D)); u.rect(x, y + 7f, 2.6f, h - 7f, color); if (icon >= 0) u.icon(icon, x + 11f + sz * .62f, y + h * .5f, sz * 1.25f, color);
        float ty = y + 4.5f + lh * .5f + sz * u.cap(f) * .5f; for (int i = 0; i < n; i++) { u.text(u.lines.get(i), x + 12f + ex, ty, sz, color, L, f); ty += lh; } hintY = y - 4f;
    }

    // ------------------------------------------------------------------ botões
    private void pause(RectF r) { float k = 1f / u.dp, cx = r.centerX() * k, cy = r.centerY() * k; u.c.drawCircle(cx, cy, 16f, u.fill(0x99101419)); u.c.drawCircle(cx, cy, 16f, u.line(0x59FFFFFF, 1.2f)); u.icon(Icon.PAUSE, cx, cy, 21f, Ui.TXT); if (g.probe != null) g.probe.button("PAUSA", r.left, r.top, r.width(), r.height(), false, false); }
    private void disc(float cx, float cy, float r, boolean dn, int ac, boolean ok) {
        u.c.drawCircle(cx, cy, r, u.fill(dn ? Ui.alpha(ac, .62f) : ok ? 0x73101419 : 0x4D101419)); u.c.drawCircle(cx, cy, r - .8f, u.line(ok ? Ui.alpha(ac, dn ? 1f : .75f) : 0x33FFFFFF, 1.6f)); rf.set(cx - r * .80f, cy - r * .80f, cx + r * .80f, cy + r * .80f); u.c.drawArc(rf, 205f, 90f, false, u.line(0x33FFFFFF, r * .06f));
    }
    private void ring(float cx, float cy, float r, float k, int color, float w) { rf.set(cx - r, cy - r, cx + r, cy + r); Paint p = u.line(0x40000000, w); u.c.drawArc(rf, 0f, 360f, false, p); if (k > .005f) u.c.drawArc(rf, -90f, 360f * Math.min(1f, k), false, u.line(color, w)); }
    private void badge(String s, float cx, float cy, float r, int color, int ink) { u.c.drawCircle(cx, cy, r, u.fill(color)); u.c.drawCircle(cx, cy, r, u.line(0x8C000000, 1f)); u.mid(s, cx, cy, r * 1.65f, ink, C, u.head, r * 2f); }
    private void small(String s, float cx, float y, float size, boolean on) { u.fit(s, cx, y, size, on ? 0xF2FFFFFF : 0x80FFFFFF, C, u.bold, size * 6f); }

    void controls() {
        Car me = g.me; float k = 1f / u.dp, ck = g.ck; boolean[] on = g.ctl;
        if (save.control == 0) for (int i = GameView.C_L; i <= GameView.C_R; i++) { RectF q = g.ctlR[i]; boolean dn = on[i]; float x = q.left * k, y = q.top * k, w = q.width() * k, h = q.height() * k; u.c.drawPath(u.cut(x, y, w, h, 13f), u.fill(dn ? 0x99FF6A1A : 0x66101419)); u.c.drawPath(u.cut(x, y, w, h, 13f), u.line(dn ? 0xFFFFB27A : 0x66FFFFFF, 1.5f)); u.icon(i == 0 ? Icon.LEFT : Icon.RIGHT, x + w * .5f, y + h * .5f, 50f * ck, dn ? 0xFFFFFFFF : 0xE6FFFFFF); }
        else if (save.control == 1) { float jx = g.joyOn ? g.joyOx * k : u.W * .14f, jy = g.joyOn ? g.joyOy * k : u.H - 64f; u.c.drawCircle(jx, jy, 54f, u.fill(0x4D101419)); u.c.drawCircle(jx, jy, 54f, u.line(0x66FFFFFF, 1.5f)); u.icon(Icon.LEFT, jx - 40f, jy, 20f, 0x99FFFFFF); u.icon(Icon.RIGHT, jx + 40f, jy, 20f, 0x99FFFFFF); float d = g.joyOn ? Math.max(-46f, Math.min(46f, g.joyDx * k)) : 0f; u.c.drawCircle(jx + d, jy, 25f, u.fill(g.joyOn ? 0xCCFF6A1A : 0x99FFFFFF)); }
        else { u.icon(Icon.ROTATE, 14f, u.H - 12f, 20f, 0xCCFFFFFF); u.text("Incline o aparelho para virar", 28f, u.H - 7f, 13f, 0xCCFFFFFF, L, u.semi); }
        if (g.shown(GameView.C_GAS)) pedal(GameView.C_GAS, "GÁS", Ui.GREEN); pedal(GameView.C_BRK, "FREIO", 0xFFFF6A5A);
        // disparo principal: anel de calor e munição
        RectF f = g.ctlR[GameView.C_FIRE]; float cx = f.centerX() * k, cy = f.centerY() * k, r = f.width() * .5f * k; boolean gun = me.lo.weapon[0] >= 0; disc(cx, cy, r, on[GameView.C_FIRE], Ui.ORANGE, gun);
        if (gun) { ring(cx, cy, r - 4.5f, me.heat, me.overheated ? Ui.RED : 0xFFFFC233, 4f); u.icon(Icon.GUN, cx, cy - r * .13f, r * 1.02f, me.overheated ? 0xFFFFB0A0 : 0xFFFFFFFF); u.mid(String.valueOf(me.ammo[0]), cx, cy + r * .50f, r * .50f, me.ammo[0] > 0 ? 0xFFFFE0BC : 0xFFFF8A80, C, u.head, r * 1.3f); } else { u.icon(Icon.GUN, cx, cy - r * .1f, r * .9f, 0x59FFFFFF); small("SEM ARMA", cx, cy + r * .58f, 9f * ck, false); }
        weapon(GameView.C_ORD, 1); weapon(GameView.C_REAR, 2);
        // nitro ou jatos
        RectF q = g.ctlR[GameView.C_UTIL]; cx = q.centerX() * k; cy = q.centerY() * k; r = q.width() * .5f * k; boolean jet = me.lo.weapon[3] == Catalog.W_JETS, two = me.nitroT > 0 && me.nitroLvl >= 2; int ac = two ? 0xFFFFA726 : Ui.CYAN; float fr = me.utilMax > 0 ? me.util / me.utilMax : 0f; boolean ok = me.util >= 1f;
        if (me.nitroT > 0) u.glow(cx, cy, r * 1.7f, Ui.alpha(ac, .5f)); disc(cx, cy, r, on[GameView.C_UTIL] || me.nitroT > 0, ac, ok); ring(cx, cy, r - 4f, fr, ac, 3.6f); u.icon(jet ? Icon.JETS : Icon.NITRO, cx, cy - r * .06f, r * 1.0f, ok ? 0xFFFFFFFF : 0x80FFFFFF); small(jet ? "SALTO" : "NITRO", cx, cy + r * .66f, 8.6f * ck, ok); badge(String.valueOf((int) me.util), cx + r * .74f, cy - r * .74f, 8.6f * ck, ok ? ac : 0xFF3A414B, ok ? Ui.INK : Ui.DIM);
    }
    private void pedal(int i, String s, int ac) { RectF q = g.ctlR[i]; float k = 1f / u.dp, cx = q.centerX() * k, cy = q.centerY() * k, r = q.width() * .5f * k; disc(cx, cy, r, g.ctl[i], ac, true); u.icon(i == GameView.C_BRK ? Icon.DOWN2 : Icon.UP2, cx, cy - r * .14f, r * .92f, 0xFFFFFFFF); small(s, cx, cy + r * .62f, 9.4f * g.ck, true); }
    private static final String[][] WN = {{"MÍSSIL", "MORTEIRO", "EMP"}, {"MINA", "ÓLEO", "NAPALM", "ESCUDO"}};
    private void weapon(int i, int slot) {
        RectF q = g.ctlR[i]; Car me = g.me; float k = 1f / u.dp, cx = q.centerX() * k, cy = q.centerY() * k, r = q.width() * .5f * k; int w = me.lo.weapon[slot]; boolean ok = w >= 0 && me.ammo[slot] > 0; int ac = slot == 1 ? 0xFFFFB020 : 0xFFFF7A33; disc(cx, cy, r, ok && g.ctl[i], ac, ok);
        if (w < 0) { u.icon(slot == 1 ? Icon.MISSILE : Icon.MINE, cx, cy, r * .9f, 0x40FFFFFF); return; } float cd = Catalog.WEAPONS[slot][w].cooldown * Catalog.wCdMul(me.lo.wlvl[slot]); if (me.cd[slot] > 0f && cd > 0f) ring(cx, cy, r - 4f, 1f - me.cd[slot] / cd, ac, 3.4f);
        u.icon(Screens.weaponIcon(slot, w), cx, cy - r * .06f, r * 1.02f, ok ? 0xFFFFFFFF : 0x73FFFFFF); small(WN[slot - 1][w], cx, cy + r * .66f, 8.2f * g.ck, ok); badge(String.valueOf(me.ammo[slot]), cx + r * .74f, cy - r * .74f, 8.6f * g.ck, ok ? ac : 0xFF3A414B, ok ? Ui.INK : Ui.DIM);
    }

    /** Bandeira quadriculada tremulando; cx = centro, top = topo, w = largura. */
    private void flag(float cx, float top, float w) {
        final int NX = 12, NY = 7; float h = w * .58f, cw = w / NX, ch = h / NY, x0 = cx - w * .5f, t = (float) (g.now * 6.0 % 6283.0); u.rect(x0 - 5f, top - 4f, 3.4f, h + 42f, 0xFF90A4AE); u.c.drawCircle(x0 - 3.2f, top - 5f, 4f, u.fill(0xFFFFD36A));
        for (int i = 0; i < NX; i++) { float ya = (float) Math.sin(t - i * .55f) * (1.5f + i * .9f), yb = (float) Math.sin(t - (i + 1) * .55f) * (1.5f + (i + 1) * .9f), sh = .82f + .18f * (float) Math.cos(t - i * .55f); for (int j = 0; j < NY; j++) { int q = Math.max(0, Math.min(255, (int) (((i + j) % 2 == 0 ? 245 : 22) * sh))); u.path.rewind(); u.path.moveTo(x0 + i * cw, top + j * ch + ya); u.path.lineTo(x0 + (i + 1) * cw, top + j * ch + yb); u.path.lineTo(x0 + (i + 1) * cw, top + (j + 1) * ch + yb); u.path.lineTo(x0 + i * cw, top + (j + 1) * ch + ya); u.path.close(); u.c.drawPath(u.path, u.fill(0xFF000000 | q << 16 | q << 8 | q)); } }
    }

    // ------------------------------------------------------------------ pausa
    void paused() {
        if (g.editLayout) { arrange(); return; } float W = u.W, H = u.H, w = Math.min(400f, W * .68f), x = (W - w) * .5f, gap = 6f, h = Math.max(30f, Math.min(42f, (H - 44f - 6 * gap - 2f) / 6f)), y = Math.max(0f, (H - 44f - 6 * (h + gap)) * .4f), lw = 84f; int k;
        u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0xB8050709); u.push(0f, -16f, 0f); u.text("PAUSA", x, y + 32f, 42f, Ui.TXT, L, u.big); u.fit(g.race.pl.name + (g.race.battle ? "  •  " + g.me.score + " x " + g.race.arena.foe(g.me).score : "  •  volta " + Math.max(1, g.me.lap + 1)), x + w, y + 30f, 13f, Ui.AMBER, R, u.semi, w * .5f); u.pop(); y += 42f; u.push(0f, 16f, .03f);
        if (u.btn("CONTINUAR ▶", x, y, w, h, Ui.PRIMARY)) { g.paused = false; g.editLayout = false; } y += h + gap;
        if (u.btn("♪ " + g.music.title() + " ▶▶", x, y, w, h, Ui.DARK)) g.music.next(); y += h + gap;
        u.mid("Direção", x, y + h * .5f, 13f, Ui.TXT, L, u.semi, lw); if ((k = u.seg(CT, save.control, x + lw, y, w - lw, h)) >= 0) { save.control = k; g.tiltBase = g.tilt; save.save(); } y += h + gap;
        u.mid("Câmera", x, y + h * .5f, 13f, Ui.TXT, L, u.semi, lw); if ((k = u.seg(GameView.CAM, save.cam, x + lw, y, w - lw, h)) >= 0) { save.cam = k; save.save(); } y += h + gap; float hw = (w - gap) * .5f;
        if (u.btn(save.voice ? "LOCUTOR LIGADO" : "LOCUTOR DESLIGADO", Icon.VOICE, x, y, hw, h, Ui.DARK)) { save.voice = !save.voice; g.ann.voiceOn = save.voice; save.save(); } if (u.btn("REPOSICIONAR BOTÕES", Icon.MOVE, x + hw + gap, y, hw, h, Ui.DARK)) { g.editLayout = true; g.dragCtl = -1; } y += h + gap;
        if (u.btn(g.race.battle ? "ABANDONAR BATALHA" : "ABANDONAR CORRIDA", Icon.EXIT, x, y, w, h, Ui.DANGER)) g.ask(g.race.battle ? "ABANDONAR A BATALHA?" : "ABANDONAR A CORRIDA?", g.mode == 0 ? "Você volta para a campanha e pode largar de novo." : g.race.battle ? "Você sai do globo sem receber prêmio." : "Você sai da pista.", "ABANDONAR", () -> { g.paused = false; g.quitRace(); }); u.pop();
    }
    private static final String[] CT = {"BOTÕES", "JOYSTICK", "INCLINAR"};
    /** Os botões aparecem onde estão e podem ser arrastados. */
    private void arrange() {
        u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0x99050709); controls(); float k = 1f / u.dp, W = u.W;
        for (int i = 0; i < GameView.C_PAUSE; i++) { if (!g.shown(i)) continue; RectF q = g.ctlR[i]; Paint p = u.line(i == g.dragCtl ? 0xFFFFD36A : 0xCC53E07A, 2f); if (i == GameView.C_L || i == GameView.C_R) u.c.drawPath(u.cut(q.left * k - 1f, q.top * k - 1f, q.width() * k + 2f, q.height() * k + 2f, 14f), p); else u.c.drawCircle(q.centerX() * k, q.centerY() * k, q.width() * .5f * k + 2f, p); }
        u.icon(Icon.MOVE, W * .5f - 176f, 14f, 20f, Ui.AMBER); u.mid("ARRASTE OS BOTÕES PARA ONDE PREFERIR", W * .5f + 10f, 14f, 24f, Ui.TXT, C, u.head, 340f); float bw = Math.min(190f, W * .3f);
        if (u.btn("CONCLUÍDO ✓", W * .5f - bw - 5f, 32f, bw, 38f, Ui.OK)) { g.editLayout = false; save.save(); } if (u.btn("RESTAURAR PADRÃO", Icon.RESET, W * .5f + 5f, 32f, bw, 38f, Ui.DARK)) { java.util.Arrays.fill(save.ctlOff, 0f); g.layoutControls(); save.save(); }
    }
}
