class_name TrackSplineBuilder extends RefCounted
## Gera pista modular por spline Catmull-Rom fechada: amostragem uniforme, curvatura, checkpoints, malhas e colisores.

const WALL_H := 1.5
const WALL_T := 0.7

static func catmull(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: float) -> Vector3:
	var t2 := t * t
	var t3 := t2 * t
	return 0.5 * ((2.0 * p1) + (-p0 + p2) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3)

## def: {name, half_width, points: [[x, y, z], ...], checkpoints: int, zones: [...]}
static func build(def: Dictionary) -> TrackData:
	var td := TrackData.new()
	td.name = String(def.get("name", "pista"))
	td.half_width = float(def.get("half_width", 8.0))
	td.spacing = Constants.TRACK_SPACING
	var ctrl: Array[Vector3] = []
	for p in def["points"]:
		ctrl.append(Vector3(p[0], p[1], p[2]))
	var n := ctrl.size()
	# polilinha densa
	var dense: Array[Vector3] = []
	for i in n:
		var p0 := ctrl[(i - 1 + n) % n]
		var p1 := ctrl[i]
		var p2 := ctrl[(i + 1) % n]
		var p3 := ctrl[(i + 2) % n]
		for k in 48:
			dense.append(catmull(p0, p1, p2, p3, k / 48.0))
	# comprimento total e reamostragem uniforme
	var total := 0.0
	var cum: Array[float] = [0.0]
	for i in dense.size():
		total += dense[i].distance_to(dense[(i + 1) % dense.size()])
		cum.append(total)
	var cnt := int(round(total / td.spacing))
	td.count = cnt
	td.length = total
	td.spacing = total / cnt
	var pts := PackedVector3Array()
	var seg := 0
	for i in cnt:
		var s := total * i / cnt
		while seg < dense.size() - 1 and cum[seg + 1] < s:
			seg += 1
		var a := dense[seg]
		var b := dense[(seg + 1) % dense.size()]
		var span := cum[seg + 1] - cum[seg]
		pts.append(a.lerp(b, (s - cum[seg]) / maxf(span, 0.0001)))
	td.points = pts
	td.tangents.resize(cnt); td.rights.resize(cnt); td.curvature.resize(cnt)
	for i in cnt:
		var d := pts[(i + 1) % cnt] - pts[(i - 1 + cnt) % cnt]
		d.y = 0.0
		var t := d.normalized()
		td.tangents[i] = t
		td.rights[i] = Vector3(-t.z, 0.0, t.x)
	for i in cnt:
		var t0 := td.tangents[(i - 1 + cnt) % cnt]
		var t1 := td.tangents[(i + 1) % cnt]
		var ang := atan2(t0.x * t1.z - t0.z * t1.x, t0.dot(t1))     # + = vira à direita (sentido horário visto de cima)
		td.curvature[i] = -ang / (2.0 * td.spacing)
		td.min_y = minf(td.min_y, pts[i].y)
	var k := int(def.get("checkpoints", 8))
	for i in k:
		td.checkpoints.append(int(round(float(cnt) * i / k)) % cnt)
	td.zones = def.get("zones", [])
	td.hazards = def.get("hazards", [])
	td.nowall = def.get("nowall", [])
	td.planet_id = String(def.get("planet", "chem_vi"))
	return td

# ------------------------------------------------------------------ malhas e colisores

static func _tri(faces: PackedVector3Array, a: Vector3, b: Vector3, c: Vector3, up_hint: Vector3) -> void:
	# Godot: face frontal = sentido horário. A normal visível é (c-a)×(b-a).
	var n := (c - a).cross(b - a)
	if n.dot(up_hint) >= 0.0:
		faces.append(a); faces.append(b); faces.append(c)
	else:
		faces.append(a); faces.append(c); faces.append(b)

static func _quad(faces: PackedVector3Array, a: Vector3, b: Vector3, c: Vector3, d: Vector3, out_hint: Vector3) -> void:
	_tri(faces, a, b, c, out_hint)
	_tri(faces, a, c, d, out_hint)

static func road_faces(td: TrackData) -> PackedVector3Array:
	var f := PackedVector3Array()
	for i in td.count:
		var j := (i + 1) % td.count
		var li := td.points[i] - td.rights[i] * td.half_width
		var ri := td.points[i] + td.rights[i] * td.half_width
		var lj := td.points[j] - td.rights[j] * td.half_width
		var rj := td.points[j] + td.rights[j] * td.half_width
		_quad(f, li, ri, rj, lj, Vector3.UP)
	return f

## Muretas dos dois lados (face interna, topo e face externa), com a base cravada no chão.
static func wall_faces(td: TrackData) -> PackedVector3Array:
	var f := PackedVector3Array()
	for side in [-1.0, 1.0]:
		for i in td.count:
			if not td.has_wall(i):
				continue
			var j := (i + 1) % td.count
			var inn_i: Vector3 = td.points[i] + td.rights[i] * td.half_width * side
			var inn_j: Vector3 = td.points[j] + td.rights[j] * td.half_width * side
			var out_i: Vector3 = td.points[i] + td.rights[i] * (td.half_width + WALL_T) * side
			var out_j: Vector3 = td.points[j] + td.rights[j] * (td.half_width + WALL_T) * side
			var hv := Vector3(0, WALL_H, 0)
			var low := Vector3(0, -0.4, 0)
			var toward_road: Vector3 = -td.rights[i] * side
			_quad(f, inn_i + low, inn_j + low, inn_j + hv, inn_i + hv, toward_road)           # interna
			_quad(f, inn_i + hv, inn_j + hv, out_j + hv, out_i + hv, Vector3.UP)              # topo
			_quad(f, out_i + low, out_j + low, out_j + hv, out_i + hv, -toward_road)          # externa
	return f

static func mesh_from_faces(faces: PackedVector3Array, mat: Material) -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = faces
	var normals := PackedVector3Array()
	normals.resize(faces.size())
	var i := 0
	while i < faces.size():
		var n := (faces[i + 2] - faces[i]).cross(faces[i + 1] - faces[i]).normalized()
		normals[i] = n; normals[i + 1] = n; normals[i + 2] = n
		i += 3
	arrays[Mesh.ARRAY_NORMAL] = normals
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	m.surface_set_material(0, mat)
	return m

static func collider(faces: PackedVector3Array) -> StaticBody3D:
	var body := StaticBody3D.new()
	body.collision_layer = Constants.LAYER_WORLD
	body.collision_mask = 0
	var shape := ConcavePolygonShape3D.new()
	shape.set_faces(faces)
	shape.backface_collision = true
	var cs := CollisionShape3D.new()
	cs.shape = shape
	body.add_child(cs)
	return body
