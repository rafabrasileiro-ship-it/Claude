class_name IsoCamera extends Camera3D
## Câmera isométrica 2.5D: FOV estreito, elevação 46°, azimute fixo 45°, look-ahead dinâmico e zoom adaptativo.

const ELEVATION := deg_to_rad(46.0)
const AZIMUTH := deg_to_rad(45.0)
const LOOKAHEAD_GAIN := 0.32
const LOOKAHEAD_MAX := 9.0

var target: Node3D = null
var base_distance := 34.0
var focus := Vector3.ZERO
var distance := 34.0
var _shake_t := 0.0
var _shake_total := 0.01
var _shake_amp := 0.0

func _ready() -> void:
	fov = 30.0
	near = 2.0
	far = 500.0
	current = true
	EventBus.camera_shake.connect(_on_shake)

func _on_shake(intensity: float, duration_ms: int) -> void:
	_shake_amp = intensity
	_shake_total = maxf(duration_ms / 1000.0, 0.01)
	_shake_t = _shake_total

func snap() -> void:
	if target == null:
		return
	focus = target.global_position
	distance = base_distance
	_place(0.0)

func _process(delta: float) -> void:
	if target == null:
		return
	var vel := Vector3.ZERO
	if target is RigidBody3D:
		vel = (target as RigidBody3D).linear_velocity
	var flat := Vector3(vel.x, 0.0, vel.z) * LOOKAHEAD_GAIN
	if flat.length() > LOOKAHEAD_MAX:
		flat = flat.normalized() * LOOKAHEAD_MAX
	var desired := target.global_position + flat
	focus = focus.lerp(desired, 1.0 - exp(-5.0 * delta))
	# zoom: +12% em velocidade máxima ou salto alto
	var z := clampf(vel.length() / 48.0, 0.0, 1.0)
	z = maxf(z, clampf((vel.y - 3.0) / 8.0, 0.0, 1.0))
	distance = lerpf(distance, base_distance * (1.0 + 0.12 * z), 1.0 - exp(-2.0 * delta))
	_place(delta)

func _place(delta: float) -> void:
	var dir := Vector3(sin(AZIMUTH) * cos(ELEVATION), sin(ELEVATION), cos(AZIMUTH) * cos(ELEVATION))
	var off := Vector3.ZERO
	if _shake_t > 0.0:
		_shake_t = maxf(0.0, _shake_t - delta)
		var k := _shake_t / _shake_total
		off = Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5) * _shake_amp * k
	global_position = focus + dir * distance + off
	look_at(focus + off, Vector3.UP)
