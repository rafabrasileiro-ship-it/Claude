package com.rafa.metalracing;

import java.util.Random;

/**
 * Pista 2.5D: circuito fechado de retas e curvas (arcos de até 90°, reamostrado) + zonas de superfície e altura Z.
 * Equivale ao "grid de tiles + spline" do original: cada amostra tem um tipo de piso e uma altura.
 */
final class Track {
    static final int ASPH = 0, ICE = 1, MUD = 2, OIL = 3, ACID = 4, LAVA = 5, BOOST = 6, RAMP = 7, GAP = 8, MAG = 9, HILL = 10;

    static final float SPACING = 3f;
    static final float RAMP_H = 6.0f;

    final int n;
    final float halfW;
    final float[] px, py, tx, ty, nx, ny, curv;
    /** Curvas de 180°: amostra de entrada, de saída e sentido (+1 esquerda, -1 direita). */
    final int[] hpStart, hpEnd, hpDir;
    /**
     * Looping (pista de teste): círculo vertical de raio LOOP_R com a largura da pista. A fita é uma hélice: ao completar a volta ela
     * termina LOOP_SHIFT (= uma largura de pista) ao lado da entrada, e a reta de saída segue paralela à de entrada, como se a reta
     * continuasse sem o looping. loopIdx = amostra do pé do looping (fim da reta de entrada); loopExit = onde o carro reaparece se cair;
     * loopDir = lado da saída (+1 esquerda, -1 direita).
     */
    static final float LOOP_R = 8f, LOOP_SHIFT = 24f;
    final int loopIdx, loopExit, loopDir;      // loopIdx -1 = sem looping

    /** Deslocamento lateral (sem o sinal de loopDir) do centro da fita no ângulo th do círculo: 0 na entrada, LOOP_SHIFT na saída, suave nas pontas. */
    static float loopLat(float th) {
        float u = Math.max(0f, Math.min(1f, th / (2f * (float) Math.PI)));
        return LOOP_SHIFT * u * u * (3f - 2f * u);
    }

    /** Derivada de loopLat em relação a th. */
    static float loopLatD(float th) {
        float u = Math.max(0f, Math.min(1f, th / (2f * (float) Math.PI)));
        return LOOP_SHIFT * 6f * u * (1f - u) / (2f * (float) Math.PI);
    }

    /** Velocidade mínima de entrada (m/s) para o contato não se perder no topo: v² = g·(5R + ℓ'²/R), com ℓ' máximo no topo da hélice. */
    static float loopVmin(float g) {
        float lmax = loopLatD((float) Math.PI);
        return (float) Math.sqrt(g * (5f * LOOP_R + lmax * lmax / LOOP_R));
    }
    /**
     * Parafuso: a pista sobe, gira em torno do eixo da reta como a rosca de um parafuso e devolve o carro à mesma reta. A forma (Fita) segue a
     * força que o carro sente, num passo longo: ele vai apertado contra o piso até a saída. screwIdx = pé de entrada (-1 = não há).
     */
    static Fita screw(int turns) { return turns == 1 ? Fitas.UMA : Fitas.DUAS; }
    /** O parafuso dá 1 ou 2 voltas (screwTurns), alternando de pista em pista. */
    int screwIdx = -1, screwDir = 1, screwExit = -1, screwTurns = 2;
    /** Metros percorridos sobre a fita e metros vencidos na reta. */
    static float screwLen(int turns) { return screw(turns).len; }
    /** Espera extra para quem cai do parafuso em (x, y) e renasce na saída: o tempo de percorrer o que faltava, a um ritmo de corrida. */
    float screwPenalty(float x, float y) {
        float done = (x - px[screwIdx]) * tx[screwIdx] + (y - py[screwIdx]) * ty[screwIdx];
        return Math.max(.5f, Math.min(3.5f, (screwAdv(screwTurns) - done) / 55f));
    }
    static float screwAdv(int turns) { return screw(turns).adv; }
    /** Quadro da fita em s, no referencial da reta: out = {ponto, frente, teto} em (reta, esquerda, cima) e, se couber, a lateral. */
    static void screwFrame(float s, float u, int dir, int turns, float[] out) { screw(turns).at(s, u, dir, out); }
    /** Fitas desta pista: 0 = parafuso, 1 e 2 = transições A e B da pista de dois níveis. Quadro no mundo em s, com deslocamento lateral u: {ponto, frente, teto, lateral}. */
    void ride(int which, float s, float u, float[] o) {
        if (which > 0) { tlFrame(which == 2, s, u, o); return; }
        screw(screwTurns).at(s, u, screwDir, o); int i = screwIdx; float X = tx[i], Y = ty[i], P = nx[i], Q = ny[i];
        for (int k = 0; k < 12; k += 3) { float a = o[k], b = o[k + 1]; o[k] = X * a + P * b; o[k + 1] = Y * a + Q * b; } o[0] += px[i]; o[1] += py[i];
    }
    /** Meia-largura da fita em s. */
    float rideHalf(int which, float s) { return which > 0 ? halfW : screw(screwTurns).half(s); }
    /** Parte da subida que o motor não repõe: o carro perde um pouco de velocidade ao subir e a recupera na descida. */
    static final float SCREW_CLIMB = .5f;
    /** Velocidade mínima de entrada (m/s) para o carro não se soltar em nenhum ponto. */
    static float screwVmin(float g, int turns) { return screw(turns).vmin(g, SCREW_CLIMB) * 1.03f; }

    final int kind; final boolean globe;
    /** Eixo da pista-tubo (kind 5), ou null. */
    final Tubo tubo;
    /** Pista DRIFT (kind 4): só nela vale a física de derrapagem. */
    final boolean drift;
    /** Curva inclinada de 180° (pista de teste): inclinação 0..1 por amostra e lado (+1 curva à esquerda); lado de fora mais alto. */
    static final float BANK_H = 10f;
    final float[] bank; final int bankSgn;
    final boolean[] reserved;         // trechos ocupados pelo looping, pela curva inclinada e pelo morro
    private boolean[] startArea;      // grade de largada e arrancada (também em reserved)
    final byte[] zone;
    final boolean[] open;
    final float[] rampZ;
    /** Pista de dois níveis: trecho de cada amostra (TL_U..TL_SB) e posição q (m) dela ao longo da transição ou da reta. */
    final byte[] sec; final float[] tq;
    /** Amostra de entrada e de saída de cada transição (0 = A: cima → baixo; 1 = B: baixo → cima); -1 fora da pista de dois níveis. */
    final int[] tlEntry = {-1, -1}, tlExit = {-1, -1};
    private boolean[] tlNear;   // amostras das transições e uma margem de 7 de cada lado (não são "chão seguro" para renascer)
    final float length;
    final int planet, race;
    // pickups: tipo (0 grana, 1 chave, 2 munição), amostra, deslocamento lateral
    final int[] pkType, pkIdx;
    final float[] pkOff;

    /**
     * Pontos de passagem da contagem de voltas: largada, 1/4, meio e 3/4 do circuito, sempre fora do looping, do parafuso e dos vãos.
     * null = pista sem essa conferência (dois níveis, globo e tubo).
     */
    int[] gates;

    static final class Proj { int idx; float idxF, d; }

    Track(int planet, int race) { this(planet, race, false); }

    /** Mistura determinística (igual nos dois pares do multiplayer): ambos, só looping, só curva inclinada ou nenhum. */
    static int featuresFor(int planet, int race) {
        switch ((planet * 2 + race * 3 + (planet >= 3 ? 1 : 0)) % 5) { case 0: return 3; case 1: return 1; case 2: return 2; case 3: return 3; default: return 0; }
    }

    int bankStart = -1;

    /** Há trechos muito acima do chão, e a altura z vale por si (dois níveis e tubo). */
    boolean tall() { return kind == 3 || kind == 5; }

    Track(int planet, int race, boolean withLoop) { this(planet, race, withLoop ? 1 : 0); }

