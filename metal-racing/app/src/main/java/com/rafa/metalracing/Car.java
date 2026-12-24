package com.rafa.metalracing;

/** Carro: estado + física arcade 2.5D (equivale ao IsometricCarController). */
final class Car {
    static final int KIN = 0, EXPL = 1, ENERGY = 2, FIRE = 3, ENV = 4;

    final int id;
    String name;
    boolean human, local;
    Loadout lo;
    Catalog.Chassis ch;
    int color;

    // derivados do loadout
    float maxHp, terr, mass, baseSpeed, maxSpd, accel, turn, latGrip, downforce, drag, damp, antiRoll,
            brakeDecel, turnIn, kinRes, explRes, recharge, nitroMult, aiSkill = 1f;
    float[] tireSurf = new float[4];
    float tireLong;
    float aiSpeedScale = 1f;
    /** Derrapagem (só na pista DRIFT): em deriva, tempo acumulado de deriva e contagem de voltas seguidas em 1º / entrada no óleo (narração). */
    float wrongT; boolean wrongSaid;
    boolean drifting; float driftT, driftShow; int firstLaps; boolean wasOil;   // caiu da fita de ponta-cabeça por falta de velocidade

    // estado
    float x, y, z, vz, yaw, vx, vy;
    float steer, throttle, brake;
    boolean wantNitro, wantJet;
    float hp; boolean alive = true; float respawnT;
    float shieldT, empT, slickT, slickSpin, burnT, nitroT, boostT, heat, spinT;
    int nitroLvl;   // 0 = sem nitro; 1 = um nitro; 2 = dois nitros acumulados (chama amarelo-laranja, +50% de efeito e de duração)
    static final float NITRO_T = 2.2f, NITRO2_T = NITRO_T * 1.5f, NITRO2_K = 1.5f;
    float nitroK() { return nitroLvl >= 2 ? NITRO2_K : 1f; }
    float nitroAcc() { return nitroT <= 0 ? 1f : nitroLvl >= 2 ? 1f + 1.2f * NITRO2_K : 2.2f; }
    boolean overheated;
    float util, utilMax;
    final float[] cd = new float[4];
    float spinV, spinA, wheelA;
    int streak; float sinceShot = 9f, barrelHeat;   // tiros seguidos, tempo desde o último tiro, incandescência dos canos (0..1)
    void notePrimaryShot() {
        streak = sinceShot < 0.5f ? streak + 1 : 1; sinceShot = 0f;
        barrelHeat = Math.max(barrelHeat, Math.max(0f, Math.min(1f, (streak - 20) / 10f)));
    }   // giro do bloco de canos da Vulcan
    final int[] ammo = new int[4];
    float climb; boolean grounded = true;
    boolean fell;
    boolean overWall;      // passou por cima da mureta (saltando) e está fora dos limites do circuito: não há chão, só queda
    boolean fallOut; int fallIdx;   // a queda foi para fora da pista; índice da pista onde o carro explodiu
    boolean remote;
    float aiStuck, aiThink;
    float selfDmg; // dano próprio acumulado (cliente → host)
    float rx, ry, rz, ryaw; // posição de render (interpolada)
    float px, py, pz, pyaw = Float.NaN; // pose no início do último passo de física
    float ix, iy, iz, iyaw, ipitch;     // pose desenhada neste quadro
    float rpitch, rpitchIn;             // inclinação de carro remoto (rede)
    float pitch, ppitch;                // inclinação no looping (0 = rodas no chão, π = de cabeça para baixo)
    boolean onScrew; float screwX;      // onScrew: o "looping" em curso é o parafuso (screwX = avanço em metros)
    boolean onTL, tlB;                  // onTL: a fita em curso é uma transição da pista de dois níveis (tlB: false = A, cima → baixo; true = B, baixo → cima); screwX = q (m)
    boolean inLoop, loopFail, loopDone, rodeScrew, loopCrash; float loopTh, loopV, loopLat;   // loopLat: posição lateral do carro na fita (igual à da entrada)

    /** Guarda a pose antes de um passo de física. */
    void savePrev() { px = x; py = y; pz = z; pyaw = yaw; ppitch = pitch; }

    /** Pose de desenho: remota usa a interpolação de rede; local mistura o passo anterior com o atual. */
    void pose(float a) {
        if (remote) { ix = rx; iy = ry; iz = rz; iyaw = ryaw; ipitch = rpitch; return; }
        float dx = x - px, dy = y - py;
        if (Float.isNaN(pyaw) || dx * dx + dy * dy > 100f) { ix = x; iy = y; iz = z; iyaw = yaw; ipitch = pitch; return; } // teleporte (respawn)
        ix = px + dx * a; iy = py + dy * a; iz = pz + (z - pz) * a;
        iyaw = pyaw + wrapAngle(yaw - pyaw) * a;
        ipitch = ppitch + wrapAngle(pitch - ppitch) * a;
    }
    float invuln;

    // pista
    final Track.Proj pr = new Track.Proj();
    int idx = 0; float lastF; float progress; int lap; boolean finished; float finishTime; int place, grid;   // grid: lugar na largada (0 = primeiro), desempata a posição
    int lastSafe;
    float lateralSlip; int gunAlt;
    int surface;

    // estatística
    int kills, cashRace, attackBonus, deaths, lastHitBy = -1;
    float lastHitT;

    // rede (carro remoto)
    final float[][] buf = new float[8][8]; // t,x,y,z,yaw,vx,vy
    int bufN;

    Car(int id, String name, Loadout lo, int color) {
        this.id = id; this.name = name; this.color = color;
        setLoadout(lo);
    }

