package com.rafa.metalracing;

/** Todos os dados estáticos: chassis, peças, armas e planetas. Java puro (sem android.*). */
final class Catalog {
    private Catalog() {}

    // ---------- Chassis ----------
    static final class Chassis {
        final String name, kind;
        final int hp, tier, price, unlock, color;
        final float mass, baseSpeed, turn, surfRes;
        final boolean hover;
        /** Carroceria (SH_*). */
        int shape;
        /** Opcionais visuais (FX_*). */
        int fx;
        Chassis(String name, String kind, int hp, float mass, float baseSpeed, float turn, float surfRes,
                int tier, int price, int unlock, int color, boolean hover, int shape, int fx) {
            this(name, kind, hp, mass, baseSpeed, turn, surfRes, tier, price, unlock, color, hover);
            this.shape = shape; this.fx = fx;
        }
        Chassis(String name, String kind, int hp, float mass, float baseSpeed, float turn, float surfRes,
                int tier, int price, int unlock, int color, boolean hover) {
            this.name = name; this.kind = kind; this.hp = hp; this.mass = mass; this.baseSpeed = baseSpeed;
            this.turn = turn; this.surfRes = surfRes; this.tier = tier; this.price = price;
            this.unlock = unlock; this.color = color; this.hover = hover;
        }
    }

    static final int SH_CLASSIC = 0, SH_HATCH = 1, SH_SEDAN = 2, SH_PICKUP = 3, SH_SUV = 4,
            SH_BUGGY = 5, SH_MUSCLE = 6, SH_WEDGE = 7, SH_TRUCK = 8, SH_HALFTRACK = 9, SH_HOVER = 10;
    static final int FX_BULLBAR = 1, FX_RACK = 2, FX_PLATES = 4, FX_LIFT = 8, FX_SPARE = 16, FX_LIGHTBAR = 32,
            FX_SPOILER = 64, FX_STRIPES = 128, FX_SNORKEL = 256, FX_TOOLBOX = 512, FX_SIREN = 1024, FX_BIGTIRE = 2048;

