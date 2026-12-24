package com.rafa.metalracing;

/**
 * Bancada da oficina: a peça instalada e a próxima aparecem lado a lado e a troca acontece diante do jogador (o capô abre, a talha tira o motor
 * velho e põe o novo no lugar). As telas só dizem que veículo, que peça e qual é a próxima; quando o nível do veículo muda, a troca começa sozinha.
 * O cenário é uma imagem pronta, vista do mesmo olho: aproximar muda a abertura da lente e enquadrar desloca a imagem, sem mover a câmera.
 */
final class Bench implements Stage.Extra {
    /** Câmera das imagens de fundo (arte/garagem.py): distância, altura do foco, tangentes cobertas e inclinação de cada vista. */
    private static final float D = 12f, ZC = 1.1f, XE = .62f, XD = 1.10f, YB = .36f, YT = .62f, K = CarGL.K;
    private static final float[] EL = {(float) Math.toRadians(32.5), (float) Math.toRadians(13)};
    private static final String[] PLATE = {"bancada.tex", "lateral.tex"};
    /** Momentos da troca do motor, em segundos: gancho chega, novo entra, encaixe, partida e fim. */
    private static final float T_HOOK = .45f, T_IN = 1.0f, T_RUN = 3.3f;
    /** Instante do encaixe e fim da troca, por categoria (motor, suspensão, pneus, freios, aerodinâmica, blindagem). */
    private static final float[] FIT = {2.95f, 2.10f, 2.50f, 1.95f, 1.9f, 2.7f}, END = {4.3f, 3.0f, 3.35f, 2.85f, 2.9f, 3.7f};

    private final Garage g; private final Stage s; private final CarGL cg; private final Fx fx; private final int[] tex = new int[2];

    // o que a tela pede
    private Loadout want; private int wCat, wNext; private boolean asked; float wantX = .30f, wantY = .56f, wantB = .53f, zoom = 1f;
    // estado
    private boolean on; private Loadout lo; private int cat, view; private int shown, disp = -1, old, neu; private float t = -1f, dk, open, openV, time, off, offV, rpm, gone, lift; boolean hold;   // hold: o dedo segura o giro
    /** Claridade da imagem: some e volta na passagem entre a garagem e a bancada. */
    float veil = 1f;
    /** Onde estão na tela a peça instalada e a próxima (x, y em pixels, opacidade), para as etiquetas. */
    final float[] tagA = new float[3], tagB = new float[3];

    private final CarGL.Vis vis = new CarGL.Vis(); /** O veículo como deve aparecer agora. */ private final Loadout me = new Loadout(); private final Rig ra = new Rig(), rb = new Rig(), ha = new Rig();
    private final float[] m = new float[12], p3 = new float[3], d3 = new float[3], home = new float[6], hang = new float[4], path = new float[15], st = new float[6];
    private float yaw, fz, frame, ppm;

    Bench(Garage g, Stage s, CarGL cg, Fx fx) { this.g = g; this.s = s; this.cg = cg; this.fx = fx; }

    /** Pede a bancada: veículo como está, estação (categoria da peça) e o nível a mostrar ao lado (−1 = nenhum). Chamar a cada quadro. */
    void ask(Loadout l, int cat, int next) { want = l; wCat = cat; wNext = next; asked = true; }
    /** A tela atual é outra: a bancada se despede (fecha o capô) e volta a garagem. */
    void leave() { asked = false; }
    /** A troca está acontecendo. */
    boolean busy() { return on && t >= 0f && t < END[cat]; }
    /** A peça c acabou de ser comprada no nível l e a troca começa no próximo quadro. */
    boolean due(int c, int l) { return on && cat == c && t < 0f && veil > .5f && shown != l; }
    boolean shown() { return on && veil > .5f; }
    /** Pula para o fim da troca. */
    void skip() { if (busy()) { if (t < FIT[cat]) { last = t = FIT[cat] - .001f; rb.live = false; } else t = END[cat]; } }
    void drag(float dx) { off = Math.max(-.6f, Math.min(.6f, off - dx * 5f / Math.max(1f, s.W))); offV = 0f; }
    /** Níveis da troca em andamento: a peça que sai e a que entra. */
    int leaving() { return t < 0f ? shown : old; }
    int coming() { return neu; }

    // sons pedidos pela cena, tocados por quem tem o áudio
    private final int[] q = new int[8]; private int nq;
    void snd(int id) { if (nq < q.length) q[nq++] = id; }
    int sound() { if (nq == 0) return -1; int r = q[0]; System.arraycopy(q, 1, q, 0, --nq); return r; }

    private static int viewOf(int cat) { return cat == Catalog.ENGINE ? 0 : 1; }
    /** Malha da peça (null = é do próprio veículo). */
    private static String mesh(int cat, int lvl) { return cat == Catalog.ENGINE ? CarGL.engine(lvl, true) : cat == Catalog.SUSP ? "s_" + lvl : cat == Catalog.BRAKES ? "f_" + lvl : cat == Catalog.TIRES && lvl > 0 ? CarGL.tyre(lvl, true) : cat == Catalog.ARMOR && lvl > 0 ? "x_" + lvl : null; }
    private boolean got(int cat, int lvl) { String n = lvl < 0 ? null : mesh(cat, lvl); return n == null || g.ready(n); }

    // ------------------------------------------------------------------ entrada e saída
    private boolean ready(Loadout l, int c, int next) {
        if (!g.ready(CarGL.car(l.chassis, true)) || CarGL.lid(l.chassis) && !g.ready(CarGL.cap(l.chassis)) || CarGL.bare(l.chassis) && !g.ready(CarGL.engine(l.part[Catalog.ENGINE], true))) return false;
        if (c != Catalog.ARMOR && !got(c, l.part[c]) || !got(c, next) || !got(Catalog.TIRES, l.part[Catalog.TIRES])) return false;
        if ((c >= Catalog.AERO || CarGL.kitted(l)) && !g.ready(CarGL.kit(l.chassis, true))) return false; if (c >= Catalog.AERO) return true;
        if (c == Catalog.ENGINE) return g.ready("o_gancho");
        return g.ready("o_banquinho") && g.ready("o_cavalete") && (c != Catalog.BRAKES || got(Catalog.SUSP, l.part[Catalog.SUSP]));
    }
    /** Adianta a leitura das peças do motor (tela dos aprimoramentos aberta). */
    void warm(Loadout l) { int e = l.part[Catalog.ENGINE]; if (!asked && !on) ready(l, Catalog.ENGINE, e + 1 < Catalog.PARTS[Catalog.ENGINE].length ? e + 1 : -1); }
    /** Avança a passagem entre as cenas; true = desenhar a bancada. */
    boolean turn(float dt) {
        if (!asked && !on) { veil = Math.min(1f, veil + dt * 5f); return false; }
        boolean stay = asked && on && lo.chassis == want.chassis && cat == wCat;
        if (stay) { veil = Math.min(1f, veil + dt * 4f); return true; }
        if (on && !asked && open > .02f) { shut(dt); if (open > .02f) return true; }
        if (asked && !ready(want, wCat, wNext)) { veil = Math.min(1f, veil + dt * 5f); return on; }   // enquanto as peças são lidas, a cena anterior continua na tela
        veil = Math.max(0f, veil - dt * 6.5f);
        if (veil > 0f) return on;
        if (!asked) { on = false; fx.clear(); return false; }
        enter(); return true;
    }
    private void enter() {
        on = true; lo = want; cat = wCat; view = viewOf(cat); shown = lo.part[cat]; disp = wNext; dk = 0f; t = -1f; open = openV = 0f; off = offV = 0f; rpm = 0f; time = 0f; gone = 0f; last = -1f; ra.live = rb.live = ha.live = false; vis.roll = vis.pitch = vis.heave = vis.vr = vis.vp = vis.vh = 0f; fx.clear();
        if (tex[view] == 0) tex[view] = Fx.tex2(s.fs, PLATE[view]);
        station();
    }
    /** Tampa descendo depressa ao sair. */
    private void shut(float dt) { if (openV > -1f) openV = -1f; openV -= 26f * dt; open += openV * dt; if (open <= 0f) { open = openV = 0f; snd(Race.SFX_SLAM); vis.vh -= .5f; } }
    /** Câmera da estação, gravada na malha do veículo: foco, giro e altura do quadro. */
    private void station() {
        lift = 0f; if (cat >= Catalog.AERO) { kitStation(1f); return; } if (view == 1) { wheelStation(); return; }
        Gfx.Mesh c = cg.mesh(CarGL.lid(lo.chassis) ? CarGL.cap(lo.chassis) : CarGL.car(lo.chassis, true)); int a = c.anchor(22) * 7; float[] P = c.aPar;
        st[0] = P[a]; st[1] = P[a + 1]; st[2] = P[a + 2]; st[3] = P[a + 3]; st[4] = P[a + 5];
    }

