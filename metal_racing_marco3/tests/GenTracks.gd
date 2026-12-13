extends SceneTree
func _initialize() -> void:
	for id in ["chem_vi","drakonis","nho","bogmire","new_mojave","inferno_prime"]:
		for rev in [false, true]:
			var d: Dictionary = load("res://src/tracks/planets/PlanetTracks.gd").definition(id, rev)
			var t = load("res://src/tracks/TrackSplineBuilder.gd").build(d)
			var kmax := 0.0
			for k in t.curvature: kmax = maxf(kmax, absf(k))
			var ymax := -999.0; var ymin := 999.0; var slope := 0.0
			for i in t.count:
				ymax = maxf(ymax, t.points[i].y); ymin = minf(ymin, t.points[i].y)
				slope = maxf(slope, absf(t.points[(i+1)%t.count].y - t.points[i].y) / t.spacing)
			# autointersecção: pares de segmentos
			var cross := 99999.0
			for i in range(0, t.count, 2):
				for j in range(i + 1, t.count, 2):
					var gap := mini(j - i, t.count - (j - i))
					if gap < 50: continue
					cross = minf(cross, Vector2(t.points[i].x - t.points[j].x, t.points[i].z - t.points[j].z).length())
			print("%s%s: comp=%.0f m  raio_min=%.0f m  y=[%.1f,%.1f] decl_max=%.1f%%  dist_min_entre_trechos=%.0f m" % [id, " rev" if rev else "", t.length, 1.0 / maxf(kmax, 0.0001), ymin, ymax, slope * 100, cross])
	quit()
