package com.rafa.metalracing;

/**
 * Tudo o que acontece dentro de uma casca (globo e tubo) em três dimensões: largada, renascimento, tiros, minas, itens, batidas entre carros e o placar
 * da batalha do Globo da Morte. Nas pistas comuns quem faz isso é a própria Race, em planta.
 */
final class Arena {
    /** Batalha: vence quem chegar primeiro a GOAL pontos ou estiver na frente depois de LIMIT segundos (em empate, o próximo ponto decide). */
    static final int GOAL = 5; static final float LIMIT = 240f;
    private final Race r; private final Track t; private final Tubo tb; private final boolean globe; private final float cx, cy, g; final float R;
    /** Itens: ponto na parede e direção para o centro. */
    final float[][] pick; final int[] pickType;
    private final float[] q = new float[15], w = new float[4], m = new float[3];

    Arena(Race r) {
        this.r = r; t = r.track; tb = t.tubo; globe = t.globe; cx = t.px[0]; cy = t.py[0]; R = globe ? Car.GLOBE_R : Tubo.R; g = (globe ? Car.GLOBE_G : 26f) * r.pl.gravity;
        if (globe) {   // batalha: três caixas de munição e três de reparo, alternadas, na parte de baixo da esfera, à mesma distância das duas largadas; no treino não há itens
            pick = new float[r.battle ? 6 : 0][]; pickType = new int[pick.length];
            for (int i = 0; i < pick.length; i++) { double a = i * Math.PI / 3 - .262, p = i % 2 == 0 ? .95 : 1.35; pick[i] = spot((float) (Math.sin(p) * Math.cos(a)), (float) (Math.sin(p) * Math.sin(a)), (float) -Math.cos(p)); pickType[i] = i % 2 == 0 ? 2 : 1; }
        } else {
            pick = new float[t.pkIdx.length][]; pickType = t.pkType;
            for (int i = 0; i < pick.length; i++) { tb.at(t.pkIdx[i] * tb.len / t.n, q); float th = t.pkOff[i] / R, a = (float) Math.sin(th), b = (float) Math.cos(th); pick[i] = spot(q[9] * a - q[6] * b, q[10] * a - q[7] * b, q[11] * a - q[8] * b); }
        }
    }
    private float[] spot(float ex, float ey, float ez) { float ox = globe ? cx : q[0], oy = globe ? cy : q[1], oz = globe ? R : q[2]; return new float[]{ox + ex * R, oy + ey * R, oz + ez * R, -ex, -ey, -ez}; }

    /** Parede em volta de um ponto: w = {direção para fora, distância ao centro ou ao eixo}. s = palpite da distância no eixo do tubo; devolve a certa. */
    private float wall(float x, float y, float z, float s) { return wall(x, y, z, s, w); }
    float wall(float x, float y, float z, float s, float[] w) {
        float ox = cx, oy = cy, oz = R; if (!globe) { s = tb.near(s, x, y, z, q); ox = q[0]; oy = q[1]; oz = q[2]; }
        float dx = x - ox, dy = y - oy, dz = z - oz, l = (float) Math.sqrt(dx * dx + dy * dy + dz * dz); if (l < 1e-3f) { dz = -1f; w[3] = 0f; w[0] = w[1] = 0f; w[2] = -1f; return s; }
        w[0] = dx / l; w[1] = dy / l; w[2] = dz / l; w[3] = l; return s;
    }
    private static float d3(float ax, float ay, float az, float bx, float by, float bz) { ax -= bx; ay -= by; az -= bz; return (float) Math.sqrt(ax * ax + ay * ay + az * az); }
    /** Meio da carroceria, um pouco acima da parede. */
    private static float mx(Car c) { return c.x + c.upx * .8f; } private static float my(Car c) { return c.y + c.upy * .8f; } private static float mz(Car c) { return c.z + c.upz * .8f; }
    Car foe(Car c) { for (int i = 0; i < r.cars.size(); i++) if (r.cars.get(i) != c) return r.cars.get(i); return null; }

