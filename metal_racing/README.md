# METAL RACING — Marco 1 (Godot 4.3+)

Implementação do **Marco 1** do `docs/METAL_RACING_HANDOFF.md`: Core, câmera isométrica 2.5D,
7 módulos de física veicular, pista de teste de Chem VI e controles touch (tela de 6").
Armas, IA, garagem, economia, áudio e multiplayer ficam para os Marcos 2+.

## Abrir
Godot 4.3+ → Importar → `metal_racing/project.godot` → F5 (cena principal `scenes/Main.tscn`).
Renderer Mobile, física a 60 Hz, paisagem.

## Estrutura
- `src/core` Constants, EventBus, SaveManager, InputRouter, GameManager (autoloads)
- `src/physics` Chassis, Engine, Transmission, Suspension (raycast), Tire, BrakeDrift, AeroPropulsion + `VehicleController` (RigidBody3D) e `VehicleModel`
- `src/tracks` `TrackSplineBuilder` (Catmull-Rom), `planets/ChemVI`, `RaceDirector` (4 voltas, checkpoints, respawn), `IsoCamera` (FOV 30°, 46°, 45°, look-ahead `clamp(v*0.32,0,9)`, +12% zoom), `RaceScene`
- `src/ui` TouchControls (3 modos), RaceHUD, PauseMenu, ResultsOverlay, MainMenu
- `data/vehicles.json` (7 chassis, todos os módulos parametrizados), `data/planets.json`

## Controles
Teclado: setas/WASD, Espaço = freio/drift, J/K/L = armas (inativas), N = propulsão, Esc = pausa.
Touch: 3 modos (botões, joystick, inclinação) — alterne no menu de pausa. Auto-aceleração ligada por padrão.

## Testes (headless, `--fixed-fps 60` roda a física o mais rápido possível)
```
godot --headless --fixed-fps 60 --path . -s tests/DynTest.gd    # 0-100, vel. máx., frenagem, skidpad, nitro, pulo (7 chassis)
godot --headless --fixed-fps 60 --path . -s tests/RaceSim.gd    # piloto automático, voltas completas (7 chassis)
godot --headless --fixed-fps 60 --path . -s tests/TrackTest.gd  # largada, muros, ré, respawn
godot --headless --fixed-fps 60 --path . -s tests/UiSmoke.gd    # menu → corrida → multitouch → pausa → resultados
# capturas reais (lavapipe):
VK_ICD_FILENAMES=/opt/lavapipe/lvp_icd.json xvfb-run -a -s "-screen 0 1280x576x24" godot --path . --rendering-driver vulkan --fixed-fps 60 -s tests/Shots.gd -- saida/
```
Resultado atual: todos com 0 problemas (voltas de ~45–52 s, 0–100 km/h em 4,0–5,6 s).

## Limites conhecidos
- **Não testado em celular físico; 60 FPS em aparelho não medido.**
- APK não gerado aqui: exige templates de exportação do Godot + JDK/Android SDK. `export_presets.cfg` (ARM64, SDK mín. 24) está pronto; basta Projeto → Exportar.
- Sem armas, IA, garagem, áudio, multiplayer (Marcos 2+). Jogo com 1 jogador.
