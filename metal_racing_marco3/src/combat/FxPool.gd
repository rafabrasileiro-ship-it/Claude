class_name FxPool extends Node3D
## Pool de efeitos visuais baratos (esferas/caixas emissivas): faíscas, fogo, fumaça, explosões e destroços.

const SIZE := 110

class Fx extends RefCounted:
	var mi: MeshInstance3D
	var mat: StandardMaterial3D
	var active := false
	var vel := Vector3.ZERO
	var grav := 0.0
	var life := 0.0
	var t := 0.0
	var s0 := 1.0
	var s1 := 1.0
	var color := Color.WHITE
	var spin := Vector3.ZERO

var items: Array[Fx] = []
var visuals := true
var _cursor := 0
var _sphere: SphereMesh
var _box: BoxMesh

func setup(vis: bool) -> void:
	visuals = vis
	if not visuals:
		return
	_sphere = SphereMesh.new()
	_sphere.radius = 0.5; _sphere.height = 1.0
	_sphere.radial_segments = 8; _sphere.rings = 4
	_box = BoxMesh.new()
	_box.size = Vector3.ONE
	for i in SIZE:
		var f := Fx.new()
		f.mi = MeshInstance3D.new()
		f.mat = StandardMaterial3D.new()
		f.mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		f.mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		f.mi.material_override = f.mat
		f.mi.visible = false
		f.mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(f.mi)
		items.append(f)

## kind: "sphere" ou "box".
func spawn(kind: String, pos: Vector3, vel: Vector3, color: Color, s0: float, s1: float, life: float, grav := 0.0, spin := Vector3.ZERO) -> void:
	if not visuals or items.is_empty():
		return
	var f: Fx = null
	for k in SIZE:
		var c := items[(_cursor + k) % SIZE]
		if not c.active:
			f = c
			_cursor = (_cursor + k + 1) % SIZE
			break
	if f == null:
		f = items[_cursor]
		_cursor = (_cursor + 1) % SIZE
	f.active = true
	f.mi.mesh = _sphere if kind == "sphere" else _box
	f.mi.position = pos
	f.mi.rotation = Vector3(randf() * TAU, randf() * TAU, 0.0) if kind == "box" else Vector3.ZERO
	f.vel = vel; f.grav = grav; f.life = maxf(life, 0.01); f.t = 0.0
	f.s0 = s0; f.s1 = s1; f.color = color; f.spin = spin
	f.mi.scale = Vector3.ONE * s0
	f.mat.albedo_color = color
	f.mi.visible = true

func _process(delta: float) -> void:
	for f in items:
		if not f.active:
			continue
		f.t += delta
		if f.t >= f.life:
			f.active = false
			f.mi.visible = false
			continue
		var k := f.t / f.life
		f.vel.y -= f.grav * delta
		f.mi.position += f.vel * delta
		f.mi.rotation += f.spin * delta
		f.mi.scale = Vector3.ONE * lerpf(f.s0, f.s1, k)
		f.mat.albedo_color = Color(f.color.r, f.color.g, f.color.b, f.color.a * (1.0 - k * k))

func active_count() -> int:
	var n := 0
	for f in items:
		if f.active:
			n += 1
	return n
