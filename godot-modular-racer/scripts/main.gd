extends Node3D
## Corrida modular: menu, oficina, contagem, corrida de 3 voltas, resultados.

const LAPS := 3
const AI_COUNT := 3
const GRID_W := 8
const GRID_H := 6
const PRIZES := [6000, 4000, 2500, 1500]
const PICKUP_MONEY := 500
const FINISH_GRACE := 3.0
const CAR_PRICES := {"buggy": 0, "equilibrado": 0, "pesado": 12000, "hover": 15000}
## Planetas: premio multiplicado, dificuldade e cores (inspirado no Metal Racing).
const PLANETS := [
	{"name": "Chem VI", "prize": 1.0, "skill": [0.88, 0.97], "sky": Color(0.55, 0.75, 0.95), "ground": Color(0.18, 0.36, 0.2)},
	{"name": "Drakonis", "prize": 1.35, "skill": [0.92, 1.0], "sky": Color(0.95, 0.6, 0.35), "ground": Color(0.55, 0.3, 0.15)},
	{"name": "Nho", "prize": 1.7, "skill": [0.96, 1.03], "sky": Color(0.75, 0.88, 1.0), "ground": Color(0.85, 0.9, 0.95)},
	{"name": "Bogmire", "prize": 2.05, "skill": [1.0, 1.07], "sky": Color(0.5, 0.65, 0.35), "ground": Color(0.25, 0.4, 0.15)},
]
const LAP_BONUS := 500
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
var finish_grace := FINISH_GRACE
var selftest := false
var cam_target := Vector3.ZERO
var menu_center := Vector3.ZERO
var menu_size := 120.0

# economia persistente
var save_path := "user://save.json"
var money := 0
var planet := 0
var best_planet := 0
var lap_seen := {}
var lap_leader := {}
var btn_planet: Button
var owned: Array = ["buggy", "equilibrado"]
var levels: Dictionary = {}

# música: rodízio de faixas, uma por corrida
var playlist: Array = []
var music_idx := 0
var music_on := true
var music_player: AudioStreamPlayer
var current_title := ""
var lbl_music: Label
var btn_music: Button

var ui: CanvasLayer
var screens := {}
var lbl_info: Label
var lbl_center: Label
var bar_hp: ProgressBar
var lbl_results: Label
var lbl_money: Label
var lbl_msg: Label
var ws_box: VBoxContainer
var btn_cars := {}
var touch: TouchControls

func _ready() -> void:
	_setup_input()
	_setup_world()
	_setup_ui()
	var args := OS.get_cmdline_user_args()
	selftest = "--selftest" in args
	if selftest:
		save_path = "user://selftest_save.json"
		if FileAccess.file_exists(save_path):
			DirAccess.remove_absolute(save_path)
	_load_save()
	_load_playlist()
	if "--shot" in args:
		call_deferred("_run_shots")
		return
	if "--stress" in args:
		selftest = true
		call_deferred("_run_stress")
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
		"missile": [KEY_E],
		"nitro": [KEY_Q],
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
	we.name = "WorldEnvironment"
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

func _gen_pieces(sd: int) -> Array:
	rng.seed = sd
	var cyc := TrackGen.make_cycle(rng, GRID_W, GRID_H, 10 + rng.randi() % 8)
	var pieces := TrackGen.make_pieces(cyc)
	TrackGen.assign_specials(pieces, rng)
	return pieces

func _new_track() -> void:
	if track:
		track.queue_free()
	_clear_race()
	var pieces := _gen_pieces(seed_value)
	track = TrackBuilder.new()
	add_child(track)
	track.build(pieces, rng)
	var mn := Vector3(1e9, 0, 1e9)
	var mx := Vector3(-1e9, 0, -1e9)
	for p in track.waypoints:
		mn = Vector3(minf(mn.x, p.x), 0, minf(mn.z, p.z))
		mx = Vector3(maxf(mx.x, p.x), 0, maxf(mx.z, p.z))
	_apply_planet()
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
func _make_screen(name: String) -> VBoxContainer:
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	cc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(cc)
	var vb := VBoxContainer.new()
	vb.custom_minimum_size = Vector2(420, 0)
	vb.add_theme_constant_override("separation", 8)
	cc.add_child(vb)
	ui.add_child(root)
	root.visible = false
	screens[name] = root
	return vb

func _show_screen(name: String) -> void:
	for k in screens:
		screens[k].visible = (k == name)

func _button(parent: Control, text: String, h: float, cb: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, h)
	b.pressed.connect(cb)
	parent.add_child(b)
	return b

