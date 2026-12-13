class_name TouchControls extends Control
## Controles touch ergonômicos para telas de ~6": 3 modos (botões, joystick flutuante, acelerômetro)
## e cluster tático da mão direita em arco. Multitoque completo; escreve o estado no InputRouter.

var race: Node = null
var touches := {}                 # índice do dedo -> posição
var joy_index := -1
var joy_origin := Vector2.ZERO
var joy_pos := Vector2.ZERO
var rects := {}                   # nome -> Rect2 (botões retangulares)
var circles := {}                 # nome -> [centro, raio]
var u := 110.0
var _font: Font

func setup(r: Node) -> void:
	race = r

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_font = ThemeDB.fallback_font
	get_viewport().size_changed.connect(_layout)
	_layout()

func _layout() -> void:
	var s := get_viewport_rect().size
	u = clampf(s.y * 0.2, 84.0, 150.0)
	var m := 26.0 + maxf(0.0, DisplayServer.get_display_safe_area().position.x * 0.0)
	rects.clear(); circles.clear()
	rects["left"] = Rect2(m, s.y - m - u, u, u)
	rects["right"] = Rect2(m + u + 14.0, s.y - m - u, u, u)
	rects["brake"] = Rect2(m, s.y - m - u * 1.75 - 14.0, u * 2.0 + 14.0, u * 0.72)
	rects["gas"] = Rect2(m + u * 2.0 + 40.0, s.y - m - u, u, u)
	rects["pause"] = Rect2(s.x - m - 56.0, 10.0, 56.0, 56.0)
	var c := Vector2(s.x - m - u * 0.95, s.y - m - u * 0.95)
	circles["primary"] = [c, u * 0.95]
	circles["heavy"] = [c + Vector2(-u * 1.55, -u * 0.55), u * 0.58]
	circles["rear"] = [c + Vector2(-u * 1.2, u * 0.45), u * 0.52]
	circles["prop"] = [c + Vector2(-u * 0.25, -u * 1.55), u * 0.58]

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			touches[event.index] = event.position
			_maybe_start_joystick(event.index, event.position)
			if rects["pause"].grow(8.0).has_point(event.position):
				EventBus.pause_requested.emit()
		else:
			touches.erase(event.index)
			if event.index == joy_index:
				joy_index = -1
		_apply()
	elif event is InputEventScreenDrag:
		touches[event.index] = event.position
		if event.index == joy_index:
			joy_pos = event.position
		_apply()

func _maybe_start_joystick(index: int, pos: Vector2) -> void:
	if InputRouter.control_mode() != Constants.ControlMode.JOYSTICK or joy_index >= 0:
		return
	var s := get_viewport_rect().size
	if pos.x < s.x * 0.45 and pos.y > s.y * 0.3:
		joy_index = index
		joy_origin = pos
		joy_pos = pos

func _apply() -> void:
	InputRouter.clear_touch()
	var mode := InputRouter.control_mode()
	for idx in touches:
		var p: Vector2 = touches[idx]
		if mode == Constants.ControlMode.JOYSTICK and idx == joy_index:
			var d := (joy_pos - joy_origin) / (u * 0.9)
			InputRouter.joy_steer = clampf(d.x, -1.0, 1.0) if absf(d.x) > 0.08 else 0.0
			InputRouter.joy_brake = d.y > 0.6
			continue
		if mode == Constants.ControlMode.BUTTONS:
			if rects["left"].grow(10.0).has_point(p): InputRouter.touch_left = true
			if rects["right"].grow(10.0).has_point(p): InputRouter.touch_right = true
		if mode != Constants.ControlMode.JOYSTICK and rects["brake"].has_point(p):
			InputRouter.touch_brake = true
		if not InputRouter.auto_accel() and rects["gas"].has_point(p):
			InputRouter.touch_gas = true
		if _in_circle("primary", p): InputRouter.touch_fire[0] = true
		if _in_circle("heavy", p): InputRouter.touch_fire[1] = true
		if _in_circle("rear", p): InputRouter.touch_fire[2] = true
		if _in_circle("prop", p): InputRouter.touch_propulsion = true

func _in_circle(name: String, p: Vector2) -> bool:
	var c: Array = circles[name]
	return p.distance_to(c[0]) <= float(c[1]) * 1.1

func _exit_tree() -> void:
	InputRouter.clear_touch()

func _process(_d: float) -> void:
	queue_redraw()

# ------------------------------------------------------------------ desenho

func _btn_rect(r: Rect2, label: String, active: bool, col := Color(1, 1, 1)) -> void:
	draw_rect(r, Color(col.r, col.g, col.b, 0.34 if active else 0.16), true)
	draw_rect(r, Color(1, 1, 1, 0.5), false, 2.0)
	_label(label, r.get_center(), int(r.size.y * 0.42), Color(1, 1, 1, 0.95))

