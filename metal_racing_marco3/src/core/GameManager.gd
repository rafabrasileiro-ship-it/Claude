extends Node
## Máquina de estados global: Boot, Menu, Garage, Race, Results, Lobby (autoload "GameManager").

const SCENES := {
	Constants.GameState.MENU: "res://scenes/MainMenu.tscn",
	Constants.GameState.RACE: "res://scenes/Race.tscn",
	Constants.GameState.GARAGE: "res://scenes/Garage.tscn",
	Constants.GameState.CAMPAIGN: "res://scenes/Campaign.tscn",
}

var state: int = Constants.GameState.BOOT
var host: Node = null
var current: Node = null
var params: Dictionary = {}
var autostart_disabled := false     # os testes automatizados desligam a ida ao menu

func attach(root: Node) -> void:
	host = root

func change_state(new_state: int, new_params: Dictionary = {}) -> void:
	params = new_params
	if current != null and is_instance_valid(current):
		current.queue_free()
		current = null
	state = new_state
	if SCENES.has(new_state) and host != null:
		var scene: PackedScene = load(SCENES[new_state])
		current = scene.instantiate()
		host.add_child(current)
	EventBus.state_changed.emit(new_state)

func start_race(vehicle_id: String, planet_id: String, laps: int, loadout: Dictionary = {}) -> void:
	var p := {"vehicle_id": vehicle_id, "planet_id": planet_id, "laps": laps}
	if not loadout.is_empty():
		p["loadout"] = loadout
	change_state(Constants.GameState.RACE, p)

func start_race_ex(p: Dictionary) -> void:
	change_state(Constants.GameState.RACE, p)

## Corrida de campanha: veículo e armas vêm da garagem; rivais e dificuldade, da campanha.
func start_campaign_race(cp: Dictionary) -> void:
	var vid := GarageSystem.selected()
	change_state(Constants.GameState.RACE, {
		"vehicle_id": vid, "planet_id": cp["planet_id"], "laps": cp["laps"], "loadout": GarageSystem.loadout(vid),
		"reverse": cp["reverse"], "difficulty": cp["difficulty"], "rivals": cp["rivals"],
		"campaign": {"division": cp["division"], "index": cp["index"], "final": cp["final"], "title": cp["title"]}})

func go_garage() -> void:
	change_state(Constants.GameState.GARAGE)

func go_campaign() -> void:
	change_state(Constants.GameState.CAMPAIGN)

func go_menu() -> void:
	change_state(Constants.GameState.MENU)