func _label(parent: Control, text: String, size: int, center := true) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	if center:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	parent.add_child(l)
	return l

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
	lbl_music = Label.new()
	lbl_music.set_anchors_preset(Control.PRESET_CENTER_TOP)
	lbl_music.position = Vector2(-250, 8)
	lbl_music.size = Vector2(500, 30)
	lbl_music.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl_music.add_theme_font_size_override("font_size", 18)
	ui.add_child(lbl_music)
	music_player = AudioStreamPlayer.new()
	music_player.volume_db = -4.0
	add_child(music_player)
	# menu
	var mb := _make_screen("menu")
	_label(mb, "MODULAR RACER", 36)
	lbl_money = _label(mb, "", 20)
	for k in Car.PRESETS:
		btn_cars[k] = _button(mb, "", 42, _on_pick_car.bind(k))
	btn_planet = _button(mb, "", 42, _on_planet)
	lbl_msg = _label(mb, "", 16)
	_button(mb, "OFICINA", 42, _show_workshop)
	_button(mb, "Sortear outra pista", 42, _on_new_track)
	btn_music = _button(mb, "", 42, _on_toggle_music)
	_button(mb, "CORRER", 54, _start_race)
	# oficina
	ws_box = _make_screen("workshop")
	# resultados
	var rb := _make_screen("results")
	lbl_results = _label(rb, "", 24, false)
	_button(rb, "Voltar ao menu", 54, _show_menu)

func _car_button_text(k: String) -> String:
	var t: String = Car.PRESETS[k]["label"]
	if not owned.has(k):
		t += "   [comprar $%d]" % CAR_PRICES[k]
	return t

func _show_menu() -> void:
	state = "menu"
	_stop_music()
	_clear_race()
	_show_screen("menu")
	lbl_info.text = ""
	lbl_center.text = ""
	bar_hp.visible = false
	touch.visible = false
	_refresh_menu()

func _refresh_menu() -> void:
	btn_music.text = "Música: ligada" if music_on else "Música: desligada"
	btn_music.disabled = playlist.is_empty()
	btn_planet.text = "Planeta: %s  (prêmio x%.2f)" % [PLANETS[planet]["name"], PLANETS[planet]["prize"]]
	btn_planet.disabled = best_planet == 0
	lbl_money.text = "Dinheiro: $%d   Pista #%d" % [money, seed_value]
	for k in btn_cars:
		btn_cars[k].text = _car_button_text(k)
		btn_cars[k].toggle_mode = true
		btn_cars[k].button_pressed = (k == selected)

func _on_planet() -> void:
	planet = (planet + 1) % (best_planet + 1)
	_apply_planet()
	_refresh_menu()

func _apply_planet() -> void:
	planet = clampi(planet, 0, mini(best_planet, PLANETS.size() - 1))
	var env: Environment = $WorldEnvironment.environment if has_node("WorldEnvironment") else null
	if env:
		env.background_color = PLANETS[planet]["sky"]
	if track:
		track.set_ground_color(PLANETS[planet]["ground"])

func _on_pick_car(k: String) -> void:
	if not owned.has(k):
		if buy_car(k):
			lbl_msg.text = "Comprou: %s" % Car.PRESETS[k]["label"]
		else:
			lbl_msg.text = "Dinheiro insuficiente ($%d)" % CAR_PRICES[k]
			_refresh_menu()
			return
	else:
		lbl_msg.text = ""
	selected = k
	_refresh_menu()

func _on_new_track() -> void:
	seed_value = randi() % 100000
	_new_track()
	_show_menu()

# ---------------------------------------------------------------- oficina
func levels_of(p: String) -> Dictionary:
	var l: Dictionary = levels.get(p, {})
	var out := {}
	for cat in Car.UPGRADES:
		out[cat] = int(l.get(cat, 1))
	return out

func upgrade_cost(p: String, cat: String) -> int:
	var cur: int = levels_of(p)[cat]
	if cur >= 3:
		return -1
	return Car.UPGRADES[cat]["costs"][cur - 1]

func buy_upgrade(p: String, cat: String) -> bool:
	var cost := upgrade_cost(p, cat)
	if cost < 0 or money < cost or not owned.has(p):
		return false
	var lv := levels_of(p)
	lv[cat] = int(lv[cat]) + 1
	levels[p] = lv
	money -= cost
	_save()
	return true

func buy_car(p: String) -> bool:
	if owned.has(p):
		return true
	var price: int = CAR_PRICES[p]
	if money < price:
		return false
	money -= price
	owned.append(p)
	_save()
	return true

func _show_workshop() -> void:
	_show_screen("workshop")
	_refresh_workshop()

