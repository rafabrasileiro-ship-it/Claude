class_name CombatManager extends Node3D
## Orquestra o combate da corrida: registro de veículos, projéteis, minas, óleo, chamas, EMP, explosões,
## knockback, abalroamento com nitro e queimadura. Todos os efeitos de gameplay rodam no tick fixo de 60 Hz.

var vehicles: Array[VehicleController] = []
var projectiles: ProjectilePool
var fx: FxPool
var resolver: DamageResolver
var track: TrackData = null
var tier := 1.0
var visuals := true

var mines: Array = []          # {pos, owner, arm, life, node}
var oils: Array = []           # {pos, radius, t, owner, node}
const MAX_MINES := 14
const MAX_OILS := 8
var _ram_cd := {}              # id -> tempo
var _drift_acc := {}           # id -> segundos de drift acumulados
var _mine_mesh: CylinderMesh
var _oil_mesh: CylinderMesh

func setup(t: TrackData, planet: Dictionary) -> void:
	track = t
	tier = float(planet.get("tier", 1.0))
	visuals = DisplayServer.get_name() != "headless"
	fx = FxPool.new()
	fx.name = "Fx"
	add_child(fx)
	fx.setup(visuals)
	projectiles = ProjectilePool.new()
	projectiles.name = "Projectiles"
	add_child(projectiles)
	projectiles.setup(self, visuals)
	resolver = DamageResolver.new(self)
	if visuals:
		_mine_mesh = CylinderMesh.new()
		_mine_mesh.top_radius = 0.55; _mine_mesh.bottom_radius = 0.7; _mine_mesh.height = 0.25
		_oil_mesh = CylinderMesh.new()
		_oil_mesh.height = 0.04
		_oil_mesh.radial_segments = 24

func register(v: VehicleController) -> void:
	vehicles.append(v)

func by_id(id: int) -> VehicleController:
	for v in vehicles:
		if v.vehicle_id == id:
			return v
	return null

static func muzzle(v: VehicleController) -> Vector3:
	var half: float = float(v.vdata["body"]["length"]) * 0.5
	return v.global_position + (-v.global_transform.basis.z) * (half + 0.4) + Vector3(0, 0.55, 0)

# ------------------------------------------------------------------ disparos

func fire_bullet(v: VehicleController, d: Dictionary) -> void:
	var fwd := -v.global_transform.basis.z
	var up := v.global_transform.basis.y
	var right := v.global_transform.basis.x
	var sp := float(d.get("spread", 0.0))
	var dir := (fwd + right * randf_range(-sp, sp) + up * randf_range(-sp, sp)).normalized()
	var vel := dir * float(d["speed"]) + v.linear_velocity * 0.6
	projectiles.spawn(d, v, muzzle(v), vel)
	if visuals:
		fx.spawn("sphere", muzzle(v), v.linear_velocity, Color.html(String(d["color"])), 0.35, 0.05, 0.08)

func fire_hitscan(v: VehicleController, d: Dictionary) -> void:
	var fwd := -v.global_transform.basis.z
	var from := muzzle(v)
	var to := from + fwd * float(d["range"])
	var space := get_world_3d().direct_space_state
	var r := space.intersect_ray(PhysicsRayQueryParameters3D.create(from, to, Constants.LAYER_WORLD))
	if not r.is_empty():
		to = r["position"]
	var seg := to - from
	var l2 := maxf(seg.length_squared(), 0.0001)
	for o in vehicles:
		if o == v or o.dead or o.invuln > 0.0:
			continue
		var c: Vector3 = o.global_position + Vector3(0, 0.5, 0)
		var t := clampf((c - from).dot(seg) / l2, 0.0, 1.0)
		if (from + seg * t).distance_to(c) < ProjectilePool.HIT_RADIUS:
			resolver.apply(o, float(d["damage"]), v.vehicle_id, "railgun", fwd * float(d["knockback"]))
			fx.spawn("sphere", from + seg * t, Vector3.ZERO, Color(0.8, 0.95, 1.0), 0.5, 2.0, 0.25)
	v.apply_central_impulse(-fwd * float(d["knockback"]) * 0.12)      # recuo
	if visuals:
		var n := int(seg.length() / 3.0)
		for i in range(0, n):
			fx.spawn("sphere", from + seg * (float(i) / maxf(n, 1)), Vector3.ZERO, Color(0.85, 0.95, 1.0, 0.9), 0.45, 0.1, 0.22)
	if v.vehicle_id == 0:
		EventBus.camera_shake.emit(0.15, 120)

