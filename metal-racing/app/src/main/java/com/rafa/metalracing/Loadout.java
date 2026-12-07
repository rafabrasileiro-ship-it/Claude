package com.rafa.metalracing;

/** Configuração equipada de um carro + estatísticas derivadas. */
final class Loadout {
    int chassis;
    final int[] part = new int[6];
    final int[] weapon = {0, -1, -1, 0}; // -1 = vazio

    Loadout copy() {
        Loadout l = new Loadout();
        l.chassis = chassis;
        System.arraycopy(part, 0, l.part, 0, 6);
        System.arraycopy(weapon, 0, l.weapon, 0, 4);
        return l;
    }

    Catalog.Chassis ch() { return Catalog.CHASSIS[chassis]; }
    Catalog.Part p(int cat) { return Catalog.PARTS[cat][part[cat]]; }

    /** Pacote de 11 bytes para rede. */
    byte[] pack() {
        byte[] b = new byte[11];
        b[0] = (byte) chassis;
        for (int i = 0; i < 6; i++) b[1 + i] = (byte) part[i];
        for (int i = 0; i < 4; i++) b[7 + i] = (byte) weapon[i];
        return b;
    }

    static Loadout unpack(byte[] b, int off) {
        Loadout l = new Loadout();
        l.chassis = Math.max(0, Math.min(Catalog.CHASSIS.length - 1, b[off]));
        for (int i = 0; i < 6; i++) l.part[i] = Math.max(0, Math.min(Catalog.PARTS[i].length - 1, b[off + 1 + i]));
        for (int i = 0; i < 4; i++) l.weapon[i] = Math.max(-1, Math.min(Catalog.WEAPONS[i].length - 1, b[off + 7 + i]));
        return l;
    }

    /** Loadout de IA proporcional ao planeta / divisão. */
    static Loadout forBot(int planet, int div, int seed) {
        Loadout l = new Loadout();
        int lvl = Math.min(3, (planet + div + (seed % 2)) / 2);
        int[] pool = Catalog.BOT_POOL[Math.max(0, Math.min(5, planet))];
        l.chassis = pool[Math.abs(seed * 3 + div * 2 + planet) % pool.length];
        if (Catalog.CHASSIS[l.chassis].unlock > planet) l.chassis = 0;
        for (int i = 0; i < 6; i++) l.part[i] = i == 2 ? (planet == 2 ? 2 : planet == 3 ? 3 : 0) : lvl;
        l.weapon[0] = Math.min(2, planet / 2 + (seed % 2));
        l.weapon[1] = planet >= 1 ? seed % 3 : -1;
        l.weapon[2] = planet >= 0 ? (seed + planet) % 4 : -1;
        l.weapon[3] = 0;
        return l;
    }
}
