class_name RaceHUD extends Control
## HUD minimalista de alta leitura: posição, volta, minimapa, armadura, velocidade/marcha, avisos e contagem.

var race: Node = null
var _font: Font
var _toast := ""
var _toast_col := Color.WHITE
var _toast_t := 0.0
var _count_text := ""
var _count_t := 0.0
var _mini := PackedVector2Array()
var _mini_rect := Rect2(14, 96, 170, 120)

func setup(r: Node) -> void:
	race = r

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_font = ThemeDB.fallback_font
	EventBus.toast.connect(_on_toast)
	EventBus.race_countdown.connect(_on_count)
	EventBus.race_started.connect(func(): _on_count(0))
	_build_minimap()

func _exit_tree() -> void:
	for sig in [EventBus.toast, EventBus.race_countdown, EventBus.race_started]:
		for c in sig.get_connections():
			if c["callable"].get_object() == self:
				sig.disconnect(c["callable"])

func _on_toast(text: String, col: Color) -> void:
	_toast = text; _toast_col = col; _toast_t = 3.0

func _on_count(n: int) -> void:
	_count_text = str(n) if n > 0 else "VAI!"
	_count_t = 1.0

func _build_minimap() -> void:
	var t: TrackData = race.track
	var mn := Vector2(INF, INF)
	var mx := Vector2(-INF, -INF)
	var raw: Array[Vector2] = []
	for i in range(0, t.count, 4):
		# rotação de 45° acompanha o azimute da câmera
		var p := t.points[i]
		var v := Vector2((p.x - p.z) * 0.7071, (p.x + p.z) * 0.7071 * 0.62)
		raw.append(v)
		mn = mn.min(v); mx = mx.max(v)
	var sz := mx - mn
	var sc := minf((_mini_rect.size.x - 16.0) / sz.x, (_mini_rect.size.y - 16.0) / sz.y)
	_mini.clear()
	for v in raw:
		_mini.append(_mini_rect.position + Vector2(8, 8) + (v - mn) * sc)
	_mini_origin = mn
	_mini_scale = sc

var _mini_origin := Vector2.ZERO
var _mini_scale := 1.0

func _mini_pos(p: Vector3) -> Vector2:
	var v := Vector2((p.x - p.z) * 0.7071, (p.x + p.z) * 0.7071 * 0.62)
	return _mini_rect.position + Vector2(8, 8) + (v - _mini_origin) * _mini_scale

func _process(delta: float) -> void:
	_toast_t = maxf(0.0, _toast_t - delta)
	_count_t = maxf(0.0, _count_t - delta)
	queue_redraw()

func _text(t: String, pos: Vector2, size: int, col: Color, align := HORIZONTAL_ALIGNMENT_LEFT, width := -1.0) -> void:
	draw_string(_font, pos + Vector2(2, 2), t, align, width, size, Color(0, 0, 0, 0.7))
	draw_string(_font, pos, t, align, width, size, col)

