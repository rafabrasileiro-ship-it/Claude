class_name Car
extends CharacterBody3D
## Carro arcade: aceleracao automatica, aderencia lateral configuravel, arma e mina.

signal wrecked(car: Car)

const PRESETS := {
	"buggy": {"label": "Buggy leve", "hp": 70.0, "max_speed": 46.0, "accel": 26.0, "turn": 2.7, "grip": 5.0, "size": Vector3(1.8, 0.6, 3.4)},
	"equilibrado": {"label": "Equilibrado", "hp": 100.0, "max_speed": 42.0, "accel": 22.0, "turn": 2.3, "grip": 4.5, "size": Vector3(2.0, 0.7, 4.0)},
	"pesado": {"label": "Pesado", "hp": 160.0, "max_speed": 34.0, "accel": 17.0, "turn": 1.8, "grip": 6.0, "size": Vector3(2.4, 0.9, 4.4)},
	"hover": {"label": "Hover derrapante", "hp": 85.0, "max_speed": 44.0, "accel": 24.0, "turn": 2.4, "grip": 2.2, "size": Vector3(2.2, 0.5, 4.2)},
}

var preset := "equilibrado"
var stats: Dictionary
var body_color := Color.RED
var display_name := "Carro"
var is_player := false
var skill := 1.0

var hp := 100.0
var max_hp := 100.0
var ammo := 28
var mines := 3
var money := 0
var yaw := 0.0
var steer := 0.0
var throttle := 1.0
var want_fire := false
var want_mine := false
var wp_idx := 0
var crossings := 0
var finished := false
var finish_time := 0.0
var place := 0
var disabled_t := 0.0
var respawn_xf := Transform3D.IDENTITY
var lane_offset := 0.0
var stuck_t := 0.0
var wrecks := 0
var _gun_cd := 0.0
var _mine_cd := 0.0
var _body: Node3D
var _shape: CollisionShape3D

func setup(p: String, color: Color, nm: String) -> void:
	preset = p
	stats = PRESETS[p]
	body_color = color
	display_name = nm
	max_hp = stats["hp"]
	hp = max_hp

func _ready() -> void:
	add_to_group("cars")
	collision_layer = 1
	collision_mask = 3
	motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	var sz: Vector3 = stats["size"]
	_shape = CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(sz.x, 1.0, sz.z)
	_shape.shape = box
	_shape.position.y = 0.5
	add_child(_shape)
	_body = Node3D.new()
	add_child(_body)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = body_color
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color(0.08, 0.08, 0.1)
	var hull := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	hull.mesh = bm
	hull.material_override = mat
	hull.position.y = 0.55
	_body.add_child(hull)
	var cab := MeshInstance3D.new()
	var cm := BoxMesh.new()
	cm.size = Vector3(sz.x * 0.75, sz.y * 0.8, sz.z * 0.42)
	cab.mesh = cm
	cab.material_override = dark
	cab.position = Vector3(0, 0.55 + sz.y * 0.75, sz.z * 0.1)
	_body.add_child(cab)
	for sx in [-1.0, 1.0]:
		for sz2 in [-0.32, 0.32]:
			var w := MeshInstance3D.new()
			var cyl := CylinderMesh.new()
			cyl.top_radius = 0.45
			cyl.bottom_radius = 0.45
			cyl.height = 0.35
			w.mesh = cyl
			w.material_override = dark
			w.rotation.z = PI * 0.5
			w.position = Vector3(sx * sz.x * 0.52, 0.45, sz.z * sz2 * 1.4)
			_body.add_child(w)
	position.y = 0.0

func forward() -> Vector3:
	return Vector3(-sin(yaw), 0, -cos(yaw))

func is_alive() -> bool:
	return disabled_t <= 0.0

func take_damage(amount: float) -> void:
	if not is_alive() or finished:
		return
	hp -= amount
	if hp <= 0.0:
		hp = 0.0
		wrecks += 1
		disabled_t = 2.5
		_body.visible = false
		collision_layer = 0
		velocity = Vector3.ZERO
		wrecked.emit(self)

