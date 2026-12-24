package com.rafa.metalracing;

import android.graphics.Bitmap;

import java.util.List;

/** Telas dos menus: principal, campanha, testes, pilotos, veículos, armas, oficina, configurações, multiplayer e pódio. Medidas em dp. */
final class Screens {
    private static final int L = Ui.L, C = Ui.C, R = Ui.R;
    private final GameView g; private final Ui u; private final Save save;
    Screens(GameView g, Ui u) { this.g = g; this.u = u; save = g.save; }

    void draw(GameView.St st) {
        switch (st) {
            case MENU: menu(); break;
            case CAMPAIGN: campaign(); break;
            case TESTS: tests(); break;
            case DUEL: duel(); break;
            case PILOT: pilot(); break;
            case PICK_CAR: pickCar(); break;
            case PICK_WEAPON: pickWeapon(); break;
            case WORKSHOP: workshop(); break;
            case LOBBY: lobby(); break;
            case SETTINGS: settings(); break;
            case PODIUM: podium(); break;
            case PRIZE: prize(); break;
            case CREDITS: credits(); break;
            case BENCH: bench(); break;
            default: break;
        }
    }

    // ------------------------------------------------------------------ apoio
    private Loadout view = new Loadout();
    /** Cópia que só troca quando o carro ou as armas mudam (a garagem percebe a troca pelo objeto). */
    private Loadout same(Loadout l) {
        if (view.chassis != l.chassis || !java.util.Arrays.equals(view.weapon, l.weapon) || !java.util.Arrays.equals(view.wlvl, l.wlvl) || !java.util.Arrays.equals(view.part, l.part)) view = l.copy();
        return view;
    }
    private static final int[] NONE = {};
    /** Fora da tela de escolha (lá a escala é a real), os gigantes recuam até caber; ref = comprimento que ainda cabe, em metros. */
    static float fits(Loadout l, float ref) { float[] p = Encaixes.P[l.chassis]; return Math.min(1f, ref / ((p[Encaixes.X1] - p[Encaixes.X0]) * CarGL.K)); }
    /** Carro da garagem com o centro em (x, y), em fração da tela inteira, com zoom e claridade do fundo. */
    private void car(Loadout l, float x, float y, float zoom, float dim, boolean sway, int[] near) {
        if (g.motor.dead) {
            u.c.save(); u.c.scale(1f / u.dp, 1f / u.dp); g.carAt(u.c, x * g.bufW - g.ox, y * g.bufH - g.oy, Math.min(g.H / 10f, g.W / 15f) * Math.min(1.8f, zoom), g.turn, l); u.c.restore(); return;
        }
        Garage k = g.motor.gar; if (k == null) return;
        k.bench.leave(); if (g.st != GameView.St.WORKSHOP && g.st != GameView.St.PICK_WEAPON) k.calm(); k.show = same(l); k.wantX = x; k.wantY = y; k.wantZ = zoom; k.wantDim = dim; k.sway = sway; k.near = near; k.slot = NetSession.SLOT_COLORS[0];
    }
    private static final int[] FACE = {158, 104, 162, 118, 152, 116, 128, 108, 172, 138, 164, 120, 148, 124, 166, 112};
    /** Rosto do piloto recortado da carta; span = largura do recorte em pixels da carta (330×480). */
    private void face(int i, float x, float y, float w, float h, float span, float cut) {
        Bitmap b = g.pilotArt.get(i); u.c.save(); u.c.clipPath(u.cut(x, y, w, h, cut));
        if (b == null) { u.rect(x, y, w, h, 0xFF2A3038); u.icon(Icon.HELMET, x + w * .5f, y + h * .5f, Math.min(w, h) * .7f, Ui.DIM); }
        else { float k = b.getWidth() / 330f, sw = span * k, sh = sw * h / w, fx = (FACE[i * 2] * k - sw * .5f) / (b.getWidth() - sw), fy = (FACE[i * 2 + 1] * k - sh * .5f) / (b.getHeight() - sh); u.image(b, x, y, w, h, Math.min(b.getWidth() / w, b.getHeight() / h) / (sw / w), Math.max(0f, Math.min(1f, fx)), Math.max(0f, Math.min(1f, fy)), 1f); }
        u.c.restore();
    }
    static int weaponIcon(int cat, int w) { return w < 0 ? Icon.PLUS : cat == 0 ? Icon.GUN : cat == 1 ? Icon.MISSILE + w : cat == 2 ? Icon.MINE + w : Icon.NITRO + w; }
    private static final int[] PART_ICON = {Icon.ENGINE, Icon.COIL, Icon.TIRE, Icon.BRAKE, Icon.AERO, Icon.SHIELD};
    /** Fundo inteiro com a imagem do planeta (aproxima devagar) ou, sem ela, a cor do planeta. */
    private void backdrop(String art, float zoom) {
        float w = u.R0 - u.L0, h = u.B0 - u.T0;
        if (!u.image(u.art(art), u.L0, u.T0, w, h, zoom, .5f, .5f, 1f)) u.shade(u.L0, u.T0, w, h, false, 0xFF1A1310, 0xFF070809); g.motor.hide = true;
    }

