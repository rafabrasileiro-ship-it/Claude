class_name ProjectilePool extends Node3D
## Pool de projéteis (balas, plasma, mísseis teleguiados e morteiros). Integração manual a 60 Hz com raycast no mundo
## e teste segmento-esfera contra veículos; zero alocação por disparo.

const SIZE := 56
const HIT_RADIUS := 1.75

class P extends RefCounted:
	var active := false
	var mi: MeshInstance3D
	var mat: StandardMaterial3D
	var pos := Vector3.ZERO
	var vel := Vector3.ZERO
	var owner_v: VehicleController = null
	var target: VehicleController = null
	var def: Dictionary = {}
	var life := 0.0

var items: Array[P] = []
var combat = null
var visuals := true
var _sphere: SphereMesh

func setup(c, vis: bool) -> void:
	combat = c
	visuals = vis
	if visuals:
		_sphere = SphereMesh.new()
		_sphere.radius = 0.5; _sphere.height = 1.0
		_sphere.radial_segments = 8; _sphere.rings = 4
	for i in SIZE:
		var p := P.new()
		if visuals:
			p.mi = MeshInstance3D.new()
			p.mat = StandardMaterial3D.new()
			p.mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			p.mi.material_override = p.mat
			p.mi.mesh = _sphere
			p.mi.visible = false
			p.mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(p.mi)
		items.append(p)

func spawn(def: Dictionary, owner_v: VehicleController, pos: Vector3, vel: Vector3, target: VehicleController = null) -> P:
	var p: P = null
	for c in items:
		if not c.active:
			p = c
			break
	if p == null:
		return null
	p.active = true
	p.def = def
	p.owner_v = owner_v
	p.target = target
	p.pos = pos
	p.vel = vel
	p.life = float(def.get("life", 1.0))
	if visuals:
		var col := Color.html(String(def["color"]))
		var sz := float(def.get("size", 0.2))
		p.mat.albedo_color = col
		p.mi.scale = Vector3(sz, sz, sz * (3.0 if String(def["kind"]) == "bullet" else 1.6))
		p.mi.position = pos
		p.mi.visible = true
	return p

func active_count() -> int:
	var n := 0
	for p in items:
		if p.active:
			n += 1
	return n

func clear() -> void:
	for p in items:
		p.active = false
		if visuals:
			p.mi.visible = false

func _physics_process(dt: float) -> void:
	if combat == null:
		return
	var space := get_world_3d().direct_space_state
	for p in items:
		if p.active:
			_step(p, dt, space)

func _step(p: P, dt: float, space: PhysicsDirectSpaceState3D) -> void:
	var kind := String(p.def["kind"])
	if kind == "mortar":
		p.vel.y -= Constants.BASE_GRAVITY * dt
	elif kind == "missile":
		if p.target != null and not p.target.dead:
			var want := (p.target.global_position + Vector3(0, 0.5, 0) - p.pos).normalized()
			var cur := p.vel.normalized()
			var dir := cur.move_toward(want, float(p.def["turn_rate"]) * dt).normalized()
			p.vel = dir * p.vel.length()
		combat.fx.spawn("sphere", p.pos, Vector3(0, 0.6, 0), Color(0.75, 0.75, 0.75, 0.5), 0.35, 0.9, 0.45)
	var np := p.pos + p.vel * dt
	p.life -= dt
	var world_hit := false
	var hit_pos := np
	var hit_n := Vector3.UP
	if kind != "mortar" or p.vel.y < 0.0:
		var q := PhysicsRayQueryParameters3D.create(p.pos, np, Constants.LAYER_WORLD)
		var r := space.intersect_ray(q)
		if not r.is_empty():
			world_hit = true
			hit_pos = r["position"]
			hit_n = r["normal"]
	var seg := hit_pos - p.pos
	var l2 := maxf(seg.length_squared(), 0.0001)
	var best_t := 2.0
	var hit_v: VehicleController = null
	for v in combat.vehicles:
		if v == p.owner_v or v.dead or v.invuln > 0.0:
			continue
		var c: Vector3 = v.global_position + Vector3(0, 0.5, 0)
		var t := clampf((c - p.pos).dot(seg) / l2, 0.0, 1.0)
		if (p.pos + seg * t).distance_to(c) < HIT_RADIUS and t < best_t:
			best_t = t
			hit_v = v
	if hit_v != null:
		_impact(p, p.pos + seg * best_t, -p.vel.normalized(), hit_v)
		return
	if world_hit:
		_impact(p, hit_pos, hit_n, null)
		return
	if p.life <= 0.0:
		if kind == "missile" or kind == "mortar":
			_impact(p, np, Vector3.UP, null)
		else:
			_deactivate(p)
		return
	p.pos = np
	if visuals:
		p.mi.position = np
		var d := p.vel.normalized()
		var up := Vector3.UP if absf(d.y) < 0.95 else Vector3.RIGHT
		p.mi.basis = Basis.looking_at(d, up).scaled(p.mi.scale)

func _deactivate(p: P) -> void:
	p.active = false
	if visuals:
		p.mi.visible = false

func _impact(p: P, at: Vector3, normal: Vector3, victim: VehicleController) -> void:
	var def := p.def
	var kind := String(def["kind"])
	if kind == "missile" or kind == "mortar":
		combat.explode(at, def, p.owner_v, victim)
	elif victim != null:
		var bonus := 1.0
		if def.has("heavy_armor_bonus") and victim.chassis.armor_max >= 180.0:
			bonus = float(def["heavy_armor_bonus"])
		var imp: Vector3 = p.vel.normalized() * float(def.get("knockback", 0.0))
		combat.resolver.apply(victim, float(def["damage"]) * bonus, p.owner_v.vehicle_id if p.owner_v != null else -1, String(def["id"]), imp)
		combat.fx.spawn("sphere", at, Vector3.ZERO, Color.html(String(def["color"])), 0.3, 1.0, 0.2)
	else:
		combat.fx.spawn("sphere", at, normal * 3.0, Color.html(String(def["color"])), 0.25, 0.6, 0.25)
	_deactivate(p)