func find_lock(v: VehicleController, cone_deg: float, rng: float) -> VehicleController:
	var fwd := -v.global_transform.basis.z
	var best: VehicleController = null
	var best_ang := deg_to_rad(cone_deg)
	for o in vehicles:
		if o == v or o.dead:
			continue
		var to := o.global_position - v.global_position
		var dist := to.length()
		if dist > rng or dist < 3.0:
			continue
		var ang := fwd.angle_to(to.normalized())
		if ang < best_ang:
			best_ang = ang
			best = o
	return best

func fire_missile(v: VehicleController, d: Dictionary, target: VehicleController) -> void:
	var fwd := -v.global_transform.basis.z
	var vel := fwd * (float(d["speed"]) + maxf(v.speed_ms, 0.0) * 0.5)
	projectiles.spawn(d, v, muzzle(v) + Vector3(0, 0.2, 0), vel, target)
	if v.vehicle_id == 0 and target != null:
		EventBus.toast.emit("TRAVADO", Color(1.0, 0.5, 0.2))

func fire_mortar(v: VehicleController, d: Dictionary) -> void:
	var fwd := -v.global_transform.basis.z
	var flat := Vector3(fwd.x, 0, fwd.z).normalized()
	var ang := deg_to_rad(52.0)
	var dist := float(d["base_range"]) + maxf(v.speed_ms, 0.0) * 1.1
	var v0 := sqrt(dist * Constants.BASE_GRAVITY / sin(2.0 * ang))
	var vel := flat * (v0 * cos(ang)) + Vector3.UP * (v0 * sin(ang))
	projectiles.spawn(d, v, muzzle(v) + Vector3(0, 0.4, 0), vel + v.linear_velocity * 0.0)

func flame(v: VehicleController, d: Dictionary, dt: float) -> void:
	var fwd := -v.global_transform.basis.z
	var from := muzzle(v)
	var rng := float(d["range"])
	var half := deg_to_rad(float(d["half_angle_deg"]))
	for o in vehicles:
		if o == v or o.dead:
			continue
		var to := o.global_position + Vector3(0, 0.4, 0) - from
		var dist := to.length()
		if dist < rng and dist > 0.01 and fwd.angle_to(to / dist) < half:
			resolver.apply(o, float(d["dps"]) * dt, v.vehicle_id, "flame")
			o.burn_t = float(d["burn_time"])
			o.burn_src = v.vehicle_id
			o.burn_dps = float(d["burn_dps"])
	if visuals:
		for k in 2:
			var dir := (fwd + Vector3(randf_range(-0.18, 0.18), randf_range(0.0, 0.12), randf_range(-0.18, 0.18))).normalized()
			var col := Color(1.0, randf_range(0.35, 0.7), 0.1, 0.85)
			fx.spawn("sphere", from, dir * randf_range(9.0, 15.0) + v.linear_velocity * 0.7, col, 0.5, 1.9, 0.5)

func emp(v: VehicleController, d: Dictionary) -> void:
	var r := float(d["radius"])
	for o in vehicles:
		if o == v or o.dead:
			continue
		if o.global_position.distance_to(v.global_position) <= r:
			if resolver.apply(o, float(d["damage"]), v.vehicle_id, "emp"):
				o.emp_t = float(d["effect_time"])
				if o.vehicle_id == 0:
					EventBus.toast.emit("EMP! sistemas offline", Color(0.5, 0.65, 1.0))
	fx.spawn("sphere", v.global_position + Vector3(0, 0.5, 0), Vector3.ZERO, Color(0.45, 0.6, 1.0, 0.22), 1.0, r * 2.0, 0.55)
	if v.vehicle_id == 0:
		EventBus.camera_shake.emit(0.2, 200)

func plant_mine(v: VehicleController, d: Dictionary) -> void:
	var back := v.global_transform.basis.z
	var p := v.global_position + back * (float(v.vdata["body"]["length"]) * 0.5 + 1.2)
	p = _ground(p)
	var node: MeshInstance3D = null
	if visuals:
		node = MeshInstance3D.new()
		node.mesh = _mine_mesh
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.25, 0.25, 0.28)
		m.emission_enabled = true
		m.emission = Color(1.0, 0.1, 0.1)
		m.emission_energy_multiplier = 0.2
		node.material_override = m
		add_child(node)
		node.global_position = p + Vector3(0, 0.1, 0)
	if mines.size() >= MAX_MINES:
		_remove_mine(0)
	mines.append({"pos": p, "owner": v, "arm": float(d["arm_time"]), "life": 60.0, "node": node, "def": d})

