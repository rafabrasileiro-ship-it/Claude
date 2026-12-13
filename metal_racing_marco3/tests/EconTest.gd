extends SceneTree
## Garagem (compra, limite de 3, upgrades 1–5, revenda 70%), bônus de upgrade, premiação e campanha (pontos e desbloqueios).

var bad := 0
func check(ok: bool, msg: String) -> void:
	print(("  ok  " if ok else "  ERRO ") + msg)
	if not ok: bad += 1

func _initialize() -> void:
	var sv: Node = root.get_node("SaveManager")
	root.get_node("GameManager").autostart_disabled = true
	await process_frame
	var G = load("res://src/progression/GarageSystem.gd")
	var C = load("res://src/progression/Campaign.gd")
	var R = load("res://src/progression/Rewards.gd")
	sv.data = sv.DEFAULTS.duplicate(true)
	print("== Garagem")
	check(G.owned() == ["dirt_devil"] and G.credits() == 5000, "começa com Dirt Devil e 5.000 Cr")
	check(G.upgrade("dirt_devil", "engine") == "" and G.credits() == 1500, "Motor Nv2 custa 3.500 Cr")
	check(G.upgrade("dirt_devil", "engine") != "", "sem crédito para Nv3")
	check(G.levels("dirt_devil")["engine"] == 2, "nível 2 gravado")
	check(G.buy("marauder") != "", "Marauder (18.000) recusado sem créditos")
	sv.set_value("credits", 1500000)
	check(G.buy("marauder") == "" and G.buy("havoc_x1") == "" and G.owned().size() == 3, "compra 2 chassis (3/3)")
	check(G.buy("brutus_6x6") != "", "garagem cheia (máx. 3)")
	for sub in G.subsystems():
		for i in 4:
			G.upgrade("havoc_x1", sub["id"])
	var lv: Dictionary = G.levels("havoc_x1")
	check(lv.values().all(func(x): return x == 5), "todos os 7 subsistemas em Nv5")
	check(G.upgrade("havoc_x1", "engine") == "Nível máximo", "Nv5 é o máximo")
	var sum := 0
	for sub in G.subsystems():
		for c in sub["costs"]: sum += int(c)
	check(sum == 3500+8000+16000+30000 + 3000+7000+14000+26000 + 2800+6500+13000+24000 + 3500+8500+17500+32000 + 2500+5500+11000+21000 + 4000+9500+19000+34000 + 4000+9500+19000+35000, "tabela de custos = documento (%d Cr)" % sum)
	check(G.invested("havoc_x1") == 140000 + sum, "valor investido = chassi + upgrades (%d)" % G.invested("havoc_x1"))
	var before: int = G.credits()
	var back: int = G.resale_value("havoc_x1")
	check(back == int(floor((140000 + sum) * 0.7)), "revenda = 70%% (%d)" % back)
	check(G.sell("havoc_x1") == "" and G.credits() == before + back and not G.owned().has("havoc_x1"), "venda credita 70%")
	var vd: Dictionary = load("res://src/progression/VehicleDatabase.gd").vehicle("dirt_devil")
	var up = G.apply_upgrades(vd, {"engine": 5, "tires": 5, "suspension": 5, "armor": 5, "brakes": 5, "propulsion": 5, "cooling": 5})
	check(is_equal_approx(up["engine"]["peak_torque"], vd["engine"]["peak_torque"] * 1.28), "Motor Nv5: +28% torque")
	check(is_equal_approx(up["engine"]["top_speed_kph"], vd["engine"]["top_speed_kph"] * 1.2), "Motor Nv5: +20% vel. máx.")
	check(is_equal_approx(up["armor_max"], vd["armor_max"] * 1.72), "Armadura Nv5: +72% HP")
	check(up["aero"]["propulsion_charges"] == vd["aero"]["propulsion_charges"] + 2, "Propulsão Nv3 e Nv5: +1 carga cada")
	var ex = G.weapon_extras({"cooling": 5})
	check(is_equal_approx(ex["heat_mult"], 0.6) and ex["ammo_bonus"] == 2, "Resfriamento Nv5: -40% calor, +2 cargas")
	check(vd["armor_max"] != up["armor_max"] and vd["engine"]["peak_torque"] == load("res://src/progression/VehicleDatabase.gd").vehicle("dirt_devil")["engine"]["peak_torque"], "apply_upgrades não altera o catálogo")
	print("== Premiação")
	var r1 = R.compute(1.0, 1, true, 0)
	check(r1["credits"] == 10000 + 1500 + 2000 and r1["points"] == 400, "1º + volta rápida + sem morrer = 13.500 Cr, 400 pts")
	var r4 = R.compute(3.5, 4, false, 2)
	check(r4["credits"] == 7000 and r4["points"] == 100, "4º no tier 3,5× = 7.000 Cr, 100 pts")
	print("== Campanha")
	sv.data = sv.DEFAULTS.duplicate(true)
	check(C.unlocked_planets() == 1 and C.division_open("chem_vi", "B") and not C.division_open("chem_vi", "A"), "só Chem VI/B aberto")
	check(not C.is_planet_unlocked("drakonis"), "Drakonis bloqueado")
	var pts := 0
	for i in 4:
		pts += C.record("chem_vi", "B", i, 1)
	check(pts == 1600 and C.is_complete("chem_vi", "B"), "4 vitórias = 1.600 pts, Divisão B completa")
	check(C.division_open("chem_vi", "A"), "Divisão A desbloqueada (≥ 1.000 pts)")
	check(C.record("chem_vi", "B", 0, 1) == 0, "repetir corrida concluída não dá pontos")
	for i in 5:
		C.record("chem_vi", "A", i, 2)
	check(C.points("chem_vi", "A") == 1500 and C.unlocked_planets() == 2, "A + Final (1.500 pts ≥ 1.300) libera Drakonis")
	var p = C.race_params("chem_vi", "A", 4)
	check(p["final"] and p["laps"] == 5, "5ª da Divisão A é a Final Planetária (5 voltas)")
	check(C.race_params("nho", "B", 1)["reverse"] and not C.race_params("nho", "B", 0)["reverse"], "corridas alternam o sentido da pista")
	for i in 4: C.record("drakonis", "B", i, 4)
	check(C.points("drakonis", "B") == 400 and C.needs_reset("drakonis", "B") and not C.division_open("drakonis", "A"), "4 últimos lugares: sem pontos para a Divisão A")
	C.reset_division("drakonis", "B")
	check(C.done("drakonis", "B") == 0 and C.points("drakonis", "B") == 0, "reiniciar divisão")
	var diffs := []
	for pid in C.PLANETS:
		diffs.append(snappedf(C.race_params(pid, "B", 0)["difficulty"], 0.001))
	check(diffs == diffs.duplicate() and diffs[5] > diffs[0], "dificuldade cresce por planeta %s" % str(diffs))
	print("RESULTADO: problemas=%d" % bad)
	quit(bad)
