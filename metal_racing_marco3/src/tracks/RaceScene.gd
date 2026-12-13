class_name RaceScene extends Node3D
## Cena da corrida: ambiente de Chem VI, pista (malha + colisores), veículo do jogador, diretor de corrida,
## câmera isométrica, HUD, controles touch, pausa e resultados.

var vehicle_id := "dirt_devil"
var planet_id := "chem_vi"
var laps := 4

var track: TrackData
var detector: SurfaceDetector
var director: RaceDirector
var player: VehicleController
var camera: IsoCamera
var hud: RaceHUD
var controls: TouchControls
var pause_menu: Control
var overlay_layer: CanvasLayer
var results: Control
var combat: CombatManager
var loadout: Dictionary = {}
var drone_count := 3
var drones: Array[VehicleController] = []
var pilots: Array[AIController] = []
var reverse := false
var difficulty := 0.85
var rival_ids: Array = []
var campaign: Dictionary = {}          # {planet_id, division, index, final, title} quando for corrida de campanha
var hazards: HazardManager
var theme: Dictionary = {}
var env: Environment
var base_fog := 0.0022
var reward: Dictionary = {}
var upgrade_levels: Dictionary = {}
var paused := false
var driver: Callable = Callable()     # opcional: () -> Dictionary (mesma forma de InputRouter.sample); usado em testes/demo
var headless_ui := false
var auto_build := true               # testes desligam para configurar antes de construir              # testes: não cria HUD/controles

func _ready() -> void:
	if not auto_build:
		return
	var p: Dictionary = GameManager.params
	vehicle_id = String(p.get("vehicle_id", SaveManager.get_value("vehicle_id")))
	planet_id = String(p.get("planet_id", SaveManager.get_value("planet_id")))
	laps = int(p.get("laps", SaveManager.get_value("laps")))
	loadout = p.get("loadout", {})
	drone_count = int(p.get("drones", 3))
	reverse = bool(p.get("reverse", false))
	difficulty = float(p.get("difficulty", 0.85))
	rival_ids = p.get("rivals", [])
	campaign = p.get("campaign", {})
	build()

func build() -> void:
	var planet := VehicleDatabase.planet(planet_id)
	theme = planet["theme"]
	_build_environment()
	var def := PlanetTracks.definition(planet_id, reverse)
	track = TrackSplineBuilder.build(def)
	detector = SurfaceDetector.new(track, float(planet.get("grip", 1.0)))
	_build_track_nodes()
	# jogador
	player = VehicleController.new()
	player.name = "Player"
	add_child(player)
	if upgrade_levels.is_empty():
		upgrade_levels = GarageSystem.levels(vehicle_id) if GarageSystem.owned().has(vehicle_id) else {}
	player.setup(GarageSystem.apply_upgrades(VehicleDatabase.vehicle(vehicle_id), upgrade_levels), planet, 0, detector)
	director = RaceDirector.new()
	director.name = "RaceDirector"
	add_child(director)
	director.setup(track, laps)
	player.global_transform = director.grid_transform(0)
	director.add_vehicle(player, 0)
	player.vehicle_id = 0
	combat = CombatManager.new()
	combat.name = "Combat"
	add_child(combat)
	combat.setup(track, planet)
	combat.register(player)
	if loadout.is_empty():
		loadout = GarageSystem.loadout(vehicle_id) if GarageSystem.owned().has(vehicle_id) else VehicleDatabase.vehicle(vehicle_id)["loadout"]
	player.equip(combat, loadout, GarageSystem.weapon_extras(upgrade_levels))
	_spawn_drones(planet)
	hazards = HazardManager.new()
	hazards.name = "Hazards"
	add_child(hazards)
	hazards.setup(track, combat, director, planet)
	camera = IsoCamera.new()
	camera.name = "IsoCamera"
	add_child(camera)
	camera.target = player
	camera.snap()
	EventBus.lap_completed.connect(_on_lap)
	EventBus.race_finished.connect(_on_finished)
	if not headless_ui:
		_build_ui()

