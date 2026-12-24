package com.rafa.metalracing;

/** Piloto automático: segue o spline, freia nas curvas, mira e usa armas. */
final class AI {
    private AI() {}

    /** Rampa ou morro logo à frente: com esta velocidade e esta direção o carro pousaria fora da pista? */
    private static boolean overshoots(Car c, Track t, float g, float sp) {
        int top = -1; float h = 0f; boolean up = false;
        for (int k = 0; k < 16; k++) { int i = t.wrap(c.idx + k), z = t.zone[i]; if (z != Track.RAMP && z != Track.HILL) { if (up) break; if (Math.abs(t.curv[i]) > .012f) return false; continue; } up = true; if (t.rampZ[i] >= h) { h = t.rampZ[i]; top = k; } }
        if (!up || h < 1f) return false;
        float vz = t.zone[t.wrap(c.idx + top)] == Track.RAMP ? sp / 3f : 0f, T = (vz + (float) Math.sqrt(vz * vz + 2f * g * h)) / g, run = top * 3f + sp * T * .9f; int il = t.wrap(c.idx + (int) (run / 3f));
        float x = c.x + c.vx / sp * run, y = c.y + c.vy / sp * run; return Math.abs((x - t.px[il]) * t.nx[il] + (y - t.py[il]) * t.ny[il]) > t.halfW - 2.5f;
    }

