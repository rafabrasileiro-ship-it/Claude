extends SceneTree
## Marco 2: todas as armas, calor/overheat, munição por volta, EMP, óleo, minas, chamas, abate, respawn de 2 s,
## invulnerabilidade de 1,5 s, créditos e abalroamento com nitro. Rode com --headless --fixed-fps 60.

var gm: Node
var bus: Node
var bad := 0
var s = null

func _initialize() -> void:
	gm = root.get_node("GameManager")
	bus = root.get_node("EventBus")
	gm.autostart_disabled = true
	await process_frame
	await _vulcan()
	await _plasma_rail()
	await _hellfire()
	await _mortar()
	await _emp()
	await _flame()
	await _mines()
	await _oil()
	await _kill_respawn()
	await _nitro_ram()
	await _lap_refill()
	print("RESULTADO: problemas=%d" % bad)
	quit(bad)

func check(ok: bool, msg: String) -> void:
	print(("  ok  " if ok else "  ERRO ") + msg)
	if not ok:
		bad += 1

func setup(p: String, h: String, r: String, chassis := "dirt_devil", target_chassis := ""):
	if s != null:
		s.queue_free()
		await process_frame
	s = load("res://src/tracks/RaceScene.gd").new()
	s.headless_ui = true
	s.auto_build = false
	s.vehicle_id = chassis
	s.laps = 3
	s.drone_count = 1
	s.loadout = {"primary": p, "heavy": h, "rear": r}
	root.add_child(s)
	s.build()
	s.pilots.clear()
	s.driver = func(): return {"steer": 0.0, "throttle": 0.0, "brake": 0.0, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": false}
	var t := 0
	while s.director.phase == 0 and t < 800:
		await physics_frame
		t += 1
	target().chassis.armor_max = 5000.0
	target().chassis.armor = 5000.0
	place_target(30.0)
	await ticks(100)

func ticks(n: int) -> void:
	for i in n:
		await physics_frame

func target():
	return s.drones[0]

func place_target(dist: float, lateral := 0.0) -> void:
	var pl = s.player
	var fwd: Vector3 = -pl.global_transform.basis.z
	var pos: Vector3 = pl.global_position + fwd * dist + pl.global_transform.basis.x * lateral
	var t = target()
	t.teleport(Transform3D(pl.global_transform.basis, pos + Vector3(0, 0.2, 0)))
	t.locked = true

func fire(i: int, on: bool) -> void:
	var arr = [false, false, false]
	arr[i] = on
	s.driver = func(): return {"steer": 0.0, "throttle": 0.0, "brake": 0.0, "fire_primary": arr[0], "fire_heavy": arr[1], "fire_rear": arr[2], "use_propulsion": false}

func hp(v) -> float:
	return v.chassis.armor

func _vulcan() -> void:
	print("== Vulcan")
	await setup("vulcan", "hellfire", "mines")
	var a0 = hp(target())
	fire(0, true)
	await ticks(60)
	check(hp(target()) < a0 - 40.0, "1 s de fogo causa dano (%.0f -> %.0f)" % [a0, hp(target())])
	check(s.player.weapons.heat > 0.2, "calor sobe (%.2f)" % s.player.weapons.heat)
	var over := false
	for i in 400:
		await physics_frame
		if s.player.weapons.overheat_t > 0.0:
			over = true
			break
	check(over, "atingir 100%% de calor causa overheat")
	await ticks(30)
	var a1 = hp(target())
	await ticks(60)
	check(is_equal_approx(hp(target()), a1) and s.player.weapons.overheat_t > 0.0, "bloqueio durante overheat (sem dano)")
	fire(0, false)
	await ticks(200)
	check(s.player.weapons.overheat_t <= 0.0 and s.player.weapons.heat < 0.5, "esfria e volta a atirar (heat %.2f)" % s.player.weapons.heat)

func _plasma_rail() -> void:
	print("== Plasma / Railgun")
	await setup("plasma", "hellfire", "mines")
	var a0 = hp(target())
	fire(0, true)
	await ticks(14)
	fire(0, false)
	await ticks(40)
	var d = a0 - hp(target())
	check(d >= 21.0 and d <= 70.0, "plasma causa 22 por tiro (%.0f em ~1 s)" % d)
	await setup("railgun", "hellfire", "mines")
	a0 = hp(target())
	fire(0, true)
	await ticks(3)
	check(is_equal_approx(a0 - hp(target()), 52.0), "railgun causa 52 instantâneo (%.0f)" % (a0 - hp(target())))
	await ticks(60)
	check(is_equal_approx(a0 - hp(target()), 52.0), "railgun só recarrega após 1,6 s")
	await ticks(60)
	check(a0 - hp(target()) > 100.0, "segundo tiro após recarga (%.0f)" % (a0 - hp(target())))
	fire(0, false)

func _hellfire() -> void:
	print("== Hellfire")
	await setup("vulcan", "hellfire", "mines")
	var w = s.player.weapons
	check(w.ammo[1] == 4, "4 mísseis por volta")
	place_target(40.0, 4.0)       # fora da linha de tiro, dentro do cone de 18 graus (soft lock)
	await ticks(100)
	check(w.lock_target == target(), "soft lock no cone de 18°")
	var a0 = hp(target())
	fire(1, true)
	await ticks(2)
	fire(1, false)
	await ticks(150)
	check(w.ammo[1] == 3, "consome 1 carga")
	check(hp(target()) < a0 - 25.0, "míssil teleguiado acerta (%.0f -> %.0f)" % [a0, hp(target())])
	place_target(40.0, 30.0)
	await ticks(100)
	check(w.lock_target == null, "alvo fora do cone não trava")

func _mortar() -> void:
	print("== Mortar")
	await setup("vulcan", "mortar", "mines")
	place_target(34.0)
	await ticks(100)
	var a0 = hp(target())
	fire(1, true)
	await ticks(2)
	fire(1, false)
	for i in 200:
		await physics_frame
	check(a0 - hp(target()) > 20.0, "morteiro causa dano em área (%.0f)" % (a0 - hp(target())))
	check(s.player.weapons.ammo[1] == 2, "3 cargas por volta")

func _emp() -> void:
	print("== EMP")
	await setup("vulcan", "emp", "mines", "vulcan_interceptor")
	place_target(10.0)
	await ticks(100)
	var a0 = hp(target())
	fire(1, true)
	await ticks(2)
	fire(1, false)
	await ticks(5)
	check(target().emp_t > 1.5, "alvo com EMP por 2,5 s (%.1f)" % target().emp_t)
	check(a0 - hp(target()) >= 17.0, "dano 18")
	# jogador sob EMP não atira
	s.player.emp_t = 2.0
	var a1 = hp(target())
	await ticks(100)
	s.player.emp_t = 2.0
	fire(0, true)
	await ticks(30)
	fire(0, false)
	check(is_equal_approx(hp(target()), a1), "EMP bloqueia armas")

func _flame() -> void:
	print("== Flamethrower")
	await setup("vulcan", "flamethrower", "mines", "brutus_6x6")
	place_target(7.0)
	await ticks(100)
	var a0 = hp(target())
	fire(1, true)
	await ticks(60)
	fire(1, false)
	check(a0 - hp(target()) > 25.0, "35 DPS em curto alcance (%.0f em 1 s)" % (a0 - hp(target())))
	check(target().burn_t > 0.0, "queimadura (DoT)")
	check(s.player.weapons.fuel < s.player.weapons.fuel_max - 0.8, "gasta combustível (%.1f)" % s.player.weapons.fuel)
	var a1 = hp(target())
	await ticks(60)
	check(hp(target()) < a1, "DoT continua depois de parar")
	place_target(25.0)
	await ticks(100)
	var a2 = hp(target())
	fire(1, true)
	await ticks(40)
	fire(1, false)
	check(is_equal_approx(a2, hp(target())), "fora do alcance não dá dano")

func _mines() -> void:
	print("== Minas")
	await setup("vulcan", "hellfire", "mines")
	fire(2, true)
	await ticks(2)
	fire(2, false)
	check(s.combat.mines.size() == 1 and s.player.weapons.ammo[2] == 3, "planta mina (3 restantes)")
	var mp: Vector3 = s.combat.mines[0]["pos"]
	var t = target()
	t.teleport(Transform3D(s.player.global_transform.basis, mp + Vector3(0, 0.5, 14.0)))   # perto, mas fora do gatilho
	await ticks(100)
	var a0 = hp(t)
	check(s.combat.mines.size() == 1 and is_equal_approx(hp(t), a0), "mina não explode longe")
	t.teleport(Transform3D(s.player.global_transform.basis, mp + Vector3(0, 0.3, 14.0)))
	await ticks(100)
	a0 = hp(t)
	a0 = hp(t)
	t.global_position = mp + Vector3(0, 0.3, 0)
	t.locked = true
	var ymax := 0.0
	for i in 90:
		await physics_frame
		ymax = maxf(ymax, t.global_position.y)
	check(s.combat.mines.size() == 0, "mina explode ao detectar rival")
	check(a0 - hp(t) >= 40.0 or t.dead, "48 de dano (%.0f)" % (a0 - hp(t)))
	check(ymax > mp.y + 1.2, "empurrão vertical (%.1f m)" % (ymax - mp.y))
	# a própria mina não machuca o dono
	fire(2, true)
	await ticks(2)
	fire(2, false)
	await ticks(120)
	check(hp(s.player) == s.player.chassis.armor_max, "dono imune à própria mina")

func _oil() -> void:
	print("== Óleo")
	await setup("vulcan", "hellfire", "oil")
	fire(2, true)
	await ticks(2)
	fire(2, false)
	check(s.combat.oils.size() == 1, "poça criada")
	var op: Vector3 = s.combat.oils[0]["pos"]
	var t = target()
	t.teleport(Transform3D(s.player.global_transform.basis, op + Vector3(0, 0.6, 0)))
	var yaw0 = t.global_transform.basis.get_euler().y
	t.locked = false
	t.in_throttle = 1.0
	t.in_brake = 0.0
	var spun := 0.0
	var prev: float = yaw0
	var oil_seen := false
	for i in 200:
		await physics_frame
		var y = t.global_transform.basis.get_euler().y
		spun += absf(angle_difference(prev, y))
		prev = y
		oil_seen = oil_seen or t.oil_t > 0.0
	check(oil_seen, "alvo na poça perde atrito (oil_t)")
	check(spun > 2.5, "rival roda (%.0f° acumulados)" % rad_to_deg(spun))
	check(s.combat.oils.size() == 1, "poça persiste")
	await ticks(60 * 12)
	check(s.combat.oils.size() == 0, "poça some após 12 s")

func _kill_respawn() -> void:
	print("== Abate / respawn / créditos")
	await setup("vulcan", "hellfire", "mines")
	var cr0: int = int(root.get_node("SaveManager").get_value("credits"))
	var toasts := []
	var cb := func(t, c): toasts.append(t)
	bus.toast.connect(cb)
	var killed := [false]
	var kcb := func(v, k): killed[0] = (v == 1 and k == 0)
	bus.vehicle_killed.connect(kcb)
	var t = target()
	t.chassis.armor = 5.0
	fire(0, true)
	for i in 120:
		await physics_frame
		if t.dead:
			break
	fire(0, false)
	check(t.dead and killed[0], "alvo destruído, abate atribuído ao jogador")
	check(int(root.get_node("SaveManager").get_value("credits")) - cr0 == 3500, "First Blood + Kill = +3.500 Cr")
	check(toasts.any(func(x): return x.begins_with("FIRST BLOOD")), "banner de First Blood")
	var tt := 0
	while t.dead and tt < 300:
		await physics_frame
		tt += 1
	check(abs(tt / 60.0 - 2.0) < 0.2, "respawn em %.2f s (alvo 2,0 s)" % (tt / 60.0))
	await ticks(3)
	check(t.invuln > 1.0 and t.chassis.armor == t.chassis.armor_max, "invulnerável %.1f s e armadura 100%%" % t.invuln)
	var a0 = hp(t)
	fire(0, true)
	await ticks(30)
	fire(0, false)
	check(is_equal_approx(hp(t), a0) or t.invuln <= 0.0, "dano ignorado durante a invulnerabilidade")
	bus.toast.disconnect(cb)
	bus.vehicle_killed.disconnect(kcb)

func _nitro_ram() -> void:
	print("== Nitro + abalroamento / regeneração")
	await setup("vulcan", "hellfire", "mines")
	var pl = s.player
	place_target(14.0)
	await ticks(100)
	var cmd := {"steer": 0.0, "throttle": 1.0, "brake": 0.0, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": false}
	s.driver = func(): return cmd
	var a0 = hp(target())
	await ticks(30)
	cmd["use_propulsion"] = true
	await ticks(2)
	cmd["use_propulsion"] = false
	await ticks(120)
	check(hp(target()) < a0, "nitro causa dano de impacto (%.0f)" % (a0 - hp(target())))
	pl.aero.charges = 1
	pl.aero.regen(1)
	check(pl.aero.charges == 2, "regeneração parcial de propulsão")

func _lap_refill() -> void:
	print("== Recarga por volta")
	await setup("vulcan", "hellfire", "mines")
	var w = s.player.weapons
	w.ammo[1] = 0
	w.ammo[2] = 0
	s.player.aero.charges = 0
	var e = s.director.entries[0]
	e.max_prog = float(s.track.count) - 3.0
	e.prog = e.max_prog
	cmd_go()
	await ticks(200)
	check(e.laps_done >= 1, "volta completada")
	check(w.ammo[1] == 4 and w.ammo[2] == 4 and s.player.aero.charges == s.player.aero.max_charges, "munição pesada/traseira e propulsão recarregadas")

func cmd_go() -> void:
	s.driver = func(): return {"steer": 0.0, "throttle": 1.0, "brake": 0.0, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": false}
