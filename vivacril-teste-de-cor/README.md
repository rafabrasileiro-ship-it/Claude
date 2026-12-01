# Vivacril Teste de Cor

Aponte a câmera para uma parede e veja, **ao vivo**, como uma tinta ou textura da Vivacril vai ficar: só a parede é
pintada (sombras e textura preservadas), com comparação Antes/Depois, captura dupla do mesmo quadro, luz natural pelo
sol (data + hora + localização + giroscópio) e orçamento direto pelo WhatsApp (16) 99301-8137 ou por e-mail.

## Plataformas

> **Um APK só instala em Android.** O iPhone usa outro formato (IPA), que só se compila num Mac (Xcode) e exige
> assinatura da Apple. Por isso o app agora tem **um núcleo web único** (`web/`) empacotado de três formas:

| Versão | Pasta | Como obter | Estado |
|---|---|---|---|
| **Android (APK)** | `android/` (Capacitor) | `dist/vivacril-teste-de-cor-v2.0.apk` | compilado e inspecionado aqui |
| **iPhone (IPA)** | `ios/` (Capacitor + Xcode) | `dist/vivacril-teste-de-cor-2.0-sem-assinatura.ipa` (compilado pela CI "Vivacril Teste de Cor (iOS)") | compilado (Xcode 26) e **executado no Simulador do iOS 26.5**: autoteste OK (`dist/ios-simulador-autoteste.jpg`) |
| **PWA (iPhone/Android, sem loja)** | `web/` | hospedar `dist-web/` em HTTPS e "Adicionar à Tela de Início" | testado no Chromium |
| Android nativo (Kotlin) | `nativo-android/` | `dist/vivacril-teste-de-cor-v1.2.apk` | versão anterior, mantida (mais rápida; ver abaixo) |

### Como instalar no iPhone (escolha uma)
1. **PWA (mais simples, sem Mac nem conta Apple):** publique a pasta `dist-web/` (gerada por `npm run build`) em qualquer
   hospedagem HTTPS; no iPhone abra no **Safari** → Compartilhar → **Adicionar à Tela de Início**. A câmera, a localização
   e os sensores pedem permissão na primeira vez. Salvar na galeria abre a folha de compartilhar ("Salvar Imagem").
2. **IPA sem assinatura (sideload):** use `dist/vivacril-teste-de-cor-2.0-sem-assinatura.ipa` (ou o artefato da CI) e instale com
   AltStore ou Sideloadly (assinam com o seu Apple ID; conta gratuita vale 7 dias). No iOS 16+ ative antes o **Modo de
   Desenvolvedor** (Ajustes → Privacidade e Segurança) e, depois de instalar, confie no seu perfil em Ajustes → Geral →
   Gerenciamento de VPN e Dispositivo.
3. **Xcode (com um Mac):** `npm ci && npm run build && npx cap sync ios && cd ios/App && pod install`, abra
   `ios/App/App.xcworkspace`, escolha o seu *Team* em Signing & Capabilities e rode no iPhone. Para a App Store/TestFlight
   é preciso o Apple Developer Program (US$ 99/ano).

## Como funciona (uma passada de GPU, 1 quadro = tela + máscara + captura)
```
getUserMedia (câmera traseira) ──► <video> ──► WallRenderer (WebGL2, shader Oklab + LRV + sombra/textura + acabamento)
        │                                          ▲ máscara 512x512 (R8)     ▲ textura de relevo
        └─ a cada ~60 ms: miniatura 512x512 ► Worker clássico ► LiteRT.js (WASM + XNNPACK)
              DeepLabV3+ MobileNetEdgeTPUv2 ADE20K int8 ► classe 1 = parede ► MaskPipeline (suaviza, EMA 70/30, seleção, pincel)
captureDual(): um único passo na GPU renderiza ORIGINAL e PINTADA do MESMO quadro/máscara (zero drift)
```
- **O mesmo GLSL, modelo, catálogo e texturas do app nativo** vivem em `shared/` (o Kotlin e o web leem os mesmos arquivos).
- **Luz natural:** posição do sol (NOAA) + declinação magnética (World Magnetic Model 2025) + rumo da câmera pelos sensores
  (`deviceorientationabsolute` no Android, `webkitCompassHeading` no iOS) + giroscópio (`devicemotion`).
- **Plataforma:** `src/storage/saver.js` escolhe o caminho certo — Android: plugin próprio `VivacrilGallery` (MediaStore +
  WhatsApp direto na conversa); iOS: `@capacitor-community/media` (Fotos) + Share; web: Web Share ou download.

