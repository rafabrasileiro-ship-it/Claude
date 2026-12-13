class_name HazardManager extends Node3D
## Perigos ambientais por planeta: ácido (dano contínuo), jatos térmicos (Drakonis/Inferno), vento lateral (Nho), esporos
## explosivos (Bogmire), tempestade de areia (New Mojave), relâmpagos EMP (Inferno Prime) e dano fora da pista (lava).

var track: TrackData
var combat: CombatManager
var director: RaceDirector
var planet: Dictionary = {}
var time := 0.0
var storm := 0.0                       # 0..1 (visibilidade reduzida)
var visuals := true
var jets: Array = []                   # {pos, period, phase, node, hit}
var spores: Array = []                 # {pos, node, respawn}
var winds: Array = []
var _acid_dps := 0.0
var _offtrack_dps := 0.0
var _sandstorm: Dictionary = {}
var _lightning: Dictionary = {}
var _next_bolt := 7.0
var _bolt_target: VehicleController = null
var _bolt_t := 0.0
var _wind_toast := 0.0
var jet_events := 0
var spore_events := 0
var bolt_events := 0

const SPORE_DEF := {"id": "spore", "damage": 30.0, "splash": 5.0, "knockback": 4500.0, "lift": 3500.0, "color": "#7dff9a"}

func setup(t: TrackData, c: CombatManager, d: RaceDirector, planet_data: Dictionary) -> void:
	track = t
	combat = c
	director = d
	planet = planet_data
	visuals = DisplayServer.get_name() != "headless"
	_offtrack_dps = float(planet.get("theme", {}).get("offtrack_dps", 0.0))
	for h in track.hazards:
		match String(h["type"]):
			"acid_dps": _acid_dps = float(h["dps"])
			"jet": _add_jet(h)
			"wind": winds.append(h)
			"spore": _add_spore(h)
			"sandstorm": _sandstorm = h
			"lightning": _lightning = h
	_next_bolt = float(_lightning.get("interval_min", 7.0))

func _spot(h: Dictionary) -> Vector3:
	var i := track.index_at(float(h["t"]))
	return track.points[i] + track.rights[i] * float(h.get("lat", 0.0))

func _node(radius: float, height: float, col: Color, energy := 1.5) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = radius; cm.bottom_radius = radius; cm.height = height
	cm.radial_segments = 14
	mi.mesh = cm
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = energy
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi

func _add_jet(h: Dictionary) -> void:
	var pos := _spot(h)
	var node: MeshInstance3D = null
	if visuals:
		node = _node(3.6, 0.06, Color(1.0, 0.45, 0.1, 0.35))
		add_child(node)
		node.global_position = pos + Vector3(0, 0.1, 0)
	jets.append({"pos": pos, "period": float(h["period"]), "phase": float(h["phase"]), "node": node, "hit": {}, "active": false})

func _add_spore(h: Dictionary) -> void:
	var pos := _spot(h)
	var node: MeshInstance3D = null
	if visuals:
		node = _node(0.9, 1.8, Color(0.4, 1.0, 0.6, 0.8), 2.0)
		add_child(node)
		node.global_position = pos + Vector3(0, 0.9, 0)
	spores.append({"pos": pos, "node": node, "respawn": 0.0})

func is_jet_active(j: Dictionary) -> bool:
	return fposmod(time + float(j["phase"]), float(j["period"])) > float(j["period"]) - 1.2