    /** kind: 0 = pista normal; 1 = pista de teste (looping, curva inclinada, morro); 2 = Globo da Morte; 3 = dois níveis; 4 = DRIFT; 5 = tubo com mergulho de 40 m. */
    Track(int planet, int race, int kind) {
        this.planet = planet; this.race = race; this.kind = kind; this.globe = kind == 2; this.drift = kind == 4;
        int feat = kind == 1 ? 3 : kind == 0 ? featuresFor(planet, race) : 0;   // 1 = looping, 2 = curva inclinada
        boolean withLoop = (feat & 1) != 0;
        this.halfW = 12f;
        float[][] pts = null;
        int jogL = -1, jogDir = 1;
        float[] lv3 = null, sec3 = null, q3 = null;
        final boolean screw = kind == 1 || (kind == 0 && race % 3 == 0);   // pista de teste e corridas 1, 4 e 7 têm parafuso
        if (screw) screwTurns = 1 + (planet * 3 + race) % 2;               // 1 e 2 voltas alternadas entre os circuitos
        float[][] spare = null; int spL = -1, spDir = 1, spFit = -2;       // melhor traçado até aqui
        final int goal = !screw ? 0 : new int[]{1, 2, 0, 1, 3, 2}[planet] + (kind == 1 ? 1 : 0);   // lugares para os saltos do planeta (e para o morro da pista de teste)
        if (kind == 4) { pts = startOnStraight(resample(driftLoop())); }
        if (kind == 5) { tubo = new Tubo(0f, 0f, (float) (-Math.PI / 4), 1); pts = tubo.samples(SPACING); } else tubo = null;
        if (kind == 3) { float[][] t3 = twoLevel(); pts = new float[][]{t3[0], t3[1]}; lv3 = t3[2]; sec3 = t3[3]; q3 = t3[4]; }
        if (withLoop) {   // pista de teste: reta longa de largada, com o looping no fim dela e a reta de saída deslocada uma largura de pista
            int[] info = new int[1];
            for (int attempt = 0; attempt < 4000 && pts == null; attempt++) {
                if (spare != null && attempt >= (spFit >= goal - 1 ? 500 : spFit >= 0 ? 1000 : 2200)) break;
                float[][] c = controlLoop(new Random(planet * 7919L + race * 104729L + attempt * 31L), race, attempt < 3600 ? 1 : 0, screw && attempt >= 20 ? screwSide(attempt) : 0f);
                float[][] q = c == null ? null : resample(c);
                int tier = attempt < 800 ? 0 : attempt < 1600 ? 1 : 2;   // se a pista não comporta, aceita reta de saída e de aceleração mais curtas
                if (!validate(q, 82 - 5 * tier)) continue;
                q = startOnStraight(q);
                for (int k = 0; k < 2 && pts == null; k++) {
                    int dir = ((planet + race) % 2 == 0) == (k == 0) ? 1 : -1;   // alterna o lado da saída entre as pistas
                    float[][] j = loopJog(q, dir, info, 20 - 3 * tier, 34 - 2 * tier);
                    if (j == null) continue; int f = !screw ? 0 : fit(j, info[0], (feat & 2) != 0, goal);
                    if (f >= goal) { pts = j; jogDir = dir; jogL = info[0]; } else if (f > spFit) { spFit = f; spare = j; spDir = dir; spL = info[0]; }
                }
            }
            if (pts == null && spare != null) { pts = spare; jogDir = spDir; jogL = spL; }
        }
        if (pts == null) {   // pista comum (ou, no pior caso, a pista de teste sem looping)
            for (int attempt = 0; attempt < 240; attempt++) {
                int hp = attempt < 120 ? 1 + (race >= 2 ? 1 : 0) : attempt < 200 ? 1 : (feat & 2) != 0 ? 1 : 0;   // sem 180° só como último recurso
                float[][] c = controlLoop(new Random(planet * 7919L + race * 104729L + attempt * 31L), race, hp, 0f);
                pts = c == null ? null : resample(c);
                if (validate(pts, 40)) break;
            }
            pts = startOnStraight(pts);
            if (screw) {   // sem reta para o parafuso ou para os saltos: procura outro traçado, com um lado longo
                spFit = fit(pts, -1, (feat & 2) != 0, goal);
                for (int attempt = 0; attempt < (spFit >= goal - 1 ? 400 : spFit >= 0 ? 900 : 2200) && spFit < goal; attempt++) {
                    float[][] c = controlLoop(new Random(planet * 7919L + race * 104729L + attempt * 31L + 17L), race, 1, screwSide(attempt)), q = c == null ? null : resample(c);
                    if (!validate(q, 40)) continue; q = startOnStraight(q); int f = fit(q, -1, (feat & 2) != 0, goal); if (f > spFit) { spFit = f; pts = q; }
                }
            }
        }
        n = pts[0].length;
        px = pts[0]; py = pts[1];
        tx = new float[n]; ty = new float[n]; nx = new float[n]; ny = new float[n]; curv = new float[n];
        for (int i = 0; i < n; i++) {
            int a = (i + n - 1) % n, b = (i + 1) % n;
            float dx = px[b] - px[a], dy = py[b] - py[a];
            float l = (float) Math.hypot(dx, dy);
            tx[i] = dx / l; ty[i] = dy / l; nx[i] = -ty[i]; ny[i] = tx[i];
        }
        if (kind == 3) {   // sem curvas: todas as amostras seguem o eixo x (sentido +x em cima, -x embaixo; nas transições, o do trecho)
            for (int i = 0; i < n; i++) { tx[i] = tlDir((int) sec3[i], q3[i]); ty[i] = 0f; nx[i] = 0f; ny[i] = tx[i]; }
        }
        if (jogL >= 0) {   // o desvio lateral do looping (de L para L+1) não é curva: as duas amostras seguem a direção da reta
            for (int q = jogL; q <= jogL + 1; q++) { tx[q] = tx[jogL - 1]; ty[q] = ty[jogL - 1]; nx[q] = nx[jogL - 1]; ny[q] = ny[jogL - 1]; }
        }
        bend(tx, ty, curv);
        length = n * SPACING;
        java.util.ArrayList<int[]> hp = hairpins(tx, ty, curv);
        hpStart = new int[hp.size()]; hpEnd = new int[hp.size()]; hpDir = new int[hp.size()];
        for (int i = 0; i < hp.size(); i++) { hpStart[i] = hp.get(i)[0]; hpEnd[i] = hp.get(i)[1]; hpDir[i] = hp.get(i)[2]; }
        sec = new byte[n]; tq = new float[n];
        if (kind == 3) for (int i = 0; i < n; i++) { sec[i] = (byte) sec3[i]; tq[i] = q3[i]; }
        zone = new byte[n]; open = new boolean[n]; rampZ = new float[n];
        int li = jogL, le = jogL >= 0 ? jogL + 8 : -1;
        loopIdx = li; loopExit = le; loopDir = jogDir;
        reserved = new boolean[n]; bank = new float[n];
        startArea = new boolean[n];
        for (int k = -START_BACK; k <= START_FWD; k++) { reserved[wrap(k)] = true; startArea[wrap(k)] = true; }   // área de largada: sem rampa, vão, trecho aberto, superfície especial, parafuso ou looping
        if (li >= 0) for (int k = li - 12; k <= le + 14; k++) reserved[wrap(k)] = true;
        int bs = 0;
        if ((feat & 2) != 0) for (int h = 0; h < hpStart.length && bs == 0; h++) {
            int a = hpStart[h] - 9, b = hpEnd[h] + 9;
            boolean free = true;
            for (int k = a; k <= b; k++) if (reserved[wrap(k)]) { free = false; break; }
            if (!free) continue;
            for (int k = a; k <= b; k++) {
                bank[wrap(k)] = Math.min(1f, Math.min((k - a) / 9f, (b - k) / 9f));
                reserved[wrap(k)] = true;
            }
            bs = hpDir[h]; bankStart = a;
        }
        bankSgn = bs;
        bankK = bankKappa();
        if (kind == 3) {
            tlNear = new boolean[n];
            for (int i = 0; i < n; i++) {
                boolean tr = sec[i] != TL_U && sec[i] != TL_D;
                zone[i] = (byte) (tr ? GAP : HILL); rampZ[i] = lv3[i];   // nas transições não há chão: só a fita (desenhada e percorrida à parte)
                if (tr) for (int k = -7; k <= 7; k++) { tlNear[wrap(i + k)] = true; reserved[wrap(i + k)] = true; }
            }
            for (int i = 0; i < n; i++) {
                boolean a = sec[i] == TL_U || sec[i] == TL_D, b = sec[(i + 1) % n] == TL_U || sec[(i + 1) % n] == TL_D;
                if (a && !b) tlEntry[sec[i] == TL_U ? 0 : 1] = i;
                if (!a && b) tlExit[sec[(i + 1) % n] == TL_D ? 0 : 1] = (i + 1) % n;
            }
        }
        if (screw) putScrew(new Random(planet * 61L + race * 29L + 7));   // pista de teste e corridas 1, 4, 7... (a cada 3)
        if (kind == 1) putHill(new Random(planet * 53L + race * 17L + 3));
        if (tubo != null) System.arraycopy(pts[2], 0, rampZ, 0, n); else if (kind != 3) placeZones(new Random(planet * 31L + race * 977L + 5));
        if (kind == 0 || kind == 1) for (int f : new int[]{loopIdx, screwIdx}) if (f >= 0) for (int k = 2; k <= 9; k++) if (zone[wrap(f - k)] == ASPH) zone[wrap(f - k)] = BOOST;   // acelerador na chegada do looping e do parafuso: quem vem embalado alcança a velocidade da fita, mesmo com carro pesado
        if (tubo != null) {   // itens nas retas e, no mergulho, sobre a trajetória que sobe pela parede e volta ao piso (pkOff = metros em volta do tubo)
            final float[] s = {90f, 170f, tubo.dive0 - 8f, tubo.dive0 + 12f, tubo.dive0 + 38f, tubo.dive1 - 34f, tubo.dive1 - 8f, tubo.dive1 + 70f, tubo.dive1 + 160f, tubo.dive1 + 250f, tubo.up0 + 60f, tubo.up0 + 190f, tubo.up0 + 320f, tubo.len - 170f}; final int[] ty = {0, 2, 0, 0, 0, 0, 0, 1, 0, 2, 0, 1, 0, 0};
            pkType = ty; pkIdx = new int[s.length]; pkOff = new float[s.length];
            for (int i = 0; i < s.length; i++) { float f = tubo.wrap(s[i]); pkIdx[i] = Math.min(n - 1, (int) (f / tubo.len * n)); pkOff[i] = i > 1 && i < 7 ? tubo.path(f) * Tubo.R : (i % 3 - 1) * 5f; }
            return;
        }
        int pc = 10;
        pkType = new int[pc]; pkIdx = new int[pc]; pkOff = new float[pc];
        Random r = new Random(planet * 13L + race * 71L + 9);
        for (int i = 0; i < pc; i++) {
            pkType[i] = i % 5 == 0 ? 1 : i % 5 == 2 ? 2 : 0;
            int idx = (int) ((i + 0.5f) / pc * n) + r.nextInt(8);
            for (int tries = 0; tries < 30 && (zone[idx % n] == GAP || zone[idx % n] == RAMP || zone[(idx + 4) % n] == GAP || reserved[idx % n]); tries++) idx += 5;
            pkIdx[i] = idx % n;
            pkOff[i] = (i % 3 - 1) * 5f;
        }
        if (kind == 0 || kind == 1 || kind == 4) {
            gates = new int[4];
            for (int j = 1; j < 4; j++) {
                int at = j * n / 4;
                for (int k = 0; k < n / 4; k++) { int a = wrap(at + (k % 2 == 0 ? k / 2 : -(k / 2 + 1))); if (!inLoopZone(a) && zone[a] != GAP) { at = a; break; } }
                gates[j] = at;
            }
        }
    }

