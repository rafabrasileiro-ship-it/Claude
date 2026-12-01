# Vivacril Teste de Cor — resumo para sessões do Claude

App de teste de cor de tintas (câmera ao vivo pintando só a parede). **Núcleo web único** (`web/`) empacotado com
Capacitor 6 para Android (`android/`) e iOS (`ios/`) e como PWA; app Android nativo Kotlin mantido em `nativo-android/`.
Contato: WhatsApp (16) 99301-8137, vendas@amx.ind.br. Um APK só roda em Android: o iPhone usa IPA (Mac/Xcode + Apple).

## Arquitetura (web/)
- `src/main.js` orquestra; `gl/renderer.js` (WebGL2, **mesmo GLSL** de `shared/res/raw`), `ml/` (LiteRT.js em **Worker clássico**:
  o loader usa `importScripts`; `self.Module.locateFile` é obrigatório; cai para a thread principal se o Worker falhar),
  `core/` (cor, calibração, geometria, `MaskPipeline` — puros e testados), `astro/` (sol NOAA, declinação WMM2025, luz natural),
  `sensors/` (DeviceOrientation/Motion, Geolocation), `storage/` (EXIF, salvar/enviar por plataforma), `ui/` (HUD neutro, revisão).
- Quadros do navegador chegam "em pé": `uRotation` do shader fica 0. A máscara é do modelo ADE20K 32 classes, **classe 1 = parede**.
- `storage/saver.js`: Android → plugin próprio `VivacrilGallery` (Java, MediaStore + intents; registrado em `MainActivity`);
  iOS → `@capacitor-community/media` + Share (WhatsApp abre wa.me com o texto; a imagem é salva para anexar); web → Web Share/download.
- Autoteste (`VITE_SELFTEST=1`): `src/selftest.js` confere ambiente, WebGL2, Worker+modelo (57.264 px de parede, igual ao Python)
  e a pintura; escreve `[SELFTEST] {json}` no console. A CI do iOS roda isso no Simulador (`tools/ios-selftest.sh`).

## Regras
- UI cromaticamente neutra (HUD #18181B 78%, texto branco); cor de marca só em botões primários; alvos de toque >= 48px.
- Catálogo/modelo/texturas/shaders só em `shared/` (Gradle nativo e Vite leem de lá). Regenerar: `tools/gen_*`.
- Capacitor 6.2.4 (Gradle 8.2.1 + JDK 17; iOS: CocoaPods, deployment target 16.4 por causa do WASM SIMD).
- Toda mudança em `web/`: `npm test` + `npm run build` + `node web/e2e/e2e.cjs` (precisa `vite preview`) + `native-sim.cjs`.
- Não há aparelho/emulador aqui: câmera/sensores/FPS reais só em dispositivo. iOS só compila na CI (macOS).
