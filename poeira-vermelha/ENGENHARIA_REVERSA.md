# Poeira Vermelha — engenharia reversa e versão 2.0

Este documento descreve como o jogo original foi construído, onde estavam os limites dele e o que mudou na versão 2.0. O objetivo era deixar gráficos, movimentação e armas com a sensação de um faroeste de mundo aberto moderno, sem copiar nenhum jogo existente: nomes, personagens, cidades, missões e regras continuam sendo os do Poeira Vermelha (Zeca Ventania, Porto Sereno, Encruzilhada, Serra Branca, San Isidro, Mina Funda, o bando do Cascavel).

## 1. O jogo original

### Empacotamento
- App Android mínimo: uma `Activity` com um `WebView` que abre `file:///android_asset/index.html`.
- Apenas JavaScript habilitado. Sem `localStorage` (DOM storage desligado), sem tratamento de pausa nem do botão Voltar.
- O motor 3D (three.js r128) vinha de um CDN; sem internet o jogo não abria.

### Código
Um único `index.html` de cerca de 270 linhas com CSS, HTML e todo o JavaScript minificado à mão. As funções principais:

| Função | Papel |
|---|---|
| `part`, `house`, `wall`, `room`, `plate`, `patch` | geometria feita de caixas (`BoxGeometry`) e materiais simples |
| `person`, `mkHorse`, `mkDeer` | personagens montados com caixas rígidas, sem esqueleto |
| `foe` | inimigo: 2 de vida (chefe 8), atira com um cronômetro aleatório |
| `move`, `blocked` | movimento direto (posição += velocidade) com colisão por eixo |
| `fire`, `tracer` | tiro instantâneo ao inimigo mais próximo da mira |
| `mission`, `check`, `end` | cinco missões em sequência |
| `pinga`, `rob`, `calm`, `pay` | bar, roubo do cofre, xerife |
| `hud`, `stick`, `loop` | texto do HUD, analógico e laço principal |

### Limites encontrados
- **Gráficos:** luz fixa de entardecer, terreno plano, materiais chapados (quatro `MeshBasic`), sem sombras úteis, sem céu, sem neblina de distância convincente.
- **Personagens:** blocos que deslizavam sem animação de pernas, sem peso, sem virar o corpo.
- **Armas:** um único tipo de tiro, dano por "pontos" (2 tiros matam), sem munição, recarga, dispersão, recuo ou som.
- **IA:** inimigos parados atirando em intervalos aleatórios.
- **Jogo:** sem salvamento, sem mapa, sem bússola, sem pausa.

## 2. O que mudou na versão 2.0

O código foi separado em módulos (scripts clássicos, sem ferramenta de build), na ordem em que são carregados:

| Arquivo | Conteúdo |
|---|---|
| `util.js` | matemática, ruído, geometrias unitárias e "batches" (muitas peças em uma só malha) |
| `mundo.js` | renderizador, terreno com relevo, céu, sol/lua, ciclo de dia e noite, clima, colisões |
| `cidades.js` | as quatro cidades, rancho, mina, acampamentos, interiores, vegetação |
| `personagens.js` | esqueleto, malha com pele e animação procedural de pessoas, cavalos e veados |
| `efeitos.js` | partículas, rastros, clarão, marcas de impacto e áudio sintetizado |
| `armas.js` | modelos das armas e balística |
| `atores.js` | bandidos, lei, cidadãos, balconistas, animais e IA de tiroteio |
| `entrada.js` | toque, teclado e mouse |
| `jogador.js` | movimento do jogador, cavalo, câmera e tiro |
| `missoes.js` | missões, lei/recompensa, lojas, banco, caça |
| `hud.js` | bússola, minimapa, mapa grande, barras, avisos e cartões |
| `jogo.js` | estado, salvamento, menus, qualidade adaptativa e laço principal |