    // ---------------------------------------------------------------- largada e renascimento
    void place(Car c, int grid) {
        c.duel = r.battle; c.lastF = 0f; c.progress = 0f; if (r.battle) { c.quota = 3; load(c, 3); }
        if (globe) { if (r.battle) Casca.placeGlobe(c, t, .62f, grid == 0 ? 2.356f : -.785f, grid == 0 ? 1f : -1f, 0f);   // frente a frente nos dois lados da tela, com o nariz para longe da câmera de cima
            else { Casca.placeGlobe(c, t, 0f, 0f, 1f, 0f); c.ghx = 1f; c.ghy = c.ghz = 0f; } }
        else { Casca.placeTube(c, t, tb.len - 12f - 9f * (grid / 2), grid % 2 == 0 ? -.35f : .35f, 0f); c.progress = c.lastF - t.n; }
        c.ix = c.x; c.iy = c.y; c.iz = c.z; c.savePrev();
    }
    /** Na batalha não há voltas para repor a munição: o carro entra com n cotas. */
    void load(Car c, int n) { for (int s = 0; s <= 2; s++) c.ammo[s] = Math.max(c.ammo[s], c.lapAmmo(s) * n); }
    /** Estado de um carro que veio pela rede; o teto aponta para o centro. */
    void set(Car c, float x, float y, float z, float hx, float hy, float hz, float vx, float vy, float vz, boolean on) {
        c.shell = true; c.x = x; c.y = y; c.z = z; c.ghx = hx; c.ghy = hy; c.ghz = hz; c.gvx = vx; c.gvy = vy; c.gvz = vz; c.vz = vz; c.gOn = c.grounded = on; c.gsp = (float) Math.sqrt(vx * vx + vy * vy + vz * vz); wall(x, y, z, 0f); Casca.frame(c, w[0], w[1], w[2]);
    }
    /** Multiplayer: o anfitrião mandou este carro renascer neste ponto. */
    void back(Car c, float x, float y, float z, float hx, float hy, float hz, float vx, float vy, float vz) { ready(c); set(c, x, y, z, hx, hy, hz, vx, vy, vz, true); c.yaw = (float) Math.atan2(hy, hx); c.vx = vx; c.vy = vy; load(c, 2); c.savePrev(); c.pyaw = Float.NaN; }
    /** Normal da parede sob uma mina, óleo ou napalm que veio pela rede. */
    void lean(Race.Hazard h) { wall(h.x, h.y, h.z, 0f); h.nx = -w[0]; h.ny = -w[1]; h.nz = -w[2]; }
    /** Multiplayer, no aparelho convidado: entre duas mensagens do anfitrião os projéteis seguem em linha reta. */
    void drift(float dt) { for (int i = 0; i < r.projs.size(); i++) { Race.Proj p = r.projs.get(i); if (p.type == Race.P_MORTAR) p.vz -= g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } }
    private void ready(Car c) { c.hp = c.maxHp; c.alive = true; c.invuln = 2.2f; c.fell = false; c.heat = 0f; c.overheated = false; c.globeCrash = c.loopCrash = false; c.slickT = c.empT = c.nitroT = c.boostT = c.spinT = c.burnT = 0f; c.nitroLvl = 0; c.vz = 0f; }
    void respawn(Car c) {
        ready(c);
        if (!globe) {   // antes do mergulho, com pista para embalar e tentar de novo; nos outros trechos, um pouco atrás
            float s = c.ts, p = c.progress, f = c.lastF, b = s > tb.dive0 - 40f && s < tb.dive1 + 60f ? tb.dive0 - 150f : s - 40f; Casca.placeTube(c, t, b, 0f, 16f); float d = c.lastF - f; if (d > t.n / 2f) d -= t.n; else if (d < -t.n / 2f) d += t.n; c.progress = p + d;
        } else if (!r.battle) place(c, 0);
        else {   // embaixo, no lado oposto ao do rival, já rodando
            Car o = foe(c); float best = -1f, az = 0f; for (int i = 0; i < 8; i++) { float a = i * .7854f, x = cx + R * .56f * (float) Math.cos(a), y = cy + R * .56f * (float) Math.sin(a), d = o == null || !o.alive ? 1f + i * .01f : d3(x, y, R * .17f, o.x, o.y, o.z); if (d > best) { best = d; az = a; } }
            Casca.placeGlobe(c, t, .6f, az, r.rnd.nextBoolean() ? 1f : -1f, 16f); load(c, 2);
        }
        c.savePrev(); c.pyaw = Float.NaN;
    }

