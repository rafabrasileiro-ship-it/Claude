class_name SuspensionModule extends RefCounted
## Módulo 4 — suspensão: raycast independente por roda (4 ou 6), mola/amortecedor e batente.

var rest_length := 0.45
var spring := 17000.0
var damping := 2500.0
var max_travel := 0.3
var wheel_radius := 0.36
var mounts: Array[Vector3] = []
var is_front: Array[bool] = []
var is_driven: Array[bool] = []

# resultado do último tick, por roda
var hit: Array[bool] = []
var point: Array[Vector3] = []
var normal: Array[Vector3] = []
var load_n := PackedFloat32Array()
var compression := PackedFloat32Array()
var forces: Array[Vector3] = []
var grounded_count := 0
var ground_normal := Vector3.UP

func setup(d: Dictionary) -> void:
	var s: Dictionary = d["suspension"]
	var w: Dictionary = d["wheels"]
	rest_length = float(s["rest_length"])
	spring = float(s["spring_stiffness"])
	damping = float(s["damping"])
	max_travel = float(s["max_travel"])
	wheel_radius = float(w["radius"])
	var wb := float(w["wheel_base"])
	var tw := float(w["track_width"])
	var axles: Array = w["axles"]
	var awd: bool = String(w["drive"]) == "AWD"
	mounts.clear(); is_front.clear(); is_driven.clear()
	for ai in axles.size():
		for sd in [-1.0, 1.0]:
			mounts.append(Vector3(sd * tw * 0.5, 0.0, float(axles[ai]) * wb))   # frente = -Z
			is_front.append(ai == int(w["steered_axle"]))
			is_driven.append(awd or ai == axles.size() - 1)
	var n := mounts.size()
	hit.resize(n); point.resize(n); normal.resize(n); forces.resize(n)
	load_n.resize(n); compression.resize(n)
	for i in n:
		hit[i] = false; point[i] = Vector3.ZERO; normal[i] = Vector3.UP; forces[i] = Vector3.ZERO

func wheel_count() -> int:
	return mounts.size()

func update(body: RigidBody3D, space: PhysicsDirectSpaceState3D) -> void:
	var xf := body.global_transform
	var up := xf.basis.y
	var down := -up
	var com := body.to_global(body.center_of_mass)
	grounded_count = 0
	var nsum := Vector3.ZERO
	for i in mounts.size():
		var o := xf * mounts[i]
		var q := PhysicsRayQueryParameters3D.create(o, o + down * (rest_length + wheel_radius), Constants.LAYER_WORLD, [body.get_rid()])
		var r := space.intersect_ray(q)
		if r.is_empty() or (r["normal"] as Vector3).dot(Vector3.UP) < 0.35:
			hit[i] = false; load_n[i] = 0.0; compression[i] = 0.0; forces[i] = Vector3.ZERO
			continue
		var p: Vector3 = r["position"]
		var n: Vector3 = r["normal"]
		var comp := rest_length + wheel_radius - o.distance_to(p)
		var pv := body.linear_velocity + body.angular_velocity.cross(o - com)
		var rate := pv.dot(down)                   # > 0 quando comprime
		var f := spring * comp + damping * (rate if rate > 0.0 else rate * 1.25)
		if comp > max_travel:
			f += (comp - max_travel) * spring * 8.0   # batente
		f = maxf(f, 0.0)
		# a força de mola empurra na direção do corpo (suavizada com a normal do solo)
		var dir := (n + up).normalized()
		hit[i] = true; point[i] = p; normal[i] = n
		load_n[i] = f; compression[i] = comp
		forces[i] = dir * f
		grounded_count += 1
		nsum += n
	ground_normal = nsum.normalized() if grounded_count > 0 else Vector3.UP
