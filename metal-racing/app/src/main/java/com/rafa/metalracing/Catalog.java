package com.rafa.metalracing;

/** Todos os dados estáticos: chassis, peças, armas e planetas. Java puro (sem android.*). */
final class Catalog {
    private Catalog() {}

    // ---------- Pontos ----------
    // Cada veículo tem 5 características de 0 a 100 e exatamente 200 pontos de fábrica divididos entre elas. As peças da oficina somam
    // pontos (até 100 em cada uma) e a física do carro sai desses números, então o que a tela mostra é o que o carro faz na pista.
    static final int VEL = 0, ACE = 1, CTR = 2, BLI = 3, TER = 4, BASE_PTS = 200;
    static final String[] STAT = {"Velocidade", "Aceleração", "Controle", "Blindagem", "Terreno"};
    /** Velocidade final (m/s), aceleração (m/s²), giro (rad/s), vida e resistência ao terreno (0..1) para p pontos. */
    static float velOf(float p) { return 34f + 30f * (float) Math.pow(p / 100f, 1.6); }
    static float aceOf(float p) { return 5f + .15f * p; }
    static float ctrOf(float p) { return 1f + 1.9f * (float) Math.pow(p / 100f, .55); }
    static float bliOf(float p) { return 85f + 1.6f * p; }
    static float terOf(float p) { return .0095f * p; }

    // ---------- Chassis ----------
    static final class Chassis {
        final String name, kind;
        final int hp, price, unlock, color;
        final float mass, baseSpeed, turn, surfRes;
        final boolean hover;
        /** Pontos de fábrica: velocidade, aceleração, controle, blindagem e terreno (somam 200). */
        final int[] pts;
        /** Carroceria (SH_*). */
        final int shape;
        /** Opcionais visuais (FX_*). */
        final int fx;
        Chassis(String name, String kind, int v, int a, int c, int b, int t, float mass, int price, int unlock, int color, boolean hover, int shape, int fx) {
            this.name = name; this.kind = kind; pts = new int[]{v, a, c, b, t}; this.mass = mass; this.price = price;
            this.unlock = unlock; this.color = color; this.hover = hover; this.shape = shape; this.fx = fx;
            hp = Math.round(bliOf(b)); baseSpeed = velOf(v); turn = ctrOf(c); surfRes = terOf(t);
        }
    }

    /** Pontos do carro montado: os de fábrica mais os das peças, de 1 a 100 em cada característica. */
    static int[] points(Loadout l) {
        int[] o = CHASSIS[l.chassis].pts.clone();
        for (int cat = 0; cat < PARTS.length; cat++) { int[] q = PART_PTS[cat][Math.max(0, Math.min(PART_PTS[cat].length - 1, l.part[cat]))]; for (int i = 0; i < 5; i++) o[i] += q[i]; }
        for (int i = 0; i < 5; i++) o[i] = Math.max(1, Math.min(100, o[i]));
        return o;
    }

    static final int SH_CLASSIC = 0, SH_HATCH = 1, SH_SEDAN = 2, SH_PICKUP = 3, SH_SUV = 4,
            SH_BUGGY = 5, SH_MUSCLE = 6, SH_WEDGE = 7, SH_TRUCK = 8, SH_HALFTRACK = 9, SH_HOVER = 10, SH_JET = 11, SH_TRACTOR = 12, SH_MAVERICK = 13, SH_OPALA = 14, SH_TRIKE = 15, SH_DRILL = 16, SH_LOCO = 17, SH_APC = 18, SH_TATRA = 19, SH_GANGSTER = 20, SH_CHRONOS = 21;
    static final int FX_BULLBAR = 1, FX_RACK = 2, FX_PLATES = 4, FX_LIFT = 8, FX_SPARE = 16, FX_LIGHTBAR = 32,
            FX_SPOILER = 64, FX_STRIPES = 128, FX_SNORKEL = 256, FX_TOOLBOX = 512, FX_SIREN = 1024, FX_BIGTIRE = 2048;