    /** Curvatura (1/m) de cada amostra, em média de 7. */
    private static void bend(float[] tx, float[] ty, float[] curv) {
        int n = tx.length; float[] raw = new float[n];
        for (int i = 0; i < n; i++) { int b = (i + 1) % n; raw[i] = (tx[i] * ty[b] - ty[i] * tx[b]) / SPACING; }
        for (int i = 0; i < n; i++) { float s = 0; for (int k = -3; k <= 3; k++) s += raw[(i + k + n) % n]; curv[i] = s / 7f; }
    }
    /** Curvas de 180°: trechos contínuos de curva fechada (raio < 125 m) que somam ≥ 150°. Devolve {início, fim, lado}. */
    private static java.util.ArrayList<int[]> hairpins(float[] tx, float[] ty, float[] curv) {
        java.util.ArrayList<int[]> hp = new java.util.ArrayList<>(); int n = tx.length; float run = 0; int rs = 0; boolean in = false;
        for (int i = 0; i <= n; i++) {
            boolean cur = i < n && Math.abs(curv[i]) > 0.008f;
            if (cur) {
                if (!in) { in = true; rs = i; run = 0; }
                int b = (i + 1) % n; run += (float) Math.asin(Math.max(-1f, Math.min(1f, tx[i] * ty[b] - ty[i] * tx[b])));
            } else if (in) { in = false; if (Math.abs(run) >= 2.62f) hp.add(new int[]{rs, i - 1, run > 0 ? 1 : -1}); }
        }
        return hp;
    }
    /** Comprimento pedido para o lado longo do traçado: parafuso, folgas e as metades das curvas das pontas. */
    private float screwSide(int attempt) { return screwAdv(screwTurns) + (SCREW_IN + SCREW_OUT + 1) * SPACING + 60f + 18f * (attempt % 5); }
    /**
     * Nota de um traçado com parafuso: -1 = não há reta livre para ele (com folga, fora da largada, do looping na amostra jog e da curva inclinada);
     * senão, quantos dos goal lugares de salto (reta de 102 m ou mais logo depois de uma curva) sobram. Pistas curtas demais ou longas demais perdem ponto.
     */
    private int fit(float[][] p, int jog, boolean banked, int goal) {
        int n = p[0].length; float[] tx = new float[n], ty = new float[n], cv = new float[n]; boolean[] no = new boolean[n], st = new boolean[n];
        for (int i = 0; i < n; i++) { int a = (i + n - 1) % n, b = (i + 1) % n; float dx = p[0][b] - p[0][a], dy = p[1][b] - p[1][a], l = (float) Math.hypot(dx, dy); tx[i] = dx / l; ty[i] = dy / l; }
        if (jog >= 0) for (int q = jog; q <= jog + 1; q++) { tx[q] = tx[jog - 1]; ty[q] = ty[jog - 1]; }
        bend(tx, ty, cv);
        for (int k = -START_BACK; k <= START_FWD; k++) no[(k + n) % n] = st[(k + n) % n] = true;
        if (jog >= 0) for (int k = jog - 12; k <= jog + 22; k++) { no[(k + n) % n] = true; st[(k + n) % n] = false; }
        if (banked) {
            boolean put = false; for (int[] h : hairpins(tx, ty, cv)) {
                boolean ok = true; for (int k = h[0] - 9; k <= h[1] + 9; k++) if (no[(k + n) % n]) ok = false;
                if (ok) { for (int k = h[0] - 9; k <= h[1] + 9; k++) no[(k + n) % n] = true; put = true; break; }
            }
            if (!put) return -1;
        }
        int len = (int) Math.ceil(screwAdv(screwTurns) / SPACING) + 1, best = 0, end = 0, run = 0;
        for (int i = 0; i < 2 * n; i++) { int k = i % n; if (no[k] || Math.abs(cv[k]) > .0025f) run = 0; else if (++run > best && run <= n) { best = run; end = i; } }
        if (best < len + SCREW_IN + SCREW_OUT) return -1;
        int s = end - best + 1 + SCREW_IN + (best - len - SCREW_IN - SCREW_OUT) / 3; for (int k = s - 6; k < s + len + 6; k++) no[(k + n) % n] = true;
        int c = 0; for (int i = 20; i < n - 20 && c < goal; i++) {   // lugares de salto que sobraram
            boolean curve = false; for (int k = 1; k <= JUMP_AFTER && !curve; k++) curve = Math.abs(cv[(i - k + n) % n]) > .008f; if (!curve) continue;
            boolean ok = true; for (int k = -3; k < 37 && ok; k++) { int q = (i + k + n) % n; ok = (!no[q] || k >= 19 && st[q]) && (k < 0 || k > 33 || Math.abs(cv[q]) <= .006f); }
            if (ok) { c++; for (int k = 0; k < 34; k++) no[(i + k) % n] = true; }
        }
        return n < 385 || n > 640 ? c - 1 : c;
    }
    /** Folga (amostras de 3 m) de reta livre antes do pé do parafuso e depois da saída. */
    static final int SCREW_IN = 8, SCREW_OUT = 11;