### Gráficos
- Terreno com relevo por ruído, cânions, serra com neve, baía com água; cores por altura e inclinação.
- Céu com gradiente, sol e lua, estrelas e um ciclo de 24 horas (75 s por hora de jogo) com luz, neblina e cores que mudam do amanhecer à noite.
- Sombras do sol em tempo real ao redor do jogador; iluminação hemisférica; neblina de distância.
- Cidades com construções de madeira detalhadas, varandas, placas, interiores (bar, hotel, armazém, xerife, banco, barbearia), cercas, postes e carroças; vegetação instanciada (capim, arbustos, cactos, árvores).
- Pós-processamento leve em CSS: vinheta, granulação de filme e tom âmbar no Sangue Frio.
- **Qualidade adaptativa:** três níveis que ajustam resolução, tamanho do mapa de sombras, densidade de capim e frequência de sombra conforme o FPS do aparelho.

### Personagens e movimentação
- Esqueleto de 19 ossos (incluindo chapéu e aba do casaco) com malha de pele (uma chamada de desenho por personagem) e roupas variadas (chapéus, coletes, lenços, casacos).
- Animação procedural: passada com peso e impulso, troca andar → trote → corrida, inclinação nas curvas, giro do tronco antes das pernas, respiração parada.
- Mira com IK nos braços, recuo após o tiro, recarga bala a bala, reação ao ser atingido, queda com física simples, chapéu que voa com tiro na cabeça.
- Cavalo de quatro patas com quatro marchas (passo, trote, meio-galope, galope), estamina, chamado por assobio, montar e descer animados.
- Câmera de ombro com suavização, colisão por três raios (não fica atrás de troncos e paredes) e câmera de mira mais próxima.

### Armas
| Arma | Dano | Tambor | Alcance | Características |
|---|---|---|---|---|
| Revólver | 38 | 6 | 75 m | rápido, padrão |
| Rifle de alavanca | 66 | 10 | 150 m | preciso, zoom maior |
| Espingarda | 9 × 15 | 2 | 32 m | chumbo em cone |

- Balística por raio contra esferas presas aos ossos: cabeça, tronco e membros têm multiplicadores diferentes.
- Dispersão que aumenta correndo e diminui mirando; recuo de câmera; cadência por arma; munição de reserva comprada nas lojas.
- Efeitos por superfície: poeira na terra, lascas na madeira, faíscas e ricochete em metal e pedra, respingo na água.
- **Sangue Frio:** desaceleração do tempo que gasta uma barra própria e se recarrega com acertos.
- Som sintetizado (Web Audio) com eco de cânion e distância.

### Inteligência artificial
- Bandidos procuram cobertura do lado oposto ao jogador, espiam, atiram em rajadas, flanqueiam e mudam de posição quando expostos; desistem se perdem o jogador por muito tempo.
- Homens da lei respondem a crimes vistos por testemunhas, com reforços limitados à área do crime; é possível fugir.
- Cidadãos andam pelas ruas, balconistas reagem a assaltos, veados fogem.

### Missões e mundo
Cinco missões refeitas com marcadores, cartões de título e falha/reinício: **Caçada**, **Ouro perdido** (com emboscada), **Tiroteio** no cânion, **Corrida** de cavalo com bandeiras e o **Duelo** final contra o chefe do bando. Fora delas: lojas, hotel para dormir, banco (depósito ou assalto), caça e esfola, emboscadas aleatórias, recompensa pela cabeça do jogador.

### HUD e menus
Bússola, minimapa que gira com a câmera, mapa grande na pausa, barras de vida/fôlego/Sangue Frio, ícones de arma e munição, avisos, menu inicial e de pausa com opções de som, música, gráficos, sensibilidade e vibração. Salvamento automático a cada 25 s e ao sair.

### Android
- `WebView` com DOM storage (salvamento), aceleração por hardware, tela sempre ligada, tela cheia imersiva e suporte a recorte de câmera.
- Ao ir para segundo plano o jogo pausa e salva; o botão Voltar fecha lojas/menus ou pausa antes de sair.
- three.js e a fonte vão dentro do APK: o jogo funciona offline.
- Versão 2.0 (`versionCode 2`).

## 3. Desempenho medido
Em renderização por software (o pior caso), a lógica do jogo custa cerca de 0,4 ms por quadro; o maior custo é o passe de sombras, por isso ele é o primeiro item que a qualidade adaptativa reduz. O carregamento leva menos de 1 s depois que os scripts são lidos.

## 4. Original preservado
`original/index.html` guarda o jogo original sem alterações, para comparação.