    // ------------------------------------------------------------------ quadro
    void draw(float dt, int ticks, int out) {
        time += dt; lo = want.chassis == lo.chassis && asked ? want : lo;
        if (!hold) { offV += (-14f * off - 7f * offV) * dt; off += offV * dt; }
        if (cat >= Catalog.AERO) kitStation(1f - (float) Math.exp(-dt * 4.2f)); yaw = st[3] + off; fz = st[2]; frame = st[4]; camera(); int now = lo.part[cat];
        if (now != shown && t < 0f && veil > .5f) { old = shown; neu = now; if (disp != neu) { disp = neu; dk = 0f; } if (got(cat, neu)) { t = 0f; last = -1f; shown = now; } }
        if (t >= 0f) { t += dt; if (t >= END[cat]) { t = -1f; disp = -1; dk = 0f; rb.live = false; } }
        if (t < 0f && asked && cat == wCat && now == shown) {   // a próxima peça chega pela direita; se o jogador escolher outra, esta sai antes
            if (disp != wNext) { dk -= dt * 3.2f; if (dk <= 0f || disp < 0) { dk = 0f; if (wNext < 0) disp = -1; else if (got(cat, wNext)) { disp = wNext; rb.live = false; } } } else if (disp >= 0 && (view == 1 ? !off() || gone > .4f : open > .55f)) dk = Math.min(1f, dk + dt * 1.5f);
        }
        if (view == 0 && (asked || open <= 0f)) { if (veil > .55f && asked) { if (openV == 0f && open == 0f && CarGL.lid(lo.chassis)) snd(Race.SFX_HOOD); openV += ((1f - open) * 46f - openV * 9.5f) * dt; open += openV * dt; } }
        for (int n = Math.max(1, (int) Math.ceil(dt / .008f)), i = 0; i < n; i++) {   // molas em passos curtos: um quadro demorado não pode fazê-las divergir
            float h = dt / n; vis.vr += (-260f * vis.roll - 11f * vis.vr) * h; vis.roll += vis.vr * h; vis.vp += (-260f * vis.pitch - 11f * vis.vp) * h; vis.pitch += vis.vp * h; vis.vh += (-240f * vis.heave - 13f * vis.vh) * h; vis.heave += vis.vh * h;
        }
        fx.update(dt); s.begin(time); s.exposure = 1f; s.fade = veil; tagA[2] = tagB[2] = 0f;
        if (cat >= Catalog.AERO) kits(dt); else if (view == 1) wheels(dt); else {
            me.set(lo); car(); engine(dt, ticks);
            s.light(.2f, .9f, fz * K + 2.0f, 4.4f, 3.4f, 3.15f, 2.7f); s.light(hang[0], 1.6f, hang[2] + 1.4f, 3.6f, 2.0f, 1.85f, 1.6f); s.light(-3.2f, -1.4f, 3.2f, 5f, 1.1f, .42f, .12f);
        }
        s.render(this, Garage.BLACK, out);
    }

    /** Lente e enquadramento: o foco da estação cai em (wantX, wantY) sem sair do que a imagem de fundo cobre. */
    private void camera() {
        float asp = s.W / (float) s.H, ce = (float) Math.cos(EL[view]), se = (float) Math.sin(EL[view]), tn = frame * K / (2f * D) * Math.max(1f, 1.32f / (.64f * asp)) / zoom, ay = wantY;
        for (int i = 0; i < 2; i++) {
            tn = Math.min(tn, Math.min(Math.min(XE / (2f * wantX * asp), XD / (2f * (1f - wantX) * asp)), Math.min(YT / (2f * Math.max(.1f, ay)), YB / (2f * Math.max(.1f, 1f - ay))))) ;
            ppm = s.H / (2f * D * tn); float fov = (float) Math.toDegrees(2.0 * Math.atan(tn));
            s.camera(0f, 0f, ZC, ppm, wantX, wantY, fov, 1f, 0f, 0f, 0f, -se, ce); s.project(0f, 0f, fz * K, p3); ay = wantY + wantY - p3[1] / s.H;
            s.camera(0f, 0f, ZC, ppm, wantX, ay, fov, 1f, 0f, 0f, 0f, -se, ce);
        }
    }

    private void car() {
        cg.axes(yaw); lift = Math.max(0f, lift); cg.O[0] = -(cg.T[0] * st[0] + cg.N[0] * st[1]) * K; cg.O[1] = -(cg.T[1] * st[0] + cg.N[1] * st[1]) * K; cg.O[2] = 0f; if (lift > 0f) raise();
        cg.steer = 0f; cg.dist = 0f; cg.spinA = 0f; cg.heat = cg.soot = 0f; cg.wear = .16f; cg.dirt = .05f; cg.time = time; cg.slotColor = g.slot; cg.hi = true; cg.shadow = true; cg.nitro = 0f; cg.brake = .35f; cg.head = 1f; cg.recoil = 0f; cg.blink = cg.emp = false;
        cg.hood = Math.max(0f, open); cg.engine = view == 1; cg.add(me, vis); cg.engine = true; cg.hood = 0f;
    }

    // ------------------------------------------------------------------ motor
    /** Peça pendurada numa corrente: posição da argola e o balanço que a aceleração provoca. */
    private static final class Rig {
        float x, y, z, vx, vy, lx, ly, wx, wy; boolean live;
        void put(float nx, float ny, float nz, float dt) {
            if (!live) { live = true; vx = vy = lx = ly = wx = wy = 0f; } else if (dt > 0f) {
                float ux = (nx - x) / dt, uy = (ny - y) / dt, ax = Math.max(-14f, Math.min(14f, (ux - vx) / dt)), ay = Math.max(-14f, Math.min(14f, (uy - vy) / dt)); vx = ux; vy = uy;
                wx += (-13f * lx - ax * .22f - 2.4f * wx) * dt; wy += (-13f * ly - ay * .22f - 2.4f * wy) * dt; lx = Math.max(-.2f, Math.min(.2f, lx + wx * dt)); ly = Math.max(-.2f, Math.min(.2f, ly + wy * dt));
            }
            x = nx; y = ny; z = nz;
        }
    }
    /** Matriz de uma peça pendurada pela argola r: giro a, escala k e a argola em (qx, qy, qz) da peça. */
    private void hung(Rig r, float a, float k, float qx, float qy, float qz, float[] o) {
        float c = (float) Math.cos(a), e = (float) Math.sin(a), l = 1f / (float) Math.sqrt(1f + r.lx * r.lx + r.ly * r.ly), ux = r.lx * l, uy = r.ly * l, uz = l, d = c * ux + e * uy, tx = c - d * ux, ty = e - d * uy, tz = -d * uz; l = 1f / (float) Math.sqrt(tx * tx + ty * ty + tz * tz); tx *= l; ty *= l; tz *= l;
        float nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx;
        CarGL.set(o, tx * k, nx * k, ux * k, 0f, ty * k, ny * k, uy * k, 0f, tz * k, nz * k, uz * k, 0f);
        o[3] = r.x - (o[0] * qx + o[1] * qy + o[2] * qz); o[7] = r.y - (o[4] * qx + o[5] * qy + o[6] * qz); o[11] = r.z - (o[8] * qx + o[9] * qy + o[10] * qz);
    }
    private static float ease(float u) { u = Math.max(0f, Math.min(1f, u)); return u * u * u * (u * (u * 6f - 15f) + 10f); }
    /** Ponto u (0..1) da curva suave pelos n pontos de path. */
    private void along(int n, float u, float[] o) {
        float f = Math.max(0f, Math.min(1f, u)) * (n - 1); int i = Math.min(n - 2, (int) f); f -= i; float f2 = f * f, f3 = f2 * f;
        for (int k = 0; k < 3; k++) { float b = path[i * 3 + k], c = path[i * 3 + 3 + k], a = i > 0 ? path[i * 3 - 3 + k] : 2f * b - c, d = i < n - 2 ? path[i * 3 + 6 + k] : 2f * c - b; o[k] = .5f * (2f * b + (c - a) * f + (2f * a - 5f * b + 4f * c - d) * f2 + (3f * b - a - 3f * c + d) * f3); }
    }
    private void way(int i, float x, float y, float z) { path[i * 3] = x; path[i * 3 + 1] = y; path[i * 3 + 2] = z; }

