class_name DronePilot extends RefCounted
## Piloto-alvo simples (perseguição de ponto) para o Marco 2: rivais de treino para testar o combate.
## Não ataca nem usa armas. A IA competitiva (AICombatBrain, RubberBanding) é do Marco 3.

var vehicle: VehicleController
var entry: RaceDirector.Entry
var track: TrackData
var mu_lat := 0.5
var speed_factor := 0.82
var lookahead_base := 11.0

func _init(v: VehicleController, e: RaceDirector.Entry, t: TrackData, factor: float) -> void:
	vehicle = v
	entry = e
	track = t
	speed_factor = factor

func drive() -> Dictionary:
	var v := vehicle
	var spd := v.linear_velocity.length()
	var la := lookahead_base + spd * 0.45
	var tgt := track.points[track.wrap_index(entry.idx + int(la / track.spacing))]
	var local := v.global_transform.affine_inverse() * tgt
	var steer := clampf(atan2(local.x, -local.z) * 2.4, -1.0, 1.0)
	var kmax := 0.0004
	for k in range(0, int(60.0 / track.spacing)):
		kmax = maxf(kmax, absf(track.curvature[track.wrap_index(entry.idx + k)]))
	var vt := sqrt(mu_lat * v.tire.base_grip * Constants.BASE_GRAVITY / kmax)
	vt = minf(vt, v.engine.top_speed_ms() * speed_factor)
	var thr := 1.0
	var brk := 0.0
	if spd > vt + 1.0:
		thr = 0.0
		brk = clampf((spd - vt) / 6.0, 0.0, 1.0)
	if v.dead or v.locked:
		thr = 0.0
	return {"steer": steer, "throttle": thr, "brake": brk}
