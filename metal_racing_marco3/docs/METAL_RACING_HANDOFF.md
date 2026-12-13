# METAL RACING — Technical Handoff & Architecture Specification (Claude Build Pack)

**Versão:** 1.0  
**Plataforma Alvo:** Android (ARM64-v8a / API Level 26+, otimizado para telas de ~6 polegadas)  
**Gênero:** Combate Veicular Isométrico 2.5D / Corrida Arcade-Tática (Sucessor espiritual de *Rock n' Roll Racing*)  
**Jogadores:** 1–4 Jogadores (Single-Player Campanha + Multiplayer Wi-Fi Local/LAN e Online Host-Authoritative)  
**Engine Recomendada:** **Godot 4.3+** (GDScript + C# opcional, Renderer Forward+/Mobile Vulkan com fallback OpenGL ES 3.0) — *Alternativa suportada: Unity 6 (URP Mobile, C#)*

---

## 1. Visão Geral do Projeto e Diretrizes para o Claude

Este documento serve como especificação técnica completa ("Single Source of Truth") para implementar o jogo **Metal Racing** de ponta a ponta, desde a arquitetura de pastas e simulação determinística de veículos até o empacotamento final em **APK Android**.

### 1.1 Pilares de Design
1. **Sensação Tátil e Física Determinística:** Veículos pesados, responsivos e previsíveis em câmera isométrica 2.5D, com derrapagem controlável, saltos via rampas ou *Jump Jets* e resposta imediata às superfícies de cada planeta.
2. **Combate Tático de 3 Hardpoints:** Equilíbrio constante entre armas primárias (sistema de superaquecimento/recarga), armamento pesado (*Heavy Ordnance*, munição limitada renovada por volta) e defesa traseira/mobilidade (minas, óleo, nitro/salto).
3. **Progressão Interplanetária:** 6 planetas distintos com ligas/divisões, modificadores reais de física e economia de garagem com upgrades modulares em 7 subsistemas.
4. **Identidade Heavy Metal & Narrador Dinâmico:** Trilha sonora procedural/reativa inspirada em clássicos do metal (riffs originais livres de direitos autorais) combinada a um locutor dinâmico que comenta ultrapassagens, destruições e voltas decisivas.
5. **Multiplayer Mobile Sem Atrito:** Até 4 jogadores conectados via Wi-Fi local (descoberta automática na LAN) ou online, com arquitetura *Host-Authoritative* e preenchimento automático com IA competitiva.

### 1.2 Metas de Desempenho (Android)
- **Framerate:** 60 FPS estáveis em smartphones intermediários (ex.: Snapdragon 695 / Dimensity 700 / Adreno 619 ou superior).
- **Resolução Dinâmica:** Escala interna configurável (75%–100% da resolução nativa) com UI renderizada em resolução nativa.
- **Draw Calls:** Máximo de 80–120 draw calls por frame usando texture atlasing, GPU instancing para props/partículas e materiais PBR simplificados.
- **Tamanho do APK:** Alvo inicial < 120 MB (graças a áudio procedural/modular e shaders otimizados).

---

## 2. Arquitetura de Software e Estrutura de Pastas

A arquitetura é estritamente modular e desacoplada por eventos (`EventBus`), separando simulação determinística de apresentação visual e rede.

```text
metal_racing/
├── project.godot                      # Configuração da engine (60Hz physics tick, Mobile Vulkan/GLES3)
├── export_presets.cfg                 # Presets de exportação Android (APK / AAB, ARM64)
├── docs/
│   └── METAL_RACING_HANDOFF.md        # Este documento
├── assets/
│   ├── models/                        # Meshes low-poly estilizados (chassis, armas, props, tiles de pista)
│   ├── textures/                      # Atlas PBR (Albedo, Roughness/Metallic packed, Normal)
│   ├── shaders/                       # Lava, ácido, gelo especular, rim-light de legibilidade, skidmarks
│   ├── audio/                         # Bancos de samples curtos (guitarra, baixo, bateria, SFX, voz locutor)
│   └── ui/                            # Ícones vetoriais/SVG, fontes metálicas industriais, HUD
├── src/
│   ├── core/
│   │   ├── GameManager.gd             # Máquina de estados global (Boot, Menu, Garage, Race, Results, Lobby)
│   │   ├── EventBus.gd                # Sinais globais desacoplados (on_vehicle_killed, on_lap_completed, etc.)
│   │   ├── SaveManager.gd             # Persistência JSON encriptado/validado (campanha, créditos, garagem)
│   │   ├── InputRouter.gd             # Unificação de Touch (3 modos), Gamepad e Teclado (debug)
│   │   └── Constants.gd               # Constantes de simulação, camadas de colisão e enums
│   ├── physics/
│   │   ├── VehicleController.gd       # Orquestrador dos 7 módulos veiculares (fixed timestep 60Hz)
│   │   ├── ChassisModule.gd           # Massa, centro de massa, momento de inércia e integridade estrutural
│   │   ├── EngineModule.gd            # Curva de torque, RPM, aceleração e superaquecimento ambiental
│   │   ├── TransmissionModule.gd      # Relações de marcha automáticas, engate e perda em aclives
│   │   ├── SuspensionModule.gd        # Raycast 4/6 rodas, mola/amortecedor, absorção de queda em saltos
│   │   ├── TireModule.gd              # Atrito longitudinal/lateral por superfície (asfalto, gelo, lama, areia)
│   │   ├── BrakeDriftModule.gd        # Frenagem regenerativa/mecânica, iniciação e controle de drift
│   │   └── AeroPropulsionModule.gd    # Downforce, arrasto aerodinâmico, Nitro Boost e Jump Jets
│   ├── combat/
│   │   ├── WeaponSystem.gd            # Gerenciador dos 3 slots táticos (hardpoints)
│   │   ├── ProjectilePool.gd          # Object pooling para zero alocação em corrida
│   │   ├── DamageResolver.gd          # Cálculo de dano, armadura, escudo, knockback e kill attribution
│   │   ├── HazardManager.gd           # Minas de proximidade, óleo, poças ácidas, jatos de lava
│   │   └── weapons/                   # Implementações específicas (Vulcan, Plasma, Railgun, Hellfire, etc.)
│   ├── tracks/
│   │   ├── TrackSplineBuilder.gd      # Geração modular de pista via spline + checkpoints + racing line IA
│   │   ├── SurfaceDetector.gd         # Mapeamento rápido de tipo de terreno sob cada roda
│   │   ├── RaceDirector.gd            # Contagem de voltas, posições em tempo real, respawn e pódio
│   │   └── planets/                   # Configurações de física, iluminação e hazards dos 6 planetas
│   ├── ai/
│   │   ├── AIController.gd            # Navegação por waypoints/spline + desvio de obstáculos e minas
│   │   ├── AICombatBrain.gd           # Decisão tática de tiro, uso de nitro/salto e agressividade
│   │   └── RubberBanding.gd           # Ajuste configurável de competitividade sem quebrar justiça
│   ├── progression/
│   │   ├── CampaignManager.gd         # 6 planetas, divisões (Divisão B -> Divisão A -> Final), pontuação
│   │   ├── EconomyManager.gd          # Premiação, bônus de combate, custos de upgrade e revenda (70%)
│   │   ├── UpgradeCatalog.gd          # Dados parametrizados dos 7 subsistemas (níveis 1–5)
│   │   └── VehicleDatabase.gd         # Catálogo completo dos chassis e hardpoints
│   ├── audio/
│   │   ├── MetalMusicEngine.gd        # Sequenciador procedural/reativo de heavy metal (125–160 BPM)
│   │   ├── AnnouncerSystem.gd         # Fila prioritária de falas do narrador com cooldown anti-spam
│   │   └── EngineAudioSynth.gd        # Pitch/distorção do motor modulados por RPM e marcha
│   ├── network/
│   │   ├── NetworkManager.gd          # Host-Authoritative ENet / High-Level Multiplayer (até 4 jogadores)
│   │   ├── LanDiscovery.gd            # Broadcast UDP para encontrar partidas no mesmo Wi-Fi automaticamente
│   │   ├── StateSync.gd               # Snapshots compactos (20–30Hz), interpolação e predição do cliente
│   │   └── LobbyController.gd         # Sala de espera, seleção de carro/planeta, pronto e bots nas vagas
│   └── ui/
│       ├── RaceHUD.gd                 # HUD ergonômico para telas de 6" (calor, munição, minimapa, posição)
│       ├── TouchControls.gd           # 3 layouts: Botões Táteis, Joystick Virtual ou Acelerômetro
│       ├── GarageUI.gd                # Oficina 3D rotacionável com comparação visual de atributos
│       └── ResultsOverlay.gd          # Pódio, créditos ganhos, bônus e botão de próxima corrida
└── data/
    ├── vehicles.json                  # Tabela de atributos dos chassis
    ├── weapons.json                   # Balanceamento completo de armas, calor, munição e dano
    ├── planets.json                   # Modificadores de gravidade, atrito, clima e divisões
    └── upgrades.json                  # Custos e ganhos percentuais por nível
```

---

## 3. Física Veicular Modular (7 Sistemas Determinísticos)

A física roda exclusivamente em `_physics_process(delta)` com **tick fixo de 60 Hz (`delta = 1/60`)** para garantir determinismo entre dispositivos Android diferentes e sincronização confiável em multiplayer.

### 3.1 Os 7 Módulos Obrigatórios

| # | Módulo | Responsabilidade Principal | Variáveis-Chave |
|---|--------|----------------------------|-----------------|
| 1 | **Chassi (`ChassisModule`)** | Massa total, distribuição de peso (dianteira/traseira), integridade (HP/Armadura) e resistência a *knockback* de explosões. | `mass_kg`, `armor_max`, `center_of_mass`, `knockback_resist` |
| 2 | **Motor (`EngineModule`)** | Curva de torque baseada em RPM, velocidade máxima e penalidade térmica em planetas quentes (Drakonis / Inferno Prime). | `peak_torque`, `max_rpm`, `top_speed_kph`, `heat_tolerance` |
| 3 | **Transmissão (`TransmissionModule`)** | Câmbio automático de 5 marchas com tempos curtos de troca e redução automática em subidas ou lama profunda. | `gear_ratios[]`, `shift_rpm_up`, `shift_rpm_down`, `final_drive` |
| 4 | **Suspensão (`SuspensionModule`)** | Simulação por *raycast* independente por roda (4x4 ou 6x6 no *Brutus 6x6*), absorção de impacto pós-salto e estabilidade em terreno irregular. | `rest_length`, `spring_stiffness`, `damping`, `max_travel` |
| 5 | **Pneus (`TireModule`)** | Curva de atrito simplificada (modelo Pacejka arcade) multiplicada pelo coeficiente do terreno atual (`surface_grip`). | `base_grip`, `lateral_grip`, `offroad_penalty`, `ice_traction` |
| 6 | **Freios e Drift (`BrakeDriftModule`)** | Frenagem progressiva e transição suave para derrapagem controlada ao esterçar sob freio/aceleração em curvas fechadas. | `brake_force`, `drift_slip_angle`, `drift_recovery_rate` |
| 7 | **Aerodinâmica e Propulsão (`AeroPropulsionModule`)** | *Downforce* proporcional à velocidade (melhora aderência em alta), arrasto e gerenciamento de **Nitro Boost** ou **Jump Jets**. | `drag_coeff`, `downforce_coeff`, `nitro_impulse`, `jump_impulse` |

### 3.2 Fórmula Base de Tração e Movimento (Pseudo-código)
```gdscript
# Executado a cada tick fixo (60Hz)
var surface = surface_detector.get_surface_at(global_position)
var effective_grip = tire.base_grip * surface.grip_multiplier * planet.grip_modifier
var effective_gravity = BASE_GRAVITY * planet.gravity_multiplier

# Força de aceleração longitudinal
var wheel_torque = engine.sample_torque(rpm) * transmission.current_ratio
var drive_force = (wheel_torque / WHEEL_RADIUS) * clamp(effective_grip, 0.25, 1.5)

# Força lateral (estabilização vs. drift)
var lateral_velocity = velocity.dot(right_vector)
var lateral_friction = -lateral_velocity * tire.lateral_grip * effective_grip
if brake_drift.is_drifting:
    lateral_friction *= DRIFT_SLIP_FACTOR  # Permite deslizar mantendo controle de mira

# Arrasto + Downforce
var speed_sq = velocity.length_squared()
var drag_force = -velocity.normalized() * (aero.drag_coeff * speed_sq)
var downforce = -up_vector * (aero.downforce_coeff * speed_sq)
```

---

## 4. Catálogo de Veículos (7 Chassis Principais + Variantes Especializadas)

Cada chassi possui identidade visual forte, silhueta legível de cima em câmera isométrica e afinidade natural com certos biomas planetários.

| Classe / Chassi | Variantes / Evoluções | Perfil Tático | Vel. Máx | Acel. | Armadura | Tração | Peso | Custo Base |
|-----------------|----------------------|---------------|----------|-------|----------|--------|------|------------|
| **1. Dirt Devil** | *Dirt Devil Mk.II* | Buggy inicial leve, ágil em curvas e saltos rápidos | 72 | 82 | 55 | 78 | Leve | Inicial (0 Cr) |
| **2. Marauder** | *Marauder V8* | Muscle car blindado balanceado; ótimo em combate frontal | 78 | 76 | 74 | 72 | Médio | 18.000 Cr |
| **3. Vulcan Interceptor** | *Interceptor GT* | Chassi aerodinâmico de alta velocidade e mira estável | 92 | 85 | 62 | 76 | Leve-Médio | 35.000 Cr |
| **4. Brutus 6x6** | *Brutus Siege* | Caminhão blindado 6 rodas; tanque de guerra resistente a empurrões | 68 | 62 | 98 | 84 | Pesado | 52.000 Cr |
| **5. Frostbite** | *Avalanche* | Tração extrema com esteiras/cravos; domina gelo e neve (Nho) | 76 | 80 | 78 | 96 | Médio-Pesado | 68.000 Cr |
| **6. Swamp Rat** | *Dune Wraith / Sandcrawler* | Suspensão elevada/anfíbia; ignora penalidade de lama e dunas (Bogmire / New Mojave) | 80 | 84 | 70 | 92 | Médio | 85.000 Cr |
| **7. Havoc X-1** | *Havoc Apex* | Protótipo Endgame de liga espacial; equilíbrio supremo e 3 slots no limite máximo | 96 | 94 | 90 | 90 | Médio-Pesado | 140.000 Cr |

> **Regra de Garagem:** O jogador pode manter até 3 veículos na garagem ou trocar de chassi recebendo **70% do valor total investido** (chassi + upgrades instalados) como crédito de revenda.

---

## 5. Sistema de Combate Tático (3 Hardpoints & Munição Híbrida)

Todo veículo equipa exatamente **3 slots táticos**, acionáveis por botões dedicados na lateral direita da tela Android.

### 5.1 Mecânica de Munição Híbrida
- **Slot 1 — Arma Primária (Cinética / Energia):** Munição infinita regulada por **Barra de Calor (Heat Gauge)** ou recarga curta. Atingir 100% de calor gera *Overheat* (bloqueio de 2,2 segundos com efeito visual de fumaça/alarme).
- **Slot 2 — Heavy Ordnance (Armamento Pesado Frontal/Área):** **Contagem limitada de munição** (ex.: 2 a 6 cargas por volta). A munição é **recarregada automaticamente ao cruzar a linha de chegada** (ou via upgrades de carregador e pickups raros na pista).
- **Slot 3 — Traseira / Defesa & Mobilidade Especial:**
  - **Sub-slot 3A (Defesa Traseira):** Contagem limitada renovada por volta (Minas ou Mancha de Óleo).
  - **Sub-slot 3B (Propulsão Tática):** **Nitro Boost** ou **Jump Jets** (cargas renovadas por volta + regeneração parcial por drift/abates).

### 5.2 Tabela de Armamentos

| Slot | Arma | Tipo / Munição | Dano Base | Comportamento Tático |
|------|------|----------------|-----------|----------------------|
| **1 (Primária)** | **Vulcan Cannon** | Cinética / Barra de Calor | 8 / projétil (12 tiros/s) | Metralhadora giratória de fogo contínuo; ideal para manter pressão constante. |
| **1 (Primária)** | **Plasma Repeater** | Energia / Barra de Calor | 22 / disparo (4 tiros/s) | Projéteis médios que causam dano extra em armadura pesada e emitem brilho forte. |
| **1 (Primária)** | **Railgun Slug** | Cinética Pesada / Recarga (1,6s) | 52 / disparo (perfurante) | Tiro instantâneo de alta velocidade com recuo e alto *knockback*; exige boa mira. |
| **2 (Pesada)** | **Hellfire Missiles** | 3–5 cargas / volta | 45 + *splash* | Mísseis com leve travamento frontal (*soft lock* em cone de 18°); clássico para derrubar líderes. |
| **2 (Pesada)** | **Mortar Launcher** | 3–4 cargas / volta | 55 em área | Disparo parabólico que ignora obstáculos baixos e explode com onda de choque. |
| **2 (Pesada)** | **EMP Pulse** | 2–3 cargas / volta | 18 + efeito | Pulso radial em torno do carro que desativa nitro, armas e reduz 40% da velocidade rival por 2,5s. |
| **2 (Pesada)** | **Flamethrower** | Tanque contínuo / volta | 35 DPS (curto alcance) | Cone de fogo frontal devastador em curvas fechadas e disputas roda a roda; aplica queimadura (DoT). |
| **3A (Traseira)** | **Proximity Mines** | 3–5 cargas / volta | 48 + empurrão vertical | Minas plantadas atrás do chassi; armam após 0,6s e explodem ao detectar qualquer rival. |
| **3A (Traseira)** | **Oil Slick** | 3–5 cargas / volta | 0 (controle) | Cria poça de óleo persistente por 12s que zera atrito lateral e faz o rival rodar 360°. |
| **3B (Propulsão)** | **Nitro Boost** | 3–5 cargas / volta | — | Explosão de velocidade (+45% por 1,8s) com rastro flamejante e bônus de impacto (*ramming*). |
| **3B (Propulsão)** | **Jump Jets** | 3–5 cargas / volta | — | Propulsores inferiores lançam o carro no ar para saltar minas, óleo, abismos, rivais e atalhos. |

### 5.3 Destruição, Respawn e Pontuação de Combate
- Quando `armor_current <= 0`, o veículo explode (partículas, destroços físicos temporários, *screen shake* e fala do narrador).
- O veículo é reconstruído na pista após **2,0 segundos** no último checkpoint seguro com **1,5 segundos de invulnerabilidade** (piscando em shader holográfico) e 100% da armadura restaurada, perdendo preciosos segundos de corrida.
- **Bônus de Combate:** Abate (*Kill*) concede `+1.500 Cr` (escalando por planeta); *First Blood* concede `+2.000 Cr`.

---

## 6. Os 6 Planetas, Progressão e Modificadores de Física

A campanha é dividida em **6 planetas**, cada um com **2 divisões** (Divisão B: 4 corridas; Divisão A: 4 corridas + Final Planetária). Avançar exige acumular pontos de campeonato (1º: 400 pts, 2º: 300 pts, 3º: 200 pts, 4º: 100 pts) para desbloquear a próxima divisão ou planeta.

| # | Planeta | Bioma & Visual | Gravidade | Atrito Base | Perigos Ambientais (Hazards) | Chassi Recomendado |
|---|---------|----------------|-----------|-------------|------------------------------|-------------------|
| **1** | **Chem VI** | Complexo industrial tóxico, aço enferrujado, névoa verde | 1.00 G | 1.00 (Padrão) | Poças de ácido corrosivo (dano contínuo), rampas metálicas estreitas | Dirt Devil / Marauder |
| **2** | **Drakonis** | Planeta vulcânico, basalto negro e rios de lava incandescente | 1.05 G | 0.95 | Jatos térmicos periódicos, áreas que aquecem motor/armas 25% mais rápido | Marauder / Brutus 6x6 |
| **3** | **Nho** | Mundo glacial, pistas de gelo espelhado e tempestades de neve | 0.95 G | 0.62 (Baixo) | Placas de gelo vivo (drift extremo), ventos laterais em pontes abertas | Frostbite / Avalanche |
| **4** | **Bogmire** | Pântano alienígena bioluminescente e lama densa | 1.00 G | 0.78 (Lama: 0.45) | Trechos alagados que reduzem velocidade sem suspensão alta, esporos explosivos | Swamp Rat |
| **5** | **New Mojave** | Cânions vermelhos, dunas solares e ruínas metálicas | 0.92 G | 0.85 (Areia: 0.65) | Tempestades de areia dinâmicas (visibilidade reduzida), saltos longos em cânions | Dune Wraith / Sandcrawler / Vulcan |
| **6** | **Inferno Prime** | Forja planetária extrema, tempestades elétricas e metal fundido | 1.18 G | 0.90 | Combinação de lava, relâmpagos EMP aleatórios, pistas sem mureta em trechos críticos | Havoc X-1 |

---

## 7. Economia e Matriz de Upgrades (Garagem)

Cada chassi aceita melhorias em **7 subsistemas**, do **Nível 1 (Stock)** ao **Nível 5 (Apex)**.

| Subsistema | Efeito por Nível | Nv 2 | Nv 3 | Nv 4 | Nv 5 |
|------------|------------------|------|------|------|------|
| **Motor** | +7% Torque e +5% Vel. Máxima | 3.500 Cr | 8.000 Cr | 16.000 Cr | 30.000 Cr |
| **Pneus** | +8% Atrito em pista e +10% resistência a terreno hostil | 3.000 Cr | 7.000 Cr | 14.000 Cr | 26.000 Cr |
| **Suspensão** | +12% absorção de saltos e -15% perda de velocidade em desníveis | 2.800 Cr | 6.500 Cr | 13.000 Cr | 24.000 Cr |
| **Armadura** | +18% HP máximo e +8% resistência a *knockback* | 3.500 Cr | 8.500 Cr | 17.500 Cr | 32.000 Cr |
| **Freios / Drift** | +10% poder de frenagem e curva mais fechada em drift | 2.500 Cr | 5.500 Cr | 11.000 Cr | 21.000 Cr |
| **Propulsão (Nitro/Jump)** | +1 carga por volta (Nv 3 e Nv 5) e +10% impulso | 4.000 Cr | 9.500 Cr | 19.000 Cr | 34.000 Cr |
| **Resfriamento / Munição** | -10% calor na Arma Primária e +1 carga na Arma Pesada/Traseira (Nv 3 e Nv 5) | 4.000 Cr | 9.500 Cr | 19.000 Cr | 35.000 Cr |

### Premiação Base por Corrida (Multiplicada pelo Tier do Planeta: 1.0x a 3.5x)
- **1º Lugar:** `10.000 Cr` + 400 pts
- **2º Lugar:** `6.500 Cr` + 300 pts
- **3º Lugar:** `4.000 Cr` + 200 pts
- **4º Lugar:** `2.000 Cr` + 100 pts
- **Bônus Extras:** Volta Mais Rápida (`+1.500 Cr`), Corrida Sem Morrer (`+2.000 Cr`), Cada Abate (`+1.500 Cr`).

---

## 8. Câmera Isométrica 2.5D, Gráficos, Shaders e Iluminação

### 8.1 Configuração de Câmera
- **Projeção:** Perspectiva de teleobjetiva estreita (**FOV 28°–32°**) ou Ortográfica híbrida, posicionada em elevação de **46°** e azimute fixo de **45°** (clássica leitura diagonal de *Rock n' Roll Racing* com sensação de profundidade 3D).
- **Look-Ahead Dinâmico:** O alvo da câmera avança `clamp(velocity * 0.32, 0, 9.0)` metros na direção do movimento para o jogador enxergar curvas, rampas e minas com antecedência suficiente em telas de 6".
- **Zoom Adaptativo:** Afasta suavemente (+12% distância) em velocidades máximas ou durante saltos altos.
- **Feedback Cinemático:** *Screen shake* direcional curto (80–180 ms) em disparos de Railgun, explosões e pousos pesados.

### 8.2 Pipeline Visual Mobile (Shaders & Legibilidade)
1. **Legibilidade Instantânea em 6":** Todo veículo utiliza shader PBR simplificado com **Rim Light colorido por jogador** (P1 Vermelho/Laranja, P2 Ciano, P3 Verde Ácido, P4 Amarelo) + indicador sutil no chão abaixo do chassi.
2. **Shaders Customizados (GLSL / Godot Shader):**
   - `lava_flow.gdshader`: UV scroll duplo + mapa de emissão pulsante (Drakonis / Inferno Prime).
   - `acid_sludge.gdshader`: Bolhas procedurais via ruído Voronoi com brilho esverdeado (Chem VI / Bogmire).
   - `ice_specular.gdshader`: Reflexo Fresnel acentuado e trilha de arranhão branco (Nho).
   - `tire_skid_decal.gdshader`: Pool circular de decals de pneu/óleo sem impactar draw calls.
3. **Iluminação:** Uma única `DirectionalLight3D` com sombras em cascata curtas (2 cascatas, mapa 1024px) + `OmniLight3D` pooled apenas para explosões, mísseis e plasma.

---

## 9. Sistema de Áudio Procedural Heavy Metal & Narrador Dinâmico

### 9.1 Trilha Sonora Heavy Metal Procedural/Reativa (`MetalMusicEngine`)
Em vez de depender de MP3s pesados ou músicas licenciadas, o motor combina **stems modulares curtos + sequenciador de riffs em 125–160 BPM** (escala Frígia / Pentatônica Menor / Power Chords em Mi, Ré e Drop C):
- **Camadas Dinâmicas:**
  - *Base:* Bateria (bumbo duplo / caixa) + Baixo distorcido.
  - *Intensidade 1 (Largada / Corrida):* Riff principal de guitarra base (*palm mute*).
  - *Intensidade 2 (Disputa pelo 1º lugar / Combate intenso):* Segunda guitarra harmonizada + pratos agressivos.
  - *Intensidade 3 (Última Volta):* Tempo acelerado em **+8% BPM** + solo de guitarra procedural sobre a progressão.
- **Estilos por Planeta:** Cada planeta possui um *preset* de progressão rítmica distinto (ex.: Doom/Sabbath pesado em Chem VI, Thrash rápido em Inferno Prime, Classic Hard Rock em New Mojave).

### 9.2 Narrador Dinâmico (`AnnouncerSystem`)
Inspirado na energia exagerada de locutores de arena dos anos 90, gerenciado por fila de prioridades para nunca sobrepor falas:

| Prioridade | Evento Gatilho | Cooldown | Exemplos de Falas (PT-BR / EN-US) |
|------------|----------------|----------|-----------------------------------|
| **1 (Máxima)** | Largada / Chegada / Vitória | 0s | *"A luz verde explodiu! Acelera!"* / *"Vitória esmagadora no metal!"* |
| **2 (Alta)** | Última Volta (*Final Lap*) | 15s | *"Última volta! Quem piscar vira sucata!"* |
| **3 (Média-Alta)** | Destruição de Veículo (*Kill*) | 4s | *"Virou fumaça!"* / *"Que pancada brutal!"* |
| **4 (Média)** | Ultrapassagem pela Liderança | 6s | *"Assumiu a ponta na marra!"* / *"Olha o troco!"* |
| **5 (Baixa)** | Mina atingida / Óleo / Salto longo | 8s | *"Sambou no óleo!"* / *"Decolou como um foguete!"* |

> **Implementação Prática:** Suportar arquivos `.ogg` leves gravados/gerados por TTS de voz grave + camada de filtro de rádio/megafone de estádio (bandpass 400Hz–3.8kHz + leve saturação).

---

## 10. Interface e Controles Otimizados para Android (Telas de ~6")

### 10.1 Layout de Controles (3 Modos Selecionáveis nas Opções)
1. **Modo A — Botões Táteis (Padrão Recomendado):**
   - **Polegar Esquerdo:** Botões amplos `[ ◄ ]` e `[ ► ]` com zona morta ajustável e resposta tátil (*haptic feedback* leve) + botão secundário opcional de Freio/Drift.
   - **Aceleração:** **Auto-aceleração ativada por padrão** (reduz fadiga em corridas intensas), com opção manual nas configurações.
2. **Modo B — Joystick Virtual Flutuante:** Aparece onde o polegar esquerdo toca a metade inferior esquerda da tela; esterçamento proporcional + puxar para trás ativa freio/drift.
3. **Modo C — Acelerômetro (Tilt):** Inclinação do aparelho controla esterçamento com calibração instantânea e zona morta configurável.

### 10.2 Cluster Tático Direito (Polegar Direito)
Disposto em arco ergonômico para acionamento sem tirar os olhos do centro da pista:
- **Botão Principal (Grande):** **Arma Primária** (segurar para fogo contínuo; anel circular ao redor mostra a Barra de Calor em tempo real).
- **Botão Superior-Esquerdo:** **Heavy Ordnance** (exibe ícone + número de munições restantes).
- **Botão Inferior-Esquerdo:** **Defesa Traseira** (Minas / Óleo + contador).
- **Botão Superior-Direito:** **Nitro / Jump Jets** (ícone + contador + brilho quando carregado).

### 10.3 HUD Minimalista de Alta Leitura
- **Canto Superior Esquerdo:** Posição atual (`1º / 4`) em fonte grande + Volta (`VOLTA 2/4`) + Minimapa translúcido da pista com pontos coloridos dos 4 competidores.
- **Topo Central:** Barra compacta de **Armadura (HP)** do jogador + Banner temporário de eventos (ex.: *KILL +1.500 Cr*).
- **Canto Superior Direito:** Botão de Pausa + Indicador de Ping (quando em multiplayer).

---

## 11. Arquitetura Multiplayer (Até 4 Jogadores — Wi-Fi LAN e Online)

### 11.1 Modelo de Rede: Host-Authoritative
- **1 Host + até 3 Clientes** usando `ENetMultiplayerPeer` (UDP confiável para eventos críticos + UDP não-confiável ordenado para estados de posição).
- **Descoberta Wi-Fi Local (LAN):**
  - O Host envia pacotes UDP Broadcast na porta `42420` a cada `1.0s` contendo `{ room_name, host_name, planet, players_count, max_players: 4, port: 42421 }`.
  - Clientes escutam a porta `42420` e listam salas locais automaticamente com 1 toque para entrar (sem precisar digitar IP, embora a entrada por IP direto ou relay online também fique disponível).
- **Vagas com IA:** Se apenas 2 ou 3 humanos entrarem na sala, o Host preenche automaticamente as vagas restantes até completar 4 competidores.

### 11.2 Sincronização e Banda
- **Inputs dos Clientes → Host (60Hz ou a cada mudança):** `struct PlayerInput { tick: u32, steer: i8, brake_drift: bool, fire_primary: bool, fire_heavy: bool, fire_rear: bool, use_propulsion: bool }` (apenas ~8 bytes por pacote).
- **Snapshots do Host → Clientes (20–30Hz):** Posição (`Vector3` quantizado), rotação (`Quaternion` comprimido), velocidade linear, estado de drift, HP, calor e eventos de disparo.
- **Suavização no Cliente:**
  - *Entidades remotas:* Buffer de interpolação de `80–100 ms` para movimento fluido mesmo com jitter no Wi-Fi doméstico.
  - *Veículo local:* Predição imediata de movimento + reconciliação suave (correção exponencial se desvio > 0.35m; snap apenas se desvio > 2.5m).
- **Eventos Confiáveis (RPC Reliable):** Disparo de arma pesada, plantio de mina, explosão, morte/respawn, cruzamento de volta e tabela final de pódio.

---

## 12. Roadmap de Implementação em 5 Marcos (Milestones)

O desenvolvimento deve ser executado de forma incremental, com uma versão jogável e testável ao final de cada marco.

### Marco 1 — Core, Câmera Isométrica e Física Veicular (MVP Jogável)
- [ ] Configurar projeto Godot 4.3 (ou Unity 6) com preset Android ARM64 e tick fixo 60Hz.
- [ ] Implementar `GameManager`, `EventBus`, `InputRouter` e os **3 modos de controle touch** para telas de 6".
- [ ] Construir os **7 módulos de física veicular** com parâmetros carregados de `vehicles.json` (iniciando pelo *Dirt Devil* e *Marauder*).
- [ ] Criar pista completa de teste em **Chem VI** via `TrackSplineBuilder`, sistema de checkpoints, contagem de 4 voltas e câmera isométrica 2.5D com *look-ahead*.
- [ ] Validar 60 FPS em APK de teste no celular.

### Marco 2 — Sistema de Combate, Hardpoints e Destruição
- [ ] Implementar `WeaponSystem` com os **3 slots táticos**, `ProjectilePool` e munição híbrida (calor na primária + recarga por volta na pesada/traseira/propulsão).
- [ ] Programar todas as armas: *Vulcan*, *Plasma Repeater*, *Railgun*, *Hellfire*, *Mortar*, *EMP*, *Flamethrower*, *Mines*, *Oil Slick*, *Nitro* e *Jump Jets*.
- [ ] Implementar `DamageResolver`, explosões, *knockback*, respawn de 2s com invulnerabilidade e HUD tático completo (anel de calor + contadores).

### Marco 3 — IA, Progressão, Garagem e os 6 Planetas
- [ ] Implementar `AIController`, `AICombatBrain` e `RubberBanding` para corridas completas contra 3 rivais competitivos.
- [ ] Criar todos os **7 chassis principais** (e variantes) em `vehicles.json` + **Garagem 3D** com upgrades nos 7 subsistemas (Níveis 1–5) e sistema de revenda (70%).
- [ ] Construir os **6 planetas** (*Chem VI, Drakonis, Nho, Bogmire, New Mojave, Inferno Prime*) com seus modificadores de gravidade/atrito, perigos ambientais e divisões B/A/Final.
- [ ] Implementar `SaveManager` persistente em JSON.

### Marco 4 — Áudio Procedural Heavy Metal, Narrador e Polimento Visual
- [ ] Desenvolver `MetalMusicEngine` (camadas reativas por intensidade e última volta) + `EngineAudioSynth` modulado por RPM.
- [ ] Implementar `AnnouncerSystem` com fila de prioridade, cooldown e banco de falas em PT-BR/EN-US.
- [ ] Aplicar shaders customizados (lava, ácido, gelo, skidmarks, rim-light colorido por jogador) e polimento de partículas/UI.

### Marco 5 — Multiplayer 4 Jogadores, Otimização e Build Final APK
- [ ] Implementar `LanDiscovery` (UDP Broadcast Wi-Fi local) + `NetworkManager` Host-Authoritative (`ENet`) + `LobbyController` com bots automáticos.
- [ ] Implementar `StateSync` com interpolação de rivais e reconciliação do jogador local; testar partidas com 2 a 4 aparelhos no mesmo Wi-Fi.
- [ ] Realizar profiling de GPU/CPU/RAM no Android, ajustar LOD/draw calls (<120) e gerar **APK Release assinado** pronto para instalação.

---

## 13. Prompt de Inicialização Pronto para o Claude

Copie e cole o bloco abaixo junto com este arquivo (`METAL_RACING_HANDOFF.md`) ao iniciar a sessão de implementação no Claude:

```text
Você é o engenheiro líder responsável por implementar o jogo "Metal Racing" seguindo rigorosamente o arquivo anexo METAL_RACING_HANDOFF.md.

Regras obrigatórias de execução:
1. Utilize Godot 4.3+ (GDScript modular, renderer Mobile, physics tick fixo em 60Hz) visando exportação limpa para APK Android (ARM64).
2. Respeite exatamente a arquitetura de pastas (src/core, src/physics, src/combat, src/tracks, src/ai, src/progression, src/audio, src/network, src/ui) e os arquivos de dados em data/*.json.
3. Comece exclusivamente pelo MARCO 1 (Core, Câmera Isométrica 2.5D, os 7 módulos de física veicular, pista de teste de Chem VI e controles touch para tela de 6").
4. Entregue código completo, funcional e sem placeholders ("TODO" ocultos), acompanhado das instruções exatas de estruturação das cenas (.tscn) e teste imediato no editor e no Android.
5. Ao concluir o Marco 1, aguarde minha validação antes de avançar para o Marco 2.
```
