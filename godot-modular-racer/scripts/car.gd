class_name Car
extends CharacterBody3D
## Carro arcade com fisica vertical (rampas, saltos, quedas), arma, minas e upgrades.

signal wrecked(car: Car)
signal bonus(car: Car, text: String)

const PRESETS := {
	"buggy": {"label": "Buggy leve", "hp": 70.0, "max_speed": 46.0, "accel": 26.0, "turn": 2.7, "grip": 5.0, "size": Vector3(1.8, 0.6, 3.4)},
	"equilibrado": {"label": "Equilibrado", "hp": 100.0, "max_speed": 42.0, "accel": 22.0, "turn": 2.3, "grip": 4.5, "size": Vector3(2.0, 0.7, 4.0)},
	"pesado": {"label": "Pesado", "hp": 160.0, "max_speed": 34.0, "accel": 17.0, "turn": 1.8, "grip": 6.0, "size": Vector3(2.4, 0.9, 4.4)},
	"hover": {"label": "Hover derrapante", "hp": 85.0, "max_speed": 44.0, "accel": 24.0, "turn": 2.4, "grip": 2.2, "size": Vector3(2.2, 0.5, 4.2)},
}
## Upgrades: niveis 1 a 3, multiplicadores por nivel (indice = nivel - 1).
const UPGRADES := {
	"engine": {"label": "Motor", "costs": [8000, 14000], "accel": [1.0, 1.15, 1.35], "max_speed": [1.0, 1.05, 1.10]},
	"exhaust": {"label": "Escapamento", "costs": [4000, 7000], "accel": [1.0, 1.08, 1.16], "max_speed": [1.0, 1.02, 1.04]},
	"wheels": {"label": "Rodas", "costs": [6000, 9000], "turn": [1.0, 1.08, 1.16], "grip": [1.0, 1.15, 1.3]},
	"armor": {"label": "Armadura", "costs": [7000, 12000], "hp": [1.0, 1.35, 1.75]},
	"weapons": {"label": "Armas", "costs": [5000, 9000], "dmg": [1.0, 1.2, 1.4]},
}
const NITRO_TIME := 2.2
const NITRO_MUL := 1.35
const RESPAWN_INVULN := 2.2
const GRAVITY := 32.0

var preset := "equilibrado"
var stats: Dictionary
var levels: Dictionary = {}
var body_color := Color.RED
var display_name := "Carro"
var is_player := false
var skill := 1.0
var track: TrackBuilder

var hp := 100.0
var max_hp := 100.0
var ammo := 28
var mines := 3
var missiles := 2
var nitro := 2
var nitro_t := 0.0
var invuln := 0.0
var kills := 0
var last_hit_by: Car = null
var last_hit_t := -99.0
var want_missile := false
var want_nitro := false
var _missile_cd := 0.0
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
var fell := 0
var jumps := 0
var y := 0.0
var vy := 0.0
var grounded := true
var air_t := 0.0
var _gun_cd := 0.0
var _mine_cd := 0.0
var _body: Node3D
var _shape: CollisionShape3D

## Estatisticas finais de um carro: base do perfil x multiplicadores dos upgrades.
static func build_stats(p: String, lv: Dictionary) -> Dictionary:
	var st: Dictionary = PRESETS[p].duplicate()
	st["dmg"] = 1.0
	for cat in UPGRADES:
		var level: int = clampi(int(lv.get(cat, 1)), 1, 3)
		for key in UPGRADES[cat]:
			if key == "label" or key == "costs":
				continue
			st[key] = float(st.get(key, 1.0)) * float(UPGRADES[cat][key][level - 1])
	return st

func setup(p: String, color: Color, nm: String, lv: Dictionary = {}) -> void:
	preset = p
	levels = lv
	stats = build_stats(p, lv)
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
	y = position.y

func forward() -> Vector3:
	return Vector3(-sin(yaw), 0, -cos(yaw))

func is_alive() -> bool:
	return disabled_t <= 0.0

## Atualiza o waypoint atual e corrige a contagem de voltas se o carro cruzar a linha.
func set_wp(new_idx: int) -> void:
	if track == null:
		wp_idx = new_idx
		return
	var n := track.waypoints.size()
	if wp_idx > int(n * 0.75) and new_idx < int(n * 0.25):
		crossings += 1
	elif wp_idx < int(n * 0.25) and new_idx > int(n * 0.75):
		crossings -= 1
	wp_idx = new_idx

