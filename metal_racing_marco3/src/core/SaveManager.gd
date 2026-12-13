extends Node
## Persistência em JSON com assinatura (SHA-256) para detectar arquivo adulterado ou corrompido.

const PATH := "user://metal_racing_save.json"
const SALT := "metal-racing-save-v1"

const DEFAULTS := {
	"control_mode": 0,        # Constants.ControlMode
	"auto_accel": true,
	"steer_deadzone": 0.08,
	"tilt_deadzone": 0.06,
	"vehicle_id": "dirt_devil",
	"planet_id": "chem_vi",
	"laps": 4,
	"credits": 5000,
	"best_laps": {},          # "planeta:veiculo" -> segundos
	"garage": {"owned": ["dirt_devil"], "selected": "dirt_devil", "upgrades": {}, "loadouts": {}},
	"campaign": {"unlocked_planets": 1, "progress": {}},
}

var data: Dictionary = {}

func _ready() -> void:
	load_game()

func _sign(payload: String) -> String:
	return (payload + SALT).sha256_text()

func save_game() -> void:
	var payload := JSON.stringify(data, "", true)
	var f := FileAccess.open(PATH, FileAccess.WRITE)
	if f == null:
		push_warning("SaveManager: não foi possível gravar %s" % PATH)
		return
	f.store_string(JSON.stringify({"data": payload, "sig": _sign(payload)}))

func load_game() -> void:
	data = DEFAULTS.duplicate(true)
	if not FileAccess.file_exists(PATH):
		return
	var text := FileAccess.get_file_as_string(PATH)
	var outer = JSON.parse_string(text)
	if typeof(outer) != TYPE_DICTIONARY or not outer.has("data") or not outer.has("sig"):
		push_warning("SaveManager: arquivo inválido, usando padrões")
		return
	if _sign(str(outer["data"])) != str(outer["sig"]):
		push_warning("SaveManager: assinatura não confere, usando padrões")
		return
	var inner = JSON.parse_string(str(outer["data"]))
	if typeof(inner) != TYPE_DICTIONARY:
		return
	for key in DEFAULTS:
		if inner.has(key) and typeof(inner[key]) == typeof(DEFAULTS[key]):
			data[key] = inner[key]
		elif inner.has(key) and typeof(DEFAULTS[key]) == TYPE_FLOAT and typeof(inner[key]) == TYPE_INT:
			data[key] = float(inner[key])
	data["control_mode"] = clampi(int(data["control_mode"]), 0, 2)
	data["laps"] = clampi(int(data["laps"]), 1, 10)

func get_value(key: String) -> Variant:
	return data.get(key, DEFAULTS.get(key))

func set_value(key: String, value: Variant, autosave := true) -> void:
	data[key] = value
	if autosave:
		save_game()

func record_lap(planet_id: String, vehicle_id: String, seconds: float) -> bool:
	var key := "%s:%s" % [planet_id, vehicle_id]
	var best: Dictionary = data["best_laps"]
	if not best.has(key) or seconds < float(best[key]):
		best[key] = seconds
		save_game()
		return true
	return false
