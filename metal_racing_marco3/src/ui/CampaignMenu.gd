extends Control
## Campanha: 6 planetas, divisões B e A (com Final Planetária), pontos de campeonato e desbloqueios.

const HAZ := {
	"chem_vi": "Poças de ácido (dano contínuo), rampas e trechos de metal.",
	"drakonis": "Jatos térmicos periódicos, lava fora da pista, armas aquecem 25% mais rápido.",
	"nho": "Placas de gelo vivo (drift extremo) e ventos laterais nas pontes.",
	"bogmire": "Lama densa, esporos explosivos e poças de ácido.",
	"new_mojave": "Tempestades de areia (visibilidade reduzida), dunas e cristas de salto.",
	"inferno_prime": "Lava, relâmpagos EMP aleatórios e trechos sem mureta.",
}
var planet := "chem_vi"
var division := "B"
var _list: Array = []
var _title: Label
var _desc: Label
var _status: Label
var _go: Button
var _reset: Button
var _div_btns := {}
var _credits: Label

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = Color(0.05, 0.06, 0.08)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	add_child(UiKit.label("CAMPANHA", 44, Vector2(30, 14), Color(0.95, 0.45, 0.15)))
	_credits = UiKit.label("", 24, Vector2(900, 24), Color(1, 0.88, 0.4))
	add_child(_credits)
	var y := 86.0
	for i in Campaign.PLANETS.size():
		var pid: String = Campaign.PLANETS[i]
		var b := UiKit.button("", Vector2(30, y), Vector2(330, 62), 24, func(): _pick(pid))
		add_child(b)
		_list.append(b)
		y += 70.0
	_title = UiKit.label("", 38, Vector2(400, 90), Color(1, 0.7, 0.3))
	add_child(_title)
	_desc = UiKit.label("", 21, Vector2(400, 142), Color(0.85, 0.9, 0.95), 840.0)
	_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_desc)
	for k in 2:
		var d: String = ["B", "A"][k]
		var b := UiKit.button("", Vector2(400 + k * 310, 292), Vector2(300, 60), 22, func(): _pick_div(d))
		add_child(b)
		_div_btns[d] = b
	_status = UiKit.label("", 22, Vector2(400, 362), Color.WHITE, 840.0)
	add_child(_status)
	_go = UiKit.button("", Vector2(400, 462), Vector2(420, 70), 26, _start)
	add_child(_go)
	_reset = UiKit.button("REINICIAR DIVISÃO", Vector2(830, 468), Vector2(260, 58), 20, _do_reset)
	add_child(_reset)
	add_child(UiKit.button("VOLTAR", Vector2(1100, 500), Vector2(150, 58), 22, func(): GameManager.go_menu()))
	# abre na última divisão/planeta disponíveis
	for pid in Campaign.PLANETS:
		if Campaign.is_planet_unlocked(pid):
			planet = pid
	_refresh()

func _pick(pid: String) -> void:
	if Campaign.is_planet_unlocked(pid):
		planet = pid
		division = "B"
		_refresh()

func _pick_div(d: String) -> void:
	if Campaign.division_open(planet, d):
		division = d
		_refresh()

func _refresh() -> void:
	_credits.text = "Créditos: %s" % UiKit.money(GarageSystem.credits())
	for i in _list.size():
		var pid: String = Campaign.PLANETS[i]
		var p: Dictionary = VehicleDatabase.planet(pid)
		var ok := Campaign.is_planet_unlocked(pid)
		_list[i].text = ("%d. %s" % [i + 1, p["name"]]) if ok else "%d. 🔒 %s" % [i + 1, p["name"]]
		_list[i].disabled = not ok
		_list[i].modulate = Color(1, 0.8, 0.5) if pid == planet else Color.WHITE
	var pl: Dictionary = VehicleDatabase.planet(planet)
	_title.text = String(pl["name"])
	_desc.text = "%s\nGravidade %.2f G · Atrito %.2f · Prêmio ×%.1f\nPerigos: %s\nRivais: %s" % [pl["description"], pl["gravity"], pl["grip"], pl["tier"], HAZ[planet], ", ".join(Campaign.RIVALS[planet].map(func(id): return VehicleDatabase.vehicle(id)["name"]))]
	for d in ["B", "A"]:
		var b: Button = _div_btns[d]
		var open := Campaign.division_open(planet, d)
		b.text = "Divisão %s — %d/%d  %d pts" % [d, Campaign.done(planet, d), Campaign.race_count(d), Campaign.points(planet, d)] if open else "Divisão %s 🔒" % d
		b.disabled = not open
		b.modulate = Color(1, 0.8, 0.5) if d == division else Color.WHITE
	var need := int(GarageSystem.eco()["unlock_division_a"] if division == "B" else GarageSystem.eco()["unlock_next_planet"])
	var done := Campaign.done(planet, division)
	var total := Campaign.race_count(division)
	var txt := "Pontos: %d / %d necessários para %s" % [Campaign.points(planet, division), need, "abrir a Divisão A" if division == "B" else "liberar o próximo planeta"]
	_go.visible = not Campaign.is_complete(planet, division)
	_reset.visible = Campaign.needs_reset(planet, division)
	if Campaign.is_complete(planet, division):
		txt += "\nDivisão concluída." + (" Pontos insuficientes — reinicie a divisão." if _reset.visible else "")
	else:
		var rp := Campaign.race_params(planet, division, done)
		txt += "\nPróxima: %s — %d voltas%s" % [rp["title"], rp["laps"], " (sentido inverso)" if rp["reverse"] else ""]
		_go.text = "CORRER: %s" % rp["title"]
	_status.text = txt

func _start() -> void:
	GameManager.start_campaign_race(Campaign.race_params(planet, division, Campaign.done(planet, division)))

func _do_reset() -> void:
	Campaign.reset_division(planet, division)
	_refresh()
