# Autobol, futebol de carros

![Uma partida no Coliseu](fotos/coliseu.jpg)

Futebol jogado com carros, em 3D. Encoste na bola e ela gruda na frente do carro: leve até o gol, ou segure o botão para lançar de longe. Só que o rival pode roubar.

O nome vem do autobol, futebol com carros de verdade que [clubes cariocas jogaram nos anos 1970](https://www.gazetasp.com.br/gazeta-mais/clubes-cariocas-ja-disputaram-futebol-de-carros-nos-anos-1970/).

## Como jogar

| | Celular | Teclado | Controle |
|---|---|---|---|
| Dirigir | analógico na esquerda da tela | setas ou WASD | analógico esquerdo |
| Lançar a bola (segure para ir mais longe) | botão LANÇAR | Espaço | A |
| Dar o bote para roubar, sem a bola | o mesmo botão vira BOTE | Espaço | A |
| Turbo | botão TURBO | Shift | gatilho direito |
| Pausar e trocar a câmera | botão de pausa | P e C | Start e Y |

- **Conduzir:** a bola acompanha o carro. Meia-volta com turbo solta a bola, menos com o Besouro.
- **Roubar:** encoste a frente do carro na bola do rival, ou dê o bote. Ele faz o mesmo com você.
- **Turbo:** os raios no chão enchem o tanque.
- **Em dupla ou trio:** quando a bola está com um companheiro, o botão vira PEDIR e ele passa para você.
- **Empate:** vale o gol de ouro, quem marcar primeiro ganha.

## Os seis carros

Todos têm a mesma soma de pontos. O que muda é onde cada um é o melhor.

| Carro | Especialidade | Na prática |
|---|---|---|
| **Flecha** | mais rápido | ninguém alcança na reta, mas perde nas trombadas |
| **Canhão** | lança mais longe | faz gol do meio-campo, mas o turbo é curto |
| **Besouro** | bola colada | faz curva fechada sem perder a bola, mas o chute é fraco |
| **Gatuno** | rouba a bola | o ímã da frente puxa a bola do rival de mais longe e mais rápido, mas o chute é fraco |
| **Brutus** | mais forte | difícil de desarmar e derruba quem fica no caminho, mas é o mais lento |
| **Foguete** | turbo gigante | a turbina dura mais e recarrega em metade do tempo, mas perde nas trombadas |

## Os cinco estádios

| | |
|---|---|
| ![Coliseu](fotos/coliseu.jpg) **Coliseu, Roma.** Areia fofa: a bola freia antes. | ![Maracanã](fotos/maracana.jpg) **Maracanã, Rio de Janeiro.** Gramado perfeito, tudo na medida. |
| ![Arena Neon](fotos/toquio.jpg) **Arena Neon, Tóquio.** Piso liso: a bola corre mais. | ![Arena Gelada](fotos/antartida.jpg) **Arena Gelada, Antártida.** Gelo: o carro derrapa e a bola não para. |
| ![Base Lunar](fotos/lua.jpg) **Base Lunar, Lua.** Gravidade baixa: a bola flutua. | |

## Modos

- **Partida rápida:** 1 x 1, 2 x 2 ou 3 x 3, de 1, 2 ou 4 minutos, contra rivais no Fácil, Normal ou Difícil.
- **Copa dos Cinco Estádios:** cinco jogos, um em cada estádio, com rivais cada vez melhores. A final é no Coliseu. O progresso fica salvo no aparelho.

## Como instalar no Android

1. Na pasta [`dist/`](../dist) do repositório, baixe o `autobol-v….apk` pelo celular.
2. Abra o arquivo e permita "instalar apps de fontes desconhecidas" quando o Android pedir.

Versões novas instalam por cima da antiga, sem perder a copa. O jogo não usa internet.

## Por dentro

- O jogo é uma página web (`src/main/assets`), em JavaScript puro com [Three.js](https://threejs.org). O aplicativo Android só abre essa página em tela cheia.
- `js/sim.js` e `js/ia.js` são a física, as regras e os adversários. Não dependem de tela, então rodam também no Node.
- Carros, goleiros e estádios são modelados por programa no Blender, e os sons são gravações reais. Tudo isso é gerado pelos arquivos de `arte/`.

Para abrir no computador, sirva a pasta e entre em `http://localhost:8000`:

```
python3 -m http.server 8000 -d autobol/src/main/assets
```

Para compilar o aplicativo, com o Android SDK instalado:

```
./gradlew :autobol:assembleRelease
```

Para conferir as regras e o equilíbrio, com o Node 22:

```
node autobol/testes/regras.mjs            # regras: gol, roubo, lançamento, gol de ouro...
node autobol/testes/equilibrio.mjs        # computador contra computador: ritmo e força de cada carro
node autobol/testes/pessoa.mjs            # um jogador simulado contra cada dificuldade
```

De onde vêm sons, texturas e fontes: [CREDITOS.md](CREDITOS.md).
