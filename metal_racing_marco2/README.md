# METAL RACING — Marco 2: Combate, Hardpoints e Destruição (Godot 4.3+)

Esta pasta é o **Marco 2**, construído sobre o Marco 1 (que continua intacto em `../metal_racing/`). O Marco 1 foi implementado do `docs/METAL_RACING_HANDOFF.md`: Core, câmera isométrica 2.5D,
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


## Marco 2 — o que há de novo
- `src/combat`: `WeaponSystem` (3 slots), `ProjectilePool`, `CombatManager`, `DamageResolver`, `FxPool`, `WeaponDatabase`; dados em `data/weapons.json` (loadout padrão de cada chassi em `vehicles.json`).
- **Primárias** (calor 0-100%, overheat de 2,2 s): Vulcan (12 tiros/s, 8), Plasma (4/s, 22, ×1,35 contra armadura pesada), Railgun (52 perfurante, recarga 1,6 s, recuo e knockback).
- **Pesadas** (munição renovada a cada volta): Hellfire (soft lock em cone de 18°, 45 + splash), Mortar (parábola, 55 em área), EMP (18 + desliga nitro/armas e -40% de velocidade por 2,5 s), Flamethrower (35 DPS, tanque 4 s/volta, queimadura).
- **Traseiras**: Minas (arma em 0,6 s, 48 + empurrão vertical), Óleo (12 s, zera atrito lateral e faz o rival rodar). **Propulsão**: Nitro (+45%, abalroamento causa dano) ou Jump Jets; regenera 1 carga a cada 4 s de drift e a cada abate.
- **Destruição**: explosão, destroços, respawn em 2,0 s no último checkpoint com 1,5 s de invulnerabilidade e 100% de armadura. Kill +1.500 Cr, First Blood +2.000 Cr (× tier do planeta).
- HUD: barra de calor em anel no botão primário, contadores de munição, retículo de lock, barras de armadura e status (EMP/fogo) dos rivais, abates e créditos.
- Menu: escolha das 3 armas antes da corrida (qualquer combinação).
- **Rivais de treino**: 3 drones que só dirigem (`src/ai/DronePilot.gd`) para dar alvos; a IA competitiva e agressiva é do Marco 3.
- Teste novo: `tests/CombatTest.gd` (todas as armas, calor, munição por volta, EMP, óleo, minas, chamas, abate, respawn, créditos, nitro). Capturas: `tests/ShotsCombat.gd`.

### Limites do Marco 2
- Escudo (doc §3) e upgrades de resfriamento/munição ficam para o Marco 3 (garagem). Pickups de munição na pista e narrador (Marco 4) não existem. Multiplayer: Marco 5.
- Os rivais não atiram. Não testado em celular físico; FPS em aparelho não medido.
