# Vivacril Teste de Cor — resumo para sessões do Claude

App de teste de cor de tintas (câmera ao vivo pintando só a parede/piso/teto). **Núcleo web único** (`web/`) empacotado com
Capacitor 6 para Android (`android/`) e iOS (`ios/`) e como PWA; app Android nativo Kotlin mantido (v1.2, **não alterar**) em
`nativo-android/`. Contato: WhatsApp (16) 99301-8137, vendas@amx.ind.br. Um APK só roda em Android: o iPhone usa IPA (Mac/Xcode + Apple).

## Arquitetura (web/)
- `src/main.js` orquestra; `gl/renderer.js` (WebGL2; fragment shader próprio em `gl/paint.frag.glsl`, os de `shared/res/raw` são do app nativo e não mudam; `readGray` entrega o quadro em cinza ao
  rastreador), `ml/` (LiteRT.js em **Worker clássico**: o loader usa `importScripts`; `self.Module.locateFile` é obrigatório; cai
  para a thread principal se o Worker falhar; o aquecimento do modelo roda no `init`), `astro/` (sol NOAA, declinação WMM2025,
  luz natural), `sensors/` (DeviceOrientation/Motion, Geolocation), `storage/` (EXIF, salvar/enviar por plataforma), `ui/` (HUD neutro, revisão, gestos da divisória, `selector.js` = seletor de cor com ★/Recentes/Favoritas, `colorSheet.js` = folhas
  "Todas as cores" e "Cor mais parecida").
- `core/` (puro, testado em Node): cor, calibração, geometria e o pipeline da máscara ao vivo:
  - `surfaces.js` — `Observer`: probabilidades 32x32x32 → observação 0..1 (soma das superfícies marcadas, interpolada
    bilinearmente, × "não é objeto"); `OBS_DEFAULTS` (lo .50/hi .80, h0 .15/h1 .40) foi calibrado em 561 fotos internas do ADE20K;
    mudar esses números muda precisão/cobertura (ver README). Classes: 1 parede, 4 piso, 6 teto; protegidas: espelho 28, quadro 23,
    janela 9, porta 15, cortina 19, armário 11, estante 25, sofá 24, mesa 16, cadeira 20, poltrona 31, pessoa 13, planta 18, cama 8, tapete 29.
  - `motion.js` — `MotionTracker`: similaridade (tx, ty, rotação, escala) + ganho/viés de exposição por Gauss–Newton em pirâmide de
    3 níveis, Huber; detecta "perdido" (resíduo relativo, área válida, resíduo de borda) e "sem textura". `transform.js`: matrizes
    3x3 normalizadas e `MotionLog` (pose acumulada por quadro; `M(k←t)=C_k⁻¹C_t`).
  - `mask.js` — `MaskPipeline`: estado Float32 no referencial do quadro `frameId`; `integrate(obs, Mso, …)` leva o estado ao quadro da
    observação e funde de forma **assimétrica** (sobe 0,5 / desce 0,85: prefere falta de tinta a tinta em objeto); exclusões/seleção/edições
    acompanham a cena (vizinho mais próximo); `render(M)` refaz a máscara 128x128 **a cada quadro da câmera**.
  - `live.js` — `LiveSegmentation`: `onFrame(cinza)` (rastreia) → `begin()` → `onProbs(frameId, probs)` (funde levando do quadro antigo ao
    atual: compensa o atraso do modelo) → `render()`. `regions.js`: "Excluir objeto" (região de cor parecida, disco se vazar).
  - `palette.js` — as 118 cores únicas do catálogo (chave `HEX|nome`, lembra as linhas em que cada uma existe), famílias de tom por
    OKLCH (`TONES`/`toneOf`, limiares ajustados nessas 118 cores), busca sem acento, `lineFor` (linha em que aplicar). `dropper.js` —
    conta-gotas: média da janelinha em luz linear, `nearestColors` (Oklab, 3 cores sem repetir o hex, ganhos da calibração) e
    `matchLevel` (muito/boa/aproximada: nunca "igual"). `prefs.js` — `Prefs` (recentes 12, favoritas 60 em `localStorage`
    `vtdc-prefs-v1`, sempre em try/catch, funciona em memória). `tips.js` — `TipEngine` (dicas: 1 por vez, 8 s de espera, 15 s
    entre dicas, cada regra precisa "durar"; as de descoberta só uma vez na vida, `vtdc-tips-v1`); limiares só medidos com sinais sintéticos.
  - `divider.js` — geometria pura da divisória Antes | Depois (0 = tudo pintado, 1 = tudo original): centro da alça (sempre inteira na
    tela), pega sem pulo (`grabOffset`), arrasto com ímãs nas bordas e no meio (`dragSplit`), setas do teclado (`nudgeSplit`);
    `ui/gestures.js` só liga isso aos eventos do ponteiro.