func drop_oil(v: VehicleController, d: Dictionary) -> void:
	var back := v.global_transform.basis.z
	var p := _ground(v.global_position + back * (float(v.vdata["body"]["length"]) * 0.5 + 3.0))
	var node: MeshInstance3D = null
	if visuals:
		node = MeshInstance3D.new()
		var cm := _oil_mesh.duplicate() as CylinderMesh
		cm.top_radius = float(d["radius"]); cm.bottom_radius = float(d["radius"])
		node.mesh = cm
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.03, 0.03, 0.04)
		m.metallic = 0.9; m.roughness = 0.15
		node.material_override = m
		add_child(node)
		node.global_position = p + Vector3(0, 0.07, 0)
	if oils.size() >= MAX_OILS:
		_remove_oil(0)
	oils.append({"pos": p, "radius": float(d["radius"]), "t": float(d["duration"]), "owner": v, "node": node})

func _ground(p: Vector3) -> Vector3:
	var space := get_world_3d().direct_space_state
	var r := space.intersect_ray(PhysicsRayQueryParameters3D.create(p + Vector3(0, 3, 0), p + Vector3(0, -6, 0), Constants.LAYER_WORLD))
	return r["position"] if not r.is_empty() else p

# ------------------------------------------------------------------ explosões

## Explosão de área (míssil, morteiro, mina). `direct` leva dano total (acerto direto).
func explode(at: Vector3, d: Dictionary, owner_v: VehicleController, direct: VehicleController = null) -> void:
	var r := float(d["splash"])
	var dmg := float(d["damage"])
	var kb := float(d.get("knockback", 0.0))
	var lift := float(d.get("lift", 0.0))
	var oid := owner_v.vehicle_id if owner_v != null else -1
	for o in vehicles:
		if o == owner_v or o.dead:
			continue
		var c := o.global_position + Vector3(0, 0.4, 0)
		var dist := c.distance_to(at)
		if dist > r and o != direct:
			continue
		var fall := 1.0 if o == direct else 1.0 - 0.55 * clampf(dist / r, 0.0, 1.0)
		var dir := (c - at).normalized() if dist > 0.05 else Vector3.UP
		var imp := (dir + Vector3.UP * 0.45).normalized() * kb * fall + Vector3.UP * lift
		resolver.apply(o, dmg * fall, oid, String(d["id"]), imp)
	explode_visual(at, r * 0.8, Color.html(String(d["color"])))
	var pl: VehicleController = by_id(0)
	if pl != null and pl.global_position.distance_to(at) < 30.0:
		EventBus.camera_shake.emit(0.35 * (1.0 - pl.global_position.distance_to(at) / 30.0) + 0.05, 260)

func explode_visual(at: Vector3, radius: float, col := Color(1.0, 0.55, 0.12)) -> void:
	if not visuals:
		return
	fx.spawn("sphere", at, Vector3.ZERO, Color(col.r, col.g, col.b, 0.9), radius * 0.4, radius * 1.6, 0.45)
	fx.spawn("sphere", at, Vector3(0, 2, 0), Color(1.0, 0.9, 0.5, 0.9), radius * 0.2, radius * 0.9, 0.3)
	for k in 6:
		var dir := Vector3(randf_range(-1, 1), randf_range(0.2, 1.2), randf_range(-1, 1)).normalized()
		fx.spawn("sphere", at, dir * randf_range(5.0, 11.0), Color(0.35, 0.33, 0.3, 0.7), 0.7, 1.8, 0.8, 2.0)

func debris(at: Vector3) -> void:
	if not visuals:
		return
	for k in 9:
		var dir := Vector3(randf_range(-1, 1), randf_range(0.8, 1.8), randf_range(-1, 1)).normalized()
		fx.spawn("box", at + Vector3(0, 0.6, 0), dir * randf_range(6.0, 13.0), Color(0.25, 0.22, 0.2, 1.0), 0.45, 0.35, 1.6, 22.0, Vector3(randf_range(-9, 9), randf_range(-9, 9), 0))

# ------------------------------------------------------------------ tick