    void setLoadout(Loadout l) {
        lo = l; ch = l.ch();
        Catalog.Part en = l.p(Catalog.ENGINE), su = l.p(Catalog.SUSP), ti = l.p(Catalog.TIRES), br = l.p(Catalog.BRAKES),
                ae = l.p(Catalog.AERO), ar = l.p(Catalog.ARMOR);
        // os pontos (fábrica + peças) definem a física; o peso montado (peças e armas) acima do de série tira um pouco de aceleração, giro, freio e velocidade
        int[] pt = Catalog.points(l); mass = Catalog.loadoutKg(l); maxHp = Catalog.bliOf(pt[Catalog.BLI]); terr = Catalog.terOf(pt[Catalog.TER]);
        float[] dy = Catalog.dynamics(ch.mass + Catalog.STOCK_KG, mass);
        baseSpeed = Catalog.velOf(pt[Catalog.VEL]) * dy[3];
        accel = Catalog.aceOf(pt[Catalog.ACE]) * dy[0];
        nitroMult = en.v[2];
        turn = Catalog.ctrOf(pt[Catalog.CTR]) * dy[1];
        damp = su.v[0]; antiRoll = su.v[1];
        latGrip = ti.v[0] * (.94f + .0015f * pt[Catalog.CTR]); tireLong = ti.v[1];
        for (int i = 0; i < 4; i++) tireSurf[i] = ti.v[2 + i];
        brakeDecel = br.v[0] * dy[2]; turnIn = br.v[1];
        downforce = ae.v[0]; drag = ae.v[1];
        kinRes = ar.v[1]; explRes = ar.v[2]; recharge = ar.v[3];
        maxSpd = baseSpeed;
        if (ch.shape == Catalog.SH_JET) { latGrip *= 0.5f; tireSurf[0] *= 0.7f; }   // alto, com a frente leve: pouquíssima aderência
        maxHp *= pilotArmor; maxSpd *= pilotSpeed;   // atributos do piloto
    }

    float pilotSpeed = 1f, pilotArmor = 1f, pilotWeapon = 1f;
    void setPilot(int p) {
        if (p < 0 || p >= Pilots.ALL.length) return;
        Pilots.Pilot pi = Pilots.ALL[p];
        pilotSpeed = pi.speedMul(); pilotArmor = pi.armorMul(); pilotWeapon = pi.weaponMul();
        setLoadout(lo);
    }

    /** Munição concedida a cada volta (inclusive a primeira). */
    int lapAmmo(int slot) {
        int w = lo.weapon[slot];
        return w < 0 ? 0 : Catalog.ammoFor(slot, w, lo.wlvl[slot]);
    }

    void refill(Catalog.Planet pl) {
        hp = maxHp; alive = true; heat = 0; overheated = false;
        for (int c = 0; c <= 2; c++) ammo[c] = lapAmmo(c);
        int u = lo.weapon[3];
        utilMax = u < 0 ? 0 : Catalog.WEAPONS[3][u].ammo + Catalog.wAmmoBonus(3, lo.wlvl[3]);
        util = utilMax;
    }

    float speed() { return (float) Math.hypot(vx, vy); }

    /** Aplica dano com resistências. Retorna dano efetivo. */
    float damage(float amt, int kind, float ignoreKinPct) {
        if (!alive || invuln > 0) return 0;
        float res = kind == KIN ? kinRes * (1f - ignoreKinPct) : kind == EXPL ? explRes : kind == ENERGY ? kinRes * 0.5f : 0f;
        float d = amt * (1f - res);
        hp -= d;
        if (local) selfDmg += d;
        return d;
    }

    void place(float px, float py, float heading) {
        x = px; y = py; z = 0; vz = 0; yaw = heading; vx = vy = 0; pyaw = Float.NaN; steer = 0; climb = 0; grounded = true; fell = false; overWall = false; fallOut = false;
        slickT = empT = nitroT = boostT = spinT = burnT = 0; nitroLvl = 0;
        drifting = false; driftT = 0f; driftShow = 0f; firstLaps = 0; wasOil = false; rail = 0f;
        pitch = ppitch = ipitch = 0f; inLoop = loopFail = onScrew = onTL = false;
    }

    private float rail, railX, railY;   // encostado na mureta: tempo desde o último toque e a direção (para fora da pista)

    private void tickTimers(float dt) {
        if (invuln > 0) invuln -= dt;
        if (shieldT > 0) shieldT -= dt;
        if (empT > 0) empT -= dt;
        if (slickT > 0) slickT -= dt;
        if (burnT > 0) { burnT -= dt; damage(14f * dt, FIRE, 0); }
        if (nitroT > 0) { nitroT -= dt; if (nitroT <= 0) nitroLvl = 0; }
        if (boostT > 0) boostT -= dt;
        for (int i = 0; i < 4; i++) if (cd[i] > 0) cd[i] -= dt;
        sinceShot += dt;
        if (sinceShot > 0.5f) { streak = 0; barrelHeat = Math.max(0f, barrelHeat - dt / 5f); }   // volta ao normal em 5 s
        spinV += ((cd[0] > 0 ? 30f : 0f) - spinV) * Math.min(1f, dt * 5f); spinA += spinV * dt;
        heat = Math.max(0f, heat - 0.38f * recharge * dt);
        if (overheated && heat < 0.35f) overheated = false;
        if (util < utilMax) util = Math.min(utilMax, util + 0.035f * dt / Catalog.wCdMul(lo.wlvl[3]));
    }