func _refresh_workshop() -> void:
	for c in ws_box.get_children():
		ws_box.remove_child(c)
		c.queue_free()
	_label(ws_box, "OFICINA", 34)
	_label(ws_box, "Dinheiro: $%d" % money, 20)
	var nav := HBoxContainer.new()
	ws_box.add_child(nav)
	var prev := Button.new()
	prev.text = "◀"
	prev.custom_minimum_size = Vector2(60, 42)
	prev.pressed.connect(_ws_step.bind(-1))
	nav.add_child(prev)
	var nm := Label.new()
	nm.text = Car.PRESETS[selected]["label"]
	nm.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	nm.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	nm.add_theme_font_size_override("font_size", 24)
	nav.add_child(nm)
	var nxt := Button.new()
	nxt.text = "▶"
	nxt.custom_minimum_size = Vector2(60, 42)
	nxt.pressed.connect(_ws_step.bind(1))
	nav.add_child(nxt)
	if not owned.has(selected):
		_label(ws_box, "Carro bloqueado. Compre no menu ($%d)." % CAR_PRICES[selected], 18)
	else:
		var lv := levels_of(selected)
		for cat in Car.UPGRADES:
			var row := HBoxContainer.new()
			ws_box.add_child(row)
			var l := Label.new()
			l.text = "%s   nível %d/3" % [Car.UPGRADES[cat]["label"], lv[cat]]
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			l.add_theme_font_size_override("font_size", 20)
			row.add_child(l)
			var cost := upgrade_cost(selected, cat)
			var b := Button.new()
			b.custom_minimum_size = Vector2(170, 42)
			if cost < 0:
				b.text = "MÁXIMO"
				b.disabled = true
			else:
				b.text = "Melhorar $%d" % cost
				b.disabled = money < cost
				b.pressed.connect(_ws_buy.bind(cat))
			row.add_child(b)
		var st := Car.build_stats(selected, lv)
		_label(ws_box, "PV %d   Vel. %d   Acel. %.1f   Curva %.2f   Aderência %.1f" % [st["hp"], st["max_speed"], st["accel"], st["turn"], st["grip"]], 16)
	_button(ws_box, "Voltar", 48, _show_menu)

func _ws_step(d: int) -> void:
	var keys := Car.PRESETS.keys()
	selected = keys[(keys.find(selected) + d + keys.size()) % keys.size()]
	_refresh_workshop()

func _ws_buy(cat: String) -> void:
	buy_upgrade(selected, cat)
	_refresh_workshop()

# ---------------------------------------------------------------- corrida
func _tangent_yaw(i: int) -> float:
	var t := track.tangents[i]
	return atan2(-t.x, -t.z)

func _start_race() -> void:
	if not owned.has(selected):
		selected = "equilibrado"
	_clear_race()
	_show_screen("")
	bar_hp.visible = true
	touch.visible = not selftest
	var n := track.waypoints.size()
	var presets := Car.PRESETS.keys()
	var slots := [0, 1, 2, 3]
	slots.shuffle()
	for k in AI_COUNT + 1:
		var c := Car.new()
		var is_p := (k == 0)
		var lv := levels_of(selected) if is_p else {"engine": 1 + rng.randi() % 2, "wheels": 1 + rng.randi() % 2, "exhaust": 1, "armor": 1 + rng.randi() % 2}
		c.setup(selected if is_p else presets[rng.randi() % presets.size()], COLORS[k], "Você" if is_p else "Rival %d" % k, lv)
		c.is_player = is_p
		c.track = track
		c.skill = 1.0 if is_p else rng.randf_range(PLANETS[planet]["skill"][0], PLANETS[planet]["skill"][1])
		c.bonus.connect(_on_bonus)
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
	lap_seen.clear()
	lap_leader.clear()
	_place_pickups()
	_play_music_for_race()
	race_time = 0.0
	t_state = 0.0
	state = "countdown"

func _place_pickups() -> void:
	var n := track.waypoints.size()
	var types := ["ammo", "medpack", "money"]
	var cols := {"ammo": Color(0.3, 0.8, 1.0), "medpack": Color(0.3, 1.0, 0.4), "money": Color(1.0, 0.85, 0.2)}
	for i in range(14, n - 6, 20):
		if track.seg_kind[i] != TrackBuilder.K_ROAD:
			continue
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
			if race_time > 0.8:
				lbl_center.text = ""
			_update_race(delta)
			_camera_follow(delta)
		"results":
			_camera_follow(delta)

func _camera_follow(delta: float) -> void:
	if player:
		cam_target = cam_target.lerp(player.global_position, 6.0 * delta)
		cam.size = lerpf(cam.size, 62.0, 3.0 * delta)
	cam.global_position = cam_target + cam.basis * Vector3(0, 0, 150.0)

func _update_race(delta: float) -> void:
	var n := track.waypoints.size()
	for c in cars:
		if c.is_player and not player_ai:
			c.steer = Input.get_axis("steer_left", "steer_right")
			c.throttle = -1.0 if Input.is_action_pressed("brake") else 1.0
			c.want_fire = Input.is_action_pressed("fire")
			c.want_mine = Input.is_action_pressed("mine")
			c.want_missile = Input.is_action_pressed("missile")
			c.want_nitro = Input.is_action_pressed("nitro")
		else:
			c.ai_drive(track, cars)
		if c.is_alive():
			_update_progress(c, n)
			if c.grounded:
				var ri := track.respawn_index(c.wp_idx)
				c.respawn_xf = Transform3D(Basis(Vector3.UP, _tangent_yaw(ri)), track.waypoints[ri])
		var lp := c.crossings
		if lp > int(lap_seen.get(c, 1)) and lp <= LAPS:
			lap_seen[c] = lp
			if not lap_leader.has(lp):
				lap_leader[lp] = c
				c.money += LAP_BONUS
				_on_bonus(c, "Bônus de volta! +$%d" % LAP_BONUS)
		if not c.finished and c.crossings >= LAPS + 1:
			c.finished = true
			c.finish_time = race_time
			finish_order.append(c)
			c.place = finish_order.size()
	_update_pickups(delta)
	_update_hud()
	if player.finished and state == "racing":
		t_state += delta
		if t_state > finish_grace or finish_order.size() == cars.size():
			_show_results()