func _physics_process(dt: float) -> void:
	# minas
	var i := mines.size() - 1
	while i >= 0:
		var m: Dictionary = mines[i]
		m["arm"] = float(m["arm"]) - dt
		m["life"] = float(m["life"]) - dt
		var trig := false
		if float(m["arm"]) <= 0.0:
			for o in vehicles:
				if o != m["owner"] and not o.dead and o.global_position.distance_to(m["pos"]) < float(m["def"]["trigger_radius"]):
					trig = true
					break
		if visuals and m["node"] != null:
			var mat := (m["node"] as MeshInstance3D).material_override as StandardMaterial3D
			var armed := float(m["arm"]) <= 0.0
			mat.emission_energy_multiplier = (2.5 if int(Time.get_ticks_msec() / 250) % 2 == 0 else 0.4) if armed else 0.2
		if trig or float(m["life"]) <= 0.0:
			if trig:
				explode(m["pos"] + Vector3(0, 0.3, 0), m["def"], m["owner"])
			_remove_mine(i)
		i -= 1
	# óleo
	i = oils.size() - 1
	while i >= 0:
		var o: Dictionary = oils[i]
		o["t"] = float(o["t"]) - dt
		for v in vehicles:
			if v == o["owner"] or v.dead:
				continue
			var p := v.global_position
			if Vector2(p.x - o["pos"].x, p.z - o["pos"].z).length() < float(o["radius"]) and absf(p.y - float(o["pos"].y)) < 2.5:
				if v.oil_t <= 0.0 and v.suspension.grounded_count > 0:
					var s := 1.0 if randf() < 0.5 else -1.0
					v.angular_velocity += v.global_transform.basis.y * s * 5.4
					if v.vehicle_id == 0:
						EventBus.toast.emit("ÓLEO!", Color(0.8, 0.8, 0.85))
				v.oil_t = 1.3
		if float(o["t"]) <= 0.0:
			_remove_oil(i)
		i -= 1
	# status: queimadura, EMP, nitro-ram, regeneração por drift
	for k in _ram_cd.keys():
		_ram_cd[k] = maxf(0.0, float(_ram_cd[k]) - dt)
	for v in vehicles:
		if v.dead:
			continue
		if v.burn_t > 0.0:
			resolver.apply(v, v.burn_dps * dt, v.burn_src, "burn")
			if visuals and randf() < 0.5:
				fx.spawn("sphere", v.global_position + Vector3(randf_range(-0.8, 0.8), 0.8, randf_range(-1, 1)), Vector3(0, 3, 0), Color(1.0, 0.5, 0.1, 0.8), 0.4, 0.9, 0.4)
		if v.emp_t > 0.0 and visuals and randf() < 0.3:
			fx.spawn("sphere", v.global_position + Vector3(randf_range(-0.8, 0.8), 1.0, randf_range(-1, 1)), Vector3.ZERO, Color(0.5, 0.65, 1.0, 0.9), 0.15, 0.5, 0.25)
		if v.brake_drift.is_drifting and v.speed_ms > 8.0:
			_drift_acc[v.vehicle_id] = float(_drift_acc.get(v.vehicle_id, 0.0)) + dt
			if float(_drift_acc[v.vehicle_id]) >= 4.0:
				_drift_acc[v.vehicle_id] = 0.0
				v.aero.regen(1)
				if v.vehicle_id == 0:
					EventBus.toast.emit("+1 propulsão (drift)", Color(0.4, 0.85, 1.0))
		# abalroamento com nitro
		if v.aero.nitro_active():
			for o in vehicles:
				if o == v or o.dead or float(_ram_cd.get(v.vehicle_id, 0.0)) > 0.0:
					continue
				if o.global_position.distance_to(v.global_position) < 5.4:
					_ram_cd[v.vehicle_id] = 0.6
					var dir := (o.global_position - v.global_position).normalized()
					resolver.apply(o, 15.0, v.vehicle_id, "ram", (dir + Vector3.UP * 0.2) * 5000.0)

func _remove_mine(i: int) -> void:
	var m: Dictionary = mines[i]
	if m["node"] != null:
		(m["node"] as Node).queue_free()
	mines.remove_at(i)

func _remove_oil(i: int) -> void:
	var o: Dictionary = oils[i]
	if o["node"] != null:
		(o["node"] as Node).queue_free()
	oils.remove_at(i)
