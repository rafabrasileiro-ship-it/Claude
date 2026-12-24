# Vivacril Teste de Cor

Aponte a câmera para uma parede e veja, **ao vivo**, como uma tinta ou textura da Vivacril vai ficar: só a parede (ou o
piso, ou o teto — você escolhe) é pintada, com sombras e textura preservadas, comparação Antes/Depois, captura dupla do
mesmo quadro, luz natural pelo sol (data + hora + localização + giroscópio) e orçamento direto pelo WhatsApp
(16) 99301-8137 ou por e-mail.

**Novidades da v3.0:** a foto é relida em **alta definição** (bordas mais fiéis); **uma cor para cada superfície** (parede, teto e
piso); **Comparar** até 4 cores na mesma foto; **Meus testes** guardados no aparelho para reabrir depois; **zoom** com dois
dedos; texturas com relevo que **ficam presas à parede** quando a câmera anda; objetos pretos (TV, luminária) deixam de receber
tinta; tela inicial nova. Detalhes em "[Novidades da v3.0](#novidades-da-v30-em-detalhe)".

**Novidades da v2.3 (escolher a cor ficou mais rápido):** as cores que você usou ficam em **Recentes**; a **★** guarda as
**Favoritas** (no aparelho, de qualquer linha); **Todas as cores** mostra as 118 cores do catálogo por tom, com busca por nome
ou linha; o **conta-gotas** responde "qual cor Vivacril se parece com esta?" para qualquer ponto da imagem (3 opções, um toque
aplica); o app dá **dicas na hora certa** (pouca luz, câmera tremendo, nenhuma parede à vista); e o **orçamento** sai com a
superfície, uma linha "Área aproximada: ____ m²" e o link do produto no site (há também "Ver produto no site"). Trocar de linha
agora **mantém a cor**, se a nova linha a tiver. Detalhes em
"[Escolher a cor](#escolher-a-cor-recentes-favoritas-todas-as-cores-e-conta-gotas)".

**Novidades da v2.2:** o app continua **abrindo em tela dividida** (à esquerda a parede original, à direita pintada) e agora
tem o botão **Tela cheia** (as barras somem e a imagem ocupa a tela toda) e uma **divisória que dá para empurrar** para a
direita ou para a esquerda, até as bordas. O botão de modo (que ficou fora da tela no v2.1) voltou para um lugar visível.
Detalhes em "[Tela dividida, tela cheia e divisória](#tela-dividida-tela-cheia-e-divisória)".

**Novidades da v2.1:** segmentação mais rápida; **móveis, espelhos, quadros, portas, janelas, cortinas e pessoas não
recebem tinta**; escolha de **Parede / Teto / Piso**; botão **Excluir objeto** (toque ou arraste); e a tinta **acompanha a
parede mesmo com a mão tremendo** (rastreio de movimento + compensação do atraso do modelo). Números na seção
"[Só parede, piso ou teto e mão trêmula](#só-parede-piso-ou-teto-e-mão-trêmula)".

## Plataformas

> **Um APK só instala em Android.** O iPhone usa outro formato (IPA), que só se compila num Mac (Xcode) e exige
> assinatura da Apple. Por isso o app tem **um núcleo web único** (`web/`) empacotado de três formas:

| Versão | Pasta | Como obter | Estado |
|---|---|---|---|
| **Android (APK)** | `android/` (Capacitor) | `dist/vivacril-teste-de-cor-v3.0.apk` | compilado e inspecionado aqui |
| **iPhone (IPA)** | `ios/` (Capacitor + Xcode) | `dist/vivacril-teste-de-cor-3.0-sem-assinatura.ipa` (compilado pela CI "Vivacril Teste de Cor (iOS)") | compilado (Xcode 26.6) e **executado no Simulador do iOS**: autoteste OK (`dist/ios-simulador-autoteste-3.0.jpg`) |
| **PWA (iPhone/Android, sem loja)** | `web/` | hospedar `dist-web/` em HTTPS e "Adicionar à Tela de Início" | testado no Chromium |
| Android nativo (Kotlin) | `nativo-android/` | `dist/vivacril-teste-de-cor-v1.2.apk` | versão anterior, **não alterada** (ver abaixo) |