    static final Chassis[] CHASSIS = {
        new Chassis("Scrapper", "Leve", 100, 1000, 38, 2.5f, 0.10f, 1, 0, 0, 0xFFB0B7C3, false, Catalog.SH_BUGGY, FX_PLATES),
        new Chassis("Dirt Devil", "Buggy", 115, 1100, 40, 2.6f, 0.30f, 1, 6000, 0, 0xFFE8A33D, false, Catalog.SH_BUGGY, FX_LIFT | FX_LIGHTBAR),
        new Chassis("Marauder", "Muscle", 140, 1500, 41, 2.2f, 0.15f, 2, 9000, 0, 0xFFD64545, false, Catalog.SH_MUSCLE, FX_STRIPES),
        new Chassis("Vulcan Interceptor", "Aero", 120, 1100, 44, 2.4f, 0.15f, 2, 14000, 1, 0xFFFF7A2F, false, Catalog.SH_WEDGE, FX_SPOILER),
        new Chassis("Brutus 6x6", "Pesado", 190, 2300, 38, 1.9f, 0.40f, 3, 20000, 1, 0xFF6C7A4E, false, Catalog.SH_TRUCK, FX_PLATES | FX_BULLBAR),
        new Chassis("Frostbite", "Rally AWD", 130, 1250, 41, 2.5f, 0.35f, 2, 22000, 2, 0xFF4FC3F7, false, Catalog.SH_HATCH, FX_SPOILER | FX_LIGHTBAR | FX_RACK | FX_LIFT),
        new Chassis("Avalanche", "Half-Track", 185, 2100, 37, 2.0f, 0.45f, 3, 28000, 2, 0xFFCFD8DC, false, Catalog.SH_HALFTRACK, FX_PLATES),
        new Chassis("Swamp Rat", "Monster Buggy", 150, 1700, 39, 2.3f, 0.60f, 2, 26000, 3, 0xFF8BC34A, false, Catalog.SH_BUGGY, FX_BIGTIRE | FX_LIGHTBAR | FX_SNORKEL),
        new Chassis("Dune Wraith", "Aero Racer", 125, 1050, 46, 2.5f, 0.25f, 2, 30000, 4, 0xFFFFD54F, false, Catalog.SH_WEDGE, FX_SPOILER | FX_STRIPES),
        new Chassis("Sandcrawler", "Gunship", 200, 2400, 39, 1.9f, 0.45f, 3, 34000, 4, 0xFFBF8F4E, false, Catalog.SH_TRUCK, FX_RACK | FX_LIGHTBAR | FX_BULLBAR),
        new Chassis("Havoc X-1", "Hover", 170, 1300, 48, 2.7f, 0.90f, 3, 60000, 5, 0xFFB388FF, true, Catalog.SH_HOVER, FX_STRIPES),
        // ---- Hatchbacks (11-13): leves e ágeis
        new Chassis("Pocket Rocket", "Hatch", 105, 950, 40, 2.8f, 0.10f, 1, 4500, 0, 0xFFFF5252, false, Catalog.SH_HATCH, 0),
        new Chassis("Street GTI", "Hot Hatch", 115, 1050, 42, 2.7f, 0.12f, 2, 11000, 1, 0xFF2979FF, false, Catalog.SH_HATCH, FX_SPOILER | FX_STRIPES),
        new Chassis("Turbo Hornet", "Hatch Rally AWD", 125, 1150, 43, 2.7f, 0.30f, 2, 24000, 2, 0xFFFFEB3B, false, Catalog.SH_HATCH, FX_SPOILER | FX_LIGHTBAR | FX_STRIPES),
        // ---- Sedãs (14-17)
        new Chassis("Road Sentinel", "Sedã", 125, 1350, 39, 2.3f, 0.15f, 1, 7000, 0, 0xFF90A4AE, false, Catalog.SH_SEDAN, 0),
        new Chassis("Highway Patrol", "Sedã Interceptor", 135, 1450, 42, 2.4f, 0.15f, 2, 13000, 1, 0xFF263238, false, Catalog.SH_SEDAN, FX_SIREN | FX_BULLBAR),
        new Chassis("Grand Duke", "Sedã V8", 150, 1600, 44, 2.3f, 0.15f, 3, 36000, 3, 0xFF8E24AA, false, Catalog.SH_SEDAN, FX_SPOILER | FX_STRIPES),
        new Chassis("Black Baron", "Sedã Blindado", 175, 1900, 38, 2.0f, 0.20f, 3, 27000, 2, 0xFF37474F, false, Catalog.SH_SEDAN, FX_PLATES | FX_BULLBAR),
        // ---- SUVs (18-20)
        new Chassis("Trailblazer", "SUV", 150, 1700, 39, 2.2f, 0.40f, 2, 15000, 1, 0xFF43A047, false, Catalog.SH_SUV, FX_RACK),
        new Chassis("Rhino", "SUV Blindado", 190, 2200, 37, 1.9f, 0.40f, 3, 30000, 2, 0xFF5D4037, false, Catalog.SH_SUV, FX_PLATES | FX_BULLBAR | FX_RACK),
        new Chassis("Sahara Hunter", "SUV Off-road", 165, 1800, 40, 2.3f, 0.55f, 3, 33000, 4, 0xFFFFA726, false, Catalog.SH_SUV, FX_LIFT | FX_BIGTIRE | FX_RACK | FX_SPARE | FX_SNORKEL | FX_LIGHTBAR),
        // ---- Picapes (21-23)
        new Chassis("Rustbucket", "Picape", 130, 1500, 38, 2.2f, 0.35f, 1, 6500, 0, 0xFFA1887F, false, Catalog.SH_PICKUP, FX_TOOLBOX),
        new Chassis("Hauler 4x4", "Picape 4x4", 160, 1900, 39, 2.1f, 0.45f, 2, 18000, 2, 0xFFEF6C00, false, Catalog.SH_PICKUP, FX_LIFT | FX_BULLBAR | FX_LIGHTBAR),
        new Chassis("Thunder Titan", "Picape Monster", 185, 2300, 38, 2.0f, 0.55f, 3, 31000, 3, 0xFFD50000, false, Catalog.SH_PICKUP, FX_LIFT | FX_BIGTIRE | FX_BULLBAR | FX_LIGHTBAR | FX_STRIPES),
    };

