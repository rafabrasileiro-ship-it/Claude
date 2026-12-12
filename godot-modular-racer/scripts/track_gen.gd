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

static func centerline(pieces: Array, straight_steps := 5, arc_steps := 10) -> PackedVector3Array:
	var pts := PackedVector3Array()
	var h := CS * 0.5
	for pc in pieces:
		var din := Vector2(pc["din"])
		var dout := Vector2(pc["dout"])
		var center := Vector2(pc["cell"]) * CS
		if pc["kind"] == "straight":
			var e := center - din * h
			for s in straight_steps:
				var q := e + din * (CS * float(s) / straight_steps)
				pts.append(Vector3(q.x, 0, q.y))
		else:
			var k := center - din * h + dout * h
			for s in arc_steps:
				var t := float(s) / arc_steps * PI * 0.5
				var q := k + (-dout * cos(t) + din * sin(t)) * h
				pts.append(Vector3(q.x, 0, q.y))
	return pts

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