    static void drive(Car c, Race r, float dt) {
        Track t = r.track;
        if (r.phase == 0) { c.throttle = 0; c.brake = 1; return; }
        if (r.arena != null) { if (r.battle) duel(c, r, dt); else if (t.tubo != null) tube(c, t); else { c.throttle = 1f; c.steer = c.brake = 0f; } return; }
        float sp = c.speed();
        int n = t.n;
        // curvatura à frente
        float maxK = 0f;
        int span = 12 + (int) (sp * 0.5f);
        for (int k = 2; k < span; k += 2) maxK = Math.max(maxK, Math.abs(t.curv[(c.idx + k) % n]));
        boolean ramp = false;
        for (int k = 0; k < 14; k++) { int z = t.zoneAt(c.idx + k); if (z == Track.RAMP || z == Track.GAP) { ramp = true; break; } }
        boolean inGapOrAir = !c.grounded || t.zoneAt(c.idx) == Track.GAP;

        float lane = c.id % 2 == 0 ? -4.5f : 4.5f;
        if (c.id >= 2) lane *= 0.4f;
        // desvia de carros à frente
        for (int i_o = 0; i_o < r.cars.size(); i_o++) { Car o = r.cars.get(i_o);
            if (o == c || !o.alive) continue;
            float dx = o.x - c.x, dy = o.y - c.y, dist = (float) Math.hypot(dx, dy);
            if (dist < 16f && (dx * (float) Math.cos(c.yaw) + dy * (float) Math.sin(c.yaw)) > 0) {
                float side = dx * -(float) Math.sin(c.yaw) + dy * (float) Math.cos(c.yaw);
                lane += side > 0 ? -4f : 4f;
            }
        }
        if (ramp) lane = 0f;
        lane = Math.max(-8f, Math.min(8f, lane));
        int look = 3 + (int) (sp * 0.16f);
        int ti = (c.idx + look) % n;
        if (t.loopIdx >= 0 && c.idx <= t.loopIdx && c.idx > t.loopIdx - 40 && c.idx + look > t.loopIdx) ti = t.loopIdx;   // mira no pé do looping (a reta de saída fica uma largura ao lado)
        if (t.kind == 3) {   // pista de dois níveis: não mira dentro das transições; no fim da reta o carro entra nelas sozinho
            int sc = t.sec[c.idx];
            if (sc == Track.TL_U || sc == Track.TL_D) { int e = t.tlEntry[sc == Track.TL_U ? 0 : 1]; if (e >= 0 && (e - c.idx + n) % n < look) ti = e; }
        }
        float tx = t.px[ti] + t.nx[ti] * lane, ty = t.py[ti] + t.ny[ti] * lane;
        float want = (float) Math.atan2(ty - c.y, tx - c.x);
        float err = Car.wrapAngle(want - c.yaw);
        c.steer = Math.max(-1f, Math.min(1f, err * 2.4f));
        if (inGapOrAir) c.steer = !c.grounded && c.ch.shape == Catalog.SH_JET ? Math.max(-1f, Math.min(1f, Car.wrapAngle(want - (float) Math.atan2(c.vy, c.vx)) * 3f)) : 0;   // só o caça curva no ar

        float skill = c.aiSpeedScale;
        float cornerV = maxK < 1e-4f ? 999f : (float) Math.sqrt(52f * Math.max(0.3f, c.latGrip * (c.surface == Track.ICE ? 0.5f : 1f)) / maxK);
        float target = Math.min(c.maxSpd * 1.1f, cornerV);
        if (ramp) target = c.maxSpd * 1.1f;
        if (Math.abs(err) > 0.7f) target = Math.min(target, 22f);
        if (c.grounded && sp > 22f && overshoots(c, t, 26f * r.pl.gravity, sp)) target = Math.min(target, sp - 9f);
        c.throttle = sp < target ? 1f : 0f;
        c.brake = sp > target + 3f ? Math.min(1f, (sp - target) / 12f) : 0f;

        // atolado: marcha à ré
        if (sp < 2.5f && r.time > 3f) {
            c.aiStuck += dt;
            if (c.aiStuck > 1.4f) { c.throttle = 0; c.brake = 1; c.steer = -c.steer; if (c.aiStuck > 2.6f) c.aiStuck = 0; }
        } else c.aiStuck = 0;

        // rubber-band leve
        Car human = r.byId(r.localId);
        if (human != null) {
            float diff = c.progress - human.progress;
            float base = 0.85f + 0.025f * r.planet + 0.03f * r.div;
            c.aiSpeedScale = Math.min(1.02f, base) * (1f - Math.max(-0.05f, Math.min(0.07f, diff / 900f)));
        }

        // armas
        c.aiThink -= dt;
        if (c.aiThink > 0 || r.time < 3f) return;   // trégua nos três primeiros segundos: todos saem do lugar antes do tiroteio
        c.aiThink = 0.12f;
        float fx = (float) Math.cos(c.yaw), fy = (float) Math.sin(c.yaw);
        Car front = null, back = null; float fd = 1e9f, bd = 1e9f;
        for (int i_o = 0; i_o < r.cars.size(); i_o++) { Car o = r.cars.get(i_o);
            if (o == c || !o.alive) continue;
            float dx = o.x - c.x, dy = o.y - c.y, dist = (float) Math.hypot(dx, dy);
            float dot = (dx * fx + dy * fy) / Math.max(0.1f, dist);
            if (dot > 0.93f && dist < 95f && dist < fd) { fd = dist; front = o; }
            if (dot < -0.7f && dist < 28f && dist < bd) { bd = dist; back = o; }
        }
        if (front != null && c.grounded) {
            if (fd < 70f && r.rnd.nextFloat() < 0.5f && r.tryFire(c, Catalog.PRIMARY)) r.spawnFire(c, Catalog.PRIMARY, c.x, c.y, c.yaw, c.vx, c.vy);
            if (fd > 12f && r.rnd.nextFloat() < 0.35f && r.tryFire(c, Catalog.ORDNANCE)) r.spawnFire(c, Catalog.ORDNANCE, c.x, c.y, c.yaw, c.vx, c.vy);
        }
        if (back != null && r.rnd.nextFloat() < 0.3f && r.tryFire(c, Catalog.REAR)) r.spawnFire(c, Catalog.REAR, c.x, c.y, c.yaw, c.vx, c.vy);
        if (maxK < 0.002f && sp > c.maxSpd * 0.8f && c.grounded && !ramp && c.nitroT <= 0 && c.lo.weapon[3] == Catalog.W_NITRO) c.wantNitro = true;   // o piloto automático não acumula nitros
    }

    /** Tubo: sobe pela parede pouco antes do mergulho, desce colado nela e volta ao piso na saída. */
    private static void tube(Car c, Track t) {
        Tubo b = t.tubo; float a = Casca.around(c, t), want = c.ts > b.dive0 - Math.max(8f, c.speed()) * .55f && c.ts < b.dive0 + (b.dive1 - b.dive0) * .5f ? -1.2f : 0f;
        c.throttle = 1f; c.brake = 0f; c.steer = c.gOn ? Math.max(-1f, Math.min(1f, (want - a) * 2f)) : 0f;
    }

