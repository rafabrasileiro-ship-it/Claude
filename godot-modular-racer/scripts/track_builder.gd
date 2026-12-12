class_name TrackBuilder
extends Node3D
## Constroi malha da pista, muros com colisao, chao e arvores a partir das pecas.

const ROAD_W := 16.0
const WALL_H := 1.6
const SPACING := 5.0

var waypoints := PackedVector3Array()
var tangents := PackedVector3Array()
var length := 0.0

func build(pieces: Array, rng: RandomNumberGenerator) -> void:
	for c in get_children():
		c.queue_free()
	var raw := TrackGen.centerline(pieces)
	waypoints = _resample(raw, SPACING)
	var n := waypoints.size()
	tangents = PackedVector3Array()
	tangents.resize(n)
	for i in n:
		tangents[i] = (waypoints[(i + 1) % n] - waypoints[(i - 1 + n) % n]).normalized()
	length = n * SPACING
	_build_road()
	_build_walls()
	_build_ground()
	_build_trees(rng)

func normal_at(i: int) -> Vector3:
	var t := tangents[i]
	return Vector3(-t.z, 0, t.x)

func _resample(pts: PackedVector3Array, spacing: float) -> PackedVector3Array:
	var n := pts.size()
	var cum := PackedFloat32Array()
	cum.resize(n + 1)
	for i in n:
		cum[i + 1] = cum[i] + pts[i].distance_to(pts[(i + 1) % n])
	var total := cum[n]
	var count := maxi(int(round(total / spacing)), 8)
	var out := PackedVector3Array()
	var seg := 0
	for k in count:
		var target := total * float(k) / count
		while seg < n - 1 and cum[seg + 1] < target:
			seg += 1
		var l := cum[seg + 1] - cum[seg]
		var f := 0.0 if l <= 0.0001 else (target - cum[seg]) / l
		out.append(pts[seg].lerp(pts[(seg + 1) % n], f))
	return out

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

func _build_road() -> void:
	var n := waypoints.size()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3.UP)
	for i in n:
		var j := (i + 1) % n
		var l0 := waypoints[i] + normal_at(i) * ROAD_W * 0.5
		var r0 := waypoints[i] - normal_at(i) * ROAD_W * 0.5
		var l1 := waypoints[j] + normal_at(j) * ROAD_W * 0.5
		var r1 := waypoints[j] - normal_at(j) * ROAD_W * 0.5
		for v in [l0, r0, l1, r0, r1, l1]:
			st.add_vertex(v)
	_add_mesh(st.commit(), _mat(Color(0.22, 0.22, 0.25)))
	# faixa central tracejada
	var dash := SurfaceTool.new()
	dash.begin(Mesh.PRIMITIVE_TRIANGLES)
	dash.set_normal(Vector3.UP)
	for i in range(0, n, 2):
		var j := (i + 1) % n
		var a := waypoints[i] + Vector3.UP * 0.03
		var b := waypoints[j] + Vector3.UP * 0.03
		var w := normal_at(i) * 0.25
		for v in [a + w, a - w, b + w, a - w, b - w, b + w]:
			dash.add_vertex(v)
	_add_mesh(dash.commit(), _mat(Color(0.9, 0.85, 0.3)))
	# linha de largada
	var sl := SurfaceTool.new()
	sl.begin(Mesh.PRIMITIVE_TRIANGLES)
	sl.set_normal(Vector3.UP)
	var t0 := tangents[0] * 1.2
	var w0 := normal_at(0) * ROAD_W * 0.5
	var p0 := waypoints[0] + Vector3.UP * 0.04
	for v in [p0 + w0 - t0, p0 - w0 - t0, p0 + w0 + t0, p0 - w0 - t0, p0 - w0 + t0, p0 + w0 + t0]:
		sl.add_vertex(v)
	_add_mesh(sl.commit(), _mat(Color(0.95, 0.95, 0.95)))

func _build_walls() -> void:
	var n := waypoints.size()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var faces := PackedVector3Array()
	for side in [-1.0, 1.0]:
		for i in n:
			var j := (i + 1) % n
			var off := ROAD_W * 0.5 + 0.4
			var a: Vector3 = waypoints[i] + normal_at(i) * off * side
			var b: Vector3 = waypoints[j] + normal_at(j) * off * side
			var col := Color(0.85, 0.15, 0.15) if (i / 3) % 2 == 0 else Color(0.92, 0.92, 0.92)
			var up := Vector3.UP * WALL_H
			var quad := [a, b, a + up, b, b + up, a + up]
			st.set_color(col)
			for v in quad:
				st.add_vertex(v)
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

func _build_ground() -> void:
	var plane := PlaneMesh.new()
	plane.size = Vector2(3000, 3000)
	var mi := _add_mesh(plane, _mat(Color(0.18, 0.36, 0.2)))
	mi.position = Vector3(0, -0.05, 0)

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
			if (w - p).length_squared() < 15.0 * 15.0:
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