    // nome, tipo, velocidade, aceleração, controle, blindagem, terreno, peso (kg), preço, planeta em que aparece (0 a 5), cor, flutua, carroceria, opcionais
    static final Chassis[] CHASSIS = {
        new Chassis("Scrapper", "Leve", 28, 62, 62, 22, 26, 1000, 2000, 0, 0xFFB0B7C3, false, SH_BUGGY, FX_PLATES),
        new Chassis("Dirt Devil", "Buggy", 34, 52, 58, 18, 38, 1100, 9500, 1, 0xFFE8A33D, false, SH_BUGGY, FX_LIFT | FX_LIGHTBAR),
        new Chassis("Marauder", "Muscle", 46, 54, 40, 44, 16, 1500, 11000, 0, 0xFFD64545, false, SH_MUSCLE, FX_STRIPES),
        new Chassis("Vulcan Interceptor", "Aero", 60, 52, 52, 24, 12, 1100, 15000, 1, 0xFFFF7A2F, false, SH_WEDGE, FX_SPOILER),
        new Chassis("Brutus 6x6", "Pesado", 22, 18, 28, 88, 44, 2300, 28000, 3, 0xFF6C7A4E, false, SH_TRUCK, FX_PLATES | FX_BULLBAR),
        new Chassis("Frostbite", "Rally AWD", 40, 48, 54, 24, 34, 1250, 18000, 2, 0xFF4FC3F7, false, SH_HATCH, FX_SPOILER | FX_LIGHTBAR | FX_RACK | FX_LIFT),
        new Chassis("Avalanche", "Half-Track", 18, 24, 32, 74, 52, 2100, 24000, 2, 0xFFCFD8DC, false, SH_HALFTRACK, FX_PLATES),
        new Chassis("Swamp Rat", "Monster Buggy", 30, 34, 44, 36, 56, 1700, 22500, 3, 0xFF8BC34A, false, SH_BUGGY, FX_BIGTIRE | FX_LIGHTBAR | FX_SNORKEL),
        new Chassis("Dune Wraith", "Aero Racer", 66, 56, 50, 14, 14, 1050, 31000, 4, 0xFFFFD54F, false, SH_WEDGE, FX_SPOILER | FX_STRIPES),
        new Chassis("Sandcrawler", "Gunship", 26, 16, 24, 88, 46, 2400, 34000, 4, 0xFFBF8F4E, false, SH_TRUCK, FX_RACK | FX_LIGHTBAR | FX_BULLBAR),
        new Chassis("Havoc X-1", "Hover", 58, 34, 34, 12, 62, 1300, 55000, 5, 0xFFB388FF, true, SH_HOVER, FX_STRIPES),
        // ---- Hatchbacks (11-13): leves e ágeis
        new Chassis("Pocket Rocket", "Hatch", 34, 72, 74, 12, 8, 950, 2500, 0, 0xFFFF5252, false, SH_HATCH, 0),
        new Chassis("Street GTI", "Hot Hatch", 44, 64, 66, 16, 10, 1050, 8000, 0, 0xFF2979FF, false, SH_HATCH, FX_SPOILER | FX_STRIPES),
        new Chassis("Turbo Hornet", "Hatch Rally AWD", 44, 56, 56, 14, 30, 1150, 16500, 2, 0xFFFFEB3B, false, SH_HATCH, FX_SPOILER | FX_LIGHTBAR | FX_STRIPES),
        // ---- Sedãs e cupês (14-17)
        new Chassis("Road Sentinel", "Sedã", 38, 46, 54, 40, 22, 1350, 4500, 0, 0xFF90A4AE, false, SH_SEDAN, 0),
        new Chassis("Highway Patrol", "Sedã Interceptor", 50, 46, 48, 40, 16, 1450, 12500, 1, 0xFF263238, false, SH_SEDAN, FX_SIREN | FX_BULLBAR),
        new Chassis("Maverick", "Cupê V8", 58, 52, 40, 36, 14, 1600, 38000, 5, 0xFFE8A317, false, SH_MAVERICK, FX_STRIPES),
        new Chassis("Opala", "Cupê 2 portas", 46, 42, 34, 60, 18, 1900, 21000, 2, 0xFF1F3F7A, false, SH_OPALA, FX_STRIPES),
        // ---- caça, caminhão e SUV (18-20)
        new Chassis("Jet F-14", "Caça sem asas", 100, 44, 5, 32, 19, 1650, 32000, 3, 0xFF8FA3B5, false, SH_JET, 0),
        new Chassis("Jacaré", "Cavalo de capô 6x4", 64, 16, 42, 52, 26, 3000, 42000, 5, 0xFFE8501C, false, SH_TRACTOR, 0),
        new Chassis("Sahara Hunter", "SUV Off-road", 30, 32, 40, 46, 52, 1800, 29000, 4, 0xFFFFA726, false, SH_SUV, FX_LIFT | FX_BIGTIRE | FX_RACK | FX_SPARE | FX_SNORKEL | FX_LIGHTBAR),
        // ---- Picapes (21-23)
        new Chassis("Rustbucket", "Picape", 30, 42, 42, 46, 40, 1500, 8500, 1, 0xFFA1887F, false, SH_PICKUP, FX_TOOLBOX),
        new Chassis("Hauler 4x4", "Picape 4x4", 26, 32, 36, 58, 48, 1900, 21000, 3, 0xFFEF6C00, false, SH_PICKUP, FX_LIFT | FX_BULLBAR | FX_LIGHTBAR),
        new Chassis("Thunder Titan", "Picape Monster", 24, 26, 30, 66, 54, 2300, 27500, 1, 0xFFD50000, false, SH_PICKUP, FX_LIFT | FX_BIGTIRE | FX_BULLBAR | FX_LIGHTBAR | FX_STRIPES),
        // ---- triciclo, perfuratriz, locomotiva e blindados (24-28)
        new Chassis("Ratrod Trike", "Triciclo", 42, 54, 52, 20, 32, 1250, 24000, 3, 0xFF7A4A2E, false, SH_TRIKE, 0),
        new Chassis("Penetrator", "Perfuratriz", 32, 34, 42, 48, 44, 1500, 36000, 5, 0xFFE65100, false, SH_DRILL, FX_PLATES | FX_LIGHTBAR | FX_LIFT),
        new Chassis("Steam Baron", "Locomotiva a vapor", 36, 20, 24, 78, 42, 1900, 26000, 2, 0xFF1F3FBF, false, SH_LOCO, 0),
        new Chassis("Guarani 6x6", "Blindado 6x6", 22, 24, 30, 70, 54, 2200, 34000, 4, 0xFF5E6B3B, false, SH_APC, FX_PLATES),
        new Chassis("Tatra 8x8", "Militar 8x8", 26, 16, 26, 82, 50, 2400, 45000, 6, 0xFF6E7A3E, false, SH_TATRA, FX_RACK | FX_LIGHTBAR),
        // ---- sedã dos anos 30 (29): preto, pneus de faixa branca
        new Chassis("Bootlegger", "Sedã anos 30", 46, 38, 34, 58, 24, 1750, 14000, 1, 0xFF121214, false, SH_GANGSTER, 0),
        new Chassis("Chronos", "Máquina do tempo", 66, 56, 46, 20, 12, 1230, 24000, 2, 0xFF868C94, false, SH_CHRONOS, 0),
    };
    /** Veículo-prêmio de cada planeta: ninguém o compra, ele é entregue a quem termina a Divisão A daquele planeta. */
    static final int[] PRIZE_CAR = {23, 26, 18, 27, 25, 28};   // Thunder Titan, Steam Baron, Jet F-14, Guarani, Penetrator, Tatra
    /** Planeta (0 a 5) que dá este veículo como prêmio, ou -1 se ele é vendido na concessionária. */
    static int prizeOf(int chassis) { for (int i = 0; i < PRIZE_CAR.length; i++) if (PRIZE_CAR[i] == chassis) return i; return -1; }