    /** Ordem de exibição na loja: por planeta de desbloqueio e depois por preço. */
    static final int[] ORDER = buildOrder();
    private static int[] buildOrder() {
        Integer[] o = new Integer[CHASSIS.length];
        for (int i = 0; i < o.length; i++) o[i] = i;
        java.util.Arrays.sort(o, (a, b) -> {
            int c = Integer.compare(CHASSIS[a].unlock, CHASSIS[b].unlock);
            return c != 0 ? c : Integer.compare(CHASSIS[a].price, CHASSIS[b].price);
        });
        int[] r = new int[o.length];
        for (int i = 0; i < r.length; i++) r[i] = o[i];
        return r;
    }

    /** Chassis que os bots podem usar em cada planeta (todos já desbloqueados nele). */
    static final int[][] BOT_POOL = {
        {0, 1, 2, 11, 14, 21},
        {1, 2, 3, 12, 15, 18, 4},
        {2, 3, 5, 13, 17, 19, 22, 12},
        {5, 7, 16, 23, 19, 22, 3, 6},
        {8, 9, 20, 16, 23, 7, 13, 6},
        {8, 9, 10, 20, 23, 16, 17, 19},
    };

    // ---------- Peças (categorias 0..5) ----------
    static final int ENGINE = 0, SUSP = 1, TIRES = 2, BRAKES = 3, AERO = 4, ARMOR = 5;
    static final String[] PART_CAT = {"Motor", "Suspensão", "Pneus", "Freios", "Aerodinâmica", "Blindagem"};

    static final class Part {
        final String name; final int price; final float[] v;
        Part(String name, int price, float... v) { this.name = name; this.price = price; this.v = v; }
    }

    // Motor: torque, bônus de velocidade, multiplicador de nitro, potência (cv, exibição)
    // Suspensão: amortecimento, anti-rolagem
    // Pneus: lateral, longitudinal, [asfalto, gelo, lama, óleo]
    // Freios: desaceleração, auxílio de entrada em curva
    // Aero: downforce, arrasto
    // Blindagem: HP extra, resist. cinética, resist. explosiva, recarga do núcleo
    static final Part[][] PARTS = {
        { new Part("V6 Original", 0, 15000, 0, 0.30f, 280), new Part("V8 Aspirado", 3000, 18500, 2, 0.33f, 380),
          new Part("V8 Turbo", 7000, 21500, 4, 0.36f, 470), new Part("V10", 12000, 24500, 6, 0.39f, 580),
          new Part("V12", 20000, 27500, 8, 0.42f, 720), new Part("V16", 34000, 31000, 10, 0.46f, 900) },
        { new Part("Molas Originais", 0, 0.25f, 0.2f), new Part("Esportiva", 2500, 0.50f, 0.5f),
          new Part("Coilover", 7000, 0.72f, 0.8f), new Part("Rally Pro", 15000, 0.92f, 1.0f) },
        { new Part("Slick", 0, 1.25f, 1.10f, 1.0f, 0.30f, 0.55f, 0.30f),
          new Part("Off-Road", 2500, 1.00f, 1.00f, 0.90f, 0.50f, 1.00f, 0.40f),
          new Part("Spike (Gelo)", 4000, 1.00f, 1.00f, 0.85f, 1.00f, 0.70f, 0.45f),
          new Part("Mud-Terrain", 4000, 0.95f, 1.00f, 0.80f, 0.50f, 1.15f, 0.40f),
          new Part("Mag-Grip", 16000, 1.30f, 1.15f, 1.00f, 0.60f, 0.75f, 0.50f) },
        { new Part("Discos Simples", 0, 26, 0.05f), new Part("Discos Ventilados", 2000, 34, 0.12f),
          new Part("Pinças Esportivas", 6000, 42, 0.20f), new Part("Módulo ABS", 13000, 52, 0.30f) },
        { new Part("Sem Aero", 0, 0.00f, 0.00f), new Part("Splitter Frontal", 2500, 0.25f, 0.10f),
          new Part("Asa Traseira", 7000, 0.50f, 0.25f), new Part("Difusor Completo", 15000, 0.80f, 0.45f) },
        { new Part("Chapa Leve", 0, 0, 0f, 0f, 1.00f), new Part("Composto", 3500, 30, 0.10f, 0.05f, 1.15f),
          new Part("Reativa", 9000, 50, 0.10f, 0.25f, 1.30f), new Part("Titânio", 20000, 90, 0.25f, 0.15f, 1.50f) },
    };

