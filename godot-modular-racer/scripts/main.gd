extends Node3D
## Corrida modular: menu, contagem, corrida de 3 voltas contra 3 rivais, resultados.

const LAPS := 3
const AI_COUNT := 3
const GRID_W := 8
const GRID_H := 6
const PRIZES := [30000, 18000, 10000, 5000]
const COLORS := [Color(0.9, 0.2, 0.15), Color(0.2, 0.5, 0.95), Color(0.95, 0.75, 0.15), Color(0.6, 0.3, 0.85)]

var rng := RandomNumberGenerator.new()
var track: TrackBuilder
var race_root: Node3D
var cam: Camera3D
var cars: Array[Car] = []
var player: Car
var finish_order: Array[Car] = []
var pickups: Array = []
var state := "menu"
var t_state := 0.0
var race_time := 0.0
var seed_value := 1
var selected := "equilibrado"
var player_ai := false
var selftest := false
var money := 0
var cam_target := Vector3.ZERO
var menu_center := Vector3.ZERO
var menu_size := 120.0

var ui: CanvasLayer
var lbl_info: Label
var lbl_center: Label
var bar_hp: ProgressBar
var menu_box: VBoxContainer
var results_box: VBoxContainer
var lbl_results: Label
var lbl_money: Label
var btn_cars := {}
var touch: TouchControls

func _ready() -> void:
	_setup_input()
	_setup_world()
	_setup_ui()
	_load_save()
	selftest = "--selftest" in OS.get_cmdline_user_args()
	if "--shot" in OS.get_cmdline_user_args():
		call_deferred("_run_shots")
		return
	if selftest:
		call_deferred("_run_selftest")
		return
	seed_value = randi() % 100000
	_new_track()
	_show_menu()

# ---------------------------------------------------------------- entrada
func _setup_input() -> void:
	var map := {
		"steer_left": [KEY_LEFT, KEY_A],
		"steer_right": [KEY_RIGHT, KEY_D],
		"fire": [KEY_SPACE],
		"mine": [KEY_SHIFT, KEY_CTRL],
		"brake": [KEY_DOWN, KEY_S],
	}
	for action in map:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		for k in map[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = k
			InputMap.action_add_event(action, ev)

# ---------------------------------------------------------------- mundo
func _setup_world() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.55, 0.75, 0.95)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.7, 0.72, 0.8)
	env.ambient_light_energy = 0.7
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-55, -35, 0)
	sun.light_energy = 0.9
	add_child(sun)
	cam = Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 70.0
	cam.near = 1.0
	cam.far = 600.0
	cam.rotation_degrees = Vector3(-50, 45, 0)
	add_child(cam)
	race_root = Node3D.new()
	add_child(race_root)

func _new_track() -> void:
	if track:
		track.queue_free()
	_clear_race()
	rng.seed = seed_value
	var cyc := TrackGen.make_cycle(rng, GRID_W, GRID_H, 10 + rng.randi() % 8)
	var pieces := TrackGen.make_pieces(cyc)
	track = TrackBuilder.new()
	add_child(track)
	track.build(pieces, rng)
	var mn := Vector3(1e9, 0, 1e9)
	var mx := Vector3(-1e9, 0, -1e9)
	for p in track.waypoints:
		mn = Vector3(minf(mn.x, p.x), 0, minf(mn.z, p.z))
		mx = Vector3(maxf(mx.x, p.x), 0, maxf(mx.z, p.z))
	menu_center = (mn + mx) * 0.5
	menu_size = maxf(mx.x - mn.x, mx.z - mn.z) * 1.1 + 40.0
	cam_target = menu_center

func _clear_race() -> void:
	for c in race_root.get_children():
		c.queue_free()
	cars.clear()
	pickups.clear()
	finish_order.clear()
	player = null

