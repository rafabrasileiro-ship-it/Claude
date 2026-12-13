extends Control
## Menu principal do Marco 1: escolha de chassi, controles e início da corrida em Chem VI.

var vehicle_idx := 0
var _name_lbl: Label
var _stats_lbl: Label
var _mode_btn: Button
var _auto_btn: Button
var _best_lbl: Label
var _w_btns: Array[Button] = []
var _sel: Array[String] = ["", "", ""]
const SLOTS := ["primary", "heavy", "rear"]
const SLOT_NAMES := ["Primária", "Pesada", "Traseira"]

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = Color(0.05, 0.06, 0.08)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var ids := VehicleDatabase.vehicle_ids()
	vehicle_idx = maxi(0, ids.find(String(SaveManager.get_value("vehicle_id"))))
	var title := Label.new()
	title.text = "METAL RACING"
	title.add_theme_font_size_override("font_size", 74)
	title.add_theme_color_override("font_color", Color(0.95, 0.45, 0.15))
	title.position = Vector2(60, 28)
	add_child(title)
	var sub := Label.new()
	sub.text = "Combate • Corrida • Heavy Metal    —    Marco 2: Combate"
	sub.add_theme_font_size_override("font_size", 22)
	sub.add_theme_color_override("font_color", Color(0.7, 0.75, 0.8))
	sub.position = Vector2(66, 120)
	add_child(sub)
	# seletor de chassi
	var sel := HBoxContainer.new()
	sel.position = Vector2(60, 190)
	sel.add_theme_constant_override("separation", 12)
	add_child(sel)
	sel.add_child(_btn("◄", func(): _cycle(-1), Vector2(70, 64)))
	_name_lbl = Label.new()
	_name_lbl.custom_minimum_size = Vector2(380, 64)
	_name_lbl.add_theme_font_size_override("font_size", 32)
	_name_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_name_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	sel.add_child(_name_lbl)
	sel.add_child(_btn("►", func(): _cycle(1), Vector2(70, 64)))
	_stats_lbl = Label.new()
	_stats_lbl.position = Vector2(66, 270)
	_stats_lbl.add_theme_font_size_override("font_size", 22)
	add_child(_stats_lbl)
	_best_lbl = Label.new()
	_best_lbl.position = Vector2(66, 410)
	_best_lbl.add_theme_font_size_override("font_size", 20)
	_best_lbl.add_theme_color_override("font_color", Color(0.55, 0.9, 0.6))
	add_child(_best_lbl)
	# botões
	var col := VBoxContainer.new()
	col.position = Vector2(700, 150)
	col.custom_minimum_size = Vector2(500, 0)
	col.add_theme_constant_override("separation", 12)
	add_child(col)
	col.add_child(_btn("CORRIDA — CHEM VI (4 voltas)", func(): _start(), Vector2(500, 78), 28))
	_mode_btn = _btn("", func():
		SaveManager.set_value("control_mode", (int(SaveManager.get_value("control_mode")) + 1) % 3)
		_refresh(), Vector2(500, 60), 22)
	col.add_child(_mode_btn)
	_auto_btn = _btn("", func():
		SaveManager.set_value("auto_accel", not bool(SaveManager.get_value("auto_accel")))
		_refresh(), Vector2(500, 60), 22)
	col.add_child(_auto_btn)
	for k in 3:
		var kk := k
		var b := _btn("", func(): _cycle_weapon(kk), Vector2(0, 0), 20)
		b.custom_minimum_size = Vector2(0, 0)
		b.size = Vector2(300, 54)
		b.position = Vector2(66 + k * 310, 482)
		add_child(b)
		_w_btns.append(b)
	_load_default_loadout()
	_refresh()

func _load_default_loadout() -> void:
	var lo: Dictionary = VehicleDatabase.vehicle(VehicleDatabase.vehicle_ids()[vehicle_idx])["loadout"]
	for k in 3:
		_sel[k] = String(lo[SLOTS[k]])

func _cycle_weapon(k: int) -> void:
	var ids := WeaponDatabase.ids(SLOTS[k])
	_sel[k] = String(ids[(ids.find(_sel[k]) + 1) % ids.size()])
	_refresh()

func _btn(text: String, cb: Callable, size: Vector2, fs := 28) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = size
	b.add_theme_font_size_override("font_size", fs)
	b.pressed.connect(cb)
	return b

func _cycle(d: int) -> void:
	var n := VehicleDatabase.vehicle_ids().size()
	vehicle_idx = (vehicle_idx + d + n) % n
	_load_default_loadout()
	_refresh()

func _refresh() -> void:
	var id := VehicleDatabase.vehicle_ids()[vehicle_idx]
	var v := VehicleDatabase.vehicle(id)
	_name_lbl.text = String(v["name"])
	var st: Dictionary = v["stats"]
	_stats_lbl.text = "%s — %s\nVelocidade %d   Aceleração %d\nArmadura %d   Tração %d\nPeso: %s (%d kg)   Rodas: %d (%s)" % [
		v["variant"], "inicial" if int(v["cost"]) == 0 else "%d Cr" % int(v["cost"]), st["speed"], st["accel"], st["armor"], st["traction"],
		v["weight_class"], int(v["mass_kg"]), int(v["wheels"]["count"]), v["wheels"]["drive"]]
	for k in 3:
		_w_btns[k].text = "%s: %s" % [SLOT_NAMES[k], WeaponDatabase.weapon(_sel[k])["name"]]
	_mode_btn.text = "Controle: %s" % PauseMenu.mode_name(int(SaveManager.get_value("control_mode")))
	_auto_btn.text = "Auto-aceleração: %s" % ("LIGADA" if bool(SaveManager.get_value("auto_accel")) else "DESLIGADA")
	var best: Dictionary = SaveManager.get_value("best_laps")
	var key := "chem_vi:%s" % id
	_best_lbl.text = "Melhor volta: %s" % (RaceScene.hud_time(float(best[key])) if best.has(key) else "—")

func _start() -> void:
	var id := VehicleDatabase.vehicle_ids()[vehicle_idx]
	SaveManager.set_value("vehicle_id", id)
	GameManager.start_race(id, "chem_vi", int(SaveManager.get_value("laps")), {"primary": _sel[0], "heavy": _sel[1], "rear": _sel[2]})