    /**
     * Pista DRIFT: serpentina de curvas de 90° (raio 36) e retornos de 180° (raio 50) ligados por retas curtas; fecha pelo lado esquerdo.
     * Comandos: {tipo, valor} — 0 = reta (m), 1 = esquerda (graus), 2 = direita (graus); o raio é 36 para ≤ 90° e 50 acima.
     */
    private static float[][] driftLoop() {
        final float[][] cmd = {
            {0, 200}, {1, 90}, {0, 24}, {2, 90}, {0, 50}, {1, 90}, {0, 14}, {1, 90}, {0, 130}, {2, 180}, {0, 70}, {1, 90}, {0, 24}, {2, 90},
            {0, 60}, {1, 90}, {0, 14}, {1, 90}, {0, 90}, {2, 90}, {0, 24}, {1, 90}, {0, 60}, {2, 180}, {0, 60}, {1, 90}, {0, 14}, {1, 90}};
        java.util.ArrayList<float[]> pts = new java.util.ArrayList<>();
        float x = 0f, y = 0f, h = 0f;
        pts.add(new float[]{x, y});
        for (int k = 0; k <= cmd.length; k++) {
            float type, val;
            if (k < cmd.length) { type = cmd[k][0]; val = cmd[k][1]; }
            else break;
            if (type == 0) {
                for (float d = 1.5f; d <= val + 0.01f; d += 1.5f) pts.add(new float[]{x + (float) Math.cos(h) * d, y + (float) Math.sin(h) * d});
                x += (float) Math.cos(h) * val; y += (float) Math.sin(h) * val;
            } else {
                float sg = type == 1 ? 1f : -1f, R = val > 90f ? 50f : 36f, tot = (float) Math.toRadians(val);
                float cx = x - (float) Math.sin(h) * R * sg, cy = y + (float) Math.cos(h) * R * sg;
                float a0 = (float) Math.atan2(y - cy, x - cx);
                int steps = Math.max(4, (int) Math.ceil(R * tot / 1.5f));
                for (int s = 1; s <= steps; s++) { float a = a0 + sg * tot * s / steps; pts.add(new float[]{cx + R * (float) Math.cos(a), cy + R * (float) Math.sin(a)}); }
                float a = a0 + sg * tot;
                x = cx + R * (float) Math.cos(a); y = cy + R * (float) Math.sin(a); h += sg * tot;
            }
        }
        // heading oeste em (x, y): reta até x = 0, esquerda 90° (sul), reta para baixo até y = 36, esquerda 90° (leste) em (0, 0)
        float hh = (float) Math.atan2(Math.sin(h), Math.cos(h));
        for (float d = 1.5f; d <= x + 0.01f; d += 1.5f) pts.add(new float[]{x - d, y});
        float cx0 = 0f, cy0 = y - 36f;
        for (int s = 1; s <= 26; s++) { float a = (float) Math.PI / 2f + (float) Math.PI / 2f * s / 26f; pts.add(new float[]{cx0 + 36f * (float) Math.cos(a), cy0 + 36f * (float) Math.sin(a)}); }
        float dy = y - 36f - 36f;
        for (float d = 1.5f; d <= dy + 0.01f; d += 1.5f) pts.add(new float[]{-36f, y - 36f - d});
        float cy1 = 36f;
        for (int s = 1; s <= 26; s++) { float a = (float) Math.PI + (float) Math.PI / 2f * s / 26f; pts.add(new float[]{0f + 36f * (float) Math.cos(a) * 1f, cy1 + 36f * (float) Math.sin(a) * 1f}); }
        float[][] c = new float[2][pts.size() - 1];
        for (int i = 0; i < c[0].length; i++) { c[0][i] = pts.get(i)[0]; c[1][i] = pts.get(i)[1]; }
        return c;
    }

    // ---------------------------------------------------------------- pista de dois níveis (kind 3)
    /**
     * Duas retas sobrepostas, sem curvas (serve de teste de velocidade máxima): em cima (z = 0) o carro vai para +x; embaixo (z = TL_ZD),
     * exatamente sob a de cima, volta para -x. A ligação é feita por duas transições (Fitas.NIVEIS), percorridas pelo parâmetro q (0..TL_Q):
     *  A (cima → baixo): no fim da reta de cima a pista vira de ponta-cabeça como um parafuso e, sem emenda, desce num meio-looping até a reta de baixo;
     *  B (baixo → cima): a mesma forma no sentido contrário: sobe em meio-looping e desvira no parafuso, chegando à reta de cima.
     * A lateral do carro (u) é conservada: y = +u em cima e y = -u embaixo.
     */
    static final int TL_U = 0, TL_SA = 1, TL_LA = 2, TL_D = 3, TL_LB = 4, TL_SB = 5;
    static final float TL_PI = (float) Math.PI;
    static final float TL_Q = Math.round(Fitas.NIVEIS.len / SPACING) * SPACING;            // comprimento de cada transição
    static final float TL_X0 = 699f, TL_X1 = TL_X0 + Math.round(Fitas.NIVEIS.adv / SPACING) * SPACING, TL_XB = TL_X0 - TL_X1;   // fim da reta de cima; início e fim da de baixo
    static final float TL_ZD = Math.round(Fitas.NIVEIS.height(TL_Q));                      // altura da reta de baixo (-33 m)
    static final float TL_START = 201f;                                                   // x da linha de largada, na reta de cima

    /** Sentido (+1 = +x, -1 = -x) em que o plano da pista é percorrido no trecho sec, na posição q. */
    static float tlDir(int sec, float q) {
        if (sec == TL_U || sec == TL_D) return sec == TL_U ? 1f : -1f;
        float[] f = new float[12]; tlFrame(sec == TL_LB || sec == TL_SB, q, 0f, f); return f[3] >= 0f ? 1f : -1f;
    }

    /**
     * Quadro da transição b (false = A: cima → baixo; true = B: baixo → cima) na posição q (0..TL_Q), com deslocamento lateral u:
     * o = {P(3), T(3), U(3), W(3)} = ponto, frente (tangente), teto (normal da fita, para o centro da curva) e lateral (U × T), no mundo.
     */
    static void tlFrame(boolean b, float q, float u, float[] o) {
        if (!b) { Fitas.NIVEIS.at(q, u, 1f, o); o[0] += TL_X0; return; }
        Fitas.NIVEIS.at(TL_Q - q, -u, 1f, o);   // B = A percorrida ao contrário e girada 180° em torno do meio da pista
        o[0] = -o[0]; o[1] = -o[1]; o[5] = -o[5]; o[6] = -o[6]; o[7] = -o[7];
        o[9] = o[7] * o[5] - o[8] * o[4]; o[10] = o[8] * o[3] - o[6] * o[5]; o[11] = o[6] * o[4] - o[7] * o[3];
    }
    /** Aperto do carro contra a fita (m/s²) em q, à velocidade v; negativo = ele se solta. */
    static float tlPress(boolean b, float q, float v, float g) { return Fitas.NIVEIS.press(b ? TL_Q - q : q, v * v, g); }

    /** Velocidade mínima (m/s) nas transições: de ponta-cabeça a curva precisa apertar o carro contra a fita mais do que a gravidade o puxa. */
    static float tlVmin(float g) { return Fitas.NIVEIS.vmin(g, 0f) * 1.05f; }

    /** Amostras da pista de dois níveis: {x[], y[], z[], trecho[], q[]}, a cada SPACING m, com a linha de largada em x = TL_START da reta de cima. */
    private static float[][] twoLevel() {
        final int nu = (int) (TL_X0 / SPACING) + 1, nt = (int) (TL_Q / SPACING) - 1, nd = (int) ((TL_X1 - TL_XB) / SPACING) + 1;
        final int n = nu + nt + nd + nt, j0 = Math.round(TL_START / SPACING);
        float[][] o = new float[5][n];
        float[] f = new float[12];
        for (int j = 0; j < n; j++) {
            float x, y = 0f, z = 0f, q;
            int s;
            if (j < nu) { s = TL_U; x = j * SPACING; q = x; }                                  // reta de cima
            else if (j < nu + nt) {                                                            // transição A (a 1ª e a última amostras são as das retas)
                q = (j - nu + 1) * SPACING; tlFrame(false, q, 0f, f); x = f[0]; y = f[1]; z = f[2]; s = f[8] > 0f && x < TL_X1 ? TL_SA : TL_LA;
            } else if (j < nu + nt + nd) { s = TL_D; x = TL_X1 - (j - nu - nt) * SPACING; z = TL_ZD; q = TL_X1 - x; }   // reta de baixo
            else { q = (j - nu - nt - nd + 1) * SPACING; tlFrame(true, q, 0f, f); x = f[0]; y = f[1]; z = f[2]; s = f[8] > 0f && x > TL_XB ? TL_SB : TL_LB; }
            int i = ((j - j0) % n + n) % n;
            o[0][i] = x; o[1][i] = y; o[2][i] = z; o[3][i] = s; o[4][i] = q;
        }
        return o;
    }