func take_damage(amount: float, by: Car = null) -> void:
	if not is_alive() or finished or invuln > 0.0:
		return
	if by != null and by != self:
		last_hit_by = by
		last_hit_t = Time.get_ticks_msec() / 1000.0
	hp -= amount
	if hp <= 0.0:
		hp = 0.0
		wrecks += 1
		var killer := last_hit_by
		last_hit_by = null
		if killer != null and Time.get_ticks_msec() / 1000.0 - last_hit_t < 6.0 and killer.is_alive():
			killer.kills += 1
			killer.money += 1000
			killer.bonus.emit(killer, "Bônus de ataque! +$1000")
		disabled_t = 2.5
		_body.visible = false
		collision_layer = 0
		velocity = Vector3.ZERO
		wrecked.emit(self)

func respawn() -> void:
	global_transform = respawn_xf
	yaw = rotation.y
	y = respawn_xf.origin.y
	vy = 0.0
	velocity = Vector3.ZERO
	hp = max_hp * 0.6
	disabled_t = 0.0
	stuck_t = 0.0
	_body.visible = true
	collision_layer = 1
	invuln = RESPAWN_INVULN

## Caiu no vao: perde vida e volta para antes da rampa, parado.
func _fall_respawn() -> void:
	fell += 1
	var idx := track.respawn_index(wp_idx)
	set_wp(idx)
	var pos := track.waypoints[idx]
	var t := track.tangents[idx]
	yaw = atan2(-t.x, -t.z)
	global_transform = Transform3D(Basis(Vector3.UP, yaw), pos)
	y = pos.y
	vy = 0.0
	velocity = Vector3.ZERO
	grounded = true
	hp = maxf(hp - 15.0, 1.0)

func _physics_process(delta: float) -> void:
	_gun_cd = maxf(_gun_cd - delta, 0.0)
	_mine_cd = maxf(_mine_cd - delta, 0.0)
	_missile_cd = maxf(_missile_cd - delta, 0.0)
	invuln = maxf(invuln - delta, 0.0)
	nitro_t = maxf(nitro_t - delta, 0.0)
	if _body != null:
		_body.visible = is_alive() and (invuln <= 0.0 or int(invuln * 10.0) % 2 == 0)
	if not is_alive():
		disabled_t -= delta
		if disabled_t <= 0.0:
			respawn()
		return
	var fwd := forward()
	var spd := velocity.dot(fwd)
	var thr := throttle
	var top: float = float(stats["max_speed"]) * skill
	var acc: float = float(stats["accel"])
	if want_nitro and nitro > 0 and nitro_t <= 0.0 and not finished:
		nitro -= 1
		nitro_t = NITRO_TIME
	if nitro_t > 0.0:
		top *= NITRO_MUL
		acc *= 2.0
		if not finished and grounded:
			thr = 1.0
	if finished:
		thr = 0.0
		steer = 0.0
	var steer_k := 1.0
	if not grounded:
		thr = 0.0
		steer_k = 0.2
	if thr > 0.0:
		spd += acc * thr * delta
	elif thr < 0.0:
		spd += acc * 1.6 * thr * delta
	if grounded:
		spd -= spd * 0.25 * delta
	if grounded:
		spd = clampf(spd, -10.0, top)
	var turn: float = steer * steer_k * float(stats["turn"]) * clampf(absf(spd) / 8.0, 0.0, 1.0) * signf(spd)
	yaw -= turn * delta
	rotation.y = yaw
	fwd = forward()
	var lateral := velocity - fwd * velocity.dot(fwd)
	if grounded:
		lateral *= exp(-float(stats["grip"]) * delta)
	velocity = fwd * spd + lateral
	velocity.y = 0.0
	var before := spd
	move_and_slide()
	var after := velocity.dot(fwd)
	if grounded and before - after > 5.0:
		take_damage((before - after) * 0.6)
	_vertical(delta)
	if want_fire and ammo > 0 and _gun_cd <= 0.0 and not finished:
		_fire()
	if want_missile and missiles > 0 and _missile_cd <= 0.0 and not finished:
		_fire_missile()
	if want_mine and mines > 0 and _mine_cd <= 0.0 and not finished:
		_drop_mine()
	if absf(velocity.length()) < 1.5 and not finished and grounded:
		stuck_t += delta
	else:
		stuck_t = 0.0

