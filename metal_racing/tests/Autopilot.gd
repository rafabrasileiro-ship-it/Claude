class_name Autopilot extends RefCounted
## Piloto automático por perseguição de ponto (pure pursuit) com perfil de velocidade pela curvatura.
## Só serve a testes de simulação e ao modo demonstração; a IA competitiva é do Marco 3.

var race
var mu_lat := 0.62          # fração do atrito lateral usada nas curvas
var lookahead_base := 11.0
var use_prop := false

func _init(r) -> void:
	race = r

func drive() -> Dictionary:
	var v = race.player
	var t = race.track
	var e = race.director.entries[0]
	var spd: float = v.linear_velocity.length()
	var la: float = lookahead_base + spd * 0.45
	var n_la := int(la / t.spacing)
	var tgt: Vector3 = t.points[t.wrap_index(e.idx + n_la)]
	var local: Vector3 = v.global_transform.affine_inverse() * tgt
	var ang: float = atan2(local.x, -local.z)
	var steer: float = clampf(ang * 2.4, -1.0, 1.0)
	# velocidade-alvo: pior curvatura nos próximos ~60 m
	var kmax := 0.0004
	for k in range(0, int(60.0 / t.spacing)):
		kmax = maxf(kmax, absf(t.curvature[t.wrap_index(e.idx + k)]))
	var base_grip: float = v.tire.base_grip
	var vt: float = sqrt(mu_lat * base_grip * Constants.BASE_GRAVITY / kmax)
	vt = minf(vt, float(v.engine.top_speed_ms()))
	var thr := 1.0
	var brk := 0.0
	if spd > vt + 1.0:
		thr = 0.0
		brk = clampf((spd - vt) / 6.0, 0.0, 1.0)
	var prop := false
	if use_prop and kmax < 0.004 and spd > 20.0 and v.aero.charges > 0 and not v.aero.nitro_active():
		prop = true
	return {"steer": steer, "throttle": thr, "brake": brk, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": prop}
