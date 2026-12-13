extends Control
## Menu principal do Marco 3: Campanha, Corrida Rápida, Garagem e opções de controle.

var quick_planet := "chem_vi"
var _quick_lbl: Label
var _veh_lbl: Label
var _credits: Label
var _mode_btn: Button
var _auto_btn: Button
var _best_lbl: Label

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = Color(0.05, 0.06, 0.08)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	add_child(UiKit.label("METAL RACING", 74, Vector2(60, 24), Color(0.95, 0.45, 0.15)))
	add_child(UiKit.label("Combate • Corrida • Heavy Metal    —    Marco 3: IA, Garagem e 6 Planetas", 22, Vector2(66, 118), Color(0.7, 0.75, 0.8)))
	_credits = UiKit.label("", 28, Vector2(66, 156), Color(1, 0.88, 0.4))
	add_child(_credits)
	add_child(UiKit.button("CAMPANHA", Vector2(60, 210), Vector2(520, 84), 32, func(): GameManager.go_campaign()))
	add_child(UiKit.button("GARAGEM", Vector2(60, 306), Vector2(520, 72), 28, func(): GameManager.go_garage()))
	# corrida rápida
	add_child(UiKit.panel(Vector2(620, 200), Vector2(620, 220)))
	add_child(UiKit.label("CORRIDA RÁPIDA", 26, Vector2(636, 208), Color(0.9, 0.9, 1.0)))
	add_child(UiKit.button("◄", Vector2(636, 252), Vector2(70, 60), 28, func(): _cycle(-1)))
	_quick_lbl = UiKit.label("", 28, Vector2(716, 262), Color.WHITE, 400.0)
	add_child(_quick_lbl)
	add_child(UiKit.button("►", Vector2(1136, 252), Vector2(70, 60), 28, func(): _cycle(1)))
	_veh_lbl = UiKit.label("", 22, Vector2(636, 322), Color(0.8, 0.85, 0.9), 580.0)
	add_child(_veh_lbl)
	add_child(UiKit.button("CORRER (3 voltas, sem pontos)", Vector2(636, 356), Vector2(570, 56), 24, _quick_start))
	_best_lbl = UiKit.label("", 20, Vector2(66, 400), Color(0.55, 0.9, 0.6), 520.0)
	add_child(_best_lbl)
	_mode_btn = UiKit.button("", Vector2(60, 440), Vector2(520, 52), 22, func():
		SaveManager.set_value("control_mode", (int(SaveManager.get_value("control_mode")) + 1) % 3)
		_refresh())
	add_child(_mode_btn)
	_auto_btn = UiKit.button("", Vector2(60, 500), Vector2(520, 52), 22, func():
		SaveManager.set_value("auto_accel", not bool(SaveManager.get_value("auto_accel")))
		_refresh())
	add_child(_auto_btn)
	_refresh()

func _cycle(d: int) -> void:
	var i := Campaign.planet_index(quick_planet)
	var n := Campaign.unlocked_planets()
	n = clampi(n, 1, Campaign.PLANETS.size())
	quick_planet = Campaign.PLANETS[(i + d + n) % n]
	_refresh()

func _refresh() -> void:
	var vid := GarageSystem.selected()
	var v := VehicleDatabase.vehicle(vid)
	var p := VehicleDatabase.planet(quick_planet)
	_credits.text = "Créditos: %s" % UiKit.money(GarageSystem.credits())
	_quick_lbl.text = String(p["name"])
	_veh_lbl.text = "Veículo: %s (Garagem)" % v["name"]
	_mode_btn.text = "Controle: %s" % PauseMenu.mode_name(int(SaveManager.get_value("control_mode")))
	_auto_btn.text = "Auto-aceleração: %s" % ("LIGADA" if bool(SaveManager.get_value("auto_accel")) else "DESLIGADA")
	var best: Dictionary = SaveManager.get_value("best_laps")
	var key := "%s:%s" % [quick_planet, vid]
	_best_lbl.text = "Melhor volta (%s): %s" % [p["name"], RaceScene.hud_time(float(best[key])) if best.has(key) else "—"]

func _quick_start() -> void:
	var vid := GarageSystem.selected()
	var pi := Campaign.planet_index(quick_planet)
	GameManager.start_race_ex({"vehicle_id": vid, "planet_id": quick_planet, "laps": 3, "loadout": GarageSystem.loadout(vid),
		"difficulty": 0.82 + 0.015 * pi, "rivals": Campaign.RIVALS[quick_planet]})
