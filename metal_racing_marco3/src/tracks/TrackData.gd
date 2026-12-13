class_name TrackData extends RefCounted
## Dados amostrados da pista (spline fechada): centro, tangente, direita, curvatura e perfil de velocidade da linha ideal.

var name := ""
var half_width := 8.0
var count := 0
var length := 0.0
var spacing := 2.5
var points := PackedVector3Array()
var tangents := PackedVector3Array()      # horizontais, normalizadas
var rights := PackedVector3Array()
var curvature := PackedFloat32Array()     # 1/raio (m⁻¹), com sinal (+ = curva à direita)
var checkpoints := PackedInt32Array()     # índices; o 0 é a linha de largada/chegada
var zones: Array = []                     # [{type, t0, t1, lat0, lat1}]
var min_y := 0.0
var hazards: Array = []
var nowall: Array = []                    # [[t0, t1]] trechos sem mureta
var planet_id := "chem_vi"

func has_wall(i: int) -> bool:
	var f := float(i) / count
	for r in nowall:
		if f >= float(r[0]) and f <= float(r[1]):
			return false
	return true

## Índice da spline para uma fração 0..1 da volta.
func index_at(frac: float) -> int:
	return wrap_index(int(round(frac * count)))

func wrap_index(i: int) -> int:
	return ((i % count) + count) % count

## Projeta a posição na spline. hint < 0 faz busca completa; senão, janela de ±window amostras.
func project(pos: Vector3, hint: int = -1, window: int = 24) -> Dictionary:
	var best := 0
	var bd := INF
	if hint < 0:
		for i in count:
			var d := (pos.x - points[i].x) * (pos.x - points[i].x) + (pos.z - points[i].z) * (pos.z - points[i].z)
			if d < bd:
				bd = d; best = i
	else:
		for k in range(-window, window + 1):
			var i := wrap_index(hint + k)
			var d := (pos.x - points[i].x) * (pos.x - points[i].x) + (pos.z - points[i].z) * (pos.z - points[i].z)
			if d < bd:
				bd = d; best = i
	var dx := pos.x - points[best].x
	var dz := pos.z - points[best].z
	var t := tangents[best]
	var r := rights[best]
	return {
		"idx": best,
		"along": (dx * t.x + dz * t.z) / spacing,          # fração de amostra à frente do índice
		"lateral": dx * r.x + dz * r.z,                    # + = lado direito
		"dist": sqrt(bd),
	}

func heading_basis(i: int) -> Basis:
	var t := tangents[wrap_index(i)]
	return Basis.looking_at(t, Vector3.UP)

func point_at(i: int) -> Vector3:
	return points[wrap_index(i)]
