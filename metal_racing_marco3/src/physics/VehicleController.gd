class_name VehicleController extends RigidBody3D
## Orquestrador dos 7 módulos veiculares. Roda em tick fixo de 60 Hz (_physics_process) e aplica as forças
## de suspensão, pneus, motor, freios, aerodinâmica e propulsão ao corpo rígido.

var vdata: Dictionary = {}
var planet: Dictionary = {}
var slot := 0
var vehicle_id := 0

var chassis := ChassisModule.new()
var engine := EngineModule.new()
var transmission := TransmissionModule.new()
var suspension := SuspensionModule.new()
var tire := TireModule.new()
var brake_drift := BrakeDriftModule.new()
var aero := AeroPropulsionModule.new()

var surface_detector: SurfaceDetector = null
var model: VehicleModel = null

# entradas (escritas pelo dono do veículo a cada tick)
var in_steer := 0.0
var in_throttle := 0.0
var in_brake := 0.0
var in_propulsion := false
var locked := true                 # contagem regressiva: parado no grid

# estado exposto ao HUD e aos testes
var speed_ms := 0.0                # com sinal, ao longo da frente do carro
var rpm := 900.0
var steer_angle := 0.0
var invuln := 0.0
var airborne_time := 0.0
var current_surface := Constants.Surface.ASPHALT
var wheel_spin := 0.0

# combate (Marco 2)
var in_fire: Array = [false, false, false]    # primária, pesada, traseira
var weapons: WeaponSystem = null
var dead := false
var dead_t := 0.0
var revive_ready := false
var emp_t := 0.0
var burn_t := 0.0
var burn_dps := 0.0
var burn_src := -1
var oil_t := 0.0
var last_attacker := -1

var _wheel_surface_hint: Array[int] = []
var _gravity := Constants.BASE_GRAVITY
var _reverse_timer := 0.0
var _teleport_pending := false
var _teleport_xf := Transform3D.IDENTITY

func setup(vehicle: Dictionary, planet_data: Dictionary, slot_idx: int, detector: SurfaceDetector) -> void:
	vdata = vehicle
	planet = planet_data
	slot = slot_idx
	surface_detector = detector
	chassis.setup(vehicle)
	engine.setup(vehicle["engine"], planet)
	transmission.setup(vehicle["transmission"])
	suspension.setup(vehicle)
	tire.setup(vehicle["tire"])
	brake_drift.setup(vehicle["brake"])
	aero.setup(vehicle["aero"])
	mass = chassis.mass_kg
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = chassis.center_of_mass
	gravity_scale = float(planet.get("gravity", 1.0))
	_gravity = Constants.BASE_GRAVITY * gravity_scale
	linear_damp = 0.0
	angular_damp = 0.6
	continuous_cd = true
	can_sleep = false
	collision_layer = Constants.LAYER_VEHICLE
	collision_mask = Constants.LAYER_WORLD | Constants.LAYER_VEHICLE
	var b: Dictionary = vehicle["body"]
	var cs := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(float(b["width"]), float(b["height"]) * 0.9, float(b["length"]))
	cs.shape = box
	cs.position = Vector3(0, 0.38, 0)
	add_child(cs)
	_wheel_surface_hint.resize(suspension.wheel_count())
	_wheel_surface_hint.fill(-1)
	if DisplayServer.get_name() != "headless":      # testes headless não precisam do visual
		model = VehicleModel.new()
		add_child(model)
		model.build(vehicle, Constants.PLAYER_COLORS[slot % 4], suspension)

## Equipa os 3 slots táticos (loadout = {primary, heavy, rear}).
func equip(combat, loadout: Dictionary, extras: Dictionary = {}) -> void:
	weapons = WeaponSystem.new()
	weapons.name = "Weapons"
	add_child(weapons)
	weapons.setup(self, combat, loadout, (1.0 + float(planet.get("heat_penalty", 0.0))) * float(extras.get("heat_mult", 1.0)), int(extras.get("ammo_bonus", 0)))

