extends SceneTree
## Teste dinâmico headless num plano: aceleração, velocidade máxima, frenagem, curva em regime (skidpad), nitro e jump.
## Uso: godot --headless --path . -s tests/DynTest.gd -- [vehicle_id|all]

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var which: String = args[0] if args.size() > 0 else "all"
	var db = load("res://src/progression/VehicleDatabase.gd")
	var ids: Array = db.vehicle_ids() if which == "all" else [which]
	await process_frame
	var bad := 0
	for id in ids:
		bad += await _vehicle(String(id))
	print("RESULTADO: problemas=%d" % bad)
	quit(bad)

func _world() -> Node3D:
	var w := Node3D.new()
	root.add_child(w)
	var g := StaticBody3D.new()
	g.collision_layer = 1
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	bx.size = Vector3(4000, 2, 4000)
	cs.shape = bx
	cs.position = Vector3(0, -1, 0)
	g.add_child(cs)
	w.add_child(g)
	return w

func _spawn(w: Node3D, id: String):
	var db = load("res://src/progression/VehicleDatabase.gd")
	var v = load("res://src/physics/VehicleController.gd").new()
	w.add_child(v)
	v.setup(db.vehicle(id), db.planet("chem_vi"), 0, null)
	v.global_transform = Transform3D(Basis.IDENTITY, Vector3(0, 0.95, 0))
	v.locked = false
	return v

func _steps(n: int) -> void:
	for i in n:
		await physics_frame

func _vehicle(id: String) -> int:
	var bad := 0
	var out := "%-20s" % id
	# A: aceleração e velocidade máxima
	var w := _world()
	var v = _spawn(w, id)
	v.in_throttle = 1.0
	var t100 := -1.0
	var t := 0
	var vtop := 0.0
	while t < 60 * 40:
		await physics_frame
		t += 1
		var kph: float = v.linear_velocity.length() * 3.6
		vtop = maxf(vtop, kph)
		if t100 < 0.0 and kph >= 100.0:
			t100 = t / 60.0
	var want: float = v.engine.top_speed_kph
	out += " 0-100=%.1fs vmax=%.0f/%.0f" % [t100, vtop, want]
	if vtop < want * 0.93 or vtop > want * 1.04 or t100 < 0:
		bad += 1; out += "!"
	# B: frenagem de ~100 km/h
	v.in_throttle = 0.0
	v.in_brake = 1.0
	var d0: Vector3 = v.global_position
	t = 0
	while t < 60 * 20 and v.linear_velocity.length() > 0.8:
		await physics_frame
		t += 1
	var dist: float = v.global_position.distance_to(d0)
	out += "  freio(%.0f→0)=%.0fm/%.1fs" % [vtop, dist, t / 60.0]
	# C: curva em regime a 60 km/h com esterçamento total
	w.queue_free()
	await physics_frame
	w = _world()
	v = _spawn(w, id)
	v.in_throttle = 0.0
	v.linear_velocity = -v.global_transform.basis.z * 16.7
	v.in_steer = 1.0
	await _steps(60)
	v.in_throttle = 0.5
	var yaw_rate_sum := 0.0
	var ay_max := 0.0
	var tilt_max := 0.0
	for i in 240:
		await physics_frame
		v.in_throttle = 0.35 if v.linear_velocity.length() < 16.7 else 0.0
		var sp: float = v.linear_velocity.length()
		var yr: float = absf(v.angular_velocity.y)
		ay_max = maxf(ay_max, sp * yr / 9.81)
		tilt_max = maxf(tilt_max, 1.0 - v.global_transform.basis.y.y)
	out += "  skidpad ay=%.2fg tilt=%.2f" % [ay_max, tilt_max]
	if tilt_max > 0.35 or ay_max < 0.25:
		bad += 1; out += "!"
	# D: nitro / jump
	w.queue_free()
	await physics_frame
	w = _world()
	v = _spawn(w, id)
	v.in_throttle = 1.0
	await _steps(60 * 8)
	var v0: float = v.linear_velocity.length() * 3.6
	v.in_propulsion = true
	await physics_frame
	v.in_propulsion = false
	var peak := v0
	var ymax := 0.0
	for i in 150:
		await physics_frame
		peak = maxf(peak, v.linear_velocity.length() * 3.6)
		ymax = maxf(ymax, v.global_position.y)
	out += "  %s: %.0f→%.0f km/h  ymax=%.1fm" % [v.aero.kind, v0, peak, ymax]
	if v.aero.kind == "nitro" and peak < v0 + 8.0:
		bad += 1; out += "!"
	if v.aero.kind == "jump" and ymax < 1.5:
		bad += 1; out += "!"
	w.queue_free()
	await physics_frame
	print(out)
	return bad