    /** Batalha no globo: não perde velocidade, persegue o rival pela esfera, busca reparo ou munição quando faltam, foge de minas e atira quando ele entra na mira. */
    private static void duel(Car c, Race r, float dt) {
        final Arena n = r.arena; Car o = n.foe(c); c.throttle = 1f; c.brake = 0f; if (!c.gOn) { c.steer = 0f; return; }
        float ux = c.upx, uy = c.upy, uz = c.upz, hx = c.ghx, hy = c.ghy, hz = c.ghz, lx = uy * hz - uz * hy, ly = uz * hx - ux * hz, lz = ux * hy - uy * hx, sp = c.speed(), lvl = Math.min(1f, .35f + .11f * r.planet + .1f * r.div); boolean on = o != null && o.alive;
        // alvo: um item que faz falta ou o lugar onde o rival vai estar
        int want = c.hp < c.maxHp * .45f ? 1 : c.ammo[0] < 12 ? 2 : 0; float tx = 0f, ty = 0f, tz = 0f, best = 1e9f; boolean item = false;
        if (want > 0) for (int i = 0; i < n.pick.length; i++) if (r.pickOn[i] && n.pickType[i] == want) { float[] k = n.pick[i]; float d = Math.abs(k[0] - c.x) + Math.abs(k[1] - c.y) + Math.abs(k[2] - c.z); if (d < best) { best = d; tx = k[0]; ty = k[1]; tz = k[2]; item = true; } }
        if (!item && on) { float ld = .30f; tx = o.x + o.gvx * ld; ty = o.y + o.gvy * ld; tz = o.z + o.gvz * ld; }
        float st = .25f * (float) Math.sin(r.time * .9f + c.id * 2f);   // sem alvo: passeia
        if (item || on) { float dx = tx - c.x, dy = ty - c.y, dz = tz - c.z; st = (float) Math.atan2(dx * lx + dy * ly + dz * lz, dx * hx + dy * hy + dz * hz); st = (st + (item ? 0f : (1f - lvl) * .16f * (float) Math.sin(r.time * 1.7f + c.id))) * 2.4f; }
        if (sp < 19f && hz > .15f && uz < .55f) st = (lz < 0f ? 1f : -1f);   // devagar e subindo: volta para baixo antes de se soltar
        for (int i = 0; i < r.hazards.size(); i++) { Race.Hazard h = r.hazards.get(i); float dx = h.x - c.x, dy = h.y - c.y, dz = h.z - c.z, f = dx * hx + dy * hy + dz * hz, l = dx * lx + dy * ly + dz * lz; if (f > 0f && f < 8f + sp * .45f && Math.abs(l) < h.r + 1.6f) st = l > 0f ? -1f : 1f; }
        c.steer += (Math.max(-1f, Math.min(1f, st)) - c.steer) * Math.min(1f, 9f * dt);
        c.aiThink -= dt; if (c.aiThink > 0f || r.time < 2f || !on) return; c.aiThink = .12f;
        float dx = o.x - c.x, dy = o.y - c.y, dz = o.z - c.z, dist = (float) Math.sqrt(dx * dx + dy * dy + dz * dz), az = Math.abs((float) Math.atan2(dx * lx + dy * ly + dz * lz, dx * hx + dy * hy + dz * hz)), z = r.rnd.nextFloat();
        if (o.invuln > .4f) return;
        if (az < .17f && z < .35f + .45f * lvl && r.tryFire(c, Catalog.PRIMARY)) n.fire(c, Catalog.PRIMARY);
        int w = c.lo.weapon[Catalog.ORDNANCE]; if (az < (w == Catalog.W_MISSILE ? .75f : .6f) && dist > 9f && dist < (w == Catalog.W_EMP ? 32f : 60f) && r.rnd.nextFloat() < .05f + .10f * lvl && r.tryFire(c, Catalog.ORDNANCE)) n.fire(c, Catalog.ORDNANCE);
        if (az > 2.3f && dist < 24f && r.rnd.nextFloat() < .10f + .15f * lvl && r.tryFire(c, Catalog.REAR)) n.fire(c, Catalog.REAR);
        if (az < .5f && dist > 25f && c.nitroT <= 0f && c.lo.weapon[3] == Catalog.W_NITRO && r.rnd.nextFloat() < .05f) c.wantNitro = true;
    }
}