    // ---------- Armas ----------
    static final int PRIMARY = 0, ORDNANCE = 1, REAR = 2, UTILITY = 3;
    static final String[] WEAPON_CAT = {"Frontal", "Pesada", "Traseira", "Utilitário"};

    static final class Weapon {
        final String name; final int price, ammo; final float cooldown, dmg;
        Weapon(String name, int price, int ammo, float cooldown, float dmg) {
            this.name = name; this.price = price; this.ammo = ammo; this.cooldown = cooldown; this.dmg = dmg;
        }
    }

    static final int W_VULCAN = 0, W_PLASMA = 1, W_RAIL = 2;
    static final int W_MISSILE = 0, W_MORTAR = 1, W_EMP = 2;
    static final int W_MINE = 0, W_OIL = 1, W_NAPALM = 2, W_FLAK = 3;
    static final int W_NITRO = 0, W_JETS = 1;

    static final Weapon[][] WEAPONS = {
        { new Weapon("Vulcan Gêmeo", 0, 20, 0.12f, 3.5f), new Weapon("Repetidor de Plasma", 3500, 20, 0.24f, 9),
          new Weapon("Railgun", 9000, 20, 1.70f, 52) },
        { new Weapon("Mísseis Hellfire", 2500, 2, 0.9f, 40), new Weapon("Morteiro Cluster", 3000, 2, 1.1f, 34),
          new Weapon("Onda EMP", 5000, 2, 2.0f, 0) },
        { new Weapon("Minas de Proximidade", 1500, 2, 0.6f, 55), new Weapon("Mancha de Óleo", 2000, 2, 0.8f, 0),
          new Weapon("Napalm", 4000, 2, 0.8f, 14), new Weapon("Flak / Pulso de Escudo", 4500, 2, 1.0f, 20) },
        { new Weapon("Nitro Afterburner", 0, 3, 0.4f, 0), new Weapon("Jump Jets", 3500, 4, 0.8f, 0) },
    };

    static final String[][] WEAPON_DESC = {
        { "Metralhadora giratória dupla: cadência altíssima, dano baixo por tiro.",
          "Disparos de plasma que queimam o alvo e ignoram parte da blindagem.",
          "Feixe magnético perfurante: lento para recarregar, dano devastador." },
        { "Mísseis teleguiados que buscam o carro à frente.",
          "Dois projéteis em arco que explodem em área.",
          "Pulso eletromagnético: corta o nitro e reduz a velocidade de quem está na frente." },
        { "Minas deixadas para trás que explodem por proximidade.",
          "Mancha escorregadia que faz os perseguidores rodarem.",
          "Poça de fogo que queima quem passa por cima.",
          "Escudo temporário que derruba mísseis e fere quem está atrás." },
        { "Explosão de velocidade sob demanda.",
          "Propulsores que fazem o carro saltar sobre obstáculos e minas." },
    };