    // ---------------------------------------------------------------- disparo
    void fire(Car c, int slot) { fire(c, slot, c.x, c.y, c.z, c.ghx, c.ghy, c.ghz, c.gvx, c.gvy, c.gvz); }
    /** Disparo a partir de um carro em (x, y, z), com o nariz em h e a velocidade v. A arma sobe sozinha até a altura do rival; para o lado, quem aponta é o piloto. */
    void fire(Car c, int slot, float x, float y, float z, float hx, float hy, float hz, float vx, float vy, float vz) {
        int id = c.lo.weapon[slot]; if (id < 0) return;
        float s = wall(x, y, z, c.ts), ux = -w[0], uy = -w[1], uz = -w[2], d = hx * ux + hy * uy + hz * uz; hx -= d * ux; hy -= d * uy; hz -= d * uz; d = (float) Math.sqrt(hx * hx + hy * hy + hz * hz); if (d < 1e-3f) return; hx /= d; hy /= d; hz /= d;
        float lx = uy * hz - uz * hy, ly = uz * hx - ux * hz, lz = ux * hy - uy * hx, sp = (float) Math.sqrt(vx * vx + vy * vy + vz * vz);
        final float mul = Catalog.wDmgMul(c.lo.wlvl[slot]) * c.pilotWeapon, base = slot == Catalog.PRIMARY ? Catalog.WEAPONS[0][id].dmg / 3.5f : 1f; int nP = r.projs.size(), nH = r.hazards.size();
        Car o = foe(c); if (o != null && !o.alive) o = null; float dist = 1e9f, az = 9f; if (o != null) { float dx = mx(o) - x, dy = my(o) - y, dz = mz(o) - z; dist = (float) Math.sqrt(dx * dx + dy * dy + dz * dz); az = (float) Math.atan2(dx * lx + dy * ly + dz * lz, dx * hx + dy * hy + dz * hz); }
        if (slot == Catalog.PRIMARY) {
            c.notePrimaryShot(); boolean dual = Catalog.isDual(id), heavy = id == Catalog.W_VULCAN || id == Catalog.W_VULCANX2, jet = c.ch.shape == Catalog.SH_JET;
            for (int k = 0; k < (dual ? 2 : 1); k++) {
                int side = dual ? (k == 0 ? 1 : -1) : jet ? ((c.gunAlt++ & 1) == 0 ? 1 : -1) : 0; Race.muzzle(c.lo, side, m); float h = Math.max(.6f, m[2]);
                Race.Proj p = new Race.Proj(); p.owner = c.id; p.type = heavy ? Race.P_BULLET50 : Race.P_BULLET; p.ttl = heavy ? .9f : .8f; p.fl = s;
                p.x = x + hx * m[0] + lx * m[1] + ux * h; p.y = y + hy * m[0] + ly * m[1] + uy * h; p.z = z + hz * m[0] + lz * m[1] + uz * h;
                float a = 0f, e = globe ? .5f : 0f;
                if (o != null && Math.abs(az) < .45f) { float dx = mx(o) - p.x, dy = my(o) - p.y, dz = mz(o) - p.z, f = dx * hx + dy * hy + dz * hz, l = dx * lx + dy * ly + dz * lz, v = dx * ux + dy * uy + dz * uz; a = Math.max(-.10f, Math.min(.10f, (float) Math.atan2(l, f))); e = (float) Math.atan2(v, Math.sqrt(f * f + l * l)); }
                float ce = (float) Math.cos(e), se = (float) Math.sin(e), ca = (float) Math.cos(a) * ce, sa = (float) Math.sin(a) * ce, v = heavy ? 150f : 125f;
                p.vx = (hx * ca + lx * sa + ux * se) * v + vx * .4f; p.vy = (hy * ca + ly * sa + uy * se) * v + vy * .4f; p.vz = (hz * ca + lz * sa + uz * se) * v + vz * .4f; r.projs.add(p);
                if (r.ui != null) { float es = side == 0 ? -1f : side, tip = heavy ? 1.8f : 2.1f, sv = 3.5f + (float) Math.random() * 2.5f; r.ui.casing(p.x - hx * tip + lx * es * .25f, p.y - hy * tip + ly * es * .25f, p.z - hz * tip + lz * es * .25f, vx * .8f + lx * es * sv - hx * .8f, vy * .8f + ly * es * sv - hy * .8f, heavy); }
            }
            r.sfx(heavy ? Race.SFX_SHOT50 : Race.SFX_SHOT, c); if (c.local && heavy) r.say(2, "Jams into burst!");
        } else if (slot == Catalog.ORDNANCE && id == Catalog.W_MISSILE) {
            Race.Proj p = new Race.Proj(); p.type = Race.P_MISSILE; p.owner = c.id; p.fl = s; p.ttl = 3.5f; float up = globe ? .42f : 0f, v = sp + 12f; p.x = x + hx * 2.4f + ux * 1.1f; p.y = y + hy * 2.4f + uy * 1.1f; p.z = z + hz * 2.4f + uz * 1.1f;
            p.vx = (hx + ux * up) * v; p.vy = (hy + uy * up) * v; p.vz = (hz + uz * up) * v; if (o != null && Math.abs(az) < .9f) p.target = o.id; r.projs.add(p); r.sfx(Race.SFX_MISSILE, c);
        } else if (slot == Catalog.ORDNANCE && id == Catalog.W_MORTAR) {   // duas granadas em arco: no rival, se ele está à frente, ou num ponto da parede adiante
            float ax, ay, az2; if (o != null && Math.abs(az) < 1f) { ax = o.x + o.gvx * .5f; ay = o.y + o.gvy * .5f; az2 = o.z + o.gvz * .5f; }
            else if (globe) { float f = 1.05f, cf = (float) Math.cos(f) * R, sf = (float) Math.sin(f) * R; ax = cx - ux * cf + hx * sf; ay = cy - uy * cf + hy * sf; az2 = R - uz * cf + hz * sf; }
            else { ax = x + hx * 46f; ay = y + hy * 46f; az2 = z + hz * 46f; }
            for (int k = 0; k < 2; k++) {
                Race.Proj p = new Race.Proj(); p.type = Race.P_MORTAR; p.owner = c.id; p.fl = s; p.ttl = 4f; p.x = x + hx * 2f + ux * 1.4f; p.y = y + hy * 2f + uy * 1.4f; p.z = z + hz * 2f + uz * 1.4f; float sd = (k == 0 ? -1.6f : 1.6f), dx = ax + lx * sd - p.x, dy = ay + ly * sd - p.y, dz = az2 + lz * sd - p.z, T = Math.max(.35f, (float) Math.sqrt(dx * dx + dy * dy + dz * dz) / 40f) + k * .12f;
                p.vx = dx / T; p.vy = dy / T; p.vz = dz / T + .5f * g * T; r.projs.add(p);
            }
            r.sfx(Race.SFX_MORTAR, c); if (c.local) r.say(3, "Unleash this hot fury!");
        } else if (slot == Catalog.ORDNANCE) {
            if (o != null && dist < 34f && Math.abs(az) < .7f) { o.empT = 2.5f; o.nitroT = 0f; r.popup(o.x, o.y, "EMP!", 0xFF40C4FF); }
            if (r.ui != null) r.ui.hit(2, x + ux * .8f, y + uy * .8f, z + uz * .8f, (float) Math.atan2(hy, hx)); r.sfx(Race.SFX_EMP, c);
        } else if (slot == Catalog.REAR && id == Catalog.W_FLAK) {
            c.shieldT = 3f; for (Race.Proj p : r.projs) if ((p.type == Race.P_MISSILE || p.type == Race.P_MORTAR) && p.owner != c.id && d3(p.x, p.y, p.z, x, y, z) < 16f) p.alive = false;
            if (o != null && dist < 10f && Math.abs(az) > 1.57f) r.dmg(o, 20f * mul, Car.EXPL, c.id, 0); r.exZ = z + uz; r.boomSmall(x + ux, y + uy);
        } else if (slot == Catalog.REAR) {
            boolean oil = id == Catalog.W_OIL; float back = oil ? 8f : 3.4f; wall(x - hx * back, y - hy * back, z - hz * back, s); Race.Hazard h = new Race.Hazard(); h.owner = c.id; h.nx = -w[0]; h.ny = -w[1]; h.nz = -w[2]; float k = R - w[3]; h.x = x - hx * back + w[0] * k; h.y = y - hy * back + w[1] * k; h.z = z - hz * back + w[2] * k;
            if (id == Catalog.W_MINE) { h.type = Race.H_MINE; h.r = 2.8f; h.ttl = 40f; h.arm = .4f; r.sfx(Race.SFX_MINE, c); } else if (oil) { h.type = Race.H_OIL; h.r = 2.75f; h.ttl = 4f; r.sfx(Race.SFX_OIL, c); } else { h.type = Race.H_NAPALM; h.r = 5f; h.ttl = 4f; r.sfx(Race.SFX_FIRE, c); }
            r.hazards.add(h); if (c.local) r.say(3, id == Catalog.W_MINE ? c.name + " should avoid mines!" : id == Catalog.W_NAPALM ? "Light them up!" : "Oil slick!");
        }
        for (int i = nP; i < r.projs.size(); i++) r.projs.get(i).mul = mul * base;
        for (int i = nH; i < r.hazards.size(); i++) r.hazards.get(i).mul = mul;
    }