func respawn() -> void:
	global_transform = respawn_xf
	yaw = rotation.y
	velocity = Vector3.ZERO
	hp = max_hp * 0.6
	disabled_t = 0.0
	stuck_t = 0.0
	_body.visible = true
	collision_layer = 1

func _physics_process(delta: float) -> void:
	_gun_cd = maxf(_gun_cd - delta, 0.0)
	_mine_cd = maxf(_mine_cd - delta, 0.0)
	if not is_alive():
		disabled_t -= delta
		if disabled_t <= 0.0:
			respawn()
		return
	var fwd := forward()
	var spd := velocity.dot(fwd)
	var thr := throttle
	var top: float = stats["max_speed"] * skill
	if finished:
		thr = 0.0
		steer = 0.0
	if thr > 0.0:
		spd += float(stats["accel"]) * thr * delta
	elif thr < 0.0:
		spd += float(stats["accel"]) * 1.6 * thr * delta
	spd -= spd * 0.25 * delta
	spd = clampf(spd, -10.0, top)
	var turn: float = steer * float(stats["turn"]) * clampf(absf(spd) / 8.0, 0.0, 1.0) * signf(spd)
	yaw -= turn * delta
	rotation.y = yaw
	fwd = forward()
	var lateral := velocity - fwd * velocity.dot(fwd)
	lateral *= exp(-float(stats["grip"]) * delta)
	velocity = fwd * spd + lateral
	velocity.y = 0.0
	var before := spd
	move_and_slide()
	position.y = 0.0
	var after := velocity.dot(fwd)
	if before - after > 5.0:
		take_damage((before - after) * 0.6)
	if want_fire and ammo > 0 and _gun_cd <= 0.0 and not finished:
		_fire()
	if want_mine and mines > 0 and _mine_cd <= 0.0 and not finished:
		_drop_mine()
	# progresso de travamento
	if absf(spd) < 1.5 and not finished:
		stuck_t += delta
	else:
		stuck_t = 0.0

func _fire() -> void:
	var p := Projectile.new()
	get_parent().add_child(p)
	var f := forward()
	p.setup(self, global_position + f * 2.4 + Vector3.UP * 0.9, f * (velocity.dot(f) + 70.0), 6.0)
	ammo -= 1
	_gun_cd = 0.14

func _drop_mine() -> void:
	var m := Mine.new()
	get_parent().add_child(m)
	m.setup(self, global_position - forward() * 3.2)
	mines -= 1
	_mine_cd = 0.6

## IA simples: segue waypoints, desvia de erros de angulo e atira em quem esta a frente.
func ai_drive(track: TrackBuilder, others: Array) -> void:
	var n := track.waypoints.size()
	var look := 4 + int(absf(velocity.length()) / 9.0)
	var ti := (wp_idx + look) % n
	var target := track.waypoints[ti] + track.normal_at(ti) * lane_offset
	var dir := target - global_position
	var desired := atan2(-dir.x, -dir.z)
	var diff := wrapf(desired - yaw, -PI, PI)
	steer = clampf(-diff * 2.2, -1.0, 1.0)
	throttle = clampf(1.0 - absf(diff) * 0.8, 0.45, 1.0)
	want_fire = false
	want_mine = false
	var f := forward()
	for o in others:
		if o == self or not o.is_alive():
			continue
		var d: Vector3 = o.global_position - global_position
		var dist := d.length()
		if dist < 45.0 and dist > 3.0:
			var c := f.dot(d / dist)
			if c > 0.96 and ammo > 0:
				want_fire = true
			elif c < -0.9 and dist < 14.0 and mines > 0 and randf() < 0.02:
				want_mine = true
	if stuck_t > 2.5:
		throttle = -1.0
		steer = -steer
		if stuck_t > 3.5:
			stuck_t = 0.0

func status_text() -> String:
	return "%s  PV %d  Munição %d  Minas %d" % [display_name, int(hp), ammo, mines]
