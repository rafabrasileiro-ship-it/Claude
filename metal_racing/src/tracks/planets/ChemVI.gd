class_name ChemVI extends RefCounted
## Pista de teste do Marco 1 — Chem VI (complexo industrial tóxico). Circuito fechado de ~1,2 km com colina suave, retão, S e grampo.

static func definition() -> Dictionary:
	return {
		"name": "Chem VI — Circuito de Teste",
		"half_width": 8.0,
		"checkpoints": 8,
		"points": [
			[0, 0, 0], [70, 0, 0], [140, 0, -20], [200, 0, -55], [235, 1.5, -115], [235, 3.0, -185],
			[200, 3.0, -240], [140, 1.0, -265], [80, 0, -255], [40, 0, -215], [-5, 0, -190],
			[-55, 0, -205], [-105, 0, -175], [-125, 0, -115], [-115, 0, -55], [-80, 0, 0], [-40, 0, 0],
		],
		"zones": [
			{"type": "acid", "t0": 0.14, "t1": 0.16, "lat0": -5.5, "lat1": 1.5},
			{"type": "acid", "t0": 0.62, "t1": 0.645, "lat0": -2.0, "lat1": 6.0},
			{"type": "metal", "t0": 0.30, "t1": 0.40, "lat0": -8.0, "lat1": 8.0},
		],
	}