    static final float MAX_TURN = (float) (Math.PI / 2);   // maior mudança de direção de uma curva: 90°
    static final float MIN_CORNER_R = 32f;                  // raio mínimo do eixo da pista nas curvas

    /**
     * Circuito de retas e curvas: um polígono fechado (em estrela, sem cruzamentos) em que nenhum vértice
     * muda a direção em mais de 90°; cada vértice vira um arco circular tangente às duas retas.
     * Devolve a poligonal densa nos arcos (retas só com os extremos) ou null se não couber. side = comprimento pedido para um dos lados (0 = tanto faz).
     */
    private static float[][] controlLoop(Random r, int race, int hairpins, float side) {
        int k = 9 + r.nextInt(4) + (race >= 3 ? 1 : 0);
        float R = (side > 0f ? 150f : 175f) * (1f + 0.05f * race);
        float sx = 1.30f + r.nextFloat() * 0.30f;
        float[] vx = new float[k], vy = new float[k];
        for (int i = 0; i < k; i++) {
            double th = 2 * Math.PI * (i + (r.nextFloat() - 0.5f) * 0.55f) / k;
            double rr = R * (0.58 + 0.60 * r.nextFloat());
            vx[i] = (float) (rr * Math.cos(th) * sx); vy[i] = (float) (rr * Math.sin(th));
        }
        if (side > 0f) {   // lado longo, para o parafuso: o polígono é aberto de través e a metade da frente se afasta (o lado oposto também cresce)
            int a = r.nextInt(k), b = (a + 1) % k; float dx = vx[b] - vx[a], dy = vy[b] - vy[a], l = (float) Math.hypot(dx, dy), mx = (vx[a] + vx[b]) / 2, my = (vy[a] + vy[b]) / 2, d = Math.max(0f, side - l); dx /= l; dy /= l;
            for (int i = 0; i < k; i++) if ((vx[i] - mx) * dx + (vy[i] - my) * dy > 0f) { vx[i] += dx * d; vy[i] += dy * d; }
        }
        // suaviza vértices cuja curva passaria de 90°
        for (int pass = 0; pass < 60; pass++) {
            boolean ok = true;
            for (int i = 0; i < k; i++) {
                int a = (i + k - 1) % k, b = (i + 1) % k;
                if (turn(vx, vy, a, i, b) > MAX_TURN * 0.97f) {
                    vx[i] = 0.5f * vx[i] + 0.25f * (vx[a] + vx[b]); vy[i] = 0.5f * vy[i] + 0.25f * (vy[a] + vy[b]); ok = false;
                }
            }
            if (ok) break;
        }
        // curvas de 180°: dois vértices seguidos de 90° ligados por um único arco de raio longo (o trecho entre eles some)
        int[] hpAt = new int[hairpins];
        int made = 0;
        for (int h = 0; h < hairpins; h++) {
            int start = r.nextInt(k), found = -1;
            for (int t = 0; t < k && found < 0; t++) {
                int c = (start + t) % k;
                boolean far = true;
                for (int q = 0; q < made; q++) { int dd = Math.abs(c - hpAt[q]); dd = Math.min(dd, k - dd); if (dd < 4) far = false; }
                if (far && hairpinAt(vx, vy, k, c, r)) found = c;
            }
            if (found < 0) return null;
            hpAt[made++] = found;
        }
        float[] fix = new float[k];
        for (int q = 0; q < made; q++) {
            int i = hpAt[q], j = (i + 1) % k, a = (i + k - 1) % k, m = (i + 2) % k;
            float mid = (float) Math.hypot(vx[j] - vx[i], vy[j] - vy[i]);
            float rc = mid / ((float) Math.tan(turn(vx, vy, a, i, j) / 2) + (float) Math.tan(turn(vx, vy, i, j, m) / 2));
            if (rc < 50f) return null;
            fix[i] = rc; fix[j] = -rc;      // negativo = segundo vértice do par
        }
        java.util.ArrayList<float[]> pts = new java.util.ArrayList<>();
        for (int i = 0; i < k; i++) {
            int a = (i + k - 1) % k, b = (i + 1) % k;
            float inx = vx[i] - vx[a], iny = vy[i] - vy[a], onx = vx[b] - vx[i], ony = vy[b] - vy[i];
            float li = (float) Math.hypot(inx, iny), lo = (float) Math.hypot(onx, ony);
            inx /= li; iny /= li; onx /= lo; ony /= lo;
            float phi = (float) Math.acos(Math.max(-1f, Math.min(1f, inx * onx + iny * ony)));
            if (phi > MAX_TURN + 0.01f) return null;
            if (phi < 0.06f) { pts.add(new float[]{vx[i], vy[i]}); continue; }
            float tan = (float) Math.tan(phi / 2);
            float want = 34f + r.nextFloat() * 30f;
            float rc = Math.min(want, 0.46f * Math.min(li, lo) / tan);
            if (fix[i] != 0) {
                rc = Math.abs(fix[i]);
                if (rc * tan > 0.7f * (fix[i] > 0 ? li : lo)) return null;
            } else if (fix[a] < 0 || fix[b] > 0) {
                // vizinho de uma curva de 180°: o trecho que sobra é curto, limita ao que cabe
                rc = Math.min(rc, 0.3f * Math.min(li, lo) / tan);
            }
            if (rc < MIN_CORNER_R) return null;
            float t = rc * tan;
            float ax = vx[i] - inx * t, ay = vy[i] - iny * t;                   // início do arco
            float sign = inx * ony - iny * onx > 0 ? 1f : -1f;                  // 1 = curva à esquerda
            float cx = ax - iny * rc * sign, cy = ay + inx * rc * sign;         // centro
            float a0 = (float) Math.atan2(ay - cy, ax - cx);
            int steps = Math.max(2, (int) Math.ceil(rc * phi / 1.5f));
            for (int s = 0; s <= steps; s++) {
                float ang = a0 + sign * phi * s / steps;
                pts.add(new float[]{cx + rc * (float) Math.cos(ang), cy + rc * (float) Math.sin(ang)});
            }
        }
        float[][] c = new float[2][pts.size()];
        for (int i = 0; i < c[0].length; i++) { c[0][i] = pts.get(i)[0]; c[1][i] = pts.get(i)[1]; }
        return c;
    }

    /** Tenta transformar o vértice i e o seguinte numa curva de 180° (raio ≥ 50 m). Só altera os vértices se der certo. */
    private static boolean hairpinAt(float[] vx, float[] vy, int k, int i, Random r) {
        int p = (i + k - 1) % k, j = (i + 1) % k, m = (i + 2) % k, n2 = (i + 3) % k, p2 = (i + k - 2) % k;
        float sxI = vx[i], syI = vy[i], sxJ = vx[j], syJ = vy[j], sxM = vx[m], syM = vy[m];
        float dx = vx[i] - vx[p], dy = vy[i] - vy[p], dl = (float) Math.hypot(dx, dy);
        dx /= dl; dy /= dl;
        float L = 125f + r.nextFloat() * 45f, M = 1.25f * L + r.nextFloat() * 60f;
        float li = Math.max(dl, 1.1f * L);
        vx[i] = vx[p] + dx * li; vy[i] = vy[p] + dy * li;
        vx[j] = vx[i] - dy * L; vy[j] = vy[i] + dx * L;       // 90° à esquerda
        vx[m] = vx[j] - dx * M; vy[m] = vy[j] - dy * M;       // volta paralela, sentido oposto
        boolean ok = turn(vx, vy, p2, p, i) <= MAX_TURN * 0.98f && turn(vx, vy, j, m, n2) <= MAX_TURN * 0.98f;
        if (ok) {
            float tp = (float) Math.tan(turn(vx, vy, p2, p, i) / 2), tm = (float) Math.tan(turn(vx, vy, j, m, n2) / 2);
            float lp = (float) Math.hypot(vx[p] - vx[p2], vy[p] - vy[p2]), lm = (float) Math.hypot(vx[n2] - vx[m], vy[n2] - vy[m]);
            ok = 0.3f * Math.min(lp, li) / Math.max(tp, 0.01f) >= MIN_CORNER_R && 0.3f * Math.min(M, lm) / Math.max(tm, 0.01f) >= MIN_CORNER_R;
        }
        if (!ok) { vx[i] = sxI; vy[i] = syI; vx[j] = sxJ; vy[j] = syJ; vx[m] = sxM; vy[m] = syM; }
        return ok;
    }