    // ------------------------------------------------------------------ abertura, carga, avisos e perguntas
    private void logo(float cx, float cy, float w) {
        Bitmap b = u.art("logo.png"); if (b != null) { float h = w * b.getHeight() / b.getWidth(); u.image(b, cx - w * .5f, cy - h * .5f, w, h, 1f, .5f, .5f, 1f); return; }
        u.mid("METAL RACING", cx, cy, w * .22f, Ui.TXT, C, u.big, w);
    }
    private void progress(float k, float y) { float w = Math.min(300f, u.W * .5f), x = (u.W - w) * .5f; u.round(x, y, w, 3.5f, 1.75f, 0x40FFFFFF); if (k > .01f) { u.round(x, y, Math.max(3.5f, w * k), 3.5f, 1.75f, Ui.ORANGE); u.glow(x + w * k, y + 1.75f, 10f, 0x99FF8A3C); } }
    /** Tela de abertura do jogo: imagem, logotipo e progresso. */
    void opening(float t, float k) {
        u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0xFF07080A); Bitmap b = u.art("abertura.jpg"); if (b != null) { if (openT < 0f) openT = t; u.a = Math.min(1f, (t - openT) * 2.5f); u.image(b, u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 1.02f + .10f * (1f - (float) Math.exp(-t / 8f)), .5f, .5f, 1f); u.shade(u.L0, u.H * .72f, u.R0 - u.L0, u.B0 - u.H * .72f, false, 0x00000000, 0xD0000000); u.shade(u.L0, u.T0, u.R0 - u.L0, u.H * .42f - u.T0, false, 0xB0000000, 0x00000000); u.a = 1f; }
        float q = Math.max(0f, Math.min(1f, (t - .15f) / .6f)); q = 1f - (1f - q) * (1f - q) * (1f - q); u.a = q; logo(u.W * .5f, u.H * .17f, Math.min(u.W * .70f, 440f) * (1.12f - .12f * q)); u.a = 1f; progress(k, u.H - 14f);
    }
    private float openT = -1f;
    private static final String[] TIP = {"Dois nitros seguidos se somam: a chama fica amarela, e o impulso é maior e dura mais.", "No looping e no parafuso, entre rápido. Devagar demais, o carro cai.", "O metralhar contínuo aquece a arma. Solte o gatilho antes do superaquecimento.", "Cada carro tem 200 pontos divididos entre cinco características. Escolha conforme a pista.", "Pneu Spike é o melhor no gelo; Lama, na lama; Slick, no asfalto seco.", "Quanto pior a sua última colocação, mais à frente você larga.", "Destruir um adversário rende dinheiro e tira tempo dele.", "Terreno alto nas estatísticas significa menos perda de velocidade na lama e na água.", "Largue minas nas curvas: quem vem atrás tem menos espaço para desviar.", "Em Bogmire o ácido corrói. Prefira a linha seca da pista.", "Prefere correr vendo o carro por trás? Troque a câmera nas Configurações.", "Terminar um planeta dá um veículo que nenhuma loja vende.", "Na garagem, afaste dois dedos sobre o veículo para vê-lo de perto.", "Os botões da corrida podem ser arrastados: pausa, Reposicionar botões."};
    /** Dicas dos modos em que as da corrida não servem. */
    private static final String[] TIP_DUEL = {"Sem embalo para passar pelo teto? O carro faz a meia-volta sozinho e desce.", "Caixa azul: munição e nitro. Caixa vermelha: metade da blindagem de volta.", "Bater com força tira blindagem dos dois carros, e mais do mais leve.", "Empate no fim do tempo: o próximo ponto decide, com golpes cada vez mais fortes."},
        TIP_GLOBE = {"Acelere sem virar o volante: todo carro completa a volta na vertical.", "Sem embalo para passar pelo teto? O carro faz a meia-volta sozinho e desce."}, TIP_TUBE = {"Na descida, siga as setas e suba pela parede. Quem vai reto se solta e bate."};
    /** Carga da corrida: o planeta de destino, uma dica e o progresso. */
    void loading(Race r, float t, float k) {
        u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0xFF07080A); u.a = Math.min(1f, t * 3.5f); u.image(u.art("planeta" + r.planet + ".jpg"), u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 1.04f + .12f * (1f - (float) Math.exp(-t / 6f)), .5f, .5f, 1f);
        float H = u.H; u.shade(u.L0, H * .42f, u.R0 - u.L0, u.B0 - H * .42f, false, 0x00050608, 0xF2050608); int kd = r.track.kind; String s = kd == 1 ? "PISTA DE TESTES" : kd == 2 ? "GLOBO DA MORTE" : kd == 3 ? "DOIS NÍVEIS" : kd == 4 ? "DRIFT" : kd == 5 ? "TUBO" : r.pl.name.toUpperCase(); if (r.battle) s = "BATALHA NO GLOBO";
        u.push(-20f, 0f, .05f); u.text(s, 0f, H - 66f, 50f, Ui.mix(r.pl.accent | 0xFF000000, 0xFFFFFFFF, .25f), L, u.big); u.text(g.mode == 0 ? Catalog.DIV_NAME[save.div] + ", corrida " + (save.race + 1) + " de " + Catalog.racesIn(save.div) + "  •  " + r.laps + " voltas" : r.pl.name + (r.battle ? "  •  vence quem destruir o rival " + Arena.GOAL + " vezes" : r.laps < 999 ? "  •  " + r.laps + " voltas" : ""), 1f, H - 51f, 13.5f, Ui.AMBER, L, u.semi); u.pop();
        if (tipOf != r) { tipOf = r; String[] ts = r.battle ? TIP_DUEL : kd == 2 ? TIP_GLOBE : kd == 5 ? TIP_TUBE : TIP; tip = (tip + 1 + (int) (System.nanoTime() / 1000 % Math.max(1, ts.length - 1))) % ts.length; tipText = ts[tip]; } u.para(tipText, 1f, H - 32f, u.W * .8f, 13f, 0xFFD7DDE5, 1);
        float w = u.R0 - u.L0; u.rect(u.L0, u.B0 - 4f, w, 4f, 0x33FFFFFF); u.rect(u.L0, u.B0 - 4f, w * k, 4f, Ui.ORANGE); u.a = 1f;
    }
    private Race tipOf; private int tip; private String tipText = "";
    /** Aviso curto que sobe na parte de baixo da tela, acima dos botões principais; t = tempo que ainda falta. */
    void toast(String s, float t) {
        float k = Ui.still ? 1f : Math.max(0f, Math.min(1f, Math.min(t / .22f, (2.5f - t) / .18f))), w = Math.min(u.W - 16f, u.width(s, 15f, u.semi) + 34f), x = (u.W - w) * .5f, y = u.H - (g.st == GameView.St.RACE ? 38f : 90f) + 16f * (1f - k); u.a = k; u.c.drawPath(u.cut(x, y, w, 32f, 8f), u.fill(0xF2141920)); u.c.drawPath(u.path, u.line(0xB3FF8A3C, 1.2f)); u.mid(s, u.W * .5f, y + 16f, 15f, Ui.TXT, C, u.semi, w - 22f); u.a = 1f;
    }
    /** Pergunta por cima da tela. */
    void dialog(GameView.Dlg d, float dt) {
        d.t += dt; float q = Ui.still ? 1f : Math.min(1f, d.t / .16f), w = Math.min(400f, u.W * .74f), bh = 42f; int n = u.wrap(d.msg, w - 40f, 14f, u.body, 4); float h = 62f + n * 17.4f + 16f + bh + 14f, x = (u.W - w) * .5f, y = (u.H - h) * .5f + 14f * (1f - q);
        u.a = q; u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0xB8040507); u.panel(x, y, w, h, 0xF7131820, 0x4DFFFFFF); u.fit(d.title, x + 20f, y + 36f, 26f, 0xFFFFD9A8, L, u.head, w - 40f); u.para(d.msg, x + 20f, y + 60f, w - 40f, 14f, Ui.TXT, 4);
        float by = y + h - bh - 14f, hw = (w - 48f) * .5f; boolean no = u.btn("CANCELAR", x + 20f, by, hw, bh, Ui.DARK), ok = u.btn(d.yes, x + 28f + hw, by, hw, bh, d.yes.startsWith("APAGAR") || d.yes.startsWith("ABANDONAR") ? Ui.DANGER : Ui.PRIMARY); u.a = 1f;
        if (no || ok) { g.dlg = null; g.tapX = -1; if (ok) d.run.run(); }
    }

    // ------------------------------------------------------------------ créditos
    private String[] cred;
    private void credits() {
        float W = u.W, H = u.H, w = Math.min(560f, W - 20f), x = (W - w) * .5f, y0 = 42f; if (g.motor.gar != null) g.motor.gar.wantDim = .22f; u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0xB3050608);
        if (cred == null) { cred = new String[0]; try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(g.act.getAssets().open("creditos.txt"), "UTF-8"))) { java.util.ArrayList<String> l = new java.util.ArrayList<>(); for (String s; (s = r.readLine()) != null; ) l.add(s); cred = l.toArray(cred); } catch (Exception ignored) { } }
        if (u.top("CRÉDITOS", null, false)) { g.go(GameView.St.SETTINGS); return; }
        u.c.save(); u.c.clipRect(u.L0, y0, u.R0, u.B0); u.scroll = g.scroll / u.dp; u.c.translate(0f, -u.scroll); u.list = true; float y = y0 + 6f;
        for (String s : cred) { if (s.isEmpty()) y += 9f; else if (s.startsWith("# ")) { y += 20f; if (s.length() > 2) u.fit(s.substring(2), x, y, 22f, 0xFFFFD08A, L, u.head, w); y += 4f; } else { y += 12f; y = u.para(s, x, y, w, 12.5f, 0xFFD7DDE5, 9) - 12f; } }
        u.list = false; u.c.restore(); g.maxScroll = Math.max(0f, y + 20f - H) * u.dp;
    }

    // ------------------------------------------------------------------ principal
    private void menu() {
        float W = u.W, H = u.H, cw = Math.max(232f, Math.min(290f, W * .40f)), gap = 6f, bh = Math.max(30f, Math.min(42f, (H - 133f) / 4f - gap)), y = Math.max(0f, (H - (133f + 4 * (bh + gap))) * .5f);
        Loadout mine = save.started ? save.lo : first(); car(mine, .685f, .60f, fits(mine, 10.4f), 1f, true, NONE);
        u.shade(u.L0, u.T0, cw * 1.95f - u.L0, u.B0 - u.T0, true, 0xF4060709, 0x00060709);
        Pilots.Pilot pi = Pilots.ALL[save.pilot];
        u.push(-24f, 0f, 0f);
        if (save.started) {
            face(save.pilot, 0, y, 40f, 40f, 168f, 7f); u.c.drawPath(u.cut(0, y, 40f, 40f, 7f), u.line(0xB3FF8A3C, 1.2f));
            u.fit(pi.full, 48f, y + 17f, 22f, Ui.TXT, L, u.head, cw - 50f); u.icon(Icon.CASH, 57f, y + 30f, 17f, Ui.GREEN); u.text(g.money(save.cash), 69f, y + 36f, 19f, 0xFFB6F7C8, L, u.head);
        } else { logo(111f, y + 16f, 226f); u.body("Combate, corrida e heavy metal", 4f, y + 42f, 12f, Ui.AMBER, L); }
        u.pop();
        // campanha
        float y1 = y + 49f, h1 = 84f; String lab = save.started ? "CAMPANHA" : "NOVA CAMPANHA"; Catalog.Planet pl = Catalog.PLANETS[save.planet]; u.push(-34f, 0f, .05f);
        boolean go = u.hit(lab, 0, y1, cw, h1), dn = u.down(0, y1, cw, h1);
        u.c.save(); u.c.clipPath(u.cut(0, y1, cw, h1, 12f)); if (!u.image(u.art("planeta" + save.planet + ".jpg"), 0, y1, cw, h1, 1.12f + .05f * (float) Math.sin(g.now * .25), .55f, .55f, dn ? .7f : .92f)) u.rect(0, y1, cw, h1, 0xFF3A1608);
        u.shade(0, y1, cw, h1, true, 0xE60B0604, 0x260B0604); u.c.restore(); u.c.drawPath(u.cut(0, y1, cw, h1, 12f), u.line(dn ? Ui.ORANGE : 0x99FF8A3C, 1.4f)); u.rect(0, y1 + 12f, 3.2f, h1 - 12f, Ui.ORANGE);
        u.fit(lab, 14f, y1 + 31f, 33f, Ui.TXT, L, u.big, cw - 26f);
        if (save.started) {
            u.fit(pl.name + "  •  " + Catalog.DIV_NAME[save.div] + "  •  Corrida " + (save.race + 1) + "/" + Catalog.racesIn(save.div), 14f, y1 + 48f, 12.5f, 0xFFFFDDBB, L, u.semi, cw - 64f);
            float bw = cw - 74f, k = Math.min(1f, save.points / (float) Catalog.pointsNeeded(save.div)); u.round(14f, y1 + 58f, bw, 5f, 2.5f, 0x59FFFFFF); u.round(14f, y1 + 58f, Math.max(5f, bw * k * u.in(.25f)), 5f, 2.5f, Ui.AMBER);
            u.body(save.points + " de " + Catalog.pointsNeeded(save.div) + " pontos para avançar", 14f, y1 + 76f, 11f, Ui.DIM, L);
        } else u.para("Escolha piloto, carro e arma. Seis planetas esperam por você.", 14f, y1 + 49f, cw - 74f, 12.5f, 0xFFFFDDBB, 2);
        u.c.drawCircle(cw - 27f, y1 + h1 - 27f, 17f, u.fill(dn ? 0xFFFFC08A : Ui.ORANGE)); u.icon(Icon.PLAY, cw - 26f, y1 + h1 - 27f, 23f, Ui.INK); u.pop();
        if (go) { if (save.started) g.go(GameView.St.CAMPAIGN); else g.startNewGame(); }
        // demais opções: uma por linha, e as duas últimas dividem a quarta
        String[] op = {"MULTIPLAYER (1-4)", "BATALHA NO GLOBO", "PISTA DE TESTES", "OFICINA", "CONFIGURAÇÕES"}; int[] ic = {Icon.GROUP, Icon.DUEL, Icon.FLAG, Icon.WRENCH, Icon.GEAR};
        for (int i = 0; i < 5; i++) {
            float wo = cw * .41f; u.push(-34f, 0f, .09f + i * .035f); boolean k = u.btn(op[i], ic[i], i == 4 ? wo + gap : 0f, y1 + h1 + gap + Math.min(3, i) * (bh + gap), i == 3 ? wo : i == 4 ? cw - wo - gap : cw, bh, Ui.DARK); u.pop();
            if (k) switch (i) { case 0: g.netDuel = false; g.lobbyMode = 0; g.closeNet(); g.go(GameView.St.LOBBY); break; case 1: g.go(GameView.St.DUEL); break; case 2: g.go(GameView.St.TESTS); break; case 3: if (save.started) g.openWorkshop(false); else g.startNewGame(); break; default: g.go(GameView.St.SETTINGS); }
        }
        // carro e música
        Catalog.Chassis ch = save.lo.ch(); u.push(24f, 0f, .12f);
        if (save.started) { u.text(ch.name.toUpperCase(), W, H - 40f, 30f, Ui.TXT, R, u.head); u.body(ch.kind, W, H - 27f, 12.5f, Ui.AMBER, R); }
        String t = "♪ " + g.music.title() + " ▶▶"; float tw = Math.min(W - cw - 20f, u.width(g.music.title(), 11.5f, u.semi) + 34f), tx = W - tw; if (u.hit(t, tx, H - 24f, tw, 24f)) g.music.next();
        u.icon(Icon.NOTE, tx + 7f, H - 6f, 12f, Ui.DIM); u.fit(g.music.title(), tx + 15f, H - 2f, 11.5f, Ui.DIM, L, u.semi, tw - 32f); u.icon(Icon.NEXT, W - 6f, H - 6f, 14f, Ui.TXT); u.pop();
    }
    private Loadout first; private Loadout first() { if (first == null) { first = new Loadout(); first.chassis = Catalog.COVER_CAR; } return first; }

    // ------------------------------------------------------------------ campanha
    private void campaign() {
        final Catalog.Planet pl = Catalog.PLANETS[save.planet]; float W = u.W, H = u.H, sw = Math.min(150f, W * .19f), aw = W - sw - 14f, bh = Math.max(40f, Math.min(48f, H * .14f)); int n = Catalog.racesIn(save.div), need = Catalog.pointsNeeded(save.div), ac = Ui.mix(pl.accent | 0xFF000000, 0xFFFFFFFF, .15f);
        if (g.motor.gar != null) g.motor.gar.show = same(save.lo);
        backdrop("planeta" + save.planet + ".jpg", 1.05f + .03f * (float) Math.sin(g.now * .15)); u.shade(u.L0, u.T0, W * .84f, u.B0 - u.T0, true, 0xF207080A, 0x0007080A); u.shade(u.L0, H * .5f, u.R0 - u.L0, u.B0 - H * .5f, false, 0x0007080A, 0xD807080A);
        if (u.top("CAMPANHA", null, true)) { g.go(GameView.St.MENU); return; }
        float y = 48f + Math.max(0f, (H - 296f) * .22f); u.push(-26f, 0f, .03f);
        u.text("PLANETA " + (save.planet + 1) + " DE 6", 1f, y + 9f, 12f, Ui.AMBER, L, u.bold); u.fit(pl.name.toUpperCase(), 0, y + 47f, 52f, ac, L, u.big, aw); u.fit(pl.theme, 1f, y + 64f, 13.5f, Ui.TXT, L, u.semi, aw); u.pop(); y += 5f;
        float x = 0; u.push(-26f, 0f, .08f); x += u.tag(Catalog.DIV_NAME[save.div].toUpperCase(), Icon.MEDAL, x, y + 68f, 19f, Ui.AMBER) + 6f; if (pl.gravity < 1f) x += u.tag("GRAVIDADE " + String.format(java.util.Locale.US, "%.2f", pl.gravity).replace('.', ',') + " g", Icon.INFO, x, y + 68f, 19f, Ui.CYAN) + 6f;
        // corridas da divisão e pontos
        float y2 = y + 100f, bw = Math.min(300f, aw * .72f), q = (bw - (n - 1) * 5f) / n; u.text("CORRIDA " + (save.race + 1) + " DE " + n, 1f, y2, 12.5f, Ui.TXT, L, u.bold); u.text(save.points + " / " + need + " PONTOS", bw, y2, 12.5f, save.points >= need ? Ui.GREEN : 0xFFE3E7ED, R, u.bold);
        for (int i = 0; i < n; i++) u.c.drawPath(u.cut(i * (q + 5f), y2 + 5f, q, 7f, 2.4f), u.fill(i < save.race ? Ui.ORANGE : i == save.race ? Ui.alpha(Ui.AMBER, .55f + .45f * (float) Math.sin(g.now * 4)) : 0x33FFFFFF));
        float k = Math.min(1f, save.points / (float) need); u.round(0, y2 + 17f, bw, 4f, 2f, 0x33FFFFFF); if (k > 0f) u.round(0, y2 + 17f, Math.max(4f, bw * k * u.in(.2f)), 4f, 2f, save.points >= need ? Ui.GREEN : Ui.AMBER); u.pop();
        // dados da próxima corrida
        float yb = H - bh, y3 = yb - 47f, cw = (aw - 18f) / 4f; String[] a = {"PRÊMIO DO 1º", "LARGADA", "CARRO", "ARMAS"}, b = {g.money(Save.prize(1, save.planet)), Math.max(1, Math.min(4, 5 - save.lastPlace)) + "º LUGAR", save.lo.ch().name, save.weaponCount() + " DE 3"}; int[] ic = {Icon.TROPHY, Icon.FLAG, Icon.CAR, Icon.GUN};
        for (int i = 0; i < 4; i++) { float xx = i * (cw + 6f); u.push(0f, 18f, .10f + .03f * i); u.panel(xx, y3, cw, 39f, 0xA60A0C10, 0x26FFFFFF); u.icon(ic[i], xx + 16f, y3 + 20f, 20f, Ui.AMBER); u.fit(a[i], xx + 30f, y3 + 14f, 10f, Ui.DIM, L, u.bold, cw - 34f); u.fit(b[i], xx + 30f, y3 + 32f, 20f, i == 0 ? 0xFFB6F7C8 : Ui.TXT, L, u.head, cw - 35f); u.pop(); }
        u.push(0f, 20f, .16f); float pw = aw * .48f, hw = (aw - pw - 12f) / 2f;
        boolean go = u.btn("PRÓXIMA CORRIDA ▶", 0, yb, pw, bh, Ui.PRIMARY), wk = u.btn("OFICINA", Icon.WRENCH, pw + 6f, yb, hw, bh, Ui.DARK), pp = u.btn("PILOTO", Icon.HELMET, pw + hw + 12f, yb, hw, bh, Ui.DARK); u.pop();
        if (go) { g.pilotPre = true; g.pilotView = -1; g.go(GameView.St.PILOT); return; } if (wk) { g.openWorkshop(false); return; } if (pp) { g.go(GameView.St.PILOT); return; }
        // planetas
        float py = 42f, ph = (H - py - 5 * 5f) / 6f, px = W - sw;
        for (int i = 0; i < 6; i++) {
            final int id = i; boolean open = i <= save.maxPlanet, cur = i == save.planet; float yy = py + i * (ph + 5f); u.push(30f, 0f, .06f + .03f * i); boolean dn = open && !cur && u.down(px, yy, sw, ph);
            u.c.save(); u.c.clipPath(u.cut(px, yy, sw, ph, 7f)); if (!u.image(u.art("mini" + i + ".jpg"), px, yy, sw, ph, 1f, .5f, .5f, open ? 1f : .30f)) u.rect(px, yy, sw, ph, 0xFF1C2026); u.shade(px, yy, sw, ph, true, 0xC0000000, 0x20000000); u.c.restore();
            u.c.drawPath(u.cut(px, yy, sw, ph, 7f), u.line(cur ? Ui.ORANGE : dn ? Ui.AMBER : 0x40FFFFFF, cur ? 2f : 1f));
            boolean won = (save.done & 1 << i) != 0; float n1 = yy + ph * .34f, n2 = yy + ph * .74f, s2 = Math.min(12f, ph * .27f);
            if (open) u.mid(Catalog.PLANETS[i].name, px + 9f, n1, Math.min(20f, ph * .46f), cur ? 0xFFFFD9A8 : Ui.TXT, L, u.head, sw - 14f); else { u.icon(Icon.LOCK, px + 15f, n1, Math.min(13f, ph * .32f), Ui.DIM); u.mid("PLANETA " + (i + 1), px + 25f, n1, Math.min(17f, ph * .40f), Ui.DIM, L, u.head, sw - 30f); }
            u.icon(won ? Icon.CHECK : Icon.TROPHY, px + 14f, n2, s2 * 1.1f, won ? Ui.GREEN : 0xFFFFD36A); u.mid(Catalog.CHASSIS[Catalog.PRIZE_CAR[i]].name, px + 24f, n2, s2, won ? 0xFFB6F7C8 : 0xFFE3D3A8, L, u.semi, sw - 29f);   // veículo-prêmio do planeta
            u.pop();
            if (open && !cur && u.hit(Catalog.PLANETS[i].name, px, yy, sw, ph)) g.ask("CORRER EM " + Catalog.PLANETS[i].name.toUpperCase() + "?", "A divisão recomeça na primeira corrida desse planeta. Seu dinheiro e seus carros continuam com você.", "IR", () -> { save.planet = id; save.div = 0; save.race = 0; save.points = 0; save.save(); u.enter(); });
        }
    }

    // ------------------------------------------------------------------ pistas de teste
    private static final String[] TN = {"TESTE", "DOIS NÍVEIS", "TUBO", "GLOBO DA MORTE", "DRIFT"}, TA = {"pista1.jpg", "pista4.jpg", "pista6.jpg", "pista3.jpg", "pista5.jpg"}, TD = {"Looping, parafuso, morro e rampa num circuito só. Sem adversários.", "Duas retas sobrepostas ligadas por looping e parafuso: velocidade máxima, sem curvas.", "Duas retas num tubo largo, uma 40 m abaixo da outra. Desça pela parede ou o carro despenca.", "Gire dentro da esfera de aço e tente a volta completa na vertical.", "Pista larga e pneus soltos para derrapar à vontade."};
    private static final int[] TM = {1, 4, 6, 3, 5}, TI = {Icon.LOOP, Icon.SPEED, Icon.COIL, Icon.WEB, Icon.TIRE};
    private void tests() {
        float W = u.W, H = u.H, gap = 8f, cw = (W - 4 * gap) / 5f, y = 44f, h = Math.min(H - y, 330f); y += Math.max(0f, (H - y - h) * .4f);
        car(save.lo, .5f, .6f, 1f, .30f, true, NONE); u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0x8C050608);
        if (u.top("PISTA DE TESTES", "Treine sem gastar e sem ganhar", false)) { g.go(GameView.St.MENU); return; }
        for (int i = 0; i < 5; i++) {
            float x = i * (cw + gap), ih = h * .50f; u.push(0f, 34f, .03f + i * .05f); boolean k = u.hit(TN[i], x, y, cw, h), dn = u.down(x, y, cw, h);
            u.c.drawPath(u.cut(x, y, cw, h, 12f), u.fill(0xE00C0F14)); u.c.save(); u.c.clipPath(u.cut(x, y, cw, h, 12f)); if (!u.image(u.art(TA[i]), x, y, cw, ih, 1.05f, .5f, .5f, 1f)) u.icon(TI[i], x + cw * .5f, y + ih * .5f, 62f, 0x66FFFFFF); u.shade(x, y + ih * .55f, cw, ih * .45f + 1f, false, 0x000C0F14, 0xFF0C0F14); u.c.restore();
            u.c.drawPath(u.cut(x, y, cw, h, 12f), u.line(dn ? Ui.ORANGE : 0x40FFFFFF, dn ? 2f : 1f)); String nm = TN[i]; int sp = nm.lastIndexOf(' ');
            if (sp > 0 && u.width(nm, 27f, u.big) > (cw - 20f) * 1.2f) { u.fit(nm.substring(0, sp), x + 11f, y + ih - 10f, 27f, Ui.TXT, L, u.big, cw - 20f); nm = nm.substring(sp + 1); }   // nome comprido: em duas linhas, a primeira sobre a foto
            u.fit(nm, x + 11f, y + ih + 14f, 27f, Ui.TXT, L, u.big, cw - 20f); u.para(TD[i], x + 11f, y + ih + 31f, cw - 20f, 11.5f, Ui.DIM, Math.max(3, (int) ((h - ih - 62f) / 14.3f) + 1));
            u.c.drawCircle(x + cw - 22f, y + h - 21f, 13f, u.fill(Ui.ORANGE)); u.icon(Icon.PLAY, x + cw - 21.4f, y + h - 21f, 18f, Ui.INK); u.pop(); if (k) { g.startRace(TM[i]); return; }
        }
    }

    // ------------------------------------------------------------------ batalha no Globo da Morte
    private void duel() {
        float W = u.W, H = u.H, gap = 12f, cw = (W - gap) * .5f, y = 44f, h = Math.min(H - y, 320f), ih = h * .56f; y += Math.max(0f, (H - y - h) * .4f); int p = save.planet;
        car(save.lo, .5f, .6f, 1f, .30f, true, NONE); u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0x8C050608);
        if (u.top("BATALHA NO GLOBO", "Vence quem destruir o rival " + Arena.GOAL + " vezes", false)) { g.go(GameView.St.MENU); return; }
        String[] n = {"CONTRA O COMPUTADOR", "CONTRA OUTRO JOGADOR"}, d = {"O rival muda a cada batalha: outro piloto, outro veículo, outras armas.", "Dois aparelhos, na mesma rede Wi-Fi ou pela internet. Um cria a sala, o outro entra."};
        for (int i = 0; i < 2; i++) {
            float x = i * (cw + gap); u.push(0f, 34f, .03f + i * .06f); boolean k = u.hit(n[i], x, y, cw, h), dn = u.down(x, y, cw, h);
            u.c.drawPath(u.cut(x, y, cw, h, 12f), u.fill(0xE00C0F14)); u.c.save(); u.c.clipPath(u.cut(x, y, cw, h, 12f)); if (!u.image(u.art("batalha" + (i + 1) + ".jpg"), x, y, cw, ih, 1.05f, .5f, .5f, 1f)) u.icon(Icon.DUEL, x + cw * .5f, y + ih * .5f, 62f, 0x66FFFFFF); u.shade(x, y + ih * .55f, cw, ih * .45f + 1f, false, 0x000C0F14, 0xFF0C0F14); u.c.restore();
            u.c.drawPath(u.cut(x, y, cw, h, 12f), u.line(dn ? Ui.ORANGE : 0x40FFFFFF, dn ? 2f : 1f)); u.fit(n[i], x + 14f, y + ih + 17f, 30f, Ui.TXT, L, u.big, cw - 28f); u.para(d[i], x + 14f, y + ih + 34f, cw - 28f, 12.5f, Ui.DIM, 2);
            float yb = y + h - 21f; u.icon(i == 0 ? Icon.CASH : Icon.WIFI, x + 21f, yb, 16f, i == 0 ? Ui.GREEN : Ui.CYAN); u.mid(i == 0 ? "Vitória " + g.money(Save.duelPrize(true, p)) + "  •  Derrota " + g.money(Save.duelPrize(false, p)) : "2 aparelhos  •  mesmos prêmios", x + 34f, yb, 12.5f, i == 0 ? 0xFFB6F7C8 : Ui.TXT, L, u.semi, cw - 80f);
            u.c.drawCircle(x + cw - 24f, yb - 2f, 15f, u.fill(Ui.ORANGE)); u.icon(Icon.PLAY, x + cw - 23.3f, yb - 2f, 20f, Ui.INK); u.pop();
            if (k) { if (i == 1) { g.netDuel = true; g.lobbyMode = 0; g.closeNet(); g.go(GameView.St.LOBBY); } else if (save.started) g.startRace(7); else g.startNewGame(); return; }
        }
    }

    // ------------------------------------------------------------------ piloto
    private static final String[] ATR = {"VELOCIDADE", "BLINDAGEM", "DANO"}; private static final int[] ATI = {Icon.SPEED, Icon.SHIELD, Icon.GUN}, ATC = {0xFFFFC233, 0xFFFF8F38, 0xFFFF5A3C};
    private void bars(Pilots.Pilot q, float x, float y, float w, float h) {   // atributos em cinco traços (x, y = canto; h = altura das três linhas)
        int[] v = {q.speed, q.armor, q.weapon}; float rh = h / 3f, pw = w / 5f; for (int r = 0; r < 3; r++) for (int k = 0; k < 5; k++) u.rect(x + k * pw, y + r * rh + rh * .2f, pw - Math.max(.8f, pw * .12f), rh * .6f, k < v[r] ? ATC[r] : 0xFF555555);
    }
    private void pilot() {
        if (g.pilotView < 0) g.pilotView = save.pilot; int v = g.pilotView; final Pilots.Pilot pi = Pilots.ALL[v]; boolean pre = g.pilotPre || g.pilotNew;
        float W = u.W, H = u.H, top = 42f, bh = Math.max(40f, Math.min(48f, H * .14f)), ch = Math.min(H - top, 420f), cw = ch * 330f / 480f, y0 = top + Math.max(0f, (H - top - ch) * .5f);
        car(save.lo, .72f, .62f, 1f, .25f, true, NONE); u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0x80050608);
        if (u.top(g.pilotNew ? "ESCOLHA SEU PILOTO" : "PILOTO", g.pilotNew ? "Passo 1 de 3" : g.pilotPre ? "Quem corre desta vez?" : null, false)) { g.pilotView = -1; g.pilotPre = false; if (g.pilotNew) { g.pilotNew = false; g.go(GameView.St.MENU); } else g.go(GameView.St.CAMPAIGN); return; }
        // carta grande
        u.push(-30f, 0f, 0f); g.pilotR.set(0, y0, cw, y0 + ch); u.c.save(); u.c.clipPath(u.cut(0, y0, cw, ch, 10f)); if (!g.pilotArt.draw(u.c, v, g.pilotR)) { u.rect(0, y0, cw, ch, 0xFF2A3038); u.head(pi.shortName, cw * .5f, y0 + ch * .5f, 26f, Ui.TXT, C); }
        else { u.rect(cw * .05f, y0 + ch * .725f, cw * .34f, ch * .125f, 0xFF1B1B1D); bars(pi, cw * .08f, y0 + ch * .735f, cw * .28f, ch * .105f); } u.c.restore(); u.c.drawPath(u.cut(0, y0, cw, ch, 10f), u.line(0xCCFF8A3C, 1.6f)); u.pop();
        // rostos
        float x = cw + 16f, rw = W - x, gap = 5f, fw = (rw - 7 * gap) / 8f, fh = Math.min(ch - bh - 92f, fw * 1.62f);
        for (int i = 0; i < 8; i++) {
            float xx = x + i * (fw + gap), yy = y0 - (i == v ? 3f : 0f), hh = fh + (i == v ? 3f : 0f); u.push(0f, 22f, .04f + .025f * i); if (u.tap(xx, yy, fw, hh)) { g.pilotView = i; g.audio.play(Race.SFX_CLICK); }
            face(i, xx, yy, fw, hh, 132f, 7f); u.c.save(); u.c.clipPath(u.cut(xx, yy, fw, hh, 7f)); if (i != v) u.rect(xx, yy, fw, hh, 0x66050608); u.shade(xx, yy + hh * .55f, fw, hh * .45f, false, 0, 0xF0000000); u.c.restore();
            u.c.drawPath(u.cut(xx, yy, fw, hh, 7f), u.line(i == v ? Ui.ORANGE : i == save.pilot ? Ui.GREEN : 0x40FFFFFF, i == v ? 2.2f : 1f)); u.fit(Pilots.ALL[i].shortName, xx + fw * .5f, yy + hh - 6f, 16f, i == v ? 0xFFFFD9A8 : Ui.TXT, C, u.head, fw - 6f); if (i == save.pilot) u.icon(Icon.CHECK, xx + fw - 9f, yy + 10f, 14f, Ui.GREEN); u.pop();
        }
        // atributos
        float y1 = y0 + fh + 8f + Math.max(0f, ch - bh - 92f - fh) * .4f, cw3 = (rw - 12f) / 3f; u.push(0f, 16f, .16f); u.fit(pi.full, x, y1 + 21f, 30f, 0xFFFFD08A, L, u.big, rw * .62f); if (v == save.pilot) u.tag("ESCOLHIDO", Icon.CHECK, W - u.width("ESCOLHIDO", 12f, u.bold) - 27f, y1 + 3f, 18f, Ui.GREEN);
        int[] val = {pi.speed, pi.armor, pi.weapon}, pct = {Math.round((pi.speedMul() - 1f) * 100), Math.round((pi.armorMul() - 1f) * 100), Math.round((pi.weaponMul() - 1f) * 100)};
        for (int i = 0; i < 3; i++) { float xx = x + i * (cw3 + 6f), yy = y1 + 32f; u.panel(xx, yy, cw3, 42f, 0xA60A0C10, 0x26FFFFFF); u.icon(ATI[i], xx + 15f, yy + 15f, 17f, ATC[i]); u.fit(ATR[i], xx + 27f, yy + 19f, 11f, Ui.DIM, L, u.bold, cw3 - 62f); u.text(String.format(java.util.Locale.US, "%+d%%", pct[i]), xx + cw3 - 8f, yy + 20f, 18f, pct[i] < 0 ? 0xFFFF9A9A : Ui.TXT, R, u.head); for (int k = 0; k < 5; k++) u.c.drawPath(u.cut(xx + 9f + k * (cw3 - 16f) / 5f, yy + 29f, (cw3 - 16f) / 5f - 3f, 6f, 2f), u.fill(k < val[i] ? ATC[i] : 0x33FFFFFF)); }
        u.pop(); float yb = y0 + ch - bh, bw = Math.min(230f, rw * .56f); u.push(0f, 16f, .2f); u.para("Os outros sete correm contra você.", x, yb + bh * .5f + 4f, rw - bw - 10f, 12f, Ui.DIM, 1);
        boolean k = u.btn(pre ? "ESCOLHER ▶" : v == save.pilot ? "ESCOLHIDO ✓" : "ESCOLHER", W - bw, yb, bw, bh, pre || v != save.pilot ? Ui.PRIMARY : Ui.DARK); u.pop();
        if (k) { save.pilot = v; save.save(); if (g.pilotNew) { g.pilotNew = false; g.pilotView = -1; g.pickMode = 0; g.pickIdx = 0; g.go(GameView.St.PICK_CAR); return; } if (g.pilotPre) { g.pilotPre = false; g.pilotView = -1; g.openWorkshop(true); } }
    }

    // ------------------------------------------------------------------ escolha do carro
    private final int[] near = new int[2];
    private void pickCar() {
        final int[] ls = g.carList(); g.pickIdx = Math.max(0, Math.min(ls.length - 1, g.pickIdx)); final int ci = ls[g.pickIdx]; final Catalog.Chassis ch = Catalog.CHASSIS[ci]; boolean starter = g.pickMode == 0, locked = !starter && save.locked(ci); final int won = Catalog.prizeOf(ci);
        float W = u.W, H = u.H, pw = Math.max(218f, Math.min(268f, W * .355f)), px = W - pw, bh = Math.max(40f, Math.min(48f, H * .14f));
        Loadout l = new Loadout(); l.chassis = ci; if (starter) { l.weapon[0] = -1; l.weapon[3] = -1; } else l = save.of(ci);   // cada veículo aparece com o que é dele
        near[0] = ls[(g.pickIdx + 1) % ls.length]; near[1] = ls[(g.pickIdx + ls.length - 1) % ls.length]; float mid = (px + u.L0) * .5f + 10f;
        car(l, (mid - u.L0) / (u.R0 - u.L0), .63f, 1.12f * g.carZoom, locked ? .35f : .9f, false, near);
        u.shade(px - 70f, u.T0, u.R0 - px + 70f, u.B0 - u.T0, true, 0x00060709, 0xD8060709);
        if (u.top(starter ? "ESCOLHA SEU CARRO" : "CONCESSIONÁRIA", starter ? "Passo 2 de 3" : null, !starter)) { if (starter) { g.pilotNew = true; g.pilotView = -1; g.go(GameView.St.PILOT); } else g.go(GameView.St.WORKSHOP); return; }
        float ay = H * .54f; if (u.chip("◀", Icon.LEFT, 24f, ay, 19f)) { g.pickIdx = (g.pickIdx + ls.length - 1) % ls.length; u.t = Math.min(u.t, .1f); } if (u.chip("▶", Icon.RIGHT, px - 24f, ay, 19f)) { g.pickIdx = (g.pickIdx + 1) % ls.length; u.t = Math.min(u.t, .1f); }
        // posição na lista
        float dw = Math.min(9f, (px - 120f) / ls.length), dx = mid - ls.length * dw * .5f; for (int i = 0; i < ls.length; i++) u.round(dx + i * dw + 1f, H - 8f, dw - 2f, 3f, 1.5f, i == g.pickIdx ? Ui.ORANGE : !starter && save.locked(ls[i]) ? 0x26FFFFFF : 0x66FFFFFF); u.body((g.pickIdx + 1) + " de " + ls.length, mid, H - 13f, 12f, Ui.DIM, C);
        // dados
        float py = 40f, ph = H - py - bh - 7f, x = px + 12f, iw = pw - 24f, sh = Math.max(15.5f, Math.min(21f, (ph - 88f) / 7.4f)); u.push(30f, 0f, .02f); u.panel(px, py, pw, ph); float y = py + 26f; u.fit(ch.name.toUpperCase(), x, y, 29f, locked ? Ui.DIM : Ui.TXT, L, u.big, iw); y += 14f;
        u.fit(ch.kind.toUpperCase() + (won >= 0 ? "  •  PRÊMIO DO PLANETA " + (won + 1) : ""), x, y, 11.5f, Ui.AMBER, L, u.bold, iw); y += 15f; int ml = Math.max(1, Math.min(5, (int) ((py + ph - 5 * sh - 26f - y) / 14f) + 1)); u.para(GameView.classDesc(ch), x, y, iw, 11.3f, 0xFFC9D0D9, ml);
        int[] pt = Catalog.points(l); float ys = py + ph - 5 * sh - 21f; u.stats(ch.pts, pt, x, ys, iw, sh); int tot = 0; for (int k : pt) tot += k; float yt = py + ph - 11f; u.rect(x, yt - 9f, iw, .8f, 0x33FFFFFF);
        u.mid("TOTAL " + tot, x, yt, 15f, 0xFFFFD08A, L, u.head, iw * .5f); u.mid("RESISTÊNCIA " + (int) Catalog.bliOf(pt[Catalog.BLI]), x + iw, yt, 11f, Ui.DIM, R, u.bold, iw * .62f); u.pop();
        // ação
        float by = H - bh; u.push(30f, 0f, .08f); boolean owned = save.ownChassis[ci], using = save.lo.chassis == ci;
        if (starter) { if (u.btn("ESCOLHER ▶", px, by, pw, bh, Ui.PRIMARY)) { g.pickCar = ci; g.pickIdx = 0; g.go(GameView.St.PICK_WEAPON); } }
        else if (using) u.btn("EM USO ✓", px, by, pw, bh, Ui.DARK);
        else if (owned) { if (u.btn("USAR ESTE", Icon.CAR, px, by, pw, bh, Ui.PRIMARY)) { save.use(ci); g.toast(ch.name + " pronto na oficina"); } }
        else if (locked) u.btn(won >= 0 ? "🔒 TERMINE O PLANETA " + (won + 1) : "🔒 PLANETA " + (ch.unlock + 1), px, by, pw, bh, Ui.LOCKED);
        else if (u.btn("COMPRAR " + g.money(ch.price), Icon.CASH, px, by, pw, bh, save.funds() >= ch.price ? Ui.BUY : Ui.LOCKED)) {
            if (save.funds() < ch.price) g.toast("Faltam " + g.money(ch.price - save.funds()));
            else g.ask("COMPRAR " + ch.name.toUpperCase() + "?", "O preço é " + g.money(ch.price) + ". Restam " + g.money(save.funds() - ch.price) + (save.sandbox ? ", com o que foi gasto no veículo atual de volta." : ". Ele vem só com o equipamento de fábrica: as armas e as peças dos outros veículos ficam neles."), "COMPRAR", () -> { if (save.funds() < ch.price || save.ownChassis[ci]) return; save.buyCar(ci); g.toast(ch.name + " comprado!"); g.audio.play(Race.SFX_CASH); });
        }
        u.pop();
    }

    // ------------------------------------------------------------------ veículo-prêmio
    private void prize() {
        final int p = g.prizePlanet(), ci = Catalog.PRIZE_CAR[p]; final Catalog.Chassis ch = Catalog.CHASSIS[ci]; float W = u.W, H = u.H, pw = Math.max(218f, Math.min(268f, W * .355f)), px = W - pw, bh = Math.max(40f, Math.min(48f, H * .14f)), mid = (px + u.L0) * .5f + 6f;
        Loadout l = save.of(ci);
        float[] e = Encaixes.P[ci]; float room = 9f * (px - u.L0) / (u.B0 - u.T0), fit = Math.min(1.12f, Math.min(.86f * room / ((e[Encaixes.X1] - e[Encaixes.X0]) * CarGL.K), 4.35f / (e[Encaixes.H] * CarGL.K)));   // o veículo inteiro cabe entre o título e a ficha
        car(l, (mid - u.L0) / (u.R0 - u.L0), .68f, fit * g.carZoom, 1f, false, NONE);
        u.shade(px - 70f, u.T0, u.R0 - px + 70f, u.B0 - u.T0, true, 0x00060709, 0xD8060709); u.shade(u.L0, u.T0, u.R0 - u.L0, H * .46f - u.T0, false, 0xD0060709, 0x00060709); u.glow(mid, H * .98f, 230f, 0x40FFB020);
        if (!Ui.still && u.t < 9f) {   // papel picado
            u.c.save(); for (int i = 0; i < 46; i++) { float a = (i * .618034f) % 1f, b = (i * .414214f) % 1f, q = u.t * (.16f + .13f * b) - .25f * a; if (q < 0f || q > 1f) continue; float x = u.L0 + (u.R0 - u.L0) * a + 16f * (float) Math.sin(u.t * (1.4f + b) + i), y = u.T0 + (u.B0 - u.T0) * q, w = 2.2f + 5.2f * Math.abs((float) Math.sin(u.t * (3f + 2f * a) + i * 2f)); u.rect(x - w * .5f, y, w, 4.2f, Ui.alpha(i % 4 == 0 ? Ui.ORANGE : i % 4 == 1 ? Ui.AMBER : i % 4 == 2 ? Ui.CYAN : 0xFFFFFF, Math.min(1f, (1f - q) * 4f))); } u.c.restore();
        }
        u.push(-26f, 0f, .05f); u.icon(Icon.TROPHY, 9f, 12f, 19f, 0xFFFFD36A); u.fit(Catalog.PLANETS[p].name.toUpperCase() + " CONCLUÍDO", 23f, 17f, 15f, Ui.AMBER, L, u.bold, px - 40f); u.fit("VOCÊ GANHOU O " + ch.name.toUpperCase(), 0f, 55f, 44f, 0xFFFFE3B0, L, u.big, px - 14f); u.para("Prêmio do planeta " + (p + 1) + ". Nenhuma loja vende este veículo.", 1f, 72f, px - 20f, 13f, Ui.TXT, 2); u.pop();
        float py = 0f, bb = 2f * bh + 6f, ph = H - py - bb - 7f, x = px + 12f, iw = pw - 24f, sh = Math.max(15.5f, Math.min(22f, (ph - 88f) / 7.4f)); u.push(30f, 0f, .12f); u.panel(px, py, pw, ph); float y = py + 26f; u.fit(ch.name.toUpperCase(), x, y, 29f, Ui.TXT, L, u.big, iw); y += 14f; u.fit(ch.kind.toUpperCase(), x, y, 11.5f, Ui.AMBER, L, u.bold, iw); y += 15f;
        float ys = py + ph - 5 * sh - 7f; int ml = Math.max(1, Math.min(6, (int) ((ys - 6f - y) / 14f) + 1)); u.para(GameView.classDesc(ch), x, y, iw, 11.3f, 0xFFC9D0D9, ml); u.stats(ch.pts, Catalog.points(l), x, ys, iw, sh); u.pop();
        u.push(30f, 0f, .2f); boolean use = u.btn("CORRER COM ELE ▶", px, H - bb, pw, bh, Ui.PRIMARY), keep = u.btn("GUARDAR NA GARAGEM", px, H - bh, pw, bh, Ui.DARK); u.pop(); if (use || keep) g.prizeDone(use);
    }

    // ------------------------------------------------------------------ escolha da arma
    private void meter(String n, String v, float k, float x, float y, float w, int color) { u.fit(n, x, y + 10f, 11.5f, Ui.DIM, L, u.semi, w * .5f); u.fit(v, x + w, y + 10f, 15f, Ui.TXT, R, u.head, w * .55f); u.round(x, y + 14f, w, 4f, 2f, 0x2EFFFFFF); if (k > 0f) u.round(x, y + 14f, Math.max(4f, w * Math.min(1f, k) * u.in(.15f)), 4f, 2f, color); }
    private void pickWeapon() {
        int[][] ls = g.weaponList(); g.pickIdx = Math.max(0, Math.min(ls.length - 1, g.pickIdx)); final int cat = ls[g.pickIdx][0], wi = ls[g.pickIdx][1]; final Catalog.Weapon wd = Catalog.WEAPONS[cat][wi]; boolean starter = g.pickMode == 0, empty = !starter && save.lo.weapon[cat] < 0; int lvl = starter ? 0 : save.lvl(cat, wi);
        float W = u.W, H = u.H, pw = Math.max(218f, Math.min(268f, W * .355f)), px = W - pw, bh = Math.max(40f, Math.min(48f, H * .14f)), lw = Math.min(176f, W * .27f);
        Loadout l = new Loadout(); if (starter) { l.chassis = g.pickCar; l.weapon[0] = -1; l.weapon[3] = -1; l.weapon[cat] = wi; } else { l = save.lo.copy(); l.weapon[cat] = wi; l.wlvl[cat] = lvl; }
        car(l, ((lw + px) * .5f - u.L0) / (u.R0 - u.L0), .62f, .98f * g.carZoom, .75f, true, NONE); u.shade(px - 70f, u.T0, u.R0 - px + 70f, u.B0 - u.T0, true, 0x00060709, 0xD8060709); u.shade(u.L0, u.T0, lw + 50f - u.L0, u.B0 - u.T0, true, 0xD0060709, 0x00060709);
        if (u.top(starter ? "ESCOLHA SUA ARMA" : (empty ? "ACRESCENTAR ARMA" : "TROCAR ARMA"), starter ? "Passo 3 de 3" : GameView.slotName(cat), !starter)) { if (starter) { g.pickIdx = 0; g.go(GameView.St.PICK_CAR); } else g.go(GameView.St.WORKSHOP); return; }
        // lista
        float ih = Math.min(62f, (H - 42f - (ls.length - 1) * 6f) / Math.max(4, ls.length));
        for (int i = 0; i < ls.length; i++) {
            int kc = ls[i][0], kw = ls[i][1]; Catalog.Weapon q = Catalog.WEAPONS[kc][kw]; float y = 42f + i * (ih + 6f); boolean s = i == g.pickIdx, own = !starter && save.has(kc, kw); u.push(-26f, 0f, .03f + .03f * i); if (u.hit(q.name, 0, y, lw, ih)) { g.pickIdx = i; u.t = Math.min(u.t, .12f); }
            u.c.drawPath(u.cut(0, y, lw, ih, 8f), u.fill(s ? 0xE63A1A0A : 0xC8101419)); u.c.drawPath(u.cut(0, y, lw, ih, 8f), u.line(s ? Ui.ORANGE : 0x33FFFFFF, s ? 1.8f : 1f)); u.icon(weaponIcon(kc, kw), 23f, y + ih * .5f, Math.min(30f, ih * .66f), s ? Ui.AMBER : Ui.DIM);
            u.fit(q.name, 44f, y + ih * .5f + (starter ? 5f : -1f), 17f, s ? 0xFFFFE3C2 : Ui.TXT, L, u.head, lw - 50f); if (!starter) u.fit(save.lo.weapon[kc] == kw ? "Equipada" : own ? "Comprada" : g.money(q.price), 44f, y + ih * .5f + 13f, 11f, save.lo.weapon[kc] == kw ? Ui.GREEN : own ? Ui.CYAN : Ui.DIM, L, u.semi, lw - 50f); u.pop();
        }
        // dados
        float py = 40f, ph = H - py - bh - 7f, x = px + 12f, iw = pw - 24f, y = py + 26f; u.push(30f, 0f, .02f); u.panel(px, py, pw, ph); u.fit(wd.name, x, y, 26f, Ui.TXT, L, u.big, iw); u.fit(GameView.slotName(cat).toUpperCase(), x, y + 14f, 11f, Ui.AMBER, L, u.bold, iw); int am = Catalog.ammoFor(cat, wi, lvl);
        float ym = py + ph - (starter ? 78f : 100f); u.para(Catalog.WEAPON_DESC[cat][wi], x, y + 31f, iw, 11.8f, 0xFFC9D0D9, Math.max(1, (int) ((ym - y - 34f) / 14.6f) + 1));
        meter("Dano", wd.dmg > 0 ? Math.round(wd.dmg * Catalog.wDmgMul(lvl)) + (cat == 0 ? " por tiro" : "") : "efeito especial", wd.dmg > 0 ? wd.dmg * Catalog.wDmgMul(lvl) / (cat == 0 ? 9f : 60f) : 0f, x, ym, iw, 0xFFFF7A33);
        meter("Recarga", String.format(java.util.Locale.US, "%.2f s", wd.cooldown * Catalog.wCdMul(lvl)).replace('.', ','), 1f - wd.cooldown * Catalog.wCdMul(lvl) / (cat == 0 ? .2f : 2.4f), x, ym + 24f, iw, Ui.CYAN); meter(cat == 3 ? "Carga por corrida" : "Munição por volta", String.valueOf(am), am / (cat == 0 ? 160f : 8f), x, ym + 48f, iw, Ui.GREEN);
        if (!starter) { u.body("Nível " + (lvl + 1) + " de " + (Catalog.WEAPON_MAX_LVL + 1), x, py + ph - 10f, 11.5f, Ui.DIM, L); u.pips(x + iw - 5 * 17f + 3f, py + ph - 16f, lvl + 1, Catalog.WEAPON_MAX_LVL + 1, 14f); } u.pop();
        float by = H - bh; u.push(30f, 0f, .08f); int price = Catalog.weaponBuyPrice(cat, wi);
        if (starter) { if (u.btn("COMEÇAR ▶", px, by, pw, bh, Ui.PRIMARY)) { save.choose(g.pickCar, cat, wi); g.openWorkshop(true); } }
        else if (save.lo.weapon[cat] == wi) u.btn("EQUIPADA ✓", px, by, pw, bh, Ui.DARK);
        else if (save.has(cat, wi)) { if (u.btn("EQUIPAR", weaponIcon(cat, wi), px, by, pw, bh, Ui.PRIMARY)) { save.equip(cat, wi); forge(cat, true); g.go(GameView.St.WORKSHOP); } }
        else if (u.btn((empty ? "ACRESCENTAR " : "COMPRAR ") + g.money(price), Icon.CASH, px, by, pw, bh, save.cash >= price ? Ui.BUY : Ui.LOCKED)) {
            if (save.cash < price) g.toast("Faltam " + g.money(price - save.cash)); else { save.buyWeapon(cat, wi); g.toast(wd.name + " instalada!"); g.audio.play(Race.SFX_CASH); forge(cat, true); g.go(GameView.St.WORKSHOP); }
        }
        u.pop();
    }

    // ------------------------------------------------------------------ oficina
    private static final float RW = 58f, RP = 52f, RT = 92f, RG = 6f, RH = 24f;
    private void workshop() {
        save.sync(); Catalog.Chassis ch = save.lo.ch(); float W = u.W, H = u.H, lw = Math.max(232f, Math.min(330f, W * .40f)), bh = Math.max(38f, Math.min(46f, H * .135f)), sh = Math.max(15f, Math.min(20f, H * .053f)), ys = H - bh - 9f - 5 * sh;
        car(save.lo, (lw * .5f + 4f - u.L0) / (u.R0 - u.L0), Math.max(.36f, Math.min(.56f, ((ys + 10f) * .5f - u.T0) / (u.B0 - u.T0))), Math.min(1.05f, .52f + (ys - 40f) / 330f) * fits(save.lo, 8.6f) * g.carZoom, .85f, true, NONE);
        if (!g.motor.dead && g.motor.gar != null) g.motor.gar.bench.warm(save.lo);
        u.shade(u.L0, ys - 60f, lw + 60f - u.L0, u.B0 - ys + 60f, false, 0x00060709, 0xF0060709); u.shade(lw - 30f, u.T0, u.R0 - lw + 30f, u.B0 - u.T0, true, 0x00060709, 0xE0060709);
        if (u.top(save.sandbox ? "ORÇAMENTO" : "OFICINA", g.preRace && !save.sandbox ? Catalog.PLANETS[save.planet].name + ", corrida " + (save.race + 1) + " de " + Catalog.racesIn(save.div) : null, true)) {
            if (save.sandbox) { if (g.net != null) g.net.setLoadout(save.lo.copy()); g.go(GameView.St.LOBBY); } else { save.save(); g.go(g.preRace ? GameView.St.CAMPAIGN : GameView.St.MENU); } return;
        }
        int[] pt = Catalog.points(save.lo); int tot = 0; for (int k : pt) tot += k; u.push(-24f, 0f, .04f); u.fit(ch.name.toUpperCase(), 0, ys - 7f, 26f, Ui.TXT, L, u.big, lw - 92f); u.text("TOTAL " + tot, lw - 4f, ys - 7f, 19f, 0xFFFFD08A, R, u.head); u.stats(ch.pts, pt, 0, ys, lw - 4f, sh); u.pop();
        float by = H - bh, hw = (lw - 10f) * .5f; u.push(0f, 20f, .08f);
        if (u.btn("TROCAR CARRO", Icon.CAR, 0, by, hw, bh, Ui.DARK)) { g.pickMode = 1; g.pickIdx = GameView.indexOf(Catalog.ORDER, save.lo.chassis); g.go(GameView.St.PICK_CAR); }
        if (save.sandbox) { if (u.btn("PRONTO ✓", hw + 6f, by, hw, bh, Ui.OK)) { save.sync(); if (g.net != null) g.net.setLoadout(save.lo.copy()); g.go(GameView.St.LOBBY); } }
        else if (g.preRace) { if (u.btn("LARGAR! ▶", hw + 6f, by, hw, bh, Ui.PRIMARY)) { save.save(); g.startRace(0); } }
        else if (u.btn("TESTAR ▶", hw + 6f, by, hw, bh, Ui.PRIMARY)) { save.save(); g.startRace(1); }
        u.pop();
        // lista de armas e peças (rola com o dedo)
        float x = lw + 10f, w = W - x - 6f, y0 = 40f, total = 2 * RH + 4 * (RW + RG) + 5 * (RP + RG) + RT + 6f; g.maxScroll = Math.max(0f, total - (H - y0)) * u.dp; g.scroll = Math.max(0f, Math.min(g.maxScroll, g.scroll));
        u.push(34f, 0f, .05f); u.c.save(); u.c.clipRect(x - 2f, y0, u.R0, u.B0); u.scroll = g.scroll / u.dp; u.c.translate(0, -u.scroll); u.list = true; u.listTop = y0; float y = y0;
        u.fit("ARMAS DO " + ch.name.toUpperCase(), x, y + 17f, 20f, 0xFFFFD08A, L, u.head, w - 92f); u.body(save.weaponCount() + " de 3 instaladas", x + w, y + 16f, 11.5f, Ui.DIM, R); y += RH; for (int k = 0; k < 4; k++) { weaponRow(x, y, w, k); y += RW + RG; }
        u.text("PEÇAS DO " + ch.name.toUpperCase(), x, y + 17f, 20f, 0xFFFFD08A, L, u.head); y += RH; for (int k : GameView.UPG_CATS) { partRow(x, y, w, k); y += RP + RG; } tireRow(x, y, w);
        u.list = false; u.c.restore(); u.pop();
        if (g.maxScroll > 0) { float vh = H - y0, th = Math.max(26f, vh * vh / total), ty = y0 + (vh - th) * g.scroll / g.maxScroll; u.round(W - 3f, y0, 3f, vh, 1.5f, 0x1FFFFFFF); u.round(W - 3f, ty, 3f, th, 1.5f, 0x99FF8A3C); }
    }
    private void row(float x, float y, float w, float h, boolean on, int icon) { u.c.drawPath(u.cut(x, y, w, h, 8f), u.fill(0xD0101419)); u.c.drawPath(u.cut(x, y, w, h, 8f), u.line(on ? 0x59FF8A3C : 0x26FFFFFF, 1f)); u.c.drawPath(u.cut(x + 7f, y + h * .5f - 18f, 36f, 36f, 7f), u.fill(on ? 0xFF33180A : 0xFF1A1F27)); u.icon(icon, x + 25f, y + h * .5f, 25f, on ? Ui.AMBER : Ui.DIM); }
    private void weaponRow(float x, float y, float w, final int cat) {
        int wi = save.lo.weapon[cat]; boolean has = wi >= 0; float bw = Math.min(118f, w * .34f), bx = x + w - bw - 6f, tx = x + 51f, tw = bx - tx - 6f; row(x, y, w, RW, has, weaponIcon(cat, wi)); u.fit(GameView.slotName(cat).toUpperCase(), tx, y + 14f, 9.8f, Ui.DIM, L, u.bold, tw);
        if (!has) { u.fit("Vazio", tx, y + 32f, 20f, Ui.MUTE, L, u.head, tw); u.fit(cat == 0 ? "M60 ou Vulcan, simples ou dupla" : cat == 1 ? "Mísseis, morteiro ou EMP" : cat == 2 ? "Minas, óleo, napalm ou flak" : "Nitro ou jatos de salto", tx, y + 47f, 11f, Ui.DIM, L, u.semi, tw); if (u.btn("+ ACRESCENTAR", bx, y + RW * .5f - 15f, bw, 30f, Ui.BUY)) { g.pickMode = 1; g.wpSlot = cat; g.pickIdx = 0; g.go(GameView.St.PICK_WEAPON); } return; }
        Catalog.Weapon wd = Catalog.WEAPONS[cat][wi]; int lvl = save.lvl(cat, wi); boolean max = lvl >= Catalog.WEAPON_MAX_LVL; u.fit(wd.name, tx, y + 32f, 20f, Ui.TXT, L, u.head, tw); u.pips(tx, y + 41f, lvl + 1, Catalog.WEAPON_MAX_LVL + 1, 11f);
        String e; int a0 = Catalog.wAmmoBonus(cat, wi, lvl), n = Math.min(Catalog.WEAPON_MAX_LVL, lvl + 1); if (max) e = "Nível máximo"; else { int d = Math.round((Catalog.wDmgMul(n) - Catalog.wDmgMul(lvl)) * 100), am = Catalog.wAmmoBonus(cat, wi, n) - a0; e = (wd.dmg > 0 ? "+" + d + "% dano" : "−7% recarga") + (am > 0 ? "  +" + am + (cat == 3 ? " carga" : " munição") : ""); } u.fit(e, tx + 74f, y + 47f, 10.5f, max ? Ui.GREEN : 0xFFC9D0D9, L, u.semi, tw - 75f);
        if (u.btn("TROCAR", bx, y + 5f, bw, 22f, Ui.DARK)) { g.pickMode = 1; g.wpSlot = cat; g.pickIdx = wi; g.go(GameView.St.PICK_WEAPON); }
        if (max) { u.btn("MÁXIMO ✓", bx, y + 30f, bw, 23f, Ui.DARK); return; } int price = Catalog.weaponUpgradePrice(cat, wi, lvl + 1);
        if (u.btn("MELHORAR " + g.money(price), bx, y + 30f, bw, 23f, save.cash >= price ? Ui.BUY : Ui.LOCKED)) { if (save.cash < price) g.toast("Faltam " + g.money(price - save.cash)); else { save.upWeapon(cat, wi); g.toast(wd.name + " nível " + (lvl + 2) + "!"); g.audio.play(Race.SFX_REPAIR); forge(cat, false); } }
    }
    /** A arma (ou só a peça do nível novo) chega e é soldada diante do jogador. */
    private void forge(int cat, boolean all) { if (!g.motor.dead && g.motor.gar != null) g.motor.gar.forge(cat, save.lo.weapon[cat], save.lo.wlvl[cat], all); }
    private static final String[] ST = {"VEL", "ACEL", "CTRL", "BLIND", "TERR"};
    private void partRow(float x, float y, float w, int cat) {
        int lvl = save.partLvl[save.lo.chassis][cat]; Catalog.Part[] ps = Catalog.PARTS[cat]; boolean max = lvl >= ps.length - 1; float bw = Math.min(118f, w * .34f), bx = x + w - bw - 6f, tx = x + 51f, tw = bx - tx - 6f; row(x, y, w, RP, lvl > 0, PART_ICON[cat]);
        u.fit(Catalog.PART_CAT[cat].toUpperCase(), tx, y + 13f, 9.8f, Ui.DIM, L, u.bold, tw - ps.length * 12f); u.pips(tx + tw - ps.length * 12f + 3f, y + 7f, lvl + 1, ps.length, 9f); u.fit(ps[lvl].name, tx, y + 30f, 19f, Ui.TXT, L, u.head, tw);
        if (max) { u.fit("Nível máximo", tx, y + 45f, 10.5f, Ui.GREEN, L, u.semi, tw); if (u.btn("MÁXIMO ✓", bx, y + 12f, bw, 28f, Ui.DARK)) g.openBench(cat, 0); return; }
        float cx = tx; int[] a = Catalog.PART_PTS[cat][lvl], b = Catalog.PART_PTS[cat][lvl + 1]; for (int i = 0; i < 5; i++) { int d = b[i] - a[i]; if (d == 0) continue; String s = (d > 0 ? "+" : "−") + Math.abs(d) + " " + ST[i]; if (cx - tx + u.width(s, 9.6f, u.bold) + 12f > tw) break; cx += u.tag(s, -1, cx, y + 35f, 13.5f, d > 0 ? Ui.STAT_COLOR[i] : Ui.RED) + 4f; }
        if (cx - tx < tw - 40f) u.fit(ps[lvl + 1].name, cx + 2f, y + 45f, 10.5f, Ui.DIM, L, u.semi, tw - (cx - tx) - 2f); int price = ps[lvl + 1].price;
        if (u.btn("MELHORAR " + g.money(price), bx, y + 12f, bw, 28f, save.cash >= price ? Ui.BUY : Ui.LOCKED)) g.openBench(cat, 0);
    }
    private void tireRow(float x, float y, float w) {
        int ci = save.lo.chassis, cur = save.partLvl[ci][Catalog.TIRES]; Catalog.Part[] ps = Catalog.PARTS[Catalog.TIRES]; row(x, y, w, RT, true, Icon.TIRE); float tx = x + 51f, tw = w - 57f; u.text("PNEUS", tx, y + 13f, 9.8f, Ui.DIM, L, u.bold); u.fit(ps[cur].name, tx, y + 30f, 19f, Ui.TXT, L, u.head, tw * .5f);
        u.fit("Asfalto " + (int) (ps[cur].v[2] * 100) + "%   Gelo " + (int) (ps[cur].v[3] * 100) + "%   Lama " + (int) (ps[cur].v[4] * 100) + "%", tx, y + 45f, 10.8f, 0xFFC9D0D9, L, u.semi, tw); float cw = (tw - 4 * 4f) / 5f;
        for (int i = 0; i < 5; i++) { boolean own = (save.tireOwn[ci] & 1 << i) != 0, on = i == cur; float xx = tx + i * (cw + 4f), yy = y + RT - 38f; if (u.hit(GameView.TIRE_SHORT[i], xx, yy, cw, 32f) && !on) g.openBench(Catalog.TIRES, i);
            u.c.drawPath(u.cut(xx, yy, cw, 32f, 6f), u.fill(on ? 0xFF7A3208 : u.down(xx, yy, cw, 32f) ? 0xFF3A1A0A : 0xFF1A1F27)); u.c.drawPath(u.cut(xx, yy, cw, 32f, 6f), u.line(on ? Ui.ORANGE : 0x33FFFFFF, 1f)); u.fit(GameView.TIRE_SHORT[i], xx + cw * .5f, yy + 14f, 14f, Ui.TXT, C, u.head, cw - 5f); u.fit(on ? "Em uso" : own ? "Seu" : g.money(ps[i].price), xx + cw * .5f, yy + 26f, 9.6f, on ? 0xFFFFD08A : own ? Ui.CYAN : save.cash >= ps[i].price ? 0xFFB6F7C8 : Ui.MUTE, C, u.semi, cw - 4f); }
    }

    // ------------------------------------------------------------------ bancada: a peça instalada, a próxima ao lado e a troca
    private static final int[] BENCH_CATS = {Catalog.ENGINE, Catalog.SUSP, Catalog.TIRES, Catalog.BRAKES, Catalog.AERO, Catalog.ARMOR};
    private final Loadout probe = new Loadout();
    /** Pontos do veículo se a peça da categoria cat estivesse no nível lvl. */
    private int[] pts(int cat, int lvl) { System.arraycopy(save.lo.part, 0, probe.part, 0, probe.part.length); probe.chassis = save.lo.chassis; probe.part[cat] = lvl; return Catalog.points(probe); }
    /** Etiqueta com um fio até a peça; p = {x, y, opacidade} em pixels da imagem 3D. */
    private void pin(float[] p, String a, String b, int color, float dx, float dy, float maxX) {
        if (p[2] <= .02f || g.motor.s == null) return; float x = u.L0 + (u.R0 - u.L0) * p[0] / Math.max(1, g.motor.s.W), y = u.T0 + (u.B0 - u.T0) * p[1] / Math.max(1, g.motor.s.H), w = Math.max(u.width(a, 9.5f, u.bold), Math.min(118f, u.width(b, 14f, u.head))) + 16f, bx = Math.max(2f, Math.min(maxX - w - 4f, x + dx - w * .5f)), by = Math.min(u.H - 84f, y + dy);
        float o = u.a; u.a = o * p[2]; u.c.drawLine(x, y, bx + w * .5f, dy < 0f ? by + 30f : by, u.line(Ui.alpha(color, .85f), 1.2f)); u.c.drawCircle(x, y, 2.6f, u.fill(color)); u.c.drawPath(u.cut(bx, by, w, 30f, 6f), u.fill(0xDC0E1217)); u.c.drawPath(u.path, u.line(Ui.alpha(color, .8f), 1f)); u.text(a, bx + 8f, by + 11.5f, 9.5f, color, L, u.bold); u.fit(b, bx + 8f, by + 24.5f, 14f, Ui.TXT, L, u.head, w - 14f); u.a = o;
    }
    private void bench() {
        save.sync(); final int cat = g.benchCat, ci = save.lo.chassis; final Catalog.Part[] ps = Catalog.PARTS[cat]; final boolean tires = cat == Catalog.TIRES; int cur = save.partLvl[ci][cat], next = tires ? g.tirePick != cur ? g.tirePick : -1 : cur + 1 < ps.length ? cur + 1 : -1;
        float W = u.W, H = u.H, pw = Math.max(218f, Math.min(268f, W * .355f)), px = W - pw, bh = Math.max(38f, Math.min(46f, H * .135f)), fw = u.R0 - u.L0; Garage k = g.motor.gar; boolean three = !g.motor.dead && k != null; Bench b = three ? k.bench : null;
        if (three) { k.show = same(save.lo); b.wantX = ((px + 6f) * .46f - u.L0) / fw; b.wantB = ((px + 6f) * .82f - u.L0) / fw; b.wantY = .55f; b.zoom = Math.min(2.2f, g.carZoom); b.hold = g.turning(); b.ask(view, cat, next); } else car(save.lo, (px * .5f - u.L0) / fw, .58f, 1f, .75f, true, NONE);
        final boolean due = three && b.due(cat, cur), busy = due || three && b.busy(); if (busy && u.hit("PULAR", 0f, 40f, px - 4f, H - 88f)) b.skip();
        u.shade(px - 60f, u.T0, u.R0 - px + 60f, u.B0 - u.T0, true, 0x00060709, 0xDC060709); u.shade(u.L0, H - 70f, px - u.L0, u.B0 - H + 70f, false, 0x00060709, 0xC0060709);
        if (three && !busy) { u.push(0f, 0f, .1f); pin(b.tagA, "ATUAL", ps[cur].name, 0xFFC9D0D9, -26f, 40f, px); if (next >= 0) pin(b.tagB, tires ? "ESCOLHIDO" : "PRÓXIMO", ps[next].name, Ui.AMBER, 0f, cat == Catalog.AERO && next == 1 ? -62f : 26f, px + 30f); u.pop(); }
        if (u.top(Catalog.PART_CAT[cat].toUpperCase(), save.lo.ch().name, true)) { g.closeBench(); return; }
        // as seis estações da bancada
        float cs = Math.max(34f, Math.min(42f, (px - 24f) / 6f - 5f)), cy = H - cs; u.push(0f, 18f, .05f);
        for (int i = 0; i < 6; i++) { int c = BENCH_CATS[i], n = Catalog.PARTS[c].length, lv = save.partLvl[ci][c]; float x = i * (cs + 5f); boolean on = c == cat; if (u.hit(Catalog.PART_CAT[c], x, cy, cs, cs) && !on) { g.benchCat = c; g.tirePick = save.partLvl[ci][Catalog.TIRES]; u.t = Math.min(u.t, .1f); } boolean dn = u.down(x, cy, cs, cs);
            u.c.drawPath(u.cut(x, cy, cs, cs, 7f), u.fill(on ? 0xF03A1A0A : dn ? 0xE0301A10 : 0xD0101419)); u.c.drawPath(u.path, u.line(on ? Ui.ORANGE : 0x33FFFFFF, on ? 1.8f : 1f)); u.icon(PART_ICON[c], x + cs * .5f, cy + cs * .42f, cs * .54f, on ? Ui.AMBER : 0xFFB9C1CB);
            if (c != Catalog.TIRES) { float pw1 = (cs - 12f) / n; for (int q = 0; q < n; q++) u.rect(x + 6f + q * pw1, cy + cs - 7f, pw1 - 1.5f, 3f, q <= lv ? Ui.AMBER : 0x40FFFFFF); } else u.rect(x + 6f, cy + cs - 7f, cs - 12f, 3f, lv > 0 ? Ui.AMBER : 0x40FFFFFF); }
        u.pop();
        // painel
        float py = 40f, ph = H - py - bh - 7f, x = px + 12f, iw = pw - 24f, y = py, by = H - bh; int from = busy ? b.leaving() : cur, to = due ? cur : busy ? b.coming() : next; u.push(30f, 0f, .02f); u.panel(px, py, pw, ph);
        if (tires) {
            float gh = 3 * 13f + 6f, ih = Math.max(22f, Math.min(33f, (ph - gh - 14f) / 5f - 4f)); y += 9f; int pick = busy ? to : g.tirePick;
            for (int i = 0; i < 5; i++) { boolean own = (save.tireOwn[ci] & 1 << i) != 0, on = i == cur, sel = i == pick; float yy = y + i * (ih + 4f); if (u.hit(ps[i].name, px + 8f, yy, pw - 16f, ih) && !busy) g.tirePick = i;
                u.c.drawPath(u.cut(px + 8f, yy, pw - 16f, ih, 6f), u.fill(sel ? 0xE63A1A0A : 0xB014191F)); u.c.drawPath(u.path, u.line(sel ? Ui.ORANGE : 0x26FFFFFF, sel ? 1.6f : 1f)); u.mid(ps[i].name, px + 18f, yy + ih * .5f, Math.min(18f, ih * .62f), sel ? 0xFFFFE3C2 : Ui.TXT, L, u.head, iw * .6f); u.mid(on ? "Em uso" : own ? "Seu" : g.money(ps[i].price), px + pw - 17f, yy + ih * .5f, Math.min(12.5f, ih * .46f), on ? 0xFFFFD08A : own ? Ui.CYAN : save.cash >= ps[i].price ? 0xFFB6F7C8 : Ui.DIM, R, u.semi, iw * .36f); }
            y = py + ph - gh; Catalog.Part a = ps[cur], z = ps[Math.max(0, Math.min(4, pick))]; for (int i = 0; i < 3; i++) { float v0 = a.v[2 + i] / 1.2f, v1 = z.v[2 + i] / 1.2f, yy = y + i * 13f, bx = x + 46f, bw = iw - 78f; u.mid(i == 0 ? "Asfalto" : i == 1 ? "Gelo" : "Lama", x, yy + 5f, 10.5f, 0xFFC9D0D9, L, u.semi, 44f); u.round(bx, yy + 3f, bw, 4f, 2f, 0x2EFFFFFF); u.round(bx, yy + 3f, bw * Math.min(1f, Math.max(v0, v1)), 4f, 2f, v1 >= v0 ? 0xFFB6F7C8 : 0x80FF4B4B); u.round(bx, yy + 3f, bw * Math.min(1f, Math.min(v0, v1)), 4f, 2f, Ui.GREEN); u.mid(Math.round(z.v[2 + i] * 100) + "%", x + iw, yy + 5f, 12f, Ui.TXT, R, u.head, 30f); }
        } else {
            float sh = Math.max(13f, Math.min(19f, (ph - 104f) / 5f)), ys = py + ph - 5 * sh - 6f; y += 16f;
            if (to >= 0) {
                u.text(busy ? "SAINDO" : "ATUAL", x, y, 10f, Ui.DIM, L, u.bold); u.pips(x + iw - ps.length * 13f + 3f, y - 6f, (busy ? to : cur) + 1, ps.length, 10f); y += 16f; u.fit(ps[from].name, x, y, 17f, 0xFFB9C1CB, L, u.head, iw); y += 15f;
                u.text(busy ? "ENTRANDO" : "PRÓXIMO", x, y, 10f, Ui.AMBER, L, u.bold); y += 22f; u.fit(ps[to].name, x, y, 27f, 0xFFFFE3C2, L, u.big, iw); y += 15f;
            } else { u.text("INSTALADO", x, y, 10f, Ui.AMBER, L, u.bold); u.pips(x + iw - ps.length * 13f + 3f, y - 6f, cur + 1, ps.length, 10f); y += 24f; u.fit(ps[cur].name, x, y, 27f, 0xFFFFE3C2, L, u.big, iw); y += 17f; }
            int ml = (int) ((ys - 6f - y) / 14f) + 1; if (ml > 0 && y < ys - 4f) u.para(Catalog.PART_DESC[cat][to >= 0 ? to : cur], x, y, iw, 11.5f, 0xFFC9D0D9, Math.min(4, ml));
            u.stats(pts(cat, to >= 0 ? from : 0), pts(cat, to >= 0 ? to : cur), x, ys, iw, sh);
        }
        u.pop(); u.push(30f, 0f, .08f);
        if (busy) u.btn("INSTALANDO…", Icon.WRENCH, px, by, pw, bh, Ui.DARK);
        else if (next < 0) u.btn(tires ? "EM USO ✓" : "NÍVEL MÁXIMO ✓", px, by, pw, bh, Ui.DARK);
        else {
            boolean own = tires && (save.tireOwn[ci] & 1 << next) != 0; int price = own ? 0 : ps[next].price;
            if (u.btn(own ? "USAR ESTE PNEU" : "INSTALAR " + g.money(price), own ? Icon.TIRE : Icon.CASH, px, by, pw, bh, own ? Ui.PRIMARY : save.cash >= price ? Ui.BUY : Ui.LOCKED)) {
                if (save.cash < price) g.toast("Faltam " + g.money(price - save.cash));
                else { if (tires) save.tire(next); else save.upPart(cat); if (price > 0) g.audio.play(Race.SFX_CASH); if (!three) { g.toast(ps[next].name + " instalado!"); g.audio.play(Race.SFX_REPAIR); } }
            }
        }
        u.pop();
    }

    // ------------------------------------------------------------------ configurações
    private static final String[] CT = {"BOTÕES", "JOYSTICK", "INCLINAR"}, GAS = {"AUTOMÁTICO", "BOTÃO"}, SN = {"SIM", "NÃO"}, UIS = {"AUTO", "MENOR", "MAIOR"}, GFX = {"AUTO", "MÁX", "ALTA", "MÉDIA", "BAIXA"};
    private float sx, sy, sw, sh; private void field(String n, int icon) { u.icon(icon, sx + 9f, sy + sh * .5f, 17f, Ui.AMBER); u.mid(n, sx + 22f, sy + sh * .5f, 13f, Ui.TXT, L, u.semi, sw * .36f - 24f); }
    private void settings() {
        float W = u.W, H = u.H; car(save.started ? save.lo : first(), .5f, .6f, 1f, .22f, true, NONE); u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0x99050608);
        if (u.top("CONFIGURAÇÕES", "Versão " + version(), false)) { save.save(); g.go(GameView.St.MENU); return; }
        float gap = 7f, y0 = 44f; sh = Math.max(30f, Math.min(40f, (H - y0 - 5 * gap - 4f) / 6f)); sw = (W - 22f) * .5f; float cx = sw * .36f, cw = sw - cx, all = 6 * sh + 5 * gap; y0 += Math.max(0f, (H - y0 - all) * .35f); boolean ch = false; int k; float v;
        sx = 0f; sy = y0; u.push(-20f, 0f, .02f);
        field("Seu nome", Icon.NAME); if (u.btn(save.name, sx + cx, sy, cw, sh, Ui.DARK)) g.prompt("Seu nome", save.name, s -> { if (!s.trim().isEmpty()) { save.name = s.trim().substring(0, Math.min(14, s.trim().length())); save.save(); } }); sy += sh + gap;
        field("Direção", Icon.PAD); if ((k = u.seg(CT, save.control, sx + cx, sy, cw, sh)) >= 0) { save.control = k; ch = true; } sy += sh + gap;
        field("Acelerador", Icon.PEDAL); if ((k = u.seg(GAS, save.autoGas ? 0 : 1, sx + cx, sy, cw, sh)) >= 0) { save.autoGas = k == 0; ch = true; } sy += sh + gap;
        field("Música", Icon.NOTE); if ((v = u.slider("Música", save.musicVol, sx + cx, sy, cw - 34f, sh)) >= 0f) { save.musicVol = v; g.music.setVolume(v); ch = !g.pressed; } u.mid(Math.round(save.musicVol * 100) + "%", sx + sw, sy + sh * .5f, 17f, Ui.TXT, R, u.head, 32f); sy += sh + gap;
        field("Efeitos", Icon.VOLUME); if ((v = u.slider("Efeitos", save.sfxVol, sx + cx, sy, cw - 34f, sh)) >= 0f) { save.sfxVol = v; g.audio.sfxVol = v; ch |= !g.pressed; } u.mid(Math.round(save.sfxVol * 100) + "%", sx + sw, sy + sh * .5f, 17f, Ui.TXT, R, u.head, 32f); sy += sh + gap;
        field("Locutor", Icon.VOICE); if ((k = u.seg(SN, save.voice ? 0 : 1, sx + cx, sy, cw, sh)) >= 0) { save.voice = k == 0; g.ann.voiceOn = save.voice; ch = true; } u.pop();
        sx = sw + 22f; sy = y0; u.push(20f, 0f, .05f);
        field("Gráficos", Icon.QUALITY); if ((k = u.seg(GFX, save.gfx, sx + cx, sy, cw, sh)) >= 0 && k != save.gfx) { save.gfx = k; if (k == 0) save.gfxLevel = -1; g.motor.option(); ch = true; } sy += sh + gap;
        field("Câmera", Icon.CAMERA); if ((k = u.seg(GameView.CAM, save.cam, sx + cx, sy, cw, sh)) >= 0) { save.cam = k; ch = true; } sy += sh + gap;
        field("Interface", Icon.SCREEN); if ((k = u.seg(UIS, save.uiSize, sx + cx, sy, cw, sh)) >= 0 && k != save.uiSize) { save.uiSize = k; save.save(); g.applyScreen(g.getWidth(), g.getHeight()); } sy += sh + gap;
        field("Vibração", Icon.BUZZ); if ((k = u.seg(SN, save.vibra ? 0 : 1, sx + cx, sy, cw, sh)) >= 0) { save.vibra = k == 0; ch = true; if (save.vibra) g.buzz(40, 160); } sy += sh + gap;
        field("Servidor", Icon.SERVER); if (u.btn(save.relayHost.isEmpty() ? "NENHUM" : save.relayHost, sx + cx, sy, cw, sh, Ui.DARK)) g.prompt("Endereço do servidor de salas (ex.: meuservidor.com ou 1.2.3.4:5000)", save.relayHost, s -> { save.relayHost = s.trim(); save.save(); }); sy += sh + gap;
        float hw = (sw - 8f) * .5f; if (u.btn("CRÉDITOS", Icon.INFO, sx, sy, hw, sh, Ui.DARK)) { save.save(); g.go(GameView.St.CREDITS); return; } if (u.btn("APAGAR TUDO", Icon.TRASH, sx + hw + 8f, sy, hw, sh, Ui.DANGER)) g.ask("APAGAR TODO O PROGRESSO?", "Carros, armas, dinheiro e campanha serão perdidos. Não dá para desfazer.", "APAGAR", () -> { save.resetProgress(); save.sync(); save.save(); g.go(GameView.St.MENU); }); u.pop();
        if (ch) save.save();
    }
    private String ver; private String version() { if (ver == null) try { ver = g.act.getPackageManager().getPackageInfo(g.act.getPackageName(), 0).versionName; } catch (Throwable e) { ver = "de teste"; } return ver == null ? ver = "de teste" : ver; }

    // ------------------------------------------------------------------ multiplayer
    private void lobby() {
        float W = u.W, H = u.H; car(save.lo, .5f, .6f, 1f, .28f, true, NONE); u.rect(u.L0, u.T0, u.R0 - u.L0, u.B0 - u.T0, 0x8C050608); final NetSession n = g.net;
        if (n == null) {
            if (u.top(g.netDuel ? "BATALHA ENTRE DOIS" : "MULTIPLAYER", g.netDuel ? "Um cria a sala, o outro entra" : "De 1 a 4 aparelhos", false)) { g.go(g.netDuel ? GameView.St.DUEL : GameView.St.MENU); return; }
            float cw = Math.max(236f, Math.min(320f, W * .42f)), y = 46f, bh = Math.max(40f, Math.min(48f, H * .15f)); u.push(-26f, 0f, .02f); u.icon(Icon.WIFI, 9f, y + 7f, 17f, Ui.CYAN); u.mid("Na mesma rede Wi-Fi", 22f, y + 7f, 13f, Ui.TXT, L, u.semi, cw - 24f); y += 18f;
            if (u.btn("SALA LAN", Icon.PLUS, 0, y, cw, bh, Ui.PRIMARY)) { g.net = NetSession.createHost(save.name, save.lo.copy(), save.planet, save.div, Catalog.trackOf(save.div, save.race), null, null); g.net.duel = g.netDuel; g.lobbyMode = 1; g.audioMulticast(); } y += bh + 12f;
            u.icon(Icon.WEB, 9f, y + 7f, 17f, Ui.AMBER); u.mid("Pela internet, com código de sala", 22f, y + 7f, 13f, Ui.TXT, L, u.semi, cw - 24f); y += 18f;
            if (u.btn("SALA ONLINE", Icon.PLUS, 0, y, cw, bh, Ui.DARK)) { if (save.relayHost.isEmpty()) g.toast("Informe o servidor nas Configurações"); else { g.onlineCode = GameView.randomCode(); g.net = NetSession.createHost(save.name, save.lo.copy(), save.planet, save.div, Catalog.trackOf(save.div, save.race), save.relayHost, g.onlineCode); g.net.duel = g.netDuel; g.lobbyMode = 1; } } y += bh + 6f;
            if (u.btn("ENTRAR COM CÓDIGO", Icon.ENTER, 0, y, cw, bh, Ui.DARK)) { if (save.relayHost.isEmpty()) g.toast("Informe o servidor nas Configurações"); else g.prompt("Código da sala (5 letras)", "", s -> { String code = s.trim().toUpperCase(); if (code.length() == 5) { g.net = NetSession.createClient(save.name, save.lo.copy(), null, save.relayHost, code); g.lobbyMode = 1; } }); } u.pop();
            float lx = cw + 16f, lw = W - lx; u.push(26f, 0f, .06f); u.panel(lx, 44f, lw, H - 44f); u.text("SALAS NA REDE", lx + 12f, 66f, 22f, Ui.TXT, L, u.head); List<Net.Beacon> l = g.disc != null ? g.disc.list() : new java.util.ArrayList<>();
            if (l.isEmpty()) { float a = (float) (g.now * 2.2), cx = lx + lw * .5f, cy = 44f + (H - 44f) * .54f; for (int i = 0; i < 3; i++) { float r = ((a + i * 2.1f) % 6.3f) / 6.3f; u.c.drawCircle(cx, cy, 12f + r * 46f, u.line(Ui.alpha(Ui.CYAN, .55f * (1f - r)), 1.6f)); } u.icon(Icon.WIFI, cx, cy, 26f, Ui.CYAN); u.fit("Procurando salas…", cx, Math.min(H - 12f, cy + 76f), 13f, Ui.DIM, C, u.semi, lw - 20f); }
            float ly = 76f; for (int i = 0; i < l.size() && ly + 42f < H; i++) { final Net.Beacon b = l.get(i); boolean k = u.hit("ENTRAR: " + b.name, lx + 8f, ly, lw - 16f, 40f), dn = u.down(lx + 8f, ly, lw - 16f, 40f); u.c.drawPath(u.cut(lx + 8f, ly, lw - 16f, 40f, 8f), u.fill(dn ? 0xFF3A1A0A : 0xFF171C23)); u.c.drawPath(u.cut(lx + 8f, ly, lw - 16f, 40f, 8f), u.line(0x59FF8A3C, 1f)); u.fit(b.name, lx + 20f, ly + 18f, 19f, Ui.TXT, L, u.head, lw - 110f); u.fit(Catalog.PLANETS[Math.max(0, Math.min(5, b.planet))].name + (b.duel ? "  •  batalha no globo" : ""), lx + 20f, ly + 33f, 11.5f, Ui.DIM, L, u.semi, lw - 110f); u.mid(b.players + (b.duel ? " de 2" : " de 4"), lx + lw - 40f, ly + 20f, 17f, Ui.AMBER, R, u.head, 60f); u.icon(Icon.RIGHT, lx + lw - 22f, ly + 20f, 22f, Ui.TXT);
                if (k) { g.net = NetSession.createClient(save.name, save.lo.copy(), b.host, null, null); g.lobbyMode = 1; g.audioMulticast(); } ly += 46f; } u.pop(); return;
        }
        final boolean host = n.host, relay = n.tr != null && n.tr.relay; if (u.top(host ? "SUA SALA" : "SALA", host && relay ? "Código " + g.onlineCode : n.status, false)) { g.closeNet(); g.lobbyMode = 0; return; }
        float lw = W * .575f, rh = Math.min(58f, (H - 44f - 3 * 6f - 20f) / 4f), y = 44f;
        int riv = 1; if (n.duel) for (int i = 3; i > 0; i--) if (n.used[i]) riv = i;
        for (int i = 0; i < 4; i++) {
            if (n.duel && i != 0 && i != riv) continue; u.push(-26f, 0f, .02f + .03f * i); boolean on = n.used[i]; u.c.drawPath(u.cut(0, y, lw, rh, 9f), u.fill(on ? 0xE0131820 : 0x99101419)); u.c.drawPath(u.cut(0, y, lw, rh, 9f), u.line(on ? 0x4DFFFFFF : 0x1FFFFFFF, 1f)); u.rect(0, y + 9f, 4f, rh - 9f, NetSession.SLOT_COLORS[i]); float yc = y + rh * .5f;
            if (on) { u.icon(i == 0 ? Icon.HOME : Icon.HELMET, 24f, yc, 22f, Ui.mix(NetSession.SLOT_COLORS[i], 0xFFFFFFFF, .35f)); u.fit(n.names[i] + (i == n.mySlot ? "  (você)" : ""), 44f, yc - 1f, 20f, Ui.TXT, L, u.head, lw - 140f); u.fit(n.los[i] != null ? n.los[i].ch().name : "", 44f, yc + 14f, 11.5f, Ui.DIM, L, u.semi, lw - 140f); if (i == 0) u.mid("ANFITRIÃO", lw - 12f, yc, 12f, Ui.AMBER, R, u.bold, 80f); else if (n.ready[i]) { u.icon(Icon.CHECK, lw - 68f, yc, 16f, Ui.GREEN); u.mid("PRONTO", lw - 12f, yc, 12f, Ui.GREEN, R, u.bold, 80f); } else u.mid("ESPERANDO", lw - 12f, yc, 12f, Ui.MUTE, R, u.bold, 80f); }
            else { u.icon(Icon.GROUP, 24f, yc, 20f, Ui.MUTE); u.mid(n.duel ? "Vaga livre (luta o computador)" : "Vaga livre (corre um robô)", 44f, yc, 13.5f, Ui.MUTE, L, u.semi, lw - 60f); } u.pop(); y += rh + 6f;
        }
        u.fit(host && relay ? n.status : host ? "Quem estiver na mesma rede vê esta sala em Multiplayer." : "O anfitrião escolhe o planeta e dá a largada.", 1f, Math.min(H - 2f, y + (n.duel ? 14f : 10f)), 11.5f, Ui.DIM, L, u.semi, lw);
        float x = lw + 14f, w = W - x, bh = Math.max(38f, Math.min(46f, H * .135f)); u.push(26f, 0f, .06f); u.panel(x, 44f, w, H - 44f - bh - 7f); float ix = x + 10f, iw = w - 20f, yy = 68f; u.fit(Catalog.PLANETS[n.planet].name, ix, yy + 2f, 24f, 0xFFFFD08A, L, u.big, iw); u.fit(n.duel ? "Batalha no Globo da Morte, até " + Arena.GOAL + " pontos" : Catalog.DIV_NAME[n.div] + ", 4 voltas", ix, yy + 16f, 11.5f, Ui.DIM, L, u.semi, iw); yy += 24f;
        if (host) { int m = u.seg(MODE, n.duel ? 1 : 0, ix, yy, iw, 28f); if (m >= 0 && m == 1 != n.duel && !n.setDuel(m == 1)) g.toast("A batalha é só para dois jogadores"); yy += 33f; } yy += 11f; u.fit(n.budget > 0 ? "Orçamento: " + g.money(n.budget) : "Orçamento: livre", ix, yy, 13f, Ui.TXT, L, u.semi, iw); yy += 6f;
        if (host) {
            int cur = n.budget > 0 ? n.budget : 20000; int[] pv = {0, 10000, 50000, 100000}; String[] pn = {"LIVRE", "10 MIL", "50 MIL", "100 MIL"}; int s = -1; for (int i = 0; i < 4; i++) if (pv[i] == n.budget) s = i; int k = u.seg(pn, s, ix, yy, iw, 28f); if (k >= 0) n.setBudget(pv[k]); yy += 33f; float q = (iw - 12f) / 4f; String[] dn = {"−10", "−1", "+1", "+10"}; int[] dv = {-10000, -1000, 1000, 10000};
            for (int i = 0; i < 4; i++) if (u.btn(dn[i], ix + i * (q + 4f), yy, q, 25f, Ui.DARK)) n.setBudget(Math.max(1000, Math.min(500000, cur + dv[i]))); yy += 30f;
        } else { u.para(n.budget > 0 ? "Todos montam o carro com o mesmo dinheiro." : "Cada um corre com o próprio carro.", ix, yy + 12f, iw, 11.8f, Ui.DIM, 3); yy += 34f; }
        if (n.budget > 0 && u.btn("MEU CARRO", Icon.WRENCH, ix, yy, iw, 32f, Ui.DARK)) { save.sync(); g.go(GameView.St.WORKSHOP); } u.pop();
        float by = H - bh; u.push(0f, 20f, .1f); if (host) { float iv = relay ? (w - 6f) * .42f : 0f; if (relay && u.btn("CONVIDAR", Icon.SHARE, x, by, iv, bh, Ui.DARK)) g.shareInvite(); if (u.btn("INICIAR ▶", x + (relay ? iv + 6f : 0f), by, w - (relay ? iv + 6f : 0f), bh, Ui.PRIMARY)) { Race r = n.hostStart(4); n.race = r; g.startNetRace(r); } }
        else if (u.btn(n.ready[n.mySlot] ? "CANCELAR" : "PRONTO ✓", x, by, w, bh, n.ready[n.mySlot] ? Ui.DARK : Ui.OK)) n.setReady(!n.ready[n.mySlot]); u.pop();
    }

    private static final String[] MODE = {"CORRIDA", "BATALHA"};

    // ------------------------------------------------------------------ pódio
    private void podium() {
        float W = u.W, H = u.H, lw = Math.min(330f, W * .425f), rw = Math.min(270f, W * .305f), rx = W - rw, bh = Math.max(40f, Math.min(48f, H * .14f)); int place = g.results == null ? 4 : g.results.indexOf(g.me) + 1; boolean test = g.mode == 1, duel = g.race != null && g.race.battle;
        u.shade(u.L0, u.T0, lw + 90f - u.L0, u.B0 - u.T0, true, 0xD8060709, 0x00060709); u.shade(rx - 80f, u.T0, u.R0 - rx + 80f, u.B0 - u.T0, true, 0x00060709, 0xD0060709); u.shade(u.L0, u.T0, u.R0 - u.L0, 60f - u.T0, false, 0xA0060709, 0x00060709);
        int tc = place == 1 ? 0xFFFFD36A : place == 2 ? 0xFFDDE6F0 : place == 3 ? 0xFFFFA45C : Ui.TXT; float k = u.in(.02f); u.push(0f, -20f, .02f); u.text(test ? "TESTE CONCLUÍDO" : place == 1 ? "VITÓRIA!" : duel ? "DERROTA" : place + "º LUGAR", 0, 38f, 50f, test ? Ui.TXT : tc, L, u.big); if (!test && place <= (duel ? 1 : 3)) u.icon(Icon.TROPHY, u.width(place == 1 ? "VITÓRIA!" : place + "º LUGAR", 50f, u.big) + 26f, 22f, 32f, tc); u.pop();
        float y = 54f, rh = Math.min(50f, (H - y - 18f) / 4f);
        if (g.results != null) for (int i = 0; i < g.results.size() && i < 4; i++) {
            Car r = g.results.get(i); boolean me = r == g.me; u.push(-60f, 0f, 1.0f + .10f * i); u.c.drawPath(u.cut(0, y, lw, rh, 9f), u.fill(me ? 0xE65A2408 : 0xD0101419)); u.c.drawPath(u.cut(0, y, lw, rh, 9f), u.line(me ? Ui.ORANGE : 0x2EFFFFFF, me ? 1.6f : 1f)); float yc = y + rh * .5f;
            u.mid((i + 1) + "º", 24f, yc, 28f, i == 0 ? 0xFFFFD36A : i == 1 ? 0xFFDDE6F0 : i == 2 ? 0xFFFFA45C : Ui.DIM, C, u.big, 40f); u.rect(46f, y + 8f, 3.5f, rh - 16f, r.color); int pi = Pilots.byShortName(r.name); float nx = 58f; if (pi >= 0) { face(pi, 57f, yc - 16f, 32f, 32f, 170f, 5f); nx = 97f; }
            u.fit(r.name + (me ? "  (você)" : ""), nx, yc - 1f, 20f, Ui.TXT, L, u.head, lw - nx - 52f); u.fit(r.ch.name, nx, yc + 13f, 11.5f, Ui.DIM, L, u.semi, lw - nx - 52f); if (duel) u.mid(String.valueOf(r.score), lw - 14f, yc, 34f, i == 0 ? 0xFFFFD36A : Ui.TXT, R, u.big, 40f); else { u.icon(Icon.SKULL, lw - 32f, yc, 17f, r.kills > 0 ? 0xFFFF8A80 : Ui.MUTE); u.mid(String.valueOf(r.kills), lw - 11f, yc, 19f, r.kills > 0 ? Ui.TXT : Ui.MUTE, R, u.head, 20f); } u.pop(); y += rh + 6f;
        }
        if (!test) {
            float t = Ui.still ? 1f : Math.max(0f, Math.min(1f, (u.t - 1.5f) / 1.1f)); t = 1f - (1f - t) * (1f - t); float ph = H - 54f - bh - 8f, x = rx + 12f, iw = rw - 24f, yy = 54f; u.push(40f, 0f, 1.2f); u.panel(rx, yy, rw, ph); yy += 24f; String[] a = {duel ? "Prêmio da batalha" : "Prêmio da colocação", "Dinheiro da pista", "TOTAL"}; int[] v = {g.gainPrize, g.gainCash - g.gainPrize, g.gainCash};
            for (int i = 0; i < 3; i++) { if (duel && i == 1) { yy += 5f; continue; } if (i == 2) u.rect(x, yy - 14f, iw, 1f, 0x33FFFFFF); u.fit(a[i], x, yy + (i == 2 ? 4f : 0f), i == 2 ? 20f : 12.5f, i == 2 ? Ui.TXT : Ui.DIM, L, i == 2 ? u.head : u.semi, iw * .55f); u.text(g.money(Math.round(v[i] * t)), x + iw, yy + (i == 2 ? 5f : 1f), i == 2 ? 28f : 19f, 0xFFB6F7C8, R, i == 2 ? u.big : u.head); yy += i == 1 ? 25f : 20f; } yy += 8f;
            if (g.mode == 0) { u.icon(Icon.STAR, x + 7f, yy - 1f, 17f, Ui.AMBER); u.text("+" + Math.round(g.gainPts * t) + " PONTOS", x + 19f, yy + 5f, 21f, 0xFFFFD36A, L, u.head); yy += 20f; }
            if (!g.podiumMsg.isEmpty()) u.para(g.podiumMsg, x, yy, iw, 12.5f, Ui.TXT, Math.max(1, (int) ((54f + ph - yy) / 15.5f) + 1)); u.pop();
        }
        u.push(0f, 24f, test ? .8f : 1.4f); boolean solo = g.mode == GameView.DUEL, go = u.btn(g.mode == 0 ? "OFICINA ▶" : solo ? "NOVA BATALHA ▶" : "CONTINUAR ▶", solo ? rx + rw * .34f : rx, H - bh, solo ? rw * .66f : rw, bh, Ui.PRIMARY), out = solo && u.btn("SAIR", rx, H - bh, rw * .34f - 6f, bh, Ui.DARK); u.pop();
        if (out) { g.race = null; g.me = null; g.go(GameView.St.MENU); return; } if (go && solo) { g.race = null; g.me = null; g.startRace(7); return; }
        if (go) { g.race = null; g.me = null; if (g.mode == 0) g.openWorkshop(true); else if (g.mode == 1) g.openWorkshop(false); else g.go(GameView.St.MENU); }
    }
}