func _on_bonus(c: Car, text: String) -> void:
	if c.is_player and state == "racing":
		lbl_center.text = text
		lbl_center.add_theme_font_size_override("font_size", 32)
		get_tree().create_timer(1.6).timeout.connect(func(): if state == "racing" and lbl_center.text == text: lbl_center.text = "")

func _update_progress(c: Car, n: int) -> void:
	var best := c.wp_idx
	var bd := 1e18
	for d in range(-4, 16):
		var j := (c.wp_idx + d + n) % n
		var w := track.waypoints[j]
		var dx := c.global_position.x - w.x
		var dz := c.global_position.z - w.z
		var dd := dx * dx + dz * dz
		if dd < bd:
			bd = dd
			best = j
	c.set_wp(best)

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
						c.missiles = mini(c.missiles + 1, 4)
						c.nitro = mini(c.nitro + 1, 3)
					"medpack":
						c.hp = minf(c.hp + 30.0, c.max_hp)
					"money":
						c.money += PICKUP_MONEY
				node.visible = false
				p["t"] = 0.0
				break

func _update_hud() -> void:
	var rank := _ranking()
	var pos := rank.find(player) + 1
	var lap := clampi(player.crossings, 1, LAPS)
	lbl_info.text = "Volta %d/%d   Posição %d/%d   %.1fs\nMunição %d  Minas %d  Mísseis %d  Nitro %d  Dinheiro $%d" % [lap, LAPS, pos, cars.size(), race_time, player.ammo, player.mines, player.missiles, player.nitro, player.money]
	bar_hp.max_value = player.max_hp
	bar_hp.value = player.hp

func _show_results() -> void:
	state = "results"
	var rank := _ranking()
	var pl := rank.find(player)
	var prize: int = int(PRIZES[mini(pl, PRIZES.size() - 1)] * float(PLANETS[planet]["prize"]))
	money += prize + player.money
	var unlocked := ""
	if pl == 0 and planet == best_planet and best_planet < PLANETS.size() - 1:
		best_planet += 1
		unlocked = "\nNovo planeta liberado: %s!" % PLANETS[best_planet]["name"]
	_save()
	var s := "RESULTADO\n\n"
	for i in rank.size():
		var c: Car = rank[i]
		s += "%d. %s   %s\n" % [i + 1, c.display_name, ("%.1fs" % c.finish_time) if c.finished else "não terminou"]
	s += "\nPrêmio: $%d + $%d coletados\nEliminações: %d\nDinheiro total: $%d%s" % [prize, player.money, player.kills, money, unlocked]
	lbl_results.text = s
	_show_screen("results")
	touch.visible = false
	lbl_center.text = ""

# ---------------------------------------------------------------- save
func _load_save() -> void:
	if FileAccess.file_exists(save_path):
		var f := FileAccess.open(save_path, FileAccess.READ)
		var d = JSON.parse_string(f.get_as_text())
		if d is Dictionary:
			money = int(d.get("money", 0))
			owned = d.get("owned", ["buggy", "equilibrado"])
			levels = d.get("levels", {})
			music_idx = int(d.get("music_idx", 0))
			music_on = bool(d.get("music_on", true))
			best_planet = clampi(int(d.get("best_planet", 0)), 0, PLANETS.size() - 1)
			planet = clampi(int(d.get("planet", 0)), 0, best_planet)

func _save() -> void:
	var f := FileAccess.open(save_path, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({"money": money, "owned": owned, "levels": levels, "music_idx": music_idx, "music_on": music_on, "best_planet": best_planet, "planet": planet}))

# ---------------------------------------------------------------- música
## Lê res://audio/playlist.txt (linhas "caminho|titulo"). Sem o arquivo, o jogo fica sem música.
func _load_playlist() -> void:
	playlist.clear()
	if not FileAccess.file_exists("res://audio/playlist.txt"):
		return
	var f := FileAccess.open("res://audio/playlist.txt", FileAccess.READ)
	for line in f.get_as_text().split("\n"):
		var parts := line.strip_edges().split("|")
		if parts.size() == 2 and ResourceLoader.exists(parts[0]):
			playlist.append({"path": parts[0], "title": parts[1]})

## Próxima faixa do rodízio (avança e dá a volta ao fim da lista).
func _next_track() -> Dictionary:
	if playlist.is_empty():
		return {}
	var t: Dictionary = playlist[music_idx % playlist.size()]
	music_idx = (music_idx + 1) % playlist.size()
	return t

func _play_music_for_race() -> void:
	current_title = ""
	lbl_music.text = ""
	_stop_music()
	if not music_on or playlist.is_empty():
		return
	var t := _next_track()
	var stream = load(t["path"])
	if stream is AudioStreamMP3:
		stream.loop = true
	music_player.stream = stream
	music_player.play()
	current_title = t["title"]
	lbl_music.text = "♪ " + current_title
	_save()