    private static float turn(float[] x, float[] y, int a, int i, int b) {
        float ix = x[i] - x[a], iy = y[i] - y[a], ox = x[b] - x[i], oy = y[b] - y[i];
        float d = (ix * ox + iy * oy) / ((float) Math.hypot(ix, iy) * (float) Math.hypot(ox, oy));
        return (float) Math.acos(Math.max(-1f, Math.min(1f, d)));
    }

    /** Reamostra a poligonal fechada em pontos com espaçamento uniforme (SPACING). */
    private static float[][] resample(float[][] c) {
        int m = c[0].length;
        float[] dx = new float[m + 1], dy = new float[m + 1];
        System.arraycopy(c[0], 0, dx, 0, m); System.arraycopy(c[1], 0, dy, 0, m);
        dx[m] = dx[0]; dy[m] = dy[0];
        int total = m;
        float[] cum = new float[total + 1];
        for (int i = 1; i <= total; i++) cum[i] = cum[i - 1] + (float) Math.hypot(dx[i] - dx[i - 1], dy[i] - dy[i - 1]);
        int n = Math.round(cum[total] / SPACING);
        float step = cum[total] / n;
        float[][] out = new float[2][n];
        int j = 0;
        for (int i = 0; i < n; i++) {
            float target = i * step;
            while (j < total - 1 && cum[j + 1] < target) j++;
            float f = (target - cum[j]) / Math.max(1e-4f, cum[j + 1] - cum[j]);
            out[0][i] = dx[j] + (dx[j + 1] - dx[j]) * f;
            out[1][i] = dy[j] + (dy[j + 1] - dy[j]) * f;
        }
        return out;
    }

    /** Maior trecho reto: devolve {início, comprimento} em amostras. */
    private static int[] longestStraight(float[][] p) {
        int n = p[0].length, best = 0, bestLen = 0, run = 0, start = 0;
        float[] cr = new float[n];
        for (int i = 0; i < n; i++) {
            int a = (i + n - 1) % n, b = (i + 1) % n;
            float ax = p[0][i] - p[0][a], ay = p[1][i] - p[1][a], bx = p[0][b] - p[0][i], by = p[1][b] - p[1][i];
            cr[i] = Math.abs(ax * by - ay * bx) / (SPACING * SPACING);
        }
        for (int i = 0; i < 2 * n; i++) {
            if (cr[i % n] < 0.0035f) { if (run == 0) start = i; run++; if (run > bestLen && run <= n) { bestLen = run; best = start; } }
            else run = 0;
        }
        return new int[]{best % n, bestLen};
    }

    private boolean validate(float[][] p, int minStraight) {
        if (p == null) return false;
        if (minRadius(p) < MIN_CORNER_R - 3f) return false;
        if (!separated(p, 62f)) return false;
        return longestStraight(p)[1] >= minStraight;   // reta de largada com ≥ 120 m (≥ 250 m na pista com looping)
    }

    /** Menor raio de curvatura (círculo por três amostras espaçadas de 3). */
    private static float minRadius(float[][] p) { return minRadius(p, -1, 0); }

    /** Idem, ignorando as amostras a até skipR de skipC (o desvio lateral do looping não é curva). */
    private static float minRadius(float[][] p, int skipC, int skipR) {
        int n = p[0].length;
        float minR = 1e9f;
        for (int i = 0; i < n; i++) {
            if (skipC >= 0) { int dd = Math.abs(i - skipC); if (Math.min(dd, n - dd) <= skipR) continue; }
            int a = (i + n - 3) % n, b = (i + 3) % n;
            float ax = p[0][i] - p[0][a], ay = p[1][i] - p[1][a], bx = p[0][b] - p[0][i], by = p[1][b] - p[1][i];
            float cr = Math.abs(ax * by - ay * bx), la = (float) Math.hypot(ax, ay), lb = (float) Math.hypot(bx, by);
            float cx = p[0][b] - p[0][a], cy = p[1][b] - p[1][a];
            float lc = (float) Math.hypot(cx, cy);
            if (cr > 1e-3f) minR = Math.min(minR, la * lb * lc / (2 * cr));
        }
        return minR;
    }

    /** Trechos distantes do circuito (≥ 45 amostras de separação) ficam a pelo menos dist metros um do outro. */
    private static boolean separated(float[][] p, float dist) {
        int n = p[0].length;
        for (int i = 0; i < n; i += 2)
            for (int j = i + 45; j < n; j += 2) {
                if (i + n - j < 45) continue;
                if (Math.hypot(p[0][i] - p[0][j], p[1][i] - p[1][j]) < dist) return false;
            }
        return true;
    }

    /** Curvatura (1/m) do vértice i da poligonal. */
    private static float rawCurv(float[][] p, int i) {
        int n = p[0].length, a = (i + n - 1) % n, b = (i + 1) % n;
        float ax = p[0][i] - p[0][a], ay = p[1][i] - p[1][a], bx = p[0][b] - p[0][i], by = p[1][b] - p[1][i];
        return Math.abs(ax * by - ay * bx) / (SPACING * SPACING);
    }

    /**
     * Pista de teste: o looping fica no fim da reta de largada (amostra L) e sua fita termina uma largura de pista ao lado da entrada
     * (lado dir). A reta de saída é então a continuação paralela da de entrada, como se a reta seguisse sem o looping: da amostra L
     * em diante a poligonal é deslocada por D (de modo que a amostra L+1 fica exatamente ao lado de L) e o deslocamento volta
     * linearmente a zero até o início do circuito, para que ele continue fechado. Devolve a nova poligonal ou null se não couber.
     */
    private float[][] loopJog(float[][] p, int dir, int[] outL, int exitLen, int minL) {
        int n = p[0].length;
        int e = 1;
        while (e + 1 < n - 40 && rawCurv(p, e + 1) < 0.0035f) e++;   // última amostra da reta de largada
        int L = e - exitLen;                                         // reta de saída de exitLen amostras (3 m cada)
        if (L < minL) return null;                                   // e pista de aceleração até o looping
        float tx0 = p[0][L + 1] - p[0][L - 1], ty0 = p[1][L + 1] - p[1][L - 1], tl = (float) Math.hypot(tx0, ty0);
        tx0 /= tl; ty0 /= tl;
        float dx = -ty0 * dir * LOOP_SHIFT - tx0 * SPACING, dy = tx0 * dir * LOOP_SHIFT - ty0 * SPACING;
        float[][] q = new float[2][n];
        for (int i = 0; i < n; i++) {
            float f = i <= L ? 0f : i <= e ? 1f : (float) (n - i) / (n - e);
            q[0][i] = p[0][i] + dx * f; q[1][i] = p[1][i] + dy * f;
        }
        if (minRadius(q, L, 5) < MIN_CORNER_R - 5f) return null;   // o fechamento só pode apertar as curvas em poucos por cento
        if (!separated(q, 52f)) return null;
        // folga em torno da hélice (do pé da entrada ao pé da saída): a fita ocupa ±12 m de cada lado
        float ax = p[0][L], ay = p[1][L], bx = ax - ty0 * dir * LOOP_SHIFT, by = ay + tx0 * dir * LOOP_SHIFT;
        for (int i = 0; i < n; i++) {
            int dd = Math.abs(i - L); dd = Math.min(dd, n - dd);
            if (dd <= 16) continue;
            float vx = bx - ax, vy = by - ay, t = ((q[0][i] - ax) * vx + (q[1][i] - ay) * vy) / (vx * vx + vy * vy);
            t = Math.max(0f, Math.min(1f, t));
            if (Math.hypot(q[0][i] - (ax + vx * t), q[1][i] - (ay + vy * t)) < 34f) return null;
        }
        outL[0] = L;
        return q;
    }