# ---------------------------------------------------------------- UI
func _setup_ui() -> void:
	ui = CanvasLayer.new()
	add_child(ui)
	touch = TouchControls.new()
	ui.add_child(touch)
	lbl_info = Label.new()
	lbl_info.position = Vector2(16, 10)
	lbl_info.add_theme_font_size_override("font_size", 22)
	ui.add_child(lbl_info)
	bar_hp = ProgressBar.new()
	bar_hp.position = Vector2(16, 80)
	bar_hp.size = Vector2(220, 18)
	bar_hp.show_percentage = false
	ui.add_child(bar_hp)
	lbl_center = Label.new()
	lbl_center.set_anchors_preset(Control.PRESET_CENTER_TOP)
	lbl_center.position = Vector2(-200, 120)
	lbl_center.size = Vector2(400, 100)
	lbl_center.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl_center.add_theme_font_size_override("font_size", 64)
	ui.add_child(lbl_center)
	menu_box = VBoxContainer.new()
	menu_box.set_anchors_preset(Control.PRESET_CENTER)
	menu_box.position = Vector2(-170, -170)
	menu_box.custom_minimum_size = Vector2(340, 0)
	menu_box.add_theme_constant_override("separation", 10)
	ui.add_child(menu_box)
	var title := Label.new()
	title.text = "MODULAR RACER"
	title.add_theme_font_size_override("font_size", 36)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	menu_box.add_child(title)
	lbl_money = Label.new()
	lbl_money.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	menu_box.add_child(lbl_money)
	for k in Car.PRESETS:
		var b := Button.new()
		b.text = Car.PRESETS[k]["label"]
		b.toggle_mode = true
		b.custom_minimum_size = Vector2(0, 46)
		b.pressed.connect(_on_pick_car.bind(k))
		menu_box.add_child(b)
		btn_cars[k] = b
	var bnew := Button.new()
	bnew.text = "Sortear outra pista"
	bnew.custom_minimum_size = Vector2(0, 46)
	bnew.pressed.connect(_on_new_track)
	menu_box.add_child(bnew)
	var bgo := Button.new()
	bgo.text = "CORRER"
	bgo.custom_minimum_size = Vector2(0, 56)
	bgo.pressed.connect(_start_race)
	menu_box.add_child(bgo)
	results_box = VBoxContainer.new()
	results_box.set_anchors_preset(Control.PRESET_CENTER)
	results_box.position = Vector2(-220, -160)
	results_box.custom_minimum_size = Vector2(440, 0)
	ui.add_child(results_box)
	lbl_results = Label.new()
	lbl_results.add_theme_font_size_override("font_size", 24)
	results_box.add_child(lbl_results)
	var bmenu := Button.new()
	bmenu.text = "Voltar ao menu"
	bmenu.custom_minimum_size = Vector2(0, 56)
	bmenu.pressed.connect(_show_menu)
	results_box.add_child(bmenu)
	results_box.visible = false
	menu_box.visible = false

func _show_menu() -> void:
	state = "menu"
	_clear_race()
	menu_box.visible = true
	results_box.visible = false
	lbl_info.text = ""
	lbl_center.text = ""
	bar_hp.visible = false
	touch.visible = false
	lbl_money.text = "Dinheiro: $%d   Pista #%d" % [money, seed_value]
	for k in btn_cars:
		btn_cars[k].button_pressed = (k == selected)

func _on_pick_car(k: String) -> void:
	selected = k
	for kk in btn_cars:
		btn_cars[kk].button_pressed = (kk == selected)

func _on_new_track() -> void:
	seed_value = randi() % 100000
	_new_track()
	_show_menu()

# ---------------------------------------------------------------- corrida
func _tangent_yaw(i: int) -> float:
	var t := track.tangents[i]
	return atan2(-t.x, -t.z)

func _start_race() -> void:
	_clear_race()
	menu_box.visible = false
	results_box.visible = false
	bar_hp.visible = true
	touch.visible = not selftest
	var n := track.waypoints.size()
	var presets := Car.PRESETS.keys()
	var slots := [0, 1, 2, 3]
	slots.shuffle()
	for k in AI_COUNT + 1:
		var c := Car.new()
		var is_p := (k == 0)
		c.setup(selected if is_p else presets[rng.randi() % presets.size()], COLORS[k], "Você" if is_p else "Rival %d" % k)
		c.is_player = is_p
		c.skill = 1.0 if is_p else rng.randf_range(0.88, 0.98)
		c.lane_offset = rng.randf_range(-3.5, 3.5)
		var slot: int = slots[k]
		var row := slot / 2
		var col := slot % 2
		var idx := (n - 2 - row * 2 + n) % n
		var pos := track.waypoints[idx] + track.normal_at(idx) * (3.6 if col == 0 else -3.6)
		race_root.add_child(c)
		c.global_position = pos
		c.yaw = _tangent_yaw(idx)
		c.rotation.y = c.yaw
		c.wp_idx = idx
		c.respawn_xf = Transform3D(Basis(Vector3.UP, c.yaw), track.waypoints[idx])
		cars.append(c)
		if is_p:
			player = c
	_place_pickups()
	race_time = 0.0
	t_state = 0.0
	state = "countdown"