    // ---------- Níveis de arma (1..5) ----------
    static final int WEAPON_MAX_LVL = 4; // níveis 0..4 (exibidos como 1..5)
    static float wDmgMul(int lvl) { return 1f + 0.15f * lvl; }
    static float wCdMul(int lvl) { return 1f - 0.07f * lvl; }
    static int wAmmoBonus(int cat, int lvl) { return cat == PRIMARY ? 10 * lvl : cat == ORDNANCE || cat == REAR ? lvl : cat == UTILITY ? lvl / 2 : 0; }
    /** Preço para comprar/acrescentar uma arma. */
    static int weaponBuyPrice(int cat, int w) { return Math.max(cat == UTILITY ? 2000 : 2500, WEAPONS[cat][w].price); }
    /** Preço do upgrade para o nível toLvl (1..4). */
    static int weaponUpgradePrice(int cat, int w, int toLvl) {
        int base = Math.max(1500, WEAPONS[cat][w].price / 2);
        return (base * toLvl * 3 / 2) / 100 * 100;
    }

    // ---------- Escolhas iniciais ----------
    static final int[] STARTER_CARS = {11, 14, 21, 18}; // hatch, sedã, picape, SUV
    static final int[][] STARTER_WEAPONS = { {PRIMARY, W_VULCAN}, {PRIMARY, W_PLASMA}, {PRIMARY, W_RAIL},
        {ORDNANCE, W_MISSILE}, {ORDNANCE, W_MORTAR}, {REAR, W_MINE} };

    // ---------- Planetas ----------
    static final class Planet {
        final String name, theme; final float gravity, heat; final int ground, road, accent, sky; final float prize;
        Planet(String name, String theme, float gravity, float heat, int ground, int road, int accent, int sky, float prize) {
            this.name = name; this.theme = theme; this.gravity = gravity; this.heat = heat;
            this.ground = ground; this.road = road; this.accent = accent; this.sky = sky; this.prize = prize;
        }
    }

    static final Planet[] PLANETS = {
        new Planet("Chem VI", "Fundição Industrial", 1.0f, 1.0f, 0xFF3A3028, 0xFF5B5F66, 0xFFFFA000, 0xFF1B1410, 1.0f),
        new Planet("Drakonis", "Obsidiana Vulcânica", 1.0f, 1.15f, 0xFF1E1416, 0xFF3B3338, 0xFFFF3D00, 0xFF2A0D08, 1.35f),
        new Planet("Nho", "Tundra Criogênica", 1.0f, 0.9f, 0xFFB9D6E8, 0xFF7C93A6, 0xFF80D8FF, 0xFF16283A, 1.7f),
        new Planet("Bogmire", "Pântano Ácido", 1.0f, 1.0f, 0xFF28361F, 0xFF4E4A3A, 0xFF9CCC00, 0xFF0F1A0D, 2.05f),
        new Planet("New Mojave", "Deserto de Baixa G", 0.72f, 1.0f, 0xFFB4623C, 0xFF7A5A48, 0xFFFFB74D, 0xFF3A1E14, 2.4f),
        new Planet("Inferno Prime", "Coliseu Cibernético", 1.0f, 1.1f, 0xFF0B0716, 0xFF2A2440, 0xFFFF00E5, 0xFF05030C, 3.0f),
    };

    static final String[] DIV_NAME = {"Divisão B", "Divisão A"};
    static int racesIn(int div) { return div == 0 ? 4 : 5; }
    static int pointsNeeded(int div) { return racesIn(div) * 240; }

    static final int[] PTS = {400, 300, 200, 100};
    static final int[] PRIZE = {4000, 3000, 2000, 1000};

    // ---------- Músicas (usadas pelo seletor) ----------
    static final String[] SONGS = {
        "Chug Paranoia · 164 BPM · Mi menor",
        "Estrada Selvagem · 146 BPM · Mi maior",
        "Estrela da Rodovia · 172 BPM · Sol menor",
        "Osso Duro · 112 BPM · Sol blues",
        "Detetive Noir · 132 BPM · Fá menor",
        "Amor de Radar · 156 BPM · Fá# menor",
    };
}
