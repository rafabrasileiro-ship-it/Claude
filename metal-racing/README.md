# Metal Racing 🤘🏎️

Jogo de corrida e combate **em 3D** para Android, inspirado em *Rock n' Roll Racing*: 6 planetas, 31 veículos,
peças e armas para melhorar, trilha de rock pesado e multiplayer de **1 a 4 aparelhos** (Wi-Fi local ou online por
código de sala).

> Feito em **Java nativo Android**, com motor gráfico próprio em **OpenGL ES 3.0** e sem bibliotecas externas.
> Precisa do Android 7.0 ou mais novo. São dois arquivos: o jogo (cerca de 33 MB) e o pacote de dados, com cenários e músicas (cerca de 68 MB).

## Como instalar
Em `dist/` fica só a versão atual; cada versão nova apaga a anterior.

1. Pegue os **dois** arquivos em `metal-racing/dist/`: `metal-racing-vN.apk` (o jogo) e o `metal-racing-dados-vM.apk`
   mais recente (cenários, objetos, efeitos e músicas). Os dois precisam vir do mesmo lugar, porque a assinatura tem de ser a mesma.
2. No celular, abra cada um e permita instalar de fontes desconhecidas. O pacote de dados não cria ícone.
3. Nas atualizações, basta o arquivo do jogo. O pacote só é reinstalado quando muda, e o jogo avisa quando for o caso.

Compilar localmente (Android SDK instalado): `cd metal-racing && ./gradlew assembleRelease`
→ `app/build/outputs/apk/release/app-release.apk` e `dados/build/outputs/apk/release/dados-release.apk`.

**Pacote de dados** (`dados/`): se algo nele mudar, a compilação para e pede o número e o código novos em
`dados/version.properties`. Um arquivo de mesmo nome em `app/src/main/assets` vale no lugar do que está no pacote.

## Como jogar
**Câmera**: a corrida é vista de cima, inclinada, como nos clássicos do gênero. Quem preferir a vista por trás do carro escolhe
*Por trás* em **Configurações → Câmera** (ou no menu de pausa).

**Controles** (Configurações / Pausa → trocar): botões ◀ ▶ (padrão), joystick flutuante ou inclinação do aparelho.
Acelerador automático (pode desligar → pedal GÁS). Lado direito: **FOGO** (arma frontal, com barra de calor),
**PESADA** (míssil/morteiro/EMP), **TRASEIRA** (mina/óleo/napalm/flak), **NITRO / JATO**, e o pedal **FREIO**
(toque no freio antes da curva dá mais giro — *trail braking*).

**Campanha**: 6 planetas × (Divisão B: 4 corridas, Divisão A: 5 corridas), 4 voltas, 4 carros. São **54 pistas**, todas
diferentes.
1º/2º/3º/4º = 400/300/200/100 pontos + prêmio em dinheiro; *Attack Bonus* ($1.000 por abate),
*Lap Bonus*, notas de $1.000 e chaves-inglesas (+50% HP) pela pista. Bata a meta de pontos da divisão
(240 × nº de corridas) para avançar; ao concluir a Divisão A você **ganha o veículo-prêmio do planeta**, vai ao próximo e
novos veículos chegam à loja.

| Planeta | Chegam à loja | Prêmio por concluir |
|---|---|---|
| 1. Chem VI | Scrapper, Pocket Rocket, Road Sentinel, Street GTI e Marauder (os 5 iniciais) | **Thunder Titan** |
| 2. Drakonis | Rustbucket, Dirt Devil, Highway Patrol, Vulcan Interceptor | **Steam Baron** |
| 3. Nho | Turbo Hornet, Frostbite, Opala, Avalanche | **Jet F-14** |
| 4. Bogmire | Hauler 4x4, Swamp Rat, Ratrod Trike, Brutus 6x6 | **Guarani 6x6** |
| 5. New Mojave | Sahara Hunter, Dune Wraith, Sandcrawler | **Penetrator** |
| 6. Inferno Prime | Maverick, Jacaré, Havoc X-1 | **Tatra 8x8** |

Os veículos-prêmio não são vendidos na campanha. No multiplayer, com orçamento fixo, os 31 continuam à disposição.

**Veículos**: 31 veículos (hatches, sedãs, cupês, utilitários, picapes, guincho, caminhões, blindados, locomotiva, caça a jato,
triciclo, barco com rodas, hover e outros). Cada um tem cinco características, de 0 a 100: **velocidade, aceleração,
controle, blindagem e terreno**. Todo veículo de fábrica soma exatamente **200 pontos**, distribuídos conforme o tipo; as peças
da oficina aumentam esses números (até 100 em cada um) e a física da corrida é calculada a partir deles.

**Início e oficina**: a campanha começa com a escolha do piloto, de um veículo (Scrapper, Pocket Rocket,
Road Sentinel, Street GTI ou Marauder) e de uma arma, todos grátis. Antes de cada corrida abre a **oficina**:
upgrades do carro escolhido (motor, suspensão, freios, aero, blindagem e pneus) e das armas (5 níveis: mais dano, recarga
menor e mais munição). Acrescentar uma segunda ou terceira arma é pago; trocar de carro na concessionária também.
**Armas, peças e níveis pertencem ao veículo**: não passam de um para outro, e todo veículo novo é montado do zero.

**Gráficos**: veículos, armas e cenários são modelos 3D sólidos, com materiais fisicamente corretos (pintura com verniz, metal,
borracha, vidro, ferrugem, sujeira), reflexos do ambiente, sombras em tempo real, luzes de explosões e disparos, névoa, brilho,
fumaça e fogo animados. Cada planeta tem terreno, céu, vegetação, construções, piso e clima próprios.

**Garagem**: plataforma giratória com o veículo em tempo real (arrastar gira, pinça com dois dedos aproxima até 3x), veículo, motor, suspensão,
pneus, freios, aerodinâmica, blindagem, 4 compartimentos de arma.

**Bancada**: cada melhoria é feita diante do jogador. O capô se abre e mostra o motor atual, com o próximo pendurado ao lado; na
troca, o velho sai pela talha e o novo entra. As rodas saem para trocar pneus, freios e suspensão; lâmina, asa, difusor e
placas de blindagem são encaixados na lataria; as armas ganham uma peça a cada nível. Tudo o que foi instalado aparece no carro
durante a corrida.

**Pista de testes**: teste (looping, parafuso, morro e rampa), dois níveis, **tubo**, Globo da Morte e drift.

**Batalha no Globo da Morte**: duelo de dois carros armados dentro da esfera de aço, contra o computador ou contra outro
jogador (Wi-Fi ou internet). Vence quem destruir o rival 5 vezes, ou quem estiver na frente depois de 4 minutos; no empate, o
próximo ponto decide. Caixas de munição e de conserto ficam na parede. Vitória e derrota pagam prêmio.

| Planeta | Física | Perigos |
|---|---|---|
| Chem VI | 1,0 g | óleo, ácido, rampa |
| Drakonis | 1,0 g, armas esquentam 15% mais | lava, rampas |
| Nho | gelo (atrito 0,45) — pneus Spike | placas de gelo |
| Bogmire | lama | lama, ácido, rampa |
| New Mojave | **0,72 g** (saltos longos) | rampas/abismos, trecho sem guard-rail |
| Inferno Prime | faixas magnéticas (+20% vel.) | abismos, sem guard-rail |

## Multiplayer
* **Wi-Fi / hotspot (sem internet)**: um aparelho toca **Criar sala (LAN)** (beacon UDP broadcast na porta 47777);
  os outros (até 3) veem a sala em **Multiplayer** e tocam em Entrar. Corrida em UDP porta 47778.
* **Online por código**: rode o relay (`node metal-racing/relay/relay.js`, UDP 47779) em qualquer servidor com IP público,
  informe o endereço em *Configurações → Servidor relay*; o host toca **Criar sala online** e passa o código de 5 letras.
* Vagas vazias são preenchidas por robôs. Modelo **host-autoritativo**: cada aparelho simula o próprio carro a 60 Hz
  (sem atraso de comando) e envia o estado a 20 Hz; o host cuida de bots, tiros, dano, pickups e voltas;
  carros remotos são interpolados (Hermite, buffer de 100 ms); eventos importantes usam UDP confiável (ACK + reenvio).

## Desempenho (até 120 fps)

