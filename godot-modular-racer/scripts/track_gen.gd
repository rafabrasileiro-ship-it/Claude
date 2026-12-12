class_name TrackGen
extends RefCounted
## Gera circuitos fechados a partir de pecas modulares sobre uma grade.
## Cada celula do circuito e uma peca: "straight" (reta) ou "curve" (curva de 90 graus).

const CS := 40.0 # tamanho da celula (metros)

static func make_cycle(rng: RandomNumberGenerator, w: int, h: int, growth: int) -> Array[Vector2i]:
	var ox := w / 2 - 1
	var oy := h / 2 - 1
	var cyc: Array[Vector2i] = [Vector2i(ox, oy), Vector2i(ox + 1, oy), Vector2i(ox + 1, oy + 1), Vector2i(ox, oy + 1)]
	var occ := {}
	for c in cyc:
		occ[c] = true
	var done := 0
	var tries := 0
	while done < growth and tries < growth * 40:
		tries += 1
		var n := cyc.size()
		var i := rng.randi_range(0, n - 1)
		var a := cyc[i]
		var b := cyc[(i + 1) % n]
		var e := b - a
		var p := Vector2i(-e.y, e.x)
		if rng.randf() < 0.5:
			p = -p
		var a2 := a + p
		var b2 := b + p
		if not _free(occ, a2, w, h) or not _free(occ, b2, w, h):
			continue
		if i == n - 1:
			cyc.append(a2)
			cyc.append(b2)
		else:
			cyc.insert(i + 1, a2)
			cyc.insert(i + 2, b2)
		occ[a2] = true
		occ[b2] = true
		done += 1
	return cyc

static func _free(occ: Dictionary, c: Vector2i, w: int, h: int) -> bool:
	return c.x >= 0 and c.y >= 0 and c.x < w and c.y < h and not occ.has(c)

static func make_pieces(cyc: Array[Vector2i]) -> Array:
	var out := []
	var n := cyc.size()
	for i in n:
		var c := cyc[i]
		var prev := cyc[(i - 1 + n) % n]
		var nxt := cyc[(i + 1) % n]
		var din := c - prev
		var dout := nxt - c
		out.append({"cell": c, "din": din, "dout": dout, "kind": "straight" if din == dout else "curve"})
	return out

## Sorteia pecas especiais entre as retas: "ramp" (rampa com vao) e "bridge" (ponte em arco).
## Rampa exige retas comuns antes e depois (espaco de corrida e de pouso).
static func assign_specials(pieces: Array, rng: RandomNumberGenerator, max_ramps := 2, max_bridges := 3) -> void:
	var m := pieces.size()
	var order := range(m)
	for i in range(m - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var tmp = order[i]
		order[i] = order[j]
		order[j] = tmp
	var ramps := 0
	for i in order:
		if ramps >= max_ramps:
			break
		if pieces[i]["kind"] != "straight":
			continue
		if pieces[(i - 1 + m) % m]["kind"] == "straight" and pieces[(i + 1) % m]["kind"] == "straight" and rng.randf() < 0.7:
			pieces[i]["kind"] = "ramp"
			ramps += 1
	var bridges := 0
	for i in order:
		if bridges >= max_bridges:
			break
		if pieces[i]["kind"] != "straight":
			continue
		if pieces[(i - 1 + m) % m]["kind"] == "ramp" or pieces[(i + 1) % m]["kind"] == "ramp":
			continue
		if rng.randf() < 0.4:
			pieces[i]["kind"] = "bridge"
			bridges += 1

## Gera waypoints (com altura Y), o tipo de cada segmento e o indice inicial de cada peca.
## Tipos de segmento: 0 pista, 1 rampa, 2 ponte, 3 vao (sem chao).
## Retas: 8 waypoints a cada 5 m. Curvas: 6 waypoints sobre um arco de 90 graus.
static func layout(pieces: Array) -> Dictionary:
	var pts := PackedVector3Array()
	var kinds := PackedByteArray()
	var starts: Array = []
	var h := CS * 0.5
	var ramp_y := [0.0, 0.0, 0.0, 0.8, 1.6, 1.6, 0.0, 0.0]
	var ramp_k := [0, 0, 1, 1, 3, 3, 0, 0]
	for pc in pieces:
		starts.append(pts.size())
		var din := Vector2(pc["din"])
		var dout := Vector2(pc["dout"])
		var center := Vector2(pc["cell"]) * CS
		var kind: String = pc["kind"]
		if kind == "curve":
			var k := center - din * h + dout * h
			for s in 6:
				var t := float(s) / 6.0 * PI * 0.5
				var q := k + (-dout * cos(t) + din * sin(t)) * h
				pts.append(Vector3(q.x, 0, q.y))
				kinds.append(0)
		else:
			var e := center - din * h
			for s in 8:
				var q := e + din * (5.0 * s)
				var y := 0.0
				var sk := 0
				if kind == "ramp":
					y = ramp_y[s]
					sk = ramp_k[s]
				elif kind == "bridge":
					y = 2.0 * sin(PI * 5.0 * s / CS)
					sk = 2
				pts.append(Vector3(q.x, y, q.y))
				kinds.append(sk)
	return {"pts": pts, "kinds": kinds, "starts": starts}

static func validate(cyc: Array[Vector2i]) -> bool:
	var seen := {}
	var n := cyc.size()
	if n < 4:
		return false
	for i in n:
		if seen.has(cyc[i]):
			return false
		seen[cyc[i]] = true
		var d := cyc[(i + 1) % n] - cyc[i]
		if abs(d.x) + abs(d.y) != 1:
			return false
	return true
