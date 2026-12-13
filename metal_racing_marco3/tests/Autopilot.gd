class_name Autopilot extends RefCounted
## Piloto automático dos testes: usa o mesmo AIController (sem armas e sem rubber banding) para dirigir o jogador.

var ai: AIController
var use_prop := false
var mu_lat: float = 0.6:
	set(v):
		mu_lat = v
		ai.mu_lat = v

func _init(race) -> void:
	ai = AIController.new(race.player, race.director.entries[0], race.track, race.detector, race.combat, race.director, {"skill": 0.97, "weapons": false, "rubber": false})

func drive() -> Dictionary:
	var d := ai.drive()
	if not use_prop:
		d["use_propulsion"] = false
	return d
