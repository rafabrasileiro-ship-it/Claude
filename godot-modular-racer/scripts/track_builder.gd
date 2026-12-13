class_name TrackBuilder
extends Node3D
## Constroi malha da pista (com rampas, vaos e pontes), muros com colisao, chao e arvores.

const ROAD_W := 16.0
const WALL_H := 1.6
const SPACING := 5.0
const K_ROAD := 0
const K_RAMP := 1
const K_BRIDGE := 2
const K_GAP := 3

var waypoints := PackedVector3Array()
var tangents := PackedVector3Array()
var seg_kind := PackedByteArray()
var piece_of := PackedInt32Array()
var piece_kinds: Array = []
var starts: Array = []
var length := 0.0
var ground_mat: StandardMaterial3D

func build(pieces: Array, rng: RandomNumberGenerator) -> void:
	for c in get_children():
		c.queue_free()
	var d := TrackGen.layout(pieces)
	waypoints = d["pts"]
	seg_kind = d["kinds"]
	starts = d["starts"]
	piece_kinds = []
	for pc in pieces:
		piece_kinds.append(pc["kind"])
	var n := waypoints.size()
	piece_of = PackedInt32Array()
	piece_of.resize(n)
	for k in starts.size():
		var e: int = starts[k + 1] if k + 1 < starts.size() else n
		for i in range(starts[k], e):
			piece_of[i] = k
	tangents = PackedVector3Array()
	tangents.resize(n)
	for i in n:
		var t := waypoints[(i + 1) % n] - waypoints[(i - 1 + n) % n]
		t.y = 0.0
		tangents[i] = t.normalized()
	length = 0.0
	for i in n:
		length += waypoints[i].distance_to(waypoints[(i + 1) % n])
	_build_road()
	_build_walls()
	_build_water()
	_build_piers()
	_build_ground()
	_build_trees(rng)

func normal_at(i: int) -> Vector3:
	var t := tangents[i]
	return Vector3(-t.z, 0, t.x)

func piece_kind_at(i: int) -> String:
	return piece_kinds[piece_of[i]]

## Indice onde recolocar um carro destruido ou caido: logo atras, ou antes da peca anterior
## se a peca atual for uma rampa (para ter espaco de pegar velocidade).
func respawn_index(i: int) -> int:
	var n := waypoints.size()
	var m := starts.size()
	var k := piece_of[i]
	if piece_kinds[k] == "ramp" or piece_kinds[(k + 1) % m] == "ramp":
		return starts[(k - 1 + m) % m]
	return (i - 1 + n) % n

## Altura do chao sob o ponto p, ou NAN se nao ha chao (vao ou fora da pista).
func ground_at(p: Vector3, hint: int) -> float:
	var n := waypoints.size()
	var best_d := 1e18
	var best_y := NAN
	var best_gap := false
	for dj in range(-3, 4):
		var j := (hint + dj + n) % n
		var a := waypoints[j]
		var b := waypoints[(j + 1) % n]
		var ab := Vector2(b.x - a.x, b.z - a.z)
		var ap := Vector2(p.x - a.x, p.z - a.z)
		var t := clampf(ap.dot(ab) / maxf(ab.length_squared(), 0.0001), 0.0, 1.0)
		var d := (ap - ab * t).length_squared()
		if d < best_d - 0.0001:
			best_d = d
			best_gap = seg_kind[j] == K_GAP
			best_y = lerpf(a.y, b.y, t)
	if best_d > pow(ROAD_W * 0.5 + 2.0, 2.0):
		return NAN
	return NAN if best_gap else best_y