## Gravidade, seguir o chao (inclusive rampas) e voar quando o chao some.
func _vertical(delta: float) -> void:
	var gy := 0.0
	if track != null:
		gy = track.ground_at(global_position, wp_idx)
	var y_prev := y
	vy -= GRAVITY * delta
	y += vy * delta
	if not is_nan(gy) and y <= gy:
		var impact := -vy
		if not grounded and impact > 16.0:
			take_damage((impact - 16.0) * 2.0)
		vy = (gy - y_prev) / delta
		y = gy
		grounded = true
		if air_t > 0.25:
			jumps += 1
		air_t = 0.0
	else:
		grounded = false
		air_t += delta
	position.y = y
	if y < -4.0 and track != null:
		_fall_respawn()

func _fire() -> void:
	var p := Projectile.new()
	get_parent().add_child(p)
	var f := forward()
	p.setup(self, global_position + f * 2.4, f * (velocity.dot(f) + 70.0), 6.0 * float(stats["dmg"]))
	ammo -= 1
	_gun_cd = 0.14

func _fire_missile() -> void:
	var p := Projectile.new()
	get_parent().add_child(p)
	var f := forward()
	p.setup(self, global_position + f * 2.4, f * (maxf(velocity.dot(f), 0.0) + 45.0), 30.0 * float(stats["dmg"]), true)
	missiles -= 1
	_missile_cd = 0.9

func _drop_mine() -> void:
	var m := Mine.new()
	get_parent().add_child(m)
	m.setup(self, global_position - forward() * 3.2)
	mines -= 1
	_mine_cd = 0.6

## IA simples: segue waypoints, alivia em curvas, atira em quem esta a frente.
## Antes de uma rampa mantem o acelerador no fundo para conseguir cruzar o vao.
func ai_drive(trk: TrackBuilder, others: Array) -> void:
	var n := trk.waypoints.size()
	var look := 4 + int(absf(velocity.length()) / 9.0)
	var ti := (wp_idx + look) % n
	var target := trk.waypoints[ti] + trk.normal_at(ti) * lane_offset
	var dir := target - global_position
	var desired := atan2(-dir.x, -dir.z)
	var diff := wrapf(desired - yaw, -PI, PI)
	steer = clampf(-diff * 2.2, -1.0, 1.0)
	throttle = clampf(1.0 - absf(diff) * 0.8, 0.45, 1.0)
	var k := trk.piece_of[wp_idx]
	var m := trk.starts.size()
	if trk.piece_kinds[k] == "ramp" or trk.piece_kinds[(k + 1) % m] == "ramp":
		throttle = 1.0
		steer = clampf(-diff * 2.2, -0.5, 0.5)
	want_fire = false
	want_mine = false
	want_missile = false
	want_nitro = false
	var f := forward()
	if nitro > 0 and nitro_t <= 0.0 and absf(diff) < 0.08 and grounded and trk.seg_kind[wp_idx] == TrackBuilder.K_ROAD and randf() < 0.01:
		want_nitro = true
	for o in others:
		if o == self or not o.is_alive():
			continue
		var d: Vector3 = o.global_position - global_position
		var dist := d.length()
		if dist < 45.0 and dist > 3.0:
			var c := f.dot(d / dist)
			if c > 0.96 and ammo > 0:
				want_fire = true
			if c > 0.93 and dist > 12.0 and missiles > 0 and randf() < 0.03:
				want_missile = true
			elif c < -0.9 and dist < 14.0 and mines > 0 and randf() < 0.02:
				want_mine = true
	if stuck_t > 2.5:
		throttle = -1.0
		steer = -steer
		if stuck_t > 3.5:
			stuck_t = 0.0

func status_text() -> String:
	return "%s  PV %d  Munição %d  Minas %d  Mísseis %d  Nitro %d" % [display_name, int(hp), ammo, mines, missiles, nitro]
