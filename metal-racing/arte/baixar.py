#!/usr/bin/env python3
"""Baixa os materiais CC0 (Poly Haven) usados pelo jogo: texturas, ambientes HDR e modelos de cenário.
Uso: baixar.py <pasta de destino>"""
import sys, os, json, subprocess, concurrent.futures as cf
DST = sys.argv[1]
UA = 'asset-check/1.0'
TEX = '''asphalt_02 asphalt_04 asphalt_track clean_asphalt asphalt_pit_lane worn_asphalt road_damaged_clean asphalt_snow
concrete_floor_damaged_01 dirty_concrete hangar_concrete_floor burned_ground_01 dark_rock dark_rock_02 rock_boulder_cracked volcanic_rock_tiles
snow_02 snow_03 snow_field_aerial rock_wall_10 brown_mud_02 brown_mud_leaves_01 forest_ground_04 rocky_terrain_02 aerial_rocks_02
sand_03 red_sand cracked_red_ground mud_cracked_dry_03 sandstone_cracks
metal_plate metal_plate_02 metal_grate_rusty blue_metal_plate box_profile_metal_sheet container_side corrugated_iron green_metal_rust rust_coarse_01
rusty_metal_02 rusty_metal_03 rusty_metal_04 rusty_metal_05 rusty_metal_grid rusty_metal_sheet worn_corrugated_iron rusty_corrugated_iron worn_shutter
brown_leather rough_linen denim_fabric rubberized_track wood_planks_dirt weathered_brown_planks precast_concrete_wall concrete_wall_007 cracked_concrete_wall
factory_brick gravel_floor concrete_debris moon_01 bitumen'''.split()
HDR = 'autoshop_01 small_hangar_01 old_bus_depot abandoned_tank_farm_01 the_sky_is_on_fire snowy_field misty_pines goegap_road shanghai_bund'.split()
MDL = '''boulder_01 rock_07 rock_09 rock_moss_set_01 rock_moss_set_02 namaqualand_boulder_02 namaqualand_boulder_03 namaqualand_boulder_05 namaqualand_boulder_06
namaqualand_cliff_01 namaqualand_cliff_02 coast_rocks_05 mountainside dead_tree_trunk_02 dead_quiver_trunk fir_tree_01 pine_tree_01 quiver_tree_01 quiver_tree_02
island_tree_02 tree_small_02 root_cluster_01 tree_stump_01 searsia_lucida shrub_02
Barrel_01 barrel_03 barrel_stove concrete_road_barrier concrete_road_barrier_02 old_tyre rusted_wheel_rim_01 portable_generator utility_box_01 utility_box_02
modular_industrial_pipes_01 modular_electricity_poles propane_tank small_lpg_tank flood_lights street_lamp_01 wooden_military_crate old_military_crate covered_car
ocean_buoy modular_wooden_pier overhead_crane'''.split()

def curl(url, out):
    if os.path.exists(out) and os.path.getsize(out) > 0: return True
    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = out + '.part'
    r = subprocess.run(['curl', '-sS', '-f', '-A', UA, '--retry', '3', '--max-time', '100', '-o', tmp, url], capture_output=True, text=True)
    if r.returncode: print('ERRO', url, r.stderr.strip()[:120]); return False
    os.rename(tmp, out); return True

def files(i):
    p = os.path.join(DST, 'info', i + '.json')
    if not curl('https://api.polyhaven.com/files/' + i, p): return None
    return json.load(open(p))

jobs = []
def plan(kind, i):
    f = files(i)
    if not f: return []
    o = []
    if kind == 'tex':
        for m, n in (('Diffuse', 'dif'), ('nor_gl', 'nor'), ('Rough', 'rou'), ('AO', 'ao'), ('Displacement', 'dis')):
            e = f.get(m, {}).get('1k', {})
            e = e.get('jpg') or e.get('png')
            if e: o.append((e['url'], os.path.join(DST, 'tex', i, n + '.' + e['url'].rsplit('.', 1)[1])))
    elif kind == 'hdr':
        o.append((f['hdri']['2k']['hdr']['url'], os.path.join(DST, 'hdr', i + '.hdr')))
        o.append((f['tonemapped']['url'], os.path.join(DST, 'hdr', i + '.jpg')))
    else:
        e = f['gltf']['1k']['gltf']
        o.append((e['url'], os.path.join(DST, 'mdl', i, i + '.gltf')))
        for k, v in e['include'].items(): o.append((v['url'], os.path.join(DST, 'mdl', i, k)))
    return o
with cf.ThreadPoolExecutor(12) as ex:
    L = [ex.submit(plan, k, i) for k, l in (('tex', TEX), ('hdr', HDR), ('mdl', MDL)) for i in l]
    for l in L: jobs += l.result()
    ok = list(ex.map(lambda j: curl(*j), jobs))
print(len(jobs), 'arquivos,', sum(1 for x in ok if not x), 'falhas')
