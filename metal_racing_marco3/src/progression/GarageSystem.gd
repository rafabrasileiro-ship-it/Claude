class_name GarageSystem extends RefCounted
## Garagem: até 3 veículos, 7 subsistemas com Níveis 1–5, custos da tabela do documento e revenda de 70% do valor investido.

static var _eco: Dictionary = {}

static func eco() -> Dictionary:
	if _eco.is_empty():
		_eco = JSON.parse_string(FileAccess.get_file_as_string("res://data/economy.json"))
	return _eco

static func subsystems() -> Array:
	return eco()["subsystems"]

static func _g() -> Dictionary:
	return SaveManager.get_value("garage")

static func _save() -> void:
	SaveManager.save_game()

static func owned() -> Array:
	return _g()["owned"]

static func selected() -> String:
	return String(_g()["selected"])

static func select(id: String) -> void:
	if owned().has(id):
		_g()["selected"] = id
		_save()

static func levels(id: String) -> Dictionary:
	var up: Dictionary = _g()["upgrades"]
	var out := {}
	for s in subsystems():
		out[s["id"]] = int(up.get(id, {}).get(s["id"], 1))
	return out

static func credits() -> int:
	return int(SaveManager.get_value("credits"))

static func add_credits(n: int) -> void:
	SaveManager.set_value("credits", credits() + n)

static func upgrade_cost(sub_id: String, next_level: int) -> int:
	for s in subsystems():
		if s["id"] == sub_id:
			return int(s["costs"][next_level - 2])
	return 0

static func invested(id: String) -> int:
	var total := int(VehicleDatabase.vehicle(id)["cost"])
	var lv := levels(id)
	for s in subsystems():
		for l in range(2, int(lv[s["id"]]) + 1):
			total += int(s["costs"][l - 2])
	return total

static func resale_value(id: String) -> int:
	return int(floor(invested(id) * float(eco()["resale"])))

## "" = ok, senão o motivo da recusa.
static func upgrade(id: String, sub_id: String) -> String:
	if not owned().has(id):
		return "Veículo não pertence à garagem"
	var lv := int(levels(id)[sub_id])
	if lv >= int(eco()["max_level"]):
		return "Nível máximo"
	var cost := upgrade_cost(sub_id, lv + 1)
	if credits() < cost:
		return "Créditos insuficientes"
	var up: Dictionary = _g()["upgrades"]
	if not up.has(id):
		up[id] = {}
	up[id][sub_id] = lv + 1
	SaveManager.set_value("credits", credits() - cost)
	return ""

static func buy(id: String) -> String:
	if owned().has(id):
		return "Já está na garagem"
	if owned().size() >= int(eco()["garage_slots"]):
		return "Garagem cheia (máx. %d) — venda um veículo" % int(eco()["garage_slots"])
	var cost := int(VehicleDatabase.vehicle(id)["cost"])
	if credits() < cost:
		return "Créditos insuficientes"
	owned().append(id)
	SaveManager.set_value("credits", credits() - cost)
	return ""

static func sell(id: String) -> String:
	if not owned().has(id):
		return "Veículo não pertence à garagem"
	if owned().size() <= 1:
		return "Mantenha pelo menos um veículo"
	var back := resale_value(id)
	owned().erase(id)
	_g()["upgrades"].erase(id)
	_g()["loadouts"].erase(id)
	if selected() == id:
		_g()["selected"] = String(owned()[0])
	SaveManager.set_value("credits", credits() + back)
	return ""

static func loadout(id: String) -> Dictionary:
	var lo: Dictionary = _g()["loadouts"]
	if lo.has(id):
		return lo[id]
	return VehicleDatabase.vehicle(id)["loadout"]

static func set_loadout(id: String, lo: Dictionary) -> void:
	_g()["loadouts"][id] = lo
	_save()

## Cópia de vdata com os bônus dos níveis aplicados (Motor, Pneus, Suspensão, Armadura, Freios, Propulsão).
static func apply_upgrades(vdata: Dictionary, lv: Dictionary) -> Dictionary:
	var v: Dictionary = vdata.duplicate(true)
	var e := int(lv.get("engine", 1)) - 1
	v["engine"]["peak_torque"] = float(v["engine"]["peak_torque"]) * (1.0 + 0.07 * e)
	v["engine"]["top_speed_kph"] = float(v["engine"]["top_speed_kph"]) * (1.0 + 0.05 * e)
	var t := int(lv.get("tires", 1)) - 1
	v["tire"]["base_grip"] = float(v["tire"]["base_grip"]) * (1.0 + 0.08 * t)
	v["tire"]["offroad_penalty"] = float(v["tire"]["offroad_penalty"]) * (1.0 - 0.10 * t)
	v["tire"]["ice_traction"] = minf(1.0, float(v["tire"]["ice_traction"]) * (1.0 + 0.10 * t))
	var s := int(lv.get("suspension", 1)) - 1
	v["suspension"]["damping"] = float(v["suspension"]["damping"]) * (1.0 + 0.12 * s)
	v["suspension"]["max_travel"] = float(v["suspension"]["max_travel"]) * (1.0 + 0.06 * s)
	var a := int(lv.get("armor", 1)) - 1
	v["armor_max"] = float(v["armor_max"]) * (1.0 + 0.18 * a)
	v["knockback_resist"] = minf(0.9, float(v["knockback_resist"]) + 0.08 * a)
	var b := int(lv.get("brakes", 1)) - 1
	v["brake"]["brake_force"] = float(v["brake"]["brake_force"]) * (1.0 + 0.10 * b)
	v["brake"]["drift_slip_angle"] = float(v["brake"]["drift_slip_angle"]) * (1.0 - 0.04 * b)
	var p := int(lv.get("propulsion", 1))
	v["aero"]["nitro_impulse"] = float(v["aero"]["nitro_impulse"]) * (1.0 + 0.10 * (p - 1))
	v["aero"]["jump_impulse"] = float(v["aero"]["jump_impulse"]) * (1.0 + 0.10 * (p - 1))
	v["aero"]["propulsion_charges"] = int(v["aero"]["propulsion_charges"]) + (1 if p >= 3 else 0) + (1 if p >= 5 else 0)
	return v

## Bônus de Resfriamento/Munição: -10% de calor por nível e +1 carga nas pesadas/traseiras nos Níveis 3 e 5.
static func weapon_extras(lv: Dictionary) -> Dictionary:
	var c := int(lv.get("cooling", 1))
	return {"heat_mult": 1.0 - 0.10 * (c - 1), "ammo_bonus": (1 if c >= 3 else 0) + (1 if c >= 5 else 0)}