func _stop_music() -> void:
	music_player.stop()
	lbl_music.text = ""

func _on_toggle_music() -> void:
	music_on = not music_on
	_save()
	_refresh_menu()

# ---------------------------------------------------------------- capturas
func _save_shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(name)

func _wait(frames: int) -> void:
	for i in frames:
		await get_tree().physics_frame

func _find_seed(want_ramp: bool, want_bridge: bool) -> int:
	for s in range(1, 600):
		var kinds := []
		for pc in _gen_pieces(s):
			kinds.append(pc["kind"])
		if (not want_ramp or kinds.has("ramp")) and (not want_bridge or kinds.has("bridge")):
			return s
	return -1

## Gera capturas de tela. Uso: -- --shot <pasta>
func _run_shots() -> void:
	var args := OS.get_cmdline_user_args()
	var dir: String = args[args.find("--shot") + 1]
	money = 20000
	seed_value = _find_seed(true, true)
	_new_track()
	_show_menu()
	await _wait(20)
	await _save_shot(dir + "/menu.png")
	_show_workshop()
	await _wait(5)
	await _save_shot(dir + "/oficina.png")
	_show_menu()
	# vistas aproximadas da rampa e da ponte
	state = "free"
	_show_screen("")
	for kind in ["ramp", "bridge"]:
		var k: int = track.piece_kinds.find(kind)
		var wp: Vector3 = track.waypoints[track.starts[k] + 4]
		cam.size = 55.0
		cam.global_position = wp + cam.basis * Vector3(0, 0, 150.0)
		await _wait(3)
		await _save_shot(dir + "/%s.png" % kind)
	player_ai = true
	_start_race()
	await _wait(60 * 25)
	await _save_shot(dir + "/corrida.png")
	get_tree().quit(0)

# ---------------------------------------------------------------- autoteste
var _fails := 0

func _check(ok: bool, msg: String) -> void:
	print(("  ok   " if ok else "  FALHA ") + msg)
	if not ok:
		_fails += 1

func _run_selftest() -> void:
	print("== 1. Geração de pistas")
	var ramps_total := 0
	var bridges_total := 0
	var bad := 0
	for s in 150:
		var pieces := _gen_pieces(s)
		var cyc: Array[Vector2i] = []
		for pc in pieces:
			cyc.append(pc["cell"])
		if not TrackGen.validate(cyc):
			bad += 1
		var m := pieces.size()
		for i in m:
			var kd: String = pieces[i]["kind"]
			if kd == "ramp":
				ramps_total += 1
				if pieces[(i - 1 + m) % m]["kind"] != "straight" or pieces[(i + 1) % m]["kind"] != "straight":
					bad += 1
			elif kd == "bridge":
				bridges_total += 1
		var lay := TrackGen.layout(pieces)
		var pts: PackedVector3Array = lay["pts"]
		for i in pts.size():
			if pts[i].distance_to(pts[(i + 1) % pts.size()]) > 11.0:
				bad += 1
	_check(bad == 0, "150 pistas válidas (rampas só entre retas, waypoints contínuos); rampas=%d pontes=%d" % [ramps_total, bridges_total])
	_check(ramps_total > 50 and bridges_total > 100, "peças especiais aparecem com frequência")

	print("== 2. Altura do chão, vão e ponte")
	seed_value = _find_seed(true, true)
	_new_track()
	var n := track.waypoints.size()
	var gap_ok := true
	var ground_ok := true
	var max_y := 0.0
	for i in n:
		var w := track.waypoints[i]
		var mid := (w + track.waypoints[(i + 1) % n]) * 0.5
		var g := track.ground_at(mid + Vector3(0, 5, 0), i)
		if track.seg_kind[i] == TrackBuilder.K_GAP:
			gap_ok = gap_ok and is_nan(g)
		else:
			ground_ok = ground_ok and not is_nan(g)
			max_y = maxf(max_y, g)
	_check(gap_ok, "o vão não tem chão (NaN)")
	_check(ground_ok, "o resto da pista tem chão contínuo; altura máxima %.2f m" % max_y)
	var far := track.ground_at(track.waypoints[0] + track.normal_at(0) * 40.0, 0)
	_check(is_nan(far), "fora da pista não há chão")

	print("== 3. Salto na rampa")
	var fast := await _test_jump(1.0)
	_check(fast["fell"] == 0 and fast["jumps"] >= 1 and fast["passed"], "carro em velocidade plena cruza o vão (saltos=%d, quedas=%d, vel. no lip=%.1f m/s)" % [fast["jumps"], fast["fell"], fast["speed"]])
	var slow := await _test_jump(0.45)
	_check(slow["fell"] >= 1, "carro lento cai no vão e reaparece antes da rampa (quedas=%d, vel. no lip=%.1f m/s)" % [slow["fell"], slow["speed"]])

	print("== 4. Ponte em arco")
	var br := await _test_bridge()
	_check(br["max_y"] > 1.5 and br["fell"] == 0 and br["passed"], "carro sobe e desce a ponte sem cair (altura máx=%.2f m)" % br["max_y"])

	print("== 5. Oficina e economia")
	_test_upgrades()
	var spd_base := await _test_accel("equilibrado", {})
	var spd_max := await _test_accel("equilibrado", {"engine": 3, "exhaust": 3, "wheels": 3, "armor": 3})
	_check(spd_max > spd_base * 1.1, "carro melhorado acelera mais (%.1f -> %.1f m/s em 1,6 s)" % [spd_base, spd_max])

	print("== 6. Controles de toque")
	_test_touch()

	print("== 6b. Música em rodízio")
	_test_music()

	print("== 7. Corrida completa com rampas e pontes")
	player_ai = true
	finish_grace = 200.0
	selected = "equilibrado"
	money = 0
	_start_race()
	var frames := 0
	while state != "results" and frames < 60 * 600:
		await get_tree().physics_frame
		frames += 1
	print("  tempo simulado=", snappedf(race_time, 0.1), "s estado=", state)
	var all_done := true
	for c in cars:
		print("  ", c.display_name, " (", c.preset, ") terminou=", c.finished, " tempo=", snappedf(c.finish_time, 0.1), " destruído=", c.wrecks, "x quedas=", c.fell, " saltos=", c.jumps)
		all_done = all_done and c.finished
	_check(all_done, "os 4 carros completam as 3 voltas com rampas e pontes")
	_check(money > 0, "prêmio foi creditado (dinheiro=$%d)" % money)

	await _test_v12()
	print("RESULTADO FINAL: ", "PASS" if _fails == 0 else "FAIL (%d)" % _fails)
	get_tree().quit(0 if _fails == 0 else 1)