- O ritmo vem do vsync. O jogo pede o modo de maior taxa da tela (até 120 Hz) na mesma resolução e informa 120 fps ao sistema (Android 11+). Telas acima de 120 Hz são limitadas a 120 por um limitador de prazo absoluto.
- O jogo também pede `preferredRefreshRate`, `CHANGE_FRAME_RATE_ALWAYS` (Android 12+), modo de desempenho sustentado e `appCategory=game`.
- Se a média de tempo por quadro ficar 30% acima do período alvo em duas janelas seguidas (aparelho que não sustenta 120), o jogo cai para 60 fps e tenta voltar a 120 após 20 s (até 3 vezes).
- A física continua em passos fixos de 1/60 s (o comportamento dos carros não muda). A pose dos carros é interpolada entre passos, então cada quadro de 8,3 ms mostra movimento novo. O tremor do vsync conta como quadro exato.
- Partículas e rastros são emitidos a 60 por segundo, independentemente da taxa de quadros.
- **Qualidade gráfica automática**: na primeira abertura o jogo mede o aparelho e escolhe entre 5 níveis (resolução interna de 100% a 50%, suavização de bordas, sombras e brilho); se a corrida ficar lenta, desce um nível. Em Configurações dá para fixar Máxima, Alta, Média ou Baixa.
- Nada é alocado por quadro no desenho da corrida.
- O que está fora da câmera não é enviado ao processador gráfico. Na corrida com quatro veículos, somando a passada das sombras, um quadro tem em média de 320 a 620 mil triângulos e de 145 a 250 chamadas de desenho (planetas 1 e 5, câmeras de cima e de trás).
- Se o aparelho não conseguir iniciar o OpenGL ES 3.0, o jogo volta ao desenho antigo em Canvas.
- O buffer de desenho tem no máximo 1080 px de altura (720 px no Android 7, que desenha por software). O compositor amplia a imagem para a tela.

## Arquitetura (`app/src/main/java/com/rafa/metalracing`)
| Arquivo | Papel |
|---|---|
| `Track` | pista = circuito de retas e curvas (6 a 13 curvas por pista, de até 90°, raio mínimo ≈ 32 m, mais 1 ou 2 retornos de 180° de raio longo ≥ 50 m, sinalizados por placas de aviso e setas), reamostrado, com a largada na maior reta + zonas de piso/altura Z (rampas, abismos, gelo, lama, óleo, ácido, lava, boost, magnético, bordas abertas) |
| `Fita`, `Fitas` | parafusos: fitas calculadas pela força que o carro sente (`arte/fitas.py`), guardadas como tabelas |
| `Car` | física arcade 2.5D (motor, aero ∝ v², suspensão no pouso, pneus por superfície, freios com trail-braking, paredes em ângulo) |
| `Race`, `AI` | simulação da corrida, armas/projéteis/hazards, pickups, voltas, bots com freada em curva e mira |
| `Catalog`, `Loadout`, `Save` | chassis/peças/armas/planetas, equipamento, progresso em JSON |
| `Net`, `NetSession`, `relay/relay.js` | UDP LAN + relay, lobby, snapshots 20 Hz, eventos confiáveis |
| `MusicPlayer`, `AudioEngine`, `Announcer` | trilha (MediaPlayer, lida do pacote de dados), mixer de efeitos, locutor com fila de prioridade (TTS + legenda) |
| `Dados` | acha e confere o pacote de dados e entrega os arquivos dele |
| `GameView`, `MainActivity` | laço do jogo, toques, campanha, ciclo de vida |
| `Motor`, `GlHost`, `Gfx`, `Stage`, `Shaders` | motor 3D: contexto, carga em segundo plano, qualidade automática, sombras, materiais, brilho e tom |
| `CarGL`, `Encaixes`, `Garage`, `Bench` | veículos e armas (encaixes, rodas, peças móveis), a garagem e a bancada onde as peças são trocadas |
| `RaceGL`, `WorldGL`, `Terrain`, `Build`, `Kit`, `Props`, `Fx` | a corrida em 3D: câmeras, pista, terreno, estruturas, cenário, partículas e clima |
| `Ui`, `Screens`, `Hud`, `Icon`, `PilotArt` | interface: componentes, telas, painel da corrida |
| `Renderer`, `CarArt` | desenho antigo em Canvas (só para aparelhos onde o motor 3D não inicia) |
| `dados/` (APK à parte) | cenários, objetos, efeitos e músicas, sem código |
| `arte/` (fora do APK) | roteiros de Blender e Python que geram modelos, texturas, céus, logotipo e ícone |
| `loja/` (fora do APK) | textos, ícone, imagens e guia para publicar na Play Store |
| `ScreenInfo` | leitura da tela (resolução, densidade, recortes, bordas) e cálculo da área útil e da escala da interface |

### v120
- **Derrapagem**: o som agora entra e sai suavemente, e cada tipo de veículo tem o seu: asfalto, pneu pesado, fora de estrada, o cavalo mecânico Jacaré, as rodas de aço da locomotiva, a esteira e o flutuante. O tom muda com o tamanho do pneu e o peso do carro.
- **Parafuso**: quem cai continua renascendo depois dele, mas demora um pouco mais para voltar.
- O pacote de dados não mudou: basta atualizar o jogo.

### v119
- **Contagem de voltas e colocação corrigidas**: um carro arremessado para longe da pista podia ganhar uma volta ao renascer. Era assim que uma retardatária passava à sua frente e chegava em 1º.
- A volta agora só conta quando o carro passa, em ordem, por quatro pontos do circuito. Voo, pancada, explosão, renascimento ou atraso de rede não dão nem tiram volta.
- Dois carros que cruzam a linha quase juntos são classificados por quem cruzou primeiro de fato.
- O pacote de dados não mudou: basta atualizar o jogo.

### v118
- **Motor no sentido do comprimento**: em todos os carros com capô, o motor agora fica instalado ao longo do veículo, com as polias e a ventoinha para a frente, inclusive nos de motor traseiro.
- V8 Turbo, V10, V12 e V16 ganharam ventoinha, como o V6 e o V8 Aspirado.
- O pacote de dados não mudou: basta atualizar o jogo.

### v117
- **Dois arquivos em vez de um**: cenários, objetos, efeitos e músicas saíram do jogo para um pacote de dados, instalado uma vez. O arquivo do jogo caiu de 100 MB para 33 MB, e as próximas atualizações são só ele.
- Sem o pacote, com um antigo ou com um de outra origem, o jogo abre uma tela dizendo o que instalar.
- Nada muda no jogo em si, e o progresso salvo continua.

### v116
- **Carro novo, o Chronos**: esportivo original inspirado nos cupês dos anos 80 das histórias de viagem no tempo. Inox, portas asa de gaivota, persianas, dois grandes bocais traseiros, reator, cabos e tubos de luz azul.
- **Rastro de fogo**: com o nitro ligado, as rodas de trás deixam duas linhas de fogo no chão, que seguem queimando por um instante e deixam o asfalto marcado.
- Fica à venda a partir do planeta 3, por R$ 24.000 (no multiplayer com orçamento, já está disponível). Velocidade 66, aceleração 56, controle 46, blindagem 20 e terreno 12.

### v115
- **Carro novo, o Bootlegger**: sedã original inspirado nos carros de gângsteres dos anos 30. Preto, com capô longo, para-lamas soltos, estribos, grade cromada, para-brisa dividido, estepe na traseira e pneus de faixa branca, que continua com qualquer tipo de pneu. Fica à venda a partir do planeta 2, por R$ 14.000 (no multiplayer com orçamento, já está disponível). Velocidade 46, aceleração 38, controle 34, blindagem 58 e terreno 24.
- Como os demais, aceita as armas e todas as peças, com capô que abre para a troca do motor.

### v114
- **Cada veículo é construído do zero**: armas, peças e níveis pertencem ao veículo em que foram instalados e não passam para outro. Todo veículo novo, comprado ou ganho como prêmio, sai só com a M60, o nitro e as peças de fábrica. Quem já tinha veículos continua com as armas e as peças de cada um.
- **Bancada**: tocar em *Melhorar* abre a oficina de perto, com a peça atual no veículo e a próxima ao lado. No **motor**, o capô se abre (nos veículos de motor exposto ele já fica à vista), a talha tira o motor velho e desce o novo, que dá a partida ali mesmo; o capô se fecha quando o jogador sai. São seis motores modelados, do V6 ao V16 com dois compressores.
- **Pneus, freios e suspensão**: o veículo sobe no macaco, a roda sai, a peça velha é tirada e a nova entra. Cada tipo de pneu tem o próprio desenho (cravos, blocos, garras, anéis magnéticos) e aparece também na corrida.
- **Aerodinâmica e blindagem visíveis**: lâmina dianteira, asa, saias e difusor; placas de fibra, blocos reativos e chapas de titânio, feitos sob medida para cada um dos 29 veículos.
- **Armas mudam a cada nível**: segunda caixa de munição, freio de boca, escudo, mira a laser, mísseis extras, tanques e cilindros a mais. Na oficina, a câmera vai até a arma, e a peça nova chega e é soldada no lugar.
- **Sons gravados da oficina**: capô, talha, encaixe, parafusadeira, solda e partida do motor. Autores em `CREDITOS.md`.

