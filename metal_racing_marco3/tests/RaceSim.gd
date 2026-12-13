extends SceneTree
## Simulação headless: roda N voltas com o autopiloto em cada chassi e imprime tempos/velocidades/respawns.
## Uso: godot --headless --path . -s tests/RaceSim.gd -- [vehicle_id|all] [laps] [mu_lat]
## (os autoloads só existem depois do _init, por isso tudo é carregado dinamicamente)

var gm: Node
var bus: Node

func _initialize() -> void:
	gm = root.get_node("GameManager")
	bus = root.get_node("EventBus")
	var args := OS.get_cmdline_user_args()
	var which: String = args[0] if args.size() > 0 else "all"
	var laps := int(args[1]) if args.size() > 1 else 2
	var mu := float(args[2]) if args.size() > 2 else 0.62
	var db = load("res://src/progression/VehicleDatabase.gd")
	var ids: Array = db.vehicle_ids() if which == "all" else [which]
	var failures := 0
	for id in ids:
		var r: bool = await _run(String(id), laps, mu)
		if not r:
			failures += 1
	print("RESULTADO: falhas=%d" % failures)
	quit(failures)

func _run(id: String, laps: int, mu: float) -> bool:
	gm.autostart_disabled = true
	var scene = load("res://src/tracks/RaceScene.gd").new()
	scene.drone_count = 0
	scene.headless_ui = true
	scene.auto_build = false
	scene.vehicle_id = id
	scene.planet_id = "chem_vi"
	scene.laps = laps
	root.add_child(scene)
	scene.build()
	var ap = load("res://tests/Autopilot.gd").new(scene)
	ap.mu_lat = mu
	scene.driver = ap.drive
	var respawns := [0]
	var cb := func(_i): respawns[0] += 1
	bus.vehicle_respawned.connect(cb)
	var vmax := 0.0
	var max_tilt := 0.0
	var t := 0
	var limit := 60 * 400
	while scene.director.phase != 2 and t < limit:
		await physics_frame
		t += 1
		vmax = maxf(vmax, scene.player.linear_velocity.length())
		max_tilt = maxf(max_tilt, 1.0 - scene.player.global_transform.basis.y.y)
	var e = scene.director.entries[0]
	var ok: bool = scene.director.phase == 2 and respawns[0] == 0
	var lt := []
	for x in e.lap_times: lt.append("%.1f" % x)
	print("%-20s %s  voltas=%s  total=%.1fs  vmax=%.0f km/h  respawns=%d  tilt=%.2f  laps_done=%d  len=%.0fm" % [id, "OK " if ok else "FALHA", lt, scene.director.race_time, vmax * 3.6, respawns[0], max_tilt, e.laps_done, scene.track.length])
	bus.vehicle_respawned.disconnect(cb)
	scene.queue_free()
	await physics_frame
	return ok
