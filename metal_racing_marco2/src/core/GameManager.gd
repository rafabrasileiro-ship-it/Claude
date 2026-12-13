extends Node
## Máquina de estados global: Boot, Menu, Garage, Race, Results, Lobby (autoload "GameManager").

const SCENES := {
	Constants.GameState.MENU: "res://scenes/MainMenu.tscn",
	Constants.GameState.RACE: "res://scenes/Race.tscn",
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

func go_menu() -> void:
	change_state(Constants.GameState.MENU)
