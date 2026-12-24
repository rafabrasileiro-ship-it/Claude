package com.rafa.metalracing;

import android.opengl.GLES30;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Random;

/** Adereços do cenário: rochas, árvores e objetos (instanciados) e construções (malhas próprias). Nada é posto onde taparia a pista. */
final class Props {
    /** Um tipo de adereço: malha, materiais e regra de distribuição. */
    static final class Kind {
        final String name; final float s0, s1, dens, d0, d1, rad, h; int flags; int tint = 0xFFFFFF; float bright = 1f, met = 0f, cover = 0f; Gfx.Mesh m; int mat; float[] pos = new float[0]; int n; final boolean two;   // two: digitalização com partes abertas
        /** dens = tentativas por 100 m de pista; d0..d1 = distância ao eixo; rad, h = tamanho com escala 1. */
        Kind(String name, float s0, float s1, float dens, float d0, float d1, float rad, float h, int flags) { this.name = name; this.s0 = s0; this.s1 = s1; this.dens = dens; this.d0 = d0; this.d1 = d1; this.rad = rad; this.h = h; this.flags = flags; two = !(name.contains("boulder") || name.contains("cliff") || name.startsWith("rock") || name.contains("arrel") || name.startsWith("concrete") || name.equals("old_tyre")); }
        Kind c(int tint, float bright, float met, float cover) { this.tint = tint; this.bright = bright; this.met = met; this.cover = cover; return this; }
    }
    static final int UPRIGHT = 1, WET = 2, ANYWET = 4, CLUSTER = 8, FOL = 16, TILT = 32, FLATOK = 64;
    private static Kind k(String n, float s0, float s1, float dens, float d0, float d1, float rad, float h, int f) { return new Kind(n, s0, s1, dens, d0, d1, rad, h, f); }

