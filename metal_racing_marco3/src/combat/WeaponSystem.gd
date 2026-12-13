class_name WeaponSystem extends Node
## Gerencia os 3 slots táticos do veículo: primária (barra de calor / recarga), pesada (munição por volta) e
## traseira (minas / óleo). A propulsão (3B: nitro/jump) fica no AeroPropulsionModule do veículo.

var vehicle: VehicleController
var combat = null
var defs: Array[Dictionary] = []       # [primária, pesada, traseira]
var heat := 0.0
var overheat_t := 0.0
var cd := [0.0, 0.0, 0.0]
var ammo := [0, 0, 0]
var ammo_max := [0, 0, 0]
var fuel := 0.0
var fuel_max := 0.0
var heat_mult := 1.0
var ammo_bonus := 0
var lock_target: VehicleController = null
var _prev := [false, false, false]
var _flame_accum := 0.0

func setup(v: VehicleController, c, loadout: Dictionary, heat_multiplier: float, extra_ammo := 0) -> void:
	vehicle = v
	combat = c
	heat_mult = heat_multiplier
	ammo_bonus = extra_ammo
	defs = [WeaponDatabase.weapon(String(loadout["primary"])), WeaponDatabase.weapon(String(loadout["heavy"])), WeaponDatabase.weapon(String(loadout["rear"]))]
	refill_lap()

func refill_lap() -> void:
	for i in [1, 2]:
		ammo_max[i] = int(defs[i].get("ammo", 0)) + (ammo_bonus if int(defs[i].get("ammo", 0)) > 0 else 0)
		ammo[i] = ammo_max[i]
	fuel_max = float(defs[1].get("fuel", 0.0))
	fuel = fuel_max

func blocked() -> bool:
	return vehicle.dead or vehicle.locked or vehicle.emp_t > 0.0

func heat_fraction() -> float:
	return heat

## Fração de recarga da primária (railgun): 1 = pronta.
func charge_fraction() -> float:
	if String(defs[0]["kind"]) == "hitscan":
		return 1.0 - clampf(float(cd[0]) / float(defs[0]["recharge"]), 0.0, 1.0)
	return 1.0

func count_text(slot: int) -> String:
	if slot == 1 and String(defs[1]["kind"]) == "flame":
		return "%d" % int(ceil(fuel))
	return "%d" % int(ammo[slot])

func has_ammo(slot: int) -> bool:
	if slot == 1 and String(defs[1]["kind"]) == "flame":
		return fuel > 0.0
	return int(ammo[slot]) > 0

func _physics_process(dt: float) -> void:
	if vehicle == null or combat == null:
		return
	for i in 3:
		cd[i] = maxf(0.0, float(cd[i]) - dt)
	var fire: Array = vehicle.in_fire
	var can := not blocked()
	# --- slot 1: primária
	var d0: Dictionary = defs[0]
	if overheat_t > 0.0:
		overheat_t -= dt
		if overheat_t <= 0.0:
			heat = 0.4
	if can and bool(fire[0]) and overheat_t <= 0.0 and float(cd[0]) <= 0.0:
		if String(d0["kind"]) == "hitscan":
			combat.fire_hitscan(vehicle, d0)
			cd[0] = float(d0["recharge"])
		else:
			combat.fire_bullet(vehicle, d0)
			cd[0] = 1.0 / float(d0["rate"])
			heat += float(d0["heat_per_shot"]) * heat_mult
			if heat >= 1.0:
				heat = 1.0
				overheat_t = 2.2
				EventBus.toast.emit("SUPERAQUECEU!", Color(1.0, 0.3, 0.2))
	if not (bool(fire[0]) and can) and overheat_t <= 0.0 and String(d0["kind"]) != "hitscan":
		heat = maxf(0.0, heat - float(d0.get("cool_rate", 0.3)) * dt)
	# --- slot 2: pesada
	var d1: Dictionary = defs[1]
	var k1 := String(d1["kind"])
	lock_target = null
	if k1 == "missile":
		lock_target = combat.find_lock(vehicle, float(d1["lock_cone_deg"]), float(d1["lock_range"]))
	if k1 == "flame":
		if can and bool(fire[1]) and fuel > 0.0:
			fuel = maxf(0.0, fuel - dt)
			combat.flame(vehicle, d1, dt)
	elif can and bool(fire[1]) and not _prev[1] and float(cd[1]) <= 0.0 and int(ammo[1]) > 0:
		ammo[1] = int(ammo[1]) - 1
		cd[1] = float(d1.get("cooldown", 0.5))
		match k1:
			"missile": combat.fire_missile(vehicle, d1, lock_target)
			"mortar": combat.fire_mortar(vehicle, d1)
			"emp": combat.emp(vehicle, d1)
	# --- slot 3A: traseira
	var d2: Dictionary = defs[2]
	if can and bool(fire[2]) and not _prev[2] and float(cd[2]) <= 0.0 and int(ammo[2]) > 0:
		ammo[2] = int(ammo[2]) - 1
		cd[2] = float(d2.get("cooldown", 0.5))
		if String(d2["kind"]) == "mine":
			combat.plant_mine(vehicle, d2)
		else:
			combat.drop_oil(vehicle, d2)
	for i in 3:
		_prev[i] = bool(fire[i])
