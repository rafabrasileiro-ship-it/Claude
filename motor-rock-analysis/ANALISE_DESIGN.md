# Motor Rock: análise de design (para estudo pessoal)

Fonte: os arquivos de dados do jogo (v1.20, 2014): `garage.xml`, `workshop.xml`, `tournamet.xml`, `achievment.xml`, `db.xml`, textos e 66 mapas. Os números abaixo vêm direto desses arquivos. Interpretações estão marcadas como tal.

## 1. Visão geral
Corrida de combate com câmera isométrica (descrição própria do jogo: *survival racing*), em que o jogador compete em circuitos de 4 voltas, atira nos rivais, planta minas e gasta o prêmio em carros e upgrades. É um remake não oficial de *Rock 'n Roll Racing*. Use as **ideias**, não arte, nomes, música ou textos.

Ciclo central: **correr → ganhar dinheiro e pontos → melhorar o carro ou comprar outro → desbloquear planeta novo → chefes**.

## 2. Estrutura de progressão
- **6 planetas**: Intaria, Patagonis, Chemi 5, NHO, Inferno, Planet X. Cada um é um mundo visual e um tipo de terreno (floresta, neve, inferno, etc.).
- Cada planeta tem **2 divisões de 8 corridas** (Planet X tem só 1), sempre com **4 voltas**. Total: cerca de 88 corridas.
- Ao fim da divisão, o jogador precisa de pontos para avançar. Textos do jogo: *"The season is over. You don't have enough points to advance to the next division"*, *"Division B is completed!"*, *"Division A is completed! Now you can advance to the next planet"*.
- A tela de resultado mostra por colocação (I, II, III): **dinheiro, pontos e clima**. A corrida tem clima variável.
- **Dois recursos separados**: dinheiro (compras) e pontos (progresso e desbloqueios). Isso evita comprar o avanço no jogo.

## 3. Carros
14 jogáveis, mais 5 variantes de chefe e um `xCar` sem descrição (provavelmente teste).

| Carro | Preço | Papel (da descrição) |
|---|---|---|
| Marauder | 18.000 | inicial, "lenda"; clássico |
| Buggy | 18.000 | inicial, fraco |
| Dirt Devil | 20.000 | barato e popular |
| Tankcetti | 20.000 | sucata remontada |
| Airblade | 90.000 | dois tipos extras de arma leve (desbloqueio por pontos: 40.000) |
| Mustang | 90.000 | hot rod, desbloqueio (10.000 pontos) |
| Manticora | 85.000 | substituto moderno do Airblade |
| Track Tank (esteiras) | 120.000 | blindagem pesada, boa aderência |
| Hovercraft | 135.000 | rápido e leve, munição teleguiada |
| Monstertruck | 150.000 | o mais blindado |
| Devil Driver | 165.000 | topo; tecnologia espacial |

