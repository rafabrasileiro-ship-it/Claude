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
    int cam = 0;                  // câmera da corrida: 0 clássica (do alto), 1 perseguição (atrás do carro)
    boolean vibra = true;
    int learn = 0;                // dicas da primeira corrida já vistas (LESSONS = todas)
    static final int LESSONS = 4;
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
        planet = div = race = points = maxPlanet = 0; lastPlace = 3;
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
            control = o.optInt("control"); uiSize = Math.max(0, Math.min(2, o.optInt("uiSize"))); gfx = Math.max(0, Math.min(4, o.optInt("gfx"))); gfxLevel = Math.max(-1, Math.min(4, o.optInt("gfxLevel", -1))); cam = Math.max(0, Math.min(1, o.optInt("cam"))); vibra = o.optBoolean("vibra", true); autoGas = o.optBoolean("autoGas", true); pilot = Math.max(0, Math.min(Pilots.ALL.length - 1, o.optInt("pilot", Pilots.DEFAULT))); voice = o.optBoolean("voice", true);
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
            if (ownChassis[Catalog.SANDCRAWLER]) {   // o Tatra 8x8 substituiu o Sandcrawler
                ownChassis[Catalog.TATRA] = true; ownChassis[Catalog.SANDCRAWLER] = false;
                System.arraycopy(partLvl[Catalog.SANDCRAWLER], 0, partLvl[Catalog.TATRA], 0, 6);
                tireOwn[Catalog.TATRA] = tireOwn[Catalog.SANDCRAWLER];
            }
            if (lo.chassis == Catalog.SANDCRAWLER) lo.chassis = Catalog.TATRA;
            if (ownChassis[Catalog.HAULER]) {   // o blindado Guarani 6x6 substituiu o Hauler 4x4
                ownChassis[Catalog.GUARANI] = true; ownChassis[Catalog.HAULER] = false;
                System.arraycopy(partLvl[Catalog.HAULER], 0, partLvl[Catalog.GUARANI], 0, 6);
                tireOwn[Catalog.GUARANI] = tireOwn[Catalog.HAULER];
            }
            if (lo.chassis == Catalog.HAULER) lo.chassis = Catalog.GUARANI;
            if (ownChassis[Catalog.RUSTBUCKET]) {   // a locomotiva Steam Baron substituiu o Rustbucket
                ownChassis[Catalog.LOCO] = true; ownChassis[Catalog.RUSTBUCKET] = false;
                System.arraycopy(partLvl[Catalog.RUSTBUCKET], 0, partLvl[Catalog.LOCO], 0, 6);
                tireOwn[Catalog.LOCO] = tireOwn[Catalog.RUSTBUCKET];
            }
            if (lo.chassis == Catalog.RUSTBUCKET) lo.chassis = Catalog.LOCO;
            if (ownChassis[Catalog.FROSTBITE]) {   // a Perfuratriz Penetrator substituiu o Frostbite
                ownChassis[Catalog.PENETRATOR] = true; ownChassis[Catalog.FROSTBITE] = false;
                System.arraycopy(partLvl[Catalog.FROSTBITE], 0, partLvl[Catalog.PENETRATOR], 0, 6);
                tireOwn[Catalog.PENETRATOR] = tireOwn[Catalog.FROSTBITE];
            }
            if (lo.chassis == Catalog.FROSTBITE) lo.chassis = Catalog.PENETRATOR;
            if (ownChassis[Catalog.SWAMP_RAT]) {   // o triciclo substituiu o Swamp Rat: quem tinha o buggy fica com o triciclo (peças e pneus incluídos)
                ownChassis[Catalog.TRIKE] = true; ownChassis[Catalog.SWAMP_RAT] = false;
                System.arraycopy(partLvl[Catalog.SWAMP_RAT], 0, partLvl[Catalog.TRIKE], 0, 6);
                tireOwn[Catalog.TRIKE] = tireOwn[Catalog.SWAMP_RAT];
            }
            if (lo.chassis == Catalog.SWAMP_RAT) lo.chassis = Catalog.TRIKE;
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
                    .put("maxPlanet", maxPlanet).put("name", name).put("control", control).put("uiSize", uiSize).put("gfx", gfx).put("gfxLevel", gfxLevel).put("autoGas", autoGas).put("cam", cam).put("vibra", vibra).put("learn", learn)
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

    static int prize(int place, int planet) { return Math.round(Catalog.PRIZE[Math.max(0, Math.min(3, place - 1))] * Catalog.PLANETS[planet].prize); }
}