    // ---------------------------------------------------------------- passo
    void step(float dt) { collide(); projs(dt); hazards(dt); picks(dt); if (r.battle) clock(); }

    /** Empurrão na velocidade de um carro; lift = arranca da parede. */
    void push(Car c, float dx, float dy, float dz, boolean lift) {
        if (c.remote) { if (r.net != null) r.net.impulse(c, dx, dy, lift ? dz + 1000f : dz); return; }
        c.gvx += dx; c.gvy += dy; c.gvz += dz; if (lift) c.gOn = false;
    }
    private void explode(float x, float y, float z, float rad, float dm, int owner, boolean self, float launch) {
        r.exZ = z; r.boom(x, y, rad);
        for (int i = 0; i < r.cars.size(); i++) {
            Car c = r.cars.get(i); if (!c.alive || c.id == owner && !self) continue; float d = d3(mx(c), my(c), mz(c), x, y, z); if (d > rad + 1.2f) continue; float f = 1f - Math.min(1f, d / (rad + 1.2f)) * .55f; r.dmg(c, dm * f, Car.EXPL, owner, 0); if (!c.alive) continue;
            float k = d > .2f ? 9f * f / d : 0f, dx = (c.x - x) * k, dy = (c.y - y) * k, dz = (c.z - z) * k, n = dx * c.upx + dy * c.upy + dz * c.upz, up = launch * f - n; push(c, dx + c.upx * up, dy + c.upy * up, dz + c.upz * up, launch > 0f);
        }
    }
    private void collide() {
        for (int i = 0; i < r.cars.size(); i++) for (int j = i + 1; j < r.cars.size(); j++) {
            Car a = r.cars.get(i), b = r.cars.get(j); if (!a.alive || !b.alive) continue; float dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = (float) Math.sqrt(dx * dx + dy * dy + dz * dz); if (d >= 5f || d < .01f) continue;
            float nx = dx / d, ny = dy / d, nz = dz / d, rel = (a.gvx - b.gvx) * nx + (a.gvy - b.gvy) * ny + (a.gvz - b.gvz) * nz, p = (5f - d) * .5f; if (!a.remote) { a.x -= nx * p; a.y -= ny * p; a.z -= nz * p; } if (!b.remote) { b.x += nx * p; b.y += ny * p; b.z += nz * p; } seat(a); seat(b);
            if (rel > 3f && r.ui != null) r.ui.hit(1, (a.x + b.x) * .5f + a.upx * .8f, (a.y + b.y) * .5f + a.upy * .8f, (a.z + b.z) * .5f + a.upz * .8f, rel); if (rel <= 0f) continue;
            float k = 1.35f * rel / (1f / a.mass + 1f / b.mass), ka = -k / a.mass, kb = k / b.mass; push(a, nx * ka, ny * ka, nz * ka, false); push(b, nx * kb, ny * kb, nz * kb, false);
            if (rel > 7f) { r.dmg(a, rel * .6f * b.mass / (a.mass + b.mass), Car.KIN, b.id, 0); r.dmg(b, rel * .6f * a.mass / (a.mass + b.mass), Car.KIN, a.id, 0); r.sfx(Race.SFX_CRASH, a); }
        }
    }
    /** Depois de um empurrão, o carro que rodava na parede volta a ela, e nenhum fica do lado de fora. */
    private void seat(Car c) { if (c.remote) return; c.ts = wall(c.x, c.y, c.z, c.ts); float k = R - w[3]; if (c.gOn || k < 0f) { c.x += w[0] * k; c.y += w[1] * k; c.z += w[2] * k; } }
    private static boolean near(float x0, float y0, float z0, float x1, float y1, float z1, Car c, float rad) {
        float dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l2 = dx * dx + dy * dy + dz * dz, px = mx(c) - x0, py = my(c) - y0, pz = mz(c) - z0, u = l2 < 1e-6f ? 0f : Math.max(0f, Math.min(1f, (px * dx + py * dy + pz * dz) / l2)); px -= dx * u; py -= dy * u; pz -= dz * u; return px * px + py * py + pz * pz < rad * rad;
    }
    private void projs(float dt) {
        for (int i = r.projs.size() - 1; i >= 0; i--) {
            Race.Proj p = r.projs.get(i); if (!p.alive) { r.projs.remove(i); continue; }
            float ox = p.x, oy = p.y, oz = p.z; boolean shell = p.type == Race.P_BULLET || p.type == Race.P_BULLET50, mis = p.type == Race.P_MISSILE; p.ttl -= dt;
            if (mis) {
                Car o = p.target >= 0 ? r.byId(p.target) : null; float sp = (float) Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz), top = globe ? 62f : 105f, n = Math.max(sp, Math.min(top, sp + 46f * dt)), dx = p.vx / sp, dy = p.vy / sp, dz = p.vz / sp;
                if (o != null && o.alive) {   // persegue em linha reta por dentro da casca, com raio de curva limitado
                    float tx = mx(o) - p.x, ty = my(o) - p.y, tz = mz(o) - p.z, l = (float) Math.sqrt(tx * tx + ty * ty + tz * tz) + 1e-3f; if (o.shieldT > 0f && l < 14f) { p.alive = false; r.exZ = p.z; r.boomSmall(p.x, p.y); continue; }
                    tx /= l; ty /= l; tz /= l; float co = Math.max(-1f, Math.min(1f, dx * tx + dy * ty + dz * tz)), an = (float) Math.acos(co), st = Math.min(an, 3.6f * dt); if (an > 1e-3f) { float a = (float) (Math.sin(an - st) / Math.sin(an)), b = (float) (Math.sin(st) / Math.sin(an)); if (an < 3.1f) { dx = dx * a + tx * b; dy = dy * a + ty * b; dz = dz * a + tz * b; } }
                }
                p.vx = dx * n; p.vy = dy * n; p.vz = dz * n;
            } else if (p.type == Race.P_MORTAR) p.vz -= g * dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; boolean done = false;
            for (int j = 0; j < r.cars.size() && !done; j++) {
                Car c = r.cars.get(j); if (c.id == p.owner || !c.alive || !near(ox, oy, oz, p.x, p.y, p.z, c, shell ? 2.5f : p.type == Race.P_MORTAR ? 4f : 2.7f)) continue; done = true;
                if (shell) { r.dmg(c, 3.5f * p.mul, Car.KIN, p.owner, 0); r.sfx(Race.SFX_HIT, c); if (r.ui != null) r.ui.hit(0, mx(c) - p.vx * .013f, my(c) - p.vy * .013f, mz(c) - p.vz * .013f, c.id); }
                else if (c.shieldT > 0f && mis) { r.exZ = p.z; r.boomSmall(p.x, p.y); }
                else blast(p, 5f);
            }
            if (done) { p.alive = false; continue; }
            p.fl = wall(p.x, p.y, p.z, p.fl); float over = w[3] - (R - .1f);
            if (over > 0f) {   // chegou à parede
                float vn = p.vx * w[0] + p.vy * w[1] + p.vz * w[2]; if (mis && vn < 24f) { float k = over + .8f; p.x -= w[0] * k; p.y -= w[1] * k; p.z -= w[2] * k; vn *= 1.1f; p.vx -= vn * w[0]; p.vy -= vn * w[1]; p.vz -= vn * w[2]; continue; }   // míssil de raspão: escorrega pela parede
                p.x -= w[0] * over; p.y -= w[1] * over; p.z -= w[2] * over; p.alive = false; if (shell) { if (r.ui != null) r.ui.hit(3, p.x, p.y, p.z, 0f); } else blast(p, 0f); continue;
            }
            if (p.ttl <= 0f) { p.alive = false; if (!shell) blast(p, 0f); }
        }
    }
    private void blast(Race.Proj p, float launch) { boolean mis = p.type == Race.P_MISSILE; explode(p.x, p.y, p.z, mis ? 7f : 8f, (mis ? 40f : 34f) * p.mul, p.owner, false, mis ? 0f : launch); }

    private void hazards(float dt) {
        for (int i = r.hazards.size() - 1; i >= 0; i--) {
            Race.Hazard h = r.hazards.get(i); h.ttl -= dt; if (h.arm > 0f) h.arm -= dt; if (h.ttl <= 0f) { r.hazards.remove(i); continue; }
            for (int j = 0; j < r.cars.size(); j++) {
                Car c = r.cars.get(j); if (!c.alive || !c.gOn) continue; float d = d3(c.x, c.y, c.z, h.x, h.y, h.z);
                if (h.type == Race.H_MINE) { if (h.arm <= 0f && d < h.r + .8f && (c.id != h.owner || h.ttl < 38.5f)) { r.say(4, "Ouch!"); r.hazards.remove(i); explode(h.x, h.y, h.z, 7f, 55f * h.mul, h.owner, true, 11f); break; } }
                else if (h.type == Race.H_OIL && c.id == h.owner && !h.ownerLeft) { if (d >= h.r + 1f) h.ownerLeft = true; }
                else if (d < h.r) {
                    if (h.type == Race.H_OIL && !c.ch.hover) { if (c.slickT <= 0f && !c.remote) { c.slickSpin = (r.rnd.nextBoolean() ? 1 : -1) * 3.2f; c.spinT = .9f; r.say(4, "Spin out!"); } c.slickT = .35f; if (c.remote && r.net != null) r.net.slick(c); }
                    else if (h.type == Race.H_NAPALM) { c.burnT = Math.max(c.burnT, .5f); c.lastHitBy = h.owner; c.lastHitT = r.time; }
                }
            }
        }
    }
    private void picks(float dt) {
        for (int i = 0; i < pick.length; i++) {
            if (!r.pickOn[i]) { r.pickT[i] -= dt; if (r.pickT[i] <= 0f) r.pickOn[i] = true; continue; } float[] k = pick[i];
            for (int j = 0; j < r.cars.size(); j++) { Car c = r.cars.get(j); if (!c.alive || d3(c.x, c.y, c.z, k[0], k[1], k[2]) > 3.6f) continue; r.pickOn[i] = false; r.pickT[i] = 12f; r.picked(c, pickType[i]); break; }
        }
    }

    // ---------------------------------------------------------------- placar da batalha
    /** Morte súbita: o tempo acabou empatado e o próximo ponto decide. */
    /** Na morte súbita os golpes ficam cada vez mais fortes, para a batalha não se arrastar entre dois carros muito blindados. */
    float fury() { return sudden() ? 1f + (r.time - LIMIT) / 15f : 1f; }
    boolean sudden() { return r.battle && r.phase == 1 && r.time >= LIMIT; }
    /** Um carro foi destruído (por quem quer que seja): ponto do rival. */
    void point(Car dead) { Car o = foe(dead); if (o == null || r.phase != 1) return; o.score++; if (o.score >= GOAL || sudden()) finish(); }
    private void clock() { if (r.phase == 1 && r.time >= LIMIT && r.cars.size() > 1 && r.cars.get(0).score != r.cars.get(1).score) finish(); if (r.phase == 2) { r.endT -= 1f / 60f; if (r.endT <= 0f) r.phase = 3; } rank(); }
    private void finish() { r.phase = 2; r.endT = 3f; rank(); }
    void rank() { for (int i = 0; i < r.cars.size(); i++) { Car c = r.cars.get(i), o = foe(c); c.place = o == null || c.score > o.score || c.score == o.score && c.grid <= o.grid ? 1 : 2; } }
}
