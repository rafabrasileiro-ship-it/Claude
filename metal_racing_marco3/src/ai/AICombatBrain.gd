class_name AICombatBrain extends RefCounted
## Decide quando a IA usa as armas: primária em linha de tiro, pesada conforme o tipo, traseira contra quem vem atrás.

var aggression := 0.6            # 0..1
var _heavy_cd := 2.0
var _rear_cd := 3.0
var _pulse := [0.0, 0.0, 0.0]

func decide(v: VehicleController, combat: CombatManager, dt: float) -> Array:
	var out := [false, false, false]
	var w := v.weapons
	if w == null or v.dead or v.locked or v.emp_t > 0.0:
		return out
	_heavy_cd = maxf(0.0, _heavy_cd - dt)
	_rear_cd = maxf(0.0, _rear_cd - dt)
	var inv := v.global_transform.affine_inverse()
	var front: VehicleController = null
	var front_d := 1e9
	var front_ang := 9.0
	var behind: VehicleController = null
	var behind_d := 1e9
	for o in combat.vehicles:
		if o == v or o.dead:
			continue
		var l := inv * o.global_position
		var d := l.length()
		if l.z < 0.0 and d < front_d:
			front = o; front_d = d
			front_ang = atan2(absf(l.x), -l.z)
		elif l.z > 0.0 and d < behind_d and absf(l.x) < 3.5:
			behind = o; behind_d = d
	# primária
	var d0 := w.defs[0]
	var kind0 := String(d0["kind"])
	if front != null:
		if kind0 == "hitscan":
			out[0] = front_d < 75.0 and front_ang < 0.06
		else:
			out[0] = front_d < 55.0 and front_ang < 0.13 and (w.heat < 0.8 or w.overheat_t > 0.0 and false)
	# pesada
	var k1 := String(w.defs[1]["kind"])
	if k1 == "flame":
		out[1] = front != null and front_d < 9.5 and front_ang < 0.45 and w.fuel > 0.0
	elif _heavy_cd <= 0.0 and w.has_ammo(1):
		var fire := false
		match k1:
			"missile": fire = w.lock_target != null
			"mortar": fire = front != null and front_d > 22.0 and front_d < 46.0 and front_ang < 0.2
			"emp": fire = front != null and front_d < 11.0 or behind != null and behind_d < 9.0
		if fire:
			out[1] = true
			_heavy_cd = lerpf(6.0, 2.2, aggression)
	# traseira
	if _rear_cd <= 0.0 and w.has_ammo(2) and behind != null and behind_d > 5.0 and behind_d < 18.0:
		out[2] = true
		_rear_cd = lerpf(8.0, 3.0, aggression)
	# o botão da pesada/traseira é por borda: pulso de 2 ticks
	for i in [1, 2]:
		if out[i]:
			_pulse[i] = 0.05
		elif _pulse[i] > 0.0:
			_pulse[i] -= dt
			out[i] = k1 != "flame" if i == 1 else true
			if _pulse[i] <= 0.0:
				out[i] = false
	return out
