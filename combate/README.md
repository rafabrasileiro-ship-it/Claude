# Combate 2.0

Jogo de estratégia para celular: contra a máquina ou em dois celulares na mesma rede Wi-Fi. Arte, sons e música são originais e gerados por código.

## Jogar
**App Android:** instale o APK (`combate/download/Combate.apk`).
- **Contra a máquina:** quatro níveis, sem internet. A partida é salva sozinha.
- **Dois celulares:** um toca em **Criar partida**; no outro, a partida aparece na lista de **Dois celulares**. Quem não tem o app aponta a câmera para o QR code e joga pelo navegador.

**Sem o app (computador na mesma rede):** `cd combate && node server.js` (Node 16+, sem dependências) e abra o endereço mostrado. `PORT=8080` troca a porta.

Se não conectar: confira se os dois estão no mesmo Wi-Fi e se a rede não é de convidados (elas costumam isolar os aparelhos). A busca automática usa a porta UDP 3001.

## Recursos
- Tabuleiro 3D (WebGL) que se ajusta à tela em pé ou deitado; **Ampliar** aumenta as peças e a barra à esquerda rola o tabuleiro. Há uma visão 2D em Ajustes, usada também em aparelhos sem WebGL 2.
- Formações prontas, formações salvas, arrastar para trocar peças.
- Segurar o dedo numa peça inimiga marca uma suspeita; ponto dourado em quem já andou; olho vermelho nas suas peças reveladas.
- Dica e desfazer (3 por partida, contra a máquina), lista de combates, replay completo, placar, reações e revanche.

## Regras
Tabuleiro 10×10 com 2 lagos, 40 peças por lado. O maior número vence; iguais saem os dois. O Soldado (2) corre em linha reta, o Cabo (3) desarma bombas, o Espião (1) vence o Marechal se atacar. Vence quem captura a bandeira ou deixa o outro sem movimentos. Não vale repetir o vai e vem da mesma peça mais de 3 vezes; 200 jogadas seguidas sem combate dão empate. O servidor valida tudo e nunca envia patentes ocultas.

## Código
| Arquivo | Papel |
|---|---|
| `public/js/rules.js` | regras e formações (navegador e Node) |
| `public/js/ai.js` | máquina |
| `public/js/view3d.js`, `view2d.js` | tabuleiros |
| `public/js/art.js`, `audio.js` | arte e som |
| `public/js/app.js` | telas e fluxo |
| `server.js` | servidor Node |
| `../combate-android/.../GameServer.java` | o mesmo servidor, dentro do app |

Testes: `node --test tests/rules.test.js`; `node tests/ai-bench.js 20 3 2` (força da máquina); `node tests/servers-diff.js <url Node> <url Java>` (compara os dois servidores lance a lance).
