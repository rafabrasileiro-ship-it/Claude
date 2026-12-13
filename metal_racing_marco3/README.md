# METAL RACING — Marco 3: IA, Progressão, Garagem e os 6 Planetas (Godot 4.3+)

Esta pasta é o **Marco 3**, construído sobre o Marco 2 (`../metal_racing_marco2/`) e o Marco 1 (`../metal_racing/`), que continuam intactos. O Marco 1 foi implementado do `docs/METAL_RACING_HANDOFF.md`: Core, câmera isométrica 2.5D,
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


## Marco 3 — o que há de novo
- **IA** (`src/ai`): `AIController` (linha de corrida por perseguição de ponto, velocidade pela curvatura e pela aderência da superfície, ultrapassagem por troca de faixa, anti-travamento com ré e respawn forçado, nitro em retas), `AICombatBrain` (primária em linha de tiro, pesada por tipo, minas/óleo contra quem vem atrás) e `RubberBanding` (+7% para quem está muito atrás, -9% para quem está muito à frente). 3 rivais competitivos por corrida, com melhorias proporcionais à dificuldade.
- **6 planetas** (`src/tracks/planets/PlanetTracks.gd`, `data/planets.json`): Chem VI, Drakonis, Nho, Bogmire, New Mojave, Inferno Prime — gravidade, atrito, tema visual, pista própria (e sentido inverso) e perigos (`HazardManager`): ácido (dano contínuo), jatos térmicos, lava fora da pista, gelo, vento lateral, lama, esporos explosivos, tempestade de areia (visibilidade), relâmpagos EMP, trechos sem mureta.
- **Garagem 3D** (`src/ui/Garage.gd`, `src/progression/GarageSystem.gd`): até 3 veículos, compra dos 7 chassis, 7 subsistemas Nv 1–5 com os custos do documento, revenda de 70% do valor investido, escolha das armas por veículo.
- **Campanha** (`src/progression/Campaign.gd`): 6 planetas × Divisão B (4 corridas) e A (4 + Final Planetária), pontos 400/300/200/100, desbloqueio da A com 1.000 pts e do próximo planeta com 1.300 pts; premiação por colocação × tier + volta mais rápida + corrida sem morrer + abates.
- **Save** persistente em JSON assinado: créditos (começa com 5.000 Cr), garagem, upgrades, armas, progresso da campanha, recordes.
- Testes novos: `RaceAI.gd` (corridas completas nos 6 planetas, frente e inversa, com IA e perigos), `EconTest.gd` (garagem, upgrades, premiação, campanha), `MenusSmoke.gd` (menu, garagem e campanha por toque), `GenTracks.gd` (geometria das pistas), `ShotsM3.gd` (capturas).

### Limites do Marco 3
- Ainda sem áudio, narrador e shaders customizados (Marco 4) nem multiplayer (Marco 5). O escudo do documento não foi implementado.
- Os "saltos longos em cânions" de New Mojave são cristas de elevação, não vãos. A IA no gelo é cautelosa e ainda roda/trava às vezes (recupera com ré/respawn).
- Não testado em celular físico; FPS em aparelho não medido.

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