func _spawn_drones(planet: Dictionary) -> void:
	var ids: Array = rival_ids if not rival_ids.is_empty() else Campaign.RIVALS.get(planet_id, ["marauder", "frostbite", "swamp_rat"])
	for k in range(1, drone_count + 1):
		var d := VehicleController.new()
		d.name = "Rival%d" % k
		add_child(d)
		var cid: String = ids[(k - 1) % ids.size()]
		var vd: Dictionary = VehicleDatabase.vehicle(cid)
		# rivais ganham melhorias proporcionais à dificuldade (0..4 níveis extras nos subsistemas)
		var lv := {}
		var extra := clampi(int(round((difficulty - 0.8) * 20.0)), 0, 4)
		for sdef in GarageSystem.subsystems():
			lv[sdef["id"]] = 1 + extra
		d.setup(GarageSystem.apply_upgrades(vd, lv), planet, k, detector)
		d.global_transform = director.grid_transform(k)
		var e := director.add_vehicle(d, k)
		d.vehicle_id = k
		d.equip(combat, vd["loadout"], GarageSystem.weapon_extras(lv))
		combat.register(d)
		drones.append(d)
		var prof := {"skill": clampf(difficulty - 0.025 * (k - 1), 0.6, 0.99), "lane": [-2.0, 2.0, 0.0][(k - 1) % 3], "aggression": clampf((difficulty - 0.7) * 2.2, 0.2, 0.95), "rubber": true, "weapons": true}
		pilots.append(AIController.new(d, e, track, detector, combat, director, prof))

func _build_environment() -> void:
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.html(String(theme["bg"]))
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.html(String(theme["ambient"]))
	env.ambient_light_energy = 0.7
	env.fog_enabled = true
	env.fog_light_color = Color.html(String(theme["fog"]))
	base_fog = float(theme["fog_density"])
	env.fog_density = base_fog
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, 35, 0)
	sun.light_energy = float(theme["sun_energy"])
	sun.light_color = Color.html(String(theme["sun"]))
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 120.0
	add_child(sun)

func _build_track_nodes() -> void:
	var road_mat := StandardMaterial3D.new()
	road_mat.albedo_color = Color.html(String(theme["road"]))
	road_mat.roughness = 0.85
	var wall_mat := StandardMaterial3D.new()
	wall_mat.albedo_color = Color.html(String(theme["wall"]))
	wall_mat.roughness = 0.8
	wall_mat.metallic = 0.4
	var rf := TrackSplineBuilder.road_faces(track)
	var wf := TrackSplineBuilder.wall_faces(track)
	var road := TrackSplineBuilder.collider(rf)
	road.name = "Road"
	var rmi := MeshInstance3D.new()
	rmi.mesh = TrackSplineBuilder.mesh_from_faces(rf, road_mat)
	road.add_child(rmi)
	add_child(road)
	var walls := TrackSplineBuilder.collider(wf)
	walls.name = "Walls"
	var wmi := MeshInstance3D.new()
	wmi.mesh = TrackSplineBuilder.mesh_from_faces(wf, wall_mat)
	walls.add_child(wmi)
	add_child(walls)
	# chão de segurança (sempre abaixo da pista) e visual do terreno
	var ground := StaticBody3D.new()
	ground.name = "Ground"
	ground.collision_layer = Constants.LAYER_WORLD
	var gcs := CollisionShape3D.new()
	var gb := BoxShape3D.new()
	gb.size = Vector3(1200, 2, 1200)
	gcs.shape = gb
	gcs.position = Vector3(0, track.min_y - 1.2, -100)
	ground.add_child(gcs)
	var gmi := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(1200, 1200)
	gmi.mesh = pm
	gmi.position = Vector3(0, track.min_y - 0.21, -100)
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color.html(String(theme["ground"]))
	gm.roughness = 1.0
	if float(theme["offtrack_dps"]) > 0.0:
		gm.emission_enabled = true
		gm.emission = Color.html(String(theme["ground"]))
		gm.emission_energy_multiplier = 0.7
	gmi.material_override = gm
	ground.add_child(gmi)
	add_child(ground)
	_build_markings()