    /** Ordem de exibição na loja: planeta a planeta, os veículos à venda por preço e, por último, o prêmio dele. */
    static final int[] ORDER = buildOrder();
    private static int[] buildOrder() {
        Integer[] o = new Integer[CHASSIS.length]; for (int i = 0; i < o.length; i++) o[i] = i;
        java.util.Arrays.sort(o, (a, b) -> Integer.compare(rank(a), rank(b)));
        int[] r = new int[o.length];
        for (int i = 0; i < r.length; i++) r[i] = o[i];
        return r;
    }

    private static int rank(int c) { int p = prizeOf(c); return p >= 0 ? p * 1000000 + 999999 : CHASSIS[c].unlock * 1000000 + CHASSIS[c].price; }

    /** Veículos dos rivais em cada planeta: só o que já apareceu até ele (o prêmio de um planeta só corre a partir do seguinte). */
    static final int[][] BOT_POOL = {
        {0, 2, 11, 12, 14},
        {1, 12, 21, 3, 23, 2, 15},
        {5, 3, 13, 17, 23, 6, 15, 26},
        {7, 24, 26, 4, 18, 17, 22, 5},
        {13, 8, 9, 24, 18, 27, 4, 20},
        {10, 9, 19, 25, 27, 16, 18, 8},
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
        { new Part("V6 Original", 0, 15000, 0, 0.30f, 280), new Part("V8 Aspirado", 4000, 18500, 2, 0.33f, 380),
          new Part("V8 Turbo", 10500, 21500, 4, 0.36f, 470), new Part("V10", 19500, 24500, 6, 0.39f, 580),
          new Part("V12", 34000, 27500, 8, 0.42f, 720), new Part("V16", 58000, 31000, 10, 0.46f, 900) },
        { new Part("Molas Originais", 0, 0.25f, 0.2f), new Part("Esportiva", 3000, 0.50f, 0.5f),
          new Part("Coilover", 9000, 0.72f, 0.8f), new Part("Rally Pro", 19000, 0.92f, 1.0f) },
        { new Part("Slick", 0, 1.25f, 1.10f, 1.0f, 0.30f, 0.55f, 0.30f),
          new Part("Off-Road", 3000, 1.00f, 1.00f, 0.90f, 0.50f, 1.00f, 0.40f),
          new Part("Spike (Gelo)", 5000, 1.00f, 1.00f, 0.85f, 1.00f, 0.70f, 0.45f),
          new Part("Mud-Terrain", 5000, 0.95f, 1.00f, 0.80f, 0.50f, 1.15f, 0.40f),
          new Part("Mag-Grip", 21500, 1.30f, 1.15f, 1.00f, 0.60f, 0.75f, 0.50f) },
        { new Part("Discos Simples", 0, 26, 0.05f), new Part("Discos Ventilados", 2500, 34, 0.12f),
          new Part("Pinças Esportivas", 7500, 42, 0.20f), new Part("Módulo ABS", 16500, 52, 0.30f) },
        { new Part("Sem Aero", 0, 0.00f, 0.00f), new Part("Splitter Frontal", 3000, 0.25f, 0.10f),
          new Part("Asa Traseira", 9000, 0.50f, 0.25f), new Part("Difusor Completo", 19000, 0.80f, 0.45f) },
        { new Part("Chapa Leve", 0, 0, 0f, 0f, 1.00f), new Part("Composto", 4000, 30, 0.10f, 0.05f, 1.15f),
          new Part("Reativa", 13000, 50, 0.10f, 0.25f, 1.30f), new Part("Titânio", 28500, 90, 0.25f, 0.15f, 1.50f) },
    };

