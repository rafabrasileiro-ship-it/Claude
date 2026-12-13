class_name ChassisModule extends RefCounted
## Módulo 1 — chassi: massa, centro de massa, integridade estrutural e resistência a knockback.

var mass_kg := 1200.0
var armor_max := 100.0
var armor := 100.0
var center_of_mass := Vector3(0, -0.25, 0)
var knockback_resist := 0.0

func setup(d: Dictionary) -> void:
	mass_kg = float(d["mass_kg"])
	armor_max = float(d["armor_max"])
	armor = armor_max
	var c: Array = d["center_of_mass"]
	center_of_mass = Vector3(c[0], c[1], c[2])
	knockback_resist = float(d["knockback_resist"])

## Retorna true se o veículo foi destruído por este dano.
func apply_damage(amount: float) -> bool:
	armor = maxf(0.0, armor - amount)
	return armor <= 0.0

func knockback_scale() -> float:
	return 1.0 - knockback_resist

func armor_fraction() -> float:
	return armor / armor_max

func restore() -> void:
	armor = armor_max