- **v3.0** — foto: `core/still.js` (`VIEWS` = 6 leituras, `StillFusion` 256², `GuidedFilter`, `composeStill` 512²; roda no Worker via
  `ml/stillSession.js`, mensagens `still`/`compose`). `main.js`: `masks()` = `still ?? live.pipe`; a revisão abre com a máscara rápida e
  `refineStill` troca por um `MaskPipeline(512)` com `adoptStill(r, from)` (traz pincel/exclusões/seleção); `stillJob` invalida leituras
  antigas. Uma cor por superfície: `core/paints.js` (`SurfacePaints`, camadas 0 parede/1 teto/2 piso) + frações teto/piso
  (`Observer.shares`, `renderShares` → textura RG8) + `SurfaceLighting` (média por superfície). `core/compare.js`/`ui/compare.js`
  (comparar), `storage/projects.js` (Meus testes, IndexedDB), `ui/photos.js`, `core/zoom.js` + `ui/gestures.js` (pinça).
  Shader próprio do web em `web/src/gl/paint.frag.glsl` (`uPatternM` prende a textura à cena: `live.sceneMatrix()`; `notObject` não
  pinta o que tem < ~6% da luz da superfície). O filtro guiado rápido ao vivo foi testado e NÃO superou o bilateral 5x5.
- Telas (`main.js`): o app **sempre abre em "Dividida"** (`CompareMode.CURTAIN`, divisória em 50%; nada é guardado entre aberturas).
  **Tela cheia** = classe `fs` em `#app` (o CSS esconde `#topBars`, `#selector`, `#reviewActions`; ficam o obturador e `#btnExitFull`,
  no canto do botão "Tela cheia") + `StatusBar.hide/show` no app nativo + Fullscreen API no navegador; vale ao vivo e na revisão (a
  revisão abre sem tela cheia e a divisória da câmera é restaurada ao voltar; o Voltar do Android sai da tela cheia antes de tudo).
  Modos: Dividida / Só pintada (segurar mostra o original) / Lado a lado. **O botão de modo e o "Tela cheia" têm de caber na tela de
  360–390 px** (o e2e confere: no v2.1 o de modo ficou fora da tela porque botões novos entraram antes dele na barra rolável).
- Seletor (v2.3): separa a **vista** (linha, Recentes ou Favoritas) da **seleção** (produto + cor); trocar de linha mantém a cor se a
  nova linha a tiver; recentes só entram após 2,5 s escolhidos (ou ao tirar a foto). O conta-gotas (`pickMode`) é exclusivo com
  "Excluir objeto", com a calibração e com a foto; as dicas só aparecem com a câmera ao vivo, sem diálogo/modo de toque. O texto do
  orçamento (`quoteMessage` em `config.js`) leva superfície, "Área aproximada: ____ m²" e o link da linha (`product.url`).
- Quadros do navegador chegam "em pé": `uRotation` do shader fica 0. O modelo é o ADE20K 32 classes **cortado nos logits**
  (`shared/assets/models/wall_segmenter_ade20k_logits_int8.tflite`, saída 1x32x32x32 int8, escala 0,2203446, ponto zero 62; o
  SignatureDef aponta para o tensor de logits — sem isso o LiteRT.js falha com "Output name (null)"). O `.tflite` original com argmax
  só é usado pelo app nativo Kotlin e **não entra** em `dist-web` (filtro em `tools/vite-plugin-vivacril.js`).
- `storage/saver.js`: Android → plugin próprio `VivacrilGallery` (Java, MediaStore + intents; registrado em `MainActivity`);
  iOS → `@capacitor-community/media` + Share (WhatsApp abre wa.me com o texto; a imagem é salva para anexar); web → Web Share/download.
- Autoteste (`VITE_SELFTEST=1`): `src/selftest.js` confere ambiente, WebGL2, Worker+modelo (probabilidades idênticas às do Python em
  `shared/selftest/logits_ref_int8.bin`; mede a mediana da inferência) e a pintura; escreve `[SELFTEST] {json}` no console. A CI do iOS
  roda isso no Simulador (`tools/ios-selftest.sh`).

## Regras
- UI cromaticamente neutra (HUD #18181B 78%, texto branco); cor de marca só em botões primários; alvos de toque >= 48px.
- Catálogo/modelo/texturas/shaders só em `shared/` (Gradle nativo e Vite leem de lá). Regenerar: `tools/gen_*`.
- Capacitor 6.2.4 (Gradle 8.2.1 + JDK 17; iOS: CocoaPods, deployment target 16.4 por causa do WASM SIMD).
- Toda mudança em `web/`: `npm test` (152) + `npm run build` + (com `vite preview` em :4173) `node web/e2e/e2e.cjs` (70) + `v3.cjs` (18) +
  `native-sim.cjs` (17) + `shake.cjs` (13; câmera sintética tremendo, compara sem rastreio / rastreio real / rastreio perfeito). Com
  `SCENES=cenas.json` (lista `{name,img,gt}`, `gt` = PNG branco-é-parede) o `shake.cjs` mede o custo da tremedeira contra anotação humana.
- Números de qualidade/velocidade citados no README foram medidos aqui (ADE20K + câmera sintética em Chromium sem GPU); não repita
  como "validado em celular". Não há aparelho/emulador aqui: câmera/sensores/FPS reais só em dispositivo. iOS só compila na CI (macOS).
- Versão atual 3.0 (`package.json`, Android `versionCode 30`/`versionName "3.0"`, iOS `MARKETING_VERSION 3.0`/`CURRENT_PROJECT_VERSION 30`);
  artefatos em `dist/` (`vivacril-teste-de-cor-v3.0.apk`, `...-3.0-sem-assinatura.ipa` vindo da CI — o nome do IPA está no workflow iOS;
  as versões anteriores ficam na pasta). Não troque `2.2.0` no `package-lock.json` por busca e troca: `is-wsl` também é 2.2.0 (só as duas primeiras linhas são do app).
