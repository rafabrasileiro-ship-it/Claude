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
    private static final float T_HOOK = .45f, T_IN = 1.0f, T_FIT = 2.95f, T_RUN = 3.3f, T_END = 4.3f;

    private final Garage g; private final Stage s; private final CarGL cg; private final Fx fx; private final int[] tex = new int[2];

    // o que a tela pede
    private Loadout want; private int wCat, wNext; private boolean asked; float wantX = .30f, wantY = .56f, wantB = .53f, zoom = 1f;
    // estado
    private boolean on; private Loadout lo; private int cat, view; private int shown, disp = -1, old, neu; private float t = -1f, dk, open, openV, time, off, offV, rpm; boolean hold;   // hold: o dedo segura o giro
    /** Claridade da imagem: some e volta na passagem entre a garagem e a bancada. */
    float veil = 1f;
    /** Onde estão na tela a peça instalada e a próxima (x, y em pixels, opacidade), para as etiquetas. */
    final float[] tagA = new float[3], tagB = new float[3];

    private final CarGL.Vis vis = new CarGL.Vis(); private final Rig ra = new Rig(), rb = new Rig(), ha = new Rig();
    private final float[] m = new float[12], p3 = new float[3], d3 = new float[3], home = new float[6], hang = new float[4], path = new float[15], st = new float[6];
    private float yaw, fz, frame, ppm;

    Bench(Garage g, Stage s, CarGL cg, Fx fx) { this.g = g; this.s = s; this.cg = cg; this.fx = fx; }

    /** Pede a bancada: veículo como está, estação (categoria da peça) e o nível a mostrar ao lado (−1 = nenhum). Chamar a cada quadro. */
    void ask(Loadout l, int cat, int next) { want = l; wCat = cat; wNext = next; asked = true; }
    /** A tela atual é outra: a bancada se despede (fecha o capô) e volta a garagem. */
    void leave() { asked = false; }
    /** A troca está acontecendo. */
    boolean busy() { return on && t >= 0f && t < T_END; }
    boolean shown() { return on && veil > .5f; }
    /** Pula para o fim da troca. */
    void skip() { if (busy()) { if (t < T_FIT) { last = t = T_FIT - .001f; rb.live = false; } else t = T_END; } }
    void drag(float dx) { off = Math.max(-.6f, Math.min(.6f, off - dx * 5f / Math.max(1f, s.W))); offV = 0f; }
    /** Níveis da troca em andamento: a peça que sai e a que entra. */
    int leaving() { return old; }
    int coming() { return neu; }
    /** Categorias que já têm a cena pronta; as outras são instaladas na hora. */
    static boolean knows(int cat) { return cat == Catalog.ENGINE; }

    // sons pedidos pela cena, tocados por quem tem o áudio
    private final int[] q = new int[8]; private int nq;
    private void snd(int id) { if (nq < q.length) q[nq++] = id; }
    int sound() { if (nq == 0) return -1; int r = q[0]; System.arraycopy(q, 1, q, 0, --nq); return r; }

    private static int viewOf(int cat) { return cat == Catalog.ENGINE ? 0 : 1; }
    private static String mesh(int cat, int lvl) { return CarGL.engine(lvl, true); }

    // ------------------------------------------------------------------ entrada e saída
    private boolean ready(Loadout l, int c, int next) {
        if (!g.ready(CarGL.car(l.chassis, true)) || CarGL.lid(l.chassis) && !g.ready(CarGL.cap(l.chassis)) || CarGL.bare(l.chassis) && !g.ready(CarGL.engine(l.part[Catalog.ENGINE], true))) return false;
        return g.ready(mesh(c, l.part[c])) && g.ready("o_gancho") && (next < 0 || g.ready(mesh(c, next)));
    }
    /** Avança a passagem entre as cenas; true = desenhar a bancada. */
    boolean turn(float dt) {
        if (!asked && !on) { veil = Math.min(1f, veil + dt * 5f); return false; }
        boolean stay = asked && on && lo.chassis == want.chassis && cat == wCat;
        if (stay) { veil = Math.min(1f, veil + dt * 4f); return true; }
        if (on && !asked && open > .02f) { shut(dt); if (open > .02f) return true; }
        veil = Math.max(0f, veil - dt * 6.5f);
        if (veil > 0f) return on;
        if (!asked) { on = false; fx.clear(); return false; }
        if (!ready(want, wCat, wNext)) return on;
        enter(); return true;
    }
    private void enter() {
        on = true; lo = want; cat = wCat; view = viewOf(cat); shown = lo.part[cat]; disp = wNext; dk = 0f; t = -1f; open = openV = 0f; off = offV = 0f; rpm = 0f; time = 0f; ra.live = rb.live = ha.live = false; vis.roll = vis.pitch = vis.heave = vis.vr = vis.vp = vis.vh = 0f; fx.clear();
        if (tex[view] == 0) tex[view] = Fx.tex2(s.fs, PLATE[view]);
        station();
    }
    /** Tampa descendo depressa ao sair. */
    private void shut(float dt) { if (openV > -1f) openV = -1f; openV -= 26f * dt; open += openV * dt; if (open <= 0f) { open = openV = 0f; snd(Race.SFX_SLAM); vis.vh -= .5f; } }
    /** Câmera da estação, gravada na malha do veículo: foco, giro e altura do quadro. */
    private void station() {
        Gfx.Mesh c = cg.mesh(CarGL.lid(lo.chassis) ? CarGL.cap(lo.chassis) : CarGL.car(lo.chassis, true)); int a = c.anchor(22) * 7; float[] P = c.aPar;
        st[0] = P[a]; st[1] = P[a + 1]; st[2] = P[a + 2]; st[3] = P[a + 3]; st[4] = P[a + 5];
    }

    // ------------------------------------------------------------------ quadro
    void draw(float dt, int ticks, int out) {
        time += dt; lo = want.chassis == lo.chassis && asked ? want : lo;
        if (!hold) { offV += (-14f * off - 7f * offV) * dt; off += offV * dt; }
        yaw = st[3] + off; fz = st[2]; frame = st[4]; camera(); int now = lo.part[cat];
        if (now != shown && t < 0f && veil > .5f) { old = shown; neu = now; if (disp != neu) { disp = neu; dk = 0f; } if (g.ready(mesh(cat, neu))) { t = 0f; shown = now; } }
        if (t >= 0f) { t += dt; if (t >= T_END) { t = -1f; disp = -1; dk = 0f; rb.live = false; } }
        if (t < 0f && asked && now == shown) {   // a próxima peça chega pela direita; se o jogador escolher outra, esta sai antes
            if (disp != wNext) { dk -= dt * 3.2f; if (dk <= 0f || disp < 0) { dk = 0f; if (wNext < 0) disp = -1; else if (g.ready(mesh(cat, wNext))) { disp = wNext; rb.live = false; } } } else if (disp >= 0 && open > .55f) dk = Math.min(1f, dk + dt * 1.5f);
        }
        if (asked || open <= 0f) { if (veil > .55f && asked) { if (openV == 0f && open == 0f && CarGL.lid(lo.chassis)) snd(Race.SFX_HOOD); openV += ((1f - open) * 46f - openV * 9.5f) * dt; open += openV * dt; } }
        vis.vr += (-260f * vis.roll - 11f * vis.vr) * dt; vis.roll += vis.vr * dt; vis.vp += (-260f * vis.pitch - 11f * vis.vp) * dt; vis.pitch += vis.vp * dt; vis.vh += (-240f * vis.heave - 13f * vis.vh) * dt; vis.heave += vis.vh * dt;
        fx.update(dt); s.begin(time); s.exposure = 1f; s.fade = veil; tagA[2] = tagB[2] = 0f;
        car(); engine(dt, ticks);
        s.light(.2f, .9f, fz * K + 2.0f, 4.4f, 3.4f, 3.15f, 2.7f); s.light(hang[0], 1.6f, hang[2] + 1.4f, 3.6f, 2.0f, 1.85f, 1.6f); s.light(-3.2f, -1.4f, 3.2f, 5f, 1.1f, .42f, .12f);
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
        cg.axes(yaw); cg.O[0] = -(cg.T[0] * st[0] + cg.N[0] * st[1]) * K; cg.O[1] = -(cg.T[1] * st[0] + cg.N[1] * st[1]) * K; cg.O[2] = 0f;
        cg.steer = 0f; cg.dist = 0f; cg.spinA = 0f; cg.heat = cg.soot = 0f; cg.wear = .16f; cg.dirt = .05f; cg.time = time; cg.slotColor = g.slot; cg.hi = true; cg.shadow = true; cg.nitro = 0f; cg.brake = .35f; cg.head = 1f; cg.recoil = 0f; cg.blink = cg.emp = false;
        cg.hood = Math.max(0f, open); cg.engine = false; cg.add(lo, vis); cg.engine = true; cg.hood = 0f;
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
            float sw = time * .9f, h = CarGL.ENG[disp][3] * k; hang[0] = bx + out; hang[1] = .25f; hang[2] = bz - h * .5f + ring + .05f * (float) Math.sin(sw * .8f); float turn = -.55f + .32f * (float) Math.sin(sw * .6f);
            if (t < T_IN) rb.put(hang[0] + .03f * (float) Math.sin(sw * 1.1f), hang[1], hang[2], dt);
            else { float u = ease((t - T_IN) / (T_FIT - T_IN)); route(a, c, hx, hy, hz + ring, false); along(4, u, p3); rb.put(p3[0], p3[1], p3[2], dt); float e = 1f - u; turn *= Math.min(1f, e * 1.6f); if (u > .82f) { float q = (1f - u) / .18f; rb.lx *= q; rb.ly *= q; } }
            lift(disp, rb, ang + turn, k); hook(rb, 0f);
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
    private float last = -1f;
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
