class_name EngineModule extends RefCounted
## Módulo 2 — motor: curva de torque por rotação, velocidade máxima e penalidade térmica do planeta.

var peak_torque := 400.0
var max_rpm := 7000.0
var idle_rpm := 900.0
var top_speed_kph := 150.0
var heat_tolerance := 0.5
var thermal_factor := 1.0

func setup(d: Dictionary, planet: Dictionary) -> void:
	peak_torque = float(d["peak_torque"])
	max_rpm = float(d["max_rpm"])
	idle_rpm = float(d["idle_rpm"])
	top_speed_kph = float(d["top_speed_kph"])
	heat_tolerance = float(d["heat_tolerance"])
	# planetas quentes (Drakonis / Inferno Prime) tiram torque de motores com pouca tolerância
	thermal_factor = 1.0 - float(planet.get("heat_penalty", 0.0)) * (1.0 - heat_tolerance)

## Torque (N·m) à rotação dada: sobe até ~55% da rotação máxima e cai até o limitador.
func sample_torque(rpm: float) -> float:
	var x := clampf(rpm / max_rpm, 0.0, 1.1)
	var n: float
	if x < 0.55:
		n = 0.45 + 0.55 * sin(x / 0.55 * PI * 0.5)
	else:
		n = 1.0 - 0.65 * pow((x - 0.55) / 0.45, 1.6)
	if x >= 1.0:
		n *= maxf(0.0, 1.0 - (x - 1.0) * 20.0)
	return peak_torque * maxf(n, 0.0) * thermal_factor

## Fator 1 → 0 perto da velocidade máxima (limitador suave).
func governor(speed_ms: float, top_ms: float) -> float:
	var r := speed_ms / maxf(top_ms, 0.1)
	return 1.0 - smoothstep(0.92, 1.0, r)

func top_speed_ms() -> float:
	return top_speed_kph / 3.6
