extends SceneTree
## Fumaça de interface (headless): menu → corrida com HUD e controles → toques multitoque → pausa → resultados.

var gm: Node
var bus: Node
var ir: Node
var sv: Node

func _initialize() -> void:
	gm = root.get_node("GameManager"); bus = root.get_node("EventBus"); ir = root.get_node("InputRouter"); sv = root.get_node("SaveManager")
	var main = load("res://scenes/Main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	await process_frame
	var bad := 0
	print("estado=%d tela=%s" % [gm.state, gm.current.name if gm.current else "-"])
	if gm.state != 1: bad += 1
	# inicia a corrida pelo botão do menu
	gm.current._quick_start()
	await process_frame
	await process_frame
	var race = gm.current
	print("estado=%d tela=%s hud=%s controles=%s" % [gm.state, race.name, race.hud != null, race.controls != null])
	if gm.state != 3 or race.hud == null or race.controls == null: bad += 1
	for i in 60 * 5: await physics_frame
	# multitoque no modo botões: dedo 0 no botão direito, dedo 1 no freio, dedo 2 na propulsão
	sv.set_value("control_mode", 0, false)
	var tc = race.controls
	tc._layout()
	_touch(tc, 0, tc.rects["right"].get_center(), true)
	_touch(tc, 1, tc.rects["brake"].get_center(), true)
	_touch(tc, 2, tc.circles["prop"][0], true)
	var s: Dictionary = ir.sample()
	print("multitoque: steer=%.1f brake=%.1f prop=%s" % [s["steer"], s["brake"], s["use_propulsion"]])
	if s["steer"] != 1.0 or s["brake"] != 1.0 or not s["use_propulsion"]: bad += 1
	_touch(tc, 0, Vector2.ZERO, false); _touch(tc, 1, Vector2.ZERO, false); _touch(tc, 2, Vector2.ZERO, false)
	s = ir.sample()
	if s["steer"] != 0.0 or s["brake"] != 0.0: bad += 1
	# joystick
	sv.set_value("control_mode", 1, false)
	_touch(tc, 5, Vector2(200, 400), true)
	_drag(tc, 5, Vector2(300, 400))
	s = ir.sample()
	print("joystick: steer=%.2f" % s["steer"])
	if s["steer"] < 0.5: bad += 1
	_drag(tc, 5, Vector2(200, 520))
	s = ir.sample()
	print("joystick puxado: brake=%.1f" % s["brake"])
	if s["brake"] < 1.0: bad += 1
	_touch(tc, 5, Vector2.ZERO, false)
	sv.set_value("control_mode", 0, false)
	# pausa pelo botão
	_touch(tc, 7, tc.rects["pause"].get_center(), true)
	_touch(tc, 7, Vector2.ZERO, false)
	await process_frame
	print("pausado=%s menu=%s" % [paused, race.pause_menu != null])
	if not paused or race.pause_menu == null: bad += 1
	race.toggle_pause()
	await process_frame
	if paused: bad += 1
	# corrida curta até o fim com autopiloto → resultados
	race.director.total_laps = 1
	var ap = load("res://tests/Autopilot.gd").new(race)
	race.driver = ap.drive
	var t := 0
	while race.results == null and t < 60 * 240:
		await physics_frame
		t += 1
	print("resultados=%s após %.0fs lap=%d place=%d" % [race.results != null, t / 60.0, race.director.entries[0].laps_done, race.director.entries[0].place])
	if race.results == null:
		var pv = race.player
		print("   DEBUG phase=%d rt=%.0f idx=%d speed=%.1f dead=%s locked=%s pos=%s armor=%.0f ai_stuck=%d" % [race.director.phase, race.director.race_time, race.director.entries[0].idx, pv.linear_velocity.length(), pv.dead, pv.locked, str(pv.global_position), pv.chassis.armor, ap.ai.stuck_events()])
		bad += 1
	for i in 10: await process_frame
	race.exit_to_menu()
	await process_frame
	await process_frame
	print("voltou ao estado=%d" % gm.state)
	if gm.state != 1: bad += 1
	print("RESULTADO: problemas=%d" % bad)
	quit(bad)

func _touch(tc, idx: int, pos: Vector2, pressed: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = idx; e.position = pos; e.pressed = pressed
	tc._input(e)

func _drag(tc, idx: int, pos: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = idx; e.position = pos
	tc._input(e)
