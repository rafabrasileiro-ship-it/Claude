class_name Mine
extends Node3D

var owner_car: Car
var age := 0.0

func setup(c: Car, pos: Vector3) -> void:
	owner_car = c
	var gy := 0.0
	if c.track != null:
		gy = c.track.ground_at(pos, c.wp_idx)
		if is_nan(gy):
			gy = c.y
	global_position = Vector3(pos.x, gy + 0.12, pos.z)
	var mi := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.7
	cyl.bottom_radius = 0.8
	cyl.height = 0.24
	mi.mesh = cyl
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.9, 0.1, 0.1)
	m.emission_enabled = true
	m.emission = Color(0.6, 0.0, 0.0)
	mi.material_override = m
	add_child(mi)

func _physics_process(delta: float) -> void:
	age += delta
	if age < 0.6:
		return
	for c in get_tree().get_nodes_in_group("cars"):
		if not c.is_alive():
			continue
		if c == owner_car and age < 1.5:
			continue
		if c.global_position.distance_to(global_position) < 2.6:
			c.take_damage(22.0, owner_car)
			c.velocity *= 0.5
			queue_free()
			return
	if age > 60.0:
		queue_free()
