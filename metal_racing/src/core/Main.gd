extends Node
## Cena raiz: hospeda a tela atual (menu, corrida, ...) como filha.

func _ready() -> void:
	GameManager.attach(self)
	if not GameManager.autostart_disabled:
		GameManager.change_state(Constants.GameState.MENU)
