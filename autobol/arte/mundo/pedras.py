# Pedras soltas da ilha: duas pedras escaneadas (Poly Haven, CC0) com a malha enxuta e a cor, a sombra dos cantos e o relevo assados numa folha só.
# uso: MODELOS_PEDRAS=pasta python pedras.py   (a pasta tem namaqualand_boulder_04/ e namaqualand_boulder_05/, em glTF de 1k)
import bpy, math, os, pickle, sys
import numpy as np
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import TRAB, SAIDA
from PIL import Image

FONTE = os.environ['MODELOS_PEDRAS']; LADO = 512
# nome, triângulos, quanto fica enterrado, claridade e quanto da cor original sobra (a ilha é de calcário)
PEDRAS = [('namaqualand_boulder_04', 420, .36, 1.0, .16), ('namaqualand_boulder_05', 320, .38, .96, .24)]
CALCARIO = np.array([.76, .73, .655])


def ativa(o, *mais):
    bpy.ops.object.select_all(action='DESELECT')
    for q in (*mais, o):
        q.select_set(True)
    bpy.context.view_layer.objects.active = o


def assa(alto, baixo, tipo, nome, **k):
    im = bpy.data.images.new(nome, LADO, LADO, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; m = baixo.data.materials[0]; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    ativa(baixo, alto); bpy.ops.object.bake(type=tipo, use_selected_to_active=True, cage_extrusion=.06, max_ray_distance=.16, margin=12, **k); a = np.array(im.pixels[:], 'f4').reshape(LADO, LADO, 4)[::-1, :, :3]; m.node_tree.nodes.remove(n); return a


def pedra(nome, tris, enterra, claro, cor):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(FONTE, nome, nome + '.gltf')); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.world = bpy.data.worlds.new('w')
    alto = next(o for o in bpy.data.objects if o.type == 'MESH'); ativa(alto); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); v = np.array([q.co[:] for q in alto.data.vertices]); a, b = v.min(0), v.max(0); e = 1.75 / ((b[0] - a[0] + b[1] - a[1]) / 2)
    alto.data.transform(Matrix.Scale(e, 4) @ Matrix.Translation((-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2, -(a[2] + (b[2] - a[2]) * enterra))))
    baixo = alto.copy(); baixo.data = alto.data.copy(); s.collection.objects.link(baixo); ativa(baixo); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0005); bpy.ops.object.mode_set(mode='OBJECT')
    d = baixo.modifiers.new('d', 'DECIMATE'); d.ratio = tris / max(1, sum(len(f.vertices) - 2 for f in baixo.data.polygons)); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    # o que fica debaixo da terra não precisa existir
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.bisect(plane_co=(0, 0, -.22), plane_no=(0, 0, 1), clear_inner=True); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.018); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth()
    mt = bpy.data.materials.new('b'); mt.use_nodes = True; baixo.data.materials.clear(); baixo.data.materials.append(mt)
    cr = assa(alto, baixo, 'DIFFUSE', 'c', pass_filter={'COLOR'}); nr = assa(alto, baixo, 'NORMAL', 'n', normal_space='OBJECT') * 2 - 1
    bpy.ops.mesh.primitive_plane_add(size=12); s.cycles.samples = 48; ao = assa(alto, baixo, 'AO', 'a')[..., :1]
    l = np.clip(cr, 0, 1) ** (1 / 2.2); g = l @ np.array([.3, .59, .11]); l = l * cor + (1 - cor) * g[..., None] * CALCARIO / CALCARIO.mean(); l *= CALCARIO.mean() * claro / max(l[cr.sum(-1) > .01].mean(), .01); l = np.clip(l * (.42 + .58 * np.clip(ao, 0, 1)), 0, 1)
    vazio = cr.sum(-1) < .01; l[vazio] = l[~vazio].mean(0)      # fora dos pedaços fica a cor média, senão as emendas escurecem de longe
    nr = np.stack([nr[..., 0], nr[..., 2], -nr[..., 1]], -1); nr /= np.maximum(np.linalg.norm(nr, axis=-1, keepdims=True), 1e-4); m = baixo.data; P, U, I, ja = [], [], [], {}
    for f in m.polygons:
        for k in f.loop_indices:
            q = m.vertices[m.loops[k].vertex_index].co; u = m.uv_layers.active.data[k].uv; c = (round(q[0], 4), round(q[2], 4), round(-q[1], 4), round(u[0], 4), round(1 - u[1], 4))
            if c not in ja:
                ja[c] = len(P); P.append(c[:3]); U.append(c[3:])
            I.append(ja[c])
    print(nome, len(I) // 3, 'triângulos', len(P), 'pontos', 'altura', round(max(p[1] for p in P), 2), flush=True); return dict(p=np.array(P), uv=np.array(U), i=np.array(I)), l, nr * .5 + .5


if __name__ == '__main__':
    F = np.zeros((LADO * 2, LADO * 2, 3), 'f4'); R = []
    for k, a in enumerate(PEDRAS):
        g, cor, nor = pedra(*a); F[:LADO, k * LADO:(k + 1) * LADO] = cor; F[LADO:, k * LADO:(k + 1) * LADO] = nor; g['uv'] = np.stack([(g['uv'][:, 0] + k) / 2, g['uv'][:, 1] / 2], 1); R.append(g)
    arq = os.path.join(SAIDA, 'tex', 'pedras.webp'); Image.fromarray((np.clip(F, 0, 1) * 255 + .5).astype('u1')).save(arq, quality=86, method=6); pickle.dump(R, open(os.path.join(TRAB, 'pedras.pkl'), 'wb')); print('pedras.webp', os.path.getsize(arq) // 1024, 'KB')