func _draw_targets(me: VehicleController) -> void:
	var cam: Camera3D = race.camera
	if cam == null:
		return
	var lock: VehicleController = me.weapons.lock_target if me.weapons != null else null
	for d: VehicleController in race.drones:
		if d.dead or cam.is_position_behind(d.global_position):
			continue
		var sp := cam.unproject_position(d.global_position + Vector3(0, 1.6, 0))
		var w := 54.0
		draw_rect(Rect2(sp.x - w * 0.5, sp.y, w, 7), Color(0, 0, 0, 0.6), true)
		var f: float = d.chassis.armor_fraction()
		draw_rect(Rect2(sp.x - w * 0.5 + 1, sp.y + 1, (w - 2) * f, 5), Color(0.9, 0.25, 0.2) if f < 0.4 else Color(0.95, 0.75, 0.2), true)
		if d.emp_t > 0.0:
			_text("EMP", sp + Vector2(0, -6), 14, Color(0.55, 0.7, 1.0), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
		elif d.burn_t > 0.0:
			_text("FOGO", sp + Vector2(0, -6), 14, Color(1.0, 0.6, 0.2), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
		if d == lock:
			var c := cam.unproject_position(d.global_position + Vector3(0, 0.6, 0))
			draw_arc(c, 34.0, 0, TAU, 28, Color(1.0, 0.35, 0.15), 3.0)
			draw_line(c + Vector2(-44, 0), c + Vector2(-24, 0), Color(1.0, 0.35, 0.15), 3.0)
			draw_line(c + Vector2(44, 0), c + Vector2(24, 0), Color(1.0, 0.35, 0.15), 3.0)
			draw_line(c + Vector2(0, -44), c + Vector2(0, -24), Color(1.0, 0.35, 0.15), 3.0)
			draw_line(c + Vector2(0, 44), c + Vector2(0, 24), Color(1.0, 0.35, 0.15), 3.0)

func _draw() -> void:
	if race == null or race.player == null:
		return
	var s := get_viewport_rect().size
	var e: RaceDirector.Entry = race.director.entries[0]
	var v: VehicleController = race.player
	# posição e volta
	_text("%dº / %d" % [e.place, race.director.entries.size()], Vector2(16, 48), 44, Color(1, 0.92, 0.4) if e.place == 1 else Color.WHITE)
	_text("VOLTA %d/%d" % [race.director.lap_of(e), race.director.total_laps], Vector2(18, 78), 24, Color.WHITE)
	# minimapa
	draw_rect(_mini_rect, Color(0, 0, 0, 0.4), true)
	if _mini.size() > 1:
		var closed := _mini.duplicate()
		closed.append(_mini[0])
		draw_polyline(closed, Color(0.7, 0.8, 0.85, 0.9), 2.5, true)
	for d: VehicleController in race.drones:
		if not d.dead:
			draw_circle(_mini_pos(d.global_position), 4.5, Constants.PLAYER_COLORS[d.slot % 4])
	draw_circle(_mini_pos(v.global_position), 5.5, Constants.PLAYER_COLORS[0])
	_draw_targets(v)
	# armadura (topo central)
	var bw := 260.0
	var bx := s.x * 0.5 - bw * 0.5
	draw_rect(Rect2(bx, 14, bw, 16), Color(0, 0, 0, 0.5), true)
	var f := v.chassis.armor_fraction()
	draw_rect(Rect2(bx + 2, 16, (bw - 4) * f, 12), Color(0.35, 0.85, 0.4) if f > 0.5 else Color(0.95, 0.75, 0.2) if f > 0.25 else Color(0.95, 0.3, 0.25), true)
	_text("ARMADURA", Vector2(s.x * 0.5, 46), 15, Color(1, 1, 1, 0.85), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	# velocidade e marcha (base central)
	var gear := "R" if v.transmission.reverse else str(v.transmission.gear)
	_text("%d km/h" % int(v.hud_speed_kph()), Vector2(s.x * 0.5, s.y - 52), 34, Color.WHITE, HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	_text("MARCHA %s   %d rpm" % [gear, int(v.rpm)], Vector2(s.x * 0.5, s.y - 22), 16, Color(1, 1, 1, 0.75), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	# barra de rotação
	var rw := 200.0
	draw_rect(Rect2(s.x * 0.5 - rw * 0.5, s.y - 16, rw, 6), Color(1, 1, 1, 0.2), true)
	draw_rect(Rect2(s.x * 0.5 - rw * 0.5, s.y - 16, rw * clampf(v.rpm / v.engine.max_rpm, 0, 1), 6), Color(1.0, 0.55, 0.1) if v.rpm < v.engine.max_rpm * 0.88 else Color(1.0, 0.2, 0.2), true)
	if v.brake_drift.is_drifting:
		_text("DRIFT", Vector2(s.x * 0.5, s.y - 112), 26, Color(1.0, 0.6, 0.2), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	# banner de eventos
	if _toast_t > 0.0:
		var a := minf(1.0, _toast_t)
		_text(_toast, Vector2(s.x * 0.5, 98), 30, Color(_toast_col.r, _toast_col.g, _toast_col.b, a), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	# contagem
	if _count_t > 0.0 and _count_text != "":
		var sz := 110 if _count_text != "VAI!" else 90
		_text(_count_text, Vector2(s.x * 0.5, s.y * 0.42), sz, Color(1, 0.85, 0.2, minf(1.0, _count_t * 2.0)), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	# status do jogador
	if v.emp_t > 0.0:
		_text("EMP — SISTEMAS OFFLINE", Vector2(s.x * 0.5, s.y * 0.3), 28, Color(0.55, 0.7, 1.0), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	elif v.weapons != null and v.weapons.overheat_t > 0.0:
		_text("SUPERAQUECIDO", Vector2(s.x * 0.5, s.y * 0.3), 30, Color(1.0, 0.3, 0.2), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	if v.dead:
		_text("RECONSTRUINDO...", Vector2(s.x * 0.5, s.y * 0.45), 44, Color(1.0, 0.4, 0.2), HORIZONTAL_ALIGNMENT_CENTER, 0.0)
	if race.combat != null:
		var k: int = int(race.combat.resolver.kills.get(0, 0))
		_text("ABATES %d   %d Cr" % [k, int(SaveManager.get_value("credits"))], Vector2(s.x - 330, 130), 20, Color(1, 0.85, 0.4, 0.95), HORIZONTAL_ALIGNMENT_RIGHT, 300.0)
	# tempo
	_text(RaceScene.hud_time(race.director.race_time), Vector2(s.x - 190, 100), 24, Color(1, 1, 1, 0.9))
