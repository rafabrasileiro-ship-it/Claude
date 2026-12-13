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
var pilots: Array[DronePilot] = []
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
	build()

func build() -> void:
	var planet := VehicleDatabase.planet(planet_id)
	_build_environment()
	var def := ChemVI.definition()
	track = TrackSplineBuilder.build(def)
	detector = SurfaceDetector.new(track, float(planet.get("grip", 1.0)))
	_build_track_nodes()
	# jogador
	player = VehicleController.new()
	player.name = "Player"
	add_child(player)
	player.setup(VehicleDatabase.vehicle(vehicle_id), planet, 0, detector)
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
		loadout = VehicleDatabase.vehicle(vehicle_id)["loadout"]
	player.equip(combat, loadout)
	_spawn_drones(planet)
	camera = IsoCamera.new()
	camera.name = "IsoCamera"
	add_child(camera)
	camera.target = player
	camera.snap()
	EventBus.lap_completed.connect(_on_lap)
	EventBus.race_finished.connect(_on_finished)
	if not headless_ui:
		_build_ui()

const DRONE_CHASSIS := ["marauder", "frostbite", "swamp_rat", "vulcan_interceptor"]
const DRONE_SPEED := [0.84, 0.78, 0.72, 0.8]

func _spawn_drones(planet: Dictionary) -> void:
	for k in range(1, drone_count + 1):
		var d := VehicleController.new()
		d.name = "Drone%d" % k
		add_child(d)
		var cid: String = DRONE_CHASSIS[(k - 1) % DRONE_CHASSIS.size()]
		d.setup(VehicleDatabase.vehicle(cid), planet, k, detector)
		d.global_transform = director.grid_transform(k)
		var e := director.add_vehicle(d, k)
		d.vehicle_id = k
		d.equip(combat, VehicleDatabase.vehicle(cid)["loadout"])
		combat.register(d)
		drones.append(d)
		pilots.append(DronePilot.new(d, e, track, float(DRONE_SPEED[(k - 1) % DRONE_SPEED.size()])))

func _build_environment() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.09, 0.14, 0.1)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.55, 0.65, 0.55)
	env.ambient_light_energy = 0.7
	env.fog_enabled = true
	env.fog_light_color = Color(0.32, 0.5, 0.3)
	env.fog_density = 0.0022
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, 35, 0)
	sun.light_energy = 1.15
	sun.light_color = Color(1.0, 0.95, 0.85)
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL if false else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 120.0
	add_child(sun)

func _build_track_nodes() -> void:
	var road_mat := StandardMaterial3D.new()
	road_mat.albedo_color = Color(0.33, 0.34, 0.37)
	road_mat.roughness = 0.85
	var wall_mat := StandardMaterial3D.new()
	wall_mat.albedo_color = Color(0.5, 0.28, 0.16)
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
	gm.albedo_color = Color(0.17, 0.2, 0.14)
	gm.roughness = 1.0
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
		if String(z["type"]) == "acid":
			var mid := int(((float(z["t0"]) + float(z["t1"])) * 0.5) * track.count)
			var len_m := (float(z["t1"]) - float(z["t0"])) * track.length
			var wid := float(z["lat1"]) - float(z["lat0"])
			var pd := MeshInstance3D.new()
			var pb := BoxMesh.new()
			pb.size = Vector3(wid, 0.03, len_m)
			pd.mesh = pb
			var am := StandardMaterial3D.new()
			am.albedo_color = Color(0.3, 0.9, 0.2, 0.9)
			am.emission_enabled = true
			am.emission = Color(0.2, 0.8, 0.1)
			am.emission_energy_multiplier = 0.8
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
	GameManager.start_race(vehicle_id, planet_id, laps, loadout)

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
	results = ResultsOverlay.new()
	results.setup(self, res)
	results.process_mode = Node.PROCESS_MODE_ALWAYS
	overlay_layer.add_child(results)
	controls.visible = false
	hud.visible = false
	InputRouter.clear_touch()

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
