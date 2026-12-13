class_name RubberBanding extends RefCounted
## Equilibra a corrida: rival muito atrás ganha até +7% de ritmo; rival muito à frente perde até 9%. Nunca acima do limite do chassi.

const DEAD_ZONE_M := 30.0

## behind_m > 0: o rival está atrás do jogador por tantos metros.
static func delta(behind_m: float) -> float:
	if behind_m > DEAD_ZONE_M:
		return minf(0.07, (behind_m - DEAD_ZONE_M) / 600.0)
	if behind_m < -DEAD_ZONE_M:
		return -minf(0.09, (-behind_m - DEAD_ZONE_M) / 500.0)
	return 0.0