    /** Gira o laço para que a linha de largada fique na reta mais longa, com o grid atrás dela. */
    private static float[][] startOnStraight(float[][] p) {
        int n = p[0].length;
        int[] s = longestStraight(p);
        int off = (s[0] + Math.min(26, s[1] / 2 + 8)) % n;
        float[][] o = new float[2][n];
        for (int i = 0; i < n; i++) { o[0][i] = p[0][(i + off) % n]; o[1][i] = p[1][(i + off) % n]; }
        return o;
    }

    // ---------- zonas ----------
    boolean inLoopZone(int i) {
        if (kind == 3) return tlNear[wrap(i)];
        if (screwIdx >= 0 && wrap(i - screwIdx + n / 2) - n / 2 >= -10 && wrap(i - screwIdx + n / 2) - n / 2 <= (int) (screwAdv(screwTurns) / SPACING) + 12) return true;
        return loopIdx >= 0 && i >= loopIdx - 10 && i <= loopExit + 10;
    }

    /** Amostras reservadas para a grade de largada: atrás da linha (as filas) e à frente dela (a arrancada). 1 amostra = 3 m. */
    static final int START_BACK = 16, START_FWD = 12;

    /**
     * Amostra segura para o carro recomeçar a partir de i (procura para trás): fora de vão e rampa, com 8 amostras livres
     * deles à frente para ganhar velocidade. O looping e o parafuso não entram nesta conta: quem falha neles já renasce na
     * saída da estrutura (lastSafe), e voltar para a entrada o faria tentar de novo em baixa velocidade, sem fim.
     */
    int safeRespawn(int i) {
        for (int back = 0; back < n; back++) {
            int j = wrap(i - back);
            boolean ok = true;
            for (int k = 0; k <= 8 && ok; k++) { int z = zone[wrap(j + k)]; if (z == GAP || z == RAMP) ok = false; }
            if (ok) return j;
        }
        return wrap(i);
    }

    private boolean free(int s, int len, int margin) {
        for (int k = -margin; k < len + margin; k++) if (reserved[(s + k + n * 4) % n]) return false;
        for (int k = -margin; k < len + margin; k++) if (zone[(s + k + n * 4) % n] != ASPH || open[(s + k + n * 4) % n]) return false;
        if (landing != null) for (int k = -margin; k < len + margin; k++) if (landing[(s + k + n * 4) % n]) return false;   // zona de aterrissagem de um salto
        return true;
    }

    /** Rampa + vão (com folga) totalmente livres; a aterrissagem (reta) pode entrar na área de largada, que é só um trecho reto. */
    private boolean freeJump(int s, int rg, int land, int margin) {
        for (int k = -margin; k < rg + margin; k++) {
            int i = (s + k + n * 4) % n;
            if (reserved[i] || zone[i] != ASPH || open[i] || (landing != null && landing[i])) return false;
        }
        for (int k = rg + margin; k < rg + land + margin; k++) {
            int i = (s + k + n * 4) % n;
            if ((reserved[i] && !startArea[i]) || zone[i] != ASPH || open[i] || (landing != null && landing[i])) return false;
        }
        return true;
    }

    /** Procura um trecho livre; se a pista tiver poucas retas, afrouxa o limite de curvatura e a folga em etapas. */
    private int pickStart(Random r, int len, float maxCurv) { return pickStart(r, len, maxCurv, 3f); }

    private int pickStart(Random r, int len, float maxCurv, float maxLoosen) {
        for (int tier = 0; tier < 3; tier++) {
            float lim = maxCurv * Math.min(maxLoosen, 1f + tier * 0.9f);
            int pad = tier == 0 ? 6 : 3;
            for (int t = 0; t < 400; t++) {
                int s = 25 + r.nextInt(n - 50);
                float c = 0;
                for (int k = -pad; k < len + pad; k++) c = Math.max(c, Math.abs(curv[(s + k + n) % n]));
                if (c <= lim && free(s, len, pad + 2)) return s;
            }
        }
        return -1;
    }

    private void put(int type, float meters, Random r, float maxCurv) {
        int len = Math.max(2, Math.round(meters / SPACING));
        int s = pickStart(r, len, maxCurv);
        if (s < 0) return;
        for (int k = 0; k < len; k++) zone[(s + k) % n] = (byte) type;
    }

    static final int JUMP_LAND = 18;   // amostras de reta depois do vão (mais 3 de folga)
    static final int JUMP_AFTER = 12;   // a rampa começa no máximo tantas amostras depois do fim de uma curva
    private boolean[] landing;   // trecho reto de aterrissagem depois de cada salto (nada é colocado ali)

    /**
     * Salto: a rampa vem logo DEPOIS de uma curva (o carro sai da curva já reto, na velocidade de entrada) e o trecho de
     * aterrissagem depois do vão é reto e longo — assim ninguém aterrissa já em curva e sai da pista.
     */
    private void putJump(float gapM, Random r) {
        int ramp = Math.round(18f / SPACING), gap = Math.round(gapM / SPACING);
        if (landing == null) landing = new boolean[n];
        final float STRAIGHT = 0.006f;
        // candidatos: a rampa começa logo depois do fim de uma curva e a reta seguinte é longa (rampa + vão + voo + aterrissagem)
        final int[] MIN_RUN = {44, 38, 34, 30};   // 132 / 114 / 102 / 90 m de reta a partir do início da rampa
        for (int tier = 0; tier < MIN_RUN.length; tier++) {
            int need = Math.max(MIN_RUN[tier], ramp + gap + JUMP_LAND);
            int best = -1; float bestScore = -1;
            for (int s = 20; s < n - 20; s++) {
                boolean afterCurve = false;
                for (int k = 1; k <= JUMP_AFTER && !afterCurve; k++) if (Math.abs(curv[(s - k + n * 2) % n]) > 0.008f) afterCurve = true;   // curva termina pouco antes da rampa
                if (!afterCurve) continue;
                int run = 0; while (run < 70 && Math.abs(curv[(s + run) % n]) <= STRAIGHT) run++;
                if (run < need) continue;
                int land = Math.min(36, run - ramp - gap - 3);
                if (!freeJump(s, ramp + gap, land, 3)) continue;
                float score = Math.min(run, 60) + r.nextFloat() * 14f;   // prefere retas longas, com sorteio para variar entre corridas
                if (score > bestScore) { bestScore = score; best = s; }
            }
            if (best < 0) continue;
            int s = best, run = 0; while (run < 70 && Math.abs(curv[(s + run) % n]) <= STRAIGHT) run++;
            int land = Math.min(36, run - ramp - gap - 3);
            for (int k = 0; k < ramp; k++) { zone[(s + k) % n] = RAMP; rampZ[(s + k) % n] = RAMP_H * (k + 1) / ramp; }
            for (int k = 0; k < gap; k++) zone[(s + ramp + k) % n] = GAP;
            for (int k = ramp + gap; k < ramp + gap + land; k++) landing[(s + k) % n] = true;
            return;
        }
        // não há reta longa depois de uma curva livre nesta pista: o salto é omitido (nunca uma rampa logo antes de uma curva)
    }

    private void putOpen(float meters, Random r) {
        int len = Math.round(meters / SPACING);
        int s = pickStart(r, len, 0.004f);
        if (s < 0) return;
        for (int k = 0; k < len; k++) open[(s + k) % n] = true;
    }

