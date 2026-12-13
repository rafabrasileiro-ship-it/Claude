extends SceneTree
## Paredes (sem atravessar a 150 km/h), marcha à ré, respawn por capotagem/queda e contagem regressiva.

var gm: Node
var bus: Node

func _initialize() -> void:
	gm = root.get_node("GameManager")
	bus = root.get_node("EventBus")
	gm.autostart_disabled = true
	await process_frame
	var bad := 0
	bad += await _walls()
	bad += await _respawn()
	print("RESULTADO: problemas=%d" % bad)
	quit(bad)

func _scene(id: String):
	var s = load("res://src/tracks/RaceScene.gd").new()
	s.headless_ui = true
	s.auto_build = false
	s.vehicle_id = id
	s.laps = 2
	root.add_child(s)
	s.build()
	return s

func _walls() -> int:
	var s = _scene("havoc_x1")
	var d = s.director
	var v = s.player
	var cmd := {"steer": 0.0, "throttle": 1.0, "brake": 0.0, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": false}
	s.driver = func(): return cmd
	var out := "paredes:"
	var bad := 0
	var counts := [0]
	var cb := func(n): counts[0] += 1
	bus.race_countdown.connect(cb)
	# contagem regressiva: 4 sinais (3,2,1,0) e o carro parado até o fim
	var t := 0
	var moved_early := 0.0
	var start_pos: Vector3 = v.global_position
	while d.phase == 0 and t < 600:
		await physics_frame
		t += 1
		moved_early = maxf(moved_early, v.global_position.distance_to(start_pos))
	out += " contagem=%.1fs sinais=%d parado_ate_largar=%.2fm" % [t / 60.0, counts[0], moved_early]
	if counts[0] != 4 or moved_early > 0.6:
		bad += 1; out += "!"
	bus.race_countdown.disconnect(cb)
	# reto contra a primeira curva, sem esterçar
	var maxlat := 0.0
	var e = d.entries[0]
	var minspeed_after := 999.0
	for i in 60 * 25:
		await physics_frame
		var pr: Dictionary = s.track.project(v.global_position, e.idx, 40)
		maxlat = maxf(maxlat, absf(pr["lateral"]))
	out += "  lateral_max=%.1fm (meia pista %.1f)" % [maxlat, s.track.half_width]
	if maxlat > s.track.half_width + 1.5:
		bad += 1; out += " ATRAVESSOU!"
	# ré: parado contra a parede, freio => anda para trás
	cmd["throttle"] = 0.0
	cmd["brake"] = 1.0
	var vmin := 0.0
	print("antes da ré: speed=%.1f pos=%s lat=%.1f up=%.2f" % [v.speed_ms, v.global_position, s.track.project(v.global_position, e.idx, 40)["lateral"], v.global_transform.basis.y.y])
	for i in 60 * 6:
		await physics_frame
		vmin = minf(vmin, v.speed_ms)
		if i % 60 == 0:
			print("  t=%d speed=%.2f rev=%s gear=%d rpm=%.0f" % [i / 60, v.speed_ms, v.transmission.reverse, v.transmission.gear, v.rpm])
	out += "  ré=%.1f m/s" % vmin
	if vmin > -2.0:
		bad += 1; out += "!"
	print(out)
	s.queue_free()
	await physics_frame
	return bad

func _respawn() -> int:
	var s = _scene("dirt_devil")
	var d = s.director
	var v = s.player
	var cmd := {"steer": 0.0, "throttle": 1.0, "brake": 0.0, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": false}
	s.driver = func(): return cmd
	var bad := 0
	var rs := [0]
	var cb := func(i): rs[0] += 1
	bus.vehicle_respawned.connect(cb)
	while d.phase == 0:
		await physics_frame
	for i in 120:
		await physics_frame
	# capota o carro no lugar
	v.teleport(Transform3D(Basis(Vector3(0, 0, 1), PI) * v.global_transform.basis, v.global_position + Vector3(0, 1.5, 0)))
	var t := 0
	cmd["throttle"] = 0.0
	while rs[0] == 0 and t < 60 * 8:
		await physics_frame
		t += 1
	var ok1: bool = rs[0] == 1
	# queda fora do mundo
	rs[0] = 0
	v.teleport(Transform3D(Basis.IDENTITY, v.global_position + Vector3(500, 0, 0)))
	t = 0
	while rs[0] == 0 and t < 60 * 8:
		await physics_frame
		t += 1
	var ok2: bool = rs[0] == 1
	await _steps(30)
	var up_y: float = v.global_transform.basis.y.y
	print("respawn: capotado=%s  fora_da_pista=%s  up_y_depois=%.2f  invuln=%.2f" % [ok1, ok2, up_y, v.invuln])
	if not (ok1 and ok2) or up_y < 0.9:
		bad += 1
	bus.vehicle_respawned.disconnect(cb)
	s.queue_free()
	await physics_frame
	return bad

func _steps(n: int) -> void:
	for i in n:
		await physics_frame
