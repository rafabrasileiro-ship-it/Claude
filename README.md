# Jogo do Dino 🦖

Jogo simples para Android inspirado no jogo do dinossauro que aparece no navegador quando você está sem internet.

## Como jogar
- **Toque** na tela para começar e para pular (segure para pular mais alto).
- **Segure na parte de baixo** da tela para abaixar e desviar dos pássaros (no ar, isso faz o dino descer mais rápido).
- Desvie dos prédios e das bolas de fogo. A velocidade aumenta com o tempo.
- A dificuldade aumenta aos poucos: mais bolas de fogo (e em dupla), grupos maiores de prédios, intervalos menores e bolas de fogo mais rápidas.
- A cada 700 pontos o cenário alterna entre dia e noite.
- Na tela inicial (e no fim de jogo) toque nas setas ◀ ▶ para trocar de personagem: Dino, Godzilla, Predador, Alien, Cabra e Salsicha. A escolha fica salva.
- Tem som de pulo e de fim de jogo.
- O recorde fica salvo no aparelho.

## Como instalar
1. Abra a aba **Actions** do repositório no GitHub e entre na última execução de **Gerar APK**.
2. Baixe o artefato `jogo-do-dino-apk` (um .zip com o APK dentro).
3. No celular, abra o APK e permita "instalar apps de fontes desconhecidas" quando pedir.

## Compilar localmente
Com o Android SDK instalado:
```
./gradlew assembleRelease
```
O APK fica em `app/build/outputs/apk/release/`.

Código principal: `app/src/main/java/com/rafa/dino/GameView.java` (desenho com Canvas, sem imagens nem bibliotecas extras).

---

# Operação Patriota 3D 🇧🇷 (módulo `patriota`)

Beat 'em up de luta de rua (progressão lateral, visual low poly) para Android, baseado no GDD "Operação Patriota 3D".
Feito em Java nativo, com um renderizador 3D próprio (câmera em perspectiva, modelos de blocos articulados, luz e sombra) sem bibliotecas externas, então o APK é minúsculo.

- 5 missões (a 4 é dividida em 4 minifases nos estúdios), 8 fases selecionáveis, chefes com padrões próprios.
- Fase 2.5 "Apocalipse Rural": a cavalo (armadura de couro, chicote e bandeira do Brasil) contra militantes do MST numa fazenda em chamas, do dia até a noite. Especial: 5 coices girando.
- Renderizador 3D por software com prismas chanfrados, sombras projetadas, reflexo em pisos polidos, luz de contorno, texturas de piso em perspectiva e fumaça/fogo esfumados.
- Heróis: Jair Bonossauro e 3 desbloqueáveis (Patriota do Caminhão, Tiozão do Zap, Véio da Havan-a).
- Golpes: A = combo de 4 (soco, soco, chute e gancho que lança o inimigo para o alto; dá para continuar batendo no ar); B+A no ar = voadora de lado; segurar A (1 s) = onda de choque; direção+C = esquiva; C parado = pegar item/agarrar; C segurado = defesa de boxe; D = especial (meia barra de Patriotismo). Menu "Como jogar" na tela inicial.
- Esquiva perfeita (no instante do golpe) dá câmera lenta e reforça o golpe seguinte. Defender no instante do golpe **apara**: atordoa quem bateu ou devolve o projétil.
- Barra cheia = **Especial Máximo** (quase o dobro do dano e cura). Inimigos quicam na borda, há elites (★) e os chefes entram em **fúria** com menos de 42% da vida.
- Botijões de gás: chute nos inimigos e saia de perto.
- **Arena do Povo** (sobrevivência): ondas sem fim que passam por todos os cenários, chefe a cada 5, recorde salvo.
- Nota de fase (C, B, A, S) por tempo, dano, combo e aparos, guardada na lista de fases. Dificuldade Fácil/Normal/Difícil nas Opções.
- Cenários pintados por código em camadas e guardados em bitmaps (`Scene.layer`): muito detalhe com poucos desenhos por quadro.
- Fase bônus: Travessia do Lago de jet-ski, desviando (ou batendo de frente) em baleias caricatas; o especial chama patriotas de jet-ski.
- Modo dupla por Wi-Fi (recomendado, 60 atualizações/s, achamento automático da sala) ou Bluetooth: pareie os dois celulares, um cria a sala e o outro entra. Os dois heróis ficam na mesma tela, com o dobro de inimigos comuns e chefões com o dobro de vida ; no jet-ski cada um pilota o seu e o especial chama 3 patriotas (também no solo). O anfitrião roda o jogo e o convidado recebe a imagem e envia os toques.
- Missão 5: Velociraptor com a bandeira de batalha (combo de bandeirada, varredura aérea, investida com lança, rugido).
- Gráficos Leve/Normal/Alta (sombras suaves, texturas, gradientes, perspectiva e vinheta) nas Opções.
- Itens, armas temporárias, menus (splash, menu, seleção, opções, créditos), briefing, pausa, game over e vitória.
- Falas só tocam (e só aparecem) se houver gravação em `res/raw`; efeitos e música gerados por código.

APK pronto: pasta `dist/` (`operacao-patriota-vN.apk`), gerado pelo workflow **Gerar APK**.
Compilar local: `./gradlew :patriota:assembleRelease` → `patriota/build/outputs/apk/release/`.

**Vozes reais:** coloque as gravações em `patriota/src/main/res/raw/` com os nomes listados em `patriota/VOZES-LEIA-ME.txt` (ex.: `voz_mula_brasil.ogg`). Sem o arquivo, a fala não aparece nem toca.

- Moto de Jair: Harley-Davidson clássica preta com a bandeira do Brasil hasteada atrás.
- Heroína Michele Bonossauro (de branco; especial Poder da Oração: cura a dupla). Na fase final em 2 jogadores, a chefona Xanxa (de marrom e preto) entra junto com o Mula.
- Herói Flávio Bonossauro, filho de Jair, um pouco mais musculoso (mais vida e dano; especial Motociata).

- Tela cheia em qualquer aparelho (a área visível acompanha a proporção da tela, ex.: 20:9) e modo vertical (celular em pé, herói avança de baixo para cima), escolhidos no menu principal.
- Proteção contra erros: se algo inesperado acontecer numa tela, o jogo registra o erro, volta ao menu principal (mostrando o motivo no rodapé) e continua, em vez de fechar o aplicativo.

**Testes sem Android** (`tools/ui-test`): `UiTest` percorre telas e fases; `Dev` tem `mec` (verifica as mecânicas de luta), `balance` (robô joga todas as fases), `gallery` e `screens` (capturas). Com `-Dfast=true` os testes rodam sem pintar os pixels.
