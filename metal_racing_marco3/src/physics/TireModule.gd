class_name TireModule extends RefCounted
## Módulo 5 — pneus: círculo de atrito (modelo arcade simplificado, estilo Pacejka) × coeficiente do terreno.

var base_grip := 1.0
var lateral_grip := 0.9
var offroad_penalty := 0.4
var ice_traction := 0.5
const LAT_STIFF := 0.45
const ROLLING := 0.015

func setup(d: Dictionary) -> void:
	base_grip = float(d["base_grip"])
	lateral_grip = float(d["lateral_grip"])
	offroad_penalty = float(d["offroad_penalty"])
	ice_traction = float(d["ice_traction"])

## Multiplicador de aderência do veículo para uma superfície.
func surface_multiplier(surface: int, table_grip: float) -> float:
	match surface:
		Constants.Surface.DIRT, Constants.Surface.MUD, Constants.Surface.SAND:
			return table_grip * (1.0 - offroad_penalty * 0.5) + 0.0
		Constants.Surface.ICE:
			return maxf(table_grip, ice_traction * 0.6)
	return table_grip

## Força (N) no ponto de contato. A lateral tem prioridade; o que sobra do círculo de atrito vai para a longitudinal.
func compute(fwd: Vector3, right: Vector3, pvel: Vector3, load_n: float, drive_f: float, brake_f: float,
		grip: float, lat_scale: float, wheel_mass: float, dt: float) -> Vector3:
	var vlong := pvel.dot(fwd)
	var vlat := pvel.dot(right)
	var limit := base_grip * grip * load_n
	var fx := drive_f
	if brake_f > 0.0:
		fx -= signf(vlong) * minf(brake_f, absf(vlong) * wheel_mass / dt)
	fx -= vlong * ROLLING * wheel_mass
	var fy := -vlat * wheel_mass / dt * clampf(lateral_grip * lat_scale, 0.0, 1.0) * LAT_STIFF
	fy = clampf(fy, -limit, limit)
	var fx_max := sqrt(maxf(0.0, limit * limit - fy * fy))
	fx = clampf(fx, -fx_max, fx_max)
	return fwd * fx + right * fy
