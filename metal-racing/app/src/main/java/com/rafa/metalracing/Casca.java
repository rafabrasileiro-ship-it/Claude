package com.rafa.metalracing;

/**
 * Física de quem roda por dentro de uma casca: a esfera do Globo da Morte e a pista-tubo. O carro é preso à parede só pela força que o aperta contra ela
 * (velocidade ao quadrado vezes a curvatura do caminho, mais a gravidade e o ar); quando essa força acaba, ele se solta e cai até bater de novo na parede.
 * Estado: c.x/y/z, velocidade c.gvx/y/z, nariz c.ghx/y/z, teto c.upx/y/z, contato c.gOn.
 */
final class Casca {
    private Casca() { }
    /** Tubo: batida de frente (m/s contra a parede) que destrói o carro e a partir de quanto ela machuca. */
    static float CRASH = 25f, HURT = 11f;
    /** Tubo: ângulo máximo do volante em relação ao eixo e pressão do ar sobre o carro (força contra a parede = DOWN x v²). */
    static float AMAX = (float) Math.toRadians(50), DOWN = .020f;
    /** Globo: batida que destrói o carro no treino; no duelo ela só machuca, conforme a força. */
    static final float CAGE = 17f;
    /** Globo: aderência de lado de um carro quase sem peso contra a parede e quanto ele aguenta de cabeça para baixo antes de se soltar (m/s²). */
    static float GRUDE = 2.5f, RASPA = 4.5f;
    /** Globo: abaixo desta velocidade, quem está perdendo a subida faz a meia-volta. */
    static float VIRA = 6f;

    private static float clamp(float v, float a) { return Math.max(-a, Math.min(a, v)); }

    /** Motor, freio, ar e pneus: mexe só na velocidade. press = força (m/s²) que aperta o carro contra a parede; cola = aderência que resta sem ela. */
    private static void wheels(Car c, float dt, float press, float cola) {
        float hx = c.ghx, hy = c.ghy, hz = c.ghz, lx = c.upy * hz - c.upz * hy, ly = c.upz * hx - c.upx * hz, lz = c.upx * hy - c.upy * hx; boolean spin = c.spinT > 0f;
        float top = top(c), acc = c.accel * c.nitroAcc() * (c.boostT > 0f ? 1.8f : 1f) * (c.empT > 0f ? .6f : 1f), vf = c.gvx * hx + c.gvy * hy + c.gvz * hz, v0 = vf;
        if (c.throttle > 0f && !spin && vf < top) { float r = Math.max(0f, vf / top); vf += acc * c.throttle * (1f - r * r * r) * dt; }
        if (c.brake > 0f) { if (vf > .5f) vf = Math.max(0f, vf - c.brakeDecel * c.brake * dt); else if (!spin) vf = Math.max(-12f, vf - acc * .7f * dt); }
        if (c.throttle <= 0f && c.brake <= 0f) vf *= 1f - .30f * dt;
        vf *= 1f - (.04f + .06f * c.drag) * dt; if (vf > top * 1.04f) vf = Math.max(top * 1.04f, vf - (vf > top * 1.6f ? 30f : 9f) * dt);
        // pneus: seguram o carro de lado até o limite da aderência, que depende da força contra a parede
        float vl = c.gvx * lx + c.gvy * ly + c.gvz * lz, hold = (Math.max(0f, press) * (c.slickT > 0f || spin ? .15f : 1.15f) + cola) * dt, dv = -clamp(vl * Math.min(1f, 11f * dt), hold);
        c.lateralSlip = Math.abs(vl); c.gvx += hx * (vf - v0) + lx * dv; c.gvy += hy * (vf - v0) + ly * dv; c.gvz += hz * (vf - v0) + lz * dv; c.wheelA += vf * dt / .55f;
    }
    static float top(Car c) { return c.maxSpd * c.aiSpeedScale * (c.boostT > 0f ? 1.28f : 1f) * (c.nitroT > 0f ? 1f + c.nitroMult * c.nitroK() : 1f) * (c.empT > 0f ? .5f : 1f); }

