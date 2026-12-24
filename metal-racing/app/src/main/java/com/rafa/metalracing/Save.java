package com.rafa.metalracing;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Persistência em JSON (SharedPreferences): campanha, dinheiro, carros, upgrades e armas.
 * Cada veículo é montado do zero e fica com o que é dele: peças, pneus, armas compradas, nível de cada arma e o que está instalado.
 * Nada passa de um veículo para outro.
 */
final class Save {
    private final SharedPreferences sp;
    int cash = START_CASH;
    static final int START_CASH = 5000;
    boolean started;                       // já escolheu carro e arma iniciais
    int planet, div, race, points, maxPlanet;
    int done;                              // planetas terminados, um bit por planeta: cada um deu o seu veículo-prêmio (Catalog.PRIZE_CAR)
    int award;                             // prêmios que o jogador já tem mas cuja entrega ainda não viu
    final boolean[] ownChassis = new boolean[Catalog.CHASSIS.length];
    final int[][] partLvl = new int[Catalog.CHASSIS.length][6];   // peça equipada (= nível) por carro
    final int[] tireOwn = new int[Catalog.CHASSIS.length];        // bits: tipos de pneu comprados por carro
    final boolean[][][] ownWeapon = new boolean[Catalog.CHASSIS.length][4][4];   // armas compradas para cada veículo
    final int[][][] wLvl = new int[Catalog.CHASSIS.length][4][4];                // nível de cada arma de cada veículo
    final int[][] mount = new int[Catalog.CHASSIS.length][4];                    // arma instalada em cada encaixe de cada veículo (-1 = vazio)
    final Loadout lo = new Loadout();     // o veículo em uso, montado por sync()
    String name = "Piloto";
    int pilot = Pilots.DEFAULT;   // carta de piloto escolhida (atributos de velocidade, blindagem e armas)
    final float[] ctlOff = new float[16];   // deslocamento (fração da tela) de cada botão da corrida em relação à posição padrão
    int control = 0; // 0 botões, 1 joystick, 2 inclinação
    int uiSize = 0;  // tamanho da interface: 0 automático, 1 menor, 2 maior (ScreenInfo.USER_SCALE)
    boolean autoGas = true, voice = true;
    int gfx = 0, gfxLevel = -1;   // gráficos: 0 automático, 1 máximo, 2 alto, 3 médio, 4 baixo; nível medido neste aparelho (-1 = ainda não medido)
    int cam = 0;                  // câmera da corrida: 0 por cima (padrão), 1 por trás do carro
    boolean vibra = true;
    int learn = 0;                // dicas da primeira corrida já vistas (LESSONS = todas)
    static final int LESSONS = 3;
    int song = 0;
    float musicVol = 0.5f, sfxVol = 0.8f;
    String relayHost = "";
    int lastPlace = 3;

    Save(Context c) {
        sp = c.getSharedPreferences("metalracing", Context.MODE_PRIVATE);
        resetProgress();
        load();
        sync();
    }

    /** Volta ao começo: sem carro/arma escolhidos. */
    void resetProgress() {
        cash = START_CASH; started = false;
        planet = div = race = points = maxPlanet = done = award = 0; lastPlace = 3;
        java.util.Arrays.fill(ownChassis, false);
        for (int c = 0; c < ownChassis.length; c++) factory(c);
        lo.chassis = Catalog.STARTER_CARS[0]; ownChassis[lo.chassis] = true;
        sync();
    }

    /** Deixa o veículo como sai da fábrica: peças originais, uma M60 e o nitro, tudo no primeiro nível. */
    private void factory(int c) {
        java.util.Arrays.fill(partLvl[c], 0); tireOwn[c] = 1;
        for (int i = 0; i < 4; i++) { java.util.Arrays.fill(ownWeapon[c][i], false); java.util.Arrays.fill(wLvl[c][i], 0); mount[c][i] = -1; }
        mount[c][Catalog.PRIMARY] = Catalog.W_M60; ownWeapon[c][Catalog.PRIMARY][Catalog.W_M60] = true;
        mount[c][Catalog.UTILITY] = Catalog.W_NITRO; ownWeapon[c][Catalog.UTILITY][Catalog.W_NITRO] = true;
    }

