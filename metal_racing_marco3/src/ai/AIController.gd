class_name AIController extends RefCounted
## Piloto competitivo: linha de corrida por perseguição de ponto com perfil de velocidade pela curvatura e pela aderência
## da superfície à frente, ultrapassagens por troca de faixa, anti-travamento, uso de nitro e combate (AICombatBrain).

var vehicle: VehicleController
var entry: RaceDirector.Entry
var track: TrackData
var detector: SurfaceDetector
var combat: CombatManager
var director: RaceDirector
var brain := AICombatBrain.new()
var skill := 0.88                 # fração do limite do chassi (0.6..1)
var lane_pref := 0.0
var mu_lat := 0.58
var rubber := true
var use_weapons := true
var lookahead_base := 11.0
var lane := 0.0
var _stuck_t := 0.0
var _reverse_t := 0.0
var _stuck_events := 0
var _stuck_streak := 0
var _streak_prog := 0.0
var forced_respawns := 0
var last_skill := 0.0

func _init(v: VehicleController, e: RaceDirector.Entry, t: TrackData, det: SurfaceDetector, c: CombatManager, d: RaceDirector, profile: Dictionary) -> void:
	vehicle = v; entry = e; track = t; detector = det; combat = c; director = d
	skill = float(profile.get("skill", 0.88))
	lane_pref = float(profile.get("lane", 0.0))
	lane = lane_pref
	brain.aggression = float(profile.get("aggression", 0.6))
	rubber = bool(profile.get("rubber", true))
	use_weapons = bool(profile.get("weapons", true))
	mu_lat = 0.52 + 0.1 * skill

func stuck_events() -> int:
	return _stuck_events

func drive() -> Dictionary:
	var dt := 1.0 / Constants.PHYSICS_HZ
	var v := vehicle
	var out := {"steer": 0.0, "throttle": 0.0, "brake": 0.0, "fire_primary": false, "fire_heavy": false, "fire_rear": false, "use_propulsion": false}
	if v.dead or v.locked:
		return out
	var spd := v.linear_velocity.length()
	if entry.finished:
		out["brake"] = 0.4
		return out
	# --- ritmo (rubber banding contra o jogador)
	var eff := skill
	if rubber and director.entries.size() > 0 and director.entries[0] != entry:
		var behind_m := (director.entries[0].max_prog - entry.max_prog) * track.spacing
		eff += RubberBanding.delta(behind_m)
	eff = clampf(eff, 0.55, 1.0)
	last_skill = eff
	# --- faixa: desvia de quem está à frente
	var want_lane := lane_pref
	var inv := v.global_transform.affine_inverse()
	for o in combat.vehicles:
		if o == v or o.dead:
			continue
		var l := inv * o.global_position
		if l.z < 0.0 and -l.z < 14.0 + spd * 0.25 and absf(l.x) < 3.0:
			want_lane = lane + (-3.2 if l.x > 0.0 else 3.2)
			want_lane = clampf(want_lane, -(track.half_width - 2.8), track.half_width - 2.8)
			if absf(want_lane - lane) < 1.0:
				want_lane = lane - 3.2 * signf(want_lane - lane if want_lane != lane else 1.0)
			break
	lane = move_toward(lane, clampf(want_lane, -(track.half_width - 2.8), track.half_width - 2.8), 4.0 * dt)
	# --- direção
	var la := lookahead_base + spd * 0.45
	var ti := track.wrap_index(entry.idx + int(la / track.spacing))
	var tgt := track.points[ti] + track.rights[ti] * lane
	var local := inv * tgt
	var steer := clampf(atan2(local.x, -local.z) * 2.4, -1.0, 1.0)
	# --- velocidade-alvo: curvatura e aderência à frente
	var kmax := 0.0004
	for k in range(0, int(65.0 / track.spacing)):
		kmax = maxf(kmax, absf(track.curvature[track.wrap_index(entry.idx + k)]))
	var grip_min := 1.0
	for dm in [0.0, 18.0, 36.0, 55.0]:
		var i := track.wrap_index(entry.idx + int(dm / track.spacing))
		var s := detector.get_surface_at(track.points[i] + track.rights[i] * lane, i)
		grip_min = minf(grip_min, v.tire.surface_multiplier(int(s["surface"]), float(s["grip"])))
	var vt := sqrt(mu_lat * v.tire.base_grip * Constants.BASE_GRAVITY * minf(grip_min, 1.0) / kmax)
	vt = minf(vt, v.engine.top_speed_ms() * eff)
	if grip_min < 0.35:
		vt = minf(vt, lerpf(11.0, 20.0, clampf((grip_min - 0.15) / 0.2, 0.0, 1.0)))     # gelo: frenagem fraca, ritmo cauteloso
	if v.emp_t > 0.0:
		vt = minf(vt, v.engine.top_speed_ms() * 0.6)
	var thr := 1.0
	var brk := 0.0
	if spd > vt + 1.0:
		thr = 0.0
		brk = clampf((spd - vt) / 6.0, 0.0, 1.0)
	# --- anti-travamento: ré por ~1 s
	if _reverse_t > 0.0:
		_reverse_t -= dt
		thr = 0.0; brk = 1.0; steer = -steer
	elif spd < 1.2 and thr > 0.5 and not v.locked:
		_stuck_t += dt
		if _stuck_t > 2.0:
			_stuck_t = 0.0
			_reverse_t = 1.1
			_stuck_events += 1
			if entry.max_prog > _streak_prog + 6.0:
				_streak_prog = entry.max_prog
				_stuck_streak = 0
			_stuck_streak += 1
			if _stuck_streak >= 3:
				_stuck_streak = 0
				forced_respawns += 1
				director.respawn(entry)
			if OS.has_environment("AIDBG"):
				var pr := track.project(v.global_position, entry.idx, 30)
				print("STUCK v=%d t=%.0f idx=%d/%d lat=%.1f surf=%d up=%.2f emp=%.1f oil=%.1f pos=%s" % [v.vehicle_id, director.race_time, entry.idx, track.count, pr["lateral"], v.current_surface, v.global_transform.basis.y.y, v.emp_t, v.oil_t, str(v.global_position)])
	else:
		_stuck_t = 0.0
	out["steer"] = steer; out["throttle"] = thr; out["brake"] = brk
	# --- propulsão em retas
	if v.aero.kind == "nitro" and kmax < 0.004 and spd > 20.0 and v.aero.charges > 0 and not v.aero.nitro_active() and thr > 0.9 and v.emp_t <= 0.0:
		out["use_propulsion"] = true
	# --- armas
	if use_weapons:
		var f := brain.decide(v, combat, dt)
		out["fire_primary"] = f[0]; out["fire_heavy"] = f[1]; out["fire_rear"] = f[2]
	return out
