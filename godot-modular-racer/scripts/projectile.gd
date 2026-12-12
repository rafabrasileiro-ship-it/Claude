class_name Projectile
extends Node3D

var owner_car: Car
var vel := Vector3.ZERO
var dmg := 6.0
var life := 1.2

func setup(c: Car, pos: Vector3, v: Vector3, d: float) -> void:
	owner_car = c
	global_position = pos
	vel = v
	dmg = d
	var mi := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = 0.25
	s.height = 0.5
	mi.mesh = s
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(1.0, 0.9, 0.3)
	m.emission_enabled = true
	m.emission = Color(1.0, 0.8, 0.2)
	mi.material_override = m
	add_child(mi)

func _physics_process(delta: float) -> void:
	life -= delta
	if life <= 0.0:
		queue_free()
		return
	var from := global_position
	var to := from + vel * delta
	var q := PhysicsRayQueryParameters3D.create(from, to, 2)
	if not get_world_3d().direct_space_state.intersect_ray(q).is_empty():
		queue_free()
		return
	global_position = to
	for c in get_tree().get_nodes_in_group("cars"):
		if c == owner_car or not c.is_alive():
			continue
		if c.global_position.distance_to(to) < 2.0:
			c.take_damage(dmg)
			queue_free()
			return
