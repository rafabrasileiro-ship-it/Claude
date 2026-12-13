extends SceneTree
## Menu principal, Garagem e Campanha: instancia as telas, aciona botões e confere compra/upgrade/venda e início de corrida de campanha.

var bad := 0
func check(ok: bool, msg: String) -> void:
	print(("  ok  " if ok else "  ERRO ") + msg)
	if not ok: bad += 1

func _press(n: Node, text_part: String) -> bool:
	for c in n.find_children("*", "Button", true, false):
		if String(c.text).contains(text_part) and c.visible and not c.disabled:
			c.pressed.emit()
			return true
	return false

func _initialize() -> void:
	var gm: Node = root.get_node("GameManager")
	var sv: Node = root.get_node("SaveManager")
	gm.autostart_disabled = true
	sv.data = sv.DEFAULTS.duplicate(true)
	sv.set_value("credits", 60000)
	var main = load("res://scenes/Main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	gm.change_state(1)
	await process_frame
	check(gm.current != null, "menu principal criado")
	gm.go_garage()
	await process_frame
	await process_frame
	var g = gm.current
	check(g.get_script().resource_path.ends_with("Garage.gd"), "garagem aberta")
	sv.set_value("credits", 60000)
	g._show_vehicle()
	check(_press(g, "Nv2"), "upgrade pelo botão (Nv2)")
	check(sv.get_value("garage")["upgrades"]["dirt_devil"].size() == 1, "upgrade gravado")
	g._cycle(1)
	await process_frame
	print("   idx=", g.idx, " creditos=", sv.get_value("credits"), " vid=", g._vid())
	check(_press(g, "COMPRAR"), "comprar Marauder")
	check(sv.get_value("garage")["owned"].size() == 2, "2 veículos na garagem (%s)" % g._msg.text)
	check(_press(g, "EQUIPAR"), "equipar")
	check(sv.get_value("garage")["selected"] == "marauder", "Marauder equipado")
	var w0: String = str(sv.get_value("garage")["loadouts"].get("marauder", ""))
	g._cycle_weapon(0)
	check(str(sv.get_value("garage")["loadouts"]["marauder"]["primary"]) != "plasma", "troca de arma primária salva")
	var c0: int = int(sv.get_value("credits"))
	check(_press(g, "VENDER"), "vender")
	check(int(sv.get_value("credits")) > c0 and sv.get_value("garage")["owned"].size() == 1, "venda creditou e removeu")
	gm.go_campaign()
	await process_frame
	await process_frame
	var cm = gm.current
	check(cm.get_script().resource_path.ends_with("CampaignMenu.gd"), "campanha aberta")
	check(_press(cm, "CORRER"), "iniciar corrida de campanha")
	await process_frame
	await process_frame
	var rs = gm.current
	check(rs is Node3D and rs.campaign.has("division") and rs.planet_id == "chem_vi" and rs.drones.size() == 3, "corrida de campanha criada com 3 rivais")
	check(rs.laps == 3 and rs.vehicle_id == "dirt_devil", "3 voltas, veículo da garagem")
	print("RESULTADO: problemas=%d" % bad)
	quit(bad)