    /** Escolha inicial: um carro e uma arma, grátis. */
    void choose(int chassis, int cat, int w) {
        resetProgress();
        java.util.Arrays.fill(ownChassis, false);
        ownChassis[chassis] = true; lo.chassis = chassis;
        mount[chassis][Catalog.PRIMARY] = -1; ownWeapon[chassis][Catalog.PRIMARY][Catalog.W_M60] = false;   // no primeiro carro, quem escolhe a arma é o jogador
        mount[chassis][cat] = w; ownWeapon[chassis][cat][w] = true;
        started = true;
        sync(); save();
    }

    /** Planeta terminado (Divisão A vencida): o veículo-prêmio dele passa a ser do jogador. */
    void finish(int p) { done |= 1 << p; int c = Catalog.PRIZE_CAR[p]; if (!ownChassis[c]) { factory(c); ownChassis[c] = true; award |= 1 << p; } }
    /** O veículo ainda não pode ser comprado: o planeta dele não foi alcançado, ou ele só sai como prêmio. */
    boolean locked(int c) { return !ownChassis[c] && !sandbox && (Catalog.prizeOf(c) >= 0 || Catalog.CHASSIS[c].unlock > maxPlanet); }

    /** Monta em lo o veículo em uso, com as peças e as armas dele. */
    void sync() { lo.chassis = Math.max(0, Math.min(Catalog.CHASSIS.length - 1, lo.chassis)); fill(lo); }
    private void fill(Loadout l) {
        int c = l.chassis;
        for (int i = 0; i < 6; i++) l.part[i] = Math.max(0, Math.min(Catalog.PARTS[i].length - 1, partLvl[c][i]));
        for (int i = 0; i < 4; i++) { int w = l.weapon[i] = Math.max(-1, Math.min(Catalog.WEAPONS[i].length - 1, mount[c][i])); l.wlvl[i] = w < 0 ? 0 : Math.max(0, Math.min(Catalog.WEAPON_MAX_LVL, wLvl[c][i][w])); }
    }
    /** O veículo c como está montado (ou como sai da loja, se ainda não é do jogador). */
    Loadout of(int c) { Loadout l = new Loadout(); l.chassis = c; fill(l); return l; }

    /** O veículo em uso tem esta arma? Em que nível? */
    boolean has(int cat, int w) { return ownWeapon[lo.chassis][cat][w]; }
    int lvl(int cat, int w) { return wLvl[lo.chassis][cat][w]; }
    /** Instala no veículo em uso uma arma que já é dele. */
    void equip(int cat, int w) { mount[lo.chassis][cat] = w; sync(); save(); }
    void buyWeapon(int cat, int w) { cash -= Catalog.weaponBuyPrice(cat, w); ownWeapon[lo.chassis][cat][w] = true; equip(cat, w); }
    void upWeapon(int cat, int w) { int n = lvl(cat, w) + 1; cash -= Catalog.weaponUpgradePrice(cat, w, n); wLvl[lo.chassis][cat][w] = n; sync(); save(); }
    void upPart(int cat) { int n = partLvl[lo.chassis][cat] + 1; cash -= Catalog.PARTS[cat][n].price; partLvl[lo.chassis][cat] = n; sync(); save(); }
    /** Calça o tipo de pneu i; o que ainda não é do veículo é comprado. */
    void tire(int i) { int c = lo.chassis; if ((tireOwn[c] & 1 << i) == 0) { cash -= Catalog.PARTS[Catalog.TIRES][i].price; tireOwn[c] |= 1 << i; } partLvl[c][Catalog.TIRES] = i; sync(); save(); }

    /** Passa a usar o veículo c. No modo orçamento cada veículo é montado do zero com o dinheiro todo. */
    void use(int c) { if (sandbox && c != lo.chassis) restart(c); lo.chassis = c; sync(); save(); }
    /** Dinheiro disponível para comprar o veículo c: no modo orçamento, o que foi gasto no atual volta. */
    int funds() { return sandbox ? pot : cash; }
    void buyCar(int c) { if (sandbox) { use(c); return; } cash -= Catalog.CHASSIS[c].price; factory(c); ownChassis[c] = true; use(c); }

    int weaponCount() { int n = 0; for (int i = 0; i < 3; i++) if (lo.weapon[i] >= 0) n++; return n; }

