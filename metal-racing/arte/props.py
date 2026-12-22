#!/usr/bin/env python3
"""Reduz modelos CC0 do Poly Haven para uso no jogo. Uso: props.py <pasta ph> <assets/gl> [nomes]"""
import sys, os, struct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix
from tex import *
PH, OUT = sys.argv[1] + '/mdl/', sys.argv[2] + '/'
# nome: (triângulos, objetos a usar (None = todos juntos; texto = filtro do nome), fator de escala, afunda no chão)
P = {
 'boulder_01': (650, None, 1.0, .12), 'namaqualand_boulder_02': (650, None, 1.0, .1), 'namaqualand_boulder_03': (650, None, 1.0, .1), 'namaqualand_boulder_05': (650, None, 1.0, .1), 'namaqualand_boulder_06': (650, None, 1.0, .1),
 'namaqualand_cliff_01': (1300, None, 1.0, .1), 'namaqualand_cliff_02': (1500, None, 1.0, .1), 'rock_07': (420, None, 1.0, .08), 'rock_09': (420, None, 1.0, .08), 'rock_moss_set_01': (1000, None, 1.0, .05),
 'dead_quiver_trunk': (1300, None, 1.0, .03), 'dead_tree_trunk_02': (1300, None, 1.0, .03), 'quiver_tree_01': (4200, None, 1.0, .02), 'quiver_tree_02': (3400, None, 1.0, .02), 'tree_stump_01': (700, None, 1.0, .05), 'root_cluster_01': (1500, None, 1.0, .05),
 'Barrel_01': (420, None, 1.0, 0), 'barrel_03': (420, None, 1.0, 0), 'covered_car': (2200, None, 1.0, 0), 'old_tyre': (420, None, 1.0, 0), 'utility_box_01': (700, None, 1.0, 0), 'utility_box_02': (700, None, 1.0, 0), 'propane_tank': (900, None, 1.0, 0),
 'portable_generator': (2200, None, 1.0, 0), 'wooden_military_crate': (800, 'first', 1.0, 0), 'concrete_road_barrier': (500, None, 1.0, 0), 'concrete_road_barrier_02': (500, None, 1.0, 0), 'small_lpg_tank': (1200, None, 1.0, 0), 'barrel_stove': (900, None, 1.0, 0), 'ocean_buoy': (900, None, 1.0, 0),
 'modular_industrial_pipes_01': (2600, None, 1.0, 0), 'street_lamp_01': (900, None, 1.0, 0),
}
def gravar(path, co, no, uv, mat, ao, idx, wear=None):
    """Formato MRM1 (ver Gfx.Mesh): y trocado de sinal, como nos veículos."""
    co = co.astype(np.float64) * [1, -1, 1]; no = no * [1, -1, 1]; sc = float(np.abs(co).max()) * 1.0001; n = len(co); assert n < 65536
    lo, hi = co.min(0), co.max(0)
    a = np.zeros(n, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('i', 'u1', 4)])
    a['p'][:, :3] = np.round(co / sc * 32767); a['n'][:, :3] = np.round(np.clip(no, -1, 1) * 127); a['u'] = np.round(np.clip(uv * 64 * 256, -32767, 32767))
    a['i'][:, 0] = mat; a['i'][:, 2] = np.round(np.clip(ao, 0, 1) * 255)
    with open(path, 'wb') as f:
        f.write(struct.pack('<6I', 0x314D524D, n, len(idx), 0, 0, 0)); f.write(struct.pack('<7f', sc, *lo, *hi)); f.write(a.tobytes()); f.write(idx.astype('<u2').tobytes())
    return n, len(idx) // 3

def one(name):
    tris, sel, sc, sink = P[name]
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
    bpy.ops.import_scene.gltf(filepath=PH + name + '/' + name + '.gltf')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']; obs.sort(key=lambda o: o.name)
    if sel == 'first': obs = obs[:1]
    for o in bpy.context.scene.objects: o.select_set(False)
    mats = []
    for o in obs:
        for s in o.material_slots:
            if s.material and s.material.name not in mats: mats.append(s.material.name)
    main = {}
    for o in obs:
        for p in o.data.polygons: m = o.material_slots[p.material_index].material.name if o.material_slots else ''; main[m] = main.get(m, 0) + p.area
    tot = 0
    for o in obs: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); tot += len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.context.view_layer.objects.active = obs[0]
    for o in obs: o.select_set(True)
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-4); bpy.ops.object.mode_set(mode='OBJECT')
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / max(1, tot)); d.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); me.calc_loop_triangles()
    # camadas de material: até 2 texturas; as pequenas usam a principal
    order = sorted(main, key=lambda k: -main[k])[:2]; names = [s.material.name for s in o.material_slots]
    uvl = me.uv_layers.active.data; key = {}; co, no, uv, mt, idx = [], [], [], [], []
    vn = [v.normal.copy() for v in me.vertices]
    for t in me.loop_triangles:
        mi = order.index(names[t.material_index]) if names and names[t.material_index] in order else 0
        for li in t.loops:
            l = me.loops[li]; u = uvl[li].uv; k = (l.vertex_index, round(u[0], 4), round(u[1], 4), mi)
            if k not in key: key[k] = len(co); v = me.vertices[l.vertex_index]; co.append(v.co[:]); n = vn[l.vertex_index]; no.append(n[:]); uv.append((u[0], 1 - u[1])); mt.append(mi)
            idx.append(key[k])
    co = np.array(co) * sc; no = np.array(no); uv = np.array(uv); uv -= np.floor(uv.min(0)); mt = np.array(mt)
    lo, hi = co.min(0), co.max(0); co -= [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] + sink * (hi[2] - lo[2])]
    h = hi[2] - lo[2]; ao = .55 + .45 * np.clip((co[:, 2] + .02) / max(.25, h * .35), 0, 1)
    r = gravar(OUT + 'p_' + name + '.bin', co, no, uv, mt, ao, np.array(idx))
    print(name, 'tris', r[1], 'vert', r[0], 'dim', np.round(hi - lo, 2), 'mats', [(k, round(main[k], 2)) for k in order], flush=True)
    # texturas
    for j, mname in enumerate(order):
        m = bpy.data.materials[mname]; im = {}
        for nd in m.node_tree.nodes:
            if nd.type == 'TEX_IMAGE' and nd.image:
                f = bpy.path.abspath(nd.image.filepath); b = os.path.basename(f)
                for tag in ('diff', 'nor_gl', 'arm', 'rough', 'metal'):
                    if tag in b: im[tag] = f
        N = 512; d = load(im['diff'], N); n = load(im['nor_gl'], N) * 2 - 1 if 'nor_gl' in im else np.dstack([np.zeros((N, N, 2)), np.ones((N, N))]).astype(np.float32); a = load(im['arm'], N) if 'arm' in im else np.dstack([np.ones((N, N)), np.full((N, N), .7), np.zeros((N, N))]).astype(np.float32)
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4); suf = '' if j == 0 else '2'
        write(OUT + 'p_' + name + suf + '_a.tex', SRGBA, [mips_color(np.concatenate([d, a[..., 2:3]], -1))]); write(OUT + 'p_' + name + suf + '_n.tex', RGBA, [mips_nrm(n, np.clip(a[..., 1], .05, 1), a[..., 0])])

if __name__ == '__main__':
    for n in (sys.argv[3:] or list(P)): one(n)
