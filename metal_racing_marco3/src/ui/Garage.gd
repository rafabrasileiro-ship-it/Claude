extends Node3D
## Garagem 3D: vitrine giratória do chassi, compra/venda (70%), 7 subsistemas Nv 1–5 e escolha de armas.

var idx := 0
var model: VehicleModel = null
var ui: CanvasLayer
var _name: Label
var _info: Label
var _credits: Label
var _msg: Label
var _rows: Array = []                 # [{sub, label, pips, btn}]
var _main_btn: Button
var _sell_btn: Button
var _w_btns: Array[Button] = []
var _turn := 0.0
const SLOTS := ["primary", "heavy", "rear"]
const SLOT_NAMES := ["Primária", "Pesada", "Traseira"]

func _ready() -> void:
	var ids := VehicleDatabase.vehicle_ids()
	idx = maxi(0, ids.find(GarageSystem.selected()))
	_build_stage()
	_build_ui()
	_show_vehicle()

func _build_stage() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.05, 0.06, 0.09)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.6, 0.65, 0.75)
	env.ambient_light_energy = 0.8
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-45, -30, 0)
	sun.light_energy = 1.3
	add_child(sun)
	var cam := Camera3D.new()
	cam.fov = 30.0
	cam.position = Vector3(0, 4.4, 10.5)
	add_child(cam)
	cam.look_at(Vector3(0, 0.5, 0))
	if DisplayServer.get_name() != "headless":
		var disc := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 3.4; cm.bottom_radius = 3.4; cm.height = 0.1
		disc.mesh = cm
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.16, 0.17, 0.2)
		m.metallic = 0.6; m.roughness = 0.4
		disc.material_override = m
		disc.position = Vector3(0, -0.45, 0)
		add_child(disc)

func _build_ui() -> void:
	ui = CanvasLayer.new()
	add_child(ui)
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(root)
	root.add_child(UiKit.panel(Vector2(14, 14), Vector2(380, 360)))
	root.add_child(UiKit.panel(Vector2(740, 14), Vector2(526, 470)))
	_name = UiKit.label("", 34, Vector2(26, 20), Color(1, 0.6, 0.2))
	root.add_child(_name)
	_info = UiKit.label("", 19, Vector2(26, 70), Color.WHITE, 360.0)
	root.add_child(_info)
	_credits = UiKit.label("", 26, Vector2(750, 18), Color(1, 0.88, 0.4))
	root.add_child(_credits)
	_msg = UiKit.label("", 20, Vector2(26, 384), Color(1, 0.5, 0.4), 700.0)
	root.add_child(_msg)
	root.add_child(UiKit.button("◄", Vector2(24, 430), Vector2(90, 62), 30, func(): _cycle(-1)))
	root.add_child(UiKit.button("►", Vector2(124, 430), Vector2(90, 62), 30, func(): _cycle(1)))
	# subsistemas
	var y := 62.0
	for s in GarageSystem.subsystems():
		var sid: String = s["id"]
		var name_l := UiKit.label(String(s["name"]).replace("Resfriamento / Munição", "Resfr. / Munição"), 20, Vector2(752, y + 8), Color.WHITE, 200.0)
		var pips := UiKit.label("", 22, Vector2(950, y + 6), Color(1, 0.7, 0.2), 130.0)
		var btn := UiKit.button("", Vector2(1080, y), Vector2(176, 44), 19, func(): _upgrade(sid))
		root.add_child(name_l); root.add_child(pips); root.add_child(btn)
		_rows.append({"sub": sid, "name": name_l, "pips": pips, "btn": btn})
		y += 50.0
	# armas
	for k in 3:
		var kk := k
		var b := UiKit.button("", Vector2(750 + k * 172, 420), Vector2(166, 54), 17, func(): _cycle_weapon(kk))
		root.add_child(b)
		_w_btns.append(b)
	_main_btn = UiKit.button("", Vector2(240, 430), Vector2(250, 62), 22, _main_action)
	root.add_child(_main_btn)
	_sell_btn = UiKit.button("", Vector2(496, 430), Vector2(232, 62), 20, _sell)
	root.add_child(_sell_btn)
	root.add_child(UiKit.button("VOLTAR", Vector2(1100, 500), Vector2(166, 62), 22, func(): GameManager.go_menu()))

func _vid() -> String:
	return VehicleDatabase.vehicle_ids()[idx]

func _cycle(d: int) -> void:
	var n := VehicleDatabase.vehicle_ids().size()
	idx = (idx + d + n) % n
	_msg.text = ""
	_show_vehicle()

