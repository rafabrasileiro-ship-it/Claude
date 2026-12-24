package com.rafa.metalracing;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Persistência em JSON (SharedPreferences): campanha, dinheiro, carros, upgrades e armas.
 * Os upgrades de peças pertencem a cada carro (partLvl[chassi]); os níveis de arma valem para a arma (wLvl[cat][arma]).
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
    final boolean[][] ownWeapon = new boolean[4][4];
    final int[][] wLvl = new int[4][4];
    final Loadout lo = new Loadout();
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
        for (int[] r : partLvl) java.util.Arrays.fill(r, 0);
        java.util.Arrays.fill(tireOwn, 1);
        for (boolean[] r : ownWeapon) java.util.Arrays.fill(r, false);
        for (int[] r : wLvl) java.util.Arrays.fill(r, 0);
        ownWeapon[Catalog.UTILITY][Catalog.W_NITRO] = true;          // nitro vem de série
        lo.chassis = Catalog.STARTER_CARS[0]; ownChassis[lo.chassis] = true;
        lo.weapon[0] = Catalog.W_M60; lo.weapon[1] = -1; lo.weapon[2] = -1; lo.weapon[3] = Catalog.W_NITRO;
        ownWeapon[0][Catalog.W_M60] = true;
    }

    /** Escolha inicial: um carro e uma arma, grátis. */
    void choose(int chassis, int cat, int w) {
        resetProgress();
        java.util.Arrays.fill(ownChassis, false);
        for (boolean[] r : ownWeapon) java.util.Arrays.fill(r, false);
        ownWeapon[Catalog.UTILITY][Catalog.W_NITRO] = true;
        ownChassis[chassis] = true; lo.chassis = chassis;
        lo.weapon[0] = lo.weapon[1] = lo.weapon[2] = -1; lo.weapon[3] = Catalog.W_NITRO;
        lo.weapon[cat] = w; ownWeapon[cat][w] = true;
        started = true;
        sync(); save();
    }

    /** Planeta terminado (Divisão A vencida): o veículo-prêmio dele passa a ser do jogador. */
    void finish(int p) { done |= 1 << p; int c = Catalog.PRIZE_CAR[p]; if (!ownChassis[c]) { ownChassis[c] = true; award |= 1 << p; } }
    /** O veículo ainda não pode ser comprado: o planeta dele não foi alcançado, ou ele só sai como prêmio. */
    boolean locked(int c) { return !ownChassis[c] && !sandbox && (Catalog.prizeOf(c) >= 0 || Catalog.CHASSIS[c].unlock > maxPlanet); }

    /** Copia upgrades do carro e níveis das armas equipadas para o loadout. */
    void sync() {
        lo.chassis = Math.max(0, Math.min(Catalog.CHASSIS.length - 1, lo.chassis));
        for (int i = 0; i < 6; i++) lo.part[i] = Math.max(0, Math.min(Catalog.PARTS[i].length - 1, partLvl[lo.chassis][i]));
        for (int i = 0; i < 4; i++) lo.wlvl[i] = lo.weapon[i] < 0 ? 0 : wLvl[i][lo.weapon[i]];
    }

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
            a = o.optJSONArray("ownW"); if (a != null) for (int i = 0; i < a.length() && i < 4; i++) { JSONArray b = a.getJSONArray(i); for (int j = 0; j < b.length() && j < 4; j++) ownWeapon[i][j] = b.getBoolean(j); }
            a = o.optJSONArray("wLvl"); if (a != null) for (int i = 0; i < a.length() && i < 4; i++) { JSONArray b = a.getJSONArray(i); for (int j = 0; j < b.length() && j < 4; j++) wLvl[i][j] = b.getInt(j); }
            a = o.optJSONArray("partLvl"); if (a != null) for (int i = 0; i < a.length() && i < partLvl.length; i++) { JSONArray b = a.getJSONArray(i); for (int j = 0; j < b.length() && j < 6; j++) partLvl[i][j] = b.getInt(j); }
            a = o.optJSONArray("tires"); if (a != null) for (int i = 0; i < a.length() && i < tireOwn.length; i++) tireOwn[i] = a.getInt(i) | 1;
            JSONObject l = o.optJSONObject("lo");
            if (l != null) {
                lo.chassis = l.optInt("ch");
                JSONArray w = l.getJSONArray("w"); for (int i = 0; i < 4; i++) lo.weapon[i] = w.getInt(i);
                if (!o.has("partLvl")) { // save antigo: peças equipadas viram os upgrades do carro atual
                    int ci = Math.max(0, Math.min(partLvl.length - 1, lo.chassis));
                    JSONArray p = l.getJSONArray("p"); for (int i = 0; i < 6; i++) partLvl[ci][i] = p.getInt(i);
                    tireOwn[ci] |= 1 << Math.max(0, Math.min(4, partLvl[ci][Catalog.TIRES]));
                }
            }
            // planetas já terminados: quem vem de uma versão anterior terminou todos os que ficam antes do mais avançado, e recebe os prêmios deles
            int f = o.optInt("done", (1 << Math.max(0, Math.min(5, maxPlanet))) - 1); award = o.optInt("award"); for (int p = 0; p < 6; p++) if ((f & 1 << p) != 0) finish(p);
            started = o.optBoolean("started", o.has("lo") && (race > 0 || planet > 0 || maxPlanet > 0 || cash != START_CASH));
        } catch (Exception ignored) {}
    }

    // ---- perfil temporário do modo orçamento (multiplayer): nada disso toca no progresso salvo
    boolean sandbox; private String backup;

    /** Entra (ou reinicia) o perfil de orçamento: dinheiro = budget, tudo liberado, só o carro básico e a M60 de graça. */
    void enterBudget(int budget) {
        if (!sandbox) { backup = json(); sandbox = true; }
        resetProgress();
        java.util.Arrays.fill(ownChassis, false);
        for (boolean[] r : ownWeapon) java.util.Arrays.fill(r, false);
        ownChassis[0] = true; lo.chassis = 0;
        ownWeapon[Catalog.PRIMARY][Catalog.W_M60] = true; ownWeapon[Catalog.UTILITY][Catalog.W_NITRO] = true;
        lo.weapon[0] = Catalog.W_M60; lo.weapon[1] = lo.weapon[2] = -1; lo.weapon[3] = Catalog.W_NITRO;
        cash = budget; maxPlanet = 5; started = true;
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
            a = new JSONArray(); for (boolean[] r : ownWeapon) { JSONArray b = new JSONArray(); for (boolean x : r) b.put(x); a.put(b); } o.put("ownW", a);
            a = new JSONArray(); for (int[] r : wLvl) { JSONArray b = new JSONArray(); for (int x : r) b.put(x); a.put(b); } o.put("wLvl", a);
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
