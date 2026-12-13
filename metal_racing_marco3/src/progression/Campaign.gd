class_name Campaign extends RefCounted
## Campanha: 6 planetas × 2 divisões. Divisão B = 4 corridas; Divisão A = 4 corridas + Final Planetária.
## Pontos por corrida: 400/300/200/100. Abrir A exige B completa com 1.000 pts; o próximo planeta exige A completa com 1.300 pts.

const PLANETS := ["chem_vi", "drakonis", "nho", "bogmire", "new_mojave", "inferno_prime"]
const RIVALS := {
	"chem_vi": ["marauder", "dirt_devil", "swamp_rat"],
	"drakonis": ["brutus_6x6", "marauder", "vulcan_interceptor"],
	"nho": ["frostbite", "marauder", "vulcan_interceptor"],
	"bogmire": ["swamp_rat", "brutus_6x6", "frostbite"],
	"new_mojave": ["swamp_rat", "vulcan_interceptor", "marauder"],
	"inferno_prime": ["havoc_x1", "brutus_6x6", "vulcan_interceptor"],
}

static func _c() -> Dictionary:
	return SaveManager.get_value("campaign")

static func planet_index(id: String) -> int:
	return PLANETS.find(id)

static func unlocked_planets() -> int:
	return int(_c()["unlocked_planets"])

static func is_planet_unlocked(id: String) -> bool:
	return planet_index(id) < unlocked_planets()

static func progress(planet_id: String) -> Dictionary:
	var p: Dictionary = _c()["progress"]
	if not p.has(planet_id):
		p[planet_id] = {"b_done": 0, "b_pts": 0, "a_done": 0, "a_pts": 0}
	return p[planet_id]

static func race_count(division: String) -> int:
	return 4 if division == "B" else 5

static func division_open(planet_id: String, division: String) -> bool:
	if not is_planet_unlocked(planet_id):
		return false
	if division == "B":
		return true
	var pr := progress(planet_id)
	return int(pr["b_done"]) >= 4 and int(pr["b_pts"]) >= int(GarageSystem.eco()["unlock_division_a"])

static func done(planet_id: String, division: String) -> int:
	return int(progress(planet_id)["%s_done" % division.to_lower()])

static func points(planet_id: String, division: String) -> int:
	return int(progress(planet_id)["%s_pts" % division.to_lower()])

static func is_complete(planet_id: String, division: String) -> bool:
	return done(planet_id, division) >= race_count(division)

## Divisão encerrada sem os pontos mínimos: permite recomeçar.
static func needs_reset(planet_id: String, division: String) -> bool:
	if not is_complete(planet_id, division):
		return false
	var need := int(GarageSystem.eco()["unlock_division_a"] if division == "B" else GarageSystem.eco()["unlock_next_planet"])
	return points(planet_id, division) < need

static func reset_division(planet_id: String, division: String) -> void:
	var pr := progress(planet_id)
	pr["%s_done" % division.to_lower()] = 0
	pr["%s_pts" % division.to_lower()] = 0
	SaveManager.save_game()

## Parâmetros da próxima corrida da divisão (índice = corridas já feitas).
static func race_params(planet_id: String, division: String, index: int) -> Dictionary:
	var pi := planet_index(planet_id)
	var final := division == "A" and index == 4
	var diff := 0.80 + 0.018 * pi + (0.045 if division == "A" else 0.0) + 0.012 * index + (0.02 if final else 0.0)
	diff = minf(diff, 0.985)
	var ids: Array = RIVALS[planet_id]
	return {
		"planet_id": planet_id, "division": division, "index": index, "final": final,
		"laps": 5 if final else 3, "reverse": index % 2 == 1,
		"difficulty": diff, "rivals": ids,
		"title": ("FINAL PLANETÁRIA" if final else "Corrida %d/%d" % [index + 1, race_count(division)]),
	}

## Registra o resultado de uma corrida de campanha. Retorna os pontos ganhos.
static func record(planet_id: String, division: String, index: int, place: int) -> int:
	var pr := progress(planet_id)
	var key := division.to_lower()
	if int(pr["%s_done" % key]) != index or index >= race_count(division):
		return 0                       # repetição de corrida já concluída: sem pontos
	var pts := int(GarageSystem.eco()["race_points"][clampi(place - 1, 0, 3)])
	pr["%s_pts" % key] = int(pr["%s_pts" % key]) + pts
	pr["%s_done" % key] = index + 1
	if division == "A" and is_complete(planet_id, "A") and points(planet_id, "A") >= int(GarageSystem.eco()["unlock_next_planet"]):
		var c := _c()
		c["unlocked_planets"] = maxi(int(c["unlocked_planets"]), planet_index(planet_id) + 2)
	SaveManager.save_game()
	return pts

static func has_next(planet_id: String, division: String) -> bool:
	return not is_complete(planet_id, division)
