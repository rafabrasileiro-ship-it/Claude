extends SceneTree
## Capturas de tela reais (precisa de display + Vulkan, ex.: xvfb + lavapipe): menu, corrida com HUD/controles, pausa e resultados.
## Uso: xvfb-run -a godot --path . -s tests/Shots.gd -- saida_dir

var outdir := "/tmp"

func _shot(name: String) -> void:
	await process_frame
	await process_frame
	var img := root.get_texture().get_image()
	img.save_png("%s/%s.png" % [outdir, name])

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() > 0: outdir = args[0]
	root.size = Vector2i(1280, 576)
	var gm: Node = root.get_node("GameManager")
	var sv: Node = root.get_node("SaveManager")
	var main = load("res://scenes/Main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	await _shot("01_menu")
	sv.set_value("control_mode", 0, false)
	gm.start_race("marauder", "chem_vi", 4)
	await process_frame
	var race = gm.current
	for i in 60 * 5: await physics_frame
	await _shot("02_corrida_largada")
	var ap = load("res://tests/Autopilot.gd").new(race)
	race.driver = ap.drive
	for i in 60 * 14: await physics_frame
	await _shot("03_corrida_velocidade")
	for i in 60 * 6: await physics_frame
	race.player.in_propulsion = true
	await _shot("04_corrida_depois")
	race.toggle_pause()
	await _shot("05_pausa")
	race.toggle_pause()
	race.director.total_laps = 1
	var t := 0
	while race.results == null and t < 60 * 120:
		await physics_frame
		t += 1
	await _shot("06_resultados")
	quit()
