package com.rafa.metalracing;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/** Persistência em JSON (SharedPreferences): campanha, dinheiro, peças e equipamento. */
final class Save {
    private final SharedPreferences sp;
    int cash = 5000;
    int planet, div, race, points, maxPlanet;
    final boolean[] ownChassis = new boolean[Catalog.CHASSIS.length];
    final boolean[][] ownPart = new boolean[6][5];
    final boolean[][] ownWeapon = new boolean[4][4];
    final Loadout lo = new Loadout();
    String name = "Piloto";
    int control = 0; // 0 botões, 1 joystick, 2 inclinação
    boolean autoGas = true, voice = true;
    int song = 0;
    float musicVol = 0.5f, sfxVol = 0.8f;
    String relayHost = "";
    int lastPlace = 3;

    Save(Context c) {
        sp = c.getSharedPreferences("metalracing", Context.MODE_PRIVATE);
        ownChassis[0] = true;
        for (int i = 0; i < 6; i++) ownPart[i][0] = true;
        ownPart[Catalog.TIRES][0] = true;
        ownWeapon[0][0] = true; ownWeapon[3][0] = true;
        load();
    }

    void load() {
        try {
            String s = sp.getString("save", null);
            if (s == null) return;
            JSONObject o = new JSONObject(s);
            cash = o.optInt("cash", cash); planet = o.optInt("planet"); div = o.optInt("div"); race = o.optInt("race");
            points = o.optInt("points"); maxPlanet = o.optInt("maxPlanet"); name = o.optString("name", name);
            control = o.optInt("control"); autoGas = o.optBoolean("autoGas", true); voice = o.optBoolean("voice", true);
            song = o.optInt("song"); musicVol = (float) o.optDouble("musicVol", 0.5); sfxVol = (float) o.optDouble("sfxVol", 0.8);
            relayHost = o.optString("relay", ""); lastPlace = o.optInt("lastPlace", 3);
            JSONArray a = o.optJSONArray("ownCh"); if (a != null) for (int i = 0; i < a.length() && i < ownChassis.length; i++) ownChassis[i] = a.getBoolean(i);
            a = o.optJSONArray("ownPart"); if (a != null) for (int i = 0; i < a.length() && i < 6; i++) { JSONArray b = a.getJSONArray(i); for (int j = 0; j < b.length() && j < 5; j++) ownPart[i][j] = b.getBoolean(j); }
            a = o.optJSONArray("ownW"); if (a != null) for (int i = 0; i < a.length() && i < 4; i++) { JSONArray b = a.getJSONArray(i); for (int j = 0; j < b.length() && j < 4; j++) ownWeapon[i][j] = b.getBoolean(j); }
            JSONObject l = o.optJSONObject("lo");
            if (l != null) {
                lo.chassis = l.optInt("ch");
                JSONArray p = l.getJSONArray("p"); for (int i = 0; i < 6; i++) lo.part[i] = p.getInt(i);
                JSONArray w = l.getJSONArray("w"); for (int i = 0; i < 4; i++) lo.weapon[i] = w.getInt(i);
            }
        } catch (Exception ignored) {}
    }

    void save() {
        try {
            JSONObject o = new JSONObject();
            o.put("cash", cash).put("planet", planet).put("div", div).put("race", race).put("points", points)
                    .put("maxPlanet", maxPlanet).put("name", name).put("control", control).put("autoGas", autoGas)
                    .put("voice", voice).put("song", song).put("musicVol", musicVol).put("sfxVol", sfxVol)
                    .put("relay", relayHost).put("lastPlace", lastPlace);
            JSONArray a = new JSONArray(); for (boolean b : ownChassis) a.put(b); o.put("ownCh", a);
            a = new JSONArray(); for (boolean[] r : ownPart) { JSONArray b = new JSONArray(); for (boolean x : r) b.put(x); a.put(b); } o.put("ownPart", a);
            a = new JSONArray(); for (boolean[] r : ownWeapon) { JSONArray b = new JSONArray(); for (boolean x : r) b.put(x); a.put(b); } o.put("ownW", a);
            JSONObject l = new JSONObject(); l.put("ch", lo.chassis);
            JSONArray p = new JSONArray(); for (int x : lo.part) p.put(x); l.put("p", p);
            JSONArray w = new JSONArray(); for (int x : lo.weapon) w.put(x); l.put("w", w);
            o.put("lo", l);
            sp.edit().putString("save", o.toString()).apply();
        } catch (Exception ignored) {}
    }

    static int prize(int place, int planet) { return Math.round(Catalog.PRIZE[Math.max(0, Math.min(3, place - 1))] * Catalog.PLANETS[planet].prize); }
}