### v113
- **Divisão A com pistas próprias**: as 24 pistas prontas entraram na campanha. As 54 corridas têm 54 traçados diferentes; antes, a Divisão A repetia as quatro pistas da Divisão B.
- **Aprimoramentos mais caros**: todas as etapas de peças e armas subiram de preço, e cada uma sobe mais que a anterior. Completar um carro sai por R$ 480.800 (antes, R$ 351.200): na simulação da campanha, o carro fica completo entre as corridas 26 e 36 das 54 (antes, entre a 18 e a 24).
- **Batalha no Globo da Morte** (menu principal): duelo de dois carros armados, contra o computador ou entre dois aparelhos. Vence quem destruir o rival 5 vezes. Caixas de munição e de conserto ficam espalhadas pela parede, e bater com força tira blindagem dos dois (mais do mais leve). O rival muda a cada batalha: piloto, veículo e armas.
- **Globo da Morte com o dobro do tamanho**: 24 m de raio (antes, 12 m). O carro anda pela parede para qualquer lado, conforme a direção que o jogador dá, e despenca se estiver de cabeça para baixo sem velocidade. Quem não tem embalo para passar pelo teto faz a meia-volta e desce, como um skatista. Todos os 29 veículos completam a volta na vertical.
- **Pista de testes Tubo**: um tubo de 24 m de largura com duas retas longas, a segunda 40 m abaixo da primeira. Na descida, é preciso deixar o carro subir pela parede, girar com o tubo e nivelar na reta de baixo. Quem segue reto se solta do piso, cai conforme a gravidade e bate de frente na parede.
- **Carro de frente para a mureta**: em curvas (inclinadas ou não), o carro parado de frente para o guard-rail não ficava com força para sair. Agora ele escorrega de lado, a frente volta para a pista e ele retoma a corrida em cerca de 1 segundo.
- **Garagem**: o veículo gira para o mesmo lado em que o dedo se move.
- **Sons gravados e temáticos** no lugar dos bipes: estojo de munição cheio chacoalhando ao passar por cima dele, parafusadeira pneumática no conserto e nos aprimoramentos, caixa registradora e moedas no dinheiro, turbina no nitro, bigorna na contagem e buzina na largada, além de metralhadoras, foguete, morteiro, pulso elétrico, mina, óleo, napalm, explosão, bala e batida na lataria. Autores em `CREDITOS.md`.
- **Looping e parafuso**: o carro não aparece mais virado para o lado errado por um instante ao entrar na fita, e carros que se tocam dentro dela escorregam para o lado em vez de serem arrancados do piso.
- **Largada**: a treliça do pórtico some enquanto a câmera de abertura passa por ela, em vez de cobrir a tela.
- **Toques**: a leitura do sensor de inclinação ganhou uma linha própria. Com o aparelho muito carregado, ela podia ocupar a linha que recebe os toques, a ponto de o Android avisar que o jogo não respondia.
- **Menu principal** com a batalha; Oficina e Configurações dividem a última linha.

### v112
- **Câmera por cima** é o padrão da corrida, como em *Rock n' Roll Racing*. A vista por trás do carro continua disponível em Configurações e na pausa. Na vista por cima, o carro não encosta mais na borda da tela em alta velocidade, a saída do looping ficou sem tranco e o painel do pórtico se apaga quando taparia o carro do jogador.
- **Campanha com veículos-prêmio**: Thunder Titan, Steam Baron, Jet F-14, Guarani, Penetrator e Tatra não são mais vendidos: cada um é o prêmio por concluir um planeta, nessa ordem, com tela de entrega. A campanha começa com 5 veículos (Scrapper, Pocket Rocket, Road Sentinel, Street GTI e Marauder), e os outros 18 chegam à loja nos planetas 2 a 6 (tabela acima). Quem já tinha um veículo continua com ele.
- **Cinco veículos recuperados e refeitos do zero**: **Frostbite** (rali de neve com correntes nos pneus, esquis e faróis de milha), **Swamp Rat** (barco de fundo chato sobre pneus de trator, com hélice de aerobarco girando e crânio de jacaré na proa), **Sandcrawler** (blindado do deserto com casulos de metralhadora, anel de torre, pranchas de desatolar e camuflagem), **Rustbucket** (picape de fazenda remendada, V8 à mostra, caçamba de tábuas e galinha mascote) e **Hauler 4x4** (guincho com lança telescópica, gancho e giroflex).
- **Jet F-14 de ferro-velho**: sem asas nem estabilizadores, pintura gasta e enferrujada, remendos rebitados, bicos de turbina queimados e chassi de caminhão com pneus de trator, eixo e suspensão à mostra: um caça adaptado para correr no chão.
- **Parafusos refeitos**: a pista sobe, gira devagar e por igual em volta do carro e volta alinhada à reta. O traçado foi calculado pela força que o carro sente, então ele fica apoiado no piso do começo ao fim, sem curvatura brusca na saída. Vale para os parafusos de 1 e de 2 voltas e para a pista de dois níveis.
- **Coluna B no lugar**: nos carros de 4 portas (Road Sentinel, Highway Patrol, Sahara Hunter e Penetrator) e no Pocket Rocket, Street GTI e Turbo Hornet, a coluna central foi para trás, com portas que acompanham a caixa de roda. No Sahara Hunter, a base das janelas laterais segue a linha do para-brisa. Vidros sem facetas nem serrilhado.
- **Garagem**: a barra de zoom saiu; o movimento de pinça aproxima o veículo de 1x a 3x, sem nada na tela.
- **Fogo refeito**: napalm, carros em chamas e destroços queimam com labaredas que sobem e ondulam, no lugar das bolotas de antes.
- **Som em fila própria**: música, efeitos, locutor e vibração não passam mais pela linha principal do jogo. Se o serviço de som do Android demorar ou cair, a corrida continua (antes, o jogo congelava). Com o jogo em segundo plano, a saída de som é fechada.
- **Drakonis em aparelhos mais rigorosos**: a árvore seca do planeta 2 lia dados além do fim do modelo. Conforme o aparelho, isso podia mostrar triângulos soltos ou desligar o motor 3D e voltar ao desenho antigo.
- **Fotos novas** na abertura e nos planetas: cada planeta mostra veículos que ele libera.
- Na largada, a posição do placar segue o lugar no grid (os dois carros da primeira fila empatavam e o jogador aparecia sempre em 1º).

### v111
- **Pintura mais sólida**: o clarão do sol e o reflexo do céu nas chapas foram dosados. Tetos, capôs e laterais não ficam mais esbranquiçados (pareciam vidro) na câmera de perseguição, no looping e no parafuso. As cores e a camuflagem aparecem por inteiro, e o brilho forte ficou só nas curvas e nos cromados.

### v110
- **Motor gráfico novo em 3D** (OpenGL ES 3.0) no lugar do desenho em Canvas. Cada superfície é sólida e o processador gráfico decide, pixel a pixel, o que está na frente: não há mais partes transparentes, peças sumindo nem carro piscando.
- **31 veículos e todas as armas em 3D**, com pintura com verniz, metal, borracha, vidro, ferrugem, desgaste e sujeira; rodas, suspensão, direção, broca, bielas da locomotiva e torres se movem de verdade; na explosão, as peças voam.
- **Cenários realistas nos 6 planetas**: terreno em relevo, céu próprio, pista e zebras texturizadas, árvores, construções, arquibancadas com público, água, lava, ácido, gelo, neve, chuva e cinzas; sombras, reflexos, névoa e luz das explosões.
- **Estatísticas recalculadas**: cinco características de 0 a 100 (velocidade, aceleração, controle, blindagem e terreno) e exatamente 200 pontos iniciais por veículo. A física da corrida passou a ser calculada a partir desses pontos, e as peças os aumentam.
- **Duas câmeras** na corrida: a clássica e a de perseguição.
- **Interface nova** em todas as telas: abertura, menu, campanha, garagem, oficina, sala, corrida, pausa, pódio e créditos, com ícones, letras e logotipo próprios.
- **Rivais fáceis de reconhecer**: a primeira corrida já tem três modelos diferentes e, quando dois carros iguais se encontram na pista, o repetido corre pintado na cor do piloto.
- **Corrida mais justa**: dicas na primeira corrida, trégua de 3 s antes do primeiro tiro dos adversários, impulso na faixa amarela até o pé do looping e do parafuso (os pesados não caem mais por falta de embalo) e F-14 com leme no ar para não voar por cima do muro.
- **Tela inteira de verdade**: a interface não reserva mais o espaço das barras do Android quando elas estão escondidas.
- **Pronto para a Play Store**: Android 16 (API 36) como alvo, ícone adaptativo, gesto de voltar do Android 13+, vibração, qualidade gráfica automática e pasta `loja/` com textos, imagens e guia de publicação.

