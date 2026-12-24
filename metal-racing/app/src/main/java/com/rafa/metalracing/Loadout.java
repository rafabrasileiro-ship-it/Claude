package com.rafa.metalracing;

/** Configuração equipada de um carro + estatísticas derivadas. */
final class Loadout {
    int chassis;
    final int[] part = new int[6];
    final int[] weapon = {0, -1, -1, 0}; // -1 = vazio
    final int[] wlvl = new int[4];        // nível de cada arma equipada (0..4)
    static final int PACK = 15;

    Loadout copy() { Loadout l = new Loadout(); l.set(this); return l; }
    /** Fica igual a o. */
    void set(Loadout o) {
        chassis = o.chassis;
        System.arraycopy(o.part, 0, part, 0, 6);
        System.arraycopy(o.weapon, 0, weapon, 0, 4);
        System.arraycopy(o.wlvl, 0, wlvl, 0, 4);
    }

    Catalog.Chassis ch() { return Catalog.CHASSIS[chassis]; }
    Catalog.Part p(int cat) { return Catalog.PARTS[cat][part[cat]]; }

    /** Pacote de PACK bytes para rede. */
    byte[] pack() {
        byte[] b = new byte[PACK];
        b[0] = (byte) chassis;
        for (int i = 0; i < 6; i++) b[1 + i] = (byte) part[i];
        for (int i = 0; i < 4; i++) b[7 + i] = (byte) weapon[i];
        for (int i = 0; i < 4; i++) b[11 + i] = (byte) wlvl[i];
        return b;
    }

    static Loadout unpack(byte[] b, int off) {
        Loadout l = new Loadout();
        l.chassis = Math.max(0, Math.min(Catalog.CHASSIS.length - 1, b[off]));
        for (int i = 0; i < 6; i++) l.part[i] = Math.max(0, Math.min(Catalog.PARTS[i].length - 1, b[off + 1 + i]));
        for (int i = 0; i < 4; i++) l.weapon[i] = Math.max(-1, Math.min(Catalog.WEAPONS[i].length - 1, b[off + 7 + i]));
        for (int i = 0; i < 4; i++) l.wlvl[i] = Math.max(0, Math.min(Catalog.WEAPON_MAX_LVL, b[off + 11 + i]));
        return l;
    }

    /** Rival da batalha no globo: como o das corridas, mas sempre com arma pesada (no primeiro planeta os robôs não têm). */
    static Loadout forDuel(int planet, int div, int seed) { Loadout l = forBot(planet, div, seed); if (l.weapon[1] < 0) l.weapon[1] = seed % 3; return l; }

    /** Loadout de IA proporcional ao planeta / divisão. */
    static Loadout forBot(int planet, int div, int seed) {
        Loadout l = new Loadout();
        int lvl = Math.min(3, (planet + div + (seed % 2)) / 2);
        int[] pool = Catalog.BOT_POOL[Math.max(0, Math.min(5, planet))];
        l.chassis = pool[(Math.abs(seed * 3 + div * 2 + planet) + (seed == 3 && pool.length == 6 ? 1 : 0)) % pool.length];   // com 6 modelos, os rivais 1 e 3 sairiam iguais
        if (Catalog.CHASSIS[l.chassis].unlock > planet) l.chassis = 0;
        for (int i = 0; i < 6; i++) l.part[i] = i == 2 ? (planet == 2 ? 2 : planet == 3 ? 3 : 0) : lvl;
        l.part[Catalog.ENGINE] = Math.min(Catalog.PARTS[Catalog.ENGINE].length - 1, (planet * 2 + div + seed % 2) / 2);
        l.weapon[0] = Math.min(3, planet / 2 + (seed % 2));
        l.weapon[1] = planet >= 1 ? seed % 3 : -1;
        l.weapon[2] = planet >= 0 ? (seed + planet) % 4 : -1;
        l.weapon[3] = 0;
        for (int i = 0; i < 4; i++) l.wlvl[i] = Math.min(Catalog.WEAPON_MAX_LVL, (planet + div + (seed + i) % 2) / 2);
        return l;
    }
}
