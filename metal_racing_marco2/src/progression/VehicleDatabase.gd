class_name VehicleDatabase extends RefCounted
## Catálogo de chassis e planetas carregado de data/*.json (cache estático).

static var _vehicles: Dictionary = {}
static var _order: Array[String] = []
static var _planets: Dictionary = {}

static func _load() -> void:
	if not _vehicles.is_empty():
		return
	var v = JSON.parse_string(FileAccess.get_file_as_string("res://data/vehicles.json"))
	for e in v["vehicles"]:
		_vehicles[e["id"]] = e
		_order.append(e["id"])
	var p = JSON.parse_string(FileAccess.get_file_as_string("res://data/planets.json"))
	for e in p["planets"]:
		_planets[e["id"]] = e

static func vehicle(id: String) -> Dictionary:
	_load()
	return _vehicles[id]

static func vehicle_ids() -> Array[String]:
	_load()
	return _order

static func planet(id: String) -> Dictionary:
	_load()
	return _planets[id]
