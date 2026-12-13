class_name PauseMenu extends Control
## Menu de pausa da corrida: continuar, controles, auto-aceleração, reiniciar, menu principal.

var race: RaceScene = null
var _mode_btn: Button
var _auto_btn: Button

func setup(r: RaceScene) -> void:
	race = r

static func mode_name(m: int) -> String:
	return ["Botões táteis", "Joystick virtual", "Acelerômetro (tilt)"][m]

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.62)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(dim)
	var box := VBoxContainer.new()
	box.custom_minimum_size = Vector2(480, 0)
	var vs := get_viewport_rect().size
	box.position = Vector2(vs.x * 0.5 - 240.0, maxf(10.0, vs.y * 0.5 - 215.0))
	box.add_theme_constant_override("separation", 10)
	add_child(box)
	var title := Label.new()
	title.text = "PAUSA"
	title.add_theme_font_size_override("font_size", 44)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(title)
	box.add_child(_button("CONTINUAR", func(): race.toggle_pause()))
	_mode_btn = _button("", func():
		SaveManager.set_value("control_mode", (int(SaveManager.get_value("control_mode")) + 1) % 3)
		InputRouter.clear_touch()
		InputRouter.calibrate_tilt()
		_refresh())
	box.add_child(_mode_btn)
	_auto_btn = _button("", func():
		SaveManager.set_value("auto_accel", not bool(SaveManager.get_value("auto_accel")))
		_refresh())
	box.add_child(_auto_btn)
	box.add_child(_button("REINICIAR", func(): race.restart()))
	box.add_child(_button("MENU PRINCIPAL", func(): race.exit_to_menu()))
	_refresh()

func _refresh() -> void:
	_mode_btn.text = "Controle: %s" % mode_name(int(SaveManager.get_value("control_mode")))
	_auto_btn.text = "Auto-aceleração: %s" % ("LIGADA" if bool(SaveManager.get_value("auto_accel")) else "DESLIGADA")

static func _button(text: String, cb: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 56)
	b.add_theme_font_size_override("font_size", 24)
	b.pressed.connect(cb)
	return b
