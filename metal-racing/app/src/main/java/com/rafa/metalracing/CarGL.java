package com.rafa.metalracing;

import java.nio.ByteBuffer;
import java.util.HashMap;

/**
 * Monta o veículo completo no motor 3D: carroceria sobre a suspensão, rodas que giram e esterçam, armas nos encaixes, nitro, jatos e aerofólio.
 * Tudo é malha sólida com buffer de profundidade: nenhuma peça depende de ordem de desenho.
 */
final class CarGL {
    static final float K = CarArt.SCALE;
    static final String[] W_FRONT = {"w_m60", "w_m60", "w_vulcan", "w_vulcan"}, W_HEAVY = {"w_pod", "w_morteiro", "w_emp"}, W_REAR = {"w_minas", "w_oleo", "w_napalm", "w_flak"};

    /** Movimento visual da carroceria de um carro (molas da suspensão) e o que muda de aparência com o uso. */
    static final class Vis {
        float roll, pitch, heave, vr, vp, vh, lvx, lvy, steer, dist, dirt = .12f, roll2; boolean was = true, init;
        float soot;
    }

    /** Referencial do carro: origem no chão, sob o centro; T = frente, N = +y do carro, U = teto. */
    final float[] O = new float[3], T = {1, 0, 0}, N = {0, 1, 0}, U = {0, 0, 1};
    private final float[] base = new float[12], body = new float[12], tmp = new float[12], loc = new float[12], wm = new float[12];

    private final Stage s; private final HashMap<String, Gfx.Mesh> cache = new HashMap<>();
    CarGL(Stage s) { this.s = s; }

    Gfx.Mesh mesh(String n) {
        Gfx.Mesh m = cache.get(n);
        if (m == null) { m = n.charAt(0) == 'p' ? stretch(n) : new Gfx.Mesh(s.fs, n + ".bin"); cache.put(n, m); }
        return m;
    }
    boolean has(String n) { return cache.containsKey(n); }
    void put(String n, Gfx.Mesh m) { Gfx.Mesh o = cache.put(n, m); if (o != null && o != m) o.free(); }
    void drop(String n) { Gfx.Mesh m = cache.remove(n); if (m != null) m.free(); }
    /** Antes de uma corrida: das malhas de corrida ficam só as de need; as peças da bancada saem (os veículos da garagem continuam). */
    void keep(java.util.Set<String> need) {
        for (String k : cache.keySet().toArray(new String[0])) { char c = k.charAt(0); boolean race = k.endsWith("b") && c != 'w'; if (race ? !need.contains(k) : "fsxto".indexOf(c) >= 0 || c == 'm' && !k.equals("m_0") || c == 'w' && Character.isDigit(k.charAt(2))) drop(k); }
        raws.clear();
    }
    static String car(int id, boolean hi) { return (id < 10 ? "v0" : "v") + id + (hi ? "" : "b"); }

    // ------------------------------------------------------------------ pneus do catálogo
    /** Grupos da malha do veículo: carroceria com os outros aros, aro em destaque (o que a oficina mostra), pneu em destaque e os outros pneus. */
    private static final int G_RIM = 1, G_TYRE = 2, G_REST = 3;
    /** Encaixes das rodas: um A_WHEEL por roda {nó, raio, meia largura, raio do aro, pneu de dentro, sinais, sombra} e o apoio do cavalete. */
    static final int A_WHEEL = 26, A_JACK = 27, DUAL = 1, SHOWN = 2, STEEL = 4;
    private final HashMap<String, ByteBuffer> raws = new HashMap<>();
    /** Pneu do tipo t (1..4) em medida padrão; os tipos do catálogo são esticados para cada roda. */
    static String tyre(int t, boolean hi) { return "t_" + t + (hi ? "" : "b"); }
    boolean hasRaw(String n) { return raws.containsKey(n); }
    void raw(String n, ByteBuffer b) { raws.put(n, b); }
    /** Na corrida, todos os pneus do veículo em uma malha só; na garagem, um por medida de roda (k = nó da roda). */
    static String tyres(int id, int t) { return "p" + id + "_" + t + "b"; }
    private static String tyreOf(int id, int t, int k) { return "p" + id + "_" + t + "_" + k; }
    /** O veículo id saiu da memória: os pneus feitos para ele saem também. */
    void forget(int id) { String p = "p" + id + "_"; for (String k : cache.keySet().toArray(new String[0])) if (k.startsWith(p) && !k.endsWith("b")) drop(k); }

