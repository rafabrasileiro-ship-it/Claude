extends Node
## Unifica toque (3 modos), gamepad e teclado (debug) em um único estado de entrada (autoload "InputRouter").
## O TouchControls escreve nos campos touch_*; a corrida chama sample() uma vez por tick de física.

# Estado vindo do TouchControls
var touch_left := false
var touch_right := false
var touch_brake := false
var touch_gas := false
var touch_fire := [false, false, false]     # primária, pesada, traseira
var touch_propulsion := false
var joy_steer := 0.0                        # modo B: -1..1
var joy_brake := false

var _prop_prev := false
var _tilt_origin := 0.0
var _tilt_ready := false

func control_mode() -> int:
	return int(SaveManager.get_value("control_mode"))

func auto_accel() -> bool:
	return bool(SaveManager.get_value("auto_accel"))

func calibrate_tilt() -> void:
	_tilt_origin = _tilt_raw()
	_tilt_ready = true

func _tilt_raw() -> float:
	var a := Input.get_accelerometer()
	# paisagem: o eixo y do aparelho aponta para o lado; o sinal inverte na paisagem invertida
	var s := 1.0
	if DisplayServer.screen_get_orientation() == DisplayServer.SCREEN_REVERSE_LANDSCAPE:
		s = -1.0
	return a.y * s / Constants.BASE_GRAVITY

func _dead(v: float, dz: float) -> float:
	if absf(v) <= dz:
		return 0.0
	return signf(v) * (absf(v) - dz) / (1.0 - dz)

## Entrada do tick atual: steer (-1 esquerda .. +1 direita), throttle, brake, disparos e propulsão (borda de subida).
func sample() -> Dictionary:
	var steer := 0.0
	var brake := 0.0
	var gas := 0.0
	var key_l := Input.is_physical_key_pressed(KEY_LEFT) or Input.is_physical_key_pressed(KEY_A)
	var key_r := Input.is_physical_key_pressed(KEY_RIGHT) or Input.is_physical_key_pressed(KEY_D)
	steer += (1.0 if key_r else 0.0) - (1.0 if key_l else 0.0)
	if Input.is_physical_key_pressed(KEY_DOWN) or Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_SPACE):
		brake = 1.0
	if Input.is_physical_key_pressed(KEY_UP) or Input.is_physical_key_pressed(KEY_W):
		gas = 1.0
	# gamepad
	var ax := Input.get_joy_axis(0, JOY_AXIS_LEFT_X)
	steer += _dead(ax, float(SaveManager.get_value("steer_deadzone")))
	brake = maxf(brake, Input.get_joy_axis(0, JOY_AXIS_TRIGGER_LEFT))
	gas = maxf(gas, Input.get_joy_axis(0, JOY_AXIS_TRIGGER_RIGHT))
	var prop: bool = Input.is_physical_key_pressed(KEY_SHIFT) or Input.is_joy_button_pressed(0, JOY_BUTTON_Y) or touch_propulsion
	var fire1: bool = Input.is_physical_key_pressed(KEY_J) or Input.is_joy_button_pressed(0, JOY_BUTTON_A) or touch_fire[0]
	var fire2: bool = Input.is_physical_key_pressed(KEY_K) or Input.is_joy_button_pressed(0, JOY_BUTTON_X) or touch_fire[1]
	var fire3: bool = Input.is_physical_key_pressed(KEY_L) or Input.is_joy_button_pressed(0, JOY_BUTTON_B) or touch_fire[2]
	# toque
	match control_mode():
		Constants.ControlMode.BUTTONS:
			steer += (1.0 if touch_right else 0.0) - (1.0 if touch_left else 0.0)
			if touch_brake:
				brake = 1.0
		Constants.ControlMode.JOYSTICK:
			steer += joy_steer
			if joy_brake:
				brake = 1.0
		Constants.ControlMode.TILT:
			if not _tilt_ready:
				calibrate_tilt()
			steer += clampf(_dead(_tilt_raw() - _tilt_origin, float(SaveManager.get_value("tilt_deadzone"))) * 2.2, -1.0, 1.0)
			if touch_brake:
				brake = 1.0
	if touch_gas:
		gas = 1.0
	var throttle := 1.0 if auto_accel() else gas
	if brake > 0.5:
		throttle = 0.0
	var edge := prop and not _prop_prev
	_prop_prev = prop
	return {
		"steer": clampf(steer, -1.0, 1.0), "throttle": throttle, "brake": clampf(brake, 0.0, 1.0),
		"fire_primary": fire1, "fire_heavy": fire2, "fire_rear": fire3, "use_propulsion": edge,
	}

func clear_touch() -> void:
	touch_left = false; touch_right = false; touch_brake = false; touch_gas = false
	touch_fire = [false, false, false]; touch_propulsion = false
	joy_steer = 0.0; joy_brake = false