    private static void begin(Car c, float dt, boolean go) {
        c.tickTimers(dt); if (!go) { c.throttle = c.brake = c.steer = 0f; c.gvx = c.gvy = c.gvz = 0f; }
        if (c.wantNitro) { c.wantNitro = false; c.useNitro(); }
        if (c.wantJet) { c.wantJet = false; if (c.gOn && c.spendJets()) { c.gvx += c.upx * 13f; c.gvy += c.upy * 13f; c.gvz += c.upz * 13f; c.gOn = false; } }
    }
    /** Tira da velocidade a parte que entra na parede sem mudar a rapidez: a parede só desvia o carro. */
    private static void bend(Car c, float ex, float ey, float ez) {
        float a = norm(c.gvx, c.gvy, c.gvz), vn = c.gvx * ex + c.gvy * ey + c.gvz * ez; c.gvx -= vn * ex; c.gvy -= vn * ey; c.gvz -= vn * ez; float b = norm(c.gvx, c.gvy, c.gvz);
        if (b > .5f) { float k = a / b; c.gvx *= k; c.gvy *= k; c.gvz *= k; }
    }
    private static float norm(float x, float y, float z) { return (float) Math.sqrt(x * x + y * y + z * z); }
    /** O que o resto do jogo lê de um carro na casca. */
    private static void done(Car c) { c.vx = c.gvx; c.vy = c.gvy; c.vz = c.gvz; c.gsp = norm(c.gvx, c.gvy, c.gvz); c.yaw = (float) Math.atan2(c.ghy, c.ghx); c.grounded = c.gOn; c.surface = Track.ASPH; c.shell = true; }

