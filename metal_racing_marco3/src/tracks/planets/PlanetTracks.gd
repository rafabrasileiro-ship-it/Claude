class_name PlanetTracks extends RefCounted
## Pistas dos 6 planetas, geradas por harmônicos (circuito estrelado: nunca se auto-intersecta), com trecho reto na largada,
## zonas de superfície, perigos ambientais e (Inferno Prime) trechos sem mureta. `reverse` inverte o sentido da pista.

const SPECS := {
	"chem_vi": {"name": "Chem VI — Complexo Tóxico"},
	"drakonis": {
		"name": "Drakonis — Rios de Lava", "R": 230.0, "n": 30, "half_width": 8.5,
		"harm": [[2, 0.20, 0.6], [3, 0.14, 2.1], [5, 0.06, 1.0]], "elev": [4.0, 2, 0.4], "squash": 0.9,
		"zones": [{"type": "metal", "t0": 0.30, "t1": 0.42, "lat0": -9.0, "lat1": 9.0}],
		"hazards": [
			{"type": "jet", "t": 0.18, "lat": -3.0, "period": 5.0, "phase": 0.0},
			{"type": "jet", "t": 0.18, "lat": 3.5, "period": 5.0, "phase": 2.5},
			{"type": "jet", "t": 0.52, "lat": 0.0, "period": 6.0, "phase": 1.0},
			{"type": "jet", "t": 0.78, "lat": -2.0, "period": 5.5, "phase": 3.0},
		],
	},
	"nho": {
		"name": "Nho — Ponte de Gelo", "R": 250.0, "n": 30, "half_width": 9.0,
		"harm": [[2, 0.14, 1.3], [3, 0.10, 0.2], [4, 0.05, 2.6]], "elev": [3.0, 3, 1.2], "squash": 0.92,
		"zones": [
			{"type": "ice", "t0": 0.12, "t1": 0.24, "lat0": -9.0, "lat1": 9.0},
			{"type": "ice", "t0": 0.50, "t1": 0.58, "lat0": -9.0, "lat1": 0.0},
			{"type": "ice", "t0": 0.80, "t1": 0.90, "lat0": -9.0, "lat1": 9.0},
		],
		"hazards": [{"type": "wind", "t0": 0.34, "t1": 0.46, "accel": 4.0, "phase": 0.0}, {"type": "wind", "t0": 0.66, "t1": 0.76, "accel": 4.5, "phase": 2.0}],
	},
	"bogmire": {
		"name": "Bogmire — Pântano Bioluminescente", "R": 215.0, "n": 30, "half_width": 8.5,
		"harm": [[2, 0.14, 2.4], [3, 0.12, 0.9], [4, 0.05, 1.7]], "elev": [2.0, 2, 2.0], "squash": 0.9,
		"zones": [
			{"type": "mud", "t0": 0.22, "t1": 0.36, "lat0": -9.0, "lat1": 9.0},
			{"type": "mud", "t0": 0.60, "t1": 0.72, "lat0": -9.0, "lat1": 9.0},
			{"type": "acid", "t0": 0.85, "t1": 0.88, "lat0": -4.0, "lat1": 6.0},
		],
		"hazards": [
			{"type": "spore", "t": 0.10, "lat": 2.0}, {"type": "spore", "t": 0.44, "lat": -3.0},
			{"type": "spore", "t": 0.52, "lat": 4.0}, {"type": "spore", "t": 0.80, "lat": -1.0},
		],
	},
	"new_mojave": {
		"name": "New Mojave — Cânions Vermelhos", "R": 270.0, "n": 32, "half_width": 9.0,
		"harm": [[2, 0.15, 0.1], [3, 0.10, 1.4], [5, 0.04, 0.3]], "elev": [6.0, 2, 1.0], "squash": 0.88,
		"zones": [
			{"type": "sand", "t0": 0.15, "t1": 0.30, "lat0": -9.0, "lat1": 9.0},
			{"type": "sand", "t0": 0.62, "t1": 0.74, "lat0": -9.0, "lat1": 9.0},
		],
		"hazards": [{"type": "sandstorm", "period": 45.0, "duration": 16.0}],
	},
	"inferno_prime": {
		"name": "Inferno Prime — Forja Planetária", "R": 285.0, "n": 34, "half_width": 8.5,
		"harm": [[2, 0.18, 2.0], [3, 0.15, 0.4], [4, 0.09, 1.1], [6, 0.04, 2.2]], "elev": [5.0, 3, 0.7], "squash": 0.9,
		"zones": [{"type": "metal", "t0": 0.40, "t1": 0.55, "lat0": -9.0, "lat1": 9.0}],
		"nowall": [[0.28, 0.40], [0.70, 0.82]],
		"hazards": [
			{"type": "jet", "t": 0.20, "lat": 0.0, "period": 4.5, "phase": 0.0},
			{"type": "jet", "t": 0.62, "lat": 2.0, "period": 4.5, "phase": 2.0},
			{"type": "lightning", "interval_min": 6.0, "interval_max": 10.0},
		],
	},
}