    /** Um passo de física. */
    void update(float dt, Track tr, Catalog.Planet pl, boolean canDrive) {
        final boolean hover = ch.hover;
        float g = 26f * pl.gravity;
        if (tr.globe) { stepGlobe(dt, tr, g, canDrive); return; }
        if (inLoop) { tickTimers(dt); if (onTL) stepTL(dt, tr, g); else if (onScrew) stepScrew(dt, tr, g); else stepLoop(dt, tr, g); return; }   // na fita o carro só segue a trajetória
        tr.project(x, y, idx, pr);
        idx = pr.idx;
        int zone = tr.zoneAt(idx);
        float lv = tr.kind == 3 ? tr.rampZ[idx] : 0f;   // pista de dois níveis: as alturas de referência são relativas ao nível da laje
        float gz = overWall && !grounded ? -100f : tr.groundZ(pr);   // fora dos limites (por cima da mureta) não existe chão
        surface = zone;
        if (z <= gz + 0.05f) {
            if (!grounded) land(gz);
            grounded = true;
        } else if (grounded) {
            grounded = false;
            vz = Math.max(0f, climb);
        }

        tickTimers(dt);

        float fx = (float) Math.cos(yaw), fy = (float) Math.sin(yaw);
        float vf = vx * fx + vy * fy;
        wheelA += vf * dt / 0.55f;   // giro das rodas da locomotiva: mais de 2x o rolamento real, para o giro ser bem visível
        final float vf0 = vf;   // velocidade para a frente antes dos comandos (a derrapagem conserva o resto do movimento)

        // superfície
        float gripMul = 1f, spdMul = 1f, longMul = 1f, pen = 1f - terr, hurt = 1.28f - .8f * terr;   // terreno: menos perda na lama e no ácido, mais aderência no gelo e menos dano do piso
        boolean slick = slickT > 0;
        switch (zone) {
            case Track.ICE: gripMul = hover ? 0.8f : 0.45f * tireSurf[1] * (.86f + .4f * terr); longMul = hover ? 1f : Math.max(0.4f, tireSurf[1]); break;
            case Track.MUD: gripMul = tireSurf[2] * (.93f + .2f * terr); spdMul = 1f - 0.28f * pen; longMul = 0.85f + 0.15f * tireSurf[2]; break;
            case Track.OIL: if (!hover) slick = true; break;
            case Track.ACID: if (!hover && grounded) { damage(9f * hurt * dt, ENV, 0); spdMul = 1f - 0.12f * pen; } break;
            case Track.LAVA: if (!hover && grounded) { damage(15f * hurt * pl.heat * dt, ENV, 0); } break;
            case Track.BOOST: if (grounded) boostT = Math.max(boostT, 1.1f); break;
            case Track.MAG: spdMul = 1.2f; break;
            default: break;
        }
        if (hover && slick) slick = false;
        launched = grounded && launch(tr, g, dt);
        if (pl.gravity < 1f) { /* deserto: areia leve */ }

        float top = maxSpd;
        if (boostT > 0) top *= 1.28f;
        if (nitroT > 0) top *= 1f + nitroMult * nitroK();
        if (empT > 0) top *= 0.5f;
        top *= spdMul * aiSpeedScale;

        if (!canDrive) { throttle = 0; brake = 0; steer = 0; vx = 0; vy = 0; vf = 0; } // largada: parado no grid
        boolean spinning = spinT > 0;
        if (spinning) { spinT -= dt; yaw += slickSpin * dt; }

        if (grounded) {
            float acc = accel * longMul * nitroAcc() * (boostT > 0 ? 1.8f : 1f) * (empT > 0 ? 0.6f : 1f);
            if (throttle > 0 && !spinning) {
                float r = Math.max(0f, vf / top);
                float a = acc * throttle * (1f - r * r * r);
                if (vf < top) vf += a * dt;
            }
            if (brake > 0) {
                if (vf > 0.5f) vf = Math.max(0f, vf - brakeDecel * brake * dt * (slick ? 0.3f : Math.max(0.35f, gripMul)));
                else if (!spinning) vf = Math.max(-14f, vf - acc * 0.7f * dt);
            }
            if (throttle <= 0 && brake <= 0) vf *= (1f - 0.45f * dt);
            vf *= (1f - (0.04f + 0.06f * drag) * dt);
            // velocidade lateral separada
            float latX = vx - fx * (vx * fx + vy * fy), latY = vy - fy * (vx * fx + vy * fy);
            // direção
            float speedRatio = Math.min(1.5f, Math.abs(vf) / Math.max(1f, top));
            float dForce = downforce * speedRatio * speedRatio;
            float total = latGrip * gripMul + dForce + antiRoll * 0.25f * (hover ? 1f : 0.6f);
            if (slick) total = 0.05f;
            // derrapagem (todas as pistas): a trajetória tem inércia; o quanto o carro escorrega depende do pneu e do piso
            // (gelo/lama/óleo já entram em gripMul; no asfalto vale o pneu: Slick/Mag-Grip aderem mais que Off-Road/Mud). Hover adere mais.
            float slide = hover ? 0.7f : 0.5f;
            if (zone != Track.ICE && zone != Track.MUD && zone != Track.OIL) slide *= Math.max(0.55f, tireSurf[0]);
            if (brake > 0 && vf > top * 0.3f) slide *= 0.85f;                       // frear forte na curva tira aderência
            if (throttle > 0 && Math.abs(steer) > 0.7f && vf > top * 0.8f) slide *= 0.9f;   // potência + volante a fundo
            if (ch.shape == Catalog.SH_JET) {   // centro de gravidade alto: tomba o peso para fora ao esterçar em velocidade
                slide *= 1f - 0.45f * Math.min(1f, Math.abs(steer)) * Math.min(1f, speedRatio * 1.3f);
                if (Math.abs(steer) > 0.85f && vf > top * 0.75f && !spinning) yaw += steer * 0.5f * dt;   // a traseira "solta"
            }
            if (!slick) total = Math.max(0.12f, total * slide);
            drifting = lateralSlip > 5f && vf > 8f;   // (só indicador: há derrapagem)
            float tr0 = turn * steer * Math.min(1f, Math.abs(vf) / 9f) * (vf >= 0 ? 1f : -1f) / (1f + 0.45f * speedRatio);
            if (brake > 0 && vf > top * 0.4f) tr0 *= 1f + turnIn;
            if (!spinning) yaw += tr0 * dt;
            // bico contra a mureta: parado, o volante não vira o carro, e quem o vira é a reação da mureta quando ele acelera
            // (para o lado do volante ou, sem volante, para o sentido da pista)
            boolean nose = false;
            if (rail > 0f) {
                rail -= dt; float in = fx * railX + fy * railY, slow = 1f - Math.abs(vf) / 10f;
                if (throttle > 0f && !spinning && in > .2f && slow > 0f) {
                    float to = Math.abs(steer) > .25f ? Math.signum(steer) : Math.signum(wrapAngle(tr.headingAt(idx) - (float) Math.atan2(railY, railX)));
                    yaw += to * (1.9f + .35f * turn) * throttle * slow * dt; nose = true;
                }
            }
            float bk = tr.bankSgn != 0 && z > lv - 0.5f ? tr.bank[idx] : 0f;
            float assist = 0f;
            if (bk > 0.01f) {
                // contramão: o carro virado contra o sentido da pista vê a curva ao contrário (sinal da curvatura e direção-alvo invertidos)
                float rel = wrapAngle(yaw - tr.headingAt(idx)), dirf = Math.cos(rel) >= 0f ? 1f : -1f;
                assist = dirf * tr.curv[idx] / Math.max(0.3f, 1f - tr.curv[idx] * pr.d) * vf * dt * bk; yaw += assist;
                if (Math.abs(steer) < 0.05f && !spinning && !nose) { float err = dirf > 0f ? rel : wrapAngle(rel - (float) Math.PI); yaw -= err * Math.min(1f, 3f * dt * bk); } }   // a curva inclinada gira o carro sozinha (raio da faixa em que está)
            fx = (float) Math.cos(yaw); fy = (float) Math.sin(yaw);
            // recompõe velocidade: componente frontal + lateral que decai
            float k = Math.max(0.05f, Math.min(0.95f, total * dt * 8f));
            float oldLatX = latX, oldLatY = latY;
            if (assist != 0f) { float ca = (float) Math.cos(assist), sa = (float) Math.sin(assist); oldLatX = latX * ca - latY * sa; oldLatY = latX * sa + latY * ca; }   // a inclinação gira também a trajetória
            // lateral relativa à nova direção: tudo que não é "frente nova"
            float nvx = fx * vf + oldLatX, nvy = fy * vf + oldLatY;
            if (bk <= 0.01f) { nvx = vx + fx * (vf - vf0); nvy = vy + fy * (vf - vf0); }   // a trajetória não gira junto com o carro (inércia); na curva inclinada vale o modelo da pista
            float dotF = nvx * fx + nvy * fy;
            float lx = nvx - fx * dotF, ly = nvy - fy * dotF;
            lateralSlip = (float) Math.hypot(lx, ly);
            vx = fx * dotF + lx * (1f - k);
            vy = fy * dotF + ly * (1f - k);
            if (bk > 0.01f) {   // sem a velocidade ideal o carro escorrega: rápido demais sobe para a borda, devagar demais desce
                float kap = tr.curv[idx], need = vf * vf * tr.bankK, have = g * (Track.BANK_H / (2f * tr.halfW));
                float er = need / have - 1f; er -= Math.max(-0.15f, Math.min(0.15f, er));   // faixa ±15% (≈ ±7% de velocidade) sem escorregar
                float a = er * have * bk * 2.2f, on = kap >= 0f ? -1f : 1f;
                if (a < 0f) { float hold = .3f * acc, fast = Math.max(0f, Math.min(1f, (Math.abs(vf) - 5f) / 9f)); a = -Math.min(-a, hold + Math.max(0f, -a - hold) * fast); }   // devagar os pneus seguram o carro na inclinação: a descida puxa sempre menos que o motor e a ré
                vx += tr.nx[idx] * on * a * dt; vy += tr.ny[idx] * on * a * dt;
            }
            if (lateralSlip > 6f && speed() > 14f) util = Math.min(utilMax, util + 0.16f * dt);
            // limite
            float sp = speed();
            if (sp > top * 1.04f && !launched) { float s = Math.max(top * 1.04f, sp - 40f * dt) / sp; vx *= s; vy *= s; }
        } else {
            // no ar não há tração nem motor que empurre: rodas soltas e carroceria contra o vento freiam o carro rápido
            float s = (float) Math.exp(-AIR_DRAG * dt);
            vx *= s; vy *= s;
            lateralSlip = 0;
            if (ch.shape == Catalog.SH_JET && canDrive) {   // caça: as superfícies de controle funcionam no ar e o volante curva o voo
                float w = steer * .45f * dt, cw = (float) Math.cos(w), sw = (float) Math.sin(w), ox = vx; vx = ox * cw - vy * sw; vy = ox * sw + vy * cw; yaw += w;
            }
        }

        if (wantJet) { wantJet = false; useJets(); }
        if (wantNitro) { wantNitro = false; useNitro(); }

        // looping: qualquer carro que cruze o pé da fita é levado por ela
        if (tr.loopIdx >= 0 && grounded && alive && !loopFail && canDrive) {
            tryEnterLoop(tr, dt, g);
            if (inLoop) return;
        }

        if (tr.screwIdx >= 0 && grounded && alive && !loopFail && canDrive) {
            tryEnterScrew(tr, dt, g);
            if (inLoop) return;
        }

        if (tr.kind == 3 && grounded && alive && !loopFail && canDrive) {   // pista de dois níveis: o fim de cada reta é a entrada de uma transição
            tryEnterTL(tr, dt, g);
            if (inLoop) return;
        }

        // integra
        x += vx * dt; y += vy * dt;
        if (!grounded) {
            vz -= g * dt;
            z += vz * dt;
            if (loopFail) pitch += 5f * dt;   // caiu da fita: tomba até o chão
            if (z <= gz && vz < 0) { land(gz); grounded = true; }
        } else {
            float prevZ = z;
            tr.project(x, y, idx, pr);
            float ngz = tr.groundZ(pr);
            if (ngz < z - 0.05f && ngz < -50f) { grounded = false; vz = Math.max(0f, climb); }
            else if (ngz < z - 0.3f && z > lv - 0.5f) { grounded = false; vz = Math.max(0f, climb); }   // crista do morro: decola
            else { z = ngz; climb = dt > 0 ? (ngz - prevZ) / dt : 0f; if (climb < 0) climb = 0; }
        }
        if (grounded && z > lv - 0.5f) climbDecay(dt);
        if (alive && (z < lv - 7f || (overWall && z < lv - 1.2f))) { fell = true; hp = 0; }

        // paredes
        tr.project(x, y, idx, pr);
        idx = pr.idx;
        float lim = tr.halfW - 1.3f;
        // saltando bem acima da mureta (rampa) o carro passa por cima dela; se cruzar a borda, cai para fora do circuito
        boolean high = !grounded && !loopFail && !inLoop && z > tr.wallTop(idx) + 0.25f;
        if (grounded) overWall = false;
        else if (high && Math.abs(pr.d) > tr.halfW + 0.2f) overWall = true;
        else if (overWall && Math.abs(pr.d) <= tr.halfW) overWall = false;   // voltou para cima da pista
        boolean wallsHere = !tr.open[tr.wrap(idx)] && z > lv - 1f && !loopFail && !high && !overWall;
        if (wallsHere && Math.abs(pr.d) > lim) {
            float sgn = pr.d > 0 ? 1f : -1f;
            float onx = tr.nx[idx] * sgn, ony = tr.ny[idx] * sgn;
            float over = Math.abs(pr.d) - lim;
            x -= onx * over; y -= ony * over;
            float vOut = vx * onx + vy * ony; rail = .2f; railX = onx; railY = ony;
            if (vOut > 0) {
                float sp = Math.max(1f, speed());
                float sin = vOut / sp;
                if (sin > 0.866f) { // > 60°
                    if (sp > 8f) damage(vOut * 0.7f, KIN, 0);
                    vx -= 1.2f * vOut * onx; vy -= 1.2f * vOut * ony;
                    vx *= 0.5f; vy *= 0.5f;
                } else {
                    vx -= vOut * onx; vy -= vOut * ony;
                    float s = 1f - 0.18f * sin;
                    vx *= s; vy *= s;
                    if (sin > 0.4f) damage(vOut * 0.12f, KIN, 0);
                }
            }
        }
        if (grounded && zone != Track.GAP && zone != Track.RAMP && z > lv - 0.5f && !loopFail && !tr.inLoopZone(idx)) lastSafe = idx;

        // progresso
        float d = pr.idxF - lastF;
        if (d > tr.n / 2f) d -= tr.n; else if (d < -tr.n / 2f) d += tr.n;
        progress += d; lastF = pr.idxF;
        yaw = wrapAngle(yaw);
    }