## Estrutura
```
web/            núcleo (index.html, src/, public/ PWA, tests/, e2e/)
shared/         assets comuns: modelo .tflite, catálogo, texturas, shaders (res/raw), arquivos do autoteste
android/        projeto Android do Capacitor (+ plugin Java GalleryPlugin)
ios/            projeto Xcode do Capacitor (Podfile, Info.plist em português)
nativo-android/ app Android nativo em Kotlin (v1.2) — mantido
tools/          gerar catálogo/texturas/ícones/WMM, plugin do Vite, script do autoteste iOS
dist/           APKs/ícone entregues
```

## Compilar
```bash
npm ci
npm test                      # 35 testes unitários (cor, máscara, sol, declinação, EXIF, geometria...)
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
`NODE_PATH=$(npm root -g) node web/e2e/e2e.cjs` (32 verificações com câmera falsa) e `web/e2e/native-sim.cjs`
(15 verificações do caminho nativo, simulando a ponte do Capacitor no Android e no iOS).

## Como foi verificado (e o que NÃO foi)
**Verificado:** 35 testes unitários; 32 verificações ponta a ponta no Chromium (câmera falsa com foto de quarto: iniciar,
máscara em tempo real, modos, toque na parede, calibração, luz natural com GPS/sensores simulados, captura dupla sem
deriva, pincel, salvar com EXIF conferido no PIL, WhatsApp, foto da galeria, perda de contexto WebGL, PWA); 15 verificações
do caminho nativo com a ponte do Capacitor simulada; o modelo no navegador dá **resultado idêntico ao do Python**
(57.264 pixels de parede, 0 diferenças); APK inspecionado (permissões, assinatura, conteúdo idêntico ao build testado);
iOS: o app foi compilado com Xcode 26 e **executado no Simulador do iOS 26.5 (WebKit/WKWebView reais)** pela CI, com o
autoteste embutido confirmando: `capacitor://localhost` é contexto seguro, `getUserMedia`/geolocalização/permissão de
movimento existem, WASM SIMD, **WebGL 2 ("Apple GPU")**, o **Worker funciona** no esquema `capacitor://`, o modelo dá o
**mesmo resultado do Python (57.264 px de parede)** e a pintura funciona (veja `dist/ios-simulador-autoteste.jpg`).

**Não verificado (precisa de aparelho real):** câmera, GPS e sensores reais, FPS e consumo de bateria, salvar na galeria
e abrir o WhatsApp no Android/iPhone, o prompt de permissão de movimento do iOS, o comportamento do WebView em versões
antigas do sistema. O Simulador do iOS não tem câmera nem sensores, e a inferência lá levou 500–650 ms (VM de Mac na
nuvem; num iPhone real tende a ser menor).

## Desempenho esperado e limites
- O modelo roda em **WASM de 1 thread** (WebView/WKWebView não têm threads sem isolamento cross-origin): ~130–210 ms por
  máscara em CPU de servidor com a variante "normal" e ~400 ms com a variante `compat` (a que o Safari/iOS usa por não ter
  relaxed-SIMD). A imagem é desenhada a cada quadro da câmera; só a **máscara** atualiza ~3–7x por segundo (suavizada
  por EMA + refino de borda guiado pela imagem + giroscópio). O app nativo Kotlin atualiza a máscara ~15 vezes por segundo.
  Em aparelhos lentos o app reduz sozinho o custo (sem refino de borda e depois menos pixels).
- Requisitos mínimos: Android 10+ com WebView atual (Chrome 91+ para WASM SIMD); iOS 16.4+ (WASM SIMD, Wake Lock).
- O modelo é pequeno: pode vazar tinta em objetos claros junto à parede. Há toque-na-parede e pincel para corrigir.
- É uma **simulação**; a cor na tela depende do brilho/calibração do display (o app avisa sobre brilho e True Tone/Luz Noturna).
- WhatsApp: no **Android** abre direto a conversa do número com a imagem anexada; no **iPhone** o WhatsApp não aceita
  imagem + contato por link: o app salva o Antes/Depois na galeria e abre a conversa com o texto (anexe pelo clipe 📎).
- Luz natural: a posição do sol é calculada; a luz que chega à parede dentro de casa depende de janelas e nuvens (não
  medidas). Bússola de celular erra 5–15°. Veja a seção no README do app nativo para os detalhes do modelo físico.
- Sem assinatura de release: APK de debug e IPA sem assinatura. Publicar exige keystore (Android) e Apple Developer (iOS).

## Licenças
Modelo de segmentação: DeepLabV3+ MobileNetEdgeTPUv2-XS (Google, Apache 2.0), cópia quantizada da NXP (MIT) — ver
`shared/assets/models/NOTICE.txt`. LiteRT.js: Apache 2.0. Capacitor: MIT. WMM2025: NOAA/NCEI (domínio público).
