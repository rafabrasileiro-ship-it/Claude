package com.rafa.metalracing;

/** Os 8 pilotos escolhíveis (cartas): nome, voz do Larry (clone) e atributos 1–5 que alteram o carro. */
final class Pilots {
    static final class Pilot {
        final String key, full, shortName; final int speed, armor, weapon;
        Pilot(String key, String full, String shortName, int speed, int armor, int weapon) { this.key = key; this.full = full; this.shortName = shortName; this.speed = speed; this.armor = armor; this.weapon = weapon; }
        float speedMul() { return 1f + 0.025f * (speed - 3); }     // ±5%
        float armorMul() { return 1f + 0.06f * (armor - 3); }      // ±12% de HP
        float weaponMul() { return 1f + 0.06f * (weapon - 3); }    // ±12% de dano
    }

    /** Ordem das cartas: 1 Joaquim, 2 Creusa, 3 Bigode (melhores), 4 Macumba, 5 Chibata, 6 Karen (pior), 7 Tonho, 8 Maria. */
    static final Pilot[] ALL = {
        new Pilot("joaquim", "JOAQUIM TEIXEIRA", "Joaquim", 5, 4, 5),
        new Pilot("passatao", "CREUSA PASSATÃO", "Passatão", 4, 5, 5),
        new Pilot("bigode", "BIGODE", "Bigode", 5, 5, 4),
        new Pilot("macumba", "MACUMBA", "Macumba", 4, 4, 4),
        new Pilot("chibata", "CHIBATA", "Chibata", 4, 3, 4),
        new Pilot("karen", "KAREN", "Karen", 2, 2, 3),
        new Pilot("tonho", "TONHO GRAXA", "Tonho", 3, 3, 4),
        new Pilot("fumaca", "MARIA FUMAÇA", "Fumaça", 3, 4, 3),
    };
    static final int DEFAULT = 3;

    static String[] shortNames() { String[] n = new String[ALL.length]; for (int i = 0; i < n.length; i++) n[i] = ALL[i].shortName; return n; }
    static int byShortName(String n) { for (int i = 0; i < ALL.length; i++) if (ALL[i].shortName.equals(n)) return i; return -1; }
}
