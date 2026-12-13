class_name AeroPropulsionModule extends RefCounted
## Módulo 7 — aerodinâmica e propulsão: arrasto, downforce, Nitro Boost ou Jump Jets (cargas renovadas por volta).

const NITRO_TIME := 1.8
const NITRO_SPEED_BONUS := 0.45

var drag_coeff := 0.8
var downforce_coeff := 0.5
var nitro_impulse := 6000.0      # força extra (N) durante o nitro
var jump_impulse := 9000.0       # impulso vertical (N·s) do Jump Jet
var kind := "nitro"
var max_charges := 3
var charges := 3
var nitro_t := 0.0
var cooldown := 0.0

func setup(d: Dictionary) -> void:
	drag_coeff = float(d["drag_coeff"])
	downforce_coeff = float(d["downforce_coeff"])
	nitro_impulse = float(d["nitro_impulse"])
	jump_impulse = float(d["jump_impulse"])
	kind = String(d["propulsion"])
	max_charges = int(d["propulsion_charges"])
	charges = max_charges

func update(dt: float) -> void:
	nitro_t = maxf(0.0, nitro_t - dt)
	cooldown = maxf(0.0, cooldown - dt)

func regen(n: int) -> void:
	charges = mini(charges + n, max_charges)

func refill() -> void:
	charges = max_charges

func nitro_active() -> bool:
	return nitro_t > 0.0

## Tenta acionar a propulsão. Retorna "nitro", "jump" ou "" (sem carga).
func try_use() -> String:
	if charges <= 0 or cooldown > 0.0:
		return ""
	if kind == "nitro":
		if nitro_t > 0.0:
			return ""
		charges -= 1
		nitro_t = NITRO_TIME
		return "nitro"
	charges -= 1
	cooldown = 0.8
	return "jump"

func speed_bonus() -> float:
	return NITRO_SPEED_BONUS if nitro_t > 0.0 else 0.0

## Arrasto + downforce (N), em coordenadas do mundo.
func air_forces(vel: Vector3, up: Vector3, mass: float, gravity: float) -> Vector3:
	var sp2 := vel.length_squared()
	var f := Vector3.ZERO
	if sp2 > 0.01:
		f -= vel.normalized() * drag_coeff * sp2
	var df := minf(downforce_coeff * sp2, mass * gravity * 1.2)
	f -= up * df
	return f