    // ---------------------------------------------------------------- Globo da Morte
    static final float GLOBE_R = 12f;
    float gpx, gpy, gpz, ghx, ghy, ghz, gvx, gvy, gvz;   // posição (relativa ao centro), direção e velocidade
    boolean gOn = true, globeCrash;
    float gAng;

    void globeReset() {
        gpx = 0; gpy = 0; gpz = -GLOBE_R; ghx = 1; ghy = 0; ghz = 0; gvx = gvy = gvz = 0; gOn = true; globeCrash = false;
        pyaw = Float.NaN; vx = vy = 0; vz = 0; grounded = true; fell = false;
    }

    private void globeWorld(Track tr) { x = tr.px[0] + gpx; y = tr.py[0] + gpy; z = GLOBE_R + gpz; }

    /** Esfera: o carro roda por dentro, com o teto voltado para o centro; perde o contato se v²/R < g·z/R. */
    private void stepGlobe(float dt, Track tr, float g, boolean canDrive) {
        final float R = GLOBE_R;
        if (invuln > 0) invuln -= dt;
        if (wantNitro) { wantNitro = false; useNitro(); }
        if (!canDrive) { throttle = 0; brake = 0; steer = 0; gvx = gvy = gvz = 0; globeWorld(tr); return; }
        float top = maxSpd * (nitroT > 0 ? 1f + nitroMult * nitroK() : 1f) * (boostT > 0 ? 1.28f : 1f);
        if (gOn) {
            float nx = gpx / R, ny = gpy / R, nz = gpz / R;
            // gravidade tangencial
            gvx += g * nz * nx * dt; gvy += g * nz * ny * dt; gvz += (-g + g * nz * nz) * dt;
            float sp = (float) Math.sqrt(gvx * gvx + gvy * gvy + gvz * gvz);
            float dx = sp > 0.5f ? gvx / sp : ghx, dy = sp > 0.5f ? gvy / sp : ghy, dz = sp > 0.5f ? gvz / sp : ghz;
            if (throttle > 0) {
                float a = accel * throttle * nitroAcc() * (1f - (float) Math.pow(Math.min(1.2f, sp / top), 3));
                if (sp < top) { gvx += dx * a * dt; gvy += dy * a * dt; gvz += dz * a * dt; }
            }
            if (brake > 0 && sp > 0.5f) { float f = Math.max(0f, 1f - brakeDecel * brake * dt / sp); gvx *= f; gvy *= f; gvz *= f; }
            float drag0 = 1f - (0.03f + 0.04f * drag) * dt;
            gvx *= drag0; gvy *= drag0; gvz *= drag0;
            // esterço: gira a velocidade em torno do teto do carro (−n)
            sp = (float) Math.sqrt(gvx * gvx + gvy * gvy + gvz * gvz);
            float ratio = Math.min(1.5f, sp / Math.max(1f, top));
            float om = turn * steer * Math.min(1f, sp / 9f) / (1f + 0.45f * ratio) * dt;
            if (Math.abs(om) > 1e-5f && sp > 0.5f) {
                float ux = -nx, uy = -ny, uz = -nz, c0 = (float) Math.cos(om), s0 = (float) Math.sin(om);
                float cx = uy * gvz - uz * gvy, cy = uz * gvx - ux * gvz, cz = ux * gvy - uy * gvx;
                gvx = gvx * c0 + cx * s0; gvy = gvy * c0 + cy * s0; gvz = gvz * c0 + cz * s0;
            }
            // avança e recoloca na esfera
            gpx += gvx * dt; gpy += gvy * dt; gpz += gvz * dt;
            float l = (float) Math.sqrt(gpx * gpx + gpy * gpy + gpz * gpz);
            gpx *= R / l; gpy *= R / l; gpz *= R / l;
            nx = gpx / R; ny = gpy / R; nz = gpz / R;
            float vn = gvx * nx + gvy * ny + gvz * nz;
            gvx -= vn * nx; gvy -= vn * ny; gvz -= vn * nz;
            sp = (float) Math.sqrt(gvx * gvx + gvy * gvy + gvz * gvz);
            if (sp > 0.3f) { ghx = gvx / sp; ghy = gvy / sp; ghz = gvz / sp; }
            else { float hn = ghx * nx + ghy * ny + ghz * nz; ghx -= hn * nx; ghy -= hn * ny; ghz -= hn * nz; float hl = (float) Math.sqrt(ghx * ghx + ghy * ghy + ghz * ghz); if (hl > 1e-4f) { ghx /= hl; ghy /= hl; ghz /= hl; } }
            // contato: força normal v²/R − g·z/R
            if (sp > 1f && sp * sp / R - g * gpz / R < 0f) gOn = false;
        } else {
            gvz -= g * dt;
            gpx += gvx * dt; gpy += gvy * dt; gpz += gvz * dt;
            float l = (float) Math.sqrt(gpx * gpx + gpy * gpy + gpz * gpz);
            if (l >= R) {
                float nx = gpx / l, ny = gpy / l, nz = gpz / l;
                gpx = nx * R; gpy = ny * R; gpz = nz * R;
                float vn = gvx * nx + gvy * ny + gvz * nz;
                if (vn > 17f) globeCrash = true;
                gvx -= vn * nx; gvy -= vn * ny; gvz -= vn * nz;
                gOn = true;
            }
        }
        float hs = (float) Math.sqrt(gvx * gvx + gvy * gvy + gvz * gvz);
        vx = hs; vy = 0f; vz = 0f;   // só para o velocímetro
        yaw = (float) Math.atan2(ghy, ghx);
        grounded = gOn;
        globeWorld(tr);
    }

