class_name BrakeDriftModule extends RefCounted
## Módulo 6 — freios e drift: frenagem progressiva e transição suave para derrapagem controlada.

var brake_force := 15000.0
var drift_slip_angle := 0.45
var drift_recovery_rate := 2.0
var drift := 0.0                 # 0 = aderido, 1 = derrapagem plena
var is_drifting := false

func setup(d: Dictionary) -> void:
	brake_force = float(d["brake_force"])
	drift_slip_angle = float(d["drift_slip_angle"])
	drift_recovery_rate = float(d["drift_recovery_rate"])

## steer: -1..1; brake: 0..1; speed: m/s
func update(dt: float, steer: float, brake: float, speed: float) -> void:
	var want := brake > 0.3 and absf(steer) > 0.35 and speed > 12.0
	if want:
		drift = minf(1.0, drift + dt * 4.0)
	else:
		drift = maxf(0.0, drift - dt * drift_recovery_rate)
	is_drifting = drift > 0.35

func rear_lateral_scale() -> float:
	return lerpf(1.0, 0.32, drift)

func front_lateral_scale() -> float:
	return lerpf(1.0, 0.8, drift)

func reset() -> void:
	drift = 0.0
	is_drifting = false