func _place_pickups() -> void:
	var n := track.waypoints.size()
	var types := ["ammo", "medpack", "money"]
	var cols := {"ammo": Color(0.3, 0.8, 1.0), "medpack": Color(0.3, 1.0, 0.4), "money": Color(1.0, 0.85, 0.2)}
	for i in range(14, n - 6, 20):
		var t: String = types[rng.randi() % 3]
		var pos := track.waypoints[i] + track.normal_at(i) * rng.randf_range(-4.5, 4.5)
		var mi := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(1.2, 1.2, 1.2)
		mi.mesh = bm
		var m := StandardMaterial3D.new()
		m.albedo_color = cols[t]
		m.emission_enabled = true
		m.emission = cols[t] * 0.6
		mi.material_override = m
		race_root.add_child(mi)
		mi.global_position = pos + Vector3.UP * 1.0
		pickups.append({"node": mi, "type": t, "t": 0.0})

func _physics_process(delta: float) -> void:
	match state:
		"menu":
			cam_target = cam_target.lerp(menu_center, 3.0 * delta)
			cam.size = lerpf(cam.size, menu_size * 0.7, 3.0 * delta)
			cam.global_position = cam_target + cam.basis * Vector3(0, 0, 150.0)
		"countdown":
			t_state += delta
			for c in cars:
				c.throttle = 0.0
				c.steer = 0.0
			var left := 3.0 - t_state
			lbl_center.text = str(int(ceil(left))) if left > 0.0 else "JÁ!"
			if t_state >= 3.0:
				state = "racing"
				t_state = 0.0
			_camera_follow(delta)
		"racing":
			race_time += delta
			if t_state == 0.0 and race_time > 0.8:
				lbl_center.text = ""
			_update_race(delta)
			_camera_follow(delta)
		"results":
			_camera_follow(delta)

func _camera_follow(delta: float) -> void:
	if player:
		cam_target = cam_target.lerp(player.global_position, 6.0 * delta)
		cam.size = lerpf(cam.size, 62.0, 3.0 * delta)
	var back := cam.basis * Vector3(0, 0, 150.0)
	cam.global_position = cam_target + back

func _update_race(delta: float) -> void:
	var n := track.waypoints.size()
	for c in cars:
		if c.is_player and not player_ai:
			c.steer = Input.get_axis("steer_left", "steer_right")
			c.throttle = -1.0 if Input.is_action_pressed("brake") else 1.0
			c.want_fire = Input.is_action_pressed("fire")
			c.want_mine = Input.is_action_pressed("mine")
		else:
			c.ai_drive(track, cars)
		if c.is_alive():
			_update_progress(c, n)
			c.respawn_xf = Transform3D(Basis(Vector3.UP, _tangent_yaw((c.wp_idx - 1 + n) % n)), track.waypoints[(c.wp_idx - 1 + n) % n])
		if not c.finished and c.crossings >= LAPS + 1:
			c.finished = true
			c.finish_time = race_time
			finish_order.append(c)
			c.place = finish_order.size()
	_update_pickups(delta)
	_update_hud()
	if player.finished and state == "racing":
		t_state += delta
		if t_state > 3.0 or finish_order.size() == cars.size():
			_show_results()

func _update_progress(c: Car, n: int) -> void:
	var best := c.wp_idx
	var bd := 1e18
	for d in range(-4, 16):
		var j := (c.wp_idx + d + n) % n
		var dd := c.global_position.distance_squared_to(track.waypoints[j])
		if dd < bd:
			bd = dd
			best = j
	if c.wp_idx > int(n * 0.75) and best < int(n * 0.25):
		c.crossings += 1
	elif c.wp_idx < int(n * 0.25) and best > int(n * 0.75):
		c.crossings -= 1
	c.wp_idx = best

func _score(c: Car) -> float:
	if c.finished:
		return 1e9 - c.finish_time
	return c.crossings * track.waypoints.size() + c.wp_idx

func _ranking() -> Array:
	var r := cars.duplicate()
	r.sort_custom(func(a, b): return _score(a) > _score(b))
	return r

