class_name RaceDirector extends Node
## Contagem de voltas, checkpoints, posições em tempo real, respawn e pódio.

enum Phase { COUNTDOWN, RUNNING, FINISHED }

class Entry extends RefCounted:
	var vehicle: VehicleController
	var id := 0
	var idx := 0
	var prog := 0.0              # progresso contínuo em amostras (inicia negativo atrás da largada)
	var max_prog := 0.0
	var laps_done := 0
	var last_cp := 0
	var lap_start := 0.0
	var lap_times: Array[float] = []
	var finished := false
	var finish_time := 0.0
	var place := 0
	var out_timer := 0.0
	var flip_timer := 0.0
	var best_lap := INF

var track: TrackData
var total_laps := 4
var entries: Array[Entry] = []
var phase := Phase.COUNTDOWN
var countdown := float(Constants.COUNTDOWN_SECONDS) + 0.99
var race_time := 0.0
var _last_count := -1
var finish_counter := 0

func setup(t: TrackData, laps: int) -> void:
	track = t
	total_laps = laps

func add_vehicle(v: VehicleController, id: int) -> Entry:
	var e := Entry.new()
	e.vehicle = v
	e.id = id
	var pr := track.project(v.global_position)
	e.idx = pr["idx"]
	e.prog = float(e.idx) - (track.count if e.idx > track.count / 2 else 0)
	e.max_prog = e.prog
	entries.append(e)
	v.locked = true
	return e

func grid_transform(slot: int) -> Transform3D:
	# fileiras de 2 atrás da linha de largada
	var row := slot / 2
	var col := slot % 2
	var back := 8 + row * 7
	var i := track.wrap_index(-int(round(back / track.spacing)))
	var pos: Vector3 = track.points[i] + track.rights[i] * (col * 2 - 1) * 3.2 + Vector3.UP * 0.9
	var xf := Transform3D(track.heading_basis(i), pos)
	return xf

func _physics_process(delta: float) -> void:
	match phase:
		Phase.COUNTDOWN:
			countdown -= delta
			var n := int(floor(countdown))
			if n != _last_count and n >= 0:
				_last_count = n
				EventBus.race_countdown.emit(n)
			if countdown <= 0.0:
				phase = Phase.RUNNING
				race_time = 0.0
				for e in entries:
					e.vehicle.locked = false
					e.lap_start = 0.0
				EventBus.race_started.emit()
		Phase.RUNNING:
			race_time += delta
			for e in entries:
				_update_entry(e, delta)
			_update_places()
			if _all_finished():
				phase = Phase.FINISHED
				EventBus.race_finished.emit(results())
		Phase.FINISHED:
			pass

func _update_entry(e: Entry, delta: float) -> void:
	var v := e.vehicle
	if v.dead:
		return
	if v.revive_ready:
		v.revive_ready = false
		respawn(e)
		return
	if e.finished:
		return
	var pr := track.project(v.global_position, e.idx, 30)
	if float(pr["dist"]) > 40.0:
		pr = track.project(v.global_position)
	var idx: int = pr["idx"]
	var d := idx - e.idx
	if d > track.count / 2: d -= track.count
	elif d < -track.count / 2: d += track.count
	e.idx = idx
	if absi(d) > track.count / 8:
		e.prog = e.max_prog      # teletransporte (respawn): não mexe no progresso
	else:
		e.prog += d
	if e.prog > e.max_prog:
		e.max_prog = e.prog
	# checkpoints e voltas a partir do progresso máximo (marcha à ré não conta)
	var cp_span := float(track.count) / track.checkpoints.size()
	var cp_now := int(floor(fposmod(e.max_prog, track.count) / cp_span))
	if cp_now != e.last_cp:
		e.last_cp = cp_now
		EventBus.checkpoint_passed.emit(e.id, cp_now)
	var laps := int(floor(e.max_prog / track.count))
	if laps > e.laps_done and laps >= 1:
		e.laps_done = laps
		var lt := race_time - e.lap_start
		e.lap_start = race_time
		e.lap_times.append(lt)
		e.best_lap = minf(e.best_lap, lt)
		v.aero.refill()
		if v.weapons != null:
			v.weapons.refill_lap()
		EventBus.lap_completed.emit(e.id, laps, lt)
		if laps >= total_laps:
			e.finished = true
			e.finish_time = race_time
			finish_counter += 1
			e.place = finish_counter
	# fora da pista / capotado: volta ao último checkpoint
	var lateral := absf(float(pr["lateral"]))
	if lateral > track.half_width + 6.0 or v.global_position.y < track.min_y - 8.0:
		e.out_timer += delta
	else:
		e.out_timer = 0.0
	if v.global_transform.basis.y.y < 0.25 and v.linear_velocity.length() < 4.0:
		e.flip_timer += delta
	else:
		e.flip_timer = 0.0
	if e.out_timer > 1.0 or e.flip_timer > 2.0:
		respawn(e)

func respawn(e: Entry) -> void:
	var cp_idx: int = track.checkpoints[e.last_cp % track.checkpoints.size()]
	var p := track.points[cp_idx] + Vector3.UP * 0.9
	e.vehicle.teleport(Transform3D(track.heading_basis(cp_idx), p))
	e.out_timer = 0.0
	e.flip_timer = 0.0
	e.idx = cp_idx
	e.prog = e.max_prog
	EventBus.vehicle_respawned.emit(e.id)

func _update_places() -> void:
	var order := entries.duplicate()
	order.sort_custom(func(a: Entry, b: Entry) -> bool:
		if a.finished != b.finished:
			return a.finished
		if a.finished and b.finished:
			return a.place < b.place
		return a.max_prog > b.max_prog)
	for i in order.size():
		if not order[i].finished:
			order[i].place = i + 1

func _all_finished() -> bool:
	# o jogador terminou: espera os rivais até 6 s e encerra
	if entries[0].finished and race_time > entries[0].finish_time + 6.0:
		return true
	for e in entries:
		if not e.finished:
			return false
	return true

func lap_of(e: Entry) -> int:
	return mini(e.laps_done + 1, total_laps)

func results() -> Array:
	var out: Array = []
	for e in entries:
		out.append({"id": e.id, "place": e.place, "time": e.finish_time, "laps": e.lap_times.duplicate(), "best_lap": e.best_lap})
	out.sort_custom(func(a, b): return a["place"] < b["place"])
	return out
