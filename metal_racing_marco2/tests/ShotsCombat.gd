extends SceneTree
## Capturas reais do combate (xvfb + lavapipe): uma imagem por arma. Uso: ... -s tests/ShotsCombat.gd -- saida_dir

var outdir := "/tmp"
var gm: Node
var race = null

func _shot(name: String) -> void:
	await process_frame
	await process_frame
	root.get_texture().get_image().save_png("%s/%s.png" % [outdir, name])

func _race(chassis: String, lo: Dictionary) -> void:
	gm.start_race(chassis, "chem_vi", 4, lo)
	await process_frame
	race = gm.current
	race.pilots.clear()
	race.driver = func(): return {"steer": 0.0, "throttle": 0.0, "brake": 0.0, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": false}
	while race.director.phase == 0:
		await physics_frame
	for d in race.drones:
		d.chassis.armor_max = 3000.0
		d.chassis.armor = 3000.0
	_place(0, 16.0, -7.0)
	_place(1, 26.0, -12.0)
	_place(2, 8.0, -10.0)
	for i in 100: await physics_frame

func _place(k: int, dist: float, lat: float) -> void:
	var pl = race.player
	var d = race.drones[k]
	d.teleport(Transform3D(pl.global_transform.basis, pl.global_position + (-pl.global_transform.basis.z) * dist + pl.global_transform.basis.x * lat + Vector3(0, 0.2, 0)))
	d.locked = true

func _fire(i: int, on: bool) -> void:
	var a := [false, false, false]
	a[i] = on
	race.driver = func(): return {"steer": 0.0, "throttle": 0.0, "brake": 0.0, "fire_primary": a[0], "fire_heavy": a[1], "fire_rear": a[2], "use_propulsion": false}

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() > 0: outdir = args[0]
	root.size = Vector2i(1280, 576)
	gm = root.get_node("GameManager")
	var main = load("res://scenes/Main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	await _shot("c01_menu")
	await _race("dirt_devil", {"primary": "vulcan", "heavy": "hellfire", "rear": "mines"})
	_fire(0, true)
	for i in 30: await physics_frame
	await _shot("c02_vulcan")
	_fire(0, false)
	_fire(1, true)
	for i in 3: await physics_frame
	_fire(1, false)
	for i in 14: await physics_frame
	await _shot("c03_hellfire_voo")
	for i in 40: await physics_frame
	await _shot("c04_hellfire_explosao")
	await _race("marauder", {"primary": "plasma", "heavy": "mortar", "rear": "oil"})
	_fire(0, true)
	for i in 20: await physics_frame
	await _shot("c05_plasma")
	_fire(1, true)
	for i in 3: await physics_frame
	_fire(1, false)
	for i in 70: await physics_frame
	await _shot("c06_morteiro")
	await _race("brutus_6x6", {"primary": "railgun", "heavy": "flamethrower", "rear": "mines"})
	_place(0, 7.0, -4.0)
	for i in 100: await physics_frame
	_fire(1, true)
	for i in 25: await physics_frame
	await _shot("c07_chamas")
	_fire(1, false)
	await _race("havoc_x1", {"primary": "railgun", "heavy": "emp", "rear": "oil"})
	_fire(0, true)
	for i in 4: await physics_frame
	await _shot("c08_railgun")
	_fire(0, false)
	_place(0, 6.0, -5.0)
	for i in 100: await physics_frame
	_fire(1, true)
	for i in 5: await physics_frame
	_fire(1, false)
	for i in 12: await physics_frame
	await _shot("c09_emp")
	race.drones[0].chassis.armor = 2.0
	_fire(0, true)
	for i in 30: await physics_frame
	await _shot("c10_destruicao")
	quit()
