class_name TouchControls
extends Control
## Botoes de toque com multitoque: esquerda/direita, tiro, mina e freio.

const NAMES := ["steer_left", "steer_right", "fire", "mine", "brake", "missile", "nitro"]
var rects := {}
var fingers := {}

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)
	get_viewport().size_changed.connect(_layout)
	_layout()

func _layout() -> void:
	var s := get_viewport_rect().size
	var u := minf(s.x, s.y) * 0.22
	var m := u * 0.25
	rects = {
		"steer_left": Rect2(m, s.y - u - m, u, u),
		"steer_right": Rect2(m * 2 + u, s.y - u - m, u, u),
		"fire": Rect2(s.x - u * 1.25 - m, s.y - u * 1.25 - m, u * 1.25, u * 1.25),
		"mine": Rect2(s.x - u * 2.35 - m * 2, s.y - u - m, u * 0.95, u * 0.95),
		"brake": Rect2(s.x - u * 1.0 - m, s.y - u * 1.25 - m * 2 - u * 0.8, u * 0.8, u * 0.8),
		"missile": Rect2(s.x - u * 2.35 - m * 2, s.y - u * 0.95 - m * 2 - u * 0.85, u * 0.85, u * 0.85),
		"nitro": Rect2(s.x - u * 3.4 - m * 3, s.y - u * 0.95 - m, u * 0.95, u * 0.95),
	}
	queue_redraw()

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			fingers[e.index] = e.position
		else:
			fingers.erase(e.index)
		_apply()
	elif e is InputEventScreenDrag:
		fingers[e.index] = e.position
		_apply()

func _apply() -> void:
	var down := {}
	for k in fingers:
		for name in NAMES:
			if rects[name].has_point(fingers[k]):
				down[name] = true
	for name in NAMES:
		if down.has(name):
			Input.action_press(name)
		else:
			Input.action_release(name)
	queue_redraw()

func _draw() -> void:
	var labels := {"steer_left": "◀", "steer_right": "▶", "fire": "FOGO", "mine": "MINA", "brake": "FREIO", "missile": "MÍSSIL", "nitro": "NITRO"}
	var font := ThemeDB.fallback_font
	for name in NAMES:
		if not rects.has(name):
			continue
		var r: Rect2 = rects[name]
		var on := Input.is_action_pressed(name)
		draw_rect(r, Color(1, 1, 1, 0.28 if on else 0.12), true)
		draw_rect(r, Color(1, 1, 1, 0.5), false, 2.0)
		var fs := int(minf(r.size.x, r.size.y) * 0.2)
		draw_string(font, r.position + Vector2(0, r.size.y * 0.5 + fs * 0.35), labels[name], HORIZONTAL_ALIGNMENT_CENTER, r.size.x, fs, Color(1, 1, 1, 0.85))