    void load() { String s = sp.getString("save", null); if (s != null) parse(s); }

    private void parse(String s) {
        try {
            JSONObject o = new JSONObject(s);
            cash = o.optInt("cash", cash); planet = o.optInt("planet"); div = o.optInt("div"); race = o.optInt("race");
            points = o.optInt("points"); maxPlanet = o.optInt("maxPlanet"); name = o.optString("name", name);
            control = o.optInt("control"); uiSize = Math.max(0, Math.min(2, o.optInt("uiSize"))); gfx = Math.max(0, Math.min(4, o.optInt("gfx"))); gfxLevel = Math.max(-1, Math.min(4, o.optInt("gfxLevel", -1))); cam = Math.max(0, Math.min(1, o.optInt("view"))); vibra = o.optBoolean("vibra", true); autoGas = o.optBoolean("autoGas", true); pilot = Math.max(0, Math.min(Pilots.ALL.length - 1, o.optInt("pilot", Pilots.DEFAULT))); voice = o.optBoolean("voice", true);
            learn = o.optInt("learn", race > 0 || div > 0 || maxPlanet > 0 ? LESSONS : 0);
            JSONArray co = o.optJSONArray("ctlOff"); if (co != null) for (int i = 0; i < co.length() && i < ctlOff.length; i++) ctlOff[i] = (float) co.optDouble(i, 0);
            song = o.optInt("song"); musicVol = (float) o.optDouble("musicVol", 0.5); sfxVol = (float) o.optDouble("sfxVol", 0.8);
            relayHost = o.optString("relay", ""); lastPlace = o.optInt("lastPlace", 3);
            JSONArray a = o.optJSONArray("ownCh"); if (a != null) for (int i = 0; i < a.length() && i < ownChassis.length; i++) ownChassis[i] = a.getBoolean(i);
            a = o.optJSONArray("partLvl"); if (a != null) for (int i = 0; i < a.length() && i < partLvl.length; i++) { JSONArray b = a.getJSONArray(i); for (int j = 0; j < b.length() && j < 6; j++) partLvl[i][j] = b.getInt(j); }
            a = o.optJSONArray("tires"); if (a != null) for (int i = 0; i < a.length() && i < tireOwn.length; i++) tireOwn[i] = a.getInt(i) | 1;
            JSONObject l = o.optJSONObject("lo");
            if (l != null) {
                lo.chassis = l.optInt("ch");
                lo.chassis = Math.max(0, Math.min(partLvl.length - 1, lo.chassis)); ownChassis[lo.chassis] = true;
                if (!o.has("partLvl")) { // save antigo: peças equipadas viram os upgrades do carro atual
                    int ci = Math.max(0, Math.min(partLvl.length - 1, lo.chassis));
                    JSONArray p = l.getJSONArray("p"); for (int i = 0; i < 6; i++) partLvl[ci][i] = p.getInt(i);
                    tireOwn[ci] |= 1 << Math.max(0, Math.min(4, partLvl[ci][Catalog.TIRES]));
                }
            }
            a = o.optJSONArray("arms");   // por veículo: 4 armas instaladas, 4 máscaras das compradas e 16 níveis
            if (a != null) for (int c = 0; c < a.length() && c < mount.length; c++) {
                JSONArray b = a.getJSONArray(c);
                for (int i = 0; i < 4; i++) { mount[c][i] = b.getInt(i); for (int j = 0; j < 4; j++) { ownWeapon[c][i][j] = (b.getInt(4 + i) & 1 << j) != 0; wLvl[c][i][j] = b.getInt(8 + i * 4 + j); } }
            } else if (l != null) shared(o.optJSONArray("ownW"), o.optJSONArray("wLvl"), l.getJSONArray("w"));
            // planetas já terminados: quem vem de uma versão anterior terminou todos os que ficam antes do mais avançado, e recebe os prêmios deles
            int f = o.optInt("done", (1 << Math.max(0, Math.min(5, maxPlanet))) - 1); award = o.optInt("award"); for (int p = 0; p < 6; p++) if ((f & 1 << p) != 0) finish(p);
            started = o.optBoolean("started", o.has("lo") && (race > 0 || planet > 0 || maxPlanet > 0 || cash != START_CASH));
        } catch (Exception ignored) {}
    }