### v109
- Revertido o desenho dos veículos para o da v107: a ordenação automática de peças da v108 causava peças sumindo e o carro piscando.

### v108
- Ordem de pintura automática das peças dos veículos: cada peça é gravada, ordenada pela posição em relação à câmera (caixas delimitadoras) e pintada do fundo para a frente, com cache da ordem. Corrige peças do lado oculto ou encobertas que apareciam por cima das próximas (ilusão de transparência) no Pocket Rocket, locomotiva, F-14, Brutus, Guarani, Jacaré, triciclo, Thunder Titan, Tatra e Havoc (e demais veículos).

### v107
- Nitro acumulável: o jogador guarda até 2 nitros. Se o nitro está ativo e há outro pronto, um novo toque no botão acumula o 2º: a chama passa de azul para amarelo‑alaranjado com núcleo azul (mais longa e mais larga), o aumento de velocidade sobe 50% em relação ao de 1 nitro e a duração sobe 50% (2,2 s → 3,3 s); o botão fica laranja enquanto o 2º nitro está ativo. O piloto automático (bots) não acumula.
- Superfícies sólidas em todos os veículos: removidos halos e sobreposições translúcidas (cores opacas no lugar), e os polígonos passam por um desenho que fecha as frestas de anti‑aliasing entre as peças, de modo que o fundo não aparece através do carro.
- Pista de testes de dois níveis refeita como pista de velocidade máxima, sem nenhuma curva: duas retas sobrepostas (699 m em cima, 741 m embaixo, ≈ 30 m de desnível). No fim da reta de cima o carro entra num meio‑parafuso que o vira de ponta‑cabeça e segue num meio‑looping de descida até a reta de baixo; no fim da reta de baixo, um meio‑looping de subida vira meio‑parafuso e devolve o carro à reta de cima. Nas transições a velocidade de entrada é mantida (mínimo ≈ 24,5 m/s para o carro continuar colado no topo; abaixo disso ele se solta, cai e volta à reta). Faixas amarelas marcam as entradas e verdes as saídas; a câmera se afasta nas transições e o minimapa ganhou formato de oval.

### v106
- Sandcrawler guardado no APK (oculto na loja e nos bots; saves migram para o novo carro).
- Novo caminhão militar "Tatra 8x8": cabine avançada com para-brisa e espelhos nervurados, frente com grade, emblema, faróis e ganchos, quatro eixos de pneus grandes, carroceria com lona e correias.

### v105
- Locomotiva: cilindro da caldeira 25% mais largo (domos, chaminé, farol e placa acompanham); cabine 10% mais alta; faíscas das rodas de aço muito mais intensas (agora também em linha reta, mais fortes ao derrapar).
- Veículos sem transparência: reflexos, marcas de desgaste, sombras e vincos translúcidos da lataria e dos vidros viraram cores opacas.
- Parafuso das pistas da campanha: alterna 1 e 2 voltas entre os circuitos.

### v104
- Prévia dos veículos no menu de escolha 1,9x maior por padrão (o zoom de 1x a 3x parte desse tamanho).
- Guarani 6x6: nitro/afterburner e jump jets não são mais desenhados nas laterais.

### v103
- Locomotiva: as rodas giram mais de 2x mais rápido, de acordo com a velocidade.
- Escolha de veículo (carros iniciais e concessionária): painel de estatísticas mais estreito, prévia em escala real (mesmo tamanho da corrida; veículos grandes podem passar da área) e barra vertical discreta na borda esquerda para zoom de 1x a 3x.

### v102
- Steam Baron: sem vagão de carvão; caldeira mais comprida; cabine na traseira; duas rodas motrizes grandes bem atrás (a última alinhada ao fim da cabine) e sem sobreposição; novo par de rodas pequenas na frente.
- O êmbolo do cilindro agora move a haste, a biela e o pino de manivela, que giram as rodas (as rodas giram com a distância percorrida).
- Limpa-trilhos triangular visto de cima e inclinado a 45° visto de lado.

### v101
- Steam Baron: cabine 50% mais alta; fumaça preta só pela chaminé (mais intensa); sem fumaça de pneu: ao derrapar as rodas de aço soltam faíscas e fagulhas.

### v100
- Steam Baron: as cintas de latão da caldeira não aparecem mais como discos (a caldeira deixou de parecer transparente), cabine mais alta e as duas rodas motrizes maiores mais para trás.

### v99
- Hauler 4x4 guardado no APK (oculto na loja e nos bots; saves migram para o novo carro).
- Novo blindado "Guarani 6x6": camuflagem verde/marrom/areia, nariz inclinado com chapa antiderrapante, três eixos de pneus grandes, grade do radiador, faróis, espelhos, antena e torre remota no teto.

### v98
- Rustbucket guardado no APK (oculto na loja e nos bots; saves migram para o novo carro).
- Nova locomotiva a vapor "Steam Baron" (carro inicial no lugar do Rustbucket): caldeira com cintas de latão, chaminé em funil que solta fumaça, domos, sino, farol azul, rodas motrizes vermelhas com bielas, cabine de teto vermelho, tender com lenha e limpa-trilhos azul.

### v97
- Triciclo mais detalhado: para-lamas mais finos com friso cromado e rebites, eixo traseiro com diferencial, molas, motor com correia, radiador e cárter, disco de freio, sanfonas e caixa do farol, tanque com cinta e faixa.
- Frostbite guardado no APK (oculto na loja e nos bots; saves migram para o novo carro).
- Novo veículo "Penetrator" (Perfuratriz): SUV blindado com uma broca cônica no nariz que gira sempre, mesmo parado.

### v96
- Novo triciclo de sucata ("Ratrod Trike": uma roda na frente, duas grandes atrás, motor V8 com compressor exposto, escapes cromados e para-lamas com espetos) no lugar do Swamp Rat na loja e nos bots. Leve, ágil e frágil; aceita todas as armas.
- O Swamp Rat continua no APK, mas oculto (fora da loja e dos bots). Quem já tinha o Swamp Rat num save ganha o triciclo, com as peças e pneus.

### v95
- Informações de peso retiradas dos menus para simplificar: o peso continua influindo no desempenho, só não aparece mais em números.
- Som de derrapagem refeito a partir de gravações reais de pneu em domínio público (CC0, Freesound): guincho no asfalto, derrapagem grave e áspera nos veículos pesados e derrapagem na terra no piso solto. O tom quase não muda mais com a velocidade (era o que lembrava hélice de drone). Créditos em `CREDITOS.md`.

### v94
- Campanha nova começa pela escolha do piloto (passo 1/3), depois carro (2/3) e arma (3/3).
- Peso: chassi, peças e armas têm peso em kg, e o peso total muda aceleração, controle, freio e velocidade final. Loja e oficina mostram o peso de cada arma e quanto o carro perde com ela (ex.: Vulcan dupla, 190 kg num hatch: acel. −16%, controle −10%).
- Jacaré 300 kg mais leve: +10% de aceleração, +25% de velocidade e bem mais controle; blindagem 240 → 175 HP e menos tração no terreno.
- Saltos: no ar o carro perde velocidade rápido (cerca de 30% num salto típico); vãos 2 m mais curtos para compensar.
- Lança-mísseis menor, mísseis mais finos; no F-14 os lançadores ficam embaixo, na barriga do caça.
- F-14 com canopy em bolha arredondada, nariz liso e bocais redondos; caça, Jacaré e caminhões cabem nas prévias dos menus sem cobrir títulos e botões.
- Chama azul do nitro nos escapes verticais (Jacaré) se curva para trás conforme a velocidade.
- Som de derrapagem refeito: guincho ("screech") de borracha no asfalto, sem o efeito de hélice de drone.