    private static Kind[] kinds(int p) {
        switch (p) {
            case 0: return new Kind[]{
                k("Barrel_01", 1.5f, 1.6f, 9f, 16.2f, 34f, .4f, .9f, UPRIGHT | CLUSTER).c(0xFFFFFF, 1.1f, .5f, 0f), k("barrel_03", 1.5f, 1.6f, 7f, 16.2f, 34f, .4f, .9f, UPRIGHT | CLUSTER).c(0xFFFFFF, 1.1f, .5f, 0f), k("wooden_military_crate", 2.0f, 2.6f, 5f, 16.4f, 36f, .6f, .42f, UPRIGHT | CLUSTER).c(0xFFFFFF, 1.1f, 0f, 0f),
                k("covered_car", 1.45f, 1.5f, 1.6f, 18f, 44f, 2.2f, 1.4f, UPRIGHT).c(0xFFFFFF, 1f, 0f, 0f), k("portable_generator", 2.0f, 2.3f, 1.6f, 16.6f, 32f, .5f, .6f, UPRIGHT).c(0xFFFFFF, 1f, .2f, 0f), k("concrete_road_barrier", 1.5f, 1.5f, 3f, 16.4f, 40f, .8f, .8f, UPRIGHT).c(0xFFFFFF, 1f, 0f, 0f),
                k("old_tyre", 1.7f, 1.9f, 7f, 16f, 40f, .3f, .3f, TILT | CLUSTER).c(0xFFFFFF, 1f, 0f, 0f), k("utility_box_01", 1.7f, 1.8f, 1.6f, 16.2f, 30f, .4f, 1.1f, UPRIGHT).c(0xFFFFFF, 1f, .2f, 0f), k("boulder_01", .8f, 2.2f, 3.5f, 22f, 90f, .9f, 1f, 0).c(0xD8D0C8, .8f, 0f, .1f), k("seco", 1.2f, 2f, 10f, 16f, 80f, .6f, .9f, FOL).c(0xB8B090, .8f, 0f, 0f)};
            case 1: return new Kind[]{
                k("boulder_01", 1.0f, 3.6f, 9f, 16.8f, 80f, .9f, 1f, ANYWET).c(0x4A4448, .75f, 0f, .25f), k("namaqualand_boulder_02", 1.0f, 3.0f, 8f, 17f, 80f, 1.2f, .84f, ANYWET).c(0x4C4246, .6f, 0f, .25f), k("namaqualand_boulder_05", 1.4f, 4f, 9f, 16.6f, 70f, .7f, .55f, ANYWET).c(0x4C4246, .6f, 0f, .25f),
                k("namaqualand_cliff_01", .8f, 1.7f, 2.2f, 30f, 100f, 4f, 4.8f, 0).c(0x463C40, .55f, 0f, .2f), k("rock_07", 4f, 9f, 16f, 15.8f, 50f, .16f, .14f, 0).c(0x504648, .7f, 0f, .2f), k("dead_tree_trunk_02", 1.0f, 1.5f, 2.5f, 18f, 60f, 1.4f, 1f, 0).c(0x3A322E, .55f, 0f, .15f),
                k("morta1", .8f, 1.25f, 4f, 20f, 80f, .5f, 7f, UPRIGHT).c(0x4A3C34, .55f, 0f, 0f), k("morta2", .8f, 1.25f, 4f, 18f, 70f, .5f, 5.5f, UPRIGHT).c(0x4A3C34, .55f, 0f, 0f)};
            case 2: return new Kind[]{
                k("pinheiro1", .8f, 1.35f, 13f, 20f, 105f, 1.8f, 9.5f, FOL | UPRIGHT).c(0xB4C8BC, .8f, 0f, .52f), k("pinheiro2", .7f, 1.3f, 13f, 18f, 105f, 1.5f, 7.2f, FOL | UPRIGHT).c(0xB4C8BC, .8f, 0f, .52f), k("boulder_01", 1.0f, 3.2f, 6f, 17f, 80f, .9f, 1f, ANYWET).c(0x8A94A4, .9f, 0f, 1f), k("rock_09", 9f, 20f, 7f, 16f, 60f, .07f, .035f, 0).c(0x9AA4B4, .9f, 0f, .8f),
                k("namaqualand_cliff_02", .55f, .9f, 1.2f, 46f, 100f, 9f, 7f, 0).c(0x7A88A0, .55f, 0f, 1f), k("tree_stump_01", 1f, 1.6f, 2f, 17f, 50f, .8f, .57f, 0).c(0xC0C0C8, .9f, 0f, .8f), k("wooden_military_crate", 2.0f, 2.5f, 1.8f, 16.4f, 30f, .6f, .42f, UPRIGHT | CLUSTER).c(0xFFFFFF, 1f, 0f, .8f), k("Barrel_01", 1.5f, 1.6f, 2f, 16.2f, 30f, .4f, .9f, UPRIGHT | CLUSTER).c(0xFFFFFF, 1f, .4f, .8f)};
            case 3: return new Kind[]{
                k("cipreste1", .85f, 1.3f, 8f, 19f, 100f, 1.6f, 9.5f, UPRIGHT | FOL | ANYWET).c(0x9A9080, .75f, 0f, .45f), k("cipreste2", .8f, 1.35f, 8f, 18f, 100f, 1.4f, 7.6f, UPRIGHT | FOL | ANYWET).c(0x9A9080, .75f, 0f, .45f), k("capim", .8f, 1.4f, 60f, 15.4f, 70f, .5f, 1.7f, FOL | UPRIGHT | ANYWET | CLUSTER).c(0xC8D0A0, .8f, 0f, 0f), k("root_cluster_01", 1.0f, 1.6f, 4f, 18f, 70f, 1.6f, .7f, 0).c(0xB0A890, .8f, 0f, .5f),
                k("rock_moss_set_01", .55f, .9f, 2.5f, 24f, 80f, 3.6f, 1.7f, 0).c(0xD0D0C0, .8f, 0f, .4f), k("tree_stump_01", 1.1f, 1.8f, 4f, 16.6f, 60f, .8f, .57f, 0).c(0xB0A890, .8f, 0f, .6f), k("dead_tree_trunk_02", 1.0f, 1.5f, 4f, 17.5f, 70f, 1.5f, 1f, ANYWET).c(0xA89C88, .8f, 0f, .6f), k("barrel_03", 1.5f, 1.6f, 3f, 16.2f, 40f, .4f, .9f, TILT | CLUSTER | ANYWET).c(0xD8E0A0, .9f, .3f, .2f), k("ocean_buoy", 1.3f, 1.5f, .8f, 20f, 60f, .6f, 2.6f, WET | UPRIGHT).c(0xFFFFFF, .9f, .1f, .2f)};
            case 4: return new Kind[]{
                k("namaqualand_boulder_03", .8f, 2.0f, 6f, 17f, 90f, 1.4f, 1.45f, 0).c(0xFFE2C4, .95f, 0f, .35f), k("namaqualand_boulder_06", 1.2f, 3.4f, 7f, 16.6f, 80f, .6f, .64f, 0).c(0xFFE2C4, .95f, 0f, .35f), k("namaqualand_cliff_01", .9f, 1.9f, 2.0f, 30f, 100f, 4f, 4.8f, 0).c(0xFFD4B0, .9f, 0f, .3f), k("namaqualand_cliff_02", .6f, 1.0f, .8f, 46f, 105f, 9f, 7f, 0).c(0xFFD4B0, .9f, 0f, .3f),
                k("quiver_tree_02", 2.6f, 4.0f, 5f, 18f, 80f, .5f, 1.47f, UPRIGHT).c(0xFFFFFF, 1f, 0f, 0f), k("quiver_tree_01", 2.0f, 3.0f, 3f, 19f, 80f, .5f, 2.7f, UPRIGHT).c(0xFFFFFF, 1f, 0f, 0f), k("dead_quiver_trunk", 1.8f, 2.6f, 2.5f, 18f, 70f, .2f, 2f, UPRIGHT).c(0xFFFFFF, 1f, 0f, 0f), k("seco", 1.2f, 2.4f, 34f, 15.8f, 90f, .6f, .95f, FOL | UPRIGHT).c(0xF0D8B0, 1.0f, 0f, 0f),
                k("covered_car", 1.45f, 1.5f, .8f, 18f, 50f, 2.2f, 1.4f, UPRIGHT).c(0xFFE8D0, 1f, 0f, .25f), k("old_tyre", 1.7f, 1.9f, 4f, 16f, 40f, .3f, .3f, TILT | CLUSTER).c(0xFFE8D0, 1f, 0f, .3f), k("Barrel_01", 1.5f, 1.6f, 3f, 16.2f, 36f, .4f, .9f, UPRIGHT | CLUSTER).c(0xFFE8D0, 1f, .3f, .2f)};
            default: return new Kind[]{
                k("concrete_road_barrier_02", 1.5f, 1.5f, 5f, 16.4f, 50f, .8f, 1.1f, UPRIGHT | CLUSTER).c(0xC0C0E0, .7f, 0f, 0f), k("utility_box_02", 1.7f, 1.8f, 3f, 16.4f, 40f, .5f, 1.1f, UPRIGHT).c(0xC0C0E0, .7f, .2f, 0f), k("portable_generator", 2.2f, 2.4f, 2f, 16.6f, 40f, .5f, .6f, UPRIGHT).c(0xC0C0E0, .8f, .3f, 0f), k("Barrel_01", 1.5f, 1.6f, 3f, 16.2f, 44f, .4f, .9f, UPRIGHT | CLUSTER).c(0xC0C0E0, .8f, .5f, 0f)};
        }
    }