    /** Faixa de impulso antes do looping e do parafuso: quem chega embalado, mesmo num carro pesado, ganha a velocidade que a fita pede. */
    private boolean launched;
    private boolean launch(Track tr, float g, float dt) {
        int i = tr.kind == 0 || tr.kind == 1 || tr.kind == 3 ? tr.ribbonAhead(idx) : -1; if (i < 0 || throttle <= 0f) return false;
        float dist = -((x - tr.px[i]) * tr.tx[i] + (y - tr.py[i]) * tr.ty[i]), v = vx * tr.tx[i] + vy * tr.ty[i], need = 1.05f * (tr.kind == 3 ? Track.tlVmin(g) : i == tr.loopIdx ? Track.loopVmin(g) : Track.screwVmin(g, tr.screwTurns));
        if (dist <= 0f || v < 14f || v >= need) return false;
        float a = Math.min(45f, (need * need - v * v) / (2f * Math.max(1.5f, dist - 1f))) * dt; vx += tr.tx[i] * a; vy += tr.ty[i] * a; return true;
    }

    // ---------------------------------------------------------------- looping
    /**
     * Posição na fita: círculo vertical de raio R no plano da reta, com o centro da fita deslocando-se para o lado
     * (hélice de uma largura de pista por volta). O carro mantém a posição lateral com que entrou (loopLat).
     */
    private void loopPos(Track tr, float th) {
        int i = tr.loopIdx;
        float R = Track.LOOP_R, lat = loopLat + tr.loopDir * Track.loopLat(th);
        float s = R * (float) Math.sin(th);
        x = tr.px[i] + tr.tx[i] * s + tr.nx[i] * lat;
        y = tr.py[i] + tr.ty[i] * s + tr.ny[i] * lat;
        z = R * (1f - (float) Math.cos(th));
        yaw = (float) Math.atan2(tr.ty[i], tr.tx[i]);
        pitch = th;
    }

