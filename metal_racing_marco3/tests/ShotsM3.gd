extends SceneTree
## Capturas reais do Marco 3 (xvfb + lavapipe): menu, garagem, campanha, os 6 planetas em corrida e resultados com prêmio.

var outdir := "/tmp"
var gm: Node

func _shot(name: String) -> void:
	await process_frame
	await process_frame
	root.get_texture().get_image().save_png("%s/%s.png" % [outdir, name])

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() > 0: outdir = args[0]
	root.size = Vector2i(1280, 576)
	gm = root.get_node("GameManager")
	var sv: Node = root.get_node("SaveManager")
	var main = load("res://scenes/Main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	await process_frame
	sv.data = sv.DEFAULTS.duplicate(true)
	sv.data["credits"] = 120000
	sv.data["campaign"]["unlocked_planets"] = 6
	var G = load("res://src/progression/GarageSystem.gd")
	G.buy("marauder")
	G.upgrade("marauder", "engine"); G.upgrade("marauder", "engine"); G.upgrade("marauder", "armor")
	G.select("marauder")
	gm.go_menu()
	await process_frame
	await _shot("m01_menu")
	gm.go_garage()
	for i in 40: await physics_frame
	await _shot("m02_garagem")
	gm.go_campaign()
	await process_frame
	await _shot("m03_campanha")
	if args.size() > 1:
		quit()
		return
	var n := 0
	for pid in ["chem_vi", "drakonis", "nho", "bogmire", "new_mojave", "inferno_prime"]:
		n += 1
		gm.start_race_ex({"vehicle_id": "marauder", "planet_id": pid, "laps": 3, "difficulty": 0.9, "loadout": G.loadout("marauder")})
		await process_frame
		var race = gm.current
		var ap = load("res://tests/Autopilot.gd").new(race)
		race.driver = ap.drive
		for i in 60 * (16 if pid != "new_mojave" else 20): await physics_frame
		await _shot("p%d_%s" % [n, pid])
	# resultados com prêmio
	gm.start_campaign_race(load("res://src/progression/Campaign.gd").race_params("chem_vi", "B", 0))
	await process_frame
	var r = gm.current
	var ap2 = load("res://tests/Autopilot.gd").new(r)
	r.driver = ap2.drive
	r.director.total_laps = 1
	for i in 60 * 6: await physics_frame
	var e = r.director.entries[0]
	e.max_prog = float(r.track.count) - 6.0
	e.prog = e.max_prog
	var t := 0
	while r.results == null and t < 60 * 40:
		await physics_frame
		t += 1
	await _shot("m10_resultados")
	quit()