    final Stage s; final Terrain ter; final Track t; final WorldGL w; final int planet; final Kind[] ks; private final Random r; private final ArrayList<float[]> taken = new ArrayList<>();

    Props(WorldGL w) {
        this.w = w; s = w.s; ter = w.ter; t = w.t; planet = w.planet; r = new Random(planet * 7919L + t.n); ks = kinds(planet);
        load(); new Build(this).all(); for (Kind q : ks) scatter(q);
    }
    void free() { for (Kind q : ks) q.m.free(); Gfx.delTex(s.propA, s.propN, s.propM); s.propA = s.propN = s.propM = 0; }

    private void load() {
        ArrayList<String> tex = new ArrayList<>(); ByteBuffer u = Gfx.direct(Shaders.NMAT * 64); int m = 0;
        for (Kind q : ks) {
            q.m = new Gfx.Mesh(s.fs, "p_" + q.name + ".bin"); q.mat = m; boolean fl = q.m.gStart != null && q.m.gStart.length > 1; boolean wall = q.name.startsWith("namaqualand_cliff"), two = wall || q.name.equals("quiver_tree_01") || q.name.equals("covered_car");
            for (int j = 0; j < (fl || two ? 2 : 1); j++) {
                String n = fl ? (j == 0 ? "p_casca" : "p_folhas") : wall && j == 1 ? "p_rocha" : "p_" + q.name + (j == 0 ? "" : "2"); int l = tex.indexOf(n); if (l < 0) { l = tex.size(); tex.add(n); }
                float b = q.bright; float[] c = {CarGL.lin(q.tint >> 16) / .62f * b, CarGL.lin(q.tint >> 8) / .62f * b, CarGL.lin(q.tint) / .62f * b};
                // {cor, modo}, {camada, uv, relevo, rugosidade}, {metal, verniz, emissão, canal}, {+rugosidade, sujeira, cobertura, efeito 3}
                float[] v = {c[0], c[1], c[2], 0, l, wall && j == 1 ? 1f / 8f : 1f / 64f, fl && j == 1 ? 0f : 1f, 1f, q.met, 0, 0, 0, 0, fl ? 0f : .8f, q.cover, 3};
                u.position(m * 64); for (float x : v) u.putFloat(x); m++;
            }
        }
        u.position(0); s.propM = Stage.matTable(u);
        s.folLayer = Math.max(0, tex.indexOf("p_folhas")); System.arraycopy(w.look.cover, 0, s.cover, 0, 3); s.propA = Gfx.texStack(s.fs, tex, "_a.tex"); s.propN = Gfx.texStack(s.fs, tex, "_n.tex");
    }