func _mat(color: Color, vertex_colors := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = vertex_colors
	m.roughness = 1.0
	return m

func _add_mesh(mesh: Mesh, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	add_child(mi)
	return mi

func _tri(st: SurfaceTool, col: Color, a: Vector3, b: Vector3, c: Vector3) -> void:
	st.set_color(col)
	st.add_vertex(a)
	st.set_color(col)
	st.add_vertex(b)
	st.set_color(col)
	st.add_vertex(c)

func _quad(st: SurfaceTool, col: Color, a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> void:
	_tri(st, col, a, c, b)
	_tri(st, col, b, c, d)

func _road_color(k: int) -> Color:
	match k:
		K_RAMP:
			return Color(0.78, 0.55, 0.2)
		K_BRIDGE:
			return Color(0.45, 0.32, 0.2)
	return Color(0.22, 0.22, 0.25)

func _build_road() -> void:
	var n := waypoints.size()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	var dash := SurfaceTool.new()
	dash.begin(Mesh.PRIMITIVE_TRIANGLES)
	dash.set_smooth_group(-1)
	var hw := ROAD_W * 0.5
	for i in n:
		var k: int = seg_kind[i]
		if k == K_GAP:
			continue
		var j := (i + 1) % n
		var a := waypoints[i]
		var b := waypoints[j]
		var l0 := a + normal_at(i) * hw
		var r0 := a - normal_at(i) * hw
		var l1 := b + normal_at(j) * hw
		var r1 := b - normal_at(j) * hw
		var col := _road_color(k)
		_quad(st, col, l0, l1, r0, r1)
		if k == K_RAMP or k == K_BRIDGE:
			var depth := 0.5 if k == K_BRIDGE else maxf(minf(a.y, b.y), 0.0) + 0.05
			var dark := col * 0.6
			dark.a = 1.0
			var dn := Vector3.DOWN * depth
			_quad(st, dark, l0, l1, l0 + dn, l1 + dn)
			_quad(st, dark, r0, r1, r0 + dn, r1 + dn)
		if k != K_BRIDGE or i % 2 == 0:
			var up := Vector3.UP * 0.03
			var w := normal_at(i) * 0.25
			_quad(dash, Color(0.92, 0.85, 0.3), a + up + w, b + up + w, a + up - w, b + up - w)
	st.generate_normals()
	_add_mesh(st.commit(), _mat(Color.WHITE, true))
	dash.generate_normals()
	_add_mesh(dash.commit(), _mat(Color.WHITE, true))
	# linha de largada
	var sl := SurfaceTool.new()
	sl.begin(Mesh.PRIMITIVE_TRIANGLES)
	var t0 := tangents[0] * 1.2
	var w0 := normal_at(0) * hw
	var p0 := waypoints[0] + Vector3.UP * 0.04
	_quad(sl, Color(0.95, 0.95, 0.95), p0 + w0 - t0, p0 + w0 + t0, p0 - w0 - t0, p0 - w0 + t0)
	sl.generate_normals()
	_add_mesh(sl.commit(), _mat(Color.WHITE, true))

func _build_walls() -> void:
	var n := waypoints.size()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	var faces := PackedVector3Array()
	var off := ROAD_W * 0.5 + 0.4
	var up := Vector3.UP * WALL_H
	for side in [-1.0, 1.0]:
		for i in n:
			var k: int = seg_kind[i]
			if k == K_GAP:
				continue
			var j := (i + 1) % n
			var a: Vector3 = waypoints[i] + normal_at(i) * off * side
			var b: Vector3 = waypoints[j] + normal_at(j) * off * side
			var even := (i / 3) % 2 == 0
			var col := Color(0.85, 0.15, 0.15) if even else Color(0.92, 0.92, 0.92)
			if k == K_BRIDGE:
				col = Color(0.95, 0.55, 0.1) if even else Color(0.7, 0.72, 0.78)
			elif k == K_RAMP:
				col = Color(0.95, 0.8, 0.1) if even else Color(0.15, 0.15, 0.15)
			_quad(st, col, a, b, a + up, b + up)
			for v in [a, b, a + up, b, b + up, a + up]:
				faces.append(v)
	st.generate_normals()
	_add_mesh(st.commit(), _mat(Color.WHITE, true))
	var body := StaticBody3D.new()
	body.collision_layer = 2
	body.collision_mask = 0
	var shape := ConcavePolygonShape3D.new()
	shape.backface_collision = true
	shape.set_faces(faces)
	var cs := CollisionShape3D.new()
	cs.shape = shape
	body.add_child(cs)
	add_child(body)

func _build_water() -> void:
	var n := waypoints.size()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var any := false
	for i in n:
		if seg_kind[i] != K_GAP:
			continue
		any = true
		var j := (i + 1) % n
		var w := ROAD_W * 0.5 + 5.0
		var a := Vector3(waypoints[i].x, 0.0, waypoints[i].z)
		var b := Vector3(waypoints[j].x, 0.0, waypoints[j].z)
		_quad(st, Color(0.1, 0.3, 0.55), a + normal_at(i) * w, b + normal_at(j) * w, a - normal_at(i) * w, b - normal_at(j) * w)
	if any:
		st.generate_normals()
		_add_mesh(st.commit(), _mat(Color.WHITE, true))

func _build_piers() -> void:
	var mat := _mat(Color(0.5, 0.5, 0.55))
	for k in starts.size():
		if piece_kinds[k] != "bridge":
			continue
		for off in [1, 4, 7]:
			var i: int = starts[k] + off
			var y := waypoints[i].y
			if y < 0.3:
				continue
			for side in [-1.0, 1.0]:
				var mi := MeshInstance3D.new()
				var bm := BoxMesh.new()
				bm.size = Vector3(1.6, y + 0.4, 1.6)
				mi.mesh = bm
				mi.material_override = mat
				add_child(mi)
				mi.position = waypoints[i] + normal_at(i) * (ROAD_W * 0.5 - 1.2) * side
				mi.position.y = (y - 0.5) * 0.5 - 0.1

func _build_ground() -> void:
	var plane := PlaneMesh.new()
	plane.size = Vector2(3000, 3000)
	ground_mat = _mat(Color(0.18, 0.36, 0.2))
	var mi := _add_mesh(plane, ground_mat)
	mi.position = Vector3(0, -0.05, 0)

func set_ground_color(c: Color) -> void:
	if ground_mat:
		ground_mat.albedo_color = c

func _build_trees(rng: RandomNumberGenerator) -> void:
	var mn := Vector2(1e9, 1e9)
	var mx := Vector2(-1e9, -1e9)
	for p in waypoints:
		mn = Vector2(minf(mn.x, p.x), minf(mn.y, p.z))
		mx = Vector2(maxf(mx.x, p.x), maxf(mx.y, p.z))
	mn -= Vector2(70, 70)
	mx += Vector2(70, 70)
	var xf: Array[Transform3D] = []
	var tries := 0
	while xf.size() < 260 and tries < 3000:
		tries += 1
		var p := Vector3(rng.randf_range(mn.x, mx.x), 0, rng.randf_range(mn.y, mx.y))
		var ok := true
		for w in waypoints:
			var dx := w.x - p.x
			var dz := w.z - p.z
			if dx * dx + dz * dz < 15.0 * 15.0:
				ok = false
				break
		if not ok:
			continue
		var s := rng.randf_range(0.8, 1.6)
		xf.append(Transform3D(Basis().scaled(Vector3(s, s, s)), p + Vector3(0, 2.0 * s, 0)))
	var cone := CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 1.6
	cone.height = 4.0
	cone.radial_segments = 6
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = cone
	mm.instance_count = xf.size()
	for i in xf.size():
		mm.set_instance_transform(i, xf[i])
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = _mat(Color(0.1, 0.28, 0.13))
	add_child(mmi)
