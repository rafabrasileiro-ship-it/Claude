extends SceneTree
func _initialize() -> void:
	await process_frame
	var w := Node3D.new(); root.add_child(w)
	var g := StaticBody3D.new(); g.collision_layer = 1
	var cs := CollisionShape3D.new(); var bx := BoxShape3D.new(); bx.size = Vector3(4000, 2, 4000); cs.shape = bx; cs.position = Vector3(0, -1, 0); g.add_child(cs); w.add_child(g)
	var db = load("res://src/progression/VehicleDatabase.gd")
	for id in ["dirt_devil", "brutus_6x6", "frostbite"]:
		var v = load("res://src/physics/VehicleController.gd").new()
		w.add_child(v)
		v.setup(db.vehicle(id), db.planet("chem_vi"), 0, null)
		v.global_transform = Transform3D(Basis.IDENTITY, Vector3(0, 0.95, 0))
		v.locked = false
		v.in_throttle = 1.0
		for i in 60 * 8:
			await physics_frame
			if i % 120 == 0:
				print("%s t=%d pos=(%.2f,%.2f,%.2f) yawrate=%.4f roll=%.4f speed=%.1f" % [id, i / 60, v.global_position.x, v.global_position.y, v.global_position.z, v.angular_velocity.y, v.angular_velocity.z, v.speed_ms])
		v.queue_free()
		await physics_frame
	quit()