## Destruição: explode, some da pista e reaparece em 2 s (o RaceDirector faz o respawn).
func die() -> void:
	if dead:
		return
	dead = true
	dead_t = Constants.RESPAWN_DELAY
	if OS.has_environment("AIDBG"): print("DIE v=%d t=%d paused=%s" % [vehicle_id, Engine.get_physics_frames(), get_tree().paused])
	revive_ready = false
	emp_t = 0.0; burn_t = 0.0; oil_t = 0.0
	in_fire = [false, false, false]
	freeze = true
	collision_layer = 0
	collision_mask = 0
	if model != null:
		model.visible = false

func _revive() -> void:
	if OS.has_environment("AIDBG"): print("REVIVE v=%d t=%d" % [vehicle_id, Engine.get_physics_frames()])
	dead = false
	freeze = false
	chassis.restore()
	invuln = Constants.RESPAWN_INVULN
	collision_layer = Constants.LAYER_VEHICLE
	collision_mask = Constants.LAYER_WORLD | Constants.LAYER_VEHICLE
	revive_ready = true

## Teletransporta o veículo (respawn) com invulnerabilidade e câmbio zerado.
func teleport(xf: Transform3D) -> void:
	_teleport_xf = xf
	_teleport_pending = true

func _apply_teleport() -> void:
	_teleport_pending = false
	var rid := get_rid()
	PhysicsServer3D.body_set_state(rid, PhysicsServer3D.BODY_STATE_TRANSFORM, _teleport_xf)
	PhysicsServer3D.body_set_state(rid, PhysicsServer3D.BODY_STATE_LINEAR_VELOCITY, Vector3.ZERO)
	PhysicsServer3D.body_set_state(rid, PhysicsServer3D.BODY_STATE_ANGULAR_VELOCITY, Vector3.ZERO)
	global_transform = _teleport_xf
	invuln = Constants.RESPAWN_INVULN
	emp_t = 0.0; burn_t = 0.0; oil_t = 0.0
	if weapons != null:
		weapons.heat = 0.0
		weapons.overheat_t = 0.0
	transmission.reset()
	brake_drift.reset()
	chassis.restore()
	steer_angle = 0.0

func hud_speed_kph() -> float:
	return linear_velocity.length() * 3.6