func _build_markings() -> void:
	# linha de largada/chegada
	var i0 := 0
	var line := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(track.half_width * 2.0, 0.06, 1.6)
	line.mesh = bm
	var lm := StandardMaterial3D.new()
	lm.albedo_color = Color(0.95, 0.95, 0.95)
	lm.emission_enabled = true
	lm.emission = Color(0.6, 0.6, 0.6)
	line.material_override = lm
	line.transform = Transform3D(track.heading_basis(i0), track.points[i0] + Vector3(0, 0.05, 0))
	add_child(line)
	# portais dos checkpoints
	for k in range(1, track.checkpoints.size()):
		var i := track.checkpoints[k]
		for side in [-1.0, 1.0]:
			var post := MeshInstance3D.new()
			var cm := CylinderMesh.new()
			cm.top_radius = 0.18; cm.bottom_radius = 0.18; cm.height = 5.0
			post.mesh = cm
			var pmx := StandardMaterial3D.new()
			pmx.albedo_color = Color(1.0, 0.7, 0.1)
			pmx.emission_enabled = true
			pmx.emission = Color(1.0, 0.55, 0.0)
			post.material_override = pmx
			post.position = track.points[i] + track.rights[i] * (track.half_width + 1.0) * side + Vector3(0, 2.5, 0)
			add_child(post)
	# poças de ácido (visual; o atrito vem do SurfaceDetector)
	for z in track.zones:
		if String(z["type"]) in ["acid", "ice", "mud", "sand"]:
			var mid := int(((float(z["t0"]) + float(z["t1"])) * 0.5) * track.count)
			var len_m := (float(z["t1"]) - float(z["t0"])) * track.length
			var wid := float(z["lat1"]) - float(z["lat0"])
			var pd := MeshInstance3D.new()
			var pb := BoxMesh.new()
			pb.size = Vector3(wid, 0.03, len_m)
			pd.mesh = pb
			var am := StandardMaterial3D.new()
			var zc: Color = {"acid": Color(0.3, 0.9, 0.2), "ice": Color(0.75, 0.92, 1.0), "mud": Color(0.3, 0.2, 0.1), "sand": Color(0.9, 0.75, 0.4)}[String(z["type"])]
			am.albedo_color = zc
			am.emission_enabled = String(z["type"]) != "mud"
			am.emission = zc
			am.emission_energy_multiplier = 0.5
			pd.material_override = am
			var center: Vector3 = track.points[mid] + track.rights[mid] * (float(z["lat0"]) + float(z["lat1"])) * 0.5 + Vector3(0, 0.05, 0)
			pd.transform = Transform3D(track.heading_basis(mid), center)
			add_child(pd)

func _build_ui() -> void:
	overlay_layer = CanvasLayer.new()
	overlay_layer.layer = 10
	overlay_layer.process_mode = Node.PROCESS_MODE_ALWAYS
	add_child(overlay_layer)
	hud = RaceHUD.new()
	hud.name = "HUD"
	hud.setup(self)
	add_child(hud)
	controls = TouchControls.new()
	controls.name = "TouchControls"
	controls.setup(self)
	add_child(controls)
	EventBus.pause_requested.connect(toggle_pause)
	process_mode = Node.PROCESS_MODE_PAUSABLE
	hud.process_mode = Node.PROCESS_MODE_ALWAYS
	controls.process_mode = Node.PROCESS_MODE_ALWAYS

func _physics_process(_delta: float) -> void:
	var inp: Dictionary = driver.call() if driver.is_valid() else InputRouter.sample()
	if director.entries[0].finished:
		inp = {"steer": 0.0, "throttle": 0.0, "brake": 0.35, "use_propulsion": false}
	player.in_steer = inp["steer"]
	player.in_throttle = inp["throttle"]
	player.in_brake = inp["brake"]
	player.in_propulsion = inp["use_propulsion"]
	player.in_fire = [bool(inp.get("fire_primary", false)), bool(inp.get("fire_heavy", false)), bool(inp.get("fire_rear", false))]
	if director.entries[0].finished:
		player.in_fire = [false, false, false]
	for i in pilots.size():
		var di: Dictionary = pilots[i].drive()
		var d := drones[i]
		d.in_steer = di["steer"]; d.in_throttle = di["throttle"]; d.in_brake = di["brake"]
		d.in_propulsion = di["use_propulsion"]
		d.in_fire = [di["fire_primary"], di["fire_heavy"], di["fire_rear"]]
	if env != null:
		env.fog_density = base_fog + (hazards.storm * 0.016 if hazards != null else 0.0)