func _spawn_test_car(idx: int, skill: float, preset := "equilibrado", lv := {}) -> Car:
	_clear_race()
	var c := Car.new()
	c.setup(preset, Color.WHITE, "T", lv)
	c.nitro = 0
	c.track = track
	c.skill = skill
	race_root.add_child(c)
	c.global_position = track.waypoints[idx]
	c.yaw = _tangent_yaw(idx)
	c.rotation.y = c.yaw
	c.y = track.waypoints[idx].y
	c.wp_idx = idx
	return c

func _test_jump(skill: float) -> Dictionary:
	var m := track.starts.size()
	var n := track.waypoints.size()
	var k: int = track.piece_kinds.find("ramp")
	var idx: int = track.starts[(k - 1 + m) % m]
	var c := _spawn_test_car(idx, skill)
	var lip: int = track.starts[k] + 4
	var speed_at_lip := 0.0
	var passed := false
	var frames := 0
	while frames < 60 * 20:
		await get_tree().physics_frame
		frames += 1
		_update_progress(c, n)
		c.ai_drive(track, [])
		if c.wp_idx == lip and speed_at_lip == 0.0:
			speed_at_lip = c.velocity.length()
		if c.fell > 0 and skill < 0.9:
			break
		if track.piece_of[c.wp_idx] == (k + 1) % m and c.grounded and c.fell == 0:
			passed = true
			break
	var r := {"fell": c.fell, "jumps": c.jumps, "passed": passed, "speed": speed_at_lip}
	_clear_race()
	return r

func _test_bridge() -> Dictionary:
	var m := track.starts.size()
	var n := track.waypoints.size()
	var k: int = track.piece_kinds.find("bridge")
	var idx: int = track.starts[(k - 1 + m) % m]
	var c := _spawn_test_car(idx, 1.0)
	var max_y := 0.0
	var passed := false
	var frames := 0
	while frames < 60 * 15:
		await get_tree().physics_frame
		frames += 1
		_update_progress(c, n)
		c.ai_drive(track, [])
		max_y = maxf(max_y, c.y)
		if track.piece_of[c.wp_idx] == (k + 1) % m:
			passed = true
			break
	var r := {"fell": c.fell, "max_y": max_y, "passed": passed}
	_clear_race()
	return r

func _test_accel(preset: String, lv: Dictionary) -> float:
	var m := track.starts.size()
	var k := -1
	for i in m:
		if track.piece_kinds[i] == "straight" and track.piece_kinds[(i + 1) % m] != "curve":
			k = i
			break
	var idx: int = track.starts[k]
	var c := _spawn_test_car(idx, 1.0, preset, lv)
	c.throttle = 1.0
	for i in 96:
		await get_tree().physics_frame
		c.throttle = 1.0
		c.steer = 0.0
	var v := c.velocity.length()
	_clear_race()
	return v

