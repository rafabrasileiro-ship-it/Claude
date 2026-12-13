class_name WeaponDatabase extends RefCounted
## Catálogo de armas carregado de data/weapons.json.

static var _w: Dictionary = {}
static var _order := {"primary": [], "heavy": [], "rear": []}

static func _load() -> void:
	if not _w.is_empty():
		return
	var d = JSON.parse_string(FileAccess.get_file_as_string("res://data/weapons.json"))
	for e in d["weapons"]:
		_w[e["id"]] = e
		_order[e["slot"]].append(e["id"])

static func weapon(id: String) -> Dictionary:
	_load()
	return _w[id]

static func ids(slot: String) -> Array:
	_load()
	return _order[slot]
