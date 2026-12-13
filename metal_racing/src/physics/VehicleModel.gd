class_name VehicleModel extends Node3D
## Modelo visual low-poly gerado por código a partir dos dados do chassi, com anel de cor do jogador.

var wheels: Array[Node3D] = []
var wheel_meshes: Array[MeshInstance3D] = []
var front_flags: Array[bool] = []
var body_mesh: MeshInstance3D
var flame: MeshInstance3D
var ring: MeshInstance3D
var _rest := 0.45
var _radius := 0.36

static func _mat(c: Color, rough := 0.6, metal := 0.2) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	m.metallic = metal
	return m

func _box(size: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.position = pos
	mi.material_override = mat
	add_child(mi)
	return mi

func build(v: Dictionary, player_color: Color, susp: SuspensionModule) -> void:
	var b: Dictionary = v["body"]
	var L := float(b["length"]); var W := float(b["width"]); var H := float(b["height"])
	var col := Color.html(String(b["color"]))
	_rest = susp.rest_length
	_radius = susp.wheel_radius
	var body_mat := _mat(col, 0.45, 0.5)
	# carroceria, cabine, para-choques e faixa da cor do jogador (legibilidade em 6")
	body_mesh = _box(Vector3(W, H * 0.55, L), Vector3(0, 0.28 + H * 0.05, 0), body_mat)
	_box(Vector3(W * 0.78, H * 0.42, L * 0.38), Vector3(0, 0.28 + H * 0.5, L * 0.08), _mat(col.darkened(0.25), 0.4, 0.3))
	_box(Vector3(W * 0.7, H * 0.18, L * 0.3), Vector3(0, 0.28 + H * 0.55, L * 0.08), _mat(Color(0.12, 0.2, 0.28), 0.1, 0.0))
	_box(Vector3(W * 1.02, H * 0.18, 0.3), Vector3(0, 0.12 + H * 0.12, -L * 0.5), _mat(Color(0.25, 0.27, 0.3), 0.7, 0.6))
	_box(Vector3(W * 1.02, H * 0.18, 0.3), Vector3(0, 0.12 + H * 0.12, L * 0.5), _mat(Color(0.25, 0.27, 0.3), 0.7, 0.6))
	var stripe := _mat(player_color, 0.3, 0.0)
	stripe.emission_enabled = true
	stripe.emission = player_color
	stripe.emission_energy_multiplier = 0.8
	_box(Vector3(W * 0.18, 0.05, L * 0.9), Vector3(0, 0.28 + H * 0.33, 0), stripe)
	# rodas
	var wmat := _mat(Color(0.08, 0.08, 0.09), 0.9, 0.0)
	var ww := float(v["wheels"]["width"])
	for i in susp.mounts.size():
		var pivot := Node3D.new()
		pivot.position = susp.mounts[i] + Vector3(0, -_rest, 0)
		add_child(pivot)
		var mi := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = _radius; cm.bottom_radius = _radius; cm.height = ww
		cm.radial_segments = 12
		mi.mesh = cm
		mi.rotation_degrees = Vector3(0, 0, 90)
		mi.material_override = wmat
		pivot.add_child(mi)
		wheels.append(pivot); wheel_meshes.append(mi); front_flags.append(susp.is_front[i])
	# chama do nitro
	flame = MeshInstance3D.new()
	var fm := CylinderMesh.new()
	fm.top_radius = 0.05; fm.bottom_radius = 0.35; fm.height = 2.2
	flame.mesh = fm
	flame.rotation_degrees = Vector3(90, 0, 0)
	flame.position = Vector3(0, 0.45, L * 0.5 + 1.1)
	var fmat := StandardMaterial3D.new()
	fmat.albedo_color = Color(0.3, 0.8, 1.0, 0.8)
	fmat.emission_enabled = true
	fmat.emission = Color(0.2, 0.7, 1.0)
	fmat.emission_energy_multiplier = 2.5
	fmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	fmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	flame.material_override = fmat
	flame.visible = false
	add_child(flame)
	# anel no chão com a cor do jogador
	ring = MeshInstance3D.new()
	var tm := TorusMesh.new()
	tm.inner_radius = maxf(L, W) * 0.62
	tm.outer_radius = maxf(L, W) * 0.7
	tm.rings = 24; tm.ring_segments = 6
	ring.mesh = tm
	ring.scale = Vector3(1, 0.05, 1)
	var rm := StandardMaterial3D.new()
	rm.albedo_color = player_color
	rm.emission_enabled = true
	rm.emission = player_color
	rm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ring.material_override = rm
	add_child(ring)

func update_visual(susp: SuspensionModule, steer: float, spin: float, nitro: bool, invuln: float) -> void:
	for i in wheels.size():
		var comp := susp.compression[i] if susp.hit[i] else -0.05
		wheels[i].position.y = -(_rest - comp)
		wheels[i].rotation.y = steer if front_flags[i] else 0.0
		wheel_meshes[i].rotation = Vector3(0, 0, PI * 0.5)
		wheel_meshes[i].rotate_object_local(Vector3.UP, 0.0)
	flame.visible = nitro
	ring.position.y = -_rest - _radius + 0.2
	visible = invuln <= 0.0 or int(Time.get_ticks_msec() / 90) % 2 == 0
