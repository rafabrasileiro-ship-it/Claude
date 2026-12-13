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
	box.position = Vector2(get_viewport_rect().size.x * 0.5 - 300.0, 14.0)
	box.add_theme_constant_override("separation", 3)
	add_child(box)
	var me: Dictionary = {}
	for r in results:
		if int(r["id"]) == 0:
			me = r
	var title := Label.new()
	title.text = "%dº LUGAR" % int(me["place"])
	title.add_theme_font_size_override("font_size", 48)
	title.add_theme_color_override("font_color", Color(1, 0.88, 0.3))
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(title)
	if not race.campaign.is_empty():
		box.add_child(_line("%s — Divisão %s" % [race.campaign["title"], race.campaign["division"]], 20))
	for r in results:
		var who := "VOCÊ" if int(r["id"]) == 0 else "Rival %d" % int(r["id"])
		var t := RaceScene.hud_time(float(r["time"])) if float(r["time"]) > 0.0 else "não terminou"
		box.add_child(_line("%dº  %s   %s" % [int(r["place"]), who, t], 22 if int(r["id"]) == 0 else 19))
	box.add_child(_line("Melhor volta: %s" % RaceScene.hud_time(float(me["best_lap"])), 20))
	var rw: Dictionary = race.reward
	for l in rw.get("lines", []):
		box.add_child(_line(String(l), 19))
	var kc := int(rw.get("kill_credits", 0))
	if kc > 0:
		box.add_child(_line("Abates: +%d Cr" % kc, 19))
	var tot := int(rw.get("credits", 0)) + kc
	box.add_child(_line("TOTAL: +%s" % UiKit.money(tot) + ("      Pontos: +%d" % int(rw["campaign_points"]) if not race.campaign.is_empty() else ""), 24))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	box.add_child(row)
	if not race.campaign.is_empty() and Campaign.has_next(race.planet_id, String(race.campaign["division"])):
		row.add_child(_button("PRÓXIMA CORRIDA", func(): race.next_campaign_race()))
	else:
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
	b.custom_minimum_size = Vector2(290, 54)
	b.add_theme_font_size_override("font_size", 24)
	b.pressed.connect(cb)
	return b