func _test_upgrades() -> void:
	var base := Car.build_stats("equilibrado", {})
	var mx := Car.build_stats("equilibrado", {"engine": 3, "exhaust": 3, "wheels": 3, "armor": 3})
	_check(mx["accel"] > base["accel"] * 1.4 and mx["hp"] > base["hp"] * 1.7 and mx["turn"] > base["turn"] and mx["grip"] > base["grip"], "multiplicadores de nível 3 aumentam aceleração, vida, curva e aderência")
	money = 0
	levels = {}
	owned = ["buggy", "equilibrado"]
	_check(not buy_upgrade("equilibrado", "engine"), "sem dinheiro não compra upgrade")
	money = 30000
	_check(buy_upgrade("equilibrado", "engine") and money == 22000 and levels_of("equilibrado")["engine"] == 2, "compra motor nível 2 por $8000")
	_check(buy_upgrade("equilibrado", "engine") and money == 8000 and levels_of("equilibrado")["engine"] == 3, "compra motor nível 3 por $14000")
	_check(not buy_upgrade("equilibrado", "engine") and money == 8000, "nível máximo não permite nova compra")
	_check(not buy_car("hover") and money == 8000, "carro de $15000 não é comprado com $8000")
	money = 20000
	_check(buy_car("hover") and money == 5000 and owned.has("hover"), "compra o hover por $15000")
	_check(not buy_upgrade("pesado", "armor"), "não melhora carro que não possui")
	_save()
	var snapshot := {"money": money, "owned": owned.duplicate(), "levels": levels.duplicate(true)}
	money = 0
	owned = []
	levels = {}
	_load_save()
	_check(money == snapshot["money"] and owned == snapshot["owned"] and levels_of("equilibrado")["engine"] == 3, "salvar e recarregar preserva dinheiro, carros e níveis")

func _test_touch() -> void:
	touch._layout()
	var fire_r: Rect2 = touch.rects["fire"]
	var right_r: Rect2 = touch.rects["steer_right"]
	var left_r: Rect2 = touch.rects["steer_left"]
	var ev := InputEventScreenTouch.new()
	ev.index = 0
	ev.pressed = true
	ev.position = fire_r.get_center()
	touch._input(ev)
	var ev2 := InputEventScreenTouch.new()
	ev2.index = 1
	ev2.pressed = true
	ev2.position = right_r.get_center()
	touch._input(ev2)
	_check(Input.is_action_pressed("fire") and Input.is_action_pressed("steer_right"), "dois dedos ao mesmo tempo: fogo + direita")
	var drag := InputEventScreenDrag.new()
	drag.index = 1
	drag.position = left_r.get_center()
	touch._input(drag)
	_check(Input.is_action_pressed("steer_left") and not Input.is_action_pressed("steer_right") and Input.is_action_pressed("fire"), "arrastar o dedo da direita para a esquerda troca a direção e mantém o fogo")
	ev.pressed = false
	touch._input(ev)
	ev2.pressed = false
	touch._input(ev2)
	_check(not Input.is_action_pressed("fire") and not Input.is_action_pressed("steer_left"), "soltar os dedos solta os botões")

## Corridas completas em varias pistas com rampas e pontes. Uso: -- --stress
func _run_stress() -> void:
	player_ai = true
	finish_grace = 300.0
	var seeds := []
	for sd in range(1, 600):
		var kinds := []
		for pc in _gen_pieces(sd):
			kinds.append(pc["kind"])
		if kinds.has("ramp") and kinds.has("bridge") and seeds.size() < 8:
			seeds.append(sd)
	for sd in seeds:
		seed_value = sd
		_new_track()
		selected = Car.PRESETS.keys()[sd % 4]
		owned = Car.PRESETS.keys()
		_start_race()
		var frames := 0
		while state != "results" and frames < 60 * 400:
			await get_tree().physics_frame
			frames += 1
		var ok := true
		var line := ""
		var falls := 0
		var wr := 0
		for c in cars:
			ok = ok and c.finished
			falls += c.fell
			wr += c.wrecks
			line += " %s=%.0fs" % [c.preset, c.finish_time]
		var ramps: int = track.piece_kinds.count("ramp")
		var bridges: int = track.piece_kinds.count("bridge")
		_check(ok, "seed %d (rampas=%d pontes=%d, %d waypoints): quedas=%d destruições=%d |%s" % [sd, ramps, bridges, track.waypoints.size(), falls, wr, line])
	print("STRESS: ", "PASS" if _fails == 0 else "FAIL (%d)" % _fails)
	get_tree().quit(0 if _fails == 0 else 1)

func _test_music() -> void:
	if playlist.is_empty():
		print("  (sem arquivos em res://audio: teste de música ignorado)")
		return
	var n := playlist.size()
	var titles := []
	for p in playlist:
		titles.append(p["title"])
	music_idx = 0
	var seq := []
	for i in n + 3:
		seq.append(_next_track()["title"])
	_check(seq.slice(0, n) == titles and seq[n] == titles[0] and seq[n + 2] == titles[2], "rodízio percorre as %d faixas em ordem e recomeça do início" % n)
	var streams_ok := true
	var shortest := 1e9
	for p in playlist:
		var st = load(p["path"])
		streams_ok = streams_ok and st is AudioStreamMP3
		if st is AudioStreamMP3:
			shortest = minf(shortest, st.get_length())
	_check(streams_ok and shortest > 60.0, "as %d faixas carregam como MP3 (a mais curta tem %.0f s)" % [n, shortest])
	music_idx = 5
	_save()
	music_idx = 0
	_load_save()
	_check(music_idx == 5, "a posição do rodízio é salva e recarregada")
	music_idx = 0
	music_on = true
	var played := []
	for r in 3:
		_start_race()
		played.append(current_title)
		_check(music_player.playing and music_player.stream.loop, "corrida %d toca '%s' em loop" % [r + 1, current_title])
	_check(played == titles.slice(0, 3), "3 corridas seguidas tocam as 3 primeiras faixas diferentes")
	music_on = false
	var before := music_idx
	_start_race()
	_check(not music_player.playing and music_idx == before, "com a música desligada não toca e não avança o rodízio")
	music_on = true
	_stop_music()
	_check(not music_player.playing, "voltar ao menu para a música")
	music_idx = 0