    /** Monta a malha p<veículo>_<tipo>b (todas as rodas) ou p<veículo>_<tipo>_<nó> (uma roda) a partir do pneu padrão. */
    private Gfx.Mesh stretch(String n) {
        boolean hi = !n.endsWith("b"); String[] q = n.substring(1, hi ? n.length() : n.length() - 1).split("_"); int id = Integer.parseInt(q[0]), t = Integer.parseInt(q[1]), only = hi ? Integer.parseInt(q[2]) : -1;
        Gfx.Mesh c = mesh(car(id, hi)); String rn = tyre(t, hi); ByteBuffer g = raws.get(rn); if (g == null) raws.put(rn, g = Gfx.readAll(s.fs, rn + ".bin"));
        float big = .1f; for (int i = 0; i < c.nAnch; i++) if (c.aType[i] == A_WHEEL) big = Math.max(big, Math.max(c.aPar[i * 7 + 1] * 1.25f, Math.abs(c.aPar[i * 7 + 4]) + c.aPar[i * 7 + 2] * 1.3f));
        Gfx.Builder b = new Gfx.Builder(0f, 0f, 0f, big);
        for (int i = 0; i < c.nAnch; i++) {
            int o = i * 7, k = (int) c.aPar[o]; if (c.aType[i] != A_WHEEL || only >= 0 && k != only) continue;
            float[] P = c.aPar; int f = (int) P[o + 5]; boolean turn = !hi && c.nPar[k * 8 + 1] > 0f;
            wrap(b, g, P[o + 1], P[o + 2], P[o + 3], !hi && (f & STEEL) != 0 ? P[o + 4] : 0f, hi ? 0 : k, (int) P[o + 6], (f & STEEL) != 0, turn);
            if (!hi && (f & DUAL) != 0) wrap(b, g, P[o + 1], P[o + 2], P[o + 3], P[o + 4], k, (int) P[o + 6], false, turn);
        }
        return b.build();
    }
    /** O pneu padrão sozinho, sem esticar. */
    Gfx.Mesh whole(int t) { String rn = tyre(t, true); ByteBuffer g = raws.get(rn); if (g == null) raws.put(rn, g = Gfx.readAll(s.fs, rn + ".bin")); Gfx.Builder b = new Gfx.Builder(0f, 0f, 0f, 1.25f); wrap(b, g, 1f, .412f, .60f, 0f, 0, 0, false, false); return b.build(); }
    /** Um pneu padrão (raio 1, meia largura .412, aro .60) na medida da roda. Roda de aço: vira uma cinta com as garras, justa por fora do aro. */
    private static void wrap(Gfx.Builder b, ByteBuffer g, float r, float hw, float rr, float off, int node, int shade, boolean steel, boolean turn) {
        int nv = g.getInt(4), ni = g.getInt(8), o = 52 + 36 * g.getInt(12) + 32 * g.getInt(16) + 8 * g.getInt(20), v0 = b.verts; float sc = g.getFloat(24) / 32767f, sy = hw / .412f, d = turn ? -1f : 1f; if (steel) { rr = r * .97f; r *= 1.02f; } final float sr = (r - rr) / .40f;
        for (int i = 0; i < nv; i++, o += Gfx.STRIDE) {
            float x = g.getShort(o) * sc, y = g.getShort(o + 2) * sc, z = g.getShort(o + 4) * sc, q = (float) Math.sqrt(x * x + z * z), k = (q <= 1f ? rr + (q - .60f) * sr : r + (q - 1f) * r) / q, nx = g.get(o + 8) / sr, ny = g.get(o + 9) / sy, nz = g.get(o + 10) / sr, l = 1f / (float) Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-9f);
            int m = g.get(o + 16) & 255; if (steel && m == Kit.TYRE) m = Kit.STEEL;
            b.vert(d * x * k, d * y * sy + off, z * k, d * nx * l, d * ny * l, nz * l, g.getShort(o + 12) / 256f, g.getShort(o + 14) / 256f, m, node, (g.get(o + 18) & 255) / 255f, g.getShort(o + 6) / 32767f); b.v.put(b.v.position() - 1, (byte) shade);
        }
        for (int i = 0; i < ni; i += 3, o += 6) b.tri(v0 + (g.getShort(o) & 65535), v0 + (g.getShort(o + 2) & 65535), v0 + (g.getShort(o + 4) & 65535));
    }
    /** Roda em destaque do veículo de malha m (índice do encaixe) ou -1. */
    static int shownWheel(Gfx.Mesh m) { for (int i = 0; i < m.nAnch; i++) if (m.aType[i] == A_WHEEL && ((int) m.aPar[i * 7 + 5] & SHOWN) != 0) return i; return -1; }
    /** noWheel = a roda em destaque está fora do veículo (quem chama a desenha com wheel). */
    boolean noWheel;
    private static void like(Stage.Item q, Stage.Item t) { q.dirt = t.dirt; q.hgt = t.hgt; q.wear = t.wear; q.soot = t.soot; q.roll = t.roll; q.br = t.br; }
    private static void sameNodes(Stage.Item q, Stage.Item t) { System.arraycopy(t.node, 0, q.node, 0, t.nNode * 12); q.nNode = t.nNode; }
    /** Pneus do tipo tp nas rodas do veículo já montado no item t. */
    private void tyres(Gfx.Mesh m, Stage.Item t, Catalog.Chassis ch, int id, int tp) {
        boolean steel = false; for (int i = 0; i < m.nAnch; i++) if (m.aType[i] == A_WHEEL && ((int) m.aPar[i * 7 + 5] & STEEL) != 0) steel = true;
        boolean own = tp == 0 || steel; int end = own ? m.count : m.gStart[G_TYRE];
        if (noWheel) { t.count = m.gStart[G_RIM]; if (own && m.gCount[G_REST] > 0) { Stage.Item q = item(m, ch, body); like(q, t); sameNodes(q, t); q.first = m.gStart[G_REST]; q.count = m.gCount[G_REST]; } } else if (end != m.count) t.count = end;
        if (tp == 0) return;
        if (!hi) { Stage.Item q = item(mesh(tyres(id, tp)), ch, body); like(q, t); sameNodes(q, t); return; }
        for (int i = 0; i < m.nAnch; i++) if (m.aType[i] == A_WHEEL && !(noWheel && ((int) m.aPar[i * 7 + 5] & SHOWN) != 0)) { System.arraycopy(t.node, (int) m.aPar[i * 7] * 12, tmp, 0, 12); tyreAt(m, i, ch, id, tp, tmp, t); }
    }
    /** O pneu da roda do encaixe i, com a matriz at do nó dela; rodas de mesma medida usam a mesma malha. */
    private void tyreAt(Gfx.Mesh m, int i, Catalog.Chassis ch, int id, int tp, float[] at, Stage.Item look) {
        int o = i * 7, f = i, k = (int) m.aPar[o]; float[] P = m.aPar; for (int j = 0; j < f; j++) if (m.aType[j] == A_WHEEL && Math.abs(P[j * 7 + 1] - P[o + 1]) < .002f && Math.abs(P[j * 7 + 2] - P[o + 2]) < .004f && Math.abs(P[j * 7 + 3] - P[o + 3]) < .004f && ((int) P[j * 7 + 5] & STEEL) == ((int) P[o + 5] & STEEL)) { f = j; break; }
        Gfx.Mesh g = mesh(tyreOf(id, tp, (int) P[f * 7])); boolean turn = m.nPar[k * 8 + 1] > 0f; int fl = (int) P[o + 5];
        for (int c = 0; c < ((fl & DUAL) != 0 ? 2 : 1); c++) {
            float off = c == 1 || (fl & STEEL) != 0 ? P[o + 4] : 0f, d = turn ? -1f : 1f;
            for (int r = 0; r < 12; r += 4) { wm[r] = at[r] * d; wm[r + 1] = at[r + 1] * d; wm[r + 2] = at[r + 2]; wm[r + 3] = at[r + 3] + at[r + 1] * off; }
            Stage.Item q = item(g, ch, wm); if (look != null) like(q, look); else { q.br = 0f; q.dirt = .02f; } node(q, 0, wm);
        }
    }
    /** A roda em destaque solta do veículo: aro e pneu do tipo tp, na matriz at (a do nó da roda, com a escala). */
    void wheel(Loadout lo, int tp, float[] at) {
        Gfx.Mesh m = mesh(car(lo.chassis, true)); int i = shownWheel(m); if (i < 0) return; int k = (int) m.aPar[i * 7]; boolean steel = ((int) m.aPar[i * 7 + 5] & STEEL) != 0;
        Stage.Item t = item(m, lo.ch(), at); t.br = 0f; t.dirt = .03f; t.first = m.gStart[G_RIM]; t.count = m.gCount[G_RIM] + (tp == 0 && !steel ? m.gCount[G_TYRE] : 0); node(t, k, at);
        if (tp > 0) tyreAt(m, i, lo.ch(), lo.chassis, tp, at, null);
    }
    /** Matriz no mundo do nó n do veículo montado por último, sem giro nem esterço. */
    void rest(Gfx.Mesh m, int n, float[] o) { set(loc, 1f, 0f, 0f, m.nPar[n * 8], 0f, 1f, 0f, m.nPar[n * 8 + 1], 0f, 0f, 1f, m.nPar[n * 8 + 2]); mul(base, loc, o); }

    // ------------------------------------------------------------------ capô e motor
    /** Veículos sem capô de abrir, e os que levam o motor à mostra: neles o motor comprado aparece sempre, também na corrida. */
    private static final int NO_LID = 1 | 1 << 1 | 1 << 7 | 1 << 24, BARE = NO_LID | 1 << 21;
    static boolean lid(int id) { return (NO_LID >> id & 1) == 0; }
    static boolean bare(int id) { return (BARE >> id & 1) != 0; }
    /** Tampa e cofre do motor (a malha completa vem sem a tampa; a de corrida é inteira). */
    static String cap(int id) { return (id < 10 ? "c0" : "c") + id; }
    static String engine(int lvl, boolean hi) { return "m_" + lvl + (hi ? "" : "b"); }
    /** Os seis motores: traseira, frente, largura e altura da malha, sem as correntes do içamento. */
    static final float[][] ENG = {{-.410f, .325f, .762f, .624f}, {-.466f, .381f, .860f, .667f}, {-.466f, .381f, .951f, .588f}, {-.525f, .446f, .860f, .653f}, {-.566f, .481f, .821f, .650f}, {-.678f, .648f, .832f, .773f}};
    /** Onde o motor de nível lvl se apoia no veículo de malha m: x, y, z, direção das polias (x, y) e escala. */
    static void seat(Gfx.Mesh m, int lvl, float[] o) {
        int a = m.anchor(21) * 7, l = m.anchor(23) * 7; float[] E = ENG[lvl], P = m.aPar; float s = Math.min(P[a + 6], Math.min(P[l + 3] / (E[1] - E[0]), Math.min(Math.abs(P[l + 4]) / E[2], (P[l + 2] - P[a + 2]) / E[3]))), c = -(E[0] + E[1]) * .5f * s;
        o[0] = P[a] + P[a + 3] * c; o[1] = P[a + 1] + P[a + 4] * c; o[2] = P[a + 2]; o[3] = P[a + 3]; o[4] = P[a + 4]; o[5] = s;
    }
    /** Abertura do capô (0..1) e giro das polias do motor; engine = false: quem chama desenha o motor. */
    float hood, crank; boolean engine = true; private final float[] lidM = new float[12], st6 = new float[6]; private float[] host = body; private int onLid;
    final float[] bodyM() { return body; }

    /** Um motor na matriz at (já com a escala), com ou sem as correntes do içamento. */
    Stage.Item motor(Gfx.Mesh m, Catalog.Chassis ch, float[] at, boolean chains) {
        Stage.Item t = item(m, ch, at); if (!chains) t.count = m.gCount[0]; node(t, 0, at);
        for (int n = 1; n < m.nNodes; n++) { int o = n * 8; float a = crank * .078f / m.nPar[o + 3], c1 = (float) Math.cos(a), s1 = (float) Math.sin(a); set(loc, 1f, 0f, 0f, m.nPar[o], 0f, c1, -s1, m.nPar[o + 1], 0f, s1, c1, m.nPar[o + 2]); mul(at, loc, tmp); node(t, n, tmp); }
        return t;
    }
    /** Lugar do motor lvl no referencial da carroceria → matriz no mundo. */
    void seated(Gfx.Mesh m, int lvl, float[] o) { seat(m, lvl, st6); float x = st6[3] * st6[5], y = st6[4] * st6[5]; set(loc, x, -y, 0f, st6[0], y, x, 0f, st6[1], 0f, 0f, st6[5], st6[2]); mul(body, loc, o); }

    /** Tampa na posição atual e, aberta, o forro e o cofre. */
    private void hood(Gfx.Mesh c, Catalog.Chassis ch, Stage.Item car) {
        onLid = 0; int a = c.anchor(25); if (a >= 0 && hood > 0f) onLid = Math.round(c.aPar[a * 7 + 6]);
        for (int g = 0; g < (hood > .002f ? 2 : 1); g++) {
            Stage.Item t = item(c, ch, body); t.dirt = car.dirt; t.hgt = car.hgt; t.soot = car.soot; t.first = c.gStart[g]; t.count = g == 0 ? c.gCount[0] : c.gCount[1] + c.gCount[2]; node(t, 0, body);
            for (int n = 1; n < c.nNodes; n++) {
                int o = n * 8; float x = c.nPar[o], y = c.nPar[o + 1], z = c.nPar[o + 2], w = c.nPar[o + 5] * hood, c1 = (float) Math.cos(w), s1 = (float) Math.sin(w);
                if (c.nPar[o + 4] == 0f) set(loc, c1, 0f, -s1, x, 0f, 1f, 0f, y, s1, 0f, c1, z); else set(loc, 1f, 0f, 0f, x, 0f, c1, -s1, y, 0f, s1, c1, z);
                mul(body, loc, tmp); node(t, n, tmp); if (n > 1) continue;
                loc[3] -= loc[0] * x + loc[1] * y + loc[2] * z; loc[7] -= loc[4] * x + loc[5] * y + loc[6] * z; loc[11] -= loc[8] * x + loc[9] * y + loc[10] * z; mul(body, loc, lidM);
            }
        }
    }

    // ------------------------------------------------------------------ aerodinâmica e blindagem
    /** Kit feito sob medida para o chassi: grupos 0 a 2 = aerodinâmica (somam-se nível a nível), 3 a 5 = placas da blindagem (uma por nível). */
    static String kit(int id, boolean hi) { return (id < 10 ? "k0" : "k") + id + (hi ? "" : "b"); }
    static boolean kitted(Loadout l) { return l.part[Catalog.AERO] > 0 || l.part[Catalog.ARMOR] > 0; }
    /** false: quem chama desenha o kit (a bancada, com as peças ainda a caminho). */
    boolean kits = true;
    /** Um encaixe por peça do kit: centro {x, y, z}, nó, 0, raio e grupo. */
    static final int A_PIECE = 28;
    /** Início dos dados da peça (grupo g, nó n) em m.aPar, ou -1. */
    static int piece(Gfx.Mesh m, int g, int n) { for (int i = 0; i < m.nAnch; i++) if (m.aType[i] == A_PIECE && m.aPar[i * 7 + 3] == n && m.aPar[i * 7 + 6] == g) return i * 7; return -1; }
    /** Os grupos g0..g1 do kit na carroceria; at = 16 matrizes no mundo para as peças ainda a caminho (null = todas no lugar). */
    Stage.Item kit(Gfx.Mesh m, Catalog.Chassis ch, int g0, int g1, float[] at) {
        int n = 0; for (int g = g0; g <= g1; g++) n += m.gCount[g]; if (n == 0) return null;
        Stage.Item t = item(m, ch, body); t.first = m.gStart[g0]; t.count = n; t.dirt = dirt * .6f; if (at != null) { t.br = 0f; System.arraycopy(at, 0, t.node, 0, m.nNodes * 12); t.nNode = m.nNodes; return t; }
        for (int k = 0; k < m.nNodes; k++) node(t, k, k == 15 && g0 > 2 && hood > .002f ? lidM : body);   // as placas da tampa abrem com ela
        return t;
    }
    private void kit(Loadout lo, Catalog.Chassis ch) {
        Gfx.Mesh m = mesh(kit(lo.chassis, hi)); int a = lo.part[Catalog.AERO], b = lo.part[Catalog.ARMOR];
        if (a > 0) kit(m, ch, 0, a - 1, null); if (b > 0) kit(m, ch, 2 + b, 2 + b, null);
    }

    // ------------------------------------------------------------------ matrizes 3×4 (linhas)
    static void mul(float[] a, float[] b, float[] o) {
        for (int r = 0; r < 12; r += 4) {
            float x = a[r], y = a[r + 1], z = a[r + 2], w = a[r + 3];
            float p = x * b[0] + y * b[4] + z * b[8], q = x * b[1] + y * b[5] + z * b[9], t = x * b[2] + y * b[6] + z * b[10], u = x * b[3] + y * b[7] + z * b[11] + w;
            o[r] = p; o[r + 1] = q; o[r + 2] = t; o[r + 3] = u;
        }
    }
    static void set(float[] o, float a, float b, float c, float x, float d, float e, float f, float y, float g, float h, float i, float z) {
        o[0] = a; o[1] = b; o[2] = c; o[3] = x; o[4] = d; o[5] = e; o[6] = f; o[7] = y; o[8] = g; o[9] = h; o[10] = i; o[11] = z;
    }
    private static void node(Stage.Item t, int k, float[] m) { System.arraycopy(m, 0, t.node, k * 12, 12); if (k >= t.nNode) t.nNode = k + 1; }

    /** Ponto do carro (unidades do modelo, preso à carroceria) → mundo. Vale para o último carro montado. */
    void point(float x, float y, float z, float[] o) {
        for (int r = 0; r < 3; r++) o[r] = body[r * 4] * x + body[r * 4 + 1] * y + body[r * 4 + 2] * z + body[r * 4 + 3];
    }

    /** Direção presa à carroceria → mundo (unitária). */
    void dir(float x, float y, float z, float[] o) {
        float l = 0f; for (int r = 0; r < 3; r++) { o[r] = body[r * 4] * x + body[r * 4 + 1] * y + body[r * 4 + 2] * z; l += o[r] * o[r]; }
        l = (float) Math.sqrt(l) + 1e-9f; o[0] /= l; o[1] /= l; o[2] /= l;
    }
    /** Ponto do carro preso às rodas (sem a inclinação da suspensão) → mundo. */
    void ground(float x, float y, float z, float[] o) {
        for (int r = 0; r < 3; r++) o[r] = base[r * 4] * x + base[r * 4 + 1] * y + base[r * 4 + 2] * z + base[r * 4 + 3];
    }

    void axes(float yaw) {
        float c = (float) Math.cos(yaw), q = (float) Math.sin(yaw);
        T[0] = c; T[1] = q; T[2] = 0f; N[0] = -q; N[1] = c; N[2] = 0f; U[0] = U[1] = 0f; U[2] = 1f;
    }
    /** Recalcula N = U × T e volta a deixar T perpendicular a U. */
    void ortho() {
        float d = T[0] * U[0] + T[1] * U[1] + T[2] * U[2];
        T[0] -= d * U[0]; T[1] -= d * U[1]; T[2] -= d * U[2];
        float l = (float) Math.sqrt(T[0] * T[0] + T[1] * T[1] + T[2] * T[2]); if (l < 1e-5f) { T[0] = 1f; T[1] = T[2] = 0f; l = 1f; }
        T[0] /= l; T[1] /= l; T[2] /= l;
        N[0] = U[1] * T[2] - U[2] * T[1]; N[1] = U[2] * T[0] - U[0] * T[2]; N[2] = U[0] * T[1] - U[1] * T[0];
    }

    /** Molas da suspensão: inclina para trás ao acelerar, mergulha ao frear, aderna nas curvas e absorve a queda. */
    void tick(Vis v, Car c, float dt, float bump) {
        if (dt <= 0f) return;
        float fx = (float) Math.cos(c.iyaw), fy = (float) Math.sin(c.iyaw);
        if (!v.init) { v.init = true; v.lvx = c.vx; v.lvy = c.vy; v.steer = c.steer; }
        float ax = (c.vx - v.lvx) / dt, ay = (c.vy - v.lvy) / dt; v.lvx = c.vx; v.lvy = c.vy;
        float al = Math.max(-45f, Math.min(45f, ax * fx + ay * fy)), at = Math.max(-45f, Math.min(45f, -ax * fy + ay * fx));
        boolean air = !c.grounded && !c.inLoop;
        if (v.was && !c.grounded) v.vh += 0f;
        if (!v.was && c.grounded) v.vh -= Math.min(3.2f, 1.1f + Math.abs(c.vz) * .08f + 1.2f);
        v.was = c.grounded || c.inLoop;
        float soft = c.ch.shape == Catalog.SH_LOCO || c.ch.shape == Catalog.SH_HALFTRACK || c.ch.shape == Catalog.SH_APC ? .35f : c.ch.shape == Catalog.SH_JET ? .5f : c.ch.shape == Catalog.SH_WEDGE ? .6f : 1f;
        float tr = air ? 0f : at * .0021f * soft, tp = air ? 0f : al * .0016f * soft, th = air ? .09f * soft : 0f;
        int n = Math.max(1, (int) Math.ceil(dt / .009f)); float h = dt / n;
        for (int i = 0; i < n; i++) {
            v.vr += ((tr - v.roll) * 150f - v.vr * 13f) * h; v.roll += v.vr * h;
            v.vp += ((tp - v.pitch) * 150f - v.vp * 13f) * h; v.pitch += v.vp * h;
            v.vh += ((th - v.heave) * 190f - v.vh * 12f) * h; v.heave += v.vh * h;
        }
        v.roll = Math.max(-.11f, Math.min(.11f, v.roll)); v.pitch = Math.max(-.09f, Math.min(.09f, v.pitch)); v.heave = Math.max(-.13f, Math.min(.12f, v.heave));
        if (bump > 0f) { v.vh += ((float) Math.random() - .5f) * bump; v.vr += ((float) Math.random() - .5f) * bump * .5f; }
        v.steer += (c.steer - v.steer) * Math.min(1f, dt * 14f);
        v.dist = c.wheelA * .55f;
        float want = c.alive ? Math.max(0f, Math.min(1f, (.62f - c.hp / Math.max(1f, c.maxHp)) * 1.7f)) : 1f; v.soot += (want - v.soot) * Math.min(1f, dt * 3f);
    }

    static float lin(int c) { return (float) Math.pow((c & 255) / 255f, 2.2f) * .62f; }
    static void color(float[] o, int c) { o[0] = lin(c >> 16); o[1] = lin(c >> 8); o[2] = lin(c); }

    // aparência do carro a montar (preenchida por quem chama)
    float steer, dist, spinA, heat, soot, wear, dirt, nitro, brake, head, recoil, time; int slotColor, pin; boolean blink, emp, hi, shadow = true;

    /** Acrescenta ao quadro todas as peças do veículo na pose (O, T, N, U). v = suspensão (null = parado). */
    void add(Loadout lo, Vis v) {
        Catalog.Chassis ch = lo.ch(); int id = lo.chassis; float[] P = Encaixes.P[id];
        set(base, T[0] * K, N[0] * K, U[0] * K, O[0], T[1] * K, N[1] * K, U[1] * K, O[1], T[2] * K, N[2] * K, U[2] * K, O[2]);
        float ro = v == null ? 0f : v.roll, pi = v == null ? 0f : v.pitch, he = v == null ? 0f : v.heave;
        if (ch.shape == Catalog.SH_HOVER) he += .05f * (float) Math.sin(time * 2.3f);
        // inclina em torno do centro de rolagem (z = 0,45): arfagem em y, rolagem em x
        float cp = (float) Math.cos(pi), sp = (float) Math.sin(pi), cr = (float) Math.cos(ro), sr = (float) Math.sin(ro); final float zc = .45f;
        set(loc, cp, -sp * sr, -sp * cr, sp * cr * zc, 0f, cr, -sr, sr * zc, sp, cp * sr, cp * cr, zc + he - cp * cr * zc);
        mul(base, loc, body);
        Gfx.Mesh m = mesh(car(id, hi));
        Stage.Item t = item(m, ch, body);
        t.dirt = dirt; t.hgt = Math.min(1.25f, P[Encaixes.H] * .62f); t.wear = wear; t.soot = soot;
        t.roll = -dist / (K * .16f); t.roll -= (float) Math.floor(t.roll);
        for (int n = 0; n < m.nNodes; n++) {
            int o = n * 8; float x = m.nPar[o], y = m.nPar[o + 1], z = m.nPar[o + 2], r = m.nPar[o + 3], a = m.nPar[o + 4], b = m.nPar[o + 5], cc = m.nPar[o + 6], d = m.nPar[o + 7];
            switch (m.nType[n]) {
                case Gfx.N_WHEEL: {
                    float st = a * steer * (ch.shape == Catalog.SH_TRIKE ? .55f : .48f), ph = cc * dist / (K * Math.max(.1f, r)), cs = (float) Math.cos(st), ss = (float) Math.sin(st), c1 = (float) Math.cos(ph), s1 = (float) Math.sin(ph);
                    // Rz(esterço) · Ry(giro): o topo da roda vai para a frente
                    set(loc, cs * c1, -ss, cs * s1, x, ss * c1, cs, ss * s1, y, -s1, 0f, c1, z);
                    mul(base, loc, tmp); break; }
                case Gfx.N_SPIN: {
                    float ph = a == 2f ? spinA : a == 3f ? time * 26f : a == 4f ? time * 22f : time * 7f, c1 = (float) Math.cos(ph), s1 = (float) Math.sin(ph);
                    if (a == 3f) set(loc, c1, -s1, 0f, x, s1, c1, 0f, y, 0f, 0f, 1f, z); else set(loc, 1f, 0f, 0f, x, 0f, c1, -s1, y, 0f, s1, c1, z);
                    mul(body, loc, tmp); break; }
                case Gfx.N_ROD: {
                    float th = a - dist / (K * Math.max(.1f, cc)), rc = r * (float) Math.cos(th), rs = r * (float) Math.sin(th);
                    if (b < .5f) set(loc, 1f, 0f, 0f, x + rc, 0f, 1f, 0f, y, 0f, 0f, 1f, z + rs);
                    else if (b < 1.5f) { float q = -rs / d, c1 = (float) Math.sqrt(1f - q * q); set(loc, c1, 0f, -q, x + rc, 0f, 1f, 0f, y, q, 0f, c1, z + rs); }
                    else set(loc, 1f, 0f, 0f, x + rc + (float) Math.sqrt(d * d - rs * rs) - d, 0f, 1f, 0f, y, 0f, 0f, 1f, z);
                    mul(base, loc, tmp); break; }
                default: System.arraycopy(body, 0, tmp, 0, 12);
            }
            node(t, n, tmp);
        }
        if (m.gStart.length == 4) tyres(m, t, ch, id, lo.part[Catalog.TIRES]);
        onLid = 0; Gfx.Mesh c = null; if (hi && lid(id)) hood(c = mesh(cap(id)), ch, t);
        if (engine && bare(id)) { seated(c != null ? c : m, lo.part[Catalog.ENGINE], tmp2); motor(mesh(engine(lo.part[Catalog.ENGINE], hi)), ch, tmp2, false); }
        if (kits && kitted(lo)) kit(lo, ch);
        weapons(lo, ch, P, m); host = body;
    }
    private final float[] tmp2 = new float[12];

    private Stage.Item item(Gfx.Mesh m, Catalog.Chassis ch, float[] at) {
        Stage.Item t = s.add(m);
        color(t.paint, pin != 0 ? pin : ch.color); color(t.slot, slotColor); t.paint2[0] = t.paint2[1] = t.paint2[2] = .5f;
        t.cast = shadow; t.heat = heat; t.dirt = dirt * .35f; t.hgt = .01f; t.wear = wear; t.soot = soot * .8f;
        float pul = .5f + .5f * (float) Math.sin(time * 5f);
        t.lit[1] = head; t.lit[2] = brake; int bk = (int) (time * 5f) & 3; t.lit[3] = bk < 2 ? 1.6f : .12f; t.lit[4] = bk < 2 ? .12f : 1.6f; t.lit[5] = nitro; t.lit[7] = .75f + .25f * pul;
        if (blink) { t.flash[0] = .16f; t.flash[1] = .62f; t.flash[2] = 1.5f; }   // contorno de energia: o carro continua sólido
        if (emp) { float f = Math.random() < .5 ? .9f : .15f; t.flash[0] = .05f * f; t.flash[1] = .22f * f; t.flash[2] = .60f * f; }
        t.bx = O[0] + U[0] * 2f; t.by = O[1] + U[1] * 2f; t.bz = O[2] + U[2] * 2f; t.br = 9.5f;
        return t;
    }

    static final int A_LEVEL = 29;
    private int lev, slotNow = -1; private boolean low;   // low = arma presa por baixo (caça): a peça sobe do chão
    /** Oficina: a arma addSlot recebe a peça do nível novo (ou, com addAll, chega inteira). addUp = altura em que a peça está (0 = no lugar, < 0 = ainda não apareceu); addAt = pontos do mundo onde ela encaixa. */
    int addSlot = -1, addN; boolean addAll, addLow; float addUp; final float[] addAt = new float[12];
    /** Mostra na arma só o que o nível dela já tem; a peça que está chegando vem de cima. */
    private void level(Stage.Item t, Gfx.Mesh m, Catalog.Chassis ch) {
        int g = Math.max(0, Math.min(lev, m.gStart.length - 1)); boolean here = slotNow == addSlot && (addAll || g > 0), come = here && addUp != 0f;
        if (m.gStart.length > 1) { int e = come && !addAll ? g - 1 : g; t.count = m.gStart[e] + m.gCount[e]; } if (!here) return;
        int a = -1; for (int i = 0; i < m.nAnch; i++) if (m.aType[i] == A_LEVEL && m.aPar[i * 7 + 3] == (addAll ? 0 : g)) a = i * 7; float x = a < 0 ? 0f : m.aPar[a], y = a < 0 ? 0f : m.aPar[a + 1], z = a < 0 ? .2f : m.aPar[a + 2];
        addLow = low; if (addN < 4) { for (int r = 0; r < 3; r++) addAt[addN * 3 + r] = wm[r * 4] * x + wm[r * 4 + 1] * y + wm[r * 4 + 2] * z + wm[r * 4 + 3]; addN++; } if (!come) return;
        float up = low ? addUp * -.62f : addUp; if (addAll) { for (int n = 0; n < m.nNodes; n++) if (addUp < 0f) java.util.Arrays.fill(t.node, n * 12, n * 12 + 12, 0f); else t.node[n * 12 + 11] += up; return; }
        if (addUp < 0f) return; Stage.Item u = item(m, ch, wm); u.flip = t.flip; u.first = m.gStart[g]; u.count = m.gCount[g]; u.nNode = t.nNode; System.arraycopy(t.node, 0, u.node, 0, t.nNode * 12); for (int n = 0; n < u.nNode; n++) u.node[n * 12 + 11] += up;
    }

    /** Uma arma: malha m no ponto (x, y, z) da carroceria; side = -1 espelha a peça; roll180 = pendurada (de cabeça para baixo). */
    private Stage.Item mount(String name, Catalog.Chassis ch, float x, float y, float z, float kx, int side, boolean hang) {
        Gfx.Mesh m = mesh(name);
        float h = hang ? -1f : 1f, my = side * h;
        set(loc, kx, 0f, 0f, x, 0f, my * (kx == 1f ? 1f : 1f), 0f, y, 0f, 0f, h, z);
        mul(host, loc, wm);
        Stage.Item t = item(m, ch, wm); t.flip = side < 0;
        for (int n = 0; n < m.nNodes; n++) {
            if (m.nType[n] == Gfx.N_SPIN) {
                int o = n * 8; float c1 = (float) Math.cos(spinA * side), s1 = (float) Math.sin(spinA * side);
                set(loc, 1f, 0f, 0f, m.nPar[o], 0f, c1, -s1, m.nPar[o + 1], 0f, s1, c1, m.nPar[o + 2]); mul(wm, loc, tmp); node(t, n, tmp);
            } else node(t, n, wm);
        }
        if (slotNow >= 0) level(t, m, ch);
        return t;
    }

    private void weapons(Loadout lo, Catalog.Chassis ch, float[] P, Gfx.Mesh car) {
        boolean jet = ch.shape == Catalog.SH_JET; int w = lo.weapon[0]; slotNow = 0; lev = lo.wlvl[0]; low = jet;
        if (w >= 0) {
            String n = W_FRONT[w]; host = (onLid & (Catalog.isDual(w) ? 2 : 1)) != 0 ? lidM : body;
            if (jet) for (int sd = -1; sd <= 1; sd += 2) mount(n, ch, P[Encaixes.DX] - recoil, sd * P[Encaixes.DY], P[Encaixes.DZ], 1f, sd, true);
            else if (Catalog.isDual(w)) for (int sd = -1; sd <= 1; sd += 2) mount(n, ch, P[Encaixes.DX] - recoil, sd * P[Encaixes.DY], P[Encaixes.DZ], 1f, sd, false);
            else mount(n, ch, P[Encaixes.GX] - recoil, 0f, P[Encaixes.GZ], 1f, 1, false);
        }
        w = lo.weapon[1]; slotNow = 1; lev = lo.wlvl[1]; low = jet && w == Catalog.W_MISSILE;
        if (w >= 0) {   // no caça o míssil vai na barriga e o resto no dorso
            host = (onLid & (jet && w != Catalog.W_MISSILE ? 16 : 4)) != 0 ? lidM : body;
            if (jet && w == Catalog.W_MISSILE) mount("w_podf", ch, P[Encaixes.HX], 0f, P[Encaixes.HZ], 1f, 1, false);
            else { Stage.Item t = mount(W_HEAVY[w], ch, P[Encaixes.TX], 0f, P[Encaixes.TZ], 1f, 1, false); if (w == Catalog.W_EMP) t.lit[5] = .45f + .4f * (float) Math.sin(time * 6f); }
        }
        w = lo.weapon[2]; host = body; slotNow = 2; lev = lo.wlvl[2]; low = false;
        if (w >= 0) mount(W_REAR[w], ch, P[Encaixes.RX], 0f, P[Encaixes.RZ], 1f, 1, false);
        w = lo.weapon[3]; slotNow = 3; lev = lo.wlvl[3];
        boolean hide = ch.shape == Catalog.SH_APC;   // o Guarani leva o nitro e os jatos por dentro da blindagem
        for (int i = 0; i < car.nAnch && !hide; i++) {
            int o = i * 7; float x = car.aPar[o], y = Math.abs(car.aPar[o + 1]), z = car.aPar[o + 2], k = car.aPar[o + 6];
            if (car.aType[i] == 4 && w == Catalog.W_NITRO) for (int sd = -1; sd <= 1; sd += 2) { Stage.Item t = mount("w_nitro", ch, x, sd * y, z, k, sd, false); t.lit[5] = nitro; }
            if (car.aType[i] == 6 && w == Catalog.W_JETS) for (int sd = -1; sd <= 1; sd += 2) mount("w_jatos", ch, x, sd * y, z, 1f, sd, false);
            if (car.aType[i] == 8 && (ch.fx & Catalog.FX_SPOILER) != 0 && lo.part[Catalog.AERO] < 2) { slotNow = -1; Stage.Item t = mount("w_asa", ch, x, 0f, z, 1f, 1, false); for (int q = 0; q < t.nNode; q++) for (int r = 0; r < 3; r++) t.node[q * 12 + r * 4 + 1] *= k; slotNow = 3; }
        }
        slotNow = -1;
    }
}