func _physics_process(delta: float) -> void:
	if dead:
		dead_t -= delta
		if dead_t <= 0.0:
			_revive()
		return
	if _teleport_pending:
		_apply_teleport()
		return
	invuln = maxf(0.0, invuln - delta)
	emp_t = maxf(0.0, emp_t - delta)
	burn_t = maxf(0.0, burn_t - delta)
	oil_t = maxf(0.0, oil_t - delta)
	aero.update(delta)
	var space := get_world_3d().direct_space_state
	var xf := global_transform
	var up := xf.basis.y
	var fwd := -xf.basis.z
	var vel := linear_velocity
	speed_ms = vel.dot(fwd)
	var n_wheels := suspension.wheel_count()
	var wheel_mass := mass / n_wheels

	suspension.update(self, space)
	var com := to_global(center_of_mass)

	# --- entradas efetivas
	var thr := 0.0 if locked else in_throttle
	var brk := 1.0 if locked else in_brake
	var reverse_drive := false
	if not locked and brk > 0.1 and speed_ms < 1.2:
		_reverse_timer += delta
		if _reverse_timer > 0.25:
			reverse_drive = true       # parado e freando → ré
	else:
		_reverse_timer = 0.0
	if reverse_drive:
		transmission.reverse = true
	elif transmission.reverse and (speed_ms > -0.5 and thr > 0.1 or brk < 0.05):
		transmission.reverse = false
		transmission.gear = 1

	# --- direção: ângulo máximo cai com a velocidade
	var sp_abs := absf(speed_ms)
	var max_angle := lerpf(0.55, 0.11, smoothstep(4.0, 46.0, sp_abs))
	max_angle *= lerpf(1.0, 1.25, brake_drift.drift)
	var target := -in_steer * max_angle
	steer_angle = move_toward(steer_angle, target, 5.5 * delta)

	brake_drift.update(delta, in_steer, brk if not reverse_drive else 0.0, sp_abs)

	# --- rotação média das rodas motrizes
	var rpm_sum := 0.0
	var rpm_cnt := 0
	for i in n_wheels:
		if suspension.hit[i] and suspension.is_driven[i]:
			var pv := vel + angular_velocity.cross(suspension.point[i] - com)
			var f_w := fwd.slide(suspension.normal[i]).normalized()
			rpm_sum += absf(pv.dot(f_w)) / suspension.wheel_radius * 60.0 / TAU
			rpm_cnt += 1
	var wheel_rpm := rpm_sum / maxi(rpm_cnt, 1)
	wheel_spin += speed_ms / suspension.wheel_radius * delta
	var load := clampf(-fwd.y * 4.0, 0.0, 1.0)                    # subida
	if current_surface == Constants.Surface.MUD:
		load = 1.0
	transmission.update(delta, wheel_rpm, thr, load)
	var ratio := transmission.total_ratio()
	rpm = clampf(maxf(wheel_rpm * ratio, engine.idle_rpm + thr * 1200.0), engine.idle_rpm, engine.max_rpm)

	# --- força motriz total nas rodas
	var top_ms := engine.top_speed_ms() * (1.0 + aero.speed_bonus())
	if emp_t > 0.0:
		top_ms *= 0.6
		if vel.length() > top_ms:
			apply_central_force(-vel.normalized() * mass * 9.0)
	var drive_total := 0.0
	if reverse_drive or transmission.reverse:
		drive_total = -engine.sample_torque(rpm) * 0.6 * ratio / suspension.wheel_radius * 0.9 * brk
		if speed_ms < -9.0:
			drive_total = 0.0
	else:
		drive_total = engine.sample_torque(rpm) * thr * transmission.torque_cut() * ratio / suspension.wheel_radius * 0.9
		drive_total *= engine.governor(speed_ms, top_ms)
	var driven_count := 0
	for i in n_wheels:
		if suspension.is_driven[i]:
			driven_count += 1

	# --- propulsão (nitro / jump)
	if in_propulsion and not locked and emp_t <= 0.0:
		var used := aero.try_use()
		if used == "jump":
			apply_central_impulse(Vector3.UP * aero.jump_impulse)
			EventBus.propulsion_used.emit(vehicle_id, "jump")
		elif used == "nitro":
			EventBus.propulsion_used.emit(vehicle_id, "nitro")
	if aero.nitro_active() and emp_t <= 0.0:
		apply_central_force(fwd * aero.nitro_impulse)

	# --- forças por roda
	var brake_total := brake_drift.brake_force * (brk if not reverse_drive else 0.0)
	var lat_hold := 0.03 if oil_t > 0.0 else 1.0
	for i in n_wheels:
		if not suspension.hit[i]:
			continue
		var contact := suspension.point[i]
		var n := suspension.normal[i]
		var wf := fwd
		if suspension.is_front[i]:
			wf = fwd.rotated(up, steer_angle)
		wf = wf.slide(n).normalized()
		var wr := wf.cross(n).normalized()
		var pvel := vel + angular_velocity.cross(contact - com)
		var surf := surface_detector.get_surface_at(contact, _wheel_surface_hint[i]) if surface_detector != null else {"surface": 0, "grip": 1.0, "idx": -1}
		_wheel_surface_hint[i] = surf["idx"]
		if i == 0:
			current_surface = surf["surface"]
		var grip: float = tire.surface_multiplier(int(surf["surface"]), float(surf["grip"]))
		var lat_scale := brake_drift.front_lateral_scale() if suspension.is_front[i] else brake_drift.rear_lateral_scale()
		var df := drive_total / maxi(driven_count, 1) if suspension.is_driven[i] else 0.0
		var f := tire.compute(wf, wr, pvel, suspension.load_n[i], df, brake_total / n_wheels, grip, lat_scale * lat_hold, wheel_mass, delta)
		apply_force(f + suspension.forces[i], contact - global_position)

	# --- aerodinâmica
	apply_central_force(aero.air_forces(vel, up, mass, _gravity))

	# --- estabilização arcade: alinha à normal do solo e amortece a guinada
	if suspension.grounded_count >= 2:
		var tq := up.cross(suspension.ground_normal) * mass * 5.0
		apply_torque(tq - angular_velocity.project(fwd) * mass * 0.35)
		airborne_time = 0.0
	else:
		airborne_time += delta
		apply_torque(-angular_velocity * mass * 0.25)
	if oil_t <= 0.0:
		apply_torque(-up * angular_velocity.dot(up) * mass * 0.5)

	if model != null:
		model.update_visual(suspension, steer_angle, wheel_spin, aero.nitro_active(), invuln)