    /** Jogo salvo antes da v114, quando as armas valiam para a garagem toda: cada veículo que o jogador já tem fica com as que ele usava. */
    private void shared(JSONArray own, JSONArray lvl, JSONArray on) throws org.json.JSONException {
        for (int c = 0; c < mount.length; c++) if (ownChassis[c]) for (int i = 0; i < 4; i++) {
            mount[c][i] = on.getInt(i);
            for (int j = 0; j < 4; j++) { ownWeapon[c][i][j] = own != null && own.getJSONArray(i).getBoolean(j) || j == mount[c][i]; wLvl[c][i][j] = lvl == null ? 0 : lvl.getJSONArray(i).getInt(j); }
        }
    }

    // ---- perfil temporário do modo orçamento (multiplayer): nada disso toca no progresso salvo
    boolean sandbox; private String backup; private int pot;

    /** Entra (ou reinicia) o perfil de orçamento: dinheiro = budget, tudo liberado, só o carro básico e a M60 de graça. */
    void enterBudget(int budget) {
        if (!sandbox) { backup = json(); sandbox = true; }
        pot = budget; restart(0);
    }
    /** Orçamento inteiro de volta e o veículo c como sai da fábrica (o Scrapper, carro básico, é de graça). */
    private void restart(int c) {
        resetProgress();
        java.util.Arrays.fill(ownChassis, false);
        ownChassis[0] = ownChassis[c] = true; lo.chassis = c;
        cash = pot - (c == 0 ? 0 : Catalog.CHASSIS[c].price); maxPlanet = 5; started = true;
        sync();
    }

    void leaveBudget() {
        if (!sandbox) return;
        sandbox = false;
        if (backup != null) { resetProgress(); parse(backup); backup = null; }
        sync();
    }

    void save() {
        if (sandbox) return;
        try { sp.edit().putString("save", json()).apply(); } catch (Exception ignored) {}
    }

    private String json() {
        try {
            sync();
            JSONObject o = new JSONObject();
            o.put("cash", cash).put("planet", planet).put("div", div).put("race", race).put("points", points)
                    .put("maxPlanet", maxPlanet).put("done", done).put("award", award).put("name", name).put("control", control).put("uiSize", uiSize).put("gfx", gfx).put("gfxLevel", gfxLevel).put("autoGas", autoGas).put("view", cam).put("vibra", vibra).put("learn", learn)
                    .put("pilot", pilot).put("voice", voice).put("song", song).put("musicVol", musicVol).put("sfxVol", sfxVol)
                    .put("ctlOff", new JSONArray(java.util.Arrays.toString(ctlOff))).put("relay", relayHost).put("lastPlace", lastPlace).put("started", started);
            JSONArray a = new JSONArray(); for (boolean b : ownChassis) a.put(b); o.put("ownCh", a);
            a = new JSONArray();
            for (int c = 0; c < mount.length; c++) {
                JSONArray b = new JSONArray(); for (int x : mount[c]) b.put(x);
                for (boolean[] r : ownWeapon[c]) { int m = 0; for (int j = 0; j < 4; j++) if (r[j]) m |= 1 << j; b.put(m); }
                for (int[] r : wLvl[c]) for (int x : r) b.put(x);
                a.put(b);
            }
            o.put("arms", a);
            a = new JSONArray(); for (int[] r : partLvl) { JSONArray b = new JSONArray(); for (int x : r) b.put(x); a.put(b); } o.put("partLvl", a);
            a = new JSONArray(); for (int x : tireOwn) a.put(x); o.put("tires", a);
            JSONObject l = new JSONObject(); l.put("ch", lo.chassis);
            JSONArray p = new JSONArray(); for (int x : lo.part) p.put(x); l.put("p", p);
            JSONArray w = new JSONArray(); for (int x : lo.weapon) w.put(x); l.put("w", w);
            o.put("lo", l);
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    /** Prêmio da batalha no globo: metade do que vale uma boa corrida, para não ser atalho na campanha. */
    static int duelPrize(boolean won, int planet) { return Math.round((won ? 2000 : 500) * Catalog.PLANETS[planet].prize); }
    static int prize(int place, int planet) { return Math.round(Catalog.PRIZE[Math.max(0, Math.min(3, place - 1))] * Catalog.PLANETS[planet].prize); }
}
