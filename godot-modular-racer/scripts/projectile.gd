class_name Projectile
extends Node3D
## Bala comum ou missil teleguiado (explode em area).

var owner_car: Car
var vel := Vector3.ZERO
var dmg := 6.0
var life := 1.2
var homing := false
var target: Car = null

func setup(c: Car, pos: Vector3, v: Vector3, d: float, missile := false) -> void:
	owner_car = c
	global_position = pos + Vector3.UP * 0.9
	vel = Vector3(v.x, 0, v.z)
	dmg = d
	homing = missile
	if missile:
		life = 3.5
	var mi := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = 0.45 if missile else 0.25
	s.height = s.radius * 2.0
	mi.mesh = s
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(1.0, 0.4, 0.1) if missile else Color(1.0, 0.9, 0.3)
	m.emission_enabled = true
	m.emission = Color(1.0, 0.3, 0.05) if missile else Color(1.0, 0.8, 0.2)
	mi.material_override = m
	add_child(mi)

func _pick_target() -> void:
	var best := 1e9
	var f := vel.normalized()
	for c in get_tree().get_nodes_in_group("cars"):
		if c == owner_car or not c.is_alive():
			continue
		var d: Vector3 = c.global_position - global_position
		var dist := d.length()
		if dist < 90.0 and f.dot(d / maxf(dist, 0.01)) > 0.7 and dist < best:
			best = dist
			target = c

func _physics_process(delta: float) -> void:
	life -= delta
	if life <= 0.0:
		_end(false)
		return
	if homing:
		if target == null or not is_instance_valid(target) or not target.is_alive():
			_pick_target()
		if target != null:
			var want: Vector3 = target.global_position - global_position
			want.y = 0.0
			var spd := vel.length()
			var cur := vel.normalized()
			var ang := cur.signed_angle_to(want.normalized(), Vector3.UP)
			ang = clampf(ang, -3.0 * delta, 3.0 * delta)
			vel = cur.rotated(Vector3.UP, ang) * minf(spd + 30.0 * delta, 75.0)
	var from := global_position
	var to := from + vel * delta
	var q := PhysicsRayQueryParameters3D.create(from, to, 2)
	if not get_world_3d().direct_space_state.intersect_ray(q).is_empty():
		_end(homing)
		return
	if owner_car != null and owner_car.track != null:
		var gy := owner_car.track.ground_at(to, owner_car.wp_idx)
		to.y = (owner_car.y if is_nan(gy) else gy) + 0.9
	global_position = to
	for c in get_tree().get_nodes_in_group("cars"):
		if c == owner_car or not c.is_alive():
			continue
		if c.global_position.distance_to(to) < 2.0:
			if homing:
				_end(true)
			else:
				c.take_damage(dmg, owner_car)
				queue_free()
			return

func _end(explode: bool) -> void:
	if explode:
		for c in get_tree().get_nodes_in_group("cars"):
			if c.is_alive():
				var d: float = c.global_position.distance_to(global_position)
				if d < 7.0 and c != owner_car:
					c.take_damage(dmg * (1.0 - d / 7.0 * 0.5), owner_car)
					var away: Vector3 = c.global_position - global_position
					away.y = 0.0
					c.velocity += away.normalized() * 8.0
		var fx := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 3.5
		sm.height = 7.0
		fx.mesh = sm
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(1.0, 0.6, 0.1, 0.7)
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.emission_enabled = true
		m.emission = Color(1.0, 0.4, 0.0)
		fx.material_override = m
		get_parent().add_child(fx)
		fx.global_position = global_position
		var tw := fx.create_tween()
		tw.tween_property(fx, "scale", Vector3(0.1, 0.1, 0.1), 0.35)
		tw.tween_callback(fx.queue_free)
	queue_free()