    /** Entra na fita ao cruzar o pé do looping, em qualquer ponto da largura da pista. */
    private void tryEnterLoop(Track tr, float dt, float g) {
        int i = tr.loopIdx;
        float dx = x - tr.px[i], dy = y - tr.py[i];
        float rel = dx * tr.tx[i] + dy * tr.ty[i], lat = dx * tr.nx[i] + dy * tr.ny[i];
        float fwd = vx * tr.tx[i] + vy * tr.ty[i];
        if (fwd < 3f || Math.abs(lat) > tr.halfW) return;
        if (rel > 1.5f || rel < -fwd * dt - 0.5f) return;   // cruza o pé do looping neste passo
        loopLat = Math.max(-10f, Math.min(10f, lat));
        inLoop = true; loopTh = 0f; loopV = grip(speed(), Track.loopVmin(g));
        loopPos(tr, 0f);
        vz = 0f; grounded = false;
    }

    /** Quem chega ao pé da fita a menos de 15% da velocidade mínima passa raspando; abaixo disso, cai. */
    private static float grip(float v, float min) { return v < min && v >= .85f * min ? min * 1.005f : v; }
    private void stepLoop(float dt, Track tr, float g) {
        final float R = Track.LOOP_R;
        wantNitro = wantJet = false;
        float th = loopTh, cs = (float) Math.cos(th);
        float ld = Track.loopLatD(th), kap = R / (R * R + ld * ld);   // curvatura da hélice
        float v2 = loopV * loopV - 2f * g * R * (1f - cs);
        // perde o contato quando a força normal v²·κ + g·cosθ chega a zero; ou para por falta de energia
        if (v2 <= 4f || v2 * kap + g * cs < 0f) { detachLoop(tr, Math.max(0f, v2)); return; }
        float v = (float) Math.sqrt(v2);
        th += v / (float) Math.sqrt(R * R + ld * ld) * dt;
        int i = tr.loopIdx;
        if (th >= 2f * (float) Math.PI) {   // completou: sai na reta paralela, uma largura de pista ao lado, com a velocidade que sobrou
            float lat = loopLat + tr.loopDir * Track.LOOP_SHIFT;
            x = tr.px[i] + tr.nx[i] * lat; y = tr.py[i] + tr.ny[i] * lat;
            yaw = (float) Math.atan2(tr.ty[i], tr.tx[i]);
            inLoop = false; loopDone = true; rodeScrew = false; loopTh = 0f;
            z = 0f; pitch = 0f; grounded = true; vz = 0f; climb = 0f;
            vx = tr.tx[i] * v; vy = tr.ty[i] * v;
            return;
        }
        loopTh = th;
        loopPos(tr, th);
        vx = tr.tx[i] * v; vy = tr.ty[i] * v;   // só para o velocímetro
    }