### v93
- Multiplayer: o carro do outro jogador agora acompanha a inclinação no looping/parafuso (antes aparecia flutuando de ponta-cabeça ou reto no ar).
- Rede envia estado de looping (ângulo, parafuso) e interpola no receptor.

### v92
- Menus maiores (interface até 30% maior em celulares ~6"), botões com letra maior.
- Textos mínimos: "Gás: AUTO", "Voz: SIM", "OFICINA ▶", "SALA LAN", "MEU CARRO"…
- Lobby reorganizado (orçamento em 2 linhas).

### v91
- Multiplayer: a aceleração é sempre automática para os dois jogadores, sem botão de acelerador na tela (a opção das Configurações continua valendo nos outros modos).

### v90
- Fumaça: veículos a diesel (picapes, caminhões, half-track, Jacaré) soltam fumaça preta pelos escapamentos; os demais soltam fumaça cinza fina pelas pontas dos escapamentos (não os carros-jato nem o hover). A fumaça cinza dos pneus traseiros só aparece em derrapagem, em todos os veículos de rodas.
- Nitro: a chama azul sai das pontas dos escapamentos de todos os veículos (para cima nas chaminés do Jacaré; nas turbinas do caça e nos propulsores do hover).
- Sons de derrapagem: pesquisa (o guincho de pneu concentra energia em 500–1500 Hz com picos tonais e oscila por stick-slip) e três laços sintetizados, sem amostras de terceiros: asfalto (agudo, carros leves), pesado (grave, diesel) e piso solto (lama, gelo, óleo). O tom sobe com a derrapagem e a velocidade. O laço antigo CC-BY foi removido.

### v89
- Jacaré: o capô e o para-choque avançam 0,5 m à frente dos paralamas que abrigam os faróis.

### v88
- Fumaça diesel refeita: fiapos pequenos e translúcidos que saem finos do escapamento, se abrem, clareiam e somem, bem menos densos e sem formar uma massa escura.

### v87
- Fumaça diesel mais realista: nuvens macias em camadas (halo, corpo e núcleo escuro) que crescem, clareiam e se dissolvem, com redemoinhos suaves, deriva de vento e subida que desacelera; mais volume e duração.

### v86
- Música no menu inicial: a trilha dos menus agora é garantida (reinicia sozinha se o player falhar, o primeiro toque a inicia se ainda não tocou, e ela toca um pouco mais alta que antes).
- Pneus mais redondos (28 facetas) e aros/discos com 16 lados.
- Configurações: "Acelerador: AUTOMÁTICO / BOTÃO GÁS". O padrão continua automático, com os botões nas mesmas posições; no modo botão aparece o GÁS.
- Picapes, caminhões, half-track e o Jacaré soltam fumaça preta pelas pontas dos escapamentos (mais forte ao acelerar e com nitro).

### v85
- Carros ainda mais detalhados: linha de caráter e reflexo na chapa, faixa de lama na saia, riscos, manchas e respingos, retrovisores externos, antena, ombro do pneu, pinça de freio e brilho no flanco.
- Nomes falados pelo Larry mais agudos (tom próximo ao de "…is about to blow!"): pitch elevado com preservação de duração, realce de agudos, compressão e volume maior. Originais mantidos em `vozes/pilotos/`.

### v84
- Vulcan mais detalhada: trilho superior, parafusos, elos da fita de munição, faixa de aviso, haste de montagem e braçadeiras nos canos.
- Lança-mísseis mais detalhado: cúpula de sensor com lente, painel de antena, faixas de aviso, buscador de vidro, anel de identificação e bocais de escape.
- Canos da Vulcan esquentam: a partir de 20 tiros seguidos ficam incandescentes (vermelho, laranja, amarelo) e chegam ao auge aos 30; voltam ao normal em 5 s sem atirar.

### v83
- Lança-mísseis redesenhado: pedestal giratório e seis tubos cilíndricos com mísseis visíveis nas bocas.
- Morteiro redesenhado: placa de base, anel giratório, mancais, bipé, culatra, tubo inclinado com abraçadeiras e boca reforçada.
- Vulcan: carcaça maciça (sem partes transparentes), tambor de munição e caixa de latão; reduzida para 80%.
- Ejeção de estojos de latão (minúsculos e cilíndricos); nas metralhadoras duplas cada uma ejeta para o seu lado.
- Mísseis aceleram durante o voo, com chama maior e rastro de fumaça crescentes.

### v82
- Corrigido: os canos da Vulcan (e das outras armas de capô) não são mais encobertos pelos faróis e pela grade quando o carro está de frente para a câmera.

### v81
- Armas com canos cilíndricos: M60 (cano, camisa e quebra-chamas), mísseis, morteiro (tubo inclinado) e tubos do flak.
- Vulcan: 6 canos cilíndricos em torno de um eixo central, que giram enquanto a arma dispara (e desaceleram ao parar).

### v80
- Jacaré: capô mais alto e totalmente plano; o topo fica na altura da base da janela lateral e do para-brisa.
- Todos os carros: vidros mais escuros e opacos (sem aparência transparente nas janelas inclinadas).

### v79
- Black Baron virou **Opala**: cupê de duas portas dos anos 80 (grade larga com frisos, para-choque cromado, faixa de lanternas, friso lateral).
- Grand Duke virou **Maverick**: cupê dos anos 70 (grade trapezoidal, faróis redondos, friso lateral).
- F-14: entradas de ar das turbinas movidas para trás e mais baixas, alinhadas com os bocais; não sobrepõem mais o cockpit.

### v78
- Jacaré: eixos traseiros mais estreitos (pneus externos alinhados com os dianteiros) e chassi traseiro afinado para abrigar os pneus duplos.
- F-14: nova capota longa e arredondada, opaca, sem partes transparentes ao girar.

### v77
- Carros ainda mais detalhados: juntas das portas com realce, sombra sob a maçaneta, tampa do tanque, friso nos arcos das rodas, vincos no capô, para-choques e placas com detalhes, brilho nas lanternas. Jacaré no mesmo nível: halos de luz nos faróis e nas lanternas, friso cromado traseiro e brilho nas luzes.

### v76
- Carros mais realistas sem perder o jeito de videogame: reflexo do céu nos vidros (para-brisa e vidro traseiro), halo de luz nos faróis e lanternas com brilho na lente, lábio e brilho cromado nos aros das rodas e brilho no flanco dos pneus.

### v75
- Jacaré não muda mais de forma ao girar: o desenho foi refeito em camadas (corredor central + dois corredores laterais, sempre pintados na mesma ordem em qualquer ângulo). Os para-lamas laranjas do truque traseiro (terço superior da banda de rodagem) aparecem em todos os ângulos, sem sumir nem surgir durante o giro; o capô, os para-lamas dianteiros, a grade e os faróis mantêm o formato. Chassi baixo escuro atrás da cabine, quinta roda, escapamentos, tanques, degrau e retrovisor redesenhados.
- Superfícies mais realistas: lataria dos carros com grão, riscos, lascas, chanfro claro nas arestas, sombra de contato e reflexo; pneus com blocos de banda de rodagem alternados; armas e tanques com filete de brilho metálico; cenário com textura própria (rocha, gelo, lama, concreto, chapa), sombra de contato no chão, base escurecida e variação de tom por objeto.
- Cenário nunca cobre a pista: todo objeto é conferido na projeção da tela (pista, muros e estruturas altas); o que taparia a visão é descartado ou afastado (placas tentam outros lados).
- Largada: a grade ganhou área reservada (16 amostras atrás da linha e 12 à frente) sem rampa, vão, trecho aberto, superfície especial, parafuso ou looping; os carros não caem mais no buraco na largada em nenhuma pista (72 de 72 pistas conferidas). Quem renasce nunca volta para dentro de um vão nem logo antes dele.
- Rampas: só depois de curva e com reta longa à frente, e a aterrissagem nunca cai em curva. Com a área de largada reservada, 60 das 81 rampas possíveis foram mantidas; as demais foram omitidas por falta de reta adequada (nunca rampa logo antes de curva).

### v74
- Jacaré: capô plano (sem inclinação) e frente refeita pelas proporções do Scania: grades altas, para-lamas dianteiros mais baixos que o capô com farol redondo na frente, para-choque cromado largo.

### v73
- Jacaré: parte central do capô mais alta que os para-lamas dos faróis.

### v72
- Jacaré: pneus e rodas ainda maiores (raio 1,3) e para-lamas laranjas sobre o truque traseiro, cobrindo só o terço superior da banda de rodagem (laterais dos pneus livres).

### v71
- Jacaré com pneus e rodas maiores (raio 0,92 -> 1,15) e para-lamas traseiros reposicionados.

### v70
- Jacaré refeito a partir das fotos de referência: caminhão de capô (cabine recuada), laranja, duas grades verticais creme, faróis redondos nos para-lamas, para-choque cromado largo, escapamentos verticais atrás da cabine, tanques cromados e para-lamas pretos no truque traseiro.

### v69
- Highway King redesenhado e renomeado **Jacaré**: cavalo de cabine avançada (cabine alta sobre o eixo dianteiro, face reta com grade larga de aletas, faróis quadrados, para-sol, defletor de ar, escapamentos junto à cabine, tanques, quinta roda), duas rodas na frente e truque traseiro de 4 rodas duplas. Cor azul. Mesmos atributos (forte e pouco ágil).

### v68
- Novo veículo no lugar do Rhino: **Highway King**, cavalo mecânico 6x4 de capô longo e cabine alta com dormitório: duas rodas na frente e truque traseiro com 4 rodas duplas (2 eixos × 2 lados, rodado duplo), quinta roda, tanques e escapamentos cromados, grade e para-choque. Muito forte (vida 240, massa 3300) e pouco ágil (giro 1,35).

### v67
- Rampas: só são colocadas onde a rampa começa logo depois do fim de uma curva e a reta seguinte tem pelo menos 90 m (em geral 100 m ou mais) a partir do início da rampa; nunca mais imediatamente antes de uma curva. Em pistas sem reta longa livre o salto é omitido (69 de 81 saltos mantidos nas 6 pistas × 9 corridas; New Mojave corrida 1 passou de 3 para 1 salto).

### v66
- Todos os saltos voltam (81 de 81 nas 6 pistas × 9 corridas): quando não há o trecho ideal, o salto fica no melhor lugar possível (maior reta depois do vão, preferindo curva antes da rampa). Mesmo assim todos os saltos medidos têm 36 m ou mais de reta de aterrissagem.
- Óleo, minas e napalm lançados pelos jogadores continuam funcionando em qualquer ponto da pista, inclusive na rampa e na aterrissagem (nunca foram bloqueados).

### v65
- Rampas reposicionadas: cada rampa agora vem logo depois de uma curva (o carro sai dela já em linha reta) e depois do vão há uma reta de aterrissagem de pelo menos 36 m (em geral 54 m ou mais), sem óleo, ácido etc. nesse trecho. Se uma pista não tem trecho seguro, o salto é omitido em vez de aterrissar em curva.

### v64
- Jet F-14: nariz longo e fino (5 trechos que afinam até um radome pontudo, com sonda), mais parecido com um caça de verdade.
- As metralhadoras do Jet ficam nos tocos onde as asas foram cortadas (uma de cada lado, em pilones); com arma simples os tiros alternam entre os dois lados, com arma dupla saem dos dois.
- Todas as metralhadoras, de todos os carros: os tiros agora partem da ponta do cano (posição calculada a partir do desenho de cada carro, já com o aumento de 50%).

### v63
- Novo carro no lugar do Trailblazer: **Jet F-14**, caça de duas turbinas sem asas (nariz com radome e sonda, entradas de ar, tocos das asas, derivas duplas, bocais com pétalas, trem de pouso alto). Velocidade extrema (64), mas curvas péssimas: aderência pela metade (rodas de trem de pouso), derrapa mais ao esterçar e a traseira solta em velocidade (centro de gravidade alto).
- Nitro do Jet: as duas turbinas soltam o pós-combustão (chamas longas amarelas/laranja com núcleo azul-branco); sem nitro há só um brilho azul.
- Carros mais detalhados: parafusos, sombra e disco de freio nas rodas, aro dos faróis e moldura da grade.

### v62
- Seleção de piloto em duas fileiras (4 × 2) com painel de detalhes e botões à direita; as cartas agora são carregadas por assets (com recurso como reserva) para sempre aparecerem.
- Mais detalhe: textura em duas escalas na pista e no chão (manchas, remendos, rachaduras longas), carros com vinco de cintura, rebites, respiros e riscos de pintura, armas com anéis, aletas e bocas de cano, e cenário com telhados, escadas, veios de lava, neve, juncos, blocos caídos e antenas.

### v61
- Bandeira quadriculada menor (cerca de 60% do tamanho anterior) e sem o texto BANDEIRADA!.
- Removidas as legendas de looping, parafuso (e o aviso de falta de velocidade na espiral); não há legenda de curva inclinada.
- Seleção de piloto: os 8 pilotos aparecem juntos na mesma tela (toque na carta para escolher), com detalhes e botões embaixo.

### v60
- Bandeira quadriculada tremulando no topo da tela quando o jogador cruza a linha de chegada (junto da mensagem BANDEIRADA!).

### v59
- Faixa quadriculada na largada: 2 fileiras de 12 quadrados, de lado a lado da pista (antes era uma fileira fina).

### v58
- Carros destruídos deixam a carcaça carbonizada no lugar, por cerca de 9 s, com chamas e uma coluna de fumaça preta que sobe e se espalha; o fogo vai apagando nos últimos 2 s.

### v57
- Texturas mais detalhadas: asfalto (marcas de pneu, remendos, brita), terra (pedregulhos, rachaduras), gelo, lama, lava, ácido, chapa xadrez e concreto; tile com detalhes menores.
- Explosão de carro: rodas, motor, câmbio, lataria e ferragens voam em todas as direções, para fora da pista, quicam e somem.

### v56
- Largada: distância longitudinal entre os carros +50% (3 m → 4,5 m) e a lateral aumentada (4 → 4,5 m do eixo), de modo que o vão entre carros iguala o vão do carro ao muro.
- Looping e parafuso: trilhos laterais de metal bem mais grossos, com realce claro.
- Cenário ao fundo por planeta: fundição com chaminés e galpões (Chem VI), vulcões (Drakonis), espigões de gelo (Nho), árvores mortas (Bogmire), mesas e cactos (New Mojave), torres de néon e arquibancadas (Inferno Prime).

### v55
- "Whoa!" do Larry agora toca só em 1 de cada 5 ocorrências (a legenda continua aparecendo).

### v54
- Carros e armas montadas 50% maiores em todas as dimensões (visual, sombra, escudo, nome); a pista não mudou. Colisão carro×carro e acerto de tiros ajustados ao novo tamanho.
- Nomes originais do Larry (Olaf, Ivan, Butcher, Jake, Brinder, Bifurc, Thread, Darkwind) recortados com a música separada em `vozes/limpas/nomes/` (ainda não usados no jogo: os pilotos atuais têm outros nomes).

### v53
- Voz do narrador (Larry) de volta, agora com a música de fundo separada da voz (Demucs): 23 frases em `vozes/limpas/`.
- Nomes dos pilotos continuam sendo os clones de voz (XTTS, licença não comercial).

### v52
- Removidas todas as vozes gravadas do Larry Huffman do app (frases e nomes de pilotos), até haver versões limpas, sem música de fundo. Os clipes antigos ficam arquivados em `vozes/` (fora do APK).
- O narrador usa temporariamente a voz de síntese do aparelho (TTS) em inglês, com as mesmas legendas.

### v51
- Narrador de volta ao inglês (clipes originais, legendas e TTS em inglês); as frases em português ficam em `vozes/pt/`.
- Menu inicial: novo botão PISTA DE TESTES, que abre a lista (pista de teste, dois níveis, globo da morte, drift); removidos da tela da campanha.
- PRÓXIMA CORRIDA agora abre a escolha de piloto antes da oficina/corrida.

### v50
- Narrador (Larry) agora em português: 22 frases geradas com clone de voz (XTTS v2) a partir da referência do Larry; nomes dos pilotos mantidos.
- Legendas e voz de reserva (TTS) em pt-BR.
- Atenção: XTTS v2 tem licença não comercial; qualidade/pronúncia não verificadas em aparelho.

### v49
- **8 pilotos escolháveis** (botão PILOTO na campanha): Joaquim Teixeira, Creusa Passatão, Bigode, Macumba, Chibata, Karen, Tonho Graxa e Maria Fumaça, com as cartas ilustradas. Cada piloto altera o carro: velocidade máx. (±5%), blindagem/vida (±12%) e dano das armas (±12%). **Melhores**: Joaquim, Passatão e Bigode; **pior**: Karen. Os outros 7 pilotos são os rivais (com os mesmos atributos) e o piloto escolhido dá o nome ao seu carro.
- Vozes do Larry (clonadas) para os 8 nomes, que substituem os nomes antigos: **Joaquim** (antes "Joaquim Teixeira") e **Passatão** (antes "Creusa Passatão"), além de Fumaça e Tonho. O Larry fala o nome antes de frases como "…is in another time zone!".

### v48
- **Correção**: os clipes de voz do Larry das v44–v47 estavam mudos (erro no fade dos recortes). Todos foram recortados de novo e conferidos; agora as falas e os nomes de pilotos soam de fato.

### v47
- **Nomes dos pilotos do Larry**: os bots agora se chamam Olaf, Ivan, Butcher, Jake e Darkwind (sorteados por corrida) e o Larry fala o nome do piloto antes da frase ("Olaf… is in another time zone!", "…finishes second!", "…should avoid mines!", "…is in the lead", "…scores a first-place knockout!", contramão). Nomes de jogadores sem gravação continuam só com a frase.
- **Derrapagem em todo o jogo** (sem o drift de freio de mão): a trajetória do carro tem inércia e escorrega nas curvas fortes. O nível depende do **pneu** (Slick/Mag-Grip aderem mais; Off-Road/Mud-Terrain menos no asfalto) e do **terreno** (gelo, lama e óleo escorregam muito; Spike no gelo e Mud na lama ajudam). Frear forte ou acelerar com o volante a fundo em velocidade alta aumenta a derrapagem. Curva inclinada e parafuso/looping mantêm a física própria. A pista DRIFT segue como pista de testes.
- Fumaça de derrapagem bem menor e mais discreta.
- **Som de derrapagem** sintetizado para o jogo (v90): ver notas da versão.

### v46
- Mais gatilhos de voz do Larry: **"It's about to blow!"** no último segundo da contagem; **"…finishes second!"** / **"…takes third!"** na chegada em 2º e 3º; **"…should avoid mines!"** ao soltar uma mina; **"Light them up!"** ao soltar napalm; **"Jams into burst!"** ao disparar a Vulcan; **"Unleash this hot fury!"** ao lançar os morteiros; **"…is headed the wrong way!"** quando um carro anda por 1,5 s na contramão. Armas só narram os disparos do jogador local. Os clipes com nomes de pilotos continuam guardados em `vozes/`, sem uso.

### v45
- **Pista DRIFT** (botão ao lado do Globo da Morte): circuito de 2,8 km só de curvas de 90° e retornos de 180°. A **física de derrapagem vale só nela** (o resto do jogo não muda) e só para o jogador: freio + esterço (freio de mão) ou potência numa curva rápida soltam a traseira; o carro mantém a inércia (deriva), contra-esterçar recupera; derrapar custa velocidade e, depois de uma deriva longa, dá um impulso na saída. Mostra "DRIFT! x s".
- Narração: **"Spin out!"** quando alguém roda no óleo (poça da pista ou óleo solto), **"Ouch!"** quando alguém passa por cima de uma mina e **"…is dominating the race!"** quando um piloto completa 2 voltas seguidas em 1º.

### v44
- **Vozes do Larry Huffman**: a narração gravada foi separada em 31 frases (`vozes/`, com `INDICE.md`) e aplicada no jogo (`res/raw/larry_*.ogg`): largada ("Let the carnage begin!"), apresentação da pista ("The stage is set…"), troca de liderança, "is in another time zone!" (carro destruído), "Road kill!", "scores a first-place knockout!", "Get hammered!", última volta, acidentes, looping/parafuso ("Whoa!"), pickup ("Power's up!"). Clipes sem uso automático ainda (2º/3º lugar, nomes de pilotos, minas, rajadas, "Spin out!", "Ouch!", contramão) ficam prontos para uso. O texto continua na legenda; falas sem clipe seguem no TTS.

### v43
- **Física da espiral** (pista DOIS NÍVEIS): de ponta-cabeça só a velocidade segura o carro na fita. Abaixo de cerca de 97 km/h (v² ≥ 0,64·g·R, limitado a 80% da velocidade máxima do carro) o carro se solta, explode ("SEM VELOCIDADE NA ESPIRAL!") e renasce antes da espiral. A exigência cresce com o giro da fita (zero com as rodas para baixo). Os bots aceleram antes de entrar na espiral.

### v42
- Pista **DOIS NÍVEIS**: nas espirais helicoidais a fita gira 360° em torno do eixo; o carro roda de ponta-cabeça no meio da espiral (face de baixo da pista mais escura) e volta ao normal na saída.

### v41
- Pista **DOIS NÍVEIS** refeita: desnível de 16 m para 40 m e as curvas agora são espirais helicoidais (uma volta completa extra + 270° + 90°) que levam o carro da reta de cima até a reta de baixo (e de volta), girando em círculos e passando por cima/por baixo de si mesmo. A fita deixou de girar de ponta-cabeça.

### v40
- Pista **DOIS NÍVEIS**: nas duas espirais (descida e subida) a fita dá uma volta completa em torno do eixo; o carro roda de ponta-cabeça no meio da curva e volta ao normal na saída. A face de baixo da pista aparece mais escura.

### v39
- Removidos os avisos de looping, parafuso e curva inclinada (o aviso do morro e o do Globo continuam).
- O parafuso agora aparece na 1ª corrida de cada divisão e a cada 3 corridas (1, 4, 7...).
- **Nova pista de teste "DOIS NÍVEIS"**: reta superior, curva em espiral descendente (270° + 90°), reta inferior exatamente embaixo da superior (16 m de desnível, cerca de 10 alturas de carro) e curva em espiral ascendente que fecha o circuito. Tiros, explosões, minas e coletáveis só valem no mesmo nível.

### v38
**Queda para fora do circuito**: saltando de uma rampa (bem acima da mureta) o carro passa por cima dela; se cruzar a borda, não há chão fora da pista: ele cai, explode e reaparece no centro da pista, no ponto (da pista) onde explodiu. Vale para todos os carros (jogador, bots e rede) e também para as seções abertas. Quedas em vãos de salto continuam voltando ao último trecho seguro. Os saltos retos normais não mudam.

### v37
**Esteira simétrica (Avalanche)**: as esteiras do half-track agora ficam inteiramente fora da carroceria, como os pneus, então os dois lados têm a mesma largura em qualquer ângulo. Folha de referência do Avalanche atualizada.

### Referências das armas
Pasta `referencias-3d/armas/`: 11 folhas (M60, M60 dupla, Vulcan, Vulcan dupla, Hellfire, Morteiro, EMP, Minas, Óleo, Napalm, Flak), cada uma com 8 ângulos isométricos e 6 vistas retas, sem o carro.

### v36
**Mísseis Hellfire**: no teto, seis mísseis finos (corpo verde-oliva, ogiva escura, aletas e faixa de identificação) em vez dos blocos vermelhos; em voo, o míssil agora é fino, com aletas e chama de escape. **Referências 3D**: pasta `referencias-3d/` com uma folha por carro (8 ângulos isométricos + topo, frente, traseira, esquerda, direita e fundo), sem armas montadas.

### v35
**Pneus redondos e sem troca brusca**: os pneus deixaram de ser caixas e viraram cilindros (16 faces, banda de rodagem sombreada e aro). Ficam inteiramente fora da carroceria, sem trecho embutido, então a espessura é igual nos dois lados em qualquer ângulo e não há mais inversão ao girar. Vale para todos os carros com rodas, inclusive durante looping e parafuso. O carro fica um pouco mais largo ao redor dos pneus (só o desenho, a colisão não mudou).

### v34
**Pneus simétricos na rotação**: os pneus agora ficam quase inteiramente fora da carroceria. Antes, o trecho embutido no corpo aparecia por cima no lado da câmera e sumia atrás dele no lado oposto, então um lado parecia mais largo e, ao girar, os dois trocavam de repente. Agora os dois lados têm a mesma largura em qualquer ângulo.

### v33
**Pneus rentes à carroceria**: a face externa dos pneus agora fica rente ao flanco do carro (antes passava para fora, principalmente nos buggies), então a forma do conjunto carroceria + pneus se mantém em qualquer rotação.

### v32
**Relay com porta**: o campo "Servidor relay" aceita `endereco:porta` (ex.: `meuservidor.com:5000` ou o endereço de um túnel como playit.gg). Sem porta, usa a 47779. Para mudar a porta no servidor: `node relay.js 5000`. O link de convite também leva a porta.

### v31
**Convite por link** (esquema próprio): na sala online o host toca em CONVIDAR e compartilha `metalracing://entrar/CODIGO?r=servidor` por WhatsApp ou outro app. Quem tem o app instalado abre o link e entra direto na sala; o servidor relay vai no próprio link, então o amigo não precisa configurar nada. Requer `relay/relay.js` rodando em um servidor com IP público. Links de esquema próprio podem aparecer como texto simples em alguns apps; o código de 5 letras segue valendo em ENTRAR COM CÓDIGO.

### v30
**Metralhadoras** (arma frontal): M60 7,62 mm (inicial), M60 dupla, Vulcan .50 BMG e Vulcan .50 BMG dupla. Os upgrades aumentam a cadência (-7% de recarga por nível), a munição e o dano; as duplas disparam dois projéteis e têm o dobro de munição. Plasma e Railgun foram removidos (saves antigos: o que era Plasma vira M60 dupla e o Railgun vira Vulcan .50). Preços de carros, peças e armas recalculados; valores agora em R$.

**Modo orçamento (multiplayer):** o host escolhe Livre, R$ 10 mil, 50 mil, 100 mil ou ajusta de 1.000 em 1.000 (botões -1k/+1k, e -10k/+10k). Todos montam o carro com o mesmo dinheiro numa oficina própria (perfil temporário, sem mexer no seu progresso); o host recusa carros acima do orçamento.

### v29
Botão **PAUSE** no canto superior direito. No menu de pausa, **REPOSICIONAR BOTÕES** permite arrastar os botões de direção, freio/gás e armas para onde preferir (salvo no aparelho; há RESTAURAR PADRÃO).

### v28
Asfalto com granulado, brita, trincas e faixas de desgaste dos pneus; looping e parafuso em ferro; botões ◀ ▶ mais largos; todas as mensagens ficam embaixo, centralizadas; multiplayer ignora pacotes inválidos, derruba jogadores mudos (12 s) e o cliente detecta queda do host.

### Parafuso na pista de teste
A pista de teste ganhou um **parafuso**: uma fita de tela de metal, no mesmo modelo do looping, que gira duas vezes em torno do eixo da reta (raio 7 m, 28 m por volta) enquanto o carro avança 78 m. O giro começa e termina suave, e o carro sai na mesma reta e na mesma posição lateral em que entrou. Há faixas amarelas na entrada e verdes na saída, e um aviso com a velocidade mínima (cerca de 118 km/h).

### Reflexo no piso
O piso tem brilho suave e fixo na pista (sem deslizar nem cintilar), como asfalto polido; mais forte em óleo, gelo e metal.

### Texturas e curvas inclinadas
Chão, asfalto, zonas (gelo, lama, lava, ácido, metal) e muros têm textura. Nas curvas inclinadas as laterais são desenhadas antes de todas as superfícies, então nada aparece através da pista.

### Looping e curva inclinada nas pistas
As pistas de corrida agora também têm **looping** e/ou **curva inclinada** (mistura fixa por planeta/corrida, igual nos dois lados do multiplayer): algumas têm ambos, outras só um deles, outras nenhum. Os avisos escritos aparecem sempre na parte mais baixa da tela; o alerta de contramão não aparece no Globo da Morte.

### Pista de teste com looping
A **Pista de teste** tem um looping (círculo vertical de 8 m de raio e **24 m de largura, igual à da pista**) no fim da reta de largada,
com piso de tela de metal para ver o carro por dentro. O carro é levado pela fita em qualquer ponto da largura em que cruze o pé do looping
(faixas amarelas) e mantém a mesma posição lateral dentro dela. A fita é uma hélice: ao completar a volta ela termina uma largura de pista
ao lado da entrada, e o carro segue por uma **reta de saída paralela à de entrada** (faixas verdes), como se a reta continuasse sem o looping;
o resto do circuito é deslocado junto e se fecha suavemente.

É preciso entrar com energia para manter o contato no topo: v² ≥ g·(5R + ℓ'²/R) (≈ 122 km/h no planeta 1; muda com a gravidade).
Sem velocidade, o carro perde o contato, cai tombando, explode ao tocar o chão e reaparece na reta de saída. O aviso "LOOPING À FRENTE"
mostra a velocidade mínima. A câmera se afasta e enquadra o looping inteiro enquanto o carro está nele.

### Mais itens na Pista de teste e o Globo da Morte
- **Curva inclinada de 180°:** a primeira curva de 180° da pista de teste é inclinada (lado de fora 10 m mais alto). Na velocidade ideal
  (≈ 100 km/h, aparece no aviso) o carro percorre a curva sozinho, sem esterçar, mantendo a posição lateral em que entrou;
  mais rápido ele sobe para a borda externa, mais devagar desce para a interna. Esterçar muda de faixa normalmente.
- **Morro:** subida longa e levemente íngreme (≈ 8°) até 12 m de altura e descida íngreme (≈ 27°). Acima de ≈ 140 km/h o carro decola no topo
  e leva dano ao cair; abaixo disso ele acompanha o chão. A câmera acompanha a altura do carro em morros e saltos.
- **Globo da Morte** (botão ao lado de "Pista de teste"): esfera de tela de metal de 12 m de raio; o carro roda por dentro, com o teto voltado ao centro.
  A volta vertical completa exige ≈ 5·g·R (≈ 142 km/h no planeta 1). Perdendo velocidade no alto ele se solta, cai e explode ao bater na gaiola.

**Carro invisível no looping e no globo (corrigido na v19):** o desenho simplificado do carro nessas duas partes supunha 2 eixos de rodas;
os chassis com 0 eixos (hover) e 1 eixo (meia-esteira) causavam um erro silencioso que apagava o carro e o resto do cenário.
Agora o desenho aceita qualquer quantidade de eixos (hover com saias, meia-esteira com esteiras) e erros de desenho de um objeto não
derrubam mais o quadro inteiro.

**v20:** os avisos (looping, curva inclinada, morro, globo) aparecem só na Pista de teste e agora como legenda de filme, embaixo e centralizados
entre os botões. Nas curvas inclinadas o carro se deita no plano da pista (rodas sobre o piso) e a sombra fica na pista, não no nível zero.

**v21:** na curva inclinada, quem entrava na contramão era girado para o lado errado e batia no muro (a rotação automática da curva
supunha o sentido da pista); agora ela vale nos dois sentidos. No looping e na curva inclinada o carro usa o modelo completo
(armas, cabine, faróis, rodas), inclinado junto com a pista, com faces de costas para a câmera ocultas.

### Telas e resoluções (todos os botões visíveis)
O jogo lê a tela do aparelho a cada mudança (rotação, dobrar/abrir, janela dividida) e monta a interface numa **área útil**:
- resolução em pixels, densidade (dp), tamanho da janela, barras do sistema, recorte da câmera (*notch*) e uma margem de 18 dp para os cantos
  arredondados e bordas curvas (Galaxy S9);
- a interface foi projetada para **600 × 320 dp** no mínimo; se a área útil for menor (telas pequenas, zoom do sistema), tudo é reduzido na
  mesma proporção, e se for maior (tablets, 21:9) é só centralizada. O mundo da corrida continua preenchendo a tela inteira;
- os botões e o HUD são desenhados e tocados nessa área útil; textos longos diminuem ou são quebrados em linhas para nunca passar do botão;
- na corrida, os dois cantos de baixo são excluídos do gesto de voltar do Android (API 29+), para o toque nos botões não ser engolido;
- em **Configurações** há o botão **Tamanho da interface** (Automático / Menor / Maior) e uma linha "Tela:" com o que foi lido do aparelho.

Conferido em simulação (Galaxy S9 FHD+ e WQHD+, S9 com zoom grande, Pixel 5, HD 16:9, pequeno 533×320, dobrável fechado, tablet, 21:9, 4:3
e com recorte): nenhum botão fora da tela, nenhum texto sobre botão e cada toque no centro de um botão aciona aquele botão.

### Trilha sonora
Faixas fornecidas pelo autor do projeto, convertidas para OGG Vorbis 64 kbps com volume normalizado (`app/src/main/res/raw`).
- **Corridas:** Bad to the Bone, Highway Star, Paranoid, Peter Gunn, Born to Be Wild.
- **Menus:** Maximum Carnage (Intro, Streets, Supervillains, Stage) e Biker Mice from Mars (City, Island, Vs. Race).

Cada lista toca em ordem aleatória, sem repetir antes de esgotar todas; ao terminar uma faixa começa a próxima.
O botão ♪ do menu de pausa pula a faixa. Os direitos das músicas são de seus titulares.