    /** O objeto taparia a pista? (linha de visão da câmera: o que está atrás dele, na direção −x −y) */
    boolean hides(float x, float y, float z, float h, float rad) {
        float top = z + h - ter.base;
        for (float q = 0f; q <= Math.max(0f, top) * 1.38f + rad; q += 1.5f) if (ter.distAt(x - .7071f * q, y - .7071f * q) < 12.8f + rad * .8f) return true;
        return false;
    }
    boolean free(float x, float y, float rad) { for (float[] c : taken) { float dx = x - c[0], dy = y - c[1], q = rad + c[2]; if (dx * dx + dy * dy < q * q) return false; } return true; }
    void take(float x, float y, float rad) { taken.add(new float[]{x, y, rad}); }
    /** Bom lugar para algo de raio rad e altura h? */
    boolean ok(float x, float y, float h, float rad, float dmin, int flags) {
        float d = ter.distAt(x, y); if (d < dmin + rad || d > ter.reach - 4f || ter.onSlope(x, y, rad)) return false;
        float wet = ter.wetAt(x, y); if ((flags & WET) != 0 ? wet < .8f : (flags & ANYWET) == 0 && wet > .15f) return false;
        if ((flags & ANYWET) != 0 && wet > .15f && ter.levelAt(x, y) > 1.5f) return false;
        float z = ter.at(x, y); if (rad > 1.4f && (flags & (WET | ANYWET)) == 0) { float a = ter.at(x + rad, y), b = ter.at(x - rad, y), c = ter.at(x, y + rad), e = ter.at(x, y - rad); if (Math.max(Math.max(a, b), Math.max(c, e)) - Math.min(Math.min(a, b), Math.min(c, e)) > rad * .9f + .5f) return false; }
        return !hides(x, y, z, h, rad) && free(x, y, rad);
    }

