class_name TransmissionModule extends RefCounted
## Módulo 3 — transmissão automática de 5 marchas com corte de torque na troca e redução em subidas/lama.

var ratios: Array = [3.5, 2.3, 1.65, 1.2, 0.8]
var reverse_ratio := 3.0
var final_drive := 7.0
var shift_rpm_up := 6200.0
var shift_rpm_down := 2600.0
var shift_time := 0.16
var gear := 1                  # 1..5 (marcha à frente)
var reverse := false
var shift_timer := 0.0

func setup(d: Dictionary) -> void:
	ratios = d["gear_ratios"]
	reverse_ratio = float(d["reverse_ratio"])
	final_drive = float(d["final_drive"])
	shift_rpm_up = float(d["shift_rpm_up"])
	shift_rpm_down = float(d["shift_rpm_down"])

func total_ratio() -> float:
	if reverse:
		return reverse_ratio * final_drive
	return float(ratios[gear - 1]) * final_drive

## wheel_rpm_abs: rotação média das rodas motrizes; load: 0..1 (subida íngreme, lama) segura a marcha por mais tempo.
func update(dt: float, wheel_rpm_abs: float, throttle: float, load: float) -> void:
	shift_timer = maxf(0.0, shift_timer - dt)
	if shift_timer > 0.0 or reverse:
		return
	var rpm := wheel_rpm_abs * total_ratio()
	var up_rpm := shift_rpm_up * (1.0 - 0.12 * load)
	var down_rpm := shift_rpm_down + 1200.0 * load
	if gear < ratios.size() and rpm > up_rpm and throttle > 0.2:
		gear += 1
		shift_timer = shift_time
	elif gear > 1 and rpm < down_rpm:
		gear -= 1
		shift_timer = shift_time * 0.5

func torque_cut() -> float:
	return 0.0 if shift_timer > 0.0 else 1.0

func reset() -> void:
	gear = 1
	reverse = false
	shift_timer = 0.0