    private void placeZones(Random r) {
        int extra = race / 2;
        float c = 0.004f;
        // saltos primeiro: precisam das retas mais longas
        switch (planet) {
            case 0: case 3: putJump(22, r); break;   // vãos 2 m mais curtos desde que o carro perde velocidade no ar (Car.AIR_DRAG)
            case 1: putJump(24, r); putJump(24, r); break;
            case 4: for (int i = 0; i < 3; i++) putJump(30 + extra * 2, r); break;
            case 5: putJump(28, r); putJump(28, r); break;
            default: break;
        }
        switch (planet) {
            case 0:
                for (int i = 0; i < 3 + extra; i++) put(OIL, 30, r, c);
                for (int i = 0; i < 2 + extra; i++) put(ACID, 24, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                break;
            case 1:
                for (int i = 0; i < 3 + extra; i++) put(LAVA, 24, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                break;
            case 2:
                for (int i = 0; i < 4 + extra; i++) put(ICE, 66, r, 0.006f);
                put(BOOST, 15, r, c);
                break;
            case 3:
                for (int i = 0; i < 4 + extra; i++) put(MUD, 54, r, 0.006f);
                for (int i = 0; i < 3; i++) put(ACID, 24, r, c);
                break;
            case 4:
                for (int i = 0; i < 2; i++) put(MUD, 40, r, c);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                putOpen(60, r);
                break;
            default:
                for (int i = 0; i < 3; i++) put(MAG, 90, r, 0.006f);
                for (int i = 0; i < 2; i++) put(BOOST, 15, r, c);
                for (int i = 0; i < 3; i++) putOpen(60, r);
                break;
        }
    }


    static final float HILL_H = 12f;

    static final int HILL_DESC = 8;   // amostras da descida (24 m para 12 m de altura: ≈ 27°)

    /** Procura uma reta livre para o parafuso (entrada em screwIdx, saída screwAdv m adiante), de preferência com folga na chegada e na saída. */
    private void putScrew(Random r) {
        int len = (int) Math.ceil(screwAdv(screwTurns) / SPACING) + 1;
        final int[][] mg = {{SCREW_IN, SCREW_OUT}, {SCREW_IN, 8}, {6, 6}, {4, 3}, {1, 1}}; final float[] lim = {.0025f, .004f, .006f, .009f, .014f};
        for (int pass = 0; pass < mg.length; pass++) {
            int best = -1; float bs = -1f;
            for (int s = 20; s < n - 20; s++) {
                int a = clear(s, -1, 20, lim[pass]), b = clear(s, 1, len + 26, lim[pass]) - len; if (a < mg[pass][0] || b < mg[pass][1]) continue;
                float sc = Math.min(a, 14) + Math.min(b, 20) + 6f * r.nextFloat() - (s < 48 ? 12f : 0f); if (sc > bs) { bs = sc; best = s; }
            }
            if (best < 0) continue;
            for (int k = -6; k < len + 6; k++) reserved[wrap(best + k)] = true;
            screwIdx = best; screwExit = wrap(best + len); screwDir = (planet + race) % 2 == 0 ? 1 : -1;
            return;
        }
    }
    /** Amostras livres e retas seguidas a partir de s, no sentido dir (até max). */
    private int clear(int s, int dir, int max, float lim) {
        int c = 0; while (c < max) { int i = wrap(s + (dir > 0 ? c : -1 - c)); if (reserved[i] || zone[i] != ASPH || open[i] || Math.abs(curv[i]) > lim) break; c++; } return c;
    }

    /** Morro: subida longa e levemente íngreme (≈ 8°) até 12 m de altura, seguida de descida íngreme (≈ 27°). */
    private void putHill(Random r) {
        final int[][] climbs = {{30, 26, 22, 18}, {30, 26, 22, 18}, {16, 14, 12}};   // 3ª tentativa: morro mais curto (e mais inclinado) só se não couber outro
        for (int pass = 0; pass < 3; pass++) {
            float maxCurv = pass == 0 ? 0.007f : 0.011f;
            for (int climb : climbs[pass]) {
                int len = climb + 1 + HILL_DESC;
                for (int t = 0; t < 700; t++) {
                    int s = 30 + r.nextInt(n - 70);
                    boolean ok = true; float mc = 0;
                    for (int k = -6; k < len + 6 && ok; k++) {
                        int i = wrap(s + k);
                        if (reserved[i] || zone[i] != ASPH || open[i]) ok = false;
                        mc = Math.max(mc, Math.abs(curv[i]));
                    }
                    if (!ok || mc > maxCurv) continue;
                    for (int k = 0; k < len; k++) {
                        int i = wrap(s + k);
                        zone[i] = HILL;
                        rampZ[i] = k < climb ? HILL_H * (k + 1) / climb : k == climb ? HILL_H : HILL_H * (climb + HILL_DESC - k) / HILL_DESC;
                    }
                    for (int k = -8; k < len + 8; k++) reserved[wrap(s + k)] = true;
                    hillStart = s; hillLen = len;
                    return;
                }
            }
        }
    }
    int hillStart = -1, hillLen;

    /** Altura extra da curva inclinada na posição lateral d (lado de fora mais alto). */
    float bankZ(int i, float d) {
        if (bankSgn == 0) return 0f;
        float b = bank[wrap(i)];
        if (b <= 0f) return 0f;
        float dd = Math.max(-halfW, Math.min(halfW, d));
        return BANK_H * b * (0.5f - bankSgn * dd / (2f * halfW));
    }

    /** Velocidade em que a inclinação sustenta a curva sem esterçar: v² = g·tanφ / curvatura. */
    float bankKappa() {
        float k = 0; int c = 0;
        for (int i = 0; i < n; i++) if (bank[i] >= 1f) { k += Math.abs(curv[i]); c++; }
        return c > 0 ? k / c : 0.014f;
    }

    float bankIdealSpeed(float g) {
        if (bankSgn == 0) return 0f;
        return (float) Math.sqrt(g * (BANK_H / (2f * halfW)) / Math.max(1e-4f, bankK));
    }
    float bankK;

    // ---------- consultas ----------
    int wrap(int i) { return ((i % n) + n) % n; }

    /** Projeta (x,y) no spline. hint < 0 = busca completa. */
    void project(float x, float y, int hint, Proj out) {
        int best = 0; float bd = Float.MAX_VALUE;
        if (hint < 0) {
            for (int i = 0; i < n; i++) {
                float dx = x - px[i], dy = y - py[i], d = dx * dx + dy * dy;
                if (d < bd) { bd = d; best = i; }
            }
        } else {
            for (int k = -10; k <= 10; k++) {
                int i = wrap(hint + k);
                float dx = x - px[i], dy = y - py[i], d = dx * dx + dy * dy;
                if (d < bd) { bd = d; best = i; }
            }
        }
        float dx = x - px[best], dy = y - py[best];
        float along = (dx * tx[best] + dy * ty[best]) / SPACING;
        out.idx = best;
        out.idxF = best + Math.max(-1f, Math.min(1f, along));
        out.d = dx * nx[best] + dy * ny[best];
    }

    /** Amostra mais próxima, em planta, das retas da pista de dois níveis que seguem no sentido de yaw (as duas retas ficam uma sob a outra). */
    int nearestLevel(float x, float y, float yaw) {
        float c = (float) Math.cos(yaw);
        int best = 0; float bd = Float.MAX_VALUE;
        for (int i = 0; i < n; i++) {
            if ((sec[i] != TL_U && sec[i] != TL_D) || tx[i] * c <= 0f) continue;
            float dx = x - px[i], dy = y - py[i], d = dx * dx + dy * dy;
            if (d < bd) { bd = d; best = i; }
        }
        return best;
    }

    int zoneAt(int idx) { return zone[wrap(idx)]; }

    /** Pé do looping ou do parafuso logo à frente (até 30 m) do trecho idx, ou -1. */
    int ribbonAhead(int idx) {
        for (int f : kind == 3 ? tlEntry : new int[]{loopIdx, screwIdx}) if (f >= 0) { int d = wrap(f - idx + n); if (d >= 0 && d <= 10) return f; }
        return -1;
    }
    static final float WALL_H = 1.3f;
    /** Altura do topo da mureta no índice i (acompanha a rampa/morro). */
    float wallTop(int idx) { int i = wrap(idx); return (zone[i] == RAMP || zone[i] == HILL ? rampZ[i] : 0f) + WALL_H; }

    /** Altura do chão (≈ -100 = vazio). */
    float groundZ(Proj p) {
        int i = wrap(p.idx); if (tubo != null) return rampZ[i];
        if (kind == 3) return sec[i] == TL_U || sec[i] == TL_D ? rampZ[i] : -100f;   // retas planas; nas transições só existe a fita (o carro vai nela, sem chão)
        if (Math.abs(p.d) > halfW + 0.5f && open[i]) return -100f;
        int z = zone[i];
        if (z == GAP) return -100f;
        float base = 0f;
        if (z == RAMP || z == HILL) {
            int a = wrap(i - 1);
            float prev = zone[a] == RAMP || zone[a] == HILL ? rampZ[a] : 0f;
            float f = Math.max(0f, Math.min(1f, p.idxF - i + 0.5f));
            base = prev + (rampZ[i] - prev) * f;
        }
        return base + bankZ(i, p.d);
    }

    float headingAt(int idx) { int i = wrap(idx); return (float) Math.atan2(ty[i], tx[i]); }
}