func _btn_circle(name: String, label: String, active: bool, col: Color, sub := "") -> void:
	var c: Array = circles[name]
	draw_circle(c[0], c[1], Color(col.r, col.g, col.b, 0.42 if active else 0.2))
	draw_arc(c[0], c[1], 0, TAU, 40, Color(1, 1, 1, 0.65), 3.0)
	_label(label, c[0] + Vector2(0, -2), int(float(c[1]) * 0.36), Color(1, 1, 1))
	if sub != "":
		_label(sub, c[0] + Vector2(0, float(c[1]) * 0.45), int(float(c[1]) * 0.34), Color(1, 0.95, 0.5))

func _label(text: String, center: Vector2, size: int, col: Color) -> void:
	var w := _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	draw_string(_font, center + Vector2(-w * 0.5, size * 0.36), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)

func _draw() -> void:
	if rects.is_empty():
		return
	var mode := InputRouter.control_mode()
	if mode == Constants.ControlMode.BUTTONS:
		_btn_rect(rects["left"], "◄", InputRouter.touch_left)
		_btn_rect(rects["right"], "►", InputRouter.touch_right)
	if mode != Constants.ControlMode.JOYSTICK:
		_btn_rect(rects["brake"], "FREIO / DRIFT", InputRouter.touch_brake, Color(1.0, 0.4, 0.4))
	if mode == Constants.ControlMode.JOYSTICK:
		if joy_index >= 0:
			draw_circle(joy_origin, u * 0.9, Color(1, 1, 1, 0.12))
			draw_arc(joy_origin, u * 0.9, 0, TAU, 40, Color(1, 1, 1, 0.5), 2.0)
			var k := (joy_pos - joy_origin).limit_length(u * 0.9)
			draw_circle(joy_origin + k, u * 0.38, Color(1, 1, 1, 0.45))
		else:
			var s := get_viewport_rect().size
			_label("toque aqui para esterçar", Vector2(s.x * 0.2, s.y - 70.0), 18, Color(1, 1, 1, 0.45))
	if mode == Constants.ControlMode.TILT:
		_label("INCLINE O APARELHO", Vector2(rects["left"].get_center().x + u * 0.8, rects["left"].get_center().y), 20, Color(1, 1, 1, 0.55))
	if not InputRouter.auto_accel():
		_btn_rect(rects["gas"], "ACEL", InputRouter.touch_gas, Color(0.4, 1.0, 0.5))
	var player: VehicleController = race.player if race != null else null
	var ch := 0
	var kind := "nitro"
	if player != null:
		ch = player.aero.charges
		kind = player.aero.kind
	var w: WeaponSystem = player.weapons if player != null else null
	if w != null:
		var hot := w.overheat_t > 0.0
		_btn_circle("primary", String(w.defs[0]["short"]), InputRouter.touch_fire[0], Color(1.0, 0.45, 0.1) if not hot else Color(0.5, 0.1, 0.1))
		var pc: Array = circles["primary"]
		var frac := w.heat if String(w.defs[0]["kind"]) != "hitscan" else 1.0 - w.charge_fraction()
		var rc := Color(0.4, 1.0, 0.4).lerp(Color(1.0, 0.15, 0.1), clampf(frac * 1.3, 0.0, 1.0)) if not hot else Color(1, 0.1, 0.1)
		draw_arc(pc[0], float(pc[1]) + 9.0, -PI * 0.5, -PI * 0.5 + TAU * (1.0 if hot else frac), 48, rc, 7.0)
		_btn_circle("heavy", String(w.defs[1]["short"]), InputRouter.touch_fire[1], Color(1.0, 0.3, 0.3) if w.has_ammo(1) else Color(0.3, 0.3, 0.3), w.count_text(1))
		_btn_circle("rear", String(w.defs[2]["short"]), InputRouter.touch_fire[2], Color(0.7, 0.5, 1.0) if w.has_ammo(2) else Color(0.3, 0.3, 0.3), w.count_text(2))
	else:
		_btn_circle("primary", "FOGO", InputRouter.touch_fire[0], Color(1.0, 0.45, 0.1))
		_btn_circle("heavy", "PESADA", InputRouter.touch_fire[1], Color(1.0, 0.3, 0.3))
		_btn_circle("rear", "TRASEIRA", InputRouter.touch_fire[2], Color(0.7, 0.5, 1.0))
	_btn_circle("prop", "NITRO" if kind == "nitro" else "JUMP", InputRouter.touch_propulsion, Color(0.3, 0.8, 1.0), "x%d" % ch)
	var pr: Rect2 = rects["pause"]
	draw_rect(pr, Color(0, 0, 0, 0.45), true)
	draw_rect(pr, Color(1, 1, 1, 0.6), false, 2.0)
	draw_rect(Rect2(pr.position + Vector2(16, 14), Vector2(8, 28)), Color(1, 1, 1, 0.9))
	draw_rect(Rect2(pr.position + Vector2(32, 14), Vector2(8, 28)), Color(1, 1, 1, 0.9))