    /** O que muda em cada peça, para o painel da bancada. */
    static final String[][] PART_DESC = {
        {"O motor que veio com o veículo.", "Oito cilindros e carburador: mais fôlego em todas as marchas.", "Dois turbos empurram mais ar para dentro dos cilindros.", "Dez cilindros com coletor de alumínio, gira mais alto.", "Doze cornetas de admissão, uma por cilindro.", "Dezesseis cilindros e dois compressores no alto."},
        {"Molas de fábrica, macias e gastas.", "Molas mais curtas e amortecedores a gás.", "Mola e amortecedor em uma peça só, com regulagem.", "Dois amortecedores por roda, com reservatório separado."},
        {"Os pneus do veículo, melhores no asfalto seco.", "Blocos altos para terra e cascalho.", "Pregos de aço que agarram no gelo.", "Garras fundas que jogam a lama para fora.", "Anéis magnéticos que prendem o pneu à pista."},
        {"Disco liso e pinça de um pistão.", "Disco duplo, com dutos de ar no meio.", "Disco furado e pinça vermelha de quatro pistões.", "Um sensor em cada roda: freia forte sem travar."},
        {"Só a lataria, sem apoio do vento.", "Lâmina na frente, que segura o nariz no chão.", "Asa que empurra a traseira para baixo.", "Difusor, saias e aletas: o conjunto completo."},
        {"Só a chapa do veículo.", "Placas de fibra aparafusadas na lataria.", "Blocos que explodem para fora e desviam o tiro.", "Placas de titânio em volta do veículo inteiro."},
    };