## Novidades v1.2: nitro, missil teleguiado, bonus de ataque, invulnerabilidade, planetas.
func _test_v12() -> void:
	print("== 8. Nitro, missil, bonus de ataque, planetas")
	_new_track()
	var n := track.waypoints.size()
	var base := Car.build_stats("equilibrado", {})
	var w3 := Car.build_stats("equilibrado", {"weapons": 3})
	_check(is_equal_approx(float(w3["dmg"]), 1.4) and is_equal_approx(float(base["dmg"]), 1.0), "upgrade de armas aumenta o dano em 40%")
	# nitro
	var i0 := 4
	var c := _spawn_test_car(i0, 1.0)
	var plain := 0.0
	for f in 90:
		_update_progress(c, n)
		c.ai_drive(track, [])
		c.want_nitro = false
		await get_tree().physics_frame
		plain = maxf(plain, c.velocity.length())
	var c2 := _spawn_test_car(i0, 1.0)
	c2.nitro = 2
	var fast := 0.0
	for f in 90:
		_update_progress(c2, n)
		c2.ai_drive(track, [])
		c2.want_nitro = (f == 5)
		await get_tree().physics_frame
		fast = maxf(fast, c2.velocity.length())
	_check(fast > plain * 1.15 and c2.nitro == 1, "nitro acelera mais que sem nitro (%.1f vs %.1f m/s) e gasta 1 carga" % [fast, plain])
	# missil teleguiado
	_clear_race()
	var shooter := Car.new()
	shooter.setup("equilibrado", Color.RED, "A", {})
	shooter.track = track
	var victim := Car.new()
	victim.setup("pesado", Color.BLUE, "B", {})
	victim.track = track
	race_root.add_child(shooter)
	race_root.add_child(victim)
	var idx := 6
	shooter.global_position = track.waypoints[idx]
	shooter.yaw = _tangent_yaw(idx)
	shooter.rotation.y = shooter.yaw
	shooter.y = track.waypoints[idx].y
	shooter.wp_idx = idx
	victim.global_position = track.waypoints[idx + 6] + track.normal_at(idx + 6) * 2.5
	victim.yaw = _tangent_yaw(idx + 6)
	victim.rotation.y = victim.yaw
	victim.y = track.waypoints[idx + 6].y
	victim.wp_idx = idx + 6
	victim.throttle = 0.0
	var hp0 := victim.hp
	shooter.want_missile = true
	await get_tree().physics_frame
	await get_tree().physics_frame
	shooter.want_missile = false
	for f in 120:
		await get_tree().physics_frame
	_check(shooter.missiles == 1 and victim.hp < hp0 - 15.0, "missil teleguiado acerta e causa dano em area (hp %.0f -> %.0f)" % [hp0, victim.hp])
	# bonus de ataque
	var got := []
	shooter.bonus.connect(func(_c, t): got.append(t))
	var m0 := shooter.money
	victim.invuln = 0.0
	victim.take_damage(5.0, shooter)
	victim.take_damage(9999.0)
	_check(shooter.kills == 1 and shooter.money == m0 + 1000 and got.size() == 1, "eliminar carro ferido por você rende $1000 de bônus de ataque")
	# invulnerabilidade apos respawn
	victim.disabled_t = 0.01
	await get_tree().physics_frame
	await get_tree().physics_frame
	var hp_r := victim.hp
	victim.take_damage(50.0, shooter)
	_check(victim.invuln > 0.0 and victim.hp == hp_r, "carro renascido fica invulnerável por ~2s")
	# planetas
	best_planet = 0
	planet = 0
	money = 0
	_clear_race()
	player_ai = true
	finish_grace = 200.0
	_start_race()
	for k in cars:
		k.finished = true
		k.crossings = 4
	finish_order.clear()
	cars[0].finish_time = 10.0
	for k in range(1, cars.size()):
		cars[k].finish_time = 10.0 + k
	player.finish_time = 9.0
	_show_results()
	_check(best_planet == 1 and money >= 6000, "vencer no planeta 1 libera o planeta 2 (best_planet=%d)" % best_planet)
	planet = 1
	money = 0
	_show_results()
	_check(money >= int(6000 * 1.35) and best_planet == 2, "planeta 2 paga prêmio x1.35 (dinheiro=%d)" % money)
	_save()
	best_planet = 0
	planet = 0
	_load_save()
	_check(best_planet == 2 and planet == 1, "planeta liberado é salvo e recarregado")
	player_ai = false