    /** Sem contato: o carro sai tangente à fita, com a velocidade que tinha, e cai. */
    private void detachLoop(Track tr, float v2) {
        int i = tr.loopIdx;
        final float R = Track.LOOP_R;
        float th = loopTh, v = (float) Math.sqrt(v2);
        float ld = Track.loopLatD(th) * tr.loopDir, h = (float) Math.sqrt(R * R + ld * ld);
        float f = R * (float) Math.cos(th) / h, l = ld / h, u = R * (float) Math.sin(th) / h;   // ao longo da reta, de lado, para cima
        vx = (tr.tx[i] * f + tr.nx[i] * l) * v;
        vy = (tr.ty[i] * f + tr.ny[i] * l) * v;
        vz = v * u;
        inLoop = false; grounded = false; loopFail = true; pitch = th;
        lastSafe = tr.loopExit;
    }

    // ---------------------------------------------------------------- parafuso
    private final float[] sf = new float[9];

    private void screwPos(Track tr, float sx_) {
        int i = tr.screwIdx;
        Track.screwFrame(sx_, loopLat, tr.screwDir, tr.screwTurns, sf);
        x = tr.px[i] + tr.tx[i] * sf[0] + tr.nx[i] * sf[1];
        y = tr.py[i] + tr.ty[i] * sf[0] + tr.ny[i] * sf[1];
        z = sf[2];
        yaw = (float) Math.atan2(tr.ty[i], tr.tx[i]);
    }

    private void tryEnterScrew(Track tr, float dt, float g) {
        int i = tr.screwIdx;
        float dx = x - tr.px[i], dy = y - tr.py[i];
        float rel = dx * tr.tx[i] + dy * tr.ty[i], lat = dx * tr.nx[i] + dy * tr.ny[i];
        float fwd = vx * tr.tx[i] + vy * tr.ty[i];
        if (fwd < 3f || Math.abs(lat) > tr.halfW) return;
        if (rel > 1.5f || rel < -fwd * dt - 0.5f) return;
        loopLat = Math.max(-10f, Math.min(10f, lat));
        inLoop = true; onScrew = true; screwX = 0f; loopV = grip(speed(), Track.screwVmin(g, tr.screwTurns));
        screwPos(tr, 0f);
        vz = 0f; grounded = false;
    }

    /** Velocidade² na posição s do parafuso: sobe perdendo um pouco e recupera na descida (o motor segue puxando). */
    private float screwV2(Fita f, float s, float g) { return loopV * loopV - 2f * g * Track.SCREW_CLIMB * f.height(s); }

    private void stepScrew(float dt, Track tr, float g) {
        wantNitro = wantJet = false;
        Fita f = Track.screw(tr.screwTurns); float s = screwX, v2 = screwV2(f, s, g);
        if (v2 <= 16f || f.press(s, v2, g) < 0f) { detachScrew(tr, Math.max(0f, v2)); return; }
        float v = (float) Math.sqrt(v2);
        s += v * dt;
        int i = tr.screwIdx;
        if (s >= f.len) {   // completou: segue na mesma reta, na mesma posição lateral
            float o = f.adv + s - f.len;
            x = tr.px[i] + tr.tx[i] * o + tr.nx[i] * loopLat; y = tr.py[i] + tr.ty[i] * o + tr.ny[i] * loopLat;
            yaw = (float) Math.atan2(tr.ty[i], tr.tx[i]);
            inLoop = false; onScrew = false; loopDone = rodeScrew = true; screwX = 0f;
            z = 0f; pitch = 0f; grounded = true; vz = 0f; climb = 0f;
            vx = tr.tx[i] * v; vy = tr.ty[i] * v;
            return;
        }
        screwX = s;
        screwPos(tr, s);
        vx = tr.tx[i] * v; vy = tr.ty[i] * v;
    }

    private void detachScrew(Track tr, float v2) {
        int i = tr.screwIdx;
        float v = (float) Math.sqrt(v2);
        Track.screwFrame(screwX, loopLat, tr.screwDir, tr.screwTurns, sf);
        vx = (tr.tx[i] * sf[3] + tr.nx[i] * sf[4]) * v;
        vy = (tr.ty[i] * sf[3] + tr.ny[i] * sf[4]) * v;
        vz = sf[5] * v;
        inLoop = false; onScrew = false; grounded = false; loopFail = true; pitch = 0f;
        lastSafe = tr.screwExit;
    }