As versões anteriores (2.0 a 2.3: `...-v2.X.apk` e `...-2.X-sem-assinatura.ipa`) continuam na pasta `dist/`.

### Como instalar no iPhone (escolha uma)
1. **PWA (mais simples, sem Mac nem conta Apple):** publique a pasta `dist-web/` (gerada por `npm run build`) em qualquer
   hospedagem HTTPS; no iPhone abra no **Safari** → Compartilhar → **Adicionar à Tela de Início**. A câmera, a localização
   e os sensores pedem permissão na primeira vez. Salvar na galeria abre a folha de compartilhar ("Salvar Imagem").
2. **IPA sem assinatura (sideload):** use `dist/vivacril-teste-de-cor-3.0-sem-assinatura.ipa` (ou o artefato da CI) e instale com
   AltStore ou Sideloadly (assinam com o seu Apple ID; conta gratuita vale 7 dias). No iOS 16+ ative antes o **Modo de
   Desenvolvedor** (Ajustes → Privacidade e Segurança) e, depois de instalar, confie no seu perfil em Ajustes → Geral →
   Gerenciamento de VPN e Dispositivo.
3. **Xcode (com um Mac):** `npm ci && npm run build && npx cap sync ios && cd ios/App && pod install`, abra
   `ios/App/App.xcworkspace`, escolha o seu *Team* em Signing & Capabilities e rode no iPhone. Para a App Store/TestFlight
   é preciso o Apple Developer Program (US$ 99/ano).