    private void scatter(Kind q) {
        ArrayList<float[]> out = new ArrayList<>(); float len = t.globe ? 160f : t.n * Track.SPACING; int tries = Math.round(q.dens * len / 100f * 1.6f), max = Math.min(420, Math.round(q.dens * len / 100f));
        for (int a = 0; a < tries && out.size() < max; a++) {
            int i = r.nextInt(t.n); if (t.kind == 3 && t.sec[i] != Track.TL_D) continue; float u = r.nextFloat(), d = q.d0 + (q.d1 - q.d0) * u * u, sd = r.nextBoolean() ? 1f : -1f, an = r.nextFloat() * 6.283f; if (t.globe) d += 12f;
            float x = t.globe ? t.px[0] + (float) Math.cos(an) * d : t.px[i] + t.nx[i] * sd * d + t.tx[i] * (r.nextFloat() - .5f) * 3f, y = t.globe ? t.py[0] + (float) Math.sin(an) * d : t.py[i] + t.ny[i] * sd * d + t.ty[i] * (r.nextFloat() - .5f) * 3f;
            int n = (q.flags & CLUSTER) != 0 ? 1 + r.nextInt(5) : 1;
            for (int c = 0; c < n; c++) {
                float sc = q.s0 + (q.s1 - q.s0) * r.nextFloat(), rad = q.rad * sc; if (c > 0) { x += (r.nextFloat() - .5f) * rad * 5f; y += (r.nextFloat() - .5f) * rad * 5f; }
                if (!ok(x, y, q.h * sc, rad, 15.4f, q.flags)) continue;
                boolean bush = (q.flags & FOL) != 0 && q.h < 2f; if (!bush) take(x, y, rad * .85f);
                float z = ter.at(x, y); if (ter.wetAt(x, y) > .3f && (q.flags & (WET | ANYWET)) != 0) z = Math.max(z, ter.base - 1.0f - q.h * sc * .18f);
                boolean lay = (q.flags & TILT) != 0 && r.nextFloat() < .65f; out.add(new float[]{x, y, z, r.nextFloat() * 6.283f, sc, lay ? 1f : 0f, q.h * sc});
            }
        }
        q.n = out.size(); q.pos = new float[q.n * 16];
        for (int i = 0; i < q.n; i++) {   // matriz 3×4 pronta + esfera
            float[] p = out.get(i); float c = (float) Math.cos(p[3]) * p[4], e = (float) Math.sin(p[3]) * p[4], k = p[4]; int o = i * 16; float[] m = q.pos;
            if (p[5] > 0f) { float hx = q.name.equals("old_tyre") ? .09f : q.rad; m[o] = c; m[o + 1] = 0; m[o + 2] = -e; m[o + 4] = e; m[o + 5] = 0; m[o + 6] = c; m[o + 8] = 0; m[o + 9] = -k; m[o + 10] = 0; m[o + 3] = p[0] + e * q.h * .5f; m[o + 7] = p[1] - c * q.h * .5f; m[o + 11] = p[2] + hx * k; }
            else { m[o] = c; m[o + 1] = -e; m[o + 4] = e; m[o + 5] = c; m[o + 10] = k; m[o + 3] = p[0]; m[o + 7] = p[1]; m[o + 11] = p[2]; }
            m[o + 12] = p[0]; m[o + 13] = p[1]; m[o + 14] = p[2] + p[6] * .5f; m[o + 15] = p[6] * .55f + q.rad * k + .4f;
        }
    }

    int shown;
    /** Põe no quadro os adereços visíveis (16 por desenho). */
    void place(float lod) {
        shown = 0;
        for (Kind q : ks) {
            for (int pass = 0; pass < (s.open ? 2 : 1); pass++) {   // na câmera aberta, os de longe vão à parte, sem sombra
                Stage.Item a = null, b = null; boolean fol = q.m.gStart != null && q.m.gStart.length > 1;
                for (int i = 0; i < q.n; i++) {
                    int o = i * 16; float[] p = q.pos; if (s.open && s.shaded(p[o + 12], p[o + 13], p[o + 14], p[o + 15]) != (pass == 0) || !s.visible(p[o + 12], p[o + 13], p[o + 14], p[o + 15] + (s.open && pass == 1 ? 0f : p[o + 15] > 2f ? 5f : 1f))) continue;
                    if (a == null || a.nNode == 16) { a = item(q); a.cast &= pass == 0; if (fol) { a.first = q.m.gStart[0]; a.count = q.m.gCount[0]; if (q.m.gCount[1] > 0) { b = item(q); b.cast &= pass == 0; b.first = q.m.gStart[1]; b.count = q.m.gCount[1]; b.fol = true; } if (a.count == 0) { s.nItems--; a = s.pool.get(s.nItems - 1); b = a; a.first = q.m.gStart[1]; a.count = q.m.gCount[1]; a.fol = true; } } }
                    if (a.nNode < 16) { System.arraycopy(p, o, a.node, a.nNode * 12, 12); a.nNode++; if (b != null && b != a) { System.arraycopy(p, o, b.node, b.nNode * 12, 12); b.nNode++; } }
                    shown++;
                }
            }
        }
    }
    private Stage.Item item(Kind q) {
        Stage.Item a = s.add(q.m); a.inst = true; a.props = true; a.two = q.two; a.matO = q.mat; a.dirt = .30f; a.hgt = .5f / Math.max(.3f, q.s1); a.wear = 0f; float[] c = w.look.cover; a.paint2[0] = c[0]; a.paint2[1] = c[1]; a.paint2[2] = c[2]; return a;
    }
    float rnd() { return r.nextFloat(); }
}
