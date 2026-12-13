extends Node
## Constantes de simulação, camadas de colisão e enums globais (autoload "Constants").

const PHYSICS_HZ := 60
const BASE_GRAVITY := 9.81

enum GameState { BOOT, MENU, GARAGE, RACE, RESULTS, LOBBY, CAMPAIGN }
enum ControlMode { BUTTONS, JOYSTICK, TILT }
enum Surface { ASPHALT, METAL, ACID, DIRT, ICE, MUD, SAND }

# Camadas de colisão (valores de bitmask)
const LAYER_WORLD := 1
const LAYER_VEHICLE := 2
const LAYER_PROJECTILE := 4
const LAYER_TRIGGER := 8

# Cores de jogador: P1 vermelho/laranja, P2 ciano, P3 verde ácido, P4 amarelo
const PLAYER_COLORS: Array[Color] = [Color(1.0, 0.38, 0.1), Color(0.1, 0.85, 1.0), Color(0.55, 1.0, 0.1), Color(1.0, 0.9, 0.1)]

# Multiplicador de atrito por tipo de superfície
const SURFACE_GRIP := {
	Surface.ASPHALT: 1.0, Surface.METAL: 0.95, Surface.ACID: 0.8, Surface.DIRT: 0.62,
	Surface.ICE: 0.3, Surface.MUD: 0.45, Surface.SAND: 0.65,
}

const TRACK_SPACING := 2.5       # distância entre amostras da spline (m)
const RESPAWN_DELAY := 2.0
const RESPAWN_INVULN := 1.5      # s
const COUNTDOWN_SECONDS := 3