## Novidades da v3.0 em detalhe
- **Foto em alta definição:** ao tirar ou abrir uma foto, a pintura aparece na hora com a máscara rápida e, em seguida ("Ajustando
  as bordas…"), o modelo lê a foto 6 vezes (inteira, espelhada e 4 recortes) e um filtro guiado ajusta a borda numa máscara de
  512x512 (`core/still.js`, no Worker). Retoques feitos enquanto isso são mantidos. A máscara **ao vivo não mudou**.
- **Uma cor por superfície:** com mais de uma superfície marcada aparecem abas (Parede | Teto | Piso); a cor escolhida vale para a
  aba acesa. O orçamento lista a cor de cada uma.
- **Comparar:** 4 cores na mesma foto (a atual, as suas favoritas/recentes e vizinhas de tom). "Trocar" muda uma delas, tocar na
  imagem fica com a cor, e a montagem com os nomes pode ser salva ou enviada.
- **Meus testes:** a foto, a máscara, os retoques e as cores ficam no aparelho (IndexedDB, os 24 mais recentes) e reabrem pela tela
  inicial ou por **Fotos**. Nada sai do aparelho; limpar os dados do app (ou do site, no PWA) apaga os testes.
- **Zoom** com dois dedos (até 6x) na revisão, para retocar cantos com o pincel. **Salvar** reúne antes e depois, só a pintada,
  enviar para outro app e e-mail.
- **Realismo:** a textura acompanha a cena em vez de ficar colada na tela, o relevo recebe luz, e a variação quente/fria da luz do
  cômodo é preservada. O que é muito mais escuro que a superfície (menos de ~6% da luz média dela) não recebe tinta: em 141
  interiores do ADE20K a regra tira cerca de 6% da tinta errada e custa menos de 2% da parede certa.

Máscara da foto contra anotação humana, 141 interiores do ADE20K (1 em cada 4 dos 561), sem contar a regra dos objetos escuros:

| | v2.3 (com o ajuste de borda da GPU) | v3.0 |
|---|---|---|
| IoU da parede | 69,2% | **69,8%** |
| Precisão (do que foi pintado, quanto é parede) | 82,6% | **84,5%** |
| Cobertura (da parede, quanto foi pintado) | **81,0%** | 80,1% |
| Objetos pintados por engano | 4,3% | **4,0%** |
| Qualidade da borda | 74,8% | **76,4%** |

É uma melhora modesta e medida: o modelo é o mesmo, e em fotos difíceis ainda sobra tinta em cortinas ou móveis (use o pincel).
As 6 leituras mais o ajuste levaram 2,7 s no Simulador do iOS da CI e 0,7 s no Chromium daqui; num celular real não foi medido.

## Tela dividida, tela cheia e divisória
- **Abre dividido, como antes:** a câmera aparece cortada ao meio — à esquerda a parede **original**, à direita **pintada** —
  com uma linha branca e uma alça (◀ ▶) no centro. O app sempre abre assim (a posição da divisória não é guardada entre aberturas).
- **Empurre a divisória:** arraste a alça (ou a linha: a faixa de toque tem 80 px de largura, para dedos trêmulos) para a direita
  ou a esquerda. Ela **não pula** para debaixo do dedo, vai **até as bordas** (perto da borda ela gruda: tudo pintado ou tudo
  original; a alça fica sempre inteira na tela e a seta que não tem mais para onde ir apaga) e **gruda no meio** (50/50) para
  voltar ao padrão sem pontaria. No computador, as setas ← → também empurram (Shift = passo grande).
- **Tela cheia:** o botão **Tela cheia** (canto de baixo à direita, do lado do obturador; na revisão da foto fica na barra de
  cima) esconde as barras e a imagem ocupa a tela toda — a divisória continua de ponta a ponta e o obturador também. **Sair** (no
  mesmo canto), a tecla Esc ou o botão Voltar do Android saem. No app (Android/iPhone) a barra de status do sistema também é
  escondida; no PWA o navegador entra em tela cheia (o Safari do iPhone não oferece isso para páginas: lá só as barras do app
  somem). Na paisagem, onde as barras cobrem quase tudo, é a diferença entre ver ~27% e 100% da altura da imagem (390 px de altura: 60 de barra em cima, 224 embaixo).
- **Dividida / Só pintada / Lado a lado:** o botão ao lado de "Excluir objeto" troca o modo. Em "Só pintada" não há divisória:
  segure o dedo na imagem para ver o original. (O modo que se chamava "Tela cheia" na v2.0/v2.1 virou "Só pintada"; "Tela
  cheia" agora é o botão acima e vale em qualquer modo.)
- Depois de tirar uma foto e voltar da revisão, a divisória volta para onde estava na câmera; a revisão sempre abre dividida no meio.

## Escolher a cor: recentes, favoritas, todas as cores e conta-gotas
- **Barra da cor:** o nome da cor (com LRV e linha) e três botões de 48 px: **★** (guardar/tirar das favoritas), **conta-gotas** e
  **Todas as cores** (grade). Abaixo, a faixa de bolinhas e a faixa de linhas, que ganha **Recentes** e **★ Favoritas** quando
  há o que mostrar. A interface continua neutra (cor de marca só nos botões primários).
- **Trocar de linha mantém a cor:** se a linha nova tem a cor que você via (ex.: Café no Látex Fosco → Grafiato), ela continua
  escolhida; se não tem, vai para a primeira cor da linha. (Na v2.2 a troca sempre voltava à primeira cor.)
- **Recentes:** a cor entra na lista depois de ficar **2,5 s** escolhida (passar o dedo pela faixa não enche a lista) ou ao tirar
  a foto; guarda as últimas 12, de qualquer linha. **Favoritas:** até 60. As duas listas misturam linhas e ficam **no aparelho**
  (`localStorage`); se o armazenamento estiver bloqueado, valem até fechar o app. Nada é enviado a lugar nenhum.
- **Todas as cores:** as 118 cores únicas do catálogo (as 226 entradas repetem a mesma cor em até 5 linhas), em 8 grupos —
  brancos, cinzas, pretos e grafites, beges e marrons, vermelhos e terracotas, amarelos e dourados, verdes, azuis e violetas —
  da mais clara para a mais escura, com **busca sem acento** por nome, linha ou grupo. Tocar numa cor aplica: vai para a linha
  em que você está se ela tiver a cor, senão para a primeira linha que tiver. **Ver produto no site** abre a página da linha
  atual. Os grupos saem da cor medida (Oklab: claridade, croma e matiz), com limiares ajustados nas 118 cores — as que ficam
  na divisa entre dois grupos (um rosado entre "beges" e "vermelhos", por exemplo) podem não cair onde você esperaria.
- **Conta-gotas:** toque no botão e depois num ponto da imagem (ao vivo ou na foto). O app faz a média de uma janelinha em
  luz linear (~4% do menor lado da imagem), desconta a calibração da luz se ela foi feita e mostra as **3 cores Vivacril mais
  próximas** (distância em Oklab, sem repetir o mesmo tom de outra linha) como **"Muito parecida"**, **"Parecida"** ou **"Só
  aproximada"** — nunca "igual": a câmera vê a cor sob a luz do cômodo, e o próprio app avisa que é uma aproximação
  (sem calibração, sugere "Calibrar luz"; com ela, "confira com a amostra física"). Um toque numa das três aplica a cor. Com o
  conta-gotas ligado, o toque na imagem só lê a cor (não escolhe a parede nem exclui objeto); tocar de novo no botão, em
  "Excluir objeto" ou no Voltar do Android cancela.
- **Dicas na hora certa:** no máximo uma por vez, com **15 s** no mínimo entre uma e outra (contando o aviso de abertura da câmera),
  sem cobrir outro aviso nem aparecer por cima de um diálogo. Cada uma espera o problema **durar** alguns segundos: *pouca luz* (parede e
  quadro escuros: "acenda a luz do cômodo"), *luz demais* (imagem estourada), *câmera tremendo* ("segure firme um instante") e
  *nenhuma parede à vista* ("aponte para uma parede", citando só as superfícies marcadas em "Pintar"). Duas dicas de descoberta
  (a grade e o conta-gotas) aparecem **uma única vez na vida do app**, depois de várias escolhas de cor sem usá-los.
- **Orçamento:** a mensagem (WhatsApp, e-mail e "Enviar…") traz a cor e a linha, a(s) **superfície(s)** marcada(s), uma linha
  **"Área aproximada: ____ m²"** para a pessoa preencher e o **link do produto** no site. A mensagem não leva código de cor nem
  LRV. O app não calcula a área: só deixa o campo para o vendedor.

## Como funciona (1 quadro = tela + máscara + captura, numa passada de GPU)
```
getUserMedia (câmera traseira) ──► <video> ──► WallRenderer (WebGL2: Oklab + LRV + sombra/textura + acabamento)
        │         │                                  ▲ máscara 128x128 (R8), refeita a CADA quadro da câmera
        │         └─ cinza 128x96 (GPU) ─► MotionTracker (~1 ms) ─► MotionLog (pose acumulada de cada quadro)
        └─ sem parar: miniatura 512x512 ► Worker clássico ► LiteRT.js (WASM + XNNPACK) ► logits 32x32x32
              ► Observer (soma só as superfícies marcadas e VETA os objetos) ► MaskPipeline (leva ao quadro certo, funde no tempo)
captureDual(): um único passo na GPU renderiza ORIGINAL e PINTADA do MESMO quadro/máscara (zero drift)
```
- **Catálogo, texturas e o vertex shader do app nativo** vivem em `shared/` (desde a v3.0 o fragment shader do web é próprio: `web/src/gl/paint.frag.glsl`) (o Kotlin e o web leem os mesmos arquivos). O web
  usa o **mesmo modelo** (DeepLabV3+ MobileNetEdgeTPUv2-XS, ADE20K, 32 classes) com o grafo cortado nos logits
  (`wall_segmenter_ade20k_logits_int8.tflite`); o app nativo Kotlin segue com o arquivo original.
- **Luz natural:** posição do sol (NOAA) + declinação magnética (World Magnetic Model 2025) + rumo da câmera pelos sensores
  (`deviceorientationabsolute` no Android, `webkitCompassHeading` no iOS) + giroscópio (`devicemotion`).
- **Plataforma:** `src/storage/saver.js` escolhe o caminho certo — Android: plugin próprio `VivacrilGallery` (MediaStore +
  WhatsApp direto na conversa); iOS: `@capacitor-community/media` (Fotos) + Share; web: Web Share ou download.

## Só parede, piso ou teto e mão trêmula

**Como o app decide o que pintar** (`web/src/core/surfaces.js`): o modelo dá, para cada célula 32x32, a probabilidade das 32
classes. O app soma a probabilidade das superfícies marcadas em "Pintar: …" (parede, piso, teto), exige confiança (≥ 50–80%)
e **multiplica por "não é objeto"**: se qualquer classe protegida (espelho, quadro, janela, porta, cortina, armário,
estante, sofá, mesa, cadeira, poltrona, pessoa, planta, cama, tapete) passa de 15–40% naquela célula, a tinta some ali. A
grade 32x32 é suavizada por interpolação bilinear. Se algum objeto ainda ficar pintado, **Excluir objeto**: toque nele (o
app acompanha a região de cor parecida; se ela vazar, usa um disco) ou arraste o dedo por cima; "Limpar exclusões" desfaz.
As exclusões acompanham a cena enquanto a câmera se mexe.

**Como ela segue a parede com a mão tremendo** (`motion.js`, `transform.js`, `mask.js`, `live.js`):
1. A cada quadro da câmera, um rastreador global (similaridade — translação, rotação e escala — por Gauss–Newton em 3 níveis
   de pirâmide, ganho/viés de exposição, ponderação robusta contra objetos que se mexem) mede o quanto a imagem andou
   (~1 ms por quadro; erro < 0,6 px acumulado em 2 s de tremor simulado nos testes).
2. A segmentação demora (~0,1 s). Quando o resultado chega, ele é levado do quadro em que foi calculado ao quadro de hoje
   pela pose acumulada — **a máscara é refeita a cada quadro**, então ela anda junto com a imagem em vez de ficar parada
   na tela até a próxima segmentação.
3. As segmentações são fundidas no tempo de forma **assimétrica**: uma célula some rápido (um único "não é parede" tira a
   tinta) e só aparece depois de ser confirmada por mais de uma segmentação. Prefere deixar um pedaço de parede sem tinta a
   pintar um objeto. Áreas que acabaram de entrar no quadro ficam sem tinta até serem vistas.
4. Se o rastreio se perde (mudança brusca de cena, câmera tapada) ou a imagem não tem textura para rastrear (parede branca
   lisa, com a mão mexendo), o app tira 1–2 px (da máscara de 128x128) da borda da tinta por segurança; se se perdeu, volta a
   usar só a última segmentação.

### Resultados medidos

(Medidos na v2.1. A v2.2 e a v2.3 só mexeram na interface — tela cheia, divisória, botões, seleção de cor, dicas —; a
segmentação, o rastreio e a fusão no tempo são os mesmos arquivos da v2.1, então estes números continuam valendo. O
`shake.cjs` da v2.3 reproduz o comportamento: na cena do autoteste, IoU 0,648 / 0,589 com o rastreio real contra 0,401 / 0,232 sem ele.)

**Estático — 561 fotos internas do ADE20K (anotação humana), com o mesmo modelo e o mesmo código do app:**

| | v2.0 (classe mais provável) | v2.1 |
|---|---|---|
| **Parede** — precisão (do que foi pintado, quanto era parede) | 75,3% | **83,1%** |
| Parede — cobertura (da parede real, quanto foi pintado) | 89,7% | 79,1% |
| Parede — vazamento (% dos pixels de *outras* coisas pintados) | 13,6% | **7,4%** |
| Parede — móveis, espelhos, quadros etc. pintados | 11,2% | **5,1%** |
| **Parede + Piso + Teto** — precisão | 80,9% | **86,9%** |
| Parede + Piso + Teto — vazamento / objetos pintados | 23,1% / 16,0% | **13,5% / 7,9%** |
| Só Piso — precisão / vazamento | 79,5% / 3,2% | **88,6% / 1,4%** |
| Só Teto — precisão / vazamento | 86,6% / 1,1% | **88,8% / 0,9%** |

O preço é a cobertura: o app passa a deixar sem tinta alguns pedaços de parede para não pintar móveis. O restante do
erro é do próprio modelo (confunde parede com porta ou cama em ambientes cheios): nenhuma regra simples sobre as
probabilidades melhorou isso (testei classificadores treinados e cores/bordas da imagem: ganho ≤ 2 pontos), por isso o
botão **Excluir objeto** e o pincel da revisão existem.

Por tipo de objeto (só Parede marcada; % dos pixels do objeto que receberam tinta, v2.0 → v2.1): espelho 25,0 → 12,7 ·
quadro 15,7 → 6,0 · armário 14,2 → 7,4 · janela 12,5 → 4,6 · cortina 11,7 → 5,4 · porta 35,4 → 19,9 · estante 32,3 → 14,7 ·
mesa 6,6 → 1,8 · cadeira 6,5 → 1,5 · cama 3,2 → 1,2 · sofá 3,0 → 0,9 · pessoa 3,8 → 0,5. Cai pela metade ou mais, mas
**não zera**: portas (muitas vezes da cor da parede), estantes e espelhos ainda recebem tinta em parte — para isso existe o
**Excluir objeto**.

**Mão trêmula — o app inteiro rodando no Chromium (GPU por software, modelo real) com uma câmera sintética que treme
(6–11 Hz + deriva), 30 quadros/s e 6 quadros (200 ms) de atraso na segmentação. IoU contra a anotação humana, média de 6 cenas do ADE20K:**

| Tremor | Câmera parada | Sem rastreio (máscara fixa na tela, como na v2.0) | **v2.1** | Rastreio perfeito (teto) |
|---|---|---|---|---|
| normal (até ±33 px, ±0,65°) | 0,704 | 0,577 | **0,691** | 0,698 |
| forte (2x: até ±65 px, ±1,3°) | 0,704 | 0,452 | **0,671** | 0,675 |

Vazamento (% dos pixels que não são parede e receberam tinta): parado 8,0%; sem rastreio 11,8% (normal) e 17,2% (forte);
**v2.1: 6,7% e 7,4%**. Ou seja, com o rastreio a tremedeira custa ~0,01–0,03 de IoU (sem ele, 0,13–0,25) e o rastreio real
fica a ≤ 0,01 do rastreio perfeito (o que sobra é variação do próprio modelo ao ver o quadro deslocado).

**Velocidade (Chromium sem GPU deste ambiente, WASM de 1 thread):** modelo isolado **105 → 70 ms** (mediana); app completo
113 → 88 ms por segmentação, **6,6 → 8,1 segmentações por segundo**; no TFLite nativo (Python/XNNPACK, 1 thread) 51,6 → 26,5 ms.
Do toque em "Começar" até a primeira máscara: ~0,42 s nas duas versões (domina a abertura da câmera). Em celulares reais
os tempos serão outros (não medidos).

## Estrutura
```
web/            núcleo (index.html, src/, public/ PWA, tests/, e2e/)
  src/core/     cor, calibração, geometria, mask.js (fusão no tempo), surfaces.js (parede/piso/teto + objetos),
                motion.js + transform.js (rastreio), live.js (junta tudo), regions.js (Excluir objeto),
                divider.js (divisória Antes | Depois: alça, pega sem pulo, ímãs nas bordas e no meio),
                palette.js (118 cores únicas, grupos de tom em Oklab, busca), dropper.js (conta-gotas: leitura + cor mais
                próxima), prefs.js (recentes e favoritas), tips.js (dicas na hora certa)
  src/ui/       HUD, revisão, gestos, seletor de cor (selector.js) e folhas "Todas as cores"/"Cor mais parecida" (colorSheet.js)
shared/         assets comuns: modelos .tflite, catálogo, texturas, shaders (res/raw), arquivos do autoteste
android/        projeto Android do Capacitor (+ plugin Java GalleryPlugin)
ios/            projeto Xcode do Capacitor (Podfile, Info.plist em português)
nativo-android/ app Android nativo em Kotlin (v1.2) — mantido, não alterado
tools/          gerar catálogo/texturas/ícones/WMM, plugin do Vite, script do autoteste iOS
dist/           APKs/IPA/ícone entregues
```

## Compilar
```bash
npm ci
npm test                      # 136 testes unitários (cor, máscara/fusão, rastreio, superfícies, regiões, sol, EXIF, paleta, conta-gotas, favoritas, dicas...)
npm run build                 # -> dist-web/ (PWA + fonte do Capacitor)
# Android
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 ANDROID_HOME=/root/android-sdk
npx cap sync android && (cd android && ./gradlew assembleDebug)   # app/build/outputs/apk/debug/app-debug.apk
# iOS (só num Mac)
npx cap sync ios && (cd ios/App && pod install)
# versão com autoteste embutido (CI do iOS, e depuração)
VITE_SELFTEST=1 npm run build
```
Testes que usam o navegador (Playwright global): `npm run build && npm run preview &` e então
`NODE_PATH=$(npm root -g) node web/e2e/e2e.cjs` (70 verificações com câmera falsa, incluindo Parede/Teto/Piso, Excluir
objeto, Tela cheia, a divisória, favoritas/recentes, "Todas as cores", conta-gotas e dicas), `web/e2e/native-sim.cjs` (17 verificações do caminho nativo, simulando a ponte do Capacitor no Android e no iOS) e
`web/e2e/shake.cjs` (mão tremendo: 13 verificações; com `SCENES=cenas.json` mede várias fotos com anotação humana).

## Como foi verificado (e o que NÃO foi)
**Verificado (v3.0):** 152 testes unitários; 18 verificações das novidades (`web/e2e/v3.cjs`: alta definição mantendo o retoque, cor por
superfície medida nos pixels, comparar, pinça com toque simulado, pincel com zoom, guardar/reabrir após recarregar a página); 70
verificações ponta a ponta no Chromium (câmera falsa com foto de quarto: iniciar,
máscara em tempo real, modos, toque na parede, **escolha de superfícies, Excluir objeto (toque e arrasto)**, calibração,
luz natural com GPS/sensores simulados, captura dupla sem deriva, pincel, salvar com EXIF conferido no PIL, WhatsApp com o
texto novo, foto da galeria, perda de contexto WebGL, PWA, **estrela e `localStorage`, Recentes/Favoritas, "Todas as cores"
(118 cores em 8 grupos, busca e filtro), conta-gotas ao vivo e numa foto de cor lisa, dicas com sinais forçados, botões
visíveis e ≥ 48 px em tela de 360 px**); 13 verificações de mão trêmula (câmera sintética, GPU, modelo e rastreador
reais; a leitura em cinza da GPU confere com a redução em CPU); 17 verificações do caminho nativo com a ponte do Capacitor
simulada; o modelo no navegador dá **probabilidades idênticas às do Python** (1024 células, 0 diferenças); APK
inspecionado (permissões, assinatura, conteúdo idêntico ao build testado); iOS: o app foi compilado com o Xcode 26.6 e
**executado no Simulador do iOS (iPhone simulado de 402×874 pt, iOS 26.5, WebKit/WKWebView reais)** pela CI, com o autoteste embutido confirmando:
`capacitor://localhost` é contexto seguro, `getUserMedia`/geolocalização/permissão de movimento existem, WASM SIMD,
**WebGL 2 ("Apple GPU")**, o **Worker funciona** no esquema `capacitor://`, o modelo dá **probabilidades idênticas às do
Python** (1024 células, 0 diferenças) e a pintura funciona (veja `dist/ios-simulador-autoteste-2.3.jpg`: o app da v2.3
aberto em tela dividida, com a barra de cor — nome, ★, conta-gotas e grade — e "Tela cheia" ao lado do obturador; o Simulador
só abre o app e roda o autoteste, ninguém toca na tela, então os botões novos foram vistos, não tocados, no iOS). Na CI da
v2.3 a etapa "pintura" do autoteste levou 1,3 s no Simulador (36 s na CI da v2.2, 1,3 s na da v2.1 e 0,6 s no Chromium local)
com o mesmo resultado (Δ da parede 35,6, fora dela 0,52); a demora da v2.2 não se repetiu e a causa dela não foi investigada
(a VM da CI tinha demorado 4,8 s só para iniciar o processo de GPU). A CI também rodou `npm test` (nos jobs do iOS e do
PWA) e passou. O IPA em `dist/` tem o mesmo conteúdo web do build testado (conferido arquivo a arquivo, mais os dois stubs
vazios do Capacitor).

Na CI da v3.0 o autoteste passou no Simulador com a leitura em alta definição incluída (2,7 s; parede 15,1% → 16,3% da imagem;
inferência mediana 270 ms); as telas novas só foram usadas no Chromium, não no iOS.

**Não verificado (precisa de aparelho real):** o **tempo das 6 leituras da foto num celular** e a **fidelidade das cores e do relevo
contra a parede de verdade**; a **precisão do conta-gotas com câmera e luz reais** (os testes usam fotos e cores
exatas; o resultado é sempre "mais parecida", nunca "igual"); os **limiares das dicas** (pouca luz, luz demais, tremor, sem
parede) — foram medidos só com imagens e sinais sintéticos e podem pedir ajuste em aparelhos reais; **"Ver produto no site" abrindo
o navegador no Android/iPhone** (o teste confere o endereço passado a `window.open`; o Capacitor encaminha endereços externos para
o navegador, o que não foi visto em aparelho); câmera, GPS e sensores reais; **tremor real de mão** (os testes usam uma
câmera sintética que treme sobre fotos paradas: não há desfoque de movimento, obturador rolante nem autoexposição);
FPS e consumo de bateria; salvar na galeria e abrir o WhatsApp no Android/iPhone; o prompt de permissão de movimento do
iOS; **a tela cheia escondendo a barra de status no Android/iPhone reais** (a chamada `StatusBar.hide/show` é conferida na
ponte simulada, não na tela) e **o arrasto da divisória com o dedo** (os testes usam o ponteiro do mouse); o comportamento
do WebView em versões antigas do sistema. O Simulador do iOS não tem câmera nem sensores. Os números de precisão vêm de fotos
do ADE20K, não de paredes reais pintadas por clientes.

## Desempenho esperado e limites
- O modelo roda em **WASM de 1 thread** (WebView/WKWebView não têm threads sem isolamento cross-origin): ~70 ms por
  segmentação em CPU de servidor com a variante "normal"; a variante `compat`, usada pelo Safari/iOS por não ter
  relaxed-SIMD, é mais lenta: **340–400 ms (mediana; v2.1: 350 ms, v2.2: 399 ms, v2.3: 339 ms; mínimo 278–329 ms) no Simulador do iOS** da
  CI, contra 500–650 ms da v2.0 na mesma CI (VM de Mac na nuvem, com variação de uma execução para outra; num iPhone real
  tende a ser menor, mas não foi medido). A imagem e a **máscara são refeitas a cada quadro da câmera**; só a *segmentação* nova chega
  umas 8 vezes por segundo, e o rastreio mantém a máscara colada na parede entre elas. Em aparelhos lentos o app reduz
  sozinho o custo (sem refino de borda e depois menos pixels de rastreio e de tela).
- Requisitos mínimos: Android 10+ com WebView atual (Chrome 91+ para WASM SIMD); iOS 16.4+ (WASM SIMD, Wake Lock).
- **O modelo tem limites:** em ambientes cheios (quarto com beliche, cozinha com armários) confunde parede com porta, cama
  ou armário. O app é conservador de propósito: no quarto de teste do repositório (beliches, janela e porta) ele pinta ~15%
  do quadro, enquanto a classe "parede" ocuparia ~23% pelo critério de maior probabilidade; o resto o modelo chama de
  "porta", "cama" ou "janela". Use o pincel da revisão para restaurar o que faltou e
  **Excluir objeto** para tirar o que sobrou. **Fachadas e muros externos não são suportados** (o modelo de 32 classes não
  tem a classe "prédio").
- **Sem textura para rastrear** (parede branca lisa preenchendo a tela) o app não consegue medir o movimento da imagem: ele
  só tira 1 px da borda da tinta quando o giroscópio indica que a mão está mexendo. Mudanças bruscas de cena (virar o
  celular de repente) fazem o app recomeçar do zero: a tinta some por ~0,1–0,2 s até a nova segmentação.
- É uma **simulação**; a cor na tela depende do brilho/calibração do display (o app avisa sobre brilho e True Tone/Luz Noturna).
- WhatsApp: no **Android** abre direto a conversa do número com a imagem anexada; no **iPhone** o WhatsApp não aceita
  imagem + contato por link: o app salva o Antes/Depois na galeria e abre a conversa com o texto (anexe pelo clipe 📎). O texto
  (também no e-mail e em "Enviar…") traz superfície, "Área aproximada: ____ m²" e o link do produto.
- Luz natural: a posição do sol é calculada; a luz que chega à parede dentro de casa depende de janelas e nuvens (não
  medidas). Bússola de celular erra 5–15°. Veja a seção no README do app nativo para os detalhes do modelo físico.
- Sem assinatura de release: APK de debug e IPA sem assinatura. Publicar exige keystore (Android) e Apple Developer (iOS).

## Licenças
Modelo de segmentação: DeepLabV3+ MobileNetEdgeTPUv2-XS (Google, Apache 2.0), cópia quantizada da NXP (MIT) — ver
`shared/assets/models/NOTICE.txt`. LiteRT.js: Apache 2.0. Capacitor: MIT. WMM2025: NOAA/NCEI (domínio público).
