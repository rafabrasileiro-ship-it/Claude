extends Node
## Sinais globais desacoplados (autoload "EventBus"). Nenhum sistema referencia outro diretamente.

signal state_changed(state: int)
signal race_countdown(number: int)             # 3, 2, 1, 0 (= GO)
signal race_started
signal checkpoint_passed(vehicle_id: int, index: int)
signal lap_completed(vehicle_id: int, lap: int, lap_time: float)
signal race_finished(results: Array)
signal vehicle_respawned(vehicle_id: int)
signal vehicle_killed(victim_id: int, killer_id: int)
signal propulsion_used(vehicle_id: int, kind: String)
signal toast(text: String, color: Color)
signal camera_shake(intensity: float, duration_ms: int)
signal pause_requested
signal fire_requested(slot: int)               # 1 = primária, 2 = pesada, 3 = traseira (Marco 2)