Padrões que valem estudar:
- **Faixas de preço bem separadas**: ~18-20k, ~85-90k, 120-165k. O jogador entende o salto de categoria.
- **Cada carro tem identidade mecânica**, não só números: esteiras (`gusWheel*`), hovercraft, caminhão com blindagem alta e torque baixo. Torque do motor 1 → 3: Marauder 900 → 1150 → 1500, Monstertruck 300 → 400 → 460.
- **Chefes usam o carro do jogador**, com nome próprio (Murdoch's Manticora, Stinkle's Track Tank, K-Jin's Hovercraft, Butcher's Monstertruck, Gank's Devildriver). Poupa arte e dá rival memorável.
- Cada carro tem **slots**: roda, escapamento, armadura, motor, hyperdrive, mina e **4 slots de arma** (`stWeapon1-4`). Nem toda arma serve em todo carro (texto: *"The weapon is not supported by this car"*).
- Dano de colisão: batida em parede e em carro causam dano pequeno (5), com limiar de força.

## 4. Upgrades (oficina)
Quatro categorias com **3 níveis** cada, sendo o nível 1 gratuito:

| Categoria | Nível 2 | Nível 3 | Efeito |
|---|---|---|---|
| Rodas/esteiras | 25.000 | 35.000 | aderência (curvas de atrito longitudinal e lateral), velocidade máxima, mola do pneu |
| Escapamento | 16.000 | 27.000 | ganho de potência |
| Motor | 32.000 | 55.000 | torque |
| Armadura | 30.000 | 47.000 | vida: Marauder 40 → 65 → 95; Hovercraft 85 → 100 → 115; Monstertruck 100 → 120 → 140 |

- Upgrade completo de um carro: **267.000**, parecido com o preço dos carros topo de linha. É a decisão central da economia: comprar carro novo ou evoluir o atual.
- Os efeitos são **por carro** (`carFuncMap`), então o mesmo item rende diferente em cada modelo.
- O jogo exige a configuração básica antes de correr (*"cannot start race without... wheels, exhaust pipe, engine, armor"*).
- Existe um nível 4 de armadura, vendido como recompensa por pontos (`armor4`, 20.000 pontos).

## 5. Armas e itens
**19 armas de ataque**, **3 minas + óleo**, **2 impulsos**, **1 droid** de reparo e **1 refletor**.

| Tipo | Exemplos (dano / cargas / atraso entre tiros) |
|---|---|
| Básicas, preço 0 | Machine gun 6 (28 cargas, 0,06 s), Rifle 12, Missile launcher 14, Beam gun 14, Laser 30 (1,1 s), Sonar 18 (ricocheteia nas paredes), Ion gun 9 (teleguiada, lenta) |
| Compradas | Pulsator 11 (12k), Rocket launcher 13 (14k), Turret 15 (16k), Flamethrower 18 (4 cargas, 1,5 s, 18k), Supersonic blaster 20 (18k), Phaser 22 (18k, atravessa barreiras), Mortar 24 (3 cargas, trajetória parabólica), Torpedo 40 (2 cargas, teleguiado, 25k), Grinder 55 (5 cargas, contato, 4 s, 26k) |
| Minas | Spike 11 (9k), Spider mine 16 (16k), Protonic mine 19 (17k), Oil 0 (7k, faz o carro perder o controle) |
| Impulsos | Spring (levanta o carro, 4k), Hyperdrive (aceleração extra, 14k) |
| Suporte | Droid (repara 5 de armadura a cada 5 s, 35k), Reflector (reduz dano de minas em 40%, 30k) |

Padrões úteis:
- **Quase tudo tem 7 cargas**, e o que é mais forte tem menos cargas (Torpedo 2, Mortar 3, Flamethrower 4, Grinder 5). Dano maior é compensado por menos usos, e isso é fácil de balancear.
- Hipótese minha: o `chargeCost` (9.000 a 26.000 por arma) é o preço de recarregar entre corridas, um **sumidouro de dinheiro**. O campo existe nos dados, mas não confirmei no jogo como ele é usado. Isso aperta a economia e dá sentido aos bônus de dinheiro na pista.
- Armas têm **papéis distintos**: spray (metralhadora), precisão (laser, rifle), área (mortar, fogo), perseguição (torpedo, ion), utilidade (óleo, mola).

## 6. Pilotos e bônus (hipótese: personagem como modificador)
O jogador escolhe um piloto (Tyler, Snake, Tarquin, Viper, Violet, Garry) com bônus de +1 em dano, armadura e/ou velocidade. Exemplos: Tyler +1 dano e +1 armadura, Snake +1 velocidade e +1 armadura, Tarquin +1 velocidade e +1 dano, Viper os três. No multiplayer, cada personagem e cada cor só podem ser usados por um jogador. É identidade e variação com custo quase zero de balanceamento.

## 7. Desenho das pistas
Dados de 66 mapas (6 mundos), reconstruídos em `renders/maps_world*.png`.
- **Peças modulares** de pista: 17 a 96 por mapa (média 41 no mundo 1 e 70 no mundo 5). O jogo parece ter cerca de 20 tipos de peça por mundo (reta, curva, cruzamento, T, rampa, salto, ponte). Isso explica a produção barata de dezenas de pistas.
- **Pistas são circuitos fechados** em formas simples (quadrado, L, oito, serpentina) nas primeiras corridas, e mais complexas depois (cruzamentos, pontes, saltos).
- **Decoração em volta** (cerca de 120 a 250 itens por mapa) dá cara ao mundo sem afetar a jogabilidade.
- **Coletáveis por mapa**, quase constantes: dinheiro 2-4, kit médico 2-3, munição 2-3, escudo 1-2, minas de espinhos 2-5. Mundos avançados têm um pouco mais de tudo.
- **Perigos de terreno por planeta**: poças (`lusha`, `snowLusha`, `hellLusha`), óleo e setas de velocidade. O terreno muda a corrida sem mudar as regras.

## 8. Online
Multiplayer por rede local, IP ou Steam, com lista de servidores, sala com "pronto/não pronto", bloqueio de personagem e cor repetidos, e desconexão tratada com mensagens próprias.

## 9. O que aproveitar num jogo mobile (sugestões)
1. **Controle simplificado**: aceleração automática, direção por toque ou inclinação e botões de armas e mina. É o maior ajuste de mobile. O jogo original é de teclado ou controle.
2. **Corridas curtas**: 4 voltas em pistas pequenas já dão cerca de 2 a 3 minutos. Combina com sessões mobile.
3. **Economia em duas moedas** (dinheiro e pontos), com recarga de munição como custo recorrente. Cuidado: se virar compra com dinheiro real, o balanceamento precisa de outro desenho.
4. **Pistas por peças**: um editor simples em Godot ou Unity gera dezenas de circuitos com poucos assets. Gerar pistas proceduralmente também é viável.
5. **Chefes que usam carros jogáveis**: menos arte e uma meta clara por planeta.
6. **Um slot a menos**: 4 armas + mina + impulso é demais para toque. Considere 2 armas + 1 item.
7. **Câmera isométrica de peso baixo**: com 3D simples e shaders básicos, o jogo roda em celular de entrada. O original usa shaders pesados (HDR, bloom, reflexo) que não são necessários.

## 10. Limites desta análise
- Não executei o jogo, então a sensação de direção, a IA dos rivais e o ritmo real das corridas não foram avaliados.
- Os números de dano e recarga vêm dos XMLs. A fórmula exata de dano (armadura × arma) está no código fechado e não foi lida.
- `ctWaypoint` está vazio nos mapas, então não sei como a IA segue a pista.
- Os valores de prêmio por colocação não estão nesses XMLs, só o formato "dinheiro e pontos por colocação".
