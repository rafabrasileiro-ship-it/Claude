extends SceneTree
## Corridas completas nos 6 planetas (frente e inversa) com piloto automático do jogador + 3 rivais de IA com armas:
## todos precisam terminar, sem ficar presos; mede voltas, respawns, abates, perigos disparados e tempestade.

var gm: Node
var bad := 0

func _initialize() -> void:
	gm = root.get_node("GameManager")
	gm.autostart_disabled = true
	await process_frame
	var only: Array = OS.get_cmdline_user_args()
	for pid in ["chem_vi", "drakonis", "nho", "bogmire", "new_mojave", "inferno_prime"]:
		if only.size() > 0 and not only.has(pid):
			continue
		for rev in [false, true]:
			await _race(pid, rev)
	print("RESULTADO: problemas=%d" % bad)
	quit(bad)

func _race(pid: String, rev: bool) -> void:
	var s = load("res://src/tracks/RaceScene.gd").new()
	s.headless_ui = true
	s.auto_build = false
	s.vehicle_id = "marauder"
	s.planet_id = pid
	s.reverse = rev
	s.laps = 2
	s.difficulty = 0.9
	s.upgrade_levels = {}
	root.add_child(s)
	s.build()
	var ap = load("res://tests/Autopilot.gd").new(s)
	s.driver = ap.drive
	var resp := [0]
	var cb := func(id): resp[0] += 1
	root.get_node("EventBus").vehicle_respawned.connect(cb)
	var fin := [false]
	var fcb := func(r): fin[0] = true
	root.get_node("EventBus").race_finished.connect(fcb)
	var t := 0
	var storm_max := 0.0
	while not fin[0] and t < 60 * 420:
		await physics_frame
		t += 1
		storm_max = maxf(storm_max, s.hazards.storm)
	var res: Array = s.director.results()
	var fin_n := 0
	var stuck := 0
	for e in s.director.entries:
		if e.finished: fin_n += 1
	for p in s.pilots:
		stuck += p.stuck_events()
	var line := "%s%s: %s  t=%.0fs  terminaram=%d/4  jogador=%dº  respawns=%d  presos=%d  abates=%s  jatos=%d esporos=%d raios=%d tempestade=%.2f" % [pid, " (inv)" if rev else "", "OK" if fin[0] else "TEMPO", t / 60.0, fin_n, int(s.director.entries[0].place), resp[0], stuck, str(s.combat.resolver.kills), s.hazards.jet_events, s.hazards.spore_events, s.hazards.bolt_events, storm_max]
	print(line)
	if not fin[0] or not s.director.entries[0].finished or resp[0] > 14 or stuck > 16:
		bad += 1
		print("   ^ PROBLEMA")
	root.get_node("EventBus").vehicle_respawned.disconnect(cb)
	root.get_node("EventBus").race_finished.disconnect(fcb)
	s.queue_free()
	await process_frame