    // ---------------------------------------------------------------- pista de dois níveis: meio-parafuso + meio-looping
    private final float[] tf = new float[12];

    private void tlPlace(Track tr, float q) {
        Track.tlFrame(tlB, q, loopLat, tf);
        x = tf[0]; y = tf[1]; z = tf[2];
        yaw = tf[3] >= 0f ? 0f : (float) Math.PI;   // sentido em planta (só para os efeitos; o desenho usa o quadro T/U/W)
    }

    /** Entra na transição ao cruzar o último ponto de uma das duas retas, em qualquer ponto da largura da pista. */
    private void tryEnterTL(Track tr, float dt, float g) {
        for (int b = 0; b < 2; b++) {
            int i = tr.tlEntry[b];
            if (i < 0) continue;
            float dx = x - tr.px[i], dy = y - tr.py[i];
            float rel = dx * tr.tx[i] + dy * tr.ty[i], lat = dx * tr.nx[i] + dy * tr.ny[i];
            float fwd = vx * tr.tx[i] + vy * tr.ty[i];
            if (fwd < 3f || Math.abs(lat) > tr.halfW || Math.abs(z - tr.rampZ[i]) > 2f) continue;
            if (rel > 1.5f || rel < -fwd * dt - 0.5f) continue;
            loopLat = Math.max(-10f, Math.min(10f, lat));
            inLoop = true; onTL = true; tlB = b == 1; screwX = 0f; loopV = grip(speed(), Track.tlVmin(g));
            tlPlace(tr, 0f);
            vz = 0f; grounded = false;
            return;
        }
    }

    /**
     * Um passo na transição: a velocidade de entrada é mantida (os trilhos seguram o carro; as retas são o teste de velocidade máxima e as
     * transições não somam nem tiram nada). Só o contato conta: a curva da fita precisa apertar o carro contra o piso (Track.tlPress ≥ 0).
     */
    private void stepTL(float dt, Track tr, float g) {
        wantNitro = wantJet = false;
        float q = screwX, v = loopV;
        if (Track.tlPress(tlB, q, v, g) < 0f) { detachTL(tr, q, v); return; }
        q += v * dt;
        wheelA += v * dt / 0.55f;
        int e = tr.tlEntry[tlB ? 1 : 0];
        float f = e + Math.min(q, Track.TL_Q) / Track.SPACING, d = f - lastF;   // progresso: uma amostra a cada 3 m de q
        if (d > tr.n / 2f) d -= tr.n; else if (d < -tr.n / 2f) d += tr.n;
        progress += d; lastF = f;
        if (lastF >= tr.n) lastF -= tr.n;
        idx = tr.wrap(Math.round(f));
        if (q >= Track.TL_Q) {   // completou: sai na reta seguinte, na mesma posição lateral, com a velocidade que entrou
            int ex = tr.tlExit[tlB ? 1 : 0];
            x = tr.px[ex] + tr.nx[ex] * loopLat; y = tr.py[ex] + tr.ny[ex] * loopLat; z = tr.rampZ[ex];
            yaw = (float) Math.atan2(tr.ty[ex], tr.tx[ex]);
            inLoop = false; onTL = false; loopDone = true; screwX = 0f;
            pitch = 0f; grounded = true; vz = 0f; climb = 0f; idx = ex; lastF = ex;
            vx = tr.tx[ex] * v; vy = tr.ty[ex] * v;
            return;
        }
        screwX = q;
        tlPlace(tr, q);
        Track.tlFrame(tlB, q, 0f, tf);
        vx = (tf[3] >= 0f ? 1f : -1f) * v; vy = 0f;   // só para o velocímetro e a câmera: sentido da planta
    }

    /** Sem contato: o carro sai tangente à fita com a velocidade que tinha e cai. */
    private void detachTL(Track tr, float q, float v) {
        Track.tlFrame(tlB, q, loopLat, tf);
        vx = tf[3] * v; vy = tf[4] * v; vz = tf[5] * v;
        inLoop = false; onTL = false; grounded = false; loopFail = true; pitch = 0f;
    }

    /** Arrasto no ar (1/s): num salto típico de rampa (~1,5 s no ar) o carro perde cerca de 30% da velocidade antes de pousar. */
    static float AIR_DRAG = 0.25f;

    private void climbDecay(float dt) { if (z <= 0.01f) climb *= Math.max(0f, 1f - 8f * dt); }

    static float wrapAngle(float a) {
        while (a > Math.PI) a -= 2 * Math.PI;
        while (a < -Math.PI) a += 2 * Math.PI;
        return a;
    }

    private void land(float gz) {
        float impact = Math.abs(vz);
        if (vz < -2f) {
            float ret = 0.65f + (0.98f - 0.65f) * damp;
            float sev = Math.min(1f, impact / 14f);
            float keep = 1f - (1f - ret) * sev;
            vx *= keep; vy *= keep;
            if (impact > 16f) damage((impact - 16f) * (1.2f - damp) * 2.5f, ENV, 0);
        }
        vz = 0; z = Math.max(gz, z < gz ? gz : z);
        if (gz > -50f) z = gz;
    }

    /** Aciona o nitro. Com um nitro em andamento, outro toque ACUMULA o 2º (até 2): +50% no incremento de velocidade e +50% de duração. */
    boolean useNitro() {
        if (lo.weapon[3] != Catalog.W_NITRO || util < 1f || empT > 0 || !alive) return false;
        if (nitroT <= 0) { util -= 1f; nitroT = NITRO_T; nitroLvl = 1; return true; }
        if (nitroLvl < 2) { util -= 1f; nitroLvl = 2; nitroT = NITRO2_T; return true; }
        return false;
    }

    boolean useJets() {
        if (lo.weapon[3] != Catalog.W_JETS || util < 1f || cd[3] > 0 || !alive) return false;
        util -= 1f; cd[3] = 0.8f; vz = 13f; grounded = false; return true;
    }
}
