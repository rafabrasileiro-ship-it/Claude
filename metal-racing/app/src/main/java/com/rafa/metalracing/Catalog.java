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
            SH_BUGGY = 5, SH_MUSCLE = 6, SH_WEDGE = 7, SH_TRUCK = 8, SH_HALFTRACK = 9, SH_HOVER = 10, SH_JET = 11, SH_TRACTOR = 12, SH_MAVERICK = 13, SH_OPALA = 14, SH_TRIKE = 15, SH_DRILL = 16, SH_LOCO = 17, SH_APC = 18, SH_TATRA = 19;
    static final int FX_BULLBAR = 1, FX_RACK = 2, FX_PLATES = 4, FX_LIFT = 8, FX_SPARE = 16, FX_LIGHTBAR = 32,
            FX_SPOILER = 64, FX_STRIPES = 128, FX_SNORKEL = 256, FX_TOOLBOX = 512, FX_SIREN = 1024, FX_BIGTIRE = 2048;

    static final Chassis[] CHASSIS = {
        new Chassis("Scrapper", "Leve", 100, 1000, 38, 2.5f, 0.10f, 1, 0, 0, 0xFFB0B7C3, false, Catalog.SH_BUGGY, FX_PLATES),
        new Chassis("Dirt Devil", "Buggy", 115, 1100, 40, 2.6f, 0.30f, 1, 7500, 0, 0xFFE8A33D, false, Catalog.SH_BUGGY, FX_LIFT | FX_LIGHTBAR),
        new Chassis("Marauder", "Muscle", 140, 1500, 41, 2.2f, 0.15f, 2, 11000, 0, 0xFFD64545, false, Catalog.SH_MUSCLE, FX_STRIPES),
        new Chassis("Vulcan Interceptor", "Aero", 120, 1100, 44, 2.4f, 0.15f, 2, 15000, 1, 0xFFFF7A2F, false, Catalog.SH_WEDGE, FX_SPOILER),
        new Chassis("Brutus 6x6", "Pesado", 190, 2300, 38, 1.9f, 0.40f, 3, 22000, 1, 0xFF6C7A4E, false, Catalog.SH_TRUCK, FX_PLATES | FX_BULLBAR),
        new Chassis("Frostbite", "Rally AWD", 130, 1250, 41, 2.5f, 0.35f, 2, 18000, 2, 0xFF4FC3F7, false, Catalog.SH_HATCH, FX_SPOILER | FX_LIGHTBAR | FX_RACK | FX_LIFT),
        new Chassis("Avalanche", "Half-Track", 185, 2100, 37, 2.0f, 0.45f, 3, 27000, 2, 0xFFCFD8DC, false, Catalog.SH_HALFTRACK, FX_PLATES),
        new Chassis("Swamp Rat", "Monster Buggy", 150, 1700, 39, 2.3f, 0.60f, 2, 19500, 3, 0xFF8BC34A, false, Catalog.SH_BUGGY, FX_BIGTIRE | FX_LIGHTBAR | FX_SNORKEL),
        new Chassis("Dune Wraith", "Aero Racer", 125, 1050, 46, 2.5f, 0.25f, 2, 26000, 4, 0xFFFFD54F, false, Catalog.SH_WEDGE, FX_SPOILER | FX_STRIPES),
        new Chassis("Sandcrawler", "Gunship", 200, 2400, 39, 1.9f, 0.45f, 3, 30000, 4, 0xFFBF8F4E, false, Catalog.SH_TRUCK, FX_RACK | FX_LIGHTBAR | FX_BULLBAR),
        new Chassis("Havoc X-1", "Hover", 170, 1300, 48, 2.7f, 0.90f, 3, 55000, 5, 0xFFB388FF, true, Catalog.SH_HOVER, FX_STRIPES),
        // ---- Hatchbacks (11-13): leves e ágeis
        new Chassis("Pocket Rocket", "Hatch", 105, 950, 40, 2.8f, 0.10f, 1, 2500, 0, 0xFFFF5252, false, Catalog.SH_HATCH, 0),
        new Chassis("Street GTI", "Hot Hatch", 115, 1050, 42, 2.7f, 0.12f, 2, 8000, 1, 0xFF2979FF, false, Catalog.SH_HATCH, FX_SPOILER | FX_STRIPES),
        new Chassis("Turbo Hornet", "Hatch Rally AWD", 125, 1150, 43, 2.7f, 0.30f, 2, 16500, 2, 0xFFFFEB3B, false, Catalog.SH_HATCH, FX_SPOILER | FX_LIGHTBAR | FX_STRIPES),
        // ---- Sedãs (14-17)
        new Chassis("Road Sentinel", "Sedã", 125, 1350, 39, 2.3f, 0.15f, 1, 4500, 0, 0xFF90A4AE, false, Catalog.SH_SEDAN, 0),
        new Chassis("Highway Patrol", "Sedã Interceptor", 135, 1450, 42, 2.4f, 0.15f, 2, 10500, 1, 0xFF263238, false, Catalog.SH_SEDAN, FX_SIREN | FX_BULLBAR),
        new Chassis("Maverick", "Cupê V8", 150, 1600, 44, 2.3f, 0.15f, 3, 32000, 3, 0xFFE8A317, false, Catalog.SH_MAVERICK, FX_STRIPES),
        new Chassis("Opala", "Cupê 2 portas", 175, 1900, 38, 2.0f, 0.20f, 3, 25000, 2, 0xFF1F3F7A, false, Catalog.SH_OPALA, FX_STRIPES),
        // ---- SUVs (18-20)
        new Chassis("Jet F-14", "Caça sem asas", 140, 1650, 64, 1.15f, 0.20f, 2, 9000, 1, 0xFF8FA3B5, false, Catalog.SH_JET, 0),
        new Chassis("Jacaré", "Cavalo de capô 6x4", 175, 3000, 47.5f, 2.15f, 0.38f, 3, 24000, 2, 0xFFE8501C, false, Catalog.SH_TRACTOR, 0),   // aliviado 300 kg: +10% aceleração, +25% velocidade, muito mais controle; menos blindagem e tração no terreno
        new Chassis("Sahara Hunter", "SUV Off-road", 165, 1800, 40, 2.3f, 0.55f, 3, 28500, 4, 0xFFFFA726, false, Catalog.SH_SUV, FX_LIFT | FX_BIGTIRE | FX_RACK | FX_SPARE | FX_SNORKEL | FX_LIGHTBAR),
        // ---- Picapes (21-23)
        new Chassis("Rustbucket", "Picape", 130, 1500, 38, 2.2f, 0.35f, 1, 4000, 0, 0xFFA1887F, false, Catalog.SH_PICKUP, FX_TOOLBOX),
        new Chassis("Hauler 4x4", "Picape 4x4", 160, 1900, 39, 2.1f, 0.45f, 2, 12500, 2, 0xFFEF6C00, false, Catalog.SH_PICKUP, FX_LIFT | FX_BULLBAR | FX_LIGHTBAR),
        new Chassis("Thunder Titan", "Picape Monster", 185, 2300, 38, 2.0f, 0.55f, 3, 27500, 3, 0xFFD50000, false, Catalog.SH_PICKUP, FX_LIFT | FX_BIGTIRE | FX_BULLBAR | FX_LIGHTBAR | FX_STRIPES),
        // ---- triciclo (24): ocupa o lugar do Swamp Rat na loja e nos bots; o Swamp Rat (7) continua no jogo, oculto
        new Chassis("Ratrod Trike", "Triciclo", 135, 1250, 41, 2.6f, 0.45f, 2, 19500, 3, 0xFF7A4A2E, false, Catalog.SH_TRIKE, 0),
        new Chassis("Penetrator", "Perfuratriz", 135, 1500, 39, 2.4f, 0.50f, 2, 18000, 2, 0xFFE65100, false, Catalog.SH_DRILL, FX_PLATES | FX_LIGHTBAR | FX_LIFT),
        new Chassis("Steam Baron", "Locomotiva a vapor", 125, 1900, 38, 2.0f, 0.35f, 1, 4000, 0, 0xFF1F3FBF, false, Catalog.SH_LOCO, 0),
        new Chassis("Guarani 6x6", "Blindado 6x6", 150, 2200, 38, 2.0f, 0.55f, 2, 12500, 2, 0xFF5E6B3B, false, Catalog.SH_APC, FX_PLATES),
        new Chassis("Tatra 8x8", "Militar 8x8", 200, 2400, 39, 1.9f, 0.45f, 3, 30000, 4, 0xFF6E7A3E, false, Catalog.SH_TATRA, FX_RACK | FX_LIGHTBAR),
    };
    /** Chassis ocultos (fora da loja, dos bots e dos sorteios): continuam no jogo e valem se algum save ou jogador da rede ainda os usar. */
    static final int SWAMP_RAT = 7, TRIKE = 24, FROSTBITE = 5, PENETRATOR = 25, RUSTBUCKET = 21, LOCO = 26, HAULER = 22, GUARANI = 27, SANDCRAWLER = 9, TATRA = 28;
    static boolean hidden(int chassis) { return chassis == SWAMP_RAT || chassis == FROSTBITE || chassis == RUSTBUCKET || chassis == HAULER || chassis == SANDCRAWLER; }

    /** Ordem de exibição na loja: por planeta de desbloqueio e depois por preço. */
    static final int[] ORDER = buildOrder();
    private static int[] buildOrder() {
        java.util.ArrayList<Integer> keep = new java.util.ArrayList<>();
        for (int i = 0; i < CHASSIS.length; i++) if (!hidden(i)) keep.add(i);
        Integer[] o = keep.toArray(new Integer[0]);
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
        {0, 1, 2, 11, 14, 26},
        {1, 2, 3, 12, 15, 18, 4},
        {2, 3, 25, 13, 17, 19, 27, 12},
        {25, 24, 16, 23, 19, 27, 3, 6},
        {8, 28, 20, 16, 23, 24, 13, 6},
        {8, 28, 10, 20, 23, 16, 17, 19},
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
        { new Part("V6 Original", 0, 15000, 0, 0.30f, 280), new Part("V8 Aspirado", 3500, 18500, 2, 0.33f, 380),
          new Part("V8 Turbo", 8000, 21500, 4, 0.36f, 470), new Part("V10", 14000, 24500, 6, 0.39f, 580),
          new Part("V12", 23000, 27500, 8, 0.42f, 720), new Part("V16", 38000, 31000, 10, 0.46f, 900) },
        { new Part("Molas Originais", 0, 0.25f, 0.2f), new Part("Esportiva", 2500, 0.50f, 0.5f),
          new Part("Coilover", 6500, 0.72f, 0.8f), new Part("Rally Pro", 13000, 0.92f, 1.0f) },
        { new Part("Slick", 0, 1.25f, 1.10f, 1.0f, 0.30f, 0.55f, 0.30f),
          new Part("Off-Road", 2500, 1.00f, 1.00f, 0.90f, 0.50f, 1.00f, 0.40f),
          new Part("Spike (Gelo)", 4000, 1.00f, 1.00f, 0.85f, 1.00f, 0.70f, 0.45f),
          new Part("Mud-Terrain", 4000, 0.95f, 1.00f, 0.80f, 0.50f, 1.15f, 0.40f),
          new Part("Mag-Grip", 15000, 1.30f, 1.15f, 1.00f, 0.60f, 0.75f, 0.50f) },
        { new Part("Discos Simples", 0, 26, 0.05f), new Part("Discos Ventilados", 2000, 34, 0.12f),
          new Part("Pinças Esportivas", 5500, 42, 0.20f), new Part("Módulo ABS", 11500, 52, 0.30f) },
        { new Part("Sem Aero", 0, 0.00f, 0.00f), new Part("Splitter Frontal", 2500, 0.25f, 0.10f),
          new Part("Asa Traseira", 6500, 0.50f, 0.25f), new Part("Difusor Completo", 13000, 0.80f, 0.45f) },
        { new Part("Chapa Leve", 0, 0, 0f, 0f, 1.00f), new Part("Composto", 3500, 30, 0.10f, 0.05f, 1.15f),
          new Part("Reativa", 9000, 50, 0.10f, 0.25f, 1.30f), new Part("Titânio", 19000, 90, 0.25f, 0.15f, 1.50f) },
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

    static final int W_M60 = 0, W_M60X2 = 1, W_VULCAN = 2, W_VULCANX2 = 3;   // metralhadoras (arma frontal)
    static boolean isDual(int w) { return w == W_M60X2 || w == W_VULCANX2; }
    static final int W_MISSILE = 0, W_MORTAR = 1, W_EMP = 2;
    static final int W_MINE = 0, W_OIL = 1, W_NAPALM = 2, W_FLAK = 3;
    static final int W_NITRO = 0, W_JETS = 1;

    static final Weapon[][] WEAPONS = {
        { new Weapon("M60 7,62 mm", 0, 30, 0.13f, 3.0f), new Weapon("M60 7,62 mm Dupla", 4500, 60, 0.13f, 3.0f),
          new Weapon("Vulcan .50 BMG", 9000, 40, 0.10f, 5.5f), new Weapon("Vulcan .50 BMG Dupla", 16000, 80, 0.10f, 5.5f) },
        { new Weapon("Mísseis Hellfire", 3000, 2, 0.9f, 40), new Weapon("Morteiro Cluster", 3500, 2, 1.1f, 34),
          new Weapon("Onda EMP", 5500, 2, 2.0f, 0) },
        { new Weapon("Minas de Proximidade", 2000, 2, 0.6f, 55), new Weapon("Mancha de Óleo", 2500, 2, 0.8f, 0),
          new Weapon("Napalm", 4000, 2, 0.8f, 14), new Weapon("Flak / Pulso de Escudo", 5000, 2, 1.0f, 20) },
        { new Weapon("Nitro Afterburner", 0, 3, 0.4f, 0), new Weapon("Jump Jets", 4000, 4, 0.8f, 0) },
    };

    static final String[][] WEAPON_DESC = {
        { "Metralhadora M60 de calibre 7,62 mm, uma só: cadência boa, dano baixo por tiro.",
          "Duas M60 de 7,62 mm: o dobro de projéteis por rajada e o dobro de munição.",
          "Vulcan calibre .50 BMG: cadência alta e projéteis pesados, muito mais dano que a M60.",
          "Duas Vulcan .50 BMG: o maior poder de fogo frontal, com o dobro de munição." },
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
    /** Bônus de munição por nível; nas metralhadoras duplas é o dobro (mesma progressão relativa). */
    static int wAmmoBonus(int cat, int w, int lvl) { return cat == PRIMARY && isDual(w) ? 20 * lvl : wAmmoBonus(cat, lvl); }
    static int ammoFor(int cat, int w, int lvl) { return WEAPONS[cat][w].ammo + wAmmoBonus(cat, w, lvl); }
    /** Preço para comprar/acrescentar uma arma. */
    static int weaponBuyPrice(int cat, int w) { return WEAPONS[cat][w].price; }
    /** Preço do upgrade para o nível toLvl (1..4). */
    static int weaponUpgradePrice(int cat, int w, int toLvl) {
        int base = 1200 + WEAPONS[cat][w].price / 6;
        return (base * toLvl * 3 / 2) / 100 * 100;
    }

    // ---------- Escolhas iniciais ----------
    static final int[] STARTER_CARS = {11, 14, 26, 18}; // hatch, sedã, locomotiva, SUV
    static final int[][] STARTER_WEAPONS = { {PRIMARY, W_M60},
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


    // ---------- Pesos (kg) ----------
    // O peso total do carro montado (chassi + peças + armas) define a dinâmica: aceleração ∝ 1/peso, e controle, freio e
    // velocidade final caem com potências menores do peso. As estatísticas de série de cada chassi valem com o equipamento
    // de referência (M60 + nitro, STOCK_KG); mais leve que isso o carro melhora, mais pesado piora.
    /** Peso acrescentado por peça, por categoria e nível (o nível 0 é a peça de série, já contada no chassi). */
    static final int[][] PART_KG = {
        {0, 30, 45, 70, 100, 140},   // motor: V6, V8, V8 turbo, V10, V12, V16
        {0, 5, 8, 12},               // suspensão
        {0, 12, 16, 18, 10},         // pneus: slick, off-road, spike, lama, mag-grip
        {0, 4, 8, 10},               // freios
        {0, 8, 18, 30},              // aerodinâmica
        {0, 60, 110, 80},            // blindagem: o titânio protege mais que o composto e pesa menos que a reativa
    };
    /** Peso de cada arma no nível 1 (montagem + munição de uma volta). Cada nível acima acrescenta 6% (mais munição e reforço). */
    static final int[][] WEAPON_KG = {
        {30, 60, 95, 190},   // M60, M60 dupla, Vulcan .50, Vulcan .50 dupla
        {55, 85, 60},        // lança-mísseis, morteiro, EMP
        {45, 40, 55, 65},    // minas, óleo, napalm, flak
        {25, 70},            // nitro, jump jets
    };
    static final int STOCK_KG = 30 + 25;   // M60 + nitro: o equipamento com que as estatísticas de série foram medidas
    static final float TURN_EXP = 0.6f, BRAKE_EXP = 0.5f, SPEED_EXP = 0.12f;

    static int weaponKg(int cat, int w, int lvl) { return w < 0 ? 0 : Math.round(WEAPON_KG[cat][w] * (1f + 0.06f * lvl)); }

    /** Peso total (kg) do carro montado. */
    static int loadoutKg(Loadout l) {
        int kg = Math.round(CHASSIS[l.chassis].mass);
        for (int cat = 0; cat < PARTS.length; cat++) kg += PART_KG[cat][Math.max(0, Math.min(PART_KG[cat].length - 1, l.part[cat]))];
        for (int slot = 0; slot < 4; slot++) kg += weaponKg(slot, l.weapon[slot], l.wlvl[slot]);
        return kg;
    }

    /** Fatores de dinâmica de um carro de peso kg em relação ao seu peso de referência (chassi + STOCK_KG): {aceleração, controle, freio, velocidade}. */
    static float[] dynamics(float refKg, float kg) {
        float q = refKg / Math.max(1f, kg);
        return new float[]{q, (float) Math.pow(q, TURN_EXP), (float) Math.pow(q, BRAKE_EXP), (float) Math.pow(q, SPEED_EXP)};
    }


    /** Custo total de um carro montado do zero (chassi + peças + pneu + armas + níveis): usado no modo orçamento. */
    static int loadoutCost(Loadout l) {
        int sum = CHASSIS[l.chassis].price;
        for (int cat : new int[]{ENGINE, SUSP, BRAKES, AERO, ARMOR}) for (int i = 1; i <= l.part[cat]; i++) sum += PARTS[cat][i].price;
        sum += PARTS[TIRES][l.part[TIRES]].price;
        for (int slot = 0; slot < 4; slot++) {
            int w = l.weapon[slot];
            if (w < 0) continue;
            sum += weaponBuyPrice(slot, w);
            for (int k = 1; k <= l.wlvl[slot]; k++) sum += weaponUpgradePrice(slot, w, k);
        }
        return sum;
    }

    /** Carro básico do modo orçamento (grátis). */
    static Loadout budgetBase() {
        Loadout l = new Loadout();
        l.chassis = 0; l.weapon[0] = W_M60; l.weapon[1] = l.weapon[2] = -1; l.weapon[3] = W_NITRO;
        return l;
    }
}