func _show_vehicle() -> void:
	var id := _vid()
	var v: Dictionary = VehicleDatabase.vehicle(id)
	var owned := GarageSystem.owned().has(id)
	var lv := GarageSystem.levels(id) if owned else {}
	var shown := GarageSystem.apply_upgrades(v, lv) if owned else v
	_name.text = String(v["name"])
	var st: Dictionary = v["stats"]
	_info.text = "%s\n%s\nVelocidade %d   Aceleração %d\nArmadura %d   Tração %d\nPeso: %s (%d kg)\nRodas: %d   Propulsão: %s ×%d\nStatus: %s" % [
		v["variant"], v["description"] if v.has("description") else "", st["speed"], st["accel"], st["armor"], st["traction"],
		v["weight_class"], int(shown["mass_kg"]), int(v["wheels"]["count"]), String(shown["aero"]["propulsion"]).to_upper(), int(shown["aero"]["propulsion_charges"]),
		("EQUIPADO" if GarageSystem.selected() == id else "na garagem") if owned else "à venda: " + UiKit.money(int(v["cost"]))]
	_refresh_ui()
	_rebuild_model(shown)

func _refresh_ui() -> void:
	var id := _vid()
	var owned := GarageSystem.owned().has(id)
	_credits.text = "Créditos: %s   Garagem %d/%d" % [UiKit.money(GarageSystem.credits()), GarageSystem.owned().size(), int(GarageSystem.eco()["garage_slots"])]
	var lv := GarageSystem.levels(id) if owned else {}
	for r in _rows:
		var sid: String = r["sub"]
		var l := int(lv.get(sid, 1))
		r["pips"].text = "■".repeat(l) + "□".repeat(5 - l)
		var b: Button = r["btn"]
		b.visible = owned
		r["pips"].visible = owned
		r["name"].modulate = Color(1, 1, 1, 1.0 if owned else 0.35)
		if l >= 5:
			b.text = "MÁXIMO"
			b.disabled = true
		else:
			var c := GarageSystem.upgrade_cost(sid, l + 1)
			b.text = "Nv%d  %s" % [l + 1, UiKit.money(c)]
			b.disabled = GarageSystem.credits() < c
	if owned:
		_main_btn.text = "EQUIPADO" if GarageSystem.selected() == id else "EQUIPAR"
		_main_btn.disabled = GarageSystem.selected() == id
		_sell_btn.visible = GarageSystem.owned().size() > 1
		_sell_btn.text = "VENDER +%s" % UiKit.money(GarageSystem.resale_value(id))
		var lo := GarageSystem.loadout(id)
		for k in 3:
			_w_btns[k].visible = true
			_w_btns[k].text = "%s:\n%s" % [SLOT_NAMES[k], WeaponDatabase.weapon(String(lo[SLOTS[k]]))["name"]]
	else:
		var cost := int(VehicleDatabase.vehicle(id)["cost"])
		_main_btn.text = "COMPRAR %s" % UiKit.money(cost)
		_main_btn.disabled = false
		_sell_btn.visible = false
		for b in _w_btns:
			b.visible = false

func _rebuild_model(vd: Dictionary) -> void:
	if DisplayServer.get_name() == "headless":
		return
	if model != null:
		model.queue_free()
	model = VehicleModel.new()
	add_child(model)
	var susp := SuspensionModule.new()
	susp.setup(vd)
	model.build(vd, Constants.PLAYER_COLORS[0], susp)
	model.position = Vector3(0, 0.1, 0)
	var longest := maxf(float(vd["body"]["length"]), 4.0)
	model.scale = Vector3.ONE * clampf(3.8 / longest, 0.5, 0.9)

func _main_action() -> void:
	var id := _vid()
	if GarageSystem.owned().has(id):
		GarageSystem.select(id)
		_msg.text = "%s equipado." % VehicleDatabase.vehicle(id)["name"]
	else:
		var err := GarageSystem.buy(id)
		_msg.text = err if err != "" else "Comprado! Equipe-o para usar nas corridas."
	_show_vehicle()

func _sell() -> void:
	var id := _vid()
	var back := GarageSystem.resale_value(id)
	var err := GarageSystem.sell(id)
	_msg.text = err if err != "" else "Vendido: +%s (70%% do valor investido)." % UiKit.money(back)
	_show_vehicle()

func _upgrade(sid: String) -> void:
	var err := GarageSystem.upgrade(_vid(), sid)
	_msg.text = err
	_show_vehicle()

func _cycle_weapon(k: int) -> void:
	var id := _vid()
	var lo: Dictionary = GarageSystem.loadout(id).duplicate()
	var ids := WeaponDatabase.ids(SLOTS[k])
	lo[SLOTS[k]] = String(ids[(ids.find(String(lo[SLOTS[k]])) + 1) % ids.size()])
	GarageSystem.set_loadout(id, lo)
	_refresh_ui()

func _process(delta: float) -> void:
	if model != null:
		_turn += delta * 0.7
		model.rotation.y = _turn