    // ================================================================ globo
    static void globe(Car c, float dt, Track tr, float g, boolean go) {
        final float R = Car.GLOBE_R, cx = tr.px[0], cy = tr.py[0]; g *= Car.GLOBE_G / 26f; begin(c, dt, go);
        float ex = c.x - cx, ey = c.y - cy, ez = c.z - R, l = norm(ex, ey, ez); if (l < 1e-3f) { ez = -1f; l = 1f; } ex /= l; ey /= l; ez /= l;
        if (c.gOn && go) {
            float v2 = c.gvx * c.gvx + c.gvy * c.gvy + c.gvz * c.gvz, press = v2 / R - g * ez;
            if (press < (v2 > 36f || c.kick != 0f ? -RASPA : 0f) && v2 > 1f) c.gOn = false;
            else {
                press = Math.max(0f, press); float gn = -g * ez; c.gvx -= gn * ex * dt; c.gvy -= gn * ey * dt; c.gvz -= (g + gn * ez) * dt;   // gravidade ao longo da parede
                float vf = c.gvx * c.ghx + c.gvy * c.ghy + c.gvz * c.ghz, om = c.turn * c.steer * Math.max(.35f, Math.min(1f, Math.abs(vf) / 9f)) * (vf > -2f ? 1f : -1f) / (1f + .45f * Math.min(1.5f, Math.abs(vf) / top(c)));
                if (c.spinT > 0f) { c.spinT -= dt; om = c.slickSpin * 1.6f; c.kick = 0f; } else om = kick(c, dt, g, ex, ey, ez, (float) Math.sqrt(v2), om);
                turn(c, om * dt); wheels(c, dt, press, GRUDE); c.press = press;
                float nx = c.x + c.gvx * dt - cx, ny = c.y + c.gvy * dt - cy, nz = c.z + c.gvz * dt - R; l = norm(nx, ny, nz); ex = nx / l; ey = ny / l; ez = nz / l; bend(c, ex, ey, ez);
                c.x = cx + ex * R; c.y = cy + ey * R; c.z = R + ez * R;
            }
        }
        if (!c.gOn) {
            c.kick = 0f; c.gvz -= g * dt; float nx = c.x + c.gvx * dt - cx, ny = c.y + c.gvy * dt - cy, nz = c.z + c.gvz * dt - R; l = norm(nx, ny, nz); if (l > .01f) { ex = nx / l; ey = ny / l; ez = nz / l; } c.press = 0f; c.lateralSlip = 0f;
            if (l >= R) {
                float vn = c.gvx * ex + c.gvy * ey + c.gvz * ez; c.gvx -= vn * ex; c.gvy -= vn * ey; c.gvz -= vn * ez; c.gOn = true; c.hitV = vn; l = R;
                if (c.duel) { if (vn > 12f) c.damage((vn - 12f) * 6f, Car.ENV, 0f); } else if (vn > CAGE) c.globeCrash = true;
                float s = norm(c.gvx, c.gvy, c.gvz); if (s > 3f) { c.ghx = c.gvx / s; c.ghy = c.gvy / s; c.ghz = c.gvz / s; }   // pousa já virado para onde vai
            }
            c.x = cx + ex * l; c.y = cy + ey * l; c.z = R + ez * l;
        }
        frame(c, ex, ey, ez); done(c);
    }
    /** Quem sobe a parede e perde a força faz a meia-volta no alto, como um skatista na rampa, e desce de frente: ninguém fica parado com o nariz para cima, sem embalo nem volante. O volante escolhe o lado. */
    private static float kick(Car c, float dt, float g, float ex, float ey, float ez, float v, float om) {
        float sl = (float) Math.sqrt(Math.max(0f, 1f - ez * ez));   // inclinação da parede: 0 no fundo e no teto, 1 na altura do meio
        if (sl < .3f || c.brake > 0f || c.kick != 0f && c.ghz < 0f && v > 13f) { c.kick = 0f; return om; }
        if (c.kick == 0f) {
            if (c.ghz < .1f) return om;
            float pull = c.accel * c.nitroAcc() * (c.boostT > 0f ? 1.8f : 1f) * (c.empT > 0f ? .6f : 1f) * c.throttle; boolean weak = v < VIRA && g * c.ghz > .9f * pull;
            if (!weak && (ez < -.3f || c.ghz < .25f || Math.abs(c.steer) > .3f || climbs(v, pull, g, ez, c.ghz))) return om;
        }
        // ângulo do nariz até a descida (o rumo que leva ao fundo), positivo para o lado do volante positivo
        float lx = c.upy * c.ghz - c.upz * c.ghy, ly = c.upz * c.ghx - c.upx * c.ghz, lz = c.upx * c.ghy - c.upy * c.ghx, dx = ez * ex, dy = ez * ey, dz = ez * ez - 1f, a = (float) Math.atan2(dx * lx + dy * ly + dz * lz, dx * c.ghx + dy * c.ghy + dz * c.ghz), w = 5.4f / Math.max(1f, v / 9f);
        if (c.kick == 0f) c.kick = Math.abs(c.steer) > .15f ? Math.signum(c.steer) : a >= 0f ? 1f : -1f;
        if (a * c.kick < 0f && Math.abs(a) > 1.6f) a += 6.2831853f * c.kick;   // o volante mandou virar pelo lado mais comprido
        if (a * c.kick < w * dt) { c.kick = 0f; return a / dt; }
        return c.kick * w;
    }
    /** Velocidade no fundo do globo (m/s) com que este carro, acelerando, completa a volta na vertical. */
    static float loopSpeed(Car c, float g) { g *= Car.GLOBE_G / 26f; float v = 4f; while (v < 60f && !climbs(v, c.accel, g, -1f, 1e-4f)) v += .25f; return v; }
    /** Subindo reto a partir daqui, o carro passa pelo ponto mais alto do seu círculo sem se soltar? Conta o embalo, o motor e a gravidade. */
    private static boolean climbs(float v, float pull, float g, float ez, float hz) {
        final float R = Car.GLOBE_R, top = (float) Math.atan2(hz, ez), a = .92f * pull - .04f * v;
        for (int i = 1; i <= 6; i++) { float t = top * i / 6f, z = ez * (float) Math.cos(t) + hz * (float) Math.sin(t), q = v * v / R + 2f * a * t - 2f * g * (z - ez); if (q < 1f || q - g * z < -.8f * RASPA) return false; }
        return true;
    }
    /** Gira o nariz em torno do teto (positivo = lado do volante positivo). */
    private static void turn(Car c, float a) {
        if (Math.abs(a) < 1e-6f) return; float ca = (float) Math.cos(a), sa = (float) Math.sin(a), lx = c.upy * c.ghz - c.upz * c.ghy, ly = c.upz * c.ghx - c.upx * c.ghz, lz = c.upx * c.ghy - c.upy * c.ghx;
        c.ghx = c.ghx * ca + lx * sa; c.ghy = c.ghy * ca + ly * sa; c.ghz = c.ghz * ca + lz * sa;
    }
    /** Teto para o centro da casca e nariz de volta ao plano da parede. */
    static void frame(Car c, float ex, float ey, float ez) {
        c.upx = -ex; c.upy = -ey; c.upz = -ez; float d = c.ghx * ex + c.ghy * ey + c.ghz * ez, x = c.ghx - d * ex, y = c.ghy - d * ey, z = c.ghz - d * ez, l = norm(x, y, z);
        if (l < 1e-3f) { x = -ey; y = ex; z = 0f; l = norm(x, y, z); if (l < 1e-3f) { x = 1f; y = 0f; l = 1f; } } c.ghx = x / l; c.ghy = y / l; c.ghz = z / l;
    }
    /** Põe o carro na esfera: ângulo pol a partir do fundo, azimute az, nariz ao longo do paralelo (dir = +1 no sentido do azimute), com velocidade v. */
    static void placeGlobe(Car c, Track tr, float pol, float az, float dir, float v) {
        final float R = Car.GLOBE_R; float s = (float) Math.sin(pol), ca = (float) Math.cos(az), sa = (float) Math.sin(az), ex = s * ca, ey = s * sa, ez = -(float) Math.cos(pol);
        c.x = tr.px[0] + ex * R; c.y = tr.py[0] + ey * R; c.z = R + ez * R; c.ghx = -sa * dir; c.ghy = ca * dir; c.ghz = 0f; c.gOn = true; c.globeCrash = false; c.pyaw = Float.NaN; c.fell = false; c.hitV = c.kick = 0f;
        frame(c, ex, ey, ez); c.gvx = c.ghx * v; c.gvy = c.ghy * v; c.gvz = c.ghz * v; done(c);
    }

