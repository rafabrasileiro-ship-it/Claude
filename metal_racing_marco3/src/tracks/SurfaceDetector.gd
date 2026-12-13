class_name SurfaceDetector extends RefCounted
## Mapeamento rápido do terreno sob cada roda (asfalto, metal, ácido, terra fora da pista...).

var track: TrackData
var planet_grip := 1.0

func _init(t: TrackData, grip: float = 1.0) -> void:
	track = t
	planet_grip = grip

## Retorna {surface, grip, offroad}. hint = índice da spline da última consulta (acelera a busca).
func get_surface_at(pos: Vector3, hint: int = -1) -> Dictionary:
	var pr := track.project(pos, hint, 16)
	var lat: float = pr["lateral"]
	var surface := Constants.Surface.ASPHALT
	var offroad := false
	if absf(lat) > track.half_width:
		surface = Constants.Surface.DIRT
		offroad = true
	else:
		var frac := float(pr["idx"]) / track.count
		for z in track.zones:
			if frac >= float(z["t0"]) and frac <= float(z["t1"]) and lat >= float(z["lat0"]) and lat <= float(z["lat1"]):
				surface = _type_of(String(z["type"]))
				break
	return {
		"surface": surface,
		"grip": float(Constants.SURFACE_GRIP[surface]) * planet_grip,
		"offroad": offroad,
		"idx": pr["idx"],
	}

static func _type_of(name: String) -> int:
	match name:
		"acid": return Constants.Surface.ACID
		"metal": return Constants.Surface.METAL
		"ice": return Constants.Surface.ICE
		"mud": return Constants.Surface.MUD
		"sand": return Constants.Surface.SAND
		"dirt": return Constants.Surface.DIRT
	return Constants.Surface.ASPHALT
