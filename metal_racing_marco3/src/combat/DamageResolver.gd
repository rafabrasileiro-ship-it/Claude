class_name DamageResolver extends RefCounted
## Resolve dano, armadura, knockback e atribuição de abates. Concede créditos ao jogador (Kill +1.500 Cr, First Blood +2.000 Cr).

const KILL_CREDITS := 1500
const FIRST_BLOOD_CREDITS := 2000

var combat = null
var first_blood_done := false
var deaths := {}
var kills := {}                 # id -> abates
var credits_earned := 0

func _init(c) -> void:
	combat = c

## Aplica dano. Retorna true se o dano foi efetivamente aplicado (não estava invulnerável nem morto).
func apply(victim: VehicleController, amount: float, attacker_id: int, kind: String, impulse := Vector3.ZERO) -> bool:
	if victim == null or victim.dead or victim.invuln > 0.0 or amount <= 0.0:
		return false
	if impulse != Vector3.ZERO:
		victim.apply_central_impulse(impulse * victim.chassis.knockback_scale())
	victim.last_attacker = attacker_id
	var destroyed := victim.chassis.apply_damage(amount)
	if victim.vehicle_id == 0:
		EventBus.camera_shake.emit(0.22 if not destroyed else 0.6, 220)
	if destroyed:
		_kill(victim, attacker_id)
	return true

func _kill(victim: VehicleController, attacker_id: int) -> void:
	victim.die()
	deaths[victim.vehicle_id] = int(deaths.get(victim.vehicle_id, 0)) + 1
	combat.explode_visual(victim.global_position + Vector3(0, 0.6, 0), 4.5)
	combat.debris(victim.global_position)
	EventBus.vehicle_killed.emit(victim.vehicle_id, attacker_id)
	if attacker_id >= 0 and attacker_id != victim.vehicle_id:
		kills[attacker_id] = int(kills.get(attacker_id, 0)) + 1
		var a: VehicleController = combat.by_id(attacker_id)
		if a != null:
			a.aero.regen(1)
		if attacker_id == 0:
			var tier := float(combat.tier)
			var cr := int(KILL_CREDITS * tier)
			var msg := "KILL  +%d Cr" % cr
			if not first_blood_done:
				cr += int(FIRST_BLOOD_CREDITS * tier)
				msg = "FIRST BLOOD!  +%d Cr" % cr
			credits_earned += cr
			SaveManager.set_value("credits", int(SaveManager.get_value("credits")) + cr)
			EventBus.toast.emit(msg, Color(1.0, 0.35, 0.2))
	first_blood_done = true
	if victim.vehicle_id == 0:
		EventBus.toast.emit("DESTRUÍDO!", Color(1.0, 0.25, 0.2))
		EventBus.camera_shake.emit(0.8, 500)
