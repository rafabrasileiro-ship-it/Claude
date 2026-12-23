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
}