static func definition(planet_id: String, reverse := false) -> Dictionary:
	var d: Dictionary
	if planet_id == "chem_vi":
		d = ChemVI.definition()
		d["hazards"] = [{"type": "acid_dps", "dps": 6.0}]
	else:
		d = _generate(SPECS[planet_id])
	d["planet"] = planet_id
	if reverse:
		var pts: Array = d["points"].duplicate()
		var first = pts[0]
		pts.remove_at(0)
		pts.reverse()
		pts.push_front(first)
		d["points"] = pts
		d["zones"] = _mirror_ranges(d.get("zones", []))
		if d.has("nowall"):
			var nw := []
			for r in d["nowall"]:
				nw.append([1.0 - float(r[1]), 1.0 - float(r[0])])
			d["nowall"] = nw
		var hz := []
		for h in d.get("hazards", []):
			var hh: Dictionary = h.duplicate()
			if hh.has("t"):
				hh["t"] = fposmod(1.0 - float(hh["t"]), 1.0)
				hh["lat"] = -float(hh.get("lat", 0.0))
			if hh.has("t0"):
				var a := 1.0 - float(hh["t1"])
				hh["t1"] = 1.0 - float(hh["t0"])
				hh["t0"] = a
			hz.append(hh)
		d["hazards"] = hz
		d["name"] = String(d["name"]) + " (inversa)"
	return d

static func _mirror_ranges(zs: Array) -> Array:
	var out := []
	for z in zs:
		var m: Dictionary = z.duplicate()
		m["t0"] = 1.0 - float(z["t1"])
		m["t1"] = 1.0 - float(z["t0"])
		m["lat0"] = -float(z["lat1"])
		m["lat1"] = -float(z["lat0"])
		out.append(m)
	return out

static func _generate(s: Dictionary) -> Dictionary:
	var n := int(s["n"])
	var R := float(s["R"])
	var pts: Array = []
	for i in n:
		var th := TAU * i / n
		var r := 1.0
		for h in s["harm"]:
			r += 0.7 * float(h[1]) * cos(float(h[0]) * th + float(h[2]))
		var x := R * r * cos(th)
		var z := -R * r * sin(th) * float(s["squash"])
		var e: Array = s["elev"]
		var y := float(e[0]) * (0.5 - 0.5 * cos(float(e[1]) * th + float(e[2]))) * smoothstep(0.0, 6.0, float(i)) * smoothstep(0.0, 6.0, float(n - i))
		pts.append([x, y, z])
	# trecho reto na largada: pontos vizinhos alinhados à tangente do ponto 0
	var p0: Array = pts[0]
	var tz := -1.0           # em θ=0 a tangente aponta para -z
	pts[0] = [p0[0], 0.0, p0[2]]
	pts[1] = [p0[0], 0.0, p0[2] + tz * 45.0]
	pts[n - 1] = [p0[0], 0.0, p0[2] - tz * 45.0]
	return {"name": s["name"], "half_width": s["half_width"], "checkpoints": 8, "points": pts,
		"zones": s.get("zones", []), "hazards": s.get("hazards", []), "nowall": s.get("nowall", [])}
