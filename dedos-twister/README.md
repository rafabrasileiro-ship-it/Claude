# DEDOS TWISTER 🔴🟡🔵🟢

O clássico Twister, jogado **com os dedos** na tela do celular. Versão 2.0.

## Modos
| Modo | Jogadores | Como é |
|---|---|---|
| 🤝 **Tapete** | 2 | Um tapete só: os dedos dos dois se cruzam. Um de cada vez, melhor de 1, 3 ou 5. Dá para separar em metades. |
| ⚡ **Corrida** | 2 | Cada um na sua metade, a mesma ordem ao mesmo tempo. O mais rápido marca; falta tira ponto. |
| 🎯 **Solo** | 1 | Quantas jogadas você aguenta. Recorde por dificuldade. |

## O que o jogo tem
- **Roleta animada** que sorteia dedo e cor, e **juiz com voz** em português.
- **Mão desenhada** mostrando qual dedo vai onde (destro ou canhoto).
- **Cartas surpresa:** ⚡ relâmpago, ✌️ dobradinha, 👉 rival escolhe, 🔁 troca-troca, 🕊️ no ar.
- **3 dificuldades**, de 2 a 5 dedos por jogador, cores em filas ou misturadas (com símbolos ● ★ ▲ ■).
- **Pausa justa:** ao voltar, cada um recoloca os dedos onde estavam. Se o Android interromper um toque (ligação, notificação), o jogo pausa em vez de dar falta.
- **Prendas** para quem perde, **conquistas**, recordes e **teste de toques** (quantos dedos o seu aparelho reconhece).

## Como jogar
1. Deitem o celular na mesa, um de cada lado. Cada um usa **uma mão**.
2. A roleta sorteia **um dedo e uma cor**. Apoie o dedo num círculo livre daquela cor; se ele já está no tapete, **levante só ele** e mude de lugar.
3. Os outros dedos **não saem do lugar**. Levantar ou escorregar um dedo que não devia, errar a cor ou estourar o tempo perde a rodada.

> O celular não sabe *qual* dedo você usou, só quantos toques existem e onde. Vale a honestidade, como no Twister de verdade.

## Como instalar
O APK é gerado pelo GitHub Actions (workflow **Gerar APK - Dedos Twister**):
1. Pegue `dist/dedos-twister-v*.apk` nesta branch (ou o artefato `dedos-twister-apk` na aba **Actions**).
2. No celular, abra o APK e permita "instalar apps de fontes desconhecidas".

Se aparecer "app não instalado", desinstale a versão anterior primeiro: ela foi assinada com outra chave.

### Chave de assinatura
O Android só instala uma atualização por cima quando ela vem assinada com a mesma chave. A chave fica no
segredo `DEDOS_CHAVE` do repositório (*Settings → Secrets and variables → Actions*), no formato
`senha:keystore-em-base64`, nunca nos arquivos. Guarde uma cópia em lugar seguro: o GitHub não mostra o
valor de um segredo depois de salvo. Sem o segredo, o build usa uma chave temporária e avisa.

Sem voz do juiz? Em Configurações do Android → *Texto para fala*, instale a voz em português.

## Estrutura
```
app/src/main/assets/   o jogo (HTML, CSS e JS, sem bibliotecas)
  js/rules.js          regras, sem tela (testável)
  js/game.js           partida: fases, toques, cronômetro
  js/app.js            menus, ajustes, resultados, conquistas
  js/widgets.js        mão e roleta em SVG
  js/fx.js             sons, voz, vibração, partículas
app/src/main/java/     MainActivity: tela cheia + voz do Android
tests/                 testes das regras e de ponta a ponta
```

## Testar e compilar
```
node --test tests/*.test.js     # regras (roda também no CI)
node tests/e2e.js               # jogo inteiro no Chromium, com vários toques (precisa do Playwright)
./gradlew assembleRelease       # APK (precisa do Android SDK)
```