    private void hook(Rig r, float up) {
        hookR.live = true; hookR.x = r.x; hookR.y = r.y; hookR.z = r.z + up; hookR.lx = r.lx * .35f; hookR.ly = r.ly * .35f; hung(hookR, .6f, K * .95f, 0f, 0f, 0f, m);
        Stage.Item i = s.add(cg.mesh("o_gancho")); i.node(0, m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11]); i.wear = .3f; i.dirt = .05f;
    }
    private final Rig hookR = new Rig();
    private void lift(int lvl, Rig r, float a, float k) { Gfx.Mesh e = cg.mesh(CarGL.engine(lvl, true)); int o = e.anchor(20) * 7; hung(r, a, k, e.aPar[o], e.aPar[o + 1], e.aPar[o + 2], m); cg.motor(e, lo.ch(), m, true).br = 0f; }

    /** Traz a peça pendurada em (x, y, z) para mais perto do olho, sem mudar o lugar dela na tela, até nada do veículo ficar na frente. Devolve a escala que mantém o tamanho aparente. */
    private float clear(float x, float y, float z, float m) {
        float ce = (float) Math.cos(EL[0]), se = (float) Math.sin(EL[0]), d0 = D - (y * ce + (z - ZC) * se), u0 = x / d0, v0 = ((z - ZC) * ce - y * se) / d0, near = -9f; float[] P = Encaixes.P[lo.chassis];
        for (int i = -4; i <= 4; i++) {   // borda mais próxima do contorno do veículo na faixa da tela que a peça ocupa
            float a = 0f, b = 0f, px = x + m * i * .25f, lo1 = -99f, hi1 = 99f;
            for (int q = 0; q < 2; q++) { float o = q == 0 ? cg.T[0] : cg.N[0], e = q == 0 ? cg.T[1] : cg.N[1], c = (px - cg.O[0]) * o - cg.O[1] * e, n0 = (q == 0 ? P[Encaixes.X0] : -P[Encaixes.HW]) * K, n1 = (q == 0 ? P[Encaixes.X1] : P[Encaixes.HW]) * K; if (Math.abs(e) < 1e-3f) { if (c < n0 || c > n1) lo1 = 99f; continue; } a = (n0 - c) / e; b = (n1 - c) / e; lo1 = Math.max(lo1, Math.min(a, b)); hi1 = Math.min(hi1, Math.max(a, b)); }
            if (hi1 > lo1) near = Math.max(near, hi1);
        }
        float d = d0; if (near > -9f && near + m > y) { y = Math.min(4.2f, near + m); for (int i = 0; i < 4; i++) { z = ZC + (v0 * d + y * se) / ce; d = D - (y * ce + (z - ZC) * se); } x = u0 * d; }
        hang[0] = x; hang[1] = y; hang[2] = z; return d / d0;
    }

    private void engine(float dt, int ticks) {
        Gfx.Mesh c = cg.mesh(CarGL.lid(lo.chassis) ? CarGL.cap(lo.chassis) : CarGL.car(lo.chassis, true)); boolean run = t < 0f || t >= T_FIT; int a = c.anchor(24) * 7, in = run ? shown : old;
        // onde a próxima fica pendurada: na altura do cofre, à direita, no lugar que a tela reservou
        float bx = (wantB - wantX) * s.W / ppm, bz = fz * K + .10f * frame * K, out = (1f - ease(dk)) * 5.5f; float rate = rpm; crankBy(dt, rate);
        // motor instalado (ou o velho, a caminho da saída)
        CarGL.seat(c, in, home); float k = home[5] * K, ang = yaw + (float) Math.atan2(home[4], home[3]), hx = cg.O[0] + (cg.T[0] * home[0] + cg.N[0] * home[1]) * K, hy = cg.O[1] + (cg.T[1] * home[0] + cg.N[1] * home[1]) * K, hz = cg.O[2] + home[2] * K, ring = ring(in) * k;
        if (t >= 0f && t < T_FIT) {
            float u = (t - T_HOOK) / 1.75f; if (u <= 0f) { ra.put(hx, hy, hz + ring, dt); seated(c, in, t > T_HOOK * .8f); }
            else { route(a, c, hx, hy, hz + ring, true); along(4, (float) Math.pow(Math.min(1f, u), 1.55), p3); ra.put(p3[0], p3[1], p3[2], dt); if (u < 1f) lift(in, ra, ang + .5f * ease(u), k); }
            if (u < 1f) hook(ra, 3.4f * (1f - ease(t / T_HOOK)));
        } else { seated(c, in, t >= T_FIT && t < T_FIT + .12f); s.project(hx, hy, hz + .35f * k, p3); tagA[0] = p3[0]; tagA[1] = p3[1]; tagA[2] = t < 0f ? Math.min(1f, Math.max(0f, open * 2f - 1f)) * veil : 0f; if (t >= T_FIT && t < T_FIT + .8f) { ra.put(hx, hy, hz + ring, 0f); ra.lx = ra.ly = 0f; hook(ra, 4.4f * ease((t - T_FIT - .1f) / .7f)); } }
        // a próxima
        if (disp >= 0 && (t < 0f || t < T_FIT)) {
            CarGL.seat(c, disp, home); k = home[5] * K; ang = yaw + (float) Math.atan2(home[4], home[3]); ring = ring(disp) * k; hx = cg.O[0] + (cg.T[0] * home[0] + cg.N[0] * home[1]) * K; hy = cg.O[1] + (cg.T[1] * home[0] + cg.N[1] * home[1]) * K; hz = cg.O[2] + home[2] * K;
            float sw = time * .9f, h = CarGL.ENG[disp][3] * k, q1 = clear(bx, .25f, bz, .55f * K), kh = k * (t < T_IN ? q1 : q1 + (1f - q1) * ease((t - T_IN) / (T_FIT - T_IN))); ring *= kh / k; h *= kh / k; hang[0] += out; hang[2] += ring - h * .5f + .05f * (float) Math.sin(sw * .8f); float turn = -.55f + .32f * (float) Math.sin(sw * .6f);
            if (t < T_IN) rb.put(hang[0] + .03f * (float) Math.sin(sw * 1.1f), hang[1], hang[2], dt);
            else { float u = ease((t - T_IN) / (T_FIT - T_IN)); route(a, c, hx, hy, hz + ring, false); along(4, u, p3); rb.put(p3[0], p3[1], p3[2], dt); float e = 1f - u; turn *= Math.min(1f, e * 1.6f); if (u > .82f) { float q = (1f - u) / .18f; rb.lx *= q; rb.ly *= q; } }
            lift(disp, rb, ang + turn, kh); hook(rb, 0f);
            if (t < 0f) { s.project(rb.x, rb.y, rb.z - ring + h * .5f, p3); tagB[0] = p3[0]; tagB[1] = p3[1] + p3[2] * h * .62f; tagB[2] = ease(dk * 1.4f - .4f) * veil; }
        }
        moments(c, hx, hy, hz, dt, ticks);
    }
    private void crankBy(float dt, float v) { cg.crank = (cg.crank + v * dt) % 6283.185f; }
    private float ring(int lvl) { Gfx.Mesh e = cg.mesh(CarGL.engine(lvl, true)); return e.aPar[e.anchor(20) * 7 + 2]; }
    private void seated(Gfx.Mesh c, int lvl, boolean chains) { cg.seated(c, lvl, m); if (rpm > 1f) { float j = .004f * Math.min(1f, rpm / 40f); m[3] += j * (float) Math.sin(time * 151f); m[11] += j * (float) Math.sin(time * 173f + 1f); } cg.motor(cg.mesh(CarGL.engine(lvl, true)), lo.ch(), m, chains); }

    /** Caminho da argola: na saída sobe do cofre e some pelo alto à esquerda; na entrada vem da direita, passa por cima e desce. Motor à mostra sai na direção gravada na malha (encaixe 24). */
    private void route(int a, Gfx.Mesh c, float x, float y, float z, boolean leave) {
        float ex = 0f, ey = 0f, ez = 1.15f * K;
        if (a >= 0) { float dx = c.aPar[a + 3], dy = c.aPar[a + 4]; ex = (cg.T[0] * dx + cg.N[0] * dy) * K; ey = (cg.T[1] * dx + cg.N[1] * dy) * K; ez = c.aPar[a + 5] * K; }
        if (leave) { way(0, x, y, z); way(1, x + ex, y + ey, z + ez); way(2, x + ex * 1.2f - .9f, y + ey * 1.2f - .2f, z + ez + 1.7f); way(3, x + ex * 1.2f - 3.6f, y + ey * 1.2f - .6f, z + ez + 5.2f); }
        else { way(0, hang[0], hang[1], hang[2]); way(3, x, y, z); way(2, x + ex, y + ey, z + ez); way(1, (hang[0] + x + ex) * .5f + .15f, (hang[1] + y + ey) * .5f, Math.max(hang[2], z + ez) + .25f); }
    }

    /** O que acontece em instantes certos: talha, encaixe com faíscas, partida, tremor e fumaça. */
    private float last = -1f; private static final float T_FIT = FIT[0];
    private boolean hit(float at) { return t >= at && last < at; }
    private void moments(Gfx.Mesh c, float hx, float hy, float hz, float dt, int ticks) {
        if (t < 0f) { last = -1f; rpm = Math.max(0f, rpm - dt * 26f); if (rpm > 0f && t < 0f) tremble(ticks); return; }
        if (hit(.05f)) snd(Race.SFX_HOIST); if (hit(T_IN)) snd(Race.SFX_HOIST);
        if (hit(T_FIT)) { snd(Race.SFX_FIT); vis.vh -= .55f; vis.vp += .10f; CarGL.seat(c, neu, home); sparks(hx, hy, hz + .1f, 26); }
        if (hit(T_FIT + .22f)) snd(Race.SFX_REPAIR);
        if (hit(T_RUN)) { snd(Race.SFX_START); vis.vr += .22f; }
        float want = t < T_RUN ? 0f : t < T_RUN + .18f ? 18f : 34f + 40f * (float) Math.exp(-Math.pow((t - T_RUN - .55f) * 5f, 2)); rpm += (want - rpm) * Math.min(1f, dt * 9f); if (rpm > 1f) tremble(ticks);
        last = t;
    }
    private void tremble(int ticks) {
        float j = Math.min(1f, rpm / 60f); vis.vr += fx.rr() * .10f * j; vis.vh += fx.rr() * .05f * j;
        Gfx.Mesh v = cg.mesh(CarGL.car(lo.chassis, true));
        for (int i = 0; i < v.nAnch; i++) if (v.aType[i] == 5) for (int sd = -1; sd <= 1; sd += 2) for (int n = 0; n < ticks; n++) if (fx.r() < .30f * j) {   // fumaça da partida nos escapamentos
            int o = i * 7; cg.point(v.aPar[o], sd * v.aPar[o + 1], v.aPar[o + 2], p3); cg.dir(v.aPar[o + 3], sd * v.aPar[o + 4], v.aPar[o + 5], d3); float w = 1.6f + fx.r() * 1.6f; int e = fx.emit(Fx.SMOKE, p3[0], p3[1], p3[2], d3[0] * w, d3[1] * w, d3[2] * w + .3f, .9f + fx.r() * .6f, .10f, .55f, 0x38302C28); fx.drag[e] = 1.6f; fx.vr[e] = fx.rr(); }
    }
    private void sparks(float x, float y, float z, int n) {
        for (int i = 0; i < n; i++) { double a = fx.r() * 6.2832; float v = 1.5f + 4.5f * fx.r(); int j = fx.emit(Fx.STREAK, x + .35f * (float) Math.cos(a), y + .35f * (float) Math.sin(a), z, v * (float) Math.cos(a), v * (float) Math.sin(a), 1f + 3.5f * fx.r(), .25f + .35f * fx.r(), .016f, .008f, fx.r() < .4f ? 0xFFFFF0C0 : 0xFFFFA030); fx.grav[j] = 12f; fx.drag[j] = 1f; fx.floor[j] = .02f; }
        fx.emit(Fx.GLOW, x, y, z + .2f, 0f, 0f, 0f, .16f, .8f, 1.5f, 0x90FFC070);
    }

    // ------------------------------------------------------------------ rodas: pneus, freios e suspensão
    private int wa, wn; private float wr, whw, wrr, dist; private boolean pod;   // roda em destaque: encaixe, nó, raio, meia largura e aro (medidas do modelo); pod = veículo sem rodas
    private final float[] hub = new float[12], w = new float[12], F = new float[3], sx = new float[3], jack = new float[4];
    /** Nesta estação a roda sai do veículo. */
    private boolean off() { return !pod && (cat == Catalog.BRAKES || cat == Catalog.SUSP); }

    private void wheelStation() {
        Gfx.Mesh c = cg.mesh(CarGL.car(lo.chassis, true)); wa = CarGL.shownWheel(c); pod = wa < 0; float x, y, z;
        if (pod) { wn = 0; wr = .40f; whw = .14f; wrr = .26f; x = 1.18f; y = .74f; z = .66f; } else { int o = wa * 7; wn = (int) c.aPar[o]; wr = c.aPar[o + 1]; whw = c.aPar[o + 2]; wrr = Math.min(c.aPar[o + 3], wr * .72f); x = c.nPar[wn * 8]; y = c.nPar[wn * 8 + 1]; z = c.nPar[wn * 8 + 2]; }
        boolean tyre = cat == Catalog.TIRES, susp = cat == Catalog.SUSP; lift = pod ? 0f : wr * (tyre ? .10f : .26f); st[0] = x; st[1] = y; st[2] = z + lift * .5f + (susp ? .16f : .04f) * wr; st[3] = .46f; st[4] = wr * (tyre ? 5.5f : susp ? 4.5f : 4.1f);
        // eixo de apoio da inclinação: o mais distante da roda levantada
        float far = 0f, fr = wr; if (!pod) for (int i = 0; i < c.nAnch; i++) if (c.aType[i] == CarGL.A_WHEEL) { int k = (int) c.aPar[i * 7]; if (Math.abs(c.nPar[k * 8] - x) > Math.abs(far - x) || far == 0f) { far = c.nPar[k * 8]; fr = c.nPar[k * 8 + 2]; } }
        axX = far; axZ = fr; int j = c.anchor(CarGL.A_JACK) * 7; if (j >= 0) { jack[0] = c.aPar[j]; jack[1] = c.aPar[j + 1]; jack[2] = c.aPar[j + 2]; }
    }
    private float axX, axZ;
    /** Veículo erguido: gira em torno do eixo de apoio até a roda em destaque subir lift. */
    private void raise() {
        float p = lift / Math.max(.6f, Math.abs(st[0] - axX)) * (st[0] > axX ? 1f : -1f), c = (float) Math.cos(p), q = (float) Math.sin(p), a = cg.T[0], b = cg.T[1];
        cg.T[0] = a * c; cg.T[1] = b * c; cg.T[2] = q; cg.U[0] = -a * q; cg.U[1] = -b * q; cg.U[2] = c;
        cg.O[0] += K * ((a - cg.T[0]) * axX - cg.U[0] * axZ); cg.O[1] += K * ((b - cg.T[1]) * axX - cg.U[1] * axZ); cg.O[2] += K * (-cg.T[2] * axX + (1f - cg.U[2]) * axZ);
    }
    /** Peça solta: centro (x, y, z), direção a, inclinação l (positiva: o alto vai para o veículo), giro r no próprio eixo e escala k; turn = a face de fora da malha olha para −y. */
    private static void loose(float x, float y, float z, float a, float l, float r, float k, boolean turn, float[] o) {
        float c = (float) Math.cos(a), q = (float) Math.sin(a), cl = (float) Math.cos(l), sl = (float) Math.sin(l), c1 = (float) Math.cos(r), s1 = (float) Math.sin(r), d = (turn ? -1f : 1f) * k;
        CarGL.set(o, (c * c1 - q * sl * s1) * d, -q * cl * d, (c * s1 + q * sl * c1) * k, x, (q * c1 + c * sl * s1) * d, c * cl * d, (q * s1 - c * sl * c1) * k, y, -cl * s1 * k, sl * d, cl * c1 * k, z);
    }
    /** Ponto no chão a s metros à frente da linha da roda e a n metros para fora do meio dela. */
    private void spot(float s1, float n, float[] o) { o[0] = hub[3] + cg.T[0] * s1 + cg.N[0] * n; o[1] = hub[7] + cg.T[1] * s1 + cg.N[1] * n; }
    /** Distância à frente da roda em que uma peça aparece no lugar que a tela reservou para a próxima. */
    private float reach(float n, float z) {
        float lo1 = 0f, hi1 = 14f; for (int i = 0; i < 14; i++) { float m1 = (lo1 + hi1) * .5f; spot(m1, n, F); s.project(F[0], F[1], z, p3); if (p3[0] < wantB * s.W) lo1 = m1; else hi1 = m1; } return lo1;
    }
    private void put(String n, float[] at, boolean dirt) { put(n, at, dirt, true); }
    /** all = também o grupo 1 (o cubo da suspensão, que o disco cobre). */
    private void put(String n, float[] at, boolean dirt, boolean all) { Gfx.Mesh q = cg.mesh(n); Stage.Item i = cg.motor(q, lo.ch(), at, all); i.br = 0f; i.dirt = dirt ? .10f : .03f; }

    private void wheels(float dt) {
        final float fit = FIT[cat], end = END[cat], kr = K * wr; final boolean tyre = cat == Catalog.TIRES, swap = t >= 0f && t < fit; int in = swap ? old : shown; Gfx.Mesh c = cg.mesh(CarGL.car(lo.chassis, true)); boolean loose = off();
        if (veil > .55f && asked) { if (loose && gone == 0f) { snd(Race.SFX_REPAIR); dust = false; } gone = Math.min(1f, gone + dt / 1.15f); }
        me.set(lo); if (swap) me.part[cat] = old; cg.noWheel = !pod && (loose && gone > .12f || tyre && swap && t > .30f); car(); cg.noWheel = false;
        if (pod) { cg.point(st[0], st[1], .66f, hub3); System.arraycopy(cg.bodyM(), 0, hub, 0, 12); hub[3] = hub3[0]; hub[7] = hub3[1]; hub[11] = hub3[2]; } else cg.rest(c, wn, hub);
        final float hx = hub[3], hy = hub[7], hz = hub[11], front = K * (2.05f * whw + .05f), a0 = yaw;
        s.light(hx + cg.N[0] * 1.9f - .5f, hy + cg.N[1] * 1.9f, hz + 1.5f, 3.4f, 3.6f, 3.3f, 2.9f); s.light(hx + cg.N[0] * 1.1f, hy + cg.N[1] * 1.1f, hz + .15f, 1.5f, 1.5f, 1.4f, 1.25f); s.light(-3.2f, -1.4f, 3.2f, 5f, 1.1f, .42f, .12f);
        // cavalete
        if (lift > 0f) { cg.ground(jack[0], jack[1], jack[2], p3); Stage.Item i = s.add(cg.mesh("o_cavalete")); i.place(0, p3[0], p3[1], 0f, yaw, Math.max(.2f, p3[2])); i.wear = .3f; i.dirt = .1f; }
        dist = reach(tyre ? front : front * 1.15f, hz); if (tyre) tyres(dt, hx, hy, hz, kr, front, a0, swap, in); else corner(dt, hx, hy, hz, kr, front, a0, swap, in, c);
        if (t >= 0f) {
            if (hit(.02f)) snd(Race.SFX_REPAIR); if (hit(fit)) { snd(tyre ? Race.SFX_WHEEL : Race.SFX_FIT); vis.vr -= .35f; vis.vh += .25f; shower(hx, hy, hz, kr, 30); } if (hit(fit + .10f)) snd(Race.SFX_REPAIR); if (tyre && hit(fit + .42f)) snd(Race.SFX_REPAIR);
            if (t < .28f || t > fit + .1f && t < fit + .7f) if (fx.r() < dt * 40f) shower(hx, hy, hz, kr, 1); last = t;
        } else last = -1f;
    }
    private final float[] hub3 = new float[3]; private boolean dust;
    /** Faíscas saindo do cubo para fora do veículo. */
    private void shower(float x, float y, float z, float kr, int n) {
        for (int i = 0; i < n; i++) { double a = fx.r() * 6.2832; float v = 1f + 3.6f * fx.r(), r = kr * .34f, ca = (float) Math.cos(a), sa = (float) Math.sin(a), o = 1f + 2.6f * fx.r(); int j = fx.emit(Fx.STREAK, x + cg.T[0] * ca * r + cg.N[0] * K * whw * .6f, y + cg.T[1] * ca * r + cg.N[1] * K * whw * .6f, z + sa * r, cg.T[0] * ca * v + cg.N[0] * o, cg.T[1] * ca * v + cg.N[1] * o, sa * v + .8f, .22f + .35f * fx.r(), .014f, .007f, fx.r() < .4f ? 0xFFFFF0C0 : 0xFFFFA030); fx.grav[j] = 12f; fx.drag[j] = 1f; fx.floor[j] = .02f; }
        if (n > 5) fx.emit(Fx.GLOW, x + cg.N[0] * K * whw, y + cg.N[1] * K * whw, z, 0f, 0f, 0f, .16f, .6f, 1.2f, 0x90FFC070);
    }
    private void puff(float x, float y, int n) { for (int i = 0; i < n; i++) { int j = fx.emit(Fx.SMOKE, x + fx.rr() * .25f, y + fx.rr() * .2f, .06f, fx.rr() * .9f, fx.rr() * .6f, .15f + fx.r() * .25f, .5f + fx.r() * .4f, .10f, .42f, 0x2A6A625A); fx.drag[j] = 2.6f; fx.vr[j] = fx.rr(); } }
    /** Altura do meio de uma roda que cai de z0 até o chão (z1) e quica uma vez; u = segundos depois de soltar. */
    private static float fall(float z0, float z1, float u) { if (u <= 0f) return z0; float g1 = 11f, h = Math.max(0f, z0 - z1), t0 = (float) Math.sqrt(2f * h / g1); if (u < t0) return z0 - .5f * g1 * u * u; float v = .32f * g1 * t0, q = u - t0, z = v * q - .5f * g1 * q * q; return z1 + Math.max(0f, z); }
    private static float fallTime(float z0, float z1) { return (float) Math.sqrt(2f * Math.max(0f, z0 - z1) / 11f); }

    /** Pneus: a roda velha sai, cai e vai embora rolando; a nova vem rolando da direita, sobe e encaixa. */
    private void tyres(float dt, float hx, float hy, float hz, float kr, float front, float a0, boolean swap, int in) {
        final float fit = FIT[cat], o0 = .28f, o1 = .55f; float grow = 1.035f, zr = kr * (in > 0 ? grow : 1f), zn = kr * (disp > 0 ? grow : 1f);
        if (swap && t > .30f && !pod) {   // a velha
            float u = ease((t - o0) / (o1 - o0)), q = t - o1, roll = Math.max(0f, q - fallTime(hz, zr) * .8f), s1 = -.5f * 9.5f * roll * roll; if (hit(o1 + fallTime(hz, zr))) { snd(Race.SFX_WHEEL); spot(0f, front, F); puff(F[0], F[1], 7); }
            spot(s1, front * u, F); loose(F[0], F[1], fall(hz, zr, q), a0 + .10f * Math.min(1f, roll * 1.5f), 0f, s1 / zr, K, false, w); if (s1 > -9f) cg.wheel(lo, old, w);
        }
        if (disp >= 0 && (t < 0f || t < fit)) {   // a nova: espera de pé, meio virada para o jogador
            float s1 = dist + (1f - ease(dk)) * 7f, a, n = front, z = zn, face = (.30f + .16f * (float) Math.sin(time * .8f)); if (pod) { s1 = dist + (1f - ease(dk)) * 7f; }
            float go = .95f, at = 1.85f, up = 2.10f; if (t >= go) { float u = ease((t - go) / (at - go)); s1 *= 1f - u; face *= Math.max(0f, 1f - u * 2.2f); }
            if (t >= at) { float u = ease((t - at) / (up - at)); z = zn + (hz - zn) * u; n = front * (1f - ease((t - up) / (fit - up))); }
            spot(s1, n, F); a = a0 - face; loose(F[0], F[1], z, a, 0f, s1 / zn, K, false, w); if (pod) podTyre(F[0], F[1], z, a, s1 / zn, disp); else cg.wheel(lo, disp, w);
            if (t < 0f) { s.project(F[0], F[1], z, p3); tagB[0] = p3[0]; tagB[1] = p3[1] + p3[2] * zn; tagB[2] = ease(dk * 1.4f - .4f) * veil; }
        }
        s.project(hx + cg.N[0] * K * whw, hy + cg.N[1] * K * whw, hz, p3); tagA[0] = p3[0]; tagA[1] = p3[1]; tagA[2] = t < 0f ? veil : 0f;
    }
    /** Veículo sem rodas: o pneu padrão inteiro representa a peça. */
    private void podTyre(float x, float y, float z, float a, float r, int tp) { if (tp <= 0) return; String n = "w_" + tp; if (!cg.has(n)) cg.put(n, cg.whole(tp)); loose(x, y, z, a, 0f, r, K * wr, true, w); Stage.Item i = s.add(cg.mesh(n)); i.node(0, w[0], w[1], w[2], w[3], w[4], w[5], w[6], w[7], w[8], w[9], w[10], w[11]); }

    /** Freio e suspensão: com a roda encostada ao lado, a peça velha é solta e jogada para fora; a nova sai do banquinho e entra no cubo. */
    private void corner(float dt, float hx, float hy, float hz, float kr, float front, float a0, boolean swap, int in, Gfx.Mesh c) {
        final float fit = FIT[cat]; final boolean susp = cat == Catalog.SUSP; float k = susp ? kr : K * wrr;
        if (!pod && gone > .12f) {   // a roda sai, cai e encosta na lataria, à esquerda
            float e = gone * 1.15f, u = ease((e - .10f) / .30f), q = e - .40f, zr = kr * (lo.part[Catalog.TIRES] > 0 ? 1.035f : 1f), f = fallTime(hz, zr), roll = ease((q - f * .9f) / .55f), s1 = -2.18f * kr * roll, l = .20f * roll; if (q > f && !dust) { dust = true; snd(Race.SFX_WHEEL); spot(0f, front, F); puff(F[0], F[1], 6); }
            spot(s1, front * u * (1f + .10f * roll), F); loose(F[0], F[1], fall(hz, zr, q) * (float) Math.cos(l), a0, l, s1 / zr, K, false, w); cg.wheel(me, me.part[Catalog.TIRES], w);
        }
        boolean open1 = !pod && gone > .12f;
        // no cubo: o conjunto atual (a estação dos freios mostra também a suspensão, por trás do disco)
        if (open1) { if (!susp) at(hub, kr, "s_" + me.part[Catalog.SUSP], false); if (!swap || t < .30f) at(hub, k, mesh(cat, in), true); }
        if (swap && t >= .30f) {   // a velha: sai de frente, cai no chão e escorrega para longe
            float u = ease((t - .30f) / .32f), q = Math.max(0f, t - .62f), x1 = -(1.1f * q + 4.2f * q * q), low = susp ? .30f * k : .16f * k, z = fall(hz, low, q), l = susp ? -.5f * u - Math.min(1f, q * 3f) * 1.05f : -Math.min(1f, q * 2.6f) * 1.35f; if (hit(.62f + fallTime(hz, low))) { snd(Race.SFX_FIT); spot(x1, front, F); puff(F[0], F[1], 4); }
            spot(x1, front * 1.05f * u + 1.5f * kr * Math.min(1f, q * 3f), F); loose(F[0], F[1], z, a0 + q * 1.5f, l, 0f, k, true, w); if (x1 > -8f && (!pod || u > .2f)) put(mesh(cat, old), w, true);
        }
        if (disp >= 0 && (t < 0f || t < fit)) {   // a próxima, sobre o banquinho
            float in1 = (1f - ease(dk)) * 6f, bk = kr * .95f, n = front * 1.15f, seat = .55f * bk, rest = seat + (susp ? .37f * k : .88f * k), go = .55f, u = t < go ? 0f : ease((t - go) / (fit - go)); spot(dist + in1, n, F); float bx = F[0], by = F[1], spin = time * .7f; Stage.Item i = s.add(cg.mesh("o_banquinho")); i.place(0, bx, by, 0f, a0 + .4f, bk); i.dirt = .06f; i.wear = .2f;
            float px = bx, py = by, pz = rest, a = a0 - .42f + .50f * (float) Math.sin(spin), l = 0f;
            if (t >= go) { spot(0f, front * (susp ? 1.5f : 1.25f), sx); way(0, bx, by, rest); way(1, (bx + sx[0]) * .5f, (by + sx[1]) * .5f, Math.max(rest, hz) + .42f * kr); way(2, sx[0], sx[1], hz - (susp ? .10f * kr : 0f)); way(3, hx, hy, hz); along(4, u, p3); px = p3[0]; py = p3[1]; pz = p3[2]; float e = Math.max(0f, 1f - u * 1.6f); a = a0 + (a - a0) * e; if (susp) l = -.62f * ease(Math.min(1f, u * 3f)) * ease((1f - u) * 3.2f); }
            loose(px, py, pz, a, l, 0f, k, true, w); if (!pod || u < .96f) put(mesh(cat, disp), w, false);
            if (t < 0f) { s.project(px, py, pz, p3); tagB[0] = p3[0]; tagB[1] = p3[1] + p3[2] * k * (susp ? .2f : .7f); tagB[2] = ease(dk * 1.4f - .4f) * veil; }
        }
        s.project(hx + cg.N[0] * K * whw * .4f, hy + cg.N[1] * K * whw * .4f, hz + (susp ? .75f * kr : 0f), p3); tagA[0] = p3[0]; tagA[1] = p3[1]; tagA[2] = t < 0f && (open1 || pod) ? veil : 0f;
    }
    /** Peça n no cubo de matriz h (escala da carroceria), com a escala k e a face para fora. */
    private void at(float[] h, float k, String n, boolean all) { float q = k / K; for (int r = 0; r < 12; r += 4) { w[r] = -h[r] * q; w[r + 1] = -h[r + 1] * q; w[r + 2] = h[r + 2] * q; w[r + 3] = h[r + 3]; } put(n, w, false, all); }

    // ------------------------------------------------------------------ aerodinâmica e blindagem: as peças do kit voam uma a uma
    private final float[] go = new float[5], at16 = new float[192], pc = new float[3]; private final int[] ord = new int[16]; private int nOrd; private float kk; private Gfx.Mesh kit;
    /** Enquadramento conforme a peça da vez: lâmina = frente, asa = traseira, difusor e placas = carro inteiro; o veículo gira sozinho de uma vista para a outra. q = quanto se aproxima do alvo neste quadro. */
    private void kitStation(float q) {
        float[] P = Encaixes.P[lo.chassis]; float x0 = P[Encaixes.X0], x1 = P[Encaixes.X1], hw = P[Encaixes.HW], h = P[Encaixes.H], len = x1 - x0, asp = s.W / (float) s.H, cor = Math.max(1f, 1.32f / (.64f * asp)); kk = Math.max(.9f, Math.min(1.55f, len / 4.9f)); kit = cg.mesh(CarGL.kit(lo.chassis, true));
        int lv = t >= 0f ? neu : wNext >= 0 ? wNext : 9; go[1] = 0f;
        if (cat == Catalog.AERO && lv == 1) { int o = CarGL.piece(kit, 0, 1); go[0] = Math.max(kit.aPar[o] - .12f * kk, x1 - .8f * kk); go[2] = kit.aPar[o + 2] + .08f * kk; go[3] = .60f; go[4] = 3.1f * kk; }
        else if (cat == Catalog.AERO && lv == 2) { int o = CarGL.piece(kit, 1, 15); go[0] = kit.aPar[o] + .10f * kk; go[2] = kit.aPar[o + 2] - (h > 3f ? .10f : .40f) * kk; go[3] = 3.1416f + .62f; go[4] = 2.8f * kk; }
        else {   // carro inteiro: a ponta da direita fica logo antes da próxima peça
            boolean ar = cat == Catalog.ARMOR; float a = ar ? .56f : .50f, c = (float) Math.cos(a), e = (float) Math.sin(a), w = len * c + 2f * hw * e, room = lv == 9 ? .60f : wantB - (ar ? .080f : .065f); go[3] = ar ? a : 3.1416f + a; go[2] = h * .40f;
            float wide = Math.min(w / (room + (ar && lv != 9 ? .06f : .02f)), Math.min(XD * 2f * D / (K * 2f * (1f - wantX)), XE * 2f * D / (K * 2f * wantX))); go[4] = wide / asp / cor; float end = ((lv == 9 ? .60f : room) - wantX) * wide - hw * e; go[0] = ar ? x1 - end / c : x0 + end / c;
        }
        for (int i = 0; i < 5; i++) st[i] += (go[i] - st[i]) * q;
    }
    /** Peças do grupo gr na ordem da montagem: lado de quem olha (da frente para trás), meio e lado de lá. */
    private void order(int gr) {
        nOrd = 0; float[] key = new float[16];
        for (int n = 1; n < 16; n++) { int o = CarGL.piece(kit, gr, n); if (o < 0) continue; float y = kit.aPar[o + 1] * cg.N[1], v = (y > .08f ? 0f : y < -.08f ? 200f : 100f) - kit.aPar[o]; int i = nOrd++; while (i > 0 && key[i - 1] > v) { key[i] = key[i - 1]; ord[i] = ord[i - 1]; i--; } key[i] = v; ord[i] = n; }
    }
    /** Centro da peça no mundo quando está no lugar. */
    private void centre(int o, float[] c) { cg.point(kit.aPar[o], kit.aPar[o + 1], kit.aPar[o + 2], c); }
    /** Matriz do nó n com o centro da peça em (x, y, z), girada a em torno do eixo vertical e b em torno do comprimento do carro, na escala k (0 = escondida). */
    private void pose(int n, int o, float x, float y, float z, float a, float b, float k) {
        float[] M = cg.bodyM(); int q = n * 12; float ca = (float) Math.cos(a), sa = (float) Math.sin(a), cb = (float) Math.cos(b), sb = (float) Math.sin(b), cx = kit.aPar[o], cy = kit.aPar[o + 1], cz = kit.aPar[o + 2];
        for (int r = 0; r < 12; r += 4) { float u = M[r], v = M[r + 1], w1 = M[r + 2], i = (u * ca + v * sa) * k, j1 = -u * sa + v * ca, j = (j1 * cb + w1 * sb) * k, l = (-j1 * sb + w1 * cb) * k; at16[q + r] = i; at16[q + r + 1] = j; at16[q + r + 2] = l; at16[q + r + 3] = (r == 0 ? x : r == 4 ? y : z) - (i * cx + j * cy + l * cz); }
    }
    private void hideAll() { java.util.Arrays.fill(at16, 0f); }
    private void inPlace(int n) { System.arraycopy(cg.bodyM(), 0, at16, n * 12, 12); }

    private void kits(float dt) {
        final boolean ar = cat == Catalog.ARMOR, swap = t >= 0f && t < FIT[cat]; me.set(lo); if (swap) me.part[cat] = old; cg.kits = false; car(); cg.kits = true; Catalog.Chassis ch = lo.ch(); int a = me.part[Catalog.AERO], b = me.part[Catalog.ARMOR];
        cg.dirt = .05f; if (a > 0) cg.kit(kit, ch, 0, a - 1, null); if (b > 0 && !(ar && swap)) cg.kit(kit, ch, 2 + b, 2 + b, null);
        float ex = cg.N[1] > 0f ? 1f : -1f, hw = Encaixes.P[lo.chassis][Encaixes.HW]; cg.ground(st[0], ex * (hw + .9f), 2.0f * kk, p3); s.light(p3[0], p3[1], p3[2], 4.6f * kk, 3.3f, 3.05f, 2.7f); s.light(-3.2f, -1.4f, 3.2f, 5f, 1.1f, .42f, .12f);
        if (ar) plates(dt, swap); else aero(dt, swap);
        if (t < 0f) last = -1f; else { if (hit(.02f)) snd(Race.SFX_REPAIR); last = t; }
    }
    /** A que distância, na direção (dx, dy) do carro, a peça de centro pc aparece no lugar reservado para a próxima. */
    private float reach(float dx, float dy, float up) {
        float wx = cg.T[0] * dx + cg.N[0] * dy, wy = cg.T[1] * dx + cg.N[1] * dy, a = 0f, b = 9f; for (int i = 0; i < 13; i++) { float q = (a + b) * .5f; s.project(pc[0] + wx * q, pc[1] + wy * q, pc[2] + up, p3); if (p3[0] < (wantB - (dx > 0f ? .045f : 0f)) * s.W) a = q; else b = q; } return a;
    }
    private static final int[] AERO_N = {1, 15, 4, 2, 3, 5, 6};
    /** Lâmina, asa ou o conjunto de saias, aletas e difusor: esperam afastados, no alinhamento do encaixe, e deslizam até ele. */
    private void aero(float dt, boolean swap) {
        final float fit = FIT[cat]; int lv = t >= 0f ? neu : disp; tagA[2] = 0f;
        if (lv > 0 && (t < 0f && disp >= 0 || swap)) {
            hideAll(); float come = (1f - ease(dk)) * 7f, bob = .035f * (float) Math.sin(time * 1.7f); boolean main = true;
            for (int n : AERO_N) {
                int o = CarGL.piece(kit, lv - 1, n); if (o < 0) continue; centre(o, pc); float cx = pc[0], cy = pc[1], cz = pc[2], sd = Math.signum(kit.aPar[o + 1]), dx = n == 1 ? 1f : n == 15 || n == 4 ? -1f : n >= 5 ? .55f : 0f, dy = n == 2 || n == 3 || n >= 5 && n < 15 ? sd : 0f, up = n == 15 ? (pc[2] > 4.5f ? .12f : .42f) * kk : n == 1 ? .10f : .04f;
                float d = dy == 0f ? reach(dx, 0f, up) : (n >= 5 ? .60f : .75f) * kk * K, t0 = dy == 0f ? .30f : n < 4 ? .15f : .75f, t1 = dy == 0f ? fit : n < 4 ? 1.25f : 1.65f, u = t < 0f ? 0f : ease((t - t0) / (t1 - t0)); if (dy != 0f) d += come * .4f;
                float e = (1f - u) * d, ez = up * (1f - ease((u - .55f) / .45f)) + bob * (1f - u); cx += (cg.T[0] * dx + cg.N[0] * dy) * e + (dy == 0f ? come : 0f); cy += (cg.T[1] * dx + cg.N[1] * dy) * e; cz += ez;
                pose(n, o, cx, cy, cz, dy == 0f ? .10f * (1f - u) * (float) Math.sin(time * .9f) : 0f, 0f, 1f);
                if (t < 0f && main) {
                    s.project(cx, cy, cz, p3); tagB[0] = p3[0]; tagB[1] = p3[1] + p3[2] * (n == 15 ? .45f : n == 1 ? 0f : .32f) * kk * K; tagB[2] = ease(dk * 1.4f - .4f) * veil;
                    if (n == 4) { centre(CarGL.piece(kit, 1, 15), pc); s.project(pc[0], pc[1], pc[2], p3); } else { centre(o, pc); s.project(pc[0], pc[1], pc[2] + .16f, p3); } tagA[0] = p3[0]; tagA[1] = p3[1]; tagA[2] = n == 15 ? 0f : veil;
                }
                main = false;
                if (t >= 0f && dy != 0f && hit(t1)) { snd(n < 4 ? Race.SFX_FIT : Race.SFX_REPAIR); if (sd * cg.N[1] > 0f) weld(pc[0], pc[1], pc[2], 10); }
            }
            Stage.Item i = cg.kit(kit, lo.ch(), lv - 1, lv - 1, at16); if (i != null) i.dirt = .02f;
        } else if (t < 0f) { cg.ground((Encaixes.P[lo.chassis][Encaixes.X0]) * .7f, 0f, Encaixes.P[lo.chassis][Encaixes.H] * .8f, p3); s.project(p3[0], p3[1], p3[2], p3); tagA[0] = p3[0]; tagA[1] = p3[1]; tagA[2] = shown > 0 ? veil : 0f; }
        if (t >= 0f) {
            int o = CarGL.piece(kit, lv - 1, lv == 1 ? 1 : lv == 2 ? 15 : 4); if (o < 0) return; centre(o, pc); float r = kit.aPar[o + 5] * .7f * K, x = pc[0], y = pc[1], z = pc[2];
            if (hit(fit)) { snd(Race.SFX_FIT); vis.vp += lv == 1 ? .16f : -.16f; vis.vh -= .4f; for (int q = -1; q <= 1; q++) weld(x + cg.N[0] * r * q, y + cg.N[1] * r * q, z, 12); } if (hit(fit + .18f)) snd(Race.SFX_WELD);
            if (t > fit + .15f && t < fit + .85f && fx.r() < dt * 55f) { float q = t < fit + .5f ? .55f : -.55f; weld(x + cg.N[0] * r * q, y + cg.N[1] * r * q, z, 2); }
        }
    }
    /** Placas: as velhas são soltas e caem; as novas saem do cavalete e voam uma a uma até o lugar, onde são soldadas. */
    private void plates(float dt, boolean swap) {
        final float fit = FIT[cat]; int lv = t >= 0f ? neu : disp; float fr = st[4] * .215f, k = fr * K, base = (t >= 0f && old > 0) ? .75f : .15f, bx = (wantB - wantX) * s.W / ppm, by = 1.1f * K * kk, step = 0f, out = 0f;
        if (swap && old > 0) {   // as velhas
            order(2 + old); hideAll();
            for (int i = 0; i < nOrd; i++) {
                int n = ord[i], o = CarGL.piece(kit, 2 + old, n); centre(o, pc); float u = t - .10f - .035f * i, sd = Math.abs(kit.aPar[o + 1]) > .08f ? Math.signum(kit.aPar[o + 1]) : 0f, e = Math.max(0f, u), low = .10f, z = fall(pc[2], low, e - .10f), q = 1f - ease((t - 1.05f - .03f * i) / .22f); if (sd == 0f && kit.aPar[o + 2] > .8f) sd = cg.N[1] > 0f ? 1f : -1f;
                float away = K * (.30f * Math.min(1f, e * 9f) + 1.5f * e * (sd != 0f && n > 4 && n < 7 || n == 15 ? 2.2f : 1f)), fx1 = n == 1 ? 1f : n == 4 ? -1f : 0f, px = pc[0] + (cg.N[0] * sd * (fx1 == 0f ? 1f : 0f) + cg.T[0] * fx1) * away, py = pc[1] + (cg.N[1] * sd * (fx1 == 0f ? 1f : 0f) + cg.T[1] * fx1) * away;
                pose(n, o, px, py, z, .3f * e, sd * Math.min(1.45f, 2.6f * e) * (n >= 7 && n < 15 ? 1f : .15f), Math.max(0f, q)); if (i < 5 && hit(.20f + .035f * i + fallTime(pc[2], low))) { if (i % 2 == 0) snd(Race.SFX_FIT); puff(px, py, 4); }
            }
            if (t < 1.8f) cg.kit(kit, lo.ch(), 2 + old, 2 + old, at16);
        }
        if (lv > 0 && (t < 0f && disp >= 0 || t >= 0f)) {
            order(2 + lv); step = nOrd > 1 ? Math.min(.20f, (fit - .55f - base) / (nOrd - 1)) : 0f; out = t < 0f ? 0f : ease((t - base - step * nOrd - .1f) / .8f) * 7f; s.project(bx, by, .8f * k, p3); bx *= (wantB - wantX) * s.W / Math.max(1f, p3[0] - wantX * s.W); float px = bx + (1f - ease(dk)) * 6f + out, a = .12f + .20f * (float) Math.sin(time * .7f), zc = .82f * k; if (t >= 0f) a *= Math.max(0f, 1f - t * 3f);
            if (t < 0f || out < 6.9f) { Gfx.Mesh x = cg.mesh("x_" + lv); loose(px, by, 0f, a, 0f, 0f, k, false, w); Stage.Item i = cg.motor(x, lo.ch(), w, true); i.br = 0f; i.dirt = .03f; if (t > base + step * (nOrd - 1)) { i.first = x.gStart[1]; i.count = x.gCount[1]; } }
            if (t < 0f) { s.project(px, by, zc, p3); tagB[0] = p3[0]; tagB[1] = p3[1] + p3[2] * .52f * k; tagB[2] = ease(dk * 1.4f - .4f) * veil; }
            if (swap) {
                hideAll();
                for (int i = 0; i < nOrd; i++) {
                    int n = ord[i], o = CarGL.piece(kit, 2 + lv, n); float t0 = base + step * i, u = (t - t0) / .55f; if (u <= 0f) continue; centre(o, pc); if (u >= 1f) inPlace(n); else {
                        float e = ease(u), h = 4f * u * (1f - u) * (.55f + .10f * (i % 3)) * K * kk, sd = Math.signum(kit.aPar[o + 1]) * (Math.abs(kit.aPar[o + 1]) > .08f ? 1f : 0f), near = (1f - ease((u - .55f) / .45f)) * .45f * K; pose(n, o, px + (pc[0] - px) * e + cg.N[0] * sd * near * e, by + (pc[1] - by) * e + cg.N[1] * sd * near * e, zc + (pc[2] - zc) * e + h, (1f - e) * (1.8f - .5f * (i % 4)), 0f, .55f + .45f * Math.min(1f, u * 3f)); }
                    if (hit(t0 + .55f)) { if (i % 2 == 0) snd(i % 4 == 0 ? Race.SFX_FIT : Race.SFX_REPAIR); float sd = kit.aPar[o + 1] * cg.N[1]; if (sd > -.08f) weld(pc[0] + cg.N[0] * Math.signum(kit.aPar[o + 1]) * .06f, pc[1] + cg.N[1] * Math.signum(kit.aPar[o + 1]) * .06f, pc[2], 12); vis.vr += (sd > 0f ? .10f : -.10f) * cg.N[1]; }
                }
                Stage.Item i = cg.kit(kit, lo.ch(), 2 + lv, 2 + lv, at16); if (i != null) i.dirt = .02f;
            }
            if (t >= 0f) {
                if (hit(base + .75f) || hit(fit + .05f)) snd(Race.SFX_WELD); if (hit(fit)) { snd(Race.SFX_FIT); vis.vh -= .7f; }
                if (t > fit && t < fit + .75f && nOrd > 0 && fx.r() < dt * 60f) { int o = CarGL.piece(kit, 2 + lv, ord[Math.min(nOrd - 1, (int) ((t - fit) * 5f))]); centre(o, pc); weld(pc[0] + fx.rr() * .2f, pc[1], pc[2] + fx.rr() * .15f, 2); }
            }
        }
        cg.ground(st[0], (cg.N[1] > 0f ? 1f : -1f) * Encaixes.P[lo.chassis][Encaixes.HW], Encaixes.P[lo.chassis][Encaixes.H] * .55f, p3); s.project(p3[0], p3[1], p3[2], p3); tagA[0] = p3[0] - .10f * s.W; tagA[1] = p3[1]; tagA[2] = t < 0f ? veil : 0f;
    }
    /** Solda: clarão azulado e respingos. */
    void weld(float x, float y, float z, int n) {
        for (int i = 0; i < n; i++) { double a = fx.r() * 6.2832; float v = 1f + 3.4f * fx.r(); int j = fx.emit(Fx.STREAK, x, y, z, v * (float) Math.cos(a), .8f + 1.6f * fx.r(), v * (float) Math.sin(a) + 1f, .20f + .35f * fx.r(), .014f, .006f, fx.r() < .5f ? 0xFFFFF4D8 : 0xFFFFA030); fx.grav[j] = 12f; fx.drag[j] = 1f; fx.floor[j] = .02f; }
        fx.emit(Fx.GLOW, x, y, z, 0f, 0f, 0f, .10f, .45f, .95f, 0xA0BFD8FF);
    }

    // ------------------------------------------------------------------ cenário
    @Override public void back(Stage st) {
        st.mirror(0f, .34f, .5f); g.plate(st, tex[view], XE, XD, YB, YT, 1f, time);
        if (st.shadowSize > 1) g.shade(st, lo, yaw, cg.O[0], cg.O[1], 0f, 10f);
        Garage.done(st);
    }
    @Override public void shadow(Stage st, float[] lvp) { }
    @Override public void solid(Stage st) { }
    @Override public void blend(Stage st) { fx.draw(); }
    void free() { for (int i = 0; i < 2; i++) { if (tex[i] != 0) Gfx.delTex(tex[i]); tex[i] = 0; } }
}