func toggle_pause() -> void:
	if results != null:
		return
	paused = not paused
	get_tree().paused = paused
	if paused:
		_show_pause()
	elif pause_menu != null:
		pause_menu.queue_free()
		pause_menu = null
		controls.visible = true

func _show_pause() -> void:
	pause_menu = PauseMenu.new()
	pause_menu.process_mode = Node.PROCESS_MODE_ALWAYS
	pause_menu.setup(self)
	overlay_layer.add_child(pause_menu)
	controls.visible = false

func restart() -> void:
	get_tree().paused = false
	GameManager.start_race_ex(_params())

func _params() -> Dictionary:
	var p := {"vehicle_id": vehicle_id, "planet_id": planet_id, "laps": laps, "loadout": loadout, "reverse": reverse, "difficulty": difficulty, "rivals": rival_ids, "drones": drone_count}
	if not campaign.is_empty():
		p["campaign"] = campaign
	return p

## Próxima corrida da campanha (ou a mesma divisão recomeçada).
func next_campaign_race() -> void:
	get_tree().paused = false
	var cp := Campaign.race_params(planet_id, String(campaign["division"]), Campaign.done(planet_id, String(campaign["division"])))
	GameManager.start_campaign_race(cp)

func exit_to_menu() -> void:
	get_tree().paused = false
	GameManager.go_menu()

func _on_lap(id: int, lap: int, lap_time: float) -> void:
	if id != 0:
		return
	var rec := SaveManager.record_lap(planet_id, vehicle_id, lap_time)
	var txt := "VOLTA %d  %s" % [lap, hud_time(lap_time)] if hud != null or true else ""
	EventBus.toast.emit(txt + ("  RECORDE!" if rec else ""), Color(1.0, 0.9, 0.3))

func _on_finished(res: Array) -> void:
	if headless_ui:
		return
	_apply_rewards(res)
	results = ResultsOverlay.new()
	results.setup(self, res)
	results.process_mode = Node.PROCESS_MODE_ALWAYS
	overlay_layer.add_child(results)
	controls.visible = false
	hud.visible = false
	InputRouter.clear_touch()

func _apply_rewards(res: Array) -> void:
	var me: Dictionary = {}
	var fastest := true
	for r in res:
		if int(r["id"]) == 0:
			me = r
	for r in res:
		if int(r["id"]) != 0 and float(r["best_lap"]) < float(me["best_lap"]):
			fastest = false
	var tier := float(VehicleDatabase.planet(planet_id)["tier"])
	reward = Rewards.compute(tier, int(me["place"]), fastest, int(combat.resolver.deaths.get(0, 0)))
	GarageSystem.add_credits(int(reward["credits"]))
	reward["kill_credits"] = combat.resolver.credits_earned
	reward["campaign_points"] = 0
	if not campaign.is_empty():
		reward["campaign_points"] = Campaign.record(planet_id, String(campaign["division"]), int(campaign["index"]), int(me["place"]))

static func hud_time(t: float) -> String:
	var m := int(t / 60.0)
	return "%d:%05.2f" % [m, t - m * 60.0]

func exit_tree_cleanup() -> void:
	get_tree().paused = false

func _exit_tree() -> void:
	if get_tree() != null:
		get_tree().paused = false
	for c in EventBus.lap_completed.get_connections():
		if c["callable"].get_object() == self:
			EventBus.lap_completed.disconnect(c["callable"])
	for c in EventBus.race_finished.get_connections():
		if c["callable"].get_object() == self:
			EventBus.race_finished.disconnect(c["callable"])
	for c in EventBus.pause_requested.get_connections():
		if c["callable"].get_object() == self:
			EventBus.pause_requested.disconnect(c["callable"])