func _update_pickups(delta: float) -> void:
	for p in pickups:
		var node: MeshInstance3D = p["node"]
		node.rotate_y(2.0 * delta)
		if not node.visible:
			p["t"] += delta
			if p["t"] > 12.0:
				node.visible = true
			continue
		for c in cars:
			if c.is_alive() and not c.finished and c.global_position.distance_to(node.global_position) < 3.2:
				match p["type"]:
					"ammo":
						c.ammo = mini(c.ammo + 14, 40)
						c.mines = mini(c.mines + 1, 5)
					"medpack":
						c.hp = minf(c.hp + 30.0, c.max_hp)
					"money":
						c.money += 2000
				node.visible = false
				p["t"] = 0.0
				break

func _update_hud() -> void:
	var rank := _ranking()
	var pos := rank.find(player) + 1
	var lap := clampi(player.crossings, 1, LAPS)
	lbl_info.text = "Volta %d/%d   Posição %d/%d   %.1fs\nMunição %d   Minas %d   Dinheiro $%d" % [lap, LAPS, pos, cars.size(), race_time, player.ammo, player.mines, player.money]
	bar_hp.max_value = player.max_hp
	bar_hp.value = player.hp

func _show_results() -> void:
	state = "results"
	var rank := _ranking()
	var pl := rank.find(player)
	var prize: int = PRIZES[mini(pl, PRIZES.size() - 1)]
	money += prize + player.money
	_save()
	var s := "RESULTADO\n\n"
	for i in rank.size():
		var c: Car = rank[i]
		s += "%d. %s   %s\n" % [i + 1, c.display_name, ("%.1fs" % c.finish_time) if c.finished else "não terminou"]
	s += "\nPrêmio: $%d + $%d coletados" % [prize, player.money]
	lbl_results.text = s
	results_box.visible = true
	touch.visible = false
	lbl_center.text = ""

# ---------------------------------------------------------------- save
func _load_save() -> void:
	if FileAccess.file_exists("user://save.json"):
		var f := FileAccess.open("user://save.json", FileAccess.READ)
		var d = JSON.parse_string(f.get_as_text())
		if d is Dictionary:
			money = int(d.get("money", 0))

func _save() -> void:
	var f := FileAccess.open("user://save.json", FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({"money": money}))

# ---------------------------------------------------------------- autoteste
func _run_selftest() -> void:
	var fails := 0
	for s in 150:
		rng.seed = s
		var cyc := TrackGen.make_cycle(rng, GRID_W, GRID_H, 14)
		if not TrackGen.validate(cyc):
			fails += 1
			print("CICLO INVALIDO seed ", s)
	print("GEN: 150 pistas verificadas, falhas=", fails)
	seed_value = 7
	_new_track()
	var n := track.waypoints.size()
	var gap := track.waypoints[n - 1].distance_to(track.waypoints[0])
	print("PISTA seed 7: waypoints=", n, " comprimento=", int(track.length), "m  fechamento=", snappedf(gap, 0.1), "m")
	if gap > TrackBuilder.SPACING * 1.5:
		fails += 1
		print("PISTA NAO FECHA")
	player_ai = true
	selected = "equilibrado"
	_start_race()
	var frames := 0
	while state != "results" and frames < 60 * 600:
		await get_tree().physics_frame
		frames += 1
	print("CORRIDA: tempo simulado=", snappedf(race_time, 0.1), "s estado=", state)
	for c in cars:
		print("  ", c.display_name, " (", c.preset, ") terminou=", c.finished, " tempo=", snappedf(c.finish_time, 0.1), " voltas_cruzadas=", c.crossings, " destruido=", c.wrecks, "x pv=", int(c.hp))
	if not player.finished or finish_order.size() < 3:
		fails += 1
		print("CORRIDA NAO TERMINOU COMO ESPERADO")
	print("SELFTEST ", "PASS" if fails == 0 else "FAIL")
	get_tree().quit(0 if fails == 0 else 1)

func _save_shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(name)

## Gera capturas de tela (menu e corrida) para conferir o visual. Uso: -- --shot <pasta>
func _run_shots() -> void:
	var args := OS.get_cmdline_user_args()
	var dir: String = args[args.find("--shot") + 1]
	touch.visible = true
	seed_value = 7
	_new_track()
	_show_menu()
	for i in 20:
		await get_tree().physics_frame
	await _save_shot(dir + "/menu.png")
	player_ai = true
	_start_race()
	for i in 60 * 14:
		await get_tree().physics_frame
	touch.visible = true
	await _save_shot(dir + "/corrida.png")
	for i in 60 * 40:
		await get_tree().physics_frame
	await _save_shot(dir + "/corrida2.png")
	get_tree().quit(0)
