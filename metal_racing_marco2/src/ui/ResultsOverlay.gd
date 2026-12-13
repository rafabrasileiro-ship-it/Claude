class_name ResultsOverlay extends Control
## Pódio/resultado da corrida: colocação, tempo total, voltas, recorde e botões de próxima corrida.

var race: RaceScene = null
var results: Array = []

func setup(r: RaceScene, res: Array) -> void:
	race = r
	results = res

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.7)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(dim)
	var box := VBoxContainer.new()
	box.custom_minimum_size = Vector2(600, 0)
	box.position = Vector2(get_viewport_rect().size.x * 0.5 - 300.0, 40.0)
	box.add_theme_constant_override("separation", 8)
	add_child(box)
	var me: Dictionary = results[0]
	var title := Label.new()
	title.text = "%dº LUGAR" % int(me["place"])
	title.add_theme_font_size_override("font_size", 52)
	title.add_theme_color_override("font_color", Color(1, 0.88, 0.3))
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(title)
	box.add_child(_line("Tempo total: %s" % RaceScene.hud_time(float(me["time"])), 28))
	var i := 1
	for lt in me["laps"]:
		box.add_child(_line("Volta %d: %s" % [i, RaceScene.hud_time(float(lt))], 22))
		i += 1
	box.add_child(_line("Melhor volta: %s" % RaceScene.hud_time(float(me["best_lap"])), 24))
	if race.combat != null:
		box.add_child(_line("Abates: %d    Créditos ganhos: %d Cr" % [int(race.combat.resolver.kills.get(0, 0)), race.combat.resolver.credits_earned], 22))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	box.add_child(row)
	row.add_child(_button("CORRER DE NOVO", func(): race.restart()))
	row.add_child(_button("MENU", func(): race.exit_to_menu()))

static func _line(t: String, size: int) -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_size_override("font_size", size)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l

static func _button(text: String, cb: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(290, 60)
	b.add_theme_font_size_override("font_size", 24)
	b.pressed.connect(cb)
	return b