    /** Pontos que cada peça soma: {velocidade, aceleração, controle, blindagem, terreno}. */
    static final int[][][] PART_PTS = {
        {{0, 0, 0, 0, 0}, {5, 8, 0, 0, 0}, {10, 16, 0, 0, 0}, {15, 24, 0, 0, 0}, {20, 32, 0, 0, 0}, {25, 40, 0, 0, 0}},
        {{0, 0, 0, 0, 0}, {0, 0, 4, 0, 1}, {0, 0, 8, 0, 3}, {0, 0, 12, 0, 6}},
        {{0, 0, 0, 0, 0}, {0, 0, -4, 0, 14}, {0, 0, -4, 0, 16}, {0, 0, -6, 0, 22}, {0, 4, 8, 0, 6}},
        {{0, 0, 0, 0, 0}, {0, 0, 2, 0, 0}, {0, 0, 4, 0, 0}, {0, 0, 6, 0, 0}},
        {{0, 0, 0, 0, 0}, {-1, 0, 3, 0, 0}, {-2, 0, 6, 0, 0}, {-4, 0, 10, 0, 0}},
        {{0, 0, 0, 0, 0}, {0, 0, 0, 12, 0}, {0, 0, 0, 20, 0}, {0, 0, 0, 34, 0}},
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
    /** Preço do upgrade para o nível toLvl (1..4): cada etapa sobe mais que a anterior (1,5 / 3,5 / 6 / 9 vezes a base). */
    static int weaponUpgradePrice(int cat, int w, int toLvl) {
        int base = 1200 + WEAPONS[cat][w].price / 6;
        return (base * toLvl * (toLvl + 5) / 4) / 100 * 100;
    }

    // ---------- Escolhas iniciais ----------
    static final int[] STARTER_CARS = {0, 11, 14, 2, 12}; // Scrapper, Pocket Rocket, Road Sentinel, Marauder, Street GTI
    static final int COVER_CAR = 2;   // carro mostrado na abertura a quem ainda não escolheu o seu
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
    /** Traçado (0 a 8) de cada corrida do planeta: a Divisão B usa os quatro primeiros e a A os cinco seguintes, sem repetir nenhum. */
    static int trackOf(int div, int race) { return div == 0 ? race : racesIn(0) + race; }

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
        int sum = l.chassis == 0 ? 0 : CHASSIS[l.chassis].price;   // o Scrapper é o carro básico, de graça no modo orçamento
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