func _physics_process(dt: float) -> void:
	if track == null:
		return
	time += dt
	# jatos térmicos
	for j in jets:
		var active := is_jet_active(j)
		var warn := fposmod(time + float(j["phase"]), float(j["period"])) > float(j["period"]) - 2.0
		if visuals and j["node"] != null:
			var mat := (j["node"] as MeshInstance3D).material_override as StandardMaterial3D
			var cm := (j["node"] as MeshInstance3D).mesh as CylinderMesh
			cm.height = 7.0 if active else 0.06
			(j["node"] as MeshInstance3D).position.y = (j["pos"].y + 3.5) if active else (j["pos"].y + 0.1)
			mat.albedo_color = Color(1.0, 0.5, 0.12, 0.75 if active else (0.55 if warn else 0.25))
		if active and not j["active"]:
			j["hit"] = {}
			jet_events += 1
		j["active"] = active
		if active:
			for v in combat.vehicles:
				if v.dead or j["hit"].has(v.vehicle_id):
					continue
				var p := v.global_position
				if Vector2(p.x - j["pos"].x, p.z - j["pos"].z).length() < 4.0 and absf(p.y - float(j["pos"].y)) < 3.0:
					j["hit"][v.vehicle_id] = true
					combat.resolver.apply(v, 22.0, -1, "jet", Vector3.UP * 7000.0)
					if v.vehicle_id == 0:
						EventBus.toast.emit("JATO TÉRMICO!", Color(1.0, 0.5, 0.15))
	# vento lateral
	var in_wind := false
	for w in winds:
		for e in director.entries:
			var v := e.vehicle
			if v.dead or v.suspension.grounded_count == 0:
				continue
			var f := fposmod(float(e.idx) / track.count, 1.0)
			if f >= float(w["t0"]) and f <= float(w["t1"]):
				var dirn := sin(time * 0.9 + float(w["phase"]))
				v.apply_central_force(track.rights[e.idx] * dirn * float(w["accel"]) * v.mass)
				if v.vehicle_id == 0:
					in_wind = true
	_wind_toast = maxf(0.0, _wind_toast - dt)
	if in_wind and _wind_toast <= 0.0:
		_wind_toast = 6.0
		EventBus.toast.emit("VENTO LATERAL", Color(0.7, 0.9, 1.0))
	# esporos explosivos
	for s in spores:
		if float(s["respawn"]) > 0.0:
			s["respawn"] = float(s["respawn"]) - dt
			if float(s["respawn"]) <= 0.0 and s["node"] != null:
				(s["node"] as MeshInstance3D).visible = true
			continue
		for v in combat.vehicles:
			if not v.dead and v.global_position.distance_to(s["pos"] + Vector3(0, 0.9, 0)) < 3.0:
				combat.explode(s["pos"] + Vector3(0, 0.9, 0), SPORE_DEF, null)
				s["respawn"] = 10.0
				spore_events += 1
				if s["node"] != null:
					(s["node"] as MeshInstance3D).visible = false
				break
	# ácido e lava
	for e in director.entries:
		var v := e.vehicle
		if v.dead:
			continue
		if _acid_dps > 0.0 and v.current_surface == Constants.Surface.ACID and v.suspension.grounded_count > 0:
			combat.resolver.apply(v, _acid_dps * dt, -1, "acid")
		if _offtrack_dps > 0.0:
			var pr := track.project(v.global_position, e.idx, 24)
			if absf(float(pr["lateral"])) > track.half_width + 0.8 and v.global_position.y < track.points[int(pr["idx"])].y + 1.5:
				combat.resolver.apply(v, _offtrack_dps * dt, -1, "lava")
	# tempestade de areia
	if not _sandstorm.is_empty():
		var ph := fposmod(time, float(_sandstorm["period"]))
		var dur := float(_sandstorm["duration"])
		var target := 0.0
		if ph > float(_sandstorm["period"]) - dur:
			var k := (ph - (float(_sandstorm["period"]) - dur)) / dur
			target = sin(k * PI)
		storm = move_toward(storm, target, dt * 0.6)
	# relâmpagos EMP
	if not _lightning.is_empty():
		if _bolt_target == null:
			_next_bolt -= dt
			if _next_bolt <= 0.0:
				var alive: Array = []
				for v in combat.vehicles:
					if not v.dead:
						alive.append(v)
				if not alive.is_empty():
					_bolt_target = alive[randi() % alive.size()]
					_bolt_t = 1.0
					if _bolt_target.vehicle_id == 0:
						EventBus.toast.emit("TEMPESTADE ELÉTRICA!", Color(0.7, 0.8, 1.0))
				_next_bolt = randf_range(float(_lightning["interval_min"]), float(_lightning["interval_max"]))
		else:
			_bolt_t -= dt
			if _bolt_target.dead:
				_bolt_target = null
			else:
				combat.fx.spawn("sphere", _bolt_target.global_position + Vector3(0, 0.15, 0), Vector3.ZERO, Color(0.7, 0.8, 1.0, 0.5), 5.0, 1.0, 0.1)
				if _bolt_t <= 0.0:
					_strike(_bolt_target)
					_bolt_target = null

func _strike(v: VehicleController) -> void:
	bolt_events += 1
	combat.fx.spawn("sphere", v.global_position + Vector3(0, 10, 0), Vector3.ZERO, Color(0.85, 0.9, 1.0, 0.9), 0.8, 1.2, 0.25)
	combat.fx.spawn("sphere", v.global_position + Vector3(0, 0.5, 0), Vector3.ZERO, Color(0.8, 0.9, 1.0, 0.8), 1.0, 6.0, 0.3)
	if combat.resolver.apply(v, 12.0, -1, "lightning"):
		v.emp_t = 2.0
		if v.vehicle_id == 0:
			EventBus.camera_shake.emit(0.5, 300)
			EventBus.toast.emit("EMP! sistemas offline", Color(0.5, 0.65, 1.0))
