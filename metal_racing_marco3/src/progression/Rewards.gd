class_name Rewards extends RefCounted
## Premiação de corrida (× tier do planeta) e pontos de campeonato.

## place: 1..4. Retorna {credits, points, lines: [String]}.
static func compute(tier: float, place: int, fastest_lap: bool, deaths: int) -> Dictionary:
	var e := GarageSystem.eco()
	var idx := clampi(place - 1, 0, 3)
	var cr := int(float(e["race_prize"][idx]) * tier)
	var lines: Array = ["%dº lugar: %d Cr" % [place, cr]]
	if fastest_lap:
		var b := int(float(e["fastest_lap"]) * tier)
		cr += b
		lines.append("Volta mais rápida: +%d Cr" % b)
	if deaths == 0:
		var n := int(float(e["no_death"]) * tier)
		cr += n
		lines.append("Corrida sem morrer: +%d Cr" % n)
	return {"credits": cr, "points": int(e["race_points"][idx]), "lines": lines}