    // ================================================================ tubo
    /** Um passo dentro do tubo. c.ts = distância no eixo; c.ta = ângulo do nariz em relação a ele (o volante escolhe esse ângulo e, solto, ele volta a zero). */
    static void tube(Car c, float dt, Track tr, float g, boolean go) {
        final Tubo tb = tr.tubo; final float R = Tubo.R; final float[] q = c.quad; begin(c, dt, go); tb.at(c.ts, q);
        float ex = c.x - q[0], ey = c.y - q[1], ez = c.z - q[2], l = norm(ex, ey, ez); if (l < 1e-3f) { ez = -1f; l = 1f; } ex /= l; ey /= l; ez /= l;
        if (c.gOn && go) {
            float gn = -g * ez; c.gvx -= gn * ex * dt; c.gvy -= gn * ey * dt; c.gvz -= (g + gn * ez) * dt;
            float vs = c.gvx * q[3] + c.gvy * q[4] + c.gvz * q[5], sp = norm(c.gvx, c.gvy, c.gvz), vt2 = Math.max(0f, sp * sp - vs * vs), ke = q[12] * ex + q[13] * ey + q[14] * ez, h = Math.max(.2f, 1f - R * ke);
            float press = vt2 / R - vs * vs * ke / h + gn + DOWN * sp * sp;
            if (press < 0f) c.gOn = false;
            else {
                if (c.spinT > 0f) c.spinT -= dt; else c.ta += clamp((c.steer * AMAX - c.ta) * 6f * dt, c.turn * 1.2f * Math.min(1f, sp / 9f) * dt);
                nose(c, q, ex, ey, ez); wheels(c, dt, press, 5f); c.press = press;
                float nx = c.x + c.gvx * dt, ny = c.y + c.gvy * dt, nz = c.z + c.gvz * dt, s1 = tb.near(c.ts, nx, ny, nz, q); ex = nx - q[0]; ey = ny - q[1]; ez = nz - q[2]; l = norm(ex, ey, ez); ex /= l; ey /= l; ez /= l;
                advance(c, tr, s1); c.x = q[0] + ex * R; c.y = q[1] + ey * R; c.z = q[2] + ez * R; bend(c, ex, ey, ez);
            }
        }
        if (!c.gOn) {
            c.gvz -= g * dt; float nx = c.x + c.gvx * dt, ny = c.y + c.gvy * dt, nz = c.z + c.gvz * dt, s1 = tb.near(c.ts, nx, ny, nz, q);
            ex = nx - q[0]; ey = ny - q[1]; ez = nz - q[2]; l = norm(ex, ey, ez); if (l < .01f) { ez = -1f; l = .01f; } ex /= l; ey /= l; ez /= l; advance(c, tr, s1); c.press = 0f; c.lateralSlip = 0f;
            if (l >= R) {
                float vn = c.gvx * ex + c.gvy * ey + c.gvz * ez; l = R; c.gvx -= vn * ex; c.gvy -= vn * ey; c.gvz -= vn * ez; c.gOn = true; c.hitV = vn;
                if (vn > CRASH) c.globeCrash = true; else if (vn > HURT) c.damage((vn - HURT) * 2.4f, Car.ENV, 0f);
                float ux = -ex, uy = -ey, uz = -ez, wx = uy * q[5] - uz * q[4], wy = uz * q[3] - ux * q[5], wz = ux * q[4] - uy * q[3];
                c.ta = clamp((float) Math.atan2(c.gvx * wx + c.gvy * wy + c.gvz * wz, Math.max(1f, c.gvx * q[3] + c.gvy * q[4] + c.gvz * q[5])), AMAX);
            }
            c.x = q[0] + ex * l; c.y = q[1] + ey * l; c.z = q[2] + ez * l;
        }
        nose(c, q, ex, ey, ez); done(c);
    }
    /** Teto para o eixo do tubo e nariz a c.ta dele. */
    private static void nose(Car c, float[] q, float ex, float ey, float ez) {
        float ux = -ex, uy = -ey, uz = -ez, wx = uy * q[5] - uz * q[4], wy = uz * q[3] - ux * q[5], wz = ux * q[4] - uy * q[3], ca = (float) Math.cos(c.ta), sa = (float) Math.sin(c.ta);
        c.upx = ux; c.upy = uy; c.upz = uz; c.ghx = q[3] * ca + wx * sa; c.ghy = q[4] * ca + wy * sa; c.ghz = q[5] * ca + wz * sa;
    }
    /** Avança o carro para s1 no eixo e conta o progresso (em amostras da pista). */
    private static void advance(Car c, Track tr, float s1) {
        c.ts = s1; float f = s1 / tr.tubo.len * tr.n, d = f - c.lastF; if (d > tr.n / 2f) d -= tr.n; else if (d < -tr.n / 2f) d += tr.n; c.progress += d; c.lastF = f; c.idx = tr.wrap((int) f);
    }
    /** Põe o carro na parede do tubo, em s, a um ângulo th do piso (positivo = lado L), com velocidade v ao longo do eixo. */
    static void placeTube(Car c, Track tr, float s, float th, float v) {
        float[] q = c.quad; tr.tubo.at(s, q); float a = (float) Math.sin(th), b = (float) Math.cos(th), ex = q[9] * a - q[6] * b, ey = q[10] * a - q[7] * b, ez = q[11] * a - q[8] * b;
        c.x = q[0] + ex * Tubo.R; c.y = q[1] + ey * Tubo.R; c.z = q[2] + ez * Tubo.R; c.gvx = q[3] * v; c.gvy = q[4] * v; c.gvz = q[5] * v; c.ts = tr.tubo.wrap(s); c.ta = 0f; c.gOn = true; c.globeCrash = false; c.pyaw = Float.NaN; c.fell = false; c.hitV = 0f;
        c.lastF = c.ts / tr.tubo.len * tr.n; c.idx = tr.wrap((int) c.lastF); nose(c, q, ex, ey, ez); done(c);
    }
    /** Ângulo do carro em volta do eixo do tubo (rad): 0 no piso, positivo para o lado L, ±π no teto. */
    static float around(Car c, Track tr) { float[] q = c.quad; tr.tubo.at(c.ts, q); float x = c.x - q[0], y = c.y - q[1], z = c.z - q[2]; return (float) Math.atan2(x * q[9] + y * q[10] + z * q[11], -(x * q[6] + y * q[7] + z * q[8])); }
}
